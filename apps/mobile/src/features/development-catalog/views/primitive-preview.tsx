import { Box } from '../../../components/ui/box';
import { useState, lazy, Suspense } from 'react';
import { ScrollView } from 'react-native';
import { Text } from '../../../components/ui/text';
import { IconButton } from '../../../components/ui/icon-button';
import { Input } from '../../../components/ui/input';
import { Field } from '../../../components/ui/field';
import { Badge } from '../../../components/ui/badge';
import { Item } from '../../../components/ui/item';
import { Separator } from '../../../components/ui/separator';
import { Card } from '../../../components/ui/card';
import { StatusTile } from '../../../components/ui/status-tile';
import { Spinner } from '../../../components/ui/spinner';
import { FileTree } from '../../../components/ui/file-tree';
import { HistoryList } from '../../../components/ui/history-list';
import type { FileTreeEntry } from '@porcelain/client/files/rules';
import { MatrixFrame, ScenarioBar, StatesMatrix } from './states-matrix';
import { fileTreeScenario, historyScenario } from './list-scenarios';
import type { Scenario } from '@porcelain/client/development/rules';
const NativePreview = __DEV__
  ? lazy(() => import('./native-preview'))
  : () => null;

export function PrimitivePreview({ name }: { name: string }) {
  const [actions, setActions] = useState(0);
  const [value, setValue] = useState('');
  const [expanded, setExpanded] = useState(new Set(['src']));
  const [selected, setSelected] = useState('');
  const [scenario, setScenario] = useState<Scenario>('typical');
  const [narrow, setNarrow] = useState(false);
  const toggle = (id: string) =>
    setExpanded((current) => {
      const path = id.replace(/\/$/, '');
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  if (
    [
      'CodeView',
      'DiffView',
      'MarkdownView',
      'ImageView',
      'HtmlPreview',
    ].includes(name)
  )
    return (
      <Suspense fallback={<Spinner />}>
        <NativePreview name={name} />
      </Suspense>
    );
  if (name === 'States')
    return (
      <StatesMatrix
        scenario={scenario}
        narrow={narrow}
        onScenario={setScenario}
        onNarrow={setNarrow}
      />
    );
  const controls = (
    <Box gap={3} padding={6}>
      <Text variant="title">{name}</Text>
      <ScenarioBar
        scenario={scenario}
        narrow={narrow}
        onScenario={setScenario}
        onNarrow={setNarrow}
      />
    </Box>
  );
  if (name === 'FileTree') {
    const tree = fileTreeScenario(scenario);
    const shown = scenario === 'typical' ? expanded : tree.expanded;
    return (
      <Box className="flex-1" surface="background">
        {controls}
        <Box paddingX={6}>
          <Text variant="secondary">Selected: {selected || 'none'}</Text>
          <Text variant="caption">Menu action: {value || 'none'}</Text>
        </Box>
        <MatrixFrame narrow={narrow}>
          <FileTree
            loaded={tree.loaded}
            nodes={tree.nodes}
            {...(tree.rows ? { rows: tree.rows } : {})}
            header={tree.header}
            changes={tree.changes}
            expanded={shown}
            selected={selected}
            onSelect={setSelected}
            contextMenu={(node) => [
              {
                id: 'open',
                label: openActionLabel(node, shown),
                onPress: () => {
                  if (node.kind === 'directory') toggle(node.path);
                  else setSelected(node.path.replace(/\/$/, ''));
                  setValue(`Open ${node.path}`);
                },
              },
              {
                id: 'details',
                label: 'Show details',
                onPress: () =>
                  setValue(
                    `${node.path} · ${node.ignored ? 'Ignored' : 'Unchanged'}`,
                  ),
              },
            ]}
            onToggle={toggle}
          />
        </MatrixFrame>
      </Box>
    );
  }
  if (name === 'History')
    return (
      <Box className="flex-1" surface="background">
        {controls}
        <MatrixFrame narrow={narrow}>
          <HistoryList
            {...historyScenario(scenario)}
            selected={selected}
            onSelect={setSelected}
          />
        </MatrixFrame>
      </Box>
    );
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      className="flex-1 bg-background"
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Box gap={6} paddingX={6} paddingY={8}>
        <Text variant="title">{name}</Text>
        {name === 'Badge' ? (
          <Box className="flex-row flex-wrap" gap={3}>
            {(
              [
                'default',
                'secondary',
                'outline',
                'destructive',
                'brand',
                'brand-soft',
                'open',
                'draft',
                'merged',
                'closed',
              ] as const
            ).map((variant) => (
              <Badge key={variant} label={variant} variant={variant} />
            ))}
          </Box>
        ) : null}
        {name === 'Item' ? (
          <>
            <Text variant="secondary">Actions: {actions}</Text>
            <Card>
              <Item
                title="Default item"
                description="A title with supporting text"
                leading={<StatusTile name="file" tone="muted" />}
                trailing={<Badge label="Modified" variant="secondary" />}
                onPress={() => setActions(actions + 1)}
              />
              <Separator inset="leading" />
              <Item
                title="Selected item"
                description="Selected rows use a tonal fill"
                leading={<StatusTile name="reviewWaiting" tone="muted" />}
                selected
                onPress={() => setActions(actions + 1)}
              />
              <Separator inset="leading" />
              <Item
                title="Disabled item"
                leading={<StatusTile name="reviewDone" tone="add" />}
                disabled
                onPress={() => setActions(actions + 1)}
              />
            </Card>
            <Item title="Compact item" size="compact" />
          </>
        ) : null}
        {name === 'IconButton' ? (
          <>
            <Text variant="secondary">Actions: {actions}</Text>
            <Box className="flex-row" gap={3}>
              <IconButton
                icon="add"
                accessibilityLabel="Add example"
                variant="filled"
                onPress={() => setActions(actions + 1)}
              />
              <IconButton
                icon="copy"
                accessibilityLabel="Copy example"
                onPress={() => setActions(actions + 1)}
              />
              <IconButton
                icon="close"
                accessibilityLabel="Disabled example"
                disabled
                onPress={() => setActions(actions + 1)}
              />
              <IconButton
                icon="check"
                accessibilityLabel="Pending example"
                pending
                onPress={() => setActions(actions + 1)}
              />
            </Box>
          </>
        ) : null}
        {name === 'Input' ? (
          <>
            <Field label="Name" description="An editable single-line field.">
              <Input
                accessibilityLabel="Name"
                placeholder="Name"
                value={value}
                onChangeText={setValue}
              />
            </Field>
            <Text variant="secondary">Value: {value || 'empty'}</Text>
            <Field label="Comment">
              <Input
                accessibilityLabel="Comment"
                placeholder="Share feedback…"
                multiline
              />
            </Field>
            <Field label="Invalid field" error="This field needs a value.">
              <Input accessibilityLabel="Invalid field" invalid />
            </Field>
            <Field label="Disabled field">
              <Input
                accessibilityLabel="Disabled field"
                value="Cannot edit"
                disabled
              />
            </Field>
          </>
        ) : null}
      </Box>
    </ScrollView>
  );
}

function openActionLabel(node: FileTreeEntry, expanded: ReadonlySet<string>) {
  if (node.kind !== 'directory') return 'Open file';
  return expanded.has(node.path.replace(/\/$/, ''))
    ? 'Collapse folder'
    : 'Expand folder';
}
