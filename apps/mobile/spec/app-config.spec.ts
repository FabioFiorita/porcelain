import { Schema } from 'effect';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vite-plus/test';

const mobileRoot = fileURLToPath(new URL('..', import.meta.url));
const rootPackage = Schema.decodeUnknownSync(
  Schema.Struct({ version: Schema.String }),
)(JSON.parse(readFileSync(join(mobileRoot, '../../package.json'), 'utf8')));
const publicConfig = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  scheme: Schema.String,
  ios: Schema.Struct({ bundleIdentifier: Schema.String }),
  android: Schema.Struct({ package: Schema.String }),
});

async function expoConfig(variant: string) {
  const { stdout } = await promisify(execFile)(
    join(mobileRoot, 'node_modules/.bin/expo'),
    ['config', '--json', '--type', 'public'],
    { cwd: mobileRoot, env: { ...process.env, APP_VARIANT: variant } },
  );
  const config = Schema.decodeUnknownSync(publicConfig)(JSON.parse(stdout));
  return {
    name: config.name,
    version: config.version,
    scheme: config.scheme,
    ios: config.ios.bundleIdentifier,
    android: config.android.package,
  };
}

it.each([
  ['production', 'Porcelain', 'com.fabiofiorita.porcelain', 'porcelain'],
  [
    'development',
    'Porcelain Dev',
    'com.fabiofiorita.porcelain.dev',
    'porcelain.dev',
  ],
])(
  'builds %s with the release version from the root package',
  async (variant, name, bundleIdentifier, scheme) => {
    expect(await expoConfig(variant)).toEqual({
      name,
      version: rootPackage.version,
      scheme,
      ios: bundleIdentifier,
      android: bundleIdentifier,
    });
  },
);

it('refuses the retired preview variant', async () => {
  await expect(expoConfig('preview')).rejects.toThrow(
    'Unknown mobile build variant: preview',
  );
});
