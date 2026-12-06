import { SearchIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';

export function SearchField({
  label,
  value,
  onValueChange,
  onKeyDown,
  ...input
}: Omit<
  ComponentProps<typeof InputGroupInput>,
  'type' | 'value' | 'onChange' | 'aria-label' | 'placeholder'
> & {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <InputGroup className="min-w-0 flex-1">
      <InputGroupInput
        {...input}
        type="search"
        aria-label={label}
        placeholder="Search"
        spellCheck={false}
        autoComplete="off"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value.length > 0) {
            event.stopPropagation();
            onValueChange('');
          }
          onKeyDown?.(event);
        }}
      />
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
    </InputGroup>
  );
}
