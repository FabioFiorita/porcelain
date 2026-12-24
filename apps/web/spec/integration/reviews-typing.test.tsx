import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { conversationFixture, expect, test } from './fixtures.tsx';
import { openStep } from '../kit/walkthrough-tour.ts';

async function startMidSentence(
  field: ReturnType<typeof browserPage.getByRole>,
) {
  await field.fill('Start end');
  await userEvent.keyboard('{End}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
}

for (const above of ['added', 'changed', 'removed'] as const)
  test(`a comment being typed keeps its cursor and every key while a file above it is ${above}`, async ({
    repo,
    render,
    fetchGate,
    reviewLayout,
  }) => {
    await browserPage.viewport(1280, 896);
    await repo.write('beta.md', 'Beta line\n');
    await repo.write('zebra.md', 'Zebra line\n');
    const added = fetchGate.holdNextTextRead('alpha.md');
    const changed = fetchGate.holdNextTextRead('beta.md');
    const { page } = await render.route('/');
    const code = page.getByRole('region', {
      name: 'Every changed file: uncommitted',
      exact: true,
    });
    await expect
      .element(code.getByText('Beta line', { exact: true }))
      .toBeVisible();
    await reviewLayout.commentOnLine(
      code.getByText('Zebra line', { exact: true }),
    );
    const composer = page.getByRole('textbox', {
      name: 'New comment',
      exact: true,
    });
    await startMidSentence(composer);
    added.arm();
    changed.arm();
    if (above === 'added') {
      await repo.write('alpha.md', 'Alpha line\n');
      await added.requested;
    }
    if (above === 'changed') {
      await repo.write('beta.md', 'Beta rewritten\n');
      await changed.requested;
    }
    if (above === 'removed') await repo.remove('beta.md');
    await userEvent.keyboard(' one');
    added.release();
    changed.release();
    if (above === 'added')
      await expect
        .element(code.getByText('Alpha line', { exact: true }))
        .toBeVisible();
    if (above === 'changed')
      await expect
        .element(code.getByText('Beta rewritten', { exact: true }))
        .toBeVisible();
    if (above === 'removed')
      await expect
        .element(code.getByText('Beta line', { exact: true }))
        .not.toBeInTheDocument();
    await userEvent.keyboard(' two');
    await expect.element(composer).toHaveFocus();
    await expect.element(composer).toHaveValue('Start one two end');
  });

test('a question being typed in a step keeps its cursor and every key while the agent adds a file', async ({
  repo,
  render,
  fetchGate,
}) => {
  await conversationFixture('pr');
  await browserPage.viewport(1280, 896);
  const added = fetchGate.holdNextTextRead('alpha.md');
  const { page } = await render.route('/');
  await openStep(page, 'Retry boundary');
  const composer = page
    .getByRole('textbox', {
      name: 'Comment on this step, or ask the agent',
      exact: true,
    })
    .first();
  await startMidSentence(composer);
  added.arm();
  await repo.write('alpha.md', 'Alpha line\n');
  await userEvent.keyboard(' one');
  added.release();
  await expect
    .element(
      page.getByText('Written before the latest changes.', { exact: true }),
    )
    .toBeVisible();
  await userEvent.keyboard(' two');
  await expect.element(composer).toHaveFocus();
  await expect.element(composer).toHaveValue('Start one two end');
});

test('a file being edited keeps its cursor and every key while the agent changes and removes others', async ({
  repo,
  render,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  await repo.write('beta.txt', 'Beta line\n');
  await repo.write('gamma.txt', 'Gamma line\n');
  await repo.write('notes.txt', 'Start end');
  const project = await server.project();
  const { page } = await render.route(
    `/${project.id}/${project.worktrees[0]?.id}?entry=file:notes.txt`,
  );
  const removed = page.getByRole('button', { name: /^gamma\.txt/ });
  await expect.element(removed).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: 'notes.txt', exact: true }).click();
  await userEvent.keyboard('{End}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
  await repo.write('alpha.txt', 'Alpha line\n');
  await userEvent.keyboard(' one');
  await repo.write('beta.txt', 'Beta rewritten\n');
  await repo.remove('gamma.txt');
  await expect.element(removed).not.toBeInTheDocument();
  await userEvent.keyboard(' two');
  await expect
    .poll(async () => (await server.text('notes.txt')).text)
    .toBe('Start one two end');
});
