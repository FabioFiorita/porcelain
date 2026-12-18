import { type ReactNode, useState } from 'react';
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import {
  counted,
  type SupportingSection,
} from '@porcelain/client/changes/rules';
import { ROW } from './change-row';

const OPEN_SECTION_FILES = 8;

export function SupportingSections<File>({
  sections,
  row,
}: {
  sections: readonly SupportingSection<File>[];
  row: (file: File) => ReactNode;
}) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  return sections.map(({ name, files }) => {
    const expanded = choices[name] ?? files.length <= OPEN_SECTION_FILES;
    const Icon = expanded ? ChevronDownIcon : ChevronRightIcon;
    return (
      <section key={name} aria-label={name}>
        <button
          type="button"
          className={ROW}
          aria-expanded={expanded}
          onClick={() =>
            setChoices((current) => ({ ...current, [name]: !expanded }))
          }
        >
          <Icon className="size-3 shrink-0" />
          <span className="min-w-0 flex-1 text-muted-foreground">
            {`${name} · ${counted(files.length, 'file')}`}
          </span>
        </button>
        {expanded && <div className="pl-3">{files.map(row)}</div>}
      </section>
    );
  });
}
