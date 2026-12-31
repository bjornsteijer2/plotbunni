import assert from 'node:assert/strict';
import { buildDocxParts } from './docx.js';

const xml = buildDocxParts([{ text: 'A <B> & C\u0001', style: 'Heading1' }, { text: 'one\n\ntwo' }])['word/document.xml'];
assert.ok(xml.includes('<w:pStyle w:val="Heading1"/>'));
assert.ok(xml.includes('A &lt;B&gt; &amp; C<'));
assert.equal(xml.match(/<w:p>/g).length, 3);
