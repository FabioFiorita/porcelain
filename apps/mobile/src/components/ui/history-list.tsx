import { useResolveClassNames } from 'uniwind';
import type { ReactNode } from 'react';
import { FlatList, View } from 'react-native';
import { CommitRow, type HistoryEntry } from './commit-row';
import { Empty } from './empty';
import { Spinner } from './spinner';
import { Text } from './text';
import { Item } from './item';
import { useListReadingOffset } from './list-reading-offset';
import { useListReveal } from './list-reveal';

export function HistoryList({
  entries,
  selected,
  highlighted,
  loading = false,
  hasMore = false,
  onSelect,
  onLoadMore,
  footer,
  header,
  uncommitted,
  onOpenUncommitted,
  unavailable = false,
  empty,
  scrollOffset = 0,
  onScrollOffset,
  flat = false,
}: {
  flat?: boolean;
  entries: readonly HistoryEntry[];
  selected?: string;
  highlighted?: string | undefined;
  loading?: boolean;
  hasMore?: boolean;
  onSelect: (id: string) => void;
  onLoadMore?: () => void;
  footer?: ReactNode;
  header?: ReactNode;
  uncommitted?: string;
  onOpenUncommitted?: (() => void) | undefined;
  unavailable?: boolean;
  empty?: ReactNode;
  scrollOffset?: number;
  onScrollOffset?: ((offset: number) => void) | undefined;
}) {
  const padding = useResolveClassNames('px-2');
  const reading = useListReadingOffset(
    scrollOffset,
    !loading && entries.length > 0,
    onScrollOffset,
  );
  const reveal = useListReveal();
  return (
    <FlatList
      {...reading}
      {...reveal.props}
      ref={(list) => {
        reading.ref(list);
        reveal.attach(
          list,
          entries.findIndex((entry) => entry.id === highlighted),
        );
      }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={padding}
      ListHeaderComponent={
        <>
          {header}
          {uncommitted ? (
            <View className="flex-row items-stretch">
              <View
                className="w-6 items-center"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
              >
                <View className="h-4" />
                <View className="size-2.5 rounded-full border border-dashed border-muted-foreground bg-background" />
                <View
                  className={`w-px flex-1 ${entries.length ? 'bg-graph-1' : ''}`}
                />
              </View>
              <View className="min-w-0 flex-1 border-b border-border">
                <Item
                  title="Uncommitted changes"
                  {...(onOpenUncommitted ? { onPress: onOpenUncommitted } : {})}
                  trailing={
                    <Text variant="caption" tone="muted">
                      {uncommitted}
                    </Text>
                  }
                />
              </View>
            </View>
          ) : null}
        </>
      }
      data={entries}
      keyExtractor={(entry) => entry.id}
      renderItem={({ item, index }) => (
        <CommitRow
          entry={item}
          selected={selected === item.id}
          highlighted={highlighted === item.id}
          connected={!flat && (index > 0 || Boolean(uncommitted))}
          last={flat || (index === entries.length - 1 && !hasMore)}
          onPress={() => onSelect(item.id)}
        />
      )}
      ListEmptyComponent={
        loading || unavailable || hasMore ? (
          <></>
        ) : (
          <>{empty ?? <Empty title="No commits yet" />}</>
        )
      }
      ListFooterComponent={
        footer !== undefined ? (
          <>{footer}</>
        ) : loading ? (
          <Spinner />
        ) : entries.length && !hasMore ? (
          <View className="py-4">
            <Text variant="caption" tone="muted" className="text-center">
              End of history
            </Text>
          </View>
        ) : (
          <></>
        )
      }
      onEndReached={() => {
        if (hasMore && !loading) onLoadMore?.();
      }}
      onEndReachedThreshold={0.3}
    />
  );
}
