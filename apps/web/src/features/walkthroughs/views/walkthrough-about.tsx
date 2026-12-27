import {
  walkthroughEvidenceNotice,
  walkthroughMeta,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import type { ReactNode } from 'react';
import type { DocumentProps } from '@/features/workspace/index';
import { useWalkthroughPull } from '../queries/pull';
import { RichText } from '@/shared/views/rich-text';
import { WalkthroughStanding } from './walkthrough-standing';

export function WalkthroughAbout({ content }: { content: WalkthroughContent }) {
  return (
    <header className="flex flex-col gap-3">
      <h1 className="max-w-reading text-section font-semibold text-pretty">
        <RichText text={content.title.replace(/\.$/, '')} />
      </h1>
      <p className="max-w-reading text-ui text-pretty text-foreground-2">
        <RichText text={content.summary} />
      </p>
      {content.facts.map(({ title, text }) => (
        <p
          key={title}
          className="max-w-reading text-caption text-pretty text-muted-foreground"
        >
          <span className="font-medium text-foreground">
            <RichText text={title} />
          </span>{' '}
          <RichText text={text} />
        </p>
      ))}
    </header>
  );
}

export function WalkthroughSource({
  document,
  run,
  content,
  model,
  controls,
}: {
  document: DocumentProps;
  run: WalkthroughRun;
  content: WalkthroughContent;
  model: string;
  controls: ReactNode;
}) {
  const pull = useWalkthroughPull(document, run);
  const evidence = walkthroughEvidenceNotice(run);
  return (
    <footer className="flex flex-col items-start gap-2 text-caption text-muted-foreground">
      <WalkthroughStanding
        document={document}
        run={run}
        content={content}
        pull={pull}
      />
      <p className="text-pretty">{walkthroughMeta(run, model)}</p>
      {evidence && <p className="text-pretty">{evidence}</p>}
      {controls}
    </footer>
  );
}
