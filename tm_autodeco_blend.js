// Auto deco: the road seated in its land. tm_autodeco_land.js plans the wide land and calls this file at a few places (each marked
// // BLEND there); this file sees to it that the land looks as if it had been there first and the road was built into it.
//
// 1. What is fixed (make): the true height of every deck, slopes and all, and the lips of the big walls. A wall has an inside, which
//    is driven on, and an outside, which is the inside of a hill (back).
// 2. Seats (side): every stretch of road gets a side that rises and one that falls, after what the road does there and what the
//    place is: a bend is backed on its outside, a street is level, a castle's road runs along its hill, a shore road falls to the water.
// 3. One surface (shape, mend): the smoothest land through all that is fixed, drawn towards the story's hills further out. The bank
//    starts at the road's edge; behind a wall the hill meets the lip and rolls on. It is worked out again once buildings and
//    water have their level ground.
// 4. Slopes (beside, twins): beside climbing road lies the same slope as under it.
// 5. What is left (finish): where there is no room for a hill, a retaining wall of blocks on edge with buttresses and ledges.
// 6. Scenery (dress): one kind of plant in masses on the banks, stones at the foot of walls and cuttings.
// The land goes nowhere the car drives, flies or looks through. Only the game's own blocks on whole tiles are laid here, so it is
// the same for both terrain styles and for tracks of stock parts.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // A route that starts or ends near the floor and goes no higher than a mountain is a mountain road, however much of it lies up
  // there: it gets a mountain to stand on and not a place in the sky. (Not where that would take too many parts.)
  function mountain(T, S) {
    let low = 1e9,
      high = 0;
    for (const q of T.roadCols.values()) low = Math.min(low, q[0]);
    for (const p of S) high = Math.max(high, p.y);
    return low <= 6 && high <= 108 && T.roadCols.size < 20000;
  }

  // The stretches' ideas in turn: how much the land rises on the left and on the right (1 a hill, -1 it falls away).
  const KINDS = [[1, -0.7], [-0.7, 1], [0.95, 0.35], [-0.35, 0.9], [0.8, -0.9]];

  // How finely it is carried out (c.precision 0 to 3): tries for each plant, and how many tiles from the road rock faces get relief.
  const FINE = [{ tries: 2, relief: 0, crags: 5, share: 0.03 }, { tries: 4, relief: 11, crags: 12, share: 0.09 }, { tries: 5, relief: 16, crags: 26, share: 0.15 }, { tries: 9, relief: 21, crags: 34, share: 0.19 }];

  // d: what the land knows (see the call in tm_autodeco_land.js).
  function make(d) {
    const { T, S, K, K2, unK2, worldTiles, turnPart, GX, GZ, GW, GH, driven, corridor, sight, flown, faces, front, ISLAND, dist, near, inside, area, o, smooth, noise } = d,
      detail = FINE[clamp(Math.round(d.precision ?? 2), 0, 3)],
      N = GW * GH,
      at = (x, z) => (x < GX || z < GZ || x >= GX + GW || z >= GZ + GH ? -1 : (z - GZ) * GW + x - GX),
      xOf = (q) => GX + (q % GW),
      zOf = (q) => GZ + Math.floor(q / GW),
      nb = [1, -1, GW, -GW],
      nb8 = [1, -1, GW, -GW, GW + 1, GW - 1, 1 - GW, -1 - GW];

    // ---- what the road fixes ----
    const road = new Uint8Array(N), // 1 deck, 2 wall (three layers of road or more in one column)
      deck = new Float32Array(N).fill(-1), // the deck's true height, slopes and all
      lip = new Float32Array(N).fill(-1), // wall columns: the height of the wall's upper edge
      wallFoot = new Float32Array(N).fill(1e9),
      lanes = new Map(); // column -> the layers of all decks in it (walls left out)
    {
      const cols = new Map();
      for (const [x, y, z] of T.roadTiles) {
        const k = K2(x, z);
        if (!cols.has(k)) cols.set(k, []);
        cols.get(k).push(y);
      }
      for (const [k, ys] of cols) {
        const q = at(...unK2(k));
        if (q < 0) continue;
        ys.sort((a, b) => a - b);
        (road[q] = 1), (deck[q] = ys[0]);
        // The lowest run of layers without a gap.
        let n = 1;
        while (n < ys.length && ys[n] <= ys[n - 1] + 1) n++;
        if (ys[n - 1] - ys[0] >= 2) (road[q] = 2), (lip[q] = ys[n - 1] + 1), (wallFoot[q] = ys[0]);
        for (let i = 0; i < ys.length; ) {
          let j = i;
          while (j + 1 < ys.length && ys[j + 1] <= ys[j] + 1) j++;
          if (j - i < 2) lanes.has(q) ? lanes.get(q).push(ys[i]) : lanes.set(q, [ys[i]]);
          i = j + 1;
        }
      }
      const S0 = root.TM_AUTODECO.stock,
        RISE = [[0, -1], [-1, 0], [0, 1], [1, 0]],
        curve = new Map(Object.entries({
          BlockSlopeUp: [4, 1, (u) => (u * u) / 16], BlockSlopeUpLong: [8, 1, (u) => (u * u) / 32], BlockSlopedUp: [4, 1, (u) => u / 2],
          BlockSlopeDown: [4, -1, (u) => 1 - ((4 - u) * (4 - u)) / 16], BlockSlopeDownLong: [8, -1, (u) => 2 - ((8 - u) * (8 - u)) / 32],
        }).map(([n, v]) => [S0[n], v]));
      for (const i of new Set(T.road.values())) {
        const p = T.parts[i];
        if (p.axis || p.rot % 1) continue;
        for (const [id, dx, dy, dz, turn] of root.TM_AUTODECO.twins[p.id] ?? []) {
          const cu = curve.get(id);
          if (!cu) continue;
          const b = turnPart({ id, x: p.x + dx, y: p.y + dy, z: p.z + dz, rot: turn, axis: 0 }, p.rot || 0, p.x, p.z),
            [ax, az] = RISE[b.rot].map((v) => v * cu[1]);
          for (let u = 0; u < cu[0]; u++)
            for (let e = -2; e < 2; e++) {
              const q = at(Math.floor(b.x + ax * (u - 1.5) + Math.abs(az) * (e + 0.5)), Math.floor(b.z + az * (u - 1.5) + Math.abs(ax) * (e + 0.5))),
                y = b.y + cu[2](u + 0.5);
              if (q >= 0 && road[q] == 1 && deck[q] <= y + 0.01 && deck[q] >= b.y - 1) deck[q] = y;
            }
        }
      }
    }
    // The outside of the walls: columns of land with a wall beside them that nobody drives on from there. Nothing that is
    // driven, flown through or looked through is on that side, and no deck lies beside it.
    const back = new Float32Array(N).fill(1e9), // tiles to the wall in front
      backLip = new Float32Array(N).fill(-1), // and the height of its lip
      from = new Int32Array(N).fill(-1), // the first column behind that wall, and the way out of the wall there
      way = new Int8Array(N),
      past = new Float32Array(N), // tiles past the end of that wall
      room = new Int16Array(N).fill(-1); // back columns: the first layer the ground may not enter
    // The room of a car wherever the route runs over no road of its own there (a jump, a wall climbed from its foot): kept free
    // whatever stands beside it.
    const loose = new Set(),
      by3 = new Map(); // and the route's heights by column, where it is not inside a wall
    for (const p of S) {
      const x = Math.floor(p.x), y = Math.floor(p.y + 0.01), z = Math.floor(p.z), c = at(x, z);
      if (c < 0) continue;
      if (road[c] != 2) by3.has(c) ? by3.get(c).push(p.y) : by3.set(c, [p.y]);
      if ([0, -1, 1].some((d) => T.road.has(K(x, y + d, z)))) continue;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let d = -1; d <= 2; d++) if (a * a + b * b < 6) loose.add(K(x + a, y + d, z + b));
    }
    const outsideRoom = (q, most) => {
      const x = xOf(q), z = zOf(q);
      if (!inside(x, z)) return 0;
      let top = most;
      // Beside a deck the ground stays under it; beside a wall it may go up to the lip, never over it in the first tile.
      for (const e of nb8) {
        const p = q + e;
        if (road[p] == 1 && deck[p] < top) top = Math.max(0, Math.floor(deck[p] + 0.01));
        else if (road[p] == 2 && lip[p] < top) top = lip[p];
        for (const r of lanes.get(p) ?? []) if (r >= 0 && r + 3 > 0 && r < top) top = r; // (no car's room is built into)
      }
      for (let y = 0; y < top; y++) {
        const k = K(x, y, z);
        if (T.occ.has(k) || driven.has(k) || faces.has(k) || flown.has(k) || loose.has(k) || (sight.has(k) && !hidden(q, y))) return y;
      }
      return top;
    };
    // What the driver looks through at a corner is told without the road's own walls: a line that one of them stops shows
    // nothing behind it.
    const open = new Map(), // tile -> 1 when some line of sight really gets there
      line = new Float32Array(N).fill(1e6), // and how low the lowest one passes over each column
      brush = new Map(); // tile -> at which of its sides one passes closer than a quarter tile: 1 low x, 2 high x, 4 low z, 8 high z
    {
      const SIGHT = 28;
      for (const t of d.turns) {
        const s0 = S[t.i0].s, s1 = S[t.i1].s;
        for (let i = 0; i < t.i1; i++) {
          const p = S[i];
          if (p.s < s0 - SIGHT || p.air) continue;
          for (let j = i + 3; j < S.length && S[j].s < Math.min(p.s + SIGHT, s1 + 8); j++) {
            const q = S[j], ex = p.x - p.hx * 1.1, ey = p.y + 0.5, ez = p.z - p.hz * 1.1, n = Math.ceil(Math.hypot(q.x - ex, q.z - ez) * 4);
            if (q.air || q.s < s0 || Math.abs(q.y - p.y) > 6) continue;
            const ray = [];
            let shut = false;
            for (let m = 4; m < n && !shut; m++) {
              const fx = ex + ((q.x - ex) * m) / n, fz = ez + ((q.z - ez) * m) / n, x = Math.floor(fx), yy = ey + ((q.y + 0.05 - ey) * m) / n, y = Math.floor(yy), z = Math.floor(fz), c = at(x, z);
              if (c >= 0 && road[c] == 2 && y >= wallFoot[c] - 1 && y < lip[c] && m < n - 4) shut = true;
              else ray.push([K(x, y, z), c, yy, (fx - x < 0.25 ? 1 : fx - x > 0.75 ? 2 : 0) | (fz - z < 0.25 ? 4 : fz - z > 0.75 ? 8 : 0)]);
            }
            if (!shut)
              for (const [k, c, yy, side] of ray) {
                open.set(k, 1);
                if (side) brush.set(k, (brush.get(k) ?? 0) | side);
                if (c >= 0 && yy < line[c]) line[c] = yy;
              }
          }
        }
      }
    }
    // Columns of road high up under which the driver looks round a corner: they are not walled up below.
    const seen = new Set();
    for (const k of open.keys()) {
      const c = Math.floor(k / 67108864) * 8192 + (Math.floor(k / 8192) % 8192),
        y = (k % 8192) - 1024,
        r = T.roadCols.get(c);
      if (r && r[0] > y + 1) seen.add(c);
    }
    const hidden = (q, y) => !open.has(K(xOf(q), y, zOf(q)));
    // Where the route itself leaves the road (a piece left out of a pipe, a jump) both sides stay as they are.
    const gap = new Uint8Array(N);
    for (const p of S) {
      const c = at(Math.floor(p.x), Math.floor(p.z));
      if (c < 0 || (road[c] && !p.air)) continue;
      for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (a * a + b * b <= 38 && c + a + b * GW >= 0 && c + a + b * GW < N) gap[c + a + b * GW] = 1;
    }
    // (And so does the ground a wall faces: that is where it is driven from, even where no deck lies there.)
    for (const k of front.keys()) if (at(...unK2(k)) >= 0) gap[at(...unK2(k))] = 1;
    const heap = [];
    for (let q = GW + 1; q < N - GW - 1; q++) {
      if (road[q] || gap[q] || !inside(xOf(q), zOf(q))) continue;
      let L = -1;
      for (const [i, e] of nb.entries()) if (road[q + e] == 2 && lip[q + e] <= ISLAND + 14 && wallFoot[q + e] <= ISLAND && lip[q + e] > L) (L = lip[q + e]), (way[q] = i >> 1);
      if (L < 0) continue;
      // The route itself comes by on this side, at the wall's height: that is no outside.
      let ridden = false;
      for (let b = -3; b <= 3 && !ridden; b++) for (let a = -3; a <= 3 && !ridden; a++) ridden = !!by3.get(q + a + b * GW)?.some((y) => y > L - 6 && y < L + 2);
      if (ridden) continue;
      const r = outsideRoom(q, L);
      room[q] = r;
      if (r < L - 1) continue;
      (back[q] = 1), (backLip[q] = L), (from[q] = q), heap.push(q);
    }
    // A hill behind a short bit of high wall would be a post: that much of a pipe or a loop stands free.
    {
      const lot = new Uint8Array(N);
      for (const q0 of heap.slice()) {
        if (lot[q0]) continue;
        const all = [q0];
        lot[q0] = 1;
        let tall = 0;
        for (const q of all) {
          tall = Math.max(tall, backLip[q] - near[q]);
          for (const e of nb8) if (back[q + e] == 1 && !lot[q + e]) (lot[q + e] = 1), all.push(q + e);
        }
        if (all.length >= 8 || tall < 4) continue;
        for (const q of all) (back[q] = 1e9), (backLip[q] = -1), (from[q] = -1), (room[q] = -1);
      }
      const keepers = heap.filter((q) => back[q] == 1);
      heap.length = 0;
      heap.push(...keepers);
      // Where the wall begins and ends the hill behind it is low and rises along it: at its full height it would stand there as
      // a box with an upright front before whoever comes driving.
      const low = keepers.map((q) => {
        const L = backLip[q], n = Math.max(0, near[q]);
        if (L - n < 4) return L;
        let end = 9;
        for (const s of [1, -1]) {
          const step = s * (way[q] ? 1 : GW), side = way[q] ? GW : 1;
          let c = q, k = 0;
          for (; k < end; k++) {
            const e = [c + step, c + step + side, c + step - side].find((e) => back[e] == 1);
            if (e === undefined) break;
            c = e;
          }
          end = Math.min(end, k);
        }
        return n + (L - n) * (0.25 + 0.75 * ease(end / 9));
      });
      keepers.forEach((q, i) => (backLip[q] = low[i]));
    }
    // From there outwards over the land, each column with the wall it lies behind.
    for (let i = 0; i < heap.length; i++) {
      const q = heap[i];
      if (back[q] > 30) continue;
      for (const e of nb8) {
        const p = q + e, w = back[q] + (Math.abs(e) == 1 || Math.abs(e) == GW ? 1 : 1.414);
        if (p < GW || p >= N - GW || road[p] || gap[p] || w >= back[p] - 1e-3 || !inside(xOf(p), zOf(p))) continue;
        (back[p] = w), (from[p] = from[q]), heap.push(p);
      }
    }
    // Past the end of a wall the bank falls along the road, and it does not end in a clean cut.
    for (const q of heap) {
      const s = from[q], a = Math.abs((q % GW) - (s % GW)), b = Math.abs(Math.floor(q / GW) - Math.floor(s / GW)), [out, along] = way[s] ? [b, a] : [a, b];
      backLip[q] = backLip[s] - 0.6 * (past[q] = Math.max(0, along - out - 0.5));
    }
    // The room above ground behind a wall, instead of the land's own rule (which keeps a tile round every bit of road free).
    // earth: how high the engine's own earth lies there (beside a deck), or 0: a bank may stand on that.
    const ceilOf = (q, was, earth = 0) => {
      if (road[q]) return was;
      if (earth && back[q] > 1.5) was = Math.max(was, over(q, earth));
      if (back[q] > 9) return was;
      if (back[q] > 1.5) return room[q] >= 0 ? room[q] : (room[q] = Math.max(was, outsideRoom(q, Math.max(ISLAND + 10, backLip[q] + 8))));
      return Math.max(was, room[q] >= 0 ? room[q] : (room[q] = outsideRoom(q, backLip[q])));
    };
    const over = (q, y) => {
      const x = xOf(q), z = zOf(q), most = y + 1 + Math.floor(dist[q]);
      if (!inside(x, z)) return 0;
      for (const y0 = y; y < most; y++) {
        const k = K(x, y, z);
        if (T.occ.has(k) || driven.has(k) || faces.has(k) || flown.has(k) || loose.has(k) || corridor?.has(k) || (sight.has(k) && !hidden(q, y))) return y;
      }
      return y;
    };
    // How high the skin of the ground may be beside the road, to a part of a layer: the thin foot of a slope may lie where a
    // whole block may not, as long as it stays under the driver's eye and out of the way of the car.
    const fine = (q, c) => {
      if (road[q] || back[q] < 9) return c;
      const k = K(xOf(q), c, zOf(q));
      if (T.occ.has(k) || driven.has(k) || flown.has(k) || loose.has(k) || faces.has(k) || !inside(xOf(q), zOf(q))) return c;
      let deckBy = false;
      for (const e of nb8) if (road[q + e] && deck[q + e] <= c + 1) deckBy = true;
      return c + clamp(Math.min(line[q] - c - 0.02, deckBy ? 0.07 : 0.9));
    };
    // Wall columns with land behind them count as high as their lip for the ground there.
    const wallHigh = new Float32Array(N).fill(-1);
    for (let q = GW + 1; q < N - GW - 1; q++) if (road[q] == 2 && nb8.some((e) => back[q + e] == 1)) wallHigh[q] = Math.min(lip[q], Math.max(...nb8.map((e) => (back[q + e] == 1 ? Math.ceil(backLip[q + e]) : -1))));
    // (A curved wall is up to four tiles thick; what is over its foot is lower than the lip, but the land only meets the outer one.)

    const slopeNear = (v, k, src) => {
      // The lowest cone on the sources over the land: v climbs away from them no faster than k.
      const a = Math.SQRT2;
      for (let n = 0; n < 3; n++) {
        for (let q = GW + 1; q < N - GW - 1; q++) if (!src(q)) v[q] = Math.min(v[q], v[q - 1] + k(q), v[q - GW] + k(q), v[q - GW - 1] + k(q) * a, v[q - GW + 1] + k(q) * a);
        for (let q = N - GW - 2; q > GW; q--) if (!src(q)) v[q] = Math.min(v[q], v[q + 1] + k(q), v[q + GW] + k(q), v[q + GW + 1] + k(q) * a, v[q + GW - 1] + k(q) * a);
      }
      return v;
    };
    let cap = null, floor = null; // how high the land may be for the roads round it, and how high it must be behind a wall
    const limits = (held) => {
      if (cap) return;
      cap = new Float32Array(N).fill(1e6);
      floor = new Float32Array(N).fill(-1);
      for (let q = 0; q < N; q++) if (road[q] == 1 && deck[q] <= ISLAND) cap[q] = deck[q] - 0.6;
      // Beside open road the land goes up no steeper than a hill of grass or snow. Only behind walls and in gorges, and where one
      // road runs high over another close by, may it be rock.
      const gentle = cap.slice(),
        high = new Float32Array(N).fill(1e6); // (as heights under 0: how high the upper roads want it)
      for (let q = 0; q < N; q++) if (road[q] == 1 && deck[q] <= ISLAND) high[q] = -deck[q];
      const isRoad = (q) => road[q] > 0;
      slopeNear(cap, (q) => (past[q] > 1 ? 0.95 : back[q] < 4.5 ? 6 : back[q] < 7 ? 1.9 : 1.5), isRoad);
      slopeNear(gentle, () => (smooth ? 0.6 : 0.75), isRoad);
      slopeNear(high, () => 0.7, isRoad);
      // (Mountains were asked for: away from the road they are steeper.)
      if (d.steeper) for (let q = 0; q < N; q++) gentle[q] += d.steeper * Math.max(0, dist[q] - 9);
      for (let q = 0; q < N; q++) if (back[q] >= 7 && !held?.(q)) cap[q] = Math.min(cap[q], Math.max(gentle[q], -high[q]));
      // At the edge of a decorated area the land runs out, behind a wall too, only faster there.
      if (area)
        for (let q = 0; q < N; q++) {
          if (road[q]) continue;
          const x = xOf(q), z = zOf(q);
          cap[q] = Math.min(cap[q], 1.2 + (back[q] < 20 ? 1.2 : 0.6) * Math.max(0, Math.min(x - area.x0, area.x1 - x, z - area.z0, area.z1 - z)));
        }
      for (let q = 0; q < N; q++) {
        if (road[q]) continue;
        if (back[q] < 26) floor[q] = Math.max(0, backLip[q] - Math.max(0, back[q] - 3) * 0.52);
        floor[q] = Math.min(floor[q], cap[q]);
      }
    };

    // ---- the shape of the land ----
    // want: the heights the story asks for, changed in place. lift: 1 a hill to -1 falling away. base: the road's level round
    // each column. noise: slow values 0..1.
    const keep = new Float32Array(N).fill(-1); // the least height behind a wall, whatever is evened out later
    const steep = new Float32Array(N); // 1 where the land is meant to be steeper than a slope can be (rock)
    const bank = new Float32Array(N); // 1 on the bank that rises from the road's edge: it is laid as it is worked out here
    function shape({ want, lift, base, held }) {
      limits(held);
      const goal = want.slice(), weight = new Float32Array(N), h = new Float32Array(N), land = new Uint8Array(N);
      for (let q = GW + 1; q < N - GW - 1; q++) {
        if (road[q] || want[q] <= 0.01) { h[q] = road[q] && deck[q] <= ISLAND ? deck[q] : 0; if (!(back[q] < 26 && !road[q])) continue; }
        const x = xOf(q), z = zOf(q), e = dist[q];
        land[q] = 1;
        let g = want[q];
        const n = base[q], u = lift[q];
        if (!held(q)) {
          // The road lies on a slope: the hill begins close to it on one side, the ground falls away on the other.
          const s = 1.2 + 2 * noise(x * 0.8 + 90, z * 0.8);
          if (near[q] <= ISLAND) {
            g += 4.6 * Math.max(0, u) * ease((e - s) / 8) * (1 - ease((e - 20) / 16)) * (0.5 + 0.9 * noise(x * 0.7, z * 0.7 + 200));
            // The bank begins at the road's edge, here gentler and there steeper, and goes over into the hill.
            const b = ease((u - 0.12) / 0.35) * (1 - ease((e - 9) / 6));
            if (b > 0) {
              const k = BANK[0] + BANK[1] * noise(x * 0.9 + 140, z * 0.9 + 20);
              g += Math.max(0, n + k * Math.max(0, e - 1.2) - g) * b;
              bank[q] = b;
            }
            g -= Math.min(3.4, 0.55 * n) * Math.max(0, -u) * ease((e - s) / 7) * (1 - ease((e - 16) / 14));
          }
          // Hills have a crest and hollows run down between them.
          const rib = 1 - Math.abs(2 * noise(x * 0.62 + 31, z * 0.62 + 77) - 1) * 1.7;
          g = n + (g - n) * (g > n ? 1 + 0.45 * rib * ease((e - 5) / 10) : 1);
        }
        // Behind a wall the hill goes on over the lip, highest some eight to fourteen tiles back, and rolls down again.
        if (back[q] < 30) {
          const b = back[q], tall = ((backLip[q] - n > 3 ? 2 : 1) + 3.6 * noise(x * 0.9 + 11, z * 0.9 + 5)) * (1 - ease(past[q] / 8)),
            top = backLip[q] + tall * ease((b - 2.5) / 8) - Math.max(0, b - 7) * 0.5;
          g = Math.max(g, Math.min(top, cap[q]));
        }
        g = Math.min(g, cap[q]);
        goal[q] = Math.max(0.4, g);
        const free = e;
        weight[q] = 0.35 * bank[q] * ease((e - 1.5) / 2) + 0.004 + 0.5 * ease((free - 1) / 11) + (back[q] < 26 ? 0.25 * ease((back[q] - 2) / 5) : 0) + (held(q) ? 2 : 0);
        h[q] = goal[q];
      }
      relax(h, land, goal, weight, 160);
      for (let q = GW + 1; q < N - GW - 1; q++) {
        if (!land[q]) continue;
        want[q] = Math.max(back[q] < 2.5 ? Math.min(backLip[q], cap[q]) : 0, Math.min(h[q], cap[q]));
        if (want[q] < 0.5 && goal[q] > 0.9) want[q] = 0.7;
      }
      for (let q = 0; q < N; q++) if (land[q] && back[q] < 22) keep[q] = want[q] - 1.2 * ease((back[q] - 3) / 5) - Math.max(0, back[q] - 14) * 0.7;
      // Beside a road that climbs the land climbs with it, however far down the road's lower end lies.
      for (let q = 0; q < N; q++) if (land[q] && dist[q] < 20 && near[q] <= ISLAND && base[q] > 4) keep[q] = Math.max(keep[q], Math.min(want[q] - 0.6, base[q] - 1 + 0.3 * Math.min(dist[q], 12), cap[q]));
      ledges(want);
      seat(want, () => 0, held);
      steepness(want);
      root.TM.autodecoBlend.stats = { walls: road.reduce((a, v) => a + (v == 2), 0), behind: heap.length };
    }
    // Beside the road the land rises and falls no faster than a slope of the game does (half a layer a tile), here gentler and
    // there steeper, from the road's very edge: a bank of grass, sand or snow, and never a flat strip with a cliff behind it.
    // Where a high thing and a low one lie too close to each other for that (two roads, a building over the road, the sides of a
    // gorge) the high one keeps a shoulder of three tiles, the low one gets its bank, and between them stands one face of rock.
    // fixed(q): what stands on level ground there (its height is want's), or 0. held(q): 0..1 a planned gorge.
    const CUTS = { cutting: [0, 0.1, 0.35, 0.8, 1.3, 1.8, 3.9, 4.5, 4.8, 5], canyon: [0, 0.1, 0.3, 0.7, 1.2, 4, 4.4, 4.7, 5, 7.6, 8.2] }; // a cutting has banks at its foot and one step of rock over them
    const tight = new Uint8Array(N); // 1 between a high thing and a low one
    const face = new Uint8Array(N); // 1 where such a face may stand
    function seat(want, fixed, held) {
      const climb = (q) => (smooth ? 0.3 : 0.38) + (smooth ? 0.19 : 0.3) * noise(xOf(q) * 0.9 + 140, zOf(q) * 0.9 + 20),
        source = new Uint8Array(N),
        up = new Float32Array(N).fill(1e6), // the most and
        down = new Float32Array(N).fill(1e6), // (under 0) the least height
        far = new Float32Array(N).fill(1e6), // tiles to the source the least height comes from
        off = new Float32Array(N).fill(1e6); // and to that of the most
      for (let q = 0; q < N; q++) {
        const v = road[q] ? (deck[q] <= ISLAND ? deck[q] : -1) : fixed(q) === 1 ? want[q] : -1;
        if (v < 0) { if (road[q]) source[q] = 1; continue; }
        (source[q] = 1), (up[q] = v), (down[q] = -v), (far[q] = off[q] = 0);
      }
      const go = (v, d, k) => {
        const a = Math.SQRT2, cost = new Float64Array(N);
        for (let q = GW + 1; q < N - GW - 1; q++) if (!source[q]) cost[q] = k(q);
        for (let n = 0; n < 3; n++)
          for (const s of [1, -1])
            for (let i = GW + 1, q = s > 0 ? i : N - 1 - i; i < N - GW - 1; i++, q += s) {
              if (source[q]) continue;
              const c = cost[q], ca = c * a;
              let p = q - s, x = v[p] + c, b = v[q];
              if (x < b) (v[q] = x), (b = v[q]), (d[q] = d[p] + 1);
              (p = q - s * GW), (x = v[p] + c);
              if (x < b) (v[q] = x), (b = v[q]), (d[q] = d[p] + 1);
              (p = q - s * (GW + 1)), (x = v[p] + ca);
              if (x < b) (v[q] = x), (b = v[q]), (d[q] = d[p] + a);
              (p = q - s * (GW - 1)), (x = v[p] + ca);
              if (x < b) (v[q] = x), (d[q] = d[p] + a);
            }
      };
      tight.fill(0);
      go(up, off, climb), go(down, far, () => (smooth ? 0.48 : 0.6));
      for (let q = GW + 1; q < N - GW - 1; q++) {
        if (source[q] || want[q] <= 0.01 || near[q] > ISLAND || fixed(q)) continue;
        const e = dist[q], soft = 0.7 * Math.min(1, e / 2), g = held ? held(q) : 0, fade = 1 - ease((e - 16) / 10);
        if (!fade) continue;
        let U = Math.max(up[q] - soft, Math.min(up[q], near[q])), L = -down[q] + soft, v = want[q];
        // (High up the shoulder stays about level with the road, or the driver would see none of it.)
        if (L - U > 12 && far[q] + off[q] > 24) L += (0.34 + 0.3 * noise(xOf(q) + 510, zOf(q))) * Math.min(far[q], 12);
        if (g) U += g * 30 * ease((e - 4) / 2);
        if (back[q] < 26) U = Math.max(U, back[q] < 7 ? cap[q] : 0, keep[q], floor[q]);
        if (L > U + 0.5) {
          // (A narrow shoulder where the two are close together, a ledge half way where there is room for one.)
          // (Both measured from where the two heights come from: the nearest road may be the high one itself.)
          const wide = far[q] + off[q], tall = L - U > 12 && wide > 24,
            s = tall ? 6 + 6 * ease((noise(xOf(q) * 0.55 + 700, zOf(q) * 0.55) - 0.25) * 2) : clamp((wide - 4) / 2, 1, 3.2), m = (L - U) / Math.max(1, wide - s);
          v = far[q] < s ? L :
            // A road high up on a mountain: its flank goes down in rock and turf as steep as the room asks, no sheer wall.
            far[q] < 22 && L - U > 12 && m < 2.6 ? Math.max(U, L - (far[q] - s) * Math.max(m, 0.9 + 1.1 * noise(xOf(q) * 0.7 + 300, zOf(q) * 0.7))) : wide > s + 7 && L - U > 6 && far[q] < s + 4 && off[q] > 3 ? U + Math.round(0.5 * (L - U)) : U;
          tight[q] = 1;
        }
        else v = clamp(v, L, U);
        // Behind a wall with other road near by the hill comes down from the lip all the way to that road's bank, and does not
        // stand there as a block: as steep as it must be, a face only where even that is too little.
        if (back[q] < 26 && !g && smooth) {
          const drop = backLip[q] - Math.max(0, near[q]) - 1, m = drop / Math.max(1, back[q] + e - 4);
          if (drop > 4 && m > 0.5 && m < 2.6) {
            const r = Math.max(up[q] - soft, backLip[q] - Math.max(0, back[q] - 2.2) * m);
            if (r < v) (v = r), (keep[q] = Math.min(keep[q], r)), (floor[q] = Math.min(floor[q], r));
          }
        }
        // On the rising side the bank begins at the road's edge, as steep as it may be there.
        if (bank[q] > 0 && !g && !tight[q]) v = Math.max(v, U - 0.35 * soft - 12 * (1 - ease(bank[q] * 1.6)));
        want[q] += (v - want[q]) * fade;
      }
      terraces(want, source, fixed, held);
      if (smooth) for (let q = 0; q < N; q++) if (keep[q] > want[q] && back[q] > 2.5 && !source[q]) keep[q] = want[q]; // (or it would be raised to that again)
      face.fill(0);
      for (let q = 3 * GW + 3; q < N - 3 * GW - 3; q++) {
        if (source[q]) continue;
        let g = 0;
        for (const e of [1, GW]) if (!road[q + 2 * e] && !road[q - 2 * e]) g = Math.max(g, Math.abs(want[q + 2 * e] - want[q - 2 * e]) / 4);
        if (g > 0.62) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) face[q + a + b * GW] = 1;
      }
    }
    // Where the land beside the road is steeper than a slope can be it goes up in terraces: a face about as high as a man on a
    // horse, a ledge that rises on a little and is wide enough for a tree, the next face. They follow the hill's contours,
    // run out and begin again.
    const terrace = new Uint8Array(N); // 1 where it is so
    function terraces(want, source, fixed, held) {
      terrace.fill(0);
      const was = want.slice(), g = new Float32Array(N);
      for (let q = 3 * GW + 3; q < N - 3 * GW - 3; q++) {
        if (source[q] || want[q] <= 0.01) continue;
        const d = (e) => { const a = source[q + 3 * e] && was[q + 3 * e] <= 0.01 ? q : q + 3 * e, b = source[q - 3 * e] && was[q - 3 * e] <= 0.01 ? q : q - 3 * e; return a == b ? 0 : (was[a] - was[b]) / ((a - b) / e); };
        g[q] = Math.hypot(d(1), d(GW));
      }
      // (The steepness round about, so that a ledge keeps its height along the hill.)
      const R = 4, mean = new Float32Array(N), t = new Float32Array(N);
      for (const [src, to, e] of [[g, t, 1], [t, mean, GW]])
        for (let q = R * GW + R; q < N - R * GW - R; q++) { let v = 0; for (let a = -R; a <= R; a++) v += src[q + a * e]; to[q] = v / (2 * R + 1); }
      for (let q = 3 * GW + 3; q < N - 3 * GW - 3; q++) {
        if (source[q] || want[q] <= 0.01 || near[q] > ISLAND || fixed(q) || (held && held(q)) || dist[q] < 2.5) continue;
        const k = ease((mean[q] - 0.66) / 0.3) * (1 - ease((dist[q] - 24) / 10));
        if (k < 0.05) continue;
        const x = xOf(q), z = zOf(q), s = STEP * (mean[q] > 1.7 ? 1.6 : 1), n = Math.max(0, near[q]) + 1.2 - s * noise(x * 0.55 + 300, z * 0.55 + 70),
          f = (was[q] - n) / s, i = Math.floor(f), u = f - i, wide = clamp(s / Math.max(0.7, mean[q]), 2, 7), tilt = Math.min(0.42, (0.3 * wide) / s),
          v = n + s * (i + (u < 0.72 ? (tilt * u) / 0.72 : tilt + (1 - tilt) * ease((u - 0.72) / 0.1)));
        want[q] += (clamp(v, was[q] - 0.75 * s, was[q] + 0.4 * s) - want[q]) * k;
        if (k > 0.5) terrace[q] = 1;
      }
    }
    const STEP = 4.2;
    // The smoothest surface through all that is fixed, drawn towards the wanted shape where there is room for it.
    const BANK = smooth ? [0.32, 0.2] : [0.4, 0.35]; // layers a tile, at least and how much more
    function relax(h, land, goal, weight, turns, pad) {
      const over = 1.55, list = [[], []]; // (the columns there are, those of each colour of a chessboard)
      for (let odd = 0; odd < 2; odd++) for (let j = 1; j < GH - 1; j++) for (let i = 1 + ((j + odd) & 1); i < GW - 1; i += 2) if (land[j * GW + i]) list[odd].push(j * GW + i);
      const both = list.map((l) => Int32Array.from(l));
      for (let n = 0; n < turns; n++)
        for (const own of both)
            for (let u = 0; u < own.length; u++) {
              const q = own[u];
              let sum = 0, k = 0;
              for (let s = 0; s < 4; s++) {
                const p = s < 2 ? (s ? q - 1 : q + 1) : s < 3 ? q + GW : q - GW;
                if (land[p]) (sum += h[p]), k++;
                else if (pad && pad(p)) (sum += 2 * h[p]), (k += 2);
                else if (road[p]) {
                  const v = road[p] == 2 ? (back[q] < 1.5 ? lip[p] : deck[p]) : deck[p];
                  if (v <= ISLAND + 14) (sum += 3 * v), (k += 3);
                }
              }
              const w = weight[q] * 4;
              if (!k && !w) continue;
              h[q] += over * ((sum + w * goal[q]) / (k + w) - h[q]);
            }
    }
    function steepness(want) {
      for (let q = 3 * GW + 3; q < N - 3 * GW - 3; q++) {
        if (road[q]) continue;
        const a = road[q + 2] || road[q - 2] ? 0 : Math.abs(want[q + 2] - want[q - 2]) / 4, b = road[q + 2 * GW] || road[q - 2 * GW] ? 0 : Math.abs(want[q + 2 * GW] - want[q - 2 * GW]) / 4;
        steep[q] = Math.max(smooth ? 0.9 * (1 - ease((dist[q] - 9) / 9)) : 0.85 * bank[q] * (dist[q] < 12 ? 1 : 0), ease((Math.hypot(a, b) - 0.62) / 0.35), terrace[q]);
      }
    }
    // Where the ground falls from a wall to a lower road close by there is no room for a slope: rock with a ledge half way up,
    // now and then two, and not one sheer block.
    function ledges(want) {
      const was = want.slice();
      for (let q = 3 * GW; q < N - 3 * GW; q++) {
        if (road[q] || back[q] < 3 || back[q] > 24 || dist[q] > 14 || near[q] > ISLAND) continue;
        const n = near[q], L = backLip[q], tall = L - n;
        if (tall < 5 || was[q] >= L - 0.6) continue;
        let g = 0;
        for (const e of nb) if (!road[q + e]) g = Math.max(g, Math.abs(was[q + e] - was[q]));
        if (g < 0.8) continue;
        const x = xOf(q), z = zOf(q), t = (was[q] - n) / tall + 0.22 * (noise(x * 1.9 + 7, z * 1.9) - 0.5), a = 0.34 + 0.24 * noise(x * 0.5, z * 0.5 + 60);
        want[q] = t < 0.16 ? Math.min(was[q], n + 0.45 * dist[q]) : t < 0.72 ? n + tall * a : L - 0.4;
        want[q] = Math.min(want[q], Math.max(was[q] + 3, 0));
        if (back[q] > 3) keep[q] = Math.min(keep[q], want[q]), (floor[q] = Math.min(floor[q], want[q]));
      }
    }
    // Buildings, water and banks have changed the land since: behind a wall it still comes up to the lip.
    function mend(want, fixed, held) {
      limits();
      for (let q = GW; q < N - GW; q++) if (!road[q] && back[q] < 26 && !fixed(q)) want[q] = Math.max(want[q], floor[q], keep[q]);
      for (let q = 0; q < N; q++) if (road[q] || fixed(q)) keep[q] = -1; else if (back[q] < 26) keep[q] = Math.max(keep[q], floor[q]);
      // Once more the smoothest land through it all, with what was built on it as fixed as the road is.
      const land = new Uint8Array(N), goal = want.slice(), weight = new Float32Array(N);
      for (let q = GW + 1; q < N - GW - 1; q++) if (!road[q] && !fixed(q) && want[q] > 0.5) (land[q] = 1), (weight[q] = 0.02 + 0.5 * ease((dist[q] - 2) / 12) + (keep[q] > 0 ? 0.3 : 0));
      for (let q = 0; q < N; q++) if (land[q] && steep[q] > 0.3 && back[q] < 24) weight[q] = 3;
      relax(want, land, goal, weight, 70, (q) => fixed(q) === 1);
      for (let q = 0; q < N; q++) if (land[q]) want[q] = Math.max(0.6, keep[q], Math.min(want[q], cap[q]));
      seat(want, fixed, held);
      // Along a very long road blocky hills further out go up in few high steps: gentle slopes in steps of one layer take twice the blocks.
      if (!smooth && T.roadCols.size > 8000)
        for (let q = 0; q < N; q++) {
          if (!land[q] || dist[q] < 9 || back[q] < 5 || want[q] < 3) continue;
          const s = 7, p = 3 * noise(xOf(q) * 0.2, zOf(q) * 0.2 + 50);
          want[q] = Math.min(cap[q], Math.max(1, p + s * Math.round((want[q] - p) / s)));
        }
      steepness(want);
    }
    // How high level ground may be built beside the road.
    const padTop = (q) => {
      if (road[q] || near[q] > ISLAND || dist[q] > 12 + (back[q] < 26 ? 14 : 0)) return 1e6;
      const v = near[q] + Math.max(1, Math.round((dist[q] - 1) * 0.5));
      return back[q] < 26 ? Math.max(v, Math.round(keep[q])) : v; // (behind a wall it stands on the hill, at the lip)
    };
    const most = heap.reduce((a, q) => Math.max(a, backLip[q]), 0);
    // ---- the seats ----
    // What each side of the road does at sample i of the route: 1 rises, -1 falls away. bend: the bend it is in, k: the stretch's
    // turn in KINDS, place: the area of the journey.
    const seats = new Array(S.length).fill('level');
    function side(i, right, bend, k, place) {
      const swap = right ^ (k & 1),
        name = place?.name ?? '';
      let v = KINDS[k][right],
        seat = v > 0 && KINDS[k][1 - right] > 0 ? 'cutting' : 'shelf';
      if (place?.home) (v = swap ? 0.3 : -0.1), (seat = place.wet ? 'quay' : 'street');
      else if (name == 'castle') (v = swap ? -0.9 : 1), (seat = 'castle hill');
      else if (place?.wet) (v = swap ? -1 : 0.8), (seat = 'shore');
      if (bend) v = bend.left == (right == 1) ? Math.max(place?.home ? 0.5 : 0.85, v) : Math.min(-0.3, v);
      if (S[i].air) seat = 'jump';
      seats[i] = seat;
      return v;
    }
    // More decided than the mean of the stretches round a column: a side goes up or it goes down.
    const decide = (lift) => {
      for (let q = 0; q < N; q++) lift[q] = clamp(1.5 * lift[q] - 0.12, -1, 1);
    };
    // How much of the land is left t tiles past the beginning of its outer edge: it slopes down to the floor.
    // (Along a very long road of whole blocks the edge is steeper: gentle slopes in steps take twice the blocks.)
    const rim = !smooth && T.roadCols.size > 8000 ? (t) => 1 - ease((t + 1) / 4) : (t) => 1 - ease((t + 11) / 17);

    // ---- slopes beside slopes ----
    // Beside road that climbs lies the block of the same shape as under it, so that the ground goes with the road tile by tile.
    // can(q, foot): may the land there be laid so, on whole layers up to foot? put(part, cells, foot, long): columns with their height.
    const LEN = { BlockSlopeUp: 4, BlockSlopeDown: 4, BlockSlopedUp: 4, BlockSlopeUpLong: 8, BlockSlopeDownLong: 8 },
      TOP = { BlockSlopeUp: (u) => (u * u) / 16, BlockSlopedUp: (u) => u / 2, BlockSlopeUpLong: (u) => (u * u) / 32, BlockSlopeDown: (u) => 1 - ((4 - u) * (4 - u)) / 16, BlockSlopeDownLong: (u) => 2 - ((8 - u) * (8 - u)) / 32 };
    function beside(color, can, put) {
      const S0 = root.TM_AUTODECO.stock,
        name = new Map(Object.keys(LEN).map((n) => [S0[n], n])),
        RISE = [[0, -1], [-1, 0], [0, 1], [1, 0]];
      let laid = 0;
      for (const i of new Set(T.road.values())) {
        const p = T.parts[i];
        if (p.axis || p.rot % 1 || p.x % 1 || p.y % 1 || p.z % 1) continue;
        for (const [id, dx, dy, dz, turn] of root.TM_AUTODECO.twins[p.id] ?? []) {
          const n = name.get(id);
          if (!n) continue;
          const b = turnPart({ id, x: p.x + dx, y: p.y + dy, z: p.z + dz, rot: turn, axis: 0, color }, p.rot || 0, p.x, p.z);
          for (const g of [4, -4]) {
            const [ax, az] = RISE[b.rot].map((v) => v * (/Down/.test(n) ? -1 : 1)),
              part = { ...b, x: b.x + (az ? g : 0), z: b.z + (ax ? g : 0) },
              cells = [];
            let ok = b.y >= 0;
            for (let u = 0; u < LEN[n] && ok; u++)
              for (let e = -2; e < 2 && ok; e++) {
                const x = Math.floor(part.x + ax * (u - 1.5) + Math.abs(az) * (e + 0.5)),
                  z = Math.floor(part.z + az * (u - 1.5) + Math.abs(ax) * (e + 0.5)),
                  q = at(x, z),
                  y = b.y + TOP[n](u + 0.5);
                ok = q >= 0 && inside(x, z) && can(q, b.y);
                for (let l = b.y; l < b.y + Math.ceil(TOP[n](u + 1) - 1e-6) && ok; l++) {
                  const k = K(x, l, z);
                  ok = !T.occ.has(k) && !driven.has(k) && !flown.has(k) && !loose.has(k) && !faces.has(k) && !sight.has(k);
                }
                // (Other road beside it lies as high as the slope or higher, or the slope would stand in its way.)
                if (ok) for (const e8 of nb) if (road[q + e8] && y > deck[q + e8] + 0.6) ok = false;
                cells.push([q, y, u, e]);
              }
            if (ok && put(part, cells, b.y) !== false) laid++;
          }
        }
      }
      return laid;
    }

    // ---- what is left of the walls ----
    // Every side of a wall nobody drives on, told by the wall ten tiles to both sides of it.
    const sides = [];
    {
      const all = new Map(),
        runs = new Map(); // column -> its stretches of wall [foot, lip]
      for (const [x, y, z] of T.roadTiles) all.has(K2(x, z)) ? all.get(K2(x, z)).push(y) : all.set(K2(x, z), [y]);
      for (const [k, ys] of all) {
        ys.sort((a, b) => a - b);
        for (let i = 0; i < ys.length; ) {
          let j = i;
          while (j + 1 < ys.length && ys[j + 1] <= ys[j] + 1) j++;
          if (ys[j] - ys[i] >= 2) runs.has(k) ? runs.get(k).push([ys[i], ys[j] + 1]) : runs.set(k, [[ys[i], ys[j] + 1]]);
          i = j + 1;
        }
      }
      const has = (x, z, y0, y1) => (all.get(K2(x, z)) ?? []).some((y) => y >= y0 && y < y1),
        run = (x, z, lo, hi) => (runs.get(K2(x, z)) ?? []).find((r) => r[0] < hi && r[1] > lo),
        way = new Map();
      for (const p of S) way.set(K2(Math.floor(p.x), Math.floor(p.z)), p.y);
      // Is the wall at (x, z) driven on from the side away from (dx, dz)?
      const drivenFrom = (x, z, dx, dz, [lo, hi]) => {
        for (let n = 1; n <= 9; n++) {
          const X = x - dx * n,
            Z = z - dz * n;
          if (has(X, Z, lo - 2, lo + 2) && !(n < 2 && run(X, Z, lo, hi)?.[0] <= lo + 1)) return 1;
          if (way.has(K2(X, Z)) && Math.abs(way.get(K2(X, Z)) - lo) < hi - lo + 4) return 1;
        }
        return 0;
      };
      for (const [k, list] of runs)
        for (const r of list) {
          const [lo, hi] = r,
            [x, z] = unK2(k);
          for (const [dx, dz] of DIRS) {
            if (has(x + dx, z + dz, lo - 1, hi + 1)) continue;
            let votes = 0;
            for (const g of [1, -1])
              for (let a = g > 0 ? 0 : 1; a <= 10; a++) {
                const X = x + (dz ? a * g : 0),
                  Z = z + (dx ? a * g : 0),
                  e = run(X, Z, lo, hi);
                if (!e) break;
                votes += drivenFrom(X, Z, dx, dz, e) - drivenFrom(X, Z, -dx, -dz, e);
              }
            // (The two sides of a tube without a floor: another wall across, and none on this side.)
            const across = (g) => {
              for (let n = 2; n <= 13; n++) if (Math.abs((run(x + dx * n * g, z + dz * n * g, lo, hi)?.[0] ?? 1e9) - lo) <= 2) return true;
              return false;
            };
            if (votes < 0 || (!votes && !(across(-1) && !across(1)))) continue;
            if ([1, 2].some((n) => has(x + dx * n, z + dz * n, lo - 2, lo + 2))) continue;
            sides.push({ x, z, dx, dz, foot: lo, lip: hi });
          }
        }
    }
    // After the ground is laid: blocks on edge against all that still shows of a wall's outside, with buttresses that stand out
    // from them at uneven heights, so that it is a built wall or broken rock and no plain sheet. solid(x, y, z): is ground there?
    // colour(x, z): of the rock or the masonry there. free(k): may something stand out there?
    function finish({ solid, free, colour, ground, add, laid }) {
      const done = new Set(),
        parts = [];
      const lane = (x, y, z) => {
        for (const [i, e] of [0, ...nb].entries()) {
          const q = at(x, z) + e;
          // (Beside a deck from one layer under it, or a car that slides along the wall catches on a block's edge.)
          if (at(x, z) >= 0 && (lanes.get(q) ?? []).some((r) => y > r - (i ? 2 : 1) && y <= r + 3)) return true;
        }
        return false;
      };
      // Where the car goes with all its width, a little wider than what is known as driven.
      const way = new Set();
      for (const p of S) for (const [a, b] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) for (const h of [0.3, 1.3]) way.add(K(Math.floor(p.x + a), Math.floor(p.y + h), Math.floor(p.z + b)));
      const shut = (x, y, z) => {
        if (way.has(K(x, y, z))) return true;
        const k = K(x, y, z),
          q = at(x, z);
        return y < 0 || !inside(x, z) || q < 0 || T.occ.has(k) || driven.has(k) || flown.has(k) || loose.has(k) || open.has(k) || faces.has(k) || lane(x, y, z);
      };
      const key = (x, z, w) => x + ',' + z + ',' + w.dx + ',' + w.dz,
        by = new Map();
      for (const w of sides) by.has(key(w.x, w.z, w)) ? by.get(key(w.x, w.z, w)).push(w) : by.set(key(w.x, w.z, w), [w]);
      const bare = (w, y) => !done.has(K(w.x + w.dx, y, w.z + w.dz)) && !solid(w.x + w.dx, y, w.z + w.dz) && !shut(w.x + w.dx, y, w.z + w.dz);
      const edge = (w, a, y) => {
        const X = w.x + w.dx,
          Z = w.z + w.dz,
          axis = w.dx > 0 ? 2 : w.dx < 0 ? 3 : w.dz > 0 ? 4 : 5; // as the land's own blocks on edge face
        return o('Block', w.dz ? X + a + 2 : axis == 2 ? X : X + 1, y + 2, w.dx ? Z + a + 2 : axis == 4 ? Z : Z + 1, 0, axis, colour(X, Z));
      };
      const faced = [];
      // How long the wall goes on along w at that height: a short bit is left as it is.
      const long = (w, y) => {
        let n = 1;
        for (const g of [1, -1]) for (let a = 1; a < 8 && by.get(key(w.x + (w.dz ? a * g : 0), w.z + (w.dx ? a * g : 0), w))?.some((e) => y >= e.foot && y < e.lip); a++) n++;
        return n >= 8;
      };
      // From the ground up: a piece rests on the ground, on another or on the road's own parts, and never hangs on the wall.
      const rests = (x, y, z) => y <= 0 || done.has(K(x, y - 1, z)) || solid(x, y - 1, z) || T.occ.has(K(x, y - 1, z));
      for (const w of sides.slice().sort((a, b) => a.foot - b.foot))
        for (let y = Math.max(0, w.foot - 1); y < w.lip; y++) {
          if (!bare(w, y) || !long(w, y)) continue;
          // The place for the block, 4 long and 4 high, that covers most and only stands where it may.
          let best = null,
            most = 0;
          for (let b = Math.min(0, w.lip - 4 - y); b >= -3; b--)
            for (let a = -3; a <= 0; a++) {
              let m = 0,
                under = 0,
                ok = y + b >= 0;
              for (let u = 0; u < 4 && ok; u++) if (rests(w.x + w.dx + (w.dz ? a + u : 0), y + b, w.z + w.dz + (w.dx ? a + u : 0))) under++;
              ok &&= under >= 2;
              for (let u = 0; u < 4 && ok; u++)
                for (let v = 0; v < 4 && ok; v++) {
                  const x = w.x + w.dx + (w.dz ? a + u : 0),
                    z = w.z + w.dz + (w.dx ? a + u : 0),
                    l = y + b + v,
                    e = by.get(key(x - w.dx, z - w.dz, w))?.find((e) => l >= e.foot - 1 && l < e.lip);
                  if (shut(x, l, z) && !solid(x, l, z)) ok = false;
                  else if (T.occ.has(K(x, l, z)) || driven.has(K(x, l, z)) || lane(x, l, z)) ok = false;
                  else if (!e && !solid(x, l, z)) ok = false; // (nothing sticks out past the wall's end)
                  else if (e && bare(e, l)) m++;
                }
              if (ok && m > most) (most = m), (best = [a, b]);
            }
          if (!best) continue;
          const p = edge(w, best[0], y + best[1]);
          parts.push(p), faced.push([p, w, best[0], y + best[1]]);
          for (const t of worldTiles(p)) done.add(K(...t));
        }
      // The buttresses: a tile further out, one every seven to ten tiles, from the ground up to half the wall or nearly its lip.
      const piers = [];
      for (const [p, w, a, y] of faced.sort((p, q) => p[0].axis - q[0].axis || p[0].x - q[0].x || p[0].z - q[0].z || q[3] - p[3])) {
        const dice = noise(p.x * 3.1 + 17, p.z * 3.1),
          far = 7 + 4 * dice;
        if (piers.some((q) => q.axis == p.axis && Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < far && Math.abs(q.y - p.y) < 12)) continue;
        const stack = [];
        for (let l = y - 1 - Math.round(3 * dice); l > -4; l -= 4) {
          const b = { ...edge(w, a, Math.max(0, l)) };
          (b.x += w.dx), (b.z += w.dz);
          const ts = worldTiles(b);
          if (!ts.every(([x, m, z]) => !shut(x, m, z) && (free(K(x, m, z)) || solid(x, m, z)) && !done.has(K(x, m, z)))) break;
          stack.push(b);
          if (ts.some(([x, m, z]) => solid(x, m, z))) {
            piers.push(p), parts.push(...stack);
            for (const e of stack) for (const t of worldTiles(e)) done.add(K(...t));
            break;
          }
        }
      }
      add(parts);
      relief({ solid, free, ground, rock: colour, add, shut, done });
      if (detail.relief) even(laid(), ground(), colour(), solid);
      return parts.length;
    }
    // Grass and rock in one plane over each other would flicker: one of the two takes the other's colour, the smaller one first.
    // But a wall of rock stays rock: turf on edge in its plane turns to rock, and so does flat turf whose top hardly shows; where
    // the top does show, the plate of the wall moves up off it, if no gap opens and nothing sticks out. Else a whole wall
    // stood green for one tile of grass in its foot.
    function even(parts, ground, rock, solid) {
      const full = new Map(),
        lay = (p, n) => {
          for (const t of worldTiles(p)) {
            const k = K(...t);
            full.set(k, (full.get(k) ?? 0) + n);
          }
        },
        there = (x, y, z) => full.get(K(x, y, z)) > 0 || solid(x, y, z);
      for (const p of parts) lay(p, 1);
      const topShows = (p) => {
        const ts = worldTiles(p),
          up = Math.max(...ts.map((t) => t[1])),
          tops = ts.filter((t) => t[1] == up);
        return tops.filter(([x, y, z]) => !there(x, y + 1, z)).length / tops.length;
      };
      const lift = (p, over) => {
        const old = { ...p },
          up = Math.max(...worldTiles(over).map((t) => t[1])) + 1 - Math.min(...worldTiles(p).map((t) => t[1]));
        if (up < 1 || up > 3) return false;
        const was = worldTiles(old),
          now = worldTiles({ ...p, y: p.y + up });
        if (!now.every((t) => there(...t))) return false;
        lay(old, -1);
        // What it leaves must be closed by another part that stands there.
        const ok = was.every((t) => now.some((e) => e[0] == t[0] && e[1] == t[1] && e[2] == t[2]) || full.get(K(...t)) > 0);
        if (ok) (p.y += up), (meet = null);
        lay(p, 1);
        return ok;
      };
      const S0 = root.TM_AUTODECO.stock,
        size = (p) => (p.id == S0.HalfBlock ? 0 : p.axis ? 1 : p.id == S0.Block ? 3 : 2),
        done = new Set();
      let meet = null; // (which faces meet stays the same until one is moved)
      for (let n = 0; n < 4; n++) {
        const list = (meet ??= root.TM.autodecoBuilds.meeting(parts))();
        for (const { parts: [a, b] } of list) {
          if (a.color == b.color) continue;
          const wall = [a, b].find((p) => p.axis && p.color == rock && p.id == S0.Block),
            turf = wall && (wall == a ? b : a);
          if (turf && turf.color == ground && !done.has(turf)) {
            if (turf.axis || topShows(turf) <= 0.34) {
              (turf.color = rock), done.add(turf), done.add(wall);
              continue;
            }
            if (!done.has(wall) && lift(wall, turf)) {
              done.add(wall);
              continue;
            }
            if (topShows(turf) <= 0.7) {
              (turf.color = rock), done.add(turf), done.add(wall);
              continue;
            }
          }
          const [p, q] = (size(a) <= size(b) && !done.has(a)) || done.has(b) ? [a, b] : [b, a];
          if (done.has(p)) continue;
          (p.color = q.color), done.add(p), done.add(q);
        }
        if (!list.length) break;
      }
      root.TM.autodecoBlend.stats.even = done.size;
    }
    // High plain faces near the road are broken up: ledges with a cap of earth on them stand out from the rock, a low deep one
    // here, a higher narrow one there and none in between, so that a face goes up in steps on which something can grow.
    const ledges1 = [];
    function relief({ solid, free, ground, rock, add, shut, done }) {
      const parts = [];
      const clear = (x, y, z) => !shut(x, y, z) && free(K(x, y, z)) && !done.has(K(x, y, z)) && !solid(x, y, z);
      for (const [dx, dz, axis] of [[1, 0, 2], [-1, 0, 3], [0, 1, 4], [0, -1, 5]]) {
        // The face over the column (x, z) in front of it: from its foot to its top, or null.
        const see = (x, z) => {
          const p = at(x, z);
          if (p < GW || p >= N - GW || road[p] || dist[p] < 2 || dist[p] >= detail.relief) return null;
          let g = 0;
          while (g < 24 && solid(x, g, z)) g++;
          let t = g;
          while (t < g + 20 && solid(x - dx, t, z - dz)) t++;
          return t - g >= 6 ? [g, t] : null; // (lower ones are earth, and in terraces already)
        };
        const lines = dx ? GW : GH, len = dx ? GH : GW;
        for (let l = 6; l < lines - 6; l++)
          for (let s = 4; s < len - 8; s++) {
            const cell = (a, out = 0) => (dx ? [GX + l + dx * out, GZ + s + a] : [GX + s + a, GZ + l + dz * out]);
            if (!see(...cell(0))) continue;
            const f = [0, 1, 2, 3].map((a) => see(...cell(a)));
            if (f.some((v) => !v)) continue;
            const g = Math.min(...f.map((v) => v[0])), g1 = Math.max(...f.map((v) => v[0])), t = Math.min(...f.map((v) => v[1])), tall = t - g1;
            if (tall < 5) continue;
            // (Ledges run on for some way at one height.)
            const [x, z] = cell(0), n = noise(x * 0.9 + 40 + 13 * axis, z * 0.9 + 900), m = noise(x * 0.7 + 600, z * 0.7 + 31 * axis), even = (h) => 2 * Math.round(h / 2);
            // One stands out by out tiles, up to layer h (its cap is the last one).
            const stand = (out, h) => {
              const set = [];
              const [cx, cz] = cell(0, out - 1), X = dx ? cx + (dx > 0 ? -1 : 2) : cx + 2, Z = dz ? cz + (dz > 0 ? -1 : 2) : cz + 2;
              const cap = o('Block', X, h - 1, Z, 0, 0, ground(cx, cz));
              for (const [a, y, b] of worldTiles(cap)) {
                const k = dx ? (a - (x - dx)) * dx : (b - (z - dz)) * dz; // tiles in front of the face
                if (k > 0 ? !clear(a, y, b) : !solid(a, y, b)) return null;
              }
              set.push(cap);
              for (let y = h - 5; y > g - 4; y -= 4) {
                const y0 = Math.max(0, y);
                for (let a = 0; a < 4; a++) for (let v = y0; v < Math.min(h - 1, y0 + 4); v++) {
                  const [bx, bz] = cell(a, out - 1);
                  if (!clear(bx, v, bz) && !solid(bx, v, bz)) return null;
                }
                const [bx, bz] = cell(0, out - 1);
                set.push(o('Block', dz ? bx + 2 : axis == 2 ? bx : bx + 1, y0 + 2, dx ? bz + 2 : axis == 4 ? bz : bz + 1, 0, axis, rock(bx, bz)));
              }
              return set;
            };
            let got = 0;
            const hs = [];
            if (n > 0.36) hs.push([1, even(g1 + tall * (0.5 + 0.35 * m))]);
            if (n < 0.62 || n > 0.8) hs.push([n > 0.36 ? 2 : 1, Math.max(g1 + 2, even(g1 + tall * (0.2 + 0.25 * m)))]);
            for (const [out, h] of hs) {
              const set = stand(out, h);
              if (!set) continue;
              got++;
              parts.push(...set);
              for (let a = 0; a < 4; a++) ledges1.push([...cell(a, out - 1), h]);
              for (const p of set) for (const c of worldTiles(p)) done.add(K(...c));
            }
            s += 3;
          }
      }
      add(parts);
      root.TM.autodecoBlend.stats.relief = parts.length;
    }

    // ---- cliffs and walls ----
    // High plain faces near the road become a made place. Where road lies on top of one it is a retaining wall: piers that stand out,
    // round arches between them under a string course, and stones that show in the wall. Any other face is rock: masses of uneven
    // width stand before it with bays between them, low deep ones and high narrow ones, each with a ledge of turf.
    // The parts reach only as far out as there is room: with one tile the masses are one plate thick. In the free tile beside a deck
    // nothing sticks out from one layer under it to three above it, and higher up at most a quarter of a tile.
    // laid: all parts so far. ok(x, y, z): may ground lie there? soil(p): is this part ground or rock of the land? busy(k): does
    // anything stand in the tile? under(x, y, z): is it inside the hill? plant(kind, x, z): sets one of the map's plants there.
    // Returns how many faces were dressed.
    function crags({ laid, built, ok, soil, busy, under, add, ground, rock, plant, most = Math.round(laid.length * detail.share) }) {
      const reach = detail.crags;
      if (!reach) return 0;
      const { KeyMap } = root.TM.autodecoKeys ?? { KeyMap: Map },
        S0 = root.TM_AUTODECO.stock,
        full = new KeyMap(), // tile -> colour, whole blocks of the land
        loam = new KeyMap(), // the same for its slopes and halves
        made = new KeyMap(), // and for the whole blocks of what was built (gates, piers), where these are of rock
        whole = (p) => p.id == S0.Block && p.x % 1 == 0 && p.y % 1 == 0 && p.z % 1 == 0 && p.rot % 1 == 0;
      // tm_autodeco.js matches the colours of the ground at the end. That is done here first: stones of rock on a wall that turns to
      // turf afterwards would look like holes in it.
      const settle = () => T.parts && ground() != rock() && root.TM.autodecoLand?.settle?.(laid, T.parts, ground(), rock());
      settle();
      // (0: parts of two colours share the tile, so nobody knows which one shows.)
      const mark = (map, k, c) => map.set(k, (map.get(k) ?? c) == c ? c : 0);
      const read = () => {
        full.clear(), loam.clear();
        for (const p of laid) if (soil(p)) for (const t of worldTiles(p)) mark(whole(p) ? full : loam, K(...t), p.color);
      };
      read();
      for (const p of built?.() ?? []) if (whole(p) && soil(p)) for (const t of worldTiles(p)) mark(made, K(...t), p.color);
      const own = new KeyMap(), // the tiles of what is added here
        films = new KeyMap(), // tile -> colour of the thin things in it
        // Rock may go through earth, over nothing the car needs and into nothing that was built.
        may = (x, y, z) => {
          if (y < 0 || !inside(x, z)) return false;
          const k = K(x, y, z);
          if (T.occ.has(k)) return false;
          return full.has(k) || loam.has(k) || own.has(k) || under(x, y, z) || (!corridor.has(k) && ok(x, y, z) && !busy(k) && !besideDeck(x, y, z));
        },
        // Over (or right under) the free tile beside a deck?
        besideDeck = (x, y, z) => { const k = K(x, y, z); for (let i = -1; i <= 24 && i <= y; i++) if (corridor.has(k - i)) return true; return false; },
        air = (x, y, z) => { const k = K(x, y, z); return !full.has(k) && !loam.has(k) && !own.has(k) && !T.occ.has(k) && !under(x, y, z) && !busy(k); },
        colourAt = (k) => own.get(k) ?? full.get(k) ?? loam.get(k);
      // A bank as steep as a wall is no turf: high green faces turn to rock, with the turf on top of them as it is.
      const turned = steepRock();
      if (turned) settle(), read();
      function steepRock() {
        const at1 = new KeyMap(), list = [], near5 = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
        for (const p of laid) {
          if (p.id >= 1000 || !soil(p)) continue;
          const [x, , z] = [Math.floor(p.x), 0, Math.floor(p.z)], q = at(x, z);
          if (q < 0 || dist[q] > reach + 6) continue;
          for (const t of worldTiles(p)) { const k = K(...t); at1.has(k) ? at1.get(k).push(p) : at1.set(k, [p]); }
          if (dist[q] <= reach && p.axis > 1 && p.color == ground(x, z) && p.color != rock(x, z)) list.push(p);
        }
        // A plate that reaches up into the turf on top of the wall would have to be turf from top to bottom, or two colours lie in
        // one plane: it ends a layer lower, where the ground behind it goes on as deep.
        for (const p of list) {
          if (!whole(p)) continue;
          const ts = worldTiles(p), y1 = Math.max(...ts.map((t) => t[1])), y0 = Math.min(...ts.map((t) => t[1]));
          if (y0 < 1 || !ts.every(([x, y, z]) => (y < y1 || at1.get(K(x, y, z)).some((e) => e != p && whole(e) && e.axis < 2 && e.color == p.color)) && (y > y0 || full.has(K(x, y - 1, z))))) continue;
          for (const [x, y, z] of ts) { const l = at1.get(K(x, y, z)); if (y == y1) l.splice(l.indexOf(p), 1); if (y == y0) at1.has(K(x, y - 1, z)) ? at1.get(K(x, y - 1, z)).push(p) : at1.set(K(x, y - 1, z), [p]); }
          p.y--;
        }
        const gap = (x, y, z) => { const k = K(x, y, z); return !T.occ.has(k) && !at1.get(k)?.some(whole); }, // (A slope does not cover all of what is beside it.)
          // (As settle sees it: what lies against the track's own tiles counts as open there.)
          shown = (x, y, z) => near5.some(([a, b, e]) => !at1.get(K(x + a, y + b, z + e))?.some(whole)),
          topShown = (p) => { const ts = worldTiles(p), up = Math.max(...ts.map((t) => t[1])), tops = ts.filter((t) => t[1] == up); return tops.filter(([x, y, z]) => gap(x, y + 1, z)).length / tops.length; },
          state = new Map(); // part -> true turns to rock, false stays
        let n = 0;
        for (const p0 of list) {
          if (state.has(p0)) continue;
          // All green parts that show in the same places turn together, or none.
          const group = new Set([p0]);
          let fine = true, high = 0, crown = 0;
          for (const p of group) {
            const ys = new Set();
            for (const [x, y, z] of worldTiles(p)) {
              if (DIRS.some(([a, e]) => air(x + a, y, z + e))) ys.add(y);
              if (!shown(x, y, z)) continue;
              for (const e of at1.get(K(x, y, z)) ?? []) {
                if (e == p || e.color != p0.color || group.has(e)) continue;
                // (Turf that lies there may turn with them as long as hardly any of its top shows.)
                // (Or a few of it, at the brow: a crown of bare rock on the wall.)
                if (group.size < 90 && (e.axis > 1 || topShown(e) <= 0.3)) group.add(e);
                else if (group.size < 90 && whole(e) && crown < 24) group.add(e), crown++;
                else fine = false;
              }
            }
            high = Math.max(high, ys.size);
          }
          // (Slopes among them would stay in one plane with the turf beside them.)
          const turfBeside = (p) => worldTiles(p).some(([x, y, z]) => near5.some(([a, b, e]) => (at1.get(K(x + a, y + b, z + e)) ?? []).some((q) => q.color == p0.color && !group.has(q))));
          if (high < 3 || crown > (group.size - crown) * 1.5 || [...group].some((p) => !whole(p) && turfBeside(p))) fine = false;
          for (const p of group) if (!state.has(p)) state.set(p, fine);
          if (!fine) continue;
          for (const p of group) {
            p.color = rock(Math.floor(p.x), Math.floor(p.z)), n++;
            for (const t of worldTiles(p)) { const k = K(...t); (full.has(k) ? full : loam).set(k, p.color); }
          }
        }
        return n;
      }
      // The drive, a point every five tiles: only what it really sees is worth rock.
      const eyes = [];
      for (const p of S) if (!eyes.length || p.s - eyes[eyes.length - 1].s >= 5) eyes.push(p);
      const seen = (x, y, z, dx, dz) => {
        let best = 0;
        for (const e of eyes) {
          const ax = e.x - x, az = e.z - z, far = Math.hypot(ax, az);
          if (far > 60 || far < 1 || (best && far >= best) || ax * dx + az * dz < 0.04 * far || (ax * e.hx + az * e.hz) > 0.35 * far) continue;
          const n = Math.ceil(far), ey = e.y + 0.6;
          let open = true;
          for (let m = 2; m < n - 1 && open; m++) { const k = K(Math.floor(x + (ax * m) / n), Math.floor(y + ((ey - y) * m) / n), Math.floor(z + (az * m) / n)); if (full.has(k) || T.occ.has(k)) open = false; }
          if (open && (!best || far < best)) best = far;
        }
        return best;
      };
      // The ways a part is turned, for the four ways a face can look (as DIRS).
      const TURN = { stone: [0, 0, 1, 1], vine: [[0, 4], [0, 4], [1, 2], [1, 2]], fin: [4, 4, 2, 2], bracket: [3, 2, 3, 0], low: [0, 1, 0, 3], high: [1, 2, 3, 2] };

      // The layers the drive runs on, by squares of eight tiles: a face counts by what of it lies at the height of a road near by.
      const levels = new Map(), near8 = (x, z) => levels.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) ?? [];
      for (const p of eyes) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const k = (Math.floor(p.x / 8) + a) * 4096 + Math.floor(p.z / 8) + b, y = Math.floor(p.y);
        levels.has(k) ? levels.get(k).push(y) : levels.set(k, [y]);
      }
      // The upright plates the walls of the land are made of, by the layer they fill: 'x' or 'z' and its number -> list.
      const plates = new Map(), all1 = new KeyMap();
      for (const p of laid) {
        const q = at(Math.floor(p.x), Math.floor(p.z));
        if (!soil(p) || q < 0 || dist[q] > reach + 4) continue;
        const ts = worldTiles(p);
        for (const t of ts) { const k = K(...t); all1.has(k) ? all1.get(k).push(p) : all1.set(k, [p]); }
        if (!whole(p) || p.axis < 2) continue;
        const k = p.axis < 4 ? 'x' + ts[0][0] : 'z' + ts[0][2];
        plates.has(k) ? plates.get(k).push(p) : plates.set(k, [p]);
      }
      // Every face: a run of columns along one line whose land behind goes straight up.
      const runs = [];
      for (const [way, [dx, dz]] of DIRS.entries()) {
        const lines = dx ? GW : GH, len = dx ? GH : GW;
        for (let l = 4; l < lines - 4; l++) {
          const face = new Array(len).fill(null);
          let any = false;
          for (let s = 2; s < len - 2; s++) {
            const x = dx ? GX + l : GX + s, z = dx ? GZ + s : GZ + l, q = at(x, z);
            if (dist[q] > reach) continue;
            // (The stretch of plain face that lies best beside the road; what is far above or below it stays as it is.)
            const ys = near8(x, z);
            let a = 0, best = null, most1 = 0;
            const take = (v0, v1) => {
              let lo = 1e9, hi = 0, much = 0;
              for (const y of ys) {
                const u0 = Math.max(v0, y - 2), u1 = Math.min(v1, y + 16);
                if (u1 - u0 < 3) continue;
                (lo = Math.min(lo, u0)), (hi = Math.max(hi, u1)), (much = Math.max(much, Math.min(v1, y + 12) - Math.max(v0, y - 1)));
              }
              if (much > most1) (most1 = much), (best = [v0 + 2 > lo ? v0 : lo, v1 - 3 < hi ? v1 : hi]);
            };
            for (let y = 0; y < 128; y++) {
              if (y < a) continue;
              const kb = K(x - dx, y, z - dz), on = (full.has(kb) || made.has(kb)) && air(x, y, z);
              if (on) continue;
              if (y - a >= 3) take(a, y);
              a = y + 1;
            }
            if (best) (face[s] = best), (any = true);
          }
          if (!any) continue;
          for (let s0 = 2; s0 < len - 3; ) {
            if (!face[s0]) { s0++; continue; }
            // (Neighbours of nearly the same height.)
            let s1 = s0 + 1, near1 = 1e9;
            while (s1 < len - 2 && face[s1] && Math.abs(face[s1][1] - face[s1 - 1][1]) <= 2 && face[s1][0] < face[s1 - 1][1] - 1) s1++;
            for (let s = s0; s < s1; s++) near1 = Math.min(near1, dist[dx ? s * GW + l : l * GW + s]);
            runs.push({ way, dx, dz, l, s0, s1, face: face.slice(s0, s1), near: near1 });
            s0 = s1;
          }
        }
      }
      // Which of them does the drive see, and from how near? The nearest ones first, so that the parts go where they are seen.
      for (const R of runs) {
        const { dx, dz, l, s0, s1, face } = R;
        R.shows = 1e9;
        for (const s of [s0, (s0 + s1) >> 1, s1 - 1]) {
          const [lo, hi] = face[s - s0], x = dx ? GX + l : GX + s, z = dx ? GZ + s : GZ + l;
          for (const y of [hi - 1, (lo + hi) / 2, lo + 1]) R.shows = Math.min(R.shows, seen(x + 0.5, y, z + 0.5, dx, dz) || 1e9);
        }
      }
      runs.sort((a, b) => Math.floor(Math.min(a.shows, 99) / 3) - Math.floor(Math.min(b.shows, 99) / 3) || a.way - b.way || a.l - b.l || a.s0 - b.s0);

      let count = 0, walls = 0, rocks = 0;
      const pillars = [], windows = [];
      for (const R of runs) {
        if (count >= most || R.shows > 1e8) break;
        const { way, dx, dz, l, s0, s1 } = R,
          f = (s) => R.face[s - s0],
          plane = (dx ? GX : GZ) + l + (dx + dz > 0 ? 0 : 1), // where the face stands
          d = dx + dz,
          // Places: n tiles out from the face, s along it.
          P = (n, y, s) => (dx ? [plane + d * n, y, GZ + s] : [GX + s, y, plane + d * n]),
          cell = (n, s) => (dx ? [GX + l + d * n, GZ + s] : [GX + s, GZ + l + d * n]), // n = 0: the column before the face
          mk = (name, [x, y, z], rot, axis, color) => o(name, x, y, z, rot, axis, color),
          plate = (n, y, s, c) => mk('Block', P(n, y + 2, s + 2), 0, way + 2, c), // four long, four high, one thick
          fin = (n, y, s, c) => mk('Block', P(n - 1, y + 2, s), 0, TURN.fin[way], c), // one wide, it goes into the hill
          slab = (n, y, s, c) => mk('Block', P(n - 1, y, s + 2), 0, 0, c), // lies, its edge n + 1 tiles out
          head = (n, y, s, high, c) => mk('BlockInnerCorner', P(n, y + 2, s + 2), TURN[high ? 'high' : 'low'][way], way + 2, c),
          bracket = (n, y, s, c) => mk('HalfBlock', P(n - 1, y - 1, s), TURN.bracket[way], TURN.fin[way], c), // its upper edge at y + 1
          stone = (n, y, s, c) => mk('BlockBridge', P(n, y, s + 2), TURN.stone[way], 0, c),
          vine = (n, y, s, c) => mk('BlockBridge', P(n, y + 2, s), ...TURN.vine[way], c),
          bar = (n, y, s, c) => mk('PillarMiddle', P(n, y, s), 0, 0, c); // upright, on the line before column s
        // May these parts stand there? Not in another's place, and where they go through ground of another colour nothing may show.
        const fits = (list) => {
          const me = new Set();
          for (const p of list) for (const t of worldTiles(p)) me.add(K(...t));
          for (const p of list) for (const [x, y, z] of worldTiles(p)) {
            if (!may(x, y, z)) return false;
            const c = colourAt(K(x, y, z));
            if (c === undefined || c == p.color) continue;
            for (const [a, b, e] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
              const k = K(x + a, y + b, z + e);
              if (!me.has(k) && !full.has(k) && !own.has(k)) return false;
            }
          }
          return true;
        };
        const parts = [],
          put = (list, thin) => {
            if (!list.length || !fits(list)) return false;
            for (const p of list) { parts.push(p); if (!thin) for (const t of worldTiles(p)) { const k = K(...t); own.set(k, p.color), all1.has(k) ? all1.get(k).push(p) : all1.set(k, [p]); } }
            count += list.length;
            return true;
          };
        // Thin things on the face (pillars, courses, creepers) stand half in it, a fifth of a tile out. They may also be over the free
        // tile beside the deck, but not where a car that slides along the wall would catch, over the deck or where the car goes.
        const beside1 = (x, y, z) => {
          const k = K(x, y, z);
          if (corridor.has(k) || corridor.has(k + 1)) return false;
          if (ok(x, y, z)) return true;
          if (!besideDeck(x, y, z) || driven.has(k) || flown.has(k) || loose.has(k) || faces.has(k) || !inside(x, z)) return false;
          // (Where the driver looks along the wall into a corner, no line of sight comes that close to it.)
          if (open.has(k) ? (brush.get(k) ?? 0) & [1, 2, 4, 8][way] : sight.has(k)) return false;
          for (let i = 0; i < 6; i++) if (T.occ.has(k - i)) return false;
          return true;
        };
        // c: their colour. Two colours never share a tile, and one that differs from the wall's ends where the wall goes on, not at its
        // edge: there both would lie in one plane.
        let film = [];
        const thinOk = (s, y, long, tall, c, n = 0) => {
          film = [];
          for (let a = 0; a < long; a++) for (let b = 0; b < tall; b++) {
            const [x, z] = cell(n, s + a), [X, Z] = cell(n - 1, s + a);
            if (!air(x, y + b, z) || !beside1(x, y + b, z)) return false;
            const k = K(X, y + b, Z), k0 = K(x, y + b, z);
            if (!full.has(k) && !own.has(k) && !made.has(k)) return false;
            if (films.has(k0) && films.get(k0) != c) return false;
            // (Nor beside a block of another colour that ends flush with it.)
            for (const e of [-1, 1]) {
              const [X2, Z2] = cell(0, s + a + e), k2 = K(X2, y + b, Z2);
              if ((colourAt(k2) ?? c) != c) return false;
            }
            if (wallC(y + b, s + a) != c) for (const [s2, y2] of [[s + a - 1, y + b], [s + a + 1, y + b], [s + a, y + b + 1], [s + a, y + b - 1]]) if (wallC(y2, s2) === undefined) return false;
            film.push(k0);
          }
          return true;
        };
        const thin = (p) => { for (const k of film) films.set(k, p.color); parts.push(p), count++; },
          wallC = (y, s) => { const [x, z] = cell(-1, s), k = K(x, y, z); return own.get(k) ?? full.get(k) ?? made.get(k); };
        // How far down a plate n tiles out may go below layer top: to the ground, or only to where the space over the road begins.
        const down = (n, s, long, top) => {
          let y = top;
          for (; y > 0; y--) {
            let some = false;
            for (let a = 0; a < long; a++) {
              const [x, z] = cell(n, s + a);
              if (!may(x, y - 1, z)) return [y, false];
              some ||= air(x, y - 1, z);
            }
            if (!some) return [y, true];
          }
          return [0, true];
        };
        const mid = Math.floor((s0 + s1) / 2), len = s1 - s0,
          H = (s, n = 1) => { let v = 1e9; for (let a = 0; a < n; a++) v = Math.min(v, f(s + a)[1]); return v; },
          L = (s, n = 1) => { let v = 0; for (let a = 0; a < n; a++) v = Math.max(v, f(s + a)[0]); return v; };
        let lid = 0, art = 0;
        for (let s = s0; s < s1; s++) { const [x, z] = cell(-1, s), [X, Z] = cell(-3, s), t = f(s)[1]; if ([0, 1, 2].some((e) => T.occ.has(K(x, t + e, z)) || T.occ.has(K(X, t + e, Z)))) lid++; }
        for (let s = s0; s < s1; s++) { const [x, z] = cell(-1, s); if (made.has(K(x, H(s) - 2, z))) art++; }
        const [cx, cz] = cell(0, mid);
        const green = ground(cx, cz) == 36 && [...R.face.keys()].filter((i) => wallC((R.face[i][0] + R.face[i][1]) >> 1, s0 + i) == 36).length * 2 > len;
        if (art * 2 > len) masonry();
        else if (lid * 2 > len && !green) wall();
        else cliff();
        if (parts.length) add(parts);

        // Road lies on it: a built wall. Where there is room, piers and round arches between them; beside the deck flat strips and
        // stones. Over both a course that stands out on brackets.
        function wall() {
          walls++;
          const c = rock(cx, cz), g = ground(cx, cz), top = g == 2 || g == 3 ? g : c; // (snow or sand lies on the course)
          const pier = (s, w) => {
            const t = H(s, w) - 1, list = [];
            for (const a of w > 1 ? [0, w - 1] : [0]) {
              const [low, stands] = down(0, s + a, 1, t);
              if (!stands || t - low < 3) return [];
              for (let y = t - 4; ; y -= 4) { list.push(fin(0, Math.max(y, low), s + a, c)); if (y <= low) break; }
            }
            return list;
          };
          let arches = 0;
          if (len >= 12 && H(s0, len) - L(s0, len) >= 6) {
            const n = Math.floor((len - 2) / 10), rest = len - 2 - n * 10;
            for (let i = 0, s = s0 + Math.floor(rest / 2); i <= n; i++, s += 10) {
              if (put(pier(s, 2))) arches++;
              if (i == n) break;
              const t = H(s, 12) - 1;
              if (t - 4 >= L(s, 12)) put([head(0, t - 4, s + 2, false, c), head(0, t - 4, s + 6, true, c)]);
            }
          }
          dress(c, top, arches);
        }
        // Course, strips and stones.
        function dress(c, top, arches) {
          const g = ground(cx, cz);
          for (let a = s0; a + 4 <= s1; a += 4) {
            const t = H(a, 4) - 1;
            if (t - L(a, 4) < 3 || !(put([slab(0, t, a, top)]) || put([slab(0, t, a, wallC(t, a) ?? top)]))) continue;
            if (!arches) for (const b of [0, 2]) put([bracket(0, t - 1, a + b, c)]);
          }
          order(c, arches);
          if (g == 36) moss(g, 0.74);
        }
        // Large quiet shapes: broad flat pillars every ten tiles or so with plain fields between them, one strong light band near the
        // top, and where the wall stands free enough a long ledge under them. High up in a field now and then a barred window.
        // In shade a relief so flat does not show: there the pillars are of lighter stone.
        function order(c, arches) {
          const light = c == 34 ? 3 : c == 2 ? 1 : 2, tone = dx > 0 ? c : light, cols = [];
          for (let s = s0; s < s1; s++) {
            const [x, z] = cell(0, s);
            let hi = f(s)[1];
            while (hi > f(s)[0] && wallC(hi - 1, s) != c) hi--;
            let lo = hi;
            while (lo > f(s)[0] && air(x, lo - 1, z) && beside1(x, lo - 1, z)) lo--;
            cols.push([lo, hi]);
          }
          const inlaid = lay4(c, light);
          // Neighbours of nearly the same height share their band.
          for (let i = 0; i < len; ) {
            let [lo, hi] = cols[i], j = i + 1;
            for (; j < len; j++) {
              const l1 = Math.max(lo, cols[j][0]), h1 = Math.min(hi, cols[j][1]);
              if (Math.abs(cols[j][0] - lo) > 2 || Math.abs(cols[j][1] - hi) > 1 || h1 - l1 < 2) break;
              (lo = l1), (hi = h1);
            }
            if (hi - lo >= 2) storey(s0 + i, s0 + j, lo, hi - 2);
            i = j;
          }
          // One row of long stones, the last one set back as far as it needs.
          function row(y, a, b, col) {
            if (b - a < (lid * 2 > len ? 4 : 8)) return;
            for (let s = a, e = 0; s < b && count < most; s += 4) {
              while (e < 3 && s + e + 4 <= b && !thinOk(s + e, y, 4, 1, col)) e++;
              if (e && s + e + 4 <= b) (s += e), (e = 0);
              const at4 = Math.min(s, b - 4);
              if (thinOk(at4, y, 4, 1, col)) thin(stone(0, y, at4, col));
              else if (thinOk(at4 - 1, y, 4, 1, col) && at4 - 1 >= a) thin(stone(0, y, at4 - 1, col));
            }
          }
          function storey(a, b, lo, y1) {
            const tall = y1 - lo, m = Math.floor((b - a - 4) / 10);
            row(y1, a, b, light);
            if (tall >= 14) row(y1 - 1, a, b, light);
            if (tall < 6 || detail.tries < 4) return;
            if (!inlaid && !arches && m > 0) {
              const from = a + ((b - a - 2 - m * 10) >> 1);
              if (lo > L(a, 2)) row(lo, a, b, tone);
              for (let i = 0; i <= m; i++) for (const e of [0, 1]) strip(from + i * 10 + e, lo, y1, c, tone);
            }
            // (Two are never close to each other.)
            for (let s = a + 1; s + 5 <= b; s++) {
              const y = y1 - 5, [x, z] = cell(0, s);
              if (y <= lo || y <= L(s, 4) || windows.some((w) => Math.hypot(w[0] - x, w[1] - z) < 22)) continue;
              let plain = thinOk(s, y, 4, 4, light);
              for (let e = -1; e < 5 && plain; e++) for (const v of [0, 3]) { const [X, Z] = cell(0, s + e); plain = wallC(y + v, s + e) == c && !films.has(K(X, y + v, Z)); }
              if (!plain || !thinOk(s, y, 4, 4, light)) continue;
              thin(stone(0, y, s, light)), thin(stone(0, y + 3, s, light));
              for (const e of [1, 2, 3]) for (const v of [1, 2]) parts.push(bar(0, y + v, s + e, 1)), count++;
              windows.push([x, z]);
            }
          }
          // Pillars that a car slides along without a step: every ten tiles the plates of the wall itself are laid anew, four wide and
          // of the light stone. It goes on over neighbouring faces of other heights, once for all of them.
          function lay4(c, col) {
            if (R.inlaid !== undefined) return R.inlaid;
            const line = (dx ? GX : GZ) + l - d, S1 = (v) => (dx ? v[2] - GZ : v[0] - GX), wall = [R];
            for (const q of wall) for (const e of runs) if (e.way == way && e.l == l && !wall.includes(e) && (e.s1 == q.s0 || e.s0 == q.s1)) wall.push(e);
            const F = new Map(), A = Math.min(...wall.map((q) => q.s0)), B = Math.max(...wall.map((q) => q.s1));
            for (const q of wall) for (let v = q.s0; v < q.s1; v++) F.set(v, q.face[v - q.s0]);
            let n = 0;
            const first = A + ((B - A - 4) % 10 >> 1);
            for (let t = first; t < B + 3; t += 10) for (const e of [0, 1, -1, 2, -2, 3, -3]) {
              const s = t + e;
              if (s < A || s + 4 > B) continue;
              // (Not too near to another one: a wall in a bend is made of many short faces.)
              const [x, z] = cell(0, s + 2), y = F.get(s)[0];
              if (pillars.some((p) => Math.abs(p[1] - y) < 9 && Math.hypot(p[0] - x, p[2] - z) < 9 && p[3] * dx + p[4] * dz >= 0) || !inlay(s)) continue;
              pillars.push([x, y, z, dx, dz]), n++;
              break;
            }
            for (const q of wall) q.inlaid = n;
            return n;
            // Inside the hill, or in it with something on top?
            function hidden(x, y, z) { const k = K(x, y, z), up = K(x, y + 1, z); return y >= 0 && (under(x, y, z) || full.has(k)) && (full.has(up) || under(x, y + 1, z)); }
            function inlay(s) {
              let lo = 0, hi = 1e9;
              for (let a = 0; a < 4; a++) {
                let [y, t] = F.get(s + a);
                while (t > y && wallC(t - 1, s + a) != c) t--;
                (lo = Math.max(lo, y)), (hi = Math.min(hi, t));
              }
              if (hi - lo < 4) return false;
              // The old plates that reach into it, and what they cover beside it.
              const old = new Set(), has = (p) => worldTiles(p).some((t) => S1(t) >= s && S1(t) < s + 4 && t[1] >= lo && t[1] < hi);
              for (const p of plates.get((dx ? 'x' : 'z') + line) ?? []) if (p.color == c && has(p)) old.add(p);
              // (Lying blocks of the same stone that end in the face go one tile further in.)
              const lying = new Map();
              for (let a = 0; a < 4; a++) for (let y = lo; y < hi; y++) {
                const [x, z] = cell(-1, s + a);
                for (const p of all1.get(K(x, y, z)) ?? []) {
                  if (old.has(p) || lying.has(p) || p.color != c || !whole(p) || p.axis > 1) continue;
                  const q = { ...p, x: p.x - dx, z: p.z - dz }, now = new Set(worldTiles(p).map((t) => K(...t)));
                  if (worldTiles(q).every(([X, Y, Z]) => now.has(K(X, Y, Z)) || hidden(X, Y, Z))) lying.set(p, q);
                }
              }
              const lay = [], solid = (y, a) => { const [x, z] = cell(-1, a), k = K(x, y, z); return full.has(k) ? full.get(k) == c : under(x, y, z); },
                stack = (a, y0, y1, c1) => {
                  for (let y = y1 - 4; ; y -= 4) {
                    const v = Math.max(y, y0);
                    let at4 = null;
                    for (const e of [0, -1, -2, -3]) { let fine = v + e >= 0; for (let i = 0; i < 4 && fine; i++) for (let j = 0; j < 4 && fine; j++) fine = solid(v + e + j, a + i); if (fine) { at4 = v + e; break; } }
                    if (at4 == null) return false;
                    lay.push(plate(-1, at4, a, c1));
                    if (y <= y0) return true;
                  }
                };
              const need = [[], [], []];
              for (const p of [...old, ...lying.keys()]) for (const t of worldTiles(p)) {
                if ((dx ? t[0] : t[2]) != line) continue;
                const g = S1(t) < s ? 0 : S1(t) < s + 4 ? 1 : 2;
                if (!(all1.get(K(...t)) ?? []).some((q) => !old.has(q) && !lying.has(q) && q.color == c)) need[g].push(t[1]);
              }
              need[1].push(lo, hi - 1);
              for (const g of [1, 0, 2]) if (need[g].length && !stack(s + (g - 1) * 4, Math.min(...need[g]), Math.max(...need[g]) + 1, g == 1 ? col : c)) return false;
              // Nothing else may show in the new stone, and the dark plates beside it may not reach in.
              for (const p of lay) if (p.color == col) for (const [x, y, z] of worldTiles(p)) if ([[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, e]) => !full.has(K(x + a, y + b, z + e))) && (all1.get(K(x, y, z)) ?? []).some((q) => !old.has(q) && !lying.has(q))) return false;
              // Plates left over go behind the others, or on in the dark ones, where they show no more than those.
              const free = [...old], used = new Set(lay.map((q) => [q.x, q.y, q.z] + '')), spots = [];
              for (let i = lay.length; i < old.size; i++) {
                let got = null;
                for (const n of [-1, -2, -3]) for (const e of [-4, 4, 0]) for (let v = hi - 4; v >= Math.max(0, lo - 4) && !got; v--) {
                  if (n == -1 && !e) continue;
                  const q = plate(n, v, s + e, c);
                  if (!used.has([q.x, q.y, q.z] + '') && worldTiles(q).every(([x, y, z]) => n == -1 ? full.get(K(x, y, z)) == c : hidden(x, y, z)) && !worldTiles(q).some((t) => (all1.get(K(...t)) ?? []).some((w) => w.x == q.x && w.y == q.y && w.z == q.z))) got = q;
                }
                if (!got) return false;
                spots.push(got), used.add([got.x, got.y, got.z] + '');
              }
              lay.push(...spots);
              for (const [p, q] of lying) {
                for (const t of worldTiles(p)) { const k = K(...t); all1.set(k, all1.get(k).filter((e) => e != p)); }
                Object.assign(p, q);
                for (const t of worldTiles(p)) { const k = K(...t); full.set(k, p.color), all1.has(k) ? all1.get(k).push(p) : all1.set(k, [p]); }
              }
              for (const p of old) for (const t of worldTiles(p)) { const k = K(...t); all1.set(k, all1.get(k).filter((q) => q != p)); }
              const more = [], line1 = (dx ? 'x' : 'z') + line;
              for (const q of lay) {
                let p = free.pop();
                p ? Object.assign(p, q) : (more.push((p = q)), plates.has(line1) ? plates.get(line1).push(p) : plates.set(line1, [p]));
                for (const t of worldTiles(p)) { const k = K(...t); full.set(k, p.color), all1.has(k) ? all1.get(k).push(p) : all1.set(k, [p]); }
              }
              if (more.length) add(more), (count += more.length);
              return true;
            }
          }
        }
        // A light course of stone on two thirds of the height, level as far as the wall goes.
        function band(c, y = Math.round(L(mid) + (H(mid) - L(mid)) * 0.62)) {
          const free = [];
          for (let a = s0 + 1 + (((len - 2) % 4) >> 1); a + 4 < s1; a += 4) if (y > L(a, 4) && y < H(a, 4) - 1 && thinOk(a, y, 4, 1, c)) free.push([a, film]);
          if (free.length < 3 || free.length * 4 < len * 0.7) return;
          for (const [a, at] of free) (film = at), thin(stone(0, y, a, c));
        }
        // A pier or gate that was built.
        function masonry() {
          walls++;
          const c = wallC(H(mid) - 2, mid) ?? rock(cx, cz);
          // (Its edges and a course near the top stand out and frame it.)
          if (len >= 5) for (const s of [s0, s1 - 1]) strip(s, L(s), H(s), c);
          if (len >= 5) band(c == 2 ? 1 : 2, H(mid) - 2);
        }
        // An upright strip, one tile wide.
        function strip(s, lo, hi, c, tone = c) {
          for (let y = hi - 4; ; y -= 4) {
            const v = Math.max(y, lo);
            if (hi - lo >= 4 && wallC(v + 1, s) == c && thinOk(s, v, 1, 4, tone)) thin(vine(0, v, s, tone));
            if (y <= lo) break;
          }
        }
        // Rock.
        function cliff() {
          rocks++;
          const c = rock(cx, cz), g = ground(cx, cz);
          const before = count;
          let mass = noise(cx * 1.3 + 5, cz * 1.3) > 0.5;
          for (let s = s0; s < s1; ) {
            if (count >= most) return;
            const [x, z] = cell(0, s), n = noise(x * 1.9 + 40 + 13 * way, z * 1.9 + 700), m = noise(x * 2.7 + 610, z * 2.7 + 31 * way),
              wide = Math.min(s1 - s, mass ? 8 + 4 * Math.round(2 * n) : 4 + 4 * Math.round(n));
            if (wide >= 4 && mass) {
              const lo = L(s, wide), hi = H(s, wide), tall = hi - lo;
              // From the front to the back: a low one far out, a higher one behind it.
              const steps = tall >= 9 ? [[2, 0.28 + 0.12 * m], [1, 0.5 + 0.15 * n], [0, 0.82]] : tall >= 6 ? [[1, 0.42 + 0.2 * m], [0, 0.82]] : [[0, 0.6 + 0.2 * m]];
              for (const [out, share] of steps) {
                const cut = out && wide >= 12 ? 4 : 0, // (the front ones are shorter)
                  from = s + (m > 0.5 ? cut : 0), to = s + wide - (m > 0.5 ? 0 : cut);
                for (let a = from, j = 0; a + 4 <= to; a += 4, j++) {
                  const top = Math.min(H(a, 4), lo + Math.max(3, Math.round(tall * share) + ((j + (n > 0.5 ? 1 : 0)) % 2))), list = [slab(out, top - 1, a, g)],
                    [low, stands] = down(out, a, 4, top);
                  if (top - low < 3 || (out && !stands)) continue;
                  // (Too low for a plate under the turf: the plate alone.)
                  if (top - low < 5) list.length = 0;
                  if (!list.length && (top - low < 4 || !stands)) continue;
                  let y = list.length ? top - 5 : top - 4;
                  if (stands) for (; ; y -= 4) { list.push(plate(out, Math.max(y, low), a, c)); if (y <= low) break; }
                  else {
                    // It hangs over the road's edge: from below it comes out of the face in a slant.
                    for (; y >= low + 2; y -= 4) list.push(plate(out, y, a, c));
                    for (const b of [0, 2]) list.push(bracket(out, y + 3, a + b, c));
                  }
                  put(list);
                }
              }
            } else {
              // A bay: earth against its foot, and the edge of the turf hangs over.
              for (let a = s; a + 4 <= s + wide; a += 4) {
                if (m > 0.35) put([slab(0, H(a, 4) - 1, a, g)]);
                if (n > 0.4) plant('low', x + dx * 2.6, z + dz * 2.6);
              }
            }
            s += Math.max(4, wide);
            mass = !mass;
          }
          // A steep bank of turf that could not turn to rock gets folds and hanging green of its own colour.
          if (green) return sheets(g, g);
          // No room for any, close to the road: the cutting is lined with stone like a wall.
          if (count - before < len / 3 && R.shows < 14 && g != 3) return dress(c, g == 2 ? g : c, 0);
          if (g == 36) moss(g, 0.5);
          sheets(c, g);
        }
        // What the rock is like where nothing stands before it: in the desert it lies in layers, a lighter one here and there at the same
        // height all over the map. Else it splits in sheets, flat pieces of uneven width and height; snow lies on their upper edges, and
        // on a green hill moss and creepers hang down from the turf in bunches, long ones in the middle.
        function sheets(c, g) {
          const low = Math.min(...R.face.map((v) => v[0])), high = Math.max(...R.face.map((v) => v[1])), dry = g == 3, snow = g == 2;
          if (dry) {
            for (let y = low + 1; y < high - 1; y++) {
              const k = y % 7;
              if (k != 2 && k != 5) continue;
              for (let s = s0; s + 4 <= s1 && count < most; s += 4) {
                const [x, z] = cell(0, s);
                if (y <= L(s, 4) || y >= H(s, 4) - 1 || noise(x * 0.4 + y * 9, z * 0.4 + 50) < (k == 2 ? 0.3 : 0.55) || wallC(y, s) != c || wallC(y, s + 3) != c) continue;
                if (thinOk(s, y, 4, 1, 3)) thin(stone(0, y, s, 3));
              }
            }
          }
          for (let row = 0, y0 = low; y0 < high - 3; row++, y0 += 10)
            for (let s = s0 - Math.round(3 * noise(cx + row * 31, cz + 17)); s < s1; ) {
              const [x, z] = cell(0, s), n = noise(x * 2.3 + 300, z * 2.3 + 90 + row * 41), m = noise(x * 3.1 + 80, z * 3.1 + 900 + row * 23),
                w = 3 + Math.round(3 * n), tall = m > 0.3 ? 8 : 4;
              let ledge = 1e9;
              for (let a = Math.max(s, s0); a < Math.min(s + w, s1) && count < most; a++) {
                // (Its lower and upper edge go up and down by a tile, not at every step.)
                const y = y0 + Math.round(2 * m) + ((a - s) * 2 < w ? 0 : n > 0.5 ? 1 : -1), top = Math.min(f(a)[1] - 1, y + tall);
                for (let v = Math.max(f(a)[0], Math.min(y, top - 4)); v < top; v += 4) {
                  const u = Math.min(v, top - 4);
                  if (u < f(a)[0] || wallC(u + 1, a) != c || !thinOk(a, u, 1, 4, c)) break;
                  thin(vine(0, u, a, c)), (ledge = Math.min(ledge, u + 4));
                }
              }
              if (snow && ledge < 1e8) for (let a = Math.max(s, s0); a + 4 <= Math.min(Math.max(s + w, s + 4), s1); a += 4) if (ledge < H(a, 4) && thinOk(a, ledge, 4, 1, g)) thin(stone(0, ledge, a, g));
              s += w + 4 + Math.round(4 * m);
            }
        }
        function moss(g, from) {
          for (let s = s0; s < s1 && count < most; s++) {
            const [x, z] = cell(0, s), b = noise(x * 1.4 + 300, z * 1.4 + 90), k = (s * 7 + l * 3) % 5;
            if (b < from || k > (b > from + 0.1 ? 3 : 1)) continue;
            // (Only from turf that lies on top.)
            let t = f(s)[1];
            while (t > f(s)[0] && wallC(t - 1, s) == g) t--;
            if (t == f(s)[1] && wallC(t, s) != g) continue;
            let y = t - 4;
            for (let n = b > from + 0.1 && k < 2 ? 2 : 1; n > 0 && y >= f(s)[0] && thinOk(s, y, 1, 4, g); n--, y -= 3) thin(vine(0, y, s, g));
          }
        }
      }
      root.TM.autodecoBlend.stats.crags = [walls, rocks, count, turned];
      return walls + rocks;
    }

    // ---- what grows and lies there ----
    // plant(names, x, z, why, d): sets one of them on the ground there if it is free, d tiles or more from the road. kinds: the
    // map's trees and bushes, stones: its rocks. The banks beside the road are covered by one kind for a long stretch, thick at
    // some places and open at others; stones lie at the foot of walls where these end, and under steep rock.
    function dress({ r, amount, plant, green, stones, dense }) {
      let set = 0;
      // One kind for a long stretch and in masses: a hem of low ones along the bank's foot, trees shoulder to shoulder over it, the
      // big ones behind. Where the mass ends it ends in bushes, and then the bank is bare grass for a while.
      const STEPS = [[3.2, 4.6, 'low', 0.55], [4.4, 7.2, 'high', 0.8], [7, 10.5, 'mid', 0.9], [10.5, 14.5, 'big', 0.8], [14.5, 19, 'big', 0.6]];
      for (const right of [0, 1]) {
        const g = right ? 1 : -1;
        let last = -9;
        for (let i = 2; i < S.length - 2; i++) {
          const p = S[i];
          if (p.air || p.s - last < 2.2) continue;
          last = p.s;
          const lush = ease((noise(p.x * 0.6 + 60 * right, p.z * 0.6 + 400) - 0.36) / 0.22);
          if (lush <= 0) continue;
          const kind = green[noise(p.x * 0.3 + 900, p.z * 0.3 + 300 * right) < 0.62 ? 0 : 1];
          for (const [a, b, row, share] of STEPS) {
            if (r() > share * dense * Math.min(1.25, amount) * (row == 'low' ? 0.4 + 0.6 * lush : lush)) continue;
            for (let n = 0; n < detail.tries; n++) {
              const t = a + r() * (b - a) + 1.5, x = p.x - p.hz * g * t + (r() - 0.5) * 2.4, z = p.z + p.hx * g * t + (r() - 0.5) * 2.4, q = at(Math.floor(x), Math.floor(z));
              // (t is measured from the middle of the road: on wide road it lies further out.)
              if (q < 0) break;
              const e = dist[q];
              if (e < a - 0.6 || near[q] > ISLAND) continue;
              if (e < 8 && bank[q] < 0.2 && back[q] > 20 && !terrace[q] && lush < 0.9) continue;
              if (!plant(kind[row] ?? kind.high, x, z, 'on the bank beside the road', Math.min(4, a - 0.6), kind.col)) continue;
              set++;
              break;
            }
          }
        }
      }
      // The foot of steep rock and the ends of walls.
      for (let q = 3 * GW + 3; q < N - 3 * GW - 3; q++) {
        if (road[q] || dist[q] < 2.6 || dist[q] > 12) continue;
        const end = back[q] > 1.5 && back[q] < 4.5 && past[q] > 0.5 && past[q] < 4;
        if (r() > (end ? 0.16 : steep[q] > 0.9 && bank[q] < 0.3 ? 0.05 : 0) * Math.min(1, dense * 1.3) * amount) continue;
        if (plant(stones, xOf(q) + r(), zOf(q) + r(), end ? "where the road's wall ends" : 'at the foot of the rock', 2.6)) set++;
      }
      return set;
    }

    // How high a face may be earth in the colour of the ground before it is rock.
    const soil = (theme) => (theme == 'desert' ? 3.4 : 2.6);
    // Up to how many tiles from the road low faces are green in the blocky style (rock takes fewer blocks: on very long tracks only close by).
    const green = T.roadCols.size > 8000 ? 5 : 26;
    // Earth that lay beside the road before (a pad the engine laid) is level: the land comes down to it as a bank, not as a step.
    // (Not the hills behind walls: those stand against a wall and not over a pad.)
    const lean = (want, HH, pad, land) => {
      const v = new Float32Array(N).fill(1e6);
      let any = false;
      for (let q = 0; q < N; q++) if (!road[q] && pad(q)) (v[q] = HH[q] + 0.3), (any = true);
      if (!any) return;
      slopeNear(v, () => 0.62 + (d.steeper ?? 0) * 0.7, (q) => v[q] < 1e5 && !road[q] && pad(q));
      for (let q = 0; q < N; q++) {
        if (!land(q) || back[q] < 20 || want[q] <= v[q]) continue;
        want[q] = v[q];
        if (keep[q] > v[q]) keep[q] = v[q];
        if (HH[q] > v[q]) HH[q] = Math.max(0, Math.round(v[q]));
      }
    };
    return { green, lean, riser: (q, y) => bank[q] > 0.3 && dist[q] < 9 && back[q] > 1.5, ledges1, soil, side, through: (k) => seen.has(k), decide, rim, road, deck, lip, back, backLip, wallHigh, ceilOf, fine, shape, mend, steep, face, tight, CUTS, bank, past, keep, padTop, most, beside, finish, crags, dress, seats, terrace, near };
  }
  root.TM.autodecoBlend = { make, mountain, stats: null };
})();
