import { useId } from 'react';
import type { CodeViewHandle } from '@pierre/diffs/react';
import type { CodeViewLineSelection } from '@pierre/diffs';
import { atomRegistry } from '@/shared/store';
import {
  DIFF_WINDOW_FILES,
  LONG_WAIT_MS,
  READ_AHEAD_INTENT_MS,
} from '@/config/limits';
import {
  useAtom,
  useAtomSet,
  useAtomValue,
  useAtomMount,
} from '@effect/atom-react';
import { Atom } from 'effect/reactivity';
import { Option, Schema, SchemaGetter } from 'effect';
import { storageRuntime } from '@/shared/adapters/storage';
import {
  readingAt,
  readingOfRun,
  readingSchema,
} from '@porcelain/client/walkthroughs/rules';
import { parseCodeFolds, withFolds } from './rules/code-folds';
import { type ClosedTabs, type Pane, parseTabLayout } from './rules/tab-strip';
import { notesSchema } from './rules/merge-review';
import { organizedDiffSchema } from './rules/organized-diff';
import { releaseTitle, type OwnedTitle } from './rules/first-document-title';

const savedFlag = Schema.decodeUnknownOption(
  Schema.Struct({ saved: Schema.Boolean }),
);

const savedFocus = Schema.decodeUnknownOption(
  Schema.Struct({ focused: Schema.Literals([0, 1]) }),
);
const activeEntriesSchema = Schema.Tuple([
  Schema.NullOr(Schema.String),
  Schema.NullOr(Schema.String),
]);
const savedActiveEntries = Schema.decodeUnknownOption(
  Schema.Struct({ activeEntries: activeEntriesSchema }),
);
const tabsSchema = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.Struct({
      panes: Schema.NullOr(
        Schema.Array(
          Schema.Struct({
            tabs: Schema.Array(Schema.String),
            pinned: Schema.Array(Schema.String),
          }),
        ),
      ),
      saved: Schema.Boolean,
      focused: Schema.Literals([0, 1]),
      activeEntries: Schema.NullOr(activeEntriesSchema),
    }),
    {
      decode: SchemaGetter.transform((value) => ({
        panes: parseTabLayout(value),
        saved: savedFlag(value).pipe(
          Option.map((saved) => saved.saved),
          Option.getOrElse(() => true),
        ),
        focused: savedFocus(value).pipe(
          Option.map((layout) => layout.focused),
          Option.getOrElse(() => 0 as const),
        ),
        activeEntries: savedActiveEntries(value).pipe(
          Option.map((layout) => layout.activeEntries),
          Option.getOrNull,
        ),
      })),
      encode: SchemaGetter.passthrough(),
    },
  ),
);
const foldsSchema = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.Struct({
      folded: Schema.Array(Schema.String),
      expanded: Schema.Array(Schema.String),
    }),
    {
      decode: SchemaGetter.transform(parseCodeFolds),
      encode: SchemaGetter.passthrough(),
    },
  ),
);
const tabs = Atom.family((worktreeId: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key: `porcelain.tabs.${worktreeId}`,
    schema: tabsSchema,
    defaultValue: () => ({
      panes: null,
      saved: false,
      focused: 0 as const,
      activeEntries: null,
    }),
  }),
);
export const tabActivationState = Atom.family((_worktreeId: string) =>
  Atom.make<{
    recent: readonly string[];
    actives: readonly [string | null, string | null] | null;
  }>({ recent: [], actives: null }).pipe(Atom.keepAlive),
);
const closedTabs = Atom.family((_worktreeId: string) =>
  Atom.make<readonly ClosedTabs[]>([]).pipe(Atom.keepAlive),
);
const folds = Atom.family((key: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key,
    schema: foldsSchema,
    defaultValue: () => ({ folded: [], expanded: [] }),
  }),
);

export const mergeNotes = Atom.family((worktreeId: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key: `porcelain.merge-notes.${worktreeId}`,
    schema: notesSchema,
    defaultValue: () => ({}),
  }),
);

export const organizedDiff = Atom.family((worktreeId: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key: `porcelain.organized-diff.${worktreeId}`,
    schema: Schema.NullOr(organizedDiffSchema),
    defaultValue: () => null,
  }).pipe(Atom.keepAlive),
);

export const mergeStepPassed = Atom.family((_worktreeId: string) =>
  Atom.make<{ step: string; left: number } | undefined>(undefined).pipe(
    Atom.keepAlive,
  ),
);

export const mergeShowsCode = Atom.family((_worktreeId: string) =>
  Atom.make(false).pipe(Atom.keepAlive),
);

export const mergeOpenRows = Atom.family((_step: string) =>
  Atom.make<ReadonlySet<string> | undefined>(undefined).pipe(Atom.keepAlive),
);

export const mergeSectionFocus = Atom.make<string | undefined>(undefined).pipe(
  Atom.keepAlive,
);

const walkthroughView = Atom.family((_worktreeId: string) =>
  Atom.make<'overview' | 'steps' | undefined>(undefined).pipe(Atom.keepAlive),
);

export function useWalkthroughView(worktreeId: string) {
  const [view, show] = useAtom(walkthroughView(worktreeId));
  return { view, show };
}

const walkthroughReading = Atom.family((worktreeId: string) =>
  Atom.kvs({
    runtime: storageRuntime,
    key: `porcelain.walkthrough.${worktreeId}`,
    schema: Schema.NullOr(readingSchema),
    defaultValue: () => null,
  }).pipe(Atom.keepAlive),
);

export function useWalkthroughReading(
  worktreeId: string,
  run: string,
  total: number,
) {
  const [saved, set] = useAtom(walkthroughReading(worktreeId));
  return {
    reading: readingOfRun(saved ?? undefined, run, total),
    goTo: (step: number) =>
      set((current) =>
        readingAt(readingOfRun(current ?? undefined, run, total), step, total),
      ),
  };
}

export function useTabLayoutStore(worktreeId: string) {
  const atom = tabs(worktreeId);
  const { panes, saved, focused, activeEntries } = useAtomValue(atom);
  const set = useAtomSet(atom);
  const registry = useAtomValue(atomRegistry);
  const activation = tabActivationState(worktreeId);
  const closed = closedTabs(worktreeId);
  return {
    panes,
    closed: useAtomValue(closed),
    setClosed: useAtomSet(closed),
    saved,
    focused,
    activeEntries,
    setFocused: (focused: 0 | 1) => {
      const current = registry.get(atom);
      if (current.focused !== focused)
        registry.set(atom, { ...current, focused });
    },
    save: (panes: readonly Pane[]) =>
      set((current) => ({ ...current, panes, saved: true })),
    latest: () => ({
      panes: registry.get(atom).panes,
      actives: registry.get(activation).actives,
    }),
    saveActives: (actives: readonly [string | null, string | null]) => {
      registry.set(activation, { ...registry.get(activation), actives });
    },
  };
}
export function useCodeFolds(worktreeId: string, entry: string) {
  const atom = folds(`porcelain.folds.${worktreeId}.${entry}`);
  const value = useAtomValue(atom);
  const set = useAtomSet(atom);
  return {
    folds: value,
    setCollapsed: (ids: readonly string[], collapsed: boolean) =>
      set((current) => withFolds(current, ids, collapsed)),
  };
}

type CodeScroll = Pick<CodeViewHandle<undefined, undefined>, 'scrollTo'>;
export const diffFilesShown = Atom.family((_document: string) =>
  Atom.make(DIFF_WINDOW_FILES).pipe(Atom.keepAlive),
);
const codeViewScroll = Atom.family((_owner: string) =>
  Atom.make<{
    viewer: CodeScroll | null;
    restored: { viewer: CodeScroll; owner: string } | null;
  }>({ viewer: null, restored: null }),
);
type CodeSelection = {
  lines: CodeViewLineSelection;
  version: number;
} | null;
const codePlaces = Atom.family((_owner: string) =>
  Atom.make<{
    scrollTop: number;
    selection: CodeSelection;
    focused: string | undefined;
  }>({
    scrollTop: 0,
    selection: null,
    focused: undefined,
  }).pipe(Atom.keepAlive),
);
export function useCodeViewScroll(owner: string) {
  const atom = codeViewScroll(useId());
  useAtomMount(atom);
  const registry = useAtomValue(atomRegistry);
  const place = codePlaces(owner);
  return {
    position: () => registry.get(place).scrollTop,
    selection: () => registry.get(place).selection,
    focused: () => registry.get(place).focused,
    rememberFocus: (focused: string | undefined) =>
      registry.set(place, { ...registry.get(place), focused }),
    rememberPosition: (scrollTop: number) => {
      registry.set(place, { ...registry.get(place), scrollTop });
    },
    rememberSelection: (selection: CodeSelection) => {
      registry.set(place, { ...registry.get(place), selection });
    },
    scrollTo: (request: Parameters<CodeScroll['scrollTo']>[0]) =>
      registry.get(atom).viewer?.scrollTo(request),
    restorePosition: (viewer: CodeScroll, headerHeight: number) => {
      const state = registry.get(atom);
      if (state.restored?.viewer === viewer && state.restored.owner === owner)
        return;
      viewer.scrollTo({
        type: 'position',
        position: registry.get(place).scrollTop + headerHeight,
        behavior: 'instant',
      });
      registry.set(atom, { ...state, restored: { viewer, owner } });
    },
    attach: (viewer: CodeScroll | null) => {
      if (!viewer) return;
      registry.set(atom, { ...registry.get(atom), viewer });
      return () => {
        const state = registry.get(atom);
        if (state.viewer === viewer)
          registry.set(atom, { ...state, viewer: null });
      };
    },
  };
}

export const pointedEntry = Atom.make<string | undefined>(undefined);
export const entryAhead = pointedEntry.pipe(
  Atom.debounce(READ_AHEAD_INTENT_MS),
);
export const readyEntry = Atom.make<string | undefined>(undefined).pipe(
  Atom.keepAlive,
);
export const readyEntryOwner = Atom.family((entry: string | undefined) =>
  Atom.make((get) => {
    get.set(readyEntry, entry);
    get.addFinalizer(() => {
      if (!get.registry.getNodes().has(readyEntry)) return;
      if (get.registry.get(readyEntry) === entry)
        get.registry.set(readyEntry, undefined);
    });
  }).pipe(Atom.setIdleTTL(0)),
);

const diffFocus = Atom.family(
  (_document: { worktreeId: string; entry: string }) =>
    Atom.make<string | null>(null).pipe(Atom.keepAlive),
);
const diffFocusOwner = Atom.family(
  (input: { worktreeId: string; entry: string; path: string }) =>
    Atom.make((get) => {
      const focus = diffFocus({
        worktreeId: input.worktreeId,
        entry: input.entry,
      });
      get.set(focus, input.path);
      get.addFinalizer(() => {
        if (!get.registry.getNodes().has(focus)) return;
        if (get.registry.get(focus) === input.path)
          get.registry.set(focus, null);
      });
    }),
);
const noDiffFocus = Atom.make(null);
export function usePublishDiffFocus(
  input: { worktreeId: string; entry: string; path: string } | undefined,
) {
  useAtomMount(input ? diffFocusOwner(input) : noDiffFocus);
}
export function useDiffFocus(worktreeId: string, entry: string | undefined) {
  return (
    useAtomValue(diffFocus({ worktreeId, entry: entry ?? '' })) ?? undefined
  );
}

export { tabs as tabLayoutState };

const reviewPanelOpen = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.review-panel.open',
  schema: Schema.Boolean,
  defaultValue: () => true,
}).pipe(Atom.keepAlive);
const guidePanelOpen = Atom.kvs({
  runtime: storageRuntime,
  key: 'porcelain.review-panel.open-beside-guide',
  schema: Schema.Boolean,
  defaultValue: () => false,
}).pipe(Atom.keepAlive);
export function useReviewPanelOpen(guided = false) {
  const panel = guided ? guidePanelOpen : reviewPanelOpen;
  return { open: useAtomValue(panel), setOpen: useAtomSet(panel) };
}

export const firstDocumentTitle = Atom.family((_worktreeId: string) =>
  Atom.make<string | undefined>(undefined).pipe(Atom.keepAlive),
);

const titleOwners = new Map<string, OwnedTitle>();

export const firstDocumentTitleOwner = Atom.family(
  (input: { worktreeId: string; title: string | undefined }) =>
    Atom.make((get) => {
      const owner = Symbol();
      titleOwners.set(input.worktreeId, { owner, title: input.title });
      get.set(firstDocumentTitle(input.worktreeId), input.title);
      get.addFinalizer(() => {
        if (releaseTitle(titleOwners.get(input.worktreeId), owner)) return;
        titleOwners.delete(input.worktreeId);
        get.set(firstDocumentTitle(input.worktreeId), undefined);
      });
    }),
);

export const pullRequestCheckFocus = Atom.make<
  { projectId: string; number: number; name: string } | undefined
>(undefined).pipe(Atom.keepAlive);

export const pullRequestConversationPlace = Atom.family((_document: string) =>
  Atom.make<number | null>(null).pipe(Atom.keepAlive),
);

export const waitedLong = Atom.family((owner: string) =>
  Atom.make((get) => {
    if (owner === '') return false;
    const timer = setTimeout(() => get.setSelf(true), LONG_WAIT_MS);
    get.addFinalizer(() => clearTimeout(timer));
    return false;
  }).pipe(Atom.setIdleTTL(0)),
);

export const drawnOnce = Atom.family((owner: string) =>
  Atom.make((get) => {
    if (owner === '') return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => get.setSelf(true));
    });
    get.addFinalizer(() => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    });
    return false;
  }).pipe(Atom.setIdleTTL(0)),
);
