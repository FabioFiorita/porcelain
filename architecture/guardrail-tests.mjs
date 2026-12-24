import {
  deepStrictEqual,
  match,
  ok,
  strictEqual,
  throws,
} from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  chmodSync,
  globSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parse } from 'yaml';
import { Effect } from 'effect';
import { Statement } from 'effect/sql';
import { cruise } from 'dependency-cruiser';
import extractDepcruiseOptions from 'dependency-cruiser/config-utl/extract-depcruise-options';
import { checkPlan, nodeTaskInputs } from '../ci/check-plan.ts';
import { runtimePlan } from '../ci/runtime-plan.ts';
import { readPackageBuildGraph } from '../ci/package-build-inputs.ts';
import { domainPackages } from './policy.ts';
import { typeRuleFindings } from './type-rules.ts';
import {
  clonesChangedSince,
  duplicateComparison,
  duplicateScope,
  raisedDuplicateCeiling,
  scanDuplicates,
  serverDuplicateScope,
  toolingDuplicateScope,
} from './duplicate-policy.ts';
import { selectorAppears } from './feature-selectors.ts';
import { guardrailCases } from './rule-cases.mjs';
import { checkStyle } from '../scripts/style.ts';
import { handlerCoverage } from '../apps/server/spec/kit/route-coverage.ts';
import { featureMapProblems } from '../scripts/feature-maps.ts';
import { agentTextProblems } from '../scripts/agent-text.ts';
import knip from './knip.ts';
import config from '../vite.config.ts';
import { reactCompilerProblems } from '../scripts/react-compiler.ts';
import { nativeMigrationHistoryProblems } from '../packages/storage/scripts/native-migration-history.ts';
import { withMigratedDatabase } from '../packages/storage/spec/kit/native-database.ts';
import { prepareRepositoryQueries } from '../packages/storage/spec/kit/repository-queries.ts';
import { repositoryQueries } from './repository-queries.ts';
import { captureOutput } from './capture-output.mjs';

function fixtureRoot(prefix) {
  return realpathSync(mkdtempSync(join(tmpdir(), prefix)));
}

function nativeTypeFixture(source) {
  const root = fixtureRoot('porcelain-effect-types-');
  const repository = fileURLToPath(new URL('../', import.meta.url));
  try {
    symlinkSync(
      join(repository, 'node_modules'),
      join(root, 'node_modules'),
      'dir',
    );
    writeFiles(root, {
      'package.json': '{"type":"module"}',
      'fixture.ts': Object.entries({
        __ADMISSION__: 'packages/effects/src/worktree-lease.ts',
        __LANES__: 'apps/server/src/runtime/lanes.ts',
        __REVIEW_SERVICES__: 'packages/reviews/src/services/index.ts',
        __REVIEW_MODELS__: 'packages/reviews/src/models/index.ts',
        __CLIENT_ACCESS__: 'packages/client/src/features/access/store.ts',
        __CLIENT_SESSION__:
          'packages/client/src/features/access/store/session.ts',
        __CLIENT_FACTORY__:
          'packages/client/src/features/access/ports/connection-factory.ts',
        __CLIENT_REMOTE_CONNECTIONS__:
          'packages/client/src/features/access/store/remote-connections.ts',
        __CLIENT_SELECTION__: 'packages/client/src/features/projects/store.ts',
        __CLIENT_QUEUES__: 'packages/client/src/shared/api/write-queue.ts',
        __CLIENT_OPERATIONS__:
          'packages/client/src/features/git-actions/ports/operation-store.ts',
        __PROCESS_COMMAND__: 'packages/process/src/commands/run-command.ts',
        __COMMIT_PLANNING__: 'packages/agents/src/commit-planning/index.ts',
      }).reduce(
        (text, [key, path]) => text.replaceAll(key, join(repository, path)),
        source,
      ),
      'tsconfig.json': JSON.stringify({
        extends: join(repository, 'tsconfig.json'),
        include: ['fixture.ts'],
      }),
    });
    const checked = spawnSync(
      join(repository, 'node_modules/.bin/tsc'),
      ['--pretty', 'false', '-p', join(root, 'tsconfig.json')],
      { encoding: 'utf8' },
    );
    if (checked.error) throw checked.error;
    const output = checked.stdout + checked.stderr;
    const errors = [
      ...output.matchAll(/fixture\.ts\(\d+,\d+\): error (TS\d+):/g),
    ].map((match) => match[1]);
    strictEqual(checked.status === 0, errors.length === 0, output);
    strictEqual(
      [...output.matchAll(/error TS\d+:/g)].length,
      errors.length,
      output,
    );
    return errors;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function writeFiles(root, files) {
  for (const [name, source] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
  }
}

function repositoryQueryFixture(source) {
  const root = fixtureRoot('porcelain-repository-sql-');
  try {
    symlinkSync(
      fileURLToPath(new URL('../node_modules', import.meta.url)),
      join(root, 'node_modules'),
      'dir',
    );
    writeFiles(root, {
      'package.json': '{"type":"module"}',
      'packages/storage/tsconfig.json': JSON.stringify({
        compilerOptions: {
          strict: true,
          module: 'nodenext',
          skipLibCheck: true,
        },
        include: ['src/repositories/**/*.ts'],
      }),
      'packages/storage/src/repositories/fixture.ts': [
        'import type { SqlClient, Statement } from "effect/sql";',
        'declare const sql: SqlClient.SqlClient;',
        'declare const fragment: Statement.Fragment, identifier: Statement.Identifier;',
        source,
      ].join('\n'),
    });
    const sql = Statement.make(
      Effect.die('The SQL fixture only compiles statements'),
      Statement.makeCompilerSqlite(),
      [],
      undefined,
    );
    return repositoryQueries(root, sql).map(({ text }) => text);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

async function checkMigratedRepositoryQueries() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  await withMigratedDatabase((database, sql) => {
    const queries = repositoryQueries(root, sql);
    strictEqual(
      queries.length > 0,
      true,
      'The guard must find repository queries',
    );
    const problems = prepareRepositoryQueries(database, queries);
    deepStrictEqual(problems, [], problems.join('\n\n'));
    process.stdout.write(
      `PASS repository-sql: prepared ${queries.length} queries against migrated SQLite\n`,
    );
  });
}

function typeFixture(files) {
  const root = fixtureRoot('porcelain-type-rules-');
  try {
    symlinkSync(
      fileURLToPath(new URL('../node_modules', import.meta.url)),
      join(root, 'node_modules'),
      'dir',
    );
    for (const name of [...domainPackages, 'kernel'])
      writeFiles(root, {
        [`packages/${name}/tsconfig.json`]: JSON.stringify({
          compilerOptions: {
            target: 'esnext',
            module: 'nodenext',
            noEmit: true,
          },
          include: ['src/**/*.ts'],
        }),
        [`packages/${name}/src/errors/index.ts`]: 'export {};',
        [`packages/${name}/src/models/index.ts`]: 'export {};',
        [`packages/${name}/src/ports/index.ts`]: 'export {};',
      });
    writeFiles(root, {
      'apps/server/tsconfig.json': JSON.stringify({
        compilerOptions: { target: 'esnext', module: 'nodenext', noEmit: true },
        include: ['src/**/*.ts', '../../packages/*/src/**/*.ts'],
      }),
      'apps/server/src/http/status-policy.ts': 'export const rules = [];',
      'packages/storage/src/index.ts': 'export {};',
      ...files,
    });
    return typeRuleFindings(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function featureMapFixture(entry, files, problems = featureMapProblems) {
  const root = fixtureRoot('porcelain-feature-maps-');
  try {
    writeFiles(root, { ...entry.files, ...files });
    for (const file of files === entry.invalid ? (entry.remove ?? []) : [])
      rmSync(join(root, file), { recursive: true });
    return problems(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function duplicateFixture(entry, source) {
  const root = fixtureRoot('porcelain-clone-rule-');
  try {
    writeFiles(root, { [entry.first]: source, [entry.second]: source });
    const scopes = {
      server: serverDuplicateScope,
      client: duplicateScope,
      tooling: toolingDuplicateScope,
    };
    const scope = { ...scopes[entry.scope ?? 'client'](root), ceiling: 0 };
    for (const folder of scope.sources)
      mkdirSync(join(root, folder), { recursive: true });
    const report = scanDuplicates(root, scope);
    return {
      rejected: report.exceeded,
      pairs: report.duplicates.map((clone) =>
        [
          relative(root, clone.firstFile.name),
          relative(root, clone.secondFile.name),
        ].toSorted((left, right) => left.localeCompare(right)),
      ),
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function requireSelectedInputs(paths, select, setting) {
  const omitted = paths.filter((path) => !select(path));
  deepStrictEqual(omitted, [], `Add these paths to the ${setting} input list`);
}

async function checkCiInputs(entry) {
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const manifest = JSON.parse(
    readFileSync(join(repository, 'package.json'), 'utf8'),
  );
  const options = await extractDepcruiseOptions(
    join(repository, 'architecture/dependency-cruiser.cjs'),
  );
  const trace = async (roots, owner, graphOptions = options) => {
    const { output } = await cruise(roots, graphOptions);
    const modules = output.modules.filter(
      ({ source, coreModule }) =>
        !coreModule && !source.split('/').includes('node_modules'),
    );
    const unresolved = modules
      .flatMap(({ dependencies }) => dependencies)
      .filter(
        ({ couldNotResolve, module }) =>
          couldNotResolve && /^(?:\.|@porcelain\/)/.test(module),
      );
    deepStrictEqual(
      unresolved.map(({ module }) => module),
      [],
      `${owner} has unresolved repository imports`,
    );
    const paths = modules
      .filter(({ couldNotResolve }) => !couldNotResolve)
      .map(({ source }) => source);
    for (const expected of [...roots, ...(entry.requiredImports[owner] ?? [])])
      strictEqual(
        paths.includes(expected),
        true,
        `Trace of ${owner} must include ${expected}; check dependency-cruiser exclusions`,
      );
    return paths;
  };
  const traceCommand = (command, owner) => {
    match(command, /^node \S+$/, `${owner} declares a single Node entry file`);
    return trace([command.slice('node '.length)], owner);
  };

  for (const task of Object.keys(nodeTaskInputs)) {
    const selectsTask = (path) =>
      checkPlan('static', [path], repository).some(
        ({ task: name }) => name === task,
      );
    const paths = await traceCommand(manifest.scripts[task], task);
    const setting = `${task} in ci/check-plan.ts`;
    if (task === entry.negative.task) {
      strictEqual(paths.includes(entry.negative.path), true);
      throws(
        () =>
          requireSelectedInputs(
            paths,
            (path) => path !== entry.negative.path && selectsTask(path),
            setting,
          ),
        (error) =>
          error.message.includes(setting) &&
          error.actual?.includes(entry.negative.path),
      );
    }
    requireSelectedInputs(paths, selectsTask, setting);
  }

  const workflow = parse(
    readFileSync(join(repository, '.github/workflows/ci.yml'), 'utf8'),
  );
  const packageCommands = workflow.jobs.package.steps.flatMap(
    ({ run }) => run?.trim().split('\n') ?? [],
  );
  const inputs = new Set();
  for (const command of packageCommands) {
    if (command === 'pnpm install --frozen-lockfile') {
      for (const path of [
        'package.json',
        'pnpm-lock.yaml',
        'pnpm-workspace.yaml',
      ])
        inputs.add(path);
      continue;
    }
    const packageScript = /^pnpm (?:run )?([\w:-]+)$/.exec(command)?.[1];
    if (packageScript) {
      for (const path of await traceCommand(
        manifest.scripts[packageScript],
        `package job's ${packageScript}`,
      ))
        inputs.add(path);
      continue;
    }
    const shell = /\bbash\s+(?:\.\/)?(scripts\/[\w/.-]+\.sh)(?=\s|$)/.exec(
      command,
    )?.[1];
    strictEqual(
      typeof shell,
      'string',
      `Trace this package job command in the CI input guard: ${command}`,
    );
    inputs.add(shell);
  }
  strictEqual(
    inputs.has('scripts/build-package.ts'),
    true,
    'Trace the package build entry through package.json',
  );
  strictEqual(
    inputs.has('scripts/check-package.sh'),
    true,
    'Trace the installed-package check through the workflow',
  );
  const packageBuildInputs = (await readPackageBuildGraph()).inputs;
  requireSelectedInputs(
    [...inputs],
    (path) => runtimePlan(false, [path], [], packageBuildInputs).package,
    'package job in ci/runtime-plan.ts',
  );

  const productSource = /^(?:apps|packages)\/[^/]+\/src\//;
  const runtimeOptions = {
    ...options,
    doNotFollow: { path: `node_modules|${productSource.source}` },
  };
  const browserSpecs = globSync('apps/web/spec/integration/*.test.tsx');
  for (const [suite, { roots, files = [] }] of Object.entries(
    entry.runtimeSuites,
  )) {
    const entries = roots.flatMap((pattern) => {
      const paths = globSync(pattern);
      strictEqual(paths.length > 0, true, `${suite} harness entry: ${pattern}`);
      return paths;
    });
    const traced = await trace(entries, suite, runtimeOptions);
    const paths = [
      ...traced.filter((path) => !productSource.test(path)),
      ...globSync(files),
    ];
    requireSelectedInputs(
      paths,
      (path) =>
        runtimePlan(false, [path], browserSpecs, packageBuildInputs)[suite],
      `${suite} harness in ci/runtime-plan.ts`,
    );
    requireSelectedInputs(
      paths,
      (path) =>
        checkPlan('static', [path], repository).some(
          ({ task }) => task === 'test:rules',
        ),
      `${suite} harness guard in ci/check-plan.ts`,
    );
    process.stdout.write(
      `PASS ${suite} harness: ${new Set(paths).size} inputs\n`,
    );
  }
}

async function ciSelectionFixture(entry, fixtures) {
  const root = fixtureRoot('porcelain-ci-selection-');
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const execute = promisify(execFile);
  const git = (...args) => {
    const result = spawnSync('git', args, {
      cwd: root,
      encoding: 'utf8',
    });
    if (result.error) throw result.error;
    strictEqual(result.status, 0, result.stdout + result.stderr);
    return result.stdout;
  };
  try {
    const manifests = globSync(
      [
        'apps/*/package.json',
        'packages/*/package.json',
        '.agents/skills/package.json',
        'ci/package.json',
      ],
      { cwd: repository },
    );
    for (const path of [
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'ci/check-plan.ts',
      'vite.config.ts',
      '.github/workflows/ci.yml',
      '.github/workflows/release.yml',
      ...manifests,
    ])
      writeFiles(root, {
        [path]: readFileSync(join(repository, path), 'utf8'),
      });
    writeFiles(root, entry.files);
    for (const fixture of entry.cases)
      if (fixture.source) writeFiles(root, { [fixture.path]: fixture.source });
    git('init', '--quiet');
    git('add', '.');
    git(
      '-c',
      'user.name=CI fixture',
      '-c',
      'user.email=ci-fixture@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--quiet',
      '-m',
      'Create CI selection fixture',
    );
    const base = git('rev-parse', 'HEAD').trim();
    const planner = join(repository, 'ci/check-plan.ts');
    const runtimePlanner = join(repository, 'ci/runtime-plan.ts');
    const workflow = parse(
      readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'),
    );
    match(
      workflow.jobs.affected.steps.find(({ id }) => id === 'affected').run,
      /^node ci\/runtime-plan\.ts >> "\$GITHUB_OUTPUT"$/m,
    );
    for (const fixture of fixtures) {
      const path = fixture.path && join(root, fixture.path);
      const original = path && readFileSync(path, 'utf8');
      if (path) {
        writeFileSync(path, original + '\n');
        for (const removed of fixture.remove ?? []) rmSync(join(root, removed));
        git('add', '--', fixture.path, ...(fixture.remove ?? []));
        git(
          '-c',
          'user.name=CI fixture',
          '-c',
          'user.email=ci-fixture@example.invalid',
          '-c',
          'commit.gpgsign=false',
          'commit',
          '--quiet',
          '-m',
          fixture.name,
        );
      }
      const runPlanner = (...args) =>
        execute(process.execPath, args, {
          cwd: root,
          encoding: 'utf8',
          env: {
            ...process.env,
            DIFF_BASE: base,
            RELEASE_LANE: String(fixture.release ?? false),
          },
        });
      const plan = (suite) => runPlanner(planner, suite, '--ci', '--list');
      if (fixture.unitProjects)
        deepStrictEqual(
          JSON.parse((await plan('unit')).stdout).map((id) => id.split('#')[0]),
          fixture.unitProjects,
          `${fixture.name}: affected unit projects`,
        );
      const [staticOutput, runtimeOutput] = (
        await Promise.allSettled([plan('static'), runPlanner(runtimePlanner)])
      ).map((result) => {
        if (result.status === 'rejected') throw result.reason;
        return result.value.stdout;
      });
      strictEqual(
        JSON.parse(staticOutput).includes('//#test:rules'),
        fixture.rules ?? false,
        `${fixture.name}: test:rules affected selection`,
      );
      const outputs = runtimeOutput.trim().split('\n');
      const selected = [
        'server',
        'web-integration',
        'web-e2e',
        'desktop',
        'storage',
        'package',
      ].filter((gate) => {
        const output = outputs.find((line) => line.startsWith(`${gate}=`));
        strictEqual(
          output === `${gate}=true` || output === `${gate}=false`,
          true,
          `${fixture.name}: ${gate} must be a boolean output`,
        );
        return output === `${gate}=true`;
      });
      deepStrictEqual(selected, fixture.selected, fixture.name);
      if (fixture.shards)
        strictEqual(
          outputs.find((line) => line.startsWith('shards=')),
          `shards=${JSON.stringify(fixture.shards)}`,
          `${fixture.name}: web E2E shard output`,
        );
      if (fixture.browserShards)
        strictEqual(
          outputs.find((line) => line.startsWith('browser-shards=')),
          `browser-shards=${JSON.stringify(fixture.browserShards)}`,
          `${fixture.name}: browser integration shard output`,
        );
      if (fixture.integration)
        strictEqual(
          outputs.find((line) => line.startsWith('integration=')),
          `integration=${JSON.stringify(fixture.integration)}`,
          `${fixture.name}: integration spec output`,
        );
      if (path) git('reset', '--hard', '--quiet', base);
      process.stdout.write(`PASS ci-affected-selection: ${fixture.name}\n`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

async function styleConfigFixture(entry) {
  const root = fixtureRoot('porcelain-style-config-');
  const repository = fileURLToPath(new URL('../', import.meta.url));
  const run = (command, args) => {
    const result = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
  };
  try {
    if (!entry.missingTool)
      symlinkSync(
        join(repository, 'node_modules'),
        join(root, 'node_modules'),
        'dir',
      );
    const files = {
      'package.json': '{"type":"module"}',
      'architecture/fixture.ts': 'export {};',
      ...Object.fromEntries(
        [
          'src/fixture.ts',
          'spec/fixture.ts',
          'public/first-paint.js',
          'features.ts',
          'vite.config.ts',
          'bundle-budget.ts',
          'dev-pair.ts',
          'vitest.config.ts',
          'playwright.config.ts',
        ].map((name) => [`apps/web/${name}`, 'export {};']),
      ),
      'apps/marketing/src/fixture.ts': 'export {};',
      'apps/marketing/astro.config.ts': 'export {};',
    };
    for (const name of [
      'vite.config.ts',
      'tsconfig.json',
      'apps/web/tsconfig.json',
      'apps/server/tsconfig.json',
      'packages/access/tsconfig.json',
      ...(entry.target === 'web' ? ['apps/web/tsconfig.node.json'] : []),
    ])
      files[name] = readFileSync(join(repository, name), 'utf8');
    for (const [name, replacements] of Object.entries(entry.json ?? {})) {
      const settings =
        name === 'vite.config.ts'
          ? structuredClone(config)
          : JSON.parse(files[name]);
      for (const [path, value] of Object.entries(replacements)) {
        const keys = path.split('.');
        const key = keys.pop();
        const parent = keys.reduce((at, part) => at[part], settings);
        if (value === undefined) delete parent[key];
        else parent[key] = value;
      }
      const serialized = JSON.stringify(settings);
      files[name] =
        name === 'vite.config.ts'
          ? `export default ${serialized};`
          : serialized;
    }
    writeFiles(root, { ...files, ...entry.files });
    if (entry.target === 'web') {
      for (const source of ['apps/mobile/src', 'packages/client/src'])
        mkdirSync(join(root, source), { recursive: true });
      if (!entry.missingTool)
        symlinkSync(
          join(repository, 'apps/web/node_modules'),
          join(root, 'apps/web/node_modules'),
          'dir',
        );
    }
    symlinkSync(
      join(repository, 'architecture/oxlint-plugin.mjs'),
      join(root, 'architecture/oxlint-plugin.mjs'),
    );
    if (entry.toolOutput !== undefined) {
      writeFiles(root, {
        'node_modules/.bin/vp': `#!/bin/sh\nprintf '%s' '${entry.toolOutput}'\n`,
      });
      chmodSync(join(root, 'node_modules/.bin/vp'), 0o755);
    }
    const initialized = run('git', ['init', '--quiet']);
    strictEqual(initialized.status, 0, initialized.stderr);
    for (const source of serverDuplicateScope().sources)
      mkdirSync(join(root, source), { recursive: true });
    if (entry.tracked) {
      const added = run('git', ['add', entry.tracked]);
      strictEqual(added.status, 0, added.stderr);
    }
    const previous = process.cwd();
    process.chdir(root);
    const linted = await captureOutput(() =>
      checkStyle('lint', entry.target ?? 'server'),
    );
    process.chdir(previous);
    const checked = {
      stdout: linted.stdout,
      stderr:
        linted.error === undefined
          ? linted.stderr
          : `${linted.stderr}${linted.error.stack ?? linted.error}\n`,
      status: linted.error === undefined ? linted.value : 1,
      signal: null,
    };
    const output = checked.stdout + checked.stderr;
    strictEqual(checked.signal, null, `${entry.name}: ${output}`);
    strictEqual(checked.status, entry.status, `${entry.name}: ${output}`);
    const diagnostics = checked.stderr
      .split('\n')
      .filter((line) => line.startsWith('error style('));
    deepStrictEqual(
      [
        ...new Set(
          diagnostics.map((line) => /^error style\(([^)]+)\)/.exec(line)[1]),
        ),
      ].sort(),
      entry.rules,
      `${entry.name}: ${output}`,
    );
    for (const token of entry.tokens ?? [])
      strictEqual(
        diagnostics.some((line) => line.includes(token)),
        true,
        `${entry.name}: missing ${token}\n${output}`,
      );
    for (const key of entry.keys ?? [])
      strictEqual(
        diagnostics.some((line) => line.split(/\W+/).includes(key)),
        true,
        `${entry.name}: missing key ${key}\n${output}`,
      );
    for (const detail of entry.details ?? [])
      strictEqual(
        checked.stderr.includes(detail),
        true,
        `${entry.name}: ${output}`,
      );
    if (entry.order)
      deepStrictEqual(
        diagnostics.map((line) => /^error style\(([^)]+)\)/.exec(line)[1]),
        entry.order,
        output,
      );
    if (entry.stdout !== undefined)
      strictEqual(checked.stdout, entry.stdout, output);
    if (entry.findings)
      deepStrictEqual(
        [...checked.stdout.matchAll(/:\d+:\d+: error ([^:]+):/g)]
          .map((match) => match[1])
          .toSorted((left, right) => left.localeCompare(right)),
        entry.findings,
        output,
      );
    if (entry.missingTool && entry.toolOutput === undefined)
      strictEqual(output.includes('ENOENT'), entry.rules.length === 0, output);
    else if (entry.status === 0)
      strictEqual(
        checked.stdout.includes(`${entry.findingCount ?? 0} findings.`),
        true,
        output,
      );
  } finally {
    rmSync(root, { recursive: true, force: true });
    strictEqual(existsSync(root), false, `Fixture leaked: ${root}`);
  }
}

function ciActionPinProblems(workflow) {
  const problems = [];
  for (const job of Object.values(workflow.jobs ?? {})) {
    for (const owner of [job, ...(job.steps ?? [])]) {
      if (!Object.hasOwn(owner, 'uses')) continue;
      const action = owner.uses;
      if (
        typeof action === 'string' &&
        (action.startsWith('./') ||
          /^[^/@\s]+\/[^@\s]+@[a-f0-9]{40}$/i.test(action))
      )
        continue;
      problems.push({
        action,
        cause:
          'Third-party CI actions and reusable workflows require a full 40-character commit SHA.',
      });
    }
  }
  return problems;
}

function duplicateRatchetFixture(entry) {
  const root = fixtureRoot('porcelain-clone-baseline-');
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (result.error) throw result.error;
    strictEqual(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  try {
    writeFiles(root, {
      'architecture/duplicate-ceilings.json': JSON.stringify(entry.ceilings),
      'ci/one.ts': entry.source,
      'ci/two.ts': entry.source,
    });
    git('init', '-q');
    git('add', '.');
    git(
      '-c',
      'user.name=Duplicate fixture',
      '-c',
      'user.email=duplicate@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'Record duplicate baseline',
    );
    const comparison = duplicateComparison(root, git('rev-parse', 'HEAD'));
    deepStrictEqual(comparison.ceilings, entry.ceilings);
    for (const [name, ceiling] of Object.entries(entry.ceilings)) {
      strictEqual(
        raisedDuplicateCeiling({ name, ceiling }, comparison),
        undefined,
      );
      strictEqual(
        raisedDuplicateCeiling({ name, ceiling: ceiling - 1 }, comparison),
        undefined,
      );
      strictEqual(
        raisedDuplicateCeiling({ name, ceiling: ceiling + 1 }, comparison),
        ceiling,
      );
    }
    const scope = { ...toolingDuplicateScope(root), ceiling: 1 };
    const before = scanDuplicates(root, scope);
    strictEqual(before.exceeded, false);
    deepStrictEqual(
      clonesChangedSince(root, comparison.base, before.duplicates),
      [],
    );
    writeFiles(root, { 'ci/three.ts': entry.source });
    git('add', 'ci/three.ts');
    const after = scanDuplicates(root, scope);
    strictEqual(after.exceeded, true);
    const added = clonesChangedSince(root, comparison.base, after.duplicates);
    strictEqual(added.length, 1);
    strictEqual(
      [added[0].firstFile, added[0].secondFile].some(
        ({ name }) => relative(root, name) === 'ci/three.ts',
      ),
      true,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const casesPerUnit = { 'style-config': 1, 'ci-affected-selection': 5 };

export function guardrailUnits(named = []) {
  const cases = guardrailCases.filter(
    (entry) => named.length === 0 || named.includes(entry.rule),
  );
  strictEqual(
    cases.length > 0,
    true,
    'Name an existing guardrail fixture rule.',
  );
  return cases.flatMap((entry) => {
    const size = casesPerUnit[entry.rule];
    if (size === undefined) return [{ entry }];
    return Array.from(
      { length: Math.ceil(entry.cases.length / size) },
      (_, chunk) => ({
        entry,
        fixtures: entry.cases.slice(chunk * size, (chunk + 1) * size),
      }),
    );
  });
}

export async function runGuardrailUnit({ entry, fixtures = entry.cases }) {
  if (entry.rule === 'repository-sql') {
    deepStrictEqual(repositoryQueryFixture(entry.valid), [entry.query]);
    for (const fixture of entry.cases) {
      throws(
        () => repositoryQueryFixture(fixture.source),
        fixture.error,
        fixture.name,
      );
      process.stdout.write(`PASS repository-sql: ${fixture.name}\n`);
    }
    await checkMigratedRepositoryQueries();
  } else if (entry.rule === 'native-migration-history') {
    for (const fixture of entry.cases) {
      deepStrictEqual(
        nativeMigrationHistoryProblems(entry.shipped, fixture.current),
        fixture.problems,
        fixture.name,
      );
      process.stdout.write(`PASS native-migration-history: ${fixture.name}\n`);
    }
  } else if (entry.rule === 'ci-action-pins') {
    for (const fixture of entry.cases) {
      deepStrictEqual(
        ciActionPinProblems(fixture.workflow),
        fixture.problems,
        fixture.name,
      );
      process.stdout.write(`PASS ci-action-pins: ${fixture.name}\n`);
    }
    const workflowRoot = fileURLToPath(
      new URL('../.github/workflows', import.meta.url),
    );
    const workflows = globSync('*.{yml,yaml}', { cwd: workflowRoot });
    ok(workflows.includes('release.yml'), 'The release workflow is checked');
    for (const name of workflows) {
      deepStrictEqual(
        ciActionPinProblems(
          parse(readFileSync(join(workflowRoot, name), 'utf8')),
        ),
        [],
        `${name} must pin every third-party action and reusable workflow to a full commit SHA.`,
      );
      process.stdout.write(`PASS ci-action-pins: actual ${name}\n`);
    }
  } else if (entry.rule === 'ci-affected-selection') {
    await ciSelectionFixture(entry, fixtures);
  } else if (entry.rule === 'ci-task-inputs') {
    await checkCiInputs(entry);
  } else if (entry.rule === 'ci-promotion-reuse') {
    const workflow = parse(
      readFileSync(
        new URL('../.github/workflows/ci.yml', import.meta.url),
        'utf8',
      ),
    );
    const reuse = workflow.jobs.affected.steps.find(({ id }) => id === 'reuse');
    ok(reuse, 'Promotion must look for full CI from main.');
    strictEqual(reuse.if, "github.base_ref == 'release'");
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    const otherTree = execFileSync('git', ['rev-parse', 'HEAD:ci'], {
      encoding: 'utf8',
    }).trim();
    const root = fixtureRoot('porcelain-ci-promotion-');
    try {
      for (const fixture of entry.cases) {
        const output = join(root, 'output');
        writeFileSync(output, '');
        const shell = `gh() {
  local query
  for query in "$@"; do :; done
  if [[ "$*" == "api --method GET --paginate repos/example/porcelain/actions/workflows/ci.yml/runs -f event=push -f branch=main -f head_sha=$PROMOTION_HEAD -f status=success --jq "* ]]; then
    [[ "$RUNS" != null ]] || return 1
    jq -r "$query" <<< "$RUNS"
  elif [[ "$*" == "api --paginate repos/example/porcelain/actions/runs/71/attempts/2/jobs --jq "* ]]; then
    jq -r "$query" <<< "$JOBS"
  else
    return 2
  fi
}
${reuse.run}`;
        const checked = spawnSync(
          'bash',
          ['-e', '-o', 'pipefail', '-c', shell],
          {
            encoding: 'utf8',
            env: {
              ...process.env,
              GITHUB_OUTPUT: output,
              GITHUB_REPOSITORY: 'example/porcelain',
              GITHUB_SERVER_URL: 'https://github.com',
              VALID_PROMOTION: String(fixture.valid ?? true),
              PROMOTION_HEAD: fixture.differentTree ? otherTree : head,
              RUNS: JSON.stringify(
                fixture.apiUnavailable
                  ? null
                  : { workflow_runs: fixture.runs ?? entry.runs },
              ),
              JOBS: JSON.stringify({ jobs: fixture.jobs ?? entry.jobs }),
            },
          },
        );
        if (checked.error) throw checked.error;
        strictEqual(checked.status, fixture.status ?? 0, fixture.name);
        strictEqual(
          readFileSync(output, 'utf8'),
          fixture.output ?? '',
          fixture.name,
        );
        process.stdout.write(`PASS ci-promotion-reuse: ${fixture.name}\n`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  } else if (entry.rule === 'ci-required-checks') {
    const workflow = parse(
      readFileSync(
        new URL('../.github/workflows/ci.yml', import.meta.url),
        'utf8',
      ),
    );
    const installs = Object.entries(workflow.jobs).flatMap(([name, job]) =>
      (job.steps ?? [])
        .filter((step) => step.uses?.startsWith('pnpm/setup@'))
        .map((step) => ({ name, step, setup: step.with })),
    );
    deepStrictEqual(
      installs
        .filter(({ setup }) => setup.cache)
        .map(({ name }) => name)
        .toSorted((left, right) => left.localeCompare(right)),
      [entry.dependencyStoreWriter, ...entry.dependencyStoreReaders].toSorted(
        (left, right) => left.localeCompare(right),
      ),
      'Every Linux dependency-store reader keeps restoring the cache',
    );
    deepStrictEqual(
      installs
        .filter(({ setup }) => setup.cache && (setup['save-cache'] ?? true))
        .map(({ name }) => name),
      [entry.dependencyStoreWriter],
      'Only the full Linux unit install publishes the dependency store',
    );
    deepStrictEqual(Object.keys(workflow.on.push), ['branches']);
    deepStrictEqual(workflow.on.push.branches, ['main']);
    strictEqual(
      installs.find(({ name }) => name === entry.dependencyStoreWriter).setup[
        'save-cache'
      ],
      "${{ github.event_name == 'push' }}",
      'The dependency store is saved only on pushes to main: no other branch can read a pull request copy, and the copies evict the useful ones',
    );
    const writer = workflow.jobs[entry.dependencyStoreWriter];
    strictEqual(writer['runs-on'], 'ubuntu-latest');
    for (const job of [writer, workflow.jobs.static]) {
      strictEqual(job.if, "needs.affected.outputs.reused-run == ''");
      strictEqual(job.needs, 'affected');
    }
    strictEqual(writer.strategy, undefined);
    strictEqual(
      installs.find(({ name }) => name === entry.dependencyStoreWriter).step.if,
      undefined,
    );
    for (const { name, setup } of installs) {
      strictEqual(setup['require-lockfile'], true, name);
      strictEqual(setup.install ?? true, true, name);
      strictEqual(setup['working-directory'] ?? '.', '.', name);
      strictEqual(setup['package-json-file'], undefined, name);
    }
    strictEqual(
      workflow.jobs.units.steps.find((step) => step.run?.includes('check:unit'))
        ?.run,
      entry.unitCommand,
      'CI runs unit projects through affected task selection',
    );
    const integration = workflow.jobs['web-integration'];
    deepStrictEqual(
      integration.strategy.matrix.shard,
      entry.webIntegrationShards,
    );
    const sharded = integration.steps.find((step) =>
      step.run?.includes('--shard='),
    );
    strictEqual(sharded?.run, entry.webIntegrationCommand);
    strictEqual(
      sharded?.if,
      "env.RELEASE_LANE == 'true' || strategy.job-total > 1",
    );
    strictEqual(
      integration.steps.find((step) => step.env?.SPECS)?.if,
      "env.RELEASE_LANE != 'true' && strategy.job-total == 1",
    );
    const browser = workflow.jobs['web-e2e'];
    strictEqual(browser.strategy.matrix.shard, entry.webE2eShardPlan);
    deepStrictEqual(workflow.env, {
      RELEASE_LANE:
        "${{ github.event_name == 'push' || github.base_ref == 'release' }}",
    });
    const planner = workflow.jobs.affected;
    strictEqual(
      planner.steps.find((step) => step.id === 'base')?.run,
      'sha=$(git rev-parse --verify HEAD^1)\necho "sha=$sha" >> "$GITHUB_OUTPUT"\n',
    );
    strictEqual(planner.outputs.base, '${{ steps.base.outputs.sha }}');
    strictEqual(
      planner.steps.find((step) => step.id === 'affected')?.env?.DIFF_BASE,
      '${{ steps.base.outputs.sha }}',
    );
    for (const job of ['static', 'units']) {
      strictEqual(
        workflow.jobs[job].env?.DIFF_BASE,
        '${{ needs.affected.outputs.base }}',
        `${job}: compares with the commit the pull request is merged onto`,
      );
      ok(
        !workflow.jobs[job].steps.some((step) => step.env?.DIFF_BASE),
        `${job}: no step replaces the base the job compares with`,
      );
    }
    for (const job of ['affected', 'static', 'units'])
      strictEqual(
        workflow.jobs[job].steps.find((step) =>
          step.uses?.startsWith('actions/checkout@'),
        )?.with?.ref,
        undefined,
        `${job}: the base is the merge commit's first parent, so the job checks out that merge commit`,
      );
    deepStrictEqual(workflow.concurrency, {
      group:
        '${{ github.workflow }}-${{ github.event.pull_request.number || github.ref_name }}',
      'cancel-in-progress': "${{ github.event_name == 'pull_request' }}",
    });
    for (const fixture of entry.webE2eCases) {
      const sharded = fixture.specs.length === 0;
      const runBrowser = browser.steps.find(
        (step) =>
          step.if ===
          (sharded ? 'strategy.job-total > 1' : 'strategy.job-total == 1'),
      );

      const shell = `pnpm() {
  [[ "$1 $2 $3" == "--filter @porcelain/web test:e2e" ]] || return 2
  shift 3
  printf '%s\\n' "$*"
  [[ "$1" != "$REJECT" ]]
}
${runBrowser.run
  .replace('${{ matrix.shard }}', '"$SHARD"')
  .replace('${{ strategy.job-total }}', '"$JOB_TOTAL"')}`;
      const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', shell], {
        encoding: 'utf8',
        env: {
          ...process.env,
          SHARD: fixture.shard,
          JOB_TOTAL: fixture.jobTotal ?? '1',
          SPECS: JSON.stringify(fixture.specs),
          REJECT: fixture.reject ?? '',
        },
      });
      if (result.error) throw result.error;
      strictEqual(result.status, fixture.status, fixture.name);
      deepStrictEqual(
        result.stdout.trim().split('\n'),
        fixture.commands,
        fixture.name,
      );
      process.stdout.write(`PASS ci-required-checks: ${fixture.name}\n`);
    }
    const gate = workflow.jobs.checks;
    deepStrictEqual(gate.needs.toSorted(), Object.keys(entry.needs).toSorted());
    strictEqual(
      gate.if,
      '${{ !cancelled() }}',
      'The required check must evaluate failed needs in live runs and skip cancelled workflows.',
    );
    strictEqual(gate.steps[0].env.NEEDS, '${{ toJSON(needs) }}');
    for (const [job, output] of entry.optional)
      strictEqual(
        workflow.jobs[job].if,
        `\${{ needs.affected.outputs.${output} == 'true' }}`,
        job,
      );
    strictEqual(
      workflow.jobs['desktop-e2e-mac'].if,
      "${{ github.base_ref == 'release' }}",
      'The Mac suite runs on every promotion, including one that reuses CI from main.',
    );
    strictEqual(
      gate.steps[0].env.PROMOTION,
      "${{ github.base_ref == 'release' }}",
    );
    for (const fixture of entry.cases) {
      const needs = structuredClone(entry.needs);
      if (fixture.reusedRun) {
        for (const [job, value] of Object.entries(needs))
          if (job !== 'affected') value.result = 'skipped';
        needs.affected.outputs = {};
      }
      for (const [job, result] of Object.entries(fixture.results ?? {}))
        needs[job].result = result;
      Object.assign(needs.affected.outputs, fixture.outputs);
      for (const job of fixture.missingJobs ?? []) delete needs[job];
      for (const job of fixture.missingResults ?? []) delete needs[job].result;
      for (const output of fixture.missingOutputs ?? [])
        delete needs.affected.outputs[output];
      const checked = spawnSync(
        'bash',
        ['-e', '-o', 'pipefail', '-c', gate.steps[0].run],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            NEEDS: fixture.raw ?? JSON.stringify(needs),
            PROMOTION: String(fixture.promotion ?? false),
            REUSED_RUN: fixture.reusedRun ?? '',
            PLANNING_RESULT: needs.affected?.result ?? '',
            GITHUB_STEP_SUMMARY: '/dev/null',
          },
        },
      );
      if (checked.error) throw checked.error;
      strictEqual(
        checked.status,
        fixture.status,
        `${fixture.name}: ${checked.stdout}${checked.stderr}`,
      );
      process.stdout.write(`PASS ci-required-checks: ${fixture.name}\n`);
    }
  } else if (entry.rule === 'style-config') {
    for (const fixture of fixtures) {
      await styleConfigFixture(fixture);
      process.stdout.write(`PASS style-config: ${fixture.name}\n`);
    }
  } else if (entry.rule === 'server-handler-coverage') {
    strictEqual(handlerCoverage(entry.completeLogs), undefined);
    throws(
      () => handlerCoverage(entry.missingToolLogs),
      (error) =>
        error instanceof Error && error.message.startsWith(entry.error),
    );
  } else if (entry.rule === 'mobile-react-compiler') {
    deepStrictEqual(reactCompilerProblems(entry.path, entry.valid), []);
    const invalid = reactCompilerProblems(entry.path, entry.invalid);
    strictEqual(invalid.length, 1);
    for (const expected of entry.errors)
      strictEqual(invalid[0].includes(expected), true, invalid[0]);
  } else if (entry.rule === 'knip-expo-destination-anchor') {
    knip.compilers.tsx(entry.valid, entry.path);
    throws(
      () => knip.compilers.tsx(entry.invalid, entry.path),
      /cold deep link needs a route to go back to/,
    );
  } else if (entry.rule === 'knip-expo-framework-exports') {
    strictEqual(knip.compilers.tsx(entry.source, entry.path), entry.expected);
  } else if (['eqeqeq', 'no-nested-ternary'].includes(entry.rule)) {
    const root = fixtureRoot('porcelain-equality-');
    try {
      const repository = fileURLToPath(new URL('../', import.meta.url));
      symlinkSync(
        join(repository, 'node_modules'),
        join(root, 'node_modules'),
        'dir',
      );
      writeFiles(root, { 'package.json': '{"type":"module"}' });
      for (const [source, errors] of [
        [entry.valid, []],
        [entry.invalid, entry.errors],
      ]) {
        writeFiles(root, { [entry.path ?? 'fixture.ts']: source });
        const checked = spawnSync(
          join(repository, 'node_modules/.bin/vp'),
          [
            'lint',
            '--config',
            join(repository, 'vite.config.ts'),
            '--format',
            'json',
            join(root, entry.path ?? 'fixture.ts'),
          ],
          { encoding: 'utf8', cwd: root },
        );
        if (checked.error) throw checked.error;
        if (!checked.stdout) throw new Error(checked.stderr);
        const diagnostics = JSON.parse(checked.stdout).diagnostics;
        deepStrictEqual(
          diagnostics.map((diagnostic) => diagnostic.code),
          errors,
          checked.stdout + checked.stderr,
        );
        strictEqual(checked.status, errors.length === 0 ? 0 : 1);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  } else if (
    [
      'worktree-capability-types',
      'native-transport-types',
      'native-client-state-types',
      'native-process-types',
      'native-agent-types',
      'native-effect-diagnostics',
      'worktree-transaction-types',
    ].includes(entry.rule)
  ) {
    deepStrictEqual(nativeTypeFixture(entry.valid), [], entry.rule);
    deepStrictEqual(nativeTypeFixture(entry.invalid), entry.errors, entry.rule);
  } else if (
    entry.rule.startsWith('feature-map-') ||
    entry.rule.startsWith('agent-text-')
  ) {
    const problems = entry.rule.startsWith('agent-text-')
      ? agentTextProblems
      : featureMapProblems;
    deepStrictEqual(
      featureMapFixture(entry, entry.valid, problems),
      [],
      entry.rule,
    );
    const invalid = featureMapFixture(entry, entry.invalid, problems);
    strictEqual(invalid.length, entry.errors.length, entry.rule);
    for (const [index, expected] of entry.errors.entries())
      strictEqual(
        invalid[index].includes(expected),
        true,
        `${entry.rule}: ${invalid[index]}`,
      );
  } else if (entry.rule === 'feature-selector') {
    strictEqual(
      selectorAppears(entry.valid, entry.selector),
      true,
      entry.selector,
    );
    strictEqual(
      selectorAppears(entry.invalid, entry.selector),
      false,
      entry.selector,
    );
  } else if (entry.rule === 'duplicate-ceiling') {
    duplicateRatchetFixture(entry);
  } else if (entry.rule === 'duplicate-code') {
    deepStrictEqual(duplicateFixture(entry, entry.valid), {
      rejected: false,
      pairs: [],
    });
    deepStrictEqual(duplicateFixture(entry, entry.invalid), {
      rejected: entry.rejected ?? true,
      pairs:
        entry.rejected === false
          ? []
          : [
              [entry.first, entry.second].toSorted((left, right) =>
                left.localeCompare(right),
              ),
            ],
    });
  } else {
    deepStrictEqual(
      typeFixture({ ...entry.files, ...entry.valid }),
      [],
      entry.rule,
    );
    const invalid = typeFixture({ ...entry.files, ...entry.invalid });
    deepStrictEqual(
      invalid.map((finding) => finding.rule),
      entry.errors,
      entry.rule,
    );
  }
}

export function checkClientDuplicateScope() {
  deepStrictEqual(duplicateScope(), {
    name: 'client',
    sources: ['apps/web/src', 'apps/mobile/src', 'packages/client/src'],
    metric: 'clones',
    ceiling: 0,
    why: 'Keep shared client logic and specs in one owner so fixes cannot drift between apps.',
  });
}

async function runGuardrailCases(named = []) {
  const units = guardrailUnits(named);
  for (const unit of units) await runGuardrailUnit(unit);
  checkClientDuplicateScope();
  process.stdout.write(
    `PASS ${new Set(units.map(({ entry }) => entry)).size} guardrail fixtures\n`,
  );
}

if (import.meta.main) await runGuardrailCases(process.argv.slice(2));
