import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import { FROM_PORCELAIN } from '@porcelain/walkthroughs/rules';
import { TranscriptReader } from '@porcelain/walkthroughs/ports';
import { filesystemTranscriptReaderLayer } from './filesystem-transcript-reader.ts';

const worktree = '/repo/worktree';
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
        return yield* reader.read(
          {
            worktreePath: worktree,
            branch: 'feat/header',
            pullRequest: { owner: 'acme', repo: 'shop', number: 71 },
          },
          profile,
        );
      }).pipe(Effect.provide(filesystemTranscriptReaderLayer(home, {}))),
    );
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

const texts = (messages: Awaited<ReturnType<typeof readTranscript>>) =>
  messages.map((message) => message.text);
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

it("leaves out the conversations Porcelain's own writer had", async () => {
  const user = (text: string) => ({
    type: 'user',
    cwd: worktree,
    message: { content: text },
  });
  const asked = `${FROM_PORCELAIN}\n\nWrite about #71.`;
  const transcript = await readTranscript({
    [claudeSession]: jsonl([
      user(asked),
      { type: 'assistant', message: { content: 'Written for #71.' } },
    ]),
    '.claude/projects/-repo-worktree/own.jsonl': jsonl([user('Keep it small')]),
    [`${codexSession}/writer.jsonl`]: jsonl([meta(worktree), legacy(asked)]),
    [`${codexSession}/own.jsonl`]: jsonl([meta(worktree), legacy('And fast')]),
  });
  expect(texts(transcript)).toEqual(['Keep it small', 'And fast']);
});

it('skips sidechains, meta, tool results and session scaffolding in a worktree conversation', async () => {
  const entry = {
    type: 'user',
    cwd: worktree,
    message: { content: 'Keep it simple' },
  };
  const transcript = await readTranscript({
    [claudeSession]: jsonl([
      entry,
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
  expect(texts(transcript)).toEqual(['Keep it simple']);
});

it('tells the developer from another agent in Codex conversations of the exact worktree', async () => {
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
  expect(transcript.map(({ speaker, text }) => [speaker, text])).toEqual([
    ['developer', 'Use blue for the header.'],
    ['brief', 'Paint it green.'],
    ['developer', 'Keep the footer.'],
  ]);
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
  expect(texts(transcript)).toEqual([
    'Use blue for the header.',
    'Keep the footer.',
  ]);
});

it('keeps a request once however many records and turns repeat it', async () => {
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
  expect(texts(transcript)).toEqual([text, 'Keep the footer.']);
});

it('stays within its budget, cuts long messages and skips malformed or missing conversations', async () => {
  const messages = Array.from({ length: 20 }, (_, index) =>
    legacy(`${index} ${'x'.repeat(6500)}`),
  );
  const transcript = await readTranscript({
    [`${codexSession}/session.jsonl`]: `{\n{}\n${jsonl([meta(worktree), ...messages])}`,
  });
  const lengths = transcript.map((message) => message.text.length);
  expect(Math.max(...lengths)).toBe(6001);
  expect(lengths.reduce((sum, length) => sum + length, 0)).toBeLessThanOrEqual(
    60_000,
  );
  expect(await readTranscript({})).toEqual([]);
});

const said = (type: 'user' | 'assistant', content: string, minute: number) => ({
  type,
  cwd: '/repo/main',
  timestamp: `2026-01-01T10:${minute}:00.000Z`,
  message: { content: [{ type: 'text', text: content }] },
});

it('finds the pull request in conversations held elsewhere and never credits an agent’s words to the developer', async () => {
  const transcript = await readTranscript({
    '.claude/projects/-repo-main/orchestrator.jsonl': jsonl([
      said('user', 'Plan the week', 10),
      said('assistant', 'Should the header stay blue?', 11),
      said(
        'user',
        '[assistant-quote-1]\n\n<assistant_citations>\n[{"id":"assistant-quote-1","citation":{"text":"stay blue?","comment":"Yes, blue. https://github.com/acme/shop/pull/71"}}]\n</assistant_citations>',
        12,
      ),
      said('assistant', 'Merged #710.', 13),
      said('user', 'Good', 14),
      said(
        'user',
        '[T3 Code: scheduled task "x" sent this prompt, not the user typing in this chat.]\n\nCheck #71 again',
        15,
      ),
      said('assistant', '#71 is ready to merge.', 16),
      {
        type: 'attachment',
        timestamp: '2026-01-01T10:17:00.000Z',
        attachment: {
          type: 'queued_command',
          commandMode: 'prompt',
          prompt: 'Hold it until Monday',
        },
      },
    ]),
    '.claude/projects/-repo-main/unrelated.jsonl': jsonl([
      said('user', 'Fix #71 on feat/header in another repository', 10),
      said('assistant', 'https://github.com/acme/shop/pull/710', 11),
    ]),
  });
  expect(transcript.map(({ speaker, text }) => [speaker, text])).toEqual([
    ['agent', 'Should the header stay blue?'],
    [
      'developer',
      "(about the agent's words “stay blue?”) Yes, blue. https://github.com/acme/shop/pull/71",
    ],
    ['brief', 'Check #71 again'],
    ['agent', '#71 is ready to merge.'],
    ['developer', 'Hold it until Monday'],
  ]);
});

it('reads only the selected profile’s coding conversation for the same worktree', async () => {
  const message = (content: string) =>
    jsonl([{ type: 'user', cwd: worktree, message: { content } }]);
  expect(
    texts(
      await readTranscript(
        {
          [claudeSession]: message('Personal conversation'),
          '.claude-work/projects/-repo-worktree/session.jsonl':
            message('Work conversation'),
        },
        { provider: 'claude', home: '~/.claude-work' },
      ),
    ),
  ).toEqual(['Work conversation']);
});
