import { CopyIcon } from 'lucide-react';
import { useAgentCommand } from '../queries/merge-review';
import { agentPrompt } from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { copyText } from '@/shared/workspace/copy';
import type { BranchDocumentProps } from './branch-document';

export function CopyAgentPrompt({
  scope,
  context,
  files,
  quiet = false,
}: Pick<BranchDocumentProps, 'scope' | 'context'> & {
  files: number;
  quiet?: boolean;
}) {
  const { command, pending } = useAgentCommand(scope, context);
  return (
    <Button
      size="sm"
      variant={quiet ? 'ghost' : 'outline'}
      disabled={pending}
      title="Paste it to the agent that built this branch"
      onClick={() => copyText(agentPrompt(files, command), 'prompt')}
    >
      <CopyIcon data-icon="inline-start" />
      Copy prompt
    </Button>
  );
}
