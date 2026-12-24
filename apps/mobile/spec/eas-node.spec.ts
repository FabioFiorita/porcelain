import { readFileSync } from 'node:fs';
import { Schema } from 'effect';
import { satisfies } from 'semver';
import { expect, it } from 'vite-plus/test';
import { parseAllDocuments } from 'yaml';

const enginesSchema = Schema.Struct({
  engines: Schema.optionalKey(
    Schema.Struct({ node: Schema.optionalKey(Schema.String) }),
  ),
  os: Schema.optionalKey(Schema.Array(Schema.String)),
});
type Engines = typeof enginesSchema.Type;
const lockfileSchema = Schema.Struct({
  packages: Schema.optionalKey(Schema.Record(Schema.String, enginesSchema)),
});
const easSchema = Schema.Struct({
  build: Schema.Record(
    Schema.String,
    Schema.Union([
      Schema.Struct({ node: Schema.String }),
      Schema.Struct({ extends: Schema.String }),
    ]),
  ),
});

const easBuilderSystems = ['linux', 'darwin'];

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const easNodes = [
  ...new Set(
    Object.values(
      Schema.decodeUnknownSync(easSchema)(readJson('apps/mobile/eas.json'))
        .build,
    ).flatMap((profile) => ('node' in profile ? [profile.node] : [])),
  ),
];
const locked = Object.fromEntries(
  parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8')).flatMap(
    (document) =>
      Object.entries(
        Schema.decodeUnknownSync(lockfileSchema)(document.toJS()).packages ??
          {},
      ),
  ),
);
const workspace = Schema.decodeUnknownSync(enginesSchema)(
  readJson('package.json'),
);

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
  expect(
    easNodes.flatMap((node) =>
      unsupported(node, { porcelain: workspace, ...locked }),
    ),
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
