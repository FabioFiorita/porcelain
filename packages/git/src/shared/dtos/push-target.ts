export type GitPushTarget = { remoteName: string; destinationRef: string };

export type GitPushPlan = GitPushTarget & { acceptedByGit: boolean };
