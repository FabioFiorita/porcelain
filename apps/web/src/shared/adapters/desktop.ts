import { weakFamily } from '@/shared/lib/weak-family';
import { Atom } from 'effect/reactivity';
import { Context, Effect, Layer, Option, Queue, Stream } from 'effect';
import { ConnectionError } from '@porcelain/client/transport';
import type {
  DesktopAction,
  DesktopAppearance,
  DesktopBridge,
  DesktopAppUpdateState,
  DesktopPowerState,
} from '@porcelain/contracts/desktop';
import { desktopShell } from '@/shared/shell';
import { detectPlatform } from '@tanstack/react-hotkeys';

declare global {
  interface Window {
    porcelainDesktop?: DesktopBridge;
  }
}

export function desktopLiveAddress(): string | undefined {
  return desktopShell ? window.porcelainDesktop?.liveAddress() : undefined;
}

export function onDesktopPowerState(
  receive: (state: DesktopPowerState) => void,
): () => void {
  return desktopShell
    ? (window.porcelainDesktop?.onPowerState(receive) ?? (() => undefined))
    : () => undefined;
}

function onDesktopAction(receive: (action: DesktopAction) => void): () => void {
  return desktopShell
    ? (window.porcelainDesktop?.onAction(receive) ?? (() => undefined))
    : () => undefined;
}

export function setDesktopAppearance(appearance: DesktopAppearance): void {
  if (desktopShell) window.porcelainDesktop?.setAppearance(appearance);
}

function makeRoomForWindowButtons() {
  const zoomedOut =
    window.innerWidth / (window.outerWidth || window.innerWidth);
  document.documentElement.style.setProperty(
    '--zoomed-out',
    String(Math.max(1, zoomedOut)),
  );
}

export function connectDesktopChrome(): () => void {
  if (!desktopShell || !window.porcelainDesktop) return () => undefined;
  document.documentElement.classList.add('desktop-shell');
  document.documentElement.classList.toggle(
    'desktop-mac',
    detectPlatform() === 'mac',
  );
  const fullscreen = (value: boolean) =>
    document.documentElement.classList.toggle('desktop-fullscreen', value);
  fullscreen(window.porcelainDesktop?.isFullscreen() ?? false);
  const unsubscribe = window.porcelainDesktop?.onFullscreen(fullscreen);
  makeRoomForWindowButtons();
  window.addEventListener('resize', makeRoomForWindowButtons);
  return () => {
    unsubscribe?.();
    window.removeEventListener('resize', makeRoomForWindowButtons);
    document.documentElement.style.removeProperty('--zoomed-out');
    document.documentElement.classList.remove(
      'desktop-shell',
      'desktop-mac',
      'desktop-fullscreen',
    );
  };
}

export class DesktopHost extends Context.Service<
  DesktopHost,
  {
    readonly isDesktopShell: boolean;
    readonly hasAppUpdateFeed: boolean;
    readonly canPickProject: (address: string | undefined) => boolean;
    readonly pickProject: (
      address: string,
    ) => Effect.Effect<string | null, ConnectionError>;
    readonly checkUpdate: Effect.Effect<
      Option.Option<{ readonly current: string }>,
      ConnectionError
    >;
    readonly installUpdate: Effect.Effect<void, ConnectionError>;
    readonly updateStates: Stream.Stream<DesktopAppUpdateState>;
  }
>()('@porcelain/web/DesktopHost') {
  static readonly layer = Layer.sync(DesktopHost, () => {
    const bridge = desktopShell ? window.porcelainDesktop : undefined;
    const canPickProject = (address: string | undefined) => {
      if (!bridge || address === undefined) return false;
      const target = new URL(address);
      return (
        target.protocol === window.location.protocol &&
        target.host === window.location.host
      );
    };
    return {
      isDesktopShell: bridge !== undefined,
      hasAppUpdateFeed: bridge?.appUpdate.enabled() ?? false,
      canPickProject,
      pickProject: Effect.fn('Desktop.pickProject')(function* (
        address: string,
      ) {
        if (!bridge || !canPickProject(address))
          return yield* Effect.fail(
            new ConnectionError({
              message:
                'The native project picker is unavailable for this computer.',
            }),
          );
        return yield* Effect.tryPromise({
          try: () => bridge.pickProjectFolder(),
          catch: (cause) =>
            new ConnectionError({
              message: 'Could not select the project folder.',
              cause,
            }),
        });
      }),
      checkUpdate: Effect.gen(function* () {
        if (!bridge) return Option.none();
        yield* Effect.tryPromise({
          try: () => bridge.appUpdate.check(),
          catch: (cause) =>
            new ConnectionError({
              message: 'Could not check for an app update.',
              cause,
            }),
        });
        return Option.some({
          current: bridge.appUpdate.current(),
        });
      }),
      installUpdate: Effect.suspend(() =>
        bridge
          ? Effect.tryPromise({
              try: () => bridge.appUpdate.install(),
              catch: (cause) =>
                new ConnectionError({
                  message: 'Could not install the app update.',
                  cause,
                }),
            })
          : Effect.fail(
              new ConnectionError({
                message: 'The native app updater is unavailable.',
              }),
            ),
      ),
      updateStates: bridge
        ? Stream.concat(
            Stream.succeed<DesktopAppUpdateState>({ status: 'idle' }),
            Stream.callback<DesktopAppUpdateState>((queue) =>
              Effect.acquireRelease(
                Effect.sync(() =>
                  bridge.appUpdate.onState((state) =>
                    Queue.offerUnsafe(queue, state),
                  ),
                ),
                (unsubscribe) => Effect.sync(unsubscribe),
              ),
            ),
          )
        : Stream.succeed<DesktopAppUpdateState>({ status: 'idle' }),
    };
  });
}

export function desktopCredentials() {
  return desktopShell ? window.porcelainDesktop?.credentials : undefined;
}

export function notifyWalkthroughReady(route: string): void {
  if (desktopShell) window.porcelainDesktop?.walkthroughReady(route);
}

export const desktopOpens = weakFamily((receive: (route: string) => void) =>
  Atom.make((get) => {
    if (desktopShell && window.porcelainDesktop)
      get.addFinalizer(window.porcelainDesktop.onOpen(receive));
  }),
);

export const desktopActions = weakFamily(
  (receive: (action: DesktopAction) => void) =>
    Atom.make((get) => {
      get.addFinalizer(onDesktopAction(receive));
    }),
);
