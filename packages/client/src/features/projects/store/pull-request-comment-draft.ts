import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { commentOnPullRequestRequestSchema } from '@porcelain/contracts/projects';
import { unsentTexts } from '../../unsent/store/unsent.ts';
import type { PullRequestCommentDraft } from '../rules/pull-request.ts';

const decodeRepository = Schema.decodeUnknownOption(
  commentOnPullRequestRequestSchema.fields.repository,
);

export const pullRequestCommentDraft = Atom.family(
  ({
    environmentId,
    projectId,
    number,
  }: {
    environmentId: string;
    projectId: string;
    number: number;
  }) => {
    const texts = unsentTexts(environmentId);
    const key = `pull-request:${projectId}:${number}`;
    return Atom.writable<
      PullRequestCommentDraft | undefined,
      PullRequestCommentDraft | undefined
    >(
      (get) => {
        const kept = get(texts)[key];
        return kept
          ? Option.getOrUndefined(
              Option.map(decodeRepository(kept.about), (repository) => ({
                repository,
                body: kept.text,
              })),
            )
          : undefined;
      },
      (ctx, draft) =>
        ctx.set(texts, {
          [key]: draft && { text: draft.body, about: draft.repository },
        }),
    );
  },
);
