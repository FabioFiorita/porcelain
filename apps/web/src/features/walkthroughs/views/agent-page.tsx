import { useAtom, useAtomSet, useAtomValue } from '@effect/atom-react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { minuteClock } from '@porcelain/client/history';
import { relativeTime } from '@porcelain/client/history/rules';
import { IsolatedHtml } from '@/features/files/index';
import { useTheme } from '@/features/preferences/index';
import {
  CopyAgentPrompt,
  mergeSectionFocus,
  pageTarget,
  type DocumentProps,
} from '@/features/workspace/index';
import { cn } from '@/shared/lib/utils';
import { PendingButton } from '@/shared/views/pending-button';
import { PendingShape, PendingText } from '@/shared/views/pending-shapes';
import { agentPage } from '../adapters/agent-page';
import { useAgentPage, useRemovePage } from '../queries/overview';
import { agentPageHeight } from '../store';

type Page = { readonly id: string; readonly addedAt: string };

export function AgentPage({
  document,
  page,
  outdated,
  files,
}: {
  document: DocumentProps;
  page: Page;
  outdated: boolean;
  files: number;
}) {
  const { scope, context } = document;
  const now = useAtomValue(minuteClock);
  const { waiting, remove } = useRemovePage(scope, context);
  return (
    <section aria-label="Your agent's page" className="mt-7 min-w-0">
      <AgentPageFrame document={document} page={page} />
      <footer className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-1 text-caption text-muted-foreground">
        <p className="mr-auto">
          {`Your agent added this page ${relativeTime(page.addedAt, now)}`}
          {outdated && (
            <span className="text-graph-4">, before the latest commits</span>
          )}
        </p>
        <CopyAgentPrompt scope={scope} context={context} files={files} quiet />
        <PendingButton
          pending={waiting}
          size="sm"
          variant="ghost"
          onClick={remove}
        >
          Remove
        </PendingButton>
      </footer>
    </section>
  );
}

function AgentPageFrame({
  document: { scope, context, onOpen },
  page,
}: {
  document: DocumentProps;
  page: Page;
}) {
  const { dark } = useTheme();
  const read = useAgentPage(scope, context, page.id);
  const source = Option.getOrUndefined(AsyncResult.value(read))?.html;
  const shown = source === undefined ? undefined : agentPage(source, dark);
  const [height, setHeight] = useAtom(agentPageHeight(page.id));
  const focusMerge = useAtomSet(mergeSectionFocus);
  if (AsyncResult.isFailure(read) && !shown)
    return (
      <p role="alert" className="py-4 text-ui">
        The page your agent added could not be read.
      </p>
    );
  const pending = shown === undefined || height === undefined;
  return (
    <div className="relative" style={{ height }}>
      {pending && (
        <PendingShape label="Loading the page">
          <PendingText lines={[92, 88, 64, 0, 90, 84, 71, 0, 40]} />
        </PendingShape>
      )}
      {shown && (
        <div
          className={cn(
            'absolute inset-0 transition-opacity duration-slow',
            pending && 'opacity-0',
          )}
        >
          <IsolatedHtml
            html={shown.html}
            title={shown.title || 'From your agent'}
            onHeight={setHeight}
            onOwnLink={(href) => {
              const target = pageTarget(href);
              if (!target) return false;
              if (target.kind === 'pull-request') focusMerge(scope.worktreeId);
              else if (target.lines && target.document.kind === 'file')
                onOpen(target.document, {
                  path: target.document.path,
                  lines: { side: 'additions', ...target.lines },
                });
              else onOpen(target.document);
              return true;
            }}
          />
        </div>
      )}
    </div>
  );
}
