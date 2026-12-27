import { SQLiteStorage } from 'expo-sqlite/kv-store';
import type { UnsentStorage } from '@porcelain/client/unsent';

const storage = new SQLiteStorage('porcelain-unsent.db');

export const deviceUnsentStorage: UnsentStorage = {
  read: (environmentId) => storage.getItemSync(environmentId),
  write: (environmentId, texts) => storage.setItemSync(environmentId, texts),
  remove: (environmentId) => void storage.removeItemSync(environmentId),
};
