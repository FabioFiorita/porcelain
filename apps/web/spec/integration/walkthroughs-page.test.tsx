import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { expect, test, type Repo } from './fixtures.tsx';
import { openStep } from '../kit/walkthrough-tour.ts';

const SCENARIO = '.git/porcelain-fake-walkthrough';

async function branchWithTwoFiles(repo: Repo) {
  await repo.branch('feature');
  await repo.switch('feature');
  await repo.write('notes.md', 'first line\nsecond line\n');
  await repo.write('glossary.md', 'A term\n');
  await repo.commit('Add notes and a glossary');
}

test('a developer writes a walkthrough, watches it run and reads each step with its code', async ({
  repo,
  codingTool,
  render,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  await repo.write(SCENARIO, 'hold');
  const app = await render.route('/');
  const page = app.page;

  await expect
    .element(page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => app.title()).toMatch(/^Walkthrough — /);
  await expect
    .element(
      page.getByRole('heading', { name: 'Changes to review', exact: true }),
    )
    .toBeVisible();
  const everyFile = page.getByRole('group', {
    name: 'Code: Every changed file',
    exact: true,
  });
  await expect
    .element(
      everyFile
        .getByRole('region', {
          name: 'Every changed file: branch',
          exact: true,
        })
        .getByText('first line', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(
      everyFile
        .getByRole('region', {
          name: 'Every changed file: branch',
          exact: true,
        })
        .getByText('A change to review.', { exact: true }),
    )
    .toBeVisible();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(page.getByText('Writing the walkthrough', { exact: true }))
    .toBeVisible();
  await expect
    .element(everyFile.getByText('first line', { exact: true }))
    .toBeVisible();

  await repo.remove(SCENARIO);
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await expect.poll(() => app.title()).toMatch(/^Teach the sample/);
  const notesStep = await openStep(page, 'notes.md');
  await notesStep
    .getByRole('button', { name: 'Show the diff of notes.md', exact: true })
    .click();
  await expect
    .element(notesStep.getByText('first line', { exact: true }))
    .toBeVisible();
  await expect
    .element(notesStep.getByText('A term', { exact: true }))
    .not.toBeInTheDocument();
  await expect
    .element(page.getByText(/outside these steps$/))
    .not.toBeInTheDocument();

  const sidebar = page.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  await expect
    .element(sidebar.getByRole('tab', { name: 'Branch', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect
    .element(sidebar.getByText('By step', { exact: true }))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('img', { name: 'Your call', exact: true }))
    .toBeVisible();

  const firstStep = sidebar.getByRole('group', { name: 'Step 1', exact: true });
  await expect
    .element(
      firstStep.getByRole('button', {
        name: 'README.md · modified',
        exact: true,
      }),
    )
    .toBeVisible();
  const tick = firstStep.getByRole('checkbox', {
    name: 'README.md reviewed',
    exact: true,
  });
  await expect.element(tick).not.toBeChecked();
  await tick.click();
  await expect.element(tick).toBeChecked();
  await expect
    .element(sidebar.getByText(/^1 of \d+ files? reviewed$/))
    .toBeVisible();

  await sidebar.getByRole('button', { name: 'Step 1', exact: true }).click();
  await expect
    .element(page.getByRole('article', { name: /README\.md/ }))
    .toBeVisible();
  await page.getByRole('button', { name: /^Next step/ }).click();
  await expect
    .element(page.getByText('Step 2 of 3', { exact: true }).first())
    .toBeVisible();

  await expect
    .poll(async () => (await server.walkthrough()).walkthrough?.state.status)
    .toBe('ready');
});

test('a walkthrough that finishes while a comment is being written waits to be opened', async ({
  repo,
  codingTool,
  render,
  server,
  reviewLayout,
}) => {
  await browserPage.viewport(1280, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  await repo.write(SCENARIO, 'hold');
  const { page } = await render.route('/');
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(page.getByText('Writing the walkthrough', { exact: true }))
    .toBeVisible();
  await reviewLayout.commentOnLine(
    page
      .getByRole('region', { name: 'Every changed file: branch', exact: true })
      .getByText('second line', { exact: true }),
  );
  const composer = page.getByRole('textbox', {
    name: 'New comment',
    exact: true,
  });
  await composer.fill('Half a thought');
  await repo.remove(SCENARIO);
  await expect
    .poll(async () => (await server.walkthrough()).walkthrough?.state.status)
    .toBe('ready');
  await expect
    .element(page.getByText('The walkthrough is ready.', { exact: true }))
    .toBeVisible();
  await expect.element(composer).toHaveValue('Half a thought');
  await expect.element(composer).toHaveFocus();
  await page
    .getByRole('button', { name: 'Open walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: 'Teach the sample to explain itself',
        exact: true,
      }),
    )
    .toBeVisible();
});

test('local edits group by step, and files the walkthrough never read stand apart', async ({
  repo,
  codingTool,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  const app = await render.route('/');
  const page = app.page;
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();

  await repo.write('notes.md', 'first line\nsecond line\nthird line\n');
  await repo.write('local-note.txt', 'not read yet\n');
  const sidebar = page.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  await sidebar.getByRole('tab', { name: 'Uncommitted', exact: true }).click();
  await expect
    .element(sidebar.getByText(/^Other changed files \(/))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('button', { name: 'All changes', exact: true }))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('button', { name: 'Step 3', exact: true }))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('button', { name: 'Step 2', exact: true }))
    .toBeVisible();
});

test('tests outside the walkthrough get their own list', async ({
  repo,
  codingTool,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  const app = await render.route('/');
  const page = app.page;
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await repo.write('local-note.txt', 'not read yet\n');
  await repo.write('local-note.spec.ts', 'not read yet either\n');
  const sidebar = page.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  await sidebar.getByRole('tab', { name: 'Uncommitted', exact: true }).click();
  await sidebar.getByText(/^Other changed files \(/).click();
  const specRow = sidebar.getByText(/local-note\.spec\.ts/).first();
  await expect.element(specRow).not.toBeInTheDocument();
  await sidebar.getByText('Supporting files (1)', { exact: true }).click();
  await expect.element(specRow).toBeVisible();
  await expect
    .element(sidebar.getByText(/local-note\.txt/).first())
    .toBeVisible();
});

test('a later commit lists its file outside the steps, and a refused Update says why', async ({
  repo,
  codingTool,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  const app = await render.route('/');
  const page = app.page;
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await expect
    .poll(() => app.title())
    .toMatch(/^Teach the sample to explain itself — /);

  await repo.write('later.md', 'later\n');
  await repo.commit('Add a later file');
  const sidebar = page.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  await expect
    .element(sidebar.getByText(/^Other changed files \(/))
    .toBeVisible();
  await sidebar.getByText(/^Other changed files \(/).click();
  await expect
    .element(
      sidebar.getByRole('button', { name: 'later.md · added', exact: true }),
    )
    .toBeVisible();
  await openStep(page, 'notes.md');
  await page
    .getByText('1 changed file outside these steps', { exact: true })
    .click();
  await expect
    .element(
      page
        .getByRole('region', {
          name: 'Outside these steps: branch',
          exact: true,
        })
        .getByText('later', { exact: true }),
    )
    .toBeVisible();

  await app.navigate(
    `${app.location().split('?')[0]}?base=refs%2Fheads%2Fmissing`,
  );
  await page
    .getByRole('button', { name: 'Update walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('alert').filter({
        hasText: /^The walkthrough didn't finish\. Choose a base branch/,
      }),
    )
    .toBeVisible();
  await expect
    .element(page.getByRole('article', { name: /notes\.md/ }))
    .toBeVisible();
});

test('a commit marks the walkthrough out of date and Update writes it again', async ({
  repo,
  codingTool,
  render,
  server,
}) => {
  await browserPage.viewport(1680, 896);
  await branchWithTwoFiles(repo);
  await codingTool.install();
  const app = await render.route('/');
  const page = app.page;
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  const firstId = (await server.walkthrough()).walkthrough?.id;

  await repo.write('notes.md', 'changed again\n');
  await repo.commit('Change the notes again');
  const updatedHead = (await server.gitStatus()).headOid;
  await expect
    .element(
      page.getByRole('button', { name: 'Update walkthrough', exact: true }),
    )
    .toBeVisible();
  await repo.write(SCENARIO, 'hold');
  await page
    .getByRole('button', { name: 'Update walkthrough', exact: true })
    .click();
  await expect
    .element(page.getByText('Writing the walkthrough', { exact: true }))
    .toBeVisible();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await expect
    .element(page.getByText('By step', { exact: true }))
    .toBeVisible();
  await repo.write(SCENARIO, 'signed-out');
  await expect
    .element(page.getByRole('button', { name: 'Try again', exact: true }))
    .toBeVisible();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await repo.remove(SCENARIO);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect
    .element(
      page.getByText(new RegExp(`^Written for ${updatedHead?.slice(0, 7)}`)),
    )
    .toBeVisible();
  await expect(server.walkthrough()).resolves.not.toMatchObject({
    walkthrough: { id: firstId },
  });
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await expect
    .element(
      page.getByRole('button', { name: 'Update walkthrough', exact: true }),
    )
    .toBeVisible();
});

test('a signed-out writer names the sign-in command and Try again runs it again', async ({
  repo,
  codingTool,
  render,
}) => {
  await branchWithTwoFiles(repo);
  await codingTool.install();
  await repo.write(SCENARIO, 'signed-out');
  const app = await render.route('/');
  const page = app.page;
  await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('alert').filter({
        hasText:
          /^Sign in to Claude again with claude auth login, then try again\.$/,
      }),
    )
    .toBeVisible();
  await expect
    .element(page.getByRole('button', { name: 'Check again', exact: true }))
    .not.toBeInTheDocument();

  await repo.remove(SCENARIO);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
});

test('uncommitted-only work opens the review with its diffs and stays fresh when its explained content is committed', async ({
  repo,
  codingTool,
  render,
  server,
}) => {
  await browserPage.viewport(1680, 896);
  await repo.branch('working-base');
  await repo.branch('working-feature');
  await repo.switch('working-feature');
  await repo.write('notes.md', 'first line\nsecond line\n');
  await codingTool.install();
  const app = await render.route('/?base=refs%2Fheads%2Fworking-base');
  const page = app.page;
  await expect
    .element(page.getByRole('tab', { name: 'Walkthrough', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect
    .element(
      page
        .getByRole('region', {
          name: 'Every changed file: uncommitted',
          exact: true,
        })
        .getByText('first line', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(
      page.getByRole('heading', { name: 'Changes to review', exact: true }),
    )
    .toBeVisible();
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
  await expect
    .element(page.getByText(/^Written for .* and uncommitted work/))
    .toBeVisible();
  const sidebar = page.getByRole('complementary', {
    name: 'Review sidebar',
    exact: true,
  });
  await expect
    .element(sidebar.getByRole('tab', { name: 'Uncommitted', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await expect
    .element(sidebar.getByText('By step', { exact: true }))
    .toBeVisible();
  await sidebar.getByRole('tab', { name: 'Branch', exact: true }).click();
  await expect
    .element(sidebar.getByText('No changes since main', { exact: true }))
    .toBeVisible();
  await expect
    .element(sidebar.getByRole('button', { name: 'Step 1', exact: true }))
    .toBeVisible();
  await expect
    .poll(() =>
      new URL(app.location(), 'http://test').searchParams.get('scope'),
    )
    .toBe('branch');
  await expect
    .element(sidebar.getByRole('tab', { name: 'Branch', exact: true }))
    .toHaveAttribute('aria-selected', 'true');
  await sidebar.getByRole('tab', { name: 'Uncommitted', exact: true }).click();
  const before = (await server.walkthrough()).walkthrough;
  await repo.commit('Commit the explained content');
  const committedHead = (await server.gitStatus()).headOid;
  await expect(server.walkthrough()).resolves.toMatchObject({
    freshness: 'current',
  });
  await expect
    .element(
      page.getByRole('button', { name: 'Update walkthrough', exact: true }),
    )
    .toBeVisible();
  await page
    .getByRole('button', { name: 'Update walkthrough', exact: true })
    .click();
  await expect
    .element(page.getByText('Already up to date.', { exact: true }))
    .toBeVisible();
  await repo.write('notes.md', 'first line\nsecond line\nnew edit\n');
  await expect
    .element(
      page
        .getByRole('region', { name: 'Walkthrough status', exact: true })
        .getByText('Written before the latest changes.', { exact: true }),
    )
    .toBeVisible();
  await expect(server.walkthrough()).resolves.toMatchObject({
    walkthrough: { id: before?.id },
  });
  await page
    .getByRole('button', { name: 'Update walkthrough', exact: true })
    .click();
  await expect
    .element(
      page.getByText(new RegExp(`^Written for ${committedHead?.slice(0, 7)}`)),
    )
    .toBeVisible();
  await expect(server.walkthrough()).resolves.not.toMatchObject({
    walkthrough: { id: before?.id },
  });
  await expect
    .element(
      page.getByRole('heading', {
        name: /^Teach the sample to explain itself$/,
      }),
    )
    .toBeVisible();
});

for (const state of ['uncommitted', 'mixed', 'committed'] as const) {
  test(`a ${state} walkthrough shows the step's code in every scope it owns`, async ({
    repo,
    codingTool,
    render,
  }) => {
    await browserPage.viewport(1280, 896);
    await repo.branch('code-base');
    await repo.branch('code-feature');
    await repo.switch('code-feature');
    if (state !== 'uncommitted') await repo.commit('Commit the README change');
    if (state === 'mixed')
      await repo.write(
        'README.md',
        '# Sample repository\n\nA change to review.\nWorking line in the same step.\n',
      );
    await codingTool.install();
    const app = await render.route('/?base=refs%2Fheads%2Fcode-base');
    const page = app.page;
    await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
    await page
      .getByRole('button', { name: 'Write walkthrough', exact: true })
      .click();
    await expect
      .element(
        page.getByRole('heading', {
          name: /^Teach the sample to explain itself$/,
        }),
      )
      .toBeVisible();
    const step = await openStep(page, 'README.md');
    await step
      .getByRole('button', { name: 'Show the diff of README.md', exact: true })
      .click();
    const branch = page.getByRole('region', {
      name: 'README.md: branch',
      exact: true,
    });
    const working = page.getByRole('region', {
      name: 'README.md: uncommitted',
      exact: true,
    });
    if (state !== 'uncommitted')
      await expect
        .element(branch.getByText('A change to review.', { exact: true }))
        .toBeVisible();
    else await expect.element(branch).not.toBeInTheDocument();
    if (state !== 'committed')
      await expect
        .element(
          working.getByText(
            state === 'mixed'
              ? 'Working line in the same step.'
              : 'A change to review.',
            { exact: true },
          ),
        )
        .toBeVisible();
    else await expect.element(working).not.toBeInTheDocument();
  });
}

for (const state of ['uncommitted', 'mixed', 'committed'] as const) {
  test(`the ${state} step review toggles its files together and leaves other steps alone`, async ({
    repo,
    codingTool,
    render,
    server,
  }) => {
    await browserPage.viewport(1280, 896);
    await repo.branch('review-base');
    await repo.branch('review-feature');
    await repo.switch('review-feature');
    await repo.write('alpha.md', 'Alpha change\n');
    await repo.write('zebra.md', 'Other step\n');
    if (state !== 'uncommitted') await repo.commit('Commit step changes');
    if (state === 'mixed') {
      await repo.write('README.md', '# Sample repository\n\nLater edit\n');
      await repo.write('alpha.md', 'Later alpha edit\n');
      await repo.write('zebra.md', 'Later change in another step\n');
    }
    await codingTool.install();
    await repo.write(SCENARIO, 'grouped');
    const app = await render.route('/?base=refs%2Fheads%2Freview-base');
    const page = app.page;
    await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
    await page
      .getByRole('button', { name: 'Write walkthrough', exact: true })
      .click();
    await page
      .getByRole('complementary', { name: 'Review sidebar', exact: true })
      .getByRole('button', { name: 'Step 1', exact: true })
      .click();
    const reviewed = page.getByRole('button', {
      name: 'Reviewed',
      exact: true,
    });
    const marks = async (branch?: string) =>
      (await server.reviewedFiles(branch)).marks
        .map((mark) => mark.path)
        .toSorted();
    for (const entry of [
      ...(state !== 'uncommitted' ? ['branch:zebra.md'] : []),
      ...(state !== 'committed' ? ['change:zebra.md'] : []),
    ]) {
      await app.navigate(
        `${app.location().split('?')[0]}?base=refs%2Fheads%2Freview-base&entry=${entry}`,
      );
      await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
      await reviewed.click();
      await expect
        .poll(() =>
          marks(
            entry.startsWith('branch:')
              ? 'refs/heads/review-feature'
              : undefined,
          ),
        )
        .toEqual(['zebra.md']);
    }
    await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
    await page
      .getByRole('button', { name: 'Actions for step 1', exact: true })
      .click();
    await page
      .getByRole('menuitem', { name: 'Mark step reviewed', exact: true })
      .click();
    if (state !== 'uncommitted')
      await expect
        .poll(() => marks('refs/heads/review-feature'))
        .toEqual(['README.md', 'alpha.md', 'zebra.md']);
    if (state !== 'committed')
      await expect
        .poll(() => marks())
        .toEqual(['README.md', 'alpha.md', 'zebra.md']);
    await expect.element(reviewed).toHaveAttribute('aria-pressed', 'true');
    await userEvent.keyboard('r');
    await expect
      .poll(() => marks('refs/heads/review-feature'))
      .toEqual(state === 'uncommitted' ? [] : ['zebra.md']);
    await expect
      .poll(() => marks())
      .toEqual(state === 'committed' ? [] : ['zebra.md']);
    await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
    const path = state === 'committed' ? 'branch:alpha.md' : 'change:alpha.md';
    await app.navigate(
      `${app.location().split('?')[0]}?base=refs%2Fheads%2Freview-base&entry=${path}`,
    );
    await reviewed.click();
    await expect
      .poll(() =>
        marks(state === 'committed' ? 'refs/heads/review-feature' : undefined),
      )
      .toEqual(['alpha.md', 'zebra.md']);
    await page.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
    await expect.element(reviewed).toHaveAttribute('aria-pressed', 'false');
    await userEvent.keyboard('r');
    if (state !== 'uncommitted')
      await expect
        .poll(() => marks('refs/heads/review-feature'))
        .toEqual(['README.md', 'alpha.md', 'zebra.md']);
    if (state !== 'committed')
      await expect
        .poll(() => marks())
        .toEqual(['README.md', 'alpha.md', 'zebra.md']);
    await expect.element(reviewed).toHaveAttribute('aria-pressed', 'true');
    await reviewed.click();
    await expect
      .poll(() => marks('refs/heads/review-feature'))
      .toEqual(state === 'uncommitted' ? [] : ['zebra.md']);
    await expect
      .poll(() => marks())
      .toEqual(state === 'committed' ? [] : ['zebra.md']);
  });
}

test('a walkthrough that cannot be read still shows every changed file', async ({
  fetchGate,
  render,
}) => {
  fetchGate.failWalkthroughReads();
  const workspace = await render.workspace();
  await expect
    .element(
      workspace.getByText('The walkthrough could not be read.', {
        exact: true,
      }),
    )
    .toBeVisible();
  await expect
    .element(
      workspace
        .getByRole('region', {
          name: 'Every changed file: uncommitted',
          exact: true,
        })
        .getByText('A change to review.', { exact: true }),
    )
    .toBeVisible();
});

test('a step citing a staged rename shows the committed file and its local edit together', async ({
  repo,
  codingTool,
  render,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.branch('rename-base');
  await repo.branch('rename-feature');
  await repo.switch('rename-feature');
  await repo.write('old-name.md', 'Committed line\n');
  await repo.commit('Add the old name');
  await repo.rename('old-name.md', 'new-name.md');
  await repo.write('new-name.md', 'Committed line\nLocal line\n');
  await codingTool.install();
  const app = await render.route('/?base=refs%2Fheads%2Frename-base');
  const page = app.page;
  await page
    .getByRole('button', { name: 'Write walkthrough', exact: true })
    .click();
  const step = await openStep(page, 'new-name.md');
  await step
    .getByRole('button', { name: 'Show the diff of new-name.md', exact: true })
    .click();
  await expect
    .element(
      step
        .getByRole('region', { name: 'new-name.md: branch', exact: true })
        .getByText('Committed line', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(
      step
        .getByRole('region', { name: 'new-name.md: uncommitted', exact: true })
        .getByText('Local line', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(page.getByText(/outside these steps$/))
    .not.toBeInTheDocument();
});

for (const side of ['old', 'new'] as const) {
  test(`the inline excerpt shows the ${side} side of a captured dirty rename and stays in its step`, async ({
    repo,
    codingTool,
    render,
    server,
  }) => {
    await browserPage.viewport(1280, 896);
    const lines = Array.from(
      { length: 15 },
      (_, index) => `Unchanged line ${index + 1}`,
    );
    const notes = () => `${lines.join('\n')}\n`;
    await repo.write('original notes.txt', notes());
    await repo.commit('Add the original notes');
    await repo.branch('excerpt-base');
    await repo.branch('excerpt-feature');
    await repo.switch('excerpt-feature');
    lines[1] = 'Rule committed on the branch';
    await repo.write('original notes.txt', notes());
    await repo.commit('Change the branch rule');
    await repo.rename('original notes.txt', 'renamed notes.txt');
    lines[9] = 'Rule from the captured local edit';
    const prefix = 'One\nTwo\nThree\nFour\nFive\nSix\n';
    await repo.write('renamed notes.txt', `${prefix}${notes()}`);
    await codingTool.install();
    await repo.write(SCENARIO, `line-excerpt-${side}`);
    const { page } = await render.route('/?base=refs%2Fheads%2Fexcerpt-base');
    await page
      .getByRole('button', { name: 'Write walkthrough', exact: true })
      .click();
    const step = await openStep(page, 'renamed notes.txt');
    const lineLabel = (line: number) =>
      step.getByText(side === 'old' ? `Old line ${line}` : `Line ${line}`, {
        exact: true,
      });
    const qualifiedLine = step.getByText(
      side === 'old'
        ? 'Unchanged line 10'
        : 'Rule from the captured local edit',
      { exact: true },
    );
    await expect.element(lineLabel(side === 'old' ? 10 : 16)).toBeVisible();
    await expect.element(qualifiedLine).toBeVisible();
    await expect
      .element(step.getByText('Rule committed on the branch', { exact: true }))
      .not.toBeInTheDocument();
    if (side === 'old') return;
    const firstRunId = (await server.walkthrough()).walkthrough?.id;

    lines[9] = 'Rule in the current worktree';
    await repo.write(
      'renamed notes.txt',
      `A new line before the snapshot\n${prefix}${notes()}`,
    );
    const stale = page.getByText('Written before the latest changes.', {
      exact: true,
    });
    await expect.element(stale).toBeVisible();
    await expect.element(qualifiedLine).toBeVisible();
    await expect
      .element(step.getByText('Rule in the current worktree', { exact: true }))
      .not.toBeInTheDocument();
    await repo.write(SCENARIO, 'hold');
    await page
      .getByRole('button', { name: 'Update walkthrough', exact: true })
      .click();
    await expect
      .element(page.getByText('Writing the walkthrough', { exact: true }))
      .toBeVisible();
    const savedId = async () => (await server.walkthrough()).walkthrough?.id;
    await expect.poll(savedId).toBe(firstRunId);
    await repo.write(SCENARIO, 'line-excerpt-updated');
    await expect.element(stale).not.toBeInTheDocument();
    await expect.poll(savedId).toBeTypeOf('string');
    await expect.poll(savedId).not.toBe(firstRunId);
    await expect.element(lineLabel(17)).toBeVisible();
    await expect
      .element(step.getByText('Rule in the current worktree', { exact: true }))
      .toBeVisible();
  });
}

test('Review draws the changed files in view, the rest as the developer scrolls, and keeps unsent comment text', async ({
  repo,
  render,
  reviewLayout,
}) => {
  await browserPage.viewport(1280, 896);
  try {
    await repo.branch('long-base');
    await repo.branch('long-feature');
    await repo.switch('long-feature');
    for (let file = 1; file <= 20; file += 1) {
      const name = String(file).padStart(2, '0');
      await repo.write(
        `long-${name}.md`,
        Array.from(
          { length: 60 },
          (_, line) => `Long ${name} line ${line + 1}`,
        ).join('\n'),
      );
    }
    await repo.commit('Add many long files');
    const page = (await render.route('/?base=refs%2Fheads%2Flong-base')).page;
    const branch = page.getByRole('region', {
      name: 'Every changed file: branch',
      exact: true,
    });
    await expect
      .element(branch.getByText('Long 01 line 1', { exact: true }))
      .toBeVisible();
    await expect
      .element(branch.getByText('Long 20 line 60', { exact: true }))
      .not.toBeInTheDocument();
    await reviewLayout.commentOnLine(
      branch.getByText('Long 01 line 3', { exact: true }),
    );
    const composer = page.getByRole('textbox', {
      name: 'New comment',
      exact: true,
    });
    await composer.fill('Keep this note while reading on');
    reviewLayout.scrollReview(branch, 'end');
    await expect
      .element(branch.getByText('Long 20 line 60', { exact: true }))
      .toBeVisible();
    await expect
      .element(branch.getByText('Long 01 line 1', { exact: true }))
      .not.toBeInTheDocument();
    reviewLayout.scrollReview(branch, 'start');
    await expect
      .element(composer)
      .toHaveValue('Keep this note while reading on');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await page
      .getByRole('button', { name: 'Edit comment', exact: true })
      .click();
    const editor = page.getByRole('textbox', {
      name: 'Edit comment',
      exact: true,
    });
    await editor.fill('Keep this edit while reading on');
    reviewLayout.scrollReview(branch, 'end');
    await expect
      .element(branch.getByText('Long 01 line 1', { exact: true }))
      .not.toBeInTheDocument();
    await branch.getByText('Long 20 line 60', { exact: true }).click();
    reviewLayout.scrollReview(branch, 'start');
    await expect.element(editor).toHaveValue('Keep this edit while reading on');
    await expect.element(editor).not.toHaveFocus();
  } finally {
    await browserPage.viewport(414, 896);
  }
});

for (const scope of ['branch', 'uncommitted'])
  test(`folding the ${scope} changes keeps an unsent comment and the keyboard on the fold button`, async ({
    repo,
    render,
    reviewLayout,
  }) => {
    await browserPage.viewport(1280, 896);
    try {
      await repo.branch('fold-base');
      await repo.branch('fold-feature');
      await repo.switch('fold-feature');
      await repo.write('folded.md', 'Folded line one\nFolded line two\n');
      if (scope === 'branch') await repo.commit('Add the folded file');
      const page = (await render.route('/?base=refs%2Fheads%2Ffold-base')).page;
      const section = page.getByRole('region', {
        name: `Every changed file: ${scope}`,
        exact: true,
      });
      const line = section.getByText('Folded line two', { exact: true });
      await reviewLayout.commentOnLine(line);
      const composer = section.getByRole('textbox', {
        name: 'New comment',
        exact: true,
      });
      await composer.fill('Keep this note while folded');
      const collapse = section.getByRole('button', {
        name: `Collapse ${scope} changes`,
        exact: true,
      });
      await collapse.click();
      const expand = section.getByRole('button', {
        name: `Expand ${scope} changes`,
        exact: true,
      });
      await expect.element(expand).toHaveFocus();
      await expect.element(line).not.toBeInTheDocument();
      await userEvent.keyboard('{Enter}');
      await expect.element(line).toBeVisible();
      await expect.element(composer).toHaveValue('Keep this note while folded');
      await expect.element(collapse).toHaveFocus();
    } finally {
      await browserPage.viewport(414, 896);
    }
  });
