import * as Schema from 'effect/Schema';
import { readInventoryResponseSchema } from '@porcelain/contracts/projects';
import { expect } from 'vite-plus/test';
import { deviceCookieForm, otherWayIn } from '../kit/answers.ts';
import { tunnelOn } from '../kit/reads.ts';
import { issuePairing } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record, type HttpRequest } from '../kit/session.ts';

const TUNNEL_HOST = 'porcelain.example.com';
const TUNNEL_PAGE = `https://${TUNNEL_HOST}`;
const secureCookieForm = new RegExp(
  deviceCookieForm.source.replace('; HttpOnly;', '; HttpOnly; Secure;'),
);
const STRICT_TRANSPORT = 'max-age=31536000';

const throughTunnel = { host: TUNNEL_HOST, origin: TUNNEL_PAGE };

function attempt(
  code: string,
  headers: Record<string, string> = {},
): HttpRequest {
  return {
    method: 'POST',
    path: '/api/pair',
    auth: 'none',
    headers,
    body: { code, platform: 'iOS' },
  };
}

function cookieOf(header: string | undefined) {
  const cookie = /porcelain_device_[^=;]+=[^;]+/.exec(header ?? '')?.[0];
  if (!cookie) throw new Error('Pairing set no device cookie');
  return cookie;
}

test('a browser that pairs through the tunnel keeps a secure cookie and is told to use HTTPS only', async ({
  session,
}) => {
  await tunnelOn(session, TUNNEL_HOST);
  const code = await issuePairing(session, 'Phone');

  const response = await session.send(
    attempt(code, {
      ...throughTunnel,
      'x-porcelain-browser': '1',
    }),
  );

  expect(response.status).toBe(200);
  expect(record(response.body).device).toMatchObject({
    label: 'Phone',
    platform: 'iOS',
  });
  expect(response.headers['set-cookie']).toMatch(secureCookieForm);
  expect(response.headers['strict-transport-security']).toBe(STRICT_TRANSPORT);
});

test('the cookie a tunnel visitor sends back stays for HTTPS only and works only through the tunnel', async ({
  session,
}) => {
  const paired = await session.read(
    attempt(await issuePairing(session, 'Tablet'), {
      ...throughTunnel,
      'x-porcelain-browser': '1',
    }),
  );
  const cookie = cookieOf(paired.headers['set-cookie']);

  const tunnelRead = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie },
    headers: throughTunnel,
  });
  const directRead = await session.send({
    method: 'GET',
    path: '/api/inventory',
    auth: { cookie },
  });

  expect(tunnelRead.status).toBe(200);
  expect(tunnelRead.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(Schema.toEncoded(readInventoryResponseSchema)),
    ),
  );
  expect(tunnelRead.headers['set-cookie']).toMatch(secureCookieForm);
  expect(tunnelRead.headers['strict-transport-security']).toBe(
    STRICT_TRANSPORT,
  );
  expect(directRead.status).toBe(401);
  expect(directRead.body).toStrictEqual(otherWayIn);
  expect(directRead.headers['set-cookie']).toBeUndefined();
});
