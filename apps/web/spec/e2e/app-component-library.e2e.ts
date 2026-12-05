import { overflowingContent } from '../kit/containment.ts';
import { expect, test } from './fixtures.ts';

const scenarios = [
  'Typical',
  'Long names',
  'Many rows',
  'Slow server',
  'Empty',
  'Failed',
  'Offline',
];

const sections = [
  'Item list',
  'Badge',
  'Notices',
  'Field',
  'Message',
  'Buttons',
  'Truncated path',
];

test('shared primitives keep messy data inside their frame at full and narrow width', async ({
  page,
}) => {
  await page.goto('/component-library');
  const toolbar = page.getByRole('toolbar', { name: 'Scenario', exact: true });
  for (const narrow of [false, true]) {
    if (narrow)
      await toolbar
        .getByRole('button', { name: 'Narrow: 320px', exact: true })
        .click();
    for (const scenario of scenarios) {
      const option = toolbar.getByRole('button', {
        name: scenario,
        exact: true,
      });
      await option.click();
      await expect(option).toHaveAttribute('aria-pressed', 'true');
      for (const section of sections)
        await expect
          .poll(() =>
            page
              .getByRole('region', { name: section, exact: true })
              .evaluate(overflowingContent),
          )
          .toEqual([]);
    }
  }
});
