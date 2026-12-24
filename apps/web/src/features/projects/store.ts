import { useAtomMount, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { worktreeNavigatorState } from '@porcelain/client/projects';
import { storageRuntime } from '@/shared/adapters/storage';
import type { WorktreeTarget } from './rules/worktree-target';
import type { ConnectionContext } from '@/shared/workspace/connection';
import { READ_AHEAD_INTENT_MS } from '@/config/limits';

type PointedWorktree = {
  projectId: string;
  worktreeId: string;
  context: ConnectionContext;
};

export const pointedWorktree = Atom.make<PointedWorktree | undefined>(
  undefined,
);
export const worktreeAhead = pointedWorktree.pipe(
  Atom.debounce(READ_AHEAD_INTENT_MS),
);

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

const REMEMBERED_ROWS = 200;
const secondLines = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.worktree-navigator.second-lines',
  schema: Schema.Array(Schema.String),
  defaultValue: () => [],
}).pipe(Atom.keepAlive);
const hadSecondLine = Atom.family((row: string) =>
  Atom.make((get) => get(secondLines).includes(row)),
);
const rememberSecondLine = Atom.family((row: string) =>
  Atom.family((shown: boolean) =>
    Atom.make((get) => {
      const rows = get.once(secondLines);
      if (rows.includes(row) === shown) return;
      const others = rows.filter((key) => key !== row);
      get.set(
        secondLines,
        shown ? [row, ...others].slice(0, REMEMBERED_ROWS) : others,
      );
    }).pipe(Atom.setIdleTTL(0)),
  ),
);
const nothingToRemember = Atom.make(undefined);
export function useSecondLineHeld(row: string, shown: boolean, read: boolean) {
  useAtomMount(read ? rememberSecondLine(row)(shown) : nothingToRemember);
  return useAtomValue(hadSecondLine(row)) && !read && !shown;
}

const navigatorPosition = Schema.fromJsonString(
  Schema.Struct({ place: Schema.String, offset: Schema.Finite }),
);
const decodePosition = Schema.decodeUnknownOption(navigatorPosition);

const navigatorPlaces = (viewport: HTMLDivElement) =>
  Array.from(
    viewport.querySelectorAll('[data-navigator-group], [data-navigator-card]'),
    (element) => ({
      id:
        element.getAttribute('data-navigator-card') ??
        element.getAttribute('data-navigator-group'),
      top:
        element.getBoundingClientRect().top -
        viewport.getBoundingClientRect().top,
    }),
  );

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
      let restoring = position;
      const restore = () => {
        const place = navigatorPlaces(viewport).find(
          ({ id }) => id === restoring?.place,
        );
        if (restoring && place)
          viewport.scrollTop += place.top + restoring.offset;
      };
      const settle = () => {
        restoring = undefined;
      };
      restore();
      const rowsLoading = new ResizeObserver(restore);
      for (const group of viewport.children) rowsLoading.observe(group);
      const moves = ['wheel', 'touchmove', 'pointerdown', 'focusin'] as const;
      for (const move of moves)
        viewport.addEventListener(move, settle, { passive: true });
      const remember = () => {
        if (restoring || !viewport.clientHeight || !viewport.firstElementChild)
          return;
        const place = navigatorPlaces(viewport).findLast(({ top }) => top < 1);
        position =
          viewport.scrollTop > 0 && place?.id
            ? { place: place.id, offset: -place.top }
            : undefined;
      };
      const save = () => {
        remember();
        try {
          if (position) sessionStorage.setItem(key, JSON.stringify(position));
          else sessionStorage.removeItem(key);
        } catch {
          return;
        }
      };
      viewport.addEventListener('scroll', remember, { passive: true });
      window.addEventListener('pagehide', save);
      return () => {
        rowsLoading.disconnect();
        for (const move of moves) viewport.removeEventListener(move, settle);
        viewport.removeEventListener('scroll', remember);
        window.removeEventListener('pagehide', save);
        save();
      };
    };
  }).pipe(Atom.keepAlive),
);
