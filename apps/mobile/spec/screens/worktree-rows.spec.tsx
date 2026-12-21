import { useAtomRef } from '@effect/atom-react';
import { useState } from 'react';
import { describe, expect, it } from 'vite-plus/test';
import { page } from 'vite-plus/test/browser';
import type { NavigatorEntry } from '@porcelain/client/projects/rules';
import { NavigatorProjectHeader } from '../../src/features/projects/views/navigator-project-header';
import { NavigatorWorktreeRow } from '../../src/features/projects/views/navigator-worktree-row';
import { ProjectActions } from '../../src/features/projects/views/project-actions';
import { remoteConnectionState } from '../../src/shared/application/store';
import { usePhoneScreen } from '../kit/screen';

const clean: NavigatorEntry = {
  key: 'beelink/porcelain/sync',
  kind: 'worktree',
  environmentId: 'beelink',
  environmentName: 'beelink',
  projectId: 'porcelain',
  projectName: 'Porcelain',
  worktreeId: 'sync',
  path: '/code/porcelain-sync',
  name: 'feat/offline-sync',
  branch: 'feat/offline-sync',
  main: false,
  detached: false,
  available: true,
  pullRequest: { state: 'none' },
  changes: { state: 'available', count: 0 },
};

const busy: NavigatorEntry = {
  ...clean,
  displayTitle: 'Keep edits while offline',
  changes: { state: 'available', count: 3 },
  pullRequest: {
    state: 'available',
    number: 1248,
    merged: false,
    checks: { state: 'available', result: 'failed' },
  },
};

describe('Worktree rows', () => {
  const { show } = usePhoneScreen();
  function Row({
    entry,
    project = false,
    saved = false,
    menu = false,
  }: {
    entry: NavigatorEntry;
    project?: boolean;
    saved?: boolean;
    menu?: boolean;
  }) {
    const [opened, setOpened] = useState('nothing');
    return (
      <>
        <NavigatorWorktreeRow
          entry={entry}
          saved={saved}
          project={project ? { actions: null } : undefined}
          selected={false}
          highlighted={false}
          disabled={false}
          actions={
            menu
              ? [{ id: 'copy', label: 'Copy path', onPress: () => undefined }]
              : []
          }
          onOpen={() => setOpened('the worktree')}
          onOpenPullRequest={() => setOpened('the pull request')}
        />
        <output>{`Opened ${opened}`}</output>
      </>
    );
  }

  it('keeps a clean worktree to its branch line', async () => {
    await show(<Row entry={clean} />, { computer: 'demo' });
    await expect
      .element(page.getByRole('button', { name: /^feat\/offline-sync/ }))
      .not.toHaveTextContent('uncommitted');
    await expect
      .element(page.getByText('feat/', { exact: true }))
      .toBeVisible();
  });

  it('adds its title, failing checks and uncommitted files below, and opens the pull request alone', async () => {
    await show(<Row entry={busy} />, { computer: 'demo' });
    await expect
      .element(page.getByText('Keep edits while offline'))
      .toBeVisible();
    await expect.element(page.getByText('3 uncommitted')).toBeVisible();
    await page
      .getByRole('button', { name: /^Open pull request #1248, Porcelain/ })
      .click();
    await expect
      .element(page.getByText('Opened the pull request'))
      .toBeVisible();
  });

  it('keeps an unavailable checkout announced with its pull request while a tap opens nothing', async () => {
    await show(<Row entry={{ ...busy, available: false }} menu />, {
      computer: 'demo',
    });
    await page.getByText('feat/', { exact: true }).click();
    await expect.element(page.getByText('Opened nothing')).toBeVisible();
    await expect
      .element(
        page.getByLabelText(
          /^Keep edits while offline, feat\/offline-sync, Porcelain/,
        ),
      )
      .toHaveAccessibleName(/, Unavailable, Checks failed$/);
    await page
      .getByRole('menu', { name: 'Accessibility actions' })
      .getByRole('menuitem', { name: /^Open pull request #1248, Porcelain/ })
      .click();
    await expect
      .element(page.getByText('Opened the pull request'))
      .toBeVisible();
  });

  it('keeps a saved row announced as saved while a tap opens nothing', async () => {
    await show(
      <Row
        entry={{
          ...busy,
          path: undefined,
          available: false,
          pullRequest: { state: 'none' },
          changes: { state: 'loading' },
        }}
        saved
      />,
      { computer: 'demo' },
    );
    await page.getByText('feat/', { exact: true }).click();
    await expect.element(page.getByText('Opened nothing')).toBeVisible();
    await expect
      .element(
        page.getByLabelText(
          /^Keep edits while offline, feat\/offline-sync, Porcelain, beelink, Saved, .*Unavailable$/,
        ),
      )
      .toBeVisible();
    await expect
      .element(page.getByRole('button', { name: /Saved/ }))
      .not.toBeInTheDocument();
  });

  it('opens an unavailable checkout’s pull request from its badge', async () => {
    await show(<Row entry={{ ...busy, available: false }} menu />, {
      computer: 'demo',
    });
    await page
      .getByRole('button', { name: /^Open pull request #1248, Porcelain/ })
      .click();
    await expect
      .element(page.getByText('Opened the pull request'))
      .toBeVisible();
  });

  it('shows a single checkout by its project with its changes and pull request', async () => {
    await show(<Row entry={busy} project />, { computer: 'demo' });
    await expect
      .element(page.getByText('Porcelain', { exact: true }))
      .toBeVisible();
    await expect.element(page.getByText('3 uncommitted')).toBeVisible();
    await expect.element(page.getByText('#1248 failing')).toBeVisible();
    await expect
      .element(page.getByText('feat/', { exact: true }))
      .not.toBeInTheDocument();
  });

  it('summarizes a collapsed project in its heading', async () => {
    await show(
      <NavigatorProjectHeader
        name="Porcelain"
        identity="Porcelain · beelink"
        expanded={false}
        summary={{ changes: 4, failing: true }}
        actions={null}
        onToggle={() => undefined}
      />,
      { computer: 'demo' },
    );
    await expect
      .element(
        page.getByRole('button', {
          name: 'Expand Porcelain · beelink, 4 uncommitted files, Checks failed',
        }),
      )
      .toBeVisible();
    await expect.element(page.getByText('4 uncommitted')).toBeVisible();
  });

  it('moves a project from its menu', async () => {
    function Actions() {
      const connection = useAtomRef(remoteConnectionState)[0]?.connection;
      const [moved, setMoved] = useState('nowhere');
      return connection ? (
        <>
          <ProjectActions
            connection={connection}
            project={{
              id: 'porcelain',
              name: 'Porcelain',
              available: true,
              worktrees: [],
            }}
            environmentName="Demo computer"
            order={{
              top: undefined,
              up: () => setMoved('up'),
              down: undefined,
            }}
            onCopy={() => undefined}
          />
          <output>{`Moved ${moved}`}</output>
        </>
      ) : null;
    }
    await show(<Actions />, { computer: 'demo' });
    await expect
      .element(page.getByRole('menuitem', { name: 'Move to top' }))
      .toBeVisible();
    await page.getByRole('menuitem', { name: 'Move up' }).click();
    await expect.element(page.getByText('Moved up')).toBeVisible();
  });
});
