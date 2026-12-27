import { useAtomValue } from '@effect/atom-react';
import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import type { PreviewAssetSource } from '@porcelain/client/files';
import { inlineHtmlAssets } from '../adapters/html-assets';

const NO_ASSETS = new Map<string, PreviewAssetSource | null>();

const isolatedHtml = Atom.family((html: string) =>
  Atom.make(
    inlineHtmlAssets(html, 'document.html', () => Effect.succeed(NO_ASSETS)),
  ).pipe(Atom.setIdleTTL(0)),
);

export function useIsolatedHtml(html: string) {
  return useAtomValue(isolatedHtml(html));
}
