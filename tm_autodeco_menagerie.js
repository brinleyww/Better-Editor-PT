// Auto deco's menagerie: animals in the scene's stone, and landmarks that a road goes under or past. Loaded after
// tm_autodeco_beasts.js, whose method and hands it uses: big masses with faces a block has, covered by cover(), checked and
// held together there. All of it is stock blocks on whole tiles. (Living animals, also those of the farm, are in that file.)
//
// Each kind carries what a planner has to know to use it without knowing its name (B.BEASTS[kind], the same in B.USES[kind]):
//   use     what it is for: statue, landmark
//   where   the places it belongs to, best first: gate, square, temple, tomb, castle, road, rocks, hill, sea
//   group   how many stand together [least, most]; pair: true for what flanks a gate, two of the same
//   themes  the maps it suits
//   long, high, wide  its size in tiles at most
//   open    of a landmark: the clear way through it (see there)
// make(kind, r, {look}) as for every other build; look.stone is the colour a statue takes.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  const B = root.TM.autodecoBuilds;
  const { abs, max, min, floor, ceil, round } = Math;
  const GREY = 1, WHITE = 2, SAND = 3, BLACK = 32, RED = 33, ORANGE = 34, YELLOW = 35, GREEN = 36, TEAL = 37, NAVY = 38, PURPLE = 39, BROWN = 40;

  const DRAW = {}, USES = {};
  const kind = (name, use, draw) => ((USES[name] = use), (DRAW[name] = draw));

  // ==== hands of our own =============================================================================================
  // A trunk in eight planes, 2 w wide, from x = b to f, y0 to y1; its ends rounded off by two tiles (ends: '', 'b', 'f', 'bf').
  function trunk(k, c, b, f, y0, y1, w = 3, ends = 'bf', bib = c) {
    const v = w - 2;
    k.front(c, v ? [[-w, y0 + 2], [-v, y0], [v, y0], [w, y0 + 2], [w, y1 - 2], [v, y1], [-v, y1], [-w, y1 - 2]] : [[-2, y0 + 2], [0, y0], [2, y0 + 2], [2, y1 - 2], [0, y1], [-2, y1 - 2]], b, f);
    for (const [on, x, d] of [['b', b, -2], ['f', f, 2]]) if (ends.includes(on)) {
      if (v) k.plan(c, [[x, -w], [x + d, -v], [x + d, v], [x, w]], y0 + 2, y1 - 2);
      k.side(d > 0 ? bib : c, v ? [[x, y0], [x + d, y0 + 2], [x + d, y1 - 2], [x, y1]] : [[x, y1 - 4], [x + d, y1 - 2], [x, y1]], max(1, v));
    }
    return k;
  }
  // A triangle 4 long and 2 high, a tile thick, on both sides of the middle or (z) at z and mirrored. up: it points up, else down.
  const peak = (k, c, x, y, z = 0, up = true) => { for (const q of [z, -z - 1]) k.put(c, 'QuarterBlock', [x, y, q], [4, 2, 1], up ? [[0, 0, 0], [1, 0, 0]] : [[0, 1, 0], [1, 1, 0]], up ? [[0, 1, 0], [1, 1, 0]] : [[0, 0, 0], [1, 0, 0]]); };
  // What go() draws, set down elsewhere, in other colours, or (by: 2) twice as big, which only masses can be.
  function moved(k, go, { x = 0, y = 0, z = 0, by = 1, paint = null } = {}) {
    const n = k.list.length, m = k.parts.length, c = (q) => (q && paint ? paint(q) : q);
    go();
    for (let i = n; i < k.list.length; i++) {
      const [q, f] = k.list[i], d = [x, y, z];
      k.list[i] = [c(q), { box: f.box.map((v, j) => v * by + d[j >> 1]), in: (a, b, e) => f.in((a - x) / by, (b - y) / by, (e - z) / by) }];
    }
    if (by != 1) k.parts.length = m;
    for (const p of k.parts.slice(m)) (p.x += x), (p.y += y), (p.z += z), p.id < 1000 && (p.color = c(p.color));
    return k;
  }

  // ==== statues ======================================================================================================
  // In the scene's stone, on a plinth of two steps. They look along +x: turn them to the road or to each other.
  const ALL_LAND = ['summer', 'meadow', 'autumn', 'winter', 'desert'];
  const ALL_STONE = { use: 'statue', pair: true, group: [2, 2], themes: ALL_LAND, poses: ['look'] };
  const BAND = 98; // the second tone of its headdress
  const statue = (name, more, draw) => kind(name, { ...ALL_STONE, ...more }, (k, r, pose, o) => {
    const S = more.stone ?? o.look?.stone ?? GREY, [b, f, w] = more.foot;
    k.own = false;
    k.side(S, [[b - 1, 0], [f + 1, 0], [f + 1, 1], [b - 1, 1]], w + 1).side(S, [[b, 1], [f, 1], [f, 3], [b, 3]], w);
    moved(k, () => draw(k, r, S, pose), { y: 3, paint: (q) => (q == BAND && S == SAND ? ORANGE : S) });
  });
  statue('sphinx', { where: ['temple', 'tomb', 'gate'], foot: [-14, 16, 5], themes: ['desert'], stone: SAND, long: 32, high: 19, wide: 12 }, (k, r, S) => {
    trunk(k, S, -10, 4, -2, 8, 4, 'b');
    k.pair(S, [[2, 0], [14, 0], [14, 2], [12, 4], [2, 4]], 1, 4);
    k.pair(S, [[-11, 0], [-3, 0], [-3, 3], [-5, 5], [-9, 5], [-11, 3]], 4, 5);
    // The headdress wide to the shoulders, the band over the brow, eyes, nose, lips and the beard.
    k.front(S, [[-6, 6], [6, 6], [6, 12], [2, 16], [-2, 16], [-6, 12]], 2, 6);
    for (const [y, w] of [[7, 6], [10, 6]]) k.front(BAND, [[-w, y], [w, y], [w, y + 1], [-w, y + 1]], 2, 6);
    k.front(BAND, [[-5, 13], [5, 13], [3, 15], [-3, 15]], 2, 6);
    k.side(S, [[5, 7], [8, 7], [8, 13], [5, 13]], 3).side(S, [[5, 13], [9, 13], [7, 15], [5, 15]], 4);
    k.side(S, [[4, 3], [9, 3], [9, 7], [4, 7]], 1);
    k.side(S, [[8, 9], [9, 9], [9, 13], [8, 13]], 1).bar(S, 2, 0, 8, 8, -2);
  });
  // (The stone dragon and the stone elephant did not reach 6 of 10 with the judges: stonehead or sphinx in their place.)

  // ==== landmarks ====================================================================================================
  // open: the clear way for a road. along: the axis it runs on; x, z: from where to where it is free (as placed, before any
  // turning; along its own axis that is the length under cover), y: free from the ground up to here; peak: in the middle it is
  // free higher up, so far.
  const PALE_LAND = ['desert', 'winter', 'summer', 'meadow', 'autumn'];
  function cage(k) {
    const C = WHITE;
    // The backbone with its knobs, and pairs of ribs that come down on both sides of the road, the middle ones the widest.
    k.side(C, [[-22, 18], [22, 18], [22, 22], [-22, 22]], 2);
    for (let x = -22; x < 21; x += 4) peak(k, C, x, 22);
    [-19, -12, -5, 2, 9, 16].forEach((x, i) => {
      const d = i > 0 && i < 5 ? 2 : 0;
      k.front2(C, [[0, 22], [4 + d, 22], [12 + d, 14], [12 + d, 4], [8 + d, 0], [8 + d, 10], [2 + d, 16], [0, 16]], x, x + 2);
    });
  }
  function skull(k) {
    const C = WHITE;
    k.side(C, [[-10, 4], [-10, 10], [-6, 14], [-2, 14], [4, 8], [12, 8], [12, 4]], 3);
    k.side(C, [[-10, 0], [8, 0], [10, 2], [-6, 2], [-6, 6], [-10, 6]], 2);
    // Sockets of the eyes, teeth.
    k.pair(BLACK, [[-5, 6], [-3, 6], [-1, 8], [-3, 10], [-5, 10], [-7, 8]], 2, 3);
    for (const x of [0, 4, 8]) peak(k, C, x, 2, 2, false);
  }
  kind('ribs', { use: 'landmark', several: true, where: ['road', 'rocks', 'hill'], group: [1, 1], themes: PALE_LAND, poses: ['look'], long: 63, high: 24, wide: 34, open: { along: 'x', x: [-19, 18], y: 10, z: [-8, 8], peak: { y: 14, z: [-4, 4] } } }, (r) => [{ draw: cage }, { draw: skull, x: 30, z: (r() < 0.5 ? 1 : -1) * 17 }]);
  kind('stonehead', { use: 'landmark', where: ['road', 'hill', 'sea', 'rocks'], group: [1, 5], themes: ['summer', 'meadow', 'desert'], poses: ['look'], long: 13, high: 28, wide: 12 }, (k, r, pose, o) => {
    const S = o.look?.stone ?? GREY;
    k.own = false;
    // Sunk to the chest: a long face under one heavy brow, the nose, lips and chin, ears down to the jaw.
    k.side(S, [[-6, 0], [4, 0], [4, 2], [-6, 2]], 5);
    k.side(S, [[-5, 2], [3, 2], [3, 4], [5, 6], [5, 10], [3, 12], [3, 20], [5, 20], [5, 24], [1, 28], [-5, 28]], 4);
    k.side(S, [[3, 11], [7, 11], [7, 12], [3, 20]], 2);
    k.pair(S, [[-3, 10], [1, 10], [1, 22], [-3, 22]], 4, 5);
  });
  // ==== making one ===================================================================================================
  // The hands of tm_autodeco_beasts.js come to whatever is entered as a young one: that is the door used here.
  const before = B.make, HOST = 'hunter';
  function single(name, r, o, draw, poses) {
    let hands = null;
    const was = B.YOUNG[HOST], pose = poses[0];
    B.YOUNG[HOST] = { poses: [pose], make: (k, q, _, p) => draw((hands = k), q, pose, p) };
    try {
      const b = before(HOST, r, { ...o, size: 0.5, pose });
      b.kind = name;
      // What stood on our thin posts stands on the ground without them.
      const up = b.box[1][0];
      if (up > 0) (b.parts = b.parts.map((p) => ({ ...p, y: p.y - up }))), (b.box[1] = b.box[1].map((v) => v - up));
      b.shift = ['x', 'z'].map((i) => min(...b.parts.map((p) => p[i])) - min(...hands.parts.map((p) => p[i])));
      if (root.MENAGERIE_CHECK) { const [x, z] = b.shift, has = new Set(b.parts.map((p) => [p.id, p.x - x, p.y, p.z - z, p.rot, p.axis].join())); hands.parts.forEach((p) => has.has([p.id, p.x, p.y, p.z, p.rot, p.axis].join()) || console.log('  lost', name, p.id, B.shapes()(p).lo.map((v, i) => (v + p['xyz'[i]]).toFixed(1)).join(), '-', B.shapes()(p).hi.map((v, i) => (v + p['xyz'[i]]).toFixed(1)).join())); }
      return b;
    } finally {
      was ? (B.YOUNG[HOST] = was) : delete B.YOUNG[HOST];
    }
  }
  // Parts turned by quarters about the upright axis, as the land does it: +x comes to point to -z, -x, +z.
  const turns = new Map();
  function turned(parts, q) {
    if (!(q &= 3)) return parts;
    const go = ([x, y, z]) => (q == 1 ? [z, y, -x] : q == 2 ? [-x, y, -z] : [-z, y, x]);
    return parts.map((p) => {
      const key = [p.id, p.rot, p.axis, q].join();
      if (!turns.has(key)) {
        const name = (vs) => vs.map((v) => v.map((a) => round(a * 50) || 0).join()).sort().join('|'), me = B.shapes()(p), want = name(me.verts.map(go));
        turns.set(key, B.pieces().find((o) => o.id == p.id && name(o.verts) == want));
      }
      const t = turns.get(key), [x, y, z] = go([p.x, p.y, p.z]);
      return { ...p, x: x || 0, y, z: z || 0, rot: t.rot, axis: t.axis };
    });
  }
  // The clear way of a landmark, moved with it.
  const opened = (o, x, z) => ({ ...o, x: o.x.map((v) => v + x), z: o.z.map((v) => v + z), ...(o.peak ? { peak: { ...o.peak, z: o.peak.z.map((v) => v + z) } } : {}) });
  function bounds(parts) {
    const of = B.shapes();
    return [0, 1, 2].map((i) => [min(...parts.map((p) => floor(of(p).lo[i] + 0.2) + p['xyz'[i]])), max(...parts.map((p) => ceil(of(p).hi[i] - 0.2) + p['xyz'[i]]))]);
  }
  // The land's dice fall alike for neighbouring seeds: from two throws of them we go on with dice of our own.
  function dice(r) {
    let a = floor(r() * 2 ** 30) ^ floor(r() * 2 ** 31);
    const q = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    q.int = (u, v) => u + floor(q() * (v - u + 1));
    // (Who gives a pick of its own means it: one coat for a whole herd.)
    q.pick = r.pick ?? ((l) => l[floor(q() * l.length)]);
    return q;
  }
  B.make = (name, r0, o = {}) => {
    const use = USES[name];
    if (!use) return before(name, r0, o);
    const r = dice(r0);
    const want = o.pose ?? o.look?.pose, pick = use.poses[r.int(0, use.poses.length - 1)], pose = use.poses.includes(want) ? want : want == null ? pick : use.poses.find((p) => p == NEAR[want]) ?? use.poses[0];
    const draw = DRAW[name];
    let b;
    if (use.several) {
      // Several that do not touch: each made on its own, then set down.
      const all = draw(r, pose, o).map(({ draw: d, x = 0, z = 0, turn = 0 }) => {
        const e = single(name, r, o, d, [pose]);
        return { ...e, parts: turned(e.parts, turn).map((p) => ({ ...p, x: p.x + x, z: p.z + z })) };
      });
      const parts = all.flatMap((e) => e.parts), bb = bounds(parts), mx = round((bb[0][0] + bb[0][1]) / 2), mz = round((bb[2][0] + bb[2][1]) / 2);
      b = { kind: name, bare: 0, left: [], loose: all.reduce((n, e) => n + e.loose, 0), parts: parts.map((p) => ({ ...p, x: p.x - mx, z: p.z - mz })), box: [bb[0].map((v) => v - mx), bb[1], bb[2].map((v) => v - mz)] };
      if (use.open) b.open = opened(use.open, -mx, -mz);
    } else {
      b = single(name, r, o, draw, [pose]);
      const [x, z] = b.shift;
      delete b.shift;
      if (use.open) b.open = opened(use.open, x, z);
    }
    return { ...b, pose, afloat: !!use.float };
  };
  const NEAR = { graze: 'drink', drink: 'graze', look: 'walk', alarm: 'look', rest: 'sit', stalk: 'walk', roar: 'look', walk: 'look' };
  for (const name of Object.keys(DRAW)) {
    B.BEASTS[name] = Object.assign((...a) => DRAW[name](...a), USES[name]);
    B.POSES[name] = USES[name].poses;
  }
  Object.assign((B.NEAREST ??= {}), { stonedragon: 'stonehead', stoneelephant: 'stonehead' });
  B.USES = USES;
})();
