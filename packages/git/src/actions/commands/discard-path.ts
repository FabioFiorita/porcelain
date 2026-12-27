import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { GitOrdinaryChange } from '../../inspection/index.ts';
import type { GitActionCommand, GitActionOutcome } from '../dtos/git-action.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { selectHunk } from '../parsers/select-hunk.ts';
import { readActionCommand } from './read-action-command.ts';
import { readActionStatus } from './read-action-status.ts';
import { saveRecoveryBlob } from './save-recovery-blob.ts';

type DiscardCommand = GitActionCommand<'discard'>;

const PATCH_ARGS = [
  '--no-ext-diff',
  '--no-textconv',
  '--no-color',
  '--submodule=short',
  '--src-prefix=a/',
  '--dst-prefix=b/',
];

export const discardPath = Effect.fn('Git.discardPath')(function* (
  process: GitProcessRunner,
  command: DiscardCommand,
): Effect.fn.Return<GitActionOutcome, ActionFailure, ActionPlatform> {
  if (command.intent.hunk)
    return yield* discardHunk(process, command, command.intent.hunk);
  const path = command.intent.path;
  const renamed = (yield* readActionStatus(process)).find(
    (change): change is GitOrdinaryChange =>
      'kind' in change && change.kind === 'renamed' && change.newPath === path,
  );
  if (renamed?.oldPath)
    return yield* discardRename(process, command, renamed.oldPath);
  const saved = yield* process.execute([
    '--literal-pathspecs',
    'stash',
    'push',
    '--include-untracked',
    '--message',
    `Porcelain discarded ${path}`,
    '--',
    path,
  ]);
  const failure = processFailure(saved);
  if (failure) return failure;
  if (/No local changes to save/iu.test(saved.stdout.toString('utf8')))
    return { state: 'no-change', refreshRequired: false };
  const restoreStashOid = (yield* readActionCommand(process, [
    'rev-parse',
    '--verify',
    'refs/stash',
  ])).trimEnd();
  return {
    state: 'succeeded',
    result: {
      stashOid: restoreStashOid,
      stashRetained: true,
      restoreStashOid,
      restoreIndex: true,
    },
    refreshRequired: true,
  };
});

const discardHunk = Effect.fn('Git.discardHunk')(function* (
  process: GitProcessRunner,
  command: DiscardCommand,
  hunk: { scope: 'staged' | 'unstaged'; startLine: number; endLine: number },
): Effect.fn.Return<GitActionOutcome, ActionFailure, ActionPlatform> {
  const staged = hunk.scope === 'staged';
  const diff = yield* readActionCommand(process, [
    '--literal-pathspecs',
    'diff',
    ...(staged ? ['--cached'] : []),
    ...PATCH_ARGS,
    '--diff-algorithm=myers',
    '--no-indent-heuristic',
    '--inter-hunk-context=0',
    '--unified=0',
    '--',
    command.intent.path,
  ]);
  const selection = selectHunk(diff, hunk);
  if (selection.kind === 'partial')
    return yield* new GitActionRejectedError({
      reason: 'UNSUPPORTED_CONFIGURATION',
      detail:
        'The selected lines cover only part of a change. Select the whole change to discard it.',
    });
  if (selection.kind === 'missing')
    return yield* new GitActionRejectedError({
      reason: 'CHANGED_SINCE_LOOKED',
      detail: 'These lines changed after you looked at them.',
    });
  const saved = yield* saveRecoveryBlob(process, {
    id: command.id,
    path: command.intent.path,
    kind: 'hunk',
    cached: staged ? selection.patch : '',
    unstaged: staged ? '' : selection.patch,
    zero: true,
  });
  if ('failure' in saved) return saved.failure;
  const applied = yield* process.execute(
    [
      'apply',
      '--reverse',
      ...(staged ? ['--index'] : []),
      '--unidiff-zero',
      '--whitespace=nowarn',
      '-',
    ],
    selection.patch,
  );
  const applyFailure = processFailure(applied);
  if (applyFailure) return applyFailure;
  return {
    state: 'succeeded',
    result: { restoreStashOid: saved.oid, stashRetained: true },
    refreshRequired: true,
  };
});

const discardRename = Effect.fn('Git.discardRename')(function* (
  process: GitProcessRunner,
  command: DiscardCommand,
  renamedFrom: string,
): Effect.fn.Return<GitActionOutcome, ActionFailure, ActionPlatform> {
  const path = command.intent.path;
  const paths = [renamedFrom, path];
  const cached = yield* readActionCommand(process, [
    '--literal-pathspecs',
    'diff',
    '--cached',
    ...PATCH_ARGS,
    '--binary',
    '--full-index',
    '--',
    ...paths,
  ]);
  const unstaged = yield* readActionCommand(process, [
    '--literal-pathspecs',
    'diff',
    ...PATCH_ARGS,
    '--binary',
    '--full-index',
    '--',
    ...paths,
  ]);
  yield* requireRestorable(process, cached, ['--cached']);
  yield* requireRestorable(process, unstaged, []);
  const saved = yield* saveRecoveryBlob(process, {
    id: command.id,
    path,
    kind: 'rename',
    cached,
    unstaged,
    zero: false,
  });
  if ('failure' in saved)
    return yield* new GitActionRejectedError({
      reason: saved.failure.reason ?? 'GIT_REJECTED',
    });
  for (const args of [
    [
      '--literal-pathspecs',
      'restore',
      '--source=HEAD',
      '--staged',
      '--worktree',
      '--',
      renamedFrom,
    ],
    [
      '--literal-pathspecs',
      'rm',
      '-f',
      '--cached',
      '--ignore-unmatch',
      '--',
      path,
    ],
    ['--literal-pathspecs', 'clean', '-f', '--', path],
  ]) {
    const reverted = yield* process.execute(args);
    const failure = processFailure(reverted);
    if (failure) return failure;
  }
  return {
    state: 'succeeded',
    result: {
      restoreStashOid: saved.oid,
      stashRetained: true,
      restoreIndex: true,
    },
    refreshRequired: true,
  };
});

const requireRestorable = Effect.fn('Git.requireRestorable')(function* (
  process: GitProcessRunner,
  patch: string,
  where: readonly string[],
): Effect.fn.Return<void, ActionFailure, ActionPlatform> {
  if (!patch) return;
  const checked = yield* process.execute(
    ['apply', '--check', '--reverse', ...where, '--whitespace=nowarn', '-'],
    patch,
  );
  const failure = processFailure(checked);
  if (failure)
    return yield* new GitActionRejectedError({
      reason: failure.reason ?? 'GIT_REJECTED',
      detail:
        'Porcelain could not make a copy of this change that it can restore, so nothing was discarded. Discard it from a terminal instead.',
    });
});
