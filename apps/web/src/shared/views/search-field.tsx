import { SearchIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/shadcn/input-group';

export function SearchField({
  label,
  value,
  onValueChange,
  onKeyDown,
  placeholder = 'Search',
  className,
  ...input
}: Omit<
  ComponentProps<typeof InputGroupInput>,
  'type' | 'value' | 'onChange' | 'aria-label' | 'placeholder' | 'className'
> & {
  label: string;
  placeholder?: string | undefined;
  className?: string | undefined;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <InputGroup className={className ?? 'min-w-0 flex-1'}>
      <InputGroupInput
        {...input}
        type="search"
        aria-label={label}
        placeholder={placeholder}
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
