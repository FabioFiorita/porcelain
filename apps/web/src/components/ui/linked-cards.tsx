import * as React from 'react';
import { definePrimitive, elements } from '@ui-sdk/core';
import { createParts } from '@ui-sdk/react/primitive';
import { cn } from '@/shared/lib/utils';

type Link = { readonly from: string; readonly to: string };
type LinkedCardsOptions = {
  links?: readonly Link[];
  onOpen?: (card: string) => void;
};

const KEYS = new Set([
  'ArrowRight',
  'ArrowLeft',
  'ArrowDown',
  'ArrowUp',
  'Home',
  'End',
]);

const linkedCards = definePrimitive({
  name: 'linked-cards',
  options: { links: 'value', onOpen: 'callback' },
  state: (_options: LinkedCardsOptions) => ({
    hovered: null as string | null,
    focused: null as string | null,
    stop: null as string | null,
  }),
  api: (context) => {
    const cards = () => elements<{ value: string }>(context, 'card');
    const links = () => context.options().links ?? [];
    return {
      open: (card: string) => context.options().onOpen?.(card),
      point: (card: string | null) => context.store.set({ hovered: card }),
      focus: (card: string | null) =>
        context.store.set(
          card === null ? { focused: null } : { focused: card, stop: card },
        ),
      move(event: KeyboardEvent, card: string) {
        if (!KEYS.has(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const all = cards();
        const index = all.findIndex((item) => item.props.value === card);
        const linked = {
          ArrowRight: links().find((link) => link.from === card)?.to,
          ArrowLeft: links().find((link) => link.to === card)?.from,
        }[event.key];
        const next = {
          ArrowRight: all.find((item) => item.props.value === linked),
          ArrowLeft: all.find((item) => item.props.value === linked),
          ArrowDown: all[index + 1],
          ArrowUp: all[index - 1],
          Home: all[0],
          End: all.at(-1),
        }[event.key];
        next?.el.focus();
      },
    };
  },
  agent: { actions: ['open'] },
  slots: (slot) => ({
    root: slot<{}, { active: string | null }>({
      state: ({ hovered, focused }) => ({ active: hovered ?? focused }),
      attrs: () => ({ role: 'group' }),
    }),
    card: slot<{ value: string; first?: boolean }>({
      props: { value: 'string', first: 'boolean' },
      attrs: (state, part) => ({
        type: 'button',
        tabindex:
          state.stop === part.key ||
          (state.stop === null && part.props.first === true)
            ? '0'
            : '-1',
      }),
      press: ({ api, key }) => api.open(key),
      on: {
        pointerenter: (_event, { api, key }) => api.point(key),
        pointerleave: (_event, { api }) => api.point(null),
        focus: (_event, { api, key }) => api.focus(key),
        blur: (_event, { api }) => api.focus(null),
        keydown: (event, { api, key }) => api.move(event, key),
      },
    }),
  }),
});

const { Root: LinkedCards, Card } = createParts(linkedCards, {
  root: 'div',
  card: 'button',
});

type Emphasis = 'none' | 'lit' | 'dim';

function LinkedCard({
  className,
  emphasis,
  opens,
  warns,
  ...props
}: React.ComponentProps<typeof Card> & {
  emphasis: Emphasis;
  opens: boolean;
  warns: boolean;
}) {
  return (
    <Card
      data-emphasis={emphasis}
      className={cn(
        'flex w-full flex-col gap-1 rounded-lg border bg-card px-3 py-2.5 text-left shadow-row transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[emphasis=dim]:opacity-40',
        opens ? 'cursor-pointer' : 'cursor-default',
        warns && 'border-warn/50',
        emphasis === 'lit' && 'border-foreground/50',
        className,
      )}
      {...props}
    />
  );
}

export { LinkedCard, LinkedCards };
