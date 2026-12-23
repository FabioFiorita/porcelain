import { repositoryReference } from './repository-reference.ts';

export function symlinkDestination(
  link: string,
  target: string,
): string | undefined {
  if (target.startsWith('/')) return undefined;
  const reference = repositoryReference(
    link,
    target.split('/').map(encodeURIComponent).join('/'),
  );
  return reference.kind === 'repository' && reference.path !== link
    ? reference.path
    : undefined;
}
