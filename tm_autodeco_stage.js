// Auto deco's set pieces: what a driver passes through and heads for. Loaded after tm_autodeco_design.js and before
// tm_autodeco_land.js. tm_autodeco_director.js orders them, land.js lays them, this file only builds.
//
// make(order) -> { parts, box: [x0, y0, z0, x1, y1, z1], bays, solid } in the map's own tiles, already turned, or null when the
// thing cannot be built whole there. The order is a plain object: what, x, y, z, k, w, d, h, deck, left, right, clear, look, stone,
// roof, accent, theme, stock, parts, seed, form ... (see kinds() for what there is).
//
// How a piece is made:
// - Every piece designs itself for its place. Nothing is a fixed model: width of the road, height of the deck over the ground, depth
//   and building tradition set the frame, the seed draws what is free inside it (piers, arch, storey, crown, wings, wear).
// - Walls, piers, vaults and cliffs are a solid of whole tiles, each with one colour (mass). At the end only what shows of
//   it is covered with plates of 4 by 4 by 1, so the inside is hollow by itself, and two colours can never lie in one plane.
// - Arches, buttresses and batters get wedges and the main game's quarter curves in the corners of the solid. Rock, trees and
//   ice are shapes given by their distance, covered by the sculptor of tm_autodeco_builds.js. Windows, doors, gables and rods
//   come from the kit of tm_autodeco_facade.js, houses, churches, towers and temples from the files that build them.
// - A piece stands on layer o.y. Where o.ground(x, z) tells how high the ground is, its feet go down to it.
// - Over the road nothing is lower than deck + clear, beside it nothing nearer than a tile from the edge.
// Local axes while building: x along the road (or out of the front), y up from o.y, z across; the front looks along +x.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    S = root.TM_AUTODECO.stock,
    { solid, C, sculpt } = B,
    { abs, min, max, floor, ceil, round, hypot, sin, cos, sqrt, PI } = Math;
  const E = () => root.TM.autodeco.engine;
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
    ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
    even = (v) => 2 * ceil(v / 2);
  // Runs of n that cover a..b, the last one drawn back to end at b.
  const run = (a, b, n = 4) => {
    const out = [];
    for (let i = a; i < b - n; i += n) out.push(i);
    out.push(b - n);
    return out;
  };

  // ==== the solid ====================================================================================================
  // The curve of the main game that fills the upper corner of an arch 4 by 4, 4 deep, found in the turn that is needed:
  // l the axis it runs along, q the direction in which its solid corner lies, as [x, y, z] with 0 along l.
  const curves = new Map();
  function curve(l, q) {
    const key = l + q.join();
    if (!curves.has(key)) {
      let got = null;
      root.TM_DATA.rotations.forEach((turns, axis) => turns.forEach((M, rot) => {
        if (got) return;
        const go = ([x, y, z]) => [0, 1, 2].map((i) => round(M[3 * i] * x + M[3 * i + 1] * y + M[3 * i + 2] * z));
        if (abs(go([1, 0, 0])[l]) != 1 || go([0, 1, -1]).join() != q.join()) return;
        const a = go([-2, 0, -2]),
          b = go([2, 4, 2]);
        got = { id: S.BlockSlopeVerticalTop, rot, axis, lo: a.map((v, i) => min(v, b[i])) };
      }));
      curves.set(key, got);
    }
    return curves.get(key);
  }
  const MARK = 64; // over the colour of a tile: rock that the sculptor covers, not plates
  const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  // k: the kit (of tm_autodeco_facade.js) that takes the wedges and the trimmings.
  function mass(k) {
    const V = new Map(), // tile -> colour
      soft = new Map(), // tile partly filled by a wedge -> which of its six sides that wedge closes
      key = (x, y, z) => ((x + 512) * 1024 + y + 256) * 1024 + z + 512,
      un = (q) => [floor(q / 1048576) - 512, (floor(q / 1024) % 1024) - 256, (q % 1024) - 512];
    const m = { V, k, floor: 0, missed: 0, blind: -1 }; // blind: a side of N6 that nobody sees
    m.has = (x, y, z) => V.has(key(x, y, z));
    m.get = (x, y, z) => (V.get(key(x, y, z)) ?? 0) % MARK;
    m.set = (x, y, z, c) => (c ? V.set(key(x, y, z), c) : V.delete(key(x, y, z)));
    // Tiles from (x0, y0, z0) up to but not including (x1, y1, z1).
    m.box = (x0, y0, z0, x1, y1, z1, c) => {
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) V.set(key(x, y, z), c);
    };
    m.cut = (x0, y0, z0, x1, y1, z1) => {
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) V.delete(key(x, y, z));
    };
    // Other colour for what is there already.
    m.tint = (x0, y0, z0, x1, y1, z1, c) => {
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) if (V.has(key(x, y, z))) V.set(key(x, y, z), V.get(key(x, y, z)) >= MARK ? c + MARK : c);
    };
    // f(x, y, z), asked in the middle of every tile, gives a colour or nothing.
    m.fill = (x0, y0, z0, x1, y1, z1, f) => {
      for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
        const c = f(x + 0.5, y + 0.5, z + 0.5);
        if (c) V.set(key(x, y, z), c);
      }
    };
    // A wedge along axis l from a to b. It fills the box from (u0, v0), du by dv, in the plane of the other two axes (in the
    // order x, y, z), its right angle at the corner (cu, cv), each 0 low or 1 high. du by dv: 4 by 2 and 2 by 4 are 4 deep,
    // 4 by 4 is a tile deep. bow: a hollow quarter circle instead of the straight side (4 by 4 only).
    m.wedge = (l, a, b, u0, v0, du, dv, cu, cv, c, bow = false) => {
      const [p, q] = [0, 1, 2].filter((i) => i != l),
        dims = [0, 0, 0],
        at = (i, j, t = 0) => {
          const o = [0, 0, 0];
          (o[p] = i), (o[q] = j), (o[l] = t);
          return o;
        };
      (dims[p] = du), (dims[q] = dv);
      const has = [at(cu, cv), at(1 - cu, cv), at(cu, 1 - cv)],
        lacks = [at(1 - cu, 1 - cv)];
      if (bow && b - a >= 4) {
        const t = curve(l, at(cu ? 1 : -1, cv ? 1 : -1));
        for (const e of run(a, b)) {
          const o = at(u0, v0, e);
          k.parts.push({ id: t.id, x: o[0] - t.lo[0], y: o[1] - t.lo[1], z: o[2] - t.lo[2], rot: t.rot, axis: t.axis, color: c });
        }
      } else {
        const deep = du == 4 && dv == 4 ? 1 : 4;
        dims[l] = deep;
        const s = solid(deep == 4 ? 'BlockSlopedUp' : bow ? 'BlockInnerCorner' : 'HalfBlock', dims, has, lacks);
        for (const e of deep == 1 ? Array.from({ length: b - a }, (_, i) => a + i) : run(a, b)) k.put(s, ...at(u0, v0, e), c);
      }
      // The two full sides close what lies against them.
      for (let t = a; t < b; t++) for (let i = 0; i < du; i++) for (let j = 0; j < dv; j++) {
        const o = at(u0 + i, v0 + j, t),
          w = key(...o);
        V.delete(w);
        const s = soft.get(w) ?? new Set();
        if (i == (cu ? du - 1 : 0)) s.add(at(cu ? 1 : -1, 0).join());
        if (j == (cv ? dv - 1 : 0)) s.add(at(0, cv ? 1 : -1).join());
        soft.set(w, s);
      }
    };
    // The plates. What no plate of its own colour covers without sticking out takes a neighbour's colour, and what none covers at
    // all goes: a solid has no parts thinner than 4 by 4 by 1. Worked out on a dense grid with room for a plate all round.
    m.close = () => {
      if (m.lumps) {
        rocks(m, k);
        for (const [w, c] of V) if (c >= MARK) V.delete(w);
      }
      if (!V.size) return k.parts;
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const w of V.keys()) {
        const q = un(w);
        for (let i = 0; i < 3; i++) (lo[i] = min(lo[i], q[i])), (hi[i] = max(hi[i], q[i]));
      }
      for (let i = 0; i < 3; i++) (lo[i] -= 4), (hi[i] += 4);
      const nx = hi[0] - lo[0] + 1,
        ny = hi[1] - lo[1] + 1,
        nz = hi[2] - lo[2] + 1,
        step = [ny * nz, nz, 1],
        at = (x, y, z) => ((x - lo[0]) * ny + y - lo[1]) * nz + z - lo[2],
        full = new Uint8Array(nx * ny * nz),
        closed = new Uint8Array(nx * ny * nz), // sides closed by a wedge, a bit each, in the order of N6
        seen = new Uint8Array(nx * ny * nz),
        kept = new Uint8Array(nx * ny * nz), // the colour of what is in the open on the blind side only: not laid, not painted over
        done = new Uint8Array(nx * ny * nz);
      let list = [];
      for (const [w, c] of V) {
        const i = at(...un(w));
        (full[i] = c), list.push(i);
      }
      list.sort((a, b) => a - b);
      const way = (s) => N6.findIndex((n) => n.join() == s);
      for (const [w, s] of soft) {
        const q = un(w);
        if (q.some((v, i) => v < lo[i] || v > hi[i])) continue;
        for (const e of s) closed[at(...q)] |= 1 << way(e);
      }
      const dirs = [[1, 2], [0, 2], [0, 1]],
        // For each way a plate can lie: the steps to its 16 tiles.
        cells = dirs.map(([a, b]) => Array.from({ length: 16 }, (_, i) => (i >> 2) * step[a] + (i & 3) * step[b]));
      const holds = (o, n, over) => {
        for (const d of cells[n]) if (!full[o + d] || (over && over(o + d))) return false;
        return true;
      };
      const anyPlate = (i) => {
        for (let n = 0; n < 3; n++) for (const d of cells[n]) if (holds(i - d, n)) return true;
        return false;
      };
      for (let again = true; again; ) {
        again = false;
        const left = [];
        for (const i of list) anyPlate(i) ? left.push(i) : ((full[i] = 0), m.missed++, (again = true));
        list = left;
      }
      // (The solid as it stands, hidden tiles too: it holds together what is laid on it.)
      m.solid = list.map((i) => [floor(i / step[0]) + lo[0], (floor(i / nz) % ny) + lo[1], (i % nz) + lo[2]]);
      const N = [step[0], -step[0], step[1], -step[1], 1, -1];
      list = list.filter((i) => {
        const y = (floor(i / nz) % ny) + lo[1];
        let back = false;
        for (let n = 0; n < 6; n++) if (!(n == 3 && y - 1 < m.floor) && !full[i + N[n]] && !(closed[i + N[n]] & (1 << (n ^ 1)))) {
          if (n != m.blind) return (seen[i] = full[i]);
          back = true;
        }
        if (back) kept[i] = full[i];
        return false;
      });
      const best = (i, fresh) => {
        const c = seen[i];
        let most = 0,
          got = null;
        for (const n of [1, 0, 2]) for (const d of cells[n]) {
          const o = i - d;
          let gain = 0,
            ok = true;
          for (const e of cells[n]) {
            const t = o + e;
            if (!full[t] || (seen[t] && seen[t] != c) || (kept[t] && kept[t] != c)) {
              ok = false;
              break;
            }
            if (seen[t] && !(fresh && done[t])) gain++;
          }
          if (ok && gain > most) (most = gain), (got = [n, o]);
          if (most == 16) return got;
        }
        return got;
      };
      for (let turn = 0; turn < 12; turn++) {
        let bad = 0;
        for (const i of list) {
          if (best(i, false)) continue;
          bad++;
          const votes = new Map();
          for (let n = 0; n < 3; n++) for (const d of cells[n]) {
            const o = i - d;
            if (!holds(o, n)) continue;
            const cs = new Map();
            for (const e of cells[n]) if (seen[o + e]) cs.set(seen[o + e], (cs.get(seen[o + e]) ?? 0) + 1);
            for (const [c, u] of cs) if (c != seen[i]) votes.set(c, max(votes.get(c) ?? 0, u));
          }
          const c = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
          if (c) seen[i] = c[0];
        }
        if (!bad) break;
      }
      const put = [0, 1, 2].map((n) => solid('Block', [0, 1, 2].map((i) => (i == n ? 1 : 4))));
      for (const i of list) {
        if (done[i]) continue;
        const b = best(i, true);
        if (!b) {
          m.missed++;
          continue;
        }
        const [n, o] = b;
        for (const d of cells[n]) done[o + d] = 1;
        k.put(put[n], floor(o / step[0]) + lo[0], (floor(o / nz) % ny) + lo[1], (o % nz) + lo[2], seen[i]);
      }
      return k.parts;
    };
    return m;
  }
  // An arch through the solid along axis l from a to b, between the jambs j0 and j1 (on the other level axis): everything from y0 up
  // to the crown is cut, then the corners are filled. Gives the layer of the crown.
  // round: quarter circles in the corners; facet: a wide arch of straight pieces; point: two sides that meet; step: corbelled,
  // a stone further in each layer; flat: a lintel.
  const CHAIN = {
    facet: { 6: [[2, 4], [4, 2]], 8: [[4, 4], [4, 2]], 10: [[2, 4], [4, 4], [4, 2]], 14: [[2, 4], [4, 4], [4, 2], [4, 2]] },
    point: { 4: [[2, 4], [2, 4]], 6: [[2, 4], [4, 4]], 8: [[4, 4], [4, 4]], 10: [[2, 4], [4, 4], [4, 4]], 12: [[4, 4], [4, 4], [4, 4]] },
  };
  function chain(kind, half) {
    const t = CHAIN[kind];
    if (!t) return null;
    if (kind == 'point' && !t[half]) return half > 12 ? chain('facet', half) : t[half - 1] ? null : null;
    const n = Object.keys(t).map(Number).filter((v) => v <= half).pop();
    return n ? t[n] : null;
  }
  const rise = (kind, w) => (kind == 'round' ? 4 : kind == 'step' ? min(6, floor(w / 4)) : kind == 'flat' ? 0 : (chain(kind, floor(w / 2)) ?? [[0, 4]]).reduce((s, q) => s + q[1], 0));
  function arch(m, l, a, b, j0, j1, y0, spring, kind, c, body = c) {
    // (body: what fills in over the slants, if that is not their own colour.)
    const w = j1 - j0,
      up = rise(kind, w),
      top = spring + up,
      put = (u0, v0, u1, v1, f) => (l == 0 ? f(a, v0, u0, b, v1, u1) : f(u0, v0, a, u1, v1, b)); // u level, v up
    put(j0, y0, j1, top, m.cut);
    if (kind == 'flat') return top;
    if (kind == 'step') {
      const n = up;
      for (let i = 0; i < n; i++) {
        const s = round(((i + 1) / n) ** 1.4 * (w / 2 - 2));
        put(j0, spring + i, j0 + s, spring + i + 1, (...q) => m.box(...q, c)), put(j1 - s, spring + i, j1, spring + i + 1, (...q) => m.box(...q, c));
      }
      return top;
    }
    const links = kind == 'round' ? null : chain(kind, floor(w / 2)),
      list = links ?? [[4, 4]];
    for (const s of [0, 1]) {
      let d = 0,
        v = spring;
      for (const [du, dv] of list) {
        const u = s ? j1 - d - du : j0 + d;
        if (v + dv < top) put(u, v + dv, u + du, top, (...q) => m.box(...q, body));
        l == 0 ? m.wedge(0, a, b, v, u, dv, du, 1, s, c, !links) : m.wedge(2, a, b, u, v, du, dv, s, 1, c, !links);
        (d += du), (v += dv);
      }
    }
    return top;
  }
  // An upright post of the solid with cut corners, w wide, its middle at (x, z): from 12 wide up nearly round, under that eight-sided.
  function drum(m, x, z, w, y0, y1, c) {
    const o = w / 2,
      n = w >= 12 ? 6 : 4;
    m.box(x - o, y0, z - o + n, x + o, y1, z + o - n, c), m.box(x - o + n, y0, z - o, x + o - n, y1, z + o, c);
    for (const a of [0, 1]) for (const b of [0, 1]) {
      const X = (i, d) => (a ? x + o - i - d : x - o + i), // i tiles in from the corner, d long
        Z = (j, d) => (b ? z + o - j - d : z - o + j);
      if (n == 6) {
        m.box(X(2, 4), y0, Z(2, 4), X(2, 4) + 4, y1, Z(2, 4) + 4, c);
        m.wedge(1, y0, y1, X(2, 4), Z(0, 2), 4, 2, 1 - a, 1 - b, c), m.wedge(1, y0, y1, X(0, 2), Z(2, 4), 2, 4, 1 - a, 1 - b, c);
      } else m.wedge(1, y0, y1, X(0, 4), Z(0, 4), 4, 4, 1 - a, 1 - b, c);
    }
  }
  // Leaning foot against a wall along axis l from a to b, whose face is at p and looks to the side out (1 or -1): 2 out, 4 high.
  const batter = (m, l, a, b, p, out, y, c, deep = 2, high = 4) => {
    const u = out > 0 ? p : p - deep;
    // (the axes of a wedge go in the order x, y, z)
    l == 0 ? m.wedge(0, a, b, y, u, high, deep, 0, out > 0 ? 0 : 1, c) : m.wedge(2, a, b, u, y, deep, high, out > 0 ? 0 : 1, 0, c);
  };
  // Teeth along the edge of a flat top, from a to b along axis l, a tile thick from p on: 4 wide with gaps of about 2. They need
  // three layers of the same wall right under them, or no block could hold them.
  function teeth(m, l, a, b, p, y, h, c) {
    const L = b - a,
      n = max(1, round((L + 2) / 6)),
      gap = n > 1 ? (L - 4 * n) / (n - 1) : 0;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? round(a + i * (4 + gap)) : round(a + L / 2 - 2);
      l == 0 ? m.box(u, y, p, u + 4, y + h, p + 1, c) : m.box(p, y, u, p + 1, y + h, u + 4, c);
    }
  }
  // A walk on top of a wall or tower, its floor at y: a parapet a tile thick that starts two layers lower, where it stands out of the
  // wall, with teeth or plain. The rectangle is the parapet's outside.
  function crown(m, x0, z0, x1, z1, y, c, h = 1) {
    m.box(x0, y - 1, z0, x1, y, z1, c);
    for (const [a, b, d, e] of [[x0, z0, x1, z0 + 1], [x0, z1 - 1, x1, z1], [x0, z0, x0 + 1, z1], [x1 - 1, z0, x1, z1]]) m.box(a, y - 2, b, d, y + (h ? 1 : 2), e, c);
    if (!h) return;
    for (const z of [z0, z1 - 1]) teeth(m, 0, x0, x1, z, y + 1, h, c);
    for (const x of [x0, x1 - 1]) teeth(m, 2, z0, z1, x, y + 1, h, c);
  }

  // ==== the map's materials ==========================================================================================
  const WOODEN = { meadow: 40, autumn: 40, winter: 40, desert: 40 };
  function hash(...q) {
    let v = 2166136261;
    for (const s of q.join('|')) v = Math.imul(v ^ s.charCodeAt(0), 16777619);
    return v >>> 0;
  }
  // o -> what things are made of. L is the look the kit of tm_autodeco_facade.js builds with: one scheme for the whole map, the one
  // nearest to the order's stone and roof.
  function style(o) {
    const LOOKS = root.TM.autodecoLand?.LOOKS ?? {},
      name = o.look && (F.SCHEMES[o.look] || LOOKS[o.look]) ? o.look : o.theme == 'desert' ? 'sandstone' : 'castle',
      wild = name == 'wild' || name == 'wildSand',
      sand = o.theme == 'desert',
      base0 = LOOKS[name]?.[0] ?? {},
      scheme = F.SCHEMES[name] ? name : sand ? 'sandstone' : 'timber',
      list = F.SCHEMES[scheme],
      worth = (s) => (o.stone && s[2] == o.stone ? 4 : 0) + (o.roof && s[3] == o.roof ? 6 : 0) + (o.stone && s[0] == o.stone ? 1 : 0),
      best = max(...list.map(worth)),
      s = list.find((q) => worth(q) == best),
      fam = Object.keys(F.FAMILIES).filter((f) => F.FAMILIES[f].looks.includes(scheme) && !F.FAMILIES[f].tall),
      L = F.dress({ ...base0, theme: o.theme, stock: !!o.stock }, s, fam[hash(name, o.theme, o.roof) % fam.length] ?? 'town');
    if (o.roof) L.roof = o.roof;
    if (o.stone && ['castle', 'marble', 'sandstone'].includes(scheme)) L.wall = L.gable = L.stone = o.stone;
    else if (o.stone) L.stone = o.stone;
    F.mend(L);
    L.frame = L.trim = L.corner;
    F.frames(L);
    const rock = sand ? 34 : 1,
      stone = o.stone ?? L.stone,
      // The second stone: one step lighter or darker, never a colour of its own.
      trim = ({ castle: { 1: 1, 2: 1, 3: 3 }, adobe: { 3: 2, 2: 3, 34: 3 } }[scheme] ?? { 1: 1, 2: 1, 3: 34, 34: 3, 40: 3, 32: 1, 33: 2 })[stone] ?? 1;
    return {
      name, wild, sand, stock: !!o.stock, L, stone, trim, rock: o.rock ?? (o.form == 'ice' ? 2 : rock), ground: o.groundColor ?? { winter: 2, desert: 3 }[o.theme] ?? 36, wall: L.wall, roof: o.roof ?? L.roof, wood: WOODEN[o.theme] ?? 40, post: name == 'east' ? 33 : WOODEN[o.theme] ?? 40,
      accent: o.accent ?? { castle: 33, timber: 33, alpine: 33, east: 33, adobe: 37, sandstone: 37, marble: 38 }[name] ?? 34, dark: 32, snow: o.theme == 'winter',
      leaf: o.leaf ?? { autumn: 33, winter: 2, desert: 1 }[o.theme] ?? 36,
    };
  }
  // The room over a road for an order: jambs z0 and z1, D the deck over the layer it stands on.
  // off: how far the driving line lies from the piece's own middle, which stands on whole tiles.
  function road(o, off = 0, least = 8) {
    let z0 = floor(off - (o.left ?? 3) + 0.05) - 1,
      z1 = ceil(off + (o.right ?? 3) - 0.05) + 1;
    while (z1 - z0 < least || (z1 - z0) % 2) abs(z0) <= z1 ? z0-- : z1++;
    const D = max(0, round((o.deck ?? o.y) - o.y));
    return { z0, z1, W: z1 - z0, D, clear: max(6, o.clear ?? 6) };
  }

  // ==== land, rock and plants ========================================================================================
  // A soft noise of its own for every piece: about -1 to 1, wide in tiles.
  function noise(r) {
    const a = Array.from({ length: 6 }, () => r() * 6.28),
      b = Array.from({ length: 3 }, () => r() * 6.28);
    return (x, z, wide = 12) => {
      let v = 0;
      for (let i = 0; i < 3; i++) {
        const q = (6.28 / wide) * (0.8 + i * 0.55);
        v += sin(x * q * cos(b[i]) + z * q * sin(b[i]) + a[i]) * cos(z * q * cos(b[i]) - x * q * sin(b[i]) + a[i + 3]) / (1 + i * 0.6);
      }
      return clamp(v / 1.3, -1, 1);
    };
  }
  // A wall of a length cut into pieces of 4 to 7 tiles.
  function cuts(r, a, b, lo = 4, hi = 7) {
    const out = [a];
    for (let u = a; b - u > hi; ) out.push((u += min(b - u - lo, r.int(lo, hi))));
    out.push(b);
    return out;
  }
  // Rock the way people build it: lumps that lean on each other, each with its own height, their sides battered, their corners cut off and
  // their tops slanted at the slopes the main game's blocks have, covered by the sculptor when the piece is finished (rocks()). top(x, z)
  // gives the height wanted at a place (0 or less: nothing there), y0 where it starts, cap the colour of what lies on its ledges.
  // band: a second colour in level courses (sandstone). Until then its tiles stand in the solid under a mark (MARK over their colour), so
  // that arches can be cut through it and plants find the ground.
  function crag(m, r, x0, z0, x1, z1, y0, top, c, { cap = 0, band = 0, cut = 0.7, size = 7, foot = null, least = 3, way = null, more = [] } = {}) {
    const xs = cuts(r, x0, x1, 4, size),
      cells = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      const zs = cuts(r, z0, z1, 4, size);
      for (let j = 0; j + 1 < zs.length; j++) {
        const [a, b, d, e] = [xs[i], xs[i + 1], zs[j], zs[j + 1]],
          h = round(top((a + b) / 2, (d + e) / 2));
        // (way: [z0, z1] of a road that is cut through it afterwards; elsewhere it stands on nothing that is taken.)
        if (h - y0 >= least && (!m.free || (way && d < way[1] && e > way[0]) || m.free(a, y0, d, b, h, e))) cells.push({ a, b, d, e, h, f: foot ? foot(a, d, b, e) : y0 });
      }
    }
    // Next to each other either as high or two and more apart: a ledge a tile high looks like a mistake.
    for (const p of cells) for (const q of cells) if (p != q && abs(p.h - q.h) == 1 && p.a <= q.b && q.a <= p.b && p.d <= q.e && q.d <= p.e) p.h = q.h;
    return heap(m, r, cells, y0, c, { cap, band, cut, more });
  }
  // Lumps from a list of cells { a, b (x), d, e (z), f (foot), h (top), down: hanging, its broken side below }.
  function heap(m, r, cells, y0, c, { cap = 0, band = 0, cut = 0.7, more = [] } = {}) {
    // (more: lumps the caller wants in any case, as [x0, z0, x1, z1, foot, height].)
    for (const [a, d, b, e, f, h] of more) cells.push({ a, b, d, e, h, f, plain: true });
    for (const p of cells) m.box(p.a, p.f, p.d, p.b, p.h, p.e, c + MARK);
    if (band) for (const p of cells) for (let y = y0 + 5; y < p.h - 2; y += 9) m.tint(p.a, y, p.d, p.b, y + 2, p.e, band);
    if (cap) for (const p of cells) m.tint(p.a, p.h - 1, p.d, p.b, p.h, p.e, cap);
    const height = (x, z) => {
      let h = y0;
      for (const p of cells) if (x >= p.a && x < p.b && z >= p.d && z < p.e) h = max(h, p.h);
      return h;
    };
    // (A hanging one is worked out standing on its head.)
    const deep = (x, z) => cells.reduce((h, p) => (x >= p.a && x < p.b && z >= p.d && z < p.e ? max(h, -p.f) : h), -99);
    for (const p of cells) {
      p.lump = p.down ? lump(r, { ...p, h: -p.f, f: -p.h }, deep, cut).map((q) => [q[0], -q[1], q[2], q[3]]) : lump(r, p, height, cut);
      (p.c = c), (p.cap = cap), (p.band = band), (p.y0 = y0), (p.bay = p.bay ?? null);
    }
    (m.lumps ??= []).push(...cells);
    // A high face is not one plane: a second lump stands before its foot, a tile further out than the upper part.
    for (const p of cells) {
      if (p.down || p.plain) continue;
      const mx = (p.a + p.b) >> 1,
        mz = (p.d + p.e) >> 1,
        out = [height(p.a - 1, mz), height(p.b, mz), height(mx, p.d - 1), height(mx, p.e)].map((h) => p.h - h >= 9);
      if (!out.some(Boolean) || p.b - p.a < 5 || p.e - p.d < 5) continue;
      const y = round(p.f + (p.h - p.f) * (0.35 + 0.3 * r())),
        up = { ...p, a: p.a + out[0], b: p.b - out[1], d: p.d + out[2], e: p.e - out[3] };
      m.lumps.push({ ...p, h: y, cap: 0, lump: lump(r, { ...p, h: y }, (x, z) => (height(x, z) >= p.h ? y : min(y, height(x, z))), 0.5) });
      p.lump = lump(r, up, height, cut);
      // (its sides that are not open still run into what stands beside them)
      for (const q of p.lump) for (const [i, n] of [[1, [1, 0]], [0, [-1, 0]], [3, [0, 1]], [2, [0, -1]]]) if (out[i] && q[0] == n[0] && q[2] == n[1] && !q[1]) q[3] = [-up.a, up.b, -up.d, up.e][i];
    }
    return { cells, height };
  }
  // One lump: the planes [nx, ny, nz, d] that bound it. A side with something as high beside it stays upright and runs a tile into it.
  const R2 = sqrt(0.5),
    R5 = sqrt(0.2);
  function lump(r, p, height, cut) {
    const P = [[0, 1, 0, p.h], [0, -1, 0, -p.f]],
      mx = (p.a + p.b) >> 1,
      mz = (p.d + p.e) >> 1,
      tall = p.h - p.f,
      wide = min(p.b - p.a, p.e - p.d),
      sides = [[1, 0, p.b, height(p.b, mz)], [-1, 0, -p.a, height(p.a - 1, mz)], [0, 1, p.e, height(mx, p.e)], [0, -1, -p.d, height(mx, p.d - 1)]].map(([nx, nz, e, o]) => ({ nx, nz, e, fall: p.plain ? 0 : p.h - o }));
    for (const s of sides) {
      const open = s.fall >= 3;
      if (!open) s.e++;
      else if (!p.plain && s.fall >= 5 && wide >= 6 && r() < 0.4) s.e--;
      P.push([s.nx, 0, s.nz, s.e]);
      if (!open || r() > cut) continue;
      const y = p.h - s.fall;
      if (s.fall >= 6 && r() < 0.65) {
        // It leans back from some height on: 2 up for 1 in.
        const from = max(y, round(p.h - min(s.fall, wide) * (0.7 + 0.6 * r())));
        P.push([s.nx * 2 * R5, R5, s.nz * 2 * R5, (2 * s.e + from) * R5]);
      } else if (r() < 0.6) {
        const k = r.int(2, min(4, s.fall));
        P.push([s.nx * R2, R2, s.nz * R2, (s.e + p.h - k) * R2]);
      } else P.push([s.nx * R5, 2 * R5, s.nz * R5, (s.e + 2 * p.h - wide * (0.4 + 0.3 * r())) * R5]);
    }
    for (const s of sides.slice(0, 2)) for (const t of sides.slice(2)) if (s.fall >= 3 && t.fall >= 3) {
      const k = wide >= 5 && r() < 0.93 ? 4 : 0; // (as wide as the half block that fills it)
      if (tall >= 3 && k) P.push([s.nx * R2, 0, t.nz * R2, (s.e + t.e - k) * R2]);
    }
    return P;
  }
  // The marked rock of a piece as blocks: what its lumps fill, less what was cut out of it or built over since.
  function rocks(m, k) {
    const all = m.lumps ?? [];
    if (!all.length) return;
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9],
      at = new Map();
    for (const p of all) {
      const q = [p.a - 1, p.f, p.d - 1, p.b + 1, p.h, p.e + 1];
      for (let i = 0; i < 3; i++) (lo[i] = min(lo[i], q[i])), (hi[i] = max(hi[i], q[i + 3]));
      for (let x = floor((p.a - 3) / 4); x <= floor((p.b + 3) / 4); x++) for (let z = floor((p.d - 3) / 4); z <= floor((p.e + 3) / 4); z++) {
        const w = x * 4096 + z;
        at.has(w) ? at.get(w).push(p) : at.set(w, [p]);
      }
    }
    // (Nobody sees the blind side: it is left open.)
    if (m.blind == 1) for (const p of all) if (p.a <= lo[0] + 2) for (const q of p.lump) if (q[0] == -1) q[3] += 9;
    // What a tile is now: rock (or never was any), cut out, or taken.
    const free = new Map(),
      state = (x, y, z) => {
        const w = m.V.get(((x + 512) * 1024 + y + 256) * 1024 + z + 512);
        // (wary: a tile further from everything that is taken, when the piece came too near the first time.)
        const open = !m.free || (m.wary ? m.free(x - 1, y, z - 1, x + 2, y + 1, z + 2) : m.free(x, y, z, x + 1, y + 1, z + 1));
        if (w >= MARK) return open ? 1 : 0;
        if (w) return 2;
        if (all.some((p) => x >= p.a && x < p.b && z >= p.d && z < p.e && y >= p.f && y < p.h)) return 0;
        if (m.hole && z >= m.hole[0] && z < m.hole[1] && y < m.hole[2]) return 0;
        return open ? 1 : 0;
      },
      is = (x, y, z) => {
        const w = ((x + 512) * 1024 + y + 256) * 1024 + z + 512;
        if (!free.has(w)) free.set(w, state(x, y, z));
        return free.get(w);
      };
    const model = {
      box: [[lo[0] - (m.blind == 1 ? 0 : 1), hi[0] + 1], [0, hi[1] - lo[1] + 1], [lo[2] - 1, hi[2] + 1]], col: 0,
      d(x, v, z) {
        const y = v + lo[1],
          near = at.get(floor(x / 4) * 4096 + floor(z / 4));
        if (!near) return 9;
        let d = 9,
          own = null,
          up = 9;
        for (const p of near) {
          let e = -99;
          for (let i = 0, l = p.lump; i < l.length && e < d; i++) {
            const q = l[i],
              v = q[0] * x + q[1] * y + q[2] * z - q[3];
            if (v > e) e = v;
          }
          if (e < d) (d = e), (own = p);
        }
        if (d > 1.2) return d;
        if (own.cap && y > own.f + 2 && y > own.h - 1.01) {
          for (const p of near) {
            let e = -99;
            for (const q of p.lump) e = max(e, q[0] * x + q[1] * (own.h + 0.3) + q[2] * z - q[3]);
            up = min(up, e);
          }
        } else up = -1;
        this.col = up > 0 ? own.cap : own.band && y > own.y0 + 5 && (y - own.y0 - 5) % 9 < 2 ? own.band : own.c;
        // A corner between open tiles only is out of bounds, one at the edge of the open lies in the surface.
        let worst = 2,
          most = 0;
        for (let a = x % 1 ? floor(x) : x - 1; a <= x; a++)
          for (let b = y % 1 ? floor(y) : y - 1; b <= y; b++)
            for (let c = z % 1 ? floor(z) : z - 1; c <= z; c++) {
              if (b < lo[1]) continue;
              const v = is(a, b, c);
              if (v < worst) worst = v;
              if (v > most) most = v;
            }
        return !most ? max(d, 0.9) : !worst ? max(d, 0) : d;
      },
    };
    const s = sculpt(model, { least: m.fine ?? 5, rough: m.fine > 7, out: 0.5, skin: 1 });
    for (const p of s.parts) k.parts.push({ ...p, y: p.y + lo[1] });
    m.share = s.share;
  }
  // Trees and stones: one part of our own each, or built of stock blocks. They are laid at the end and touch no wall.
  const OWN = { Tree: 5288, TreeBig: 5289, TreeHuge: 5290, TreeTall: 5292, Pine: 5294, PineTall: 5295, PineSmall: 5293, Palm: 5296, TreeDead: 5297, Bush: 5299, BushBig: 5300, Cactus: 5302, Boulder: 5279, BoulderBig: 5280, Rock: 5277, Rocks: 5282, IceSpire: 5325, TreeGiant: 5326, PineGiant: 5327 };
  function plant(k, P, r0, name, x, y, z, bay) {
    // (dice of its own: with blocks of ours or without, the rest of the piece comes out the same.)
    const r = E().rng(hash(name, round(x), y, round(z)) || 1);
    const rocky = /Rock|Boulder|Ice/.test(name),
      // (1 is a plant's own green.)
      c = rocky ? P.rock : P.sand ? 1 : P.snow ? 2 : P.leaf == 36 ? 1 : P.leaf;
    (k.plants ??= []).push((P.stock ? root.TM.autodecoNature.make(name, c, r).map((p) => ({ ...p, x: p.x + round(x), y: p.y + y, z: p.z + round(z) })) : [{ id: OWN[name] ?? OWN.Tree, x: round(x), y, z: round(z), rot: r.int(0, 3), axis: 0, color: c }]).map((p) => (bay == null ? p : { ...p, bay })));
  }
  // The plants that do not stand in a wall: up to two tiles of one may touch what was built. Where the rock under one came out a little
  // lower or higher than planned it moves with it; what then stands on nothing is left out.
  function rooted(plants, parts, land) {
    const key = (t) => t.join(),
      any = new Set(parts.flatMap((p) => E().worldTiles(p).map(key))),
      full = new Set(parts.flatMap((p) => (p.id == S.BlockBridge ? [] : E().worldTiles(p).map(key)))),
      out = [];
    for (const g of plants) {
      const y0 = min(...g.map((p) => p.y)),
        foot = g.filter((p) => p.y == y0),
        x = round(foot.reduce((s, p) => s + p.x, 0) / foot.length),
        z = round(foot.reduce((s, p) => s + p.z, 0) / foot.length),
        held = (y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].filter(([a, b]) => any.has(key([x + a, y - 1, z + b])) || land(x + a, z + b) >= y).length,
        over = (y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => any.has(key([x + a, y, z + b])));
      let y = y0;
      while (over(y) && y < y0 + 3) y++;
      while (!held(y) && y > y0 - 6) y--;
      if (held(y)) out.push(y == y0 ? g : g.map((p) => ({ ...p, y: p.y + y - y0 })));
    }
    return out.filter((g) => new Set(g.flatMap((p) => E().worldTiles(p).map(key)).filter((t) => full.has(t))).size < 3);
  }
  const treeOf = (P, r, big = false) => (P.sand ? 'Palm' : P.snow || P.name == 'alpine' ? (big ? 'PineTall' : r.pick(['Pine', 'PineTall'])) : big ? 'TreeBig' : r.pick(['Tree', 'TreeBig', 'Tree']));
  // A finished build of the other files, its middle at (x, z), standing on y, turned by t quarter turns.
  function graft(k, b, x, y, z, t = 0) {
    for (const p of b.parts) {
      const q = E().turnPart(p, t);
      k.parts.push({ ...q, x: q.x + x, y: q.y + y, z: q.z + z });
    }
  }
  // The first build of a kind that keeps to the room, its forms tried in the order the dice give.
  // How small each form can come out [across, deep, high, parts], measured: those that never fit are not built only to be thrown away.
  const LEAST = {
    barn: { b1: [50, 27, 27, 729], b2: [40, 23, 17, 613], b3: [33, 23, 27, 452], b4: [32, 31, 22, 713] }, well: { w1: [12, 12, 10, 81], w2: [14, 14, 13, 64], w3: [12, 8, 8, 43], w4: [14, 14, 18, 157] },
    camp: { p1: [48, 38, 11, 364], p2: [45, 36, 17, 423], p3: [36, 37, 25, 597] }, boat: { b1: [8, 25, 26, 164], b2: [6, 25, 32, 112], b3: [28, 16, 10, 83], b4: [8, 34, 36, 313] }, market: { t1: [33, 20, 43, 677], t2: [39, 17, 29, 681], t3: [31, 22, 15, 422] },
    obelisk: { o1: [16, 16, 51, 341], o2: [18, 17, 24, 155], o3: [16, 16, 48, 374] }, tower: { l1: [14, 14, 38, 328], l2: [14, 13, 36, 287], l3: [14, 13, 27, 286], l4: [14, 15, 37, 340], l5: [14, 13, 30, 286] },
    church: { k1: [18, 42, 43, 777], k2: [29, 34, 44, 878], k3: [16, 20, 25, 355], k4: [31, 36, 40, 881] }, windmill: { w1: [28, 21, 46, 687], w2: [28, 24, 49, 790], w3: [28, 29, 32, 401] }, lighthouse: { g1: [20, 22, 49, 570], g2: [24, 32, 46, 572], g3: [37, 16, 42, 791] },
    pagoda: { g1: [24, 26, 39, 1388], g2: [22, 24, 42, 1021], g3: [32, 25, 28, 1232], g4: [24, 24, 40, 1108] }, temple: { p1: [38, 46, 31, 916], p2: [28, 44, 31, 1152], p3: [30, 30, 37, 778] }, pyramid: { y1: [42, 45, 39, 731], y2: [38, 48, 19, 421], y3: [42, 45, 32, 847] },
  };
  function fit(P, r, kind, w, d, h, parts, forms = F.FORMS[kind] ?? [null]) {
    const list = [...forms],
      from = r.int(0, list.length - 1);
    let low = null;
    const never = new Set(); // forms that came out far too large
    // (One form comes out in several sizes: up to three throws each.)
    for (let i = 0; i < 3 * list.length; i++) {
      const n = list[(from + i) % list.length],
        t = LEAST[kind]?.[n];
      if (never.has(n)) continue;
      if (t && (t[0] - 2 > w + 1 || t[1] - 2 > d + 1 || t[2] - 2 > h + 2 || t[3] * 0.8 > parts * 1.3)) continue;
      let b = null;
      try {
        b = B.make(kind, E().rng(r.int(1, 1e9)), { look: { ...P.L }, form: list[(from + i) % list.length] });
      } catch (e) {} // (a form that cannot be built in this look: the next one)
      if (!b || b.loose > 6) continue;
      const [[a0, a1], [, H], [c0, c1]] = b.box;
      if (c1 - c0 > w + 4 || a1 - a0 > d + 4 || H > h + 6 || b.parts.length > parts * 1.8) never.add(n);
      if (c1 - c0 <= w + 1 && a1 - a0 <= d + 1 && H <= h + 2) {
        if (b.parts.length <= parts) return { ...b, form: list[(from + i) % list.length] };
        if (!low || b.parts.length < low.parts.length) low = { ...b, form: list[(from + i) % list.length] };
      }
    }
    return low && low.parts.length <= parts * 1.3 ? low : null;
  }

  // Pairs of parts in two colours with faces in one plane over each other that can be seen from outside: what B.planes() finds, but
  // fast enough to be asked again after every repair: only colours change in between, so which faces lie in one plane is worked out
  // once, and whether two of them can be seen when they first have two colours. Gives a function.
  const facesOf = new Map(),
    tilesOf = new Map(); // shape -> its tiles: [x, y, z, filled, the sides whose middle it closes as bits in the order of N6]
  // The air round a build, let in through every tile that is not full and every side that nothing closes: asks (x, y, z).
  function outside(list) {
    if (!list.length) return () => true;
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const [p, s] of list) for (let i = 0; i < 3; i++) (lo[i] = min(lo[i], floor(s.lo[i] + p['xyz'[i]]) - 1)), (hi[i] = max(hi[i], ceil(s.hi[i] + p['xyz'[i]]) + 1));
    const [a, b, c] = [0, 1, 2].map((i) => hi[i] - lo[i] + 1),
      shut = new Uint8Array(a * b * c), // sides closed; 64: full
      open = new Uint8Array(a * b * c),
      at = (x, y, z) => ((x - lo[0]) * b + y - lo[1]) * c + z - lo[2];
    for (const [p, s] of list) {
      if (!tilesOf.has(s)) {
        const t = [],
          inside = (q, e) => s.planes.every(([u, v, w, d]) => u * q[0] + v * q[1] + w * q[2] < d + e);
        for (let x = floor(s.lo[0]); x < s.hi[0]; x++) for (let y = floor(s.lo[1]); y < s.hi[1]; y++) for (let z = floor(s.lo[2]); z < s.hi[2]; z++) {
          const full = [0.02, 0.98].every((u) => [0.02, 0.98].every((v) => [0.02, 0.98].every((w) => inside([x + u, y + v, z + w], 0))));
          let bits = full ? 64 : 0;
          N6.forEach((n, i) => inside([x + 0.5 + n[0] / 2, y + 0.5 + n[1] / 2, z + 0.5 + n[2] / 2], 1e-3) && (bits |= 1 << i));
          if (bits) t.push([x, y, z, bits]);
        }
        tilesOf.set(s, t);
      }
      for (const [x, y, z, bits] of tilesOf.get(s)) shut[at(x + p.x, y + p.y, z + p.z)] |= bits;
    }
    const step = [b * c, -b * c, c, -c, 1, -1],
      queue = new Int32Array(a * b * c);
    let n = 1;
    open[0] = 1;
    for (let h = 0; h < n; h++) {
      const i = queue[h],
        z = i % c,
        y = floor(i / c) % b,
        x = floor(i / (b * c)),
        go = [x + 1 < a, x > 0, y + 1 < b, y > 0, z + 1 < c, z > 0];
      for (let e = 0; e < 6; e++) {
        const j = i + step[e];
        if (!go[e] || open[j] || shut[j] & 64 || shut[i] & (1 << e) || shut[j] & (1 << (e ^ 1))) continue;
        (open[j] = 1), (queue[n++] = j);
      }
    }
    return (x, y, z) => x < lo[0] || y < lo[1] || z < lo[2] || x > hi[0] || y > hi[1] || z > hi[2] || open[at(x, y, z)] == 1;
  }
  // A way a face looks has a number, far enough from the next for all planes that look that way.
  const facings = new Map(),
    numberOf = (name) => facings.get(name) ?? (facings.set(name, (facings.size + 1) * 4194304), facings.size * 4194304);
  function clashing(parts) {
    const of = B.shapes(),
      cells = new Map(),
      at = new Map(),
      pairs = [], // [face, face, what they share: x0, x1, y0, y1, seen?]
      ck = (x, y, z) => ((x + 4096) * 8192 + z + 4096) * 2048 + y + 1024,
      within = ([p, s], q) => s.planes.every(([a, b, c, d]) => a * (q[0] - p.x) + b * (q[1] - p.y) + c * (q[2] - p.z) < d + 1e-3);
    const list = parts.map((p) => [p, of(p)]).filter((q) => q[1]);
    // (Both are made when the first two faces in one plane are found.)
    let air = null;
    const look = () => {
      for (const q of list) {
        const [p, s] = q;
        for (let x = floor(s.lo[0]); x < s.hi[0]; x++) for (let y = floor(s.lo[1]); y < s.hi[1]; y++) for (let z = floor(s.lo[2]); z < s.hi[2]; z++) {
          const w = ck(x + p.x, y + p.y, z + p.z);
          cells.has(w) ? cells.get(w).push(q) : cells.set(w, [q]);
        }
      }
      return outside(list);
    };
    for (const q of list) {
      const [p, s] = q,
        P = [p.x, p.y, p.z];
      if (!facesOf.has(s)) facesOf.set(s, s.planes.map(([a, b, c, d]) => {
        const n = [a, b, c],
          m = [0, 1, 2].reduce((g, i) => (abs(n[i]) > abs(n[g]) + 1e-3 ? i : g), 0),
          [u, w] = [0, 1, 2].filter((i) => i != m),
          v = s.verts.filter((t) => abs(a * t[0] + b * t[1] + c * t[2] - d) < 0.02).map((t) => [t[u], t[w]]),
          mid = [0, 1].map((i) => v.reduce((g, t) => g + t[i], 0) / v.length);
        v.sort((e, t) => Math.atan2(e[1] - mid[1], e[0] - mid[0]) - Math.atan2(t[1] - mid[1], t[0] - mid[0]));
        return { n, m, u, w, d, v, name: numberOf(n.map((t) => round(t * 50)).join()), bb: [min(...v.map((t) => t[0])), max(...v.map((t) => t[0])), min(...v.map((t) => t[1])), max(...v.map((t) => t[1]))] };
      }));
      for (const f of facesOf.get(s)) {
        const D = f.d + f.n[0] * P[0] + f.n[1] * P[1] + f.n[2] * P[2],
          e = { q, f, D, x: P[f.u], y: P[f.w] },
          plane = f.name + round(D * 20);
        for (let t = -1; t < 2; t++) for (const g of at.get(plane + t) ?? []) {
          if (abs(g.D - D) > 0.03) continue;
          const x0 = max(e.x + f.bb[0], g.x + g.f.bb[0]),
            x1 = min(e.x + f.bb[1], g.x + g.f.bb[1]),
            y0 = max(e.y + f.bb[2], g.y + g.f.bb[2]),
            y1 = min(e.y + f.bb[3], g.y + g.f.bb[3]);
          if (x1 - x0 < 0.02 || y1 - y0 < 0.02) continue;
          pairs.push([e, g, x0, x1, y0, y1, null]);
        }
        at.has(plane) ? at.get(plane).push(e) : at.set(plane, [e]);
      }
    }
    const inside = (h, a, b) => {
      const v = h.f.v;
      for (let i = 0, j = v.length - 1; i < v.length; j = i++) if (!((v[i][0] - v[j][0]) * (b - h.y - v[j][1]) - (v[i][1] - v[j][1]) * (a - h.x - v[j][0]) > -1e-6)) return false;
      return true;
    };
    const shows = ([e, g, x0, x1, y0, y1]) => {
      const f = e.f,
        o = [0, 0, 0];
      for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
        const a = x0 + ((i + 0.5) / 20) * (x1 - x0),
          b = y0 + ((j + 0.5) / 20) * (y1 - y0);
        if (!inside(e, a, b) || !inside(g, a, b)) continue;
        (o[f.u] = a), (o[f.w] = b), (o[f.m] = (max(e.D, g.D) - f.n[f.u] * a - f.n[f.w] * b) / f.n[f.m]);
        for (let h = 0; h < 3; h++) o[h] += f.n[h] * 0.035;
        air ??= look();
        if (o[1] > 0.05 && air(floor(o[0]), floor(o[1]), floor(o[2])) && !(cells.get(ck(floor(o[0]), floor(o[1]), floor(o[2]))) ?? []).some((h) => within(h, o))) return true;
      }
      return false;
    };
    return () => {
      const out = [];
      for (const c of pairs) if (c[0].q[0].color != c[1].q[0].color && (c[6] ??= shows(c))) out.push([c[1].q[0], c[0].q[0]]);
      return out;
    };
  }

  // The strict look of the kit, B.planes(), at a build that may go down below layer 0: pairs of its parts.
  function strict(parts) {
    const list = parts.filter((p) => p.id < 1000),
      low = list.reduce((g, p) => min(g, ...E().worldTiles(p).map((t) => t[1])), 0),
      from = new Map(list.map((p) => [{ ...p, y: p.y - low }, p]));
    return B.planes([...from.keys()]).map((q) => q.parts.map((p) => from.get(p)));
  }

  // Slanted rock in two colours: where one lies in the other's plane the colour there is most of takes over. A plant that does so is left out.
  // Asked of the finished piece, already turned, because a face that can just be seen from one side may not be from the other.
  function mended(parts) {
    const much = new Map();
    for (const p of parts) if (!p.plant) much.set(p.color, (much.get(p.color) ?? 0) + 1);
    for (let turn = 0; turn < 14; turn++) {
      const bad = strict(parts);
      if (!bad.length) break;
      const out = new Set(bad.flat().filter((p) => p.plant).map((p) => p.plant));
      for (const [a, b] of bad) if (!a.plant && !b.plant && a.color != b.color) (much.get(a.color) - much.get(b.color) || b.color - a.color) > 0 ? (b.color = a.color) : (a.color = b.color);
      if (out.size) parts = parts.filter((p) => !out.has(p.plant));
    }
    return parts;
  }

  // ==== the last look ================================================================================================
  // What hangs in the air goes, and where two colours would lie in one plane one of them gives way: the thinner part of the two.
  function finish(list, afloat, apart, land = () => 0, inside = []) {
    const of = B.shapes(),
      cells = list.map((p) => {
        const s = of(p);
        return s ? s.pts.map((q) => [floor(q[0] / 2 + p.x + 0.01), floor(q[1] / 2 + p.y + 0.01), floor(q[2] / 2 + p.z + 0.01)]) : E().worldTiles(p);
      }),
      key = (x, y, z) => ((x + 1024) * 2048 + y + 1024) * 2048 + z + 1024,
      group = [...list, ...inside].map((_, i) => i),
      top = (i) => {
        while (group[i] != i) i = group[i] = group[group[i]];
        return i;
      },
      owner = new Map();
    let low = 1e9;
    cells.forEach((t, i) => t.forEach((q) => {
      const w = key(...q),
        o = owner.get(w);
      low = min(low, q[1]);
      o == null ? owner.set(w, i) : (group[top(i)] = top(o));
    }));
    // Hidden tiles of the solid are not laid, but join what lies round them.
    inside.forEach((q, n) => {
      const w = key(...q),
        i = list.length + n;
      owner.has(w) ? (group[top(i)] = top(owner.get(w))) : owner.set(w, i);
    });
    for (const [w, i] of owner) for (const s of [1, 2048, 4194304]) {
      const o = owner.get(w + s);
      if (o != null) group[top(i)] = top(o);
    }
    const size = new Map(),
      down = new Set();
    cells.forEach((t, i) => (size.set(top(i), (size.get(top(i)) ?? 0) + 1), t.some((q) => q[1] <= max(low, land(q[0], q[2]))) && down.add(top(i))));
    const most = [...size].sort((a, b) => b[1] - a[1])[0]?.[0],
      // (apart: pieces of a row, each held by the road's own wall or its own feet.)
      parts = list.filter((_, i) => (afloat ? top(i) == most : apart ? size.get(top(i)) >= 4 || down.has(top(i)) : down.has(top(i))));
    const thin = (p) => (p.id == S.BlockBridge || p.id == S.PillarMiddle ? 1 : 0);
    const clashes = clashing(parts);
    for (let turn = 0; turn < 14; turn++) {
      const bad = clashes();
      if (!bad.length) break;
      // After two turns the colour there is more of wins, so that it comes to an end.
      const share = new Map();
      if (turn > 1) for (const p of parts) share.set(p.color, (share.get(p.color) ?? 0) + 1);
      const n = new Map();
      for (const b of bad) for (const p of b) n.set(p, (n.get(p) ?? 0) + 1);
      const done = new Set();
      for (const [a, b] of bad) {
        if (done.has(a) || done.has(b) || a.color == b.color) continue;
        const lose = turn > 1 ? (share.get(a.color) - share.get(b.color) || b.color - a.color) > 0 ? b : a : thin(a) != thin(b) ? (thin(a) ? a : b) : n.get(a) > n.get(b) ? a : b;
        lose.color = (lose == a ? b : a).color;
        done.add(a), done.add(b);
      }
    }
    return { parts, loose: list.length - parts.length };
  }
  // ==== shared bits of building ======================================================================================
  // A pointed roof over a round or square tower w wide: eight sides, h high, made by the sculptor and kept for the next one.
  const spires = new Map();
  function spire(k, x, z, y, w, h, c, sides = 8) {
    const key = [w, h, sides].join();
    if (!spires.has(key)) {
      const o = w / 2,
        t = hypot(o, h),
        N = Array.from({ length: sides }, (_, i) => [cos((i * 2 * PI) / sides), sin((i * 2 * PI) / sides)]);
      spires.set(key, sculpt({
        box: [[-ceil(o) - 1, ceil(o) + 1], [0, h + 1], [-ceil(o) - 1, ceil(o) + 1]], col: 0,
        d(a, b, e) {
          this.col = 1;
          let v = -b - 0.01;
          for (const [n, q] of N) v = max(v, ((a * n + e * q) * h + b * o - o * h) / t);
          return v;
        },
      }, { out: 0.45, least: 4, skin: 1.2 }).parts);
    }
    // (no board of the roof where the rod on its top comes out)
    for (const p of spires.get(key)) if (p.id != S.BlockBridge || abs(p.x) + abs(p.z) > 2) k.parts.push({ ...p, x: p.x + x, y: p.y + y, z: p.z + z, color: c });
    k.rod(1, x, y + h - 2, z, 5, 1);
    return y + h;
  }
  // The windows of a wall U wide, evenly spread between its ends: openings for the kit's facade.
  const bays = (U, v, w = 2, type = 'side', gap = 6, edge = 2) => {
    const n = max(1, floor((U - 2 * edge - w) / gap) + 1),
      list = [];
    for (let i = 0; i < n; i++) list.push({ type, u: round(U / 2 - w / 2 + (i - (n - 1) / 2) * gap), v });
    return list;
  };
  // A narrow dark slit in the solid, seen on the face at p along axis l.
  const slit = (m, l, u, y, p, c = 32, h = 4) => {
    for (let i = 0; i < h; i++) for (let d = 0; d < 4; d++) l == 2 ? m.has(p + d, y + i, u) && m.set(p + d, y + i, u, c) : m.has(u, y + i, p + d) && m.set(u, y + i, p + d, c);
  };
  // A wall that runs on from a gate into the land, side s (-1 or 1), from z on, len long, lower with every stretch.
  function wing(m, f, P, s, z, len, h, t = 4, tops = 'teeth') {
    let y = h;
    const n = max(1, round(len / 8));
    for (let i = 0; i < n; i++) {
      const a = round((len * i) / n),
        b = round((len * (i + 1)) / n),
        [lo, hi] = s > 0 ? [z + a, z + b] : [z - b, z - a],
        g = f.ground(-t / 2, lo, t / 2, hi);
      if (y - g < 3 || hi - lo < 4) break;
      m.box(-t / 2, g, lo, t / 2, y, hi, P.stone);
      if (tops == 'teeth') for (const x of [-t / 2, t / 2 - 1]) m.box(x, y, lo, x + 1, y + 1, hi, P.stone), teeth(m, 2, lo, hi, x, y + 1, 1, P.stone);
      // A buttress at the far end takes the step down.
      const e = s > 0 ? hi - 2 : lo - 2;
      if (y - g > 4) m.box(-t / 2 - 2, g, e, t / 2 + 2, y - 3, e + 4, P.stone);
      y -= 2 + f.r.int(0, 2);
    }
  }

  // ==== gates ========================================================================================================
  // f: { z0, z1, W, D, clear, d, pw (room for a pier each side), wing (room past it), top (highest layer), r, ground(x0, z0, x1, z1) }.
  // Every form draws a whole gate across the road and gives nothing back; it may ask for more room than there is by returning false.
  const pickArch = (r, W, list) => r.pick(list.filter((n) => n == 'round' ? W <= 20 : n == 'point' ? chain('point', W / 2) : n == 'facet' ? W >= 12 : true).concat(W > 20 ? ['facet'] : []));
  // The wall with the way through, wd deep: an inner arch and round it, a tile out and a tile higher, an outer one at both faces.
  function passage(m, f, P, kind, { wd, over, side = 3 }) {
    const { z0, z1, D, clear, W } = f,
      spring = D + max(5, clear - 1),
      up = rise(kind, W),
      top = spring + up,
      T = top + over,
      x = wd / 2;
    m.box(-x, f.low, z0 - side, x, T, z1 + side, P.stone);
    if (wd >= 8 && kind != 'flat') {
      arch(m, 0, x - 2, x, z0 - 1, z1 + 1, f.low, spring + 1, kind == 'point' ? 'flat' : kind, P.trim);
      arch(m, 0, -x, 2 - x, z0 - 1, z1 + 1, f.low, spring + 1, kind == 'point' ? 'flat' : kind, P.trim);
      if (kind == 'point') (m.box(x - 2, spring + 1, z0 - 1, x, top + 1, z1 + 1, P.stone), m.box(-x, spring + 1, z0 - 1, 2 - x, top + 1, z1 + 1, P.stone), arch(m, 0, -x, x, z0, z1, f.low, spring, kind, P.stone));
      else arch(m, 0, 2 - x, x - 2, z0, z1, f.low, spring, kind, P.stone);
    } else arch(m, 0, -x, x, z0, z1, f.low, spring, kind, P.stone);
    return { spring, top, T };
  }
  // Glass in the solid with a frame of rods: w by h (4 or more) on the face at p that looks to the side out, along axis l.
  function pane(k, m, P, l, out, p, u, y, w, h, o = {}) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let d = 0; d < 4; d++) {
      const q = out > 0 ? p - 1 - d : p + d;
      l == 2 ? m.has(q, y + j, u + i) && m.set(q, y + j, u + i, o.c ?? P.L.glass) : m.has(u + i, y + j, q) && m.set(u + i, y + j, q, o.c ?? P.L.glass);
    }
    const s = k.side(l, out, p),
      jamb = o.jamb ?? (P.L.jamb == 2 ? 1 : P.L.jamb);
    for (let i = 0; i <= w; i += w > 4 ? 3 : w > 2 ? 2 : 1) s.rodV(u + i, y, h, jamb);
    for (let j = 2; j < h; j += 3) s.rodH(u, y + j, w, jamb);
    if (o.sill !== 0 && w <= 2) s.shelf(u - 1, y, 4, o.sill ?? P.L.lintel);
    if (o.hood && w <= 2) s.tip(u - 1, y + h, o.hood, 1);
  }
  // A round post 4 wide of crossed plates, on a foot and under a head.
  function column(k, x, z, y0, y1, c, trim = c) {
    if (y1 - y0 < 6) return;
    k.box(x - 1, y0 + 1, z - 2, x, y1 - 1, z + 2, c), k.box(x, y0 + 1, z - 2, x + 1, y1 - 1, z + 2, c);
    k.box(x - 2, y0 + 1, z - 1, x + 2, y1 - 1, z, c), k.box(x - 2, y0 + 1, z, x + 2, y1 - 1, z + 1, c);
    k.box(x - 2, y0, z - 2, x + 2, y0 + 1, z + 2, trim), k.box(x - 2, y1 - 1, z - 2, x + 2, y1, z + 2, trim);
  }
  // A house storey on top of a gate: walls with windows all round and its roof, the ridge along axis l.
  function storey(k, P, { x0, z0, x1, z1, y, V = 6, l, roof = 'gable', out = 2, light = true }) {
    const L = P.L,
      wide = (U) => bays(U, 1, U >= 12 ? 4 : 2, U >= 12 ? 'main' : 'side', U >= 12 ? 7 : 6, 3);
    k.box(x0 - 1, y, z0 - 1, x1 + 1, y + 1, z1 + 1, L.band);
    k.body({ x0, z0, x1, z1, V, y0: y + 1, foot: false, front: wide(z1 - z0), back: wide(z1 - z0), left: wide(x1 - x0), right: wide(x1 - x0) }, L);
    const Y = y + 1 + V;
    if (roof == 'gable') {
      const span = l == 2 ? [x0 - 2, x1 + 2] : [z0 - 2, z1 + 2],
        ends = [light ? 'light' : 'gable', light ? 'light' : 'gable'];
      return k.gable(l, span, l == 2 ? [z0 - 1, z1 + 1] : [x0 - 1, x1 + 1], Y - 1, L, { ends });
    }
    k.box(x0 - 1, Y, z0 - 1, x1 + 1, Y + 1, z1 + 1, L.band);
    return k.hipped(x0 - out, z0 - out, x1 + out, z1 + out, Y + 1, L);
  }
  // A half ball of the sculptor's.
  function dome(k, x, z, y, w, c, tall = 1) {
    const key = 'dome' + w + tall,
      o = w / 2;
    if (!spires.has(key)) spires.set(key, sculpt({ box: [[-ceil(o) - 1, ceil(o) + 1], [0, ceil(o * tall) + 1], [-ceil(o) - 1, ceil(o) + 1]], col: 0, d(a, b, e) { this.col = 1; return max(-b - 0.01, hypot(a, b / tall, e) - o); } }, { out: 0.4, least: 4, skin: 1.2 }).parts);
    for (const p of spires.get(key)) if (p.id != S.BlockBridge || abs(p.x) + abs(p.z) > 2) k.parts.push({ ...p, x: p.x + x, y: p.y + y, z: p.z + z, color: c });
    k.rod(1, x, y + round(o * tall) - 1, z, 4, 1);
  }
  // Ends of beams that look out of a wall, in a row.
  const beamEnds = (k, l, out, p, a, b, y, c, step = 2) => {
    const s = k.side(l, out, p);
    for (let u = a + 1; u < b; u += step) s.rodOut(u, y, 1, c);
  };
  const GATES = {
    castle: {
      // Two towers with a walk between them.
      twin(k, m, f, P) {
        const { r, z0, z1, d } = f,
          kind = pickArch(r, f.W, ['round', 'point', 'facet', 'round']),
          w = min(f.pw, 12) & ~1,
          round0 = w == 12 && f.d >= 12 && r() < 0.65,
          off = round0 ? 1 : 0,
          wd = max(4, min(d - 2, w - 2)) & ~1,
          { top, T } = passage(m, f, P, kind, { wd, over: r.int(4, 5) }),
          x = wd / 2,
          H = T + r.int(4, 8),
          roofed = r() < 0.6;
        m.box(-x - 1, T - 2, z0 - 2, x + 1, T - 1, z1 + 2, P.trim);
        crown(m, -x - 1, z0 - 2, x + 1, z1 + 2, T + 1, P.stone);
        for (const [i, z] of [z0 - off - w / 2, z1 + off + w / 2].entries()) {
          const g = f.ground(-w / 2, z - w / 2, w / 2, z + w / 2),
            o = w / 2;
          if (round0) {
            drum(m, 0, z, w, g, H, P.stone), drum(m, 0, z, w + 2, g, g + 4, P.stone);
            if (!roofed) drum(m, 0, z, w + 2, H - 2, H + 2, P.stone);
          } else {
            m.box(-o, g, z - o, o, H, z + o, P.stone), m.box(-o - 1, T - 2, z - o - 1, o + 1, T - 1, z + o + 1, P.trim);
            // The foot leans out, but not into the road.
            for (const s of [1, -1]) batter(m, 2, z - o, z + o, s * o, s, g, P.stone);
            batter(m, 0, -o, o, i ? z + o : z - o, i ? 1 : -1, g, P.stone);
            if (roofed) m.box(-o - 1, H - 1, z - o - 1, o + 1, H, z + o + 1, P.trim);
          }
          for (const s of [1, -1]) for (const y of [max(g + 5, T - 7), T + 2]) if (y + 4 < H) slit(m, 2, z + (s > 0 ? -1 : 0), y, s > 0 ? o - 4 : -o);
          if (roofed) spire(k, 0, z, H, w + 3, round((w + 2) * (0.7 + 0.5 * f.dice[0])), P.roof, round0 ? 8 : 4);
          else if (round0) {
            for (const s of [0, 1]) m.box(s ? o : -o - 1, H + 2, z - 2, s ? o + 1 : -o, H + 3, z + 2, P.stone), m.box(-2, H + 2, s ? z + o : z - o - 1, 2, H + 3, s ? z + o + 1 : z - o, P.stone);
            m.cut(-o + 2, H, z - o + 2, o - 2, H + 2, z + o - 2);
          } else crown(m, -o - 1, z - o - 1, o + 1, z + o + 1, H + 1, P.stone);
          if (f.wing >= 8) wing(m, f, P, i ? 1 : -1, i ? z + o : z - o, f.wing, T - 3);
        }
        flags(k, P, f, H + 1, roofed ? null : [z0 - w / 2, z1 + w / 2]);
        return true;
      },
      // One broad tower over the road with buttresses, a row of windows and its own roof.
      keep(k, m, f, P) {
        const { r, z0, z1 } = f,
          d = max(8, min(f.d, 14)) & ~1,
          side = min(6, f.pw - 2),
          { top, T } = passage(m, f, P, pickArch(r, f.W, ['round', 'point', 'facet']), { wd: d, over: 11, side }),
          x = d / 2,
          a = z0 - side,
          b = z1 + side,
          roofed = r() < 0.7;
        for (const s of [1, -1]) {
          for (const z of [a - 1, b - 3]) {
            const g = f.ground(-x - 3, z, x + 3, z + 4),
              [p, q] = s > 0 ? [x, x + 2] : [-x - 2, -x];
            m.box(p, g, z, q, top - 2, z + 4, P.stone), m.wedge(2, z, z + 4, p, top - 2, 2, 4, s > 0 ? 0 : 1, 0, P.stone);
          }
          const n = max(2, floor((b - a - 6) / 6)),
            y = T - 7;
          for (let i = 0; i < n; i++) pane(k, m, P, 2, s, s * x, round(a + (b - a) * ((i + 0.5) / n)) - 1, y, 2, 5, { hood: P.stone });
          m.box(s > 0 ? x : -x - 1, y - 2, a, s > 0 ? x + 1 : -x, y - 1, b, P.stone);
        }
        m.box(-x - 1, y0(f) + 0, a - 1, x + 1, y0(f) + 2, b + 1, P.stone), m.cut(-x - 1, y0(f), z0, x + 1, y0(f) + 2, z1);
        if (roofed) {
          m.box(-x - 1, T - 1, a - 1, x + 1, T, b + 1, P.trim);
          const l = b - a > d + 4 && r() < 0.6 ? 2 : 0;
          l == 2 || b - a > 26 ? k.gable(2, [-x - 2, x + 2], [a - 1, b + 1], T, P.L, { ends: ['gable', 'gable'] }) : k.gable(0, [a - 2, b + 2], [-x - 1, x + 1], T, P.L, { ends: ['light', 'light'] });
        } else {
          crown(m, -x - 1, a - 1, x + 1, b + 1, T, P.stone);
          // Little towers on the corners.
          for (const s of [1, -1]) for (const z of [a, b]) m.box(s * x - 2, T - 5, z - 2, s * x + 2, T + 4, z + 2, P.stone), spire(k, s * x, z, T + 4, 6, 7, P.roof, 4);
        }
        if (f.wing >= 4) for (const s of [-1, 1]) wing(m, f, P, s, s > 0 ? b : a, f.wing + 4, top - 1);
        return true;
      },
    },
    timber: {
      // A house of beams over a stone passage, the ridge across the road or with its gable to the driver.
      house(k, m, f, P) {
        const { r, z0, z1 } = f,
          d = max(8, min(f.d, 14)) & ~1,
          side = min(6, f.pw),
          { T } = passage(m, f, P, pickArch(r, f.W, ['round', 'facet', 'round']), { wd: d, over: 1, side }),
          x = d / 2,
          a = z0 - side,
          b = z1 + side,
          front = b - a <= 26 && r() < 0.6;
        for (const s of [1, -1]) for (const [z, i] of [[a, 0], [b, 1]]) batter(m, 2, i ? z - 4 : z, i ? z : z + 4, s * x, s, f.ground(-x, a, x, b), P.stone);
        const top = storey(k, P, { x0: -x, z0: a, x1: x, z1: b, y: T, l: front ? 0 : 2 });
        for (const s of [1, -1]) for (let z = a; z <= b; z += 4) k.side(2, s, s * x).rodOut(min(z, b), T - 1, 1, 40);
        if (!front) for (const s of [1, -1]) k.crossGable(k.side(2, s, s * x, a, T + 1), round((b - a) / 2) - 4, 8, 6, P.L, min(6, x + 1));
        if (r() < 0.6) k.chimney(0, -2, a + 3, T + 6, top + 1, P.L);
        if (f.wing >= 4) for (const s of [-1, 1]) wing(m, f, P, s, s > 0 ? b : a, f.wing, 6 + f.D, 4, '');
        return true;
      },
      // Two stone piers with pointed roofs and a roofed walk of wood between them.
      walk(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          w = min(10, f.pw) & ~1,
          o = w / 2,
          y = D + clear + 2,
          H = y + 7;
        for (const [z, i] of [[z0 - o, 0], [z1 + o, 1]]) {
          const g = f.ground(-o, z - o, o, z + o);
          m.box(-o, g, z - o, o, H - 6, z + o, P.stone);
          for (const s of [1, -1]) batter(m, 2, z - o, z + o, s * o, s, g, P.stone);
          m.box(-o - 1, H - 7, z - o - 1, o + 1, H - 6, z + o + 1, P.trim);
          k.body({ x0: -o, z0: z - o, x1: o, z1: z + o, V: 6, y0: H - 6, foot: false, front: bays(w, 1), back: bays(w, 1), left: bays(w, 1), right: bays(w, 1) }, P.L);
          k.box(-o - 1, H, z - o - 1, o + 1, H + 1, z + o + 1, P.L.band);
          spire(k, 0, z, H + 1, w + 3, w + round(f.dice[1] * 4), P.roof, 4);
          if (f.wing >= 4) wing(m, f, P, i ? 1 : -1, i ? z + o : z - o, f.wing, H - 8, 4, '');
        }
        // The walk: two beams, a floor, posts and rails, a low roof.
        for (const x of [-3, 2]) m.box(x, y - 2, z0 - 1, x + 1, y + 2, z1 + 1, P.wood);
        m.box(-3, y, z0, 3, y + 1, z1, P.wood);
        for (const [x, q] of [[-3, -1], [3, 1]]) for (let z = z0; z <= z1; z += 4) k.rod(1, x, y + 2, min(z, z1), 4, 40);
        k.box(-4, y + 5, z0 - 0, 4, y + 6, z1 + 0, P.L.band);
        k.gable(2, [-5, 5], [z0, z1], y + 6, P.L, { ends: ['open', 'open'] });
        return true;
      },
    },
    east: {
      // Red posts on stone, a room with a rail over them and one wide roof over the other.
      romon(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          x = max(4, min(6, floor(f.d / 2))),
          s0 = min(8, f.pw),
          a = z0 - s0,
          b = z1 + s0,
          y = D + clear + 3, // (the tie beam hangs three lower)
          c = P.post,
          two = r() < 0.65;
        for (const [p, q] of [[a, z0], [z1, b]]) {
          const g = f.ground(-x - 1, p, x + 1, q);
          m.box(-x - 1, g, p - (p == a ? 1 : 0), x + 1, max(2, D + 1), q + (q == b ? 1 : 0), P.stone);
          for (const e of [-x, x - 4]) for (const z of [p, q - 2]) m.box(e, max(2, D + 1), z, e + 4, y, z + 2, c);
          m.box(-1, max(2, D + 1), p + 2, 1, y, q - 2, P.wall);
        }
        for (const e of [-x, x - 2]) m.box(e, y - 3, a - 2, e + 2, y - 2, b + 2, c), m.box(e, y - 3, a, e + 2, y + 1, b, c);
        k.box(-x - 1, y + 1, a - 1, x + 1, y + 2, b + 1, c);
        const t = k.hip(-x - 4, a - 4, x + 4, b + 4, y + 2, P.roof, two ? 2 : 99);
        if (!two) return ridge(k, P, a, b, t), true;
        const Y = y + 4,
          X = x - 1;
        k.box(-X - 1, Y, a + 1, X + 1, Y + 1, b - 1, c);
        const S = k.sides(-X, a + 2, X, b - 2, Y + 1),
          U = b - a - 4;
        for (const s of [S.front, S.back]) {
          k.facade(s, U, 5, bays(U, 0, 4, 'lattice', 6, 3), { ...P.L, corner: c });
          for (let u = 0; u <= U; u += 4) s.rodV(min(u, U), 0, 2, 40, false, 1);
          s.shelf(0, 2, U, c, 0);
        }
        for (const s of [S.left, S.right]) k.facade(s, 2 * X, 5, [], { ...P.L, corner: c });
        k.box(-X - 1, Y + 6, a + 1, X + 1, Y + 7, b - 1, c);
        ridge(k, P, a, b, k.hip(-X - 4, a - 2, X + 4, b + 2, Y + 7, P.roof));
        return true;
      },
      // A gate house in a white wall with a tiled coping that runs on to both sides.
      wall(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          x = max(4, min(5, floor(f.d / 2))),
          y = D + clear + 3, // (the tie beam hangs three lower)
          c = P.post,
          a = z0 - 4,
          b = z1 + 4;
        for (const z of [a, z1]) {
          const g = f.ground(-x, z, x, z + 4);
          m.box(-x - 1, g, z - (z == a ? 1 : 0), x + 1, max(2, D + 1), z + (z == a ? 4 : 5), P.stone);
          for (const e of [-x, x - 4]) m.box(e, max(2, D + 1), z + 1, e + 4, y + 1, z + 3, c);
        }
        for (const e of [-x + 1, x - 2]) m.box(e, y - 3, a - 2, e + 1, y + 1, b + 2, c);
        k.box(-x - 1, y + 1, a - 1, x + 1, y + 2, b + 1, c);
        ridge(k, P, a, b, k.hip(-x - 4, a - 5, x + 4, b + 5, y + 2, P.roof));
        for (const [s, z] of [[-1, a], [1, b]]) for (let i = 0, h = D + 7, len = max(8, f.pw + f.wing - 4); i < len - 3; i += 8, h -= 1) {
          const n = min(8, len - i),
            [p, q] = s > 0 ? [z + i, z + i + n] : [z - i - n, z - i],
            g = f.ground(-1, p, 1, q);
          if (q - p < 4 || h - g < 5) break;
          m.box(-2, g, p, 2, g + 2, q, P.stone), m.box(-1, g + 2, p, 1, h, q, 2);
          for (const t of [0, 1]) k.slope(t ? 0 : -4, p, t ? 4 : 0, q, h, t ? 0 : 1, P.roof);
        }
        return true;
      },
    },
    adobe: {
      // Two leaning towers of clay, beams looking out of them, a pointed way through.
      kasbah(k, m, f, P) {
        const { r, z0, z1, D } = f,
          w = min(f.pw, 12) & ~1,
          o = w / 2,
          wd = max(4, w - 4),
          { T } = passage(m, f, P, pickArch(r, f.W, ['point', 'round', 'facet']), { wd, over: r.int(5, 6) }),
          x = wd / 2,
          high = r.int(5, 9);
        crown(m, -x, z0 - 2, x, z1 + 2, T, P.stone, 0);
        beamEnds(k, 2, 1, x, z0, z1, T - 3, 40), beamEnds(k, 2, -1, -x, z0, z1, T - 3, 40);
        for (const [z, i] of [[z0 - o, 0], [z1 + o, 1]]) {
          const g = f.ground(-o, z - o, o, z + o),
            H = T + high - (i == (r() < 0.5 ? 1 : 0) ? 0 : r.pick([0, 0, 3]));
          m.box(-o, g, z - o, o, H, z + o, P.stone);
          for (const s of [1, -1]) batter(m, 2, z - o, z + o, s * o, s, g, P.stone);
          batter(m, 0, -o, o, i ? z + o : z - o, i ? 1 : -1, g, P.stone);
          // The top of it: corners that stand up, a dark band of small openings, beams.
          for (const [p, q] of [[-o, z - o], [o - 4, z - o], [-o, z + o - 1], [o - 4, z + o - 1]]) m.box(p, H - 3, q, p + 4, H + 1, q + 1, P.stone);
          for (const [p, q] of [[-o, z - o], [-o, z + o - 4], [o - 1, z - o], [o - 1, z + o - 4]]) m.box(p, H - 3, q, p + 1, H + 1, q + 4, P.stone);
          for (const s of [1, -1]) {
            beamEnds(k, 2, s, s * o, z - o, z + o, H - 3, 40), beamEnds(k, 2, s, s * o, z - o, z + o, g + 8, 40);
            for (const u of [-3, 2]) slit(m, 2, z + u, H - 9, s > 0 ? o - 4 : -o, 32, 4);
            k.side(2, s, s * o).boardH(z - o + 1, H - 11, w - 2, P.accent);
          }
          if (f.wing >= 4) wing(m, f, P, i ? 1 : -1, i ? z + o : z - o, f.wing, T - 5, 4, '');
        }
        return true;
      },
      // A gate house with a dome over the way.
      dome(k, m, f, P) {
        const { r, z0, z1 } = f,
          side = min(6, f.pw),
          a = z0 - side,
          b = z1 + side,
          d = max(8, min(f.d, 14)) & ~1,
          x = d / 2,
          { T } = passage(m, f, P, pickArch(r, f.W, ['point', 'round', 'facet']), { wd: d, over: 4, side });
        crown(m, -x - 1, a - 1, x + 1, b + 1, T, P.stone, 0);
        const w = min(d, 12),
          c = (z0 + z1) / 2;
        m.box(-w / 2, T, c - w / 2, w / 2, T + 4, c + w / 2, P.L.wall == P.stone ? P.trim : P.L.wall);
        dome(k, 0, c, T + 4, w, P.accent, 0.95);
        for (const z of [a + 2, b - 2]) for (const s of [1, -1]) {
          m.box(s * (x - 2) - 2, T, z - 2, s * (x - 2) + 2, T + 6, z + 2, P.stone);
          k.box(s * (x - 2) - 3 + (s < 0 ? 0 : 0), T + 6, z - 3, s * (x - 2) + 3, T + 7, z + 3, P.trim);
          spire(k, s * (x - 2), z, T + 7, 5, 4, P.accent, 4);
        }
        for (const s of [1, -1]) {
          const u = k.side(2, s, s * x);
          u.boardH(a + 1, T - 3, b - a - 2, P.accent);
          for (const z of [a + 2, b - 4]) pane(k, m, P, 2, s, s * x, z, T - 10, 2, 4, { sill: P.accent });
        }
        if (f.wing >= 4) for (const s of [-1, 1]) wing(m, f, P, s, s > 0 ? b : a, f.wing + side - 6, T - 7, 4, '');
        return true;
      },
    },
    sandstone: {
      // Two heavy towers that lean back, a lower lintel between them, a cornice that curls out at the top.
      pylon(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          w = min(f.pw, 14) & ~1,
          x = max(4, min(6, floor(f.d / 2))),
          y = D + clear + 1,
          H = y + 4 + r.int(7, 10),
          c = P.stone;
        for (const [a, b, i] of [[z0 - w, z0, 0], [z1, z1 + w, 1]]) {
          const g = f.ground(-x, a, x, b),
            out = i ? b : a;
          m.box(-x + 1, g, a + (i ? 0 : 1), x - 1, H, b - (i ? 1 : 0), c);
          // Leaning back: twice a tile further in on its way up.
          for (const s of [1, -1]) {
            batter(m, 2, a, b, s * (x - 1), s, g, c);
            m.box(s > 0 ? x - 1 : -x, g, a, s > 0 ? x : 1 - x, g + round((H - g) * 0.45), b, c);
            batter(m, 2, a, b, s * x, s, g, c, 2, 4);
          }
          batter(m, 0, 1 - x, x - 1, i ? b - 1 : a + 1, i ? 1 : -1, g, c);
          cornice(m, 1 - x, a + (i ? 0 : 1), x - 1, b - (i ? 1 : 0), H, c, P.trim);
          for (const s of [1, -1]) {
            const u = k.side(2, s, s * (x - 1)),
              mid = (a + b) / 2;
            for (const e of w >= 10 ? [-3, 3] : [0]) k.rod(1, s * (x + 2), g, mid + e, H - g + 3, 40), k.beam(0, 1, s > 0 ? x + 2 : -x - 6, H + 1, mid + e + 1, 4, P.accent), k.beam(0, 1, s > 0 ? x + 2 : -x - 6, H, mid + e + 1, 4, P.accent);
            for (const v of [H - 4, H - 8]) u.boardH(a + 2, v, w - 4, v == H - 4 ? P.accent : P.trim);
          }
        }
        m.box(2 - x, y, z0 - 1, x - 2, y + 4, z1 + 1, c), cornice(m, 2 - x, z0, x - 2, z1, y + 4, c, P.trim, true);
        const mid = (z0 + z1) / 2;
        for (const s of [1, -1]) {
          const u = k.side(2, s, s * (x - 2));
          u.boardH(mid - 6 < z0 ? z0 : mid - 6, y + 2, min(12, z1 - z0), P.accent), u.plate(mid - 2, y, P.trim, 1);
        }
        return true;
      },
      // Columns in two rows with a long stone over them.
      hall(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          x = max(6, min(9, floor(f.d / 2))),
          y = D + clear + 1,
          rows = f.pw >= 10 ? [2, 8] : [2];
        const s0 = rows.at(-1) + 3;
        for (const s of [0, 1]) {
          const [a, b] = s ? [z1, z1 + s0] : [z0 - s0, z0],
            g = f.ground(-x, a, x, b);
          m.box(-x, g, a, x, max(1, D), b, P.stone);
          for (const q of rows) for (const e of x >= 8 ? [2 - x, 0, x - 2] : [2 - x, x - 2]) column(k, e, s ? z1 + q : z0 - q, max(1, D), y, P.stone, P.trim);
        }
        m.box(-x, y, z0 - s0, x, y + 2, z1 + s0, P.stone);
        // (one lower than the beam's top: the cornice rests against it.)
        cornice(m, -x, z0 - s0, x, z1 + s0, y + 1, P.stone, P.trim);
        for (const s of [1, -1]) k.side(2, s, s * x).boardH(z0 - s0 + 2, y, z1 - z0 + 2 * s0 - 4, P.accent);
        return true;
      },
    },
    marble: {
      // An arch of honour: columns before the piers, a high attic, sometimes a gable.
      triumph(k, m, f, P) {
        const { r, z0, z1, D } = f,
          side = max(6, min(10, f.pw)) & ~1,
          d = max(6, min(f.d - 4, 10)) & ~1,
          x = d / 2,
          a = z0 - side,
          b = z1 + side,
          { top, T } = passage(m, f, P, pickArch(r, f.W, ['round', 'round', 'facet']), { wd: d, over: 3, side });
        m.box(-x - 1, T - 1, a - 1, x + 1, T, b + 1, P.trim);
        m.box(-x, T, a, x, T + 5, b, P.stone);
        m.box(-x - 1, T + 5, a - 1, x + 1, T + 6, b + 1, P.trim);
        for (const s of [1, -1]) {
          for (const z of side >= 10 ? [a + 2, z0 - 2, z1 + 2, b - 2] : [(a + z0) / 2, (b + z1) / 2]) {
            const g = f.ground(-x - 4, z - 2, x + 4, z + 2);
            m.box(s > 0 ? x : -x - 4, g, z - 2, s > 0 ? x + 4 : -x, D + 2, z + 2, P.stone);
            column(k, s * (x + 2), z, D + 2, T - 1, P.stone, P.trim);
            m.box(s > 0 ? x : -x - 4, T - 1, z - 2, s > 0 ? x + 4 : -x, T, z + 2, P.trim);
          }
          const u = k.side(2, s, s * x),
            c = (z0 + z1) / 2;
          for (const v of [1, 3]) u.boardH(c - 6, T + v, 12, P.accent);
        }
        if (r() < 0.5 && b - a <= 30) k.gable(0, [a - 1, b + 1], [-x, x], T + 6, { ...P.L, gable: P.stone, verge: P.trim });
        return true;
      },
    },
  };
  const y0 = (f) => f.low;
  // What closes a roof along its ridge, with turned-up ends.
  function ridge(k, P, a, b, t) {
    const n = b - a - 8;
    if (n >= 4) k.box(-1 - 1, t - 1, a + 4, 2, t, b - 4, P.roof), k.rod(2, 0, t, a + 4, n, 1);
  }
  // A cornice that stands out two tiles over four layers, straight up from the wall under it, with a flat stone on it. low: over a
  // way through, only to the front and the back.
  function cornice(m, x0, z0, x1, z1, y, c, trim, low = false) {
    m.box(x0, y, z0, x1, y + 4, z1, c);
    m.wedge(2, z0, z1, x1, y, 2, 4, 0, 1, c), m.wedge(2, z0, z1, x0 - 2, y, 2, 4, 1, 1, c);
    if (!low) m.wedge(0, x0, x1, y, z1, 4, 2, 1, 0, c), m.wedge(0, x0, x1, y, z0 - 2, 4, 2, 1, 1, c);
    const e = low ? 0 : 2;
    m.box(x0 - 2, y + 4, z0 - e, x1 + 2, y + 5, z1 + e, trim);
  }
  GATES.alpine = GATES.timber;
  function flags(k, P, f, y, zs) {
    if (!zs) return;
    for (const z of zs) {
      k.beam(1, 2, 0, y - 1, z, 8, 32);
      for (const v of [4, 5]) k.beam(0, 1, -4, y + v, z + 1, 4, P.accent);
    }
  }

  // ==== landmarks ====================================================================================================
  // The front looks along +x, the middle of the foot is the origin. f.w across the front, f.d deep, f.h high: the room there is.
  // A tower of the solid, square or eight-sided or nearly round, with its foot, its course, its slits and its head.
  function turret(k, m, P, r, x, z, w, y0, H, { round: rnd = false, roof = true, tall = 1, course = 0, slits = true } = {}) {
    const o = w / 2;
    if (rnd && w >= 8) {
      drum(m, x, z, w, y0, H, P.stone);
      if (w >= 12 || !roof) drum(m, x, z, w + 2, H - 2, H + (roof ? 0 : 1), roof ? P.trim : P.stone);
    } else {
      m.box(x - o, y0, z - o, x + o, H, z + o, P.stone);
      if (course) m.box(x - o - 1, course, z - o - 1, x + o + 1, course + 1, z + o + 1, P.trim);
      if (roof) m.box(x - o - 1, H - 1, z - o - 1, x + o + 1, H, z + o + 1, P.trim);
    }
    if (slits) for (const [l, s] of [[2, 1], [2, -1], [0, 1], [0, -1]]) for (let y = y0 + 6; y + 6 < H; y += 9) slit(m, l, (l == 2 ? z : x) - 1 + (s > 0 ? 0 : 1), y, (l == 2 ? x : z) + (s > 0 ? o - 4 : -o));
    if (roof) return spire(k, x, z, H, w + 3, round((w + 2) * tall), P.roof, rnd && w >= 8 ? 8 : 4);
    if (rnd && w >= 8) {
      const e = o + 1;
      for (const s of [0, 1]) m.box(s ? x + e - 1 : x - e, H + 1, z - 2, s ? x + e : x - e + 1, H + 2, z + 2, P.stone), m.box(x - 2, H + 1, s ? z + e - 1 : z - e, x + 2, H + 2, s ? z + e : z - e + 1, P.stone);
      return H + 2;
    }
    crown(m, x - o - 1, z - o - 1, x + o + 1, z + o + 1, H, P.stone);
    return H + 2;
  }
  // A door in the solid's face at p looking along +x: an arch filled with dark, a frame round it.
  function portal(k, m, P, p, z, y, w, h, c = P.wood) {
    const kind = w >= 8 ? 'round' : 'flat';
    m.box(p, y, z - w / 2 - 2, p + 1, y + h + (kind == 'round' ? 6 : 2), z + w / 2 + 2, P.trim);
    if (kind == 'round') arch(m, 0, p - 3, p + 1, z - w / 2, z + w / 2, y, y + h, 'round', P.trim), m.box(p - 4, y, z - w / 2, p - 3, y + h + 4, z + w / 2, c);
    else m.cut(p - 3, y, z - w / 2, p + 1, y + h, z + w / 2), m.box(p - 4, y, z - w / 2, p - 3, y + h, z + w / 2, c);
  }
  // A flag on a pole.
  const banner = (k, P, x, y, z) => {
    k.beam(1, 2, x, y, z, 8, 32);
    for (const v of [5, 6]) k.beam(0, 1, x - 4, y + v, z + 1, 4, P.accent);
  };
  const MARKS = {
    keep: {
      // A tall square keep between corner towers of uneven height, a lower house before it.
      donjon(k, m, f, P) {
        const { r } = f,
          W = 2 * floor(min(f.w - 6, 20) / 2),
          D = 2 * floor(min(f.d - 6, 20) / 2);
        if (W < 10 || D < 10 || f.h < 20) return false;
        const H = min(f.h - 8, 32) - r.int(0, 3),
          a = W / 2,
          b = D / 2,
          t = min(8, 2 * floor((f.w - W) / 2) + 2) >= 8 ? 8 : 6,
          rnd = t == 8 && r() < 0.6,
          mid = 6 + r.int(4, 7),
          roofs = r() < 0.6;
        m.box(-b, 0, -a, b, H, a, P.stone);
        m.box(-b - 1, mid, -a - 1, b + 1, mid + 1, a + 1, P.trim);
        for (const s of [1, -1]) batter(m, 2, -a, a, s * b, s, 0, P.stone), batter(m, 0, -b, b, s * a, s, 0, P.stone);
        // Storeys: a row of windows in the upper two, slits below.
        for (const [l, U, p] of [[2, W, b], [0, D, a]]) for (const s of [1, -1]) {
          const n = max(1, floor((U - 6) / 5));
          for (let i = 0; i < n; i++) {
            const u = round(-U / 2 + ((i + 0.5) * U) / n) - 1;
            pane(k, m, P, l, s, s * p, u, H - 8, 2, 4, { hood: P.trim });
            if (H - 17 > mid + 2) pane(k, m, P, l, s, s * p, u, H - 16, 2, 4, { sill: 0 });
          }
        }
        if (roofs) {
          m.box(-b - 1, H - 1, -a - 1, b + 1, H, a + 1, P.trim);
          const l = W >= D ? 2 : 0;
          l == 2 ? k.gable(2, [-b - 2, b + 2], [-a - 1, a + 1], H, P.L, { ends: ['gable', 'gable'] }) : k.gable(0, [-a - 2, a + 2], [-b - 1, b + 1], H, P.L, { ends: ['light', 'light'] });
        } else {
          crown(m, -b - 1, -a - 1, b + 1, a + 1, H, P.stone);
          const e = 2 * round(min(W, D) / 5);
          turret(k, m, P, r, -b + e + 1, (r() < 0.5 ? 1 : -1) * (a - e - 1), 2 * e, H - 1, H + 7, { slits: false, tall: 1.1 });
        }
        // The corners.
        const order = [0, 1, 2, 3].sort(() => 0),
          high = r.int(0, 3);
        for (const i of order) {
          const x = (i & 1 ? 1 : -1) * b,
            z = (i & 2 ? 1 : -1) * a,
            top = i == high ? H + r.int(5, 8) : H - r.int(1, 9);
          turret(k, m, P, r, x, z, t, 0, top, { round: rnd, roof: roofs || i == high, tall: 1 + 0.5 * f.dice[1], course: rnd ? 0 : mid });
        }
        portal(k, m, P, b, 0, 0, 8, 4, 32);
        if (r() < 0.6) banner(k, P, b - 1, H + 1, 0);
        return true;
      },
      // One great round tower, a chapel wing at its side and a stair tower on its shoulder.
      round(k, m, f, P) {
        const { r } = f,
          w = 2 * floor(min(f.w - 8, f.d - 2, 18) / 2),
          H = min(f.h - 12, 30) - r.int(0, 3);
        if (w < 12 || H < 14) return false;
        const s = r() < 0.5 ? 1 : -1,
          z = -s * 4;
        drum(m, 0, z, w, 0, H, P.stone), drum(m, 0, z, w + 2, 0, 3, P.stone), drum(m, 0, z, w + 2, 12, 13, P.trim);
        const roofed = r() < 0.55;
        drum(m, 0, z, w + 2, H - 2, H + (roofed ? 0 : 1), roofed ? P.trim : P.stone);
        for (const y of [H - 8, H - 17]) if (y > 13) for (const l of [0, 2]) for (const e of [1, -1]) pane(k, m, P, l, e, (l == 2 ? 0 : z) + (e * w) / 2, (l == 2 ? z : 0) - 1, y, 2, 4, { hood: P.trim });
        if (roofed) spire(k, 0, z, H, w + 4, round(w * 0.8), P.roof, 8);
        else {
          for (let i = 0; i < 8; i++) {
            const t = (i * PI) / 4,
              x = round(cos(t) * (w / 2 - 1)),
              u = round(sin(t) * (w / 2 - 1));
            m.box(x - 2, H, z + u - 2, x + 2, H + 3, z + u + 2, P.stone);
          }
        }
        // The stair tower rises past it.
        turret(k, m, P, r, -w / 2 + 2, z - s * (w / 2 - 2), 6, 0, H + r.int(5, 8), { tall: 1.4 });
        // The wing: a hall with a gable to the front.
        const a = z + s * (w / 2 - 2),
          b = s * (f.w / 2 - 1),
          [p, q] = [min(a, b), max(a, b)].map(round),
          h = r.int(9, 12),
          x = 6;
        if (q - p >= 8) {
          m.box(-x, 0, p, x, h, q, P.stone), m.box(-x - 1, h - 1, p, x + 1, h, q + (s > 0 ? 1 : 0), P.trim);
          for (const e of [1, -1]) batter(m, 2, p, q, e * x, e, 0, P.stone);
          k.gable(2, [-x - 2, x + 2], [p - (s < 0 ? 1 : 0), q + (s > 0 ? 1 : 0)], h, P.L, { ends: ['gable', 'gable'] });
          for (let u = s > 0 ? q - 5 : p + 3, n = 0; n < 2; n++, u -= s * 5) if (u > p + 2 && u < q - 3) pane(k, m, P, 2, 1, x, u, 4, 2, 5, { hood: P.trim }), pane(k, m, P, 2, -1, -x, u, 4, 2, 5);
        }
        portal(k, m, P, w / 2, z, 0, 4, 6, 32);
        return true;
      },
    },
    // A house of clay on many levels between leaning towers: the citadel of the desert.
    citadel: {
      ksar(k, m, f, P) {
        const { r } = f,
          W = f.w - 2,
          D = f.d - 2,
          H = min(f.h, 34);
        if (W < 18 || D < 14 || H < 18) return false;
        const zs = cuts(r, -floor(W / 2), floor(W / 2), 6, 9),
          peak = (r() - 0.5) * W * 0.4,
          second = r.int(3, 6),
          rows = [[floor(D / 2) - 7, floor(D / 2), 0.36], [floor(D / 2) - 14, floor(D / 2) - 6, 0.62], [-floor(D / 2), floor(D / 2) - 13, 0.85]];
        let last = 0;
        for (const [n, [x0, x1, part]] of rows.entries()) {
          if (x1 - x0 < 5) continue;
          for (let i = 0; i + 1 < zs.length; i++) {
            const mid = (zs[i] + zs[i + 1]) / 2,
              fall = 1 - 0.55 * (abs(mid - peak) / (W / 2));
            let h = max(6 + n * 3, round(H * part * fall + r.int(-2, 2)));
            if (h == last) h += second > 4 ? 2 : -2;
            last = h;
            const y0 = 0,
              // The upper storeys step back a little on their own.
              out = n ? 0 : r.int(0, 2);
            m.box(x0, y0, zs[i], x1 - out, h, zs[i + 1], i % 3 == 1 && P.trim != P.stone && r() < 0.5 ? P.trim : P.stone);
            // A low wall round the roof with raised corners.
            crown(m, x0, zs[i], x1 - out, zs[i + 1], h, P.stone, 0);
            const c = zs[i + 1] - zs[i] >= 8 ? [-3, 2] : [0];
            for (const e of c) for (let y = h - 6; y > 4 && (n == 0 || y > H * rows[n - 1][2] * 0.6); y -= 7) slit(m, 2, floor(mid) + e, y, x1 - out - 4);
            if (r() < 0.7) beamEnds(k, 2, 1, x1 - out, zs[i] + 1, zs[i + 1] - 1, h - 2, 40);
          }
        }
        // Towers at the corners of the front, one of them higher; they lean in.
        for (const s of [1, -1]) {
          const w = 8,
            x = floor(D / 2) - 3,
            z = s * (floor(W / 2) - 3),
            h = round(H * (s > 0 == r() < 0.5 ? 0.62 : 0.5));
          m.box(x - 4, 0, z - 4, x + 4, h, z + 4, P.stone);
          for (const e of [1, -1]) batter(m, 2, z - 4, z + 4, x + 4 * e, e, 0, P.stone), batter(m, 0, x - 4, x + 4, z + 4 * e, e, 0, P.stone);
          for (const [p, q] of [[-4, -4], [1, -4], [-4, 1], [1, 1]]) m.box(x + p, h, z + q, x + p + 3, h + 2, z + q + 3, P.stone), m.box(x + p, h - 2, z + q, x + p + 3, h, z + q + 3, P.stone);
          beamEnds(k, 2, 1, x + 4, z - 3, z + 3, h - 3, 40), beamEnds(k, 0, s, z + 4 * s, x - 3, x + 3, h - 3, 40);
          k.side(2, 1, x + 4).boardH(z - 2, h - 6, 4, P.accent);
          for (const u of [-1]) slit(m, 2, z + u, h - 11, x);
        }
        // The high tower or the dome over all.
        const px = -floor(D / 2) + 5,
          pz = round(peak);
        if (r() < 0.5) turret(k, m, P, r, px, pz, 8, 0, H - 6, { roof: false, slits: true });
        else m.box(px - 5, 0, pz - 5, px + 5, H - 9, pz + 5, P.stone), m.box(px - 6, H - 10, pz - 6, px + 6, H - 9, pz + 6, P.trim), dome(k, px, pz, H - 9, 10, P.accent, 1);
        portal(k, m, P, floor(D / 2) - (rows[0][1] - floor(D / 2) || 0), 0, 0, 8, 5, 40);
        return true;
      },
    },
    minaret: {
      mosque(k, m, f, P) {
        const { r } = f,
          W = min(f.w, 18),
          H = min(f.h - 5, 34),
          s = r() < 0.5 ? 1 : -1,
          hw = 2 * floor((W - 6) / 2),
          hz = -s * (W / 2 - hw / 2),
          D = 2 * floor(min(f.d - 2, 14) / 2),
          h = r.int(8, 10);
        if (W < 12 || H < 18 || D < 8) return false;
        const a = floor(hz - hw / 2),
          b = a + hw,
          x = D / 2;
        m.box(-x, 0, a, x, h, b, P.wall), crown(m, -x, a, x, b, h, P.wall, 0);
        m.box(-x - 1, 0, a - 1, x + 1, 2, b + 1, P.stone);
        const w = 2 * floor(min(hw, D) / 2) - 2,
          c = (a + b) >> 1;
        m.box(-w / 2, h, c - w / 2, w / 2, h + 3, c + w / 2, P.wall), m.box(-w / 2 - 1, h + 2, c - w / 2 - 1, w / 2 + 1, h + 3, c + w / 2 + 1, P.trim);
        dome(k, 0, c, h + 3, w, P.accent, 1.05);
        // A tall porch before the door.
        const pw = min(8, hw - 2);
        m.box(x - 1, 0, c - pw / 2 - 1, x + 2, h + 2, c + pw / 2 + 1, P.trim), arch(m, 0, x - 1, x + 2, c - pw / 2 + 1, c + pw / 2 - 1, 0, pw > 6 ? h - 6 : h - 4, pw > 6 ? 'point' : 'flat', P.trim);
        m.box(x - 5, 0, c - pw / 2, x - 1, h - 1, c + pw / 2, 40);
        for (const e of [1, -1]) for (let u = -x + 3; u < x - 3; u += 5) pane(k, m, P, 0, e, e > 0 ? b : a, u, 3, 2, 4);
        // The tower: square, then eight-sided, a walk, a slim head and its cap.
        const tz = s * (W / 2 - 3),
          y1 = round(H * 0.42),
          y2 = round(H * 0.74);
        m.box(-3, 0, tz - 3, 3, y1, tz + 3, P.stone), m.box(-4, y1 - 1, tz - 4, 4, y1, tz + 4, P.trim);
        for (const e of [1, -1]) k.side(2, e, 3 * e).boardH(tz - 2, y1 - 4, 4, P.accent);
        m.box(-2, y1, tz - 3, 2, y2, tz + 3, P.wall), m.box(-3, y1, tz - 2, 3, y2, tz + 2, P.wall);
        m.box(-4, y2, tz - 4, 4, y2 + 1, tz + 4, P.trim);
        for (const e of [1, -1]) k.beam(2, 1, 3.8 * e, y2 + 2, tz - 4, 8, 40), k.beam(0, 1, -4, y2 + 2, tz + 3.8 * e, 8, 40);
        for (const u of [-4, 4]) for (const v of [-4, 0, 4]) k.rod(1, u, y2 + 1, tz + v, 2, 40);
        m.box(-2, y2 + 1, tz - 2, 2, H - 5, tz + 2, P.wall), m.box(-3, H - 6, tz - 3, 3, H - 5, tz + 3, P.trim);
        dome(k, 0, tz, H - 5, 6, P.accent, 1.3);
        return true;
      },
    },
    temple: {
      // Two leaning towers with the door between, a hall of pillars behind, each part lower than the one before.
      pylons(k, m, f, P) {
        const { r } = f,
          W = 2 * floor(min(f.w, 26) / 2),
          D = floor(min(f.d, 26)),
          H = min(f.h - 5, 18);
        if (W < 16 || D < 14 || H < 10) return false;
        const x1 = floor(D / 2),
          x0 = x1 - 6,
          gate = 4,
          c = P.stone;
        for (const s of [1, -1]) {
          const [a, b] = s > 0 ? [gate, W / 2 - 1] : [1 - W / 2, -gate];
          m.box(x0 + 1, 0, a, x1 - 1, H, b, c);
          for (const e of [1, -1]) batter(m, 2, a, b, e > 0 ? x1 - 1 : x0 + 1, e, 0, c, 2, 4);
          m.box(x1 - 1, 0, a, x1, round(H * 0.5), b, c), batter(m, 2, a, b, x1, 1, 0, c);
          cornice(m, x0 + 1, a, x1 - 1, b, H, c, P.trim);
          const mid = (a + b) / 2,
            u = k.side(2, 1, x1 - 1);
          for (const y of [H - 4, H - 7]) u.boardH(a + 1, y, b - a - 2, y == H - 4 ? P.accent : P.trim);
          for (const e of [-2, 2]) k.rod(1, x1 + 2, 0, round(mid + e), H + 7, 40), k.beam(2, 1, x1 + 3, H + 5, round(mid + e) - 1, 4, P.accent), k.beam(2, 1, x1 + 3, H + 4, round(mid + e) - 1, 4, P.accent);
        }
        m.box(x0 + 2, H - 7, -gate, x1 - 2, H - 3, gate, c), cornice(m, x0 + 2, -gate, x1 - 2, gate, H - 3, c, P.trim, true);
        k.side(2, 1, x1 - 2).boardH(-3, H - 6, 6, P.accent);
        m.box(x0 + 1, 0, -gate, x0 + 2, H - 7, gate, 40);
        // Behind: court walls, the hall with pillars, the holy room.
        const h = H - 7,
          back = -floor(D / 2);
        if (x0 - back >= 8) {
          m.box(back, 0, 2 - W / 2, x0 + 1, h, W / 2 - 2, c), crown(m, back, 2 - W / 2, x0 + 1, W / 2 - 2, h, c, 0);
          for (const s of [1, -1]) for (let u = back + 2; u + 4 < x0; u += 7) m.box(u, 0, s > 0 ? W / 2 - 2 : 1 - W / 2, u + 4, h - 2, s > 0 ? W / 2 - 1 : 2 - W / 2, P.trim);
          m.box(back + 2, h, -5, back + 8, h + 4, 5, c), cornice(m, back + 2, -5, back + 8, 5, h + 4, c, P.trim, false);
        }
        // Two sitting stones or needles by the way in.
        for (const s of [1, -1]) {
          const z = s * 7;
          m.box(x1 + 4, 0, z - 2, x1 + 8, 2, z + 2, P.trim), m.box(x1 + 4, 2, z - 2, x1 + 8, H - 3, z + 2, c), spire(k, x1 + 6, z, H - 3, 4, 4, P.accent, 4);
        }
        return true;
      },
    },
    fane: {
      // A temple of columns on steps, small enough for a hill top.
      small(k, m, f, P) {
        const W = 2 * floor(clamp(f.w - 4, 10, 18) / 2),
          D = 2 * floor(clamp(f.d - 4, 12, 22) / 2),
          a = W / 2,
          b = D / 2,
          h = clamp(f.h - 6 - a, 7, 10),
          y = 3;
        if (f.w < 14 || f.d < 16 || f.h < 16) return false;
        for (let i = 0; i < y; i++) m.box(i - y - b + 1, i, i - y - a + 1, b + y - i - 1, i + 1, a + y - i - 1, i == y - 1 ? P.trim : P.stone);
        const n = W >= 14 ? 4 : 3;
        for (let i = 0; i < n; i++) column(k, b - 2, round(-a + 2 + (i * (W - 4)) / (n - 1)), y, y + h, P.stone, P.trim);
        for (const s of [1, -1]) for (let x = b - 7; x >= 2 - b; x -= 5) column(k, x, s * (a - 2), y, y + h, P.stone, P.trim);
        m.box(1 - b, y, 4 - a, b - 6, y + h, a - 4, P.stone);
        for (const e of [-1, 0]) slit(m, 2, e, y, b - 10, P.wood, 5);
        m.box(-b, y + h, -a, b, y + h + 2, a, P.stone);
        k.side(2, 1, b).boardH(-a + 1, y + h, W - 2, P.accent);
        k.gable(0, [-a - 1, a + 1], [-b - 1, b + 1], y + h + 2, { ...P.L, gable: P.stone }, { ends: ['light', 'light'] });
        return true;
      },
    },
    ruin: {
      // What is left of a church or hall: the end wall with its window, stumps of columns, a corner tower fallen open.
      hall(k, m, f, P) {
        const { r } = f,
          W = 2 * floor(min(f.w - 2, 20) / 2),
          D = min(f.d, 26),
          H = min(f.h, 26),
          a = W / 2,
          b = floor(D / 2);
        if (W < 12 || D < 14 || H < 12) return false;
        const N = noise(r),
          edge = (u, top, low) => max(low, round((top - abs(N(u, 3, 9)) * top * 0.55) / 2) * 2);
        // The end wall stands highest, with a tall pointed opening through which the sky shows.
        const zs = cuts(r, -a, a, 4, 5);
        zs.forEach((z, i) => {
          if (i + 1 < zs.length) m.box(-b, 0, z, -b + 4, max(10, round((H - 3 - abs((z + zs[i + 1]) / 2) * 0.9 - r.int(0, 3)) / 1) - 0), zs[i + 1], P.stone);
        });
        const w = 8,
          sp = H - 15;
        m.box(-b, 0, -w / 2 - 2, -b + 4, H - 2, w / 2 + 2, P.stone);
        if (sp > 2) arch(m, 0, -b, -b + 4, -w / 2, w / 2, 4, max(5, sp), 'point', P.stone), k.rod(1, -b + 2, 4, 0, max(2, sp), 1);
        // The long walls, broken down towards the front, with buttresses that stand alone.
        for (const s of [1, -1]) {
          const xs = cuts(r, -b + 4, b, 4, 6);
          xs.forEach((x, i) => {
            if (i + 1 == xs.length) return;
            const t = (x + b) / D,
              h = edge(x + s * 40, (H - 8) * (1 - t * 0.7), 2),
              [p, q] = s > 0 ? [a - 4, a] : [-a, 4 - a];
            if (r() < 0.12) return;
            m.box(x, 0, p, xs[i + 1], h, q, P.stone);
            if (h >= 9) slit(m, 0, x + 1, h - 6, s > 0 ? a - 4 : -a, 32, 4);
            if (i % 2 && h > 5) m.box(x, 0, s > 0 ? a : -a - 2, x + 4, h - 3, s > 0 ? a + 2 : -a, P.stone), m.wedge(0, x, x + 4, h - 3, s > 0 ? a : -a - 2, 4, 2, 0, s > 0 ? 0 : 1, P.stone), m.cut(x, h, s > 0 ? a : -a - 2, x + 4, h + 1, s > 0 ? a + 2 : -a);
          });
        }
        // Two rows of columns, whole, broken and lying.
        for (let x = -b + 8; x < b; x += 6) for (const s of [1, -1]) {
          const h = r() < 0.4 ? H - 12 : r.int(3, 7);
          if (h >= 6) column(k, x, s * (a / 2), 0, h, P.stone, P.trim);
          else k.box(x - 2, 0, s * round(a / 2) - 2, x + 2, 2, s * round(a / 2) + 2, P.trim);
        }
        // Stones that fell out of it, some on another.
        for (let i = 0; i < 4; i++) {
          const [x, z, h] = [r.int(b - 4, b + 1), r.int(1 - a, a - 5), r.int(1, 2)];
          m.box(x, 0, z, x + 4, h, z + 4, i % 2 ? P.trim : P.stone);
        }
        if (!P.sand) plant(k, P, r, treeOf(P, r), r.int(-2, 4), 0, r.int(-2, 2));
        return true;
      },
    },
    rock: {
      // A tower of rock with lower ones leaning on it.
      needle(k, m, f, P) {
        const { r } = f,
          W = f.w / 2,
          D = f.d / 2,
          H = min(f.h, 44),
          N = noise(r),
          ox = (r() - 0.5) * D * 0.5,
          oz = (r() - 0.5) * W * 0.5,
          two = [oz + (oz > 0 ? -1 : 1) * W * 0.75, (r() - 0.5) * D * 0.5, 0.45 + 0.25 * r()];
        const at = (x, z) => {
          const a = hypot((x - ox) / (D * 0.62), (z - oz) / (W * 0.62)),
            b = hypot((x - two[1]) / (D * 0.5), (z - two[0]) / (W * 0.5)),
            e = hypot(x / D, z / W);
          return e > 1.02 ? 0 : max(H * (a < 0.45 ? 1 : a < 0.8 ? 0.72 : a < 1.15 ? 0.4 : 0), H * two[2] * (b < 0.45 ? 1 : b < 0.9 ? 0.6 : 0), (1.05 - e) * 14) * (0.9 + 0.12 * N(x, z, 7));
        };
        crag(m, r, -floor(D), -floor(W), floor(D), floor(W), 0, at, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, cut: 0.7, size: 6 });
        for (let i = 0; i < 5; i++) {
          const x = r.int(-D + 2, D - 3),
            z = r.int(-W + 2, W - 3);
          let y = 0;
          while (m.has(x, y, z) || m.has(x, y + 1, z)) y++;
          if (y > 2 && y < H * 0.8 && [1, 2].every((e) => m.has(x + e, y - 1, z) && !m.has(x + e, y, z))) plant(k, P, r, treeOf(P, r), x + 1, y, z + 1);
        }
        return true;
      },
      // Two horns side by side with a saddle between them, one a little lower.
      twin(k, m, f, P) {
        const { r } = f,
          W = floor(f.w / 2),
          D = floor(f.d / 2),
          H = min(f.h, 40),
          N = noise(r),
          s = r() < 0.5 ? 1 : -1,
          low = 0.72 + 0.12 * r();
        if (W < 9 || D < 5) return false;
        crag(m, r, -D, -W, D, W, 0, (x, z) => {
          const a = hypot((x / D) * 0.9, (z - s * W * 0.52) / (W * 0.48)),
            b = hypot((x / D) * 0.9, (z + s * W * 0.52) / (W * 0.48)),
            horn = (e) => (e < 0.5 ? 1 : e < 0.85 ? 0.7 : e < 1.1 ? 0.4 : 0);
          return max(H * horn(a), H * low * horn(b), abs(z) < W * 0.5 && abs(x) < D * 0.7 ? H * 0.3 : 0) * (0.94 + 0.1 * N(x, z, 6));
        }, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, cut: 0.7, size: 5 });
        return true;
      },
      // A fan of slim spires, tallest in the middle.
      spires(k, m, f, P) {
        const { r } = f,
          W = floor(f.w / 2),
          D = floor(f.d / 2),
          H = min(f.h, 36),
          n = clamp(round(f.w / 5.5), 4, 7),
          big = (r() - 0.5) * 0.6;
        if (W < 9 || D < 5) return false;
        for (let i = 0; i < n; i++) {
          const t = n > 1 ? (2 * i) / (n - 1) - 1 : 0,
            z = round(t * (W - 3)),
            x = r.int(-D + 3, D - 4),
            h = round(H * clamp(1 - 0.62 * abs(t - big) + 0.12 * (r() - 0.5), 0.25, 1)),
            w = h > H * 0.6 ? 6 : 4,
            o = w / 2,
            s = r() < 0.5 ? 0 : 1;
          m.box(x - o, 0, z - o, x + o, h - 4, z + o, P.rock);
          // The head is a slanted blade, a broken shoulder leans on the foot.
          m.box(x - o, h - 4, z - (s ? 2 : 0), x + o, h, z + (s ? 0 : 2), P.rock), m.wedge(0, x - o, x + o, h - 4, s ? z : z - 2, 4, 2, 0, s ? 0 : 1, P.rock);
          m.box(x - o - 2, 0, z - 2, x + o + 2, round(h * (0.3 + 0.2 * r())), z + 2, P.rock);
          if (P.sand) for (let y = 5; y < h - 5; y += 9) m.tint(x - o - 2, y, z - o, x + o + 2, y + 2, z + o, 3);
        }
        crag(m, r, -D, -W, D, W, 0, (x, z) => H * 0.22 * (1.1 - hypot(x / D, z / W)) * 1.6, P.rock, { cap: P.sand ? 0 : P.ground, size: 5 });
        return true;
      },
      // A table mountain: steep walls with bays in them, a flat top with trees, rubble at its foot.
      table(k, m, f, P) {
        const { r } = f,
          W = floor(f.w / 2),
          D = floor(f.d / 2),
          H = min(f.h, 34),
          N = noise(r);
        if (min(W, D) < 8) return false;
        const q = crag(m, r, -D, -W, D, W, 0, (x, z) => {
          const e = (abs(x / D) ** 3 + abs(z / W) ** 3) ** (1 / 3) + 0.24 * N(x, z, 9);
          return e < 0.62 ? H : e < 0.85 ? H * 0.72 : e < 1.05 ? H * 0.3 : 0;
        }, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, cut: 0.35, size: 7 });
        for (const c of q.cells) if (c.h > H * 0.9 && r() < 0.5) plant(k, P, r, treeOf(P, r), (c.a + c.b) >> 1, c.h, (c.d + c.e) >> 1);
        return true;
      },
      // A great hole through a wall of rock.
      arch(k, m, f, P) {
        const { r } = f,
          W = 2 * floor(min(f.w, 34) / 2),
          D = 2 * floor(min(f.d, 14) / 2),
          H = min(f.h, 34),
          N = noise(r),
          hole = 2 * floor((W * 0.42) / 2),
          off = r.int(-2, 2);
        if (W < 22 || D < 6 || H < 16) return false;
        crag(m, r, -D / 2, -W / 2, D / 2, W / 2, 0, (x, z) => H * (0.98 - 0.35 * (abs(z - off) / (W / 2)) ** 3 + 0.13 * N(x, z, 9) - (abs(x) > D / 2 - 3 ? 0.12 : 0)), P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, size: 6 });
        const top = round(H * 0.68);
        arch(m, 0, -D / 2, D / 2, off - hole / 2, off + hole / 2, 0, top - rise('facet', hole), 'facet', P.rock);
        for (const s of [1, -1]) for (let i = 0; i < 2; i++) plant(k, P, r, i ? 'Boulder' : 'Rocks', r.int(-D / 2 - 2, D / 2 + 2), 0, off + s * r.int(1, 3) * 2 + s * (hole / 2 - 3));
        return true;
      },
    },
    tree: {
      // One old tree: a trunk that splits, roots that run out, crowns of leaves at uneven heights.
      old(k, m, f, P) {
        const { r } = f,
          H = min(f.h, 32),
          R = min(f.w, f.d, 22) / 2,
          bark = 40,
          leaf = P.leaf == 1 ? 36 : P.leaf,
          limbs = [],
          crowns = [];
        if (H < 16 || R < 6) return false;
        const seg = (a, b, u, v) => limbs.push([a, b, u, v]),
          fork = H * 0.36;
        seg([0, 0, 0], [r() - 0.5, fork, r() - 0.5], 2.9, 2.1);
        for (let i = 0; i < 5; i++) {
          const t = (i / 5) * 6.28 + r() * 0.7;
          seg([cos(t) * 1.2, 2.6, sin(t) * 1.2], [cos(t) * (4.5 + r()), -0.4, sin(t) * (4.5 + r())], 1.7, 0.8);
        }
        const n = 5;
        for (let i = 0; i < n; i++) {
          const t = (i / n) * 6.28 + r() * 0.8,
            e = R * (0.5 + 0.12 * r()),
            y = H * (0.56 + 0.14 * r()),
            p = [cos(t) * e, y, sin(t) * e];
          seg([0, fork - 1, 0], [p[0] * 0.8, y - 2, p[2] * 0.8], 1.5, 0.9);
          crowns.push([...p, R * (0.44 + 0.08 * r()), H * (0.13 + 0.03 * r())]);
        }
        seg([0, fork - 1, 0], [0, H * 0.78, 0], 1.8, 1);
        crowns.push([0, H * 0.83, 0, R * 0.58, H * 0.165]);
        const dist = (p, [a, b, u, v]) => {
            const d = b.map((q, i) => q - a[i]),
              l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
              t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l);
            return hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) - u - (v - u) * t;
          },
          E1 = ceil(R) + 1;
        const s = sculpt({
          box: [[-E1, E1], [0, H + 1], [-E1, E1]], col: 0,
          d(x, y, z) {
            let d = 1e9;
            for (const l of limbs) d = min(d, dist([x, y, z], l));
            this.col = bark;
            for (const [a, b, c, q, h] of crowns) {
              // Flat below, round above.
              const u = hypot((x - a) / q, (y - b) / (y < b ? h * 0.55 : h), (z - c) / q),
                e = (u - 1) * h * 0.9;
              if (e < d) (d = e), (this.col = leaf);
            }
            return max(d, -y - 0.01);
          },
        }, { out: 0.7, least: 7, skin: 1.1 });
        k.parts.push(...s.parts);
        return true;
      },
    },
    glacier: {
      // A front of ice: tall broken pillars, blue in the cracks, a frozen fall down its middle.
      front(k, m, f, P) {
        const { r } = f,
          W = floor(f.w / 2),
          D = floor(f.d / 2),
          H = min(f.h, 36),
          N = noise(r);
        crag(m, r, -D, -W, D, W, 0, (x, z) => H * clamp(0.95 - 0.5 * (abs(z) / W) ** 2 + 0.2 * N(x, z, 8) - 0.45 * clamp((x + D * 0.2) / (D * 1.4)), 0.12, 1), 2, { cut: 0.75, size: 5 });
        for (let i = 0; i < 4; i++) plant(k, { ...P, rock: 2 }, r, i % 2 ? 'Boulder' : 'Rocks', D + r.int(1, 3), 0, r.int(-W + 2, W - 2));
        return true;
      },
    },
    pyramid: {
      // Steps of heavy stone, a stair up the front, a small house of the god on top.
      steps(k, m, f, P) {
        const { r } = f,
          W = 2 * floor(min(f.w, 40) / 2),
          D = 2 * floor(min(f.d - 4, 40) / 2),
          H = f.h - 8,
          S0 = min(W, D);
        if (S0 < 16 || H < 8) return false;
        const n = clamp(floor((S0 - 8) / 6), 2, 6),
          up = clamp(round(H / n), 3, 6),
          back = min(3, floor((S0 - 8) / (2 * n)));
        let x = D / 2,
          z = W / 2,
          y = 0;
        for (let i = 0; i < n; i++) {
          m.box(-x, y, -z, x, y + up, z, P.stone), m.box(-x - 0, y + up - 1, -z, x, y + up, z, i % 2 ? P.stone : P.trim);
          (y += up), (x -= back), (z -= back);
        }
        // The stair, with a low wall each side.
        const w = clamp(2 * round(W / 10), 4, 8);
        for (let v = 0; v < y; v++) {
          const e = round(D / 2 + 3 - ((v + 1) * (D / 2 + 3 - x)) / y);
          m.box(0, v, -w / 2, max(4, e), v + 1, w / 2, P.stone);
          for (const s of [-w / 2 - 2, w / 2]) m.box(0, v, s, max(4, min(D / 2 + 3, e + 1)), v + 2, s + 2, P.trim);
        }
        const o = clamp(2 * floor(min(x, z)) - 2, 6, 12) / 2,
          h = 6;
        m.box(-o, y, -o, o, y + h, o, P.stone), arch(m, 0, o - 3, o, -2, 2, y, y + 4, 'flat', P.stone), m.box(o - 4, y, -2, o - 3, y + 4, 2, 40);
        m.box(-o - 1, y + h - 1, -o - 1, o + 1, y + h + 1, o + 1, P.trim), r() < 0.5 ? spire(k, 0, 0, y + h + 1, 2 * o, 6, P.accent, 4) : k.side(2, 1, o + 1).boardH(-2, y + h - 1, 4, P.accent);
        return true;
      },
    },
    pagoda: {
      // Four or five roofs, each a little smaller.
      slim(k, m, f, P) {
        const w0 = 2 * floor((min(f.w, f.d) - 6) / 2),
          c = P.post;
        if (w0 < 6 || f.h < 18) return false;
        const n = clamp(floor((f.h - 9) / 6), 2, 6),
          o0 = w0 / 2;
        m.box(-o0 - 2, 0, -o0 - 2, o0 + 2, 2, o0 + 2, P.stone), m.box(o0 + 2, 0, -2, o0 + 3, 1, 2, P.stone);
        let y = 2;
        for (let i = 0; i < n; i++) {
          const o = max(3, o0 - (i >> 1)),
            e = o + (i == n - 1 ? 3 : 3);
          m.box(-o, y, -o, o, y + 5, o, P.wall);
          for (const a of [-o, o - 1]) for (const b of [-o, o - 1]) m.set(a, y, b, c), m.box(a, y, b, a + 1, y + 5, b + 1, c);
          for (const [l, s] of [[2, 1], [2, -1], [0, 1], [0, -1]]) {
            const u = k.side(l, s, s * o);
            u.boardH(-o, y + 4, 2 * o, c), i && u.boardH(-o, y, 2 * o, c);
            for (const v of [-o, o]) u.rodV(v, y, 4, 40);
            slit(m, l, -1, y, s > 0 ? o - 4 : -o, i ? P.L.glass : 40, 4), slit(m, l, 0, y, s > 0 ? o - 4 : -o, i ? P.L.glass : 40, 4);
          }
          m.box(-o - 1, y + 5, -o - 1, o + 1, y + 6, o + 1, c);
          k.hip(-e - 1, -e - 1, e + 1, e + 1, y + 6, P.roof, i == n - 1 ? 99 : 2);
          y += i == n - 1 ? 6 + ((e + 1) >> 1) : 7;
        }
        for (let v = 0; v < 2; v++) k.rod(1, 0, y - 1 + 2 * v, 0, 4, 1);
        return true;
      },
    },
    lighthouse: {
      slim(k, m, f, P) {
        const w = min(8, 2 * floor((min(f.w, f.d) - 2) / 2)),
          H = min(f.h - 3, 34);
        if (w < 6 || H < 16) return false;
        const white = P.theme == 'winter' ? 33 : 2,
          band = white == 2 ? 33 : 2,
          y1 = H - 9,
          n = max(3, 2 * round(y1 / 12) + 1),
          put = w >= 8 ? (a, b, c) => drum(m, 0, 0, w, a, b, c) : (a, b, c) => m.box(-3, a, -3, 3, b, 3, c);
        crag(m, f.r, -w, -w, w, w, 0, (x, z) => 5 - max(abs(x), abs(z)) * 0.55, P.rock, { size: 5 });
        for (let i = 0; i < n; i++) put(round((y1 * i) / n), round((y1 * (i + 1)) / n), i % 2 ? band : white);
        for (const y of [4, round(y1 * 0.5), y1 - 6]) slit(m, 2, 0, y, w / 2 - 4, 38, 4), slit(m, 2, -1, y, w / 2 - 4, 38, 4);
        const e = w / 2 + 2;
        m.box(-e, y1, -e, e, y1 + 1, e, 32), m.box(-2, y1 + 1, -3, 2, y1 + 5, 3, 35), m.box(-3, y1 + 1, -2, 3, y1 + 5, 2, 35);
        for (const a of [-e, e]) for (const b of [-e, 0, e]) k.rod(1, a, y1 + 1, b, 2, 1), k.rod(1, b, y1 + 1, a, 2, 1);
        for (const s of [-e, e]) k.beam(2, 1, s, y1 + 3, -e, 2 * e, 32), k.beam(0, 1, -e, y1 + 3, s, 2 * e, 32);
        k.hip(-4, -4, 4, 4, y1 + 5, 33), k.rod(1, 0, y1 + 6, 0, 3, 1);
        return true;
      },
    },
    windmill: {
      small(k, m, f, P) {
        const { r } = f,
          w = 8,
          H = clamp(f.h - 8, 12, 22),
          R = min(floor(f.w / 2) + 1, H - 4, 11);
        if (min(f.w, f.d) < 10 || R < 5) return false;
        const wall = P.sand ? P.stone : P.wall,
          low = round(H * 0.4);
        drum(m, 0, 0, w + 4, 0, low, P.stone), drum(m, 0, 0, w, low, H, wall), m.box(-5, low, -5, 5, low + 1, 5, P.wood);
        for (const s of [-5, 5]) for (const u of [-5, 0, 5]) k.rod(1, s, low + 1, u, 3, 40), k.rod(1, u, low + 1, s, 3, 40);
        slit(m, 2, -1, 0, 2, 40, 5), slit(m, 2, 0, 0, 2, 40, 5);
        for (const e of [1, -1]) pane(k, m, P, 0, e, e * 4, -1, low + 4, 2, 4);
        m.box(-5, H - 1, -5, 5, H, 5, P.trim), spire(k, 0, 0, H, w + 2, 7, P.roof, 8);
        // The sails on their axle.
        const x = 6,
          y = H - 2,
          turn = r() < 0.5;
        k.box(2, y - 1, -2, x, y + 1, 2, P.wood);
        for (const s of [1, -1]) {
          k.beam(1, 2, x + 0.2, s > 0 ? y : y - R, -1, R, 40), k.beam(2, 1, x + 0.2, y, s > 0 ? 0 : -R, R, 40);
          const a = R - 2;
          for (const q of [0, 1]) k.beam(1, 2, x + 0.6, s > 0 ? y + 2 : y - R, (turn == s > 0 ? 0 : -3) + q, max(4, a), 2), k.beam(2, 1, x + 0.6, (turn == s > 0 ? -2 : 1) + q + y, s > 0 ? 2 : -R, max(4, a), 2);
        }
        return true;
      },
    },
    church: {
      // A village church: a nave, a square tower with a pointed roof before it.
      small(k, m, f, P) {
        const W = 2 * floor(clamp(f.w - 4, 8, 12) / 2),
          D = clamp(f.d - 2, 14, 24) & ~1,
          a = W / 2,
          x1 = D / 2,
          t = 6,
          V = 8,
          H = min(f.h - 11, 24);
        if (f.w < 12 || f.d < 16 || H < 14) return false;
        const x0 = -x1,
          xn = x1 - t + 1;
        m.box(x0, 0, -a, xn, V, a, P.wall), m.box(x0, 0, -a, xn, 1, a, P.stone);
        for (const s of [1, -1]) for (let u = x0 + 2; u + 4 < xn; u += 5) pane(k, m, P, 0, s, s * a, u, 2, 2, 5, { sill: 0 }), m.box(u + 3 > xn - 2 ? u - 1 : u + 3, 0, s > 0 ? a : -a - 1, (u + 3 > xn - 2 ? u - 1 : u + 3) + 1, 4, s > 0 ? a + 1 : -a, P.stone);
        k.gable(0, [-a - 2, a + 2], [x0 - 1, xn + 1], V, P.L, { ends: ['light', 'light'] });
        m.box(x1 - t, 0, -3, x1, H, 3, P.wall), m.box(x1 - t - 1, H - 1, -4, x1 + 1, H, 4, P.trim), m.box(x1 - t, 0, -3, x1, 1, 3, P.stone);
        for (const s of [1, -1]) pane(k, m, P, 0, s, s * 3, x1 - 4, H - 6, 2, 4, { c: 35 });
        pane(k, m, P, 2, 1, x1, -1, H - 6, 2, 4, { c: 35 });
        for (const e of [-1, 0]) slit(m, 2, e, 0, x1 - 4, P.L.door, 5);
        spire(k, x1 - 3, 0, H, t + 3, 9, P.roof, 4);
        k.beam(2, 1, x1 - 3, H + 10, -2, 4, 40);
        return true;
      },
    },
  };

  // ==== what stands round a landmark, and the lesser goals ===========================================================
  // A curtain wall along z from a to b, t thick, its walk h over the ground where that is highest; it steps with the land.
  function curtain(k, m, f, P, a, b, h, { t = 4, x = 0, every = 16, tower = 8, tops = true, roof = true } = {}) {
    const len = b - a,
      n = max(1, round(len / every)),
      N = [];
    for (let i = 0; i <= n; i++) N.push(round(a + (len * i) / n));
    const y = [];
    for (let i = 0; i < n; i++) {
      let g = 0;
      if (f.o.ground) for (let z = N[i]; z < N[i + 1]; z += 2) g = max(g, f.land(x, z));
      y.push(g + h);
    }
    for (let i = 0; i < n; i++) {
      const g = f.ground(x - t / 2, N[i], x + t / 2, N[i + 1]);
      m.box(x - t / 2, g, N[i], x + t / 2, y[i], N[i + 1], P.stone);
      if (tops) for (const e of [x - t / 2, x + t / 2 - 1]) m.box(e, y[i], N[i], e + 1, y[i] + 1, N[i + 1], P.stone), teeth(m, 2, N[i], N[i + 1], e, y[i] + 1, 1, P.stone);
      m.box(x - t / 2 - 1, y[i] - 3, N[i], x + t / 2 + 1, y[i] - 2, N[i + 1], P.trim);
    }
    if (tower) for (let i = 0; i <= n; i++) {
      const o = tower / 2,
        z = clamp(N[i], a + o, b - o),
        g = f.ground(x - o, z - o, x + o, z + o),
        H = max(y[i - 1] ?? 0, y[i] ?? 0) + f.r.int(3, 6);
      turret(k, m, P, f.r, x, z, tower, g, H, { round: tower >= 8 && f.dice[2] < 0.5, roof: roof && f.dice[3] < 0.6, tall: 0.8 + 0.5 * f.dice[1] });
    }
  }
  // A small house, 8 to 14 tiles each way, one storey or two, its door to the front.
  function cottage(k, m, f, P) {
    const { r } = f,
      L = P.L,
      W = 2 * floor(clamp(f.w - 2, 6, 14) / 2),
      D = 2 * floor(clamp(f.d - 2, 6, 10) / 2),
      g = f.ground(-D / 2, -W / 2, D / 2, W / 2),
      a = -W / 2,
      x0 = -D / 2,
      x1 = D / 2;
    if (f.w < 8 || f.d < 8 || f.h < 8) return null;
    if (g < 0) m.box(x0, g, a, x1, 0, -a, P.stone);
    if (L.roofs == 'flat' || P.sand) {
      // Boxes of clay at two heights, a stair of beams, a shade before the door.
      const h = clamp(f.h - 2, 6, 8 + r.int(0, 2)),
        cut = a + 2 * r.int(2, W / 2 - 2),
        up = r() < 0.5,
        low = max(5, h - r.int(2, 4)),
        [hl, hr] = up ? [h, low] : [low, h];
      m.box(x0, 0, a, x1, hl, cut, P.stone), m.box(x0, 0, cut, x1 - 1, hr, -a, P.wall);
      if (cut - a >= 4) crown(m, x0, a, x1, cut, hl, P.stone, 0);
      if (-a - cut >= 4) crown(m, x0, cut, x1 - 1, -a, hr, P.wall, 0);
      const door = up ? cut + 1 : a + 1,
        x = up ? x1 - 1 : x1;
      for (const e of [0, 1]) slit(m, 2, door + e, 0, x - 4, 40, 4);
      slit(m, 2, up ? a + 2 : cut + 2, 2, (up ? x1 : x1 - 1) - 4, 32, 4);
      beamEnds(k, 2, 1, x1, a + 1, cut, hl - 2, 40), beamEnds(k, 2, 1, x1 - 1, cut + 1, -a, hr - 2, 40);
      for (const e of [-1, 1]) slit(m, 0, 0, 2, e > 0 ? -a - 4 : a, 32, 4);
      for (const z of [door - 1, door + 3]) k.rod(1, x + 3, g, z, 4 - g, 40);
      k.box(x, 4, door - 1, x + 4, 5, door + 3, P.accent);
      return 'clay';
    }
    const east = P.name == 'east',
      kit = W >= 10 && D >= 10, // (an opening of the kit wants four tiles of wall beside it)
      two = kit && f.h >= 20 && r() < 0.6,
      V = two ? 11 : 6,
      Y = V + 1,
      mid = (U) => round(U / 2) - 1;
    if (kit) {
      const win = (U) => [1, ...(two ? [6] : [])].map((v) => ({ type: 'plain', u: mid(U), v }));
      k.body({ x0, z0: a, x1, z1: -a, V, front: [{ type: 'plank', u: mid(W), v: 0 }, ...(two ? [{ type: 'plain', u: mid(W), v: 6 }] : [])], back: win(W), left: win(D), right: win(D) }, L);
    } else {
      m.box(x0, 0, a, x1, 1, -a, P.stone), m.box(x0, 1, a, x1, Y, -a, P.wall);
      for (const e of [0, 1]) slit(m, 2, e - 1, 1, x1 - 4, L.door, 4);
      for (const s of [1, -1]) pane(k, m, P, 0, s, s > 0 ? -a : a, -1, 2, 2, 4);
    }
    if (east) {
      k.box(x0 - 1, Y, a - 1, x1 + 1, Y + 1, -a + 1, L.band), k.hip(x0 - 4, a - 4, x1 + 4, -a + 4, Y + 1, P.roof);
      return 'east';
    }
    // The ridge along the road, or the gable to it.
    const gable = W <= D || r() < 0.5;
    if (gable) k.gable(0, [a - 2, -a + 2], [x0 - 1, x1 + 1], Y - 1, L, { ends: ['light', 'light'] });
    else k.gable(2, [x0 - 2, x1 + 2], [a - 1, -a + 1], Y - 1, L, { ends: ['light', 'light'] });
    if (r() < 0.7) k.chimney(0, x0 + 2, gable ? a + 3 : -a - 4, Y, Y + (gable ? W : D) / 2 + 2, L);
    return gable ? 'gable' : 'eaves';
  }
  const SIDES = {
    // The hill under a landmark: its top is flat where the thing stands, rock and grass fall away behind and beside it at uneven heights,
    // to the front a wall holds it and a stair climbs along that wall to the door.
    foot(k, m, f, P) {
      const { r } = f,
        H = f.h,
        a = 2 * floor(f.w / 4),
        b = 2 * floor(f.d / 4),
        ia = max(4, a - 4),
        ib = max(4, b - 4),
        low = f.ground(-b, -a, b, a),
        N = noise(r),
        stairs = !P.wild;
      if (H < 2) return false;
      m.box(-ib, low, -ia, ib, H, ia, P.rock), m.tint(-ib, H - 1, -ia, ib, H, ia, P.ground);
      const rim = (x, z) => H * (0.68 + 0.38 * N(x, z, 11)) - (abs(z) > ia + 2 && x > ib - 6 ? H * 0.3 : 0),
        skirt = (x0, z0, x1, z1) => crag(m, r, x0, z0, x1, z1, low, (x, z) => min(H, max(low + 3, rim(x, z))), P.rock, { cap: P.ground, size: 6, cut: 0.75 });
      if (H - low >= 4) skirt(-b, -a, -ib, a), skirt(-ib, -a, b - 2, -ia), skirt(-ib, ia, b - 2, a);
      if (stairs) {
        // The wall of the front, with a course and a low parapet; the stair in front of it.
        const s = r() < 0.5 ? 1 : -1,
          n = H - f.ground(ib, -4, b, 4),
          g = H - n;
        m.box(ib - 4, low, -ia, ib, H, ia, P.stone), m.tint(ib - 4, H - 1, 2 - ia, ib - 1, H, ia - 2, P.ground);
        for (const [p, q] of [[-ia, -4], [4, ia]]) if (q - p >= 4) m.box(ib - 1, H - 2, p, ib, H + 1, q, P.stone);
        if (n <= ia + 2) {
          // It goes up along the wall: a landing before the door, the flight beside it.
          m.box(ib, low, -4, b, H, 4, P.trim);
          for (let i = 0; i < n - 1; i++) {
            const e = 4 + (n - 1 - i);
            s > 0 ? m.box(ib, g, 4, b, g + i + 1, e, P.trim) : m.box(ib, g, -e, b, g + i + 1, -4, P.trim);
          }
          m.box(b - 1, H - 3, -4, b, H + 1, 4, P.trim);
        } else {
          // Too high for that: straight down, as far as there is room.
          for (let i = 0; i < n; i++) if (ib - 4 + (n - i) <= b) m.box(ib - 4, low, -3, ib + min(b - ib, n - i), g + i + 1, 3, P.trim);
        }
        const free = -s;
        for (let z = 8; z + 4 < ia; z += 8) {
          const u = free > 0 ? z : -z - 4;
          if (H - low >= 7) m.box(ib, low, u, ib + 2, H - 5, u + 4, P.stone), m.wedge(2, u, u + 4, ib, H - 5, 2, 4, 0, 0, P.stone);
        }
      } else skirt(ib, -a, b, a);
      for (let i = 0; i < max(3, (a + b) / 5); i++) {
        const back = r() < 0.4,
          x = back ? -b + 2 : r.int(-ib, ib - 4),
          z = back ? r.int(-a + 2, a - 2) : (r() < 0.5 ? 1 : -1) * (a - 2);
        let y = low;
        for (let v = low; v <= H; v++) if (m.has(x, v, z)) y = v + 1;
        if (y > low + 1 && m.get(x, y - 1, z) == P.ground) plant(k, P, r, r() < 0.6 ? treeOf(P, r) : r.pick(['Bush', 'Rock']), x, y, z);
      }
      return stairs ? 'terrace' : 'crag';
    },
    // A path of flat stones on the ground, with low posts or lanterns where it begins.
    way(k, m, f, P) {
      const { r } = f,
        n = max(1, round(f.d / 4)),
        c = P.name == 'alpine' || P.name == 'timber' ? P.stone : P.trim;
      let last = null;
      for (let i = 0; i < n; i++) {
        const x = 4 * i,
          bend = i % 3 == 1 ? (f.dice[0] < 0.5 ? 1 : -1) : 0;
        let g = -99;
        for (let u = 0; u < 4; u++) for (let v = -2; v < 2; v++) g = max(g, f.land(x + u, v));
        if (last != null && g - last > 1) m.box(x - 3, last - 3 < 0 ? min(0, last) : last - 3, -2, x + 1, last + 1, 2, c);
        for (const [z, o] of [[-2, 0], [-1, 1], [0, 0], [1, 1]]) if (i < n - 1 || !o) k.beam(0, 2, x + (o ? 2 : 0), g, z + bend, 4, c);
        last = g;
      }
      for (const z of [-3, 3]) {
        const g = f.land(1, z);
        k.rod(1, 1, g, z, 4, P.name == 'east' ? 40 : 1), k.box(-1, g + 4, z - 2, 3, g + 5, z + 2, P.trim);
      }
      return true;
    },
    wall(k, m, f, P) {
      const a = -floor(f.w / 2);
      if (f.w < 12 || f.h < 5) return false;
      if (P.name == 'east') {
        // White plaster under a tiled coping on a stone foot.
        for (const z of run(a, a + 4 * floor(f.w / 4), 8)) {
          const g = f.ground(-2, z, 2, z + 8),
            h = max(f.land(0, z), f.land(0, z + 7)) + min(f.h - 2, 6);
          m.box(-2, g, z, 2, g + 2, z + 8, P.stone), m.box(-1, g + 2, z, 1, h, z + 8, 2);
          for (const t of [0, 1]) k.slope(t ? 0 : -4, z, t ? 4 : 0, z + 8, h, t ? 0 : 1, P.roof);
        }
        return 'plaster';
      }
      const big = f.h >= 8 && f.d >= 4;
      curtain(k, m, f, P, a, a + floor(f.w), min(f.h - 3, big ? 9 : 5), { tower: big ? min(8, 2 * floor(f.d / 2) + 2) : f.w > 20 ? 6 : 0, tops: P.name == 'castle' || P.sand });
      return big ? 'curtain' : 'garden';
    },
    // A house for the room there is: a small one of this file under 16 tiles, else one the architect designs for the plot.
    annex: (k, m, f, P, o) => {
      if (f.w >= 18 && f.d >= 16 && f.h >= 24) {
        const b = B.make('house', E().rng(f.r.int(1, 1e9)), { look: { ...P.L }, site: { w: min(24, f.w - 2), d: min(20, f.d - 2), role: o.lives } });
        if (b && b.box[1][1] <= f.h + 2 && b.parts.length <= f.most) return graft(k, b, 0, 0, 0), 'designed';
      }
      return cottage(k, m, f, P);
    },
    // A small holy house on posts, a lantern stone before it.
    shrine(k, m, f, P) {
      const { r } = f,
        w = min(8, 2 * floor(min(f.w, f.d) / 2) - 2);
      if (w < 6) return false;
      const o = w / 2;
      m.box(-o - 1, 0, -o - 1, o + 1, 2, o + 1, P.stone), m.box(o + 1, 0, -2, o + 2, 1, 2, P.stone);
      if (P.sand || P.name == 'marble' || P.name == 'castle') {
        m.box(-o, 2, -o, o, 8, o, P.stone), arch(m, 0, 0, o, -2, 2, 2, 3, 'point', P.stone), m.box(-1, 2, -2, 0, 7, 2, P.accent);
        m.box(-o - 1, 8, -o - 1, o + 1, 9, o + 1, P.trim);
        P.sand ? dome(k, 0, 0, 9, w, P.accent, 1) : spire(k, 0, 0, 9, w + 2, w, P.roof, 4);
        return 'stone';
      }
      for (const x of [-o + 1, o - 1]) for (const z of [-o + 1, o - 1]) k.rod(1, x, 2, z, 6, 40);
      m.box(-o + 1, 2, -o + 2, 0, 7, o - 2, P.post);
      k.box(-o, 7, -o, o, 8, o, P.wood), k.box(-o - 1, 8, -o - 1, o + 1, 9, o + 1, P.wood);
      k.hip(-o - 3, -o - 3, o + 3, o + 3, 9, P.roof), k.rod(1, 0, 11 + (o >> 1), 0, 3, 1);

      return 'wood';
    },
    // A high lamp: a post on a stone foot with a glowing box under a small roof, or a fire on a cairn.
    lantern(k, m, f, P) {
      const h = clamp(f.h, 8, 12);
      if (P.wild) {
        crag(m, f.r, -4, -4, 4, 4, 0, (x, z) => (h - 3) * (1.05 - hypot(x, z) / 9), P.rock, { size: 4 });
        m.box(-2, 0, -2, 2, h - 2, 2, P.rock), k.box(-2, h - 2, -2, 2, h - 1, 2, 34);
        return 'cairn';
      }
      m.box(-3, 0, -3, 3, 2, 3, P.stone), m.box(-2, 2, -1, 2, h - 6, 1, P.stone), m.box(-1, 2, -2, 1, h - 6, 2, P.stone);
      m.box(-2, h - 6, -2, 2, h - 5, 2, P.trim), m.box(-2, h - 5, -2, 2, h - 2, 2, 35);
      k.hip(-4, -4, 4, 4, h - 2, P.roof), k.rod(1, 0, h - 1, 0, 3, 1);
      return 'lamp';
    },
    clump(k, m, f, P) {
      const { r } = f,
        R = min(f.w, f.d) / 2 - 1.5,
        n = clamp(round(R * R * 0.32), 5, 11),
        at = [];
      plant(k, P, r, treeOf(P, r, true), 0, f.land(0, 0), 0), at.push([0, 0]);
      for (let i = 0; i < 80 && at.length < n; i++) {
        const t = r() * 6.28,
          d = R * sqrt(r()),
          [x, z] = [round(cos(t) * d), round(sin(t) * d)];
        if (at.some((q) => hypot(q[0] - x, q[1] - z) < 2.7)) continue;
        at.push([x, z]), plant(k, P, r, treeOf(P, r, d < R * 0.4), x, f.land(x, z), z);
      }
      return true;
    },
    stone(k, m, f, P) {
      const { r } = f,
        h = clamp(f.h, 7, 18);
      if (P.wild || P.name == 'timber') {
        // Standing stones: one tall, others round it.
        m.box(-2, 0, -2, 2, h, 2, P.rock), m.cut(-2, h - 4, 0, 2, h, 2), m.wedge(0, -2, 2, h - 4, 0, 4, 2, 0, 0, P.rock);
        if (f.w >= 6) for (const [x, z, t] of [[4, -5, 0.45], [-4, 5, 0.6]]) m.box(x - 1, 0, z - 2, x + 1, max(4, round(h * t)), z + 2, P.rock);
        return 'menhir';
      }
      const b = fit(P, r, 'obelisk', f.w + 2, f.d + 2, h + 4, f.most);
      if (b) return graft(k, b, 0, 0, 0), 'obelisk';
      m.box(-3, 0, -3, 3, 2, 3, P.trim), m.box(-2, 2, -2, 2, h - 3, 2, P.stone), m.box(-3, h - 4, -3, 3, h - 3, 3, P.trim), spire(k, 0, 0, h - 3, 6, 4, P.accent, 4);
      return 'pillar';
    },
    outcrop(k, m, f, P) {
      const { r } = f,
        W = floor(f.w / 2),
        D = floor(f.d / 2),
        N = noise(r),
        ox = (r() - 0.5) * D * 0.7,
        oz = (r() - 0.5) * W * 0.7,
        q = crag(m, r, -D, -W, D, W, f.ground(-D, -W, D, W), (x, z) => f.h * (1.05 - hypot((x - ox) / D, (z - oz) / W)) * (1 + 0.3 * N(x, z, 8)), P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, cut: 0.8, size: 6 });
      if (!q.cells.length) return false;
      const c = [...q.cells].sort((s, t) => t.h - s.h)[min(1, q.cells.length - 1)];
      plant(k, P, r, treeOf(P, r), (c.a + c.b) >> 1, c.h, (c.d + c.e) >> 1);
      for (let i = 0; i < 2; i++) plant(k, P, r, 'Rocks', D + 1, f.land(D + 1, 0), r.int(-W, W));
      return true;
    },
  };
  // Small ones of what the other files build large.
  const SMALL = {
    barn: {
      red(k, m, f, P) {
        const L = P.L,
          keep = [L.wall, L.gable, L.door];
        (L.wall = L.gable = P.sand ? P.stone : P.name == 'alpine' ? 40 : 33), (L.door = 40);
        const got = cottage(k, m, f, { ...P, wall: L.wall });
        [L.wall, L.gable, L.door] = keep;
        return got;
      },
    },
    well: {
      small(k, m, f, P) {
        if (f.w < 6 || f.d < 6) return false;
        m.box(-3, 0, -3, 3, 2, 3, P.stone), k.box(-2, 2, -2, 2, 3, 2, 32);
        for (const z of [-2, 2]) k.rod(1, 0, 2, 1.5 * z, 4, 40);
        k.box(-2, 5, -4, 2, 6, 4, P.wood), k.hip(-4, -4, 4, 4, 6, P.roof);
        return true;
      },
    },
    camp: {
      tents(k, m, f, P) {
        if (f.w < 10 || f.d < 8) return false;
        const c = P.accent == 1 ? 33 : P.accent;
        // Two tents, open to the fire between them.
        for (const [z, col] of [[-floor(f.w / 2) + 4, c], [floor(f.w / 2) - 4, 2]]) {
          for (const s of [0, 1]) m.wedge(0, -4, 2, 0, s ? z : z - 2, 4, 2, 0, s ? 0 : 1, col);
          k.rod(1, 2, 0, z, 5, 40), k.rod(1, -4, 0, z, 5, 40);
        }
        k.beam(0, 2, 2, 0.2, -2, 4, 40), k.beam(2, 0, 3, 0.4, -2, 4, 40), k.rod(1, 4, 0, 0, 2, 40);
        return true;
      },
    },
    boat: {
      small(k, m, f, P) {
        if (min(f.w, f.d) < 4 || max(f.w, f.d) < 12) return false;
        // Along the shore, broadside to the road where there is room: pointed at both ends, which stand a little higher.
        const z = f.w >= f.d,
          L = max(f.w, f.d) >= 13 ? 4 : 2,
          box = (a, y, b, d, h, e, c) => (z ? m.box(b, y, a, e, h, d, c) : m.box(a, y, b, d, h, e, c)), // a..d along the boat
          tri = (y, a, cy, ca) => (z ? m.wedge(0, 0, 1, y, a, 4, 4, cy, ca, 2) : m.wedge(2, 0, 1, a, y, 4, 4, ca, cy, 2));
        box(-L, 0, -2, L, 3, 2, P.wood), (z ? m.cut(-1, 2, 1 - L, 1, 3, L - 1) : m.cut(1 - L, 2, -1, L - 1, 3, 1));
        for (const e of [0, 1]) for (const s of [0, 1]) z ? m.wedge(1, 0, 4, s ? 0 : -2, e ? L : -L - 4, 2, 4, s ? 0 : 1, e ? 0 : 1, P.wood) : m.wedge(1, 0, 4, e ? L : -L - 4, s ? 0 : -2, 4, 2, e ? 0 : 1, s ? 0 : 1, P.wood);
        // Mast, a sail in one triangle, a small one before it.
        for (let y = 1; y < 15; y += 4) k.rod(1, 0, y, 0, 4, 40);
        box(1, 5, 0, 5, 9, 1, 2), tri(9, 1, 0, 0), tri(5, 5, 0, 0), tri(5, -4, 0, 1);
        return true;
      },
    },
  };

  // ==== more ways through ============================================================================================
  // One frame of a row over the road at x, wd deep: legs, an arch or a lintel, what crowns it. Gives the top of its wall.
  function bay(k, m, f, P, x, wd, kind, clear, side, over, c = P.stone) {
    const { z0, z1, D } = f,
      W = f.W,
      spring = D + max(5, clear - (kind == 'flat' ? 0 : 1)),
      top = spring + rise(kind, W),
      T = top + over;
    m.box(x, f.low, z0 - side, x + wd, T, z1 + side, c);
    arch(m, 0, x, x + wd, z0, z1, f.low, spring, kind, c);
    return { spring, top, T };
  }
  const roundOf = (P, r, W) => (P.name == 'east' || P.name == 'sandstone' ? 'flat' : P.name == 'adobe' ? (chain('point', W / 2) ? 'point' : 'facet') : pickArch(r, W, ['round', 'facet', 'round']));
  // A cloud of leaves with cut corners, w wide: narrower under it and on its top.
  function leafy(m, x, z, w, y, h, c) {
    drum(m, x, z, w, y, y + h - 1, c);
    const n = w - 4,
      o = n / 2;
    if (n >= 8) drum(m, x, z, n, y - 2, y, c), drum(m, x, z, n, y + h - 1, y + h + 2, c);
    else m.box(x - o, y - 2, z - o, x + o, y + h + 2, z + o, c);
  }
  // What a way through rock has in any case: a pier at both sides and a lintel over it, each a little other in size.
  function whole(f, x, top, r) {
    const { z0, z1 } = f,
      out = [],
      n = max(1, round((2 * x) / 9));
    for (let i = 0; i < n; i++) {
      const a = round(-x + (2 * x * i) / n),
        b = round(-x + (2 * x * (i + 1)) / n);
      // (Their faces do not lie in one plane: one of the three stands back.)
      const q = r.int(0, 2),
        e = (j) => [i == 0 && q == j ? 1 : 0, i == n - 1 && q == (j + 1) % 3 ? 1 : 0];
      out.push([a + e(0)[0], z0 - r.int(4, 7), b - e(0)[1], z0 + 1, f.low, top + r.int(-2, 3)], [a + e(1)[0], z1 - 1, b - e(1)[1], z1 + r.int(4, 7), f.low, top + r.int(-2, 3)], [a + e(2)[0], z0 - 2, b - e(2)[1], z1 + 2, top - 6, top + 3 + r.int(0, 2)]);
    }
    // At each end a lower lump stands before one or both piers, so that the face over the road is not one plane.
    for (const s of [1, -1]) for (const e of [0, 1]) {
      if (r() < 0.25) continue;
      const w = r.int(4, 6),
        g = r.int(0, 1),
        deep = r.int(1, 3),
        h = round(f.low + (top - f.low) * (0.3 + 0.4 * r()));
      out.push([s > 0 ? x - 3 : -x - deep, e ? z1 + g : z0 - g - w, s > 0 ? x + deep : 3 - x, e ? z1 + g + w : z0 - g, f.low, h]);
    }
    return out;
  }
  // The hole of it, broken in slants, pointed where the road is narrow.
  const cave = (W) => (W >= 12 ? 'facet' : 'point');
  const bore = (m, f, a, b, low, spring, c) => {
    const kind = cave(f.W),
      top = spring + rise(kind, f.W),
      { z0, z1 } = f;
    m.hole = [z0, z1, top];
    m.cut(a - 1, low, z0, b + 1, top, z1);
    arch(m, 0, a, b, z0, z1, low, spring, kind, c);
    // What the slants rest against, so that none of them hangs loose where the rock is uneven.
    for (const [p, q] of [[z0 - 1, z0], [z1, z1 + 1]]) m.box(a, f.free(a, low, p, b, spring, q) ? low : spring - 3, p, b, top + 1, q, c);
    m.box(a, top, z0 - 1, b, top + 1, z0, c), m.box(a, top, z0 - 1, b, top + 1, z1 + 1, c);
  };
  // Where the slants begin: over what the road or its walls need at the shoulders of the hole.
  const shoulder = (f, x, y) => {
    for (let n = 0; n < 9 && !(f.free(-x, y, f.z0, x, y + 5, f.z0 + 3) && f.free(-x, y, f.z1 - 3, x, y + 5, f.z1)); n++) y++;
    return y;
  };
  const PASS = {
    arch: {
      // Free masonry: two piers with buttresses, an arch, a stone over its middle, a stepped head.
      stone(k, m, f, P) {
        if (P.wild) return false;
        const { r, z0, z1 } = f,
          wd = f.d >= 5 ? 6 : 4,
          side = min(6, f.pw),
          kind = roundOf(P, r, f.W),
          t = bay(k, m, f, P, -wd / 2, wd, kind, f.clear, side, 3),
          x = wd / 2;
        m.box(-x - 1, t.T - 1, z0 - side - 1, x + 1, t.T, z1 + side + 1, P.trim);
        for (const [z, s] of [[z0 - side, -1], [z1 + side, 1]]) {
          const g = f.ground(-x, s > 0 ? z : z - 2, x, s > 0 ? z + 2 : z),
            h = round((t.T - g) * 0.55) + g;
          if (h - g > 6) m.box(-2, g, s > 0 ? z : z - 2, 2, h, s > 0 ? z + 2 : z, P.stone), m.wedge(0, -2, 2, h, s > 0 ? z : z - 2, 4, 2, 0, s > 0 ? 0 : 1, P.stone);
          for (const e of [1, -1]) batter(m, 2, s > 0 ? z - side : z, s > 0 ? z : z + side, e * x, e, g, P.stone);
        }
        const c = (z0 + z1) / 2,
          n = r.int(0, 2);
        if (n == 0) for (const [w, h] of [[f.W + 2, 2], [max(8, f.W * 0.55), 4], [6, 6]]) m.box(-x + 1, t.T, round(c - w / 2), x - 1, t.T + h, round(c + w / 2), P.stone);
        else if (n == 1) crown(m, -x - 1, z0 - side - 1, x + 1, z1 + side + 1, t.T + 1, P.stone);
        else for (const z of [z0 - side / 2, z1 + side / 2]) m.box(-2, t.T, z - 2, 2, t.T + 3, z + 2, P.stone), spire(k, 0, z, t.T + 3, 5, 6, P.roof, 4);
        if (kind != 'point') for (const s of [1, -1]) m.box(s > 0 ? x : -x - 1, t.top, c - 2, s > 0 ? x + 1 : -x, t.top + 3, c + 2, P.trim);
        return true;
      },
      // A hole through a rib of rock that comes down from both sides.
      rock(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          wd = clamp(2 * round(f.d / 2), m.wary ? 4 : 8, 14),
          a = z0 - min(f.pw + f.wing, 12),
          b = z1 + min(f.pw + f.wing, 12),
          spring = shoulder(f, wd / 2, D + max(4, clear - 2)),
          top = spring + rise(cave(f.W), f.W),
          N = noise(r),
          s = r() < 0.5 ? 1 : -1,
          c = (z0 + z1) / 2;
        crag(m, r, -wd / 2, a, wd / 2, b, f.low, (x, z) => {
          const out = max(0, z0 - 3 - z, z - z1 - 3);
          return top + 4 + 3 * N(x, z, 9) + (s * (z - c)) / 4 - out * 1.3 - (abs(x) > wd / 2 - 3 ? 1.5 : 0);
        }, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, size: 7, cut: 0.8, way: [z0 - 4, z1 + 4, top + 2], more: whole(f, wd / 2 - 1, top, r) });
        bore(m, f, -wd / 2, wd / 2, f.low, spring, P.rock);
        for (const z of [a + 1, b - 1]) plant(k, P, r, 'Rocks', wd / 2 + 1, f.land(wd / 2 + 1, z), z);
        return true;
      },
      // An old arch, its head broken, a stump of the wall it stood in at each side.
      old(k, m, f, P) {
        if (P.wild && !P.sand) return false;
        const { r, z0, z1 } = f,
          side = min(6, f.pw),
          t = bay(k, m, f, P, -2, 4, roundOf(P, r, f.W), f.clear, side, 2);
        let h = t.T;
        for (const u of cuts(r, z0 - side, z1 + side, 4, 6).slice(0, -1)) h = clamp(h + r.int(-2, 3), t.T, t.T + 5), h > t.T + 1 && m.box(-2, t.T, u, 2, h, min(u + 5, z1 + side), P.stone);
        for (const [s, z] of [[-1, z0 - side], [1, z1 + side]]) {
          let y = round(t.T * 0.7);
          for (let u = 0; u + 4 <= min(16, f.wing + 6) && y > f.low + 3; u += 4, y -= r.int(2, 5)) m.box(-2, f.ground(-2, s > 0 ? z + u : z - u - 4, 2, s > 0 ? z + u + 4 : z - u), s > 0 ? z + u : z - u - 4, 2, y, s > 0 ? z + u + 4 : z - u, P.stone);
        }
        return true;
      },
    },
    torii: {
      // Posts on stone feet, a tie beam through them, a double head that sweeps up at its ends.
      great(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          y = D + clear + 1,
          c = 33,
          a = z0 - 4,
          b = z1 + 4,
          big = f.W > 18;
        for (const z of [a, z1]) {
          const g = f.ground(-2, z, 2, z + 4);
          m.box(-3, g, z - (z == a ? 1 : 0), 3, g + 2, z + (z == a ? 4 : 5), P.stone);
          m.box(-1, g + 2, z, 1, y + 5, z + 4, c), m.box(-2, g + 2, z + 1, 2, y + 5, z + 3, c);
          if (big) for (const x of [-7, 5]) m.box(x, f.ground(x, z, x + 2, z + 4), z, x + 2, y - 3, z + 4, c), m.box(min(x, 1), y - 5, z + 1, max(x, -1) + 2, y - 3, z + 3, c);
        }
        m.box(-1, y, a - 4, 1, y + 2, b + 4, c), m.box(-1, y + 2, (z0 + z1) / 2 - 2, 1, y + 5, (z0 + z1) / 2 + 2, P.accent == 33 ? 35 : P.accent);
        m.box(-2, y + 5, a - 4, 2, y + 7, b + 4, c), m.box(-3, y + 7, a - 6, 3, y + 8, b + 6, 32);
        for (const [z, s] of [[a - 6, 0], [b + 2, 1]]) m.wedge(0, -3, 3, y + 8, z, 2, 4, 0, s, 32);
        return true;
      },
    },
    // A row of frames, each a little other in height and depth: rhythm of light and shade.
    ribs: {
      row(k, m, f, P) {
        const { r } = f,
          n = max(2, round((f.d - 4) / 7) + 1),
          gap = (f.d - 4) / (n - 1),
          side = P.wild ? min(5, f.pw) : 4,
          kind = P.wild ? 'flat' : roundOf(P, r, f.W),
          xs = [];
        for (let i = 0; i < n; i++) {
          const x = round(-f.d / 2 + gap * i),
            up = i % 2 ? 0 : r.int(1, 3),
            t = bay(k, m, f, P, x, 4, kind, f.clear + up, side, 2, P.name == 'east' ? P.post : P.wild && !P.sand ? P.wood : P.stone);
          xs.push(x);
          m.box(x - 1, t.T - 1, f.z0 - side - 1, x + 5, t.T, f.z1 + side + 1, P.name == 'east' ? P.roof : P.trim);
          if (!(i % 2)) for (const z of [f.z0 - side / 2, f.z1 + side / 2]) m.box(x, t.T, z - 2, x + 4, t.T + 2, z + 2, P.name == 'east' ? P.post : P.stone);
        }
        // Low walls join their feet on one side, a rail on the other.
        for (let i = 0; i + 1 < n; i++) m.box(xs[i] + 4, f.ground(xs[i] + 4, f.z0 - 4, xs[i + 1], f.z0 - 2), f.z0 - 4, xs[i + 1], f.D + 3, f.z0 - 2, P.stone), k.beam(0, 1, xs[i] + 4, f.D + 3, f.z1 + 2, max(4, xs[i + 1] - xs[i] - 4), P.wood);
        f.bayOf = (p) => clamp(xs.findLastIndex((x) => p.x >= x - 1), 0, n - 1);
        return true;
      },
    },
    gallery: {
      // Bays under a roof and open ones by turns, a wall with openings at one side.
      hall(k, m, f, P) {
        const { r, z0, z1, D } = f,
          n = max(2, round(f.d / 8)),
          L = floor(f.d / n),
          side = 4,
          x0 = -floor((n * L) / 2),
          kind = P.wild ? 'flat' : roundOf(P, r, f.W),
          odd = r.int(0, 1),
          wood = P.name == 'timber' || P.name == 'alpine' || (P.wild && !P.sand),
          c = P.name == 'east' ? P.post : wood ? P.wood : P.stone,
          tops = [];
        for (let i = 0; i <= n; i++) tops.push(bay(k, m, f, P, x0 + i * L - (i == n ? 4 : 0), 4, kind, f.clear + (kind == 'flat' ? 1 : 0), side, 2, c));
        const T = tops[0].T;
        // A gable over both ends, light boards on the beams.
        if (wood) for (const [x, s] of [[x0, -1], [x0 + n * L, 1]]) {
          const u = k.side(2, s, x);
          for (const y of [T - 1, T - 3]) u.boardH(z0 - side, y, z1 - z0 + 2 * side, P.L.trim ?? 3);
          k.gable(0, [z0 - side - 2, z1 + side + 2], s > 0 ? [x - 4, x + 1] : [x - 1, x + 4], T, P.L, { ends: ['light', 'light'] });
        }
        for (let i = 0; i < n; i++) {
          const a = x0 + i * L,
            b = a + L;
          m.box(a, T - 2, z0 - side, b, T, z0 - side + 4, c), m.box(a, T - 2, z1 + side - 4, b, T, z1 + side, c);
          if (i % 2 == odd) {
            if (wood || P.name == 'east') {
              m.box(a, T, z0 - side, b, T + 1, z1 + side, P.wood);
              for (const [z, s] of [[z0 - side - 2, 1], [z1 + side - 2, 0]]) k.slope(a, z, b, z + 4, T + 1, s ? 3 : 2, P.roof);
              m.box(a, T + 1, z0 - side + 2, b, T + 3, z1 + side - 2, P.roof);
            } else m.box(a, T, z0 - side, b, T + 2, z1 + side, P.stone), m.box(a, T + 2, z0 - side + 3, b, T + 4, z1 + side - 3, P.stone), m.cut(a + 2, T + 2, (z0 + z1) / 2 - 2, b - 2, T + 4, (z0 + z1) / 2 + 2);
          }
          const g = f.ground(a, z0 - side, b, z0);
          m.box(a + 4 - (i ? 0 : 0), g, z0 - side, b, D + 3, z0 - side + 2, P.stone);
        }
        f.bayOf = (p) => clamp(floor((p.x - x0) / L), 0, n - 1);
        return true;
      },
    },
    // A bridge for people or water across the road: a run of arches, the widest over the road.
    bridge: {
      aqueduct(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          kind = roundOf(P, r, f.W),
          t = bay(k, m, f, P, -2, 4, kind, f.clear, 4, 2),
          a = -floor(f.w / 2),
          b = a + floor(f.w),
          T = t.T;
        for (const [s, z, end] of [[-1, z0 - 4, a], [1, z1 + 4, b]]) {
          let u = z;
          while (abs(end - u) >= 12) {
            const p = s > 0 ? u : u - 12,
              g = f.ground(-2, p, 2, p + 12);
            m.box(-2, g, p, 2, T, p + 12, P.stone);
            if (T - g > 12) arch(m, 0, -2, 2, s > 0 ? p : p + 4, s > 0 ? p + 8 : p + 12, g, T - 7, kind == 'point' || kind == 'flat' ? kind : 'round', P.stone);
            u += 12 * s;
          }
          const p = s > 0 ? u : u - 4,
            g = f.ground(-3, p, 3, p + 4);
          m.box(-3, g, p, 3, T + 3, p + 4, P.stone), m.box(-4, T + 2, p - 0, 4, T + 3, p + 4, P.trim);
        }
        const [p, q] = [a + ((z0 - 4 - a) % 12), b - ((b - z1 - 4) % 12)];
        m.box(-3, T, p, 3, T + 1, q, P.trim);
        for (const x of [-3, 2]) m.box(x, T + 1, p, x + 1, T + 2, q, P.stone);
        return true;
      },
      // Two towers of wood and a roofed or open walk between them.
      foot(k, m, f, P) {
        if (P.sand || P.name == 'marble') return false;
        return GATES.timber.walk(k, m, f, P);
      },
    },
    canopy: {
      // Two old trees whose crowns meet over the way.
      trees(k, m, f, P) {
        if (P.sand) return false;
        const { r, z0, z1, D, clear } = f,
          leaf = P.snow ? 2 : P.leaf == 1 ? 36 : P.leaf,
          y = D + clear + 1,
          mid = (z0 + z1) / 2;
        for (const [e, w] of [[z0 - 2, 1], [z1 + 2, -1]]) {
          const g = f.ground(-3, e - 3, 3, e + 3),
            x = r.int(-1, 1),
            lift = r.int(0, 2);
          // Trunk with roots, and a limb that leans over the road.
          m.box(x - 2, g, e - 2, x + 2, y + 4, e + 2, P.wood);
          for (const t of [1, -1]) batter(m, 2, e - 2, e + 2, x + 2 * t, t, g, P.wood);
          batter(m, 0, x - 2, x + 2, e - 2 * w, -w, g, P.wood);
          const big = 2 * round(clamp(f.W / 2 + 3, 10, 16) / 2),
            over = e + w * round(f.W / 4 + 1);
          leafy(m, x + r.int(-1, 1), over, big, y + 1 + lift, 6, leaf);
          leafy(m, x + (r() < 0.5 ? 4 : -4), e - w * 2, 10, y - 1 + r.int(0, 2), 5, leaf);
          leafy(m, x + r.int(-3, 3), round((over + e) / 2), 10, y + 6 + lift, 4, leaf);
        }
        if (f.W >= 18) leafy(m, 0, 2 * round(mid / 2), 8, y + 2, 5, leaf);
        m.cut(-20, 0, z0, 20, y, z1);
        return true;
      },
      rocks: (k, m, f, P) => PASS.arch.rock(k, m, { ...f, d: min(f.d, 8) }, P),
    },
    // A way through the hill: rock over and beside the road for a while, a hole in its roof where light falls in.
    tunnel: {
      rock(k, m, f, P) {
        const { r, z0, z1, D, clear } = f,
          x1 = floor(f.d / 2),
          x0 = -x1,
          reach = min(f.pw + f.wing, 16),
          spring = shoulder(f, x1, D + max(4, clear - 2)),
          top = spring + rise(cave(f.W), f.W),
          N = noise(r);
        if (f.d < 12 || reach < 5) return false;
        crag(m, r, x0, z0 - reach, x1, z1 + reach, f.low, (x, z) => {
          const out = max(0, z0 - 4 - z, z - z1 - 4),
            end = max(0, 4 - (x1 - abs(x)));
          return top + 5 + 3.5 * N(x, z, 12) - out * 0.9 - end * 0.8;
        }, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, size: 7, cut: 0.75, way: [z0 - 4, z1 + 4, top + 2], more: whole(f, x1 - 1, top, r) });
        bore(m, f, x0, x1, f.low, spring, P.rock);
        if (f.d >= 26) m.cut(-3, top - 4, z0 + 3, 4, top + 14, z1 - 3);
        for (let i = 0; i < f.d / 5; i++) {
          const x = r.int(x0 + 2, x1 - 4),
            z = r() < 0.5 ? z0 - r.int(4, reach - 1) : z1 + r.int(4, reach - 1);
          let y = f.low;
          for (let v = f.low; v < top + 14; v++) if (m.has(x, v, z)) y = v + 1;
          if (y > f.low + 2) plant(k, P, r, treeOf(P, r), x, y, z);
        }
        return true;
      },
    },
    // A row of trees at both sides whose crowns nearly meet: one part a tree with blocks of our own.
    avenue: {
      trees(k, m, f, P) {
        const { r, z0, z1 } = f,
          n = max(2, round(f.d / 7));
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
          const x = round(-f.d / 2 + ((i + 0.5) * f.d) / n) + r.int(-1, 1),
            z = s > 0 ? z1 + 2 + r.int(0, 2) : z0 - 2 - r.int(0, 2);
          plant(k, P, r, P.stock ? treeOf(P, r, true) : P.sand ? 'Palm' : P.snow || P.name == 'alpine' ? 'PineGiant' : r.pick(['TreeHuge', 'TreeGiant']), x, f.land(x, z), z, i);
        }
        return true;
      },
    },
  };
  // Gates of a road in the air stand on a cradle of their own under the deck: float (nothing below) or bracket (held by the road).
  const aloft = (all) => (k, m, f, P, o) => {
    if (o.form == 'float' || o.form == 'bracket') {
      if (f.D < 6 || !Object.keys(all).length) return null;
      (f.afloat = true), (m.floor = -99), (f.low = 0), (f.ground = () => 0), (f.wing = 0), (f.pw = min(f.pw, 8));
      const got = forms(all)(k, m, f, P, { ...o, form: null });
      if (!got) return null;
      const h = min(4, f.D - 3),
        x = 2;
      m.box(-x, 0, f.z0 - 4, x, h, f.z1 + 4, P.wild ? P.rock : P.stone);
      m.wedge(0, -x, x, -4, f.z0 - 4, 4, 4, 1, 1, P.wild ? P.rock : P.stone), m.wedge(0, -x, x, -4, f.z1, 4, 4, 1, 0, P.wild ? P.rock : P.stone);
      m.box(-x, -4, f.z0, x, 0, f.z1, P.wild ? P.rock : P.stone);
      return got;
    }
    return forms(all)(k, m, f, P, o);
  };

  // ==== the road's own big pieces ====================================================================================
  // These follow the road (f.path) and are laid in the map's own directions. What stands beside it is put together of columns 4 by 4 tiles.
  // near(x, z) -> { p, u }: the nearest place of the road and how far out from its line, to the right.
  function beside(f) {
    const S = f.path,
      cell = new Map();
    S.forEach((p, i) => {
      const w = floor(p.x / 16) + ',' + floor(p.z / 16);
      cell.has(w) ? cell.get(w).push(i) : cell.set(w, [i]);
    });
    return (x, z, reach = 40) => {
      let d = reach * reach,
        i = -1;
      const n = ceil(reach / 16);
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const j of cell.get(floor(x / 16) + a + ',' + (floor(z / 16) + b)) ?? []) {
        const e = (S[j].x - x) ** 2 + (S[j].z - z) ** 2;
        if (e < d) (d = e), (i = j);
      }
      if (i < 0) return null;
      const p = S[i];
      return { p, i, u: (x - p.x) * -p.hz + (z - p.z) * p.hx, t: (x - p.x) * p.hx + (z - p.z) * p.hz };
    };
  }
  // Every column 4 by 4 beside the road between u0 and u1 tiles outside its own parts, on the sides asked for (0 left, 1 right, 2 both):
  // go({ x, z (its low corner), side, u (out from the road's parts), s (along the road), p }).
  function columns(f, side, u0, u1, go) {
    const S = f.path,
      near = beside(f),
      mid = S[S.length >> 1],
      far = max(...S.map((p) => max(...p.out))) + u1 + 6,
      seen = new Set();
    for (const e of side == 2 ? [0, 1] : [side]) {
      // The grid starts where the wall begins at the middle of the stretch.
      const w = e ? 1 : -1,
        n = mid.out[e] + u0,
        along = abs(mid.hx) > abs(mid.hz),
        edge = along ? mid.z + w * mid.hx * n : mid.x - w * mid.hz * n,
        out = along ? sign(w * mid.hx) : sign(-w * mid.hz),
        line = out > 0 ? ceil(edge) : floor(edge),
        [px, pz] = along ? [round(mid.x), line] : [line, round(mid.z)];
      for (const q of S) for (let v = q.out[e] + u0 - 3; v < q.out[e] + u1 + 3; v += 2) {
        const i = floor((q.x - w * q.hz * v - px) / 4),
          j = floor((q.z + w * q.hx * v - pz) / 4),
          k = i + ',' + j;
        if (seen.has(k)) continue;
        seen.add(k);
        const x = px + 4 * i,
          z = pz + 4 * j,
          c = near(x + 2, z + 2, far);
        if (!c || (c.u > 0 ? 1 : 0) != e || (c.i == 0 && c.t < -2) || (c.i == S.length - 1 && c.t > 2)) continue;
        let low = 99;
        for (const a of [0.2, 3.8]) for (const b of [0.2, 3.8]) {
          const t = near(x + a, z + b, far);
          low = t && (t.u > 0 ? 1 : 0) == e ? min(low, abs(t.u) - t.p.out[e]) : -9;
          if (low < u0 - 0.35) break;
        }
        if (low < u0 - 0.35 || low > u1 - 2) continue;
        go({ x, z, side: e, u: low, s: c.p.s, p: c.p, i: c.i });
      }
    }
  }
  const sign = (v) => (v < 0 ? -1 : 1);
  const lipOf = (p, e) => p.y + max(0, p.lip[e]);
  const SHAPES = {
    // What stands along the lip, on the outside of the wall: it hangs three tiles down over the edge and rises 1 to 9 over it.
    lipwork(k, m, f, P, o) {
      const { r } = f,
        form = ['battlement', 'balustrade', 'trees', 'boulders', 'icicles', 'ropes'].includes(o.form) ? o.form : P.wild ? 'boulders' : 'battlement',
        side = o.side ?? 2,
        every = form == 'trees' ? 7 : form == 'boulders' ? 9 : form == 'icicles' ? 6 : form == 'ropes' ? 8 : 6,
        N = noise(r),
        got = new Set(),
        marks = new Set(),
        ends = f.path.at(-1).s;
      f.afloat = false;
      m.floor = -99;
      const bays = [],
        cells = []; // rock and ice are lumps
      columns(f, side, 1.4, 5.4, ({ x, z, side: e, s, p }) => {
        const n = floor(s / every),
          top = round(lipOf(p, e)),
          id = e + ':' + n,
          first = !got.has(id);
        if (!f.free(x, top - 4, z, x + 4, top + 7, z + 4)) return;
        // One tall thing on the beat the planner asks for: with no view it is all that a driver in a pipe has to look at.
        const beat = o.beat ? floor(s / o.beat) : 0,
          mark = o.beat && s - beat * o.beat < 4 && s > 3 && !marks.has(e + ':' + beat),
          tall = clamp(o.tall ?? 7, 4, 9),
          // Rock and ice stand on the ground where it is near, they do not hang on the wall.
          low = o.ground ? f.ground(x, z, x + 4, z + 4) : top - 4,
          lump = form == 'boulders' || form == 'icicles' || form == 'trees',
          root = top - low < 34 && f.free(x, low, z, x + 4, top, z + 4) ? min(low, top - 4) : top - 4;
        // (A rock or a bed of trees with air under it is worse than none.)
        if (lump && o.ground && root > low) return;
        got.add(id);
        bays.push([x, z, n * 2 + e]);
        if (mark) {
          marks.add(e + ':' + beat);
          if (P.wild || form == 'boulders' || form == 'trees') {
            if (form == 'boulders' || form == 'icicles') return void cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: root, h: top + tall });
            if (form == 'trees' && !P.sand) m.box(x, o.ground ? root : top - 2, z, x + 4, top + 1, z + 4, P.stone), plant(k, P, r, treeOf(P, r, true), x + 2, top + 1, z + 2, n * 2 + e);
            else m.box(x, top - 4, z, x + 4, top + tall, z + 4, form == 'icicles' ? 2 : P.rock);
          } else if (form == 'icicles') cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: root, h: top + tall });
          else {
            // A turret grows out of the ground; high in the air it is only a post with a lamp.
            if (o.ground && root > low) return void (m.box(x, top - 2, z, x + 4, top + 1, z + 4, P.stone), m.box(x + 1, top + 1, z + 1, x + 3, top + 4, z + 3, P.trim), m.box(x + 1, top + 4, z + 1, x + 3, top + 6, z + 3, 35));
            m.box(x, root, z, x + 4, top + tall - 2, z + 4, P.stone), m.box(x - 1, top + tall - 3, z - 1, x + 5, top + tall - 2, z + 5, P.trim);
            beat % 2 || P.sand ? k.hip(x - 2, z - 2, x + 6, z + 6, top + tall - 2, P.roof) : m.box(x, top + tall - 2, z, x + 4, top + tall, z + 4, 35);
          }
          return;
        }
        const c = form == 'trees' ? P.stone : form == 'icicles' ? 2 : P.wild || form == 'boulders' ? P.rock : P.stone,
          base = form == 'trees' ? (o.ground ? root : top - 2) : o.ground && root > low ? top - 1 : top - 4; // (high in the air no wall hangs under the lip)
        if (form == 'boulders') {
          if (N(s, 0, 14) > -0.3) cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: root, h: top + 1 + round(1.7 + 1.7 * N(s, 9, 11)) });
        } else if (form == 'icicles') {
          cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: root, h: top + 1 + (n % 2 ? 0 : r.int(2, 6)) });
        } else if (form == 'trees') {
          m.box(x, base, z, x + 4, top, z + 4, c);
          if (first && s > 2 && s < ends - 2) plant(k, P, r, treeOf(P, r, r() < 0.5), x + 2, top, z + 2, n * 2 + e);
        } else if (form == 'battlement') {
          m.box(x, base, z, x + 4, top + 1, z + 4, c);
          if (n % 2 == 0) m.box(x, top + 1, z, x + 4, top + 3, z + 4, c);
        } else {
          // A rail or ropes on posts.
          m.box(x, base, z, x + 4, top + (first ? 4 : 1), z + 4, first ? P.trim : c);
          if (!first) for (const y of form == 'ropes' ? [2, 3] : [3]) k.beam(abs(p.hx) > abs(p.hz) ? 0 : 2, 1, x + (abs(p.hx) > abs(p.hz) ? 0 : 2), top + y, z + (abs(p.hx) > abs(p.hz) ? 2 : 0), 4, form == 'ropes' ? P.wood : P.trim), k.rod(1, x + 2, top + 1, z + 2, 2, P.wood);
        }
      });
      if (!bays.length) return false;
      if (cells.length) heap(m, r, cells, 0, form == 'icicles' ? 2 : P.rock, { cap: 0, cut: 0.9 });
      const by = new Map(bays.map(([x, z, b]) => [floor(x / 2) + ',' + floor(z / 2), b]));
      f.bayOf = (p) => p.bay ?? nearBay(by, p);
      f.apart = true;
      return form;
    },
    // The mass behind a wall of the road: from the ground to the lip and in places over it.
    backing(k, m, f, P, o) {
      const { r } = f,
        form = ['castlewall', 'dam', 'aqueduct', 'glacier', 'hill', 'terrace'].includes(o.form) ? o.form : P.wild ? 'hill' : 'castlewall',
        side = o.side ?? 2,
        w = clamp(floor((o.w ?? 8) * f.part), 4, 16),
        N = noise(r),
        by = new Map(),
        tops = new Map(), // tower -> its columns
        levels = new Map(),
        cells = [], // rock and ice are lumps
        step = form == 'castlewall' ? 20 : form == 'aqueduct' ? 12 : form == 'dam' ? 28 : 16,
        phase = r.int(0, 7),
        len = f.path.at(-1).s,
        deep = form == 'hill' || form == 'terrace' || form == 'glacier' ? w : min(w, form == 'dam' ? 10 : 6);
      let n = 0;
      m.floor = f.o.ground ? -o.y : 0;
      columns(f, side, 1.3, deep + 3, ({ x, z, side: e, s, u, p }) => {
        const lip = round(lipOf(p, e)),
          g = f.ground(x, z, x + 4, z + 4),
          at = (s + phase) % step,
          line = u < 5 && form == 'castlewall' ? 0 : floor(u / 4),
          // Under what stands on the lip already it goes up as far as that.
          cap = f.free(x, g, z, x + 4, lip + 10, z + 4) ? 1e9 : lip - 4,
          box = (a, y, b, c, h, d, v) => (h = min(h, cap)) > y && m.box(a, y, b, c, h, d, v),
          put = (h, c = P.stone, y = g) => min(h, cap) - y >= 3 && box(x, y, z, x + 4, h, z + 4, c);
        if (min(lip, cap) - g < 3 || (cap < 1e9 && !f.free(x, g, z, x + 4, cap, z + 4))) return;
        n++, by.set(floor(x / 2) + ',' + floor(z / 2), floor((s + phase) / step) * 2 + e);
        const no = floor((s + phase) / step),
          id = no + ':' + e;
        if (form == 'castlewall' || (form == 'dam' && at < 8 && line < 2)) {
          // A wall with its walk at the lip and towers that rise over it; a dam has the towers of its sluices.
          const tower = cap > lip && at < 8 && line < 2 && s > 4 && s < len - 4,
            high = levels.get(id) ?? lip + (form == 'dam' ? 6 : no % 2 ? 7 : 10);
          if (tower) levels.set(id, high), put(high), tops.set(id, [...(tops.get(id) ?? []), [x, z, high]]);
          else if (line == 0) {
            // The wall's outer edge stands out at the walk, on a course, with teeth.
            const along = abs(p.hx) > abs(p.hz),
              w = (e ? 1 : -1) * (along ? p.hx : -p.hz) > 0 ? 1 : -1,
              q = along ? (w > 0 ? z + 4 : z - 1) : w > 0 ? x + 4 : x - 1,
              edge = (a, y, b, h, c) => (along ? box(x + a, y, q, x + b, h, q + 1, c) : box(q, y, z + a, q + 1, h, z + b, c));
            put(lip + 1), edge(0, lip - 2, 4, lip + 2, P.stone), form == 'castlewall' && floor(at / 4) % 2 && edge(0, lip + 2, 4, lip + 3, P.stone);
            if (form == 'castlewall' && floor(at / 4) % 2 && lip - g > 9) cap > lip && (along ? slit(m, 0, x + 1, lip - 7, w > 0 ? z : z) : slit(m, 2, z + 1, lip - 7, x));
          }
        } else if (form == 'aqueduct') {
          // Tall piers and arches, and a second lighter row over the lip.
          // (whole arches only: it begins and ends with a pier.)
          if (line || s < (step - phase) % step || s >= floor((len + phase) / step) * step - phase + (len - (floor((len + phase) / step) * step - phase) >= 4 ? 4 : -8)) return;
          const pier = at < 4;
          if (pier) put(lip + 9);
          else box(x, lip - 5, z, x + 4, lip + 1, z + 4, P.stone), box(x, lip + 6, z, x + 4, lip + 9, z + 4, P.stone);
          box(x, lip + 9, z, x + 4, lip + 10, z + 4, P.trim);
          // The corners of the arches, where the road runs straight.
          const along = abs(p.hx) > abs(p.hz),
            ahead = at >= 8 == (along ? p.hx : p.hz) > 0 ? 1 : 0;
          if (!pier && cap > lip && max(abs(p.hx), abs(p.hz)) > 0.97) for (const y of [lip - 9, lip + 2]) if (y > g + 1) along ? m.wedge(2, z, z + 4, x, y, 4, 4, ahead, 1, P.stone, true) : m.wedge(0, x, x + 4, y, z, 4, 4, 1, ahead, P.stone, true);
        } else if (form == 'dam') {
          // It leans out in three steps, with ribs; a tower for the sluice here and there.
          if (line == 0) put(lip + 1);
          else {
            const rib = (at + 4) % 12 < 4,
              h = round(g + (lip - g) * (line == 1 ? (rib ? 0.72 : 0.5) : rib ? 0.4 : 0.2)),
              along = abs(p.hx) > abs(p.hz),
              away = (e ? 1 : -1) * (along ? p.hx : -p.hz) > 0 ? 0 : 1; // the side on which it leans on what is higher
            put(h);
            // Its head falls away outwards.
            if (h - g >= 3 && h < cap && max(abs(p.hx), abs(p.hz)) > 0.97) for (let i = 0; i < 4; i++) along ? m.wedge(0, x + i, x + i + 1, h, z, 4, 4, 0, away, P.stone) : m.wedge(2, z + i, z + i + 1, x, h, 4, 4, away, 0, P.stone);
          }
        } else if (form == 'glacier') cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: g, h: min(cap, round(lip + 4 + 6 * N(x, z, 12) - u * 0.7)) });
        else if (form == 'terrace') put(round(lip + 2 - 3 * line + (at < 8 ? 0 : 1)), P.stone), m.tint(x, round(lip + 1 - 3 * line + (at < 8 ? 0 : 1)), z, x + 4, 99, z + 4, P.ground);
        else {
          const h = min(cap, round(lip + 3 + 4 * N(x, z, 12) - u * 0.8));
          h - g >= 3 && cells.push({ a: x, b: x + 4, d: z, e: z + 4, f: g, h });
          if (h > lip && r() < 0.22) plant(k, P, r, treeOf(P, r), x + 2, h, z + 2, floor((s + phase) / step) * 2 + e);
        }
      });
      if (cells.length) heap(m, r, cells.filter((c) => c.h - c.f >= 3), 0, form == 'glacier' ? 2 : P.rock, { cap: form == 'glacier' ? 0 : P.ground, cut: 0.8 });
      for (const list of tops.values()) {
        // A crown on every tower that came out whole.
        const x0 = min(...list.map((q) => q[0])),
          z0 = min(...list.map((q) => q[1])),
          x1 = max(...list.map((q) => q[0])) + 4,
          z1 = max(...list.map((q) => q[1])) + 4,
          h = list[0][2];
        if (list.length * 16 == (x1 - x0) * (z1 - z0) && x1 - x0 >= 8 && z1 - z0 >= 8 && list.every((q) => q[2] == h)) {
          const w = f.free(x0 - 1, h - 3, z0 - 1, x1 + 1, h + 3, z1 + 1) ? 1 : 0;
          f.dice[3] < 0.5 || P.sand ? crown(m, x0 - w, z0 - w, x1 + w, z1 + w, h, P.stone) : spire(k, (x0 + x1) / 2, (z0 + z1) / 2, h, min(x1 - x0, z1 - z0) + 2, 8, P.roof, 4);
          // Slits to all sides, a course round it at the height of the wall's walk.
          if (f.dice[3] >= 0.5 && w) m.box(x0 - 1, h - 1, z0 - 1, x1 + 1, h, z1 + 1, P.trim);
          for (const [l, a, b, q] of [[2, z0, z1, x0], [2, z0, z1, x1 - 4], [0, x0, x1, z0], [0, x0, x1, z1 - 4]]) slit(m, l, round((a + b) / 2) - 1, h - 6, q);
        } else for (const [x, z] of list.filter((_, i) => i % 2 == 0)) m.box(x, h, z, x + 4, h + 2, z + 4, P.stone);
      }
      if (!n) return false;
      f.bayOf = (p) => p.bay ?? nearBay(by, p);
      return form;
    },
    // Whole arches over a pipe from outside one lip to outside the other, one at each place of o.at.
    hoop(k, m, f, P, o) {
      const S = f.path,
        { r } = f,
        spots = o.at ? o.at.map((i) => i - (o.i0 ?? 0)).filter((i) => S[i]) : [S.length >> 1],
        list = [],
        cells = [];
      m.floor = -99;
      for (const [n, i] of spots.entries()) {
        const p = S[i],
          along = abs(p.hx) > abs(p.hz),
          w = sign(along ? p.hx : -p.hz),
          c = along ? p.z : p.x,
          lo = w > 0 ? 0 : 1,
          j0 = floor(c - p.out[lo] - 1.2),
          j1 = ceil(c + p.out[1 - lo] + 1.2),
          x = round(along ? p.x : p.z) - 2,
          W = j1 - j0 + ((j1 - j0) % 2),
          c0 = P.name == 'east' ? P.post : P.wild ? P.rock : P.stone,
          kind = W >= 12 ? 'facet' : 'round',
          up = rise(kind, W),
          deep = P.wild ? 4 + 2 * (n % 2) : 4;
        if (max(abs(p.hx), abs(p.hz)) < 0.9 || W > 40) continue;
        // Up until its head and its corners are clear of the room over the lips.
        const open = (a, y, b, h) => (along ? f.free(x, y, a, x + deep, h, b) : f.free(a, y, x, b, h, x + deep)),
          e = ceil(W / 5);
        let top = round(max(p.y + (o.clear ?? 7), lipOf(p, 0) + 2, lipOf(p, 1) + 2));
        for (let t = 0; t < 9 && !(open(j0, top - up, j0 + 2, top) && open(j0 + W - 2, top - up, j0 + W, top) && open(j0, top, j0 + W, top + 2) && open(j0, top - ceil(up * 0.7), j0 + e, top) && open(j0 + W - e, top - ceil(up * 0.7), j0 + W, top)); t++) top++;
        const at = [j0 - 4, j0 + W].map((j) => (along ? [x, j] : [j, x]));
        if (!at.every(([u, v], e) => f.free(u, round(lipOf(p, e ? 1 - lo : lo)) - 5, v, u + 4, top + 3, v + 4))) continue;
        // The legs stand on the ground beside the pipe where they can.
        const foot = at.map(([u, v]) => (o.ground ? f.ground(u, v, u + 4, v + 4) : 99)),
          y0 = (e) => {
            const y = round(lipOf(p, e)) - 5,
              [u, v] = at[e == lo ? 0 : 1],
              g = foot[e == lo ? 0 : 1];
            return g < y && y - g < 36 && f.free(u, g, v, u + 4, y, v + 4) ? g : y;
          },
          box = (a, y, b, d) => (along ? m.box(x, y, a, x + deep, d, b, c0) : m.box(a, y, x, b, d, x + deep, c0));
        const s = max(top - up, max(y0(0), y0(1)) + 6);
        box(j0 - 4, y0(lo), j0, s + up + 3), box(j0 + W, y0(1 - lo), j0 + W + 4, s + up + 3), box(j0, s, j0 + W, s + up + 2);
        if (P.wild) {
          // Rock leans on both legs and lies over the head, each time in other sizes.
          const put = (a0, a1, f0, h) => cells.push(along ? { a: x - r.int(1, 2), b: x + deep + r.int(1, 2), d: a0, e: a1, f: f0, h, bay: n } : { a: a0, b: a1, d: x - r.int(1, 2), e: x + deep + r.int(1, 2), f: f0, h, bay: n }),
            ok = (a0, a1, f0, h) => (along ? f.free(x - 2, f0, a0, x + deep + 2, h, a1) : f.free(a0, f0, x - 2, a1, h, x + deep + 2));
          for (const [a0, a1, y1] of [[j0 - r.int(5, 7), j0 - 1, y0(lo)], [j0 + W + 1, j0 + W + r.int(5, 7), y0(1 - lo)]]) {
            const h = round(s + up - r.int(0, 5));
            if (ok(a0, a1, y1, h)) put(a0, a1, y1 - r.int(0, 2), h);
          }
        } else {
          for (const a0 of [j0 - 4, j0 + W]) along ? m.box(x - 1, s + up + 2, a0 - 1, x + deep + 1, s + up + 3, a0 + 5, P.trim) : m.box(a0 - 1, s + up + 2, x - 1, a0 + 5, s + up + 3, x + deep + 1, P.trim);
        }
        arch(m, along ? 0 : 2, x, x + deep, j0, j0 + W, s, s, kind, c0);
        list.push([along ? p.x : p.x, p.z, n]);
      }
      if (!list.length) return false;
      if (cells.length) heap(m, r, cells, 0, P.rock, { cap: 0, cut: 0.9 });
      f.bayOf = (p) => list.reduce((b, q) => (hypot(q[0] - p.x, q[1] - p.z) < hypot(b[0] - p.x, b[1] - p.z) ? q : b))[2];
      f.apart = true;
      return P.wild ? 'rock' : 'arch';
    },
    // Where a pipe begins or ends: a portal as wide as the pipe.
    mouth(k, m, f, P, o) {
      const p = o.path ? f.path[0] : null,
        out = p?.out ?? [(o.left ?? 5) + 0.5, (o.right ?? 5) + 0.5];
      if (max(abs(o.hx ?? 1), abs(o.hz ?? 0)) < 0.92) return false;
      const z0 = -ceil(out[0] + 0.5),
        z1 = ceil(out[1] + 0.5) + ((ceil(out[0] + 0.5) + ceil(out[1] + 0.5)) % 2),
        lip = max(...(o.lip ?? [0, 0])),
        g = { ...f, z0, z1, W: z1 - z0, clear: ceil(max(f.clear, lip + 3)), d: max(6, f.d) };
      g.pw = floor(min(14, max(4, (f.w - g.W) / 2))), (g.wing = 6), (g.low = f.ground(-4, z0 - 4, 4, z1 + 4));
      if (o.blocked) for (let n = 0; n < 8; n++) {
        if (!f.free(-5, g.D, g.z0 - 4, 5, g.D + g.clear + 3, g.z0)) g.z0--;
        if (!f.free(-5, g.D, g.z1, 5, g.D + g.clear + 3, g.z1 + 4)) g.z1++;
      }
      if ((g.z1 - g.z0) % 2) g.z1++;
      g.W = g.z1 - g.z0;
      const form = o.form ?? 'cave';
      if (form == 'gatehouse') return (GATES[P.name] ?? GATES.castle)[P.name == 'castle' || !GATES[P.name] ? 'twin' : Object.keys(GATES[P.name])[0]](k, m, g, P) && form;
      if (form == 'culvert') return PASS.arch.stone(k, m, g, { ...P, wild: false }) && form;
      const ice = form == 'ice' ? { ...P, rock: 2, ground: 2 } : P;
      return PASS.arch.rock(k, m, g, ice) && (form == 'ice' ? form : 'cave');
    },
    // Two great rings beside a loop, one on each side of its band, standing on their own feet.
    wheel(k, m, f, P, o) {
      const S = f.path,
        mid = S[S.length >> 1];
      if (!o.path || S.length < 6) return false;
      const lo = [0, 1, 2].map((i) => min(...S.map((p) => p['xyz'[i]]))),
        hi = [0, 1, 2].map((i) => max(...S.map((p) => p['xyz'[i]]))),
        along = hi[0] - lo[0] > hi[2] - lo[2] ? 0 : 2,
        R = (hi[1] - lo[1]) / 2;
      if (R < 4 || R > 26) return false;
      const cy = round((hi[1] + lo[1]) / 2),
        ca = round((lo[along] + hi[along]) / 2),
        t0 = floor(lo[2 - along] - max(...S.map((p) => max(...p.out))) - 1),
        t1 = ceil(hi[2 - along] + max(...S.map((p) => max(...p.out))) + 1),
        g = f.ground(floor(lo[0]), floor(lo[2]), ceil(hi[0]), ceil(hi[2])),
        q = 2,
        c = P.name == 'east' ? P.post : o.form == 'icering' ? 2 : P.wild ? P.rock : P.stone;
      for (const t of [t0 - 4, t1]) {
        for (let a = -ceil(R + 7); a < R + 7; a += q) for (let y = g; y < cy + R + 8; y += q) {
          const d = hypot(a + 1, y + 1 - cy),
            leg = abs(abs(a + 1) - R * 0.8) < 3 && y < cy - R * 0.4,
            tooth = d < R + 7 && d >= R + 4.5 && Math.round((Math.atan2(y + 1 - cy, a + 1) / PI) * 8) % 2 == 0 && o.form == 'waterwheel';
          if ((d >= R + 0.5 && d < R + 5) || leg || tooth) along == 0 ? m.box(ca + a, y, t, ca + a + q, y + q, t + 4, c) : m.box(t, y, ca + a, t + 4, y + q, ca + a + q, c);
        }
        const s = [ca - 2, cy + round(R) + 1];
        along == 0 ? m.box(s[0], s[1], t - 0, s[0] + 4, s[1] + 6, t + 4, P.trim) : m.box(t, s[1], s[0], t + 4, s[1] + 6, s[0] + 4, P.trim);
      }

      f.apart = true;
      return o.form ?? 'ring';
    },
    // What carries a high road: a frame under the deck each eight tiles or so, down to the ground, braced; never over the deck.
    trestle(k, m, f, P, o) {
      const S = f.path,
        { r } = f,
        // (Tall frames of posts look like scaffolding: wood only where people live, and low.)
        wood = (P.name == 'timber' || P.name == 'alpine') && f.h <= 22,
        every = wood ? 11 : P.wild ? 24 : 18,
        c = wood ? P.wood : P.wild ? P.rock : P.stone,
        list = [];
      m.floor = f.o.ground ? -o.y : 0;
      let last = -99,
        n = 0;
      for (let i = 2; i < S.length - 2; i++) {
        const p = S[i];
        if (p.s - last < every) continue;
        const along = abs(p.hx) > abs(p.hz) ? 0 : 2,
          w = 2 * round(clamp((p.l + p.r) * 0.7, 6, 20) / 2),
          x = round(p.x),
          z = round(p.z),
          under = (y) => (along == 0 ? f.free(x - 3, y, z - w / 2 - 1, x + 3, y + 1, z + w / 2 + 1) : f.free(x - w / 2 - 1, y, z - 3, x + w / 2 + 1, y + 1, z + 3)),
          g = f.ground(x - 3, z - 3, x + 3, z + 3);
        // Right up to the underside of the road.
        let top = floor(p.y) - 2;
        while (o.blocked && top < floor(p.y) && under(top)) top++;
        // No road over it (a jump): nothing to carry.
        if (top - g < 6 || (o.blocked && under(top))) continue;
        // Legs that would stand in a lower road: none here, the next place is tried.
        if (!(along == 0 ? f.free(x - 3, g, z - w / 2 - 1, x + 3, top, z + w / 2 + 1) : f.free(x - w / 2 - 1, g, z - 3, x + w / 2 + 1, top, z + 3))) continue;
        last = p.s;
        const box = (a, b, y, e, d, h) => (along == 0 ? m.box(x + a, y, z + b, x + e, h, z + d, c) : m.box(x + b, y, z + a, x + d, h, z + e, c)); // a..e along the road, b..d across
        if (wood) {
          // Round posts, tied across at uneven heights, the outer ones joined to the next frame.
          // (the main game has no long rod in the colour of wood: planks there)
          const rod = (a, b, y, l, len) => (P.stock ? (along == 0 ? k.beam(l == 'y' ? 1 : l == 'a' ? 0 : 2, l == 'y' ? 2 : 1, x + a, y, z + b, max(4, len), c) : k.beam(l == 'y' ? 1 : l == 'a' ? 2 : 0, l == 'y' ? 0 : 1, x + b, y, z + a, max(4, len), c)) : along == 0 ? k.rod(l == 'y' ? 1 : l == 'a' ? 0 : 2, x + a, y, z + b, len, c) : k.rod(l == 'y' ? 1 : l == 'a' ? 2 : 0, x + b, y, z + a, len, c)),
            legs = w >= 14 ? [-w / 2, -w / 6, w / 6 - 1, w / 2 - 1].map(round) : [-w / 2, -1, w / 2 - 1].map(round);
          for (const b of legs) rod(0, b, g, 'y', top - 1 - g);
          rod(0, -w / 2, top - 1, 'b', w);
          for (let y = top - 6, t = 0; y > g + 2; y -= 5, t++) rod(t % 2 ? -1 : 1, -w / 2 - 1, y, 'b', w + 2);
          const far = S.find((q) => q.s >= p.s + every);
          if (far && max(abs(p.hx), abs(p.hz)) > 0.99 && max(abs(far.hx), abs(far.hz)) > 0.99 && top - g > 8 && abs(far.y - p.y) < 1) {
            const e = sign(along ? p.hz : p.hx), y = top - 9;
            for (const b of [legs[0] - 1, legs.at(-1) + 1]) rod(e > 0 ? 0 : -every, b, y, 'a', every);
          }
        } else {
          box(-2, -w / 2, top - 4, 2, w / 2, top), box(-2, -w / 2 + 2, g, 2, w / 2 - 2, top - 4), box(-3, -w / 2 + 1, g, 3, w / 2 - 1, g + 4);
          for (const t of [-1, 1]) for (const u of [0, 1]) {
            // The head spreads in slants.
            const b = u ? w / 2 - 2 : -w / 2;
            t > 0 && top - 8 > g + 4 && (along == 0 ? m.wedge(0, x - 2, x + 2, top - 8, z + b, 4, 2, 1, u ? 0 : 1, c) : m.wedge(2, z - 2, z + 2, x + b, top - 8, 2, 4, u ? 0 : 1, 1, c));
          }
          for (let y = g + 12; y < top - 8; y += 12) box(-3, -w / 2 + 1, y, 3, w / 2 - 1, y + 1);
        }
        list.push([x, z, n++]);
      }
      if (!list.length) return false;

      f.bayOf = (p) => list.reduce((b, q) => (hypot(q[0] - p.x, q[1] - p.z) < hypot(b[0] - p.x, b[1] - p.z) ? q : b))[2];
      f.apart = true;
      return wood ? 'wood' : 'stone';
    },
  };
  function nearBay(by, p) {
    for (let d = 0; d < 6; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
      const v = by.get(floor(p.x / 2) + a + ',' + (floor(p.z / 2) + b));
      if (v != null) return v;
    }
    return 0;
  }

  // ==== high roads and the sky =======================================================================================
  const HIGH = {
    // Rock from the ground up to the deck and over it, with ledges, trees and by the dice a small thing on its head.
    stack(k, m, f, P, o) {
      const { r } = f,
        W = floor(f.w / 2),
        D = floor(f.d / 2),
        H = f.h,
        N = noise(r),
        low = f.ground(-D, -W, D, W),
        lean = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
      if (W < 4 || D < 4 || H < 6) return false;
      const q = crag(m, r, -D, -W, D, W, low, (x, z) => {
        // A slim head, shoulders under it, and lower pieces that lean on them.
        const e = hypot((x - lean[0] * D) / D, (z - lean[1] * W) / W),
          part = e < 0.5 ? 1 : e < 0.85 ? 0.8 : e < 1.15 ? 0.55 : 0.3;
        return H * clamp(part + (e < 0.5 ? 0.04 : 0.2) * N(x, z, 6), 0.12, 1);
      }, P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, cut: 0.75, size: 6 });
      const c = [...q.cells].sort((s, t) => t.h - s.h);
      for (const e of c.slice(0, 5)) if (r() < 0.6 && e.h > H * 0.3) plant(k, P, r, treeOf(P, r), (e.a + e.b) >> 1, m.has((e.a + e.b) >> 1, e.h - 1, (e.d + e.e) >> 1) ? e.h : e.h - 2, (e.d + e.e) >> 1);
      return true;
    },
    // A bridge tower astride the road: two legs from the ground, tied over the road and under the deck, its heads high above.
    pylon(k, m, f, P, o) {
      const { z0, z1, D, clear, r } = f,
        H = max(D + clear + 8, min(f.h, D + 20)),
        s = 4,
        c = P.name == 'east' ? P.post : P.wild && !P.sand ? P.wood : P.stone,
        kind = P.name == 'east' || P.wild ? 'flat' : roundOf(P, r, f.W);
      for (const [z, e] of [[z0 - s, -1], [z1, 1]]) {
        const g = f.ground(-3, z, 3, z + s);
        m.box(-3, g, z, 3, H, z + s, c);
        // The feet are wider, in steps of the height.
        for (const [part, w] of [[0.35, 1], [0.12, 2]]) if (D > 10) m.box(-3 - w, g, min(z, z + e * w), 3 + w, round(g + (D - g) * part), max(z + s, z + s + e * w), c);
        m.box(-4, H - 1, z - 1, 4, H, z + s + 1, P.trim);
        kind == 'flat' ? k.hip(-5, z - 2, 5, z + s + 2, H, P.roof) : spire(k, 0, z + s / 2, H, 7, 8, P.roof, 4);
      }
      // Over the road an arch, a second tie near the top; under it crosses each ten tiles.
      const up = rise(kind, f.W),
        y = D + clear;
      m.box(-2, y, z0, 2, y + up + 3, z1, c), arch(m, 0, -2, 2, z0, z1, y, y, kind, c);
      if (H - y - up > 9) m.box(-2, H - 4, z0, 2, H - 1, z1, c);
      for (let v = D - 5; v > f.low + 4; v -= 11) m.box(-2, v, z0, 2, v + 3, z1, c);
      return true;
    },
    // An island in the air: flat green top, a ragged underside that runs to a point, one thing on it.
    island(k, m, f, P, o) {
      const { r } = f,
        W = floor(f.w / 2),
        D = floor(f.d / 2),
        up = floor(f.h),
        N = noise(r);
      if (W < 4 || D < 4) return false;
      (f.afloat = true), (m.floor = -999);
      const xs = cuts(r, -D, D, 4, 7),
        cells = [];
      for (let i = 0; i + 1 < xs.length; i++) {
        const zs = cuts(r, -W, W, 4, 7);
        for (let j = 0; j + 1 < zs.length; j++) {
          const x = (xs[i] + xs[i + 1]) / 2,
            z = (zs[j] + zs[j + 1]) / 2,
            e = hypot(x / D, z / W);
          if (e > 0.98 && !(e < 1.1 && N(x, z, 5) > 0.2)) continue;
          const h = max(4, round((1.08 - e) * up * 1.05 * (1 + 0.35 * N(x, z, 6))));
          cells.push({ a: xs[i], b: xs[i + 1], d: zs[j], e: zs[j + 1], f: -h, h: 0, down: true });
        }
      }
      if (!cells.length) return false;
      heap(m, r, cells, -up, P.rock, { cap: P.ground, cut: 0.85 });
      // (y 0 is the top: the order's y is where one stands.)
      const form = o.form ?? r.pick(['tree', 'house', 'shrine', 'ruin']),
        room = 2 * min(W, D) - 3;
      if (form == 'house') {
        cottage(k, m, { ...f, w: room, d: room, h: 16, ground: () => 0 }, P) || SIDES.shrine(k, m, { ...f, w: room, d: room }, P);
      } else if (form == 'shrine') SIDES.shrine(k, m, { ...f, w: min(room, 10), d: min(room, 10) }, P);
      else if (form == 'ruin') {
        for (const s of [-1, 1]) m.box(-2, 0, s * 5 - 2, 2, 8, s * 5 + 2, P.stone);
        m.box(-2, 6, -7, 2, 10, 7, P.stone), arch(m, 0, -2, 2, -3, 3, 0, 5, 'round', P.stone), m.box(-6, 0, 3, -2, r.int(3, 5), 7, P.stone);
      } else if (form == 'fall') {
        // Water that runs over the edge and down.
        m.box(-2, -1, -2, D, 0, 2, 38), m.box(D - 1, -up, -2, D + 1, 0, 2, 38);
      } else if (form != 'bare') SIDES.clump(k, m, { ...f, w: room, d: room, land: () => 0 }, P);
      if (form != 'bare') for (let i = 0; i < 3; i++) {
        const t = r() * 6.28,
          x = round(cos(t) * (D - 3)),
          z = round(sin(t) * (W - 3));
        if (m.has(x, -1, z) && !m.has(x, 0, z) && form != 'tree') plant(k, P, r, r.pick(['Bush', 'Rock', treeOf(P, r)]), x, 0, z);
      }
      return form;
    },
    // A bridge in the air, level, d long along the front's direction: a deck on low arches with a rail; its ends rest on islands.
    skybridge(k, m, f, P) {
      const { r } = f,
        L = floor(max(f.d, f.w)),
        a = -floor(L / 2),
        y = f.o.clear != null && f.o.deck != null && f.D < f.clear ? f.D + f.clear + 3 : 0,
        wood = P.name == 'timber' || P.name == 'alpine' || P.wild;
      if (L < 12) return false;
      (f.afloat = true), (m.floor = -999);
      m.box(-3, y - 1, a, 3, y, a + L, wood ? P.wood : P.trim);
      const n = max(1, round(L / 12));
      for (let i = 0; i < n; i++) {
        const p = round(a + (L * i) / n),
          q = round(a + (L * (i + 1)) / n);
        if (!wood && q - p >= 10) m.box(-2, y - 5, p, 2, y - 1, q, P.stone), arch(m, 0, -2, 2, p + 1 + ((q - p) % 2), q - 1, y - 5, y - 5, 'round', P.stone), m.box(-2, y - 2, p, 2, y - 1, q, P.stone);
        else m.box(-3, y - 3, p, 3, y - 1, p + 4, P.wood);
      }
      for (const x of [-3, 3]) for (let z = a; z <= a + L; z += 4) k.rod(1, x, y, clamp(z, a, a + L), 3, 40);
      for (const x of [-3, 2]) for (const z of run(a, a + L)) k.beam(2, 0, x, y + 2, z, 4, P.wood);
      return wood ? 'wood' : 'stone';
    },
    // Hangings under a road that crosses over: y is the underside they hang from.
    fringe(k, m, f, P, o) {
      o = { ...o, form: o.form ?? 'vines' };
      const { r } = f,
        W = floor(f.w / 2),
        D = floor(f.d / 2),
        c = o.form == 'icicles' ? 2 : o.form == 'vines' ? 36 : o.form == 'banners' ? P.accent : 40;
      (f.afloat = false), (f.apart = true), (m.floor = -999);
      for (let z = -W; z + 4 <= W; z += 4) for (const x of [-D, D - 1]) {
        if (o.form == 'lanterns') {
          if ((z + W) % 8 == 0) k.rod(1, x, -1, z + 2, 1, 40), k.beam(2, 1, x, -2, z, 4, 35);
        } else for (let i = 0; i < 4; i++) {
          const n = r.int(1, max(1, min(2, f.h)));
          if (r() < 0.75) o.form == 'icicles' || o.form == 'vines' ? k.beam(1, 2, x, -4 + (4 - n - 0) - 0, z + i, 4, c) : null;
        }
        if (o.form == 'banners' && (z + W) % 8 == 0) k.beam(2, 1, x, -1, z, 4, c), k.beam(2, 1, x, -2, z, 4, c);
      }
      return o.form ?? 'vines';
    },
  };

  // ==== skylines =====================================================================================================
  // Seen from far and from the front only: nothing is laid on their backs. w wide, h high, few and large parts.
  const FAR = {
    longwall(k, m, f, P) {
      const { r } = f,
        a = -floor(f.w / 2),
        L = floor(f.w),
        H = clamp(floor(f.h) - 7, 6, 14);
      if (L < 24) return false;
      m.blind = 1;
      const list = [a];
      while (a + L - list.at(-1) > 26) list.push(list.at(-1) + r.int(13, 19));
      list.push(a + L);
      const gate = r.int(1, max(1, list.length - 3));
      for (let i = 0; i + 1 < list.length; i++) {
        const [p, q] = [list[i], list[i + 1]],
          h = H + r.int(-1, 1);
        m.box(-2, f.ground(-2, p, 2, q), p, 2, h, q, P.stone), teeth(m, 2, p, q, 1, h, 2, P.stone), m.box(1, h - 1, p, 2, h, q, P.stone);
        m.box(2, h - 3, p, 3, h - 2, q, P.trim);
        // Roofs of the town behind it.
        if (r() < 0.75 && q - p >= 12) {
          const w = min(12, q - p - 3) & ~3,
            y = h - 1,
            z = round((p + q - w) / 2);
          m.box(-7, y - 3, z, -3, y + 3, z + w, P.wall == P.stone ? P.trim : P.wall), k.slope(-7, z, -3, z + w, y + 3, 0, P.roof), k.slope(-11, z, -7, z + w, y + 3, 1, P.roof), m.box(-11, y - 3, z, -7, y + 3, z + w, P.wall == P.stone ? P.trim : P.wall);
          m.box(-8, f.low, z, -4, y - 3, z + 4, P.stone);
        }
      }
      for (const [i, z] of list.entries()) {
        const w = i == gate || i == gate + 1 ? 8 : 6,
          c = clamp(z, a + w / 2, a + L - w / 2),
          T = H + r.int(3, 6) + (w > 6 ? 3 : 0);
        turret(k, m, P, r, 0, c, w, f.ground(-w / 2, c - w / 2, w / 2, c + w / 2), T, { roof: r() < 0.6 || w > 6, tall: 1.1, slits: false });
      }
      return true;
    },
    rooftops(k, m, f, P) {
      const { r } = f,
        a = -floor(f.w / 2),
        L = floor(f.w),
        N = noise(r);
      if (L < 24) return false;
      m.blind = 1;
      let z = a,
        i = 0,
        spireAt = r.int(1, 3);
      const flat = P.L.roofs == 'flat' || P.sand;
      while (a + L - z >= 6) {
        const w = min(a + L - z, r.pick([6, 8, 8, 10])),
          rise1 = round(3 + 3 * N(z, 0, 34)),
          g = f.ground(-4, z, 4, z + w),
          h = clamp(rise1 + r.int(5, 8), 5, f.h - 4),
          front = r() < 0.5,
          c = i % 3 == 1 ? (P.wall == 2 ? 3 : 2) : P.wall;
        m.box(-3, g, z, 3 - (i % 2), h, z + w, c);
        if (front && !flat) for (const u of w >= 8 ? [2, w - 4] : [w / 2 - 1]) slit(m, 2, z + u, h - 5, -1 - (i % 2), P.L.glass, 4);
        if (flat) crown(m, -3, z, 3 - (i % 2), z + w, h, c, 0);
        else k.slope(-1, z, 3, z + w, h, 0, P.roof), k.slope(-5, z, -1, z + w, h, 1, P.roof);
        if (--spireAt == 0) {
          m.box(-7, g, z, -3, h + 5, z + 4, c), m.box(-8, h + 4, z - 1, -2, h + 5, z + 5, P.trim), flat ? dome(k, -5, z + 2, h + 5, 6, P.accent, 1.1) : spire(k, -5, z + 2, h + 5, 6, 8, P.roof, 4);
          spireAt = 99;
        } else if (!flat && r() < 0.3) m.box(-5, h, z + 1, -1, h + 4, z + 5, P.stone);
        (z += w), i++;
      }
      return true;
    },
    cliffcity(k, m, f, P) {
      const { r } = f,
        W = 4 * floor(f.w / 8),
        D = floor(f.d / 2),
        H = floor(f.h),
        N = noise(r);
      if (W < 16 || H < 12) return false;
      m.blind = 1;
      // The cliff, then the ledges with the houses that are cut out of it and built on to it.
      crag(m, r, -D, -W, 0, W, f.low, (x, z) => H * (0.86 + 0.14 * N(x, z, 18) - 0.3 * (abs(z) / W) ** 4), P.rock, { cap: P.sand ? 0 : P.ground, band: 0, size: 7, cut: 0.4 });
      const zs = cuts(r, -W + 2, W - 2, 6, 9);
      for (let i = 0; i + 1 < zs.length; i++) {
        const [a, b] = [zs[i], zs[i + 1]],
          mid = (a + b) / 2,
          levels = 1 + floor((H * 0.72 * (0.75 + 0.25 * N(mid, 5, 14))) / 7);
        for (let n = 0; n < levels; n++) {
          if (n && r() < 0.18) continue;
          const y = n * 7 + r.int(-1, 1) * (n ? 1 : 0),
            x = max(2, D - n * 2 - r.int(0, 2)),
            c = r() < 0.7 ? P.stone : P.wall;
          m.box(-1, max(f.low, y - 1), a, x, y + 6, b, c), m.box(-1, y + 5, a, x + (r() < 0.4 ? 1 : 0), y + 6, b, n % 2 ? P.trim : c);
          const u = floor(mid) - 1;
          slit(m, 2, u, y + (n ? 1 : 0), x - 4, 32, 4), slit(m, 2, u + 1, y + (n ? 1 : 0), x - 4, 32, 4);
          if (r() < 0.35) beamEnds(k, 2, 1, x, a + 1, b - 1, y + 4, 40, 2);
          if (r() < 0.3) k.side(2, 1, x).boardH(u - 1, y + 5, 4, P.accent);
        }
      }
      return true;
    },
    ridge(k, m, f, P) {
      const { r } = f,
        W = floor(f.w / 2),
        D = floor(f.d / 2),
        N = noise(r),
        peak = (r() - 0.5) * W;
      if (W < 12 || D < 4) return false;
      m.blind = 1;
      const q = crag(m, r, -D, -W, D, W, f.ground(-D, -W, D, W), (x, z) => f.h * (0.62 + 0.3 * N(0, z, 26) + 0.14 * N(x, z, 9) + 0.22 * max(0, 1 - abs(z - peak) / 14)) * (x > D - 6 ? 0.5 + 0.38 * N(x, z, 8) : 1) * clamp((W - abs(z)) / 10 + 0.35), P.rock, { cap: P.sand ? 0 : P.ground, band: P.sand ? 3 : 0, size: 8, cut: 0.5 });
      for (const c of q.cells) if (r() < (P.sand ? 0.05 : 0.45) && k.parts.length < 1e4) {
        const x = (c.a + c.b) >> 1,
          z = (c.d + c.e) >> 1;
        plant(k, P, r, treeOf(P, r, r() < 0.4), x, m.has(x, c.h - 1, z) ? c.h : c.h - 2, z);
      }
      return true;
    },
    icewall(k, m, f, P) {
      const W = floor(f.w / 2),
        D = floor(f.d / 2),
        { r } = f,
        N = noise(r);
      if (W < 12 || D < 4) return false;
      m.blind = 1;
      crag(m, r, -D, -W, D, W, f.ground(-D, -W, D, W), (x, z) => f.h * (0.8 + 0.2 * N(0, z, 20)) * (x > D - 5 ? 0.55 + 0.4 * N(x, z, 6) : 1) * clamp((W - abs(z)) / 8 + 0.4), 2, { size: 6, cut: 0.6 });
      return true;
    },
  };
  // ==== making one ===================================================================================================
  // Forms of a kind: the one asked for if it can stand there, else those left in an order of the dice.
  const forms = (all) => (k, m, f, P, o) => {
    const names = Object.keys(all),
      from = f.r.int(0, names.length - 1),
      want = o.form == 'ice' ? 'rock' : o.form,
      list = all[want] ? [want] : [];
    for (let i = 0; i < names.length; i++) if (names[(from + i) % names.length] != want) list.push(names[(from + i) % names.length]);
    for (const n of list) if (all[n](k, m, f, P, o)) return n;
    return null;
  };
  // A build of the other files as the main thing.
  const built = (kind, names) => (k, m, f, P, o) => {
    const b = fit(P, f.r, kind, f.w, f.d, f.h, o.parts ?? 3000, typeof names == 'function' ? names(P) : names);
    if (!b) return null;
    graft(k, b, 0, 0, 0);
    return b.form ?? kind;
  };
  // The other files' build where there is room for it, else one of this file's own smaller ones.
  const either = (kind, own, names) => (k, m, f, P, o) => built(kind, names)(k, m, f, P, o) ?? forms(own)(k, m, f, P, o);
  const KINDS = {
    gate: (k, m, f, P, o) => (P.wild ? aloft(PASS.arch) : aloft(GATES[P.name] ?? GATES.castle))(k, m, f, P, o),
    ...Object.fromEntries(Object.keys(PASS).map((n) => [n, aloft(PASS[n])])),
    ...SIDES,
    ...SHAPES,
    ...HIGH,
    ...FAR,
    house: SIDES.annex, barn: either('barn', SMALL.barn), mill: either('windmill', MARKS.windmill), chapel: either('church', MARKS.church, ['k3', 'k1']), well: either('well', SMALL.well), camp: either('camp', SMALL.camp), boat: either('boat', SMALL.boat), market: built('market'), obelisk: built('obelisk'),
    keep: forms(MARKS.keep), citadel: forms(MARKS.citadel), minaret: forms(MARKS.minaret), ruin: forms(MARKS.ruin), rock: forms(MARKS.rock), skull: forms(MARKS.rock), tree: forms(MARKS.tree), glacier: forms(MARKS.glacier),
    temple: (k, m, f, P, o) => (P.sand ? forms(MARKS.temple)(k, m, f, P, o) : either('temple', MARKS.fane)(k, m, f, P, o)),
    tower: built('tower', (P) => (['castle', 'sandstone', 'adobe', 'marble'].includes(P.name) ? ['l1', 'l2'] : undefined)),
    church: either('church', MARKS.church), pagoda: either('pagoda', MARKS.pagoda, ['g1', 'g2', 'g4']), lighthouse: either('lighthouse', MARKS.lighthouse), windmill: either('windmill', MARKS.windmill), pyramid: either('pyramid', MARKS.pyramid),
  };
  // An order in tiles of the map: { parts, box, form, bays, loose } or null.
  // If a piece needs more parts than the order allows, or stands in the way of another road, it is designed again for less room, twice.
  // A gate that still cannot stand there becomes a plain arch of the same style; what else cannot is given up.
  let why = '';
  function make(o0) {
    why = '';
    let slim = false,
      first = null;
    for (const part of [1, 0.8, 0.62]) {
      let got = once(o0, part, slim);
      // (Finer or coarser stones must not decide whether a thing stands: then the middling ones do.)
      if (!got && o0.fine && why != 'taken') got = once({ ...o0, fine: undefined }, part, slim);
      if (got) return got;
      first ??= why;
      if (why != 'parts' && why != 'taken') break;
      slim ||= why == 'taken';
    }

    if (['gate', 'canopy', 'arch', 'ribs', 'gallery', 'tunnel'].includes(o0.what) && o0.deck != null && !o0.path) for (const d of [6, 4]) {
      const got = once({ ...o0, what: 'arch', form: ['float', 'bracket'].includes(o0.form) ? o0.form : null, d: min(d, o0.d ?? 10) }, 0.62, true);
      if (got) return got;
    }
    why = first;
    return null;
  }
  function once(o0, part, slim) {
    const o = { ...o0, x: round(o0.x), z: round(o0.z), y: floor(o0.y ?? 0), k: o0.path ? 0 : o0.k ?? 0 },
      build = KINDS[o.what];
    if (!build || o.diag) return (why = 'unknown'), null;
    if (o0.clear != null && o0.clear < 6 && o.what != 'fringe') o.clear = 6;
    const P = style(o),
      r = E().rng(o.seed || 1),
      k = F.kit(P.L),
      m = Object.assign(mass(k), { fine: o.fine }), // (fine: the least a stone of a rock face must add, see sculpt)
      at = [(u, v) => [u, v], (u, v) => [v, -u], (u, v) => [-u, -v], (u, v) => [-v, u]][o.k],
      over = o.deck != null && o.left != null ? road(o, (o0.x - o.x) * at(0, 1)[0] + (o0.z - o.z) * at(0, 1)[1]) : { z0: -4, z1: 4, W: 8, D: 0, clear: 6 },
      free = o.deck != null && o.left != null && !['main', 'lesser', 'skyline', 'island'].includes(o.role),
      w = floor(free ? over.W + max(8, ((o.w ?? 60) - over.W) * (part < 1 ? part * part : 1)) : (o.w ?? 60) * part),
      side = max(4, (w - over.W) / 2);
    // How high the ground is at a local tile, and how low under a rectangle of them: the feet of a piece go down to that.
    const land = (x, z) => {
        if (!o.ground) return 0;
        const [a, b] = at(x + 0.5, z + 0.5);
        return max(-o.y, (o.ground(floor(o.x + a), floor(o.z + b)) ?? o.y) - o.y);
      },
      ground = (x0, z0, x1, z1) => {
        let g = 0;
        if (o.ground) for (let x = floor(x0); x < x1; x += 2) for (let z = floor(z0); z < z1; z += 2) g = min(g, land(x, z));
        return g;
      };
    const f = { ...over, d: floor((o.d ?? 10) * (free && !slim ? 1 : part)), w, h: free ? floor(o.h ?? 60) : max(floor((o.h ?? 60) * part), min(o.minH ?? 0, o.h ?? 60)), part, pw: floor(min(side, 14)), wing: floor(max(0, min(side - min(side, 12), 30))), r, dice: [r(), r(), r(), r()], ground, land, o, stock: !!o.stock, most: o.parts ?? 3000 };
    // Whether nothing of the road or the room a car needs lies in a box of local tiles (o.blocked tells, when it is given).
    f.free = (x0, y0, z0, x1, y1, z1) => {
      if (o.blocked) for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) {
        const [a, b] = at(x + 0.5, z + 0.5);
        for (let y = y0; y < y1; y++) if (o.blocked(floor(o.x + a), o.y + y, floor(o.z + b))) return false;
      }
      return true;
    };
    m.free = o.blocked ? f.free : null;
    m.wary = slim;
    // The order's road can be a little narrower than what is really taken there: the piers move out until they are clear of it.
    if (o.blocked && o.deck != null && o.left != null && !o.path) {
      const u = ceil(min(f.d, 40) / 2) + 2,
        far = [8, 8],
        was = [f.z0, f.z1];
      while (far[0]-- && !f.free(-u, f.D, f.z0 - 4, u, f.D + f.clear + 4, f.z0)) f.z0--;
      while (far[1]-- && !f.free(-u, f.D, f.z1, u, f.D + f.clear + 4, f.z1 + 4)) f.z1++;
      // (No room further out: back to where the order has them, for a slim pier.)
      if (far[0] < 0) f.z0 = was[0];
      if (far[1] < 0) f.z1 = was[1];
      if ((f.z1 - f.z0) % 2) f.z1++;
      f.W = f.z1 - f.z0;
    }
    f.low = over.D ? ground(-4, f.z0 - 4, 4, f.z1 + 4) : 0;
    f.path = track(o, f);
    m.floor = o.ground ? -o.y : 0;
    let form = null;
    try {
      form = build(k, m, f, P, o);
    } catch (e) {
      console.warn('Auto deco: a ' + o.what + ' (' + o.form + ') was left out:', e); // one bad piece must not cost the whole map
    }
    if (!form) return (why = 'room'), null;
    m.close();
    const got = finish(k.parts, f.afloat, f.apart, land, m.solid),
      green = rooted(k.plants ?? [], got.parts, land).map((g, i) => g.map((p) => ({ ...p, plant: i + 1 }))),
      parts = [...got.parts, ...green.flat()];
    // (What was cut down to a few stones by its surroundings is not worth standing there.)
    if (!parts.length || (PASS[o.what] && o.what != 'avenue' && parts.length < 30) || (o.what == 'mouth' && parts.length < 30)) return (why = 'room'), null;
    if (o.parts && parts.length > o.parts * 1.05) return (why = 'parts'), null;
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    let out = parts.map((p) => {
        const q = E().turnPart(p, o.k),
          bay = f.bayOf ? f.bayOf(p) : p.bay;
        return { id: q.id, x: q.x + o.x, y: q.y + o.y, z: q.z + o.z, rot: q.rot, axis: q.axis, color: q.color, ...(p.plant ? { plant: p.plant } : {}), ...(bay == null ? {} : { bay }) };
      });
    if (o.blocked) {
      // Nothing stands where the road or a car is: single bays go, a piece without bays is tried again for less room.
      // (A tree in the way is just left out.)
      const hits = (p) => E().worldTiles(p).some((t) => o.blocked(...t));
      const cut = new Set(out.filter((p) => p.plant && hits(p)).map((p) => p.plant));
      out = out.filter((p) => !cut.has(p.plant));
      const bad = out.filter(hits);
      if (bad.length) {
        const bays = new Set(bad.map((p) => p.bay));
        if (bays.has(undefined)) return (why = 'taken'), null;
        out = out.filter((p) => !bays.has(p.bay));
        if (!out.length) return (why = 'taken'), null;
      }
    }
    out = mended(out);
    if (!out.length) return (why = 'taken'), null;
    for (const p of out) delete p.plant;
    for (const p of out) for (const t of E().worldTiles(p)) for (let i = 0; i < 3; i++) (box[i] = min(box[i], t[i])), (box[i + 3] = max(box[i + 3], t[i] + 1));
    return { parts: out, box, form: form === true ? null : form, bays: f.bayOf ? new Set(out.map((p) => p.bay)).size : 0, loose: got.loose, missed: m.missed };
  }
  // The road as the order gives it, in the piece's own tiles: a list of { x, y, z, hx, hz, l, r, out, lip, s } a tile apart or so. Without a
  // path it runs straight through the middle.
  function track(o, f) {
    let list = o.path;
    if (!list) {
      const n = max(2, f.d);
      return Array.from({ length: n + 1 }, (_, i) => ({ x: i - n / 2, y: (o.deck ?? o.y) - o.y, z: 0, hx: 1, hz: 0, l: o.left ?? 4, r: o.right ?? 4, out: [(o.left ?? 4) + 0.5, (o.right ?? 4) + 0.5], lip: o.lip ?? [0, 0], s: i }));
    }
    let s = 0;
    return list.map((p, i) => ((s += i ? hypot(p.x - list[i - 1].x, p.z - list[i - 1].z) : 0), { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z, hx: p.hx, hz: p.hz, l: p.left, r: p.right, out: p.out ?? [p.left + 0.5, p.right + 0.5], lip: p.lip ?? o.lip ?? [0, 0], s }));
  }
  // How big the main things really are [across, deep, high, parts]: orders for less room than the smaller size get another form or null.
  const SIZES = {
    keep: [[16, 16, 28, 700], [26, 26, 44, 1400]], citadel: [[24, 18, 24, 350], [34, 26, 34, 600]], minaret: [[14, 12, 24, 220], [18, 14, 36, 320]], temple: [[18, 16, 16, 280], [38, 54, 34, 1200]],
    ruin: [[14, 16, 16, 160], [22, 26, 26, 300]], rock: [[16, 14, 20, 120], [34, 20, 44, 400]], tree: [[14, 14, 18, 200], [22, 22, 32, 450]], glacier: [[16, 8, 14, 80], [34, 16, 36, 300]],
    tower: [[16, 16, 26, 330], [16, 16, 48, 520]], church: [[16, 22, 28, 440], [32, 40, 52, 1200]], pagoda: [[23, 25, 40, 1030], [25, 27, 43, 1400]], lighthouse: [[20, 22, 42, 580], [40, 32, 54, 900]], windmill: [[28, 22, 32, 420], [28, 30, 50, 730]], pyramid: [[40, 46, 20, 460], [42, 50, 40, 850]],
  };
  // Everything round a main thing: the hill it stands on, the way to its door, walls to both sides of the way, smaller houses along it.
  // Plain orders for make(), in the order of their worth.
  function group(o) {
    const F0 = [[1, 0], [0, -1], [-1, 0], [0, 1]][o.k ?? 0],
      A0 = [-F0[1], F0[0]],
      r = E().rng((o.seed || 1) + 977),
      land = (x, z) => o.ground?.(floor(x), floor(z)) ?? 0,
      at = (u, v) => ({ x: round(o.x + F0[0] * u + A0[0] * v), z: round(o.z + F0[1] * u + A0[1] * v) }),
      base = { ...o, role: 'lesser', form: null, deck: null, left: null, path: null },
      low = o.ground ? land(o.x, o.z) : max(0, o.y - 4),
      rise = max(0, o.y - low),
      list = [],
      half = (rise > 1 ? 4 : 0) + o.d / 2;
    if (rise >= 2) list.push({ ...base, what: 'foot', y: low, w: o.w + 8, d: o.d + 8, h: rise, parts: round((o.w + o.d + 16) * max(3, rise) * 0.5) + 90, seed: r.int(1, 1e9) });
    const w = at(half + 1, 0);
    list.push({ ...base, what: 'way', ...w, y: land(w.x, w.z), w: 4, d: 16, h: 4, parts: 60, seed: r.int(1, 1e9) });
    const s = r() < 0.5 ? 1 : -1,
      wild = o.look == 'wild' || o.look == 'wildSand';
    if (!wild) {
      for (const [e, u, v] of [[s, half + 9, 12], [-s, half + 16, 13]]) {
        const p = at(u, e * v);
        // Its front looks to the way.
        list.push({ ...base, what: 'annex', ...p, y: land(p.x, p.z), k: [0, 1, 2, 3].find((i) => { const f = [[1, 0], [0, -1], [-1, 0], [0, 1]][i]; return f[0] == -e * A0[0] && f[1] == -e * A0[1]; }) ?? 0, w: 13, d: 12, h: min(16, o.h * 0.5), parts: 300, seed: r.int(1, 1e9) });
      }
      const len = max(12, round(o.w * 0.6));
      for (const e of [1, -1]) {
        const p = at(half + 1, e * (o.w / 2 + 5 + len / 2));
        list.push({ ...base, what: 'wall', ...p, y: land(p.x, p.z), w: len, d: 8, h: o.look == 'castle' || o.what == 'keep' ? 11 : 7, parts: 260, seed: r.int(1, 1e9) });
      }
    } else for (const e of [1, -1]) {
      const p = at(half + 4, e * (o.w / 2 + 3));
      list.push({ ...base, what: 'outcrop', ...p, y: land(p.x, p.z), w: 12, d: 12, h: r.int(6, 11), parts: 140, seed: r.int(1, 1e9) });
    }
    return list;
  }
  root.TM.autodecoStage = { make, group, KINDS, SIZES, style, why: () => why };
  root.TM.autodecoSets = root.TM.autodecoStage; // the name the director's list of orders uses
})();
