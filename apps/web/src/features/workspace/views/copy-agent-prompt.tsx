import { CopyIcon } from 'lucide-react';
import { agentPrompt } from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { copyText } from '@/shared/workspace/copy';

export function CopyAgentPrompt({
  files,
  quiet = false,
}: {
  files: number;
  quiet?: boolean;
}) {
  return (
    <Button
      size="sm"
      variant={quiet ? 'ghost' : 'outline'}
      title="Paste it to the agent that built this branch"
      onClick={() => copyText(agentPrompt(files), 'prompt')}
    >
      <CopyIcon data-icon="inline-start" />
      Copy prompt
    </Button>
  );
}
