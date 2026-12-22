import type { CitedAnchor } from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import type { DocumentProps } from '@/features/workspace/index';
import { useCitedFiles } from './cited-files';
import { WalkthroughExcerpt } from './walkthrough-excerpt';

function CitedFile({
  document,
  path,
  note,
}: {
  document: DocumentProps;
  path: string;
  note: string | undefined;
}) {
  const cited = useCitedFiles(document, [path]);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {note && <p className="text-ui text-foreground-2">{note}</p>}
      <div className="flex min-h-8 min-w-0 items-center gap-1 rounded-md border bg-muted/50 pr-1 pl-3">
        <span className="min-w-0 flex-1 font-mono text-caption text-foreground wrap-anywhere">
          {path}
        </span>
        <Button
          size="sm"
          variant="ghost"
          disabled={cited.opening(path) === undefined}
          onClick={() => cited.open(path)}
        >
          Open file
        </Button>
      </div>
    </div>
  );
}

export function CitedCode({
  anchor,
  document,
  runId,
  step,
  note,
}: {
  anchor: CitedAnchor;
  document: DocumentProps;
  runId: string;
  step: number;
  note?: string | undefined;
}) {
  return anchor.kind === 'lines' ? (
    <WalkthroughExcerpt
      document={document}
      runId={runId}
      step={step}
      excerpt={anchor.excerpt}
    />
  ) : (
    <CitedFile document={document} path={anchor.path} note={note} />
  );
}
