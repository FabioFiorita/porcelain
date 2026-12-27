import type {
  AuthenticatedDevice,
  EndDeviceAccessInput,
} from '@porcelain/access/models';
import type { Effect } from 'effect';

export type { AuthenticatedDevice };

export interface EndDeviceAccessUseCasePort {
  execute(
    input: EndDeviceAccessInput,
  ): Effect.Effect<AuthenticatedDevice | undefined>;
}
