import { Atom } from 'effect/reactivity';
import type { PullRequestCommentDraft } from '../rules/pull-request.ts';

export const pullRequestCommentDraft = Atom.family(
  (_key: { environmentId: string; projectId: string; number: number }) =>
    Atom.make<PullRequestCommentDraft | undefined>(undefined).pipe(
      Atom.keepAlive,
    ),
);
