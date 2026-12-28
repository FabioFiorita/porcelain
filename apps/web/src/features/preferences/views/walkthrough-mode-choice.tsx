import type { Project } from '@porcelain/client/projects/rules';
import { Label } from '@/components/ui/label';
import { Radio, RadioGroup } from '@/components/ui/radio-group';

type WalkthroughMode = NonNullable<Project['walkthroughSettings']>['mode'];
const modeChoices: readonly {
  mode: WalkthroughMode;
  label: string;
  note: string;
}[] = [
  {
    mode: 'manual',
    label: 'Manual',
    note: 'You press Write walkthrough when you want one.',
  },
  {
    mode: 'automatic',
    label: 'Automatic',
    note: 'Porcelain writes one when a pull request with a worktree is ready for review. Each one uses your Claude or Codex plan.',
  },
];

export function WalkthroughModeChoice({
  labelled,
  value,
  disabled,
  onChange,
}: {
  labelled: boolean;
  value: WalkthroughMode;
  disabled: boolean;
  onChange: (mode: WalkthroughMode) => void;
}) {
  return (
    <div className="grid gap-2">
      {labelled && <p className="text-sm font-medium">Write walkthroughs</p>}
      <RadioGroup
        aria-label="Walkthrough mode"
        value={value}
        disabled={disabled}
        onValueChange={(mode) => {
          if (mode !== null) onChange(mode);
        }}
      >
        {modeChoices.map((choice) => (
          <div key={choice.mode} className="flex gap-2">
            <Radio
              id={`walkthrough-mode-${choice.mode}`}
              className="mt-px"
              value={choice.mode}
              aria-describedby={`walkthrough-mode-${choice.mode}-note`}
            />
            <div className="grid gap-1">
              <Label htmlFor={`walkthrough-mode-${choice.mode}`}>
                {choice.label}
              </Label>
              <p
                id={`walkthrough-mode-${choice.mode}-note`}
                className="text-ui text-muted-foreground"
              >
                {choice.note}
              </p>
            </div>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}
