import { disableRandomUUID } from '../kit/insecure-origin.ts';

export function withoutRandomUUID(
  onTestFinished: (restore: () => void) => void,
) {
  const descriptor = Object.getOwnPropertyDescriptor(
    Crypto.prototype,
    'randomUUID',
  );
  disableRandomUUID();
  onTestFinished(() => {
    if (descriptor)
      Object.defineProperty(Crypto.prototype, 'randomUUID', descriptor);
  });
}
