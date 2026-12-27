import { useId, useState } from 'react';
import { useAtomMount, useAtomValue } from '@effect/atom-react';
import { Atom } from 'effect/reactivity';
import { canonicalEntry, parseEntry } from '../rules/documents';
import {
  changeClosed,
  closeInPane,
  closeOthersInPane,
  closeRemovedInPane,
  closeUnpinnedInPane,
  documentPane,
  emptyPane,
  lastClosed,
  movedEntry,
  moveInPane,
  neighbourAfterClose,
  openInPane,
  orderedTabs,
  recentTabEntries,
  primaryPane,
  permanentTab,
  rememberClosed,
  removedEntry,
  reopenInPane,
  REVIEW_TAB,
  sideEntry,
  type Pane,
  togglePinInPane,
} from '../rules/tab-strip';
import {
  tabActivationState,
  tabLayoutState,
  useTabLayoutStore,
} from '../store';
import { weakFamily } from '@/shared/lib/weak-family';
import type { SetWorkspaceSearch } from '@/shared/workspace/search';

export type PaneIndex = 0 | 1;
type Target = string | null | undefined;

export function useTabLayout({
  worktreeId,
  entry,
  side,
  onSearch,
  fallback,
  focused,
  setFocused,
  ready,
  focusBoundary,
  focusBoundaryOpen,
}: {
  worktreeId: string;
  entry: string | undefined;
  side: string | undefined;
  onSearch: SetWorkspaceSearch;
  fallback: string | null;
  ready: boolean;
  focused: PaneIndex;
  setFocused: (pane: PaneIndex) => void;
  focusBoundary: HTMLElement | null;
  focusBoundaryOpen: boolean;
}) {
  const {
    panes: stored,
    activeEntries,
    save,
    latest,
    saveActives,
    closed,
    setClosed,
  } = useTabLayoutStore(worktreeId);
  const [pending, setPending] = useState<[Target, Target]>([
    undefined,
    undefined,
  ]);
  const [lastActive, setLastActive] = useState<[string | null, string | null]>([
    null,
    null,
  ]);
  const focus = useAtomValue(tabFocus(useId()));
  const cancelDestinationFocus = focus.cancel;
  const base: readonly Pane[] = [
    primaryPane(stored?.[0] ?? emptyPane()),
    ...(stored?.slice(1) ?? []),
  ];
  const keptSide = sideEntry(side, base[1]);
  const urlActive: [string | undefined, string | undefined] = [
    canonicalEntry(entry),
    keptSide,
  ];

  const current = (index: PaneIndex): string | undefined => {
    const target = pending[index];
    return target === undefined ? urlActive[index] : (target ?? undefined);
  };

  const restored = (index: PaneIndex) => {
    const pane = base[index];
    if (!pane) return null;
    const remembered = activeEntries?.[index];
    return remembered && pane.tabs.includes(remembered)
      ? remembered
      : (orderedTabs(pane).at(-1) ?? null);
  };
  const actives: [string, string | null] = [
    current(0) ?? (stored === null ? fallback : restored(0)) ?? REVIEW_TAB,
    current(1) ?? (current(0) === undefined ? restored(1) : null),
  ];
  useAtomMount(
    tabRoutes(onSearch)({
      ready: ready && pending[0] === undefined && pending[1] === undefined,
      entry,
      side,
      fallback,
      actives,
    }),
  );

  const panes: Pane[] = [
    openInPane(base[0] ?? emptyPane(), actives[0], lastActive[0]),
  ];
  if (actives[1] !== null && actives[1] !== undefined)
    panes[1] = openInPane(base[1] ?? emptyPane(), actives[1], lastActive[1]);
  const split = panes.length > 1;

  if (ready) {
    const settled = pending.map((target, index) =>
      target !== undefined && (urlActive[index] ?? null) === (target ?? null)
        ? undefined
        : target,
    );
    if (settled[0] !== pending[0] || settled[1] !== pending[1])
      setPending([settled[0], settled[1]]);
    if (lastActive[0] !== actives[0] || lastActive[1] !== actives[1])
      setLastActive(actives);
  }
  useAtomMount(persistTabLayout({ worktreeId, panes, actives, ready }));
  const { recent } = useAtomValue(tabActivationState(worktreeId));
  const active = actives[focused] ?? null;
  useAtomMount(
    rememberTabActivation({ worktreeId, panes, actives, active, ready }),
  );
  const recentFiles = recentTabEntries(recent, panes, active).flatMap((key) => {
    const document = parseEntry(key);
    return document?.kind === 'file' ? [document.path] : [];
  });

  const go = (updates: { entry?: string | null; side?: string | null }) => {
    cancelDestinationFocus();
    const current = latest().actives ?? actives;
    saveActives([
      'entry' in updates ? (updates.entry ?? null) : current[0],
      'side' in updates ? (updates.side ?? null) : current[1],
    ]);
    setPending((previous) => [
      'entry' in updates ? (updates.entry ?? null) : previous[0],
      'side' in updates ? (updates.side ?? null) : previous[1],
    ]);
    onSearch({
      ...('entry' in updates ? { entry: updates.entry ?? undefined } : {}),
      ...('side' in updates ? { side: updates.side ?? undefined } : {}),
    });
  };
  const goPane = (index: PaneIndex, key: string | null) =>
    go(index === 0 ? { entry: key } : { side: key });
  const replacePane = (index: PaneIndex, pane: Pane) =>
    panes.map((currentPane, i) => (i === index ? pane : currentPane));

  const settleAll = (
    change: (
      current: readonly Pane[],
      active: readonly (string | null)[],
    ) => { next: Pane[]; after: (string | null)[] },
  ) => {
    const now = latest();
    const current = now.panes
      ? [primaryPane(now.panes[0] ?? emptyPane()), ...now.panes.slice(1)]
      : panes;
    const active = now.actives ?? actives;
    const { next, after } = change(current, active);
    if (next.length > 1 && (next[1]?.tabs.length ?? 0) === 0) {
      save([next[0] ?? emptyPane()]);
      setFocused(0);
      go({ entry: after[0] ?? null, side: null });
      return;
    }
    save(next);
    const updates: { entry?: string | null; side?: string | null } = {};
    if ((after[0] ?? null) !== (active[0] ?? null))
      updates.entry = after[0] ?? null;
    if (next.length > 1 && (after[1] ?? null) !== (active[1] ?? null))
      updates.side = after[1] ?? null;
    if (Object.keys(updates).length > 0) go(updates);
  };

  const settle = (index: PaneIndex, next: Pane, activeAfter: string | null) => {
    cancelDestinationFocus();
    setClosed((entries) =>
      rememberClosed(
        entries,
        index,
        panes[index] ?? emptyPane(),
        next,
        actives[index],
      ),
    );
    if (split && next.tabs.length === 0) {
      const other: PaneIndex = index === 0 ? 1 : 0;
      save([panes[other] ?? emptyPane()]);
      setFocused(0);
      go({ entry: actives[other], side: null });
      return;
    }
    save(replacePane(index, next));
    if (activeAfter !== actives[index]) goPane(index, activeAfter);
  };

  const reopening = lastClosed(closed, panes);

  return {
    recentFiles,
    bindQuickOpen: focus.bindQuickOpen,
    focusDestination: focus.schedule,
    hasDestinationFocus() {
      return focus.current() !== null;
    },
    selectPane(index: PaneIndex) {
      cancelDestinationFocus();
      setFocused(index);
    },
    focusPane(index: PaneIndex, element: Element) {
      if (
        focusBoundaryOpen ||
        (focus.restoringQuickOpen && element.getAttribute('role') === 'tab')
      )
        return;
      const target = focus.destination;
      if (
        target !== null &&
        (target.pane !== index ||
          element.getAttribute('role') !== 'tab' ||
          element.getAttribute('data-entry') !== target.key)
      )
        cancelDestinationFocus();
      setFocused(index);
    },
    bindPane(index: PaneIndex, element: HTMLElement | null) {
      return focus.bind(index, element, {
        focused,
        actives,
        panes,
        focusBoundary,
      });
    },
    split,
    panes: panes.map((pane, index) => ({
      tabs: orderedTabs(pane),
      pinned: pane.pinned,
      active: actives[index] ?? null,
    })),
    activate(index: PaneIndex, key: string) {
      setFocused(index);
      goPane(index, key);
    },
    open(index: PaneIndex, key: string, preserveFocus = false) {
      const target = documentPane(panes, index, key);
      goPane(target, key);
      if (preserveFocus) focus.cancel();
      else focus.request({ pane: target, key });
      setFocused(target);
      return target;
    },
    closePane(index: PaneIndex) {
      if (split) settle(index, emptyPane(), null);
    },
    close(index: PaneIndex, key: string, restoreFocus = false) {
      if (permanentTab(key)) return;
      const pane = panes[index] ?? emptyPane();
      const next = closeInPane(pane, key);
      const after =
        key === actives[index]
          ? neighbourAfterClose(pane, key, next)
          : actives[index];
      const moveFocus = restoreFocus || focus.isTabFocused(index, key);
      settle(index, next, after);
      if (!moveFocus) return;
      const remaining = split && next.tabs.length === 0 ? actives[0] : after;
      if (remaining !== null)
        focus.request({
          pane: next.tabs.length === 0 ? 0 : index,
          key: remaining,
        });
    },
    closeOthers(index: PaneIndex, key: string) {
      settle(index, closeOthersInPane(panes[index] ?? emptyPane(), key), key);
    },
    closeUnpinned(index: PaneIndex) {
      const next = closeUnpinnedInPane(panes[index] ?? emptyPane());
      const active = actives[index];
      settle(
        index,
        next,
        active !== null && active !== undefined && next.tabs.includes(active)
          ? active
          : (orderedTabs(next)[0] ?? null),
      );
    },
    canReopen: reopening !== null,
    reopen() {
      if (!reopening) return;
      const { entry, rest } = reopening;
      const next = [...panes];
      next[entry.pane] = reopenInPane(panes[entry.pane] ?? emptyPane(), entry);
      setClosed(rest);
      save(next);
      const shown =
        entry.tabs.find((tab) => tab.active) ??
        (entry.tabs.length === 1 ? entry.tabs[0] : undefined);
      const key =
        shown?.key ?? actives[entry.pane] ?? entry.tabs.at(-1)?.key ?? null;
      if (key === null) return;
      if (key !== actives[entry.pane]) goPane(entry.pane, key);
      focus.request({ pane: entry.pane, key });
      setFocused(entry.pane);
    },
    moveFiles(from: string, to: string) {
      setClosed((entries) =>
        changeClosed(entries, (key) => movedEntry(key, from, to)),
      );
      settleAll((current, active) => ({
        next: current.map((pane) => moveInPane(pane, from, to)),
        after: active.map((key) =>
          key === null ? null : movedEntry(key, from, to),
        ),
      }));
    },
    closeRemovedFiles(path: string) {
      setClosed((entries) =>
        changeClosed(entries, (key) => (removedEntry(key, path) ? null : key)),
      );
      settleAll((current, active) => {
        const next = current.map((pane) => closeRemovedInPane(pane, path));
        return {
          next,
          after: active.map((key, index) =>
            key !== null && removedEntry(key, path)
              ? neighbourAfterClose(
                  current[index] ?? emptyPane(),
                  key,
                  next[index] ?? emptyPane(),
                )
              : key,
          ),
        };
      });
    },
    togglePin(index: PaneIndex, key: string) {
      save(
        replacePane(index, togglePinInPane(panes[index] ?? emptyPane(), key)),
      );
    },
    openToSide(index: PaneIndex, key: string) {
      if (permanentTab(key)) return;
      const target: PaneIndex = index === 0 ? 1 : 0;
      const next = [...panes];
      next[target] = openInPane(
        panes[target] ?? emptyPane(),
        key,
        actives[target],
      );
      save(next);
      goPane(target, key);
      focus.request({ pane: target, key });
      setFocused(target);
    },
    step(index: PaneIndex, delta: number) {
      cancelDestinationFocus();
      const order = orderedTabs(panes[index] ?? emptyPane());
      if (order.length === 0) return;
      const at =
        actives[index] === null || actives[index] === undefined
          ? -1
          : order.indexOf(actives[index]);
      const key = order[(at + delta + order.length) % order.length] ?? null;
      const moveFocus = focus.isTabFocused(index);
      goPane(index, key);
      if (moveFocus && key !== null) focus.request({ pane: index, key });
    },
  };
}

type FocusTarget = { pane: PaneIndex; key: string };
type FocusSnapshot = {
  focused: PaneIndex;
  actives: readonly (string | null)[];
  panes: readonly Pane[];
  focusBoundary: HTMLElement | null;
};
const tabFocus = Atom.family((_owner: string) =>
  Atom.make((get) => {
    const elements: [HTMLElement | null, HTMLElement | null] = [null, null];
    let quickOpen: HTMLElement | null = null;
    let restoringQuickOpen = false;
    let destination: FocusTarget | null = null;
    let snapshot: FocusSnapshot | undefined;
    let frame: number | null = null;
    const cancelFrame = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const cancel = () => {
      destination = null;
      restoringQuickOpen = false;
      cancelFrame();
    };
    const current = () => {
      if (
        destination &&
        snapshot &&
        (snapshot.focused !== destination.pane ||
          snapshot.actives[destination.pane] !== destination.key ||
          !snapshot.panes[destination.pane]?.tabs.includes(destination.key))
      )
        return null;
      return destination;
    };
    const schedule = () => {
      if (!destination || frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const target = current();
        if (
          !target ||
          snapshot?.focusBoundary?.isConnected ||
          quickOpen?.isConnected
        )
          return;
        const tab = [
          ...(elements[target.pane]?.querySelectorAll<HTMLElement>(
            '[role="tab"]',
          ) ?? []),
        ].find((element) => element.dataset.entry === target.key);
        if (!tab?.isConnected) return;
        tab.focus({ focusVisible: false });
        if (tab.ownerDocument.activeElement === tab && destination === target) {
          destination = null;
          restoringQuickOpen = false;
        }
      });
    };
    get.addFinalizer(cancel);
    return {
      get destination() {
        return destination;
      },
      get restoringQuickOpen() {
        return restoringQuickOpen;
      },
      current,
      isTabFocused(index: PaneIndex, key?: string) {
        const pane = elements[index];
        const tab = pane?.ownerDocument.activeElement?.closest<HTMLElement>(
          '[role="tab"][data-entry]',
        );
        if (!tab || !pane?.contains(tab)) return false;
        return key === undefined || tab.dataset.entry === key;
      },
      cancel,
      schedule,
      bindQuickOpen: (element: HTMLElement | null) => {
        quickOpen = element;
        if (element === null) schedule();
      },
      request(target: FocusTarget) {
        destination = target;
        restoringQuickOpen = quickOpen?.isConnected === true;
      },
      bind(index: PaneIndex, element: HTMLElement | null, next: FocusSnapshot) {
        cancelFrame();
        snapshot = next;
        elements[index] = element;
        current();
        if (!element) return;
        schedule();
        return () => {
          if (elements[index] === element) elements[index] = null;
          cancelFrame();
        };
      },
    };
  }),
);

type TabRoute = {
  ready: boolean;
  entry: string | undefined;
  side: string | undefined;
  fallback: string | null;
  actives: readonly [string, string | null];
};

const tabRoutes = weakFamily((onSearch: SetWorkspaceSearch) =>
  Atom.family(({ ready, entry, side, fallback, actives }: TabRoute) =>
    Atom.make(() => {
      if (!ready) return;
      const [active, right] = actives;
      const activeSide = right ?? undefined;
      if (
        entry === undefined &&
        side === undefined &&
        fallback === null &&
        active === REVIEW_TAB &&
        activeSide === undefined
      ) {
        onSearch({}, { replace: true, implicitReview: true });
        return;
      }
      if (entry !== active || side !== activeSide)
        onSearch({ entry: active, side: activeSide }, { replace: true });
    }),
  ),
);

const persistTabLayout = Atom.family(
  ({
    worktreeId,
    panes,
    actives,
    ready,
  }: {
    worktreeId: string;
    panes: readonly Pane[];
    actives: readonly [string | null, string | null];
    ready: boolean;
  }) =>
    Atom.make((get) => {
      if (!ready) return;
      const atom = tabLayoutState(worktreeId);
      const current = get.once(atom);
      if (
        current.saved &&
        JSON.stringify(current.panes) === JSON.stringify(panes) &&
        current.activeEntries?.[0] === actives[0] &&
        current.activeEntries[1] === actives[1] &&
        (panes.length > 1 || current.focused === 0)
      )
        return;
      get.set(atom, {
        ...current,
        panes,
        saved: true,
        focused: panes.length > 1 ? current.focused : 0,
        activeEntries: actives,
      });
    }),
);

const rememberTabActivation = Atom.family(
  ({
    worktreeId,
    panes,
    actives,
    active,
    ready,
  }: {
    worktreeId: string;
    panes: readonly Pane[];
    actives: readonly [string | null, string | null];
    active: string | null;
    ready: boolean;
  }) =>
    Atom.make((get) => {
      if (!ready) return;
      const atom = tabActivationState(worktreeId);
      const current = get.once(atom);
      const recent = recentTabEntries(current.recent, panes, active);
      if (
        current.actives?.[0] === actives[0] &&
        current.actives[1] === actives[1] &&
        current.recent.length === recent.length &&
        current.recent.every((key, index) => key === recent[index])
      )
        return;
      get.set(atom, { recent, actives });
    }),
);

export function paneTabActions(
  layout: ReturnType<typeof useTabLayout>,
  index: PaneIndex,
) {
  return {
    onActivate: (key: string) => layout.activate(index, key),
    onClose: (key: string, restoreFocus?: boolean) =>
      layout.close(index, key, restoreFocus),
    onCloseOthers: (key: string) => layout.closeOthers(index, key),
    onCloseUnpinned: () => layout.closeUnpinned(index),
    onTogglePin: (key: string) => layout.togglePin(index, key),
    onOpenToSide: (key: string) => layout.openToSide(index, key),
    onReopen: layout.canReopen ? () => layout.reopen() : undefined,
    onClosePane: layout.split ? () => layout.closePane(index) : undefined,
  };
}
