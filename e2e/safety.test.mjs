import { setup } from './fixtures.mjs';

const { page, state, check, step, data, until, vis, button, tab, finish } = await setup();


const openWand = async () => {
  await tab('Write').click();
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  return page.getByRole('dialog');
};
const confirmBox = () => page.getByRole('alertdialog');
await step('stream-error', async () => {
  state.delay = 100; state.streamError = true;
  const dlg = await openWand();
  await dlg.getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg.getByRole('alert').getByText(/model overloaded/).waitFor();
  check('error cannot be accepted', await dlg.getByRole('button', { name: 'Accept Suggestion' }).isDisabled());
  state.streamError = false;
});
await step('accept-confirm', async () => {
  const dlg = page.getByRole('dialog');
  await button('Retry').click();
  await dlg.getByText(/Generated \d/).waitFor();
  check('error cleared on retry', await dlg.getByRole('alert').count() === 0);
  await dlg.getByRole('button', { name: 'Accept Suggestion' }).click();
  await confirmBox().getByRole('button', { name: 'Cancel' }).click();
  check('cancel keeps scene', (await data()).scenes.s1.content === 'ORIGINAL' && await dlg.count() === 1);
  await dlg.getByRole('button', { name: 'Accept Suggestion' }).click();
  await confirmBox().getByRole('button', { name: 'Replace' }).click();
  check('confirm replaces', await until((x) => x.scenes.s1.content.startsWith('Generated')), (await data()).scenes.s1.content);
});
await step('continue-no-confirm', async () => {
  await page.reload();
  await tab('Write').waitFor();
  await tab('Write').click();
  await page.getByText(/^Generated \d+$/).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Continue from previous').click();
  await dlg.getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg.getByText(/Generated \d+Generated \d+/).waitFor();
  await dlg.getByRole('button', { name: 'Accept Suggestion' }).click();
  await page.waitForTimeout(500);
  check('appending does not ask', await confirmBox().count() === 0 && /Generated \d+Generated \d+/.test((await data()).scenes.s1.content), (await data()).scenes.s1.content);
});
await step('save-failure', async () => {
  await page.reload();
  await tab('Write').waitFor();
  await page.evaluate(() => { window.failSave = true; });
  await tab('Write').click();
  await page.getByText(/^Generated/).filter({ visible: true }).first().click();
  await page.keyboard.type(' EDITED');
  const warning = page.getByRole('alert').filter({ hasText: 'not saved' });
  await warning.waitFor();
  check('not written while failing', !(await data()).scenes.s1.content.includes('EDITED'));
  await page.evaluate(() => { window.failSave = false; });
  await warning.getByRole('button', { name: 'Try again' }).click();
  await warning.waitFor({ state: 'detached' });
  check('retry saves', await until((x) => x.scenes.s1.content.includes('EDITED')));
});
await step('load-failure', async () => {
  const before = JSON.stringify((await data()).scenes);
  await page.evaluate(() => sessionStorage.setItem('failLoad', '1'));
  await page.reload();
  const warning = page.getByRole('alert').filter({ hasText: 'could not be loaded' });
  await warning.waitFor();
  await page.waitForTimeout(1500);
  await page.evaluate(() => sessionStorage.removeItem('failLoad'));
  check('failed load does not overwrite', JSON.stringify((await data()).scenes) === before);
  await warning.getByRole('button', { name: 'Try again' }).click();
  await tab('Write').waitFor();
  check('retry loads', await warning.count() === 0);
});
await step('chat-crlf', async () => {
  await page.reload();
  await tab('Write').waitFor();
  await page.locator('button[title*="Chat" i]:visible, button[aria-label*="Chat" i]:visible').first().click();
  const dlg = page.getByRole('dialog');
  state.streamError = true;
  await dlg.locator('textarea:visible').last().fill('hello');
  await dlg.locator('textarea:visible').last().press('Enter');
  await dlg.getByText(/model overloaded/).waitFor();
  state.streamError = false;
  await dlg.locator('textarea:visible').last().fill('again');
  await dlg.locator('textarea:visible').last().press('Enter');
  await dlg.getByText(`Generated ${state.calls + 0}`, { exact: true }).waitFor();
  check('chat shows reply and errors', true);
});

await finish();
