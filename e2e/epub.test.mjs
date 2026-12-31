import fs from 'node:fs';
import JSZip from 'jszip';
import { setup } from './fixtures.mjs';

const { page, check, step, button, vis, finish } = await setup({ s1: { content: '## Morning\n\n    *Alice* & <Bob> woke.\n\n- one' } });

await step('epub', async () => {
  await vis('button:has-text("Export")').click();
  await page.getByRole('dialog').getByLabel('EPUB').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: 'Export', exact: true }).click()]);
  const bytes = fs.readFileSync(await download.path());
  // EPUB_OUT keeps the file for EPUBCheck.
  if (process.env.EPUB_OUT) fs.writeFileSync(process.env.EPUB_OUT, bytes);
  const zip = await JSZip.loadAsync(bytes);
  const pages = await Promise.all(zip.file(/chapter\d+\.xhtml$/).map((f) => f.async('string')));
  check('download is named .epub', download.suggestedFilename() === 'e2e_novel.epub', download.suggestedFilename());
  check('book holds acts, chapters and converted scene text', pages.join('').includes('<em>Alice</em> &amp; ') && pages.join('').includes('<li>one</li>') && pages.length === 3, pages.join('\n'));
});

await finish();
