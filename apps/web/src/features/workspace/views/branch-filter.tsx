import { SearchIcon, XIcon } from 'lucide-react';
import { counted } from '@porcelain/client/changes/rules';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function BranchFilter({
  value,
  onChange,
  matches,
}: {
  value: string;
  onChange: (value: string) => void;
  matches: number;
}) {
  return (
    <InputGroup className="mt-3 mb-1.5">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Filter changed files"
        placeholder="Filter by name or folder"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value !== '') {
            event.stopPropagation();
            onChange('');
          }
        }}
      />
      {value !== '' && (
        <InputGroupAddon align="inline-end">
          <span role="status" className="text-2xs tabular-nums">
            {counted(matches, 'file')}
          </span>
          <Tooltip>
            <TooltipTrigger
              render={
                <InputGroupButton
                  size="icon-xs"
                  aria-label="Clear filter"
                  onClick={() => onChange('')}
                >
                  <XIcon />
                </InputGroupButton>
              }
            />
            <TooltipContent role="tooltip">Clear filter</TooltipContent>
          </Tooltip>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
