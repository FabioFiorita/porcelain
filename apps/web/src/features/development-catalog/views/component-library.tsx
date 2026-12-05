import { useState, type ReactNode } from 'react';
import { LaptopIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { Message, MessageContent } from '@/components/ui/message';
import { cn } from '@/shared/lib/utils';
import { PendingButton } from '@/shared/views/pending-button';
import { RetryAlert } from '@/shared/views/retry-alert';
import {
  StateFailure,
  StateNotice,
  StateSpinner,
} from '@/shared/views/state-notice';
import { TruncatedText } from '@/shared/views/truncated-text';
import {
  deepPath,
  failureMessage,
  longBranch,
  longFileName,
  offlineMessage,
  rows,
  scenarioLabels,
  scenarios,
  type Scenario,
} from './messy-data';

const noop = () => undefined;

const typicalValue = 'Keep native navigation';

const fieldValues: Record<Scenario, string> = {
  typical: typicalValue,
  messy: `Merge ${longBranch} into main and regenerate ${longFileName}`,
  many: typicalValue,
  pending: typicalValue,
  empty: '',
  failed: typicalValue,
  offline: typicalValue,
};

export function ComponentLibrary() {
  const [scenario, setScenario] = useState<Scenario>('typical');
  const [narrow, setNarrow] = useState(false);
  return (
    <main className="flex min-h-dvh flex-col gap-6 bg-background p-6 text-foreground">
      <header className="flex flex-col gap-3">
        <h1 className="text-lg font-semibold">Component library</h1>
        <div
          role="toolbar"
          aria-label="Scenario"
          className="flex flex-wrap gap-1.5"
        >
          {scenarios.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={option === scenario ? 'default' : 'outline'}
              aria-pressed={option === scenario}
              onClick={() => setScenario(option)}
            >
              {scenarioLabels[option]}
            </Button>
          ))}
          <Button
            size="sm"
            variant={narrow ? 'default' : 'outline'}
            aria-pressed={narrow}
            onClick={() => setNarrow(!narrow)}
          >
            Narrow: 320px
          </Button>
        </div>
      </header>
      <div
        className={cn(
          'grid gap-6',
          narrow ? 'w-xs grid-cols-1' : 'md:grid-cols-2 xl:grid-cols-3',
        )}
      >
        {sections.map(([title, render]) => (
          <section
            key={title}
            aria-label={title}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-dashed p-3"
          >
            <h2 className="text-xs font-medium text-muted-foreground">
              {title}
            </h2>
            {render(scenario)}
          </section>
        ))}
      </div>
    </main>
  );
}

function notice(scenario: Scenario, label: string) {
  if (scenario === 'pending') return <StateSpinner label={label} />;
  if (scenario === 'failed')
    return <StateFailure description={failureMessage} onRetry={noop} />;
  return undefined;
}

const sections: readonly (readonly [
  string,
  (scenario: Scenario) => ReactNode,
])[] = [
  [
    'Item list',
    (scenario) =>
      notice(scenario, 'Loading devices') ?? (
        <>
          {scenario === 'offline' && (
            <RetryAlert message={offlineMessage} waiting onRetry={noop} />
          )}
          {scenario === 'empty' ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No paired devices</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ItemGroup className="max-h-96 overflow-y-auto">
              {rows(scenario).map((row) => (
                <Item key={row.title} size="sm" role="listitem">
                  <ItemMedia variant="icon">
                    <LaptopIcon />
                  </ItemMedia>
                  <ItemContent className="min-w-0 basis-56">
                    <ItemTitle className="flex-wrap">
                      {row.title}
                      <TruncatedText
                        text={row.badge}
                        renderTrigger={(label) => (
                          <Badge variant="outline" className="min-w-0 shrink">
                            {label}
                          </Badge>
                        )}
                      />
                    </ItemTitle>
                    <ItemDescription>{row.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button size="sm" variant="outline" onClick={noop}>
                      Forget
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </>
      ),
  ],
  [
    'Badge',
    (scenario) => (
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TruncatedText
            className="text-xs font-medium"
            text={scenario === 'messy' ? longFileName : 'button.tsx'}
          />
          <TruncatedText
            text={scenario === 'messy' ? longBranch : 'main'}
            renderTrigger={(label) => (
              <Badge
                render={<button type="button" />}
                variant="secondary"
                className="max-w-40 min-w-0 shrink"
              >
                {label}
              </Badge>
            )}
          />
        </div>
        <div className="flex min-w-0 flex-wrap gap-1">
          <Badge variant="brand">Open</Badge>
          <Badge variant="warn">Draft</Badge>
          <Badge variant="destructive">
            {scenario === 'failed' || scenario === 'offline'
              ? 'Checks failed'
              : 'Closed'}
          </Badge>
        </div>
      </div>
    ),
  ],
  [
    'Notices',
    (scenario) =>
      notice(scenario, 'Loading history') ??
      (scenario === 'offline' ? (
        <RetryAlert message={offlineMessage} waiting={false} onRetry={noop} />
      ) : (
        <StateNotice
          role="status"
          message={
            scenario === 'messy'
              ? `No commits touch ${deepPath} on ${longBranch}`
              : 'No commits touch this file'
          }
        />
      )),
  ],
  [
    'Field',
    (scenario) => (
      <Field
        data-invalid={scenario === 'failed' || scenario === 'offline'}
        data-disabled={scenario === 'pending' || scenario === 'offline'}
      >
        <FieldLabel htmlFor="catalog-commit-message">
          {scenario === 'messy'
            ? 'Commit message for the reconciliation scheduler change'
            : 'Commit message'}
        </FieldLabel>
        <Input
          id="catalog-commit-message"
          readOnly
          value={fieldValues[scenario]}
          placeholder="Describe the change"
          disabled={scenario === 'pending' || scenario === 'offline'}
          aria-invalid={scenario === 'failed' || scenario === 'offline'}
        />
        {scenario === 'failed' || scenario === 'offline' ? (
          <FieldError>
            {scenario === 'failed' ? failureMessage : offlineMessage}
          </FieldError>
        ) : (
          <FieldDescription>Summarize the change in one line.</FieldDescription>
        )}
      </Field>
    ),
  ],
  [
    'Message',
    (scenario) =>
      notice(scenario, 'Loading conversation') ??
      (scenario === 'empty' ? (
        <StateNotice message="Ask about the Walkthrough" />
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          <Message align="end">
            <MessageContent>
              <Bubble align="end" variant="secondary">
                <BubbleContent>
                  {scenario === 'messy'
                    ? `Why does ${deepPath} retry three times?`
                    : 'Why retry?'}
                </BubbleContent>
              </Bubble>
            </MessageContent>
          </Message>
          <Message>
            <MessageContent>
              <Bubble variant="ghost" className="max-w-full">
                <BubbleContent>
                  {scenario === 'messy'
                    ? `The adapter in ${deepPath} wraps the webhook call in an idempotent retry so a dropped connection from ${longBranch} never double-books a payment.`
                    : 'A dropped connection would double-book a payment.'}
                </BubbleContent>
              </Bubble>
            </MessageContent>
          </Message>
        </div>
      )),
  ],
  [
    'Buttons',
    (scenario) => (
      <div className="flex min-w-0 flex-wrap gap-2">
        <PendingButton
          pending={scenario === 'pending'}
          disabled={scenario === 'offline'}
          onClick={noop}
        >
          Push
        </PendingButton>
        <Button variant="outline" onClick={noop}>
          Cancel
        </Button>
      </div>
    ),
  ],
  [
    'Truncated path',
    (scenario) => {
      const path = scenario === 'messy' ? deepPath : 'src/button.tsx';
      return (
        <div className="flex min-w-0 flex-col gap-1 text-xs">
          <TruncatedText text={path} cut="start" />
          <TruncatedText text={path} cut={{ keep: '.test.tsx' }} />
          <TruncatedText text={path} />
        </div>
      );
    },
  ],
];
