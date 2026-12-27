import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { repositoryReference } from '@porcelain/client/links/rules';
import { StateSpinner } from '@/shared/views/state-notice';
import { useIsolatedHtml } from '../queries/isolated-html';
import { HtmlFrame } from './html-frame';

export function IsolatedHtml({
  html,
  title,
  onOwnLink,
  onHeight,
}: {
  html: string;
  title: string;
  onOwnLink?: ((href: string) => boolean) | undefined;
  onHeight?: ((height: number) => void) | undefined;
}) {
  const result = useIsolatedHtml(html);
  const document = Option.getOrUndefined(AsyncResult.value(result));
  if (AsyncResult.isFailure(result))
    return (
      <p role="alert" className="p-4 text-ui">
        This page could not be displayed.
      </p>
    );
  if (!document) return <StateSpinner label="Preparing the page" />;
  return (
    <HtmlFrame
      key={document.nonce}
      html={document.html}
      title={title}
      covered={false}
      initialScrollTop={() => 0}
      onReady={() => undefined}
      onScroll={() => undefined}
      onHeight={onHeight}
      mediaSources={[]}
      onLink={(href) => {
        if (
          !document.links.includes(href) ||
          !navigator.userActivation.isActive
        )
          return;
        if (onOwnLink?.(href)) return;
        const reference = repositoryReference('document.html', href);
        if (reference.kind === 'external')
          window.open(reference.url, '_blank', 'noopener,noreferrer');
      }}
      scripts={{ run: false, nonce: document.nonce }}
    />
  );
}
