// Auto deco's director: it reads the way a track is driven and writes the script of the whole drive. It places nothing.
// Loaded before tm_autodeco_land.js, which asks it for the script and has land, woods, roadside, paint and animals follow it.
//
// People who build a good map decide for each second what the driver is in and what he is heading for. So does this:
// 1. The route is read (survey): walls of the road itself, how wide it is, room beside it, road over it, crests, how much
//    of the road ahead is in view. Road far from the way driven (a sign in the sky, a name) is no ground and no obstacle.
// 2. It is cut into moments of 12 to 50 tiles (cut): a pipe, a bend, a straight, a jump... A longer one is split where
//    its height, its room or its width changes, at a crest or a checkpoint, else by its length.
// 3. Landmarks (landmarks): one main thing for each 300 to 500 tiles. A spot only counts when the line from the driver's
//    eye to the top third of the thing is free, the thing is big enough to read, and that in three stretches at least.
//    Which story the map tells is drawn after that, among those whose main thing has such a spot.
// 4. Passages (chains): two to four gates or arches 25 to 45 tiles apart, each seen through the one before, then a rest.
// 5. The road's big pieces (shapes): every pipe, wall ride and loop is something in the place (a dam, a glacier cave, an
//    aqueduct) and has something to see from inside.
// 6. Goals (goals): what the eye goes to in each moment. The landmark, the next gate, the road below, or a small thing of
//    its own at the end of the view.
// 7. Sides (sides): how high the land stands left and right, by what the moment is to feel like. Never closed for more
//    than 45 tiles without a view, and never over a line of sight that something was placed for (cap).
// 8. A budget for each moment, the least worthy orders dropped first (budget).
// Tracks high over the ground, in the sky, tiny ones and stretches with no room beside the road have rules of their own.
//
// The orders are built by tm_autodeco_sets.js. All dice are its own, from one seed: the same seed gives the same script, and
// blocks of ours or the road's colour on or off change nothing in it.
(function (root) {
  'use strict';

  const { floor, ceil, round, abs, min, max, hypot, sqrt, atan2, PI } = Math;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
  const FRONT = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // where the front looks after k quarter turns, as in tm_autodeco_land.js
  const turnTo = (dx, dz) => (abs(dx) > abs(dz) ? (dx > 0 ? 0 : 2) : dz < 0 ? 1 : 3);
  const LONGEST = 50, // tiles: no moment is longer
    SHORTEST = 12,
    CLOSED = 45, // both sides closed for no more than this
    MOST = 45000, // parts on a map
    EYE = 1.05; // the driver's eye over the deck, in tiles

  function dice(seed) {
    let a = seed >>> 0 || 1;
    const r = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.int = (lo, hi) => lo + floor(r() * (hi - lo + 1));
    r.pick = (list) => list[floor(r() * list.length)];
    return r;
  }

  // ==== what there is to choose from ==================================================================================
  // Main things: [width, depth, height] they need at least, most: how large they get where there is room (and parts for it), how many parts, the places they belong to and the looks
  // they are built in. wild: not built by people, so it goes with every look. Forms are different things of one name.
  const MARKS = {
    keep: { size: [22, 22, 30], most: [28, 28, 44, 2400], parts: 2200, name: 'castle', at: ['castle', 'heights', 'canyon'], looks: ['castle', 'timber', 'alpine'] },
    tower: { size: [10, 10, 34], most: [16, 16, 46, 620], parts: 450, name: 'watch tower', at: ['castle', 'heights', 'forest', 'canyon', 'oasis'], looks: ['castle', 'timber', 'alpine', 'sandstone', 'wild', 'wildSand'] },
    church: { size: [14, 22, 28], most: [24, 34, 40, 1300], parts: 1100, name: 'church', at: ['village', 'quay', 'fields'], looks: ['timber', 'alpine', 'castle'] },
    pagoda: { size: [14, 14, 30], most: [26, 26, 42, 1600], parts: 900, name: 'pagoda', at: ['heights', 'village', 'forest'], looks: ['east'] },
    lighthouse: { size: [10, 10, 28], most: [24, 24, 46, 900], parts: 500, name: 'lighthouse', at: ['quay', 'shore'], looks: ['timber', 'alpine'], water: true },
    windmill: { size: [12, 12, 22], most: [30, 28, 42, 900], parts: 500, name: 'windmill', at: ['fields', 'heights', 'village'], looks: ['timber'] },
    pyramid: { size: [32, 32, 24], most: [44, 50, 34, 1700], parts: 1500, name: 'pyramid', at: ['ruins', 'dunes'], looks: ['sandstone'] },
    minaret: { size: [12, 12, 32], most: [18, 14, 40, 620], parts: 500, name: 'minaret', at: ['oasis', 'village', 'dunes'], looks: ['adobe'] },
    temple: { size: [18, 16, 18], most: [30, 28, 28, 1300], parts: 1100, name: 'temple', at: ['ruins', 'heights', 'forest'], looks: ['sandstone', 'east', 'marble', 'castle'], not: ['winter'] },
    rock: { size: [18, 18, 32], most: [26, 24, 46, 900], parts: 420, name: 'rock needle', at: ['canyon', 'heights', 'dunes', 'clearing', 'shore'], wild: true },
    'rock/arch': { size: [26, 14, 24], most: [38, 20, 34, 1000], parts: 620, name: 'natural arch', at: ['shore', 'canyon', 'dunes', 'clearing'], wild: true },
    'rock/table': { size: [26, 26, 24], most: [38, 38, 30, 1300], parts: 680, name: 'table rock', at: ['clearing', 'dunes', 'canyon', 'fields'], wild: true },
    'rock/twin': { size: [24, 14, 30], most: [34, 20, 42, 1000], parts: 600, name: 'pair of rock horns', at: ['heights', 'canyon', 'dunes', 'shore'], wild: true },
    'rock/spires': { size: [28, 18, 26], most: [40, 26, 38, 1200], parts: 650, name: 'fan of rock spires', at: ['canyon', 'heights', 'forest'], wild: true },
    tree: { size: [18, 18, 28], most: [24, 24, 38, 900], parts: 600, name: 'giant tree', at: ['forest', 'clearing', 'fields', 'oasis'], wild: true, not: ['winter', 'desert'] },
    glacier: { size: [26, 12, 26], most: [38, 16, 40, 900], parts: 500, name: 'frozen fall', at: ['canyon', 'heights', 'shore', 'forest'], wild: true, only: ['winter'] },
  };
  // The word a story has for its main thing (STORIES in tm_autodeco_land.js) -> ours.
  const MAIN = { castle: 'keep', church: 'church', lighthouse: 'lighthouse', windmill: 'windmill', pagoda: 'pagoda', pyramid: 'pyramid', tower: 'minaret' };
  const WILD = { meadow: ['tree', 'rock', 'rock/arch', 'rock/table'], autumn: ['tree', 'rock', 'rock/table', 'rock/arch'], winter: ['glacier', 'rock', 'rock/spires', 'rock/arch'], desert: ['rock/spires', 'rock/arch', 'rock/table', 'rock'] };
  const HOME = new Set(['village', 'quay', 'oasis']);
  const BUILT = new Set(['village', 'quay', 'oasis', 'castle', 'ruins']);

  // Wide things for the horizon.
  const SKYLINE = {
    longwall: { size: [60, 6, 14], parts: 900, name: 'long castle wall', looks: ['castle', 'sandstone', 'east'] },
    rooftops: { size: [52, 12, 12], parts: 1000, name: 'row of roofs on the ridge', looks: ['timber', 'alpine', 'adobe', 'east'] },
    cliffcity: { size: [48, 12, 24], parts: 1300, name: 'city in the cliff', looks: ['sandstone', 'adobe'] },
    ridge: { size: [64, 14, 18], parts: 1000, name: 'jagged ridge', looks: null },
    icewall: { size: [56, 12, 18], parts: 900, name: 'glacier front', looks: null, only: ['winter'] },
  };

  // The great one of a chain, by what the scene is about: people live there (town), it was built long ago (old), or neither
  // (any). Each chain of a map takes the next, from a place the dice give, so that not every goal is the same gate.
  const GREAT = {
    town: { castle: [['gate', 10], ['bridge', 5], ['gate', 10], ['canopy', 7]], timber: [['gate', 8], ['canopy', 7], ['bridge', 5]], alpine: [['gate', 8], ['bridge', 5], ['canopy', 7]], adobe: [['gate', 8], ['gallery', 20], ['arch', 4]] },
    old: { castle: [['gate', 10], ['ribs', 18], ['bridge', 5]], sandstone: [['ribs', 18], ['gate', 10], ['arch', 4]], marble: [['ribs', 18], ['arch', 4], ['gate', 8]], adobe: [['arch', 4], ['gate', 8], ['gallery', 20]] },
    any: { castle: [['bridge', 5], ['gate', 10], ['ribs', 18], ['canopy', 7]], timber: [['canopy', 7], ['gate', 8], ['bridge', 5]], alpine: [['canopy', 7], ['gate', 8], ['bridge', 5]] },
  };
  // What stands over the road one after the other, by look: the first is the great one where GREAT has none.
  const CHAINS = {
    castle: [['gate', 10], ['arch', 4], ['bridge', 5], ['ribs', 18]], timber: [['gate', 8], ['bridge', 5], ['canopy', 7], ['arch', 3]], alpine: [['gate', 8], ['canopy', 7], ['bridge', 5], ['arch', 3]],
    east: [['gate', 7], ['torii', 3], ['torii', 3], ['torii', 3]], sandstone: [['gate', 10], ['arch', 4], ['ribs', 18], ['arch', 3]], marble: [['arch', 4], ['ribs', 18], ['arch', 3], ['gate', 8]], adobe: [['gate', 8], ['arch', 3], ['gallery', 20], ['arch', 4]],
    ice: [['arch', 5], ['canopy', 7], ['arch', 4], ['canopy', 6]], // winter where nobody lives
    wild: [['arch', 5], ['canopy', 8], ['arch', 4], ['canopy', 6]], wildSand: [['arch', 5], ['ribs', 16], ['arch', 4], ['canopy', 6]],
  };
  const CHAINPARTS = { gate: 520, arch: 330, torii: 100, ribs: 320, gallery: 520, bridge: 220, canopy: 400 };
  const CALLED = { gate: 'gatehouse', arch: 'arch', torii: 'torii', ribs: 'row of ribs', gallery: 'gallery', bridge: 'footbridge', canopy: 'trees that meet overhead' };
  const WILDCALLED = { arch: 'rock arch', ribs: 'rib cage of old bones', canopy: 'rocks that lean together' };

  // The parts the road's own big pieces play. backing: what is behind the wall, lip: what stands along its edge (taken in
  // turn), mouth: the way in, hoop: whether arches cross it.
  const ROLES = {
    castle: { pipe: ['castle ditch', 'castlewall', ['battlement', 'trees', 'balustrade'], 'gatehouse'], bank: ['castle wall', 'castlewall', ['battlement', 'trees', 'balustrade']], loop: ['ring of stone', 'ringstone'] },
    timber: { pipe: ['mill race through the dam', 'dam', ['balustrade', 'trees', 'boulders'], 'culvert'], bank: ['dam', 'dam', ['balustrade', 'trees', 'boulders']], loop: ['great water wheel', 'waterwheel'] },
    alpine: { pipe: ['glacier cave', 'glacier', ['icicles', 'trees', 'boulders'], 'ice'], bank: ['flank of the glacier', 'glacier', ['icicles', 'trees', 'boulders']], loop: ['ring of ice', 'icering'] },
    east: { pipe: ['temple gorge', 'terrace', ['trees', 'balustrade', 'boulders'], 'cave'], bank: ['terraced hillside', 'terrace', ['trees', 'balustrade', 'boulders']], loop: ['moon gate', 'ringstone'] },
    sandstone: { pipe: ['channel of the aqueduct', 'aqueduct', ['balustrade', 'boulders', 'trees'], 'culvert'], bank: ['old aqueduct', 'aqueduct', ['balustrade', 'boulders', 'trees']], loop: ['ring of the sun', 'ringstone'] },
    adobe: { pipe: ['dry canal', 'terrace', ['balustrade', 'trees', 'boulders'], 'culvert'], bank: ['city wall', 'castlewall', ['battlement', 'trees', 'balustrade']], loop: ['great water wheel', 'waterwheel'] },
    marble: { pipe: ['channel of the aqueduct', 'aqueduct', ['balustrade', 'trees', 'boulders'], 'culvert'], bank: ['old aqueduct', 'aqueduct', ['balustrade', 'trees', 'boulders']], loop: ['ring of stone', 'ringstone'] },
    wild: { pipe: ['river gorge', 'hill', ['trees', 'boulders', 'ropes'], 'cave'], bank: ['flank of the hill', 'hill', ['trees', 'boulders', 'ropes']], loop: ['ring of rock', 'arch'] },
    wildSand: { pipe: ['slot canyon', 'hill', ['boulders', 'trees', 'ropes'], 'cave'], bank: ['wall of the canyon', 'hill', ['boulders', 'trees', 'ropes']], loop: ['ring of rock', 'arch'] },
  };
  // What stands out of that edge, bigger, every 13 tiles: seen from inside where nothing else is. [said as, parts]
  const BEAT = { battlement: ['small towers on the edge', 14], balustrade: ['lamps on the edge', 6], trees: ['tall trees on the edge', 1], boulders: ['standing stones on the edge', 5], icicles: ['ice needles on the edge', 5], ropes: ['flags on the edge', 5] };
  // High over the ground nothing leans on a hill: there it is a structure on legs.
  const ALOFT = { pipe: ['channel on high piers', 'aqueduct'], bank: ['side of a high aqueduct', 'aqueduct'] };
  const ICY = { wild: 'alpine', castle: 'castle', timber: 'alpine' }; // winter without houses is ice

  // Small things at the end of a moment: [name, width, depth, height, parts, said as].
  const SMALL = {
    village: [['house', 10, 10, 12, 260, 'a house'], ['well', 6, 6, 6, 60, 'the well'], ['chapel', 8, 12, 15, 280, 'a chapel'], ['barn', 12, 10, 11, 220, 'a barn'], ['clump', 11, 11, 13, 40, 'a group of trees']],
    quay: [['house', 10, 10, 12, 260, 'a fisher\'s house'], ['lantern', 4, 4, 11, 40, 'a harbour light'], ['house', 9, 11, 13, 260, 'a boat house'], ['clump', 11, 11, 13, 40, 'a group of trees']],
    fields: [['barn', 12, 10, 11, 220, 'a barn'], ['clump', 11, 11, 13, 40, 'a group of trees'], ['shrine', 6, 6, 9, 70, 'a wayside shrine']],
    oasis: [['house', 10, 10, 11, 220, 'a clay house'], ['well', 6, 6, 6, 60, 'the well'], ['clump', 11, 11, 14, 40, 'a group of palms'], ['stone', 5, 5, 16, 70, 'an obelisk']],
    castle: [['stone', 5, 5, 13, 70, 'a statue'], ['house', 10, 10, 13, 260, 'the gatekeeper\'s house'], ['outcrop', 12, 12, 13, 120, 'a rock with a tree'], ['lantern', 4, 4, 11, 40, 'a beacon']],
    ruins: [['stone', 5, 5, 16, 70, 'an obelisk'], ['shrine', 8, 8, 10, 120, 'a broken shrine'], ['outcrop', 12, 12, 13, 120, 'an overgrown rock'], ['stone', 6, 6, 13, 80, 'a fallen king\'s statue']],
    wild: [['outcrop', 12, 12, 14, 120, 'a rock with a tree'], ['clump', 12, 12, 15, 40, 'a group of trees'], ['stone', 5, 5, 13, 60, 'a standing stone'], ['camp', 11, 11, 7, 120, 'a camp']],
    dunes: [['outcrop', 12, 12, 13, 120, 'a red rock'], ['stone', 5, 5, 15, 70, 'an obelisk'], ['clump', 11, 11, 13, 40, 'a group of palms'], ['camp', 11, 11, 7, 120, 'a tent']],
  };
  const ISLES = [['house', 'an island with a house'], ['tree', 'an island with one tree'], ['ruin', 'an island with a ruin'], ['shrine', 'an island with a shrine'], ['fall', 'an island with a waterfall']];

  // The colours the leaves can have, as the game shows them, and the ground they stand on (light, green-red, blue-yellow).
  const LAB = (() => {
    const hex = { 1: '#7b7b7b', 2: '#cfd6dc', 3: '#b98a4a', 32: '#131313', 33: '#501b1b', 34: '#7f4d2b', 35: '#93862d', 36: '#2a5e30', 37: '#236363', 38: '#20244b', 39: '#592759', 40: '#302318' },
      out = {};
    for (const k in hex) {
      const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex[k].slice(i, i + 2), 16) / 255) ** 2.2),
        f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
        x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505),
        y = f(0.2126 * r + 0.7152 * g + 0.0722 * b),
        z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
      out[k] = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    }
    return out;
  })();
  const apart = (a, b) => hypot(...LAB[a].map((v, i) => v - LAB[b][i]));
  const GROUND = { meadow: 36, autumn: 36, winter: 2, desert: 3 };
  const LEAVES = { meadow: [[39, 'purple blossom'], [35, 'golden leaves'], [33, 'dark red leaves']], autumn: [[34, 'orange maples'], [33, 'red maples'], [35, 'golden birches']], winter: [[37, 'dark teal firs'], [36, 'dark green firs']], desert: [[36, 'green palms'], [37, 'blue-green cactus']] };

  // ==== the plan ======================================================================================================
  // d: {S, L, T, K, sight, driven: the engine's (tm_autodeco.js), themeName, stories: the ones to choose from, wish: true
  //     when the first of them must be taken, looks: LOOKS of the land, seed: a number, stock, amount, limit: most parts,
  //     look: a look's name to stay with (something is kept from an earlier map), aloft: true or false when already known}
  function plan(d) {
    const { S, T, K, themeName = 'meadow' } = d,
      n = S.length,
      // The route is in the dice too: seed 1 is not the same story on every track.
      r = dice(S.reduce((a, p, i) => (i % 7 ? a : Math.imul(a ^ round(p.x * 2) ^ (round(p.z * 2) << 9) ^ (round(p.y) << 18), 16777619)), (d.seed ?? 1) ^ 0x5bd1e995)),
      roads = T.road,
      occ = T.occ;
    if (n < 12) return empty();
    const s = (i) => S[clamp(i, 0, n - 1)],
      long = (a, b) => s(b).s - s(a).s,
      right = (i, g) => [-S[i].hz * g, S[i].hx * g]; // one tile to the side: g 1 right, -1 left
    const length = long(0, n - 1),
      tiny = length < 200;

    // ---- the columns round the way ----
    const REACH = 150;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of S) (x0 = min(x0, p.x)), (x1 = max(x1, p.x)), (z0 = min(z0, p.z)), (z1 = max(z1, p.z));
    (x0 = floor(x0) - REACH), (z0 = floor(z0) - REACH);
    const W = ceil(x1) + REACH - x0,
      H = ceil(z1) + REACH - z0,
      N = W * H,
      at = (x, z) => ((x = floor(x) - x0), (z = floor(z) - z0), x < 0 || z < 0 || x >= W || z >= H ? -1 : z * W + x);
    // Road near the way driven. Anything else of the track hides a view, but is no ground and takes no room.
    const CELL = 14,
      cell = (x, y, z) => (floor(x / CELL) + 2048) * 16777216 + (floor(z / CELL) + 2048) * 4096 + floor(y / CELL) + 1024,
      near = new Set(),
      been = new Set();
    for (const p of S) {
      const c = cell(p.x, p.y, p.z);
      if (been.has(c)) continue;
      been.add(c);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let e = -1; e <= 1; e++) near.add(cell(p.x + a * CELL, p.y + e * CELL, p.z + b * CELL));
    }
    const low = new Int16Array(N).fill(32767), // lowest and highest road near the way in a column
      high = new Int16Array(N).fill(-1),
      top = new Int16Array(N).fill(-1), // highest tile of anything
      upTo = new Int16Array(N).fill(32767); // and the lowest
    let far = 0;
    for (const [x, y, z] of T.roadTiles) {
      if (!near.has(cell(x, y, z))) {
        far++;
        continue;
      }
      const q = at(x, z);
      if (q >= 0) (low[q] = min(low[q], y)), (high[q] = max(high[q], y));
    }
    const own = new Map(); // what the builder has put there himself, by squares of 8
    for (const k of occ) {
      const y = (k % 8192) - 1024,
        c = floor(k / 8192),
        z = (c % 8192) - 4096,
        x = floor(c / 8192) - 4096,
        q = at(x, z);
      if (q < 0) continue;
      (top[q] = max(top[q], y)), (upTo[q] = min(upTo[q], y));
      if (roads.has(k) || y < 5) continue;
      const g = (floor(x / 8) + 1024) * 4096 + floor(z / 8) + 1024,
        e = own.get(g);
      if (!e) own.set(g, { x, z, n: 1, y0: y, y1: y });
      else (e.n++), (e.x += (x - e.x) / e.n), (e.z += (z - e.z) / e.n), (e.y0 = min(e.y0, y)), (e.y1 = max(e.y1, y));
    }
    // The columns a corner is read through, from which layer on.
    const look = new Int16Array(N).fill(32767);
    for (const set of [d.sight, d.driven])
      for (const k of set ?? []) {
        const c = floor(k / 8192),
          q = at(floor(c / 8192) - 4096, (c % 8192) - 4096);
        if (q >= 0) look[q] = min(look[q], (k % 8192) - 1024);
      }
    // How far each column is from road near the way, and how high that road is.
    const dist = new Float32Array(N).fill(1e9),
      by = new Int16Array(N);
    for (let q = 0; q < N; q++) if (high[q] >= 0) (dist[q] = 0), (by[q] = low[q]);
    const step = (q, e, w) => {
      if (dist[e] + w < dist[q]) (dist[q] = dist[e] + w), (by[q] = by[e]);
    };
    for (let q = W + 1; q < N - W - 1; q++) step(q, q - 1, 1), step(q, q - W, 1), step(q, q - W - 1, 1.414), step(q, q - W + 1, 1.414);
    for (let q = N - W - 2; q > W; q--) step(q, q + 1, 1), step(q, q + W, 1), step(q, q + W + 1, 1.414), step(q, q + W - 1, 1.414);
    // Of which sample a column is.
    const of = new Int32Array(N).fill(-1);
    {
      const e = new Float32Array(N).fill(1e9);
      S.forEach((p, i) => {
        const q = at(p.x, p.z);
        if (q >= 0 && e[q]) (e[q] = 0), (of[q] = i);
      });
      const go = (q, a, w) => {
        if (e[a] + w < e[q]) (e[q] = e[a] + w), (of[q] = of[a]);
      };
      for (let q = W + 1; q < N - W - 1; q++) go(q, q - 1, 1), go(q, q - W, 1), go(q, q - W - 1, 1.414), go(q, q - W + 1, 1.414);
      for (let q = N - W - 2; q > W; q--) go(q, q + 1, 1), go(q, q + W, 1), go(q, q + W + 1, 1.414), go(q, q + W - 1, 1.414);
    }
    // Room for a thing: no road near the way in the rectangle and no way through the air (sums over a table of the taken columns).
    const flown = new Uint8Array(N);
    for (const p of S) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const q = at(p.x + a, p.z + b);
      if (q >= 0) flown[q] = 1;
    }
    const taken = new Int32Array((W + 1) * (H + 1));
    for (let j = 0; j < H; j++) for (let i = 0, sum = 0; i < W; i++) (sum += high[j * W + i] >= 0 || flown[j * W + i] ? 1 : 0), (taken[(j + 1) * (W + 1) + i + 1] = taken[j * (W + 1) + i + 1] + sum);
    const roadIn = (a, b, c, e) => {
      (a = clamp(floor(a) - x0, 0, W)), (c = clamp(ceil(c) - x0, 0, W)), (b = clamp(floor(b) - z0, 0, H)), (e = clamp(ceil(e) - z0, 0, H));
      return taken[e * (W + 1) + c] - taken[b * (W + 1) + c] - taken[e * (W + 1) + a] + taken[b * (W + 1) + a];
    };
    // Whether nothing of the track, driven or not, stands in a box w wide and e deep between two heights.
    const boxFree = (x, z, w, e, y0, y1) => {
      for (let j = floor(z - e / 2); j < z + e / 2; j++) for (let i = floor(x - w / 2); i < x + w / 2; i++) {
        const q = at(i, j);
        if (q < 0 || top[q] < y0 || upTo[q] > y1) continue;
        for (let y = max(y0, upTo[q]); y <= min(y1, top[q]); y++) if (occ.has(K(i, y, j))) return false;
      }
      return true;
    };
    const inMap = (a, b, c, e) => a > x0 + 2 && b > z0 + 2 && c < x0 + W - 2 && e < z0 + H - 2;
    // Whether a corner is read through the rectangle lower than layer y.
    const sightIn = (a, b, c, e, y) => {
      for (let j = floor(b); j < e; j += 2) for (let i = floor(a); i < c; i += 2) {
        const q = at(i, j);
        if (q >= 0 && look[q] < y) return true;
      }
      return false;
    };

    // ---- rounds: road that was driven before ----
    // first[i]: the sample at which this bit of road was driven first (i itself where it is new). What stands there and how
    // the land lies there was settled then.
    const first = new Int32Array(n);
    {
      const net = new Map(),
        key = (x, z) => (floor(x / 4) + 2048) * 4096 + floor(z / 4) + 2048;
      for (let i = 0; i < n; i++) {
        const p = S[i];
        let best = i,
          bl = 3.6;
        if (!p.air) for (let a = -4; a <= 4; a += 4) for (let b = -4; b <= 4; b += 4) for (const j of net.get(key(p.x + a, p.z + b)) ?? []) {
          const l = hypot(S[j].x - p.x, S[j].z - p.z);
          if (l < bl && abs(S[j].y - p.y) < 2.5 && p.s - S[j].s > 40) (bl = l), (best = j);
        }
        first[i] = best;
        if (best != i || p.air) continue;
        const k = key(p.x, p.z);
        net.has(k) ? net.get(k).push(i) : net.set(k, [i]);
      }
    }

    // ---- how the track lies ----
    const deck = S.map((p) => p.y),
      sorted = deck.slice().sort((a, b) => a - b),
      share = (h) => sorted.filter((y) => y > h).length / n;
    // As in tm_autodeco_land.js: a route that never comes near the floor is a place in the sky.
    const sky = d.aloft ?? ((share(30) > 0.5 && sorted[floor(n * 0.03)] >= 30) || share(110) > 0.5);
    // About how high the land will be: with the road where it is near, falling to the floor away from it.
    const landAt = (x, z) => {
      const q = at(x, z);
      if (q < 0 || sky) return 0;
      const y = by[q];
      return max(0, round(y * (1 - ease((dist[q] - 5) / (16 + y * 0.9)))));
    };

    // ==== 1. survey ===================================================================================================
    const has = (x, y, z) => roads.has(K(floor(x), y, floor(z)));
    const wall = (x, y, z) => has(x, y, z) || has(x, y + 1, z);
    const I = S.map((p, i) => {
      const y = floor(p.y + 0.05),
        o = { edge: [0, 0], lip: [0, 0], out: [0, 0], room: [0, 0], over: 0, turn: 0 };
      for (const e of [0, 1]) {
        const [a, b] = right(i, e ? 1 : -1);
        let w = 0;
        for (let t = 0.5; t < 16; t += 0.5) {
          const x = p.x + a * t,
            z = p.z + b * t;
          if (has(x, y, z) || has(x, y - 1, z) || has(x, y + 1, z)) w = t;
          else if (t - w > 1.5) break;
        }
        o.edge[e] = w + 0.5;
        // A wall of the road itself: it begins low beside the way and goes up without a gap.
        for (let t = 0.5; t < o.edge[e] + 2; t += 0.5) {
          const x = p.x + a * t,
            z = p.z + b * t;
          if (!wall(x, y + 2, z)) continue;
          let h = y + 2;
          while (h < y + 30 && wall(x, h + 1, z)) h++;
          if (has(x, h + 1, z)) h++;
          if (h + 1 - p.y > o.lip[e]) (o.lip[e] = h + 1 - p.y), (o.out[e] = t);
        }
        let t = o.lip[e] >= 3 ? o.out[e] : o.edge[e];
        while (t < 22) {
          const q = at(p.x + a * t, p.z + b * t);
          if (q < 0 || high[q] < 0) break;
          t += 0.5;
        }
        o.out[e] = t;
        for (let u = t + 1; u < t + 9; u++) {
          const q = at(p.x + a * u, p.z + b * u);
          if (q >= 0 && high[q] < 0) o.room[e]++;
        }
      }
      for (let h = y + 4; h < y + 18; h++) if (has(p.x, h, p.z)) { o.over = h - y; break; }
      const u = s(i - 6),
        v = s(i + 6);
      o.turn = u.hx * v.hz - u.hz * v.hx;
      if (u.hx * v.hx + u.hz * v.hz < 0) o.turn = o.turn < 0 ? -1 : 1;
      const c = s(i - 3),
        e = s(i + 3),
        flat = hypot(e.x - c.x, e.z - c.z);
      o.climb = atan2(e.y - c.y, max(flat, 0.01)); // straight up is a quarter turn
      return o;
    });
    // A loop: up steeper than a roof, and within the next tiles over on its head.
    const looped = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (I[i].climb < 0.95 || p0(i)) continue;
      for (let j = i + 3; j < min(n, i + 44); j++) {
        if (S[i].hx * S[j].hx + S[i].hz * S[j].hz < -0.5 && S[j].y > S[i].y + 3 && hypot(S[j].x - S[i].x, S[j].z - S[i].z) < 16) {
          let e = j;
          const back = S[i].y + max(2, (S[j].y - S[i].y) * 0.4);
          while (e < min(n - 1, j + 34) && S[e].y > back) e++;
          if (S[e].y > back) break; // it stays up there: a steep climb, no loop
          looped.fill(1, max(0, i - 3), e + 1);
          break;
        }
      }
    }
    function p0(i) {
      return S[i].air;
    }
    // How much of the road further on lies in view: what an overlook shows.
    const reveal = new Float32Array(n);
    // Whether the line from the eye (ex, ey, ez) to a point is free. The first tiles are the road the car stands on.
    // (Nothing stands higher than highest: a line that has climbed over that is free.)
    let highest = 0;
    for (const v of top) highest = max(highest, v + 1);
    const free = (ex, ey, ez, x, y, z, from = 5, to = 2) => {
      const dx = x - ex, dy = y - ey, dz = z - ez,
        l = hypot(dx, dz),
        m = ceil(l * 1.25),
        end = min(m - to, dy > 0.01 ? ceil((m * (highest - ey)) / dy) + 1 : m);
      for (let k = ceil(from * 1.25); k < end; k++) {
        const t = k / m,
          a = floor(ex + dx * t),
          b = floor(ez + dz * t),
          q = (b - z0) * W + a - x0;
        if (a < x0 || b < z0 || a >= x0 + W || b >= z0 + H) continue;
        const h = ey + dy * t;
        if (h < top[q] + 1 && h >= upTo[q] && occ.has(K(a, floor(h), b))) return false;
      }
      return true;
    };
    const eyeOf = (i) => [S[i].x - S[i].hx, S[i].y + EYE, S[i].z - S[i].hz];
    const lookSide = new Float32Array(n);
    {
      const every = n > 5000 ? 16 : 8;
      for (let i = 0; i < n; i += 4) {
        const [ex, ey, ez] = eyeOf(i);
        let v = 0,
          side = 0;
        for (let j = 0; j < n; j += every) {
          if (j > i - 12 && j < i + 40) continue;
          const dx = S[j].x - ex,
            dz = S[j].z - ez,
            l2 = dx * dx + dz * dz;
          if (l2 < 484 || l2 > 14400) continue;
          const l = sqrt(l2);
          if ((dx * S[i].hx + dz * S[i].hz) / l < 0.77 || S[j].y > ey + l * 0.5 || !free(ex, ey + 0.4, ez, S[j].x, S[j].y + 1.3, S[j].z)) continue;
          v++;
          side += (dx * -S[i].hz + dz * S[i].hx) / l;
        }
        const e = (v * every) / 8;
        for (let j = i; j < min(n, i + 4); j++) (reveal[j] = e), (lookSide[j] = v ? side / v : 0);
      }
    }
    const checks = []; // samples at a checkpoint
    for (const list of T.checks ?? [])
      for (const c of list) {
        const p = T.parts[c];
        let best = -1, bd = 100;
        for (let i = 0; i < n; i++) {
          const e = (S[i].x - p.x) ** 2 + (S[i].z - p.z) ** 2 + (S[i].y - p.y) ** 2;
          if (e < bd) (bd = e), (best = i);
        }
        if (best >= 0 && !checks.some((q) => abs(q - best) < 8)) checks.push(best);
      }
    const crests = []; // samples where the road goes over a hill
    for (let i = 8; i < n - 8; i++) if (!S[i].air && S[i].y - S[i - 8].y > 1.2 && S[i].y - S[i + 8].y > 1.2 && S[i].y >= S[i - 1].y && S[i].y >= S[i + 1].y && !(crests.at(-1) > i - 10)) crests.push(i);

    // ==== 2. moments ==================================================================================================
    function cut() {
      const kind = S.map((p, i) => {
        const o = I[i];
        if (looped[i]) return 'loop';
        if (!p.air && abs(o.climb) > 0.85) return 'climb'; // straight up or down a wall
        if (p.air) return 'jump';
        const [a, b] = o.lip.map((h) => h >= 3);
        if (a && b) return 'pipe';
        if (a || b) return a ? 'bankL' : 'bankR';
        if (abs(o.turn) > 0.38) return o.turn > 0 ? 'bendR' : 'bendL';
        return o.edge[0] + o.edge[1] > 15 ? 'wide' : 'straight';
      });
      let list = [];
      const join = () => {
        for (let j = 1; j < list.length; j++) if (list[j].kind == list[j - 1].kind) (list[j - 1].i1 = list[j].i1), list.splice(j--, 1);
      };
      kind.forEach((k, i) => (list.length && list.at(-1).kind == k ? (list.at(-1).i1 = i) : list.push({ kind: k, i0: i, i1: i })));
      const len = (m) => long(m.i0, min(n - 1, m.i1 + 1));
      for (;;) {
        let least = -1;
        list.forEach((m, j) => {
          if (list.length > 1 && len(m) < (m.kind == 'jump' ? 4 : m.kind == 'loop' || m.kind == 'climb' ? 6 : SHORTEST) && (least < 0 || len(m) < len(list[least]))) least = j;
        });
        if (least < 0) break;
        const m = list[least],
          a = list[least - 1],
          b = list[least + 1],
          // Rather into its like: a short bit of wall goes to the wall next to it, not to the straight.
          like = (q) => (q ? len(q) + (q.kind.slice(0, 4) == m.kind.slice(0, 4) ? 60 : 0) - (q.kind == 'jump' ? 80 : 0) - (q.kind == 'loop' ? 40 : 0) : -1e9),
          to = like(a) >= like(b) ? a : b;
        (to.i0 = min(to.i0, m.i0)), (to.i1 = max(to.i1, m.i1));
        list.splice(least, 1);
        join();
      }
      // How good a place for a cut each sample is.
      const good = new Float32Array(n),
        why = new Array(n);
      const mark = (i, v, w) => {
        for (let e = -2; e <= 2; e++) if (i + e > 0 && i + e < n && v - abs(e) * 0.12 > good[i + e]) (good[i + e] = v - abs(e) * 0.12), (why[i + e] = w);
      };
      for (let i = 6; i < n - 6; i++) {
        const a = I[i - 5],
          b = I[i + 5];
        if (abs(s(i + 6).y - 2 * S[i].y + s(i - 6).y) > 2.2) mark(i, 0.7, 'the slope changes');
        if (abs(a.room[0] - b.room[0]) > 4 || abs(a.room[1] - b.room[1]) > 4) mark(i, 0.6, 'the room beside it changes');
        if (abs(a.edge[0] + a.edge[1] - b.edge[0] - b.edge[1]) > 4) mark(i, 0.55, 'the road gets wider or narrower');
        if (!a.over != !b.over) mark(i, 0.6, 'road passes over it');
        if (abs(a.lip[0] - b.lip[0]) > 3 || abs(a.lip[1] - b.lip[1]) > 3) mark(i, 0.7, 'its walls change');
        if (abs(a.turn) > 0.25 != abs(b.turn) > 0.25) mark(i, 0.65, 'a bend begins or ends');
        if (a.turn * b.turn < -0.05) mark(i, 0.8, 'it bends the other way');
      }
      for (const i of checks) mark(i, 1.1, 'checkpoint');
      for (const i of crests) mark(i, 1, 'crest');
      const out = [];
      for (const m of list) {
        if (len(m) <= LONGEST) {
          out.push(m);
          continue;
        }
        // The cheapest row of cuts: pieces near 30 tiles, at the best places.
        const a = m.i0,
          b = m.i1 + 1,
          c = new Float32Array(b - a + 1).fill(1e9),
          from = new Int32Array(b - a + 1);
        c[0] = 0;
        for (let j = 1; j <= b - a; j++)
          for (let k = j - 1; k >= 0; k--) {
            const l = long(a + k, min(n - 1, a + j));
            if (l > LONGEST - 1) break;
            if (l < SHORTEST + 1 || c[k] > 1e8) continue;
            const v = c[k] + 0.35 * ((l - 31) / 12) ** 2 - (a + j < b ? good[a + j] : 0) + 0.45;
            if (v < c[j]) (c[j] = v), (from[j] = k);
          }
        const cuts = [];
        for (let j = b - a; j > 0; j = from[j]) cuts.unshift(j);
        if (c[b - a] > 1e8) {
          // (A single step longer than a moment: a respawn. By number then.)
          cuts.length = 0;
          for (let j = 40; j < b - a; j += 40) cuts.push(j);
          cuts.push(b - a);
        }
        let k = 0;
        for (const j of cuts) out.push({ kind: m.kind, i0: a + k, i1: a + j - 1, part: true, cut: why[a + j] ?? null }), (k = j);
      }
      // A piece of a long pipe or bank in which the wall is gone, or a straight that bends after all, is called what it is.
      for (const m of out) {
        if (m.part) {
          const c = {};
          for (let i = m.i0; i <= m.i1; i++) c[kind[i]] = (c[kind[i]] ?? 0) + 1;
          const [k, v] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
          if (v > (m.i1 - m.i0 + 1) * 0.6 && k != 'jump') m.kind = k;
        }
        m.long = len(m);
        const mid = (f) => {
          let v = 0;
          for (let i = m.i0; i <= m.i1; i++) v += f(I[i], S[i]);
          return v / (m.i1 - m.i0 + 1);
        };
        m.room = [mid((o) => (o.room[0] >= 6 ? 1 : 0)), mid((o) => (o.room[1] >= 6 ? 1 : 0))];
        m.some = [mid((o) => (o.room[0] >= 4 ? 1 : 0)), mid((o) => (o.room[1] >= 4 ? 1 : 0))];
        m.y = mid((o, p) => p.y);
        m.rise = S[m.i1].y - S[m.i0].y;
        m.reveal = 0;
        for (let i = m.i0; i <= m.i1; i++) if (reveal[i] > m.reveal) (m.reveal = reveal[i]), (m.best = i);
        m.covered = mid((o) => (o.over ? 1 : 0));
        m.lip = [mid((o) => o.lip[0]), mid((o) => o.lip[1])];
        m.wide = mid((o) => o.edge[0] + o.edge[1]);
        m.high = !sky && m.y >= 16;
        m.none = m.room[0] < 0.35 && m.room[1] < 0.35;
        m.side = m.kind == 'bankL' ? 1 : m.kind == 'bankR' ? 0 : null; // the open one
        m.kind = m.kind.replace(/[LR]$/, (e) => ((m.dir = e == 'L' ? 'left' : 'right'), ''));
      }
      return out;
    }
    const moments = cut();
    const momentOf = new Int32Array(n);
    moments.forEach((m, j) => ((m.n = j), momentOf.fill(j, m.i0, m.i1 + 1)));
    for (const m of moments) {
      // The longest bit of new road in it, and the earlier moment it goes over again for the most part.
      let run = 0,
        best = 0,
        end = m.i0 - 1;
      const c = new Map();
      for (let i = m.i0; i <= m.i1; i++) {
        run = first[i] == i ? run + 1 : 0;
        if (run > best) (best = run), (end = i);
        if (first[i] == i) continue;
        const k = momentOf[first[i]];
        if (k == m.n) continue;
        const e = c.get(k) ?? { n: 0, dir: 0 };
        e.n++;
        e.dir += S[i].hx * S[first[i]].hx + S[i].hz * S[first[i]].hz;
        c.set(k, e);
      }
      m.fresh = best && long(end - best + 1, end) >= 8 ? [end - best + 1, end] : null;
      let all = 0,
        top2 = null;
      for (const [k, e] of c) (all += e.n), !top2 || e.n > top2[1].n ? (top2 = [k, e]) : 0;
      if (all > (m.i1 - m.i0 + 1) * 0.5) (m.twin = moments[top2[0]]), (m.turned = top2[1].dir < 0);
    }

    // ==== 3. what can be seen from where ===============================================================================
    // A thing w wide with its top at y + h: for each sample of eyes how it is seen. 0 not at all, up to 1 straight ahead.
    // Its top third has to be free (two of three points) and it has to fill enough of the picture.
    const AHEAD = 0.77; // cosine of 40 degrees: half of the wide picture
    const seenFrom = (i, x, y, z, w, h, need = 60) => {
      const p = S[i],
        dx = x - p.x, dz = z - p.z,
        l = hypot(dx, dz);
      if (l < w * 0.5 + 5 || l > 170) return 0;
      const c = (dx * p.hx + dz * p.hz) / l;
      if (c < AHEAD || abs(I[i].climb) > 0.8) return 0;
      const up = y + h - (p.y + EYE);
      if (up < l * 0.06) return 0; // it does not stand out over the eye
      const size = (min(h, up) * 57.3 / l) * (w * 57.3 / l);
      if (size < need) return 0;
      const e = eyeOf(i);
      let ok = 0;
      for (const t of [0.7, 0.83, 0.96]) if (free(...e, x, y + h * t, z, 5, w * 0.45)) ok++;
      if (ok < 2) return 0;
      return c > 0.978 ? 1 : c > 0.906 ? 0.6 : 0.3;
    };
    // The stretches from which it is seen: 8 tiles long at least, 10 apart.
    const stretches = (list) => {
      const out = [];
      let cur = null;
      for (const [i, v] of list) {
        if (cur && S[i].s - S[cur.i1].s <= 10) (cur.i1 = i), (cur.v += v), (cur.top = max(cur.top, v));
        else out.push((cur = { i0: i, i1: i, v, top: v }));
      }
      return out.filter((e) => long(e.i0, e.i1) >= 7 && e.top >= 0.6);
    };
    // Which things stand where already: [x, z, radius].
    const stands = [];
    const roomFor = (x, z, w, e = w, gap = 3) => {
      const a = w / 2 + gap,
        b = e / 2 + gap;
      return inMap(x - a, z - b, x + a, z + b) && !roadIn(x - a, z - b, x + a, z + b) && !stands.some((t) => abs(t.x - x) < t.w / 2 + a && abs(t.z - z) < t.d / 2 + b);
    };

    const FOOT = sky ? 7 : 6; // the ground a landmark grows out of reaches this far round it
    // ---- the best spots for a thing of one size in a stretch of the route ----
    function spots(i0, i1, [w, e, h], count = 90) {
      const eyes = [],
        gap = max(2, ceil((i1 - i0) / 200));
      for (let i = i0; i <= i1; i += gap) if (abs(I[i].climb) < 0.8) eyes.push(i);
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const i of eyes) (a0 = min(a0, S[i].x)), (a1 = max(a1, S[i].x)), (b0 = min(b0, S[i].z)), (b1 = max(b1, S[i].z));
      const net = max(4, ceil(sqrt(((a1 - a0 + 160) * (b1 - b0 + 160)) / 5000))),
        wide = max(w, e),
        rough = [];
      for (let x = floor(a0) - 80; x <= a1 + 80; x += net)
        for (let z = floor(b0) - 80; z <= b1 + 80; z += net) {
          if (!roomFor(x, z, wide, wide, FOOT)) continue;
          let v = 0,
            last = -99,
            runs = 0;
          for (const i of eyes) {
            const dx = x - S[i].x,
              dz = z - S[i].z,
              l2 = dx * dx + dz * dz;
            if (l2 > (h * w * 3283) / 60 || l2 < 100) continue;
            const c = (dx * S[i].hx + dz * S[i].hz) / sqrt(l2);
            if (c < AHEAD) continue;
            v += c > 0.978 ? 1 : c > 0.906 ? 0.6 : 0.3;
            if (S[i].s - S[max(0, last)].s > 10 || last < 0) runs++;
            last = i;
          }
          if (v) rough.push({ x, z, v: (v / eyes.length) * 30 + min(runs, 5) * 2 });
        }
      rough.sort((a, b) => b.v - a.v || a.x - b.x || a.z - b.z);
      const tested = [],
        perCell = new Map();
      for (const c of rough) {
        if (tested.length >= count) break;
        const k = floor(c.x / 16) + ',' + floor(c.z / 16);
        if ((perCell.get(k) ?? 0) >= 3) continue;
        perCell.set(k, (perCell.get(k) ?? 0) + 1);
        const q = at(c.x, c.z),
          ground = landAt(c.x, c.z),
          near1 = by[q],
          levels = sky ? [near1 - 6, near1 - 1] : [...new Set([ground + 2, round((ground + near1) / 2), near1].map((y) => clamp(y, 0, max(near1, ground + 2))))].filter((y) => y - ground <= 34);
        let best = null;
        for (const y of levels) {
          if (sightIn(c.x - wide / 2, c.z - wide / 2, c.x + wide / 2, c.z + wide / 2, y + h)) break;
          if (!boxFree(c.x, c.z, wide + 2, wide + 2, max(0, sky ? y - 14 : ground - 2), y + h)) continue;
          const list = [];
          for (const i of eyes) {
            const v = seenFrom(i, c.x, y, c.z, w, h);
            if (v) list.push([i, v]);
          }
          const st = stretches(list),
            seen = (list.length * gap) / (i1 - i0 + 1),
            ahead = list.reduce((a, b) => a + b[1], 0) / eyes.length;
          let v = min(st.length, 6) * 3 + seen * 14 + ahead * 24 - (y - ground) * 0.12;
          if (st.some((t) => t.i0 < i0 + 30)) v += 2;
          if (list.some(([i]) => i > i1 - 14)) v += 2.5;
          for (const m of moments) if (m.i1 > i0 && m.i1 <= i1 && list.some(([i, u]) => u >= 0.6 && i <= m.i1 && i > m.i1 - 8)) v += 1;
          if (dist[q] < wide / 2 + 14) v += 1.5; // the road comes by
          const ok = st.length >= 3 || (tiny && (st.length >= 2 || seen > 0.35) && seen > 0.2);
          if (!best || (ok && !best.ok) || (ok == best.ok && v > best.v + 1.5)) best = { x: c.x, z: c.z, y, ground, v, ok, list, st, seen, w, d: e, h };
        }
        if (best) tested.push(best);
      }
      return tested.filter((b) => b.ok).sort((a, b) => b.v - a.v || a.x - b.x || a.z - b.z);
    }
    // One of the best, by the dice: another seed gives another place that is nearly as good.
    const oneOf = (list) => {
      const good = [];
      for (const b of list) if (b.v > list[0].v * 0.86 && !good.some((g) => hypot(g.x - b.x, g.z - b.z) < 18)) good.push(b);
      return good.length ? r.pick(good.slice(0, 4)) : null;
    };

    // What the pieces of the whole map may cost, and about how much of it a moment has for its small thing.
    const limit = min(MOST, d.limit ?? MOST),
      most = round(clamp(3600 + length * 22 * (d.amount ?? 1), tiny ? 3600 : 6000, limit * 0.4)),
      dear = (m) => (most * 0.4 * m.long) / length;

    // ==== 4. landmarks and the story ==================================================================================
    const orders = [];
    let groups = 0;
    const clean = (o) => {
      for (const k of ['x', 'y', 'z', 'w', 'd', 'h', 'hx', 'hz']) if (o[k] != null) o[k] = k[0] == 'h' && k[1] ? +o[k].toFixed(3) : k == 'y' || k == 'h' || k == 'w' || k == 'd' ? round(o[k]) : round(o[k] * 2) / 2;
      return o;
    };
    const order = (o) => {
      o = clean({ seed: r.int(1, 1e9), clear: 6, minH: 0, deck: null, ...o });
      // (Rock under a thing that lies lower than the land there: nothing to build.)
      if (o.what != 'stack' || o.h >= 6) orders.push(o);
      return o;
    };
    const fitsTheme = (m) => (!m.only || m.only.includes(themeName)) && !m.not?.includes(themeName);
    const areas = [];
    let story, lookName, water = null;
    const marks = [];
    function landmarks() {
      const count = clamp(round(length / 400), 1, 14),
        each = n / count;
      for (let j = 0; j < count; j++) {
        // An area ends where a moment does.
        const end = j == count - 1 ? n - 1 : moments.reduce((b, m) => (abs(m.i1 - each * (j + 1)) < abs(b - each * (j + 1)) ? m.i1 : b), moments[0].i1);
        const i0 = j ? areas.at(-1).i1 + 1 : 0;
        if (end > i0 + 40 || !j) areas.push({ i0, i1: end });
        else areas.at(-1).i1 = end;
      }
      areas.at(-1).i1 = n - 1;
      // Where a thing of each size finds a spot, area by area.
      const known = new Map(),
        spotsOf = (kind, j) => {
          const k = MARKS[kind].size + '|' + j;
          if (!known.has(k)) known.set(k, spots(areas[j].i0, areas[j].i1, MARKS[kind].size));
          return known.get(k);
        };
      const all = (d.stories?.length ? d.stories : [{ name: 'A quiet valley', kind: 'wild', look: 'wild', way: ['forest', 'clearing', 'heights'] }]).filter((q) => !(sky && ['quay', 'shore'].some((w) => q.way?.includes(w) && q.main?.includes('lighthouse'))));
      const list = all.length ? all : d.stories;
      // The story is drawn among those whose main thing can stand where the road looks at it.
      const fit = [];
      for (const q of list) {
        const main = (q.main ?? []).map((k) => MAIN[k]).find((k) => k && fitsTheme(MARKS[k])),
          kinds = main ? [main] : (WILD[themeName] ?? WILD.meadow).filter((k) => fitsTheme(MARKS[k]));
        let best = null;
        for (const kind of kinds) {
          for (let j = 0; j < areas.length; j++) {
            let l = spotsOf(kind, j);
            if (MARKS[kind].water) l = l.filter((b) => (b.lake = lakeBy(b)));
            if (l.length && (!best || l[0].v > best.v + 2)) best = { v: l[0].v, kind, j, list: l };
          }
        }
        if (best) fit.push({ story: q, ...best });
      }
      let first = null;
      if (d.wish && fit.some((f) => f.story == list[0])) first = fit.find((f) => f.story == list[0]);
      else if (fit.length) first = r.pick(fit);
      story = first?.story ?? (d.wish ? list[0] : r.pick(list.filter((q) => !q.main?.length).length ? list.filter((q) => !q.main?.length) : list));
      lookName = d.look ?? story.look ?? 'wild';
      // Which place each area is: the story's own, the main thing's where it stands, the high ones where the road is high.
      const way = [...(story.way ?? ['forest', 'clearing', 'heights'])],
        extra = { wild: ['heights', 'forest', 'clearing', 'canyon'], town: ['fields', 'forest', 'heights', 'village'], old: ['forest', 'heights', 'canyon', 'castle'] }[story.kind ?? 'wild'];
      if (themeName == 'desert') extra.splice(0, 4, 'dunes', 'canyon', 'heights', 'ruins');
      const mainAt = first ? MARKS[first.kind].at.find((k) => way.includes(k)) ?? MARKS[first.kind].at[0] : null;
      areas.forEach((a, j) => {
        a.y = sorted[0];
        let v = 0;
        for (let i = a.i0; i <= a.i1; i++) v += S[i].y;
        a.y = v / (a.i1 - a.i0 + 1);
        a.place = first && j == first.j ? mainAt : null;
      });
      const rest = way.filter((k) => k != mainAt);
      areas.forEach((a, j) => {
        if (a.place) return;
        const pool = rest.length ? rest : extra;
        // A village wants low ground, a high stretch the heights.
        let k = a.y > 16 && !sky ? pool.findIndex((q) => !HOME.has(q)) : 0;
        if (k < 0) k = 0;
        a.place = pool[rest.length ? k : (j + groups) % extra.length];
        if (rest.length) rest.splice(k, 1);
        if (a.place == areas[j - 1]?.place) a.place = extra.find((q) => q != areas[j - 1].place && q != areas[j + 1]?.place) ?? a.place;
      });
      // As large as the place allows: a landmark that fills a hundredth of the picture leads nobody anywhere.
      const grown = (b, M) => {
        for (const t of tiny ? [0.35, 0] : [1, 0.7, 0.4, 0]) {
          const [w, e, h, parts] = [...M.size, M.parts].map((v, i) => round(v + (max(v, M.most?.[i] ?? v) - v) * t)),
            wide = max(w, e);
          if (t && (!roomFor(b.x, b.z, wide, wide, FOOT) || sightIn(b.x - wide / 2, b.z - wide / 2, b.x + wide / 2, b.z + wide / 2, b.y + h) || !boxFree(b.x, b.z, wide + 2, wide + 2, max(0, sky ? b.y - 14 : b.ground - 2), b.y + h))) continue;
          return [w, e, h, parts];
        }
      };
      const used = new Set(),
        put = (kind, b, j) => {
          const M = MARKS[kind],
            [what, form] = kind.split('/');
          used.add(kind);
          b.group = ++groups;
          // It looks at the road where most of its viewers are.
          let fx = 0,
            fz = 0;
          for (const [i, v] of b.list) (fx += (S[i].x - b.x) * v), (fz += (S[i].z - b.z) * v);
          const l = hypot(fx, fz) || 1,
            size3 = grown(b, M),
            m = { what, form, kind, name: M.name, x: b.x, y: max(0, b.y), z: b.z, w: size3[0], d: size3[1], h: size3[2], ground: b.ground, k: turnTo(fx, fz), group: b.group, area: j, st: b.st, list: b.list, seen: b.seen, main: true };
          m.sees = new Map(b.list);
          // Seen from the other areas as well.
          for (let i = 0; i < n; i += 3) if ((i < areas[j].i0 || i > areas[j].i1) && hypot(S[i].x - b.x, S[i].z - b.z) < 170) {
            const v = seenFrom(i, m.x, m.y, m.z, m.w, m.h);
            if (v) m.sees.set(i, v), m.list.push([i, v]);
          }
          m.list.sort((a, c) => a[0] - c[0]);
          m.st = stretches(m.list);
          marks.push(m);
          stands.push({ x: m.x, z: m.z, w: max(m.w, m.d) + 8, d: max(m.w, m.d) + 8 });
          const size = { hx: fx / l, hz: fz / l, k: m.k, group: m.group, theme: themeName, look: lookName };
          order({ ...size, what, form: form ?? (M.water ? 'water' : null), role: 'main', x: m.x, y: m.y, z: m.z, w: m.w, d: m.d, h: m.h, minH: round(m.h * 0.85), i: m.list[0][0], parts: size3[3], worth: 100, name: M.name });
          const rise = m.y - m.ground;
          if (sky) order({ ...size, what: 'island', form: 'bare', role: 'island', x: m.x, y: m.y, z: m.z, w: m.w + 10, d: m.d + 10, h: 14, i: m.list[0][0], parts: 420, worth: 99, name: 'its island' });
          else if (rise > 14) order({ ...size, what: 'stack', role: 'lesser', x: m.x, y: m.ground, z: m.z, w: m.w + 6, d: m.d + 6, h: rise, rise: 0, i: m.list[0][0], parts: round(((m.w + m.d + 12) / 2) * rise * 0.8), worth: 99, name: 'the cliff it stands on' });
          else order({ ...size, what: 'foot', role: 'lesser', x: m.x, y: m.ground, z: m.z, w: m.w + 8, d: m.d + 8, h: max(3, rise), i: m.list[0][0], parts: round((m.w + m.d + 16) * max(3, m.y - min(...[-1, 1].flatMap((a) => [-1, 1].map((c) => landAt(m.x + a * (m.w / 2 + 3), m.z + c * (m.d / 2 + 3)))))) * 1.1) + 140, worth: 98, name: 'the ground it grows out of' });
          // A smaller building of its own beside it and a way to its door.
          const f = FRONT[m.k],
            g = [-f[1], f[0]];
          if (!M.wild && !tiny && !sky) {
            for (const e of r() < 0.5 ? [1, -1] : [-1, 1]) {
              const x = m.x + g[0] * e * (m.w / 2 + 7) + f[0] * 4,
                z = m.z + g[1] * e * (m.w / 2 + 7) + f[1] * 4;
              if (!roomFor2(x, z, 10)) continue;
              order({ ...size, what: 'annex', role: 'lesser', x, y: max(landAt(x, z), m.y - 4), z, w: 10, d: 10, h: 11, i: m.list[0][0], parts: 240, worth: 60, name: 'the house beside it' });
              break;
            }
            const x = m.x + f[0] * (m.d / 2 + 6),
              z = m.z + f[1] * (m.d / 2 + 6);
            if (roomFor2(x, z, 4)) order({ ...size, what: 'way', role: 'lesser', x, y: landAt(x, z), z, w: 3, d: 12, h: max(1, m.y - landAt(x, z)), i: m.list[0][0], parts: 40, worth: 62, name: 'the way to its door' });
          }
          return m;
        };
      // (Beside its own main thing, whose place is taken already.)
      const roomFor2 = (x, z, w) => !roadIn(x - w / 2 - 2, z - w / 2 - 2, x + w / 2 + 2, z + w / 2 + 2) && inMap(x - w, z - w, x + w, z + w);
      if (first) {
        const b = oneOf(first.list);
        areas[first.j].mark = put(first.kind, b, first.j);
        if (b.lake) water = b.lake;
      }
      areas.forEach((a, j) => {
        if (a.mark) return;
        // Each its own thing that belongs to the place; one that is seen well from here already will do for a short area.
        const kinds = Object.keys(MARKS).filter((k) => {
          const M = MARKS[k];
          return !used.has(k) && fitsTheme(M) && !M.water && (M.wild || M.looks.includes(lookName) || (story.townLook && M.looks.includes(story.townLook))) && !(story.kind == 'wild' && !M.wild && !M.looks.includes(lookName));
        });
        const ranked = kinds.map((k) => [k, (MARKS[k].at.includes(a.place) ? 6 : 0) + (MARKS[k].at[0] == a.place ? 2 : 0) + r() * 3]).sort((x, y) => y[1] - x[1]);
        const near2 = (l) => l.filter((b) => roomFor(b.x, b.z, max(b.w, b.d), max(b.w, b.d), FOOT) && !marks.some((m) => hypot(m.x - b.x, m.z - b.z) < 60));
        for (const [k] of ranked) {
          const l = near2(spotsOf(k, j));
          if (!l.length) continue;
          a.mark = put(k, oneOf(l), j);
          return;
        }
        const again = marks.map((m) => [m, stretches(m.list.filter(([i]) => i >= a.i0 && i <= a.i1)).length]).sort((x, y) => y[1] - x[1])[0];
        if (again && again[1] >= 2) a.mark = again[0], (a.borrowed = true);
      });
    }
    // Room for water by a lighthouse: open land beside it, not higher than its foot.
    function lakeBy(b) {
      let best = null;
      for (let a = 0; a < 16; a++)
        for (const l of [16, 22, 28, 34]) {
          const x = b.x + Math.cos((a * PI) / 8) * l,
            z = b.z + Math.sin((a * PI) / 8) * l,
            q = at(x, z);
          if (q < 0) continue;
          const rad = min(dist[q] - 4, 24, l - 6);
          if (rad >= 9 && (!best || rad > best.r)) best = { x: round(x), z: round(z), r: round(rad), why: 'at the lighthouse' };
        }
      return best;
    }
    // A lake for the other stories that have one: where the way leaves most room, best where the driver looks.
    function lake() {
      if (water || sky || tiny || !(story.water > 20)) return;
      let best = null;
      for (let j = 6; j < H - 6; j += 5)
        for (let i = 6; i < W - 6; i += 5) {
          const q = j * W + i;
          if (dist[q] < 13 || dist[q] > 40 || by[q] > 14) continue;
          const x = i + x0,
            z = j + z0,
            rad = min(dist[q] - 4, 26);
          if (stands.some((t) => hypot(t.x - x, t.z - z) < t.w / 2 + rad * 0.8)) continue;
          let v = 0;
          for (let e = 0; e < n; e += 12) {
            const dx = x - S[e].x,
              dz = z - S[e].z,
              l = hypot(dx, dz);
            if (l < 60 && (dx * S[e].hx + dz * S[e].hz) / l > 0.7) v++;
          }
          v = v * 1.5 + rad * 0.4 + r() * 2;
          if (v > 6 && (!best || v > best.v)) best = { x, z, r: round(rad), v, why: 'where the road leaves room and the driver looks' };
        }
      if (best) water = { x: best.x, z: best.z, r: best.r, why: best.why };
    }

    // ==== 5. the skyline ==============================================================================================
    // Something wide behind the woods, across a view: a third of the picture. Seen from two stretches at least.
    const horizons = [];
    function skylines() {
      if (tiny || sky) return;
      const want = clamp(round(length / 550), 1, 5);
      const kinds = Object.keys(SKYLINE).filter((k) => {
        const q = SKYLINE[k];
        return (!q.only || q.only.includes(themeName)) && (!q.looks || (story.kind != 'wild' && (q.looks.includes(lookName) || q.looks.includes(story.townLook))));
      });
      const score = (k) => (SKYLINE[k].looks ? 2 : SKYLINE[k].only ? 1 : 0) + r();
      const ranked = kinds.map((k) => [k, score(k)]).sort((a, b) => b[1] - a[1]).map((q) => q[0]);
      for (let t = 0; t < want && ranked.length; t++) {
        // An area without a landmark comes first.
        let best = null;
        const kind = ranked[0],
          [w, e, h] = SKYLINE[kind].size;
        for (let i = 6; i < n; i += max(6, floor(n / 160))) {
          if (S[i].air || abs(I[i].climb) > 0.5 || horizons.some((q) => abs(q.i - i) < 120)) continue;
          for (const away of [48, 64, 82]) {
            const x = round(S[i].x + S[i].hx * away),
              z = round(S[i].z + S[i].hz * away),
              k = turnTo(-S[i].hx, -S[i].hz),
              [a, b] = k % 2 ? [w, e] : [e, w];
            if (!roomFor(x, z, a, b, 4)) continue;
            if (water && abs(water.x - x) < a / 2 + water.r && abs(water.z - z) < b / 2 + water.r) continue;
            const q = at(x, z),
              ground = landAt(x, z),
              y = max(ground, min(by[q], round(S[i].y) - 1, ground + 16));
            if (sightIn(x - a / 2, z - b / 2, x + a / 2, z + b / 2, y + h) || !boxFree(x, z, a, b, ground, y + h)) continue;
            const list = [];
            for (let j = max(0, i - 160); j < min(n, i + 160); j += 4) {
              let ok = 0;
              for (const u of [-0.33, 0, 0.33]) if (seenFrom(j, x + (k % 2 ? u * w : 0), y, z + (k % 2 ? 0 : u * w), w / 3, h, 40)) ok++;
              if (ok >= 2) list.push([j, ok / 3]);
            }
            const st = stretches(list),
              v = st.length * 2 + list.length * 0.25 + (areas.find((g) => i >= g.i0 && i <= g.i1)?.mark ? 0 : 6) + r();
            if (st.length < 2 && list.length < 10) continue;
            if (!best || v > best.v) best = { v, x, z, y, ground, k, w, d: e, h, i, list, st, a, b };
          }
        }
        if (!best) break;
        ranked.push(ranked.shift());
        if (horizons.some((q) => q.what == kind)) break;
        const q = { ...best, what: kind, kind, name: SKYLINE[kind].name, group: ++groups, sees: new Map(best.list), wide: true };
        horizons.push(q);
        stands.push({ x: q.x, z: q.z, w: q.a + 4, d: q.b + 4 });
        const f = FRONT[q.k];
        order({ what: kind, role: 'skyline', x: q.x, y: q.y, z: q.z, w, d: e, h, minH: round(h * 0.7), k: q.k, hx: f[0], hz: f[1], group: q.group, i: q.i, parts: SKYLINE[kind].parts, worth: 80, name: q.name });
      }
    }

    // ==== 6. chains of gates ==========================================================================================
    const gates = []; // {i, what, d, chain, next}
    const wildLook = () => story.kind == 'wild';
    function chains() {
      const down = (i) => (sky || S[i].y > 16 ? 8 : 5); // how far the legs reach under the deck before they need a foot
      // Whether something can span the road at a sample: level and nearly along an axis or a diagonal, narrow, with ground
      // for the legs on both sides and nothing over it.
      const can = new Array(n).fill(null);
      for (let i = 6; i < n - 6; i++) {
        const p = S[i],
          o = I[i];
        if (p.air || looped[i] || o.over || abs(o.climb) > 0.32 || o.lip[0] >= 3 || o.lip[1] >= 3 || o.edge[0] + o.edge[1] > 18) continue;
        let bad = false;
        for (let e = -10; e <= 6; e += 2) if (s(i + e).air) bad = true;
        if (bad) continue;
        const k = turnTo(p.hx, p.hz),
          c = abs(p.hx * FRONT[k][0] + p.hz * FRONT[k][1]);
        if (c < 0.92) continue; // (what stands over the road stands in quarter turns)
        const y = floor(p.y + 0.05);
        let legs = true;
        const out = [0, 0];
        for (const e of [0, 1]) {
          const [a, b] = right(i, e ? 1 : -1);
          // The legs may stand a little further out where the edge itself is taken.
          let got = -1;
          for (let u = o.edge[e] + 2; u <= o.edge[e] + 7 && got < 0; u += 1) {
            let ok = true;
            for (const v of [-2, 0, 2]) for (const t of [0, 2, 3.5]) {
              const x = p.x + a * (u + t) + p.hx * v,
                z = p.z + b * (u + t) + p.hz * v,
                q = at(x, z);
              if (q < 0 || (high[q] >= y - down(i) && low[q] <= y + 15) || look[q] < y + 8) ok = false;
            }
            if (ok) got = u;
          }
          if (got < 0) legs = false;
          out[e] = got;
        }
        if (!legs) continue;
        for (let t = -o.edge[0]; t <= o.edge[1] && legs; t += 1) for (let h = y + 4; h < y + 14; h++) if (has(p.x - p.hz * t, h, p.z + p.hx * t)) legs = false;
        if (!legs) continue;
        // How long a roofed walk could be here.
        can[i] = { k, out, c };
      }
      const run = new Int32Array(n);
      for (let i = 1; i < n; i++) run[i] = can[i] ? run[i - 1] + 1 : 0;
      const sees = (i, j) => {
        // From a little before gate i the opening of gate j is in the picture and free.
        const a = max(0, i - 6),
          p = S[a],
          dx = S[j].x - p.x,
          dz = S[j].z - p.z,
          l = hypot(dx, dz);
        if (l < 14 || (dx * p.hx + dz * p.hz) / l < 0.9) return 0;
        return free(...eyeOf(a), S[j].x, S[j].y + 5, S[j].z) ? (dx * p.hx + dz * p.hz) / l : 0;
      };
      const toMark = (i) => {
        let best = null;
        for (const m of [...marks, ...horizons]) {
          let v = 0;
          for (let e = -9; e <= 3; e += 1) v = max(v, m.sees.get(i + e) ?? 0);
          if (v >= 0.6 && (!best || v > best.v)) best = { v, m };
        }
        return best;
      };
      const starts = [];
      const want = tiny ? 2 : 4;
      for (let i = 8; i < n - 8; i += 2) {
        if (!can[i]) continue;
        const list = [i];
        let v = 0;
        while (list.length < want) {
          const a = list.at(-1);
          let best = -1,
            bv = 0;
          for (let j = a + 20; j < min(n - 6, a + 50); j++) {
            const l = long(a, j);
            if (l < 25 || l > 45 || !can[j]) continue;
            const c = sees(a, j);
            if (c && c - abs(l - 33) * 0.004 > bv) (bv = c - abs(l - 33) * 0.004), (best = j);
          }
          if (best < 0) break;
          list.push(best);
          v += bv;
        }
        const end = toMark(list.at(-1));
        if (list.length < 2 && !end) continue; // one on its own only when it frames the landmark
        const area = areas.find((g) => i >= g.i0 && i <= g.i1);
        v = list.length * 1.6 + v + (end ? 3 + end.v * 2 : 0) + (abs(i - area.i0) < 40 && area.i0 ? 1.5 : 0) + (i < 40 ? 0.8 : 0) + r() * 2.2;
        if (list.length == 1) v -= 1;
        starts.push({ list, v, end });
      }
      starts.sort((a, b) => b.v - a.v || a.list[0] - b.list[0]);
      const most = tiny ? 1 : max(1, round(length / 170)),
        taken2 = [];
      for (const c of starts) {
        if (taken2.length >= most) break;
        if (taken2.some((q) => c.list[0] < q.list.at(-1) + 75 && c.list.at(-1) > q.list[0] - 75)) continue;
        // (The way can come by the same spot again.)
        if (c.list.some((i) => stands.some((t) => abs(t.x - S[i].x) < t.w / 2 + 7 && abs(t.z - S[i].z) < t.d / 2 + 7))) continue;
        // (Nor close to a gate of another round of the same road.)
        const close = (i, j) => abs(S[i].y - S[j].y) < 16 && hypot(S[i].x - S[j].x, S[i].z - S[j].z) < 22;
        if (c.list.some((i, k) => taken2.some((q) => q.list.some((j) => close(i, j))) || c.list.some((j, l) => l < k && close(i, j)))) continue;
        taken2.push(c);
      }
      taken2.sort((a, b) => a.list[0] - b.list[0]);
      const style = CHAINS[themeName == 'winter' && wildLook() ? 'ice' : lookName] ?? CHAINS.wild,
        housed = new Set(); // areas that have their gatehouse: one each, the others get lighter things
      const leads = wildLook() ? [style[0], ...(style[1] ? [style[1]] : [])] : (GREAT[story.kind] ?? GREAT.any)[lookName] ?? GREAT.any[lookName] ?? [style[0]];
      let turn = r.int(0, 1),
        lead = r.int(0, leads.length - 1);
      for (const c of taken2) {
        const group = ++groups;
        // The great gate stands where the chain leads to something, or first; the others are lighter.
        const great = c.list.length > 1 && r() < 0.5 ? 0 : c.list.length - 1;
        let light = turn++;
        const area = areas.findIndex((a) => c.list[0] >= a.i0 && c.list[0] <= a.i1),
          first = leads[lead++ % leads.length],
          grand = first[0] != 'gate' || !housed.has(area);
        if (first[0] == 'gate') housed.add(area);
        c.list.forEach((i, j) => {
          let [what, deep] = j == great && grand ? first : style[1 + (light++ % (style.length - 1))];
          if (what == 'gate' && !(j == great && grand)) (what = 'arch'), (deep = 4);
          if ((what == 'ribs' || what == 'gallery') && run[min(n - 1, i + ceil(deep / 2))] < deep) (what = 'arch'), (deep = 4);
          if ((sky || S[i].y >= 16) && what == 'canopy') (what = 'arch'), (deep = 4);
          const o = I[i],
            p = S[i],
            next = c.list[j + 1] != null ? c.list[j + 1] : null,
            end = c.end?.m,
            name = wildLook() && themeName == 'winter' && what == 'arch' ? 'ice arch' : (wildLook() && WILDCALLED[what] && !(what == 'canopy' && themeName != 'desert') ? WILDCALLED : CALLED)[what];
          const g = { i, home: i, what, d: deep, name, chain: group, nth: j, of: c.list.length, next, end: next == null ? end ?? null : null };
          gates.push(g);
          order({ what, role: 'chain', form: sky ? 'float' : p.y - landAt(p.x - p.hz * can[i].out[0], p.z + p.hx * can[i].out[0]) > 12 ? 'bracket' : wildLook() ? (themeName == 'winter' ? 'ice' : 'rock') : what == 'arch' ? (story.kind == 'old' ? 'old' : 'stone') : null, x: p.x, y: max(0, floor(p.y) - down(i)), z: p.z, k: can[i].k, hx: p.hx, hz: p.hz, w: can[i].out[0] + can[i].out[1] + 14, d: deep, h: 16 + down(i), i, i0: i - ceil(deep / 2), i1: i + ceil(deep / 2), deck: +p.y.toFixed(2), left: can[i].out[0] - 1, right: can[i].out[1] - 1, clear: 6, group, next: next != null ? { x: S[next].x, y: S[next].y + 4, z: S[next].z } : end ? { x: end.x, y: end.y + end.h * 0.8, z: end.z } : null, parts: CHAINPARTS[what], worth: 70 - j * 2, name });
        });
      }
    }

    // A gate the way comes through again, on another round.
    function rounds() {
      for (const g of gates.slice()) {
        const p = S[g.home];
        let best = null;
        const done = () => {
          if (best && !gates.some((q) => q.home == g.home && abs(q.i - best.i) < 20)) gates.push({ ...g, i: best.i, again: true, next: null, end: null });
          best = null;
        };
        for (let i = 0; i < n; i++) {
          const l = hypot(S[i].x - p.x, S[i].z - p.z);
          if (l > 5 || abs(S[i].y - p.y) > 3 || long(min(i, g.home), max(i, g.home)) < 40 || S[i].air) done();
          else if (!best || l < best.l) best = { i, l };
        }
        done();
      }
      gates.sort((a, b) => a.i - b.i);
      const been2 = new Set();
      for (const g of gates) (g.back = been2.has(g.home)), been2.add(g.home);
    }

    // ==== 7. the road's own big pieces ================================================================================
    function shapes() {
      const icy = themeName == 'winter' && wildLook(),
        set = ROLES[icy ? 'alpine' : lookName] ?? ROLES.wild;
      let last = null;
      moments.forEach((m, j) => {
        if (!['pipe', 'bank', 'loop'].includes(m.kind)) return;
        const before = moments[j - 1],
          same = last && before == last && last.kind == m.kind,
          up = sky || m.high,
          role = set[m.kind];
        m.role = { name: role[0], backing: role[1], lip: null, mouth: null, hoops: [], group: same ? last.role.group : ++groups, first: !same };
        if (up && ALOFT[m.kind] && !(m.kind == 'pipe' && themeName == 'winter')) (m.role.name = ALOFT[m.kind][0]), (m.role.backing = ALOFT[m.kind][1]);
        m.role.nth = same ? last.role.nth + 1 : 0;
        last = m;
        if (!m.fresh) {
          m.role.lip = role[2] ? role[2][(m.twin?.role?.nth ?? 0) % role[2].length] : null;
          return;
        }
        const [i0, i1] = m.fresh,
          run = long(i0, i1),
          sides = [0, 1].filter((e) => m.lip[e] >= 2.5),
          side = sides.length == 2 ? 2 : sides[0] ?? 2,
          mid = (i0 + i1) >> 1,
          common = { i: mid, i0, i1, x: S[mid].x, z: S[mid].z, hx: S[mid].hx, hz: S[mid].hz, k: turnTo(S[mid].hx, S[mid].hz), deck: +S[mid].y.toFixed(2), left: I[mid].edge[0], right: I[mid].edge[1], lip: m.lip.map((v) => +v.toFixed(1)), side, group: m.role.group, role: 'shape' };
        if (m.kind == 'loop') {
          if (m.some[0] > 0.3 || m.some[1] > 0.3) order({ ...common, what: 'wheel', form: role[1], y: max(0, floor(min(S[m.i0].y, S[m.i1].y)) - 2), w: 24, d: 6, h: 22, parts: 320, worth: 66, name: role[0] });
          return;
        }
        const lip = role[2][m.role.nth % role[2].length];
        m.role.lip = lip;
        if (sides.length) order({ ...common, what: 'lipwork', form: lip, y: floor(m.y + max(...m.lip)), w: 2, d: round(run), h: lip == 'trees' ? 9 : 3, parts: round(run * sides.length * (lip == 'trees' ? 1.2 : 2.4)) + 40 + sides.length * ceil(run / 13) * BEAT[lip][1], beat: 13, tall: 7, worth: 64.5, name: { battlement: 'battlement', balustrade: 'balustrade', trees: 'row of trees', boulders: 'boulders', icicles: 'icicles', ropes: 'ropes with flags' }[lip] });
        // Behind the wall, where there is room.
        const room = [0, 1].filter((e) => m.lip[e] >= 2.5 && m.some[e] > 0.4);
        const under = max(0, landAt(S[mid].x - S[mid].hz * 14, S[mid].z + S[mid].hx * 14));
        // (Land that comes up to the lip by itself needs nothing.)
        if (room.length && m.y + max(...m.lip) - under >= 4) order({ ...common, what: 'backing', form: m.role.backing, side: room.length == 2 ? 2 : room[0], y: under, w: 8, d: round(run), h: round(max(...m.lip) + (up ? 10 : 6)), parts: round((run * room.length * (max(...m.lip) + 6)) / 2.6) + 40, worth: 64, name: m.role.name });
        if (m.kind != 'pipe') return;
        // Arches from lip to lip in every second piece of a long pipe, so that it is dark and open by turns.
        const every = 10,
          hoops = [];
        let lasts = -99;
        for (let i = i0 + 3; i <= i1 - 3; i++) {
          const p = S[i],
            o = I[i],
            c = max(abs(p.hx), abs(p.hz));
          if (S[i].s - lasts < every || c < 0.93 || o.over || min(...o.lip) < 2.5 || abs(o.climb) > 0.35 || o.out[0] + o.out[1] > 30) continue;
          hoops.push(i), (lasts = S[i].s);
        }
        if (hoops.length && m.role.nth % 2 == 0) {
          m.role.hoops = hoops;
          order({ ...common, what: 'hoop', at: hoops, y: floor(m.y + max(...m.lip)), w: I[mid].out[0] + I[mid].out[1] + 4, d: 2, h: 6, clear: 7, parts: hoops.length * 130 + 60, worth: 65.5, name: 'arches from edge to edge' });
        }
        if (!same && i0 > 6 && i0 - m.i0 < 8) {
          m.role.mouth = role[3];
          const p = S[i0];
          order({ ...common, what: 'mouth', form: role[3], i: i0, i1: i0, x: p.x, z: p.z, y: max(0, floor(p.y) - 3), hx: p.hx, hz: p.hz, k: turnTo(p.hx, p.hz), deck: +p.y.toFixed(2), w: I[i0].out[0] + I[i0].out[1] + 10, d: 5, h: round(max(...m.lip)) + 9, clear: 7, parts: 320, worth: 65, name: { gatehouse: 'gate into the ditch', culvert: 'mouth of the channel', ice: 'mouth of ice', cave: 'cave mouth' }[role[3]] });
        }
      });
    }

    // ==== 8. what the eye goes to =====================================================================================
    // Small things already placed: one is used again where it is seen again.
    const small = [];
    let lastWhat = [];
    // How a moment sees a thing: the share of its samples, how well at best, and where first and last.
    const viewOf = (m, t) => {
      let c = 0,
        v = 0,
        top2 = 0,
        i0 = -1,
        i1 = -1,
        side = 0;
      const gap = t.step ?? 3;
      for (let i = m.i0; i <= m.i1; i++) {
        const e = t.sees.get(i);
        if (!e) continue;
        c++, (v += e), (top2 = max(top2, e));
        if (i0 < 0) i0 = i;
        i1 = i;
        side += (t.x - S[i].x) * -S[i].hz + (t.z - S[i].z) * S[i].hx > 0 ? 1 : -1;
      }
      return c ? { tiles: c * gap, v: v / c, top: top2, i0, i1, side: side > 0 ? 1 : 0, far: round(hypot(t.x - S[i1].x, t.z - S[i1].z)), end: i1 > m.i1 - 9 } : null;
    };
    function watch(t, i0 = 0, i1 = n - 1) {
      t.sees = new Map();
      t.step = 2;
      for (let i = i0; i <= i1; i += 2) {
        if (hypot(t.x - S[i].x, t.z - S[i].z) > 110) continue;
        const v = seenFrom(i, t.x, t.y, t.z, t.w, t.h, 45);
        if (v) t.sees.set(i, v);
      }
      return t;
    }
    // Mains and horizons are looked at every other tile as well, so that all is counted alike.
    function goals() {
      for (const t of [...marks, ...horizons]) if (!t.wide) {
        t.step = 2;
        t.sees = new Map();
        for (let i = 0; i < n; i += 2) {
          const v = seenFrom(i, t.x, t.y, t.z, t.w, t.h);
          if (v) t.sees.set(i, v);
        }
      } else t.step = 4;
      const enough = (m) => (tiny ? 6 : min(10, m.long * 0.5));
      moments.forEach((m, j) => {
        const cand = [];
        for (const t of marks) {
          const v = viewOf(m, t);
          if (v && v.tiles >= 6) cand.push({ t, v, w: v.top * 3 + v.v * 2 + v.tiles / m.long * 2 + (v.end ? 1.5 : 0), what: 'main' });
        }
        for (const t of horizons) {
          const v = viewOf(m, t);
          if (v && v.tiles >= 8) cand.push({ t, v, w: 2 + v.tiles / m.long * 2 + (v.end ? 0.5 : 0), what: 'skyline' });
        }
        const g = gates.find((q) => q.i > m.i0 + 8 && q.i <= m.i1 + 45 && S[q.i].s - S[m.i1].s < 45 && sightTo(m, q.i));
        if (g) cand.push({ t: { name: g.name, what: g.what, x: S[g.i].x, y: S[g.i].y, z: S[g.i].z }, gate: g, v: { far: round(max(0, long(m.i0, g.i))), tiles: round(m.long * 0.6), top: 1, end: true }, w: 4.4, what: 'gate' });
        cand.sort((a, b) => b.w - a.w);
        m.cand = cand.filter((c) => c.what == 'gate' || c.v.tiles >= enough(m) || c.v.top == 1);
        m.goal = m.cand[0] ?? null;
        m.also = cand.find((c) => c != m.goal && c.what != 'gate' && c.t != m.goal?.t) ?? null;
      });
      function sightTo(m, i) {
        for (const a of [m.i1 - 2, (m.i0 + m.i1) >> 1, m.i0 + 2]) {
          if (a >= i - 6 || a < 0) continue;
          const p = S[a],
            dx = S[i].x - p.x,
            dz = S[i].z - p.z,
            l = hypot(dx, dz);
          if (l < 80 && (dx * p.hx + dz * p.hz) / l > 0.85 && free(...eyeOf(a), S[i].x, S[i].y + 5, S[i].z)) return true;
        }
        return false;
      }
      // Then something small of its own for the moments that still have none, best where the last look falls.
      const cap2 = tiny ? 2 : 1e9;
      moments.forEach((m, j) => {
        if (m.goal || m.kind == 'loop' || m.kind == 'climb' || m.kind == 'jump') return;
        const seen = small.map((t) => ({ t, v: viewOf(m, t) })).filter((q) => q.v && q.v.tiles >= 7 && q.v.top >= 0.6).sort((a, b) => b.v.v * b.v.tiles - a.v.v * a.v.tiles)[0];
        if (seen) {
          m.goal = { ...seen, what: 'lesser', again: true };
          return;
        }
        if (small.length >= cap2 && j < moments.length - 1) return; // (the drive never ends on nothing)
        const t = smallFor(m, j);
        if (t) m.goal = { t, v: viewOf(m, t), what: 'lesser' };
      });
      moments.forEach(settle);
    }
    // The piece of the road's own (wheel, hoop...) that a moment goes through, on whichever round it was ordered.
    const pieceAt = (m, what) => orders.find((o) => {
      if (o.what != what || o.role != 'shape') return false;
      for (let i = m.i0; i <= m.i1; i++) if (first[i] >= o.i0 && first[i] <= o.i1) return true;
      return false;
    });
    // Whether what a goal looks at is among the orders (after the budget some are not).
    const lives = (g) => (g.what == 'gate' ? orders.some((o) => o.role == 'chain' && o.i == g.gate.home) : g.t.group == null || orders.some((o) => o.group == g.t.group));
    // A moment without a goal, or whose goal was too dear: the next best, the builder's own things, the road below, or what
    // its own walls carry. Else it is quiet.
    function settle(m) {
      if (m.goal && lives(m.goal)) return;
      m.goal = m.cand?.find(lives) ?? null;
      if (m.goal) return;
      const known = small.map((t) => ({ t, v: viewOf(m, t), what: 'lesser', again: true })).filter((q) => q.v && q.v.tiles >= 7 && q.v.top >= 0.6 && lives(q)).sort((a, b) => b.v.v * b.v.tiles - a.v.v * a.v.tiles)[0];
      if (known) {
        m.goal = known;
        return;
      }
      let best = null;
      for (const e of own.values()) {
        if (e.n < 24 || e.y1 - e.y0 < 5) continue;
        const t = (e.t ??= watch({ x: e.x, y: e.y0, z: e.z, w: 8, h: e.y1 - e.y0 + 1, name: 'what the builder put there', what: 'own' })),
          v = viewOf(m, t);
        if (v && v.tiles >= 7 && (!best || v.v > best.v.v)) best = { t, v, what: 'own' };
      }
      const mine = (what) => pieceAt(m, what);
      if (best) m.goal = best;
      else if (m.reveal >= 3) m.goal = { what: 'road', t: { name: 'the road further on', x: null }, v: { tiles: round(m.long * 0.5), side: lookSide[m.best] > 0 ? 1 : 0, far: null, top: 0.6 } };
      else if (mine('wheel')) m.goal = { what: 'ring', t: { name: mine('wheel').name }, v: { tiles: round(m.long) } };
      else if (m.role?.hoops.length > 1 && mine('hoop')) m.goal = { what: 'hoops', t: { name: 'one arch after the other' }, v: { tiles: round(m.long) } };
      else if (m.role && mine('lipwork')) m.goal = { what: 'edge', t: { name: BEAT[mine('lipwork').form][0] }, v: { tiles: round(m.long) } };
    }
    // A small thing in the line of the moment's last look.
    function smallFor(m, j) {
      const eyes = [];
      const from = m.kind == 'bend' ? m.i0 + floor((m.i1 - m.i0) * 0.45) : m.i0 + floor((m.i1 - m.i0) * 0.25);
      for (let i = from; i <= m.i1; i += 2) if (abs(I[i].climb) < 0.8) eyes.push(i);
      if (eyes.length < 3) return null;
      const area = areas.find((a) => m.i0 >= a.i0 && m.i0 <= a.i1) ?? areas[0],
        place = SMALL[area.place] ? area.place : themeName == 'desert' ? 'dunes' : 'wild',
        up = m.high || sky,
        pool = up ? ISLES : SMALL[place];
      // (On a long map, or a moment that is short, what costs little.)
      let list = pool.map((q, k) => [q, r() + (lastWhat.includes(q.at(-1)) ? 2 : 0) + (up ? 0 : max(0, q[4] / max(dear(m), 30) - 1) * 1.5)]).sort((a, b) => a[1] - b[1]).map((q) => q[0]);
      const aims = [m.i1, eyes[eyes.length >> 1], eyes[0]];
      for (const pick of list.slice(0, 3)) {
        let w, e, h, parts, name;
        if (!up) [, w, e, h, parts, name] = pick;
        else (w = e = 14), (h = 14), (parts = round(clamp(dear(m), 130, 300))), (name = sky ? pick[1] : pick[1].replace('an island', 'a rock stack'));
        if (!up && themeName == 'winter' && name == 'a group of trees') name = 'a group of firs';
        let best = null;
        for (const a of aims) {
          const p = S[a];
          for (let l = 12; l <= (up ? 58 : 50); l += 4)
            for (const u of m.side == null ? [0, 0.12, -0.12, 0.26, -0.26, 0.42, -0.42] : m.side ? [0.15, 0.3, 0.45, 0.6, 0] : [-0.15, -0.3, -0.45, -0.6, 0]) {
              const x = round(p.x + p.hx * l - p.hz * u * l),
                z = round(p.z + p.hz * l + p.hx * u * l);
              if (!roomFor(x, z, max(w, e), max(w, e), up ? 2 : 1.5)) continue;
              const q = at(x, z),
                ground = landAt(x, z),
                levels = sky ? [round(p.y) - 3, round(p.y)] : up ? [round(p.y) - 2, round(p.y) + 2] : [ground, max(ground, min(by[q], ground + 5))];
              for (const y of levels) {
                if (sightIn(x - w / 2, z - e / 2, x + w / 2, z + e / 2, y + h)) break;
                if (!boxFree(x, z, w, e, sky ? y - 10 : ground, y + h)) continue;
                let v = 0,
                  c = 0;
                for (const i of eyes) {
                  const b = seenFrom(i, x, y, z, w, h, 45);
                  if (b) c++, (v += b);
                }
                if (c * 2 < min(8, m.long * 0.4)) continue;
                v = (v / eyes.length) * 8 - l * 0.02 - (y - ground) * (up ? 0 : 0.1) + r() * 0.6;
                if (!best || v > best.v) best = { v, x, z, y, ground };
                break;
              }
            }
        }
        if (!best) continue;
        const form = up ? pick[0] : null,
          t = watch({ x: best.x, y: best.y, z: best.z, w, d: e, h, name, what: up ? (sky ? 'island' : 'stack') : pick[0], group: ++groups });
        small.push(t);
        stands.push({ x: t.x, z: t.z, w: w + 2, d: e + 2 });
        lastWhat = [name, ...lastWhat].slice(0, 2);
        const dx = S[m.i1].x - t.x,
          dz = S[m.i1].z - t.z,
          l = hypot(dx, dz) || 1,
          base = { group: t.group, x: t.x, z: t.z, w, d: e, hx: dx / l, hz: dz / l, k: turnTo(dx, dz), i: m.i1, i0: m.i0, i1: m.i1, moment: j };
        // (Rock that would not reach the ground is an island.)
        const hangs = up && t.y - best.ground > 40;
        if (hangs && !sky) t.name = name.replace('a rock stack', 'an island');
        if (sky || hangs) order({ ...base, what: 'island', form, role: 'island', y: t.y, h: 14, parts, worth: 50, name: t.name });
        else if (up) order({ ...base, what: 'stack', form, role: 'lesser', y: t.y - min(t.y - best.ground, 40), h: min(t.y - best.ground, 40) + 4, rise: 4, parts: min(round(14 * min(40, max(6, t.y - best.ground)) * 1.3) + 120, round(max(420, dear(m)))), worth: 50, name });
        else order({ ...base, what: pick[0], role: 'lesser', y: t.y, h, minH: round(h * 0.7), foot: t.y - best.ground, parts, worth: 48, name });
        return t;
      }
      return null;
    }

    // ==== 9. high roads, the sky, and no room =========================================================================
    function reachUp() {
      let lastS = -99,
        e = r.int(0, 1);
      moments.forEach((m, j) => {
        if ((tiny && j % 2) || m.kind == 'climb' || !m.fresh || m.twin) return;
        // Beside a high road rock comes up to the deck and over it; where nothing stands in the way of a corner.
        if ((m.high || sky) && !m.none && m.kind != 'loop') {
          const list = [];
          for (let i = m.i0 + 4; i <= m.i1 - 2 && list.length < (m.long > 30 ? 2 : 1); i += 2) {
            if (S[i].s - lastS < (sky ? 34 : 24)) continue;
            const outer = m.kind == 'bend' ? (m.dir == 'left' ? 1 : 0) : e;
            for (const side of [outer, 1 - outer]) {
              const [a, b] = right(i, side ? 1 : -1),
                w = 12;
              let done = false;
              for (const off of sky ? [6, 12, 18] : [2, 5, 9]) {
                const u = I[i].out[side] + off + w / 2,
                  x = round(S[i].x + a * u + S[i].hx * 8),
                  z = round(S[i].z + b * u + S[i].hz * 8),
                  ground = landAt(x, z),
                  y = floor(S[i].y),
                  rise = r.int(5, 11);
                if (!roomFor(x, z, w, w, 1) || sightIn(x - 6, z - 6, x + 6, z + 6, y + rise) || !boxFree(x, z, w, w, sky ? y - 12 : max(ground, y - 44), y + max(rise, 12))) continue;
                stands.push({ x, z, w, d: w });
                const base = { x, z, w, d: w, hx: -a, hz: -b, k: turnTo(-a, -b), i, i0: m.i0, i1: m.i1, deck: +S[i].y.toFixed(2), moment: j, group: ++groups };
                if (sky || y - ground > 44) {
                  const f = r.pick(ISLES);
                  order({ ...base, what: 'island', form: f[0], role: 'island', y: y + r.int(-2, 3), h: 14, parts: 280, worth: 44, name: f[1] });
                  list.push({ side, name: f[1] });
                } else {
                  order({ ...base, what: 'stack', role: 'near', y: max(ground, y - 44), h: y - max(ground, y - 44) + rise, rise, parts: round(12 * min(44, y - ground + rise) * 1.3) + 90, worth: 56, name: 'rock that stands over the road' });
                  list.push({ side, name: 'a rock stack up to ' + rise + ' over the deck' });
                }
                done = true;
                break;
              }
              if (done) {
                (lastS = S[i].s), (e = 1 - side);
                break;
              }
            }
          }
          if (list.length) m.beside = list;
          // The road shows what carries it.
          if (m.high && m.kind == 'straight' && m.long > 24 && !gates.some((g) => g.i >= m.i0 - 12 && g.i <= m.i1 + 12)) {
            const i = (m.i0 + m.i1) >> 1,
              o = I[i],
              p = S[i],
              g = [0, 1].every((side) => {
                const [a, b] = right(i, side ? 1 : -1),
                  x = p.x + a * (o.out[side] + 3),
                  z = p.z + b * (o.out[side] + 3);
                return !roadIn(x - 2, z - 2, x + 2, z + 2) && !sightIn(x - 2, z - 2, x + 2, z + 2, p.y + 14);
              });
            if (g && !o.over && max(abs(p.hx), abs(p.hz)) > 0.92) {
              order({ what: 'pylon', role: 'near', x: p.x, z: p.z, y: max(0, landAt(p.x, p.z), floor(p.y) - 44), hx: p.hx, hz: p.hz, k: turnTo(p.hx, p.hz), i, i0: m.i0, i1: m.i1, deck: +p.y.toFixed(2), left: o.out[0], right: o.out[1], w: o.out[0] + o.out[1] + 12, d: 6, h: min(44, floor(p.y)) + 16, clear: 7, parts: 420, worth: 57, moment: j, name: 'bridge tower' });
              m.pylon = i;
            }
          }
        }
        if (m.high) order({ what: 'trestle', role: 'near', x: S[m.i0].x, z: S[m.i0].z, hx: S[m.i0].hx, hz: S[m.i0].hz, k: turnTo(S[m.i0].hx, S[m.i0].hz), y: max(0, floor(m.y) - 40), i: m.i0, i0: m.i0, i1: m.i1, deck: +m.y.toFixed(2), left: I[m.i0].edge[0], right: I[m.i0].edge[1], w: round(m.wide), d: round(m.long), h: min(40, floor(m.y)), parts: round(m.long * 4) + 30, worth: 40, moment: j, name: 'what carries the road' });
        // No room on either side: over and under the road.
        if (m.none && m.kind != 'loop' && m.kind != 'jump' && m.kind != 'climb') near2(m, j);
      });
    }
    function near2(m, j) {
      const got = [];
      let lastS = -99;
      const legs = (i) => {
        // The nearest free ground on both sides, up to 16 tiles out.
        const p = S[i],
          y = floor(p.y),
          out = [];
        for (const e of [0, 1]) {
          const [a, b] = right(i, e ? 1 : -1);
          for (let u = I[i].edge[e] + 1.5; u < 17; u += 0.5) {
            let ok = true;
            for (const v of [-1, 1]) for (const t of [0, 2]) {
              const q = at(p.x + a * (u + t) + p.hx * v, p.z + b * (u + t) + p.hz * v);
              if (q < 0 || (high[q] >= y - 5 && low[q] <= y + 14) || look[q] < y + 8) ok = false;
            }
            if (ok) {
              out.push(u);
              break;
            }
          }
        }
        return out.length == 2 && out[0] + out[1] < 30 ? out : null;
      };
      for (let i = m.i0 + 3; i <= m.i1 - 2; i++) {
        const o = I[i],
          p = S[i];
        if (S[i].s - lastS < 14 || p.air || abs(o.climb) > 0.35) continue;
        const base = { x: p.x, z: p.z, hx: p.hx, hz: p.hz, k: turnTo(p.hx, p.hz), i, i0: m.i0, i1: m.i1, deck: +p.y.toFixed(2), moment: j, group: -1 };
        if (o.over >= 6) {
          const form = themeName == 'winter' ? 'icicles' : lookName == 'wild' || lookName == 'wildSand' ? 'vines' : 'lanterns';
          order({ ...base, what: 'fringe', role: 'near', form, y: floor(p.y) + o.over, w: round(o.edge[0] + o.edge[1]), d: 10, h: min(2, o.over - 5), clear: 5, left: o.edge[0], right: o.edge[1], parts: 30, worth: 45, name: form + ' under the upper road' });
          got.push(form), (lastS = S[i].s);
          continue;
        }
        if (gates.some((g) => abs(g.i - i) < 20) || max(abs(p.hx), abs(p.hz)) < 0.92) continue;
        const l = legs(i);
        if (!l) continue;
        let bad = false;
        for (let t = -l[0]; t <= l[1] && !bad; t++) for (let h = 5; h < 11; h++) if (has(p.x - p.hz * t, floor(p.y) + h, p.z + p.hx * t)) bad = true;
        if (bad) continue;
        const what = got.filter((q) => q == 'bridge').length || i % 2 ? 'arch' : 'bridge';
        order({ ...base, what, role: 'near', y: max(0, floor(p.y) - 5), w: l[0] + l[1] + 6, d: 4, h: 18, clear: 7, left: l[0], right: l[1], parts: what == 'arch' ? 230 : 200, worth: 59, name: what == 'arch' ? 'narrow arch over the road' : 'footbridge over the road' });
        got.push(what), (lastS = S[i].s + 10);
      }
      m.over = got;
    }

    // ==== 10. sides, and how it feels ==================================================================================
    function sides() {
      let closed = 0, // tiles closed on both sides so far
        open2 = 0; // views one after the other
      const usual = moments.map((m) => m.reveal).sort((a, b) => a - b)[moments.length >> 1];
      moments.forEach((m, j) => {
        const area = areas.find((a) => m.i0 >= a.i0 && m.i0 <= a.i1) ?? areas[0],
          home = HOME.has(area.place) && m.y < 16 && !sky,
          prev = moments[j - 1],
          v = m.goal?.v,
          t = m.goal?.t,
          hill = { h: r.int(6, 9), from: r.int(0, 2), what: 'hill' },
          hedge = { h: r.int(3, 5), from: r.int(1, 3), what: 'hedge' },
          verge = { h: 1, from: 1, what: 'verge' },
          open = { h: 0, from: 0, what: 'open' };
        m.place = area.place;
        // Something to look at to one side: that side opens. What there is to see makes the view, not what came before.
        let view = null;
        const wide = [m.goal, m.also].find((g) => g && (g.what == 'skyline' || g.what == 'main') && g.v.v < 0.75 && g.v.tiles >= 10);
        // The land closes after two views, or none of them is one.
        if (wide && open2 < 3) view = { side: wide.v.side, what: 'the ' + wide.t.name, i0: wide.v.i0, i1: wide.v.i1 };
        else if (open2 >= 2) view = null;
        else if (m.reveal >= max(5, usual) && prev?.view?.what != 'the road further on') view = { side: lookSide[m.best] > 0 ? 1 : 0, what: 'the road further on', i0: max(m.i0, m.best - 12), i1: min(m.i1, m.best + 12) };
        else if (water && !m.role) {
          let c = 0,
            side = 0;
          for (let i = m.i0; i <= m.i1; i++) {
            const dx = water.x - S[i].x,
              dz = water.z - S[i].z,
              l = hypot(dx, dz);
            if (l < water.r + 26 && (dx * S[i].hx + dz * S[i].hz) / l > 0.3) c++, (side += dx * -S[i].hz + dz * S[i].hx > 0 ? 1 : -1);
          }
          if (c >= 12) view = { side: side > 0 ? 1 : 0, what: 'the water', i0: m.i0, i1: m.i1 };
        }
        if (view && (m.room[view.side] < 0.3 || (m.side != null && view.side != m.side))) view = null;
        const passes = gates.filter((g) => g.i >= m.i0 && g.i <= m.i1);
        let feel, a, b;
        if (m.kind == 'loop') (feel = 'over'), (a = b = open);
        else if (m.kind == 'jump') (feel = 'leap'), (a = b = open);
        else if (m.kind == 'climb') (feel = 'climb'), (a = b = open);
        else if (m.kind == 'pipe') (feel = 'inside'), (a = b = { h: round(max(...m.lip)) + r.int(1, 3), from: 0, what: m.role.backing });
        else if (m.kind == 'bank') {
          feel = 'bank';
          const w = { h: round(max(...m.lip)) + r.int(2, 5), from: 0, what: m.role.backing };
          [a, b] = m.side ? [w, open] : [open, w];
        } else if (m.kind == 'bend') {
          feel = view ? 'view' : 'swing';
          const out = m.dir == 'left' ? 1 : 0;
          [a, b] = out ? [verge, hill] : [hill, verge];
          if (view && view.side == out) [a, b] = out ? [verge, open] : [open, verge];
        } else if (passes.length) {
          feel = 'through';
          const w = home ? { h: 8, from: 2, what: 'houses' } : hedge;
          (a = w), (b = home ? { ...w } : { ...hedge, h: r.int(3, 6) });
        } else if (m.kind == 'wide') (feel = view ? 'view' : 'bowl'), (a = hill), (b = home ? { h: 8, from: 3, what: 'houses' } : { ...hill, h: r.int(5, 8) });
        else if (view) feel = 'view';
        else if (home && m.long >= 16 && m.room[0] > 0.5 && m.room[1] > 0.5) (feel = 'street'), (a = { h: 9, from: 2, what: 'houses' }), (b = { h: 9, from: 3, what: 'houses' });
        else if (m.long > 26) (feel = 'lane'), ([a, b] = r() < 0.5 ? [hill, hedge] : [hedge, hill]);
        else (feel = 'tight'), (a = hedge), (b = { ...hedge, h: r.int(3, 5) });
        if (view && !a) [a, b] = view.side ? [hedge, open] : [open, hedge];
        else if (view && view.side && b.what != 'open' && feel != 'swing' && !m.role) b = m.kind == 'wide' ? open : b;
        if (view && m.kind == 'wide') view.side ? (b = open) : (a = open);
        m.sides = [{ ...a }, { ...b }];
        // High up there is no hill beside the road, and in the sky no land at all.
        m.sides.forEach((q, e) => {
          if (m.room[e] < 0.35) m.some[e] > 0.5 && !m.role ? ((q.h = min(q.h, 3)), (q.what = q.what == 'open' ? 'open' : 'narrow hedge')) : ((q.what = 'none'), (q.h = 0));
          else if (sky) (q.what = m.beside?.some((c) => c.side == e) ? 'islands' : 'sky'), (q.h = 0);
          else if (m.high && ['hill', 'hedge', 'houses'].includes(q.what)) {
            const c = m.beside?.find((w) => w.side == e);
            (q.what = c ? 'rock' : 'open'), (q.h = c ? 7 : 0);
          }
        });
        if (m.twin?.sides) {
          m.sides = m.twin.sides.map((q) => ({ ...q }));
          if (m.turned) m.sides.reverse();
          if (view && m.sides[view.side].h >= 3) (view = null), feel == 'view' && (feel = m.kind == 'bend' ? 'swing' : passes.length ? 'through' : 'lane');
        }
        m.feel = feel;
        m.passes = passes;
        if (m.none) m.feel = m.role || feel == 'leap' || feel == 'climb' ? feel : 'canyon';
        m.view = view;
        // Closed for long enough: the side that has more to see opens for a while.
        const shut = m.sides.every((q) => q.h >= 3);
        closed = shut ? closed + m.long : 0;
        if (shut && closed > CLOSED && !m.role && !m.twin) {
          const e = v?.side != null && m.room[v.side] > 0.4 ? v.side : m.room[0] > m.room[1] ? 0 : 1;
          if (m.room[e] > 0.4) {
            m.sides[e] = { h: 0, from: 0, what: 'open' };
            m.feel = m.goal ? 'view' : m.feel;
            m.view = { side: e, what: t ? (/^(a|an|the|one|what) /.test(t.name) ? t.name : 'the ' + t.name) : 'open country', i0: m.i0, i1: m.i1 };
            closed = 0;
          }
        }
        if (m.view && !m.view.what) m.view = null;
        m.closed = closed;
        open2 = m.view ? open2 + 1 : 0;
        m.wood = tiny ? 0.4 : { forest: 1, clearing: 0.45, canyon: 0.5, heights: 0.7, shore: 0.6, quay: 0.35, village: 0.4, oasis: 1, fields: 0.35, castle: 0.7, ruins: 0.8, dunes: 0.25 }[area.place] ?? 0.6;
        m.quiet = !passes.length && !m.role && (m.feel == 'view' || m.feel == 'bowl' || m.feel == 'swing') && !home && !m.high && !sky;
        // The road's own colour: earth in the country, stone where people built; snow and sand have one for all.
        m.road = themeName == 'winter' ? 1 : themeName == 'desert' ? 3 : BUILT.has(area.place) ? 1 : 3;
      });
      // The first moment has the landmark in sight or starts inside something.
      const f = moments[0];
      if (!f.goal && !f.role && f.room[0] > 0.5 && f.room[1] > 0.5 && !f.high && !sky) (f.feel = 'tight'), (f.sides = [{ h: 5, from: 1, what: 'hedge' }, { h: 5, from: 1, what: 'hedge' }]);
      // A few quiet places are where the animals are.
      const herd = [];
      for (const m of moments) if (m.quiet && (!herd.length || m.i0 - herd.at(-1).i1 > 120)) herd.push(m);
      for (const m of herd) m.herd = true;
    }

    // ---- lines of sight that land and woods must leave free ----
    // Lowest layer of each column a line passes at: from the driver to two thirds of the thing's height, and down to the
    // road further on where that is the view.
    const cap = new Int16Array(N).fill(32767);
    function lines() {
      const ray = (i, x, y, z, stop, half) => {
        const [ex, ey, ez] = eyeOf(i),
          dx = x - ex, dy = y - ey, dz = z - ez,
          l = hypot(dx, dz),
          nx = -dz / l,
          nz = dx / l;
        for (let t = 4; t < l - stop; t += 0.8)
          for (let u = -half; u <= half; u += 0.9) {
            const f = (u * t) / l,
              q = at(ex + (dx * t) / l + nx * f, ez + (dz * t) / l + nz * f);
            if (q >= 0) cap[q] = min(cap[q], max(0, floor(ey + (dy * t) / l)));
          }
      };
      for (const m of moments) {
        const g = m.goal;
        if (g?.t?.sees && g.what != 'own')
          for (let i = m.i0; i <= m.i1; i++) {
            const v = g.t.sees.get(i);
            if (v >= 0.6 || (v && m.view)) ray(i, g.t.x, g.t.y + g.t.h * 0.6, g.t.z, max(g.t.w, g.t.d) / 2 + 3, min(g.t.w, 20) / 2);
          }
        if (m.view?.what == 'the road further on')
          for (let i = m.view.i0; i <= m.view.i1; i += 6) {
            const e = eyeOf(i);
            for (let j = 0; j < n; j += 12) {
              if (j > i - 12 && j < i + 40) continue;
              const dx = S[j].x - e[0],
                dz = S[j].z - e[2],
                l = hypot(dx, dz);
              if (l < 22 || l > 90 || (dx * S[i].hx + dz * S[i].hz) / l < 0.77 || !free(e[0], e[1] + 0.4, e[2], S[j].x, S[j].y + 1.3, S[j].z)) continue;
              ray(i, S[j].x, S[j].y + 1, S[j].z, 3, 1);
            }
          }
      }
    }

    // ==== 11. colours ==================================================================================================
    function colours() {
      const ground = GROUND[themeName] ?? 36,
        fit = (LEAVES[themeName] ?? LEAVES.meadow).filter((q) => apart(q[0], ground) >= 22),
        one = r.pick(fit),
        // A second kind only in one other area, near the first in colour.
        two = areas.length > 1 ? fit.filter((q) => q != one).sort((a, b) => apart(a[0], one[0]) - apart(b[0], one[0]))[0] ?? null : null,
        row = d.looks?.[lookName],
        L = row ? r.pick(row) : null;
      return { ground, wood: { color: one[0], name: one[1], apart: round(apart(one[0], ground)) }, second: two ? { color: two[0], name: two[1], area: areas.length >> 1 } : null, stone: L?.stone ?? (themeName == 'desert' ? 3 : 1), roof: L?.roof ?? 33, accent: L?.cloth ?? 33, row: row ? row.indexOf(L) : 0 };
    }

    // ==== 12. the budget ===============================================================================================
    // What the pieces may cost, and what is left for land and woods. The least worthy go first; a moment never gets more than
    // its share, but the landmarks are paid from the whole map's.
    function budget() {
      const per = moments.map((m) => round(clamp(m.long * 34, 420, 1800))),
        spent = moments.map(() => 0);
      let all = 0;
      for (const m of moments) if (m.goal?.what == 'lesser') for (const o of orders) if (o.group == m.goal.t.group) o.worth = max(o.worth, 62);
      orders.sort((a, b) => b.worth - a.worth || a.i - b.i);
      for (const o of orders) o.moment ??= momentOf[clamp(o.i, 0, n - 1)];
      const kept = new Set(),
        isBig = (o) => o.role == 'main' || o.role == 'skyline' || o.worth >= 98,
        take = (o, cap) => {
          const j = o.moment;
          if (kept.has(o) || all + o.parts > most || spent[j] + o.parts > cap) return;
          kept.add(o);
          all += o.parts;
          if (!isBig(o)) spent[j] += o.parts;
        };
      // First the great things: the story's own, then every second landmark and the ones between, each with its ground or not
      // at all, and the skylines. Then each moment its even share, then what is over by worth.
      const turns = [...marks.filter((m, k) => k % 2 == 0), ...marks.filter((m, k) => k % 2), ...horizons];
      for (const m of turns) {
        const whole = orders.filter((o) => o.group == m.group && isBig(o));
        if (all + whole.reduce((a, o) => a + o.parts, 0) <= most * 0.62) for (const o of whole) take(o, 1e9);
      }
      const rest = most - all,
        even = moments.map((m) => (rest * m.long) / length);
      for (const o of orders) if (!isBig(o)) take(o, min(per[o.moment], even[o.moment]));
      for (const o of orders) if (!isBig(o)) take(o, per[o.moment]);
      // A landmark without its ground is none, nor ground without its landmark.
      for (const m of marks) {
        const own = orders.filter((o) => o.group == m.group);
        if (!own.filter(isBig).every((o) => kept.has(o))) for (const o of own) if (kept.delete(o)) all -= o.parts;
      }
      const dropped = orders.length - kept.size;
      orders.splice(0, orders.length, ...orders.filter((o) => kept.has(o)));
      const alive = (g) => orders.some((o) => o.group == g);
      for (const list of [marks, horizons]) for (let k = 0; k < list.length; k++) if (!alive(list[k].group)) list.splice(k--, 1);
      for (const a of areas) if (a.mark && !marks.includes(a.mark)) a.mark = null;
      // What is left of a chain is counted anew, each looking at the next.
      for (let k = gates.length - 1; k >= 0; k--) if (!orders.some((o) => o.role == 'chain' && o.i == gates[k].home)) gates.splice(k, 1);
      for (const g of gates) {
        if (g.again) continue;
        const row = gates.filter((q) => q.chain == g.chain && !q.again).sort((a, b) => a.i - b.i),
          k = row.indexOf(g),
          o = orders.find((q) => q.role == 'chain' && q.i == g.i),
          to = row[k + 1];
        (g.nth = k), (g.of = row.length);
        if (to && g.next != to.i && long(g.i, to.i) <= 60) (g.next = to.i), (o.next = { x: S[to.i].x, y: S[to.i].y + 4, z: S[to.i].z });
        else if (!to && g.next != null) (g.next = null), (o.next = null);
      }
      for (const m of moments) {
        for (const e of ['over', 'beside']) if (m[e] && !orders.some((o) => o.moment == m.n && o.role != 'shape' && (e == 'over' ? o.group == -1 : o.what == 'stack' || o.what == 'island'))) m[e] = null;
        if (m.pylon && !orders.some((o) => o.what == 'pylon' && o.i == m.pylon)) m.pylon = null;
        if (m.role) {
          const has2 = (w) => pieceAt(m, w);
          const hoop = has2('hoop');
          m.role.hoops = hoop ? hoop.at.filter((i) => { for (let e = m.i0; e <= m.i1; e++) if (abs(first[e] - i) < 3) return true; return false; }) : [];
          if (!has2('mouth')) m.role.mouth = null;
          if (!has2('lipwork')) m.role.lip = null;
        }
        if (m.also && !lives(m.also)) m.also = null;
        settle(m);
        if (!m.goal && m.n == moments.length - 1) m.goal = { what: 'finish', t: { name: 'the finish' }, v: { tiles: round(m.long) } };
      }
      const land = round((limit - all) * 0.72);
      const left = { sets: most - all, land, woods: limit - all - land };
      return {
        limit, sets: all, most, dropped, land, woods: limit - all - land,
        moment: moments.map((m, j) => ({ sets: spent[j], land: round((land * m.long) / length), woods: round(((limit - all - land) * m.long) / length) })),
        // The hard stop: what of (sets, land, woods) may still be laid. False: not one part more.
        spend(what, parts) {
          if (left[what] < parts) return false;
          left[what] -= parts;
          return true;
        },
        left: () => ({ ...left }),
      };
    }

    // ==== the script ===================================================================================================
    landmarks();
    lake();
    skylines();
    chains();
    // Nothing else stands in a gate's legs or in the water.
    for (const o of orders) if (o.role == 'chain') stands.push({ x: o.x, z: o.z, w: o.k % 2 ? o.w : o.d + 2, d: o.k % 2 ? o.d + 2 : o.w });
    if (water) stands.push({ x: water.x, z: water.z, w: water.r * 1.8, d: water.r * 1.8 });
    rounds();
    shapes();
    goals();
    reachUp();
    const colour = colours();
    const money = budget();
    sides();
    lines();
    // What runs along the road gets the road itself, one entry for each sample.
    const FOLLOWS = new Set(['lipwork', 'backing', 'hoop', 'wheel', 'trestle', 'ribs', 'gallery', 'skybridge', 'mouth']);
    const f2 = (v) => +v.toFixed(2);
    for (const o of orders) {
      if (FOLLOWS.has(o.what)) {
        (o.i0 = clamp(o.i0, 0, n - 1)), (o.i1 = clamp(o.i1, 0, n - 1));
        o.path = [];
        for (let i = o.i0; i <= o.i1; i++) o.path.push({ x: f2(S[i].x), y: f2(S[i].y), z: f2(S[i].z), hx: f2(S[i].hx), hz: f2(S[i].hz), left: I[i].edge[0], right: I[i].edge[1], out: I[i].out.slice(), lip: I[i].lip.map(f2) });
      }
      o.theme = themeName;
      o.look ??= HOME.has(areas.find((a) => o.i >= a.i0 && o.i <= a.i1)?.place) && story.townLook ? story.townLook : lookName;
      (o.stone = colour.stone), (o.roof = colour.roof), (o.accent = colour.accent), (o.stock = !!d.stock);
    }

    const met = new Set();
    for (const m of moments) if (m.goal) (m.goal.again = met.has(m.goal.t)), met.add(m.goal.t);

    // ---- told in plain words ----
    const the = (name) => (/^(a|an|the|one|what) /.test(name) ? name : 'the ' + name);
    const sideSaid = (q) => ({ hill: 'hill ' + q.h, hedge: 'trees on a bank ' + q.h, 'narrow hedge': 'narrow bank ' + q.h, verge: 'low', open: 'open', houses: 'houses', none: 'no room', sky: 'sky', islands: 'island', rock: 'rock', castlewall: 'castle wall', dam: 'dam', glacier: 'ice', aqueduct: 'aqueduct', terrace: 'terraces' })[q.what] ?? q.what;
    const FEEL = { through: 'through', tight: 'close', lane: 'lane', view: 'view', swing: 'bend', bowl: 'square', inside: 'inside', bank: 'wall ride', leap: 'jump', over: 'loop', street: 'street', canyon: 'between roads' };
    function sayMoment(m) {
      const bits = [`${String(round(S[m.i0].s)).padStart(5)}-${String(round(S[m.i0].s + m.long)).padEnd(5)} ${(m.long / 11).toFixed(1)} s  ${m.feel == 'climb' ? (m.rise > 0 ? 'up the wall' : 'down the wall') : FEEL[m.feel] ?? m.feel}${m.kind == 'bend' ? (m.feel == 'swing' ? ' ' : ' from a bend ') + m.dir : ''}`];
      if (m.high) bits[0] += `, ${round(m.y)} up`;
      if (m.role) bits.push(`the ${m.role.name}${m.role.nth ? ' goes on' : ''}` + (m.role.mouth ? `, in by the ${{ gatehouse: 'gate', culvert: 'culvert', ice: 'ice mouth', cave: 'cave mouth' }[m.role.mouth]}` : '') + (m.role.hoops.length ? `, ${m.role.hoops.length} arch${m.role.hoops.length > 1 ? 'es' : ''} over it` : '') + (m.role.lip ? `, ${m.role.lip == 'ropes' ? 'ropes with flags' : m.role.lip} on the edge` : ''));
      if (m.kind != 'loop') bits.push(`left ${sideSaid(m.sides[0])}, right ${sideSaid(m.sides[1])}`);
      if (m.passes.length) bits.push('under ' + m.passes.map((g) => the(g.name) + (g.back ? ' again' : g.of > 1 ? ` (${g.nth + 1} of ${g.of})` : '')).join(', then '));
      if (m.over?.length) bits.push('over the road: ' + m.over.join(', '));
      if (m.beside?.length) bits.push('beside: ' + m.beside.map((b) => b.name).join(', '));
      if (m.pylon) bits.push('through a bridge tower');
      if (m.view) bits.push(`opens ${m.view.side ? 'right' : 'left'} to ${m.view.what}`);
      if (m.herd) bits.push('animals');
      const g = m.goal;
      bits.push(g ? `eye: ${the(g.t.name)}${g.v.far ? `, ${g.v.far} away` : ''}${g.again ? ' again' : ''}` + (g.what == 'main' || g.what == 'skyline' || g.what == 'lesser' ? ` (${round(min(g.v.tiles, m.long))} tiles)` : '') : m.kind == 'jump' ? 'eye: the landing' : m.kind == 'climb' ? (m.rise > 0 ? 'eye: the edge above' : 'eye: the ground below') : m.kind == 'bend' ? 'eye: the bend ahead' : 'quiet');
      return bits.join(' | ');
    }
    function say() {
      const head = [`${story.name}${sky ? ', in the sky' : ''}${tiny ? ', a short one' : ''}: ${round(length)} tiles, ${moments.length} moments, ${areas.map((a) => a.place).join(' > ')}; ${colour.wood.name}, look ${lookName}; ${money.sets} parts ordered`];
      for (const m of marks) head.push(`  landmark: ${m.name} at ${m.x},${m.y},${m.z}, seen in ${m.st.length} stretches, ${round((100 * m.sees.size * 2) / n)} % of the drive`);
      for (const m of horizons) head.push(`  skyline: ${m.name} at ${m.x},${m.y},${m.z}`);
      if (water) head.push(`  water: ${water.r} round at ${water.x},${water.z}, ${water.why}`);
      return [...head, ...moments.map(sayMoment)].join('\n');
    }
    const at2 = (x, z) => {
      const q = at(x, z);
      return q < 0 || of[q] < 0 ? null : { m: moments[momentOf[first[of[q]]]], i: first[of[q]], q };
    };
    return {
      story, look: lookName, sky, tiny, areas, moments, orders, marks, horizons, gates, water, colour, budget: money, length,
      at: (i) => moments[momentOf[clamp(i, 0, n - 1)]],
      // The moment and the side (0 left, 1 right) a column belongs to, and what is wished for there.
      sideAt(x, z) {
        const e = at2(x, z);
        if (!e) return null;
        const p = S[e.i],
          side = (x + 0.5 - p.x) * -p.hz + (z + 0.5 - p.z) * p.hx > 0 ? 1 : 0;
        return { moment: e.m, i: e.i, side, ...e.m.sides[side] };
      },
      // What the land wishes for there: 1 a hill, 0 level, -1 falling away.
      lift(x, z) {
        const e = this.sideAt(x, z);
        return !e ? 0.3 : e.what == 'open' || e.what == 'sky' || e.what == 'none' ? -0.8 : e.h >= 6 ? 1 : e.h >= 3 ? 0.6 : -0.2;
      },
      // The highest layer land, woods and houses may reach there without standing before something the driver is to see.
      cap(x, z) {
        const q = at(x, z);
        return q < 0 || cap[q] == 32767 ? 1e9 : cap[q];
      },
      // How high the plan takes the land to be there.
      landAt,
      say,
      reading: { I, crests, checks, reveal, far, S },
    };

    function empty() {
      const spend = () => true;
      return { story: d.stories?.[0] ?? null, look: 'wild', sky: false, tiny: true, areas: [], moments: [], orders: [], marks: [], horizons: [], gates: [], water: null, colour: null, budget: { limit: MOST, sets: 0, moment: [], spend, left: () => ({}) }, length: 0, at: () => null, sideAt: () => null, lift: () => 0.3, cap: () => 1e9, say: () => 'too short to plan', reading: null };
    }
  }

  root.TM = root.TM || {};
  root.TM.autodecoDirector = { plan, MARKS, SKYLINE, CHAINS, ROLES, SMALL, LONGEST };
})(typeof self !== 'undefined' ? self : this);
