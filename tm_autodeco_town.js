// Auto deco's larger buildings of a town: churches, manors, inns, lookout towers, wells, market halls and rows of town
// houses, on the kit of tm_autodeco_facade.js. Loaded after tm_autodeco_houses.js.
//
// Each kind has three forms or more that differ in plan and outline, not only in colour. In a look with flat roofs
// (adobe) the same plans get a parapet with beam ends under it instead of a gable: see roof().
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    { BUILDINGS, C, solid } = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { abs, max, floor } = Math;

  // ==== openings =====================================================================================================
  const wide = (L, type) => {
    const t = F.FAMILIES[L.family][type] ?? type;
    return (F.WINDOWS[t] ?? F.DOORS[t]).w;
  };
  // Openings side by side along a wall U long with their foot at v, margin from its ends, the gaps between them equal.
  const spread = (L, U, types, v, margin = 4) => {
    const free = U - 2 * margin - types.reduce((n, t) => n + wide(L, t), 0),
      gap = types.length > 1 ? free / (types.length - 1) : 0;
    let u = types.length > 1 ? margin : margin + free / 2;
    return types.map((type) => {
      const q = { type, u: floor(u), v };
      u += wide(L, type) + gap;
      return q;
    });
  };
  // One in the middle of a wall U wide.
  const mid = (L, U, type, v, more) => ({ type, u: floor((U - wide(L, type)) / 2), v, ...more });
  // A row of small windows for the sides nobody looks at for long.
  const plainRow = (L, U, v, every = 7) => spread(L, U, Array(max(1, floor((U - 3) / every))).fill('plain'), v);

  // ==== roofs ========================================================================================================
  const flatLook = (L) => L.roofs == 'flat';
  // The roof over a body x0..x1, z0..z1 whose walls end at y, its ridge along l: gables a tile out at both ends, or in a
  // look with flat roofs a parapet with raised corners and the ends of its beams. Gives the height of its top.
  const roof = (k, l, { x0, z0, x1, z1 }, y, L, ends = ['light', 'light'], step = 3) => {
    if (!flatLook(L)) return l == 2 ? k.gable(2, [x0 - 2, x1 + 2], [z0 - 1, z1 + 1], y - 1, L, { ends, step }) : k.gable(0, [z0 - 2, z1 + 2], [x0 - 1, x1 + 1], y - 1, L, { ends, step });
    return parapet(k, { x0, z0, x1, z1 }, y, L, true);
  };
  // A flat roof on walls that end at y: a parapet 2 high whose corners stand a tile higher, a board of L.band along it.
  // beams: the ends of beams under it, 'front' for those over the road only. No window below it may reach higher than y - 2.
  const parapet = (k, { x0, z0, x1, z1 }, y, L, beams) => {
    k.box(x0, y, z0, x1, y + 1, z1, L.wall);
    for (const s of Object.values(k.sides(x0, z0, x1, z1, y))) {
      const U = s.l == 2 ? z1 - z0 : x1 - x0;
      for (const u of F.run(0, U)) s.plate(u, -2, L.wall);
      for (const u of [0, U - 4]) s.plate(u, -1, L.wall);
      if (U >= 12) s.boardH(4, 0, U - 8, L.band);
      if (beams && s.out > 0 && (s.l == 2 || beams != 'front')) for (let u = 2; u < U - 1; u += 3) s.rodOut(u, -1, 2, 40);
    }
    return y + 3;
  };
  // A triangle 2 wide and 4 high, 4 deep, across axis l: the steepest slope there is. hi: which side is upright.
  const steep = (l, hi) => {
    const q = (a, b) => (l == 0 ? [a, b, 0] : [0, b, a]),
      d = [4, 4, 4];
    d[l] = 2;
    return solid('BlockSlopedUp', d, [q(hi, 0), q(1 - hi, 0), q(hi, 1)], [q(1 - hi, 1)]);
  };
  // A slender spire on (x, z) from y, w wide at its foot (8 or 12): steep stages down to 4 wide, then small gables two tiles
  // thick and crossed boards, as no steep block is narrower than 4, and a rod. cross: a bar across it. Gives its height.
  const needle = (k, x, z, y, L, cross, w = 8) => {
    for (let a = w / 2 - 2; a > 0; a -= 2, y += 4) {
      k.box(x - a, y, z - a, x + a, y + 4, z + a, L.roof);
      for (const e of [0, 1]) for (let u = -a; u < a; u += 4) k.put(steep(0, e), x + (e ? -a - 2 : a), y, z + u, L.roof), k.put(steep(2, e), x + u, y, z + (e ? -a - 2 : a), L.roof);
    }
    for (const s of [k.side(2, 1, x + 1, z - 2, y), k.side(0, 1, z + 1, x - 2, y)]) for (const p of [0, -1]) s.tip(0, 0, L.roof, p);
    for (const e of [-1, 0]) k.beam(1, 0, x + e, y - 1, z, 4, L.roof), k.beam(1, 2, x, y - 1, z + e, 4, L.roof);
    k.rod(1, x, y + 3, z, 5, 40);
    if (cross) k.rod(2, x, y + 6, z - 1, 2, 40);
    return y + 8;
  };

  // ==== churches =====================================================================================================
  // The bell tower of a church, 12 x 12 with its corner at (x, z): T tiles of wall, a course, an open belfry with a bell in
  // it, and a top: 'spire', 'gables' (with a turret) or 'saddle' (a plain gable to the road). y0: where it begins, when that
  // is not on the ground.
  const bellTower = (k, L, x, z, T, openings, top, y0 = 0) => {
    const all = { x0: x, z0: z, x1: x + 12, z1: z + 12 },
      S = k.body({ ...all, y0, foot: !y0, V: T, trim: T, ...openings }, L),
      y = y0 + T + (y0 ? 0 : 1);
    k.box(x - 1, y, z - 1, x + 13, y + 1, z + 13, L.band);
    const B = k.sides(x, z, x + 12, z + 12, y + 1);
    for (const s of Object.values(B)) {
      // Posts two wide on the corners, so that the bell shows from every side, and a pointed arch between them.
      for (const u of [0, 1, 10, 11]) s.boardV(u, 0, 8, L.corner);
      for (const u of [2, 10]) for (const p of [-1, -2]) s.fin(u, 0, 8, L.corner, p);
      for (const e of [0, 1]) s.half(2 + 4 * e, 4, L.corner, e, 1, -1);
    }
    // The bell and the beam it hangs from.
    const [cx, cz] = [x + 6, z + 6];
    for (const e of [0, 1]) k.put(steep(0, e), cx - 2 * e, y + 5, cz - 2, C.yellow), k.put(steep(2, e), cx - 2, y + 5, cz - 2 * e, C.yellow);
    k.box(cx - 2, y + 4, cz - 2, cx + 2, y + 5, cz + 2, C.yellow);
    k.beam(2, 1, cx, y + 8, z, 12, 40);
    const t = y + 10; // the top of the belfry's walls
    if (flatLook(L)) {
      roof(k, 2, all, t + 1, L);
      dome(k, cx, cz, t + 2, L);
    } else if (top == 'saddle') {
      k.box(x - 1, t - 1, z - 1, x + 13, t, z + 13, L.band);
      const h = k.gable(0, [z - 1, z + 13], [x - 1, x + 13], t, L);
      k.rod(1, x + 12, h - 1, cz, 5, 40), k.rod(2, x + 12, h + 2, cz - 1, 2, 40);
    } else {
      const h = k.cap(x, z, 12, t, L, null);
      top == 'spire' ? needle(k, cx, cz, t + 2, L, true, 12) : turret(k, cx, cz, h, L);
    }
    return S;
  };
  // Four quarters a tile high round (x, z): BlockOuterCorner makes a disc 8 across, BlockInnerCorner the square round it.
  const round = (k, name, x, z, y, c) => {
    const hole = name == 'BlockInnerCorner' ? 1 : 0;
    for (const a of [0, 1]) for (const b of [0, 1]) {
      const i = a ^ hole,
        j = b ^ hole;
      k.put(solid(name, [4, 1, 4], [[1 - i, 0, 1 - j], [i, 0, 1 - j], [1 - i, 0, j]], [[i, 0, j]]), x - 4 + 4 * a, y, z - 4 + 4 * b, c);
    }
  };
  // A dome 8 across for the flat looks, on a square foot: half discs standing side by side both ways, lower towards the
  // edge by as much as a ball is there.
  const dome = (k, x, z, y, L) => {
    k.box(x - 4, y, z - 4, x + 4, y + 2, z + 4, L.wall);
    y += 2;
    for (const l of [0, 2])
      for (const [d, low] of [[0, 0], [1, 0], [2, 1]])
        for (const e of [d, -d - 1]) {
          const s = k.side(l, 1, (l ? x : z) + e + 1, (l ? z : x) - 4, y - low);
          s.arc(0, 0, L.roof, 1, 0), s.arc(4, 0, L.roof, 0, 0);
        }
    k.rod(1, x, y + 3, z, 5, 40);
  };
  // A buttress a tile wide and two out at u, h high under a slope.
  const buttress = (k, s, u, h, c) => {
    for (const v of F.run(0, h)) s.post(u, v, c, 2);
    const q = (a, b) => (s.l == 2 ? [a, b, 0] : [0, b, a]),
      hi = s.out > 0 ? 0 : 1,
      d = [4, 4, 4];
    d[s.l] = 1;
    k.put(solid('HalfBlock', d, [q(hi, 0), q(1 - hi, 0), q(hi, 1)], [q(1 - hi, 1)]), ...s.at(s.back(2, 4), h, u), c);
  };
  // The same church in stone, whatever its village is built of.
  const masonry = (L) => {
    const G = { ...L, wall: L.stone, gable: L.stone, stone: L.stone == 1 ? 2 : 1 };
    return F.frames(F.mend(G));
  };
  // The glass of church windows, one colour after the other.
  const stained = (L) => {
    const list = [38, 33, 37, 39].filter((c) => F.far(c, L.wall) >= 25);
    return (i) => ({ L: { ...L, glass: list[i % list.length] ?? L.glass } });
  };
  // n tall windows down a wall with a buttress between each two; h: how high the windows are.
  const PITCH = 9;
  const bays = (L, n, v, h, from = 4) => Array.from({ length: n }, (_, i) => ({ type: 'lancet', u: from + PITCH * i, v, h: h - flatLook(L), ...stained(L)(i) }));
  const props = (k, s, n, h, L, from = 4) => { for (let i = 1; i < n; i++) buttress(k, s, from + PITCH * i - 3, h, L.stone); };

  const CHURCH = {
    // The tower in front with the door in it, a nave of tall windows between buttresses, a lower choir behind.
    k1(k, L, r) {
      const n = r.int(2, 3),
        D = PITCH * n + 3,
        V = 11,
        nave = { x0: 0, z0: 0, x1: D, z1: 14 };
      const S = k.body({ ...nave, V, left: bays(L, n, 1, 9), right: bays(L, n, 1, 9) }, L);
      props(k, S.left, n, 8, L), props(k, S.right, n, 8, L);
      const top = roof(k, 0, nave, V + 1, L, ['gable', 'gable'], 4), // no line where the tower's side is
       
        T = max(top + 1, 20);
      choir(k, L);
      const t = bellTower(k, L, D - 2, 1, T, {
        front: [mid(L, 12, 'double', 0), { type: 'gothic', u: 5, v: 9, ...stained(L)(1) }],
        left: [{ type: 'slit', u: 5, v: 3 }, { type: 'slit', u: 6, v: 10 }],
        right: [{ type: 'slit', u: 6, v: 3 }, { type: 'slit', u: 5, v: 10 }],
      }, r.pick(['spire', 'spire', 'gables']));
      k.steps(t.front, 3, 6, L);
    },
    // A round window and a wide door in the gable to the road, the tower beside it.
    k2(k, L, r) {
      const flip = r() < 0.5,
        n = r.int(2, 3),
        D = PITCH * n + 3,
        V = flatLook(L) ? 16 : 15,
        nave = { x0: 0, z0: 0, x1: D + 1, z1: 14 },
        far = flip ? 'right' : 'left',
        near = flip ? 'left' : 'right';
      const open = [mid(L, 14, 'double', 0, { over: true }), { type: 'rose', u: 3, v: 6, colours: Array(2).fill(r.pick([38, 33, 37].filter((c) => c != L.door && F.far(c, L.wall) >= 25))) }];
      // The front stands a tile before the side walls: what lies four deep in those would show in the round window.
      const S = k.body({ ...nave, x1: D, V, skip: ['front'], [far]: bays(L, n, 2, 10), [near]: bays(L, n - 1, 2, 10), corners: { left: [1, 0], right: [1, 0] } }, L),
        front = k.facade(k.side(2, 1, D + 1, 0, 1), 14, V, open, L, { trim: V - 1, corners: flip ? [0, 1] : [1, 0] });
      k.box(D - 3, 0, 0, D + 1, 1, 14, L.stone);
      S[far].boardV(D, 0, V - 1, L.corner);
      props(k, S[far], n, 9, L), props(k, S[near], n - 1, 9, L);
      const top = roof(k, 0, nave, V + 1, L, ['gable', 'gable']),
        T = max(top - 2, 23);
      choir(k, L);
      bellTower(k, L, D - 9, flip ? -12 : 14, T, { front: [{ type: 'gothic', u: 5, v: 2, ...stained(L)(2) }, { type: 'gothic', u: 5, v: T - 9, ...stained(L)(0) }], back: [{ type: 'slit', u: 5, v: 9 }], [near]: [{ type: 'slit', u: 5, v: 4 }, { type: 'slit', u: 6, v: 12 }] }, r.pick(['spire', 'saddle', 'gables']));
      k.steps(front, 4, 6, L);
    },
    // A chapel: one low room, a porch, and a small bell turret riding on the ridge.
    k3(k, L, r) {
      const n = r.int(2, 3),
        D = 7 * n + 3,
        V = 9,
        nave = { x0: 0, z0: 0, x1: D, z1: 12 },
        row = (u0) => Array.from({ length: n }, (_, i) => ({ type: 'gothic', u: u0 + 7 * i, v: 1, h: 5, ...stained(L)(i) }));
      const S = k.body({ ...nave, V, front: [mid(L, 12, 'double', 0)], back: [{ type: 'gothic', u: 5, v: 1, h: 5, ...stained(L)(1) }], left: row(4), right: row(4) }, L);
      for (const s of [S.left, S.right]) for (let i = 1; i < n; i++) buttress(k, s, 1 + 7 * i, 5, L.stone);
      const top = roof(k, 0, nave, V + 1, L, ['light', 'light'], 4);
      turret(k, D - 6, 6, top, L);
      k.steps(S.front, 3, 6, L);
    },
    // A plan like a cross, with a low broad tower where its arms meet.
    k4(k, L, r) {
      const V = 12,
        W = 14,
        out = 7,
        arm = 12, // the one with the door, one window long
        long = { x0: -W - out, z0: 0, x1: arm, z1: W },
        cross = { x0: -W, z0: -out, x1: 0, z1: W + out },
        light = (i) => [{ type: 'lancet', u: 5, v: 1, h: 9 - flatLook(L), ...stained(L)(i) }],
        side = bays(L, 1, 1, 9, W + out + 4),
        S = k.body({ ...long, V, front: [mid(L, W, 'double', 0)], back: light(1), left: side, right: side }, L);
      const up = flatLook(L) ? 2 : 0;
      k.body({ ...cross, V: V + up, left: light(0), right: light(2) }, L);
      // Four roofs, each from its gable to the tower.
      const m = -W / 2;
      let top;
      if (flatLook(L)) (top = roof(k, 0, long, V + 1, L)), roof(k, 2, cross, V + up + 1, L);
      else {
        for (const [p, q] of [[-W - out - 1, m - 4], [m + 4, arm + 1]]) top = k.gable(0, [-2, W + 2], [p, q], V, L, { ends: p < m ? ['light', 'open'] : ['open', 'light'] });
        for (const [p, q] of [[-out - 1, 3], [W - 3, W + out + 1]]) k.gable(2, [-W - 2, 2], [p, q], V, L, { ends: p < 0 ? ['light', 'open'] : ['open', 'light'] });
      }
      bellTower(k, L, -W + 1, 1, top - V + up, {}, r.pick(['spire', 'gables']), V);
      k.steps(S.front, 4, 6, L);
    },
  };
  // The choir behind a nave 14 wide that begins at x 0: narrower and lower, a window in its end.
  const choir = (k, L) => {
    const q = { x0: -8, z0: 2, x1: 0, z1: 12 };
    k.body({ ...q, V: 8, skip: ['front'], back: [{ type: 'gothic', u: 4, v: 1, h: 4, ...stained(L)(1) }] }, L);
    flatLook(L) ? roof(k, 0, q, 9, L) : k.gable(0, [0, 14], [-9, 1], 8, L, { ends: ['gable', 'open'] });
  };
  // A bell turret 4 x 4 on a ridge at height top.
  const turret = (k, x, z, top, L, cross = true) => {
    const y = top - 3,
      h = 8;
    k.box(x - 2, y, z - 2, x + 2, y + h, z + 2, L.wall);
    for (const s of Object.values(k.sides(x - 2, z - 2, x + 2, z + 2, y))) {
      for (const u of [1, 2]) s.boardV(u, h - 5, 4, C.black);
      for (const u of [0, 3]) s.boardV(u, 0, h, L.corner);
    }
    k.box(x - 3, y + h, z - 3, x + 3, y + h + 1, z + 3, L.verge);
    k.helm(x - 2, y + h + 1, z - 2, L);
    k.rod(1, x, y + h + 2, z, 5, 40), cross && k.rod(2, x, y + h + 5, z - 1, 2, 40);
  };

  // ==== what stands about ============================================================================================
  // A chimney through a ridge at height top; none on a flat roof.
  const chimney = (k, l, x, z, top, L) => { if (!flatLook(L)) k.chimney(l, x, z, top - 5, top + 3, L); };
  // A post two tiles thick with its corner at (x, z), from y0 to y1.
  const pier = (k, x, z, y0, y1, c) => {
    for (const e of [0, 2]) for (const i of [0, 1]) k.beam(1, 2, x + e, y0, z + i, y1 - y0, c), k.beam(1, 0, x + i, y0, z + e, y1 - y0, c);
  };
  // A path of flat stones 4 wide from x0 to x1.
  const path = (k, x0, x1, z, L) => { for (let x = x0; x < x1; x += 2) k.beam(2, 0, x, 0, z, 4, L.stone); };
  // A table of three boards at x along z, small barrels on it.
  const barrels = (k, x, z) => {
    for (const e of [0, 1, 2]) k.beam(2, 0, x + e, 2, z, 4, 40);
    for (const a of [0, 3]) for (const b of [0, 4]) k.rod(1, x + a, 0, z + b, 2, 40);
    for (const [a, b] of [[1, 1], [2, 3], [1, 3]]) k.prop(1882, x + a, 2, z + b);
  };
  // A hedge along z in front of a house at x.
  const hedge = (k, x, z0, z1) => { if (z1 - z0 >= 4) for (const y of [0, 1]) k.beam(2, 1, x, y, z0, z1 - z0, C.green); };
  // The kit's balcony, but its rail runs back to the wall in the posts' own colour: a grey arm and a white post share planes.
  const balcony = (k, s, u, v, w, L) => {
    const c = L.bar == 40 || F.far(L.wall, 40) > 20 ? 40 : 2;
    s.box(u, v - 1, -2, u + w, v, 2, L.corner == L.wall ? L.lintel : L.corner);
    for (let i = 0; i <= w; i += i + 2 > w && i < w ? w - i : 2) s.rodV(u + i, v, 2, c, false, 2);
    s.shelf(u, v + 2, w, L.lintel, 1);
    for (const i of [0, w]) k.rod(s.n, ...s.at(s.back(2, 2), v + 1, u + i), 2, c);
    for (const i of [1, w - 1]) s.rodOut(u + i, v - 1, 1, c);
  };
  // A door in the middle of a front from u, w wide, under a balcony on two posts: to be drawn after the wall.
  const porch = (k, s, u, w, L) => {
    balcony(k, s, u, 6, w, L);
    for (const a of [u + 1, u + w - 1]) s.rodV(a, -s.y0, 5 + s.y0, L.corner, false, 2);
    k.steps(s, u + 1, w - 2, L);
  };
  // The door that goes under a balcony: one without a gable of its own.
  const under = (L) => (['hooded', 'double'].includes(F.FAMILIES[L.family].door) ? 'lights' : 'door');
  const doorTop = (L, U) => [mid(L, U, under(L), 0, { over: true }), mid(L, U, 'lights', 6)];

  // ==== manors =======================================================================================================
  const lowMain = (L) => (wide(L, 'main') > 4 ? 'side' : 'main');
  const MANOR = {
    // Two wings with their gables to the road, a balcony over the door between them.
    m1(k, L, r) {
      const V = 13,
        D = 20,
        up = flatLook(L) ? 3 : 0,
        w = D - 1 - wide(L, 'side'),
        body = { x0: 0, z0: 0, x1: 10, z1: D };
      const S = k.body({ ...body, V, skip: ['left', 'right'], front: [...[1, 7].flatMap((v) => [{ type: 'side', u: 1, v }, { type: 'side', u: w, v }]), ...doorTop(L, D)], back: [...plainRow(L, D, 1), ...plainRow(L, D, 7)], corners: { front: [0, 0], back: [0, 0] } }, L);
      let top;
      for (const z0 of [-12, D]) {
        const wing = { x0: -2, z0, x1: 15, z1: z0 + 12 },
          far = [1, 7].flatMap((v) => [4, 11].map((u) => ({ type: 'plain', u, v })));
        k.body({ ...wing, V: V + up, front: [mid(L, 12, lowMain(L), 1), mid(L, 12, 'accent', 7)], back: [mid(L, 12, 'plain', 1), mid(L, 12, 'plain', 7)], [z0 < 0 ? 'left' : 'right']: far, bands: { front: [5], left: [5], right: [5] } }, L);
        top = roof(k, 0, wing, V + up + 1, L, ['gable', 'gable']);
        chimney(k, 0, 1, z0 + 5, top, L);
      }
      if (flatLook(L)) roof(k, 2, body, V + 1, L);
      else k.gable(2, [-2, 12], [-5, D + 5], V, L, { ends: ['open', 'open'] }), k.dormer(S.front, 1, V, L), k.dormer(S.front, D - 5, V, L);
      porch(k, S.front, D / 2 - 4, 8, L);
      path(k, 13, 20, D / 2 - 2, L);
      for (const z of [-10, D + 2]) hedge(k, 18, z, z + 8);
    },
    // A long house with a wing to the road and a stair tower in the corner they make.
    m2(k, L, r) {
      const V = 14,
        D = 26,
        flip = r() < 0.5,
        Z = (a, b) => (flip ? { z0: D - b, z1: D - a } : { z0: a, z1: b }),
        up = flatLook(L) ? 3 : 0,
        body = { x0: 0, z0: 0, x1: 12, z1: D },
        wing = { x0: 12, ...Z(13, 24), x1: 22 },
        tower = { x0: 9, ...Z(3, 13), x1: 19 };
      wing[flip ? 'z1' : 'z0'] += flip ? 1 : -1; // 12 wide, a tile of it in the tower
      const T = 22,
        by = flip ? [0, 1] : [1, 0], // the tower has no corner boards where the wing is
        far = flip ? 'left' : 'right',
        slits = [{ type: 'side', u: 4, v: T - 6 }, { type: 'slit', u: 4, v: 6 }];
      k.body({ ...body, V, back: [...plainRow(L, D, 1), ...plainRow(L, D, 7)], left: [...plainRow(L, 12, 1), ...plainRow(L, 12, 7)], right: [...plainRow(L, 12, 1), ...plainRow(L, 12, 7)] }, L);
      k.body({ ...wing, V: V + up, skip: ['back'], front: [mid(L, 12, 'main', 1), mid(L, 12, 'accent', 7)], [far]: [mid(L, 10, 'side', 1), mid(L, 10, 'side', 7)], bands: { front: [5], [far]: [5] }, corners: { left: [0, 1], right: [0, 1] } }, L);
      const t = k.body({ ...tower, V: T, front: [mid(L, 10, 'door', 0), { type: 'side', u: 4, v: 8 }, { type: 'side', u: 4, v: T - 6 }], back: slits.slice(0, 1), left: slits, right: slits, ...(flatLook(L) ? { [flip ? 'left' : 'right']: [] } : {}), bands: flatLook(L) ? {} : { front: [T - 7], back: [T - 7], left: [T - 7], right: [T - 7] }, corners: { front: by, [flip ? 'left' : 'right']: [1, 0] } }, L);
      const top = roof(k, 2, body, V + 1, L);
      if (flatLook(L)) roof(k, 0, wing, V + up + 1, L), parapet(k, tower, T + 1, L, true), dome(k, 14, (tower.z0 + tower.z1) / 2, T + 2, L);
      else {
        k.gable(0, [wing.z0 - 2, wing.z1 + 2], [6, 23], V, L, { ends: ['open', 'light'] });
        k.cap(tower.x0, tower.z0, 10, T + 2, L, null);
        k.box(tower.x0, T + 1, tower.z0, tower.x1, T + 2, tower.z1, L.band);
        needle(k, 14, tower.z0 + 5, T + 5, L, false);
      }
      chimney(k, 2, 5, flip ? D - 6 : 2, top, L);
      k.steps(t.front, 3, 4, L);
      path(k, 21, 26, tower.z0 + 3, L);
      hedge(k, 25, wing.z0 + 1, wing.z1 - 1);
    },
    // One long house with a broad gable in the middle of its front, dormers either side and a chimney at each end.
    m3(k, L, r) {
      const V = 14,
        W = 14,
        D = 36,
        w = wide(L, 'side'),
        body = { x0: 0, z0: 0, x1: W, z1: D },
        side = (u) => [{ type: 'side', u, v: 1 }, { type: 'side', u, v: 7 }];
      const S = k.body({ ...body, V, front: [...side(4), ...side(9), ...side(D - 9 - w), ...side(D - 4 - w), ...doorTop(L, D)], back: [...plainRow(L, D, 1), ...plainRow(L, D, 7)], left: [...plainRow(L, W, 1), ...plainRow(L, W, 7)], right: [...plainRow(L, W, 1), ...plainRow(L, W, 7)] }, L),
        top = roof(k, 2, body, V + 1, L);
      if (flatLook(L)) {
        const hall = { x0: 2, z0: 12, x1: 12, z1: 24 };
        k.body({ ...hall, y0: V + 2, V: 8, foot: false, front: spread(L, 12, ['side', 'side'], 1, 2) }, L);
        roof(k, 2, hall, V + 10, L);
      } else {
        k.crossGable(S.front, D / 2 - 6, 12, V - 1, L, W / 2);
        for (const u of [5, D - 9]) k.dormer(S.front, u, V, L);
      }
      chimney(k, 2, W / 2 - 1, 2, top, L), chimney(k, 2, W / 2 - 1, D - 6, top, L);
      porch(k, S.front, D / 2 - 4, 8, L);
      path(k, 17, 22, D / 2 - 2, L);
      hedge(k, 20, 1, D / 2 - 5), hedge(k, 20, D / 2 + 5, D - 1);
    },
  };

  // ==== inns =========================================================================================================
  // The sign of an inn on a post of its own: a painted board in a frame hanging from an arm.
  const sign = (k, x, z, L) => {
    k.beam(1, 2, x, 0, z, 9, 40), k.beam(1, 0, x, 0, z, 9, 40);
    k.rod(2, x, 8, z - 5, 5, 40);
    for (const e of [-1, -4]) k.rod(1, x, 7, z + e, 1, 40);
    for (const y of [4, 5, 6]) k.beam(2, 1, x, y, z - 5, 4, y == 5 ? L.leaf : L.box);
  };
  // An inn whose upper floor of plaster hangs a tile out over a ground floor of stone, X deep and D long. gap: a passage
  // for carts [from, to] right through the ground floor.
  const jettied = (k, L, X, D, low, up, gap) => {
    const G = { ...L, wall: L.stone == L.wall ? L.stone2 : L.stone };
    F.frames(F.mend(G));
    const parts = gap ? [[1, gap[0]], [gap[1], D - 1]] : [[1, D - 1]],
      fronts = parts.map(([z0, z1], i) => k.body({ x0: 1, z0, x1: X - 1, z1, V: 6, front: low[i], back: plainRow(L, z1 - z0, 1), left: i ? [] : [mid(L, X - 2, 'plain', 1)], right: i < parts.length - 1 ? [] : [mid(L, X - 2, 'plain', 1)] }, G).front);
    k.box(0, 7, 0, X, 8, D, L.band);
    const S = k.body({ x0: 0, z0: 0, x1: X, z1: D, y0: 8, V: 9, foot: false, front: up, back: plainRow(L, D, 1), left: [mid(L, X, 'side', 1)], right: [mid(L, X, 'side', 1)] }, L);
    // The ends of the beams it rests on, but for over a door, where there may be a small roof.
    const doors = parts.flatMap(([z0], i) => low[i].filter((q) => q.type == 'door').map((q) => z0 + q.u + wide(L, 'door') / 2));
    for (let u = 2; u < D - 1; u += 5) if ((!gap || u < gap[0] || u > gap[1]) && doors.every((d) => abs(u - d) > 3)) S.front.rodOut(u, -1, 2, 40, -1);
    return { fronts, S, top: roof(k, 2, { x0: 0, z0: 0, x1: X, z1: D }, 17, L) };
  };
  const INN = {
    // Two broad gables over the front, the door between them.
    i1(k, L, r) {
      const D = 34,
        X = 14,
        low = [spread(L, D - 2, ['main', 'door', 'main'], 1).map((q) => (q.type == 'door' ? { ...q, v: 0 } : q))],
        q = jettied(k, L, X, D, low, spread(L, D, ['accent', 'side', 'side', 'accent'], 1));
      if (!flatLook(L)) {
        for (const u of [3, D - 15]) k.crossGable(q.S.front, u, 12, 8, L, X / 2);
      }
      chimney(k, 2, X / 2 - 1, 2, q.top, L), chimney(k, 2, X / 2 - 1, D - 6, q.top, L);
      const d = low[0][1];
      k.steps(q.fronts[0], d.u - 1, wide(L, 'door') + 2, L);
      sign(k, X + 4, D + 5, L), barrels(k, X + 1, d.u + wide(L, 'door') + 3);
    },
    // A passage for coaches through the middle of the ground floor, a gable over it.
    i2(k, L, r) {
      const X = 14,
        D = 34,
        flip = r() < 0.5,
        gap = flip ? [11, 19] : [15, 23],
        side = (U) => (U > 12 ? spread(L, U, ['door', U > 16 ? lowMain(L) : 'side'], 1, U > 16 ? 3 : 2).map((q) => (q.type == 'door' ? { ...q, v: 0 } : q)) : [mid(L, U, 'side', 1)]),
        low = [side(gap[0] - 1), side(D - 1 - gap[1])],
        q = jettied(k, L, X, D, low, [mid(L, gap[0], 'side', 1), { ...mid(L, 8, 'accent', 1), u: gap[0] + floor((8 - wide(L, 'accent')) / 2) }, { ...mid(L, D - gap[1], 'side', 1), u: gap[1] + floor((D - gap[1] - 2) / 2) }], gap);
      // Braces in the corners of the passage, at both ends.
      for (const face of [k.side(2, 1, X - 1, gap[0], 1), k.side(2, -1, 1, gap[0], 1)]) for (const e of [0, 1]) face.half(4 * e, 2, L.band, e, 1, -2);
      if (!flatLook(L)) k.crossGable(q.S.front, gap[0] - 2, 12, 8, L, X / 2), k.dormer(q.S.front, flip ? D - 9 : 5, 9, L);
      chimney(k, 2, X / 2 - 1, flip ? D - 6 : 2, q.top, L);
      sign(k, X + 4, flip ? -1 : D + 5, L), barrels(k, X + 1, flip ? 3 : gap[1] + 3); // where no door is
      path(k, X, X + 6, gap[0] + 2, L);
    },
    // A chalet: its gable stands far out over the road on posts, with a gallery under it.
    i3(k, L, r) {
      const X = 18,
        D = 16,
        out = 4,
        G = { ...L, wall: L.stone == L.wall ? L.stone2 : L.stone },
        body = { x0: 0, z0: 0, x1: X, z1: D },
        flip = r() < 0.5,
        rows = { back: plainRow(L, D, 1), left: plainRow(L, X, 1), right: plainRow(L, X, 1) };
      F.frames(F.mend(G));
      const light = F.FAMILIES[G.family].side == 'shutters' ? 'plain' : 'side', // clear of the brackets under the gallery
        low = spread(G, D, flip ? [light, under(G)] : [under(G), light], 1, 4).map((q) => (q.type == light ? q : { ...q, v: 0, over: true })),
        S = k.body({ ...body, V: 6, front: low, ...rows }, G),
        U = k.body({ ...body, y0: 7, V: flatLook(L) ? 9 : 8, foot: false, front: spread(L, D, ['side', 'side'], 1, 4), ...rows }, L);
      if (flatLook(L)) roof(k, 0, body, 16, L);
      else {
        const top = k.gable(0, [-2, D + 2], [-1, X + out], 14, L, { ends: ['light', 'light'] });
        k.box(X, 13, -1, X + out, 14, D + 1, L.band); // the ceiling over the gallery
        chimney(k, 0, 3, D / 2 - 1, top, L);
      }
      balcony(k, U.front, 1, 0, D - 2, L);
      const post = L.bar == 40 || F.far(L.wall, 40) > 20 ? 40 : 2; // as the posts of its rail
      for (const u of [1, D - 1]) k.rod(1, X + 2, 0, u, flatLook(L) ? 7 : 13, post);
      const d = low.find((q) => q.type != light);
      k.steps(S.front, d.u - 1, wide(L, d.type) + 2, L);
      sign(k, X + 6, D + 4, L), barrels(k, X + 3, flip ? 1 : D - 4);
    },
    // Low and long, a porch on posts all along its front, dormers in its roof.
    i4(k, L, r) {
      const W = 14,
        D = 30,
        V = 9,
        body = { x0: 0, z0: 0, x1: W, z1: D },
        low = spread(L, D, ['side', lowMain(L), 'door', lowMain(L), 'side'].filter((t, i) => wide(L, 'main') < 3 || i % 4), 1).map((q) => (q.type == 'door' ? { ...q, type: under(L), v: 0, over: true } : q)),
        S = k.body({ ...body, V, front: low, back: plainRow(L, D, 1), left: plainRow(L, W, 1), right: plainRow(L, W, 1) }, L),
        top = roof(k, 2, body, V + 1, L);
      if (!flatLook(L)) for (const u of [3, D / 2 - 2, D - 7]) k.dormer(S.front, u, V, L);
      chimney(k, 2, W / 2 - 1, 2, top, L), chimney(k, 2, W / 2 - 1, D - 6, top, L);
      // The porch: a floor, a sloping roof (clay: a flat one) and posts in the gaps between the openings.
      k.box(W, 0, 1, W + 5, 1, D - 1, L.stone);
      flatLook(L) ? k.box(W - 1, 7, 1, W + 5, 8, D - 1, L.roof) : S.front.lean(1, 6, D - 2, L.roof);
      k.beam(2, 0, W + 3, 7, 2, D - 4, L.lintel);
      const gaps = low.slice(1).map((q, i) => floor((low[i].u + wide(L, low[i].type) + q.u) / 2));
      for (const u of [2, ...gaps, D - 2]) k.rod(1, W + 4, 1, u, 6, 40);
      sign(k, W + 6, D + 5, L), barrels(k, W + 6, 3);
    },
  };

  // ==== towers =======================================================================================================
  // A flag on a pole from y.
  const flag = (k, x, z, y, L) => {
    k.rod(1, x, y, z, 4, 40), k.rod(1, x, y + 6, z, 1, 40);
    for (const e of [4, 5]) k.beam(2, 1, x, y + e, z, 4, e == 4 ? L.leaf : L.roof);
  };
  const slits = (u, ...vs) => vs.map((v) => ({ type: 'slit', u, v }));
  // A clock 8 across standing a tile out of the side s with its middle at (u, v): a mark at every quarter, and three
  // o'clock on every side. White with brown hands, or navy with golden ones on a light wall.
  const clock = (k, s, u, v, L) => {
    const [face, hand] = F.far(L.wall, 2) >= 20 ? [2, 40] : [C.navy, 3],
      right = (s.l == 2) == s.out > 0 ? -2 : 0; // whose right hand is where u falls
    for (const a of [0, 1]) for (const b of [0, 1]) s.arc(u - 4 + 4 * a, v - 4 + 4 * b, face, 1 - a, 1 - b, 1);
    s.rodV(u, v, 3, hand, false, 1), s.rodH(u + right, v, 2, hand, false, 1);
    s.rodV(u, v - 4, 1, hand, false, 1);
    for (const e of [-4, 3]) s.rodH(u + e, v, 1, hand, false, 1);
  };
  const TOWER = {
    // A slim shaft of stone with a room of plaster standing out over it, its windows on all four sides.
    l1(k, L, r) {
      const G = masonry({ ...L, stone2: L.stone }),
        T = r.int(18, 21),
        q = { x0: 2, z0: 2, x1: 10, z1: 10 };
      const S = k.body({ x0: 1, z0: 1, x1: 11, z1: 11, V: 6, front: [mid(L, 10, 'plank', 0)] }, G);
      k.box(0, 7, 0, 12, 8, 12, G.band);
      k.body({ ...q, y0: 8, V: T - 8, foot: false, trim: T - 8, front: slits(3, 1), left: slits(4, 5), right: slits(4, 5), back: slits(3, 1) }, G);
      // The room rests on beams that reach out from the shaft.
      for (const s of Object.values(k.sides(2, 2, 10, 10, T))) for (const u of [1, 4, 7]) s.rodOut(u, -1, 2, 40);
      k.box(-1, T, -1, 13, T + 1, 13, L.band);
      const room = { x0: 0, z0: 0, x1: 12, z1: 12 },
        win = [mid(L, 12, 'side', 1)];
      k.body({ ...room, y0: T + 1, V: 7, foot: false, front: win, back: win, left: win, right: win }, L);
      if (flatLook(L)) parapet(k, room, T + 8, L, true), dome(k, 6, 6, T + 9, L);
      else if (r() < 0.5) k.cap(0, 0, 12, T + 9, L, null), needle(k, 6, 6, T + 11, L, false, 12);
      else flag(k, 6, 6, k.cap(0, 0, 12, T + 9, L, null) - 1, L);
      k.steps(S.front, 3, 4, L);
    },
    // Stone all the way up to battlements, a turret for the stairs on one corner.
    l2(k, L, r) {
      const G = masonry({ ...L, stone2: L.stone }),
        T = r.int(23, 25),
        q = { x0: 0, z0: 0, x1: 10, z1: 10 };
      const S = k.body({ ...q, V: T, trim: T, front: [mid(G, 10, 'plank', 0), { type: 'gothic', u: 4, v: 9 }], left: slits(4, 4, 13), right: slits(5, 7, 15), back: slits(4, 10), bands: { front: [7], back: [7], left: [7], right: [7] } }, G);
      for (const s of Object.values(k.sides(0, 0, 10, 10, T + 1))) for (const u of [0, 3, 6, 9]) s.fin(u, -5, 4, G.band);
      k.box(-1, T + 1, -1, 11, T + 2, 11, G.wall);
      parapet(k, { x0: -1, z0: -1, x1: 11, z1: 11 }, T + 2, G, false);
      // The turret, a room on the roof with a cap of its own.
      const y = T + 3;
      k.box(0, y, 0, 6, y + 6, 6, G.wall);
      const t = k.sides(0, 0, 6, 6, y);
      for (const s of [t.front, t.right]) s.boardV(3, 1, 4, C.black);
      k.box(-1, y + 6, -1, 7, y + 7, 7, G.band);
      flatLook(L) ? dome(k, 3, 3, y + 7, L) : needle(k, 3, 3, y + 7, L);
      flag(k, 9, 9, y, L);
      k.steps(S.front, 3, 4, G);
    },
    // A watchtower of timber: a cabin with a gallery on four legs with braces, a ladder up to it.
    l3(k, L, r) {
      const H = r.int(12, 15),
        c = 40,
        legs = [[1, 1], [9, 1], [1, 9], [9, 9]];
      for (const [x, z] of legs) pier(k, x, z, 0, H, c);
      const S = k.sides(1, 1, 11, 11, 0);
      for (const s of Object.values(S)) {
        s.boardH(1, floor(H / 2) - 1, 8, c);
        for (const e of [0, 1]) s.half(2 + 2 * e, H - 4, c, e, 1, -1), s.half(1 + 4 * e, floor(H / 2) - 5, c, e, 1, -1);
      }
      k.box(-1, H, -1, 13, H + 1, 13, L.band);
      for (const s of Object.values(k.sides(-1, -1, 13, 13, H + 1))) {
        for (const u of [1, 4, 7, 10, 13]) s.rodV(u, 0, 2, 40, false, -1);
        s.shelf(0, 2, 14, L.corner, -1);
      }
      const room = { x0: 2, z0: 2, x1: 10, z1: 10 },
        win = [{ type: 'plain', u: 3, v: 1 }];
      k.body({ ...room, y0: H + 1, V: 7, foot: false, front: [{ type: 'plank', u: 3, v: 0 }], back: win, left: [], right: [] }, L);
      if (flatLook(L)) parapet(k, room, H + 8, L, true);
      else if (F.lookName(L) == 'east' || r() < 0.4) k.box(-2, H + 7, -2, 14, H + 8, 14, L.verge), k.rod(1, 6, k.hipped(-2, -2, 14, 14, H + 8, L) - 1, 6, 4, 40);
      else roof(k, 2, room, H + 8, L, ['gable', 'gable']), flag(k, 13, 13, H + 3, L);
      // The ladder.
      for (const z of [4, 7]) k.rod(1, 13, 0, z, H + 3, c == 40 ? 40 : 1);
      for (let y = 1; y < H; y += 2) k.rod(2, 13, y, 4, 3, 40);
    },
    // The clock tower of a town.
    l4(k, L, r) {
      const T = r.int(24, 27),
        q = { x0: 0, z0: 0, x1: 12, z1: 12 },
        lights = [{ type: 'side', u: 5, v: 8 }],
        S = k.body({ ...q, V: T, trim: T, front: [mid(L, 12, 'double', 0), ...lights], left: [...slits(5, 2), ...lights], right: [...slits(6, 2), ...lights], back: lights, bands: { front: [6], back: [6], left: [6], right: [6] } }, L);
      for (const s of Object.values(S)) clock(k, s, 6, T - 6, L);
      if (flatLook(L)) parapet(k, q, T + 1, L, true), dome(k, 6, 6, T + 2, L);
      else k.cap(0, 0, 12, T + 2, L, null), needle(k, 6, 6, T + 4, L, false, 12);
      k.steps(S.front, 3, 6, L);
    },
    // A minaret of the desert: three stages, each narrower than the one below, a parapet round every one and a dome.
    l5(k, L, r) {
      const a = r.int(14, 16),
        S = k.body({ x0: 0, z0: 0, x1: 14, z1: 14, V: a, front: [mid(L, 14, 'double', 0, { over: true }), mid(L, 14, 'side', 8)], left: slits(6, 3), right: slits(7, 5), back: slits(6, 6), corners: { front: [0, 0], back: [0, 0], left: [0, 0], right: [0, 0] } }, L);
      let y = a + 1;
      parapet(k, { x0: 0, z0: 0, x1: 14, z1: 14 }, y, L, true);
      const b = { x0: 2, z0: 2, x1: 12, z1: 12 };
      k.body({ ...b, y0: y + 1, V: 11, foot: false, trim: 11, front: [mid(L, 10, 'side', 4)], left: [mid(L, 10, 'side', 4)], right: [mid(L, 10, 'side', 4)], back: [mid(L, 10, 'plain', 4)] }, L);
      y += 12;
      parapet(k, b, y, L, true);
      // The lantern: four posts under a slab, the dome on it.
      for (const x of [3, 9]) for (const z of [3, 9]) pier(k, x, z, y + 1, y + 7, L.corner == L.wall ? L.band : L.corner);
      k.box(2, y + 7, 2, 12, y + 8, 12, L.band);
      dome(k, 7, 7, y + 8, L);
      k.steps(S.front, 4, 6, L);
    },
  };
  // Which of them suit a look: domes on clay, timber where there are woods.
  const towers = (L) => ({ adobe: ['l5', 'l5', 'l1', 'l4'], sandstone: ['l2', 'l1', 'l4'], castle: ['l1', 'l2', 'l4'], marble: ['l4', 'l1', 'l2'], east: ['l3', 'l3', 'l1'] })[F.lookName(L)] ?? ['l1', 'l2', 'l3', 'l4'];

  // ==== wells ========================================================================================================
  // A round shaft 8 x 8 with its middle at (4, 4), h rings high from y, water in it.
  const basin = (k, y, h, c, water = C.navy) => {
    round(k, 'BlockOuterCorner', 4, 4, y, water);
    for (let i = 0; i < h; i++) round(k, 'BlockInnerCorner', 4, 4, y + i, c);
  };
  const WELL = {
    // The well of a village: a small shaft of stone with lighter corners and coping on eight-sided paving, a rope into the
    // water from a roller with a crank, and a roof 8 wide on two posts.
    w1(k, L) {
      const c = L.stone,
        d = L.stone2 != c ? L.stone2 : c == 2 ? 1 : 2,
        S = k.sides(1, 1, 7, 7, 0);
      k.disc(4, 4, 12, 0, d);
      for (const s of Object.values(S)) {
        for (const u of [0, 2]) s.plate(u, 0, c);
        for (const u of [0, 5]) s.boardV(u, 0, 4, d);
        s.shelf(0, 4, 6, c, -1), s.shelf(-1, 4, 8, d);
      }
      k.box(2, 2, 2, 6, 3, 6, C.navy);
      for (const z of [1, 7]) for (const x of [3, 5]) k.rod(1, x, 4, z, 4, 40);
      k.rod(2, 4, 6, 1, 7, 40), k.rod(1, 4, 5, 8, 1, 40);
      for (const z of [1, 7]) k.rod(0, 3, 6, z, 2, 40);
      k.rod(1, 4, 3, 4, 3, 40, true), k.prop(1882, 6, 4, 6);
      if (flatLook(L)) return k.box(0, 8, 0, 8, 9, 8, L.wall), k.box(1, 9, 1, 7, 10, 7, L.roof);
      // Triangles 4 high in pairs, the outer ones the raised edge.
      const e = k.side(0, 1, 9, 0, 8);
      for (let p = 0; p > -10; p--) for (const a of [0, 1]) e.half(4 * a, 0, p == 0 || p == -9 ? L.verge : L.roof, 1 - a, 0, p);
    },
    // A fountain: a broad basin on a step, a column and an upper bowl.
    w2(k, L) {
      const c = L.stone,
        d = L.stone2 == c ? (c == 2 ? 1 : 2) : L.stone2;
      k.disc(4, 4, 14, 0, d, false);
      basin(k, 1, 2, c, C.teal);
      pier(k, 3, 3, 1, 7, d);
      round(k, 'BlockOuterCorner', 4, 4, 6, c);
      k.box(2, 7, 2, 6, 8, 6, d);
      k.helm(2, 8, 2, { roof: L.roof, verge: d }), k.rod(1, 4, 9, 4, 4, 40);
    },
    // A pump over a trough on paving.
    w3(k, L) {
      const c = L.stone;
      k.box(0, 0, 0, 8, 1, 12, c);
      k.box(3, 1, 2, 7, 2, 10, C.teal);
      for (const s of Object.values(k.sides(3, 2, 7, 10, 1))) for (const v of [0, 1]) s.boardH(0, v, s.l == 2 ? 8 : 4, 40);
      pier(k, 1, 5, 1, 7, L.band == c ? L.corner : L.band);
      k.box(0, 7, 4, 4, 8, 8, L.roof);
      k.rod(0, 3, 4, 6, 2, 40), k.rod(1, 5, 3, 6, 1, 40), k.rod(2, 2, 5, 2, 3, 40);
      k.prop(1882, 6, 1, 1), k.prop(1881, 2, 1, 10);
    },
    // A well house: four posts on two steps under four gables.
    w4(k, L) {
      k.box(-3, 0, -3, 11, 1, 11, L.stone);
      basin(k, 1, 2, L.stone2 == L.stone ? (L.stone == 2 ? 1 : 2) : L.stone2);
      for (const x of [-2, 8]) for (const z of [-2, 8]) pier(k, x, z, 1, 7, L.corner);
      const q = { x0: -2, z0: -2, x1: 10, z1: 10 };
      for (const s of Object.values(k.sides(-2, -2, 10, 10, 1))) for (const e of [0, 1]) s.half(2 + 4 * e, 2, L.corner, e, 1, -1);
      if (flatLook(L)) k.box(-3, 7, -3, 11, 8, 11, L.band), dome(k, 4, 4, 8, L);
      else k.cap(q.x0, q.z0, 12, 8, L, null), k.rod(1, 4, 13, 4, 5, 40);
      k.rod(1, 4, 5, 4, 2, 40), k.rod(2, 4, 5, 3, 2, 40);
    },
  };

  // ==== market halls =================================================================================================
  // A stall 6 long: a counter under a striped awning on two posts, at x with its front along +x.
  const stall = (k, x, z, L, a, b) => {
    k.box(x - 1, 0, z, x + 3, 2, z + 6, 40);
    for (const e of [0, 6]) k.rod(1, x + 3, 0, z + e, 5, 40), k.rod(1, x, 0, z + e, 6, 40);
    for (let i = 0; i < 6; i++) k.beam(0, 2, x - 1, 5, z + i, 5, i % 2 ? a : b);
    k.prop(1881, x + 1, 2, z + 1), k.prop(1881, x + 1, 2, z + 2), k.prop(1882, x + 1, 2, z + 4), k.prop(1882, x + 2, 2, z + 5);
  };
  // A small tower with a clock on the ridge at height top, its middle at (x, z).
  const clockTurret = (k, x, z, top, L) => {
    const y = top - 5,
      q = { x0: x - 5, z0: z - 5, x1: x + 5, z1: z + 5 },
      S = k.body({ ...q, y0: y, V: 15, foot: false, trim: 15 }, L);
    for (const s of Object.values(S)) clock(k, s, 5, 10, L);
    flatLook(L) ? (k.box(x - 6, y + 15, z - 6, x + 6, y + 16, z + 6, L.band), dome(k, x, z, y + 16, L)) : k.cap(q.x0, q.z0, 10, y + 16, L, 'rod');
  };
  // An arch 8 wide one can walk through, as deep as its piers.
  F.WINDOWS.arcade = { w: 8, h: 8, draw({ s, L, u, v }) {
    for (let p = 0; p > -4; p--) for (const a of [0, 1]) s.hollow(u + 4 * a, v + 4, L.wall, a, 1, p);
  } };
  const MARKET = {
    // A hall of plaster over an open ground floor of posts and braces.
    t1(k, L, r) {
      const X = 14,
        D = 30,
        c = L.corner == L.wall ? L.band : L.corner,
        n = 5;
      k.box(0, 0, 0, X, 1, D, L.stone);
      const at = Array.from({ length: n }, (_, i) => Math.round((i * (D - 2)) / (n - 1)));
      for (const x of [0, X - 2]) for (const z of at) pier(k, x, z, 1, 8, c);
      for (const s of [k.side(2, 1, X, 0, 1), k.side(2, -1, 0, 0, 1)]) for (let i = 1; i < n; i++) s.half(at[i - 1] + 2, 3, c, 0, 1, -1), s.half(at[i] - 4, 3, c, 1, 1, -1);
      k.box(-1, 8, -1, X + 1, 9, D + 1, L.band);
      const up = { x0: 0, z0: 0, x1: X, z1: D },
        S = k.body({ ...up, y0: 9, V: 8, foot: false, front: spread(L, D, ['side', 'accent', 'accent', 'side'], 2), back: plainRow(L, D, 1), left: [mid(L, X, 'side', 1)], right: [mid(L, X, 'side', 1)] }, L),
        top = roof(k, 2, up, 17, L);
      if (!flatLook(L)) k.dormer(S.front, 3, 8, L), k.dormer(S.front, D - 7, 8, L);
      clockTurret(k, X / 2, D / 2, flatLook(L) ? top + 2 : top, L);
      // Goods between the posts.
      for (const z of [at[0] + 3, at[2] + 3]) k.box(5, 1, z, 9, 2, z + 4, 40), k.prop(1881, 6, 2, z + 1), k.prop(1882, 7, 2, z + 2), k.prop(1881, 8, 2, z + 3);
      barrels(k, X + 2, 2);
    },
    // An open arcade of stone with the shops behind it, tall windows above and a stepped gable in the middle.
    t2(k, L, r) {
      const X = 14,
        D = 36,
        G = masonry({ ...L, stone2: L.stone }),
        q = { x0: 0, z0: 0, x1: X, z1: D },
        gates = [0, 1, 2].map((i) => ({ type: 'arcade', u: 4 + 10 * i, v: 0 }));
      const A = k.body({ ...q, V: 10, trim: 10, front: gates, back: plainRow(L, D, 2), left: [mid(L, X, 'plain', 2)], right: [mid(L, X, 'plain', 2)] }, G);
      // Behind the arches: a wall with a shop to each side of the door, and what they sell put out in front.
      k.facade(k.side(2, 1, X - 5, 1, 1), D - 2, 10, [{ type: 'shop', u: 3, v: 0, w: 6 }, { ...mid(L, D - 2, 'lights', 0) }, { type: 'shop', u: D - 11, v: 0, w: 6 }], L, { corners: [0, 0] });
      k.steps(A.front, D / 2 - 4, 8, G);
      for (const z of [6, D - 10]) k.box(X - 4, 1, z, X, 2, z + 4, 40), k.prop(1881, X - 1, 2, z + 1), k.prop(1882, X - 2, 2, z + 2), k.prop(1881, X - 1, 2, z + 3);
      k.box(-1, 11, -1, X + 1, 12, D + 1, G.band);
      const S = k.body({ ...q, y0: 12, V: 8, foot: false, front: [...spread(L, 12, ['side'], 1), { ...mid(L, D, 'accent', 2) }, ...spread(L, 12, ['side'], 1).map((o) => ({ ...o, u: o.u + D - 12 }))], back: plainRow(L, D, 1), left: [mid(L, X, 'side', 1)], right: [mid(L, X, 'side', 1)] }, L);
      const top = roof(k, 2, q, 20, L);
      crowGable(k, S.front, D / 2 - 8, 16, 8, L);
      if (!flatLook(L)) for (const p of [0, 1]) S.front.shelf(D / 2 - 9, 7, 18, L.lintel, p);
      if (!flatLook(L)) k.dormer(S.front, 4, 8, L), k.dormer(S.front, D - 8, 8, L);
      clock(k, k.side(2, 1, X + 1, 0, 12), D / 2, 12, L);
      chimney(k, 2, X / 2 - 1, 2, top, L), chimney(k, 2, X / 2 - 1, D - 6, top, L);
    },
    // Only a great roof on posts, stalls under it and before it.
    t3(k, L, r) {
      const X = 14,
        D = 28,
        c = L.corner == L.wall ? L.band : L.corner;
      k.box(-1, 0, -1, X + 1, 1, D + 1, L.stone);
      for (const x of [0, X - 2]) for (const z of [0, 9, 17, 26]) pier(k, x, z, 1, 9, c);
      const at = [0, 9, 17, 26];
      for (const s of [k.side(2, 1, X, 0, 1), k.side(2, -1, 0, 0, 1)]) for (let i = 1; i < 4; i++) s.half(at[i - 1] + 2, 4, c, 0, 1, -1), s.half(at[i] - 4, 4, c, 1, 1, -1);
      for (const s of [k.side(0, 1, D, 0, 1), k.side(0, -1, 0, 0, 1)]) s.half(2, 4, c, 0, 1, -1), s.half(X - 6, 4, c, 1, 1, -1);
      k.box(0, 9, 0, X, 10, D, L.band);
      const top = roof(k, 2, { x0: 0, z0: 0, x1: X, z1: D }, flatLook(L) ? 12 : 11, L);
      if (!flatLook(L)) turret(k, X / 2, D / 2, top, L, false);
      const stripes = [[33, 2], [36, 2], [38, 2], [34, 2]],
        first = r.int(0, 3);
      [1, 10, 19].forEach((z, i) => stall(k, X + 3, z, L, ...stripes[(first + i) % 4]));
      for (const z of [4, 14, 21]) k.box(5, 1, z, 9, 3, z + 4, 40), k.prop(1881, 6, 3, z + 1), k.prop(1882, 7, 3, z + 2), k.prop(1881, 7, 3, z + 3);
    },
  };

  // ==== rows of town houses ==========================================================================================
  // A gable that goes up in steps in front of a roof, w wide (a multiple of 4) from u, on a wall whose top is at v, with a
  // ledge on the top one.
  const crowGable = (k, s, u, w, v, L) => {
    const cap = F.far(L.verge, L.wall) >= 20 ? L.verge : L.corner;
    for (let a = 0; a < w / 2; a += 2) {
      s.box(u + a, v + a - 1, 0, u + w - a, v + a + 3, 1, L.wall);
    }
    for (const p of [-1, 0, 1]) s.shelf(u + w / 2 - 3, v + w / 2 + 1, 6, cap, p);
  };
  // One house of a row, w wide from z0 with its front at x1. form: 'gable' to the road, 'steps' (a stepped gable) or
  // 'eave' with a dormer. n: its floors. ends: whether nothing stands on its low and its high side. hidden: whether both
  // neighbours are deeper and higher, so that no wall is needed there.
  const terrace = (k, L, z0, w, x0, x1, n, form, ends, hidden, r) => {
    const V = 6 * n + 1 + (flatLook(L) ? (x0 ? 2 : 1) : form == 'eave' ? 1 : 0),
      q = { x0, z0, x1, z1: z0 + w },
      up = [],
      dw = wide(L, 'door'),
      flip = r() < 0.5,
      two = dw + 5 <= w - 6, // room for a window beside the door
      door = { type: 'door', u: !two ? floor((w - dw) / 2) : flip ? w - 3 - dw : 3, v: 0 },
      end = Array.from({ length: n }, (_, i) => mid(L, x1 - x0, 'plain', 6 * i + 1));
    for (let i = 1; i < n; i++) up.push(...(wide(L, 'side') < 3 && i % 2 && w > 12 ? [4, w - 4 - wide(L, 'side')].map((u) => ({ type: 'side', u, v: 6 * i + 1 })) : [mid(L, w, i == 1 ? 'accent' : 'side', 6 * i + 1)]));
    const S = k.body({ ...q, V, front: [door, ...(two ? [{ type: 'side', u: flip ? 4 : w - 4 - wide(L, 'side'), v: 1 }] : []), ...up], back: Array.from({ length: n }, (_, i) => mid(L, w, 'plain', 6 * i + 1)), left: ends[0] ? end : [], right: ends[1] ? end : [], skip: ['left', 'right'].filter((_, i) => hidden && !ends[i]), bands: { front: r() < 0.5 ? [5] : [] } }, L);
    k.steps(S.front, door.u - 1, dw + 2, L);
    if (flatLook(L)) return parapet(k, q, V + 1, L, 'front');
    if (form == 'eave') {
      const top = roof(k, 2, q, V + 1, L);
      k.dormer(S.front, floor(w / 2) - 2, V, L);
      return chimney(k, 2, floor((x0 + x1) / 2) - 1, flip ? z0 + 2 : z0 + w - 6, top, L);
    }
    const top = k.gable(0, [z0 - 1, z0 + w + 1], [x0 - 1, form == 'steps' ? x1 : x1 + 1], V + 1, L, { ends: ['gable', form == 'steps' ? 'open' : 'gable'] });
    if (form == 'steps') crowGable(k, S.front, 0, w, V, L);
    if (r() < 0.6) chimney(k, 0, 3, z0 + w / 2 - 1, top, L);
  };
  // Looks for the houses of a row: the one given, then others of the same style, neighbours never with the same wall or roof.
  // The looks of stone have too few schemes for a row, so they share theirs (F.few: a map has said which it wants).
  const STONE = ['castle', 'marble', 'sandstone'];
  const palette = (L, r, n) => {
    const name = F.lookName(L),
      schemes = STONE.includes(name) && !F.few ? STONE.flatMap((s) => F.SCHEMES[s]) : F.SCHEMES[name],
      base = { ...root.TM.autodecoLand.LOOKS[name][0], stock: L.stock, style: name },
      families = Object.keys(F.FAMILIES).filter((f) => F.FAMILIES[f].looks.includes(name) && !F.FAMILIES[f].tall),
      out = [L];
    let left = schemes.filter((s) => s[0] != L.wall || s[3] != L.roof);
    while (out.length < n) {
      const last = out[out.length - 1],
        fit = left.filter((s) => s[0] != last.wall && s[3] != last.roof),
        s = r.pick(fit.length ? fit : left.length ? left : schemes);
      left = left.filter((o) => o != s);
      out.push(F.dress(base, s, families.length ? r.pick(families) : 'town'));
    }
    return out;
  };
  const rowOf = (k, L, r, forms, floors, widths) => {
    let z = 0;
    palette(L, r, forms.length).forEach((G, i) => {
      const x1 = 14 + 2 * (i % 2);
      terrace(k, G, z, widths[i], -2 * (i % 2), x1, floors[i], forms[i], [!i, i == forms.length - 1], !(i % 2) && floors[i] < floors[1], r);
      z += widths[i];
    });
  };
  const ROW = {
    // Gables to the road, each of another height.
    r1: (k, L, r) => rowOf(k, L, r, Array(r.int(3, 4)).fill('gable'), r.pick([[2, 3, 2, 3], [3, 2, 3, 2]]), [12, 12, 12, 12]),
    // Stepped gables between plain ones.
    r2: (k, L, r) => rowOf(k, L, r, ['steps', 'gable', 'steps'], r.pick([[2, 3, 2], [3, 2, 3]]), [12, 12, 12]),
    // Eaves to the road with dormers, a tall gable among them.
    r3: (k, L, r) => rowOf(k, L, r, ['eave', 'steps', 'eave'], [2, 3, 2], [14, 12, 14]),
  };

  // ==== the kinds ====================================================================================================
  // turn: changes the look first. suits: which of the forms go with a look, all if not given.
  const add = (kind, forms, turn = (L) => L, suits = () => Object.keys(forms)) => {
    BUILDINGS[kind] = (r, look, form) => {
      const L = turn(F.style(look, r, kind), r),
        k = F.kit(L);
      forms[suits(L).includes(form) ? form : r.pick(suits(L))](k, L, r);
      return { k };
    };
    F.FORMS[kind] = Object.keys(forms);
  };
  add('church', CHURCH, (L, r) => (['timber', 'alpine'].includes(F.lookName(L)) && r() < 0.4 ? masonry(L) : L));
  for (const kind of ['manor', 'inn', 'tower', 'market', 'row']) F.STOREYS.add(kind);
  add('manor', MANOR);
  add('inn', INN);
  add('tower', TOWER, undefined, towers);
  add('well', WELL);
  add('market', MARKET);
  add('row', ROW);
})();
