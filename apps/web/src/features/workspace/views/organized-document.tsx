import { CheckIcon, RefreshCwIcon } from 'lucide-react';
import {
  basename,
  branchReviewRange,
  counted,
  mergeBranchChanges,
} from '@porcelain/client/changes/rules';
import { Button } from '@/components/ui/button';
import { StateFailure, StateNotice } from '@/shared/views/state-notice';
import { BarAction } from '@/shared/workspace/bar-action';
import { useOrganizeDiff } from '../commands/organize-diff';
import { useReviewedMarks } from '../queries/reviewed';
import { ORGANIZED, type OpenDocument } from '../rules/documents';
import {
  filesToLookAt,
  ORGANIZER_MISSING,
  type OrganizedDiff,
  type OrganizedGroup,
  organizedGroups,
} from '../rules/organized-diff';
import {
  BranchDocument,
  type BranchDocumentProps,
  type ComparedBranch,
} from './branch-document';
import { BranchState } from './branch-state';
import { CodePending } from './document-pending';
import { MarkAllReviewed } from './reviewed-control';

export function OrganizedDocument(props: BranchDocumentProps) {
  return (
    <BranchState
      scope={props.scope}
      context={props.context}
      base={props.base}
      pending={<CodePending label="Comparing the branch" />}
    >
      {(branch) =>
        branch.base ? (
          <Organized {...props} branch={branch} against={branch.base.ref} />
        ) : null
      }
    </BranchState>
  );
}

function Organized({
  branch,
  against,
  ...props
}: BranchDocumentProps & { branch: ComparedBranch; against: string }) {
  const { organized, working, failure, organize, ready, missing } =
    useOrganizeDiff(props.scope, props.context, against);
  if (working) return <CodePending label="Organizing the diff" />;
  if (organized)
    return (
      <OrganizedCode
        {...props}
        branch={branch}
        organized={organized}
        failure={failure}
        onAgain={ready ? () => void organize() : undefined}
      />
    );
  if (failure)
    return (
      <StateFailure description={failure} onRetry={() => void organize()} />
    );
  return (
    <StateNotice
      message="This diff is not organized yet."
      action={
        <Button
          size="sm"
          disabled={!ready}
          focusableWhenDisabled
          title={missing ? ORGANIZER_MISSING : undefined}
          onClick={() => void organize()}
        >
          Organize the diff
        </Button>
      }
    />
  );
}

function OrganizedCode({
  branch,
  organized,
  failure,
  onAgain,
  ...props
}: BranchDocumentProps & {
  branch: ComparedBranch;
  organized: OrganizedDiff;
  failure: string | undefined;
  onAgain: (() => void) | undefined;
}) {
  const range = branchReviewRange(branch);
  const items = mergeBranchChanges(
    branch.files,
    useReviewedMarks(props.scope, props.context, range),
  );
  const groups = organizedGroups(organized, items);
  const look = filesToLookAt(groups);
  const title = `${look} to look at`;
  const several = groups.filter((group) => group.look).length > 1;
  return (
    <BranchDocument
      {...props}
      compared={branch}
      pile="organized"
      only={groups.flatMap((group) => group.items.map(({ path }) => path))}
      groups={
        new Map(
          groups.flatMap((group) =>
            group.items.map(
              ({ path }) =>
                [
                  path,
                  group.look
                    ? { folded: false, ...(several && { label: group.title }) }
                    : { folded: true, label: 'Nothing to look at' },
                ] as const,
            ),
          ),
        )
      }
      heading={{
        title,
        titleLabel: title,
        after: (
          <>
            {onAgain && (
              <BarAction
                label="Organize again"
                iconOnly
                icon={RefreshCwIcon}
                onClick={onAgain}
              />
            )}
            <MarkAllReviewed
              scope={props.scope}
              context={props.context}
              entries={items}
              range={range}
            />
          </>
        ),
        about: (
          <GroupList
            groups={groups}
            stale={organized.headOid !== branch.head.oid}
            failure={failure}
            onOpen={props.onOpen}
          />
        ),
      }}
    />
  );
}

function GroupList({
  groups,
  stale,
  failure,
  onOpen,
}: {
  groups: readonly OrganizedGroup[];
  stale: boolean;
  failure: string | undefined;
  onOpen: OpenDocument;
}) {
  const skipped = groups.filter(({ look }) => !look);
  return (
    <div className="space-y-6 pt-2 pb-3">
      {failure && (
        <p role="alert" className="text-ui">
          {`This is the earlier result. ${failure}`}
        </p>
      )}
      {stale && (
        <p className="text-ui text-graph-4">
          The branch changed after this. Organize it again to be sure.
        </p>
      )}
      <ol className="space-y-5">
        {groups
          .filter(({ look }) => look)
          .map((group) => (
            <li key={group.title}>
              <Group group={group} onOpen={onOpen} />
            </li>
          ))}
      </ol>
      {skipped.length > 0 && (
        <section>
          <h2 className="text-ui text-muted-foreground">
            Nothing to look at, folded at the end
          </h2>
          <ul className="mt-2 divide-y border-y">
            {skipped.map(({ title, why, items }) => (
              <li
                key={title}
                className="flex items-baseline justify-between gap-6 py-2 text-ui"
              >
                <span className="min-w-0 text-pretty">
                  <span className="font-medium">{title}</span>{' '}
                  <span className="text-muted-foreground">{why}</span>
                </span>{' '}
                <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                  {counted(items.length, 'file')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Group({
  group: { title, why, items },
  onOpen,
}: {
  group: OrganizedGroup;
  onOpen: OpenDocument;
}) {
  return (
    <>
      <h2 className="text-section font-semibold text-pretty">{title}</h2>
      <p className="mt-0.5 max-w-reading text-prose text-pretty text-foreground-2">
        {why}
      </p>
      <ul className="mt-1 -ml-2 flex flex-wrap gap-x-1">
        {items.map(({ path, reviewStatus }) => (
          <li key={path}>
            <Button
              size="sm"
              variant="ghost-muted"
              title={path}
              onClick={() => onOpen(ORGANIZED, { path })}
            >
              {reviewStatus === 'reviewed' && (
                <CheckIcon data-icon="inline-start" aria-label="Reviewed" />
              )}
              {basename(path)}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
