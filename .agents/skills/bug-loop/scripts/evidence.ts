import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { extname, join } from 'node:path';
import { Refusal } from '../../verify-core/cli.ts';
import { Redactor } from '../../verify-core/evidence.ts';
import type { Evidence } from './case.ts';

const signatures: Record<string, (bytes: Buffer) => boolean> = {
  '.png': (bytes) =>
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  '.jpg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  '.jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  '.webm': (bytes) =>
    bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
  '.mp4': (bytes) => bytes.subarray(4, 8).toString('latin1') === 'ftyp',
  '.mov': (bytes) => bytes.subarray(4, 8).toString('latin1') === 'ftyp',
  '.gif': (bytes) => bytes.subarray(0, 4).toString('latin1') === 'GIF8',
};
const textual = new Set(['.txt', '.json', '.md', '.log', '.http']);

export const images = new Set(['.png', '.jpg', '.jpeg', '.gif']);

function checkEvidence(file: string, bytes: Buffer): void {
  const extension = extname(file).toLowerCase();
  if (bytes.length === 0) throw new Refusal(`${file} is empty`);
  const signature = signatures[extension];
  if (signature !== undefined) {
    if (!signature(bytes))
      throw new Refusal(`${file} is not a real ${extension.slice(1)} file`);
    return;
  }
  if (!textual.has(extension))
    throw new Refusal(
      `${file}: evidence is a screenshot (.png, .jpg, .gif), a recording (.webm, .mp4, .mov) or a transcript (.txt, .json, .md, .log, .http)`,
    );
}

export function intake(
  files: readonly string[],
  folder: string,
  label: string,
): Evidence[] {
  const redactor = new Redactor([]);
  return files.map((source, index) => {
    if (!existsSync(source) || !statSync(source).isFile())
      throw new Refusal(`${source} does not exist`);
    const bytes = readFileSync(source);
    checkEvidence(source, bytes);
    const file = `${label}-${index + 1}${extname(source).toLowerCase()}`;
    const target = join(folder, file);
    if (textual.has(extname(source).toLowerCase()))
      writeFileSync(target, redactor.text(bytes.toString('utf8')), {
        mode: 0o600,
      });
    else copyFileSync(source, target);
    return {
      file,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      captured: statSync(source).mtime.toISOString(),
    };
  });
}
