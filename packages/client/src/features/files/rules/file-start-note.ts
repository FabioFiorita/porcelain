const KIBIBYTE = 1024;
const MEBIBYTE = 1024 * KIBIBYTE;

export function fileStartNote(start: { text: string; byteLength: number }) {
  const shown = new TextEncoder().encode(start.text).length;
  return `This file is ${size(start.byteLength)}, so only its first ${size(shown)} is shown and it can't be edited here.`;
}

function size(bytes: number) {
  return bytes < MEBIBYTE
    ? `${Math.max(1, Math.round(bytes / KIBIBYTE))} KB`
    : `${(bytes / MEBIBYTE).toFixed(1)} MB`;
}
