import type { ClaimDraft, ClaimPlaceDraft } from '../models/overview.ts';

export function claimPaths(drafts: readonly ClaimDraft[]) {
  const named = { new: new Set<string>(), old: new Set<string>() };
  const add = (
    places: readonly ClaimPlaceDraft[] | undefined,
    side: 'new' | 'old',
  ) => {
    for (const place of places ?? []) named[place.side ?? side].add(place.path);
  };
  for (const { parts, compare, watch } of drafts) {
    for (const { lines } of [...parts, ...(watch ?? [])]) add(lines, 'new');
    for (const { before, now } of compare ?? []) {
      add(before, 'old');
      add(now, 'new');
    }
  }
  return { new: [...named.new], old: [...named.old] };
}
