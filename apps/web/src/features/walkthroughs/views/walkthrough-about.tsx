import {
  walkthroughEvidenceNotice,
  walkthroughMeta,
  type WalkthroughContent,
  type WalkthroughRun,
} from '@porcelain/client/walkthroughs/rules';
import type { ReactNode } from 'react';
import type { DocumentProps } from '@/features/workspace/index';
import { useWalkthroughPull } from '../queries/pull';
import { RichText } from './rich-text';
import { WalkthroughStanding } from './walkthrough-standing';

export function WalkthroughAbout({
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
      <WalkthroughStanding
        document={document}
        run={run}
        content={content}
        pull={pull}
      />
      <div className="flex flex-col items-start gap-1 text-caption text-muted-foreground">
        <p className="text-pretty">{walkthroughMeta(run, model)}</p>
        {evidence && <p className="text-pretty">{evidence}</p>}
        {controls && <div className="-ml-2">{controls}</div>}
      </div>
    </header>
  );
}
