import type {
  AuthenticateDeviceInput,
  AuthenticateDeviceResult,
} from '@porcelain/access/models';
import type { Effect } from 'effect';

export type DeviceEnding = NonNullable<
  Extract<AuthenticateDeviceResult, { kind: 'refused' }>['ended']
>;

export interface AuthenticateDeviceUseCasePort {
  execute(
    input: AuthenticateDeviceInput,
  ): Effect.Effect<AuthenticateDeviceResult>;
}
