import {
  walkthroughProgress,
  walkthroughFreshnessText,
  walkthroughFailureCopy,
  type WalkthroughStatusInput,
} from '@porcelain/client/walkthroughs/rules';
import { absoluteTime } from '@porcelain/client/history/rules';
import type { ReactNode } from 'react';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { TruncatedText } from '@/shared/views/truncated-text';
import type { WriterAction } from './walkthrough-writer-notice';

export function WalkthroughFailureLine({
  copy,
}: {
  copy: ReturnType<typeof walkthroughFailureCopy>;
}) {
  return (
    <p role="alert" className="min-w-0 flex-1 basis-64 font-medium text-pretty">
      {copy.title}
      {copy.message && ` ${copy.message}`}
    </p>
  );
}

function WrittenLine({ run }: Pick<WalkthroughStatusInput, 'run'>) {
  const at = run.state.status === 'ready' ? run.state.writtenAt : run.createdAt;
  return (
    <p className="-mt-2 text-caption text-muted-foreground">
      {run.state.status === 'ready' ? 'Last written' : 'Started'}{' '}
      <time dateTime={at}>{absoluteTime(at)}</time>
    </p>
  );
}

function savedText(
  freshness: NonNullable<WalkthroughStatusInput['freshness']>,
  active: boolean,
  unopened: boolean,
) {
  if (active) return 'Showing the saved walkthrough while the update runs.';
  if (unopened)
    return 'Showing the saved walkthrough until you open the new one.';
  return walkthroughFreshnessText(freshness);
}

export function WalkthroughStatus({
  run,
  activity,
  requesting = false,
  first = false,
  freshness,
  failure,
  onUpdate,
  writeBlock,
  controls,
  unopened = false,
}: WalkthroughStatusInput & {
  unopened?: boolean;
  writeBlock?: string | undefined;
  controls?: ((action: WriterAction) => ReactNode) | undefined;
}) {
  const progress = walkthroughProgress(run, requesting, first, activity);
  const shown = freshness && savedText(freshness, progress.active, unopened);
  return (
    <section
      aria-label="Walkthrough status"
      className="flex flex-col gap-3 rounded-lg border p-4 text-ui"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {failure && !progress.active ? (
          <WalkthroughFailureLine
            copy={walkthroughFailureCopy(failure.failure, failure.writer)}
          />
        ) : (
          <p role="status" className="font-medium">
            {progress.label}
          </p>
        )}
        {!progress.active &&
          !unopened &&
          onUpdate &&
          controls?.({
            label: failure ? 'Try again' : 'Update walkthrough',
            disabled: Boolean(writeBlock),
            description: writeBlock,
            onClick: onUpdate,
          })}
      </div>
      {progress.activity ? (
        <TruncatedText
          text={progress.activity}
          className="-mt-2 text-caption text-muted-foreground"
          render={<p />}
        />
      ) : (
        <WrittenLine run={run} />
      )}
      <div
        role="progressbar"
        aria-label="Walkthrough stages"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.completed}
        aria-valuetext={progress.label}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            'h-full',
            run.state.status === 'failed' ? 'bg-destructive' : 'bg-primary',
          )}
          style={{ width: `${(progress.completed / progress.total) * 100}%` }}
        />
      </div>
      <ol
        aria-label="Update stages"
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground"
      >
        {progress.steps.map((step, index) => {
          const current = !requesting && index === progress.completed;
          const done = index < progress.completed;
          return (
            <li
              key={step}
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex items-center gap-1',
                current && 'text-foreground',
                current && run.state.status === 'failed' && 'text-destructive',
              )}
            >
              {done ? (
                <CheckIcon
                  aria-label="Done"
                  className="size-3 shrink-0 text-add-fg"
                />
              ) : (
                <span className="tabular-nums">{index + 1}.</span>
              )}
              {step}
            </li>
          );
        })}
      </ol>
      {requesting && <p>Sending the request and capturing the current work.</p>}
      {shown && <p className="text-foreground-2">{shown}</p>}
      {progress.entries.length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            Writing log
          </summary>
          <ol className="mt-2 flex flex-col gap-2 text-caption text-foreground-2">
            {progress.entries.map((entry, index) => (
              <li key={`${entry.at}:${index}`}>
                <time dateTime={entry.at} className="mr-2 font-mono">
                  {absoluteTime(entry.at)}
                </time>
                {entry.message}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
