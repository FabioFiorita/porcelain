import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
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
            variant="ghost"
            className="text-muted-foreground aria-expanded:bg-transparent"
            aria-label={label}
            aria-expanded={expanded}
            onClick={onClick}
          />
        }
      >
        {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
