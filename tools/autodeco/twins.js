// Ground that hugs the road, for Auto deco (tm_autodeco.js): for every driving part (stock and ours), the stock
// Block-category pieces whose top surface runs right under its deck, measured from the meshes. Every road, platform
// and plane is a thin deck (0.21 thick) over shapes the stock blocks share (flat, 1:2 and 1:4 slopes, quarter-pipe
// feet...), so ground built from these follows the road exactly, with no staircase under a ramp.
//
// For each part at rotation 0: sample the highest surface over a 1-unit grid; try every candidate block, in every
// rotation, on every 4 x 4 cell of the part's footprint and every layer it spans; keep a candidate only if its top
// never rises above the deck's underside where the deck is; then pick candidates greedily by how many deck points
// they meet within GAP of the underside, without two candidates sharing a tile. Parts the blocks can't follow (loops,
// wall rides, pipes, banked turns) get nothing, and the editor leaves the ground under them alone.
//
// node tools/autodeco/twins.js  ->  tools/autodeco/twins.json  (read by tools/autodeco/data.js)
//
// node tools/autodeco/twins.js fits  adds our own blocks to that file and leaves the twins as they are:
// - f: what goes under a road part when our blocks may be used in the ground: the RoadKitUnder blocks
//   (tools/blocks/fits.js) or plain blocks, for parts without a twin and for parts whose twin leaves gaps;
// - tops: for each block that lies under road, how high its top is over every tile, for the ground beside it;
// - feet: of those whose underside goes up in steps, in which layer it begins in each cell of 4 by 4 tiles.
// That takes half an hour. After adding road parts to the end of tools/blocks/ids.json,
// node tools/autodeco/twins.js fits <first new id>  looks only at those (minutes) and keeps the rest;
// node tools/autodeco/twins.js tops  makes only the last two again (seconds).
const fs = require('fs');
const path = require('path');
const { loadStockParts } = require('../blocks/stock/parts.js');

const ROOT = path.join(__dirname, '..', '..');
global.self = {};
require(path.join(ROOT, 'tm_parts.js'));
const D = self.TM_DATA;
const STOCK_IDS = require('./stock_ids.json');

const DECK = 0.21; // deck thickness: a twin's top is this far under the road surface
const GAP = 0.75; // a deck point counts as met when the twin's top is within this of the surface
const MIN_COVER = 0.5; // parts whose deck is less than this much met get no twin

// The stock blocks tried, simplest first (ties go to the earlier one).
const BLOCKS = [
  'Block', 'BlockSlopeUp', 'BlockSlopeDown', 'BlockSlopeUpLong', 'BlockSlopeDownLong', 'BlockSlopedUp', 'BlockSlopedDown',
  'BlockSlopeVerticalBottom', 'BlockSlopeToVertical', 'HalfBlock', 'QuarterBlock', 'BlockInnerCorner', 'BlockOuterCorner',
  'BlockSlopedUpInnerCorner', 'BlockSlopedUpOuterCorner', 'BlockSlopedDownInnerCorner', 'BlockSlopedDownOuterCorner',
  'HalfBlockSlopeBottomLeft', 'HalfBlockSlopeBottomRight', 'HalfBlockSlopeTopLeft', 'HalfBlockSlopeTopRight',
];
const STOCK_DRIVING = new Set(['Road', 'RoadWide', 'RoadTurns', 'Special', 'Plane']);
const STOCK_SKIP = /Pillar|Wall|Bridge|Sign/;
// Tabs whose pieces may fold over themselves (loops, wall rides): checked with folds() first.
const FOLD_TABS = new Set(['Walls and loops', 'Ice walls and loops', 'Bobsleigh', 'Magnet']);
// Quarter-pipe feet, by name (the sampled fit trips on their vertical edge).
const SAME = {
  SlopeUpVertical: 'BlockSlopeVerticalBottom', SlopeUpVerticalLeftWide: 'BlockSlopeVerticalBottom', SlopeUpVerticalRightWide: 'BlockSlopeVerticalBottom',
  PlaneSlopeVerticalBottom: 'BlockSlopeVerticalBottom', SlopeToVertical: 'BlockSlopeToVertical', SlopeToVerticalLeftWide: 'BlockSlopeToVertical',
  SlopeToVerticalRightWide: 'BlockSlopeToVertical', PlaneSlopeToVertical: 'BlockSlopeToVertical',
};
// Our tabs that hold no road (solid blocks are ground already; deco and structures are scenery).
const BE_SKIP_TABS = new Set(['Deco', 'Blocks', 'Ice blocks', 'Snow blocks', 'Structures', 'Stage and screens', 'Track walls', 'Wall track', 'Ice wall track', 'Snow wall track', 'Pipes', 'Pools']);

// The game's tile rotation (module 5494.sR) for axis 0.
function rotTile(x, y, z, r) {
  switch (r) {
    case 1: return [z, y, -x - 1];
    case 2: return [-x - 1, y, -z - 1];
    case 3: return [-z - 1, y, x];
  }
  return [x, y, z];
}
// A vertex (world units, part frame) turned like the part: local (x, z) -> r1 (z, -x).
function rotVec(x, z, r) {
  for (let k = 0; k < r; k++) [x, z] = [z, -x];
  return [x, z];
}
const boxTiles = (boxes) => {
  const out = [];
  for (const [[x0, y0, z0], [x1, y1, z1]] of boxes) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) out.push([x, y, z]);
  return out;
};

// Surface over each sample point (x + 0.5, z + 0.5): Map "ix,iz" -> y. tris: [[x,y,z] x 3] per triangle.
// lowest: the top of the lowest sheet there (everything within SHEET of the lowest triangle): a gate's deck, not its
// arch. Otherwise the highest surface (a solid block's top).
const SHEET = 1.2;
function topField(tris, rot = 0, lowest = false) {
  const f = new Map();
  for (const t of tris) {
    const p = t.map(([x, y, z]) => {
      const [a, b] = rotVec(x, z, rot);
      return [a, y, b];
    });
    const [a, b, c] = p;
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const xs = p.map((q) => q[0]),
      zs = p.map((q) => q[2]);
    for (let ix = Math.ceil(Math.min(...xs) - 0.5); ix + 0.5 <= Math.max(...xs); ix++)
      for (let iz = Math.ceil(Math.min(...zs) - 0.5); iz + 0.5 <= Math.max(...zs); iz++) {
        const x = ix + 0.5,
          z = iz + 0.5;
        const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d,
          w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
        if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
        const y = a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]);
        const k = ix + ',' + iz;
        if (lowest) {
          const s = f.get(k);
          s ? s.push(y) : f.set(k, [y]);
        } else if (!(f.get(k) >= y)) f.set(k, y);
      }
  }
  if (lowest)
    for (const [k, s] of f) {
      const lo = Math.min(...s);
      let hi = lo;
      for (const y of s) if (y <= lo + SHEET && y > hi) hi = y;
      f.set(k, hi);
    }
  return f;
}
// Does the surface fold over itself (a loop, a pipe, a wall ride)? Then the highest surface is not the road's.
function folds(tris) {
  const up = new Map();
  for (const t of tris) {
    const [a, b, c] = t;
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const n = Math.hypot(nx, ny, nz);
    if (n < 1e-9 || ny / n > -0.3) continue; // faces pointing down: a deck's underside
    const k = Math.round((a[0] + b[0] + c[0]) / 3 / 2) + ',' + Math.round((a[2] + b[2] + c[2]) / 3 / 2);
    const y = (a[1] + b[1] + c[1]) / 3;
    const s = up.get(k) ?? [];
    s.push(y);
    up.set(k, s);
  }
  // Two undersides more than 2 units apart over one spot.
  for (const s of up.values()) if (Math.max(...s) - Math.min(...s) > 2) return true;
  return false;
}

// ---- our own blocks under road ----
// Road that is no ground's business: walls and loops, what brings its own pillar or bridge, gates in the air, pipes.
const LEAVE = /Loop|WallRide|Wall|Bowl(Inner|Outer)$|Magnet(Quarter|Ceiling|To)|Pillar|PlaneBridge|HoopAir|CheckpointAir|JoinAir|FinishBox|JoinUp|JoinRoadUp|Box(Start|Checkpoint|Finish)|GateCar|^Stadium(Gate)|StadiumGrassStock|StadiumGrassBlock|PlatFill|PlatPillar|Corkscrew|Tube/;
const NO_GROUND_TABS = /^(Deco|Structures|Stage and screens|Track walls|Blocks|Ice blocks|Snow blocks|Pipes|Pools|Wall track|Ice wall track|Snow wall track)$/;
// Heights over a 1-unit grid, off the seams between faces: the highest surface there, or the lowest.
function heights(tris, highest, off = 0.37) {
  const f = new Map();
  for (const [a, b, c] of tris) {
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-9) continue;
    const xs = [a[0], b[0], c[0]],
      zs = [a[2], b[2], c[2]];
    for (let i = Math.ceil(Math.min(...xs) - off); i + off <= Math.max(...xs); i++)
      for (let j = Math.ceil(Math.min(...zs) - off); j + off <= Math.max(...zs); j++) {
        const x = i + off,
          z = j + off,
          u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d,
          w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
        if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
        const y = a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]),
          k = i + ',' + j,
          q = f.get(k);
        if (q === undefined || (highest ? y > q : y < q)) f.set(k, y);
      }
  }
  return f;
}
const turned = (tris, r) => tris.map((t) => t.map(([x, y, z]) => {
  const [a, b] = rotVec(x, z, r);
  return [a, y, b];
}));
const boxOf = (tris) => [0, 2].map((k) => {
  let lo = Infinity,
    hi = -Infinity;
  for (const t of tris) for (const p of t) (lo = Math.min(lo, p[k])), (hi = Math.max(hi, p[k]));
  return [lo, hi];
});
async function fitsMain(first = 0) {
  const file = path.join(__dirname, 'twins.json'),
    twins = JSON.parse(fs.readFileSync(file, 'utf8')),
    stock = await loadStockParts(),
    byName = new Map(stock.map((p) => [p.name, p])),
    stockTris = (p) => p.tris.map((t) => t.slice(1)),
    CAT = require('./stock_cats.json'),
    bin = fs.readFileSync(path.join(ROOT, 'models', 'tm_blocks.bin')),
    buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    meshTris = (m) => {
      const P = new Float32Array(buf, m[1], m[2]),
        I = new Uint16Array(buf, m[3], m[4]),
        out = [];
      for (let i = 0; i < I.length; i += 3) out.push([0, 1, 2].map((k) => [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]));
      return out;
    };
  for (const [id, v] of Object.entries(twins)) {
    if (+id < first) continue;
    if (id == 'tops' || id == 'feet' || !v.t.length) delete twins[id];
    else delete v.f;
  }
  const unders = D.parts.filter((p) => p.n.startsWith('RoadKitUnder')),
    cands = [];
  const cand = (key, block, turn, tris) => cands.push({ key, f: [[block, 0, 0, 0, turn]], top: heights(tris, true), box: boxOf(tris) });
  for (const p of unders) {
    if (!p.h && /one layer down/.test(p.s)) continue; // for placing by hand; its Floor version is the same without the layer under it
    const tris = meshTris(p.m[0]);
    cand(p.n.slice(12), p.i, 0, tris);
    if (p.n.endsWith('TiltCurve1In')) cand('TiltCurve1In turned', p.i, 2, turned(tris, 2)); // a medium bowl
  }
  for (const n of ['BlockSlopedUp', 'BlockSlopeUp', 'BlockSlopeDown']) for (let r = 0; r < 4; r++) cand('stock ' + n, STOCK_IDS[n], r, turned(stockTris(byName.get(n)), r));

  const jobs = [];
  for (const p of stock) if ([...STOCK_DRIVING, 'WallTrack'].includes(CAT[STOCK_IDS[p.name]])) jobs.push({ id: STOCK_IDS[p.name], n: p.name, tris: stockTris(p) });
  for (const p of D.parts) if (D.families[p.f] != 'Scenery' && !NO_GROUND_TABS.test(p.t)) jobs.push({ id: p.i, n: p.n, mesh: p.ph ?? p.m[0] });
  const known = new Map(), // kits share their deck shapes
    same = (l) => JSON.stringify([...l].sort());
  let fresh = 0,
    better = 0;
  for (const j of jobs) {
    if (LEAVE.test(j.n) || j.id < first) continue;
    const key = j.mesh ? j.mesh.slice(1).join() : j.n;
    let best = known.get(key);
    if (best === undefined) {
      best = null;
      const tris = j.tris ?? meshTris(j.mesh),
        low = heights(tris, false),
        high = heights(tris, true),
        room = boxOf(tris).map(([a, b]) => [Math.floor((a + 10.02) / 20) * 20 - 10, Math.ceil((b + 9.98) / 20) * 20 - 10]);
      // How the top g lies under this deck: over its underside, over its top, share of the deck with nothing under it, gaps.
      const judge = (g) => {
        let over = -9,
          top = -9,
          miss = 0;
        const gaps = [];
        for (const [k, u] of low) {
          const y = g(k);
          if (y === undefined) {
            miss++;
            continue;
          }
          over = Math.max(over, y - u);
          top = Math.max(top, y - high.get(k));
          gaps.push(u - y);
        }
        gaps.sort((a, b) => a - b);
        const q = (v) => +(v ?? 99).toFixed(3);
        return { over: q(over), top: q(top), miss: q(miss / low.size), med: q(gaps[gaps.length >> 1]), p95: q(gaps[Math.floor(gaps.length * 0.95)]) };
      };
      // Flat road, and a mound whose rim lies on the ground all round, so that its hollow does not show: plain blocks.
      const flat = judge(() => 0),
        near = (k, [a, b]) => {
          const [i, l] = k.split(',').map(Number);
          return low.has(i + a + ',' + (l + b));
        },
        closed = [...low].every(([k, u]) => u < 0.08 || [[1, 0], [-1, 0], [0, 1], [0, -1]].every((d) => near(k, d)));
      if (flat.over < 0.02 && (closed || (flat.med < 0.7 && flat.p95 < 3.2))) {
        const cells = new Map();
        for (const k of low.keys()) {
          const [i, l] = k.split(',').map(Number),
            c = Math.floor((i + 10) / 20) * 4 + ',' + Math.floor((l + 10) / 20) * 4;
          cells.set(c, (cells.get(c) ?? 0) + 1);
        }
        best = { f: [...cells].filter((e) => e[1] >= 3).map(([c]) => [STOCK_IDS.Block, +c.split(',')[0], -1, +c.split(',')[1], 0]), ...flat };
      }
      for (const c of cands) {
        if (c.key != 'DiagUpFloor' && !c.box.every((q, k) => q[0] >= room[k][0] - 0.1 && q[1] <= room[k][1] + 0.1)) continue;
        const open = c.key.endsWith('Floor') || c.key.startsWith('TiltCurve'), // comes down to nothing: level ground goes on there
          e = judge((k) => c.top.get(k) ?? (open ? 0 : undefined));
        if (e.miss > 0.02 || e.top > -0.02 || e.over > (/Steep(Cone|Outer|Bowl)/.test(c.key) ? 0.2 : 0.07) || e.med > 1) continue;
        if (!best || e.med + e.p95 < best.med + best.p95 - 0.02) best = { f: c.f, ...e };
      }
      known.set(key, best);
    }
    const twin = twins[j.id];
    if (!best || (twin && same(twin.t) == same(best.f))) continue;
    if (!twin) (twins[j.id] = { n: j.n, c: 0, t: [], f: best.f }), fresh++;
    else if (twin.c < 0.95 && best.med < 0.4) (twin.f = best.f), better++; // a twin that fits exactly keeps its place
  }
  fs.writeFileSync(file, JSON.stringify(twins));
  console.log('our blocks under', fresh, 'parts without a twin and', better, 'whose twin leaves gaps');
  await topsMain();
}
async function topsMain() {
  const file = path.join(__dirname, 'twins.json'),
    { tops: _, feet: __, ...twins } = JSON.parse(fs.readFileSync(file, 'utf8')),
    byName = new Map((await loadStockParts()).map((p) => [p.name, p])),
    nameOf = Object.fromEntries(Object.entries(STOCK_IDS).map(([n, i]) => [i, n])),
    bin = fs.readFileSync(path.join(ROOT, 'models', 'tm_blocks.bin')),
    buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    meshTris = (m) => {
      const P = new Float32Array(buf, m[1], m[2]),
        I = new Uint16Array(buf, m[3], m[4]),
        out = [];
      for (let i = 0; i < I.length; i += 3) out.push([0, 1, 2].map((k) => [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]));
      return out;
    },
    used = new Set(Object.values(twins).flatMap((v) => [...v.t, ...(v.f ?? [])].map((q) => q[0]))),
    tops = {},
    feet = {};
  for (const id of [...used].sort((a, b) => a - b)) {
    const p = D.parts.find((q) => q.i == id),
      tris = p ? meshTris(p.m[0]) : byName.get(nameOf[id]).tris.map((t) => t.slice(1));
    // In units over the block's own origin, at the middle of every tile it covers.
    tops[id] = [...topField(tris)].map(([k, y]) => [...k.split(',').map(Number), y]).filter(([i, l]) => (((i % 5) + 5) % 5) == 2 && (((l % 5) + 5) % 5) == 2).map(([i, l, y]) => [Math.floor(i / 5), Math.floor(l / 5), +y.toFixed(2)]);
    if (!p) continue;
    const low = new Map();
    for (const [a, b, c] of tris) {
      if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > -1e-4) continue; // not facing down
      const k = Math.floor(((a[0] + b[0] + c[0]) / 3 + 10) / 20) + ',' + Math.floor(((a[2] + b[2] + c[2]) / 3 + 10) / 20);
      low.set(k, Math.min(low.get(k) ?? 1e9, Math.round((a[1] + b[1] + c[1]) / 15)));
    }
    const list = [...low].filter((e) => e[1] > 0).map(([k, l]) => [...k.split(',').map(Number), l]);
    if (list.length) feet[id] = list;
  }
  fs.writeFileSync(file, JSON.stringify({ ...twins, tops, feet }));
  console.log(Object.keys(tops).length, 'tops,', Object.keys(feet).length, 'with a stepped foot');
}

async function main() {
  const stock = await loadStockParts();
  const stockByName = new Map(stock.map((p) => [p.name, p]));
  const triList = (p) => p.tris.map((t) => t.slice(1));

  // Candidate blocks: their top field and tiles in each rotation.
  const cands = [];
  for (const name of BLOCKS) {
    const p = stockByName.get(name);
    if (!p) throw new Error('no stock block ' + name);
    const tris = triList(p);
    for (let r = 0; r < 4; r++) {
      const tiles = boxTiles(p.tiles).map(([x, y, z]) => rotTile(x, y, z, r));
      cands.push({ name, id: STOCK_IDS[name], r, field: topField(tris, r), tiles, cost: BLOCKS.indexOf(name) });
    }
  }

  // The parts to fit: stock driving parts, and ours with a road.
  const jobs = [];
  for (const p of stock) {
    if (!STOCK_DRIVING.has(p.category) || STOCK_SKIP.test(p.name)) continue;
    jobs.push({ id: STOCK_IDS[p.name], name: p.name, stock: p.name, tris: triList(p), tiles: boxTiles(p.tiles) });
  }
  const bin = fs.readFileSync(path.join(ROOT, 'models', 'tm_blocks.bin'));
  const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
  const noPhysics = new Set(D.noPhysics ?? []);
  const meshTris = (m) => {
    const P = new Float32Array(buf, m[1], m[2]),
      I = new Uint16Array(buf, m[3], m[4]),
      out = [];
    for (let i = 0; i < I.length; i += 3) out.push([0, 1, 2].map((k) => [P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]));
    return out;
  };
  for (const p of D.parts) {
    if (BE_SKIP_TABS.has(p.t) || !p.c) continue;
    const meshes = p.ph ? [p.ph] : p.m.filter((m) => !noPhysics.has(m[0]));
    if (!meshes.length) continue;
    jobs.push({ id: p.i, name: p.n, stock: /Stock([A-Za-z]+)$/.exec(p.n)?.[1], fold: FOLD_TABS.has(p.t), tris: meshes.flatMap(meshTris), tiles: boxTiles(p.c) });
  }

  const out = {};
  let fitted = 0;
  const t0 = Date.now();
  for (const [n, job] of jobs.entries()) {
    if (n % 200 == 0) console.log(n + '/' + jobs.length, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
    if (SAME[job.stock]) {
      out[job.id] = { n: job.name, c: 1, t: [[STOCK_IDS[SAME[job.stock]], 0, 0, 0, 0]] };
      fitted++;
      continue;
    }
    if (job.tris.length > 40000 || (job.fold && folds(job.tris))) continue;
    const deck = topField(job.tris, 0, true);
    if (deck.size < 8) continue;
    const own = new Set(job.tiles.map((t) => t.join()));
    const xs = job.tiles.map((t) => t[0]),
      ys = job.tiles.map((t) => t[1]),
      zs = job.tiles.map((t) => t[2]);
    const [x0, x1, y0, y1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)];
    // Placements: cell origins on the part's own 4-tile grid, layers from one under the part to its top.
    const options = [];
    for (let ox = x0 + 2; ox <= x1 + 2; ox += 4)
      for (let oz = z0 + 2; oz <= z1 + 2; oz += 4)
        for (let dy = y0 - 1; dy <= y1; dy++)
          for (const c of cands) {
            const tiles = c.tiles.map(([x, y, z]) => [x + ox, y + dy, z + oz]);
            // Inside the part's footprint (any layer from one under it).
            if (!tiles.every(([x, , z]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) continue;
            let ok = true,
              met = [];
            for (const [k, by] of c.field) {
              const [ix, iz] = k.split(',').map(Number);
              const kk = ix + ox * 5 + ',' + (iz + oz * 5);
              const ry = deck.get(kk);
              if (ry === undefined) continue;
              const y = by + dy * 5;
              if (y > ry - DECK + 0.02) {
                ok = false;
                break;
              }
              if (ry - y <= GAP) met.push(kk);
            }
            if (!ok || met.length < 4) continue;
            options.push({ c, ox, dy, oz, tiles, met });
          }
    const covered = new Set(),
      taken = new Set(),
      chosen = [];
    for (;;) {
      let best = null,
        bestN = 0;
      for (const o of options) {
        if (o.tiles.some((t) => taken.has(t.join()))) continue;
        let n = 0;
        for (const k of o.met) if (!covered.has(k)) n++;
        if (n > bestN || (n == bestN && best && o.c.cost < best.c.cost)) {
          best = o;
          bestN = n;
        }
      }
      if (!best || bestN < Math.max(4, deck.size * 0.03)) break;
      chosen.push(best);
      for (const k of best.met) covered.add(k);
      for (const t of best.tiles) taken.add(t.join());
    }
    const cover = covered.size / deck.size;
    if (cover < MIN_COVER) continue;
    fitted++;
    out[job.id] = { n: job.name, c: +cover.toFixed(2), t: chosen.map((o) => [o.c.id, o.ox, o.dy, o.oz, o.c.r]) };
  }
  fs.writeFileSync(path.join(__dirname, 'twins.json'), JSON.stringify(out));
  console.log('fitted', fitted, 'of', jobs.length, 'in', ((Date.now() - t0) / 1000).toFixed(0), 's');
  for (const n of ['Straight', 'SlopeUp', 'Slope', 'SlopeUpLong', 'TurnShort', 'StraightTilted', 'PlasticRoadStraight', 'PlasticStockSlopeUpLong'])
    console.log(n, JSON.stringify(Object.values(out).find((v) => v.n == n)));
}
(process.argv[2] == 'fits' ? fitsMain(+(process.argv[3] ?? 0)) : process.argv[2] == 'tops' ? topsMain() : main()).catch((e) => {
  console.error(e);
  process.exit(1);
});
