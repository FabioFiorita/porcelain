import type {
  StartWalkthroughRequest,
  readWalkthroughResponseSchema,
  WalkthroughContent,
  WalkthroughStop,
} from '@porcelain/contracts/walkthroughs';
import type { ReadChangesResponse } from '@porcelain/contracts/changes';

export type WalkthroughRead = typeof readWalkthroughResponseSchema.Type;
export type WalkthroughRun = NonNullable<WalkthroughRead['walkthrough']>;
export type WalkthroughFailure = Extract<
  WalkthroughRun['state'],
  { status: 'failed' }
>['failure'];
export type WalkthroughWriter = WalkthroughRun['writer'];

export type WalkthroughPhase =
  | { kind: 'unwritten'; olderVersion?: boolean | undefined }
  | { kind: 'writing'; run: WalkthroughRun }
  | { kind: 'failed'; run: WalkthroughRun; failure: WalkthroughFailure }
  | {
      kind: 'ready';
      run: WalkthroughRun;
      content: WalkthroughContent;
      freshness: WalkthroughRead['freshness'];
      attempt?: WalkthroughRun | undefined;
    };

export const OLDER_VERSION_TEXT =
  'The last walkthrough here was written by an older version of Porcelain and can’t be shown.';

export function walkthroughPhase(read: WalkthroughRead): WalkthroughPhase {
  const run = read.walkthrough;
  if (run === undefined)
    return { kind: 'unwritten', olderVersion: read.olderVersion };
  switch (run.state.status) {
    case 'queued':
    case 'running':
      return { kind: 'writing', run };
    case 'failed':
      return { kind: 'failed', run, failure: run.state.failure };
    case 'ready':
      return {
        kind: 'ready',
        run,
        content: run.state.content,
        freshness: read.freshness,
        attempt: read.attempt,
      };
  }
}

export type FirstDocument = 'walkthrough' | 'changes';

export function firstDocument(read: WalkthroughRead): FirstDocument {
  return read.walkthrough === undefined ? 'changes' : 'walkthrough';
}

type ChangedFile = { path: string; oldPath?: string | undefined };

export function stopPaths(
  stop: WalkthroughStop,
  renames: readonly ChangedFile[] = [],
): readonly string[] {
  const cited = [
    ...stop.excerpts.map((excerpt) => excerpt.path),
    ...stop.files.flatMap((group) => group.paths),
  ];
  const renamed = renames.flatMap((file) =>
    file.oldPath !== undefined && cited.includes(file.oldPath)
      ? [file.path]
      : [],
  );
  return [...new Set([...cited, ...renamed])];
}

export type FailureCopy = {
  title: string;
  message: string;
  command?: string;
};

const WRITER_NAMES: Record<WalkthroughWriter['provider'], string> = {
  claude: 'Claude',
  codex: 'Codex',
};

const SIGN_IN_COMMANDS: Record<WalkthroughWriter['provider'], string> = {
  claude: 'claude auth login',
  codex: 'codex login',
};

export function walkthroughFailureCopy(
  failure: WalkthroughFailure,
  writer: WalkthroughWriter,
): FailureCopy {
  const name = WRITER_NAMES[writer.provider];
  switch (failure.kind) {
    case 'signed_out':
      if (writer.profile)
        return {
          title: `Sign in to the selected ${name} profile on the connected computer, then try again.`,
          message:
            'Use the configuration directory shown in Settings → Changes & Git.',
        };
      return {
        title: `Sign in to ${name} again with ${SIGN_IN_COMMANDS[writer.provider]}, then try again.`,
        message: '',
        command: SIGN_IN_COMMANDS[writer.provider],
      };
    case 'agent_not_installed':
      return {
        title: `${name} isn't installed here.`,
        message: failure.message,
      };
    case 'timed_out':
      return {
        title: 'The walkthrough took too long.',
        message: failure.message,
      };
    case 'unavailable':
      return {
        title: `${name} can't work right now.`,
        message: failure.message,
      };
    case 'unusable_output':
      return {
        title: `${name} wrote something unreadable.`,
        message: failure.message,
      };
    case 'other':
      return {
        title: "The walkthrough didn't finish.",
        message: failure.message,
      };
  }
}

const FAILURE_KINDS: ReadonlySet<string> = new Set([
  'signed_out',
  'agent_not_installed',
  'timed_out',
  'unavailable',
  'unusable_output',
  'other',
] satisfies WalkthroughFailure['kind'][]);

function isFailureKind(kind: unknown): kind is WalkthroughFailure['kind'] {
  return typeof kind === 'string' && FAILURE_KINDS.has(kind);
}

export function walkthroughStartFailure(error: unknown): WalkthroughFailure {
  if (
    typeof error === 'object' &&
    error !== null &&
    'kind' in error &&
    'message' in error &&
    isFailureKind(error.kind) &&
    typeof error.message === 'string'
  )
    return { kind: error.kind, message: error.message };
  return {
    kind: 'other',
    message:
      error instanceof Error && error.message !== ''
        ? error.message
        : 'Porcelain could not start the walkthrough.',
  };
}

export function walkthroughStartRequest(input: {
  pullRequests:
    | readonly {
        number: number;
        headBranch: string;
        state: string;
        crossRepository?: boolean | undefined;
      }[]
    | undefined;
  branch: string | undefined;
  displayedRun: Pick<WalkthroughRun, 'pullRequestNumber'> | undefined;
  base?: string | undefined;
  writer?: StartWalkthroughRequest['writer'];
}): StartWalkthroughRequest {
  const listed =
    input.branch === undefined
      ? undefined
      : input.pullRequests?.find(
          (pull) =>
            pull.headBranch === input.branch &&
            pull.state === 'open' &&
            pull.crossRepository !== true,
        )?.number;
  const pullRequestNumber = listed ?? input.displayedRun?.pullRequestNumber;
  return {
    ...(input.base === undefined ? {} : { base: input.base }),
    ...(pullRequestNumber === undefined ? {} : { pullRequestNumber }),
    ...(input.writer === undefined ? {} : { writer: input.writer }),
  };
}

export function walkthroughTabTitle(read: WalkthroughRead) {
  const phase = walkthroughPhase(read);
  return phase.kind === 'ready'
    ? plainText(phase.content.title).replace(/\.$/, '')
    : 'Walkthrough';
}

export function plainText(text: string) {
  return text.replaceAll('`', '');
}

export type RichPart =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string };

export function richParts(text: string): readonly RichPart[] {
  return text
    .split(/(`[^`]+`)/)
    .filter((part) => part !== '')
    .map((part) =>
      part.length > 2 && part.startsWith('`') && part.endsWith('`')
        ? { kind: 'code', text: part.slice(1, -1) }
        : { kind: 'text', text: part },
    );
}

type CodeFile = ChangedFile & {
  comparisons?:
    | ReadChangesResponse['changes'][number]['comparisons']
    | undefined;
};

export function walkthroughCodeScopes({
  branch,
  worktree,
  only,
}: {
  branch: readonly CodeFile[];
  worktree: readonly CodeFile[];
  only?: readonly string[] | undefined;
}) {
  const paths = (files: readonly CodeFile[]) => [
    ...new Set(
      files
        .filter(
          (file) =>
            only === undefined ||
            only.includes(file.path) ||
            (file.oldPath !== undefined && only.includes(file.oldPath)),
        )
        .map((file) => file.path),
    ),
  ];
  const working = worktree.flatMap((file) => [
    file,
    ...(file.comparisons ?? []).flatMap((comparison) =>
      'oldPath' in comparison
        ? [{ path: file.path, oldPath: comparison.oldPath }]
        : [],
    ),
  ]);
  return { branch: paths(branch), worktree: paths(working) };
}

export type ReviewCode = { branch: string[]; worktree: string[] };

export function reviewCodeCount(code: ReviewCode) {
  return new Set([...code.branch, ...code.worktree]).size;
}

export function reviewCodeIn(code: ReviewCode, side: keyof ReviewCode) {
  const here = new Set(code[side]);
  const other = side === 'branch' ? code.worktree : code.branch;
  return {
    here: code[side],
    elsewhere: other.filter((path) => !here.has(path)),
  };
}

function renamePairs(
  branch: readonly CodeFile[],
  worktree: readonly CodeFile[],
): readonly (readonly [string, string])[] {
  return [
    ...branch.flatMap(({ oldPath, path }) =>
      oldPath === undefined ? [] : [[oldPath, path] as const],
    ),
    ...worktree.flatMap((file) =>
      (file.comparisons ?? []).flatMap((comparison) => {
        const oldPath =
          'oldPath' in comparison ? comparison.oldPath : undefined;
        return oldPath === undefined ? [] : [[oldPath, file.path] as const];
      }),
    ),
  ];
}

function alongRenames(
  cited: readonly string[],
  renames: readonly (readonly [string, string])[],
): readonly string[] {
  const paths = new Set(cited);
  let grown = true;
  while (grown) {
    grown = false;
    for (const [from, to] of renames)
      if (paths.has(from) !== paths.has(to)) {
        paths.add(from);
        paths.add(to);
        grown = true;
      }
  }
  return [...paths];
}

export function walkthroughFileCode(
  files: { branch: readonly CodeFile[]; worktree: readonly CodeFile[] },
  path: string,
): ReviewCode {
  return walkthroughCodeScopes({
    ...files,
    only: alongRenames([path], renamePairs(files.branch, files.worktree)),
  });
}

export function reviewCodeSections({
  content,
  branch,
  worktree,
}: {
  content: WalkthroughContent | undefined;
  branch: readonly CodeFile[];
  worktree: readonly CodeFile[];
}): { steps: ReviewCode[]; outside: ReviewCode } {
  const renames = renamePairs(branch, worktree);
  const steps = (content?.stops ?? []).map((stop) =>
    walkthroughCodeScopes({
      branch,
      worktree,
      only: alongRenames(stopPaths(stop), renames),
    }),
  );
  const every = walkthroughCodeScopes({ branch, worktree });
  const covered = (pick: (code: ReviewCode) => readonly string[]) =>
    new Set(steps.flatMap(pick));
  const coveredBranch = covered((code) => code.branch);
  const coveredWorktree = covered((code) => code.worktree);
  return {
    steps,
    outside: {
      branch: every.branch.filter((path) => !coveredBranch.has(path)),
      worktree: every.worktree.filter((path) => !coveredWorktree.has(path)),
    },
  };
}

export function uncoveredPaths(outside: ReviewCode, branchRead: boolean) {
  return [
    ...new Set([...(branchRead ? outside.branch : []), ...outside.worktree]),
  ];
}

type ListedPull = {
  readonly number: number;
  readonly state: string;
};

export function walkthroughPullRequest<P extends ListedPull>(
  listed: readonly P[],
  run: Pick<WalkthroughRun, 'pullRequestNumber'>,
  checkout: P | undefined,
): P | undefined {
  return (
    (checkout?.state === 'open' ? checkout : undefined) ??
    listed.find((entry) => entry.number === run.pullRequestNumber) ??
    checkout
  );
}
