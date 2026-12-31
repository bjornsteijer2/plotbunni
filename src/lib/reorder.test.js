import assert from 'node:assert/strict';
import { moveOnto, stepTarget } from './reorder.js';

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

// One step up or down crosses into the neighbouring list.
const stepLists = { a: ['1', '2'], b: [], c: ['3'] };
const step = (id, parent, direction) => stepTarget(['a', 'b', 'c'], stepLists, id, parent, direction);
assert.deepEqual(step('2', 'a', 'up'), ['a', '1']);
assert.deepEqual(step('1', 'a', 'down'), ['a', '2']);
assert.equal(step('1', 'a', 'up'), null);
assert.deepEqual(step('2', 'a', 'down'), ['b', null]);
assert.deepEqual(step('3', 'c', 'up'), ['b', null]);
assert.equal(step('3', 'c', 'down'), null);
assert.deepEqual(stepTarget(['a', 'c'], stepLists, '2', 'a', 'down'), ['c', '3']);
