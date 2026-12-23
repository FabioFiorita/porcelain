import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  captureWalkthroughFixture,
  seedStoredWalkthroughs,
} from './walkthrough-fixture.ts';
import { fixtureScreenshot } from './fixture-screenshot.ts';
import type {
  EvidenceAsset,
  WalkthroughContent,
  WalkthroughDraft,
} from '@porcelain/walkthroughs/models';

const execute = promisify(execFile);

export const sampleWalkthroughCommits: readonly {
  readonly path: string;
  readonly text: string;
  readonly message: string;
}[] = [
  {
    path: 'src/search.ts',
    text: 'export function findNotes(notes: readonly string[], query: string) {\n  return notes.filter((note) => note.toLowerCase().includes(query.toLowerCase()));\n}\n',
    message: 'Search notes by title',
  },
  {
    path: 'src/results.ts',
    text: 'export function resultLabel(count: number) {\n  return `${count} notes found`;\n}\n',
    message: 'Describe the search results',
  },
  {
    path: 'src/search-view.ts',
    text: "import { findNotes } from './search';\nimport { resultLabel } from './results';\n\nexport function renderSearch(notes: readonly string[], query: string) {\n  const matches = findNotes(notes, query);\n  return { heading: resultLabel(matches.length), items: matches };\n}\n",
    message: 'Show the search results',
  },
];

export async function prepareWalkthroughSample(
  repository: string,
): Promise<void> {
  await execute('git', ['switch', '-c', 'feature/note-search'], {
    cwd: repository,
  });
  await mkdir(join(repository, 'src'), { recursive: true });
  for (const commit of sampleWalkthroughCommits) {
    await writeFile(join(repository, commit.path), commit.text);
    await execute('git', ['add', commit.path], { cwd: repository });
    await execute('git', ['commit', '-m', commit.message], {
      cwd: repository,
    });
  }
}

export const sampleWalkthroughDraft: WalkthroughDraft = {
  title: 'Find notes by title',
  summary:
    'People can type part of a title and see the matching notes, with a count above them.',
  stops: [
    {
      title: 'Titles are matched in any case',
      summary:
        'Finding a note used to mean scrolling the whole list. `findNotes` now keeps the notes whose title holds the words.',
      attention: {
        kind: 'product',
        note: 'Every title contains an empty text, so an empty search keeps the full list.',
        decision: {
          question: 'Should an empty search show every note?',
          options: [
            {
              label: 'Show all notes',
              effect: 'Browsing works before anything is typed.',
              implemented: true,
            },
            {
              label: 'Show no notes',
              effect: 'The first view stays quiet until someone types.',
              implemented: false,
            },
          ],
        },
      },
      pictures: [],
      excerpts: [
        {
          path: 'src/search.ts',
          side: 'new',
          start: 1,
          end: 3,
          caption: 'The only place that decides what matches',
          notes: [
            {
              line: 2,
              title: 'Accents still count',
              body: 'Searching “cafe” does not find “café”.',
            },
          ],
        },
      ],
      files: [],
    },
    {
      title: 'The page counts the matches',
      summary:
        'A heading now says how many notes matched, above the list itself.',
      attention: null,
      pictures: [
        {
          assetId: 'sample-before',
          label: 'Before',
          shows: 'The search results without a count',
        },
        {
          assetId: 'sample-after',
          label: 'After',
          shows: 'The search results with “3 notes found”',
        },
      ],
      excerpts: [
        {
          path: 'src/search-view.ts',
          side: 'new',
          start: 4,
          end: 7,
          caption: 'Matching and wording stay apart',
          notes: [],
        },
      ],
      files: [
        { note: 'The wording of the count', paths: ['src/results.ts'] },
        { note: 'Introduces the sample', paths: ['README.md'] },
      ],
    },
  ],
};

function addedLines(path: string, start: number, end: number): string {
  const text = sampleWalkthroughCommits.find((file) => file.path === path);
  const lines = text?.text.split('\n').slice(start - 1, end) ?? [];
  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +${start},${lines.length} @@`,
    ...lines.map((line) => `+${line}`),
    '',
  ].join('\n');
}

const sampleContent: WalkthroughContent = {
  ...sampleWalkthroughDraft,
  version: 2,
  facts: [
    {
      title: 'Already inside #12',
      text: '#12 is “Search inside notes”. Merging that one brings all of this in too.',
    },
  ],
  stops: sampleWalkthroughDraft.stops.map(({ attention, ...stop }) => ({
    ...stop,
    ...(attention && {
      attention: { ...attention, decision: attention.decision ?? undefined },
    }),
    excerpts: stop.excerpts.map((excerpt) => ({
      ...excerpt,
      patch: addedLines(excerpt.path, excerpt.start, excerpt.end),
    })),
  })),
};

export async function seedWalkthroughSample(
  directory: string,
  repository: string,
  ids: { projectId: string; worktreeId: string },
): Promise<void> {
  const git = async (ref: string) =>
    (
      await execute('git', ['rev-parse', ref], { cwd: repository })
    ).stdout.trim();
  const baseOid = await git('main');
  const headOid = await git('HEAD');
  const snapshot = await captureWalkthroughFixture(repository, baseOid);
  const now = '2026-11-10T00:00:00.000Z';
  const runId = 'sample-walkthrough';
  const assets: EvidenceAsset[] = [
    {
      id: 'sample-before',
      mediaType: 'image/png',
      caption: 'The search results without a count',
      bytes: fixtureScreenshot([113, 113, 122]),
    },
    {
      id: 'sample-after',
      mediaType: 'image/png',
      caption: 'The search results with “3 notes found”',
      bytes: fixtureScreenshot([37, 99, 235]),
    },
  ];
  seedStoredWalkthroughs(directory, {
    assets: assets.map((asset) => ({ ...asset, runId })),
    jobs: [
      {
        worktreePath: repository,
        patch: snapshot.patch,
        files: [
          { path: 'README.md', hunks: [] },
          ...sampleWalkthroughCommits.map(({ path }) => ({ path, hunks: [] })),
        ],
        run: {
          ...ids,
          id: runId,
          branch: 'feature/note-search',
          baseOid,
          baseRef: 'refs/heads/main',
          contentTreeOid: snapshot.treeOid,
          includesUncommitted: snapshot.treeOid !== snapshot.headTreeOid,
          headOid,
          writer: {
            provider: 'claude',
            model: 'synthetic-sample',
            effort: 'medium',
          },
          createdAt: now,
          state: {
            status: 'ready',
            writtenAt: now,
            durationMs: 0,
            content: sampleContent,
          },
        },
      },
    ],
  });
}
