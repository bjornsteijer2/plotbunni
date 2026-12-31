import { setup } from './fixtures.mjs';

const ORIGINAL = 'First paragraph.\n\nMiddle paragraph.\n\nLast paragraph.';
const { page, state, check, step, data, until, vis, tab, finish } = await setup({ s1: { content: ORIGINAL }, reply: () => 'Rewritten middle.' });

const dlg = () => page.getByRole('dialog');
const scene = async () => (await data()).scenes.s1.content;
const rewrite = async () => {
  await dlg().getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg().getByText('Rewritten middle.').waitFor();
  await dlg().getByRole('button', { name: /^Accept/ }).click();
};
const select = () => page.locator('textarea:visible').filter({ hasText: 'Middle paragraph.' }).first()
  .evaluate((box) => { const at = box.value.indexOf('Middle paragraph.'); box.focus(); box.setSelectionRange(at, at + 'Middle paragraph.'.length); });

await step('full-view', async () => {
  state.delay = 100;
  await tab('Write').click();
  await page.getByText('Middle paragraph.').filter({ visible: true }).first().click();
  await select();
  await vis('button[aria-label="Rewrite selection"]').click();
  await rewrite();
  check('only the selected paragraph changes', await until((d) => d.scenes.s1.content === 'First paragraph.\n\nRewritten middle.\n\nLast paragraph.'), await scene());
  const sent = state.bodies.at(-1).messages.at(-1).content;
  check('only the selection is sent as text to modify', sent.includes('---Middle paragraph. (MODIFY THIS)'), sent.slice(-200));
});
await step('focused-view', async () => {
  await page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true }).first().click();
  const editor = page.locator('[contenteditable="true"]:visible', { hasText: 'Last paragraph.' });
  await editor.getByText('Last paragraph.').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  await vis('button[title="Rewrite selection"]').click();
  await rewrite();
  check('rewrite works in the focused view', await until((d) => d.scenes.s1.content.replace(/\n+/g, ' ').trim() === 'First paragraph. Rewritten middle. Rewritten middle.'), await scene());
  await editor.or(page.locator('[contenteditable="true"]:visible', { hasText: 'First paragraph.' })).first().getByText('Rewritten middle.').nth(1).waitFor();
});
await step('nothing-selected', async () => {
  await page.locator('[contenteditable="true"]:visible').first().getByText('First paragraph.').click();
  await vis('button[title="Rewrite selection"]').click();
  await page.getByText('Select a passage first', { exact: true }).first().waitFor();
  check('nothing selected opens no dialog', await dlg().count() === 0);
});

await finish();
