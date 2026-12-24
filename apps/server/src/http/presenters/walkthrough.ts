import type { ReadWalkthroughResult } from '@porcelain/contracts/walkthroughs';
import type { WalkthroughConversationsResult } from '@porcelain/contracts/walkthroughs';
export function presentWalkthrough(run: ReadWalkthroughResult) {
  return {
    ...run,
    pullRequestNumber: run.pullRequestNumber,
    sessionId: run.sessionId,
  };
}
export function presentWalkthroughConversations(
  view: WalkthroughConversationsResult,
) {
  return {
    ...view,
    decisions: view.decisions.map((decision) => ({
      ...decision,
      option: decision.option,
    })),
  };
}
