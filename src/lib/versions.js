// Earlier texts of scenes, oldest first, kept in one list per novel.
const PER_SCENE = 20;

// Returns the same list when there is nothing new to keep.
export function addVersion(list, { sceneId, text, reason, at }) {
  const mine = list.filter((v) => v.sceneId === sceneId);
  if (!text?.trim() || mine.at(-1)?.text === text) return list;
  const dropped = new Set(mine.slice(0, Math.max(0, mine.length + 1 - PER_SCENE)));
  return [...list.filter((v) => !dropped.has(v)), { sceneId, text, reason, at }];
}
