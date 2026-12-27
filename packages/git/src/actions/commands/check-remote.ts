import { Effect } from 'effect';
import type { GitLimits } from '../../shared/dtos/git-limits.ts';
import { gitWrite } from '../../shared/commands/run-git.ts';
import { shortBranchName } from '../../shared/parsers/refs.ts';
import { readBranchTracking } from '../../inspection/index.ts';
import type { ActionFailure, ActionPlatform } from '../dtos/action-failure.ts';
import type { RemoteCheck, RemoteMove } from '../dtos/remote-check.ts';
import type { GitProcessRunner } from '../interfaces/git-process-runner.ts';
import { processFailure } from '../parsers/parse-process-result.ts';
import { quietSshCommand } from '../parsers/quiet-ssh-command.ts';
import { inspectActionRemote } from './inspect-action-remote.ts';
import { readActionBranch } from './read-action-branch.ts';
import { readActionCommand } from './read-action-command.ts';
import { readOptionalActionOid } from './read-optional-action-oid.ts';
import { updateFetchTrackingRef } from './update-fetch-tracking-ref.ts';

const CHECKED_REF = 'refs/porcelain/fetch/checked';

const NEEDS_PERSON =
  /Permission denied|Authentication failed|Host key verification failed|could not read (?:Username|Password)|unable to get password|terminal prompts disabled|requested URL returned error: 40[13]/iu;

const commandsIn = (checkout: string, limits: GitLimits): GitProcessRunner => ({
  limits,
  execute: (args, input) =>
    gitWrite(checkout, args, limits, input === undefined ? {} : { input }),
});

export const checkRemote = Effect.fn('Git.checkRemote')(function* (
  checkout: string,
  limits: GitLimits,
): Effect.fn.Return<RemoteCheck, ActionFailure, ActionPlatform> {
  const git = commandsIn(checkout, limits);
  const branch = yield* readActionBranch(git);
  const tracking =
    branch === null
      ? undefined
      : yield* readBranchTracking(checkout, shortBranchName(branch), limits);
  if (!tracking?.remoteName || !tracking.sourceRef)
    return { kind: 'no-remote' };
  if (tracking.remoteName === '.') return { kind: 'no-remote' };
  const { sourceRef } = tracking;
  const remote = yield* inspectActionRemote(git, {
    action: 'fetch',
    remoteName: tracking.remoteName,
    sourceRef,
  });
  const configured = yield* git.execute(['config', '--get', 'core.sshCommand']);
  const quietly = (args: readonly string[]) =>
    gitWrite(checkout, args, limits, {
      timeoutMs: limits.actions.remoteCheckTimeoutMs,
      sshCommand: quietSshCommand(
        configured.stdout.toString('utf8'),
        process.env.SSH_AUTH_SOCK,
      ),
      config: ['credential.interactive=false'],
    });

  const listed = yield* quietly(['ls-remote', remote.name, sourceRef]);
  if (processFailure(listed)) return unanswered(listed.stderr);
  const [there] = listed.stdout.toString('utf8').split('\t');
  if (!there) return { kind: 'no-remote' };
  const from = yield* readOptionalActionOid(git, remote.trackingRef);
  if (there === from) return { kind: 'up-to-date' };

  const fetched = yield* quietly([
    'fetch',
    '--quiet',
    '--no-tags',
    '--no-prune',
    '--no-prune-tags',
    '--no-recurse-submodules',
    '--no-write-fetch-head',
    '--refmap=',
    remote.name,
    `+${sourceRef}:${CHECKED_REF}`,
  ]);
  if (processFailure(fetched)) return unanswered(fetched.stderr);
  const to = (yield* readActionCommand(git, [
    'rev-parse',
    '--verify',
    `${CHECKED_REF}^{commit}`,
  ])).trimEnd();
  return { kind: 'moved', trackingRef: remote.trackingRef, from, to };
});

export const recordRemoteMove = Effect.fn('Git.recordRemoteMove')(function* (
  checkout: string,
  move: RemoteMove,
  limits: GitLimits,
): Effect.fn.Return<void, ActionFailure, ActionPlatform> {
  const git = commandsIn(checkout, limits);
  yield* updateFetchTrackingRef(git, move.trackingRef, move.to, move.from);
  yield* git.execute(['update-ref', '-d', CHECKED_REF]);
});

function unanswered(stderr: Buffer): RemoteCheck {
  return {
    kind: NEEDS_PERSON.test(stderr.toString('utf8'))
      ? 'needs-person'
      : 'unreachable',
  };
}
