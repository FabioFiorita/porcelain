import { Deferred, Duration, Effect, Fiber, ManagedRuntime } from 'effect';
import { TestClock } from 'effect/testing';
import { ContentChangedError } from '@porcelain/files/errors';
import { afterEach, describe, expect } from 'vite-plus/test';
import { it } from '@effect/vitest';
import { ConnectionError } from '@porcelain/client/transport';
import {
  FileDrafts,
  FileDraftTiming,
  type FileDraftWriteFailure,
} from '@porcelain/client/files';

const applications = new Set<
  ManagedRuntime.ManagedRuntime<FileDrafts, never>
>();
afterEach(async () => {
  for (const application of applications) await application.dispose();
  applications.clear();
});
function applicationRuntime() {
  const application = ManagedRuntime.make(FileDrafts.layer);
  applications.add(application);
  return application;
}

function fixture(
  text: string,
  fingerprint: string,
  write: (
    text: string,
    fingerprint: string,
  ) => Effect.Effect<string, FileDraftWriteFailure>,
  isBlockedError?: (error: unknown) => boolean,
) {
  const application = applicationRuntime();
  return {
    application,
    draft: Effect.runSync(
      application.runSync(FileDrafts).retain({
        environmentId: 'portable-draft',
        scope: { projectId: 'project', worktreeId: 'tree' },
        path: 'file.txt',
        text,
        fingerprint,
        writer: {
          write: (input) => write(input.text, input.expectedFingerprint),
          ...(isBlockedError ? { isBlockedError } : {}),
        },
      }),
    ),
  };
}

describe('portable file draft', () => {
  it('refreshes a clean retained draft from a newly read file before reopening', async () => {
    const application = applicationRuntime();
    const drafts = application.runSync(FileDrafts);
    const writes: {
      path: string;
      text: string;
      expectedFingerprint: string;
    }[] = [];
    const input = {
      environmentId: 'reopen',
      scope: { projectId: 'p', worktreeId: 'w' },
      path: 'note.md',
      writer: {
        write: (value: {
          path: string;
          text: string;
          expectedFingerprint: string;
        }) => {
          writes.push(value);
          return Effect.succeed('v3');
        },
      },
    };
    const first = await application.runPromise(
      drafts.retain({ ...input, text: 'old disk', fingerprint: 'v1' }),
    );
    first.claim('editor');
    first.attachEditor('editor');
    await application.runPromise(first.finishEditing('editor', () => {}));
    const reopened = await application.runPromise(
      drafts.retain({ ...input, text: 'new disk', fingerprint: 'v2' }),
    );
    expect(reopened).toBe(first);
    expect(reopened.state.value).toMatchObject({
      text: 'new disk',
      savedText: 'new disk',
      fingerprint: 'v2',
      owner: null,
    });
    reopened.claim('second-editor');
    await application.runPromise(reopened.change('edit of new disk'));
    expect(await application.runPromise(reopened.save())).toBe(true);
    expect(writes).toEqual([
      { path: 'note.md', text: 'edit of new disk', expectedFingerprint: 'v2' },
    ]);
  });

  it('follows the disk while an editor holds a clean draft and saves against the new version', async () => {
    const application = applicationRuntime();
    const drafts = application.runSync(FileDrafts);
    const writes: { text: string; expectedFingerprint: string }[] = [];
    const input = {
      environmentId: 'open-editor',
      scope: { projectId: 'p', worktreeId: 'w' },
      path: 'note.md',
      writer: {
        write: (value: { text: string; expectedFingerprint: string }) => {
          writes.push({
            text: value.text,
            expectedFingerprint: value.expectedFingerprint,
          });
          return Effect.succeed('v3');
        },
      },
    };
    const draft = await application.runPromise(
      drafts.retain({ ...input, text: 'old disk', fingerprint: 'v1' }),
    );
    draft.claim('editor');
    draft.attachEditor('editor');
    await application.runPromise(
      drafts.retain({ ...input, text: 'new disk', fingerprint: 'v2' }),
    );
    expect(draft.state.value).toMatchObject({
      text: 'new disk',
      savedText: 'new disk',
      fingerprint: 'v2',
      owner: 'editor',
    });
    await application.runPromise(draft.finishEditing('editor', () => {}));
    expect(draft.claim('editor')).toBe(true);
    expect(draft.state.value.text).toBe('new disk');
    await application.runPromise(draft.change('edit of new disk'));
    expect(await application.runPromise(draft.save())).toBe(true);
    expect(writes).toEqual([
      { text: 'edit of new disk', expectedFingerprint: 'v2' },
    ]);
  });

  it.each([
    {
      name: 'an owned unsaved draft',
      owned: true,
      edit: 'unsaved edit',
      seed: { text: 'new disk', fingerprint: 'v2' },
    },
    {
      name: 'a released unsaved draft',
      owned: false,
      edit: 'unsaved edit',
      seed: { text: 'new disk', fingerprint: 'v2' },
    },
    {
      name: 'an owned clean draft read without a version',
      owned: true,
      edit: undefined,
      seed: { text: '', fingerprint: '' },
    },
    {
      name: 'a released clean draft read without a version',
      owned: false,
      edit: undefined,
      seed: { text: '', fingerprint: '' },
    },
  ])('keeps $name when a fresh file seed arrives', async (row) => {
    const application = applicationRuntime();
    const drafts = application.runSync(FileDrafts);
    const input = {
      environmentId: 'kept',
      scope: { projectId: 'p', worktreeId: 'w' },
      path: 'note.md',
      writer: {
        write: () => Effect.fail(new ConnectionError({ message: 'Offline' })),
      },
    };
    const draft = await application.runPromise(
      drafts.retain({ ...input, text: 'old disk', fingerprint: 'v1' }),
    );
    draft.claim('editor');
    if (row.edit) await application.runPromise(draft.change(row.edit));
    if (!row.owned) draft.release('editor');
    await application.runPromise(drafts.retain({ ...input, ...row.seed }));
    expect(draft.state.value).toMatchObject({
      text: row.edit ?? 'old disk',
      savedText: 'old disk',
      fingerprint: 'v1',
      owner: row.owned ? 'editor' : null,
    });
  });

  it('keeps a dirty draft unsaved while offline and accepts a clean draft', async () => {
    const application = applicationRuntime();
    const drafts = application.runSync(FileDrafts);
    const writes: string[] = [];
    let online = false;
    const environmentId = 'offline-draft';
    const draft = await application.runPromise(
      drafts.retain({
        environmentId,
        scope: { projectId: 'p', worktreeId: 'w' },
        path: 'note.md',
        text: 'on disk',
        fingerprint: 'old',
        writer: {
          canWrite: () => online,
          write: ({ text }) =>
            Effect.sync(() => {
              writes.push(text);
              return 'new';
            }),
        },
      }),
    );

    expect(await application.runPromise(drafts.save(environmentId))).toBe(true);
    await application.runPromise(draft.change('unsaved text'));
    expect(await application.runPromise(drafts.save(environmentId))).toBe(
      false,
    );
    expect(draft.state.value).toMatchObject({
      text: 'unsaved text',
      savedText: 'on disk',
      error: null,
    });
    expect(writes).toEqual([]);

    online = true;
    expect(await application.runPromise(drafts.save(environmentId))).toBe(true);
    expect(writes).toEqual(['unsaved text']);
    expect(draft.state.value.savedText).toBe('unsaved text');
  });

  it('preserves a retained draft while its write is in flight', async () => {
    const pending = Promise.withResolvers<string>();
    const { application, draft } = fixture('old disk', 'v1', () =>
      Effect.promise(() => pending.promise),
    );
    await application.runPromise(draft.change('saving edit'));
    const saved = application.runPromise(draft.save());
    await application.runPromise(Effect.yieldNow);
    const drafts = application.runSync(FileDrafts);
    await application.runPromise(
      drafts.retain({
        environmentId: 'portable-draft',
        scope: { projectId: 'project', worktreeId: 'tree' },
        path: 'file.txt',
        text: 'new disk',
        fingerprint: 'v2',
        writer: { write: () => Effect.succeed('unused') },
      }),
    );
    expect(draft.state.value).toMatchObject({
      text: 'saving edit',
      savedText: 'old disk',
      fingerprint: 'v1',
      saving: true,
    });
    pending.resolve('v3');
    expect(await saved).toBe(true);
    expect(draft.state.value).toMatchObject({
      text: 'saving edit',
      savedText: 'saving edit',
      fingerprint: 'v3',
      saving: false,
    });
  });

  it('saves changes made during a write against the newly confirmed fingerprint', async () => {
    const firstWrite = Promise.withResolvers<string>();
    const writes: { text: string; fingerprint: string }[] = [];
    const { draft } = fixture(
      'original',
      'version-1',
      (text, fingerprint) => {
        writes.push({ text, fingerprint });
        return writes.length === 1
          ? Effect.promise(() => firstWrite.promise)
          : Effect.succeed('version-3');
      },
      () => false,
    );
    try {
      await Effect.runPromise(draft.change('first edit'));
      const saving = Effect.runPromise(draft.save());
      const following = Effect.runPromise(draft.save());
      await Effect.runPromise(draft.change('second edit'));
      firstWrite.resolve('version-2');
      expect(await saving).toBe(true);
      expect(await following).toBe(true);
      expect(writes).toEqual([
        { text: 'first edit', fingerprint: 'version-1' },
        { text: 'second edit', fingerprint: 'version-2' },
      ]);
      expect(draft.state.value).toMatchObject({
        text: 'second edit',
        savedText: 'second edit',
        fingerprint: 'version-3',
        saving: false,
        error: null,
      });
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('confirms a save whose answer was lost before saving what was typed since', async () => {
    const sent: string[] = [];
    const { draft } = fixture('original', 'version-1', (text, fingerprint) => {
      sent.push(`${text} over ${fingerprint}`);
      return sent.length === 1
        ? Effect.fail(new ConnectionError({ message: 'Connection lost' }))
        : Effect.succeed(`version-${sent.length}`);
    });
    try {
      await Effect.runPromise(draft.change('first edit'));
      expect(await Effect.runPromise(draft.save())).toBe(false);
      await Effect.runPromise(draft.change('second edit'));
      expect(await Effect.runPromise(draft.save())).toBe(true);
      expect(sent).toEqual([
        'first edit over version-1',
        'first edit over version-1',
        'second edit over version-2',
      ]);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('saves over the version seen on disk and is refused again when that one is gone too', async () => {
    let disk = 'version-2';
    const { draft } = fixture('original', 'version-1', (_text, fingerprint) =>
      fingerprint === disk
        ? Effect.succeed('version-4')
        : Effect.fail(new ContentChangedError()),
    );
    try {
      await Effect.runPromise(draft.change('mine'));
      expect(await Effect.runPromise(draft.save())).toBe(false);
      disk = 'version-3';
      expect(await Effect.runPromise(draft.saveOver('version-2'))).toBe(false);
      expect(draft.blocked).toBe(true);
      expect(await Effect.runPromise(draft.saveOver('version-3'))).toBe(true);
      expect(draft.state.value).toMatchObject({
        text: 'mine',
        savedText: 'mine',
        fingerprint: 'version-4',
        error: null,
      });
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('retains a conflicting draft and refuses another write until explicit reset', async () => {
    const conflict = new ContentChangedError();
    let writes = 0;
    const { draft } = fixture('original', 'version-1', () => {
      writes += 1;
      return Effect.fail(conflict);
    });
    try {
      await Effect.runPromise(draft.change('unsaved'));
      expect(await Effect.runPromise(draft.save())).toBe(false);
      expect(draft.blocked).toBe(true);
      expect(await Effect.runPromise(draft.save())).toBe(false);
      expect(writes).toBe(1);
      expect(draft.state.value).toMatchObject({
        text: 'unsaved',
        savedText: 'original',
        fingerprint: 'version-1',
        error: conflict,
      });
      await Effect.runPromise(draft.reset('disk version', 'version-2'));
      expect(draft.blocked).toBe(false);
      expect(draft.state.value).toMatchObject({
        text: 'disk version',
        savedText: 'disk version',
        fingerprint: 'version-2',
        error: null,
      });
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('admits only one editor owner and ignores another owner releasing it', async () => {
    const { draft } = fixture(
      'text',
      'version',
      () => Effect.succeed('saved'),
      () => false,
    );
    try {
      expect(draft.claim('web')).toBe(true);
      expect(draft.claim('mobile')).toBe(false);
      draft.release('mobile');
      expect(draft.state.value.owner).toBe('web');
      draft.release('web');
      expect(draft.claim('mobile')).toBe(true);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('keeps ownership and avoids saving when an editor reattaches during cleanup', async () => {
    let writes = 0;
    let notifications = 0;
    let detachments = 0;
    const { draft } = fixture(
      'text',
      'version',
      () => {
        writes += 1;
        return Effect.succeed('saved');
      },
      () => false,
    );
    try {
      draft.claim('editor');
      await Effect.runPromise(draft.change('draft'));
      draft.attachEditor('editor');
      const cleanup = Effect.runPromise(
        draft.finishEditing(
          'editor',
          () => {
            notifications += 1;
          },
          () => {
            detachments += 1;
          },
        ),
      );
      draft.attachEditor('editor');
      await cleanup;
      expect(draft.state.value.owner).toBe('editor');
      expect(writes).toBe(0);
      expect(notifications).toBe(0);
      expect(detachments).toBe(0);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('saves a detached editor before leaving without an unsaved warning', async () => {
    const writes: string[] = [];
    const { draft } = fixture(
      'text',
      'version',
      (text) => {
        writes.push(text);
        return Effect.succeed('saved');
      },
      () => false,
    );
    let notifications = 0;
    try {
      draft.claim('editor');
      draft.attachEditor('editor');
      await Effect.runPromise(draft.change('new text'));
      await Effect.runPromise(
        draft.finishEditing('editor', () => {
          notifications += 1;
        }),
      );
      expect(writes).toEqual(['new text']);
      expect(draft.state.value).toMatchObject({
        owner: null,
        text: 'new text',
        savedText: 'new text',
        error: null,
      });
      expect(notifications).toBe(0);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('warns on detachment after an earlier save failure and keeps the unsaved draft', async () => {
    const failure = new ConnectionError({ message: 'Offline' });
    let writes = 0;
    const { draft } = fixture(
      'text',
      'version',
      () => {
        writes += 1;
        return Effect.fail(failure);
      },
      () => false,
    );
    let notifications = 0;
    try {
      draft.claim('editor');
      draft.attachEditor('editor');
      await Effect.runPromise(draft.change('unsaved'));
      expect(await Effect.runPromise(draft.save())).toBe(false);
      await Effect.runPromise(
        draft.finishEditing('editor', () => {
          notifications += 1;
        }),
      );
      expect(notifications).toBe(1);
      expect(writes).toBe(1);
      expect(draft.state.value).toMatchObject({
        owner: null,
        text: 'unsaved',
        savedText: 'text',
        error: failure,
      });
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('warns when restoring original text fails after detachment during an earlier write', async () => {
    const entered = Deferred.makeUnsafe<void>();
    const firstWrite = Deferred.makeUnsafe<string>();
    const detached = Promise.withResolvers<void>();
    const failure = new ConnectionError({ message: 'Offline' });
    const writes: { text: string; fingerprint: string }[] = [];
    let notifications = 0;
    const { draft } = fixture('original', 'version-1', (text, fingerprint) => {
      writes.push({ text, fingerprint });
      if (writes.length > 1) return Effect.fail(failure);
      return Effect.gen(function* () {
        yield* Deferred.succeed(entered, undefined);
        return yield* Deferred.await(firstWrite);
      });
    });
    try {
      draft.claim('editor');
      draft.attachEditor('editor');
      await Effect.runPromise(draft.change('earlier edit'));
      const saving = Effect.runPromise(draft.save());
      await Effect.runPromise(Deferred.await(entered));
      await Effect.runPromise(draft.change('original'));
      const finishing = Effect.runPromise(
        draft.finishEditing(
          'editor',
          () => {
            notifications += 1;
          },
          () => detached.resolve(),
        ),
      );
      await detached.promise;
      await Effect.runPromise(Deferred.succeed(firstWrite, 'version-2'));
      expect(await saving).toBe(false);
      await finishing;
      expect(writes).toEqual([
        { text: 'earlier edit', fingerprint: 'version-1' },
        { text: 'original', fingerprint: 'version-2' },
      ]);
      expect(draft.state.value).toMatchObject({
        owner: null,
        text: 'original',
        savedText: 'earlier edit',
        error: failure,
        saving: false,
      });
      expect(notifications).toBe(1);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('detaches a clean editor without writing or warning', async () => {
    let writes = 0;
    let notifications = 0;
    const { draft } = fixture(
      'text',
      'version',
      () => {
        writes += 1;
        return Effect.succeed('saved');
      },
      () => false,
    );
    try {
      draft.claim('editor');
      draft.attachEditor('editor');
      await Effect.runPromise(
        draft.finishEditing('editor', () => {
          notifications += 1;
        }),
      );
      expect(draft.state.value.owner).toBe(null);
      expect(writes).toBe(0);
      expect(notifications).toBe(0);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });

  it('releases a detached editor and retains its draft when saving fails', async () => {
    const failure = new ConnectionError({ message: 'Offline' });
    const { draft } = fixture(
      'text',
      'version',
      () => Effect.fail(failure),
      () => false,
    );
    let notifications = 0;
    let detachments = 0;
    try {
      draft.claim('editor');
      draft.attachEditor('editor');
      await Effect.runPromise(draft.change('unsaved'));
      await Effect.runPromise(
        draft.finishEditing(
          'editor',
          () => {
            notifications += 1;
          },
          () => {
            detachments += 1;
          },
        ),
      );
      expect(draft.state.value).toMatchObject({
        owner: null,
        text: 'unsaved',
        savedText: 'text',
        error: failure,
      });
      expect(notifications).toBe(1);
      expect(detachments).toBe(1);
    } finally {
      await Effect.runPromise(draft.dispose());
    }
  });
});

it.effect(
  'coalesces rapid edits on the native clock and cancels their timers when the draft is disposed',
  () =>
    Effect.gen(function* () {
      const writes: string[] = [];
      const registry = applicationRuntime().runSync(FileDrafts);
      const draft = yield* registry
        .retain({
          environmentId: 'clock-draft',
          scope: { projectId: 'project', worktreeId: 'tree' },
          path: 'clock.txt',
          text: 'original',
          fingerprint: 'v1',
          writer: {
            write: ({ text }) =>
              Effect.sync(() => {
                writes.push(text);
                return 'v2';
              }),
          },
        })
        .pipe(
          Effect.provideService(FileDraftTiming, {
            autosave: Duration.seconds(1),
            diskNotice: Duration.seconds(2),
          }),
        );
      try {
        yield* draft.change('first');
        yield* TestClock.adjust('500 millis');
        yield* draft.change('second');
        yield* TestClock.adjust('999 millis');
        expect(writes).toEqual([]);
        expect(draft.state.value.savedText).toBe('original');
        yield* TestClock.adjust('1 millis');
        expect(writes).toEqual(['second']);
        expect(draft.state.value).toMatchObject({
          text: 'second',
          savedText: 'second',
          fingerprint: 'v2',
          saving: false,
        });
        yield* draft.change('third');
        yield* draft.dispose();
        yield* TestClock.adjust('2 seconds');
        expect(writes).toEqual(['second']);
        expect(draft.claim('editor')).toBe(false);
        expect(registry.entries({ environmentId: 'clock-draft' }).size).toBe(0);
      } finally {
        yield* draft.dispose();
      }
    }),
);

it.effect(
  'expires each disk notice on the native clock and protects a replacement notice from an old timer',
  () =>
    Effect.gen(function* () {
      const registry = applicationRuntime().runSync(FileDrafts);
      const draft = yield* registry
        .retain({
          environmentId: 'notice-draft',
          scope: { projectId: 'project', worktreeId: 'tree' },
          path: 'notice.txt',
          text: 'original',
          fingerprint: 'v1',
          writer: { write: () => Effect.succeed('v2') },
        })
        .pipe(
          Effect.provideService(FileDraftTiming, {
            autosave: Duration.seconds(1),
            diskNotice: Duration.seconds(2),
          }),
        );
      try {
        yield* draft.noticeDiskChange('viewer', 'disk-v2');
        yield* TestClock.adjust('1 second');
        yield* draft.forgetDiskChange('viewer');
        yield* draft.noticeDiskChange('viewer', 'disk-v3');
        yield* TestClock.adjust('1 second');
        expect([...draft.state.value.diskChanged]).toEqual(['viewer']);
        yield* TestClock.adjust('1 second');
        expect([...draft.state.value.diskChanged]).toEqual([]);
        yield* draft.noticeDiskChange('viewer', 'disk-v4');
        yield* draft.dispose();
        yield* TestClock.adjust('2 seconds');
        expect(registry.entries({ environmentId: 'notice-draft' }).size).toBe(
          0,
        );
      } finally {
        yield* draft.dispose();
      }
    }),
);

it.effect('keeps an admitted save alive when one caller cancels its wait', () =>
  Effect.gen(function* () {
    const entered = yield* Deferred.make<void>();
    const finish = yield* Deferred.make<string>();
    const writes: string[] = [];
    const { draft } = fixture('original', 'v1', (text) =>
      Effect.gen(function* () {
        writes.push(text);
        yield* Deferred.succeed(entered, undefined);
        return yield* Deferred.await(finish);
      }),
    );
    try {
      yield* draft.change('confirmed edit');
      const first = yield* Effect.forkChild(draft.save(), {
        startImmediately: true,
      });
      yield* Deferred.await(entered);
      const following = yield* Effect.forkChild(draft.save(), {
        startImmediately: true,
      });
      yield* Fiber.interrupt(first);
      expect(draft.state.value.saving).toBe(true);
      expect(writes).toEqual(['confirmed edit']);
      yield* Deferred.succeed(finish, 'v2');
      expect(yield* Fiber.join(following)).toBe(true);
      expect(draft.state.value).toMatchObject({
        savedText: 'confirmed edit',
        fingerprint: 'v2',
        saving: false,
      });
    } finally {
      yield* draft.dispose();
    }
  }),
);

it('drains an aborted foreign write before disposal returns and removes its retained entry', async () => {
  const entered = Deferred.makeUnsafe<void>();
  const aborted = Deferred.makeUnsafe<void>();
  const drained = Deferred.makeUnsafe<string>();
  const { draft, application } = fixture('original', 'v1', () =>
    Deferred.succeed(entered, undefined).pipe(
      Effect.andThen(Deferred.await(drained)),
      Effect.onInterrupt(() =>
        Deferred.succeed(aborted, undefined).pipe(
          Effect.andThen(Deferred.await(drained)),
          Effect.asVoid,
        ),
      ),
    ),
  );
  await Effect.runPromise(draft.change('unsaved'));
  const saving = Effect.runPromise(draft.save()).catch(() => false);
  await Effect.runPromise(Deferred.await(entered));
  let disposed = false;
  const disposing = Effect.runPromise(draft.dispose()).then(() => {
    disposed = true;
  });
  await Effect.runPromise(Deferred.await(aborted));
  expect(disposed).toBe(false);
  await Effect.runPromise(Deferred.succeed(drained, 'v2'));
  await disposing;
  await saving;
  expect(draft.state.value.saving).toBe(false);
  expect(
    application.runSync(FileDrafts).entries({ environmentId: 'portable-draft' })
      .size,
  ).toBe(0);
  expect(draft.claim('replacement')).toBe(false);
});
