import { describe, expect, it } from 'vite-plus/test';
import { localNavigation } from './navigation.ts';

describe('desktop navigation', () => {
  it('recognises the desktop origin even though Node represents custom origins as opaque', () => {
    expect(
      localNavigation('porcelain://app/project#review', 'porcelain://app'),
    ).toBe(true);
  });
  it.each([
    'porcelain://elsewhere/',
    'file:///app',
    'porcelain://app:3000/',
    'porcelain://owner:secret@app/',
    'https://app/',
    'porcelain://app.evil/',
  ])('refuses a different desktop authority: %s', (url) => {
    expect(localNavigation(url, 'porcelain://app')).toBe(false);
  });
  it('keeps the window inside its own local server origin', () => {
    expect(
      localNavigation(
        'http://127.0.0.1:3000/project#review',
        'http://127.0.0.1:3000',
      ),
    ).toBe(true);
  });
  it.each([
    'http://127.0.0.1:3001/',
    'http://localhost:3000/',
    'https://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'unparseable',
    'http://owner:secret@127.0.0.1:3000/',
  ])('refuses a different origin or a credentialed navigation: %s', (url) => {
    expect(localNavigation(url, 'http://127.0.0.1:3000')).toBe(false);
  });
});
