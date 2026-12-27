import { requestBody, requestBodyLimit } from '../../hooks/request-body.ts';
import { handlerAudit } from '../../diagnostics.ts';
import {
  PublicAccessApi,
  BrowserAccessApi,
  PairingApi,
  SessionApi,
  ServiceUpdatesApi,
  RemoteAccessApi,
  ReviewGitSettingsApi,
  SharingApi,
  OwnerAccessApi,
} from '@porcelain/contracts/access';
import type {
  IssuePairingRequest,
  RevokeAccessRequest,
  SetDeviceTrustRequest,
  SetWaysInPermissionRequest,
  SetManagementPermissionRequest,
  RenameEnvironmentRequest,
  SetEnvironmentIconRequest,
} from '@porcelain/contracts/access';
import { type SetRemoteAccessRequest } from '@porcelain/contracts/access';
import { RequestCaller, RequestConnection } from '@porcelain/contracts/shared';
import { requestCredential } from '../../hooks/authenticate.ts';
import {
  closeOnceAnswered,
  type DeviceConnectionCloser,
} from '../../hooks/end-device-access.ts';
import { RequestContext } from '../../request-context.ts';
import { EndDeviceAccessUseCase } from '../../../use-cases/access/end-device-access.ts';
import { Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { IssueLiveTicketUseCase } from '../../../use-cases/access/issue-live-ticket.ts';
import { IssuePairingUseCase } from '../../../use-cases/access/issue-pairing.ts';
import { ListAccessUseCase } from '../../../use-cases/access/list-access.ts';
import { ReadEnvironmentUseCase } from '../../../use-cases/access/read-environment.ts';
import { ReadHealthUseCase } from '../../../use-cases/access/read-health.ts';
import { ReadOwnerStatusUseCase } from '../../../use-cases/access/read-owner-status.ts';
import { ReadRemoteAccessUseCase } from '../../../use-cases/access/read-remote-access.ts';
import { ReadServiceUpdateUseCase } from '../../../use-cases/access/read-service-update.ts';
import { ReadSessionUseCase } from '../../../use-cases/access/read-session.ts';
import { RedeemPairingUseCase } from '../../../use-cases/access/redeem-pairing.ts';
import { RenameEnvironmentUseCase } from '../../../use-cases/access/rename-environment.ts';
import { SetEnvironmentIconUseCase } from '../../../use-cases/access/set-environment-icon.ts';
import { ReadReviewGitSettingsUseCase } from '../../../use-cases/access/read-review-git-settings.ts';
import { SaveReviewGitSettingsUseCase } from '../../../use-cases/access/save-review-git-settings.ts';
import { RevokeAccessUseCase } from '../../../use-cases/access/revoke-access.ts';
import { SetNotificationsUseCase } from '../../../use-cases/access/set-notifications.ts';
import { SetDeviceTrustUseCase } from '../../../use-cases/access/set-device-trust.ts';
import { SetRemoteAccessUseCase } from '../../../use-cases/access/set-remote-access.ts';
import { SetManagementPermissionUseCase } from '../../../use-cases/access/set-management-permission.ts';
import { SetWaysInPermissionUseCase } from '../../../use-cases/access/set-ways-in-permission.ts';
import { StartServiceUpdateUseCase } from '../../../use-cases/access/start-service-update.ts';

const administrationHandlers = Effect.gen(function* () {
  const listAccess = yield* ListAccessUseCase;
  const issuePairing = yield* IssuePairingUseCase;
  const revokeAccess = yield* RevokeAccessUseCase;
  const setDeviceTrust = yield* SetDeviceTrustUseCase;
  const setWaysInPermission = yield* SetWaysInPermissionUseCase;
  const setManagementPermission = yield* SetManagementPermissionUseCase;
  const renameEnvironment = yield* RenameEnvironmentUseCase;
  const setEnvironmentIcon = yield* SetEnvironmentIconUseCase;
  return {
    listAccess: () =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* listAccess.execute({ viewer, route, local });
      }),
    issuePairing: ({ payload }: { payload: IssuePairingRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* issuePairing.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    revokeAccess: ({ payload }: { payload: RevokeAccessRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* revokeAccess.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    setDeviceTrust: ({ payload }: { payload: SetDeviceTrustRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* setDeviceTrust.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    setWaysInPermission: ({
      payload,
    }: {
      payload: SetWaysInPermissionRequest;
    }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* setWaysInPermission.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    setManagementPermission: ({
      payload,
    }: {
      payload: SetManagementPermissionRequest;
    }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* setManagementPermission.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    renameEnvironment: ({ payload }: { payload: RenameEnvironmentRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* renameEnvironment.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
    setEnvironmentIcon: ({ payload }: { payload: SetEnvironmentIconRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { route, local } = yield* RequestConnection;
        return yield* setEnvironmentIcon.execute({
          ...payload,
          viewer,
          route,
          local,
        });
      }),
  };
});

const remoteAccessHandlers = Effect.gen(function* () {
  const readRemoteAccess = yield* ReadRemoteAccessUseCase;
  const setRemoteAccess = yield* SetRemoteAccessUseCase;
  return {
    readRemoteAccess: () =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { local, route } = yield* RequestConnection;
        return yield* readRemoteAccess.execute({
          viewer,
          local,
          route,
        });
      }),
    setRemoteAccess: ({ payload }: { payload: SetRemoteAccessRequest }) =>
      Effect.gen(function* () {
        const viewer = yield* RequestCaller;
        const { local, route } = yield* RequestConnection;
        return yield* setRemoteAccess.execute({
          ...payload,
          viewer,
          local,
          route,
        });
      }),
  };
});

const pairedRemoteAccess = HttpApiBuilder.group(
  RemoteAccessApi,
  'remoteAccess',
  Effect.fnUntraced(function* (handlers) {
    const remoteAccess = yield* remoteAccessHandlers;
    return handlers
      .handle('readRemoteAccess', remoteAccess.readRemoteAccess)
      .handle('setRemoteAccess', remoteAccess.setRemoteAccess);
  }),
);

const ownerRemoteAccess = HttpApiBuilder.group(
  OwnerAccessApi,
  'remoteAccess',
  Effect.fnUntraced(function* (handlers) {
    const remoteAccess = yield* remoteAccessHandlers;
    return handlers
      .handle('readRemoteAccess', remoteAccess.readRemoteAccess)
      .handle('setRemoteAccess', remoteAccess.setRemoteAccess);
  }),
);

const sharingAdministration = HttpApiBuilder.group(
  SharingApi,
  'administration',
  Effect.fnUntraced(function* (handlers) {
    const administration = yield* administrationHandlers;
    return handlers
      .handle('listAccess', administration.listAccess)
      .handle('issuePairing', administration.issuePairing)
      .handle('revokeAccess', administration.revokeAccess)
      .handle('setDeviceTrust', administration.setDeviceTrust)
      .handle('setManagementPermission', administration.setManagementPermission)
      .handle('setWaysInPermission', administration.setWaysInPermission)
      .handle('renameEnvironment', administration.renameEnvironment)
      .handle('setEnvironmentIcon', administration.setEnvironmentIcon);
  }),
);

const ownerAdministration = HttpApiBuilder.group(
  OwnerAccessApi,
  'administration',
  Effect.fnUntraced(function* (handlers) {
    const administration = yield* administrationHandlers;
    return handlers
      .handle('listAccess', administration.listAccess)
      .handle('issuePairing', administration.issuePairing)
      .handle('revokeAccess', administration.revokeAccess)
      .handle('setDeviceTrust', administration.setDeviceTrust)
      .handle('setManagementPermission', administration.setManagementPermission)
      .handle('setWaysInPermission', administration.setWaysInPermission)
      .handle('renameEnvironment', administration.renameEnvironment)
      .handle('setEnvironmentIcon', administration.setEnvironmentIcon);
  }),
);

const publicHandlers = HttpApiBuilder.group(
  PublicAccessApi,
  'publicAccess',
  Effect.fnUntraced(function* (handlers) {
    const readHealth = yield* ReadHealthUseCase;
    const readEnvironment = yield* ReadEnvironmentUseCase;
    return handlers
      .handle('readHealth', () => readHealth.execute())
      .handle('readEnvironment', () => readEnvironment.execute());
  }),
);

function browserHandlers(connections: DeviceConnectionCloser) {
  return HttpApiBuilder.group(
    BrowserAccessApi,
    'browserAccess',
    Effect.fnUntraced(function* (handlers) {
      const endDeviceAccess = yield* EndDeviceAccessUseCase;
      return handlers.handle('clearBrowserSession', () =>
        Effect.gen(function* () {
          const context = yield* RequestContext;
          const credential = requestCredential(context);
          if (!credential) return undefined;
          closeOnceAnswered(
            context,
            connections,
            yield* endDeviceAccess.execute({ credential }),
          );
          return undefined;
        }).pipe(Effect.uninterruptible),
      );
    }),
  );
}

const pairingHandlers = HttpApiBuilder.group(
  PairingApi,
  'pairing',
  Effect.fnUntraced(function* (handlers) {
    const redeemPairing = yield* RedeemPairingUseCase;
    return handlers.handle('redeemPairing', ({ payload }) =>
      Effect.flatMap(RequestConnection, ({ route }) =>
        redeemPairing.execute({ ...payload, route }),
      ),
    );
  }),
);

const sessionHandlers = HttpApiBuilder.group(
  SessionApi,
  'session',
  Effect.fnUntraced(function* (handlers) {
    const readSession = yield* ReadSessionUseCase;
    const issueLiveTicket = yield* IssueLiveTicketUseCase;
    const setNotifications = yield* SetNotificationsUseCase;
    return handlers
      .handle('readSession', () =>
        Effect.flatMap(RequestCaller, (viewer) =>
          readSession.execute({ viewer }),
        ),
      )
      .handle('issueLiveTicket', () =>
        Effect.gen(function* () {
          const viewer = yield* RequestCaller;
          const { route } = yield* RequestConnection;
          return yield* issueLiveTicket.execute({ viewer, route });
        }),
      )
      .handle('setNotifications', ({ payload }) =>
        Effect.flatMap(RequestCaller, (viewer) =>
          setNotifications.execute({ ...payload, viewer }),
        ),
      );
  }),
);

const updatesHandlers = HttpApiBuilder.group(
  ServiceUpdatesApi,
  'serviceUpdates',
  Effect.fnUntraced(function* (handlers) {
    const readServiceUpdate = yield* ReadServiceUpdateUseCase;
    const startServiceUpdate = yield* StartServiceUpdateUseCase;
    return handlers
      .handle('readServiceUpdate', ({ query }) =>
        Effect.gen(function* () {
          const viewer = yield* RequestCaller;
          const { local } = yield* RequestConnection;
          return yield* readServiceUpdate.execute({
            viewer,
            local,
            refresh: query.refresh === 'true',
          });
        }),
      )
      .handle('startServiceUpdate', ({ payload }) =>
        Effect.gen(function* () {
          const viewer = yield* RequestCaller;
          const { local } = yield* RequestConnection;
          return yield* startServiceUpdate.execute({
            version: payload.version,
            viewer,
            local,
          });
        }),
      );
  }),
);

const reviewGitSettingsHandlers = HttpApiBuilder.group(
  ReviewGitSettingsApi,
  'reviewGitSettings',
  Effect.fnUntraced(function* (handlers) {
    const readReviewGitSettings = yield* ReadReviewGitSettingsUseCase;
    const saveReviewGitSettings = yield* SaveReviewGitSettingsUseCase;
    return handlers
      .handle('readReviewGitSettings', () => readReviewGitSettings.execute())
      .handle('saveReviewGitSettings', ({ payload }) =>
        Effect.gen(function* () {
          const viewer = yield* RequestCaller;
          const { local } = yield* RequestConnection;
          return yield* saveReviewGitSettings.execute({
            viewer,
            local,
            change: payload,
          });
        }),
      );
  }),
);

const ownerStatus = HttpApiBuilder.group(
  OwnerAccessApi,
  'ownerStatus',
  Effect.fnUntraced(function* (handlers) {
    const readOwnerStatus = yield* ReadOwnerStatusUseCase;
    return handlers.handle('readOwnerStatus', () => readOwnerStatus.execute());
  }),
);

export function accessRoutes(
  connections: DeviceConnectionCloser,
  limits: { unpairedBodyBytes: number },
) {
  return {
    public: HttpApiBuilder.layer(PublicAccessApi).pipe(
      Layer.provide(publicHandlers),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    browser: HttpApiBuilder.layer(BrowserAccessApi).pipe(
      Layer.provide(browserHandlers(connections)),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
      Layer.provide(
        requestBodyLimit(
          BrowserAccessApi.groups.browserAccess.endpoints.clearBrowserSession,
          limits.unpairedBodyBytes,
        ),
      ),
    ),
    pairing: HttpApiBuilder.layer(PairingApi).pipe(
      Layer.provide(pairingHandlers),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
      Layer.provide(
        requestBodyLimit(
          PairingApi.groups.pairing.endpoints.redeemPairing,
          limits.unpairedBodyBytes,
        ),
      ),
    ),
    session: HttpApiBuilder.layer(SessionApi).pipe(
      Layer.provide(sessionHandlers),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    updates: HttpApiBuilder.layer(ServiceUpdatesApi).pipe(
      Layer.provide(updatesHandlers),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    remoteAccess: HttpApiBuilder.layer(RemoteAccessApi).pipe(
      Layer.provide(pairedRemoteAccess),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    reviewGitSettings: HttpApiBuilder.layer(ReviewGitSettingsApi).pipe(
      Layer.provide(reviewGitSettingsHandlers),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    sharing: HttpApiBuilder.layer(SharingApi).pipe(
      Layer.provide(sharingAdministration),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
    owner: HttpApiBuilder.layer(OwnerAccessApi).pipe(
      Layer.provide(
        Layer.mergeAll(ownerAdministration, ownerRemoteAccess, ownerStatus),
      ),
      Layer.provide(handlerAudit.layer),
      Layer.provide(requestBody.layer),
    ),
  };
}
