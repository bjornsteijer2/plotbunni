import fs from 'node:fs';
import { setup } from './fixtures.mjs';

const { page, context, state, check, step, data, until, vis, button, tab, BASE, finish } = await setup();
let d;


await step('concept-filter', async () => {
  await tab('Concept').click();
  await button('Filter and sort').click();
  await page.getByRole('menuitemcheckbox', { name: 'location' }).click();
  await page.keyboard.press('Escape');
  check('tag filter', await page.getByText('Zed Town').filter({ visible: true }).count() > 0 && await page.getByText('Alice', { exact: true }).filter({ visible: true }).count() === 0);
  await button('Filter and sort').click();
  await page.getByRole('menuitem', { name: 'Clear filter' }).click();
  check('filter clear', await page.getByText('Alice', { exact: true }).filter({ visible: true }).count() > 0);
});

await step('plan-dnd', async () => {
  await tab('Plan').click();
  await page.locator('button[title="Toggle Reorder Controls"]:visible').click();
  await page.getByText('Scene s3', { exact: true }).filter({ visible: true }).dragTo(page.getByText('Scene s4', { exact: true }).filter({ visible: true }));
  check('drag scene to other chapter', await until((x) => x.chapters.h2.sceneOrder.join() === 's3,s4' && x.chapters.h1.sceneOrder.join() === 's1,s2'), JSON.stringify((await data()).chapters));
  await page.getByText('Chapter Two', { exact: true }).filter({ visible: true }).dragTo(page.getByText('Chapter One', { exact: true }).filter({ visible: true }));
  check('drag chapter before chapter', await until((x) => x.acts.a1.chapterOrder.join() === 'h2,h1'), JSON.stringify((await data()).acts));
});

const openWriter = async () => {
  await tab('Write').click();
  await vis('button[title="AI Novel Writer"]').click();
  await page.getByRole('dialog').waitFor();
};

await step('writer-resume', async () => {
  state.delay = 1500;
  await openWriter();
  check('skips written scenes', await page.getByRole('dialog').getByText('0 / 3 scenes').count() === 1);
  await button('Start Writing').click();
  check('first scene saved during run', await until((x) => x.scenes.s3.content === 'Generated 1'), JSON.stringify((await data()).scenes));
  await page.reload();
  await tab('Write').waitFor();
  d = await data();
  check('reload mid-run keeps finished scene', d.scenes.s3.content === 'Generated 1' && !d.scenes.s2.content, JSON.stringify(d.scenes));
  state.delay = 300;
  await openWriter();
  check('resume targets the rest', await page.getByRole('dialog').getByText('0 / 2 scenes').count() === 1);
  await button('Start Writing').click();
  check('run completes across saves', await until((x) => x.scenes.s4.content && x.scenes.s2.content), JSON.stringify((await data()).scenes));
  d = await data();
  check('existing text untouched', d.scenes.s1.content === 'ORIGINAL');
  check('concept links survive generation', d.scenes.s2.context.includes('c2'), JSON.stringify(d.scenes.s2));
  check('writer sends sampling params', state.bodies.at(-1).temperature === 0.7);
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click();
});

await step('writer-stop-empty-review', async () => {
  const before = JSON.stringify(Object.values((await data()).scenes).map((s) => s.content));
  const same = async () => JSON.stringify(Object.values((await data()).scenes).map((s) => s.content)) === before;
  await openWriter();
  await page.getByLabel(/Skip scenes/).click();
  state.delay = 1500;
  await button('Start Writing').click();
  check('overwrite asks first', await page.getByText('Overwrite existing text?').count() === 1);
  await button('Start Writing').click();
  await page.waitForTimeout(400);
  await button('Stop Writing').click();
  await page.waitForTimeout(1800);
  check('stop saves nothing partial', await same());
  state.empty = true; state.delay = 100;
  await button('Start Writing').click();
  await button('Start Writing').click();
  await page.getByText(/returned no text/).first().waitFor();
  await page.waitForTimeout(1000);
  check('empty response does not wipe scenes', await same());
  state.empty = false;
  await page.getByLabel(/Review each scene/).click();
  await button('Start Writing').click();
  await button('Start Writing').click();
  const review = page.locator('#reviewText');
  await review.waitFor();
  check('review waits before saving', await same());
  const first = await review.inputValue();
  await button('Regenerate').click();
  await page.waitForFunction((old) => document.querySelector('#reviewText') && document.querySelector('#reviewText').value !== old, first);
  await page.keyboard.press('Escape');
  check('escape keeps pending review', await review.count() === 1);
  await review.fill('EDITED BY HAND');
  await button('Accept and continue').click();
  check('accept saves edited text', await until((x) => Object.values(x.scenes).some((s) => s.content === 'EDITED BY HAND')));
  await review.waitFor();
  await button('Stop Writing').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click();
});

await step('autosave', async () => {
  await tab('Write').click();
  await page.locator('.prose:visible', { hasText: 'EDITED BY HAND' }).first().click();
  const box = vis('.group textarea.overflow-hidden');
  await box.fill('');
  const phrase = 'The quick brown fox jumps over the lazy dog. ';
  await box.pressSequentially(phrase, { delay: 25 });
  await page.waitForTimeout(1000);
  check('saved while still focused', await until((x) => Object.values(x.scenes).some((s) => s.content === phrase)));
  await box.pressSequentially('more', { delay: 30 });
  await page.waitForTimeout(820);
  await box.pressSequentially(' text typed across the save', { delay: 10 });
  const expected = `${phrase}more text typed across the save`;
  check('no keystrokes lost', await box.inputValue() === expected, await box.inputValue());
  await box.pressSequentially(' END', { delay: 5 });
  await page.reload();
  await tab('Write').waitFor();
  check('pending text survives reload', await until((x) => Object.values(x.scenes).some((s) => s.content === `${expected} END`)), JSON.stringify((await data()).scenes));
});

await step('focused-editor', async () => {
  await tab('Write').click();
  await button('Focused view').or(page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true })).first().click();
  const editor = vis('[contenteditable="true"]');
  await editor.click();
  await page.keyboard.press('Control+End');
  await editor.pressSequentially(' ALPHA', { delay: 20 });
  await page.waitForTimeout(830);
  await editor.pressSequentially(' BETA', { delay: 20 });
  check('focused view autosaves', await until((x) => Object.values(x.scenes).some((s) => /ALPHA\s+BETA/.test(s.content))), JSON.stringify((await data()).scenes));
  check('no raw translation keys', await page.getByText(/write_view_|common_yes|toast_/).count() === 0);
});

await step('export', async () => {
  await tab('Plan').click();
  await tab('Overview').click();
  const [json] = await Promise.all([page.waitForEvent('download'), button('Download Project').click()]);
  await json.saveAs('out.json');
  const out = JSON.parse(fs.readFileSync('out.json'));
  check('project download has all fields', out.genre === 'noir' && out.conceptTemplates?.[0]?.id === 'tpl1' && Object.keys(out.scenes).length === 4);
  await button('Export').click();
  await page.getByLabel('Word (.docx)').click();
  const [docx] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: 'Export', exact: true }).click()]);
  await docx.saveAs('out.docx');
  check('docx downloads', fs.statSync('out.docx').size > 1000);
});

await step('slow-machine-typing', async () => {
  await tab('Write').click();
  await button('Focused view').or(page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true })).first().click();
  const editor = vis('[contenteditable="true"]');
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  let typed = '';
  for (let i = 0; i < 24; i++) {
    const c = 'abcdefghijklmnopqrstuvwx'[i];
    await page.keyboard.type(c);
    typed += c;
    await page.waitForTimeout(785 + (i % 6) * 8);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.waitForTimeout(1500);
  check('focused editor keeps every keystroke', (await editor.innerText()).trim() === typed, await editor.innerText());
  check('focused editor text saved', await until((x) => Object.values(x.scenes).some((s) => s.content.trim() === typed)));
});

await step('leave-immediately', async () => {
  const has = (text) => until((x) => Object.values(x.scenes).some((s) => s.content.includes(text)), 3000);
  const home = async () => { await page.locator('a[href="#/"]:visible').first().click(); await page.locator('h2[title="E2E Novel"]').waitFor(); };
  const open = async () => { await page.locator('h2[title="E2E Novel"]').click({ force: true }); await tab('Write').click(); };
  const focused = () => button('Focused view').or(page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true })).first().click();
  await page.goto(BASE);
  for (const view of ['full', 'focused']) {
    for (const way of ['home', 'back']) {
      await open();
      const marker = `${view}${way}`;
      if (view === 'focused') {
        await focused();
        await vis('[contenteditable="true"]').click();
        await page.keyboard.press('Control+End');
      } else {
        await page.locator('.prose:visible', { hasText: 'ORIGINAL' }).first().click();
        await vis('.group textarea.overflow-hidden').press('Control+End');
      }
      await page.keyboard.type(marker);
      if (way === 'home') await home();
      else { await page.goBack(); await page.locator('h2[title="E2E Novel"]').waitFor(); }
      check(`${view} view: text kept after ${way}`, await has(marker), JSON.stringify(Object.values((await data()).scenes).map((s) => s.content)));
    }
  }
});

await finish();
