import * as Schema from 'effect/Schema';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { expect } from 'vite-plus/test';
import { apiError, deviceCookieForm, unauthenticated } from '../kit/answers.ts';
import { inventory } from '../kit/reads.ts';
import { read, pairBrowser } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { list, type Session } from '../kit/session.ts';

async function devices(session: Session) {
  return list(
    (await read(session, { method: 'GET', path: '/access', target: 'owner' }))
      .devices,
  );
}

test('a browser device cookie reads the inventory exactly as the bearer credential does and is refreshed', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const before = await inventory(session);

  const response = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie },
  });

  expect(response.status).toBe(200);
  expect(response.body).toStrictEqual(before);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(readInventoryResponseSchema)),
    ),
  );
  expect(response.headers['set-cookie']).toMatch(deviceCookieForm);
});

test('a browser paired before each computer had its own cookie name stays signed in and moves to the new name', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);
  const credential = cookie.slice(cookie.indexOf('=') + 1);

  const response = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie: `porcelain_device=${credential}` },
  });

  expect(response.status).toBe(200);
  const [renewed, expired] = (response.headers['set-cookie'] ?? '').split('\n');
  expect(renewed).toMatch(deviceCookieForm);
  expect(expired).toBe(
    'porcelain_device=; Max-Age=0; Path=/api; HttpOnly; SameSite=Strict',
  );
});

test('a browser signed in to two computers at one address sends each its own cookie', async ({
  session,
}) => {
  const { cookie } = await pairBrowser(session);

  const response = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie: `porcelain_device_other=pcd_other; ${cookie}` },
  });

  expect(response.status).toBe(200);
});

test('a device cookie the server does not know is refused and sets no cookie', async ({
  session,
}) => {
  const response = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie: 'porcelain_device=pcd_unknown' },
  });

  expect(response.status).toBe(401);
  expect(response.body).toStrictEqual(unauthenticated);
  expect(response.headers['set-cookie']).toBeUndefined();
});

test('clearing the session without the browser request header is refused and sets no cookie', async ({
  session,
}) => {
  const response = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: 'none',
  });

  expect(response.status).toBe(403);
  expect(response.body).toStrictEqual(
    apiError(403, 'Forbidden', 'Browser request header required'),
  );
  expect(response.headers['set-cookie']).toBeUndefined();
});

test('clearing the session from a browser expires its cookie without revoking any device', async ({
  session,
}) => {
  const before = await devices(session);

  const response = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: 'none',
    headers: { 'x-porcelain-browser': '1' },
  });

  expect(response.status).toBe(204);
  expect(response.body).toBeUndefined();
  expect(response.headers['set-cookie']).toMatch(
    /^porcelain_device_[0-9a-f-]{36}=; Max-Age=0; Path=\/api; HttpOnly; SameSite=Strict\nporcelain_device=; Max-Age=0; Path=\/api; HttpOnly; SameSite=Strict$/,
  );
  expect(await devices(session)).toStrictEqual(before);
});
