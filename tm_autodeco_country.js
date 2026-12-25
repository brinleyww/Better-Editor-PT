// Auto deco's buildings of the country and the coast: barns, windmills, lighthouses, castles, camps and alpine chalets, on
// the kit of tm_autodeco_facade.js. Loaded after tm_autodeco_houses.js.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    { BUILDINGS, C, solid } = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { abs, min, max, floor } = Math;

  // ==== shared here ==================================================================================================
  // A look with some of its colours changed, the rest made to go with them again. Stock rods are grey or sand: on a wall
  // of that colour the bars of its windows take the other one.
  const paint = (L, change) => {
    const G = F.mend({ ...L, ...change }),
      seen = G.bar == 3 || G.bar == 40 ? 3 : 1;
    if (G.stock && seen == G.wall) G.bar = 4 - seen;
    return F.frames(G);
  };
  const wide = (L, type) => {
    const t = F.FAMILIES[L.family]?.[type] ?? type;
    return (F.WINDOWS[t] ?? F.DOORS[t]).w;
  };
  // The openings spread along a wall U long, at v; margin: how far the outer ones stay from its ends.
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
  // How long a wall must be for them, gap apart.
  const need = (L, types, gap = 3, margin = 4) => 2 * margin + types.reduce((n, t) => n + wide(L, t) + gap, -gap);
  // As many of the lighter windows as go on a wall U long with room between them.
  const row = (L, U, v, pitch = 7) => spread(L, U, Array(max(1, floor((U - 4) / (wide(L, 'side') + pitch - 2)))).fill('side'), v);
  // A triangle a tile thick and 4 by 4 standing out of a wall, its outer edge at p: under a thing that sticks out, or
  // (top) as the sloping head of a buttress.
  const brace = (k, s, u, v, c, p = 2, top = false) => {
    const q = (o, h) => {
        const a = [0, h, 0];
        a[s.n] = s.out > 0 ? o : 1 - o;
        return a;
      },
      d = [4, 4, 4],
      e = top ? 0 : 1;
    d[s.l] = 1;
    k.put(solid('HalfBlock', d, [q(0, 0), q(0, 1), q(1, e)], [q(1, 1 - e)]), ...s.at(s.back(p, 4), v, u), c);
  };

  // Glass and doors drawn by hand keep their colours, as those of facade() do.
  const keeper = (k) => (draw) => {
    const n = k.parts.length;
    draw();
    for (let i = n; i < k.parts.length; i++) k.fixed.add(k.parts[i]);
  };

  // A farm's gate of two leaves: each a square of four triangles in two colours, the old way of painting them, between a
  // plank over and one under it. 8 wide and 6 high, or one leaf of 4; 4 high it has no planks.
  F.DOORS.gate = { w: 8, h: 6, draw({ k, s, keep, L, u, v, w, h }) {
    const cross = [L.lintel, C.white, C.brown].find((c) => F.far(c, L.door) >= 20),
      side = (i) => {
        const q = (a, b) => (s.l == 2 ? [0, b, a] : [a, b, 0]),
          d = [1, 4, 1];
        d[s.l] = 2;
        return solid('QuarterBlock', d, [q(i, 0), q(i, 1)], [q(1 - i, 0), q(1 - i, 1)]);
      };
    const e0 = v + (h - 4) / 2; // where the square begins
    keep(() => {
      for (let a = u; a < u + w; a += 4) {
        if (h > 4) for (const e of [v, v + h - 1]) s.row(a, e, L.door);
        s.tip(a, e0, cross), s.tip(a, e0 + 2, cross, 0, true);
        for (const i of [0, 1]) k.put(side(i), ...s.at(s.back(0, 1), e0, a + 2 * i), L.door);
      }
    });
    for (const a of [u - 1, u + w]) s.boardV(a, v, h, L.lintel);
    s.boardH(u - 1, v + h, w + 2, L.lintel);
    if (h > 4) for (const e of [v + 1, v + h - 1]) s.rodH(u, e, w, L.jamb);
    if (w > 4) s.rodV(u + w / 2, v, h, L.jamb);
  } };

  // A square bar w tiles thick along l (0 x, 1 y, 2 z) from (x, y, z), len long (4 or more): boards on its four sides.
  const bar = (k, l, x, y, z, len, c, w = 1) => {
    const [a, b] = [0, 1, 2].filter((i) => i != l);
    for (const [m, n] of [[a, b], [b, a]])
      for (const e of [0, w])
        for (let i = 0; i < w; i++) {
          const q = [x, y, z];
          (q[m] += i), (q[n] += e);
          k.beam(l, m, ...q, len, c);
        }
  };
  // One corner (a, b: 0 low, 1 high along x and z) of a round or eight-sided thing w across round (x, z), a tile high at y.
  const corner = (k, x, z, w, a, b, y, c, round = true) =>
    k.put(solid(round ? 'BlockOuterCorner' : 'HalfBlock', [4, 1, 4], [[1 - a, 0, 1 - b], [a, 0, 1 - b], [1 - a, 0, b]], [[a, 0, b]]), a ? x + w / 2 - 4 : x - w / 2, y, b ? z + w / 2 - 4 : z - w / 2, c);
  const CORNERS = [[0, 0], [0, 1], [1, 0], [1, 1]];
  // A round slab 8 across, smaller than k.disc() goes.
  const plate = (k, x, z, y, c) => CORNERS.forEach(([a, b]) => corner(k, x, z, 8, a, b, y, c));
  // The rim of one 12 to 16 across, for a course round something of less width.
  const ring = (k, x, z, w, y, c, round) => {
    CORNERS.forEach(([a, b]) => corner(k, x, z, w, a, b, y, c, round));
    for (const s of Object.values(k.sides(x - w / 2, z - w / 2, x + w / 2, z + w / 2, y))) for (const u of F.run(4, w - 4)) s.row(u, 0, c);
  };
  // A fence of posts and two rails along l from (x, z), len long, even.
  const fence = (k, l, x, z, len) => {
    for (let i = 0; i <= len; i += 2) k.rod(1, x + (l ? 0 : i), 0, z + (l ? i : 0), 2, 40);
    for (const y of [1, 2]) k.rod(l, x, y, z, len, 40);
  };
  // A railing round (x0, z0)..(x1, z1) on a floor at y: brown rods and boards, or grey rods
  // under a white rail (white rods have a blue end).
  const railing = (k, x0, z0, x1, z1, y, wood) => {
    const step = wood ? 3 : 2;
    for (const s of Object.values(k.sides(x0, z0, x1, z1, y))) {
      const U = s.l == 2 ? z1 - z0 : x1 - x0;
      for (let u = 0; u < U; u += u + step + 1 > U ? U : step) s.rodV(s.out > 0 == (s.l == 2) ? u : U - u, 0, 2, wood ? 40 : 1);
      s.shelf(0, 2, U, wood ? 40 : 2, -1);
      if (wood && !k.stock) s.rodH(0, 1, U, 40, true);
    }
  };

  // ==== alpine chalets ===============================================================================================
  // A ground floor of stone or plaster, timber over it, and a flat roof full of snow that reaches far out over balconies
  // with flowers.
  const timberOver = (L, r) => paint(L, { wall: L.wall == 2 || r() < 0.5 ? 1 : 2 });
  // A light under a low gable, twice as wide as high.
  F.WINDOWS.loft = { w: 4, h: 2, draw({ s, keep, L, u, v }) {
    keep(() => { for (const e of [0, 1]) s.row(u, v + e, L.glass); });
    for (const a of [0, 1, 2, 3, 4]) s.rodV(u + a, v, 2, L.bar == 2 ? 3 : L.bar); // short white ones would show their blue end
    for (const e of [-1, 2]) s.shelf(u - 1, v + e, 6, L.lintel);
  } };
  // Such a roof over walls W apart across its ridge (axis l) and D long, their low corner at a0 across and d0 along, their
  // top at y. o: how far the eaves hang over (W + 2 * o a multiple of 8); reach: how far it stands out past each end, null
  // where it runs into another wall. What stands out is as thick all the way up: a second row of wedges, upside down, under
  // the first. Each end is filled with the timber of the wall round a light, or a door where there is room for one.
  // Gives the two ends.
  const lowRoof = (k, l, { W, D, a0 = 0, d0 = 0, o = 4, y, reach = [2, 4] }, L) => {
    const n = (W + 2 * o) / 8,
      m = W / 2,
      high = (m + o) / 2 - 2, // the room under it in the middle
      [p, q] = reach.map((e) => e ?? 0);
    k.low(l, [a0 - o, a0 + W + o], [d0 - p, d0 + D + q], y, L, { walls: [0, 0], ends: [d0, d0 + D] });
    return reach.map((e, i) => {
      if (e == null) return null;
      const s = k.side(2 - l, i ? 1 : -1, d0 + (i ? D : 0), a0, y),
        light = high >= 6 ? 'lights' : high >= 4 ? 'loft' : null,
        h = light == 'lights' ? 4 : 2;
      for (let j = 0; j < 2 * n - 1; j++) {
        const u0 = max(0, 2 * j + 2 - o);
        for (const [a, b] of light && j < h ? [[u0, m - 2], [m + 2, W - u0]] : [[u0, W - u0]]) if (b - a >= 4) for (const u of F.run(a, b)) s.row(u, j, L.gable);
      }
      if (light) (F.WINDOWS[light] ?? F.DOORS[light]).draw({ k, s, keep: keeper(k), L, u: m - 2, v: 0, w: 4, h });
      for (let j = 1; j < n; j++)
        for (const side of [0, 1]) {
          const c = (a, b) => (l ? [a, b, 0] : [0, b, a]),
            u = side ? W + o - 4 * j - 4 : 4 * j - o;
          k.put(solid('BlockSlopedUp', [4, 2, 4], [c(side, 0), c(side, 1)], [c(1 - side, 0)]), ...s.at(s.back(e, 4), 2 * j - 2, u), L.roof);
        }
      return s;
    });
  };
  // A balcony along an upper floor from u, w wide, its floor at v: a rail, brackets where no opening is in their way, and
  // boxes of flowers hung on the rail with gaps between them.
  const gallery = (k, s, u, v, w, L, below, flowers = true) => {
    k.balcony(s, u, v, w, { ...L, bar: 40 }); // brown rods: of white ones it makes some grey
    const c = L.corner == L.wall ? L.lintel : L.corner,
      free = (a) => below.every((q) => a < q.u - 3 || a > q.u + wide(L, q.type) + 2);
    for (let a = u + 1, last = -9; a < u + w - 1; a++) if (a - last > 3 && free(a)) brace(k, s, a, v - 5, c), (last = a);
    if (!flowers) return;
    const n = max(1, floor((w - 1) / 8)),
      gap = (w - 6 * n) / (n + 1);
    for (let i = 0; i < n; i++) {
      const a = u + Math.round(gap * (i + 1) + 6 * i);
      s.shelf(a, v + 1, 6, L.box, 2), s.boardH(a, v + 1, 6, L.box, 3), s.shelf(a + 1, v + 2, 4, L.bloom, 2);
    }
  };
  // Firewood along a wall: the ends of the logs, row on row, before a dark back, between two posts under a board. free: it
  // stands by itself, the logs reaching through the back.
  const woodpile = (k, s, u, w, free = false) => {
    const v = -s.y0,
      from = free ? -1 : 0;
    s.box(u, v, 0, u + w, v + 4, 1, C.brown);
    for (let e = 1; e < 4; e++) for (let a = 1; a < w; a++) s.rodOut(u + a, v + e, free ? 4 : 2, 40, from);
    for (const a of [u, u + w]) s.rodV(a, v, 4, 40, false, 1);
    for (let p = from; p < from + (free ? 4 : 2); p++) s.shelf(u - 1, v + 4, w + 2, C.brown, p);
  };
  const doorOf = (list) => list.find((q) => q.type == 'door');
  // The front of a ground floor: windows a tile up, the door on the step.
  const ground = (L, U, types, margin) => spread(L, U, types, 0, margin).map((q) => (q.type == 'door' ? q : { ...q, v: 1 }));
  const turned = (list, r) => (r() < 0.5 ? list : [...list].reverse());
  const step = (k, s, q, L) => k.steps(s, wide(L, 'door') == 2 ? q.u - 1 : q.u, 4, L);

  const CHALETS = {
    // Its gable to the road, a balcony across the whole front.
    a1(k, L, r) {
      const W = 16,
        X = r.int(17, 20),
        G = timberOver(L, r),
        below = ground(G, W, turned(['door', wide(G, 'main') + wide(G, 'door') > 7 ? 'side' : 'main'], r), 3),
        S = k.body({ x0: 0, z0: 0, x1: X, z1: W, V: 7, trim: 7, front: below, back: row(G, W, 1), left: row(G, X, 1), right: row(G, X, 1) }, G),
        U = k.body({ x0: 0, z0: 0, x1: X, z1: W, y0: 8, V: 7, foot: false, trim: 7, front: spread(L, W, ['side', 'side'], 1), back: row(L, W, 1), left: row(L, X, 1), right: row(L, X, 1) }, L);
      gallery(k, U.front, 1, 0, W - 2, L, below);
      lowRoof(k, 0, { W, D: X, y: 15 }, L);
      k.chimney(0, r.int(3, 6), W / 2 + (r() < 0.5 ? 2 : -4), 17, 24, L);
      step(k, S.front, doorOf(below), G);
    },
    // A broad inn-like one with a second, small balcony up in the gable.
    a2(k, L, r) {
      const W = 24,
        X = r.int(17, 19),
        G = timberOver(L, r),
        below = ground(G, W, ['main', 'door', 'main'], 3),
        over = spread(L, W, ['side', 'side', 'side'], 1),
        S = k.body({ x0: 0, z0: 0, x1: X, z1: W, V: 7, trim: 7, front: below, back: row(G, W, 1), left: row(G, X, 1), right: row(G, X, 1) }, G),
        U = k.body({ x0: 0, z0: 0, x1: X, z1: W, y0: 8, V: 7, foot: false, trim: 7, front: over, back: row(L, W, 1), left: row(L, X, 1), right: row(L, X, 1) }, L);
      gallery(k, U.front, 1, 0, W - 2, L, below);
      const [, top] = lowRoof(k, 0, { W, D: X, y: 15 }, L);
      gallery(k, top, W / 2 - 5, 0, 10, L, over, false);
      k.chimney(0, r.int(3, 5), W / 2 + (r() < 0.5 ? 3 : -5), 19, 26, L);
      step(k, S.front, doorOf(below), G);
    },
    // Along the road, the balcony under the deep eaves on posts that stand on the ground.
    a3(k, L, r) {
      const W = 16,
        G = timberOver(L, r),
        types = ['main', 'door', 'main'],
        D = max(r.int(23, 27), need(G, types, 4)),
        below = ground(G, D, types),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V: 7, trim: 7, front: below, back: row(G, D, 1), left: row(G, W, 1), right: row(G, W, 1) }, G),
        U = k.body({ x0: 0, z0: 0, x1: W, z1: D, y0: 8, V: 7, foot: false, trim: 7, front: spread(L, D, ['side', 'side', 'side'], 1), back: row(L, D, 1), left: row(L, W, 1), right: row(L, W, 1) }, L);
      gallery(k, U.front, 1, 0, D - 2, L, below);
      lowRoof(k, 2, { W, D, y: 15, reach: [2, 2] }, L);
      const at = [1, D - 1, ...below.slice(0, 2).map((q, i) => floor((q.u + wide(G, q.type) + below[i + 1].u) / 2))];
      for (const u of at) S.front.rodV(u, -1, 7, 40, false, 2), U.front.rodV(u, 0, 7, 40, false, 2);
      k.chimney(2, W / 2 + (r() < 0.5 ? 2 : -4), r.int(3, D - 7), 17, 24, L);
      step(k, S.front, doorOf(below), G);
    },
    // A chalet with a low barn of its own at one side.
    a4(k, L, r) {
      const W = 16,
        X = 18,
        N = r.int(14, 16),
        side = r() < 0.5 ? 'left' : 'right',
        far = side == 'left' ? 'right' : 'left',
        z0 = side == 'left' ? -N : W,
        G = timberOver(L, r),
        below = ground(G, W, turned(['door', wide(G, 'main') + wide(G, 'door') > 7 ? 'side' : 'main'], r), 3),
        S = k.body({ x0: 0, z0: 0, x1: X, z1: W, V: 7, trim: 7, front: below, back: row(G, W, 1), [far]: row(G, X, 1) }, G),
        U = k.body({ x0: 0, z0: 0, x1: X, z1: W, y0: 8, V: 7, foot: false, trim: 7, front: spread(L, W, ['side', 'side'], 1), back: row(L, W, 1), [far]: row(L, X, 1) }, L);
      gallery(k, U.front, 1, 0, W - 2, L, below);
      lowRoof(k, 0, { W, D: X, y: 15 }, L);
      const ends = side == 'left' ? [1, 0] : [0, 1],
        A = k.body({ x0: 3, z0, x1: 15, z1: z0 + N, V: 7, trim: 7, skip: [far], front: [{ type: 'gate', u: floor((N - 8) / 2), v: 0 }], corners: { front: ends, back: ends } }, L);
      lowRoof(k, 2, { W: 12, D: N, a0: 3, d0: z0, o: 2, y: 8, reach: side == 'left' ? [2, null] : [null, 2] }, L);
      k.chimney(0, r.int(3, 6), W / 2 + (side == 'left' ? 2 : -4), 17, 24, L);
      step(k, S.front, doorOf(below), G);
      woodpile(k, A.back, 3, N - 6);
    },
  };
  const house = BUILDINGS.house;
  // In the alpine look the plainer half of the forms of tm_autodeco_houses.js is one of these chalets instead.
  const CHALET = { h1: 'a1', h2: 'a2', h3: 'a3', h4: 'a4' };
  BUILDINGS.house = (r, look, form, ...rest) => {
    if (rest.length || F.lookName(look) != 'alpine') return house(r, look, form, ...rest);
    form ??= r.pick(F.FORMS.house);
    const name = CHALET[form] ?? form;
    if (!CHALETS[name]) return house(r, look, form);
    const L = F.style(look, r, 'house'),
      k = F.kit(L);
    CHALETS[name](k, L, r);
    return { k };
  };

  // ==== barns ========================================================================================================
  // Painted boards under a big plain roof. Where the player asked for a colour it is that.
  const BARN = { timber: [33, 33, 40, 37], alpine: [40, 33, 37], castle: [40, 33] };
  const gates = (L) => {
    const dark = (c) => F.far(c, 2) >= 30 && c != L.wall;
    L.door = [1, 2, 3, 34, 35].includes(L.wall) ? [40, 33, 37].find((c) => c != L.roof && F.far(c, L.wall) >= 15) ?? 40 : L.wall;
    L.hatch = [L.door, L.roof, L.leaf, 33, 40, 37].find((c) => dark(c) && F.far(c, L.wall) >= 10) ?? 1; // the loft's door
  };
  const barnLook = (look, r) => {
    const L = F.style(look, r, 'barn'),
      fit = look.barn && look.barn == look.wall ? [] : (BARN[F.lookName(look)] ?? []).filter((c) => c != L.roof && F.far(c, L.roof) >= 20),
      wall = fit.length ? r.pick(fit) : L.wall,
      own = paint(L, { wall, gable: wall, corner: 2, band: 2, lintel: 2, verge: L.roof == 2 ? L.verge : 2, bar: 2 });
    // Painted boards have a gate of their own colour, red on red: what shows are the white frame and the cross. Pale and
    // stone walls have one of dark wood or paint.
    gates(own);
    return own;
  };
  // The door of the hayloft in a gable (its side s, from the eaves up) W wide, and the beam over it for the rope.
  const loft = (k, s, W, L) => {
    const u = W / 2 - 2;
    keeper(k)(() => { for (let i = 0; i < 4; i++) s.boardV(u + i, 0, 4, L.hatch); });
    for (const a of [u - 1, u + 4]) s.boardV(a, 0, 4, L.lintel);
    s.boardH(u - 1, 4, 6, L.lintel);
    for (const p of [0, -1]) s.shelf(u - 1, 0, 6, L.lintel, p);
    s.rodOut(W / 2, 6, 3, 40), k.rod(1, ...s.at(s.face + s.out * 3, 3, W / 2), 3, 40);
  };
  // A little house for the air on the ridge at (x, z), its slats white in the dark.
  const cupola = (k, x, z, y, L) => {
    k.box(x - 2, y - 3, z - 2, x + 2, y, z + 2, L.wall), k.box(x - 3, y++, z - 3, x + 3, y, z + 3, L.verge);
    k.box(x - 2, y, z - 2, x + 2, y + 4, z + 2, C.black);
    for (const s of Object.values(k.sides(x - 2, z - 2, x + 2, z + 2, y))) {
      s.rodV(s.out > 0 == (s.l == 2) ? 0 : 4, 0, 4, L.corner);
      for (const v of [1, 2, 3]) s.rodH(0, v, 4, L.corner);
    }
    k.box(x - 3, y + 4, z - 3, x + 3, y + 5, z + 3, L.verge);
    k.helm(x - 2, y + 5, z - 2, L), k.rod(1, x, y + 6, z, 4, 40);
  };
  // A round silo with hoops under a stepped dome.
  const silo = (k, x, z, h, L) => {
    const hoop = F.far(L.wall, L.stone) > 9 ? L.wall : L.verge;
    k.drum(x, z, 12, 0, h, L, {}, { round: true, c: L.stone });
    for (let y = 4; y < h - 2; y += 5) ring(k, x, z, 14, y, hoop, true);
    k.disc(x, z, 12, h, L.roof, true);
    CORNERS.forEach(([a, b]) => corner(k, x, z, 10, a, b, h + 1, L.roof));
    k.box(x - 5, h + 1, z - 2, x + 5, h + 2, z + 2, L.roof), k.box(x - 2, h + 1, z - 5, x + 2, h + 2, z + 5, L.roof);
    plate(k, x, z, h + 2, L.roof), k.box(x - 2, h + 3, z - 2, x + 2, h + 4, z + 2, L.roof), k.rod(1, x, h + 4, z, 2, 40);
  };
  // A stack of hay in the open.
  const hay = (k, x, z) => {
    k.box(x, 0, z, x + 4, 1, z + 4, C.sand), k.box(x, 1, z, x + 4, 2, z + 4, C.yellow);
    const s = k.side(2, 1, x + 4, z, 0);
    for (let d = 0; d > -4; d--) s.tip(0, 2, C.yellow, d);
  };
  const BARNS = {
    // The gate in the long side, a loft door in the gable and a silo beside it.
    b1(k, L, r) {
      const W = 14,
        D = 2 * r.int(14, 16),
        V = 8,
        g = D / 2 - 4,
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: [{ type: 'sixpane', u: 4, v: 2 }, { type: 'gate', u: g, v: 0 }, { type: 'sixpane', u: D - 6, v: 2 }], back: spread(L, D, ['sixpane', 'sixpane', 'sixpane'], 2), left: [{ type: 'gate', u: W / 2 - 2, v: 0, w: 4 }], right: [{ type: 'gate', u: W / 2 - 2, v: 0, w: 4 }] }, L),
        top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L);
      loft(k, k.side(0, 1, D + 1, 0, V), W, L), loft(k, k.side(0, -1, -1, 0, V), W, L);
      cupola(k, W / 2, D / 2, top, L);
      silo(k, -4, r() < 0.5 ? -9 : D + 9, r.int(15, 18), L); // off a back corner, clear of the gate and the rope
      k.steps(S.front, g, 8, L);
    },
    // Of stone, buttressed, the gate in a porch as high as a cart of hay.
    b2(k, L0, r) {
      const L = paint(L0, { wall: L0.stone, gable: L0.stone });
      gates(L);
      const W = 14,
        w = 12,
        D = 2 * r.int(15, 17),
        V = 8,
        out = r.int(5, 6),
        z0 = r() < 0.5 ? 9 : D - w - 9,
        slits = [];
      for (let u = 5; u < D - 4; u += 6) slits.push(u);
      const far = z0 == 9 ? 'left' : 'right',
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: slits.filter((u) => u < z0 - 4 || u > z0 + w + 3).map((u) => ({ type: 'slit', u, v: 2 })), back: slits.map((u) => ({ type: 'slit', u, v: 2 })), [far]: [{ type: 'gate', u: 3, v: 0 }], [far == 'left' ? 'right' : 'left']: [{ type: 'sixpane', u: 6, v: 2 }] }, L),
        P = k.body({ x0: W, z0, x1: W + out, z1: z0 + w, V, skip: ['back'], front: [{ type: 'gate', u: 2, v: 0 }], corners: { left: [0, 1], right: [0, 1] } }, L);
      for (const s of [S.front, S.back]) for (let u = 2; u < D; u += 6) {
        if (s == S.front && u > z0 - 2 && u < z0 + w + 1) continue;
        s.post(u, 0, L.stone2 ?? L.stone, 2), s.post(u, -1, L.stone2 ?? L.stone, 2), brace(k, s, u, 4, L.stone2 ?? L.stone, 2, true);
      }
      k.gable(2, [-2, W + 2], [-1, D + 1], V, L);
      k.gable(0, [z0 - 2, z0 + w + 2], [W / 2 + 1, W + out + 1], V, L, { ends: ['open', 'gable'] });
      for (const [s, U] of [[k.side(0, 1, D + 1, 0, V), W], [k.side(0, -1, -1, 0, V), W]]) loft(k, s, U, L);
      k.steps(P.front, 2, 8, L);
      hay(k, W + 2, far == 'left' ? D - 6 : 2);
    },
    // Open along the front between posts with struts, full of hay; boards up its other walls.
    b3(k, L, r) {
      const W = 14,
        n = r.int(3, 4),
        D = 8 * n + 1,
        V = 8;
      k.body({ x0: 0, z0: 0, x1: W, z1: D, V, trim: V, skip: ['front'], corners: { back: [0, 0], left: [0, 0], right: [0, 0] } }, L);
      const S = k.sides(0, 0, W, D);
      for (const [e, U] of [[S.back, D], [S.left, W], [S.right, W]]) for (let u = 0; u < U; u += 4) e.boardV(u, 0, V - 1, L.corner);
      const s = k.side(2, 1, W, 0, 1);
      for (let i = 0; i <= n; i++) {
        if (i % n) bar(k, 1, W - 1, 1, 8 * i, V - 1, C.brown);
        for (const [u, side] of [[8 * i + 1, 0], [8 * i - 4, 1]]) if (u > 0 && u < D - 3) s.half(u, V - 5, C.brown, side, 1);
      }
      bar(k, 2, W - 1, V - 1, 1, D - 2, C.brown);
      // The hay: bales in steps up to the back wall, a cart's width kept free.
      const free = r.int(0, n - 1);
      for (let i = 0; i < n; i++) {
        if (i == free) continue;
        const h = r.int(2, 4);
        for (let j = 0; j < h; j++) k.box(1, 1 + j, 8 * i + 1 + (j % 2), W - 3 - 2 * j, 2 + j, 8 * i + 8 - (j == h - 1 ? 2 : 0), j % 2 ? C.sand : C.yellow);
      }
      const top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { step: 4 });
      loft(k, k.side(0, 1, D + 1, 0, V), W, L), loft(k, k.side(0, -1, -1, 0, V), W, L);
      if (r() < 0.6) cupola(k, W / 2, floor(D / 2), top, L);
      hay(k, W + 3, 8 * free + 9 < D - 6 ? 8 * free + 9 : 1);
    },
    // A high middle with its gable to the road and a low aisle along either side.
    b4(k, L, r) {
      const W = 12,
        X = r.int(22, 26),
        V = 14,
        n = 8,
        S = k.body({ x0: 0, z0: 0, x1: X, z1: W, V, front: [{ type: 'gate', u: 2, v: 0 }, { type: 'gate', u: 4, v: 8, w: 4, h: 4 }], back: [{ type: 'gate', u: 4, v: 8, w: 4, h: 4 }], corners: { left: [1, 1], right: [1, 1] } }, L);
      k.steps(S.front, 2, 8, L);
      k.gable(0, [-2, W + 2], [-1, X + 1], V, L, { ends: ['light', 'light'] });
      for (const s of [1, -1]) {
        const at = (a, b) => (s > 0 ? [W + a, W + b] : [-b, -a]),
          [z0, z1] = at(0, n),
          ends = s > 0 ? [0, 1] : [1, 0];
        k.body({ x0: 2, z0, x1: X - 2, z1, V: 5, front: [{ type: 'sixpane', u: 3, v: 1 }], back: [{ type: 'sixpane', u: 3, v: 1 }], [s > 0 ? 'right' : 'left']: spread(L, X - 4, ['louvre', 'louvre', 'louvre'], 1), skip: [s > 0 ? 'left' : 'right'], corners: { front: ends, back: ends } }, L);
        for (const [a, b, y] of [[-2, n - 2, 6], [-2, 2, 8]]) {
          const [p, q] = at(a, b);
          k.box(2, y, p, X - 2, y + 2, q, L.gable);
        }
        for (const [a, y] of [[n - 2, 6], [n - 6, 8], [n - 10, 10]]) {
          const [p, q] = at(a, a + 4);
          k.slope(1, p, X - 1, q, y, s > 0 ? 2 : 3, L.roof);
        }
      }
      for (const z of [-n + 2, W + n - 8]) hay(k, X + 1, z);
    },
  };
  BUILDINGS.barn = (r, look, form) => {
    const L = barnLook(look, r),
      k = F.kit(L);
    (BARNS[form] ?? BARNS[r.pick(Object.keys(BARNS))])(k, L, r);
    return { k };
  };
  F.FORMS.barn = Object.keys(BARNS);

  // ==== windmills ====================================================================================================
  // Four sails turning round (x, y, z), looking along +x: of each the spar, and to one side of it a lattice of boards, or
  // canvas in two colours. len: from the middle to a tip. The spars lie beside the middle lines, each a quarter turn on.
  const sails = (k, x, y, z, len, L, canvas) => {
    const cloth = F.far(L.cloth ?? 2, L.wall) > 15 ? L.cloth : 2;
    for (let i = 0; i < 4; i++) {
      // A board from t along the arm and s to its side: long along the arm, or across it.
      const board = (t, s, long, n, c) => {
        const w = long ? 1 : n,
          h = long ? n : 1,
          at = [[t, s], [-s - w, t], [-t - h, -s - w], [s, -t - h]][i]; // low corner, up and along z
        k.beam(long == (i % 2 == 0) ? 1 : 2, long == (i % 2 == 0) ? 2 : 1, x, y + at[0], z + at[1], n, c);
      };
      board(0, 0, true, len, C.brown);
      if (canvas) for (let s = 1; s < 5; s++) board(4, s, true, len - 4, s % 3 == 1 ? 2 : cloth == 2 ? 3 : cloth);
      else {
        board(4, 4, true, len - 4, 2);
        for (let t = 4; t < len; t += 2) board(t, 1, false, 4, 2);
      }
    }
  };
  // The cap of a mill over a round top w wide at y: a roof with its gable to the wind, the shaft and the sails.
  const cap = (k, w, y, L, r, len) => {
    const o = w / 2,
      cy = y + 4;
    k.disc(0, 0, w + 2, y, L.band);
    k.gable(0, [-o - 2, o + 2], [-o - 1, o + 2], y + 1, L);
    bar(k, 0, o - 2, cy - 1, -1, 6, C.brown, 2);
    sails(k, o + 4, cy, 0, len, L, r() < 0.5);
    k.rod(0, o + 3, cy, 0, 2, 40);
  };
  const MILLS = {
    // A tower of plastered stone in four steps.
    w1(k, L, r) {
      const h = r.int(6, 7);
      k.disc(0, 0, 20, 0, L.stone);
      let y = 1;
      [18, 16, 14, 12].forEach((w, i) => {
        const u = (k.flat(w) - 2) / 2,
          win = [{ type: 'sash', u, v: 1 }],
          S = k.drum(0, 0, w, y, h, L, i ? { [i % 2 ? 'left' : 'back']: win, [i % 2 ? 'right' : 'front']: i < 3 && !(i % 2) ? [] : win, ...(i == 1 && { front: win }) } : { front: [{ type: 'door', u, v: 0 }], left: win, right: win });
        if (!i) k.steps(S.front, u - 1, 4, L);
        y += h;
        if (i < 3) k.disc(0, 0, w, y++, L.band);
      });
      cap(k, 12, y, L, r, 14);
    },
    // Timber on a foot of stone, a stage round it to set the sails from.
    w2(k, L, r) {
      const own = r.pick([40, 33, 37, 2].filter((c) => c != L.wall && c != L.roof)),
        T = paint(L, { wall: own, gable: own }),
        G = paint(L, { wall: L.stone }),
        u = (w) => (k.flat(w) - 2) / 2;
      k.disc(0, 0, 20, 0, L.stone);
      const S = k.drum(0, 0, 18, 1, 9, G, { front: [{ type: 'plank', u: 2, v: 0 }], left: [{ type: 'sash', u: 2, v: 2 }], right: [{ type: 'sash', u: 2, v: 2 }] });
      k.steps(S.front, 1, 4, L);
      const o = 12;
      k.box(-o, 10, -o, o, 11, o, C.brown);
      railing(k, -o, -o, o, o, 11, true);
      for (const s of Object.values(S)) for (const a of [0, 5]) brace(k, s, a, 5, C.brown, 3);
      let y = 11;
      for (const [w, h] of [[16, 6], [14, 6], [12, 6]]) {
        const win = [{ type: 'sash', u: u(w), v: 1 }];
        k.drum(0, 0, w, y, h, T, w == 16 ? { front: [{ type: 'plank', u: u(w), v: 0 }], back: win } : w == 14 ? { left: win, right: win } : { back: win });
        y += h;
        if (w > 12) k.disc(0, 0, w, y++, T.corner);
      }
      cap(k, 12, y, { ...T, band: T.corner }, r, 14);
    },
    // A painted house on a brown post, turned to the wind as a whole, stairs up its back.
    w3(k, L, r) {
      const own = r.pick([33, 37, 2].filter((c) => c != L.roof)),
        T = paint(L, { wall: own, gable: own }),
        W = 10,
        y0 = 9,
        V = 12;
      k.box(-8, 0, -2, 8, 1, 2, L.stone), k.box(-2, 0, -8, 2, 1, 8, L.stone);
      k.box(-2, 1, -2, 2, y0, 2, C.brown);
      for (const s of Object.values(k.sides(-2, -2, 2, 2, 1))) for (const u of [1, 2]) brace(k, s, u, 0, C.brown, 4, true);
      k.box(-8, y0 - 1, -W / 2, 7, y0, W / 2, C.brown);
      k.body({ x0: -8, z0: -W / 2, x1: 7, z1: W / 2, y0, V, foot: false, front: [{ type: 'sixpane', u: 6, v: 2 }], back: [{ type: 'plank', u: 4, v: 0 }, { type: 'sixpane', u: 4, v: 7 }], left: spread(T, 15, ['sixpane', 'sixpane'], 6), right: spread(T, 15, ['sixpane', 'sixpane'], 6), bands: { left: [4], right: [4] } }, T);
      k.gable(0, [-W / 2 - 2, W / 2 + 2], [-9, 8], y0 + V - 1, T);
      const cy = y0 + V - 3;
      bar(k, 0, 5, cy - 1, -1, 6, C.brown, 2);
      sails(k, 11, cy, 0, 14, T, r() < 0.5), k.rod(0, 10, cy, 0, 2, 40);
      for (let i = 1; i <= y0; i++) k.box(-8 - i, y0 - i - 1 < 0 ? 0 : y0 - i - 1, -2, -4 - i, y0 - i < 1 ? 1 : y0 - i, 2, L.stone);
    },
  };
  BUILDINGS.windmill = (r, look, form) => {
    const L = F.style(look, r, 'windmill'),
      k = F.kit(L);
    (MILLS[form] ?? MILLS[r.pick(Object.keys(MILLS))])(k, L, r);
    return { k };
  };
  F.FORMS.windmill = Object.keys(MILLS);

  // ==== lighthouses ==================================================================================================
  // White and one strong colour.
  const seaLook = (look, r) => {
    const L = F.style(look, r, 'lighthouse');
    return paint(L, { wall: 2, gable: 2, roof: [33, 38, 37, 32].includes(L.roof) ? L.roof : 33, stone: L.stone == 2 ? 1 : L.stone, verge: 2 });
  };
  // The light: a railed gallery, a round room of lit glass between bars, and a roof that comes to a point. w: how wide the
  // tower is under it; eight: it has eight sides, and a course that leads over to the square of the gallery.
  const light = (k, w, y, L, eight = true, x = 0, z = 0) => {
    const o = w / 2 + 1;
    if (eight) k.disc(x, z, w + 2, y - 1, C.black);
    k.box(x - o, y, z - o, x + o, y + 1, z + o, C.black);
    railing(k, x - o, z - o, x + o, z + o, y + 1, false);
    plate(k, x, z, y + 1, L.wall);
    keeper(k)(() => { for (let i = 2; i < 7; i++) plate(k, x, z, y + i, C.yellow); });
    for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) k.rod(1, x + a, y + 1, z + b, 6, 40);
    k.box(x - 6, y + 7, z - 6, x + 6, y + 8, z + 6, L.verge);
    k.rod(1, x, k.hip(x - 6, z - 6, x + 6, z + 6, y + 8, L.roof) - 1, z, 5, 40);
  };
  const LIGHTS = {
    // A tall tower in bands.
    g1(k, L, r) {
      const h = r.int(8, 9);
      k.disc(0, 0, 20, 0, L.stone), k.disc(0, 0, 18, 1, L.stone);
      let y = 2;
      [16, 14, 12, 12].forEach((w, i) => {
        const u = (k.flat(w) - 2) / 2,
          c = i % 2 ? L.roof : L.wall,
          G = paint(L, { wall: c }),
          side = ['front', 'left', 'back', 'front'][i];
        const S = k.drum(0, 0, w, y, h, G, i ? { [side]: [{ type: 'sash', u, v: 2 }] } : { front: [{ type: 'hooded', u, v: 0 }] });
        if (!i) k.steps(S.front, u - 1, 4, L, 2);
        y += h;
      });
      light(k, 12, y, L);
    },
    // A square one with coloured corners on a round pier.
    g2(k, L, r) {
      const w = 12,
        V = r.int(24, 28),
        sash = (v) => ({ type: 'sash', u: 5, v }),
        T = paint(L, { corner: L.roof, band: L.roof, lintel: L.roof });
      k.drum(0, 0, 24, 0, 4, L, {}, { c: L.stone });
      k.body({ x0: -6, z0: -6, x1: 6, z1: 6, y0: 4, V, trim: V, bands: { front: [7, 15], back: [7, 15], left: [7, 15], right: [7, 15] }, front: [{ type: 'hooded', u: 5, v: 0 }, sash(9), sash(17)], left: [sash(2), sash(17)], right: [sash(9)], back: [sash(9), sash(17)] }, T);
      light(k, w, 5 + V, L, false);
      k.steps(k.side(2, 1, 12, -4, 4), 2, 4, L, 4);
    },
    // The keeper's house with the light at its end.
    g3(k, own, r) {
      const L = F.FAMILIES[own.family]?.tall ? { ...own, family: 'town' } : own, // tall windows are too much for a cottage
        W = 12,
        low = turned(['main', 'door', 'side'], r),
        D = max(r.int(20, 23), need(L, low) + 3),
        V = 7,
        below = ground(L, D - 3, low),
        S = k.body({ x0: 0, z0: 0, x1: W, z1: D, V, front: below, back: row(L, D - 3, 1), left: row(L, W, 1), skip: ['right'], corners: { front: [1, 0], back: [1, 0] } }, L),
        top = k.gable(2, [-2, W + 2], [-1, D + 1], V, L, { ends: ['light', 'open'] }),
        z = D + 4;
      k.chimney(2, W / 2 - 1, 3, V + 4, top + 3, L);
      step(k, S.front, doorOf(below), L);
      k.disc(6, z, 16, 0, L.stone);
      let y = 1;
      [[14, 9], [12, 9], [12, 8]].forEach(([w, h], i) => {
        const u = (k.flat(w) - 2) / 2,
          win = [{ type: 'sash', u, v: 2 }];
        k.drum(6, z, w, y, h, paint(L, { wall: i == 1 ? L.roof : L.wall }), i < 2 ? { front: win, right: i ? win : [], back: i ? win : [] } : { right: [{ type: 'sash', u, v: 1 }] });
        y += h;
      });
      light(k, 12, y, L, true, 6, z);
    },
  };
  BUILDINGS.lighthouse = (r, look, form) => {
    const L = seaLook(look, r),
      k = F.kit(L);
    (LIGHTS[form] ?? LIGHTS[r.pick(Object.keys(LIGHTS))])(k, L, r);
    return { k };
  };
  F.FORMS.lighthouse = Object.keys(LIGHTS);

  // ==== castles ======================================================================================================
  // All of the look's stone, the second stone for foot, bands and corners, one strong colour on roofs and flags.
  const stoneLook = (look, r) => {
    const L = F.style(look, r, 'castle'),
      second = [L.stone2, 2, 1].find((c) => c && c != L.stone && F.far(c, L.stone) >= 20);
    return { ...paint(L, { wall: L.stone, gable: L.stone, corner: second, band: second, lintel: second, stone2: second, glass: C.black, bar: second, verge: second, roof: [33, 38, 37, 34].includes(L.roof) && L.roof != L.stone ? L.roof : 38 }), door: C.brown };
  };
  // Merlons 4 wide and two tiles high along the edge of a floor (its side s, U long), their feet in the course under them.
  const merlons = (s, U, v, c, p = 1) => {
    const n = max(2, floor((U + 2) / 6));
    for (let i = 0; i < n; i++) s.plate(Math.round((i * (U - 4)) / (n - 1)), v, c, p);
  };
  // The top of a square tower or keep: a course a tile out, two high, and merlons round it.
  const crown = (k, x0, z0, x1, z1, y, L) => {
    k.box(x0 - 1, y, z0 - 1, x1 + 1, y + 2, z1 + 1, L.stone);
    for (const s of Object.values(k.sides(x0 - 1, z0 - 1, x1 + 1, z1 + 1, y))) merlons(s, (s.l == 2 ? z1 - z0 : x1 - x0) + 2, 0, L.stone, 0);
  };
  const flag = (k, x, y, z, c, h = 6) => {
    k.rod(1, x, y, z, h, 40); // it ends where the cloth begins
    for (const v of [0, 1]) k.beam(2, 1, x, y + h + v, z, 5 + v, c);
  };
  // A wall 5 thick along l from a to b, its outer face at c looking out, h high, with a walk and merlons on top.
  const rampart = (k, l, a, b, c, out, h, L) => {
    const s = k.side(l, out, c, a, 0),
      U = b - a,
      slits = [];
    for (let u = 6; u < U - 5; u += 8) slits.push({ type: 'slit', u, v: 4 });
    for (const v of [0, 1]) for (const u of F.run(0, U)) s.row(u, v, L.stone2, 1);
    k.facade(k.side(l, out, c, a, 2), U, h - 2, slits.map((q) => ({ ...q, v: 2 })), L, { corners: [0, 0] });
    k.wall(k.side(l, -out, c - 5 * out, a, 0), U, h + 1, [], L.stone);
    s.boardH(0, h - 2, U, L.stone2);
    for (const u of F.run(0, U)) s.row(u, h, L.stone, 1);
    s.box(0, h + 1, -5, U, h + 2, 1, L.stone);
    merlons(s, U, h, L.stone);
  };
  // A tower with eight sides or a round one, 12 across, with slits and a band under a crown of merlons.
  const turret = (k, x, z, h, L, round, y0 = 0) => {
    for (const y of [y0, y0 + 1]) ring(k, x, z, 14, y, L.stone2, round);
    const low = y0 + floor((h - y0) * 0.6),
      slits = (V) => Object.fromEntries(['front', 'back', 'left', 'right'].map((n, i) => [n, [{ type: 'slit', u: 1 + (i % 2), v: V > 6 ? 1 + (i % 2) : 1 }]]));
    k.drum(x, z, 12, y0 + 2, low - y0 - 2, L, slits(low - y0 - 2), { round });
    k.disc(x, z, 12, low, L.stone2, round);
    k.drum(x, z, 12, low + 1, h - low - 1, L, slits(h - low - 1), { round });
    ring(k, x, z, 14, h, L.stone, round), k.disc(x, z, 14, h + 1, L.stone, round);
    for (const s of Object.values(k.sides(x - 7, z - 7, x + 7, z + 7, h))) s.plate(5, 0, L.stone);
    for (const y of [h + 2, h + 3]) CORNERS.forEach(([a, b]) => corner(k, x, z, 14, a, b, y, L.stone, round));
  };
  // A square tower under four gables, its windows to the front and to the side named out.
  const spire = (k, x, z, h, out, L) => {
    const w = 10,
      face = [{ type: 'slit', u: 4, v: 2 }, { type: 'sash', u: 4, v: h - 8 }];
    k.box(x - 1, 0, z - 1, x + w + 1, 2, z + w + 1, L.stone2);
    k.body({ x0: x, z0: z, x1: x + w, z1: z + w, y0: 2, foot: false, V: h - 2, trim: h - 2, back: face.slice(0, 1), left: face.slice(0, 1), right: face.slice(0, 1), front: face, [out]: face }, L);
    k.cap(x, z, w, h + 1, L);
  };
  // The way in: a round arch 8 wide in the side s from u, dark behind, its grating half up.
  const portcullis = (k, s, u, v, L) => {
    for (const a of [1, 3, 5, 7]) s.rodV(u + a, v + 3, 5, 1, false, -1);
    for (const e of [4, 6]) s.rodH(u, v + e, 8, 1, false, -1);
  };
  const GATE = { type: 'arch', v: 0, open: true, h: 9 };
  // The gate in a tower of its own 16 wide, its front at x over z - 8 .. z + 8, two piers beside the arch; under merlons or,
  // roof, under a gable.
  const gatehouse = (k, x, z, L, roof) => {
    const V = roof ? 17 : 18,
      S = k.body({ x0: x - 12, z0: z - 8, x1: x, z1: z + 8, V, trim: roof ? V - 1 : V, front: [{ ...GATE, u: 4 }, { type: 'sash', u: 4, v: 11 }, { type: 'sash', u: 10, v: 11 }], back: [{ ...GATE, u: 4 }], corners: { front: [0, 0], left: [1, 0], right: [1, 0] } }, L);
    for (const s of [S.front, S.back]) portcullis(k, s, 4, 0, L);
    for (const u of [0, 13]) {
      S.front.box(u, -1, -2, u + 3, 11, 2, L.stone);
      for (let i = 0; i < 3; i++) brace(k, S.front, u + i, 11, L.stone, 2, true);
    }
    if (roof) k.gable(0, [z - 10, z + 10], [x - 13, x + 1], V, L, { ends: ['light', 'light'] });
    else crown(k, x - 12, z - 8, x, z + 8, V + 1, L);
  };
  // The great tower: floors of windows, taller to the top; merlons, or roof: four gables. right and front: how high something
  // stands against those sides; with nothing in front it has a door.
  const keep = (k, x0, z0, w, d, h, L, roof, right = 0, front = 0) => {
    const face = (U, door) => {
      const list = [];
      for (let v = door ? 9 : 5; v < h - 16; v += 7) list.push(...spread(L, U, U > 14 ? ['sash', 'sash'] : ['sash'], v));
      list.push(...spread(L, U, U > 14 ? ['gothic', 'gothic'] : ['gothic'], h - 11));
      return door ? [{ type: 'double', u: U / 2 - 2, v: 0 }, ...list] : list;
    };
    k.box(x0 - 1, 0, z0 - 1, x0 + w + 1, 2, z0 + d + 1, L.stone2);
    const S = k.body({ x0, z0, x1: x0 + w, z1: z0 + d, y0: 2, foot: false, V: h - 2, trim: h - 2, front: face(d, !front).filter((q) => q.v + 2 >= front), back: face(d).filter((q) => q.v > h - 16), left: face(w), right: face(w).filter((q) => q.v + 2 >= right) }, L);
    if (!front) k.steps(S.front, d / 2 - 2, 4, { ...L, stone: L.stone2 }, 2);
    if (roof) return k.cap(x0, z0, w, h + 1, L, 'lantern');
    crown(k, x0, z0, x0 + w, z0 + d, h, L);
    return h + 2;
  };
  // A shed against the inside of a wall: its roof leans on it.
  const leanTo = (k, s, u, w, L) => {
    s.box(u, 4, 0, u + w, 5, 4, C.brown);
    for (let a = 0; a <= w; a += w / 2) s.rodV(u + a, 0, 4, 40, false, 3);
    s.lean(u - 1, 5, w + 2, L.roof, 4);
  };
  // A well with a little roof.
  const well = (k, x, z, L) => {
    plate(k, x, z, 0, L.stone2);
    k.box(x - 2, 1, z - 2, x + 2, 3, z + 2, L.stone), k.box(x - 2, 3, z - 2, x + 2, 4, z + 2, C.black);
    for (const e of [-2, 2]) k.rod(1, x, 3, z + e, 4, 40);
    for (let d = 0; d < 4; d++) k.side(2, 1, x + 2, z - 2, 7).tip(0, 0, L.roof, -d);
  };
  // The broken top of a wall over v, 4 deep behind the side s: columns 4 wide of the heights given, from u on, and where
  // one stands well over the next a slope of rubble between them.
  const ragged = (s, u, v, heights, L) =>
    heights.forEach((t, i) => {
      const a = u + 4 * i,
        side = [heights[i - 1], heights[i + 1]].findIndex((n) => n >= t + 3);
      if (t) s.box(a, v, -4, a + 4, v + t, 0, L.stone);
      if (side >= 0) for (let p = 0; p > -4; p--) s.half(a, v + t, L.stone, side, 0, p);
    });
  // Heights that wander from one column to the next, a few tiles at a time.
  const heights = (r, n, h) => {
    let t = r.int(0, h);
    return Array.from({ length: n }, () => (t = max(0, min(h, t + r.pick([-3, -2, -1, 1, 2, 3])))));
  };
  // What is left of a wall 4 thick along l from a to b: broken off in steps, grown over here and there, stones before it.
  const broken = (k, l, a, b, c, out, h, L, r) => {
    const s = k.side(l, out, c, a, 0),
      list = [];
    for (let t = h; 4 * list.length + 4 <= b - a; ) list.push((t = max(3, min(h, t + r.pick([-4, -3, -2, -1, 0, 1, 3, 4])))));
    ragged(s, 0, 0, list, L);
    list.forEach((t, i) => {
      const u = 4 * i;
      if (t < h && r() < 0.6 && max(list[i - 1] ?? 0, list[i + 1] ?? 0) < t + 3) {
        // Grown over: a green cap, and from it ivy hanging down, clear of the edges.
        s.box(u, t, -4, u + 4, t + 1, 0, C.green);
        if (t > 4) for (const e of [1, 2]) {
          const n = r.int(4, t);
          s.boardV(u + e, t + 1 - n, n, C.green);
        }
      }
      if (t < h - 4 && r() < 0.6) {
        const p = r.int(1, 3);
        s.box(u, 0, p, u + 4, 1, p + 4, L.stone);
      }
    });
  };
  // A tower broken off along a slope that runs down round it, open and dark inside, stones where it fell.
  const stump = (k, x, z, h, L, round, r) => {
    for (const y of [0, 1]) ring(k, x, z, 14, y, L.stone2, round);
    k.drum(x, z, 12, 0, h, L, {}, { round });
    k.box(x - 5, h, z - 2, x + 5, h + 1, z + 2, C.black), k.box(x - 2, h, z - 5, x + 2, h + 1, z + 5, C.black);
    const S = k.sides(x - 6, z - 6, x + 6, z + 6, h),
      top = r.int(8, 10),
      from = r.int(0, 7),
      rise = (i) => 2 + Math.round((top * abs(4 - ((i + from) % 8))) / 4) + (i % 2 ? r.int(-1, 1) : 0);
    // Round the tower: side, corner, side ...
    [['front', [1, 1]], ['right', [0, 1]], ['back', [0, 0]], ['left', [1, 0]]].forEach(([n, [a, b]], i) => {
      const t = max(4, rise(2 * i));
      for (const v of F.run(0, t)) S[n].plate(4, v, L.stone);
      for (let v = rise(2 * i + 1); v--; ) corner(k, x, z, 12, a, b, h + v, L.stone, round);
    });
  };
  // A wall 4 thick of a house without roof or floors, light through its windows.
  F.WINDOWS.empty = { w: 2, h: 7, draw({ s, L, u, v, h }) {
    for (const a of [u - 1, u + 2]) for (let e = v; e < v + h; e += 4) s.post(a, min(e, v + h - 4), L.wall);
    s.row(u - 1, v + h, L.wall), s.row(u - 1, v - 1, L.wall);
    for (const a of [u, u + 2]) s.rodV(a, v, h, L.lintel);
    s.tip(u - 1, v + h, L.lintel, 1), s.shelf(u - 1, v, 4, L.lintel);
  } };
  const shell = (k, l, a, b, c, out, h, L, r) => {
    const holes = [];
    for (let u = 4; u < b - a - 5; u += 6) holes.push({ type: 'empty', u, v: 4 });
    for (const s of [k.side(l, out, c, a, 0), k.side(l, -out, c - 4 * out, a, 0)]) k.facade(s, b - a, h, holes, L, { corners: [0, 0] });
    ragged(k.side(l, out, c, a, 0), 0, h, heights(r, floor((b - a) / 4), 6), L);
  };
  const CASTLES = {
    // Four walls, a tower on every corner, the gate in front and the great tower in the middle.
    s1(k, L, r) {
      const A = 2 * r.int(23, 25),
        round = r() < 0.5,
        roof = r() < 0.6,
        h = 11,
        m = A / 2;
      for (const x of [2, A - 2]) for (const z of [2, A - 2]) turret(k, x, z, r.int(16, 19), L, round);
      rampart(k, 2, 7, A - 7, 0, -1, h, L);
      for (const [z, o] of [[0, -1], [A, 1]]) rampart(k, 0, 7, A - 7, z, o, h, L);
      rampart(k, 2, 7, m - 7, A, 1, h, L), rampart(k, 2, m + 7, A - 7, A, 1, h, L);
      gatehouse(k, A + 4, m, L, roof);
      const w = 16,
        t = keep(k, 9, m - w / 2, w, w, r.int(26, 28), L, roof, 9);
      if (!roof) flag(k, 9 + w / 2, t, m, L.roof);
      leanTo(k, k.side(0, 1, 5, 14, 0), 10, 12, L);
      well(k, A - 14, 13, L);
    },
    // Grown over the years: a great tower in one corner, a hall along the back, square towers under gables.
    s2(k, L, r) {
      const A = 2 * r.int(19, 21),
        B = 46,
        h = 10,
        m = 24;
      keep(k, -1, -4, 14, 14, r.int(27, 28), L, true, 21, 13);
      const H = k.body({ x0: 0, z0: 10, x1: 12, z1: 38, V: 13, front: [{ type: 'gothic', u: 7, v: 3 }, { type: 'arch', u: 14, v: 0, h: 9 }, { type: 'gothic', u: 24, v: 3 }], back: [6, 13, 20].map((u) => ({ type: 'gothic', u, v: 3 })), skip: ['left'], corners: { front: [0, 1], back: [0, 1] } }, L);
      const top = k.gable(2, [-2, 14], [10, 39], 13, L, { ends: ['open', 'gable'] });
      k.chimney(2, 5, 28, 18, top + 3, L);
      k.steps(H.front, 14, 8, L);
      spire(k, 0, B - 7, r.int(18, 20), 'right', L);
      for (const z of [-3, B - 7]) spire(k, A - 7, z, r.int(17, 21), z < 0 ? 'left' : 'right', L);
      for (const [z, o] of [[0, -1], [B, 1]]) rampart(k, 0, z ? 10 : 13, A - 7, z, o, h, L);
      rampart(k, 2, 7, m - 8, A, 1, h, L), rampart(k, 2, m + 8, B - 7, A, 1, h, L);
      gatehouse(k, A + 4, m, L, r() < 0.5);
      leanTo(k, k.side(0, -1, B - 5, 16, 0), 2, 12, L);
      well(k, A - 16, 14, L);
    },
    // A ruin: one tower still whole, the others stumps, the walls broken down and grown over.
    s3(k, L, r) {
      const A = 2 * r.int(20, 22),
        round = r() < 0.5,
        h = 10,
        m = A / 2,
        whole = r.int(0, 3);
      [[A - 2, 2], [A - 2, A - 2], [2, 2], [2, A - 2]].forEach(([x, z], i) => (i == whole ? turret(k, x, z, r.int(17, 19), L, round) : stump(k, x, z, r.int(7, 10), L, round, r)));
      broken(k, 2, 8, A - 8, 0, -1, h, L, r);
      for (const [z, o] of [[0, -1], [A, 1]]) broken(k, 0, 8, A - 8, z, o, h, L, r);
      broken(k, 2, 8, m - 8, A, 1, h, L, r), broken(k, 2, m + 8, A - 8, A, 1, h, L, r);
      // The gate still stands, and two walls of the great tower with the holes of its windows.
      const G = k.body({ x0: A - 5, z0: m - 8, x1: A + 1, z1: m + 8, V: 11, front: [{ ...GATE, u: 4 }], back: [{ ...GATE, u: 4 }], trim: 11, corners: { front: [0, 0], back: [0, 0], left: [0, 0], right: [0, 0] } }, L);
      ragged(G.front, 0, 11, heights(r, 4, 6), L);
      shell(k, 2, m - 12, m + 6, 12, 1, 16, L, r), shell(k, 0, 12, 24, m + 6, 1, 12, L, r);
      for (let i = 0; i < 7; i++) {
        const x = r.int(12, A - 16),
          z = r.int(9, A - 14);
        k.box(x, 0, z, x + 4, r.int(1, 2), z + 4, L.stone);
      }
    },
    // A palace on a terrace: a huge roof of four gables between four towers.
    s4(k, L, r) {
      const o = 23,
        w = 24,
        V = r.int(17, 18),
        round = r() < 0.6,
        T = k.sides(-o, -o, o, o, 0);
      for (const n in T) {
        const s = T[n];
        for (const u of F.run(0, 2 * o)) s.plate(u, 0, L.stone);
        for (const [a, b] of n == 'front' ? [[-1, o - 5], [o + 5, 2 * o + 1]] : [[-1, 2 * o + 1]]) {
          for (const u of F.run(a, b)) s.row(u, 4, L.stone2, 1);
          merlons(k.side(s.l, s.out, s.face, s.u0 + a, 5), b - a, 0, L.stone);
        }
      }
      k.box(-o, 3, -o, o, 4, o, L.stone);
      k.steps(k.side(2, 1, o, -o, 3), o - 4, 8, L, 3);
      const list = (v, type) => spread(L, w, [type, type, type], v, 7),
        up = [...list(2, 'sash'), ...spread(L, w, ['gothic', 'gothic', 'gothic'], 8, 7).map((q) => ({ ...q, h: 6 }))],
        S = k.body({ x0: -12, z0: -12, x1: 12, z1: 12, y0: 4, foot: false, V, trim: V, back: up, left: up, right: up, front: [{ type: 'arch', u: 8, v: 0 }, ...spread(L, w, ['sash', 'sash'], 9, 9)] }, L);
      k.balcony(S.front, 6, 9, 12, { ...L, bar: 40 });
      k.cap(-12, -12, w, V + 5, L, 'lantern');
      for (const x of [-13, 13]) for (const z of [-13, 13]) turret(k, x, z, V + r.int(11, 13), L, round, 4);
    },
  };
  const MOST = 2600; // parts
  BUILDINGS.castle = (r, look, form) => {
    const L = stoneLook(look, r),
      name = CASTLES[form] ? form : look.ruin ? 's3' : r.pick(['s1', 's2', 's4']);
    // Too many parts: drawn anew, and in the end as the kind that is always well under it.
    for (let t = 0; ; t++) {
      const k = F.kit(L);
      CASTLES[t < 3 ? name : 's4'](k, L, r);
      if (k.parts.length <= MOST || t == 3) return { k };
    }
  };
  F.FORMS.castle = Object.keys(CASTLES);

  // ==== camps ========================================================================================================
  // White canvas and one strong colour, by turns.
  const campLook = (look, r) => {
    const L = F.style(look, r, 'camp'),
      own = [L.cloth, L.roof].find((c) => c && F.far(c, 2) >= 30 && c != C.brown && c != 1 && c != 32);
    return { ...L, cloth: 2, second: r() < 0.5 && own ? own : r.pick([33, 38, 37, 34]) };
  };
  // A tent 12 across with its ridge along l through (x, z), 2 * o long, dark inside its open end (out: which one).
  const tent = (k, l, x, z, o, out, a, b, L) => {
    const [m, at] = l ? [x, z] : [z, x];
    k.gable(l, [m - 6, m + 6], [at - o, at + o], 0, { ...L, roof: a, gable: a, verge: b, course: b, ridge: 40 }, { step: 4 });
    const s = k.side(2 - l, out, at + out * o, m - 6, 0);
    keeper(k)(() => { for (const u of [5, 6]) s.boardV(u, 0, 4, C.black); });
    for (const u of [4, 7]) s.fin(u + (u > 5 ? 1 : 0), 0, 4, b); // the flaps, tied back
    s.rodV(6, 0, 6, 40, false, 1);
  };
  // A fire of crossed logs on a round of stones, a bar over it for the pot, and benches.
  const fire = (k, x, z, L) => {
    plate(k, x, z, 0, L.stone == 3 ? 3 : 1), k.box(x - 2, 1, z - 2, x + 2, 2, z + 2, C.black);
    for (const e of [-1, 1]) k.rod(0, x - 3, 2, z + e, 6, 40), k.rod(2, x + e, 2, z - 3, 6, 40);
    // Tongues of flame: two pairs of upright triangles across each other, leaning opposite ways.
    for (const s of [k.side(2, 1, x, z - 2, 2), k.side(0, 1, z, x - 2, 2)]) s.half(0, 0, C.orange, 0), s.half(0, 0, C.yellow, 1, 0, 1);
    for (const e of [-3, 3]) k.rod(1, x, 1, z + e, 7, 40);
    k.rod(2, x, 8, z - 3, 6, 40);
    for (const [l, a, b] of [[2, x - 8, z - 3], [2, x + 7, z - 3], [0, x - 3, z - 8]]) {
      k.beam(l, 2 - l, a, 1, b, 6, C.brown);
      for (const e of [1, 5]) k.rod(1, l ? a : a + e, 0, l ? b + e : b, 1, 40), k.rod(1, l ? a + 1 : a + e, 0, l ? b + e : b + 1, 1, 40);
    }
  };
  // Wood for it.
  const logs = (k, x, z) => woodpile(k, k.side(2, 1, x, z, 0), 0, 6, true);
  const CAMPS = {
    // Tents round a fire, open towards it.
    p1(k, L, r) {
      fire(k, 0, 0, L);
      const all = [[0, -20, 0, 1], [2, 0, -19, 1], [2, 0, 19, -1]];
      if (r() < 0.6) all[1] = [2, -2, -19, 1];
      all.forEach(([l, x, z, out], i) => tent(k, l, x + (l ? r.int(-3, 3) : 0), z + (l ? 0 : r.int(-3, 3)), i ? 5 : 6, out, i % 2 ? L.second : L.cloth, i % 2 ? L.cloth : L.second, L));
      logs(k, 8, r.pick([-13, 7]));
      flag(k, 12, 0, 0, L.second, 9);
    },
    // The striped pavilion of someone of rank between two plain tents.
    p2(k, L, r) {
      const w = 14,
        S = k.sides(-14, -7, 0, 7, 0);
      for (const [n, s] of Object.entries(S)) {
        k.wall(s, w, 7, n == 'front' ? [[5, 9, 0, 4]] : [], L.cloth);
        if (n == 'front') keeper(k)(() => { for (let u = 5; u < 9; u++) s.post(u, 0, C.black, -1); });
        for (let u = 0; u < w; u += 2) for (const e of u < 7 ? [u] : [u + 1]) if (n != 'front' || e < 4 || e > 9) s.boardV(e, 0, 6, L.second);
      }
      // Its roof comes to a point; along the eaves hangs a row of tongues in both colours.
      const t = k.hip(-15, -8, 1, 8, 7, L.second);
      for (const s of Object.values(k.sides(-15, -8, 1, 8, 5))) for (let u = 0; u < 16; u += 4) s.tip(u, 0, u % 8 ? L.second : L.cloth, 0, true);
      flag(k, -7, t - 1, 0, L.second, 5);
      for (const e of [-1, 1]) tent(k, 2, r.int(-9, -5), e * 17, 5, 1, e > 0 ? L.second : L.cloth, e > 0 ? L.cloth : L.second, L);
      fire(k, 13, 0, L);
      logs(k, 6, 8);
    },
    // A lookout on legs over two tents behind a fence.
    p3(k, L, r) {
      const flip = r() < 0.5 ? -1 : 1,
        z = 9 * flip,
        h = 11;
      for (const a of [-13, -5]) for (const b of [z - 4, z + 3]) bar(k, 1, a, 0, b, h, C.brown);
      for (const y of [3, 7]) for (const b of [z - 4, z + 4]) k.beam(0, 1, -13, y, b, 9, C.brown);
      k.box(-14, h, z - 5, -3, h + 1, z + 5, C.brown);
      railing(k, -14, z - 5, -3, z + 5, h + 1, true);
      for (const a of [-13, -4]) for (const b of [z - 4, z + 4]) k.rod(1, a, h + 1, b, 7, 40);
      k.gable(0, [z - 7, z + 7], [-15, -2], h + 7, { ...L, roof: L.second, gable: L.cloth, verge: L.cloth, course: L.cloth, ridge: 40 }, { step: 4 });
      const s = k.side(2, 1, -3, z - 2, 0);
      for (const u of [0, 2]) s.rodV(u, 0, h + 1, 40, false, 1);
      for (let v = 1; v < h; v += 2) s.rodH(0, v, 2, 40, false, 1);
      tent(k, 0, -8, -9 * flip, 6, 1, L.cloth, L.second, L);
      tent(k, 2, 13, -14 * flip, 5, flip, L.second, L.cloth, L);
      fire(k, 11, 3 * flip, L);
      logs(k, 1, 13 * flip - 3);
      fence(k, 2, 22, -10, 20);
    },
  };
  BUILDINGS.camp = (r, look, form) => {
    const L = campLook(look, r),
      k = F.kit(L);
    (CAMPS[form] ?? CAMPS[r.pick(Object.keys(CAMPS))])(k, L, r);
    return { k };
  };
  F.FORMS.camp = Object.keys(CAMPS);
})();
