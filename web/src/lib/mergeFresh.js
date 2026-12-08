// Folds a list fetched in the background into the one on screen. Records the
// server has and the page doesn't are added, and a record the server changed
// more recently (a later updated_at) replaces the page's copy. Everything else
// keeps the page's copy, so a refresh that raced an edit still being saved
// can't undo it, and a record created here after the fetch began isn't dropped.
export function mergeFresh(current, fresh) {
  const byId = new Map(fresh.map((item) => [String(item.id), item]));
  const seen = new Set();
  const merged = current.map((item) => {
    const id = String(item.id);
    seen.add(id);
    const next = byId.get(id);
    if (!next) return item;
    return Date.parse(next.updated_at) > Date.parse(item.updated_at) ? next : item;
  });
  const added = fresh.filter((item) => !seen.has(String(item.id)));
  if (added.length === 0 && merged.every((item, index) => item === current[index])) return current;
  return [...merged, ...added];
}
