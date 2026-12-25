// The convex stock blocks Auto deco builds shapes from (tm_autodeco_builds.js), in every turn that looks different, from
// the game's own meshes: node tools/autodeco/solids.js writes solids.json, which data.js puts in tm_autodeco_data.js.
// [id, rot, axis, corners [x, y, z ...], planes [nx, ny, nz, k ...]], in tiles; a point is inside when n.p <= k for all.
const fs = require('fs');
const path = require('path');
const { loadStockParts } = require('../blocks/stock/parts.js');
const ORIENT = require('./orient.json');
const IDS = require('./stock_ids.json');
const SHAPES = ['Block', 'BlockSlopedUp', 'BlockSlopedUpOuterCorner', 'BlockSlopedDownOuterCorner', 'HalfBlock', 'QuarterBlock', 'BlockBridge'];
const qrot = ([x, y, z, w], [a, b, c]) => {
  const tx = 2 * (y * c - z * b),
    ty = 2 * (z * a - x * c),
    tz = 2 * (x * b - y * a);
  return [a + w * tx + (y * tz - z * ty), b + w * ty + (z * tx - x * tz), c + w * tz + (x * ty - y * tx)];
};
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
(async () => {
  const stock = new Map((await loadStockParts()).map((p) => [p.name, p])),
    out = [];
  for (const name of SHAPES) {
    const tris = stock.get(name).tris.map((t) => t.slice(1).map((v) => v.map((c) => c / 5))),
      seen = new Set();
    for (const [rot, axis, ...q] of ORIENT) {
      const T = tris.map((t) => t.map((v) => qrot(q, v).map(r3)));
      const verts = [...new Map(T.flat().map((v) => [v.join(), v])).values()];
      const key = verts.map((v) => v.join()).sort().join(';');
      if (seen.has(key)) continue;
      seen.add(key);
      const c = [0, 1, 2].map((i) => verts.reduce((s, v) => s + v[i], 0) / verts.length),
        planes = new Map();
      for (const [a, b, d] of T) {
        const u = b.map((v, i) => v - a[i]),
          w = d.map((v, i) => v - a[i]);
        let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const l = Math.hypot(...n);
        if (l < 1e-6) continue;
        n = n.map((v) => v / l);
        let k = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
        if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] > k) (n = n.map((v) => -v)), (k = -k);
        const p = [...n, k].map(r3);
        if (verts.some((v) => v[0] * p[0] + v[1] * p[1] + v[2] * p[2] > p[3] + 0.02)) throw new Error(name + ' is not convex');
        planes.set(p.join(), p);
      }
      out.push([IDS[name], rot, axis, verts.flat(), [...planes.values()].flat()]);
    }
  }
  fs.writeFileSync(path.join(__dirname, 'solids.json'), JSON.stringify(out));
  console.log(out.length, 'solids');
})();
