import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { pendingCode, pendingShape } from '@/shared/lib/pending-shape';
import { TruncatedText } from '@/shared/views/truncated-text';

const NAMES = [104, 148, 92, 126, 170, 84, 138, 112, 156, 98];
const LINES = [
  [0, 38],
  [2, 52],
  [2, 44],
  [4, 61],
  [4, 33],
  [2, 12],
  [0, 0],
  [0, 47],
  [2, 58],
  [4, 40],
  [4, 66],
  [6, 29],
  [2, 20],
  [0, 8],
] as const;

export function PendingShape({
  label,
  code = false,
  className,
  children,
}: {
  label: string;
  code?: boolean;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div
      ref={code ? pendingCode : pendingShape}
      role="status"
      aria-label={label}
      className={cn('pending-shape min-h-0 min-w-0 overflow-hidden', className)}
    >
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
}

export function PendingFileRows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex h-7 items-center gap-1.5 px-2">
      <Skeleton className="size-3.5" />
      <Skeleton style={{ width: NAMES[index % NAMES.length] }} />
    </div>
  ));
}

export function PendingCommitRows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex h-12 flex-col justify-center gap-2 px-2">
      <Skeleton
        className="h-2.5 max-w-full"
        style={{ width: (NAMES[index % NAMES.length] ?? 0) + 80 }}
      />
      <Skeleton className="w-28" />
    </div>
  ));
}

export function PendingPullRows({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex h-12 items-start gap-2 px-2 pt-2">
      <Skeleton className="size-3.5" />
      <span className="flex flex-col gap-2.5 pt-0.5">
        <Skeleton
          className="h-2.5"
          style={{ width: (NAMES[index % NAMES.length] ?? 0) + 140 }}
        />
        <Skeleton
          style={{ width: (NAMES[(index + 3) % NAMES.length] ?? 0) + 60 }}
        />
      </span>
    </div>
  ));
}

export function PendingLine({ width }: { width: number }) {
  return (
    <div className="flex h-7 items-center gap-2">
      <Skeleton className="size-3.5 rounded-full" />
      <Skeleton style={{ width }} />
    </div>
  );
}

export function PendingCodeLines({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => {
    const [indent, width] = LINES[index % LINES.length] ?? [0, 0];
    return (
      <div key={index} className="flex h-5.5 items-center">
        <Skeleton className="mr-6 ml-4 w-4" />
        <Skeleton style={{ marginLeft: `${indent}ch`, width: `${width}%` }} />
      </div>
    );
  });
}

export function PendingCodeCard({
  path,
  lines,
}: {
  path?: string | undefined;
  lines: number;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex h-10 items-center gap-3 border-b bg-muted px-3">
        <Skeleton className="size-3.5" />
        {path ? (
          <TruncatedText
            className="font-mono text-caption font-medium"
            text={path}
          />
        ) : (
          <Skeleton className="w-64" />
        )}
      </div>
      <div className="py-2">
        <PendingCodeLines count={lines} />
      </div>
    </div>
  );
}

export function PendingText({ lines }: { lines: readonly number[] }) {
  return (
    <div className="flex flex-col">
      {lines.map((width, index) => (
        <div key={index} className="flex h-6 items-center">
          <Skeleton className="h-2.5" style={{ width: `${width}%` }} />
        </div>
      ))}
    </div>
  );
}
