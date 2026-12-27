import type { DiffContent } from './changes.ts';

export function newFileContent(
  path: string,
  text: string,
): Extract<DiffContent, { patch: string }> {
  const header = `diff --git a/${path} b/${path}\nnew file mode 100644\n`;
  if (text === '') return { kind: 'metadata-only', patch: header };
  const ended = text.endsWith('\n');
  const lines = (ended ? text.slice(0, -1) : text).split('\n');
  const added = lines.map((line) => `+${line}\n`).join('');
  const ending = ended ? '' : '\\ No newline at end of file\n';
  return {
    kind: 'text',
    patch: `${header}--- /dev/null\n+++ b/${path}\n@@ -0,0 +1,${lines.length} @@\n${added}${ending}`,
  };
}
