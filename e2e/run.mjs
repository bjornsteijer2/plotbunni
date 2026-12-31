// Starts the app on a free port and runs every *.test.mjs here, or those named on the command line.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const names = process.argv.slice(2);
const tests = fs.readdirSync(here)
  .filter((f) => f.endsWith('.test.mjs') && (!names.length || names.includes(f.replace('.test.mjs', ''))));

const server = await createServer({ root: path.join(here, '..'), server: { port: 5300 }, logLevel: 'silent' });
await server.listen();
const url = server.resolvedUrls.local[0];
// Screenshots and downloads land here, outside the repository.
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'plotbunni-e2e-'));

let passed = 0;
let failed = 0;
for (const test of tests) {
  console.log(`== ${test}`);
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(here, test)], { cwd: out, env: { ...process.env, E2E_URL: url } });
    const read = (chunk) => {
      const text = String(chunk);
      passed += (text.match(/^PASS/gm) || []).length;
      const bad = text.split('\n').filter((line) => line && !line.startsWith('PASS'));
      if (bad.length) console.log(bad.join('\n'));
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('close', resolve);
  });
  if (code !== 0) failed += 1;
}
await server.close();
console.log(`${passed} checks passed, ${failed} of ${tests.length} files failed${failed ? ` (screenshots in ${out})` : ''}`);
process.exit(failed ? 1 : 0);
