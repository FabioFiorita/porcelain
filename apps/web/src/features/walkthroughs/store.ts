import { useAtom } from '@effect/atom-react';
import { Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { storageRuntime } from '@/shared/adapters/storage';

export const OVERVIEW = -1;

const placeSchema = Schema.Struct({
  run: Schema.String,
  section: Schema.Int,
  step: Schema.Int,
  asked: Schema.optional(Schema.Int),
  seen: Schema.Array(Schema.Int),
  layout: Schema.Literals(['sections', 'points']),
});
export type SectionPlace = typeof placeSchema.Type;

const places = Atom.family((worktreeId: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key: `porcelain.sections.${worktreeId}`,
    schema: Schema.NullOr(placeSchema),
    defaultValue: () => null,
  }).pipe(Atom.keepAlive),
);

export const seenKey = ({ section, step }: { section: number; step: number }) =>
  step > 0 ? step : -(section + 1);

export function useSectionPlace(worktreeId: string, run: string) {
  const [saved, set] = useAtom(places(worktreeId));
  const at = (value: SectionPlace | null): SectionPlace =>
    value?.run === run
      ? value
      : {
          run,
          section: OVERVIEW,
          step: 0,
          seen: [],
          layout: value?.layout ?? 'sections',
        };
  return {
    place: at(saved),
    move: (
      change: Partial<
        Pick<SectionPlace, 'section' | 'step' | 'asked' | 'layout'>
      >,
    ) =>
      set((current) => {
        const next = { ...at(current), ...change };
        return next.section === OVERVIEW
          ? next
          : { ...next, seen: [...new Set([...next.seen, seenKey(next)])] };
      }),
  };
}
