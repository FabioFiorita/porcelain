import { Effect, Option, Stream } from 'effect';
import { ChildProcess } from 'effect/process';
import { userInfo } from 'node:os';

const MARK = '__PORCELAIN_PATH__';
const SCRIPT = `echo ${MARK}; /usr/bin/printenv PATH; echo ${MARK}`;
const PLAIN_START = {
  DISABLE_AUTO_UPDATE: 'true',
  ZSH_TMUX_AUTOSTART: 'false',
};
const USUAL_FOLDERS = ['/opt/homebrew/bin', '/usr/local/bin'];

function loginShell(): string {
  return userInfo().shell ?? process.env.SHELL ?? '/bin/zsh';
}

function withUsualFolders(path: string): string {
  return [...new Set([...path.split(':'), ...USUAL_FOLDERS])]
    .filter(Boolean)
    .join(':');
}

export const readLoginShellPath = Effect.fn('readLoginShellPath')(function* (
  shell: string = loginShell(),
  current: string = process.env.PATH ?? '',
) {
  const output = yield* ChildProcess.make(shell, ['-ilc', SCRIPT], {
    env: PLAIN_START,
    extendEnv: true,
    stdin: 'ignore',
    stderr: 'ignore',
    killSignal: 'SIGKILL',
  }).pipe(
    Effect.flatMap((child) =>
      child.stdout.pipe(
        Stream.decodeText(),
        Stream.scan(
          () => '',
          (text, chunk) => text + chunk,
        ),
        Stream.takeUntil((text) => text.split(MARK).length > 2),
        Stream.runLast,
      ),
    ),
    Effect.scoped,
    Effect.timeoutOption('10 seconds'),
    Effect.map(Option.flatten),
    Effect.orElseSucceed(Option.none<string>),
  );
  const path = Option.getOrElse(output, () => '')
    .split(MARK)[1]
    ?.trim();
  if (path) return path;
  process.stderr.write(
    'Porcelain: the login shell did not give its PATH; using the usual folders\n',
  );
  return withUsualFolders(current);
});
