import { setEnvironmentIconResponseSchema } from '@porcelain/contracts/access';
import * as Schema from 'effect/Schema';
import { expect } from 'vite-plus/test';
import { apiError, invalidRequest } from '../kit/answers.ts';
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
const setIcon = (
  icon: unknown,
  request: Pick<HttpRequest, 'auth' | 'headers'> = {},
) => ({
  method: 'PUT' as const,
  path: '/api/environment/icon',
  body: { icon },
  ...request,
});
const rename = (name: unknown) => ({
  method: 'PUT' as const,
  path: '/api/environment/name',
  body: { name },
});
const environment = async (session: Session) =>
  record((await inventory(session)).environment);

test('the owner gives the environment an icon and live viewers hear of it', async ({
  session,
}) => {
  const connection = await watching(session);
  const { name } = await environment(session);

  const response = await session.send(setIcon('laptop'));

  expect(response.status).toBe(200);
  expect(response.body).toEqual(
    expect.schemaMatching(
      Schema.toStandardSchemaV1(
        Schema.toEncoded(setEnvironmentIconResponseSchema),
      ),
    ),
  );
  expect(response.body).toStrictEqual({ name, custom: false, icon: 'laptop' });
  expect(await environment(session)).toStrictEqual({
    name,
    custom: false,
    icon: 'laptop',
  });
  expect(await connection.next(inventoryNotice)).toStrictEqual({
    type: 'inventory',
  });
});

test('renaming keeps the icon and changing the icon keeps the name', async ({
  session,
}) => {
  await read(session, setIcon('server'));

  const renamed = await session.send(rename('Workstation'));
  const changed = await session.send(setIcon('cloud'));

  expect(renamed.status).toBe(200);
  expect(changed.status).toBe(200);
  expect(renamed.body).toStrictEqual({
    name: 'Workstation',
    custom: true,
    icon: 'server',
  });
  expect(changed.body).toStrictEqual({
    name: 'Workstation',
    custom: true,
    icon: 'cloud',
  });
  expect(await environment(session)).toStrictEqual({
    name: 'Workstation',
    custom: true,
    icon: 'cloud',
  });
});

test('the owner clears the icon from its socket and the environment has none', async ({
  session,
}) => {
  await read(session, setIcon('server'));

  const response = await session.send(
    owner({ method: 'PUT', path: '/environment/icon', body: { icon: null } }),
  );

  expect(response.status).toBe(200);
  expect(record(response.body)).not.toHaveProperty('icon');
  expect(await environment(session)).toStrictEqual(record(response.body));
});

test('an icon outside the set is refused and changes nothing', async ({
  session,
}) => {
  await read(session, setIcon('server'));

  const response = await session.send(setIcon('toaster'));

  expect(response.status).toBe(400);
  expect(response.body).toStrictEqual(invalidRequest);
  expect(await environment(session)).toMatchObject({ icon: 'server' });
});

test('a device on another computer changes the icon only when it may manage sharing', async ({
  session,
}) => {
  const manager = await pairFromElsewhere(session, true);
  const before = await environment(session);

  const changed = await session.send(setIcon('cloud', manager.request));

  expect(changed.status).toBe(200);
  expect(changed.body).toStrictEqual({ ...before, icon: 'cloud' });

  const reader = await pairFromElsewhere(session, false);
  const refused = await session.send(setIcon('server', reader.request));

  expect(refused.status).toBe(403);
  expect(refused.body).toStrictEqual(managementRequired);
  expect(await environment(session)).toStrictEqual({
    ...before,
    icon: 'cloud',
  });
});
