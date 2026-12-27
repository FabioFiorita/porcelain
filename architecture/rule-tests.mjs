import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import { deepStrictEqual, throws, ok } from 'node:assert/strict';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { parseSync } from 'oxc-parser';
import plugin from './oxlint-plugin.mjs';
import ruleCases from './rule-cases.mjs';
import config from '../vite.config.ts';
import { captureOutput } from './capture-output.mjs';
const root = new URL('../', import.meta.url);
import { execFileSync, fork, spawn } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { domainPackages } from './policy.ts';
import boundaryCases from './boundary-cases.mjs';
import { guardrailCases } from './rule-cases.mjs';

const repositoryGitVariables = execFileSync(
  'git',
  ['rev-parse', '--local-env-vars'],
  { encoding: 'utf8' },
)
  .trim()
  .split('\n');
for (const name of repositoryGitVariables) delete process.env[name];

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output = { stdout: '', stderr: '' };
    child.stdout.setEncoding('utf8').on('data', (text) => {
      output.stdout += text;
    });
    child.stderr.setEncoding('utf8').on('data', (text) => {
      output.stderr += text;
    });
    child.on('error', reject);
    child.on('close', (status, signal) =>
      resolve({ ...output, status, signal }),
    );
  });
}

async function diagnosticFixture(entry) {
  const directory = mkdtempSync(join(tmpdir(), 'porcelain-diagnostic-'));
  const write = (file, source) => {
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    writeFileSync(join(directory, file), source);
  };
  try {
    symlinkSync(
      fileURLToPath(new URL('node_modules', root)),
      join(directory, 'node_modules'),
      'dir',
    );
    for (const path of [
      'scripts/architecture.ts',
      'architecture/type-rules.ts',
      'architecture/typescript-project.ts',
      'architecture/policy.ts',
      'architecture/dependency-cruiser.cjs',
      'scripts/style.ts',
      'architecture/duplicate-policy.ts',
      'architecture/duplicate-ceilings.json',
    ]) {
      mkdirSync(dirname(join(directory, path)), { recursive: true });
      cpSync(new URL(path, root), join(directory, path));
    }
    mkdirSync(join(directory, 'apps/web/spec'), { recursive: true });
    write('package.json', '{"type":"module"}');
    write('tsconfig.json', '{}');
    for (const owner of [
      ...domainPackages.map((name) => `packages/${name}`),
      'packages/kernel',
      'apps/server',
    ])
      write(
        `${owner}/tsconfig.json`,
        JSON.stringify({
          compilerOptions: {
            target: 'esnext',
            module: 'nodenext',
            noEmit: true,
          },
          include: ['src/**/*.ts'],
        }),
      );
    for (const file of [
      'apps/web/vitest.config.ts',
      'apps/web/playwright.config.ts',
      'apps/mobile/app.config.ts',
    ])
      write(file, 'export {};');
    write('apps/mobile/metro.config.cjs', 'module.exports = {};');
    write(
      'apps/web/vite.config.ts',
      'export default { resolve: { alias: {} } };',
    );
    write('apps/web/src/main.tsx', 'export const value = 1;');
    write('apps/mobile/src/app/index.tsx', 'export const value = 1;');
    for (const [file, source] of Object.entries(entry.files ?? {}))
      write(file, source);
    const imports = [];
    if (entry.lint) {
      write('apps/web/bundle-budget.ts', 'export {};');
      write('apps/web/public/first-paint.js', 'export {};');
      write('apps/web/dev-pair.ts', 'export {};');
      write('apps/web/features.ts', 'export {};');
      write('apps/marketing/src/fixture.ts', 'export {};');
      write('apps/marketing/astro.config.ts', 'export {};');
      cpSync(new URL('architecture', root), join(directory, 'architecture'), {
        recursive: true,
      });
      for (const path of [
        'vite.config.ts',
        'tsconfig.json',
        'apps/web/tsconfig.json',
        'apps/server/tsconfig.json',
        ...[...domainPackages, 'kernel'].map(
          (name) => `packages/${name}/tsconfig.json`,
        ),
      ]) {
        mkdirSync(dirname(join(directory, path)), { recursive: true });
        cpSync(new URL(path, root), join(directory, path));
      }
      write(
        'lint.mjs',
        `import { registerHooks } from 'node:module';
registerHooks({ load(url, context, next) {
  if (url === 'node:child_process') return { format: 'module', shortCircuit: true, source: ${JSON.stringify(`import { writeFileSync } from 'node:fs'; import { join } from 'node:path'; export function spawnSync(command, args) { if (command.endsWith('/jscpd')) writeFileSync(join(args[args.indexOf('--output') + 1], 'jscpd-report.json'), JSON.stringify({ duplicates: [], statistics: { total: { clones: 0, duplicatedLines: 0, percentage: 0 } } })); return { stdout: JSON.stringify({ number_of_files: 0, diagnostics: [] }), stderr: String(), status: 0 }; }`)} };
  return next(url, context);
} });`,
      );
      imports.push('--import', join(directory, 'lint.mjs'));
    }
    if (entry.scan) {
      write(
        'scanner.mjs',
        `import { registerHooks } from 'node:module';
registerHooks({ load(url, context, next) {
  if (url.endsWith('/dependency-cruiser/src/main/index.mjs')) return { format: 'module', shortCircuit: true, source: ${JSON.stringify(`export async function cruise() { ${entry.scan} }`)} };
  return next(url, context);
} });`,
      );
      imports.push('--import', join(directory, 'scanner.mjs'));
    }
    const executable = join(directory, 'check.ts');
    symlinkSync(
      join(
        directory,
        entry.lint ? 'scripts/style.ts' : 'scripts/architecture.ts',
      ),
      executable,
    );
    const result = await run(
      process.execPath,
      [
        ...imports,
        executable,
        ...(entry.lint ? ['lint', 'server'] : ['check', '--all']),
      ],
      { cwd: directory },
    );
    const output = result.stdout + result.stderr;
    deepStrictEqual(
      result.status,
      entry.status ?? 1,
      `${entry.name}: ${output}`,
    );
    for (const expected of entry.expected)
      ok(
        output.includes(expected),
        `${entry.name}: expected ${expected}\n${output}`,
      );
    for (const absent of [
      'ENOENT',
      'ERR_MODULE_NOT_FOUND',
      'SyntaxError',
      ...(entry.absent ?? []),
    ])
      ok(!output.includes(absent), `${entry.name}: ${output}`);
    return `PASS diagnostic ${entry.name}: ${output}`;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
const folderReason =
  'Move source into its runtime and responsibility folder (apps/<app>/src or packages/<owner>/src with the role this rule permits), because unowned folders hide which layer may import it, even when it has no imports.';
const diagnosticCases = [
  { name: 'valid-source', status: 0, expected: ['0 violations;'] },
  ...[
    'source-folder-isolated',
    'source-folder-connected',
    'portable-imports-no-node',
  ].map((rule) => ({
    name: rule,
    files: boundaryCases.find((entry) => entry.rule === rule).invalid,
    expected: [
      `${rule}: 1`,
      rule === 'portable-imports-no-node'
        ? 'Use a platform port for Node capabilities, because domain decisions and shared clients run outside Node; only node:crypto in domain/kernel rules retains the existing hashing exception.'
        : folderReason,
    ],
  })),
  {
    name: 'theme-imports-stylesheets-only',
    files: {
      'apps/web/src/features/files/views/theme.css':
        '@import "@porcelain/theme/tokens.css";',
    },
    expected: [
      'theme-imports-stylesheets-only: 1',
      'apps/web/src/features/files/views/theme.css -> @porcelain/theme/tokens.css',
      'why: Import @porcelain/theme/tokens.css only from a top-level web or mobile src stylesheet, because one app stylesheet owns the shared theme tokens.',
    ],
  },
  {
    name: 'theme-long-path',
    files: {
      'apps/web/src/features/files/views/long-review-walkthrough-with-remote-environment-and-worktree-context.css':
        '@import "@porcelain/theme/private.css";',
    },
    expected: [
      'theme-imports-stylesheets-only: 1',
      'apps/web/src/features/files/views/long-review-walkthrough-with-remote-environment-and-worktree-context.css -> @porcelain/theme/private.css',
      'because one app stylesheet owns the shared theme tokens.',
    ],
  },
  ...['worktree-use-case-checks', 'lane-mode-matches-service'].map((rule) => {
    const entry = guardrailCases.find((entry) => entry.rule === rule);
    return {
      name: rule,
      files: { ...entry.files, ...entry.invalid },
      expected: [
        `${rule}: 1`,
        rule === 'worktree-use-case-checks'
          ? 'resolve it with this.checkWorktree.execute before using it, or hand it to a use case that does, because the catalog must resolve the worktree before its files are accessed'
          : "call it inside a 'write' lane, lanes.background or the shutdown context lanes.finish, never in read lane, because a read lane cannot serialize a service that writes",
      ],
    };
  }),
  {
    name: 'scanner-formatted-output',
    scan: 'return { output: "formatted" };',
    expected: [
      'Configure dependency-cruiser to return its native graph, because architecture checks need modules and violations rather than formatted output.',
    ],
    absent: ['0 violations;'],
  },
  {
    name: 'scanner-omitted-source',
    scan: 'return { output: { modules: [], summary: { violations: [] } } };',
    expected: [
      'Dependency scan omitted source files:',
      'apps/web/src/main.tsx',
      'restore these files to the dependency-cruiser scan inputs and resolution, because an unscanned source can bypass architecture checks.',
    ],
    absent: ['0 violations;'],
  },
  {
    name: 'scanner-partial-source',
    scan: 'return { output: { modules: [{ source: "apps/web/src/main.tsx" }], summary: { violations: [] } } };',
    expected: [
      'Dependency scan omitted source files: apps/mobile/src/app/index.tsx',
      'because an unscanned source can bypass architecture checks.',
    ],
    absent: ['0 violations;'],
  },
  {
    name: 'lint-omitted-source',
    lint: true,
    expected: [
      'lint skipped files: oxlint read 0 of the',
      'restore the lint inputs or configuration so every source is checked, because omitted files bypass the shared lint policy.',
    ],
    absent: ['error style('],
  },
  {
    name: 'scanner-tool-failure',
    scan: 'throw new Error("fixture dependency scanner unavailable");',
    expected: ['fixture dependency scanner unavailable'],
    absent: ['Dependency scan omitted source files:', '0 violations;'],
  },
];
import { readFileSync } from 'node:fs';
function requireReason(message) {
  ok(
    /\b(?:because|so)\b\s+\S/.test(message),
    `A lint message explains why: ${message}`,
  );
}
function checkMessageSource(node) {
  if (node === null || typeof node !== 'object') return;
  const text =
    node.type === 'Literal' && typeof node.value === 'string'
      ? node.value
      : node.type === 'TemplateLiteral'
        ? node.quasis.map((part) => part.value.raw).join('value')
        : '';
  if (text.includes(' ') && text.endsWith('.')) requireReason(text);
  const message =
    node.type === 'Property' && node.key.name === 'message'
      ? node.value
      : node.type === 'CallExpression' && node.callee.name === 'problem'
        ? node.arguments[1]
        : undefined;
  if (message?.type === 'Literal') requireReason(message.value);
  if (message?.type === 'TemplateLiteral')
    requireReason(message.quasis.map((part) => part.value.raw).join('value'));
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(checkMessageSource);
    else if (value !== null && typeof value === 'object')
      checkMessageSource(value);
  }
}
function checkLintMessages() {
  for (const path of [
    'architecture/oxlint-plugin.mjs',
    'architecture/native-http-rules.mjs',
    'architecture/web-rules.mjs',
    'architecture/mobile-rules.mjs',
    'architecture/hollow-tests.mjs',
    'scripts/style.ts',
  ]) {
    const source = readFileSync(new URL(path, root), 'utf8');
    checkMessageSource(parseSync(path, source).program);
  }
  throws(
    () => requireReason('A feature route registers one endpoint.'),
    /explains why/,
  );
  requireReason(
    'A route registers one endpoint, because every endpoint needs its own contract.',
  );
}

const filename = fileURLToPath(
  new URL('apps/web/src/features/files/views/rule-fixture.tsx', root),
);
function checkedRule(rule) {
  return {
    ...rule,
    create(context) {
      const checked = Object.create(context);
      Object.defineProperty(checked, 'report', {
        value(report) {
          requireReason(report.message);
          context.report(report);
        },
      });
      return rule.create(checked);
    },
  };
}

function fixtureCode(path, code) {
  ok(
    typeof code === 'string' && code.trim().length > 0,
    `${path} needs a good and bad sample`,
  );
  deepStrictEqual(
    parseSync(path, code, { lang: 'tsx' }).errors,
    [],
    `${path} must parse before testing its rule`,
  );
  return code;
}

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: 'tsx' } },
});
const cases = [
  {
    rule: 'web-no-context',
    valid: 'export const count = 0;',
    invalid:
      "import * as React from 'react'; export const store = React.createContext(0);",
  },
  {
    rule: 'web-no-manual-memo',
    valid: 'export const title = () => "File";',
    invalid:
      "import { useMemo } from 'react'; export const title = () => useMemo(() => 'File', []);",
  },
  {
    rule: 'web-views-no-await',
    valid: 'export const save = (command: () => void) => command();',
    invalid:
      'export const save = async (command: () => Promise<void>) => { await command(); };',
  },
  {
    rule: 'web-views-no-promise-chains',
    valid: 'export const save = (command: () => void) => command();',
    invalid:
      'export const save = (command: () => Promise<void>) => command().then(() => {});',
  },
  {
    rule: 'web-views-no-try',
    valid: 'export const save = (command: () => void) => command();',
    invalid:
      'export const save = (command: () => void) => { try { command(); } catch {} };',
  },
];
function checkRuleFixtures() {
  const checked = performance.now();
  checkLintMessages();
  for (const entry of cases)
    try {
      tester.run(entry.rule, checkedRule(plugin.rules[entry.rule]), {
        valid: [{ filename, code: entry.valid }],
        invalid: [{ filename, code: entry.invalid, errors: 1 }],
      });
    } catch (error) {
      throw new Error(`${entry.rule} fixture in architecture/rule-tests.mjs`, {
        cause: error,
      });
    }
  for (const entry of ruleCases) {
    const at = fileURLToPath(new URL(entry.path, root));
    try {
      const goodPath = entry.validPath ?? entry.path;
      const goodFile = fileURLToPath(new URL(goodPath, root));
      tester.run(entry.rule, checkedRule(plugin.rules[entry.rule]), {
        valid: [
          { filename: goodFile, code: fixtureCode(goodPath, entry.valid) },
        ],
        invalid: [
          {
            filename: at,
            code: fixtureCode(entry.path, entry.invalid),
            errors: entry.errors,
          },
        ],
      });
    } catch (error) {
      throw new Error(`${entry.rule} fixture at ${entry.path}`, {
        cause: error,
      });
    }
  }
  const fixtured = new Set([
    ...cases.map((entry) => entry.rule),
    ...ruleCases.map((entry) => entry.rule),
  ]);
  const unfixtured = Object.keys(plugin.rules).filter(
    (rule) => !fixtured.has(rule),
  );
  if (unfixtured.length > 0)
    throw new Error(
      `Every porcelain rule has a fixture its rule rejects in architecture/rule-cases.mjs; these have none: ${unfixtured.join(', ')}`,
    );
  const unset = Object.keys(plugin.rules).filter(
    (rule) => config.lint.rules[`porcelain/${rule}`] !== 'error',
  );
  if (unset.length > 0)
    throw new Error(
      `Set every porcelain rule to "error" in vite.config.ts, because a rule left out checks nothing: ${unset.join(', ')}`,
    );
  return `PASS ${fixtured.size} rules, ${cases.length + ruleCases.length} fixtures (${Math.round(performance.now() - checked)} ms)\n`;
}

const mode = ['--diagnostics', '--boundaries'].find((flag) =>
  process.argv.includes(flag),
);
const guardrailRules =
  mode === '--diagnostics'
    ? guardrailCases
        .filter((entry) => entry.rule.startsWith('feature-map-'))
        .map((entry) => entry.rule)
    : [];

async function serveUnits() {
  const { guardrailUnits, runGuardrailUnit } =
    await import('./guardrail-tests.mjs');
  const { boundaryFixtures, runBoundaryFixture } =
    await import('./boundary-tests.mjs');
  const guardrails = guardrailUnits(guardrailRules);
  const work = {
    rule: checkRuleFixtures,
    guardrail: (index) => runGuardrailUnit(guardrails[index]),
    boundary: (index) => runBoundaryFixture(boundaryFixtures[index]),
    diagnostic: (index) => diagnosticFixture(diagnosticCases[index]),
  };
  process.on('message', ({ kind, index }) => {
    process.channel.unref();
    captureOutput(() => work[kind](index)).then(
      ({ stdout, stderr, value, error }) => {
        process.channel.ref();
        const output = stdout + (typeof value === 'string' ? value : '');
        process.send(
          error === undefined
            ? { kind, index, output, stderr }
            : { kind, index, failure: `${output}${stderr}${inspect(error)}` },
        );
      },
      (failure) => process.send({ kind, index, failure: inspect(failure) }),
    );
  });
  process.send({ ready: true });
}

function key({ kind, index }) {
  return `${kind} ${index}`;
}

function runWorker(queue, results) {
  return new Promise((resolve) => {
    const worker = fork(fileURLToPath(import.meta.url), [
      '--worker',
      ...process.argv.slice(2),
    ]);
    let current;
    worker.on('message', (message) => {
      if (!message.ready) results.set(key(message), message);
      queue.then(
        (pending) => {
          current = pending.shift();
          if (current) worker.send(current);
          else worker.disconnect();
        },
        () => worker.disconnect(),
      );
    });
    worker.on('exit', (status, signal) => {
      resolve(
        status === 0 && !(current && !results.has(key(current)))
          ? undefined
          : `FAIL a rule test worker exited with ${status ?? signal}${current ? ` while running ${current.kind} ${current.label}` : ''}`,
      );
    });
  });
}

async function planUnits() {
  const { guardrailUnits, checkClientDuplicateScope } =
    await import('./guardrail-tests.mjs');
  const { boundaryFixtures, checkBoundaryCoverage } =
    await import('./boundary-tests.mjs');
  checkClientDuplicateScope();
  checkBoundaryCoverage();
  const guardrails =
    mode === '--boundaries' ? [] : guardrailUnits(guardrailRules);
  const boundaries = mode === '--diagnostics' ? [] : boundaryFixtures;
  const units = (kind, labels) =>
    labels.map((label, index) => ({ kind, index, label }));
  return {
    guardrails,
    boundaries,
    units: [
      ...units('rule', mode === undefined ? ['oxlint rule fixtures'] : []),
      ...units(
        'guardrail',
        guardrails.map(({ entry, fixtures }) =>
          [entry.rule, ...(fixtures ?? []).map(({ name }) => name)].join(': '),
        ),
      ),
      ...units(
        'diagnostic',
        diagnosticCases.map(({ name }) => name),
      ),
      ...units(
        'boundary',
        boundaries.map(({ rule }) => rule),
      ),
    ],
  };
}

const workerMemory = 1024 ** 3;

async function runUnits() {
  const started = performance.now();
  const workers = Math.max(
    2,
    Math.min(
      availableParallelism(),
      8,
      Math.floor(process.availableMemory() / workerMemory),
    ),
  );
  const plan = planUnits();
  const queue = plan.then(
    ({ units }) => [...units],
    () => [],
  );
  const results = new Map();
  const running = Array.from({ length: workers }, () =>
    runWorker(queue, results),
  );
  const problems = [];
  const planned = await plan.catch((failure) => {
    problems.push(inspect(failure));
    return { guardrails: [], boundaries: [], units: [] };
  });
  problems.push(...(await Promise.all(running)).filter(Boolean));
  const unrun = [];
  for (const unit of planned.units) {
    const result = results.get(key(unit));
    if (result?.output !== undefined) {
      process.stdout.write(result.output);
      process.stderr.write(result.stderr);
    } else if (result?.failure !== undefined)
      problems.push(`FAIL ${unit.kind} ${unit.label}\n${result.failure}`);
    else unrun.push(`${unit.kind} ${unit.label}`);
  }
  if (unrun.length > 0)
    problems.push(
      `FAIL ${unrun.length} units reported no result, because their worker stopped first: ${unrun.slice(0, 5).join('; ')}`,
    );
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length > 0) {
    process.exitCode = 1;
    return;
  }
  const { guardrails, boundaries } = planned;
  process.stdout.write(
    `PASS ${new Set(guardrails.map(({ entry }) => entry)).size} guardrail fixtures in ${guardrails.length} units, ${boundaries.length} boundary fixture pairs, ${diagnosticCases.length} diagnostics with ${workers} workers (${Math.round(performance.now() - started)} ms)\n`,
  );
}

if (process.argv.includes('--worker')) await serveUnits();
else await runUnits();
