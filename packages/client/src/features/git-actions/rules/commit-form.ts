import type { GitNotice } from './feedback.ts';
import type { CommitDraft, GitScope } from './git-action.ts';
import type { GitActionStatus } from './status.ts';
export type Group = CommitDraft['groups'][number] & { id: string };
export type CommitMode = 'single' | 'amend' | 'groups';
export type CommitFormProps = {
  scope: GitScope;
  status: GitActionStatus;
  liveBranch: GitActionStatus['branch'];
  action?: 'commit' | 'amend';
  lastCommitMessage?: string;
  replacedSubject?: string;
  onBusy: (busy: boolean) => void;
  onDone: (notice: GitNotice) => void;
  onLookAgain?: (() => Promise<void>) | undefined;
};
export type KeptMessage = {
  readonly text: string;
  readonly head: string | null;
};

function keptCommitMessage(
  { commit, amend }: CommitMessages,
  head: string | null,
  lastCommitMessage: string,
) {
  const committed =
    commit?.head !== head && commit?.text.trim() === lastCommitMessage.trim();
  return {
    message: commit && !committed ? commit.text : '',
    amendMessage: amend?.head === head ? amend.text : lastCommitMessage,
  };
}

type CommitMessages = {
  readonly commit: KeptMessage | undefined;
  readonly amend: KeptMessage | undefined;
};

export function commitFormDefaults(
  action: 'commit' | 'amend',
  kept: CommitMessages,
  head: string | null,
  lastCommitMessage: string,
): {
  mode: CommitMode;
  message: string;
  amendMessage: string;
  excluded: ReadonlySet<string>;
  added: ReadonlySet<string>;
  groups: Group[] | null;
} {
  return {
    mode: action === 'amend' ? 'amend' : 'single',
    ...keptCommitMessage(kept, head, lastCommitMessage),
    excluded: new Set(),
    added: new Set(),
    groups: null,
  };
}

export type DraftedFiles = CommitDraft['expectedFiles'];
export type Drafts = {
  message: DraftedFiles | null;
  groups: DraftedFiles | null;
};

export function draftIsStale(
  status: GitActionStatus,
  drafted: DraftedFiles,
  committed: ReadonlySet<string> = new Set(),
) {
  return drafted.some(
    (file) =>
      !committed.has(file.path) &&
      status.files?.find((looked) => looked.path === file.path)?.fingerprint !==
        file.fingerprint,
  );
}
