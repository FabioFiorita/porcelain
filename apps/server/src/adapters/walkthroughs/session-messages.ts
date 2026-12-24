import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { Predicate, Schema } from 'effect';
import type { ConversationMessage } from '@porcelain/walkthroughs/models';
import { FROM_PORCELAIN } from '@porcelain/walkthroughs/rules';

const MAX_LINE_LENGTH = 8 * 1024 * 1024;

const recordSchema = Schema.Struct({
  type: Schema.String,
  cwd: Schema.optional(Schema.String),
  timestamp: Schema.optional(Schema.String),
  isSidechain: Schema.optional(Schema.Boolean),
  isMeta: Schema.optional(Schema.Boolean),
  message: Schema.optional(Schema.Struct({ content: Schema.Unknown })),
  attachment: Schema.optional(
    Schema.Struct({
      type: Schema.String,
      prompt: Schema.optional(Schema.Unknown),
      commandMode: Schema.optional(Schema.String),
      origin: Schema.optional(Schema.Unknown),
    }),
  ),
  payload: Schema.optional(
    Schema.Struct({
      cwd: Schema.optional(Schema.String),
      source: Schema.optional(Schema.Unknown),
      type: Schema.optional(Schema.String),
      message: Schema.optional(Schema.String),
      item: Schema.optional(Schema.Unknown),
    }),
  ),
});
type SessionRecord = typeof recordSchema.Type;
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(recordSchema));
const decodeUserItem = Schema.decodeUnknownOption(
  Schema.Struct({
    type: Schema.Literal('UserMessage'),
    id: Schema.String,
    content: Schema.Unknown,
  }),
);
const textParts = Schema.decodeUnknownOption(
  Schema.Array(
    Schema.Struct({
      type: Schema.String,
      text: Schema.optional(Schema.String),
    }),
  ),
);
const decodeCitations = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        citation: Schema.Struct({
          text: Schema.String,
          comment: Schema.optional(Schema.String),
        }),
      }),
    ),
  ),
);

const automated =
  /^(<command-|<system-reminder|<local-command|Caveat:|<task-notification|<environment_context|<artifact-content|# AGENTS\.md|This session is being continued|Update on pull request #|Background command |The thread you launched|\[Request interrupted by user)/;
const fromAnotherAgent =
  /^\[T3 Code: [^\r\n]+ sent this (?:message|prompt), not the user[^\r\n\]]*\]\s*/;
const delegation = /^Delegated task\b/;
const codexTurnBoundaries = new Set([
  'task_started',
  'turn_started',
  'task_complete',
  'turn_complete',
  'turn_aborted',
]);

function joinedText(value: unknown, separator: string): string {
  if (typeof value === 'string') return value;
  const parts = textParts(value);
  return parts._tag === 'None'
    ? ''
    : parts.value
        .filter((part) => part.type === 'text')
        .map((part) => part.text ?? '')
        .join(separator);
}

function withQuotedComments(text: string): string {
  const block =
    /<assistant_citations\b[^>]*>([\s\S]*?)<\/assistant_citations>/.exec(text);
  if (block === null) return text;
  const json = /\[[\s\S]*\]/.exec(block[1] ?? '');
  const citations = json === null ? undefined : decodeCitations(json[0]);
  let written = text.replace(block[0], '');
  if (citations?._tag !== 'Some') return written.trim();
  for (const { id, citation } of citations.value) {
    const comment = [
      `(about the agent's words “${citation.text.slice(0, 300).trim()}”)`,
      citation.comment?.trim() ?? '',
    ]
      .join(' ')
      .trim();
    const marker = `[${id.replace(/^\[|\]$/g, '')}]`;
    written = written.includes(marker)
      ? written.replace(marker, comment)
      : `${written.trim()}\n${comment}`;
  }
  return written.trim();
}

function userMessage(text: string, at: string): ConversationMessage[] {
  const trimmed = text
    .replaceAll(/<(system-reminder|t3_context)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replaceAll(
      /<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g,
      '(pasted text)',
    )
    .trim();
  if (!trimmed || automated.test(trimmed)) return [];
  if (fromAnotherAgent.test(trimmed)) {
    const brief = trimmed.replace(fromAnotherAgent, '');
    return brief ? [{ speaker: 'brief', at, text: brief }] : [];
  }
  if (delegation.test(trimmed)) return [];
  const written = withQuotedComments(trimmed);
  return written ? [{ speaker: 'developer', at, text: written }] : [];
}

function claudeMessages(entry: SessionRecord): ConversationMessage[] {
  if (entry.isSidechain || entry.isMeta) return [];
  const at = entry.timestamp ?? '';
  if (entry.type === 'attachment') {
    const queued = entry.attachment;
    return queued?.type === 'queued_command' &&
      queued.commandMode === 'prompt' &&
      queued.origin === undefined
      ? userMessage(joinedText(queued.prompt, '\n'), at)
      : [];
  }
  const text = joinedText(entry.message?.content, '\n');
  if (entry.type === 'user') return userMessage(text, at);
  if (entry.type === 'assistant' && text.trim())
    return [{ speaker: 'agent', at, text: text.trim() }];
  return [];
}

function codexText(payload: SessionRecord['payload']): string {
  if (payload?.type === 'user_message') return payload.message ?? '';
  if (payload?.type !== 'item_completed') return '';
  const item = decodeUserItem(payload.item);
  return item._tag === 'None' ? '' : joinedText(item.value.content, '');
}

export type Session = {
  readonly inWorktree: boolean;
  readonly messages: readonly ConversationMessage[];
};

const NOTHING: Session = { inWorktree: false, messages: [] };
const startsPorcelainTurn = (text: string) =>
  text.trimStart().startsWith(FROM_PORCELAIN);

async function forEachRecord(
  file: string,
  wanted: (line: string) => boolean,
  visit: (entry: SessionRecord) => 'stop' | undefined,
) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const reader = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of reader) {
      if (line.length > MAX_LINE_LENGTH || !wanted(line)) continue;
      const decoded = decode(line);
      if (decoded._tag === 'None') continue;
      if (visit(decoded.value) === 'stop') return;
    }
  } finally {
    reader.close();
    input.destroy();
  }
}

export async function readClaudeSession(
  file: string,
  folder: string,
): Promise<Session> {
  const messages: ConversationMessage[] = [];
  let inWorktree = false;
  let porcelain = false;
  await forEachRecord(
    file,
    (line) =>
      !line.includes('"tool_result"') &&
      (line.includes('"type":"user"') ||
        line.includes('"type":"assistant"') ||
        line.includes('"queued_command"')),
    (entry) => {
      if (
        entry.type === 'user' &&
        startsPorcelainTurn(joinedText(entry.message?.content, '\n'))
      ) {
        porcelain = true;
        return 'stop';
      }
      if (entry.type === 'user' && entry.cwd === folder) inWorktree = true;
      messages.push(...claudeMessages(entry));
      return undefined;
    },
  );
  return porcelain ? NOTHING : { inWorktree, messages };
}

export async function readCodexSession(
  file: string,
  folder: string,
): Promise<Session> {
  const messages: ConversationMessage[] = [];
  let accepted = false;
  let porcelain = false;
  let previous: { type: string; content: string } | undefined;
  await forEachRecord(
    file,
    () => true,
    (entry) => {
      if (entry.type === 'session_meta') {
        const source = entry.payload?.source;
        if (
          entry.payload?.cwd !== folder ||
          (Predicate.isObject(source) && 'subagent' in source)
        )
          return 'stop';
        accepted = true;
        previous = undefined;
        return undefined;
      }
      const event =
        accepted && entry.type === 'event_msg'
          ? entry.payload?.type
          : undefined;
      if (event === undefined) return undefined;
      if (codexTurnBoundaries.has(event)) previous = undefined;
      const content = codexText(entry.payload);
      if (!content) return undefined;
      if (startsPorcelainTurn(content)) {
        porcelain = true;
        return 'stop';
      }
      if (previous?.content === content && previous.type !== event) {
        previous = undefined;
        return undefined;
      }
      const found = userMessage(content, entry.timestamp ?? '');
      if (found.length === 0) return undefined;
      previous = { type: event, content };
      messages.push(...found);
      return undefined;
    },
  );
  return porcelain ? NOTHING : { inWorktree: accepted, messages };
}
