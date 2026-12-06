const databases = new Map<string, Map<string, string>>();
const secrets = new Map<string, string>();

export class SQLiteStorage {
  private readonly items: Map<string, string>;

  constructor(name: string) {
    const existing = databases.get(name);
    this.items = existing ?? new Map<string, string>();
    if (!existing) databases.set(name, this.items);
  }

  getItemSync(key: string) {
    return this.items.get(key) ?? null;
  }

  setItemSync(key: string, value: string) {
    this.items.set(key, value);
  }

  removeItemSync(key: string) {
    this.items.delete(key);
  }

  getItemAsync(key: string) {
    return Promise.resolve(this.getItemSync(key));
  }

  setItemAsync(key: string, value: string) {
    this.setItemSync(key, value);
    return Promise.resolve();
  }

  removeItemAsync(key: string) {
    this.removeItemSync(key);
    return Promise.resolve();
  }
}

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'WHEN_UNLOCKED_THIS_DEVICE_ONLY';

export function getItemAsync(key: string) {
  return Promise.resolve(secrets.get(key) ?? null);
}

export function setItemAsync(key: string, value: string) {
  secrets.set(key, value);
  return Promise.resolve();
}

export function deleteItemAsync(key: string) {
  secrets.delete(key);
  return Promise.resolve();
}
