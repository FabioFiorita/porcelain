import { Schema } from 'effect';
import { minimatch } from 'minimatch';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import { runtimeHarnessInput } from './runtime-plan.ts';

const staticTasks = [
  'typecheck',
  'lint:server',
  'lint:web',
  'format:server:check',
  'format:web:check',
  'arch:check',
  'mobile:react-compiler',
  'test:rules',
  'knip',
  'features:check',
  'agent-text:check',
  'build:marketing',
];
const suites = {
  static: staticTasks,
  unit: ['test'],
};

type Suite = keyof typeof suites;
type Workspace = {
  folder: string;
  name: string;
  scripts: Record<string, string>;
  dependencies: readonly string[];
};
const workspaceConfig = Schema.Struct({
  packages: Schema.Array(Schema.String),
});
const scriptMap = Schema.optional(Schema.Record(Schema.String, Schema.String));
const manifestConfig = Schema.fromJsonString(
  Schema.Struct({
    name: Schema.String,
    scripts: scriptMap,
    dependencies: scriptMap,
    devDependencies: scriptMap,
    optionalDependencies: scriptMap,
    peerDependencies: scriptMap,
  }),
);

const git = (args: string[], cwd: string) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 ** 2,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const readGit = (args: string[], cwd: string) => {
  try {
    return git(args, cwd);
  } catch {
    return undefined;
  }
};
const gitPaths = (output: string) => output.split('\0').filter(Boolean);
const matches = (path: string, patterns: readonly string[]) =>
  patterns.some((pattern) => minimatch(path, pattern, { dot: true }));
const verification = '.agents/skills';
const web = 'apps/web';
const testFile = /\.(?:spec|test|e2e|integration)\.tsx?$/;

function workspaces(root: string): Workspace[] {
  const workspace = Schema.decodeUnknownSync(workspaceConfig)(
    parse(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')),
  );
  return [
    'package.json',
    ...globSync(
      workspace.packages.map((path) => `${path}/package.json`),
      { cwd: root },
    ),
  ]
    .sort()
    .map((path) => {
      const manifest = Schema.decodeUnknownSync(manifestConfig)(
        readFileSync(join(root, path), 'utf8'),
      );
      return {
        folder: dirname(path),
        name: manifest.name,
        scripts: manifest.scripts ?? {},
        dependencies: [
          ...Object.keys(manifest.dependencies ?? {}),
          ...Object.keys(manifest.devDependencies ?? {}),
          ...Object.keys(manifest.optionalDependencies ?? {}),
          ...Object.keys(manifest.peerDependencies ?? {}),
        ],
      };
    });
}

function affectsDependents(path: string, workspace: Workspace): boolean {
  if (workspace.folder === verification)
    return (
      matches(path, ['*/scripts/**', 'verify-core/**', 'package.json']) &&
      !testFile.test(path)
    );
  return (
    !testFile.test(path) &&
    !path.startsWith('spec/integration/') &&
    !path.startsWith('spec/e2e/') &&
    (workspace.folder !== web || !path.startsWith('spec/'))
  );
}

export const nodeTaskInputs = {
  'test:rules': [
    '.github/workflows/**',
    'architecture/**',
    'ci/**',
    'scripts/{style,architecture,feature-maps,feature-api-routes,react-compiler,agent-text}.ts',
    '**/tsconfig*.json',
    'apps/mobile/babel.config.js',
    'apps/server/spec/kit/route-coverage.ts',
    'apps/server/src/{ports,runtime}/**',
    'packages/{access,changes,files,git-actions,projects,reviews}/src/errors/**',
    'packages/{contracts,agents,kernel}/src/**',
    'packages/process/**',
    'packages/storage/spec/kit/{native-database,repository-queries}.ts',
    'packages/storage/scripts/native-migration-history.ts',
    'packages/git/src/shared/errors/**',
    'packages/effects/src/worktree-lease.ts',
    'packages/{changes,projects}/src/models/**',
    'packages/reviews/src/{models,ports,rules,services}/**',
    'packages/client/src/features/{access,projects}/store.ts',
    'packages/client/src/features/{access,git-actions}/store/**',
    'packages/client/src/features/{access,git-actions,live,projects}/ports/**',
    'packages/client/src/features/{access/rules,persistence}/**',
    'packages/client/src/shared/api/**',
  ],
  'mobile:react-compiler': [
    'apps/mobile/src/**',
    'apps/mobile/babel.config.js',
    'scripts/react-compiler.ts',
  ],
} as const;

function rootInput(task: string, path: string): boolean {
  switch (task) {
    case 'test:rules':
      return (
        runtimeHarnessInput(path) ||
        (matches(path, nodeTaskInputs[task]) &&
          (!path.startsWith('packages/') || !testFile.test(path)))
      );
    case 'mobile:react-compiler':
      return matches(path, nodeTaskInputs[task]);
    case 'build:marketing':
      return matches(path, [
        'apps/marketing/**',
        'packages/{client,contracts,theme}/src/**',
        'apps/web/public/icon-512.png',
      ]);
    default:
      return true;
  }
}

function packageInput(
  task: string,
  workspace: Workspace,
  path: string,
): boolean {
  const folder = workspace.folder;
  if (task === 'typecheck' && path === 'tsconfig.json') return true;
  if (task === 'test' && path === 'vitest.config.ts') return true;
  if (
    folder === 'apps/desktop' &&
    task === 'test' &&
    matches(path, [
      'scripts/desktop-*.ts',
      'scripts/collect-desktop-crashes.sh',
    ])
  )
    return true;
  if (folder === verification && path.startsWith('apps/web/spec/kit/'))
    return true;
  return path.startsWith(`${folder}/`);
}

export function checkPlan(
  suite: Suite,
  changed: readonly string[] | undefined,
  root = '.',
) {
  const packages = workspaces(root);
  const all =
    changed === undefined ||
    changed.some((path) =>
      matches(path, [
        '**/package.json',
        'pnpm-{workspace,lock}.yaml',
        'vite.config.ts',
        'ci/check-plan.ts',
        'architecture/duplicate-policy.ts',
        'architecture/duplicate-ceilings.json',
        '.github/workflows/ci.yml',
      ]),
    );
  const affected = new Set<string>();
  for (const workspace of packages) {
    if (workspace.folder === '.') continue;
    const prefix = `${workspace.folder}/`;
    if (
      changed?.some(
        (path) =>
          path.startsWith(prefix) &&
          affectsDependents(path.slice(prefix.length), workspace),
      )
    )
      affected.add(workspace.name);
  }
  for (let size = -1; size !== affected.size;) {
    size = affected.size;
    for (const workspace of packages)
      if (workspace.dependencies.some((name) => affected.has(name)))
        affected.add(workspace.name);
  }

  const sharedContract = changed?.some(
    (path) =>
      path.startsWith('packages/contracts/src/') && !testFile.test(path),
  );
  return suites[suite]
    .map((task) => ({
      task,
      packages: packages
        .filter((workspace) => {
          if (workspace.scripts[task] === undefined) return false;
          if (workspace.folder === '.') {
            if (suite === 'unit') return false;
            return (
              all ||
              sharedContract ||
              (task === 'test:rules' && affected.has('@porcelain/storage')) ||
              changed?.some((path) => rootInput(task, path))
            );
          }
          if (
            all ||
            sharedContract ||
            changed?.some((path) => packageInput(task, workspace, path))
          )
            return true;
          return workspace.dependencies.some((name) => affected.has(name));
        })
        .map(({ folder, name }) => ({
          name,
          id: `${folder === '.' ? '//' : name}#${task}`,
        })),
    }))
    .filter(({ packages }) => packages.length > 0);
}

export function unitTestArgs(plan: ReturnType<typeof checkPlan>, root = '.') {
  if (plan.length === 0) return undefined;
  const scripts = new Map(
    workspaces(root).map(({ name, scripts }) => [name, scripts.test ?? '']),
  );
  const projects = plan
    .flatMap(({ packages }) => packages)
    .flatMap(({ name }) => {
      const named = [
        ...(scripts.get(name) ?? '').matchAll(/--project\s+(\S+)/g),
      ].flatMap((match) => match[1] ?? []);
      if (named.length === 0)
        throw new Error(
          `${name} has a test script that names no Vitest project. Run its tests with --project so check:unit can select them.`,
        );
      return named;
    });
  return [
    'test',
    'run',
    ...projects.flatMap((project) => ['--project', project]),
  ];
}

type Selection = {
  ci?: boolean;
  all?: boolean;
  base?: string;
  head?: string;
};

function comparison(root: string, base: string | undefined, head: string) {
  if (!base) return undefined;
  const changed = readGit(
    ['diff', '--no-renames', '--name-only', '-z', base, head, '--'],
    root,
  );
  if (changed === undefined)
    process.stderr.write(
      'Could not read the comparison commits. Running the full check plan.\n',
    );
  return changed === undefined ? undefined : gitPaths(changed);
}

function branchStart(root: string) {
  if (readGit(['branch', '--show-current'], root)?.trim() === 'main') {
    process.stderr.write('On main. Running the full check plan.\n');
    return undefined;
  }
  const target = ['origin/main', 'main'].find(
    (ref) =>
      readGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], root) !==
      undefined,
  );
  const start = target && readGit(['merge-base', 'HEAD', target], root);
  if (!start)
    process.stderr.write(
      'Could not find where this branch left main. Running the full check plan.\n',
    );
  return start?.trim();
}

function workingTree(root: string, base: string | undefined) {
  const start = base ?? branchStart(root);
  if (!start) return undefined;
  const tracked = readGit(
    ['diff', '--no-renames', '--name-only', '-z', start, '--'],
    root,
  );
  const untracked = readGit(
    ['ls-files', '--others', '--exclude-standard', '-z'],
    root,
  );
  if (tracked === undefined || untracked === undefined) {
    process.stderr.write(
      'Could not read the working tree changes. Running the full check plan.\n',
    );
    return undefined;
  }
  return [...new Set([...gitPaths(tracked), ...gitPaths(untracked)])].sort();
}

export function changedPaths(
  root: string,
  { ci, all, base, head }: Selection,
  env: Record<string, string | undefined> = process.env,
) {
  if (all) return undefined;
  const start =
    base ?? (ci && env.RELEASE_LANE !== 'true' ? env.DIFF_BASE : undefined);
  for (const ref of [start, head]) {
    if (ref !== undefined && ref !== 'HEAD' && !/^[0-9a-f]{40}$/.test(ref))
      throw new Error('Check comparisons require a full commit SHA or HEAD');
  }
  if (ci || head !== undefined) return comparison(root, start, head ?? 'HEAD');
  return workingTree(root, start);
}

if (import.meta.main) {
  const {
    positionals: [suite],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      ci: { type: 'boolean' },
      all: { type: 'boolean' },
      list: { type: 'boolean' },
      base: { type: 'string' },
      head: { type: 'string' },
    },
  });
  if (suite !== 'static' && suite !== 'unit')
    throw new Error(
      'Usage: node ci/check-plan.ts static|unit [--ci] [--all] [--list]',
    );
  const root = process.cwd();
  const changed = changedPaths(root, values);
  const plan = checkPlan(suite, changed, root);
  if (!values.ci && changed !== undefined)
    process.stderr.write(
      `Changed files: ${changed.length}. ${plan.length === 0 ? 'Nothing to check' : 'Checking what they affect'}. Pass --all to check everything.\n`,
    );
  if (values.list) {
    console.log(
      JSON.stringify(
        plan.flatMap(({ packages }) => packages.map(({ id }) => id)).sort(),
        null,
        2,
      ),
    );
  } else if (suite === 'unit') {
    const args = unitTestArgs(plan, root);
    if (args) {
      const result = spawnSync('vp', args, { stdio: 'inherit' });
      if (result.error) throw result.error;
      if (result.status !== 0) process.exitCode = 1;
    }
  } else {
    const remaining = plan.values();
    const worker = async () => {
      for (const { task, packages } of remaining) {
        const child = spawn('vp', [
          'run',
          '--fail-if-no-match',
          '--concurrency-limit',
          '2',
          ...packages.flatMap(({ name }) => ['--filter', name]),
          task,
        ]);
        const output: Buffer[] = [];
        const collect = (chunk: Buffer) => output.push(chunk);
        child.stdout.on('data', collect);
        child.stderr.on('data', collect);
        await once(child, 'close');
        const status = child.exitCode;
        process.stdout.write(
          `\n${task} (${status === 0 ? 'passed' : 'failed'})\n`,
        );
        process.stdout.write(Buffer.concat(output));
        if (status !== 0) process.exitCode = 1;
      }
    };
    await Promise.all([worker(), worker()]);
  }
}
