import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

export const openLink = Effect.fn('Installer.openLink')(function* (
  link: string,
) {
  const child = yield* ChildProcess.make(
    process.platform === 'darwin' ? 'open' : 'xdg-open',
    [link],
    { detached: true, stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' },
  );
  yield* child.unref.pipe(Effect.asVoid);
  return (yield* child.exitCode) === 0;
}, Effect.scoped);
