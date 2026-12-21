import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite-plus';
import type { Reporter, TestProject } from 'vite-plus/test/node';

const root = dirname(fileURLToPath(import.meta.url));
const packages = readdirSync(join(root, 'packages'), { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() &&
      entry.name !== 'theme' &&
      existsSync(join(root, 'packages', entry.name, 'src')),
  )
  .map((entry) => entry.name);

function isolatedGit(name: string): string {
  return `packages/${name}/spec/fixtures/isolated-git.ts`;
}

const typeOnlyFolders = new Set(['models', 'ports', 'errors']);

function decides(name: string): boolean {
  return readdirSync(join(root, 'packages', name, 'src'), {
    withFileTypes: true,
  }).some((entry) => !entry.isDirectory() || !typeOnlyFolders.has(entry.name));
}

const required = [
  '@porcelain/mobile',
  '@porcelain/mobile-screens',
  '@porcelain/desktop',
  '@porcelain/server',
  '@porcelain/verification',
  '@porcelain/ci',
  ...packages.filter(decides).map((name) => `@porcelain/${name}`),
];

function declaredName(project: TestProject): string {
  const name = project.vite.config.test?.name;
  return typeof name === 'string' ? name : project.name;
}

function specDiscipline(): Reporter {
  let selected: string[] = [];
  return {
    onInit(vitest) {
      const names = vitest.projects.map(declaredName);
      selected = names.filter((name) => required.includes(name));
      for (const filter of vitest.config.project)
        if (!/[*!]/.test(filter) && !names.includes(filter)) {
          process.stderr.write(
            `--project ${filter} matches no test project, so its tests would not run.\n`,
          );
          process.exitCode = 1;
        }
    },
    onTestRunEnd(modules) {
      const ran = new Set(
        modules
          .filter((module) =>
            [...module.children.allTests()].some((test) =>
              ['passed', 'failed'].includes(test.result().state),
            ),
          )
          .map((module) => declaredName(module.project)),
      );
      for (const name of selected)
        if (!ran.has(name)) {
          process.stderr.write(`${name} ran 0 tests.\n`);
          process.exitCode = 1;
        }
    },
  };
}

export default defineConfig({
  test: {
    root,
    maxWorkers: process.env.CI ? 4 : 1,
    passWithNoTests: false,
    allowOnly: false,
    reporters: ['default', specDiscipline()],
    projects: [
      'apps/mobile/vitest.screens.config.ts',
      {
        test: {
          name: '@porcelain/mobile',
          root,
          include: [
            'apps/mobile/src/**/*.spec.ts',
            'apps/mobile/spec/**/*.spec.ts',
          ],
          expect: { requireAssertions: true },
        },
      },
      {
        test: {
          name: '@porcelain/verification',
          root,
          include: [
            '.agents/skills/*/scripts/*.spec.ts',
            '.agents/skills/verify-core/*.spec.ts',
          ],
          expect: { requireAssertions: true },
        },
      },
      {
        test: {
          name: '@porcelain/ci',
          root,
          include: ['ci/*.spec.ts'],
          expect: { requireAssertions: true },
        },
      },
      {
        test: {
          name: '@porcelain/desktop',
          root,
          include: [
            'apps/desktop/src/**/*.spec.ts',
            'scripts/desktop-*.spec.ts',
          ],
          expect: { requireAssertions: true },
        },
      },
      {
        test: {
          name: '@porcelain/server',
          root,
          include: [
            'apps/server/src/**/*.spec.ts',
            'apps/server/spec/**/*.spec.ts',
          ],
          expect: { requireAssertions: true },
        },
      },
      {
        resolve: { alias: { '@': join(root, 'apps/web/src') } },
        plugins: [
          {
            name: 'porcelain-shadcn-class-merge',
            enforce: 'pre',
            resolveId: (source: string) =>
              source === 'cn'
                ? join(root, 'apps/web/src/shared/lib/utils.ts')
                : null,
          },
        ],
        test: {
          name: '@porcelain/web',
          root,
          include: [
            'apps/web/src/features/*/rules/*.spec.ts',
            'apps/web/spec/kit/failures.spec.ts',
            'apps/web/spec/kit/browser-shards.spec.ts',
          ],
          expect: { requireAssertions: true },
        },
      },
      ...packages.map((name) => ({
        test: {
          name: `@porcelain/${name}`,
          root,
          include: [
            `packages/${name}/src/**/*.spec.ts`,
            `packages/${name}/spec/**/*.spec.ts`,
          ],
          expect: { requireAssertions: true },
          setupFiles: existsSync(join(root, isolatedGit(name)))
            ? [isolatedGit(name)]
            : [],
        },
      })),
    ],
  },
});
