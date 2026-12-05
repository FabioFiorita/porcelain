import { Layer } from 'effect';
import { TraceRecorder } from '../../src/ports/trace-recorder.ts';
import { Observability } from '../../src/runtime/observability.ts';

export const untracedObservability = Observability.layer.pipe(
  Layer.provide(Layer.succeed(TraceRecorder, { record: () => undefined })),
);
