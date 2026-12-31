import fs from 'node:fs';
import { setup, BASE } from './fixtures.mjs';

const { page, check, step, finish } = await setup();

const idb = (mode, fn, arg) => page.evaluate(([m, body, a]) => new Promise((resolve) => {
  const open = indexedDB.open('PlothareDB');
  open.onsuccess = () => {
    const tx = open.result.transaction('ProjectDataStore', m);
    const request = new Function('store', 'arg', body)(tx.objectStore('ProjectDataStore'), a);
    tx.oncomplete = () => resolve(request.result);
  };
}), [mode, fn, arg]);
const keys = () => idb('readonly', 'return store.getAllKeys();');
const names = async () => (await idb('readonly', 'return store.get("novelsMetadata");')).map((m) => m.name);
const backUp = async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button[title="Back up all novels"]').click()]);
  return fs.readFileSync(await download.path(), 'utf8');
};
const restore = (text) => page.locator('input[data-testid="restore-input"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
const deleteFirst = async () => {
  await page.locator('button[title="Delete Novel"]').first().click();
  await page.getByRole('alertdialog').getByRole('button', { name: /delete/i }).click();
  await page.locator('h2[title="E2E Novel"]').waitFor({ state: 'detached' });
};

await page.goto(BASE);
await page.locator('h2[title="E2E Novel"]').waitFor();
const id = (await idb('readonly', 'return store.get("novelsMetadata");'))[0].id;
await idb('readwrite', 'store.put([{ sceneId: "s1", text: "old" }], "versions_" + arg); store.put([{ content: "hi" }], "chat_" + arg); return store.put({ s1: { summary: "x" } }, "summaries_" + arg);', id);

let file;
await step('backup', async () => {
  file = await backUp();
  const parsed = JSON.parse(file);
  check('backup holds novel and extras', parsed.novels.length === 1 && parsed.novels[0].extras.chat[0].content === 'hi' && !file.includes('apiToken'));
});
await step('delete', async () => {
  await deleteFirst();
  check('delete removes every key of the novel', !(await keys()).some((k) => k.includes(id)), (await keys()).join());
});
await step('failed-restore', async () => {
  await page.evaluate(() => { window.failSave = 'chat_'; });
  await restore(file);
  await page.getByText('Restore failed', { exact: true }).first().waitFor();
  await page.evaluate(() => { window.failSave = false; });
  check('an aborted write is reported and leaves nothing behind', (await names()).length === 0 && !(await keys()).some((k) => k.startsWith('chat_')), (await keys()).join());
});
await step('half-written-novel', async () => {
  await page.reload();
  await page.getByRole('button', { name: 'Restore from a backup' }).or(page.locator('button[title="Restore from a backup"]')).first().waitFor();
  await page.evaluate(() => { window.failSave = 'novel_data_'; });
  await restore(file);
  await page.getByText('Restore failed', { exact: true }).first().waitFor();
  await page.evaluate(() => { window.failSave = false; });
  check('a novel whose text cannot be written is not listed', (await names()).length === 0, (await names()).join());
});
await step('restore', async () => {
  await restore(file);
  await page.locator('h2[title="E2E Novel"]').waitFor();
  const newId = (await idb('readonly', 'return store.get("novelsMetadata");'))[0].id;
  const novel = await idb('readonly', 'return store.get("novel_data_" + arg);', newId);
  const chat = await idb('readonly', 'return store.get("chat_" + arg);', newId);
  check('restore brings back text and extras', novel.scenes.s1.content === 'ORIGINAL' && chat?.[0].content === 'hi');
  await restore(file);
  await page.locator('h2[title="E2E Novel (restored)"]').waitFor();
  check('restoring again adds a copy', (await names()).length === 2);
  await restore('{"some":"file"}');
  await page.getByText('Restore failed', { exact: true }).first().waitFor();
  check('a foreign file changes nothing', (await names()).length === 2);
});
await step('reminder', async () => {
  await page.evaluate(() => localStorage.setItem('plotbunni_last_backup', String(Date.now() - 8 * 86400000)));
  await page.reload();
  const reminder = page.getByText(/not backed up/i);
  await reminder.waitFor();
  await backUp();
  await reminder.waitFor({ state: 'detached' });
  check('reminder shows when due and goes after a backup', true);
});
await step('persist', async () => {
  await page.locator('button[title="Open Settings"]').click();
  check('settings show the storage state', await page.getByText(/Browser storage is (protected|not protected)/).count() > 0);
});

await finish();
