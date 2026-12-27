import {
  previewHeight,
  previewLinkHref,
  previewScrollTop,
} from '@porcelain/client/files/rules';
import { useState } from 'react';
import { useTheme } from '@/features/preferences/index';
import { cn } from '@/shared/lib/utils';
import { htmlFrameDocument } from '../adapters/html-assets';

export function HtmlFrame({
  html,
  title,
  covered,
  initialScrollTop,
  onReady,
  onLink,
  onScroll,
  onHeight,
  scripts,
  mediaSources,
}: {
  html: string;
  title: string;
  covered: boolean;
  initialScrollTop: () => number;
  onReady: () => void;
  onLink: (href: string) => void;
  onScroll: (scrollTop: number) => void;
  onHeight?: ((height: number) => void) | undefined;
  mediaSources: readonly string[];
  scripts: Parameters<typeof htmlFrameDocument>[1];
}) {
  const { dark } = useTheme();
  const [srcDoc] = useState(() =>
    htmlFrameDocument(html, scripts, mediaSources, initialScrollTop()),
  );
  return (
    <iframe
      ref={(frame) => {
        if (!frame) return;
        const listen = (event: MessageEvent) => {
          const outer = frame.contentWindow;
          if (!outer?.length || event.source !== outer[0]) return;
          const href = previewLinkHref(event.data);
          if (href !== undefined) onLink(href);
          const scrollTop = previewScrollTop(event.data);
          if (scrollTop !== undefined && !covered) onScroll(scrollTop);
          const height = previewHeight(event.data);
          if (height !== undefined) onHeight?.(height);
        };
        window.addEventListener('message', listen);
        return () => window.removeEventListener('message', listen);
      }}
      onLoad={({ currentTarget: frame }) => {
        if (!covered) return;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (frame.isConnected) onReady();
          }),
        );
      }}
      title={covered ? undefined : title}
      aria-label={covered ? undefined : title}
      aria-hidden={covered || undefined}
      inert={covered}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      style={{ colorScheme: dark ? 'dark' : 'light' }}
      className={cn(
        'absolute inset-0 block size-full border-0 bg-transparent',
        covered && 'opacity-0',
      )}
    />
  );
}
