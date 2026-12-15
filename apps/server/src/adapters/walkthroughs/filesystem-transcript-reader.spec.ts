import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import { TranscriptReader } from '@porcelain/walkthroughs/ports';
import { filesystemTranscriptReaderLayer } from './filesystem-transcript-reader.ts';

const worktree = '/repo/worktree';
const separator = '\n\n---\n\n';
const claudeSession = '.claude/projects/-repo-worktree/session.jsonl';
const codexSession = '.codex/sessions/2026/01/01';

async function readTranscript(
  files: Readonly<Record<string, string>>,
  profile?: { provider: 'claude'; home: string },
) {
  const home = await mkdtemp(join(tmpdir(), 'porcelain-transcript-'));
  try {
    for (const [name, content] of Object.entries(files)) {
      const path = join(home, name);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content);
    }
    return await Effect.runPromise(
      Effect.gen(function* () {
        const reader = yield* TranscriptReader;
        return yield* reader.read(worktree, profile);
      }).pipe(Effect.provide(filesystemTranscriptReaderLayer(home))),
    );
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

const jsonl = (entries: readonly unknown[]) =>
  entries.map((entry) => JSON.stringify(entry)).join('\n');
const meta = (cwd: string, source: unknown = 'cli') => ({
  type: 'session_meta',
  payload: { cwd, source },
});
const legacy = (message: string) => ({
  type: 'event_msg',
  payload: { type: 'user_message', message },
});
const modern = (id: string, ...texts: string[]) => ({
  type: 'event_msg',
  payload: {
    type: 'item_completed',
    item: {
      type: 'UserMessage',
      id,
      content: [
        { type: 'local_image', path: '/fixture/image.png' },
        ...texts.map((text) => ({ type: 'text', text, text_elements: [] })),
      ],
    },
  },
});

it('reads only Claude user text from the exact worktree, skipping sidechains, meta, tool results and session scaffolding', async () => {
  const entry = {
    type: 'user',
    cwd: worktree,
    message: { content: 'Keep it simple' },
  };
  const transcript = await readTranscript({
    [claudeSession]: jsonl([
      entry,
      { ...entry, cwd: '/repo/other' },
      { ...entry, isMeta: true },
      { ...entry, isSidechain: true },
      { ...entry, type: 'assistant' },
      {
        ...entry,
        message: {
          content: [
            { type: 'tool_result', text: 'Tool output' },
            { type: 'text', text: 'Use the short label' },
          ],
        },
      },
      { ...entry, message: { content: '<task-notification>agent output' } },
    ]),
  });
  expect(transcript).toBe(`Keep it simple${separator}Use the short label`);
});

it('reads modern Codex user text from the exact worktree and skips marked orchestration messages', async () => {
  const nonUser = modern('assistant', 'Assistant output');
  const incomplete = modern('started', 'Incomplete user input');
  const transcript = await readTranscript({
    [`${codexSession}/a.jsonl`]: jsonl([
      modern('before-meta', 'Unverified worktree'),
      meta(worktree),
      modern('human', 'Use blue ', 'for the header.'),
      modern(
        'delegation',
        '  Delegated task node:delegated-task:fixture\nPaint it red.',
      ),
      modern(
        'agent',
        '[T3 Code: the agent in T3 thread fixture sent this message, not the user.]\nPaint it green.',
      ),
      legacy('Delegated task node:delegated-task:fixture\nPaint it orange.'),
      modern(
        'instructions',
        '# AGENTS.md instructions for /fixture\nUse yellow.',
      ),
      {
        ...nonUser,
        payload: {
          ...nonUser.payload,
          item: { ...nonUser.payload.item, type: 'AgentMessage' },
        },
      },
      {
        ...incomplete,
        payload: { ...incomplete.payload, type: 'item_started' },
      },
      { type: 'user', cwd: worktree, message: { content: 'Wrong format' } },
      modern('follow-up', 'Keep the footer.'),
    ]),
    [`${codexSession}/b.jsonl`]: jsonl([
      meta(worktree, { subagent: { parent: 'fixture' } }),
      modern('child', 'Child work'),
      legacy('Legacy child work'),
    ]),
    [`${codexSession}/c.jsonl`]: jsonl([
      meta(`${worktree}-other`),
      modern('other', 'Other worktree'),
    ]),
  });
  expect(transcript).toBe(
    `Use blue for the header.${separator}Keep the footer.`,
  );
});

it('keeps Codex user input after more than two megabytes of unrelated events', async () => {
  const noise = {
    type: 'event_msg',
    payload: { type: 'agent_message', message: 'x'.repeat(240000) },
  };
  const transcript = await readTranscript({
    [`${codexSession}/session.jsonl`]: jsonl([
      meta(worktree),
      ...Array.from({ length: 10 }, () => noise),
      legacy('Use blue for the header.'),
      modern('follow-up', 'Keep the footer.'),
    ]),
  });
  expect(transcript).toBe(
    `Use blue for the header.${separator}Keep the footer.`,
  );
});

it('combines matching legacy and modern records once while keeping requests repeated in separate Codex turns', async () => {
  const text = 'Use blue for the header.';
  const transcript = await readTranscript({
    [`${codexSession}/session.jsonl`]: jsonl([
      meta(worktree),
      modern('first', text),
      { type: 'event_msg', payload: { type: 'token_count' } },
      legacy(text),
      {
        type: 'event_msg',
        payload: { type: 'task_started', turn_id: 'second' },
      },
      legacy(text),
      {
        type: 'event_msg',
        payload: { type: 'task_started', turn_id: 'third' },
      },
      modern('third', text),
      legacy('Keep the footer.'),
      modern('follow-up', 'Keep the footer.'),
    ]),
  });
  expect(transcript).toBe(
    [text, text, text, 'Keep the footer.'].join(separator),
  );
});

it('preserves the line, message and transcript limits and skips malformed or missing transcripts', async () => {
  const messages = Array.from({ length: 20 }, () => legacy('x'.repeat(6500)));
  const transcript = await readTranscript({
    [`${codexSession}/session.jsonl`]: `{\n{}\n${jsonl([
      meta(worktree),
      legacy('y'.repeat(256000)),
      ...messages,
    ])}`,
  });
  expect(transcript).toBe(
    Array.from({ length: 7 }, () => 'x'.repeat(6000))
      .join(separator)
      .slice(0, 40000),
  );
  expect(await readTranscript({})).toBe('');
});

it('reads only the selected profile’s coding conversation for the same worktree', async () => {
  const message = (content: string) =>
    jsonl([{ type: 'user', cwd: worktree, message: { content } }]);
  expect(
    await readTranscript(
      {
        [claudeSession]: message('Personal conversation'),
        '.claude-work/projects/-repo-worktree/session.jsonl':
          message('Work conversation'),
      },
      { provider: 'claude', home: '~/.claude-work' },
    ),
  ).toBe('Work conversation');
});
