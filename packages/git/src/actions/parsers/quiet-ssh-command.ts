import { basename } from 'node:path';

const AGENTS_THAT_NEVER_ASK =
  /\/com\.apple\.launchd\.[^/]+\/Listeners$|\/ssh-[^/]+\/agent\.[^/]+$|\/\.ssh\/agent\/[^/]+$|\/(?:openssh_agent|ssh-agent(?:\.socket)?)$/u;

const REFUSES = 'false';

export function quietSshCommand(
  configured: string | undefined,
  agentSocket: string | undefined,
): string {
  const command = configured?.trim() || 'ssh';
  if (basename(command.split(/\s/u, 1)[0] ?? '') !== 'ssh') return REFUSES;
  const agent = AGENTS_THAT_NEVER_ASK.test(agentSocket ?? '')
    ? 'SSH_AUTH_SOCK'
    : 'none';
  return `${command} -o BatchMode=yes -o IdentityAgent=${agent} -o ConnectTimeout=15`;
}
