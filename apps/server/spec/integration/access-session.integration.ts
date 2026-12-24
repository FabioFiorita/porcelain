import * as Schema from 'effect/Schema';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { expect } from 'vite-plus/test';
import {
  apiError,
  deviceCookieForm,
  revokedDevice,
  unauthenticated,
} from '../kit/answers.ts';
import { inventory } from '../kit/reads.ts';
import {
  issuePairing,
  pairBrowser,
  pairDevice,
  read,
} from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { list, record, type Session } from '../kit/session.ts';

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

test('disconnecting a browser ends the access its cookie gave and leaves other devices alone', async ({
  session,
}) => {
  const kept = await pairBrowser(session);
  const left = await pairBrowser(session);

  const response = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: { cookie: left.cookie },
    headers: { 'x-porcelain-browser': '1' },
  });
  const bearer = left.cookie.slice(left.cookie.indexOf('=') + 1);
  const after = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { bearer },
  });

  expect(response.status).toBe(204);
  expect(after.status).toBe(401);
  expect(after.body).toStrictEqual(revokedDevice);
  const remaining = (await devices(session)).map((device) => record(device).id);
  expect(remaining).toContain(kept.deviceId);
  expect(remaining).not.toContain(left.deviceId);
});

test('an app on another origin ends its own access with its credential, and a page cannot end one with a cookie', async ({
  session,
}) => {
  const app = await pairDevice(session, 'Desktop app');
  const browser = await pairBrowser(session);
  const elsewhere = { origin: 'http://app.example' };

  const refused = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: { cookie: browser.cookie },
    headers: { ...elsewhere, 'x-porcelain-browser': '1' },
  });
  const ended = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: { bearer: app.credential },
    headers: elsewhere,
  });

  expect(refused.status).toBe(403);
  expect(ended.status).toBe(204);
  expect(ended.headers['access-control-allow-origin']).toBe('*');
  const remaining = (await devices(session)).map((device) => record(device).id);
  expect(remaining).toContain(browser.deviceId);
  expect(remaining).not.toContain(app.deviceId);
});

test('pairing the same browser again replaces its earlier device and keeps the other pending links', async ({
  session,
}) => {
  const first = await pairBrowser(session);
  const pending = await issuePairing(session, 'Tablet');

  const second = await pairBrowser(session, {}, first.cookie);

  const remaining = (await devices(session)).map((device) => record(device).id);
  expect(remaining).toContain(second.deviceId);
  expect(remaining).not.toContain(first.deviceId);
  const tablet = await session.send({
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    body: { code: pending, platform: 'iPadOS' },
  });
  expect(tablet.status).toBe(200);
});

test('revoking a device also cancels every pairing link still pending', async ({
  session,
}) => {
  const device = await pairDevice(session, 'Lost laptop');
  const pending = await issuePairing(session, 'Made before it was lost');
  await read(session, {
    method: 'POST',
    path: '/access/revoke',
    target: 'owner',
    body: { id: device.deviceId },
  });

  const response = await session.send({
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    body: { code: pending, platform: 'iOS' },
  });

  expect(response.status).toBe(401);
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

test('clearing the session of a browser that is not paired expires its cookie and revokes nothing', async ({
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
