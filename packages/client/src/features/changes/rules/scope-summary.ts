import { counted } from './counted.ts';

export function reviewScopeSummary({
  base,
  commits,
  files,
  uncommitted,
}: {
  base: string;
  commits: number;
  files: number;
  uncommitted: number;
}) {
  const committed = [
    ...(commits > 0 ? [counted(commits, 'commit')] : []),
    ...(files > 0 ? [counted(files, 'file')] : []),
  ].join(' · ');
  return [
    ...(committed ? [`${committed} since ${base}`] : []),
    ...(uncommitted > 0 ? [`${uncommitted} uncommitted`] : []),
  ].join(' · ');
}
