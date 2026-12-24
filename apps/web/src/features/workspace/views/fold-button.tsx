import { FoldIcon } from '@/shared/views/fold';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function FoldButton({
  name,
  expanded,
  onClick,
}: {
  name: string;
  expanded: boolean;
  onClick: () => void;
}) {
  const label = `${expanded ? 'Collapse' : 'Expand'} ${name}`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={label}
            aria-expanded={expanded}
            onClick={onClick}
          />
        }
      >
        <FoldIcon open={expanded} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
