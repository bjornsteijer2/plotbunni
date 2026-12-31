import { setup } from './fixtures.mjs';

const { page, context, state, check, step, vis, button, tab, BASE, novel, finish } = await setup({ s1: { synopsis: '' } });


const settings = () => page.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const v = localStorage.getItem(localStorage.key(i)); if (v?.includes('taskSettings')) return { key: localStorage.key(i), v: JSON.parse(v) }; } });
const last = () => state.bodies.at(-1).messages;
await step('migration', async () => {
  await page.waitForTimeout(500);
  const { key, v } = await settings();
  const [scene, concept] = ['sceneTextWriting', 'conceptDescriptionWriting'];
  v.taskSettings[scene].prompt = 'Based on the provided scene synopsis and context, write the full text for this scene. Do not write the chapter or scene title.';
  v.taskSettings[concept].prompt = 'MY OWN PROMPT';
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(v)]);
  await page.reload();
  await tab('Write').waitFor();
  await page.waitForTimeout(500);
  const t = (await settings()).v.taskSettings;
  check('untouched old default upgraded', t[scene].prompt.startsWith('Write the full prose'), t[scene].prompt);
  check('custom prompt kept', t[concept].prompt === 'MY OWN PROMPT', t[concept].prompt);
});
await step('chat', async () => {
  state.delay = 100;
  await page.locator('button[title*="Chat" i]:visible, button[aria-label*="Chat" i]:visible').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('textarea:visible').last().fill('hello');
  await dlg.locator('textarea:visible').last().press('Enter');
  await dlg.getByText(`Generated ${state.calls + 0}`).waitFor().catch(() => {});
  await page.waitForTimeout(800);
  check('chat prompt sent', last()[0].role === 'system' && last()[0].content.includes('Engage in a helpful conversation'), JSON.stringify(last()[0]).slice(0, 200));
  await page.keyboard.press('Escape');
});
await step('synopsis-target', async () => {
  await tab('Plan').click();
  await page.getByText('Scene s2', { exact: true }).filter({ visible: true }).first().click();
  const dlg = page.getByRole('dialog').first();
  await dlg.locator('button[aria-label*="AI" i], button[title*="AI" i]').first().click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  const body = last()[1].content;
  check('existing scene marked', body.includes('CURRENT SCENE: "Scene s2" in chapter "Chapter One"'), body);
});
await step('synopsis-new-scene', async () => {
  await page.reload();
  await tab('Plan').click();
  await page.locator('button:visible', { hasText: /^\s*(Add )?Scene\s*$/ }).or(page.locator('button[title*="Add Scene" i]:visible, button[aria-label*="Add Scene" i]:visible')).first().click();
  const dlg = page.getByRole('dialog').first();
  await dlg.locator('button[aria-label*="AI" i], button[title*="AI" i]').first().click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  const body = last()[1].content;
  check('new scene marked', /CURRENT SCENE: a new scene at the end of chapter "Chapter (One|Two)"/.test(body), body.slice(-300));
});
await step('scene-without-synopsis', async () => {
  await page.reload();
  await tab('Write').click();
  await page.locator('h2, h3, h4, p, div.prose').filter({ visible: true }).first().waitFor();
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().click();
  await page.evaluate(() => 0);
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  const body = last()[1].content;
  check('empty synopsis noted', body.includes('Synopsis: (none; this scene follows on from the preceding ones)'), body.slice(-300));
});
await step('new-novel', async () => {
  await page.goto(BASE);
  await page.getByText('New Novel', { exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('#newNovelName').fill('Harbour Lights');
  await dlg.getByRole('button', { name: /Additional Novel Details/ }).click();
  await dlg.locator('#newGenre').fill('gothic');
  await dlg.locator('button[aria-label="Get AI Suggestion for Synopsis"]').click();
  await page.getByRole('button', { name: 'Get Suggestion' }).click();
  await page.waitForTimeout(800);
  const body = last()[1].content;
  check('new novel details sent', body.includes('Title: Harbour Lights') && body.includes('Genre: gothic'), body);
});

await finish();
