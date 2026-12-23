import {
  previewLinkHref,
  previewScrollTop,
} from '@porcelain/client/files/rules';
import { useState } from 'react';
import { PREVIEW_SWAP_MAX_MS } from '@/config/limits';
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
          const page = frame.contentWindow?.frames[0];
          if (!page || event.source !== page) return;
          const href = previewLinkHref(event.data);
          if (href !== undefined) onLink(href);
          const scrollTop = previewScrollTop(event.data);
          if (scrollTop !== undefined && !covered) onScroll(scrollTop);
        };
        window.addEventListener('message', listen);
        const slowPage = setTimeout(onReady, PREVIEW_SWAP_MAX_MS);
        return () => {
          clearTimeout(slowPage);
          window.removeEventListener('message', listen);
        };
      }}
      onLoad={() => requestAnimationFrame(() => requestAnimationFrame(onReady))}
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
