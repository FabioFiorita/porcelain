import { useWorkspaceWriteBlock } from '@/shared/workspace/connection';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { OLDER_VERSION_TEXT } from '@porcelain/client/walkthroughs/rules';
import { reviewScopeSummary } from '@porcelain/client/changes/rules';
import { refLabel } from '@porcelain/client/history/rules';
import {
  useBranchBases,
  useBranchChanges,
  useChanges,
} from '@/features/changes/index';
import type { DocumentProps } from '@/features/workspace/index';
import type { useWalkthroughWriter } from '../queries/writer';
import { WalkthroughWriterRow } from './walkthrough-writer-notice';

export function WalkthroughStart({
  document,
  writer,
  waiting,
  olderVersion,
  onWrite,
}: {
  document: DocumentProps;
  writer: ReturnType<typeof useWalkthroughWriter>;
  waiting: boolean;
  olderVersion: boolean;
  onWrite: () => void;
}) {
  const { connection } = document.context;
  const { failed, noWriters, status } = writer;
  const writeBlock = useWorkspaceWriteBlock(document.context) ?? status?.block;
  const branches = useBranchBases(
    document.scope,
    connection,
    document.base === undefined,
  );
  const availableBases = Option.getOrUndefined(
    AsyncResult.value(branches.result),
  );
  const base = document.base ?? availableBases?.defaultRef;
  const branch = Option.getOrUndefined(
    AsyncResult.value(
      useBranchChanges(document.scope, connection, document.base).result,
    ),
  );
  const uncommitted = useChanges(document.scope, connection).changes.length;
  const summary = reviewScopeSummary({
    base: base ? refLabel(base) : 'the default branch',
    commits: branch?.commits ?? 0,
    files: branch?.files.length ?? 0,
    uncommitted,
  });
  const checking = status === undefined && !failed && !noWriters;
  return (
    <section
      aria-labelledby="walkthrough-start"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border bg-muted/50 px-4 py-2.5"
    >
      <header className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
        <h1
          id="walkthrough-start"
          className="text-card-title font-semibold whitespace-nowrap"
        >
          Changes to review
        </h1>
        {summary && (
          <p className="text-caption text-muted-foreground tabular-nums">
            {summary}
          </p>
        )}
      </header>
      <WalkthroughWriterRow
        document={document}
        writer={writer}
        action={{
          label: 'Write walkthrough',
          variant: 'default',
          disabled: Boolean(writeBlock) || checking || waiting,
          description: writeBlock,
          onClick: onWrite,
        }}
      />
      {olderVersion && (
        <p className="basis-full text-ui text-muted-foreground">
          {OLDER_VERSION_TEXT}
        </p>
      )}
    </section>
  );
}
