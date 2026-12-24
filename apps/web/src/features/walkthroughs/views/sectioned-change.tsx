import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
} from 'lucide-react';
import {
  callState,
  plainText,
  stopConversations,
  uncoveredPaths,
  type ReviewCode as ReviewCodeFiles,
  type WalkthroughContent,
  type WalkthroughStop,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { useWalkthroughReading } from '@/features/workspace/index';
import { cn } from '@/shared/lib/utils';
import { useHotkeysEnabled } from '@/shared/hooks/use-hotkeys-enabled';
import { TruncatedText } from '@/shared/views/truncated-text';
import { useConversations } from '../queries/conversations';
import { useWalkthroughPull, type WalkthroughPull } from '../queries/pull';
import {
  OVERVIEW,
  seenKey,
  useSectionPlace,
  type SectionPlace,
} from '../store';
import {
  Merge,
  MergeLine,
  TEST_FILE,
  checksText,
  useWide,
  type Source,
} from './before-after';
import { StepKeys, StepNumber, scrollInPage } from './before-after-steps';
import { FilesSheet, PointBody } from './point-body';
import { RichText } from './rich-text';
import { StepButton } from './step-button';
import { WalkthroughConversation } from './walkthrough-conversation';

type Page = { readonly section: number; readonly step: number };
type Entry = {
  readonly section: number;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly number[];
  readonly state: 'decision' | 'question' | 'seen' | undefined;
  readonly count: string;
};

const LIST_BESIDE = 700;
const NEEDS = { decision: 'Decision', question: 'Question' } as const;
const KINDS = {
  question: 'Question for you',
  noticed: 'Noticed, not built',
} as const;
const things = (count: number) =>
  `${count} ${count === 1 ? 'change' : 'changes'}`;

type Ask = {
  readonly step: number;
  readonly kind: 'decision' | 'question';
  readonly text: string;
};

function useAsks({ document, run, content }: Source): readonly Ask[] {
  const { view } = useConversations({ ...document, run });
  const asks = content.stops.flatMap((stop, index): Ask[] => {
    const step = index + 1;
    const decision = stop.attention?.decision;
    const open =
      decision &&
      callState(
        decision,
        view?.decisions.find((entry) => entry.step === step),
      ) === 'open';
    if (open) return [{ step, kind: 'decision', text: decision.question }];
    return stop.point?.kind === 'question' &&
      stopConversations(view, stop.title).length === 0
      ? [{ step, kind: 'question', text: stop.title }]
      : [];
  });
  return [
    ...asks.filter(({ kind }) => kind === 'decision'),
    ...asks.filter(({ kind }) => kind === 'question'),
  ];
}

function sectionEntries(
  content: WalkthroughContent,
  asks: readonly Ask[],
  others: readonly string[],
  checks: string,
  place: SectionPlace,
): readonly Entry[] {
  const seen = (page: Page) => place.seen.includes(seenKey(page));
  const asked = (step: number, kind: Ask['kind']) =>
    asks.some((ask) => ask.step === step && ask.kind === kind);
  const sections = (content.sections ?? []).map(
    ({ title, summary }, section): Entry => {
      const own = content.stops.flatMap((stop, index) =>
        stop.point?.section === section ? [{ stop, step: index + 1 }] : [],
      );
      const state = () => {
        if (own.some(({ step }) => asked(step, 'decision'))) return 'decision';
        if (own.some(({ step }) => asked(step, 'question'))) return 'question';
        return own.every(({ step }) => seen({ section, step }))
          ? 'seen'
          : undefined;
      };
      return {
        section,
        title,
        summary,
        steps: own.map(({ step }) => step),
        state: state(),
        count: things(own.length),
      };
    },
  );
  const quiet = (
    at: number,
    entry: Pick<Entry, 'title' | 'summary'>,
  ): Entry => {
    const section = sections.length + at;
    return {
      ...entry,
      section,
      steps: [],
      state: seen({ section, step: 0 }) ? 'seen' : undefined,
      count: '',
    };
  };
  const behind = content.behind?.length ?? 0;
  const tests = others.filter((path) => TEST_FILE.test(path)).length;
  return [
    ...sections,
    quiet(0, {
      title: 'Behind the scenes',
      summary: `${behind} smaller ${behind === 1 ? 'change' : 'changes'}, a sentence each.`,
    }),
    quiet(1, {
      title: 'Tests and other files',
      summary: [`${others.length} files, ${tests} of them tests`, checks]
        .filter(Boolean)
        .join('. '),
    }),
  ];
}

function SeenIcon() {
  return (
    <CheckIcon
      role="img"
      aria-label="You have been through this"
      className="mt-1 size-4 shrink-0 self-start text-muted-foreground"
    />
  );
}

function State({ entry }: { entry: Entry }) {
  if (entry.state === 'seen') return <SeenIcon />;
  if (entry.state)
    return (
      <span className="shrink-0 text-ui font-medium text-warn">
        {NEEDS[entry.state]}
      </span>
    );
  return (
    <span className="shrink-0 text-ui text-muted-foreground tabular-nums">
      {entry.count}
    </span>
  );
}

function countLabel({ stops, sections, size }: WalkthroughContent) {
  const changed = stops.filter(({ point }) => point?.kind === 'changed').length;
  return [
    `${things(changed)} in ${sections?.length} parts`,
    size && `${size.files} files`,
  ]
    .filter(Boolean)
    .join(', ');
}

function Overview({
  entries,
  asks,
  pull,
  banner,
  written,
  wide,
  onOpen,
  onStep,
  ...source
}: Source & {
  entries: readonly Entry[];
  asks: readonly Ask[];
  pull: WalkthroughPull | undefined;
  banner: ReactNode;
  written: ReactNode;
  wide: boolean;
  onOpen: (section: number) => void;
  onStep: (step: number) => void;
}) {
  const { content } = source;
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <h1
          data-page-title=""
          tabIndex={-1}
          className="max-w-reading text-subpage-title font-semibold text-balance outline-none"
        >
          <RichText text={content.title.replace(/\.$/, '')} />
        </h1>
        <p className="max-w-reading text-prose text-pretty text-foreground-2">
          <RichText text={content.summary} />
        </p>
        <MergeLine {...source} pull={pull} decide={false} />
        {asks.length > 0 && (
          <ul
            aria-label="Needs you"
            className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 text-ui"
          >
            {asks.map(({ step, kind, text }) => (
              <li
                key={step}
                className="col-span-2 grid grid-cols-subgrid items-baseline"
              >
                <span className="shrink-0 font-medium text-warn">
                  {NEEDS[kind]}
                </span>
                <Button
                  variant="link"
                  size="flush"
                  className="h-auto min-w-0 shrink justify-self-start text-left whitespace-normal"
                  onClick={() => onStep(step)}
                >
                  <RichText text={text} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </header>
      {banner}
      <nav aria-label="Sections" className="flex flex-col gap-2">
        <h2 className="text-ui font-semibold">{countLabel(content)}</h2>
        <ul className="flex flex-col divide-y border-y">
          {entries.map((entry) => (
            <li key={entry.section}>
              <button
                type="button"
                onClick={() => onOpen(entry.section)}
                className={cn(
                  'grid w-full items-baseline gap-x-6 gap-y-0.5 px-2 py-2 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  wide
                    ? 'grid-cols-[13rem_minmax(0,1fr)_auto]'
                    : 'grid-cols-[minmax(0,1fr)_auto]',
                )}
              >
                <span
                  className={cn(
                    'text-prose',
                    entry.steps.length > 0 ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {entry.title}
                </span>
                <span
                  className={cn(
                    'text-ui text-pretty text-foreground-2',
                    !wide && 'order-last col-span-2',
                  )}
                >
                  <RichText text={entry.summary} />
                </span>
                <State entry={entry} />
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <p className="text-caption text-muted-foreground">{written}</p>
    </div>
  );
}

function SectionList({
  entries,
  current,
  onOpen,
}: {
  entries: readonly Entry[];
  current: number;
  onOpen: (section: number) => void;
}) {
  const row = (section: number, title: string, state?: ReactNode) => (
    <li key={section}>
      <button
        type="button"
        aria-current={section === current ? 'page' : undefined}
        onClick={() => onOpen(section)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-ui font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
          section === current
            ? 'bg-muted'
            : 'text-foreground-2 hover:bg-muted/50',
        )}
      >
        <span className="min-w-0 text-pretty">{title}</span>
        {state}
      </button>
    </li>
  );
  return (
    <nav aria-label="Sections" className="sticky top-8 self-start">
      <ul className="-mx-2 flex flex-col gap-0.5">
        {row(OVERVIEW, 'Overview')}
        {entries.map((entry) =>
          row(
            entry.section,
            entry.title,
            entry.state && <State entry={entry} />,
          ),
        )}
      </ul>
    </nav>
  );
}

function PointTitle({ stop }: { stop: WalkthroughStop }) {
  const kind = stop.point?.kind;
  return (
    <span className="flex max-w-reading min-w-0 flex-col">
      {kind && kind !== 'changed' && (
        <span
          className={cn(
            'text-ui font-medium',
            kind === 'question' ? 'text-warn' : 'text-muted-foreground',
          )}
        >
          {KINDS[kind]}
        </span>
      )}
      <span className="text-pretty">
        <RichText text={stop.title} />
      </span>
    </span>
  );
}

function Points({
  steps,
  current,
  seen,
  asks,
  onSelect,
  ...source
}: Source & {
  steps: readonly number[];
  current: number;
  seen: readonly number[];
  asks: readonly Ask[];
  onSelect: (step: number) => void;
}) {
  return (
    <ol className="flex flex-col divide-y border-y">
      {steps.map((step, index) => {
        const stop = source.content.stops[step - 1]!;
        const open = step === current;
        return (
          <li key={step} data-point={step} className="flex flex-col">
            <h3>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => onSelect(step)}
                className={cn(
                  'group flex w-full items-start gap-3 py-2.5 text-left text-prose font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  !open && 'hover:bg-muted/50',
                )}
              >
                {steps.length > 1 && <StepNumber step={index + 1} />}
                <span className="min-w-0 flex-1">
                  <PointTitle stop={stop} />
                </span>
                {!open &&
                  seen.includes(step) &&
                  !asks.some((ask) => ask.step === step) && <SeenIcon />}
                <ChevronDownIcon
                  aria-hidden
                  className={cn(
                    'mt-1 size-4 shrink-0 text-muted-foreground',
                    open && 'rotate-180',
                  )}
                />
              </button>
            </h3>
            {open && (
              <div className={cn('pb-4', steps.length > 1 && 'pl-8')}>
                <PointBody {...source} step={step} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function NotedFiles({
  document,
  files,
  label,
  notes,
}: {
  document: Source['document'];
  files: WalkthroughContent['files'];
  label: string;
  notes: NonNullable<WalkthroughContent['behind']>;
}) {
  return (
    <ul className="flex flex-col divide-y border-y">
      {notes.map(({ note, paths }) => (
        <li
          key={note}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3"
        >
          <p className="max-w-reading min-w-0 flex-1 basis-80 text-prose text-pretty">
            <RichText text={note} />
          </p>
          {paths.length > 0 && (
            <FilesSheet
              document={document}
              files={files}
              label={label}
              title={plainText(note)}
              paths={paths}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function Rest({
  pull,
  others,
  ...source
}: Source & {
  pull: WalkthroughPull | undefined;
  others: readonly string[];
}) {
  const { document, run, content } = source;
  const checks = checksText(pull);
  const rest = (content.rest ?? []).filter(({ paths }) => paths.length > 0);
  const noted = new Set(rest.flatMap(({ paths }) => paths));
  const left = others.filter((path) => !noted.has(path));
  return (
    <div className="flex flex-col gap-5">
      <NotedFiles
        document={document}
        files={content.files}
        label="Show"
        notes={[
          ...rest,
          ...(left.length > 0
            ? [{ note: 'Files no change above explains.', paths: left }]
            : []),
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        {checks && (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => pull?.openCheck(undefined)}
          >
            {checks}
          </Button>
        )}
        <Merge {...source} pull={pull} className="ml-auto" />
      </div>
      <WalkthroughConversation
        owner={{ ...document, run }}
        title={content.title}
        stepTitle={plainText(content.title)}
        turns={[]}
        placeholder="Comment on this change, or ask the agent"
      />
    </div>
  );
}

function CompareLayouts({
  layout,
  onChange,
}: {
  layout: SectionPlace['layout'];
  onChange: (layout: SectionPlace['layout']) => void;
}) {
  const option = (value: SectionPlace['layout'], label: string) => (
    <Button
      size="sm"
      variant={layout === value ? 'secondary' : 'ghost'}
      aria-pressed={layout === value}
      onClick={() => onChange(value)}
    >
      {label}
    </Button>
  );
  return (
    <div
      role="group"
      aria-label="Compare two layouts"
      className="flex flex-wrap items-center gap-1 text-caption text-muted-foreground"
    >
      <span className="mr-1">Only in this prototype, compare:</span>
      {option('sections', 'A section at a time')}
      {option('points', 'A change at a time')}
    </div>
  );
}

export function SectionedChange({
  sections,
  outside,
  banner,
  written,
  ...source
}: Source & {
  sections: NonNullable<WalkthroughContent['sections']>;
  outside: ReviewCodeFiles;
  banner: ReactNode;
  written: ReactNode;
}) {
  const { document, run, content } = source;
  const pull = useWalkthroughPull(document, run);
  const { place: saved, move } = useSectionPlace(
    document.scope.worktreeId,
    run.id,
  );
  const { reading, goTo: setReading } = useWalkthroughReading(
    document.scope.worktreeId,
    run.id,
    content.stops.length,
  );
  const place =
    reading.step === (saved.asked ?? 1)
      ? saved
      : {
          ...saved,
          step: reading.step,
          section: content.stops[reading.step - 1]?.point?.section ?? OVERVIEW,
        };
  const { wide, measure } = useWide(LIST_BESIDE);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const hotkeys =
    useHotkeysEnabled() &&
    document.interaction.active &&
    document.interaction.hidden !== true;
  const behind = new Set(content.behind?.flatMap(({ paths }) => paths));
  const others = uncoveredPaths(outside, true).filter(
    (path) => !behind.has(path),
  );
  const asks = useAsks(source);
  const entries = sectionEntries(
    content,
    asks,
    others,
    checksText(pull),
    place,
  );
  const pages = entries.flatMap(({ section, steps }): Page[] =>
    steps.length > 0
      ? steps.map((step) => ({ section, step }))
      : [{ section, step: 0 }],
  );
  const at = pages.findIndex(
    ({ section, step }) => section === place.section && step === place.step,
  );
  const beside = place.layout === 'sections' && wide;
  const go = (page: Page) => {
    const sameSection = page.section === place.section;
    const asked = page.step || 1;
    setReading(asked);
    flushSync(() => move({ ...page, asked }));
    const scroller = root?.closest('[data-review-scroll]');
    const target =
      sameSection && beside
        ? root?.querySelector(`[data-point="${page.step}"]`)
        : undefined;
    if (!target) {
      scroller?.scrollTo({ top: 0 });
      root
        ?.querySelector<HTMLElement>('[data-page-title]')
        ?.focus({ preventScroll: true });
      return;
    }
    const above =
      target.getBoundingClientRect().top <
      (scroller?.getBoundingClientRect().top ?? 0) + 44;
    if (above) scrollInPage(target);
  };
  const open = (section: number) => {
    if (section === OVERVIEW) return go({ section, step: 0 });
    const own = pages.filter((page) => page.section === section);
    const first =
      own.find((page) => !place.seen.includes(seenKey(page))) ?? own[0];
    if (first) go(first);
  };
  const turn = (delta: 1 | -1) => {
    const page = pages[at + delta];
    if (page) go(page);
    else if (delta === -1) go({ section: OVERVIEW, step: 0 });
  };
  const showStep = (step: number) => {
    const page = pages.find((candidate) => candidate.step === step);
    if (page) go(page);
  };
  const entry = entries[place.section];
  const following = pages[at + 1];
  const stop = content.stops[place.step - 1];
  const quiet = entry?.steps.length === 0;
  const nextTitle = () => {
    if (!following) return undefined;
    return following.section === place.section
      ? plainText(content.stops[following.step - 1]!.title)
      : entries[following.section]?.title;
  };
  const quietBody = (section: Entry) =>
    section.section === sections.length ? (
      <NotedFiles
        document={document}
        files={content.files}
        label="Code in"
        notes={content.behind ?? []}
      />
    ) : (
      <Rest {...source} pull={pull} others={others} />
    );
  return (
    <div
      ref={setRoot}
      className="mx-auto flex min-h-full w-full max-w-300 flex-col px-4 pt-6 pb-4 @2xl/pane:px-8 @2xl/pane:pt-8"
    >
      {hotkeys && <StepKeys onMove={turn} />}
      <div ref={measure} className="flex min-w-0 flex-1 flex-col gap-5">
        {!entry && (
          <Overview
            {...source}
            entries={entries}
            pull={pull}
            banner={banner}
            written={written}
            wide={wide}
            onOpen={open}
            asks={asks}
            onStep={showStep}
          />
        )}
        {entry && !beside && (
          <div
            role="group"
            aria-label="Where you are"
            className="-mx-4 -mt-6 flex h-11 items-center gap-2 border-b px-4 text-ui @2xl/pane:-mx-8 @2xl/pane:-mt-8 @2xl/pane:px-8"
          >
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2"
              onClick={() => open(OVERVIEW)}
            >
              <ChevronLeftIcon aria-hidden />
              Overview
            </Button>
            <TruncatedText
              className="min-w-0 flex-1 font-medium"
              text={entry.title}
            />
            {entry.steps.length > 1 && (
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {entry.steps.indexOf(place.step) + 1} of {entry.steps.length}
              </span>
            )}
          </div>
        )}
        {entry && (
          <div
            className={cn(
              'grid gap-x-10',
              beside && 'grid-cols-[13rem_minmax(0,1fr)]',
            )}
          >
            {beside && (
              <SectionList
                entries={entries}
                current={place.section}
                onOpen={open}
              />
            )}
            <div className="flex min-w-0 flex-col gap-5">
              <header className="flex flex-col gap-2">
                <h1
                  data-page-title=""
                  tabIndex={-1}
                  className="max-w-reading text-subpage-title font-semibold text-pretty outline-none"
                >
                  {stop && !beside ? <PointTitle stop={stop} /> : entry.title}
                </h1>
              </header>
              {quiet && quietBody(entry)}
              {!quiet && beside && (
                <Points
                  {...source}
                  steps={entry.steps}
                  current={place.step}
                  seen={place.seen}
                  asks={asks}
                  onSelect={(step) => go({ section: entry.section, step })}
                />
              )}
              {!quiet && !beside && (
                <PointBody key={place.step} {...source} step={place.step} />
              )}
            </div>
          </div>
        )}
        {entry && (
          <div
            role="group"
            aria-label="Move on"
            className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-4 flex h-13 items-center justify-end gap-3 border-t bg-card px-4 text-ui @2xl/pane:-mx-8 @2xl/pane:px-8"
          >
            <TruncatedText
              className="min-w-0 flex-1 text-right text-muted-foreground"
              text={nextTitle() ?? 'That was the last part.'}
            />
            <StepButton
              label="Previous"
              shortcut="K"
              disabled={false}
              icon={<ArrowUpIcon />}
              onClick={() => turn(-1)}
            />
            <Button
              variant={following ? 'default' : 'outline'}
              onClick={() =>
                following ? turn(1) : go({ section: OVERVIEW, step: 0 })
              }
            >
              {following ? 'Next' : 'Overview'}
              {following && hotkeys && <Kbd>J</Kbd>}
            </Button>
          </div>
        )}
        {!entry && wide && (
          <div className="mt-auto flex justify-end pt-1">
            <CompareLayouts
              layout={place.layout}
              onChange={(layout) => move({ layout })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
