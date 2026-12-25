// Auto deco's smooth ground: land that rolls, for the panel's Terrain: Smooth. tm_autodeco_land.js says how high the land
// is wanted and what is fixed in it, and gets the parts for all of it and its true height at every point.
//
// How it is done, the way builders lay dunes, drifts and cliff tops:
// 1. want: the wanted height is made calm. Narrow hollows are filled, the ground leaves the road in a soft shoulder and
//    climbs no faster than a slope can, but where a gorge is meant; long waves of the season go over it.
// 2. strokes: the land is cut into strips four tiles wide that run with its fall, and every strip is one chain of the
//    game's curved slopes: foot, straight, crown, level. They all start and end level or at the same steepness (half a
//    layer a tile), so a chain has no kink. Neighbours end up a tile or a layer apart: the thin sickle lines of dunes. What
//    is too steep for a slope breaks off in a cliff, and the crown bends down to its edge.
// 3. rest: ground too narrow for a strip lies level with the road or strip beside it.
// 4. cover: blocks for the flat tops and for the sides under them. The inside of a hill stays hollow.
// 5. facets: slopes on edge fill the corners of the rock faces, so that a cliff runs on in slants and not in tiles, and
//    broad slabs lean against long walls.
// 6. shore: the corners of the water are cut off slanted or round.
// Only the game's own blocks, on whole tiles and in quarter turns, so stock maps get the same land.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

  // What each season's land is like. wave: how high its waves are, how far apart, and how far along their crest is (0.5 even
  // swells, more: a long side to the wind and a short one behind). climb: the most it rises beside a road, in layers a tile.
  // crease: what it costs to go straight from a slope to level ground. jump: what a cliff costs, near a road twice (low: many). side: how much a strip keeps to its neighbour. bend: what each
  // piece costs (high: long calm lines). soft: how far the land is evened out. fill: hollows up to twice as wide are filled.
  const STYLE = {
    meadow: { wave: [2.2, 38, 0.5], climb: 0.36, jump: 110, side: 0.7, bend: 1.2, soft: 7, crown: 8, fill: 7, crease: 2.5 },
    autumn: { wave: [2.4, 28, 0.5], climb: 0.5, jump: 55, side: 0.5, bend: 1.0, soft: 4, crown: 8, fill: 6, crease: 2.5 },
    winter: { wave: [2.6, 26, 0.7], climb: 0.45, jump: 26, side: 0.7, bend: 1.2, soft: 4, crown: 10, fill: 6, crease: 2.5 },
    desert: { wave: [3.6, 27, 0.72], climb: 0.5, jump: 18, side: 0.5, bend: 1.0, soft: 3, crown: 6, fill: 6, crease: 2.5 },
  };
  // What a column is.
  const KIND = {
    OPEN: 0, // bare floor
    LAND: 1, // ours to shape
    LEVEL: 2, // level ground that has to be exactly as high as said: building plots, paths, kept pieces
    ROAD: 3, // road whose earth is there already
    EARTH: 4, // road whose earth is laid here
    WATER: 5,
    UNDER: 6, // nothing goes here (a bridge's feet)
  };

  // ---- help with maps of columns ----
  // The mean over a square of 2 R + 1 columns, twice, of what mask lets through.
  function blur(src, W, H, R, mask) {
    const run = (s, step, lines, len, next) => {
      const out = new Float32Array(s.length);
      for (let l = 0; l < lines; l++) {
        let sum = 0;
        for (let i = 0; i < Math.min(R, len); i++) sum += s[l * next + i * step];
        for (let i = 0; i < len; i++) {
          if (i + R < len) sum += s[l * next + (i + R) * step];
          if (i - R - 1 >= 0) sum -= s[l * next + (i - R - 1) * step];
          out[l * next + i * step] = sum;
        }
      }
      return out;
    };
    let a = Float32Array.from(src, (v, i) => (mask[i] ? v : 0)),
      m = Float32Array.from(mask, (v) => (v ? 1 : 0));
    for (let t = 0; t < 2; t++) (a = run(run(a, 1, H, W, W), W, W, H, 1)), (m = run(run(m, 1, H, W, W), W, W, H, 1));
    return a.map((v, i) => (m[i] > 1e-3 ? v / m[i] : 0));
  }
  // The highest (or with sign -1 the lowest) value over a square of 2 R + 1 columns.
  function most(src, W, H, R, sign) {
    const run = (s, step, lines, len, next) => {
      const out = new Float32Array(s.length);
      for (let l = 0; l < lines; l++)
        for (let i = 0, v = -1e9, best = -1; i < len; i++) {
          // (Only when the highest one drops out are they all looked at again.)
          const last = Math.min(len - 1, i + R);
          if (best < i - R) {
            v = -1e9;
            for (let d = Math.max(0, i - R); d <= last; d++) {
              const e = sign * s[l * next + d * step];
              if (e >= v) (v = e), (best = d);
            }
          } else {
            const e = sign * s[l * next + last * step];
            if (e >= v) (v = e), (best = last);
          }
          out[l * next + i * step] = sign * v;
        }
      return out;
    };
    return run(run(src, 1, H, W, W), W, W, H, 1);
  }
  // The lowest cone on the sources: how high ground may be that climbs away from each of them no faster than k. over: the
  // columns it runs over (all of them if not said), so that a road stops what comes from behind it.
  function cones(v, W, k, over) {
    const a = k * Math.SQRT2;
    for (let n = 0; n < (over ? 3 : 1); n++) {
      for (let q = W + 1; q < v.length; q++) if (!over || over[q]) v[q] = Math.min(v[q], v[q - 1] + k, v[q - W] + k, v[q - W - 1] + a, v[q - W + 1] + a);
      for (let q = v.length - W - 2; q >= 0; q--) if (!over || over[q]) v[q] = Math.min(v[q], v[q + 1] + k, v[q + W] + k, v[q + W + 1] + a, v[q + W - 1] + a);
    }
    return v;
  }

  // Makes wanted heights calm, in place, before anything is put on them: the land leaves the road in a soft shoulder, and what
  // is built on it later stands on the same slopes as the ground round it. fixed[q]: the road's height there, or -1.
  function calm({ W, H, theme, want, fixed, wall, dist, least }) { // BLEND
    const Y = STYLE[theme] ?? STYLE.meadow,
      N = W * H,
      up = new Float32Array(N).fill(1e6),
      down = new Float32Array(N).fill(1e6),
      land = new Uint8Array(N),
      mask = new Uint8Array(N);
    for (let q = 0; q < N; q++) {
      if (fixed[q] >= 0) (up[q] = fixed[q] - 1.6 * Y.climb), (down[q] = -fixed[q] - 1.6 * Y.climb);
      else land[q] = 1;
      mask[q] = want[q] > 0 ? 1 : 0;
    }
    cones(up, W, Y.climb, land), cones(down, W, Y.climb, land);
    for (let q = 0; q < N; q++) if (land[q] && want[q] > 0) want[q] += (Math.max(1, Math.min(Math.max(want[q], Math.min(-down[q], want[q] + 4)), Math.max(up[q], 0))) - want[q]) * (1 - wall[q]);
    const soft = blur(want, W, H, Y.soft, mask);
    for (let q = 0; q < N; q++)
      if (land[q] && want[q] > 0) {
        const big = Math.abs(soft[q] - want[q]);
        want[q] += (soft[q] - want[q]) * (1 - ease((big - 1.8) / 1.6)) * ease((dist[q] - 2) / 5) * (1 - wall[q]);
        if (least && want[q] < least[q]) want[q] = least[q]; // BLEND
      }
  }

  // ---- the pieces of a chain ----
  // len: tiles along, dy: how far it goes up, mid and top: height in the middle and the highest in each tile, low: how far under
  // its start its foot is, in and out: how the ground may lie before it and lies after it (0, 1 level, 2 rising, 3 falling), up:
  // it rises with the strip, turned: its model rises the other way round.
  const MOVES = [null, null];
  const move = (name, len, dy, f, a, b, turned) => {
    const mid = [],
      top = [],
      min = [];
    for (let u = 0; u < len; u++) mid.push(f(u + 0.5)), top.push(f(u + 1)), min.push(f(u));
    const back = (l) => [...l].reverse().map((v) => v - dy);
    MOVES.push({ name, len, dy, mid, top, min, in: a, out: b, up: true, turned, low: 0, f });
    MOVES.push({ name, len, dy: -dy, mid: back(mid), top: back(top), min: back(min), in: b == 2 && a[0] == 0 ? [3] : a[0] == 2 && b == 2 ? [3] : [0, 1], out: a[0] == 0 ? 0 : 3, up: false, turned, low: -dy, f });
  };
  MOVES.push({ len: 4, dy: 0, mid: [0, 0, 0, 0], top: [0, 0, 0, 0], in: [0], out: 1 });
  MOVES.push({ len: 1, dy: 0, mid: [0], top: [0], in: [1], out: 1 });
  move('BlockSlopeUp', 4, 1, (u) => (u * u) / 16, [0, 1], 2, false);
  move('BlockSlopeUpLong', 8, 2, (u) => (u * u) / 32, [0, 1], 2, false);
  move('BlockSlopedUp', 4, 2, (u) => u / 2, [2], 2, false);
  move('BlockSlopeDown', 4, 1, (u) => 1 - ((4 - u) * (4 - u)) / 16, [2], 0, true);
  move('BlockSlopeDownLong', 8, 2, (u) => 2 - ((8 - u) * (8 - u)) / 32, [2], 0, true);
  const TURN = { '1,0': 3, '-1,0': 1, '0,1': 2, '0,-1': 0 }; // the turn that makes a foot rise that way

  // Waves over open ground, all leaning the way the wind blows. Their crests bend slowly and fade in and out along their length.
  function waves(theme, noise) {
    const [high, long, lean] = (STYLE[theme] ?? STYLE.meadow).wave;
    return (x, z) => {
      const f = (x * 0.94 + z * 0.34 + 34 * noise(x * 0.35, z * 0.35)) / long,
        p = f - Math.floor(f);
      return high * Math.min(1, 0.35 + 1.2 * noise(x * 0.8 + 300, z * 0.8)) * ((p < lean ? ease(p / lean) : 1 - ease((p - lean) / (1 - lean))) - 0.3);
    };
  }

  // The whole ground. d:
  //   W, H, x0, z0    the grid of columns: column q is the tile (x0 + q % W, z0 + floor(q / W))
  //   theme           meadow, autumn, winter or desert
  //   kind[q]         what the column is (KIND)
  //   want[q]         how high the land is wanted there, in layers, not rounded
  //   level[q]        LEVEL, ROAD, EARTH: how high the ground is. LAND: how high it is at least planned (0: may stay floor)
  //   deck[q]         ROAD, EARTH: how high the road's surface is there, slopes and all (-1: no road to lie level with)
  //   tone[q]         colour of level ground: 0 the land's, 1 a path's
  //   ceil(q)         the first layer the ground may not enter
  //   flush(q, v)     may ground beside a climbing deck come up to v, though the car's room begins under that?
  //   dist[q]         tiles to the nearest road
  //   shore[q]        tiles to the nearest water
  //   base, water     how high the ground at the water's edge is (the water lies in the layer under that), and its surface
  //   cells           the water: [x, z] of every 4 by 4 cell's low corner
  //   wall[q]         0..1 how much of a planned gorge's wall this is (its height is taken as wanted)
  //   free(q, l)      is that tile free for a rock to lean into: no track, no driving, no view, nothing built?
  //   noise(x, z)     a slow noise 0..1 over tiles; salt: a number for the dice
  //   colour          { ground, path, rock }
  //   o(name, x, y, z, rot, axis, colour)   makes a part
  // It returns { parts, height(x, z), inside(x, y, z), HH, sloped, top, leans, stats }: HH[q] the whole layers under the skin,
  // sloped[q] 1 where a slope lies on them, top[q] the ground's true height in the middle of the column, height(x, z) the same
  // at any point, inside: is that point under the surface? leans: the columns
  // before a cliff that rock leans into, down to their own ground (nothing has to be filled in under it).
  function lay(d) {
    const { W, H, x0, z0, deck, dist, shore, wall, colour, o, base } = d,
      kind = Uint8Array.from(d.kind),
      level = Int16Array.from(d.level),
      N = W * H,
      Y = STYLE[d.theme] ?? STYLE.meadow,
      { OPEN, LAND, LEVEL, ROAD, EARTH, WATER, UNDER } = KIND,
      nb = [1, -1, W, -W],
      parts = [],
      stats = {},
      t0 = Date.now(),
      dice = (a, b, c) => {
        let v = Math.imul(a * 374761393 + b * 668265263 + c * 1274126177 + d.salt, 1103515245);
        v = Math.imul(v ^ (v >>> 13), 1274126177);
        return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
      };
    const G = Float32Array.from(d.want),
      HH = new Int16Array(N), // whole layers of ground
      sloped = new Uint8Array(N),
      top = new Float32Array(N).fill(-1), // the surface of all that is settled
      piece = new Int32Array(N).fill(-1), // the slope over a column
      free = new Uint8Array(N), // may be covered by strips, and
      done = new Uint8Array(N), // is
      ceil = new Float32Array(N), // BLEND
      sunk = new Uint8Array(N); // water a strip may dip into
    // The outer edge of the map runs in cells of four by four tiles, as wide as a strip, and not tile by tile.
    for (let j = 8; j < H - 8; j += 4)
      for (let i = 8; i < W - 8; i += 4) {
        const cell = [];
        for (let e = 0; e < 16; e++) cell.push((j + (e >> 2)) * W + i + (e & 3));
        if (cell.some((q) => kind[q] == OPEN) && cell.every((q) => (kind[q] == OPEN || kind[q] == LAND) && dist[q] > 14)) for (const q of cell) kind[q] = OPEN;
      }
    // Level road high over the land has a shoulder on both sides, in cells of four by four tiles: so the cliff under it runs
    // in long lines and slants, and not in the road's own tiles.
    {
      const cells = new Map(), // the low corner of each cell: how high its shoulder is
        spoilt = new Set();
      for (let q = 8 * W; q < N - 8 * W; q++) {
        if (kind[q] != ROAD && kind[q] != EARTH) continue;
        const i = q % W,
          h = deck[q] < 0 ? level[q] : deck[q],
          edge = nb.some((e) => kind[q + e] == LAND || kind[q + e] == OPEN);
        if (!edge || h < 3 || i < 8 || i > W - 9) continue;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
          const e = q + a + b * W;
          if (kind[e] != LAND && kind[e] != OPEN) continue;
          const c = (e % W) - (e % 4) + (Math.floor(e / W) & ~3) * W;
          if (d.past?.[e] > 0.3 || Math.abs(h - Math.round(h)) > 0.05 || (cells.has(c) && cells.get(c) != Math.round(h))) spoilt.add(c); // BLEND
          else cells.set(c, Math.round(h));
        }
      }
      for (const [c, h] of cells) {
        if (spoilt.has(c)) continue;
        const own = [];
        let deep = 0;
        for (let e = 0; e < 16; e++) {
          const q = c + (e & 3) + (e >> 2) * W;
          if ((kind[q] != LAND && kind[q] != OPEN) || Math.max(kind[q] == LAND ? level[q] : 0, d.ceil(q)) < h || d.want[q] > h) continue;
          let ok = true;
          if (kind[q] == OPEN) for (let l = 0; l < h && ok; l++) ok = d.free(q, l);
          if (!ok) continue;
          own.push(q), (deep = Math.max(deep, h - d.want[q]));
        }
        if (deep >= 3 && own.length > 3 && !(d.tight && own.some((q) => d.tight[q])) && !(d.past && Array.from({ length: 16 }, (_, e) => d.past[c + (e & 3) + (e >> 2) * W]).some((v) => v > 0.3))) for (const q of own) (kind[q] = LEVEL), (level[q] = h); // BLEND
      }
    }
    // Level ground narrower than a block takes some of the land beside it, or nothing could carry it.
    for (let q = 5 * W; q < N - 5 * W; q++) {
      const h = level[q];
      if (kind[q] != LEVEL || !h) continue;
      let c0 = -1,
        least = 99;
      for (let b = 0; b < 4 && least; b++)
        for (let a = 0; a < 4; a++) {
          const c = q - a - b * W;
          let n = 0;
          for (let e = 0; e < 16 && n < least; e++) {
            const p = c + (e & 3) + (e >> 2) * W;
            if (kind[p] == LAND || kind[p] == OPEN) n += Math.max(level[p], d.ceil(p)) < h ? 99 : kind[p] == LAND ? 1 : 1.5;
            else if (level[p] < h || kind[p] == WATER || kind[p] == UNDER) n += 99;
          }
          if (n < least) (least = n), (c0 = c);
        }
      if (c0 >= 0 && least) for (let e = 0; e < 16; e++) {
        const p = c0 + (e & 3) + (e >> 2) * W;
        if (kind[p] == LAND || kind[p] == OPEN) (kind[p] = LEVEL), (level[p] = h);
      }
    }
    for (let q = 0; q < N; q++) {
      if (kind[q] == LAND) (free[q] = 1), (ceil[q] = Math.max(level[q], d.ceil(q)));
      else if (kind[q] == LEVEL || kind[q] == EARTH || kind[q] == ROAD) (HH[q] = level[q]), (top[q] = kind[q] == LEVEL || deck[q] < 0 ? level[q] : deck[q]);
      else if (kind[q] == WATER) (top[q] = d.water), (HH[q] = base - 1);
      else if (kind[q] == OPEN) top[q] = 0;
      const i = q % W;
      if (i < 5 || i > W - 6 || q < 5 * W || q > N - 5 * W) free[q] = 0;
      if (kind[q] == LAND && !free[q]) top[q] = 0;
    }
    const isRoad = (q) => kind[q] == ROAD || kind[q] == EARTH;
    // A cliff beside the road keeps back in cells of four by four tiles, and not tile by tile along a road that runs aslant:
    // so its corners are wide enough for slants.
    for (let j = 8; j < H - 8; j += 4)
      for (let i = 8; i < W - 8; i += 4) {
        const cell = [];
        let least = 99,
          high = 0,
          ok = false;
        for (let e = 0; e < 16; e++) {
          const q = (j + (e >> 2)) * W + i + (e & 3);
          cell.push(q);
          if (dist[q] < 16) ok = true;
          if (free[q]) (least = Math.min(least, ceil[q])), (high = Math.max(high, Math.min(ceil[q], d.want[q])));
          else least = 0;
        }
        if (ok && high >= least + 4 && cell.every((q) => free[q] || kind[q] == OPEN)) for (const q of cell) if (free[q]) ceil[q] = Math.min(ceil[q], least);
      }
    // The room the driver needs has a ragged edge. Ground that would follow it tile by tile stays under it in broad pieces:
    // in every layer it goes only where a square of it does.
    {
      const side = 4,
        may = new Uint8Array(N),
        near = [],
        run = new Uint8Array(N),
        least = new Uint8Array(N);
      for (let q = side * W; q < N - side * W; q++) if (free[q] && dist[q] < 16) near.push(q);
      for (let l = 0; l < 8; l++) {
        const some = near.filter((q) => ceil[q] > l);
        if (some.length == near.length) continue;
        for (let q = 0; q < N; q++) may[q] = free[q] ? (ceil[q] > l ? 1 : 0) : kind[q] == LEVEL || isRoad(q) ? (level[q] > l ? 1 : 0) : 0;
        // An opening by a square of side tiles.
        for (let q = 0; q < N - side; q++) run[q] = may[q] & may[q + 1] & may[q + 2] & may[q + 3];
        for (let q = 0; q < N - side * W; q++) least[q] = run[q] & run[q + W] & run[q + 2 * W] & run[q + 3 * W];
        for (const q of some) {
          let v = 0;
          for (let b = 0; b < side && !v; b++) for (let a = 0; a < side && !v; a++) v = least[q - a - b * W];
          if (!v) ceil[q] = l;
        }
      }
    }
    // Under some road the earth is not there all the way down. What of it may be filled is filled here (gap 1), the rest is
    // open, and the sides of the land beside it have to be closed (gap 2, or 3 where the air never gets to it). gap: by column, one entry for each layer.
    const gap = new Map();
    for (let q = 0; q < N; q++) {
      if (kind[q] != ROAD || !level[q]) continue;
      const most = d.ceil(q),
        tall = Math.min(40, level[q]);
      let g = null;
      for (let l = 0; l < tall; l++) if (!d.stands(q, l)) (g ??= new Uint8Array(tall))[l] = l < most && l < 14 ? 1 : 2;
      if (g) gap.set(q, g);
    }
    const low = (q, l) => HH[q] <= l || (kind[q] == ROAD && gap.get(q)?.[l] == 2), // is column q open in layer l?
      fill = (q, l) => gap.get(q)?.[l] == 1, // or is its earth ours to lay?
      foot = (q) => {
        const g = kind[q] == ROAD ? gap.get(q)?.indexOf(2) ?? -1 : -1;
        return g < 0 ? HH[q] : g;
      };

    // ---- 1. the wanted height ----
    const mask = new Uint8Array(N),
      rim = new Float32Array(N).fill(1e6); // tiles to the outer edge
    {
      // Road on a tower far over the land round it says nothing about the land.
      const land = blur(G, W, H, 10, Uint8Array.from(free, (v, q) => (v && d.want[q] > 0 ? 1 : 0)));
      for (let q = 0; q < N; q++) if (isRoad(q) && level[q] > land[q] + 16) top[q] = -1;
    }
    for (let q = 0; q < N; q++) mask[q] = free[q] || kind[q] == LEVEL || (isRoad(q) && top[q] >= 0) ? 1 : 0;
    {
      for (let q = 0; q < N; q++) if ((isRoad(q) && top[q] >= 0) || kind[q] == LEVEL) G[q] = level[q];
      // Hollows narrower than a hill are filled to their rim, unless they hold water or road.
      const shut = most(most(G.map((v, q) => (mask[q] ? v : 0)), W, H, Y.fill, 1), W, H, Y.fill, -1);
      for (let q = 0; q < N; q++) if (free[q] && !wall[q] && shut[q] > G[q]) G[q] += Math.min(12, shut[q] - G[q]) * ease((shore[q] - 3) / 6);
      const wave = waves(d.theme, d.noise);
      for (let q = 0; q < N; q++) if (free[q]) G[q] += wave(x0 + (q % W), z0 + Math.floor(q / W)) * ease((dist[q] - 2) / 9) * ease((shore[q] - 3) / 8) * (1 - wall[q]);
      // The land leaves road and buildings in a soft shoulder, and comes down to open floor and to its own outer edge.
      const up = new Float32Array(N).fill(1e6),
        down = new Float32Array(N).fill(1e6);
      for (let q = 0; q < N; q++) {
        const v = isRoad(q) ? top[q] : kind[q] == LEVEL ? level[q] : -1;
        // (Level with it for two tiles: from road on the floor it starts to rise at once, there is no lower to be.)
        if (v >= 0) (up[q] = v - (v < 0.6 ? 0 : 1.6 * Y.climb)), (down[q] = -v - 1.6 * Y.climb);
        else if (kind[q] == OPEN && dist[q] < 16) up[q] = 0;
        else if (free[q] && ceil[q] < G[q] && dist[q] < 16) up[q] = ceil[q] + 0.4;
        if (kind[q] == OPEN && dist[q] > 6) rim[q] = 0;
      }
      cones(up, W, Y.climb, free), cones(down, W, Y.climb, free), cones(rim, W, 1);
      for (let q = 0; q < N; q++) {
        if (!free[q]) continue;
        const v = Math.max(0, Math.min(Math.max(G[q], Math.min(-down[q], G[q] + 4)), up[q]));
        G[q] += (v - G[q]) * (1 - wall[q]);
        // Low land thins out to the floor at its outer edge, high land ends there in a cliff.
        if (rim[q] < 16) G[q] = Math.min(G[q], G[q] < 6.5 ? Math.max(0, rim[q] - 3) * 0.4 : 99);
      }
      const soft = blur(G, W, H, Y.soft, mask);
      for (let q = 0; q < N; q++)
        if (free[q]) {
          const big = Math.abs(soft[q] - G[q]); // a cliff stays one
          G[q] += (soft[q] - G[q]) * (1 - ease((big - 1.8) / 1.6)) * ease((dist[q] - 2) / 5) * (1 - wall[q]);
          if (d.least && G[q] < d.least[q]) G[q] = d.least[q]; // BLEND
        }
      // At the foot of a cliff earth and scree have gathered: here more, there less.
      const heap = [];
      for (let q = 7 * W; q < N - 7 * W; q++) {
        if (!free[q] || dist[q] < 3 || shore[q] < 3) continue;
        let near = 6;
        for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (G[q + a + b * W] > G[q] + 5) near = Math.min(near, Math.hypot(a, b));
        if (near < 6) heap.push([q, 3.6 * ease((d.noise((x0 + (q % W)) * 2.6 + 90, (z0 + Math.floor(q / W)) * 2.6 + 40) - 0.25) / 0.5) * (1 - near / 6)]);
      }
      for (const [q, v] of heap) G[q] = Math.min(G[q] + v, Math.max(G[q], ceil[q]));
      stats.heap = heap.length;
      // Into the water strips run on a little, some sooner and some later, and dip under it.
      const dry = new Float32Array(N).fill(1e6);
      for (let q = 0; q < N; q++) if (kind[q] == LAND) dry[q] = 0;
      cones(dry, W, 1);
      for (let q = 0; q < N; q++) {
        if (kind[q] != WATER || dry[q] > 5 || dist[q] < 4 || d.ceil(q) < base) continue;
        const x = x0 + (q % W),
          z = z0 + Math.floor(q / W);
        (sunk[q] = free[q] = 1), (ceil[q] = base);
        G[q] = base - 1 + clamp(1.1 - dry[q] / (0.8 + 3.4 * d.noise(x * 2.1 + 50, z * 2.1)), 0, 1);
      }
    }

    // The ground's true height at a point in tiles (-1: no ground of ours there).
    const over1 = (p, x, z) => {
      const { ax, v, s, h } = chain[p],
        u = (ax ? x - x0 : z - z0) - s;
      return h + v.low + v.f(v.up ? u : v.len - u);
    };
    const heightAt = (x, z) => {
      const i = Math.floor(x) - x0,
        j = Math.floor(z) - z0;
      if (i < 0 || j < 0 || i >= W || j >= H) return -1;
      const q = j * W + i;
      let y = piece[q] < 0 ? (more.has(q) && kind[q] != WATER ? HH[q] : top[q]) : over1(piece[q], x, z);
      for (const p of more.get(q) ?? []) y = Math.max(y, over1(p, x, z));
      return y;
    };

    // ---- 2. strokes ----
    // Which way strips run: with the fall of the land, told for cells of 8 by 8 from all the ground round them.
    const C = 8,
      cw = Math.ceil(W / C),
      pull = new Float32Array(cw * Math.ceil(H / C));
    for (let z = 2; z < H - 2; z++)
      for (let x = 2; x < W - 2; x++) {
        const q = z * W + x;
        if (!free[q] || !mask[q - 2] || !mask[q + 2] || !mask[q - 2 * W] || !mask[q + 2 * W]) continue;
        const a = Math.min(4, Math.abs(G[q + 2] - G[q - 2])),
          b = Math.min(4, Math.abs(G[q + 2 * W] - G[q - 2 * W]));
        pull[Math.floor(z / C) * cw + Math.floor(x / C)] += (a * a - b * b) * (dist[q] < 10 ? 3 : 1);
      }
    const way = blur(pull, cw, Math.ceil(H / C), 1, new Uint8Array(pull.length).fill(1)).map((v) => (v > 0 ? 1 : -1)),
      alongX = (x, z) => way[Math.floor(z / C) * cw + Math.floor(x / C)] > 0;
    const more = new Map(); // slopes laid over what was settled already: by column, the numbers of their pieces
    const chain = []; // every slope laid: { ax, v, s, t, h }
    const put = (ax, v, s, t, h) => {
      const dir = v.up ? 1 : -1,
        c = v.up ? s + 2 : s + v.len - 2, // the middle of the lower four tiles, where the model has its zero
        rot = (TURN[ax ? [dir, 0] : [0, dir]] + (v.turned ? 2 : 0)) % 4;
      parts.push(o(v.name, x0 + (ax ? c : t + 2), h + v.low, z0 + (ax ? t + 2 : c), rot, 0, colour.ground));
      chain.push({ ax, v, s, t, h });
    };
    const settle = (q, p, h, v, u) => {
      (done[q] = 1), (top[q] = h + v.mid[u]);
      if (v.name) (HH[q] = h + v.low), (sloped[q] = 1), (piece[q] = p);
      else HH[q] = h;
    };
    const wg = new Float32Array(1024), // for each tile along the strip: the height wanted,
      ww = new Float32Array(1024), // how much that counts,
      wm = new Int16Array(1024), // the lowest ceiling,
      wp = new Float32Array(1024), // the height beside it,
      wn = new Float32Array(1024); // and how much that counts
    let cost = new Float64Array(0), from, how; // of strip, kept from one to the next
    // One strip: tiles s0..s1 along, t0..t0+3 across.
    const strip = (ax, t0, s0, s1) => {
      const n = s1 - s0,
        at = (s, t) => (ax ? (t0 + t) * W + s0 + s : (s0 + s) * W + t0 + t),
        wide = Math.floor(t0 / 12) * 12 - t0; // strips go in threes where the land lies level across them
      let lo = 1e9,
        hi = 0;
      for (let s = 0; s < n; s++) {
        let g = 0,
          m = 1e9,
          p = 0,
          pn = 0,
          g3 = 0,
          n3 = 0;
        for (let t = 0; t < 4; t++) (g += G[at(s, t)]), (m = Math.min(m, ceil[at(s, t)]));
        g /= 4;
        const e0 = at(s, wide),
          e1 = at(s, wide + 11);
        if (e0 >= 0 && e1 < N && free[e0] && free[e1] && Math.abs(G[e0] - G[e1]) < 2.4) {
          for (let t = 1; t < 12; t += 2) (g3 += G[at(s, wide + t)]), n3++;
          g += (g3 / n3 - g) * (1 - ease((Math.abs(G[e0] - G[e1]) - 1.2) / 1.2));
        }
        for (const t of [-1, 4]) {
          const q = at(s, t);
          if (q < 0 || q >= N || top[q] < 0 || (d.face && dist[q] < 18 && Math.abs(top[q] - g) > 2.4)) continue; // BLEND
          const k = dist[q] < 12 ? 3 : 1;
          (p += k * top[q]), (pn += k);
        }
        (wg[s] = g), (wm[s] = m), (wp[s] = pn ? p / pn : -1), (wn[s] = pn);
        (lo = Math.min(lo, g)), (hi = Math.max(hi, g));
      }
      // On ground steeper than a slope can follow only the rough height counts: few high cliffs instead of many ledges.
      for (let s = 0; s < n; s++) {
        const a = Math.max(0, s - 3),
          b = Math.min(n - 1, s + 3),
          g = Math.abs(wg[b] - wg[a]) / Math.max(1, b - a);
        ww[s] = g < 0.5 ? 1 : 1 / (1 + 6 * (g - 0.5) * (g - 0.5) + 2 * (g - 0.5));
        if (d.steps && d.steps[at(s, 1)]) ww[s] = 1; // BLEND
      }
      // What lies before and behind it: no strip ends in a wall beside the road.
      const end = [-1, n].map((s) => {
        let v = 0,
          k = 0,
          near = 99;
        for (let t = 0; t < 4; t++) {
          const q = at(s, t);
          near = Math.min(near, dist[q]);
          if (top[q] >= 0 && !(d.face && [0, 1, 2, 3].some((e) => top[at(s, e)] >= 0 && top[at(s, e)] < top[q] - 4))) (v += top[q]), k++; // BLEND
        }
        // (Nor in a step at the outer edge of low land.)
        return k ? [v / k, near < 14 ? 14 : near < 24 || !v ? 5 : 1.5] : null;
      });
      const meets = (e, h) => (end[e] ? end[e][1] * Math.min(3, Math.abs(h - end[e][0])) ** 2 : 0);
      const h0 = Math.max(0, Math.floor(lo) - 3),
        hn = Math.ceil(hi) + 4 - h0,
        size = (n + 1) * hn * 4,
        I = (s, h, m) => (s * hn + h - h0) * 4 + m;
      if (cost.length < size) (cost = new Float64Array(size * 2)), (from = new Int32Array(size * 2)), (how = new Uint8Array(size * 2));
      cost.fill(1e9, 0, size), how.fill(0, 0, size);
      const tile = (s, y) => {
        const e = y - wg[s],
          p = wn[s] ? Math.min(3, Math.abs(y - wp[s])) : 0;
        return e * e * ww[s] + Y.side * Math.min(4, wn[s]) * 0.6 * p * p + (y < 0.05 && wg[s] > 0.7 ? 6 : 0);
      };
      const go = (i, s, h, m, c, k) => {
        if (h < h0 || h >= h0 + hn) return;
        const j = I(s, h, m);
        if (!(c < cost[j] - 1e-9)) return;
        // (A break with a crown on terraces costs less than nothing: such steps must not lead in a circle.)
        if (k == 1) for (let a = i; ; a = from[a]) if (a == j) return; else if (how[a] != 1) break;
        (cost[j] = c), (from[j] = i), (how[j] = k);
      };
      for (let h = h0; h < h0 + hn; h++) (cost[I(0, h, 0)] = meets(0, h)), (cost[I(0, h, 2)] = cost[I(0, h, 3)] = 1.5 + meets(0, h));
      for (let s = 0; s < n; s++) {
        // Breaks: from any height to any other, a cliff of three layers or more. The crown bends down to the edge, never up to it.
        if (s >= 4 && n - s >= 4 && (s0 + s) % 4 == 0) {
          const list = [],
            j = (d.steps && d.steps[at(s, 1)] ? 9 : Y.jump) * (d.face && dist[at(s, 1)] < 18 ? (d.face[at(s, 1)] ? 1 : 6) : dist[at(s, 1)] < 11 && !wall[at(s, 1)] ? 2 : 1) * (0.8 + 0.4 * dice(t0, s0 + s, 5)); // BLEND
          for (let h = h0; h < h0 + hn; h++) for (let m = 0; m < 4; m++) if (cost[I(s, h, m)] < 1e8) list.push([cost[I(s, h, m)], h, m]);
          list.sort((a, b) => a[0] - b[0]);
          for (const [c, h, m] of list.slice(0, 12))
            for (let e = h0; e < h0 + hn; e++) {
              if (Math.abs(e - h) < 3 || (e < h ? m == 2 : m == 3)) continue;
              if (e < h) go(I(s, h, m), s, e, 0, c + j - (m == 3 ? Y.crown : 0), 1), go(I(s, h, m), s, e, 3, c + j - (m == 3 ? Y.crown : 0) - Y.crown / 3, 1);
              else go(I(s, h, m), s, e, 0, c + j - (m == 2 ? Y.crown / 3 : 0), 1), go(I(s, h, m), s, e, 2, c + j - Y.crown - (m == 2 ? Y.crown / 3 : 0), 1);
            }
        }
        // A crease: straight from a slope to level ground or back. It is for low banks beside the road.
        const crease = Y.crease * (dist[at(s, 1)] < 9 || rim[at(s, 1)] < 12 ? 1 : 3.5);
        for (let h = h0; h < h0 + hn; h++)
          for (const m of [2, 3])
            for (const l of [0, 1]) {
              if (!l) go(I(s, h, m), s, h, 0, cost[I(s, h, m)] + crease, 1);
              go(I(s, h, l), s, h, m, cost[I(s, h, l)] + crease, 1);
            }
        for (let h = h0; h < h0 + hn; h++)
          for (let m = 0; m < 4; m++) {
            const i = I(s, h, m),
              c = cost[i];
            if (c >= 1e8) continue;
            for (let k = 2; k < MOVES.length; k++) {
              const v = MOVES[k];
              if (!v.in.includes(m) || s + v.len > n || h + v.dy < 0) continue;
              let e = c + (v.name ? Y.bend : 0),
                ok = true;
              for (let u = 0; u < v.len && ok; u++) {
                const y = h + v.mid[u];
                // Beside a road that climbs, the ground climbs with its deck.
                if (wm[s + u] < h + v.top[u] - 1e-6) for (let t = 0; t < 4 && ok; t++) ok = ceil[at(s + u, t)] >= h + v.top[u] - 1e-6 || d.flush(at(s + u, t), y);
                e += tile(s + u, y);
              }
              if (ok) go(i, s + v.len, h + v.dy, v.out, e, k);
            }
          }
      }
      let b = -1,
        c = 1e8;
      for (let h = h0; h < h0 + hn; h++)
        for (let m = 0; m < 4; m++) {
          const v = cost[I(n, h, m)] + (m > 1 ? 1.5 : 0) + meets(1, h);
          if (v < c) (c = v), (b = I(n, h, m));
        }
      if (b < 0) return;
      while (how[b]) {
        const v = MOVES[how[b]],
          a = from[b];
        if (v) {
          const s = Math.floor(a / 4 / hn),
            h = (Math.floor(a / 4) % hn) + h0;
          if (v.name) put(ax, v, s0 + s, t0, h);
          for (let u = 0; u < v.len; u++) for (let t = 0; t < 4; t++) settle(at(s + u, t), chain.length - 1, h, v, u);
        }
        b = a;
      }
    };
    // First along the edges of the road, so that its shoulders run with it in one piece. (Not where the road lies on the
    // floor: there the land has to rise from it.)
    for (const ax of [true, false])
      for (let t = 5; t + 9 < (ax ? H : W); t++) {
        const n = ax ? W : H,
          at = (s, e) => (ax ? (t + e) * W + s : s * W + t + e),
          edge = (q) => isRoad(q) && top[q] >= 0.6,
          ok = (s) => (edge(at(s, -1)) || edge(at(s, 4))) && [0, 1, 2, 3].every((e) => free[at(s, e)] && !done[at(s, e)]);
        for (let s = 5; s < n - 5; s++) {
          if (!ok(s)) continue;
          let e = s;
          while (e < n - 5 && ok(e)) e++;
          if (e - s >= 8) strip(ax, t, s, e);
          s = e;
        }
      }
    // Then over all the free ground, and again, shifted, over what was too narrow for them.
    for (const shift of [0, 2, 1, 3])
      for (const ax of [true, false])
        for (let t = 4 + shift; t + 8 < (ax ? H : W); t += 4) {
          const n = ax ? W : H,
            ok = (s) => {
              for (let e = 0; e < 4; e++) {
                const q = ax ? (t + e) * W + s : s * W + t + e;
                if (!free[q] || done[q] || (ax ? alongX(s, t) : !alongX(t, s)) == false) return false;
              }
              return true;
            };
          for (let s = 4; s < n - 4; s++) {
            if (!ok(s)) continue;
            let e = s;
            while (e < n - 4 && ok(e)) e++;
            if (e - s >= 4) strip(ax, t, s, e);
            s = e;
          }
        }
    stats.strokes = Date.now() - t0;

    // Slopes laid into ground that was there close its sides in their own colour: here the ground has to have it as well.
    const tint = new Set(); // layer * N + column
    // Low walls that are left get a slope laid over them or cut into the ground behind their edge. Pieces may lie in each
    // other here: what shows is the highest of them, thin sickles where they pass over one another. Every slope that is tried
    // is judged by the steps it leaves round it, and stays only if there is less of a wall than before.
    function hems() {
      const E = new Float32Array(4 * N), // each column's height at its four sides, as in SIDE
        SIDE = [1, -1, W, -W],
        near = new Float32Array(N);
      const lift = (p, q) => {
        // How high piece p is at the sides of column q.
        const { ax, v, s, h } = chain[p],
          u = (ax ? q % W : Math.floor(q / W)) - s,
          at = (u) => h + v.low + v.f(v.up ? u : v.len - u),
          a = at(u),
          b = at(u + 1),
          m = at(u + 0.5);
        return ax ? [b, a, m, m] : [m, m, b, a];
      };
      for (let q = 0; q < N; q++) {
        near[q] = dist[q] <= 14 ? 1 : 0.35;
        const e = piece[q] < 0 ? null : lift(piece[q], q);
        for (let k = 0; k < 4; k++) E[q * 4 + k] = e ? e[k] : top[q];
      }
      // What a step costs: the thin lips between strips little, a wall of one or two layers most, a cliff less again.
      const step = (g) => ((g = Math.abs(g)), g < 0.04 ? 0 : g < 1 ? 0.12 * g + 0.88 * g * g : g < 5 ? 1 + 0.2 * (Math.min(g, 3) - 1) : 1.1);
      const price = (q, k, h) => {
        const e = q + SIDE[k],
          o = E[e * 4 + (k ^ 1)];
        if (o < 0 || (isRoad(q) && isRoad(e))) return 0;
        // (Down to the water a bank may be a step.)
        return near[q] * step(h - o) * (kind[e] == WATER || kind[q] == WATER ? 0.4 : 1);
      };
      const fits = (q, l) => {
        for (let c = 0; c < 16; c++) {
          const a = q - (c & 3) - (c >> 2) * W;
          let ok = true;
          for (let e = 0; e < 16 && ok; e++) ok = solid[a + (e & 3) + (e >> 2) * W] > l;
          if (ok) return true;
        }
        return false;
      };
      const mark = new Int32Array(N),
        spotOf = new Int32Array(N),
        now = new Float32Array(128);
      let turn = 0;
      // What it changes to lay piece v there: less than nothing is better. cut: level ground gives way to it.
      const cells = [];
      const open = (q, e, hi) => top[q + e] >= 0 && Math.min(top[q + e], HH[q + e] + (sloped[q + e] ? 1 : 0)) < hi - 0.05;
      const judge = (ax, v, s, t, h, cut) => {
        const y0 = h + v.low;
        if (y0 < 0) return 0;
        turn++;
        cells.length = 0;
        let shows = 0,
          cuts = 0;
        for (let u = 0; u < v.len; u++) {
          const a = h + v.low + v.f(v.up ? u : v.len - u),
            b = h + v.low + v.f(v.up ? u + 1 : v.len - u - 1),
            m = h + v.mid[u],
            hi = Math.max(a, b),
            lo = Math.min(a, b);
          for (let w = 0; w < 4; w++) {
            const q = ax ? (t + w) * W + s + u : (s + u) * W + t + w,
              i = q * 4,
              was = Math.min(E[i], E[i + 1], E[i + 2], E[i + 3]);
            if (was >= hi - 1e-4 && !(cut && kind[q] == LAND && free[q] && !sloped[q] && !more.has(q) && HH[q] <= y0 + Math.round(v.len == 8 || v.name == 'BlockSlopedUp' ? 2 : 1))) {
              // It lies hidden in the ground here. Nothing else may be in its way.
              if (kind[q] == UNDER || kind[q] == WATER || HH[q] < y0) return 0;
              if (kind[q] == ROAD) {
                for (let l = y0; l < hi - 1e-4; l++) if (!d.stands(q, l)) return 0;
                // (Earth that is there already may have another colour: no side of the slope may lie in its open side.)
                if ((w == 0 && open(q, ax ? -W : -1, hi)) || (w == 3 && open(q, ax ? W : 1, hi)) || (u == 0 && open(q, ax ? -1 : -W, hi)) || (u == v.len - 1 && open(q, ax ? 1 : W, hi))) return 0;
              }
              continue;
            }
            if ((kind[q] != LAND && kind[q] != OPEN) || (kind[q] == LAND && !free[q]) || kind[q] == WATER) return 0;
            if (HH[q] < y0) return 0;
            if (kind[q] == OPEN ? !d.free(q, 0) || !d.free(q, Math.ceil(hi - 1e-4) - 1) : ceil[q] < hi - 1e-4) return 0;
            const set = cut && !sloped[q] && !more.has(q) && kind[q] == LAND && HH[q] > y0;
            if (set) cuts++;
            shows++;
            (mark[q] = turn), (spotOf[q] = cells.length);
            const n = cells.length * 4;
            for (let k = 0; k < 4; k++) {
              const e = ax ? (k == 0 ? b : k == 1 ? a : m) : k == 2 ? b : k == 3 ? a : m;
              now[n + k] = set ? e : Math.max(e, E[i + k]);
            }
            cells.push(q | (set ? 0x40000000 : 0));
          }
        }
        if (shows < 2 || (cut && !cuts)) return 0;
        let d0 = 0.7;
        for (let n = 0; n < cells.length; n++) {
          const q = cells[n] & 0x3fffffff;
          for (let k = 0; k < 4; k++) {
            const e = q + SIDE[k];
            if (mark[e] == turn) {
              if (k & 1) continue; // each pair once
              const m = spotOf[e];
              d0 += near[q] * (step(now[n * 4 + k] - now[m * 4 + (k ^ 1)]) - step(E[q * 4 + k] - E[e * 4 + (k ^ 1)]));
            } else d0 += price(q, k, now[n * 4 + k]) - price(q, k, E[q * 4 + k]);
          }
        }
        return d0;
      };
      const lay1 = (ax, v, s, t, h) => {
        const y0 = h + v.low,
          i = chain.length;
        // (Blocks beside a cut have to fit still.)
        const cutAt = cells.filter((c) => c & 0x40000000).map((c) => c & 0x3fffffff),
          was = cutAt.map((q) => [q, HH[q], solid[q]]);
        for (const q of cutAt) (HH[q] = y0), (solid[q] = Math.max(y0, Math.floor(h + v.min[(ax ? q % W : Math.floor(q / W)) - s] + 1e-6)));
        const seen = new Set();
        for (const q of cutAt) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
          const e = q + a + b * W;
          if (seen.has(e) || !HH[e]) continue;
          seen.add(e);
          if (!sloped[e] && kind[e] != ROAD && kind[e] != WATER && !cutAt.includes(e) && !fits(e, HH[e] - 1)) {
            for (const [q, l, m] of was) (HH[q] = l), (solid[q] = m);
            return false;
          }
        }
        put(ax, v, s, t, h);
        for (let u = 0; u < v.len; u++) for (let w = 0; w < 4; w++) {
          const q = ax ? (t + w) * W + s + u : (s + u) * W + t + w;
          for (let l = y0; l < h + Math.max(v.min[u], v.top[u]) - 0.01; l++) tint.add(l * N + q);
        }
        cells.forEach((c, n) => {
          const q = c & 0x3fffffff,
            u = (ax ? q % W : Math.floor(q / W)) - s,
            lo = h + Math.min(v.min[u], v.top[u]),
            set = c & 0x40000000;
          for (let k = 0; k < 4; k++) E[q * 4 + k] = now[n * 4 + k];
          if (set || (!sloped[q] && kind[q] != OPEN && lo >= HH[q] - 1e-4) || (kind[q] == OPEN && !sloped[q])) {
            // The slope is all that shows there.
            if (kind[q] == OPEN) kind[q] = LAND;
            (sloped[q] = 1), (piece[q] = i), (done[q] = free[q] = 1);
          } else (more.get(q) ?? more.set(q, []).get(q)).push(i);
          top[q] = Math.max(set ? 0 : top[q], h + v.mid[u]);
          solid[q] = Math.max(solid[q], Math.floor(lo + 1e-6));
        });
        return true;
      };
      // Small level spots, pits and knobs, first try the height of each of their neighbours.
      const even = () => {
        const seen = new Int32Array(N).fill(-1);
        let moved = 0;
        for (let q0 = 6 * W; q0 < N - 6 * W; q0++) {
          const flat = (q) => kind[q] == LAND && free[q] && !sloped[q] && !more.has(q);
          if (seen[q0] >= 0 || !flat(q0) || dist[q0] > 20) continue;
          const spot = [q0],
            h = HH[q0];
          seen[q0] = q0;
          for (let i = 0; i < spot.length; i++) for (const e of SIDE) if (seen[spot[i] + e] < 0 && flat(spot[i] + e) && HH[spot[i] + e] == h) (seen[spot[i] + e] = q0), spot.push(spot[i] + e);
          if (spot.length > 90) continue;
          const tries = new Set(),
            most = Math.min(...spot.map((q) => ceil[q]));
          const total = (v) => {
            let c = 0;
            for (const q of spot) for (let k = 0; k < 4; k++) {
              const e = q + SIDE[k];
              if (seen[e] == q0 && HH[e] == h && flat(e)) continue;
              const y = E[e * 4 + (k ^ 1)];
              if (y < 0) continue;
              (tries.add(Math.floor(y + 0.05)), tries.add(Math.ceil(y - 0.05)));
              c += step(v - y) * (kind[e] == OPEN ? 0.4 : 1);
            }
            return c;
          };
          // (Not far over what is wanted: a wall by the road is worse than a step.)
          const wish = spot.reduce((a, q) => a + G[q], 0) / spot.length;
          let best = h,
            bc = total(h) - 0.8;
          for (const v of [...tries].sort((a, b) => a - b)) {
            if (v == h || v < 0 || v > most || v > G[q0] + 7 || (v > h && v > wish + 1.2)) continue;
            const c = total(v) + 0.002 * spot.length * Math.abs(v - G[q0]);
            if (c < bc) (bc = c), (best = v);
          }
          if (best == h) continue;
          const set = (v) => {
            for (const q of spot) (HH[q] = solid[q] = v), (top[q] = v), E.fill(v, q * 4, q * 4 + 4);
          };
          set(best);
          let ok = true;
          for (const q of spot) {
            if (best && !fits(q, best - 1)) ok = false;
            if (best < h) for (let b = -3; b <= 3 && ok; b++) for (let a = -3; a <= 3 && ok; a++) {
              const e = q + a + b * W;
              if (HH[e] > best && !sloped[e] && (kind[e] == LAND || kind[e] == LEVEL || kind[e] == EARTH) && !fits(e, HH[e] - 1)) ok = false;
            }
            if (!ok) break;
          }
          ok ? moved++ : set(h);
        }
        return moved;
      };
      stats.even = even() + even();
      // Slots in a cliff that are narrower than a block are filled up to its edge.
      for (let n = 0; n < 2; n++)
        for (const e of [1, W])
          for (let q = 8 * W; q < N - 8 * W; q++) {
            if (kind[q] != LAND || !free[q] || HH[q - e] < HH[q] + 3 || top[q - e] < 0 || kind[q - e] == ROAD) continue;
            let w = 1;
            while (w < 4 && HH[q + w * e] < HH[q - e] - 2) w++;
            const v = Math.min(HH[q - e], HH[q + w * e]);
            if (w > 3 || kind[q + w * e] == ROAD) continue;
            let ok = true;
            for (let a = 0; a < w && ok; a++) ok = kind[q + a * e] == LAND && !!free[q + a * e] && ceil[q + a * e] >= v && v - HH[q + a * e] >= 2;
            if (!ok) continue;
            const was = [];
            for (let a = 0; a < w; a++) was.push(solid[q + a * e]), (solid[q + a * e] = v);
            for (let a = 0; a < w && ok; a++) ok = fits(q + a * e, v - 1);
            for (let a = 0; a < w; a++) {
              const p = q + a * e;
              if (!ok) solid[p] = was[a];
              else (HH[p] = top[p] = v), (sloped[p] = 0), (piece[p] = -1), more.delete(p), E.fill(v, p * 4, p * 4 + 4);
            }
          }
      const SLOPES = MOVES.filter((v) => v?.name);
      stats.hems = 0;
      const fresh = new Uint8Array((W >> 3) * ((H >> 3) + 1) + W).fill(255), // by cell of 8: in which round something changed there
        cell = (q) => (Math.floor(q / W) >> 3) * (W >> 3) + ((q % W) >> 3);
      for (let round = 0; round < 3; round++) {
        let some = 0;
        for (let q = 8 * W; q < N - 8 * W; q++) {
          const i = q % W;
          if (i < 9 || i > W - 10 || dist[q] > 18) continue;
          if (round && ![0, -8, 8, -8 * W, 8 * W].some((e) => fresh[cell(q + e)] == round - 1)) continue;
          for (let k = 0; k < 4; k++) {
            const e = q + SIDE[k], // the higher one
              g = E[e * 4 + (k ^ 1)] - E[q * 4 + k];
            if (g < 0.6 || g > 3.2 || E[q * 4 + k] < 0 || (kind[q] != LAND && kind[e] != LAND && kind[q] != OPEN)) continue;
            if (kind[q] == WATER || kind[e] == WATER || kind[q] == UNDER || kind[e] == UNDER) continue;
            const ax = k < 2,
              up = !(k & 1), // it rises towards higher numbers
              edge = ax ? (up ? i + 1 : i) : Math.floor(q / W) + (up ? 1 : 0),
              across = ax ? Math.floor(q / W) : i,
              hi = E[e * 4 + (k ^ 1)],
              best = [-0.5 * near[q], null];
            for (const v of SLOPES) {
              if (v.up != up) continue;
              const rise = Math.abs(v.dy);
              for (const y1 of hi % 1 < 0.05 || hi % 1 > 0.95 ? [Math.round(hi)] : [Math.floor(hi), Math.ceil(hi)]) {
                const h = v.up ? y1 - rise : y1; // its height at the end with the lower number
                for (let w = 0; w < 4; w++) {
                  // in: how far its high end is behind the wall
                  for (let n = 0; n < 4; n++) {
                    const s = up ? edge + n - v.len : edge - n,
                      c = judge(ax, v, s, across - w, h, false);
                    if (c < best[0]) (best[0] = c), (best[1] = [ax, v, s, across - w, h, false]);
                  }
                  for (let n = v.len; n > 0; n -= n > 4 ? 2 : 1) {
                    const s = up ? edge + n - v.len : edge - n,
                      c = judge(ax, v, s, across - w, h, true);
                    if (c < best[0]) (best[0] = c), (best[1] = [ax, v, s, across - w, h, true]);
                  }
                }
              }
            }
            if (!best[1]) continue;
            judge(...best[1]);
            if (lay1(...best[1].slice(0, 5))) some++, stats.hems++, (fresh[cell(q)] = round);
          }
        }
        if (!some) break;
      }
    }

    // ---- 3. the rest ----
    // Seams narrower than a strip: the piece beside one is laid again a few tiles over. For the rest of its width it lies in
    // itself, so the two are one surface.
    const over = ({ ax, v, s, t, h }, k) => {
      const at = (a, b) => (ax ? b * W + a : a * W + b),
        [b0, b1] = k > 0 ? [t + 4, t + 4 + k] : [t + k, t];
      let some = 0;
      for (let u = 0; u < v.len; u++)
        for (let b = b0; b < b1; b++) {
          const q = at(s + u, b);
          if (done[q] ? Math.abs(top[q] - h - v.mid[u]) > 0.01 : !free[q] || (ceil[q] < h + v.top[u] - 1e-6 && !d.flush(q, h + v.mid[u]))) return;
          if (!done[q]) some++;
        }
      if (some < v.len) return;
      put(ax, v, s, t + k, h);
      for (let u = 0; u < v.len; u++) for (let b = b0; b < b1; b++) if (!done[at(s + u, b)]) settle(at(s + u, b), chain.length - 1, h, v, u);
    };
    for (const k of [3, 2, 1]) for (let i = 0, n = chain.length; i < n; i++) over(chain[i], k), over(chain[i], -k);
    // The whole layers a column is solid to: under a slope a block may reach up into it.
    const solid = new Int16Array(N);
    const solids = () => {
      for (let q = 0; q < N; q++) {
        solid[q] = HH[q];
        if (piece[q] < 0) continue;
        const { ax, v, s, h } = chain[piece[q]];
        solid[q] = Math.floor(h + v.min[(ax ? q % W : Math.floor(q / W)) - s] + 1e-6);
      }
    };
    solids();
    // A block fits under column q in layer l when it is solid all over that layer.
    const holds = (q, l) => {
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++) {
          const c = q - a - b * W;
          let ok = true;
          for (let e = 0; e < 16 && ok; e++) ok = solid[c + (e & 3) + (e >> 2) * W] > l;
          if (ok) return true;
        }
      return false;
    };
    {
      // Level ground, as high as what lies beside it, the road first of all. Each column takes the height that leaves the
      // least wall round it, and all of them together settle in a few turns.
      let left = [];
      for (let q = 5 * W; q < N - 5 * W; q++) if (free[q] && !done[q]) left.push(q);
      stats.left = left.length;
      const may = (q, v) => v <= ceil[q] || d.flush(q, v),
        mine = new Uint8Array(N);
      for (const q of left) mine[q] = 1;
      const pick = (q, first) => {
        const vs = [];
        let sum = 0;
        for (const e of nb) {
          const y = top[q + e];
          if (y < 0) continue;
          const w = mine[q + e] ? 1 : isRoad(q + e) || kind[q + e] == LEVEL || kind[q + e] == OPEN ? 3 : 1;
          vs.push([y, w]), (sum += w);
        }
        if (!vs.length) return -1;
        let best = -1,
          bs = 1e9;
        for (const [y] of [...vs, [Math.round(G[q])]])
          for (const v of [Math.floor(y + 0.01), Math.ceil(y - 0.01)]) {
            // (Never up to a road high overhead.)
            if (v < 0 || v > G[q] + 7 || !may(q, v)) continue;
            // (And no higher than wanted for a neighbour's sake: that would only bring its wall nearer to the road.)
            let c = 0.04 * Math.abs(v - G[q]) + (dist[q] < 12 ? 0.25 * Math.max(0, v - G[q] - 1) : 0) + 0.5 * Math.max(0, Math.abs(v - G[q]) - 4) + (v == 0 && G[q] > 0.8 && kind[q] != WATER ? 0.6 : 0);
            for (const [u, w] of vs) c += w * Math.min(3, Math.abs(u - v));
            if (c < bs - 1e-6 || (c < bs + 1e-6 && v < best)) (bs = c), (best = v);
          }
        return best < 0 && !first ? Math.max(0, Math.min(Math.floor(ceil[q]), Math.round(G[q]))) : best;
      };
      let ring = left;
      for (let n = 0; n < 12 && ring.length; n++) {
        const next = [],
          set = [];
        for (const q of ring) {
          const v = pick(q, true);
          v < 0 ? next.push(q) : set.push([q, v]);
        }
        for (const [q, v] of set) top[q] = HH[q] = v;
        if (!set.length) break;
        ring = next;
      }
      for (const q of ring) top[q] = HH[q] = Math.max(0, Math.min(Math.floor(ceil[q]), Math.round(G[q])));
      for (let n = 0; n < 8; n++) {
        let moved = 0;
        for (const q of n % 2 ? [...left].reverse() : left) {
          const v = pick(q);
          if (v != HH[q]) (top[q] = HH[q] = v), moved++;
        }
        if (!moved) break;
      }
      // And only as high as a block really fits.
      for (let n = 0; n < 6; n++) {
        for (const q of left) solid[q] = HH[q];
        let moved = 0;
        for (const q of left)
          while (HH[q] > 0 && !holds(q, HH[q] - 1)) (top[q] = --HH[q]), moved++;
        if (!moved) break;
      }
      // Water stays water where only level ground went over it, but for what a narrow bank needs to carry a block.
      const spare = (q) => sunk[q] && !sloped[q],
        bank = new Uint8Array(N);
      for (let q = 5 * W; q < N - 5 * W; q++) {
        if (kind[q] != LAND || sloped[q] || HH[q] != base) continue;
        let c0 = -1,
          least = 17;
        for (let b = 0; b < 4 && least; b++)
          for (let a = 0; a < 4; a++) {
            const c = q - a - b * W;
            let n = 0;
            for (let e = 0; e < 16; e++) {
              const p = c + (e & 3) + (e >> 2) * W;
              if (spare(p) && !bank[p]) n += HH[p] < base ? 99 : 1;
              else if (solid[p] < base) n += 99;
            }
            if (n < least) (least = n), (c0 = c);
          }
        if (least && least < 17) for (let e = 0; e < 16; e++) if (spare(c0 + (e & 3) + (e >> 2) * W)) bank[c0 + (e & 3) + (e >> 2) * W] = 1;
      }
      for (let q = 0; q < N; q++) if (spare(q) && !bank[q]) (HH[q] = base - 1), (top[q] = d.water);
      for (const q of left) done[q] = 1;

      solids();
      // Narrow earth and level ground that no block fits in ends where one does, or there would be a hole in the ground round it.
      for (let n = 0; n < 6; n++) {
        let moved = 0;
        for (let q = 5 * W; q < N - 5 * W; q++) {
          if ((kind[q] != EARTH && kind[q] != LEVEL) || !HH[q] || holds(q, HH[q] - 1)) continue;
          while (HH[q] > 0 && !holds(q, HH[q] - 1)) solid[q] = --HH[q];
          if (kind[q] == LEVEL || deck[q] < 0) top[q] = HH[q];
          moved++;
        }
        if (!moved) break;
      }
    }
    if (!d.plain) hems(); // (left out when it has to be quick, as are slanted corners and buttresses of rock further down)
    stats.rest = Date.now() - t0;

    // ---- 4. cover ----
    {
      // Earth missing under road that no block fits in stays open. Of the open gaps only those that the air reaches count.
      const seen = new Set(),
        todo = [],
        room = (p, l) => HH[p] > l && !(gap.get(p)?.[l] > 1);
      const reach = (q, l) => {
        const g = gap.get(q);
        if (!g || !g[l] || g[l] == 1 || seen.has(l * N + q)) return;
        seen.add(l * N + q), todo.push(l * N + q);
      };
      for (let n = 0, moved = true; moved && n < 8; n++) {
        moved = false;
        for (const [q, g] of gap)
          for (let l = 0; l < g.length; l++) {
            if (g[l] != 1) continue;
            let ok = false;
            for (let c = 0; c < 16 && !ok; c++) {
              ok = true;
              for (let e = 0; e < 16 && ok; e++) ok = room(q - (c & 3) - (c >> 2) * W + (e & 3) + (e >> 2) * W, l);
            }
            if (!ok) (g[l] = 2), (moved = true);
          }
      }
      for (const [q, g] of gap) for (let l = 0; l < g.length; l++) if (g[l] == 2 && (l >= d.ceil(q) || nb.some((e) => HH[q + e] <= l))) reach(q, l);
      while (todo.length) {
        const k = todo.pop(),
          q = k % N,
          l = (k - q) / N;
        for (const e of nb) reach(q + e, l);
        reach(q, l + 1), reach(q, l - 1);
      }
      for (const [q, g] of gap) for (let l = 0; l < g.length; l++) if (g[l] == 2 && !seen.has(l * N + q)) g[l] = 3;
    }
    // Whether a side of a column is rock: told for each whole face, a run of columns side by side with the same way out.
    const rocky = new Uint8Array(N),
      ours = (q) => kind[q] != ROAD && HH[q] > 0 && (kind[q] != WATER || !!sloped[q] || HH[q] >= base);
    for (const [out, along, len] of [[1, W, H], [-1, W, H], [W, 1, W], [-W, 1, W]])
      for (let l = 1; l < (along == 1 ? H : W) - 1; l++) {
        let run = [],
          tall = 0;
        const close = () => {
          if (tall > (d.soil ?? 2.6)) for (const q of run) rocky[q] = 1; // BLEND
          (run = []), (tall = 0);
        };
        for (let s = 0; s < len; s++) {
          const q = along == 1 ? l * W + s : s * W + l,
            drop = top[q] < 0 || top[q + out] < 0 ? HH[q] - foot(q + out) : foot(q + out) < HH[q + out] ? HH[q] - foot(q + out) : Math.min(top[q] - top[q + out], HH[q] - HH[q + out] + 1);
          if (HH[q] <= foot(q + out) || !(ours(q) || gap.has(q))) close();
          else {
            // (A low step that runs into a cliff is still a step.)
            if (run.length && drop > (d.soil ?? 2.6) != tall > (d.soil ?? 2.6)) close(); // BLEND
            run.push(q), (tall = Math.max(tall, drop));
          }
        }
        close();
      }
    // Close to a cliff the low steps are rock as well: blocks are four tiles wide, and one of ground would lie over its face.
    const steep = [];
    for (let q = 5 * W; q < N - 5 * W; q++) if (rocky[q]) steep.push(q);
    for (const q of steep) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (nb.some((e) => foot(q + a + b * W + e) < HH[q + a + b * W])) rocky[q + a + b * W] = 1;
    let height = 0;
    for (let q = 0; q < N; q++) if (kind[q] != ROAD) height = Math.max(height, HH[q]);
    for (let q = 0; q < N; q++) if (kind[q] == ROAD) HH[q] = Math.min(HH[q], height);
    const need = new Uint8Array(N), // in the layer at hand: 1 its top shows, 2 only a side of it does
      tones = [], // by layer: what covers a column there, 1 ground, 2 rock, 3 path
      walled = []; // and which of its sides a wall on edge covers, by bits
    for (let l = 0; l < height; l++) tones.push(new Uint8Array(N)), walled.push(new Uint8Array(N));
    const EDGE = [[1, W, 2, 0, 2], [-1, W, 3, 1, 2], [W, 1, 4, 2, 0], [-W, 1, 5, 2, 1]]; // the way out, along, up axis, where its middle is
    // What shows in a layer: the columns whose tops do, and those of which only sides do.
    const shows = (l) => {
      const tops = [],
        sides = [];
      need.fill(0);
      for (let q = 5 * W; q < N - 5 * W; q++) {
        if (HH[q] <= l || !(ours(q) || fill(q, l)) || (kind[q] == WATER && l < base - 1)) continue;
        if (HH[q] == l + 1 && !sloped[q] && kind[q] != ROAD) (need[q] = 1), tops.push(q);
        else if (nb.some((e) => low(q + e, l))) (need[q] = 2), sides.push(q);
      }
      return [tops, sides];
    };
    // The block over column q that covers most of what is still open. fine(e): may it take in column e, which shows?
    const block = (q, l, rock, tone, fine, side, apart, any) => {
      let b0 = -1,
        bs = 0;
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++) {
          const c = q - a - b * W;
          if (c < 0 || c + 3 * W + 3 >= N) continue;
          let n = 0,
            ok = true;
          for (let e = 0; e < 16 && ok; e++) {
            const p = c + (e & 3) + (e >> 2) * W;
            if ((rock ? HH[p] : solid[p]) <= l || (gap.get(p)?.[l] > 1 && !(any && l < d.ceil(p))) || (need[p] && !fine(p)) || (apart && kind[p] == ROAD && HH[p] == l + 1)) ok = false;
            else if (need[p] && !tone[p]) n += need[p] == 1 || side ? 1 : -0.1;
          }
          if (ok && n > bs + 1e-6) (bs = n), (b0 = c);
        }
      return b0;
    };
    const layer = (list, l, me, col, fine, apart, any) => {
      const tone = tones[l];
      for (const q of list) {
        if (tone[q]) continue;
        const c = block(q, l, me == 2, tone, fine, need[q] == 2, apart, any);
        if (c < 0) continue;
        for (let e = 0; e < 16; e++) {
          const p = c + (e & 3) + (e >> 2) * W;
          if (need[p]) tone[p] = me;
        }
        parts.push(o('Block', x0 + (c % W) + 2, l, z0 + Math.floor(c / W) + 2, 0, 0, col));
      }
    };
    // First the tops. They keep out of the rock faces beside them wherever a block fits without.
    for (let l = height - 1; l >= 0; l--) {
      const [tops] = shows(l),
        tone = tones[l],
        way = (q) => need[q] == 1 && kind[q] == LEVEL && d.tone[q] == 1;
      layer(tops.filter(way), l, 3, colour.path, way); // (a path keeps its colour only where whole blocks fit on it)
      const plain = (q) => tone[q] != 3 && (need[q] == 1 || !rocky[q]);
      layer(tops, l, 1, colour.ground, plain, true);
      layer(tops, l, 1, colour.ground, plain);
      layer(tops, l, 1, colour.ground, (q) => tone[q] != 3);
      layer(tops, l, 1, colour.ground, () => true);
    }
    // The two ends of a block on edge close a side as well, that of the columns it ends at: marks them. from: its first column.
    const ends = (from, along, y0, y1) => {
      for (const [e, way] of [[from, -along], [from + 3 * along, along]]) for (let l = y0; l <= y1; l++) if (low(e + way, l)) walled[l][e] |= 1 << EDGE.findIndex((v) => v[0] == way);
    };
    // Would one that ends there leave the colour of the ground on those sides alone?
    const clean = (from, along, y0, y1) => {
      for (const [e, way] of [[from, -along], [from + 3 * along, along]]) for (let l = y0; l <= y1; l++) if (low(e + way, l) && (tones[l][e] == 1 || tones[l][e] == 3)) return false;
      return true;
    };
    // High walls: blocks on edge, four layers and four tiles at once.
    for (const [side, [out, along, axis, dx, dz]] of EDGE.entries())
      for (let q = 5 * W; q < N - 5 * W; q++) {
        if (!rocky[q] || HH[q] < 5) continue;
        for (let y = HH[q] - (sloped[q] ? 1 : 2); y >= 3; y -= 4) {
          const bit = 1 << side;
          let n = 0,
            ok = true;
          for (let a = 0; a < 4 && ok; a++) {
            const e = q + a * along;
            ok = ours(e) && !!rocky[e] && HH[e] >= y + (sloped[e] ? 1 : 2);
            for (let l = y - 3; l <= y && ok; l++)
              if (low(e + out, l)) {
                if (tones[l][e] || tint.has(l * N + e)) ok = false;
                else if (!(walled[l][e] & bit)) n++;
              }
          }
          if (!ok || n < 7 || !clean(q, along, y - 3, y)) continue;
          for (let a = 0; a < 4; a++) for (let l = y - 3; l <= y; l++) if (low(q + a * along + out, l)) walled[l][q + a * along] |= bit;
          ends(q, along, y - 3, y);
          parts.push(o('Block', x0 + (q % W) + dx, y - 1, z0 + Math.floor(q / W) + dz, 0, axis, colour.rock));
        }
      }
    // The sides of a column in a layer that are still open, each with a block on edge, wherever along and up and down it fits.
    const upright = (q, l, rock) => {
      const clash = (e, y) => (rock ? tones[y][e] == 1 || tones[y][e] == 3 || tint.has(y * N + e) : tones[y][e] == 2 || tones[y][e] == 3 || walled[y][e] || (rocky[e] && e != q));
      for (const [side, [out, along, axis, dx, dz]] of EDGE.entries()) {
        const bit = 1 << side;
        if (!low(q + out, l) || walled[l][q] & bit) continue;
        let done = false;
        for (let up = 0; up < 4 && !done; up++)
          for (let a = 0; a < 4 && !done; a++) {
            const c = q - a * along,
              y = l + up;
            if (y < 3) continue;
            let ok = true;
            for (let b = 0; b < 4 && ok; b++) {
              const e = c + b * along;
              ok = ours(e) && HH[e] >= y + (rock && !sloped[e] ? 2 : 1);
              for (let k = y - 3; k <= y && ok; k++) if (nb.some((n) => low(e + n, k))) ok = !clash(e, k);
            }
            if (!ok || (rock && !clean(c, along, y - 3, y))) continue;
            for (let b = 0; b < 4; b++)
              for (let k = y - 3; k <= y; k++)
                if (low(c + b * along + out, k)) {
                  if (rock) walled[k][c + b * along] |= bit;
                  else tones[k][c + b * along] = 1;
                }
            if (rock) ends(c, along, y - 3, y);
            parts.push(o('Block', x0 + (c % W) + dx, y - 1, z0 + Math.floor(c / W) + dz, 0, axis, rock ? colour.rock : colour.ground));
            done = true;
          }
        if (!done) return false;
      }
      tones[l][q] ||= rock ? 2 : 1;
      return true;
    };
    // Or with a three-cornered block: it closes one side and shows only an edge on the other, where the rock is.
    const HALF = { '-1,1': 0, '1,1': 1, '1,-1': 2, '-1,-1': 3 }; // the turn that brings its full corner there
    const wedge = (q, l) => {
      const make = [];
      for (const [side, [out, along]] of EDGE.entries()) {
        if (!low(q + out, l) || walled[l][q] & (1 << side)) continue;
        let done = false;
        for (const rock of tones[l][q + along] == 1 || tones[l][q - along] == 1 ? [false, true] : [true, false])
          for (const s of [1, -1]) {
            if (done) continue;
            let ok = true;
            for (let k = 0; k < 4 && ok; k++)
              for (let j = 0; j <= k && ok; j++) {
                const e = q + s * along * k - out * j;
                ok = (rock ? HH[e] : solid[e]) > l && !(gap.get(e)?.[l] > 1) && (HH[e] > l + 1 || !!sloped[e] || (!rock && tones[l][e] != 3));
                if (ok && (!j || k == 3) && nb.some((n) => low(e + n, l))) ok = rock ? tones[l][e] != 1 && tones[l][e] != 3 && !tint.has(l * N + e) : tones[l][e] != 2 && tones[l][e] != 3 && (k == 0 || !walled[l][e]);
              }
            if (!ok) continue;
            const c = [q, q + s * along * 3 - out * 3].map((e) => [e % W, Math.floor(e / W)]),
              dir = [out, s * along].map((e) => (Math.abs(e) == W ? [0, Math.sign(e)] : [e, 0]));
            make.push([o('HalfBlock', x0 + Math.min(c[0][0], c[1][0]) + 2, l, z0 + Math.min(c[0][1], c[1][1]) + 2, HALF[[dir[0][0] + dir[1][0], dir[0][1] + dir[1][1]]], 0, rock ? colour.rock : colour.ground), rock, s, along]);
            done = true;
          }
        if (!done) return false;
      }
      for (const [p, rock, s, along] of make) {
        parts.push(p);
        for (let k = 0; k < 4; k++) tones[l][q + s * along * k] ||= rock ? 2 : 1;
      }
      return true;
    };
    // Then the sides that are left: ground for a low step, rock for all else.
    for (let l = height - 1; l >= 0; l--) {
      const [, sides] = shows(l),
        tone = tones[l],
        wall = walled[l];
      for (const q of sides) if (wall[q] && !tone[q] && !EDGE.some((e, n) => low(q + e[0], l) && !(wall[q] & (1 << n)))) tone[q] = 2;
      const soft = (q) => tone[q] != 2 && tone[q] != 3 && !wall[q];
      const tinted = (q) => tint.has(l * N + q);
      layer(sides.filter(tinted), l, 1, colour.ground, (q) => soft(q) && (tone[q] == 1 || tinted(q) || !rocky[q]));
      layer(sides.filter((q) => !rocky[q]), l, 1, colour.ground, (q) => soft(q) && (tone[q] == 1 || !rocky[q]));
      layer(sides, l, 2, colour.rock, (q) => need[q] == 2 && tone[q] != 1 && tone[q] != 3 && !tinted(q));
      layer(sides, l, 1, colour.ground, soft);
      // Corners no flat block fits in without a clash of colours get one on edge.
      for (const q of sides) if (!tone[q]) (rocky[q] && upright(q, l, true)) || wedge(q, l) || upright(q, l, true) || upright(q, l, false);
      layer(sides, l, 1, colour.ground, () => true);
      layer(sides, l, 2, colour.rock, () => true, false, true); // (where earth is missing under road, a block may reach into the gap)
      for (const q of sides) if (!tone[q]) (stats.open = (stats.open ?? 0) + 1), (stats.openAt ??= []).push([x0 + (q % W), l, z0 + Math.floor(q / W), "k" + kind[q], "h" + HH[q]].join());
    }
    stats.cover = Date.now() - t0;

    // ---- 5. facets ----
    const RT = root.TM_DATA.rotations,
      rotOf = (axis, v) => [0, 1, 2, 3].find((t) => Math.abs(-RT[axis][t][2] - v[0]) + Math.abs(-RT[axis][t][5] - v[1]) + Math.abs(-RT[axis][t][8] - v[2]) < 0.1);
    const roof = (q) => (sloped[q] || more.has(q) ? Math.ceil(top[q]) : HH[q]), // nothing leans into the ground's own surface from here up
      air = (q, l) => !isRoad(q) && kind[q] != LEVEL && kind[q] != UNDER && dist[q] >= 1 && HH[q] <= l && d.free(q, l),
      used = new Set();
    // A slope on edge against a wall: n the way out of it, plane where the wall is, rise the way it gets thicker (in x, y, z).
    const onEdge = (name, axis, x, y, z, rise) => {
      const v = name.startsWith('BlockSlopeDown') ? rise.map((c) => -c) : rise;
      parts.push(o(name, x0 + x, y, z0 + z, rotOf(axis, v), axis, colour.rock));
    };
    stats.facets = 0;
    // The inner corners of a cliff are filled with half blocks, its edge runs across them and so does the ground on top.
    stats.corners = 0;
    for (let q = d.plain ? N : 9 * W; q < N - 9 * W; q++) {
      if (dist[q] < 3 || used.has(q)) continue;
      for (const [dx, dz, turn] of [[-1, 1, 0], [1, 1, 1], [1, -1, 2], [-1, -1, 3]]) {
        // (The corner is at q, on its sides dx and dz.)
        if (HH[q + dx] <= HH[q] + 2 || HH[q + dz * W] <= HH[q] + 2) continue;
        const walls = [],
          cells = [];
        for (let a = 0; a < 4; a++) {
          walls.push(q + dx - dz * a * W, q + dz * W - dx * a);
          for (let b = 0; a + b < 4; b++) cells.push(q - dx * a - dz * b * W);
        }
        const edge = Math.min(...walls.map((e) => HH[e])),
          low = Math.min(...cells.map((e) => HH[e])),
          high = Math.max(...cells.map(roof));
        if (edge < high + 3 || edge > low + 30 || walls.filter((e) => HH[e] == edge && !sloped[e] && tones[edge - 1][e] == 1).length < 4) continue;
        if (cells.some((e) => used.has(e) || (dist[e] < 2.5 && d.ceil(e) < edge))) continue;
        let ok = true;
        for (const e of cells) for (let l = HH[e]; l < edge && ok; l++) ok = air(e, l);
        if (!ok || walls.some((e) => kind[e] == ROAD)) continue;
        for (let l = low; l < edge; l++) parts.push(o('HalfBlock', x0 + (q % W) + (dx > 0 ? -1 : 2), l, z0 + Math.floor(q / W) + (dz > 0 ? -1 : 2), turn, 0, l == edge - 1 || walls.filter((e) => tones[l][e] == 1).length > 3 ? colour.ground : colour.rock)); // BLEND
        for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) used.add(q - dx * a - dz * b * W);
        stats.corners++;
        break;
      }
    }
    // Does the ground of column q show a side of its own colour towards its neighbour e in layer l? Rock whose face lies in that
    // plane would be a second colour in it.
    const tall = (q) => (sloped[q] || more.has(q) ? top[q] : HH[q]),
      bare = (q, e, l) => tall(q) > l + 0.01 && (tall(e) < Math.min(l + 1, tall(q)) - 0.01 || low(e, l)) && (sloped[q] || more.has(q) || tones[l][q] != 2);
    for (const [out, along, axis] of d.plain ? [] : EDGE) {
      const lineN = along == 1 ? H : W,
        len = along == 1 ? W : H,
        at = (s, l) => (along == 1 ? l * W + s : s * W + l);
      // Is there room for rock from column e outwards in layers y .. y + 3? It may start in the ground, only not where a side of
      // the ground lies in the plane of its face.
      const room = (e, y, deep, tall = 4) => {
        for (let k = 0; k < deep; k++)
          for (let l = y; l < y + tall; l++) {
            const q = e + k * out;
            if ((k == deep - 1 && bare(q, q + out, l)) || (HH[q] <= l && !air(q, l))) return false;
          }
        return true;
      };
      const place = (name, s, l, y, dir) => {
        const line = l + (out > 0 ? 0 : 1), // the plane of the wall behind column line l
          c = dir > 0 ? s + 2 : s - 2;
        onEdge(name, axis, along == 1 ? c : line, y + 2, along == 1 ? line : c, along == 1 ? [-dir, 0, 0] : [0, 0, -dir]);
        stats.facets++;
      };
      for (let l = 6; l < lineN - 6; l++)
        for (let s = 9; s < len - 9; s++) {
          const q = at(s, l);
          if (HH[q - out] <= roof(q) + Math.max(3, d.soil ?? 0) || used.has(q) || HH[q - out] > HH[q] + 40 || kind[q - out] == ROAD) continue; // BLEND
          for (const dir of [1, -1]) {
            // The inner corner of a wall: the slope is thickest in the corner and thins out along the wall.
            const side = q - dir * along;
            if (HH[side] <= roof(q) + 3) continue;
            let foot = 999,
              edge = Math.min(HH[side], 999),
              n = 0;
            for (; n < 8; n++) {
              const e = q + dir * n * along;
              if (HH[e] >= HH[e - out] - 3) break;
              if (n < 4) (foot = Math.min(foot, HH[e])), (edge = Math.min(edge, HH[e - out]));
            }
            if (n < 4) continue;
            const deep = HH[side + out] > roof(q) + 3 ? 2 : 1,
              name = deep == 2 ? 'BlockSlopedUp' : dice(s, l, axis) < 0.5 ? 'BlockSlopeUp' : 'BlockSlopeDown';
            let any = false;
            for (let y = foot; y + 4 <= edge - (sloped[side] ? 0 : 1); y += 4) {
              let ok = true;
              for (let a = 0; a < 4 && ok; a++) ok = room(q + dir * a * along, y, a < 2 ? deep : 1);
              if (!ok) break;
              place(name, dir > 0 ? s : s + 1, l, y, dir);
              any = true;
            }
            if (any) for (let a = 0; a < 4; a++) used.add(q + dir * a * along);
          }
        }
      // Long walls: buttresses of rock stand before them, side by side, each from the ground up to its own height: a wedge at
      // both ends, blocks between, and over the blocks a piece that leans back to the wall.
      for (let l = 6; l < lineN - 6; l++)
        for (let s = 8 + Math.floor(4 * dice(l, axis, 9)); s + 8 < len - 8; ) {
          const line = l + (out > 0 ? 0 : 1),
            most = 2 + Math.floor(3 * dice(s, l, axis + 20)); // cells of four tiles, the wedges with them
          // What of the wall from here on can carry one: by cell the ground before it and the edge over it.
          const cells = [];
          let skip = 4;
          for (let n = 0; n < most && s + 4 * n + 4 < len - 8; n++) {
            let foot = 999,
              low = -1,
              edge = 999,
              ok = true;
            for (let a = 0; a < 4 && ok; a++) {
              const e = at(s + 4 * n + a, l);
              (foot = Math.min(foot, HH[e])), (low = Math.max(low, HH[e])), (edge = Math.min(edge, HH[e - out]));
              ok = kind[e - out] != ROAD && HH[e - out] <= HH[e] + 40 && !used.has(e) && edge >= low + 3 && edge >= 4;
              if (!ok && !n) skip = a + 1;
            }
            if (!ok) break;
            // (It stays under the edge, but for a low wall.)
            cells.push([foot, edge - (edge > low + 4 && edge > 4 ? 1 : 0)]);
          }
          if (!cells.length) {
            s += skip;
            continue;
          }
          const n = cells.length * 4,
            deep = dice(s, l, axis + 30) < 0.65 ? 2 : 1,
            // (Before a low wall it starts in the ground.)
            foot = Math.max(0, Math.min(...cells.map((c) => Math.min(c[0], c[1] - 4)))),
            // Some look over the edge a little, so that it is no ruler's line. (Not where a road runs along it.)
            over = dist[at(s, l)] > 3 && dist[at(s + n - 1, l)] > 3 && dice(s, l, axis + 90) < 0.5 ? 3 : 0,
            last = cells.length - 1,
            // (One that stands alone has upright ends too.)
            plain = (y) => [0, 1].every((k) => k >= deep || (!bare(at(s, l) + k * out, at(s - 1, l) + k * out, y) && !bare(at(s + 3, l) + k * out, at(s + 4, l) + k * out, y))),
            most1 = cells.map(([, edge], c) => {
              let y = foot;
              while (y < edge + (c && c < last ? over : 0) && [0, 1, 2, 3].every((a) => room(at(s + 4 * c + a, l), y, deep, 1)) && (last || plain(y))) y++;
              return y;
            });
          if (Math.min(...most1) < foot + 4) {
            s += 4;
            continue;
          }
          // How high each part of it goes: the ends less than what is between them.
          const base = Math.max(...most1) - (over || dice(s, l, axis + 40) < 0.4 ? 0 : (Math.max(...most1) - foot) * 0.5 * dice(s, l, axis + 50)),
            high = most1.map((m, c) => ((c && c < last) || !last ? clamp(Math.round(base - 3 * dice(s + c, l, axis + 60)), foot + 4, m) : 0));
          if (last) for (const [c, by] of [[0, 1], [last, last - 1]]) high[c] = clamp(Math.min(high[by] || Math.round(base), most1[by]) - 1 - Math.floor(3 * dice(s + c, l, axis + 70)), foot + 4, most1[c]);
          // The pieces of a part, one over the other: [height, leaning?]. The last one lies over the one before as far as it has to.
          const stack = high.map((h, c) => {
            const list = [];
            for (let y = foot; ; y += 4) {
              const top = y + 4 >= h;
              list.push([top ? h - 4 : y, top || dice(s, l + y, axis + 100) < 0.35]);
              if (top) return list;
            }
          });
          const wedge = deep == 2 ? 'BlockSlopedUp' : 'BlockSlopeDown',
            // Is all of a part's side at that height covered by its neighbour c?
            shut = (c, y) => (c < 0 || c > last ? false : !c || c == last ? high[c] >= y + 4 : stack[c].every(([v, lean]) => !lean || v >= y + 4 || v + 4 <= y) && high[c] >= y + 4);
          for (let c = 0; c <= last; c++)
            for (const [y, lean] of stack[c]) {
              stats.facets++;
              const x = s + 4 * c + 2;
              if (last && (!c || c == last)) place(wedge, c ? s + 4 * c : s + 4, l, y, c ? 1 : -1);
              else if (lean) onEdge(wedge, axis, along == 1 ? x : line, y + 2, along == 1 ? line : x, [0, -1, 0]);
              // (Hollow behind, but where one can look in from the side.)
              else for (let k = shut(c - 1, y) && shut(c + 1, y) ? deep - 1 : 0; k < deep; k++) {
                const p = line + Math.sign(out) * k;
                onEdge('Block', axis, along == 1 ? x : p, y + 2, along == 1 ? p : x, along == 1 ? [1, 0, 0] : [0, 0, 1]);
              }
            }
          for (let a = 0; a < n; a++) used.add(at(s + a, l));
          s += n + 4 * Math.floor(1.7 * dice(s, l, axis + 80));
        }
    }

    // ---- 6. shore ----
    stats.round = 0;
    {
      const wet = new Set(d.cells.map(([x, z]) => (z - z0) * W + x - x0)),
        dry = (q) => kind[q] != WATER && kind[q] != UNDER && top[q] >= base - 0.1 && top[q] < base + 6;
      for (const c of wet) {
        for (const [a, b, round, slant] of [[-1, -1, 0, 3], [-1, 1, 1, 0], [1, 1, 2, 1], [1, -1, 3, 2]]) {
          const side = [0, 1, 2, 3].map((e) => c + e * W + (a < 0 ? -1 : 4)),
            other = [0, 1, 2, 3].map((e) => c + e + (b < 0 ? -W : 4 * W));
          if (!side.every(dry) || !other.every(dry) || !wet.has(c - 4 * a) || !wet.has(c - 4 * b * W)) continue;
          let ok = true;
          for (let e = 0; e < 16 && ok; e++) {
            const q = c + (e & 3) + (e >> 2) * W;
            ok = !sloped[q] && HH[q] < base && d.free(q, base - 1);
          }
          if (!ok) break;
          // A stair of cells becomes a straight slanting shore, a corner on its own a round one.
          const stair = wet.has(c - 4 * a + 4 * b * W) || wet.has(c + 4 * a - 4 * b * W);
          parts.push(o(stair ? 'HalfBlock' : 'BlockInnerCorner', x0 + (c % W) + 2, base - 1, z0 + Math.floor(c / W) + 2, stair ? slant : round, 0, colour.ground));
          stats.round++;
          break;
        }
      }
    }

    stats.slopes = chain.length;
    stats.ms = Date.now() - t0;

    // Is this point inside the ground? (What lies in there is never seen, though the hill is hollow.)
    const inside = (x, y, z) => {
      const i = Math.floor(x) - x0,
        j = Math.floor(z) - z0;
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const q = j * W + i;
      // (A slope covers the blocks it lies on from its very foot, where it is thinner than any test can tell.)
      return y < (piece[q] < 0 && !more.has(q) ? HH[q] : Math.max(HH[q] + 0.1, heightAt(x, z))) - 0.01;
    };
    // How high the step is between column q and the next one along x (side 0) or z (side 2).
    const lip = (q, side) => {
      const x = x0 + (q % W),
        z = z0 + Math.floor(q / W);
      return side ? Math.abs(heightAt(x + 0.5, z + 0.9999) - heightAt(x + 0.5, z + 1.0001)) : Math.abs(heightAt(x + 0.9999, z + 0.5) - heightAt(x + 1.0001, z + 0.5));
    };
    return { parts, height: heightAt, inside, HH, sloped, top, leans: used, stats, step: lip };
  }

  root.TM.autodecoSmooth = { calm, lay, KIND, STYLE };
})();
