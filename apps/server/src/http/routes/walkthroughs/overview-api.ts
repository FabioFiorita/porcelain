import { Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import {
  OwnerOverviewApi,
  WalkthroughOverviewApi,
} from '@porcelain/contracts/walkthroughs';
import { AddWalkthroughOverviewUseCase } from '../../../use-cases/walkthroughs/add-walkthrough-overview.ts';
import { CheckWalkthroughClaimsUseCase } from '../../../use-cases/walkthroughs/check-walkthrough-claims.ts';
import { ReadWalkthroughOverviewUseCase } from '../../../use-cases/walkthroughs/read-walkthrough-overview.ts';
import { ReadWalkthroughPageUseCase } from '../../../use-cases/walkthroughs/read-walkthrough-page.ts';
import { RemoveWalkthroughOverviewUseCase } from '../../../use-cases/walkthroughs/remove-walkthrough-overview.ts';
import { handlerAudit } from '../../diagnostics.ts';
import { requestBody, requestBodyLimit } from '../../hooks/request-body.ts';

const handlers = HttpApiBuilder.group(
  WalkthroughOverviewApi,
  'walkthroughOverview',
  Effect.fnUntraced(function* (handlers) {
    const read = yield* ReadWalkthroughOverviewUseCase;
    const readPage = yield* ReadWalkthroughPageUseCase;
    const remove = yield* RemoveWalkthroughOverviewUseCase;
    const check = yield* CheckWalkthroughClaimsUseCase;
    return handlers
      .handle('readWalkthroughOverview', ({ params }) => read.execute(params))
      .handle('readWalkthroughPage', ({ params }) => readPage.execute(params))
      .handle('removeWalkthroughOverview', ({ params, query }) =>
        remove.execute({ ...params, ...query }),
      )
      .handle('checkWalkthroughClaims', ({ params }) => check.execute(params));
  }),
);
export const overviewRoutes = HttpApiBuilder.layer(WalkthroughOverviewApi).pipe(
  Layer.provide(handlers),
  Layer.provide(handlerAudit.layer),
  Layer.provide(requestBody.layer),
);

const ownerHandlers = HttpApiBuilder.group(
  OwnerOverviewApi,
  'ownerOverview',
  Effect.fnUntraced(function* (handlers) {
    const add = yield* AddWalkthroughOverviewUseCase;
    const remove = yield* RemoveWalkthroughOverviewUseCase;
    return handlers
      .handle('addOverview', ({ query, payload }) =>
        add.execute({ ...query, ...payload }),
      )
      .handle('removeOverview', ({ query }) => remove.execute(query));
  }),
);
export const ownerOverviewRoutes = (limits: { overviewBodyBytes: number }) =>
  HttpApiBuilder.layer(OwnerOverviewApi).pipe(
    Layer.provide(ownerHandlers),
    Layer.provide(handlerAudit.layer),
    Layer.provide(requestBody.layer),
    Layer.provide(
      requestBodyLimit(
        OwnerOverviewApi.groups.ownerOverview.endpoints.addOverview,
        limits.overviewBodyBytes,
      ),
    ),
  );
