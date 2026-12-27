import { expect, test } from './fixtures.ts';
import { archiveFixture } from '../kit/archive-fixture.ts';

const HTML = `<!doctype html><h1>Coverage report</h1><p id="state">Nothing ran</p>
<script>document.getElementById('state').textContent = 'A script ran';</script>
<img src="https://audit-exfil.invalid/pixel.png" onerror="document.getElementById('state').textContent = 'A handler ran'">
<link rel="stylesheet" href="https://audit-exfil.invalid/style.css">
<iframe src="https://audit-exfil.invalid/frame"></iframe>
<meta http-equiv="refresh" content="0;url=https://audit-exfil.invalid/away">`;

test('an HTML artifact shows without running its scripts or reaching the network', async ({
  pairedPage: page,
  server,
  app,
  previewRequests,
}) => {
  const main = (await server.project()).worktrees.find((row) => row.main)?.path;
  if (!main) throw new Error('Missing main checkout');
  await archiveFixture(main, {
    open: true,
    artifact: { name: 'coverage', html: HTML },
  });
  await page.setViewportSize({ width: 1200, height: 900 });
  await app.reload();
  await page.getByRole('button', { name: /(^|, )archive-fixture,/ }).click();
  await page.getByRole('button', { name: /^Open PR #423/ }).click();
  const artifacts = page
    .getByRole('article', { name: 'Pull request #423', exact: true })
    .getByRole('region', { name: 'Artifacts', exact: true });
  await expect(
    artifacts.getByText('Made for an older commit, bbbbbbb', { exact: true }),
  ).toBeVisible();
  await artifacts.getByRole('button', { name: /^coverage/ }).click();
  const report = artifacts
    .getByLabel('Preview of coverage', { exact: true })
    .contentFrame()
    .getByLabel('Preview content', { exact: true })
    .contentFrame();
  await expect(
    report.getByRole('heading', { name: 'Coverage report', exact: true }),
  ).toBeVisible();
  await expect(report.getByText('Nothing ran', { exact: true })).toBeVisible();
  await expect.poll(() => previewRequests.requests).toEqual([]);
});
