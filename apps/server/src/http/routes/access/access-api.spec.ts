import { requestBoundary } from '../../server-factory.ts';
import { Effect, Layer } from 'effect';
import { Observability } from '../../../runtime/observability.ts';
import { untracedObservability } from '../../../../spec/kit/observability.ts';

const observability = Effect.runSync(
  Observability.pipe(Effect.provide(untracedObservability)),
);
import { expect, it } from 'vite-plus/test';
import { openHttpApplication } from '@porcelain/server/kit/http';
import { HttpRouter } from 'effect/http';
import { deliverBrowserCredential } from '../../hooks/browser-credential.ts';
import { IssuePairingUseCase } from '../../../use-cases/access/issue-pairing.ts';
import { ListAccessUseCase } from '../../../use-cases/access/list-access.ts';
import { ReadEnvironmentUseCase } from '../../../use-cases/access/read-environment.ts';
import { ReadHealthUseCase } from '../../../use-cases/access/read-health.ts';
import { ReadOwnerStatusUseCase } from '../../../use-cases/access/read-owner-status.ts';
import { ReadRemoteAccessUseCase } from '../../../use-cases/access/read-remote-access.ts';
import { ReadServiceUpdateUseCase } from '../../../use-cases/access/read-service-update.ts';
import { RedeemPairingUseCase } from '../../../use-cases/access/redeem-pairing.ts';
import { RenameEnvironmentUseCase } from '../../../use-cases/access/rename-environment.ts';
import { RevokeAccessUseCase } from '../../../use-cases/access/revoke-access.ts';
import { SetDeviceTrustUseCase } from '../../../use-cases/access/set-device-trust.ts';
import { SetEnvironmentIconUseCase } from '../../../use-cases/access/set-environment-icon.ts';
import { SetManagementPermissionUseCase } from '../../../use-cases/access/set-management-permission.ts';
import { SetRemoteAccessUseCase } from '../../../use-cases/access/set-remote-access.ts';
import { SetWaysInPermissionUseCase } from '../../../use-cases/access/set-ways-in-permission.ts';
import { StartServiceUpdateUseCase } from '../../../use-cases/access/start-service-update.ts';
import { accessRoutes } from './access-api.ts';

const environmentId = 'e0000000-0000-4000-8000-000000000001';
const deviceId = 'd0000000-0000-4000-8000-000000000001';

async function fixture(owner = false) {
  const calls: unknown[] = [];
  const routes = accessRoutes(
    { remove: () => undefined },
    { unpairedBodyBytes: 4096 },
  );
  const application = owner
    ? Layer.merge(routes.owner, routes.updates).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.mock(ListAccessUseCase, {
              execute: () => Effect.succeed({ grants: [], devices: [] }),
            }),
            Layer.mock(IssuePairingUseCase, {}),
            Layer.mock(RevokeAccessUseCase, {}),
            Layer.mock(SetDeviceTrustUseCase, {}),
            Layer.mock(SetWaysInPermissionUseCase, {}),
            Layer.mock(SetManagementPermissionUseCase, {}),
            Layer.mock(RenameEnvironmentUseCase, {}),
            Layer.mock(SetEnvironmentIconUseCase, {}),
            Layer.mock(ReadRemoteAccessUseCase, {}),
            Layer.mock(SetRemoteAccessUseCase, {}),
            Layer.mock(ReadOwnerStatusUseCase, {
              execute: () =>
                Effect.succeed({
                  address: 'http://127.0.0.1:4173',
                  dataDirectory: '/disposable',
                  pid: 1234,
                }),
            }),
            Layer.mock(ReadServiceUpdateUseCase, {
              execute: ({ refresh }) =>
                Effect.sync(() => {
                  calls.push({ refresh });
                  return {
                    managed: true,
                    version: '1.0.0',
                    latest: '1.1.0',
                    available: true,
                    running: false,
                    last: undefined,
                    canUpdate: true,
                  };
                }),
            }),
            Layer.mock(StartServiceUpdateUseCase, {}),
          ),
        ),
      )
    : Layer.merge(
        routes.public,
        routes.pairing.pipe(
          Layer.provide(
            HttpRouter.middleware((app) =>
              app.pipe(
                Effect.flatMap((response) =>
                  deliverBrowserCredential(
                    { cookieMaxAgeSeconds: 600 },
                    response,
                  ),
                ),
              ),
            ).combine(
              requestBoundary({
                principal: undefined,
                logger: { failure: () => undefined },
                observability,
                bodyBytes: 1024,
              }),
            ).layer,
          ),
        ),
      ).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.mock(ReadHealthUseCase, {
              execute: () => Effect.succeed({ status: 'ok', environmentId }),
            }),
            Layer.mock(ReadEnvironmentUseCase, {
              execute: () =>
                Effect.succeed({
                  environmentId,
                  name: 'Workstation',
                  version: undefined,
                  protocol: 1,
                }),
            }),
            Layer.mock(RedeemPairingUseCase, {
              execute: (input) =>
                Effect.sync(() => {
                  calls.push(input);
                  return {
                    device: {
                      id: deviceId,
                      label: 'iPad',
                      platform: 'iPadOS',
                      createdAt: '2026-10-05T03:00:00.000Z',
                    },
                    credential: 'pcd_test_secret',
                  };
                }),
            }),
          ),
        ),
      );
  const server = await openHttpApplication(
    application,
    owner ? { kind: 'owner' } : undefined,
  );
  return { server, calls, close: server.close };
}

it('serves public health without a caller and preserves explicit null for the absent version', async () => {
  const test = await fixture();
  try {
    const health = await test.server.send({
      method: 'GET',
      path: '/api/health',
    });
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', environmentId });
    const environment = await test.server.send({
      method: 'GET',
      path: '/api/environment',
    });
    expect(await environment.json()).toEqual({
      environmentId,
      name: 'Workstation',
      version: null,
      protocol: 1,
    });
  } finally {
    await test.close();
  }
});

it('delivers a browser pairing credential as a cookie and removes it from the JSON body', async () => {
  const test = await fixture();
  try {
    const response = await test.server.send({
      method: 'POST',
      path: '/api/pair',
      headers: { 'x-porcelain-browser': '1' },
      body: { code: 'pcp_test', platform: 'iPadOS' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      device: {
        id: deviceId,
        label: 'iPad',
        platform: 'iPadOS',
        createdAt: '2026-10-05T03:00:00.000Z',
      },
    });
    expect(response.headers.get('set-cookie')).toContain('pcd_test_secret');
    expect(test.calls).toEqual([
      { code: 'pcp_test', platform: 'iPadOS', route: 'lan' },
    ]);
  } finally {
    await test.close();
  }
});

it('rejects null optional input and malformed JSON before issuing a credential', async () => {
  const test = await fixture();
  try {
    const nulled = await test.server.send({
      method: 'POST',
      path: '/api/pair',
      body: { code: 'pcp_test', platform: 'iPadOS', label: null },
    });
    expect(nulled.status).toBe(400);
    const malformed = await test.server.send({
      method: 'POST',
      path: '/api/pair',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(malformed.status).toBe(400);
    expect(test.calls).toEqual([]);
  } finally {
    await test.close();
  }
});

it.each([
  ['an update read as automatic', '/api/service/update', false],
  [
    'an update read with refresh as asked by a person',
    '/api/service/update?refresh=true',
    true,
  ],
] as const)('treats %s', async (_name, path, refresh) => {
  const test = await fixture(true);
  try {
    expect((await test.server.send({ method: 'GET', path })).status).toBe(200);
    expect(test.calls).toEqual([{ refresh }]);
  } finally {
    await test.close();
  }
});

it('keeps the owner protocol at its original paths without adding an api prefix', async () => {
  const test = await fixture(true);
  try {
    const status = await test.server.send({ method: 'GET', path: '/status' });
    expect(status.status).toBe(200);
    expect(await status.json()).toEqual({
      address: 'http://127.0.0.1:4173',
      dataDirectory: '/disposable',
      pid: 1234,
    });
    const access = await test.server.send({ method: 'GET', path: '/access' });
    expect(access.status).toBe(200);
    expect(await access.json()).toEqual({ grants: [], devices: [] });
    const extra = await test.server.send({
      method: 'GET',
      path: '/api/status',
    });
    expect(extra.status).toBe(404);
  } finally {
    await test.close();
  }
});
