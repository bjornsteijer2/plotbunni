// Regression tests for data-loss problems found in review.
import fs from 'node:fs';
import { setup } from './fixtures.mjs';

const long = (word) => `${word} `.repeat(200).trim();
const { BASE, page, state, check, step, data, until, vis, button, tab, finish } = await setup({
  s1: { content: long('alpha') }, s2: { content: long('beta') }, s3: { content: 'old old old' },
});
const novelUrl = page.url();
const id = novelUrl.split('/').pop();
const dlg = () => page.getByRole('dialog');
const idb = (body, arg) => page.evaluate(([code, a]) => new Promise((resolve) => {
  const open = indexedDB.open('PlothareDB');
  open.onsuccess = () => {
    const tx = open.result.transaction('ProjectDataStore', 'readwrite');
    const request = new Function('store', 'arg', code)(tx.objectStore('ProjectDataStore'), a);
    tx.oncomplete = () => resolve(request.result);
  };
}), [body, arg]);
const stored = (key) => idb('return store.get(arg);', `${key}_${id}`);
// The routes are hashes, so going to another one does not reload the page.
const load = async (url) => { await page.goto(url); await page.reload(); };
const home = async () => { await load(novelUrl); await tab('Write').waitFor(); };
const viaList = async () => {
  await load(BASE);
  await page.locator('h2[title]').first().click({ force: true });
  await tab('Write').waitFor();
};
// The overview sits in the sidebar: only the other sidebar tab takes it off screen.
const leaveOverview = () => tab('Concept Cache').click();

await step('overview-leave', async () => {
  await tab('Overview').click();
  await vis('#authorName').waitFor();
  await page.waitForTimeout(300);
  const before = JSON.stringify(await data());
  await leaveOverview();
  await page.waitForTimeout(500);
  check('opening the overview changes nothing', JSON.stringify(await data()) === before);
  await tab('Overview').click();
  await vis('#authorName').fill('Quick Author');
  await vis('#novelName').fill('Quick Name');
  await leaveOverview();
  check('an overview edit survives leaving the tab', await until((d) => d.authorName === 'Quick Author' && d.synopsis === 'S', 4000), (await data()).authorName);
  check('a renamed novel survives leaving the tab', (await idb('return store.get("novelsMetadata");'))[0].name === 'Quick Name');
});
await step('overview-back', async () => {
  await viaList();
  await tab('Overview').click();
  await vis('#synopsis').fill('Typed just before Back');
  await page.goBack();
  check('an overview edit survives browser Back', await until((d) => d.synopsis === 'Typed just before Back', 4000), (await data()).synopsis);
});
await step('overview-home', async () => {
  await viaList();
  await tab('Overview').click();
  await vis('#synopsis').fill('Typed just before Home');
  await page.locator('header a[href="#/"]:visible').first().click();
  await page.locator('h2[title]').first().waitFor();
  check('an overview edit survives going Home', await until((d) => d.synopsis === 'Typed just before Home', 4000), (await data()).synopsis);
});
await step('delete-keeps-today', async () => {
  await home();
  await tab('Write').click();
  const today = (n) => page.getByText(new RegExp(`^Written today: ${n}( |$)`)).filter({ visible: true }).first().waitFor({ timeout: 5000 });
  await page.getByText('old old old', { exact: true }).filter({ visible: true }).first().click();
  await page.locator('textarea:visible').filter({ hasText: 'old old old' }).first().fill('old old old new new');
  await today(2);
  await tab('Plan').click();
  await page.getByText('Scene s2', { exact: true }).filter({ visible: true }).first().click();
  await dlg().getByTitle('Delete Scene').click();
  await page.getByRole('button', { name: /^(delete|confirm|yes)/i }).filter({ visible: true }).last().click();
  await until((d) => !d.scenes.s2);
  await tab('Write').click();
  await today(2);
  check('deleting an older scene keeps the words written today', true);
});
await step('summaries-merge', async () => {
  await idb('return store.put({ s9: { summary: "keep me", hash: "x" } }, "summaries_" + arg);', id);
  await page.evaluate(() => sessionStorage.setItem('failLoad', 'summaries_'));
  await home();
  await page.evaluate(() => sessionStorage.removeItem('failLoad'));
  state.delay = 100;
  await tab('Write').click();
  await vis('button[title="Summarise scenes"]').click();
  await dlg().getByRole('button', { name: /^Summarise \(/ }).click();
  await dlg().getByText('All long scenes have an up-to-date summary.').waitFor();
  const saved = await stored('summaries');
  check('stored summaries survive a failed load', saved.s9?.summary === 'keep me' && Boolean(saved.s1), JSON.stringify(saved));
});
await step('summaries-restart', async () => {
  await idb('return store.delete("summaries_" + arg);', id);
  await home();
  await tab('Write').click();
  await vis('button[title="Summarise scenes"]').click();
  // Keeps a write transaction open, so the first run waits in its save.
  await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('PlothareDB');
    open.onsuccess = () => {
      const store = open.result.transaction('ProjectDataStore', 'readwrite').objectStore('ProjectDataStore');
      window.hold = true;
      const spin = () => { if (window.hold) store.get('x').onsuccess = spin; };
      spin();
      resolve();
    };
  }));
  const calls = state.calls;
  await dlg().getByRole('button', { name: /^Summarise \(/ }).click();
  while (state.calls === calls) await page.waitForTimeout(50);
  await page.waitForTimeout(500);
  await dlg().getByRole('button', { name: 'Stop' }).click();
  state.delay = 4000;
  await dlg().getByRole('button', { name: /^Summarise \(/ }).click();
  await page.evaluate(() => { window.hold = false; });
  await page.waitForTimeout(1000);
  check('a stopped run does not end the newer run', await dlg().getByRole('button', { name: 'Stop' }).count() === 1);
  state.delay = 100;
});

const openChat = async () => { await tab('Plan').click(); await vis('button[title="Open AI Chat"]').click(); };
const send = async (text) => {
  await dlg().getByPlaceholder('Ask a question or type your message...').fill(text);
  await dlg().getByRole('button', { name: 'Send' }).click();
  await dlg().getByRole('button', { name: 'Stop' }).waitFor();
};
const chat = async () => ((await stored('chat')) || []).map((m) => m.content);

await step('chat-reload', async () => {
  await home();
  await openChat();
  state.delay = 6000;
  await send('asked before reload');
  await page.waitForTimeout(500);
  await page.reload();
  await tab('Write').waitFor();
  check('a question survives a reload mid-reply', (await chat()).includes('asked before reload'), JSON.stringify(await chat()));
});
await step('chat-back', async () => {
  await viaList();
  await openChat();
  await send('asked before Back');
  await page.goBack();
  await page.waitForTimeout(500);
  check('a question survives Back mid-reply', (await chat()).includes('asked before Back'), JSON.stringify(await chat()));
  state.delay = 100;
});

await step('backup-old-chat', async () => {
  await idb('return store.delete("chat_" + arg);', id);
  await load(BASE);
  await page.locator('button[title="Back up all novels"]').waitFor();
  await page.evaluate((key) => localStorage.setItem(`plotbunni_chat_messages_${key}`, JSON.stringify([{ id: 1, role: 'user', content: 'never reopened' }])), id);
  const backUp = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button[title="Back up all novels"]').click()]);
    return JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  };
  check('backup includes chat written by the old version', (await backUp()).novels[0].extras.chat?.[0].content === 'never reopened');
  await idb('return store.delete("chat_" + arg);', id);
  await page.evaluate((key) => localStorage.setItem(`plotbunni_chat_messages_${key}`, '{broken'), id);
  const file = await backUp();
  check('a damaged old chat does not stop the backup', file.novels.length === 1 && !file.novels[0].extras.chat
    && await page.evaluate((key) => localStorage.getItem(`plotbunni_chat_messages_${key}`) === '{broken', id));
});

await step('open-retry', async () => {
  await page.evaluate(() => sessionStorage.setItem('failOpen', '1'));
  await load(novelUrl);
  const warning = page.getByRole('alert').filter({ hasText: 'could not be loaded' });
  await warning.waitFor();
  await page.evaluate(() => sessionStorage.removeItem('failOpen'));
  await warning.getByRole('button', { name: 'Try again' }).click();
  await warning.waitFor({ state: 'detached', timeout: 5000 });
  await tab('Write').waitFor();
  check('retry works after the database failed to open', true);
});

await step('delete-act-keeps-today', async () => {
  await home();
  await tab('Write').click();
  const line = page.getByText(/^Written today: \d+/).filter({ visible: true }).first();
  const scene = page.locator('textarea:visible');
  await page.getByText(/^alpha /).filter({ visible: true }).first().click();
  await scene.first().fill(`${long('alpha')} extra words here`);
  await page.getByText(/^Written today: [1-9]/).filter({ visible: true }).first().waitFor();
  const before = await line.textContent();
  await tab('Plan').click();
  await vis('button[title="Toggle Delete Controls"]').click();
  await page.locator('button:not([title]):has(svg[class*="trash"]):visible').first().click();
  await page.getByRole('button', { name: /^(delete|confirm|yes)/i }).filter({ visible: true }).last().click();
  await until((d) => Object.keys(d.scenes).length === 0);
  await tab('Write').click();
  await page.waitForTimeout(500);
  check('deleting an act keeps the words written today', await line.textContent() === before, `${before} -> ${await line.textContent()}`);
});

await finish();
