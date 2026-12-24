import { useAtomValue } from '@effect/atom-react';
import { minuteClock } from '@porcelain/client/history';
import { useState } from 'react';
import {
  ArrowUpRightIcon,
  ChevronRightIcon,
  FileCodeIcon,
  FileTextIcon,
} from 'lucide-react';
import {
  artifactDetail,
  artifactUrl,
  limitedHtmlNote,
  olderArtifactNote,
  toggledKey,
  type PullRequestArtifact,
} from '@porcelain/client/projects/rules';
import { relativeTime } from '@porcelain/client/history/rules';
import { Button } from '@/components/ui/button';
import { IsolatedHtml, MarkdownView } from '@/features/files/index';
import { cn } from '@/shared/lib/utils';
import { PendingButton } from '@/shared/views/pending-button';
import { StateFailure, StateSpinner } from '@/shared/views/state-notice';
import { TruncatedText } from '@/shared/views/truncated-text';
import type { Connection } from '@/shared/workspace/connection';
import {
  useArtifactBody,
  usePullRequestArtifacts,
} from '../queries/pull-request-artifacts';
import { sectionHeading } from './pull-request-checks';

export const githubProse =
  'pt-3 text-(length:--text-prose) leading-6 wrap-anywhere text-foreground-2 [&_h1]:text-foreground [&_h2]:text-foreground [&_h3]:text-base [&_h3]:leading-6 [&_h3]:text-foreground [&_code]:text-ui [&_code]:leading-5 [&_p]:leading-6 [&_p]:mt-1 [&_p]:mb-0 [&_ul]:mt-2 [&_ul]:mb-0 [&_ol]:mt-2 [&_ol]:mb-0 [&_li]:my-0 [&_h1]:mb-0 [&_h2]:mb-0 [&_h3]:mb-0 [&_h1]:tracking-pr-subheading [&_h2]:tracking-pr-subheading [&_h3]:tracking-pr-subheading [&_code]:rounded-sm [&_code]:px-1.25 [&_code]:py-px [&_code]:ring-1 [&_code]:ring-border [&_code]:ring-inset';

type Target = { connection: Connection; projectId: string; number: number };
type Pull = { readonly url: string; readonly headSha: string };

export function PullRequestArtifacts({
  pull,
  ...target
}: Target & { pull: Pull }) {
  const { items, failed, reading, refresh } = usePullRequestArtifacts(target);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  if (items.length === 0 && !failed) return null;
  return (
    <section aria-label="Artifacts" className="mt-8 min-w-0">
      <div className={sectionHeading}>
        <h2>Artifacts</h2>
        {items.length > 0 && (
          <span className="font-normal tabular-nums">{items.length}</span>
        )}
      </div>
      {failed && (
        <div className="flex flex-wrap items-center gap-2 pt-3 text-ui text-muted-foreground">
          <span role="alert">The artifacts could not be read.</span>
          <PendingButton
            variant="outline"
            size="sm"
            pending={reading}
            onClick={refresh}
          >
            Try again
          </PendingButton>
        </div>
      )}
      <ul className="min-w-0">
        {items.map((artifact) => (
          <ArtifactRow
            key={artifact.number}
            target={target}
            pull={pull}
            artifact={artifact}
            open={open.has(artifact.number)}
            onToggle={() =>
              setOpen((current) => toggledKey(current, artifact.number))
            }
          />
        ))}
      </ul>
    </section>
  );
}

function ArtifactRow({
  target,
  pull,
  artifact,
  open,
  onToggle,
}: {
  target: Target;
  pull: Pull;
  artifact: PullRequestArtifact;
  open: boolean;
  onToggle: () => void;
}) {
  const now = useAtomValue(minuteClock);
  const older = olderArtifactNote(artifact, pull.headSha);
  const url = artifactUrl(pull.url, artifact.number);
  const Icon = artifact.kind === 'html' ? FileCodeIcon : FileTextIcon;
  const summary = (
    <>
      <Icon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground"
      />
      <TruncatedText text={artifact.name} className="font-medium" />
      <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
        {artifactDetail(
          artifact,
          artifact.updatedAt && relativeTime(artifact.updatedAt, now),
        )}
      </span>
    </>
  );
  const row =
    'flex min-h-9 w-full min-w-0 items-center gap-2 rounded-sm text-left text-ui';
  return (
    <li className="min-w-0 border-b py-1">
      {artifact.kind === 'other' ? (
        <a href={url} target="_blank" rel="noreferrer" className={row}>
          {summary}
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5 shrink-0" />
        </a>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cn(
            row,
            'focus-visible:outline-2 focus-visible:outline-ring',
          )}
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={cn('size-3.5 shrink-0', open && 'rotate-90')}
          />
          {summary}
        </button>
      )}
      {older && <p className="pb-1 pl-5.5 text-xs text-warn">{older}</p>}
      {open && artifact.kind !== 'other' && (
        <ArtifactBody target={target} artifact={artifact} url={url} />
      )}
    </li>
  );
}

function ArtifactBody({
  target,
  artifact,
  url,
}: {
  target: Target;
  artifact: PullRequestArtifact;
  url: string;
}) {
  const { content, retry } = useArtifactBody(target, artifact);
  if (content.kind === 'reading')
    return <StateSpinner label="Reading the artifact" />;
  if (content.kind === 'unavailable')
    return <StateFailure description={content.reason} onRetry={retry} />;
  const html = artifact.kind === 'html';
  const note = html ? limitedHtmlNote(content.body) : undefined;
  return (
    <div className="min-w-0 pb-3 pl-5.5">
      {html ? (
        <div className="relative mt-2 h-128 overflow-hidden rounded-md border">
          <IsolatedHtml
            html={content.body}
            title={`Preview of ${artifact.name}`}
          />
        </div>
      ) : (
        <MarkdownView text={content.body} className={githubProse} />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {note && <span>{note}</span>}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          render={<a href={url} target="_blank" rel="noreferrer" />}
        >
          Open on GitHub
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
