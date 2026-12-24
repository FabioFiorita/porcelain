import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Result, Schema } from 'effect';
import { frontmatter, markdown, markdownLinkProblems } from './feature-maps.ts';

export const rootInstructionBudget = 6500;
const skillsFolder = '.agents/skills';
const featureFolder = /^\.agents\/skills\/[^/]+\/features\//;
const rootFiles = [
  'AGENTS.md',
  'README.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
];
const repositoryPath =
  /^(?:apps|packages|scripts|architecture|ci|\.agents|\.github)\/[\w@.[\]()$/-]*$/;
const testFolders = [
  'apps',
  'packages',
  'scripts',
  'architecture',
  'ci',
  '.agents',
];
const testName = /\.(?:spec|test|e2e|integration)\.tsx?$/;
const testFile =
  /(?<![\w<>{}*$./-])[\w./-]*\w\.(?:spec|test|e2e|integration)\.tsx?\b/g;
const pnpmBuiltins = new Set([
  'add',
  'dlx',
  'exec',
  'install',
  'i',
  'remove',
  'run',
  'store',
  'up',
  'update',
  'why',
]);
const manifestSchema = Schema.Struct({
  scripts: Schema.Record(Schema.String, Schema.String),
});
const skillSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(1024)),
});

const generated = ['node_modules', 'dist', 'ios', 'android', '.expo'];

function filesUnder(
  root: string,
  folder: string,
  wanted: RegExp,
  skipped: readonly string[],
): string[] {
  const absolute = join(root, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory())
      return skipped.includes(entry.name)
        ? []
        : filesUnder(root, path, wanted, skipped);
    return wanted.test(entry.name) ? [path] : [];
  });
}

export function agentTextFiles(root: string): string[] {
  return [
    ...rootFiles.filter((file) => existsSync(join(root, file))),
    ...filesUnder(root, skillsFolder, /\.md$/, ['node_modules']),
  ];
}

function pathProblems(
  root: string,
  file: string,
  code: readonly string[],
  scripts: readonly string[],
) {
  return code.flatMap((value) => {
    const command = /^pnpm ([a-z][\w:-]*)/.exec(value)?.[1];
    if (
      command !== undefined &&
      !pnpmBuiltins.has(command) &&
      !scripts.includes(command)
    )
      return [
        `${file}: \`${value}\` names no root package.json script; name an existing script because an agent that runs a missing command stops instead of checking its work`,
      ];
    const path = value.replace(/[/:]+$/, '').replace(/:\d+$/, '');
    if (
      !repositoryPath.test(path) ||
      /[*{}$<]/.test(path) ||
      existsSync(join(root, path)) ||
      existsSync(join(root, dirname(file), path))
    )
      return [];
    return [
      `${file}: \`${value}\` names a repository path that does not exist; point at the file that now owns it or delete the sentence, because prose that names a moved file teaches the old layout`,
    ];
  });
}

function testProblems(root: string, files: readonly string[]): string[] {
  const paths = testFolders.flatMap((folder) =>
    filesUnder(root, folder, testName, generated),
  );
  return files.flatMap((file) => {
    const text = readFileSync(join(root, file), 'utf8');
    const tests = new Set(text.match(testFile) ?? []);
    return [...tests]
      .filter((test) => {
        const named = `/${test.replace(/^(?:\.{1,2}\/)+/, '')}`;
        return !paths.some((path) => `/${path}`.endsWith(named));
      })
      .map(
        (test) =>
          `${file}: ${test} names a test that does not exist; name the test that now covers it or delete the mention, because an agent skips a check by hand when the text says a test performs it`,
      );
  });
}

function skillProblems(root: string, file: string): string[] {
  const parsed = Schema.decodeUnknownResult(skillSchema)(
    frontmatter(readFileSync(join(root, file), 'utf8')),
  );
  if (!Result.isSuccess(parsed))
    return [
      `${file}: a skill starts with frontmatter holding name and a description of at most 1024 characters, because harnesses list skills by that description and skip a skill without one: ${parsed.failure.message}`,
    ];
  const folder = file.split('/').at(-2);
  return parsed.success.name === folder
    ? []
    : [
        `${file}: the skill's name is "${parsed.success.name}" but its folder is "${folder}"; use the folder name, because harnesses invoke a skill by name and load it from that folder`,
      ];
}

export function agentTextProblems(root: string): string[] {
  const files = agentTextFiles(root);
  const instructions = join(root, 'AGENTS.md');
  const size = existsSync(instructions) ? statSync(instructions).size : 0;
  const scripts = Object.keys(
    Schema.decodeUnknownSync(manifestSchema)(
      JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')),
    ).scripts,
  );
  return [
    ...(size > rootInstructionBudget
      ? [
          `AGENTS.md: ${size} bytes is over the ${rootInstructionBudget}-byte budget; turn an enforceable rule into a type, lint or test and delete its prose, because every agent session loads this file whole`,
        ]
      : []),
    ...markdownLinkProblems(
      root,
      files.filter((file) => !featureFolder.test(file)),
    ),
    ...files
      .filter((file) => !featureFolder.test(file))
      .flatMap((file) =>
        pathProblems(root, file, markdown(root, file).code, scripts),
      ),
    ...testProblems(root, files),
    ...files
      .filter((file) => file.endsWith('/SKILL.md'))
      .flatMap((file) => skillProblems(root, file)),
  ];
}

if (import.meta.main) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = agentTextProblems(root);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  process.stdout.write(
    `Agent text: ${problems.length} problems in ${agentTextFiles(root).length} files.\n`,
  );
  process.exitCode = problems.length > 0 ? 1 : 0;
}
