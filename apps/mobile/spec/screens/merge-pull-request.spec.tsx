import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import MergePullRequestRoute from '../../src/app/merge-pull-request';
import {
  demoHead,
  demoProjectId,
  demoWalkthrough,
  demoWorktreeId,
} from '../../src/shared/adapters/demo-data';
import {
  changeOnComputer,
  postsTo,
  refuseNextPost,
} from '../native/demo-transport';
import { demoComputer, usePhoneScreen } from '../kit/screen';

const repository = { owner: 'porcelain-demo', repo: 'hello-garden' };
const opened = {
  environment: demoComputer,
  projectId: demoProjectId,
  number: '7',
  ...repository,
  headSha: demoHead,
};
const merges = () => postsTo('/pull-requests/7/merge');

describe('Merging a pull request on a phone', () => {
  const { show } = usePhoneScreen();
  const showSheet = (params: Partial<typeof opened> = {}) =>
    show(<MergePullRequestRoute />, {
      computer: 'kept',
      route: { params: { ...opened, ...params } },
    });
  async function openReadyToMerge(params: Partial<typeof opened> = {}) {
    await show(null, { computer: 'demo' });
    await changeOnComputer(
      'POST',
      `/api/projects/${demoProjectId}/pull-requests/7/rerun`,
    );
    await changeOnComputer(
      'PUT',
      `/api/worktrees/${demoWorktreeId}/walkthrough/${demoWalkthrough.id}/steps/1/decision`,
      { decided: true },
    );
    await showSheet(params);
  }
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });

  it('merges once with the chosen method', async () => {
    await openReadyToMerge();
    await button('Method: Create a merge commit').click();
    await button('Create a merge commit').click();
    await expect.element(page.getByText('Merged #7 into main.')).toBeVisible();
    expect(merges()).toEqual([
      { method: 'merge', confirmed: { repository, headSha: demoHead } },
    ]);
  });

  it('keeps the sheet open after GitHub refuses, and merges on the next try', async () => {
    refuseNextPost('/merge', () =>
      Response.json(
        {
          statusCode: 409,
          error: 'Conflict',
          message: 'Base branch was modified.',
        },
        { status: 409 },
      ),
    );
    await openReadyToMerge();
    await button('Squash and merge').click();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('Base branch was modified.');
    await button('Squash and merge').click();
    await expect.element(page.getByText('Merged #7 into main.')).toBeVisible();
    expect(merges()).toHaveLength(2);
  });

  it('will not merge commits that arrived after it opened, or another repository', async () => {
    await openReadyToMerge({ headSha: 'a'.repeat(40) });
    await expect.element(page.getByText(/^New commits arrived/)).toBeVisible();
    await expect.element(button('Squash and merge')).toBeDisabled();
    await showSheet({ repo: 'another-garden' });
    await expect
      .element(
        page.getByText('The repository changed. Reopen the pull request.'),
      )
      .toBeVisible();
    expect(merges()).toEqual([]);
  });
});
