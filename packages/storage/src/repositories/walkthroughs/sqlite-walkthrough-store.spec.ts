import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { DatabaseSync } from 'node:sqlite';
import { NodeServices } from '@effect/platform-node';
import { Effect, Layer, ManagedRuntime } from 'effect';
import {
  WalkthroughInventoryReader,
  WalkthroughModelReader,
  WalkthroughStore,
  WalkthroughWriter,
} from '@porcelain/walkthroughs/ports';
import {
  AnswerWalkthroughMessageService,
  ResolveWalkthroughWriterService,
} from '@porcelain/walkthroughs/services';
import { InventoryStore } from '@porcelain/projects/ports';
import type { WalkthroughJob } from '@porcelain/walkthroughs/models';
import { storageLayer } from '../../index.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vite-plus/test';

function job(
  id: string,
  headOid: string,
  pullRequestNumber = 42,
): WalkthroughJob {
  return {
    worktreePath: '/fixture',
    patch: '',
    files: [],
    run: {
      id,
      projectId: 'project',
      worktreeId: 'worktree',
      headOid,
      baseOid: 'base',
      baseRef: 'refs/heads/main',
      contentTreeOid: headOid,
      includesUncommitted: false,
      pullRequestNumber,
      writer: { provider: 'claude', model: 'claude-opus-5-5', effort: 'high' },
      sessionId: undefined,
      createdAt: '2026-11-09T00:00:00.000Z',
      state: { status: 'queued' },
    },
  };
}
it('defaults to manual and persists preferences and one automatic attempt per PR across failure, changed heads and restart', async () => {
  const directory = mkdtempSync(join(temporaryRoot, 'automatic-walkthrough-'));
  const open = () =>
    ManagedRuntime.make(
      storageLayer(directory, {
        busyTimeoutMs: 5000,
      }).pipe(Layer.provide(NodeServices.layer)),
    );
  let runtime = open();
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const inventory = await runtime.runPromise(InventoryStore);
    await runtime.runPromise(
      inventory.save({
        id: 'project',
        name: 'Fixture',
        namedByOwner: false,
        commonDirectory: '/fixture/.git',
        repositoryIdentity: 'fixture',
        available: true,
        position: 0,
      }),
    );
    expect(await runtime.runPromise(store.readSettings('project'))).toEqual({
      mode: 'manual',
    });
    await runtime.runPromise(
      store.saveSettings('project', {
        mode: 'automatic',
        writer: { provider: 'codex', model: 'gpt-6.1-sol', effort: 'high' },
      }),
    );
    const key = 'https://github.com/fixture/project/pull/42';
    const first = await runtime.runPromise(
      store.accept(job('first', 'head-one'), key),
    );
    expect(first.id).toBe('first');
    expect(
      (await runtime.runPromise(store.accept(job('repeated', 'head-one'), key)))
        .id,
    ).toBe('first');
    await runtime.runPromise(
      store.save({
        ...first,
        state: {
          status: 'failed',
          failure: { kind: 'other', message: 'Fixture writer failed' },
        },
      }),
    );
    await runtime.runPromise(
      store.cachePullRequests('project', [
        { branch: 'topic', title: 'Readable PR title' },
      ]),
    );
    await runtime.dispose();
    runtime = open();
    const reopened = await runtime.runPromise(WalkthroughStore);
    expect(await runtime.runPromise(reopened.readSettings('project'))).toEqual({
      mode: 'automatic',
      writer: { provider: 'codex', model: 'gpt-6.1-sol', effort: 'high' },
    });
    const repeated = await runtime.runPromise(
      reopened.accept(job('after-restart', 'head-two'), key),
    );
    expect(repeated.id).toBe('first');
    expect(repeated.state.status).toBe('failed');
    expect(await runtime.runPromise(reopened.listPending())).toEqual([]);
    expect(await runtime.runPromise(reopened.readTitles('project'))).toEqual([
      { branch: 'topic', title: 'Readable PR title' },
    ]);
    expect(
      (
        await runtime.runPromise(
          reopened.accept(
            job('new-pr', 'head-two', 43),
            'https://github.com/fixture/project/pull/43',
          ),
        )
      ).id,
    ).toBe('new-pr');
    const another = job('another-pr', 'head-two');
    const differentPr = {
      ...another,
      run: { ...another.run, pullRequestNumber: 44 },
    };
    expect(
      (
        await runtime.runPromise(
          reopened.accept(
            differentPr,
            'https://github.com/fixture/project/pull/44',
          ),
        )
      ).id,
    ).toBe('another-pr');
    const changedWriter: WalkthroughJob = {
      ...differentPr,
      run: {
        ...differentPr.run,
        id: 'changed-writer',
        writer: { provider: 'claude', model: 'sonnet', effort: 'medium' },
      },
    };
    expect((await runtime.runPromise(reopened.accept(changedWriter))).id).toBe(
      'changed-writer',
    );
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('resolves every comment answer from request, project, changed default and built-in without resuming another model', async () => {
  const directory = mkdtempSync(
    join(temporaryRoot, 'walkthrough-answer-writer-'),
  );
  const seen: WalkthroughJob['run'][] = [];
  const database = storageLayer(directory, {
    busyTimeoutMs: 5000,
  }).pipe(Layer.provide(NodeServices.layer));
  const runtime = ManagedRuntime.make(
    AnswerWalkthroughMessageService.layer.pipe(
      Layer.provideMerge(ResolveWalkthroughWriterService.layer),
      Layer.provideMerge(database),
      Layer.provide(
        Layer.succeed(WalkthroughModelReader, {
          read: () => Effect.succeed([]),
        }),
      ),
      Layer.provide(
        Layer.succeed(WalkthroughWriter, {
          write: () => Effect.die('Not used'),
          answer: (input) => {
            seen.push(input.run);
            return Effect.succeed({
              text: 'Answer',
              sessionId: 'answer-session',
              durationMs: 1,
            });
          },
        }),
      ),
    ),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const inventory = await runtime.runPromise(InventoryStore);
    await runtime.runPromise(
      inventory.save({
        id: 'project',
        name: 'Fixture',
        namedByOwner: false,
        commonDirectory: '/fixture/.git',
        repositoryIdentity: 'fixture',
        available: true,
        position: 0,
      }),
    );
    const original = job('ready', 'head').run;
    await runtime.runPromise(
      store.accept({
        ...job('ready', 'head'),
        run: {
          ...original,
          writer: { provider: 'claude', model: 'haiku', effort: 'low' },
          sessionId: 'old-model-session',
          state: {
            status: 'ready',
            writtenAt: '2026-11-09T00:00:00.000Z',
            durationMs: 1,
            content: {
              version: 2,
              title: 'Fixture',
              summary: 'Fixture',
              facts: [],
              stops: [],
            },
          },
        },
      }),
    );
    const answer = async (
      id: string,
      writer?: WalkthroughJob['run']['writer'],
    ) => {
      await runtime.runPromise(
        store.addMessage({
          id,
          runId: 'ready',
          worktreeId: 'worktree',
          stopTitle: undefined,
          text: 'Why?',
          createdAt: '2026-11-09T00:00:00.000Z',
          answer: { status: 'answering' },
          writer,
        }),
      );
      await runtime.runPromise(
        AnswerWalkthroughMessageService.use((service) =>
          service.execute(() => Effect.void),
        ),
      );
      return seen.at(-1);
    };
    expect((await answer('built-in'))?.writer).toEqual({
      provider: 'claude',
      model: 'opus',
      effort: 'medium',
    });
    expect(seen.at(-1)?.sessionId).toBeUndefined();
    await runtime.runPromise(
      store.saveDefaultWriter({
        provider: 'claude',
        model: 'sonnet',
        effort: 'medium',
      }),
    );
    expect((await answer('default'))?.writer).toEqual({
      provider: 'claude',
      model: 'sonnet',
      effort: 'medium',
    });
    await runtime.runPromise(
      store.saveDefaultWriter({
        provider: 'codex',
        model: 'gpt-5.5',
        effort: 'high',
      }),
    );
    expect((await answer('changed-default'))?.writer).toEqual({
      provider: 'codex',
      model: 'gpt-5.5',
      effort: 'high',
    });
    await runtime.runPromise(
      store.saveSettings('project', {
        mode: 'manual',
        writer: { provider: 'claude', model: 'haiku', effort: 'low' },
      }),
    );
    expect((await answer('override'))?.writer).toEqual({
      provider: 'claude',
      model: 'haiku',
      effort: 'low',
    });
    expect(seen.at(-1)?.sessionId).toBe('old-model-session');
    expect(
      (
        await answer('request', {
          provider: 'claude',
          model: 'claude-opus-5-5',
          effort: 'xhigh',
        })
      )?.writer,
    ).toEqual({
      provider: 'claude',
      model: 'claude-opus-5-5',
      effort: 'xhigh',
    });
    await runtime.runPromise(store.saveSettings('project', { mode: 'manual' }));
    expect((await answer('follow-default'))?.writer).toEqual({
      provider: 'codex',
      model: 'gpt-5.5',
      effort: 'high',
    });
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it.each(['queued', 'running', 'ready'] as const)(
  'only reuses the current %s attempt and makes a returning writer current after another writer fails',
  async (status) => {
    const directory = mkdtempSync(join(temporaryRoot, 'current-walkthrough-'));
    const runtime = ManagedRuntime.make(
      storageLayer(directory, {
        busyTimeoutMs: 5000,
      }).pipe(Layer.provide(NodeServices.layer)),
    );
    try {
      const store = await runtime.runPromise(WalkthroughStore);
      const first = await runtime.runPromise(
        store.accept(job('first-ready', 'same-head')),
      );
      const ready = {
        status: 'ready',
        writtenAt: '2026-11-09T00:00:00.000Z',
        durationMs: 1,
        content: {
          version: 2,
          title: 'First writer',
          summary: 'Summary',
          facts: [],
          stops: [],
        },
      } as const;
      await runtime.runPromise(store.save({ ...first, state: ready }));
      const baseOther = job('other-failed', 'same-head');
      const other: WalkthroughJob = {
        ...baseOther,
        run: {
          ...baseOther.run,
          writer: { provider: 'codex', model: 'gpt-5.5', effort: 'medium' },
        },
      };
      await runtime.runPromise(store.accept(other));
      await runtime.runPromise(
        store.save({
          ...other.run,
          state: {
            status: 'failed',
            failure: { kind: 'other', message: 'Writer failed' },
          },
        }),
      );
      const returning = await runtime.runPromise(
        store.accept(job('returning', 'same-head')),
      );
      expect(returning.id).toBe('returning');
      expect((await runtime.runPromise(store.read('worktree')))?.id).toBe(
        'returning',
      );
      const state = status === 'ready' ? ready : { status };
      await runtime.runPromise(store.save({ ...returning, state }));
      expect(
        (await runtime.runPromise(store.accept(job('duplicate', 'same-head'))))
          .id,
      ).toBe('returning');
      const again = { ...other, run: { ...other.run, id: 'other-again' } };
      expect((await runtime.runPromise(store.accept(again))).id).toBe(
        'other-again',
      );
      expect(
        (
          await runtime.runPromise(
            store.accept(job('first-again', 'same-head')),
          )
        ).id,
      ).toBe('first-again');
      expect((await runtime.runPromise(store.read('worktree')))?.id).toBe(
        'first-again',
      );
    } finally {
      await runtime.dispose();
      rmSync(directory, { recursive: true, force: true });
    }
  },
);

it('keeps manual same-head acceptance and deduplication on each branch', async () => {
  const automaticKey = undefined;
  const directory = mkdtempSync(join(temporaryRoot, 'branch-walkthrough-'));
  const runtime = ManagedRuntime.make(
    storageLayer(directory, {
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const onBranch = (id: string, branch: string): WalkthroughJob => {
      const input = job(id, 'same-head');
      return { ...input, run: { ...input.run, branch } };
    };
    expect(
      (
        await runtime.runPromise(
          store.accept(onBranch('first-a', 'a'), automaticKey),
        )
      ).id,
    ).toBe('first-a');
    expect(
      (
        await runtime.runPromise(
          store.accept(onBranch('first-b', 'b'), automaticKey),
        )
      ).id,
    ).toBe('first-b');
    expect(
      (await runtime.runPromise(store.read('worktree', { branch: 'b' })))?.id,
    ).toBe('first-b');
    expect(
      (
        await runtime.runPromise(
          store.accept(onBranch('repeat-b', 'b'), automaticKey),
        )
      ).id,
    ).toBe('first-b');
    expect(
      (
        await runtime.runPromise(
          store.accept(onBranch('repeat-a', 'a'), automaticKey),
        )
      ).id,
    ).toBe('first-a');
    expect(
      (await runtime.runPromise(store.read('worktree', { branch: 'a' })))?.id,
    ).toBe('first-a');
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('never starts another automatic run for one PR after branch, worktree, head, failure and restart change', async () => {
  const directory = mkdtempSync(
    join(temporaryRoot, 'once-per-pr-walkthrough-'),
  );
  const open = () =>
    ManagedRuntime.make(
      storageLayer(directory, {
        busyTimeoutMs: 5000,
      }).pipe(Layer.provide(NodeServices.layer)),
    );
  let runtime = open();
  const key = 'https://github.com/fixture/project/pull/42';
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const first = job('original', 'head-a');
    await runtime.runPromise(
      store.accept({ ...first, run: { ...first.run, branch: 'a' } }, key),
    );
    await runtime.runPromise(
      store.save({
        ...first.run,
        branch: 'a',
        state: {
          status: 'failed',
          failure: { kind: 'other', message: 'Writer failed' },
        },
      }),
    );
    await runtime.dispose();
    runtime = open();
    const reopened = await runtime.runPromise(WalkthroughStore);
    const moved = job('moved', 'head-b');
    const returned = await runtime.runPromise(
      reopened.accept(
        {
          ...moved,
          run: { ...moved.run, branch: 'b', worktreeId: 'other-worktree' },
        },
        key,
      ),
    );
    expect(returned).toMatchObject({
      id: 'original',
      branch: 'a',
      worktreeId: 'worktree',
      headOid: 'head-a',
      state: { status: 'failed' },
    });
    expect(await runtime.runPromise(reopened.listPending())).toEqual([]);
    const database = new DatabaseSync(join(directory, 'inventory.sqlite'));
    try {
      expect(
        database
          .prepare('SELECT pr_key, run_id FROM walkthrough_automatic')
          .all(),
      ).toEqual([
        {
          pr_key: 'https://github.com/fixture/project/pull/42',
          run_id: 'original',
        },
      ]);
    } finally {
      database.close();
    }
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('deduplicates identical base and content across commits, and accepts changed content or base', async () => {
  const directory = mkdtempSync(
    join(temporaryRoot, 'walkthrough-content-dedup-'),
  );
  const runtime = ManagedRuntime.make(
    storageLayer(directory, { busyTimeoutMs: 5000 }).pipe(
      Layer.provide(NodeServices.layer),
    ),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const first = job('uncommitted', 'head-before');
    expect((await runtime.runPromise(store.accept(first))).id).toBe(
      'uncommitted',
    );
    const committed = {
      ...first,
      run: { ...first.run, id: 'committed', headOid: 'head-after' },
    };
    expect((await runtime.runPromise(store.accept(committed))).id).toBe(
      'uncommitted',
    );
    const newReference = {
      ...committed,
      run: {
        ...committed.run,
        id: 'new-reference',
        baseRef: 'refs/heads/new-base',
      },
    };
    expect((await runtime.runPromise(store.accept(newReference))).id).toBe(
      'new-reference',
    );
    const edited = {
      ...newReference,
      run: { ...newReference.run, id: 'edited', contentTreeOid: 'edited-tree' },
    };
    expect((await runtime.runPromise(store.accept(edited))).id).toBe('edited');
    expect(
      (
        await runtime.runPromise(
          store.accept({
            ...edited,
            run: { ...edited.run, id: 'rebased', baseOid: 'another-base' },
          }),
        )
      ).id,
    ).toBe('rebased');
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('keeps one decision per call of a run, replaces it, removes it and survives a restart', async () => {
  const directory = mkdtempSync(join(temporaryRoot, 'walkthrough-decisions-'));
  const open = () =>
    ManagedRuntime.make(
      storageLayer(directory, {
        busyTimeoutMs: 5000,
      }).pipe(Layer.provide(NodeServices.layer)),
    );
  let runtime = open();
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    await runtime.runPromise(store.accept(job('decided-run', 'head')));
    await runtime.runPromise(store.accept(job('other-run', 'other-head')));
    const call = (step: number, runId = 'decided-run') => ({
      worktreeId: 'worktree',
      runId,
      step,
    });
    const owner = { kind: 'owner' as const };
    await runtime.runPromise(
      store.saveDecision(call(2), {
        option: 'Show all notes',
        decidedBy: owner,
        decidedAt: '2026-11-25T10:00:00.000Z',
      }),
    );
    await runtime.runPromise(
      store.saveDecision(call(2), {
        option: 'Show no notes',
        decidedBy: { kind: 'device', deviceId: 'phone' },
        decidedAt: '2026-11-25T11:00:00.000Z',
      }),
    );
    await runtime.runPromise(
      store.saveDecision(call(3), {
        decidedBy: owner,
        decidedAt: '2026-11-25T12:00:00.000Z',
      }),
    );
    await runtime.runPromise(
      store.saveDecision(call(1, 'other-run'), {
        decidedBy: owner,
        decidedAt: '2026-11-25T12:00:00.000Z',
      }),
    );
    await runtime.dispose();
    runtime = open();
    const reopened = await runtime.runPromise(WalkthroughStore);
    expect(
      await runtime.runPromise(
        reopened.listDecisions('worktree', 'decided-run'),
      ),
    ).toEqual([
      {
        step: 2,
        option: 'Show no notes',
        decidedBy: { kind: 'device', deviceId: 'phone' },
        decidedAt: '2026-11-25T11:00:00.000Z',
      },
      {
        step: 3,
        decidedBy: owner,
        decidedAt: '2026-11-25T12:00:00.000Z',
      },
    ]);
    await runtime.runPromise(reopened.saveDecision(call(2), undefined));
    expect(
      (
        await runtime.runPromise(
          reopened.listDecisions('worktree', 'decided-run'),
        )
      ).map((decision) => decision.step),
    ).toEqual([3]);
    expect(
      await runtime.runPromise(reopened.listDecisions('other', 'decided-run')),
    ).toEqual([]);
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('says for each worktree whether its walkthrough is being written, was opened and has calls left', async () => {
  const directory = mkdtempSync(join(temporaryRoot, 'walkthrough-standing-'));
  const runtime = ManagedRuntime.make(
    storageLayer(directory, {
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const reader = await runtime.runPromise(WalkthroughInventoryReader);
    const standing = async () =>
      (
        await runtime.runPromise(
          reader.readProject({
            projectId: 'project',
            worktrees: [{ id: 'worktree', branch: 'feature' }],
          }),
        )
      ).walkthroughs.get('worktree');
    const accepted = (id: string) => {
      const { run, ...source } = job(id, id);
      return { ...source, run: { ...run, branch: 'feature' } };
    };
    const decision = {
      question: 'Show every note?',
      options: [
        { label: 'Yes', effect: 'Browse at once.', implemented: true },
        { label: 'No', effect: 'A quiet start.', implemented: false },
      ],
    };
    const stop = (title: string, asks: boolean) => ({
      title,
      summary: title,
      pictures: [],
      excerpts: [],
      files: [],
      ...(asks
        ? { attention: { kind: 'behavior' as const, note: title, decision } }
        : {}),
    });
    expect(await standing()).toBeUndefined();
    const first = accepted('first');
    await runtime.runPromise(store.accept(first));
    expect(await standing()).toEqual({
      title: undefined,
      standing: {
        runId: 'first',
        state: 'writing',
        opened: false,
        openCalls: 0,
      },
    });
    await runtime.runPromise(
      store.save({
        ...first.run,
        state: {
          status: 'ready',
          content: {
            version: 2,
            title: 'Notes on demand',
            summary: 'Changed',
            facts: [],
            stops: [stop('One', true), stop('Two', false), stop('Three', true)],
          },
          writtenAt: '2026-12-24T00:00:00.000Z',
          durationMs: 1,
        },
      }),
    );
    await runtime.runPromise(
      store.saveDecision(
        { worktreeId: 'worktree', runId: 'first', step: 3 },
        { decidedBy: { kind: 'owner' }, decidedAt: '2026-12-24T00:00:00.000Z' },
      ),
    );
    expect((await standing())?.standing).toEqual({
      runId: 'first',
      state: 'ready',
      opened: false,
      openCalls: 1,
    });
    expect(await runtime.runPromise(store.markOpened('other', 'first'))).toBe(
      false,
    );
    expect(
      await runtime.runPromise(store.markOpened('worktree', 'first')),
    ).toBe(true);
    expect(
      await runtime.runPromise(store.markOpened('worktree', 'first')),
    ).toBe(false);
    expect((await standing())?.standing.opened).toBe(true);

    const second = accepted('second');
    await runtime.runPromise(store.accept(second));
    await runtime.runPromise(
      store.save({
        ...second.run,
        state: {
          status: 'failed',
          failure: { kind: 'other', message: 'Writer failed' },
        },
      }),
    );
    expect(await standing()).toMatchObject({
      standing: {
        runId: 'second',
        state: 'failed',
        opened: false,
        openCalls: 1,
      },
    });
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('deletes a checkout walkthrough whose pull request is no longer open with its questions, and keeps the others', async () => {
  const directory = mkdtempSync(join(temporaryRoot, 'finished-walkthrough-'));
  const runtime = ManagedRuntime.make(
    storageLayer(directory, {
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const on = (
      id: string,
      worktreeId: string,
      pullRequestNumber: number | undefined,
    ): WalkthroughJob => {
      const input = job(id, id);
      return {
        ...input,
        run: { ...input.run, worktreeId, branch: 'main', pullRequestNumber },
      };
    };
    await runtime.runPromise(store.accept(on('older', 'default', 1056)));
    await runtime.runPromise(store.accept(on('promotion', 'default', 1093)));
    await runtime.runPromise(store.accept(on('next', 'default', 1101)));
    await runtime.runPromise(store.accept(on('local', 'default', undefined)));
    await runtime.runPromise(store.accept(on('elsewhere', 'feature', 1093)));
    await runtime.runPromise(store.accept(on('writing', 'default', 1094)));
    await runtime.runPromise(store.claim('writing'));
    await runtime.runPromise(
      store.addMessage({
        id: 'question',
        runId: 'promotion',
        worktreeId: 'default',
        stopTitle: undefined,
        text: 'Why?',
        createdAt: '2026-11-09T00:00:00.000Z',
        answer: { status: 'answering' },
        writer: undefined,
      }),
    );
    expect(
      await runtime.runPromise(
        store.deleteClosedPullRequestRuns(
          'default',
          (number) => number !== 1101,
        ),
      ),
    ).toBe(true);
    const remaining = async (id: string) =>
      (await runtime.runPromise(store.readJob(id)))?.run.id;
    expect(await remaining('older')).toBe(undefined);
    expect(await remaining('promotion')).toBe(undefined);
    expect(await runtime.runPromise(store.listMessages('default'))).toEqual([]);
    expect(await remaining('next')).toBe('next');
    expect(await remaining('local')).toBe('local');
    expect(await remaining('elsewhere')).toBe('elsewhere');
    expect(await remaining('writing')).toBe('writing');
    expect(
      await runtime.runPromise(
        store.deleteClosedPullRequestRuns(
          'default',
          (number) => number !== 1101,
        ),
      ),
    ).toBe(false);
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});

it('treats a walkthrough saved in an older shape as not written, and keeps it stored', async () => {
  const directory = mkdtempSync(join(temporaryRoot, 'older-walkthrough-'));
  const runtime = ManagedRuntime.make(
    storageLayer(directory, {
      busyTimeoutMs: 5000,
    }).pipe(Layer.provide(NodeServices.layer)),
  );
  try {
    const store = await runtime.runPromise(WalkthroughStore);
    const reader = await runtime.runPromise(WalkthroughInventoryReader);
    const onMain = (id: string) => {
      const { run, ...source } = job(id, 'head');
      return { ...source, run: { ...run, branch: 'main' } };
    };
    const standing = async () =>
      (
        await runtime.runPromise(
          reader.readProject({
            projectId: 'project',
            worktrees: [{ id: 'worktree', branch: 'main' }],
          }),
        )
      ).walkthroughs.get('worktree');
    const failedBefore = onMain('failed-before');
    await runtime.runPromise(store.accept(failedBefore));
    await runtime.runPromise(
      store.save({
        ...failedBefore.run,
        state: {
          status: 'failed',
          failure: { kind: 'other', message: 'Writer failed' },
        },
      }),
    );
    expect((await standing())?.standing.state).toBe('failed');
    const older = await runtime.runPromise(store.accept(onMain('older')));
    const payload = JSON.stringify({
      ...onMain('older'),
      run: {
        ...older,
        state: {
          status: 'ready',
          content: { version: 1, title: 'Older', stops: [{ blocks: [] }] },
        },
      },
    });
    const database = new DatabaseSync(join(directory, 'inventory.sqlite'));
    database
      .prepare(
        "UPDATE walkthrough_runs SET status = 'ready', payload = ? WHERE id = 'older'",
      )
      .run(payload);
    expect(await runtime.runPromise(store.read('worktree'))).toBeUndefined();
    expect(
      await runtime.runPromise(store.read('worktree', { branch: 'main' })),
    ).toBeUndefined();
    expect(await standing()).toBeUndefined();
    expect(await runtime.runPromise(store.readJob('older'))).toBeUndefined();
    expect(
      await runtime.runPromise(
        store.findOlderVersion('worktree', { branch: older.branch }),
      ),
    ).toBe(true);
    expect(
      await runtime.runPromise(
        store.findOlderVersion('worktree', { branch: 'another' }),
      ),
    ).toBe(false);
    expect(
      (await runtime.runPromise(store.accept(onMain('rewritten')))).id,
    ).toBe('rewritten');
    expect(
      database
        .prepare(
          "SELECT count(*) AS kept FROM walkthrough_runs WHERE id = 'older'",
        )
        .get(),
    ).toEqual({ kept: 1 });
    database.close();
  } finally {
    await runtime.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
});
