import { expect, it } from 'vite-plus/test';
import { Effect, Option } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { COMMIT_MODEL_LENGTH } from '@porcelain/contracts/shared';
import {
  defaultPreferences,
  readPreferences,
  preferencesSchema,
} from './saved-preferences.ts';

it('uses the device default until a choice is saved', () => {
  const phone = { ...defaultPreferences, lineOverflow: 'wrap' as const };
  expect(readPreferences(null, phone).lineOverflow).toBe('wrap');
  expect(
    readPreferences(
      JSON.stringify({ ...defaultPreferences, lineOverflow: 'scroll' }),
      phone,
    ).lineOverflow,
  ).toBe('scroll');
});

it.each([null, '{}', 'not-json', 'null', '[]'])(
  'recovers unreadable or empty saved preferences: %s',
  (saved) => {
    expect(readPreferences(saved)).toEqual(defaultPreferences);
  },
);

it.each([
  ['commitModel', 12],
  ['commitModel', 'x'.repeat(COMMIT_MODEL_LENGTH + 1)],
  ['appearance', 'automatic'],
  ['diffStyle', 'side-by-side'],
  ['lineOverflow', true],
  ['codeSize', 14],
  ['documentsDefault', 'preview'],
  ['projectOrder', ['local/one', 2]],
] as const)(
  'repairs invalid %s without losing another valid field',
  (key, value) => {
    expect(
      readPreferences(
        JSON.stringify({
          ...defaultPreferences,
          commitModel: 'keep me',
          appearance: 'dark',
          [key]: value,
        }),
      ),
    ).toEqual({
      ...defaultPreferences,
      commitModel: 'keep me',
      appearance: 'dark',
      [key]: defaultPreferences[key],
    });
  },
);

it('reads and rewrites a browser record, dropping unknown fields and repairing only a bad one', async () => {
  const saved = {
    commitModel: 'model',
    appearance: 'light',
    diffStyle: 'split',
    lineOverflow: 'wrap',
    codeSize: 'large',
    whitespace: 'hide',
    documentsDefault: 'source',
    projectOrder: ['local/one'],
    notifyWalkthroughReady: true,
  } as const;
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const store = yield* KeyValueStore.KeyValueStore;
      const preferences = KeyValueStore.toSchemaStore(store, preferencesSchema);
      yield* store.set(
        'saved',
        JSON.stringify({ ...saved, archiveDeleteWorktree: false }),
      );
      yield* store.set(
        'damaged',
        JSON.stringify({ ...saved, diffStyle: 'side-by-side' }),
      );
      const read = yield* preferences.get('saved');
      yield* preferences.set('saved', Option.getOrThrow(read));
      return {
        read,
        rewritten: yield* store.get('saved'),
        damaged: yield* preferences.get('damaged'),
      };
    }).pipe(Effect.provide(KeyValueStore.layerMemory)),
  );
  expect(result).toEqual({
    read: Option.some(saved),
    rewritten: JSON.stringify(saved),
    damaged: Option.some({ ...saved, diffStyle: 'unified' }),
  });
});
