import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const LARGE_REPOSITORY = {
  historyCommits: 2000,
  mergeEvery: 20,
  tagEvery: 100,
  branchChanges: 300,
  dirtyTracked: 2000,
  dirtyUntracked: 500,
} as const;

const SUBJECTS = [
  'Keep the review queue ordered by the newest agent change',
  'Show the reviewer which files the walkthrough already explained',
  'Retry a dropped live connection before telling the reader',
  'Stop the file tree from expanding folders nobody opened',
  'Read the branch base once per refresh instead of per file',
];
const BODY =
  'The reader saw the previous order flicker while the server caught up.\nThis keeps the order stable and explains the tradeoff in the change.\n\nRefs: an internal tracking note that keeps the body realistic.';

function git(repository: string, args: readonly string[], input?: string) {
  return execFileSync('git', [...args], {
    cwd: repository,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    ...(input === undefined ? {} : { input }),
  }).trim();
}

function data(text: string) {
  return `data ${Buffer.byteLength(text)}\n${text}\n`;
}

function historyPath(index: number) {
  const area = String(Math.floor(index / 100)).padStart(2, '0');
  return `history/area-${area}/module-${String(index % 100).padStart(2, '0')}.ts`;
}

function moduleText(index: number, revision: number) {
  return `export const module${index} = ${revision};\n`;
}

export function seedLargeHistory(repository: string) {
  const branch = git(repository, ['symbolic-ref', 'HEAD']);
  const start = git(repository, ['rev-parse', 'HEAD']);
  const time = 1_767_225_600;
  const commands: string[] = [];
  let mark = 0;
  let tip = start;
  const commit = (
    ref: string,
    message: string,
    parents: readonly string[],
    path: string,
    content: string,
  ) => {
    mark += 1;
    commands.push(
      `commit ${ref}\nmark :${mark}\ncommitter Porcelain Benchmark <benchmark@example.invalid> ${time + mark * 60} +0000\n${data(message)}from ${parents[0]}\n${parents
        .slice(1)
        .map((parent) => `merge ${parent}\n`)
        .join('')}M 100644 inline ${path}\n${data(content)}`,
    );
    return `:${mark}`;
  };
  for (let index = 0; index < LARGE_REPOSITORY.historyCommits; index += 1) {
    const subject = `${SUBJECTS[index % SUBJECTS.length]} (${index + 1})`;
    const message = `${subject}\n\n${BODY}\n`;
    if (index > 0 && index % LARGE_REPOSITORY.mergeEvery === 0) {
      const side = commit(
        'refs/heads/benchmark-side',
        message,
        [tip],
        `side/change-${index}.ts`,
        moduleText(index, 1),
      );
      tip = commit(
        branch,
        `Merge the side change ${index + 1}\n`,
        [tip, side],
        historyPath(index),
        moduleText(index, 1),
      );
    } else
      tip = commit(
        branch,
        message,
        [tip],
        historyPath(index),
        moduleText(index, 1),
      );
    if ((index + 1) % LARGE_REPOSITORY.tagEvery === 0)
      commands.push(
        `reset refs/tags/v0.${(index + 1) / LARGE_REPOSITORY.tagEvery}.0\nfrom ${tip}\n\n`,
      );
  }
  git(repository, ['fast-import', '--quiet', '--force'], commands.join(''));
  git(repository, ['reset', '--hard', '--quiet', 'HEAD']);
  return { branch, start };
}

export async function seedLargeBranch(repository: string, base: string) {
  git(repository, ['branch', '--force', base, 'HEAD']);
  for (let index = 0; index < LARGE_REPOSITORY.branchChanges; index += 1) {
    const path = join(repository, `feature/step-${index}/change.ts`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(
      path,
      `export function step${index}(input: number) {\n  return input + ${index};\n}\n`,
    );
  }
  git(repository, ['add', '-A']);
  git(repository, [
    'commit',
    '--quiet',
    '-m',
    'Add the feature steps the walkthrough explains',
  ]);
}

export async function seedLargeChanges(repository: string) {
  for (let index = 0; index < LARGE_REPOSITORY.dirtyTracked; index += 1)
    await writeFile(join(repository, historyPath(index)), moduleText(index, 2));
  for (let index = 0; index < LARGE_REPOSITORY.dirtyUntracked; index += 1) {
    const path = join(repository, `untracked/note-${index}.md`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `# Note ${index}\n`);
  }
}
