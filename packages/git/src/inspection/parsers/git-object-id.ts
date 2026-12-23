import { createHash } from 'node:crypto';

const SHA1_LENGTH = 40;

export function isGitObject(
  content: string | Uint8Array,
  byteLength: number,
  objectId: string,
): boolean {
  return (
    createHash(objectId.length === SHA1_LENGTH ? 'sha1' : 'sha256')
      .update(`blob ${byteLength}\0`)
      .update(content)
      .digest('hex') === objectId
  );
}
