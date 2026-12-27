import type { ComponentProps, ReactNode } from 'react';
import {
  counted,
  type PiledFile,
  type PileId,
  type ReviewPile,
} from '@porcelain/client/changes/rules';
import { refLabel } from '@porcelain/client/history/rules';
import { ScrollArea } from '@/components/ui/scroll-area';
import { StateFailure, StateNotice } from '@/shared/views/state-notice';
import { cn } from '@/shared/lib/utils';
import { type SortedBranch, useSortedBranch } from '../queries/piles';
import { CODE_GUTTERS } from '../rules/code-gutters';
import { pileTitle } from '../rules/documents';
import { BranchDocument, type ComparedBranch } from './branch-document';
import { BranchState } from './branch-state';
import { CodePending, PilesPending } from './document-pending';
import { DocumentToolbar } from './document-toolbar';
import { FolderMap } from './folder-map';
import { PileList } from './pile-list';
import { RemovedTestList } from './removed-test-list';
import { MarkAllReviewed } from './reviewed-control';

type DocumentProps = Pick<
  ComponentProps<typeof BranchDocument>,
  'scope' | 'context' | 'interaction' | 'base' | 'onOpen'
>;

export function PilesDocument(props: DocumentProps) {
  return (
    <SortedState
      {...props}
      pending={<PilesPending label="Sorting the branch" />}
    >
      {(sorted, branch) => (
        <>
          <DocumentToolbar
            inline
            title={`${branch.head.branch ? refLabel(branch.head.branch) : 'This commit'} since ${refLabel(branch.base?.ref ?? '')}`}
            subtitle={`${counted(sorted.files.length, 'file')}, ${counted(branch.commits, 'commit')}`}
          />
          <PileScroll>
            <PileList
              scope={props.scope}
              context={props.context}
              sorted={sorted}
              onOpen={props.onOpen}
            />
          </PileScroll>
        </>
      )}
    </SortedState>
  );
}

export function PileDocument({
  pile: id,
  folder,
  ...props
}: DocumentProps & { pile: PileId; folder: string | undefined }) {
  const title = pileTitle({
    pile: id,
    ...(folder === undefined ? {} : { folder }),
  });
  return (
    <SortedState
      {...props}
      pending={<CodePending label="Sorting the branch" />}
    >
      {(sorted, branch) => {
        const pile = sorted.piles.find((entry) => entry.id === id);
        const files =
          folder === undefined
            ? pile?.files
            : pile?.areas.find((area) => area.folder === folder)?.files;
        if (!pile || !files)
          return <StateNotice message={`No files in ${title} now.`} />;
        const markAll = (
          <MarkAllReviewed
            scope={props.scope}
            context={props.context}
            entries={files}
            range={sorted.range}
          />
        );
        if (id !== 'moves' && id !== 'removed-tests')
          return (
            <BranchDocument
              {...props}
              compared={branch}
              pile={folder === undefined ? id : `${id}:${folder}`}
              only={files.map((file) => file.path)}
              heading={{
                title,
                titleLabel: title,
                after: markAll,
                about: <PileAbout pile={pile} files={files} />,
              }}
            />
          );
        return (
          <>
            <DocumentToolbar
              inline
              title={title}
              subtitle={counted(files.length, 'file')}
            >
              {markAll}
            </DocumentToolbar>
            <PileScroll>
              {id === 'moves' ? (
                <FolderMap files={sorted.files} onOpen={props.onOpen} />
              ) : (
                <RemovedTestList
                  files={sorted.files}
                  gone={files}
                  onOpen={props.onOpen}
                />
              )}
            </PileScroll>
          </>
        );
      }}
    </SortedState>
  );
}

function PileAbout({
  pile,
  files,
}: {
  pile: ReviewPile;
  files: readonly PiledFile[];
}) {
  const moved = files.flatMap(({ path, edit }) =>
    edit?.origin ? [{ path, origin: edit.origin }] : [],
  );
  return (
    <div className="max-w-reading text-ui text-muted-foreground">
      <p>{pile.about}</p>
      {moved.length > 0 && (
        <ul aria-label="Moved with large edits" className="mt-2 space-y-1">
          {moved.map(({ path, origin }) => (
            <li key={path} className="wrap-anywhere">
              <code className="text-caption text-foreground">{path}</code> has{' '}
              {origin.lines} of its {origin.of} new lines from{' '}
              <code className="text-caption text-foreground">
                {origin.path}
              </code>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PileScroll({ children }: { children: ReactNode }) {
  return (
    <ScrollArea className="h-0 min-h-0 flex-1">
      <div className={cn('mx-auto w-full max-w-280 pt-5 pb-12', CODE_GUTTERS)}>
        {children}
      </div>
    </ScrollArea>
  );
}

function SortedState({
  scope,
  context,
  base,
  pending,
  children,
}: DocumentProps & {
  pending: ReactNode;
  children: (sorted: SortedBranch, branch: ComparedBranch) => ReactNode;
}) {
  return (
    <BranchState scope={scope} context={context} base={base} pending={pending}>
      {(branch) => (
        <SortedBranchState
          scope={scope}
          context={context}
          base={base}
          branch={branch}
          pending={pending}
        >
          {children}
        </SortedBranchState>
      )}
    </BranchState>
  );
}

function SortedBranchState({
  scope,
  context,
  base,
  branch,
  pending,
  children,
}: Pick<DocumentProps, 'scope' | 'context' | 'base'> & {
  branch: ComparedBranch;
  pending: ReactNode;
  children: (sorted: SortedBranch, branch: ComparedBranch) => ReactNode;
}) {
  const { sorted, failed, refresh } = useSortedBranch(
    scope,
    context,
    base,
    branch,
  );
  if (failed)
    return (
      <StateFailure
        description="Porcelain could not sort the files of this branch. Open All branch changes to read them as one list."
        onRetry={refresh}
      />
    );
  return sorted ? children(sorted, branch) : pending;
}
