import fs from 'node:fs';
import { setup } from './fixtures.mjs';

const { page, state, check, step, data, until, vis, button, tab, BASE, novel, finish } = await setup();
let d;


const body = () => JSON.stringify(state.bodies.at(-1).messages);
const ask = async () => {
  await tab('Write').click();
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
};
const openStyle = async () => {
  await tab('Overview').click();
  const d = page.getByRole('button', { name: /Additional Novel Details|Details/ }).filter({ visible: true }).first();
  if (!(await page.locator('#writingStyle:visible').count())) await d.click();
  return page.locator('#writingStyle:visible').first();
};
const pick = async (name) => {
  await page.getByRole('combobox', { name: 'Insert a sample passage' }).filter({ visible: true }).first().click();
  await page.getByRole('option', { name, exact: true }).click();
};
await step('style', async () => {
  state.delay = 100;
  await ask();
  check('no style by default', !body().includes('WRITING STYLE EXAMPLE'));
  const box = await openStyle();
  await pick('Tense thriller');
  check('sample inserted', (await box.inputValue()).includes('stairwell light'));
  await pick('Warm and cosy');
  check('sample replaces sample without asking', (await box.inputValue()).includes('bakery') && await page.getByRole('alertdialog').count() === 0);
  await box.fill('My own prose.');
  await pick('Tense thriller');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  check('own text kept on cancel', await box.inputValue() === 'My own prose.');
  check('style saved', await until((x) => x.writingStyle === 'My own prose.'), (await data()).writingStyle);
  await page.reload();
  await tab('Write').waitFor();
  check('style survives reload', await (await openStyle()).inputValue() === 'My own prose.');
  await ask();
  check('scene text gets style', body().includes('WRITING STYLE EXAMPLE') && body().includes('My own prose.'), body().slice(-300));
});
await step('writer-confirm-json', async () => {
  await page.reload();
  const box = await openStyle();
  await pick('Wry first person');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }).click();
  check('confirm replaces own text', (await box.inputValue()).includes('printer'));
  await box.fill('LONG ' + 'x'.repeat(5000));
  check('long passage saved whole', await until((x) => x.writingStyle.length === 5005));
  const [dl] = await Promise.all([page.waitForEvent('download'), button('Download Project').click()]);
  const file = await dl.path();
  const exported = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('export keeps style', exported.writingStyle?.length === 5005);
  await page.goto(BASE);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'again.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...exported, novelName: 'Copy Novel' })) });
  await page.getByText('Copy Novel').first().waitFor();
  const imported = await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('PlothareDB');
    open.onsuccess = () => {
      const all = open.result.transaction('ProjectDataStore').objectStore('ProjectDataStore').getAll();
      all.onsuccess = () => resolve(all.result.filter((v) => v?.writingStyle).length);
    };
  }));
  check('import keeps style', imported === 2, imported);
  await page.locator('h2[title="E2E Novel"]').click({ force: true });
  await tab('Write').click();
  await vis('button[title="AI Novel Writer"]').click();
  await page.getByRole('dialog').waitFor();
  const n = state.calls;
  await button('Start Writing').click();
  await page.waitForTimeout(2000);
  check('novel writer gets style, capped', state.calls > n && body().includes('WRITING STYLE EXAMPLE') && body().includes('LONG xxx') && !body().includes('x'.repeat(3000)));
});
await step('chat-details', async () => {
  await page.reload();
  await tab('Write').waitFor();
  await page.locator('button[title*="Chat" i]:visible, button[aria-label*="Chat" i]:visible').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('textarea:visible').last().fill('hello');
  await dlg.locator('textarea:visible').last().press('Enter');
  await page.waitForTimeout(1500);
  check('chat gets novel details', ['Genre: noir', 'Point of View: first', 'Synopsis: S'].every((x) => body().includes(x)), body().slice(0, 400));
  check('chat gets no style sample', !body().includes('WRITING STYLE EXAMPLE'));
});
await step('synopsis-details', async () => {
  await page.reload();
  await tab('Plan').click();
  await page.getByText('Scene s2', { exact: true }).filter({ visible: true }).first().click();
  await page.getByRole('dialog').first().locator('button[aria-label*="AI" i], button[title*="AI" i]').first().click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  check('scene synopsis dialog gets novel synopsis', body().includes('Synopsis: S'), body().slice(0, 300));
});

await finish();
