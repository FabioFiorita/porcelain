import { cn } from '@/shared/lib/utils';

const tones = {
  code: 'bg-brand',
  quiet: 'bg-muted-foreground/35',
  copy: 'bg-graph-4',
} as const;

export function Squares({
  filled,
  tone,
  size = 'small',
}: {
  filled: number;
  tone: keyof typeof tones;
  size?: 'small' | 'large';
}) {
  return (
    <span aria-hidden className="flex flex-wrap gap-0.5">
      {Array.from({ length: filled }, (_, index) => (
        <span
          key={index}
          className={cn(
            'rounded-xs',
            size === 'small' ? 'size-1.5' : 'size-3',
            tones[tone],
          )}
        />
      ))}
    </span>
  );
}
