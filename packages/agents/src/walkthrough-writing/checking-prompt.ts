import { FROM_PORCELAIN } from '@porcelain/walkthroughs/rules';
import type { ReviewClaim } from '@porcelain/walkthroughs/models';
import { QUOTED_TEXT } from './writing-prompts.ts';

const FILES_NAMED = 12;

function claimText({ id, title, says, facts, parts, compare }: ReviewClaim) {
  return JSON.stringify({
    id,
    title,
    says,
    measuredByGit: facts,
    parts: parts.map(({ files, lines, ...part }) => ({
      ...part,
      files: files.slice(0, FILES_NAMED),
      moreFiles: Math.max(files.length - FILES_NAMED, 0),
      lines: lines.map(({ path, side, start, end }) => ({
        path,
        side,
        start,
        end,
      })),
    })),
    compare: compare.map(({ title: subject, before, now, note }) => ({
      title: subject,
      before: before.map(({ path, start }) => `${path}:${start}`),
      now: now.map(({ path, start }) => `${path}:${start}`),
      note,
    })),
  });
}

export function checkingPrompt(input: {
  readonly mergeBaseOid: string;
  readonly headOid: string;
  readonly claims: readonly ReviewClaim[];
}) {
  const range = `${input.mergeBaseOid}..${input.headOid}`;
  return `${FROM_PORCELAIN}

Another agent changed this repository and made the claims below about its own work. A developer decides from them whether the change goes in, and will not read every file. You did not write the change, so look for what the claims get wrong or leave out.

The change is the commit range ${range}. Read it with git diff --no-ext-diff --no-textconv ${range} -- <path>, start with git diff --stat ${range}, and use git show ${input.mergeBaseOid}:<path> for the code as it was. Never write files or Git metadata. ${QUOTED_TEXT}

For each claim, open the code it depends on, on both sides, and answer:
- claim: its id, copied exactly.
- verdict: "holds" when the code shows what the title and "says" mean, "partly" when a statement in it is false, or it hides something that would change the decision to merge, "unproven" when the code contradicts its main point or has no trace of it.
- note: for "holds", one short sentence that names what you opened, or the one thing still worth knowing. For the others, the worst thing that is wrong or hidden, where it is, and what it means for the people who use this, in one or two short sentences. Put names from the code in backticks.

A doubt on every claim helps nobody, so keep "partly" and "unproven" for what the developer must act on. A detail, a rounding, or a test run you cannot see does not lower a verdict: name it in the note if it matters. measuredByGit was counted by Porcelain, not by the other agent, so you can rely on it. Write plainly, for a tired reader, and return one answer for every claim.

<claims>
${input.claims.map(claimText).join('\n')}
</claims>
`;
}
