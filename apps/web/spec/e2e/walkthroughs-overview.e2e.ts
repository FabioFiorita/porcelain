import { expect, test } from './fixtures.ts';

const PAGE = `<h2>Notes have one home</h2>
<p id="state">Nothing ran</p>
<script>document.getElementById('state').textContent = 'A script ran';</script>
<a class="button" href="porcelain:merge-review/notes">Check this claim</a>`;

test("the agent's page opens the Walkthrough without running its scripts, leads to its claim, and passing every claim leaves no file", async ({
  agent,
  app,
  pairedPage: page,
  repo,
  server,
}) => {
  await repo.branch('feature');
  await repo.switch('feature');
  await repo.write('notes.md', 'first line\n');
  await repo.write('glossary.md', 'A term\n');
  await repo.commit('Add notes and a glossary');
  await agent.addOverview({
    html: PAGE,
    claims: [
      {
        id: 'notes',
        title: 'Notes are written once',
        parts: [{ title: 'The notes', files: ['notes.md'] }],
      },
    ],
  });
  await app.reload();

  const added = page
    .getByLabel('From your agent', { exact: true })
    .contentFrame()
    .getByLabel('Preview content', { exact: true })
    .contentFrame();
  await expect(
    added.getByRole('heading', { name: 'Notes have one home', exact: true }),
  ).toBeVisible();
  await expect(added.getByText('Nothing ran', { exact: true })).toBeVisible();
  await added
    .getByRole('link', { name: 'Check this claim', exact: true })
    .click();

  await expect(
    page.getByRole('heading', { name: 'Notes are written once', exact: true }),
  ).toBeVisible();
  const passes = page.getByRole('button', { name: /^Looks right/ });
  await passes.click();
  await page.getByRole('button', { name: 'Next claim', exact: true }).click();
  await passes.click();
  await page.getByRole('button', { name: 'Go to merge', exact: true }).click();

  await expect(
    page.getByRole('article', { name: 'Overview', exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () =>
      (await server.reviewedFiles('refs/heads/feature')).marks
        .map(({ path }) => path)
        .sort(),
    )
    .toEqual(['README.md', 'glossary.md', 'notes.md']);
});
