import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import type { PublishReviewRequest } from '@porcelain/contracts/comments';
import { unsentTexts } from '../../unsent/store/unsent.ts';
import type { KeptReview } from '../rules/comments.ts';

type Key = { readonly environmentId: string; readonly worktreeId: string };
type ReviewKey = Key & {
  readonly pullRequest: PublishReviewRequest['pullRequest'];
};

const decodeAbout = Schema.decodeUnknownOption(
  Schema.Struct({ id: Schema.String, from: Schema.String }),
);

const reviews = Atom.family(
  ({ environmentId, start }: { environmentId: string; start: string }) => {
    const texts = unsentTexts(environmentId);
    const own = (all: Atom.Type<typeof texts>) =>
      Object.entries(all).filter(([key]) => key.startsWith(start));
    return Atom.writable<KeptReview, KeptReview | undefined>(
      (get) => {
        const entries = own(get(texts));
        return {
          summary:
            entries.find(([key]) => key === `${start}summary`)?.[1].text ?? '',
          bodies: Object.fromEntries(
            entries.flatMap(([, { text, about }]) =>
              Option.match(decodeAbout(about), {
                onNone: () => [],
                onSome: ({ id, from }) => [[id, { from, text }]],
              }),
            ),
          ),
        };
      },
      (ctx, review) =>
        ctx.set(texts, {
          ...Object.fromEntries(
            own(ctx.get(texts)).map(([key]) => [key, undefined]),
          ),
          ...(review && { [`${start}summary`]: { text: review.summary } }),
          ...Object.fromEntries(
            Object.entries(review?.bodies ?? {}).map(([id, { from, text }]) => [
              `${start}body:${id}`,
              { text, about: { id, from } },
            ]),
          ),
        }),
    );
  },
);

export function keptReview({
  environmentId,
  worktreeId,
  pullRequest: { owner, repo, number },
}: ReviewKey) {
  return reviews({
    environmentId,
    start: `review:${worktreeId}:${owner}/${repo}#${number}:`,
  });
}

export const unconfirmedReview = Atom.family((_key: Key) =>
  Atom.make<readonly string[]>([]).pipe(Atom.keepAlive),
);
