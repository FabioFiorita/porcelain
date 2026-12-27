import type { GitHubPullRequest } from '../../src/models/pull-request.ts';
export function githubPullRequest(
  overrides: Partial<GitHubPullRequest> = {},
): GitHubPullRequest {
  return {
    number: 423,
    title: 'Reviews per branch',
    url: 'https://github.com/FabioFiorita/porcelain/pull/423',
    state: 'OPEN',
    isDraft: false,
    author: {
      login: 'FabioFiorita',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
    },
    createdAt: '2026-10-18T10:00:00Z',
    headRefName: 'feat/review-per-branch',
    updatedAt: '2026-10-19T12:00:00Z',
    commits: {
      nodes: [
        {
          commit: {
            statusCheckRollup: {
              state: 'SUCCESS',
              contexts: {
                nodes: [
                  {
                    __typename: 'CheckRun',
                    name: 'CI',
                    status: 'COMPLETED',
                    conclusion: 'SUCCESS',
                    detailsUrl: 'https://github.com/check/1',
                  },
                  {
                    __typename: 'StatusContext',
                    context: 'deploy',
                    state: 'PENDING',
                    targetUrl: null,
                  },
                ],
                pageInfo: { hasNextPage: false },
              },
            },
          },
        },
      ],
    },
    body: '# Description',
    baseRefName: 'main',
    headRefOid: 'a'.repeat(40),
    headRepository: { url: 'https://github.com/FabioFiorita/porcelain' },
    mergeable: 'MERGEABLE',
    labels: {
      nodes: [{ name: 'feature', color: '123456' }],
      pageInfo: { hasNextPage: false },
    },
    comments: {
      nodes: [
        {
          id: 'comment',
          author: null,
          createdAt: '2026-10-19T11:00:00Z',
          body: 'Issue comment',
          url: 'https://github.com/comment',
        },
      ],
      pageInfo: { hasPreviousPage: false },
    },
    reviews: {
      nodes: [
        {
          id: 'review',
          author: {
            login: 'reviewer',
            avatarUrl: 'https://avatars.githubusercontent.com/u/2',
          },
          submittedAt: '2026-10-19T12:00:00Z',
          body: 'Review',
          url: 'https://github.com/review',
          state: 'APPROVED',
          comments: {
            nodes: [
              {
                id: 'inline',
                author: {
                  login: 'reviewer',
                  avatarUrl: 'https://avatars.githubusercontent.com/u/2',
                },
                createdAt: '2026-10-19T10:00:00Z',
                body: 'Inline comment',
                url: 'https://github.com/inline',
                path: 'src/index.ts',
                diffHunk: '@@ -3,2 +3,2 @@\n context\n-old\n+new',
                line: null,
                originalLine: 4,
              },
            ],
            pageInfo: { hasNextPage: false },
          },
        },
      ],
      pageInfo: { hasPreviousPage: false },
    },
    reviewThreads: { nodes: [] },
    ...overrides,
  };
}

export function pendingGitHubPullRequest(): GitHubPullRequest {
  const raw = githubPullRequest();
  return {
    ...raw,
    reviews: {
      ...raw.reviews,
      nodes: raw.reviews.nodes.map((review) => ({
        ...review,
        submittedAt: null,
        createdAt: '2026-10-19T09:00:00Z',
        state: 'PENDING',
        body: '',
      })),
    },
  };
}
