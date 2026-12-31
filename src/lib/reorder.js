// Moves an id between ordered lists. `lists` maps a parent id to its child ids.
// Dropped onto `targetId`: lands after it when moving down the same list, before it otherwise.
// Without a target the id is appended to `toParent`. Returns only the changed lists.
export const moveOnto = (lists, id, toParent, targetId = null) => {
  const fromParent = Object.keys(lists).find((key) => lists[key].includes(id));
  if (fromParent === undefined || !lists[toParent] || id === targetId) return {};

  const movingDown = fromParent === toParent && lists[toParent].indexOf(id) < lists[toParent].indexOf(targetId);
  const source = lists[fromParent].filter((x) => x !== id);
  const target = fromParent === toParent ? source : [...lists[toParent]];
  const targetIndex = targetId === null ? -1 : target.indexOf(targetId);
  target.splice(targetIndex === -1 ? target.length : targetIndex + (movingDown ? 1 : 0), 0, id);

  return { [fromParent]: source, [toParent]: target };
};
