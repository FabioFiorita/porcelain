import type { CommentAnchor } from '@porcelain/client/comments/rules';
import type { RenderLine } from '../../../shared/rules/render-model';

export function commentedLines({
  side,
  start,
  text,
}: Extract<CommentAnchor, { kind: 'lines' }>): readonly RenderLine[] {
  return text.split('\n').map((line, index) => {
    const number = start + index;
    return {
      id: String(number),
      text: line,
      ...(side === 'deletions'
        ? { kind: 'removed' as const, oldLine: number }
        : { newLine: number }),
    };
  });
}
