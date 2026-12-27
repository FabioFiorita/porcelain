import { Fold, FoldIcon } from '@/shared/views/fold';
import { TruncatedText } from '@/shared/views/truncated-text';
import { cn } from '@/shared/lib/utils';
import { BranchState } from './branch-state';
import { CodePending, FilePending } from './document-pending';
import { HistoryIcon } from 'lucide-react';
import { BarAction } from '@/shared/workspace/bar-action';
import { diffUnavailableReason } from '@porcelain/client/changes/rules';
import { commitPaths, refLabel } from '@porcelain/client/history/rules';
import { AsyncResult } from 'effect/reactivity';
import { useAtom } from '@effect/atom-react';
import { Option } from 'effect';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DIFF_WINDOW_FILES } from '@/config/limits';
import { type BranchFile, branchRange } from '@porcelain/client/changes/rules';
import {
  commitEntry,
  type useBranchChanges,
  useBranchDiffs,
  useReviewOverview,
} from '@/features/changes/index';
import {
  type CodeEntry,
  type CodeGroup,
  entryLineCounts,
} from '../adapters/code-entries';
import { ChangeCounts } from './change-counts';
import { useReviewedMarks } from '../queries/reviewed';
import type { DocumentInteraction, OpenDocument } from '../rules/documents';
import {
  counted,
  basename,
  changeNote,
  type BranchChangeItem,
  type DiffContent,
  mergeBranchChanges,
  branchChangedFile,
  groupChangedFiles,
  supportingSection,
  type SupportingSectionName,
  type ReviewScope,
} from '@porcelain/client/changes/rules';
import {
  branchReviewRange,
  type ReviewRange,
} from '@porcelain/client/changes/rules';
import { ImageVersions } from '@/features/files/index';
import { imageVersions } from '../rules/image-versions';
import { CodeDocument } from './code-document';
import { DocumentToolbar } from './document-toolbar';
import {
  usePreferences,
  useSupportingFilesApart,
} from '@/features/preferences/index';
import { ReadMoreFiles } from './read-more-files';
import { PendingFiles } from './pending-files';
import { MarkAllReviewed, ReviewedControl } from './reviewed-control';
import { StateNotice } from '@/shared/views/state-notice';
import { diffFilesShown } from '../store';
import { type ConnectionContext } from '@/shared/workspace/connection';

export type BranchDocumentProps = {
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  base: string | undefined;
  onOpen: OpenDocument;
};

export type DocumentHeading = {
  title: ReactNode;
  titleLabel: string;
  after?: ReactNode;
  embedded?: boolean;
  folded?: boolean;
  leading?: ReactNode;
  about?: ReactNode;
  below?: ReactNode;
};

export type ComparedBranch = AsyncResult.AsyncResult.Success<
  ReturnType<typeof useBranchChanges>['result']
>;

export function BranchDocument({
  compared,
  ...props
}: BranchDocumentProps & {
  only?: readonly string[] | undefined;
  codeOnly?: boolean | undefined;
  heading?: DocumentHeading | undefined;
  fullHeight?: boolean | undefined;
  compared?: ComparedBranch | undefined;
  pile?: string | undefined;
  groups?: ReadonlyMap<string, CodeGroup> | undefined;
}) {
  if (compared)
    return (
      <BranchMarkedCode
        {...props}
        branch={compared}
        path={undefined}
        fullHeight={props.fullHeight ?? false}
      />
    );
  return <BranchCode {...props} path={undefined} />;
}

export function BranchFileDocument({
  path,
  ...props
}: BranchDocumentProps & { path: string }) {
  return <BranchCode {...props} path={path} />;
}

function BranchCode({
  scope,
  context,
  interaction,
  base,
  path,
  only,
  codeOnly = false,
  heading,
  fullHeight = false,
  onOpen,
}: BranchDocumentProps & {
  path: string | undefined;
  only?: readonly string[] | undefined;
  codeOnly?: boolean | undefined;
  heading?: DocumentHeading | undefined;
  fullHeight?: boolean | undefined;
}) {
  return (
    <BranchState
      scope={scope}
      context={context}
      base={base}
      pending={
        path ? (
          <FilePending path={path} label="Comparing the branch" />
        ) : (
          <CodePending label="Comparing the branch" />
        )
      }
    >
      {(branch) => (
        <BranchMarkedCode
          scope={scope}
          context={context}
          interaction={interaction}
          onOpen={onOpen}
          branch={branch}
          path={path}
          only={only}
          codeOnly={codeOnly}
          heading={heading}
          fullHeight={fullHeight}
        />
      )}
    </BranchState>
  );
}

function BranchMarkedCode({
  scope,
  context,
  interaction,
  branch,
  path,
  only,
  codeOnly = false,
  heading,
  fullHeight = false,
  pile,
  groups,
  onOpen,
}: {
  pile?: string | undefined;
  groups?: ReadonlyMap<string, CodeGroup> | undefined;
  only?: readonly string[] | undefined;
  codeOnly?: boolean | undefined;
  heading?: DocumentHeading | undefined;
  fullHeight?: boolean | undefined;
  onOpen: OpenDocument;
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  branch: AsyncResult.AsyncResult.Success<
    ReturnType<typeof useBranchChanges>['result']
  >;
  path: string | undefined;
}) {
  const range = branchReviewRange(branch);
  const marks = useReviewedMarks(scope, context, range);
  const apart = useSupportingFilesApart(context.connection);
  if (branch.base === null || branch.base === undefined) return null;
  const selected = () => {
    if (only)
      return branch.files
        .filter(
          (file) =>
            only.includes(file.path) ||
            (file.oldPath !== undefined && only.includes(file.oldPath)),
        )
        .map((file) => file.path);
    return path === null || path === undefined ? undefined : [path];
  };
  const { ordered, sectionOf } = groupChangedFiles(
    mergeBranchChanges(
      codeOnly
        ? branch.files.filter(
            (file) => supportingSection(branchChangedFile(file)) === undefined,
          )
        : branch.files,
      marks,
      selected(),
    ),
    apart && pile === undefined,
    branchChangedFile,
  );
  const place = new Map(only?.map((name, index) => [name, index]));
  const items =
    pile === undefined
      ? ordered
      : [...ordered].sort(
          (left, right) =>
            (place.get(left.path) ?? 0) - (place.get(right.path) ?? 0),
        );
  if (path !== null && path !== undefined && items.length === 0)
    return (
      <StateNotice
        message={`${path} has no committed change since ${refLabel(branch.base.ref)}.`}
      />
    );
  return (
    <BranchDiffs
      scope={scope}
      context={context}
      interaction={interaction}
      onOpen={onOpen}
      range={range}
      items={items}
      sectionOf={sectionOf}
      codeOnly={codeOnly}
      pile={pile}
      groups={groups}
      single={path !== null && path !== undefined}
      heading={heading}
      fullHeight={fullHeight}
      branch={{
        base: branch.base.ref,
        head: branch.head,
        mergeBaseOid: branch.mergeBaseOid ?? '',
        commits: branch.commits,
        diffRange: branchRange(branch),
      }}
    />
  );
}

function BranchDiffs({
  scope,
  context,
  interaction,
  range,
  items,
  sectionOf,
  codeOnly,
  pile,
  groups,
  single,
  heading,
  fullHeight = false,
  branch,
  onOpen,
}: {
  heading?: DocumentHeading | undefined;
  fullHeight?: boolean | undefined;
  onOpen: OpenDocument;
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  range: ReviewRange;
  items: readonly BranchChangeItem[];
  sectionOf: (path: string) => SupportingSectionName | undefined;
  codeOnly: boolean;
  pile: string | undefined;
  groups: ReadonlyMap<string, CodeGroup> | undefined;
  single: boolean;
  branch: {
    base: string;
    head: { oid: string; branch: string | undefined };
    mergeBaseOid: string;
    commits: number;
    diffRange: ReturnType<typeof branchRange>;
  };
}) {
  const { connection } = context;
  const overview = Option.getOrUndefined(
    AsyncResult.value(useReviewOverview(scope, connection)),
  );
  const comparisonKey = JSON.stringify([branch.base, branch.head.branch]);
  const [shown, setShown] = useAtom(
    diffFilesShown(
      JSON.stringify([
        connection.environmentId,
        scope.projectId,
        scope.worktreeId,
        comparisonKey,
        ...(codeOnly ? ['code'] : []),
        ...(pile === undefined ? [] : [pile]),
      ]),
    ),
  );
  const reached = items.slice(0, shown);
  const { preferences } = usePreferences();
  const hideWhitespace = preferences.whitespace === 'hide';
  const diffs = useBranchDiffs(
    scope,
    connection,
    branch.diffRange,
    reached.map(commitPaths),
    hideWhitespace,
  );
  const patchVersion = JSON.stringify([
    branch.diffRange,
    reached.map((file) => file.fingerprint),
    hideWhitespace,
  ]);
  const [previous, setPrevious] = useState<{
    version: string;
    comparison: string;
    count: number;
    patches: typeof diffs.patches;
  }>({
    version: '',
    comparison: comparisonKey,
    count: reached.length,
    patches: new Map(),
  });
  if (!diffs.pending && !diffs.failed && previous.version !== patchVersion)
    setPrevious({
      version: patchVersion,
      comparison: comparisonKey,
      count: reached.length,
      patches: new Map(
        reached.flatMap((file) => {
          const patch = diffs.patches.get(commitPaths(file).join('\0'));
          return patch ? [[file.fingerprint, patch]] : [];
        }),
      ),
    });
  const patchOf = (file: BranchFile) =>
    diffs.patches.get(commitPaths(file).join('\0')) ??
    (previous.comparison === comparisonKey
      ? previous.patches.get(file.fingerprint)
      : undefined);
  const control = (item: BranchChangeItem, compact: boolean) => (
    <ReviewedControl
      key={`review:${item.path}`}
      scope={scope}
      context={context}
      path={item.path}
      fingerprint={item.fingerprint}
      status={item.reviewStatus}
      range={range}
      compact={compact}
    />
  );
  const entries = reached.flatMap((item): CodeEntry[] => {
    const entry = commitEntry(branch.head.oid, item, patchOf(item));
    if (entry === null || entry === undefined) return [];
    return [
      {
        ...entry,
        id: `branch:${item.path}`,
        section: sectionOf(item.path),
        group: groups?.get(item.path),

        review: {
          path: item.path,
          fingerprint: item.fingerprint,
          reviewed: item.reviewStatus === 'reviewed',
          stale: item.reviewStatus === 'stale',
          control: control(item, true),
        },
      },
    ];
  });
  const rendered = new Set(entries.map((entry) => entry.path));
  const omitted = reached.filter(
    (item) =>
      !rendered.has(item.path) &&
      (!diffs.pending || patchOf(item) !== undefined),
  );
  const visibleCount =
    diffs.pending && previous.comparison === comparisonKey
      ? previous.count
      : reached.length;
  const more = items.length - visibleCount;
  const uncommitted = overview?.changes.length ?? 0;
  const [first] = items;
  const singleHeader = heading !== undefined;
  const folded = heading?.folded === true;
  if (
    interaction.quiet === true &&
    !folded &&
    entries.length === 0 &&
    diffs.pending
  )
    return (
      <>
        {heading && <HeadingToolbar heading={heading} count={items.length} />}
        <PendingFiles paths={reached.map((file) => file.path)} />
      </>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CodeDocument
        comments
        expandable
        fullHeight={fullHeight}
        disableFileHeader={single}
        column={!single}
        folded={folded}
        gutters={!single && heading?.embedded !== true}
        scope={scope}
        context={context}
        interaction={interaction}
        range={range}
        headerActions={
          single && first ? (
            <BarAction
              label="Timeline"
              iconOnly
              icon={HistoryIcon}
              onClick={() => onOpen({ kind: 'timeline', path: first.path })}
            />
          ) : undefined
        }
        entries={entries}
        reading={diffs.pending}
        waiting={
          diffs.pending
            ? reached.flatMap((file) => (patchOf(file) ? [] : [file.path]))
            : undefined
        }
        toolbar={(collapseControl) => {
          if (single && first && singleHeader) return null;
          if (single && first)
            return (
              <DocumentToolbar
                target={interaction.toolbarTarget}
                barActions={null}
                title={basename(first.path)}
                subtitle={`${[first.oldPath, first.path].filter((name, index, names) => name !== undefined && names.indexOf(name) === index).join(' → ')} on the branch`}
                aside={
                  entries[0] && (
                    <>
                      <ChangeCounts counts={entryLineCounts(entries[0])} />
                      {first.reviewStatus === 'stale' && (
                        <span className="shrink-0 rounded-md bg-graph-4/15 px-1.5 py-0.5 text-2xs text-graph-4">
                          Changed since reviewed
                        </span>
                      )}
                    </>
                  )
                }
              >
                {interaction.toolbarTarget === undefined &&
                  control(first, false)}
              </DocumentToolbar>
            );
          if (heading)
            return (
              <HeadingToolbar
                heading={heading}
                count={items.length}
                collapse={collapseControl}
              />
            );
          return (
            <DocumentToolbar
              inline
              title={`${branch.head.branch ? refLabel(branch.head.branch) : 'This commit'} since ${refLabel(branch.base)}`}
              subtitle={`${counted(items.length, codeOnly ? 'code file' : 'file')}, ${counted(branch.commits, 'commit')}`}
            >
              {collapseControl}
              <MarkAllReviewed
                scope={scope}
                context={context}
                entries={items}
                range={range}
              />
            </DocumentToolbar>
          );
        }}
        header={() => (
          <BranchHeader
            scope={scope}
            context={context}
            single={single}
            singleHeader={singleHeader}
            about={heading?.about}
            uncommitted={uncommitted}
            omitted={omitted}
            foldMoved={pile !== undefined}
            patchOf={patchOf}
            failed={diffs.failed}
            onRetry={diffs.retry}
            control={(item) => control(item, true)}
          />
        )}
      />
      {!folded && (
        <ReadMoreFiles
          more={more}
          total={items.length}
          pending={diffs.pending}
          onReadMore={() => setShown(shown + DIFF_WINDOW_FILES)}
        />
      )}
    </div>
  );
}

function HeadingToolbar({
  heading: { title, titleLabel, embedded, leading, after, below },
  count,
  collapse,
}: {
  heading: DocumentHeading;
  count: number;
  collapse?: ReactNode;
}) {
  return (
    <DocumentToolbar
      inline
      title={title}
      titleLabel={titleLabel}
      embedded={embedded}
      leading={leading}
      subtitle={counted(count, 'file')}
      below={
        below && (
          <>
            {below}
            <span className="flex items-center gap-2">{collapse}</span>
          </>
        )
      }
    >
      {!below && collapse}
      {after}
    </DocumentToolbar>
  );
}

function BranchHeader({
  scope,
  context,
  single,
  singleHeader,
  about,
  uncommitted,
  omitted: withoutCode,
  foldMoved,
  patchOf,
  failed,
  onRetry,
  control,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  single: boolean;
  singleHeader: boolean;
  about: ReactNode;
  uncommitted: number;
  omitted: readonly BranchChangeItem[];
  foldMoved: boolean;
  patchOf: (file: BranchFile) => DiffContent | undefined;
  failed: boolean;
  onRetry: () => void;
  control: (item: BranchChangeItem) => ReactNode;
}) {
  const note = uncommitted > 0 && !singleHeader;
  const onlyMoved = (item: BranchChangeItem) =>
    foldMoved &&
    item.status === 'renamed' &&
    item.oldMode === item.newMode &&
    patchOf(item)?.kind === 'metadata-only';
  const moved = withoutCode.filter(onlyMoved);
  const omitted = withoutCode.filter((item) => !onlyMoved(item));
  if (!about && !note && !failed && withoutCode.length === 0) return null;
  return (
    <section
      className={cn('mt-3 flex flex-col gap-3', single ? 'mx-4 mb-3' : 'pb-3')}
    >
      {about}
      {note && (
        <p className="text-2xs text-muted-foreground">
          Uncommitted changes are not part of the branch review. Review them
          under Uncommitted.
        </p>
      )}
      {failed && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          Some patches could not be read.
          <Button size="xs" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </p>
      )}
      {moved.length > 0 && <MovedFiles items={moved} control={control} />}
      {omitted.length > 0 && (
        <ul className="space-y-1.5" aria-label="Changes without code preview">
          {omitted.map((item) => (
            <li
              key={item.path}
              className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border bg-muted/25 px-3 py-2 text-xs"
            >
              {control(item)}
              {!single && (
                <TruncatedText
                  className="font-mono font-medium"
                  cut="start"
                  text={item.path}
                />
              )}
              <span className="min-w-0 wrap-anywhere text-muted-foreground">
                {changeNote(item.status, item.oldPath)}{' '}
                {(patchOf(item) !== undefined || failed) && (
                  <span className="pl-2">
                    {diffUnavailableReason(item, patchOf(item), failed) ??
                      'No code change'}
                  </span>
                )}
              </span>
              <ImageVersions
                scope={scope}
                connection={context.connection}
                versions={imageVersions(item, patchOf(item))}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MovedFiles({
  items,
  control,
}: {
  items: readonly BranchChangeItem[];
  control: (item: BranchChangeItem) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-label="Files that only moved"
      className="overflow-hidden rounded-lg border"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 w-full items-center gap-2.5 bg-muted/50 px-3 text-left text-ui transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <FoldIcon open={open} className="size-3.5 text-muted-foreground" />
        {counted(items.length, 'file')} only moved, with no line changed
      </button>
      <Fold open={open}>
        <ul className="border-t py-1">
          {items.map((item) => (
            <li
              key={item.path}
              className="flex min-h-8 min-w-0 items-center gap-2.5 px-3 text-caption"
            >
              {control(item)}
              <TruncatedText
                className="min-w-0 flex-1 font-mono"
                cut="start"
                text={item.path}
              />
              <TruncatedText
                className="hidden min-w-0 flex-1 text-muted-foreground @2xl/pane:block"
                cut="start"
                text={`from ${item.oldPath}`}
              />
            </li>
          ))}
        </ul>
      </Fold>
    </section>
  );
}
