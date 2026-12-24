import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { unsentTexts } from '../../unsent/store/unsent.ts';
import type { KeptMessage } from '../rules/commit-form.ts';

const decodeAbout = Schema.decodeUnknownOption(
  Schema.Struct({ head: Schema.NullOr(Schema.String) }),
);

export const keptMessage = Atom.family(
  ({
    environmentId,
    worktreeId,
    action,
  }: {
    readonly environmentId: string;
    readonly worktreeId: string;
    readonly action: 'commit' | 'amend' | 'stash-create';
  }) => {
    const texts = unsentTexts(environmentId);
    const key = `${action}:${worktreeId}`;
    return Atom.writable<KeptMessage | undefined, KeptMessage | undefined>(
      (get) => {
        const kept = get(texts)[key];
        return (
          kept &&
          Option.getOrUndefined(
            Option.map(decodeAbout(kept.about), ({ head }) => ({
              text: kept.text,
              head,
            })),
          )
        );
      },
      (ctx, message) =>
        ctx.set(texts, {
          [key]: message?.text.trim()
            ? { text: message.text, about: { head: message.head } }
            : undefined,
        }),
    );
  },
);
