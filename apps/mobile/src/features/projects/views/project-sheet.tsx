import type { ReactNode } from 'react';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import type { RuntimeConnection } from '@porcelain/client/transport';
import type { Project } from '@porcelain/client/projects/rules';
import { Empty } from '../../../components/ui/empty';
import { Sheet } from '../../../components/ui/sheet';
import { ComputerConnectionNotice } from '../../access';
import { useInventory } from '../queries/inventory';
import { useComputerConnection } from '../store';

export function ProjectSheet({
  title,
  environmentId,
  projectId,
  children,
}: {
  title: string;
  environmentId: string | undefined;
  projectId: string | undefined;
  children: (connection: RuntimeConnection, project: Project) => ReactNode;
}) {
  const connection = useComputerConnection(environmentId);
  const inventory = useInventory(connection);
  const project = Option.getOrUndefined(
    AsyncResult.value(inventory.result),
  )?.projects.find((entry) => entry.id === projectId);
  return (
    <Sheet title={title}>
      {connection && project ? (
        children(connection, project)
      ) : (
        <Empty title="Project unavailable" />
      )}
      <ComputerConnectionNotice environmentId={environmentId} />
    </Sheet>
  );
}
