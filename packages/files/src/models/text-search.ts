export type TextSearchInput = {
  worktreeId: string;
  text: string;
};

export type TextSearchRead = {
  files: { path: string; lines: { line: number; text: string }[] }[];
  complete: boolean;
};
