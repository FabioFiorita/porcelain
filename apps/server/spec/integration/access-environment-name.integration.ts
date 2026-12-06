import { renameEnvironmentResponseSchema } from '@porcelain/contracts/access';
import * as Schema from 'effect/Schema';
import { expect } from 'vite-plus/test';
import { apiError } from '../kit/answers.ts';
import {
  inventory,
  inventoryNotice,
  pairFromElsewhere,
  watching,
} from '../kit/reads.ts';
import { owner, read } from '../kit/requests.ts';
import { test } from '../kit/server-test.ts';
import { record, type HttpRequest, type Session } from '../kit/session.ts';

const managementRequired = apiError(
  403,
  'Forbidden',
  'This device cannot manage sharing. Allow it from a device with sharing access.',
);
const rename = (
  name: unknown,
  request: Pick<HttpRequest, 'auth' | 'headers'> = {},
) => ({
  method: 'PUT' as const,
  path: '/api/environment/name',
  body: { name },
  ...request,
});
const environment = async (session: Session) =>
  record((await inventory(session)).environment);

test('the owner names the environment with the spaces trimmed and live viewers hear of it', async ({
  session,
}) => {
  const connection = await watching(session);

  const response = await session.send(rename('  Workstation  '));

  expect(response.status).toBe(200);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(
        Schema.toEncoded(renameEnvironmentResponseSchema),
      ),
    ),
  );
  expect(response.body).toStrictEqual({ name: 'Workstation', custom: true });
  expect(await environment(session)).toStrictEqual({
    name: 'Workstation',
    custom: true,
  });
  expect(await connection.next(inventoryNotice)).toStrictEqual({
    type: 'inventory',
  });
});

test('the owner clears the name from its socket and it goes back to the host name', async ({
  session,
}) => {
  await read(session, rename('Workstation'));

  const response = await session.send(
    owner({ method: 'PUT', path: '/environment/name', body: { name: null } }),
  );

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ custom: false });
  expect(await environment(session)).toStrictEqual(record(response.body));
});

test('a device on another computer renames the environment only when it may manage sharing', async ({
  session,
}) => {
  const manager = await pairFromElsewhere(session, true);

  const renamed = await session.send(rename('Studio', manager.request));

  expect(renamed.status).toBe(200);
  expect(renamed.body).toStrictEqual({ name: 'Studio', custom: true });

  const reader = await pairFromElsewhere(session, false);
  const refused = await session.send(rename('Intruder', reader.request));

  expect(refused.status).toBe(403);
  expect(refused.body).toStrictEqual(managementRequired);
  expect(await environment(session)).toStrictEqual({
    name: 'Studio',
    custom: true,
  });
});
