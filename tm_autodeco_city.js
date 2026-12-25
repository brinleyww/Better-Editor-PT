// Auto deco's modern city: streets with a wall of buildings on both sides, a landmark ahead, a skyline behind. Loaded
// after tm_autodeco_nature.js and before tm_autodeco_land.js. tm_autodeco.js calls plan() in place of the land's plan
// when the player's words ask for a city; everything on the map is then made here, the ground too.
//
// How it goes:
// 1. The ground is a grid of cells 4 x 4, level with the road beside it: streets, pavements, terraces with walls. Road
//    that runs far over the ground is carried by piers.
// 2. The landmark takes the place that the driver looks at longest. What stands in front of it stays low.
// 3. The first row: lots wall to wall along both sides of the road, a side street left open now and then, a park where
//    there is room. The driver sees its lowest storeys, so that is where the shops, signs and awnings are.
// 4. The skyline: from many points of the drive the horizon is looked at, and where it is open a tower goes up behind.
// 5. The street: lamps, trees, crossings, cars at the kerb, bridges over the road.
// A city is data (STYLES), never code of its own: which lots, walls, windows, roofs, signs, things and which landmark.
//
// Built from stock blocks alone, but for trees, which are our own scenery unless c.stock is set. Never from planes or
// wall tracks: the engine takes those for road. Colours: a wall is one colour all round; what has another colour stands
// at least 0.2 out of it, and two colours never share a plane.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const { floor, ceil, abs, min, max, hypot, round, sqrt, atan2, PI } = Math;
  const GREY = 1, WHITE = 2, SAND = 3, BLACK = 32, RED = 33, ORANGE = 34, YELLOW = 35, GREEN = 36, TEAL = 37, NAVY = 38, PURPLE = 39, BROWN = 40;

  // ==== the cities ===================================================================================================
  // A city holds to few colours. pal: its palettes, the seed takes one. A, B: the two walls. G: glass. T: trim. X: the
  // accent of signs and awnings, Y: a second one, seldom. Letters stand for them everywhere below.
  // types: the houses of the first row, [skin, wall, glass, trim, roof, form]; three to five neighbours share one.
  // mid: the towers behind, the same. lots: widths in cells of 4, one after the other. rise: heights in storeys of 4
  // layers. midRise: from, to. fronts: what the street floor is (FRONTS). bay: fronts step out over the pavement.
  // signs, blades: how many houses carry one standing out, stack: signs above each other, reach: how far.
  // walk: the pavement. trees: which and how far apart, 0 none. over: what crosses the road, span: the look of its
  // footbridge. kerb: what stands at the kerb. landmark: the one thing seen from everywhere, second: another far from it.
  const STYLES = {
    modern: {
      name: 'The modern city', lots: [3, 2, 3, 4, 2], rise: [6, 4, 8, 5, 7], midRise: [8, 13], block: [2, 3],
      pal: [{ A: WHITE, B: GREY, G: TEAL, T: WHITE, X: ORANGE }, { A: WHITE, B: GREY, G: NAVY, T: WHITE, X: RED }],
      types: [['curtain', 'G', 'G', 'T', 'flat', 'podium'], ['frame', 'A', 'G', 'A', 'garden', 'podium'], ['frame', 'B', 'G', 'B', 'flat', 'podium']],
      mid: [['curtain', 'G', 'G', 'T', 'mast', 'plain'], ['frame', 'B', 'G', 'B', 'flat', 'plain'], ['curtain', 'G', 'G', 'T', 'flat', 'taper']],
      wide: true, open: 'park', rail: [WHITE, 'X'], garage: true, fronts: ['lobby', 'window', 'lobby'], signs: ['X'], blades: 0, trees: ['Tree', 8], over: ['footbridge', 'signals', 'signals'], span: ['tube', WHITE, 'G'], kerb: ['lamp', 'planter', 'taxi', 'taxi'], car: [WHITE, GREY], landmark: 'spire', second: 'twins', parks: 1,
    },
    tokyo: {
      name: 'Tokyo', lots: [1, 1, 2, 1, 1, 1, 2], rise: [4, 6, 3, 7, 3, 5, 8, 2], midRise: [6, 11], block: [3, 4],
      pal: [{ A: WHITE, B: GREY, G: NAVY, T: WHITE, X: RED, Y: YELLOW }, { A: WHITE, B: GREY, G: TEAL, T: WHITE, X: RED, Y: YELLOW }],
      types: [['ribbon', 'A', 'G', 'A', 'tank', 'plain'], ['stairs', 'B', 'G', 'B', 'ac', 'plain'], ['ribbon', 'A', 'G', 'A', 'sign', 'plain']],
      mid: [['ribbon', 'A', 'G', 'A', 'ac', 'plain'], ['tall', 'B', 'G', 'B', 'tank', 'plain']],
      open: 'park', rail: [WHITE, GREEN], garage: true, fronts: ['awning', 'window', 'awning'], signs: ['X', WHITE, 'X', 'Y'], blades: 1, stack: 3, trees: ['blossom', 18], over: ['wires', 'footbridge', 'wires', 'wires'], span: ['rails', GREY, GREEN], kerb: ['pole', 'banner', 'vend', 'taxi', 'banner', 'lamp'], car: ['Y', WHITE], landmark: 'redTower', second: 'pagoda', parks: 1, gate: 'torii',
    },
    newyork: {
      name: 'New York', lots: [2, 2, 3, 2, 2, 1], rise: [5, 8, 4, 11, 6, 9, 5], midRise: [10, 16], block: [2, 4],
      pal: [{ A: RED, B: BROWN, G: BLACK, T: GREY, X: GREEN }, { A: RED, B: GREY, G: BLACK, T: GREY, X: GREEN }],
      types: [['stairs', 'A', 'G', 'T', 'tank', 'plain'], ['tall', 'B', 'G', 'T', 'step', 'setback'], ['tall', 'A', 'G', 'T', 'tank', 'plain']],
      mid: [['tall', 'B', 'G', 'T', 'step', 'setback'], ['tall', 'A', 'G', 'A', 'tank', 'plain'], ['tall', GREY, 'G', GREY, 'step', 'setback']],
      mixed: true, open: 'park', rail: [GREY, 'X'], garage: true, fronts: ['awning', 'stoop', 'window'], signs: ['X', WHITE], blades: 0.25, trees: ['Tree', 16], over: ['signals', 'footbridge', 'signals', 'signals'], span: ['truss', GREY, GREY], kerb: ['taxi', 'taxi', 'lamp', 'taxi'], car: [YELLOW], landmark: 'empire', second: 'liberty', parks: 1,
    },
    paris: {
      name: 'Paris', lots: [2, 3, 2, 2, 3], rise: [3], midRise: [3, 4], even: true, block: [4, 6],
      pal: [{ A: SAND, B: SAND, G: GREY, T: SAND, X: NAVY }, { A: SAND, B: SAND, G: GREY, T: WHITE, X: RED }, { A: SAND, B: WHITE, G: GREY, T: SAND, X: GREEN }],
      types: [['paris', 'A', 'G', 'T', 'mansard', 'plain'], ['paris', 'B', 'G', 'T', 'mansard', 'plain']],
      mid: [['paris', 'A', 'G', 'A', 'mansard', 'plain']],
      wide: true, open: 'park', walk: SAND, fronts: ['arcade', 'awning', 'window'], signs: ['X'], blades: 0, trees: ['clipped', 8], over: ['arch', 'footbridge'], span: ['stone', SAND, SAND], kerb: ['lamp', 'cafe', 'lamp', 'taxi'], car: [BLACK, WHITE], landmark: 'ironTower', second: 'dome', parks: 1,
    },
    london: {
      name: 'London', lots: [1, 1, 1, 2, 1, 1, 2], rise: [3, 3, 3, 4, 3], midRise: [4, 5], even: true, block: [4, 6],
      pal: [{ A: RED, B: RED, G: WHITE, T: WHITE, X: GREEN }, { A: RED, B: WHITE, G: WHITE, T: WHITE, X: NAVY }],
      types: [['tall', 'A', 'G', 'A', 'chimneys', 'bay'], ['stucco', 'B', GREY, 'T', 'chimneys', 'bay'], ['tall', 'A', 'G', 'A', 'chimneys', 'bay']],
      mid: [['tall', 'A', 'G', 'A', 'chimneys', 'plain'], ['tall', 'B', GREY, 'B', 'chimneys', 'plain']],
      mixed: true, open: 'park', rail: null, fronts: ['stoop', 'stoop', 'window'], signs: ['X'], blades: 0.1, trees: ['Tree', 14], over: ['towerBridge', 'signals', 'footbridge'], span: ['stone', SAND, WHITE], kerb: ['bus', 'phone', 'bus', 'lamp', 'bus', 'cab'], car: [BLACK], landmark: 'clockTower', second: 'wheel', parks: 1,
    },
    vegas: {
      name: 'Las Vegas', lots: [4, 3, 4, 3], rise: [6, 4, 8, 5, 10], midRise: [7, 12], block: [1, 2],
      pal: [{ A: SAND, B: WHITE, G: BROWN, T: WHITE, X: RED, Y: YELLOW }, { A: WHITE, B: SAND, G: NAVY, T: WHITE, X: PURPLE, Y: YELLOW }],
      types: [['hotel', 'A', 'G', 'X', 'marquee', 'podium'], ['hotel', 'B', 'G', 'X', 'crown', 'plain'], ['hotel', 'A', 'G', 'X', 'marquee', 'plain']],
      mid: [['tall', 'A', 'G', 'A', 'crown', 'plain'], ['tall', 'B', 'G', 'B', 'crown', 'plain']],
      wide: true, garage: true, fronts: ['lobby', 'casino'], signs: ['X', 'Y'], blades: 1, stack: 2, trees: ['Palm', 9], over: ['portal', 'footbridge'], span: ['tube', 'A', 'X'], kerb: ['taxi', 'taxi', 'lamp', 'planter'], car: [WHITE, 'X'], landmark: 'pyramidHotel', second: 'wheel', parks: 1,
    },
    miami: {
      name: 'Miami', lots: [2, 3, 2, 2], rise: [2, 3, 2, 3], midRise: [4, 9], block: [2, 3],
      pal: [{ A: WHITE, B: WHITE, G: TEAL, T: TEAL, X: PURPLE }, { A: WHITE, B: SAND, G: TEAL, T: TEAL, X: ORANGE }],
      types: [['deco', 'A', 'G', 'T', 'fin', 'plain'], ['deco', 'B', 'G', 'X', 'fin', 'plain']],
      mid: [['tall', 'A', 'G', 'A', 'flat', 'plain'], ['tall', 'B', 'G', 'B', 'garden', 'plain']],
      open: 'bay', wide: true, walk: SAND, garage: true, fronts: ['arcade', 'awning', 'window'], signs: ['X'], blades: 0.2, trees: ['Palm', 7], over: ['footbridge', 'signals'], span: ['rails', WHITE, 'T'], kerb: ['taxi', 'umbrella', 'lamp'], car: ['T', WHITE], landmark: 'decoTower', second: 'wheel', parks: 1,
    },
    hongkong: {
      name: 'Hong Kong', lots: [1, 1, 2, 1, 1, 2], rise: [9, 12, 7, 14, 10, 13], midRise: [14, 19], block: [2, 3], slim: true,
      pal: [{ A: WHITE, B: TEAL, G: GREY, T: WHITE, X: RED, Y: YELLOW }, { A: WHITE, B: SAND, G: GREY, T: WHITE, X: RED, Y: GREEN }],
      types: [['cells', 'A', 'G', 'A', 'ac', 'plain'], ['cells', 'B', 'G', 'B', 'tank', 'plain']],
      mid: [['cells', 'A', 'G', 'A', 'ac', 'plain'], ['cells', 'B', 'G', 'B', 'ac', 'plain']],
      open: 'bay', rail: [WHITE, 'X'], garage: true, fronts: ['awning', 'arcade'], signs: ['X', 'Y', 'X', WHITE], blades: 0.8, reach: 1, stack: 2, trees: ['Tree', 30], over: ['signs', 'footbridge', 'signs'], span: ['tube', WHITE, GREY], kerb: ['tram', 'banner', 'taxi', 'lamp', 'banner'], car: ['X'], landmark: 'bankTower', second: 'wheel', parks: 1,
    },
    dubai: {
      name: 'Dubai', lots: [3, 4, 3], rise: [8, 11, 6, 14, 9], midRise: [12, 19], wide: true, block: [1, 2],
      pal: [{ A: TEAL, B: WHITE, G: TEAL, T: WHITE, X: SAND }, { A: TEAL, B: SAND, G: TEAL, T: WHITE, X: SAND }],
      types: [['blades', 'A', 'G', 'T', 'needles', 'taper'], ['blades', 'B', 'G', 'B', 'needles', 'taper']],
      mid: [['blades', 'A', 'G', 'T', 'needles', 'taper'], ['blades', 'B', 'G', 'B', 'needles', 'taper']],
      open: 'bay', walk: SAND, garage: true, fronts: ['lobby'], signs: [WHITE], blades: 0, trees: ['Palm', 8], over: ['footbridge'], span: ['tube', WHITE, 'G'], kerb: ['lamp', 'planter', 'taxi'], car: [WHITE], landmark: 'needle', second: 'sail', parks: 1, sand: true, kerbC: SAND,
    },
    rio: {
      name: 'Rio de Janeiro', lots: [2, 1, 2, 2, 1], rise: [3, 4, 2, 5, 3], midRise: [4, 8], block: [2, 4],
      pal: [{ A: WHITE, B: SAND, G: GREY, T: WHITE, X: GREEN }, { A: WHITE, B: ORANGE, G: GREY, T: WHITE, X: GREEN }, { A: SAND, B: YELLOW, G: GREY, T: WHITE, X: GREEN }],
      types: [['terrace', 'A', 'G', 'T', 'garden', 'plain'], ['terrace', 'B', 'G', 'T', 'garden', 'plain']],
      mid: [['balcony', 'A', 'G', 'T', 'garden', 'plain'], ['balcony', 'B', 'G', 'T', 'flat', 'plain']],
      wide: true, open: 'bay', walk: SAND, garage: true, fronts: ['arcade', 'awning'], signs: ['X'], blades: 0, trees: ['Palm', 8], over: ['footbridge', 'signals'], span: ['rails', WHITE, 'X'], kerb: ['taxi', 'umbrella', 'lamp'], car: [YELLOW], landmark: 'statueHill', second: 'sugarloaf', parks: 1,
    },
    venice: {
      name: 'Venice', lots: [1, 2, 1, 2, 1], rise: [3, 2, 3, 3, 2], midRise: [3, 4], block: [2, 3],
      pal: [{ A: ORANGE, B: SAND, G: BROWN, T: WHITE, X: RED }, { A: SAND, B: RED, G: BROWN, T: WHITE, X: GREEN }],
      types: [['venice', 'A', 'G', 'T', 'low', 'plain'], ['venice', 'B', 'G', 'T', 'low', 'plain']],
      mid: [['venice', 'A', 'G', 'T', 'low', 'plain'], ['venice', 'B', 'G', 'T', 'low', 'plain']],
      walk: SAND, fronts: ['arcade', 'stoop', 'awning'], signs: ['X'], blades: 0, trees: 0, over: ['rialto', 'sighs'], kerb: ['mooring', 'lamp', 'cafe', 'mooring'], car: [], landmark: 'campanile', second: 'dome', canal: 13, boat: 'gondola', parks: 0,
    },
    amsterdam: {
      name: 'Amsterdam', lots: [1, 1, 1, 2, 1, 1], rise: [3, 4, 3, 3, 4], midRise: [3, 4], block: [2, 3],
      pal: [{ A: RED, B: BROWN, G: WHITE, T: WHITE, X: GREEN }, { A: RED, B: BLACK, G: WHITE, T: WHITE, X: GREEN }, { A: BROWN, B: ORANGE, G: WHITE, T: WHITE, X: GREEN }],
      types: [['tall', 'A', 'G', 'A', 'gable', 'plain'], ['tall', 'B', 'G', 'B', 'gable', 'plain']],
      mid: [['tall', 'B', 'G', 'B', 'gable', 'plain'], ['tall', 'A', 'G', 'A', 'gable', 'plain']],
      fronts: ['stoop', 'window'], signs: ['X'], blades: 0, trees: ['Tree', 10], over: ['drawbridge'], kerb: ['lamp', 'cycle', 'lamp'], car: [], landmark: 'churchTower', canal: 13, boat: 'barge', parks: 1,
    },
  };
  const names = () => Object.keys(STYLES);
  // The style with one of its palettes in place of the letters.
  function dye(S, r) {
    const P = r.pick(S.pal), f = (v) => (Array.isArray(v) ? v.map(f) : typeof v == 'string' && v.length == 1 ? P[v] : v), o = { ...S, P };
    for (const key of ['types', 'mid', 'rail', 'signs', 'car', 'span']) o[key] = f(S[key]);
    return o;
  }

  // ==== building =====================================================================================================
  // Parts in a frame of its own: at(k, x, y, z, fn) draws fn's parts turned by k quarters (k = 1 takes +z to +x) and moved.
  function kit(turn) {
    const I = root.TM_AUTODECO.stock,
      frames = [];
    const k = {
      parts: [],
      p(n, c, rot, axis, x, y, z) {
        let q = { id: I[n], x, y, z, rot, axis, color: c };
        for (let i = frames.length - 1; i >= 0; i--) {
          const f = frames[i];
          q = turn(q, f.k);
          (q.x += f.x), (q.y += f.y), (q.z += f.z);
        }
        k.parts.push(q);
      },
      at(q, x, y, z, fn) {
        frames.push({ k: ((q % 4) + 4) % 4, x, y, z }), fn(), frames.pop();
      },
      // The frame of one side of a box: u along it from 0, v up, z out of it. side: 0 front (+z), 1 +x, 2 back, 3 -x.
      side(s, x0, z0, x1, z1, y, fn) {
        k.at(s, s == 1 || s == 2 ? x1 : x0, y, s < 2 ? z1 : z0, fn);
      },
      slab: (c, u, v, z = 0) => k.p('Block', c, 0, 5, u + 2, v + 2, z), // 4 x 4, its face at z
      row: (c, u, v, z = 0) => k.p('BlockBridge', c, 1, 0, u + 2, v, z), // 4 long, 1 high, 0.2 out
      plate: (c, u, v, z = 0) => k.p('BlockBridge', c, 1, 2, u, v + 2, z), // 1 wide, 4 high, 0.2 out
      fin: (c, u, v, z = 0) => k.p('BlockBridge', c, 0, 4, u, v + 2, z), // 0.4 wide, 4 high, 1 out
      shelf: (c, u, v, z = 0) => k.p('BlockBridge', c, 1, 4, u + 2, v, z), // 4 long, 0.4 thick, 1 out
      rod: (c, x, z, y0, y1) => {
        for (let y = y0; y < y1; y++) k.p('PillarMiddle', c, 0, 0, x, y, z);
      },
      post: (c, x, z, y0, y1) => {
        for (let y = y0; y < y1; y++) k.p('PillarShort', c, 0, 0, x, y, z);
      },
      mast: (c, x, z, y0, y1) => {
        for (let y = y0; y < y1; y += 4) k.p('BlockBridge', c, 0, 4, x, min(y, y1 - 4) + 2, z - 1), k.p('BlockBridge', c, 0, 4, x, min(y, y1 - 4) + 2, z);
      },
      // Flat blocks over x0..x1, z0..z1, layer y; they overlap where a side is no multiple of 4.
      floor: (c, x0, z0, x1, z1, y) => {
        for (let x = x0; x < x1; x += 4) for (let z = z0; z < z1; z += 4) k.p('Block', c, 0, 0, min(x, x1 - 4) + 2, y, min(z, z1 - 4) + 2);
      },
      // Four walls 1 thick, y0..y1, at least 4 of everything.
      walls: (c, x0, z0, x1, z1, y0, y1) => {
        for (let s = 0; s < 4; s++) k.side(s, x0, z0, x1, z1, 0, () => k.wall(c, s % 2 ? z1 - z0 : x1 - x0, y0, y1));
      },
      wall: (c, w, v0, v1) => {
        for (let v = v0; v < v1; v += 4) for (let u = 0; u < w; u += 4) k.slab(c, min(u, w - 4), max(v0, min(v, v1 - 4)));
      },
      line: (c, w, v, z = 0) => {
        for (let u = 0; u < w; u += 4) k.row(c, min(u, w - 4), v, z);
      },
      ledge: (c, w, v, z = 0) => {
        for (let u = 0; u < w; u += 4) k.shelf(c, min(u, w - 4), v, z);
      },
    };
    return k;
  }

  // Where windows 1 wide stand in a wall w wide: in groups, never a stripe for a stripe.
  const windows = (w) => {
    const out = [];
    if (w == 12) return [1, 4, 7, 10];
    if (w == 4) return [1, 2];
    for (let u = 0; u < w; u += 8) for (const d of [1, 3, 4, 6]) if (u + d < w) out.push(u + d);
    return out;
  };
  // The windows of one side w wide from v0 to v1 (storeys of 4). fine: 2 near the road, 1 further off, 0 hardly seen.
  const SKINS = {
    // A parking house: open decks, dark inside, with cars at the edge.
    parking(k, w, v0, v1, t, fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(t[2], w, v + 1), k.line(t[2], w, v + 2);
        if (fine > 0) k.ledge(t[3], w, v + 1);
        if (fine > 0) for (let u = 1; u < w - 1; u += 3) if ((u * 7 + v * 3) % 5 > 1) k.plate([WHITE, GREY, RED][(u * 3 + v) % 3], u, v, 1);
      }
    },
    ribbon(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) k.line(glass, w, v + 1), fine > 0 && k.line(glass, w, v + 3);
      if (fine > 1) for (const u of [0, w]) for (let v = v0; v < v1; v += 4) k.fin(trim, u ? u - 1 : 1, v);
    },
    tall(k, w, v0, v1, [, wall, glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        if (fine > 0 || v % 8 == 4) for (const u of windows(w)) k.plate(glass, u, v);
        if (fine > 0 || v == v0) k.ledge(trim, w, v);
        if (fine > 1) k.ledge(wall, w, v + 2);
      }
    },
    stairs(k, w, v0, v1, t, fine) {
      SKINS.tall(k, w, v0, v1, t, fine);
      if (fine > 1)
        for (let v = v0 + 2, i = 0; v < min(v1 - 2, v0 + 16); v += 4, i++) {
          k.shelf(BLACK, 1, v, 0), k.shelf(BLACK, 1, v, 1);
          k.p('PillarBranch5Middle', GREY, 0, 0, 3, v + 1, 2);
          for (const u of [1, 5]) k.rod(GREY, u, 2, v, v + 2);
        }
    },
    grid(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        for (let u = 1; u < w; u += 4) k.plate(glass, u, v), fine > 0 && k.plate(glass, u + 1, v);
        if (fine > 0) k.ledge(trim, w, v), fine > 1 && k.ledge(trim, w, v + 2);
      }
    },
    curtain(k, w, v0, v1, [, , , trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(trim, w, v);
        if (fine > 0) for (let u = fine > 1 ? 2 : 4; u < w; u += fine > 1 ? 2 : 4) k.fin(trim, u, v, 0);
      }
    },
    balcony(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(glass, w, v + 1), fine > 0 && k.line(glass, w, v + 3);
        if (fine > 0) k.ledge(trim, w, v), k.ledge(trim, w, v + 2);
        if (fine > 1) for (let u = 0; u <= w; u += 4) k.fin(trim, u, v);
      }
    },
    // Tall windows, a thin black balcony along the second and the last storey.
    paris(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        if (fine > 0 || v % 8 == 4) for (const u of windows(w)) k.plate(glass, u, v);
        if (fine > 0) k.ledge(v == v0 || v + 4 >= v1 ? BLACK : trim, w, v);
      }
    },
    venice(k, w, v0, v1, t, fine) {
      const [, , glass, trim] = t;
      for (let v = v0; v < v1; v += 4) {
        if (fine > 0 || v % 8 == 4) for (const u of windows(w)) k.plate(glass, u, v);
        if (fine > 0) k.ledge(trim, w, v);
        if (fine > 1) k.ledge(t[1], w, v + 2), v == v0 && k.ledge(trim, w, v, 1);
      }
    },
    // A loud front: dots of light in rows up its edges, broad bands between.
    neon(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) k.line(glass, w, v + 2), fine > 0 && k.ledge(glass, w, v);
      if (fine > 0) for (const u of [1, w - 1]) for (let v = v0; v < v1; v += 2) k.post(trim, u, 0, v + 1, v + 2);
    },
    // Glass between frames that stand out, two storeys to a frame.
    frame(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(glass, w, v + 1), fine > 0 && k.line(glass, w, v + 2);
        if (fine > 0 && v % 8 == 0) k.ledge(trim, w, v);
      }
      if (fine > 0) for (let u = 0; u <= w; u += 4) for (let v = v0; v < v1; v += 4) k.fin(trim, u, v);
    },
    // Hundreds of small windows, each in its own box.
    cells(k, w, v0, v1, [, wall, glass], fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(glass, w, v + 1), fine > 0 && k.line(glass, w, v + 3);
        if (fine > 0) k.ledge(wall, w, v + 2);
        for (let u = fine > 1 ? 1 : 2; u < w; u += fine > 1 ? 2 : 4) k.fin(wall, u, v);
      }
    },
    // Glass from top to bottom, cut by upright blades only.
    blades(k, w, v0, v1, [, wall, glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        if (wall != glass) for (let u = 1; u < w; u += 4) k.plate(glass, u, v), fine > 0 && k.plate(glass, u + 1, v);
        for (let u = 0; u <= w; u += fine > 1 ? 4 : max(4, w / 2)) k.fin(trim, u, v);
        if (fine > 0 && (v >> 2) % 3 == 0) k.line(trim == wall ? wall : trim, w, v);
      }
    },
    // A calm front with rows of windows and one lit line up each edge.
    hotel(k, w, v0, v1, [, wall, glass, neon], fine) {
      for (let v = v0; v < v1; v += 4) {
        if (fine > 0 || v % 8 == 4) for (let u = 2; u < w - 2; u += 2) k.plate(glass, u, v);
        if (fine > 0) k.ledge(wall, w, v), fine > 1 && k.ledge(wall, w, v + 2);
        for (const u of [0, w]) k.fin(neon, u, v), fine > 1 && k.fin(neon, u, v, 1);
      }
    },
    // Deep balconies with green on them, left and right by turns.
    terrace(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) {
        k.line(glass, w, v + 1), fine > 0 && k.line(glass, w, v + 2);
        if (fine < 1) continue;
        k.ledge(trim, w, v);
        for (let u = (v >> 2) % 2 ? 4 : 0; u < w; u += 8) k.shelf(trim, min(u, w - 4), v, 1), fine > 1 && (k.row(trim, min(u, w - 4), v + 1, 2), k.row(GREEN, min(u, w - 4), v + 2, 2));
      }
    },
    // White ground and first floor, plain above.
    stucco(k, w, v0, v1, t, fine) {
      SKINS.tall(k, w, v0, v1, t, fine);
      if (fine > 1) k.ledge(t[3], w, min(v1 - 1, 9)), k.ledge(t[3], w, min(v1 - 1, 9), 1);
    },
    // Low and white, bands that run round the corner.
    deco(k, w, v0, v1, [, , glass, trim], fine) {
      for (let v = v0; v < v1; v += 4) k.line(glass, w, v + 1), k.ledge(trim, w, v + 3);
    },
  };

  // The flat middle of a sloped roof on a deep house.
  const between = (k, c, b, y) => {
    if (b.z1 - b.z0 > 8) for (const v of [y, y + 1]) k.floor(c, b.x0, b.z0 + 4, b.x1, b.z1 - 4, v);
  };
  // Roofs, on a box x0..x1, z0..z1 whose walls end at y. front: how wide the front is.
  const ROOFS = {
    flat(k, b, y, t, r, snow) {
      for (let s = 0; s < 4; s++) b.open[s] && k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => k.ledge(snow ? WHITE : t[3], s % 2 ? b.z1 - b.z0 : b.x1 - b.x0, y - 1));
      if (b.x1 - b.x0 >= 8) k.p('Block', GREY, 0, 0, b.x0 + 3 + r.int(0, 2), y - 1, b.z0 + 4), r.chance(0.5) && k.rod(GREY, b.x1 - 2, b.z1 - 3, y - 1, y + 3);
    },
    ac(k, b, y, t, r, snow) {
      ROOFS.flat(k, b, y, t, r, snow);
      for (const x of [b.x0 + 1.5, b.x1 - 2]) k.post(WHITE == t[1] ? GREY : 0, round(x), b.z1 - 2, y - 1, y + 1);
    },
    tank(k, b, y, t, r, snow) {
      ROOFS.flat(k, { ...b, x1: b.x0 + 4 }, y, t, r, snow);
      const x = floor((b.x0 + b.x1) / 2), z = b.z0 + 4;
      for (const a of [-1, 1]) for (const c of [-1, 1]) k.rod(GREY, x + a, z + c, y - 1, y + 2);
      for (let i = 2; i < 5; i++) k.p('Block', BROWN, 0, 0, x, y + i, z);
      k.p('BlockSlopedUpOuterCorner', snow ? WHITE : GREY, 0, 0, x, y + 5, z);
    },
    mast(k, b, y, t, r, snow) {
      ROOFS.flat(k, b, y, t, r, snow);
      const x = floor((b.x0 + b.x1) / 2), z = floor((b.z0 + b.z1) / 2);
      k.floor(t[1], x - 2, z - 2, x + 2, z + 2, y), k.floor(t[1], x - 2, z - 2, x + 2, z + 2, y - 1), k.mast(WHITE, x, z, y + 1, y + 9), k.rod(GREY, x, z, y + 9, y + 12);
    },
    // A screen on the roof looking down the front.
    sign(k, b, y, t, r, snow, S) {
      ROOFS.flat(k, b, y, t, r, snow);
      const w = b.x1 - b.x0, c = r.pick(S.signs.filter((q) => q != t[1]));
      for (const x of [b.x0 + 1, b.x1 - 1]) k.rod(GREY, x, b.z1 - 2, y - 1, y + 1);
      k.side(0, b.x0, b.z0, b.x1, b.z1 - 1, y + 1, () => {
        k.wall(c, w, 0, 4), k.line(c == WHITE ? RED : WHITE, w, 1), w > 4 && k.line(c == WHITE ? RED : WHITE, w - 4, 2);
      });
    },
    // The edges run on over the roof and end in points, a mast in the middle.
    needles(k, b, y, t, r, snow) {
      ROOFS.flat(k, { ...b, x1: b.x1 }, y, t, r, snow);
      const w = b.x1 - b.x0, x = floor((b.x0 + b.x1) / 2), z = floor((b.z0 + b.z1) / 2);
      for (let s = 0; s < 4; s++) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => {
        const W = s % 2 ? b.z1 - b.z0 : w;
        for (const u of [0, W / 2]) k.fin(t[3], u, y - (u ? 0 : 2));
      });
      k.floor(t[1], x - 2, z - 2, x + 2, z + 2, y), k.mast(WHITE, x, z, y + 1, y + 9), k.rod(GREY, x, z, y + 9, y + 12);
    },
    // The name of the hotel in lights over the roof.
    marquee(k, b, y, t, r, snow, S) {
      ROOFS.flat(k, b, y, t, r, snow);
      const w = b.x1 - b.x0, c = S.signs[0], c2 = S.signs[1] ?? WHITE, u0 = floor((w - min(8, w)) / 2);
      for (const x of [u0 + 1, u0 + min(8, w) - 1]) k.rod(GREY, b.x0 + x, b.z1 - 2, y - 1, y + 1);
      k.side(0, b.x0 + u0, b.z0, b.x1, b.z1 - 1, y + 1, () => {
        k.wall(c, min(8, w), 0, 4);
        for (let u = 1; u < min(8, w); u += 2) k.post(3, u, 0, 0, 1), k.post(3, u, 0, 3, 4);
        k.line(c2, min(8, w), 1), k.line(c2, min(8, w), 2);
      });
    },
    crown(k, b, y, t, r, snow) {
      const c = t[3];
      for (let s = 0; s < 4; s++) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => k.ledge(c, s % 2 ? b.z1 - b.z0 : b.x1 - b.x0, y - 1));
      if (b.x1 - b.x0 < 8) return;
      k.walls(t[1], b.x0 + 2, b.z0 + 2, b.x1 - 2, b.z1 - 2, y - 1, y + 3);
      for (let s = 0; s < 4; s++) k.side(s, b.x0 + 2, b.z0 + 2, b.x1 - 2, b.z1 - 2, 0, () => k.line(c, (s % 2 ? b.z1 - b.z0 : b.x1 - b.x0) - 4, y + 2));
      k.floor(t[1], b.x0 + 2, b.z0 + 2, b.x1 - 2, b.z1 - 2, y + 1);
    },
    garden(k, b, y, t, r, snow) {
      ROOFS.flat(k, { ...b }, y, t, r, snow);
      const c = snow ? WHITE : GREEN;
      if (b.x1 - b.x0 >= 8) k.floor(c, b.x1 - 6, b.z1 - 6, b.x1 - 2, b.z1 - 2, y - 1), k.floor(c, b.x1 - 6, b.z1 - 6, b.x1 - 2, b.z1 - 2, y);
    },
    // One or two smaller boxes on top, the higher the house the more.
    step(k, b, y, t, r, snow, S, fine) {
      ROOFS.flat(k, b, y, t, r, snow);
      let { x0, z0, x1, z1 } = b;
      for (let i = 0; i < 2 && x1 - x0 >= 8 && z1 - z0 >= 8; i++) {
        (x0 += 2), (z0 += 2), (x1 -= 2), (z1 -= 2);
        const h = 8 - i * 4;
        k.walls(t[1], x0, z0, x1, z1, y - 1, y + h);
        for (let s = 0; s < 4; s++) k.side(s, x0, z0, x1, z1, 0, () => SKINS.tall(k, s % 2 ? z1 - z0 : x1 - x0, y, y + h, t, 1));
        y += h;
        k.floor(t[1], x0, z0, x1, z1, y - 1);
      }
      k.rod(GREY, (x0 + x1) >> 1, (z0 + z1) >> 1, y, y + 4);
    },
    pyramid(k, b, y, t, r, snow) {
      ROOFS.flat(k, b, y, t, r, snow);
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      if (b.x1 - b.x0 < 8 || b.z1 - b.z0 < 8) return;
      for (const [q, a, c] of [[1, 2, -2], [2, -2, -2], [3, -2, 2], [0, 2, 2]]) k.p('BlockSlopedUpOuterCorner', snow ? WHITE : t[1], q, 0, x + a, y - 1, z + c);
      k.mast(WHITE, x, z, y, y + 8);
    },
    // A steep slate storey with small windows.
    mansard(k, b, y, t, r, snow) {
      const c = snow ? WHITE : GREY, w = b.x1 - b.x0;
      between(k, c, b, y);
      for (let s = 0; s < 4; s += 2) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => {
        k.ledge(t[1], w, y);
        for (let u = 0; u < w; u += 4) k.p('BlockSlopedUp', c, 0, 0, u + 2, y, -2), k.p('BlockSlopedDown', c, 0, 0, u + 2, y, -2);
      });
      k.side(0, b.x0, b.z0, b.x1, b.z1, 0, () => {
        for (let u = 2; u < w; u += 4) k.post(3, u, -1, y, y + 1);
      });
      for (const x of [b.x0 + 1, b.x1 - 1]) k.plate(SAND, x - (x > b.x0 + 1 ? 0 : 1), y, (b.z0 + b.z1) >> 1);
    },
    low(k, b, y, t, r, snow) {
      const c = snow ? WHITE : ORANGE == t[1] ? RED : ORANGE, w = b.x1 - b.x0;
      between(k, c, b, y);
      for (let s = 0; s < 4; s += 2) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => {
        k.ledge(t[3], w, y);
        for (let u = 0; u < w; u += 4) k.p('BlockSlopedUp', c, 0, 0, u + 2, y, -2);
      });
      k.rod(3, b.x0 + 1, (b.z0 + b.z1) >> 1, y + 1, y + 4);
    },
    chimneys(k, b, y, t, r, snow) {
      const w = b.x1 - b.x0, c = snow ? WHITE : GREY;
      between(k, c, b, y);
      for (let s = 0; s < 4; s += 2) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => {
        k.ledge(t[3], w, y);
        for (let u = 0; u < w; u += 4) k.p('BlockSlopedUp', c, 0, 0, u + 2, y, -2);
      });
      const z = (b.z0 + b.z1) >> 1;
      k.p('Block', BROWN, 0, 4, b.x0 + 2, y + 2, z), k.rod(3, b.x0 + 1, z, y + 4, y + 5), k.rod(3, b.x0 + 3, z, y + 4, y + 5);
    },
    // The stepped top of a house at a canal.
    gable(k, b, y, t, r, snow) {
      const w = b.x1 - b.x0, c = snow ? WHITE : GREY;
      if (w > 8) for (const v of [y, y + 1]) k.floor(c, b.x0 + 4, b.z0, b.x1 - 4, b.z1 - 1, v);
      k.side(0, b.x0, b.z0, b.x1, b.z1, 0, () => {
        for (let u = 0; u < w; u += 4) {
          k.slab(t[1], u, y - 2), k.p('Block', t[1], 0, 5, u + 2, y + 1, 0);
          k.shelf(WHITE, u, y + 3), k.plate(t[1], u + 1, y + 1), k.plate(t[1], u + 2, y + 1);
          k.p('BlockBridge', WHITE, 0, 4, u + 2, y + 4, 0);
        }
      });
      for (const s of [1, 3]) k.side(s, b.x0, b.z0, b.x1, b.z1, 0, () => {
        for (let u = 0; u < b.z1 - b.z0; u += 4) if (w == 4) s == 1 && k.p('BlockSlopedUp', c, 0, 0, u + 2, y, -2);
        else k.p('BlockSlopedUp', c, 0, 0, u + 2, y, -2);
      });
    },
    fin(k, b, y, t, r, snow) {
      ROOFS.flat(k, b, y, t, r, snow);
      const x = b.x0 + (b.x1 - b.x0) / 2;
      k.side(0, b.x0, b.z0, b.x1, b.z1, 0, () => {
        for (const d of [-1, 0, 1]) for (let v = y - 6; v < y + (d ? 1 : 4); v += 4) k.fin(t[3], x - b.x0 + d, v, 0);
      });
    },
  };

  // The street floor, 4 high, in pieces 4 wide: never the same piece three times in a row. c: the accent.
  const doorway = (k, u, c, out, canopy) => {
    k.plate(c, u + 1, 0), k.plate(c, u + 2, 0);
    for (let z = 0; z < out; z++) k.shelf(canopy, u, 3, z);
  };
  const piers = (k, w, c) => {
    for (let u = 0; u <= w; u += 4) k.fin(c, u, 0);
  };
  const FRONTS = {
    // A pane over a sill, a door, a board with the name.
    window(k, w, t, c, trim, r) {
      const at = r.int(0, w / 4 - 1);
      for (let u = 0, n = 0; u < w; u += 4, n++) {
        if (n % 3 == at % 3) doorway(k, u, t[1] == BLACK ? WHITE : BLACK, 1, trim);
        else k.row(t[1] == t[2] ? GREY : t[2], u, 1), k.row(t[1] == t[2] ? GREY : t[2], u, 2), k.shelf(trim, u, 1), n % 2 == at % 2 && k.shelf(c, u, 3);
      }
      piers(k, w, t[1]), k.ledge(trim, w, 4);
    },
    // An awning two tiles deep over a wide pane or a shutter.
    awning(k, w, t, c, trim, r) {
      const at = r.int(0, w / 4 - 1), shut = t[1] == GREY ? SAND : GREY;
      for (let u = 0, n = 0; u < w; u += 4, n++) {
        if (n % 3 == at % 3 && w > 4) doorway(k, u, t[1] == BLACK ? WHITE : BLACK, 1, trim);
        else {
          for (const v of [0, 1, 2]) k.row(shut, u, v);
          k.shelf(c, u, 3), k.shelf(c, u, 3, 1), k.row(c, u, 2, 2);
        }
      }
      piers(k, w, t[1]), k.ledge(trim, w, 4);
    },
    // The upper floors stand on pillars, the shops lie two tiles back in the shade.
    arcade(k, w, t, c, trim, r) {
      const back = t[1] == GREY ? SAND : GREY, at = r.int(0, 2);
      k.wall(t[1], w, 0, 4 * 0);
      for (let u = 0, n = 0; u < w; u += 4, n++) {
        k.slab(t[1], u, 0, -2), k.at(0, 0, 0, -2, () => (n % 3 == at ? doorway(k, u, t[1] == BLACK ? WHITE : BLACK, 0, trim) : (k.row(back, u, 1), k.row(back, u, 2), k.shelf(c, u, 3))));
        k.p('Block', t[1], 0, 0, u + 2, 4, -2);
      }
      for (let u = 0; u <= w; u += 4) for (const z of [-1, 0]) k.fin(t[1], u, 0, z - 0);
      for (let u = 0; u < w; u += 4) k.plate(trim, u ? u : 0, 0), u + 4 == w && k.plate(trim, w - 1, 0);
      k.ledge(trim, w, 4);
      for (const s of [1, 3]) k.side(s, 0, -4, w, 0, 0, () => k.slab(t[1], 0, 0, 0));
    },
    // Glass from the ground up behind thin posts, a wide roof over the doors.
    lobby(k, w, t, c, trim, r) {
      const glass = t[2] == t[1] ? NAVY == t[1] ? TEAL : GREY : t[2], mid = 4 * floor(w / 8);
      for (let u = 0; u < w; u += 4) if (u == mid) doorway(k, u, t[1] == BLACK ? WHITE : BLACK, 3, trim);
      else for (const v of [0, 1, 2]) k.row(glass, u, v);
      for (let u = 0; u <= w; u += 2) (u <= mid || u >= mid + 4) && k.fin(trim, u, 0);
      for (const u of [mid, mid + 4]) k.fin(trim, u, 0, 1), k.fin(trim, u, 0, 2);
      k.ledge(trim, w, 4);
    },
    // The mouth of a casino: a deep lit roof on posts with dots of light round its edge.
    casino(k, w, t, c, trim, r) {
      for (let u = 0; u < w; u += 4) {
        k.row(t[2], u, 0), k.row(t[2], u, 1), k.row(t[2], u, 2);
        for (const z of [0, 1, 2]) k.shelf(c, u, 4, z);
        k.row(c, u, 4, 3);
        for (const d of [1, 3]) k.post(3, u + d, 3, 5, 6);
      }
      for (let u = 0; u <= w; u += 4) k.fin(t[1], u, 0), k.fin(t[1], u, 0, 2);
    },
    // Doors with a step and a small roof, tall windows between.
    stoop(k, w, t, c, trim, r) {
      const at = r.int(0, 1);
      for (let u = 0, n = 0; u < w; u += 4, n++) {
        if (n % 2 == at || w == 4) {
          k.plate(c, u + 1, 0), k.plate(trim, u, 0), k.shelf(trim, u, 3), k.shelf(trim, u, 3, 1), k.fin(trim, u, 0, 1), k.shelf(GREY, u, 0), k.shelf(GREY, u, 0, 1);
          if (w == 4) k.plate(t[2] == t[1] ? GREY : t[2], u + 3, 0);
        } else k.plate(t[2], u + 1, 0), k.plate(t[2], u + 2, 0), k.shelf(trim, u, 0), k.shelf(t[1], u, 2);
      }
      k.ledge(trim, w, 4);
    },
  };

  // How a house goes up: [how far it steps back, from, to], one box on the other. Everything in storeys of 4.
  const STOREY = (v) => round(v / 4) * 4;
  const FORMS = {
    podium: (w, d, h) => (h >= 16 && w >= 8 && d >= 8 ? [[0, 0, 8], [w >= 12 && d >= 12 ? 2 : 1, 8, h]] : null),
    setback: (w, d, h) => (h >= 24 && w >= 8 && d >= 8 ? [[0, 0, STOREY(h * 0.6)], [w >= 12 && d >= 12 ? 2 : 1, STOREY(h * 0.6), h]] : null),
    taper: (w, d, h) => (h >= 24 && w >= 8 && d >= 8 ? [[0, 0, STOREY(h * 0.45)], [1, STOREY(h * 0.45), STOREY(h * 0.75)], [2, STOREY(h * 0.75), h]] : null),
  };
  const NEAR = 12; // up to here the driver sees every ledge

  // One building on the box w x d x h, its front along x at z = 0, looking to +z, going back to z = -d.
  // open[s]: from which layer side s can be seen (Infinity: not at all); fine[s]: how finely it is made.
  function house(k, { w, d, h, t, open, fine, base, blade, seenFrom = 0 }, S, r, snow) {
    const sloped = ['mansard', 'low', 'chimneys', 'gable'].includes(t[4]),
      boxes = FORMS[t[5]]?.(w, d, h) ?? [[0, 0, h]],
      trim = snow && t[3] == WHITE ? GREY : t[3] == t[1] ? (t[1] == WHITE ? S.kerbC ?? GREY : WHITE) : t[3];
    const front = base ? FRONTS[r.pick(S.fronts)] : null, hollow = front == FRONTS.arcade && d >= 8;
    for (const [a, b0, b1] of boxes) k.at(0, a, b0, -a, () => {
      const W0 = w - 2 * a, D0 = d - 2 * a, H = b1 - b0, last = b1 == h;
      const see = open.map((v) => (a ? 0 : max(0, v - b0)));
      for (let s = 0; s < 4; s++) {
        if (see[s] >= H) continue;
        const W = s % 2 ? D0 : W0;
        k.side(s, 0, -D0, W0, 0, 0, () => {
          const shop = front && s == 0 && !b0, from = max(shop && hollow ? 4 : 0, floor(see[s] / 4) * 4);
          k.wall(t[1], W, from, H);
          const v0 = shop ? 4 : max(from, floor(max(0, seenFrom - b0) / 4) * 4), f = fine[s], cut = min(H, max(v0, NEAR - b0)), covered = a && open[s] >= b1;
          if (f >= 0 && !covered) {
            const skin = SKINS[t[0]];
            if (v0 < cut) skin(k, W, v0, cut, t, f);
            if (cut < H) skin(k, W, cut, H, t, max(0, f - 1));
          }
          if (shop) {
            const c = S.signs.find((q) => q != t[1]) ?? WHITE;
            if (f > 0) (hollow || front != FRONTS.arcade ? front : FRONTS.window)(k, W, t, c, trim, r);
            else hollow ? k.wall(t[1], W, 0, 4) : (k.line(t[2] == t[1] ? GREY : t[2], W, 1), k.ledge(c, W, 3));
          }
          // A bay, one tile out from the second storey up.
          if (s == 0 && t[5] == 'bay' && f > 1 && H >= 12) for (let u = W % 8 ? 0 : 4; u < W; u += 8) k.at(0, u, 0, 1, () => {
            k.wall(t[1], 4, 4, H - 4);
            for (let v = 4; v < H - 4; v += 4) k.plate(t[2], 1, v), k.plate(t[2], 2, v), k.shelf(trim, 0, v + 2);
            k.shelf(trim, 0, H - 4);
          });
          if (s == 0 && blade && !b0) {
            const c = S.signs.filter((q) => q != t[1]), u = blade < 0 ? 1 : W - 1, n0 = r.int(0, 3);
            let v = 6;
            for (let i = 0; i < (S.stack ?? 1) && v + 4 <= H + 2; i++, v += 5) {
              const q = c[(n0 + i) % c.length];
              k.fin(q, u, v, 1), S.reach && k.fin(q, u, v, 2);
              k.p('PillarMiddle', 0, 0, 4, u, v + 2, 0);
            }
          }
        });
      }
      const B = { x0: 0, z0: -D0, x1: W0, z1: 0, open: see.map((v) => v < H + 1) };
      if (!last) {
        // the terrace where the next box steps back
        k.floor(snow ? WHITE : t[1], 0, -D0, W0, 0, H - 1);
        for (let s = 0; s < 4; s++) B.open[s] && fine[s] >= 0 && k.side(s, 0, -D0, W0, 0, 0, () => k.ledge(t[3], s % 2 ? D0 : W0, H - 1));
        return;
      }
      if (W0 >= 8 && D0 >= 8) !sloped && k.floor(snow ? WHITE : t[1] == GREY ? BLACK : GREY, 1, -D0 + 1, W0 - 1, -1, H - 2);
      else if (!sloped) k.floor(t[1], 0, -D0, W0, 0, H - 1);
      (ROOFS[t[4]] ?? ROOFS.flat)(k, B, H, t, r, snow, S, 1);
    });
  }

  // ==== landmarks ====================================================================================================
  // Round the origin, looking to +z. size: cells it needs across. top: how high it is.
  const ring = (k, c, w, y) => {
    for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => k.line(c, 2 * w, y));
  };
  function lattice(k, tiers, colour) {
    tiers.forEach(([a, b, w], i) => {
      const c = colour(i);
      for (let y = a; y < b; y++) for (const [q, x, z] of [[0, -w, -w], [1, -w, w], [2, w, w], [3, w, -w]]) k.p('BlockBridgeCorner', c, q, 0, x, y, z);
      if (w > 2) ring(k, c, w, b - 1);
      if (w > 3 && b - a > 4) ring(k, c, w, (a + b) >> 1);
    });
  }
  // Land from a height function on cells of 4: walls where it is steep, a slope on top wherever a side falls away.
  function hill(k, R, height, colour) {
    const h = new Map(), key = (x, z) => x * 1000 + z, D = [[0, 4], [4, 0], [0, -4], [-4, 0]];
    for (let x = -R; x <= R; x += 4) for (let z = -R; z <= R; z += 4) {
      const v = round(height(x, z));
      if (v > 1) h.set(key(x, z), v);
    }
    for (let x = -R; x <= R; x += 4) for (let z = -R; z <= R; z += 4) {
      const y = h.get(key(x, z));
      if (!y) continue;
      const n = D.map(([a, b]) => h.get(key(x + a, z + b)) ?? 0), low = n.map((v) => v < y - 1);
      const body = max(1, y - 2);
      for (let v = max(0, min(...n) - 2); v < body; v++) k.p('Block', colour(v, x, z, true), 0, 0, x, v, z);
      const q = [0, 1, 2, 3].find((s) => low[s] && low[(s + 1) % 4]), top = colour(y, x, z, false);
      if (q !== undefined) k.p('BlockSlopedUpOuterCorner', top, q, 0, x, body, z);
      else if (low.some(Boolean)) k.at(low.indexOf(true), x, body, z, () => k.p('BlockSlopedUp', top, 0, 0, 0, 0, 0));
      else k.p('Block', top, 0, 0, x, body, z), k.p('Block', top, 0, 0, x, body + 1, z);
    }
  }
  const LANDMARKS = {
    redTower: { size: 4, top: 66, make(k) {
      const T = [[0, 7, 8], [7, 13, 7], [13, 18, 6], [20, 28, 5], [28, 35, 4], [35, 42, 3], [44, 54, 2]];
      lattice(k, T, (i) => (i % 2 ? WHITE : RED));
      k.walls(WHITE, -6, -6, 6, 6, 18, 22), k.floor(WHITE, -5, -5, 5, 5, 20);
      for (let s = 0; s < 4; s++) k.side(s, -6, -6, 6, 6, 0, () => (k.line(NAVY, 12, 20), k.ledge(RED, 12, 18)));
      k.walls(WHITE, -4, -4, 4, 4, 42, 46), k.floor(WHITE, -3, -3, 3, 3, 44);
      for (let s = 0; s < 4; s++) k.side(s, -4, -4, 4, 4, 0, () => k.line(NAVY, 8, 44));
      k.mast(RED, 0, 0, 54, 58), k.mast(WHITE, 0, 0, 58, 62), k.mast(RED, 0, 0, 62, 66);
    } },
ironTower: { size: 6, top: 78, make(k) {
      const c = BROWN;
      // four feet that lean inwards, a platform on their arches
      for (const [a, b, w] of [[0, 4, 10], [4, 8, 9], [8, 12, 8], [12, 15, 7], [16, 21, 6], [21, 26, 5], [26, 30, 4]]) {
        for (let y = a; y < b; y++) for (const x of [-1, 1]) for (const z of [-1, 1]) k.p('Block', c, 0, 0, x * w, y, z * w);
        if (a > 15) ring(k, c, w, b - 1);
      }
      k.floor(c, -10, -10, 10, 10, 15), k.floor(c, -7, -7, 7, 7, 30);
      for (let s = 0; s < 4; s++) k.side(s, -10, -10, 10, 10, 0, () => {
        k.line(c, 20, 16), k.line(c, 20, 14), k.ledge(c, 20, 16);
        k.p('BlockInnerCorner', c, 0, 4, 6, 12, -1), k.p('BlockInnerCorner', c, 3, 4, 14, 12, -1);
      });
      for (let s = 0; s < 4; s++) k.side(s, -7, -7, 7, 7, 0, () => (k.line(c, 14, 31), k.ledge(c, 14, 30)));
      lattice(k, [[31, 38, 4], [38, 46, 3], [46, 62, 2]], () => c);
      k.floor(c, -3, -3, 3, 3, 62), k.floor(c, -2, -2, 2, 2, 63), k.mast(c, 0, 0, 64, 74), k.rod(GREY, 0, 0, 74, 78);
    } },
        empire: { size: 4, top: 80, make(k) {
      const box = (w, a, b) => {
        k.walls(GREY, -w, -w, w, w, a, b), k.floor(GREY, -w, -w, w, w, b - 1);
        for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => {
          for (let v = a; v < b; v += 4) for (let u = 1; u < 2 * w; u += 2) k.plate(BLACK, u, min(v, b - 4));
          k.ledge(WHITE, 2 * w, b - 1);
        });
      };
      box(8, 0, 16), box(6, 16, 40), box(4, 40, 56), box(2, 56, 64);
      for (let y = 64; y < 68; y++) k.p('BlockBridgeIntersectionCross', WHITE, 0, 0, 0, y, 0);
      k.mast(WHITE, 0, 0, 68, 76), k.rod(GREY, 0, 0, 76, 80);
    } },
    clockTower: { size: 2, top: 58, make(k, r, snow) {
      const w = 4;
      k.walls(SAND, -w, -w, w, w, 0, 44), k.floor(SAND, -w, -w, w, w, 43);
      for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => {
        for (let v = 4; v < 28; v += 4) for (const u of [1, 3, 5]) k.plate(ORANGE, u + (u > 3 ? 1 : 0), v);
        for (const v of [4, 12, 20, 28, 40]) k.ledge(SAND, 8, v);
        k.p('Block', WHITE, 0, 4, 4, 34, 0), k.p('BlockBridge', BLACK, 0, 4, 4, 35, 1), k.p('BlockBridge', BLACK, 1, 0, 5, 34, 1);
        k.ledge(ORANGE, 8, 31), k.ledge(ORANGE, 8, 37);
      });
      const c = snow ? WHITE : GREEN;
      for (const [q, a, b] of [[1, 2, -2], [2, -2, -2], [3, -2, 2], [0, 2, 2]]) k.p('BlockSlopedUpOuterCorner', c, q, 0, a, 44, b);
      k.floor(c, -2, -2, 2, 2, 46), k.floor(SAND, -2, -2, 2, 2, 47), k.floor(SAND, -2, -2, 2, 2, 48), k.floor(c, -2, -2, 2, 2, 49);
      for (let y = 50; y < 54; y++) k.p('BlockBridgeIntersectionCross', c, 0, 0, 0, y, 0);
      k.rod(3, 0, 0, 54, 58);
    } },
    spire: { size: 4, top: 74, make(k, r, snow, S) {
      const glass = S.P?.G ?? TEAL;
      const box = (x0, z0, x1, z1, a, b, c) => {
        k.walls(c, x0, z0, x1, z1, a, b), k.floor(c, x0, z0, x1, z1, b - 1);
        for (let s = 0; s < 4; s++) k.side(s, x0, z0, x1, z1, 0, () => {
          const w = s % 2 ? z1 - z0 : x1 - x0;
          for (let v = a; v < b; v += 4) k.line(WHITE, w, v);
          for (let v = a; v < b; v += 4) for (const u of [2, w - 2]) k.fin(WHITE, u, min(v, b - 4));
        });
      };
      box(-8, -8, 0, 8, 0, 44, glass), box(0, -8, 8, 0, 0, 56, glass), box(0, 0, 8, 8, 0, 32, glass), box(-4, -8, 4, 0, 44, 64, glass);
      k.mast(WHITE, 0, -4, 64, 72), k.rod(GREY, 0, -4, 72, 74);
    } },
    needle: { size: 5, top: 100, make(k) {
      const st = (h, x, z) => {
        k.walls(TEAL, x - 2, z - 2, x + 2, z + 2, 0, h), k.floor(WHITE, x - 2, z - 2, x + 2, z + 2, h);
        for (let s = 0; s < 4; s++) k.side(s, x - 2, z - 2, x + 2, z + 2, 0, () => {
          for (let v = 0; v < h; v += 4) k.row(WHITE, 0, v), k.fin(WHITE, 2, v);
        });
      };
      st(76, 0, 0), st(60, 4, 0), st(52, -4, 0), st(44, 0, 4), st(36, 0, -4), st(28, 8, 0), st(20, -8, 0), st(16, 0, 8), st(24, 4, 4), st(32, -4, 4);
      k.mast(WHITE, 0, 0, 77, 93), k.rod(GREY, 0, 0, 93, 100);
    } },
    sail: { size: 5, top: 50, make(k) {
      k.floor(SAND, -10, -8, 10, 8, 0);
      for (let y = 1; y < 42; y++) {
        const w = max(1, round(17 * sqrt(1 - ((y - 1) / 42) ** 2)));
        for (let x = 0; x < w; x += 4) k.p('BlockBridge', y % 4 == 3 ? TEAL : WHITE, 1, 0, -8 + min(x, max(0, w - 4)) + 2, y, 2), k.p('BlockBridge', y % 4 == 3 ? TEAL : WHITE, 1, 0, -8 + min(x, max(0, w - 4)) + 2, y, -2);
        k.p('BlockBridge', WHITE, 0, 0, -8, y, 0), k.p('BlockBridge', WHITE, 0, 0, -8 + max(w, 4), y, 0);
      }
      k.mast(WHITE, -9, 0, 0, 48);
    } },
    // Smooth dark sides with a line of light up every edge, an open lit gate.
    pyramidHotel: { size: 8, top: 44, make(k, r, snow, S) {
      const c = snow ? WHITE : NAVY, neon = S.P?.X ?? RED;
      for (let i = 0; i < 7; i++) {
        const w = 14 - 2 * i, y = i * 4;
        for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => {
          for (let u = 0; u < 2 * w; u += 4) k.p('BlockSlopedUp', c, 0, 0, min(u, 2 * w - 4) + 2, y, -2), k.slab(c, min(u, 2 * w - 4), y, -2);
          if (i % 2 == 0) k.line(YELLOW, 2 * w, y);
        });
      }
      k.floor(c, -2, -2, 2, 2, 26), k.floor(c, -2, -2, 2, 2, 27);
      for (const [q, a, b] of [[1, 1, -1], [2, -1, -1], [3, -1, 1], [0, 1, 1]]) k.p('BlockSlopedUpOuterCorner', YELLOW, q, 0, a * 2, 28, b * 2);
      k.mast(YELLOW, 0, 0, 30, 42);
      k.at(0, 0, 0, 14, () => {
        for (const x of [-5, 5]) k.p('Block', neon, 0, 4, x > 0 ? x : x, 2, 0), k.p('Block', neon, 0, 4, x, 6, 0);
        k.p('Block', neon, 0, 4, -2, 6, 0), k.p('Block', neon, 0, 4, 2, 6, 0);
        for (let x = -6; x <= 6; x += 2) k.post(3, x, 1, 7, 8);
      });
    } },
    decoTower: { size: 3, top: 52, make(k, r, snow, S) {
      const pink = S.P?.X ?? PURPLE;
      const box = (w, a, b) => {
        k.walls(WHITE, -w, -w, w, w, a, b), k.floor(WHITE, -w, -w, w, w, b - 1);
        for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => {
          for (let v = a; v < b; v += 2) k.line(TEAL, 2 * w, v + 1);
          for (let v = a; v < b; v += 4) k.fin(pink, w, v), k.fin(pink, w - 1, v), k.fin(pink, w + 1, v);
          k.ledge(pink, 2 * w, b - 1);
        });
      };
      box(6, 0, 20), box(4, 20, 36), box(2, 36, 44), k.mast(pink, 0, 0, 44, 52);
    } },
    bankTower: { size: 3, top: 86, make(k) {
      const box = (x0, z0, x1, z1, a, b) => {
        k.walls(NAVY, x0, z0, x1, z1, a, b), k.floor(NAVY, x0, z0, x1, z1, b - 1);
        for (let s = 0; s < 4; s++) k.side(s, x0, z0, x1, z1, 0, () => {
          const w = s % 2 ? z1 - z0 : x1 - x0;
          for (let v = a; v < b; v += 4) k.fin(WHITE, 0, v), k.fin(WHITE, w, v);
          for (let v = a; v < b; v += 12) for (let i = 0; i < 12; i++) k.p('PillarShort', 1, 0, 0, round((i * w) / 12), v + i, 0), k.p('PillarShort', 1, 0, 0, w - round((i * w) / 12), v + i, 0);
          k.line(WHITE, w, b - 1);
        });
      };
      box(-6, -6, 6, 6, 0, 24), box(-6, -6, 2, 6, 24, 48), box(-6, -6, 2, 2, 48, 72);
      k.mast(WHITE, -4, -4, 72, 84), k.mast(WHITE, 0, -4, 72, 84);
    } },
    // A round green hill of slopes with rock at its foot and an uneven ridge; the white figure on a stone base.
    statueHill: { size: 12, top: 72, make(k, r, snow) {
      const R = 24, H = 42;
      hill(k, R, (x, z) => {
        const a = atan2(z, x), q = hypot(x, z) / (R * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5)));
        const main = H * (1 - min(1, q) ** 1.7), p = hypot(x - 13, z + 4) / 13;
        return max(main, 24 * (1 - min(1, p) ** 1.6));
      }, (y, x, z, side) => (y < 5 && side ? GREY : side && y > 9 && y < 22 && x < -8 && z > 0 ? GREY : snow ? WHITE : GREEN));
      k.walls(GREY, -4, -4, 4, 4, H - 6, H + 2), k.floor(WHITE, -4, -4, 4, 4, H + 2);
      const b = H + 3;
      for (const z of [-1, 1]) for (let y = b; y < b + 20; y += 4) k.p('Block', WHITE, 0, z < 0 ? 5 : 4, 0, y + 2, 0);
      for (const x of [-8, -4, 4, 8]) k.floor(WHITE, x - 2, -2, x + 2, 2, b + 15);
      for (const x of [-8, 8]) k.floor(WHITE, x - 2, -2, x + 2, 2, b + 14);
      k.walls(WHITE, -2, -2, 2, 2, b + 20, b + 24), k.floor(WHITE, -2, -2, 2, 2, b + 23);
    } },
    // The bare rock with the cable car.
    sugarloaf: { size: 8, top: 46, make(k, r, snow) {
      hill(k, 16, (x, z) => 40 * (1 - min(1, hypot(x * 1.05, z) / 17) ** 2.6), (y, x, z, side) => (y < 7 ? (snow ? WHITE : GREEN) : side ? GREY : snow ? WHITE : GREEN));
      k.floor(WHITE, -4, -4, 4, 4, 40), k.walls(WHITE, -2, -2, 2, 2, 41, 45), k.floor(RED, -2, -2, 2, 2, 45);
    } },
    // A lady with a torch on her pedestal.
    liberty: { size: 4, top: 56, make(k, r, snow) {
      const c = TEAL;
      k.floor(GREY, -8, -8, 8, 8, 0), k.floor(GREY, -8, -8, 8, 8, 1), k.walls(SAND, -6, -6, 6, 6, 2, 8), k.floor(SAND, -6, -6, 6, 6, 7);
      k.walls(SAND, -4, -4, 4, 4, 8, 20), k.floor(SAND, -4, -4, 4, 4, 19);
      for (let s = 0; s < 4; s++) k.side(s, -4, -4, 4, 4, 0, () => (k.ledge(SAND, 8, 8), k.ledge(SAND, 8, 18), k.plate(GREY, 3, 11), k.plate(GREY, 4, 11)));
      k.walls(c, -3, -3, 3, 3, 20, 28), k.walls(c, -2, -2, 2, 2, 28, 40);
      for (let s = 0; s < 4; s++) k.side(s, -3, -3, 3, 3, 0, () => [1, 3, 5].forEach((u) => (k.fin(c, u, 20), k.fin(c, u, 24)))), k.side(s, -2, -2, 2, 2, 0, () => [1, 3].forEach((u) => (k.fin(c, u, 28), k.fin(c, u, 32))));
      k.floor(c, -2, -2, 2, 2, 39), k.post(0, 0, 0, 40, 41);
      for (let y = 41; y < 44; y++) k.p('BlockBridgeIntersectionCross', c, 0, 0, 0, y, 0);
      for (const x of [-2, -1, 0, 1, 2]) k.rod(3, x, 0, 44, x ? 46 : 47);
      for (let y = 36; y < 52; y += 4) k.plate(c, 3, y, 0), k.plate(c, 3, y, -1);
      k.floor(c, 1, -2, 5, 2, 51), k.p('Block', YELLOW, 0, 0, 3, 52, 0), k.p('BlockSlopedUpOuterCorner', YELLOW, 0, 0, 3, 53, 0);
      k.shelf(c, -4, 34, 0), k.shelf(c, -4, 32, 0), k.plate(SAND, -4, 32, 1), k.plate(SAND, -3, 32, 1);
    } },
    // A wheel to look down from: two rings, cabins, legs like an A.
    wheel: { size: 8, top: 42, make(k, r, snow, S) {
      const R = 16, cy = 22, c = S.P?.X ?? RED, cab = WHITE;
      const out = [];
      for (let n = 0; n < 60; n++) out.push([0, Math.cos((n * PI) / 30) * R, Math.sin((n * PI) / 30) * R]);
      for (const z of [-1, 1]) {
        const seen = new Set();
        for (const [, x, y] of out) {
          const flat = abs(y) > abs(x), X = round(x), Y = round(y), key = X + ',' + Y;
          if (seen.has(key)) continue;
          seen.add(key);
          if (flat) k.p('BlockBridge', c, 1, 0, X, cy + Y, z);
          else k.p('BlockBridge', c, 1, 2, X, cy + Y, z);
        }
        for (const s of [-1, 1]) for (let y = 0; y < cy; y += 4) k.plate(GREY, round((s * 9 * (cy - y)) / cy) - (s > 0 ? 0 : 1), y, 2 * z), y + 4 >= cy || k.shelf(GREY, round((s * 9 * (cy - y - 4)) / cy) - 2, y + 4, z > 0 ? 1 : -3);
        for (let a = -R + 2; a < R - 2; a += 4) k.row(GREY, a, cy, z), k.plate(GREY, 0, cy + a, z);
      }
      k.p('Block', cab, 0, 0, 0, cy, 0), k.p('Block', cab, 0, 0, 0, cy - 1, 0);
      for (let n = 0; n < 12; n++) k.p('BlockBridgeIntersectionCross', cab, 0, 0, round(Math.cos((n * PI) / 6) * (R + 1)), cy + round(Math.sin((n * PI) / 6) * (R + 1)), 0);
      k.floor(GREY, -12, -4, 12, 4, 0);
    } },
    // Two slim towers with a bridge between them high up.
    twins: { size: 6, top: 70, make(k, r, snow, S) {
      const glass = S.P?.G ?? TEAL;
      for (const x of [-7, 7]) for (const [w, a, b] of [[4, 0, 40], [3, 40, 56], [2, 56, 64]]) {
        k.walls(glass, x - w, -w, x + w, w, a, b), k.floor(WHITE, x - w, -w, x + w, w, b - 1);
        for (let s = 0; s < 4; s++) k.side(s, x - w, -w, x + w, w, 0, () => {
          for (let v = a; v < b; v += 4) k.line(WHITE, 2 * w, v), k.fin(WHITE, 0, v), k.fin(WHITE, w, v), k.fin(WHITE, 2 * w, v);
        });
        if (b == 64) k.mast(WHITE, x, 0, 64, 72);
      }
      for (const y of [28, 32]) k.floor(WHITE, -4, -2, 4, 2, y);
      for (const s of [0, 2]) k.side(s, -4, -2, 4, 2, 0, () => (k.line(glass, 8, 30), k.line(glass, 8, 31)));
    } },
    pagoda: { size: 4, top: 48, make(k, r, snow) {
      k.floor(GREY, -8, -8, 8, 8, 0), k.floor(GREY, -6, -6, 6, 6, 1);
      let y = 2;
      for (const w of [5, 4, 4, 3, 3]) {
        k.walls(RED, -w, -w, w, w, y, y + 5);
        for (let s = 0; s < 4; s++) k.side(s, -w, -w, w, w, 0, () => {
          for (let u = 1; u < 2 * w - 1; u += 3) k.plate(WHITE, u, y + 1);
          k.ledge(RED, 2 * w, y);
        });
        k.floor(snow ? WHITE : BLACK, -w - 3, -w - 3, w + 3, w + 3, y + 5);
        for (const [q, a, b] of [[1, 1, -1], [2, -1, -1], [3, -1, 1], [0, 1, 1]]) k.p('BlockSlopedUpOuterCorner', snow ? WHITE : BLACK, q, 0, a * (w + 1), y + 6, b * (w + 1));
        for (let s = 0; s < 4; s++) k.side(s, -w - 3, -w - 3, w + 3, w + 3, 0, () => {
          for (let u = 4; u < 2 * w + 2; u += 4) k.p('BlockSlopedUp', snow ? WHITE : BLACK, 0, 0, min(u, 2 * w - 2) + 2, y + 6, -2);
        });
        y += 7;
      }
      k.floor(BLACK, -2, -2, 2, 2, y), k.mast(YELLOW, 0, 0, y + 1, y + 9), k.rod(3, 0, 0, y + 9, y + 11);
    } },
    // A white church with one big dome and four small ones.
    dome: { size: 5, top: 46, make(k, r, snow) {
      const cap = (x, z, y, w, c) => {
        for (const [q, a, b] of [[1, 1, -1], [2, -1, -1], [3, -1, 1], [0, 1, 1]]) {
          if (w > 2) k.p('BlockSlopedUpOuterCorner', c, q, 0, x + a * 2, y + 2, z + b * 2);
          k.p('BlockSlopedUpOuterCorner', c, q, 0, x + a, y + (w > 2 ? 4 : 0), z + b);
        }
        if (w > 2) k.floor(c, x - 4, z - 4, x + 4, z + 4, y), k.floor(c, x - 4, z - 4, x + 4, z + 4, y + 1), k.floor(c, x - 2, z - 2, x + 2, z + 2, y + 2), k.floor(c, x - 2, z - 2, x + 2, z + 2, y + 3);
      };
      const stone = WHITE, top = snow ? GREY : WHITE;
      k.floor(SAND, -10, -10, 10, 10, 0), k.floor(SAND, -9, -9, 9, 9, 1), k.walls(stone, -8, -8, 8, 8, 2, 16), k.floor(stone, -8, -8, 8, 8, 15);
      for (let s = 0; s < 4; s++) k.side(s, -8, -8, 8, 8, 0, () => {
        k.ledge(stone, 16, 15), k.ledge(stone, 16, 11);
        for (const u of [3, 7, 11]) k.plate(GREY, u, 3), k.plate(GREY, u + 1, 3), k.plate(GREY, u, 7), k.plate(GREY, u + 1, 7);
        for (const u of [2, 6, 10, 14]) k.fin(stone, u, 3), k.fin(stone, u, 7);
      });
      k.walls(stone, -5, -5, 5, 5, 16, 26), k.floor(stone, -5, -5, 5, 5, 25);
      for (let s = 0; s < 4; s++) k.side(s, -5, -5, 5, 5, 0, () => {
        for (const u of [1, 4, 7]) k.plate(GREY, u, 18), k.plate(GREY, u + 1, 18);
        k.ledge(stone, 10, 23), k.ledge(stone, 10, 25);
      });
      cap(0, 0, 26, 4, top), k.walls(stone, -1 - 1, -2, 2, 2, 31, 35), k.floor(top, -2, -2, 2, 2, 34), k.mast(stone, 0, 0, 35, 43), k.row(stone, -2, 40, 0);
      for (const x of [-6, 6]) for (const z of [-6, 6]) k.walls(stone, x - 2, z - 2, x + 2, z + 2, 16, 22), k.floor(top, x - 2, z - 2, x + 2, z + 2, 21), k.p('BlockSlopedUpOuterCorner', top, 0, 0, x, 22, z), k.rod(3, x, z, 23, 26);
    } },
    campanile: { size: 2, top: 54, make(k, r, snow) {
      k.walls(RED, -4, -4, 4, 4, 0, 32), k.floor(RED, -4, -4, 4, 4, 31);
      for (let s = 0; s < 4; s++) k.side(s, -4, -4, 4, 4, 0, () => {
        for (let v = 0; v < 32; v += 4) for (const u of [1, 6]) k.plate(ORANGE, u, v);
        k.ledge(WHITE, 8, 32), k.ledge(WHITE, 8, 40);
        for (const u of [0, 2, 4, 6]) k.plate(WHITE, min(7, u + (u == 6 ? 1 : 0)), 33, 0);
      });
      k.walls(NAVY, -3, -3, 3, 3, 32, 38), k.walls(WHITE, -4, -4, 4, 4, 37, 41), k.floor(WHITE, -4, -4, 4, 4, 40);
      const c = snow ? WHITE : TEAL;
      for (const [q, a, b] of [[1, 2, -2], [2, -2, -2], [3, -2, 2], [0, 2, 2]]) for (let i = 0; i < 2; i++) k.p('BlockSlopedUpOuterCorner', c, q, 0, a - (i ? a / 2 : 0), 41 + i * 2, b - (i ? b / 2 : 0));
      k.mast(c, 0, 0, 44, 50), k.rod(3, 0, 0, 50, 54);
    } },
    churchTower: { size: 3, top: 60, make(k, r, snow) {
      k.walls(BROWN, -4, -4, 4, 4, 0, 32), k.floor(WHITE, -4, -4, 4, 4, 32);
      for (let s = 0; s < 4; s++) k.side(s, -4, -4, 4, 4, 0, () => {
        for (let v = 4; v < 24; v += 8) k.plate(WHITE, 3, v), k.plate(WHITE, 4, v);
        for (const v of [0, 12, 24]) k.ledge(WHITE, 8, v || 1);
        k.p('Block', NAVY, 0, 4, 4, 28, 0), k.p('BlockBridge', YELLOW, 0, 4, 4, 29, 1), k.p('BlockBridge', YELLOW, 1, 0, 5, 28, 1);
      });
      k.walls(WHITE, -3, -3, 3, 3, 33, 41), k.floor(SAND, -3, -3, 3, 3, 41);
      for (let s = 0; s < 4; s++) k.side(s, -3, -3, 3, 3, 0, () => (k.plate(NAVY, 2, 34), k.plate(NAVY, 3, 34)));
      k.walls(WHITE, -2, -2, 2, 2, 42, 47), k.floor(NAVY, -2, -2, 2, 2, 47), k.floor(NAVY, -2, -2, 2, 2, 48), k.floor(YELLOW, -2, -2, 2, 2, 49), k.mast(NAVY, 0, 0, 50, 56), k.rod(3, 0, 0, 56, 60);
    } },
  };

  // ==== things ======================================================================================================
  // At the kerb, standing on layer 0 round the origin, the road on the +z side, its length along x.
  const KERB = {
    lamp(k) {
      k.post(1, 0, 0, 0, 1), k.rod(GREY, 0, 0, 1, 6), k.p('PillarBranch1Middle', GREY, 2, 0, 0, 5, 0), k.p('PillarShort', 3, 0, 0, 0, 4, 2);
    },
    pole(k) {
      k.rod(GREY, 0, 0, 0, 10);
      for (const y of [7, 8]) k.p('PillarBranch5Middle', GREY, 1, 0, 0, y, 0);
      k.post(1, 0, 1, 5, 6);
    },
    vend(k, r) {
      const c = r.pick([RED, NAVY, WHITE]);
      k.plate(c, -1, 0, 0), k.plate(c, 0, 0, 0), k.plate(c, -1, 0, -1), k.plate(c, 0, 0, -1);
    },
    taxi(k, r, S) {
      const c = r.pick(S.car.length ? S.car : [WHITE]);
      k.row(c, -2, 0, 0), k.row(c, -2, 0, -1), k.shelf(c, -2, 1, -1), k.shelf(c, -2, 2, -1);
      for (const z of [0, -1]) k.row(c == GREY ? BLACK : GREY, -2, 1, z);
    },
    bus(k) {
      for (const z of [0, -2]) for (const x of [-2, 2]) for (let y = 0; y < 4; y++) k.p('BlockBridge', y % 2 ? BLACK : RED, 1, 0, x, y, z);
      k.floor(RED, -4, -3, 4, 1, 3);
    },
    tram(k) {
      for (const z of [0, -2]) for (const x of [-2, 2]) for (let y = 0; y < 5; y++) k.p('BlockBridge', y == 1 || y == 3 ? WHITE : GREEN, 1, 0, x, y, z);
      k.floor(GREEN, -4, -3, 4, 1, 4);
    },
    phone(k) {
      k.plate(RED, 0, 0, 0), k.plate(RED, 0, 0, -1), k.fin(RED, 0, 0, -1), k.fin(RED, 1, 0, -1);
    },
    // The black cab: high and round.
    cab(k) {
      k.row(BLACK, -2, 0, 0), k.row(BLACK, -2, 0, -1), k.shelf(BLACK, -2, 1, -1), k.row(WHITE, -2, 1, 0), k.shelf(BLACK, -2, 2, -1), k.p('PillarShort', 3, 0, 0, 0, 2, 0);
    },
    // An upright sign on a post, two boards one over the other.
    banner(k, r, S) {
      const c = r.int(0, S.signs.length - 1);
      k.rod(GREY, 0, 0, 0, 9), k.fin(S.signs[c], 0, 1, -1), k.fin(S.signs[(c + 1) % S.signs.length], 0, 5, -1), k.fin(S.signs[(c + 1) % S.signs.length], 0, 5, 0);
    },
    planter(k, r, S, snow) {
      for (const z of [0, -1]) k.row(S.kerbC ?? WHITE, -2, 0, z), k.row(snow ? WHITE : GREEN, -2, 1, z);
      k.shelf(snow ? WHITE : GREEN, -2, 2, -1);
    },
    // Two tables under a sun roof.
    cafe(k, r, S) {
      const c = S.signs[0];
      for (const x of [-3, 3]) k.rod(3, x, 0, 0, 3), k.shelf(c, x - 2, 3, 0), k.shelf(c, x - 2, 3, -1), k.row(c, x - 2, 2, 1), k.post(0, x + 1, 0, 0, 1);
    },
    umbrella(k, r) {
      const c = r.chance(0.5) ? WHITE : RED;
      k.rod(3, 0, 0, 0, 3), k.shelf(c, -2, 3, 0), k.shelf(c, -2, 3, -1), k.shelf(SAND, -2, 0, -1);
    },
    cycle(k) {
      for (const x of [-2, 0, 2]) k.p('PillarShort', 1, 0, 0, x, 0, 0);
    },
    mooring(k) {
      k.rod(3, -1, 0, 0, 5), k.rod(3, 0, -1, 0, 6), k.rod(3, 1, 0, 0, 4);
    },
  };
  // On the water, along x.
  const BOATS = {
    sail(k, r) {
      const c = r.pick([WHITE, RED, ORANGE]);
      k.row(WHITE, -2, 0, 0), k.row(WHITE, -2, 0, -1), k.shelf(BROWN, -2, 1, -1), k.fin(BROWN, 0, 1, -1), k.fin(BROWN, 0, 5, -1);
      for (const [u, v] of [[-2, 2], [-1, 2], [-1, 5], [1, 2]]) k.plate(c, u, v, 0);
    },
    gondola(k) {
      k.row(BLACK, -3, 0, 0), k.row(BLACK, -1, 0, 0), k.shelf(BLACK, -4, 1, 0), k.shelf(BLACK, 0, 1, 0), k.plate(BLACK, -4, 1, 1), k.fin(BLACK, 4, 1, 0);
      k.shelf(RED, -2, 2, 0);
      k.rod(GREY, 3, 1, 1, 7);
    },
    barge(k, r) {
      // a house boat: a long hull, white cabin with windows, flower boxes, a mast
      const c = r.pick([RED, GREEN]);
      k.floor(BLACK, -6, -2, 6, 2, 0), k.floor(BLACK, -6, -2, 6, 2, 1), k.floor(WHITE, -4, -2, 4, 2, 2), k.floor(WHITE, -4, -2, 4, 2, 3), k.floor(WHITE, -4, -2, 4, 2, 4), k.floor(c, -4, -2, 4, 2, 5);
      for (const s of [0, 2]) k.side(s, -4, -2, 4, 2, 0, () => [0, 4].forEach((u) => k.row(GREY, u, 3)));
      k.rod(3, 5, 0, 2, 9);
    },
  };
  // A bridge with a round back over a canal, w long from the origin along +x, 4 wide.
  function archBridge(k, w, S) {
    const c = S.boat == 'gondola' ? WHITE : RED, top = 3;
    for (let x = 0; x < w; x += 4) {
      const first = !x, last = x + 4 >= w;
      if (first || last) k.at(first ? 3 : 1, x, 1, 0, () => k.p('BlockSlopedUp', c, 0, 0, 0, 0, 0));
      else k.p('Block', c, 0, 0, x, top - 1, 0);
      for (const z of [-2, 2]) {
        if (first || last) k.p('BlockBridge', WHITE, 0, 4, x + (first ? 1 : -1), 3, z - 1 + (z < 0 ? 0 : 1)), k.p('BlockBridge', WHITE, 1, 0, x, 3, z);
        else k.p('BlockBridge', WHITE, 1, 0, x, top + 1, z), k.p('BlockBridge', WHITE, 1, 0, x, top, z);
      }
    }
  }
  // Over the road: its middle at the origin, the road along z, half its free width b, feet on layer 0, clear below layer h.
  const OVER = {
    // From house to house, or down a stair where there is none. S.span: its look, its colour, the colour of its rails.
    footbridge(k, b, h, r, S, snow, L = b + 4, R = b + 4, endL = 0, endR = 0) {
      const [look, c, c2] = S.span ?? ['rails', GREY, WHITE], n = L + R, rail = c2 == c ? null : c2;
      k.floor(c, -L, -2, R, 2, h);
      for (const s of [0, 2]) k.side(s, -L, -2, R, 2, 0, () => {
        if (look == 'rails') k.line(rail ?? c, n, h + 2), k.line(c, n, h), [...Array(floor(n / 4) + 1)].forEach((_, i) => k.fin(rail ?? c, min(i * 4, n), h - 1, -1));
        if (look == 'truss') {
          k.line(c, n, h + 1), k.line(c, n, h + 6);
          for (let u = 0; u + 4 <= n; u += 4) {
            k.fin(c, u, h + 2, -1);
            for (let i = 0; i < 4; i++) k.p('BlockBridge', c, 1, 2, u + ((u >> 2) % 2 ? 3 - i : i) + 0, h + 2 + i + 1, 0);
          }
        }
        if (look == 'tube') k.line(rail ?? c, n, h + 1), k.line(rail ?? c, n, h + 2), k.ledge(c, n, h + 4), [...Array(floor(n / 4) + 1)].forEach((_, i) => k.fin(c, min(i * 4, n), h, 0));
        if (look == 'stone') {
          k.line(c, n, h + 1), k.line(c, n, h + 2), k.ledge(c2, n, h + 3), k.ledge(c2, n, h);
          k.p('BlockInnerCorner', c, 0, 4, L - b + 2, h - 2, -1), k.p('BlockInnerCorner', c, 3, 4, L + b - 2, h - 2, -1);
        }
      });
      if (look == 'tube' || look == 'truss') k.floor(c, -L, -2, R, 2, look == 'tube' ? h + 4 : h + 6);
      for (const [s, e, len] of [[-1, endL, L], [1, endR, R]]) {
        const x = s * (b + 2);
        if (look == 'stone') k.walls(c, x - 2, -2, x + 2, 2, 0, max(4, h));
        else for (let y = 0; y < h; y++) k.p('BlockBridgeIntersectionCross', c, 0, 0, x, y, 0);
        // the stair, along the street
        if (!e) for (let i = 0; i * 2 < h; i++) {
          const y = h - 1 - 2 * i;
          k.p('BlockSlopedUp', c, 0, 0, s * (len - 2), max(0, y), 4 + 4 * i);
          if (y > 1) for (let v = 0; v < y; v += 4) k.p('Block', c, 0, 4, s * (len - 2), min(v, max(0, y - 4)) + 2, 3 + 4 * i);
        }
      }
    },
    gantry(k, b, h, r, S) {
      for (const s of [-1, 1]) for (let y = 0; y < h + 2; y += 1) k.p('PillarShort', 1, 0, 0, s * (b + 1), y, 0);
      for (let x = -b - 1; x < b + 1; x += 4) k.row(GREY, min(x, b - 3), h), k.row(GREY, min(x, b - 3), h + 2);
      for (const x of [-4, 0]) for (const y of [h, h + 1, h + 2]) k.p('BlockBridge', y == h + 1 && x ? WHITE : GREEN, 1, 0, x + 2, y, 1);
      for (const x of [-4, 0]) k.shelf(GREEN, x, h + 1, 0);
    },
    signals(k, b, h) {
      for (const s of [-1, 1]) {
        for (let y = 0; y < h + 1; y++) k.p('PillarShort', 1, 0, 0, s * (b + 1), y, 0);
        for (let x = b + 1; x > 1; x -= 4) k.p('PillarBranch5Middle', GREY, 0, 0, s * max(2, x - 2), h, 0);
        k.p('BlockBridge', YELLOW, 0, 4, s * 2, h, 0);
      }
    },
    wires(k, b, h) {
      for (const s of [-1, 1]) k.rod(GREY, s * (b + 1), 0, 0, h + 3);
      for (let x = -b - 1; x < b + 1; x += 4) k.p('PillarBranch5Middle', GREY, 0, 0, min(x, b - 3) + 2, h + 1, 0), k.p('PillarBranch5Middle', GREY, 0, 0, min(x, b - 3) + 2, h + 2, 0);
    },
    signs(k, b, h, r, S) {
      const c = [...S.signs];
      for (const s of [-1, 1]) {
        for (let y = 0; y < h + 3; y++) k.p('PillarShort', 1, 0, 0, s * (b + 1), y, 0);
        const q = c.splice(r.int(0, c.length - 1), 1)[0];
        for (let y = h; y < h + (s > 0 ? 3 : 2); y++) k.p('BlockBridge', q, 1, 0, s * (b - 1), y, 0), b > 5 && k.p('BlockBridge', q, 1, 0, s * (b - 4), y, 0);
      }
    },
    torii(k, b, h) {
      for (const s of [-1, 1]) for (let y = 0; y < h + 2; y++) k.p('BlockBridgeIntersectionCross', RED, 0, 0, s * (b + 2), y, 0);
      for (let x = -b - 6; x < b + 6; x += 4) k.row(RED, min(x, b + 2), h), k.row(RED, min(x, b + 2), h + 2), k.floor(BLACK, min(x, b + 2), -2, min(x, b + 2) + 4, 2, h + 3);
    },
    arch(k, b, h, r, S, snow) {
      const o = b + 6, H = h + 8;
      for (const s of [-1, 1]) k.at(0, s < 0 ? -o : b, 0, 0, () => {
        k.walls(SAND, 0, -4, 6, 4, 0, H - 4);
        k.side(0, 0, -4, 6, 4, 0, () => (k.plate(WHITE, 2, 2), k.plate(WHITE, 3, 2), k.line(WHITE, 6, h)));
        k.side(2, 0, -4, 6, 4, 0, () => (k.plate(WHITE, 2, 2), k.plate(WHITE, 3, 2), k.line(WHITE, 6, h)));
      });
      k.walls(SAND, -o, -4, o, 4, h + 2, H), k.floor(SAND, -o, -4, o, 4, h + 2), k.floor(SAND, -o, -4, o, 4, H - 1);
      for (const s of [0, 2]) k.side(s, -o, -4, o, 4, 0, () => (k.ledge(SAND, 2 * o, H - 1), k.ledge(SAND, 2 * o, h + 4), k.p('BlockInnerCorner', SAND, 0, 4, o - b + 2, h, -1), k.p('BlockInnerCorner', SAND, 3, 4, o + b - 2, h, -1)));
    },
    towerBridge(k, b, h, r, S, snow) {
      for (const s of [-1, 1]) k.at(0, s * (b + 4), 0, 0, () => {
        k.walls(SAND, -4, -4, 4, 4, 0, 20), k.floor(SAND, -4, -4, 4, 4, 19);
        for (let q = 0; q < 4; q++) k.side(q, -4, -4, 4, 4, 0, () => {
          for (const v of [2, 8, 14]) for (const u of [2, 5]) k.plate(NAVY, u, v);
          k.ledge(WHITE, 8, 7), k.ledge(WHITE, 8, 13), k.ledge(WHITE, 8, 19);
        });
        for (const [q, x, z] of [[1, 2, -2], [2, -2, -2], [3, -2, 2], [0, 2, 2]]) k.p('BlockSlopedUpOuterCorner', snow ? WHITE : GREY, q, 0, x, 20, z), k.rod(3, x * 1.5, z * 1.5, 20, 23);
        k.mast(WHITE, 0, 0, 21, 25);
      });
      for (const z of [-2, 2]) for (let x = -b; x < b; x += 4) k.row(TEAL, min(x, b - 4), 14, z), k.row(WHITE, min(x, b - 4), 15, z), k.row(TEAL, min(x, b - 4), 16, z);
      for (let x = -b; x < b; x += 4) k.floor(TEAL, min(x, b - 4), -2, min(x, b - 4) + 4, 2, 13);
    },
    portal(k, b, h, r, S) {
      const loud = S.P?.X ?? RED;
      for (const s of [-1, 1]) for (let y = 0; y < h + 2; y++) k.p('Block', y % 2 ? WHITE : loud, 0, 0, s * (b + 2), y, 0);
      const o = b + 4;
      k.walls(loud, -o, -2, o, 2, h + 1, h + 5), k.floor(loud, -o, -2, o, 2, h + 1), k.floor(loud, -o, -2, o, 2, h + 4);
      for (const s of [0, 2]) k.side(s, -o, -2, o, 2, 0, () => {
        for (let u = 1; u < 2 * o; u += 2) k.post(3, u, 0, h + 1, h + 2), k.post(3, u, 0, h + 4, h + 5);
        k.line(WHITE, 2 * o - 4, h + 2), k.line(WHITE, 2 * o - 4, h + 3);
      });
      k.p('BlockBridgeIntersectionCross', YELLOW, 0, 4, 0, h + 8, -1), k.p('BlockBridgeIntersectionCross', YELLOW, 0, 4, 0, h + 8, 0), k.p('Block', YELLOW, 0, 0, 0, h + 5, 0);
    },
    rialto(k, b, h, r, S, snow) {
      const o = b + 12;
      for (const s of [-1, 1]) k.at(s < 0 ? 2 : 0, 0, 0, 0, () => {
        for (let i = 0; i < 3; i++) k.p('BlockSlopedUp', WHITE, 3, 0, b + 10 - i * 4, h - 5 + i * 2, 0), k.p('BlockSlopedUp', WHITE, 3, 0, b + 10 - i * 4, h - 5 + i * 2, 4);
        for (const z of [-2, 6]) k.at(0, b, 0, z, () => k.wall(WHITE, 12, 0, h - 4));
      });
      k.floor(WHITE, -b, -2, b, 6, h);
      k.walls(SAND, -4, -2, 4, 6, h + 1, h + 5);
      for (const s of [0, 2]) k.side(s, -4, -2, 4, 6, 0, () => (k.plate(NAVY, 2, h + 1), k.plate(NAVY, 5, h + 1), k.ledge(WHITE, 8, h + 5)));
      for (const x of [-2, 2]) for (const [z, q] of [[4, 0], [0, 2]]) k.p('BlockSlopedUp', snow ? WHITE : ORANGE, q, 0, x, h + 5, z);
    },
    sighs(k, b, h, r, S, snow) {
      const o = b + 2;
      k.walls(WHITE, -o, -2, o, 2, h, h + 4), k.floor(WHITE, -o, -2, o, 2, h), k.floor(WHITE, -o, -2, o, 2, h + 3);
      for (const s of [0, 2]) k.side(s, -o, -2, o, 2, 0, () => {
        for (let u = 2; u < 2 * o - 1; u += 3) k.plate(GREY, u, h);
        k.ledge(SAND, 2 * o, h), k.ledge(SAND, 2 * o, h + 4);
      });
      for (const s of [-1, 1]) for (let y = 0; y < h; y++) k.p('Block', WHITE, 0, 0, s * (b + 2), y, 0);
    },
    drawbridge(k, b, h) {
      for (const s of [-1, 1]) {
        for (let y = 0; y < h + 3; y++) k.p('BlockBridge', WHITE, 0, 0, s * (b + 1), y, 0);
        for (const z of [-4, 0]) k.p('BlockBridge', WHITE, 0, 0, s * (b + 1), h + 3, z + 2);
      }
      for (let x = -b - 1; x < b + 1; x += 4) k.row(WHITE, min(x, b - 3), h + 2), k.row(WHITE, min(x, b - 3), h);
    },
  };

  // A house's own random numbers: drawn again it is the same house.
  function dice(a) {
    const r = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.int = (x, y) => x + floor(r() * (y - x + 1));
    r.pick = (list) => list[floor(r() * list.length)];
    r.chance = (p) => r() < p;
    return r;
  }

  // The parts that touch nothing which stands on the floor or on the track.
  function hanging(own, track, worldTiles) {
    const shape = root.TM.autodecoBuilds.shapes(), E = 0.03, G = 3, cells = new Map(), ok = new Uint8Array(own.length + track.length), queue = [];
    const boxes = [...own, ...track].map((p) => {
      const s = shape(p);
      if (s) return [p.x + s.lo[0], p.y + s.lo[1], p.z + s.lo[2], p.x + s.hi[0], p.y + s.hi[1], p.z + s.hi[2]];
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const t of worldTiles(p)) for (let i = 0; i < 3; i++) (b[i] = min(b[i], t[i])), (b[i + 3] = max(b[i + 3], t[i] + 1));
      return b;
    });
    const near = (b, fn) => {
      for (let x = floor((b[0] - E) / G); x <= floor((b[3] + E) / G); x++) for (let y = floor((b[1] - E) / G); y <= floor((b[4] + E) / G); y++) for (let z = floor((b[2] - E) / G); z <= floor((b[5] + E) / G); z++) fn(((x + 2048) * 4096 + z + 2048) * 1024 + y + 8);
    };
    boxes.forEach((b, n) => {
      near(b, (k) => (cells.has(k) ? cells.get(k).push(n) : cells.set(k, [n])));
      if (b[1] < 0.05 || n >= own.length) (ok[n] = 1), queue.push(n);
    });
    while (queue.length) {
      const b = boxes[queue.pop()];
      near(b, (k) => {
        for (const n of cells.get(k)) {
          if (ok[n]) continue;
          const e = boxes[n];
          if (b[0] < e[3] + E && e[0] < b[3] + E && b[1] < e[4] + E && e[1] < b[4] + E && b[2] < e[5] + E && e[2] < b[5] + E) (ok[n] = 1), queue.push(n);
        }
      });
    }
    return new Set(own.filter((_, n) => !ok[n]));
  }

  // ==== the plan =====================================================================================================
  // c: what the land's plan() gets (tm_autodeco.js), and c.city: a name of STYLES. Adds everything through c.add. Gives
  // {story, groups, stats}. c.free(x, z), if given, says where the city may build at all: it is one part of the drive then
  // (see quarters), ends in low houses and gardens, and leaves no cell of it open. c.rows: rows of low houses, nothing high.
  const CAPS = [10000, 20000, 35000, 45000];
  // What a landmark is, by the words tm_autodeco_places.js has for it. Whoever refuses one of them gets the city without it.
  const IS = {
    redTower: ['lattice', 'tower'], ironTower: ['lattice', 'tower'], needle: ['needle', 'skyscraper', 'tower'], clockTower: ['clocktower', 'tower'], churchTower: ['church', 'tower'], campanile: ['tower', 'church'], empire: ['skyscraper', 'tower'], spire: ['skyscraper', 'tower'], twins: ['skyscraper', 'tower'],
    bankTower: ['skyscraper', 'tower'], sail: ['hotel', 'skyscraper'], decoTower: ['hotel', 'tower'], pyramidHotel: ['pyramid', 'casino', 'hotel'], liberty: ['statue'], statueHill: ['statue', 'mountains', 'hills'], sugarloaf: ['mountains', 'hills'], wheel: ['ferris'], dome: ['dome'], pagoda: ['pagoda', 'tower'],
  };
  const CALLED = { redTower: 'a red steel tower', ironTower: 'an iron tower', needle: 'a needle tower', clockTower: 'a clock tower', churchTower: 'a church tower', campanile: 'a bell tower', empire: 'a stepped skyscraper', spire: 'a glass spire', twins: 'twin towers', bankTower: 'a glass bank tower', sail: 'a hotel like a sail', decoTower: 'a white hotel tower', pyramidHotel: 'a pyramid hotel', liberty: 'a statue on a pedestal', statueHill: 'a statue on a hill', sugarloaf: 'a steep hill', wheel: 'a big wheel', dome: 'a dome', pagoda: 'a pagoda' };
  // The style without what the player does not want (no: a set of words as tm_autodeco_places.js has them).
  function without(S, no) {
    if (!no?.size) return S;
    const o = { ...S },
      drop = (key, ...kinds) => (o[key] = o[key].filter((k) => !kinds.includes(k))),
      swap = (to, ...kinds) => (o.fronts = o.fronts.map((k) => (kinds.includes(k) ? to : k))),
      gone = (kind) => IS[kind]?.some((k) => no.has(k));
    if (no.has('trees')) (o.trees = 0), drop('kerb', 'planter'), o.open == 'park' && (o.open = null);
    else if ((no.has('palms') && o.trees?.[0] == 'Palm') || (no.has('blossom') && o.trees?.[0] == 'blossom')) o.trees = ['Tree', o.trees[1]];
    if (no.has('signs') || no.has('neon')) (o.blades = 0), drop('over', 'signs', 'gantry'), drop('kerb', 'banner');
    if (no.has('water')) (o.canal = 0), drop('kerb', 'mooring'), drop('over', 'rialto', 'sighs', 'drawbridge'), o.open == 'bay' && (o.open = 'park');
    // (The parking house has cars at its edges.)
    if (no.has('vehicles')) drop('kerb', 'taxi', 'bus', 'tram', 'cab', 'cycle'), (o.rail = null), (o.garage = false);
    if (no.has('train')) o.rail = null;
    if (no.has('lamp') || no.has('lights')) drop('kerb', 'lamp', 'cab'), drop('over', 'signals');
    if (no.has('bridge')) drop('over', 'footbridge', 'towerBridge', 'rialto', 'sighs', 'drawbridge'), (o.rail = null);
    if (no.has('torii')) o.gate = null;
    if (no.has('umbrellas')) drop('kerb', 'umbrella', 'cafe');
    if (no.has('shops')) swap('lobby', 'awning', 'window', 'arcade'), drop('kerb', 'vend', 'cafe');
    if (no.has('casino')) swap('lobby', 'casino');
    if (no.has('skyscraper')) (o.low = true), (o.rise = o.rise.map((v) => min(v, 4))), (o.midRise = [min(o.midRise[0], 4), min(o.midRise[1], 5)]);
    if (gone(o.landmark)) (o.landmark = gone(o.second) ? null : o.second), (o.second = null);
    else if (gone(o.second)) o.second = null;
    return o;
  }
  const ROWS = { low: true, rise: [2, 3, 2], midRise: [2, 3], landmark: null, second: null, rail: null, open: null, over: [], gate: null, blades: 0, garage: false };
  function plan(c) {
    const { r, T, S: line, K, K2, turnPart, worldTiles, roadDist, grid, blockedGround, blockedObj, stock } = c,
      S = dye(without(c.rows ? { ...(STYLES[c.city] ?? STYLES.modern), ...ROWS } : STYLES[c.city] ?? STYLES.modern, c.no), r),
      precision = c.precision ?? 2,
      snow = c.themeName == 'winter',
      dry = c.themeName == 'desert' || S.sand,
      I = root.TM_AUTODECO.stock,
      { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      tell = (share, what) => c.progress?.(share, 'Building the city: ' + what);
    const len = line[line.length - 1].s - line[0].s,
      BUDGET = min(CAPS[precision] * 0.62, 3500 + len * [14, 26, 44, 62][precision]) * min(1, max(0.5, c.amount ?? 1));
    let spent = 0;
    const done = [], // {kind, parts}
      taken = new Set(), // tiles of everything built
      placed = c.placed ?? [];
    const lay = (kind, parts, x, z, why) => {
      if (!parts.length) return;
      spent += parts.length;
      for (const p of parts) for (const [a, b, e] of worldTiles(p)) taken.add(K(a, b, e));
      done.push({ kind, parts, x, z, why });
    };
    // Where a car can be, or the driver looks through at a corner.
    const wayObj = (ps) => ps.some((p) => worldTiles(p).some(([x, y, z]) => y < 0 || blockedObj(K(x, y, z))));

    // ---- cells ----
    const CX = floor(GX / 4) + 1, CZ = floor(GZ / 4) + 1, CW = floor(GW / 4) - 2, CH = floor(GH / 4) - 2, N = CW * CH;
    // The cell (i, j) covers the tiles 4i-2 .. 4i+1.
    const id = (i, j) => (i < CX || j < CZ || i >= CX + CW || j >= CZ + CH ? -1 : (j - CZ) * CW + i - CX),
      cell = (x, z) => id(floor((x + 2) / 4), floor((z + 2) / 4)),
      ij = (q) => [(q % CW) + CX, floor(q / CW) + CZ];
    const dist = new Float32Array(N).fill(99), // the nearest tile's way to the road
      low = new Int16Array(N).fill(999), // the lowest road over it
      H = new Int16Array(N).fill(-1), // the ground's height; -1 no ground of ours
      top = new Int16Array(N), // how high it is built up
      use = new Uint8Array(N), // 1 lot, 2 park, 3 landmark, 4 left open, 5 canal
      level = new Int16Array(N).fill(999);
    for (let q = 0; q < N; q++) {
      const [i, j] = ij(q);
      for (let x = 4 * i - 2; x < 4 * i + 2; x++) for (let z = 4 * j - 2; z < 4 * j + 2; z++) {
        dist[q] = min(dist[q], roadDist(x, z));
        const col = T.roadCols.get(K2(x, z));
        if (col) low[q] = min(low[q], col[0]);
      }
      if (c.free && !c.free(4 * i, 4 * j)) use[q] = 4;
    }
    // Near the end of a part of the drive the houses get lower: how many cells it is to where the city ends.
    const rim = new Uint8Array(N).fill(9);
    if (c.free) for (let q = 0; q < N; q++) {
      if (use[q] == 4) {
        rim[q] = 0;
        continue;
      }
      const [i, j] = ij(q);
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (!c.free(4 * (i + a), 4 * (j + b))) rim[q] = min(rim[q], max(abs(a), abs(b)));
    }
    const roads = [];
    for (let q = 0; q < N; q++) low[q] < 999 && roads.push(q);
    // The ground beside a road is as high as the road there. Near a second, lower road it is as high as that one, and the
    // upper one crosses it on piers.
    const TERRACE = [6, 13, 24, 24][precision], REACH = 5;
    const at = new Int32Array(N).fill(-1), // the nearest point of the line
      atD = new Float32Array(N).fill(1e9);
    line.forEach((p, n) => {
      const q0 = cell(p.x, p.z);
      if (q0 < 0) return;
      const [ci, cj] = ij(q0);
      for (let i = ci - 9; i <= ci + 9; i++) for (let j = cj - 9; j <= cj + 9; j++) {
        const q = id(i, j);
        if (q < 0) continue;
        const d = hypot(4 * i - p.x, 4 * j - p.z);
        if (d < atD[q]) (atD[q] = d), (at[q] = n);
      }
    });
    for (const q of roads) {
      const [i, j] = ij(q), y = low[q] > TERRACE ? 1 : low[q];
      for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) {
        const e = id(i + a, j + b);
        if (e < 0) continue;
        const d = max(abs(a), abs(b));
        if (d <= 1 || (d <= 4 && y < level[e] - 40)) level[e] = min(level[e], y);
      }
    }
    // Further off: the level of the nearest road's point, unless another branch below is near.
    for (let q = 0; q < N; q++) {
      if (at[q] < 0) continue;
      const y0 = floor(line[at[q]].y + 0.05);
      if (level[q] == 999) level[q] = y0 > TERRACE ? 1 : max(0, y0);
    }
    line.forEach((p, n) => {
      if (n % 3) return;
      const q0 = cell(p.x, p.z), y = floor(p.y + 0.05);
      if (q0 < 0 || y > TERRACE) return;
      const [ci, cj] = ij(q0);
      for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
        const q = id(i, j);
        if (q >= 0 && y + 2 < level[q] && at[q] >= 0 && abs(line[at[q]].s - p.s) > 36) level[q] = max(0, y);
      }
    });
    // A lot's nearest tile is at least F from the road; along a boulevard (FR) further, with room for trees and cars.
    const F = 5, FR = new Float32Array(N).fill(F);
    // How far from the line its road ends at each side; where it is wide, the houses come up to its edge.
    const edge = line.map((p, n) => {
      if (n % 2) return null;
      const h = hypot(p.hx, p.hz) || 1;
      return [-1, 1].map((side) => {
        for (let off = 0; off < 26; off++) if (roadDist(round(p.x - (p.hz / h) * side * off), round(p.z + (p.hx / h) * side * off)) >= 1) return off;
        return 26;
      });
    });
    edge.forEach((e, n) => e ?? (edge[n] = edge[n - 1]));
    const sideOf = (q) => {
      const [i, j] = ij(q), p = line[at[q]];
      return (4 * j - p.z) * p.hx - (4 * i - p.x) * p.hz > 0 ? 1 : 0;
    };
    // A canal runs along one side for a long stretch, then along the other.
    const canalSide = (s) => floor((s + 40) / 190) % 2;
    for (let q = 0; q < N; q++) {
      if (at[q] < 0) continue;
      const p = line[at[q]], [a, b] = edge[at[q]];
      if (S.canal) FR[q] = sideOf(q) == canalSide(p.s) ? S.canal + 1 : F + 4;
      else if (a + b < 9 && (S.wide || (S.mixed && floor((p.s + 30) / 80) % 2))) FR[q] = 9;
    }
    const GROUND = precision > 0 ? 15 : 11;
    for (let q = 0; q < N; q++) if (dist[q] <= GROUND + (S.canal ? 6 : S.wide ? 3 : 0) && level[q] < 999 && use[q] != 4 && atD[q] < 40) H[q] = dist[q] >= F ? max(1, level[q]) : level[q];

    // ---- the landmark ----
    // From how much of the drive the point (x, z) is ahead, and how well.
    const view = line.filter((_, n) => n % 6 == 0);
    const ahead = (x, z, far = 170) => {
      let sum = 0;
      for (const p of view) {
        const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz);
        if (d < 26 || d > far) continue;
        const h = hypot(p.hx, p.hz) || 1, cos = (dx * p.hx + dz * p.hz) / d / h;
        if (cos > 0.8) sum += (cos - 0.8) ** 2 * 25 * (d < 60 ? d / 60 : d > 120 ? 120 / d : 1);
      }
      return sum;
    };
    const marks = []; // {x, z, top, y}
    const freeCells = (i0, j0, n, m, ok) => {
      for (let i = i0; i < i0 + n; i++) for (let j = j0; j < j0 + m; j++) {
        const q = id(i, j);
        if (q < 0 || use[q] || !ok(q)) return false;
      }
      return true;
    };
    const openAbove = (i0, j0, n, m, y0, y1) => {
      for (let i = i0; i < i0 + n; i++) for (let j = j0; j < j0 + m; j++) {
        const no = shut(id(i, j), i, j);
        for (let y = y0; y < min(y1, 160); y++) if (no[y]) return false;
      }
      return true;
    };
    const shutAt = new Map(); // cell -> the layers where something of the drive is
    const NONE = new Uint8Array(160);
    // c.kept: the sets of tiles behind blockedObj; gone through once here, as asking tile by tile takes seconds.
    for (const set of c.kept ?? []) for (const k of set) {
      const y = (k % 8192) - 1024, q = cell(floor(k / 67108864) - 4096, (floor(k / 8192) % 8192) - 4096);
      if (q < 0 || y < 0 || y >= 160) continue;
      if (!shutAt.has(q)) shutAt.set(q, new Uint8Array(160));
      shutAt.get(q)[y] = 1;
    }
    function shut(q, i, j) {
      let no = shutAt.get(q);
      if (no || c.kept) return no ?? NONE;
      shutAt.set(q, (no = new Uint8Array(160)));
      for (let x = 4 * i - 2; x < 4 * i + 2; x++) for (let z = 4 * j - 2; z < 4 * j + 2; z++) for (let y = 0; y < 160; y++) if (!no[y] && blockedObj(K(x, y, z))) no[y] = 1;
      return no;
    }
    // What of the drive itself stands in a cell: the lowest and the highest layer.
    const wall0 = new Int16Array(N).fill(999), wall1 = new Int16Array(N).fill(-1);
    for (const k of T.occ) {
      const y = (k % 8192) - 1024, q = cell(floor(k / 67108864) - 4096, (floor(k / 8192) % 8192) - 4096);
      if (q >= 0) (wall0[q] = min(wall0[q], y)), (wall1[q] = max(wall1[q], y));
    }
    // How much of a landmark at (x, z) each point of the drive sees over the houses that will stand there: [[p, how large, from which layer]].
    // Within CLEAR of it nothing high is built.
    const CLEAR = 30, ROW = min(20, 4 * S.rise.reduce((a, b) => a + b) / S.rise.length);
    const sights = (x, z, half, y0, y1) => {
      const list = [];
      for (const p of view) {
        const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz), h = hypot(p.hx, p.hz);
        if (d < half + 9 || d > 210 || h < 0.4 || (dx * p.hx + dz * p.hz) / d / h < 0.68) continue;
        const eye = p.y + 0.5;
        let from = y0, dead = false;
        for (let e = 3; e < d - half; e += 3) {
          const q = cell(p.x + (dx * e) / d, p.z + (dz * e) / d);
          if (q < 0) continue;
          if (wall1[q] >= 0 && wall1[q] > eye + 1) {
            // a wall of the drive: over it or not at all
            if (wall0[q] < eye + ((y0 + (y1 - y0) * 0.7 - eye) * e) / d) from = max(from, eye + ((wall1[q] + 1 - eye) * d) / e);
          }
          if (d - e < half + CLEAR || dist[q] < F || use[q] == 3) continue;
          if (dist[q] < FR[q] || H[q] < 0) continue;
          from = max(from, eye + ((H[q] + ROW - eye) * d) / e);
          if (from > y1 - 6) {
            dead = true;
            break;
          }
        }
        if (dead || from > y1 - 6) continue;
        const size = ((y1 - from) / d) * min(1, half / 9);
        list.push([p, size, from]);
      }
      return list;
    };
    const goals = []; // of each landmark: from where it is to be seen
    function landmark(kind, first) {
      const M = LANDMARKS[kind], n = M.size, can = [], road = floor(view.map((p) => p.y).sort((a, b) => a - b)[view.length >> 1]), foot0 = road > 14 ? road - 6 : 0;
      const seen = new Set(goals.flatMap((g) => g.map((e) => e[0])));
      for (let j = CZ; j + n <= CZ + CH; j++) for (let i = CX; i + n <= CX + CW; i++) {
        const mid = id(i + (n >> 1), j + (n >> 1));
        if (dist[mid] > 70 && (i + j) % 2) continue;
        if (!freeCells(i, j, n, n, (q) => dist[q] >= 6)) continue;
        const x = 4 * i - 2 + 2 * n, z = 4 * j - 2 + 2 * n;
        if (marks.some((m) => hypot(m.x - x, m.z - z) < 60)) continue;
        can.push({ i, j, x, z, s: ahead(x, z) });
      }
      can.sort((a, b) => b.s - a.s);
      let best = null;
      for (const e of can.slice(0, 900)) {
        const base = max(foot0, H[cell(e.x, e.z)], 0);
        e.list = sights(e.x, e.z, 2 * n, base, base + M.top);
        // Often seen counts, seen large counts, new views count more than old ones.
        e.v = e.list.reduce((a, [p, size]) => a + min(1, size * 4) * (0.35 + min(1, size)) * (seen.has(p) ? 0.25 : 1), 0) * (0.94 + 0.06 * r());
        if (!best || e.v > best.v) best = e;
      }
      if (!best || (!first && best.v < 1.5)) return;
      const { i, j, x, z } = best;
      const base = max(0, ...[...Array(n * n)].map((_, a) => H[id(i + (a % n), j + floor(a / n))]).filter((h) => h >= 0), 0);
      const near = (best.list.length ? best.list.map((e) => e[0]) : view).reduce((a, p) => (hypot(p.x - x, p.z - z) < hypot(a.x - x, a.z - z) ? p : a));
      // On a map high over the floor it stands on a foot of its own, so that it still looks over the street.
      const foot = max(base, foot0);
      const k = kit(turnPart);
      const face = abs(near.x - x) > abs(near.z - z) ? (near.x > x ? 1 : 3) : near.z > z ? 0 : 2;
      k.at(face, x, foot, z, () => M.make(k, r, snow, S, stock));
      if (foot > base) {
        const w = 2 * n;
        k.walls(GREY, x - w, z - w, x + w, z + w, base, foot), k.floor(GREY, x - w, z - w, x + w, z + w, foot - 1);
      }
      if (wayObj(k.parts)) return;
      for (let a = i; a < i + n; a++) for (let b = j; b < j + n; b++) {
        const q = id(a, b);
        (use[q] = 3), (top[q] = foot + 12), (H[q] = base);
      }
      marks.push({ x, z, y: foot, top: foot + M.top, size: n });
      goals.push(best.list);
      // The square before it, in the lines from which it is seen best.
      for (const [p] of best.list.sort((a, b) => b[1] - a[1]).slice(0, 26)) {
        const d = hypot(x - p.x, z - p.z);
        for (let e = max(3, d - 2 * n - CLEAR); e < d - 2 * n + 2; e += 2) for (const o of [-3, 0, 3]) {
          const q = cell(p.x + ((x - p.x) * e) / d - ((z - p.z) * o) / d, p.z + ((z - p.z) * e) / d + ((x - p.x) * o) / d);
          if (q >= 0 && !use[q] && dist[q] >= F) (use[q] = 7), H[q] < 0 && (H[q] = max(1, base));
        }
      }
      lay(kind, k.parts, x, z, first ? 'the driver looks at it longest from there' : 'ahead of another part of the drive');
    }
    tell(0.1, 'the landmark');
    if (S.landmark) landmark(S.landmark, true);
    if (S.second && precision > 0 && len > 160) landmark(S.second);
    // How high a building on the box may be so that the landmark stays in view of those who look at it.
    const cap = (x0, z0, x1, z1) => {
      let most = 999;
      marks.forEach((m, n) => {
        for (const [p, , from] of goals[n]) {
          // where the sight line comes into the box
          const dx = m.x - p.x, dz = m.z - p.z;
          let t0 = 0, t1 = 1;
          for (const [o, d, a, b] of [[p.x, dx, x0 - 2, x1 + 2], [p.z, dz, z0 - 2, z1 + 2]]) {
            if (abs(d) < 1e-6) {
              if (o < a || o > b) t1 = -1;
              continue;
            }
            const u = (a - o) / d, v = (b - o) / d;
            (t0 = max(t0, min(u, v))), (t1 = min(t1, max(u, v)));
          }
          if (t0 >= t1) continue;
          most = min(most, p.y + 0.5 + (max(from, m.y + (m.top - m.y) * 0.2) - p.y) * t0);
        }
      });
      return most;
    };
    // Whether something low over the road at p hides a landmark from those who come up to it.
    const hides = (p, over) => goals.some((g, n) => g.some(([v, size]) => {
      const m = marks[n], d = hypot(m.x - v.x, m.z - v.z), e = hypot(p.x - v.x, p.z - v.z);
      if (size < 0.12 || e > min(90, d) || e < 2) return false;
      return abs((m.x - v.x) * (p.z - v.z) - (m.z - v.z) * (p.x - v.x)) / d < 5 && (m.x - v.x) * (p.x - v.x) + (m.z - v.z) * (p.z - v.z) > 0 && over / e < ((m.top - v.y) / d) * 1.1;
    }));

    // ---- the raised railway ----
    // It crosses the street on piers, as far to both sides as there is room, with a train on it and a station beside.
    let railAt = -99;
    const RAIL = S.rail && precision > 0 && len > 120 ? railway() : null;
    function railway() {
      let best = null;
      for (let n = 12; n < line.length - 12; n += 2) {
        const p = line[n], ax = abs(p.hx) > 0.995, az = abs(p.hz) > 0.995, a = line[n - 8], b = line[n + 8];
        if ((!ax && !az) || p.air || p.y > 14 || abs(a.y - b.y) > 0.3) continue;
        const [i, j] = ij(max(0, cell(p.x, p.z))), y = floor(p.y + 0.05) + 7, run = [];
        for (const w of [1, -1]) {
          let e = 0;
          for (let v = w > 0 ? 0 : 1; v < 16; v++) {
            const ci = ax ? i : i + v * w, cj = ax ? j + v * w : j, q = id(ci, cj);
            if (q < 0 || use[q] || (low[q] < 999 && low[q] > y - 7) || !openAbove(ci, cj, 1, 1, y - 1, y + 9)) break;
            e = v;
          }
          run.push(e);
        }
        if (min(...run) < 4) continue;
        const v = (run[0] + run[1]) * (p.s < len * 0.6 ? 1 : 0.7) * (0.85 + 0.15 * r());
        if (!best || v > best.v) best = { v, run, i, j, ax, y, s: p.s };
      }
      if (!best) return null;
      const { run, i, j, ax, y } = best;
      railAt = best.s;
      best.cells = [];
      for (let v = -run[1]; v <= run[0]; v++) {
        const q = id(ax ? i : i + v, ax ? j + v : j);
        best.cells.push([v, q]);
        if (dist[q] >= 3) (use[q] = 6), (top[q] = y + 6);
      }
      return best;
    }

    // ---- where the city opens ----
    // On one stretch of one side there is no wall of houses but a park or the sea, the skyline behind it.
    const water = [], park = [];
    if (S.open && precision > 0 && len > 140) {
      let best = null;
      const STRETCH = 26;
      for (let n = 20; n + STRETCH * 2 < line.length - 10; n += 6) for (const side of [-1, 1]) {
        const cells = new Set();
        let hi = 0;
        for (let e = n; e < n + STRETCH * 2; e += 2) {
          const p = line[e], h = hypot(p.hx, p.hz) || 1;
          hi = max(hi, p.y);
          for (let off = 6; off < 44; off += 3) {
            const q = cell(p.x + ((-p.hz * side) / h) * off, p.z + ((p.hx * side) / h) * off);
            if (q < 0 || use[q]) break;
            if (dist[q] < off - 4 && off > 10) break;
            if (dist[q] >= F && level[q] < 999) cells.add(q);
          }
        }
        if (hi > (S.open == 'bay' ? 9 : 14)) continue;
        const v = cells.size * (0.9 + 0.1 * r());
        if (!best || v > best.v) best = { v, cells };
      }
      if (best && best.cells.size > 45) for (const q of best.cells) {
        const sea = S.open == 'bay' && dist[q] >= 9;
        use[q] = 5;
        H[q] = max(sea ? 0 : 1, level[q]);
        (sea ? water : park).push(q);
      }
    }
    // Canals between the street and the houses.
    if (S.canal) for (let q = 0; q < N; q++) {
      if (H[q] < 0 || use[q] || FR[q] <= F || dist[q] < 3 || dist[q] >= FR[q] || (stock && level[q] < 1)) continue;
      (H[q] = level[q]), water.push(q);
    }
    // ---- the first row ----
    const lots = []; // {i, j, n, m, k: which way it looks, y, h, t, ...}
    const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    const lotCells = (i, j, n, m, k) => (k % 2 ? [i, j, m, n] : [i, j, n, m]);
    let turnNo = r.int(0, 5), garages = 0;
    const runs = [0, 1].map((n) => ({ no: n, left: 0 }));
    const take = (L) => {
      for (let i = L.i; i < L.i + L.n; i++) for (let j = L.j; j < L.j + L.m; j++) {
        const q = id(i, j);
        (use[q] = 1), (top[q] = L.y + L.h), (H[q] = L.y);
      }
      lots.push(L);
    };
    // Ground under a box: the lowest around, never over the road's.
    const baseOf = (i, j, n, m) => {
      let y = 999;
      for (let a = i; a < i + n; a++) for (let b = j; b < j + m; b++) y = min(y, H[id(a, b)] < 0 ? 0 : H[id(a, b)]);
      return y == 999 ? 0 : y;
    };
    const gapEvery = 52, crossings = [];
    const gapAt = (s) => s > 24 && (s + 20) % gapEvery < 9;
    const parks = [];
    function rowLot(p, side) {
      const h = hypot(p.hx, p.hz);
      if (h < 0.3) return;
      const nx = (-p.hz / h) * side, nz = (p.hx / h) * side;
      let q = -1;
      for (let off = 5; off < 34; off += 1) {
        const e = cell(p.x + nx * off, p.z + nz * off);
        if (e < 0) return;
        if (dist[e] >= FR[e]) {
          q = e;
          break;
        }
      }
      if (q < 0 || use[q]) return;
      const [i, j] = ij(q);
      // It looks to the side where the street is: the one most against the normal that has no room for a lot.
      const ways = [0, 1, 2, 3].filter((k) => {
        const e = id(i + DIR[k][0], j + DIR[k][1]);
        return e >= 0 && dist[e] < FR[e] && H[e] >= 0;
      });
      if (!ways.length) return;
      const k = ways.reduce((a, b) => (DIR[b][0] * nx + DIR[b][1] * nz < DIR[a][0] * nx + DIR[a][1] * nz ? b : a));
      if (gapAt(p.s)) {
        use[q] = 4;
        crossings.push({ q, k, s: p.s });
        return;
      }
      const want = S.lots[turnNo % S.lots.length];
      // Along the front to both sides, as far as the lots there have the street before them too.
      const [ax, az] = k % 2 ? [0, 1] : [1, 0], [fx, fz] = DIR[k];
      const canal = new Set(S.canal ? water : []);
      const good = (a) => {
        const e = id(i + ax * a, j + az * a), f = id(i + ax * a + fx, j + az * a + fz);
        return e >= 0 && f >= 0 && !use[e] && dist[e] >= FR[e] && dist[f] < FR[f] && H[e] >= 0 && abs(H[e] - H[q]) <= 1;
      };
      let a0 = 0, a1 = 0;
      while (a1 - a0 + 1 < want && good(a1 + 1)) a1++;
      while (a1 - a0 + 1 < want && good(a0 - 1)) a0--;
      const n = a1 - a0 + 1;
      for (let m = 2; m > 0; m--) {
        const back = m - 1, i0 = min(i + ax * a0, i + ax * a1, i + ax * a0 - fx * back), j0 = min(j + az * a0, j + az * a1, j + az * a0 - fz * back);
        const [, , cn, cm] = lotCells(0, 0, n, m, k);
        if (!freeCells(i0, j0, cn, cm, (e) => dist[e] >= FR[e])) continue;
        let y = baseOf(i0, j0, cn, cm);
        if (y < H[q] - 2) y = max(1, H[q] - 1);
        const mid = [4 * i0 - 2 + 2 * cn, 4 * j0 - 2 + 2 * cm];
        const lvl = max(y, 1);
        let floors = S.rise[turnNo % S.rise.length];
        floors = min(floors, [3, 8, 99, 99][precision], [1, 2, 4, 6][rim[q]] ?? 99);
        if (m == 1) floors = min(floors, S.slim ? 6 : 4);
        // Beside road that runs high over the street the roofs still come up to the driver.
        if (p.y > lvl + 4 && !S.low) floors += min(9, floor((p.y - lvl) / 4));
        const most = cap(4 * i0 - 2, 4 * j0 - 2, 4 * (i0 + cn) - 2, 4 * (j0 + cm) - 2);
        while (floors > 1 && lvl + 4 * floors > most) floors--;
        if (floors < 2) break;
        while (floors > 1 && !openAbove(i0, j0, cn, cm, lvl, lvl + 4 * floors + 2)) floors--;
        if (floors < 2 && !openAbove(i0, j0, cn, cm, lvl, lvl + 9)) continue;
        floors = max(2, floors);
        const no = side < 0 ? 0 : 1;
        const run = runs[no];
        if (run.left-- < 1) (run.left = r.int(...(S.block ?? [2, 3]))), (run.no += 1);
        let t = S.types[run.no % S.types.length];
        if (S.garage && !garages && lots.length > 7 && n > 1 && m > 1) garages++, (t = ['parking', snow ? GREY : WHITE, BLACK, GREY, 'flat', 'plain']), (floors = min(floors, 4));
        take({ i: i0, j: j0, n: cn, m: cm, k, y: lvl, h: 4 * floors, t, front: true, w: 4 * n, d: 4 * m, s: p.s, blade: r.chance(S.blades) ? (r.chance(0.5) ? 1 : -1) : 0 });
        turnNo += r.chance(0.2) ? 2 : 1;
        return;
      }
      use[q] = 4;
    }
    tell(0.25, 'the streets');
    for (let n = 0; n < line.length; n += 2) for (const side of n % 4 ? [1, -1] : [-1, 1]) rowLot(line[n], side);

    // ---- the skyline ----
    // Rays from the drive to the horizon. Where one ends low, the cells it goes over get a vote each.
    const rays = [];
    const every = max(6, floor(line.length / 90));
    line.forEach((p, n) => {
      if (n % every) return;
      const a = atan2(p.hz, p.hx);
      for (let d = -44; d <= 44; d += 8) {
        const b = a + (d * PI) / 180, cells = [];
        for (let e = 6; e < 110; e += 3) {
          const q = cell(p.x + Math.cos(b) * e, p.z + Math.sin(b) * e);
          if (q >= 0 && cells.at(-1)?.[0] != q) cells.push([q, e]);
        }
        rays.push({ y: p.y + 0.5, cells, w: 1.4 - abs(d) / 60 });
      }
    });
    const WANT = 0.3; // how high the horizon should stand, as a slope
    function skyline(count, limit) {
      for (let n = 0; n < count && spent0() < limit; ) {
        const votes = new Float32Array(N), need = new Float32Array(N);
        for (const ray of rays) {
          let high = 0;
          for (const [q, e] of ray.cells) high = max(high, (top[q] - ray.y) / e);
          if (high >= WANT) continue;
          let over = 0;
          for (const [q, e] of ray.cells) {
            over = max(over, (top[q] - ray.y) / e);
            if (e < 16 || use[q] || dist[q] < 9) continue;
            votes[q] += ray.w * (WANT - high) * (e < 70 ? 1 : 0.6);
            need[q] = max(need[q], ray.y + e * WANT);
          }
        }
        const list = [];
        for (let q = 0; q < N; q++) votes[q] > 0 && rim[q] > 2 && list.push(q);
        if (!list.length) return;
        list.sort((a, b) => votes[b] - votes[a]);
        let put = 0;
        for (const q of list.slice(0, 160)) {
          if (put >= 8 || n >= count || use[q]) continue;
          if (tower(q, need[q])) put++, n++;
        }
        if (!put) return;
      }
    }
    // What the lots will about cost, before they are built.
    const cost = (L) => (L.h / 4) * ((L.w + L.d) / 2) * (L.front ? 1.7 : 1.15) + 50;
    let planned = 0;
    const spent0 = () => spent + planned + lots.reduce((a, L) => a + cost(L), 0);
    let towerNo = r.int(0, 9);
    function tower(q, need) {
      const [ci, cj] = ij(q), size = (S.slim ? [2, 2, 3] : [2, 3, 2, 2, 3, 4])[towerNo % (S.slim ? 3 : 6)];
      for (let n = size; n > 1; n--) for (const [a, b] of [[0, 0], [1 - n, 0], [0, 1 - n], [1 - n, 1 - n]]) {
        const i = ci + a, j = cj + b;
        if (!freeCells(i, j, n, n, (e) => dist[e] >= 9)) continue;
        const y = baseOf(i, j, n, n);
        const [lo, hi] = S.midRise;
        let f = lo + ((towerNo * 7) % (hi - lo + 1));
        const wantTop = need + r.int(-2, 10), road = max(0, floor(line[at[q]]?.y ?? 0));
        f = S.even ? r.int(lo, hi) + ceil(max(0, road - y) / 4) : min(max(f, ceil((wantTop - y) / 4)), hi + (S.low ? 0 : ceil(max(0, road - y) / 4) + 2));
        const most = cap(4 * i - 2, 4 * j - 2, 4 * (i + n) - 2, 4 * (j + n) - 2);
        while (f > 2 && y + 4 * f > most) f--;
        while (f > 1 && !openAbove(i, j, n, n, y, y + 4 * f + 2)) f--;
        if (f < 2) return false;
        const x = 4 * i - 2 + 2 * n, z = 4 * j - 2 + 2 * n, p = view.reduce((g, v) => (hypot(v.x - x, v.z - z) < hypot(g.x - x, g.z - z) ? v : g));
        const k = abs(p.x - x) > abs(p.z - z) ? (p.x > x ? 1 : 3) : p.z > z ? 0 : 2;
        towerNo++;
        // Neighbours are alike: the type goes by the quarter of the city.
        const t = S.mid[(((ci >> 3) * 3 + (cj >> 3) * 5) % S.mid.length + S.mid.length) % S.mid.length];
        take({ i, j, n, m: n, k, y, h: 4 * f, t, front: false, base: min(...[...Array(n * n)].map((_, a) => dist[id(i + (a % n), j + floor(a / n))])) < 14 && y > 0 && abs(road - y) < 3, w: 4 * n, d: 4 * n, s: p.s, road });
        return true;
      }
      return false;
    }
    tell(0.4, 'the skyline');
    skyline(precision > 0 ? 400 : 60, BUDGET * 0.8);

    // ---- the ground ----
    tell(0.55, 'streets and terraces');
    const walkC = snow ? WHITE : dry ? SAND : S.walk ?? GREY,
      streetC = snow ? GREY : dry ? SAND : GREY,
      wallC = dry || S.P.A == SAND || S.P.B == SAND ? SAND : GREY,
      deckC = dry ? SAND : WHITE;
    const ground = [],
      green = [];
    // One part of the drive has no open floor: gardens to where the land begins.
    if (c.free) for (let q = 0; q < N; q++) if (H[q] < 0 && !use[q] && low[q] == 999) H[q] = 1, use[q] = 2, dist[q] >= F && green.push(q);
    // What no lot took is a small green square, but for the side streets; round the towers behind it is paved.
    for (let q = 0; q < N; q++) {
      if (H[q] >= 1 && dist[q] >= F && (!use[q] || use[q] == 7 || (use[q] == 4 && !crossings.some((e) => e.q == q))) && S.parks) green.push(q), (use[q] = 2);
      if (H[q] >= 0 || use[q]) continue;
      const [i, j] = ij(q);
      if ([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => use[id(i + a, j + b)] == 1))) H[q] = 1;
    }
    // Where the drive goes high or through the air the driver looks down: the floor there is a paved square.
    if (precision > 0) for (let q = 0; q < N; q++) if (H[q] < 0 && !use[q] && atD[q] < 34 && dist[q] >= 2 && (line[at[q]].y > 7 || line[at[q]].air)) H[q] = 1;
    const heightOf = (q) => (q < 0 ? 0 : max(0, H[q]));
    const solidUp = new Map(); // tile column -> the ground's top where it is not the cell's
    for (let q = 0; q < N; q++) {
      const h = H[q];
      if (h < 1) continue;
      const [i, j] = ij(q);
      const around = min(...DIR.map(([a, b]) => heightOf(id(i + a, j + b))));
      const col = (use[q] == 2 || (use[q] == 5 && S.open == 'park')) && !snow ? (dry ? SAND : GREEN) : dist[q] >= F || use[q] == 1 ? (use[q] == 5 && S.open == 'bay' && !snow ? SAND : walkC) : streetC;
      const inside = use[q] == 1; // only a wall's foot is seen of it
      for (let y = min(h - 1, around); y < h; y++) {
        if (inside && y == h - 1 && around >= h) continue;
        const p = { id: I.Block, x: 4 * i, y, z: 4 * j, rot: 0, axis: 0, color: y == h - 1 ? col : wallC };
        if (low[q] < 999 || dist[q] < 3 ? worldTiles(p).some((t) => T.occ.has(K(...t)) || c.driven.has(K(...t))) : false) continue;
        ground.push(p);
      }
    }
    // Beside road that lies on the floor: a pavement a layer high with a strip of open floor before it.
    for (let q = 0; q < N; q++) {
      if (H[q] != 0 || dist[q] >= F || use[q] == 5) continue;
      const [i, j] = ij(q);
      if (!DIR.some(([a, b]) => H[id(i + a, j + b)] == 1 && dist[id(i + a, j + b)] >= F)) continue;
      let best = null;
      for (const dx of [0, 1, -1, 2, -2]) for (const dz of [0, 1, -1, 2, -2]) {
        const m = abs(dx) + abs(dz);
        if (m > 3 || (best && m >= best.m)) continue;
        const p = { id: I.Block, x: 4 * i + dx, y: 0, z: 4 * j + dz, rot: 0, axis: 0, color: walkC };
        if (worldTiles(p).every(([x, y, z]) => roadDist(x, z) >= 2 && !blockedGround(K(x, y, z)) && !blockedGround(K(x, y + 1, z)))) best = { m, p };
      }
      if (best) {
        ground.push(best.p);
        for (const [x, , z] of worldTiles(best.p)) solidUp.set(K2(x, z), 1);
      }
    }
    // The walls of the terraces, where the driver sees them: a coping, buttresses, dark openings.
    const faces = [];
    if (precision > 0) for (let q = 0; q < N; q++) {
      if (H[q] < 2) continue;
      const [i, j] = ij(q);
      for (let s = 0; s < 4; s++) {
        const [a, b] = DIR[s], e = id(i + a, j + b), g = heightOf(e), drop = H[q] - g;
        if (drop < 2 || (e >= 0 && use[e] == 1) || (e >= 0 && low[e] < 999 && low[e] > g + 1 && drop < 3)) continue;
        const x = 4 * i + 2 * a, z = 4 * j + 2 * b;
        if (!view.some((p) => (p.x - x) * a + (p.z - z) * b > 1 && hypot(p.x - x, p.z - z) < 60)) continue;
        const k = kit(turnPart);
        k.side(s, 4 * i - 2, 4 * j - 2, 4 * i + 2, 4 * j + 2, 0, () => {
          k.shelf(WHITE, 0, H[q]);
          for (let v = H[q] - 4; v > g - 4; v -= 4) k.fin(wallC, 0, max(v, g));
          for (let v = H[q] - 5; v >= g; v -= 5) k.plate(GREY, 1, v), k.plate(GREY, 2, v);
        });
        for (const p of k.parts) if (!worldTiles(p).some(([x, y, z]) => y < 0 || blockedObj(K(x, y, z)))) faces.push(p);
      }
    }
    lay('terrace', faces);
    // Water lies on its cell a little under the street; with stock blocks alone the cell itself is blue.
    const wet = [];
    for (const q of water) {
      const [i, j] = ij(q), p = c.WATER == null || stock ? { id: I.Block, x: 4 * i, y: H[q] - (H[q] > 0 ? 1 : 0), z: 4 * j, rot: 0, axis: 0, color: NAVY } : { id: c.WATER, x: 4 * i, y: H[q], z: 4 * j, rot: 0, axis: 0, color: 0 };
      if (!worldTiles(p).some(([x, y, z]) => T.occ.has(K(x, y, z)) || c.driven.has(K(x, y, z)))) wet.push(p);
    }
    if (c.WATER == null || stock) for (const p of wet) {
      const n = ground.findIndex((g) => g.x == p.x && g.y == p.y && g.z == p.z);
      if (n >= 0) ground.splice(n, 1);
    }
    lay('ground', ground);
    if (c.rims) for (let q = 0; q < N; q++) if (rim[q] == 1 && H[q] > 0 && dist[q] >= F) c.rims.push({ x: 4 * ij(q)[0], z: 4 * ij(q)[1], h: H[q], color: ground.find((p) => p.x == 4 * ij(q)[0] && p.z == 4 * ij(q)[1] && p.y == H[q] - 1)?.color ?? walkC });
    if (wet.length) lay('water', wet);
    const isWet = new Set(water);
    const topAt = (x, z) => solidUp.get(K2(x, z)) ?? heightOf(cell(x, z));
    // Side streets: a crossing painted across their mouth, and the far end left open to the towers behind.
    const zebra = [];
    for (const { q, k } of crossings) {
      const [i, j] = ij(q), [a, b] = DIR[k];
      if (H[q] < 1 || dry) continue;
      for (let n = 0; n < 2; n++) for (const [ci, cj, on] of [[i, j, true], [i + a, j + b, false]]) {
        const e = id(ci, cj);
        if (H[e] != H[q] || (!on && low[e] < 999)) continue;
        const z = kit(turnPart);
        z.at(k, 4 * ci, H[q], 4 * cj, () => z.p('BlockBridge', WHITE, 1, 4, 0, 0, n * 2 - 2));
        if (!z.parts.some((p) => worldTiles(p).some(([x, y, w]) => T.occ.has(K(x, y, w)) || c.driven.has(K(x, y, w))))) zebra.push(...z.parts);
      }
    }
    lay('crossing', zebra);
    // What carries road over the ground: its own shape in blocks right under the deck, and piers.
    carry();
    function carry() {
      const A = root.TM_AUTODECO, ps = [], seen = new Set(), feet = new Set();
      const free = (p) => worldTiles(p).every(([x, y, z]) => {
        const k = K(x, y, z), col = T.roadCols.get(K2(x, z));
        return y >= 0 && !T.occ.has(k) && !c.driven.has(k) && ![1, 2, 3].some((d) => T.occ.has(K(x, y - d, z))) && !(col && y > col[0]) && !(c.corridor.has(k) && !(col && y == col[0] - 1));
      });
      for (const part of c.track ?? T.parts) {
        if ((part.axis || 0) || (part.rot || 0) % 1) continue;
        for (const [b, ox, dy, oz, rr] of A.twins[part.id] ?? []) {
          const p = turnPart({ id: b, x: part.x + ox, y: part.y + dy, z: part.z + oz, rot: rr, axis: 0, color: deckC }, part.rot || 0, part.x, part.z);
          const g = max(0, H[cell(p.x, p.z)] ?? 0), key = [p.x, p.y, p.z].join();
          if (seen.has(key) || p.y < g || (b == I.Block && p.y < g)) continue;
          if (b == I.Block ? !free(p) : worldTiles(p).some(([x, y, z]) => [1, 2, 3].some((d) => T.occ.has(K(x, y - d, z)) && !T.occ.has(K(x, y + 1, z))))) continue;
          seen.add(key), ps.push(p);
          const foot = K2(p.x, p.z), up = p.y - g;
          if (up < 1 || feet.has(foot)) continue;
          feet.add(foot);
          // Low: filled. High: a pier every 16 tiles.
          if (up <= 2) for (let y = g; y < p.y; y++) {
            const q = { id: I.Block, x: p.x, y, z: p.z, rot: 0, axis: 0, color: deckC };
            free(q) && ps.push(q);
          } else if ((((p.x + p.z) % 16) + 16) % 16 < 4) {
            const col = [];
            for (let y = p.y - 4; y > g - 4; y -= 4) for (const e of [0, 1]) col.push({ id: I.BlockBridge, x: p.x, y: max(y, g) + 2, z: p.z - e, rot: 0, axis: 4, color: deckC }, { id: I.BlockBridge, x: p.x + 1 - 2 * e, y: max(y, g) + 2, z: p.z, rot: 1, axis: 2, color: deckC });
            if (col.every(free)) ps.push(...col);
          }
        }
      }
      lay('piers', ps);
    }

    if (RAIL) {
      const { cells, ax, i, j, y } = RAIL, k = kit(turnPart), [body, stripe] = S.rail, c = snow ? WHITE : GREY, way = ax ? -1 : 1;
      const spots = cells.map(([v, q]) => [v * way, q]).sort((a, b) => a[0] - b[0]), first = spots[0][0], last = spots.at(-1)[0];
      k.at(ax ? 1 : 0, 4 * i, 0, 4 * j, () => {
        let since = 9;
        for (const [v, q] of spots) {
          k.p('Block', c, 0, 0, 4 * v, y, 0);
          for (const z of [-2, 2]) k.p('BlockBridge', WHITE, 1, 0, 4 * v, y + 1, z);
          if (++since > 2 && dist[q] >= 3) {
            since = 0;
            for (const z of [-1, 1]) for (let h = max(0, H[q]); h < y; h++) k.p('BlockBridgeIntersectionCross', c, 0, 0, 4 * v, h, z);
          }
        }
        // the train, its nose over the street
        const nose = 1;
        for (let car = 0; car < 3; car++) {
          const a = nose - 3 * car - 2;
          if (a - 1 < first) break;
          const x0 = 4 * a - 5, x1 = 4 * a + 6;
          for (let h = 2; h < 6; h++) for (const x of [4 * a - 3, 4 * a, 4 * a + 4]) k.p('Block', h == 5 ? c : body, 0, 0, x, y + h - 1, 0);
          for (const e of [0, 2]) k.side(e, x0, -2, x1 + 1, 2, 0, () => (k.line(NAVY, 12, y + 3), k.line(stripe, 12, y + 2)));
          if (!car) k.side(1, x0, -2, x1, 2, 0, () => k.line(NAVY, 4, y + 3));
        }
        // the station: a roof on posts over the line at the side of the street
        if (last > 5) {
          for (let v = 4; v <= min(last, 8); v++) {
            k.p('Block', stripe, 0, 0, 4 * v, y + 7, 0);
            if (v % 2 == 0) for (const z of [-2, 2]) for (let h = y + 2; h < y + 7; h++) k.p('PillarMiddle', 2, 0, 0, 4 * v, h, z);
          }
          k.p('BlockBridge', WHITE, 1, 2, 14, y + 8, -2), k.p('BlockBridge', WHITE, 1, 2, 14, y + 8, 1);
        }
      });
      const ps = k.parts.filter((p) => !worldTiles(p).some(([x, h, z]) => h < 0 || blockedObj(K(x, h, z))));
      lay('railway', ps, 4 * i, 4 * j, 'crosses the street on piers');
    }

    // ---- the houses ----
    tell(0.65, 'the houses');
    // Drawn first, counted, then made plainer from the least seen on until the whole city keeps to its budget.
    for (const [n, L] of lots.entries()) {
      const x0 = 4 * L.i - 2, z0 = 4 * L.j - 2, x1 = x0 + 4 * L.n, z1 = z0 + 4 * L.m;
      const open = [], fine = [];
      L.near = 999;
      for (let s = 0; s < 4; s++) {
        const [a, b] = DIR[(L.k + s) % 4];
        let from = Infinity;
        for (let i = L.i - 1; i <= L.i + L.n; i++) for (let j = L.j - 1; j <= L.j + L.m; j++) {
          const on = a ? i == (a > 0 ? L.i + L.n : L.i - 1) && j >= L.j && j < L.j + L.m : j == (b > 0 ? L.j + L.m : L.j - 1) && i >= L.i && i < L.i + L.n;
          if (!on) continue;
          const q = id(i, j);
          from = min(from, q >= 0 && use[q] == 1 ? max(0, top[q] - L.y) : 0);
        }
        open.push(from);
        // Seen from the drive at all, and from how near.
        const mx = (x0 + x1) / 2 + (a * (x1 - x0)) / 2, mz = (z0 + z1) / 2 + (b * (z1 - z0)) / 2;
        let near = 999;
        for (const p of view) {
          const dx = p.x - mx, dz = p.z - mz, d = hypot(dx, dz);
          if (d < near && (dx * a + dz * b) / (d || 1) > 0.12) near = d;
        }
        L.near = min(L.near, near);
        fine.push(near > 150 ? -1 : s == 0 && (L.front || L.base) ? 2 : near < 40 ? 1 : 0);
      }
      // On a map high over the floor nobody sees the lowest storeys.
      const eye = floor(line[at[id(L.i, L.j)]]?.y ?? 0);
      Object.assign(L, { x0, z0, x1, z1, open, fine, seenFrom: L.front ? 0 : max(0, eye - 14 - L.y), seed: r.int(1, 1e9), order: n });
      draw(L);
    }
    function draw(L) {
      const k = kit(turnPart), turned = L.k % 2;
      k.at(L.k, L.k == 1 || L.k == 2 ? L.x1 : L.x0, L.y, L.k < 2 ? L.z1 : L.z0, () =>
        house(k, { w: 4 * (turned ? L.m : L.n), d: 4 * (turned ? L.n : L.m), h: L.h, t: L.t, open: L.open, fine: L.fine, base: L.front || L.base, blade: L.blade, seenFrom: L.seenFrom }, S, dice(L.seed), snow));
      L.parts = k.parts.filter((p) => !worldTiles(p).some(([x, y, z]) => y < 0 || c.driven.has(K(x, y, z)) || c.corridor.has(K(x, y, z)) || T.occ.has(K(x, y, z))));
    }
    const all = () => spent + lots.reduce((a, L) => a + L.parts.length, 0) + 60 + len * (stock ? 1.6 : S.trees?.[0] == 'clipped' ? 1.1 : 0.8) * (precision > 0 ? 1 : 0.6),
      rank = [...lots].sort((a, b) => (a.front ? 1 : 0) - (b.front ? 1 : 0) || b.near - a.near);
    let sum = all();
    const last = (part) => (L) => !L.front && L.order > lots.length * part && [];
    for (const step of [
      (L) => !L.front && L.fine.map((v) => min(v, 0)),
      last(0.8),
      (L) => L.front && L.fine.map((v, n) => (n ? min(v, 0) : v)),
      last(0.65),
      (L) => L.front && L.near > 14 && L.fine.map((v, n) => min(v, n ? 0 : 1)),
      last(0.5),
      (L) => L.front && L.fine.map((v, n) => min(v, n ? 0 : 1)),
      (L) => !L.front && L.near > 45 && [],
      (L) => L.front && L.fine.map((v) => min(v, 0)),
      (L) => !L.front && [],
    ])
      for (const L of rank) {
        if (sum <= BUDGET) break;
        const to = step(L);
        if (!to || !L.parts.length) continue;
        const was = L.parts.length;
        to.length ? ((L.fine = to), draw(L)) : (L.parts = []);
        sum += L.parts.length - was;
      }
    for (const L of lots) lay('house', L.parts, (L.x0 + L.x1) / 2, (L.z0 + L.z1) / 2, L.front ? 'in the row along the street' : 'closes the view behind the street');

    // ---- the street ----
    tell(0.88, 'lamps, trees and signs');
    const things = new Set(); // tiles
    const standing = (ps, room = 0) => {
      const ts = ps.flatMap((p) => worldTiles(p));
      if (ts.some(([x, y, z]) => y < 0 || blockedObj(K(x, y, z)) || taken.has(K(x, y, z)) || things.has(K2(x, z)))) return false;
      for (const [x, , z] of ts) for (let a = -room; a <= room; a++) for (let b = -room; b <= room; b++) things.add(K2(x + a, z + b));
      return true;
    };
    // Over the road, where it runs straight and level.
    let lastOver = 10, lastSpan = -99, overNo = 0, gated = false, grandAt = -999;
    const GRAND = ['arch', 'towerBridge', 'portal', 'rialto', 'torii'];
    for (let n = 8; n < line.length - 8; n++) {
      const p = line[n];
      if (p.s - lastOver < (S.over.length > 2 ? 28 : 46) || p.air || abs(p.s - railAt) < 22) continue;
      const ax = abs(p.hx) > 0.995, az = abs(p.hz) > 0.995;
      if (!ax && !az) continue;
      const a = line[n - 7], b = line[n + 7];
      if (abs(a.y - b.y) > 0.3 || abs(ax ? a.z - b.z : a.x - b.x) > 0.4) continue;
      if (!S.over.length) break;
      let kind = S.over[overNo % S.over.length];
      if (S.gate && !gated && overNo == 1) kind = S.gate;
      // An arch or a bridge with towers is one of its kind, but for a second far on.
      if (GRAND.includes(kind) && p.s - grandAt < 260) kind = 'footbridge';
      if (kind == 'footbridge' && (p.s - lastSpan < 110 || S.canal)) {
        kind = S.over.find((e) => e != 'footbridge' && !GRAND.includes(e));
        if (!kind) continue;
      }
      if (kind != 'wires' && kind != 'signals' && hides(p, kind == 'footbridge' || kind == 'signs' ? 11 : 16)) continue;
      if (kind == 'footbridge' && c.no?.has('bridge')) continue;
      // the road's middle and half its width there
      const X = floor(p.x), Z = floor(p.z), y = floor(p.y + 0.05);
      let u = 0, v = 0;
      const isRoad = (d) => T.roadCols.has(ax ? K2(X, Z + d) : K2(X + d, Z));
      while (u < 9 && isRoad(u + 1)) u++;
      while (v < 9 && isRoad(-v - 1)) v++;
      const half = ceil((u + v + 1) / 2), midC = (ax ? Z : X) + round((u - v + 1) / 2);
      const x = ax ? X : midC, z = ax ? midC : Z;
      for (const dy of [0]) {
        const g = topAt(ax ? x : x + half + 3, ax ? z + half + 3 : z), g2 = topAt(ax ? x : x - half - 3, ax ? z - half - 3 : z);
        if (abs(g - g2) > 1 || y - g > 3) break;
        const k = kit(turnPart), foot = min(g, g2);
        const B = half + 2, H1 = y - foot + 6, arms = [B + 4, B + 4], ends = [0, 0];
        if (kind == 'footbridge') {
          // on to the next wall at each side
          for (const [n1, w] of [[0, -1], [1, 1]]) for (let e = B + 2; e < B + 13; e++) if ([0, 1].every((v) => taken.has(ax ? K(x, foot + H1 + v, z - w * e - (w > 0 ? 1 : 0)) : K(x + w * e - (w < 0 ? 1 : 0), foot + H1 + v, z)))) {
            (arms[n1] = e), (ends[n1] = 1);
            break;
          }
          if (!ends[0] && !ends[1]) break;
        }
        k.at(ax ? 1 : 0, x, foot, z, () => OVER[kind](k, B, H1, r, S, snow, ...arms, ...ends));
        let ps = k.parts;
        if (ps.some((q) => worldTiles(q).some(([a, b, e]) => b < 0 || blockedObj(K(a, b, e))))) break;
        const clash = ps.filter((q) => worldTiles(q).some(([a, b, e]) => taken.has(K(a, b, e))));
        if (clash.length > ps.length * 0.6) break;
        if (clash.length) ps = ps.filter((q) => !worldTiles(q).every(([a, b, e]) => taken.has(K(a, b, e))));
        for (const q of ps) for (const [a, , e] of worldTiles(q)) things.add(K2(a, e));
        lay(kind, ps, x, z, 'over the street');
        if (kind == S.gate) gated = true;
        if (GRAND.includes(kind)) grandAt = p.s;
        if (kind == 'footbridge') lastSpan = p.s;
        (lastOver = p.s), overNo++;
        break;
      }
    }
    // Trees and things along both kerbs.
    const tree = (what, x, y, z) => {
      let ps;
      const leaf = snow ? 2 : what == 'blossom' ? PURPLE : dry ? 3 : 1;
      const model = what == 'blossom' ? 'Tree' : what;
      if (what == 'clipped') {
        // a small square crown on a thin stem
        ps = [0, 1].map((h) => ({ id: I.PillarMiddle, x: 0, y: h, z: 0, rot: 0, axis: 0, color: SAND }));
        for (const h of [2, 3]) ps.push({ id: I.BlockBridgeIntersectionCross, x: 0, y: h, z: 0, rot: 0, axis: 0, color: snow ? WHITE : GREEN });
      } else if (stock) ps = root.TM.autodecoNature?.make(model, snow ? WHITE : what == 'blossom' ? PURPLE : GREEN, r) ?? [];
      else ps = c.one(model, leaf).map((p) => ({ ...p, rot: r.int(0, 3) }));
      return c.move(ps, x, y, z);
    };
    for (const [n, q] of green.entries()) {
      if (n % 2 || !S.trees) continue;
      const [i, j] = ij(q), ps = tree(S.trees[0], 4 * i + r.int(-1, 0), H[q], 4 * j + r.int(-1, 0));
      if (ps.length && standing(ps)) lay('tree', ps, 4 * i, 4 * j, 'on a small green');
    }
    for (const q of S.open == 'park' ? park : []) {
      if (!r.chance(0.55) || !S.trees) continue;
      const [i, j] = ij(q), ps = tree(r.chance(0.3) ? 'TreeBig' : S.trees[0], 4 * i + r.int(-1, 1), H[q], 4 * j + r.int(-1, 1));
      if (ps.length && standing(ps)) lay('tree', ps, 4 * i, 4 * j, 'in the park');
    }
    if (S.open == 'bay') {
      const far = water.filter((q) => dist[q] > 12);
      for (let n = 0, m = 0; n < 60 && m < 5 && far.length && !c.no?.has('boat'); n++) {
        const q = r.pick(far), [i, j] = ij(q), k = kit(turnPart);
        k.at(r.int(0, 3), 4 * i, H[q], 4 * j, () => BOATS[S.boat ?? 'sail'](k, r));
        if (standing(k.parts.map((p) => ({ ...p, y: p.y + 1 })), 2)) lay('boat', k.parts, 4 * i, 4 * j, 'on the water'), m++;
      }
    }
    if (S.canal) {
      // Bridges from the street to the houses beyond, and boats between them close to the road.
      const wetCell = new Set(water), kind = [['bridge', 44], ['boat', 11]];
      for (const [what, every] of kind) {
        if (c.no?.has(what)) continue;
        let next = what == 'bridge' ? 22 : 6;
        for (const p of line) {
          const h = hypot(p.hx, p.hz);
          if (p.s < next || h < 0.7) continue;
          const side = canalSide(p.s) ? 1 : -1, nx = (-p.hz / h) * side, nz = (p.hx / h) * side, ax = abs(nx) > abs(nz);
          if (max(abs(nx), abs(nz)) < 0.9 && what == 'bridge') continue;
          let a = -1, b = -1;
          for (let off = 3; off < 24; off++) {
            const q = cell(p.x + nx * off, p.z + nz * off);
            if (q >= 0 && wetCell.has(q)) a < 0 && (a = off), (b = off);
            else if (a >= 0) break;
          }
          if (a < 0 || b - a < 6) continue;
          const q = cell(p.x + nx * (a + 2), p.z + nz * (a + 2)), k = kit(turnPart), [i, j] = ij(q);
          if (what == 'bridge') {
            // from its first to its last wet cell
            const di = ax ? (nx > 0 ? 1 : -1) : 0, dj = ax ? 0 : nz > 0 ? 1 : -1;
            let e = 0, n = 0;
            while (wetCell.has(id(i + di * (e - 1), j + dj * (e - 1)))) e--;
            while (wetCell.has(id(i + di * (e + n), j + dj * (e + n)))) n++;
            if (n < 2 || n > 6) continue;
            k.at(ax ? (nx > 0 ? 0 : 2) : nz > 0 ? 3 : 1, 4 * (i + di * e), max(0, H[q] - 1), 4 * (j + dj * e), () => archBridge(k, 4 * n, S));
          }
          else {
            const off = a + 2 + r.int(0, max(0, min(5, b - a - 5)));
            k.at(ax ? 1 : 0, round(p.x + nx * off), H[q], round(p.z + nz * off), () => BOATS[S.boat](k, r, S));
          }
          const up = k.parts.map((e) => ({ ...e, y: e.y + (what == 'boat' ? 1 : 2) }));
          // The far end of a bridge may run in under a balcony.
          if (what == 'bridge') {
            const ts = up.flatMap((e) => worldTiles(e));
            if (ts.some(([x, y, z]) => y < 0 || blockedObj(K(x, y, z)) || things.has(K2(x, z))) || ts.filter(([x, y, z]) => taken.has(K(x, y, z))).length > ts.length * 0.4) continue;
            for (const [x, , z] of ts) things.add(K2(x, z));
          }
          if (what == 'bridge' || standing(up, 1)) lay(what == 'bridge' ? 'canal bridge' : 'boat', k.parts, 4 * i, 4 * j, 'on the canal'), (next = p.s + every + r.int(0, 5));
        }
      }
    }
    let kerbNo = 0, treeNo = 0;
    for (const side of [-1, 1]) {
      let next = 6 + (side > 0 ? 4 : 0), nextTree = 3;
      for (const p of line) {
        const h = hypot(p.hx, p.hz);
        if (h < 0.7) continue;
        const nx = (-p.hz / h) * side, nz = (p.hx / h) * side;
        const spot = (reach) => {
          for (let off = 3; off < 28; off++) {
            const x = round(p.x + nx * off), z = round(p.z + nz * off);
            if (roadDist(x, z) >= reach) return [x, z, topAt(x, z), abs(nx) > abs(nz) ? (nx > 0 ? 3 : 1) : nz > 0 ? 2 : 0];
          }
          return null;
        };
        if (p.s >= next && S.kerb.length && precision > 0) {
          const kind = S.kerb[kerbNo % S.kerb.length], q = spot(kind == 'lamp' || kind == 'pole' ? 2 : 3);
          if (q && abs(q[2] - p.y) < 2.5) {
            const k = kit(turnPart);
            k.at(q[3], q[0], q[2], q[1], () => KERB[kind](k, r, S, snow));
            if (k.parts.length && standing(k.parts, 1)) lay(kind, k.parts, q[0], q[1], 'at the kerb'), kerbNo++, (next = p.s + 6.5);
            else kerbNo++;
          }
        }
        if (S.trees && p.s >= nextTree) {
          const q = spot(S.trees[0] == 'clipped' ? 4 : 3);
          if (q && abs(q[2] - p.y) < 2.5) {
            const ps = tree(S.trees[0], q[0], q[2], q[1]);
            if (ps.length && standing(ps, 1)) lay('tree', ps, q[0], q[1], 'along the pavement'), (nextTree = p.s + S.trees[1] * (precision > 0 ? 1 : 2)), treeNo++;
          }
        }
      }
    }
    // The same block twice in one place: the engine keeps the first, so only that one is looked at here.
    const once = new Set();
    // Nothing in the two layers over a road, whatever laid it.
    const over = new Set();
    for (const p of T.parts) if (!(p.axis | 0) && root.TM.autodeco.engine.isRoad(p.id)) for (const [x, y, z] of worldTiles(p)) over.add(K(x, y + 1, z)), over.add(K(x, y + 2, z));
    for (const p of T.parts) for (const t of worldTiles(p)) over.delete(K(...t));
    for (const d of done) if (d.parts.some((p) => worldTiles(p).some((t) => over.has(K(...t))))) d.parts = d.parts.filter((p) => !worldTiles(p).some((t) => over.has(K(...t))));
    for (const d of done) d.parts = d.parts.filter((p) => ((n) => !once.has(n) && once.add(n))([p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join()));
    // Two colours left in one plane where neighbours meet: the smaller part takes the other's.
    const B = root.TM.autodecoBuilds, whole = done.flatMap((d) => d.parts);
    // Only round the places where two colours meet can anything change after the first look.
    const met0 = B.flicker(whole), CK = (p, a = 0, b = 0) => (floor(p.x / 8) + a) * 4096 + floor(p.z / 8) + b, by8 = new Set();
    for (const { parts } of met0) for (const p of parts) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) by8.add(CK(p, a, b));
    const part = whole.filter((p) => by8.has(CK(p)));
    if (met0.length) B.calm(part);
    // Where they keep swapping, all that touch in the plane get the first one's colour.
    const to = new Map(), head = (p) => {
      while (to.has(p)) p = to.get(p);
      return p;
    };
    for (let n = 0; n < 12 && met0.length; n++) {
      const left = B.flicker(part);
      if (!left.length) break;
      const met = new Set();
      for (const { parts } of left) {
        const [a, b] = parts.map(head);
        if (a != b) to.set(b, a);
        for (const p of parts) met.add(p);
      }
      for (const p of [...met, ...to.keys()]) p.color = head(p).color;
    }
    const loose = hanging(whole, c.track ?? T.parts, worldTiles);
    for (const d of done) {
      d.parts = d.parts.filter((p) => !loose.has(p));
      if (!d.parts.length) continue;
      c.add(d.parts);
      if (d.x !== undefined) placed.push({ name: d.kind, x: round(d.x), z: round(d.z), why: d.why });
    }
    c.progress?.(1);
    // What stands there, for the lines under the box (tm_autodeco_prompt.js).
    root.TM.autodecoCity.last = { name: S.name, kinds: new Set(done.filter((d) => d.parts.length).map((d) => d.kind)), signs: S.blades > 0 || done.some((d) => d.parts.length && (d.kind == 'signs' || d.kind == 'banner')), style: S };
    const story = { name: S.name + (snow ? ' in the snow' : dry && !S.sand ? ' in the desert' : ''), city: true };
    const by = {};
    for (const d of done) by[d.kind] = (by[d.kind] ?? 0) + d.parts.length;
    return { story, stats: { by, budget: round(BUDGET), parts: spent, lots: lots.length, front: lots.filter((L) => L.front).length, fine: [0, 1, 2].map((v) => lots.filter((L) => L.front && L.fine[0] == v).length), towers: lots.filter((L) => !L.front && L.parts.length).length }, groups: () => [], marks, done };
  }

  // ==== a city for one part of the drive ============================================================================
  // list: wish.cities, [{from, to, city, no}] in parts of the drive. c: what plan() gets. Each is laid along its own stretch of
  // the road, to where another stretch is nearer or DEPTH tiles away. Gives {has(x, z): whether the column is the city's, parts,
  // things: a number for each part, placed, built: [{city, name, kinds, signs, style, rows, share}]}. Nothing else may stand in its columns.
  const DEPTH = 30,
    SHORT = 64; // tiles of road: under that there is no room for streets, only for rows of houses
  function quarters(c, list) {
    const { S: line, K, K2, T, worldTiles } = c,
      n = line.length,
      at = new Map(), // cell -> [how far from the drive, the nearest point of it]
      CK = (x, z) => (floor((x + 2) / 4) + 4096) * 16384 + floor((z + 2) / 4) + 4096;
    line.forEach((p, i) => {
      if (i % 2 && i < n - 1) return;
      const a = floor((p.x + 2) / 4), b = floor((p.z + 2) / 4), R = ceil(DEPTH / 4);
      for (let x = a - R; x <= a + R; x++) for (let z = b - R; z <= b + R; z++) {
        const d = hypot(4 * x - p.x, 4 * z - p.z), k = CK(4 * x, 4 * z), was = at.get(k);
        if (d <= DEPTH && !(was?.[0] <= d)) at.set(k, [d, i]);
      }
    });
    // Whose each cell is. A piece of road goes with its middle, whole; where two parts have road over one another the land has it.
    const own = new Map(), roads = (c.track ?? T.parts).filter((p) => root.TM.autodeco.engine.isRoad(p.id)), byRoad = new Map(), partOf = new Map();
    const spans = list.map((e) => [round(e.from * (n - 1)), round(e.to * (n - 1))]),
      which = (i) => spans.findIndex(([a, b]) => i >= a && (i < b || (b == n - 1 && i == b)));
    for (const [k, [, i]] of at) own.set(k, which(i));
    for (const p of roads) {
      const ts = worldTiles(p);
      let x = 0, z = 0, y = 0;
      for (const t of ts) (x += t[0] / ts.length), (y += t[1] / ts.length), (z += t[2] / ts.length);
      let best = 0, least = 1e9;
      for (let i = 0; i < n; i++) {
        const d = hypot(line[i].x - x, line[i].z - z) + 2 * abs(line[i].y - y);
        if (d < least) (least = d), (best = i);
      }
      const o = least < DEPTH ? which(best) : -1;
      partOf.set(p, o);
      for (const [a, , b] of ts) {
        const k = CK(a, b);
        byRoad.set(k, byRoad.has(k) && byRoad.get(k) != o ? -1 : o);
      }
    }
    for (const [k, o] of byRoad) own.set(k, o);
    const has = (x, z) => (own.get(CK(x, z)) ?? -1) >= 0;
    const rims = [],
      out = { has, parts: [], things: [], placed: [], built: [] };
    // The land keeps a tile or three off what it does not know: the outer gardens go on to it, so that no bare floor lies between.
    // land: the finished parts of it.
    out.seal = (land) => {
      const high = new Map(), more = new Set(), ps = [];
      const dyed = new Map(); // the colours in the lowest layer: two of them never share a tile
      for (const p of land) for (const [x, y, z] of worldTiles(p)) high.set(K2(x, z), max(high.get(K2(x, z)) ?? 0, y + 1)), y || dyed.set(K2(x, z), p.color);
      for (const p of out.parts) if (p.y <= 0) for (const [x, y, z] of worldTiles(p)) y || dyed.set(K2(x, z), p.color);
      for (const e of rims) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (own.get(CK(e.x + 4 * a, e.z + 4 * b)) >= 0) continue;
        for (let far = 3; far > 0; far--) {
          const p = { id: root.TM_AUTODECO.stock.Block, x: e.x + a * far, y: 0, z: e.z + b * far, rot: 0, axis: 0, color: e.color },
            all = worldTiles(p),
            fresh = all.filter(([x, , z]) => !has(x, z));
          if (all.some(([x, , z]) => (dyed.get(K2(x, z)) ?? p.color) != p.color)) continue;
          // (Into a hill it may go, not into what lies as low as it does.)
          if (!fresh.length || !fresh.some(([x, , z]) => !high.has(K2(x, z)) && !more.has(K2(x, z))) || fresh.some(([x, y, z]) => (high.get(K2(x, z)) ?? 9) < 3 || c.roadDist(x, z) < 3 || T.occ.has(K(x, y, z)) || c.driven.has(K(x, y, z)))) continue;
          for (const [x, , z] of fresh) more.add(K2(x, z)), dyed.set(K2(x, z), p.color);
          ps.push(p);
          break;
        }
      }
      for (const p of ps) out.parts.push(p), out.things.push(1);
    };
    list.forEach((e, m) => {
      const S = line.slice(spans[m][0], spans[m][1] + 1);
      if (S.length < 12) return void out.built.push({ ...e, share: 0 });
      const mine = (x, z) => own.get(CK(x, z)) === m,
        len = S.at(-1).s - S[0].s,
        shut = (k) => !mine(floor(k / 67108864) - 4096, (floor(k / 8192) % 8192) - 4096);
      let things = out.things.at(-1) ?? 0;
      plan({
        ...c, S, city: e.city, themeName: e.theme ?? c.themeName, rows: len < SHORT, no: e.no, free: mine, track: roads.filter((p) => partOf.get(p) == m), placed: out.placed, rims,
        blockedObj: (k) => shut(k) || c.blockedObj(k), blockedGround: (k) => shut(k) || c.blockedGround(k),
        add: (ps) => {
          things++;
          for (const p of ps) if (worldTiles(p).every(([x, , z]) => mine(x, z))) out.parts.push(p), out.things.push(things);
        },
      });
      const last = root.TM.autodecoCity.last;
      out.built.push({ ...e, ...last, name: e.name, plan: last.name, rows: len < SHORT, len: round(len), share: 1 });
    });
    return out;
  }

  root.TM.autodecoCity = { quarters, STYLES, IS, CALLED, without, LANDMARKS, OVER, KERB, SKINS, ROOFS, kit, house, plan, names };
})();
