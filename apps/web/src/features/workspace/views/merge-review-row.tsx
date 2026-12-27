import type { MouseEvent, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { Fold, FoldIcon } from '@/shared/views/fold';

export function MergeRow({
  open,
  onToggle,
  title,
  aside,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  title: ReactNode;
  aside: ReactNode;
  children: ReactNode;
}) {
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    const row = event.currentTarget.closest('li');
    if (open && row) keepInView(row, event.currentTarget);
    onToggle();
  };
  return (
    <li>
      <div className={cn('bg-card', open && 'sticky top-0 z-10')}>
        <button
          type="button"
          aria-expanded={open}
          onClick={press}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <FoldIcon open={open} className="size-3.5 text-muted-foreground" />
          <span className="min-w-0 flex-1 text-ui font-medium text-pretty">
            {title}
          </span>{' '}
          {aside}
        </button>
      </div>
      <Fold open={open}>
        <div className="pt-1 pb-6 @2xl/pane:pl-8">{children}</div>
      </Fold>
    </li>
  );
}

function keepInView(row: HTMLElement, header: HTMLElement) {
  if (header.getBoundingClientRect().top > row.getBoundingClientRect().top + 1)
    row.scrollIntoView({ block: 'start' });
}
