import { Atom } from 'effect/reactivity';
import type { WorktreeSelection } from '../../../shared/api/connection.ts';
import { unfinishedComment } from '../../comments/store/unfinished.ts';
import { plainText, type WalkthroughRun } from '../rules/walkthrough.ts';

type DraftSending = {
  failure: { runId: string; message: string } | undefined;
  sending: boolean;
};
export type WalkthroughDraft = DraftSending & { text: string };

type DraftKey = {
  readonly environmentId: string;
  readonly worktreeId: string;
  readonly id: string;
};

const draftSending = Atom.family((_key: DraftKey) =>
  Atom.make<DraftSending>({ failure: undefined, sending: false }).pipe(
    Atom.keepAlive,
  ),
);

const drafts = Atom.family(
  ({ title, ...target }: DraftKey & { readonly title: string }) => {
    const sending = draftSending(target);
    const comment = unfinishedComment(target);
    return Atom.writable<WalkthroughDraft, WalkthroughDraft>(
      (get) => ({ text: get(comment)?.text ?? '', ...get(sending) }),
      (ctx, { text, ...state }) => {
        ctx.set(sending, state);
        ctx.set(
          comment,
          text === ''
            ? undefined
            : { text, anchor: { kind: 'step', title: plainText(title) } },
        );
      },
    );
  },
);

export function walkthroughDraft(
  {
    connection,
    scope,
  }: {
    connection: Pick<WorktreeSelection['connection'], 'environmentId'>;
    scope: WorktreeSelection['scope'];
  },
  run: Pick<WalkthroughRun, 'id' | 'branch'>,
  title: string,
) {
  return drafts({
    environmentId: connection.environmentId,
    worktreeId: scope.worktreeId,
    id: JSON.stringify([
      'step',
      scope.projectId,
      run.branch === undefined ? ['run', run.id] : ['branch', run.branch],
      title,
    ]),
    title,
  });
}
