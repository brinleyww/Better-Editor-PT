// Auto deco's creatures: animals of our time, dinosaurs and beasts of legend, out of stock blocks on whole tiles.
// Loaded after tm_autodeco_builds.js: its make() goes on building everything else and comes here for a creature.
//
// An animal is put together as a good builder does it: from few big masses, each with only such faces as a stock block has
// (level, upright, 45 degrees, or 1 in 2) and with its corners on whole tiles. So blocks fill each mass exactly and its planes
// come out smooth. The masses are placed by hand for every kind and pose: ribcage, haunch, neck, skull, muzzle, thigh, shank.
// cover() lays the blocks: always the one that fills most of what still shows, never one that sticks out or shows its
// colour on another's surface. Boards for eyes, mane, antlers and tail are laid on by hand at the end.
//
// Rules for drawing one (BEAST_CHECK = true tells of most breaches):
// - the rim of a hipped cap is 8 or at least 12 long (9 to 11 gives saw teeth);
// - a slope of 1 in 2 needs a mass exactly 4 (or 8) thick; thinner ones have edges at 45 degrees only;
// - an upright edge between two slanting ones is at least 4 long, or there is none.
//
// make(kind, r, {pose, size}) takes what it is to be doing (POSES: walk, graze, drink, look, rest, alarm, stalk, roar ...);
// else r picks one. A kind that cannot do it does what comes nearest. Below size 0.65 a kind in YOUNG is a young one, drawn
// on its own (none is so far: at their size they came out as boxes on posts). Gives {kind, pose, parts, box, loose, afloat}.
//
// Every kind has its true size beside a house 25 high, its head included: sheep 5, cow 7, bear 8, horse 10, rhino 9, camel 12,
// stag 9 (and its antlers), elephant 15, mammoth 18, giraffe 24; dinosaurs 25 to 37 (longneck), dragon 30.
// The animals of our time are laid from blocks on half tiles and at 45 degrees (STONE, below); on whole tiles nothing that
// small can be drawn. Only who asks with {carved: true} gets them: he turns parts with B.turn and measures them with B.rock.
// Else, and with look.stock, elephant, mammoth and giraffe are drawn on whole tiles; the others are not made then: null (SMALL).
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  const B = root.TM.autodecoBuilds;
  const { abs, max, min, floor, ceil, round } = Math;
  const GREY = 1, WHITE = 2, SAND = 3, BLACK = 32, RED = 33, ORANGE = 34, YELLOW = 35, GREEN = 36, TEAL = 37, NAVY = 38, PURPLE = 39, BROWN = 40;
  const NO = root.TM_AUTODECO.stock;

  // ==== masses =======================================================================================================
  // A mass is {box: [x0, x1, y0, y1, z0, z1], in(x, y, z)}. Points asked for lie at quarters of a tile.
  const S = 0.03;
  // An outline [[a, b] ...] (any shape) drawn out along an axis from u to v: 'z' the side view (x, y), 'x' the front view
  // (z, y), 'y' the plan (x, z).
  function prism(axis, pts, u, v) {
    const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]);
    if (root.BEAST_CHECK) pts.forEach(([a, b], i) => { const [c, d] = pts[(i + 1) % pts.length], p = abs(c - a), q = abs(d - b); if (p && q && (![1, 2, 0.5].includes(p / q) || min(p, q) < 2)) console.log('slope', axis, [a, b], [c, d]); });
    const bx = [min(...X), max(...X)], by = [min(...Y), max(...Y)];
    const E = pts.map(([ax, ay], i) => {
      const [cx, cy] = pts[(i + 1) % pts.length];
      return [ax, ay, cx - ax, cy - ay, 1 / ((cx - ax) ** 2 + (cy - ay) ** 2 || 1)];
    });
    const flat = (x, y) => {
      let odd = false;
      for (const [ax, ay, ex, ey, q] of E) {
        const t = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) * q)), p = x - ax - ex * t, r = y - ay - ey * t;
        if (p * p + r * r < S * S) return true;
        if (ay > y != ay + ey > y && x < (ex * (y - ay)) / ey + ax) odd = !odd;
      }
      return odd;
    };
    if (axis == 'z') return { box: [...bx, ...by, u, v], in: (x, y, z) => z > u && z < v && flat(x, y) };
    if (axis == 'x') return { box: [u, v, ...by, ...bx], in: (x, y, z) => x > u && x < v && flat(z, y) };
    return { box: [...bx, u, v, ...by], in: (x, y, z) => y > u && y < v && flat(x, z) };
  }
  const box = (x0, x1, y0, y1, z0, z1) => ({ box: [x0, x1, y0, y1, z0, z1], in: (x, y, z) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1 });
  // A hipped cap on the face of a box, like a roof: h high, rising 1 in k. face: 0 x, 1 y, 2 z; way: 1 or -1; at: where the face
  // lies (a rim is 8 or at least 12 long, or 8 and more with one end open: between two hips a wedge has to fit); r: [a0, a1, b0, b1] its rim along the other two axes; open: rims (a0 a1 b0 b1 as 0..3) that stay upright.
  function cap(face, way, at, [a0, a1, b0, b1], { h = 2, k = 2, open = [] } = {}) {
    const [u, v] = [0, 1, 2].filter((i) => i != face), bb = [];
    (bb[2 * face] = way > 0 ? at : at - h), (bb[2 * face + 1] = way > 0 ? at + h : at);
    (bb[2 * u] = a0), (bb[2 * u + 1] = a1), (bb[2 * v] = b0), (bb[2 * v + 1] = b1);
    const o = [0, 1, 2, 3].map((i) => open.includes(i));
    if (root.BEAST_CHECK) for (const [l, n] of [[a1 - a0, o[0] + o[1]], [b1 - b0, o[2] + o[3]]]) if (n == 0 ? l != 8 && l < 12 : n == 1 && l < 8) console.log('cap', face, at, a0, a1, b0, b1, open);
    return { box: bb, in: (x, y, z) => {
      const p = [x, y, z], t = (p[face] - at) * way, a = p[u], b = p[v];
      if (t < 0 || t > h || a < a0 || a > a1 || b < b0 || b > b1) return false;
      const e = t * k - S;
      return (o[0] || a - a0 >= e) && (o[1] || a1 - a >= e) && (o[2] || b - b0 >= e) && (o[3] || b1 - b >= e);
    } };
  }
  const meet = (f, g) => ({ box: f.box.map((v, i) => (i % 2 ? min(v, g.box[i]) : max(v, g.box[i]))), in: (x, y, z) => f.in(x, y, z) && g.in(x, y, z) });
  const less = (f, g) => ({ box: f.box, in: (x, y, z) => f.in(x, y, z) && !g.in(x, y, z) });
  const flip = (f) => ({ box: [f.box[0], f.box[1], f.box[2], f.box[3], -f.box[5], -f.box[4]], in: (x, y, z) => f.in(x, y, -z) });

  // ==== covering =====================================================================================================
  let table = null;
  // The blocks, each with its half-tile cells, corners first so that a bad place shows at once.
  function pieces() {
    if (table) return table;
    const ids = [NO.Block, NO.HalfBlock, NO.QuarterBlock, NO.BlockSlopedUp, NO.BlockSlopedUpOuterCorner, NO.BlockSlopedDownOuterCorner];
    table = B.pieces().filter((p) => ids.includes(p.id) && !p.own).map((p) => {
      const mid = [0, 1, 2].map((i) => (p.lo[i] + p.hi[i]) - 0.5);
      // As rows along z, [x, y, z, length], the outermost first so that a bad place shows at once.
      const by = new Map();
      for (const [x, y, z] of p.pts) {
        const e = by.get(x + ',' + y);
        e ? ((e[3] = max(e[2] + e[3], z + 1) - min(e[2], z)), (e[2] = min(e[2], z))) : by.set(x + ',' + y, [x, y, z, 1]);
      }
      const far = (e) => abs(e[0] - mid[0]) + abs(e[1] - mid[1]);
      const m = [0, 1, 2].map((i) => p.verts.reduce((a, v) => a + v[i], 0) / p.verts.length), tips = p.verts.map((v) => v.map((a, i) => a * 0.94 + m[i] * 0.06));
      p.tips = [...tips, ...tips.flatMap((v, i) => tips.slice(i + 1).map((w) => v.map((a, j) => (a + w[j]) / 2)))];
      // The cells it only cuts into.
      const own = new Set(p.pts.map((e) => e.join())), cut = [];
      for (let x = p.lo[0] * 2; x < p.hi[0] * 2; x++) for (let y = p.lo[1] * 2; y < p.hi[1] * 2; y++) for (let z = p.lo[2] * 2; z < p.hi[2] * 2; z++) if (!own.has([x, y, z].join()) && p.planes.every(([a, b, c, d]) => a * (x / 2 + 0.25) + b * (y / 2 + 0.25) + c * (z / 2 + 0.25) <= d + 0.2)) cut.push([x, y, z]);
      p.cut = cut;
      // The cells it fills for good: one that its slope halves leaves the other half open.
      const sure = p.pts.filter((e) => p.planes.every(([a, b, c, d]) => a * (e[0] / 2 + 0.25) + b * (e[1] / 2 + 0.25) + c * (e[2] / 2 + 0.25) < d - 0.02));
      return { p, sure, rest: p.pts.filter((e) => !sure.includes(e)), pts: p.pts, rows: [...by.values()].sort((a, b) => far(b) - far(a)), r: [0, 1, 2].map((m) => [min(...p.pts.map((e) => e[m])), max(...p.pts.map((e) => e[m]))]) };
    });
    return table;
  }
  // list: [colour, mass] in order; a later mass owns the surface where it meets an earlier one.
  function cover(list, parts) {
    const lo = [0, 1, 2].map((i) => min(...list.map((e) => e[1].box[2 * i])) - 1), hi = [0, 1, 2].map((i) => max(...list.map((e) => e[1].box[2 * i + 1])) + 1);
    lo[1] = -1;
    const [nx, ny, nz] = [0, 1, 2].map((i) => (hi[i] - lo[i]) * 2), N = nx * ny * nz, sy = nz, sx = ny * nz;
    const own = new Uint8Array(N), each = (f, go) => {
      const b = f.box;
      for (let i = max(0, (b[0] - lo[0]) * 2); i < min(nx, (b[1] - lo[0]) * 2); i++) for (let j = max(2, (b[2] - lo[1]) * 2); j < min(ny, (b[3] - lo[1]) * 2); j++) for (let k = max(0, (b[4] - lo[2]) * 2); k < min(nz, (b[5] - lo[2]) * 2); k++)
        if (f.in(lo[0] + i / 2 + 0.25, lo[1] + j / 2 + 0.25, lo[2] + k / 2 + 0.25)) go(i * sx + j * sy + k);
    };
    for (const [c, f] of list) each(f, (q) => (own[q] = c));
    // What shows: a cell with air beside it.
    const need = new Uint8Array(N), full = new Uint8Array(N), half = new Uint8Array(N), face = new Uint8Array(N);
    const shows = (q) => own[q] && (!own[q + 1] || !own[q - 1] || !own[q + sy] || !own[q - sy] || !own[q + sx] || !own[q - sx]);
    const inside = (x, y, z) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const [c, { box: e, in: f }] = list[i];
        if (x > e[0] && x < e[1] && y > e[2] && y < e[3] && z > e[4] && z < e[5] && f(x, y, z)) return !!c;
      }
      return false;
    };
    for (let q = sx; q < N - sx; q++) if (shows(q)) {
      need[q] = 1;
      // A cell that a slope of the mass halves is done when a block halves it too; any other has to be filled whole.
      const x = lo[0] + floor(q / sx) / 2 + 0.25, y = lo[1] + (floor(q / sy) % ny) / 2 + 0.25, z = lo[2] + (q % nz) / 2 + 0.25;
      for (let i = 0; i < 8 && !half[q]; i++) if (!inside(x + (i & 1 ? 0.07 : -0.07), y + (i & 2 ? 0.07 : -0.07), z + (i & 4 ? 0.07 : -0.07))) half[q] = 1;
    }
    // The blocks as steps through this grid from a block's own place: {o: cells it fills, e: those it halves, R and L: its rows
    // along z, where each begins and how long it is, Q: the lines those lie in}. The same for every round.
    let laid = null;
    let bare = 0;
    const left = [];
    // Where no block fits (a line between two patches, a sliver where masses meet) the next round closes the ground of it.
    for (let turn = 0; turn < 5; turn++) {
      const todo = new Map();
      for (let q = 0; q < N; q++) (face[q] = shows(q) ? 1 : 0), need[q] && todo.set(own[q], (todo.get(own[q]) ?? 0) + 1);
      if (!todo.size) break;
      for (const color of todo.keys()) lay1(color);
      const gone = [];
      for (let q = 0; q < N; q++) if (need[q]) gone.push(q), (need[q] = 0), turn || left.push([lo[0] + floor(q / sx) / 2, lo[1] + (floor(q / sy) % ny) / 2, lo[2] + (q % nz) / 2, own[q]]);
      if (!turn) bare = gone.length;
      for (const q of gone) own[q] = 0;
      for (const q of gone) for (const d of [1, -1, sy, -sy, sx, -sx]) if (own[q + d] && !full[q + d]) need[q + d] = 1;
    }
    // What holds the shell together from within: whole blocks wherever nothing of them reaches the surface.
    const core = () => {
      const out = [], deep = (q) => own[q] && !full[q] && !shows(q);
      for (const { p } of pieces()) if (p.id == NO.Block) for (let x = 0; x < nx; x += 2) for (let y = 2; y < ny; y += 2) for (let z = 0; z < nz; z += 2) {
        const q = p.pts.map((e) => { const a = x + e[0], b = y + e[1], c = z + e[2]; return a < 0 || b < 2 || c < 0 || a >= nx || b >= ny || c >= nz ? -1 : a * sx + b * sy + c; });
        if (!q.every((e) => e >= 0 && deep(e))) continue;
        for (const e of q) full[e] = 1;
        out.push({ id: p.id, x: x / 2 + lo[0], y: y / 2 + lo[1], z: z / 2 + lo[2], rot: p.rot, axis: p.axis, color: own[q[0]] });
      }
      return out;
    };
    return { bare, left, core, inside: (x, y, z) => { const e = [x, y, z].map((v, i) => floor((v - lo[i]) * 2)); return e[0] >= 0 && e[1] >= 0 && e[2] >= 0 && e[0] < nx && e[1] < ny && e[2] < nz && !!own[e[0] * sx + e[1] * sy + e[2]]; } };
    function lay1(color) {
      const free = new Uint8Array(N);
      const bb = [1e9, 1e9, 1e9, -1, -1, -1];
      for (let q = 0; q < N; q++) {
        if (own[q] && (!face[q] || own[q] == color)) free[q] = 1;
        if (need[q] && own[q] == color) {
          const e = [floor(q / sx), floor(q / sy) % ny, q % nz];
          for (let m = 0; m < 3; m++) (bb[m] = min(bb[m], e[m])), (bb[m + 3] = max(bb[m + 3], e[m]));
        }
      }
      // Along z in runs: how many free cells follow each one, and how much shows up to it.
      const run = new Uint8Array(N + 1), sum = new Int32Array(N + 1), heap = [];
      for (let q = N - 1; q >= 0; q--) run[q] = free[q] ? min(250, (q % nz == nz - 1 ? 0 : run[q + 1]) + 1) : 0;
      for (let q = 0; q < N; q++) sum[q + 1] = sum[q] + need[q];
      // How much shows along each line in z, so that whole lines can be passed over.
      const first = new Int16Array(nx * ny).fill(9999), last = new Int16Array(nx * ny).fill(-1);
      for (let i = 0; i < first.length; i++) if (sum[(i + 1) * nz] > sum[i * nz]) for (let z = 0, q = i * nz; z < nz; z++) if (need[q + z]) (last[i] = z), first[i] > z && (first[i] = z);
      // Lines with anything to show in a rectangle of them: under[(i + 1) * (ny + 1) + j + 1] counts those before (i, j).
      const under = new Int32Array((nx + 1) * (ny + 1));
      for (let i = 0; i < nx; i++) for (let j = 0, row = 0; j < ny; j++) (row += last[i * ny + j] >= 0 ? 1 : 0), (under[(i + 1) * (ny + 1) + j + 1] = under[i * (ny + 1) + j + 1] + row);
      laid ??= pieces().map(({ p, sure, rest, rows, r }) => {
        const step = (e) => e[0] * sx + e[1] * sy + e[2];
        return { p, r, o: Int32Array.from(sure, step), e: Int32Array.from(rest, step), R: Int32Array.from(rows, step), L: Uint8Array.from(rows, (e) => e[3]), Q: Int32Array.from(new Set(rows.map((e) => e[0] * ny + e[1]))) };
      });
      const worth = (c) => {
        let g = 0;
        for (let i = 0; i < c.o.length; i++) g += need[c.q + c.o[i]];
        for (let i = 0; i < c.e.length; i++) g += need[c.q + c.e[i]] & half[c.q + c.e[i]];
        return g;
      };
      for (const { p, r, o, e, R, L, Q } of laid) {
        const n = R.length;
        const from = [0, 1, 2].map((m) => max(ceil((bb[m] - r[m][1]) / 2), ceil(-r[m][0] / 2))), to = [0, 1, 2].map((m) => min(floor((bb[m + 3] - r[m][0]) / 2), floor(([nx, ny, nz][m] - 1 - r[m][1]) / 2)));
        for (let x = from[0]; x <= to[0]; x++) for (let y = from[1]; y <= to[1]; y++) {
          const i0 = (2 * x + r[0][0]) * (ny + 1), i1 = (2 * x + r[0][1] + 1) * (ny + 1), j0 = 2 * y + r[1][0], j1 = 2 * y + r[1][1] + 1;
          if (under[i1 + j1] - under[i0 + j1] - under[i1 + j0] + under[i0 + j0] == 0) continue;
          let a = 9999, b = -1;
          for (let i = 0, w = 2 * (x * ny + y); i < Q.length; i++) {
            const q = w + Q[i];
            if (first[q] < a) a = first[q];
            if (last[q] > b) b = last[q];
          }
          if (b < 0) continue;
          const end = min(to[2], floor((b - r[2][0]) / 2)), begin = max(from[2], ceil((a - r[2][1]) / 2));
          for (let z = begin, q = 2 * (x * sx + y * sy + z); z <= end; z++, q += 2) {
          let i = 0;
          while (i < n && run[q + R[i]] >= L[i]) i++;
          if (i < n) {
            const skip = run[q + R[i]] >> 1; // up to there the same cell is in this row's way
            (z += skip), (q += 2 * skip);
            continue;
          }
          let g = 0;
          for (i = 0; i < n; i++) g += sum[q + R[i] + L[i]] - sum[q + R[i]];
          if (g > 0) heap.push({ p, o, e, q, x, y, z, g });
          }
        }
      }
      const lay = (c) => {
        for (const o of c.o) (need[c.q + o] = 0), (full[c.q + o] = 1);
        for (const o of c.e) if (half[c.q + o]) (need[c.q + o] = 0), (full[c.q + o] = 1);
        parts.push({ id: c.p.id, x: c.x + lo[0], y: c.y + lo[1], z: c.z + lo[2], rot: c.p.rot, axis: c.p.axis, color });
      };
      const fits = (c) => !c.p.cut.some((e) => {
        const q = c.q + e[0] * sx + e[1] * sy + e[2];
        return face[q] && own[q] != color;
      }) && c.p.tips.every((v) => inside(v[0] + c.x + lo[0], v[1] + c.y + lo[1], v[2] + c.z + lo[2]));
      // Buckets by worth: a block is only ever worth less once others lie.
      const bin = [];
      for (const c of heap) (bin[c.g] ??= []).push(c);
      for (let g = bin.length - 1; g > 0; g--) {
        const b = bin[g];
        for (let i = 0; b && i < b.length; i++) {
          const c = b[i], now = worth(c);
          if (now < g) {
            if (now > 0) (bin[now] ??= []).push(c);
            continue;
          }
          // The cells are half tiles: what they cannot tell, its corners and the middles of its edges do.
          if (fits(c)) lay(c);
        }
      }
    }
  }

  // Where two parts of different colours end in one plane, one over the other, in the open: there they would flicker.
  // (What B.planes finds, quicker: the masses tell what lies inside.)
  function clash(parts, inside) {
    const of = B.shapes(), full = new (root.TM.autodecoKeys?.KeySet ?? Set)(), at = new Map(), out = [], key = (x, y, z) => ((floor(x * 2) + 512) * 1024 + floor(y * 2) + 64) * 1024 + floor(z * 2) + 512;
    for (const p of parts) if (!p.thin) for (const [x, y, z] of of(p).pts) full.add(((x + 2 * p.x + 512) * 1024 + y + 2 * p.y + 64) * 1024 + z + 2 * p.z + 512);
    for (const p of parts) {
      const s = of(p), P = [p.x, p.y, p.z];
      // (What of a face does not depend on where the part is, is worked out once for its shape.)
      for (const { n, m, u, w, d, v, name } of (s.sides ??= s.planes.map((pl) => {
        const n = [pl[0], pl[1], pl[2]], m = [0, 1, 2].reduce((g, i) => (abs(n[i]) > abs(n[g]) + 1e-3 ? i : g), 0), [u, w] = [0, 1, 2].filter((i) => i != m);
        return { n, m, u, w, d: pl[3], v: s.verts.filter((v) => abs(n[0] * v[0] + n[1] * v[1] + n[2] * v[2] - pl[3]) < 0.02), name: n.map((q) => round(q * 50)).join() + '|' };
      }))) {
        const D = d + n[0] * P[0] + n[1] * P[1] + n[2] * P[2], b = [Infinity, -Infinity, Infinity, -Infinity];
        for (const q of v) {
          const U = q[u] + P[u], V = q[w] + P[w];
          if (U < b[0]) b[0] = U;
          if (U > b[1]) b[1] = U;
          if (V < b[2]) b[2] = V;
          if (V > b[3]) b[3] = V;
        }
        const e = { p, s, n, m, u, w, D, b };
        for (const t of [-1, 0, 1]) for (const f of at.get(name + (round(D * 20) + t)) ?? []) {
          if (f.p.color == p.color || abs(f.D - D) > 0.03) continue;
          const a0 = max(e.b[0], f.b[0]), a1 = min(e.b[1], f.b[1]), b0 = max(e.b[2], f.b[2]), b1 = min(e.b[3], f.b[3]);
          if (a1 - a0 < 0.05 || b1 - b0 < 0.05) continue;
          const na = ceil((a1 - a0) * 2.5), nb = ceil((b1 - b0) * 2.5), on = (g, o) => g.s.planes.every(([a, b, c, d]) => a * (o[0] - g.p.x) + b * (o[1] - g.p.y) + c * (o[2] - g.p.z) < d + 0.03);
          let hit = false;
          for (let i = 0; i < na && !hit; i++) for (let j = 0; j < nb && !hit; j++) {
            const o = [0, 0, 0];
            (o[u] = a0 + ((i + 0.5) * (a1 - a0)) / na), (o[w] = b0 + ((j + 0.5) * (b1 - b0)) / nb), (o[m] = (D - n[u] * o[u] - n[w] * o[w]) / n[m]);
            if (!on(e, o) || !on(f, o)) continue;
            const q = o.map((v, h) => v + n[h] * 0.12);
            if (q[1] > 0 && !inside(...q) && !full.has(key(...q))) hit = true;
          }
          if (hit) out.push({ parts: [f.p, p] });
        }
        const k = name + round(D * 20);
        at.has(k) ? at.get(k).push(e) : at.set(k, [e]);
      }
    }
    return out;
  }

  // ==== the builder's hands ==========================================================================================
  function hand() {
    const list = [], parts = [];
    const k = {
      list, parts,
      add: (c, ...f) => (f.forEach((g) => list.push([c, g])), k),
      both: (c, ...f) => (f.forEach((g) => list.push([c, g], [c, flip(g)])), k),
      // Cut away what is there so far.
      cut: (...f) => k.add(0, ...f),
      // A mass by its side view, from z = -w to w.
      side: (c, pts, w) => k.add(c, prism('z', pts, -w, w)),
      // The same standing from z = a to b on both sides.
      pair: (c, pts, a, b) => k.both(c, prism('z', pts, a, b)),
      // A rounded trunk: 2w + 4 wide, its sides swelling out of the core over four tiles all round, its back and belly ridges.
      barrel(c, x0, x1, y0, y1, w = 2, { top = true, bottom = true, open = [], cut = [0, 0, 0, 0] } = {}) {
        const [a, b, d, e] = cut; // corners of the side view cut off: back low, front low, front high, back high
        const pts = [[x0 + a, y0], [x1 - b, y0], [x1, y0 + b], [x1, y1 - d], [x1 - d, y1], [x0 + e, y1], [x0, y1 - e], [x0, y0 + a]].filter((p, i, l) => p.join() != l[(i + 1) % l.length].join());
        k.side(c, pts, w);
        for (const s of [1, -1]) k.add(c, cap(2, s, s * w, [x0, x1, y0, y1], { open }));
        const lid = (y, way) => (w == 2 ? prism('x', [[-2, y], [2, y], [0, y + 2 * way]], x0 + (way > 0 ? e : a), x1 - (way > 0 ? d : b)) : cap(1, way, y, [x0, x1, -w, w], {}));
        if (top) k.add(c, lid(y1, 1));
        if (bottom) k.add(c, lid(y0, -1));
        return k;
      },
      // A boulder: a box whose faces swell out in hipped caps: f ahead, b behind, t top, u under, s sides.
      rock(c, x0, x1, y0, y1, w, faces = 'fbtus', o = {}) {
        k.add(c, box(x0, x1, y0, y1, -w, w));
        for (const f of faces) k.add(c, ...(f == 's' ? [1, -1].map((s) => cap(2, s, s * w, [x0, x1, y0, y1], o.s)) : [f == 'f' ? cap(0, 1, x1, [y0, y1, -w, w], o.f) : f == 'b' ? cap(0, -1, x0, [y0, y1, -w, w], o.b) : f == 't' ? cap(1, 1, y1, [x0, x1, -w, w], o.t) : cap(1, -1, y0, [x0, x1, -w, w], o.u)]));
        return k;
      },
      // A mass by its plan, from y = u to v; by its front view, from x = u to v.
      plan: (c, pts, u, v) => k.add(c, prism('y', pts, u, v)),
      front: (c, pts, u, v) => k.add(c, prism('x', pts, u, v)),
      // The same on both sides.
      plan2: (c, pts, u, v) => k.both(c, prism('y', pts, u, v)),
      front2: (c, pts, u, v) => k.both(c, prism('x', pts, u, v)),
      // A mane or comb of boards along an edge [[x, y] ...] of the side view, listed from its low end up; it stands out on the
      // left (way -1) or right (1) of it.
      crest(c, pts, way = -1, z = 0) {
        for (let i = 0; i + 1 < pts.length; i++) {
          const [[a, b], [d, e]] = [pts[i], pts[i + 1]], w = abs(d - a), h = e - b, s = d > a ? 1 : -1;
          if (h >= 2 * w) for (let n = 0; n < h - 1; n += 2) k.bar(c, 1, 2, (w ? a + (s * n) / 2 : a) - (way > 0 ? 1 : 0) + (w ? 0 : way), min(b + n, max(b, e - 3)), z);
          else if (h == w) for (let n = 0; n < h; n++) k.bar(c, 1, 2, a + s * n - (s < 0 ? 1 : 0), b + n - 2, z);
          else for (let n = 0; n < w - 1; n += 2) k.bar(c, 0, 2, s > 0 ? min(a + n, d - 2) : max(a - n - 4, d - 2), b + n / 2 + 1 - (h ? 0 : 1), z);
        }
        return k;
      },
      // A quarter of a ring in the front view at x, on both sides: from z out to z + 4, y up to y + 4; (cz, cy) its full corner.
      bend: (c, x, y, z, cz, cy) => k.put(c, 'BlockInnerCorner', [x, y, z], [1, 4, 4], [[0, cy, cz]], [[0, 1 - cy, 1 - cz]]).put(c, 'BlockInnerCorner', [x, y, -z - 4], [1, 4, 4], [[0, cy, 1 - cz]], [[0, 1 - cy, cz]]),
      // An upright post a tile square of two crossed boards, on both sides or (z = 0) in the middle.
      post(c, x, y, z) {
        k.bar(c, 1, 2, x, y, z).bar(c, 1, 0, x, y, z);
        if (z) k.bar(c, 1, 2, x, y, -z).bar(c, 1, 0, x, y, -z - 1);
        return k;
      },
      // A plate by its side view, from z = a to b on both sides (as pair); one that faces ahead, by its front view [[z, y] ...].
      sail: (c, pts, a, b) => k.both(c, prism('x', pts, a, b)),
      // A limb by its edges: [[y, left, right] ...] from the top down, standing from z = a to b; side 1, -1, or 0 for both.
      limb(c, edges, a, b, side = 0) {
        const f = prism('z', [...edges.map((e) => [e[2], e[0]]), ...[...edges].reverse().map((e) => [e[1], e[0]])], a, b);
        if (side >= 0) k.add(c, f);
        if (side <= 0) k.add(c, flip(f));
        return k;
      },
      // A slim leg by its edges [[y, back, front] ...] from the top down, down to where it is 2 wide; from there a shank goes to
      // the ground and stands on a hoof of its own colour (another one would lie in one plane with it). Three thick (z a to a + 3) above, two below.
      leg(c, e, s, a = 1, low = c) {
        // (e.in: another outline for the plate on its inner side.)
        const [y0, p, q] = e[e.length - 1], n = e.findLastIndex((t) => t[2] - t[1] == 4), [h, l, m] = e[n];
        k.limb(c, e, a + 1, a + 3, s).limb(low, [[y0, p, q], [2, p, q], [0, p, p]], a + 1, a + 3, s);
        k.limb(c, e.in ?? [...e.slice(0, n + 1), [h - 2, l + 2, m - 2]], a, a + 1, s);
        for (const z of s > 0 ? [a + 1, a + 2] : [-a - 2, -a - 3]) k.put(low, 'QuarterBlock', [p, 0, z], [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]]);
        return k;
      },
      // A single block that fills the box dims from its low corner on; has, lacks: corners (0 or 1 each) that tell its turn.
      put(c, name, [x, y, z], dims, has, lacks) {
        const p = B.solid(name, dims, has, lacks);
        parts.push({ id: p.id, x: round(x - p.lo[0]), y: round(y - p.lo[1]), z: round(z - p.lo[2]), rot: p.rot, axis: p.axis, color: c });
        return k;
      },
      // A claw: a square of 4 with a quarter circle cut out of it, a tile thick, standing in the side view at z. (cx, cy): which
      // corner is full.
      claw: (c, x, y, z, cx, cy) => k.put(c, 'BlockInnerCorner', [x, y, z], [4, 4, 1], [[cx, cy, 0]], [[1 - cx, 1 - cy, 0]]),
      // A quarter of a disc 4 round, a tile thick: (cx, cy) its square corner. In the side view at z, or facing ahead at x.
      quad: (c, x, y, z, cx, cy) => k.put(c, 'BlockOuterCorner', [x, y, z], [4, 4, 1], [[cx, cy, 0]], [[1 - cx, 1 - cy, 0]]),
      quadX: (c, x, y, z, cz, cy) => k.put(c, 'BlockOuterCorner', [x, y, z], [1, 4, 4], [[0, cy, cz]], [[0, 1 - cy, 1 - cz]]),
      // A panel [a0, a1] by [y0, y1] with round corners (those of 0 low near, 1 low far, 2 high far, 3 high near that are
      // listed), n thick from layer at on, on both sides. a runs along x (way 2, it stands at z = at) or, for a panel that
      // faces ahead (way 0, it stands at x = at), along z. 4, 8, 12 or more wide.
      panel(c, a0, a1, y0, y1, at, n, corners = [0, 1, 2, 3], way = 2) {
        const C = [[0, 0], [1, 0], [1, 1], [0, 1]], sq = corners.map((i) => [C[i][0] ? a1 - 4 : a0, C[i][1] ? y1 - 4 : y0]);
        const slab = (a, b, d, e) => (way ? box(a, b, d, e, at, at + n) : box(at, at + n, d, e, a, b));
        let f = slab(a0, a1, y0, y1);
        for (const [a, b] of sq) f = less(f, slab(a, a + 4, b, b + 4));
        k.both(c, f);
        corners.forEach((i, j) => {
          const [a, b] = sq[j], p = 1 - C[i][0], q = 1 - C[i][1];
          for (let m = at; m < at + n; m++) way ? (k.quad(c, a, b, m, p, q), k.quad(c, a, b, -m - 1, p, q)) : (k.quadX(c, m, b, a, p, q), k.quadX(c, m, b, -a - 4, 1 - p, q));
        });
        return k;
      },
      // A board 4 long, 1 wide and 0.4 thick. long, thin: axes (0 x, 1 y, 2 z); (x, y, z) its low corner, its middle on the
      // whole tile across the thin side.
      bar(c, long, thin, x, y, z) {
        const p = B.solid('BlockBridge', [0, 1, 2].map((i) => (i == long ? 4 : i == thin ? 0.392 : 1)));
        const at = [x, y, z].map((v, i) => round((i != thin ? v : v - 0.196) - p.lo[i]));
        parts.push({ id: p.id, x: at[0], y: at[1], z: at[2], rot: p.rot, axis: p.axis, color: c, thin: true });
        return k;
      },
      // One of our round posts, 0.4 thick, 1 or 4 long, along an axis from (x, y, z) on, that being its middle line; half steps
      // are fine. Its blue cap is where it grows from: behind, below, at the middle of the animal. pale: cream like bone, else dark wood. Only where parts of ours are welcome (k.own).
      rod(pale, long, len, x, y, z) {
        if (!k.own) return k;
        const id = (pale ? 1414 : 1857) + (len == 4 ? 1 : 0), low = long != 2 || z >= 0, p = B.pieces().find((q) => q.id == id && (abs(q.lo[long]) > 0.5) == low && abs(q.hi[long] - q.lo[long] - len) < 0.01 && [0, 1, 2].every((i) => i == long || abs(q.lo[i] + q.hi[i]) < 0.01)), at = [x, y, z].map((v, i) => (i == long ? v - p.lo[i] : v));
        parts.push({ id, x: at[0], y: at[1], z: at[2], rot: p.rot, axis: p.axis, color: 1, thin: true });
        return k;
      },
      bars(c, long, thin, list1) {
        for (const e of list1) k.bar(c, long, thin, ...e);
        return k;
      },
    };
    // The same hands in a turned place, for heads: (ox, oy) is their origin, u runs ahead and v up; turn 1: hanging straight down,
    // so u runs down and v ahead.
    k.frame = (ox, oy, turn = 0) => {
      const P = (l) => l.map(([u, v]) => (turn ? [ox + v, oy - u] : [ox + u, oy + v])), C = (l) => l.map(([u, v, z]) => (turn ? [v, 1 - u, z] : [u, v, z]));
      const f = {
        P,
        side: (c, l, w) => (k.side(c, P(l), w), f),
        pair: (c, l, a, b) => (k.pair(c, P(l), a, b), f),
        put: (c, name, [u, v, z], [a, b, d], has, lacks) => (turn ? k.put(c, name, [ox + v, oy - u - a, z], [b, a, d], C(has), C(lacks)) : k.put(c, name, [ox + u, oy + v, z], [a, b, d], has, lacks), f),
        // Claws: standing in the side view at z, or facing ahead at u; c.. the full corner.
        claw: (c, u, v, z, cu, cv) => f.put(c, 'BlockInnerCorner', [u, v, z], [4, 4, 1], [[cu, cv, 0]], [[1 - cu, 1 - cv, 0]]),
        clawX: (c, u, v, z, cv, cz) => f.put(c, 'BlockInnerCorner', [u, v, z], [1, 4, 4], [[0, cv, cz]], [[0, 1 - cv, 1 - cz]]),
        // long, thin: 0 ahead, 1 up, 2 across. The low corner (u, v, z), 1 or 4 long.
        bar(c, long, thin, u, v, z) {
          const m = turn ? [1, 0, 2] : [0, 1, 2], a = long == 0 ? 4 : thin == 0 ? 0 : 1;
          turn ? k.bar(c, m[long], m[thin], ox + v, oy - u - a, z) : k.bar(c, long, thin, ox + u, oy + v, z);
          return f;
        },
      };
      return f;
    };
    // A giraffe's coat: patches let into the hide between light lines a tile wide. A field a tile deep is cut into both sides
    // (z: how far out they stand) and filled with hexagons, 8 by 4 (or 4 by 8 when tall), in a honeycomb that is slid about
    // until it fills the field well; what is left takes smaller ones.
    k.patches = (c, outline, z, tall, r, proud = false) => {
      const o = prism('z', outline, 0, 1), X = outline.map((p) => p[0]), Y = outline.map((p) => p[1]), [B1, B2, D1, D2] = [min(...X), max(...X), min(...Y), max(...Y)], ok = new Map();
      proud ? z++ : k.both(0, prism('z', outline, z - 1, z));
      const inn = (l) => {
        const key = l.join();
        if (!ok.has(key)) {
          const m = [0, 1].map((i) => l.reduce((a, p) => a + p[i], 0) / l.length), q = l.map((p) => p.map((v, i) => v * 0.96 + m[i] * 0.04));
          ok.set(key, [...q, ...q.map((p, i) => p.map((v, j) => (v + q[(i + 1) % q.length][j]) / 2))].every(([x, y]) => o.in(x, y, 0.5)));
        }
        return ok.get(key);
      };
      // A shape on a 8 by 4 field, set down at (x, y); f turns it over.
      const at = (l, x, y) => l.map(([u, v]) => (tall ? [x + v, y + u] : [x + u, y + v]));
      const HEX = [[2, 0], [6, 0], [8, 2], [6, 4], [2, 4], [0, 2]], cut = (...n) => HEX.filter((_, i) => !n.includes(i)), SQ = cut(2, 5);
      const SMALL = [HEX, cut(2), cut(5), SQ, ...[0, 1, 2, 3].map((w) => SQ.filter((_, i) => i != w)), [[2, 0], [6, 0], [4, 2]], [[2, 4], [6, 4], [4, 2]], [[2, 0], [2, 4], [4, 2]], [[4, 0], [4, 4], [2, 2]]], AREA = [24, 20, 20, 16, 8, 8, 8, 8, 4, 4, 4, 4];
      const lay = (ox, oy) => {
        const out = [];
        let v = 0;
        for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
          const [x, y] = tall ? [ox + 5 * i, oy + 7 * j + (i & 1 ? 3 : 0)] : [ox + 7 * i, oy + 5 * j + (i & 1 ? 2 : 0)];
          if (x < B1 - 8 || x > B2 || y < D1 - 8 || y > D2) continue;
          const hit = SMALL.findIndex((t, n) => n < 8 && inn(at(t, x, y)));
          if (hit >= 0) out.push(at(SMALL[hit], x, y)), (v += AREA[hit]);
        }
        return { out, v };
      };
      const all = [];
      for (let i = 0; i < (tall ? 10 : 14); i++) for (let j = 0; j < (tall ? 14 : 10); j++) all.push(lay(X[0] + i, Y[0] + j));
      all.sort((p, q) => q.v - p.v);
      const best = all.filter((e) => e.v > all[0].v * 0.93), take = [...(best[floor(r() * best.length * 0.999)]?.out ?? [])];
      const apart = (p, q) => [p, q].some((a, w) => a.some(([x, y], i) => {
        const [u, v] = a[(i + 1) % a.length], l = Math.hypot(u - x, v - y), n = [(v - y) / l, (x - u) / l], side = (g) => (g[0] - x) * n[0] + (g[1] - y) * n[1], way = a.reduce((g, e) => g + side(e), 0) > 0 ? -1 : 1;
        return (w ? p : q).every((g) => side(g) * way > 0.68);
      }));
      SMALL.forEach((t) => {
        for (let x = B1 - 6; x < B2; x++) for (let y = D1 - 6; y < D2; y++) {
          const p = at(t, x, y);
          if (inn(p) && take.every((q) => apart(p, q))) take.push(p);
        }
      });
      for (const p of take) k.both(c, prism('z', p, z - 1, z));
      return k;
    };
    return k;
  }

  const ALL = {}, POSES = {}, YOUNG = {};
  // ==== what several share ===========================================================================================
  // A slim shank from the ground up to y = h, x to x + 1, from z outwards on side s: an angle of two boards.
  const shank = (k, c, x, s, h = 4, z = 1, way = -1) => {
    for (let y = h - 4; y > -4; y -= 4) k.bar(c, 1, 2, x, max(0, y), s * z).bar(c, 1, 0, way > 0 ? x + 1 : x, max(0, y), s > 0 ? z : -z - 1);
  };
  // Six-sided: a trunk 4 wide from x0 to x1, its belly's edge at y0, its back's at y1, upright flanks in between.
  const hex = (k, c, x0, x1, y0, y1) => k.front(c, [[-2, y0 + 2], [0, y0], [2, y0 + 2], [2, y1 - 2], [0, y1], [-2, y1 - 2]], x0, x1);
  // A hoofed animal of a slender build, 4 wide. o: b, f: rear and front of the trunk, y0, y1: belly and back, C coat.
  // Thigh and shoulder narrow down to hock and knee at y1 - 6, where the shanks begin.
  function hoofed(k, r, pose, { b, f, y0, y1, C, D = C, T = C, rump = T, breast = T, M = C, splay = false, t = y1 - 2 }) {
    const m = r() < 0.5 ? 1 : -1, low = t - 4;
    const leg = (q, x, way) => {
      // way: 1 the leg stands at the front of its muscle, -1 at its rear; x: the outer edge there.
      const s = q * m;
      k.put(M, 'HalfBlock', [way > 0 ? x - 4 : x, low, s > 0 ? 1 : -2], [4, 4, 1], [[0, 1, 0], [1, 1, 0], [way > 0 ? 1 : 0, 0, 0]], [[way > 0 ? 0 : 1, 0, 0]]);
      shank(k, D, way > 0 ? x - 1 : x, s, D == M && !(low % 4) ? low + 1 : D == M ? 4 * ceil(low / 4) : low, 1, way);
    };
    hex(k, T, b, f, y0, y1);
    k.side(rump, [[b, y1 - 4], [b - 2, y1 - 2], [b, y1]], 1);
    if (breast) k.side(breast, [[f, y1 - 5], [f + 2, y1 - 3], [f, y1 - 1]], 1);
    if (splay) leg(1, f + 3, 1), leg(-1, f - 3, -1), leg(1, b - 1, -1), leg(-1, b + 1, -1);
    else if (pose == 'walk') leg(1, f + 1, 1), leg(-1, f - 3, -1), leg(1, b - 1, -1), leg(-1, b + 2, 1);
    else leg(1, f + (pose == 'drink' ? 1 : 0), 1), leg(-1, f - (pose == 'graze' ? 2 : pose == 'drink' ? -1 : 0), 1), leg(1, b - 1, -1), leg(-1, b + (pose == 'alarm' ? -1 : 1), -1);
  }
  // The head of such an animal, 2 wide: 45 degrees down with its jaw level, or (hang) hanging from a low neck, its face
  // upright; (x, y) the corner between throat and jaw, or under it. Ears as one board across the poll, eyes, a dark nose.
  function face(k, C, x, y, { hang = false, ear = true, dark = 0 } = {}) {
    k.side(C, hang ? [[x + 2, y], [x + 4, y], [x + 4, y + 4], [x + 2, y + 6], [x, y + 4], [x, y + 2]] : [[x, y], [x + 4, y], [x, y + 4], [x - 2, y + 2]], 1);
    if (hang) for (const z of [-1, 1]) k.bar(C, 1, 2, x + 2, y, z).bar(C, 1, 2, x + 3, y, z).bar(C, 1, 0, x + 4, y, min(z, 0));
    for (const s of [1, -1]) k.rod(dark, 0, 1, hang ? x + 2 : x, hang ? y + 4 : y + 2, s);
    for (const z of [-1, 0]) k.rod(0, 2, 1, x + 3.5, y + 0.5, z);
    if (ear) hang ? k.bar(C, 2, 0, x + 2, y + 5, -2) : k.bar(C, 2, 1, x - 1, y + 3, -2);
  }
  // The body of a heavy animal, 2 w wide and eight-sided: b, f its ends, y0, y1 belly and back, its rump and breast rounded
  // off, over it an arch 2 high from a0 to a1.
  function drum(k, C, b, f, y0, y1, { w = 4, arch = null, belly = C } = {}) {
    const v = w - 2;
    k.front(C, [[-w, y0 + 2], [w, y0 + 2], [w, y1 - 2], [v, y1], [-v, y1], [-w, y1 - 2]], b, f).front(belly, [[-w, y0 + 2], [-v, y0], [v, y0], [w, y0 + 2]], b, f);
    k.plan(C, [[b, -w], [b - 2, -v], [b - 2, v], [b, w]], y0 + 2, y1 - 2).side(C, [[b, y0], [b - 2, y0 + 2], [b - 2, y1 - 2], [b, y1]], v);
    k.plan(C, [[f, -w], [f + 2, -v], [f + 2, v], [f, w]], y0 + 2, y1 - 2).side(C, [[f, y0], [f + 2, y0 + 2], [f + 2, y1 - 2], [f, y1]], v);
    if (arch) k.side(C, [[arch[0], y1], [arch[0] + 4, y1 + 2], [arch[1] - 4, y1 + 2], [arch[1], y1]], 2);
  }
  // A pillar of a leg, 4 long and 2 thick, straight down where it is, or as far ahead or behind as step says. x: its rear edge.
  function pillar(k, C, x, t, step, s, z = 2) {
    k.limb(C, [[t + 2, x + step, x + 4 + step], [0, x + step, x + 4 + step]], z, z + 2, s);
  }
  // All four, for a pose. f, h: the rear edges of fore and hind legs.
  function pillars(k, r, pose, C, f, h, t, z = 2) {
    const m = r() < 0.5 ? 1 : -1, go = pose == 'walk';
    pillar(k, C, f, t, go || pose == 'drink' ? 1 : 0, m, z), pillar(k, C, f - (go ? 1 : 0), t, pose == 'drink' || pose == 'alarm' ? 1 : 0, -m, z);
    pillar(k, C, h, t, go ? -1 : 0, m, z), pillar(k, C, h, t, go ? 0 : 1, -m, z);
  }
  // Eyes on both sides at z, one long.
  const eye = (k, x, y, z, pale = 0) => { for (const s of [1, -1]) k.rod(pale, 0, 1, x, y, z * s); };

  // ==== giraffe ======================================================================================================
  // At its true size no block is small enough for its patches, they came out as a blanket: a plain coat, mane and tail dark.
  POSES.giraffe = ['look', 'walk', 'graze', 'drink', 'rest'];
  ALL.giraffe = (k, r, pose) => {
    const [C] = r.pick([[SAND], [SAND], [ORANGE]]), P = C, M = BROWN, rest = pose == 'rest', dip = pose == 'graze' || pose == 'drink', go = pose == 'walk', d = rest ? -8 : 0;
    const b = -6 - r.int(0, 1), f = 4, low = 6 + d, o = { b, f, y0: 6, y1: 14, C, t: 8, splay: pose == 'drink' };
    if (!rest) hoofed(k, r, pose, { ...o, T: P });
    else {
      hex(k, P, b, f, low, 14 + d);
      k.side(P, [[b, 2], [b - 2, 4], [b, 6]], 1).side(P, [[f, 1], [f + 2, 3], [f, 5]], 1);
      for (const s of [1, -1]) {
        k.limb(C, [[3, b + 2, b + 2], [1, b, b + 4]], 2, 3, s);
        for (const [x, n] of [[b, 2], [b + 3, 2], [f - 1, 2]]) k.bar(C, 0, 2, x, 0, 3 * s).bar(C, 0, 1, x, 1, s > 0 ? 2 : -3).bar(C, 0, 2, x, 0, 2 * s);
      }
    }
    // The withers stand higher than the rump.
    if (dip) {
      k.side(P, [[0, 12], [2, 14], [4, 14], [12, 6], [10, 4]].filter((p) => p[0] != 2 && p[0] != 0).concat([[2, 12]]), 1).crest(M, [[12, 6], [5, 13]], 1);
      face(k, C, 10, 0, { hang: true });
    } else {
      const q = go ? 2 : 0, x = 4 + q, top = 22 + d;
      k.side(P, [[-2, 12], [3 + q, 17 + q], [6 + q, 14 + q], [1, 9]].map(([a, b]) => [a, b + d]), 1).crest(M, [[0, 14 + d], [3 + q, 17 + q + d]]);
      for (const s of [1, -1]) for (const u of [0, 1]) for (let y = top - 4; y > (go ? 13 : 9) + d; y -= 4) k.bar(P, 1, 2, x + u, y, s).bar(P, 1, 0, x + 2 * u, y, s > 0 ? 0 : -1);
      for (const y of go ? [top - 4] : [top - 4, top - 7]) k.bar(M, 1, 2, x - 1, y, 0);
      face(k, C, x + 2, 20 + d);
      for (const z of [0.5, -0.5]) k.rod(0, 1, 1, x + 1.5, 23 + d, z);
    }
    if (!rest) k.bar(P, 1, 0, b - 2, 8, 0).bar(M, 1, 0, b - 2, 4, 0).bar(M, 1, 2, b - 2, 4, 0);
  };

  // ==== elephant =====================================================================================================
  POSES.elephant = ['walk', 'look', 'graze', 'drink', 'alarm'];
  ALL.elephant = (k, r, pose) => {
    const G = GREY, up = pose == 'alarm', sip = pose == 'drink', b = -7 - r.int(0, 1);
    drum(k, G, b, 4, 5, 14, { arch: [b, 6] });
    pillars(k, r, pose, G, 1, b, 6);
    // Head: a dome, the forehead falling to the trunk; cheeks.
    const Y = sip ? -2 : up ? 2 : 0, U = (l) => l.map(([p, q]) => [p, q + Y]);
    k.side(G, U([[4, 8], [10, 8], [12, 10], [12, 12], [8, 16], [4, 16]]), 2).pair(G, U([[4, 9], [10, 9], [10, 11], [6, 15], [4, 15]]), 2, 3);
    eye(k, 8, 12 + Y, 3);
    // Trunk: a shaft of boards, curled at the end.
    const shaft = (y) => { for (const z of [-1, 1]) k.bar(G, 1, 2, 10, y, z).bar(G, 1, 2, 11, y, z); for (const z of [-1, 0]) k.bar(G, 1, 0, 10, y, z).bar(G, 1, 0, 12, y, z); };
    const hook = (x, y, cx, cy) => { for (const z of [-1, 0]) k.claw(G, x, y, z, cx, cy); };
    if (up) k.side(G, [[9, 11], [11, 11], [16, 16], [16, 18], [15, 19], [9, 13]], 1);
    else { for (let y = 6 + Y; y > 1; y -= 4) shaft(y); shaft(sip ? 1 : 2); hook(sip ? 10 : 10, 0, 0, 0); }
    // Tusks, ears, tail.
    for (const z of [2, -3]) k.claw(WHITE, 11, 7 + Y, z, 0, 0);
    if (up) k.sail(G, U([[3, 8], [3, 16], [9, 16], [9, 12], [5, 8]]), 5, 6);
    else k.pair(G, U([[1, 11], [1, 15], [6, 15], [6, 11], [4, 9], [3, 9]]).map(([p, q]) => [p == 1 ? 2 : p == 3 ? 4 : p, q]), 4, 5).pair(G, U([[4, 11], [6, 11], [6, 15], [4, 15]]), 3, 4);
    k.bar(G, 1, 0, b - 2, 7, 0).bar(BLACK, 1, 0, b - 2, 3, 0);
  };

  // ==== stag =========================================================================================================
  POSES.stag = ['look', 'walk', 'graze', 'drink', 'rest', 'alarm'];

  // ==== horse ========================================================================================================
  POSES.horse = ['walk', 'graze', 'look', 'drink', 'rest', 'alarm'];

  // ==== camel ========================================================================================================
  POSES.camel = ['walk', 'look', 'graze', 'drink', 'rest'];

  // ==== bear =========================================================================================================
  POSES.bear = ['walk', 'look'];

  // ==== mammoth ======================================================================================================
  POSES.mammoth = ['walk', 'look', 'graze', 'drink', 'alarm'];
  ALL.mammoth = (k, r, pose) => {
    const C = r.pick([[BROWN], [ORANGE]])[0], up = pose == 'alarm', eat = pose == 'graze' || pose == 'drink', b = -7 - r.int(0, 1), Y = eat ? -2 : up ? 1 : 0, U = (l) => l.map(([p, q]) => [p, q + Y]);
    // Highest at the shoulders, the back falling to the tail, the wool low on its belly.
    drum(k, C, b, 4, 4, 13);
    k.side(C, [[b, 13], [b + 2, 13], [b + 8, 16], [5, 16], [8, 13]], 2);
    pillars(k, r, pose, C, 1, b, 6);
    k.side(C, U([[4, 7], [10, 7], [12, 9], [12, 12], [6, 18], [4, 18], [2, 16], [2, 9]]), 2).pair(C, U([[4, 8], [10, 8], [10, 11], [6, 15], [4, 15]]), 2, 3);
    eye(k, 8, 12 + Y, 3, C == BROWN ? 1 : 0);
    const shaft = (y) => { for (const z of [-1, 1]) k.bar(C, 1, 2, 10, y, z).bar(C, 1, 2, 11, y, z); for (const z of [-1, 0]) k.bar(C, 1, 0, 10, y, z).bar(C, 1, 0, 12, y, z); };
    if (up) k.side(C, [[9, 10], [11, 10], [16, 15], [16, 17], [15, 18], [9, 12]], 1);
    else for (const y of [5 + Y, 2]) shaft(y);
    if (!up) for (const z of [-1, 0]) k.claw(C, 10, 0, z, 0, 0);
    // Tusks: long, down and ahead, then up.
    for (const z of [2, -3]) k.claw(WHITE, 11, 5 + Y, z, 0, 0).claw(WHITE, 13, 5 + Y, z, 1, 0);
    k.pair(C, U([[2, 11], [2, 15], [6, 15], [6, 11], [4, 9]]), 4, 5).pair(C, U([[4, 11], [6, 11], [6, 15], [4, 15]]), 3, 4);
    k.bar(C, 1, 0, b - 2, 6, 0).bar(BLACK, 1, 0, b - 2, 2, 0);
  };

  // ==== rhino ========================================================================================================
  POSES.rhino = ['walk', 'look', 'graze', 'drink', 'alarm'];

  // ==== hunters on two legs ==========================================================================================
  // A leg: thigh, shank back to the hock, the foot ahead of it; x: where it stands under the hip.
  function hindLeg(k, C, x, s, claw = WHITE) {
    k.limb(C, [[18, -6, 2], [14, -6, 2], [10, -2, 2], [8, -2, 2], [4, -6, -2], [2, -6, -2], [0, -6, -2]].map(([y, a, b]) => [y, a + x, b + x]), 3, 5, s);
    k.limb(C, [[1, x - 3, x + 1], [0, x - 3, x + 1]], 2, 6, s);
    for (const z of s > 0 ? [2, 4] : [-3, -5]) k.put(claw, 'QuarterBlock', [x - 1, 0, z], [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]]);
  }
  // The skull, 12 long and 8 high with the jaw, shut or wide open; long: the narrow snout of a fisher.
  function jaws(k, C, S, D, x, y, open, long = false) {
    const h = k.frame(x, y);
    if (long) h.side(C, [[0, 2], [0, 7], [4, 7], [8, 5], [16, 5], [16, 2]], 2);
    else h.side(C, [[0, 2], [0, 8], [4, 8], [8, 6], [12, 6], [12, 2]], 2).pair(C, [[0, 2], [6, 2], [6, 4], [3, 7], [0, 7]], 2, 3);
    const n = long ? 4 : 0;
    if (open) h.side(S, [[0, 2], [0, 0], [8, -4], [8, -2]], 2).side(C, [[0, 0], [0, -2], [8, -6], [8, -4]], 2);
    else h.side(S, [[0, 2], [0, 0], [9 + n, 0], [11 + n, 2]], 2);
    for (const u of long ? [6, 10] : [6]) h.pair(WHITE, [[u, 2], [u + 4, 2], [u + 2, 0]], open ? 1 : 2, open ? 2 : 3);
    for (const s of [1, -1]) h.put(D, 'QuarterBlock', [2, long ? 5 : 6, s > 0 ? 2 : -3], [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]]);
    eye(k, x + 5, y + (long ? 4.5 : 5), long ? 2 : 3, 1);
  }
  // Trunk, tail and legs of one; the back at 20, the tail level behind it.
  function strider(k, r, pose, C, S) {
    const m = r() < 0.5 ? 1 : -1, b = -8 - r.int(0, 1), still = pose == 'look' || pose == 'drink';
    drum(k, C, b, 4, 10, 20, { belly: S });
    k.side(C, [[b, 20], [b - 20, 20], [b - 20, 19], [b, 9]].map(([p, q], i) => (i == 2 ? [b - 22, 20] : i == 1 ? [b - 2, 20] : i == 3 ? [b - 2, 10] : [p, q])).filter((p, i) => i), 2);
    k.pair(C, [[b, 12], [b, 18], [b - 6, 18], [b - 8, 16], [b - 4, 12]], 2, 3);
    hindLeg(k, C, still ? 1 : 4, m), hindLeg(k, C, still ? 0 : -3, -m);
  }
  const arms = (k, C) => { for (const s of [1, -1]) for (const z of [3, 4]) k.bar(C, 1, 0, 5, 9, s > 0 ? z - 1 : -z).bar(C, 0, 2, 5, 9, 3 * s); };
  POSES.hunter = ['walk', 'stalk', 'roar', 'look'];
  ALL.hunter = (k, r, pose) => {
    const [C, S, D] = r.pick([[GREEN, SAND, BLACK], [BROWN, SAND, BLACK], [GREEN, SAND, BROWN]]), low = pose == 'stalk', Y = low ? -5 : pose == 'look' ? 2 : 0;
    strider(k, r, pose, C, S);
    k.side(C, low ? [[0, 20], [10, 20], [12, 18], [12, 14], [4, 12]] : [[-2, 20], [4 + Y, 26 + Y], [10, 26 + Y], [10, 18], [4, 12]], 2);
    if (!low) k.pair(C, [[0, 18], [6, 24], [8, 24], [8, 18], [4, 14]], 2, 3);
    jaws(k, C, S, D, 8, 19 + Y, pose == 'roar');
    arms(k, C);
    for (const x of [-4, -9, -14, -19]) for (const z of [-1, 0]) k.put(D, 'QuarterBlock', [x, 20, z], [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]]);
  };
  // The one with the sail over its back.
  POSES.sail = ['walk', 'look', 'roar']; // (its chin on the grass it reads as a drawer)
  ALL.sail = (k, r, pose) => {
    const [C, S, D] = r.pick([[GREEN, SAND, RED], [BROWN, SAND, ORANGE], [BROWN, SAND, RED]]), dip = pose == 'drink', Y = pose == 'look' ? 2 : 0;
    strider(k, r, pose, C, S);
    k.side(D, [[-20, 20], [-8, 32], [-6, 30], [-4, 32], [-2, 30], [0, 32], [8, 24], [8, 20]], 1);
    k.side(C, dip ? [[2, 20], [6, 20], [16, 10], [16, 4], [14, 2], [4, 12]] : [[0, 20], [4, 24 + Y - 0].map((v, i) => (i ? 24 + Y : 4 + Y)), [10, 24 + Y], [10, 18], [4, 12]], 2);
    jaws(k, C, S, D, dip ? 13 : 8, dip ? 0 : 18 + Y, pose == 'roar', true);
    arms(k, C);
  };

  // ==== longneck =====================================================================================================
  POSES.longneck = ['walk', 'look']; // (its neck down it reads as a tent)
  ALL.longneck = (k, r, pose) => {
    const [C, S] = r.pick([[GREEN, SAND], [GREY, SAND], [BROWN, SAND]]), go = pose == 'walk', b = -9 - r.int(0, 1), m = r() < 0.5 ? 1 : -1;
    drum(k, C, b, 5, 8, 20, { w: 5, arch: [b, 7], belly: S });
    for (const [x, st, s] of go ? [[1, 1, m], [0, 0, -m], [b, -1, m], [b, 0, -m]] : [[1, 0, m], [1, 0, -m], [b, 0, m], [b, 1, -m]]) k.limb(C, st ? [[12, x, x + 5], [8, x, x + 5], [6, x + 2 * st, x + 5 + 2 * st], [0, x + 2 * st, x + 5 + 2 * st]] : [[12, x, x + 5], [0, x, x + 5]], 2, 5, s);
    // Tail: the back runs on into it, down to the ground.
    k.side(C, [[b - 1, 10], [b - 1, 20], [b - 5, 18], [b - 33, 4], [b - 29, 4], [b - 17, 10]], 2).pair(C, [[b, 12], [b, 18], [b - 2, 18], [b - 8, 12]], 2, 3);
    // Neck and head.
    if (go) k.side(C, [[2, 21], [7, 21], [21, 35], [25, 35], [25, 33], [7, 15]], 2).pair(C, [[4, 20], [8, 20], [14, 26], [16, 24], [7, 15]], 2, 3);
    else k.side(C, [[1, 20], [5, 24], [10, 34], [14, 34], [14, 32], [10, 24], [7, 18], [7, 14]], 2).pair(C, [[3, 20], [7, 24], [9, 24], [9, 21], [7, 19]], 2, 3);
    const [hx, hy] = go ? [21, 32] : [10, 33];
    k.side(C, [[hx, hy], [hx + 8, hy], [hx + 8, hy + 2], [hx + 4, hy + 4], [hx, hy + 4]], 2);
    eye(k, hx + 4, hy + 2.5, 2, C == GREY ? 0 : 1);
  };

  // ==== horned =======================================================================================================
  POSES.horned = ['walk', 'look', 'alarm'];
  ALL.horned = (k, r, pose) => {
    const [C, D] = r.pick([[GREEN, SAND], [GREY, SAND], [BROWN, SAND]]), eat = pose == 'graze' || pose == 'drink', Y = eat ? -3 : pose == 'alarm' ? -1 : 1, U = (l) => l.map(([p, q]) => [p, q + Y]), b = -8 - r.int(0, 1);
    drum(k, C, b, 4, 4, 13, { arch: [b, 6], belly: C == SAND ? C : SAND });
    k.side(C, [[b - 1, 5], [b - 1, 13], [b - 21, 3], [b - 17, 3], [b - 13, 5]], 2);
    pillars(k, r, pose, C, 1, b, 5);
    // The frill, the skull, three horns, a beak.
    k.front(D, U([[-6, 8], [-4, 6], [4, 6], [6, 8], [6, 14], [4, 16], [-4, 16], [-6, 14]]), 6, 7).front(C, U([[-4, 8], [4, 8], [4, 12], [2, 14], [-2, 14], [-4, 12]]), 7, 8);
    k.side(C, U([[4, 3], [14, 3], [14, 5], [8, 8], [8, 11], [4, 11]]), 2);
    k.side(C == SAND ? GREY : SAND, U([[12, 3], [16, 3], [14, 5]]), 1);
    for (const z of [2, -3]) k.claw(WHITE, 9, 7 + Y, z, 0, 0);
    for (const z of [-1, 0]) k.claw(WHITE, 11, 5 + Y, z, 1, 0);
    eye(k, 10, 5 + Y, 2);
  };

  // ==== plated =======================================================================================================
  POSES.plated = ['walk', 'look', 'alarm'];
  ALL.plated = (k, r, pose) => {
    const [C, S, D] = r.pick([[GREEN, SAND, ORANGE], [BROWN, SAND, ORANGE], [GREEN, SAND, BROWN]]), eat = pose == 'graze', b = -8;
    drum(k, C, b, 4, 5, 13, { w: 3, belly: S });
    // One arch, highest over the hips, down to the neck.
    k.side(C, [[b, 13], [b + 4, 15], [b + 6, 15], [6, 11], [6, 8], [b, 8]], 2);
    pillars(k, r, pose, C, 1, b, 6, 1);
    k.side(C, [[b, 6], [b, 13], [b - 2, 13], [b - 16, 6]], 2);
    for (const x of [b - 14, b - 10]) for (const z of [2, -3]) k.claw(WHITE, x - 1, 6 + (x == b - 10 ? 2 : 0), z, 1, 0);
    const Y = eat ? -4 : pose == 'look' ? 2 : 0;
    k.side(C, eat ? [[4, 11], [6, 11], [12, 5], [12, 1], [10, 1], [4, 7]] : [[4, 12], [11, 12 + Y - 2], [11, 6 + Y], [4, 6]].map(([p, q], i) => (Y ? [[4, 12], [9, 12], [11, 10], [11, 8], [9, 8], [6, 5]][i] : [[4, 11], [7, 11], [11, 9], [11, 5]][i])).concat(Y ? [[9, 8], [6, 5]] : [[4, 5]]), 2);
    const [hx, hy] = eat ? [9, 0] : [9, 5 + (Y ? 3 : 0)];
    k.side(C, [[hx, hy], [hx + 6, hy], [hx + 6, hy + 2], [hx + 2, hy + 4], [hx, hy + 4]], 2).side(S, [[hx + 4, hy], [hx + 8, hy], [hx + 6, hy + 2]], 1);
    eye(k, hx + 3, hy + 2, 2);
    // The plates, two rows out of step.
    const plate = (x, y, n, z) => k.add(D, prism('z', [[x, y], [x + n, y + n], [x, y + 2 * n], [x - n, y + n]], z, z + 1));
    [[8, 9 + (eat ? -2 : 0), 2], [4, 11, 2], [0, 12, 4], [-4, 13, 4], [-9, 12, 4], [-14, 9, 2]].forEach(([x, y, n], i) => plate(x, y, n, i & 1 ? 0 : -1));
  };

  // ==== dragon =======================================================================================================
  POSES.dragon = ['look'];
  ALL.dragon = (k, r, pose) => {
    const [C, S, D] = r.pick([[RED, SAND, BLACK], [GREEN, SAND, BLACK]]), b = -9 - r.int(0, 1);
    drum(k, C, b, 5, 6, 15, { belly: S });
    pillars(k, r, pose, C, 2, b, 7);
    k.side(C, [[b, 7], [b, 15], [b - 2, 15], [b - 22, 5], [b - 18, 5], [b - 14, 7]], 2);
    k.add(D, prism('z', [[b - 20, 6], [b - 22, 4], [b - 24, 6], [b - 22, 8]], -1, 1));
    // Neck and head, two horns swept back.
    k.side(C, [[1, 15], [11, 25], [15, 25], [15, 21], [7, 13], [7, 9]], 2);
    jaws(k, C, S, D, 12, 19, pose == 'roar');
    for (const z of [1, -2]) k.claw(D, 8, 26, z, 1, 0);
    for (const x of [b - 2, b + 2, b + 6]) for (const z of [-1, 0]) k.put(D, 'QuarterBlock', [x, 15, z], [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]]);
    // Wings, spread to both sides.
    k.sail(C, [[2, 13], [2, 15], [14, 27], [18, 27], [26, 19], [26, 17], [18, 23], [14, 23], [4, 13]], -1, 1);
    k.sail(S, [[3, 13], [14, 24], [17, 24], [24, 17], [20, 13], [17, 16], [12, 11], [8, 15]], 0, 1);
  };

  // ==== carved ones ==================================================================================================
  // Animals of our time at their true size: few long blocks of the main game on half tiles, some pitched by 45 degrees, with
  // calm flat sides; noses, eyes and ears are our bare stones. Each kind and pose was fitted to a drawn body once
  // (scratch/contest_uses/blk) and is kept as it came out: ten letters a part, its colour (COATS), which part (ROCKS),
  // rot * 2, axis, then x, y, z * 2 + 648 as two digits to the base of 36.
  const ROCKS = [71, 73, 70, 54, 53, 29, 130, 5628, 5645, 5629, 5594, 5633, 5631, 5651, 5652, 5646, 5653, 5644, 5297, 5632, 1882, 5658, 155, 1857];
  const COATS = {
    horse: [{ C: BROWN, M: BLACK, B: BLACK }, { C: SAND, M: BLACK, B: BLACK }],
    cow: [{ C: BROWN, P: WHITE, N: SAND, H: SAND, B: BLACK }, { C: WHITE, P: BLACK, N: SAND, H: SAND, B: BLACK }, { C: BLACK, P: WHITE, N: SAND, H: SAND, B: GREY }],
    sheep: [{ C: WHITE, D: BLACK }],
    stag: [{ C: BROWN, M: BLACK, S: WHITE, H: SAND }],
    bear: [{ C: BROWN, M: BLACK, N: SAND }],
    camel: [{ C: SAND, M: BROWN, B: BLACK }],
    elephant: [{ C: BLACK, E: BLACK, W: WHITE }],
    mammoth: [{ C: BROWN, W: WHITE }],
    rhino: [{ C: GREY, W: WHITE, B: BLACK }],
    giraffe: [{ C: SAND, M: BROWN, B: BLACK }],
  };
  const STONE = {
    horse: {
      look: 'C045hwibi3C004hwibhxC154i4ichyC254i4ichyC354hti8hyC354hti8i0C454i1i8hxC454i1i8i1C374iaighyC374iaigi0C334hqiei0C334hqiehyC504i3ibhyC504i3ibi0C314i7idi1C314i7idhxC354iaifhzC334i5ifi0C334i5ifhyC334i4ighzC364i2iai1C364i2iahxC372hri8i3C312hri8hxC004hzibhyC045hzibi2C104hzibhzC204hzibhxC454i3i9i0C454i3i9hyC360hwi8i1C320hwi8hzC424i0ichzC304hwi9i1C334hqici1C304hvi9i1C314i7iai1C334hriahxC334hqichxC334hsiahxC334hsidhxC314i7iahxC360i4i8i1C662hri4i2C662i5i4i2C662hri4hyC662i5i4hyM634i5iihzM634i7ikhzB710ibihi1B710ibihhzC662i8iii1C662i8iihzM662hoiai0C614iciihzC614ibihhzM800ieiei0',
      walk: 'C504i3ibhyC504i3ibi0C004hvibhxC045hvibi3C424i4ighyC424i4igi0C414i1iehxC414i1iei1C344i6ihi0C344i6ihhyC344i5ifhyC344i5ifi0C450hyi8i3C410hyi8hxC454iaifhzC312i5i8hxC372i5i8i3C312i3i8hxC372i3i8i3C204hzibhyC265hzibi2C424i4idi0C424i4idhyC354hqi8hyC354hqi8i0C324i8ikhyC324i8iki0C104hzibhzC204hzibhxC314hwidhyC314hwidi0C334i6igi0C334i6ighyC374hxi8hxC374hxi8i1C364hti6i1C314hvici1C314hviai1C334i3iai1C322i4i9hzC304hui9hxC464hvi9hxC314i8iahxC662hti4i2C662i3i4i2C662hpi4hyC662i7i4hyM634i5iihzM634i7ikhzB710ibihi1B710ibihhzC662i8iii1C662i8iihzM662hoiai0C614iciihzC614ibihhzM800ieiei0',
    },
    cow: {
      look: 'C004hvi8hzC045hvi8i1C410i2iahxC450i2iai3C005hvi9i3C044hvi9hxC454iaiahyC454iaiai0C005i1i9i3C044i1i9hxC372hqi6i3C312hqi6hxC414hzibhyC414hzibi0C372i5i6i3C312i5i6hxC454iai9hyC454iai9i0C354hqi6hyC354hqi6i0C354i1i5hyC354i1i5i0C374i7i8i0C374i7i8hyC374i9i8i0C374i9i8hyC374i8i7i0C374i8i7hyC314i7ibhyC314i7ibi0C344i2i9hyC344i2i9i0C464hvi6i1C334hqiai1C314i7i8i1C370i8i7i3C304hxi8hxC334hqiahxC362hri7i1C334hri8hxC374hxi6hxC314i7i8hxC662hri4i2C605hsi4i3C662i5i4i2C605i6i4i3C662hri4hyC605hsi4hzC662i5i4hyC605i6i4hzN900igi9i0Ha00iaici3Ha00iaichxB710idici2B710idichyC603iaiei0N800hvi4i0C662hpi8i0P620hwi6i3P620hxi8i3P620hwiai3P620hyiahxP620hxi8hxP620hzi6hx',
      walk: 'C004hvi8hzC045hvi8i1C410i2iahxC450i2iai3C005hvi9i3C044hvi9hxC454iaiahyC454iaiai0C005i1i9i3C044i1i9hxC372hqi6i3C312hqi6hxC414hzibhyC414hzibi0C372i5i6i3C312i5i6hxC454iai9hyC454iai9i0C354hqi6hyC354hqi6i0C354i1i5hyC354i1i5i0C374i7i8i0C374i7i8hyC374i9i8i0C374i9i8hyC374i8i7i0C374i8i7hyC314i7ibhyC314i7ibi0C344i2i9hyC344i2i9i0C464hwi7i1C352hqibi3C344hqi6i1C314i6i8i1C304i8i7i1C334hri8hxC364hui6hxC334hqi8hxC354hqi5hxC314i8i8hxC662hsi4i2C605hti4i3C662i4i4i2C605i5i4i3C662hqi4hyC605hri4hzC662i6i4hyC605i7i4hzN900igi9i0Ha00iaici3Ha00iaichxB710idici2B710idichyC603iaiei0N800hvi4i0C662hpi8i0P620hwi6i3P620hxi8i3P620hwiai3P620hyiahxP620hxi8hxP620hzi6hx',
    },
    sheep: {
      look: 'Da00hxi0i2Da00i2i0i2Da00hwi0hzDa00i3i0hzCb22hvi6i1Cc31i0i7i0Cc52i1i7i0Cb32hvi7i0Cd21i0i9i0Ce33hzi6hzD802i5i8i0Da02i2i8i0Df15hxi4i2Df15i2i4i2Da50hwi3hzDa01i2i6hzCb43i4i7i0D841i7i8i0',
      walk: 'Da00hyi0i2Da00i1i0i2Da00hwi0hzDa00i3i0hzCb43i4i7hzCb02hvi7i1Cc31i0i7i0Ce42i1i7i0Cd15hxi6i1Cd54i2i6hzD841i6i8i0Da32i2i8i0Df54hyi4i0Df15i1i4i2Da11hwi7hzDa31i3i7hzCb43i4i8i0',
      graze: 'Da00hxi0i2Da00i3i0i2Da00hwi0hzDa00i1i0hzCc04hzi6hzCb02hxi6hzCd73hyi6i0Cc71i0i7i0Ce30i3i5i0Cg61hyi9i0Cd01i1i9i0D813i6i4i0Ch10i5i5i0Da00i5i3i0Df15hxi4i2D833i3i4i1Da61hwi7hzDa00i1i1hz',
    },
    stag: {
      look: 'C344i3iehzC354hti7hyC354hti7i0C324i7ijhzC364i3i6hyC364i3i6i0C414hzichyC414hzici0C364i2i6hyC364i2i6i0C424i3idhzC324i1ibi0C324i1ibhyC364i1i7hyC364i1i7i0C314i1ici0C314i1ichyC334hwichzC334htiai0C334hsiai0C314i5iai0C334htiahyC334hsiahyC314i5iahyC662hti4i1C662i3i4i1C662hti4hzC662i3i4hzM700ibifi0S800hsi9i0Hi00i6ihi2Hi00i6ihhyC600i6ifi1C641i6ihhz',
      walk: 'C344i3iehzC354hti7hyC354hti7i0C414hzici0C414hzichyC324i7ijhzC364i3i6hzC414i0ichzC344i2ichzC364i2i6i0C364i2i6hyC314i5ici0C314i5ichyC314i4ichyC314i4ici0C314i1ici0C314i1ichyC334hwichzC364hvi5i0C364hwi6i0C364i2i5i0C334hsiahyC314i6iahyC662hvi4i1C662i1i4i1C662hri4hzC662i5i4hzM700ibifi0S800hsi9i0Hi00i6ihi2Hi00i6ihhyC600i6ifi1C641i6ihhz',
    },
    bear: {
      look: 'M720iei9i0Cj25i3i8i2Cj43hxi7i0Cb13iciai0C940i4i0i2Cd53i6i3hyCj10hyi6i0Cc25hvi3i4Ce34hui3hwCg31i4idi0Cc54i7iahzCb61i3iai2Cg51hyi7i0Cb22hsi6hyCc45i7iai1Cc24i3iai0Cg41hvi7i2Cc03hui8i0Ce50i9i9i0Cc55i0i8i4C962ibiai0Cg61hvici0Cc43i6i4i2N843iei9i0Cc65i5i9i0C812i8idi2Cd52i4i8i1C872i8idhyC940hui0hyCc50i0i9i0Ce24i1i6hzC934i4i5hwC955i0i8hyCd04i5iai0Cb30i5i0hyCe54hti9hzCf55i3i1i4C901ibiai0Ma02i9i9i0',
    },
    camel: {
      look: 'C274hzighyC255hzigi2C324i3igi1C324i3ighxC464igiihzC414i9ighzC454hxiahyC454hxiai0C354i5iahzC332htighxC352htigi3C450hxiai3C410hxiahxC350hribi3C330hribhxC414hzigi1C414hzighxC364hviahxC364hviai1C364iaiahzC175hxiei1C275hxiei3C370i5iai3C310i5iahxC310i7idhxC370i7idi3C254i0ifhxC235i0ifi3C374i6ibhxC374i6ibi1C454i1ibi0C454i1ibhyC354hxighzC314hwiei1C304hwi9i1C350hvici3C334hridi1C320hxibhyC314i6ici1C352i5iei3C314hwiehxC304hwi9hxC324hwifhxC334hridhxC304i7ibhxC314i6ichxC662hsi4i2C662i4i4i2C662hsi4hyC662i4i4hyBk00igili1Bk00igilhzM605hribi1C700idini1C700idinhz',
      walk: 'C414i9ighzC074hzifhyC035hzifi2C304ihikhzC424i9ifhzC005hziei1C044hziehzC454hxiehzC414hyigi1C414hyighxC330hrichxC350hrici3C310i6iehxC370i6iei3C454i0iai1C454i0iahxC350hriai3C330hriahxC370i7ibi3C310i7ibhxC310i7idhxC370i7idi3C404i6iehzC344hvihi0C344hvihhyC354hsiahyC354hsiai0C320hwidhzC360hwidi1C354hzighzC354hxighzC364hwiai1C354hri9i1C344hsi9i1C334i2ici1C304i6iai1C304hviahxC334hsichxC364hviahxC314i7ichxC662hui4i2C662i2i4i2C662hqi4hyC662i6i4hyB710igili1B710igilhzM605hribi1C700idini1C700idinhz',
    },
    elephant: {
      look: 'Wa01ihiki3Wa02iiihi3Wa01ihikhxWa02iiihhxCl65i7igi6Cl50hoihi0Cl21hqihi2Cl42huilhzCl14ieiohwCl00hzibi0Cl24i5ikhuCl05hyiii6Cl52i5ifhyCl25hqifi0Cl01iairi0Cj02i5iai3Cl30hriji0Cl54i3imhyCj65ihili3Cl22i8iji0Cb60hri0i4Cb11ilifi0Cj13hsiahxCj33hti9i4Cj15hqihi7Cb70i8i0hwCl74hxiihuCc70i8i0i4Cc30hpi0hwCb61iaichwCb00ili3i0Cj74hnihhyCb60ikiei0Cc51i8i6i4Eg64icipi4Cc33hri3i4Cb31i8ibhyEg25iciphwCj75ihioi3Cl13i6ihi1Cb42i5imi4Cd31ibiti0Cc42i8i3hwEg64ibili4Cc30hpi2hwCl32hoikhzCg11hviqi1Cc11i1iqhyCj74i1iihuCb11i8iahvCb63i1ini3Cc51i8i8i4Cc52hoi6hwEa00ibimhwWf55ijihi3W724ihijhxWf64ijihhx',
      walk: 'Wa01ihiki3Wa02iiigi3Wa01ihikhxWa02iiighxCl13htilhzCl65i7igi6Cl00hzibi0Cl54ieimhwCl70i1iji0Cl55hrifi6Cl03htifhxCl75i8ifi1Cl70hxiji0Cl53hqiji0Cl00i8iki0Cl45i0iji6Cl14i2ijhuCj73hriahwCj44igiohyCj64i7i9i1Cj03hui9i4Cj02i7i8hwEg05ibilhwCb20i5i0i3Cc70hti0i4Cl21iaili0Cj74ihikhxCj15hqihi7Cb30hmi0hwCc20ibi0hwCj53ifipi0Cb00ili3i0Cl04hrimhxCc50hsi2i4Cc43hqi4hwCl04hwiihuCc24i5i3i3Eg25iciphwEg24icipi4Cc70ibi2hwCb12i4imhwCb63i8ioi3Cb53i8iphyCb11ilifi0Cb60ikidi0Cd71igiti0Cc72i5i5i4Cg44hviki3Cb40hni0hxCb60hni0hvEa00icini4Wa10ihihi3Wf03iligi2Wf64ijighx',
    },
    mammoth: {
      look: 'Wa01igini3Wa01iiili4Wa02ijiii4Wa00ioihi4Wa01iginhxWa01iiilhwWa02ijiihwWa00ioihhwCl42hmichxCl00i0imi0Cl34ifirhxCl13iaifi2Cl35htiji6Cl74i9imhuCl31i0ikhzCl35i8ipi6Cl02hmibi3Cl60hoihi0Cl02i4ibhxCl05i1ili7Cj64i7i7i1Cl14i4inhtCl75huili1Cl23hrigi0Cj43hsi6hwCj02hni5i4Cl71i7ivi0Cl54iaikhyCj43iai6hwCj11hvihi0Cb11ikiii0Cj10iainhxCl00hviki1Cj50iciri0Cg20iiiji0Cb20iki3i0Cl55hrihi0Cj25i7ighzCc00i7i0i4Cc40hpi0hwCj74hqigi2Cj05i7ini7Cc40ihiui0Cb11hsiei5Cj32i5idi3Cc12hqi9hxCe71ijiki0Cb13i3iphwCl71i0iki1Cb73i5iqi4Cb51ijifi0Cl51idisi1Cc55igiqhzCb21iiiti1Cb41hkili0Cb31hyiohvCc14i7i3i1Cc20i8i0hwCc30hqi0i3Cb21hsifhvWf45iiiki4Wa32ihiii4Wa73ipiii4Wa00igimhxWf04iiikhwWa34ikiihvWa73ipiihw',
      walk: 'Wa01ifini3Wa01iiili4Wa02ijihi4Wa00ioigi4Wa01ifinhxWa01iiilhwWa02ijihhwWa00ioighwCl43iaifi3Cl42hmichxCl15ifiqi4Cl71hripi0Cl22hwihhzCl04i3iqhyCl24hqici0Cl74i7imhtCl63hzinhzCl70iaipi0Cl03ibiehxCl63hqiji0Cj25i6i8i6Cl32i8imi0Cl44huifhyCl05i1ili7Cj12i6i7hwCj02hpi6i4Cj42hli6hwCl02hyilhxCj64i6ici1Cl64htikhzCb20ijifi0Cb71ijici0Cj75hqighyCc50i4i0i4Cb21ikiii0Cj41hniii0Cj15iaiqi6Cc24idiqi2Cb63ikivi0Cl25i4iqi3Cj11i1iii0Cl04huijhuCc22i5i7hwCj74iginhxCc40hsi0i4Cj45iciqi0Cb52hwigi4Cc20hni0hwCb52iaiuhyCb20hmi7hwCc40iai0hwCg33iciahwCj00i9ifhyCj34hqigi2Cc21i4i5i4Cl45i6imi7Cb40i6i4i6Cc45iai3hzWa55iiiji5Wa75ikihi5Wa73ipihi4Wf04iiikhwWa10iiijhyWa34ikihhvWa73ipihhw',
    },
    rhino: {
      look: 'C020hti6i0C004i4ichxC045i4ici3C061i5ifi0C125i4ibi5C225i4ibhzC314iiichyC314iiici0C064hwichxC025hwici3C354ibi6i0C354ibi6hyC041htiei1C001htiehzC040hti7i1C000hti7hzC165huici0C265huici4C124hribhxC224hribhzC021htifi0C044hti9hxC005hti9i3C324i5i9hxC324i5i9i1C454i3i5hzC005hyi9i3C044hyi9hxC040hti9i0C000hti9i0C164i6iahxC264i6iahzC154i8ibhyC254i8ibhyC023hziai1C023hziahzC021i5iehzC021i5iei1C040i0i7i1C000i0i7hzC304ihiai0C304ihiahyC123i1iahzC222hxiai1C464hzibhwC464hzibi2C504i9ibhyC504i9ibi0C044i5iahwC005i5iai4C045i5i9i0C004i5i9i0C374iji6hyC374iji6i0C155i8iai1C255i8iai3C312hoi7hwC372hoi7i4C020hzi6i0C354hni8i0C354hni8hyC352hoiei4C332hoiehwC464hti7i3C322hri6i1C304hti4i1C322hpi4i1C434hpi8i1C344i4i4i3C362i4i4i5C322i4i4i1C474i8i8i3C362i6i4i5C304i8i4i2C225i4iai5C464hti4hxC344hpi4hvC322hri4hvC334hpiahvC362hpi4hzC021htiahzC474i8i7hxC344i4i4hvC304i8i4hvC314i8iahvC022i4iahzC344i4i4hxWm44ifidhzWa00ididi0B710ieibi2B710ieibhyC605ibibi3C605ibibhzC605hniai1C400hzi5i0',
      walk: 'C020hti6i0C004i4ichxC045i4ici3C061i5ifi0C125i4ibi5C225i4ibhzC314iiichyC314iiici0C064hwichxC025hwici3C354ibi6i0C354ibi6hyC041htiei1C001htiehzC040hti7i1C000hti7hzC165huici0C265huici4C124hribhxC224hribhzC021htifi0C044hti9hxC005hti9i3C324i5i9hxC324i5i9i1C454i3i5hzC005hyi9i3C044hyi9hxC040hti9i0C000hti9i0C164i6iahxC264i6iahzC154i8ibhyC254i8ibhyC023hziai1C023hziahzC021i5iehzC021i5iei1C040i0i7i1C000i0i7hzC304ihiai0C304ihiahyC123i1iahzC222hxiai1C464hzibhwC464hzibi2C504i9ibhyC504i9ibi0C044i5iahwC005i5iai4C045i5i9i0C004i5i9i0C374iji6hyC374iji6i0C155i8iai1C255i8iai3C312hoi7hwC372hoi7i4C020hzi6i0C354hni8i0C354hni8hyC352hoiei4C332hoiehwC362hti4i5C464hvi7i3C362hri4i5C514hti9i1C322hti4i1C304hvi4i3C464i6i7i1C474i6i8i3C322i4i6i1C304i6i4i3C362i2i4i5C304i6i4i1C344hni7hxC304hri4hvC304hri4hxC200hri6hzC362hpi6hzC344i6i4hvC344i6i4hxC362i7i4hzC040i6i7hzC322i7i4hvC304iai4hxC304iai4hvC440i6i8hzWm44ifidhzWa00ididi0B710ieibi2B710ieibhyC605ibibi3C605ibibhzC605hniai1C400hzi5i0',
    },
    giraffe: {
      look: 'C005i0ini1C044i0inhzC244i3iohzC225i3ioi1C304icj3hzC454idj5hzC454hxilhyC454hxili0C304idivi0C304idivhyC374i9isi0C374i9ishyC064i2inhzC025i2ini1C045i1ini3C004i1inhxC344i8izhzC334i9jahzC334hripi0C334hriphyC414i5ishyC414i5isi0C354hsiji0C354hsijhyC324i4ithxC324i4iti1C320hvijhzC360hviji1C424i4iphyC424i4ipi0C364i6ini0C364i6inhyC374hvili1C374hvilhxC352hviqi3C332hviqhxC360huili3C320huilhxC354hwilhyC354hwili0C344i8j7hzC424i0iphzC350hrimi3C304hviki1C464hxiki1C304huiki1C304i8iji1C314i8ini1C304i7iki1C304huikhxC314hwiohxC374hvighxC374i8ihhxC314i7imhxC304i7ikhxC662hriei2C662hri4i2C605hsiei3C662i5iei2C662i5i4i2C605i6iei3C662hri8i2C605hsi4i3C605hsi8i3C662i5i8i2C605i6i4i3C605i6i8i3C662hriehyC662hri4hyC605hsiehzC662i5iehyC662i5i4hyC605i6iehzC662hri8hyC605hsi4hzC605hsi8hzC662i5i8hyC605i6i4hzC605i6i8hzB710idj8i1B710idj8hzM700iij5i0Mn00ibjbi1Mn00ibjbhzM662hoiki0M662i6j4i0M634i4ithz',
      walk: 'C304ibiti0C304ibithyC265i4ioi3C204i4iohxC374i7iqhyC374i7iqi0C025i4ioi3C064i4iohxC344iij5hzC334hsipi1C334hsiphxC414i4irhyC414i4iri0C104i1inhxC204i1inhzC454hxijhzC454hwilhxC454hwili1C454hxijhxC454hxiji1C312hrijhxC372hriji3C324huiqi0C324huiqhyC364hyimi0C364hyimhyC005i2ini3C044i2inhxC174i3inhzC274i3inhxC334i3ipi0C334i3iphyC330hqilhxC350hqili3C374hxilhyC374hxili0C314irj6hzC374ioj2hzC350hrimi3C304hviki1C464hxiki1C304huiki1C304i8iji1C314i8ini1C304i7iki1C304huikhxC314hwiohxC374hvighxC374i8ihhxC314i7imhxC304i7ikhxC662hsiei2C662hsi4i2C605htiei3C662i4iei2C662i4i4i2C605i5iei3C662hsi8i2C605hti4i3C605hti8i3C662i4i8i2C605i5i4i3C605i5i8i3C662hqiehyC662hqi4hyC605hriehzC662i6iehyC662i6i4hyC605i7iehzC662hqi8hyC605hri4hzC605hri8hzC662i6i8hyC605i7i4hzC605i7i8hzB710inj5i1B710inj5hzM700isj2i0Mn00ilj8i1Mn00ilj8hzM662hoiki0C634i9ivhzC634iej0hzC634ijj5hzC634iaivhzC634ifj0hzC634ikj5hzC634ibivhzC634igj0hzC634ilj5hzC634icivhzC634ihj0hzC634imj5hzM634i5ivhzM634ibj0hzM634ifj4hz',
    },
  };
  // Switched off: judged blind twice, these stayed below 6 of 10. No scene has them, B.make gives null; who asks for one gets the
  // nearest we have (herds does that). Taking a name out here brings its kind back; BEAST_ALL = true shows them to the tools.
  const NEAREST = { horse: 'cow', stag: 'cow', camel: 'cow', bear: 'cow', elephant: 'rhino', mammoth: 'rhino', giraffe: 'rhino', dragon: 'hunter', armoured: 'plated', crocodile: 'rhino' };
  const SMALL = ['horse', 'cow', 'sheep', 'bear', 'stag', 'camel', 'rhino'];
  const LIKE = { graze: ['drink'], drink: ['graze'], look: ['alarm'], alarm: ['look'], rest: ['look'], stalk: ['walk'], roar: ['alarm'] };

  // The room a part of these takes, turned, in tiles from where it stands: {lo, hi}.
  const room = new Map();
  function rock(p) {
    if (!ROCKS.includes(p.id)) return null;
    const key = [p.id, p.rot, p.axis].join();
    if (!room.has(key)) {
      // (A block of the main game: from its corners, turned back from how the table has them.)
      const R = root.TM.rotM(p.axis || 0, p.rot || 0), lo = [], hi = [], b = root.TM_DATA.parts.find((q) => q.i == p.id)?.b, wide = b && (p.rot || 0) % 1 ? 0.86 : 1;
      let vs;
      if (b) {
        const [m, h] = [0, 1].map((n) => [0, 1, 2].map((j) => (n ? b[1][j] - b[0][j] : b[0][j] + b[1][j]) / 10));
        vs = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => m.map((v, j) => v + (n & (1 << j) ? h[j] : -h[j]) * wide));
      } else {
        const q = B.pieces().find((e) => e.id == p.id), Q = root.TM.rotM(q.axis, q.rot);
        vs = q.verts.map((v) => [0, 1, 2].map((j) => Q[j] * v[0] + Q[j + 3] * v[1] + Q[j + 6] * v[2]));
      }
      for (let i = 0; i < 3; i++) {
        const l = vs.map((v) => R[i * 3] * v[0] + R[i * 3 + 1] * v[1] + R[i * 3 + 2] * v[2]);
        lo.push(min(...l)), hi.push(max(...l));
      }
      room.set(key, { lo, hi });
    }
    return room.get(key);
  }
  // Parts turned by k quarters about the upright axis, +x coming to point to -z, -x, +z, as the land's own turnPart does it.
  // That one knows whole turns only: what is pitched by 45 degrees needs this.
  const ways = new Map();
  function turn(p, k) {
    const q = { ...p, rot: p.rot || 0, axis: p.axis || 0 };
    for (k = ((k % 4) + 4) % 4; k > 0; k--) {
      const key = q.rot * 12 + q.axis;
      if (!ways.has(key)) {
        const R = root.TM.rotM(q.axis, q.rot), W = [R[6], R[7], R[8], R[3], R[4], R[5], -R[0], -R[1], -R[2]];
        let to = null;
        for (let axis = 0; axis < 6 && !to; axis++) for (let rot = 0; rot < 4 && !to; rot += 0.5) if (root.TM.rotM(axis, rot).every((v, i) => abs(v - W[i]) < 0.01)) to = [rot, axis];
        ways.set(key, to);
      }
      [q.rot, q.axis] = ways.get(key);
      [q.x, q.z] = [q.z, -q.x];
    }
    return q;
  }
  // ({coat}: which of COATS, else the land's dice.)
  const carvedParts = new Map();
  function carved(kind, r, o) {
    const poses = Object.keys(STONE[kind]), want = o.pose ?? o.look?.pose, pick = poses[r.int(0, poses.length - 1)];
    // (Who gives a pick of its own means it: one coat for a whole herd, none in the ground's colour. It wants lists, the main colour first.)
    const coats = COATS[kind].map((c) => [c.C, c]), coat = (o.coat != null ? coats[o.coat % coats.length] : r.pick ? r.pick(coats) : coats[r.int(0, coats.length - 1)])[1];
    const pose = poses.includes(want) ? want : want == null ? pick : ((LIKE[want] ?? []).find((p) => poses.includes(p)) ?? 'look');
    const key = kind + pose;
    if (!carvedParts.has(key)) {
      const code = STONE[kind][pose], list = [], two = (i) => (parseInt(code.slice(i, i + 2), 36) - 648) / 2;
      for (let i = 0; i < code.length; i += 10) list.push({ c: code[i], id: ROCKS[parseInt(code[i + 1], 36)], rot: +code[i + 2] / 2, axis: +code[i + 3], x: two(i + 4), y: two(i + 6), z: two(i + 8) });
      const all = list.map((p) => [p, rock(p)]), side = (i, w) => (w ? max : min)(...all.map(([p, q]) => p['xyz'[i]] + q[w ? 'hi' : 'lo'][i]));
      const mx = round((side(0, 0) + side(0, 1)) / 2);
      for (const p of list) p.x -= mx;
      carvedParts.set(key, { list, box: [[floor(side(0, 0)), ceil(side(0, 1))], [0, ceil(side(1, 1) - 0.2)], [floor(side(2, 0)), ceil(side(2, 1))]] });
    }
    const { list, box } = carvedParts.get(key);
    return { kind, pose, afloat: false, bare: 0, left: 0, loose: 0, parts: list.map(({ c, id, x, y, z, rot, axis }) => ({ id, x, y, z, rot, axis, color: coat[c] })), box: box.map((e) => [...e]) };
  }
  // For the herds. (B.shapes() keeps silent about the rocks: others take its silence for a part of ours.)
  B.rock = rock;
  B.turn = turn;

  // ==== making one ===================================================================================================
  const before = B.make;
  B.make = (kind, r, o = {}) => {
    if (NEAREST[kind] && !root.BEAST_ALL) return null;
    if (STONE[kind] && o.carved && !o.look?.stock) return carved(kind, r, o);
    if (SMALL.includes(kind)) return null; // (stock blocks are too coarse for these at their true size)
    if (!ALL[kind]) return before(kind, r, o);
    const young = (o.size ?? 1) < 0.65 && YOUNG[kind], list = young ? young.poses ?? ['walk', 'look', 'graze', 'drink', 'rest'] : POSES[kind], want = o.pose ?? o.look?.pose, pick = list[r.int(0, list.length - 1)];
    const pose = list.includes(want) ? want : want == null ? pick : list.includes(NEAR[want]) ? NEAR[want] : list[0];
    const k = hand();
    k.own = !o.look?.stock;
    young ? young.make(k, r, pose, o) : ALL[kind](k, r, pose, o);
    const { bare, left, inside, core } = cover(k.list, k.parts);
    // A board that ends in one plane with a block of another colour would flicker there: it goes.
    for (let i = 0; i < 4; i++) {
      const bad = new Set(clash(k.parts, inside).map((e) => e.parts.find((p) => p.thin)).filter(Boolean));
      if (!bad.size) break;
      k.parts = k.parts.filter((p) => !bad.has(p));
    }
    // Two blocks that end in one plane take one colour, that of the larger, or if that
    // only moves it on, that which most of the animal has.
    const big = (p) => B.shapes()(p).pts.length;
    // (In the end B.planes has the word: its air creeps through gaps that are none here. Of spread wings, where it takes long,
    // clash() alone.)
    const span = [0, 1, 2].map((i) => max(...k.parts.map((p) => p['xyz'[i]])) - min(...k.parts.map((p) => p['xyz'[i]])) + 4), slow = span[0] * span[1] * span[2] > 200000;
    const count = new Map();
    for (const p of k.parts) count.set(p.color, (count.get(p.color) ?? 0) + 1);
    for (let i = 0; i < 14; i++) {
      let bad = clash(k.parts, inside);
      if (!bad.length && !slow) bad = B.planes(k.parts);
      if (!bad.length) break;
      const off = new Set(bad.map((e) => e.parts.find((p) => p.thin)).filter(Boolean));
      if (off.size) {
        k.parts = k.parts.filter((p) => !off.has(p));
        continue;
      }
      for (const { parts: [a, b] } of bad) if (a.color != b.color) (i < 2 ? big(a) - big(b) : count.get(a.color) - count.get(b.color)) < 0 ? (a.color = b.color) : (b.color = a.color);
    }
    const of = B.shapes(), seen = new Set();
    let raw = k.parts.filter((p) => {
      const key = [p.id, p.x, p.y, p.z, p.rot, p.axis].join();
      return !seen.has(key) && seen.add(key);
    });
    const cells = (p) => {
      const q = of(p);
      if (!p.thin) return q.pts.map((e) => [e[0] + p.x * 2, e[1] + p.y * 2, e[2] + p.z * 2]);
      const out = [], [a, b, c] = [0, 1, 2].map((i) => [floor(q.lo[i] * 2 + 0.05), ceil(q.hi[i] * 2 - 0.05)]);
      for (let x = a[0]; x < a[1]; x++) for (let y = b[0]; y < b[1]; y++) for (let z = c[0]; z < c[1]; z++) out.push([x + p.x * 2, y + p.y * 2, z + p.z * 2]);
      return out;
    };
    // Everything has to hang together with the largest piece, not only stand on the ground. Where a thin mass leaves a thick
    // one their shells may not meet: then the hollow between is filled as far as it takes.
    const body = raw.reduce((a, p) => (of(p).pts.length > of(a).pts.length ? p : a), raw[0]), apart = AFLOAT.includes(kind) || kind == 'bones';
    const held = (l) => B.grounded(l, (p) => (apart ? cells(p) : [...cells(p).map(([x, y, z]) => [x, y + 400, z]), ...(p == body ? [[500, 0, 500]] : [])]));
    let whole = held(raw), loose = raw.length - whole.length;
    if (loose) {
      const off = new Set(whole), lost = raw.filter((p) => !off.has(p)), near = core().filter((c) => lost.some((p) => abs(p.x - c.x) < 7 && abs(p.y - c.y) < 7 && abs(p.z - c.z) < 7));
      raw = [...raw, ...near];
      whole = held(raw);
      loose = lost.filter((p) => !whole.includes(p)).length;
    }
    const bb = [0, 1, 2].map((i) => [min(...whole.map((p) => floor(of(p).lo[i] + 0.2) + p['xyz'[i]])), max(...whole.map((p) => ceil(of(p).hi[i] - 0.2) + p['xyz'[i]]))]);
    const mx = round((bb[0][0] + bb[0][1]) / 2), mz = round((bb[2][0] + bb[2][1]) / 2);
    return { kind, pose, afloat: AFLOAT.includes(kind), bare, left, loose, parts: whole.map((p) => ({ id: p.id, x: p.x - mx, y: p.y, z: p.z - mz, rot: p.rot, axis: p.axis, color: p.color })), box: [bb[0].map((v) => v - mx), bb[1], bb[2].map((v) => v - mz)] };
  };
  const AFLOAT = ['whale', 'serpent']; // these come out of the water, in pieces
  const NEAR = { graze: 'drink', drink: 'graze', look: 'alarm', alarm: 'look', rest: 'look', stalk: 'walk', roar: 'alarm' };
  // Only what is drawn here: the ones there were before are not built any more.
  for (const kind of Object.keys(B.BEASTS)) if (!ALL[kind]) delete B.BEASTS[kind];
  for (const kind of Object.keys(ALL)) B.BEASTS[kind] = ALL[kind];
  for (const kind of Object.keys(STONE)) (B.BEASTS[kind] ??= STONE[kind]), (POSES[kind] = Object.keys(STONE[kind]));
  if (!root.BEAST_ALL) for (const kind of Object.keys(NEAREST)) delete B.BEASTS[kind], delete POSES[kind];
  B.NEAREST = NEAREST; // {what we have no more: what comes in its place}
  B.YOUNG = YOUNG; // who has young ones
  B.POSES = POSES; // (for the tools)
})();
