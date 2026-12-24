import { SQLiteStorage } from 'expo-sqlite/kv-store';

const storage = new SQLiteStorage('porcelain-opened-notification.db');
const key = 'last-opened';

export function firstTimeOpened(identifier: string): boolean {
  if (storage.getItemSync(key) === identifier) return false;
  storage.setItemSync(key, identifier);
  return true;
}
