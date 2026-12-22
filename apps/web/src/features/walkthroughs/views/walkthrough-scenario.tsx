import { useState } from 'react';
import {
  CheckIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import {
  scenarioParting,
  type ScenarioMoment,
  type StepScenario,
} from '@porcelain/client/walkthroughs/rules';
import { Button } from '@/components/ui/button';
import {
  ScenarioMomentButton,
  ScenarioPlay,
  ScenarioPlayer,
} from '@/components/ui/scenario-player';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { DocumentProps } from '@/features/workspace/index';
import { cn } from '@/shared/lib/utils';
import { CitedCode } from './cited-anchor';
import { EvidenceBox } from './evidence-box';
import { RichText } from './rich-text';

type Side = 'before' | 'after';

function Dot({ moment }: { moment: ScenarioMoment }) {
  return (
    <span
      aria-hidden
      className={cn(
        'z-1 mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground group-data-reached/moment:border-foreground group-data-reached/moment:bg-foreground group-data-reached/moment:text-background',
        moment.result === 'good' &&
          'group-data-reached/moment:border-add-fg group-data-reached/moment:bg-add-fg',
        moment.result === 'bad' &&
          'group-data-reached/moment:border-del-fg group-data-reached/moment:bg-del-fg',
      )}
    >
      {moment.result === 'good' && <CheckIcon className="size-2.5" />}
      {moment.result === 'bad' && <XIcon className="size-2.5" />}
    </span>
  );
}

function Moments({
  moments,
  parting,
}: {
  moments: readonly ScenarioMoment[];
  parting: number | undefined;
}) {
  return (
    <ol className="flex flex-col p-1.5">
      {moments.map((moment, index) => (
        <li key={index} className="relative flex flex-col">
          {index === parting && (
            <p className="px-2 pt-2 pb-1 pl-8 text-2xs font-medium text-warn">
              Different from here
            </p>
          )}
          <ScenarioMomentButton value={String(index)}>
            <Dot moment={moment} />
            <span className="flex min-w-0 flex-col text-ui text-muted-foreground group-data-reached/moment:text-foreground">
              <span className="text-caption font-medium">{moment.who}</span>
              <span className="text-pretty">
                <RichText text={moment.does} />
              </span>
            </span>
            {moment.result && (
              <span className="sr-only">
                {moment.result === 'good' ? 'Ends well' : 'Goes wrong'}
              </span>
            )}
          </ScenarioMomentButton>
        </li>
      ))}
    </ol>
  );
}

function MomentDetail({
  moment,
  document,
  runId,
  step,
}: {
  moment: ScenarioMoment;
  document: DocumentProps;
  runId: string;
  step: number;
}) {
  return (
    <div
      aria-live="polite"
      className="flex min-w-0 flex-col gap-3 border-t p-3 @3xl:border-t-0 @3xl:border-l"
    >
      {moment.state && (
        <div className="flex flex-col gap-0.5">
          <p className="text-caption text-muted-foreground">At this moment</p>
          <p
            className={cn(
              'text-ui font-medium text-pretty',
              moment.result === 'bad' && 'text-del-fg',
              moment.result === 'good' && 'text-add-fg',
            )}
          >
            <RichText text={moment.state} />
          </p>
        </div>
      )}
      {moment.anchor && (
        <CitedCode
          anchor={moment.anchor}
          document={document}
          runId={runId}
          step={step}
        />
      )}
      {!moment.anchor && !moment.state && (
        <p className="text-ui text-muted-foreground">
          No changed code runs here.
        </p>
      )}
    </div>
  );
}

function PlayLabel({
  playing,
  finished,
}: {
  playing: boolean;
  finished: boolean;
}) {
  if (playing)
    return (
      <>
        <PauseIcon data-icon="inline-start" />
        Pause
      </>
    );
  return finished ? (
    <>
      <RotateCcwIcon data-icon="inline-start" />
      Again
    </>
  ) : (
    <>
      <PlayIcon data-icon="inline-start" />
      Play
    </>
  );
}

export function WalkthroughScenario({
  scenario,
  document,
  runId,
  step,
}: {
  scenario: StepScenario;
  document: DocumentProps;
  runId: string;
  step: number;
}) {
  const [side, setSide] = useState<Side>('after');
  const moments = scenario[side];
  const last = moments.length - 1;
  const parting = scenarioParting(scenario);
  return (
    <ScenarioPlayer
      moments={moments.length}
      opensAt={parting ?? 0}
      aria-label={scenario.title}
    >
      {({ current }) => {
        const shown = Math.min(current, last);
        const moment = moments[shown];
        return (
          <EvidenceBox
            label={scenario.title}
            heading={
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-0.5">
                <span className="min-w-0 flex-1 basis-48 text-ui font-medium text-foreground">
                  <RichText text={scenario.title} />
                </span>
                {scenario.before.length > 0 && (
                  <Tabs
                    value={side}
                    onValueChange={(next: unknown) =>
                      setSide(next === 'before' ? 'before' : 'after')
                    }
                  >
                    <TabsList
                      aria-label="Which version to play"
                      className="h-6!"
                    >
                      <TabsTrigger value="before">Before</TabsTrigger>
                      <TabsTrigger value="after">Now</TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
                <ScenarioPlay render={<Button size="sm" variant="outline" />}>
                  {({ playing }) => (
                    <PlayLabel playing={playing} finished={shown === last} />
                  )}
                </ScenarioPlay>
              </span>
            }
          >
            <div className="grid min-w-0 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <Moments moments={moments} parting={parting} />
              {moment && (
                <MomentDetail
                  key={`${side}:${shown}`}
                  moment={moment}
                  document={document}
                  runId={runId}
                  step={step}
                />
              )}
            </div>
            <p className="border-t px-3 py-1.5 text-caption text-muted-foreground">
              Worked out from the code, not a recording.
            </p>
          </EvidenceBox>
        );
      }}
    </ScenarioPlayer>
  );
}
