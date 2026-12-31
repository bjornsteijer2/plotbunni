// Optional sampling fields of a chat completion request, built from an endpoint profile.

// A cleared number input is stored as '', which must not reach the API.
const isSet = (value) => value !== undefined && value !== null && value !== '';

const parseStop = (stop) => {
  try {
    return JSON.parse(stop);
  } catch {
    return stop.includes(',') ? stop.split(',').map((s) => s.trim()) : stop;
  }
};

export const getSamplingParams = (profile) => {
  const params = { temperature: isSet(profile.temperature) ? profile.temperature : 0.7 };

  if (isSet(profile.top_p) && profile.top_p !== 1) params.top_p = profile.top_p;
  if (isSet(profile.presence_penalty) && profile.presence_penalty !== 0) params.presence_penalty = profile.presence_penalty;
  if (isSet(profile.frequency_penalty) && profile.frequency_penalty !== 0) params.frequency_penalty = profile.frequency_penalty;
  if (isSet(profile.seed)) params.seed = profile.seed;
  if (profile.logprobs) {
    params.logprobs = true;
    if (isSet(profile.top_logprobs)) params.top_logprobs = profile.top_logprobs;
  }
  if (profile.stop) params.stop = parseStop(profile.stop);
  if (profile.logit_bias) {
    try {
      params.logit_bias = JSON.parse(profile.logit_bias);
    } catch (e) {
      console.warn('Invalid JSON for logit_bias, ignoring:', e);
    }
  }

  return params;
};
