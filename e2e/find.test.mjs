import { setup } from './fixtures.mjs';

const { page, check, step, data, until, vis, tab, finish } = await setup({ s1: { content: 'Alice sat.', synopsis: 'Alice waits' }, s4: { content: 'Alice left.' } });

const dlg = () => page.getByRole('dialog');
const open = () => vis('button[title="Find and replace"]').click();

await step('typed-just-before', async () => {
  await tab('Write').click();
  await page.getByText('Alice sat.', { exact: true }).filter({ visible: true }).first().click();
  await page.locator('textarea:visible').filter({ hasText: 'Alice sat.' }).first().fill('Alice sat. Zyx');
  await open();
  await dlg().getByLabel('Find', { exact: true }).fill('Zyx');
  await dlg().getByText('Matches: 1', { exact: true }).waitFor();
  check('text typed just before opening is found', true);
});
await step('replace', async () => {
  await dlg().getByLabel('Find', { exact: true }).fill('Alice');
  await dlg().getByText('Matches: 2', { exact: true }).waitFor();
  await dlg().getByLabel('Synopses').click();
  await dlg().getByLabel('Concept names and aliases').click();
  await dlg().getByText('Matches: 4', { exact: true }).waitFor();
  check('warns about what cannot be undone', await dlg().getByText(/cannot be undone/).count() === 1);
  await dlg().getByLabel('Replace with').fill('Bea');
  await page.evaluate(() => { window.failSave = 'versions_'; });
  await dlg().getByRole('button', { name: 'Replace selected (4)' }).click();
  await dlg().getByText(/nothing was replaced|not replaced/).waitFor();
  check('nothing changes without a snapshot', (await data()).scenes.s1.content === 'Alice sat. Zyx');
  await page.evaluate(() => { window.failSave = false; });
  await dlg().getByRole('button', { name: 'Replace selected (4)' }).click();
  check('replaces text, synopsis and concept name', await until((d) => d.scenes.s1.content === 'Bea sat. Zyx' && d.scenes.s4.content === 'Bea left.' && d.scenes.s1.synopsis === 'Bea waits' && d.concepts[0].name === 'Bea'), JSON.stringify((await data()).concepts[0]));
});
await step('undo', async () => {
  await dlg().getByRole('button', { name: 'Close' }).click();
  await vis('button[aria-label="Version history"]').click();
  await dlg().getByText('Before replace all').first().click();
  await dlg().getByRole('button', { name: 'Restore this version' }).click();
  check('history undoes the replacement', await until((d) => d.scenes.s1.content === 'Alice sat. Zyx'));
  await page.locator('button[aria-label="Version history"]:visible').nth(3).click();
  await dlg().getByText('Before replace all').first().click();
  await dlg().getByRole('button', { name: 'Restore this version' }).click();
  check('the other chapter is undone too', await until((d) => d.scenes.s4.content === 'Alice left.'));
});
await step('excluded-stays-excluded', async () => {
  await open();
  await dlg().getByLabel('Find', { exact: true }).fill('Alice');
  await dlg().getByRole('checkbox', { name: 'Alice left.' }).click();
  await dlg().getByLabel('Replace with').fill('Alicia');
  await dlg().getByRole('button', { name: 'Replace selected (1)' }).click();
  await dlg().getByText('Replaced: 1', { exact: true }).waitFor();
  check('a second press cannot replace what was unticked', await dlg().getByRole('button', { name: /^Replace selected/ }).isDisabled());
  check('the unticked text is intact', (await data()).scenes.s4.content === 'Alice left.');
});

await step('skipped-not-counted', async () => {
  await dlg().getByLabel('Concept names and aliases').click();
  await dlg().getByLabel('Find', { exact: true }).fill('Zed Town');
  await dlg().getByLabel('Replace with').fill('');
  await dlg().getByRole('button', { name: /^Replace selected/ }).click();
  await dlg().getByText('Replaced: 0', { exact: true }).waitFor({ timeout: 4000 });
  check('a name that would be emptied is not counted', (await data()).concepts[1].name === 'Zed Town');
});

await finish();
