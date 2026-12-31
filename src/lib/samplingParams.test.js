// Run: node src/lib/samplingParams.test.js
import assert from 'node:assert/strict';
import { getSamplingParams } from './samplingParams.js';

const defaults = { temperature: 0.7, top_p: 1, presence_penalty: 0, frequency_penalty: 0, seed: null, stop: '', logit_bias: '', logprobs: false, top_logprobs: null };
assert.deepEqual(getSamplingParams(defaults), { temperature: 0.7 });

const cleared = { temperature: '', top_p: '', presence_penalty: '', frequency_penalty: '', seed: '', logprobs: true, top_logprobs: '' };
assert.deepEqual(getSamplingParams(cleared), { temperature: 0.7, logprobs: true });

assert.deepEqual(
  getSamplingParams({ temperature: 0, top_p: 0, presence_penalty: -1, frequency_penalty: 2, seed: 0, logprobs: true, top_logprobs: 0, logit_bias: '{"50256":-100}' }),
  { temperature: 0, top_p: 0, presence_penalty: -1, frequency_penalty: 2, seed: 0, logprobs: true, top_logprobs: 0, logit_bias: { 50256: -100 } },
);

assert.deepEqual(getSamplingParams({ stop: '["\\n","User:"]' }).stop, ['\n', 'User:']);
assert.deepEqual(getSamplingParams({ stop: 'END, STOP' }).stop, ['END', 'STOP']);
assert.equal(getSamplingParams({ stop: 'END' }).stop, 'END');

console.warn = () => {};
assert.equal('logit_bias' in getSamplingParams({ logit_bias: '{bad' }), false);

console.log('samplingParams ok');
