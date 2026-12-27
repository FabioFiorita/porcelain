import { useState } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import {
  reviewCodeCount,
  walkthroughFileCode,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import {
  ChangeCounts,
  FileReviewed,
  type ComparedBranch,
  type DocumentProps,
} from '@/features/workspace/index';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useBranchFileSizes } from './cited-files';
import { ReviewCode } from './walkthrough-code';
import { RichText } from '@/shared/views/rich-text';
import type { FileReview } from '../queries/review';

export function StepFiles({
  document,
  step,
  groups,
  branch,
  review,
}: {
  review: FileReview;
  document: DocumentProps;
  step: number;
  groups: WalkthroughStop['files'];
  branch: ComparedBranch | undefined;
}) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const size = useBranchFileSizes(
    document.scope,
    document.context.connection,
    document.base,
    document.interaction.hidden === true
      ? []
      : groups.flatMap(({ paths }) => paths),
  );
  if (groups.length === 0) return null;
  return (
    <section aria-label="Other files" className="flex flex-col gap-4">
      <h3 className="text-card-title font-semibold">Other files</h3>
      {groups.map(({ note, paths }, index) => (
        <div key={index} className="flex min-w-0 flex-col gap-2">
          {note && (
            <p className="max-w-reading text-ui text-pretty text-foreground-2">
              <RichText text={note} />
            </p>
          )}
          <ul className="flex min-w-0 flex-col divide-y overflow-hidden rounded-lg border">
            {paths.map((path) => {
              const code = walkthroughFileCode(
                {
                  branch: branch?.files ?? [],
                  worktree: review.changes.changes,
                },
                path,
              );
              const expanded = open.includes(path);
              const counts = size(path);
              return (
                <li key={path} className="min-w-0">
                  <div className="flex min-w-0 items-center pr-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Hide' : 'Show'} the diff of ${path}`}
                      disabled={reviewCodeCount(code) === 0}
                      onClick={() =>
                        setOpen(
                          expanded
                            ? open.filter((entry) => entry !== path)
                            : [...open, path],
                        )
                      }
                      className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-3 py-1 text-left text-caption hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:text-muted-foreground"
                    >
                      <ChevronRightIcon
                        aria-hidden
                        className={cn(
                          'size-3.5 shrink-0 text-muted-foreground',
                          expanded && 'rotate-90',
                        )}
                      />
                      <TruncatedText
                        className="min-w-0 flex-1 font-mono"
                        cut="start"
                        text={path}
                      />
                      {counts && <ChangeCounts counts={counts} />}
                    </button>
                    <FileReviewed
                      {...review}
                      path={path}
                      committed={code.branch}
                      dirty={code.worktree}
                    />
                  </div>
                  {expanded && (
                    <div className="border-t px-3 py-3">
                      <ReviewCode
                        document={document}
                        entry={`review:step-${step}:${path}`}
                        code={code}
                        branch={branch}
                        eager
                        label={path}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
