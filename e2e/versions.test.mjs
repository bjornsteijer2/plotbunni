import { setup } from './fixtures.mjs';

const { page, state, check, step, data, until, vis, button, tab, finish } = await setup();

const dlg = () => page.getByRole('dialog');
const scene = async () => (await data()).scenes.s1.content;
const suggest = async () => {
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  await dlg().getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg().getByText(/^Generated \d+$/).waitFor();
};
const accept = async () => {
  await dlg().getByRole('button', { name: /^Accept/ }).click();
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
};

await step('failed-snapshot', async () => {
  state.delay = 100;
  await tab('Write').click();
  await suggest();
  await page.evaluate(() => { window.failSave = 'versions_'; });
  await accept();
  await page.getByText('Version not saved', { exact: true }).first().waitFor();
  await page.waitForTimeout(500);
  check('a failed snapshot leaves the scene unchanged', await scene() === 'ORIGINAL', await scene());
  check('the suggestion stays open', await dlg().getByText(/^Generated \d+$/).count() === 1);
  await page.evaluate(() => { window.failSave = false; });
});
await step('accept-restore', async () => {
  await accept();
  check('accept replaces the text', await until((d) => d.scenes.s1.content === 'Generated 1'), await scene());
  await vis('button[aria-label="Version history"]').click();
  await dlg().getByText('Before AI suggestion').first().click();
  await dlg().getByText('ORIGINAL', { exact: true }).waitFor();
  await dlg().getByRole('button', { name: 'Restore this version' }).click();
  check('restore brings the text back', await until((d) => d.scenes.s1.content === 'ORIGINAL'), await scene());
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().waitFor();
  await vis('button[aria-label="Version history"]').click();
  await dlg().getByText('Before restore').first().click();
  check('restore keeps the replaced text', await dlg().getByText('Generated 1', { exact: true }).count() === 1);
  await dlg().getByRole('button', { name: 'Close' }).first().click();
});
await step('focused-view', async () => {
  await page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true }).first().click();
  await vis('button[title="Version history"]').click();
  await dlg().getByText('Before restore').first().click();
  await dlg().getByRole('button', { name: 'Restore this version' }).click();
  check('restore works in the focused view', await until((d) => d.scenes.s1.content === 'Generated 1'), await scene());
  await page.locator('[contenteditable="true"]:visible', { hasText: 'Generated 1' }).waitFor();
  check('the focused editor shows the restored text', true);
});
await step('writer', async () => {
  await button('Full view').or(page.getByRole('radio', { name: 'Full view' }).filter({ visible: true }).first()).first().click();
  await vis('button[title="AI Novel Writer"]').click();
  await dlg().getByLabel(/Skip scenes/).click();
  await page.evaluate(() => { window.failSave = 'versions_'; });
  await dlg().getByRole('button', { name: /Start/ }).click();
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: /Start/ }).click();
  await dlg().getByText(/saved 3 of 4/).first().waitFor();
  check('writer does not overwrite without a snapshot', await scene() === 'Generated 1', await scene());
  await page.evaluate(() => { window.failSave = false; });
});

await finish();
