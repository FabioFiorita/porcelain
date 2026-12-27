import { expect, it } from 'vite-plus/test';
import { quietSshCommand } from './quiet-ssh-command.ts';

it.each([
  ['/run/user/1000/gcr/ssh', 'none'],
  ['/home/someone/.1password/agent.sock', 'none'],
  [undefined, 'none'],
  ['/private/tmp/com.apple.launchd.a1B2/Listeners', 'SSH_AUTH_SOCK'],
  ['/run/user/1000/openssh_agent', 'SSH_AUTH_SOCK'],
  ['/tmp/ssh-XXa1/agent.42', 'SSH_AUTH_SOCK'],
])(
  'with the key agent at %s asks it only when it never shows a prompt',
  (socket, agent) => {
    expect(quietSshCommand(undefined, socket)).toBe(
      `ssh -o BatchMode=yes -o IdentityAgent=${agent} -o ConnectTimeout=15`,
    );
  },
);

it('keeps the key a repository chose and refuses a program it cannot keep quiet', () => {
  expect(quietSshCommand('ssh -i ~/.ssh/work', undefined)).toMatch(
    /^ssh -i ~\/\.ssh\/work -o BatchMode=yes /,
  );
  expect(quietSshCommand('plink -batch', undefined)).toBe('false');
});
