// Auto deco's maps high in the air: what a route is given that runs far over the floor, where hills and lakes round it
// would make no sense. Loaded after tm_autodeco_builds.js (and the files with its buildings) and tm_autodeco_land.js.
//
// A high map is one place with one idea (IDEAS), picked by the scene, the height and the seed:
// - isles: islands that float, grass on top and thick rock tapering under them, strung along the road; a stone or
//   natural arch carries the road from one to the next. A village, a herd or old stones stand on the widest ones.
// - docks: such islands, with airships moored at quays and balloons out over the edge. (Only where a ship finds a berth.)
// - needles: mesas and rock needles that rise from the floor through a sea of cloud, the road leaping between them.
// - keep: a castle on a great rock of its own, the road coming round it on a viaduct between lesser crags with towers.
// - span: a viaduct on tall piers over a wide valley with a river and woods, touching down on a crag now and then.
//
// The land is shaped in cells of 4 by 4 tiles whose heights step by two layers (cells), on the raster of the road's own
// pieces. All rock, earth, arches, piers and water is drawn into one field of tiles (field). Slopes and slanting corners
// then go into its steps and corners (facets), unless the terrain is to be blocky, and blocks cover what can be seen of the
// rest (the inside stays hollow). Clouds are made the same way (heap). Nothing is drawn into the driving space or into the
// sight line of a corner, so a road passing under another one runs through a cutting or a tunnel by itself.
// The animals and what they do come from tm_autodeco_herds.js, on meadows kept level for them.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    { hypot, abs, min, max, floor, ceil, round, sqrt, cos, sin, PI } = Math;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

  const { KeySet, KeyMap } = root.TM.autodecoKeys ?? { KeySet: Set, KeyMap: Map }; // for tiles, see tm_autodeco_builds.js

  // What a tile of the field is: nothing, rock, earth (the season's ground), water, a path, cut stone.
  const ROCK = 1,
    EARTH = 2,
    WATER = 3,
    PATH = 4,
    STONE = 5,
    DECK = 6,
    SLANT = 7; // a slope or a slanting corner fills it

  // float: islands with an underside, or rock down to the floor. land and gap: how long the road stays on one and how far
  // it is to the next, in tiles. wide: how far the land goes to each side. hills: how high it rises beside the road.
  const IDEAS = {
    isles: { float: true, land: [54, 96], gap: [24, 40], wide: 15, hills: 9 },
    docks: { float: true, land: [54, 90], gap: [24, 40], wide: 14, hills: 7 },
    needles: { float: false, land: [22, 36], gap: [48, 80], wide: 7, hills: 8 },
    keep: { float: false, land: [30, 46], gap: [60, 110], wide: 9, hills: 8 },
    span: { float: false, land: [26, 40], gap: [100, 190], wide: 8, hills: 4 },
  };

  // What the place is called, by the kind of scene.
  const TITLES = {
    isles: { wild: 'Wild islands in the sky', town: 'A village in the clouds', old: 'Forgotten islands in the sky' },
    docks: { any: 'The airship harbour' },
    needles: { any: 'Rock needles over a sea of cloud', low: 'Rock needles and natural arches' },
    keep: { any: 'The castle in the clouds', low: 'The castle on the great rock' },
    span: { any: 'The viaduct over the valley' },
  };

  // A smooth random value 0..1 over the map, changing over about scale tiles.
  function noise(r, scale) {
    const salt = (r() * 4294967296) | 0,
      ox = r() * 999,
      oz = r() * 999;
    const h = (i, j) => {
      let v = Math.imul((Math.imul(i, 374761393) + Math.imul(j, 668265263)) ^ salt, 1274126177);
      v = Math.imul(v ^ (v >>> 13), 1274126177);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    return (x, z) => {
      const a = x / scale + ox,
        b = z / scale + oz,
        i = floor(a),
        j = floor(b),
        u = ease(a - i),
        w = ease(b - j);
      return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w;
    };
  }

  // ==== the field of tiles ===========================================================================================
  // Columns of the grid (see tm_autodeco.js), each hy tiles high from the floor.
  function field(grid, hy) {
    const { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      V = new Uint8Array(GW * GH * hy),
      live = new Uint8Array(GW * GH), // columns with anything in them
      STEP = [GW * hy, 1, hy]; // to the next tile along z, y, x
    const at = (x, z) => (x < GX + 4 || z < GZ + 4 || x >= GX + GW - 4 || z >= GZ + GH - 4 ? -1 : (z - GZ) * GW + x - GX);
    const get = (x, y, z) => {
      const q = at(x, z);
      return q < 0 || y < 0 || y >= hy ? 0 : V[q * hy + y];
    };
    const set = (x, y, z, m) => {
      const q = at(x, z);
      if (q < 0 || y < 0 || y >= hy) return;
      V[q * hy + y] = m;
      if (m) live[q] = 1;
    };
    const F = { thin: false, flat: false }; // flat: its underside is never seen. thin: water does not fill its tile, so what is beside and under it shows
    // A block lies flat (n: its thin side along y) or stands (thin along x or z). [the other two directions, name of n]
    const FLAT = [[STEP[2], STEP[0]], [STEP[1], STEP[0]], [STEP[2], STEP[1]]];
    // Leaves only tiles that some block of 4 by 4 by 1 covers without sticking out.
    function open() {
      const keep = new Uint8Array(V.length);
      for (const [a, b] of FLAT)
        for (let q = 0; q < live.length; q++) {
          if (!live[q]) continue;
          for (let i = q * hy, e = i + hy; i < e; i++) {
            if (!V[i] || (a == 1 || b == 1 ? i + 4 > e : false)) continue;
            let ok = true;
            for (let u = 0; u < 4 && ok; u++) for (let v = 0; v < 4; v++) if (!V[i + u * a + v * b]) { ok = false; break; }
            if (ok) for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) keep[i + u * a + v * b] = 1;
          }
        }
      for (let q = 0; q < live.length; q++) if (live[q]) for (let i = q * hy; i < (q + 1) * hy; i++) if (!keep[i]) V[i] = 0;
    }
    // Covers every tile that shows. Gives [direction, x, y, z, material] of each block, x y z its low corner.
    function cover() {
      const shows = new Uint8Array(V.length),
        list = [],
        done = new Uint8Array(V.length);
      const airy = (v) => !v || (F.thin && v == WATER),
        half = (v) => airy(v) || v == SLANT; // (a slanting corner hides what is beside it, not what is over it)
      for (let q = 0; q < live.length; q++) {
        if (!live[q]) continue;
        for (let y = hy - 1; y >= 0; y--) {
          const i = q * hy + y;
          if (half(V[i])) continue;
          if (airy(V[i + STEP[2]]) || airy(V[i - STEP[2]]) || airy(V[i + STEP[0]]) || airy(V[i - STEP[0]]) || (y && !F.flat && half(V[i - 1])) || y == hy - 1 || half(V[i + 1])) (shows[i] = V[i]), list.push(i);
          // Beside a slanting corner it needs no cover, but a block of another colour would come out along the slant.
          else if ([STEP[2], -STEP[2], STEP[0], -STEP[0]].some((d) => V[i + d] == SLANT)) (shows[i] = V[i]), (done[i] = 1);
        }
      }
      // How many tiles still open a block of material m from corner i would cover, or -1.
      const worth = (i, a, b, m) => {
        let n = 0;
        for (let u = 0; u < 4; u++)
          for (let v = 0; v < 4; v++) {
            const j = i + u * a + v * b;
            if (half(V[j]) || (shows[j] && shows[j] != m)) return -1;
            if (shows[j] && !done[j]) n++;
          }
        return n;
      };
      const inside = (i, a, b, u, v) => {
        const c = i - u * a - v * b,
          up = a == 1 ? u : b == 1 ? v : -1;
        return up < 0 || ((i % hy) - up >= 0 && (i % hy) - up + 4 <= hy) ? c : -1;
      };
      const best = (i, m) => {
        let bw = 0,
          bc = null;
        for (let n = 0; n < 3; n++) {
          const [a, b] = FLAT[n];
          for (let u = 0; u < 4; u++)
            for (let v = 0; v < 4; v++) {
              const c = inside(i, a, b, u, v);
              if (c < 0) continue;
              const w = worth(c, a, b, m);
              if (w > bw) (bw = w), (bc = [n, c]);
              if (w == 16) return bc;
            }
        }
        return bc;
      };
      // Where a tile is in no block of one material, the block over it with the fewest others in it turns all into the
      // strongest one it holds. Materials only ever get stronger, so this comes to an end with every tile covered.
      const RANK = { [WATER]: 1, [PATH]: 2, [EARTH]: 3, [DECK]: 4, [STONE]: 5, [ROCK]: 6 };
      let todo = list;
      while (todo.length) {
        const again = [];
        for (const i of todo) {
          if (best(i, shows[i])) continue;
          let least = 99,
            pick = null;
          for (const [a, b] of FLAT)
            for (let u = 0; u < 4; u++)
              for (let v = 0; v < 4; v++) {
                const c = inside(i, a, b, u, v);
                if (c < 0) continue;
                let m = shows[i],
                  n = 0;
                for (let s = 0; s < 16 && n < 99; s++) {
                  const k = c + (s >> 2) * a + (s & 3) * b;
                  if (half(V[k])) n = 99;
                  else if (shows[k] && RANK[shows[k]] > RANK[m]) m = shows[k];
                }
                for (let s = 0; s < 16 && n < 99; s++) {
                  const k = c + (s >> 2) * a + (s & 3) * b;
                  if (shows[k] && shows[k] != m) n++;
                }
                if (n < least) (least = n), (pick = [c, a, b, m]);
              }
          if (!pick) continue;
          for (let s = 0; s < 16; s++) {
            const k = pick[0] + (s >> 2) * pick[1] + (s & 3) * pick[2];
            if (shows[k] && shows[k] != pick[3]) (shows[k] = pick[3]), again.push(k);
          }
        }
        // A changed tile may have been in the block of a neighbour.
        todo = again.length ? list : again;
      }
      const out = [];
      for (const i of list) {
        if (done[i]) continue;
        const b = best(i, shows[i]);
        if (!b) continue;
        const [n, c] = b,
          [a, d] = FLAT[n];
        for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) done[c + u * a + v * d] = 1;
        const q = floor(c / hy);
        out.push([n, GX + (q % GW), c % hy, GZ + floor(q / GW), shows[i]]);
      }
      return { out };
    }
    return Object.assign(F, { V, live, wide: GW, at, get, set, open, cover, STEP, hy });
  }

  // ==== rock and hills in slants =====================================================================================
  // The land is shaped in cells of 4 by 4 tiles. Where its steps meet, slopes and slanting corners go in, so that hills
  // roll, cliffs run on in facets and nothing looks like a stair. A field's cells start at x0, z0 (in tiles).
  function cells(grid, px, pz) {
    const x0 = grid.x0 - ((((grid.x0 - px) % 4) + 4) % 4),
      z0 = grid.z0 - ((((grid.z0 - pz) % 4) + 4) % 4),
      w = ceil((grid.x0 + grid.w - x0) / 4),
      d = ceil((grid.z0 + grid.h - z0) / 4);
    return { x0, z0, w, d, n: w * d, of: (x, z) => floor((z - z0) / 4) * w + floor((x - x0) / 4), X: (c) => x0 + 4 * (c % w), Z: (c) => z0 + 4 * floor(c / w) };
  }
  // may(x, y, z): may something be put there; keep(cell): it stays square; colour: material -> colour; dice(x, y, z): 0..1, which walls get a buttress.
  // corners() closes the inner corners of walls (before the field is covered: it hides the walls behind), slopes() the rest.
  function facets(F, G, { may, colour, dice, keep = () => false }) {
    const B = root.TM.autodecoBuilds,
      HALF = root.TM_AUTODECO.stock.HalfBlock,
      { V, hy, at } = F,
      SOLID = 1,
      AIR = 2,
      FREE = 3, // air, and something may go there
      SHUT = 4, // air, and nothing may
      DONE = 5; // a slope is in it
    const st = new Uint8Array(G.n * hy),
      mat = new Uint8Array(G.n * hy),
      parts = [],
      SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // round, so that s and s + 1 meet in a corner
    let live = [];
    function read() {
      const near = new Uint8Array(G.n);
      live = [];
      st.fill(0);
      for (let c = 0; c < G.n; c++) {
        const q0 = at(G.X(c), G.Z(c));
        if (q0 < 0 || at(G.X(c) + 3, G.Z(c) + 3) < 0) continue;
        // (Its 16 columns: four by four of the grid. One with nothing in it is air from top to bottom.)
        let any = false;
        for (let i = 0; i < 16 && !any; i++) any = F.live[q0 + (i & 3) + (i >> 2) * F.wide] > 0;
        if (!any) {
          st.fill(AIR, c * hy, (c + 1) * hy), mat.fill(0, c * hy, (c + 1) * hy);
          continue;
        }
        for (let y = 0; y < hy; y++) {
          let n = 0;
          for (let i = 0, j = q0 * hy + y; i < 4; i++, j += F.wide * hy) n += (V[j] ? 1 : 0) + (V[j + hy] ? 1 : 0) + (V[j + 2 * hy] ? 1 : 0) + (V[j + 3 * hy] ? 1 : 0);
          const m = V[q0 * hy + y];
          st[c * hy + y] = n == 16 && m != SLANT ? SOLID : n ? (m == SLANT && n == 16 ? DONE : 0) : AIR;
          mat[c * hy + y] = m;
          if (n) near[c] = 1;
        }
      }
      for (let c = G.w + 1; c < G.n - G.w - 1; c++) if (near[c] || near[c - 1] || near[c + 1] || near[c - G.w] || near[c + G.w] || near[c - G.w - 1] || near[c - G.w + 1] || near[c + G.w - 1] || near[c + G.w + 1]) live.push(c);
    }
    const next = (c, s) => c + SIDE[s & 3][0] + SIDE[s & 3][1] * G.w,
      is = (c, y) => y >= 0 && y < hy && st[c * hy + y] == SOLID,
      made = (c, y) => y >= 0 && y < hy && mat[c * hy + y];
    const free = (c, y) => {
      const i = c * hy + y;
      if (y < 0 || y >= hy) return false;
      if (st[i] == AIR) {
        st[i] = FREE;
        for (let a = 0; a < 16; a++) if (!may(G.X(c) + (a & 3), y, G.Z(c) + (a >> 2))) { st[i] = SHUT; break; }
      }
      return st[i] == FREE;
    };
    const taken = (c, y, n) => {
      for (let l = y; l < y + n; l++) {
        st[c * hy + l] = DONE;
        for (let a = 0; a < 16; a++) F.set(G.X(c) + (a & 3), l, G.Z(c) + (a >> 2), SLANT);
      }
    };
    const put = (p, x, y, z, color) => parts.push({ id: p.id, x: round(x - p.lo[0]), y: round(y - p.lo[1]), z: round(z - p.lo[2]), rot: p.rot, axis: p.axis, color });
    // A slope in cell c from layer y that is thick on side s: run tiles out from there, tall layers high. down: under a ceiling.
    const slope = (c, y, s, run, tall, down, color) => {
      const [dx, dz] = SIDE[s];
      if (tall == 1) return void parts.push({ id: root.TM_AUTODECO.stock.BlockSlopeUp, x: G.X(c) + 2, y, z: G.Z(c) + 2, rot: [3, 2, 1, 0][s], axis: 0, color });
      const t = down ? 0 : 1,
        hi = dx + dz > 0 ? 1 : 0,
        at2 = (h, i) => (dx ? [h, t, i] : [i, t, h]),
        p = B.solid('BlockSlopedUp', dx ? [run, tall, 4] : [4, tall, run], [at2(hi, 0), at2(hi, 1)], [at2(1 - hi, 0), at2(1 - hi, 1)]);
      put(p, G.X(c) + (dx > 0 ? 4 - run : 0), y, G.Z(c) + (dz > 0 ? 4 - run : 0), color);
    };
    // The piece where two slopes meet round an outer corner: s and s + 1 are the sides its thick corner lies between.
    const tip = (c, y, s, down, color) => {
      const [a, b] = [SIDE[s], SIDE[(s + 1) & 3]],
        cx = a[0] + b[0] > 0 ? 1 : 0,
        cz = a[1] + b[1] > 0 ? 1 : 0,
        t = down ? 0 : 1,
        all = [[0, 0], [0, 1], [1, 0], [1, 1]];
      put(B.solid('BlockSlopedUpOuterCorner', [4, 2, 4], [...all.map(([i, j]) => [i, 1 - t, j]), [cx, t, cz]], all.filter(([i, j]) => i != cx || j != cz).map(([i, j]) => [i, t, j])), G.X(c), y, G.Z(c), color);
    };
    const tone = (...m) => (m.every((v) => v == EARTH || v == PATH || !v) ? colour[EARTH] : colour[m.find((v) => v && v != EARTH && v != PATH && v != WATER) ?? ROCK] ?? colour[ROCK]);
    // Half a block cut slantwise, its corner between sides s and s + 1.
    const half = (c, y, s, color) => parts.push({ id: HALF, x: G.X(c) + 2, y, z: G.Z(c) + 2, rot: [1, 0, 3, 2][s], axis: 0, color });
    function corners() {
      read();
      for (const c of live)
        for (let y = 0; y < hy; y++) {
          if (st[c * hy + y] != AIR) continue;
          for (let s = 0; s < 4; s++) {
            const [a, b] = [next(c, s), next(c, s + 1)],
              ok = (l) => is(a, l) && is(b, l) && st[next(c, s + 2) * hy + l] >= AIR && st[next(c, s + 3) * hy + l] >= AIR && free(c, l);
            if (!ok(y)) continue;
            let n = 1;
            while (ok(y + n)) n++;
            // (A low one on open ground is a job for the slopes below.)
            if (n >= 3) {
              for (let l = y; l < y + n; l++) half(c, l, s, tone(made(a, l), made(b, l)));
              taken(c, y, n);
            }
            y += n - 1;
            break;
          }
        }
      // Outer corners of anything at least three cells wide are cut off.
      for (const c of live) {
        let y = 0;
        while (y < hy) {
          let n = 0;
          const s = is(c, y) ? [0, 1, 2, 3].find((s) => { while (cuts(c, s, y + n)) n++; return n; }) : null;
          if (n >= 4 && !keep(c)) {
            for (let l = y; l < y + n; l++) half(c, l, s, colour[made(c, l)]);
            taken(c, y, n);
          }
          y += max(1, n);
        }
      }
    }
    // The other two sides of c are in the open here. (Beside a cell that is only partly full the covering would come apart.)
    const AROUND = [1, -1, G.w, -G.w, G.w + 1, G.w - 1, 1 - G.w, -1 - G.w];
    const cuts = (c, s, y) => is(c, y) && AROUND.every((d) => st[(c + d) * hy + y]) && [s, s + 1].every((e) => is(next(c, e), y) && is(next(next(c, e), e), y)) && [s + 2, s + 3].every((e) => st[next(c, e) * hy + y] >= AIR && st[next(c, e) * hy + y] < DONE);
    function slopes() {
      read();
      const ramp = new Uint8Array(st.length), // a slope as wide as its cell starts here
        corner = [];
      // Rolling ground: steps one or two layers high, and the same upside down under what overhangs.
      for (const down of [false, true])
        for (const c of live)
          for (let y = 0; y < hy - 2; y++) {
            // y: the low layer of the two the piece would fill.
            const base = down ? y + 2 : y - 1, // what it lies on or hangs from
              beyond = down ? y - 1 : y + 2; // where the higher ground must have ended
            if (st[c * hy + y] < AIR || st[c * hy + y] > FREE || st[c * hy + y + 1] < AIR || st[c * hy + y + 1] > FREE) continue;
            if (!is(c, base) && !(base == -1 && !down)) continue;
            if (made(c, base) == WATER || (!down && made(c, base) == PATH)) continue;
            const step = [0, 1, 2, 3].map((s) => { const e = next(c, s); return is(e, y) && is(e, y + 1) ? (is(e, beyond) ? 3 : 2) : !down && is(e, y) ? 1 : 0; }),
              up = [0, 1, 2, 3].filter((s) => step[s] == 2);
            if (step.some((v) => v == 3) && !up.length) continue;
            const color = (s) => (down ? colour[ROCK] : tone(made(c, base) || EARTH, made(next(c, s), y + 1)));
            if (up.length == 1 || (up.length == 2 && up[1] - up[0] != 2)) {
              if (!free(c, y) || !free(c, y + 1)) continue;
              if (up.length == 1) slope(c, y, up[0], 4, 2, down, color(up[0])), (ramp[c * hy + y] = 1);
              // (In an inner corner a slanting step: two slopes there would make a row of teeth along a diagonal.)
              else for (const l of [y, y + 1]) half(c, l, up[1] - up[0] == 1 ? up[0] : 3, color(up[0]));
              taken(c, y, 2);
            } else if (!up.length && step.filter((v) => v == 1).length == 1 && !down) {
              const s = step.indexOf(1);
              if (!free(c, y) || made(next(c, s), y) == WATER) continue;
              slope(c, y, s, 4, 1, false, tone(made(c, base) || EARTH, made(next(c, s), y)));
              taken(c, y, 1);
            } else if (!up.length && step.every((v) => !v)) corner.push([c, y, base, beyond, down]);
          }
      // Round an outer corner, between two slopes.
      for (const [c, y, base, beyond, down] of corner) {
        const s = [0, 1, 2, 3].find((s) => { const e = next(next(c, s), s + 1); return is(e, y) && is(e, y + 1) && !is(e, beyond) && ramp[next(c, s) * hy + y] && ramp[next(c, s + 1) * hy + y]; });
        if (s == null || !free(c, y) || !free(c, y + 1)) continue;
        tip(c, y, s, down, down ? colour[ROCK] : tone(made(c, base) || EARTH, made(next(next(c, s), s + 1), y + 1)));
        taken(c, y, 2);
      }
      // Buttresses at the foot of walls and brackets under ledges, four layers high.
      for (const down of [false, true])
        for (const c of live)
          for (let y = 0; y < hy - 5; y++) {
            if (st[c * hy + y] < AIR || st[c * hy + y] > FREE) continue;
            const base = down ? y + 4 : y - 1;
            if (!is(c, base) || made(c, base) == WATER || made(c, base) == PATH) continue;
            const wall = [0, 1, 2, 3].filter((s) => [0, 1, 2, 3].every((l) => is(next(c, s), y + l)));
            if (wall.length != 1 || ![0, 1, 2, 3].every((l) => free(c, y + l)) || (!down && dice(G.X(c), y, G.Z(c)) < 0.5)) continue;
            slope(c, y, wall[0], 2, 4, down, colour[ROCK]);
            taken(c, y, 4);
          }
    }
    return { parts, corners, slopes };
  }

  // A shape of blocks that starts at layer y (sculpt makes things that stand on layer 0).
  const shaped = (m, y, more) => root.TM.autodecoBuilds.sculpt({ box: [m.box[0], [0, m.box[1][1] - y], m.box[2]], d: (a, b, d) => m.d(a, b + y, d), get col() { return m.col; }, set col(v) { m.col = v; } }, more).parts.map((p) => ({ ...p, y: p.y + y }));

  // ==== things of the sky ============================================================================================
  // Ropes: thin pillars between layers y0 and y1.
  const ropes = (xs, zs, y0, y1) => xs.flatMap((x) => zs.flatMap((z) => Array.from({ length: y1 - y0 }, (_, i) => ({ id: root.TM_AUTODECO.stock.PillarMiddle, x, y: y0 + i, z, rot: 0, axis: 0, color: 3 }))));
  // A sea of cloud is shaped in the same cells as the land: heaps with rolling tops over a flatter base. Gives parts round 0, 0 whose
  // lowest layer is 1. sea: nobody sees it from below. tops(x, z), base(x, z): heights in layers (nothing where tops is under 1).
  function heap(grid, px, pz, hy, tops, base, may = () => true, sea = false) {
    const B = root.TM.autodecoBuilds,
      F = field(grid, hy),
      G = cells(grid, px, pz),
      h = new Int16Array(G.n),
      l = new Int16Array(G.n);
    for (let c = 0; c < G.n; c++) {
      const v = tops(G.X(c) + 2, G.Z(c) + 2);
      if (v >= 1 && F.at(G.X(c), G.Z(c)) >= 0 && F.at(G.X(c) + 3, G.Z(c) + 3) >= 0) (h[c] = 2 * max(1, round(v / 2))), (l[c] = 2 * round(base(G.X(c) + 2, G.Z(c) + 2) / 2));
    }
    // No pits, no single posts, and no steps too high for a slope.
    for (let t = 0; t < 6; t++)
      for (let c = G.w; c < G.n - G.w; c++) {
        const by = [h[c + 1], h[c - 1], h[c + G.w], h[c - G.w]];
        if (h[c] && by.filter((v) => v > h[c]).length > 2) h[c] += 2;
        else if (h[c] && by.filter((v) => v >= h[c]).length < 1) h[c] -= 2;
        if (h[c]) h[c] = min(h[c], 2 + min(...by.map((v) => v || 4)));
      }
    // A sea leaves no scraps lying about.
    if (sea) {
      const seen = new Uint8Array(G.n);
      for (let c = 0; c < G.n; c++) {
        if (!h[c] || seen[c]) continue;
        const all = [c];
        seen[c] = 1;
        for (const a of all) for (const b of [a + 1, a - 1, a + G.w, a - G.w]) if (h[b] && !seen[b]) (seen[b] = 1), all.push(b);
        if (all.length < 40) for (const a of all) h[a] = 0;
      }
    }
    for (let c = 0; c < G.n; c++)
      for (let y = h[c] ? 1 + min(l[c], h[c] - 2) : 99; y < 1 + h[c]; y++) for (let i = 0; i < 16; i++) if (may(G.X(c) + (i & 3), y, G.Z(c) + (i >> 2))) F.set(G.X(c) + (i & 3), y, G.Z(c) + (i >> 2), ROCK);
    F.open();
    F.flat = sea;
    const Z = facets(F, G, { may, colour: { [ROCK]: B.C.white }, dice: () => 0 });
    Z.corners();
    const { out } = F.cover();
    Z.slopes();
    return blocks(out, () => B.C.white).concat(Z.parts);
  }
  // The covering blocks as parts.
  function blocks(out, colour) {
    const POSE = [[4, 1, 4], [1, 4, 4], [4, 4, 1]].map((d) => root.TM.autodecoBuilds.solid('Block', d));
    return out.map(([m, x, y, z, k]) => {
      const p = POSE[m];
      return { id: p.id, x: round(x - p.lo[0]), y: round(y - p.lo[1]), z: round(z - p.lo[2]), rot: p.rot, axis: p.axis, color: colour(k) };
    });
  }
  // Our own clouds, one block each (tools/blocks/scenery.js buildClouds): small, middle, tall, a whole bank, a low swell of a
  // sea of cloud. And our balloon and airship. Where a game has not got them, stock blocks do.
  const ours = (name) => root.TM_DATA.parts.find((p) => p.n == 'Scenery' + name)?.i,
    CLOUDS = ['CloudSmall', 'Cloud', 'CloudTall', 'CloudBank', 'CloudSwell'].map(ours),
    BALLOON = ours('Balloon'),
    AIRSHIP = ours('Airship'),
    puff = (i, x, y, z, rot) => ({ id: CLOUDS[i], x, y, z, rot, axis: 0, color: 1 });
  // A cloud that drifts by itself: of stock blocks round balls side by side on a flat foot, the biggest near the middle and highest.
  function cloud(r, size, stock) {
    if (CLOUDS[size] && !stock) return [puff(size, 0, 0, 0, r.int(0, 3))];
    const R = [4.5, 6.5, 8, 11][size],
      flip = r() < 0.5 ? 1 : -1,
      balls = [[0, R * 0.55, 0, R]];
    for (const s of [1, -1]) {
      let x = 0,
        q = R;
      for (let i = 0; i < 1 + (size > 0) + (size > 2); i++) {
        const w = q * (0.58 + 0.2 * r());
        x += s * (q * 0.72 + w * 0.6);
        balls.push([x, w * (0.3 + 0.3 * r()), flip * s * (i % 2 ? -1 : 1) * r() * R * 0.35, (q = w)]);
      }
    }
    balls.push([(r() - 0.5) * R * 1.4, R * 0.3, flip * R * 0.85, R * 0.6]);
    const far = (i) => ceil(max(...balls.map((e) => abs(e[i]) + e[3]))) + 1;
    return root.TM.autodecoBuilds.sculpt({ col: root.TM.autodecoBuilds.C.white, box: [[-far(0), far(0)], [0, far(1)], [-far(2), far(2)]], d(x, y, z) { this.col = root.TM.autodecoBuilds.C.white; let near = Infinity; for (let i = 0; i < balls.length; i++) near = min(near, hypot(x - balls[i][0], y - balls[i][1], z - balls[i][2]) - balls[i][3]); return max(-y, near); } }, { least: 9, skin: 1.1 }).parts;
  }
  // Two colours left in one plane, also where thin parts meet: the part in the rarer colour takes the other's.
  // (They must reach down to layer 0: planes() looks from there.)
  function settle(parts) {
    const B = root.TM.autodecoBuilds;
    B.calm(parts);
    const n = {}; // how often each colour is there: as it only ever goes from a rarer to a commoner one, this comes to an end
    for (const p of parts) n[p.color] = (n[p.color] ?? 0) + 1;
    for (let i = 0; i < 12; i++) {
      const bad = B.planes(parts);
      if (!bad.length) break;
      for (const { parts: [a, b] } of bad) n[a.color] < n[b.color] || (n[a.color] == n[b.color] && a.color < b.color) ? (a.color = b.color) : (b.color = a.color);
    }
    return parts;
  }
  // A balloon in two colours, its basket hung on ropes: its foot at layer 0.
  function balloon(r, stock) {
    if (BALLOON && !stock) return [{ id: BALLOON, x: 0, y: 0, z: 0, rot: r.int(0, 3), axis: 0, color: r.pick([33, 33, 34, 35, 37, 38]) }];
    const B = root.TM.autodecoBuilds,
      C = B.C,
      [a, b] = r.pick([[C.red, C.white], [C.teal, C.yellow], [C.orange, C.white], [C.navy, C.white], [C.yellow, C.red]]),
      R = 7,
      cy = 16;
    const m = {
      col: a,
      box: [[-R - 1, R + 1], [6, cy + R + 1], [-R - 1, R + 1]],
      d(x, y, z) {
        const q = hypot(x, z);
        m.col = floor(((Math.atan2(z, x) / PI + 1) / 2) * 8 + 0.5) % 2 ? a : b;
        // A ball drawn out to a mouth below.
        return y > cy - 2 ? hypot(q, y - cy) - R : max(q - (2 + ((y - 7) / (cy - 9)) * (sqrt(R * R - 4) - 2)), 7 - y);
      },
    };
    const parts = shaped(m, 7, { least: 4, skin: 1.1 }),
      k = B.kit();
    k.box(-2, 0, -2, 2, 1, 2, C.brown);
    for (const s of [-2, 1]) k.beam(0, 1, -2, 1, s, 4, C.brown), k.beam(2, 1, s, 1, -2, 4, C.brown);
    return [...settle([...parts, ...k.parts]), ...ropes([-1, 1], [-1, 1], 2, 7)];
  }
  // An airship, along x, its deck at layer 5: a hull with a rail, and a long balloon with bands over it.
  function airship(r, stock) {
    if (AIRSHIP && !stock) return [{ id: AIRSHIP, x: 0, y: 0, z: 0, rot: 0, axis: 0, color: r.pick([33, 37, 38, 40]) }];
    const B = root.TM.autodecoBuilds,
      C = B.C,
      [skin, band] = r.pick([[C.sand, C.brown], [C.white, C.red], [C.sand, C.teal], [C.white, C.navy]]);
    const hull = {
      col: C.brown,
      box: [[-14, 15], [0, 6], [-5, 5]],
      d(x, y, z) {
        const w = 4.2 * sqrt(max(0.02, 1 - (x / 14.5) ** 2)) * (0.45 + 0.55 * sqrt(clamp(y / 5)));
        hull.col = y > 3 ? skin == C.white ? band : C.sand : C.brown;
        return max(abs(z) - w, y - 5, -y + max(0, (abs(x) - 8) * 0.5), abs(x) - 14.2);
      },
    };
    const bag = {
      col: skin,
      box: [[-22, 22], [10, 26], [-8, 8]],
      d(x, y, z) {
        const u = x / 20.5,
          v = (y - 18) / 7,
          w = z / 7,
          k = hypot(u, v, w);
        bag.col = [-11, -4, 4, 11].some((e) => abs(x - e) < 1) ? band : skin;
        let d = k < 1e-6 ? -7 : (k * (k - 1)) / hypot(u / 20.5, v / 7, w / 7);
        // Fins at the stern.
        const fin = max(abs(z) - 0.5, abs(y - 18) - 7.5 + (x + 21) * 0.3, x + 13, -x - 21.5),
          side = max(abs(y - 18.5) - 0.5, abs(z) - 7.5 + (x + 21) * 0.3, x + 13, -x - 21.5);
        if (min(fin, side) < d) (d = min(fin, side)), (bag.col = band);
        return d;
      },
    };
    const k = B.kit();
    k.box(-13, 5, -2, -9, 8, 2, C.brown);
    const parts = [...B.sculpt(hull, { least: 4, skin: 1.1 }).parts, ...shaped(bag, 11, { least: 4, skin: 1.1 }), ...k.parts];
    return [...settle(parts), ...ropes([-8, -3, 3, 8], [-2, 2], 5, 12)];
  }

  // The platform of a quay: planks, bollards, crates and sacks, a lamp mast.
  function quay(r) {
    const B = root.TM.autodecoBuilds,
      C = B.C,
      k = B.kit();
    k.box(-6, 0, -6, 6, 1, 6, C.brown);
    for (const z of [-6, 2]) k.box(-5, 1, z, -1, 4, z + 4, r.pick([C.sand, C.brown, C.orange]));
    k.box(0, 1, 2, 4, 3, 6, C.sand);
    for (const z of [-5, 4]) k.beam(1, 0, 4, 1, z, 9, C.black), k.beam(0, 2, 1, 9, z, 4, C.black);
    return { kind: 'quay', parts: k.parts, box: [[-6, 6], [0, 10], [-6, 6]] };
  }

  // ==== the plan =====================================================================================================
  // c: what tm_autodeco.js hands to autodecoLand.plan. story, look: the scene picked there and its materials.
  // Gives a list of {kind, why, parts, x, y, z}, parts where they belong on the map and x, y, z their middle; empty where the
  // route is not high. With it: idea and title (what the place is), and carried, the columns (K2) of road these things carry:
  // no other ground may be laid under or round the road there.
  function plan(c, story, look) {
    const { r, T, S, L, K, K2, theme, themeName, amount, grid, blockedGround, blockedObj, ISLAND, stock, area, worldTiles, turnPart, move, one, o } = c,
      B = root.TM.autodecoBuilds,
      Land = root.TM.autodecoLand,
      list = [];
    list.carried = new Set();
    list.idea = list.title = null;
    const up = S.filter((p) => p.y > ISLAND);
    if (up.length < 12 || up.length <= S.length * 0.5) return list;
    const { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      N = GW * GH,
      colX = (q) => GX + (q % GW),
      colZ = (q) => GZ + floor(q / GW),
      ys = up.map((p) => floor(p.y)).sort((a, b) => a - b),
      lowRoad = ys[floor(ys.length * 0.03)],
      midRoad = ys[ys.length >> 1],
      topRoad = ys[ys.length - 1],
      long = 8 * new Set(up.map((p) => floor(p.x / 8) * 4096 + floor(p.z / 8))).size, // the route's length, each place once
      vast = sqrt(clamp((long * midRoad) / 30000, 1, 5)); // over 1: so much rock that it is kept plainer, to stay under some 45000 parts

    // ---- the idea ----
    const kind = story.kind ?? 'wild',
      deep = lowRoad >= 30; // room for islands to float in and for clouds under the road
    const can = { wild: deep ? (themeName == 'desert' ? ['needles', 'needles', 'isles'] : ['isles', 'needles']) : ['needles'], town: deep ? (midRoad < 60 ? ['isles', 'docks', 'span'] : ['isles', 'docks']) : ['span'], old: deep ? ['keep', 'keep', 'isles'] : ['keep', 'span'] }[kind] ?? ['isles'];
    let idea = IDEAS[story.sky] ? story.sky : (story.main ?? []).includes('lighthouse') && deep ? 'docks' : r.pick(can), // (a scene may name its own)
      I = IDEAS[idea];
    // Rock from the floor up under that much road would take far more than some 45000 parts: islands then.
    if (deep && !I.float && T.roadCols.size * midRoad > 2e6) (idea = 'isles'), (I = IDEAS.isles);
    const thick0 = clamp(lowRoad - 14, 8, 26); // how far down islands reach

    // ---- which stretches of the road are on land and which cross over ----
    const n = S.length,
      open = new Uint8Array(n), // no land here: 1 carried by an arch, 2 in the air
      low = (p) => p.y <= ISLAND;
    const cell = new Map(),
      ck = (x, z) => floor(x / 8) * 4096 + floor(z / 8);
    S.forEach((p, i) => (cell.has(ck(p.x, p.z)) ? cell.get(ck(p.x, p.z)).push(i) : cell.set(ck(p.x, p.z), [i])));
    const nearS = (x, z, R) => {
      const out = [];
      for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) for (const i of cell.get(ck(x + a, z + b)) ?? []) if (hypot(S[i].x - x, S[i].z - z) < R) out.push(i);
      return out;
    };
    // A route of several laps comes by the same road again: only the first time counts.
    const first = [];
    S.forEach((p, i) => first.push(!nearS(p.x, p.z, 4.5).some((j) => j < i - 12 && first[j] && abs(S[j].y - p.y) < 3)));
    S.forEach((p, i) => {
      if (p.air) open[i] = 2;
      else if (nearS(p.x, p.z, 7).some((j) => S[j].y < p.y - 3.5)) open[i] = 1; // over another road
    });
    const gaps = [],
      at0 = (x, z) => { const [i, j] = [floor(x) - GX, floor(z) - GZ]; return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; };
    {
      const total = S[n - 1].s,
        mean = (q) => (q[0] + q[1]) / 2,
        want = max(1, round((total * first.filter((v) => v).length) / n / (mean(I.land) + mean(I.gap)))),
        cand = [];
      for (let i = 0; i < n; i += 3) {
        const s = S[i].s,
          len = I.gap[0] + r() * (I.gap[1] - I.gap[0]);
        if (!first[i] || s < 16 || s + len > total - 16) continue;
        let j = i,
          bend = 0;
        while (j < n - 1 && S[j].s < s + len && first[j]) (bend += abs(S[j].k ?? 0)), j++;
        if (S[j].s < s + len) continue;
        cand.push({ i0: i, i1: j, v: (bend / max(1, j - i)) * 40 + r() * 1.6 + (S.slice(i, j).some((p) => p.air) ? -0.4 : 0) });
      }
      cand.sort((a, b) => a.v - b.v);
      const homes = [];
      if (kind != 'wild')
        for (let i = 0; i < n; i += 4) {
          let v = r() * 200,
            j = i;
          for (; j < n && S[j].s < S[i].s + 90; j++) if (!first[j] || S[j].air || low(S[j])) v -= 20; else for (const s of [1, -1]) { const q = at0(S[j].x + S[j].hz * 17 * s, S[j].z - S[j].hx * 17 * s); v += q < 0 ? 0 : min(14, grid.dist[q]); }
          if (j < n) homes.push([v / (j - i), S[i].s]);
        }
      const home = homes.sort((a, b) => b[0] - a[0])[0]?.[1];
      for (const g of cand) {
        if (gaps.length >= want) break;
        if (home != null && total > 240 && S[g.i1].s > home && S[g.i0].s < home + 90) continue;
        if (gaps.some((q) => S[g.i0].s < S[q.i1].s + I.land[0] && S[g.i1].s > S[q.i0].s - I.land[0])) continue;
        gaps.push(g);
      }
      for (const g of gaps) for (let i = g.i0; i <= g.i1; i++) open[i] ||= 1;
    }
    // Every run without land, with the piers under it.
    const runs = [];
    for (let i = 0; i < n; i++) {
      if (!open[i] || !first[i]) continue;
      let j = i;
      while (j + 1 < n && open[j + 1] && first[j + 1]) j++;
      runs.push({ i0: i, i1: j, s0: S[i].s, s1: S[j].s });
      i = j;
    }

    // ---- the field ----
    const hy = min(topRoad + 34, 400),
      F = field(grid, hy),
      { at, get, set } = F;
    const NN = { wide: noise(r, 30), rim: noise(r, 9), rag: noise(r, 5), hill: noise(r, 22), deep: noise(r, 13), wood: noise(r, 16), wall: noise(r, 34) };
    const E = new Float32Array(N).fill(-99), // how far inside the land's edge a column is
      H = new Float32Array(N), // the land's top there, the first empty layer
      own = new Uint8Array(N); // 1 the road's own land, 2 a rock or island beside it
    // Which columns of road this file carries.
    const deck = new Map(); // road column -> its lowest layer
    const unK2 = (k) => [floor(k / 8192) - 4096, (k % 8192) - 4096];
    // (Road far off the route, such as a name written in the sky, stays as its builder left it: in the air, on nothing.)
    const wide = new Set(S.flatMap((p) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => (floor(p.x / 32) + a) * 4096 + floor(p.z / 32) + b)))),
      by = (x, z, y) => y < topRoad + 30 && wide.has(floor(x / 32) * 4096 + floor(z / 32));
    for (const [k, [y]] of T.roadCols) if (y > ISLAND) list.carried.add(k), by(...unK2(k), y) && deck.set(k, y);
    // The sample a column of road belongs to.
    const sampleAt = (x, z, y) => {
      let b = -1,
        d = 1e9;
      for (const i of nearS(x + 0.5, z + 0.5, 11)) {
        if (!first[i]) continue;
        const e = hypot(S[i].x - x - 0.5, S[i].z - z - 0.5) + abs(S[i].y - y) * 2;
        if (e < d) (d = e), (b = i);
      }
      return b;
    };
    const roadOf = new Map(); // road column -> sample, -1 where no route comes by
    for (const [k, y] of deck) roadOf.set(k, sampleAt(...unK2(k), y));
    // Road further to the side (a wide road, lanes next to each other) goes with the road it joins.
    {
      let todo = [...roadOf].filter((e) => e[1] >= 0).map((e) => e[0]);
      for (let t = 0; t < 30 && todo.length; t++) {
        const next = [];
        for (const k of todo) for (const d of [1, -1, 8192, -8192, 2, -2, 16384, -16384]) if (roadOf.get(k + d) < 0 && abs(deck.get(k + d) - deck.get(k)) < 3) roadOf.set(k + d, roadOf.get(k)), next.push(k + d);
        todo = next;
      }
    }

    // Free rectangles beside the road: a sum over the columns nothing may stand on.
    let sum = null;
    const refresh = (bad) => {
      sum = new Int32Array((GW + 1) * (GH + 1));
      for (let j = 0; j < GH; j++) for (let i = 0, row = 0; i < GW; i++) (row += bad(j * GW + i) ? 1 : 0), (sum[(j + 1) * (GW + 1) + i + 1] = sum[j * (GW + 1) + i + 1] + row);
    };
    const clear = (x0, z0, x1, z1) => {
      const [a, b, e, g] = [x0 - GX, z0 - GZ, x1 - GX, z1 - GZ];
      return a >= 6 && b >= 6 && e <= GW - 6 && g <= GH - 6 && !(sum[g * (GW + 1) + e] - sum[b * (GW + 1) + e] - sum[g * (GW + 1) + a] + sum[b * (GW + 1) + a]);
    };
    const within = (x0, z0, x1, z1) => !area || (x0 > area.x0 && z0 > area.z0 && x1 <= area.x1 && z1 <= area.z1);
    // How well a spot shows from the route, and whether it lies straight ahead where the road turns away.
    const eyes = up.filter((_, i) => i % 4 == 0);
    const seen = (x, z) => {
      let v = 0;
      for (const p of eyes) {
        const dx = x - p.x,
          dz = z - p.z,
          d = hypot(dx, dz);
        if (d > 80 || d < 4) continue;
        const ahead = (dx * p.hx + dz * p.hz) / d;
        if (ahead > 0.3) v += (ahead * (80 - d)) / 80;
      }
      return min(9, v);
    };
    const lead = (x, z) => {
      let v = 0;
      for (const u of L.turns) {
        const p = S[u.i0],
          dx = x - p.x,
          dz = z - p.z,
          d = hypot(dx, dz);
        if (d < 80 && d > 8 && (dx * p.hx + dz * p.hz) / d > 0.86) v = max(v, 5 - d / 20);
      }
      return v;
    };

    // ---- what stands on the land ----
    // Level places, picked before the land so that it is wide enough there: {x, z, a, e (half its size), h, k, build, why}.
    const pads = [],
      fields = [], // round level ground: {x, z, R, h, herd: animals may live there}
      berths = []; // where an airship lies: no land there, {x, z, a, e}
    const towards = (dx, dz) => (abs(dx) > abs(dz) ? (dx > 0 ? 0 : 2) : dz < 0 ? 1 : 3),
      FACE = [[1, 0], [0, -1], [-1, 0], [0, 1]],
      onPad = (x, z, m = 1) => pads.some((s) => x >= s.x - s.a - m && x < s.x + s.a + m && z >= s.z - s.e - m && z < s.z + s.e + m);
    const bare = (x, y0, z, a, e, y1) => {
      for (let i = x - a; i < x + a; i++) for (let j = z - e; j < z + e; j++) for (let y = y0; y < y1; y++) if (blockedObj(K(i, y, j))) return false;
      return true;
    };
    // The road where it crosses over: a level place does not reach in there.
    const overAir = (x, z, R) => runs.some((g) => { for (let i = g.i0; i <= g.i1; i += 3) if (hypot(S[i].x - x, S[i].z - z) < R) return true; return false; });
    // gap: how far from any road at least; test: a last word on a place that was found.
    function site(b, { gap = 5, reach = 14, tries = 500, from = null, score = () => 0, rise = 0, why, face = null, test = null }) {
      if (!b) return null;
      const w = max(-b.box[0][0], b.box[0][1]) + 1,
        d = max(-b.box[2][0], b.box[2][1]) + 1,
        found = [];
      refresh((q) => grid.dist[q] < gap || grid.near[q] <= ISLAND);
      for (let t = 0; t < tries; t++) {
        const i = floor(r() * n),
          p = S[i],
          side = r() < 0.5 ? 1 : -1,
          far = gap + min(w, d) + r() * reach;
        if (open[i] || !first[i] || low(p)) continue;
        const x = round(p.x + p.hz * side * far),
          z = round(p.z - p.hx * side * far),
          f = face ? face(x, z) : [p.x - x, p.z - z],
          k = towards(...f),
          a = k % 2 ? d : w,
          e = k % 2 ? w : d;
        if (from && hypot(from.x - x, from.z - z) > from.R) continue;
        if (!clear(x - a, z - e, x + a, z + e) || !within(x - a - 8, z - e - 8, x + a + 8, z + e + 8)) continue;
        if (pads.some((q) => abs(q.x - x) < q.a + a + 5 && abs(q.z - z) < q.e + e + 5) || berths.some((q) => abs(q.x - x) < q.a + a + 3 && abs(q.z - z) < q.e + e + 3)) continue;
        found.push({ x, z, k, a, e, h: floor(p.y) + rise, v: score(x, z, p) + seen(x, z) * 0.7 - (hypot(p.x - x, p.z - z) - min(w, d)) * 0.08 + r() * 1.5 });
      }
      found.sort((p, q) => q.v - p.v);
      for (const s of found.slice(0, test ? 60 : 12)) {
        if (!bare(s.x, s.h - 1, s.z, s.a, s.e, s.h + b.box[1][1] + 1) || (test && !test(s))) continue;
        Object.assign(s, { build: b, why });
        pads.push(s);
        return s;
      }
      return null;
    }
    const made = new Map(),
      build = (name, lk, size = 1, v = 0) => {
        const key = [name, size, v].join();
        if (!made.has(key)) {
          let b = null;
          for (let t = 0; t < 3 && !b; t++) b = B.make(name, r, { look: lk, size });
          made.set(key, b);
        }
        return made.get(key);
      };
    // Of the same stone as the heart of the map: a second old building is one of the same hands.
    const walls = (b) => { const n = {}; for (const p of b.parts) n[p.color] = (n[p.color] ?? 0) + 1; return +Object.entries(n).sort((p, q) => q[1] - p[1])[0][0]; },
      alike = (name, lk) => {
        const first = build(name, lk);
        for (let v = 1, b = first; heart && v < 10; b = build(name, lk, 1, v++)) if (b && walls(b) == walls(heart.build)) return b;
        return first;
      };
    const lk = { theme: themeName, stock, ...look },
      townLook = story.townLook ? { ...lk, ...r.pick(Land.LOOKS[story.townLook]), ...story.paint } : lk,
      room = clamp(long / 260, 0.6, 2.2) * (amount < 0.8 ? 0.7 : amount > 1.2 ? 1.3 : 1);
    const apart = (x, z, d) => (pads.some((p) => hypot(p.x - x, p.z - z) < d) ? -12 : 0);
    // Quays come first, each only where its ship has room alongside, on the side away from the road.
    if (idea == 'docks') {
      const ships = clamp(round(long / 260), 1, 4);
      for (let i = 0; i < ships; i++) {
        const lies = (s) => {
          const [fx, fz] = FACE[s.k];
          for (const out of [17, 20, 23, 27]) {
            const [x, z] = [s.x - fx * out, s.z - fz * out],
              [a, e] = fx ? [9, 23] : [23, 9];
            let ok = within(x - a, z - e, x + a, z + e);
            for (let u = -a - 1; u <= a && ok; u++) for (let v = -e - 1; v <= e && ok; v++) { const q = at(x + u, z + v); ok = q >= 0 && grid.dist[q] > 7 && grid.near[q] > ISLAND; }
            if (!ok || pads.some((q) => abs(q.x - x) < q.a + a + 3 && abs(q.z - z) < q.e + e + 3) || berths.some((q) => abs(q.x - x) < q.a + a && abs(q.z - z) < q.e + e) || !bare(x, s.h - 5, z, a, e, s.h + 24)) continue;
            s.berth = { x, z, a: a + 4, e: e + 4, out };
            return true;
          }
          return false;
        };
        const s = site(quay(r), { gap: 4, reach: 9, tries: 1600, score: (x, z) => lead(x, z) + apart(x, z, 70), why: 'a quay where the airships moor', test: lies });
        if (s) berths.push(s.berth), (s.ship = airship(r, stock));
      }
      if (!berths.length) (idea = 'isles'), (I = IDEAS.isles);
    }
    let heart = null;
    {
      const big = idea == 'keep';
      for (const wanted of story.main ?? []) {
        const name = wanted == 'lighthouse' && idea != 'docks' ? 'church' : wanted; // a light needs ships, of the air at least
        const s = site(build(name, lk), { gap: big ? 7 : 5, reach: big ? 22 : 12, tries: 1600, score: (x, z) => lead(x, z), rise: name == 'castle' ? 2 : 0, why: 'the heart of the map, where the road looks at it longest' });
        heart ??= s;
      }
      if (big && !heart) heart = site(build('tower', lk), { tries: 900, score: lead, rise: 2, why: 'the watch tower over the road' });
      const town = story.town ?? [];
      if (town.length) {
        const count = max(2, round(town.length * min(1.6, room)));
        let first = heart;
        for (let i = 0; i < count; i++) {
          const s = site(build(town[i % town.length], townLook, 1, i % 5), { gap: 4, reach: 10, tries: 900, from: first && { x: first.x, z: first.z, R: 34 + 5 * i }, score: (x, z) => (first ? -hypot(first.x - x, first.z - z) * 0.16 : 0), why: 'a house of the village, its door to the road' });
          first ??= s;
          if (s) s.town = true;
        }
        // The houses stand on one piece of ground, not each on its own.
        const homes = pads.filter((s) => s.town || s == heart);
        for (let i = 0; i < homes.length; i++)
          for (let j = i + 1; j < homes.length; j++) {
            const [p, q] = [homes[i], homes[j]],
              l = hypot(p.x - q.x, p.z - q.z);
            if (l < 48 && abs(p.h - q.h) < 3) fields.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, R: min(14, l * 0.4), h: min(p.h, q.h) });
          }
      }
      // Each of these stands once. Only what a long road may have more of comes again.
      const far = [...new Set(story.far ?? [])].filter((name) => !(story.main ?? []).includes(name) && (name != 'tower' || heart?.build.kind != 'tower'));
      for (const name of long > 700 ? [...far, ...far.filter((v) => /barn|obelisk|torii/.test(v))] : far)
        site(story.kind == 'old' ? alike(name, lk) : build(name, townLook), { gap: 5, tries: 900, score: (x, z) => lead(x, z) + apart(x, z, 60), rise: name == 'tower' ? 2 : 0, why: 'on its own further along the route' });
      // What looks down on the road has a rise of its own.
      if (/eagle|dragon|pterosaur/.test(story.alone)) site(build(story.alone, lk, 0.8), { tries: 900, score: (x, z) => lead(x, z) + apart(x, z, 45), rise: 4, why: 'on a rise, looking out over the road' });
      // Meadows wide enough for a herd. Who comes, and what they do there, is settled when the ground lies.
      if (story.herd?.length)
        for (let i = 0; i < (long > 1200 ? 2 : 1); i++) {
          let best = null;
          for (const R of [27, 23, 19]) {
            refresh((q) => grid.dist[q] < 4 || grid.near[q] <= ISLAND);
            for (let t = 0; t < 900; t++) {
              const j = floor(r() * n),
                p = S[j],
                side = r() < 0.5 ? 1 : -1,
                d = R + 3 + r() * 10,
                x = round(p.x + p.hz * side * d),
                z = round(p.z - p.hx * side * d),
                a = round(R * 0.8);
              if (open[j] || !first[j] || low(p) || !clear(x - a, z - a, x + a, z + a) || !within(x - R - 8, z - R - 8, x + R + 8, z + R + 8)) continue;
              if (pads.some((q) => abs(q.x - x) < q.a + R + 2 && abs(q.z - z) < q.e + R + 2) || fields.some((f) => hypot(f.x - x, f.z - z) < f.R + R + 40) || overAir(x, z, R + 2)) continue;
              const v = seen(x, z) - d * 0.05 + r() * 2;
              if ((!best || v > best.v) && bare(x, floor(p.y) - 1, z, a, a, floor(p.y) + 12)) best = { x, z, R, h: floor(p.y), v, herd: true };
            }
            if (best) break;
          }
          if (best) fields.push(best);
        }
    }

    // ---- arches of rock the road runs through ----
    // On straight road with land under it, sometimes a second one behind the first, framed by it.
    const arches = []; // {x, z, hx, hz, y, wide, tall, thick}
    {
      const want = clamp(round(long / (kind == 'wild' ? 170 : 320)), 1, 6),
        fits = (i) => {
          const p = S[i];
          if (!first[i] || open[i] || p.air || low(p) || p.s < 30 || p.s > S[n - 1].s - 30) return false;
          for (let j = i; j >= 0 && S[j].s > p.s - 16; j--) if (open[j] || S[j].air || abs(S[j].y - p.y) > 2 || S[j].hx * p.hx + S[j].hz * p.hz < 0.97) return false;
          for (let j = i; j < n && S[j].s < p.s + 16; j++) if (open[j] || S[j].air || abs(S[j].y - p.y) > 2 || S[j].hx * p.hx + S[j].hz * p.hz < 0.97) return false;
          if (max(abs(p.hx), abs(p.hz)) < 0.98 || arches.some((a) => hypot(a.x - p.x, a.z - p.z) < 26) || fields.some((f) => hypot(f.x - p.x, f.z - p.z) < f.R + 16) || pads.some((q) => hypot(q.x - p.x, q.z - p.z) < max(q.a, q.e) + 19) || overAir(p.x, p.z, 17)) return false;
          // Only this road here, no wider than usual, and air over it.
          for (let b = -16; b <= 16; b += 2) for (let a = -5; a <= 5; a += 5) {
            const q = at(floor(p.x + p.hz * b + p.hx * a), floor(p.z - p.hx * b + p.hz * a));
            if (q < 0 || !within(p.x + p.hz * b - 6, p.z - p.hx * b - 6, p.x + p.hz * b + 6, p.z - p.hx * b + 6) || (abs(b) > 6 && grid.dist[q] < abs(b) - 5)) return false;
            for (let y = floor(p.y) + 10; y < p.y + 18; y += 2) if (blockedGround(K(colX(q), y, colZ(q)))) return false;
          }
          return true;
        },
        build2 = (i) => {
          const p = S[i];
          arches.push({ x: p.x, z: p.z, hx: abs(p.hx) > 0.5 ? 1 : 0, y: floor(p.y), wide: 7 + r() * 2, tall: 9 + r() * 3, thick: 4 + r() * 3, more: 4 + r() * 5, tilt: r() - 0.5 });
          fields.push({ x: p.x, z: p.z, R: 15, h: floor(p.y) });
        };
      for (let t = 0; t < 260 && arches.length < want; t++) {
        const i = floor(r() * n);
        if (!fits(i)) continue;
        build2(i);
        const j = S.findIndex((p) => p.s > S[i].s + 27 + r() * 12);
        if (kind == 'wild' && j > 0 && fits(j)) build2(j);
      }
    }

    // ---- land ----
    // A round piece of land: columns take the top of the piece they are deepest inside.
    const disc = (cx, cz, R, h, tag, sq = 0) => {
      const m = ceil(R + 12);
      for (let z = floor(cz - m); z <= cz + m; z++)
        for (let x = floor(cx - m); x <= cx + m; x++) {
          const q = at(x, z);
          if (q < 0) continue;
          const e = R - hypot(x + 0.5 - cx, z + 0.5 - cz) + (NN.rim(x, z) - 0.5) * (sq || 5);
          if (e > E[q]) (E[q] = e), (H[q] = h), (own[q] = tag);
        }
    };
    // Along the road: from the road itself, so that turns, wide road and side roads are all on it.
    const from = new Float32Array(N).fill(1e9),
      byLand = new Float32Array(N).fill(99); // how far a column is from road that is on land
    const edgeAt = (i) => {
      // How far to the next gap along the route: the land narrows towards it.
      let d = 99;
      for (const g of runs) {
        if (i >= g.i0 && i <= g.i1) return -1;
        d = min(d, i < g.i0 ? g.s0 - S[i].s : S[i].s - g.s1);
      }
      return d;
    };
    const ends = S.map((_, i) => edgeAt(i));
    for (const [k, y] of deck) {
      const [x, z] = unK2(k),
        i = roadOf.get(k);
      if ((x + z) & 1 || (i >= 0 && open[i])) continue;
      const W = 3 + I.wide * (0.45 + 0.95 * NN.wide(x, z)) * (0.3 + 0.7 * ease((i < 0 ? 99 : ends[i]) / 18)),
        m = ceil(W + 10);
      for (let b = -m; b <= m; b++)
        for (let a = -m; a <= m; a++) {
          const q = at(x + a, z + b);
          if (q < 0 || grid.near[q] <= ISLAND) continue;
          const d = hypot(a, b),
            e = W - d;
          if (e > E[q]) (E[q] = e), (own[q] = 1);
          byLand[q] = min(byLand[q], d);
          // The nearest road says how high; of several close by, the lowest.
          const f = max(d, 4) + y * 0.45;
          if (f < from[q]) (from[q] = f), (H[q] = y);
        }
    }
    // Where the road crosses over there is a real gap: land of another stretch that runs by keeps to its own road there.
    for (const g of runs)
      for (let i = g.i0; i <= g.i1; i += 2) {
        const p = S[i],
          R = min(19, (g.s1 - g.s0) / 2 - 1, p.s - g.s0 + 3, g.s1 - p.s + 3);
        for (let b = -R; b <= R; b++)
          for (let a = -R; a <= R; a++) {
            const q = at(floor(p.x + a), floor(p.z + b));
            if (q >= 0 && a * a + b * b <= R * R) E[q] = min(E[q], 4.5 - byLand[q]);
          }
      }
    for (let q = 0; q < N; q++) if (E[q] > -20) E[q] += (NN.rim(colX(q), colZ(q)) - 0.5) * (I.float ? 5 : 5 / vast) * ease((grid.dist[q] - 2) / 3);
    // The land is laid in cells of 4 by 4 tiles, where most of the road's own pieces lie on them.
    const raster = new Map();
    for (const i of new Set(T.road.values())) {
      const ts = worldTiles(T.parts[i]),
        k = (((min(...ts.map((t) => t[0])) % 4) + 4) % 4) * 4 + (((min(...ts.map((t) => t[2])) % 4) + 4) % 4);
      raster.set(k, (raster.get(k) ?? 0) + 1);
    }
    const most = [...raster].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0],
      G = cells(grid, most >> 2, most & 3);

    const dice3 = (a, b, c) => { const v = Math.imul(Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041) + 1013, 1274126177) >>> 0; return ((v ^ (v >>> 15)) % 1000) / 1000; };
    // ---- rocks and small islands beside the road ----
    // lone: small islands. crags: rocks that stand on the floor, {x, z, R, h: first layer over it, seed, pier: the road lies on it}.
    const lone = [],
      crags = [];
    {
      const many = round((long / (I.float ? 34 : idea == 'needles' ? 18 : 60)) * min(1.5, amount) * (vast > 1.5 ? 0.6 : 1));
      for (let t = 0; t < many * 30 && lone.length + crags.length < many; t++) {
        const i = floor(r() * n),
          p = S[i],
          side = r() < 0.5 ? 1 : -1,
          R = I.float ? 8 + r() * 9 : 5 + r() * r() * 7,
          far = R + (I.float ? 12 + r() * 40 : 6 + r() * r() * 34),
          x = round(p.x + p.hz * side * far),
          z = round(p.z - p.hx * side * far),
          q = at(x, z);
        if (low(p) || q < 0 || grid.near[q] <= ISLAND || grid.dist[q] < R + (I.float ? 7 : 4.5) || !within(x - R - 8, z - R - 8, x + R + 8, z + R + 8)) continue;
        // Each stands by itself, with air between it and the land, and none in a meadow.
        if (fields.some((f) => hypot(f.x - x, f.z - z) < f.R + R + 5)) continue;
        if (E[q] > -R - 7 || berths.some((s) => abs(s.x - x) < s.a + R + 6 && abs(s.z - z) < s.e + R + 6)) continue;
        if ([...lone, ...crags].some((s) => hypot(s.x - x, s.z - z) < s.R + R + 9)) continue;
        const h = max(I.float ? 16 : 10, floor(p.y) + (I.float ? r.int(-9, 5) : r.int(...(idea == 'needles' ? [8, 30] : [-6, 14]))));
        let hit = false;
        for (let a = -R - 2; a <= R + 2 && !hit; a++) for (let b = -R - 2; b <= R + 2 && !hit; b++) for (let y = floor(p.y) - 1; y < h + 4; y++) if (blockedObj(K(x + round(a), y, z + round(b)))) { hit = true; break; }
        if (hit) continue;
        if (I.float) lone.push({ x, z, R, h }), disc(x, z, R, h, 2);
        else {
          const lead2 = { x: G.X(G.of(x, z)) + 2, z: G.Z(G.of(x, z)) + 2, R: max(4.6, R), h, seed: r() * 99 };
          crags.push(lead2);
          // Rock stands in groups: lower ones lean on the big one, all of one foot.
          for (let j = r.int(idea == 'needles' ? 1 : 0, 3), a = r() * 6.3; j > 0; j--, a += 1.4 + r() * 1.6) {
            const R2 = max(4.6, R * (0.5 + r() * 0.35)),
              d = R + R2 * (0.35 + r() * 0.5),
              [x2, z2] = [lead2.x + 4 * round((cos(a) * d) / 4), lead2.z + 4 * round((sin(a) * d) / 4)],
              q2 = at(x2, z2),
              h2 = floor(p.y) + round((h - floor(p.y)) * (0.1 + r() * 0.6)) - r.int(0, 8);
            if (q2 < 0 || h2 < 8 || grid.dist[q2] < R2 + 4.5 || grid.near[q2] <= ISLAND || E[q2] > -R2 - 5 || !within(x2 - R2 - 8, z2 - R2 - 8, x2 + R2 + 8, z2 + R2 + 8)) continue;
            crags.push({ x: x2, z: z2, R: R2, h: h2, seed: r() * 99 });
          }
        }
      }
    }

    // ---- the land in cells ----
    const Ce = new Float32Array(G.n).fill(-99), // how far inside the land's edge
      Ch = new Float32Array(G.n), // the first empty layer over it
      Cd = new Float32Array(G.n).fill(99), // how far from the road
      held = new Uint8Array(G.n), // 1 as high as the road beside it, 2 level for what stands there, 3 a small island
      top2 = new Uint8Array(G.n), // what lies on it: 0 the season's ground, or WATER, PATH
      ROUND = [1, -1, G.w, -G.w],
      tilesIn = (c) => { const out = []; for (let i = 0; i < 16; i++) { const q = at(G.X(c) + (i & 3), G.Z(c) + (i >> 2)); if (q >= 0) out.push(q); } return out; },
      inGrid = (c) => c % G.w > 1 && c % G.w < G.w - 2 && c > 2 * G.w && c < G.n - 2 * G.w;
    for (let c = 0; c < G.n; c++) {
      if (!inGrid(c)) continue;
      const qs = tilesIn(c);
      if (qs.length < 16) continue;
      let e = 0,
        h = 0,
        by = 1e9,
        n = 0;
      for (const q of qs) {
        e += max(E[q], -24) / 16;
        Cd[c] = min(Cd[c], grid.dist[q]);
        if (E[q] < -9) continue;
        (h += H[q]), n++;
        if (grid.dist[q] < 3) by = min(by, H[q]);
      }
      if (!n) continue;
      Ce[c] = e;
      Ch[c] = by < 1e9 ? round(by) : h / n;
      if (by < 1e9) held[c] = 1;
      else if (qs.filter((q) => own[q] == 2).length > 8) {
        // Each rises to a peak of its own.
        const i = lone.reduce((b, s, j) => (hypot(s.x - G.X(c) - 2, s.z - G.Z(c) - 2) - s.R < hypot(lone[b].x - G.X(c) - 2, lone[b].z - G.Z(c) - 2) - lone[b].R ? j : b), 0),
          s = lone[i],
          t = clamp(1 - hypot(s.x - G.X(c) - 2 + s.R * 0.25 * cos(i * 2.4), s.z - G.Z(c) - 2 + s.R * 0.25 * sin(i * 2.4)) / (s.R * 0.85));
        (held[c] = 3), (Ch[c] = s.h + 2 * round((t ** 1.3 * s.R * (0.7 + 1.1 * dice3(i, 5, 5)) * (0.8 + 0.4 * NN.rag(G.X(c), G.Z(c)))) / 2));
      }
    }
    // Level places: under a building with a forecourt round it, and the pastures.
    const cellsOf = (x0, z0, x1, z1) => { const out = []; for (let z = G.z0 + 4 * floor((z0 - G.z0) / 4); z < z1; z += 4) for (let x = G.x0 + 4 * floor((x0 - G.x0) / 4); x < x1; x += 4) { const c = G.of(x, z); if (c >= 0 && c < G.n && inGrid(c)) out.push(c); } return out; };
    for (const f of fields)
      for (const c of cellsOf(f.x - f.R - 8, f.z - f.R - 8, f.x + f.R + 9, f.z + f.R + 9)) {
        const e = f.R - hypot(G.X(c) + 2 - f.x, G.Z(c) + 2 - f.z) + (NN.rim(G.X(c), G.Z(c)) - 0.5) * 8;
        if (Cd[c] == 99 || grid.near[at(G.X(c), G.Z(c))] <= ISLAND) continue;
        Ce[c] = max(Ce[c], e + 5);
        if (e > 0 && held[c] != 1) (Ch[c] = f.h), (held[c] = 2);
      }
    for (const s of pads) {
      for (const c of cellsOf(s.x - s.a - 16, s.z - s.e - 16, s.x + s.a + 16, s.z + s.e + 16)) {
        const x = G.X(c),
          z = G.Z(c),
          dx = max(s.x - s.a - x - 2, x + 2 - s.x - s.a, 0),
          dz = max(s.z - s.e - z - 2, z + 2 - s.z - s.e, 0),
          d = hypot(dx, dz),
          under = x + 4 > s.x - s.a && x < s.x + s.a && z + 4 > s.z - s.e && z < s.z + s.e;
        if (Cd[c] == 99 || grid.near[at(x, z)] <= ISLAND || (!under && Cd[c] < 3)) continue;
        const e = (s.build.kind == 'quay' ? 5 : 9) - d + (NN.rim(x, z) - 0.5) * 9 + (d ? 0 : min(6, min(s.a - abs(x + 2 - s.x), s.e - abs(z + 2 - s.z))));
        Ce[c] = max(Ce[c], under ? max(4, e) : e);
        if (under || (d < 6 && held[c] != 1)) (Ch[c] = s.h), (held[c] = 2);
      }
    }
    // Between those the land goes over softly, with low hills away from the road.
    const loose = [];
    for (let c = 0; c < G.n; c++) if (Ce[c] > -6 && !held[c]) loose.push(c);
    for (let t = 0; t < 10; t++)
      for (const c of loose) {
        let s = Ch[c],
          w = 1;
        for (const d of ROUND) if (Ce[c + d] > -6) (s += Ch[c + d] * 2), (w += 2);
        Ch[c] = s / w;
      }
    {
      // Heights go up by twos from the held ground next to it, which is what a slope climbs.
      const ref = new Float32Array(G.n).fill(-1);
      let todo = [];
      for (let c = 0; c < G.n; c++) if (held[c]) (ref[c] = Ch[c]), todo.push(c);
      while (todo.length) {
        const more = [];
        for (const c of todo) for (const d of ROUND) if (inGrid(c + d) && Ce[c + d] > -6 && ref[c + d] < 0) (ref[c + d] = ref[c]), more.push(c + d);
        todo = more;
      }
      for (const c of loose) {
        const x = G.X(c),
          z = G.Z(c),
          rise = I.hills * ease((Cd[c] - 4) / 8) * ease((Ce[c] - 1) / 7) * clamp((NN.hill(x, z) - 0.36) * 2.6);
        Ch[c] = (ref[c] < 0 ? round(Ch[c]) : ref[c] + 2 * round((Ch[c] - ref[c] + rise) / 2));
      }
      // Pits and slots are filled.
      for (let t = 0; t < 4; t++)
        for (const c of loose) {
          const up = ROUND.map((d) => (Ce[c + d] > -6 && Ch[c + d] >= Ch[c] + 2 ? Ch[c + d] : 0));
          if (up.filter((v) => v).length > 2 || (up[0] && up[1]) || (up[2] && up[3])) Ch[c] = min(...up.filter((v) => v));
        }
    }
    // Where the road or a corner's view needs the air, the land is lower as a whole cell.
    for (const c of loose) {
      const h = Ch[c];
      let to = h;
      for (let y = h - 1; y > h - 14 && y > 0; y--) for (let i = 0; i < 16; i++) if (blockedGround(K(G.X(c) + (i & 3), y, G.Z(c) + (i >> 2)))) { to = y; break; }
      Ch[c] = to;
    }
    for (const b of berths) for (const c of cellsOf(b.x - b.a, b.z - b.e, b.x + b.a, b.z + b.e)) if (Cd[c] > 5 && !onPad(G.X(c) + 2, G.Z(c) + 2, 2)) Ce[c] = -99;

    // ---- water: a pond in the widest part of the land, and a stream from it that falls over the edge ----
    const falls = [], // {c: the last cell of the stream, s: its direction, h: the layer over the water}
      wet = story.water && themeName != 'desert' && (!I.float || thick0 > 9);
    if (wet) {
      const spots = [],
        rocky = (c) => crags.some((g) => hypot(G.X(c) + 2 - g.x, G.Z(c) + 2 - g.z) < g.R + 7);
      for (let c = 0; c < G.n; c++) if (Ce[c] > 6 && Cd[c] > 7 && Cd[c] < 40 && held[c] != 3 && !rocky(c) && !onPad(G.X(c) + 2, G.Z(c) + 2, 6)) spots.push([min(Ce[c], 14) + seen(G.X(c), G.Z(c)) * 0.6 + r() * 2, c]);
      spots.sort((a, b) => b[0] - a[0]);
      for (const [, c0] of spots) {
        if (falls.length >= 1 + long / 700) break;
        const x0 = G.X(c0) + 2,
          z0 = G.Z(c0) + 2;
        if (falls.some((f) => hypot(f.x0 - x0, f.z0 - z0) < 110) || !within(x0 - 26, z0 - 26, x0 + 26, z0 + 26)) continue;
        let best = null;
        for (const [s, d] of [1, G.w, -1, -G.w].entries()) {
          const across = s % 2 ? 1 : G.w;
          let m = 1,
            ok = true;
          for (; m < 9 && ok && Ce[c0 + d * m] > 0; m++) ok = !rocky(c0 + d * m) && [0, across, -across].every((e) => Cd[c0 + d * m + e] > 4 && held[c0 + d * m + e] != 1) && !onPad(G.X(c0 + d * m) + 2, G.Z(c0 + d * m) + 2, 6);
          // Out there it needs free air to fall through.
          for (let a = 0; a < 4 && ok; a++) for (const e of [0, across, -across]) if (!inGrid(c0 + d * (m + a) + e) || [...lone, ...crags].some((g) => hypot(G.X(c0 + d * (m + a)) + 2 - g.x, G.Z(c0 + d * (m + a)) + 2 - g.z) < g.R + 7) || Cd[c0 + d * (m + a) + e] < 6 || Ce[c0 + d * (m + a) + e] > (a ? -1 : 0)) ok = false;
          if (ok && m < 9 && (!best || m < best.m)) best = { s, d, m, across };
        }
        if (!best && themeName != 'winter') continue;
        const pond = [c0, c0 + 1, c0 + G.w, c0 + G.w + 1, c0 - 1, c0 + G.w - 1].filter((c, i) => Ce[c] > 5 && Cd[c] > 5 && held[c] != 1 && (i < 4 || r() < 0.6));
        if (pond.length < 3) continue;
        const run = new Set(pond);
        // (In winter it is a frozen pond, and nothing falls.)
        if (best && themeName != 'winter') for (let m = 0; m < best.m; m++) run.add(c0 + best.d * m);
        const bank = new Set([...run].flatMap((c) => [...ROUND, G.w + 1, G.w - 1, 1 - G.w, -1 - G.w].map((d) => c + d)).filter((c) => !run.has(c) && Ce[c] > 0));
        const h = min(...[...run].map((c) => Ch[c]));
        if ([...bank, ...run].some((c) => held[c] == 1 && abs(Ch[c] - h) > 1)) continue;
        for (const c of bank) if (held[c] != 1) (Ch[c] = h), (held[c] = 2);
        for (const c of run) (Ch[c] = h), (top2[c] = WATER), (held[c] = 2);
        if (themeName == 'winter') falls.push({ x0, z0, frozen: true });
        else falls.push({ x0, z0, c: c0 + best.d * (best.m - 1), ...best, h });
      }
    }
    // Paths from the doors to the road, where they get there.
    for (const s of pads) {
      if (!s.town && s != heart && s.build.kind != 'quay') continue;
      const [fx, fz] = FACE[s.k],
        way = [];
      let there = false;
      for (let l = 2; l < 44 && !there; l += 4) {
        const c = G.of(s.x + (fx > 0 ? s.a + l - 2 : fx < 0 ? -s.a - l + 1 : 0), s.z + (fz > 0 ? s.e + l - 2 : fz < 0 ? -s.e - l + 1 : 0));
        if (Ce[c] < 1 || top2[c] == WATER || (way.length && abs(Ch[c] - Ch[way[way.length - 1]]) > 2)) break;
        way.push(c);
        there = Cd[c] < 1.5;
      }
      if (there) for (const c of way) top2[c] = PATH;
    }

    // ---- the valley floor, where it is near enough to be looked at ----
    const Fh = new Int16Array(G.n); // its first empty layer
    if (!I.float && (!deep || idea == 'span')) {
      const g = runs.filter((q) => q.s1 - q.s0 > 14).sort((a, b) => b.s1 - b.s0 - a.s1 + a.s0)[0],
        p = g && S[(g.i0 + g.i1) >> 1],
        bend = noise(r, 26);
      for (let c = 0; c < G.n; c++) {
        if (!inGrid(c) || Cd[c] > 52) continue;
        const x = G.X(c) + 2,
          z = G.Z(c) + 2,
          q = at(x, z);
        if (q < 0 || grid.near[q] <= ISLAND) continue;
        let river = 99;
        if (p && themeName != 'desert') {
          const across = abs(p.hx) > abs(p.hz),
            l = across ? z - p.z : x - p.x,
            w = across ? x - p.x : z - p.z;
          river = abs(w + (bend(l, 7.7) - 0.5) * 34 * ease(abs(l) / 24)) - 7;
        }
        const edge = 1 - ease((Cd[c] - (28 + 16 * NN.wide(x, z)) / sqrt(vast)) / 9);
        if (river < 0 && edge > 0.05) (Fh[c] = 1), (top2[c] ||= Ce[c] < -9 ? WATER : 0);
        else if (edge > 0.05) Fh[c] = 2 * max(river < 5 ? 1 : 0, round((0.35 + NN.hill(x, z) * 3 * ease((river - 3) / 12)) * min(1, edge * 2)));
      }
      for (let t = 0; t < 3; t++)
        for (let c = G.w; c < G.n - G.w; c++) {
          const up = ROUND.map((d) => (Fh[c + d] > 1 && Fh[c + d] >= Fh[c] + 2 ? Fh[c + d] : 0));
          if (Fh[c] != 1 && (up.filter((v) => v).length > 2 || (up[0] && up[1]) || (up[2] && up[3]))) Fh[c] = min(...up.filter((v) => v));
        }
    }

    // ---- arches and piers where the road crosses over ----
    const cut = kind == 'wild' ? ROCK : STONE,
      piers = [];
    const free = (x0, z0, x1, z1, y1) => {
      for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) for (let y = 0; y < y1; y++) if (blockedGround(K(x, y, z))) return false;
      return true;
    };
    for (const g of runs) {
      const a = g.s0 - 6,
        b = g.s1 + 6,
        len = b - a;
      g.at = [a];
      if (len > 40) {
        const m = max(2, round(len / (kind == 'wild' ? 36 : 22)));
        for (let j = 1; j < m; j++) {
          // The pier's own place, or a little before or after it where that one is taken.
          for (const e of [0, 2, -2, 4, -4, 6, -6]) {
            const s = a + (len * j) / m + e,
              i = S.findIndex((p) => p.s >= s),
              p = S[i];
            if (!p || p.air || low(p)) continue;
            const y = T.roadCols.get(K2(floor(p.x), floor(p.z)))?.[0] ?? floor(p.y),
              along = abs(p.hx) > abs(p.hz),
              snap = (v, o, wide) => o + 4 * round((v - o - (wide ? 0 : 2)) / 4) + (wide ? 0 : 2), // the middle of two cells or of one
              deepP = y > 50,
              x = snap(p.x, G.x0, !along || deepP),
              z = snap(p.z, G.z0, along || deepP),
              half = deepP ? 4 : 2,
              box = along ? [x - half, z - 4, x + half, z + 4] : [x - 4, z - half, x + 4, z + half];
            // Down to the floor, or to an island on the way.
            let stop = 0;
            if (I.float) {
              const c = G.of(x, z);
              if (Ce[c] > 3 && Ch[c] < y - 3) stop = Ch[c];
              else continue;
            }
            if (!free(...box, y - 1)) continue;
            // In the wild the road lies on needles of rock, else on built piers.
            if (kind == 'wild' && !stop && y > 14) crags.push({ x, z, R: 5.2, h: y, seed: r() * 99, pier: true });
            else piers.push({ box, y, along, stop });
            g.at.push(p.s);
            break;
          }
        }
      }
      g.at.push(b);
    }

    c.progress?.(0.45, 'Planning the place: land in the sky');
    // ---- from the land to tiles ----
    const top = new Int16Array(N).fill(-1), // the land's highest tile in a column
      floorTop = new Int16Array(N).fill(-1);
    const fill = (c, y0, y1, m) => { for (const q of tilesIn(c)) { for (let y = max(0, y0); y < min(y1, hy - 1); y++) F.V[q * hy + y] = m; if (y1 > y0) F.live[q] = 1; } };
    // Rock walls stand out and back in thick courses, each by its own amount.
    const course = (x, y, z) => dice3(floor((y + NN.wall(x, z) * 14) / 12), 7, 3);
    for (let c = 0; c < G.n; c++) {
      if (Fh[c]) {
        fill(c, 0, Fh[c], top2[c] == WATER ? WATER : ROCK);
        if (top2[c] != WATER) fill(c, Fh[c] - 1, Fh[c], EARTH);
        for (const q of tilesIn(c)) floorTop[q] = Fh[c] - 1;
      }
      if (Ce[c] < -10) continue;
      const x = G.X(c) + 2,
        z = G.Z(c) + 2,
        h = min(hy - 2, Ch[c]),
        lay = (m) => { fill(c, h - 1, h, m); for (const q of tilesIn(c)) top[q] = h - 1; };
      if (I.float) {
        if (Ce[c] <= 0) continue;
        const under = min(thick0, 2 + (held[c] == 3 ? 5 + 1.7 * Ce[c] : 1.5 * min(Ce[c], 15) * (0.45 + 0.9 * NN.deep(x, z))) + (NN.rag(x, z) > 0.66 && Ce[c] > 6 ? 6 : 0));
        fill(c, max(4, 2 * round((h - max(4, under)) / 2)), h, ROCK);
      } else {
        if (Ce[c] > 0) fill(c, 4 * floor((h - 1) / 4) - 4, h, ROCK);
        for (let y = 0; y < h - 4; y += 4) {
          const t = h - y - 2,
            foot = 6 * ease(1 - y / (h * 0.3 + 1)) + 2 * ease(1 - y / 9);
          if (Ce[c] + (course(x, y, z) - 0.6) * 6 * ease(t / 9) + (NN.rag(x + y, z - y) - 0.5) * 3 + foot > 0) fill(c, y, min(y + 4, h), ROCK);
        }
      }
      // (A peak is rock where it is steep.)
      if (Ce[c] > 0) lay(top2[c] || (held[c] == 3 && ROUND.filter((d) => abs(Ch[c + d] - Ch[c]) > 2).length > 1 ? ROCK : EARTH));
    }
    // Rocks on their own and under the road: a wide foot, courses that stand out this way and that, a narrower head.
    for (const g of crags) {
      const turn = g.seed * 6.3,
        m = g.R * 1.3 + 9;
      for (const c of cellsOf(g.x - m, g.z - m, g.x + m, g.z + m)) {
        const x = G.X(c) + 2,
          z = G.Z(c) + 2;
        for (let y = g.h % 4; y < g.h; y += 4) {
          const u = (g.h - y) / g.h,
            hard = dice3(y >> 2, 11, 1) > 0.62 ? 1.16 : dice3(y >> 3, 12, 1) > 0.5 ? 1 : 0.86, // hard layers stand out, soft ones are worn away
            sway = sin(u * PI) * g.R * 0.35,
            R = max(4.6, g.R * (0.9 + 0.75 * max(0, u - 0.55) ** 1.4 * 2) * (u * g.h < 5 ? 1 : hard) * (0.94 + 0.12 * dice3(y >> 3, floor(g.seed * 10), 1)));
          // Its head goes back in ledges, each to one side: no candle. (Bushes and trees stand on them.)
          const down = u * g.h,
            step = g.pier ? 0 : (down < 5 + 3 * dice3(g.x, g.z, 5) ? 1 : 0) + (down < 13 + 8 * dice3(g.x, g.z, 6) ? 1 : 0),
            back = 2.6 * step;
          if (hypot(x - g.x - cos(turn) * (sway - back), z - g.z - sin(turn) * (sway - back)) < max(step ? 3 : 4.6, R - back * 0.7) || (g.pier && hypot(x - g.x, z - g.z) < 3.5)) {
            fill(c, y < 4 ? 0 : y, y + 4, ROCK);
            if (!g.pier && y > g.h * 0.3) for (const q of tilesIn(c)) top[q] = max(top[q], y + 3);
          }
        }
      }
    }
    // The arches: legs that lean in and a back over the road, all in cells.
    for (const a of arches)
      for (const c of cellsOf(a.x - 20, a.z - 20, a.x + 20, a.z + 20)) {
        const dx = G.X(c) + 2 - a.x,
          dz = G.Z(c) + 2 - a.z,
          along = a.hx ? dx : dz,
          across = a.hx ? dz : dx,
          b = abs(across);
        for (let l = -2; l < a.tall + a.more + 2; l += 2) {
          const v = l + 1,
            inner = v < a.tall ? a.wide * sqrt(1 - (v / a.tall) ** 2) : 0,
            outer = (a.wide + 6.5) * sqrt(max(0, 1 - (v / (a.tall + a.more + a.tilt * across * 0.4)) ** 2.6)) + (dice3(l >> 2, floor(a.x), 2) - 0.5) * 3,
            deepA = a.thick * (1 + 0.5 * ease(1 - v / 10)) + (NN.rag(across + a.x, v + a.z) - 0.5) * 3;
          if (b > inner + (v < a.tall ? 1 : 0) && b < outer && abs(along) < deepA) {
            fill(c, a.y + l, a.y + l + 2, ROCK);
            if (l > 2) for (const q of tilesIn(c)) if (!blockedGround(K(colX(q), a.y + l + 1, colZ(q)))) top[q] = max(top[q], a.y + l + 1);
          }
        }
        // Grass on its back.
        const q = at(G.X(c), G.Z(c)),
          y = top[q];
        if (q >= 0 && y > a.y + 4 && abs(along) < 12 && b < 18) fill(c, y, y + 1, EARTH);
      }
    // The falls keep free air before them, and rock behind them where the land goes down to the floor.
    for (const f of falls) {
      if (f.frozen) continue;
      for (const e of [0, f.across, -f.across]) {
        if (!I.float) fill(f.c + e, 0, f.h - 1, ROCK);
        for (let a = 1; a < 4; a++) fill(f.c + e + f.d * a, I.float ? 0 : Fh[f.c + e + f.d * a], hy - 1, 0);
      }
    }

    for (const { box: [x0, z0, x1, z1], y, stop } of piers)
      for (let l = stop; l < y; l++) {
        const o1 = l < 3 + stop ? 2 : l < (y - stop) * 0.45 ? 1 : 0; // wider towards its foot
        for (let x = x0 - o1; x < x1 + o1; x++) for (let z = z0 - o1; z < z1 + o1; z++) if (!blockedGround(K(x, l, z))) set(x, l, z, cut);
      }
    // The deck between them: a cell at a time, its underside a curve that the slopes then make smooth.
    {
      const span = new Map(); // cell -> [how deep, the road's lowest layer]
      for (const [k, y] of deck) {
        const i = roadOf.get(k);
        if (i < 0) continue;
        const p = S[i],
          g = runs.find((q) => p.s >= q.s0 - 6 && p.s <= q.s1 + 6);
        if (!g || p.air) continue;
        const j = max(1, g.at.findIndex((s) => s >= p.s)),
          [a, b] = [g.at[j - 1], g.at[j]],
          u = clamp((2 * (p.s - a)) / (b - a) - 1, -1, 1),
          rise = min((b - a) * 0.36, 14, y - 4),
          d = 3 + rise * (1 - sqrt(1 - u * u)) * (g.at.length == 2 && b - a > 50 ? 0.4 : 1),
          [x, z] = unK2(k);
        for (const [m, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c = G.of(x + m, z + q),
            v = span.get(c);
          v ? ((v[0] += d), (v[1] = min(v[1], y)), v[2]++) : span.set(c, [d, y, 1]);
        }
      }
      for (const [c, [d, y, n]] of span)
        for (let l = max(0, 2 * round((y - d / n) / 2)); l < y; l++) for (const q of tilesIn(c)) if (!F.V[q * hy + l] && !blockedGround(K(colX(q), l, colZ(q)))) (F.V[q * hy + l] = cut), (F.live[q] = 1);
    }
    const onLand = new Set(); // road columns with land right under them
    // Straight under every road column there is something, whatever the shapes above came to.
    for (const [k, y] of deck) {
      const [x, z] = unK2(k),
        i = roadOf.get(k),
        q = at(x, z),
        land = q >= 0 && !(i >= 0 && open[i]) && Ce[G.of(x, z)] > 0 && abs(Ch[G.of(x, z)] - y) < 4;
      if (i >= 0 && open[i] == 2) continue;
      if (!get(x, y - 2, z)) set(x, y - 2, z, land ? ROCK : cut);
      set(x, y - 1, z, land ? EARTH : cut);
      if (land) {
        onLand.add(k);
        for (let l = y - 2; l > y - 5; l--) if (get(x, l, z) == ROCK) set(x, l, z, EARTH);
      }
      if (q >= 0) top[q] = -1;
    }

    // ---- nothing in the way ----
    // Right beside the road the land is no higher than the road is there.
    for (const p of up)
      if (!p.air) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const x = floor(p.x) + a,
          z = floor(p.z) + b;
        if (!deck.has(K2(x, z))) for (let y = floor(p.y + 0.2); y < p.y + 3; y++) if (get(x, y, z)) set(x, y, z, 0);
      }
    for (let q = 0; q < N; q++) {
      if (!F.live[q]) continue;
      const x = colX(q),
        z = colZ(q);
      for (let y = 0; y < hy; y++) if (F.V[q * hy + y] && (blockedGround(K(x, y, z)) || c.flown.has(K(x, y, z)))) F.V[q * hy + y] = 0;
    }
    F.open();
    c.progress?.(0.5, 'Planning the place: land in the sky');
    // What was cut off from the rest is left out: all of it hangs together with the road's own land, an island or the floor.
    {
      const V = F.V,
        todo = [],
        held = new Uint8Array(V.length),
        go = (i) => V[i] && !held[i] && todo.push(i);
      // Everything joined to what is in todo through tiles that are full (or empty) becomes held, a stretch up and down at a
      // time: beside each of them a place in todo for every stretch that begins there.
      const spread = (full, only) => {
        const free = (j) => (full ? V[j] > 0 : V[j] == 0) && !held[j]; // (nothing past either end)
        while (todo.length) {
          const i = todo.pop();
          if (!free(i)) continue;
          const q = floor(i / hy),
            foot = q * hy;
          let a = i,
            b = i + 1;
          while (a > foot && free(a - 1)) a--;
          while (b < foot + hy && free(b)) b++;
          held.fill(1, a, b);
          for (const d of [GW, -GW, 1, -1]) {
            if (only && !only[q + d]) continue;
            for (let j = a + d * hy, e = b + d * hy, was = false; j < e; j++) {
              const is = free(j);
              if (is && !was) todo.push(j);
              was = is;
            }
          }
        }
      };
      if (!I.float) for (let q = 0; q < N; q++) go(q * hy);
      for (const [k, y] of deck) for (const l of [y - 1, y - 2]) { const q = at(...unK2(k)); if (q >= 0) go(q * hy + l); }
      if (I.float) for (const s of [...lone, ...pads, ...fields]) for (let y = s.h - 4; y < s.h; y++) go(at(s.x, s.z) * hy + y);
      spread(true, null);
      // Hollows no air gets into from outside are filled: nobody sees them.
      const open2 = (i) => !V[i] && !held[i] && todo.push(i);
      for (let q = 0; q < N; q++) if (F.live[q]) for (let i = q * hy; i < (q + 1) * hy; i++) if (!held[i]) V[i] = 0;
      for (let q = GW + 1; q < N - GW - 1; q++) {
        if (!F.live[q]) continue;
        open2(q * hy + hy - 1);
        if (!F.live[q - 1] || !F.live[q + 1] || !F.live[q - GW] || !F.live[q + GW]) for (let y = 0; y < hy; y++) open2(q * hy + y);
      }
      spread(false, F.live);
      for (let q = 0; q < N; q++) if (F.live[q]) for (let i = q * hy; i < (q + 1) * hy; i++) if (!V[i] && !held[i] && !blockedGround(K(colX(q), i % hy, colZ(q)))) V[i] = ROCK;
    }
    // The top of the land is earth, also where the pass above took a tile off.
    for (let q = 0; q < N; q++) {
      while (floorTop[q] >= 0 && !F.V[q * hy + floorTop[q]]) floorTop[q]--;
      if (top[q] < 0) continue;
      let y = top[q];
      while (y > top[q] - 14 && y >= 0 && !F.V[q * hy + y]) y--;
      if (y >= 0 && F.V[q * hy + y] == ROCK) F.V[q * hy + y] = EARTH;
      top[q] = y >= 0 && F.V[q * hy + y] ? y : -1;
    }
    // Low steps are earth all the way down; only a real cliff shows the rock.
    for (let q = GW; q < N - GW; q++) {
      if (top[q] < 0) continue;
      const drop = max(...[1, -1, GW, -GW].map((d) => top[q] - (top[q + d] >= 0 ? top[q + d] : (deck.get(K2(colX(q + d), colZ(q + d))) ?? -99) - 1)));
      if (drop > 1 && drop < 4) for (let y = top[q] - 1; y > top[q] - drop; y--) if (F.V[q * hy + y] == ROCK) F.V[q * hy + y] = EARTH;
    }

    const thin = c.WATER != null; // water is the game's own thin sheet, not a block
    F.thin = thin;
    const colour = { [ROCK]: theme.rock, [EARTH]: theme.ground, [WATER]: B.C.navy, [PATH]: { meadow: 3, autumn: 3, winter: 1, desert: 34 }[themeName] ?? 3, [STONE]: look.stone ?? theme.rock, [DECK]: B.C.brown },
      smooth = c.terrain != 'blocky';
    // Under a building, and where the road lies on it.
    const square = new Uint8Array(G.n);
    for (let q = 0; q < N; q++) if (grid.dist[q] < 1 || onPad(colX(q), colZ(q), 1)) square[G.of(colX(q), colZ(q))] = 1;
    const Z = facets(F, G, { may: (x, y, z) => !blockedGround(K(x, y, z)) && !c.flown.has(K(x, y, z)) && !onPad(x, z, 0), colour, dice: (x, y, z) => NN.deep(x + 90, z + y * 0.4), keep: (k) => square[k] || top2[k] });
    if (smooth) Z.corners();
    const { out } = F.cover();
    if (smooth) Z.slopes();
    const ground = blocks(out, (k) => colour[k]).concat(Z.parts);
    c.progress?.(0.75, 'Planning the place: cliffs and ledges');
    // A tile under a slope is no place to stand on, but a tree of our own can root in it (bank: the ground under the slope).
    const bank = new Int16Array(N).fill(-1);
    for (let q = 0; q < N; q++) {
      if (top[q] >= 0 && F.V[q * hy + top[q] + 1]) (bank[q] = top[q]), (top[q] = -1);
      if (floorTop[q] >= 0 && F.V[q * hy + floorTop[q] + 1]) floorTop[q] = -1;
    }
    if (thin)
      for (let k = 0; k < G.n; k++) {
        if (top2[k] != WATER) continue;
        const q = at(G.X(k), G.Z(k)),
          y = top[q] >= 0 ? top[q] : floorTop[q];
        if (y >= 0 && tilesIn(k).every((j) => F.V[j * hy + y] == WATER)) ground.push({ id: c.WATER, x: G.X(k) + 2, y, z: G.Z(k) + 2, rot: 0, axis: 0, color: 0 });
      }
    decks(ground);
    const mid = up[up.length >> 1];
    list.push({ kind: 'land', why: 'the land and what carries the road', parts: ground, x: round(mid.x), y: midRoad, z: round(mid.z) });

    // Only what has its ground under all of it.
    for (const s of [...pads]) {
      const foot = new Set();
      for (const p of s.build.parts.map((p) => turnPart(p, s.k))) for (const [x, y, z] of worldTiles(p)) if (y == 0) foot.add(K2(x + s.x, z + s.z));
      if ([...foot].some((k) => { const [x, z] = unK2(k); return !get(x, s.h - 1, z); })) pads.splice(pads.indexOf(s), 1);
    }
    for (const s of pads) list.push({ kind: s.build.kind, why: s.why, parts: move(s.build.parts.map((p) => turnPart(p, s.k)), s.x, s.h, s.z), x: s.x, y: s.h, z: s.z });
    // The airships, and what lives, grows and drifts.
    const busy = new KeySet(), // tiles of all that stands or floats
      quiet = new Set(); // columns where nothing grows
    const tilesOf = (ps) => ps.flatMap((p) => worldTiles(p));
    const claim = (ps) => tilesOf(ps).forEach((t) => busy.add(K(...t)));
    const freeAt = (ts) => ts.every(([x, y, z]) => y >= 0 && !get(x, y, z) && !busy.has(K(x, y, z)) && !blockedObj(K(x, y, z)));
    for (const g of list) if (g.kind != 'land') claim(g.parts);
    const thing = (name, why, parts, x, y, z) => (claim(parts), list.push({ kind: name, why, parts, x, y, z }));
    for (const s of pads) {
      if (!s.ship) continue;
      const [fx, fz] = FACE[s.k],
        { x, z, out } = s.berth,
        ship = move(s.ship.map((p) => turnPart(p, fx ? 1 : 0)), x, s.h - 4, z),
        k = B.kit(),
        [a, b] = [out - 4, 6]; // from the ship's side to the platform
      // No quay without its ship.
      if (!freeAt(tilesOf(ship))) {
        list.splice(list.findIndex((g) => g.kind == 'quay' && g.x == s.x && g.z == s.z), 1);
        continue;
      }
      fx ? k.box(min(s.x - fx * a, s.x - fx * b), s.h, s.z - 2, max(s.x - fx * a, s.x - fx * b), s.h + 1, s.z + 2, B.C.brown) : k.box(s.x - 2, s.h, min(s.z - fz * a, s.z - fz * b), s.x + 2, s.h + 1, max(s.z - fz * a, s.z - fz * b), B.C.brown);
      thing('airship', 'moored at its quay', ship.concat(k.parts), x, s.h, z);
    }
    const sea = deep && !I.float && idea != 'span', // a sea of cloud below the road
      seaLevel = max(8, lowRoad - 15);
    water();
    const shade = herds();
    grow();
    tidy();
    clouds();
    if (idea == 'docks' && !list.some((g) => g.kind == 'airship')) idea = 'isles';
    list.idea = idea;
    list.title = TITLES[idea][deep ? kind : 'low'] ?? TITLES[idea].any;
    return list;

    c.progress?.(0.85, 'Planning the place: waterfalls and trees');
    // ==== finishing ==================================================================================================
    // The falls: a sheet that hangs from the brink with white water in it, wider and whiter the further it falls, and spray
    // at its foot. Under an island its streaks end one after the other in the air, in a cloud.
    function water() {
      const parts = [];
      for (const f of falls) {
        if (f.frozen) continue;
        const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][f.s],
          X = G.X(f.c),
          Z2 = G.Z(f.c),
          face = dx ? X + (dx > 0 ? 4 : 0) : Z2 + (dz > 0 ? 4 : 0),
          u0 = dx ? Z2 : X,
          foot = Fh[f.c + f.d] || 0,
          end = I.float ? max(foot, f.h - 2 - 4 * clamp(floor((f.h - 14) / 4), 3, 8)) : sea ? max(foot, seaLevel + 3) : foot,
          board = B.solid('BlockBridge', dx ? [0.392, 4, 1] : [1, 4, 0.392]),
          strip = (u, y, color) => { const [x, z] = dx ? [face, u0 + u] : [u0 + u, face]; const p = { id: board.id, x: round(x - (dx ? 0 : board.lo[0])), y: round(y - board.lo[1]), z: round(z - (dx ? board.lo[2] : 0)), rot: board.rot, axis: board.axis, color }; if (y >= foot && worldTiles(p).every((t) => !blockedObj(K(...t)) && !busy.has(K(...t)))) parts.push(p); };
        const rows = [],
          sheet = [];
        for (let y = f.h - 5; y > end - 4; y -= 4) rows.push(max(end, y));
        if (c.WATER != null) for (const y of rows) sheet.push({ id: c.WATER, x: dx ? face : u0 + 2, y: y + 2, z: dx ? u0 + 2 : face, rot: 0, axis: dx ? (dx > 0 ? 2 : 3) : dz > 0 ? 4 : 5, color: 0 });
        rows.forEach((y, i) => {
          const t = i / rows.length,
            ends = (u) => (I.float ? rows.length - floor(dice3(u, f.c, 4) * min(4, rows.length / 2)) : rows.length); // ragged in the air
          for (let u = t > 0.35 ? -1 : 0; u < (t > 0.6 ? 5 : 4); u++) {
            const edge = u < 0 || u > 3,
              white = edge || dice3(u, floor((i + u * 2 + 8) / 3), 9) < 0.15 + t * 0.6; // in long streaks
            if (i >= ends(u)) continue;
            if (white || !sheet.length) strip(u, y, white ? B.C.white : B.C.navy);
          }
        });
        for (const p of sheet) if (worldTiles(p).every((t) => !blockedObj(K(...t)))) parts.push(p);
        f.end = end;
        f.at = [X + 2 + dx * 4, Z2 + 2 + dz * 4];
      }
      if (parts.length) thing('waterfall', 'the pond runs over the edge', parts, falls[0].at?.[0] ?? falls[0].x0, falls[0].h ?? midRoad, falls[0].at?.[1] ?? falls[0].z0);
    }
    // The herds on their meadows: what they do there is up to tm_autodeco_herds.js.
    function herds() {
      const Herds = root.TM.autodecoHerds,
        meadows = fields.filter((f) => f.herd);
      if (!Herds || !meadows.length) return [];
      const tops = new Map(),
        wetAt = (x, z) => { const k = G.of(x, z); return at(x, z) >= 0 && top2[k] == WATER && Ce[k] > 0; };
      for (const f of meadows)
        for (let z = floor(f.z - f.R - 9); z <= f.z + f.R + 9; z++) for (let x = floor(f.x - f.R - 9); x <= f.x + f.R + 9; x++) if (at(x, z) >= 0 && top[at(x, z)] >= 0) tops.set(K2(x, z), top[at(x, z)] + 1);
      // Not at the edge: three tiles of level ground all round.
      const well = (x, z) => { const h = tops.get(K2(x, z)); return h != null && !wetAt(x, z) && !onPad(x, z, 3) && [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => tops.get(K2(x + a, z + b)) == h || wetAt(x + a, z + b)); };
      // The scene's own animals, or if those find no room here some that need less.
      const small = { desert: ['camel'], winter: ['stag'] }[themeName] ?? ['stag', 'horse'];
      let kin = [];
      for (const herd of [...new Set([story.herd[0], ...(story.others ?? []), ...small])].slice(0, 4)) {
        kin = Herds.plan({ ...c, S: S.slice(), theme: { ...theme, ground: theme.rock }, groundTop: tops, slopeTop: new Map(), water: wetAt, free: well, wood: (x, z) => NN.wood(x, z) - 0.62, things: pads }, { ...story, herd: [herd], others: [], alone: /eagle|dragon|pterosaur/.test(story.alone) ? null : story.alone }, look, B.BEASTS);
        // (One that hunts makes no sense without its prey.)
        if (kin.some((g) => g.what != 'hunt' && g.what != 'watch')) break;
        kin = [];
      }
      const trees = [];
      for (const g of kin) {
        thing(g.kind, g.why, g.parts, g.x, g.y, g.z);
        for (const [x, z] of g.keep) quiet.add(K2(floor(x), floor(z)));
        trees.push(...g.trees);
      }
      return trees;
    }
    // Under a sloping deck: the blocks whose top follows it (the level ones are covered already).
    function decks(to) {
      const twins = root.TM_AUTODECO.twins,
        sloped = new Set(Object.entries(root.TM_AUTODECO.stock).filter(([name]) => /^Block.*Slope/.test(name)).map((e) => e[1]));
      for (const n2 of new Set(T.road.values())) {
        const p = T.parts[n2],
          tw = twins[p.id];
        if (!tw || (p.axis || 0) || (p.rot || 0) % 1 || p.x % 1 || p.y % 1 || p.z % 1) continue;
        const ts = worldTiles(p);
        if (min(...ts.map((t) => t[1])) <= ISLAND) continue;
        const mine = new Set(ts.map((t) => K(...t))),
          land = ts.some(([x, , z]) => onLand.has(K2(x, z)));
        for (const [b, ox, dy, oz, rr] of tw) {
          if (!sloped.has(b)) continue;
          const q = turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0, color: land ? theme.ground : colour[cut] }, p.rot || 0, p.x, p.z);
          if (worldTiles(q).some(([x, y, z]) => { const k = K(x, y, z); return y < 0 || (!mine.has(k) && (T.occ.has(k) || c.corridor.has(k))) || c.driven.has(k) || c.sight.has(k) || c.flown.has(k); })) continue;
          to.push(q);
        }
      }
    }
    // Trees, thick in the middle of the land and thin at its rim, bushes and rocks by the edge.
    function grow() {
      const plants = Land.PLANTS[themeName] ?? Land.PLANTS.meadow,
        leaf = story.leaf ? [story.leaf, story.leaf] : r.pick(plants.leaf),
        colourOf = (kind2, x, z) => (kind2.colour == 'leaf' ? leaf[NN.wood(x + 500, z) > 0.62 ? 1 : 0] : kind2.colour),
        parts = [],
        roots = [];
      const put = (name, x, z, col) => {
        const q = at(x, z);
        if (q < 0) return false;
        const base = stock ? root.TM.autodecoNature.make(name, col, r) : one(name, col).map((p) => ({ ...p, rot: r.int(0, 7) / 2 }));
        if (!base.length) return false;
        const t = stock ? r.int(0, 3) : 0,
          ps = move(base.map((p) => turnPart(p, t)), x, 0, z),
          ts = tilesOf(ps),
          land = (j) => (top[j] >= 0 ? top[j] : stock ? -1 : bank[j]),
          high = land(q) >= 0;
        let lo = 1e9,
          hi = -1;
        for (const [a, y, b] of ts) {
          if (y) continue;
          const j = at(a, b),
            g = j < 0 ? -1 : high ? land(j) : land(j) >= 0 ? -1 : floorTop[j];
          if (g < 0 || top2[G.of(a, b)] || onPad(a, b, 1) || quiet.has(K2(a, b))) return false;
          (lo = min(lo, g + 1)), (hi = max(hi, g + 1));
        }
        if (hi - lo > (stock ? 0 : 1)) return false;
        if (!ts.every(([a, y, b]) => { const k = K(a, y + lo, b), v = get(a, y + lo, b); return !busy.has(k) && !blockedObj(k) && (!v || (!stock && y < 3)); })) return false;
        const up2 = move(ps, 0, lo, 0);
        claim(up2);
        parts.push(...up2);
        return true;
      };
      for (const [x, z] of shade) put(r.pick(plants.kinds[0].mid), round(x), round(z), colourOf(plants.kinds[0], x, z)); // over the animals
      const spots = [];
      for (let z = GZ + 6; z < GZ + GH - 6; z += 3)
        for (let x = GX + 6; x < GX + GW - 6; x += 3) {
          const px = round(x + (r() - 0.5) * 3),
            pz = round(z + (r() - 0.5) * 3),
            q = at(px, pz);
          if (q < 0) continue;
          const high = top[q] >= 0 || (!stock && bank[q] >= 0);
          if ((!high && floorTop[q] < 0) || grid.dist[q] < 3.5 || onPad(px, pz, 1)) continue;
          const v = NN.wood(px, pz) * 0.8 + r() * 0.3 - (0.8 - (story.trees ?? 0.4) * (0.75 + 0.2 * amount)) - (!high ? -0.1 : Ce[G.of(px, pz)] < -5 ? -0.16 : ease((4 - Ce[G.of(px, pz)]) / 5) * 0.12 + ease((7 - grid.dist[q]) / 5) * 0.12); // (on the ledges of the rocks they stand thick)
          spots.push([v, px, pz, high, q]);
        }
      spots.sort((a, b) => b[0] - a[0]);
      let left = round((260 + long * 0.7) * amount * (stock ? 0.45 : 1)); // (a tree of stock blocks is some 15 parts)
      for (const [v, x, z, high, q] of spots) {
        if (left <= 0 || v < 0) break;
        const kind2 = plants.kinds[NN.wall(x * 1.7 + 90, z * 1.7) < plants.split ? 0 : 1];
        const size = high && Ce[G.of(x, z)] < 4 ? kind2.small : v > 0.2 && grid.dist[q] > 8 ? kind2.big : v > 0.06 ? kind2.mid : kind2.small;
        const col = colourOf(kind2, x, z),
          k = G.of(x, z);
        // Where it finds no room, a smaller one in the middle of the ledge.
        if (put(r.pick(size), x, z, col) || (high && !stock && (put(r.pick(kind2.mid), G.X(k) + 2, G.Z(k) + 2, col) || put(r.pick(kind2.small), G.X(k) + r.int(1, 3), G.Z(k) + r.int(1, 3), col)))) left--;
      }
      for (const [v, x, z] of spots)
        if (v < -0.05 && r() < 0.09 * amount) {
          const w = r();
          if (w < 0.4) put(r.pick(['Rock', 'RockSmall', 'Rocks']), x, z, plants.rock);
          else if (w < 0.6) put(r.pick(plants.kinds[0].mid), x, z, colourOf(plants.kinds[0], x, z));
          else if (plants.tuft) put(r.pick(plants.tuft), x, z, plants.grass);
        }
      // Roots hang from the underside of the islands, a few thin ones together, and not on its walls.
      if (I.float && themeName != 'desert')
        for (let k = 0; k < G.n; k++) {
          if (Ce[k] < 3 || r() > 0.05) continue;
          for (let i = r.int(2, 4); i > 0; i--) {
            const x = G.X(k) + r.int(0, 3),
              z = G.Z(k) + r.int(0, 3);
            let y = floor(Ch[k]) - 2;
            while (y > 0 && get(x, y, z)) y--;
            const y0 = max(2, y - r.int(2, 6));
            // Rock all round over it and air all round itself: along a wall its sides would lie in the wall's own plane.
            let hangs = y0 < y;
            for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let l = y0; l < y + 2; l++) { const v = get(x + a, l, z + b); if (l > y ? !v || v == SLANT : v) hangs = false; }
            if (!hangs) continue;
            const ps = ropes([x], [z], y0, y + 1);
            if (tilesOf(ps).every((t) => !blockedObj(K(...t)) && !busy.has(K(...t)))) claim(ps), roots.push(...ps);
          }
        }
      if (parts.length) list.push({ kind: 'plants', why: 'woods on the land, thin towards its rim', parts, x: round(mid.x), y: midRoad, z: round(mid.z) });
      if (roots.length) list.push({ kind: 'roots', why: 'roots under the islands', parts: roots, x: round(mid.x), y: midRoad - 10, z: round(mid.z) });
    }
    // A plant or root that touches nothing else is taken away. The land itself hangs together (seen to above, as a solid:
    // the blocks of its skin need not touch each other).
    function tidy() {
      const all = list.flatMap((g) => g.parts.map((p) => ({ p, g, tiles: worldTiles(p) }))),
        up = all.map((_, i) => i),
        root = (i) => {
          while (up[i] != i) i = up[i] = up[up[i]];
          return i;
        },
        at = new KeyMap();
      all.forEach((e, i) => e.tiles.forEach(([x, y, z]) => {
        const k = K(x, y, z),
          j = at.get(k);
        j === undefined ? at.set(k, i) : (up[root(i)] = root(j));
      }));
      all.forEach((e, i) => e.tiles.forEach(([x, y, z]) => {
        const a = at.get(K(x + 1, y, z)),
          b = at.get(K(x, y + 1, z)),
          d = at.get(K(x, y, z + 1));
        if (a !== undefined) up[root(i)] = root(a);
        if (b !== undefined) up[root(i)] = root(b);
        if (d !== undefined) up[root(i)] = root(d);
      }));
      const kept = new Set();
      all.forEach((e, i) => {
        const g = root(i);
        if (!/^(plants|roots)$/.test(e.g.kind) || e.tiles.some(([, y]) => y == 0)) kept.add(g);
      });
      const drop = new Set(all.filter((_, i) => !kept.has(root(i))).map((e) => e.p));
      if (drop.size) for (const g of list) g.parts = g.parts.filter((p) => !drop.has(p));
    }

    c.progress?.(0.95, 'Planning the place: clouds');
    // Clouds: a sea of them below the road that the rocks rise from, or a few that drift between the islands. Balloons on
    // clear days.
    function clouds() {
      if (!deep) return;
      const parts = [],
        level = seaLevel;
      // Well away from land, houses and trees: over or beside them it would look like a snowdrift. m: how far.
      const aside = (ts, y0, y1, m) => {
        const seenCols = new Set();
        for (const [x, , z] of ts)
          for (const [a, b] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]) {
            const q = at(x + a, z + b);
            if (q < 0 || seenCols.has(q)) continue; // (past the map's rim there is nothing)
            seenCols.add(q);
            if (grid.dist[q] < 9 && y1 > grid.near[q] - 5) return false;
            if (Ce[G.of(x + a, z + b)] > -2 && y1 > Ch[G.of(x + a, z + b)] - thick0 - 6) return false;
          }
        return true;
      };
      // One sea: broad low swells, open here and there and ragged at its shore.
      if (sea) {
        const reach = 34 / sqrt(vast),
          swell = noise(r, 25),
          gapsIn = noise(r, 34),
          thick = (x, z) => {
            const q = at(x, z),
              foot = falls.some((f) => f.at && hypot(x - f.at[0], z - f.at[1]) < 14), // no hole where a fall ends
              e = q < 0 || grid.near[q] - 6 < level ? 0 : max(foot ? 9 : 0, 1 - grid.dist[q] / reach + (gapsIn(x, z) - 0.42) * 1.3);
            return Ce[G.of(x, z)] > 5 && Ch[G.of(x, z)] > level ? 0 : e;
          };
        // On a long track it keeps closer to the road, or it would take more parts than all the rest.
        const all = [];
        for (let k = 0; k < G.n; k++) if (inGrid(k)) { const e = thick(G.X(k) + 2, G.Z(k) + 2); if (e > 0) all.push(e); }
        const least = all.sort((a, b) => b - a)[2400] ?? 0,
          tops = (x, z) => { const e = thick(x, z) - least; return e > 0 ? 4 + min(1, e * 2) * max(0, swell(x, z) - 0.4) * 15 : 0; };
        if (CLOUDS[4] && !stock) {
          // Swells side by side, each at its own height, so that they run into one another.
          for (let z = GZ; z < GZ + GH; z += 6)
            for (let x = GX + (((z - GZ) / 6) % 2) * 3; x < GX + GW; x += 6) {
              const px = x + r.int(-1, 1),
                pz = z + r.int(-1, 1);
              if (thick(px, pz) <= 0) continue;
              const p = puff(4, px, level + round((swell(px, pz) - 0.4) * 9), pz, r.int(0, 7) / 2),
                ts = worldTiles(p);
              if (ts.every((t) => { const k = K(...t); return !blockedObj(k) && !c.flown.has(k) && !(t[1] > level + 5 && get(...t)); })) parts.push(p);
            }
          claim(parts);
        }
        const ps = CLOUDS[4] && !stock ? [] : heap(grid, (G.x0 & 3) + 2, (G.z0 & 3) + 2, 18, tops, () => 0, (x, y, z) => { const k = K(x, y + level, z); return !get(x, y + level, z) && !busy.has(k) && !c.flown.has(k) && !blockedObj(k); }, true);
        for (const p of ps) p.y += level;
        claim(ps);
        parts.push(...ps);
      }
      const kinds = [0, 1, 1, 2, 3].map((size) => cloud(r, size, stock)),
        lay = (k, x, y, z, m = 14) => {
          // (Their faces lie in other planes than the land's: halfway between its cells.)
          (x = round((x - G.x0) / 4) * 4 + G.x0 + 2), (z = round((z - G.z0) / 4) * 4 + G.z0 + 2);
          if (!within(x - 30, z - 30, x + 30, z + 30)) return false;
          const t = r.int(0, 3),
            ps = move(kinds[k].map((p) => turnPart(p, t)), x, y, z),
            ts = tilesOf(ps);
          if (!freeAt(ts) || (m && !aside(ts, y, y + 12, m))) return false;
          claim(ps);
          parts.push(...ps);
          return true;
        };
      // Spray where a fall ends.
      if (!sea) for (const f of falls) if (f.at && (f.end || deep)) for (let y = max(1, f.end - 5); y > max(0, f.end - 14); y--) if (lay(r.int(0, 1), ...[f.at[0], y, f.at[1]], 0)) break;
      const want = sea ? 0 : round((long / (idea == 'span' ? 80 : 30)) * min(1.4, amount));
      for (let t = 0, got = 0; t < want * 16 && got < want; t++) {
        const p = r.pick(up),
          a = r() * 2 * PI,
          d = 28 + r() * 55;
        // Two of three about as high as the road, where the driver sees them.
        if (lay(r.int(0, 3), p.x + cos(a) * d, max(8, floor(p.y) + (t % 3 ? r.int(-6, 14) : r.int(-26, -8))), p.z + sin(a) * d)) got++;
      }
      // Balloons first, where the driver sees them against the sky; the clouds find room round them.
      const flying = round((idea == 'docks' ? min(5, 2 + long / 300) : idea == 'isles' && kind == 'town' ? 1 + long / 500 : 0) * (BALLOON && !stock ? 2 : 1));
      for (let t = 0, got = 0; t < flying * 60 && got < flying; t++) {
        const p = r.pick(up),
          s = r() < 0.5 ? 1 : -1,
          d = 18 + r() * 30,
          far = 20 + r() * 30,
          x = round(p.x + p.hz * s * d + p.hx * far),
          z = round(p.z - p.hx * s * d + p.hz * far),
          y = floor(p.y) + r.int(-4, 12);
        let ok = within(x - 8, z - 8, x + 8, z + 8);
        for (let a = -14; a <= 14 && ok; a += 2) for (let b = -14; b <= 14 && ok; b += 2) { const q = at(x + a, z + b); ok = q >= 0 && grid.dist[q] > 6 && Ce[G.of(x + a, z + b)] < 0; }
        if (!ok) continue;
        const b = move(balloon(r, stock), x, y, z);
        if (freeAt(tilesOf(b))) thing('balloon', 'a balloon out over the edge', b, x, y, z), got++;
      }
      // Cloud all round, most of it where the road points: banks that stand on the horizon as the driver sees it, so that the
      // world ends in them, and lighter ones that sail higher, all with their flat feet at one height.
      const stood = [],
        own = CLOUDS[3] && !stock,
        ring = own ? clamp(round((long / 45) * min(1.3, amount)), 10, 34) : clamp(round(long / 90), 6, 18),
        ceiling = topRoad + r.int(24, 30);
      for (const high of own ? [false, true] : [false])
        for (let t = 0, got = 0; t < ring * 40 && got < ring * (high ? 0.7 : 1); t++) {
          const p = r.pick(up),
            a = Math.atan2(p.hz, p.hx) + (t % 4 ? (r() - 0.5) * 1.5 : (r() - 0.5) * 2 * PI),
            d = high ? 45 + r() * 70 : 62 + r() * 65,
            [x, z] = [p.x + cos(a) * d, p.z + sin(a) * d],
            k = high ? r.pick(d < 75 ? [0, 1, 1] : [1, 1, 2]) : r.pick(own ? [2, 3, 4, 4] : [3, 4, 4, 4]);
          if (stood.some((b) => b[2] == high && hypot(b[0] - x, b[1] - z) < (high ? 34 : 42)) || eyes.some((e) => hypot(e.x - x, e.z - z) < (high ? 20 : 46))) continue;
          if (lay(k, x, high ? ceiling + r.int(0, 3) : max(8, floor(p.y) - r.int(1, 7)), z, high ? 0 : 12)) stood.push([x, z, high]), got++;
        }
      if (parts.length) list.push({ kind: 'clouds', why: sea ? 'a sea of cloud the rocks rise from' : 'clouds between the islands', parts, x: round(mid.x), y: level, z: round(mid.z) });
    }
  }

  root.TM.autodecoSky = { plan, IDEAS, cloud, balloon, airship };
})();
