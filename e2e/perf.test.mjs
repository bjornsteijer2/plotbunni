import { setup } from './fixtures.mjs';

// 200,000 words. Guards against a regression: the editor itself already stalls about 1 s here.
const extra = Object.fromEntries(['s1', 's2', 's3', 's4'].map((id) => [id, { content: 'The quick brown fox jumps over the lazy dog again. '.repeat(5000).trim() }]));
const { page, check, step, data, until, tab, finish } = await setup(extra);

await step('typing', async () => {
  await tab('Write').click();
  await page.getByRole('radio', { name: 'Focused view' }).filter({ visible: true }).first().click();
  const editor = page.locator('[contenteditable="true"]:visible').first();
  await editor.click({ position: { x: 20, y: 10 }, timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.tasks = [];
    new PerformanceObserver((list) => window.tasks.push(...list.getEntries().map((e) => Math.round(e.duration)))).observe({ entryTypes: ['longtask'] });
  });
  await page.keyboard.type('zyx ', { delay: 100 });
  const saved = await until((d) => Object.values(d.scenes).some((s) => s.content.includes('zyx')), 20000);
  await page.waitForTimeout(1500);
  const tasks = await page.evaluate(() => window.tasks);
  const stall = Math.max(0, ...tasks);
  console.log(`longest stall: ${stall} ms of ${tasks.join(', ')}`);
  check('typing in a 200,000-word novel stays responsive', saved && stall < 2500, `${stall} ms`);
});

await finish();
