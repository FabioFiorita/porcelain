import { relative, sep } from 'node:path';
import type { RepositoryChange } from '../../ports/worktree-watcher.ts';

const MAIN_CHECKOUT = '';

export const everyRepositoryChange: RepositoryChange = {
  checkouts: 'every',
  inventory: true,
  ignoreRules: true,
};

const SHARED_REFERENCES = new Set(['refs', 'packed-refs', 'reftable']);
const SHARED_SETTINGS = new Set(['config', 'info']);

export function repositoryChange(
  commonDirectory: string,
  events: readonly { path: string }[],
): RepositoryChange | undefined {
  const checkouts = new Set<string>();
  let every = false;
  let inventory = false;
  let ignoreRules = false;
  for (const event of events) {
    const path = relative(commonDirectory, event.path);
    if (path === '..' || path.startsWith(`..${sep}`)) continue;
    if (path === '') return everyRepositoryChange;
    const segments = path.split(sep);
    const [first, second, third] = segments;
    if (segments.at(-1)?.endsWith('.lock')) continue;
    if (first === 'worktrees') {
      const listed =
        second === undefined || third === undefined || third === 'HEAD';
      inventory ||= listed;
      ignoreRules ||= listed;
      if (second !== undefined) checkouts.add(`worktrees/${second}`);
    } else if (first !== undefined && SHARED_REFERENCES.has(first)) {
      every = true;
      inventory ||= first !== 'refs' || second === 'heads';
    } else if (first !== undefined && SHARED_SETTINGS.has(first)) {
      every = true;
      ignoreRules = true;
    } else {
      checkouts.add(MAIN_CHECKOUT);
      inventory ||= first === 'HEAD';
    }
  }
  if (!every && checkouts.size === 0) return undefined;
  return { checkouts: every ? 'every' : checkouts, inventory, ignoreRules };
}

export function administrativeDirectory(
  dotGit: { kind: 'directory' } | { kind: 'file'; gitdir: string },
): string | undefined {
  if (dotGit.kind === 'directory') return MAIN_CHECKOUT;
  const parts = dotGit.gitdir.replace(/[\\/]+$/, '').split(/[\\/]/);
  const name = parts.at(-1);
  return parts.at(-2) === 'worktrees' && name ? `worktrees/${name}` : undefined;
}
