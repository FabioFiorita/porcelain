import { expect, it } from 'vite-plus/test';
import { resolveCommitModel } from './commit-model.ts';

const models = [
  { id: 'claude:sonnet', label: 'Sonnet' },
  { id: 'claude:haiku', label: 'Haiku' },
  { id: 'codex:gpt-6-luna', label: 'Luna' },
];

it('starts on the agent that writes the Walkthrough, and keeps an explicit choice', () => {
  expect({
    claude: resolveCommitModel(models.slice(0, 2), '', undefined),
    codex: resolveCommitModel(models.slice(2), '', 'claude'),
    claudeWriter: resolveCommitModel(models, '', 'claude'),
    codexWriter: resolveCommitModel(models, '', 'codex'),
    chosen: resolveCommitModel(models, 'claude:sonnet', 'codex'),
  }).toEqual({
    claude: 'claude:haiku',
    codex: 'codex:gpt-6-luna',
    claudeWriter: 'claude:haiku',
    codexWriter: 'codex:gpt-6-luna',
    chosen: 'claude:sonnet',
  });
});
