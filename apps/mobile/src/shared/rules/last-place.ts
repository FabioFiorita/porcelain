import * as Schema from 'effect/Schema';
import type { NavigationLevel } from './navigation-exits';
import { landingHref, tabRoots, type TabRoot } from './tab-href';

const lastPlaceSchema = Schema.fromJsonString(
  Schema.Struct({
    tab: Schema.Literals(tabRoots),
    restarted: Schema.Boolean,
    file: Schema.optionalKey(
      Schema.Struct({
        workspace: Schema.String,
        path: Schema.String,
        line: Schema.Int,
        pushed: Schema.Boolean,
      }),
    ),
  }),
);

export type LastPlace = typeof lastPlaceSchema.Type;

const decodeLastPlace = Schema.decodeOption(lastPlaceSchema);
export const writeLastPlace = Schema.encodeSync(lastPlaceSchema);

export function readLastPlace(saved: string | null): LastPlace | undefined {
  if (saved === null) return undefined;
  const read = decodeLastPlace(saved);
  return read._tag === 'Some' ? read.value : undefined;
}

function current(level: NavigationLevel | undefined) {
  const routes = level?.routes ?? [];
  return routes[level?.index ?? routes.length - 1];
}

export function shownTab(root: NavigationLevel | undefined): {
  tab: TabRoot;
  top: string | undefined;
} {
  let level = root;
  while (level && !level.routes?.some((route) => route.name === '(tabs)'))
    level = current(level)?.state;
  const tabs = level?.routes?.find((route) => route.name === '(tabs)');
  const tab = current(tabs?.state);
  return {
    tab: tabRoots.find((name) => tab?.name === `(${name})`) ?? 'walkthrough',
    top: current(tab?.state)?.name,
  };
}

export function lastPlaceHref({ tab, file }: LastPlace): string {
  return landingHref(tab, file?.pushed ? file : undefined);
}

export function bareLaunch(path: string): boolean {
  return /^(?:[a-z][a-z.+-]*:\/\/)?(?:expo-development-client)?\/*(?:\?.*)?$/.test(
    path,
  );
}
