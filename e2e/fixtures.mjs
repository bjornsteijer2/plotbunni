// Shared setup for the browser tests: one imported novel and a mocked AI endpoint.
import { chromium } from 'playwright-core';

export const BASE = process.env.E2E_URL || 'http://localhost:5173/';

const sc = (id, content = '', more = {}) => ({ id, name: `Scene ${id}`, synopsis: `syn ${id}`, content, tags: [], context: [], autoUpdateContext: true, ...more });

const makeNovel = ({ s1, s2, s3, s4 }) => ({
  novelName: 'E2E Novel', authorName: 'A', synopsis: 'S', pointOfView: 'first', genre: 'noir', timePeriod: '1920', targetAudience: 'adults', themes: 'loss', tone: 'dry',
  concepts: [
    { id: 'c1', name: 'Alice', aliases: [], tags: ['character'], description: 'hero', last_modified_date: '2026-01-02' },
    { id: 'c2', name: 'Zed Town', aliases: [], tags: ['location'], description: 'town', last_modified_date: '2026-01-01' },
  ],
  conceptTemplates: [{ id: 'tpl1', name: 'My Template', templateData: { tags: ['mine'] } }],
  acts: { a1: { id: 'a1', name: 'Act One', chapterOrder: ['h1', 'h2'] } },
  chapters: { h1: { id: 'h1', name: 'Chapter One', sceneOrder: ['s1', 's2', 's3'] }, h2: { id: 'h2', name: 'Chapter Two', sceneOrder: ['s4'] } },
  scenes: { s1: sc('s1', 'ORIGINAL', s1), s2: sc('s2', '', { context: ['c2'], autoUpdateContext: false, ...s2 }), s3: sc('s3', '', s3), s4: sc('s4', '', s4) },
  actOrder: ['a1'],
});

// Opens the app with the novel imported and selected. `reply(n)` is the text of the nth AI answer.
export async function setup({ reply = (n) => `Generated ${n}`, ...scenes } = {}) {
  const novel = makeNovel(scenes);
  const results = [];
  const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : extra}`); };
  const state = { calls: 0, delay: 700, empty: false, streamError: false, bodies: [] };

  const browser = await chromium.launch({ channel: process.env.E2E_BROWSER || 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  await context.addInitScript(() => {
    localStorage.setItem('plotbunni_tutorial_shown', 'true');
    localStorage.setItem('plotbunni_dont_show_changelog_for_version', '1.2');
    // Switches the tests use to make storage fail.
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      const fail = sessionStorage.getItem('failLoad'); // '1' or a key prefix
      if (fail && String(key).startsWith(fail === '1' ? 'novel_data_' : fail)) throw new Error('forced load failure');
      return get.call(this, key);
    };
    const openDb = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (sessionStorage.getItem('failOpen')) throw new Error('forced open failure');
      return openDb.apply(this, args);
    };
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      // Abort after put succeeds, as a full disk does.
      if (window.failSave && String(args[1]).startsWith(window.failSave === true ? '' : window.failSave)) {
        request.addEventListener('success', () => this.transaction.abort());
      }
      return request;
    };
  });
  await context.route('**/chat/completions', async (route) => {
    state.calls += 1;
    const n = state.calls;
    state.bodies.push(route.request().postDataJSON());
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' };
    if (state.streamError) return route.fulfill({ status: 200, headers, body: 'data: {"error":{"message":"model overloaded"}}\r\n\r\n' });
    await new Promise((r) => setTimeout(r, state.delay));
    const chunk = state.empty ? '' : `data: ${JSON.stringify({ choices: [{ delta: { content: reply(n) } }] })}\n\n`;
    return route.fulfill({ status: 200, headers, body: `${chunk}data: [DONE]\n\n` }).catch(() => {});
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept().catch(() => {}));

  // The stored data of the first novel.
  const data = () => page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('PlothareDB');
    open.onsuccess = () => {
      const meta = open.result.transaction('ProjectDataStore').objectStore('ProjectDataStore').get('novelsMetadata');
      meta.onsuccess = () => {
        const req = open.result.transaction('ProjectDataStore').objectStore('ProjectDataStore').get(`novel_data_${meta.result[0].id}`);
        req.onsuccess = () => resolve(req.result);
      };
    };
  }));
  const until = async (predicate, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (predicate(await data())) return true;
      await page.waitForTimeout(100);
    }
    return false;
  };
  const vis = (selector) => page.locator(`${selector}:visible`).first();
  const button = (name) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
  const tab = (name) => page.getByRole('tab', { name }).filter({ visible: true }).first();
  const step = async (name, fn) => {
    try { await fn(); } catch (e) { check(name, false, e.message.split('\n').slice(0, 4).join(' | ')); await page.screenshot({ path: `${name}.png` }); }
  };
  const finish = async () => {
    check('no page errors', errors.length === 0, errors.join());
    await browser.close();
    process.exit(results.every(Boolean) ? 0 : 1);
  };

  await page.goto(BASE);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'novel.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(novel)) });
  await page.getByText('E2E Novel').first().waitFor();
  await page.locator('h2[title="E2E Novel"]').click({ force: true });
  await tab('Write').waitFor();
  const d = await data();
  check('import keeps all fields', ['pointOfView', 'genre', 'timePeriod', 'targetAudience', 'themes', 'tone'].every((k) => d[k] === novel[k]) && d.conceptTemplates?.[0]?.id === 'tpl1', JSON.stringify(Object.keys(d)));

  return { BASE, page, context, novel, state, check, step, data, until, vis, button, tab, finish };
}
