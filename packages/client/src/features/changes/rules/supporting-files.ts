const testDirectories = new Set([
  'spec',
  'specs',
  'test',
  'tests',
  'e2e',
  'fixtures',
  'testdata',
  '__tests__',
  '__fixtures__',
  '__mocks__',
  '__snapshots__',
]);
const testName =
  /\.(?:spec|test|browser)\.[^.]+$|_(?:test|spec)\.[^.]+$|^test_.+\.py$|(?:Test|Tests|Spec)\.(?:java|kt|cs|swift|scala)$|\.snap$/;
const docsName =
  /\.(?:md|mdx|rst|adoc|license)$|^(?:licen[cs]e|notice|copying)$/i;
const dataName =
  /\.(?:jsonc?|jsonl|ndjson|csv|tsv|grit|lockb?|br|gz|zip)$|^(?:pnpm-lock\.yaml|go\.sum|\.gitignore)$/i;
const assetName = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|pdf)$/i;

const sectionNames = [
  'Tests',
  'Docs',
  'Data and config',
  'Assets',
  'Deleted',
] as const;
export type SupportingSectionName = (typeof sectionNames)[number];

export type SupportingSection<File> = {
  name: SupportingSectionName;
  files: readonly File[];
};

export type ChangedFile = { path: string; deleted: boolean };

export function branchChangedFile(file: {
  path: string;
  status: string;
}): ChangedFile {
  return { path: file.path, deleted: file.status === 'deleted' };
}

export function worktreeChangedFile(file: {
  path: string;
  comparisons: readonly object[];
}): ChangedFile {
  return {
    path: file.path,
    deleted:
      file.comparisons.length > 0 &&
      file.comparisons.every(
        (change) => 'kind' in change && change.kind === 'deleted',
      ),
  };
}

export function supportingSection({
  path,
  deleted,
}: ChangedFile): SupportingSectionName | undefined {
  if (deleted) return 'Deleted';
  const folders = path.split('/');
  const name = folders.pop() ?? '';
  if (
    testName.test(name) ||
    folders.some((folder) => testDirectories.has(folder))
  )
    return 'Tests';
  if (docsName.test(name)) return 'Docs';
  if (name === 'package.json') return undefined;
  if (dataName.test(name)) return 'Data and config';
  if (assetName.test(name)) return 'Assets';
  return undefined;
}

export function groupChangedFiles<File>(
  files: readonly File[],
  apart: boolean,
  describe: (file: File) => ChangedFile,
): {
  code: readonly File[];
  sections: readonly SupportingSection<File>[];
  ordered: readonly File[];
  sectionOf: (path: string) => SupportingSectionName | undefined;
} {
  const named = files.map((file) => {
    const changed = describe(file);
    return { file, path: changed.path, section: supportingSection(changed) };
  });
  const inSection = (name: SupportingSectionName | undefined) =>
    named.flatMap(({ file, section }) => (section === name ? [file] : []));
  const code = inSection(undefined);
  if (!apart || code.length === 0)
    return {
      code: files,
      sections: [],
      ordered: files,
      sectionOf: () => undefined,
    };
  const sections = sectionNames
    .map((name) => ({ name, files: inSection(name) }))
    .filter((section) => section.files.length > 0);
  const byPath = new Map(named.map(({ path, section }) => [path, section]));
  return {
    code,
    sections,
    ordered: [...code, ...sections.flatMap((section) => section.files)],
    sectionOf: (path) => byPath.get(path),
  };
}
