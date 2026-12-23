import type { useNavigationContainerRef } from 'expo-router';
import { AppState } from 'react-native';
import { Atom } from 'effect/reactivity';
import { restartingApp } from '../features/access';
import { filePlaceValues, readFilePlace } from '../features/files';
import { workspaceKey } from '../features/projects';
import {
  saveLastPlace,
  takeLastPlace,
} from '../shared/adapters/last-place-storage';
import { selectionState } from '../shared/application/store';
import {
  bareLaunch,
  lastPlaceHref,
  shownTab,
} from '../shared/rules/last-place';

type Navigation = ReturnType<typeof useNavigationContainerRef>;

const started = takeLastPlace();

export const lastPlaceValues = started?.file
  ? filePlaceValues(started.file)
  : [];

export function launchPath(path: string, initial: boolean): string {
  return initial && started && (started.restarted || bareLaunch(path))
    ? lastPlaceHref(started)
    : path;
}

function selectedWorkspace() {
  const { currentEnvironmentId, selections } = selectionState.value;
  const scope = currentEnvironmentId && selections[currentEnvironmentId];
  return scope
    ? workspaceKey({ environmentId: currentEnvironmentId }, scope)
    : undefined;
}

export const rememberPlace = Atom.family((navigation: Navigation) =>
  Atom.make((get) => {
    const { registry } = get;
    const save = (restarted: boolean) => {
      const { tab, top } = shownTab(navigation.getRootState());
      const workspace = selectedWorkspace();
      const file = workspace ? readFilePlace(registry, workspace) : undefined;
      saveLastPlace({
        tab,
        restarted,
        ...(file
          ? { file: { ...file, pushed: tab === 'files' && top === 'file' } }
          : {}),
      });
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') takeLastPlace();
      else save(false);
    });
    get.addFinalizer(() => subscription.remove());
    get.subscribe(restartingApp, (restarting) => {
      if (restarting) save(true);
      else takeLastPlace();
    });
  }),
);
