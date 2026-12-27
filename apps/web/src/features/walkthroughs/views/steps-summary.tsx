import {
  walkthroughPhase,
  acknowledgedWalkthrough,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import {
  CopyAgentPrompt,
  useWalkthroughView,
  type DocumentProps,
} from '@/features/workspace/index';
import { Spinner } from '@/components/ui/spinner';
import { useStartWalkthrough } from '../commands/start-walkthrough';
import { useWalkthrough } from '../queries/walkthrough';
import { useWalkthroughWriter } from '../queries/writer';
import { RichText } from '@/shared/views/rich-text';
import { WalkthroughStart } from './walkthrough-start';

export function StepsSummary({
  document,
  files,
}: {
  document: DocumentProps;
  files: number;
}) {
  const { scope, context, base } = document;
  const { read } = useWalkthrough(scope, context);
  const writer = useWalkthroughWriter(document);
  const { show } = useWalkthroughView(scope.worktreeId);
  const write = useStartWalkthrough(
    scope,
    context,
    base,
    undefined,
    writer.next,
  );
  if (!read) return null;
  const phase = walkthroughPhase(acknowledgedWalkthrough(read, write.accepted));
  const open = () => show('steps');
  switch (phase.kind) {
    case 'unwritten':
      return (
        <WalkthroughStart
          document={document}
          writer={writer}
          waiting={write.pending}
          olderVersion={phase.olderVersion === true}
          onWrite={() => {
            write.start();
            open();
          }}
        />
      );
    case 'ready':
      return (
        <section aria-label="Written walkthrough" className="min-w-0">
          <h2 className="max-w-reading text-section font-semibold text-pretty">
            <RichText text={phase.content.title.replace(/\.$/, '')} />
          </h2>
          <p className="mt-1.5 max-w-reading text-prose text-pretty text-foreground-2">
            <RichText text={phase.content.summary} />
          </p>
          <div className="mt-3 flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={open}>
              Read step by step
            </Button>
            <CopyAgentPrompt
              scope={scope}
              context={context}
              files={files}
              quiet
            />
          </div>
        </section>
      );
    default:
      return (
        <section
          role="status"
          aria-label="Walkthrough status"
          className="flex min-h-11 items-center gap-2.5 rounded-lg border px-4 text-ui"
        >
          {phase.kind === 'writing' && <Spinner />}
          <p className="mr-auto">
            {phase.kind === 'writing'
              ? 'Writing the walkthrough'
              : "The walkthrough didn't finish."}
          </p>
          <Button size="sm" variant="ghost" onClick={open}>
            {phase.kind === 'writing' ? 'See the progress' : 'See why'}
          </Button>
        </section>
      );
  }
}
