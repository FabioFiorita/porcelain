import { SQLiteStorage } from 'expo-sqlite/kv-store';
import {
  readLastPlace,
  writeLastPlace,
  type LastPlace,
} from '../rules/last-place';

const storage = new SQLiteStorage('porcelain-last-place.db');
const key = 'place';

export function saveLastPlace(place: LastPlace) {
  storage.setItemSync(key, writeLastPlace(place));
}

export function takeLastPlace(): LastPlace | undefined {
  const saved = storage.getItemSync(key);
  if (saved !== null) storage.removeItemSync(key);
  return readLastPlace(saved);
}
