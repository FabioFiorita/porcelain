import { describe, expect, it } from 'vite-plus/test';
import { areUniqueLines, followedLines } from './followed-lines.ts';

const file = [
  'export function total(items) {',
  '  const prices = items.map(price);',
  '  return null;',
  '}',
  'export function first(items) {',
  '  return null;',
  '}',
].join('\n');
const quote = {
  start: 2,
  end: 2,
  text: '  const prices = items.map(price);',
  unique: true,
};

describe('lines a comment quotes', () => {
  it('finds them again below lines that were added above', () => {
    expect(followedLines(`// one\r\n// two\r\n${file}`, quote)).toEqual({
      start: 4,
      end: 4,
    });
  });

  it('never moves them when another place could be meant', () => {
    const above = `// one\n${file}`;
    expect(
      followedLines(above, { ...quote, unique: undefined }),
    ).toBeUndefined();
    expect(followedLines(`${above}\n${quote.text}`, quote)).toBeUndefined();
    expect(
      followedLines(above.replace('.map(price)', '.map(cost)'), quote),
    ).toBeUndefined();
  });

  it('marks only telling lines that appear once', () => {
    expect(areUniqueLines(file, quote)).toBe(true);
    expect(areUniqueLines(file, { ...quote, start: 3, end: 3 })).toBe(false);
    expect(
      areUniqueLines(file, { start: 3, end: 3, text: '  return null;' }),
    ).toBe(false);
    expect(areUniqueLines('a\n}\nb', { start: 2, end: 2, text: '}' })).toBe(
      false,
    );
  });
});
