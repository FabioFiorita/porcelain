import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { worktreeNavigatorState } from '@porcelain/client/projects';
import { storageRuntime } from '@/shared/adapters/storage';
import type { WorktreeTarget } from './rules/worktree-target';

export const projectFolder = Atom.make<string | undefined>(undefined);

const RECENT_WORKTREES = 5;
const recentWorktrees = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.recent-worktrees',
  schema: Schema.Array(
    Schema.Struct({
      remote: Schema.NullOr(Schema.String),
      projectId: Schema.String,
      worktreeId: Schema.String,
    }),
  ),
  defaultValue: () => [],
}).pipe(Atom.keepAlive);
export function useRecentWorktrees() {
  return useAtomValue(recentWorktrees);
}
export const rememberWorktree = Atom.family((target: WorktreeTarget) =>
  Atom.make((get) =>
    get.set(
      recentWorktrees,
      [
        target,
        ...get
          .once(recentWorktrees)
          .filter(({ worktreeId }) => worktreeId !== target.worktreeId),
      ].slice(0, RECENT_WORKTREES),
    ),
  ).pipe(Atom.setIdleTTL(0)),
);
export const forgetMissingWorktree = Atom.family(
  (missing: string | undefined) =>
    Atom.make((get) => {
      const recent = get.once(recentWorktrees);
      if (recent.some(({ worktreeId }) => worktreeId === missing))
        get.set(
          recentWorktrees,
          recent.filter(({ worktreeId }) => worktreeId !== missing),
        );
    }).pipe(Atom.setIdleTTL(0)),
);

const navigatorOpen = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.worktree-navigator.open',
  schema: Schema.Boolean,
  defaultValue: () => true,
}).pipe(Atom.keepAlive);
export function useNavigatorOpen() {
  return [useAtomValue(navigatorOpen), useAtomSet(navigatorOpen)] as const;
}

const navigatorWidth = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.worktree-navigator.width',
  schema: Schema.Finite,
  defaultValue: () => 248,
}).pipe(Atom.keepAlive);
export function useNavigatorWidth() {
  return [useAtomValue(navigatorWidth), useAtomSet(navigatorWidth)] as const;
}

const expandedProjects = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.worktree-navigator.expanded',
  schema: Schema.Record(Schema.String, Schema.Boolean),
  defaultValue: () => ({}),
}).pipe(Atom.keepAlive);
export const rememberExpandedProjects = Atom.make((get) => {
  const expanded = get.once(expandedProjects);
  get.set(worktreeNavigatorState, {
    ...get.once(worktreeNavigatorState),
    expanded,
  });
  get.subscribe(worktreeNavigatorState, (state) => {
    if (state.expanded !== get.once(expandedProjects))
      get.set(expandedProjects, state.expanded);
  });
}).pipe(Atom.keepAlive);

const navigatorPosition = Schema.fromJsonString(
  Schema.Struct({ group: Schema.String, offset: Schema.Finite }),
);
const decodePosition = Schema.decodeUnknownOption(navigatorPosition);

export const worktreeNavigatorViewport = Atom.family((environmentId: string) =>
  Atom.make(() => {
    const key = `porcelain.worktree-navigator.${environmentId}`;
    let position: typeof navigatorPosition.Type | undefined;
    try {
      position = Option.getOrUndefined(
        decodePosition(sessionStorage.getItem(key)),
      );
    } catch {
      position = undefined;
    }
    return (viewport: HTMLDivElement | null) => {
      if (!viewport) return;
      if (position && viewport.scrollTop === 0) {
        const group = viewport.querySelector(
          `[data-navigator-group="${CSS.escape(position.group)}"]`,
        );
        if (group) {
          const bounds = group.getBoundingClientRect();
          const offset = position.offset < bounds.height ? position.offset : 0;
          viewport.scrollTop =
            bounds.top - viewport.getBoundingClientRect().top + offset;
        }
      }
      const save = () => {
        if (!viewport.clientHeight || !viewport.firstElementChild) return;
        const top = viewport.getBoundingClientRect().top;
        const group = Array.from(viewport.children).find(
          (child) => child.getBoundingClientRect().bottom > top,
        );
        const id = group?.getAttribute('data-navigator-group');
        position =
          viewport.scrollTop > 0 && group && id
            ? { group: id, offset: top - group.getBoundingClientRect().top }
            : undefined;
        try {
          if (position) sessionStorage.setItem(key, JSON.stringify(position));
          else sessionStorage.removeItem(key);
        } catch {
          return;
        }
      };
      window.addEventListener('pagehide', save);
      return () => {
        window.removeEventListener('pagehide', save);
        save();
      };
    };
  }).pipe(Atom.keepAlive),
);
