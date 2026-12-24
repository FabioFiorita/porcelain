import * as Schema from 'effect/Schema';
import {
  readReviewGitSettingsResponseSchema,
  saveReviewGitSettingsResponseSchema,
} from '@porcelain/contracts/access';
import { expect } from 'vite-plus/test';
import { apiError, invalidRequest, revokedDevice } from '../kit/answers.ts';
import { inventoryNotice, watching } from '../kit/reads.ts';
import { pairDevice, read } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import type { HttpRequest, Session } from '../kit/session.ts';

const SETTINGS_PATH = '/api/review-git-settings';
const APP = 'http://app.example';
const defaults = {
  pullStrategy: 'merge',
  collapseSpecs: true,
  archiveDeleteWorktree: true,
  archiveDeleteLocalBranch: true,
  archiveDeleteRemoteBranch: false,
};
const trustRequired = apiError(
  403,
  'Forbidden',
  'An owner must trust this device on the computer that runs Porcelain before it can change Changes & Git settings',
);
const current: HttpRequest = { method: 'GET', path: SETTINGS_PATH };
function save(
  body: unknown,
  request: Omit<HttpRequest, 'method' | 'path' | 'body'> = {},
): HttpRequest {
  return { method: 'PATCH', path: SETTINGS_PATH, body, ...request };
}
const fromPhone = (credential: string) => ({
  auth: { bearer: credential },
  headers: { origin: APP },
});

async function trustedDevice(session: Session, label: string) {
  const device = await pairDevice(session, label);
  await read(session, {
    method: 'POST',
    path: '/access/trust',
    target: 'owner',
    body: { id: device.deviceId, trusted: true },
  });
  return device;
}

test('a computer starts with the defaults, and the first change reaches live viewers', async ({
  session,
}) => {
  const before = await session.send(current);
  const connection = await watching(session);

  const response = await session.send(save({ collapseSpecs: false }));

  expect(before.status).toBe(200);
  expect(before.body).toStrictEqual({ revision: 0, settings: defaults });
  expect(response.status).toBe(200);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(
        Schema.toEncoded(saveReviewGitSettingsResponseSchema),
      ),
    ),
  );
  expect(response.body).toStrictEqual({
    revision: 1,
    settings: { ...defaults, collapseSpecs: false },
  });
  expect(await read(session, current)).toStrictEqual(response.body);
  expect(await connection.next(inventoryNotice)).toStrictEqual({
    type: 'inventory',
  });
});

test('two devices changing different settings both keep their change', async ({
  session,
}) => {
  const phone = await trustedDevice(session, 'Phone');
  const starting = Schema.decodeUnknownSync(
    readReviewGitSettingsResponseSchema,
  )(await read(session, current));

  const fromHere = await session.send(save({ pullStrategy: 'rebase' }));
  const fromAway = await session.send(
    save({ archiveDeleteRemoteBranch: true }, fromPhone(phone.credential)),
  );
  const seenByPhone = await session.send({
    ...current,
    ...fromPhone(phone.credential),
  });

  expect([fromHere.status, fromAway.status, seenByPhone.status]).toStrictEqual([
    200, 200, 200,
  ]);
  const merged = {
    revision: starting.revision + 2,
    settings: {
      ...starting.settings,
      pullStrategy: 'rebase',
      archiveDeleteRemoteBranch: true,
    },
  };
  expect(fromAway.body).toStrictEqual(merged);
  expect(seenByPhone.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(
        Schema.toEncoded(readReviewGitSettingsResponseSchema),
      ),
    ),
  );
  expect(seenByPhone.body).toStrictEqual(merged);
});

test('an untrusted device reads the settings but cannot change them, from another origin or through a relay', async ({
  session,
}) => {
  const phone = await pairDevice(session, 'Untrusted phone');
  const starting = await read(session, current);

  const reading = await session.send({
    ...current,
    ...fromPhone(phone.credential),
  });
  const changing = await session.send(
    save({ archiveDeleteRemoteBranch: true }, fromPhone(phone.credential)),
  );
  const relayed = await session.send(
    save(
      { archiveDeleteRemoteBranch: true },
      { headers: { 'x-forwarded-for': '203.0.113.9' } },
    ),
  );

  expect(reading.status).toBe(200);
  expect(reading.body).toStrictEqual(starting);
  expect(changing.status).toBe(403);
  expect(changing.body).toStrictEqual(trustRequired);
  expect(relayed.status).toBe(403);
  expect(relayed.body).toStrictEqual(trustRequired);
  expect(await read(session, current)).toStrictEqual(starting);
});

test('a revoked device can neither read nor change the settings', async ({
  session,
}) => {
  const phone = await trustedDevice(session, 'Lost phone');
  const before = await read(session, current);
  await read(session, {
    method: 'POST',
    path: '/access/revoke',
    target: 'owner',
    body: { id: phone.deviceId },
  });

  const reading = await session.send({
    ...current,
    ...fromPhone(phone.credential),
  });
  const changing = await session.send(
    save({ archiveDeleteRemoteBranch: true }, fromPhone(phone.credential)),
  );

  expect([reading.status, changing.status]).toStrictEqual([401, 401]);
  expect(changing.body).toStrictEqual(revokedDevice);
  expect(await read(session, current)).toStrictEqual(before);
});

test.for([
  { name: 'an empty change', body: {} },
  { name: 'an unknown setting', body: { theme: 'dark' } },
  { name: 'an unknown pull strategy', body: { pullStrategy: 'squash' } },
  {
    name: 'a setting that is not a boolean',
    body: { archiveDeleteWorktree: 'yes' },
  },
  {
    name: 'a known setting beside an unknown one',
    body: { collapseSpecs: false, theme: 'dark' },
  },
])('$name is refused and saves nothing', async ({ body }, { session }) => {
  const before = await read(session, current);

  const response = await session.send(save(body));

  expect(response.status).toBe(400);
  expect(response.body).toStrictEqual(invalidRequest);
  expect(await read(session, current)).toStrictEqual(before);
});
