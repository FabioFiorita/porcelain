import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Clock, Effect, Layer, Predicate } from 'effect';
import {
  TranscriptReader,
  type TranscriptTarget,
} from '@porcelain/walkthroughs/ports';
import type { ConversationMessage } from '@porcelain/walkthroughs/models';
import { WalkthroughFailedError } from '@porcelain/walkthroughs/errors';
import {
  readClaudeSession,
  readCodexSession,
  type Session,
} from './session-messages.ts';

const RECENT_MS = 21 * 24 * 60 * 60 * 1000;
const SEARCHES = 4;
const MAX_OTHER_SESSIONS = 8;
const MAX_TRANSCRIPT_LENGTH = 60_000;
const MAX_MESSAGE_LENGTH: Record<ConversationMessage['speaker'], number> = {
  developer: 6000,
  brief: 4000,
  agent: 1500,
};
const PRIORITY: readonly ConversationMessage['speaker'][] = [
  'developer',
  'brief',
  'agent',
];

const missingFolder = (error: unknown) =>
  Predicate.isObject(error) && 'code' in error && error.code === 'ENOENT';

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
    if (missingFolder(error)) return [];
    throw error;
  }
}

async function recentSessions(projects: string, now: number) {
  const files: string[] = [];
  let folders: string[];
  try {
    folders = (await readdir(projects, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(projects, entry.name));
  } catch (error) {
    if (missingFolder(error)) return [];
    throw error;
  }
  for (const folder of folders)
    for (const name of await readdir(folder).catch(() => [])) {
      if (!name.endsWith('.jsonl')) continue;
      const file = join(folder, name);
      const info = await stat(file).catch(() => undefined);
      if (info?.isFile() && now - info.mtimeMs <= RECENT_MS) files.push(file);
    }
  return files;
}

const isDigit = (byte: number | undefined) =>
  byte !== undefined && byte >= 0x30 && byte <= 0x39;

async function countMentions(file: string, address: Buffer) {
  const overlap = address.length - 1;
  const input = createReadStream(file, { highWaterMark: 1024 * 1024 });
  let tail = Buffer.alloc(0);
  let count = 0;
  try {
    for await (const chunk of input) {
      if (!Buffer.isBuffer(chunk)) continue;
      const window = Buffer.concat([tail, chunk]);
      for (
        let at = window.indexOf(address);
        at !== -1;
        at = window.indexOf(address, at + address.length)
      )
        if (!isDigit(window[at + address.length])) count++;
      tail = Buffer.from(window.subarray(Math.max(0, window.length - overlap)));
    }
    return count;
  } catch {
    return 0;
  } finally {
    input.destroy();
  }
}

function mentionsTarget({ branch, pullRequest }: TranscriptTarget) {
  const number =
    pullRequest === undefined
      ? undefined
      : new RegExp(`(?:#|pull/)${pullRequest.number}(?!\\d)`);
  const name = branch?.includes('/')
    ? new RegExp(`(?<![\\w-])${branch.replaceAll(/\W/g, '\\$&')}(?![\\w/-])`)
    : undefined;
  return (text: string) =>
    number?.test(text) === true || name?.test(text) === true;
}

function aboutTarget(
  { inWorktree, messages }: Session,
  about: (text: string) => boolean,
): ConversationMessage[] {
  const picked = new Set<number>();
  messages.forEach((message, index) => {
    const named = about(message.text);
    if (message.speaker === 'agent') {
      if (!named) return;
      picked.add(index);
      const reply = messages.findIndex(
        (next, position) => position > index && next.speaker !== 'brief',
      );
      if (messages[reply]?.speaker === 'developer') picked.add(reply);
      return;
    }
    if (inWorktree || named) picked.add(index);
  });
  for (const index of [...picked])
    if (
      messages[index]?.speaker === 'developer' &&
      messages[index - 1]?.speaker === 'agent'
    )
      picked.add(index - 1);
  return [...picked]
    .sort((left, right) => left - right)
    .flatMap((index) => messages[index] ?? []);
}

function shortened(message: ConversationMessage): ConversationMessage {
  const limit = MAX_MESSAGE_LENGTH[message.speaker];
  if (message.text.length <= limit) return message;
  return {
    ...message,
    text:
      message.speaker === 'agent'
        ? `…${message.text.slice(-limit)}`
        : `${message.text.slice(0, limit)}…`,
  };
}

function withinBudget(messages: readonly ConversationMessage[]) {
  const seen = new Set<string>();
  const unique = messages.filter(({ speaker, text }) => {
    const key = `${speaker}:${text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  let left = MAX_TRANSCRIPT_LENGTH;
  const kept = new Map<ConversationMessage, ConversationMessage>();
  for (const speaker of PRIORITY) {
    const newest = unique
      .filter((message) => message.speaker === speaker)
      .sort((one, other) => other.at.localeCompare(one.at));
    for (const message of newest) {
      const short = shortened(message);
      if (short.text.length > left) continue;
      left -= short.text.length;
      kept.set(message, short);
    }
  }
  return unique
    .flatMap((message) => kept.get(message) ?? [])
    .sort((one, other) => one.at.localeCompare(other.at));
}

type SignedInFolders = Partial<
  Record<'CLAUDE_CONFIG_DIR' | 'CODEX_HOME', string>
>;

export const filesystemTranscriptReaderLayer = (
  home = homedir(),
  { CLAUDE_CONFIG_DIR, CODEX_HOME }: SignedInFolders = process.env,
) =>
  Layer.succeed(TranscriptReader, {
    read: Effect.fn('TranscriptReader.read')(function* (
      target: TranscriptTarget,
      profile?: Parameters<TranscriptReader['read']>[1],
    ) {
      const now = yield* Clock.currentTimeMillis;
      const attempt = <Value>(read: () => Promise<Value>) =>
        Effect.tryPromise({
          try: read,
          catch: () =>
            new WalkthroughFailedError({
              kind: 'other',
              message: 'The build transcript could not be read.',
            }),
        });
      const about = mentionsTarget(target);
      const messages: ConversationMessage[] = [];
      for (const provider of ['claude', 'codex'] as const) {
        if (profile && profile.provider !== provider) continue;
        const signedIn = provider === 'claude' ? CLAUDE_CONFIG_DIR : CODEX_HOME;
        const config = profile
          ? join(home, profile.home.slice(2))
          : (signedIn ?? join(home, `.${provider}`));
        if (provider === 'codex') {
          for (const file of yield* attempt(() =>
            sessionFiles(join(config, 'sessions')),
          ))
            messages.push(
              ...(yield* attempt(() =>
                readCodexSession(file, target.worktreePath),
              )).messages,
            );
          continue;
        }
        const projects = join(config, 'projects');
        const own = new Set(
          yield* attempt(() =>
            sessionFiles(
              join(
                projects,
                target.worktreePath.replace(/[^a-zA-Z0-9-]/g, '-'),
              ),
            ),
          ),
        );
        const { pullRequest } = target;
        const counted =
          pullRequest === undefined
            ? []
            : yield* Effect.forEach(
                (yield* attempt(() => recentSessions(projects, now))).filter(
                  (file) => !own.has(file),
                ),
                (file) =>
                  attempt(() =>
                    countMentions(
                      file,
                      Buffer.from(
                        `${pullRequest.owner}/${pullRequest.repo}/pull/${pullRequest.number}`,
                      ),
                    ),
                  ).pipe(Effect.map((count) => ({ file, count }))),
                { concurrency: SEARCHES },
              );
        const elsewhere = counted
          .filter(({ count }) => count > 0)
          .sort((one, other) => other.count - one.count)
          .slice(0, MAX_OTHER_SESSIONS)
          .map(({ file }) => file);
        const session = (file: string) =>
          attempt(() => readClaudeSession(file, target.worktreePath));
        for (const file of own)
          messages.push(...aboutTarget(yield* session(file), about));
        for (const file of elsewhere)
          messages.push(
            ...(yield* session(file).pipe(
              Effect.map((found) => aboutTarget(found, about)),
              Effect.orElseSucceed(() => []),
            )),
          );
      }
      return withinBudget(messages);
    }),
  });
