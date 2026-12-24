import { Effect } from 'effect';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { ActionRemote } from '../dtos/git-action-snapshot.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';

const readReflog = Effect.fn('Git.readReflog')(function* (
  process: GitProcessRunner,
  ref: string,
) {
  const reflog = yield* process.execute([
    'log',
    '--walk-reflogs',
    '--date=unix',
    '--format=%gd%x09%H%x09%gs',
    ref,
    '--',
  ]);
  return reflog.stdout
    .toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [entry = '', oid, action = ''] = line.split('\t');
      return { at: Number(/@\{(\d+)\}$/.exec(entry)?.[1]), oid, action };
    });
});

export const pushedFromHere = Effect.fn('Git.pushedFromHere')(function* (
  process: GitProcessRunner,
  branchRef: string,
  remote: ActionRemote,
  destinationRef: string,
): Effect.fn.Return<boolean, ActionFailure, ActionPlatform> {
  const key = `branch.${shortBranchName(branchRef)}`;
  const followed = yield* process.execute(['config', '--get', `${key}.remote`]);
  const merged = yield* process.execute(['config', '--get', `${key}.merge`]);
  if (
    followed.stdout.toString('utf8').trimEnd() === remote.name &&
    merged.stdout.toString('utf8').trimEnd() === destinationRef
  )
    return true;
  const moves = yield* readReflog(process, branchRef);
  const made =
    moves.find(({ action }) => /^branch: (Created|Reset)/.test(action)) ??
    moves.at(-1);
  const madeAt = made?.at ?? 0;
  const copies = yield* readReflog(process, remote.trackingRef);
  return copies.some(
    ({ at, action }) => action === 'update by push' && at > madeAt,
  );
});

const MADE_ELSEWHERE = /^$|^(branch|reset|fetch|clone)\b|fast-forward$/i;

export const readTakenName = Effect.fn('Git.readTakenName')(function* (
  process: GitProcessRunner,
  branchRef: string,
  remote: ActionRemote,
  destinationRef: string,
  sourceOid: string,
): Effect.fn.Return<
  'made here' | 'already contained' | 'has other commits',
  ActionFailure,
  ActionPlatform
> {
  const listed = yield* process.execute([
    'ls-remote',
    '--heads',
    remote.url,
    destinationRef,
  ]);
  const tip = listed.stdout
    .toString('utf8')
    .split('\n')
    .map((line) => line.split('\t'))
    .find(([, ref]) => ref === destinationRef)?.[0];
  if (!tip) return 'already contained';
  const contained = yield* process.execute([
    'merge-base',
    '--is-ancestor',
    tip,
    sourceOid,
  ]);
  const held = (yield* readReflog(process, branchRef)).some(
    ({ oid, action }) => oid === tip && !MADE_ELSEWHERE.test(action),
  );
  if (held) {
    const copies = yield* process.execute([
      'for-each-ref',
      `--contains=${tip}`,
      '--format=%(refname)',
      'refs/remotes',
    ]);
    const ownCopy = `/${shortBranchName(destinationRef)}`;
    const elsewhere = copies.stdout
      .toString('utf8')
      .split('\n')
      .some((ref) => ref !== '' && !ref.endsWith(ownCopy));
    if (copies.exitCode === 0 && !elsewhere) return 'made here';
  }
  return contained.exitCode === 0 ? 'already contained' : 'has other commits';
});
