import { Effect } from 'effect';
import { parseConfigList } from '../../shared/parsers/conversion-filters.ts';
import { GitActionRejectedError } from '../../shared/errors/git-action-rejected-error.ts';

const TURNED_OFF = new Set(['false', 'no', 'off', '0']);
const TERMINAL = 'Run this action from a terminal instead.';

export const validateActionConfig = Effect.fn('Git.validateActionConfig')(
  function* (config: string) {
    for (const { key, value } of parseConfigList(config)) {
      const detail = unsupportedSetting(key, value);
      if (detail)
        return yield* new GitActionRejectedError({
          reason: 'UNSUPPORTED_CONFIGURATION',
          detail,
        });
    }
  },
);

function unsupportedSetting(key: string, value: string): string | undefined {
  const name = key.toLowerCase();
  if (/^remote\..*\.(vcs|uploadpack|receivepack)$/u.test(name))
    return `Git config sets \`${key}\`, which replaces the program Git runs for this remote. Remove it with \`git config --unset ${key}\`, or run this action from a terminal.`;
  if (/^remote\..*\.mirror$/u.test(name) && value !== 'false')
    return `Git config sets \`${key}\`, so a push would mirror every ref. Porcelain pushes one branch at a time. ${TERMINAL}`;
  if (name === 'core.sparsecheckout' && !TURNED_OFF.has(value.toLowerCase()))
    return `Git config sets \`core.sparseCheckout\`. Porcelain cannot check the files a sparse checkout leaves out. ${TERMINAL}`;
  if (name === 'extensions.partialclone')
    return `Git config sets \`extensions.partialClone\`. Porcelain does not fetch the objects a partial clone leaves out. ${TERMINAL}`;
  return undefined;
}
