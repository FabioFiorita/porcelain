import { page as browserPage, userEvent } from 'vite-plus/test/browser';
import { stepsFixture, expect, test } from './fixtures.tsx';
import { openStep } from '../kit/walkthrough-tour.ts';

const LABEL_LINE = "export const EMPTY_LABEL = 'No notes yet';";
const FILTER_LINE = 'return notes.filter((note) => note.includes(query));';

async function againstBase(app: {
  page: typeof browserPage;
  location: () => string;
  navigate: (path: string) => Promise<void>;
}) {
  await app.page
    .getByRole('group', { name: 'Step navigation', exact: true })
    .findElement();
  await app.navigate(
    `${app.location().split('?')[0]}?base=refs%2Fheads%2Fwalkthrough-steps-base`,
  );
  return app.page;
}

test('a step opens on its code with the notes in place, and records the call the owner makes', async ({
  render,
}) => {
  await stepsFixture();
  await browserPage.viewport(1280, 896);
  const { page } = await render.route('/');
  const step = page.getByRole('article', {
    name: 'Choose the empty search behavior',
    exact: true,
  });
  await expect
    .element(step.getByText(FILTER_LINE, { exact: true }))
    .toBeVisible();
  await expect
    .element(
      step.getByRole('note').getByText('Accents still count', { exact: true }),
    )
    .toBeVisible();
  await expect
    .element(step.getByText(LABEL_LINE, { exact: true }))
    .toBeVisible();

  const call = step.getByRole('region', { name: 'Product', exact: true });
  const kept = call.getByRole('listitem').filter({ hasText: 'Show all notes' });
  await expect
    .element(kept.getByText('In this change', { exact: true }))
    .toBeVisible();
  await call
    .getByRole('button', { name: 'Choose Show no notes', exact: true })
    .click();
  await expect
    .element(
      call
        .getByRole('status')
        .getByText('Decided: Show no notes', { exact: true }),
    )
    .toBeVisible();
  await expect.element(call.getByText(/needs a new commit/i)).toBeVisible();
  await call.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect
    .element(
      call.getByRole('button', { name: 'Choose Show all notes', exact: true }),
    )
    .toBeVisible();
});

test('finishing a step marks its files reviewed and opens the next one', async ({
  render,
  server,
}) => {
  await stepsFixture();
  await browserPage.viewport(1280, 896);
  const page = await againstBase(await render.route('/'));
  const branch = `refs/heads/${(await server.gitStatus()).branch?.name}`;
  const marks = async () =>
    (await server.reviewedFiles(branch)).marks
      .map((mark) => mark.path)
      .toSorted();
  const step = page.getByRole('article', {
    name: 'Choose the empty search behavior',
    exact: true,
  });
  const labels = step.getByRole('checkbox', {
    name: 'src/labels.ts reviewed',
    exact: true,
  });
  await labels.click();
  await expect.poll(marks).toEqual(['src/labels.ts']);
  await expect.element(labels).toBeChecked();
  await page
    .getByRole('button', { name: 'Mark 1 file reviewed', exact: true })
    .click();
  await expect
    .element(
      page.getByRole('article', {
        name: 'Describe the result count',
        exact: true,
      }),
    )
    .toBeVisible();
  await expect.poll(marks).toEqual(['src/labels.ts', 'src/search.ts']);
  await userEvent.keyboard('k');
  await expect.element(step).toBeVisible();
  await expect
    .element(page.getByRole('button', { name: 'Continue', exact: true }))
    .toBeVisible();
});

test('pictures open at full size and step through in order', async ({
  render,
}) => {
  await stepsFixture();
  await browserPage.viewport(1280, 896);
  const { page } = await render.route('/');
  const step = await openStep(page, 'Describe the result count');
  await step
    .getByRole('button', { name: 'Enlarge After', exact: true })
    .click();
  const enlarged = page.getByRole('dialog');
  await expect
    .element(
      enlarged.getByRole('heading', {
        name: 'After · Results with “3 notes found”',
        exact: true,
      }),
    )
    .toBeVisible();
  await enlarged
    .getByRole('button', { name: 'Previous screenshot', exact: true })
    .click();
  await expect
    .element(
      enlarged.getByRole('heading', {
        name: 'Before · Results without a count',
        exact: true,
      }),
    )
    .toBeVisible();
  await expect
    .element(
      enlarged.getByText('This screenshot could not be loaded.', {
        exact: true,
      }),
    )
    .not.toBeInTheDocument();
});

test('files without an excerpt open their diff inside the step, deleted ones included', async ({
  render,
}) => {
  await stepsFixture();
  await browserPage.viewport(1280, 896);
  const page = await againstBase(await render.route('/'));
  const step = await openStep(page, 'Retire the old helpers');
  for (const [path, line] of [
    ['src/legacy.ts', 'export const legacy = true;'],
    ['src/obsolete.ts', 'export const obsolete = true;'],
    ['src/drafts.ts', 'Dropped 1'],
    ['notes/scratch.md', 'A scratch note.'],
  ] as const) {
    await step
      .getByRole('button', { name: `Show the diff of ${path}`, exact: true })
      .click();
    await expect
      .element(step.getByText(line, { exact: true }).first())
      .toBeVisible();
    await step
      .getByRole('button', { name: `Hide the diff of ${path}`, exact: true })
      .click();
  }
});
