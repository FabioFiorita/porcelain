import type { NavigationLevel } from './navigation-exits';

export function shownUnderSheets(
  root: NavigationLevel | undefined,
  routeKey: string,
) {
  for (let level = root; level;) {
    const routes = level.routes ?? [];
    const current = routes[level.index ?? routes.length - 1];
    const route =
      current?.name === '(tabs)'
        ? current
        : (routes.find((candidate) => candidate.name === '(tabs)') ?? current);
    if (!route) return false;
    if (route.key === routeKey) return true;
    level = route.state;
  }
  return false;
}
