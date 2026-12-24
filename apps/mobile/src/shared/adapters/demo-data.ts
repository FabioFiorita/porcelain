import { Redacted } from 'effect';
import type { Remote } from '@porcelain/client/access/rules';
import type { ReadInventoryResponse } from '@porcelain/contracts/projects';
import type {
  ReadChangesResponse,
  ListCommitsResponse,
} from '@porcelain/contracts/changes';
import type { readWalkthroughResponseSchema } from '@porcelain/contracts/walkthroughs';

export const demoRemote: Remote = {
  environmentId: '83d90de8-793b-4f8c-ae11-b091581c9537',
  name: 'Demo computer',
  address: 'https://demo.porcelain.invalid',
  credential: Redacted.make('local-demo'),
  deviceId: 'porcelain-demo',
};
export const demoProjectId = 'f5dd81bf-c039-4345-927a-e55315a50029';
export const demoWorktreeId = '9e939510f914ca5886ccab463c94166f';
export const demoHead = 'e22435de9cff23ef30669b7a675c3b190e9175c4';
export const demoBase = '321b205b21462d3d19e0e1928afd29ec73a5ab98';
export const demoFingerprint = 'c'.repeat(64);
export const demoTime = '2026-01-01T12:00:00.000Z';
export const demoBranch = 'feat/welcome-message';
export const demoBranchRef = `refs/heads/${demoBranch}`;
export const demoBaseRef = 'refs/heads/main';
export const demoFiles: Readonly<Record<string, string>> = {
  'README.md':
    '# Hello Garden\n\nA small example project for exploring Porcelain.\n\nOpen the Walkthrough to understand the change, read the diff, or explore the file history.\nAll demo data stays on this device.\n',
  'src/welcome.ts':
    'export function welcome(name: string) {\n  const trimmed = name.trim();\n  return `Hello, ${trimmed || "friend"}!`;\n}\n',
  'src/welcome.test.ts':
    'import { expect, test } from "vitest";\nimport { welcome } from "./welcome";\n\ntest("greets visitors without a name", () => {\n  expect(welcome("  ")).toBe("Hello, friend!");\n});\n',
};
export const demoOldText =
  'export function welcome(name: string) {\n  return `Hello, ${name}!`;\n}\n';
export const demoPatch =
  'diff --git a/src/welcome.ts b/src/welcome.ts\n--- a/src/welcome.ts\n+++ b/src/welcome.ts\n@@ -1,3 +1,4 @@\n export function welcome(name: string) {\n-  return `Hello, ${name}!`;\n+  const trimmed = name.trim();\n+  return `Hello, ${trimmed || "friend"}!`;\n }\n';
const demoTestPatch =
  'diff --git a/src/welcome.test.ts b/src/welcome.test.ts\n--- /dev/null\n+++ b/src/welcome.test.ts\n@@ -0,0 +1,6 @@\n+import { expect, test } from "vitest";\n+import { welcome } from "./welcome";\n+\n+test("greets visitors without a name", () => {\n+  expect(welcome("  ")).toBe("Hello, friend!");\n+});\n';
export const demoInventory: ReadInventoryResponse = {
  environmentId: demoRemote.environmentId,
  environment: { name: demoRemote.name, custom: true, icon: 'laptop' },
  projects: [
    {
      id: demoProjectId,
      name: 'Hello Garden',
      available: true,
      worktrees: [
        {
          id: demoWorktreeId,
          path: '/demo/hello-garden',
          main: true,
          branch: demoBranch,
          available: true,
          headCommittedAt: demoTime,
          walkthroughTitle: 'A warmer welcome for every visitor',
        },
      ],
    },
  ],
};
export const demoChanges: ReadChangesResponse = {
  environmentId: demoRemote.environmentId,
  worktreeId: demoWorktreeId,
  statusToken: demoFingerprint,
  headOid: demoHead,
  inProgress: undefined,
  mergeHeadOid: undefined,
  branch: { name: demoBranch, upstream: undefined, ahead: 0, behind: 0 },
  changes: [
    {
      path: 'src/welcome.ts',
      fingerprint: demoFingerprint,
      comparisons: [
        {
          scope: 'unstaged',
          kind: 'modified',
          oldPath: 'src/welcome.ts',
          newPath: 'src/welcome.ts',
          oldMode: '100644',
          newMode: '100644',
          oldOid: demoBase,
          newOid: undefined,
          supported: true,
        },
      ],
    },
  ],
};
export const demoCommits: ListCommitsResponse = {
  snapshot: {
    tipOid: demoHead,
    head: { kind: 'attached', ref: demoBranchRef },
  },
  commits: [
    {
      oid: demoHead,
      parentOids: [demoBase],
      author: { name: 'Garden team', timestamp: demoTime },
      subject: 'Add a welcome message',
      subjectTruncated: false,
      body: undefined,
      bodyTruncated: false,
      refs: [
        { kind: 'head', name: 'HEAD' },
        { kind: 'local-branch', name: demoBranch },
      ],
    },
    {
      oid: demoBase,
      parentOids: [],
      author: { name: 'Garden team', timestamp: '2025-12-31T12:00:00.000Z' },
      subject: 'Plant the first seed',
      subjectTruncated: false,
      body: undefined,
      bodyTruncated: false,
      refs: [{ kind: 'local-branch', name: 'main' }],
    },
  ],
  nextAfter: undefined,
  tip: demoHead,
  boundary: undefined,
  restarted: false,
};
export const demoWalkthrough: NonNullable<
  (typeof readWalkthroughResponseSchema.Type)['walkthrough']
> = {
  id: 'demo-welcome',
  pullRequestNumber: undefined,
  sessionId: undefined,
  projectId: demoProjectId,
  worktreeId: demoWorktreeId,
  baseOid: demoBase,
  headOid: demoHead,
  contentTreeOid: demoHead,
  baseRef: 'main',
  includesUncommitted: true,
  branch: demoBranch,
  writer: { provider: 'codex', model: 'sample', effort: 'medium' },
  createdAt: demoTime,
  state: {
    status: 'ready',
    writtenAt: demoTime,
    durationMs: 0,
    costUsd: undefined,
    content: {
      version: 2 as const,
      title: 'A warmer welcome for every visitor',
      summary:
        'Greetings now ignore stray spaces, and visitors without a name are welcomed as “friend”. This is a bundled example; no agent or computer is connected.',
      facts: [],
      stops: [
        {
          title: 'Choose the fallback greeting',
          summary: 'A blank name used to print an empty greeting.',
          attention: {
            kind: 'behavior',
            note: 'Every visitor without a name reads this word.',
            decision: {
              question: 'Does “friend” fit the voice of the product?',
              options: [
                {
                  label: 'Keep “friend”',
                  effect: 'Warm and personal.',
                  implemented: true,
                },
                {
                  label: 'Use “there”',
                  effect: 'Neutral and short.',
                  implemented: false,
                },
              ],
            },
          },
          pictures: [],
          excerpts: [
            {
              path: 'src/welcome.ts',
              side: 'new',
              start: 1,
              end: 4,
              caption: '',
              notes: [
                {
                  line: 3,
                  title: 'Blank, not missing',
                  body: 'A name made only of spaces also becomes “friend”.',
                },
              ],
              patch: demoPatch,
            },
          ],
          files: [],
        },
        {
          title: 'Check the blank name',
          summary: 'The test sends only spaces, the case that used to break.',
          pictures: [],
          excerpts: [
            {
              path: 'src/welcome.test.ts',
              side: 'new',
              start: 4,
              end: 6,
              caption: '',
              notes: [],
              patch: demoTestPatch,
            },
          ],
          files: [
            { note: 'The project’s introduction.', paths: ['README.md'] },
          ],
        },
      ],
    },
  },
};
