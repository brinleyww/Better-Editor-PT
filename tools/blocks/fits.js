// Ground under the roads the stock blocks do not fit: banked turns, the ramps in and out of a bank, gentle and steep
// slopes, climbing curves, crests, dips and kickers. One solid block per deck shape, for every kit and the stock road
// alike (they share their shapes), in the game's own block material and colours, so it reads as more of the same ground.
//
// The top follows the deck's underside, GAP under it, over the whole width of the road's blocks and not only under the
// road, so it stands beside the road the way stock ground does. The rest of a turn's blocks:
// - banked: level with the top edge outside it, level with the bottom edge inside it. Both are whole layers, the
//   same as at the ends of the banked straight's slope, so stock blocks carry on from every side;
// - climbing: each spot as high as the road is straight across from it, so the hill goes round with the road.
//
// Two ways to sit:
// - Banked shapes stand on the road's own bottom layer: same spot, same height, same turn as the road.
// - The others leave that layer's tiles to the road, so they have one layer more at the bottom and go one layer under
//   the road, like the platform kits' fills (stockblocks.js UNDERS). Each has a twin without that layer (name + Floor)
//   for a road that starts on the ground: it goes at the road's own height. The low ones are all inside the road's own
//   tiles, and there the editor takes one block or the other, so those are for Auto deco only and not in the menu.
const { Mesh, patch, rasterTiles } = require('./geom');
const { TILT, DEG, DECK, smooth, hermite, climbShapes } = require('./catalog');

const MAT = 'BlockSurface';
const TAN = Math.tan(TILT); // 1:2
const GAP = 0.03, // under a deck that is flat across
  GAP_TWIST = 0.05; // under one that twists: its underside folds a little between two cuts
const CELL = 20; // a stock block

const lerp = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);

// ---- the top ----------------------------------------------------------------------------------------------------------
// Triangles [[x, y, z] x 3], y over the road's own floor.

// A grid of points P[i][j] as triangles, each cell split along the diagonal nearer to the real surface (at(i, j), i and j
// halves allowed, or absent: the first one).
function grid(P, at) {
  const out = [];
  for (let i = 0; i + 1 < P.length; i++)
    for (let j = 0; j + 1 < P[i].length; j++) {
      const [a, b, c, d] = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]],
        mid = at ? at(i + 0.5, j + 0.5) : null;
      if (mid == null || Math.abs((a[1] + c[1]) / 2 - mid) <= Math.abs((b[1] + d[1]) / 2 - mid)) out.push([a, b, c], [a, c, d]);
      else out.push([a, b, d], [b, c, d]);
    }
  return out;
}

// Across the road, from the middle: strips narrow enough that a twisting or climbing deck stays smooth, and the last
// unit on each side, where the gap runs out so that a bank's edges meet whole layers exactly.
const ACROSS = [-10, -9, -6, -3, 0, 3, 6, 9, 10];
const ACROSS_FLAT = [-10, -9, 9, 10];
const gapAt = (d, gap) => gap * Math.min(1, Math.max(0, 10 - Math.abs(d)));

const fixed = (d, gap) => gap; // no bank: the same gap all over

// A straight road along -z from z = 10: h(d, s) the underside d to the right of the middle, s along it.
function straight(L, n, h, gap, across = ACROSS, at = gapAt) {
  const S = steps(0, L, n),
    y = (d, s) => Math.max(0, h(d, s) - at(d, gap));
  return grid(S.map((s) => across.map((d) => [d, y(d, s), 10 - s])));
}

// A 90 degree turn to the right of radius r from (0, 10): h(d, s), d to the left of the middle (the outside).
// Rays from the turn's middle, across the road's band and on over the rest of its blocks (cells) with the height at the
// band's edge: each spot is as high as the road straight across from it, so ground beside a climbing road winds up with
// it in one even sweep, level with the road's start along one edge and with its end along the other. solid() trims it
// to the blocks. level: a bank that stays the same all round, whose ground outside the band is flat: no rings there.
const CORE = 0.2; // the last ring round the middle of a small turn: inside it, all heights meet
function turn(r, h, gap, n, { across = ACROSS, at = gapAt, level = false } = {}) {
  const ang = steps(0, 90 * DEG, n),
    cells = [...turnCells(r)].map((c) => c.split(',').map(Number)).map(([i, j]) => [r + 10 - i * CELL, (1 - j) * CELL]), // far corners
    near = Math.min(...cells.map(([x, z]) => Math.hypot(Math.max(0, x - CELL), z - CELL))),
    far = Math.max(...cells.map(([x, z]) => Math.hypot(x, z))) + 0.01,
    y = (d, a) => {
      const e = Math.max(-10, Math.min(10, d));
      return Math.max(0, h(e, a * r) - at(e, gap));
    },
    P = (R, a) => [r - R * Math.cos(a), y(R - r, a), 10 - R * Math.sin(a)];
  // Rings the heights bend at, and more between them where the ground climbs, for it gets steeper toward the middle. Every
  // other ray has those halfway between its neighbours': with square cells the two halves of each lie at different
  // slopes, which shows as scales on ground lit from one side.
  const base = [...new Set([near || CORE, ...(at == fixed ? [] : across.map((d) => r + d).filter((R) => R > (near || CORE))), far])].sort((a, b) => a - b),
    ray = (a, odd) => {
      const out = [base[0]];
      for (let q = 1; q < base.length; q++) {
        const [o, R] = [base[q - 1], base[q]],
          k = level ? 1 : Math.ceil(Math.log(R / o) / Math.log(1.25) - 1e-6);
        if (k > 1) for (let i = odd ? 0.5 : 1; i < k; i++) out.push(o * (R / o) ** (i / k));
        out.push(R);
      }
      return out.map((R) => ({ R, p: P(R, a) }));
    },
    rays = ang.map((a, i) => ray(a, i % 2)),
    tris = [];
  for (let q = 0; q < n; q++) {
    const [A, B] = [rays[q], rays[q + 1]];
    for (let i = 0, j = 0; i + 1 < A.length || j + 1 < B.length; ) {
      const onA = j + 1 == B.length || (i + 1 < A.length && A[i + 1].R <= B[j + 1].R + 1e-9);
      tris.push(onA ? [A[i].p, B[j].p, A[++i].p] : [A[i].p, B[j].p, B[++j].p]);
    }
  }
  if (!near) {
    const m = [r, (y(-10, 0) + y(-10, 90 * DEG)) / 2, 10];
    for (let i = 0; i < n; i++) tris.push([m, rays[i][0].p, rays[i + 1][0].p]);
  }
  return tris;
}
// The blocks a turn's band touches, as "i,j": the block i across to the right and j up (-z) from the first one.
function turnCells(r) {
  const n = (r + 10) / CELL,
    out = new Set();
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = r + 10 - i * CELL, // the block's far corner from the turn's middle; its near one is a block nearer
        z = (j + 1) * CELL;
      if (Math.hypot(x, z) > r - 10 + 1e-6 && Math.hypot(Math.max(0, x - CELL), z - CELL) < r + 10 - 1e-6) out.add(i + ',' + -j);
    }
  return out;
}
const mirror = (tris) => tris.map((t) => t.map(([x, y, z]) => [-x, y, z]));
const mirrorCells = (cells) => new Set([...cells].map((c) => c.split(',')).map(([i, j]) => -i + ',' + j));

// A platform corner or the grass ridge (catalog.js and shared.js draw them as a patch with its slab square to the slope): the slab's own underside,
// read off the same patch. fn: the deck's height over (x, z), DECK included in the patch, as there.
// cells: how many the patch has each way.
function corner(fn, n, gap = GAP, cells = [10, 10]) {
  const m = new Mesh(),
    low = [];
  patch(m, (u, v) => [-10 + 20 * u, DECK + fn(-10 + 20 * u, -10 + 20 * v), -10 + 20 * v], ...cells, { mat: 'Top', under: 'Under', want: () => [0, 1, 0] });
  const l = m.byMat.get('Under');
  for (let i = 0; i < l.length; i += 3) low.push([l[i], l[i + 1], l[i + 2]]);
  const top = (x, z) => {
    let y = Infinity;
    for (const [a, b, c] of low) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
        v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      y = Math.min(y, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
    // The slab's rim is pulled in a little on a slope: the slope's own height there, less half the slab.
    if (y == Infinity) y = fn(x, z) - DECK * 0.5;
    return Math.max(0, y - gap);
  };
  const S = steps(-10, 10, n);
  return grid(S.map((x) => S.map((z) => [x, top(x, z), z])), (i, j) => top(-10 + (20 * i) / n, -10 + (20 * j) / n));
}

// ---- the block under it -------------------------------------------------------------------------------------------------

// Cuts triangles along x or z = c.
function cut(tris, axis, c) {
  const out = [];
  for (const t of tris) {
    const s = t.map((p) => (Math.abs(p[axis] - c) < 1e-7 ? 0 : p[axis] - c));
    if (!s.some((v) => v < 0) || !s.some((v) => v > 0)) {
      out.push(t);
      continue;
    }
    for (const side of [-1, 1]) {
      const poly = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        if (s[i] * side >= 0) poly.push(t[i]);
        if (s[i] * s[j] < 0) {
          // The same way round from both of the edge's triangles, so both get the very same point.
          const [p, q, sp, sq] = s[i] < s[j] ? [t[i], t[j], s[i], s[j]] : [t[j], t[i], s[j], s[i]],
            m = lerp(p, q, sp / (sp - sq));
          m[axis] = c;
          poly.push(m);
        }
      }
      for (let i = 1; i + 1 < poly.length; i++) out.push([poly[0], poly[i], poly[i + 1]]);
    }
  }
  return out;
}

const Q = (v) => Math.round(v * 1e4) / 1e4;
const flat2 = (t) => (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[2][0] - t[0][0]) * (t[1][2] - t[0][2]);

// The solid: the top, straight sides, a flat bottom. cells: only these blocks of the grid, and in a tall one each gets
// its own bottom, on the layer its lowest spot is in, so that stock blocks go under it and a road can pass under the
// high end. extra: whole layers added at the bottom.
function solid(top, { cells, stepped, extra }) {
  let tris = top;
  if (cells) {
    const xs = top.flatMap((t) => t.map((p) => p[0])),
      zs = top.flatMap((t) => t.map((p) => p[2]));
    for (let c = Math.ceil((Math.min(...xs) - 10) / CELL) * CELL + 10; c < Math.max(...xs); c += CELL) tris = cut(tris, 0, c);
    for (let c = Math.ceil((Math.min(...zs) - 10) / CELL) * CELL + 10; c < Math.max(...zs); c += CELL) tris = cut(tris, 2, c);
  }
  const cellOf = (t) => Math.round((t[0][0] + t[1][0] + t[2][0]) / 3 / CELL) + ',' + Math.round((t[0][2] + t[1][2] + t[2][2]) / 3 / CELL);
  const by = new Map();
  for (const t0 of tris) {
    const t = t0.map((p) => [Q(p[0]), p[1] < 0.01 ? 0 : Q(p[1]), Q(p[2])]),
      a = flat2(t);
    if (Math.abs(a) < 1e-6) continue;
    const k = cells || stepped ? cellOf(t) : 'all';
    if (cells && !cells.has(k)) continue;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(a > 0 ? [t[0], t[2], t[1]] : t); // facing up
  }
  const m = new Mesh(),
    base = new Map(),
    lift = extra * 5;
  for (const [k, l] of by) base.set(k, stepped ? Math.floor((Math.min(...l.flatMap((t) => t.map((p) => p[1]))) + 0.1) / 5) * 5 : 0);
  // Edges seen from above, by their ends: an edge only one triangle has is where a side goes.
  const id = (p) => p[0] + ',' + p[2],
    back = (k) => k.split('|').reverse().join('|'),
    edges = new Map();
  for (const [k, l] of by) {
    const b = base.get(k),
      own = new Map(),
      bottom = [];
    let whole = true;
    for (const t of l) {
      // Nothing of the block is over this spot: the ground under it is the top.
      if (!extra && t.every((p) => p[1] - b < 1e-6)) {
        whole = false;
        continue;
      }
      const T = t.map((p) => [p[0], p[1] + lift, p[2]]);
      m.tri(MAT, T[0], T[1], T[2]);
      bottom.push(t.map((p) => [p[0], b, p[2]]));
      for (let i = 0; i < 3; i++) own.set(id(t[i]) + '|' + id(t[(i + 1) % 3]), { a: T[i], b: T[(i + 1) % 3], base: b });
    }
    for (const [q, e] of own) edges.set(q, e);
    // The bottom: a fan over the block's outline from its middle. What a bank leaves of a block is no square: under
    // that, the top's own triangles.
    if (whole) {
      const rim = [...own].filter(([q]) => !own.has(back(q))).map(([, e]) => e),
        c = [0, 2].map((k) => (Math.min(...rim.map((e) => e.a[k])) + Math.max(...rim.map((e) => e.a[k]))) / 2);
      for (const e of rim) m.tri(MAT, [c[0], b, c[1]], [e.b[0], b, e.b[2]], [e.a[0], b, e.a[2]]);
    } else for (const [p, q, r] of bottom) m.tri(MAT, p, r, q);
  }
  const sides = [],
    heights = new Map(); // every corner's heights, so that sides meet corner to corner where blocks step up
  for (const [k, e] of edges) {
    const o = edges.get(back(k));
    // Between two blocks with bottoms on different layers: the lower one's side under the other's bottom.
    if (o && o.base <= e.base) continue;
    const [ya, yb] = o ? [o.base, o.base] : [e.a[1], e.b[1]];
    sides.push([e.a, e.b, e.base, ya, yb]);
    for (const [p, y] of [[e.a, ya], [e.b, yb]]) {
      if (!heights.has(id(p))) heights.set(id(p), new Set());
      heights.get(id(p)).add(e.base).add(y);
    }
  }
  for (const [a, b, lo, ya, yb] of sides) {
    const up = (p, hi) => [...heights.get(id(p))].filter((y) => y > lo && y < hi).sort((u, v) => u - v).map((y) => [p[0], y, p[2]]),
      A = up(a, ya),
      B = up(b, yb),
      pts = [[a[0], lo, a[2]], [b[0], lo, b[2]], ...B, [b[0], yb, b[2]], [a[0], ya, a[2]], ...A.reverse()];
    if (pts.length == 4) m.quad(MAT, ...pts);
    else {
      const c = [(a[0] + b[0]) / 2, (2 * lo + ya + yb) / 4, (a[2] + b[2]) / 2].map(Q);
      pts.forEach((p, i) => m.tri(MAT, c, p, pts[(i + 1) % pts.length]));
    }
  }
  return m;
}

// ---- tiles ----------------------------------------------------------------------------------------------------------------

const ranges = (set) => {
  const by = new Map();
  for (const c of set) {
    const [x, y, z] = c.split(',').map(Number),
      k = x + ',' + y;
    by.has(k) ? by.get(k).push(z) : by.set(k, [z]);
  }
  const out = [];
  for (const [k, zs] of [...by].sort()) {
    const [x, y] = k.split(',').map(Number);
    zs.sort((a, b) => a - b);
    for (let i = 0, s = 0; i < zs.length; i++) if (zs[i + 1] != zs[i] + 1) (out.push([[x, y, zs[s]], [x, y, zs[i]]]), (s = i + 1));
  }
  return out;
};
const cellsOf = (list) => {
  const s = new Set();
  for (const [a, b] of list) for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) s.add(x + ',' + y + ',' + z);
  return s;
};
// Every tile the solid fills, its inside too (rasterTiles only finds the faces'): from the lowest to the highest one of
// each column.
function filled(m) {
  const by = new Map();
  for (const c of cellsOf(rasterTiles(m))) {
    const [x, y, z] = c.split(',').map(Number),
      k = x + ',' + z,
      r = by.get(k) ?? [y, y];
    by.set(k, [Math.min(r[0], y), Math.max(r[1], y)]);
  }
  const out = new Set();
  for (const [k, [a, b]] of by) for (let y = a, [x, z] = k.split(','); y <= b; y++) out.add(x + ',' + y + ',' + z);
  return out;
}
// The tiles the roads over it take, whichever kit: the deck, and what stands on it (rails, dirt banks) up to 1.95.
// inBand(x, z): whether a deck can be over that spot.
function roadTiles(top, inBand) {
  const out = new Set();
  for (const [a, b, c] of top) {
    const n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(c[0] - a[0], c[2] - a[2]), Math.hypot(c[0] - b[0], c[2] - b[2])) / 0.3) + 1;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        // A hair inside the triangle, so that one ending on a tile's edge stays out of the next tile.
        const u = 0.001 + (0.997 * i) / n,
          v = 0.001 + (0.997 * j) / n,
          p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
        if (!inBand(p[0], p[2])) continue;
        for (const up of [-0.06, 0.26, 0.95, 2.1]) out.add([p[0], p[1] + up, p[2]].map((q) => Math.floor(q / 5)).join());
      }
  }
  return out;
}
// How far a stock ramp into a bank leans s along it: the rise of its underside per unit across.
function stockLean(part) {
  const at = (x, z) => {
    let y = Infinity;
    for (const [, a, b, c] of part.tris) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
        v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.min(y, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
    return y;
  };
  return (s) => {
    const z = 10 - Math.min(59.99, Math.max(0.01, s));
    return s <= 0 ? 0 : s >= 60 ? TAN : (at(5.3, z) - at(-5.3, z)) / 10.6;
  };
}

// ---- the shapes ------------------------------------------------------------------------------------------------------------

const TURNS = [[10, 'banked sharp turn'], [30, 'banked short turn'], [50, 'banked long turn'], [70, 'banked long turn 2'], [90, 'banked long turn 3']];
const CUTS = { 10: 24, 30: 32 }; // cuts round a turn; the bigger ones 36, like the decks (2.5 degrees)

function shapes(stock) {
  const out = [];
  const put = (key, label, sub, top, o = {}) => out.push({ key, label, sub, top, band: () => true, ...o });
  // Banks: the road's middle is one layer up and stays there, the two edges of its blocks go to 0 and 10.
  const B = 'Under banked turns',
    E = 'Under roads into a bank';
  TURNS.forEach(([r, say], i) => {
    const cells = turnCells(r),
      n = CUTS[r] ?? 36,
      band = r == 10 ? () => true : (x, z) => Math.abs(Math.hypot(r - x, 10 - z) - r) < 7.1; // platforms too: see the corners below
    for (const [k, dir, off] of [['In', 1, ''], ['Out', -1, ', off camber']])
      put('TiltCurve' + (i + 1) + k, 'Under ' + say + off + (r == 10 ? ' or medium slope, rounded ' + (dir > 0 ? 'inner' : 'outer') : '') + ' (curve ' + (i + 1) + ')', B, turn(r, (d) => 5 + dir * d * TAN, GAP, n, { across: ACROSS_FLAT, level: true }), { cells, bank: true, band, stock: ['', 'TurnShortTilted', 'TurnLongTilted', 'TurnLong2Tilted', 'TurnLong3Tilted'][i] });
  });
  for (const [n, L, say] of [['Short', 20, ', short'], ['', 40, ''], ['Long', 60, ', long']])
    for (const dir of [1, -1])
      put('ToTilt' + n + (dir > 0 ? 'L' : 'R'), 'Under road to bank, ' + (dir > 0 ? 'left high' : 'right high') + say, E,
        straight(L, L == 20 ? 20 : 24, (d, s) => 5 - d * Math.tan(dir * TILT * smooth(s / L)), GAP_TWIST), { bank: true });
  // The stock ramp (3 blocks long) rolls to its own timing: read off its mesh. ToTiltedLeft leans to the left.
  const lean = stockLean(stock.find((p) => p.name == 'ToTiltedLeft'));
  for (const [side, dir] of [['Left', 1], ['Right', -1]])
    put('ToTilted' + side, 'Under stock road to bank, ' + side.toLowerCase(), E, straight(60, 40, (d, s) => 5 + dir * d * lean(s), GAP_TWIST), { bank: true, stock: 'ToTilted' + side });
  for (const dir of [1, -1])
    put('TiltUp' + (dir > 0 ? 'L' : 'R'), 'Under banked climb, ' + (dir > 0 ? 'left high' : 'right high'), E, straight(20, 1, (d, s) => 5 + s * 0.25 - dir * d * TAN, GAP, ACROSS_FLAT), { bank: true });
  for (const r of [30, 50])
    for (const dir of [1, -1])
      for (const inward of [true, false]) {
        const L = r * 90 * DEG,
          t = turn(r, (d, s) => 5 + (inward ? 1 : -1) * d * Math.tan(TILT * smooth(s / L)), GAP_TWIST, 36),
          c = turnCells(r);
        put('TiltEnter' + r + (dir > 0 ? 'R' : 'L') + (inward ? 'In' : 'Out'), 'Under curve into bank, radius ' + r + ', ' + (dir > 0 ? 'right' : 'left') + (inward ? '' : ', off camber'), E,
          dir > 0 ? t : mirror(t), { cells: dir > 0 ? c : mirrorCells(c), bank: true, band: (x, z) => Math.abs(Math.hypot(r - dir * x, 10 - z) - r) < 7.1 });
      }

  // Slopes: gentle and steep (the stock blocks have the medium ones).
  for (const [g, n, k] of [[0.25, 'Gentle', 16], [1, 'Steep', 32]]) {
    const sub = 'Under ' + n.toLowerCase() + ' slopes, one layer down',
      L = 40,
      l = n.toLowerCase();
    put(n + 'Start', 'Under ' + l + ' slope, start', sub, straight(L, k, (d, s) => (g * s * s) / (2 * L), GAP, [-10, 10], fixed));
    put(n + 'Straight', 'Under ' + l + ' slope', sub, straight(20, 1, (d, s) => g * s, GAP, [-10, 10], fixed));
    put(n + 'End', 'Under ' + l + ' slope, end', sub, straight(L, k, (d, s) => g * s - (g * s * s) / (2 * L), GAP, [-10, 10], fixed));
  }
  // The platform corners. A medium cone and bowl are the banked sharp turn's two blocks, shape for shape.
  for (const [n, rise] of [['Gentle', 5], ['Steep', 20]]) {
    const sub = 'Under ' + n.toLowerCase() + ' slopes, one layer down',
      l = n.toLowerCase(),
      gap = rise == 20 ? 2 * GAP : GAP,
      a = (x) => ((x + 10) / 20) * rise,
      b = (z) => ((z + 10) / 20) * rise;
    put(n + 'Outer', 'Under ' + l + ' slope, outer corner', sub, corner((x, z) => Math.min(a(x), b(z)), 16, gap));
    put(n + 'Inner', 'Under ' + l + ' slope, inner corner', sub, corner((x, z) => Math.max(a(x), b(z)), 16, gap));
    put(n + 'Cone', 'Under ' + l + ' slope, rounded outer', sub, corner((x, z) => Math.max(0, 1 - Math.hypot(10 - x, 10 - z) / 20) * rise, 16, gap));
    put(n + 'Bowl', 'Under ' + l + ' slope, rounded inner', sub, corner((x, z) => Math.min(1, Math.hypot(x + 10, z + 10) / 20) * rise, 16, gap));
  }

  // Climbing curves. Heights in layers of 5 as catalog.js picks them.
  const C = 'Under climbing curves, one layer down';
  for (const [g, n, radii] of [[0.25, 'Gentle', [10, 30, 50, 70, 90]], [0.5, 'Medium', [30, 50, 70, 90]]])
    for (const r of radii)
      for (const dir of [1, -1]) {
        const L = r * 90 * DEG,
          rise = Math.max(5, Math.round((L * g) / 5) * 5),
          y = hermite(0, rise, g, g, L),
          t = turn(r, (d, s) => y(s), GAP_TWIST, CUTS[r] ?? 36, { at: fixed }),
          c = turnCells(r);
        put(n + 'Curve' + r + (dir > 0 ? 'R' : 'L'), 'Under ' + n.toLowerCase() + ' climbing curve ' + (dir > 0 ? 'right' : 'left') + ', radius ' + r, C, dir > 0 ? t : mirror(t),
          { cells: dir > 0 ? c : mirrorCells(c), stepped: rise > 10, band: (x, z) => Math.abs(Math.hypot(r - dir * x, 10 - z) - r) < 7.1 });
      }
  for (const r of [30, 50]) {
    const L = r * 90 * DEG;
    put('BobClimb' + r, 'Under bobsleigh climbing curve, radius ' + r, C, turn(r, (d, s) => 5 * smooth(s / L), GAP_TWIST, CUTS[r] ?? 36, { at: fixed }), { cells: turnCells(r), band: (x, z) => Math.abs(Math.hypot(r - x, 10 - z) - r) < 9.9 });
  }

  const H = 'Under crests, dips, bumps and kickers, one layer down',
    wave = (L, h, s) => h * (0.5 - 0.5 * Math.cos((s / L) * 2 * Math.PI));
  for (const [i, L, h] of [[1, 40, 5], [2, 80, 10]]) {
    const w = i == 1 ? 'small' : 'big';
    put('Crest' + i, 'Under crest, ' + w, H, straight(L, i == 1 ? 24 : 40, (d, s) => wave(L, h, s), GAP, [-10, 10], fixed));
    put('Dip' + i, 'Under dip, ' + w, H, straight(L, i == 1 ? 24 : 40, (d, s) => h - wave(L, h, s), GAP, [-10, 10], fixed));
  }
  put('Kicker', 'Under kicker', H, straight(20, 12, (d, s) => (s * s) / 40, GAP, [-10, 10], fixed));
  put('KickerBig', 'Under kicker, tall', H, straight(20, 12, (d, s) => (s * s) / 26.67, GAP, [-10, 10], fixed));
  // The low bumps, cut where their decks are.
  put('Bump', 'Under speed bump', H, straight(20, 10, (d, s) => wave(20, 0.6, s), GAP, [-10, 10], fixed));
  put('BobBump', 'Under bobsleigh bump', H, straight(20, 10, (d, s) => wave(20, 0.8, s), GAP, [-10, 10], fixed));
  put('GrassRidge', 'Under grass ridge', H, corner((x) => 2.5 * (0.5 + 0.5 * Math.cos((Math.abs(x) / 10) * Math.PI)), 12, GAP, [12, 4]));
  // The diagonal climb: a strip as wide as half a block's diagonal, so its corners are on the tile grid and the next
  // piece's strip meets it end to end.
  const W = 5 * Math.SQRT2,
    D = 20 * Math.SQRT2;
  put('DiagUp', 'Under diagonal climb', 'Under gentle slopes, one layer down',
    grid([0, D].map((s) => [-W, W].map((d) => [-10 + (s + d) * Math.SQRT1_2, Math.max(0, (s * 5) / D - (s ? GAP : 0)), 10 - (s - d) * Math.SQRT1_2]))));
  return out;
}

// A layer lower and higher heights in two parts: see the top of the file.
const buildFits = (stock) => blocksOf(shapes(stock), stock);

// Under the climbing curves that start or end level (catalog.js climbShapes), the same way as the older ones. On their
// own, after every other block: new blocks go at the end of the block file.
function buildClimbFits() {
  return blocksOf(
    climbShapes().map(({ key, label, say, r, dir, rise, y }) => {
      const t = turn(r, (d, s) => y(s), GAP_TWIST, CUTS[r] ?? 36, { at: fixed }),
        c = turnCells(r);
      return {
        key, label: 'Under ' + label[0].toLowerCase() + label.slice(1), sub: 'Under climbing curves ' + say + ', one layer down',
        top: dir > 0 ? t : mirror(t), cells: dir > 0 ? c : mirrorCells(c), stepped: rise > 10,
        band: (x, z) => Math.abs(Math.hypot(r - dir * x, 10 - z) - r) < 7.1,
      };
    }),
  );
}

function blocksOf(list, stock) {
  const main = [],
    floors = [];
  for (const s of list) {
    const o = { cells: s.cells, stepped: s.stepped },
      road = new Set([...roadTiles(s.top, s.band), ...(s.stock ? cellsOf(stock.find((p) => p.name == s.stock).tiles) : [])]),
      add = (list, name, extra, more) => {
        const mesh = solid(s.top, { ...o, extra }),
          own = filled(mesh),
          free = new Set([...own].filter((c) => {
            const [x, y, z] = c.split(',').map(Number);
            return !road.has(x + ',' + (y - extra) + ',' + z);
          }));
        // On the ground a low slope leaves no tile free: it then claims its own, like a stock block under a stock slope.
        list.push({ name: 'RoadKitUnder' + name, label: s.label, tab: 'Blocks', sub: s.sub, surface: 'RoadKit', mesh, tiles: ranges(free.size ? free : own), ...more?.(free.size > 0) });
      };
    if (s.bank) add(main, s.key, 0);
    else {
      add(main, s.key, 1);
      add(floors, s.key + 'Floor', 0, (apart) => ({ label: s.label + ', on the floor', sub: s.sub.replace('one layer down', 'on the floor'), hidden: !apart, autoOnly: !apart }));
    }
  }
  return [...main, ...floors];
}

module.exports = { buildFits, buildClimbFits, shapes, GAP, GAP_TWIST };
