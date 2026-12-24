import { join } from 'node:path';
import { mkdir, rm } from 'node:fs/promises';
import { fixtureScreenshot } from '@porcelain/server/kit/fixture-screenshot';
import {
  scriptedWalkthroughs,
  walkthroughDraft,
} from '@porcelain/server/kit/walkthrough-fixture';
import { worktreeSession } from './walkthrough-conversations.ts';
import type { World } from './world.ts';

export async function walkthroughStepsFixture(world: World): Promise<string> {
  const session = await worktreeSession(world, (worktrees) => worktrees[0]);
  await mkdir(join(session.repository, 'src'), { recursive: true });
  await session.writeFile('src/legacy.ts', 'export const legacy = true;\n');
  await session.writeFile('src/obsolete.ts', 'export const obsolete = true;\n');
  const kept = Array.from({ length: 80 }, (_, line) => `Kept ${line + 1}\n`);
  const dropped = Array.from(
    { length: 80 },
    (_, line) => `Dropped ${line + 1}\n`,
  );
  await session.writeFile('src/drafts.ts', [...kept, ...dropped].join(''));
  await session.git('add', 'src/legacy.ts', 'src/obsolete.ts', 'src/drafts.ts');
  await session.git('commit', '-m', 'Add the old helpers');
  await session.git('branch', 'walkthrough-steps-base');
  await session.writeFile(
    'src/search.ts',
    'export function findNotes(notes: readonly string[], query: string) {\n  return notes.filter((note) => note.includes(query));\n}\n',
  );
  await session.writeFile(
    'src/results.ts',
    'export function resultLabel(count: number) {\n  return `${count} notes found`;\n}\n',
  );
  await session.writeFile(
    'src/labels.ts',
    "export const EMPTY_LABEL = 'No notes yet';\n",
  );
  await rm(join(session.repository, 'src/legacy.ts'));
  await session.git(
    'add',
    'src/search.ts',
    'src/results.ts',
    'src/labels.ts',
    'src/legacy.ts',
  );
  await session.git('commit', '-m', 'Search notes and count them');
  await rm(join(session.repository, 'src/obsolete.ts'));
  await session.writeFile('src/drafts.ts', kept.join(''));
  await session.git('add', 'src/drafts.ts');
  await rm(join(session.repository, 'src/drafts.ts'));
  await mkdir(join(session.repository, 'notes'), { recursive: true });
  await session.writeFile('notes/scratch.md', 'A scratch note.\n');
  const writer = await scriptedWalkthroughs(
    session,
    world.server.manifestPath,
    {
      answer: 'Noted.',
      costUsd: 0,
      failurePath: join(session.projectHome, 'steps-failure'),
      postsPath: join(session.projectHome, 'steps-posts'),
    },
  );
  const run = await writer.write(
    walkthroughDraft('Find notes by title', [
      {
        title: 'Choose the empty search behavior',
        summary: 'An empty query currently returns every note.',
        attention: {
          kind: 'behavior',
          note: 'Showing all notes makes browsing easy.',
          decision: {
            question: 'Should an empty search show every note?',
            options: [
              {
                label: 'Show all notes',
                effect: 'Browsing works immediately.',
                implemented: true,
              },
              {
                label: 'Show no notes',
                effect: 'The first view stays quiet.',
                implemented: false,
              },
            ],
          },
        },
        excerpts: [
          {
            path: 'src/search.ts',
            side: 'new',
            start: 1,
            end: 3,
            caption: 'An empty string matches every title.',
            notes: [
              {
                line: 2,
                title: 'Accents still count',
                body: 'Searching “cafe” does not find “café”.',
              },
            ],
          },
          {
            path: 'src/labels.ts',
            side: 'new',
            start: 1,
            end: 1,
            caption: 'An empty list gets its own words.',
            notes: [],
          },
        ],
      },
      {
        title: 'Describe the result count',
        summary: 'The label lives apart from matching.',
        files: [
          {
            note: 'Formats the number of matching notes.',
            paths: ['src/results.ts'],
          },
        ],
      },
      {
        title: 'Retire the old helpers',
        summary: 'Both helpers had no callers left.',
        files: [
          {
            note: 'Removed, with no callers left.',
            paths: ['src/legacy.ts', 'src/obsolete.ts', 'src/drafts.ts'],
          },
          { note: 'A new note.', paths: ['notes/scratch.md'] },
        ],
      },
      {
        title: 'Keep the module small',
        summary: 'Nothing else changed.',
      },
    ]),
    { base: 'refs/heads/walkthrough-steps-base' },
  );
  await writer.attachEvidence(run.id, 2, [
    {
      id: 'steps-before',
      mediaType: 'image/png',
      caption: 'Results without a count',
      bytes: fixtureScreenshot([113, 113, 122]),
    },
    {
      id: 'steps-after',
      mediaType: 'image/png',
      caption: 'Results with “3 notes found”',
      bytes: fixtureScreenshot([37, 99, 235]),
    },
  ]);
  return run.headOid;
}
