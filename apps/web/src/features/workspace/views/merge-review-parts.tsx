import { Fragment } from 'react';
import { CheckIcon } from 'lucide-react';
import { counted, type ReviewRange } from '@porcelain/client/changes/rules';
import type { OpenRows } from '../queries/merge-review';
import type { MergePart } from '../rules/merge-review';
import {
  BranchDocument,
  type BranchDocumentProps,
  type ComparedBranch,
} from './branch-document';
import { ClaimCode } from './merge-review-code';
import { MergeRow } from './merge-review-row';
import { MarkAllReviewed } from './reviewed-control';

type PartsProps = BranchDocumentProps & {
  branch: ComparedBranch;
  range: ReviewRange;
};

export function MergeParts({
  parts,
  rows,
  title,
  ...props
}: PartsProps & {
  parts: readonly MergePart[];
  rows: OpenRows;
  title: string;
}) {
  return (
    <section aria-label={title}>
      <h2 className="mb-2 px-2 text-ui text-muted-foreground">{title}</h2>
      <ul className="divide-y border-y">
        {parts.map((part) => (
          <MergeRow
            key={part.id}
            open={rows.isOpen(part.id)}
            onToggle={() => rows.toggle(part.id)}
            title={
              <>
                <span className="block">{part.name}</span>
                {part.part?.about && (
                  <span className="block font-normal text-muted-foreground">
                    {part.part.about}
                  </span>
                )}
              </>
            }
            aside={<FilesLeft part={part} />}
          >
            <div className="space-y-6">
              {part.part && (
                <PartEvidence
                  part={part.part}
                  changed={props.branch.files}
                  onOpen={props.onOpen}
                />
              )}
              {part.items.length > 0 && <PartCode {...props} part={part} />}
            </div>
          </MergeRow>
        ))}
      </ul>
    </section>
  );
}

function FilesLeft({ part: { items, left } }: { part: MergePart }) {
  if (items.length === 0) return null;
  return (
    <span className="shrink-0 text-right text-caption text-muted-foreground tabular-nums">
      {left === 0 ? (
        <CheckIcon
          role="img"
          aria-label="Done"
          className="size-4 text-add-fg"
        />
      ) : (
        `${left < items.length ? `${left} of ` : ''}${counted(items.length, 'file')}`
      )}
    </span>
  );
}

function PartCode({
  branch,
  range,
  part,
  ...props
}: PartsProps & { part: MergePart }) {
  return (
    <section aria-label={`Code: ${part.name}`} className="flex flex-col">
      <BranchDocument
        {...props}
        compared={branch}
        pile={`merge-review:${part.id}`}
        only={part.items.map(({ path }) => path)}
        fullHeight
        interaction={{
          ...props.interaction,
          active: false,
          quiet: true,
          toolbarTarget: null,
          fileTarget: undefined,
          entry: `${props.interaction.entry}:${part.id}`,
        }}
        heading={{
          title: <span className="text-ui">All the code</span>,
          titleLabel: `All the code: ${part.name}`,
          embedded: true,
          after: (
            <MarkAllReviewed
              scope={props.scope}
              context={props.context}
              entries={part.items}
              range={range}
            />
          ),
        }}
      />
    </section>
  );
}

function PartEvidence({
  part: { ask, proof, files, lines },
  changed,
  onOpen,
}: {
  changed: ComparedBranch['files'];
  part: NonNullable<MergePart['part']>;
  onOpen: BranchDocumentProps['onOpen'];
}) {
  const facts = [
    ['Ask yourself', ask],
    ['Their proof', proof],
    [
      'Files',
      files.length === 0 ? 'Counted in the claim that named them first.' : '',
    ],
  ].filter(([, text]) => text);
  return (
    <>
      {facts.length > 0 && (
        <dl className="grid max-w-reading gap-x-6 gap-y-1 text-ui @2xl/pane:grid-cols-[7rem_minmax(0,1fr)] @2xl/pane:gap-y-2">
          {facts.map(([name, text]) => (
            <Fragment key={name}>
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="text-pretty">{text}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      {lines.length > 0 && (
        <section aria-label="The lines that matter">
          <h2 className="mb-2 text-ui font-semibold">The lines that matter</h2>
          <div className="space-y-3">
            {lines.map((place) => (
              <ClaimCode
                key={`${place.side}:${place.path}:${place.start}`}
                place={place}
                files={changed}
                onOpen={onOpen}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
