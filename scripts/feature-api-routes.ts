import * as shared from '@porcelain/contracts/shared';
import * as access from '@porcelain/contracts/access';
import * as changes from '@porcelain/contracts/changes';
import * as files from '@porcelain/contracts/files';
import * as gitActions from '@porcelain/contracts/git-actions';
import * as projects from '@porcelain/contracts/projects';
import { HttpApi } from 'effect/http-api';

export function featureApiEndpoints() {
  const apis: HttpApi.Top[] = [];
  for (const value of Object.values({
    ...shared,
    ...access,
    ...changes,
    ...files,
    ...gitActions,
    ...projects,
  }))
    if (HttpApi.isHttpApi(value)) apis.push(value);
  return apis.flatMap((api) =>
    Object.values(api.groups).flatMap((group) =>
      Object.entries(group.endpoints).map(([name, { method, path }]) => ({
        name,
        method,
        path,
      })),
    ),
  );
}

export function featureApiRoutes(): string[] {
  return [
    ...new Set(
      featureApiEndpoints().map(({ method, path }) => `${method} ${path}`),
    ),
  ].toSorted();
}
