// What hangs in the air: groups of added parts that touch (tile beside tile, corners too) neither the ground nor the road
// nor anything that does. Clouds and balloons may, and hold nothing. floating(E, own, res) gives [{ parts, box: [x0, y0, z0, x1, y1, z1] }], the biggest group first.
module.exports = function floating(E, own, res) {
  const at = new Map(), // tile -> the parts there
    clouds = new Set(self.TM_DATA.parts.filter((p) => /^Scenery(Cloud|Balloon|Airship)/.test(p.n)).map((p) => p.i)),
    add = res.add.filter((p) => !clouds.has(p.id)),
    left = new Set(add),
    todo = [];
  for (const p of add) for (const [x, y, z] of E.worldTiles(p)) {
    const k = E.K(Math.floor(x), Math.floor(y), Math.floor(z));
    at.has(k) ? at.get(k).push(p) : at.set(k, [p]);
  }
  const reach = (p, take) => {
    for (const [x, y, z] of E.worldTiles(p))
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++)
          for (let c = -1; c < 2; c++) for (const q of at.get(E.K(Math.floor(x) + a, Math.floor(y) + b, Math.floor(z) + c)) ?? []) if (left.delete(q)) take.push(q);
  };
  for (const p of add) if (E.worldTiles(p).some((t) => t[1] <= 0) && left.delete(p)) todo.push(p);
  for (const p of own) reach(p, todo);
  while (todo.length) reach(todo.pop(), todo);
  const groups = [];
  while (left.size) {
    const [first] = left,
      parts = [first],
      box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    left.delete(first);
    for (let i = 0; i < parts.length; i++) {
      reach(parts[i], parts);
      for (const t of E.worldTiles(parts[i])) for (let d = 0; d < 3; d++) (box[d] = Math.min(box[d], t[d])), (box[d + 3] = Math.max(box[d + 3], t[d]));
    }
    groups.push({ parts, box });
  }
  return groups.sort((a, b) => b.parts.length - a.parts.length);
};
