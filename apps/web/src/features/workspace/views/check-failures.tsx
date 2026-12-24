import { useId, useState, type ReactNode } from 'react';
import { ArrowUpRightIcon, ChevronRightIcon, CopyIcon } from 'lucide-react';
import {
  failurePlace,
  failuresHeading,
  failuresText,
  type CheckFailure,
  type CheckFailures as Failures,
} from '@porcelain/client/projects/rules';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import { copyText } from '@/shared/workspace/copy';

export function CheckFailures({
  failures,
  label,
  detailsUrl,
  log,
}: {
  failures: Failures;
  label: string;
  detailsUrl: string | undefined;
  log: ReactNode;
}) {
  const [logOpen, setLogOpen] = useState(false);
  const logId = useId();
  return (
    <>
      <div className="flex h-7 min-w-0 items-center gap-2 border-b px-2.5 text-xs text-muted-foreground">
        <TruncatedText className="min-w-0" text={failuresHeading(failures)} />
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => copyText(failuresText(failures), 'failures')}
        >
          <CopyIcon aria-hidden="true" />
          Copy
        </Button>
        {detailsUrl && (
          <Button
            variant="ghost"
            size="sm"
            render={<a href={detailsUrl} target="_blank" rel="noreferrer" />}
          >
            Full log
            <ArrowUpRightIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <ul aria-label={label} className="min-w-0 divide-y">
        {failures.found.map((failure, index) => (
          <FailureRow
            key={index}
            failure={failure}
            startsOpen={failures.found.length === 1}
          />
        ))}
      </ul>
      <button
        type="button"
        aria-expanded={logOpen}
        aria-controls={logId}
        onClick={() => setLogOpen((open) => !open)}
        className="flex h-7 w-full items-center gap-1.5 border-t px-2.5 text-left text-xs text-muted-foreground outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Chevron open={logOpen} />
        {logOpen ? 'Hide the log' : 'Show the log'}
      </button>
      {logOpen && (
        <div id={logId} className="border-t">
          {log}
        </div>
      )}
    </>
  );
}

function FailureRow({
  failure,
  startsOpen,
}: {
  failure: CheckFailure;
  startsOpen: boolean;
}) {
  const [open, setOpen] = useState(startsOpen);
  const detailId = useId();
  const place = failurePlace(failure);
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full min-w-0 items-start gap-1.5 px-2.5 py-1.5 text-left text-ui leading-4.5 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Chevron open={open} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <TruncatedText text={failure.title} className="min-w-0" />
          {place && (
            <TruncatedText
              text={place}
              cut="start"
              className="min-w-0 font-mono text-xs text-muted-foreground"
            />
          )}
          {!open && failure.summary && (
            <TruncatedText
              text={failure.summary}
              className="min-w-0 text-xs text-del-fg"
            />
          )}
        </span>
      </button>
      {open && (
        <div id={detailId} className="px-2.5 pb-2 pl-7.5">
          <pre
            tabIndex={0}
            aria-label={`Error of ${failure.title}`}
            className="max-h-96 min-w-0 overflow-auto font-mono text-xs leading-4.5 wrap-anywhere whitespace-pre-wrap outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {failure.lines.join('\n')}
          </pre>
          {failure.omitted > 0 && (
            <p className="pt-1 text-xs text-muted-foreground">
              {failure.omitted} more lines in the full log.
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Chevron({ open, className }: { open: boolean; className?: string }) {
  return (
    <ChevronRightIcon
      aria-hidden="true"
      className={cn(
        'size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
        open && 'rotate-90',
        className,
      )}
    />
  );
}
