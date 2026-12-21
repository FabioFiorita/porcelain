import type { MoveProblem } from '../models/file.ts';

export function moveProblem(
  path: string,
  destination: string,
): MoveProblem | undefined {
  return destination === path || destination.startsWith(`${path}/`)
    ? { kind: 'into-itself' }
    : undefined;
}
