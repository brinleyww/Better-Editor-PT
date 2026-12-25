// Auto deco's old and far-off builds: temples, pagodas, torii, aqueducts, obelisks, pyramids, ships and boats, and the
// houses of the desert, the east and the marble towns. On the kit of tm_autodeco_facade.js; loaded after
// tm_autodeco_houses.js. Every kind has forms (F.FORMS) that differ in shape, not only in size and colour.
//
// Everything is in tiles, y up, and looks along +x.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    { BUILDINGS, solid, C } = B,
    F = root.TM.autodecoFacade,
    { run } = F,
    { abs, min, max, floor, round } = Math;

  // ==== shared =======================================================================================================
  // A kind made of forms: the one asked for, or one drawn from r. Those in likely(L) come first in the draw.
  const kind = (name, FORMS, dress, more = {}) => {
    F.FORMS[name] = Object.keys(FORMS);
    BUILDINGS[name] = (r, look, form) => {
      const L = dress(look, r),
        k = F.kit(L);
      FORMS[FORMS[form] ? form : r.pick(more.likely?.(L) ?? F.FORMS[name])](k, L, r);
      return { k, ...more.gives };
    };
  };
  // The colour the player asked for in words for a role (one none of the look's own have), else c.
  const asked = (look, role, c) => (look[role] && !(root.TM.autodecoLand?.LOOKS[F.lookName(look)] ?? []).some((o) => o[role] == look[role]) ? look[role] : c);
  // The look for a build of stone: castle, marble and sandstone have their own schemes, the others borrow one. What the
  // player asked for is kept.
  const stony = (look, r) => {
    const name = F.lookName(look);
    if (look.dressed || ['castle', 'marble', 'sandstone'].includes(name)) return F.style(look, r, 'temple');
    const style = name == 'adobe' ? 'sandstone' : 'marble',
      base = F.SCHEMES[style][0];
    return F.style({ ...look, style, wall: asked(look, 'wall', base[0]), roof: asked(look, 'roof', base[3]) }, r, 'temple');
  };
  // A frame w wide and a tile high round (x0, z0)..(x1, z1): for steps and beams whose middle nobody sees.
  const ring = (k, x0, z0, x1, z1, y, c, w = 4) => {
    if (x1 - x0 < 2 * w + 4 || z1 - z0 < 2 * w + 4) return k.box(x0, y, z0, x1, y + 1, z1, c);
    for (const z of [z0, z1 - w]) k.box(x0, y, z, x1, y + 1, z + w, c);
    for (const x of [x0, x1 - w]) k.box(x, y, z0 + w, x + w, y + 1, z1 - w, c);
  };
  // n steps all round a floor at n, each out tiles wide.
  const steps = (k, x0, z0, x1, z1, n, c, out = 1, y = 0) => {
    for (let i = 0; i < n; i++) {
      const o = (n - 1 - i) * out;
      i < n - 1 ? ring(k, x0 - o, z0 - o, x1 + o, z1 + o, y + i, c) : k.box(x0, y + i, z0, x1, y + i + 1, z1, c);
    }
  };
  // A column 4 wide with its low corner at (x, z): four plates crossed, which looks fluted. h with foot and head; t: how
  // much of it still stands (6 or more).
  const column = (k, x, z, y, h, c, { trim = c, t = h } = {}) => {
    const top = t < h ? y + t : y + h - 1;
    k.box(x, y, z, x + 4, y + 1, z + 4, trim);
    for (const i of [1, 2]) k.box(x + i, y + 1, z, x + i + 1, top, z + 4, c), k.box(x, y + 1, z + i, x + 4, top, z + i + 1, c);
    if (t >= h) k.box(x, top, z, x + 4, top + 1, z + 4, trim);
  };
  // A slender one round the tile (x, z), of four boards: 1.4 wide.
  const post = (k, x, z, y, h, c) => {
    for (const i of [0, 1]) k.beam(1, 2, x + i, y, z, h, c), k.beam(1, 0, x, y, z + i, h, c);
  };
  // A dome w wide (8 or 12) round (x, z), from y: quarter discs standing side by side in both directions, each pair a little
  // lower than the one before it, so it is round from every side. It reaches a tile under y, into the course it stands on
  // (as wide as itself or more). Gives its top.
  const dome = (k, x, z, w, y, c) => {
    const R = w / 2,
      m = R - 4; // half of the flat part in the middle
    for (const l of [0, 2]) for (let d = 0; d < R - 1; d++) for (const face of [d + 1, -d]) {
      const s = k.side(l, 1, (l == 2 ? x : z) + face, (l == 2 ? z : x) - R, y),
        v = d - m < 2 ? 0 : -1;
      s.arc(0, v, c, 1, 0), s.arc(w - 4, v, c, 0, 0);
    }
    if (!m) return y + 4;
    k.box(x - m, y, z - m, x + m, y + 4, z + m, c), k.hip(x - 4, z - 4, x + 4, z + 4, y + 3, c);
    return y + 5;
  };
  // A wedge on a side at u, v: 4 wide, 4 high, from 2 out at its foot to nothing.
  const buttress = (k, s, u, v, c) => k.put(solid('BlockSlopedUp', s.l == 2 ? [2, 4, 4] : [4, 4, 2], ramp(s, 1), ramp(s, 0)), ...s.at(s.back(2, 2), v, u), c);
  // The corners of a triangle that falls away from a side: full, or the one it lacks.
  const ramp = (s, full) => {
    const q = (a, b) => (s.l == 2 ? [s.out > 0 ? a : 1 - a, b, 0] : [0, b, s.out > 0 ? a : 1 - a]);
    return full ? [q(0, 0), q(1, 0), q(0, 1)] : [q(1, 1)];
  };
  // A piece of a fallen column on the ground, len long along l.
  const drum = (k, l, x, z, len, c, y = 0) => {
    const box = (a, b, d, e) => (l == 0 ? k.box(x, y + a, z + d, x + len, y + b, z + e, c) : k.box(x + d, y + a, z, x + e, y + b, z + len, c));
    for (const i of [1, 2]) box(i, i + 1, 0, 4), box(0, 4, i, i + 1);
  };
  // A low roof, two up over four, its ridge along l (0 x, 2 z), over a..b across it (a multiple of 4) and p..q along it,
  // from its foot at y. Each end in ends is a pediment: the triangle stands a tile in front of a raised edge. The other one
  // runs into a wall, or with shut ends in the open.
  const lowRoof = (k, [p, q], [a, b], y, L, { l = 0, ends = [0, 1], gable = L.gable, mark = null, roof = true, shut = false } = {}) => {
    const half = (b - a) / 2,
      slope = (x0, x1, u, h, low, c) => (l == 0 ? k.slope(x0, u, x1, u + 4, h, low ? 3 : 2, c) : k.slope(u, x0, u + 4, x1, h, low ? 1 : 0, c)),
      box = (x0, x1, h, u0, u1, c) => (l == 0 ? k.box(x0, h, u0, x1, h + 1, u1, c) : k.box(u0, h, x0, u1, h + 1, x1, c)),
      // Boards lying along the ridge, from u to u + 1.
      board = (x0, x1, h, u, c) => (l == 0 ? k.beam(0, 2, x0, h, u, x1 - x0, c) : k.beam(2, 0, u, h, x0, x1 - x0, c)),
      row = (x0, x1, up, c, step = 4) => {
        for (const i of step == 4 ? run(0, half) : Array.from({ length: half / 2 - 1 }, (_, j) => 2 * j)) slope(x0, x1, a + i, y + up + i / 2, true, c), slope(x0, x1, b - i - 4, y + up + i / 2, false, c);
      };
    for (const e of ends) {
      const front = e ? q - 4 : p,
        edge = e ? q - 5 : p + 1;
      row(front, front + 4, 0, gable);
      for (let v = 0; v < half / 2 - 2; v++) {
        const u = a + 4 * floor(v / 2) + 4;
        if (b + a - 2 * u >= 4) box(front, front + 4, y + v, u, b + a - u, gable);
      }
      // The edge lies a tile over the triangle: wedges half a length apart, so that nothing gapes under them.
      row(edge, edge + 4, 1, L.verge, 2);
      for (const u of [a, b - 4]) box(edge, edge + 4, y, u, u + 4, L.verge);
      if (mark) {
        // A shield in the middle of it, and one more on the top.
        const s = k.side(2 - l, e ? 1 : -1, e ? q : p, 0, y),
          m = (a + b) / 2 - 2;
        if (half >= 12) s.tip(m, 2, mark, 1), s.tip(m, 0, mark, 1, true);
        s.tip(m, half / 2 + 1, mark, -1), s.tip(m, half / 2 + 1, mark, -2);
      }
    }
    if (!roof) return;
    const from = ends.includes(0) ? p + 5 : p,
      to = ends.includes(1) ? q - 5 : q,
      // The boards run on into the raised edge, or deeper into the wall the roof ends at.
      b0 = from - (from != p ? 1 : shut ? -1 : 2),
      b1 = to + (to != q ? 1 : shut ? -1 : 2);
    row(from, to, 0, L.roof);
    // Seen from its open end the roof is solid.
    if (shut) for (const x of [ends.includes(0) ? null : p, ends.includes(1) ? null : q - 4]) if (x != null) for (let v = 0; v < half / 2; v++) {
      const u = a + 4 * floor(v / 2) + 4;
      if (b + a - 2 * u >= 4) box(x, x + 4, y + v, u, b + a - u, L.roof);
    }
    if (!shut) for (let i = 4; i < half; i += 4) for (const u of [a + i, b - i - 1]) board(b0, b1, y + i / 2, u, L.course);
    for (const u of [-1, 0]) board(b0, b1, y + half / 2, (a + b) / 2 + u, L.ridge);
  };

  // ==== temples ======================================================================================================
  // What colours the stone, its trim and the painted triangles have.
  const paint = (L) => ({ base: L.wall, trim: F.far(L.stone2, L.wall) > 8 ? L.stone2 : F.far(L.wall, 2) > 8 ? 2 : 1, gable: L.ruin ? L.wall : L.leaf });
  // Beams over columns: a plain one, a frieze with pairs of rods over the columns at the places us, and a cornice a tile
  // out. Its top is at y + 4.
  const beams = (k, x0, z0, x1, z1, y, P, us) => {
    ring(k, x0, z0, x1, z1, y, P.base), ring(k, x0, z0, x1, z1, y + 1, P.trim), ring(k, x0, z0, x1, z1, y + 2, P.trim);
    ring(k, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y + 3, P.base, 8);
    const S = k.sides(x0, z0, x1, z1, y + 1);
    for (const n in S) for (const u of us[n == 'front' || n == 'back' ? 1 : 0]) for (const d of [1, 2, 3]) S[n].rodV(u + d, 0, 2, P.base == 3 ? 3 : 1);
  };
  // The ruin of a wall: plates up to a broken edge that falls from h at the end where it is whole.
  const broken = (k, s, U, h, c, r, high = 0) => {
    for (const u of run(0, U)) {
      const t = max(4, round(h * (1 - abs(u + 2 - high * U) / U) + r() * 3 - 1));
      for (const v of run(0, min(h, t))) s.plate(u, v, c), s.plate(u, v, c, -1);
    }
  };
  // Blocks lying about on the ground, off the build's own floor.
  const rubble = (k, r, spots, c) => {
    for (const [x, z] of spots) {
      if (r() < 0.45) drum(k, r.pick([0, 2]), x, z, 4, c);
      else k.box(x, 0, z, x + 4, 1, z + 4, c), r() < 0.6 && k.put(solid('HalfBlock', [4, 1, 4], [[0, 0, 0]], [[1, 0, 1]]), x, 1, z, c);
    }
  };
  kind('temple', {
    // Columns all round on three steps, a pediment at each end.
    p1(k, L, r) {
      const P = paint(L),
        n = r.int(5, 6),
        zs = [0, 7, 15, 22],
        xs = Array.from({ length: n }, (_, i) => 7 * i),
        X = 7 * n - 3,
        Z = 26,
        h = r.pick([14, 14, 16]),
        lean = r() < 0.5 ? 0 : 1;
      steps(k, -2, -2, X + 2, Z + 2, 3, L.stone, 2);
      // A ruin keeps its front; the rest is lower and lower towards one corner at the back.
      const left = (x, z) => (!L.ruin || x == xs[n - 1] ? h : max(6, min(h, round(h * (0.35 + (0.8 * x) / X + 0.35 * (abs(z - lean * Z) / Z) + (r() - 0.5) * 0.35))))),
        whole = new Set();
      for (const x of xs) for (const z of zs) {
        if (x != xs[0] && x != xs[n - 1] && z != zs[0] && z != zs[3]) continue;
        const t = left(x, z);
        column(k, x, z, 3, h, P.base, { trim: P.base, t });
        if (t == h) whole.add(x + ',' + z);
      }
      const S = k.sides(6, 6, X - 8, Z - 6, 3);
      if (L.ruin) {
        k.facade(S.front, Z - 12, 8, [{ type: 'portal', u: 5, v: 0, h: 7 }], { ...L, wall: P.base }, { corners: [0, 0] });
        broken(k, S.left, X - 14, h - 3, P.base, r, 0.8), broken(k, S.right, X - 14, h - 5, P.base, r, 0.9), broken(k, S.back, Z - 12, 6, P.base, r, lean);
        const x0 = X - 5;
        for (const y of [3 + h, 4 + h, 5 + h]) k.box(x0, y, 0, x0 + 5, y + 1, Z, y == 3 + h ? P.base : P.trim);
        const s = k.side(2, 1, X, 0, 4 + h);
        for (const z of zs) for (const d of [1, 2, 3]) s.rodV(z + d, 0, 2, P.base == 3 ? 3 : 1);
        k.box(x0 - 1, 6 + h, -1, X + 1, 7 + h, Z + 1, P.base);
        lowRoof(k, [x0 - 1, X + 1], [-1, Z + 1], 7 + h, { ...L, verge: P.trim }, { ends: [1], gable: P.base, roof: false });
        // What still lies over two whole columns further back.
        for (const z of [zs[0], zs[3]]) for (let i = n - 1; i > 0 && whole.has(xs[i - 1] + ',' + z); i--) k.box(xs[i - 1], 3 + h, z, xs[i], 4 + h, z + 4, P.base);
        rubble(k, r, [[-11, lean ? Z - 5 : 2], [-12, 10], [4, lean ? Z + 7 : -11], [13, lean ? Z + 7 : -11]], P.base);
        return;
      }
      k.facade(S.front, Z - 12, h + 3, [{ type: 'portal', u: 5, v: 0, h: 9 }], { ...L, wall: P.base, corner: P.trim });
      for (const e of ['left', 'right', 'back']) k.facade(S[e], e == 'back' ? Z - 12 : X - 14, h + 3, [], { ...L, wall: P.base, corner: P.trim });
      for (const e of ['left', 'right']) for (const x of xs.slice(2, -2)) S[e].boardV(x - 5, 0, h + 3, P.trim);
      beams(k, 0, 0, X, Z, 3 + h, P, [xs, zs]);
      lowRoof(k, [-1, X + 1], [-1, Z + 1], 7 + h, L, { gable: P.gable, mark: P.base == 1 ? 2 : 35 });
      k.steps(k.side(2, 1, X + 6, 0, 1), 7, 12, L, 1);
    },
    // On a high foot, with stairs between two walls up to a porch of columns in front of a closed hall.
    p2(k, L, r) {
      const P = paint(L),
        h = r.pick([12, 14]),
        zs = [0, 7, 15, 22],
        Z = 26,
        H = r.int(20, 24), // how long the hall is
        X = H + 13,
        up = 5,
        G = { ...L, wall: P.base, corner: P.trim, lintel: P.trim, jamb: L.thick ? L.bar : P.trim };
      ring(k, -1, -1, X + 1, Z + 1, 0, P.trim);
      k.box(0, 1, 0, X, up - 1, Z, L.stone), k.box(-1, up - 1, -1, X + 1, up, Z + 1, P.trim);
      // The stairs, a step a tile, between walls with a block on each.
      for (let i = 0; i < up - 1; i++) k.box(X - 2, i, 5, X + 1 + 2 * (up - 1 - i), i + 1, Z - 5, L.stone);
      for (const z of [1, Z - 5]) k.box(X + 1, 0, z, X + 9, up, z + 4, P.base), k.box(X + 4, up, z, X + 9, up + 1, z + 4, P.trim);
      const xs = [H + 9, H + 2],
        lost = L.ruin ? r.pick([0, 3]) : -1;
      for (const x of xs) zs.forEach((z, i) => (x == xs[0] || i % 3 == 0) && column(k, x, z, up, h, P.base, { trim: P.trim == 1 ? P.base : P.trim, t: x == xs[1] && i == lost ? 7 : h }));
      const S = k.sides(0, 0, H, Z, up),
        along = (n) => Array.from({ length: n }, (_, i) => 4 + round((i * (H - 10)) / (n - 1))),
        us = along(3),
        V = h;
      k.facade(S.front, Z, V, [{ type: 'portal', u: 11, v: 0, h: 9 }], G);
      if (L.ruin) {
        for (const e of ['left', 'right']) k.facade(S[e], H, h - 4, us.map((u) => ({ type: 'gap', u, v: 3 })), G, { trim: h, corners: [0, 1] }), S[e].box(H - 6, h - 4, -4, H, h, 0, P.base), S[e].box(H - 10, h - 4, -4, H - 5, h - 2, 0, P.base);
        k.facade(S.back, Z, 7, [], G, { corners: [0, 0] });
        rubble(k, r, [[-8, 3], [-7, 14], [5, lost ? Z + 3 : -8], [16, lost ? Z + 3 : -8]], P.base);
      } else {
        for (const e of ['left', 'right']) {
          k.facade(S[e], H, V, us.map((u) => ({ type: 'slender', u, v: 3 })), G);
          for (let i = 1; i < us.length; i++) S[e].boardV(floor((us[i - 1] + us[i]) / 2) + (us[i - 1] + us[i] > H ? 1 : 0), 0, V, P.trim);
        }
        k.facade(S.back, Z, V, [{ type: 'slender', u: 6, v: 3 }, { type: 'slender', u: 18, v: 3 }], G);
        S.back.boardV(12, 0, V, P.trim), S.back.boardV(13, 0, V, P.trim);
      }
      const x0 = L.ruin ? H - 1 : 0,
        y = up + h;
      ring(k, x0, 0, X, Z, y, P.base), ring(k, x0, 0, X, Z, y + 1, P.trim), ring(k, x0, 0, X, Z, y + 2, P.trim);
      const F1 = k.side(2, 1, X, 0, y + 1);
      for (let u = 1; u < Z; u += 2) F1.rodV(u, 0, 2, P.base == 3 ? 3 : 1);
      ring(k, x0 - 1, -1, X + 1, Z + 1, y + 3, P.base, 8);
      lowRoof(k, [x0 - 1, X + 1], [-1, Z + 1], y + 4, L, { gable: P.gable, ends: L.ruin ? [1] : [0, 1], roof: !L.ruin, mark: L.ruin ? null : 35 });
    },
    // Round: eight columns about a round hall that rises through their roof and carries a dome.
    p3(k, L, r) {
      const P = paint(L),
        h = r.pick([13, 15]),
        spots = [[10, 4], [4, 10], [-4, 10], [-10, 4], [-10, -4], [-4, -10], [4, -10], [10, -4]];
      k.disc(0, 0, 30, 0, L.stone), k.disc(0, 0, 28, 1, L.stone), k.disc(0, 0, 26, 2, P.trim);
      const lost = L.ruin ? r.pick([2, 3, 4]) : 99, // a ruin has lost the columns round one side
        G = { ...L, wall: P.base, lintel: P.trim, corner: P.trim, jamb: L.thick ? L.bar : P.trim },
        stands = (i) => i < lost || i >= lost + 3;
      spots.forEach(([x, z], i) => column(k, x - 2, z - 2, 3, h, P.base, { t: stands(i) ? h : r.int(6, h - 3) }));
      const y = 3 + h,
        round = (n) => Object.fromEntries(['front', 'back', 'left', 'right'].map((e) => [e, [{ type: n, u: 1, v: 0 }]]));
      k.drum(0, 0, 12, 3, L.ruin ? 9 : h, G, { front: [{ type: 'portal', u: 0, v: 0, h: 8, bare: true }] }, { round: true, c: P.base });
      if (L.ruin) {
        // The beams that are left, over the pairs that stand in line.
        for (const i of [1, 3, 5, 7]) {
          const [x, z] = spots[i],
            [u, w] = spots[(i + 1) % 8];
          if (stands(i) && stands((i + 1) % 8)) k.box(min(x, u) - 2, y, min(z, w) - 2, max(x, u) + 2, y + 1, max(z, w) + 2, P.base);
        }
        rubble(k, r, [[-20, -3], [-16, lost > 3 ? -16 : 12], [-3, lost > 2 ? -21 : 17]], P.base);
        return;
      }
      k.disc(0, 0, 26, y, P.base), k.disc(0, 0, 26, y + 1, P.trim), k.disc(0, 0, 26, y + 2, P.trim), k.disc(0, 0, 28, y + 3, P.base), k.disc(0, 0, 24, y + 4, L.roof);
      k.drum(0, 0, 12, y + 5, 5, G, round('louvre'), { round: true, c: P.base });
      k.disc(0, 0, 14, y + 10, P.trim, true), k.disc(0, 0, 12, y + 11, L.roof, true);
      const t = dome(k, 0, 0, 12, y + 12, L.roof);
      k.rod(1, 0, t - 1, 0, 5, 3);
    },
  }, stony);

  // A tall light in a frame of boards, and the same hole with nothing in it.
  F.WINDOWS.slender = { w: 2, h: 7, draw({ s, keep, L, u, v, h }) {
    keep(() => { for (const a of [u, u + 1]) for (const b of run(v, v + h)) s.post(a, b, L.glass); });
    for (const a of [u - 1, u + 2]) s.boardV(a, v, h, L.lintel);
    for (const e of [0, h]) s.shelf(u - 1, v + e, 4, L.lintel);
    s.rodV(u + 1, v, h, L.bar, true);
    for (const e of [2, 4]) s.rodH(u, v + e, 2, L.bar);
  } };
  F.WINDOWS.gap = { w: 2, h: 7, draw({ s, L, u, v }) { s.shelf(u - 1, v, 4, L.lintel); } };
  // A tall door 4 wide of two leaves with panels, in a frame of boards under a shelf; bare: of rods, on a round wall.
  F.WINDOWS.portal = { w: 4, h: 9, draw(o) {
    const { s, keep, L, u, v, h } = o;
    keep(() => { for (const b of run(v, v + h)) s.plate(u, b, L.ruin ? C.black : L.door); });
    const c = F.far(L.lintel, L.wall) >= 15 ? L.lintel : L.corner;
    for (const a of o.bare ? [u, u + 4] : [u - 1, u + 4]) o.bare ? s.rodV(a, v, h, c) : s.boardV(a, v, h, c);
    o.bare ? s.shelf(u, v + h, 4, c) : s.shelf(u - 2, v + h, 8, c);
    if (L.ruin) return;
    s.rodV(u + 2, v, h, o.bare ? c : 3);
    for (let e = 2; e < h; e += 3) s.rodH(u, v + e, 4, o.bare ? c : 3);
  } };

  // Paper behind a lattice that fills the wall from floor to eaves: no sill and no head.
  F.WINDOWS.screen = { w: 4, h: 4, draw({ s, keep, L, u, v, w, h }) {
    keep(() => { for (const a of run(u, u + w)) for (const b of run(v, v + h)) s.plate(a, b, L.glass); });
    for (let a = 0; a <= w; a++) s.rodV(u + a, v, h, L.bar, a % 4 > 0);
    for (let e = 1; e < h; e += 2) s.rodH(u, v + e, w, L.bar, true);
  } };

  // A bay a tile out under a small roof, all lattice, 6 wide or more; it stands on the wall and needs no hole.
  F.WINDOWS.bay = { w: 6, h: 6, flat: true, draw({ s, keep, L, u, v, w }) {
    s.box(u, v, -3, u + w, v + 1, 1, L.lintel), s.box(u, v + 5, -2, u + w, v + 6, 2, L.lintel);
    for (const a of [u, u + w - 1]) s.box(a, v + 1, -3, a + 1, v + 5, 1, L.lintel);
    keep(() => { for (const a of run(u + 1, u + w - 1)) s.plate(a, v + 1, L.glass, 1); });
    for (let a = 2; a < w - 1; a++) (!L.thick || a % 2 == 0) && s.rodV(u + a, v + 1, 4, L.bar, true, 1);
    for (const e of L.thick ? [3] : [2, 4]) s.rodH(u + 1, v + e, w - 2, L.bar, true, 1);
    for (const a of [u + 1, u + w - 1]) s.rodOut(a, v - 1, 1, 40);
  } };
  // The same frame of boards as a cased window's with bars close together.
  F.WINDOWS.grille = { w: 2, h: 4, draw({ s, keep, L, u, v }) {
    keep(() => { for (const a of [u, u + 1]) s.post(a, v, L.glass); });
    for (const a of [u - 1, u + 2]) s.boardV(a, v, 4, L.lintel);
    for (const e of [0, 4]) s.shelf(u - 1, v + e, 4, L.lintel);
    s.rodV(u + 1, v, 4, L.bar, true);
    for (const e of [1, 2, 3]) s.rodH(u, v + e, 2, L.bar);
  } };
  // For what is drawn outside facade(): its glass keeps its colour too.
  const keeper = (k) => (draw) => {
    const n = k.parts.length;
    draw();
    for (const p of k.parts.slice(n)) k.fixed.add(p);
  };

  // ==== the east =====================================================================================================
  const eastern = (look, r) => {
    if (look.dressed || F.lookName(look) == 'east') return F.style(look, r, 'pagoda');
    return F.style({ ...look, style: 'east', wall: 2, roof: 37 }, r, 'pagoda');
  };
  // Eaves round the walls x0..x1, z0..z1, out tiles over them, from y: a skirt two up over four with its corners turned
  // up, a board along its edge and the ends of the beams under it. whole: closed to a point or a ridge. Gives its top.
  const eaves = (k, x0, z0, x1, z1, y, L, out = 4, whole = false) => {
    const [a, b, d, e] = [x0 - out, z0 - out, x1 + out, z1 + out],
      top = whole ? k.hipped(a, b, d, e, y, L) : k.hipped(a, b, d, e, y, L, 2);
    for (const i of [0, 1]) for (const j of [0, 1]) k.put(solid('BlockSlopedUpOuterCorner', [4, 2, 4], [[i, 1, j]], [[1 - i, 1, j], [i, 1, 1 - j], [1 - i, 1, 1 - j]]), i ? d - 4 : a, y, j ? e - 4 : b, L.roof);
    for (const s of Object.values(k.sides(x0, z0, x1, z1, y - 1))) {
      const U = s.l == 2 ? z1 - z0 : x1 - x0;
      for (let u = 1; u < U; u += 4) s.rodOut(u, 0, out - 2, 40, 1);
    }
    return top;
  };
  // A roof with a gable at each end over such a skirt.
  const hall = (k, l, x0, z0, x1, z1, y, L, out = 4) => {
    const t = eaves(k, x0, z0, x1, z1, y, L, out),
      i = out - 4;
    return l == 2 ? k.gable(2, [x0 - i, x1 + i], [z0 - i + 1, z1 + i - 1], t - 1, L) : k.gable(0, [z0 - i, z1 + i], [x0 - i + 1, x1 + i - 1], t - 1, L);
  };
  // A rail of rods on posts round a floor whose top is at y; gap: [from, to] left open in front.
  const rail = (k, x0, z0, x1, z1, y, c, gap = null) => {
    for (const s of Object.values(k.sides(x0, z0, x1, z1, y))) {
      const U = s.l == 2 ? z1 - z0 : x1 - x0,
        open = s.l == 2 && s.out > 0 && gap;
      for (const [a, b] of open ? [[0, gap[0]], [gap[1], U]] : [[0, U]]) {
        for (let u = a; ; u = min(b, u + 3)) {
          s.rodV(u, 0, 2, c);
          if (u >= b) break;
        }
        s.rodH(a, 2, b - a, c), k.stock || s.rodH(a, 1, b - a, c);
      }
    }
  };
  // Small peaks on a ridge along z at x, its top at y, 4 long from each of zs.
  const horns = (k, x, y, zs, c) => {
    const s = k.side(2, 1, x + 1, 0, y - 1);
    for (const z of zs) for (const p of [0, -1]) s.tip(z, 0, c, p);
  };
  // The spike of a pagoda from y: a pole with rings, on a foot.
  const spike = (k, x, z, y, c = 35) => {
    k.box(x - 2, y - 1, z - 2, x + 2, y, z + 2, c);
    k.rod(1, x, y, z, 8, 3);
    for (const i of [2, 4, 6]) k.beam(0, 2, x - 2, y + i, z - 1, 4, c), k.beam(0, 2, x - 2, y + i, z, 4, c), k.beam(2, 0, x - 1, y + i, z - 2, 4, c), k.beam(2, 0, x, y + i, z - 2, 4, c);
  };
  // One floor of a pagoda: w wide with its low corner at o, from y: walls, a course on them, eaves. Gives where the next begins.
  const floorOf = (k, L, o, w, y, { door = false, out = 4, last = false, V = 5 } = {}) => {
    const S = k.sides(o, o, o + w, o + w, y),
      u = w / 2 - 2;
    for (const n in S) k.facade(S[n], w, V, [door && n == 'front' ? { type: 'sliding', u, v: 0, over: true } : { type: V > 4 ? 'lattice' : 'screen', u, v: 0 }], L);
    k.box(o - 1, y + V, o - 1, o + w + 1, y + V + 1, o + w + 1, L.verge);
    return eaves(k, o, o, o + w, o + w, y + V + 1, L, out, last);
  };
  // A small roof in two steps over a square 4 wide with its low corner at (x, z).
  const lid = (k, x, z, y, c) => (k.box(x - 1, y, z - 1, x + 5, y + 1, z + 5, c), k.box(x, y + 1, z, x + 4, y + 2, z + 4, c));
  const lantern = (k, x, z, L) => {
    // A stone lantern: a foot, a post, a light and a cap.
    k.box(x, 0, z, x + 4, 1, z + 4, L.stone), post(k, x + 1, z + 1, 1, 4, L.stone), post(k, x + 2, z + 2, 1, 4, L.stone);
    k.box(x, 4, z, x + 4, 5, z + 4, L.stone);
    for (const s of Object.values(k.sides(x, z, x + 4, z + 4, 5))) s.boardH(0, 0, 4, 35, -1), s.boardH(0, 1, 4, 35, -1);
    for (const i of [0, 4]) for (const j of [0, 4]) k.rod(1, x + (i ? 3 : 1), 5, z + (j ? 3 : 1), 2, 1);
    lid(k, x, z, 7, L.stone), k.rod(1, x + 2, 9, z + 2, 1, 1);
  };
  kind('pagoda', {
    // Three wide floors with a gallery round each.
    g1(k, L, r) {
      const ws = [14, 12, 10],
        w0 = ws[0];
      steps(k, -4, -4, w0 + 4, w0 + 4, 2, L.stone), k.steps(k.side(2, 1, w0 + 5, 0, 1), 4, 6, L, 1);
      let y = 2;
      ws.forEach((w, i) => {
        const o = (w0 - w) / 2;
        if (i) k.box(o - 2, y, o - 2, o + w + 2, y + 1, o + w + 2, L.lintel), rail(k, o - 2, o - 2, o + w + 2, o + w + 2, y + 1, 40), y++;
        else rail(k, -4, -4, w0 + 4, w0 + 4, 2, 40, [8, 14]);
        y = floorOf(k, L, o, w, y, { door: !i, out: 5, last: i == 2 });
      });
      spike(k, w0 / 2, w0 / 2, y);
    },
    // Slim, four or five low floors close together.
    g2(k, L, r) {
      const ws = r.pick([[12, 12, 10, 10, 8], [12, 10, 10, 8]]);
      steps(k, -3, -3, 15, 15, 3, L.stone), k.steps(k.side(2, 1, 17, 0, 1), 4, 4, L, 1);
      let y = 3;
      ws.forEach((w, i) => {
        const o = (12 - w) / 2;
        if (i) k.box(o - 1, y - 1, o - 1, o + w + 1, y, o + w + 1, L.lintel);
        y = floorOf(k, L, o, w, y, { door: !i, last: i == ws.length - 1, V: i ? 4 : 5 });
      });
      spike(k, 6, 6, y);
    },
    // A gate house: posts and an open way below, a hall with a gabled roof on top of it.
    g3(k, L, r) {
      const X = 14,
        Z = r.pick([22, 26]),
        h = 8,
        c = L.corner == L.wall ? L.verge : F.far(L.corner, 2) > 20 ? L.corner : L.verge;
      steps(k, -3, -3, X + 3, Z + 3, 2, L.stone), k.steps(k.side(2, 1, X + 4, 0, 1), Z / 2 - 5, 10, L, 1);
      for (const x of [0, X / 2 - 1, X - 2]) for (const z of [0, 7, Z - 9, Z - 2]) post(k, x, z, 2, h, c), post(k, x + 1, z + 1, 2, h, c);
      // Beams from post to post, and walls behind the outer ones.
      k.box(-1, 2 + h - 1, -1, X + 1, 2 + h, Z + 1, c);
      for (const u of [2, Z - 7]) for (let v = 2; v < h + 1; v++) k.beam(2, 1, X / 2, v, u, 5, v == 2 || v == h ? L.lintel : L.wall);
      const y = eaves(k, 0, 0, X, Z, 2 + h + 1, L, 5, false);
      k.box(-1, 2 + h, -1, X + 1, 3 + h, Z + 1, L.verge);
      k.box(-1, y, -1, X + 1, y + 1, Z + 1, L.lintel), rail(k, -1, -1, X + 1, Z + 1, y + 1, 40);
      const S = k.sides(1, 1, X - 1, Z - 1, y + 1),
        wide = Z - 2 - 8;
      for (const n in S) k.facade(S[n], S[n].l == 2 ? Z - 2 : X - 2, 5, [S[n].l == 2 ? { type: 'lattice', u: 4, v: 0, w: wide } : { type: 'lattice', u: 4, v: 0 }], L);
      k.box(0, y + 6, 0, X, y + 7, Z, L.verge);
      const t = hall(k, 2, 1, 1, X - 1, Z - 1, y + 7, L, 5);
      horns(k, X / 2, t, [2, Z - 6], L.verge);
    },
    // Two floors on a high foot of stone with an arch right through it.
    g4(k, L, r) {
      const w = 20,
        h = 11,
        G = { ...L, wall: L.stone, corner: L.stone == 2 ? 1 : 2 };
      ring(k, -1, -1, w + 1, w + 1, 0, G.corner);
      const S = k.sides(0, 0, w, w, 1);
      for (const n in S) k.facade(S[n], w, h - 1, S[n].l == 2 ? [{ type: 'arch', u: 6, v: 0, h: 8, open: true }] : [{ type: 'slit', u: 5, v: 3 }, { type: 'slit', u: 14, v: 3 }], G, { bands: [8] });
      k.box(-1, h, -1, w + 1, h + 1, w + 1, G.corner);
      for (const n of ['front', 'back']) S[n].shelf(8, 7, 4, L.verge);
      rail(k, 0, 0, w, w, h + 1, L.thick ? 1 : 40);
      let y = h + 1;
      y = floorOf(k, L, 3, 14, y, { door: true, out: 5 });
      k.box(2, y, 2, 18, y + 1, 18, L.lintel), rail(k, 2, 2, 18, 18, y + 1, 40);
      y = floorOf(k, L, 5, 10, y + 1, { out: 5, last: true });
      spike(k, 10, 10, y);
    },
  }, eastern);
  // A torii's posts at z 0 and w, two tiles thick, on feet; its beams lie over x -1..3.
  const pillars = (k, w, h, c, foot) => {
    for (const z of [0, w]) {
      k.box(-1, 0, z - 1, 3, 1, z + 3, foot);
      post(k, 0, z, 1, h - 1, c), post(k, 1, z + 1, 1, h - 1, c), post(k, 1, z, 1, h - 1, c), post(k, 0, z + 1, 1, h - 1, c);
    }
  };
  // The double beam on top from y: a red one, and a dark one over it with its ends turned up.
  const lintel = (k, z0, z1, y, c, roof) => {
    k.box(-1, y, z0 + 2, 3, y + 1, z1 - 2, c), k.box(-1, y + 1, z0, 3, y + 2, z1, roof);
    k.slope(-1, z0, 3, z0 + 4, y + 2, 2, roof), k.slope(-1, z1 - 4, 3, z1, y + 2, 3, roof);
  };
  // The name board in the middle of the gap y..y + 3 between two beams: gold over and under black.
  const plaque = (k, w, y) => {
    const z = w / 2 - 1;
    k.box(0, y, z, 2, y + 4, z + 4, C.black);
    for (const x of [0, 2]) for (const v of [0, 2]) k.beam(2, 1, x, y + v, z - 1, 6, 35);
  };
  // A rope of straw from post to post under y, with paper hanging from it.
  const rope = (k, w, y) => {
    k.beam(2, 1, 1, y - 1, 2, w - 2, 3), k.rod(2, 1, y - 1, 2, w - 2, 3), k.rod(2, 1, y, 2, w - 2, 3);
    for (const z of w > 12 ? [3, w / 2 - 1, w - 5] : [3, w - 5]) for (const p of [0, 1]) k.side(2, 1, 1, 0, y - 3).tip(z, 0, 2, p, true);
  };
  // A beam of eight boards, two tiles thick, along z from (x, y, z).
  const log = (k, x, y, z, len, c) => {
    for (const i of [0, 1, 2]) for (const j of [0, 1]) i != 1 && (k.beam(2, 1, x + i, y + j, z, len, c), k.beam(2, 0, x + j, y + i, z, len, c));
  };
  const gateOf = (L) => L.gate ?? (L.verge == 35 || L.verge == L.stone ? 33 : L.verge);
  kind('torii', {
    // Two beams, the upper one double and turned up at its ends, a name board between them.
    t1(k, L, r) {
      const w = 2 * r.int(6, 8),
        h = r.int(13, 16),
        c = gateOf(L);
      pillars(k, w, h, c, L.stone);
      k.box(-1, h - 4, -3, 3, h - 3, w + 5, c);
      lintel(k, -6, w + 8, h, c, L.roof == c ? C.black : L.roof);
      plaque(k, w, h - 3);
      for (const z of [-7, w + 5]) lantern(k, -1, z, L);
    },
    // Of plain wood: slender posts, straight beams, a thick rope.
    t2(k, L, r) {
      const w = 2 * r.int(5, 7),
        h = r.int(11, 13),
        c = L.stock ? 3 : 40;
      pillars(k, w, h, c, L.stone);
      log(k, 0, h - 5, -1, w + 4, c);
      k.box(-1, h, -4, 3, h + 1, w + 6, c), k.box(-1, h + 1, -5, 3, h + 2, w + 7, L.wall == 2 ? 2 : L.roof);
      rope(k, w, h - 6);
      for (const x of [-4, 4, 8]) k.beam(2, 0, x, 0, w / 2 - 1, 4, L.stone), k.beam(2, 0, x + 1, 0, w / 2 - 1, 4, L.stone);
    },
    // The great one of the shrines in the water: each post held by two smaller ones.
    t3(k, L, r) {
      const w = 2 * r.int(7, 8),
        h = r.int(15, 17),
        c = gateOf(L),
        roof = L.roof == c ? C.black : L.roof;
      pillars(k, w, h, c, L.stone);
      k.box(-1, h - 5, -3, 3, h - 4, w + 5, c);
      lintel(k, -7, w + 9, h, c, roof);
      plaque(k, w, h - 4);
      for (const z of [0, w])
        for (const x of [-6, 7]) {
          k.box(x - 1, 0, z - 1, x + 3, 1, z + 3, L.stone), post(k, x, z, 1, 8, c), post(k, x, z + 1, 1, 8, c);
          k.box(x - 1, 9, z - 1, x + 3, 10, z + 3, roof), lid(k, x - 1, z - 1, 10, roof);
          for (const y of [3, 7]) for (const e of [0, 1]) k.beam(0, 1, x < 0 ? x + 1 : 1, y, z + e, 7, c);
        }
    },
    // A walk through one after the other, a lantern at each end.
    t4(k, L, r) {
      const n = r.int(4, 5),
        w = 10,
        h = 11,
        c = gateOf(L),
        roof = L.roof == c ? C.black : L.roof;
      for (let i = 0; i < n; i++) {
        const x = 8 * i,
          q = F.kit(L);
        pillars(q, w, h, c, L.stone), q.box(-1, h - 4, -2, 3, h - 3, w + 4, c), lintel(q, -5, w + 7, h, c, roof);
        if (i == n - 1) plaque(q, w, h - 3);
        for (const p of q.parts) k.parts.push({ ...p, x: p.x + x });
        for (const e of [0, 3]) k.box(x - 1 + e, 0, 4, x + 4 + e, 1, 8, L.stone);
      }
      for (const z of [-6, w + 4]) lantern(k, 8 * n - 2, z, L);
    },
  }, eastern);

  // ==== houses of the east ===========================================================================================
  // The colour of the woodwork: floors, posts and rails of a veranda.
  const woodOf = (L) => (L.stock ? L.lintel : 40);
  // A veranda out tiles deep along a front at x over z 0..D, its floor's top at y 2 and posts up to v; its eaves are the
  // house's own. gap: where one steps up to it.
  const veranda = (k, L, x, z0, z1, top, gap, out = 4) => {
    const c = woodOf(L);
    k.box(x, 1, z0, x + out, 2, z1, c);
    k.box(x + out - 5, 0, z0 + 1, x + out - 1, 1, z1 - 1, L.stone);
    const n = round((z1 - z0) / 5);
    for (let i = 0; i <= n; i++) k.rod(1, x + out, 2, z0 + round((i * (z1 - z0)) / n), top - 2, 40);
    k.rod(2, x + out, top, z0, z1 - z0, 40);
    const s = k.side(2, 1, x + out, z0, 2);
    for (const [a, b] of [[0, gap[0] - z0], [gap[1] - z0, z1 - z0]]) {
      if (b - a < 2) continue;
      s.rodH(a, 2, b - a, 40);
      for (let u = a + 1; u < b; u++) s.rodV(u, 0, 2, 40);
    }
    k.box(x + out, 0, (gap[0] + gap[1]) / 2 - 2, x + out + 2 + 2, 1, (gap[0] + gap[1]) / 2 + 2, L.stone);
  };
  // Flat stones to walk on, away from a front.
  const path = (k, x, z, n, c) => {
    for (let i = 0; i < n; i++) k.beam(2, 0, x + 3 * i, 0, z + (i % 2), 4, c), k.beam(2, 0, x + 1 + 3 * i, 0, z + (i % 2), 4, c);
  };
  // A garden wall a tile thick along l from (x, z), under a coping.
  const wallOf = (k, L, l, x, z, len, h) => {
    const w = (a, b, y0, y1, c) => (l == 2 ? k.box(x + a, y0, z, x + b, y1, z + len, c) : k.box(x, y0, z + a, x + len, y1, z + b, c));
    w(0, 1, 0, 4, L.wall), h > 4 && w(0, 1, h - 4, h, L.wall);
    for (const e of [-1, 0, 1]) l == 2 ? k.beam(2, 0, x + e, h, z - 1, len + 2, L.roof) : k.beam(0, 2, x - 1, h, z + e, len + 2, L.roof);
  };
  // The house of a village: form is h1 ... h8 there, whatever the look; each of these stands for one or two of our own.
  const own = (look, FORMS) => {
    const names = Object.keys(FORMS),
      old = BUILDINGS.house;
    BUILDINGS.house = (r, L0, form, ...rest) => {
      if (rest.length || F.lookName(L0) != look) return old(r, L0, form, ...rest);
      const L = F.style(L0, r, 'house'),
        k = F.kit(L),
        i = F.FORMS.house.indexOf(form);
      (FORMS[form] ?? FORMS[i < 0 ? r.pick(names) : names[i % names.length]])(k, L, r);
      return { k };
    };
  };
  own('east', {
    // One floor under a wide roof with a gable at each end, a veranda along the front.
    n1(k, L, r) {
      const W = 14,
        D = r.int(24, 27),
        flip = r() < 0.5,
        door = flip ? D - 12 : 4;
      k.body({ x0: 0, z0: 0, x1: W, z1: D, y0: 1, V: 6, trim: 6, front: [{ type: 'sliding', u: door, v: 0, w: 8, over: true }, { type: 'lattice', u: flip ? 4 : D - 8, v: 1 }], back: [{ type: 'side', u: 6, v: 1 }, { type: 'side', u: D - 8, v: 1 }], left: [{ type: 'lattice', u: 5, v: 1 }], right: [{ type: 'lattice', u: 5, v: 1 }] }, L);
      ring(k, -1, -1, W + 1, D + 1, 0, L.stone);
      k.box(-1, 8, -1, W + 1, 9, D + 1, L.verge);
      const t = hall(k, 2, 0, 0, W, D, 9, L, 5);
      horns(k, W / 2, t, [1, D - 5], L.verge);
      veranda(k, L, W, 0, D, 8, [door + 1, door + 7]);
      path(k, W + 8, door + 1, 1, L.stone), lantern(k, W + 8, flip ? 2 : D - 6, L);
    },
    // Behind a garden wall with a round gate.
    n2(k, L, r) {
      const W = 12,
        D = 26,
        deep = 13, // from the house to the wall
        flip = r() < 0.5,
        z = flip ? 4 : 6, // the gate's own piece of wall, 16 long
        X = W + deep,
        S = k.body({ x0: 0, z0: 2, x1: W, z1: D - 2, y0: 0, V: 7, trim: 7, front: [{ type: 'sliding', u: flip ? 7 : 11, v: 0 }, { type: 'lattice', u: flip ? 14 : 4, v: 1 }], back: [{ type: 'side', u: 5, v: 1 }, { type: 'side', u: D - 11, v: 1 }], left: [{ type: 'side', u: 5, v: 1 }], right: [{ type: 'side', u: 5, v: 1 }] }, L);
      k.steps(S.front, flip ? 7 : 11, 4, L);
      k.box(-1, 8, 1, W + 1, 9, D - 1, L.verge);
      const t = hall(k, 2, 0, 2, W, D - 2, 9, L, 4);
      horns(k, W / 2, t, [4, D - 8], L.verge);
      // The wall round the garden, and in it the gate: a circle 8 across through two tiles of wall.
      for (const e of [0, D - 1]) wallOf(k, L, 0, W + 3, e, deep - 3, 5);
      for (const [a, b] of [[0, z], [z + 16, D]]) wallOf(k, L, 2, X, a, b - a, 5);
      for (const e of [z, z + 12]) k.box(X - 2, 0, e, X + 1, 9, e + 4, L.wall);
      for (const s of [k.side(2, 1, X + 1, z + 4, 1), k.side(2, -1, X - 2, z + 4, 1)]) {
        for (const a of [0, 1]) for (const b of [0, 1]) for (const p of [0, -1]) s.hollow(4 * a, 4 * b, L.wall, a, b, p);
        for (const u of [-3, 10]) s.boardV(u, -1, 9, L.corner);
      }
      k.box(X - 2, 0, z + 4, X + 2, 1, z + 12, L.stone), k.box(X - 3, 9, z - 1, X + 2, 10, z + 17, L.verge);
      for (let i = -1; i < 17; i++) for (const e of [-3, -2]) k.side(0, 1, z + i + 1, X + e, 10).tip(0, 0, L.roof);
      path(k, W + 5, z + 5, 2, L.stone);
      k.box(W + 6, 0, flip ? 20 : 2, W + 10, 1, flip ? 24 : 6, L.stone), k.beam(1, 2, W + 8, 1, flip ? 21 : 3, 5, 40);
      for (const y of [4, 6]) k.box(W + 6, y, flip ? 20 : 2, W + 10, y + 1, flip ? 24 : 6, C.green);
    },
    // Two floors, the upper one smaller, a gallery round it.
    n3(k, L, r) {
      const W = 16,
        D = r.pick([22, 24]),
        door = D / 2 - 4;
      k.body({ x0: 0, z0: 0, x1: W, z1: D, V: 6, trim: 6, front: [{ type: 'sliding', u: door, v: 0, w: 8, over: true }], back: [{ type: 'side', u: 5, v: 1 }, { type: 'side', u: D - 7, v: 1 }], left: [{ type: 'lattice', u: 6, v: 1 }], right: [{ type: 'lattice', u: 6, v: 1 }] }, L);
      const S = k.sides(0, 0, W, D, 1);
      for (const u of [door - 2, door + 9]) S.front.boardV(u, 0, 6, L.corner);
      k.box(-1, 7, -1, W + 1, 8, D + 1, L.verge), k.steps(S.front, door, 8, L);
      const y = eaves(k, 0, 0, W, D, 8, L, 4),
        [x0, z0, x1, z1] = [3, 3, W - 3, D - 3];
      k.box(x0 - 2, y, z0 - 2, x1 + 2, y + 1, z1 + 2, L.lintel), rail(k, x0 - 2, z0 - 2, x1 + 2, z1 + 2, y + 1, 40);
      const w = D - 6 - 8;
      k.body({ x0, z0, x1, z1, y0: y + 1, foot: false, V: 5, trim: 5, front: [{ type: 'lattice', u: 4, v: 0, w }], back: [{ type: 'lattice', u: 4, v: 0 }, { type: 'lattice', u: D - 14, v: 0 }], left: [{ type: 'lattice', u: 3, v: 0 }], right: [{ type: 'lattice', u: 3, v: 0 }] }, L);
      k.box(x0 - 1, y + 6, z0 - 1, x1 + 1, y + 7, z1 + 1, L.verge);
      const t = hall(k, 2, x0, z0, x1, z1, y + 7, L, 5);
      horns(k, W / 2, t, [z0 + 1, z1 - 5], L.verge);
      path(k, W + 5, D / 2 - 2, 2, L.stone);
    },
    // A farmhouse under a great steep roof of straw, its gable to the road with rows of paper windows.
    n4(k, L, r) {
      const X = r.int(18, 22),
        D = 18,
        straw = L.wall == 3 ? 34 : 3,
        // Red walls under straw look like the north of Europe: there the walls are white and the woodwork is red.
        wood = L.wall == 33 ? { wall: 2, gable: 2, corner: 33, verge: 33, band: 33, lintel: 40 } : { corner: 40, verge: 40, gable: L.wall },
        G = { ...L, roof: straw, course: 40, ridge: 40, ...wood };
      F.mend(G), F.frames(G);
      const S = k.body({ x0: 0, z0: 0, x1: X, z1: D, V: 7, front: [{ type: 'sliding', u: 4, v: 0, over: true }, { type: 'side', u: 12, v: 1 }], back: [{ type: 'side', u: 5, v: 1 }, { type: 'side', u: 11, v: 1 }], left: [{ type: 'lattice', u: 4, v: 1 }, { type: 'side', u: X - 6, v: 1 }], right: [{ type: 'lattice', u: 4, v: 1 }, { type: 'side', u: X - 6, v: 1 }] }, G);
      const top = k.gable(0, [-2, D + 2], [-1, X + 1], 7, G);
      // A bay of paper windows high in each gable, and the saddles that hold the straw on the ridge.
      for (const s of [k.side(2, 1, X + 1, 0, 7), k.side(2, -1, -1, 0, 7)]) F.WINDOWS.bay.draw({ k, s, keep: keeper(k), L: G, u: D / 2 - 3, v: 1, w: 6 });
      for (let x = 2; x < X - 2; x += 3) k.side(2, 1, x + 1, D / 2 - 2, top - 1).tip(0, 0, 40);
      k.steps(S.front, 4, 4, L), k.canopy(S.front, 3, 4, 6, G, 'slab');
      path(k, X + 5, 5, 2, L.stone);
      for (const i of [0, 1]) k.prop(1882, X + 1, 0, 11 + i);
    },
  });

  // ==== houses of the desert =========================================================================================
  // One block of an adobe house: walls from y0 up to a flat roof at H, with a low wall and a coping round it and the ends
  // of the roof beams along the sides named in beams. o: openings by side, their tops 3 or more under H; skip: walls left
  // out; gap: { side: [from, to] } where the low wall is open (4 or more from the ends); clear: { side: [from, to] } where no beam ends stand out.
  // The low wall goes up a step at the corners, unless L.plain.
  const cube = (k, L, x0, z0, x1, z1, y0, H, o = {}) => {
    const S = k.sides(x0, z0, x1, z1, y0);
    for (const n in S) {
      const s = S[n],
        U = s.l == 2 ? z1 - z0 : x1 - x0,
        gap = o.gap?.[n] ?? [U + 1, U + 1],
        clear = o.clear?.[n] ?? [U, U],
        free = (u, w) => u + w <= gap[0] || u >= gap[1];
      if (!o.skip?.includes(n)) k.facade(s, U, H - 3, o[n] ?? [], L, { corners: [0, 0] });
      for (const [a, b, v] of [[0, min(gap[0], U), H - 3], [gap[0], gap[1], H - 4], [gap[1], U, H - 3]]) if (b - a >= 4) for (const u of run(a, b)) s.plate(u, v, L.wall);
      for (const [a, b] of [[-1, gap[0]], [gap[1], U + 1]]) if (b - a >= 4) s.shelf(a, H + 1, b - a, L.verge);
      if ((o.beams ?? ['front', 'left', 'right']).includes(n)) for (let u = 2; u < U - 1; u += 3) (u < clear[0] || u > clear[1]) && s.rodOut(u, H - 1, 1, 40);
      if (!L.plain) for (const u of [0, U - 4]) free(u, 4) && s.plate(u, H - 2, L.wall);
    }
    k.box(x0 + 1, y0 + H - 1, z0 + 1, x1 - 1, y0 + H, z1 - 1, L.roof == L.wall ? L.stone : L.roof);
    return S;
  };
  // Stairs a tile a step up along z beside a wall at x, 4 wide, from z on in direction dir up to h.
  const stairs = (k, x, z, dir, h, c) => {
    for (let i = 0; i < h; i++) {
      const n = h + 3 - i;
      k.box(x, i, dir > 0 ? z + i : z - i - n, x + 4, i + 1, dir > 0 ? z + i + n : z - i, c);
    }
  };
  // The second colour of striped cloth.
  const stripe = (c, L) => (c == 2 ? L.door : 2);
  // Cloth over four poles, or from a wall to two.
  const shade = (k, x0, z0, x1, z1, y, c, c2, wall = false) => {
    for (let z = z0; z < z1; z++) k.beam(0, 2, x0, y, z, x1 - x0, (z - z0) % 4 < 2 ? c : c2);
    for (const x of wall ? [x1 - 1] : [x0 + 1, x1 - 1]) for (const z of [z0 + 1, z1 - 1]) k.rod(1, x, 0, z, y, 40);
  };
  own('adobe', {
    // Round a yard: a gate with an arch in front, a hall behind, a side building, now and then a tower room on the hall.
    r1(k, L0, r) {
      const L = { ...L0, plain: r() < 0.4 },
        D = r.int(26, 29),
        X = r.int(25, 28),
        H = r.int(12, 14),
        G = D - 10, // how wide the piece with the gate is
        flip = r() < 0.5,
        [b0, b1] = flip ? [0, 11] : [D - 11, D],
        [g0, g1] = flip ? [10, D] : [0, G],
        arch = floor(G / 2) - 4,
        win = (type, us, v) => us.map((u) => ({ type, u, v }));
      cube(k, L, 0, 0, 12, D, 0, H, { front: [{ type: 'plank', u: flip ? D - 10 : 8, v: 0 }, ...win('grille', flip ? [D - 6, D - 13] : [4, 11], H - 8)], back: [...win('grille', [4, floor(D / 2) - 1, D - 6], H - 8)], left: win('grille', [4], H - 8), right: win('grille', [4], H - 8) });
      cube(k, L, 10, b0, X - 2, b1, 0, 8, { skip: ['back'], front: [{ type: 'lattice', u: 4, v: 1 }], left: win('shutters', [6], 1), right: win('shutters', [6], 1) });
      cube(k, L, X - 6, g0, X, g1, 0, 11, { front: [{ type: 'arch', u: arch, v: 0, h: 8, open: true }], beams: ['front'] });
      if (r() < 0.6) {
        const t = flip ? 1 : D - 12;
        cube(k, L, 1, t, 11, t + 11, H, 8, { front: win('shutters', [4], 1), back: win('grille', [4], 1), left: win('grille', [4], 1), right: win('grille', [4], 1), beams: ['front'] });
      }
      // A painted band round the arch, and the yard's outer wall.
      const s = k.side(2, 1, X, g0, 0),
        w = flip ? D - 1 : 0;
      for (const u of [arch - 2, arch + 9]) s.boardV(u, 0, 9, L.band);
      s.boardH(arch - 1, 8, 10, L.band);
      k.box(12, 0, w, X - 6, 6, w + 1, L.wall), k.beam(0, 2, 12, 6, w + (flip ? 1 : -1), X - 18, L.verge);
      shade(k, 13, flip ? D - 9 : 3, 19, flip ? D - 3 : 9, 7, L.leaf, stripe(L.leaf, L));
      path(k, X + 2, g0 + arch + 2, 1, L.stone);
    },
    // Block upon block: stairs outside lead through a gap in the low wall to the first roof and the door of the upper floor.
    r2(k, L0, r) {
      const L = { ...L0, plain: r() < 0.4 },
        D = r.int(28, 30),
        W = r.int(16, 18),
        flip = r() < 0.5,
        at = (u, w = 2) => (flip ? D - u - w : u),
        span = (a, b) => (flip ? [D - b, D - a] : [a, b]),
        z = D - 15; // where the stairs begin
      cube(k, L, 0, 0, W, D, 0, 8, { front: [{ type: 'grille', u: at(4), v: 1 }, { type: 'plank', u: at(9), v: 0, over: true }], back: [4, floor(D / 2) - 1, D - 6].map((u) => ({ type: 'grille', u, v: 1 })), left: [{ type: 'shutters', u: 7, v: 1 }], right: [{ type: 'shutters', u: 7, v: 1 }], gap: { front: span(z + 7, z + 11) }, clear: { front: span(z, D) } });
      stairs(k, W, flip ? 15 : z, flip ? -1 : 1, 8, L.stone == L.wall ? L.roof : L.stone);
      // With a third room on top the parapet round it stays low: its raised corners would touch that room's windows.
      const third = r() < 0.55,
        [u0, u1] = span(D - 17, D - 1);
      cube(k, third ? { ...L, plain: true } : L, 1, u0, W - 4, u1, 8, 8, { front: [{ type: 'plank', u: flip ? 4 : 10, v: 0 }, { type: 'shutters', u: flip ? 10 : 4, v: 1 }], back: [{ type: 'grille', u: 4, v: 1 }, { type: 'grille', u: 10, v: 1 }], left: [{ type: 'grille', u: floor(W / 2) - 4, v: 1 }], right: [{ type: 'grille', u: floor(W / 2) - 4, v: 1 }] });
      const [t0, t1] = span(D - 12, D - 2);
      if (third) cube(k, L, 2, t0, 12, t1, 16, 8, { front: [{ type: 'grille', u: 4, v: 1 }], back: [{ type: 'grille', u: 4, v: 1 }], left: [{ type: 'grille', u: 4, v: 1 }], right: [{ type: 'grille', u: 4, v: 1 }], beams: ['front'] });
      else {
        // Or a sun roof of cloth up there.
        const [q0, q1] = span(D - 15, D - 3);
        for (const x of [3, 10]) for (const e of [q0 + 1, q1 - 1]) k.rod(1, x, 16, e, 5, 40);
        for (let e = q0; e < q1; e++) k.beam(0, 2, 2, 21, e, 9, (e - q0) % 4 < 2 ? L.leaf : stripe(L.leaf, L));
      }
      k.canopy(k.sides(0, 0, W, D, 0).front, at(8, 4), 4, 4, { ...L, roof: L.leaf }, 'slab');
      for (const i of [0, 1, 2]) k.prop(1882, W + 1, 0, at(1 + i, 0));
    },
    // A shop under striped cloth, rooms over one half of it and a shaded roof over the other.
    r3(k, L0, r) {
      const L = { ...L0, plain: r() < 0.4 },
        D = r.int(26, 30),
        W = r.int(14, 16),
        flip = r() < 0.5,
        m = (u, w = 2) => (flip ? D - u - w : u),
        grille = (us, v = 1) => us.map((u) => ({ type: 'grille', u, v }));
      cube(k, L, 0, 0, W, D, 0, 9, { front: [{ type: 'shop', u: m(3, 6), v: 0, w: 6 }, { type: 'plank', u: m(12), v: 0 }, { type: 'shop', u: m(17, 6), v: 0, w: 6 }], back: grille([4, floor(D / 2) - 1, D - 6]), left: grille([6]), right: grille([6]) });
      const [u0, u1] = flip ? [1, 16] : [D - 16, D - 1],
        bay = r() < 0.5;
      cube(k, L, 1, u0, W - 2, u1, 9, bay ? 10 : 8, { front: bay ? [{ type: 'bay', u: 4, v: 1, w: 7 }] : [{ type: 'shutters', u: 3, v: 1 }, { type: 'shutters', u: 10, v: 1 }], back: grille([4, 9]), left: grille([5]), right: grille([5]) });
      const [p0, p1] = flip ? [D - 9, D - 1] : [1, 9];
      for (const x of [3, 11]) for (const z of [p0 + 1, p1 - 1]) k.rod(1, x, 9, z, 5, 40);
      for (const z of [p0 + 1, p1 - 1]) k.rod(0, 2, 14, z, 10, 40);
      for (let x = 2; x < 12; x += 2) k.beam(2, 1, x, 14, p0, 8, L.leaf);
      for (const z of [m(4, 0), m(5, 0), m(19, 0)]) k.prop(r.pick([1881, 1882]), W + 3, 0, z);
    },
    // Under a dome on a square block with windows, a lower room beside it with a small dome or a sun roof.
    r4(k, L0, r) {
      const L = { ...L0, plain: r() < 0.4 },
        flip = r() < 0.5,
        w = 20,
        side = r.pick([11, 12]),
        D = w + side - 1,
        H = r.pick([12, 13]),
        tall = () => [4, 14].map((u) => ({ type: 'slender', u, v: 1, h: H - 5 })),
        z0 = flip ? side - 1 : 0,
        c = L.leaf == 2 ? L.verge : L.leaf,
        [s0, s1] = flip ? [0, side] : [D - side, D],
        [x, z] = [w / 2, z0 + w / 2];
      cube(k, L, 0, z0, w, z0 + w, 0, H, { front: [{ type: 'double', u: 8, v: 0 }, ...tall()], back: tall(), [flip ? 'right' : 'left']: tall() });
      const lights = [{ type: 'grille', u: 6, v: 0 }];
      k.body({ x0: x - 7, z0: z - 7, x1: x + 7, z1: z + 7, y0: H, foot: false, V: 5, front: lights, back: lights, left: lights, right: lights, corners: { front: [0, 0], back: [0, 0], left: [0, 0], right: [0, 0] } }, L);
      k.box(x - 8, H + 5, z - 8, x + 8, H + 6, z + 8, L.verge);
      k.rod(1, x, dome(k, x, z, 12, H + 6, c) - 1, z, 5, 40);
      const mid = (s0 + s1) >> 1;
      cube(k, L, 2, s0, 16, s1, 0, 8, { skip: [flip ? 'right' : 'left'], front: [{ type: side > 11 ? 'lattice' : 'grille', u: 4, v: 1 }], back: [{ type: 'grille', u: 4, v: 1 }], [flip ? 'left' : 'right']: [{ type: 'grille', u: 4, v: 1 }, { type: 'grille', u: 9, v: 1 }] });
      if (r() < 0.6) k.box(4, 8, mid - 4, 14, 9, mid + 4, L.verge), k.rod(1, 9, dome(k, 9, mid, 8, 9, c) - 1, mid, 3, 40);
      else {
        for (const a of [4, 13]) for (const e of [s0 + 2, s1 - 2]) k.rod(1, a, 8, e, 5, 40);
        for (let e = s0 + 1; e < s1 - 1; e++) k.beam(0, 2, 3, 13, e, 11, (e - s0) % 4 < 2 ? c : stripe(c, L));
      }
      k.steps(k.side(2, 1, w, z0, 1), 6, 8, L, 1);
      path(k, w + 4, z0 + 8, 1, L.stone);
    },
  });

  // ==== houses of marble =============================================================================================
  // A window in a frame of boards under a small gable, for the better floor.
  F.WINDOWS.crowned = { w: 2, h: 4, draw(o) {
    F.WINDOWS.cased.draw(o), o.s.tip(o.u - 1, o.v + 4, o.L.lintel, 1);
  } };
  // Slender columns n of them from z0 to z1 (the low sides of the first and the last) at x, h high from y, with feet and
  // heads of crossed boards.
  const colonnade = (k, x, z0, z1, n, y, h, c, trim) => {
    for (let i = 0; i < n; i++) {
      const z = n > 1 ? z0 + round((i * (z1 - z0)) / (n - 1)) : z0;
      post(k, x, z, y, h, c), k.box(x - 1, y, z - 1, x + 3, y + 1, z + 3, trim), post(k, x + 1, z + 1, y, h, c), k.box(x - 1, y + h - 1, z - 1, x + 3, y + h, z + 3, trim);
    }
  };
  own('marble', {
    // A porch of columns under a pediment in the middle of a broad front.
    v1(k, L, r) {
      const W = 14,
        D = r.pick([30, 32, 34]),
        V = 9,
        m = D / 2,
        T = L.stone2;
      ring(k, -1, -1, W + 1, D + 1, 0, T), k.box(W + 1, 0, m - 9, W + 7, 1, m + 9, L.stone), k.steps(k.side(2, 1, W + 7, 0, 1), m - 6, 12, L, 1);
      const S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, trim: V, front: [{ type: 'side', u: 4, v: 2 }, { type: 'double', u: m - 2, v: 0 }, { type: 'side', u: D - 6, v: 2 }], back: [{ type: 'side', u: 5, v: 2 }, { type: 'side', u: m - 1, v: 2 }, { type: 'side', u: D - 7, v: 2 }], left: [{ type: 'side', u: 6, v: 2 }], right: [{ type: 'side', u: 6, v: 2 }] }, L);
      ring(k, -1, -1, W + 1, D + 1, V + 1, T, 8);
      lowRoof(k, [-1, D + 1], [-1, W + 1], V + 2, L, { l: 2 });
      colonnade(k, W + 4, m - 8, m + 6, 4, 1, V, L.wall, T);
      for (const u of [m - 8, m + 7]) S.front.boardV(u, 0, V, L.corner);
      k.box(W, V + 1, m - 10, W + 8, V + 2, m + 10, T);
      lowRoof(k, [W / 2, W + 8], [m - 10, m + 10], V + 2, L, { ends: [1], mark: 35 });
      for (const z of [m - 13, m + 9]) k.box(W + 3, 0, z, W + 7, 1, z + 4, T), k.box(W + 3, 1, z, W + 7, 3, z + 4, C.green);
    },
    // A hall behind a court with columns down both sides and water in the middle, a gate house in front.
    v2(k, L, r) {
      const W = 10,
        D = 30,
        X = r.int(26, 29),
        V = 9,
        T = L.stone2;
      k.body({ x0: 0, z0: 0, x1: W, z1: D, V, trim: V, corners: { front: [0, 0], left: [1, 0], right: [1, 0] }, front: [{ type: 'side', u: 8, v: 2 }, { type: 'double', u: 13, v: 0 }, { type: 'side', u: 20, v: 2 }], back: [{ type: 'side', u: 6, v: 2 }, { type: 'side', u: 14, v: 2 }, { type: 'side', u: 22, v: 2 }], left: [{ type: 'side', u: 4, v: 2 }], right: [{ type: 'side', u: 4, v: 2 }] }, L);
      ring(k, -1, -1, W + 1, D + 1, V + 1, T, 4);
      lowRoof(k, [-1, D + 1], [-1, W + 1], V + 2, L, { l: 2 });
      // The court: a floor, a room 5 deep along each side and the front under flat roofs with tiles on them, and columns that
      // carry their eaves.
      k.box(W, 0, 0, X, 1, D, L.stone);
      const U = X - W;
      for (const out of [-1, 1]) {
        const z = out < 0 ? 0 : D;
        k.facade(k.side(0, out, z, W, 1), U, 6, [{ type: 'side', u: 5, v: 1 }], L, { corners: [0, 1] });
        k.wall(k.side(0, -out, z - 5 * out, W, 1), U - 5, 6, [], L.wall);
        k.box(W, 7, out < 0 ? -1 : D - 7, X + 1, 8, out < 0 ? 7 : D + 1, T), k.box(W, 8, out < 0 ? 0 : D - 6, X, 9, out < 0 ? 6 : D, L.roof);
        for (const x of [W + 3, X - 9]) post(k, x, out < 0 ? 5 : D - 6, 1, 6, L.wall);
      }
      const S = k.side(2, 1, X, 0, 1),
        dw = (F.DOORS[F.FAMILIES[L.family]?.door] ?? F.DOORS.plank).w;
      k.facade(S, D, 6, [{ type: 'side', u: 4, v: 1 }, { type: 'door', u: 15 - dw / 2, v: 0, over: true }, { type: 'side', u: D - 6, v: 1 }], L);
      k.wall(k.side(2, -1, X - 5, 0, 1), D, 6, [], L.wall);
      k.box(X - 6, 7, -1, X + 1, 8, D + 1, T), k.box(X - 5, 8, 0, X, 9, D, L.roof);
      // The gate house: two columns, and a roof with a pediment to the road.
      k.steps(S, 11, 8, L, 1);
      for (const z of [10, 19]) post(k, X + 2, z, 0, 7, L.wall);
      k.box(X - 7, 7, 7, X + 5, 9, 23, T), lowRoof(k, [X - 6, X + 5], [7, 23], 9, L, { ends: [1], shut: true });
      // The water in a rim of stone.
      k.box(W + 3, 1, 10, X - 9, 2, 20, C.teal);
      for (const z of [10, 20]) k.rod(0, W + 3, 2, z, X - W - 12, T);
      for (const x of [W + 3, X - 9]) k.rod(2, x, 2, 10, 10, T);
    },
    // A town palace: an arch and a balcony in the middle, crowned windows above, a low roof far up.
    v3(k, L, r) {
      const W = 12,
        D = r.pick([28, 30, 32]),
        m = D / 2,
        T = L.stone2,
        low = 10,
        V = 9;
      ring(k, -1, -1, W + 1, D + 1, 0, T);
      const up = (us) => us.map((u) => ({ type: 'crowned', u, v: 1 })),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, y0: 1, foot: false, V: low, trim: low, front: [{ type: 'side', u: 4, v: 2 }, { type: 'arch', u: m - 4, v: 0, h: 8 }, { type: 'side', u: D - 6, v: 2 }], back: [{ type: 'side', u: 5, v: 2 }, { type: 'side', u: m - 1, v: 2 }, { type: 'side', u: D - 7, v: 2 }], left: [{ type: 'side', u: 5, v: 2 }], right: [{ type: 'side', u: 5, v: 2 }] }, L);
      k.box(-1, low + 1, -1, W + 1, low + 2, D + 1, T);
      k.body({ x0: 0, z0: 0, x1: W, z1: D, y0: low + 2, foot: false, V, trim: V, front: [{ type: 'crowned', u: 4, v: 1 }, { type: 'double', u: m - 2, v: 0 }, { type: 'crowned', u: D - 6, v: 1 }], back: up([5, m - 1, D - 7]), left: up([5]), right: up([5]) }, L);
      // The balcony over the arch, on two columns.
      k.box(W, low + 1, m - 5, W + 5, low + 2, m + 5, T), k.box(W + 1, 0, m - 6, W + 5, 1, m + 6, L.stone);
      for (const z of [m - 5, m + 4]) post(k, W + 3, z, 1, low, L.wall);
      const s = k.side(2, 1, W + 5, m - 5, low + 2);
      for (let u = 0; u <= 10; u += 2) s.rodV(u, 0, 2, T);
      for (const z of [m - 5, m + 5]) for (const x of [W + 1, W + 3]) k.rod(1, x, low + 2, z, 2, T);
      s.rodH(0, 2, 10, T);
      for (const z of [m - 5, m + 5]) k.rod(0, W, low + 4, z, 5, T);
      const y = low + 2 + V;
      k.box(-2, y, -2, W + 2, y + 1, D + 2, L.verge);
      for (const e of Object.values(k.sides(0, 0, W, D, y))) for (let u = 2; u < (e.l == 2 ? D : W) - 1; u += 2) e.rodV(u, -1, 1, 1);
      k.hipped(-2, -2, W + 2, D + 2, y + 1, L);
    },
    // A low house that ends at a square tower, open under its roof.
    v4(k, L, r) {
      const flip = r() < 0.5,
        W = 10,
        len = 18,
        w = 12,
        D = len + w,
        V = 8,
        H = r.int(22, 25), // the tower's top
        T = L.stone2,
        z0 = flip ? len : 0,
        [a, b] = flip ? [0, len] : [w, D],
        m = (u, n) => (flip ? len - u - n : u),
        end = flip ? 'left' : 'right';
      const S = k.body({ x0: 0, z0: a, x1: W, z1: b, V, trim: V, skip: [flip ? 'right' : 'left'], corners: { front: flip ? [1, 0] : [0, 1], back: flip ? [1, 0] : [0, 1] }, front: [{ type: 'double', u: m(4, 4), v: 0 }, { type: 'side', u: m(12, 2), v: 2 }], back: [{ type: 'side', u: 4, v: 2 }, { type: 'side', u: 12, v: 2 }], [end]: [{ type: 'side', u: 4, v: 2 }] }, L);
      k.steps(S.front, m(4, 4) - 1, 6, L, 1);
      ring(k, -1, flip ? -1 : w, W + 1, flip ? len : D + 1, V + 1, T, 4);
      lowRoof(k, flip ? [-1, len] : [w, D + 1], [-1, W + 1], V + 2, L, { l: 2, ends: [flip ? 0 : 1] });
      // The tower is as wide as the roof that ends at it, and its upper windows stand over that roof's ridge.
      const win = (...vs) => vs.map((v) => ({ type: 'side', u: 5, v })),
        top = H - 6;
      k.body({ x0: -1, z0, x1: W + 1, z1: z0 + w, V: H - 1, trim: H - 1, front: win(2, top), back: win(2, top), [flip ? 'left' : 'right']: win(top), [flip ? 'right' : 'left']: win(2, top), bands: { front: [9], back: [9], [flip ? 'right' : 'left']: [9] } }, L);
      k.box(-2, H, z0 - 1, W + 2, H + 1, z0 + w + 1, T);
      // The open room: columns round it under a pointed roof.
      for (const x of [-1, W]) for (const z of [0, 5, 11]) post(k, x, z0 + z, H + 1, 5, L.wall);
      for (const z of [z0, z0 + w - 1]) post(k, 4, z, H + 1, 5, L.wall);
      rail(k, -2, z0 - 1, W + 2, z0 + w + 1, H + 1, 1);
      k.box(-3, H + 6, z0 - 2, W + 3, H + 7, z0 + w + 2, L.verge);
      const t = k.hipped(-3, z0 - 2, W + 3, z0 + w + 2, H + 7, L);
      k.rod(1, W / 2, t - 1, z0 + w / 2, 5, 3);
      // A porch whose columns stand between the door and the window.
      for (const u of [1, 9, 15]) colonnade(k, W + 3, a + m(u, 2), 0, 1, 0, 7, L.wall, T);
      k.box(W, 7, a, W + 6, 8, b, T);
    },
  });

  // ==== aqueducts ====================================================================================================
  // n round arches 8 wide between piers 4 wide, along z from 0, X0..X1 deep: h is where they spring, 4 and top more is how
  // high the wall over them stands. gone(i): the arch i has fallen and only its first stones are left. tall(i): how high
  // the pier i is where nothing rests on it.
  const arcade = (k, P, { X0, X1, n, y, h, top, gone = () => false, tall = () => h, band = [] }) => {
    const all = (i) => i < 0 || i >= n || gone(i),
      Y = y + h;
    for (let i = 0; i <= n; i++) {
      const z = 12 * i,
        alone = all(i - 1) && all(i),
        t = alone ? tall(i) : h;
      if (t < 4) continue;
      k.box(X0, y, z, X1, y + t, z + 4, P.base);
      for (const v of [...band, h - 1]) if (v < t) for (const s of Object.values(k.sides(X0, z, X1, z + 4, y))) s.shelf(-1, v, s.l == 2 ? 6 : X1 - X0 + 2, P.trim);
      // Over the pier; where an arch beside it is gone its broken end goes up in steps.
      if (!alone) k.box(X0, Y, z, X1, Y + 4 + top, z + 4, P.base);
      const s = k.side(2, 1, X1, z, Y);
      if (!alone) for (let p = 0; p < X1 - X0; p++) i < n && all(i) && s.hollow(4, 0, P.base, 0, 1, -p), i > 0 && all(i - 1) && s.hollow(-4, 0, P.base, 1, 1, -p);
    }
    for (let i = 0; i < n; i++) {
      if (gone(i)) continue;
      const z = 12 * i + 4,
        s = k.side(2, 1, X1, z, Y),
        b = k.side(2, -1, X0, z, Y);
      for (let p = 0; p < X1 - X0; p++) s.hollow(0, 0, P.base, 0, 1, -p), s.hollow(4, 0, P.base, 1, 1, -p);
      if (top) k.box(X0, Y + 4, z, X1, Y + 4 + top, z + 8, P.base);
      if (top) for (const q of [s, b]) q.tip(2, 4, P.trim, 1, true);
    }
  };
  // The channel over the arches from z0 to z1: water between two walls with a coping.
  const channel = (k, P, X0, X1, z0, z1, y, { wet = true } = {}) => {
    k.box(X0 - 1, y, z0, X1 + 1, y + 1, z1, P.trim);
    for (const x of [X0, X1]) for (const v of [1, 2]) k.beam(2, 1, x, y + v, z0, z1 - z0, P.base);
    if (!wet) return;
    k.box(X0, y + 1, z0 + 1, X1, y + 2, z1 - 1, C.teal);
    for (const z of [z0 + 1, z1 - 1]) for (const v of [1, 2]) k.beam(0, 1, X0, y + v, z, X1 - X0, P.base);
  };
  kind('aqueduct', {
    // Two rows of arches, the upper one narrower and lower.
    a1(k, L, r) {
      const P = paint(L),
        n = 3,
        Z = 12 * n + 4,
        h = r.pick([9, 10, 12]),
        u = r.pick([5, 6]),
        end = r() < 0.5 ? 0 : n - 1,
        gone = (i) => !!L.ruin && i == end;
      for (let i = 0; i <= n; i++) k.box(-1, 0, 12 * i - 1, 7, 1, 12 * i + 5, L.stone);
      arcade(k, P, { X0: 0, X1: 6, n, y: 1, h, top: 1 });
      const y = 1 + h + 5;
      k.box(-1, y, -1, 7, y + 1, Z + 1, P.trim);
      arcade(k, P, { X0: 1, X1: 5, n, y: y + 1, h: u, top: 0, gone, tall: () => r.int(4, u) });
      const [z0, z1] = L.ruin ? (end ? [-1, 12 * end + 4] : [12, Z + 1]) : [-1, Z + 1];
      channel(k, P, 0, 6, z0, z1, y + u + 5, { wet: !L.ruin });
      if (L.ruin) rubble(k, r, [[9, end ? Z - 8 : 6], [-8, end ? Z - 14 : 10], [12, end ? Z - 16 : 14]], P.base);
    },
    // One row of tall arches on slim piers with sloping buttresses at their feet.
    a2(k, L, r) {
      const P = paint(L),
        n = 3,
        Z = 12 * n + 4,
        h = r.pick([18, 20, 22]),
        lost = r.int(0, 1) * (n - 1),
        gone = (i) => !!L.ruin && i == lost;
      for (let i = 0; i <= n; i++) {
        const z = 12 * i;
        k.box(-3, 0, z - 1, 9, 1, z + 5, L.stone);
        // Buttresses on both sides, their heads sloping back into the pier.
        for (const s of [k.side(2, 1, 6, z, 1), k.side(2, -1, 0, z, 1)]) s.box(0, 0, 0, 4, 6, 2, P.base), buttress(k, s, 0, 6, P.base);
      }
      arcade(k, P, { X0: 0, X1: 6, n, y: 1, h, top: 1, gone, band: [11], tall: () => r.int(9, h - 4) });
      const [z0, z1] = L.ruin ? (lost ? [-1, 12 * lost + 4] : [12, Z + 1]) : [-1, Z + 1];
      channel(k, P, 0, 6, z0, z1, h + 6, { wet: !L.ruin });
      if (L.ruin) rubble(k, r, [[10, lost ? Z - 9 : 5], [-10, lost ? Z - 10 : 6], [13, lost ? Z - 18 : 14]], P.base);
    },
    // The end of one: the arches run into a square water tower.
    a3(k, L, r) {
      const P = paint(L),
        n = 2,
        h = r.pick([10, 12]),
        w = 14,
        z0 = 12 * n + 2,
        y = h + 6,
        H = y + 6,
        G = { ...L, wall: P.base, corner: P.trim, lintel: P.trim, jamb: L.thick ? L.bar : P.trim },
        gone = (i) => !!L.ruin && i == 0;
      for (let i = 0; i <= n; i++) k.box(-1, 0, 12 * i - 1, 7, 1, 12 * i + 5, L.stone);
      arcade(k, P, { X0: 0, X1: 6, n, y: 1, h, top: 1, gone, tall: () => r.int(5, h - 2) });
      channel(k, P, 0, 6, L.ruin ? 12 : -1, z0 + 2, y, { wet: !L.ruin });
      const x0 = -4;
      ring(k, x0 - 1, z0 - 1, x0 + w + 1, z0 + w + 1, 0, L.stone);
      const up = (us, v) => us.map((u) => ({ type: L.ruin ? 'gap' : 'slender', u, v })),
        S = k.body({ x0, z0, x1: x0 + w, z1: z0 + w, y0: 1, V: H - 1, trim: H - 1, foot: false, front: [{ type: 'portal', u: 5, v: 0, h: 8 }, ...up([6], y - 6)], back: up([3, 9], y - 6), right: up([3, 9], y - 6) }, G);
      k.steps(S.front, 4, 6, L, 1);
      k.box(x0 - 1, H, z0 - 1, x0 + w + 1, H + 1, z0 + w + 1, P.trim);
      if (L.ruin) {
        k.box(x0, H + 1, z0, x0 + 5, H + 5, z0 + 4, P.base), k.box(x0, H + 1, z0 + 4, x0 + 4, H + 3, z0 + 10, P.base);
        rubble(k, r, [[10, 2], [-9, 6], [13, 12]], P.base);
        return;
      }
      for (const s of Object.values(k.sides(x0, z0, x0 + w, z0 + w, H))) for (let u = 2; u < w - 1; u += 2) s.rodV(u, -1, 1, P.base == 3 ? 3 : 1);
      lowRoof(k, [x0 - 1, x0 + w + 1], [z0 - 1, z0 + w + 1], H + 1, L, { gable: P.gable });
    },
  }, stony);

  // ==== obelisks =====================================================================================================
  // Signs down a wall between two boards: short bars, some whole, some half, some a dot, the same for the same seed.
  const signs = (s, r, u, v, n, c, p = 0) => {
    for (let i = 0; i < n; i++) {
      const m = r.int(0, 3);
      if (m < 3) s.rodH(u + (m == 2 ? 1 : 0), v + 2 * i, m ? 1 : 2, c, false, p);
      if (m == 3 || m == 1) s.rodV(u + 1, v + 2 * i - 1, 1, c, false, p);
    }
  };
  kind('obelisk', {
    // A needle that grows slimmer in three steps, signs on it, its tip gold.
    o1(k, L, r) {
      const P = paint(L),
        h = r.pick([12, 13, 14]),
        ink = P.base != 2 ? 40 : P.trim == 3 ? 3 : 1,
        n = floor(h / 2);
      steps(k, -6, -6, 6, 6, 3, L.stone, 1);
      ring(k, -6, -6, 6, 6, 3, P.trim), k.box(-5, 3, -5, 5, 8, 5, P.trim), k.box(-6, 8, -6, 6, 9, 6, P.trim);
      const y = 9,
        y1 = y + h,
        y2 = y1 + h,
        three = (S, u, v, m) => Object.values(S).forEach((s) => signs(s, r, u, v, m, ink));
      k.box(-5, y, -5, 5, y1, 5, P.base), three(k.sides(-5, -5, 5, 5, y), 4, 1, n);
      if (L.ruin) {
        // Broken off, the rest of it on the ground.
        k.box(-5, y1, -5, 5, y1 + 4, 1, P.base), k.box(-5, y1 + 4, -5, 1, y1 + 7, 1, P.base), k.box(-5, y1, 1, 1, y1 + 2, 5, P.base);
        const z = r() < 0.5 ? 12 : -20;
        k.box(-8, 0, z, 6, 7, z + 8, P.base), k.box(6, 0, z + 1, 14, 5, z + 6, P.base);
        rubble(k, r, [[-15, z], [9, z > 0 ? 4 : -9]], P.base);
        return;
      }
      // The next length is as wide with its corners cut, the last one is 8 wide.
      const mid = k.sides(-5, -5, 5, 5, y1);
      for (const s of Object.values(mid)) s.box(1, 0, -1, 9, h, 0, P.base);
      three(mid, 4, 1, n);
      k.box(-4, y1, -4, 4, y2 + h, 4, P.base), three(k.sides(-4, -4, 4, 4, y2), 3, 1, n - 1);
      k.box(-4, y2 + h, -4, 4, y2 + h + 1, 4, 35), k.hip(-4, -4, 4, 4, y2 + h + 1, 35);
    },
    // A broad slab with a round top: columns of signs in one deep field, a gold sun over them, a low altar in front.
    o2(k, L, r) {
      const P = paint(L),
        h = L.ruin ? 9 : r.int(14, 20),
        edge = L.ruin ? h - 1 : h, // how high the boards on its edges go
        ink = P.base == 2 ? 1 : 40;
      steps(k, -4, -7, 4, 7, 2, L.stone, 2), k.box(-3, 2, -6, 3, 3, 6, P.trim);
      const y = 3,
        F2 = [k.side(2, 1, 2, -5, y), k.side(2, -1, -2, -5, y)];
      for (const s of F2) {
        k.wall(s, 10, h, [[2, 8, 2, h - 2]], P.base);
        for (const u of run(2, 8)) for (const v of run(2, h - 2)) s.plate(u, v, P.base, -1);
        for (const u of [0, 9]) s.boardV(u, 0, edge, P.trim);
        for (const u of [2, 5]) signs(s, r, u + (u > 2 ? 1 : 0), 3, floor((h - 5) / 2), ink, -1);
      }
      for (const o of [-1, 1]) for (const u of [0, 3]) k.side(0, o, 5 * o, -2, y).boardV(u, 0, edge, P.trim);
      const t = y + h;
      if (L.ruin) {
        k.box(-2, t, -5, 2, t + 4, 0, P.base), k.box(-2, t, 0, 2, t + 2, 4, P.base);
        k.box(8, 0, -5, 16, 4, 3, P.base);
        rubble(k, r, [[-11, 2], [7, 7]], P.base);
        return;
      }
      k.box(-3, t, -6, 3, t + 1, 6, P.trim);
      for (const out of [1, -1]) {
        const s = k.side(2, out, 2 * out, -5, t + 1);
        for (const p of [0, -1]) for (const a of [0, 1]) s.arc(1 + 4 * a, 0, p ? P.base : 35, 1 - a, 0, p);
        for (const u of [3, 5, 7]) s.rodV(u, 0, u == 5 ? 3 : 2, 40);
      }
      k.box(7, 0, -2, 11, 1, 2, P.base), k.box(7, 1, -2, 11, 2, 2, P.trim);
    },
    // A round column with a band that winds up it, and a gold flame on its head.
    o3(k, L, r) {
      const P = paint(L),
        h = L.ruin ? r.int(12, 16) : r.pick([22, 24, 26]),
        G = { ...L, wall: P.base, corner: P.trim, lintel: P.trim, jamb: L.thick ? L.bar : P.trim };
      steps(k, -6, -6, 6, 6, 2, L.stone, 2);
      const S = k.body({ x0: -5, z0: -5, x1: 5, z1: 5, y0: 2, foot: false, V: 8, trim: 8, front: [{ type: 'portal', u: 3, v: 0, h: 6 }] }, G);
      for (const n of ['left', 'right', 'back']) for (const v of [2, 5]) S[n].rodH(2, v, 6, P.base == 3 ? 40 : 1), S[n].rodV(v == 2 ? 2 : 8, 2, 3, P.base == 3 ? 40 : 1);
      k.box(-6, 10, -6, 6, 11, 6, P.trim), k.box(-5, 11, -5, 5, 12, 5, P.base);
      const quarter = (a, b) => solid('BlockOuterCorner', [4, 1, 4], [[1 - a, 0, 1 - b], [a, 0, 1 - b], [1 - a, 0, b]], [[a, 0, b]]),
        turn = [[1, 1], [0, 1], [0, 0], [1, 0]];
      for (let v = 0; v < h; v++) turn.forEach(([a, b], i) => {
        if (L.ruin && v > h - 5 && (i + 1) % 4 < v - h + 5) return;
        k.put(quarter(a, b), a ? 0 : -4, 12 + v, b ? 0 : -4, (v + 8 - i) % 4 < 1 ? P.trim : P.base);
      });
      const T = 12 + h;
      if (L.ruin) {
        drum(k, 0, 9, -8, 8, P.base), drum(k, 2, -14, -3, 6, P.base);
        rubble(k, r, [[10, 4], [-3, 11]], P.base);
        return;
      }
      k.disc(0, 0, 12, T, P.trim, true), k.box(-6, T + 1, -6, 6, T + 2, 6, P.base);
      rail(k, -6, -6, 6, 6, T + 2, P.base == 3 ? 3 : 1);
      k.box(-2, T + 2, -2, 2, T + 6, 2, P.base), k.box(-3, T + 6, -3, 3, T + 7, 3, P.trim);
      k.hip(-4, -4, 4, 4, T + 7, 35), k.rod(1, 0, T + 8, 0, 4, 3);
    },
  }, stony);

  // ==== pyramids =====================================================================================================
  // One step of a pyramid: four walls from y to y + h, a floor w wide round the next step and a rim a tile out. lost():
  // whether a piece of the rim is gone; stairs: the sides with a flight of stairs in the middle.
  const tier = (k, x0, z0, x1, z1, y, h, P, w = 8, lost = () => false, stairs = ['front']) => {
    for (const s of Object.values(k.sides(x0, z0, x1, z1, y))) {
      const U = s.l == 2 ? z1 - z0 : x1 - x0;
      for (const v of run(0, h - 1)) for (const u of run(0, U)) s.plate(u, v, P.base);
    }
    ring(k, x0, z0, x1, z1, y + h - 1, P.base, w);
    const S = k.sides(x0, z0, x1, z1, y);
    for (const n in S) {
      const U = S[n].l == 2 ? z1 - z0 : x1 - x0;
      for (const u of stairs.includes(n) ? [...run(-1, U / 2 - 5), ...run(U / 2 + 5, U + 1)] : run(-1, U + 1)) if (!lost()) S[n].shelf(u, h, 4, P.trim);
    }
  };
  // Straight stairs up a side, a step a tile: from p0 out at the foot to the top at v = n; walls with a slope down their
  // edges on both sides. u..u + w: where they are; n: a multiple of 4.
  const flight = (k, s, u, w, p0, n, c, edge) => {
    for (let i = 0; i < n; i++) s.box(u, i, p0 - i - 4, u + w, i + 1, p0 - i, c);
    for (const e of [u - 2, u + w]) for (const v of run(0, n)) {
      const q = p0 - v - 4;
      // Four tiles of the slope, 2 wide, and what is under it.
      for (const d of [0, 1]) k.put(solid('HalfBlock', s.l == 2 ? [4, 4, 1] : [1, 4, 4], ramp(s, 1), ramp(s, 0)), ...s.at(s.back(q + 4, 4), v, e + d), edge);
      if (v) s.box(e, 0, q, e + 2, v, q + 4, edge);
    }
  };
  // Green that has grown over a ruin: hedges in odd places.
  const moss = (k, r, spots) => { for (const [x, y, z] of spots) if (r() < 0.6) k.box(x, y, z, x + 4, y + 1, z + 4, C.green); };
  kind('pyramid', {
    // Steps with rims and a stair up the front to a house of the gods with a comb on its roof.
    y1(k, L, r) {
      const P = paint(L),
        n = 4,
        top = 8, // half of the top's width
        R = top + 4 * (n - 1),
        lost = () => L.ruin && r() < 0.3,
        flights = r() < 0.5 ? ['front', 'left', 'right'] : ['front'];
      k.box(-R - 1, 0, -R - 1, R + 1, 1, R + 1, L.stone);
      for (let i = 0; i < n; i++) {
        const a = R - 4 * i;
        tier(k, -a, -a, a, a, 1 + 4 * i, 4, P, i == n - 1 ? 99 : 8, lost, flights);
      }
      const y = 1 + 4 * n,
        S = k.sides(-R, -R, R, R, 1);
      for (const e of flights) flight(k, S[e], R - 4, 8, 4, 4 * n, P.base, P.trim);
      // The house on top.
      const G = { ...L, wall: P.base, corner: P.trim, lintel: P.trim, jamb: L.thick ? L.bar : P.trim },
        T = k.body({ x0: -6, z0: -6, x1: 4, z1: 6, y0: y, V: L.ruin ? 6 : 8, trim: L.ruin ? 5 : 8, front: [{ type: 'portal', u: 4, v: 0, h: 5 }] }, G);
      if (L.ruin) {
        k.box(-6, y + 7, -6, -2, y + 10, 0, P.base), k.box(-6, y + 7, 0, -2, y + 8, 4, P.base);
        rubble(k, r, [[R + 6, 6], [R + 3, -R + 3], [-R - 9, 4]], P.base);
        moss(k, r, [[R - 4, 5, -R + 3], [R - 8, 9, 8], [-R, 5, 2], [-R + 4, 9, -6], [R - 4, 5, 8]]);
        return;
      }
      for (const e of ['left', 'right', 'back']) for (const u of e == 'back' ? [3, 4, 7, 8] : [4, 5]) T[e].boardV(u, 0, 8, P.trim);
      k.box(-7, y + 9, -7, 5, y + 10, 7, P.trim), k.box(-6, y + 10, -6, 4, y + 12, 6, L.roof), k.box(-7, y + 12, -7, 5, y + 13, 7, P.trim);
      // The comb: a wall on the roof, a course of openings in it.
      k.box(-3, y + 13, -6, -1, y + 17, 6, P.base), k.box(-3, y + 17, -4, -1, y + 21, 4, P.base);
      for (const [o, x] of [[1, -1], [-1, -3]]) for (const [z, v] of [[-5, 0], [-2, 0], [1, 0], [-2, 4]]) k.side(2, o, x, z, y + 13 + v).shelf(0, 1, 4, P.trim), k.side(2, o, x, z, y + 13 + v).shelf(0, 3, 4, P.trim);
      k.box(-4, y + 21, -5, 0, y + 22, 5, P.trim);
    },
    // Smooth from far: a course a tile, up to a cap that still has its skin and a gold tip; a gate between two pillars in front.
    y2(k, L, r) {
      const P = paint(L),
        R = r.pick([18, 19, 20]),
        skin = L.ruin ? 0 : 8,
        n = R - (L.ruin ? 5 : skin);
      for (let i = 0; i < n; i++) {
        const a = R - i,
          c = i % 5 == 4 ? P.trim : P.base;
        ring(k, -a, -a, a, a, i, L.ruin ? P.base : c, i == n - 1 ? 99 : 4);
      }
      if (L.ruin) {
        // The tip has come down, and lies in blocks on the steps.
        k.box(-4, n, -5, 2, n + 1, 3, P.base), k.box(-3, n + 1, -3, 1, n + 2, 2, P.base);
        rubble(k, r, [[R + 3, 11], [R + 3, -15], [-R - 8, 0], [-6, R + 3]], P.base);
      } else {
        for (let i = 0; i < 2; i++) ring(k, -skin - 1 + i, -skin - 1 + i, skin + 1 - i, skin + 1 - i, n + i, P.trim, 4);
        for (let i = 2; i < skin - 3; i++) k.box(-skin - 1 + i, n + i, -skin - 1 + i, skin + 1 - i, n + i + 1, skin + 1 - i, P.trim);
        k.box(-4, n + 5, -4, 4, n + 6, 4, 35), k.hip(-4, -4, 4, 4, n + 6, 35);
      }
      // The way in: a gate of great stones on the front.
      const x = R + 2;
      k.box(R - 6, 0, -5, x, 6, -2, P.base), k.box(R - 6, 0, 2, x, 6, 5, P.base), k.box(R - 6, 6, -6, x + 1, 7, 6, P.trim);
      k.side(2, 1, x - 1, -2, 0).plate(0, 0, C.black), k.side(2, 1, x - 1, -2, 2).plate(0, 0, C.black);
      k.side(2, 1, x + 1, -2, 7).tip(0, 0, P.trim);
      for (const z of [-9, 5]) k.box(x + 3, 0, z, x + 7, 1, z + 4, P.trim), k.box(x + 3, 1, z, x + 7, L.ruin && z > 0 ? 3 : 8, z + 4, P.base), L.ruin || (k.box(x + 2, 8, z - 1, x + 8, 9, z + 5, P.trim), k.box(x + 3, 9, z, x + 7, 10, z + 4, 35));
    },
    // Three great steps with ribbed walls and one long stair up the front to a temple of coloured tiles.
    y3(k, L, r) {
      const P = paint(L),
        A = [18, 10, 6], // half of each step's depth
        W = [20, 15, 11], // and of its width
        H = [8, 8, 4],
        glaze = [38, 37, 36].find((c) => F.far(c, P.base) > 20) ?? 38,
        lost = () => L.ruin && r() < 0.3;
      let y = 0;
      const ys = H.map((h, i) => {
        const a = A[i],
          b = W[i],
          y0 = y;
        tier(k, -a, -b, a, b, y, h, P, i == 2 ? 99 : 8, lost);
        for (const s of Object.values(k.sides(-a, -b, a, b, y))) {
          const U = s.l == 2 ? 2 * b : 2 * a;
          for (let u = 1; u < U - 1; u += 4) if ((s.out > 0 && s.l == 2 && abs(u + 1 - U / 2) < 7) || lost()) continue; else s.boardV(u, 0, h - 1, P.trim), s.boardV(u + 1, 0, h - 1, P.trim);
        }
        y += h;
        return y0;
      });
      // The stairs, all in one line.
      H.forEach((h, i) => flight(k, k.side(2, 1, A[i], -4, ys[i]), 0, 8, h, h, P.base, P.trim));
      // The temple on top, glazed.
      const G = { ...L, wall: L.ruin ? P.base : glaze, corner: P.trim, lintel: P.trim, jamb: L.thick ? L.bar : P.trim },
        V = L.ruin ? 6 : 8;
      k.body({ x0: -5, z0: -7, x1: 3, z1: 7, y0: y, V, trim: L.ruin ? V - 1 : V, front: [{ type: 'portal', u: 5, v: 0, h: 5 }], ...(L.ruin ? {} : { back: [3, 9].map((u) => ({ type: 'slender', u, v: 1, h: 6 })), left: [{ type: 'slender', u: 3, v: 1, h: 6 }], right: [{ type: 'slender', u: 3, v: 1, h: 6 }] }) }, G);
      if (L.ruin) {
        k.box(-5, y + 7, -7, -1, y + 10, -1, P.base);
        rubble(k, r, [[21, 10], [22, -14], [-26, 2]], P.base);
        moss(k, r, [[11, 8, 10], [-17, 8, -8], [-10, 16, 11], [12, 8, -16]]);
        return;
      }
      k.box(-6, y + 9, -8, 4, y + 10, 8, P.trim);
      for (const e of Object.values(k.sides(-6, -8, 4, 8, y + 10))) for (let u = 0; u + 4 <= (e.l == 2 ? 16 : 10); u += e.l == 2 ? 4 : 6) e.tip(u, 0, P.trim);
    },
  }, stony);

  // ==== ships and boats ==============================================================================================
  // Bow along +x, the middle of the hull at z = 0, the water at layer 0.
  // The wood of the hull, its trim, the band along it and the sails.
  const NAVY = [
    { hull: 40, low: 32, trim: 3, band: 33, sail: 2 },
    { hull: 38, low: 40, trim: 2, band: 35, sail: 2 },
    { hull: 33, low: 40, trim: 2, band: 40, sail: 3 },
    { hull: 3, low: 40, trim: 40, band: 36, sail: 33 },
    { hull: 36, low: 40, trim: 2, band: 3, sail: 2 },
    { hull: 2, low: 38, trim: 40, band: 33, sail: 33 },
  ];
  const afloat = (look, r) => {
    const L = F.style(look, r, 'house'),
      N = { ...r.pick(NAVY) };
    if (!look.dressed) (N.hull = asked(look, 'wall', N.hull)), (N.sail = asked(look, 'roof', N.sail));
    return { ...L, ...N, wall: N.trim == 2 ? 3 : 2, glass: 38 };
  };
  // A hull 4 high from y, w wide (even), its sides straight from x0 to x1, then a bow that narrows two in four on each side
  // to a stem. stern: the same behind.
  const hull = (k, x0, x1, w, y, c, { stern = false } = {}) => {
    k.box(x0, y, -w / 2, x1, y + 4, w / 2, c);
    for (const dir of stern ? [1, -1] : [1]) for (let half = w / 2, i = 0; half > 0; half -= 2, i++) {
      const x = dir > 0 ? x1 + 4 * i : x0 - 4 * i - 4,
        far = dir > 0 ? 1 : 0;
      if (half == 1) {
        // An odd half ends in a stem.
        for (const z of [-1, 0]) k.beam(1, 2, dir > 0 ? x : x + 4, y, z, 4, c);
        break;
      }
      if (half > 2) k.box(x, y, 2 - half, x + 4, y + 4, half - 2, c);
      for (const e of [0, 1]) k.put(solid('BlockSlopedUp', [4, 4, 2], [[1 - far, 0, e], [0, 0, 1 - e], [1, 0, 1 - e]], [[far, 0, e], [far, 1, e]]), x, y, e ? half - 2 : -half, c);
    }
  };
  // How far a bow of a hull w wide reaches.
  const reach = (w) => 4 * floor(w / 4);
  // Boards along both sides of a hull at the heights vs, a tile past the edge where it bends in. from: where they begin,
  // seen from x0: 1 short of a flat stern, 0 where a board across the stern meets them, -1 where the stern bends in too.
  const strakes = (k, x0, x1, w, vs, c, from = 1) => { for (const z of [-w / 2, w / 2]) for (const v of vs) k.beam(0, 1, x0 + from, v, z, x1 - x0 + 1 - from, c); };
  // A square sail that swells to the bow: w wide (a multiple of 4), its foot at y, rows of 4 below the yard.
  const sail = (k, x, y, w, L, { h = 8, stripe = null } = {}) => {
    for (let z = -w / 2, i = 0; z < w / 2; z += 4, i++) {
      const c = stripe && i % 2 ? stripe : L.sail;
      k.put(solid('BlockSlopedUp', [2, 4, 4], [[0, 1, 0], [1, 1, 0], [0, 0, 0]], [[1, 0, 0]]), x, y, z, c);
      k.put(solid('BlockSlopedUp', [2, 4, 4], [[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[1, 1, 0]]), x, y + h - 4, z, c);
      if (h > 8) k.box(x, y + 4, z, x + 2, y + h - 4, z + 4, c);
    }
    k.rod(2, x + 1, y + h, -w / 2 - 1, w + 2, 40);
  };
  // Two boards under the foot, at y, of a sail in the ship's own plane: a boom or a gaff.
  const boom = (k, x0, x1, y) => { for (const z of [0, 1]) k.beam(0, 1, x0, y - 1, z, x1 - x0, 40); };
  // A sail like a triangle in that plane with a boom at its foot: straight up at x, h high (a multiple of 4), falling away
  // to the bow (dir 1) or the stern (-1). It hangs a tile off its mast; the boom reaches it.
  const jib = (k, x, y, h, dir, c) => {
    const s = k.side(0, 1, 1, x, y);
    dir > 0 ? boom(k, x - 1, x + h, y) : boom(k, x - h - 1, x + 1, y);
    for (let v = 0; v < h; v += 4) {
      for (let u = 0; u < h - v - 4; u += 4) s.plate(dir > 0 ? u : -u - 4, v, c);
      s.half(dir > 0 ? h - v - 4 : v - h, v, c, dir > 0 ? 0 : 1);
    }
  };
  // A mast from x - 1 to x, in line with those sails.
  const mast = (k, x, y, h, c = 40) => {
    // Its head is closed by a short board across.
    post(k, x - 1, 0, y, h, c), k.beam(0, 2, x - 2, y + h, 0, 4, c);
  };
  // A pointed flag at the top of a rod, flying to the stern.
  const flag = (k, x, y, c) => { k.rod(1, x, y + 1, 0, 6, 40), k.side(0, 1, 1, x - 4, y + 2).half(0, 0, c, 1, 1); };
  // A spar over the bow, as thick as a mast; bow: where the hull under it ends.
  const spar = (k, x0, x1, y, bow) => {
    for (const z of [0, 1]) k.beam(0, 1, x0, y, z, x1 - x0, 40);
    k.beam(0, 2, bow + 1, y, 0, x1 - bow - 1, 40);
  };
  kind('ship', {
    // Three masts with square sails, a high stern with a gallery of windows.
    s1(k, L, r) {
      const w = 10,
        X = 24;
      hull(k, 1, X - 2, w - 2, 0, L.low), hull(k, 0, X, w, 3, L.hull);
      const B = X + 2 + reach(w);
      // The raised ends, the deck between them and the bands along the sides.
      hull(k, X - 2, X + 2, w - 2, 7, L.hull);
      k.box(-1, 6, -w / 2, 9, 12, w / 2, L.hull), k.box(-2, 12, -w / 2 - 1, 9, 13, w / 2 + 1, L.trim);
      k.box(9, 7, -w / 2, X - 2, 8, w / 2, 3);
      strakes(k, 9, X - 2, w, [7, 8], L.trim, 0), strakes(k, 0, X, w, [4], L.band);
      for (const z of [-1, 1]) {
        const s = k.side(0, z, (z * w) / 2, -1, 8);
        for (const u of [2, 6]) s.boardV(u, 0, 4, L.glass), s.boardV(u + 1, 0, 4, L.glass);
        for (let x = 11; x < X - 2; x += 4) k.rod(2, x, 6, z > 0 ? w / 2 : -w / 2 - 1, 1, 3);
      }
      // The stern: two rows of lights between shelves.
      const s = k.side(2, -1, -1, -w / 2, 7);
      for (const v of [0, 3]) s.shelf(0, v, w, L.trim);
      for (const u of [1, 3, 5, 7]) s.boardV(u + (u > 4 ? 1 : 0), 0, 4, L.glass);
      s.shelf(-1, 4, w + 2, L.trim);
      rail(k, -2, -w / 2 - 1, 9, w / 2 + 1, 13, 40);
      for (const z of [-3, 3]) k.rod(1, -1, 13, z, 4, 3);
      // Masts, sails and flags.
      const [a, b, c] = [4, 14, X];
      mast(k, a, 13, 13), mast(k, b, 8, 28), mast(k, c, 10, 22);
      sail(k, b, 10, 16, L, { h: 12 }), sail(k, b, 24, 12, L), sail(k, c, 14, 12, L), sail(k, c, 23, 8, L);
      jib(k, a - 2, 16, 8, -1, L.sail);
      flag(k, a, 25, L.band), flag(k, b, 35, L.band), flag(k, c, 31, L.band);
      // The spar over the bow and the small sail on it.
      spar(k, X + 3, B + 7, 9, B), jib(k, X + 5, 10, 8, 1, L.sail);
    },
    // Two masts with tall sails along the ship, a low sharp hull.
    s2(k, L, r) {
      const w = 8,
        X = 26;
      hull(k, 2, X, w - 2, 0, L.low), hull(k, 0, X, w, 2, L.hull);
      const B = X + reach(w);
      k.box(1, 6, -w / 2 + 1, X, 7, w / 2 - 1, 3);
      strakes(k, 0, X, w, [5, 6], L.trim, 0), strakes(k, 0, X, w, [3], L.band);
      const s = k.side(2, -1, 0, -w / 2, 2);
      s.boardH(1, 1, w - 2, L.glass);
      for (const v of [3, 4]) s.boardH(0, v, w, L.trim);
      // Two cabins with lights in their sides.
      for (const [x0, x1] of [[4, 10], [15, 21]]) {
        k.box(x0, 7, -2, x1, 9, 2, L.wall), k.box(x0 - 1, 9, -3, x1 + 1, 10, 3, L.trim);
        for (const z of [-1, 1]) k.beam(0, 1, x0 + 1, 7, 2 * z, 4, L.glass);
      }
      for (const [x, h] of [[13, 30], [24, 26]]) {
        mast(k, x, 7, h);
        // Boom and gaff with the sail between them, the sail over it.
        const H = h - 14,
          t = k.side(0, 1, 1, x - 10, 11);
        for (const v of run(0, H)) for (const u of [0, 4]) t.plate(u, v, L.sail);
        boom(k, x - 11, x - 1, 11), jib(k, x - 2, 11 + H, 8, -1, L.sail);
        flag(k, x, 7 + h - 1, L.band);
      }
      spar(k, X + 1, B + 6, 6, B), jib(k, X - 1, 8, 12, 1, L.sail);
    },
    // A round trader: one mast with a great striped sail, a high castle with a striped tent at the stern, a small pointed
    // deck over the bow.
    s3(k, L, r) {
      const w = 12,
        X = r.int(17, 20);
      hull(k, 1, X, w - 2, 0, L.low), hull(k, 0, X, w, 3, L.hull), hull(k, X + 2, X + 6, w - 4, 7, L.hull);
      const B = X + 6 + reach(w - 4);
      k.box(9, 7, -w / 2, X + 2, 8, w / 2, 3);
      strakes(k, 9, X, w, [7, 8], L.trim, 0), strakes(k, 0, X, w, [4, 6], L.band);
      // The castle: lights along its sides and at the back, a deck with teeth, the tent on it.
      k.box(-1, 7, -w / 2, 9, 13, w / 2, L.hull), k.box(-2, 13, -w / 2 - 1, 10, 14, w / 2 + 1, L.trim);
      for (const z of [-1, 1]) for (const u of [1, 4, 7]) k.side(0, z, (z * w) / 2, -1, 8).boardV(u, 0, 4, L.glass);
      const s = k.side(2, -1, -1, -w / 2, 7);
      for (const v of [1, 5]) s.shelf(0, v, w, L.trim);
      for (const u of [1, 3, 5, 6, 8, 10]) s.boardV(u, 1, 4, L.glass);
      for (const e of Object.values(k.sides(-2, -w / 2 - 1, 10, w / 2 + 1, 14))) {
        const U = e.l == 2 ? w + 2 : 12;
        e.boardH(0, 0, U, L.trim);
        for (let u = 1; u < U; u += 2) e.rodV(u, 1, 1, 40);
      }
      for (let p = 0; p < 8; p++) {
        const e = k.side(2, 1, p, -4, 14),
          c = p % 4 < 2 ? L.band : L.sail;
        e.arc(0, 0, c, 1, 0), e.arc(4, 0, c, 0, 0);
      }
      const m = 13;
      mast(k, m, 8, 28);
      sail(k, m, 14, 16, L, { h: 16, stripe: L.band });
      k.box(m - 2, 33, -2, m + 2, 35, 2, L.trim), flag(k, m, 35, L.band);
      spar(k, X + 8, B + 6, 9, B);
    },
    // A long low ship of the north: a dragon at the bow, shields along the sides, oars and one sail.
    s4(k, L, r) {
      const w = 8,
        X = r.pick([20, 24]);
      hull(k, 0, X, w - 2, 0, L.low, { stern: true }), hull(k, 0, X, w, 2, L.hull, { stern: true });
      k.box(-2, 6, -2, X + 2, 7, 2, 3);
      strakes(k, 0, X, w, [5, 6], L.trim, -1);
      for (const z of [-1, 1]) for (let x = 0, i = 0; x < X; x += 4, i++) {
        const s = k.side(0, z, (z * w) / 2, 0, 0),
          c = i % 2 ? L.sail == 2 ? 33 : 2 : L.band;
        s.tip(x, 5, c, 1), s.tip(x, 3, c, 1, true);
        k.rod(2, x + 2, 2, z > 0 ? w / 2 : -w / 2 - 6, 6, 40);
      }
      // The neck leans out over the bow, then stands up to a head with a mane and a horn; the tail does the same without a head.
      const a = X + 2;
      for (const p of [0, 1]) {
        const s = k.side(0, 1, p, 0, 6);
        s.half(a, 0, L.hull, 1), s.half(a + 4, 0, L.hull, 0, 1), s.plate(a + 4, 4, L.hull), s.half(a, 4, L.band, 1);
        s.half(a + 8, 4, L.trim, 0), s.half(a + 4, 8, L.band, 0);
        s.half(-6, 0, L.hull, 0), s.half(-10, 0, L.hull, 1, 1), s.plate(-10, 4, L.hull), s.half(-6, 4, L.band, 0), s.half(-10, 8, L.band, 0);
      }
      k.rod(2, a + 9, 12, -2, 4, 40);
      const m = X / 2 - 1;
      mast(k, m, 7, 20);
      sail(k, m, 11, 16, L, { h: 12, stripe: L.sail == 33 ? 2 : 33 });
      flag(k, m, 26, L.band);
    },
  }, afloat, { gives: { afloat: true }, likely: (L) => (F.lookName(L) == 'alpine' ? ['s4', 's4', 's3'] : null) });

  kind('boat', {
    // A fishing boat: a wheelhouse, a mast with a boom, nets on the deck.
    b1(k, L, r) {
      const w = 8,
        X = 12;
      hull(k, 1, X, w - 2, 0, L.low), hull(k, 0, X, w, 1, L.hull);
      k.box(1, 5, -3, X, 6, 3, 3);
      strakes(k, 0, X, w, [4, 5], L.trim, 0), strakes(k, 0, X, w, [2], L.band);
      k.side(2, -1, 0, -w / 2, 4).boardH(0, 0, w, L.trim), k.side(2, -1, 0, -w / 2, 4).boardH(0, 1, w, L.trim);
      const c = L.wall,
        S = k.sides(5, -3, 11, 3, 6);
      k.box(5, 6, -3, 11, 11, 3, c);
      for (const n in S) S[n].boardH(1, 2, 4, L.glass), S[n].boardH(1, 3, 4, L.glass), S[n].boardV(0, 0, 5, L.trim), S[n].boardV(5, 0, 5, L.trim);
      k.box(4, 11, -4, 12, 12, 4, L.band);
      mast(k, 3, 6, 14), boom(k, -5, 2, 12), k.rod(1, -5, 7, 0, 4, 3);
      k.box(1, 6, -2, 5, 7, 2, C.green); // the nets, round the mast's foot
      k.rod(1, 8, 12, 2, 4, 40), flag(k, 3, 19, L.band);
    },
    // A small sailing boat with a tall sail behind the mast and one before it.
    b2(k, L, r) {
      const w = 6,
        X = 10;
      hull(k, 0, X, w, 0, L.hull);
      k.box(1, 4, -2, X + 2, 5, 2, 3);
      strakes(k, 0, X, w, [3, 4], L.trim, 0), strakes(k, 0, X, w, [1], L.band);
      for (const v of [3, 4]) k.side(2, -1, 0, -w / 2, v).boardH(0, 0, w, L.trim);
      const h = r.pick([16, 20]);
      mast(k, X - 1, 5, h + 5);
      jib(k, X - 3, 7, 12, -1, L.sail);
      const s = k.side(0, 1, 1, X - 7, 7);
      for (let v = 12; v < h; v += 4) s.half(0, v, v == h - 4 ? L.band : L.sail, 1);
      jib(k, X, 7, 8, 1, L.band), k.rod(0, X, 5, 0, 9, 40);
      flag(k, X - 1, 9 + h, L.band);
    },
    // A rowing boat with benches, oars and a lantern on a pole.
    b3(k, L, r) {
      const w = 6,
        X = 8;
      hull(k, 0, X, w, 0, L.hull, { stern: true });
      strakes(k, 0, X, w, [3, 4], L.trim, -1), strakes(k, 0, X, w, [1], L.band, -1);
      k.box(-1, 4, -2, X + 1, 5, 2, 3);
      for (const x of [1, 5]) k.beam(2, 0, x, 5, -3, 6, L.trim), k.beam(2, 0, x + 1, 5, -3, 6, L.trim);
      for (const z of [-1, 1]) k.rod(2, 4, 5, z > 0 ? 2 : -10, 8, 40), k.beam(2, 0, 3, 5, z > 0 ? 10 : -14, 4, L.trim), k.beam(2, 0, 4, 5, z > 0 ? 10 : -14, 4, L.trim);
      k.rod(1, -3, 4, 0, 6, 40), k.rod(0, -4, 10, 0, 4, 40);
    },
    // A boat of the east with a round roof of mats and a sail of battens.
    b4(k, L, r) {
      const w = 8,
        X = 16;
      hull(k, 0, X, w - 2, 0, L.low, { stern: true }), hull(k, 0, X, w, 1, L.hull, { stern: true });
      k.box(-2, 5, -2, X + 2, 6, 2, 3), k.box(0, 5, -3, X, 6, 3, 3);
      strakes(k, 0, X, w, [4, 5], L.trim, -1), strakes(k, 0, X, w, [2], L.band, -1);
      // The roof: half a barrel 8 long.
      for (let p = 0; p < 9; p++) {
        const s = k.side(2, 1, 1 + p, -4, 6),
          c = p % 4 ? 3 : 40;
        s.arc(0, 0, c, 1, 0), s.arc(4, 0, c, 0, 0);
      }
      for (const [o, x] of [[1, 9], [-1, 0]]) k.side(2, o, x, -4, 6).boardV(3, 0, 4, 32), k.side(2, o, x, -4, 6).boardV(4, 0, 4, 32);
      // Where the sail is the mast is a board on either face of it.
      post(k, 11, 0, 6, 4, 40), mast(k, 12, 26, 4);
      for (const z of [0, 1]) k.beam(1, 0, 11, 10, z, 16, 40);
      // The sail hangs on the mast, a third of it before it, its top a gable; the battens show on both sides.
      const s = k.side(0, 1, 1, 4, 10);
      for (const v of [0, 4, 8]) for (const u of [0, 4, 8]) s.plate(u, v, L.sail);
      s.half(0, 12, L.sail, 1), s.plate(4, 12, L.sail), s.half(8, 12, L.sail, 0);
      for (const v of [0, 3, 6, 9, 12]) for (const p of [0, -1]) s.rodH(-1, v, 8, 40, false, p), s.rodH(8, v, 5, 40, false, p);
      flag(k, 12, 29, L.band);
      // The oar at the stern.
      k.rod(1, -5, 5, 0, 4, 40), k.rod(0, -10, 7, 0, 8, 40);
    },
  }, afloat, { gives: { afloat: true }, likely: (L) => (F.lookName(L) == 'east' ? ['b4', 'b4', 'b3'] : null) });
})();
