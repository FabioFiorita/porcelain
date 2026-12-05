import { extname } from 'node:path';
import type { Attempt, Case } from './case.ts';
import { images, isText } from './evidence.ts';

type Read = (file: string) => string;

function attempts(label: string, list: readonly Attempt[], read: Read): string {
  return list
    .map((attempt, index) => {
      const shown = attempt.evidence
        .map((item) =>
          isText(item.file)
            ? fence(read(item.file).trim())
            : images.has(extname(item.file))
              ? `![${label} attempt ${index + 1}](./${item.file})`
              : `[${label} attempt ${index + 1} recording](./${item.file})`,
        )
        .join('\n\n');
      const where = `\`${attempt.commit.slice(0, 12)}\`${attempt.changed ? ' with the fix' : ''}`;
      return `**${label} ${index + 1}** on ${where}: ${attempt.observed}\n\n${shown}\n`;
    })
    .join('\n');
}

function fence(text: string): string {
  return `\`\`\`\n${text.replaceAll('```', "'''")}\n\`\`\``;
}

export function pullRequestBody(record: Case, read: Read): string {
  const { triage, proof } = record;
  const tested =
    proof === undefined
      ? 'No proof recorded.'
      : proof.untestable !== undefined
        ? `No automated test: ${proof.untestable}`
        : [
            `\`${proof.command}\` fails without the fix, printing \`${proof.failsWith}\`, and passes with it.`,
            `Tests: ${proof.tests.map((test) => `\`${test}\``).join(', ')}. Fix: ${proof.fixFiles.map((file) => `\`${file}\``).join(', ')}.`,
            `<details>\n<summary>Without the fix (exit ${proof.red?.exit})</summary>\n\n${fence(proof.red?.output ?? '')}\n\n</details>`,
            `<details>\n<summary>With the fix (exit ${proof.green?.exit})</summary>\n\n${fence(proof.green?.output ?? '')}\n\n</details>`,
          ].join('\n\n');
  return `## What and why

Fixes #${record.issue}: ${record.title}.

Expected: ${triage?.expected ?? ''}
Broken: ${triage?.broken ?? ''}

<!-- What changed and why, in the user's terms. -->

Surfaces: ${triage?.surface ?? ''} (map \`${triage?.map ?? ''}\`). <!-- Entry points, clients, contract, the way back, connections. -->

## Verified

Reproduced twice on \`${record.base.slice(0, 12)}\`, then driven twice on the fix.

${tested}

## Evidence

<details>
<summary>Before and after</summary>

${attempts('Before', record.before, read)}
${attempts('After', record.after, read)}
</details>

## Risks

Door: two-way

<!-- What could break, or "None". -->
`;
}

export function attachments(record: Case): string[] {
  return [...record.before, ...record.after].flatMap((attempt) =>
    attempt.evidence.map((item) => item.file).filter((file) => !isText(file)),
  );
}
