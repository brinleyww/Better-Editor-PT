// Auto deco's last layer before the plants: what makes large surfaces look built and water alive. Loaded after
// tm_autodeco_facade.js and tm_autodeco_nature.js, and before tm_autodeco.js.
//
// plan(c, story, look) -> [{ kind, why, parts, x, y, z }]: groups of parts in the map's own tiles, each with its reason. It
// is asked for once the ground and the buildings stand and before anything is planted, and only looks: whoever asks adds the
// parts (c.add) of the groups it wants. c is what tm_autodeco.js gives land.plan, with c.out, the list of everything added so
// far (without it nothing is planned: the surfaces are read from it), and c.lane(x, z), if there is one, says where a lane runs.
// look is not used so far.
//
// Each thing needs a cause, and a map without that cause goes without the thing:
// - a waterfall where high ground stands over the water: a stream from its spring to the brink, the sheet, foam at its foot;
// - foam where the wind drives the water against the shore (ice in winter), reeds on the side that lies in the lee;
// - a pier where houses are near the water, stones to step on where an island is close to the shore;
// - courses, a coping, buttresses and a cellar door on straight walls beside the road where people live;
// - slabs standing out of the rock where nobody does, with fallen rock and grass under them;
// - ivy, roots or icicles from the lip of an arch, a bridge or a cliff that hangs over.
// Nothing here is needed to hold the map up: what does not fit whole, touches the driving or would share a plane with
// another colour is left out.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { solid } = B,
    { abs, min, max, floor, hypot } = Math;
  const { KeySet, KeyMap } = root.TM.autodecoKeys ?? { KeySet: Set, KeyMap: Map }; // for tiles, see tm_autodeco_builds.js
  const WHITE = 2,
    GREEN = 36,
    NAVY = 38,
    WOOD = 40;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // A smooth random value 0..1 over the map, changing over about scale tiles.
  function noise(r, scale) {
    const salt = (r() * 4294967296) | 0,
      ease = (t) => t * t * (3 - 2 * t);
    const h = (i, j) => {
      let v = Math.imul((Math.imul(i, 374761393) + Math.imul(j, 668265263)) ^ salt, 1274126177);
      v = Math.imul(v ^ (v >>> 13), 1274126177);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    return (x, z) => {
      const i = floor(x / scale),
        j = floor(z / scale),
        u = ease(x / scale - i),
        w = ease(z / scale - j);
      return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w;
    };
  }

  function plan(c, story, look) {
    const { r, T, S, K, K2, blockedObj, groundTop, slopeTop, roadDist, stock, out, WATER } = c,
      E = root.TM.autodeco.engine,
      STOCK = root.TM_AUTODECO.stock,
      shape = B.shapes(),
      season = c.themeName,
      winter = season == 'winter',
      desert = season == 'desert',
      rock = c.theme.rock,
      groups = [];
    if (!out || S.length < 20) return groups;
    const unK2 = (k) => [floor(k / 8192) - 4096, (k % 8192) - 4096];

    // ---- what is there ----
    // full: tiles a block fills wholly -> its colour; thing: tiles anything else reaches into; soft: columns the land ends in
    // with a slope -> how high that reaches; wet: columns with water ->
    // the layer that lies on it. near: the parts round a place, for the test on planes.
    const full = new KeyMap(),
      thing = new KeySet(),
      soft = new KeyMap(),
      wet = new KeyMap(),
      near = new KeyMap(),
      BUCKET = 8,
      bucket = (x, y, z) => K(floor(x / BUCKET), floor(y / BUCKET), floor(z / BUCKET));
    const know = (p) => {
      const s = shape(p);
      if (!s) return;
      for (let x = floor((p.x + s.lo[0]) / BUCKET); x <= floor((p.x + s.hi[0]) / BUCKET); x++)
        for (let y = floor((p.y + s.lo[1]) / BUCKET); y <= floor((p.y + s.hi[1]) / BUCKET); y++)
          for (let z = floor((p.z + s.lo[2]) / BUCKET); z <= floor((p.z + s.hi[2]) / BUCKET); z++) {
            const k = K(x, y, z);
            near.has(k) ? near.get(k).push(p) : near.set(k, [p]);
          }
    };
    // How high the land is in a column; under road it goes up to the road. null: no land.
    const landTop = (x, z) => {
      const k = K2(x, z);
      return groundTop.get(k) ?? slopeTop.get(k) ?? T.roadCols.get(k)?.[0] ?? null;
    };
    const pools = [];
    for (const [list, ours] of [[out, true], [T.parts, false]])
      for (const p of list) {
        const ts = E.worldTiles(p);
        if (ours && (p.id == WATER || (stock && p.id == STOCK.Block && p.color == NAVY && !p.axis && !p.y))) pools.push(p);
        else if (p.id == STOCK.Block && !(p.rot % 1)) for (const [x, y, z] of ts) full.set(K(x, y, z), p.color);
        else
          for (const [x, y, z] of ts) {
            const low = ours && p.id < 1000 ? slopeTop.get(K2(x, z)) : null;
            if (low != null && y >= low && y < low + 2) soft.set(K2(x, z), max(soft.get(K2(x, z)) ?? 0, y + 1));
            thing.add(K(x, y, z));
          }
        know(p);
      }
    // (A fountain or a basin in a yard is no lake: that takes four cells of water joined together.)
    {
      const at = new Map(pools.map((p) => [K2(p.x, p.z), p])),
        seen = new Set();
      for (const k of at.keys()) {
        if (seen.has(k)) continue;
        const lake = [k];
        seen.add(k);
        for (let i = 0; i < lake.length; i++) {
          const [x, z] = unK2(lake[i]);
          for (const [a, b] of DIRS) {
            const n = K2(x + 4 * a, z + 4 * b);
            if (at.has(n) && !seen.has(n)) seen.add(n), lake.push(n);
          }
        }
        for (const q of lake) for (const [x, y, z] of E.worldTiles(at.get(q))) lake.length > 3 ? wet.set(K2(x, z), stock ? y + 1 : y) : thing.add(K(x, y, z));
      }
    }
    const isWet = (x, y, z) => wet.has(K2(x, z)) && y <= wet.get(K2(x, z));
    // The open air: hills are hollow, and what is inside them is seen by nobody. All tiles down from the sky, and from those
    // on sideways and up under what hangs over.
    const { x0: GX, z0: GZ, w: GW, h: GH } = c.grid;
    let sky = 1;
    for (const set of [full, thing]) for (const k of set.keys()) if ((k % 8192) - 1022 > sky) sky = (k % 8192) - 1022;
    const air = new Uint8Array(GW * GH * sky);
    {
      const shut = new Uint8Array(air.length),
        ways = [1, -1, GW, -GW, GW * GH, -GW * GH],
        todo = [];
      for (const set of [full, thing, T.occ])
        for (const k of set.keys()) {
          const x = floor(k / 67108864) - 4096 - GX,
            y = (k % 8192) - 1024,
            z = (floor(k / 8192) % 8192) - 4096 - GZ;
          if (x >= 0 && z >= 0 && x < GW && z < GH && y >= 0 && y < sky) shut[(y * GH + z) * GW + x] = 1;
        }
      const low = new Int32Array(GW * GH).fill(sky); // the lowest tile of each column the sky reaches
      for (let y = sky - 1; y >= 0; y--) for (let q = 0, i = y * GW * GH; q < GW * GH; q++, i++) if (low[q] == y + 1 && !shut[i]) (air[i] = 1), (low[q] = y);
      const beside = (i) => {
        for (let n = 0; n < 6; n++) {
          const j = i + ways[n];
          if (j >= 0 && j < air.length && !air[j] && !shut[j]) (air[j] = 2), todo.push(j);
        }
      };
      // From the sky's tiles air gets sideways only where the column beside is closed further up.
      for (let q = 0; q < GW * GH; q++) {
        const x = q % GW,
          rim = !x || x == GW - 1 || q < GW || q >= GW * GH - GW;
        if (rim) for (let y = low[q]; y < sky; y++) beside(y * GW * GH + q);
        else
          for (let n = 0; n < 4; n++) {
            const e = q + ways[n];
            for (let y = low[q], j = y * GW * GH + e; y < low[e]; y++, j += GW * GH) if (!air[j] && !shut[j]) (air[j] = 2), todo.push(j);
          }
      }
      while (todo.length) beside(todo.pop());
    }
    const airAt = (x, y, z) => (y >= sky ? 1 : x >= GX && z >= GZ && x < GX + GW && z < GZ + GH && y >= 0 ? air[(y * GH + z - GZ) * GW + x - GX] : 0),
      open = (x, y, z) => airAt(x, y, z) > 0,
      // Whether the sky is over a tile or over one of the next two on that side: what looks into a hole does not count.
      lit = (x, y, z, dx, dz) => [0, 1, 2].some((i) => airAt(x + dx * i, y, z + dz * i) == 1);
    // Whether a tile is free for us: open air with nothing in it, out of the driving and of the driver's sight.
    const free = (x, y, z) => {
      const k = K(x, y, z);
      return open(x, y, z) && !full.has(k) && !thing.has(k) && !blockedObj(k);
    };
    const inSlope = (x, y, z) => y < (soft.get(K2(x, z)) ?? -1);
    const isLand = (x, y, z) => full.has(K(x, y, z)) && y < (landTop(x, z) ?? -1);

    // Whether a part would lie in one plane with another colour where one sees it: the box both faces cover is looked at
    // in its middle and near its corners.
    const planesOf = (p) => {
      const s = shape(p);
      if (!s) return [];
      // (What does not depend on where the part is, is worked out once for its shape.)
      s.flats ??= s.planes.map(([a, b, d, e]) => {
        const m = abs(a) > 0.7 ? 0 : abs(b) > 0.7 ? 1 : 2,
          vs = s.verts.filter((v) => abs(a * v[0] + b * v[1] + d * v[2] - e) < 0.02),
          uw = [0, 1, 2].filter((i) => i != m);
        return { n: [a, b, d], m, uw, e, lo: uw.map((i) => min(...vs.map((v) => v[i]))), hi: uw.map((i) => max(...vs.map((v) => v[i]))) };
      });
      const at = [p.x, p.y, p.z];
      return s.flats.map(({ n, m, uw, e, lo, hi }) => ({ n, m, uw, D: e + n[0] * p.x + n[1] * p.y + n[2] * p.z, lo: [lo[0] + at[uw[0]], lo[1] + at[uw[1]]], hi: [hi[0] + at[uw[0]], hi[1] + at[uw[1]]] }));
    };
    const clash = (parts) => {
      const own = new Set(parts);
      // A point just before the face: hidden inside a hill or where a part of any shape reaches over it.
      const hidden = (o) => {
        const t = o.map(floor);
        return t[1] < 0 || !(open(...t) || thing.has(K(...t))) || full.has(K(...t)) || [parts, near.get(bucket(...t)) ?? []].some((list) => list.some((p) => shape(p)?.planes.every(([a, b, d, e]) => a * (o[0] - p.x) + b * (o[1] - p.y) + d * (o[2] - p.z) < e + 1e-3)));
      };
      for (const p of parts) {
        const s = shape(p);
        if (!s) continue;
        const mine = planesOf(p),
          seen = new Set([p]);
        for (let x = floor((p.x + s.lo[0]) / BUCKET); x <= floor((p.x + s.hi[0]) / BUCKET); x++)
          for (let y = floor((p.y + s.lo[1]) / BUCKET); y <= floor((p.y + s.hi[1]) / BUCKET); y++)
            for (let z = floor((p.z + s.lo[2]) / BUCKET); z <= floor((p.z + s.hi[2]) / BUCKET); z++)
              for (const list of [near.get(K(x, y, z)) ?? [], own])
                for (const q of list) {
                  if (seen.has(q) || q.color == p.color) continue;
                  seen.add(q);
                  for (const f of planesOf(q))
                    for (const e of mine) {
                      if (e.m != f.m || abs(e.D - f.D) > 0.03 || abs(e.n[0] - f.n[0]) + abs(e.n[1] - f.n[1]) + abs(e.n[2] - f.n[2]) > 0.05) continue;
                      const lo = [0, 1].map((i) => max(e.lo[i], f.lo[i])),
                        hi = [0, 1].map((i) => min(e.hi[i], f.hi[i]));
                      if (hi[0] - lo[0] < 0.05 || hi[1] - lo[1] < 0.05) continue;
                      for (const [a, b] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) {
                        const o = [0, 0, 0];
                        (o[e.uw[0]] = lo[0] + (hi[0] - lo[0]) * a), (o[e.uw[1]] = lo[1] + (hi[1] - lo[1]) * b);
                        o[e.m] = (e.D - e.n[e.uw[0]] * o[e.uw[0]] - e.n[e.uw[1]] * o[e.uw[1]]) / e.n[e.m];
                        if (!hidden(o.map((v, i) => v + e.n[i] * 0.04))) return true;
                      }
                    }
                }
      }
      return false;
    };
    // Whether parts may stand there: every tile free, or one that a block fills already (a board's other half). wade: they
    // may reach into the water, and into the slopes the land ends in.
    const buried = (x, y, z) => full.has(K(x, y, z)) || (y >= 0 && y < sky && !open(x, y, z) && !thing.has(K(x, y, z)) && !blockedObj(K(x, y, z)));
    const fits = (parts, wade = false) => parts.every((p) => E.inArea(p, c.area) && E.worldTiles(p).every(([x, y, z]) => (y < 0 ? wade : buried(x, y, z) || (wade && (isWet(x, y, z) ? !thing.has(K(x, y, z)) : inSlope(x, y, z))) || free(x, y, z))));
    // Takes a group in when all of it fits.
    const commit = (kind, why, parts, { wade = false, x, y, z } = {}) => {
      if (!parts.length || !fits(parts, wade) || clash(parts)) return false;
      const block = STOCK.Block;
      for (const p of parts) {
        for (const t of E.worldTiles(p)) p.id == block ? full.set(K(...t), p.color) : thing.add(K(...t));
        know(p);
      }
      const m = parts[parts.length >> 1];
      groups.push({ kind, why, parts, x: x ?? m.x, y: y ?? m.y, z: z ?? m.z });
      return true;
    };
    const kit = () => F.kit({ stock });
    // A scenery part of ours, or the same built from stock blocks, standing at (x, y, z).
    const TINT = { rock: { winter: 2, desert: 3 }[season] ?? 1, grass: { autumn: 3, winter: 2, desert: 3 }[season] ?? 1 };
    const scenery = (name, tint, x, y, z) => {
      const ps = stock ? E.turnAll(root.TM.autodecoNature.make(name, tint, r), r.int(0, 3)) : c.one(name, tint).map((p) => ({ ...p, rot: r.int(0, 7) / 2 }));
      return E.move(ps, x, y, z);
    };
    // Stands one on level ground, or in the water (wade).
    const stand = (kind, why, names, tint, x, z, wade = false) => {
      const h = wade ? wet.get(K2(x, z)) : groundTop.get(K2(x, z));
      if (h == null) return false;
      const ps = scenery(r.pick(names), tint, x, h, z),
        low = min(...ps.map((p) => p.y));
      for (const p of ps) for (const [a, b, d] of E.worldTiles(p)) if (b == low && (c.lane?.(a, d) || T.roadCols.has(K2(a, d)) || (wade ? wet.get(K2(a, d)) != h && groundTop.get(K2(a, d)) != h + 1 : groundTop.get(K2(a, d)) != h || full.has(K(a, h, d))))) return false;
      return commit(kind, why, ps, { wade });
    };

    // How well a place is seen from the road: 0 not at all, from out on the side (dx, dz) of it.
    const eyes = S.filter((_, i) => i % 5 == 0);
    const seen = (x, z, dx = 0, dz = 0) => {
      let v = 0;
      for (const p of eyes) {
        const a = p.x - x,
          b = p.z - z,
          d = hypot(a, b);
        if (d > 60 || d < 1 || ((dx || dz) && a * dx + b * dz < 0.15 * d)) continue;
        v += (1 - d / 60) * (-(a * p.hx + b * p.hz) / d > 0.1 ? 1 : 0.35);
      }
      return min(6, v);
    };
    // From how much of the road near by a tile is really in view: straight lines to it with nothing in them.
    const inView = (x, y, z, dx, dz) => {
      let n = 0;
      for (const p of eyes) {
        const [a, b, d] = [p.x - x, p.y + 1.5 - y, p.z - z],
          far = hypot(a, b, d);
        if (far > 80 || far < 3 || a * dx + d * dz <= 0) continue;
        let clear = true;
        for (let t = 1.5; t < far - 2 && clear; t++) {
          const k = K(floor(x + (a * t) / far), floor(y + (b * t) / far), floor(z + (d * t) / far));
          clear = !full.has(k) && !thing.has(k);
        }
        if (clear) n++;
      }
      return n;
    };
    const homes = (c.placed ?? []).filter((q) => /^(house|inn|manor|church|market|row|well|tower|castle|lighthouse|windmill|barn|pagoda|temple|fisher|home)/i.test(q.name)),
      homeNear = (x, z) => homes.reduce((d, q) => min(d, hypot(q.x - x, q.z - z)), 1e9);

    // ==== water ======================================================================================================
    // Every side of a cell of water that has land behind it: the way out to the land and the four columns along it.
    const cells = new Set(),
      shores = [];
    for (const p of pools) if (wet.has(K2(p.x - 2, p.z - 2))) cells.add(K2(p.x - 2, p.z - 2));
    for (const k of cells) {
      const [x, z] = unK2(k);
      for (const [dx, dz] of DIRS) {
        if (wet.has(K2(x + 4 * dx, z + 4 * dz))) continue;
        const line = [0, 1, 2, 3].map((i) => [dx ? (dx > 0 ? x + 3 : x) : x + i, dz ? (dz > 0 ? z + 3 : z) : z + i]);
        shores.push({ x, z, dx, dz, line, y: wet.get(k), bank: min(...line.map(([a, b]) => landTop(a + dx, b + dz) ?? 0)) });
      }
    }
    // The way the wind blows: foam gathers on the shore it blows against, reeds stand on the other.
    const wind = r() * 6.283,
      gust = noise(r, 9),
      windward = (q) => q.dx * Math.cos(wind) + q.dz * Math.sin(wind);

    // ---- waterfalls ----
    // From the water straight up the land, cell by cell: how high the bed of a stream would lie in each.
    function climb(q) {
      const beds = [];
      let last = q.y,
        filled = 0;
      for (let i = 1; i <= 9; i++) {
        const x0 = q.x + 4 * i * q.dx,
          z0 = q.z + 4 * i * q.dz;
        let top = 0,
          low = 1e9,
          ok = true;
        const hs = [];
        for (let a = 0; a < 4 && ok; a++)
          for (let b = 0; b < 4 && ok; b++) {
            const k = K2(x0 + a, z0 + b),
              h = groundTop.get(k) ?? soft.get(k);
            ok = h != null && !T.roadCols.has(k) && !c.lane?.(x0 + a, z0 + b);
            hs.push([x0 + a, z0 + b, h]);
            (top = max(top, h)), (low = min(low, slopeTop.get(k) ?? h));
          }
        if (!ok || top < last || (i > 1 && top - last > 16)) break;
        for (const [x, z, h] of hs) for (let y = h; y < top + 3 && ok; y++) ok = free(x, y, z);
        const fill = hs.reduce((n, h) => n + top - h[2], 0);
        if (!ok || (filled += fill) > 48) break;
        beds.push({ x: x0, z: z0, y: top, low, fill });
        last = top;
      }
      return beds;
    }
    function falls() {
      const found = [];
      for (const shore of shores) for (const off of [0, 1, 2, 3]) {
        const q = { ...shore, x: shore.x + (shore.dz ? off : 0), z: shore.z + (shore.dx ? off : 0) };
        let beds = climb(q);
        const step = (i) => beds[i].y - (i ? beds[i - 1].y : q.y);
        // Up to the last step worth the name (a tall one, or one of a flight of them) that has some room behind it; on from
        // there the stream runs only a little way.
        let brink = -1,
          steep = 0;
        for (let i = 0; i < min(7, beds.length - 1) && i - brink < 3; i++) if (step(i) > 1) (brink = i), (steep = max(steep, step(i)));
        if (brink < 0) continue;
        beds = beds.slice(0, brink + 1 + r.int(1, 3));
        const drop = beds[brink].y - q.y,
          at = beds[brink],
          fill = beds.reduce((n, b) => n + b.fill, 0),
          v = seen(at.x + 2, at.z + 2, -q.dx, -q.dz);
        if (drop < 5 || v < 0.4) continue;
        // (Nobody makes a tall waterfall down a shaft no driver looks into: the upper half of its sheet has to be in view.)
        const tall = beds.slice(0, brink + 1).reduce((m, _, i) => (step(i) > step(m) ? i : m), 0),
          t = beds[tall],
          views = inView(t.x + 2 - 3 * q.dx, t.y - min(3, step(tall) / 2), t.z + 2 - 3 * q.dz, -q.dx, -q.dz);
        if (views < 2 && step(tall) > 5) continue;
        found.push({ q, beds, brink, drop, v: v * 2 + min(12, drop) + min(8, steep) + min(10, views) - fill * 0.06 - brink + r() * 2 });
      }
      found.sort((a, b) => b.v - a.v);
      const made = [];
      for (const f of found) {
        if (made.length >= (S.length > 400 ? 2 : 1)) break;
        if (made.some(([x, z]) => hypot(x - f.q.x, z - f.q.z) < 50)) continue;
        if (fall(f)) made.push([f.q.x, f.q.z]);
      }
    }
    function fall({ q, beds, brink, drop }) {
      const k = kit(),
        { dx, dz } = q,
        l = dx ? 2 : 0,
        o = -(dx || dz), // the sheets look back at the water
        u0 = dx ? q.z : q.x,
        flows = [];
      // A cell of water lying on its bed, and one hanging down a face.
      const lie = (x, y, z, lip) => {
        const edge = dx + dz > 0 ? 0 : 3; // where it goes over
        if (WATER) k.parts.push({ id: WATER, x: x + 2, y, z: z + 2, rot: 0, axis: 0, color: 0 });
        for (let i = 0; i < 4; i++) if (!WATER || (lip && i == edge)) k.beam(l, 2 - l, dx ? x + i : x, y, dz ? z + i : z, 4, WATER ? WHITE : NAVY);
      };
      // Tries a piece of ground in the colours that may be right there, and keeps the first that shares no plane with another.
      const ground = (piece, x, y, z, colours) => {
        const at = k.parts.length;
        for (const v of colours) {
          k.parts.length = at;
          k.put(piece, x, y, z, v);
          if (!clash(k.parts.slice(at))) return;
        }
      };
      let last = q.y;
      const wide = [];
      for (const b of beds) {
        // Rock under the bed where the land is lower.
        for (let y = b.low; y < b.y; y++) {
          const had = [0, 5, 10, 15].map((i) => full.get(K(b.x + (i & 3), y, b.z + (i >> 2)))).filter((v) => v);
          ground(solid('Block', [4, 1, 4]), b.x, y, b.z, [...had, rock, c.theme.ground]);
        }
        // Where the land beside it is lower, a bank of rock keeps the water in.
        for (const e of [-1, 4]) {
          const beside = [0, 1, 2, 3].map((i) => (dx ? [b.x + i, b.z + e] : [b.x + e, b.z + i])).map(([x, z]) => (wet.has(K2(x, z)) ? 0 : (groundTop.get(K2(x, z)) ?? slopeTop.get(K2(x, z)) ?? 0))),
            low = min(...beside);
          if (low >= b.y) continue;
          if (b.y >= 3) for (let y = b.y - 3; y > low - 4 && y > -4; y -= 4) ground(solid('Block', dx ? [4, 4, 1] : [1, 4, 4]), dx ? b.x : b.x + e, max(0, y), dx ? b.z + e : b.z, [rock, c.theme.ground]);
          else for (let y = low; y <= b.y; y++) ground(solid('Block', [4, 1, 4]), dx ? b.x : b.x + (e < 0 ? -4 : 4), y, dx ? b.z + (e < 0 ? -4 : 4) : b.z, [rock, c.theme.ground]);
        }
        lie(b.x, b.y, b.z, b.y > last);
        const step = b.y - last,
          face = dx ? (dx > 0 ? b.x : b.x + 4) : dz > 0 ? b.z : b.z + 4,
          s = k.side(l, o, face, u0, 0);
        if (step && b.y < 4) for (let y = last; y < b.y; y++) s.boardH(0, y, 4, WATER ? WHITE : NAVY);
        else if (step) {
          // The sheet hangs from the brink; what is longer than a low step goes on in the ground under it.
          const foot = min(last, b.y - 4);
          if (WATER)
            for (let y = b.y - 4; y > foot - 4; y -= 4) {
              const [x, , z] = s.at(face, 0, 2);
              k.parts.push({ id: WATER, x, y: max(foot, y) + 2, z, rot: 0, axis: dx ? (o > 0 ? 2 : 3) : o > 0 ? 4 : 5, color: 0 });
            }
          // White water in it: from the brink down in one of the middle columns, up from the foot in the other, and at the
          // foot of a tall one it is white at an edge too.
          const rows = [];
          for (let y = foot; y + 4 <= b.y; y += 4) rows.push(y);
          const n = rows.length,
            one = 1 + (flows.length % 2);
          if ((b.y - foot) % 4) rows.push(b.y - 4);
          for (const [i, y] of rows.entries()) {
            const row = min(i, n - 1); // (the last may overlap the one below it: both have one colour then)
            for (let u = 0; u < 4; u++) {
              const white = u == one ? row >= floor(n * 0.4) : u == 3 - one ? n > 1 && row <= floor(n * 0.4) : n > 2 && u == 3 * (one - 1) && row < n / 4;
              if (white || !WATER) s.boardV(u, y, 4, white ? WHITE : NAVY);
            }
          }
          if (step > 3) wide.push([s, last, b.y]);
        }
        flows.push([b, last]);
        last = b.y;
      }
      if (!commit('waterfall', `a stream comes down ${drop} layers from its spring to the water`, k.parts, { wade: true, x: beds[brink].x + 2, y: q.y, z: beds[brink].z + 2 })) return false;
      // Rock standing out on both sides of the sheet.
      for (const [s, y0, y1] of wide)
        for (const e of [-4, 4])
          for (let y = y1 - 4; y >= y0; y -= 4) {
            const n = kit(),
              t = n.side(s.l, s.out, s.face, u0, 0);
            t.plate(e, y, rock, 1);
            if (backed(t, e, y, 4, 4) > 11) commit('wet rock', 'rock the water has laid bare beside the fall', n.parts);
          }
      // Foam where it falls in, and stones in it.
      const foot = [q.x + 2, q.z + 2],
        side = (a, b) => [floor(foot[0] - dx * a + dz * b), floor(foot[1] - dz * a + dx * b)];
      if (beds[0].y - q.y >= 4 || brink == 0) for (const [a, b] of [[0, -4], [0, 4], [2, 5]]) if (r() < 0.75) stand('stone in the water', 'a stone at the foot of the fall', ['Rock', 'RockSmall'], TINT.rock, ...side(a, b), true);
      for (let n = 0; n < 14; n++) {
        const m = kit(),
          [x, z] = side(r.int(-2, 5), r.int(-4, 4));
        if (WATER) {
          if (n < 5) floe(m, x, z, 2);
        } else foamAt(m, x, z, dx ? 2 : 0);
        commit('foam', 'white water at the foot of the fall', m.parts, { wade: true });
      }
      // Stones along the stream, at the spring most of all.
      for (const [i, [b]] of flows.entries())
        for (const e of [-2, 5]) if (i >= brink && (i == flows.length - 1 || r() < 0.5)) stand('stone', 'a stone at the edge of the stream', ['Rocks', 'Rock', 'RockSmall'], TINT.rock, ...(dx ? [b.x + r.int(0, 3), b.z + e] : [b.x + e, b.z + r.int(0, 3)]));
      const end = beds[beds.length - 1];
      for (const [a, b] of [[4, 0], [3, 2], [3, -3], [5, 1], [5, -2]]) stand('stone', 'the stream springs from under these rocks', ['Rocks', 'Rock', 'RockSmall'], TINT.rock, end.x + 2 + a * dx + b * dz, end.z + 2 + a * dz + b * dx);
      return true;
    }
    // How many tiles of rock there are right behind w by h tiles of a side, from (u, v).
    function backed(s, u, v, w, h, p = 0) {
      let n = 0;
      for (let i = 0; i < w; i++)
        for (let j = 0; j < h; j++) {
          const [x, y, z] = s.at(s.back(p, 1), v + j, u + i);
          if (full.has(K(x, y, z))) n++;
        }
      return n;
    }

    // ---- foam and ice ----
    // A plank of it on the water, 4 long along l from (x, z): all four tiles have to be water, or land that hides them.
    function foamAt(k, x, z, l) {
      const y = [0, 1, 2, 3].map((i) => wet.get(l == 0 ? K2(x + i, z) : K2(x, z + i))).find((v) => v != null);
      if (y != null) k.beam(l, 2 - l, x, y, z, 4, WHITE);
      return y != null;
    }
    // On our own water, whose face lies too low for a plank: flat white mounds in it that run into each other.
    function floe(k, x, z, n) {
      const free = (x, z) => [0, -1].every((a) => [0, -1].every((b) => wet.has(K2(x + a, z + b)) && !thing.has(K(x + a, wet.get(K2(x + a, z + b)), z + b))));
      if (!free(x, z)) return false;
      const at = new Set(); // (one mound on a tile)
      for (let i = 0; i < n; i++) {
        const [u, w] = i ? [x + r.int(-1, 1), z + r.int(-1, 1)] : [x, z];
        if (free(u, w) && !at.has(K2(u, w))) at.add(K2(u, w)), k.parts.push(...scenery('SnowPile', 1, u, wet.get(K2(x, z)), w));
      }
      return true;
    }
    const onWater = (x, z, l) => [0, 1, 2, 3].every((i) => wet.has(l == 0 ? K2(x + i, z) : K2(x, z + i)));
    function foam() {
      const kind = winter ? 'ice' : 'foam',
        why = winter ? 'ice along the shore' : 'the wind drives the waves against this shore';
      for (const q of shores) {
        const w = windward(q),
          v = gust(q.x, q.z);
        if (WATER) {
          // Ice only: floes along the shore in some bays, fewer farther out.
          if (winter && v > 0.3) for (const [out, p] of [[2, 0.6], [4, 0.35], [7, 0.12]]) {
            const k = kit(),
              [x, z] = q.line[0],
              u = r.int(0, 3);
            if (r() < p && floe(k, x - q.dx * out + (q.dx ? 0 : u), z - q.dz * out + (q.dx ? u : 0), out < 5 ? r.int(3, 6) : 2)) commit('ice', why, k.parts, { wade: true });
          }
          continue;
        }
        if (winter ? v < 0.22 : w < 0.1 || v < 0.3) continue;
        const l = q.dx ? 2 : 0,
          [x0, z0] = q.line[0],
          put = (out, u, along) => {
            const k = kit(),
              x = x0 - q.dx * out + (l == 0 ? u : 0),
              z = z0 - q.dz * out + (l == 2 ? u : 0);
            // across: from under the bank out over the water
            if (along ? onWater(x, z, l) : true) foamAt(k, along ? x : x - (q.dx > 0 ? 3 : 0), along ? z : z - (q.dz > 0 ? 3 : 0), along ? l : 2 - l);
            return commit(kind, why, k.parts, { wade: true });
          };
        put(0, 0, true);
        // Tongues out from it, and now and then a line of it a little way off.
        for (let u = 0; u < 4; u++) if (r() < (winter ? 0.45 : 0.3)) put(-r.int(1, 2), u, false);
        if (r() < (winter ? 0.6 : 0.25)) put(1, r.int(-2, 2), true);
        if (r() < (winter ? 0.22 : 0.1)) put(r.int(3, 4), r.int(-2, 2), true);
      }
    }

    // ---- reeds, piers, stepping stones ----
    function reeds() {
      if (winter || stock) return; // (the main game has no block as thin as a reed)
      const thick = noise(r, 11);
      let n = 0;
      for (const q of shores) {
        if (windward(q) > -0.1 || q.bank > q.y + 2 || thick(q.x, q.z) < 0.5 || n > 26) continue;
        for (let t = r.int(2, 4); t > 0; t--) {
          const [x, z] = r.pick(q.line),
            d = r.int(0, 1),
            a = x - q.dx * d,
            b = z - q.dz * d;
          if (stand('reeds', 'reeds in the still water of the lee shore', ['Tuft'], TINT.grass, a, b, true)) n++;
        }
      }
    }
    function piers() {
      if (story.kind != 'town' && !story.afloat?.length) return;
      const spots = [];
      for (const q of shores) {
        const d = homeNear(q.x, q.z);
        if (d > 44 || q.bank != q.y + 1 || q.line.some(([x, z]) => (landTop(x + q.dx, z + q.dz) ?? 99) != q.bank)) continue;
        // How far out the water reaches in front of it, and a cell to each side.
        let n = 0;
        while (n < 6 && [-1, 0, 1].every((e) => wet.has(K2(q.x - 4 * n * q.dx + 4 * e * q.dz, q.z - 4 * n * q.dz + 4 * e * q.dx)))) n++;
        if (n >= 2) spots.push([d * 0.2 - min(4, n) * 2 - seen(q.x, q.z), q, n]);
      }
      spots.sort((a, b) => a[0] - b[0]);
      const made = [];
      for (const [, q, n] of spots) {
        if (made.some(([x, z]) => hypot(q.x - x, q.z - z) < 26)) continue;
        const k = kit(),
          long = min(14, 4 * n - r.int(1, 2)),
          l = q.dx ? 2 : 0,
          y = q.y + 1,
          [x0, z0] = q.line[0];
        for (let i = -1; i < long; i++) k.beam(l, 2 - l, x0 - q.dx * i, y, z0 - q.dz * i, 4, WOOD);
        // Posts on both sides, the outer ones high enough to tie a boat to.
        for (let i = 3; i < long + 2; i += 5)
          for (const e of [0, 4]) {
            const at = min(i, long - 1),
              x = x0 + (q.dx > 0 ? 1 : 0) * (q.dx ? 1 : 0) - q.dx * at + (l == 0 ? e : 0),
              z = z0 + (q.dz > 0 ? 1 : 0) * (q.dz ? 1 : 0) - q.dz * at + (l == 2 ? e : 0);
            k.rod(1, x, 0, z, y + (at == long - 1 || at < 4 ? 2 : 1), 3);
          }
        if (commit('pier', 'the people of the houses near by keep their boats here', k.parts, { wade: true }) && made.push([q.x, q.z]) > (story.afloat?.length > 1 ? 1 : 0)) break;
      }
    }
    function stepping() {
      // From every shore straight over the water: land again within three cells, on an island of its own.
      const island = (x, z) => {
        const todo = [[x, z]],
          got = new Set([K2(x, z)]);
        for (let i = 0; i < todo.length; i++) {
          if (todo.length > 160) return false;
          for (const [a, b] of DIRS) {
            const n = K2(todo[i][0] + a, todo[i][1] + b);
            if (!got.has(n) && !wet.has(n)) got.add(n), todo.push([todo[i][0] + a, todo[i][1] + b]);
          }
        }
        return true;
      };
      const ways = [];
      for (const q of shores) {
        for (let n = 1; n < 4; n++) {
          const x = q.x - 4 * n * q.dx,
            z = q.z - 4 * n * q.dz;
          if (wet.has(K2(x, z))) continue;
          if (landTop(x, z) != null && q.bank <= q.y + 2 && island(x + 1, z + 1) && !island(q.x + 4 * q.dx, q.z + 4 * q.dz)) ways.push([n - seen(q.x, q.z) * 0.3, q, n]);
          break;
        }
      }
      ways.sort((a, b) => a[0] - b[0]);
      if (!ways.length) return;
      const [, q, n] = ways[0],
        parts = [];
      let stones = 0;
      for (let i = 0; i < 4 * n; i += stock ? 4 : 2) {
        const u = r.int(1, 2),
          ps = scenery(stock ? 'RockSmall' : r.pick(['RockFlat', 'RockSmall']), TINT.rock, q.line[0][0] - q.dx * (i + (stock ? 2 : 0)) + (q.dz ? u : 0), q.y, q.line[0][1] - q.dz * (i + (stock ? 2 : 0)) + (q.dx ? u : 0));
        if (fits(ps, true)) parts.push(...ps), stones++;
      }
      if (stones > n) commit('stepping stones', 'the way over to the island', parts, { wade: true });
    }

    // ==== walls ======================================================================================================
    // Straight faces of rock in the land with nothing before them: {side, u, v, w, h, colour, x, z, dx, dz}.
    function walls() {
      const planes = new Map();
      for (const [k, colour] of full) {
        if (colour == c.theme.ground) continue;
        const x = floor(k / 67108864) - 4096,
          y = (k % 8192) - 1024,
          z = (floor(k / 8192) % 8192) - 4096;
        if (!isLand(x, y, z)) continue;
        for (const [i, [dx, dz]] of DIRS.entries()) {
          if (!free(x + dx, y, z + dz) || !lit(x + dx, y, z + dz, dx, dz)) continue;
          const face = i == 0 ? x + 1 : i == 1 ? x : i == 2 ? z + 1 : z,
            id = i * 16384 + face + 8192;
          let q = planes.get(id);
          if (!q) planes.set(id, (q = { i, face, at: new Map() }));
          const u = dx ? z : x;
          if (!q.at.has(u)) q.at.set(u, new Map());
          q.at.get(u).set(y, colour);
        }
      }
      const list = [];
      for (const { i, face, at } of planes.values()) {
        const [dx, dz] = DIRS[i];
        for (;;) {
          // The largest rectangle of one colour that is left in this plane.
          let best = null;
          for (const [u, ys] of at)
            for (const [y, colour] of ys) {
              if (ys.get(y - 1) == colour) continue;
              let h = 0;
              while (ys.get(y + h) == colour) h++;
              for (let w = 1, m = h; m >= 3; w++) {
                if (w >= 5 && w * m > (best?.area ?? 17)) best = { area: w * m, u, v: y, w, h: m, colour };
                const col = at.get(u + w);
                let n = 0;
                while (col && n < m && col.get(y + n) == colour) n++;
                m = n;
              }
            }
          if (!best) break;
          for (let a = 0; a < best.w; a++) for (let b = 0; b < best.h; b++) at.get(best.u + a).delete(best.v + b);
          const m = best.u + best.w / 2;
          list.push({ ...best, i, face, dx, dz, x: dx ? face : m, z: dx ? m : face });
        }
      }
      return list;
    }
    // Whether a wall goes up to the edge of the land, but for the earth and the grass on it.
    const toEdge = (q) => [0, floor(q.w / 2), q.w - 1].every((i) => {
      const [x, z] = [q.dx ? q.face - (q.dx > 0 ? 1 : 0) : q.u + i, q.dz ? q.face - (q.dz > 0 ? 1 : 0) : q.u + i];
      return (landTop(x, z) ?? 99) - q.v - q.h <= 2;
    });
    const sideOf = (k, q) => k.side(q.dx ? 2 : 0, q.dx || q.dz, q.face, 0, 0);

    // A wall somebody built: every other row of its stones stands out a little, joints set off against each other, a
    // coping along its top, a buttress now and then where it is high, a door into the hill where the houses are.
    function masonry(q) {
      const top = q.v + q.h,
        s0 = kit(),
        s = sideOf(s0, q),
        ends = q.u + q.w;
      let n = 0;
      const lay = (kind, why, draw) => {
        const k = kit();
        draw(sideOf(k, q));
        return commit(kind, why, k.parts) && ++n;
      };
      // The door and the buttresses first, the stones go round them.
      const taken = [];
      if (q.w >= 14 && q.h >= 6 && !cellar && homeNear(q.x, q.z) < 40) {
        const u = floor(q.u + q.w / 2) - 2 + r.int(-2, 2),
          sill = [0, 1, 2, 3].every((i) => {
            const [x, , z] = s.at(s.back(1, 1), 0, u + i);
            return groundTop.get(K2(x, z)) == q.v;
          });
        if (sill && lay('cellar door', 'a cellar dug into the hill behind the houses', (t) => {
          for (const e of [1, 2]) t.boardV(u + e, q.v, 4, WOOD);
          for (const e of [1, 3]) t.fin(u + e, q.v, 4, q.colour);
          t.shelf(u, q.v + 4, 4, q.colour);
        })) (cellar = true), taken.push([u - 1, u + 5]);
      }
      if (q.h >= 7 && q.w >= 12) {
        const gap = r.int(11, 14),
          many = max(1, floor((q.w - 4) / gap)),
          from = q.u + (q.w - (many - 1) * gap - 4) / 2;
        for (let i = 0; i < many; i++) {
          const u = floor(from + i * gap);
          if (taken.some(([a, b]) => u < b && u + 4 > a)) continue;
          // In two steps: the outer one ends two or three layers under the inner.
          const high = q.h - 1,
            low = high - r.int(2, min(3, q.h - 5));
          if (lay('buttress', 'holds the wall against the hill', (t) => {
            for (const [p, up] of [[1, high], [2, low]]) for (let v = up - 4; v > -4; v -= 4) t.plate(u, q.v + max(0, v), q.colour, p);
          })) taken.push([u, u + 4]);
        }
      }
      for (let y = q.v + 1; y < top - 1; y += 2) {
        const off = ((y - q.v) >> 1) % 2 ? 0 : 3;
        for (let u = q.u + off; u + 4 <= ends; u += r.int(5, 6)) {
          if (taken.some(([a, b]) => u < b && u + 4 > a) || r() < 0.12) continue;
          lay('masonry', 'a wall of laid stone holds the ground beside the road', (t) => t.boardH(u, y, 4, q.colour));
        }
      }
      // The coping: over the top row, or right under the earth where that comes first.
      if (toEdge(q)) for (let u = q.u; u < ends; u += 4) lay('coping', 'the wall ends in a coping', (t) => t.shelf(min(u, ends - 4), top, 4, q.colour));
      return n;
    }

    // Rock as it breaks: slabs a tile proud of the face at different heights, some with a second one below, and what has
    // come down from there lying under it.
    function crags(q) {
      if (q.h < 4) return 0;
      const gap = noise(r, 7),
        made = [];
      const slab = (u, v, p) => {
        const k = kit();
        sideOf(k, q).plate(u, v, q.colour, p);
        return supported(k.parts) && commit('crag', 'the rock face is broken up by slabs that stood fast', k.parts);
      };
      for (let v0 = q.v; v0 + 4 <= q.v + q.h; v0 += r.int(5, 8))
        for (let u = q.u + r.int(0, 3); u + 4 <= q.u + q.w; u += r.int(4, 8)) {
          if (gap(u, v0 * 1.3 + q.face) < 0.4) continue;
          const v = min(q.v + q.h - 4, v0 + (r() < 0.5 ? 0 : r.int(0, 3)));
          if (!slab(u, v, 1)) continue;
          made.push(u);
          // A second one lower down beside it, now and then standing out further.
          const e = u + r.pick([-2, -1, 1, 2]),
            w = v - r.int(2, 4);
          if (w >= q.v && r() < 0.5 && e >= q.u && e + 4 <= q.u + q.w) slab(e, w, r() < 0.4 ? 2 : 1);
        }
      // What fell lies where the face has given way, and grass has grown between.
      if (made.length)
        for (let t = min(4, 1 + floor(q.w / 14)); t > 0; t--) {
          const s = sideOf(kit(), q),
            u = r.int(q.u, q.u + q.w),
            at = (p, e) => {
              const [x, , z] = s.at(s.back(p, 1), 0, u + e);
              return [x, z];
            };
          if (stand('fallen rock', 'fallen from the face above', ['Rocks', 'Rock', 'RockSmall'], TINT.rock, ...at(4, 0))) {
            stand('fallen rock', 'fallen from the face above', ['RockSmall'], TINT.rock, ...at(6, 3));
            if (!stock && !winter) for (const e of [-3, 2, 4]) stand('grass', 'grass between the fallen stones', ['Tuft'], TINT.grass, ...at(r.int(2, 5), e));
          }
        }
      return made.length;
    }
    // Whether every plate has a wall right behind most of it.
    function supported(parts) {
      return parts.every((p) => {
        const ts = E.worldTiles(p);
        let most = 0;
        for (const [dx, dz] of DIRS) most = max(most, ts.filter(([x, y, z]) => full.has(K(x + dx, y, z + dz))).length);
        return most >= 12;
      });
    }
    let cellar = false;
    function dress() {
      const rate = (q) => {
        const v = seen(q.x, q.z, q.dx, q.dz);
        return v < 0.15 ? 0 : v * Math.sqrt(q.area);
      };
      const list = walls().map((q) => [rate(q), q]).filter((q) => q[0]).sort((a, b) => b[0] - a[0]);
      let left = min(1400, 260 + S.length * 1.6) * ((c.precision ?? 2) > 2 ? 2.5 : 1);
      for (const [, q] of list) {
        if (left <= 0) break;
        const d = roadDist(q.x + q.dx * 2, q.z + q.dz * 2),
          built = story.kind != 'wild' && q.w >= 6 && q.h <= 11 && (d <= 7 || homeNear(q.x, q.z) < 16);
        left -= built ? masonry(q) : crags(q);
      }
      return list.map((q) => q[1]);
    }

    // ==== what hangs down ============================================================================================
    function hanging(faces) {
      const where = noise(r, 6),
        why = winter ? 'melting snow freezes at the lip' : desert ? 'roots hang from the edge' : 'ivy hangs from the edge';
      let left = 26 + floor(S.length / 12);
      // One strand down a side from the layer top: ivy is a board, icicles and roots are rods.
      const strand = (s, u, top, len) => {
        if (winter || desert) s.rodV(u, top - len, len, winter ? 2 : 3);
        else s.boardV(u, top - max(4, len), max(4, len), GREEN);
      };
      // The lips of what hangs over, rock or a bridge: a full tile with air beside it and under it, two tiles deep.
      const lips = [];
      for (const k of full.keys()) {
        const x = floor(k / 67108864) - 4096,
          y = (k % 8192) - 1024,
          z = (floor(k / 8192) % 8192) - 4096;
        if (y < 4 || !(isLand(x, y, z) || (roadDist(x, z) <= 3 && y < c.roadLayerNear(x, z)))) continue;
        let deep = 0;
        while (deep < 5 && free(x, y - 1 - deep, z)) deep++;
        if (deep < 2) continue;
        for (const [dx, dz] of DIRS) if (free(x + dx, y, z + dz) && free(x + dx, y - 1, z + dz) && free(x - dx, y - 1, z - dz) && lit(x + dx, y - 1, z + dz, dx, dz)) lips.push([x, y, z, dx, dz, deep]);
      }
      for (const [x, y, z, dx, dz, deep] of lips) {
        if (left <= 0) break;
        if (where(x + y * 3, z) < 0.55 || r() < 0.4 || seen(x, z) < 0.3) continue;
        const k = F.kit({ stock: true }), // (icicles are the main game's white rods, blue at their upper end, in both modes)
          s = k.side(dx ? 2 : 0, dx || dz, dx ? (dx > 0 ? x + 1 : x) : dz > 0 ? z + 1 : z, 0, 0);
        strand(s, dx ? z : x, winter || desert ? y : y + 1, winter || desert ? r.int(1, min(3, deep)) : 4);
        if (commit(winter ? 'icicles' : desert ? 'roots' : 'ivy', why, k.parts)) left--;
      }
      // And over the brink of rock faces, in a few places only.
      for (const q of faces) {
        if (left <= 0) break;
        if (q.h < 5 || r() < 0.45 || desert || !toEdge(q)) continue;
        // A tongue of it, longest in the middle, hanging from under the edge of the grass or the snow.
        const n = r.int(3, min(6, q.w)),
          from = r.int(q.u, q.u + q.w - n),
          most = min(q.h - 1, r.int(4, 8)),
          brink = q.v + q.h,
          strands = [];
        for (let i = 0; i < n; i++) {
          const k = kit(),
            s = sideOf(k, q),
            [x, , z] = s.at(s.back(0, 1), 0, from + i),
            over = min(2, max(0, (landTop(x, z) ?? brink) - brink)),
            foot = brink - max(4 - over, floor(most * (1 - ((2 * i + 1) / n - 1) ** 2) + r() * 2));
          s.boardV(from + i, foot, brink + over - foot, winter ? WHITE : GREEN);
          if (fits(k.parts) && !clash(k.parts)) strands.push(...k.parts);
        }
        // (One or two alone would look like something stuck on.)
        if (strands.length > 2 && commit(winter ? 'snow' : 'ivy', winter ? 'snow has slid over the brink' : 'ivy hangs from the brink', strands)) left -= strands.length;
      }
    }

    falls();
    piers();
    stepping();
    foam();
    reeds();
    hanging(dress());
    return groups;
  }

  root.TM.autodecoFinish = { plan };
})();
