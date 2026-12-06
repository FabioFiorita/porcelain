import { vi } from 'vite-plus/test';
import { read, receiptPath, waysInChange, worktreePath } from './requests.ts';
import {
  list,
  record,
  text,
  type HttpRequest,
  type Session,
} from './session.ts';

export const inventory = (session: Session) =>
  read(session, { method: 'GET', path: '/api/inventory' });

export type Changes = {
  statusToken: string;
  headOid: string | null;
  changes: { path: string; fingerprint: string | null }[];
};

export async function changes(session: Session): Promise<Changes> {
  const body = await read(session, {
    method: 'GET',
    path: worktreePath(session, '/changes'),
  });
  return {
    statusToken: text(body.statusToken),
    headOid: body.headOid === null ? null : text(body.headOid),
    changes: list(body.changes).map((entry) => {
      const change = record(entry);
      return {
        path: text(change.path),
        fingerprint:
          change.fingerprint === null ? null : text(change.fingerprint),
      };
    }),
  };
}

export async function fingerprintOf(session: Session, path: string) {
  const entry = (await changes(session)).changes.find(
    (change) => change.path === path,
  );
  if (!entry?.fingerprint) throw new Error(`${path} is not a readable change`);
  return entry.fingerprint;
}

export async function blobOf(session: Session, revision: string) {
  return (await session.git('rev-parse', revision)).trim();
}

export async function workingBlobOf(session: Session, path: string) {
  return (await session.git('hash-object', '--', path)).trim();
}

export async function head(session: Session) {
  return (await session.git('rev-parse', 'HEAD')).trim();
}

export function settledReceipt(session: Session, requestId: string) {
  return vi.waitFor(
    async () => {
      const response = await session.read({
        method: 'GET',
        path: receiptPath(session, requestId),
      });
      const receipt = record(response.body);
      if (receipt.state === 'running')
        throw new Error(`Git action ${requestId} did not settle`);
      return { status: response.status, receipt };
    },
    { timeout: 15_000, interval: 100 },
  );
}

export async function expectation(session: Session) {
  return {
    headOid: (await changes(session)).headOid,
    branch: session.fixture.branch,
    inProgress: null,
    mergeHeadOid: null,
  };
}

export async function receiptOf(session: Session, requestId: string) {
  return read(session, {
    method: 'GET',
    path: receiptPath(session, requestId),
  });
}

export async function threeCommits(session: Session) {
  await session.git('commit', '-am', 'Second commit', '-m', 'With a body');
  await session.git('mv', session.fixture.readme.path, 'GUIDE.md');
  await session.git('commit', '-m', 'Rename');
  const [rename, second, initial] = (await session.git('rev-list', 'HEAD'))
    .trim()
    .split('\n');
  if (!rename || !second || !initial) throw new Error('Expected three commits');
  return { rename, second, initial };
}

export async function watching(session: Session) {
  const connection = await session.live();
  await connection.next((notice) => notice.type === 'ready');
  await connection.follow({
    projects: [session.projectId],
    worktrees: [
      {
        projectId: session.projectId,
        worktreeId: session.worktreeId,
        paths: [session.fixture.readme.path],
      },
    ],
  });
  await connection.next((notice) => notice.type === 'subscribed');
  return connection;
}

export function eventually(
  session: Session,
  request: HttpRequest,
  accept: (body: Record<string, unknown>) => boolean,
) {
  return vi.waitFor(
    async () => {
      const body = await read(session, request);
      if (!accept(body))
        throw new Error(
          `${request.method} ${request.path} never reached the state`,
        );
      return body;
    },
    { timeout: 10_000, interval: 100 },
  );
}

export async function tunnelOn(session: Session, hostname: string) {
  await read(
    session,
    await waysInChange(session, {
      cloudflare: true,
      cloudflareHostname: hostname,
    }),
  );
  await eventually(
    session,
    { method: 'GET', path: '/api/remote-access' },
    (body) =>
      record(record(record(body.routes).cloudflare).status).kind === 'on',
  );
}

const TUNNEL_HOST = 'porcelain.example.com';

export async function pairFromElsewhere(
  session: Session,
  canManageSharing: boolean,
) {
  await tunnelOn(session, TUNNEL_HOST);
  const headers = { host: TUNNEL_HOST, origin: 'http://app.example' };
  const issued = await read(session, {
    method: 'POST',
    path: '/pairings',
    target: 'owner',
    body: {
      labels: ['MacBook'],
      addresses: [session.address],
      canManageSharing,
    },
  });
  const grant = record(list(issued.grants)[0]);
  const paired = await read(session, {
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    headers,
    body: { code: grant.code, platform: 'macOS' },
  });
  return {
    deviceId: text(record(paired.device).id),
    request: { auth: { bearer: text(paired.credential) }, headers },
  };
}

export function inventoryNotice(notice: Record<string, unknown>) {
  return notice.type === 'inventory';
}
