import { page as browserPage } from 'vite-plus/test/browser';
import { expect, test } from './fixtures.tsx';

test('a large branch is sorted into piles that open, filter and fold when reviewed', async ({
  render,
  repo,
  server,
}) => {
  await browserPage.viewport(1280, 896);
  try {
    const moved = Array.from(
      { length: 12 },
      (_, line) => `export const line${line} = ${line};\n`,
    ).join('');
    await repo.write('call.ts', moved);
    await repo.write('call.spec.ts', "it('answers the call', () => {});\n");
    await repo.commit('Before the refactor');
    await repo.branch('feature');
    await repo.switch('feature');
    await repo.remove('call.ts');
    await repo.remove('call.spec.ts');
    await repo.write('room-call.ts', moved);
    for (let index = 0; index < 20; index += 1)
      await repo.write(`part${index}.ts`, `export const part = ${index};\n`);
    await repo.commit('Refactor');
    const { page } = await render.route('/');
    const panel = page.getByRole('complementary', {
      name: 'Review sidebar',
      exact: true,
    });
    await panel.getByRole('tab', { name: 'Branch', exact: true }).click();
    await panel
      .getByRole('button', { name: 'Branch overview', exact: true })
      .click();
    const overview = page.getByRole('list', {
      name: 'Branch overview',
      exact: true,
    });
    await expect
      .element(
        overview.getByRole('button', { name: /^Code to read, 20 files/u }),
      )
      .toBeVisible();

    await overview
      .getByRole('button', { name: /^Removed tests, 1 file/u })
      .click();
    await page
      .getByRole('button', { name: /^call\.spec\.ts/u, expanded: false })
      .click();
    await expect
      .element(page.getByText('answers the call', { exact: true }))
      .toBeVisible();

    const moves = panel.getByRole('region', {
      name: 'Moved files',
      exact: true,
    });
    const row = moves.getByRole('button', { name: /^room-call\.ts/u });
    await expect.element(row).toBeVisible();
    await moves

      .getByRole('button', { name: /^Mark .*reviewed$/u })
      .first()
      .click();
    await expect
      .poll(async () =>
        (await server.reviewedFiles('refs/heads/feature')).marks.map(
          (mark) => mark.path,
        ),
      )
      .toEqual(['room-call.ts']);
    await expect.element(row).not.toBeInTheDocument();

    await panel
      .getByRole('textbox', { name: 'Filter changed files', exact: true })
      .fill('part1');
    await expect
      .element(
        panel.getByRole('button', { name: 'part19.ts · added', exact: true }),
      )
      .toBeVisible();
    await expect.element(moves).not.toBeInTheDocument();
  } finally {
    await browserPage.viewport(414, 896);
  }
});
