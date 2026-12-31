import { setup } from './fixtures.mjs';

const { page, state, check, step, tab, finish } = await setup({ s1: { content: Array.from({ length: 80 }, (_, i) => `Paragraph ${i} of the long scene.`).join('\n\n') }, reply: () => Array.from({ length: 80 }, (_, i) => `Suggested line ${i}.`).join('\n\n') });


const top = (loc) => loc.evaluate((e) => Math.round(e.getBoundingClientRect().top));
const scrollTo = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); };
const stable = async (name, loc, before) => { const after = await top(loc); check(name, Math.abs(after - before) < 40, `${before} -> ${after}`); };
await step('scroll', async () => {
  state.delay = 100;
  await tab('Write').click();
  const para = page.getByText('Paragraph 50 of the long scene.').filter({ visible: true }).first();
  await scrollTo(para);
  const prose = page.locator('.prose:visible', { hasText: 'Paragraph 50' }).first();
  const pb0 = await para.boundingBox(); const clickY = pb0.y + pb0.height / 2;
  await para.click();
  const box = page.locator('textarea:visible').filter({ hasText: 'Paragraph 50' }).first();
  await page.waitForTimeout(1200);
  const { caretY, at } = await box.evaluate((e) => {
    const at = e.selectionStart, v = e.value, h = e.style.height, saved = [];
    for (let p = e.parentElement; p; p = p.parentElement) saved.push([p, p.scrollTop]);
    e.value = v.slice(0, at); e.style.height = '0px'; const c = e.scrollHeight; e.value = v; e.style.height = h; e.setSelectionRange(at, at);
    saved.forEach(([p, t]) => { p.scrollTop = t; });
    return { caretY: e.getBoundingClientRect().top + c - 20, at: v.slice(Math.max(0, at - 40), at) };
  });
  check('clicked line stays under pointer', Math.abs(caretY - clickY) < 60, `${clickY} -> ${caretY}`);
  const inView = async (loc) => { const b = await loc.boundingBox(); return b && b.y >= 0 && b.y + b.height <= 1000; };
  check('wand on screen after mid-scene click', await inView(page.locator('button[aria-label="Get AI Suggestion for Scene Text"]:visible').first()));
  const caret = await box.evaluate((e) => e.value.slice(Math.max(0, e.selectionStart - 40), e.selectionStart + 40));
  check('caret at clicked paragraph', caret.includes('Paragraph 50'), JSON.stringify(caret));
  let t = await top(box);
  await page.keyboard.type('x');
  await page.waitForTimeout(100);
  await stable('typing keeps position', box, t);
  await page.waitForTimeout(1500);
  await stable('autosave keeps position', box, t);
  await page.locator('button[aria-label="Get AI Suggestion for Scene Text"]:visible').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Get Suggestion' }).click();
  const shown = dlg.getByRole('button', { name: /Suggested line 0/ });
  await shown.waitFor();
  await page.waitForTimeout(300);
  const pb = await dlg.boundingBox();
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  await page.mouse.click(pb.x + 80, pb.y + pb.height / 2);
  const edit = dlg.locator('textarea:visible').first();
  await page.waitForTimeout(500);
  const caret2 = await edit.evaluate((e) => ({ at: e.selectionStart, len: e.value.length }));
  check('suggestion caret at click', caret2.at > 0 && caret2.at < caret2.len - 20, JSON.stringify(caret2));
  t = await top(edit);
  await page.keyboard.type('y');
  await page.waitForTimeout(400);
  await stable('suggestion typing keeps position', edit, t);
});
await step('outline-jump', async () => {
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await page.locator('button[title*="Outline" i]:visible').first().click();
  await page.getByText('Scene s4', { exact: true }).filter({ visible: true }).last().click();
  await page.waitForTimeout(1200);
  const b = await page.locator('textarea:visible').last().boundingBox();
  check('outline jump reaches scene', b && b.y > 0 && b.y < 1000, JSON.stringify(b));
});

await finish();
