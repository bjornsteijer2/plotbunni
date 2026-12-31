// EPUB 3 writer. Scene text is Markdown; react-markdown turns it into well-formed XHTML.
import JSZip from 'jszip';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';

// Characters XML does not allow.
// eslint-disable-next-line no-control-regex -- the control characters are the point
const clean = (text) => String(text ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
const escape = (text) => clean(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The book holds no images or files of its own, so only web links are kept.
const components = {
  img: () => null,
  a: ({ href, children }) => (/^(https?:|mailto:)/.test(href || '') ? createElement('a', { href }, children) : createElement('span', null, children)),
};
const toXhtml = (markdown) => renderToStaticMarkup(createElement(Markdown, { components }, clean(markdown)));

const page = (title, body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><meta charset="utf-8"/><title>${escape(title)}</title></head>
<body>
${body}
</body>
</html>`;

export async function buildEpub({ title, author, cover, chapters, language = 'en' }) {
  const list = chapters.length ? chapters : [{ title, scenes: [] }];
  const image = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,(.+)$/.exec(cover || '');
  const coverName = image && `cover.${image[1] === 'svg+xml' ? 'svg' : image[1] === 'jpeg' ? 'jpg' : image[1]}`;

  const zip = new JSZip();
  const add = (path, content, options) => zip.file(path, content, { createFolders: false, ...options });
  // Must come first and uncompressed.
  add('mimetype', 'application/epub+zip', { compression: 'STORE' });
  add('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`);

  list.forEach((chapter, i) => add(`OEBPS/chapter${i + 1}.xhtml`, page(chapter.title,
    `<h1>${escape(chapter.title)}</h1>\n${chapter.scenes.map(toXhtml).join('\n<p style="text-align:center">* * *</p>\n')}`)));
  add('OEBPS/nav.xhtml', page(title, `<nav epub:type="toc"><h1>${escape(title)}</h1><ol>
${list.map((chapter, i) => `<li><a href="chapter${i + 1}.xhtml">${escape(chapter.title)}</a></li>`).join('\n')}
</ol></nav>`));
  if (image) add(`OEBPS/${coverName}`, image[2], { base64: true });

  add('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:plotbunni:${Date.now()}</dc:identifier>
<dc:title>${escape(title)}</dc:title>
<dc:language>${escape(language)}</dc:language>
${author ? `<dc:creator>${escape(author)}</dc:creator>` : ''}
<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${image ? `<item id="cover" href="${coverName}" media-type="image/${image[1]}" properties="cover-image"/>` : ''}
${list.map((_, i) => `<item id="c${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine>
${list.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('\n')}
</spine>
</package>`);

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/epub+zip' });
}
