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

const sectionNames = ['Tests', 'Docs', 'Data and config', 'Assets'] as const;
type SectionName = (typeof sectionNames)[number];

export type SupportingSection<File> = {
  name: SectionName;
  files: readonly File[];
};

export function supportingSection(path: string): SectionName | undefined {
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

export function splitSupportingFiles<File>(
  files: readonly File[],
  apart: boolean,
  pathOf: (file: File) => string,
): { code: readonly File[]; sections: readonly SupportingSection<File>[] } {
  if (!apart) return { code: files, sections: [] };
  const named = files.map((file) => ({
    file,
    section: supportingSection(pathOf(file)),
  }));
  const inSection = (name: SectionName | undefined) =>
    named.flatMap(({ file, section }) => (section === name ? [file] : []));
  return {
    code: inSection(undefined),
    sections: sectionNames
      .map((name) => ({ name, files: inSection(name) }))
      .filter((section) => section.files.length > 0),
  };
}

export function codeFirst<File>(
  files: readonly File[],
  apart: boolean,
  pathOf: (file: File) => string,
): readonly File[] {
  const { code, sections } = splitSupportingFiles(files, apart, pathOf);
  return [...code, ...sections.flatMap((section) => section.files)];
}
