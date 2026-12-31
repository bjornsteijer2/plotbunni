import assert from 'node:assert/strict';
import { fitContext } from './fitContext.js';

const count = (text) => text.length;
const parts = { head: 'DETAILS\n', middle: 'old scene\nmid scene\nnew scene\n', tail: 'CURRENT' };
assert.equal(fitContext(parts, 1000, count), 'DETAILS\nold scene\nmid scene\nnew scene\nCURRENT');
assert.equal(fitContext(parts, 30, count), 'DETAILS\nnew scene\nCURRENT');
assert.equal(fitContext(parts, 15, count), 'DETAILS\nCURRENT');
assert.ok(fitContext({ head: 'x'.repeat(500) }, 100, count).length <= 100);
