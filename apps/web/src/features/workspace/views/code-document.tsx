import { TruncatedText } from '@/shared/views/truncated-text';

import { createPortal } from 'react-dom';
import { BarAction } from '@/shared/workspace/bar-action';
import { CheckIcon, SquareIcon } from 'lucide-react';
import type {
  FileDiffMetadata,
  CodeViewItem,
  CodeViewLineSelection,
} from '@pierre/diffs';
import { DEFAULT_VIRTUAL_FILE_METRICS } from '@pierre/diffs';
import { CodeView, type CodeViewReactOptions } from '@pierre/diffs/react';
import { useHotkey } from '@tanstack/react-hotkeys';
import {
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  PilcrowIcon,
} from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { arrivingCode } from '@/shared/lib/pending-shape';
import { ButtonGroup } from '@/components/ui/button-group';
import { notify } from '@/shared/views/notify';
import { DiscardButton } from '@/features/git-actions/index';
import {
  contentVersion,
  PIERRE_CHANGES_HEADER_CSS,
  PIERRE_FILE_CSS,
  PIERRE_CARD_CSS,
  PIERRE_HEADER_CSS,
  PIERRE_INSET_CSS,
  PIERRE_SURFACE_CSS,
  PIERRE_THEME,
  PIERRE_HIGHLIGHTER,
  PIERRE_COMMENT_CSS,
} from '@/shared/lib/pierre';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { usePreferences, useTheme } from '@/features/preferences/index';
import { fileChangeBars } from '../adapters/file-changes';
import { revealFileMatch } from '../adapters/reveal-file-match';
import { CODE_GUTTERS } from '../rules/code-gutters';
import { PendingFiles } from './pending-files';
import { Spinner } from '@/components/ui/spinner';
import type { FileFindMatch } from '../rules/find-in-text';

import {
  type CodeEntry,
  codeTarget,
  type LineCounts,
  lineCounts,
  entryLineCounts,
  reopenHiddenLines,
  shownDiff,
} from '../adapters/code-entries';

import { useOpenHiddenLines } from '../commands/hidden-lines';
import { useToggleReviewed } from '../commands/reviewed';
import { ChangeCounts } from './change-counts';
import { FoldButton } from './fold-button';
import { isFolded } from '../rules/code-folds';
import { discardSelection } from '../rules/discard-selection';
import { stepLine } from '../adapters/code-lines';
import { focusWhenShown } from '@/shared/lib/focus-when-shown';
import type { DocumentInteraction } from '../rules/documents';
import { type ReviewScope } from '@porcelain/client/changes/rules';
import type { ReviewRange } from '@porcelain/client/changes/rules';
import { useCodeFolds, useCodeViewScroll, usePublishDiffFocus } from '../store';

import { type ConnectionContext } from '@/shared/workspace/connection';
import {
  CommentThread,
  commentRange,
  diffLineText,
  fileLineText,
  hasLines,
  isInHunk,
  useComments,
  useKeepOpenEdits,
  useUnfinishedPlaces,
  type CommentBox,
  type LineRange,
} from '@/features/comments/index';
import {
  commentIdAt,
  shownLines,
  type CommentAnchor,
  type DraftComment,
  type UnfinishedPlace,
} from '@porcelain/client/comments/rules';

type CommentNote = {
  side: LineRange['side'];
  line: number;
  drafts: DraftComment[];
  boxes: string[];
};
type LinesAnchor = Extract<CommentAnchor, { kind: 'lines' }>;
type PlacedBox = CommentBox & { entry: string; anchor: LinesAnchor };

type Props = {
  onReview?: (entry: CodeEntry) => void;
  entries: readonly CodeEntry[];
  listed?: readonly ListedComparison[];
  waiting?: readonly string[] | undefined;
  reading?: boolean;
  paths?: readonly string[];
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  header?: (controls: CodeHeaderControls) => ReactNode;
  footer?: () => ReactNode;
  emptyActions?: ReactNode;
  headerLeading?: ReactNode;
  headerActions?: ReactNode;
  toolbar?: (collapseControl: ReactNode) => ReactNode;
  foundMatch?: FileFindMatch & { nonce: number };
  compactThreads?: boolean;
  fileDiff?: FileDiffMetadata | undefined;
  disableFileHeader?: boolean;
  fullHeight?: boolean;
  compactHeight?: boolean;
  collapsible?: boolean;
  range?: ReviewRange;
  column?: boolean;
  folded?: boolean | undefined;
  gutters?: boolean;
  comments?: boolean;
  expandable?: boolean;
};
export type ListedComparison = {
  id: string;
  path: string;
  state: 'code' | 'pending' | 'omitted';
};
type PendingJump = {
  path: string;
  id?: string | undefined;
  focus?: boolean;
};
export type CodeHeaderControls = {
  collapse: ReactNode;
  whitespace: ReactNode;
  current: string | undefined;
  counts: ReadonlyMap<string, LineCounts>;
  open: (path: string) => void;
  awaiting: string | undefined;
  landed: (path: string) => void;
};
export function CodeDocument(props: Props) {
  const review = useToggleReviewed(
    props.scope,
    props.context,
    (notice) => notify(notice),
    props.range,
  );
  const surface = {
    ...props,
    writeBlock: review.writeBlock,
    onToggleReviewed: (entry: CodeEntry) => {
      if (review.writeBlock || entry.review?.current === false) return;
      if (props.onReview) props.onReview(entry);
      else review.toggle(entry.review);
    },
  };
  const key = JSON.stringify([props.interaction.entry, props.range]);
  return props.comments ? (
    <CommentedSurface key={key} {...surface} />
  ) : (
    <CodeSurface key={key} {...surface} />
  );
}
function CommentedSurface(
  props: Props & {
    writeBlock: string | undefined;
    onToggleReviewed: (entry: CodeEntry) => void;
  },
) {
  const owner = { scope: props.scope, context: props.context };
  const { view } = useComments(owner);
  const unfinished = useUnfinishedPlaces(owner);
  const drafts = (view?.comments ?? []).filter(
    (comment) => comment.publication.status === 'draft',
  );
  return (
    <CodeSurface {...props} commentDrafts={drafts} unfinished={unfinished} />
  );
}
function CodeSurface({
  entries,
  listed: givenListed,
  waiting = [],
  reading = false,
  paths,
  scope,
  context: gitContext,
  interaction,
  header,
  footer,
  headerLeading,
  headerActions: givenHeaderActions,
  emptyActions,
  toolbar,
  foundMatch,
  disableFileHeader = false,
  fileDiff,
  compactThreads = false,
  fullHeight = false,
  compactHeight = false,
  collapsible = false,
  column = false,
  folded = false,
  gutters = column,
  range,
  expandable = false,
  onToggleReviewed,
  writeBlock,
  commentDrafts,
  unfinished = [],
}: Props & {
  writeBlock: string | undefined;
  onToggleReviewed: (entry: CodeEntry) => void;
  commentDrafts?: readonly DraftComment[];
  unfinished?: readonly UnfinishedPlace[];
}) {
  const [composer, setComposer] = useState<
    (LineRange & { id: string; box: string; arriving: boolean }) | null
  >(null);
  const place = useId();
  const [surfaceKey] = useState(() => ({}));
  useKeepOpenEdits(place);
  const { dark } = useTheme();
  const openHiddenLines = useOpenHiddenLines(gitContext.connection, scope);
  const { preferences, setPreference } = usePreferences();
  const comparisons: readonly ListedComparison[] =
    givenListed ??
    entries.map((entry) => ({ id: entry.id, path: entry.path, state: 'code' }));
  const listed = comparisons.filter((entry) => entry.state !== 'omitted');
  const folds = useCodeFolds(interaction.worktreeId, interaction.entry);
  const scrollOwner = JSON.stringify([
    gitContext.connection.environmentId,
    interaction.worktreeId,
    interaction.entry,
    range,
  ]);
  const viewer = useCodeViewScroll(scrollOwner);
  const [savedSelection, saveSelection] = useState(() => viewer.selection());
  const selectedEntry = savedSelection
    ? entries.find((entry) => entry.id === savedSelection.lines.id)
    : undefined;
  const staleSelection =
    savedSelection !== null &&
    selectedEntry?.version !== savedSelection.version;
  const selection = staleSelection ? null : (savedSelection?.lines ?? null);
  const setSelection = (next: CodeViewLineSelection | null) => {
    const entry = next
      ? entries.find((entry) => entry.id === next.id)
      : undefined;
    const selected =
      next && entry ? { lines: next, version: entry.version } : null;
    saveSelection(selected);
    viewer.rememberSelection(selected);
  };
  const [cursor, setCursor] = useState<CodeViewLineSelection | null>(null);
  const [spoken, speak] = useState('');
  const headers = useId();
  const focusHeader = (id: string) => focusWhenShown(`${headers}-${id}`);
  const discard = discardSelection(selection?.range);
  const [focusedId, focus] = useState(() => viewer.focused());
  const [awaited, awaitJump] = useState<PendingJump>();
  if (
    awaited !== undefined &&
    (!interaction.active ||
      !(
        paths?.includes(awaited.path) ||
        comparisons.some((entry) => entry.path === awaited.path)
      ))
  )
    awaitJump(undefined);
  const landing = awaited && interaction.active ? landOn(awaited) : undefined;
  function landOn(jump: PendingJump) {
    const exact = comparisons.find((entry) => entry.id === jump.id);
    if (exact?.state === 'code' || exact?.state === 'pending') return exact;
    const forPath = comparisons.filter((entry) => entry.path === jump.path);
    const first = forPath[0];
    if (first?.state !== 'omitted') return first;
    return (
      forPath.find((entry) => entry.state === 'pending') ??
      forPath.find((entry) => entry.state === 'code') ??
      first
    );
  }
  const setFocusedId = (id: CodeEntry['id'] | undefined) => {
    awaitJump(undefined);
    focus(id);
    viewer.rememberFocus(id);
  };
  const focused = Math.max(
    listed.findIndex((entry) => entry.id === focusedId),
    0,
  );
  const focusedEntry = entries.find(
    (entry) => entry.id === listed[focused]?.id,
  );
  const focusedPath = listed[focused]?.path;
  usePublishDiffFocus(
    interaction.active && focusedPath !== undefined && listed.length > 1
      ? {
          worktreeId: interaction.worktreeId,
          entry: interaction.entry,
          path: focusedPath,
        }
      : undefined,
  );
  const followScroll = (view: ScrolledView) => {
    const top = view.getScrollTop();
    const atEnd = top + view.getHeight() >= view.getScrollHeight() - 1;
    if (awaited !== undefined || cursor || atEnd) return;
    const line = top + FOLLOW_SLACK;
    let inView: string | undefined;
    for (const item of view.getRenderedItems()) {
      const itemTop = view.getTopForItem(item.id);
      if (itemTop !== undefined && itemTop <= line) inView = item.id;
    }
    if (inView === undefined && top === 0) inView = listed[0]?.id;
    if (
      inView === undefined ||
      inView === listed[focused]?.id ||
      !listed.some((entry) => entry.id === inView)
    )
      return;
    focus(inView);
    viewer.rememberFocus(inView);
  };
  const foldable = column || collapsible || entries.length > 1;
  const collapsed = new Set(
    entries
      .filter((entry) =>
        isFolded(
          folds.folds,
          entry.id,
          entries.length > 1 &&
            (entry.review?.reviewed === true ||
              entry.section !== undefined ||
              entry.group?.folded === true),
        ),
      )
      .map((entry) => entry.id),
  );
  const [requestedMatch, setRequestedMatch] = useState<number>();
  const [revealedMatch, setRevealedMatch] = useState<number>();
  const revealMatch = (host: HTMLElement) => {
    if (
      foundMatch &&
      preferences.lineOverflow === 'scroll' &&
      revealedMatch !== foundMatch.nonce &&
      revealFileMatch(host, foundMatch)
    )
      setRevealedMatch(foundMatch.nonce);
  };
  const [handledFile, setHandledFile] = useState<number>();
  const focusEntry = (index: number) => {
    const entry = listed[index];
    if (!entry) return;
    setSelection(null);
    setCursor(null);
    setFocusedId(entry.id);
    if (entries.some((shown) => shown.id === entry.id)) {
      viewer.scrollTo({ type: 'item', id: entry.id, align: 'start' });
      focusHeader(entry.id);
    } else awaitJump({ path: entry.path, id: entry.id, focus: true });
  };
  const moveLine = (by: 1 | -1, extend: boolean) => {
    const from = cursor ?? selection;
    const started = entries.find((item) => item.id === from?.id);
    const entry = cursor && started ? started : focusedEntry;
    if (!entry) return;
    const range = from && from.id === entry.id ? from.range : undefined;
    const step = stepLine(entry, range, { by, extend });
    if (!step) return;
    const lines = { id: entry.id, range: step.range };
    setFocusedId(entry.id);
    folds.setCollapsed([entry.id], false);
    setSelection(lines);
    setCursor(lines);
    speak(step.label);
    viewer.scrollTo({
      type: 'line',
      id: entry.id,
      lineNumber: step.range.end,
      side: step.range.side,
      align: 'nearest',
    });
  };
  const keepView = () => {
    if (cursor) setCursor(null);
    if (awaited !== undefined) awaitJump(undefined);
  };
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const linesOf = (entry: CodeEntry, lines: LineRange) => {
    if (entry.kind === 'file') {
      const shown =
        lines.side === 'additions' &&
        lines.end <= entry.contents.split('\n').length;
      return shown ? fileLineText(entry.contents, lines) : undefined;
    }
    const diff = shownDiff(entry, surfaceKey);
    return hasLines(diff, lines) ? diffLineText(diff, lines) : undefined;
  };
  const surface = commentSurface(compactThreads, range);
  const openComposer = (next: LineRange & { id: string }) => {
    const entry = byId.get(next.id);
    if (!entry) return;
    const { side, start, end } = next;
    const text = linesOf(entry, next) ?? '';
    const box = commentIdAt(
      { kind: 'lines', path: entry.path, side, start, end, text },
      unfinished,
    );
    setComposer({ ...next, box, arriving: true });
  };
  const boxes = new Map<string, PlacedBox>();
  const composedIn = composer && byId.get(composer.id);
  if (composer && composedIn) {
    const { side, start, end } = composer;
    const hidden =
      composedIn.kind === 'diff' && !isInHunk(composedIn.fileDiff, composer);
    const anchor = {
      kind: 'lines' as const,
      surface: hidden ? ('file' as const) : surface,
      path: composedIn.path,
      side,
      start,
      end,
      text: linesOf(composedIn, composer) ?? '',
    };
    const id = composer.box;
    const kept = unfinished.find((comment) => comment.id === id);
    const moved =
      kept?.anchor.kind === 'lines'
        ? shownLines({ ...kept, anchor: kept.anchor }, (lines) =>
            linesOf(composedIn, lines),
          )
        : undefined;
    boxes.set(id, {
      id,
      anchor: moved ?? anchor,
      entry: composer.id,
      arriving: composer.arriving,
      changed: kept !== undefined && !moved,
    });
  }
  for (const { id, anchor, commentId, movedFrom } of unfinished) {
    if (commentId !== undefined || anchor.kind !== 'lines' || boxes.has(id))
      continue;
    const onPath = entries.filter((entry) => entry.path === anchor.path);
    const same = onPath.flatMap((entry) => {
      const lines = shownLines({ anchor, movedFrom }, (place) =>
        linesOf(entry, place),
      );
      return lines ? [{ anchor: lines, entry: entry.id }] : [];
    })[0];
    const changed =
      anchor.surface === surface
        ? onPath.find((entry) => linesOf(entry, anchor) !== undefined)
        : undefined;
    if (same) boxes.set(id, { id, ...same });
    else if (changed)
      boxes.set(id, { id, anchor, entry: changed.id, changed: true });
  }
  const closeBox = (id: string) => {
    const box = boxes.get(id);
    if (!box) return;
    focusHeader(box.entry);
    if (box.arriving === undefined) return;
    setComposer(null);
    setSelection(null);
  };
  const notesFor = (entry: CodeEntry): CommentNote[] => {
    if (commentDrafts === undefined) return [];
    const notes = new Map<string, CommentNote>();
    const note = (side: LineRange['side'], line: number) => {
      const key = `${side}:${line}`;
      const found = notes.get(key) ?? { side, line, drafts: [], boxes: [] };
      notes.set(key, found);
      return found;
    };
    for (const draft of commentDrafts) {
      const anchor = draft.anchor;
      if (anchor.kind !== 'lines' || anchor.path !== entry.path) continue;
      if (entry.kind === 'file' && anchor.side !== 'additions') continue;
      const lines =
        draft.movedFrom &&
        shownLines({ anchor, movedFrom: draft.movedFrom }, (place) =>
          linesOf(entry, place),
        );
      note(anchor.side, (lines ?? anchor).end).drafts.push(draft);
    }
    for (const box of boxes.values())
      if (box.entry === entry.id)
        note(box.anchor.side, box.anchor.end).boxes.push(box.id);
    return [...notes.values()];
  };
  const items: CodeViewItem<CommentNote>[] = entries.map((entry) => {
    const notes = notesFor(entry);
    const shared = {
      id: entry.id,
      collapsed: collapsed.has(entry.id),
      version: contentVersion(
        JSON.stringify([entry.version, collapsed.has(entry.id), notes]),
      ),
    };
    const target = codeTarget(entry, surfaceKey);
    return target.type === 'diff'
      ? {
          ...shared,
          ...target,
          annotations: notes.map((note) => ({
            side: note.side,
            lineNumber: note.line,
            metadata: note,
          })),
        }
      : {
          ...shared,
          ...target,
          annotations: notes.map((note) => ({
            lineNumber: note.line,
            metadata: note,
          })),
        };
  });
  const sectionStarts = new Map<string, string>();
  for (const entry of entries) {
    const section = entry.group?.label ?? entry.section;
    if (section !== undefined && ![...sectionStarts.values()].includes(section))
      sectionStarts.set(entry.id, section);
  }
  const firstReviewEntryByPath = new Map<string, string>();
  for (const entry of entries) {
    if (entry.review && !firstReviewEntryByPath.has(entry.review.path))
      firstReviewEntryByPath.set(entry.review.path, entry.id);
  }
  const paddingBottom = fullHeight || footer ? 12 : 160;
  const bare = disableFileHeader || compactHeight;
  const options: CodeViewReactOptions<CommentNote, undefined> = {
    preferredHighlighter: PIERRE_HIGHLIGHTER,
    theme: PIERRE_THEME,
    themeType: dark ? 'dark' : 'light',
    overflow: preferences.lineOverflow,
    diffStyle: preferences.diffStyle,
    diffIndicators: 'classic',
    hunkSeparators: 'line-info',
    ...(expandable ? { loadDiffFiles: openHiddenLines } : {}),
    stickyHeaders: !disableFileHeader && !fullHeight,
    scrollWithAncestor: fullHeight,
    disableFileHeader: disableFileHeader || compactHeight,
    enableLineSelection: true,
    enableGutterUtility: commentDrafts !== undefined,
    onGutterUtilityClick: (range, context) => {
      const lines = commentRange(range);
      if (!lines || commentDrafts === undefined) return;
      if (context.item.type === 'file' && lines.side !== 'additions') return;
      folds.setCollapsed([context.item.id], false);
      openComposer({ id: context.item.id, ...lines });
    },
    onLineClick: (_, context) => setFocusedId(context.item.id),
    onLineNumberClick: (_, context) => setFocusedId(context.item.id),
    onPostRender: (host, _file, phase, context) => {
      if (phase === 'unmount') return;
      if (context.item.type === 'file') revealMatch(host);
      else if (expandable && context.type === 'diff')
        reopenHiddenLines(context.item.fileDiff, context.instance);
    },
    lineHoverHighlight: 'number',
    unsafeCSS: `${compactThreads ? '[data-line-annotation]:has([data-file-thread-marker]) { margin-left: 0; }' : ''}${fileChangeBars(fileDiff)}${column ? PIERRE_CARD_CSS + PIERRE_CHANGES_HEADER_CSS : ''}${PIERRE_SURFACE_CSS}${commentDrafts === undefined ? '' : PIERRE_COMMENT_CSS}${disableFileHeader || compactHeight ? '[data-code] { padding-top: 0 !important; }' : PIERRE_HEADER_CSS}${disableFileHeader || compactHeight || column ? '' : PIERRE_INSET_CSS}${compactThreads ? PIERRE_FILE_CSS : ''}${compactHeight ? '[data-diffs-header], pre { border: 0; border-radius: 0; }' : ''}`,
    itemMetrics: {
      ...(column && !bare ? COLUMN_METRICS : {}),
      ...(bare ? { paddingTop: 0 } : {}),
      ...CODE_SIZE_METRICS[preferences.codeSize],
    },
    layout: {
      paddingTop: disableFileHeader || compactHeight ? 0 : 12,
      paddingBottom: compactHeight ? 0 : paddingBottom,
      gap: 12,
    },
  };
  const allCollapsed =
    entries.length > 0 && entries.every((entry) => collapsed.has(entry.id));

  const setAllCollapsed = (next: boolean) =>
    folds.setCollapsed(
      entries.map((entry) => entry.id),
      next,
    );
  const toggle = (id: string) => {
    setFocusedId(id);
    folds.setCollapsed([id], !collapsed.has(id));
  };

  const collapseIcon = allCollapsed ? (
    <ChevronsUpDownIcon aria-hidden="true" data-icon="inline-start" />
  ) : (
    <ChevronsDownUpIcon aria-hidden="true" data-icon="inline-start" />
  );
  const collapseLabel = allCollapsed
    ? 'Expand all files'
    : 'Collapse all files';
  const collapseButton = (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => setAllCollapsed(!allCollapsed)}
    >
      {collapseIcon}
      {collapseLabel}
    </Button>
  );
  const whitespaceHidden = preferences.whitespace === 'hide';
  const whitespaceLabel = whitespaceHidden
    ? 'Show whitespace'
    : 'Hide whitespace';
  const toggleWhitespace = () =>
    setPreference('whitespace', whitespaceHidden ? 'show' : 'hide');
  const whitespaceControl =
    expandable && column && !folded ? (
      <Button size="sm" variant="ghost" onClick={toggleWhitespace}>
        {reading && waiting.length === 0 ? (
          <Spinner aria-hidden="true" data-icon="inline-start" />
        ) : (
          <PilcrowIcon aria-hidden="true" data-icon="inline-start" />
        )}
        {whitespaceLabel}
      </Button>
    ) : null;
  const whitespaceAction =
    expandable && !column ? (
      <BarAction
        label={whitespaceLabel}
        icon={PilcrowIcon}
        iconOnly={!whitespaceHidden}
        onClick={toggleWhitespace}
      />
    ) : null;
  const headerActions = whitespaceAction ? (
    <>
      {givenHeaderActions}
      {whitespaceAction}
    </>
  ) : (
    givenHeaderActions
  );
  const collapseControl = entries.length > 1 && !folded ? collapseButton : null;
  const viewControls =
    whitespaceControl || collapseControl ? (
      <>
        {whitespaceControl}
        {collapseControl}
      </>
    ) : null;
  const paneFile =
    interaction.toolbarTarget !== undefined &&
    /^(file|review-file|review-change|change|branch):/.test(interaction.entry);
  const paneActions =
    paneFile &&
    (focusedEntry ? (
      <>
        {focusedEntry.review && (
          <BarAction
            label="Reviewed"
            variant="outline"
            icon={focusedEntry?.review?.reviewed ? CheckIcon : SquareIcon}
            shortcut={SHORTCUTS.toggleReviewed}
            description={writeBlock}
            disabled={
              Boolean(writeBlock) ||
              focusedEntry.review.current === false ||
              !focusedEntry.review.fingerprint
            }
            pressed={focusedEntry?.review?.reviewed}
            onClick={() => {
              if (focusedEntry) onToggleReviewed(focusedEntry);
            }}
          />
        )}
        {headerActions}
      </>
    ) : (
      <>
        {emptyActions ?? givenHeaderActions}
        {whitespaceAction}
      </>
    ));
  const renderHeader =
    header &&
    (() =>
      header({
        collapse: collapseControl,
        whitespace: whitespaceControl,
        current: listed[focused]?.path,
        counts: lineCounts(entries),
        open: (path) => {
          const entry = listed.find((candidate) => candidate.path === path);
          if (entry) {
            folds.setCollapsed([entry.id], false);
            setFocusedId(entry.id);
          }
          const first = landOn({ path });
          if (first?.state === 'code')
            viewer.scrollTo({ type: 'item', id: first.id, align: 'start' });
          else awaitJump({ path });
        },
        awaiting: landing?.state === 'omitted' ? landing.path : undefined,
        landed: (path) => {
          if (awaited?.path === path) awaitJump(undefined);
        },
      }));

  return (
    <div
      role="region"
      aria-label="Code content"
      onWheel={keepView}
      onTouchMove={keepView}
      onPointerDown={keepView}
      onKeyDown={(event) => {
        if (SCROLL_KEYS.has(event.key) && !isTextField(event.target))
          keepView();
      }}
      className={cn(
        '@container/code relative flex min-h-0 flex-1 flex-col',
        compactThreads && 'file-code',
        compactHeight && 'overflow-hidden rounded-lg border',
      )}
    >
      {interaction.toolbarTarget &&
        paneActions &&
        createPortal(paneActions, interaction.toolbarTarget)}
      {interaction.active && listed.length > 0 && (
        <CodeShortcuts
          next={() => focusEntry(Math.min(focused + 1, listed.length - 1))}
          previous={() => focusEntry(Math.max(focused - 1, 0))}
          line={moveLine}
          review={() => {
            if (!focusedEntry?.review) return;
            onToggleReviewed(focusedEntry);
            speak(
              writeBlock ??
                `${focusedEntry.path} ${focusedEntry.review.reviewed ? 'is not reviewed' : 'is reviewed'}`,
            );
          }}
          comment={() => {
            const lines = selection ? commentRange(selection.range) : null;
            if (commentDrafts === undefined) return;
            if (!selection || !lines) {
              speak('Select a line first with N or P.');
              return;
            }
            const entry = entries.find((item) => item.id === selection.id);
            if (entry?.kind === 'file' && lines.side !== 'additions') return;
            folds.setCollapsed([selection.id], false);
            openComposer({ id: selection.id, ...lines });
            if (cursor)
              viewer.scrollTo({
                type: 'line',
                id: selection.id,
                lineNumber: lines.end,
                side: lines.side,
                align: 'center',
              });
          }}
        />
      )}
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      {staleSelection && !folded && (
        <p
          role="status"
          className="absolute bottom-3 left-3 z-10 rounded-lg border bg-popover p-2 text-xs"
        >
          Code changed since these lines were selected. Select lines again.
        </p>
      )}
      {discard &&
        !folded &&
        selectedEntry?.discardScope &&
        selectedEntry.current !== false && (
          <div className="absolute bottom-3 left-3 z-10 rounded-lg border bg-popover p-2">
            <DiscardButton
              scope={scope}
              context={gitContext}
              path={selectedEntry.path}
              hunk={{
                scope: selectedEntry.discardScope,
                ...discard,
              }}
              variant="compact"
            />
          </div>
        )}
      {toolbar
        ? toolbar(viewControls)
        : !column &&
          collapseControl && (
            <div className="flex shrink-0 justify-end px-3">
              {collapseControl}
            </div>
          )}
      {!folded &&
        entries.length === 0 &&
        (header || headerActions || footer || waiting.length > 0) && (
          <div
            className={cn(
              'min-h-0 flex-1 overflow-auto',
              gutters && CODE_GUTTERS,
            )}
            data-testid="empty-code-document"
          >
            {headerLeading && waiting.length === 0 && (
              <div className="flex items-center gap-1 px-3.5 py-2">
                {headerLeading}
              </div>
            )}
            {renderHeader?.()}
            <PendingFiles paths={waiting} column={column} />
            {footer?.()}
            {!paneFile && headerActions && waiting.length === 0 && (
              <div className="flex justify-end px-3.5 py-2">
                <ButtonGroup>{headerActions}</ButtonGroup>
              </div>
            )}
          </div>
        )}
      {compactHeight && entries[0] && (
        <div className="flex min-h-10 shrink-0 items-center gap-2 border-b bg-muted px-2 py-1">
          <TruncatedText
            className="min-w-0 flex-1 font-mono text-caption font-medium"
            text={entries[0].path}
          />
        </div>
      )}
      {!folded && entries.length > 0 && (
        <CodeView
          containerRef={arrivingCode}
          ref={(handle) => {
            if (!handle) return;
            const instance = handle.getInstance();
            if (!instance) return;
            const release = viewer.attach(instance);
            const frame = requestAnimationFrame(() => {
              if (
                !fullHeight &&
                listed.every((entry) => entry.state === 'code')
              )
                viewer.restorePosition(
                  instance,
                  options.stickyHeaders && !options.disableFileHeader
                    ? (options.itemMetrics?.diffHeaderHeight ??
                        DEFAULT_VIRTUAL_FILE_METRICS.diffHeaderHeight)
                    : 0,
                );
              const arrived =
                landing?.state === 'code'
                  ? entries.find((entry) => entry.id === landing.id)
                  : undefined;
              if (arrived) {
                handle.scrollTo({
                  type: 'item',
                  id: arrived.id,
                  align: 'start',
                });
                setFocusedId(arrived.id);
                if (awaited?.focus) focusHeader(arrived.id);
              }
              const requested = interaction.fileTarget;
              const requestedEntry = requested
                ? entries.find((entry) =>
                    requested.entry === undefined
                      ? entry.path === requested.path
                      : entry.id === requested.entry,
                  )
                : undefined;
              if (
                requested &&
                requestedEntry &&
                requested.nonce !== handledFile
              ) {
                folds.setCollapsed([requestedEntry.id], false);
                if (requested.lines) {
                  setSelection({
                    id: requestedEntry.id,
                    range: requested.lines,
                  });
                  handle.scrollTo({
                    type: 'line',
                    id: requestedEntry.id,
                    lineNumber: requested.lines.end,
                    side: requested.lines.side,
                    align: 'center',
                  });
                } else
                  handle.scrollTo({
                    type: 'item',
                    id: requestedEntry.id,
                    align: 'start',
                  });
                setFocusedId(requestedEntry.id);
                setHandledFile(requested.nonce);
              }
              const entry = entries[0];
              if (foundMatch && entry && requestedMatch !== foundMatch.nonce) {
                setSelection({
                  id: entry.id,
                  range: { start: foundMatch.line, end: foundMatch.line },
                });
                handle.scrollTo({
                  type: 'line',
                  id: entry.id,
                  lineNumber: foundMatch.line,
                  align: 'center',
                });
                const file = instance.getRenderedItems()[0];
                if (file?.type === 'file') revealMatch(file.element);
                setRequestedMatch(foundMatch.nonce);
              }
            });
            return () => {
              cancelAnimationFrame(frame);
              release?.();
            };
          }}
          items={items}
          {...(fullHeight
            ? {}
            : {
                onScroll: (scrollTop: number, view: ScrolledView) => {
                  viewer.rememberPosition(scrollTop);
                  followScroll(view);
                },
              })}
          selectedLines={selection}
          onSelectedLinesChange={(next) => {
            setSelection(next);
            setCursor(null);
            if (next) setFocusedId(next.id);
          }}
          renderAnnotation={(...[annotation]) => {
            const note = annotation.metadata;
            return (
              <CommentThread
                owner={{ scope, context: gitContext }}
                drafts={note.drafts}
                boxes={note.boxes.flatMap((id) => boxes.get(id) ?? [])}
                place={place}
                onArrived={() =>
                  setComposer(
                    (current) => current && { ...current, arriving: false },
                  )
                }
                onClose={closeBox}
                onLeave={(id) => {
                  const box = boxes.get(id);
                  if (box) focusHeader(box.entry);
                }}
                className="mx-3 my-2 max-w-[min(100%,48rem)]"
              />
            );
          }}
          renderHeaderMetadata={(item) => {
            const entry = byId.get(item.id);
            if (disableFileHeader || !entry) return null;
            const first = item.id === entries[0]?.id;
            const actions = !paneFile && first ? headerActions : null;
            const leading = item.id === entries[0]?.id ? headerLeading : null;
            const stale = entry.review?.stale ? (
              <TruncatedText
                className="rounded-md bg-graph-4/15 px-1.5 py-0.5 font-sans text-2xs text-graph-4"
                text="Changed since reviewed"
              />
            ) : null;
            if (column)
              return (
                <span className="flex min-w-0 items-center gap-1.5">
                  {stale}
                  <ChangeCounts counts={entryLineCounts(entry)} />
                </span>
              );
            if (!stale && !leading && !actions) return null;
            return (
              <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
                {stale}
                {leading}
                {actions && <ButtonGroup>{actions}</ButtonGroup>}
              </div>
            );
          }}
          options={options}
          className={cn(
            compactHeight && 'max-h-48 flex-none overflow-auto',
            !compactHeight && fullHeight && 'flex-none overflow-visible',
            !compactHeight && !fullHeight && 'min-h-0 flex-1 overflow-auto',
            gutters && CODE_GUTTERS,
          )}
          {...(renderHeader ? { renderCodeViewHeader: renderHeader } : {})}
          {...(footer ? { renderCodeViewFooter: footer } : {})}
          renderHeaderPrefix={(item) => {
            const entry = byId.get(item.id);
            if (!entry) return null;
            const isCollapsed = collapsed.has(item.id);
            const review = entry.review;
            const control =
              review &&
              !paneFile &&
              firstReviewEntryByPath.get(review.path) === entry.id
                ? review.control
                : null;
            return (
              <span
                id={`${headers}-${item.id}`}
                role="group"
                aria-label={`${entry.path}, file ${listed.findIndex((file) => file.id === item.id) + 1} of ${listed.length}`}
                tabIndex={-1}
                className={cn(
                  'flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  column ? 'gap-2' : 'gap-1',
                )}
              >
                {sectionStarts.has(item.id) && (
                  <TruncatedText
                    className="mr-2 hidden max-w-64 border-r pr-2 font-sans text-xs font-medium @code-wide/code:block"
                    text={sectionStarts.get(item.id) ?? ''}
                  />
                )}
                {foldable && (
                  <FoldButton
                    name={entry.path}
                    expanded={!isCollapsed}
                    onClick={() => toggle(item.id)}
                  />
                )}
                {control}
              </span>
            );
          }}
          renderHeaderFilenameSuffix={(item) => {
            const entry = byId.get(item.id);
            if (!entry) return null;
            return entry.note && (column || !ICON_STATUSES.has(entry.note)) ? (
              <TruncatedText
                className="ml-2 hidden max-w-48 font-sans text-xs text-muted-foreground @code-wide/code:block"
                text={entry.note}
              />
            ) : null;
          }}
        />
      )}
      {!folded && fullHeight && entries.length > 0 && (
        <PendingFiles paths={waiting} column={column} />
      )}
    </div>
  );
}

function commentSurface(compactThreads: boolean, range?: ReviewRange) {
  if (compactThreads) return 'file' as const;
  return range?.kind === 'branch'
    ? ('branch-file' as const)
    : ('change' as const);
}

const ICON_STATUSES = new Set(['added', 'deleted', 'modified', 'renamed']);

const FOLLOW_SLACK = 8;

const COLUMN_METRICS = {
  lineHeight: 22,
  diffHeaderHeight: 41,
  paddingBottom: 1,
};

const CODE_SIZE_METRICS = {
  small: { lineHeight: 20 },
  default: {},
  large: { lineHeight: 24 },
};

type ScrolledView = {
  getScrollTop(): number;
  getHeight(): number;
  getScrollHeight(): number;
  getRenderedItems(): readonly { id: string }[];
  getTopForItem(id: string): number | undefined;
};

const SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

function isTextField(target: EventTarget) {
  return (
    target instanceof Element && target.closest('input, textarea') !== null
  );
}

function CodeShortcuts({
  next,
  previous,
  line,
  review,
  comment,
}: {
  next: () => void;
  previous: () => void;
  line: (by: 1 | -1, extend: boolean) => void;
  review: () => void;
  comment: () => void;
}) {
  const options = { ignoreInputs: true };
  useHotkey(SHORTCUTS.nextFile, next, options);
  useHotkey(SHORTCUTS.previousFile, previous, options);
  useHotkey(SHORTCUTS.nextLine, () => line(1, false), options);
  useHotkey(SHORTCUTS.previousLine, () => line(-1, false), options);
  useHotkey(SHORTCUTS.extendDown, () => line(1, true), options);
  useHotkey(SHORTCUTS.extendUp, () => line(-1, true), options);
  useHotkey(SHORTCUTS.comment, comment, options);
  return <FileReviewShortcut review={review} />;
}

function FileReviewShortcut({ review }: { review: () => void }) {
  useHotkey(SHORTCUTS.toggleReviewed, review, { ignoreInputs: true });
  return null;
}
