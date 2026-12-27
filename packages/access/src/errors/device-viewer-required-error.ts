import { Schema } from 'effect';

export class DeviceViewerRequiredError extends Schema.TaggedError<DeviceViewerRequiredError>()(
  'DeviceViewerRequiredError',
  {},
) {
  override get message() {
    return 'Only a paired device can do this';
  }
}
