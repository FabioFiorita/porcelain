import { TopBarActions } from '../../../shared/application/top-bar';
import type { TopBarAction } from '../../../components/ui/top-bar-items';
import { useState, type ReactNode } from 'react';
import { useAtomSet, useAtomValue } from '@effect/atom-react';
import { FlatList, View, type FlatListProps } from 'react-native';
import { Box } from '../../../components/ui/box';
import { DiffView } from '../../documents/index';
import { PageHeader } from '../../../components/ui/document-header';
import { ErrorState } from '../../../components/ui/error-state';
import { Icon } from '../../../components/ui/icon';
import { Item } from '../../../components/ui/item';
import { ListDetail } from '../../../components/ui/list-detail';
import { documentHeading } from '../../../shared/rules/document-heading';
import { sourceLanguage } from '../../../shared/rules/highlight-code';
import { usePreferences } from '../../preferences/index';
import {
  diffCountsLabel,
  diffPageRows,
  fileAtTop,
  fileMenuLabels,
  openingFile,
  stuckHeading,
  headingRow,
  type DiffPageFile,
  type DiffPageRow,
  type DiffPageState,
} from '../rules/diff-page';
import { diffPageCurrent, diffPageOpening, diffPageStuck } from '../store';
import type { Workspace } from '../../projects/index';
import { useLineComments } from './line-comments';

export type { DiffPageFile, DiffPageState } from '../rules/diff-page';

export type DiffPagePartProps<F extends DiffPageFile> = {
  file: F;
  index: number;
  part: DiffPageRow['kind'];
  onOpen: () => void;
};

const MENU_FILES = 100;

type Viewable = Parameters<
  NonNullable<FlatListProps<DiffPageRow>['onViewableItemsChanged']>
>[0];

export function DiffPage<F extends DiffPageFile>({
  page,
  title,
  subtitle,
  actions = [],
  header,
  files,
  empty,
  initialFile,
  part,
  onOpenFile,
  onFocused,
  onFirstHeadingLayout,
  overlay,
  place = 'screen',
}: {
  place?: 'screen' | 'pane' | undefined;
  page: string;
  title: string;
  subtitle?: string | undefined;
  actions?: readonly TopBarAction[];
  header: (current: F | undefined) => ReactNode;
  files: readonly F[];
  empty: ReactNode;
  initialFile?: string | undefined;
  part: (props: DiffPagePartProps<F>) => ReactNode;
  onOpenFile: (file: F) => void;
  onFocused?: (() => void) | undefined;
  onFirstHeadingLayout?: (() => void) | undefined;
  overlay?: ReactNode;
}) {
  const reading = useAtomValue(diffPageOpening(page));
  const focused = files.findIndex((file) => file.key === initialFile);
  const initial = openingFile(focused, reading, files.length);
  const setCurrent = useAtomSet(diffPageCurrent(page));
  const setStuck = useAtomSet(diffPageStuck(page));
  const [list, setList] = useState<FlatList<DiffPageRow> | null>(null);
  const [beside, setBeside] = useState(false);
  const [pending, setPending] = useState(
    initial > 0 ? headingRow(initial) : undefined,
  );
  const [onViewable] = useState(() => ({ viewableItems }: Viewable) => {
    const visible = viewableItems.flatMap((item) =>
      typeof item.index === 'number' ? [item.index] : [],
    );
    const top = fileAtTop(visible);
    if (top !== undefined) setCurrent(top);
    setStuck(stuckHeading(visible));
  });
  const jump = (index: number) => {
    setCurrent(index);
    setPending(headingRow(index));
    list?.scrollToIndex({ index: headingRow(index), animated: false });
  };
  const aim = (index: number) =>
    requestAnimationFrame(() =>
      list?.scrollToIndex({ index, animated: false }),
    );
  const rows = diffPageRows(files.length);
  const filesAction: TopBarAction = {
    kind: 'choice',
    id: 'files',
    label: 'Files',
    icon: 'files',
    choices: fileMenuLabels(files, MENU_FILES).map((label, index) => ({
      label,
      selected: false,
      onPress: () => jump(index),
    })),
  };
  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        place={place}
        actions={
          beside || files.length < 2 ? actions : [...actions, filesAction]
        }
      />
      {place === 'pane' ? (
        <TopBarActions
          owner="document-pane"
          actions={
            beside || files.length < 2 ? actions : [...actions, filesAction]
          }
        />
      ) : null}
      <ListDetail
        collapse="detail"
        list={() => (
          <DiffPageFiles
            page={page}
            files={files}
            onSelect={jump}
            onShown={setBeside}
          />
        )}
        detail={
          <View className="flex-1" collapsable={false}>
            <FlatList
              ref={(node) => {
                setList(node);
                if (node && focused >= 0) onFocused?.();
              }}
              className="flex-1 bg-background"
              contentInsetAdjustmentBehavior="automatic"
              data={rows}
              extraData={[files, pending]}
              keyExtractor={(row) =>
                `${row.kind}:${files[row.file]?.key ?? ''}`
              }
              ListHeaderComponent={
                <DiffPageHeader page={page} files={files} header={header} />
              }
              ListEmptyComponent={<>{empty}</>}
              initialNumToRender={6}
              maxToRenderPerBatch={2}
              removeClippedSubviews={false}
              windowSize={9}
              {...(pending === undefined
                ? { maintainVisibleContentPosition: { minIndexForVisible: 0 } }
                : {})}
              onViewableItemsChanged={onViewable}
              onScrollBeginDrag={() => setPending(undefined)}
              onContentSizeChange={() => {
                if (pending !== undefined) aim(pending);
              }}
              onScrollToIndexFailed={(info) =>
                list?.scrollToOffset({
                  offset: info.averageItemLength * info.index,
                  animated: false,
                })
              }
              renderItem={({ item, index }) => {
                const file = files[item.file];
                if (!file) return null;
                const firstHeadingLayout =
                  index === 0 ? onFirstHeadingLayout : undefined;
                const content = part({
                  file,
                  index: item.file,
                  part: item.kind,
                  onOpen: () => onOpenFile(file),
                });
                return (
                  <View
                    collapsable={false}
                    onLayout={
                      index === pending ? () => aim(index) : firstHeadingLayout
                    }
                  >
                    {content}
                  </View>
                );
              }}
            />
            <PinnedHeading
              page={page}
              files={files}
              part={part}
              onOpenFile={onOpenFile}
            />
            {overlay}
          </View>
        }
      />
    </>
  );
}

function DiffPageHeader<F extends DiffPageFile>({
  page,
  files,
  header,
}: {
  page: string;
  files: readonly F[];
  header: (current: F | undefined) => ReactNode;
}) {
  const current = useAtomValue(diffPageCurrent(page));
  return <>{header(files[current])}</>;
}

function PinnedHeading<F extends DiffPageFile>({
  page,
  files,
  part,
  onOpenFile,
}: {
  page: string;
  files: readonly F[];
  part: (props: DiffPagePartProps<F>) => ReactNode;
  onOpenFile: (file: F) => void;
}) {
  const stuck = useAtomValue(diffPageStuck(page));
  const file = stuck === undefined ? undefined : files[stuck];
  if (!file || stuck === undefined) return null;
  return (
    <View className="absolute inset-x-0 top-0" collapsable={false}>
      {part({
        file,
        index: stuck,
        part: 'heading',
        onOpen: () => onOpenFile(file),
      })}
    </View>
  );
}

function DiffPageFiles<F extends DiffPageFile>({
  page,
  files,
  onSelect,
  onShown,
}: {
  page: string;
  files: readonly F[];
  onSelect: (index: number) => void;
  onShown: (shown: boolean) => void;
}) {
  const current = useAtomValue(diffPageCurrent(page));
  return (
    <FlatList
      ref={(list) => {
        if (!list) return;
        onShown(true);
        return () => onShown(false);
      }}
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={files}
      extraData={current}
      keyExtractor={(file) => file.key}
      renderItem={({ item, index }) => {
        const { title, subtitle } = documentHeading(item.path, item.details);
        return (
          <Item
            size="compact"
            title={title}
            titleNumberOfLines={1}
            {...(subtitle ? { description: subtitle } : {})}
            descriptionNumberOfLines={1}
            selected={index === current}
            accessibilityLabel={`Go to ${fileLabel(item)}`}
            onPress={() => onSelect(index)}
          />
        );
      }}
    />
  );
}

export type DiffPageComments = { workspace: Workspace; page: string };

export function DiffPagePart({
  file,
  part,
  state,
  onOpen,
  openLabel = 'Open file',
  comments,
  headingAction,
}: {
  file: DiffPageFile;
  part: DiffPageRow['kind'];
  state: DiffPageState;
  onOpen: () => void;
  openLabel?: 'Open file' | 'Open diff';
  comments?: DiffPageComments | undefined;
  headingAction?: ReactNode;
}) {
  return part === 'heading' ? (
    <DiffPageHeading
      file={file}
      state={state}
      onOpen={onOpen}
      action={headingAction}
    />
  ) : (
    <DiffPageContent
      path={file.path}
      section={file.key}
      state={state}
      onOpen={onOpen}
      openLabel={openLabel}
      comments={comments}
    />
  );
}

function DiffPageHeading({
  file,
  state,
  onOpen,
  action,
}: {
  file: DiffPageFile;
  state: DiffPageState;
  onOpen: () => void;
  action: ReactNode;
}) {
  const counts =
    state.kind === 'loading' || state.kind === 'failed'
      ? undefined
      : diffCountsLabel(state);
  const { title, subtitle } = documentHeading(file.path, [
    ...file.details,
    counts,
  ]);
  return (
    <Box surface="background" divider="bottom">
      <Item
        size="compact"
        title={title}
        titleNumberOfLines={1}
        {...(subtitle ? { description: subtitle } : {})}
        descriptionNumberOfLines={1}
        trailing={<Icon name="chevron" tone="muted" />}
        action={action}
        accessibilityLabel={`Open ${fileLabel(file)}${counts ? `, ${counts}` : ''}`}
        onPress={onOpen}
      />
    </Box>
  );
}

function DiffPageContent({
  path,
  section,
  state,
  onOpen,
  openLabel,
  comments,
}: {
  path: string;
  section: string;
  state: DiffPageState;
  onOpen: () => void;
  openLabel: 'Open file' | 'Open diff';
  comments: DiffPageComments | undefined;
}) {
  const { preferences } = usePreferences();
  switch (state.kind) {
    case 'loading':
      return null;
    case 'failed':
      return (
        <Box padding={4}>
          <ErrorState
            message="Couldn't load diff"
            retry={{ label: 'Retry', onPress: state.retry }}
          />
        </Box>
      );
    case 'notice':
    case 'large':
      return (
        <Item
          size="compact"
          title={openLabel}
          description={
            state.kind === 'notice'
              ? state.title
              : `Large diff · ${state.lines.toLocaleString()} lines`
          }
          onPress={onOpen}
        />
      );
    case 'lines':
      return (
        <View collapsable={false}>
          {comments ? (
            <CommentedDiff
              {...comments}
              path={path}
              section={section}
              lines={state.lines}
              wrap={preferences.lineOverflow === 'wrap'}
            />
          ) : (
            <DiffView
              lines={state.lines}
              language={sourceLanguage(path)}
              wrap={preferences.lineOverflow === 'wrap'}
              fit
            />
          )}
        </View>
      );
  }
}

function CommentedDiff({
  workspace,
  page,
  path,
  section,
  lines,
  wrap,
}: DiffPageComments & {
  path: string;
  section: string;
  lines: Extract<DiffPageState, { kind: 'lines' }>['lines'];
  wrap: boolean;
}) {
  const comments = useLineComments({ workspace, page, path, section, lines });
  return (
    <DiffView
      {...comments}
      lines={lines}
      language={sourceLanguage(path)}
      wrap={wrap}
      fit
    />
  );
}

function fileLabel(file: DiffPageFile) {
  return [file.path, ...file.details].filter(Boolean).join(' · ');
}
