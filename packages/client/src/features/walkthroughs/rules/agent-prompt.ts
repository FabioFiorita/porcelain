const FILES_TOO_MANY_TO_READ = 50;

export const agentPrompt = (
  files: number,
  command: string,
) => `Add your work on this branch to its Walkthrough in Porcelain, where I review it.

Run this in this worktree and follow what it says:

${command} walkthrough guide
${
  command === 'porcelain'
    ? ''
    : `
Wherever it says "porcelain", use the same command: ${command}
`
}
Focus on the technical parts: how it works now, the decisions you made and why, what could break, and how to see it working. Use real screenshots and numbers you measured.${
  files < FILES_TOO_MANY_TO_READ
    ? ''
    : `

This branch changes ${files} files, too many to read one by one. Also write the claims, so each file belongs to one claim I can check against the code.`
}
`;
