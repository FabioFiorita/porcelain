import { useState } from 'react';
import { processFile } from '@pierre/diffs';
import { FileDiff } from '@pierre/diffs/react';
import {
  CommentThread,
  commentRange,
  diffLineText,
  useComments,
  type LineRange,
} from '@/features/comments/index';
import { basename } from '@porcelain/client/changes/rules';
import type { DraftComment } from '@porcelain/client/comments/rules';
import {
  excerptLines,
  lineQuestion,
  plainText,
  walkthroughFileCode,
  type LineTurn,
  type WalkthroughExcerpt as Excerpt,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { usePreferences, useTheme } from '@/features/preferences/index';
import { FileReviewed, type DocumentProps } from '@/features/workspace/index';
import {
  PIERRE_HIGHLIGHTER,
  PIERRE_COMMENT_CSS,
  PIERRE_SURFACE_CSS,
  PIERRE_THEME,
  PIERRE_TOKEN_WRAP_CSS,
} from '@/shared/lib/pierre';
import { TruncatedText } from '@/shared/views/truncated-text';
import type { FileReview } from '../queries/review';
import { useAsk } from '../commands/conversations';
import type { ConversationScope } from '../queries/conversations';
import { ConversationTurn } from './walkthrough-conversation';
import { RichText } from './rich-text';
import { useCitedFiles } from './cited-files';

type Side = LineRange['side'];
type LineEntry = {
  side: Side;
  line: number;
  notes: Excerpt['notes'][number][];
  drafts: DraftComment[];
  turns: LineTurn[];
};

const diffSide = (side: Excerpt['side']): Side =>
  side === 'old' ? 'deletions' : 'additions';

function useLineEntries(
  owner: ConversationScope,
  excerpt: Excerpt,
  turns: readonly LineTurn[],
  composing: LineRange | undefined,
) {
  const { view } = useComments(owner);
  const entries = new Map<string, LineEntry>();
  const at = (side: Side, line: number) => {
    const key = `${side}:${line}`;
    const entry = entries.get(key) ?? {
      side,
      line,
      notes: [],
      drafts: [],
      turns: [],
    };
    entries.set(key, entry);
    return entry;
  };
  for (const note of excerpt.notes)
    at(diffSide(excerpt.side), note.line).notes.push(note);
  for (const turn of turns)
    at(diffSide(turn.asked.side), turn.asked.end).turns.push(turn);
  for (const draft of view?.comments ?? []) {
    const { anchor } = draft;
    if (
      draft.publication.status === 'draft' &&
      anchor.kind === 'lines' &&
      anchor.path === excerpt.path
    )
      at(anchor.side, anchor.end).drafts.push(draft);
  }
  if (composing) at(composing.side, composing.end);
  return [...entries.values()];
}

function LineNote({ note }: { note: Excerpt['notes'][number] }) {
  return (
    <div
      role="note"
      className="max-w-reading rounded-md bg-brand-soft px-3 py-2 font-sans text-ui whitespace-normal"
    >
      <p className="font-semibold text-foreground">
        <RichText text={note.title} />
      </p>
      <p className="text-pretty text-foreground-2">
        <RichText text={note.body} />
      </p>
    </div>
  );
}

function ExcerptCode({ document, owner, excerpt, title, turns }: ExcerptProps) {
  const { dark } = useTheme();
  const { preferences } = usePreferences();
  const [composing, setComposing] = useState<LineRange>();
  const asking = useAsk(owner, title);
  const entries = useLineEntries(owner, excerpt, turns, composing);
  const file = processFile(excerpt.patch);
  if (!file)
    return (
      <p className="px-3 py-2 text-ui text-muted-foreground">
        These lines could not be shown.
      </p>
    );
  return (
    <FileDiff<LineEntry>
      fileDiff={file}
      lineAnnotations={entries.map((entry) => ({
        side: entry.side,
        lineNumber: entry.line,
        metadata: entry,
      }))}
      renderAnnotation={({ metadata: entry }) => {
        const range =
          composing?.side === entry.side && composing.end === entry.line
            ? composing
            : undefined;
        const code = range && diffLineText(file, range);
        return (
          <div className="flex flex-col gap-2 px-3 py-2 empty:hidden">
            {entry.notes.map((note, index) => (
              <LineNote key={index} note={note} />
            ))}
            {entry.turns.map((turn) => (
              <div key={turn.message.id} className="max-w-reading font-sans">
                <ConversationTurn
                  owner={owner}
                  turn={turn}
                  stepTitle={plainText(title)}
                />
              </div>
            ))}
            <CommentThread
              owner={{ scope: document.scope, context: document.context }}
              drafts={entry.drafts}
              anchor={
                range && {
                  kind: 'lines',
                  path: excerpt.path,
                  ...range,
                  text: code ?? '',
                }
              }
              composing={range !== undefined}
              writing={`walkthrough:${owner.run.id}:${excerpt.path}:${entry.side}:${entry.line}`}
              ask={{
                waiting: asking.waiting,
                failure: asking.failure,
                send: (text, onAsked) => {
                  if (range)
                    asking.ask(
                      lineQuestion({
                        path: excerpt.path,
                        side: range.side === 'deletions' ? 'old' : 'new',
                        start: range.start,
                        end: range.end,
                        code: code ?? '',
                        text,
                      }),
                      onAsked,
                    );
                },
              }}
              onClose={() => setComposing(undefined)}
              className="max-w-reading"
            />
          </div>
        );
      }}
      options={{
        preferredHighlighter: PIERRE_HIGHLIGHTER,
        theme: PIERRE_THEME,
        themeType: dark ? 'dark' : 'light',
        overflow: preferences.lineOverflow,
        disableFileHeader: true,
        hunkSeparators: 'simple',
        unsafeCSS: `${PIERRE_SURFACE_CSS}${PIERRE_COMMENT_CSS}${PIERRE_TOKEN_WRAP_CSS}`,
        diffStyle: 'unified',
        enableGutterUtility: true,
        onGutterUtilityClick: (range) => setComposing(commentRange(range)),
      }}
    />
  );
}

type ExcerptProps = {
  document: DocumentProps;
  owner: ConversationScope;
  title: string;
  excerpt: Excerpt;
  turns: readonly LineTurn[];
  review: FileReview;
  continues: string | undefined;
};

export function WalkthroughExcerpt(props: ExcerptProps) {
  const { excerpt, document, review, continues } = props;
  const cited = useCitedFiles(document);
  const code = walkthroughFileCode(
    { branch: review.branchFiles, worktree: review.changes.changes },
    excerpt.path,
  );
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      {excerpt.caption && (
        <figcaption className="max-w-reading text-ui text-pretty text-foreground-2">
          <RichText text={excerpt.caption} />
        </figcaption>
      )}
      <div className="min-w-0 overflow-hidden rounded-lg border">
        <div className="flex min-h-9 min-w-0 items-center gap-2 border-b bg-muted/50 pr-1.5 pl-3 text-caption">
          <TruncatedText
            className="min-w-0 shrink font-mono font-medium"
            text={basename(excerpt.path)}
          />
          <TruncatedText
            className="min-w-0 shrink-[99] text-muted-foreground"
            text={excerpt.path.split('/').slice(0, -1).join('/')}
          />
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {excerptLines(excerpt)}
          </span>
          {continues && (
            <span className="shrink-0 text-muted-foreground">{continues}</span>
          )}
          <Button
            size="sm"
            variant="ghost-muted"
            className="ml-auto"
            aria-label={`Open ${excerpt.path}`}
            disabled={cited.opening(excerpt.path) === undefined}
            onClick={() => cited.open(excerpt.path)}
          >
            Open file
          </Button>
          <FileReviewed
            {...review}
            path={excerpt.path}
            committed={code.branch}
            dirty={code.worktree}
          />
        </div>
        <ExcerptCode {...props} />
      </div>
    </figure>
  );
}
