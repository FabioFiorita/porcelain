import { describe, expect, it } from 'vite-plus/test';
import { buildIdentity } from './build-identity.ts';

describe('buildIdentity', () => {
  it('defaults to a development identity separate from the store app', () => {
    expect(buildIdentity(undefined)).toEqual({
      name: 'Porcelain Dev',
      bundleIdentifier: 'com.fabiofiorita.porcelain.dev',
      scheme: 'porcelain.dev',
    });
  });
});
