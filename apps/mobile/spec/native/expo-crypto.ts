export function randomUUID() {
  return crypto.randomUUID();
}

export function getRandomBytes(length: number) {
  return crypto.getRandomValues(new Uint8Array(length));
}
