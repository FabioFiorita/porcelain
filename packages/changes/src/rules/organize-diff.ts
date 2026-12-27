import type {
  DiffGroup,
  OrganizableFile,
  ProposedDiffGroup,
} from '../models/diff-organization.ts';

const FILE_PATCH_BYTES = 12_000;
const SHORTEST_PATCH_BYTES = 400;

export const knownWithoutReading = ({ edit }: OrganizableFile) =>
  edit === 'none' || edit === 'imports';

export function knownGroups(files: readonly OrganizableFile[]): DiffGroup[] {
  const known = (edit: OrganizableFile['edit'], title: string, why: string) => {
    const paths = files.filter((file) => file.edit === edit);
    return paths.length === 0
      ? []
      : [{ title, why, look: false, paths: paths.map(({ path }) => path) }];
  };
  return [
    ...known('none', 'Moved', 'Git finds the same content in a new place.'),
    ...known('imports', 'Only imports', 'No other line changed.'),
  ];
}

function patchText({ content }: OrganizableFile, bytes: number) {
  if (content === undefined || content.kind === 'binary')
    return '(no text to show)';
  if (content.kind === 'omitted') return `(left out: ${content.reason})`;
  return content.patch.length > bytes
    ? `${content.patch.slice(0, bytes)}\n(cut, ${content.patch.length} characters in all)`
    : content.patch;
}

export function organizeEvidence(
  files: readonly OrganizableFile[],
  maxBytes: number,
) {
  const bytes = Math.max(
    SHORTEST_PATCH_BYTES,
    Math.min(FILE_PATCH_BYTES, Math.floor(maxBytes / files.length)),
  );
  return files
    .map((file, index) => {
      const from =
        file.oldPath === undefined || file.oldPath === file.path
          ? ''
          : `, was ${file.oldPath}`;
      return `### File ${index + 1}: ${file.path} (${file.status}${from})\n${patchText(file, bytes)}`;
    })
    .join('\n\n');
}

export function organizedGroups(
  proposed: readonly ProposedDiffGroup[],
  files: readonly OrganizableFile[],
): DiffGroup[] {
  const left = new Map(files.map(({ path }, index) => [index + 1, path]));
  const inOrder = [
    ...proposed.filter(({ look }) => look),
    ...proposed.filter(({ look }) => !look),
  ];
  const groups = inOrder.flatMap(({ title, why, look, files: numbers }) => {
    const paths = numbers.flatMap((number) => {
      const path = left.get(number);
      left.delete(number);
      return path === undefined ? [] : [path];
    });
    return paths.length === 0
      ? []
      : [{ title: title.trim(), why: why.trim(), look, paths }];
  });
  const missed = [...left.values()];
  return missed.length === 0
    ? groups
    : [
        {
          title: 'Not sorted',
          why: 'The agent left these files out, so check them yourself.',
          look: true,
          paths: missed,
        },
        ...groups,
      ];
}
