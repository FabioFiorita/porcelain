import { describe, expect, it } from 'vite-plus/test';
import { fileIconToken } from './file-icons.ts';

describe('Complete file icons', () => {
  it.each([
    ['src/view.tsx', 'react'],
    ['unknown.mystery', 'default'],
    ['POSTCSS.config.ts', 'postcss'],
    ['article.mdx.tsx', 'markdown'],
    ['.env.local', 'text'],
    ['constructor', 'default'],
  ])('identifies %s as %s', (path, expected) => {
    expect(fileIconToken(path)).toBe(expected);
  });
});
