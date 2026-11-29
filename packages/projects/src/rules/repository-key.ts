export function repositoryKeyFromOrigin(origin: string | undefined) {
  if (!origin) return undefined;
  const remote = origin.trim();
  if (remote.includes('\\')) return undefined;
  const scp = /^(?:[^@/:]+@)?(\[[\da-f:]+\]|[^/:]+):(?!\/\/)(.+)$/iu.exec(
    remote,
  );
  const absoluteScp = scp?.[2]?.startsWith('/') === true;
  const url = URL.parse(scp ? `ssh://${scp[1]}/${scp[2]}` : remote);
  if (
    !url?.hostname ||
    !['https:', 'http:', 'ssh:', 'git:'].includes(url.protocol)
  )
    return undefined;
  const host = url.host.toLowerCase();
  const path = url.pathname.replace(/^\/+|\/+$/gu, '').replace(/\.git$/u, '');
  if (!path || (scp && !absoluteScp && !path.includes('/'))) return undefined;
  const key = `${host}${absoluteScp ? '//' : '/'}${host === 'github.com' ? path.toLowerCase() : path}`;
  return key.length <= 512 ? key : undefined;
}
