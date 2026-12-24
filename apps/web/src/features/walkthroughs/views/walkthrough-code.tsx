import { useState } from 'react';
import type { ReviewCode as ReviewCodeFiles } from '@porcelain/client/walkthroughs/rules';
import {
  BranchDocument,
  FoldButton,
  Loading,
  PendingFiles,
  PlainChangesDocument,
  type ComparedBranch,
  type DocumentHeading,
  type DocumentProps,
} from '@/features/workspace/index';
import { DIFF_WINDOW_FILES } from '@/config/limits';
import { useSupportingFilesApart } from '@/features/preferences/index';
import { groupChangedFiles } from '@porcelain/client/changes/rules';
import { isImagePath } from '@porcelain/client/files/rules';
import { Skeleton } from '@/components/ui/skeleton';

type CodeScope = 'branch' | 'uncommitted';

const SCOPE_TITLES = { branch: 'Branch', uncommitted: 'Uncommitted' } as const;

export function ReviewCode({
  document,
  entry,
  code,
  label,
  branch,
  eager,
  reading = false,
}: {
  document: DocumentProps;
  entry: string;
  code: ReviewCodeFiles;
  label: string;
  branch: ComparedBranch | undefined;
  eager: boolean;
  reading?: boolean;
}) {
  const [shown, setShown] = useState(DIFF_WINDOW_FILES);
  const [near, setNear] = useState(eager);
  const [folded, setFolded] = useState<readonly CodeScope[]>([]);
  if (eager && !near) setNear(true);
  const committed = branch ? code.branch : [];
  const first: CodeScope = committed.length > 0 ? 'branch' : 'uncommitted';
  const apart = useSupportingFilesApart(document.context.connection);
  const inPageOrder = (paths: readonly string[]) =>
    groupChangedFiles(paths, apart, (path) => ({
      path,
      deleted: false,
    })).ordered.filter((path) => !isImagePath(path));
  const pending = (
    <PendingScope
      title={reading ? undefined : SCOPE_TITLES[first]}
      paths={inPageOrder(first === 'branch' ? committed : code.worktree)}
    />
  );
  if (reading) return pending;
  if (committed.length === 0 && code.worktree.length === 0) return null;
  if (!near)
    return (
      <div
        role="group"
        aria-label={`Code: ${label}`}
        ref={whenNear(() => setNear(true))}
        className="flex flex-col gap-6"
      >
        <FileNames title={SCOPE_TITLES.branch} paths={committed} />
        <FileNames
          title={SCOPE_TITLES.uncommitted}
          paths={code.worktree.slice(0, shown)}
        />
      </div>
    );
  const interaction = (scope: CodeScope) => ({
    ...document.interaction,
    active: false,
    quiet: true,
    toolbarTarget: null,
    fileTarget: undefined,
    entry: `${entry}:${scope}`,
  });
  const heading = (scope: CodeScope): DocumentHeading => {
    const expanded = !folded.includes(scope);
    return {
      title: SCOPE_TITLES[scope],
      titleLabel: `${label}: ${scope}`,
      embedded: true,
      folded: !expanded,
      leading: (
        <FoldButton
          name={`${SCOPE_TITLES[scope].toLowerCase()} changes`}
          expanded={expanded}
          onClick={() =>
            setFolded(
              expanded
                ? [...folded, scope]
                : folded.filter((entry) => entry !== scope),
            )
          }
        />
      ),
    };
  };
  return (
    <div
      role="group"
      aria-label={`Code: ${label}`}
      className="flex flex-col gap-6"
    >
      <Loading id={document.scope.worktreeId} pending={pending}>
        {committed.length > 0 && (
          <section aria-label={`${label}: branch`} className="flex flex-col">
            <BranchDocument
              {...document}
              compared={branch}
              only={committed}
              fullHeight
              interaction={interaction('branch')}
              heading={heading('branch')}
            />
          </section>
        )}
        {code.worktree.length > 0 && (
          <section
            aria-label={`${label}: uncommitted`}
            className="flex flex-col"
          >
            <PlainChangesDocument
              {...document}
              only={code.worktree}
              limit={shown}
              onReadMore={() => setShown(shown + DIFF_WINDOW_FILES)}
              fullHeight
              interaction={interaction('uncommitted')}
              heading={heading('uncommitted')}
            />
          </section>
        )}
      </Loading>
    </div>
  );
}

function whenNear(onNear: () => void) {
  return (element: HTMLElement | null) => {
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onNear();
      },
      {
        root: element.closest<HTMLElement>('[data-review-scroll]'),
        rootMargin: '600px 0px',
      },
    );
    observer.observe(element);
    return () => observer.disconnect();
  };
}

function PendingScope({
  title,
  paths,
}: {
  title: string | undefined;
  paths: readonly string[];
}) {
  return (
    <section className="flex flex-col">
      <div aria-hidden="true" className="flex min-h-8 items-center gap-3">
        <span className="flex size-6 items-center justify-center">
          <Skeleton className="size-3" />
        </span>
        {title ? (
          <p className="text-section font-semibold">{title}</p>
        ) : (
          <Skeleton className="h-2.5 w-28" />
        )}
      </div>
      <PendingFiles paths={paths} />
    </section>
  );
}

function FileNames({
  title,
  paths,
}: {
  title: string;
  paths: readonly string[];
}) {
  if (paths.length === 0) return null;
  return (
    <section className="flex flex-col">
      <h3 className="flex min-h-8 items-center text-section font-semibold">
        {title}
      </h3>
      <ul>
        {paths.slice(0, DIFF_WINDOW_FILES).map((path) => (
          <li
            key={path}
            className="min-h-40 py-3 font-mono text-caption text-muted-foreground"
          >
            {path}
          </li>
        ))}
      </ul>
    </section>
  );
}
