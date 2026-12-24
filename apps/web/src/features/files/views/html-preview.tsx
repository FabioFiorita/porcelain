import { StateSpinner } from '@/shared/views/state-notice';
import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { ArrowLeftIcon, RotateCwIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  fileErrorMessage,
  type FilesScope,
} from '@porcelain/client/files/rules';
import type { HtmlPreview as PreviewDocument } from '@porcelain/client/files';
import { repositoryReference } from '@porcelain/client/links/rules';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useHtmlPreview } from '@/features/files/queries/preview-assets';
import { useTextContents } from '../queries/text';
import { browserHtmlPreview } from '../adapters/html-preview';
import { useReaderPlaces } from '../store';
import { HtmlFrame } from './html-frame';
import { desktopShell } from '@/shared/shell';
import { TruncatedText } from '@/shared/views/truncated-text';
import { type Connection } from '@/shared/workspace/connection';

const HTML_PAGE = /\.html?$/i;

export function HtmlPreview({
  scope,
  path,
  html,
  connection,
  onOpenPath,
}: {
  scope: FilesScope;
  path: string;
  html: string;
  connection: Connection;
  onOpenPath: (path: string) => void;
}) {
  const [trail, setTrail] = useState<readonly string[]>([]);
  const [runScripts, setRunScripts] = useState(!desktopShell);
  const scripts = desktopShell
    ? undefined
    : { run: runScripts, toggle: () => setRunScripts(!runScripts) };
  const current = trail.at(-1) ?? path;
  const page = useTextContents(
    connection,
    scope,
    current === path ? [] : [current],
  );
  const text = current === path ? html : page.contents.get(current);
  const back =
    trail.length > 0 ? () => setTrail(trail.slice(0, -1)) : undefined;
  if (text === undefined)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <PreviewBar
          path={current}
          onBack={back}
          onReload={page.retry}
          scripts={scripts}
        />
        {page.pending ? (
          <StateSpinner label="Preparing the preview" />
        ) : (
          <p role="alert" className="p-4 text-ui">
            Could not read {current}. Try again.
          </p>
        )}
      </div>
    );
  return (
    <PreviewPage
      key={current}
      scope={scope}
      path={current}
      html={text}
      connection={connection}
      onBack={back}
      onReload={page.retry}
      scripts={scripts}
      onLink={(href, links) => {
        if (!links.includes(href)) return;
        const reference = repositoryReference(current, href);
        if (reference.kind === 'external' && navigator.userActivation.isActive)
          window.open(reference.url, '_blank', 'noopener,noreferrer');
        if (reference.kind !== 'repository') return;
        if (HTML_PAGE.test(reference.path))
          setTrail([...trail, reference.path]);
        else onOpenPath(reference.path);
      }}
    />
  );
}

type Scripts = { run: boolean; toggle: () => void } | undefined;

function PreviewBar({
  path,
  onBack,
  onReload,
  scripts,
}: {
  path: string;
  onBack: (() => void) | undefined;
  onReload: () => void;
  scripts: Scripts;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-1 border-b bg-muted/40 px-1.5">
      {onBack && (
        <IconAction label="Back" onClick={onBack}>
          <ArrowLeftIcon />
        </IconAction>
      )}
      <TruncatedText
        text={path}
        cut="start"
        className="min-w-0 flex-1 px-1.5 font-mono text-2xs text-muted-foreground"
      />
      {scripts && (
        <label className="flex items-center gap-1.5 px-1.5 text-2xs text-muted-foreground">
          Scripts
          <Switch
            size="sm"
            aria-label="Run the page's scripts"
            checked={scripts.run}
            onCheckedChange={scripts.toggle}
          />
        </label>
      )}
      <IconAction label="Reload" onClick={onReload}>
        <RotateCwIcon />
      </IconAction>
    </div>
  );
}

function PreviewPage({
  scope,
  path,
  html,
  connection,
  onBack,
  onReload,
  scripts,
  onLink,
}: {
  scope: FilesScope;
  path: string;
  html: string;
  connection: Connection;
  onBack: (() => void) | undefined;
  onReload: () => void;
  scripts: Scripts;
  onLink: (href: string, links: readonly string[]) => void;
}) {
  const { preview, refresh } = useHtmlPreview(
    connection,
    scope,
    path,
    html,
    browserHtmlPreview,
  );
  const [loads, setLoads] = useState(0);
  const latest = Option.getOrUndefined(AsyncResult.value(preview));
  const [kept, setKept] = useState(latest);
  if (latest !== undefined && latest !== kept) setKept(latest);
  const document = latest ?? kept;
  const bar = (
    <PreviewBar
      path={path}
      scripts={scripts}
      onBack={onBack}
      onReload={() => {
        onReload();
        refresh();
        setLoads(loads + 1);
      }}
    />
  );
  if (AsyncResult.isInitial(preview) && document === undefined)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {bar}
        <StateSpinner label="Preparing the preview" />
      </div>
    );
  if (AsyncResult.isFailure(preview) || document === undefined)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {bar}
        <p role="alert" className="p-4">
          {fileErrorMessage(
            AsyncResult.isFailure(preview)
              ? Cause.squash(preview.cause)
              : undefined,
          )}
        </p>
      </div>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {bar}
      {!scripts && /<script\b/i.test(html) && (
        <p
          role="status"
          className="border-b px-3 py-1.5 text-2xs text-muted-foreground"
        >
          Scripts are off in the Mac app. Open this page in a browser to run
          them.
        </p>
      )}
      {document.missing.length > 0 && (
        <p
          role="status"
          className="flex border-b px-3 py-1.5 text-2xs text-muted-foreground"
        >
          <TruncatedText
            text={`Not loaded: ${document.missing.join(', ')}`}
            className="min-w-0 flex-1"
          />
        </p>
      )}
      <PreviewFrames
        key={`${loads}:${scripts?.run === true}`}
        document={document}
        runScripts={scripts?.run === true}
        title={`${path} HTML preview`}
        place={`${scope.worktreeId}:${path}`}
        onLink={onLink}
      />
    </div>
  );
}

function PreviewFrames({
  document,
  runScripts,
  title,
  place,
  onLink,
}: {
  document: PreviewDocument;
  runScripts: boolean;
  title: string;
  place: string;
  onLink: (href: string, links: readonly string[]) => void;
}) {
  const places = useReaderPlaces();
  const [shown, setShown] = useState(document);
  const frames = shown === document ? [document] : [document, shown];
  return (
    <div className="relative min-h-0 flex-1">
      {frames.map((frame) => (
        <HtmlFrame
          key={frame.nonce}
          html={frame.html}
          mediaSources={frame.mediaSources ?? []}
          scripts={
            runScripts ? { run: true } : { run: false, nonce: frame.nonce }
          }
          title={title}
          covered={frame !== shown}
          initialScrollTop={() => places.place(place).scrollTop}
          onReady={() => setShown(frame)}
          onLink={(href) => onLink(href, frame.links)}
          onScroll={(scrollTop) => places.rememberScroll(place, scrollTop)}
        />
      ))}
    </div>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent role="tooltip">{label}</TooltipContent>
    </Tooltip>
  );
}
