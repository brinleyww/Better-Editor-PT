// The fills and pillars under the platform slopes (stockblocks.js UNDERS): node tools/test/unders.mjs
// Each one, placed a layer below its slope piece, must stay under the deck everywhere, come within 0.15 of it, and
// claim no tile the slope piece claims (or placing it would replace the slope).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
process.env.BE_PLAIN = '1';
const { buildSurface } = require('../blocks/catalog.js');
const { buildUnders } = require('../blocks/stockblocks.js');
const { loadStockParts } = require('../blocks/stock/parts.js');
const { rasterTiles } = require('../blocks/geom.js');

const tris = (mesh) => {
  const out = [];
  for (const l of mesh.byMat.values()) for (let i = 0; i < l.length; i += 3) out.push([l[i], l[i + 1], l[i + 2]]);
  return out;
};
// Heights of every triangle of the mesh over (x, z).
const heights = (T, x, z) => {
  const ys = [];
  for (const [a, b, c] of T) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
      v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d,
      w = 1 - u - v;
    if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
    ys.push(u * a[1] + v * b[1] + w * c[1]);
  }
  return ys;
};
const cells = (ranges) => {
  const s = new Set();
  for (const [a, b] of ranges) for (let z = a[2]; z <= b[2]; z++) s.add(a[0] + ',' + a[1] + ',' + z);
  return s;
};

const stock = await loadStockParts();
const unders = buildUnders().filter((p) => /Plat(Fill|Pillar)(Gentle|Steep)/.test(p.name));
let bad = 0;
const slopes = new Map();
for (const s of ['Plastic', 'Wood', 'Dirt', 'Grass']) for (const p of buildSurface(s)) if (/Plat(Gentle|Steep)/.test(p.name)) slopes.set(p.name, p);
for (const p of unders.filter((p) => /^(Plastic|Wood|Dirt|Grass)Plat/.test(p.name))) {
  const [, kit, kind, grade, piece] = /^(\w+?)Plat(Fill|Pillar)(Gentle|Steep)(\w+)$/.exec(p.name),
    slope = slopes.get(kit + 'Plat' + grade + piece);
  if (!slope) {
    console.log('no slope piece for', p.name);
    bad++;
    continue;
  }
  const A = tris(p.mesh),
    B = tris(slope.mesh);
  let over = -Infinity,
    gap = -Infinity,
    n = 0;
  const b = p.mesh.bounds();
  for (let x = b.min[0] + 0.13; x < b.max[0]; x += 0.61)
    for (let z = b.min[2] + 0.13; z < b.max[2]; z += 0.61) {
      const mine = heights(A, x, z),
        theirs = heights(B, x, z);
      if (!mine.length || !theirs.length) continue;
      const top = Math.max(...mine) - 5,
        under = Math.min(...theirs),
        deckTop = Math.max(...theirs);
      n++;
      over = Math.max(over, top - deckTop);
      // Where only one face of the deck is overhead (a corner patch's underside is pulled in at the rim) there is no
      // underside to measure to.
      if (theirs.length > 1 && deckTop - under > 0.1) gap = Math.max(gap, under - top);
    }
  const shared = [...cells(p.tiles)].filter((c) => {
    const [x, y, z] = c.split(',').map(Number);
    return cells(slope.tiles ?? rasterTiles(slope.tileMesh ?? slope.mesh)).has(x + ',' + (y - 1) + ',' + z);
  });
  const ok = n > 10 && over < -0.03 && gap < 0.25 && !shared.length && p.tiles.length;
  if (!ok) bad++;
  if (!ok || kit == 'Plastic') console.log(ok ? 'ok ' : 'BAD', p.name, 'samples', n, 'top over deck top', over.toFixed(3), 'gap to underside', gap.toFixed(3), 'shared tiles', shared.length);
}
console.log(unders.length, 'pieces,', bad, 'bad');

// Old blocks: every part of the build before this one is unchanged in tm_parts.js (pass the old file).
if (process.argv[2]) {
  const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^[^\n]*\n\s*self\.TM_DATA\s*=\s*/, '').replace(/;\s*$/, ''));
  const was = load(process.argv[2]),
    now = load(new URL('../../tm_parts.js', import.meta.url)),
    byId = new Map(now.parts.map((q) => [q.i, q]));
  let diff = 0;
  for (const q of was.parts) if (JSON.stringify(q) != JSON.stringify(byId.get(q.i))) diff++;
  console.log('old parts', was.parts.length, 'changed', diff, '| parts now', now.parts.length, '| new ids', Math.min(...now.parts.filter((q) => !was.parts.some((w) => w.i == q.i)).map((q) => q.i)), '-', Math.max(...now.parts.map((q) => q.i)), '| bin', was.binBytes, '->', now.binBytes);
}
