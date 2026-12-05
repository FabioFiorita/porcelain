import { join } from 'node:path';
import { Deferred, Effect, Queue, Stream } from 'effect';
import { openCappedLog } from '@porcelain/server/capped-log';

type Write = { chunk: Buffer } | { barrier: Deferred.Deferred<void> };

export const openServerLog = Effect.fn('openServerLog')(function* (
  directory: string,
  limitBytes: number,
) {
  const log = yield* openCappedLog(join(directory, 'server.log'), limitBytes);
  const queue = yield* Queue.make<Write>();
  const write = (chunk: Buffer) =>
    log.append(chunk).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          process.stderr.write(
            `Porcelain: server log not written: ${error.message}\n`,
          );
        }),
      ),
    );
  yield* Stream.fromQueue(queue).pipe(
    Stream.runForEach((entry) =>
      'chunk' in entry
        ? write(entry.chunk)
        : Deferred.succeed(entry.barrier, undefined),
    ),
    Effect.forkScoped,
  );
  const append = Effect.fn('ServerLog.append')((chunk: Buffer) =>
    Queue.offer(queue, { chunk }).pipe(Effect.asVoid),
  );
  const flush = Effect.fn('ServerLog.flush')(function* () {
    const barrier = yield* Deferred.make<void>();
    yield* Queue.offer(queue, { barrier });
    yield* Deferred.await(barrier);
  });
  yield* Effect.addFinalizer(() =>
    flush().pipe(Effect.ensuring(Queue.shutdown(queue))),
  );
  return { append, flush };
});
