// Auto deco's roadside: what the people of a place build along their road. Loaded after tm_autodeco_facade.js,
// tm_autodeco_houses.js and tm_autodeco_nature.js, and before tm_autodeco.js.
//
// plan(c, story, look) -> [{ kind, why, parts, x, y, z }]: groups of parts in the map's own tiles, each with its reason. It
// is asked for once the ground and the buildings stand and before anything is planted. Whoever asks adds the parts (c.add).
// The only thing it changes is c.sight: the lines along which a driver reads the boards go into it, so that nothing is
// planted in them. c is what tm_autodeco.js gives land.plan; c.lane(x, z), if there is one, says
// where a lane or path runs that nothing may stand on.
// room(c) -> [{ x, z, r }]: where the start and finish gates would like to stand, for a scene to keep free of buildings.
//
// Nothing here is set out at regular intervals. Each thing has a job, and a road that asks for nothing gets nothing:
// - a gate over the start and a bigger one over the finish, with a stand for the people who wait there; where there is no
//   room for one a light gate, then two flags, then a board: the finish always in black and white;
// - a barrier on the outside of a corner, from where a car that does not turn would leave the road to where the danger is
//   over, and a rail where the ground falls away beside the road;
// - the game's own small arrow beyond the hardest corner of the map;
// - two flags at the lip of the first long jump;
// - a wall in front of the slope where the road is cut into one;
// - lamps where the road passes the houses, a shrine at the worst corner, the road keeper's hut on a quiet stretch, a stall
//   before the finish, a bench where there is something to look at, a stone at half way.
// All of it is made of the scene's own materials (look), on the walls, roofs and rods of tm_autodeco_facade.js.
// With Better Editor blocks thin fences and walls follow a corner in turns of 45 degrees. Without them it is a bank a tile
// high, its edge a tile exact, or posts and two rails in straight lengths where the ground is too uneven for a bank.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { solid } = B,
    { abs, min, max, floor, round, hypot, sign, PI } = Math;

  // Better Editor's own small parts, by what they are.
  const OWN = { fence: 5311, wall: 5312, hedge: 3357, hay: 3024, blocks: 1876, log: 1883, post: 1857, tall: 1858, lamp: 5313, stone: 5594, row: 5596, rock: 5589 };

  // ==== what the place builds with ===================================================================================
  // rail and hard: the barrier of our own parts for a drop or a corner, and for a hard corner (BARRIERS); gate: [start,
  // finish] (GATES); shrine: what stands at the worst corner (SHRINES).
  const CUSTOMS = {
    timber: { rail: ['fence', 'hedge'], hard: ['hay', 'boards'], gate: ['frame', 'gatehouse'], shrine: 'niche' },
    alpine: { rail: ['fence', 'boards'], hard: ['wall', 'boards'], gate: ['frame', 'gatehouse'], shrine: 'niche' },
    east: { rail: ['fence'], hard: ['wall'], gate: ['torii', 'sanmon'], shrine: 'lantern' },
    castle: { rail: ['stones', 'fence'], hard: ['wall'], gate: ['arch', 'gatehouse'], shrine: 'cross' },
    marble: { rail: ['stones'], hard: ['wall'], gate: ['columns', 'portico'], shrine: 'niche' },
    adobe: { rail: ['stones', 'fence'], hard: ['wall'], gate: ['arch', 'gatehouse'], shrine: 'niche' },
    sandstone: { rail: ['stones'], hard: ['wall'], gate: ['arch', 'pylons'], shrine: 'niche' },
    harbour: { rail: ['fence'], hard: ['boards'], gate: ['masts', 'beacons'], shrine: 'niche' },
    wild: { rail: ['logs', 'rocks'], hard: ['rocks', 'logs'], gate: ['logs', 'rocks'], shrine: 'cairn' },
  };
  // Barriers of our own thin parts, along a line of pieces 4 long (or step, where they must close up).
  // along: what lies along each piece ([part, how far along it, how far behind it, height]), joint: what stands where two pieces meet, end: at both ends.
  const row = (id, n, step, back = 0, y = 0) => Array.from({ length: n }, (_, i) => [id, (i - (n - 1) / 2) * step, back, y]);
  const BARRIERS = {
    fence: { along: row(OWN.fence, 1, 4), end: OWN.post },
    hedge: { along: row(OWN.hedge, 1, 4), end: OWN.post },
    boards: { along: [...row(OWN.blocks, 1, 4), ...row(OWN.fence, 1, 4, 1)], joint: OWN.post, end: OWN.post },
    hay: { along: [...row(OWN.hay, 3, 1.5), ...row(OWN.fence, 1, 4, 1)], joint: OWN.post, end: OWN.post },
    wall: { along: [...row(OWN.wall, 1, 4), ...row(OWN.wall, 1, 4, 0.5)], end: OWN.stone, step: 3.5 },
    stones: { along: row(OWN.wall, 1, 4), end: OWN.stone, step: 3.5 },
    logs: { along: [...row(OWN.log, 1, 4), ...row(OWN.log, 1, 4, 0, 0.5)], joint: OWN.post, end: OWN.post },
    rocks: { along: [...row(OWN.row, 1, 4)], end: OWN.rock },
  };

  // ==== gates ========================================================================================================
  // Built round the road's middle line: x along the driving, z to its right, y 0 the layer the road lies in. The road takes
  // z from a to b, and a gate leaves a tile more on each side and four layers over it. g: [left, right] the ground there.
  const post = (k, x, z, y0, y1, c) => {
    // Four boards crossed: a post two tiles thick with ribs.
    k.beam(1, 2, x, y0, z, y1 - y0, c), k.beam(1, 2, x, y0, z - 1, y1 - y0, c), k.beam(1, 0, x, y0, z, y1 - y0, c), k.beam(1, 0, x - 1, y0, z, y1 - y0, c);
  };
  // Cloth hanging down a face that looks along x (out 1 or -1) from a bar at v, w wide from u. free: the bar reaches from
  // the wall a tile behind it, so that the cloth hangs free of what is there.
  const banner = (k, face, out, u, w, v, len, c, trim, free = false) => {
    const s = k.side(2, out, face);
    for (let i = 0; i < w; i++) s.boardV(u + i, v - len, len, w % 2 && i == floor(w / 2) ? trim : c);
    s.shelf(u - 1, v, w + 2, 40, free ? -1 : 0);
  };
  // A pole h high with a flag of two stripes: along x, or across the way of whoever comes along x. to: the end it flies to.
  const flag = (k, x, z, y, h, c, c2, to = -1, across = false) => {
    k.beam(1, across ? 0 : 2, x, y, z, h, 40);
    const at = to < 0 ? -4 : 0;
    for (const [i, q] of [[2, c], [3, c2]]) across ? k.beam(2, 1, x + 1, y + h - i, z + at, 4, q) : k.beam(0, 1, x + at, y + h - i, z + 1, 4, q);
  };
  // The finish's own mark: black and white fields in rows on a face, n fields of 4 wide.
  const chequer = (k, face, out, u, v, n, rows = 3) => {
    const s = k.side(2, out, face);
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) s.boardH(u + 4 * i, v + j, 4, (i + j) % 2 ? 2 : 32);
  };
  const fields = (a, b) => [((a + b) >> 1) - 2 * floor((b - a) / 4), floor((b - a) / 4)];
  const battlements = (k, x0, z0, x1, z1, y, c) => {
    k.box(x0 - 1, y, z0 - 1, x1 + 1, y + 1, z1 + 1, c);
    k.battlements(x0 - 1, z0 - 1, x1 + 1, z1 + 1, y + 1, c, 1);
  };
  const GATES = {
    // Two pairs of posts on stone feet, a double beam with braces and a small roof.
    frame(k, L, r, { a, b, g, mark }) {
      const H = 7,
        w = b - a + 10,
        m = (a + b) >> 1;
      [a - 3, b + 3].forEach((z, i) => {
        const foot = max(1, g[i] + 1);
        k.box(-4, g[i], z - 2, 4, foot, z + 2, L.stone);
        for (const x of [-2, 2]) post(k, x, z, foot, H, 40);
        k.beam(0, 1, -2, H - 3, z, 4, 40);
      });
      for (const x of [-2, 2]) for (const y of [H - 2, H - 1]) k.beam(2, 1, x, y, a - 5, w, 40);
      k.box(-3, H, a - 5, 3, H + 1, b + 5, L.band);
      k.low(2, [-4, 4], [a - 6, b + 6], H + 1, L, { walls: [-3, 3], ends: [a - 5, b + 5] });
      if (mark) for (const o of [1, -1]) chequer(k, 3 * o, o, ...((q) => [q[0], H - 3, q[1]])(fields(a - 2, b + 2)));
      else for (const o of [1, -1]) for (const y of [H - 2, H - 1]) k.side(2, o, 3 * o).boardH(m - 4, y, 8, y % 2 ? L.leaf : L.door);
    },
    // Two towers with a room over the road between them.
    gatehouse(k, L, r, { a, b, g }) {
      const flat = L.roofs == 'flat',
        stone = F.lookName(L) == 'castle',
        W = 10,
        T = stone || flat ? 15 : 13,
        w = b - a + 4,
        D = 4,
        X = stone || flat ? 6 : 5; // the room's battlements stand a tile out, and still behind the towers' front
      [[a - 2 - W, 0], [b + 2, 1]].forEach(([z0, i]) => {
        const S = k.body({ x0: -X, z0, x1: X, z1: z0 + W, y0: g[i], V: T - g[i] - 1, trim: T - g[i] - 1 - (stone || flat ? 0 : 1), below: stone || flat ? undefined : [6 - g[i], L.stone], bands: stone || flat ? {} : { front: [6 - g[i]], back: [6 - g[i]] }, front: [{ type: 'side', u: 4, v: 8 - g[i] }], back: [{ type: 'side', u: 4, v: 8 - g[i] }] }, L);
        if (stone || flat) battlements(k, -X, z0, X, z0 + W, T, L.stone2);
        else k.cap(-5, z0, W, T + 1, L, 'rod');
        for (const [face, out] of [[-X, -1], [X, 1]]) if (stone) banner(k, face, out, z0 + 3, 3, 8, 5, L.door, L.verge);
      });
      // The room: a floor on beams, windows to both sides and its own roof.
      k.box(-D, 5, a - 2, D, 6, b + 2, L.corner);
      const S = k.sides(-D, a - 2, D, b + 2, 6),
        n = floor((w - 2) / 6),
        gap = floor((w - 4 * n) / (n + 1));
      for (const s of [S.front, S.back]) k.facade(s, w, stone || flat ? 7 : 5, Array.from({ length: n }, (_, i) => ({ type: stone ? 'leaded' : 'casement', u: gap + i * (4 + gap), v: 0 })), L, { corners: [0, 0] });
      if (stone || flat) battlements(k, -D, a - 1, D, b + 1, 13, L.stone2);
      else k.gable(2, [-D - 2, D + 2], [a - 2, b + 2], 10, L, { ends: ['open', 'open'] });
      const [u, m] = fields(a - 2, b + 2);
      for (const o of [1, -1]) chequer(k, D * o, o, u, 4, m, 2);
    },
    // One round arch in a thick wall with its own battlements or parapet.
    arch(k, L, r, { a, b, g, mark }) {
      const H = 8,
        flat = L.roofs == 'flat',
        rib = L.stone2 == L.wall ? L.band : L.stone2,
        top = H + (mark ? 4 : 2); // the finish's fields need a higher wall over the arch
      [a - 7, b + 2].forEach((z, i) => {
        k.box(-3, g[i], z, 3, H, z + 5, L.wall);
        k.box(-4, g[i], z - 1, 4, g[i] + 2, z + 6, L.stone == L.wall ? rib : L.stone);
        i ? k.box(-4, 4, z, 4, 5, z + 6, rib) : k.box(-4, 4, z - 1, 4, 5, z + 5, rib);
      });
      for (let x = -3; x < 3; x++) for (const e of [0, 1]) k.put(solid('BlockInnerCorner', [1, 4, 4], [[0, 1, e], [0, 0, e], [0, 1, 1 - e]], [[0, 0, 1 - e]]), x, H - 4, e ? b - 2 : a - 2, L.wall);
      k.box(-3, H, a - 7, 3, top, b + 7, L.wall);
      if (flat) {
        for (let z = a - 6; z < b + 7; z += 2) for (const o of [1, -1]) k.side(2, o, 3 * o).rodOut(z, top - 1, 1, 40);
        k.box(-3, top, a - 2, 3, top + 2, b + 2, L.wall);
        for (const z of [a - 7, b + 3]) k.box(-3, top, z, 3, top + 1, z + 4, L.wall);
      } else battlements(k, -3, a - 7, 3, b + 7, top, L.stone2);
      for (const o of [1, -1]) for (const z of [a - 6, b + 3]) for (const i of [0, 1, 2]) k.side(2, o, 3 * o).boardV(z + i, 6, 4, i == 1 ? L.verge : L.door);
      if (mark) for (const o of [1, -1]) chequer(k, 3 * o, o, ...((q) => [q[0], H, q[1]])(fields(a - 2, b + 2)));
    },
    // Two red posts, a beam through them and a longer one on top.
    torii(k, L, r, { a, b, g, mark }) {
      const H = 9,
        c = L.gate ?? 33,
        w = b - a,
        m = (a + b) >> 1;
      [a - 3, b + 3].forEach((z, i) => {
        k.box(-2, g[i], z - 2, 2, g[i] + 1, z + 2, 1);
        post(k, 0, z, g[i] + 1, H, c);
      });
      for (const x of [-1, 0]) k.beam(2, 0, x, H - 2, a - 5, w + 10, c), k.beam(2, 1, x, H, a - 6, w + 12, c);
      k.beam(2, 1, 0, H - 1, a - 5, w + 10, c);
      k.box(-2, H + 1, a - 7, 2, H + 2, b + 7, 32);
      k.box(-2, H - 2, m - 2, 2, H, m + 2, 32);
      if (mark) for (const o of [1, -1]) chequer(k, 2 * o, o, ...((q) => [q[0], H - 3, q[1]])(fields(a - 2, b + 2)));
    },
    // A temple gate: four pairs of posts, a room with a rail over them, one wide roof over the other.
    sanmon(k, L, r, { a, b, g }) {
      const z0 = a - 8,
        z1 = b + 8,
        c = 33,
        w = z1 - z0;
      [[z0, 0], [b + 2, 1]].forEach(([z, i]) => {
        k.box(-5, g[i], z - 1, 5, max(1, g[i] + 1), z + 7, 1);
        for (const x of [-3, 3]) for (const q of [z + 1, z + 5]) post(k, x, q, max(1, g[i] + 1), 7, c);
        k.box(-1, max(1, g[i] + 1), z + 1, 1, 6, z + 5, L.wall);
      });
      k.box(-5, 6, z0, 5, 7, z1, c);
      k.hip(-8, z0 - 3, 8, z1 + 3, 7, L.roof, 2);
      k.box(-5, 9, z0, 5, 10, z1, c);
      const S = k.sides(-3, z0 + 2, 3, z1 - 2, 10),
        U = w - 4,
        n = floor((U - 3) / 6),
        gap = (U - 6 - 4 * n) / max(1, n - 1);
      for (const s of [S.front, S.back]) {
        k.facade(s, U, 5, Array.from({ length: n }, (_, i) => ({ type: 'lattice', u: 3 + round(i * (4 + gap)), v: 0 })), { ...L, corner: c });
        for (let u = 0; u <= U; u += 4) s.rodV(u, 0, 2, 40, false, 1);
        s.shelf(-1, 2, U + 2, c, 0);
      }
      for (const s of [S.left, S.right]) k.facade(s, 6, 5, [], { ...L, corner: c });
      for (const o of [1, -1]) chequer(k, 5 * o, o, ...((q) => [q[0], 4, q[1]])(fields(a - 2, b + 2)));
      k.box(-4, 15, z0 + 1, 4, 16, z1 - 1, c);
      k.hip(-6, z0 - 1, 6, z1 + 1, 16, L.roof);
    },
    // Two columns a side under one long stone.
    columns(k, L, r, { a, b, g, mark }) {
      const H = 8;
      [a - 6, b + 2].forEach((z, i) => {
        k.box(-3, g[i], z - 1, 3, g[i] + 1, z + 5, L.stone);
        for (const x of [-2, 0]) k.box(x == -2 ? -2 : -1, g[i] + 1, x == -2 ? z + 1 : z, x == -2 ? 2 : 1, H - 1, x == -2 ? z + 3 : z + 4, L.stone);
        k.box(-3, H - 1, z - 1, 3, H, z + 5, L.stone2);
      });
      k.box(-3, H, a - 7, 3, H + 2, b + 7, L.stone);
      k.box(-4, H + 2, a - 8, 4, H + 3, b + 8, L.stone2);
      if (mark) for (const o of [1, -1]) chequer(k, 3 * o, o, ...((q) => [q[0], H, q[1]])(fields(a - 2, b + 2)), 2);
    },
    // Rows of columns and a gable that looks at the driver.
    portico(k, L, r, { a, b, g }) {
      const half = 8 + ((b - a) >> 1),
        m = (a + b) >> 1,
        n = Math.ceil((half + 1) / 4) * 4,
        H = 10;
      for (const i of [0, 1])
        for (const q of [2, 7]) {
          const z = i ? b + q : a - q - 4;
          for (const x of [-7, 3]) {
            k.box(x, g[i], z - (q > 2 && !i ? 1 : 0), x + 4, g[i] + 2, z + 4, L.stone);
            k.box(x + 1, g[i] + 2, z, x + 3, H - 1, z + 4, L.stone), k.box(x, g[i] + 2, z + 1, x + 4, H - 1, z + 3, L.stone);
            k.box(x, H - 1, z, x + 4, H, z + 4, L.stone2);
          }
        }
      k.box(-8, H, m - n, 8, H + 2, m + n, L.stone);
      k.low(0, [m - n, m + n], [-9, 9], H + 2, L, { walls: [m - n + 1, m + n - 1], ends: [-8, 8] });
      const [u, f] = fields(a - 2, b + 2);
      for (const o of [1, -1]) chequer(k, 8 * o, o, u, H - 3, f);
    },
    // Two leaning towers of cut stone with a beam between them.
    pylons(k, L, r, { a, b, g }) {
      [[a - 14, 0], [b + 2, 1]].forEach(([z, i]) => {
        const H = 18;
        for (let y = g[i], n = 0; y < H; y += 4, n++) k.box(-6 + min(3, n), y, z + (i ? 0 : min(3, n)), 6 - min(3, n), min(H, y + 4), z + 12 - (i ? min(3, n) : 0), L.stone);
        k.box(-4, H, z + (i ? 0 : 2), 4, H + 1, z + (i ? 10 : 12), L.stone2);
        for (const o of [1, -1]) banner(k, 3 * o, o, z + 5, 3, H - 1, 8, L.door, L.verge);
      });
      k.box(-3, 6, a - 2, 3, 10, b + 2, L.stone);
      k.box(-4, 10, a - 2, 4, 11, b + 2, L.stone2);
      const [u, f] = fields(a - 2, b + 2);
      for (const o of [1, -1]) chequer(k, 3 * o, o, u, 7, f);
    },
    // Two masts with a yard each and pennants between them.
    masts(k, L, r, { a, b, g, mark }) {
      const H = 14;
      [a - 3, b + 3].forEach((z, i) => {
        k.box(-2, g[i], z - 2, 2, g[i] + 1, z + 2, L.stone);
        post(k, 0, z, g[i] + 1, H, 40);
        for (const x of [-1, 0]) k.beam(2, 0, x, H - 3, i ? z - 2 : z - 6, 8, 40);
        flag(k, 0, z, H - 1, 6, L.verge, L.door, i ? 1 : -1, true);
      });
      k.beam(2, 1, 0, 8, a - 4, b - a + 8, 40);
      for (let z = a - 2, i = 0; z + 4 <= b + 2; z += 4, i++) k.side(2, 1, 1).tip(z, 6, (mark ? [32, 2] : [L.door, L.verge])[i % 2], 0, true);
    },
    // Two striped beacons with a light on top, a beam with lamps between them.
    beacons(k, L, r, { a, b, g }) {
      const T = 16;
      [[a - 10, 0], [b + 2, 1]].forEach(([z, i]) => {
        i ? k.box(-5, g[i], z, 5, g[i] + 2, z + 9, L.stone) : k.box(-5, g[i], z - 1, 5, g[i] + 2, z + 8, L.stone);
        for (let y = g[i] + 2, n = 0; y < T; n++) {
          const to = min(T, y + 4);
          k.box(-4, y, z, 4, to, z + 8, n % 2 ? 33 : 2);
          y = to;
        }
        k.box(-5, T, z - 1, 5, T + 1, z + 9, L.stone);
        for (const [s, u] of Object.values(k.sides(-5, z - 1, 5, z + 9, T + 1)).map((s) => [s, 10])) {
          for (let q = 0; q <= u; q += 5) s.rodV(q, 0, 2, 1);
          s.rodH(0, 2, u, 1);
        }
        k.box(-2, T + 1, z + 2, 2, T + 5, z + 6, 35);
        for (const x of [-2, 2]) for (const q of [z + 2, z + 6]) k.rod(1, x, T + 1, q, 4, 1);
        k.hip(-4, z, 4, z + 8, T + 5, 33);
        k.rod(1, 0, T + 7, z + 4, 5, 40);
      });
      k.box(-2, 6, a - 2, 2, 7, b + 2, 40);
      const [u, n] = fields(a - 2, b + 2);
      for (const o of [1, -1]) chequer(k, 3 * o, o, u, 8, n), k.box(o > 0 ? 2 : -3, 7, a - 2, o > 0 ? 3 : -2, 12, b + 2, 40), k.side(2, o, 3 * o).boardH(a - 2, 11, b - a + 4, 40);
    },
    // Trunks: two a side on each other's shoulders, two across, a cloth between them.
    logs(k, L, r, { a, b, g, mark }) {
      const H = 7,
        m = (a + b) >> 1;
      [a - 3, b + 3].forEach((z, i) => {
        for (const x of [-2, 2]) post(k, x, z, g[i], H + (x > 0 ? 3 : 2), 40);
        for (const y of [max(1, g[i] + 1), 4]) k.beam(0, 1, -4, y, z, 8, 40);
      });
      for (const x of [-3, 3]) {
        for (const y of [H - 1, H]) k.beam(2, 1, x, y, a - 6 - (y & 1), b - a + 12, 40), k.beam(2, 1, x + sign(x), y, a - 6 - (y & 1), b - a + 12, 40);
        mark ? chequer(k, x + sign(x), sign(x), ...((q) => [q[0], H + 1, q[1]])(fields(a - 2, b + 2))) : banner(k, x + 2 * sign(x), sign(x), m - 2, 5, H + 1, 4, L.theme == 'desert' ? 34 : 2, 33, true);
      }
      for (let z = a - 4; z < b + 4; z += 3) k.beam(0, 2, -4, H + 1, z, 8, 40);
    },
    // Rock heaped into two piers that lean together, a slab over them with grass and stones on it, cloth hung from it.
    rocks(k, L, r, { a, b, g }) {
      const c = L.rock,
        T = 9;
      [0, 1].forEach((i) => {
        for (let y = g[i], n = 0; y < T; n++) {
          const to = min(T, y + r.int(1, 3)),
            out = max(0, 4 - n) + r.int(0, 2),
            [x0, x1] = [-4 - r.int(-1, 2), 4 + r.int(-1, 2)],
            lean = y >= 5 ? 1 : 0;
          i ? k.box(x0, y, b + 2 - lean, x1, to, b + 6 + out, c) : k.box(x0, y, a - 6 - out, x1, to, a - 2 + lean, c);
          y = to;
        }
        // Broken pieces lean against the outside.
        const z = i ? b + 8 : a - 12;
        for (const x of [-5, 1]) k.put(solid('BlockSlopedUp', [4, 4, 2], [[0, 1, i ? 0 : 1], [1, 1, i ? 0 : 1]], [[0, 1, i ? 1 : 0], [1, 1, i ? 1 : 0]]), x + r.int(0, 1), g[i], z + 2 - (i ? r.int(1, 2) : -r.int(0, 1)), c);
      });
      k.box(-4, T, a - 6 - r.int(0, 2), 4, T + 2, b + 5, c);
      k.box(-3 - r.int(0, 1), T + 2, a - 3, 3, T + 3, b + 6 + r.int(0, 1), c);
      k.box(-3, T + 3, a - 2, 2, T + 4, b + 3, L.ground);
      k.slope(-2, a - 6, 2, a - 2, T + 2, 3, c), k.slope(-3, b + 3, 1, b + 7, T + 3, 2, L.ground);
      const [u, n] = fields(a - 2, b + 2);
      for (const o of [1, -1]) chequer(k, 7 * o, o, u, T - 3, n), k.box(o > 0 ? 4 : -8, T, a - 2, o > 0 ? 8 : -4, T + 1, b + 2, 40);
    },
    // Where the ground leaves room for a post and no more: two posts on a stone foot with a braced beam, and boards on it.
    span(k, L, r, { a, b, g, mark }) {
      const H = 10;
      [a - 3, b + 3].forEach((z, i) => {
        k.box(-2, g[i], z - 2, 2, g[i] + 1, z + 2, L.stone);
        post(k, 0, z, g[i] + 1, H, 40);
        k.box(-2, H, z - 2, 2, H + 1, z + 2, 40), k.helm(-2, H + 1, z - 2, L);
      });
      for (const y of [5, H - 1]) for (const x of [-1, 0]) k.beam(2, 0, x, y, a - 4, b - a + 8, 40);
      const [u, n] = fields(a - 2, b + 2);
      for (const o of [1, -1]) {
        if (mark) chequer(k, o, o, u, 6, n);
        else for (const v of [6, 7, 8]) k.side(2, o, o).boardH(u, v, 4 * n, v == 7 ? L.verge : L.door);
      }
    },
  };

  // ==== signs and stones =============================================================================================
  // These look along +x at whoever comes, y 0 the ground. up: how far the road is over that.
  const SIGNS = {
    // The game's own small arrow on two short posts, n of them side by side. to: 1 when they point to +z (the driver's left).
    arrows(k, L, r, n, to, up) {
      for (let i = 0; i < n; i++) k.parts.push({ id: root.TM_AUTODECO.stock[to > 0 ? 'SignArrowLeft' : 'SignArrowRight'], x: 2, y: up + 2, z: 4 * i + 2, rot: 1, axis: 0, color: 1 });
      for (const z of [1, 4 * n - 1]) k.rod(1, 0, 0, z, up + 2, 40);
    },
    // The finish's black and white fields on a big board between two posts, where nothing can stand over the road.
    goal(k, L, r, up) {
      const s = k.side(2, 1, 0, 0, up + 2);
      for (const u of [1, 4, 7]) s.plate(u, 1, 40); // a tile short of the fields all round, or their edges would flicker
      chequer(k, 0, 1, 0, up + 2, 3, 4);
      for (const z of [2, 10]) k.box(-4, 0, z - 2, 0, 1, z + 2, L.stone), post(k, -2, z, 1, up + 7, 40);
      for (const x of [-3, -2, -1, 0]) k.beam(2, 0, x, up + 7, -1, 14, L.roof);
    },
    // Arms on a post, one for each place it names.
    finger(k, L) {
      k.box(-2, 0, -2, 2, 1, 2, L.stone), post(k, 0, 0, 1, 7, 40);
      for (const a of [[2, 1, 1, 5, 0], [2, 1, 1, 3, -5], [0, 1, 0, 4, 1]]) k.beam(...a, 5, 40); // bare wood: blank white boards are no signs
      k.box(-2, 7, -2, 2, 8, 2, L.roof);
    },
    // A stone with a pointed head and a stroke for each quarter of the way.
    milestone(k, L, r, n) {
      const s = k.side(2, 1, 0, 0, 1);
      k.box(-3, 0, -1, 2, 1, 5, L.stone);
      for (const p of [0, -1]) s.plate(0, 0, L.stone, p), s.tip(0, 4, L.stone, p);
      for (let i = 0; i < n; i++) s.rodV(i + (n == 1 ? 2 : 1), 1, 2, 40);
    },
    // A lantern on a post, where none of our own lamps can stand.
    lamp(k, L) {
      k.box(-2, 0, -2, 2, 1, 2, L.stone), post(k, 0, 0, 1, 6, 40);
      k.helm(-2, 6, -2, { verge: 35, roof: 35 });
      k.box(-2, 8, -2, 2, 9, 2, 40), k.helm(-2, 9, -2, { verge: L.roof, roof: L.roof });
    },
  };
  const SHRINES = {
    // A niche with a light in it on a stone foot, under a small roof.
    niche(k, L) {
      const wall = L.wall == 40 ? 2 : L.wall,
        s = k.side(2, 1, 2, -2, 2);
      k.box(-4, 0, -3, 3, 1, 3, L.stone), k.box(-3, 1, -2, 1, 6, 2, wall), k.box(-2, 1, -2, 2, 2, 2, wall);
      k.wall(s, 4, 4, [[1, 3, 0, 4]], wall);
      for (const u of [1, 2]) s.post(u, 0, 35);
      for (const u of [1, 3]) s.rodV(u, 0, 4, 40);
      s.shelf(-1, 0, 6, L.stone);
      k.box(-4, 6, -3, 3, 7, 3, L.band), k.hip(-5, -4, 3, 4, 7, L.roof);
    },
    // A stone lantern before a small red gate.
    lantern(k, L) {
      k.box(-4, 0, -2, 0, 1, 2, 1), post(k, -2, 0, 1, 5, 1), k.box(-5, 5, -3, 1, 6, 3, 1);
      k.box(-4, 6, -2, 0, 9, 2, 35), k.box(-5, 9, -3, 1, 10, 3, 1), k.helm(-4, 10, -2, { verge: 1, roof: 1 });
      for (const z of [-5, 5]) post(k, 4, z, 0, 9, 33);
      for (const x of [3, 4]) k.beam(2, 0, x, 6, -6, 12, 33), k.beam(2, 0, x, 8, -7, 14, 33);
      k.box(2, 9, -8, 6, 10, 8, 32);
    },
    // A cross on two steps.
    cross(k, L) {
      k.box(-3, 0, -3, 3, 1, 3, L.stone), k.box(-2, 1, -2, 2, 2, 2, L.stone), post(k, 0, 0, 2, 10, L.stone2);
      for (const x of [-1, 0]) k.beam(2, 0, x, 7, -3, 6, L.stone2), k.beam(2, 0, x, 8, -3, 6, L.stone2);
      k.beam(2, 1, 0, 7, -3, 6, L.stone2);
    },
    // Flat stones one on the other, the way walkers mark a path, with a pole and a cloth on it.
    cairn(k, L) {
      k.box(-3, 0, -3, 3, 1, 2, L.rock), k.box(-2, 1, -3, 3, 2, 3, L.rock), k.box(-2, 2, -2, 2, 3, 2, L.rock), k.helm(-2, 3, -2, { verge: L.rock, roof: L.rock });
      flag(k, 0, 3, 0, 10, 33, 2);
    },
  };

  // ==== places by the road ===========================================================================================
  // They look along +x, at the road.
  const PLACES = {
    // The hut of those who look after the road: a door, windows that see both ways, spare planks on trestles and a flag to
    // stop the traffic with.
    hut(k, L, r) {
      const D = 14,
        X = 10,
        flip = r() < 0.5,
        S = k.body({ x0: 0, z0: 0, x1: X, z1: D, V: 7, front: [{ type: 'plank', u: flip ? 8 : 4, v: 0 }, { type: 'sixpane', u: flip ? 4 : 8, v: 1 }], left: [{ type: 'sixpane', u: 4, v: 1 }], right: [{ type: 'sixpane', u: 4, v: 1 }], back: [] }, L);
      if (L.roofs == 'flat') battlements(k, 0, 0, X, D, 8, L.wall);
      else k.gable(2, [-2, X + 2], [-1, D + 1], 7, L), k.chimney(2, 4, flip ? 8 : 2, 9, 15, L);
      k.steps(S.front, flip ? 7 : 3, 4, L);
      const z = flip ? -6 : D + 2;
      for (const x of [1, 6]) k.beam(2, 1, x, 0, z - 1, 6, L.stone);
      for (let i = 0; i < 4; i++) k.beam(0, 2, 0, 1, z + i, 8, i % 2 ? L.box : 40);
      for (let i = 0; i < 2; i++) k.beam(0, 2, 0, 2, z + 1 + i, 8, 40), k.rod(1, 2, 1, z + 1 + i, 1, 40);
      flag(k, X + 3, flip ? D - 2 : 1, 0, 9, 33, 2);
    },
    // A stall: a counter with goods on it, shelves behind, a striped awning over both.
    stall(k, L, r) {
      const W = 12,
        c = [L.leaf, 2, 3].filter((q, i, l) => l.indexOf(q) == i);
      k.box(0, 0, 0, 8, 1, W, L.stone), k.box(0, 1, 0, 1, 7, W, L.gable);
      k.box(4, 1, 1, 8, 3, W - 1, L.box), k.side(2, 1, 8).shelf(1, 3, W - 2, L.verge);
      const s = k.side(2, 1, 1);
      for (const v of [3, 5]) s.shelf(1, v, W - 2, 40);
      for (const z of [1, W - 1]) k.rod(1, 8, 1, z, 5, 40);
      for (let i = 0; i < 3; i++) k.slope(5, 4 * i, 9, 4 * i + 4, 6, 0, c[i % 2]), k.box(-1, 7, 4 * i, 5, 8, 4 * i + 4, c[i % 2]);
      const goods = [33, 34, 35, 36].filter((q) => q != L.box);
      for (let i = 0; i < 2; i++) k.side(2, 1, 6 + i).tip(2 + 5 * i, 3, goods[(i + r.int(0, 2)) % goods.length]);
    },
    // A bench, a table and a low wall with a view over it.
    bench(k, L) {
      for (const z of [0, 7]) for (const x of [-2, 0, 3, 6]) k.rod(1, x, 0, z, 1, 40);
      for (const x of [-2, -1]) k.beam(2, 0, x, 1, -1, 9, 40);
      for (const x of [3, 4, 5]) k.beam(2, 0, x, 1, -1, 9, x == 4 ? L.box : 40);
    },
    // Steps to sit on under an awning, a rail in front, flags at both ends.
    stand(k, L, r) {
      const W = 16,
        c = [L.door, 2];
      for (let i = 0; i < 4; i++) k.box(0, i, 0, 12 - 2 * i, i + 1, W, i % 2 ? L.stone : 40);
      for (const z of [0, W]) k.rod(1, 1, 4, z, 6, 40), k.rod(1, 5, 4, z, 5, 40);
      k.box(0, 4, 0, 1, 8, W, L.gable);
      for (let i = 0; i < 4; i++) k.slope(0, 4 * i, 4, 4 * i + 4, 10, 0, c[i % 2]), k.slope(4, 4 * i, 8, 4 * i + 4, 8, 0, c[i % 2]);
      for (let z = 0; z <= W; z += 4) k.rod(1, 14, 0, z, 2, 40);
      k.beam(2, 0, 13, 2, 0, W, L.verge);
      for (const z of [-2, W + 1]) flag(k, 13, z, 0, 10, c[0], c[1]);
    },
    // The starter's stand: a platform with a rail and the start flag.
    starter(k, L) {
      k.box(-1, 0, -1, 7, 1, 7, L.stone), k.box(0, 1, 0, 6, 3, 6, L.wall == 40 ? L.box : L.wall), k.box(-1, 3, -1, 7, 4, 7, 40);
      for (const x of [0, 6]) for (const z of [0, 3, 6]) k.rod(1, x, 4, z, 2, 40);
      for (const x of [0, 6]) k.rod(2, x, 6, 0, 6, 40);
      for (const z of [0, 6]) k.rod(0, 0, 6, z, 6, 40);
      flag(k, 3, 2, 4, 8, 32, 2, 1);
      for (let i = 1; i < 4; i++) k.box(1, i - 1, 7 - i, 5, i, 12 - i, L.stone);
    },
  };

  // ==== where it all goes ============================================================================================
  // How the road's own people build: the scene's look with one scheme of colours for all of the road.
  function dressed(c, story, look, r) {
    const at = c.themeName,
      wild = story.kind == 'wild',
      sand = at == 'desert',
      base = { ...look, theme: at, stock: c.stock };
    // Where nobody lives the road's few huts and stands are of bare logs.
    const L = wild && !look.dressed ? F.dress({ ...base, roofs: 'steep' }, [40, 40, sand ? 3 : 1, at == 'winter' ? 2 : sand ? 34 : 36, 3, 40, 40, 3, 3, 38, 3, 40, 33, 36, sand ? 3 : 1], 'cottage') : F.style(base, r, 'house');
    return { ...L, theme: at, rock: c.theme.rock, ground: c.theme.ground, name: story.main?.includes('lighthouse') ? 'harbour' : wild ? 'wild' : F.lookName(look) };
  }

  // The quarter turns that make a build of the kit, which looks along +x, look along (dx, dz).
  const turnTo = (dx, dz) => (abs(dx) > abs(dz) ? (dx > 0 ? 0 : 2) : dz < 0 ? 1 : 3);
  const steps = (from, to) => Array.from({ length: abs(to - from) + 1 }, (_, i) => from + i * sign(to - from));

  // Where a gate can stand over the road, as far as the road itself says: begin and end, the samples to try in turn.
  function straights(c) {
    const { S, T } = c,
      n = S.length;
    // (A tight bend's line may run a tile past the road's own columns.)
    const layerAt = (p) => {
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
        for (let y = floor(p.y + 0.3); y >= floor(p.y) - 2; y--) if (T.road.has(c.K(floor(p.x) + a, y, floor(p.z) + b))) return y;
      return null;
    };
    // Over a straight, level bit of road along one axis: gives what the builder needs, or null.
    const frame = (i, reach, wide = 18) => {
      const p = S[i];
      let y = p && !p.air ? layerAt(p) : null;
      if (y == null || max(abs(p.hx), abs(p.hz)) < 0.95) return null;
      const k = turnTo(p.hx, p.hz),
        // From the gate's own axes to the map's, as turnPart turns.
        to = [(u, v) => [u, v], (u, v) => [v, -u], (u, v) => [-u, -v], (u, v) => [-v, u]][k],
        X = round(p.x),
        Z = round(p.z),
        col = (u, v) => ((q) => [floor(X + q[0]), floor(Z + q[1])])(to(u + 0.5, v + 0.5)),
        // The road's layer there; on a slope the gate goes by its highest under it.
        low = y - 2,
        high = y + 2,
        road = (u, v) => {
          const [x, z] = col(u, v);
          for (let q = high; q >= low; q--) if (T.road.has(c.K(x, q, z))) return (y = max(y, q)), true;
          return false;
        };
      let a = 0,
        b = 0;
      for (let u = -reach; u < reach; u++) {
        // At the ends of the route the gate may stand with one half past the road.
        if (!road(u, 0) && !road(u, -1)) {
          if (i > n - 9 || i < 9) continue;
          return null;
        }
        for (; b <= wide && road(u, b); b++);
        for (; a >= -wide && road(u, a - 1); a--);
      }
      if (b - a < 4 || b - a > wide) return null;
      // Never closer than the space kept round the driving line, which need not be the road's middle.
      (a = min(a, -2)), (b = max(b, 2));
      if ((b - a) % 2) b++;
      return { X, Z, y, k, a, b, col };
    };
    const end = steps(n - 2, n - 34).filter((i) => i > n / 2),
      begin = steps(6, 44).filter((i) => i < n / 2);
    return { layerAt, frame, begin, end };
  }

  // Where the gates over the start and the finish would like to stand: [{x, z, r}]. A scene that keeps its buildings out
  // of these circles leaves room for them.
  function room(c) {
    if (c.S.length < 30) return [];
    const { frame, begin, end } = straights(c),
      list = [];
    for (const at of [begin, end]) {
      const f = at.map((i) => frame(i, 4)).find((q) => q);
      if (f) list.push({ x: f.X, z: f.Z, r: (f.b - f.a) / 2 + 9 });
    }
    return list;
  }

  function plan(c, story, look) {
    const { r, T, S, K, K2, blockedObj, taken, groundTop, slopeTop, roadLayerNear, ISLAND, stock } = c,
      { turns } = c.L,
      E = root.TM.autodeco.engine,
      L = dressed(c, story, look, r),
      own = CUSTOMS[L.name] ?? CUSTOMS.timber,
      winter = L.theme == 'winter',
      groups = [],
      { KeySet, KeyMap } = root.TM.autodecoKeys ?? { KeySet: Set, KeyMap: Map }, // for tiles, see tm_autodeco_builds.js
      mine = new KeySet(); // tiles of what is planned here
    if (S.length < 30) return groups;
    const { layerAt, frame, begin, end } = straights(c);
    const n = S.length,
      tint = winter ? 2 : L.theme == 'desert' ? 3 : 1; // our own parts in the season's colours

    // ---- what is where ----
    // The ground a raised road carries with it (a dam, an island in the air) lies over the valley's, and groundTop only
    // knows one height for a column. So it is followed outwards from the road itself, tile by tile: column -> [layers].
    const shelf = new KeyMap();
    {
      const seen = new KeySet(),
        queue = T.roadTiles.map(([x, y, z]) => [x, y, z, 0]);
      for (const [x, y, z] of queue) seen.add(K(x, y, z));
      for (let i = 0; i < queue.length; i++) {
        const [x, y, z, d] = queue[i];
        if (d >= 14) continue;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const u = x + a,
            w = z + b;
          const here = K(u, y, w); // (a tile higher is one more)
          let t = null;
          for (let e = 0; e < 4 && t == null; e++) {
            const q = y + (e < 2 ? e : 1 - e),
              k = here - y + q;
            if (q > 0 && taken.has(k - 1) && !taken.has(k) && !T.occ.has(k)) t = q;
          }
          // A few tiles may be open between the road's edge and the ground beside it.
          const open = t == null;
          if (open && (d > 4 || shelf.has(K2(x, z)))) continue;
          t ??= y;
          if (seen.has(K(u, t, w))) continue;
          seen.add(K(u, t, w)), queue.push([u, t, w, d + 1]);
          if (!open) shelf.has(K2(u, w)) ? shelf.get(K2(u, w)).push(t) : shelf.set(K2(u, w), [t]);
        }
      }
    }
    // The ground in a column beside a road in layer y: [its height, how high it reaches where it slopes], or null where
    // nothing may stand.
    const ground = (x, z, y) => {
      const q = K2(x, z);
      if (c.lane?.(x, z)) return null;
      const s = slopeTop.get(q),
        h = groundTop.get(q),
        low = T.roadCols.has(q) ? null : s != null ? [s, s + [0, 1, 2].find((d) => d == 2 || !taken.has(K(x, s + d, z)))] : h != null ? [h, h] : roadLayerNear(x, z) > ISLAND || taken.has(K(x, 0, z)) || T.occ.has(K(x, 0, z)) ? null : [0, 0],
        near = (a, b) => (shelf.get(K2(a, b)) ?? []).reduce((m, t) => (t <= y + 3 && t > m ? t : m), -1),
        top = near(x, z);
      if (top < 0 || (low && low[1] >= top)) return low;
      // Where the next cell is a layer or two higher or lower it may be a slope, and at an outer corner the ground is round.
      const by = [[4, 0], [-4, 0], [0, 4], [0, -4]].map(([a, b]) => near(x + a, z + b));
      if ((by[0] < 0 || by[1] < 0) && (by[2] < 0 || by[3] < 0) && !by.some((t, i) => t < 0 && T.roadCols.has(K2(x + [4, -4, 0, 0][i], z + [0, 0, 4, -4][i])))) return null;
      return by.some((t) => t >= 0 && t != top && abs(t - top) < 3) ? [top - 1, top] : [top, top];
    };
    const flat = (x, z, y) => {
      const g = ground(x, z, y);
      return g && g[0] == g[1] ? g[0] : null;
    };
    // Whether parts beside a road in layer y may stand where they are: out of the driving and the driver's sight, in
    // nothing but the ground, and there only where the ground closes round them: a face of ours in one plane with an
    // open face of the ground would flicker.
    const NEXT = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const fits = (parts, y0) => {
      const own = new KeySet(),
        sunk = [];
      for (const p of parts) {
        if (!E.inArea(p, c.area)) return false;
        for (const [x, y, z] of E.worldTiles(p)) {
          const k = K(x, y, z);
          if (y < 0 || blockedObj(k) || mine.has(k)) return false;
          own.add(k);
          if (!taken.has(k)) continue;
          const g = ground(x, z, y0);
          if (!g || y >= g[1]) return false;
          if (p.id < 1000) sunk.push([x, y, z]);
        }
      }
      return sunk.every(([x, y, z]) => NEXT.every(([a, b, d]) => ((k) => y + b < 0 || taken.has(k) || own.has(k))(K(x + a, y + b, z + d))));
    };
    const commit = (kind, why, parts, x, y, z) => {
      if (!parts.length) return false;
      for (const p of parts) for (const t of E.worldTiles(p)) mine.add(K(...t));
      groups.push({ kind, why, parts, x, y, z });
      return true;
    };
    // A build of the kit looking along +x, turned to look along (dx, dz), with its origin at (x, y, z).
    const set = (parts, k, x, y, z) => E.move(parts.map((p) => (p.rot % 1 ? { ...E.turnPart({ ...p, rot: 0 }, k), rot: (p.rot + k) % 4 } : E.turnPart(p, k))), x, y, z);

    // Every sample of the route on the road: its layer, and on both sides how far the road's edge is, how far out the first
    // free column is, and the ground there and past it.
    const side = (p, s) => [-p.hz * s, p.hx * s]; // out to the right (1) or the left (-1)
    const info = S.map((p) => {
      const y = p.air ? null : layerAt(p);
      if (y == null) return null;
      const out = {};
      for (const s of [1, -1]) {
        const [nx, nz] = side(p, s);
        let edge = 0;
        for (let d = 0.5; d < 16; d += 0.5) {
          const x = floor(p.x + nx * d),
            z = floor(p.z + nz * d);
          if ([y, y - 1, y + 1].some((q) => T.road.has(K(x, q, z)))) edge = d + 0.5;
          else if (d > edge + 1) break;
        }
        // A road with a wall of its own on this side needs nothing from us there.
        const wall = [2, 3].some((q) => T.road.has(K(floor(p.x + nx * (edge - 0.5)), y + q, floor(p.z + nz * (edge - 0.5)))) || T.road.has(K(floor(p.x + nx * (edge + 1)), y + q, floor(p.z + nz * (edge + 1)))));
        // Nor does one the scene has given a parapet, a house front or a rock face there.
        const held = [-0.5, 0.5, 1.5, 2.5].some((d) => [1, 2].every((q) => taken.has(K(floor(p.x + nx * (edge + d)), y + q, floor(p.z + nz * (edge + d))))));
        const h = [];
        for (let d = 0; d < 9; d++) h.push(ground(floor(p.x + nx * (edge + 2 + d)), floor(p.z + nz * (edge + 2 + d)), y));
        out[s] = { edge, h, wall, held };
      }
      return { y, ...out };
    });
    const point = (i, s, d) => {
      const [nx, nz] = side(S[i], s);
      return [S[i].x + nx * (info[i][s].edge + d), S[i].z + nz * (info[i][s].edge + d)];
    };
    const level = (i, s) => info[i] && info[i][s].edge < 11 && !info[i][s].wall;
    const open = (i, s) => level(i, s) && !info[i][s].held;

    // ---- the corners ----
    // run: how long the car has been going straight when it gets there; off: where one that brakes too late leaves the
    // road; hard: fast and tight, where that is likely.
    const corners = turns.map((t, q) => {
      let from = q ? S[turns[q - 1].i1].s : 0;
      for (let i = t.i0; i > 0 && S[i].s > from; i--) if (S[i].air) from = S[i].s;
      const run = S[t.i0].s - from,
        s = t.left ? 1 : -1,
        deg = abs(t.angle) * (180 / PI);
      return { ...t, run, s, deg, hard: run >= 18 && t.radius < 15 && deg > 50, risk: (min(run, 70) * min(deg, 120)) / 60 / max(3, t.radius) };
    });
    const need = { 1: new Uint8Array(n), [-1]: new Uint8Array(n) }; // 1 a rail, 2 a barrier for a hard corner
    const falls = (i, s) => {
      if (!open(i, s)) return false;
      const { h } = info[i][s];
      return !!h[0] && h.slice(1, 7).some((g) => g && g[1] <= info[i].y - 3);
    };
    for (const t of corners) {
      let bad = t.hard ? 2 : t.run >= 10 && t.radius < 22 && t.deg > 45 && t.risk > 1.2 ? 1 : 0;
      if (!bad) for (let i = t.i0; i <= t.i1; i++) if (falls(i, t.s)) bad = 1;
      if (!bad) continue;
      // Straight on from where it should have turned: the first place that takes it off the road.
      let first = t.i1;
      for (let j = max(0, t.i0 - 2); j <= t.apex; j++)
        for (let d = 2; d < 40; d++) {
          const x = S[j].x + S[j].hx * d,
            z = S[j].z + S[j].hz * d;
          if (info[j] && [0, 1, -1].some((q) => T.road.has(K(floor(x), info[j].y + q, floor(z))))) continue;
          for (let i = j, b = Infinity; i <= min(n - 1, t.i1 + 4); i++) {
            const e = hypot(S[i].x - x, S[i].z - z);
            if (e < b) (b = e), (t.off = i);
          }
          first = min(first, t.off);
          break;
        }
      t.bad = bad;
      for (let i = max(0, first - 4); i <= min(n - 1, t.i1 + 4); i++) need[t.s][i] = max(need[t.s][i], bad);
    }
    for (const s of [1, -1]) for (let i = 0; i < n; i++) if (!need[s][i] && falls(i, s)) need[s][i] = 1;
    // On one side in one go: small gaps are closed, short bits go.
    const runs = [];
    for (const s of [1, -1]) {
      let a = -1,
        last = -99;
      const end = () => {
        if (a >= 0 && last - a >= 7) runs.push({ s, a, b: last, hard: need[s].subarray(a, last + 1).some((v) => v == 2), drop: need[s].subarray(a, last + 1).every((v, i) => falls(a + i, s) || !v) });
        a = -1;
      };
      for (let i = 0; i < n; i++) {
        if (need[s][i] && open(i, s)) {
          if (a >= 0 && i - last > 6) end();
          if (a < 0) a = i;
          last = i;
        } else if (!info[i]) end();
      }
      end();
    }
    runs.sort((a, b) => b.hard - a.hard);

    // ---- gates ----
    // Builds the gate at the first of these samples where it can stand. It is drawn once on level ground to see where its
    // legs are, and again as deep as the ground is there: a leg may stand in the foot of a hill, not in the hill.
    const gate = (name, list, kind, why, mark = false) => {
      const seed = r.int(1, 1e9);
      if (c.scripted) return list[0] ?? -1; // (what stands over the road is the script's: none of ours is built)
      const draw = (f) => {
        const k = F.kit(L);
        GATES[name](k, L, E.rng(seed), f);
        B.calm(k.parts, k.fixed);
        return k.parts;
      };
      for (const i of list) {
        const f = S[i] && frame(i, 4, name == 'span' ? 30 : 18);
        if (!f) continue;
        const lo = [99, 99],
          hi = [-99, -99],
          legs = [new Map(), new Map()];
        let ok = true;
        for (const p of draw({ ...f, mark, g: [0, 0] }))
          for (const [u, y, v] of E.worldTiles(p)) {
            if (y > 0) continue;
            const [x, z] = f.col(u, v),
              g = ground(x, z, f.y),
              q = v < (f.a + f.b) / 2 ? 0 : 1;
            legs[q].set(K2(x, z), [x, z]);
            if (!g) ok = false;
            else (lo[q] = min(lo[q], g[0] - f.y)), (hi[q] = max(hi[q], g[1] - f.y));
          }
        if (!ok || max(...hi) > 6 || min(...lo) < -14 || lo.includes(99)) continue;
        // Down to the lowest ground under a leg, or on the highest with stone under it. A light gate may have a leg on a bank.
        const most = name == own.gate[1] ? 1 : 3;
        for (const at of [lo, hi]) {
          if (at == hi && (max(hi[0] - lo[0], hi[1] - lo[1]) > 3 || max(...hi) > most)) continue;
          const parts = set(draw({ ...f, mark, g: at.map((g) => min(g, at == hi ? most : 1)) }), f.k, f.X, f.y, f.Z);
          if (at == hi) legs.forEach((l, q) => parts.push(...foot([...l.values()], f.y + hi[q], f.y)));
          if (fits(parts, f.y)) return commit(kind, why, parts, f.X, f.y, f.Z), i;
        }
      }
      return -1;
    };
    let finish = gate(own.gate[1], end, 'finish gate', 'the gate over the finish, the biggest thing on the road', true);
    for (const name of [own.gate[0], 'span']) if (finish < 0) finish = gate(name, end, 'finish gate', 'the gate over the finish, a light one where there is no room for more', true);
    let start = gate(own.gate[0], begin, 'start gate', 'the way out of the start, ahead of the driver');
    if (start < 0) start = gate('span', begin, 'start gate', 'the way out of the start, a light one where there is no room for more');

    // ---- places beside the road ----
    // The best level spot for a build of the kit that looks at the road, between two samples, near + 2 tiles or more from the
    // edge. better(i, s) scores a spot. Where the ground falls a little it gets a stone foot.
    const place = (make, { from = 0, to = n - 1, sides = [1, -1], near = 1, far = 5, better = () => 0, kind, why, sink = 1 }) => {
      const k = F.kit(L);
      make(k, L, r);
      B.calm(k.parts, k.fixed);
      const cells = new Map(), // the columns it stands on
        feet = []; // for each way it is turned, a layer of the stone under it
      let x1 = -99;
      for (const p of k.parts) for (const [x, y, z] of E.worldTiles(p)) if (y == 0) cells.set(K2(x, z), [x, z]), (x1 = max(x1, x + 1));
      const list = [];
      for (let i = max(0, from); i <= min(n - 1, to); i++) for (const s of sides) if (level(i, s)) list.push([better(i, s) + r() * 0.5, i, s]);
      list.sort((a, b) => b[0] - a[0]);
      for (const [v, i, s] of list) {
        if (v < -50) break;
        for (let d = near; d <= far; d += 2) {
          const [px, pz] = point(i, s, 2 + d),
            [nx, nz] = side(S[i], s),
            q = turnTo(-nx, -nz),
            [ox, oz] = [[1, 0], [0, -1], [-1, 0], [0, 1]][q],
            x = round(px - ox * x1),
            z = round(pz - oz * x1),
            turn = [(u, w) => [u, w], (u, w) => [w, -u - 1], (u, w) => [-u - 1, -w - 1], (u, w) => [-w - 1, u]][q];
          // It stands as high as the ground at its front; a slope behind may reach into it by `sink`, and where the ground is
          // lower it gets a foot of stone.
          const floor = [...cells.values()].map(([u, w]) => (([a, b]) => [u, ground(x + a, z + b, info[i].y)])(turn(u, w)));
          if (floor.some(([, g]) => !g)) continue;
          const hi = max(...floor.filter(([u]) => u >= x1 - 3).map(([, g]) => g[1])),
            lo = min(...floor.map(([, g]) => g[0]));
          if (hi - lo > 2 || floor.some(([, g]) => g[1] > hi + sink) || abs(hi - info[i].y) > 3) continue;
          const parts = set(k.parts, q, x, hi, z);
          if (lo < hi) {
            const under = [];
            feet[q] ??= cover([...cells.values()].map(([u, w]) => turn(u, w)), 0, L.stone);
            for (let h = lo; h < hi; h++) for (const p of feet[q]) under.push({ ...p, x: p.x + x, y: p.y + h, z: p.z + z });
            const stone = new Set(under.flatMap((p) => E.worldTiles(p)).map((t) => K(...t)));
            // Some of its feet are too small for a block of stone: it would stand in the air there.
            if ([...cells.values()].some(([u, w], n) => floor[n][1][0] < hi && !stone.has(((a) => K(x + a[0], hi - 1, z + a[1]))(turn(u, w))))) continue;
            parts.push(...under);
          }
          if (!fits(parts, info[i].y)) continue;
          return commit(kind, why, parts, x, hi, z), { i, s, x, z };
        }
      }
      return null;
    };
    // Stone from the ground up to layer hi under these columns, for what stands on uneven ground.
    function foot(cols, hi, y) {
      const parts = [],
        low = cols.map(([x, z]) => [x, z, ground(x, z, y)?.[0] ?? hi]);
      for (let h = min(...low.map((q) => q[2])); h < hi; h++) parts.push(...cover(cols, h, L.stone));
      return parts;
    }
    // Flat blocks over a set of columns at layer y, never past its edge.
    function cover(cols, y, colour) {
      const all = new Set(cols.map(([x, z]) => K2(x, z))),
        left = new Set(all),
        out = [];
      for (let least = 16; least > 0; least = least > 12 ? 12 : least > 8 ? 8 : least > 4 ? 4 : least - 1)
        for (const [x, z] of cols) {
          if (!left.has(K2(x, z))) continue;
          let best = null,
            most = least - 1;
          for (let a = 0; a < 4; a++)
            for (let b = 0; b < 4; b++) {
              let m = 0;
              for (let u = 0; u < 4 && m >= 0; u++) for (let w = 0; w < 4; w++) {
                const q = K2(x - a + u, z - b + w);
                if (!all.has(q)) {
                  m = -1;
                  break;
                }
                if (left.has(q)) m++;
              }
              if (m > most) (most = m), (best = [x - a, z - b]);
            }
          if (!best) continue;
          for (let u = 0; u < 4; u++) for (let w = 0; w < 4; w++) left.delete(K2(best[0] + u, best[1] + w));
          const p = solid('Block', [4, 1, 4]);
          out.push({ id: p.id, x: best[0] - p.lo[0], y: y - p.lo[1], z: best[1] - p.lo[2], rot: p.rot, axis: p.axis, color: colour });
        }
      return out;
    }

    // ---- barriers ----
    // Along the outside of the road from sample a to b, a little more than a tile off its edge, smoothed.
    const line = ({ s, a, b }, gap) => {
      const off = [];
      for (let i = a; i <= b; i++) {
        let v = 0,
          m = 0;
        for (let j = max(a, i - 3); j <= min(b, i + 3); j++) (v += max(info[j]?.[s].edge ?? 0, info[i]?.[s].edge ?? 0)), m++;
        off.push(max(v / m, info[i]?.[s].edge ?? 0));
      }
      return off.map((v, j) => {
        const [nx, nz] = side(S[a + j], s);
        return [S[a + j].x + nx * (v + gap), S[a + j].z + nz * (v + gap), a + j];
      });
    };
    const half = (v) => round(v * 2) / 2;
    // With our own parts: pieces 4 long, each turned by 45 degrees or not at all against the one before, as near to the
    // line as that goes.
    const thin = (run, name, gap) => {
      const B2 = BARRIERS[name],
        way = line(run, gap),
        step = B2.step ?? 4,
        light = name == 'fence',
        parts = Object.assign([], { count: 0 }),
        colour = (id) => (id == OWN.fence ? (L.name == 'east' ? 33 : winter ? 40 : tint) : id == OWN.wall ? (L.stone == 2 && !winter ? 2 : tint) : id == OWN.stone || id == OWN.row || id == OWN.rock ? tint : 1);
      const put = (id, x, z, a, y) => ({ id, x: half(x), y, z: half(z), rot: ((a / 2) % 4) + 0, axis: 0, color: colour(id) });
      // How high the ground reaches under these parts, which go from a to b. A rail only needs it under the posts at its ends,
      // and gets posts down to it where it is lower.
      const under = (ps, y, a, b) => {
        let lo = 99,
          hi = -99;
        for (const cols of light ? [[a, b].map((q) => [floor(half(q[0])), 0, floor(half(q[1]))])] : ps.map((p) => E.worldTiles({ ...p, y: 0 })))
          for (const [x, , z] of cols) {
            const g = ground(x, z, y);
            if (!g) return null;
            (lo = min(lo, g[0])), (hi = max(hi, g[1]));
          }
        // Between its posts a rail hangs over lower ground, but never runs into higher.
        if (light && ps.some((p) => E.worldTiles({ ...p, y: 0 }).some(([x, , z]) => (ground(x, z, y)?.[1] ?? 0) > hi))) return null;
        return hi - lo > (light ? 5 : 0) ? null : hi;
      };
      let at = null,
        dir = null,
        j = 0,
        base = 0;
      // Posts from the ground up to the rail, the long ones first.
      const legs = (lo, hi) => {
        const out = [];
        for (let y = hi; y > lo; ) {
          const long = y - lo > 3;
          out.push([(y -= long ? 4 : 1), long ? OWN.tall : OWN.post]);
        }
        return out;
      };
      let piece = []; // what stands in one go
      // A length of less than three pieces guards nothing, and one that hangs in the air has no business there.
      const close = () => {
        if (piece.count >= 3 && piece.hung <= piece.count / 2) parts.push(...piece), (parts.count += piece.count);
        (piece = []), (piece.count = piece.hung = 0);
      };
      close();
      const joint = (id) => {
        const p = put(id, at[0], at[1], dir ?? 0, 0),
          g = ground(floor(p.x), floor(p.z), base);
        if (!g) return void piece.hung++;
        const down = legs(g[0], base).map(([y, id]) => ({ ...p, id, y }));
        if (down.every((q) => fits([q], base))) piece.push(...down);
        else piece.hung++;
        if (fits([{ ...p, y: base }], base)) piece.push({ ...p, y: base });
      };
      const ways = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [Math.cos((q * PI) / 4), -Math.sin((q * PI) / 4)]);
      while (j < way.length - 2) {
        if (!at) at = way[j].slice(0, 2);
        let best = null,
          cost = Infinity;
        for (let q = 0; q < 8; q++) {
          if (dir != null && min((q - dir + 8) % 8, (dir - q + 8) % 8) > 1) continue;
          const e = [at[0] + ways[q][0] * step, at[1] + ways[q][1] * step];
          let near = Infinity,
            m = j;
          for (let i = j; i < min(way.length, j + 12); i++) {
            const g = hypot(way[i][0] - e[0], way[i][1] - e[1]);
            if (g < near) (near = g), (m = i);
          }
          if (m <= j) continue;
          const v = near + (q == dir ? 0 : 0.3);
          if (v < cost && near < 2.2) {
            const out = side(S[way[m][2]], run.s),
              back = [ways[q][1], -ways[q][0]],
              o = back[0] * out[0] + back[1] * out[1] > 0 ? 1 : -1,
              ps = B2.along.map(([id, u, w, y]) => put(id, at[0] + ways[q][0] * (step / 2 + u) + back[0] * o * w, at[1] + ways[q][1] * (step / 2 + u) + back[1] * o * w, q, y)),
              y = info[way[m][2]]?.y,
              g = y == null ? null : under(ps, y, at, e),
              // Along a drop the rail stands on posts, as high as the road.
              h = light && g != null && g < y ? y : g;
            if (h == null || g < y - 4 || abs(h - y) > 1) continue;
            const up = E.move(ps, 0, h, 0);
            if (!fits(up, y) || fenced.some(([x, z]) => hypot(x - e[0], z - e[1]) < 6)) continue;
            (cost = v), (best = { e, m, q, up, h });
          }
        }
        if (!best) {
          if (dir != null && B2.end) joint(B2.end);
          close(), (at = null), (dir = null), (j += 2);
          continue;
        }
        const fresh = dir == null;
        (dir = best.q), (base = best.h);
        const knot = fresh ? B2.end : B2.joint ?? (light && B2.end);
        if (knot) joint(knot);
        piece.push(...best.up), piece.count++;
        (at = best.e), (j = best.m);
      }
      if (dir != null && B2.end) joint(B2.end);
      close();
      return parts;
    };
    // With the game's blocks: a bank a tile high and four or more wide of the place's stone, its edge as round as tiles go,
    // with posts on it and rails between those that stand in one line.
    const bank = (run) => {
      const cols = new Map(),
        way = line(run, 2),
        tops = new Map(),
        none = Object.assign([], { count: 0 });
      for (const [x, z, i] of way) {
        const [nx, nz] = side(S[i], run.s);
        for (let d = 0; d < 5.5; d += 0.5) for (const e of [-0.5, 0, 0.5]) {
          const a = floor(x + nx * d - nz * e),
            b = floor(z + nz * d + nx * e),
            h = info[i] && flat(a, b, info[i].y);
          if (h == null || abs(h - info[i].y) > 1 || blockedObj(K(a, h, b)) || taken.has(K(a, h, b)) || mine.has(K(a, h, b)) || !E.inArea({ id: 20, x: a, y: h, z: b }, c.area)) continue;
          cols.set(K2(a, b), [a, b, h]), tops.set(h, (tops.get(h) ?? 0) + 1);
        }
      }
      const h = [...tops.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (h == null) return none;
      const parts = cover([...cols.values()].filter((q) => q[2] == h), h, winter ? 2 : L.name == 'wild' ? L.rock : L.stone);
      const on = new Set(parts.flatMap((p) => E.worldTiles(p)).map(([x, , z]) => K2(x, z))),
        rod = { id: 20, rot: 0, axis: 0, color: L.stone == 3 || L.name != 'castle' ? 3 : 1 };
      // The posts: a new one where the line has gone 4 tiles along or across from the last.
      let last = null,
        rails = 0;
      const crest = line(run, 4.2);
      for (const [x, z] of crest) {
        const q = [round(x), round(z)];
        if (![[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([a, b]) => on.has(K2(q[0] + a, q[1] + b)))) {
          last = null;
          continue;
        }
        if (last) {
          const dx = q[0] - last[0],
            dz = q[1] - last[1];
          if (max(abs(dx), abs(dz)) < 4) continue;
          // Keep to the last one's row where that is still on the bank, so that a rail fits between them.
          if (abs(dx) == 4 && abs(dz) == 1) q[1] = last[1];
          else if (abs(dz) == 4 && abs(dx) == 1) q[0] = last[0];
        }
        const post = [1, 2].map((y) => ({ ...rod, x: q[0], y: h + y, z: q[1] }));
        if (!fits(post, h)) {
          last = null;
          continue;
        }
        parts.push(...post);
        if (last && (q[0] == last[0] || q[1] == last[1]) && hypot(q[0] - last[0], q[1] - last[1]) == 4) {
          const k = F.kit(L),
            l = q[1] == last[1] ? 0 : 2;
          for (const y of [h + 2, h + 3]) k.rod(l, min(q[0], last[0]), y, min(q[1], last[1]), 4, rod.color);
          if (fits(k.parts, h)) parts.push(...k.parts), rails++;
        }
        last = q;
      }
      return rails < 2 ? none : Object.assign(parts, { count: rails }); // a slab with a post or two guards nothing
    };
    // Where such a bank finds no level ground: posts and two rails, in straight lengths of 4 that turn by quarters, the way
    // a split-rail fence is laid out in a zigzag round a bend.
    const rails = (run, gap) => {
      const way = line(run, gap),
        parts = Object.assign([], { count: 0 }),
        colour = /castle|marble/.test(L.name) ? 1 : 40;
      let at = null,
        dir = null,
        old = null, // the way it went before its last turn
        j = 0,
        length = [];
      const close = () => {
        if (length.length > 3) parts.push(...length.flat()), (parts.count += length.length - 1);
        (length = []), (at = null), (dir = null), (old = null);
      };
      // A post at the corner (x, z) of four columns beside the road's layer y, or null: from the ground to two layers over
      // the higher of the two.
      const post = (x, z, y) => {
        const g = [[0, 0], [-1, 0], [0, -1], [-1, -1]].map(([a, b]) => ground(x + a, z + b, y));
        if (g.some((q) => !q)) return null;
        const lo = min(...g.map((q) => q[0])),
          h = max(y, ...g.map((q) => q[1]));
        if (lo < y - 4 || h > y + 1) return null;
        const k = F.kit(L);
        k.rod(1, x, lo, z, h + 2 - lo, colour);
        return fits(k.parts, y) ? { h, parts: k.parts } : null;
      };
      let from = null;
      while (j < way.length - 2) {
        if (!at) {
          at = [round(way[j][0]), round(way[j][1])];
          from = info[way[j][2]] && post(...at, info[way[j][2]].y);
          if (!from) {
            (at = null), j++;
            continue;
          }
          length.push(from.parts);
        }
        let best = null;
        for (let q = 0; q < 4; q++) {
          if (dir != null && (q + 2) % 4 == dir) continue;
          const e = [at[0] + [4, 0, -4, 0][q], at[1] + [0, 4, 0, -4][q]];
          let near = 2.6,
            m = j;
          for (let i = j + 1; i < min(way.length, j + 12); i++) {
            const d = hypot(way[i][0] - e[0], way[i][1] - e[1]);
            if (d < near) (near = d), (m = i);
          }
          // It turns only where it has to, and does not go back and forth.
          const y = info[way[m][2]]?.y,
            cost = near + (q == dir ? 0 : (q + 2) % 4 == old ? 2 : 0.3);
          if (m == j || y == null || (best && cost >= best.cost) || fenced.some(([x, z]) => hypot(x - e[0], z - e[1]) < 6)) continue;
          const to = post(...e, y);
          if (!to || abs(to.h - from.h) > 1) continue;
          const k = F.kit(L),
            h = max(from.h, to.h);
          for (const v of [1, 2]) k.rod(q % 2 ? 2 : 0, min(at[0], e[0]), h + v, min(at[1], e[1]), 4, colour);
          if (fits(k.parts, y)) best = { cost, e, m, q, to, parts: [...to.parts, ...k.parts] };
        }
        if (!best) {
          close(), (j += 2);
          continue;
        }
        length.push(best.parts);
        if (dir != null && best.q != dir) old = dir;
        (at = best.e), (j = best.m), (dir = best.q), (from = best.to);
      }
      close();
      return parts;
    };
    const styles = { hard: r.pick(own.hard), rail: r.pick(own.rail.filter((q) => q != 'hedge' || L.ground == 36)) },
      fenced = []; // where barriers stand already
    for (const run of runs) {
      const m = (run.a + run.b) >> 1,
        style = run.hard ? styles.hard : styles.rail;
      let parts = [];
      if (stock) {
        parts = bank(run);
        for (const gap of [2.6, 3.4, 4.2, 5.2, 6.4, 7.8]) {
          const ps = rails(run, gap);
          if (ps.count > parts.count * 1.3) parts = ps;
        }
      }
      // As near to the road as most of it can stand. Where the ground is too uneven for a wall, a fence on posts does it.
      else {
        let most = 0;
        for (const name of new Set([run.drop ? 'fence' : style, 'fence']))
          for (const gap of [2.6, 3.4, 4.2, 5.2, 6.4, 7.8]) {
            const ps = thin(run, name, gap);
            // Farther out, or the plain fence instead of the place's own barrier, only for clearly more of it.
            if (ps.count > most * (name == style ? 1.3 : 1.8)) (parts = ps), (most = ps.count);
          }
      }
      if (!parts.length) continue;
      for (const p of parts) fenced.push([p.x, p.z]);
      const [x, z] = info[m] ? point(m, run.s, 2) : [S[m].x, S[m].z];
      commit(run.hard ? 'corner barrier' : 'rail', run.hard ? 'where a car that brakes too late slides off the corner' : 'where the bend or the drop beside the road could take a car', parts, x, S[m].y, z);
    }

    // ---- signs ----
    // A build of the kit at a point, looking along (dx, dz), on the highest ground under it with stone where it is lower.
    const stand = (draw, x, z, dx, dz, y, deep = 3, rise = 2) => {
      const q = turnTo(dx, dz),
        at = (g) => {
          const k = F.kit(L);
          draw(k, max(0, y - g));
          return set(k.parts, q, round(x), g, round(z));
        };
      let g = ground(floor(x), floor(z), y)?.[0];
      if (g == null || g > y + rise || g < y - deep) return null;
      const feet = new Map(at(g).flatMap((p) => E.worldTiles(p)).filter((t) => t[1] == g).map((t) => [K2(t[0], t[2]), [t[0], t[2], ground(t[0], t[2], y)]]));
      if ([...feet.values()].some((q) => !q[2])) return null;
      const top = max(...[...feet.values()].map((q) => q[2][1]));
      g = min(...[...feet.values()].map((q) => q[2][0]));
      if (top - g > 2) return null;
      const parts = at(top);
      if (g < top) parts.push(...foot([...feet.values()], top, y));
      return fits(parts, y) ? { parts, x, z, y: top } : null;
    };
    // How well a board is seen by who comes to corner t: from 5 to 28 before it, as far as the way there is straight. score: 0
    // where it is hidden, less where a building stands right behind it. rays: the tiles looked through.
    const seen = (parts, t) => {
      const own = new KeyMap();
      for (const p of parts) for (const q of E.worldTiles(p)) own.set(K(...q), q);
      const top = max(...[...own.values()].map((q) => q[1])),
        face = [...own.values()].filter((q) => q[1] > top - 5),
        rays = new KeySet(),
        shares = [];
      for (const back of [5, 12, 20, 28]) {
        if (back > 12 && back > t.run + 6) break;
        let i = t.i0;
        while (i > 0 && S[t.i0].s - S[i].s < back && !S[i - 1].air) i--;
        const p = S[i],
          eye = [p.x - p.hx * 1.2, p.y + 1.1, p.z - p.hz * 1.2];
        let clear = 0;
        for (const q of face) {
          const to = [0, 1, 2].map((a) => q[a] + 0.5 - eye[a]),
            len = hypot(...to),
            way = [];
          let ok = true,
            last = -1;
          for (let d = 1; d < len && ok; d += 0.3) {
            const k = K(floor(eye[0] + (to[0] * d) / len), floor(eye[1] + (to[1] * d) / len), floor(eye[2] + (to[2] * d) / len));
            if (k == last) continue; // still in the same tile
            last = k;
            if (own.has(k)) break;
            if (taken.has(k) || T.occ.has(k) || mine.has(k)) ok = false;
            else way.push(k);
          }
          if (ok) clear++, way.forEach((k) => rays.add(k));
        }
        shares.push(clear / face.length);
      }
      const p = S[t.i0];
      let behind = 0;
      for (const [x, y, z] of face)
        for (let d = 2; d < 9; d++) {
          const u = floor(x + p.hx * d),
            w = floor(z + p.hz * d);
          if (taken.has(K(u, y, w)) && !((groundTop.get(K2(u, w)) ?? 0) > y)) {
            behind++;
            break;
          }
        }
      const far = shares.slice(2);
      return { rays, score: min(...shares.slice(0, 2)) < 0.6 || (far.length && max(...far) < 0.5) ? 0 : shares.reduce((a, v) => a + v, 0) / shares.length - (behind / face.length) * 0.6 };
    };
    // A board is the last word, not the rule: one for the worst corner of the map, or it looks like a race track.
    const few = 1;
    let boards = 0;
    for (const t of [...corners].sort((a, b) => b.risk - a.risk)) {
      const p = S[t.i0];
      // Where corners follow close on each other the first board does for all.
      if (!t.bad || !t.hard || t.risk < 2.5 || boards >= few || groups.some((g) => g.kind == 'corner board' && hypot(g.x - p.x, g.z - p.z) < 26)) continue;
      const heads = t.deg > 130 || t.radius < 7 ? 2 : 1;
      // Straight ahead of whoever comes, past the outer edge and the barrier there, where it is seen best on the way and
      // nothing built stands right behind it.
      let best = null;
      for (let d = 3; d < 46; d++) {
        const x = p.x + p.hx * d,
          z = p.z + p.hz * d;
        if (c.roadDist(x, z) < 5) continue;
        for (const o of [0, 2, -2, 4]) {
          const board = stand((k, up) => SIGNS.arrows(k, L, r, heads, t.left ? 1 : -1, up), x - p.hz * o, z + p.hx * o, -p.hx, -p.hz, info[t.i0]?.y ?? floor(p.y));
          if (!board || groups.some((g) => g.kind == 'corner board' && hypot(g.x - x, g.z - z) < 20)) continue;
          const v = seen(board.parts, t);
          if (v.score > (best?.score ?? 0)) best = { ...board, ...v };
        }
        if (c.roadDist(x, z) > 11) break;
      }
      if (best && commit('corner board', `${heads} arrow${heads > 1 ? 's' : ''}: the bend goes ${t.left ? 'left' : 'right'}, ${['hard', 'very hard'][heads - 1]}`, best.parts, best.x, best.y, best.z)) boards++, best.rays.forEach((k) => c.sight.add(k));
    }

    // ---- jumps ----
    // The same on both sides of the road, or nothing.
    const pair = (at, make) => {
      const ps = [];
      for (const s of [1, -1]) {
        if (!level(at, s)) return null;
        let got = null;
        for (const d of [2.5, 3.5, 4.5, 5.5, 6.5]) {
          const [x, z] = point(at, s, d);
          got ??= stand((k, up) => make(k, up, -s), x, z, -S[at].hx, -S[at].hz, info[at].y, 6, 3);
        }
        if (!got) return null;
        ps.push(...got.parts);
      }
      return ps;
    };
    const mark = (k, up, to) => (k.box(-2, 0, -2, 2, 1, 2, L.stone), flag(k, 0, 0, 1, 8 + up, L.name == 'castle' ? L.door : 33, 2, to, true));
    // One pair of flags or a gate at a place is enough.
    const flagged = (p) => groups.some((g) => /gate|flags|take-off|landing/.test(g.kind) && hypot(g.x - p.x, g.z - p.z) < 14);
    let jumps = 0; // the first long one on the map gets flags: at every jump they would be bunting
    for (let i = 1; i < n && !jumps; i++) {
      if (!S[i].air || S[i - 1].air) continue;
      let j = i;
      while (j < n && S[j].air) j++;
      const a = i - 1,
        b = j;
      i = j;
      if (b >= n || S[b].s - S[a].s < 10 || !info[a] || !info[b]) continue;
      for (const [list, kind, why] of [[[a - 1, a, a - 2, a - 3, a - 4], 'take-off', 'two flags where the road ends and the car flies']])
        for (const at of list) {
          const ps = S[at] && !flagged(S[at]) && pair(at, mark);
          if (ps && commit(kind, why, ps, S[at].x, S[at].y, S[at].z)) {
            jumps++;
            break;
          }
        }
    }

    // A finish with no room for a gate has two flags.
    for (const [has, list, kind, c1] of [[finish, end, 'finish flags', 32]])
      if (has < 0)
        for (const i of list) {
          const ps = pair(i, (k, up, to) => (k.box(-2, 0, -2, 2, 1, 2, L.stone), flag(k, 0, 0, 1, 11 + up, c1, 2, to, true)));
          if (ps && commit(kind, 'two flags, where there is no room for a gate', ps, S[i].x, S[i].y, S[i].z)) break;
        }

    // A finish on a wide place, where nothing reaches over the road, has a board beside or behind it.
    if (finish < 0 && !groups.some((g) => g.kind == 'finish flags')) {
      const p = S[n - 2],
        y = info[n - 2]?.y ?? floor(p.y);
      let best = null;
      for (let d = -4; d < 30; d += 2)
        for (let o = -26; o <= 26; o += 2) {
          const board = stand((k, up) => SIGNS.goal(k, L, r, up), p.x + p.hx * d - p.hz * o, p.z + p.hz * d + p.hx * o, -p.hx, -p.hz, y, 9, 5);
          if (!board) continue;
          const v = seen(board.parts, { i0: n - 2, run: 30 });
          if (!v.score) continue;
          // Best in front of whoever comes, not off to one side, and with air between it and the houses.
          const tight = [-11, -9, 0, 9, 11].some((q) => [-5, -3, 0].some((e) => {
            const u = floor(board.x - p.hz * q - p.hx * e),
              w = floor(board.z + p.hx * q - p.hz * e);
            return taken.has(K(u, board.y + 5, w)) && !((groundTop.get(K2(u, w)) ?? 0) > board.y + 5);
          }));
          v.score -= (abs(o) + abs(d)) * 0.015 + (tight ? 0.4 : 0) + (abs(o) > 7 + (d + 4) / 2 ? 0.4 : 0);
          if (v.score > (best?.score ?? -9)) best = { ...board, ...v };
        }
      if (best && commit('finish board', 'black and white: this is the finish, and nothing reaches over a road as wide as this', best.parts, best.x, best.y, best.z)) for (const k of best.rays) c.sight.add(k);
    }

    // ---- where the road is cut into a slope ----
    for (const s of [1, -1])
      for (let i = 0; i < n; i++) {
        // The land's edge about as far from the road all along, three layers or more over it.
        const cut = (q) => {
          if (!level(q, s) || max(abs(S[q].hx), abs(S[q].hz)) < 0.99) return null;
          const { h } = info[q][s];
          for (let d = 0; d < 7; d++) {
            if (!h[d]) return null;
            if (h[d][0] >= info[q].y + 3) return d && h[d - 1][1] <= info[q].y + 1 ? d : null;
          }
          return null;
        };
        let d = cut(i);
        if (d == null) continue;
        let j = i;
        for (let far = d; j + 1 < n && abs(S[j + 1].hx - S[i].hx) < 0.05; j++) {
          const e = cut(j + 1);
          if (e == null || max(far, e) - min(d, e) > 1) break;
          (d = min(d, e)), (far = max(far, e));
        }
        const len = j - i + 1,
          y = min(...steps(i, j).map((q) => info[q][s].h[d - 1][0])),
          tall = min(y + 8, ...steps(i, j).map((q) => info[q][s].h[cut(q)][0]));
        if (len >= 10 && tall - y >= 3) {
          const k = F.kit(L),
            q = turnTo(...side(S[i], -s)),
            w = len - 1,
            m = (i + j) >> 1,
            [x, z] = point(m, s, 1 + d), // in front of the rock, whose own face would flicker with it
            f = k.side(2, 1, 0, -(w >> 1), 0),
            H = max(4, tall - y),
            wood = /timber|alpine|east|harbour|wild/.test(L.name),
            // Never grey: before grey rock that is no wall to see.
            [face, rib] = wood ? [40, 40] : [L.theme == 'desert' ? 3 : 2, 1];
          for (const u of F.run(0, w)) for (const v of F.run(0, H)) f.plate(u, v, face);
          for (const a of [-1, 0]) k.beam(2, 0, a, H, -(w >> 1), w, rib); // the coping, a tile out over the wall
          // Planks between posts, or a course of stone at the foot and piers.
          if (wood) for (let v = 1; v < H; v += 2) f.rodH(0, v, w, 40);
          else f.boardH(0, 0, w, rib);
          for (let u = 0, n = max(1, round((w - 1) / 5)); u <= n; u++) f.fin(round((u * (w - 1)) / n), 0, H, rib);
          const parts = set(k.parts, q, round(x), y, round(z));
          if (fits(parts, info[m].y)) commit('retaining wall', 'holds the slope back where the road is cut into it', parts, x, y, z);
        }
        i = j;
      }

    // ---- places ----
    const straight = (i, m) => {
      for (let q = i - m; q <= i + m; q++) if (!S[q] || !info[q] || abs(S[q].k) > 0.02) return false;
      return true;
    };
    const quiet = (i) => min(...groups.map((g) => hypot(g.x - S[i].x, g.z - S[i].z)), 60);
    const folk = L.name != 'wild';
    place(PLACES.stand, { from: n - 34, to: n - 2, near: 1, far: 9, better: (i) => -abs(i - (finish < 0 ? n - 8 : finish - 12)) * 0.3, sink: 4, kind: 'stand', why: 'steps where people wait for the cars at the finish' });
    if (n > 90) place(PLACES.starter, { from: 2, to: 22, near: 1, far: 5, better: (i) => -abs(i - 6) * 0.3, kind: 'starter', why: 'where the starter stands with the flag' });
    // The worst corner has a shrine: on the outside, past where the danger is.
    const worst = corners.filter((t) => t.bad && t.i1 < n - 25).sort((a, b) => b.risk - a.risk)[0];
    if (worst) place(SHRINES[own.shrine], { from: worst.apex, to: worst.i1 + 14, sides: [worst.s], near: 3, far: 9, better: (i) => -abs(i - worst.i1 - 3) * 0.3, kind: 'shrine', why: own.shrine == 'cairn' ? 'a cairn at the worst corner, so that nobody misses it in the mist' : 'a shrine at the worst corner of the road' });
    if (n > 160) place(PLACES.hut, { from: floor(n * 0.22), to: floor(n * 0.8), near: 3, far: 9, better: (i) => (straight(i, 7) ? 4 : -99) + min(30, quiet(i)) * 0.12 + (worst ? -min(80, abs(i - worst.i0)) * 0.03 : 0), kind: 'road hut', why: 'the hut of those who look after the road, near the corner that needs them most' });
    if (folk && n > 120) place(PLACES.stall, { from: n - 70, to: n - 26, near: 2, far: 6, better: (i) => (straight(i, 5) ? 3 : -99) + min(20, quiet(i)) * 0.1, kind: 'stall', why: 'a stall on the way in, where people pass to the finish' });
    if (n > 200) {
      const mid = floor(n / 2);
      place((k, l, q) => SIGNS.milestone(k, l, q, 2), { from: mid - 14, to: mid + 14, near: 1, far: 3, better: (i) => (quiet(i) < 14 ? -99 : straight(i, 3) ? 2 : 0) - abs(i - mid) * 0.15, kind: 'milestone', why: 'half way' });
    }
    // A bench where there is something to look at: water, or what the map is about, not too far and in the open.
    const sights = (c.placed ?? []).filter((q) => /castle|church|lighthouse|pagoda|pyramid|temple|windmill|longneck|elephant|mammoth|horned/i.test(q.name));
    if (sights.length && n > 120)
      place(PLACES.bench, {
        from: 30, to: n - 40, near: 3, far: 7, sink: 0, kind: 'bench', why: 'a bench and a table where there is a view',
        better: (i, s) => max(...sights.map((q) => {
          const [nx, nz] = side(S[i], s),
            dx = q.x - S[i].x,
            dz = q.z - S[i].z,
            d = hypot(dx, dz);
          return d > 18 && d < 60 && (dx * nx + dz * nz) / d > 0.6 ? 6 - d / 15 : -99;
        })) + min(20, quiet(i)) * 0.1,
      });
    // Lamps where the road passes houses, one for each that is near enough, and arms that name the ways at the first.
    const homes = (c.placed ?? []).filter((q) => /^(house|inn|manor|church|market|row|townhouse)/i.test(q.name)),
      lit = [];
    for (const q of homes) {
      let i = 0,
        d = Infinity;
      for (let j = 0; j < n; j++) if (info[j] && hypot(S[j].x - q.x, S[j].z - q.z) < d) (d = hypot(S[j].x - q.x, S[j].z - q.z)), (i = j);
      if (d > 30 || lit.some(([x, z]) => hypot(S[i].x - x, S[i].z - z) < 14)) continue;
      const s = (q.x - S[i].x) * -S[i].hz + (q.z - S[i].z) * S[i].hx > 0 ? 1 : -1;
      if (!lit.length && place(SIGNS.finger, { from: i - 12, to: i + 12, sides: [s], near: 1, far: 5, better: (j) => -abs(j - i + 6) * 0.3, kind: 'signpost', why: 'names the ways where the road comes to the houses' })) lit.push([S[i].x, S[i].z]);
      const got = place(stock ? SIGNS.lamp : (k) => k.prop(OWN.lamp, 0, 0, 0, 1), { from: i - 8, to: i + 8, sides: [s], near: 0, far: 4, better: (j) => -abs(j - i) * 0.3, kind: 'lamp', why: 'light where the road passes a house' });
      if (got) lit.push([S[got.i].x, S[got.i].z]);
    }
    return groups;
  }

  root.TM.autodecoRoad = { plan, room, GATES, SIGNS, SHRINES, PLACES };
})();
