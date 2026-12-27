import * as Schema from 'effect/Schema';
import {
  listAccessResponseSchema,
  readEnvironmentResponseSchema,
  readHealthResponseSchema,
  redeemPairingResponseSchema,
} from '@porcelain/contracts/access';
import { expect } from 'vite-plus/test';
import {
  apiError,
  credentialForm,
  revokedDevice,
  unauthenticated,
} from '../kit/answers.ts';
import { inventory } from '../kit/reads.ts';
import {
  issuePairing,
  owner,
  pairBrowser,
  pairDevice,
  read,
} from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { list, record, text, type Session } from '../kit/session.ts';

const APP = 'http://app.example';
const fromApp = { origin: APP };
const refusedFromApp = apiError(
  403,
  'Forbidden',
  `The origin ${APP} cannot write here`,
);
const managementRequired = apiError(
  403,
  'Forbidden',
  'This device cannot manage sharing. Allow it from a device with sharing access.',
);
const projectPath = (session: Session) => `/api/projects/${session.projectId}`;
const rename = (
  session: Session,
  name: string,
  request: {
    headers?: Record<string, string>;
    auth?: 'none' | { bearer: string } | { cookie: string };
  },
) => ({
  method: 'PATCH' as const,
  path: projectPath(session),
  body: { name },
  ...request,
});
const projectName = async (session: Session) =>
  record(list((await inventory(session)).projects)[0]).name;

test('a preflight from another origin is answered before any origin or credential check', async ({
  session,
}) => {
  const response = await session.send({
    method: 'OPTIONS',
    path: projectPath(session),
    auth: 'none',
    headers: {
      origin: APP,
      'access-control-request-method': 'PATCH',
      'access-control-request-headers': 'authorization, content-type',
    },
  });

  expect(response.status).toBe(204);
  expect(response.body).toBeUndefined();
  expect(response.headers['access-control-allow-origin']).toBe('*');
  expect(response.headers['access-control-allow-methods']).toBe(
    'GET, HEAD, POST, PUT, PATCH, DELETE',
  );
  expect(response.headers['access-control-allow-headers']).toBe(
    'authorization, content-type',
  );
  expect(response.headers['access-control-max-age']).toBe('600');
  expect(response.headers['access-control-allow-credentials']).toBeUndefined();
});

test('anonymous health preflights advertise only reads without authorization', async ({
  session,
}) => {
  for (const method of ['GET', 'HEAD']) {
    const response = await session.send({
      method: 'OPTIONS',
      path: '/api/health',
      auth: 'none',
      headers: { origin: APP, 'access-control-request-method': method },
    });

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['access-control-allow-methods']).toBe('GET, HEAD');
    expect(response.headers['access-control-allow-headers']).toBe(
      'content-type',
    );
  }

  const bearer = await session.send({
    method: 'OPTIONS',
    path: '/api/health',
    auth: 'none',
    headers: {
      origin: APP,
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'Authorization, content-type',
    },
  });
  expect(bearer.status).toBe(204);
  expect(bearer.headers['access-control-allow-methods']).toBe(
    'GET, HEAD, POST, PUT, PATCH, DELETE',
  );
  expect(bearer.headers['access-control-allow-headers']).toBe(
    'authorization, content-type',
  );
});

test('a page can read only the opaque health identity before pairing and needs a bearer for the environment descriptor', async ({
  session,
}) => {
  const anonymous = await session.send({
    method: 'GET',
    path: '/api/environment',
    headers: fromApp,
    auth: 'none',
  });
  const health = await session.send({
    method: 'GET',
    path: '/api/health',
    headers: fromApp,
    auth: 'none',
  });
  const bearer = await session.send({
    method: 'GET',
    path: '/api/environment',
    headers: fromApp,
  });
  const preflight = await session.send({
    method: 'OPTIONS',
    path: '/api/environment',
    auth: 'none',
    headers: { origin: APP, 'access-control-request-method': 'GET' },
  });

  expect(anonymous.status).toBe(200);
  expect(anonymous.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(
        Schema.toEncoded(readEnvironmentResponseSchema),
      ),
    ),
  );
  expect(anonymous.headers['access-control-allow-origin']).toBeUndefined();
  expect(health.status).toBe(200);
  expect(health.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(readHealthResponseSchema)),
    ),
  );
  expect(health.headers['access-control-allow-origin']).toBe('*');
  expect(bearer.status).toBe(200);
  expect(bearer.body).toStrictEqual(anonymous.body);
  expect(bearer.headers['access-control-allow-origin']).toBe('*');
  expect(preflight.status).toBe(404);
  expect(preflight.body).toStrictEqual(
    apiError(404, 'Not Found', 'Route OPTIONS:/api/environment not found'),
  );
  expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
});

test('unvalidated bearer credentials never disclose the environment descriptor across origins', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const device = await pairDevice(session, 'Revoked descriptor reader');
  await read(
    session,
    owner({
      method: 'POST',
      path: '/access/revoke',
      body: { id: device.deviceId },
    }),
  );
  const credentials = [
    { name: 'fabricated', value: 'x', answer: unauthenticated },
    { name: 'empty', value: '', answer: unauthenticated },
    {
      name: 'unknown',
      value: `pcd_00000000-0000-4000-8000-000000000000_${'a'.repeat(43)}`,
      answer: unauthenticated,
    },
    { name: 'revoked', value: device.credential, answer: revokedDevice },
  ];

  for (const credential of credentials) {
    for (const auth of ['none', { cookie }] as const) {
      const response = await session.send({
        method: 'GET',
        path: '/api/environment',
        headers: {
          ...fromApp,
          authorization: `Bearer ${credential.value}`,
        },
        auth,
      });

      expect(response.status, credential.name).toBe(401);
      expect(response.body, credential.name).toStrictEqual(credential.answer);
      expect(
        response.headers['access-control-allow-origin'],
        credential.name,
      ).toBeUndefined();
    }
  }
});

test('descriptor preflights allow authorization without granting access to the subsequent read', async ({
  session,
}) => {
  const preflight = await session.send({
    method: 'OPTIONS',
    path: '/api/environment',
    auth: 'none',
    headers: {
      ...fromApp,
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'authorization',
    },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers['access-control-allow-origin']).toBe('*');
  expect(preflight.headers['access-control-allow-headers']).toBe(
    'authorization, content-type',
  );
  expect(preflight.headers['access-control-allow-credentials']).toBeUndefined();

  const response = await session.send({
    method: 'GET',
    path: '/api/environment',
    headers: fromApp,
    auth: { bearer: 'x' },
  });
  expect(response.status).toBe(401);
  expect(response.body).toStrictEqual(unauthenticated);
  expect(response.headers['access-control-allow-origin']).toBeUndefined();
});

test('descriptor route aliases also validate the bearer before granting cross-origin access', async ({
  session,
}) => {
  for (const path of [
    '/api/environment/',
    '/api//environment',
    '/api/Environment',
    '/api/environment?probe=1',
  ]) {
    const response = await session.send({
      method: 'GET',
      path,
      headers: fromApp,
      auth: { bearer: 'x' },
    });

    expect(response.status, path).toBe(401);
    expect(response.body, path).toStrictEqual(unauthenticated);
    expect(
      response.headers['access-control-allow-origin'],
      path,
    ).toBeUndefined();
  }
});

test('public discovery stays available on the same origin and does not share cookie-authenticated metadata with another origin', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const paired = await session.send({
    method: 'GET',
    path: '/api/environment',
  });
  expect(paired.status).toBe(200);
  for (const headers of [{}, { origin: session.address }]) {
    const anonymous = await session.send({
      method: 'GET',
      path: '/api/environment',
      headers,
      auth: 'none',
    });

    expect(anonymous.status).toBe(200);
    expect(anonymous.body).toStrictEqual(paired.body);
    expect(anonymous.headers['access-control-allow-origin']).toBeUndefined();

    const unknown = await session.send({
      method: 'GET',
      path: '/api/environment',
      headers,
      auth: { bearer: 'x' },
    });
    expect(unknown.status).toBe(200);
    expect(unknown.body).toStrictEqual(paired.body);
    expect(unknown.headers['access-control-allow-origin']).toBe('*');
  }
  const cookieOnly = await session.send({
    method: 'GET',
    path: '/api/environment',
    headers: fromApp,
    auth: { cookie },
  });
  expect(cookieOnly.status).toBe(200);
  expect(cookieOnly.body).toStrictEqual(paired.body);
  expect(cookieOnly.headers['access-control-allow-origin']).toBeUndefined();
});

test('health stays anonymous when a caller presents an invalid bearer', async ({
  session,
}) => {
  for (const method of ['GET', 'HEAD'] as const) {
    const response = await session.send({
      method,
      path: '/api/health',
      headers: fromApp,
      auth: { bearer: 'x' },
    });

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    if (method === 'GET')
      expect(response.body).toEqual(
        expect.schemaMatching(
          Schema.toStandardSchemaV1(Schema.toEncoded(readHealthResponseSchema)),
        ),
      );
    else expect(response.body).toBeUndefined();
  }
  const inventory = await session.send({
    method: 'GET',
    path: '/api/inventory',
    headers: fromApp,
    auth: { bearer: 'x' },
  });
  expect(inventory.status).toBe(401);
  expect(inventory.body).toStrictEqual(unauthenticated);
});

test('a pairing redemption may be preflighted from another origin without allowing credentials', async ({
  session,
}) => {
  const response = await session.send({
    method: 'OPTIONS',
    path: '/api/pair',
    auth: 'none',
    headers: {
      origin: APP,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type',
    },
  });

  expect(response.status).toBe(204);
  expect(response.body).toBeUndefined();
  expect(response.headers['access-control-allow-origin']).toBe('*');
  expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  expect(response.headers['access-control-allow-methods']).toBe(
    'GET, HEAD, POST, PUT, PATCH, DELETE',
  );
  expect(response.headers['access-control-allow-headers']).toBe(
    'authorization, content-type',
  );
});

test('a bearer client on another origin, or on an opaque one, reads and writes', async ({
  session,
}) => {
  const before = await inventory(session);

  const listed = await session.send({
    method: 'GET',
    path: '/api/inventory',
    headers: fromApp,
  });
  const renamed = await session.send(
    rename(session, 'From the app', { headers: fromApp }),
  );
  const opaque = await session.send(
    rename(session, 'From a file page', { headers: { origin: 'null' } }),
  );

  expect(listed.status).toBe(200);
  expect(listed.body).toStrictEqual(before);
  expect(listed.headers['access-control-allow-origin']).toBe('*');
  expect(listed.headers['access-control-allow-credentials']).toBeUndefined();
  expect(renamed.status).toBe(200);
  expect(renamed.body).toStrictEqual({
    id: session.projectId,
    name: 'From the app',
  });
  expect(opaque.status).toBe(200);
  expect(opaque.body).toStrictEqual({
    id: session.projectId,
    name: 'From a file page',
  });
  expect(await projectName(session)).toBe('From a file page');
});

test('a bearer client on another origin reads whose session it holds until its device is revoked', async ({
  session,
}) => {
  const device = await pairDevice(session, 'Status check');
  const readSession = () =>
    session.send({
      method: 'GET',
      path: '/api/session',
      headers: fromApp,
      auth: { bearer: device.credential },
    });

  const paired = await readSession();
  await read(
    session,
    owner({
      method: 'POST',
      path: '/access/revoke',
      body: { id: device.deviceId },
    }),
  );
  const revoked = await readSession();

  expect(paired.status).toBe(200);
  expect(paired.body).toStrictEqual({
    kind: 'device',
    deviceId: device.deviceId,
  });
  expect(paired.headers['access-control-allow-origin']).toBe('*');
  expect(revoked.status).toBe(401);
  expect(revoked.body).toStrictEqual(revokedDevice);
  expect(revoked.headers['access-control-allow-origin']).toBe('*');
});

test('a cookie, no credential or an unknown bearer cannot write from another origin', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const name = await projectName(session);

  const withCookie = await session.send(
    rename(session, 'Cookie', { headers: fromApp, auth: { cookie } }),
  );
  const nobody = await session.send(
    rename(session, 'Nobody', { headers: fromApp, auth: 'none' }),
  );
  const unknown = await session.send(
    rename(session, 'Unknown', {
      headers: fromApp,
      auth: { bearer: 'pcd_not-a-device' },
    }),
  );

  expect(withCookie.status).toBe(403);
  expect(withCookie.body).toStrictEqual(refusedFromApp);
  expect(nobody.status).toBe(403);
  expect(nobody.body).toStrictEqual(refusedFromApp);
  expect(unknown.status).toBe(401);
  expect(unknown.body).toStrictEqual(unauthenticated);
  expect(await projectName(session)).toBe(name);
});

test('an empty or unknown bearer beside a valid cookie never authenticates by the cookie', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const name = await projectName(session);

  const empty = await session.send(
    rename(session, 'Empty bearer', {
      headers: { ...fromApp, authorization: 'Bearer ' },
      auth: { cookie },
    }),
  );
  const unknown = await session.send(
    rename(session, 'Unknown bearer', {
      headers: { ...fromApp, authorization: 'Bearer pcd_not-a-device' },
      auth: { cookie },
    }),
  );
  const here = await session.send(
    rename(session, 'Unknown bearer here', {
      headers: { authorization: 'Bearer pcd_not-a-device' },
      auth: { cookie },
    }),
  );

  expect(empty.status).toBe(401);
  expect(empty.body).toStrictEqual(unauthenticated);
  expect(unknown.status).toBe(401);
  expect(unknown.body).toStrictEqual(unauthenticated);
  expect(here.status).toBe(401);
  expect(here.body).toStrictEqual(unauthenticated);
  expect(await projectName(session)).toBe(name);
});

test('a bearer client from a host the server does not answer to is refused and changes nothing', async ({
  session,
}) => {
  const name = await projectName(session);

  const response = await session.send(
    rename(session, 'Rebound', {
      headers: { host: 'rebound.example', origin: 'http://rebound.example' },
    }),
  );

  expect(response.status).toBe(403);
  expect(response.body).toStrictEqual(
    apiError(
      403,
      'Forbidden',
      'This server does not answer to the host rebound.example',
    ),
  );
  expect(await projectName(session)).toBe(name);
});

test('a pairing code is redeemed from another origin without a cookie, bound to the route it reached', async ({
  session,
}) => {
  const ownerBefore = await read(session, {
    method: 'GET',
    path: '/access',
    target: 'owner',
  });
  const code = await issuePairing(session, 'Desktop app');
  const route = record(list(ownerBefore.devices)[0]).route;

  const response = await session.send({
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    headers: { ...fromApp, 'x-porcelain-browser': '1' },
    body: { code, platform: 'macOS' },
  });

  expect(response.status).toBe(200);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(redeemPairingResponseSchema)),
    ),
  );
  const body = record(response.body);
  expect(body.device).toMatchObject({
    label: 'Desktop app',
    platform: 'macOS',
  });
  expect(body.credential).toMatch(credentialForm);
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(response.headers['access-control-allow-origin']).toBe('*');
  const reading = await session.send({
    method: 'GET',
    path: '/api/inventory',
    headers: fromApp,
    auth: { bearer: text(body.credential) },
  });
  expect(reading.status).toBe(200);
  const owner = await read(session, {
    method: 'GET',
    path: '/access',
    target: 'owner',
  });
  expect(owner).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(listAccessResponseSchema)),
    ),
  );
  expect(
    list(owner.devices).filter(
      (device) => record(device).id === record(body.device).id,
    ),
  ).toMatchObject([{ label: 'Desktop app', route }]);
});

test('an unmanaged bearer client on another origin cannot administer sharing', async ({
  session,
}) => {
  const before = await read(session, {
    method: 'GET',
    path: '/access',
    target: 'owner',
  });

  const listed = await session.send({
    method: 'GET',
    path: '/api/access',
    headers: fromApp,
  });
  const revoked = await session.send({
    method: 'POST',
    path: '/api/access/revoke',
    headers: fromApp,
    body: { id: 'unknown' },
  });

  expect(listed.status).toBe(403);
  expect(listed.body).toStrictEqual(managementRequired);
  expect(revoked.status).toBe(403);
  expect(revoked.body).toStrictEqual(managementRequired);
  expect(
    await read(session, { method: 'GET', path: '/access', target: 'owner' }),
  ).toStrictEqual(before);
});
