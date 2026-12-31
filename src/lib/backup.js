// The "back up all novels" file.
const FORMAT = 'plotbunni-backup';
const WEEK = 7 * 86400000;

// API tokens stay in the settings store, whatever the input holds.
export const buildBackup = (novels) => JSON.parse(JSON.stringify(
  { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), novels },
  (key, value) => (key === 'apiToken' ? undefined : value),
));

export function parseBackup(text) {
  const backup = JSON.parse(text);
  const isObject = (value) => value !== null && typeof value === 'object';
  if (backup?.format !== FORMAT || backup.version !== 1 || !Array.isArray(backup.novels)
    || !backup.novels.every((n) => typeof n?.name === 'string' && n.name.trim() && isObject(n.data) && isObject(n.extras))) {
    throw new Error('Not a Plot Bunni backup file.');
  }
  return backup.novels;
}

// lastBackup and now are milliseconds.
export const backupDue = (lastBackup, novels, now) =>
  now - lastBackup > WEEK && novels.some((n) => Date.parse(n.lastModified) > lastBackup);
