import { setup } from './fixtures.mjs';

const long = (word) => `${word} `.repeat(200).trim();
const { page, state, check, step, data, vis, tab, finish } = await setup({
  s1: { content: long('alpha') }, reply: (n) => `Summary number ${n}.`,
});

const dlg = () => page.getByRole('dialog');
const stored = () => page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open('PlothareDB');
  request.onsuccess = () => {
    const store = request.result.transaction('ProjectDataStore').objectStore('ProjectDataStore');
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      const key = keys.result.find((k) => k.startsWith('summaries_'));
      if (!key) return resolve(null);
      const get = store.get(key);
      get.onsuccess = () => resolve(get.result);
    };
  };
}));
const open = () => vis('button[title="Summarise scenes"]').click();

await step('stop', async () => {
  state.delay = 3000;
  await tab('Write').click();
  await open();
  await dlg().getByText(/Scenes without an up-to-date summary: 1\./).waitFor();
  check('says how many requests it will make', state.calls === 0);
  await dlg().getByRole('button', { name: 'Summarise (1)' }).click();
  await dlg().getByRole('button', { name: 'Stop' }).click();
  await page.waitForTimeout(3500);
  check('a stopped run stores nothing', (await stored()) === null);
});
await step('summarise', async () => {
  state.delay = 100;
  await dlg().getByRole('button', { name: 'Summarise (1)' }).click();
  await dlg().getByText('All long scenes have an up-to-date summary.').waitFor();
  const saved = await stored();
  check('summary is stored with a hash', saved?.s1?.summary === `Summary number ${state.calls}.` && Boolean(saved.s1.hash), JSON.stringify(saved));
  check('the request carries the prompt and the scene', state.bodies.at(-1).messages.at(-1).content.startsWith('Summarise this scene in under 100 words'));
  await page.reload();
  await tab('Write').click();
  await open();
  await dlg().getByText('All long scenes have an up-to-date summary.').waitFor();
  check('summaries are loaded again after a reload', (await data()).scenes.s1.content === long('alpha'));
});

await finish();
