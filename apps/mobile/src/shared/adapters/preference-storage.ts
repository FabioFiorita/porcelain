import { DeviceType, deviceType } from 'expo-device';
import { SQLiteStorage } from 'expo-sqlite/kv-store';
import { Cause, Effect, Schema } from 'effect';
import {
  defaultPreferences,
  PreferenceStorage,
  preferencesSchema,
  readPreferences,
} from '@porcelain/client/preferences';

const storage = new SQLiteStorage('porcelain-preferences.db');
const key = 'preferences';
const unsaved = {
  ...defaultPreferences,
  lineOverflow: deviceType === DeviceType.PHONE ? 'wrap' : 'scroll',
} as const;
const encode = Schema.encodeSync(Schema.fromJsonString(preferencesSchema));

export const preferenceStorage = PreferenceStorage.of({
  read: () =>
    Effect.try({
      try: () => readPreferences(storage.getItemSync(key), unsaved),
      catch: (cause) => new Cause.UnknownError(cause),
    }),
  write: (preferences) =>
    Effect.try({
      try: () => storage.setItemSync(key, encode(preferences)),
      catch: (cause) => new Cause.UnknownError(cause),
    }),
});
