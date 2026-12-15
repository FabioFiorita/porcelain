import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Effect, Layer, Predicate, Schema } from 'effect';
import { TranscriptReader } from '@porcelain/walkthroughs/ports';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';

const MAX_LINE_LENGTH = 256000;
const MAX_SESSION_INPUT = 2 * 1024 * 1024;
const MAX_MESSAGE_LENGTH = 6000;
const MAX_TRANSCRIPT_LENGTH = 40000;
const MESSAGE_SEPARATOR = '\n\n---\n\n';

type Provider = 'claude' | 'codex';
const recordSchema = Schema.Struct({
  type: Schema.String,
  cwd: Schema.optional(Schema.String),
  isSidechain: Schema.optional(Schema.Boolean),
  isMeta: Schema.optional(Schema.Boolean),
  message: Schema.optional(Schema.Struct({ content: Schema.Unknown })),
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
const ignored =
  /^(<command-|<system-reminder|<local-command|Caveat:|<task-notification|<environment_context|# AGENTS\.md)/;
const codexScaffolding =
  /^(Delegated task node:delegated-task:|\[T3 Code: the agent in T3 thread [^\r\n]+ sent this message, not the user\.\])/;
const codexTurnBoundaries = new Set([
  'task_started',
  'turn_started',
  'task_complete',
  'turn_complete',
  'turn_aborted',
]);

function joinedText(value: unknown, separator: string): string {
  const parts = textParts(value);
  return parts._tag === 'None'
    ? ''
    : parts.value
        .filter((part) => part.type === 'text')
        .map((part) => part.text ?? '')
        .join(separator);
}

function claudeText(entry: typeof recordSchema.Type, folder: string): string {
  if (
    entry.type !== 'user' ||
    entry.cwd !== folder ||
    entry.isSidechain ||
    entry.isMeta
  )
    return '';
  const value = entry.message?.content;
  return typeof value === 'string' ? value : joinedText(value, '\n');
}

function codexText(payload: (typeof recordSchema.Type)['payload']): string {
  if (payload?.type === 'user_message') return payload.message ?? '';
  if (payload?.type !== 'item_completed') return '';
  const item = decodeUserItem(payload.item);
  return item._tag === 'None' ? '' : joinedText(item.value.content, '');
}

async function readSession(
  file: string,
  folder: string,
  provider: Provider,
): Promise<string> {
  let transcript = '';
  let sessionInput = 0;
  let acceptedCodex = false;
  let previousCodex: { type: string; content: string } | undefined;
  const input = createReadStream(file, { encoding: 'utf8' });
  const reader = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of reader) {
      if (line.length > MAX_LINE_LENGTH) continue;
      const decoded = decode(line);
      if (decoded._tag === 'None') continue;
      const entry = decoded.value;
      if (provider === 'codex' && entry.type === 'session_meta') {
        const source = entry.payload?.source;
        if (
          entry.payload?.cwd !== folder ||
          (Predicate.isObject(source) && 'subagent' in source)
        )
          return '';
        acceptedCodex = true;
        previousCodex = undefined;
        continue;
      }
      const codexEvent =
        acceptedCodex && entry.type === 'event_msg'
          ? entry.payload?.type
          : undefined;
      const content =
        provider === 'claude'
          ? claudeText(entry, folder)
          : codexEvent && codexText(entry.payload);
      if (codexEvent && codexTurnBoundaries.has(codexEvent))
        previousCodex = undefined;
      if (!content) continue;
      const trimmed = content.trimStart();
      if (!trimmed || ignored.test(trimmed)) continue;
      if (codexEvent) {
        if (codexScaffolding.test(trimmed)) continue;
        if (
          previousCodex?.content === content &&
          previousCodex.type !== codexEvent
        ) {
          previousCodex = undefined;
          continue;
        }
        previousCodex = { type: codexEvent, content };
      }
      if (transcript) transcript += MESSAGE_SEPARATOR;
      transcript += content.slice(0, MAX_MESSAGE_LENGTH);
      sessionInput += line.length;
      if (
        transcript.length >= MAX_TRANSCRIPT_LENGTH ||
        sessionInput >= MAX_SESSION_INPUT
      )
        break;
    }
  } finally {
    reader.close();
    input.destroy();
  }
  return transcript.slice(0, MAX_TRANSCRIPT_LENGTH);
}

async function sessionFiles(path: string): Promise<string[]> {
  try {
    const entries = await readdir(path, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.isDirectory())
        files.push(...(await sessionFiles(join(path, entry.name))));
      else if (entry.isFile() && entry.name.endsWith('.jsonl'))
        files.push(join(path, entry.name));
    }
    return files.sort();
  } catch (error) {
    if (Predicate.isObject(error) && 'code' in error && error.code === 'ENOENT')
      return [];
    throw error;
  }
}
export const filesystemTranscriptReaderLayer = (home = homedir()) =>
  Layer.succeed(TranscriptReader, {
    read: Effect.fn('TranscriptReader.read')(
      (folder: string, profile?: Parameters<TranscriptReader['read']>[1]) =>
        Effect.tryPromise({
          try: async () => {
            const messages: string[] = [];
            for (const provider of ['claude', 'codex'] as const) {
              if (profile && profile.provider !== provider) continue;
              const config = profile?.home.slice(2) ?? '.' + provider;
              const root =
                provider === 'claude'
                  ? join(
                      home,
                      config,
                      'projects',
                      folder.replace(/[^a-zA-Z0-9-]/g, '-'),
                    )
                  : join(home, config, 'sessions');
              for (const file of await sessionFiles(root)) {
                const transcript = await readSession(file, folder, provider);
                if (!transcript) continue;
                messages.push(transcript);
                const combined = messages.join(MESSAGE_SEPARATOR);
                if (combined.length >= MAX_TRANSCRIPT_LENGTH)
                  return combined.slice(0, MAX_TRANSCRIPT_LENGTH);
              }
            }
            return messages.join(MESSAGE_SEPARATOR);
          },
          catch: () =>
            new WalkthroughFailedError({
              kind: 'other',
              message: 'The build transcript could not be read.',
            }),
        }),
    ),
  });
