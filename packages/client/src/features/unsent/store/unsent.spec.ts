import { AtomRegistry } from 'effect/reactivity';
import { expect, it } from 'vite-plus/test';
import { unsentStorage, unsentTexts, type UnsentStorage } from './unsent.ts';

function computerStorage() {
  const saved = new Map<string, string>();
  return {
    saved,
    storage: {
      read: (key) => saved.get(key) ?? null,
      write: (key, texts) => void saved.set(key, texts),
      remove: (key) => void saved.delete(key),
    } satisfies UnsentStorage,
  };
}

const opened = (storage: UnsentStorage) =>
  AtomRegistry.make({ initialValues: [[unsentStorage, storage]] });
const texts = unsentTexts('computer');

it('brings typed words back after a restart until they are dropped', () => {
  const { storage, saved } = computerStorage();
  const before = opened(storage);
  before.set(texts, { first: { text: 'Why two?', about: { line: 3 } } });
  before.set(texts, { empty: { text: '  ' } });
  expect(before.get(texts)).toHaveProperty('empty');

  const after = opened(storage);
  expect(after.get(texts)).toEqual({
    first: { text: 'Why two?', about: { line: 3 } },
  });
  after.set(texts, { first: undefined });
  expect(after.get(texts)).toEqual({});
  expect(saved.size).toBe(0);
});

it('keeps what another tab wrote in the meantime', () => {
  const { storage } = computerStorage();
  const [one, two] = [opened(storage), opened(storage)];
  one.get(texts);
  two.get(texts);
  one.set(texts, { first: { text: 'From one tab' } });
  two.set(texts, { second: { text: 'From the other' } });
  expect(opened(storage).get(texts)).toEqual({
    first: { text: 'From one tab' },
    second: { text: 'From the other' },
  });
});

it('keeps the words in memory when they cannot be saved, and ignores a damaged save', () => {
  const full: UnsentStorage = {
    read: () => '{"first":',
    write: () => {
      throw new Error('The storage is full.');
    },
    remove: () => undefined,
  };
  const registry = opened(full);
  expect(registry.get(texts)).toEqual({});
  registry.set(texts, { first: { text: 'One' } });
  registry.set(texts, { second: { text: 'Two' } });
  expect(registry.get(texts)).toEqual({
    first: { text: 'One' },
    second: { text: 'Two' },
  });
});
