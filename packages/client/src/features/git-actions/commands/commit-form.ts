import type { Atom } from 'effect/reactivity';
import type { generateCommitDraft } from './git-actions.ts';
import { doneNotice, groupsDoneNotice } from '../rules/done-notice.ts';
import type { CommitDraft, Receipt } from '../rules/git-action.ts';
import type { gitActionCommands } from './git-action-controller.ts';
import type { Operation } from '../ports/operation-store.ts';
import { Cause, Effect } from 'effect';
import type { CommitDraftInput } from '../rules/git-action.ts';
import type {
  Group,
  CommitMode,
  Drafts,
  DraftedFiles,
} from '../rules/commit-form.ts';
import type { GitActionStatus } from '../rules/status.ts';
import {
  type GitNotice,
  expectationFor,
  receiptFailed,
  receiptWords,
} from '../rules/feedback.ts';

type CommitControls = {
  readonly model: CommitDraftInput['model'] | undefined;
  readonly working: boolean;
  readonly uncertain: boolean;
  readonly paths: string[];
  readonly status: GitActionStatus;
  readonly currentMessage: string;
  readonly mode: CommitMode;
  readonly commitAction: 'commit' | 'amend';
  readonly groups: Group[] | null;
  readonly done: ReadonlySet<string>;
  readonly ownHead: string | null;
  readonly activeGroup: string | null;
  readonly generator: {
    submit: (
      input: CommitDraftInput,
    ) => Effect.Effect<
      CommitDraft,
      Atom.Failure<ReturnType<typeof generateCommitDraft>>
    >;
  };
  readonly git: ReturnType<typeof gitActionCommands> & {
    readonly operation?: Operation | null;
  };
  readonly onLookAgain: Effect.Effect<void, Cause.UnknownError> | undefined;
  readonly onBusy: (value: boolean) => void;
  readonly onDone: (notice: GitNotice) => void;
  readonly setBusy: (value: boolean) => void;
  readonly setError: (value: unknown) => void;
  readonly setDrafted: (kind: keyof Drafts, files: DraftedFiles | null) => void;
  readonly setDone: (
    value:
      | ReadonlySet<string>
      | ((current: ReadonlySet<string>) => ReadonlySet<string>),
  ) => void;
  readonly setActiveGroup: (value: string | null) => void;
  readonly setMessage: (value: string) => void;
  readonly setGroups: (value: Group[] | null) => void;
  readonly setOwnHead: (value: string | null) => void;
  readonly createId: () => string;
};

const showFailure =
  (controls: CommitControls) => (cause: Cause.Cause<unknown>) =>
    Effect.sync(() => {
      if (!Cause.hasInterrupts(cause)) controls.setError(Cause.squash(cause));
    });

export const generateCommitForm = Effect.fn('CommitForm.generate')(
  function* (
    controls: CommitControls,
    mode: 'message' | 'groups',
    selectedPaths: string[] = controls.paths,
  ) {
    const {
      model,
      working,
      setBusy,
      setError,
      generator,
      status,
      setDrafted,
      setDone,
      setActiveGroup,
      setMessage,
      setGroups,
    } = controls;
    if (!model || !selectedPaths.length || working) return;
    setBusy(true);
    setError(null);
    yield* Effect.addFinalizer(() => Effect.sync(() => setBusy(false)));
    const result = yield* generator.submit({
      mode,
      model,
      paths: selectedPaths,
      expectedStatusToken: status.statusToken,
    });
    setDrafted(mode, result.expectedFiles);
    setDone(new Set());
    setActiveGroup(null);
    if (mode === 'message') {
      setMessage(result.groups[0]?.message ?? '');
      setGroups(null);
    } else
      setGroups(
        result.groups.map((group) => ({ ...group, id: controls.createId() })),
      );
  },
  Effect.scoped,
  (effect, controls) => effect.pipe(Effect.catchCause(showFailure(controls))),
);

function finishedNotice(
  { mode, groups, done, commitAction }: CommitControls,
  message: string,
  finished: readonly string[],
  state: Receipt['state'],
) {
  if (mode !== 'groups' || !groups)
    return doneNotice({ action: commitAction, message, paths: [] }, state);
  return groups.every(({ id }) => done.has(id) || finished.includes(id))
    ? groupsDoneNotice(groups.map(({ message }) => message))
    : null;
}

export const commitForm = Effect.fn('CommitForm.commit')(
  function* (controls: CommitControls) {
    const {
      working,
      uncertain,
      setBusy,
      setError,
      currentMessage,
      mode,
      commitAction,
      paths,
      status,
      groups,
      done,
      ownHead,
      onBusy,
      onDone,
      setActiveGroup,
      git,
      setOwnHead,
      setDone,
    } = controls;
    if (working || uncertain) return;
    setBusy(true);
    setError(null);
    yield* Effect.addFinalizer(() => Effect.sync(() => setBusy(false)));
    if (mode === 'groups' && !groups?.length) return;
    const pending =
      commitAction === 'amend'
        ? [{ id: 'single', message: currentMessage, paths }]
        : mode === 'groups' && groups
          ? groups.filter((group) => !done.has(group.id))
          : [{ id: 'single', message: currentMessage, paths }];
    let expectedHead = ownHead ?? status.headOid ?? null;
    let state: Receipt['state'] = 'no-change';
    onBusy(true);
    yield* Effect.addFinalizer(() => Effect.sync(() => onBusy(false)));
    for (const group of pending) {
      if (
        !group.message.trim() ||
        (commitAction !== 'amend' &&
          status.inProgress !== 'merge' &&
          !group.paths.length)
      )
        return yield* Effect.fail(
          new Cause.UnknownError(
            undefined,
            'Give every commit a message and at least one file.',
          ),
        );
      setActiveGroup(group.id);
      const result = yield* git.run(
        {
          action: commitAction,
          message: group.message,
          paths: group.paths,
        },
        expectationFor(
          { ...status, headOid: expectedHead },
          status.inProgress === 'merge'
            ? (status.files?.map((file) => file.path) ?? [])
            : group.paths,
          undefined,
          true,
        ),
      );
      if (receiptFailed(result))
        return yield* Effect.fail(
          new Cause.UnknownError(undefined, receiptWords(result)),
        );
      if (result.result?.headOid) {
        expectedHead = result.result.headOid;
        setOwnHead(expectedHead);
      }
      state = result.state;
      setDone((current) => new Set([...current, group.id]));
      setActiveGroup(null);
    }
    const notice = finishedNotice(
      controls,
      currentMessage,
      pending.map(({ id }) => id),
      state,
    );
    if (notice) onDone(notice);
  },
  Effect.scoped,
  (effect, controls) => effect.pipe(Effect.catchCause(showFailure(controls))),
);

export const lookAgainCommitForm = Effect.fn('CommitForm.lookAgain')(
  function* (controls: CommitControls) {
    const { onLookAgain, working, setBusy, setError, git, setOwnHead } =
      controls;
    if (!onLookAgain || working) return;
    setBusy(true);
    setError(null);
    yield* Effect.addFinalizer(() => Effect.sync(() => setBusy(false)));
    yield* onLookAgain;
    yield* git.startNew();
    setOwnHead(null);
  },
  Effect.scoped,
  (effect, controls) => effect.pipe(Effect.catchCause(showFailure(controls))),
);

export const recoverCommitForm = Effect.fn('CommitForm.recover')(
  function* (controls: CommitControls) {
    const {
      setError,
      git,
      activeGroup,
      setDone,
      setActiveGroup,
      setOwnHead,
      onDone,
    } = controls;
    setError(null);
    const asked = git.operation?.request.input;
    const receipt = yield* git.recover();
    if (activeGroup && ['succeeded', 'no-change'].includes(receipt.state)) {
      if (receipt.result?.headOid) setOwnHead(receipt.result.headOid);
      setDone((current) => new Set([...current, activeGroup]));
      setActiveGroup(null);
    }
    if (receiptFailed(receipt))
      return yield* Effect.fail(
        new Cause.UnknownError(undefined, receiptWords(receipt)),
      );
    const notice = finishedNotice(
      controls,
      asked && 'message' in asked ? asked.message : controls.currentMessage,
      activeGroup ? [activeGroup] : [],
      receipt.state,
    );
    if (notice) onDone(notice);
  },
  (effect, controls) => effect.pipe(Effect.catchCause(showFailure(controls))),
);
