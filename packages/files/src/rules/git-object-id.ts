import { createHash } from 'node:crypto';

const SHA1_LENGTH = 40;

export function isGitObject(
  file: { text: string; byteLength: number },
  objectId: string,
): boolean {
  return (
    createHash(objectId.length === SHA1_LENGTH ? 'sha1' : 'sha256')
      .update(`blob ${file.byteLength}\0`)
      .update(file.text, 'utf8')
      .digest('hex') === objectId
  );
}
