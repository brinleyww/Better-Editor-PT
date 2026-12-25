// Auto deco's animals: who lives on this land, what each group of them is doing, and where that makes sense. Loaded after
// tm_autodeco_beasts.js, which shapes the single animals; tm_autodeco_land.js calls plan() when the ground is laid and the
// buildings stand, before anything grows.
//
// A group does one thing together that has a name (DOING), and the place is looked for by what it does: a flat shore to
// drink at, a clearing to graze in, low ground to move along, the edge of a wood to rest at, a rise to watch from. Every
// animal is then set down one by one where all its feet stand on level ground, about a body length of air between it and
// the next, turned and posed unlike its neighbour. prove() looks at the finished group once more: what stands in a row, at
// equal distances or beside its double is laid out anew, or left out.
//
// plan(c, story, look, kinds): c is what the land knows of the track (see its plan), and besides
//   water(x, z): is there water, free(x, z): land nothing else needs, wood(x, z): how deep in a wood (below 0 is open),
//   things: what stands already [{x, z}].
// kinds: what there is (autodecoBuilds.BEASTS). Gives [{kind, why, parts, x, y, z, pose, members, keep, trees, from}]:
//   members: [{kind, x, y, z, turn, pose, young, parts}], keep: columns [x, z] where nothing may grow (the group and the
//   gap the road sees it through), trees: [x, z] where one belongs (shade over the resting, cover for the hunter), from: where the road sees it best.
//
// ground(c, story, kinds), called before the ground is shaped, when the water is known: where it should be level for them,
// [{kind, x, z, shore, columns: [x, z]}]. shore: as low as the bank of the water it lies at, else as high as the land is
// there. c needs water(x, z), things, and height(x, z) if it is known. Without it hardly any shore is flat enough to drink at.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const { hypot, abs, max, min, floor, ceil, round, cos, sin, PI } = Math;

  // Who shares a land. An animal of another one only comes when the player asks for it.
  const LANDS = [
    ['longneck', 'horned', 'plated', 'hunter', 'sail'],
    ['mammoth', 'stag', 'bear'],
    ['stag', 'horse', 'bear'],
    ['cow', 'sheep', 'horse'],
    ['elephant', 'giraffe', 'rhino'],
    ['camel'],
  ];
  // Who hunts whom.
  const HUNTS = {
    hunter: ['horned', 'longneck', 'plated'],
    sail: ['horned', 'plated', 'longneck'],
    bear: ['stag'],
  };
  // How many make a herd, the smallest and the largest.
  const HERD = { longneck: [2, 3], horned: [3, 4], plated: [2, 3], mammoth: [2, 4], elephant: [3, 4], giraffe: [2, 3], rhino: [2, 3], camel: [3, 4], stag: [3, 4], horse: [3, 4], cow: [2, 3], sheep: [3, 4] };
  const ON_HIGH = ['dragon'], // look down from a rise
    MIXED = ['horse', 'bear', 'cow']; // no two of these need the same coat
  // How high each may be beside a house of 25 (head up, antlers and all). One that comes out bigger is left out.
  const HIGHEST = { longneck: 44, hunter: 44, sail: 44, plated: 36, horned: 34, mammoth: 20, elephant: 18, giraffe: 27, rhino: 12, camel: 14, stag: 14, horse: 12, bear: 10, cow: 10, sheep: 6, dragon: 40 };
  const WHY = {
    drink: 'drinking at the shore, one on guard',
    graze: 'grazing in a clearing',
    move: 'on the move along the low ground',
    rest: 'resting in the shade at the edge of the wood',
    hunt: 'half hidden in the trees, stalking the herd',
    watch: 'on a rise, looking out over the land',
    stand: 'standing in a clearing',
  };
  // The same where there is no grass to be seen.
  const BARE = { desert: 'spread out in the open, looking for dry grass', winter: 'pawing the snow for grass' };
  const YOUNG = 0.55;
  // How far apart the middles of two are at least, in body lengths: room to walk between them. (The biggest stand closer.)
  const APART = (long) => (long > 30 ? 0.9 : long > 15 ? 1.7 : 2);
  const OFF_ROAD = (long) => min(20, max(10, long)); // tiles between the road and any part of one
  // What each does in a group that does this, in the order they are set down. *: a young one.
  const DOING = {
    drink: ['drink', '*drink', 'look', 'drink', 'walk', '*look', 'drink', 'graze'],
    graze: ['graze', 'look', '*graze', 'walk', 'graze', '*rest', 'look', 'graze'],
    move: ['walk', 'look', '*walk', 'walk', 'look', '*walk', 'walk', 'graze'],
    rest: ['rest', 'look', '*rest', 'graze', 'rest', '*look', 'rest', 'walk'],
  };
  // The way +x points after k quarter turns.
  const FACE = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);

  // What is wrong with a group as a picture: [] when nothing is.
  function prove(g) {
    const m = g.members,
      bad = [];
    if (m.length < 2) return bad;
    const gaps = m.map((a) => m.filter((b) => b != a).map((b) => [dist(a, b), b]).sort((p, q) => p[0] - q[0]));
    m.forEach((a, i) => {
      const [d, b] = gaps[i][0],
        long = (a.long + b.long) / 2;
      if (d < APART(long) * long) bad.push('two too close');
      if (d > 3.6 * max(a.long, b.long)) bad.push('one on its own');
      // Next to each other: at least two of pose, size and turn are different; of two that drink at one shore, one is.
      for (const [e, o] of gaps[i]) if ((o == b || e < 1.6 * long) && (a.pose != o.pose) + (a.young != o.young) + (a.turn != o.turn) < (a.pose == 'drink' && o.pose == 'drink' ? 1 : 2)) bad.push('two alike side by side');
    });
    for (let i = 0; i < m.length; i++)
      for (let j = i + 1; j < m.length; j++)
        for (let k = 0; k < m.length; k++) {
          if (k == i || k == j) continue;
          // k between i and j: on their line, or halfway.
          const [a, b, q] = [m[i], m[j], m[k]],
            l = dist(a, b),
            t = ((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / (l * l || 1);
          if (t < 0.1 || t > 0.9 || l > 5 * q.long) continue;
          const off = abs((q.x - a.x) * (b.z - a.z) - (q.z - a.z) * (b.x - a.x)) / l;
          if (off < 0.07 * l) bad.push('three in a row');
          else if (off < 0.2 * l && abs(t - 0.5) < 0.05) bad.push('three at equal distances');
        }
    if (m.length > 2 && new Set(m.map((a) => a.turn)).size == 1) bad.push('all turned the same way');
    return bad;
  }

  // Who lives here: {want: [[kind, how many, the first herd of all]], alone: the one that keeps to itself or hunts, home:
  // they belong to the village}. What the player asked for stays as it is. Asked twice for one map it says the same.
  const decided = new WeakMap();
  function who(c, story, there) {
    if (!decided.has(story)) decided.set(story, decide(c, story, there));
    return decided.get(story);
  }
  // The rule: no animals. A group comes only where the scene is about it (a farm, a land of wild beasts) or the player asks.
  // (Who asks by name for one that is switched off, B.NEAREST, gets the nearest we have. A scene that has one does without.)
  // (heard: the player's own words, where the prompt still takes a sheep or goat for a deer.)
  const now = (k, heard) => (k == 'stag' && heard?.some((w) => /^(sheep|lamb|goat)/.test(w)) ? 'sheep' : root.TM.autodecoBuilds.NEAREST?.[k] ?? k);
  const ANY = ['animals', 'dinosaurs', ...LANDS.flat(), 'dragon'];
  const farm = (story) => [...(story.main ?? []), ...(story.town ?? []), ...(story.far ?? [])].includes('barn');
  function decide(c, story, there) {
    const { r, S, amount = 1 } = c,
      asked = new Set([...(c.wish?.want?.keys() ?? [])].map((k) => now(k, c.wish.heard))),
      named = ANY.some((k) => asked.has(k)),
      us = (k) => (named && c.wish.want.has(k) ? now(k, c.wish.heard) : k),
      known = (k) => !!there[k] && (named || sized(k, !!c.stock)), // (what the player asks for comes as it is)
      scale = min(2, max(0.5, S.length / 200)) * (amount < 0.8 ? 0.7 : amount > 1.2 ? 1.3 : 1),
      wild = story.kind == 'wild';
    let herds = [...new Set((story.herd ?? []).map(us))].filter(known),
      others = (story.others ?? []).map(us).filter(known),
      alone = known(us(story.alone)) ? us(story.alone) : null;
    // Just 'animals', and the scene's own are switched off: those of its kind of land.
    if (asked.has('animals') && !herds.length && !alone) herds = [r.pick(c.themeName == 'desert' ? ['rhino'] : ['cow', 'sheep'])].filter(known);
    const counts = {};
    for (const [k, n] of Object.entries(story.count ?? {})) if (n) counts[us(k)] = (counts[us(k)] ?? 0) + n;
    // Who names kinds gets these and no others.
    if (named && !asked.has('animals') && !asked.has('dinosaurs')) {
      (herds = herds.filter((k) => asked.has(k))), (others = []);
      if (!asked.has(alone) || herds.includes(alone)) alone = null;
    }
    const home = !named && story.kind == 'town';
    if (!named) {
      if (!wild && !farm(story)) return { want: [], alone: null, home };
      // A farm has its own animals: mostly cows or sheep.
      if (!wild) (herds = [r.pick(['cow', 'sheep'])].filter(known)), (others = []), (alone = null);
      // One land: the first herd's. Whoever hunts there hunts these.
      const land = LANDS.find((l) => l.includes(herds[0]) && (!alone || l.includes(alone))) ?? LANDS.find((l) => l.includes(herds[0]));
      if (land) {
        herds = herds.filter((k) => land.includes(k));
        others = others.filter((k) => land.includes(k));
        if (alone && !ON_HIGH.includes(alone) && !(HUNTS[alone] ?? []).some((k) => herds.concat(others).includes(k))) alone = null;
      }
    }
    const size = (kind, few) => {
      const [a, b] = HERD[kind] ?? [1, 2];
      return few ? a : r.int(a, b);
    };
    const want = [];
    herds.forEach((kind, i) => {
      // As many as the player said, else a second herd of the main kind on a long road, doing something else.
      const count = counts[kind];
      if (count) {
        const most = max(3, HERD[kind]?.[1] ?? 2);
        for (let left = count; left > 0; left -= most) want.push([kind, min(left, most), left == count && !i]);
      } else want.push([kind, size(kind, scale < 0.6), !i]);
    });
    others = [...new Set(r() < 0.5 ? others : others.reverse())].slice(0, scale < 1.3 ? 1 : 2);
    for (const kind of others) want.push([kind, size(kind, true), false]);
    if (!named && wild && scale > 1.25 && herds[0] && !counts[herds[0]]) want.push([herds[0], size(herds[0], true), false]);
    // One group on a map, on a long wild one two: a second herd, or who hunts the first.
    if (!named) {
      const two = wild && scale > 1.25;
      if (!two && want.length) alone = null;
      want.splice(two && !alone ? 2 : 1);
    } else if (!herds.some((k) => counts[k])) {
      // Asked for without a number: a group of each kind that was named, at most two in all.
      want.splice(Math.max(1, herds.filter((k) => asked.has(k)).length));
      want.splice(alone ? 1 : 2);
      if (want.length > 1) alone = null;
    }
    return { want, alone, home };
  }

  // How long a grown one is, for the ground that has to be ready before any is made (until one has been measured, see sized).
  const LONG = { longneck: 68, dragon: 60, sail: 55, hunter: 51, horned: 46, plated: 41, mammoth: 20, elephant: 19, rhino: 17, giraffe: 18, bear: 13, camel: 15, horse: 14, stag: 11, cow: 14, sheep: 7 };

  // Whether a grown one of this kind has a true size. One of each is made to see.
  const measured = new Map();
  function sized(kind, stock = false) {
    if (!HIGHEST[kind]) return true;
    const key = kind + stock;
    if (!measured.has(key)) {
      let s = 7;
      const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
      r.int = (a, b) => a + floor(r() * (b - a + 1));
      r.pick = (list) => list[floor(r() * list.length)];
      r.chance = (p) => r() < p;
      const b = root.TM.autodecoBuilds.make(kind, r, { carved: true, size: 1, look: { pose: 'look', stock }, pose: 'look' });
      if (b) LONG[kind] = b.box[0][1] - b.box[0][0];
      measured.set(key, !!b && b.box[1][1] <= HIGHEST[kind]);
    }
    return measured.get(key);
  }

  // Whether it can be shown with its head at the water.
  const drinks = (kind) => (root.TM.autodecoBuilds.POSES?.[kind] ?? ['drink']).some((p) => p == 'drink' || p == 'graze');

  // Where the land has to be level: a watering place at the shore for the first herd, a clearing for each other herd of big
  // ones, where the road sees them. As wide as the animals are long; gentle land is taken before steep.
  function ground(c, story, kinds) {
    const { r, S, grid, water, height = () => 0, area } = c,
      { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      wet = new Uint8Array(GW * GH),
      out = [];
    if (S.length < 12) return out;
    for (let q = 0; q < wet.length; q++) wet[q] = water(GX + (q % GW), GZ + floor(q / GW)) ? 1 : 0;
    const lake = wet.some((v) => v);
    const { want, alone } = who(c, story, kinds ?? root.TM.autodecoBuilds.BEASTS);
    // (What looks down on the road gets its place on high ground.)
    for (const [kind, , first] of alone && (ON_HIGH.includes(alone) || !want.length) ? [...want, [alone]] : want) {
      const L = LONG[kind],
        up = kind == alone && ON_HIGH.includes(alone),
        shore = lake && first && drinks(kind);
      if (!L || (!shore && L < 15) || out.length > 3) continue;
      const R = min(28, max(10, L * (L > 30 ? (shore ? 0.7 : 0.55) : shore ? 1.1 : 1.3))),
        step = shore ? 1 : 4;
      let best = null,
        bs = -R * 0.5;
      for (let j = 8; j < GH - 8; j += step)
        for (let i = 8; i < GW - 8; i += step) {
          const q = j * GW + i;
          let x = GX + i,
            z = GZ + j,
            s = r() * 1.5;
          if (wet[q]) continue;
          if (shore) {
            if (!(wet[q + 1] || wet[q - 1] || wet[q + GW] || wet[q - GW]) || grid.dist[q] < 7) continue;
            // Its middle lies back from the water. A shore that runs aslant has room for drinkers turned two ways.
            let u = 0,
              v = 0,
              n = 0;
            for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (wet[(j + b) * GW + i + a]) (u += a), (v += b), n++;
            if (n < 25) continue;
            const l = hypot(u, v) || 1;
            (x = round(x - (u / l) * R * 0.55)), (z = round(z - (v / l) * R * 0.55));
            s += min(60, n) * 0.04 - (abs(abs(u / l) - abs(v / l)) > 0.6 ? 1.5 : 0);
          }
          if (x < GX || z < GZ || x >= GX + GW || z >= GZ + GH || (area && (x < area.x0 + R || x > area.x1 - R || z < area.z0 + R || z > area.z1 - R))) continue;
          const d = grid.dist[(z - GZ) * GW + x - GX];
          if (d > 48 || d < R * 0.5 || out.some((o) => hypot(o.x - x, o.z - z) < 45 + L * 0.6)) continue;
          // Room to the road, and to what stands there.
          s += min(0, d - R * 0.8) - max(0, d - 34) * 0.2;
          for (const t of c.things ?? []) s -= max(0, R + 8 - hypot(t.x - x, t.z - z)) * 0.6;
          if (s < bs - 9) continue;
          const h = height(x, z);
          let steep = 0;
          for (let w = 0; w < 8; w++) steep += abs(height(round(x + cos(w * 0.785) * R * 0.8), round(z + sin(w * 0.785) * R * 0.8)) - h);
          s -= steep * (shore ? 0.05 : 0.2) + (shore ? 0 : max(0, h) * (up ? -0.5 : 0.15));
          for (let k = 0, n = 0; k < S.length && n < 12; k += 6) {
            const p = S[k],
              e = hypot(x - p.x, z - p.z);
            if (!p.air && e > 10 && e < 60 && ((x - p.x) * p.hx + (z - p.z) * p.hz) / e > 0.5) (s += 0.3), n++;
          }
          if (s > bs) (bs = s), (best = [x, z]);
        }
      if (!best) continue;
      // Its edge winds in and out.
      const [a, b] = [r() * 6.283, r() * 6.283],
        columns = [];
      for (let i = -ceil(R * 1.2); i <= R * 1.2; i++)
        for (let j = -ceil(R * 1.2); j <= R * 1.2; j++) {
          const w = Math.atan2(j, i),
            [x, z] = [best[0] + i, best[1] + j],
            q = (z - GZ) * GW + x - GX;
          if (hypot(i, j) < R * (1 + 0.1 * sin(w * 2 + a) + 0.08 * sin(w * 3 + b)) && x >= GX && x < GX + GW && z >= GZ && z < GZ + GH && !wet[q] && grid.dist[q] >= 4) columns.push([x, z]);
        }
      out.push({ kind, x: best[0], z: best[1], shore: !!shore, columns });
    }
    who(c, story, kinds).places = out;
    return out;
  }

  function plan(c, story, look, kinds) {
    const { r, T, K, K2, S, grid, groundTop, slopeTop, blockedObj, taken, roadDist, turnPart, theme, area } = c,
      B = root.TM.autodecoBuilds,
      shape = B.shapes(),
      water = c.water ?? (() => false),
      wood = c.wood ?? (() => -0.2),
      free = c.free ?? (() => true),
      things = c.things ?? [],
      there = kinds ?? B.BEASTS,
      groups = [];
    if (S.length < 12) return groups;
    const { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      N = GW * GH,
      at = (x, z) => (x < GX || z < GZ || x >= GX + GW || z >= GZ + GH ? -1 : (z - GZ) * GW + x - GX);

    // ---- the ground, a column at a time ----
    const flat = new Int16Array(N).fill(-1), // level ground: its height
      top = new Int16Array(N), // how high anything reaches there
      wet = new Uint8Array(N),
      open = new Uint8Array(N);
    for (let q = 0; q < N; q++) {
      const x = GX + (q % GW),
        z = GZ + floor(q / GW),
        k = K2(x, z),
        h = groundTop.get(k),
        s = slopeTop.get(k);
      wet[q] = water(x, z) ? 1 : 0;
      if (s != null) top[q] = s + 2;
      else if (h != null) (top[q] = h), h > 0 && !wet[q] && (flat[q] = h);
      open[q] = flat[q] > 0 && free(x, z) && (!area || (x > area.x0 + 1 && x < area.x1 - 1 && z > area.z0 + 1 && z < area.z1 - 1)) ? 1 : 0;
    }
    const table = (f) => {
      const s = new Float64Array((GW + 1) * (GH + 1));
      for (let j = 0; j < GH; j++)
        for (let i = 0, row = 0; i < GW; i++) {
          row += f(j * GW + i);
          s[(j + 1) * (GW + 1) + i + 1] = s[j * (GW + 1) + i + 1] + row;
        }
      // The mean over the square d tiles to each side.
      return (x, z, d) => {
        const a = max(0, x - GX - d),
          b = max(0, z - GZ - d),
          e = min(GW, x - GX + d + 1),
          g = min(GH, z - GZ + d + 1);
        return e <= a || g <= b ? 0 : (s[g * (GW + 1) + e] - s[b * (GW + 1) + e] - s[g * (GW + 1) + a] + s[b * (GW + 1) + a]) / ((e - a) * (g - b));
      };
    };
    const room = table((q) => (open[q] && [3, -3, 3 * GW, -3 * GW].every((d) => flat[q + d] == flat[q]) ? 1 : 0)), // level enough to stand on
      mean = table((q) => top[q]),
      land = table((q) => (top[q] || wet[q] || T.roadCols.has(K2(GX + (q % GW), GZ + floor(q / GW))) ? 1 : 0)); // ground, water or road: where it ends is the rim

    // ---- what the road sees ----
    const eyes = S.filter((p, i) => i % 5 == 0 && !p.air);
    // How well a spot is seen from the road, and the best place to see it from. Earth, buildings and the track itself hide.
    function view(x, y, z) {
      let v = 0,
        eye = null,
        most = 0;
      for (const p of eyes) {
        const dx = x - p.x,
          dz = z - p.z,
          d = hypot(dx, dz);
        if (d > 80 || d < 9) continue;
        const ahead = (dx * p.hx + dz * p.hz) / d;
        if (ahead < 0.35) continue;
        const e = ahead * (1 - abs(d - 32) / 60);
        if (e <= 0) continue;
        let clear = true;
        for (let t = 2; t < d - 3 && clear; t++) {
          const [a, b, e] = [floor(p.x + (dx * t) / d), floor(p.y + 2 + ((y - p.y - 2) * t) / d), floor(p.z + (dz * t) / d)],
            q = at(a, e);
          clear = !(q >= 0 && top[q] > b + 1) && !taken.has(K(a, b, e)) && !T.occ.has(K(a, b, e));
        }
        if (!clear) continue;
        v += e;
        if (e > most) (most = e), (eye = p);
      }
      return { v: min(6, v), eye };
    }

    // ---- single animals ----
    const made = new Map(),
      coats = new Map(), // one for all of a kind on this map: which of its list
      worn = new Set([theme.ground]); // the main colours of those, and the ground's
    // One of this kind doing this, with what its feet and body need. All of a kind have one coat, unlike the ground's and the
    // other kinds' where there is a choice.
    function animal(kind, pose, young, nth) {
      const key = [kind, pose, young, nth].join();
      if (!made.has(key)) {
        const q = () => r();
        q.int = r.int;
        q.chance = r.chance;
        q.pick = (list) => {
          // (A bear takes one colour from a plain list: not that of the deer it follows.)
          if (!Array.isArray(list[0])) return r.pick(kind == 'bear' && list.length > 3 ? list.filter((l) => l != theme.ground && l != 3) : list);
          if (!coats.has(kind) || MIXED.includes(kind)) {
            const own = [list.filter((l) => !worn.has(l[0])), list.filter((l) => l[0] != theme.ground), list].find((l) => l.length),
              l = r.pick(own);
            coats.set(kind, list.indexOf(l));
            if (!MIXED.includes(kind)) worn.add(l[0]);
          }
          return list[coats.get(kind) % list.length];
        };
        const b = B.make(kind, q, { carved: true, size: young ? YOUNG : [1, 0.9, 1.08][nth % 3], look: { ...look, pose }, pose });
        // (What it really does: not every kind can do all. One that grazes at the shore drinks.)
        made.set(key, b && { b, kind, pose: pose == 'drink' && b.pose == 'graze' ? pose : b.pose ?? pose, young, long: b.box[0][1] - b.box[0][0], high: b.box[1][1], ways: [] });
      }
      return made.get(key);
    }
    // The animal turned: feet (columns it stands on), snout (what else touches the ground, when it drinks), cols (the
    // lowest tile over each column), tiles.
    function turned(a, k) {
      if (a.ways[k]) return a.ways[k];
      const parts = a.b.parts.map((p) => (B.turn ?? turnPart)(p, k)),
        low = new Map(),
        tiles = new Map();
      for (const p of parts) {
        const s = (p.rot || 0) % 1 ? B.rock?.(p) : shape(p) ?? B.rock?.(p),
          ts = [];
        if (!s) ts.push(...c.worldTiles(p));
        else {
          // (Thin posts stand on half tiles.)
          const o = [p.x, p.y, p.z],
            [a, b] = [o.map((v, i) => floor(v + s.lo[i] + 0.05)), o.map((v, i) => v + s.hi[i] - 0.05)];
          for (let x = a[0]; x < b[0]; x++) for (let y = a[1]; y < b[1]; y++) for (let z = a[2]; z < b[2]; z++) ts.push([x, y, z]);
        }
        for (const [x, y0, z] of ts) {
          const y = y0 < 0 && (!s || p.y + s.lo[1] > -0.5) ? 0 : y0; // toes of thin boards lie a little in the ground
          tiles.set(K(x, y, z), [x, y, z]);
          const e = low.get(K2(x, z));
          if (!e || y < e[2]) low.set(K2(x, z), [x, z, y]);
        }
      }
      const cols = [...low.values()],
        down = cols.filter((e) => e[2] <= 0),
        [fx, fz] = FACE[k],
        ahead = ([x, z]) => fx * (x + 0.5) + fz * (z + 0.5);
      // Head down, the snout is what touches the ground on the middle line ahead of the fore feet, which stand to its sides or a gap behind it.
      let cut = Infinity;
      if (a.pose == 'drink') {
        const middle = new Set(down.filter(([x, z]) => abs(fz * (x + 0.5) - fx * (z + 0.5)) < 1).map(ahead)),
          s = [...new Set(down.map(ahead))].sort((p, q) => q - p),
          foot = s.find((d, i) => !middle.has(d) || (i && s[i - 1] - d > 1.5));
        if (foot > -2) cut = foot + 1.3;
      }
      const feet = down.filter((e) => ahead(e) < cut);
      return (a.ways[k] = { parts, cols, tiles: [...tiles.values()], feet, snout: down.filter((e) => ahead(e) >= cut), front: max(...feet.map(ahead)) + 0.5, tip: max(...cols.map(ahead)) + 0.5 });
    }

    const used = new Uint8Array(N); // how many animals are over a column or within two tiles of it
    // Can it stand there? Its height if so.
    function stands(a, k, x, z) {
      const w = turned(a, k);
      if (!w.feet.length) return null;
      const q0 = at(x + w.feet[0][0], z + w.feet[0][1]),
        h = q0 < 0 ? -1 : flat[q0];
      if (h <= 0) return null;
      for (const [i, j] of w.feet) {
        const q = at(x + i, z + j);
        if (q < 0 || !open[q] || flat[q] != h) return null;
        // No foot at an edge: the ground goes on beside it.
        for (const [u, v] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const e = at(x + i + u, z + j + v);
          if (e < 0 || (!wet[e] && (top[e] < h - 1 || (!flat[e] && !top[e])))) return null;
        }
      }
      for (const [i, j] of w.snout) {
        const q = at(x + i, z + j);
        if (q < 0 || (!wet[q] && flat[q] != h)) return null;
      }
      for (const [i, j, y] of w.cols) {
        const q = at(x + i, z + j);
        if (q < 0 || (!wet[q] && top[q] > h + y) || used[q] || roadDist(x + i, z + j) < OFF_ROAD(a.long)) return null;
        if (area && (x + i <= area.x0 || x + i >= area.x1 || z + j <= area.z0 || z + j >= area.z1)) return null;
      }
      for (const [i, y, j] of w.tiles) {
        const t = K(x + i, h + y, z + j);
        if (blockedObj(t) || taken.has(t)) return null;
      }
      return h;
    }
    const occupy = (m, on) => {
      const over = new Set();
      for (const [i, j] of turned(m.a, m.turn).cols) for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) over.add(at(m.x + i + u, m.z + j + v));
      for (const q of over) {
          if (q >= 0) used[q] += on ? 1 : -1;
      }
    };
    const member = (a, turn, x, z, h) => ({ a, kind: a.kind, pose: a.pose, young: a.young, long: a.long, turn, x, y: h, z });

    // ---- laying out a group ----
    // Is it right beside those that are there already?
    function suits(m, all) {
      const g = { members: [...all, m] };
      return !prove(g).some((e) => e != 'all turned the same way');
    }
    // The best of many tries for the next one: draw() gives [x, z, turns], rate() says how good.
    function next(a, all, tries, draw, rate) {
      if (!a) return null;
      let best = null,
        bs = -Infinity;
      for (let t = 0; t < tries; t++) {
        const d = draw();
        if (!d) continue;
        const x = round(d[0]),
          z = round(d[1]);
        if (at(x, z) < 0) continue;
        for (const k of d[2]) {
          const m = member(a, k, x, z, 0),
            v = rate(m) + r() * 0.6;
          if (v <= bs || !suits(m, all)) continue;
          const h = stands(a, k, x, z);
          if (h != null) (m.y = h), (bs = v), (best = m);
        }
      }
      return best;
    }
    // Which way the water lies from here: [dx, dz, how clearly].
    const toWater = (x, z, d = 7) => {
      let u = 0,
        v = 0;
      for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
        const q = at(x + a, z + b);
        if (q >= 0 && wet[q]) (u += a), (v += b);
      }
      const l = hypot(u, v) || 1;
      return [u / l, v / l, l];
    };
    const ALL4 = [0, 1, 2, 3];
    const beside = (all, a) => {
      // A spot not much farther than it has to be from one that stands there.
      const m = r.pick(all),
        w = r() * 2 * PI,
        long = (a.long + m.long) / 2,
        d = (APART(long) + r() * r()) * long;
      return [m.x + cos(w) * d, m.z + sin(w) * d];
    };
    const LAY = {
      drink(cast, x0, z0, L) {
        const all = [],
          near = shore.filter((s) => hypot(s[0] - x0, s[1] - z0) < L * 2.6);
        if (near.length < 6) return all;
        for (const make of cast) {
          const a = make();
          let m;
          if (a?.pose == 'drink')
            m = next(a, all, 500, () => {
              const s = r.pick(near),
                [u, v] = toWater(s[0], s[1]),
                turns = ALL4.filter((k) => FACE[k][0] * u + FACE[k][1] * v > 0.6);
              if (!turns.length) return null;
              const k = r.pick(turns),
                back = turned(a, k).front - 0.5 + r.int(0, 3);
              return [s[0] - FACE[k][0] * back + (FACE[k][1] ? r.int(-1, 1) : 0), s[1] - FACE[k][1] * back + (FACE[k][0] ? r.int(-1, 1) : 0), [k]];
            }, (m) => {
              // Its mouth over the water and more water ahead of it.
              const w = turned(a, m.turn),
                [u, v] = FACE[m.turn],
                wetAt = (d) => { const q = at(floor(m.x + u * d + 0.5), floor(m.z + v * d + 0.5)); return q >= 0 && wet[q]; };
              if (!wetAt(max(w.tip - 1, w.front + 0.5)) || !wetAt(w.tip + 2)) return -Infinity;
              return 3 + (all.length && all.every((o) => o.turn != m.turn || o.pose != 'drink') ? 1 : 0) - (all.length ? abs(min(...all.map((o) => dist(o, m))) / a.long - APART(a.long) - 0.15) : 0);
            });
          else if (all.length)
            m = next(a, all, 300, () => [...beside(all, a), ALL4], (m) => {
              const [u, v] = toWater(m.x, m.z, 12),
                f = FACE[m.turn][0] * u + FACE[m.turn][1] * v;
              // On its way there it heads for the water, on guard it looks away from it; the young keep close.
              return (a.pose == 'walk' ? f : -f) * 1.5 - (a.young ? 1.5 : 0.5) * (min(...all.map((o) => dist(o, m))) / a.long);
            });
          if (m) all.push(m), occupy(m, true);
          else if (!all.length) return all;
        }
        return all;
      },
      graze: (cast, x0, z0, L) => clump(cast, x0, z0, L),
      rest: (cast, x0, z0, L) => clump(cast, x0, z0, L),
      // A drawn-out line that winds, all roughly one way.
      move(cast, x0, z0, L) {
        const way = r.pick(level(x0, z0, L * cast.length * 0.5)) ?? r() * 2 * PI,
          u = cos(way),
          v = sin(way),
          all = [],
          turns = ALL4.filter((k) => FACE[k][0] * u + FACE[k][1] * v > 0.35);
        let [x, z] = [x0 + u * L * cast.length * 0.4, z0 + v * L * cast.length * 0.4],
          mother = null;
        for (const make of cast) {
          const a = make(),
            calf = a?.young && mother,
            m = next(a, all, 400, () => {
              const s = r() < 0.5 ? 1 : -1,
                on = calf ? (r() - 0.6) * L : (APART(L) + 0.1 + r() * 0.8) * L,
                off = (calf ? APART(L) * 0.7 + r() * 0.4 : r() * 0.5) * L * s,
                from = calf ? mother : { x, z };
              return all.length ? [from.x - u * on - v * off, from.z - v * on + u * off, turns] : [x + (r() - 0.5) * L, z + (r() - 0.5) * L, turns];
            }, () => 0);
          if (m) {
            all.push(m), occupy(m, true);
            if (!a.young) (mother = m), ([x, z] = [m.x, m.z]);
          } else if (!all.length) return all;
        }
        return all;
      },
    };
    // A loose clump, the young ones on the inside.
    function clump(cast, x0, z0, L) {
      const all = [];
      for (const make of cast) {
        const a = make(),
          m = next(a, all, all.length ? 300 : 100, () => [...(all.length ? beside(all, a) : [x0 + (r() - 0.5) * L, z0 + (r() - 0.5) * L]), ALL4], (m) => (all.length ? -(a.young ? 2.2 : 0.8) * (hypot(m.x - x0, m.z - z0) / L) - all.filter((o) => o.turn == m.turn).length * 0.8 : 0));
        if (m) all.push(m), occupy(m, true);
        else if (!all.length) return all;
      }
      return all;
    }
    // The ways the land goes on level from here, along which something can walk.
    function level(x, z, d) {
      const h = mean(x, z, 3),
        out = [];
      for (let i = 0; i < 16; i++) {
        const w = ((i + 0.5) / 16) * 2 * PI;
        let v = 0;
        for (const s of [-1, -0.5, 0.5, 1]) {
          const [a, b] = [round(x + cos(w) * d * s), round(z + sin(w) * d * s)];
          v += abs(mean(a, b, 3) - h) + (1 - room(a, b, 5)) * 5;
        }
        out.push([v, w]);
      }
      return out.sort((a, b) => a[0] - b[0]).slice(0, 4).map((e) => e[1]);
    }

    // ---- where ----
    const shore = [];
    for (let q = GW; q < N - GW; q++) if (open[q] && (wet[q + 1] || wet[q - 1] || wet[q + GW] || wet[q - GW])) shore.push([GX + (q % GW), GZ + floor(q / GW)]);
    const apart = (L) => 50 + L * 0.7;
    // Spots for a group that does this, L its animals' length: the best first, no two close together.
    function spots(what, L, high, more = () => 0) {
      const list = [],
        R = round(L * 1.1),
        near = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0);
      const from = what == 'drink' ? shore.filter((_, i) => i % 3 == 0) : null;
      const rate = (x, z) => {
        const q = at(x, z),
          d = grid.dist[q],
          w = wood(x, z);
        if (d < 6 || d > 64) return;
        let v = -near(d, 9 + L * 0.5, 34) * 0.12 + room(x, z, R) * 14 + more(x, z) - (1 - land(x, z, R + 8)) * 30;
        // Each herd has its own part of the land.
        for (const g of groups) if (hypot(g.x - x, g.z - z) < apart(L)) return;
        for (const t of things) v -= max(0, 14 + L * 0.5 - hypot(t.x - x, t.z - z)) * 0.3;
        if (what == 'graze') v -= near(w, -0.34, -0.06) * 16;
        if (what == 'rest') v -= near(w, -0.12, 0.06) * 22;
        if (what == 'hunt') v -= near(w, -0.04, 0.3) * 14;
        const up = mean(x, z, 2) - mean(x, z, 18);
        if (what == 'move') v -= max(-2, up) * 0.8;
        if (what == 'watch') v += min(8, up) * 1.1;
        if (what == 'drink') v += toWater(x, z)[2] > 20 ? 0 : -4;
        list.push([v, x, z]);
      };
      if (from) for (const [x, z] of from) rate(x, z);
      else for (let j = 4; j < GH - 4; j += 4) for (let i = 4; i < GW - 4; i += 4) if (open[j * GW + i]) rate(GX + i, GZ + j);
      list.sort((a, b) => b[0] - a[0]);
      // What no driver sees is not worth having.
      const some = list.slice(0, 80).filter((e) => {
        const { v } = view(e[1], mean(e[1], e[2], 1) + high * 0.6, e[2]);
        e[0] += v * 1.6 + r() * 2;
        return v > 0;
      });
      const best = [];
      for (const e of some.sort((a, b) => b[0] - a[0])) if (best.length < 9 && best.every((b) => hypot(b[1] - e[1], b[2] - e[2]) > L * 0.7)) best.push(e);
      return best;
    }

    // ---- a group, from what it does to what is given back ----
    function finish(kind, what, members, more = {}) {
      const x = round(members.reduce((s, m) => s + m.x, 0) / members.length),
        z = round(members.reduce((s, m) => s + m.z, 0) / members.length),
        lead = members[0];
      for (const m of members) if (!m.parts) m.parts = turned(m.a, m.turn).parts.map((p) => ({ ...p, x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }));
      const g = { kind, what, why: more.why ?? ((what == 'graze' && BARE[c.themeName]) || WHY[what]), x, y: lead.y, z, pose: lead.pose, members, trees: [], keep: [] };
      groups.push(g);
      return g;
    }
    const undo = (all) => all.forEach((m) => occupy(m, false));
    function herd(kind, n, whats, more) {
      const big = LONG[kind] > 40,
        lo = min(n, 2);
      for (const what of whats) {
        // Each is only made once the one before it stands.
        const cast = (what == 'drink' && big ? ['drink', 'look', '*drink', 'drink'] : DOING[what]).slice(0, n).map((p, i) => () => animal(kind, p.replace('*', ''), n > 2 && p[0] == '*' && !!B.YOUNG?.[kind], i)),
          lead = cast[0]();
        if (!lead) return null;
        const L = lead.long;
        let best = null;
        for (const [, x, z] of spots(what, L, lead.high, more))
          for (let t = 0; t < (what == 'drink' ? 8 : 3); t++) {
            const all = LAY[what](cast, x, z, L);
            undo(all);
            if (all.length >= lo && !prove({ members: all }).length && all.length > (best?.length ?? 0)) best = all;
            if (best?.length == cast.length) break;
          }
        if (!best) continue;
        best.forEach((m) => occupy(m, true));
        return finish(kind, what, best, what == 'graze' && !best.some((m) => m.pose == 'graze') ? { why: WHY.stand } : best.some((m) => m.pose == 'look') ? {} : { why: WHY[what].replace(', one on guard', '') });
      }
      return null;
    }
    // One on its own, or a few that need no layout: at a spot of this sort.
    function lone(kind, what, turnTo = null, poses = ['look', 'walk']) {
      const a = animal(kind, r.pick(poses), false, 0);
      if (!a) return null;
      for (const [, x, z] of spots(what, a.long, a.high, (x, z) => (places.some((p) => p.kind == kind && hypot(p.x - x, p.z - z) < 14) ? 8 : 0))) {
        const to = turnTo?.(x, z) ?? S.reduce((b, p) => (hypot(p.x - x, p.z - z) < hypot(b.x - x, b.z - z) ? p : b), S[0]),
          m = next(a, [], 400, () => [x + (r() - 0.5) * a.long, z + (r() - 0.5) * a.long, ALL4], (m) => { const l = hypot(to.x - m.x, to.z - m.z) || 1; return (2 * (FACE[m.turn][0] * (to.x - m.x) + FACE[m.turn][1] * (to.z - m.z))) / l; });
        if (!m) continue;
        occupy(m, true);
        return finish(kind, what, [m]);
      }
      return null;
    }
    // Hunters near a herd: under cover, turned to the nearest of it, which has seen them.
    function hunt(kind, n) {
      const prey = groups.filter((g) => HUNTS[kind]?.includes(g.kind) && !g.hunted).sort((a, b) => HUNTS[kind].indexOf(a.kind) - HUNTS[kind].indexOf(b.kind));
      for (const g of prey) {
        const pack = Array.from({ length: n }, (_, i) => animal(kind, ['stalk', 'look', 'stalk', 'walk'][i % 4], false, i)).filter(Boolean);
        if (!pack.length) return null;
        const L = pack[0].long,
          P = g.members[0].long,
          to = (m) => g.members.reduce((b, q) => (dist(q, m) < dist(b, m) ? q : b)),
          facing = (m, q) => (FACE[m.turn][0] * (q.x - m.x) + FACE[m.turn][1] * (q.z - m.z)) / (dist(m, q) || 1);
        for (let t = 0; t < 8; t++) {
          const w = r() * 2 * PI,
            all = [];
          for (const a of pack) {
            const m = next(a, all, all.length ? 200 : 700, () => {
              if (all.length) return [...beside(all, a), ALL4];
              // Best where one that has its head up looks already.
              const d = ((P + L) / 2) * (1.1 + r() * 0.8),
                up = g.members.filter((q) => ['look', 'alarm'].includes(q.pose)),
                f = up.length && r() < 0.6 && FACE[r.pick(up).turn],
                e = f ? Math.atan2(f[1], f[0]) + (r() - 0.5) * 1.4 : w + (r() - 0.5) * 2.6;
              return [g.x + cos(e) * d, g.z + sin(e) * d, ALL4];
            }, (m) => {
              const q = to(m),
                d = dist(q, m) - (P + L) / 2,
                f = facing(m, q);
              return f < 0.6 || d < L * 0.25 ? -Infinity : f * 2 + min(0.12, wood(m.x, m.z)) * 12 - (d / L) * 0.7;
            });
            if (m) all.push(m), occupy(m, true);
            else break;
          }
          const lead = all[0];
          if (!lead || (n > 1 && prove({ members: all }).some((e) => e != 'all turned the same way'))) {
            undo(all);
            continue;
          }
          // The nearest of the herd lifts its head and turns to it, if it can where it stands.
          const q = to(lead),
            i = g.members.indexOf(q),
            rest = g.members.filter((m) => m != q);
          occupy(q, false);
          let seen = null;
          for (const pose of ['alarm', 'look']) {
            const a = animal(q.kind, pose, q.young, 9);
            seen = next(a, rest, 200, () => [q.x + r.int(-5, 5), q.z + r.int(-5, 5), ALL4], (m) => (facing(m, lead) < 0.5 ? -Infinity : facing(m, lead) * 2 - dist(m, q) * 0.2));
            if (seen) break;
          }
          if (seen && !prove({ members: rest.concat(seen) }).length) {
            occupy(seen, true);
            g.members[i] = seen;
            seen.parts = turned(seen.a, seen.turn).parts.map((p) => ({ ...p, x: p.x + seen.x, y: p.y + seen.y, z: p.z + seen.z }));
          } else {
            occupy(q, true);
            // Or another one has.
            if (!g.members.some((m) => ['look', 'alarm'].includes(m.pose) && facing(m, lead) > 0.5)) {
              undo(all);
              continue;
            }
          }
          g.pose = g.members[0].pose;
          g.hunted = true;
          return finish(kind, 'hunt', all);
        }
      }
      return null;
    }
    // ==== who is there ===============================================================================================
    const { want, alone, home, places = [] } = who(c, story, there);
    const doings = (kind, first) => {
      // The big ones hardly find the way for a walk: they try it last.
      const rest = LONG[kind] > 40 ? (r() < 0.5 ? ['graze', 'rest', 'move'] : ['rest', 'graze', 'move']) : r() < 0.5 ? ['graze', 'rest', 'move'] : ['move', 'graze', 'rest'];
      // Only what the kind can be shown doing.
      const can = B.POSES?.[kind] ?? ['graze', 'rest'],
        does = { drink: drinks(kind), rest: can.includes('rest') };
      return (first && shore.length ? ['drink', ...rest] : [...rest, 'drink']).filter((w) => does[w] ?? true);
    };
    // The village's own keep near it.
    const near = home && things.length ? (x, z) => -max(0, min(...things.map((t) => hypot(t.x - x, t.z - z))) - 34) * 0.12 : () => 0;
    // And each herd takes the ground that was made level for it, or leaves it to those it was made for.
    const own = (kind, first) => (x, z) => near(x, z) + places.reduce((s, p) => s + (hypot(p.x - x, p.z - z) > 18 ? 0 : p.kind == kind && p.shore == first ? 5 : p.shore ? -5 : -2), 0);
    const done = new Map(); // what a kind does already
    for (const [kind, n, first] of want) {
      const did = done.get(kind) ?? [],
        ways = doings(kind, first),
        g = herd(kind, n, [...ways.filter((w) => !did.includes(w)), ...ways.filter((w) => did.includes(w))], own(kind, !!first && ways[0] == 'drink'));
      // (Better one that stands well than none of what was asked for.)
      if (!g && !groups.length) (lone(kind, 'graze') ?? {}).why = WHY.stand;
      if (g) done.set(kind, [...did, g.what]);
      c.progress?.(groups.length / (want.length + 2), 'Bringing in the animals');
    }
    if (alone) {
      if (!hunt(alone, 1)) {
        const herd0 = groups[0];
        lone(alone, 'watch', herd0 && !ON_HIGH.includes(alone) ? () => herd0 : null) ?? lone(alone, 'hunt');
      }
    }

    // ==== what goes with them ========================================================================================
    for (const g of groups) {
      const keep = new Map(),
        hold = (x, z) => keep.set(K2(x, z), [x, z]);
      for (const m of g.members)
        for (const [i, j] of turned(m.a, m.turn).cols) for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) hold(m.x + i + u, m.z + j + v);
      // The way from the road's best view to them stays open; a hunter keeps its cover.
      const L = g.members[0].long,
        high = max(...g.members.map((m) => m.a.high)),
        { eye } = view(g.x, g.y + high * 0.6, g.z);
      if (eye && g.what != 'hunt') {
        const d = hypot(g.x - eye.x, g.z - eye.z),
          u = (g.x - eye.x) / d,
          v = (g.z - eye.z) / d;
        for (let t = 0; t < d; t++) {
          const w = round(2 + (t / d) * L * 0.6);
          for (let e = -w; e <= w; e++) hold(round(eye.x + u * t - v * e), round(eye.z + v * t + u * e));
        }
      }
      // Trees that belong to it stand close, on ground of their own.
      if (g.what == 'rest' || g.what == 'hunt') {
        const list = g.members.filter((m) => g.what == 'hunt' || m.pose == 'rest');
        for (const m of list)
          for (let t = 0, n = 0; t < 150 && n < (g.what == 'hunt' ? 3 : 2); t++) {
            const w = r() * 2 * PI,
              d = m.long * (0.3 + r() * 0.4) + 5,
              x = round(m.x + cos(w) * d),
              z = round(m.z + sin(w) * d),
              q = at(x, z);
            if (q < 0 || !open[q] || [-2, 2].some((u) => [-2, 2].some((v) => flat[q + u + v * GW] != flat[q])) || [-3, 0, 2].some((u) => [-3, 0, 2].some((v) => keep.has(K2(x + u, z + v)))) || g.trees.some((e) => hypot(e[0] - x, e[1] - z) < 5)) continue;
            g.trees.push([x, z]), n++;
          }
      }
      g.parts = g.members.flatMap((m) => m.parts);
      g.keep = [...keep.values()];
      g.from = eye && [eye.x, eye.y, eye.z];
    }
    for (const g of groups) for (const m of g.members) delete m.a;
    return groups;
  }

  root.TM.autodecoHerds = { ground, plan, prove, sized };
})();
