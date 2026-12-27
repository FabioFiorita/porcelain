import type { UnsentStorage } from '@porcelain/client/unsent';

const key = (environmentId: string) => `porcelain.unsent:${environmentId}`;

export const browserUnsentStorage: UnsentStorage = {
  read: (environmentId) => localStorage.getItem(key(environmentId)),
  write: (environmentId, texts) =>
    localStorage.setItem(key(environmentId), texts),
  remove: (environmentId) => localStorage.removeItem(key(environmentId)),
};
