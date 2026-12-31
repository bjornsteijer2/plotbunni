import { setup } from './fixtures.mjs';

const { page, state, check, step, tab, vis, finish } = await setup();

const dlg = () => page.getByRole('dialog').first();
const open = async () => { await tab('Plan').click(); await vis('button[title="Open AI Chat"]').click(); };
const stored = () => page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open('PlothareDB');
  request.onsuccess = () => {
    const store = request.result.transaction('ProjectDataStore').objectStore('ProjectDataStore');
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      const key = keys.result.find((k) => k.startsWith('chat_'));
      if (!key) return resolve(null);
      const get = store.get(key);
      get.onsuccess = () => resolve(get.result.map((m) => m.content));
    };
  };
}));
const send = async (text) => {
  await dlg().getByPlaceholder('Ask a question or type your message...').fill(text);
  await dlg().getByRole('button', { name: 'Send' }).click();
};
const reload = async () => { await page.reload(); await tab('Plan').waitFor(); await open(); };

await step('old-history', async () => {
  await page.evaluate(() => {
    const id = location.href.split('/').pop();
    localStorage.setItem(`plotbunni_chat_messages_${id}`, JSON.stringify([{ id: 1, role: 'user', content: 'from before' }]));
  });
  await open();
  await dlg().getByText('from before').waitFor();
  check('history saved by the old version is kept', (await stored())?.[0] === 'from before'
    && await page.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('plotbunni_chat_messages_'))));
});
await step('reload', async () => {
  state.delay = 100;
  await send('question one');
  await dlg().getByText('Generated 1').waitFor();
  await reload();
  await dlg().getByText('Generated 1').waitFor();
  check('history is there after a reload', await dlg().getByText('question one').count() === 1);
});
await step('errors', async () => {
  state.streamError = true;
  await send('question two');
  await dlg().getByText(/model overloaded/).waitFor();
  await page.waitForTimeout(300);
  check('errors and placeholders are not saved', JSON.stringify(await stored()) === JSON.stringify(['from before', 'question one', 'Generated 1', 'question two']), JSON.stringify(await stored()));
  state.streamError = false;
});
await step('close-mid-reply', async () => {
  state.delay = 3000;
  await send('question three');
  await dlg().getByRole('button', { name: 'Stop' }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  check('the question survives closing mid-reply', (await stored()).includes('question three'), JSON.stringify(await stored()));
  state.delay = 100;
});
await step('reset', async () => {
  await reload();
  await dlg().getByTitle('Reset Chat History').click();
  await page.getByRole('button', { name: 'Yes, Reset Chat' }).click();
  await page.waitForTimeout(300);
  await reload();
  await page.waitForTimeout(500);
  check('reset clears the history for good', (await stored()).length === 0 && await dlg().getByText('question one').count() === 0, JSON.stringify(await stored()));
});

await finish();
