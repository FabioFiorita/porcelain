let copied: string | undefined;

export function clipboardText() {
  return copied;
}

export function forgetClipboard() {
  copied = undefined;
}

export function setStringAsync(text: string) {
  copied = text;
  return Promise.resolve(true);
}
