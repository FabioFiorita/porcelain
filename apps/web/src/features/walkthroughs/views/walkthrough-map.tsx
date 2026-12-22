import { useState } from 'react';
import {
  changeMapColumns,
  plainText,
  type ChangeMap,
  type ChangeMapCard,
} from '@porcelain/client/walkthroughs/rules';
import { LinkedCard, LinkedCards } from '@/components/ui/linked-cards';
import { cn } from '@/shared/lib/utils';
import { RichText } from './rich-text';

type Box = { left: number; right: number; top: number; bottom: number };
type Drawn = { path: string; from: string; to: string };

const middle = (box: Box) => (box.top + box.bottom) / 2;

function linkPath(from: Box, to: Box) {
  if (to.left >= from.right) {
    const bend = (from.right + to.left) / 2;
    return `M${from.right},${middle(from)} C${bend},${middle(from)} ${bend},${middle(to)} ${to.left},${middle(to)}`;
  }
  const down = to.top >= from.bottom;
  const x = (Math.max(from.left, to.left) + Math.min(from.right, to.right)) / 2;
  return `M${x},${down ? from.bottom : from.top} L${x},${down ? to.top : to.bottom}`;
}

function useDrawnLinks(map: ChangeMap) {
  const [links, setLinks] = useState<readonly Drawn[]>([]);
  const frame = (root: HTMLElement | null) => {
    if (!root) return;
    const draw = () => {
      const origin = root.getBoundingClientRect();
      const boxes = new Map(
        [...root.querySelectorAll<HTMLElement>('[data-card]')].map((card) => {
          const box = card.getBoundingClientRect();
          return [
            card.dataset.card ?? '',
            {
              left: box.left - origin.left,
              right: box.right - origin.left,
              top: box.top - origin.top,
              bottom: box.bottom - origin.top,
            },
          ];
        }),
      );
      setLinks(
        map.links.flatMap(({ from, to }) => {
          const start = boxes.get(from);
          const end = boxes.get(to);
          return start && end ? [{ from, to, path: linkPath(start, end) }] : [];
        }),
      );
    };
    const observer = new ResizeObserver(draw);
    observer.observe(root);
    draw();
    return () => observer.disconnect();
  };
  return { links, frame };
}

function Card({
  card,
  first,
  emphasis,
  leadsTo,
}: {
  card: ChangeMapCard;
  first: boolean;
  emphasis: 'none' | 'lit' | 'dim';
  leadsTo: readonly string[];
}) {
  return (
    <LinkedCard
      value={card.id}
      first={first}
      data-card={card.id}
      emphasis={emphasis}
      opens={card.step !== undefined}
      warns={card.kind === 'worry'}
    >
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-ui font-semibold text-pretty">
          <RichText text={card.title} />
        </span>
      </span>
      {card.kind === 'worry' && (
        <span className="text-caption font-medium text-warn">Worth a look</span>
      )}
      <span className="sr-only">{plainText(card.text)}</span>
      {leadsTo.length > 0 && (
        <span className="sr-only">Leads to {leadsTo.join(', ')}</span>
      )}
    </LinkedCard>
  );
}

export function WalkthroughMap({
  map,
  onOpen,
}: {
  map: ChangeMap;
  onOpen: (step: number) => void;
}) {
  const { links, frame } = useDrawnLinks(map);
  const columns = changeMapColumns(map);
  const first = columns[0]?.cards[0]?.id;
  const title = (id: string) =>
    map.cards.find((card) => card.id === id)?.title ?? '';
  return (
    <LinkedCards
      links={map.links}
      aria-label="The change on one screen"
      onOpen={(id) => {
        const step = map.cards.find((card) => card.id === id)?.step;
        if (step !== undefined) onOpen(step);
      }}
    >
      {({ active }) => {
        const near = new Set(
          links.flatMap(({ from, to }) =>
            from === active || to === active ? [from, to] : [],
          ),
        );
        if (active !== null) near.add(active);
        const emphasisOf = (id: string) => {
          if (active === null) return 'none';
          return near.has(id) ? 'lit' : 'dim';
        };
        const shown = map.cards.find((card) => card.id === active);
        return (
          <>
            <div
              ref={frame}
              className="relative grid gap-x-8 gap-y-6 @xl:grid-flow-col @xl:auto-cols-fr"
            >
              <svg
                aria-hidden
                className="pointer-events-none absolute inset-0 hidden size-full overflow-visible @xl:block"
              >
                {links.map(({ from, to, path }) => {
                  const lit = from === active || to === active;
                  return (
                    <path
                      key={`${from}:${to}`}
                      d={path}
                      fill="none"
                      className={cn(
                        'transition-opacity',
                        lit
                          ? 'stroke-foreground'
                          : 'stroke-muted-foreground/50',
                        active !== null && !lit && 'opacity-25',
                      )}
                      strokeWidth={1.25}
                    />
                  );
                })}
              </svg>
              {columns.map((column) => (
                <section key={column.title} className="flex flex-col gap-2">
                  <h2 className="text-caption font-medium text-muted-foreground">
                    {column.title}
                  </h2>
                  <div className="flex flex-1 flex-col justify-center gap-4">
                    {column.cards.map((card) => (
                      <Card
                        key={card.id}
                        card={card}
                        first={card.id === first}
                        emphasis={emphasisOf(card.id)}
                        leadsTo={map.links
                          .filter((link) => link.from === card.id)
                          .map((link) => title(link.to))}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <p
              aria-hidden
              className="mt-5 min-h-12 max-w-reading text-ui text-pretty text-muted-foreground"
            >
              {shown ? (
                <>
                  <span className="text-foreground-2">
                    <RichText text={shown.text} />
                  </span>
                  {shown.step && ` Step ${shown.step}.`}
                </>
              ) : (
                <>
                  <span className="pointer-coarse:hidden">
                    Point at a card to read more.{' '}
                  </span>
                  Press a card to open its step.
                </>
              )}
            </p>
          </>
        );
      }}
    </LinkedCards>
  );
}
