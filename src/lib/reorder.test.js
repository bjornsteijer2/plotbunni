import assert from 'node:assert/strict';
import { moveOnto } from './reorder.js';

const lists = { a: ['1', '2', '3'], b: ['4'], empty: [] };
assert.deepEqual(moveOnto(lists, '1', 'a', '3'), { a: ['2', '3', '1'] });
assert.deepEqual(moveOnto(lists, '3', 'a', '1'), { a: ['3', '1', '2'] });
assert.deepEqual(moveOnto(lists, '1', 'a'), { a: ['2', '3', '1'] });
assert.deepEqual(moveOnto(lists, '2', 'b', '4'), { a: ['1', '3'], b: ['2', '4'] });
assert.deepEqual(moveOnto(lists, '2', 'empty'), { a: ['1', '3'], empty: ['2'] });
assert.deepEqual(moveOnto(lists, '2', 'a', '2'), {});
assert.deepEqual(moveOnto(lists, 'nope', 'a'), {});
assert.deepEqual(moveOnto(lists, '1', 'missing'), {});
assert.deepEqual(lists.a, ['1', '2', '3']);
