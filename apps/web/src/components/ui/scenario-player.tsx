import * as React from 'react';
import { createRovingFocus, definePrimitive } from '@ui-sdk/core';
import { createParts } from '@ui-sdk/react/primitive';
import { cn } from '@/shared/lib/utils';

const MOMENT_MS = 2600;

type ScenarioPlayerOptions = { moments?: number; opensAt?: number };

const scenarioPlayer = definePrimitive({
  name: 'scenario-player',
  options: { moments: 'number', opensAt: 'number' },
  state: (options: ScenarioPlayerOptions) => ({
    current: options.opensAt ?? 0,
    playing: false,
    focused: null as string | null,
  }),
  api: (context) => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const last = () => Math.max((context.options().moments ?? 1) - 1, 0);
    const roving = createRovingFocus(context, {
      slot: 'moment',
      key: 'focused',
      remember: false,
      preferred: (moment) => Number(moment.key) === context.store.get().current,
      claims: (state, moment) => Number(moment.key) === state.current,
      loop: () => false,
    });
    const pause = () => {
      clearInterval(timer);
      timer = undefined;
      if (context.store.get().playing) context.store.set({ playing: false });
    };
    const show = (moment: number) =>
      context.store.set({ current: Math.min(Math.max(moment, 0), last()) });
    context.onDestroy(() => clearInterval(timer));
    context.onOptions(() => {
      if (context.store.get().current > last()) show(last());
    });
    return {
      roving,
      goTo(moment: number) {
        pause();
        show(moment);
      },
      toggle() {
        if (context.store.get().playing) return pause();
        if (context.store.get().current >= last()) show(0);
        context.store.set({ playing: true });
        timer = setInterval(() => {
          const next = context.store.get().current + 1;
          show(next);
          if (next >= last()) pause();
        }, MOMENT_MS);
      },
      keydown(event: KeyboardEvent, element: HTMLElement) {
        const moved = roving.keydown(event, element);
        if (moved === undefined) return;
        event.stopPropagation();
        pause();
        show(Number(moved.key));
      },
    };
  },
  agent: { actions: ['goTo', 'toggle'] },
  slots: (slot) => ({
    root: slot<{}, { current: number; playing: boolean }>({
      state: ({ current, playing }) => ({ current, playing }),
      attrs: () => ({ role: 'group' }),
    }),
    play: slot<{}, { playing: boolean }>({
      state: ({ playing }) => ({ playing }),
      attrs: () => ({ type: 'button' }),
      press: ({ api }) => api.toggle(),
    }),
    moment: slot<{ value: string }, { current: boolean; reached: boolean }>({
      props: { value: 'string' },
      state: ({ current }, part) => ({
        current: Number(part.key) === current,
        reached: Number(part.key) <= current,
      }),
      attrs: (state, part) => ({
        type: 'button',
        'aria-current': Number(part.key) === state.current ? 'step' : undefined,
        tabindex: part.api.roving.tabIndex(state, part),
        'data-reached': Number(part.key) <= state.current ? '' : undefined,
      }),
      press: ({ api, key }) => api.goTo(Number(key)),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydown(event, el);
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

const {
  Root: ScenarioPlayer,
  Play: ScenarioPlay,
  Moment,
} = createParts(scenarioPlayer, {
  root: 'div',
  play: 'button',
  moment: 'button',
});

function ScenarioMomentButton({
  className,
  ...props
}: React.ComponentProps<typeof Moment>) {
  return (
    <Moment
      className={cn(
        'group/moment flex w-full gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=step]:bg-muted',
        className,
      )}
      {...props}
    />
  );
}

export { ScenarioMomentButton, ScenarioPlay, ScenarioPlayer };
