import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildEpub } from './epub.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVgQAAAABJRU5ErkJggg==';
const open = async (book) => {
  const bytes = Buffer.from(await (await buildEpub(book)).arrayBuffer());
  return { bytes, zip: await JSZip.loadAsync(bytes) };
};
const text = (zip, path) => zip.file(path).async('string');

test('mimetype is the first entry and stored uncompressed', async () => {
  const { bytes } = await open({ title: 'T', chapters: [{ title: 'C', scenes: ['x'] }] });
  assert.equal(bytes.readUInt16LE(8), 0);
  assert.equal(bytes.subarray(30, 38).toString(), 'mimetype');
  assert.equal(bytes.subarray(38, 58).toString(), 'application/epub+zip');
});

test('special characters are escaped and control characters dropped', async () => {
  const { zip } = await open({ title: 'A & <B>', author: 'C & D', chapters: [{ title: 'x < y', scenes: ['1 < 2 & 3 > 2\u0007 <script>bad()</script>'] }] });
  const chapter = await text(zip, 'OEBPS/chapter1.xhtml');
  assert.match(chapter, /x &lt; y/);
  assert.match(chapter, /1 &lt; 2 &amp; 3 &gt; 2/);
  // eslint-disable-next-line no-control-regex -- the control characters are the point
  assert.doesNotMatch(chapter, /\u0007|<script/);
  const opf = await text(zip, 'OEBPS/content.opf');
  assert.match(opf, /<dc:title>A &amp; &lt;B&gt;<\/dc:title>/);
  assert.match(opf, /<dc:creator>C &amp; D<\/dc:creator>/);
});

test('headings, emphasis and lists are converted', async () => {
  const { zip } = await open({ title: 'T', chapters: [{ title: 'C', scenes: ['## Sub\n\n*it* **bold**\n\n- one\n- two\n\n---', 'next'] }] });
  const chapter = await text(zip, 'OEBPS/chapter1.xhtml');
  for (const part of ['<h2>Sub</h2>', '<em>it</em>', '<strong>bold</strong>', '<li>one</li>', '<hr/>', '<p>next</p>']) assert.ok(chapter.includes(part), part);
});

test('images and local links that the book cannot hold are dropped', async () => {
  const { zip } = await open({ title: 'T', chapters: [{ title: 'C', scenes: ['![pic](http://x/y.png) [local](notes.md) [web](https://example.com)'] }] });
  const chapter = await text(zip, 'OEBPS/chapter1.xhtml');
  assert.doesNotMatch(chapter, /<img|notes\.md/);
  assert.match(chapter, /local/);
  assert.match(chapter, /href="https:\/\/example\.com"/);
});

test('an empty chapter and a novel without chapters are still valid', async () => {
  const empty = await open({ title: 'T', chapters: [{ title: 'Empty', scenes: [] }] });
  assert.match(await text(empty.zip, 'OEBPS/chapter1.xhtml'), /<h1>Empty<\/h1>/);
  const none = await open({ title: 'T', chapters: [] });
  assert.match(await text(none.zip, 'OEBPS/nav.xhtml'), /<li>/);
});

test('the book declares the given language', async () => {
  const { zip } = await open({ title: 'T', language: 'fr', chapters: [{ title: 'C', scenes: ['x'] }] });
  assert.match(await text(zip, 'OEBPS/content.opf'), /<dc:language>fr<\/dc:language>/);
});

test('cover is optional', async () => {
  const without = await open({ title: 'T', chapters: [] });
  assert.doesNotMatch(await text(without.zip, 'OEBPS/content.opf'), /cover/);
  const withCover = await open({ title: 'T', cover: PNG, chapters: [] });
  assert.match(await text(withCover.zip, 'OEBPS/content.opf'), /href="cover\.png" media-type="image\/png" properties="cover-image"/);
  assert.ok(withCover.zip.file('OEBPS/cover.png'));
});
