// Regression tests for the problems found in the repository audit.
import { setup, BASE } from './fixtures.mjs';

const long = (word, n = 200) => `${word} `.repeat(n).trim();
const { context, page, state, check, step, data, until, vis, tab, finish } = await setup({
  s1: { content: long('alpha', 4000) }, s2: { content: long('beta', 300) },
});
const novelUrl = page.url();
const id = novelUrl.split('/').pop();
const dlg = () => page.getByRole('dialog');
const load = async (url, p = page) => { await p.goto(url); await p.reload(); };
const home = async () => { await load(novelUrl); await tab('Write').waitFor(); };
const idb = (body, arg) => page.evaluate(([code, a]) => new Promise((resolve) => {
  const open = indexedDB.open('PlothareDB');
  open.onsuccess = () => {
    const tx = open.result.transaction('ProjectDataStore', 'readwrite');
    const request = new Function('store', 'arg', code)(tx.objectStore('ProjectDataStore'), a);
    tx.oncomplete = () => resolve(request.result);
  };
}), [body, arg]);
const names = async () => (await idb('return store.get("novelsMetadata");')).map((m) => m.name);
const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('PLOTBUNNI_Settings')));
const editSettings = (body) => page.evaluate((code) => {
  const s = JSON.parse(localStorage.getItem('PLOTBUNNI_Settings'));
  new Function('s', code)(s);
  localStorage.setItem('PLOTBUNNI_Settings', JSON.stringify(s));
}, body);

await step('second-tab', async () => {
  const other = await context.newPage();
  await other.goto(novelUrl);
  const warning = other.getByRole('alert').filter({ hasText: 'another tab' });
  await warning.waitFor({ timeout: 5000 });
  check('a second tab on the same novel is blocked', await other.getByRole('tab', { name: 'Write' }).count() === 0);
  await tab('Overview').click();
  await vis('#authorName').fill('From the first tab');
  await until((d) => d.authorName === 'From the first tab');
  await page.goto(BASE);
  await warning.getByRole('button', { name: 'Try again' }).click();
  await other.getByRole('tab', { name: 'Write' }).filter({ visible: true }).first().waitFor();
  await other.getByRole('tab', { name: 'Overview' }).filter({ visible: true }).first().click();
  check('it takes over, with the latest text, once the first tab is gone', await other.locator('#authorName:visible').first().inputValue() === 'From the first tab');
  await other.close();
});

await step('header-name', async () => {
  await home();
  await tab('Overview').click();
  await vis('#novelName').fill('Renamed Novel');
  await page.locator('header h1').getByText('Renamed Novel').waitFor({ timeout: 5000 });
  check('the top bar shows the new name', true);
});

await step('wrong-profile', async () => {
  await editSettings(`
    const [first] = s.endpointProfiles;
    s.endpointProfiles = [{ ...first, contextLength: 100000 }, { ...first, id: 'small', name: 'Small', contextLength: 3000, maxOutputTokens: 500 }];
    s.taskSettings.sceneTextWriting.profileId = 'small';
  `);
  await home();
  state.delay = 100;
  await tab('Write').click();
  await page.getByText(/^beta /).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  await dlg().getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg().getByText(/Generated \d|too large|exceeds/i).first().waitFor();
  check('the context fits the model that gets it', await dlg().getByText(/Generated \d/).count() === 1);
});

await step('selected-profile', async () => {
  await editSettings("s.activeProfileId = 'small';");
  await home();
  await page.waitForTimeout(500);
  check('the selected profile is kept over a reload', (await settings()).activeProfileId === 'small', (await settings()).activeProfileId);
});

await step('long-chat', async () => {
  const history = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, role: i % 2 ? 'assistant' : 'user', content: `message ${i} ${'x'.repeat(600)}` }));
  await idb('return store.put(arg.history, "chat_" + arg.id);', { id, history });
  await editSettings("s.endpointProfiles[0].contextLength = 4000; s.endpointProfiles[0].maxOutputTokens = 500; s.taskSettings.chatting.profileId = s.endpointProfiles[0].id;");
  await home();
  await tab('Plan').click();
  await vis('button[title="Open AI Chat"]').click();
  await dlg().getByText(/^message 39 /).waitFor();
  const calls = state.calls;
  await dlg().getByPlaceholder('Ask a question or type your message...').fill('newest question');
  await dlg().getByRole('button', { name: 'Send' }).click();
  await dlg().getByText(`Generated ${calls + 1}`).waitFor();
  const sent = state.bodies.at(-1).messages;
  const size = sent.reduce((sum, m) => sum + Math.ceil(m.content.length / 4), 0);
  check('a long chat still sends the newest messages', sent.at(-1).content.endsWith('newest question') && sent[1].role === 'user' && !sent.some((m) => m.content.startsWith('message 0 ')) && size <= 3400, `${sent.length} messages, ${size} tokens`);
  check('the novel is still part of the request', sent[0].content.includes('Novel Context Start'));
  check('nothing is removed from the stored chat', (await idb('return store.get("chat_" + arg);', id)).length === 42);
  await dlg().getByRole('button', { name: 'Retry last response' }).or(dlg().getByTitle('Retry last response')).first().click();
  await dlg().getByText(`Generated ${calls + 2}`).waitFor();
  check('retry works in a long chat', state.bodies.at(-1).messages.at(-1).content.endsWith('newest question'));
});

await step('replace-outline', async () => {
  await home();
  await tab('Plan').click();
  await vis('button:has-text("Outline")').click();
  await dlg().getByLabel(/replace/i).click();
  await dlg().getByRole('button', { name: 'Import', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.waitFor({ timeout: 4000 });
  check('replacing asks first and says how many words go', /4,?300 words/.test(await confirm.textContent()), await confirm.textContent());
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(500);
  check('cancel keeps the text and the typed outline', Boolean((await data()).scenes.s1) && await dlg().getByRole('button', { name: 'Import', exact: true }).count() === 1);
  await dlg().getByRole('button', { name: 'Import', exact: true }).click();
  await confirm.getByRole('button', { name: 'Confirm' }).click();
  check('confirm replaces the plan', await until((d) => !d.scenes.s1 && Object.keys(d.scenes).length > 0));
});

await step('failed-import', async () => {
  await load(BASE);
  await page.locator('button[title="Back up all novels"]').waitFor();
  const before = await names();
  // Creating the novel writes once. The second write, with its text, fails.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    let writes = 0;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (String(args[1]).startsWith('novel_data_') && ++writes === 2) request.addEventListener('success', () => this.transaction.abort());
      return request;
    };
  });
  await page.locator('input[type=file]').first().setInputFiles({ name: 'n.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ novelName: 'Half Imported' })) });
  await page.getByText('Import Error', { exact: true }).first().waitFor();
  check('a failed import leaves no empty novel', JSON.stringify(await names()) === JSON.stringify(before), (await names()).join());
});

await step('system-theme', async () => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => localStorage.removeItem('PLOTBUNNI_Settings'));
  await load(BASE);
  await page.waitForTimeout(1000);
  check('system theme stays and follows a dark computer', (await settings()).themeMode === 'system' && await page.evaluate(() => document.documentElement.classList.contains('dark')), (await settings()).themeMode);
});

await finish();
