import { globSync, readFileSync } from 'node:fs';
import { featureApiEndpoints } from './feature-api-routes.ts';

const contracts = globSync('packages/contracts/src/**/*.ts')
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const pathConstants = new Map(
  [...contracts.matchAll(/export const (\w+) = '(\/api\/[^']+)'/g)].map(
    ([, name, path]) => [path, name],
  ),
);
const callers = globSync([
  'apps/{web,mobile,desktop}/src/**/*.{ts,tsx}',
  'apps/server/src/{adapters,cli,installer}/**/*.ts',
  'packages/client/src/**/*.ts',
])
  .filter((path) => !/\.spec\.ts$|\/demo-transport\.ts$/.test(path))
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const uncalled = new Set(
  featureApiEndpoints()
    .filter(
      ({ name, path }) =>
        !new RegExp(`\\b(${name}|${pathConstants.get(path) ?? name})\\b`).test(
          callers,
        ) &&
        !new RegExp(`['"\`]${path.replaceAll(/:\w+/g, '[^/]+')}['"\`?]`).test(
          callers,
        ),
    )
    .map(({ name, method, path }) => `${name} (${method} ${path})`),
);

for (const endpoint of uncalled)
  process.stderr.write(
    `${endpoint}: delete this endpoint and what serves it, or call it, because no app or command uses it.\n`,
  );
if (uncalled.size > 0) process.exitCode = 1;
else process.stdout.write('Every endpoint has a caller.\n');
