// Auto deco's builder: makes things out of stock blocks the way a person sculpts them, not from a list of ready-made
// ones. Loaded before tm_autodeco.js (and by tools/autodeco/bench.js in Node).
//
// A thing starts as a body plan with its proportions, pose, size and colours drawn at random within what suits it
// (KINDS below: beasts of many kinds, houses, churches, castles, temples, pagodas, pyramids, ships...), so no two come
// out alike. The plan is a solid: a function that gives the distance to its surface and its colour at any point. sculpt()
// then covers that solid with blocks on single tiles, in all 24 turns: at every step the block that adds most of the
// shape without sticking out of it, slopes and corners included, so the surface follows the shape instead of stepping.
//
// Kept true for every build:
// - one solid piece standing on the ground: whatever no chain of touching blocks joins to the ground is left out;
// - no flicker: two blocks of different colours never show faces in the same plane over each other.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const SOLIDS = root.TM_AUTODECO.solids;
  const C = { grey: 1, white: 2, sand: 3, black: 32, red: 33, orange: 34, yellow: 35, green: 36, teal: 37, navy: 38, purple: 39, brown: 40 };
  const { hypot: hyp, abs, max, min, floor, sqrt, sin, cos, PI } = Math;

  // ==== sets and maps of tiles =======================================================================================
  // A Set and a Map for numbers only (the keys of tiles, engine.K), several times as quick as the built-in ones with big
  // numbers: open addressing in typed arrays. They keep the order things were put in, as the built-in ones do. Up to eight
  // tiles over each other lie side by side. Not for NaN or infinite numbers.
  class KeySet {
    constructor(from) {
      this.size = 0;
      this.made = 0; // things ever put in: their number in the order
      this.used = 0; // places taken in the table, deleted ones too
      this.order = new Float64Array(16);
      this.table = new Float64Array(64).fill(NaN); // NaN: free, Infinity: deleted
      this.nth = new Int32Array(64);
      if (from) for (const k of from) this.add(k);
    }
    place(k) {
      const t = this.table,
        mask = t.length - 1;
      let h = Math.imul(((k / 4294967296) | 0) + 0x5bd1 * ((k | 0) >>> 3), 0x9e3779b1);
      h = ((((h ^ (h >>> 15)) << 3) | (k & 7)) & mask) >>> 0;
      for (;;) {
        const v = t[h];
        if (v === k) return h;
        if (v !== v) return -1 - h;
        h = (h + 1) & mask;
      }
    }
    has(k) {
      return this.place(k) >= 0;
    }
    room() {
      const old = this.table,
        nth = this.nth;
      let n = old.length;
      while (this.size * 5 > n) n *= 2; // at most two fifths full
      this.table = new Float64Array(n).fill(NaN);
      this.nth = new Int32Array(n);
      for (let i = 0; i < old.length; i++) {
        const k = old[i];
        if (!(k < Infinity)) continue;
        const h = -1 - this.place(k);
        (this.table[h] = k), (this.nth[h] = nth[i]);
      }
      this.used = this.size;
    }
    // Its number in the order, put in if it is new.
    put(k) {
      let h = this.place(k);
      if (h >= 0) return this.nth[h];
      if (k !== k) throw new Error('no number');
      if (this.used * 5 >= this.table.length * 2) this.room(), (h = this.place(k));
      h = -1 - h;
      const n = this.made++;
      if (n == this.order.length) {
        const more = new Float64Array(2 * n);
        more.set(this.order);
        this.order = more;
      }
      (this.table[h] = k), (this.nth[h] = n), (this.order[n] = k);
      this.size++, this.used++;
      return n;
    }
    add(k) {
      this.put(k);
      return this;
    }
    delete(k) {
      const h = this.place(k);
      if (h < 0) return false;
      this.table[h] = Infinity;
      this.order[this.nth[h]] = NaN;
      this.size--;
      return true;
    }
    clear() {
      this.size = this.made = this.used = 0;
      this.table.fill(NaN);
    }
    forEach(go) {
      for (let i = 0; i < this.made; i++) if (this.order[i] === this.order[i]) go(this.order[i], this.order[i], this);
    }
    *keys() {
      for (let i = 0; i < this.made; i++) if (this.order[i] === this.order[i]) yield this.order[i];
    }
    values() {
      return this.keys();
    }
    [Symbol.iterator]() {
      return this.keys();
    }
  }
  class KeyMap extends KeySet {
    constructor(from) {
      super();
      this.vals = [];
      if (from) for (const [k, v] of from) this.set(k, v);
    }
    get(k) {
      const h = this.place(k);
      return h < 0 ? undefined : this.vals[this.nth[h]];
    }
    set(k, v) {
      this.vals[this.put(k)] = v;
      return this;
    }
    delete(k) {
      const h = this.place(k);
      if (h >= 0) this.vals[this.nth[h]] = undefined;
      return super.delete(k);
    }
    clear() {
      super.clear();
      this.vals.length = 0;
    }
    forEach(go) {
      for (let i = 0; i < this.made; i++) if (this.order[i] === this.order[i]) go(this.vals[i], this.order[i], this);
    }
    *values() {
      for (let i = 0; i < this.made; i++) if (this.order[i] === this.order[i]) yield this.vals[i];
    }
    *entries() {
      for (let i = 0; i < this.made; i++) if (this.order[i] === this.order[i]) yield [this.order[i], this.vals[i]];
    }
    [Symbol.iterator]() {
      return this.entries();
    }
  }
  root.TM.autodecoKeys = { KeySet, KeyMap };

  // ==== from a solid to blocks =======================================================================================
  const H = 0.5; // the shape is looked at every half tile
  let table = null;
  function pieces() {
    if (table) return table;
    const planeIds = new Map();
    table = [...SOLIDS, ...rounds(), ...smalls()].map(([id, rot, axis, vs, ps, own]) => {
      const verts = [],
        planes = [];
      for (let i = 0; i < vs.length; i += 3) verts.push([vs[i], vs[i + 1], vs[i + 2]]);
      for (let i = 0; i < ps.length; i += 4) planes.push([ps[i], ps[i + 1], ps[i + 2], ps[i + 3]]);
      const lo = [0, 1, 2].map((i) => min(...verts.map((v) => v[i]))),
        hi = [0, 1, 2].map((i) => max(...verts.map((v) => v[i]))),
        thin = own == 'small' || id == root.TM_AUTODECO.stock.BlockBridge;
      const inside = (p, slack) => planes.every(([a, b, c, k]) => a * p[0] + b * p[1] + c * p[2] <= k + slack);
      const pts = [],
        faces = [];
      const from = (i) => floor(lo[i] / H) - 1,
        to = (i) => floor(hi[i] / H) + 1;
      for (let i = from(0); i <= to(0); i++) for (let j = from(1); j <= to(1); j++) for (let k = from(2); k <= to(2); k++) if (inside([(i + 0.5) * H, (j + 0.5) * H, (k + 0.5) * H], own == 'small' ? 0.24 : thin ? 0.06 : 0.02)) pts.push([i, j, k]);
      // Points over each face, on the same lattice for every block, to tell when two faces lie in one plane.
      for (const [a, b, c, k] of planes) {
        const n = [a, b, c],
          m = [0, 1, 2].reduce((q, i) => (abs(n[i]) > abs(n[q]) + 1e-3 ? i : q), 0),
          [u, w] = [0, 1, 2].filter((i) => i != m),
          name = n.map((v) => Math.round(v * 100)).join();
        if (!planeIds.has(name)) planeIds.set(name, planeIds.size);
        for (let i = floor(lo[u]); i < hi[u]; i++)
          for (let j = floor(lo[w]); j < hi[w]; j++) {
            const p = [0, 0, 0];
            p[u] = i + 0.5;
            p[w] = j + 0.5;
            p[m] = (k - n[u] * p[u] - n[w] * p[w]) / n[m];
            if (inside(p, 0.02)) faces.push([planeIds.get(name), p[0], p[1], p[2], a, b, c]);
          }
      }
      const far = [...verts, ...planes.map(([a, b, c, k]) => {
        const on = verts.filter((v) => abs(a * v[0] + b * v[1] + c * v[2] - k) < 0.02);
        return [0, 1, 2].map((i) => on.reduce((s, v) => s + v[i], 0) / on.length);
      }), [0, 1, 2].map((i) => verts.reduce((s, v) => s + v[i], 0) / verts.length)];
      return { id, rot, axis, verts, planes, pts, faces, far, lo, hi, own };
    });
    return table;
  }
  // Parts sculpt() does not use but buildings do. Quarter circles of the main game, a tile thick: 188 a quarter of a disc,
  // 155 what is left of the square round it (here as the half square it lies in; a solid of the table has no hollows).
  function rounds() {
    const S = root.TM_AUTODECO.stock,
      arc = [];
    for (let i = 0; i <= 8; i++) arc.push([2 - 4 * sin((i * PI) / 16), 2 - 4 * cos((i * PI) / 16)]);
    return turned(S.BlockOuterCorner, [[2, 2], ...arc], 1, 'round').concat(turned(S.BlockInnerCorner, [[-2, -2], [2, -2], [-2, 2]], 1, 'round'));
  }
  // A prism over the outline [[x, z] ...] (convex), h high, in all 24 turns.
  function turned(id, outline, h, own) {
    const out = [];
    root.TM_DATA.rotations.forEach((turns, axis) => turns.forEach((M, rot) => {
      const go = ([x, y, z]) => [0, 1, 2].map((i) => Math.round((M[3 * i] * x + M[3 * i + 1] * y + M[3 * i + 2] * z) * 1000) / 1000 + 0);
      const area = outline.reduce((s, [x, z], i) => s + x * outline[(i + 1) % outline.length][1] - z * outline[(i + 1) % outline.length][0], 0);
      const verts = outline.flatMap(([x, z]) => [...go([x, 0, z]), ...go([x, h, z])]),
        planes = [...go([0, -1, 0]), 0, ...go([0, 1, 0]), h];
      outline.forEach(([x, z], i) => {
        const [u, w] = outline[(i + 1) % outline.length],
          l = hyp(u - x, w - z) * (area > 0 ? 1 : -1),
          n = [(w - z) / l, 0, (x - u) / l];
        planes.push(...go(n), n[0] * x + n[2] * z);
      });
      out.push([id, rot, axis, verts, planes, own]);
    }));
    return out;
  }
  // Rods and small things as boxes: [id, half its width, its height, half its depth]. The rods are 0.4 wide with their
  // middle on a line between tiles: 20 of the main game, our wooden and white posts, the thin ones 0.2 wide. Then crate,
  // barrel, log, hay bale, hedge, fence, stone wall and lamp.
  const SMALL = [[20, 0.2, 1, 0.2], [1857, 0.2, 1, 0.2], [1858, 0.2, 4, 0.2], [1859, 0.1, 4, 0.1], [1414, 0.2, 1, 0.2], [1415, 0.2, 4, 0.2], [1416, 0.1, 4, 0.1],
    [1881, 0.24, 0.48, 0.24], [1882, 0.22, 0.52, 0.21], [1883, 1.6, 0.2, 0.1], [3023, 0.3, 0.2, 0.15], [3357, 2, 0.44, 0.18], [5311, 1.96, 0.44, 0.05], [5312, 1.85, 0.6, 0.2], [5313, 0.12, 1.8, 0.48]];
  function smalls() {
    return SMALL.flatMap(([id, a, h, b]) => turned(id, [[-a, -b], [a, -b], [a, b], [-a, b]], h, 'small').filter((q) => id < 1880 || id == 1883 || q[2] == 0));
  }
  const faceKey = (f, x, y, z) => (((f[0] * 512 + Math.round((f[1] + x) * 2) + 256) * 512 + Math.round((f[2] + y) * 4) + 64) * 512 + Math.round((f[3] + z) * 2) + 256);

  // model: {d(x, y, z) -> distance (negative inside; sets model.col), box: [[x0, x1], [y0, y1], [z0, z1]]}, in tiles.
  // out: how far a block may stick out of the shape; skin: how deep it is filled; least: the least a block must add.
  // rough: only every other place is tried, which is quicker and leaves more of the shape uncovered.
  function sculpt(model, { out = 0.32, skin = 1.6, least = 3, rough = false } = {}) {
    const P = pieces().filter((p) => !p.own),
      [bx, by, bz] = model.box,
      nx = (bx[1] - bx[0]) / H + 1,
      ny = (by[1] - by[0]) / H + 1,
      nz = (bz[1] - bz[0]) / H + 1,
      N = nx * ny * nz;
    // The distance at the lattice's corners and at the middles of its cells (the samples).
    const D = new Float32Array(N).fill(9),
      W = new Float32Array(N),
      col = new Uint8Array(N);
    for (let i = 0, s = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++, s++) {
          const x = bx[0] + i * H,
            y = by[0] + j * H,
            z = bz[0] + k * H;
          D[s] = model.d(x, y, z);
          if (i == nx - 1 || j == ny - 1 || k == nz - 1 || D[s] > 1.2) continue;
          model.col = 0;
          const d = model.d(x + H / 2, y + H / 2, z + H / 2);
          col[s] = d < 0.1 ? model.col : 0;
          W[s] = d > 0.1 || d < -skin ? 0 : d > -0.75 ? 1 : 0.35;
        }
    let total = 0,
      many = 0, // how many colours there are, and the last of them
      one = 0;
    const tints = new Uint8Array(256);
    for (let s = 0; s < N; s++) {
      total += W[s];
      if (col[s] && !tints[col[s]]) (tints[(one = col[s])] = 1), many++;
    }
    const at = (x, y, z) => {
      const i = Math.round((x - bx[0]) / H),
        j = Math.round((y - by[0]) / H),
        k = Math.round((z - bz[0]) / H);
      return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 9 : D[(i * ny + j) * nz + k];
    };
    // Every piece's points as steps through the lattice from the piece's own place in it.
    const step = (v) => (Math.round(v[0] / H) * ny + Math.round(v[1] / H)) * nz + Math.round(v[2] / H),
      // (far: the last is the piece's middle, cx, cy, cz: the same as steps along each axis.)
      steps = P.map((p) => {
        const mid = p.far[p.far.length - 1];
        return { p, pts: Int32Array.from(p.pts, (q) => (q[0] * ny + q[1]) * nz + q[2]), far: Int32Array.from(new Set(p.far.map(step))), last: step(mid), cx: Math.round(mid[0] / H), cy: Math.round(mid[1] / H), cz: Math.round(mid[2] / H) };
      });
    const X0 = Math.ceil(bx[0]),
      Z0 = Math.ceil(bz[0]);
    // The heap of all places a piece can take, the best on top: what each is worth beside its number in all.
    const all = [];
    let gs = new Float64Array(1024),
      ids = new Int32Array(1024),
      left = 0;
    const keep = (p, s, x, y, z, i) => {
      const c = { p, s, x, y, z, i, color: 0 },
        g = score(c);
      if (!(g >= least)) return;
      if (left == gs.length) {
        const a = new Float64Array(2 * left),
          b = new Int32Array(2 * left);
        a.set(gs), b.set(ids), (gs = a), (ids = b);
      }
      (gs[left] = g), (ids[left++] = all.length), all.push(c);
    };
    const worn = new KeyMap(); // a point over a face that shows -> its colour
    const tally = new Float32Array(64);
    const score = (c) => {
      let best = 0,
        bc = 0,
        all = 0;
      if (many > 1) tally.fill(0);
      else tally[0] = tally[one] = 0;
      const pts = c.s.pts,
        from = c.i,
        n = pts.length;
      for (let i = 0; i < n; i++) {
        const s = from + pts[i],
          w = W[s];
        if (!w) continue;
        all += w;
        if ((tally[col[s]] += w) > best) (best = tally[col[s]]), (bc = col[s]);
      }
      if (best < least) return -1;
      let wrong = 0;
      if (many > 1 || !bc) for (let i = 0; i < n; i++) {
        const v = col[from + pts[i]];
        if (v && v != bc) wrong++;
      }
      c.color = bc;
      return best - wrong * 0.8 - (all - best) * 0.5;
    };
    const shows = (f, c) => at(c.x + f[1] + f[4] * 0.5, c.y + f[2] + f[5] * 0.5, c.z + f[3] + f[6] * 0.5) > -0.3;
    const clash = (c) => c.p.faces.some((f) => shows(f, c) && (worn.get(faceKey(f, c.x, c.y, c.z)) ?? c.color) != c.color);
    // Where a piece's middle can be: near the surface. By odd and even steps along each axis, for a piece stands on whole
    // tiles. [index, steps along x, y, z] one after the other, in the order of the lattice.
    const whole = [bx[0], by[0], bz[0]].map((v) => Math.round(v / H)),
      even = [bx[0], by[0], bz[0]].every((v, i) => v == whole[i] * H),
      shell = Array.from({ length: 8 }, () => []);
    if (even)
      for (let i = 0, s = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          for (let k = 0; k < nz; k++, s++) if (!(D[s] > out || D[s] < -skin - 1.8)) shell[(i & 1) * 4 + (j & 1) * 2 + (k & 1)].push(s, i, j, k);
    for (const s of steps) {
      const { p, far, last } = s,
        x0 = Math.max(X0, Math.ceil(bx[0] - p.lo[0])),
        y0 = max(by[0], Math.ceil(-p.lo[1])),
        z0 = Math.max(Z0, Math.ceil(bz[0] - p.lo[2])),
        x1 = bx[1] - p.hi[0],
        y1 = by[1] - p.hi[1],
        z1 = bz[1] - p.hi[2];
      if (even && y0 % 1 == 0) {
        const list = shell[((s.cx + whole[0]) & 1) * 4 + ((s.cy + whole[1]) & 1) * 2 + ((s.cz + whole[2]) & 1)];
        search: for (let n = 0; n < list.length; n += 4) {
          const x = (list[n + 1] - s.cx + whole[0]) * H,
            y = (list[n + 2] - s.cy + whole[1]) * H,
            z = (list[n + 3] - s.cz + whole[2]) * H;
          if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1 || (rough && (x + z) & 1)) continue;
          const i = list[n] - last;
          for (let j = 0; j < far.length; j++) if (!(D[i + far[j]] <= out)) continue search;
          keep(p, s, x, y, z, i);
        }
        continue;
      }
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          for (let z = z0, row = (Math.round((x - bx[0]) / H) * ny + Math.round((y - by[0]) / H)) * nz; z <= z1; z++) {
            const i = row + Math.round((z - bz[0]) / H),
              mid = D[i + last];
            if (mid > out || mid < -skin - 1.8) continue;
            let ok = true;
            for (let j = 0; j < far.length && ok; j++) ok = D[i + far[j]] <= out;
            if (ok) keep(p, s, x, y, z, i);
          }
    }
    const down = (i) => {
      const n = left;
      if (i >= n) return;
      const g = gs[i],
        id = ids[i];
      for (;;) {
        const c = 2 * i + 1;
        let m = i,
          most = g;
        if (c < n && gs[c] > most) (m = c), (most = gs[c]);
        if (c + 1 < n && gs[c + 1] > most) m = c + 1;
        if (m == i) break;
        (gs[i] = gs[m]), (ids[i] = ids[m]);
        i = m;
      }
      (gs[i] = g), (ids[i] = id);
    };
    const drop = () => {
      left--;
      if (left) (gs[0] = gs[left]), (ids[0] = ids[left]), down(0);
    };
    for (let i = left >> 1; i >= 0; i--) down(i);
    // A block's worth only ever falls as others go in, so the best one after a fresh look is the best of all.
    const got = [];
    let covered = 0;
    while (left) {
      const c = all[ids[0]],
        g = score(c);
      if (g < least) drop();
      else if (g < gs[0] - 1e-4) (gs[0] = g), down(0);
      else {
        drop();
        if (clash(c)) continue;
        got.push(c);
        for (const f of c.p.faces) if (shows(f, c)) worn.set(faceKey(f, c.x, c.y, c.z), c.color);
        for (const q of c.s.pts) {
          const s = c.i + q;
          (covered += W[s]), (W[s] = 0);
        }
      }
    }
    for (const c of got) (c.id = c.p.id), (c.rot = c.p.rot), (c.axis = c.p.axis);
    const kept = grounded(got);
    return { parts: kept.map((c) => ({ id: c.p.id, x: c.x, y: c.y, z: c.z, rot: c.p.rot, axis: c.p.axis, color: c.color })), share: total ? covered / total : 0, loose: got.length - kept.length };
  }

  // What is joined to the ground, through whatever it touches. cellsOf: the half tiles of one of the list (left out: of a
  // part, from its shape).
  function grounded(list, cellsOf = null) {
    const key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512,
      group = list.map((_, i) => i),
      top = (i) => {
        while (group[i] != i) i = group[i] = group[group[i]];
        return i;
      },
      owner = new KeyMap(),
      low = [];
    const of = cellsOf ? null : shapes(),
      join = (k, i) => {
        const o = owner.get(k);
        o == null ? owner.set(k, i) : (group[top(i)] = top(o));
      };
    list.forEach((p, i) => {
      let down = false;
      if (cellsOf) for (const [x, y, z] of cellsOf(p)) join(key(x, y, z), i), (down ||= y <= 0);
      else for (const [x, y, z] of of(p).pts) join(key(x + p.x / H, y + p.y / H, z + p.z / H), i), (down ||= y + p.y / H <= 0);
      if (down) low.push(i);
    });
    owner.forEach((i, k) => {
      for (let step = 1; step <= 1048576; step *= 1024) {
        const o = owner.get(k + step);
        if (o != null && o != i) group[top(i)] = top(o);
      }
    });
    const held = new Set(low.map(top));
    return list.filter((_, i) => held.has(top(i)));
  }

  // ==== solids =======================================================================================================
  const egg = (x0, y0, z0, a, b, c) => (x, y, z) => {
    const u = (x - x0) / a,
      v = (y - y0) / b,
      w = (z - z0) / c,
      k = hyp(u, v, w);
    return k < 1e-6 ? -min(a, b, c) : (k * (k - 1)) / hyp(u / a, v / b, w / c);
  };
  const ball = (x0, y0, z0, r) => (x, y, z) => hyp(x - x0, y - y0, z - z0) - r;
  // A limb from a to b, a[3] thick at one end and b[3] at the other.
  const limb = (a, b) => {
    const p = b[0] - a[0],
      q = b[1] - a[1],
      s = b[2] - a[2],
      l = p * p + q * q + s * s || 1;
    return (x, y, z) => {
      const t = max(0, min(1, ((x - a[0]) * p + (y - a[1]) * q + (z - a[2]) * s) / l));
      return hyp(x - a[0] - p * t, y - a[1] - q * t, z - a[2] - s * t) - a[3] - (b[3] - a[3]) * t;
    };
  };
  const blend = (k, ...f) => (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) {
      const e = f[i](x, y, z),
        h = max(0, k - abs(d - e)) / k;
      d = min(d, e) - (h * h * k) / 4;
    }
    return d;
  };
  const chain = (...p) => (p.length == 2 ? limb(p[0], p[1]) : blend(1, ...p.slice(1).map((q, i) => limb(p[i], q))));
  const slab = (x0, y0, z0, x1, y1, z1) => (x, y, z) => {
    const a = max(x0 - x, x - x1),
      b = max(y0 - y, y - y1),
      c = max(z0 - z, z - z1),
      m = max(a, b, c);
    return m > 0 ? hyp(max(0, a), max(0, b), max(0, c)) : m;
  };
  const both = (f) => (x, y, z) => f(x, y, abs(z));
  const join = (...f) => (x, y, z) => {
    let d = Infinity;
    for (const g of f) d = min(d, g(x, y, z));
    return d;
  };
  const meet = (...f) => (x, y, z) => max(...f.map((g) => g(x, y, z)));
  const cut = (f, g) => (x, y, z) => max(f(x, y, z), -g(x, y, z));
  const shift = (f, dx, dy, dz) => (x, y, z) => f(x - dx, y - dy, z - dz);
  // A flat plate: the polygon pts [[x, y] ...] in the plane z = z0 (convex, any way round), t thick each side.
  const plate = (pts, z0, t) => {
    let area = 0;
    pts.forEach(([x, y], i) => ((area += x * pts[(i + 1) % pts.length][1] - y * pts[(i + 1) % pts.length][0])));
    const s = area > 0 ? 1 : -1;
    const E = pts.map(([x, y], i) => {
      const [u, v] = pts[(i + 1) % pts.length],
        l = hyp(u - x, v - y);
      return [(s * (v - y)) / l, (-s * (u - x)) / l, (s * ((v - y) * x - (u - x) * y)) / l];
    });
    return (x, y, z) => {
      let d = abs(z - z0) - t;
      for (const [a, b, k] of E) d = max(d, a * x + b * y - k);
      return d;
    };
  };
  // Coloured solids: a point takes the colour of the first one it is in.
  function paint(box, ...layers) {
    const m = {
      box: box.map(([a, b]) => [floor(a), Math.ceil(b)]),
      col: 0,
      d(x, y, z) {
        let d = Infinity,
          c = 0;
        for (const [f, k] of layers) {
          const e = f(x, y, z);
          if (e < d) (d = e), (c = k);
          if (d < 0) break;
        }
        m.col = typeof c == 'function' ? c(x, y, z) : c;
        return d;
      },
    };
    return m;
  }

  // ==== beasts =======================================================================================================
  // One body plan with the parts that make a beast what it is: how it stands, neck, head, tail, back and hide. Each kind
  // gives ranges; pose and proportions are drawn anew for every one. They look along +x and are about size tiles long.
  const R = (r, a, b) => a + (b - a) * r();
  const BEASTS = {
    // Hunters on two legs: a tyrant, a slim runner, a sail-back.
    hunter: (r) => ({ two: true, len: R(r, 8, 9.5), girth: R(r, 4.2, 5), leg: R(r, 12, 14), legR: 3.7, neck: [R(r, 5, 7), R(r, 0.75, 1.05), 3.5, 2.7], tail: [R(r, 20, 25), R(r, -0.05, 0.16), 3.9], head: 'jaw', headS: R(r, 0.95, 1.2), back: r.pick([null, null, 'spikes']), hide: r.pick([[C.green, C.yellow], [C.brown, C.sand], [C.teal, C.sand], [C.orange, C.sand]]) }),
    sail: (r) => ({ two: true, len: 9.5, girth: 4.3, leg: 11, legR: 3.4, neck: [7, 0.8, 3.2, 2.4], tail: [23, 0, 3.7], head: 'jaw', headS: 1.05, back: 'sail', hide: r.pick([[C.teal, C.orange], [C.green, C.red], [C.brown, C.orange]]) }),
    // Long necks.
    longneck: (r) => ({ len: R(r, 9.5, 11.5), girth: R(r, 5.2, 6), leg: R(r, 10, 13), legR: 3, neck: [R(r, 19, 26), R(r, 0.7, 1.25), 4.2, 1.9], tail: [R(r, 22, 28), R(r, -0.28, -0.14), 4.3], head: 'small', headS: R(r, 0.95, 1.15), hide: r.pick([[C.teal, C.sand], [C.green, C.sand], [C.brown, C.sand], [C.grey, C.white]]) }),
    // Plates along the back and a spiked tail.
    plated: (r) => ({ len: 10, girth: R(r, 5.2, 5.8), leg: 8.4, legR: 2.7, frontLow: 2.2, neck: [6, -0.25, 3, 2], tail: [17, 0.05, 3.6], head: 'small', headS: 0.95, back: 'plates', tailTip: 'spikes', hide: r.pick([[C.green, C.orange], [C.brown, C.red], [C.teal, C.yellow]]) }),
    // Three horns and a frill.
    horned: (r) => ({ len: 9.5, girth: R(r, 5.2, 5.9), leg: 8.6, legR: 2.9, neck: [4.5, 0.08, 4, 3.4], tail: [12, -0.16, 3.5], head: 'frill', headS: R(r, 1, 1.15), hide: r.pick([[C.brown, C.sand], [C.green, C.yellow], [C.orange, C.sand], [C.grey, C.sand]]) }),
    // Low and armoured, with a club on the tail.
    armoured: (r) => ({ len: 10.5, girth: 5, flat: 1.35, leg: 6.6, legR: 2.7, neck: [4, 0, 3.4, 2.8], tail: [16, 0.02, 3.1], head: 'small', headS: 1.15, back: 'spikes', tailTip: 'club', hide: r.pick([[C.brown, C.sand], [C.grey, C.brown], [C.green, C.brown]]) }),
    mammoth: (r) => ({ len: 9, girth: R(r, 5.6, 6.3), leg: R(r, 9.5, 11), legR: 2.9, hump: 1, neck: [6.5, 0.6, 4.8, 4], tail: [6, -1.3, 1], head: 'trunk', headS: R(r, 1, 1.12), hide: r.pick([[C.brown, C.brown], [C.brown, C.black], [C.grey, C.brown]]) }),
    // Beasts of our own time.
    elephant: (r) => ({ len: 9, girth: R(r, 5.6, 6.2), leg: R(r, 9.5, 11), legR: 2.9, neck: [5, 0.25, 4.6, 3.8], tail: [8, -1.1, 1], head: 'trunk', headS: R(r, 0.95, 1.08), hide: [C.grey, C.grey] }),
    giraffe: (r) => ({ len: 7.5, girth: 4.3, leg: R(r, 15, 17), legR: 1.9, hump: 1.2, neck: [R(r, 19, 23), R(r, 1.05, 1.25), 3, 1.7], tail: [8, -1.2, 1], head: 'small', headS: 0.95, horns: true, spots: true, hide: [C.sand, C.orange] }),
    camel: (r) => ({ len: 8.5, girth: 4.6, leg: R(r, 11.5, 13), legR: 1.9, neck: [R(r, 11, 13), R(r, 0.65, 0.85), 2.7, 1.8], tail: [7, -1.2, 0.9], head: 'small', headS: 1.05, humps: r.int(1, 2), hide: r.pick([[C.sand, C.sand], [C.orange, C.sand]]) }),
    bear: (r) => ({ len: 8.5, girth: R(r, 5.1, 5.7), leg: 7, legR: 2.7, hump: 0.7, neck: [5, 0.12, 4, 3.2], tail: [2.5, -0.2, 1.7], head: 'small', headS: 1.3, ears: true, hide: r.pick([[C.brown, C.brown], [C.white, C.white], [C.black, C.brown]]) }),
    stag: (r) => ({ len: 7, girth: 3.7, leg: R(r, 10.5, 12), legR: 1.6, hump: 0.4, neck: [R(r, 8, 9.5), R(r, 0.95, 1.15), 2.5, 1.7], tail: [2.5, 0.4, 1.3], head: 'small', headS: 0.95, antlers: true, hide: r.pick([[C.brown, C.white], [C.orange, C.white]]) }),
    dragon: (r) => ({ len: 10, girth: R(r, 4.4, 5), leg: 9.5, legR: 2.7, neck: [R(r, 13, 16), R(r, 0.85, 1.15), 3.3, 2.1], tail: [24, R(r, -0.2, -0.1), 3.5], head: 'dragon', headS: 1.1, back: 'spikes', wings: true, hide: r.pick([[C.red, C.orange], [C.black, C.red], [C.green, C.yellow], [C.navy, C.teal], [C.purple, C.black]]) }),
  };
  function beast(kind, r, size = 1) {
    const q = BEASTS[kind](r),
      [main, belly] = q.hide,
      G = q.girth,
      L = q.len,
      flat = q.flat ?? 1,
      y0 = q.leg + G * 0.35, // the spine's middle
      yf = y0 - (q.frontLow ?? 0);
    const skin = [],
      accents = [], // [solid, colour], in front of the hide
      late = [];
    // Body: a barrel over the hind legs and one over the shoulders.
    const tilt = q.two ? R(r, 1, 2.6) : (q.hump ?? 0) * 1.6;
    skin.push(egg(-L * 0.32, y0, 0, L * 0.8, G, G * 0.88 * flat), egg(L * 0.42, yf + tilt, 0, L * 0.68, G * 0.92, G * 0.8 * flat));
    // Neck, up at its own angle and curving, to the head.
    const [nl, na, n0, n1] = q.neck;
    const bx = L * 0.78,
      byy = yf + tilt + (q.two ? 1.4 : 0.8);
    const bend = q.head == 'jaw' ? 0.25 : nl > 12 ? -R(r, 0.15, 0.45) : 0;
    const mid = [bx + cos(na + bend * 0.5) * nl * 0.5, byy + sin(na + bend * 0.5) * nl * 0.5, 0, (n0 + n1) / 2];
    const hx = mid[0] + cos(na - bend) * nl * 0.5,
      hy = mid[1] + sin(na - bend) * nl * 0.5;
    skin.push(chain([bx - 2, byy - 0.6, 0, n0], mid, [hx, hy, 0, n1]));
    // Tail: out behind, bending a little to one side or up at the end.
    const [tl, ta, t0] = q.tail,
      sway = R(r, -0.22, 0.22) * (tl > 10 ? 1 : 0),
      tip = kind == 'mammoth' ? 0.8 : 0.9;
    const tp = [[-L * 0.55, y0, 0, t0]];
    for (let i = 1; i <= 3; i++) {
      const t = i / 3,
        lift = q.two ? 2.2 * t * t : ta < -0.1 && tl > 10 ? 2.4 * t * t : 0;
      tp.push([-L * 0.55 - cos(ta) * tl * t, max(1.1, y0 + sin(ta) * tl * t + lift), sway * tl * t * t, t0 + (tip - t0) * Math.pow(t, 0.85)]);
    }
    skin.push(chain(...tp));
    // Legs: mid-stride, each foot flat on the ground.
    const step = R(r, 0.6, 2) * (r() < 0.5 ? 1 : -1);
    const leg = (x, top, side, k, hind) => {
      const z = side * G * 0.7 * flat,
        f = k * step,
        lr = q.legR,
        low = lr * (q.two ? 0.44 : 0.72);
      if (q.two) {
        skin.push(chain([x, top, z * 0.9, lr], [x + 3 + f * 0.7, top * 0.58, z, lr * 0.64]), chain([x + 3 + f * 0.7, top * 0.58, z, lr * 0.62], [x - 0.8 + f, top * 0.29, z, low], [x + 0.2 + f, 1, z, low]));
        for (const a of [-0.55, 0, 0.55]) skin.push(limb([x + f, 0.7, z, 1.2], [x + f + 4.2 * cos(a), 0.6, z + 4.2 * sin(a), 0.9]));
      } else {
        const knee = hind ? 0.9 : -0.3;
        skin.push(chain([x, top, z * 0.85, lr], [x + knee + f * 0.5, top * 0.5, z, lr * 0.8], [x + f, 0.3, z, low]));
        skin.push(egg(x + f + 0.5, 0.5, z, low + 0.9, 1.3, low + 0.45));
      }
    };
    const hindX = q.two ? -1 : -L * 0.55;
    leg(hindX, y0 - G * 0.25, 1, 1, true);
    leg(hindX, y0 - G * 0.25, -1, -1, true);
    if (q.two) {
      const a = R(r, 0.9, 1.25);
      for (const s of [1, -1]) skin.push(chain([bx - 0.5, yf + tilt - G * 0.2, s * G * 0.68, 1.35], [bx + 1.8, yf + tilt - G * 0.2 - 3 * a, s * G * 0.8, 1], [bx + 4.4, yf + tilt - G * 0.2 - 2.4 * a, s * G * 0.72, 0.9]));
    } else for (const s of [1, -1]) leg(L * 0.55, yf + tilt - G * 0.25, s, -s * 0.8, false);
    // The head.
    const h = q.headS;
    const eye = (x, y, z, c = C.yellow) => accents.push([both(slab(x - 0.8 * h, y - 0.8 * h, z - 1, x + 0.8 * h, y + 0.8 * h, z + 0.55)), c]);
    let nose = hx + 6 * h;
    if (q.head == 'jaw' || q.head == 'dragon') {
      const open = R(r, 0.4, 1.5),
        w = q.head == 'dragon' ? 1.8 : 2.2;
      skin.push(egg(hx + 1.6 * h, hy + 1.4 * h, 0, 4 * h, 3.2 * h, 3 * h), slab(hx + 2 * h, hy + 0.3 * h, -w * h, hx + 9.2 * h, hy + 3 * h, w * h));
      skin.push(slab(hx + 1.6 * h, hy - (2 + open) * h, -1.8 * h, hx + 8.2 * h, hy - (0.4 + open) * h, 1.8 * h), limb([hx, hy - h, 0, 2.2 * h], [hx + 2.4 * h, hy - (1.2 + open) * h, 0, 1.7 * h]));
      accents.push([both(slab(hx + 3.4 * h, hy - (0.5 + open) * h, 1 * h, hx + 8.2 * h, hy + 0.5 * h, w * h)), C.white]);
      eye(hx + 2.6 * h, hy + 2.8 * h, 2.6 * h, main == C.orange ? C.black : C.yellow);
      skin.push(both(slab(hx + 1.2 * h, hy + 3.5 * h, 1.2 * h, hx + 4.8 * h, hy + 4.5 * h, 3.2 * h)));
      nose = hx + 9.2 * h;
      if (q.head == 'dragon') accents.push([both(chain([hx - 0.2, hy + 3.4 * h, 1.8 * h, 1.1], [hx - 4.2 * h, hy + 6 * h, 2.8 * h, 0.8], [hx - 7 * h, hy + 6.4 * h, 3.2 * h, 0.6])), C.sand]);
    } else if (q.head == 'frill') {
      skin.push(egg(hx + 2 * h, hy + 0.2 * h, 0, 4.4 * h, 3.6 * h, 3.3 * h), limb([hx + 4 * h, hy - 0.6 * h, 0, 2.7 * h], [hx + 8 * h, hy - 1.9 * h, 0, 1.5 * h]));
      const f = (x, y, z) => max(abs(x - hx + 0.6 * h + (y - hy - 3.5 * h) * 0.42) - 0.85, hyp(y - hy - 2.6 * h, z * 0.86) - 6.6 * h);
      late.push([f, belly == C.sand ? C.orange : belly]);
      accents.push([both(chain([hx + 3.4 * h, hy + 2.6 * h, 1.9 * h, 1.25], [hx + 7.6 * h, hy + 5.4 * h, 2.4 * h, 0.95], [hx + 11 * h, hy + 6.4 * h, 2.6 * h, 0.7])), C.white]);
      accents.push([chain([hx + 7 * h, hy, 0, 1.2], [hx + 8.8 * h, hy + 2.8 * h, 0, 0.8]), C.white]);
      eye(hx + 3.8 * h, hy + 1 * h, 3 * h, C.black);
      nose = hx + 11 * h;
    } else if (q.head == 'trunk') {
      skin.push(egg(hx + 1, hy + 0.4, 0, 4.2 * h, 5 * h, 3.9 * h), egg(hx + 0.6, hy + 4.2 * h, 0, 2.7 * h, 2.6 * h, 2.5 * h));
      const curl = R(r, -1.5, 3);
      const tx = hx + 4.4 * h;
      skin.push(chain([tx - 0.6, hy - 0.6, 0, 2.2 * h], [tx + 2, hy * 0.62, 0, 1.6 * h], [tx + 2.6, max(3, hy * 0.3), 0, 1.35 * h], [tx + 4.6, max(1.6, hy * 0.3 - 2 + curl), 0, 1.1 * h]));
      for (const s of [1, -1]) skin.push(egg(hx - 1.4, hy - 0.2, s * 4.4 * h, 2.4 * h, 3.4 * h, 1.05 * h));
      const T = R(r, 0.9, 1.15);
      accents.push([both(chain([tx - 0.8, hy - 2.6, 2.4 * h, 1.2], [tx + 3.4 * T, hy - 7.4 * T, 3.7 * h, 1.1], [tx + 8.6 * T, hy - 7.6 * T, 3.9 * h, 1], [tx + 11.4 * T, hy - 3.4 * T, 2.6 * h, 0.85])), C.white]);
      eye(hx + 3.2 * h, hy + 1.6 * h, 3 * h, C.black);
      nose = tx + 12 * T;
    } else {
      const drop = na > 0.5 ? -0.3 : -0.1;
      skin.push(egg(hx + 1 * h, hy + 0.5 * h, 0, 3.2 * h, 2.4 * h, 2.3 * h), limb([hx + 2 * h, hy + 0.2 * h, 0, 1.9 * h], [hx + 5 * h, hy + drop * 4 * h, 0, 1.45 * h]));
      eye(hx + 1.6 * h, hy + 1.5 * h, 2.1 * h, C.black);
    }
    if (q.ears) skin.push(both(egg(hx - 0.2, hy + 2.7 * h, 2 * h, 0.9, 1.3, 1.2)));
    if (q.horns) accents.push([both(limb([hx + 0.4, hy + 2, 1.1, 0.75], [hx, hy + 5, 1.3, 0.7])), C.brown]);
    if (q.antlers)
      for (const s of [1, -1]) {
        const a = [hx - 0.4, hy + 1.8, s * 1.3, 0.8],
          b = [hx - 2.4, hy + 6, s * 3.8, 0.75],
          c = [hx - 0.6, hy + 10, s * 5, 0.65];
        accents.push([join(limb(a, b), limb(b, c), limb(b, [hx + 1.8, hy + 8, s * 3.4, 0.65]), limb([hx - 1.4, hy + 4, s * 2.6, 0.7], [hx + 1.6, hy + 5, s * 2.8, 0.65])), C.sand]);
      }
    if (q.humps) for (let i = 0; i < q.humps; i++) skin.push(egg(q.humps == 1 ? 0 : i ? L * 0.45 : -L * 0.42, y0 + G * 0.95, 0, q.humps == 1 ? 3.8 : 2.8, 3.4, 2.5));
    // Along the back.
    const spine = (x) => (x > L * 0.1 ? yf + tilt + G * 0.9 * sqrt(max(0, 1 - ((x - L * 0.42) / (L * 0.7)) ** 2)) : y0 + G * sqrt(max(0, 1 - ((x + L * 0.32) / (L * 0.82)) ** 2)));
    if (q.back == 'plates')
      for (let i = 0; i < 6; i++) {
        const x = L * 0.95 - i * L * 0.36,
          s = 2.1 + 2.6 * sin((PI * (i + 0.8)) / 6.4),
          y = x < -L * 0.95 ? tp[1][1] + t0 * 0.55 : spine(max(-L * 0.9, min(L * 0.9, x)));
        late.push([plate([[x - s * 0.7, y - 1], [x + s * 0.7, y - 1], [x + s * 0.8, y + s * 0.5], [x, y + s * 1.6], [x - s * 0.8, y + s * 0.5]], i % 2 ? 0.5 : -0.5, 0.5), belly]);
      }
    if (q.back == 'sail') {
      const n = 9;
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push([L * 0.9 - (i / n) * L * 1.9, y0 + G * 0.75 + tilt * (1 - i / n) + 8.6 * sin((PI * (i + 0.45)) / (n + 0.9))]);
      late.push([plate([...pts, [-L, y0], [L * 0.9, y0]], 0.5, 0.5), belly]);
    }
    if (q.back == 'spikes') {
      const rows = q.head == 'dragon' || q.two ? [0] : [-1, 1];
      for (let i = 0; i < 6; i++)
        for (const s of rows) {
          const x = L * 0.8 - i * L * 0.3,
            y = spine(max(-L * 0.95, min(L * 0.9, x))) - (s ? 0.8 : 0);
          late.push([plate([[x - 1.4, y - 1.2], [x + 1.4, y - 1.2], [x - 0.9, y + 2.3], [x - 1.4, y + 2.3]], s ? s * (Math.round(G * 0.55 * flat) + 0.5) : 0.5, 0.5), belly]);
        }
    }
    if (q.tailTip) {
      const e = tp[3];
      if (q.tailTip == 'club') skin.push(egg(e[0], e[1], e[2], 2.6, 1.9, 2.9));
      else for (const k of [0.4, 3.4]) for (const s of [1, -1]) accents.push([limb([e[0] + k, e[1] + 0.3, e[2], 1], [e[0] + k - 1.6, e[1] + 2.8, e[2] + s * 3.6, 0.65]), C.white]);
    }
    let wing = 0;
    if (q.wings) {
      // Wings held up and back: a leading arm, and a skin with a scalloped edge, each standing in its own plane.
      const up = R(r, 0.85, 1.1),
        wx = L * 0.45,
        wy = yf + G * 0.45,
        z0 = Math.round(G * 0.62) + 0.5;
      wing = z0 + 2;
      const p = (x, y) => [wx + x, wy + y * up];
      for (const s of [1, -1]) {
        const tips = [p(-1, 17), p(-10, 16), p(-17, 10.5), p(-19, 4)],
          rib = [p(-6.5, 12), p(-12.5, 9.5), p(-15, 5.5)],
          foot = p(-10, 0);
        skin.push(chain([...p(0, 0), s * (z0 - 0.5), 1.5], [...p(2.5, 9), s * z0, 1.1], [...tips[0], s * z0, 0.8]));
        const fans = [];
        for (let i = 0; i < 3; i++) fans.push(plate([p(0, 0), tips[i], rib[i]], s * z0, 0.5), plate([p(0, 0), rib[i], tips[i + 1]], s * z0, 0.5));
        fans.push(plate([p(0, 0), tips[3], foot], s * z0, 0.5), plate([p(0, 0), p(2.5, 9), tips[0]], s * z0, 0.5));
        late.push([join(...fans), belly]);
      }
    }
    const hideF = blend(1.8, ...skin);
    // A lighter belly, seen from the side as a band low on the body.
    const under = main == belly ? null : q.spots ? (x, y, z) => (y > 6 && x < hx && ((floor(x / 3 + 50) * 7 + floor(y / 3) * 5 + floor(z / 3 + 50) * 3) % 5 < 2) ? belly : main) : (x, y, z) => (x > -L * 0.95 && x < bx && y < y0 - G * 0.55 + (x > 0 ? (x / bx) * tilt : 0) && y > y0 - G * 1.15 && abs(z) < G * 0.62 * flat ? belly : main);
    const wide = max(G * flat + 3.4, wing + 2, q.head == 'frill' ? 7.8 * h : 0, abs(tp[3][2]) + 4.5);
    const top = max(hy + 11 * h, y0 + G + 11, q.wings ? yf + G + 15 : 0);
    const m = paint([[tp[3][0] - 4, nose + 4], [0, top], [-wide, wide]], ...accents, [hideF, under ?? main], ...late);
    return scaled(m, size);
  }
  // A smaller or bigger copy of a solid.
  function scaled(m, s) {
    if (s == 1) return m;
    const q = { box: m.box.map(([a, b]) => [floor(a * s), Math.ceil(b * s)]), col: 0, d: (x, y, z) => ((x = m.d(x / s, y / s, z / s) * s), (q.col = m.col), x) };
    return q;
  }

  // ==== buildings ====================================================================================================
  // Put together on a kit rather than sculpted: plates one tile thick, so a wall has real depth (piers with the panels
  // and windows set a tile back between them), thin beams for frames and posts, and roofs of the right wedges. Their
  // front looks along +x; every size, storey count and detail is drawn anew, the materials are the map's own (look).
  const NO = root.TM_AUTODECO.stock;
  const found = new Map();
  // The turn of part id that fills the box dims = [dx, dy, dz] and has (or lacks) the given corners of it (0 or 1 each).
  function solid(name, dims, has = [], lacks = []) {
    const key = name + dims + '|' + has.join(';') + '|' + lacks.join(';');
    if (!found.has(key)) {
      const at = (p, c) => p.verts.some((v) => [0, 1, 2].every((i) => abs(v[i] - (c[i] ? p.hi[i] : p.lo[i])) < 0.02));
      found.set(key, pieces().find((p) => p.id == (NO[name] ?? name) && [0, 1, 2].every((i) => abs(p.hi[i] - p.lo[i] - dims[i]) < 0.1) && has.every((c) => at(p, c)) && lacks.every((c) => !at(p, c))));
      if (!found.get(key)) throw new Error('no turn of ' + key);
    }
    return found.get(key);
  }
  function kit() {
    const parts = [],
      seen = new Set();
    const put = (p, x, y, z, color) => {
      const q = { id: p.id, x: Math.round(x - p.lo[0]), y: Math.round(y - p.lo[1]), z: Math.round(z - p.lo[2]), rot: p.rot, axis: p.axis, color };
      const k = [q.id, q.x, q.y, q.z, q.rot, q.axis].join();
      if (!seen.has(k)) seen.add(k), parts.push(q);
    };
    // Starts of runs of length n that cover a..b.
    const run = (a, b, n = 4) => {
      const out = [];
      for (let i = a; i < b - n; i += n) out.push(i);
      out.push(b - n);
      return out;
    };
    const plate2 = (n, lo, x0, y0, z0, x1, y1, z1, c) => {
      const p = solid('Block', [0, 1, 2].map((i) => (i == n ? 1 : 4)));
      const r = [[x0, x1], [y0, y1], [z0, z1]].map(([a, b], i) => (i == n ? [lo] : run(a, b)));
      for (const x of r[0]) for (const y of r[1]) for (const z of r[2]) put(p, x, y, z, c);
    };
    // A box: a shell of plates (no underside), or layers of them where it is thinner than a plate is long.
    const box = (x0, y0, z0, x1, y1, z1, c) => {
      const d = [x1 - x0, y1 - y0, z1 - z0],
        lo = [x0, y0, z0],
        thin = [1, 0, 2].filter((i) => d[i] < 4);
      if (thin.length > 1) throw new Error('box too thin ' + d);
      if (thin.length) for (let i = 0; i < d[thin[0]]; i++) plate2(thin[0], lo[thin[0]] + i, x0, y0, z0, x1, y1, z1, c);
      else {
        for (const n of [0, 2]) for (const e of [lo[n], lo[n] + d[n] - 1]) plate2(n, e, x0, y0, z0, x1, y1, z1, c);
        plate2(1, y1 - 1, x0, y0, z0, x1, y1, z1, c);
      }
    };
    // A thin beam from (x, y, z), len long along l, a tile wide along w, set in the plane t = its coordinate.
    const beam = (l, w, x, y, z, len, c) => {
      const p = solid('BlockBridge', [0, 1, 2].map((i) => (i == l ? 4 : i == w ? 1 : 0.392))),
        t = 3 - l - w;
      for (const e of run(0, len)) {
        const q = [x, y, z];
        q[l] += e;
        q[t] += p.lo[t];
        put(p, ...q, c);
      }
    };
    // A wedge over (x0, z0)..(x1, z1) from y up, low on side dir (+x 0, -x 1, +z 2, -z 3): low = two up over four.
    const slope = (x0, z0, x1, z1, y, dir, c) => {
      const o = dir == 0 ? [1] : dir == 1 ? [0] : dir == 2 ? [1] : [0],
        ax = dir < 2 ? 0 : 2;
      const corner = (h, k) => (ax == 0 ? [h, 1, k] : [k, 1, h]);
      const p = solid('BlockSlopedUp', [4, 2, 4], [corner(1 - o[0], 0), corner(1 - o[0], 1)], [corner(o[0], 0), corner(o[0], 1)]);
      for (const x of run(x0, x1)) for (const z of run(z0, z1)) put(p, x, y, z, c);
    };
    // A hipped roof over the rectangle, two up over four. up: stop after that many layers.
    const hip = (x0, z0, x1, z1, y, c, up = 99, capC = c) => {
      const half = floor(min(x1 - x0, z1 - z0) / 2),
        steps = [];
      for (let i = 0; i <= half - 4 && i / 2 + 2 <= up; i += 4) steps.push(i);
      const last = min(half - 4, (up - 2) * 2) & ~1;
      if (last > 0 && !steps.includes(last)) steps.push(last);
      let top = y;
      for (const i of steps) {
        const a = x0 + i,
          b = x1 - i,
          e = z0 + i,
          g = z1 - i,
          h = y + i / 2;
        top = max(top, h + 2);
        for (const [cx, cz, px, pz] of [[a, e, 1, 1], [b - 4, e, 0, 1], [a, g - 4, 1, 0], [b - 4, g - 4, 0, 0]]) put(solid('BlockSlopedUpOuterCorner', [4, 2, 4], [[px, 1, pz]], [[1 - px, 1, pz], [px, 1, 1 - pz], [1 - px, 1, 1 - pz]]), cx, h, cz, c);
        if (g - e >= 12) slope(b - 4, e + 4, b, g - 4, h, 0, c), slope(a, e + 4, a + 4, g - 4, h, 1, c);
        else if (g - e > 8) for (const [x, d] of [[b - 4, 0], [a, 1]]) slope(x, e + 4 - ((12 - g + e) >> 1), x + 4, e + 8 - ((12 - g + e) >> 1), h, d, c);
        if (b - a >= 12) slope(a + 4, g - 4, b - 4, g, h, 2, c), slope(a + 4, e, b - 4, e + 4, h, 3, c);
        else if (b - a > 8) for (const [z, d] of [[g - 4, 2], [e, 3]]) slope(a + 4 - ((12 - b + a) >> 1), z, a + 8 - ((12 - b + a) >> 1), z + 4, h, d, c);
        if (b - a >= 12 && g - e >= 12) box(a + 4, h, e + 4, b - 4, h + 2, g - 4, c);
      }
      // A span the wedges do not close: a flat cap over the gap.
      const X = x1 - x0 - 2 * (steps[steps.length - 1] + 4),
        Z = z1 - z0 - 2 * (steps[steps.length - 1] + 4);
      if (up == 99 && min(X, Z) > 0) {
        const c0 = (a, b) => (b - a >= 4 ? [a, b] : [a - floor((4 - b + a) / 2), a - floor((4 - b + a) / 2) + 4]),
          i = steps[steps.length - 1] + 4,
          [a, b] = c0(x0 + i, x1 - i),
          [e, g] = c0(z0 + i, z1 - i);
        box(a, top - 1, e, b, top, g, capC);
      }
      return top;
    };
    // A steep roof, one up over one, its ridge along axis l (0: x, 2: z), between walls of the gable's own colour that
    // stand a tile over it. span: across the ridge, [a, b]; along: [p, q].
    const steep = (l, [a, b], [p, q], y, c, gableC) => {
      if ((b - a) & 1) b++;
      const half = (b - a) >> 1;
      const slice = (at, o, yy, side, col) => {
        // A triangle a tile thick, its upright edge towards the ridge.
        const inner = side ? 0 : 1,
          k = (h, v, t) => (l == 0 ? [t, v, h] : [h, v, t]);
        const s2 = solid('HalfBlock', l == 0 ? [1, 4, 4] : [4, 4, 1], [k(inner, 1, 0), k(inner, 0, 0), k(1 - inner, 0, 0)], [k(1 - inner, 1, 0)]);
        l == 0 ? put(s2, at, yy, o, col) : put(s2, o, yy, at, col);
      };
      const tri = (at, y0, h, col, i0 = 0, inn = 0) => {
        for (const i of run(i0, h)) slice(at, a + inn + i, y0 + i, false, col), slice(at, b - inn - i - 4, y0 + i, true, col);
      };
      for (let at = p; at < q; at++) if (!gableC || (at > p && at < q - 1)) tri(at, y, half - 1, c, 0, 1);
      const fill = (y0, i, u, v, col) => {
        // The middle of the triangle, behind the slices.
        if (b - a - 2 * i - 8 >= 4) l == 0 ? box(u, y0 + i, a + i + 4, v, min(y0 + i + 4, y0 + half - 3), b - i - 4, col) : box(a + i + 4, y0 + i, u, b - i - 4, min(y0 + i + 4, y0 + half - 3), v, col);
      };
      if (gableC)
        for (const at of [p, q - 1]) {
          tri(at, y, half, gableC);
          for (const i of run(0, half)) if (b - a - 2 * i - 8 >= 1) for (let v = 0; v < 4 && y + i + v < y + half - 1; v++) {
            const u0 = a + i + 4 - 3, u1 = b - i - 4 + 3;
            l == 0 ? box(at, y + i, u0 + 3 - (u1 - u0 < 10 ? 2 : 0), at + 1, y + i + 4, u1 - 3 + (u1 - u0 < 10 ? 2 : 0), gableC) : box(u0 + 3 - (u1 - u0 < 10 ? 2 : 0), y + i, at, u1 - 3 + (u1 - u0 < 10 ? 2 : 0), y + i + 4, at + 1, gableC);
            break;
          }
        }
      if ((b - a) % 2) l == 0 ? box(p, y + half - 4, a + half, q, y + half, a + half + 1, gableC ?? c) : box(a + half, y + half - 4, p, a + half + 1, y + half, q, gableC ?? c);
      return y + half;
    };
    // One storey over (x0, z0)..(x1, z1), five high: a sill, piers every five tiles with bays set a tile back, and a head
    // beam. bay(side, i, n) says what is in one: 'window', 'tall', 'door', 'arch' or nothing (a plain or timbered panel).
    const storey = (x0, z0, x1, z1, y, L, bay) => {
      box(x0 + 1, y, z0 + 1, x1 - 1, y + 4, z1 - 1, L.wall);
      box(x0, y + 4, z0, x1, y + 5, z1, L.frame);
      const sides = [[2, z0, z1, x1, 1], [2, z0, z1, x0, -1], [0, x0, x1, z1, 1], [0, x0, x1, z0, -1]];
      sides.forEach(([l, a, b, face, out], si) => {
        const n = (b - a - 1) / 5,
          D = min(4, (l == 2 ? x1 - x0 : z1 - z0) / 2 + 1);
        for (let i = 0; i <= n; i++) {
          const u = a + 5 * i,
            f0 = out > 0 ? face - D : face;
          if (i && i < n) l == 2 ? box(f0, y, u, f0 + D, y + 4, u + 1, L.frame) : box(u, y, f0, u + 1, y + 4, f0 + D, L.frame);
          else if (l == 2) {
            const c = out > 0 ? face - 1 : face;
            for (const e of [0, 1]) beam(1, 2, c + e, y, u, 4, L.frame), beam(1, 0, c, y, u + e, 4, L.frame);
          }
          if (i == n) break;
          const what = bay(si, i, n),
            pl = face - out, // the panel's face
            set = (lv, w, du, yy, len, c) => (l == 2 ? beam(lv == 'u' ? 2 : 1, w == 'u' ? 2 : 1, pl, yy, u + 1 + du, len, c) : beam(lv == 'u' ? 0 : 1, w == 'u' ? 0 : 1, u + 1 + du, yy, pl, len, c));
          if (what == 'window') for (const yy of [1, 2]) set('u', 'y', 0, y + yy, 4, L.glass);
          else if (what == 'tall') for (const du of [1, 2]) set('y', 'u', du, y, 4, L.glass);
          else if (what == 'door') for (const du of [1, 2]) set('y', 'u', du, y, 4, L.door);
          else if (what == 'gate') for (const du of [0, 1, 2, 3]) set('y', 'u', du, y, 4, L.door);
          else if (what == 'post') set('y', 'u', 1.5 | 0, y, 4, L.frame);
        }
      });
    };
    // Steps or a slab of stone round the foot, wider than the walls.
    const base = (x0, z0, x1, z1, h, w, c) => {
      for (let i = 0; i < h; i++) box(x0 - w + i, i, z0 - w + i, x1 + w - i, i + 1, z1 + w - i, c);
    };
    // Blocks along the edge of a flat roof with gaps between them.
    const battlements = (x0, z0, x1, z1, y, c, h = 1) => {
      const along = (a, b) => {
        const n = max(2, floor((b - a + 2) / 6) + 0),
          out = [];
        for (let i = 0; i < n; i++) out.push(a + Math.round((i * (b - a - 4)) / (n - 1)));
        return out;
      };
      const P = solid('Block', [1, 4, 4]),
        Q = solid('Block', [4, 4, 1]);
      if (z1 - z0 >= 9) for (const z of along(z0, z1)) put(P, x0, y + h - 4, z, c), put(P, x1 - 1, y + h - 4, z, c);
      if (x1 - x0 >= 9) for (const x of along(x0, x1)) put(Q, x, y + h - 4, z0, c), put(Q, x, y + h - 4, z1 - 1, c);
    };
    const flag = (x, y, z, h, c) => {
      beam(1, 2, x, y, z, h, C.black);
      beam(0, 1, x - 4, y + h - 1, z + 1, 4, c), beam(0, 1, x - 4, y + h - 2, z + 1, 4, c);
    };
    return { parts, put, box, beam, slope, hip, steep, storey, base, battlements, flag };
  }

  const BUILDINGS = {
    // A house on a stone foot: one to three storeys of bays, a steep roof between gables, or a hipped one with deep
    // eaves; a wing, a porch, chimneys and windows in the gables come and go.
    house(r, L, form = null, k = kit(), big = 0) {
      const nx = r.int(1, 2) + big,
        nz = r.int(2, 3) + big,
        n = (r() < 0.45 ? 2 : 1) + (big && r() < 0.5 ? 1 : 0),
        x1 = 5 * nx + 1,
        z1 = 5 * nz + 1,
        door = r.int(0, nz - 1);
      k.base(0, 0, x1, z1, 1, 1, L.stone);
      const win = r() < 0.5 ? 'window' : 'tall';
      for (let i = 0; i < n; i++) k.storey(0, 0, x1, z1, 1 + 5 * i, L, (s, j) => (s == 0 && i == 0 && j == door ? 'door' : s == 1 && j % 2 ? null : win));
      const y = 1 + 5 * n;
      let top;
      if (L.roofs == 'steep') {
        const l = r() < 0.65 && z1 >= x1 ? 2 : 0;
        top = l == 2 ? k.steep(2, [-2, x1 + 2], [0, z1], y, L.roof, L.gable) : k.steep(0, [-2, z1 + 2], [0, x1], y, L.roof, L.gable);
        const mid = (l == 2 ? x1 : z1) >> 1;
        for (const [e, d] of [[0, 0], [l == 2 ? z1 : x1, 1]]) for (const o of (l == 2 ? x1 : z1) > 11 ? [-2, 1] : [-1, 0]) l == 2 ? k.beam(1, 0, mid + o + ((x1 & 1) && o >= 0 ? 1 : 0), y, e, 4, L.glass) : k.beam(1, 2, e, y, mid + o + ((z1 & 1) && o >= 0 ? 1 : 0), 4, L.glass);
        // Chimneys on the ridge.
        const c = r.int(1, 2);
        for (let i = 0; i < c; i++) {
          const at = i ? (l == 2 ? z1 : x1) - 3 : 2;
          l == 2 ? k.box((x1 >> 1) - 2, top - 3, at, (x1 >> 1) + 2, top + 2, at + 2, L.stone) : k.box(at, top - 3, (z1 >> 1) - 2, at + 2, top + 2, (z1 >> 1) + 2, L.stone);
        }
      } else if (L.roofs == 'flat') {
        k.box(0, y, 0, x1, y + 1, z1, L.wall);
        k.battlements(0, 0, x1, z1, y + 1, L.wall, 1);
        for (let z = 1; z < z1 - 1; z += 2) for (const x of [0, x1]) k.beam(0, 2, x - 2, y, z, 4, L.frame);
        if (nz > 1 && r() < 0.7) {
          const a = r() < 0.5 ? 0 : z1 - 6;
          k.storey(0, a, 6, a + 6, y + 1, L, (s) => (s == 0 ? 'window' : null));
          k.box(0, y + 6, a, 6, y + 7, a + 6, L.wall);
        }
        top = y + 7;
      } else {
        k.box(-1, y, -1, x1 + 1, y + 1, z1 + 1, L.frame);
        top = k.hip(-3, -3, x1 + 3, z1 + 3, y + 1, L.roof, 99, L.trim);
      }
      // A porch over the door.
      const pz = door * 5;
      if (r() < 0.75) {
        k.box(x1, 0, pz - 1, x1 + 5, 1, pz + 7, L.stone);
        if (L.roofs == 'flat') k.box(x1 - 1, 5, pz, x1 + 4, 6, pz + 6, L.frame);
        else k.slope(x1, pz - 1, x1 + 4, pz + 7, 5, 0, L.roof);
        for (const z of [pz, pz + 5]) k.beam(1, 2, x1 + 3, 1, z, 4, L.frame);
      }
      return { k };
    },
    manor: (r, L) => BUILDINGS.house(r, L, null, kit(), 1),
    // An inn round a corner: two wings at right angles, a tower where they meet.
    inn(r, L) {
      const k = kit(),
        n = r.int(1, 2),
        a = 5 * r.int(3, 4) + 1,
        b = 5 * r.int(2, 3) + 1;
      k.base(0, 0, 11, a, 1, 1, L.stone);
      k.base(-b + 1, 0, 0, 11, 1, 1, L.stone);
      for (let i = 0; i < n; i++) {
        k.storey(0, 0, 11, a, 1 + 5 * i, L, (s, j) => (s == 0 && i == 0 && j == 1 ? 'door' : 'window'));
        k.storey(-b, 0, 1, 11, 1 + 5 * i, L, () => 'tall');
      }
      const y = 1 + 5 * n;
      roofOver(k, r, L, 2, 0, 0, 11, a, y);
      roofOver(k, r, L, 0, -b, 0, 1, 11, y);
      tower(k, r, L, 6, 0, 1, y + 5 + 5 * r.int(0, 1));
      return { k };
    },
    // A church: a nave with tall windows, a porch and a tower with a belfry at the front.
    church(r, L) {
      const k = kit(),
        n = r.int(3, 5),
        x1 = 5 * n + 1,
        W = { ...L, frame: L.stone };
      k.base(0, 0, x1, 11, 1, 1, L.stone);
      k.storey(0, 0, x1, 11, 1, W, (s) => (s > 1 ? 'tall' : null));
      k.storey(0, 0, x1, 11, 6, W, (s) => (s > 1 ? 'tall' : null));
      roofOver(k, r, L.roofs == 'flat' ? { ...L, roofs: 'low' } : L, 0, 0, 0, x1, 11, 11);
      const h = 5 * r.int(4, 5);
      tower(k, r, W, x1 - 1, 0, 2, h, 'door');
      return { k };
    },
    // A lookout or bell tower on its own.
    tower(r, L) {
      const k = kit();
      k.base(0, 0, 11, 11, 2, 2, L.stone);
      tower(k, r, { ...L, wall: L.stone }, 0, 0, 2, 5 * r.int(3, 5), 'door', 2);
      return { k };
    },
    barn(r, L) {
      const k = kit(),
        n = r.int(3, 4),
        W = { ...L, wall: L.barn ?? L.wall },
        z1 = 5 * n + 1;
      k.base(0, 0, 11, z1, 1, 1, L.stone);
      k.storey(0, 0, 11, z1, 1, W, (s, i) => (s == 0 && i == 1 ? 'gate' : s > 1 && i == 0 ? 'gate' : i % 2 ? 'window' : 'post'));
      roofOver(k, r, { ...W, gable: W.wall }, 2, 0, 0, 11, z1, 6);
      if (r() < 0.6) {
        // A silo beside it.
        k.box(2, 0, z1 + 2, 8, 14, z1 + 8, L.stone);
        for (const y of [4, 9]) k.box(1, y, z1 + 1, 9, y + 1, z1 + 9, L.frame);
        k.hip(1, z1 + 1, 9, z1 + 9, 14, L.roof);
      }
      return { k };
    },
    // Four sails on a tapering tower.
    windmill(r, L) {
      const k = kit(),
        h = r.int(3, 4);
      k.base(-1, -1, 12, 12, 1, 1, L.stone);
      k.storey(0, 0, 11, 11, 1, { ...L, wall: L.stone }, (s, i) => (s == 0 && i == 0 ? 'door' : 'window'));
      k.box(-1, 6, -1, 12, 7, 12, L.frame);
      for (let i = 1; i < h; i++) {
        k.storey(2, 2, 8 + 1 - 1, 8, 2 + 5 * i, L, (s) => (s == 0 || i % 2 == 0 ? 'window' : null));
      }
      const y = 2 + 5 * h;
      k.box(1, y, 1, 9, y + 1, 9, L.frame);
      k.hip(1, 1, 9, 9, y + 1, L.roof);
      const cy = y - 3,
        X = 10;
      k.box(5, cy - 2, 5 - 2, 9, cy + 2, 7 - 0, L.frame);
      k.beam(1, 2, X, cy - 12, 5, 24, L.frame), k.beam(2, 1, X + 1, cy, 5 - 12, 24, L.frame);
      for (const s of [1, -1]) {
        for (const u of [1, 2, 3]) k.beam(1, 2, X, s > 0 ? cy + 3 : cy - 11, s > 0 ? 5 + u : 5 - u, 8, L.cloth);
        for (const u of [1, 2, 3]) k.beam(2, 1, X + 1, s > 0 ? cy - u : cy + u, s > 0 ? 5 + 3 : 5 - 11, 8, L.cloth);
      }
      return { k };
    },
    lighthouse(r, L) {
      const k = kit(),
        n = r.int(4, 6);
      k.base(0, 0, 10, 10, 2, 2, L.stone);
      let y = 2;
      for (let i = 0; i < n; i++, y += 4) {
        const w = i < n / 2 ? 0 : 1;
        k.box(w, y, w, 10 - w, y + 4, 10 - w, i % 2 ? L.roof : C.white);
        if (i % 2 == 0) for (const z of [4, 5]) k.beam(1, 2, 10 - w, y, z, 4, i ? L.glass : L.door);
      }
      k.box(-1, y, -1, 11, y + 1, 11, L.stone);
      for (const e of [-1, 11]) k.beam(2, 1, e, y + 2, -1, 12, C.white), k.beam(0, 1, -1, y + 2, e, 12, C.white);
      for (const e of [-1, 11]) for (let i = -1; i < 12; i += 3) k.beam(1, 2, e, y - 2, min(i, 10), 4, C.white), k.beam(1, 0, min(i, 10), y - 2, e, 4, C.white);
      k.storey(2, 2, 8, 8, y + 1, { wall: C.yellow, frame: C.white, glass: C.yellow }, () => null);
      k.hip(1, 1, 9, 9, y + 6, L.roof);
      k.beam(1, 2, 5, y + 7, 5, 4, C.black);
      return { k };
    },
    // Walls with a walk along the top, corner towers, a gatehouse and a keep.
    castle(r, L) {
      const k = kit(),
        W = { ...L, wall: L.stone, frame: L.stone2 },
        a = 5 * r.int(6, 8) + 1,
        b = 5 * r.int(6, 8) + 1,
        h = 2;
      const wall = (x0, z0, x1, z1, n = h) => {
        for (let i = 0; i < n; i++) k.storey(x0, z0, x1, z1, 5 * i, W, () => null);
        k.box(x0 - 1, 5 * n, z0 - 1, x1 + 1, 5 * n + 1, z1 + 1, L.stone2);
        k.battlements(x0 - 1, z0 - 1, x1 + 1, z1 + 1, 5 * n + 1, L.stone2, 1);
      };
      for (const z of [0, b - 6]) wall(5, z, a - 5, z + 6);
      wall(0, 5, 6, b - 5);
      const g = 5 * floor((b - 1) / 10) - 0;
      wall(a - 6, 5, a, g + 1), wall(a - 6, g + 5, a, b - 5);
      const capped = r() < 0.7;
      for (const x of [-3, a - 8]) for (const z of [-3, b - 8]) k.base(x, z, x + 11, z + 11, 1, 1, L.stone2), tower(k, r, W, x, z, 2, 15 + 5 * r.int(0, 1), null, capped ? 0 : 1);
      // The gatehouse.
      const gz = g - 3;
      for (let i = 0; i < 3; i++) k.storey(a - 8, gz, a + 3, gz + 11 + 0, 5 * i, W, (s, j) => (i == 0 && s < 2 ? 'gate' : i == 2 ? 'tall' : null));
      k.box(a - 9, 15, gz - 1, a + 4, 16, gz + 12, L.stone2);
      k.battlements(a - 9, gz - 1, a + 4, gz + 12, 16, L.stone2, 1);
      const cx = floor(a / 2) - 8,
        cz = floor(b / 2) - 8,
        kn = r.int(4, 5);
      k.base(cx, cz, cx + 16, cz + 16, 1, 1, L.stone2);
      for (let i = 0; i < kn; i++) k.storey(cx, cz, cx + 16, cz + 16, 5 * i, W, (s, j) => (i == 0 ? (s == 0 && j == 1 ? 'door' : null) : i % 2 ? 'tall' : j == 1 ? 'window' : null));
      k.box(cx - 1, 5 * kn, cz - 1, cx + 17, 5 * kn + 1, cz + 17, L.stone2);
      if (capped) k.hip(cx - 2, cz - 2, cx + 18, cz + 18, 5 * kn + 1, L.roof);
      else k.battlements(cx - 1, cz - 1, cx + 17, cz + 17, 5 * kn + 1, L.stone2, 1);
      k.flag(cx + 8, 5 * kn + (capped ? 9 : 1), cz + 8, 8, L.cloth);
      return { k };
    },
    // Columns round a hall on steps, under a low roof. A ruin has lost its roof and, more and more to one side, its
    // columns.
    temple(r, L) {
      const k = kit(),
        nx = r.int(3, 5),
        nz = r.int(2, 3),
        X = 6 * nx + 2,
        Z = 6 * nz + 2,
        ruin = !!L.ruin,
        h = r.int(1, 2) * 4 + 4,
        s = L.stone,
        lean = r() * 6.28;
      k.base(0, 0, X, Z, 3, 3, s);
      for (let i = 0; i <= nx; i++)
        for (let j = 0; j <= nz; j++) {
          if (i && j && i < nx && j < nz) continue;
          const x = 6 * i,
            z = 6 * j,
            u = ((i / nx - 0.5) * cos(lean) + (j / nz - 0.5) * sin(lean)) * 1.4 + 0.75 + (r() - 0.5) * 0.4,
            t = ruin ? max(4, min(h, Math.round((u * h) / 4) * 4)) : h;
          // A column: two plates crossed, on a foot, under a head.
          k.box(x - 1, 3, z - 1, x + 3, 4, z + 3, s);
          k.box(x, 3, z - 1, x + 1, (t == h ? 2 : 3) + t, z + 3, s), k.box(x + 1, 3, z - 1, x + 2, (t == h ? 2 : 3) + t, z + 3, s), k.box(x - 1, 3, z, x + 3, (t == h ? 2 : 3) + t, z + 1, s), k.box(x - 1, 3, z + 1, x + 3, (t == h ? 2 : 3) + t, z + 2, s);
          if (t == h) k.box(x - 1, 2 + h, z - 1, x + 3, 3 + h, z + 3, L.stone2 ?? s);
        }
      if (ruin) return { k };
      k.box(-2, 3 + h, -2, X + 2, 5 + h, Z + 2, s);
      k.box(6, 3, 6, X - 6, 3 + h, Z - 6, L.wall);
      for (const z of [Z / 2 - 1, Z / 2]) k.beam(1, 2, X - 6, 3, z, h - 1 > 7 ? 7 : 4, L.door);
      k.hip(-3, -3, X + 3, Z + 3, 5 + h, L.roof);
      return { k };
    },
    // Roof over roof, each storey smaller than the one under it, with a spike on top.
    pagoda(r, L) {
      const k = kit(),
        n = r.int(3, 5);
      let w = 5 * r.int(2, 3) + 1 + (n > 4 ? 5 : 0),
        y = 2,
        o = 0;
      k.base(0, 0, w, w, 2, 3, L.stone);
      for (let i = 0; i < n; i++) {
        k.storey(o, o, o + w, o + w, y, L, (s, j, m) => (i == 0 && s == 0 && j == m >> 1 ? 'door' : (j + i) % 2 ? 'tall' : 'window'));
        y += 5;
        k.box(o - 1, y, o - 1, o + w + 1, y + 1, o + w + 1, L.trim);
        const next = i < n - 1;
        const e = next ? 3 : 3;
        const up = k.hip(o - e, o - e, o + w + e, o + w + e, y + 1, L.roof, next ? 2 : 99);
        if (next) {
          y += 2;
          if (w > 6 && (i % 2 || w > 11)) (w -= 5), (o += 2 + (i & 1));
          else if (w <= 6) w = 6;
        } else {
          k.beam(1, 2, o + (w >> 1), up - 2, o + (w >> 1), 6, L.trim);
        }
      }
      return { k };
    },
    // Two posts and two beams across them.
    torii(r, L) {
      const k = kit(),
        w = r.int(10, 14),
        h = r.int(9, 13),
        c = L.gate ?? L.trim;
      for (const z of [0, w]) k.box(-2, 0, z - 2, 4, 1, z + 4, L.stone), k.box(0, 0, z - 1, 2, h, z + 3, c), k.box(-1, 0, z, 3, h, z + 2, c);
      k.box(-1, h - 4, -2, 3, h - 3, w + 4, c);
      k.box(-1, h, -4, 3, h + 1, w + 6, c), k.box(-1, h + 1, -5, 3, h + 2, w + 7, L.roof);
      return { k };
    },
    // Steps up to a shrine, terrace over terrace.
    pyramid(r, L) {
      const k = kit(),
        n = r.int(4, 6),
        W = 11 + 6 * n;
      for (let i = 0; i < n; i++) {
        k.box(3 * i, 4 * i, 3 * i, W - 3 * i, 4 * i + 3, W - 3 * i, L.stone);
        k.box(3 * i - 1, 4 * i + 3, 3 * i - 1, W - 3 * i + 1, 4 * i + 4, W - 3 * i + 1, L.stone2);
      }
      // The stairs: one step a layer up the front, between two low walls.
      const m = (W >> 1) - 2,
        F = W - 3 * (n - 1) + 1;
      for (let y = 0; y < 4 * n; y++) k.box(F - 4, y, m, F + 4 * n - y, y + 1, m + 5, L.stone);
      k.storey(3 * n, 3 * n, 3 * n + 11, 3 * n + 11, 4 * n, { ...L, wall: L.stone, frame: L.stone2 }, (s, j) => (s == 0 ? 'door' : null));
      k.box(3 * n - 1, 4 * n + 5, 3 * n - 1, 3 * n + 12, 4 * n + 6, 3 * n + 12, L.stone2);
      k.box(3 * n + 2, 4 * n + 6, 3 * n + 2, 3 * n + 9, 4 * n + 8, 3 * n + 9, L.stone);
      return { k };
    },
    // Arches one after the other, two tiers high in places: an aqueduct or an old bridge.
    aqueduct(r, L) {
      const k = kit(),
        n = r.int(4, 7),
        ruin = !!L.ruin,
        gone = ruin ? r.int(1, n - 2) : -1,
        h = 4 * r.int(2, 4);
      for (let i = 0; i <= n; i++) {
        const z = 8 * i;
        if (i == gone + 0 && ruin) {
          k.box(0, 0, z, 6, 4, z + 4, L.stone);
          continue;
        }
        k.box(-1, 0, z - 1, 7, 1, z + 5, L.stone2);
        k.box(0, 0, z, 6, h, z + 4, L.stone);
        k.box(-1, h, z - 1, 7, h + 1, z + 5, L.stone2);
        if (i == n || i == gone - 1) continue;
        // The arch: a triangle in each corner under the deck.
        for (const x of [0, 5]) {
          k.put(solid('HalfBlock', [1, 4, 4], [[0, 1, 0], [0, 0, 0], [0, 1, 1]], [[0, 0, 1]]), x, h - 3 + 0, z + 4, L.stone);
          k.put(solid('HalfBlock', [1, 4, 4], [[0, 1, 1], [0, 0, 1], [0, 1, 0]], [[0, 0, 0]]), x, h - 3 + 0, z + 4, L.stone);
        }
      }
      for (const [a, b] of gone >= 0 ? [[0, 8 * (gone - 1) + 4], [8 * (gone + 1), 8 * n + 4]] : [[0, 8 * n + 4]]) {
        if (b - a < 4) continue;
        k.box(0, h + 1, a, 6, h + 3, b, L.stone);
        k.box(-1, h + 3, a, 7, h + 4, b, L.stone2);
        k.box(-1, h + 1, a, 0, h + 5, b, L.stone2), k.box(6, h + 1, a, 7, h + 5, b, L.stone2);
      }
      return { k };
    },
    obelisk(r, L) {
      const k = kit(),
        n = r.int(3, 5);
      k.base(-1, -1, 7, 7, 3, 3, L.stone2);
      for (let i = 0; i < n; i++) k.box(0, 3 + 4 * i, 0, 6, 7 + 4 * i, 6, L.stone), k.box(-1, 3 + 4 * i + 3, -1, 7, 4 + 4 * i + 3, 7, i % 2 ? L.stone2 : L.trim);
      k.hip(-1, -1, 7, 7, 3 + 4 * n, L.trim);
      return { k };
    },
    well(r, L) {
      const k = kit();
      k.box(0, 0, 0, 6, 1, 6, L.stone), k.box(0, 0, 0, 1, 4, 6, L.stone), k.box(5, 0, 0, 6, 4, 6, L.stone), k.box(0, 0, 0, 6, 4, 1, L.stone), k.box(0, 0, 5, 6, 4, 6, L.stone);
      for (const z of [0, 5]) k.beam(1, 0, 2, 4, z ? 6 : 0, 4, L.frame);
      k.beam(2, 1, 3, 6, 0, 6, L.frame);
      k.hip(-1, -1, 7, 7, 8, L.roof);
      return { k };
    },
    // A sailing ship: a hull that narrows to the bow, decks at two heights, masts with yards and sails.
    ship(r, L) {
      const n = r.int(2, 3),
        len = 14 + n * 7,
        B = 4,
        k = kit(),
        wood = C.brown;
      // The hull, plank on plank: each course a little wider and longer than the one under it.
      const half = [2, 3, 4, 4, 5];
      half.forEach((w, y) => {
        k.box(0 - (y > 2 ? 1 : 0), y, -w, len - 8 + y, y + 1, w, y == 3 ? L.trim : wood);
        for (let i = 0, x = len - 8 + y; i < 3; i++) {
          const q = w - 1 - i * (w > 3 ? 1.4 : 0.8) | 0;
          if (q < 1) break;
          k.box(x - 2, y, -max(2, q), x + 3 + i, y + 1, max(2, q), y == 3 ? L.trim : wood), (x += 2);
        }
      });
      k.box(-1, 5, -5, 9, 8, 5, wood), k.box(-2, 8, -6, 10, 9, 6, L.trim);
      for (const z of [-3, -1, 2]) k.beam(1, 2, -1, 4, z, 4, L.glass);
      k.box(len - 7, 5, -4, len - 1, 6, 4, wood);
      for (const z of [-5, 5]) for (let x = 11; x < len - 8; x += 4) k.beam(0, 1, x, 5, z, 4, L.trim);
      k.beam(0, 1, len - 3, 6, 0, 8, wood), k.beam(0, 2, len - 3, 7, -1, 8, wood);
      for (let i = 0; i < n; i++) {
        const x = 13 + i * 8 - (i == n - 1 ? 1 : 0) + (n == 2 ? i * 2 : 0),
          h = (i == 1 && n == 3) || (n == 2 && i == 0) ? 26 : 21;
        k.beam(1, 2, x, 5, -1, h, wood), k.beam(1, 2, x, 5, 0, h, wood);
        for (const [y, w, t] of [[8, 7, 8], [17, 5, h - 14]]) {
          k.box(x + 1, y, -w, x + 2, y + t - 1 < y + 4 ? y + 4 : y + t - 1, w, L.cloth);
          k.beam(2, 0, x, y + max(4, t - 1), -w - 1, 2 * w + 2, wood);
        }
        k.beam(0, 1, x - 4, 5 + h - 1, 0, 4, L.roof), k.beam(0, 1, x - 4, 5 + h - 2, 0, 4, L.roof);
      }
      return { k, afloat: true };
    },
    // A long low boat with a striped sail.
    boat(r, L) {
      const k = kit(),
        n = r.int(12, 18);
      k.box(2, 0, -2, n - 2, 1, 2, C.brown), k.box(0, 1, -3, n, 2, 3, C.brown), k.box(1, 2, -3, n - 1, 3, 3, L.trim);
      k.box(-3, 1, -2, 1, 2, 2, C.brown), k.box(n - 1, 1, -2, n + 3, 2, 2, C.brown);
      k.beam(1, 2, n + 2, 1, 0, 5, C.brown), k.beam(1, 2, -2, 1, 0, 5, C.brown);
      const m = n >> 1;
      k.beam(1, 2, m, 2, 0, 11, C.brown);
      for (let y = 4; y < 11; y++) k.beam(2, 1, m + 1, y, -4, 8, y % 2 ? L.cloth : L.roof);
      k.beam(2, 0, m, 11, -5, 10, C.brown);
      return { k, afloat: true };
    },
    // Tents round a mast: a camp.
    camp(r, L) {
      const k = kit(),
        n = r.int(3, 5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28 + 0.4,
          x = Math.round(cos(a) * 13),
          z = Math.round(sin(a) * 13),
          l = abs(cos(a)) > 0.7 ? 0 : 2;
        const w = 8;
        l == 0 ? k.steep(0, [z - w / 2, z + w / 2], [x - 4, x + 4], 0, i % 2 ? L.roof : L.cloth) : k.steep(2, [x - w / 2, x + w / 2], [z - 4, z + 4], 0, i % 2 ? L.roof : L.cloth);
      }
      k.box(-2, 0, -2, 2, 1, 2, L.stone);
      k.flag(0, 1, 0, 9, L.cloth);
      return { k };
    },
  };
  function roofOver(k, r, L, l, x0, z0, x1, z1, y) {
    if (L.roofs == 'steep') return l == 2 ? k.steep(2, [x0 - 2, x1 + 2], [z0, z1], y, L.roof, L.gable) : k.steep(0, [z0 - 2, z1 + 2], [x0, x1], y, L.roof, L.gable);
    if (L.roofs == 'flat') {
      k.box(x0, y, z0, x1, y + 1, z1, L.wall);
      k.battlements(x0, z0, x1, z1, y + 1, L.wall, 1);
      return y + 2;
    }
    k.box(x0 - 1, y, z0 - 1, x1 + 1, y + 1, z1 + 1, L.trim);
    const t = k.hip(x0 - 3, z0 - 3, x1 + 3, z1 + 3, y + 1, L.roof, 99, L.trim);
    return t;
  }
  // A tower of nb bays a side, h high, with a cornice and a roof (crown 0), or battlements (1), or by chance (2).
  function tower(k, r, L, x, z, nb, h, foot = null, crown = 0) {
    const w = 5 * nb + 1;
    for (let y = 0; y < h; y += 5) k.storey(x, z, x + w, z + w, y, L, (s, j) => (y == 0 ? (foot && s == 0 && j == 0 ? foot : null) : y >= h - 5 ? 'tall' : (y / 5) % 2 && j == 0 ? 'window' : null));
    k.box(x - 1, h, z - 1, x + w + 1, h + 1, z + w + 1, L.stone2 ?? L.trim);
    if (crown == 2) crown = r() < 0.5 ? 1 : 0;
    if (crown == 1) return k.battlements(x - 1, z - 1, x + w + 1, z + w + 1, h + 1, L.stone2 ?? L.trim, 1), h + 2;
    // Two roofs, the upper one on a lantern.
    k.hip(x - 2, z - 2, x + w + 2, z + w + 2, h + 1, L.roof, nb > 1 ? 2 : 99, L.trim);
    if (nb > 1) {
      const o = x + (w >> 1) - 3,
        p = z + (w >> 1) - 3;
      k.storey(o, p, o + 6, p + 6, h + 2, L, () => 'tall');
      k.hip(o - 1, p - 1, o + 7, p + 7, h + 7, L.roof);
      k.beam(1, 2, o + 3, h + 9, p + 3, 5, L.trim);
      return h + 14;
    }
    return h + 5;
  }

  // ==== bridges ======================================================================================================
  // Built to the road they carry: along z from 0 to len, the road over x 0..w with its underside at layer h, nothing in
  // the space beside and over it (a tile either side, four layers up). The number of arches, piers, frames, towers and
  // hangers follows from the length and the height. ends: how high the ground is at each end.
  const BRIDGES = {
    // One arch in steps, posts standing on it, latticed parapets and a pylon at every corner.
    arch: { fits: (len, h) => h >= 4 && len >= 16 && len <= 64 && len / h < 9, make: (k, r, L, o) => {
      const { len, w, h } = o,
        rise = min(h - 2, Math.round(len * 0.42)),
        foot = h - 2 - rise,
        q = R(r, 2, 2.8),
        y = (z) => foot + rise * Math.pow(max(0, 1 - Math.pow(abs((2 * z) / len - 1), q)), 1 / q),
        cells = [];
      for (let z = 0; z < len; z++) {
        const t = Math.round(min(y(z + 0.5), h - 2)),
          n = Math.round(min(y(z > len / 2 ? z + 1.5 : z - 0.5), h - 2));
        for (let v = max(0, min(t - 2, n - 2)); v <= t; v++) cells.push([z, v]);
      }
      section(k, cells, -2, w + 2, L.stone);
      for (const x of [-2, w + 2]) {
        const gap = r.pick([2, 3]);
        for (let z = 2; z < len - 2; z += gap) {
          const b = Math.round(y(z + 0.5));
          if (h - b >= 3) k.beam(1, 2, x, min(b, h - 4), z, max(4, h - b), L.stone);
        }
        for (let v = h - 5; v > 2; v -= 5) {
          let e = 0;
          while (e < len / 2 && y(e + 0.5) < v) e++;
          if (e >= 5) k.beam(2, 1, x, v, 0, e, L.stone), k.beam(2, 1, x, v, len - e, e, L.stone);
        }
      }
      parapet(k, r, { ...L, rail: L.stone }, o);
      pylons(k, L, o, 5);
    } },
    // A row of arches on piers.
    viaduct: { fits: (len, h) => h >= 5 && len >= 20, make: (k, r, L, o) => {
      const { len, w, h } = o,
        n = max(2, Math.round(len / min(20, max(10, h * 1.3)))),
        cells = [],
        solid2 = new Set(),
        top = h - 1;
      const span = len / n;
      for (let z = 0; z < len; z++) {
        const u = (((z + 0.5) % span) / span) * 2 - 1,
          clear = 1 - 4 / span,
          rad = (span * clear) / 2,
          a = abs(u) < clear ? top - 2 - rad + rad * sqrt(max(0, 1 - (u / clear) ** 2)) : -1;
        for (let v = 0; v < top; v++) if (v >= a) solid2.add(z * 1000 + v);
      }
      for (const c of solid2) {
        const z = floor(c / 1000),
          v = c % 1000;
        if (z == 0 || z == len - 1 || ![[z - 1, v], [z + 1, v], [z, v - 1]].every(([a, b]) => b < 0 || solid2.has(a * 1000 + b))) cells.push([z, v]);
      }
      section(k, cells, -1, w + 1, L.stone, solid2);
      // The faces, a plate deep.
      for (const x of [-1, w]) face(k, solid2, x, L.stone);
      for (let i = 0; i <= n; i++) {
        const z = max(0, min(len - 4, Math.round(i * span) - 2));
        k.box(-3, 0, z, w + 3, 1, z + 4, L.stone2);
        for (const x of [-2, w + 1]) k.box(x, 0, z, x + 1, max(4, top), z + 4, L.stone2);
      }
      k.box(-2, top - 1, 0, w + 2, top, len, L.stone2);
      parapet(k, r, L, o);
    } },
    // Timber frames, one every few tiles, braced in tiers.
    trestle: { fits: (len, h) => h >= 4 && len >= 12, make: (k, r, L, o) => {
      const { len, w, h } = o,
        n = max(2, Math.round(len / 7)),
        c = L.frame;
      for (let i = 0; i <= n; i++) {
        const z = Math.round((i * (len - 2)) / n) + 1,
          tiers = max(1, Math.round((h - 1) / 6));
        for (const x of [-2, 0, w - 1, w + 1]) for (const e of [0, 1]) k.beam(1, 0, x, 0, z - 1 + 2 * e * 0 + e, h - 1, c), k.beam(1, 2, x + e, 0, z - 1, h - 1, c);
        k.box(-3, 0, z - 2 < 0 ? 0 : min(z - 2, len - 4), w + 3, 1, (z - 2 < 0 ? 0 : min(z - 2, len - 4)) + 4, L.stone);
        for (let t = 1; t <= tiers; t++) k.beam(0, 1, -3, Math.round((t * (h - 2)) / tiers), z - 1, w + 6, L.trim), k.beam(0, 1, -3, Math.round((t * (h - 2)) / tiers), z, w + 6, L.trim);
        // Braces: a triangle in every tier's corners.
        for (let t = 0; t < tiers && h >= 8; t++) {
          const y = Math.round((t * (h - 2)) / tiers) + 1;
          if (y + 4 > h - 1) break;
          k.put(solid('HalfBlock', [4, 4, 1], [[0, 0, 0], [0, 1, 0], [1, 0, 0]], [[1, 1, 0]]), -1, y, z - 1, c);
          k.put(solid('HalfBlock', [4, 4, 1], [[1, 0, 0], [1, 1, 0], [0, 0, 0]], [[0, 1, 0]]), w - 3, y, z - 1, c);
        }
      }
      for (const x of [-2, w + 2]) for (let y = 5; y < h - 4; y += 6) k.beam(2, 1, x, y, 0, len, L.trim);
      parapet(k, r, L, o, true);
    } },
    // Two towers, a cable swinging between them and hangers down to the deck.
    suspension: { fits: (len, h) => h >= 6 && len >= 36, make: (k, r, L, o) => {
      const { len, w, h } = o,
        H1 = h + 5 + max(6, Math.round(len * 0.16)),
        a = Math.round(len * 0.22),
        b = len - a,
        c = L.metal ?? L.frame;
      for (const z of [a, b]) {
        k.box(-4, 0, z - 3, w + 4, 2, z + 3, L.stone);
        for (const x of [-3, w + 1]) for (let y = 0; y < H1; y += 5) k.box(x, y, z - 2, x + 2, min(H1, y + 5) < y + 4 ? y + 4 : min(H1, y + 5), z + 2, L.gateC ?? c);
        for (const y of [h + 5, H1 - 3]) k.box(-3, y, z - 1, w + 3, y + 1, z + 3 - 0, L.gateC ?? c), k.box(-3, y + 1, z - 1, w + 3, y + 2, z + 3, L.gateC ?? c);
        for (let y = 4; y < h - 5; y += 6) k.box(-3, y, z - 2, w + 3, y + 1, z + 2, L.gateC ?? c);
      }
      const low = h + 3,
        cable = (z) => (z < a ? low - 2 + ((H1 - low + 2) * z) / a : z > b ? low - 2 + ((H1 - low + 2) * (len - z)) / (len - b) : low + (H1 - low) * (((2 * (z - a)) / (b - a) - 1) ** 2));
      for (const x of [-2, w + 2]) {
        let last = null;
        for (let z = 0; z < len; z++) {
          const y = Math.round(cable(z + 0.5)),
            p = last ?? y;
          // Level pieces where it is flat, upright ones where it climbs.
          if (abs(y - p) > 1) k.beam(1, 2, x, min(y, p) - (max(y, p) - min(y, p) < 4 ? 1 : 0), z, max(4, abs(y - p) + 1), C.black);
          else if (z % 2 == 0 || y != p) k.beam(2, 1, x, y, max(0, min(len - 4, z - 1)), 4, C.black);
          last = y;
          if (z % 3 == 1 && abs(z - a) > 2 && abs(z - b) > 2 && y - h >= 3) k.beam(1, 2, x, h - 1, z, y - h + 2, C.black);
        }
      }
      for (const x of [-2, w + 1]) k.box(x, h - 4, 0, x + 1, h, len, L.stone2);
      parapet(k, r, L, o, true, 1);
    } },
    // A tower or two with stays fanning down in steps.
    stayed: { fits: (len, h) => h >= 6 && len >= 28, make: (k, r, L, o) => {
      const { len, w, h } = o,
        n = len > 56 ? 2 : 1,
        H1 = h + 6 + Math.round((len / n) * 0.36),
        c = L.gateC ?? L.stone2;
      for (let i = 0; i < n; i++) {
        const z = Math.round((len * (i * 2 + 1)) / (2 * n)),
          reach = len / (2 * n) - 2;
        k.box(-4, 0, z - 3, w + 4, 2, z + 3, L.stone);
        for (const x of [-3, w + 1]) k.box(x, 0, z - 2, x + 2, H1, z + 2, c);
        k.box(-3, h + 6, z - 2, w + 3, h + 8, z + 2, c), k.box(-3, H1 - 1, z - 2, w + 3, H1, z + 2, c);
        for (const x of [-2, w + 2])
          for (const s of [-1, 1])
            for (let j = 1; j <= 3; j++) {
              const d = (reach * j) / 3,
                y1 = H1 - 2 - (3 - j) * 3,
                y0 = h + 1;
              for (let u = 1; u < d; u++) {
                const v = Math.round(y1 - ((y1 - y0) * u) / d);
                (y1 - y0) / d > 1 ? k.beam(1, 2, x, v - 2, s > 0 ? z + u : z - u - 1, 4, L.cloth) : k.beam(2, 1, x, v, s > 0 ? z + u - 1 : z - u - 3, 4, L.cloth);
              }
            }
      }
      for (const x of [-2, w + 1]) k.box(x, h - 4, 0, x + 1, h, len, L.stone2);
      parapet(k, r, L, o, true, 1);
    } },
    // Side girders of triangles, on slim piers.
    truss: { fits: (len, h) => h >= 3 && len >= 12, make: (k, r, L, o) => {
      const { len, w, h } = o,
        c = L.gateC ?? L.frame,
        n = floor(len / 4),
        off = (len - 4 * n) >> 1;
      for (const x of [-2, w + 1]) {
        k.beam(2, 1, x + (x < 0 ? 0 : 1), h - 1, 0, len, c), k.beam(2, 1, x + (x < 0 ? 0 : 1), h + 4, 0, len, c);
        for (let i = 0; i < n; i++) {
          const d = i % 2;
          k.put(solid('HalfBlock', [1, 4, 4], [[0, 0, d], [0, 1, d], [0, 0, 1 - d]], [[0, 1, 1 - d]]), x, h, off + 4 * i, c);
        }
        for (let i = 0; i <= n; i++) k.beam(1, 2, x + (x < 0 ? 0 : 1), h, min(len - 1, off + 4 * i), 4, L.stone2);
      }
      const p = max(1, Math.round(len / 16));
      for (let i = 0; i <= p; i++) {
        const z = Math.round((i * (len - 4)) / p);
        k.box(-2, 0, z, w + 2, 1, z + 4, L.stone);
        if (h > 5) for (const x of [-1, w - 1]) k.box(x, 0, z, x + 2, h - 1, z + 4, L.stone);
        k.box(-2, h - 2, z, w + 2, h - 1, z + 4, L.stone2);
      }
    } },
    // A timber bridge under a roof.
    covered: { fits: (len, h) => h >= 3 && len >= 12 && len <= 44, make: (k, r, L, o) => {
      const { len, w, h } = o,
        n = max(2, Math.round(len / 5)),
        ya = h + 5;
      for (let i = 0; i <= n; i++) {
        const z = Math.round((i * (len - 1)) / n);
        for (const x of [-2, w + 2]) k.beam(1, 2, x, h - 1, z, 6, L.frame);
      }
      for (const x of [-2, w + 2]) for (const y of [h, h + 1, h + 4]) k.beam(2, 1, x, y, 0, len, y == h + 4 ? L.frame : L.trim);
      k.box(-3, ya, 0, w + 3, ya + 1, len, L.frame);
      L.roofs == 'steep' ? k.steep(2, [-4, w + 4], [0, len], ya + 1, L.roof, L.gable) : k.hip(-4, -2, w + 4, len + 2, ya + 1, L.roof, 99, L.trim);
      const p = max(1, Math.round(len / 14));
      for (let i = 0; i <= p; i++) {
        const z = Math.round((i * (len - 4)) / p);
        k.box(-2, 0, z, w + 2, 1, z + 4, L.stone2), h > 5 ? k.box(-1, 0, z, w + 1, h - 1, z + 4, L.stone) : k.box(-1, 1, z, w + 1, h - 1, z + 4, L.stone);
      }
    } },
  };
  // Cells [z, y] of the cross-section, filled across x0..x1 with plates lying or standing.
  function section(k, cells, x0, x1, c, solid2 = null) {
    const todo = new Set(cells.map(([z, y]) => z * 1000 + y)),
      ok = solid2 ?? new Set(todo),
      lie = solid('Block', [4, 1, 4]),
      stand = solid('Block', [4, 4, 1]);
    const xs = [];
    for (let x = x0; x < x1 - 4; x += 4) xs.push(x);
    xs.push(x1 - 4);
    for (const s of [...todo].sort((a, b) => (b % 1000) - (a % 1000) || a - b)) {
      if (!todo.has(s)) continue;
      const z = floor(s / 1000),
        y = s % 1000;
      let best = null,
        most = 0;
      for (const d of [0, 1, 2, 3])
        for (const up of [false, true]) {
          const q = [0, 1, 2, 3].map((i) => (up ? z * 1000 + y - d + i : (z - d + i) * 1000 + y));
          if ((up && y - d < 0) || z - d < 0 || q.some((c2) => !ok.has(c2))) continue;
          const n = q.filter((c2) => todo.has(c2)).length;
          if (n > most) (most = n), (best = { q, up, z: up ? z : z - d, y: up ? y - d : y });
        }
      if (!best) continue;
      for (const q of best.q) todo.delete(q);
      for (const x of xs) k.put(best.up ? stand : lie, x, best.y, best.z, c);
    }
  }
  // The same cells as an upright wall one tile thick at x.
  function face(k, cells, x, c) {
    const p = solid('Block', [1, 4, 4]),
      todo = new Set(cells);
    for (const s of [...cells].sort((a, b) => (b % 1000) - (a % 1000) || a - b)) {
      if (!todo.has(s)) continue;
      const z = floor(s / 1000),
        y = s % 1000;
      let best = null,
        most = 0;
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          let n = 0,
            good = y - j >= 0 && z - i >= 0;
          for (let u = 0; u < 4 && good; u++) for (let v = 0; v < 4; v++) {
            const q = (z - i + u) * 1000 + y - j + v;
            if (!cells.has(q)) { good = false; break; }
            if (todo.has(q)) n++;
          }
          if (good && n > most) (most = n), (best = [z - i, y - j]);
        }
      if (!best) continue;
      for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) todo.delete((best[0] + u) * 1000 + best[1] + v);
      k.put(p, x, best[1], best[0], c);
    }
  }
  // The parapets, outside the space beside the road: a rail on posts, with a pattern between them.
  function parapet(k, r, L, { len, w, h }, plain = false, out = 0) {
    const c = L.rail ?? L.stone2,
      kind = plain ? 'posts' : r.pick(['lattice', 'posts', 'boxes']);
    for (const x of [-2 - out, w + 2 + out]) {
      k.beam(2, 1, x, h + 2, 0, len, c), k.beam(2, 1, x, h - 1, 0, len, c);
      if (kind == 'posts') for (let z = 0; z < len; z += 3) k.beam(1, 2, x, h - 1, min(z, len - 1), 4, c);
      else if (kind == 'lattice') {
        for (let z = 0; z < len; z += 2) k.beam(1, 2, x, h - 1, min(z, len - 1), 4, c);
      } else for (let z = 0; z <= len - 5; z += 6) for (const e of [0, 4]) k.beam(1, 2, x, h - 1, z + e, 4, c), k.beam(2, 1, x, h + 1, z, 5, c);
    }
  }
  function pylons(k, L, { len, w, h }, up) {
    for (const x of [-4, w + 2]) for (const z of [0, len - 4]) k.box(x, 0, z, x + 2, h + up - 1, z + 4, L.stone2), k.box(x - 1, h + up - 1, z - 1 + (z ? 0 : 1), x + 3, h + up, z + 5 - (z ? 1 : 0), L.trim);
  }
  // A bridge for a stretch of road len long and w wide, its underside at layer h: {kind, parts, loose}, along z from 0.
  function bridge(r, look, o, only = null) {
    const can = Object.keys(BRIDGES).filter((n) => BRIDGES[n].fits(o.len, o.h) && (!look.bridges || look.bridges.includes(n)) && (!only || n == only));
    if (!can.length) return null;
    const kind = r.pick(can),
      k = kit();
    k.box(-2, o.h - 1, 0, o.w + 2, o.h, o.len, look.deck ?? (kind == 'trestle' || kind == 'covered' ? look.frame : kind == 'viaduct' || kind == 'suspension' || kind == 'stayed' ? look.stone2 : look.stone));
    BRIDGES[kind].make(k, r, look, o);
    const whole = grounded(k.parts);
    calm(whole);
    return { kind, parts: whole, loose: k.parts.length - whole.length };
  }
  let byTurn = null;
  function shapes() {
    byTurn ??= new Map(pieces().map((p) => [p.id * 48 + p.rot * 8 + p.axis, p]));
    return (p) => byTurn.get(p.id * 48 + (p.rot || 0) * 8 + (p.axis || 0));
  }

  // ==== making one ===================================================================================================
  // make(kind, r, {size, look, form}) -> {kind, parts, box, afloat}: blocks standing on layer 0 round the origin, looking along
  // +x, or null when it did not come out whole. look: the map's materials (LOOKS in tm_autodeco_land.js), or one building's own
  // from autodecoFacade.village, which also names its form.
  function make(kind, r, { size = 1, look = {}, form = null } = {}) {
    let parts,
      fixed = null,
      afloat = false;
    if (BEASTS[kind]) {
      const res = sculpt(beast(kind, r, size));
      if (res.parts.length < 8 || res.share < 0.7) return null;
      parts = res.parts;
    } else if (BUILDINGS[kind]) {
      const o = BUILDINGS[kind](r, look, form);
      (parts = o.k.parts), (fixed = o.k.fixed);
      afloat = !!o.afloat;
    } else return null;
    const of = shapes();
    const whole = grounded(parts);
    calm(whole, fixed);
    const loose = parts.length - whole.length;
    // The middle of it to the origin.
    const box = [0, 1, 2].map((i) => [min(...whole.map((p) => floor(of(p).lo[i] + 0.2) + p['xyz'[i]])), max(...whole.map((p) => Math.ceil(of(p).hi[i] - 0.2) + p['xyz'[i]]))]);
    const mx = Math.round((box[0][0] + box[0][1]) / 2),
      mz = Math.round((box[2][0] + box[2][1]) / 2);
    return { kind, afloat, loose, parts: whole.map((p) => ({ ...p, x: p.x - mx, z: p.z - mz })), box: [box[0].map((v) => v - mx), box[1], box[2].map((v) => v - mz)] };
  }

  // Two colours left in one plane anywhere: the part of the two that shows less takes the other's colour. fixed: the
  // glass and the doors of a build on the facade kit. There only a board may change, and never one of those.
  function calm(parts, fixed = null) {
    const may = (p) => !fixed || (p.id == NO.BlockBridge && !fixed.has(p)),
      look = meeting(parts);
    for (let i = 0; i < 6; i++) {
      const bad = look();
      if (!bad.length) return;
      const n = new Map();
      for (const b of bad) for (const p of b.parts) n.set(p, (n.get(p) ?? 0) + 1);
      const done = new Set();
      for (const { parts: [a, b] } of bad) {
        if (done.has(a) || done.has(b) || a.color == b.color) continue;
        const thin = (p) => p.id == NO.BlockBridge;
        let lose = thin(a) != thin(b) ? (thin(a) ? a : b) : n.get(a) > n.get(b) ? a : b;
        if (!may(lose)) lose = lose == a ? b : a;
        if (!may(lose)) continue;
        lose.color = (lose == a ? b : a).color;
        done.add(a), done.add(b);
      }
    }
  }
  // Where two colours would flicker: points where faces of differently coloured parts lie in one plane, look the same
  // way and are in the open. For checking (tools/test); parts: any whose shape is in the table.
  function flicker(parts) {
    return meeting(parts)();
  }
  // The same, to be asked again after parts have taken other colours: which faces meet does not change with those.
  function meeting(parts) {
    const of = shapes(),
      list = [],
      ck = (x, y, z) => ((x + 4096) * 8192 + z + 4096) * 2048 + y + 1024,
      lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    let most = 0;
    for (const p of parts) {
      const s = of(p);
      if (!s) continue;
      list.push([p, s]);
      for (const f of s.faces) {
        const x = f[1] + p.x,
          y = f[2] + p.y,
          z = f[3] + p.z;
        if (f[0] > most) most = f[0];
        if (x < lo[0]) lo[0] = x;
        if (y < lo[1]) lo[1] = y;
        if (z < lo[2]) lo[2] = z;
        if (x > hi[0]) hi[0] = x;
        if (y > hi[1]) hi[1] = y;
        if (z > hi[2]) hi[2] = z;
      }
    }
    const low = lo.map((v) => Math.round(v * 20)),
      [nx, ny, nz] = hi.map((v, i) => Math.round(v * 20) - low[i] + 1),
      wide = !((most + 1) * nx * ny * nz < 9e15), // too big for one number each
      at = wide ? new Map() : new KeyMap(), // a point of a plane -> its number
      first = [], // of each point the first face there
      then = [], // and those after it, in order: [number, part, face]
      met = [];
    for (const [p, s] of list)
      for (const f of s.faces) {
        const a = Math.round((f[1] + p.x) * 20) - low[0],
          b = Math.round((f[2] + p.y) * 20) - low[1],
          c = Math.round((f[3] + p.z) * 20) - low[2],
          k = wide ? f[0] + '|' + a + '|' + b + '|' + c : ((f[0] * nx + a) * nz + c) * ny + b,
          n = at.get(k);
        if (n === undefined) at.set(k, first.length), first.push(p);
        else then.push([n, p, f, null]);
      }
    let cells = null;
    // Those with another block over them do not show.
    const hidden = (o) => {
      if (!cells) {
        cells = new KeyMap();
        for (const q of list) {
          const [p, s] = q;
          for (let x = floor(s.lo[0] + 0.01); x < s.hi[0] - 0.01; x++) for (let y = floor(s.lo[1] + 0.01); y < s.hi[1] - 0.01; y++) for (let z = floor(s.lo[2] + 0.01); z < s.hi[2] - 0.01; z++) {
            const k = ck(x + p.x, y + p.y, z + p.z),
              e = cells.get(k);
            e ? e.push(q) : cells.set(k, [q]);
          }
        }
      }
      for (const [q, t] of cells.get(ck(floor(o[0]), floor(o[1]), floor(o[2]))) ?? []) if (t.planes.every(([a, b, c, d]) => a * (o[0] - q.x) + b * (o[1] - q.y) + c * (o[2] - q.z) < d + 1e-3)) return true;
      return false;
    };
    return () => {
      const out = [],
        seen = new Map(); // number -> the parts there, one of each colour
      for (const m of then) {
        const [n, p, f] = m;
        let e = seen.get(n);
        if (!e) {
          if (first[n].color == p.color) continue;
          seen.set(n, (e = [first[n]]));
        } else if (e.some((q) => q.color == p.color)) continue;
        e.push(p);
        const x = f[1] + p.x,
          y = f[2] + p.y,
          z = f[3] + p.z;
        if (!(y > 0.01)) continue;
        const o = [x + f[4] * 0.06, y + f[5] * 0.06, z + f[6] * 0.06];
        if (!(m[3] ??= [hidden(o)])[0]) out.push({ o, x, y, z, colors: [e[0].color, p.color], parts: [e[0], p] });
      }
      return out;
    };
  }
  // The same looked at exactly, for thin parts too, which flicker() steps over: every two faces of different colours that
  // look the same way in planes less than 0.03 apart, lie over each other and can be seen from outside. For checking.
  function planes(parts) {
    const of = shapes(),
      list = parts.map((p) => [p, of(p)]).filter((q) => q[1]),
      lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    // Our posts have the colour of their material, not that of their number: wooden brown, plastic cream.
    const tint = (p) => (p.id < 1000 ? p.color : p.id < 1700 ? C.white : C.brown);
    const within = ([p, s], x, y, z, slack) => {
      const planes = s.planes;
      for (let i = 0; i < planes.length; i++) if (!(planes[i][0] * (x - p.x) + planes[i][1] * (y - p.y) + planes[i][2] * (z - p.z) < planes[i][3] + slack)) return false;
      return true;
    };
    for (const [p, s] of list) {
      const at = [p.x, p.y, p.z];
      for (let i = 0; i < 3; i++) (lo[i] = min(lo[i], floor(s.lo[i] + at[i]) - 1)), (hi[i] = max(hi[i], Math.ceil(s.hi[i] + at[i]) + 1));
    }
    if (!list.length) return [];
    // A grid over all of it, down to the floor. In each tile the parts that reach into it, as a chain: first of the tile, next
    // of the entry.
    const y0 = min(0, floor(lo[1])),
      nx = hi[0] - lo[0] + 1,
      ny = max(0, hi[1]) - y0 + 1,
      nz = hi[2] - lo[2] + 1,
      cell = (x, y, z) => ((x - lo[0]) * nz + z - lo[2]) * ny + y - y0,
      first = new Int32Array(nx * ny * nz),
      next = [0],
      held = [null],
      solid = new Uint8Array(first.length),
      air = new Uint8Array(first.length);
    for (const q of list) {
      const [p, s] = q;
      if (!Number.isInteger(p.x) || !Number.isInteger(p.y) || !Number.isInteger(p.z)) continue; // (its tiles are none of the grid's)
      for (let x = floor(s.lo[0]); x < s.hi[0]; x++) for (let y = floor(s.lo[1]); y < s.hi[1]; y++) for (let z = floor(s.lo[2]); z < s.hi[2]; z++) {
        const k = cell(x + p.x, y + p.y, z + p.z);
        held.push(q), next.push(first[k]);
        first[k] = held.length - 1;
        if (solid[k]) continue;
        let full = true;
        for (let i = 0; i < 8 && full; i++) full = within(q, x + p.x + (i & 4 ? 0.98 : 0.02), y + p.y + (i & 2 ? 0.98 : 0.02), z + p.z + (i & 1 ? 0.98 : 0.02), 0);
        if (full) solid[k] = 1;
      }
    }
    const filled = (k, x, y, z) => {
      for (let i = first[k]; i; i = next[i]) if (within(held[i], x, y, z, 1e-3)) return true;
      return false;
    };
    // The air outside, let in through every tile that is not full and every gap between two that no board closes.
    const queue = [lo[0], 0, lo[2]];
    air[cell(lo[0], 0, lo[2])] = 1;
    while (queue.length) {
      const z = queue.pop(),
        y = queue.pop(),
        x = queue.pop(),
        here = cell(x, y, z);
      for (let i = 0; i < 6; i++) {
        const a = i < 2 ? 1 - 2 * i : 0,
          b = i == 2 ? 1 : i == 3 ? -1 : 0,
          c = i == 4 ? 1 : i == 5 ? -1 : 0,
          x1 = x + a,
          y1 = y + b,
          z1 = z + c;
        if (x1 < lo[0] || x1 > hi[0] || y1 < lo[1] || y1 > hi[1] || z1 < lo[2] || z1 > hi[2] || y1 < 0) continue;
        const k = cell(x1, y1, z1);
        if (air[k] || solid[k]) continue;
        if ((first[k] || first[here]) && (filled(k, x + 0.5 + a / 2, y + 0.5 + b / 2, z + 0.5 + c / 2) || filled(here, x + 0.5 + a / 2, y + 0.5 + b / 2, z + 0.5 + c / 2))) continue;
        (air[k] = 1), queue.push(x1, y1, z1);
      }
    }
    // Whether a point is in the open air.
    const bare = (o) => {
      const x = floor(o[0]),
        y = floor(o[1]),
        z = floor(o[2]);
      if (x < lo[0] || x > hi[0] || y < y0 || y >= y0 + ny || z < lo[2] || z > hi[2]) return false;
      const k = cell(x, y, z);
      return air[k] > 0 && !filled(k, o[0], o[1], o[2]);
    };
    // The outline of a face, round its middle. (Few are ever looked at.)
    const outline = (e) =>
      (e.face ??= (() => {
        const { a, b, c, d, u, w, P } = e,
          face = e.q[1].verts.filter((v) => abs(a * v[0] + b * v[1] + c * v[2] - d) < 0.02).map((v) => [v[u] + P[u], v[w] + P[w]]),
          mid = [0, 1].map((i) => face.reduce((g, v) => g + v[i], 0) / face.length);
        return face.sort((s, t) => Math.atan2(s[1] - mid[1], s[0] - mid[0]) - Math.atan2(t[1] - mid[1], t[0] - mid[0]));
      })());
    const at = new Map(),
      out = [];
    for (const q of list)
      for (const { n, m, u, w, d, name } of (q[1].looks ??= q[1].planes.map(([a, b, c, d]) => {
        const n = [a, b, c],
          m = [0, 1, 2].reduce((g, i) => (abs(n[i]) > abs(n[g]) + 1e-3 ? i : g), 0),
          [u, w] = [0, 1, 2].filter((i) => i != m);
        return { n, m, u, w, d, name: n.map((v) => Math.round(v * 50)).join() + '|' };
      }))) {
        const [a, b, c] = n,
          P = [q[0].x, q[0].y, q[0].z],
          D = d + a * P[0] + b * P[1] + c * P[2],
          e = { q, n, m, u, w, D, a, b, c, d, P, face: null };
        for (const t of [-1, 0, 1])
          for (const f of at.get(name + (Math.round(D * 20) + t)) ?? []) {
            if (tint(f.q[0]) == tint(q[0])) continue;
            if (abs(f.D - D) > 0.03) continue;
            outline(e), outline(f);
            // What both cover.
            let both = f.face;
            for (let i = 0; i < e.face.length && both.length > 2; i++) {
              const [x0, y0] = e.face[i],
                [x1, y1] = e.face[(i + 1) % e.face.length],
                s = (v) => (x1 - x0) * (v[1] - y0) - (y1 - y0) * (v[0] - x0);
              both = both.flatMap((v, j) => {
                const o = both[(j + 1) % both.length],
                  g = s(v),
                  h = s(o);
                return g >= 0 == h >= 0 ? (g >= 0 ? [v] : []) : [...(g >= 0 ? [v] : []), [0, 1].map((x) => v[x] + ((o[x] - v[x]) * g) / (g - h))];
              });
            }
            if (both.length < 3 || abs(both.reduce((g, v, i) => g + v[0] * both[(i + 1) % both.length][1] - v[1] * both[(i + 1) % both.length][0], 0)) < 0.02) continue;
            const c0 = [0, 1].map((i) => both.reduce((g, v) => g + v[i], 0) / both.length),
              top = max(D, f.D);
            const seen = [c0, ...both.map((v) => [0, 1].map((i) => v[i] * 0.85 + c0[i] * 0.15))].map((v) => {
              const o = [0, 0, 0];
              (o[u] = v[0]), (o[w] = v[1]), (o[m] = (top - n[u] * v[0] - n[w] * v[1]) / n[m]);
              return o.map((x, i) => x + n[i] * 0.035);
            }).find((o) => o[1] > 0.05 && bare(o));
            if (seen) out.push({ at: seen.map((v) => Math.round(v * 10) / 10), n, parts: [f.q[0], q[0]] });
          }
        const key = name + Math.round(D * 20);
        at.has(key) ? at.get(key).push(e) : at.set(key, [e]);
      }
    return out;
  }

  root.TM.autodecoBuilds = { make, calm, kit, sculpt, grounded, pieces, solid, flicker, meeting, planes, BEASTS, BUILDINGS, BRIDGES, bridge, shapes, C };
})();
