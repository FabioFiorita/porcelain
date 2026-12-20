import type { FileDiffMetadata } from '@pierre/diffs';
import type { ReactNode } from 'react';
import { TruncatedText } from '@/shared/views/truncated-text';
import { ChangeCounts } from './change-counts';

export function FileHeading({
  path,
  note,
  diff,
  children,
}: {
  path: string;
  note?: string | undefined;
  diff?: FileDiffMetadata | undefined;
  children?: ReactNode;
}) {
  const parts = path.split('/');
  const name = parts.pop() ?? path;
  const counts = diff?.hunks.reduce(
    (total, hunk) => ({
      additions: total.additions + hunk.additionLines,
      deletions: total.deletions + hunk.deletionLines,
    }),
    { additions: 0, deletions: 0 },
  );
  return (
    <header
      data-file-heading=""
      className="@container/file-heading flex min-h-11 shrink-0 items-center gap-2.5 border-b px-4 text-ui leading-[1.4] whitespace-nowrap text-foreground"
    >
      <TruncatedText
        text={path}
        className="min-w-0 font-mono text-caption leading-4 text-muted-foreground"
        render={<h1 />}
      >
        {parts.length > 0 && (
          <span className="text-muted-foreground">{parts.join(' / ')} / </span>
        )}
        <span className="font-medium text-foreground">{name}</span>
      </TruncatedText>
      {note && (
        <span className="hidden shrink-0 text-xs text-muted-foreground @md/file-heading:inline">
          {note}
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {counts && <ChangeCounts counts={counts} />}
        {children}
      </div>
    </header>
  );
}
