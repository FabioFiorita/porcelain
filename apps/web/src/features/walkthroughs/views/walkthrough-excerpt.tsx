import { useState } from 'react';
import { processFile } from '@pierre/diffs';
import { FileDiff } from '@pierre/diffs/react';
import {
  CommentThread,
  commentRange,
  diffLineText,
  hasLines,
  useComments,
  useUnfinishedPlaces,
  type CommentBox,
  type LineRange,
} from '@/features/comments/index';
import { basename } from '@porcelain/client/changes/rules';
import {
  commentIdAt,
  shownLines,
  type CommentAnchor,
  type DraftComment,
} from '@porcelain/client/comments/rules';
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
import { RichText } from '@/shared/views/rich-text';
import { useCitedFiles } from './cited-files';

type Side = LineRange['side'];
type LineEntry = {
  side: Side;
  line: number;
  notes: Excerpt['notes'][number][];
  drafts: DraftComment[];
  turns: LineTurn[];
  boxes: LineBox[];
};
type LineBox = CommentBox & {
  anchor: Extract<CommentAnchor, { kind: 'lines' }>;
};

const LINE_HEIGHT = 20;
const CODE_PADDING = 16;

type ExcerptFile = ReturnType<typeof processFile>;

const textIn = (file: NonNullable<ExcerptFile>) => (lines: LineRange) =>
  hasLines(file, lines) ? diffLineText(file, lines) : undefined;

const diffSide = (side: Excerpt['side']): Side =>
  side === 'old' ? 'deletions' : 'additions';

function useLineEntries(
  owner: ConversationScope,
  excerpt: Excerpt,
  turns: readonly LineTurn[],
  boxes: readonly LineBox[],
  file: ExcerptFile,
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
      boxes: [],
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
    ) {
      const { movedFrom } = draft;
      const lines =
        file && movedFrom && shownLines({ anchor, movedFrom }, textIn(file));
      at(anchor.side, (lines ?? anchor).end).drafts.push(draft);
    }
  }
  for (const box of boxes) at(box.anchor.side, box.anchor.end).boxes.push(box);
  return [...entries.values()];
}

function useLineBoxes(
  owner: ConversationScope,
  path: string,
  file: ExcerptFile,
) {
  const [composing, setComposing] = useState<LineRange & { box: string }>();
  const [arriving, setArriving] = useState(false);
  const boxes = new Map<string, LineBox>();
  const unfinished = useUnfinishedPlaces(owner);
  if (file && composing) {
    const anchor = {
      kind: 'lines' as const,
      path,
      side: composing.side,
      start: composing.start,
      end: composing.end,
      text: diffLineText(file, composing),
    };
    const id = composing.box;
    const kept = unfinished.find((comment) => comment.id === id)?.anchor;
    boxes.set(id, {
      id,
      anchor,
      arriving,
      changed: kept?.kind === 'lines' && kept.text !== anchor.text,
    });
  }
  for (const { id, anchor, commentId, movedFrom } of unfinished) {
    if (
      !file ||
      commentId !== undefined ||
      anchor.kind !== 'lines' ||
      anchor.path !== path ||
      boxes.has(id)
    )
      continue;
    const lines = shownLines({ anchor, movedFrom }, textIn(file));
    if (lines) boxes.set(id, { id, anchor: lines });
  }
  return {
    boxes: [...boxes.values()],
    open: (range: LineRange | undefined) => {
      setComposing(
        file &&
          range && {
            ...range,
            box: commentIdAt(
              {
                kind: 'lines',
                path,
                ...range,
                text: diffLineText(file, range),
              },
              unfinished,
            ),
          },
      );
      setArriving(true);
    },
    arrived: () => setArriving(false),
    close: (id: string) => {
      if (boxes.get(id)?.arriving !== undefined) setComposing(undefined);
    },
  };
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
  const asking = useAsk(owner, title);
  const file = processFile(excerpt.patch);
  const { boxes, open, arrived, close } = useLineBoxes(
    owner,
    excerpt.path,
    file,
  );
  const entries = useLineEntries(owner, excerpt, turns, boxes, file);
  if (!file)
    return (
      <p className="px-3 py-2 text-ui text-muted-foreground">
        These lines could not be shown.
      </p>
    );
  return (
    <div
      style={{
        minHeight:
          file.hunks.reduce((lines, hunk) => lines + hunk.unifiedLineCount, 0) *
            LINE_HEIGHT +
          CODE_PADDING,
      }}
    >
      <FileDiff<LineEntry>
        fileDiff={file}
        lineAnnotations={entries.map((entry) => ({
          side: entry.side,
          lineNumber: entry.line,
          metadata: entry,
        }))}
        renderAnnotation={({ metadata: entry }) => (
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
              boxes={entry.boxes}
              place={`walkthrough:${owner.run.id}:${excerpt.path}:${entry.side}:${entry.line}`}
              ask={(anchor) => ({
                waiting: asking.waiting,
                failure: asking.failure,
                send: (text, onAsked) => {
                  if (anchor.kind === 'lines')
                    asking.ask(
                      lineQuestion({
                        path: anchor.path,
                        side: anchor.side === 'deletions' ? 'old' : 'new',
                        start: anchor.start,
                        end: anchor.end,
                        code: anchor.text,
                        text,
                      }),
                      onAsked,
                    );
                },
              })}
              onArrived={arrived}
              onClose={close}
              onLeave={() => undefined}
              className="max-w-reading"
            />
          </div>
        )}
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
          onGutterUtilityClick: (range) => open(commentRange(range)),
        }}
      />
    </div>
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
