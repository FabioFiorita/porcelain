import { TruncatedText } from '@/shared/views/truncated-text';
import { commitPath, commitPaths } from '@porcelain/client/history/rules';
import { ordinal, useCommit } from '@/features/history/index';
import {
  changeNote,
  diffUnavailableReason,
  isSubmoduleChange,
} from '@porcelain/client/changes/rules';
import { relativeTime } from '@porcelain/client/history/rules';
import { BarAction } from '@/shared/workspace/bar-action';
import {
  CopyIcon,
  GitBranchIcon,
  GitCommitHorizontalIcon,
  HashIcon,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { Option } from 'effect';
import { useAtomValue } from '@effect/atom-react';
import { readHistoryWindow, minuteClock } from '@porcelain/client/history';
import { AsyncResult } from 'effect/reactivity';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DIFF_WINDOW_FILES } from '@/config/limits';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { commitEntry, useCommitDiffs } from '@/features/changes/index';
import { copyText } from '@/shared/workspace/copy';
import {
  commitMessage,
  type CommitFile,
  type CommitFiles,
} from '@porcelain/client/history/rules';
import { refLabel, shortOid, shownRefs } from '@porcelain/client/history/rules';
import type { DocumentInteraction, OpenDocument } from '../rules/documents';
import type { DiffContent, ReviewScope } from '@porcelain/client/changes/rules';
import type { LineCounts } from '../adapters/code-entries';
import { ChangeCounts } from './change-counts';
import { CodeDocument } from './code-document';
import { CODE_GUTTERS } from '../rules/code-gutters';
import { cn } from '@/shared/lib/utils';
import { ImageVersions } from '@/features/files/index';
import { imageVersions } from '../rules/image-versions';
import { ReadMoreFiles } from './read-more-files';
import { type ConnectionContext } from '@/shared/workspace/connection';
import { counted, groupChangedFiles } from '@porcelain/client/changes/rules';
import {
  usePreferences,
  useSupportingFilesApart,
} from '@/features/preferences/index';

const pathKey = (file: CommitFile) => commitPaths(file).join('\0');

export function CommitDocument({
  scope,
  context,
  interaction,
  oid,
  onOpen,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  interaction: DocumentInteraction;
  oid: string;
  onOpen: OpenDocument;
}) {
  const { connection } = context;
  const [parent, setParent] = useState(1);
  const [, startTransition] = useTransition();
  const commit = useCommit(connection, scope, oid, parent);
  const history = Option.getOrUndefined(
    AsyncResult.value(useAtomValue(readHistoryWindow({ connection, scope }))),
  );
  const branch =
    history?.snapshot?.head.kind === 'attached' &&
    history.commits.some((entry) => entry.oid === oid)
      ? refLabel(history.snapshot.head.ref)
      : undefined;
  const [window, setWindow] = useState({
    of: `${oid}:${parent}`,
    shown: DIFF_WINDOW_FILES,
  });
  const shown =
    window.of === `${oid}:${parent}` ? window.shown : DIFF_WINDOW_FILES;
  const readMore = () =>
    setWindow({ of: `${oid}:${parent}`, shown: shown + DIFF_WINDOW_FILES });
  const apart = useSupportingFilesApart(connection);
  const { ordered: files, sectionOf } = groupChangedFiles(
    commit.files,
    apart,
    (file) => ({ path: commitPath(file), deleted: file.status === 'deleted' }),
  );
  const reached = files.slice(0, shown);
  const wanted = reached.map((file) => commitPaths(file));
  const { preferences } = usePreferences();
  const diffs = useCommitDiffs(
    connection,
    scope,
    oid,
    parent,
    wanted,
    preferences.whitespace === 'hide',
  );
  const patchOf = (file: CommitFile) => diffs.patches.get(pathKey(file));
  const entries = reached.flatMap((file) => {
    const entry = commitEntry(oid, file, patchOf(file));
    return entry === null || entry === undefined
      ? []
      : [
          {
            ...entry,
            id: `${entry.id}:${parent}`,
            section: sectionOf(commitPath(file)),
          },
        ];
  });
  const omitted = reached.filter(
    (file) => (commitEntry(oid, file, patchOf(file)) ?? null) === null,
  );
  const more = commit.files.length - reached.length;
  const subject = commit.commit.subject || `Commit ${shortOid(oid)}`;
  const counts = new Map(
    entries.map((entry): [string, LineCounts] => [
      entry.path,
      {
        additions: entry.lineCounts.added,
        deletions: entry.lineCounts.removed,
      },
    ]),
  );
  for (const file of reached) {
    const content = patchOf(file);
    if (
      content?.kind === 'metadata-only' ||
      (content?.kind === 'omitted' && content.reason === 'only-whitespace')
    )
      counts.set(commitPath(file), { additions: 0, deletions: 0 });
  }
  const complete =
    more === 0 &&
    commit.files.every((file) => {
      const content = patchOf(file);
      return counts.has(commitPath(file)) || content?.kind === 'binary';
    });
  const total = complete
    ? [...counts.values()].reduce(
        (sum, count) => ({
          additions: sum.additions + count.additions,
          deletions: sum.deletions + count.deletions,
        }),
        { additions: 0, deletions: 0 },
      )
    : undefined;
  const barActions = (
    <>
      <BarAction
        label="Copy hash"
        icon={HashIcon}
        iconOnly
        onClick={() => copyText(oid, 'commit id')}
      />
      <BarAction
        label="Copy message"
        icon={CopyIcon}
        iconOnly
        onClick={() => copyText(commitMessage(commit.commit), 'commit message')}
      />
      <BarAction
        label="Open in graph"
        icon={GitBranchIcon}
        onClick={() => onOpen({ kind: 'graph' })}
      />
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CodeDocument
        toolbar={(collapseControl) => (
          <header className={cn('w-full pt-6', CODE_GUTTERS)}>
            {interaction.toolbarTarget ? (
              createPortal(barActions, interaction.toolbarTarget)
            ) : (
              <div className="flex flex-wrap gap-1">{barActions}</div>
            )}
            <div className="flex min-h-5.5 min-w-0 flex-wrap items-center gap-x-2 text-ui leading-5.5 font-medium text-muted-foreground">
              <GitCommitHorizontalIcon className="size-3.5 shrink-0" />
              <span>
                Commit{' '}
                <TruncatedText
                  text={oid}
                  disclose="always"
                  className="font-mono text-caption text-foreground"
                >
                  {shortOid(oid)}
                </TruncatedText>
              </span>
              {branch && (
                <span className="flex min-w-0 items-center gap-1">
                  on{' '}
                  <TruncatedText
                    text={branch}
                    className="font-mono text-caption font-normal"
                  />
                </span>
              )}
            </div>
            <TruncatedText
              text={subject}
              render={<h1 />}
              className="mt-2 max-w-reading text-subpage-title font-semibold text-balance"
            />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden">
              {commit.commit.parentOids.length > 1 && (
                <Tabs
                  value={String(parent)}
                  onValueChange={(value) =>
                    startTransition(() => setParent(Number(value)))
                  }
                >
                  <TabsList>
                    {commit.commit.parentOids.map((parentOid, index) => (
                      <TabsTrigger key={parentOid} value={String(index + 1)}>
                        {ordinal(index + 1)} parent{' '}
                        <span className="font-mono">{shortOid(parentOid)}</span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              )}
              {collapseControl}
            </div>
          </header>
        )}
        column
        expandable
        scope={scope}
        context={context}
        interaction={interaction}
        entries={entries}
        header={() => (
          <>
            <CommitHeader
              scope={scope}
              context={context}
              commit={commit}
              files={files}
              branch={branch}
              counts={counts}
              total={total}
              omitted={omitted}
              patchOf={patchOf}
              reading={diffs.pending}
              failed={diffs.failed}
              onRetry={diffs.retry}
            />
          </>
        )}
      />
      <ReadMoreFiles
        more={more}
        total={commit.files.length}
        pending={diffs.pending}
        onReadMore={readMore}
      />
    </div>
  );
}

function CommitHeader({
  scope,
  context,
  commit,
  files,
  omitted,
  patchOf,
  reading,
  failed,
  onRetry,
  branch,
  counts,
  total,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  branch: string | undefined;
  counts: ReadonlyMap<string, LineCounts>;
  total: LineCounts | undefined;
  commit: CommitFiles;
  files: readonly CommitFile[];
  omitted: readonly CommitFile[];
  patchOf: (file: CommitFile) => DiffContent | undefined;
  reading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const now = useAtomValue(minuteClock);
  return (
    <section className="mt-2 mb-4 w-full min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-caption leading-5 text-muted-foreground">
        <TruncatedText
          text={commit.commit.author.name}
          className="font-medium text-foreground"
        />
        <span>{relativeTime(commit.commit.author.timestamp, now)}</span>
        {commit.comparison.kind === 'parent' ? (
          <span>
            parent{' '}
            <span className="font-mono text-foreground">
              {shortOid(commit.comparison.baseOid)}
            </span>
            {commit.commit.parentOids.length > 1 &&
              ` (${ordinal(commit.comparison.parentNumber)} parent of a merge)`}
          </span>
        ) : (
          <span>root commit</span>
        )}
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
        {shownRefs(commit.commit.refs)
          .filter((ref) => ref.kind !== 'local-branch' || ref.name !== branch)
          .map((ref) => (
            <TruncatedText
              key={`${ref.kind}:${ref.name}`}
              text={ref.name}
              className="font-mono"
            />
          ))}
      </div>
      {commit.commit.body !== null && commit.commit.body !== undefined && (
        <p className="mt-3 max-w-reading whitespace-pre-wrap text-ui leading-relaxed wrap-anywhere text-muted-foreground">
          {commit.commit.body}
        </p>
      )}
      {(commit.commit.subjectTruncated || commit.commit.bodyTruncated) && (
        <p className="mt-1 text-caption text-muted-foreground">
          Commit message truncated
        </p>
      )}
      <section aria-label="Files changed" className="mt-6">
        <p className="border-b pb-2 text-caption font-medium tabular-nums">
          <span>{counted(commit.files.length, 'file')} changed</span>{' '}
          {total && (
            <span className="ml-3">
              <ChangeCounts counts={total} />
            </span>
          )}
          {!total && !reading && commit.files.length > 0 && (
            <span className="ml-2 font-normal text-muted-foreground">
              {failed ? 'Line counts unavailable' : 'Line counts incomplete'}
            </span>
          )}
        </p>
        {commit.files.length > 1 && (
          <ul
            className="max-h-64 divide-y overflow-y-auto border-b"
            aria-label="Changed files"
          >
            {files.map((file) => {
              const fileCounts = counts.get(commitPath(file));
              return (
                <li
                  key={pathKey(file)}
                  className="flex h-8 min-w-0 items-center gap-2.5 rounded-sm pr-1.5 pl-1 text-caption leading-4"
                >
                  <span
                    aria-label={file.status}
                    className="w-4 shrink-0 text-center font-mono text-xs font-semibold text-brand"
                  >
                    {file.status.slice(0, 1).toUpperCase()}
                  </span>
                  <TruncatedText
                    text={commitPaths(file).join(' → ')}
                    cut="start"
                    className="flex-1 font-mono font-medium"
                  />
                  {fileCounts && <ChangeCounts counts={fileCounts} />}
                  {patchOf(file)?.kind === 'binary' && (
                    <span className="text-xs text-muted-foreground">
                      Binary
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {omitted.length > 0 && (
        <OmittedCommitChanges
          scope={scope}
          context={context}
          changes={omitted}
          patchOf={patchOf}
          failed={failed}
          onRetry={onRetry}
        />
      )}
    </section>
  );
}

function OmittedCommitChanges({
  scope,
  context,
  changes,
  patchOf,
  failed,
  onRetry,
}: {
  scope: ReviewScope;
  context: ConnectionContext;
  changes: readonly CommitFile[];
  patchOf: (file: CommitFile) => DiffContent | undefined;
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <>
      {failed && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          Some patches could not be read.
          <Button size="xs" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </p>
      )}
      <ul
        className="mt-3 space-y-1.5"
        aria-label="Changes without code preview"
      >
        {changes.map((change) => {
          const path = commitPath(change);
          const content = patchOf(change);
          const submodule = isSubmoduleChange(change);
          const reason =
            content === undefined && !failed
              ? undefined
              : (diffUnavailableReason(change, content, failed) ??
                'No code change');
          return (
            <li
              key={`${change.oldPath}->${change.newPath}:${change.status}`}
              className="rounded-lg border bg-muted/25 px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <TruncatedText
                  className="font-mono font-medium"
                  cut="start"
                  text={path}
                />
                <span className="min-w-0 wrap-anywhere text-muted-foreground">
                  {changeNote(change.status, change.oldPath)}{' '}
                  {reason && <span className="pl-2">{reason}</span>}
                </span>
              </div>
              <ImageVersions
                scope={scope}
                connection={context.connection}
                versions={imageVersions(change, content)}
              />
              {submodule && content?.kind === 'text' && (
                <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono text-2xs text-muted-foreground">
                  {content.patch
                    .split('\n')
                    .filter((line) => /^[+-]Subproject commit /.test(line))
                    .map((line) => line.slice(1))
                    .join('\n')}
                </pre>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
