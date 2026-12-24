import {
  navigatorRowTitle,
  type NavigatorEntry,
} from './worktree-navigator.ts';

const RECENT_CHOICES = 3;
const MATCHING_CHOICES = 5;

export function worktreeChoices(
  entries: readonly NavigatorEntry[],
  options: { query: string; current: string; recent: readonly string[] },
) {
  const terms = options.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const computers = new Set(entries.map((entry) => entry.environmentId)).size;
  const rank = (worktreeId: string) => {
    const at = options.recent.indexOf(worktreeId);
    return at === -1 ? options.recent.length : at;
  };
  return entries
    .flatMap((entry) => {
      const { worktreeId } = entry;
      if (!entry.available || !worktreeId || worktreeId === options.current)
        return [];
      const title = navigatorRowTitle(entry);
      const place = [
        entry.projectName,
        ...(computers > 1 ? [entry.environmentName] : []),
      ].join(' · ');
      const text =
        `${title} ${entry.branch} ${entry.name} ${place}`.toLocaleLowerCase();
      const wanted =
        terms.length === 0
          ? options.recent.includes(worktreeId)
          : terms.every((term) => text.includes(term));
      return wanted
        ? [
            {
              key: entry.key,
              environmentId: entry.environmentId,
              projectId: entry.projectId,
              worktreeId,
              title,
              place,
            },
          ]
        : [];
    })
    .sort((a, b) => rank(a.worktreeId) - rank(b.worktreeId))
    .slice(0, terms.length === 0 ? RECENT_CHOICES : MATCHING_CHOICES);
}
