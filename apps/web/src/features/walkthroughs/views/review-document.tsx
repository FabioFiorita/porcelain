import { useState } from 'react';
import { useAtomValue } from '@effect/atom-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ReviewPending,
  useWalkthroughView,
  type DocumentProps,
} from '@/features/workspace/index';
import { useWalkthroughOverview } from '../queries/overview';
import { useWalkthroughInView } from '../queries/walkthrough';
import { pullWaitOver } from '../store';
import { WalkthroughSteps } from './walkthrough-document';
import { WalkthroughOverview } from './walkthrough-overview';

type View = 'overview' | 'steps';

export function ReviewDocument(props: DocumentProps) {
  return <Gathered key={props.scope.worktreeId} {...props} />;
}

function Gathered(props: DocumentProps) {
  const { scope, context } = props;
  useWalkthroughInView(scope, context, props.interaction.hidden === true);
  const { page, pull, pending, pullPending } = useWalkthroughOverview(
    scope,
    context,
  );
  const waitOver = useAtomValue(pullWaitOver(scope.worktreeId));
  const { view: chosen, show } = useWalkthroughView(scope.worktreeId);
  const [first, setFirst] = useState<View>();
  const gathered = page !== undefined || pull !== undefined;
  if (first === undefined && !pending && (gathered || !pullPending || waitOver))
    setFirst(gathered ? 'overview' : 'steps');
  if (first === undefined)
    return (
      <ReviewPending
        label="Loading walkthrough"
        title={props.walkthroughTitle}
      />
    );
  const view = gathered ? (chosen ?? first) : 'steps';
  return (
    <div className="flex h-full min-h-0 flex-col">
      {gathered && (
        <div className="flex h-11 shrink-0 items-center border-b px-4">
          <Tabs
            value={view}
            onValueChange={(value) => {
              if (value === 'overview' || value === 'steps') show(value);
            }}
          >
            <TabsList aria-label="How to read this branch">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="steps">Step by step</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      )}
      <div className="min-h-0 flex-1">
        {view === 'overview' ? (
          <WalkthroughOverview document={props} page={page} pull={pull} />
        ) : (
          <WalkthroughSteps {...props} />
        )}
      </div>
      {page && view === 'steps' && chosen === undefined && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t bg-card px-4 py-2">
          <p role="status" className="text-ui">
            Your agent added a page.
          </p>
          <Button size="sm" variant="outline" onClick={() => show('overview')}>
            Open it
          </Button>
        </div>
      )}
    </div>
  );
}
