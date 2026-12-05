import { readFileSync } from 'node:fs';
import { satisfies } from 'semver';
import { expect, it } from 'vite-plus/test';
import { parseAllDocuments } from 'yaml';

type Engines = {
  readonly engines?: { readonly node?: string };
  readonly os?: readonly string[];
};

const easBuilderSystems = ['linux', 'darwin'];

const eas: { readonly build: Record<string, { readonly node?: string }> } =
  JSON.parse(readFileSync('apps/mobile/eas.json', 'utf8'));
const locked: Record<string, Engines> = Object.assign(
  {},
  ...parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8')).map(
    (document) => document.toJS().packages,
  ),
);
const easNodes = [...new Set(Object.values(eas.build).map(({ node }) => node))];
const workspace: Engines = JSON.parse(readFileSync('package.json', 'utf8'));

function unsupported(node: string, packages: Record<string, Engines>) {
  return Object.entries(packages).flatMap(([name, { engines, os }]) =>
    engines?.node === undefined ||
    satisfies(node, engines.node) ||
    (os !== undefined &&
      !os.some((system) => easBuilderSystems.includes(system)))
      ? []
      : [`${name} needs Node ${engines.node}`],
  );
}

it('builds every EAS profile with the Node version the repository pins', () => {
  expect(easNodes).toEqual([readFileSync('.node-version', 'utf8').trim()]);
});

it('installs only packages that support the Node version EAS builds with on Linux and macOS', () => {
  const [node] = easNodes;
  expect(node).toBeTypeOf('string');
  expect(
    unsupported(String(node), { porcelain: workspace, ...locked }),
  ).toEqual([]);
});

it('names a package EAS would install whose engines exclude its Node version', () => {
  expect(
    unsupported('26.13.0', {
      'too-new@1.0.0': { engines: { node: '>=27' } },
      'loose@1.0.0': { engines: { node: '>=18.*' } },
      'any@1.0.0': {},
      'windows-only@1.0.0': { engines: { node: '^20.9.0' }, os: ['win32'] },
      'mac-binary@1.0.0': { engines: { node: '^20.9.0' }, os: ['darwin'] },
    }),
  ).toEqual([
    'too-new@1.0.0 needs Node >=27',
    'mac-binary@1.0.0 needs Node ^20.9.0',
  ]);
});
