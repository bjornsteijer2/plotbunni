import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings, SETTINGS_STORAGE_KEY, DEFAULT_TASK_PROMPTS, PREVIOUS_DEFAULT_PROMPTS, TASK_KEYS } from './loadSettings.js';

const stored = (value) => ({ getItem: (key) => (key === SETTINGS_STORAGE_KEY ? JSON.stringify(value) : null) });

test('settings from an older version are brought up to date without losing own prompts', () => {
  const [upgraded] = Object.keys(PREVIOUS_DEFAULT_PROMPTS);
  const settings = loadSettings(stored({
    endpointProfiles: [{ id: 'p1', name: 'Mine', apiToken: 'secret' }],
    activeProfileId: 'p1',
    taskSettings: {
      [TASK_KEYS.CHAT]: { profileId: 'gone', prompt: 'my own prompt' },
      [upgraded]: { profileId: 'p1', prompt: PREVIOUS_DEFAULT_PROMPTS[upgraded][0] },
    },
  }));
  assert.equal(settings.taskSettings[TASK_KEYS.CHAT].prompt, 'my own prompt');
  assert.equal(settings.taskSettings[TASK_KEYS.CHAT].profileId, 'p1');
  assert.equal(settings.taskSettings[upgraded].prompt, DEFAULT_TASK_PROMPTS[upgraded]);
  assert.equal(settings.taskSettings[TASK_KEYS.SUMMARY].prompt, DEFAULT_TASK_PROMPTS[TASK_KEYS.SUMMARY]);
  assert.equal(settings.endpointProfiles[0].apiToken, 'secret');
  assert.equal(settings.activeProfileId, 'p1');
});

test('no or broken stored settings give the defaults', () => {
  for (const storage of [{ getItem: () => null }, { getItem: () => '{broken' }]) {
    const settings = loadSettings(storage);
    assert.equal(settings.themeMode, 'system');
    assert.equal(settings.endpointProfiles.length, 1);
    assert.equal(settings.activeProfileId, settings.endpointProfiles[0].id);
  }
});
