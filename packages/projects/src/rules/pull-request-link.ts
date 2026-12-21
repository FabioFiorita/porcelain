const PULL_LINK_LENGTH = 2048;
const PULL_PATH =
  /^\/([A-Za-z\d](?:[A-Za-z\d-]{0,38}))\/([A-Za-z\d._-]{1,100})\/pull\/([1-9]\d{0,9})(?:\/(?:files|checks|commits(?:\/[\da-f]{7,64})?))?\/?$/;

export function pullRequestLink(
  value: string,
): { repositoryKey: string; number: number } | undefined {
  if (value.length > PULL_LINK_LENGTH) return undefined;
  const url = URL.parse(value.trim()) ?? undefined;
  if (url === undefined || !url.href.startsWith('https://github.com/'))
    return undefined;
  const match = PULL_PATH.exec(url.pathname);
  const owner = match?.[1];
  const repository = match?.[2]?.replace(/\.git$/u, '');
  const number = Number(match?.[3]);
  if (
    owner === undefined ||
    repository === undefined ||
    /^\.*$/u.test(repository) ||
    !Number.isSafeInteger(number)
  )
    return undefined;
  return {
    repositoryKey: `github.com/${owner}/${repository}`.toLowerCase(),
    number,
  };
}
