import { expect, it } from 'vite-plus/test';
import { agentCommand } from './agent-command.ts';

const settings = {
  projectHome: '/home/ana',
  dataDirectory: '/home/ana/.porcelain',
  serviceLogDirectory: undefined,
};

it('names a command that reaches this server from any terminal', () => {
  expect(
    agentCommand({ ...settings, serviceLogDirectory: '/logs' }, '1.8.0'),
  ).toBe('porcelain');
  expect(agentCommand(settings, '1.8.0')).toBe(
    'npx --yes @fabiofiorita/porcelain@1.8.0',
  );
  expect(
    agentCommand(
      {
        ...settings,
        dataDirectory: "/Users/ana/Library/Application Support/Ana's/server",
      },
      '1.8.0',
    ),
  ).toBe(
    `npx --yes @fabiofiorita/porcelain@1.8.0 --data-directory '/Users/ana/Library/Application Support/Ana'\\''s/server'`,
  );
});
