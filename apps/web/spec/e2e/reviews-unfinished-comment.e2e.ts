import { expect, test } from './fixtures.ts';

test('a half-written comment comes back after leaving and reloading, moves with its line, and is still shown once the line changed', async ({
  app,
  page,
  repo,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await repo.write('notes.txt', 'one\ntwo\nthree is a line\n');
  const opened = await app.open(await app.link('this'));
  await opened.keyboard.press('Alt+2');
  await opened
    .getByRole('button', { name: 'All changes', exact: true })
    .click();
  const code = opened.getByRole('tabpanel', {
    name: 'All changes',
    exact: true,
  });
  const box = code.getByRole('textbox', { name: 'New comment', exact: true });
  await expect(
    code.getByText('three is a line', { exact: true }),
  ).toBeVisible();
  for (const line of ['one', 'two', 'three is a line']) {
    await opened.keyboard.press('n');
    await expect(
      code.getByText(new RegExp(`line \\d: ${line}$`, 'i')),
    ).toBeAttached();
  }
  await opened.keyboard.press('c');
  await expect(box).toBeFocused();
  await opened.keyboard.type('Why three?');

  await opened.getByRole('tab', { name: 'Walkthrough', exact: true }).click();
  await expect(code).not.toBeVisible();
  await opened.getByRole('tab', { name: 'All changes', exact: true }).click();
  await expect(box).toHaveValue('Why three?');
  await expect(box).not.toBeFocused();
  await box.press('Escape');
  await expect(box).not.toBeFocused();
  await expect(box).toHaveValue('Why three?');

  await app.reload();
  await expect(box).toHaveValue('Why three?');
  const list = opened.getByRole('button', {
    name: '1 unfinished comment',
    exact: true,
  });
  const comments = opened.getByRole('dialog');
  const unfinished = comments.getByRole('region', {
    name: 'Unfinished comments',
    exact: true,
  });
  const changed = code.getByText(
    'These lines changed since you started this comment.',
    { exact: true },
  );
  await box.press('End');
  await box.press('?');
  await repo.write('notes.txt', 'zero\none\ntwo\nthree is a line\n');
  await list.click();
  await expect(
    unfinished.getByText('notes.txt, line 4', { exact: true }),
  ).toBeVisible();
  await opened.keyboard.press('Escape');
  await expect(comments).not.toBeAttached();
  await expect(box).toHaveValue('Why three??');
  await expect(changed).not.toBeAttached();

  await repo.write('notes.txt', 'one\ntwo\nsomething else\n');
  await expect(changed).toBeVisible();
  await expect(box).toHaveValue('Why three??');

  await list.click();
  await expect(
    unfinished.getByText('three is a line', { exact: true }),
  ).toBeVisible();
  await unfinished
    .getByRole('button', { name: 'Comment', exact: true })
    .click();
  await expect(
    comments.getByText('Why three??', { exact: true }),
  ).toBeVisible();
  await expect(unfinished).not.toBeAttached();
});
