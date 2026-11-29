export function disableRandomUUID() {
  const prototype = Reflect.getPrototypeOf(globalThis.crypto);
  if (prototype) Reflect.deleteProperty(prototype, 'randomUUID');
  if (typeof globalThis.crypto.randomUUID !== 'undefined')
    throw new Error(
      'This fixture requires crypto.randomUUID to be unavailable.',
    );
}
