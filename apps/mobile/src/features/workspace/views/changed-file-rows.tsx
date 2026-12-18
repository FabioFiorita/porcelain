import { Fragment, type ComponentProps } from 'react';
import { useAtom } from '@effect/atom-react';
import {
  changeStatusMarks,
  type ChangeStatus,
  type FileChangeMarks,
} from '@porcelain/client/files/rules';
import {
  counted,
  type SupportingSection,
} from '@porcelain/client/changes/rules';
import { Badge } from '../../../components/ui/badge';
import { Card } from '../../../components/ui/card';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { StatusDot } from '../../../components/ui/status-dot';
import type { ReviewFile } from '../rules/comparison';
import { supportingFilesShown } from '../store';

const OPEN_SECTION_FILES = 8;

type ChangedFileRowsProps = {
  files: readonly ReviewFile[];
  selected: string | undefined;
  changes: FileChangeMarks;
  comments: ReadonlyMap<string, number>;
  onFile: (path: string) => void;
  onFirstLayout?: ComponentProps<typeof Item>['onLayout'];
};

export function ChangedFileRows({
  files,
  selected,
  changes,
  comments,
  onFile,
  onFirstLayout,
}: ChangedFileRowsProps) {
  return files.map((file, index) => {
    const status = changes.files.get(file.path);
    const drafts = comments.get(file.path);
    return (
      <Fragment key={file.path}>
        <Separator inset="leading" />
        <Item
          title={file.path}
          titleDecoration={
            file.reviewStatus === 'reviewed' ? 'line-through' : undefined
          }
          description={file.note}
          leading={<ChangeStatusDot status={status} />}
          titleTrailing={
            drafts ? (
              <Badge
                variant="secondary"
                icon="comment"
                label={String(drafts)}
              />
            ) : undefined
          }
          accessibilityLabel={`Review ${file.path}, ${changeLabel(status)}, ${file.note}, ${reviewStatusLabel(file.reviewStatus)}${draftLabel(drafts)}`}
          selected={file.path === selected}
          onPress={() => onFile(file.path)}
          onLayout={index === 0 ? onFirstLayout : undefined}
        />
      </Fragment>
    );
  });
}

export function SupportingFilesCard({
  workspace,
  sections,
  ...rows
}: Omit<ChangedFileRowsProps, 'files' | 'onFirstLayout'> & {
  workspace: string;
  sections: readonly SupportingSection<ReviewFile>[];
}) {
  const [shown, setShown] = useAtom(supportingFilesShown(workspace));
  const count = sections.reduce((sum, { files }) => sum + files.length, 0);
  return (
    <Card>
      <GroupRow
        title="Supporting files"
        files={count}
        expanded={shown.open}
        onPress={() => setShown({ ...shown, open: !shown.open })}
      />
      {shown.open
        ? sections.map(({ name, files }) => {
            const expanded =
              shown.sections[name] ?? files.length <= OPEN_SECTION_FILES;
            return (
              <Fragment key={name}>
                <Separator />
                <GroupRow
                  size="compact"
                  title={name}
                  files={files.length}
                  expanded={expanded}
                  onPress={() =>
                    setShown({
                      ...shown,
                      sections: { ...shown.sections, [name]: !expanded },
                    })
                  }
                />
                {expanded ? <ChangedFileRows {...rows} files={files} /> : null}
              </Fragment>
            );
          })
        : null}
    </Card>
  );
}

function GroupRow({
  title,
  files,
  expanded,
  size,
  onPress,
}: {
  title: string;
  files: number;
  expanded: boolean;
  size?: 'compact';
  onPress: () => void;
}) {
  const label = `${title} · ${counted(files, 'file')}`;
  return (
    <Item
      title={label}
      {...(size ? { size } : {})}
      leading={<Icon name={expanded ? 'down' : 'chevron'} tone="muted" />}
      accessibilityLabel={`${expanded ? 'Hide' : 'Show'} ${label}`}
      onPress={onPress}
    />
  );
}

const changeTones: Record<
  ChangeStatus,
  ComponentProps<typeof StatusDot>['tone']
> = {
  added: 'add',
  untracked: 'add',
  modified: 'warning',
  deleted: 'del',
  renamed: 'info',
};

function ChangeStatusDot({ status }: { status: ChangeStatus | undefined }) {
  return (
    <StatusDot
      label={changeLabel(status)}
      tone={status ? changeTones[status] : 'muted'}
    />
  );
}

function changeLabel(status: ChangeStatus | undefined) {
  return status ? changeStatusMarks[status].label : 'Changed';
}

function draftLabel(count: number | undefined) {
  if (!count) return '';
  return count === 1 ? ', 1 draft comment' : `, ${count} draft comments`;
}

function reviewStatusLabel(status: ReviewFile['reviewStatus']) {
  if (status === 'stale') return 'Changed since review';
  if (status === 'reviewed') return 'Reviewed';
  return 'Unreviewed';
}
