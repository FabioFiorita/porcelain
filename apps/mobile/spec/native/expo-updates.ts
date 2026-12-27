type Answer = 'update' | 'nothing' | 'offline';

const listeners = new Set<() => void>();
const device: { answer: Answer; restarts: number } = {
  answer: 'nothing',
  restarts: 0,
};

export const isEnabled = true;
export let latestContext = { isUpdatePending: false };

function changePending(isUpdatePending: boolean) {
  latestContext = { isUpdatePending };
  for (const listener of listeners) listener();
}

export function publishUpdate(answer: Answer) {
  device.answer = answer;
  device.restarts = 0;
  changePending(false);
}

export const updateRestarts = () => device.restarts;

export function addUpdatesStateChangeListener(listener: () => void) {
  listeners.add(listener);
  return { remove: () => listeners.delete(listener) };
}

export function checkForUpdateAsync() {
  return device.answer === 'offline'
    ? Promise.reject(new Error('The update server could not be reached.'))
    : Promise.resolve({
        isAvailable: device.answer === 'update',
        isRollBackToEmbedded: false,
      });
}

export function fetchUpdateAsync() {
  changePending(true);
  return Promise.resolve({ isNew: true });
}

export function reloadAsync() {
  device.restarts += 1;
  return new Promise(() => undefined);
}
