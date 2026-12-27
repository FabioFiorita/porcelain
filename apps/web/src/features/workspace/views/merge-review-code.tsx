import { FileDiffIcon } from 'lucide-react';
import { processFile } from '@pierre/diffs';
import { File, FileDiff } from '@pierre/diffs/react';
import { basename } from '@porcelain/client/changes/rules';
import { usePreferences, useTheme } from '@/features/preferences/index';
import {
  PIERRE_HIGHLIGHTER,
  PIERRE_SURFACE_CSS,
  PIERRE_THEME,
  PIERRE_TOKEN_WRAP_CSS,
} from '@/shared/lib/pierre';
import { TruncatedText } from '@/shared/views/truncated-text';
import { BarAction } from '@/shared/workspace/bar-action';
import type { ClaimPlace } from '@porcelain/client/walkthroughs/rules';
import type { OpenDocument } from '../rules/documents';
import { pathNow } from '../rules/merge-review';
import type { ComparedBranch } from './branch-document';

export function ClaimCode({
  place,
  files,
  onOpen,
}: {
  place: ClaimPlace;
  files: ComparedBranch['files'];
  onOpen: OpenDocument;
}) {
  const { path, patch, text, label } = place;
  const { dark } = useTheme();
  const { preferences } = usePreferences();
  const file = patch === undefined ? undefined : processFile(patch);
  return (
    <figure className="min-w-0 overflow-hidden rounded-lg border">
      <figcaption className="flex min-h-9 min-w-0 items-center gap-2 bg-muted/50 not-only:border-b pr-1.5 pl-3 text-caption">
        <TruncatedText
          className="min-w-0 shrink font-mono font-medium"
          text={basename(path)}
        />
        <TruncatedText
          className="min-w-0 flex-1 text-muted-foreground"
          text={label ?? path.split('/').slice(0, -1).join('/')}
        />
        <BarAction
          label={`Open ${basename(path)}`}
          iconOnly
          icon={FileDiffIcon}
          onClick={() =>
            onOpen({ kind: 'branch-file', path: pathNow(place, files) })
          }
        />
      </figcaption>
      {text !== undefined && (
        <File
          file={{ name: basename(path), contents: text }}
          options={{
            preferredHighlighter: PIERRE_HIGHLIGHTER,
            theme: PIERRE_THEME,
            themeType: dark ? 'dark' : 'light',
            overflow: preferences.lineOverflow,
            disableFileHeader: true,
            disableLineNumbers: true,
            unsafeCSS: `${PIERRE_SURFACE_CSS}${PIERRE_TOKEN_WRAP_CSS}`,
          }}
        />
      )}
      {file && (
        <FileDiff
          fileDiff={file}
          options={{
            preferredHighlighter: PIERRE_HIGHLIGHTER,
            theme: PIERRE_THEME,
            themeType: dark ? 'dark' : 'light',
            overflow: preferences.lineOverflow,
            disableFileHeader: true,
            diffIndicators: 'classic',
            hunkSeparators: 'simple',
            unsafeCSS: `${PIERRE_SURFACE_CSS}${PIERRE_TOKEN_WRAP_CSS}`,
            diffStyle: 'unified',
          }}
        />
      )}
    </figure>
  );
}
