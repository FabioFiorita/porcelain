export function fileErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'This file could not be loaded. Try again.';
}

export function createEntryErrorMessage(
  folder: string,
  name: string,
  error: unknown,
) {
  const nested = name.slice(0, Math.max(0, name.lastIndexOf('/')));
  const missing = [folder, nested].filter(Boolean).join('/');
  return nested && isPathNotFound(error)
    ? `The folder ${missing} doesn’t exist. Create it first.`
    : fileErrorMessage(error);
}

export function surfaceErrorMessage(error: unknown) {
  return error instanceof Error && error.name === 'ConnectionError'
    ? error.message
    : 'This review surface could not be loaded. Try again.';
}

function isPathNotFound(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    '_tag' in error &&
    error._tag === 'PathNotFoundError'
  );
}
