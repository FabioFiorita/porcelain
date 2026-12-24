import * as Schema from 'effect/Schema';
import { listAccessResponseSchema } from '@porcelain/contracts/access';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { expect } from 'vite-plus/test';
import { otherWayIn, revokedDevice } from '../kit/answers.ts';
import { tunnelOn } from '../kit/reads.ts';
import { issuePairing, pairDevice } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { list, record, text } from '../kit/session.ts';

const TUNNEL_HOST = 'porcelain.example.com';
const throughTunnel = { host: TUNNEL_HOST, origin: `https://${TUNNEL_HOST}` };
const inventoryRead = { method: 'GET', path: '/api/inventory' } as const;

test('the device paired on this computer is refused through the tunnel', async ({
  session,
}) => {
  await tunnelOn(session, TUNNEL_HOST);

  const direct = await session.send(inventoryRead);
  const tunnelled = await session.send({
    ...inventoryRead,
    headers: throughTunnel,
  });

  expect(direct.status).toBe(200);
  expect(direct.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(readInventoryResponseSchema)),
    ),
  );
  expect(tunnelled.status).toBe(401);
  expect(tunnelled.body).toStrictEqual(otherWayIn);
});

test('a device paired through the tunnel works only through the tunnel', async ({
  session,
}) => {
  const code = await issuePairing(session, 'Travel phone');

  const response = await session.send({
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    headers: throughTunnel,
    body: { code, platform: 'iOS' },
  });

  expect(response.status).toBe(200);
  expect(record(response.body).device).toMatchObject({
    label: 'Travel phone',
    platform: 'iOS',
  });
  const bearer = text(record(response.body).credential);
  const tunnelRead = await session.send({
    ...inventoryRead,
    auth: { bearer },
    headers: throughTunnel,
  });
  expect(tunnelRead.status).toBe(200);
  expect(tunnelRead.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(readInventoryResponseSchema)),
    ),
  );
  const directRead = await session.send({ ...inventoryRead, auth: { bearer } });
  expect(directRead.status).toBe(401);
  expect(directRead.body).toStrictEqual(otherWayIn);
});

test('the listing names the route each device was paired over', async ({
  session,
}) => {
  const response = await session.send({ method: 'GET', path: '/api/access' });

  expect(response.status).toBe(200);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(listAccessResponseSchema)),
    ),
  );
  expect(
    list(record(response.body).devices).map((device) => ({
      label: record(device).label,
      route: record(device).route,
    })),
  ).toStrictEqual([
    { label: session.fixture.device.label, route: 'loopback' },
    { label: 'Travel phone', route: 'tunnel' },
  ]);
});

test('a device ends its own access whichever way in it uses to say so', async ({
  session,
}) => {
  const { credential: bearer } = await pairDevice(
    session,
    'Returned phone',
    throughTunnel,
  );

  const ended = await session.send({
    method: 'DELETE',
    path: '/api/session',
    auth: { bearer },
  });
  const after = await session.send({
    ...inventoryRead,
    auth: { bearer },
    headers: throughTunnel,
  });

  expect(ended.status).toBe(204);
  expect(after.status).toBe(401);
  expect(after.body).toStrictEqual(revokedDevice);
});

test('a device turns its notifications on and off, and no listing shows its token', async ({
  session,
}) => {
  const { credential: bearer } = await pairDevice(session, 'Notified phone');
  const set = (token: string | null) =>
    session.send({
      method: 'PUT',
      path: '/api/session/notifications',
      auth: { bearer },
      body: { token },
    });

  const on = await set('ExponentPushToken[fixture]');
  const listing = await session.send({ method: 'GET', path: '/api/access' });
  const off = await set(null);
  const malformed = await set('https://push.example.com/fixture');

  expect(on.status).toBe(204);
  expect(listing.status).toBe(200);
  expect(JSON.stringify(listing.body)).toContain('Notified phone');
  expect(JSON.stringify(listing.body)).not.toContain('PushToken');
  expect(off.status).toBe(204);
  expect(malformed.status).toBe(400);
});
