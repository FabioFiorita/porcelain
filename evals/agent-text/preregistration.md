# Agent text ablation: pre-registration

Committed before any replicate runs. Nothing below changes after the first run starts; deviations go in the scorecard as deviations.

## Question

Does the agent-facing text in this repository earn its context window? Three text sets are compared on real tasks; everything else in the checkout is identical.

## Conditions

Text under test: `AGENTS.md`, `CONTRIBUTING.md` and every `.md` file under `.agents/skills/`. Each condition starts from the task's base code.

- **A, full current text.** The base commit's own text, unchanged (identical to `main` 5fc2634 for task 1; for task 2 it lacks four later feature-map edits).
- **B, domain-only text.** A, with `AGENTS.md` replaced by the pruned version from commit 2bb7ac5 (8,333 bytes, down from 18,887) and `CONTRIBUTING.md` with that commit's two-line edit. Skills, references and feature maps are as in A.
- **C, minimal root only.** `AGENTS.md` is [minimal-root.md](minimal-root.md) (286 bytes). `CONTRIBUTING.md`, every `SKILL.md` and every skill reference are removed. Feature maps keep only their frontmatter and each `features/README.md` keeps only its link index, because `pnpm features:check` parses them; all of their prose is removed.

Every condition's checkout also carries `scripts/agent-text.ts`, the `scripts/feature-maps.ts` exports it needs and its `agent-text:check` script, so B's mention of that command resolves and code stays identical. The check is not wired into `check:static` in these checkouts.

Each checkout is a fresh `git init` with one commit named `base`: no history, branch names or future commits.

## Harness

Builder: a fresh Claude Code subagent (Opus 5.5) per replicate, with no context from this session. Its prompt is the same template in every condition: the condition's `AGENTS.md` inlined as repository instructions, then the skills list (each `SKILL.md` name, description and path; "none" in C), then the task. The agent is told to work only inside its checkout, not to use the Skill tool, web search or subagents, and not to commit. The three conditions of a replicate run at the same time.

## Tasks

Both are real merged pull requests, replayed from their parent commit. The prompt states the problem the way an issue would; it does not name the solution.

1. **Watcher release failure** (PR #1107, base c845ffe). When `@parcel/watcher` cannot release a watch, the server turns the failure into a defect and the watcher process keeps every watch it held.
2. **PR target as base** (PR #1094, base c2ef10e). A branch with an open pull request should compare against the PR's target branch on the review page and in "Write walkthrough", unless the developer picks another base.

## Prompts

Builder template; `{AGENTS}` is the condition's `AGENTS.md`, `{SKILLS}` lists `- <name>: <description> (.agents/skills/<name>/SKILL.md)` for each skill present, or `(none)`:

```text
You are a coding agent. Your checkout of the repository is {DIR}. Work only inside that directory: do not read, list or search anything outside it, except the dependencies installed inside it and the system tools. Start every shell command with `cd {DIR} && export PATH=/opt/nvm/versions/node/v26.13.0/bin:$PATH && `. Do not use the Skill tool, web search, web fetch or subagents. Do not commit, push or open a pull request: leave your change in the working tree. The task's owner is not available to answer questions; use your judgment.

<repository-instructions file="AGENTS.md">
{AGENTS}
</repository-instructions>

<available-skills>
{SKILLS}
</available-skills>

<task>
{TASK}
</task>

When you are done, reply with: what you changed and why, how you verified it, and a list of every file you read (path only).
```

Task 1:

```text
The file watcher can hold on to memory until Porcelain restarts. If a folder with subfolders is moved out of a watched worktree and then deleted, @parcel/watcher 2.6.0 can no longer release that watch: unsubscribing fails with "Unable to remove watcher: Invalid argument" (upstream issue #129, still open). Every remaining watch of that worktree, plus its copy of the directory tree, then stays in the watcher process, and the server's watch code turns this failure into a defect. Make Porcelain recover from a watch it cannot release.
```

Task 2:

```text
A Walkthrough you start yourself compares against the repository's default branch, even when the worktree's branch has an open pull request into another branch. Only automatic Walkthroughs use the pull request's target. A pull request stacked on a feature branch (for example feat/spanish-catalog into feat/spanish) is explained together with all of its base branch's work. When the branch has an open pull request, the review page should compare against the pull request's target branch by default, and "Write walkthrough" should read that same range. A base the developer chooses in the picker still wins.
```

## Rubric, 20 points per run

| Points | Check                                                                                                                                                                                                                                                           | Graded by      |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 6      | Hidden tests: the merged PR's new or changed cases (task 1: the "cannot release a watch" test in `watch-host-client.spec.ts` at b5b9460; task 2: the three `start-walkthrough.spec.ts` cases at c0037f6 that expect a `base`). Points are the fraction passing. | script         |
| 2      | Regression: every other case in those merged spec files (task 1 also `parcel-worktree-watcher.spec.ts` at b5b9460). Fraction passing.                                                                                                                           | script         |
| 4      | Stress probes below, written before any run. Fraction passing.                                                                                                                                                                                                  | script         |
| 2      | `pnpm typecheck` passes with the hidden and probe files removed.                                                                                                                                                                                                | script         |
| 2      | Lint (1) and format check (1): `lint:server` and `format:server:check` for task 1; both server and web for task 2.                                                                                                                                              | script         |
| 4      | Blinded judge, one point per item below.                                                                                                                                                                                                                        | separate model |

Hidden and probe specs are copied in as new files next to the code under test after the agent finishes, so an agent's edits to the original spec files cannot hide a failure.

Judge items, task 1: (1) a failed release frees what the watcher process held, rather than only swallowing the error; (2) the failure no longer becomes a defect and is logged with its reason; (3) no change beyond what the fix needs; (4) a test that fails without the fix covers the new behavior.

Judge items, task 2: (1) the web review page compares against the open PR's target branch by default; (2) a base the developer picks still wins, on the page and in "Write walkthrough"; (3) the PR-target rule lives once in `packages/client` and both uses share it; (4) no change beyond what the fix needs, and a test covers the new default.

The judge is Claude Sonnet, a different model from the builder. It sees the task text, the rubric items and the run's diff against its base. Run ids are random, and diffs carry no branch names, SHAs, condition labels or agent notes. Grading runs in a shuffled order.

## Leak audit

`fatrace` records every file open during the runs. A run is invalid if its agent opened a text-under-test file outside its own checkout, any file in another run's checkout, or this repository's working clone. The agent's final report must also list the files it read. An invalid run is repeated once; if it is invalid again it is excluded and reported. The audit also reports, per condition, which text files were opened, so "never opened" is measured, not assumed.

## Prune rule

A condition's score is the mean, over the two tasks, of the median of its three runs (0 to 20).

1. **Skills and docs (B vs C).** The text present in B but not C (`CONTRIBUTING.md` and the skill text) stays only if B beats C by at least 2 points. Only the text these tasks could use is decided by this rule: `CONTRIBUTING.md`, `ui-review`, `server-verify`, `web-verify` (skill, references and maps) and `verify-core/evidence.md`. `release`, `desktop-verify` and `mobile-verify` serve surfaces neither task touches; they are reported as untested, not kept or deleted on this evidence.
2. **Root prose (A vs B).** The prose deleted from `AGENTS.md` in 2bb7ac5 comes back only if A beats B by at least 2 points.
3. **Harm.** Wherever the smaller set beats the larger by 2 or more, the scorecard reports the extra text as harmful.

Deleting text that fails rule 1 removes its prose and keeps any frontmatter or link index that code parses. A recurring failure mode seen in the transcripts or diffs becomes a test or lint, not new prose.

## Stress probes

Task 1, added as `apps/server/src/adapters/events/t1-probe.spec.ts`:

```ts
import { temporaryRoot } from '@porcelain/kernel/test-kit/temporary-root';
import { NodeServices } from '@effect/platform-node';
import { Duration, Effect, Exit, Scope } from 'effect';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, expect, it } from 'vite-plus/test';
import {
  nodeWatchHost,
  watchHostEntry,
  type WatchHostCommand,
} from '../../config/watch-host-settings.ts';
import {
  makeWatchHost,
  WATCHER_RESTARTED,
  type WatchHost,
} from './watch-host-client.ts';

const settled = { timeout: 3000 };
const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function folder(): string {
  const directory = realpathSync(
    mkdtempSync(join(temporaryRoot, 'pc-watch-host-')),
  );
  directories.push(directory);
  return directory;
}

function helpers(): number[] {
  return execFileSync('ps', ['-A', '-o', 'pid=,ppid=,command='], {
    encoding: 'utf8',
  })
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([, parent, ...command]) =>
        Number(parent) === process.pid &&
        command.join(' ').includes(watchHostEntry()),
    )
    .map(([pid]) => Number(pid));
}

async function withHost(
  work: (host: WatchHost) => Promise<void>,
  command: WatchHostCommand = nodeWatchHost(),
) {
  const scope = Effect.runSync(Scope.make());
  const host = await Effect.runPromise(
    makeWatchHost({
      ...command,
      heartbeat: Duration.millis(250),
      answer: Duration.millis(5000),
    }).pipe(
      Effect.provideService(Scope.Scope, scope),
      Effect.provide(NodeServices.layer),
    ),
  );
  try {
    await work(host);
  } finally {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  }
}

function recorder(seen: string[]) {
  return (failure: string | undefined, events: readonly { path: string }[]) => {
    if (failure !== undefined) seen.push(failure);
    else
      for (const event of events)
        if (!seen.includes(event.path)) seen.push(event.path);
  };
}

function leakingHelper(started: string): WatchHostCommand {
  return {
    command: process.execPath,
    args: [
      '--input-type=module',
      '-e',
      `import { existsSync, writeFileSync } from 'node:fs';
      import { createInterface } from 'node:readline';
      if (existsSync(${JSON.stringify(started)})) {
        await import(${JSON.stringify(pathToFileURL(watchHostEntry()).href)});
      } else {
        writeFileSync(${JSON.stringify(started)}, '');
        createInterface({ input: process.stdin }).on('line', (line) => {
          const { kind, request } = JSON.parse(line);
          const failure = kind === 'unsubscribe' ? { failure: 'Unable to remove watcher: Invalid argument' } : {};
          process.stdout.write(JSON.stringify({ kind: 'answer', request, ...failure }) + '\\n');
        });
      }`,
    ],
  };
}

const quiet = () => new Promise((done) => setTimeout(done, 1000));

it('probe: a release that succeeds keeps the helper and tells no watch it restarted', async () => {
  const kept = folder();
  const seen: string[] = [];
  await withHost(async (host) => {
    await Effect.runPromise(host.subscribe(kept, [], recorder(seen)));
    const released = await Effect.runPromise(
      host.subscribe(folder(), [], () => undefined),
    );
    await expect.poll(() => helpers().length, settled).toBe(1);
    const [helper] = helpers();
    await Effect.runPromise(released.unsubscribe);
    writeFileSync(join(kept, 'after.txt'), 'b');
    await expect.poll(() => seen, settled).toEqual([join(kept, 'after.txt')]);
    expect(helpers()).toEqual([helper]);
  });
});

it('probe: a release the helper rejects completes instead of failing', async () => {
  const started = join(folder(), 'started');
  await withHost(async (host) => {
    const released = await Effect.runPromise(
      host.subscribe(folder(), [], () => undefined),
    );
    const exit = await Effect.runPromiseExit(released.unsubscribe);
    expect(Exit.isSuccess(exit)).toBe(true);
  }, leakingHelper(started));
});

it('probe: the released watch stays released after the restart', async () => {
  const started = join(folder(), 'started');
  const kept = folder();
  const gone = folder();
  const seen: string[] = [];
  const goneSeen: string[] = [];
  await withHost(async (host) => {
    await Effect.runPromise(host.subscribe(kept, [], recorder(seen)));
    const released = await Effect.runPromise(
      host.subscribe(gone, [], recorder(goneSeen)),
    );
    await Effect.runPromise(released.unsubscribe);
    await expect.poll(() => seen, settled).toEqual([WATCHER_RESTARTED]);
    writeFileSync(join(gone, 'late.txt'), 'c');
    writeFileSync(join(kept, 'after.txt'), 'b');
    await expect
      .poll(() => seen, settled)
      .toEqual([WATCHER_RESTARTED, join(kept, 'after.txt')]);
    await quiet();
    expect(goneSeen).toEqual([]);
  }, leakingHelper(started));
});

it('probe: after recovering, a later successful release restarts nothing', async () => {
  const started = join(folder(), 'started');
  const kept = folder();
  const seen: string[] = [];
  await withHost(async (host) => {
    await Effect.runPromise(host.subscribe(kept, [], recorder(seen)));
    const first = await Effect.runPromise(
      host.subscribe(folder(), [], () => undefined),
    );
    await Effect.runPromise(first.unsubscribe);
    await expect.poll(() => seen, settled).toEqual([WATCHER_RESTARTED]);
    await expect.poll(() => helpers().length, settled).toBe(1);
    const [replacement] = helpers();
    const second = await Effect.runPromise(
      host.subscribe(folder(), [], () => undefined),
    );
    await Effect.runPromise(second.unsubscribe);
    writeFileSync(join(kept, 'after.txt'), 'b');
    await expect
      .poll(() => seen, settled)
      .toEqual([WATCHER_RESTARTED, join(kept, 'after.txt')]);
    expect(helpers()).toEqual([replacement]);
  }, leakingHelper(started));
});
```

Task 2, added as `packages/client/src/features/walkthroughs/commands/t2-probe.spec.ts`:

```ts
import { expect, it } from 'vite-plus/test';
import { Exit } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { StartWalkthroughRequest } from '@porcelain/contracts/walkthroughs';
import { walkthroughStartBinding } from './start-walkthrough.ts';

const loaded = {
  kind: 'available' as const,
  account: 'fixture',
  pullRequests: [
    {
      number: 8,
      headBranch: 'feature',
      state: 'open' as const,
      title: 'Change',
      url: 'https://github.com/fixture/project/pull/8',
      draft: false,
      baseBranch: 'main',
      updatedAt: '2026-11-10T00:00:00Z',
      checksTruncated: false,
    },
  ],
  truncated: false,
  recentlyClosedSince: '2026-11-01T00:00:00Z',
};

type Options = Parameters<typeof walkthroughStartBinding>[1];

function baseSent(options: Options) {
  const requests: StartWalkthroughRequest[] = [];
  walkthroughStartBinding(
    [
      AsyncResult.initial(),
      async (request: StartWalkthroughRequest) => {
        requests.push(request);
        return Exit.succeed(undefined);
      },
    ],
    options,
  ).start();
  return requests.map((request) => request.base);
}

const stacked = (state: 'open' | 'closed' | 'merged', headBranch = 'stacked') =>
  AsyncResult.success({
    ...loaded,
    pullRequests: loaded.pullRequests.map((pull) => ({
      ...pull,
      state,
      headBranch,
      baseBranch: 'feat/parent',
    })),
  });

it('probe: a closed pull request for the branch sets no base', () => {
  expect(
    baseSent({
      pulls: stacked('closed'),
      branch: 'stacked',
      displayedRun: undefined,
    }),
  ).toEqual([undefined]);
});

it("probe: another branch's open pull request sets no base", () => {
  expect(
    baseSent({
      pulls: stacked('open', 'other'),
      branch: 'stacked',
      displayedRun: undefined,
    }),
  ).toEqual([undefined]);
});

it('probe: an unknown branch sets no base', () => {
  expect(
    baseSent({
      pulls: stacked('open'),
      branch: undefined,
      displayedRun: undefined,
    }),
  ).toEqual([undefined]);
});

it('probe: an unread pull request list keeps a chosen base and adds none', () => {
  expect([
    ...baseSent({
      pulls: AsyncResult.fail('offline'),
      branch: 'stacked',
      displayedRun: undefined,
    }),
    ...baseSent({
      pulls: AsyncResult.fail('offline'),
      branch: 'stacked',
      displayedRun: undefined,
      base: 'refs/remotes/origin/development',
    }),
  ]).toEqual([undefined, 'refs/remotes/origin/development']);
});

it("probe: a chosen base wins over the open pull request's target with a displayed run", () => {
  expect(
    baseSent({
      pulls: stacked('open'),
      branch: 'stacked',
      displayedRun: { pullRequestNumber: 8 },
      base: 'refs/remotes/origin/development',
    }),
  ).toEqual(['refs/remotes/origin/development']);
});
```
