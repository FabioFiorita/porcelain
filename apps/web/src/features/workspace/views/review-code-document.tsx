import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import { diffSelection, omissionReason } from '@porcelain/client/changes/rules';
import { type ReactNode, useState } from 'react';
import { useHotkey } from '@tanstack/react-hotkeys';
import { CheckIcon, SquareIcon } from 'lucide-react';
import { BarAction } from '@/shared/workspace/bar-action';
import { SHORTCUTS } from '@/shared/workspace/shortcuts';
import { notify } from '@/shared/views/notify';
import { useToggleReviewed } from '../commands/reviewed';
import { Badge } from '@/components/ui/badge';
import { isImagePath } from '@porcelain/client/files/rules';
import { Button } from '@/components/ui/button';
import {
  changeId,
  changePath,
  selectionKey,
} from '@porcelain/client/changes/rules';
import {
  diffEntry,
  newFileEntry,
  useChangeDiffs,
  useChanges,
} from '@/features/changes/index';
import {
  ImagePreview,
  ImageVersions,
  useTextContents,
} from '@/features/files/index';
import { type ImageVersion, imageVersions } from '../rules/image-versions';
import { useHeldWhileHidden } from '@/shared/hooks/use-held-while-hidden';
import type { CodeEntry } from '../adapters/code-entries';

import { omittedReasonText } from '../rules/omitted-reasons';
import { usePrefetchReviewed, useReviewChangeItems } from '../queries/reviewed';
import type { DocumentInteraction } from '../rules/documents';
import { focusPatch, type LineSpan } from '@porcelain/client/changes/rules';
import {
  type Change,
  type DiffContent,
  groupChangedFiles,
  orderReviewChanges,
  worktreeChangedFile,
  type ReviewChangeItem,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  CodeDocument,
  type CodeHeaderControls,
  type ListedComparison,
} from './code-document';
import { PendingFiles } from './pending-files';
import { fileReviewControl, ReviewedControl } from './reviewed-control';
import {
  comparisonRead,
  comparisonWrites,
  type ComparisonRead,
  fileReviewable,
} from '../rules/comparison-writes';
import {
  usePreferences,
  useSupportingFilesApart,
} from '@/features/preferences/index';
import { type ConnectionContext } from '@/shared/workspace/connection';

export function ReviewCodeDocument({
  scope,
  context,
  interaction,
  paths,
  files = [],
  focus,
  header,
  headerActions,
  headerLeading,
  toolbar,
  footer,
  column = false,
  folded = false,
  gutters,
  fullHeight = false,
  windowLimit,
}: {
  gutters?: boolean;
  footer?: () => ReactNode;
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  paths?: readonly string[];
  files?: readonly { path: string; note?: string }[];
  focus?: Readonly<Record<string, readonly LineSpan[]>>;
  header?: (controls: CodeHeaderControls) => ReactNode;
  column?: boolean;
  folded?: boolean | undefined;
  fullHeight?: boolean | undefined;
  windowLimit?: number | undefined;
  headerActions?: ReactNode;
  headerLeading?: ReactNode;
  toolbar?: (collapseControl: ReactNode) => ReactNode;
}) {
  const { connection } = context;
  const { preferences } = usePreferences();
  const hideWhitespace =
    focus === undefined && preferences.whitespace === 'hide';
  usePrefetchReviewed(scope, context);
  const quiet = interaction.quiet === true;
  const changes = useHeldWhileHidden(
    useChanges(scope, connection),
    interaction.hidden === true,
  );
  const { ordered: items, sectionOf } = groupChangedFiles(
    orderReviewChanges(
      useReviewChangeItems(scope, context, changes, paths),
      files,
    ),
    useSupportingFilesApart(connection),
    worktreeChangedFile,
  );
  const statusToken = items[0]?.statusToken ?? '';
  const diffs = useChangeDiffs(
    scope,
    connection,
    statusToken,
    items[0]?.read ?? 0,
    items.flatMap((item) =>
      item.comparisons.some(
        (change) => change.scope === 'staged' || change.scope === 'unstaged',
      )
        ? [{ path: item.path, fingerprint: item.fingerprint }]
        : [],
    ),
    items.flatMap((item) =>
      item.comparisons.flatMap((change) => {
        const selection = diffSelection(change);
        return selection ? [selection] : [];
      }),
    ),
    hideWhitespace,
  );
  const untracked = useTextContents(
    connection,
    scope,
    interaction.hidden === true
      ? []
      : items.flatMap((item) =>
          item.comparisons.flatMap((change) =>
            change.scope === 'untracked' ? [change.path] : [],
          ),
        ),
  );
  const [settledLimit, setSettledLimit] = useState(windowLimit);
  const expanding =
    windowLimit !== undefined &&
    settledLimit !== undefined &&
    windowLimit > settledLimit;
  if (
    expanding &&
    !diffs.pending &&
    !diffs.failed &&
    !untracked.pending &&
    !untracked.failed
  )
    setSettledLimit(windowLimit);
  const owner = JSON.stringify([connection.environmentId, scope.worktreeId]);
  const [lastText, setLastText] = useState({
    owner,
    contents: untracked.contents,
  });
  if (
    interaction.hidden !== true &&
    !untracked.pending &&
    !untracked.failed &&
    (lastText.owner !== owner ||
      !sameTexts(lastText.contents, untracked.contents))
  )
    setLastText({ owner, contents: untracked.contents });
  const keptText = lastText.owner === owner ? lastText.contents : undefined;
  const keepText =
    quiet ||
    interaction.hidden === true ||
    untracked.pending ||
    untracked.failed;
  const textOf = (path: string) =>
    untracked.contents.get(path) ??
    (keepText ? keptText?.get(path) : undefined);
  const [lastDiffs, setLastDiffs] = useState({ owner, diffs: diffs.diffs });
  if (!diffs.pending && !diffs.failed && lastDiffs.diffs !== diffs.diffs)
    setLastDiffs({ owner, diffs: diffs.diffs });
  const kept = lastDiffs.owner === owner ? lastDiffs.diffs : undefined;
  const shownPatch = (change: Change): DiffContent | undefined => {
    const selection = diffSelection(change);
    return selection ? diffs.diffs.get(selectionKey(selection)) : undefined;
  };
  const livePatch = (change: Change): DiffContent | undefined =>
    diffs.recovering ? undefined : shownPatch(change);
  const patchOf = (change: Change): DiffContent | undefined => {
    const selection = diffSelection(change);
    if (!selection) return undefined;
    return shownPatch(change) ?? kept?.get(selectionKey(selection));
  };
  const loading = !quiet && (diffs.pending || untracked.pending);
  const failed =
    !diffs.pending &&
    !untracked.pending &&
    ((diffs.failed && (expanding || !kept?.size)) ||
      (untracked.failed && (expanding || !keptText?.size)));
  const readOf = (change: Change): ComparisonRead =>
    change.scope === 'untracked'
      ? {
          shown: textOf(change.path) !== undefined,
          current: untracked.contents.has(change.path),
        }
      : comparisonRead({
          unsupported: change.scope !== 'unmerged' && !change.supported,
          shown: patchOf(change) !== undefined,
          current: livePatch(change) !== undefined,
        });
  const notes = new Map(files.map((file) => [file.path, file.note]));
  const unrenderable = items.flatMap((item) => {
    const reasons = item.comparisons.flatMap((change) => {
      if (change.scope === 'unmerged') return ['Conflict'];
      if (change.scope === 'untracked') {
        const text = textOf(change.path);
        if (text === undefined)
          return untracked.pending ? [] : ['Not readable'];
        return newFileEntry(change, text) ? [] : ['Not readable'];
      }
      if (!change.supported) return ['Unsupported comparison'];
      const content = patchOf(change);
      if (!content) return [];
      if (content.kind === 'binary') return ['Binary change'];
      if (content.kind === 'omitted' && content.reason === 'only-whitespace')
        return [omissionReason(content.reason)];
      if (content.kind === 'omitted')
        return [`Content omitted: ${omissionReason(content.reason)}`];
      return diffEntry(change, content) ? [] : ['No single-file textual patch'];
    });
    const current = fileReviewable(item.comparisons.map(readOf));
    const [before] = item.comparisons.flatMap((change) =>
      change.scope === 'untracked' || change.scope === 'unmerged'
        ? []
        : imageVersions(change, patchOf(change)).filter(
            (version) => version.label === 'Before',
          ),
    );
    return reasons.length > 0 ? [{ item, reasons, current, before }] : [];
  });
  const readEntries = items.flatMap((item): CodeEntry[] =>
    item.comparisons.flatMap((change): CodeEntry[] => {
      const writes = comparisonWrites(
        item.comparisons.map(readOf),
        readOf(change),
      );
      const review = fileReviewControl(scope, context, item, writes.review);
      if (change.scope === 'untracked') {
        const text = textOf(change.path);
        const entry = text === undefined ? null : newFileEntry(change, text);
        const note = notes.get(item.path);
        return entry
          ? [
              {
                ...entry,
                ...(note ? { note } : {}),
                section: sectionOf(item.path),
                current: writes.discard,
                review,
              },
            ]
          : [];
      }
      if (change.scope === 'unmerged' || !change.supported) return [];
      const content = focusedDiff(patchOf(change), focus?.[item.path]);
      const entry = content ? diffEntry(change, content) : null;
      const note = notes.get(item.path);
      return entry
        ? [
            {
              ...entry,
              section: sectionOf(item.path),
              ...(note ? { note } : {}),
              current: writes.discard,
              review,
              ...(hideWhitespace || change.kind === 'type-changed'
                ? {}
                : { discardScope: change.scope }),
            },
          ]
        : [];
    }),
  );
  const rendered = new Map(readEntries.map((entry) => [entry.id, entry.path]));
  const omittedPaths = new Set(unrenderable.map(({ item }) => item.path));
  const listed = items.flatMap((item) =>
    item.comparisons.flatMap((change): ListedComparison[] => {
      const id = changeId(change);
      const path = rendered.get(id);
      if (path !== undefined) return [{ id, path, state: 'code' }];
      const waiting =
        change.scope === 'untracked'
          ? untracked.pending && textOf(change.path) === undefined
          : change.scope !== 'unmerged' &&
            change.supported &&
            diffs.pending &&
            patchOf(change) === undefined;
      if (waiting)
        return [
          {
            id,
            path: change.scope === 'untracked' ? item.path : changePath(change),
            state: 'pending',
          },
        ];
      return omittedPaths.has(item.path)
        ? [{ id, path: item.path, state: 'omitted' }]
        : [];
    }),
  );
  const waiting = listed.filter((entry) => entry.state === 'pending');
  const firstWaiting = listed.findIndex((entry) => entry.state === 'pending');
  const ahead = new Set(
    listed
      .slice(0, firstWaiting < 0 ? listed.length : firstWaiting)
      .map((entry) => entry.id),
  );
  const entries = readEntries.filter((entry) => ahead.has(entry.id));
  const renderedPaths = new Set(readEntries.map((entry) => entry.path));
  const paneFile =
    interaction.toolbarTarget !== undefined &&
    /^(file|change|branch):/.test(interaction.entry);
  const omittedFile =
    paneFile && entries.length === 0 && items.length === 1
      ? unrenderable[0]?.item
      : undefined;
  const documentHeader =
    header || loading || failed || unrenderable.length > 0
      ? (controls: CodeHeaderControls) => (
          <>
            {header?.(controls)}
            {failed && (
              <ChangesFailure
                column={column}
                retry={() => {
                  diffs.retry();
                  untracked.retry();
                }}
              />
            )}
            {unrenderable.length > 0 && (
              <OmittedChanges
                changes={unrenderable}
                column={column}
                onTarget={(path, target) => {
                  if (!target || controls.awaiting !== path) return;
                  controls.landed(path);
                  target.focus({ preventScroll: true });
                  target.scrollIntoView({ block: 'start' });
                }}
                renderedPaths={renderedPaths}
                scope={scope}
                context={context}
                paneFile={Boolean(omittedFile)}
              />
            )}
          </>
        )
      : undefined;

  if (
    quiet &&
    !folded &&
    entries.length === 0 &&
    (diffs.pending || untracked.pending)
  )
    return <PendingFiles paths={items.map((item) => item.path)} />;
  return (
    <CodeDocument
      comments
      expandable={focus === undefined}
      fullHeight={fullHeight}
      emptyActions={
        omittedFile ? (
          <OmittedActions
            scope={scope}
            context={context}
            item={omittedFile}
            current={unrenderable[0]?.current ?? true}
            active={interaction.active}
          >
            {headerActions}
          </OmittedActions>
        ) : undefined
      }
      scope={scope}
      context={context}
      interaction={interaction}
      entries={entries}
      listed={listed}
      waiting={waiting.map((entry) => entry.path)}
      paths={items.map((item) => item.path)}
      column={column}
      folded={folded}
      {...(gutters === undefined ? {} : { gutters })}
      {...(footer ? { footer } : {})}
      {...(documentHeader ? { header: documentHeader } : {})}
      {...(headerActions ? { headerActions } : {})}
      {...(headerLeading ? { headerLeading } : {})}
      {...(toolbar ? { toolbar } : {})}
    />
  );
}

function sameTexts(
  kept: ReadonlyMap<string, string>,
  next: ReadonlyMap<string, string>,
) {
  return (
    kept.size === next.size &&
    [...next].every(([path, text]) => kept.get(path) === text)
  );
}

const focusedPatches = new WeakMap<object, Map<string, DiffContent>>();

function focusedDiff(
  content: DiffContent | undefined,
  spans: readonly LineSpan[] | undefined,
): DiffContent | undefined {
  if (!content || !spans?.length || content.kind !== 'text') return content;
  const key = spans
    .map((span) => `${span.startLine}-${span.endLine}`)
    .join(',');
  let cached = focusedPatches.get(content);
  const hit = cached?.get(key);
  if (hit) return hit;
  const patch = focusPatch(content.patch, spans);
  const next = patch ? { ...content, patch } : content;
  cached ??= new Map();
  cached.set(key, next);
  focusedPatches.set(content, cached);
  return next;
}

function ChangesFailure({
  column,
  retry,
}: {
  column: boolean;
  retry: () => void;
}) {
  return (
    <section
      role="alert"
      className={cn(
        'mt-3 flex items-center gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-xs text-muted-foreground',
        !column && 'mx-4',
      )}
    >
      <span>The changes in this document could not be read.</span>
      <Button size="xs" variant="outline" onClick={retry}>
        Try again
      </Button>
    </section>
  );
}

function isDeleted(item: ReviewChangeItem) {
  const last = item.comparisons.at(-1);
  return last !== undefined && 'kind' in last && last.kind === 'deleted';
}

function OmittedChanges({
  changes,
  column,
  onTarget,
  renderedPaths,
  scope,
  context,
  paneFile,
}: {
  paneFile: boolean;
  column: boolean;
  onTarget: (path: string, target: HTMLLIElement | null) => void;
  changes: ReadonlyArray<{
    item: ReviewChangeItem;
    reasons: readonly string[];
    current: boolean;
    before: ImageVersion | undefined;
  }>;
  renderedPaths: ReadonlySet<string>;
  scope: ReviewScope;
  context: ConnectionContext;
}) {
  return (
    <section
      className={cn(
        'mt-3 rounded-lg border bg-muted/40 px-4 py-3',
        !column && 'mx-4',
      )}
    >
      <p className="text-xs font-medium">No text diff</p>
      <ul className="mt-2 flex flex-col gap-2 text-xs text-muted-foreground">
        {changes.map(({ item, reasons, current, before }) => (
          <li
            key={item.path}
            aria-label={`${item.path}: ${omittedReasonText(reasons)}`}
            tabIndex={-1}
            ref={(target) => onTarget(item.path, target)}
            className="flex min-w-0 scroll-mt-3 flex-wrap items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TruncatedText className="min-w-0 basis-full" text={item.path} />
            {before && (
              <ImageVersions
                scope={scope}
                connection={context.connection}
                versions={
                  isDeleted(item)
                    ? [before]
                    : [before, { label: 'After', path: item.path }]
                }
              />
            )}
            {!before && isImagePath(item.path) && (
              <>
                <span>Current worktree image</span>
                <ImagePreview
                  scope={scope}
                  path={item.path}
                  connection={context.connection}
                />
              </>
            )}
            <Badge
              variant="outline"
              className="h-auto max-w-full text-left whitespace-normal"
            >
              {omittedReasonText(reasons)}
            </Badge>
            {!paneFile && !renderedPaths.has(item.path) && (
              <ReviewedControl
                scope={scope}
                context={context}
                path={item.path}
                fingerprint={item.fingerprint}
                status={item.reviewStatus}
                current={current}
                compact={Boolean(item.fingerprint)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OmittedActions({
  scope,
  context,
  item,
  current,
  active,
  children,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  item: ReviewChangeItem;
  current: boolean;
  active: boolean;
  children: ReactNode;
}) {
  const review = useToggleReviewed(scope, context, (notice) => notify(notice));
  const target = fileReviewControl(scope, context, item, current);
  const hotkeysEnabled = useHotkeysEnabled();
  const toggle = () => review.toggle(target);
  useHotkey(SHORTCUTS.toggleReviewed, toggle, {
    enabled: hotkeysEnabled && active && current,
    ignoreInputs: true,
  });
  return (
    <>
      <BarAction
        label="Reviewed"
        variant="outline"
        icon={target.reviewed ? CheckIcon : SquareIcon}
        shortcut={SHORTCUTS.toggleReviewed}
        description={review.writeBlock}
        disabled={Boolean(review.writeBlock) || !current || !target.fingerprint}
        pressed={target.reviewed}
        onClick={toggle}
      />
      {children}
    </>
  );
}
