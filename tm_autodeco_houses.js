// Auto deco's houses: eight forms for villages of plaster, timber and stone, on the kit of tm_autodeco_facade.js. Loaded
// after it. Those of the desert, the east and the marble towns are in tm_autodeco_world.js.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    { BUILDINGS, C } = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { abs, max, floor, ceil } = Math;

  // A light with one bar, a head and a sill, for backs and sides. Where rods are only a tile long the back goes without.
  F.WINDOWS.plain = { w: 2, h: 4, draw({ s, k, keep, L, u, v }) {
    keep(() => { for (const a of [0, 1]) s.post(u + a, v, L.glass); });
    if (!k.stock || s.l == 0 || s.out > 0) s.rodV(u + 1, v, 4, L.bar, true);
    for (const e of [0, 4]) s.shelf(u - 1, v + e, 4, L.lintel);
  } };
  const wide = (L, type) => {
    const t = F.FAMILIES[L.family][type] ?? type;
    return (F.WINDOWS[t] ?? F.DOORS[t]).w;
  };
  // How long a wall must be for these openings side by side, gap apart and 4 from its ends.
  const need = (L, types, gap = 3) => 8 + types.reduce((n, t) => n + wide(L, t), 0) + gap * (types.length - 1);
  // The openings spread along a wall U long, at v; flip: the other way round.
  const spread = (L, U, types, v, flip = false, margin = 4) => {
    const list = flip ? [...types].reverse() : types,
      free = U - 2 * margin - list.reduce((n, t) => n + wide(L, t), 0),
      gap = list.length > 1 ? free / (list.length - 1) : 0;
    let u = list.length > 1 ? margin : margin + free / 2;
    return list.map((type) => {
      const q = { type, u: floor(u), v };
      u += wide(L, type) + gap;
      return q;
    });
  };
  // As many side windows as a wall U long takes, well apart (shutters need two tiles more). Rods a tile long make those of a
  // family dear, so with stock blocks they are the plain ones.
  const row = (L, U, v) => spread(L, U, Array(max(1, floor((U - 4) / (wide(L, 'side') + (F.FAMILIES[L.family].side == 'shutters' ? 6 : 5))))).fill(L.stock ? 'plain' : 'side'), v);
  // The same for the back, which few look at: plainer and further apart.
  const rear = (L, U, v) => spread(L, U, Array(max(1, floor((U - 1) / 8))).fill('plain'), v);
  const even = (n) => ceil(n / 2) * 2;
  const doorOf = (openings) => openings.find((q) => q.type == 'door');

  // The openings of a ground floor, its door's foot at 0 and with what stands over it: a slab, a lean-to on posts, a small
  // gable, or only what the door itself has.
  const ground = (list, L, r, kinds = [null]) =>
    list.map((q) => (q.type == 'door' ? { ...q, v: 0, over: ['hooded', 'double'].includes(F.FAMILIES[L.family].door) ? null : r.pick(kinds) } : { ...q, v: 1 }));
  const ALL = ['slab', 'lean', 'gable', null];
  // That, and a step below. s: the side the door q is in.
  const entry = (k, s, q, L) => {
    const w = wide(L, 'door'),
      u = w == 2 ? q.u - 1 : q.u;
    k.steps(s, u, 4, L);
    if (q.over == 'gable') k.canopy(s, u, 4, 4, L, 'gable');
    else if (q.over == 'lean') k.canopy(s, q.u - w / 2, 4, 2 * w, L, 'lean', true);
    else if (q.over) k.canopy(s, q.u - 1, 4, w + 2, L);
  };
  // A fence of posts and two rails along l from (x, z), len long, even.
  const fence = (k, l, x, z, len) => {
    for (let i = 0; i <= len; i += 2) k.rod(1, x + (l ? 0 : i), 0, z + (l ? i : 0), 2, 40);
    for (const y of [1, 2]) k.rod(l, x, y, z, len, 40);
  };
  // What stands in front of a house whose front is at x over z 0..D, its door at z door..door + 4: a path, and a garden
  // behind a fence, or things put down by the wall.
  const yard = (k, L, r, x, D, door) => {
    const deep = 5,
      kind = r.pick(['fence', 'hedge', 'work', 'work']);
    for (let i = 3; i <= deep; i += 2) k.beam(2, 0, x + i, 0, door, 4, L.stone);
    const runs = [[0, door - 1], [door + 5, D]].filter(([a, b]) => b - a >= 4);
    if (kind == 'fence') for (const [a, b] of runs) fence(k, 2, x + deep, a, (b - a) & ~1);
    if (kind == 'hedge') for (const [a, b] of runs) k.beam(2, 1, x + deep, 0, a, b - a, C.green);
    if (kind == 'work') {
      const at = runs.length ? r.pick(runs)[0] + 2 : 2;
      k.prop(1882, x + 1, 0, at), k.prop(1882, x + 1, 0, at + 1), k.prop(1881, x + 2, 0, at + 2);
    }
    if (r() < 0.5) k.prop(5313, x + 3, 0, door - 1, 0);
  };
  // Upright boards between the openings of an upper floor, from the band at 5 to the one at 11.
  const studs = (s, U, openings, L) => {
    const taken = (u) => openings.some((q) => u >= q.u - 2 && u < q.u + wide(L, q.type) + 2);
    for (const u of [2, 3, floor(U / 2), U - 4, U - 3]) if (!taken(u) && (u != 3 || taken(2)) && (u != U - 4 || taken(U - 3))) s.boardV(u, 6, 5, L.corner);
  };

  const FORMS = {
    // Long, two floors, the ridge along the lane.
    h1(k, L, r) {
      const flip = r() < 0.5,
        W = r.pick([12, 14]),
        low = ['main', 'door', 'main'],
        D = max(need(L, low, 4), r.int(22, 25)),
        V = 14,
        below = ground(spread(L, D, low, 0), L, r, ALL),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: [...below, ...spread(L, D, r() < 0.5 ? ['accent', 'side', 'accent'] : ['side', 'accent', 'side'], 7)], back: [...rear(L, D, 1), ...rear(L, D, 7)], right: [...row(L, W, 1), ...row(L, W, 7)], left: row(L, W, 7), bands: r() < 0.5 ? { front: [5], back: [5], left: [5], right: [5] } : {} }, L);
      const top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'light'] });
      k.chimney(2, W / 2 - 1, flip ? 2 : D - 6, V + 3, top + 3, L);
      if (r() < 0.6) k.dormer(S.front, floor(D / 2) - 2, V, L);
      const d = doorOf(below);
      entry(k, S.front, d, L), yard(k, L, r, W, D, d.u - 1);
    },
    // A low cottage with a wing towards the road and the door in the corner they make.
    h2(k, L, r) {
      const flip = r() < 0.5,
        W = 14,
        D = r.int(29, 32),
        V = 8,
        w = 12,
        out = r.int(5, 7),
        z0 = flip ? D - w - 3 : 3,
        rest = D - w - 3, // the free part of the front
        dw = wide(L, 'door'),
        door = { type: 'door', u: flip ? rest - 2 - dw : w + 5, v: 0 },
        win = { type: 'side', u: flip ? 4 : D - 6, v: 1 };
      const S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: Math.abs(win.u - door.u) >= (flip ? 5 : dw + 3) ? [door, win] : [door], back: rear(L, D, 1), right: row(L, W, 1), left: row(L, W, 1) }, L);
      k.body({ x0: W, z0, x1: W + out, z1: z0 + w, V, skip: ['back'], front: spread(L, w, [wide(L, 'main') > 4 ? 'side' : 'main'], 1), corners: { left: [0, 1], right: [0, 1] } }, L);
      const top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'light'] });
      k.gable(0, [z0 - 2, z0 + w + 2], [W / 2 + 1, W + out + 1], V, L, { ends: ['open', 'light'] });
      k.chimney(2, W / 2 - 1, flip ? 3 : D - 7, V + 5, top + 3, L);
      entry(k, S.front, door, L);
      yard(k, L, r, W + out - 2, D, door.u - 1);
    },
    // Two floors of plaster hanging a tile out over a ground floor of stone, its gable to the road.
    h3(k, L, r) {
      const flip = r() < 0.5,
        low = ['door', wide(L, 'main') > 4 ? 'side' : 'main'],
        D = max(16, even(need(L, low, 3) + 1)), // across, the ridge along x
        X = r.int(14, 18),
        G = { ...L, wall: L.stone == L.wall ? L.stone2 : L.stone };
      F.mend(G), F.frames(G);
      const below = ground(spread(L, D - 2, low, 0, flip, 3), L, r),
        S = k.body({ x0: 1, z0: 1, x1: X - 1, z1: D - 1, V: 6, front: below, back: rear(L, D - 2, 1), left: row(L, X - 2, 1), right: row(L, X - 2, 1) }, G);
      k.box(0, 7, 0, X, 8, D, L.band);
      k.body({ x0: 0, z0: 0, x1: X, z1: D, y0: 8, V: 8, foot: false, front: spread(L, D, ['accent', 'accent'], 1), back: rear(L, D, 1), left: row(L, X, 1), right: row(L, X, 1) }, L);
      // The ends of the beams it rests on, but for over the door, where there may be a small roof.
      for (let u = 1; u < D - 2; u += 4) if (abs(u - doorOf(below).u - wide(L, 'door') / 2) > 3) S.front.rodOut(u, 6, 3, 40, -1);
      const top = k.gable(0, [-2, D + 2], [-1, X + 1], 15, L, { ends: ['light', 'light'] });
      k.chimney(0, 2, D / 2 - 1, 19, top + 3, L);
      const d = doorOf(below);
      entry(k, S.front, d, L);
      yard(k, L, r, X, D, d.u);
    },
    // A long low cottage with two dormers in its roof.
    h4(k, L, r) {
      const W = 14,
        low = ['main', 'door', 'main'],
        D = max(need(L, low, 4), r.int(23, 26)),
        V = 8,
        below = ground(spread(L, D, low, 0), L, r, ['gable', 'lean']),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: below, back: rear(L, D, 1), right: row(L, W, 1), left: row(L, W, 1) }, L),
        top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'light'] }),
        d = doorOf(below);
      for (const q of below) if (q != d) k.dormer(S.front, q.u + floor(wide(L, 'main') / 2) - 2, V, L);
      k.dormer(S.back, floor(D / 2) - 2, V, L);
      k.chimney(2, W / 2 - 1, r() < 0.5 ? 2 : D - 6, V + 5, top + 3, L);
      entry(k, S.front, d, L), yard(k, L, r, W, D, d.u - 1);
    },
    // A frame of timber on show: boards up the upper floor and along both, its gable to the road.
    h5(k, L, r) {
      const flip = r() < 0.5,
        low = ['door', 'main'],
        D = max(14, even(need(L, low))),
        X = r.int(16, 20),
        V = 14,
        below = ground(spread(L, D, low, 0, flip), L, r, ['gable', null]),
        up = { front: spread(L, D, D > 15 ? ['side', 'side'] : ['accent'], 7), back: rear(L, D, 7), left: row(L, X, 7), right: row(L, X, 7) },
        S = k.body({ x0: 0, z0: 0, x1: X, z1: D, V, bands: { front: [5], back: [5], left: [5, 11], right: [5, 11] }, front: [...below, ...up.front], back: [...up.back, ...rear(L, D, 1)], left: [...up.left, ...row(L, X, 1)], right: [...up.right, ...row(L, X, 1)] }, { ...L, band: L.corner });
      for (const n of ['front', 'left', 'right']) studs(S[n], n == 'front' ? D : X, up[n], L);
      const top = k.gable(0, [-2, D + 2], [-1, X + 1], V, L, { ends: ['light', 'light'] });
      k.chimney(0, 3, D / 2 - 1, V + 4, top + 3, L);
      const d = doorOf(below);
      entry(k, S.front, d, L), yard(k, L, r, X, D, d.u - 1);
    },
    // A farmhouse with a lean-to at one end.
    h6(k, L, r) {
      const flip = r() < 0.5,
        W = 12,
        low = ['door', 'main'],
        D = max(need(L, low, 4), r.int(19, 21)),
        V = 14,
        n = 8, // how far the lean-to reaches
        below = ground(spread(L, D, low, 0, flip), L, r, wide(L, 'door') == 2 ? ALL : ['slab', 'gable']),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: [...below, ...spread(L, D, ['accent', 'side'], 7, flip)], back: [...rear(L, D, 1), ...rear(L, D, 7)], [flip ? 'right' : 'left']: [...row(L, W, 1), ...row(L, W, 7)] }, L),
        top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'light'] });
      k.chimney(2, W / 2 - 1, flip ? D - 6 : 2, V + 3, top + 3, L);
      // The lean-to, at the end away from the door: three walls, two rows of roof 2 out at the foot, and what is under them.
      const at = (a, b) => (flip ? [-b, -a] : [D + a, D + b]),
        [z0, z1] = at(0, n),
        box = (a, b, y0, y1) => ((a = at(a, b)), k.box(2, y0, a[0], W - 2, y1, a[1], L.gable));
      k.body({ x0: 2, z0, x1: W - 2, z1, V: 5, front: [{ type: 'louvre', u: 3, v: 1 }], back: [], skip: [flip ? 'right' : 'left'], corners: { front: flip ? [1, 0] : [0, 1], back: flip ? [1, 0] : [0, 1] } }, L);
      box(-2, n - 2, 6, 8), box(-2, 2, 8, 10);
      for (const [a, y] of [[n - 2, 6], [n - 6, 8], [n - 10, 10]]) {
        const [p, q] = at(a, a + 4);
        k.slope(1, p, W - 1, q, y, flip ? 3 : 2, L.roof);
      }
      const d = doorOf(below);
      entry(k, S.front, d, L), yard(k, L, r, W, D, d.u - 1);
    },
    // A cottage with a square tower at one corner of its front.
    h7(k, L, r) {
      const flip = r() < 0.5,
        W = 12,
        D = r.int(22, 25),
        V = 8,
        w = 10,
        T = r.int(17, 18), // not where its board would cross the lines of the roof
        z0 = flip ? D - w + 2 : -2, // two past the end of the cottage, to cover its corner
        x0 = W - 5;
      const S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: [{ type: 'main', u: flip ? 4 : D - 4 - wide(L, 'main'), v: 1 }], back: rear(L, D, 1), right: row(L, W, 1).filter(() => !flip), left: row(L, W, 1).filter(() => flip) }, L);
      const top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: flip ? ['light', 'gable'] : ['gable', 'light'] });
      k.chimney(2, W / 2 - 1, flip ? 2 : D - 6, V + 3, top + 3, L);
      const mid = (w - 2) / 2,
        high = T - 6,
        [door] = ground([{ type: 'door', u: (w - wide(L, 'door')) / 2 }], L, r, ['gable', null]),
        tower = k.body({ x0, z0, x1: x0 + w, z1: z0 + w, V: T, bands: { front: [T - 8], back: [T - 8], left: [T - 8], right: [T - 8] }, front: [door, { type: 'side', u: mid, v: high }], left: [{ type: 'slit', u: 6, v: 2 }, { type: 'side', u: mid, v: high }], right: [{ type: 'slit', u: 6, v: 2 }, { type: 'side', u: mid, v: high }] }, L);
      k.cap(x0, z0, w, T + 1, L);
      entry(k, tower.front, door, L);
      yard(k, L, r, x0 + w - 2, D, z0 + 3);
    },
    // A shop: wide panes under an awning below, one long leaded window above, a sign on an arm.
    h8(k, L, r) {
      const flip = r() < 0.5,
        W = 12,
        dw = wide(L, 'door'),
        n = r.pick([6, 8]),
        D = 8 + n + 4 + dw,
        V = 15,
        door = { type: 'door', u: flip ? D - 4 - dw : 4, v: 0 },
        shop = { type: 'shop', u: flip ? 4 : D - 4 - n, v: 0, w: n },
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: [door, shop, { type: 'leaded', u: shop.u, v: 8, w: n }, { type: 'side', u: door.u + (dw - 2) / 2, v: 8 }], back: [...rear(L, D, 1), ...rear(L, D, 8)], right: row(L, W, 8), left: row(L, W, 8) }, L),
        top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'light'] });
      k.dormer(S.front, shop.u + n / 2 - 2, V, L);
      k.chimney(2, W / 2 - 1, flip ? D - 6 : 2, V + 3, top + 3, L);
      entry(k, S.front, door, L);
      // The sign: two boards hanging from an arm by the corner.
      const u = flip ? D - 2 : 2;
      S.front.rodOut(u, 9, 4, 40);
      for (const p of [1, 3]) k.rod(1, W + p, 9, u, 1, 40);
      for (const y of [7, 8]) k.beam(0, 1, W, y, u, 4, y == 7 ? L.leaf : L.box);
      yard(k, L, r, W, D, door.u - 1);
    },
  };

  const old = BUILDINGS.house;
  // One of the forms above in this look, or what was there before for a look with houses of its own.
  BUILDINGS.house = (r, look, form, ...rest) => {
    if (rest.length || !['timber', 'alpine', 'castle', 'sandstone'].includes(F.lookName(look))) return old(r, look, form, ...rest);
    const L = F.style(look, r, 'house'),
      k = F.kit(L);
    (FORMS[form] ?? FORMS[r.pick(Object.keys(FORMS))])(k, L, r);
    return { k };
  };
  F.FORMS.house = Object.keys(FORMS);
})();
