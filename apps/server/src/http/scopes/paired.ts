import type { HttpRouter } from 'effect/http';
import { compressReads } from '../hooks/compress-reads.ts';
import type { RequestContext } from '../request-context.ts';
import type { RequestBoundary } from '../server-factory.ts';
import { Effect, Layer } from 'effect';
import type { Limits } from '../../config/limits.ts';
import type { HttpApplication } from '../application.ts';
import {
  authenticate,
  type AuthenticateOptions,
} from '../hooks/authenticate.ts';
import {
  recognizeLocalRequest,
  type LocalDeviceOptions,
} from '../hooks/local-device.ts';
import {
  requireSharingManagement,
  type SharingManagementOptions,
} from '../hooks/sharing-management.ts';
import type { PreviewFileTickets } from '../hooks/preview-file-ticket.ts';
import { stampLiveRevision } from '../hooks/live-revision.ts';
import type { LiveRevision } from '../../ports/live-revision.ts';

export type PairedUseCases = {
  access: LocalDeviceOptions['access'] &
    SharingManagementOptions['access'] & {
      routes: {
        sharing: HttpApplication;
        session: HttpApplication;
        updates: HttpApplication;
        remoteAccess: HttpApplication;
        reviewGitSettings: HttpApplication;
      };
    };
  projects: HttpApplication;
  files: Layer.Layer<
    never,
    never,
    | Layer.Services<HttpApplication>
    | HttpRouter.Request<'Requires', RequestContext>
  >;
  previewFileTickets: PreviewFileTickets;
  liveRevision: Pick<LiveRevision, 'current'>;
  changes: HttpApplication;
  reviews: HttpApplication;
  gitActions: HttpApplication;
  walkthroughs: HttpApplication;
};
export function pairedScope(options: {
  boundary: RequestBoundary;
  application: PairedUseCases & AuthenticateOptions;
  limits: Limits;
}) {
  const { application, limits } = options;
  const authenticated = authenticate(
    application,
    {
      cookieMaxAgeSeconds: limits.access.device.cookieMaxAgeSeconds,
    },
    application.previewFileTickets,
  );
  return Layer.mergeAll(
    application.access.routes.sharing.pipe(
      Layer.provide(
        stampLiveRevision(
          application.liveRevision,
          authenticated.pipe(
            Effect.andThen(recognizeLocalRequest(application)),
            Effect.andThen(requireSharingManagement(application)),
          ),
        ).combine(options.boundary).layer,
      ),
    ),
    Layer.mergeAll(
      application.access.routes.updates,
      application.access.routes.remoteAccess,
      application.access.routes.reviewGitSettings,
    ).pipe(
      Layer.provide(
        stampLiveRevision(
          application.liveRevision,
          authenticated.pipe(
            Effect.andThen(recognizeLocalRequest(application)),
          ),
        ).combine(options.boundary).layer,
      ),
    ),
    application.access.routes.session.pipe(
      Layer.provide(
        stampLiveRevision(application.liveRevision, authenticated).combine(
          options.boundary,
        ).layer,
      ),
    ),
    Layer.mergeAll(
      application.walkthroughs,
      application.gitActions,
      application.reviews,
      application.files,
      application.changes,
      application.projects,
    ).pipe(
      Layer.provide(compressReads.layer),
      Layer.provide(
        stampLiveRevision(application.liveRevision, authenticated).combine(
          options.boundary,
        ).layer,
      ),
    ),
  );
}
