import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { statusActivity } from '../../../shared/adapters/status-activity';
import { readPushPermission } from '../adapters/push-notifications';

export const pushPermission = Atom.make((get) => {
  get.addFinalizer(
    statusActivity.subscribe(() => {
      if (statusActivity.isActive()) get.refreshSelf();
    }),
  );
  return Effect.promise(readPushPermission);
});
