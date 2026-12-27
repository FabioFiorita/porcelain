import { TruncatedText } from '@/shared/views/truncated-text';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/shared/lib/utils';

export function DocumentToolbar({
  target,
  barActions,
  title,
  titleLabel,
  subtitle,
  aside,
  children,
  className,
  inline = false,
  embedded = false,
  leading,
  below,
}: {
  below?: ReactNode;
  inline?: boolean;
  embedded?: boolean | undefined;
  leading?: ReactNode;
  target?: HTMLElement | null | undefined;
  barActions?: ReactNode;
  subtitle?: string;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
} & (
  | { title: string; titleLabel?: string }
  | { title: ReactNode; titleLabel: string }
)) {
  if (inline)
    return (
      <header
        data-testid="document-toolbar"
        className={cn(
          'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1',
          embedded ? 'min-h-8' : 'min-h-11 border-b px-4 py-1.5 @2xl/pane:px-6',
        )}
      >
        {leading}
        <div className="flex min-w-0 flex-1 basis-64 items-baseline gap-2">
          <TruncatedText
            text={titleLabel ?? (typeof title === 'string' ? title : '')}
            render={embedded ? <h2 /> : <h1 />}
            className={cn(
              'min-w-0 font-semibold',
              embedded ? 'text-section' : 'text-card-title',
            )}
          >
            {title}
          </TruncatedText>
          {subtitle && (
            <span className="shrink-0 text-caption text-muted-foreground">
              {subtitle}
            </span>
          )}
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {children}
        </div>
        {below && (
          <div className="flex min-h-8 basis-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
            {below}
          </div>
        )}
      </header>
    );
  if (target !== undefined)
    return (
      <>
        {target &&
          createPortal(
            barActions === undefined ? children : barActions,
            target,
          )}
        <div className="shrink-0 px-3.5 py-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <TruncatedText
              text={titleLabel ?? (typeof title === 'string' ? title : '')}
              render={<h1 />}
              className="min-w-0 text-ui font-semibold"
            >
              {title}
            </TruncatedText>
            {aside}
          </div>
          {subtitle && (
            <p className="text-2xs text-muted-foreground">{subtitle}</p>
          )}
          {barActions !== undefined && (
            <div className="flex flex-wrap items-center gap-1.5">
              {children}
            </div>
          )}
        </div>
      </>
    );
  return (
    <header
      data-testid="document-toolbar"
      className={cn(
        'flex min-h-11 shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-b px-3.5',
        className,
      )}
    >
      <div className="flex min-w-0 flex-auto flex-col">
        <div className="flex min-w-0 items-baseline gap-2">
          <TruncatedText
            text={titleLabel ?? (typeof title === 'string' ? title : '')}
            render={<h1 />}
            className="min-w-0 text-ui leading-tight font-semibold"
          >
            {title}
          </TruncatedText>
          {aside}
        </div>
        {subtitle !== null && subtitle !== undefined && (
          <TruncatedText
            text={subtitle}
            render={<p />}
            className="text-2xs leading-tight text-muted-foreground"
          />
        )}
      </div>
      <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1.5">
        {children}
      </div>
    </header>
  );
}
