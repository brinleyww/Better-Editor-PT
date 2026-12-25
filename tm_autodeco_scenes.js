// Auto deco's composed worlds: stretches composed by hand (tm_autodeco_scenes_data.js), laid along any road.
//
// A world is one sentence, one palette and about thirty scenes: a street, a gorge, a gate, a quay, a keep. This file reads the road in stretches,
// chooses which scene stands where so that the drive tells the world's story (opening, travel, passage, reveal, goal), puts the world's landmarks where
// straights end, and lays everything in the road's own frame. The whole map is made of it, ground and skyline too: tm_autodeco.js calls plan() in the
// place of the land, as it does for a modern city. The palette of the world holds for every part.
//
// How a scene is written: scratch/scenes/FORMAT.md. In short: ahead = tiles along the road, out = tiles from the deck's edge, up = layers over the deck;
// everything is written for the right side, the left is its mirror picture. Land = strips of ground; bays = groups of parts that follow one another.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const BLOCK = 29,
    BRIDGE = 130;
  const LIMIT = [10000, 20000, 35000, 45000]; // parts, by precision
  const DIR = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // heading k: north, west, south, east
  const K = (x, y, z) => ((x + 4096) * 8192 + (z + 4096)) * 8192 + (y + 1024);
  const K2 = (x, z) => (x + 4096) * 8192 + (z + 4096);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
  const hash = (a, b = 0, c = 0) => {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  // ==== the parts ====================================================================================================
  let G = null; // shapes, names: made at the first call
  function shapes() {
    if (G) return G;
    const D = root.TM_SCENES,
      A = root.TM_AUTODECO,
      TD = root.TM_DATA,
      name = [];
    for (const n in A.stock) name[A.stock[n]] = n;
    const own = new Map(TD.parts.map((p) => [p.i, p]));
    const nameOf = (id) => name[id] ?? own.get(id)?.n ?? '';
    const locals = new Map(),
      boxes = new Map(),
      clouds = new Map(),
      faceLists = new Map();
    const key = (p) => p.id * 48 + (p.rot || 0) * 12 + (p.axis || 0);
    const mat = (rot, axis) => (rot % 1 ? root.TM.rotM(axis, rot) : TD.rotations[axis][rot]);
    // the triangles of a turned part about its origin: v 9 numbers each, m its material
    function local(p) {
      const k = key(p);
      let l = locals.get(k);
      if (l) return l;
      const [P, T] = D.mesh[p.id] ?? [[], []],
        q = mat(p.rot || 0, p.axis || 0),
        n = T.length / 4,
        v = new Float64Array(n * 9),
        m = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        m[i] = T[i * 4 + 3];
        for (let j = 0; j < 3; j++) {
          const a = T[i * 4 + j] * 3,
            x = P[a] / 400,
            y = P[a + 1] / 400,
            z = P[a + 2] / 400;
          for (let r = 0; r < 3; r++) v[i * 9 + j * 3 + r] = q[r * 3] * x + q[r * 3 + 1] * y + q[r * 3 + 2] * z;
        }
      }
      locals.set(k, (l = { v, m }));
      return l;
    }
    function box(p) {
      const k = key(p);
      let b = boxes.get(k);
      if (b) return b;
      const v = local(p).v;
      b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) (b[j] = Math.min(b[j], v[i + j])), (b[j + 3] = Math.max(b[j + 3], v[i + j]));
      if (!v.length) {
        const c = own.get(p.id)?.c ?? TD.stockTiles?.[name[p.id]] ?? [[[-2, 0, -2], [1, 0, 1]]];
        const a = [Math.min(...c.map((q) => q[0][0])), Math.min(...c.map((q) => q[0][1])), Math.min(...c.map((q) => q[0][2])), Math.max(...c.map((q) => q[1][0])) + 1, Math.max(...c.map((q) => q[1][1])) + 1, Math.max(...c.map((q) => q[1][2])) + 1],
          q = mat(p.rot || 0, p.axis || 0);
        for (const x of [a[0], a[3]]) for (const y of [a[1], a[4]]) for (const z of [a[2], a[5]]) for (let r = 0; r < 3; r++) {
          const w = q[r * 3] * x + q[r * 3 + 1] * y + q[r * 3 + 2] * z;
          (b[r] = Math.min(b[r], w)), (b[r + 3] = Math.max(b[r + 3], w));
        }
      }
      for (let j = 0; j < 6; j++) b[j] = Math.round(b[j] * 1000) / 1000;
      boxes.set(k, b);
      return b;
    }
    const wbox = (p) => {
      const b = box(p);
      return [b[0] + p.x, b[1] + p.y, b[2] + p.z, b[3] + p.x, b[4] + p.y, b[5] + p.z];
    };
    // points all over its surface, at most 0.4 apart
    function cloud(p) {
      const k = key(p);
      let c = clouds.get(k);
      if (c) return c;
      const v = local(p).v,
        o = [];
      for (let i = 0; i < v.length; i += 9) {
        const d = (a, b) => Math.hypot(v[i + a] - v[i + b], v[i + a + 1] - v[i + b + 1], v[i + a + 2] - v[i + b + 2]),
          n = Math.max(1, Math.ceil(Math.max(d(0, 3), d(0, 6), d(3, 6)) / 0.4));
        for (let a = 0; a <= n; a++)
          for (let b = 0; a + b <= n; b++) {
            const s = (a / n) * 0.96 + 0.0133,
              t = (b / n) * 0.96 + 0.0133;
            for (let j = 0; j < 3; j++) o.push(v[i + j] + (v[i + 3 + j] - v[i + j]) * s + (v[i + 6 + j] - v[i + j]) * t);
          }
      }
      clouds.set(k, (c = Float32Array.from(o)));
      return c;
    }
    // its cloud by columns of one tile, seen from the tile it stands in: x, z, heights from low to high, and the layers they lie in (nudged inward)
    const cols = new Map();
    function columns(p) {
      const X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z), fx = (p.x - X) * 2, fy = (p.y - Y) * 2, fz = (p.z - Z) * 2, k = fx % 1 || fy % 1 || fz % 1 ? -1 : key(p) * 8 + fx * 4 + fy * 2 + fz;
      let l = cols.get(k);
      if (l) return l;
      const c = cloud(p), b = box(p), mx = (b[0] + b[3]) / 2, my = (b[1] + b[4]) / 2, mz = (b[2] + b[5]) / 2, at = new Map();
      for (let i = 0; i < c.length; i += 3) {
        const x = Math.floor(c[i] + p.x - Math.sign(c[i] - mx) * 0.03) - X, z = Math.floor(c[i + 2] + p.z - Math.sign(c[i + 2] - mz) * 0.03) - Z, q = x * 1024 + z;
        let e = at.get(q);
        if (!e) at.set(q, (e = { x, z, y: new Set(), l: new Set() }));
        e.y.add(c[i + 1]), e.l.add(Math.floor(c[i + 1] + p.y - Math.sign(c[i + 1] - my) * 0.03) - Y);
      }
      l = [...at.values()].map((e) => ({ x: e.x, z: e.z, y: Float64Array.from(e.y).sort(), l: [...e.l] }));
      if (k >= 0) cols.set(k, l);
      return l;
    }
    // its flat faces that can lie in one plane with another's: normal, distance, corners, material
    function faces(p) {
      const k = key(p);
      let l = faceLists.get(k);
      if (l) return l;
      const { v, m } = local(p);
      l = [];
      for (let i = 0; i < m.length; i++) {
        const j = i * 9,
          ax = v[j + 3] - v[j], ay = v[j + 4] - v[j + 1], az = v[j + 5] - v[j + 2],
          bx = v[j + 6] - v[j], by = v[j + 7] - v[j + 1], bz = v[j + 8] - v[j + 2];
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, len = Math.hypot(x, y, z);
        if (len < 0.12) continue;
        const n = [x / len
, y / len, z / len];
        l.push({ n, k: Math.round(n[0] * 50) * 40401 + Math.round(n[1] * 50) * 201 + Math.round(n[2] * 50), d: n[0] * v[j] + n[1] * v[j + 1] + n[2] * v[j + 2], v: v.subarray(j, j + 9), m: m[i] });
      }
      faceLists.set(k, l);
      return l;
    }
    const cat = (id) => A.cat[id] ?? '';
    const isOwn = (id) => id >= 1000;
    // role -> colour: [Block parts, other parts of the main game (0 to 3 only), our Scenery parts]
    const colourOf = (pal, role, id) => {
      if (role[0] == 'c' && +role.slice(1)) return isOwn(id) || cat(id) == 'Block' || +role.slice(1) <= 3 ? +role.slice(1) : 0;
      const r = pal[role] ?? pal.stone;
      return isOwn(id) ? r[2] : cat(id) == 'Block' ? r[0] : r[1];
    };
    const mirrored = (id, rot, axis) => {
      if (rot % 1) return [id, (4 - rot) % 4, axis];
      const m = D.mirror[id + ',' + (rot * 6 + axis)];
      return m === undefined ? [id, rot, axis] : m || null;
    };
    const turned = (rot, axis, k) => {
      k = ((k % 4) + 4) % 4;
      if (rot % 1 || axis == 0) return [(rot + k) % 4, axis];
      const o = A.turn[rot * 6 + axis][k];
      return [(o / 6) | 0, o % 6];
    };
    // a text of parts -> list
    const lists = new Map();
    const run = (t) => {
      const m = /^(-?[\d.]+)\.\.(-?[\d.]+)(?::([\d.]+))?$/.exec(t);
      if (!m) return [+t];
      const o = [];
      for (let v = +m[1]; v <= +m[2] + 1e-6; v += +(m[3] || 1)) o.push(v);
      return o;
    };
    function list(t) {
      const n = t?.$;
      if (n == null) return [];
      let l = lists.get(n);
      if (l) return l;
      l = [];
      for (const line of D.texts[n].split('\n')) {
        const [id, r2, axis, role, ...at] = line.split(' ');
        for (const t of at) {
          const q = t.split('/'),
            mk = /^[EX]/.exec(q[0])?.[0];
          for (const o of run(mk ? q[0].slice(1) : q[0])) for (const u of run(q[1])) for (const a of run(q[2])) if (u > -200) l.push({ id: +id, rot: r2 / 2, axis: +axis, role, o, u, a, mk });
        }
      }
      lists.set(n, l);
      return l;
    }
    const byName = (n) => A.stock[n] ?? TD.parts.find((p) => p.n == n)?.i;
    return (G = { D, A, TD, nameOf, own, local, box, wbox, cloud, columns, faces, cat, isOwn, colourOf, mirrored, turned, list, key, byName, UP: byName('BlockSlopeUpLong'), BUSH: byName('SceneryBushBig'), TALL: byName('SceneryTreeTall'), BIG: byName('SceneryTreeBig') });
  }

  // ==== rays: triangles in columns one tile wide =====================================================================
  // T: n triangles, v their corners, part whose they are. late: a part's corners are filled in when the first ray comes near it (T.fill)
  function trisOf(ps, late) {
    const g = shapes(), N = ps.length, first = new Int32Array(N + 1), L = ps.map((p, k) => { const l = g.local(p); first[k + 1] = first[k] + l.m.length; return l; });
    const n = first[N], v = new Float32Array(n * 9), part = new Int32Array(n), full = new Uint8Array(N), no = Int32Array.from(ps.keys());
    const fill = (k) => {
      if (full[k]) return;
      full[k] = 1;
      const l = L[k].v, { x, y, z } = ps[k];
      let o = first[k] * 9;
      for (let j = 0; j < l.length; j += 3) (v[o++] = l[j] + x), (v[o++] = l[j + 1] + y), (v[o++] = l[j + 2] + z);
      part.fill(no[k], first[k], first[k + 1]);
    };
    if (!late) for (let k = 0; k < N; k++) fill(k);
    return { n, v, part, ps, first, full, no, fill };
  }
  // The ground is cut into squares of 16 x 16 tiles; what stands in one is sorted into its columns when the first ray gets there.
  class Rays {
    constructor(T) {
      this.T = T;
      const { ps, n } = T, g = shapes(), N = ps.length, B = new Float32Array(N * 6);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0, o = 0; k < N; k++, o += 6) {
        const p = ps[k], b = g.box(p);
        (B[o] = b[0] + p.x - 0.05), (B[o + 1] = b[1] + p.y - 0.05), (B[o + 2] = b[2] + p.z - 0.05), (B[o + 3] = b[3] + p.x + 0.05), (B[o + 4] = b[4] + p.y + 0.05), (B[o + 5] = b[5] + p.z + 0.05);
        if (B[o] < x0) x0 = B[o];
        if (B[o + 3] > x1) x1 = B[o + 3];
        if (B[o + 2] < z0) z0 = B[o + 2];
        if (B[o + 5] > z1) z1 = B[o + 5];
      }
      if (!N) x0 = x1 = z0 = z1 = 0;
      this.x0 = Math.floor(x0) - 1;
      this.z0 = Math.floor(z0) - 1;
      this.w = Math.ceil(x1) - this.x0 + 2;
      this.h = Math.ceil(z1) - this.z0 + 2;
      const bw = (this.bw = (this.w >> 4) + 1), m = bw * ((this.h >> 4) + 1), off = (this.from = new Int32Array(m + 1)), at = (k, f) => { const o = k * 6; for (let z = (Math.floor(B[o + 2]) - this.z0) >> 4; z <= (Math.floor(B[o + 5]) - this.z0) >> 4; z++) for (let x = (Math.floor(B[o]) - this.x0) >> 4; x <= (Math.floor(B[o + 3]) - this.x0) >> 4; x++) f(z * bw + x, k); };
      const rw = (this.rw = (this.w >> 2) + 1), roof = (this.roof = new Float32Array(rw * ((this.h >> 2) + 1)).fill(-1e9)); // the highest point over every 4 x 4 tiles, and of all
      this.peak = -1e9;
      for (let k = 0, o = 0; k < N; k++, o += 6) {
        at(k, (c) => off[c + 1]++);
        const y = B[o + 4];
        if (y > this.peak) this.peak = y;
        for (let z = (Math.floor(B[o + 2]) - this.z0) >> 2; z <= (Math.floor(B[o + 5]) - this.z0) >> 2; z++) for (let x = (Math.floor(B[o]) - this.x0) >> 2; x <= (Math.floor(B[o + 3]) - this.x0) >> 2; x++) if (y > roof[z * rw + x]) roof[z * rw + x] = y;
      }
      for (let i = 0; i < m; i++) off[i + 1] += off[i];
      const next = off.slice();
      this.who = new Int32Array(off[m]);
      for (let k = 0; k < N; k++) at(k, (c) => (this.who[next[c]++] = k));
      this.squares = new Array(m).fill(null);
      this.seen = new Int32Array(n);
      this.tick = 0;
      this.last = new Int32Array(8).fill(-1); // what was in the way lately
    }
    // One square: off, L = the triangles of each column from low to high, in steps of 1/16; lo, hi their lowest and highest points, top the highest up to there
    square(s) {
      const { T, who, from, bw } = this, { v, first, no } = T, X = this.x0 + (s % bw) * 16, Z = this.z0 + ((s / bw) | 0) * 16, off = new Int32Array(257), I = [], C = [], A = [], E = [];
      let y0 = 1e9, y1 = -1e9;
      for (let w = from[s]; w < from[s + 1]; w++) {
        const k = who[w];
        if (no[k] < 0) continue;
        T.fill(k);
        for (let i = first[k], j = i * 9; i < first[k + 1]; i++, j += 9) {
          let a = v[j], b = a, p = v[j + 1], q = p, c = v[j + 2], d = c, t;
          (t = v[j + 3]) < a ? (a = t) : t > b && (b = t), (t = v[j + 6]) < a ? (a = t) : t > b && (b = t);
          (t = v[j + 5]) < c ? (c = t) : t > d && (d = t), (t = v[j + 8]) < c ? (c = t) : t > d && (d = t);
          (a = Math.floor(a - 0.01) - X), (b = Math.floor(b + 0.01) - X), (c = Math.floor(c - 0.01) - Z), (d = Math.floor(d + 0.01) - Z);
          if (a > 15 || b < 0 || c > 15 || d < 0) continue;
          if (a < 0) a = 0;
          if (b > 15) b = 15;
          if (c < 0) c = 0;
          if (d > 15) d = 15;
          (t = v[j + 4]) < p ? (p = t) : t > q && (q = t), (t = v[j + 7]) < p ? (p = t) : t > q && (q = t);
          p = Math.fround(p - 0.01);
          if (p < y0) y0 = p;
          if (p > y1) y1 = p;
          I.push(i), C.push(a | (b << 4) | (c << 8) | (d << 12)), A.push(p), E.push(Math.fround(q + 0.01));
          for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) off[z * 16 + x + 1]++;
        }
      }
      const n = I.length, steps = new Int32Array(n ? Math.floor((y1 - y0) * 16) + 2 : 1), order = new Int32Array(n);
      for (let i = 0; i < n; i++) steps[Math.floor((A[i] - y0) * 16) + 1]++;
      for (let i = 1; i < steps.length; i++) steps[i] += steps[i - 1];
      for (let i = 0; i < n; i++) order[steps[Math.floor((A[i] - y0) * 16)]++] = i;
      for (let i = 0; i < 256; i++) off[i + 1] += off[i];
      const at = off.slice(), m = off[256], L = new Int32Array(m), lo = new Float32Array(m), hi = new Float32Array(m), top = new Float32Array(m);
      for (let o = 0; o < n; o++) {
        const i = order[o], c = C[i], t = I[i], a = A[i], e = E[i];
        for (let z = (c >> 8) & 15; z <= c >> 12; z++) for (let k = z * 16 + (c & 15); k <= z * 16 + ((c >> 4) & 15); k++) { const q = at[k]++; (L[q] = t), (lo[q] = a), (hi[q] = e), (top[q] = q > off[k] && top[q - 1] > e ? top[q - 1] : e); }
      }
      return (this.squares[s] = { off, L, lo, hi, top });
    }
    // parts that are gone (now[k] < 0) are struck out, the others get their new numbers
    strike(now) {
      this.last.fill(-1);
      const { part, first, full, no } = this.T, N = no.length, out = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        if (no[k] < 0) continue;
        no[k] = now[no[k]];
        if (no[k] < 0) out[k] = 1;
        if (full[k]) part.fill(no[k], first[k], first[k + 1]);
      }
      for (let s = 0; s < this.squares.length; s++) {
        const q = this.squares[s];
        if (!q) continue;
        let w = this.from[s];
        while (w < this.from[s + 1] && !out[this.who[w]]) w++;
        if (w < this.from[s + 1]) for (let i = 0; i < q.L.length; i++) if (part[q.L[i]] < 0) q.hi[i] = -1e9;
      }
    }
    // nearest hit {t, i, front: the face looks at the ray's start}; skip(i) leaves triangles out
    cast(o, d, far, skip) {
      const i = this.shoot(o[0], o[1], o[2], d[0], d[1], d[2], far, skip);
      return i < 0 ? null : { t: this.t, i, front: this.front };
    }
    // where a line meets triangle i: how far, less than 0 from behind, 0 not at all
    meet(i, ox, oy, oz, vx, vy, vz) {
      const v = this.T.v;
      const j = i * 9,
        ax = v[j], ay = v[j + 1], az = v[j + 2],
        ex = v[j + 3] - ax, ey = v[j + 4] - ay, ez = v[j + 5] - az,
        fx = v[j + 6] - ax, fy = v[j + 7] - ay, fz = v[j + 8] - az;
      const px = vy * fz - vz * fy, py = vz * fx - vx * fz, pz = vx * fy - vy * fx, det = ex * px + ey * py + ez * pz;
      if (Math.abs(det) < 1e-9) return 0;
      const qx = ox - ax, qy = oy - ay, qz = oz - az, u = (qx * px + qy * py + qz * pz) / det;
      if (u < -1e-6 || u > 1.000001) return 0;
      const rx = qy * ez - qz * ey, ry = qz * ex - qx * ez, rz = qx * ey - qy * ex, w = (vx * rx + vy * ry + vz * rz) / det;
      if (w < -1e-6 || u + w > 1.000001) return 0;
      const t = (fx * rx + fy * ry + fz * rz) / det;
      return t <= 1e-5 ? 0 : det > 0 ? t : -t;
    }
    // the same without a list in or out: the triangle or -1, the rest in this.t and this.front; any: any hit will do, not the nearest
    shoot(ox, oy, oz, vx, vy, vz, far, skip, any) {
      if (any)
        for (const i of this.last) {
          if (i < 0) break;
          const d = this.meet(i, ox, oy, oz, vx, vy, vz);
          if (d && Math.abs(d) < far && !(skip && skip(i))) return i;
        }
      const tick = ++this.tick, { seen, roof, rw, peak, squares, bw, x0: X, z0: Z, w: W, h: H } = this;
      let best = far, hi = -1, hc = -1, hf = false, s = -1, S = null;
      let x = Math.floor(ox) - X, z = Math.floor(oz) - Z;
      const sx = vx > 0 ? 1 : -1, sz = vz > 0 ? 1 : -1, dx = Math.abs(1 / vx), dz = Math.abs(1 / vz);
      let tx = vx ? (vx > 0 ? Math.floor(ox) + 1 - ox : ox - Math.floor(ox)) * dx : 1e9,
        tz = vz ? (vz > 0 ? Math.floor(oz) + 1 - oz : oz - Math.floor(oz)) * dz : 1e9,
        t = 0;
      while (t <= best) {
        if (x >= 0 && z >= 0 && x < W && z < H) {
          const m = tx < tz ? tx : tz, out = m < best ? m : best, y0 = oy + vy * t, y1 = oy + vy * out, a0 = y0 < y1 ? y0 : y1, a1 = y0 < y1 ? y1 : y0;
          if (a0 > peak && vy >= 0) break;
          if (a0 <= roof[(z >> 2) * rw + (x >> 2)]) {
            const n = (z >> 4) * bw + (x >> 4);
            if (n != s) (s = n), (S = squares[n] ?? this.square(n));
            const { off, L, lo, hi: high, top } = S, c = (z & 15) * 16 + (x & 15);
            let q = off[c], e = off[c + 1];
            if (q < e && top[e - 1] < a0) q = e;
            // up to where the first one reaches the ray
            for (let z = e; q < z; ) { const m = (q + z) >> 1; top[m] < a0 ? (q = m + 1) : (z = m); }
            for (; q < e; q++) {
              if (lo[q] > a1) { if (lo[q] > a1 + 0.07) break; continue; }
              if (high[q] < a0) continue;
              const i = L[q];
              if (seen[i] == tick) continue;
              seen[i] = tick;
              const d = this.meet(i, ox, oy, oz, vx, vy, vz), tt = d < 0 ? -d : d, k = z * W + x;
              // of two at one distance the one that came first in the list counts
              if (!d || tt > best || (tt == best && (hc != k || i > hi)) || (skip && skip(i))) continue;
              (best = tt), (hi = i), (hc = k), (hf = d > 0);
              if (any) return this.last.copyWithin(1, 0), (this.last[0] = i);
            }
          }
        } else if ((x < 0 && sx < 0) || (x >= W && sx > 0) || (z < 0 && sz < 0) || (z >= H && sz > 0)) break;
        if (tx < tz) (t = tx), (tx += dx), (x += sx);
        else (t = tz), (tz += dz), (z += sz);
        if (t >= 1e9) break;
      }
      (this.t = best), (this.front = hf);
      return hi;
    }
  }
  // Rays for a list of parts, kept for the next: when all that has changed since is that parts have gone, those are only struck out.
  class Sight {
    of(ps) {
      const g = shapes(), n = ps.length, { list, R, is } = this;
      if (list) {
        const now = new Int32Array(list.length).fill(-1);
        let k = 0;
        for (let i = 0; i < list.length && k < n; i++) if (list[i] == ps[k]) { const p = ps[k], o = i * 4; if (is[o] != p.x || is[o + 1] != p.y || is[o + 2] != p.z || is[o + 3] != g.key(p)) break; now[i] = k++; }
        if (k == n) {
          if (n == list.length) return R;
          R.strike(now);
          const last = new Float64Array(n * 4);
          for (let i = 0; i < list.length; i++) if (now[i] >= 0) for (let j = 0; j < 4; j++) last[now[i] * 4 + j] = is[i * 4 + j];
          return (this.list = ps), (this.is = last), R;
        }
      }
      const at = new Float64Array(n * 4);
      ps.forEach((p, i) => ((at[i * 4] = p.x), (at[i * 4 + 1] = p.y), (at[i * 4 + 2] = p.z), (at[i * 4 + 3] = g.key(p))));
      return (this.list = ps), (this.is = at), (this.R = new Rays(trisOf(ps, true)));
    }
  }

  // ==== the road as a frame ==========================================================================================
  // f: the line's samples, each with station s, smooth heading, whether it runs along the grid there (on, k) and how far the deck goes to both sides.
  class Road {
    constructor(c) {
      const g = (this.g = shapes());
      this.T = c.T;
      this.parts = c.T.parts;
      const S = c.S;
      const F = (this.f = S.map((p, i) => {
        const a = S[Math.max(0, i - 3)],
          b = S[Math.min(S.length - 1, i + 3)];
        let hx = b.x - a.x,
          hz = b.z - a.z;
        const l = Math.hypot(hx, hz) || 1;
        (hx /= l), (hz /= l);
        const k = Math.abs(hx) > Math.abs(hz) ? (hx < 0 ? 1 : 3) : hz < 0 ? 0 : 2;
        return { i, s: p.s, x: p.x, y: p.y, z: p.z, air: !!p.air, hx, hz, k, on: Math.abs(hx * DIR[k][0] + hz * DIR[k][1]) > 0.985 };
      }));
      this.len = F.at(-1).s;
      // a bend shorter than 5 tiles between two straights of one direction is the line's wobble, a straight shorter than 3 is part of the bend
      const runs = () => {
        const r = [];
        F.forEach((q, i) => {
          const w = q.on ? q.k : -1,
            l = r.at(-1);
          l && l.w == w ? (l.b = i) : r.push({ w, a: i, b: i });
        });
        return r;
      };
      for (const r of runs())
        if (r.w < 0 && F[r.b].s - F[r.a].s < 5 && r.a > 0 && r.b < F.length - 1 && F[r.a - 1].k == F[r.b + 1].k) {
          const k = F[r.a - 1].k, A1 = F[r.a - 1], B1 = F[r.b + 1];
          if (Math.abs((B1.x - A1.x) * DIR[k][1]) + Math.abs((B1.z - A1.z) * DIR[k][0]) < 1.5) for (let i = r.a; i <= r.b; i++) (F[i].on = true), (F[i].k = k);
        }
      for (const r of runs()) if (r.w >= 0 && F[r.b].s - F[r.a].s < 3) for (let i = r.a; i <= r.b; i++) F[i].on = false;
      for (const q of F) {
        const [L0, l] = this.toEdge(q, -1),
          [R0, r] = this.toEdge(q, 1);
        (q.L = L0), (q.R = R0), (q.lipL = l), (q.lipR = r);
      }
      this.kinds();
      this.g = g;
      this.rides(c.ownFrame);
      if (c.ownFrame) for (const q of F) if (q.r && !q.air) q.kind = q.r.kind == 'climb' ? (q.r.up ? 'up' : 'down') : q.r.kind;
    }
    roadAt(x, y, z) {
      for (const d of [0, -1, 1, -2, 2]) {
        const i = this.T.road.get(K(Math.floor(x), Math.floor(y + 0.1) + d, Math.floor(z)));
        if (i != null) return i;
      }
      return -1;
    }
    normal(q, sg) {
      return q.on ? [-DIR[q.k][1] * sg, DIR[q.k][0] * sg] : [-q.hz * sg, q.hx * sg];
    }
    // from the line outward: how far the deck goes, and how high the road's own wall stands there
    toEdge(q, sg) {
      const [nx, nz] = this.normal(q, sg);
      let e = 0, last = -1;
      for (; e < 26; e += 0.5) {
        const i = this.roadAt(q.x + nx * (e + 0.01), q.y, q.z + nz * (e + 0.01));
        if (i < 0) break;
        last = i;
      }
      let lip = 0;
      if (last >= 0 && /Wall|Vertical|Pipe|Loop|Bowl/.test(this.g.nameOf(this.parts[last].id))) {
        const c = this.T.roadCols.get(K2(Math.floor(q.x + nx * (e - 0.49)), Math.floor(q.z + nz * (e - 0.49))));
        if (c) lip = Math.max(0, c[1] + 1 - Math.floor(q.y + 0.01));
      }
      return [e, lip];
    }
    i(s) {
      const F = this.f;
      let a = 0, b = F.length - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        F[m].s < s ? (a = m + 1) : (b = m);
      }
      return a;
    }
    along(q) {
      return q.x * DIR[q.k][0] + q.z * DIR[q.k][1];
    }
    // in a straight: the grid line of the deck's edge over tiles a0..a1 of the way
    gridEdge(q, sg, a0, a1) {
      const [dx, dz] = DIR[q.k], nx = -dz * sg, nz = dx * sg, la = q.x * nx + q.z * nz;
      let out = -1e9;
      for (let a = Math.floor(a0 + 0.01); a < a1 - 0.01; a++) {
        const y = this.deckNear(q, a + 0.5);
        let far = null;
        for (let e = 0; e < 26; e++) {
          const l = Math.floor(la) + e + 0.5;
          if (this.roadAt(dx * (a + 0.5) + nx * l, y, dz * (a + 0.5) + nz * l) < 0) {
            if (far != null || e > 2) break;
          } else far = Math.floor(la) + e + 1;
        }
        if (far != null) out = Math.max(out, far);
      }
      return out == -1e9 ? Math.round(la + (sg > 0 ? q.R : q.L)) : out;
    }
    deckNear(q, a) {
      const F = this.f;
      let i = q.i;
      while (i < F.length - 1 && F[i + 1].k == q.k && this.along(F[i]) < a) i++;
      while (i > 0 && F[i - 1].k == q.k && this.along(F[i]) > a) i--;
      return F[i].y;
    }
    // what the road does at every sample, and in stretches
    kinds() {
      const F = this.f, rows = [];
      F.forEach((q, i) => {
        const a = F[Math.max(0, i - 3)], b = F[Math.min(F.length - 1, i + 3)], g = (b.y - a.y) / Math.max(1, b.s - a.s);
        let turn = Math.atan2(b.hz, b.hx) - Math.atan2(a.hz, a.hx);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        q.bend = turn;
        q.kind = q.air ? 'jump' : q.lipL > 2 && q.lipR > 2 ? 'pipe' : q.lipL > 2 || q.lipR > 2 ? 'wall' : q.on ? (g > 0.12 ? 'up' : g < -0.12 ? 'down' : 'straight') : turn >= 0 ? 'right' : 'left';
        q.slope = g;
        const l = rows.at(-1);
        if (l && l.kind == q.kind) (l.b = i), (l.turn += turn / 6);
        else rows.push({ kind: q.kind, a: i, b: i, turn: turn / 6 });
      });
      for (const r of rows) {
        const len = F[r.b].s - F[r.a].s;
        r.tight = Math.abs(r.turn) > 0.3 && len / Math.abs(r.turn) <= 8;
        for (let i = r.a; i <= r.b; i++) F[i].tight = r.tight;
      }
      this.rows = rows;
    }
    // Wall rides, pipes, climbs and loops, read from the road itself. Every sample gets q.r = {kind: wall | pipe | climb, side: 1 right, -1 left, 0; foot, top: lowest layer of the
    // riding face and the first free one over its lip; back, front: tiles from the line to its outside and to the open edge} and q.loop. A world whose scenes were
    // composed in that frame (opt.ride) also gets the deck's edges, lips, heading and level (q.yd) from it.
    rides(own) {
      const T = this.T, F = this.f.map((q) => ({ ...q })), n = F.length, road = T.road, has = (x, y, z) => road.has(K(Math.floor(x), y, Math.floor(z)));
      const slope = (i) => { const a = F[Math.max(0, i - 2)], b = F[Math.min(n - 1, i + 2)]; return (b.y - a.y) / Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y)); };
      const nrm = (q, sg) => (q.on ? [-DIR[q.k][1] * sg, DIR[q.k][0] * sg] : [-q.hz * sg, q.hx * sg]);
      const kind = F.map((q, i) => { if (q.air) return null; const g = slope(i); if (Math.abs(g) > 0.72) return g > 0 ? 'up' : 'down'; return q.lipL > 2 && q.lipR > 2 ? (q.L + q.R <= 3.5 ? 'side' : 'pipe') : q.lipL > 2 || q.lipR > 2 ? 'side' : null; });
      // a short steep piece between two rides on a wall is the way up or down that wall
      for (let i = 1; i < n; i++) if ((kind[i] == 'up' || kind[i] == 'down') && kind[i - 1] != kind[i]) {
        let j = i;
        while (j < n && kind[j] == kind[i]) j++;
        const sd = (k) => k >= 0 && k < n && [0, 1, 2, 3].some((d) => kind[k + d] == 'side' || kind[k - d] == 'side');
        if (F[Math.min(n - 1, j)].s - F[i].s < 10 && sd(i - 1) && sd(j)) for (let q = i; q < j; q++) kind[q] = 'side';
      }
      // on a climb the heading of the level road before it holds, on a fall that of the road behind it
      const turn = (q, o) => { (q.hx = o.hx), (q.hz = o.hz), (q.k = o.k), (q.on = true); };
      for (let i = 0; i < n; i++) if (kind[i] == 'up') { let o = i; while (o >= 0 && kind[o] == 'up') o--; if (o >= 0) turn(F[i], F[o]); }
      for (let i = n - 1; i >= 0; i--) if (kind[i] == 'down') { let o = i; while (o < n && kind[o] == 'down') o++; if (o < n) turn(F[i], F[o]); }
      const runs = [];
      for (let i = 0; i < n; i++) {
        if (kind[i] != 'side') continue;
        const l = runs.at(-1);
        let bridge = false;
        if (l && F[i].s - F[l[1]].s < 9) { bridge = true; for (let j = l[1] + 1; j < i; j++) if (F[j].L + F[j].R > 4 || F[j].air || kind[j] == 'up' || kind[j] == 'down') bridge = false; }
        if (l && (i - l[1] <= 2 || bridge)) l[1] = i;
        else runs.push([i, i]);
      }
      for (const [a, b] of runs) {
        if (F[b].s - F[a].s < 4) continue;
        let v = 0;
        for (let i = a; i <= b; i++) if (F[i].lipR > 2 != F[i].lipL > 2) v += F[i].lipR > 2 ? 1 : -1;
        if (!v) { let t = 0; for (let i = a + 1; i <= b; i++) { const d = Math.atan2(F[i].hz, F[i].hx) - Math.atan2(F[i - 1].hz, F[i - 1].hx); t += Math.atan2(Math.sin(d), Math.cos(d)); } v = t > 0 ? -1 : 1; }
        const side = Math.sign(v) || 1, made = [];
        for (let i = a; i <= b; i++) {
          const q = F[i], [nx, nz] = nrm(q, side);
          let foot = 1e9, top = -1, back = 0, miss = 0;
          for (let e = -1; e < 16 && miss < 3; e += 0.5) {
            const x = q.x + nx * e, z = q.z + nz * e, c = T.roadCols.get(K2(Math.floor(x), Math.floor(z)));
            if (!c || c[0] > q.y + 9 || c[1] < q.y - 9) { if (e > 1) miss++; continue; }
            let lo = null, hi = null;
            for (let y = c[0]; y <= c[1]; y++) if (y >= q.y - 9 && y <= q.y + 14 && has(x, y, z)) (lo ??= y), (hi = y);
            if (lo == null) continue;
            (foot = Math.min(foot, lo)), (top = Math.max(top, hi + 1)), (back = e + 0.5), (miss = 0);
          }
          if (top < 0 || (q.L + q.R > 20 && foot < q.y - 5)) continue;
          let front = 0;
          for (let e = 0.5; e < 30; e += 0.5) { let hit = false; for (let y = foot; y <= foot + 2; y++) if (has(q.x - nx * e, y, q.z - nz * e)) hit = true; if (hit) front = e + 0.5; else if (e - front > 1.5) break; }
          q.r = { kind: 'wall', side, foot, top, back, front: Math.max(front, 5) };
          q.yd = foot;
          made.push(q);
          if (side > 0) (q.R = back), (q.L = q.r.front), (q.lipR = top - foot), (q.lipL = 0);
          else (q.L = back), (q.R = q.r.front), (q.lipL = top - foot), (q.lipR = 0);
        }
        // a low kerb is no wall
        if (made.length && Math.max(...made.map((q) => q.r.top - q.r.foot)) < 6) for (const q of made) { const o = this.f[q.i]; delete q.yd; delete q.r; (q.L = o.L), (q.R = o.R), (q.lipL = o.lipL), (q.lipR = o.lipR); }
      }
      F.forEach((q, i) => {
        const g = kind[i];
        if (!g || q.r) return;
        if (g == 'pipe') {
          const ext = [1, -1].map((sg) => {
            const [nx, nz] = nrm(q, sg);
            let w = 0, lo = 1e9, hi = -1, miss = 0;
            for (let e = 0; e < 18 && miss < 4; e += 0.5) { let hit = false; for (let y = Math.floor(q.y) - 9; y < q.y + 16; y++) if (has(q.x + nx * e, y, q.z + nz * e)) (hit = true), (lo = Math.min(lo, y)), (hi = Math.max(hi, y)); if (hit) (w = e + 0.5), (miss = 0); else miss++; }
            return { w, lo, hi };
          });
          const foot = Math.min(ext[0].lo, ext[1].lo), top = Math.max(ext[0].hi, ext[1].hi) + 1;
          (q.R = ext[0].w), (q.L = ext[1].w), (q.r = { kind: 'pipe', side: 0, foot, top }), (q.lipL = q.lipR = top - foot), (q.yd = foot);
        } else if (g == 'up' || g == 'down') (q.r = { kind: 'climb', side: 0, up: g == 'up', foot: Math.floor(q.y), top: Math.floor(q.y) + 1 }), (q.L = Math.min(q.L, 16)), (q.R = Math.min(q.R, 16));
      });
      // a loop: up, over and down again. Its samples share one box
      this.loops = [];
      for (let i = 0; i < n; i++) if (F[i].r?.kind == 'climb' && !F[i].loop) {
        let e = i, last = i;
        const fall = (a, b) => { for (let j = a; j < Math.min(n, b); j++) if (F[j].r?.kind == 'climb' && !F[j].r.up) return true; return false; };
        while (e < n && (F[e].r?.kind == 'climb' || (e - last < 28 && fall(e, e + 28)))) { if (F[e].r?.kind == 'climb') last = e; e++; }
        const q0 = F[i], d = DIR[q0.k], nx = -d[1], nz = d[0];
        let L = 0, R = 0, top = 0, foot = 1e9;
        for (let k = i; k <= last; k++) {
          const q = F[k];
          (top = Math.max(top, Math.floor(q.y) + 1)), (foot = Math.min(foot, Math.floor(q.y)));
          for (const sg of [1, -1]) for (let e = 0; e < 30; e += 0.5) {
            const x = q.x + nx * sg * e, z = q.z + nz * sg * e, y = Math.floor(q.y);
            if (!has(x, y, z) && !has(x, y - 1, z) && !has(x, y + 1, z)) break;
            const l = (q.x - q0.x) * nx + (q.z - q0.z) * nz + sg * (e + 0.5);
            (L = Math.max(L, -l)), (R = Math.max(R, l));
          }
        }
        const loop = { L, R, top, foot, a: i, b: last, round: q0.r.up && fall(i, last + 1), x: q0.x, z: q0.z, k: q0.k, high: top - foot };
        this.loops.push(loop);
        for (let k = i; k <= last; k++) F[k].loop = loop;
        i = last;
      }
      this.f.forEach((q, i) => {
        const r = F[i];
        (q.r = r.r), (q.loop = r.loop), (q.up = r.k); // up: the heading on a climb
        if (own) for (const k of ['L', 'R', 'lipL', 'lipR', 'yd', 'hx', 'hz', 'k', 'on']) if (r[k] !== undefined) q[k] = r[k];
      });
      // stretches the road itself asks a scene for
      const sh = (this.shapes = []), f = this.f, add = (kind, a, b, x) => { if (f[b].s - f[a].s >= (x?.least ?? 4)) sh.push({ kind, a, b, from: f[a].s, to: f[b].s, ...x }); };
      for (const l of this.loops) add(l.round ? 'loop' : 'climb', l.a, l.b, { least: l.high >= 6 ? 0 : 99, high: l.high });
      const run = (test, f2) => { for (let i = 0, a = -1, last = -1; i <= n; i++) { const t = i < n && test(f[i], i); if (t) { if (a < 0) a = i; last = i; } else if (a >= 0 && (i == n || i - last > 8)) f2(a, last), (a = -1); } };
      run((q) => q.air, (a, b) => add('jump', a, b));
      run((q) => q.r?.kind == 'wall' && !q.loop, (a, b) => {
        // where the wall changes its side another ride begins
        for (let i = a; i <= b; ) {
          const s0 = f.slice(i, b + 1).find((q) => q.r)?.r.side ?? 0;
          let j = i;
          while (j < b && !(f[j + 1].r && f[j + 1].r.side != s0)) j++;
          const w = f.slice(i, j + 1).filter((q) => q.r);
          add('wall', i, j, { side: s0, width: w.length ? w.map((q) => q.r.back + q.r.front).sort((x, y) => x - y)[w.length >> 1] : 8, least: 6 });
          i = j + 1;
        }
      });
      run((q) => q.r?.kind == 'pipe' && !q.loop, (a, b) => { const w = f.slice(a, b + 1).filter((q) => q.r).map((q) => F[q.i].L + F[q.i].R).sort((x, y) => x - y); const m = w[w.length >> 1]; add(m > 14 ? 'bowl' : 'pipe', a, b, { width: m, least: 8 }); });
      const w0 = F.map((q, i) => this.f[i]);
      run((q, i) => !q.air && !q.r && !q.loop && w0[i].L + w0[i].R >= 13, (a, b) => { let v = 0; for (let i = a; i <= b; i++) v += f[i].lipR - f[i].lipL; add('wide', a, b, { least: 20, side: Math.sign(v) }); });
      sh.sort((x, y) => x.a - y.a);
    }
  }

  // ==== the space that stays free ====================================================================================
  class Free {
    constructor(road, c) {
      this.c = new Map();
      this.driven = c.driven;
      const T = road.T, g = shapes();
      const L1 = (q) => { const i = road.roadAt(q.x, q.y, q.z); return i < 0 ? 0 : road.parts[i].axis; };
      const add = (x, z, lo, hi) => {
        const k = K2(x, z);
        let l = this.c.get(k);
        if (!l) this.c.set(k, (l = []));
        l.push(lo, hi);
      };
      for (const q of road.f) {
        const r = q.air ? 3 : 2, X = Math.floor(q.x), Z = Math.floor(q.z);
        // on a ride the road itself is the limit: behind the wall the car never is
        const hid = q.r ? (x, z) => { for (const t of [0.35, 0.7, 1]) if (T.road.has(K(Math.floor(q.x + (x - q.x) * t), Math.floor(q.y + 1), Math.floor(q.z + (z - q.z) * t)))) return true; return false; } : null;
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if ((q.air ? a * a + b * b <= r * r + 1 : Math.hypot(X + a + 0.5 - q.x, Z + b + 0.5 - q.z) <= 2.2) && !hid?.(X + a + 0.5, Z + b + 0.5)) add(X + a, Z + b, q.air ? q.y - 2 : q.y + 0.12, q.y + (q.air ? 5 : 4.2));
      }
      // over every deck three layers; over a slope from its lower edge up nothing but the slope itself
      for (const [x, y, z] of T.roadTiles) {
        const n = g.nameOf(T.parts[T.road.get(K(x, y, z))].id);
        const foot = /Bottom/.test(n) && !T.parts[T.road.get(K(x, y, z))].axis;
        if ((/Wall|Vertical|Pillar/.test(n) && !foot) || T.road.has(K(x, y + 1, z))) continue;
        add(x, z, y + (/Slope|Climb|Tilt|Bank/.test(n) ? 1.05 : 0.25), y + 3);
      }
      this.curved(road, add);
      // beside the deck, one tile wide from one layer under it to three over it, nothing sticks out: earth and what lies flush with the deck may be there
      this.edge = new Map();
      for (const q of road.f) {
        if (q.air || q.r) continue;
        for (const sg of [1, -1]) {
          const [nx, nz] = road.normal(q, sg), w = sg > 0 ? q.R : q.L, y = q.y;
          if (w >= 25) continue;
          for (const e of [0.1, 0.5, 0.95]) for (const t of [-0.45, 0, 0.45]) {
            const x = Math.floor(q.x + nx * (w + e) + q.hx * t), z = Math.floor(q.z + nz * (w + e) + q.hz * t), k = K2(x, z);
            if (T.roadCols.has(k)) continue;
            const l = this.edge.get(k) ?? this.edge.set(k, []).get(k);
            if (!l.some((v) => Math.abs(v - y) < 0.2)) l.push(y);
          }
        }
      }
      // where the way goes steeply up a loop or over its top nothing stands between its turns
      for (let i = 3; i < road.f.length - 3; i++) {
        const q = road.f[i], a = road.f[i - 3], b = road.f[i + 3], w = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
        if (q.air || (Math.abs(b.y - a.y) / w < 0.75 && L1(q) != 1)) continue;
        const X = Math.floor(q.x), Z = Math.floor(q.z);
        const l = q.loop, side = (x, z) => { if (!l) return false; const e = -(x - l.x) * DIR[l.k][1] + (z - l.z) * DIR[l.k][0]; return e > l.R + 0.6 || e < -l.L - 0.6; };
        for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) if (u * u + v * v < 30 && !side(X + u + 0.5, Z + v + 0.5)) add(X + u, Z + v, q.y - 3, q.y + 5);
      }
    }
    // Quarter pipes, wall rides, loops: every steep face of the road that the driver sees from near is one he may ride, so two tiles before it stay free.
    curved(road, add) {
      const L = road.parts.filter((p) => p.id < 1000 && !/Pillar|Checkpoint|Finish|Start/.test(shapes().nameOf(p.id))), T = trisOf(L), v = T.v, R = new Rays(T), F = road.f, cells = new Map(), C = 12, N = 2;
      for (let i = 0; i < F.length; i += 2) { const k = K2(Math.floor(F[i].x / C), Math.floor(F[i].z / C)); cells.has(k) ? cells.get(k).push(F[i]) : cells.set(k, [F[i]]); }
      for (let t = 0; t < T.n; t++) {
        const j = t * 9, ax = v[j + 3] - v[j], ay = v[j + 4] - v[j + 1], az = v[j + 5] - v[j + 2], bx = v[j + 6] - v[j], by = v[j + 7] - v[j + 1], bz = v[j + 8] - v[j + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz), n = [nx / l, ny / l, nz / l];
        const thin = /Wall|Vertical/.test(shapes().nameOf(L[T.part[t]].id)) && Math.abs(n[1]) > 0.05;
        if (l < (thin ? 0.08 : 0.8) || n[1] > 0.9 || (n[1] < -0.95 && L[T.part[t]].axis != 1)) continue;
        const m = [0, 1, 2].map((k) => (v[j + k] + v[j + 3 + k] + v[j + 6 + k]) / 3 + n[k] * 0.12);
        let seen = 0;
        for (let a = -N; a <= N && !seen; a++) for (let b = -N; b <= N && !seen; b++) for (const q of cells.get(K2(Math.floor(m[0] / C) + a, Math.floor(m[2] / C) + b)) ?? []) {
          const d = [q.x - m[0], q.y + 0.5 - m[1], q.z - m[2]], w = Math.hypot(...d);
          if (w > 24 || d[0] * n[0] + d[1] * n[1] + d[2] * n[2] < 0.3) continue;
          if (R.shoot(m[0], m[1], m[2], d[0] / w || 1e-9, d[1] / w || 1e-9, d[2] / w || 1e-9, w - 0.05, null, true) < 0) { seen = 1; break; }
        }
        if (!seen) continue;
        const k = Math.max(1, Math.ceil(Math.max(Math.hypot(ax, ay, az), Math.hypot(bx, by, bz), Math.hypot(ax - bx, ay - by, az - bz)) / 0.8)), had = new Set();
        for (let a = 0; a <= k; a++) for (let b = 0; a + b <= k; b++) for (let d = 0.5; d <= 2.9; d += 0.8) {
          const s = (a / k) * 0.94 + 0.02, u = (b / k) * 0.94 + 0.02, x = Math.floor(v[j] + ax * s + bx * u + n[0] * d), y = v[j + 1] + ay * s + by * u + n[1] * d, z = Math.floor(v[j + 2] + az * s + bz * u + n[2] * d), key = x + ',' + Math.round(y * 2) + ',' + z;
          if (had.has(key)) continue;
          had.add(key), add(x, z, y - 0.4, y + 0.4);
        }
      }
    }
    hit(p, noEdge) {
      const g = shapes(), top = g.box(p)[4] + p.y, earth = noEdge || p.w == 'land:under' || (p.w?.startsWith('land:') && p.w != 'land:dress'), X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z), py = p.y, drv = this.driven?.size ? this.driven : null;
      for (const c of g.columns(p)) {
        const k = K2(X + c.x, Z + c.z), l = this.c.get(k), e = earth ? undefined : this.edge.get(k), ys = c.y, n = ys.length;
        if (l) for (let j = 0; j < l.length; j += 2) {
          const a = l[j], b = l[j + 1];
          if (ys[n - 1] + py <= a || ys[0] + py >= b) continue;
          for (let i = 0; i < n; i++) if (ys[i] + py > a) { if (ys[i] + py < b) return true; break; }
        }
        if (e) for (const h of e) if (top > h - 0.92 && Math.abs(top - h) > 0.07) for (let i = 0; i < n; i++) if (ys[i] + py > h - 0.9) { if (ys[i] + py < h + 3) return true; break; }
        if (drv) for (const y of c.l) if (drv.has(K(X + c.x, Y + y, Z + c.z))) return true;
      }
      return false;
    }
  }

  // ==== laying =======================================================================================================
  // What stands beside a road may move or go without a gap in it: thin strips, posts, plants.
  const SMALL = /^(BlockBridge|Pillar\w*|BlockSlopeUpLong|BlockQuarter\w*|QuarterBlock)$/;
  class Lay {
    // o: {W: world, pal, put: [{scene, from, to, main}], seed, stock, precision, limit, light}
    constructor(c, road, o) {
      const g = (this.g = shapes());
      this.c = c;
      this.o = o;
      this.W = o.W;
      this.opt = { ...o.W.opt };
      this.pal = o.pal;
      this.seed = o.seed;
      this.road = road;
      this.F = road.f;
      this.fine = !o.stock;
      this.out = [];
      this.notes = new Map();
      this.bayNo = 0;
      this.free = new Free(road, c);
      const F = this.F;
      this.put = o.put.map((p, i) => {
        const a = road.i(p.from), b = road.i(p.to);
        let sum = 0;
        for (let j = a + 1; j <= b; j++) {
          const d = Math.atan2(F[j].hz, F[j].hx) - Math.atan2(F[j - 1].hz, F[j - 1].hx);
          sum += Math.atan2(Math.sin(d), Math.cos(d));
        }
        const outside = sum >= 0 ? -1 : 1, m = p.main ?? 'R';
        return { ...p, i, sc: o.W.scenes[p.scene], name: p.scene, a, b, main: typeof m == 'number' ? m : m == 'R' ? 1 : m == 'L' ? -1 : m == 'out' ? outside : -outside, seed: p.seed ?? o.seed };
      });
      this.near = this.nearMap();
      this.other = new Map(); // how far another part of the road is from a place, asked often
    }
    note(s) {
      this.notes.set(s, (this.notes.get(s) ?? 0) + 1);
    }
    // rays for all that stands, road included
    rays() {
      return (this.sight ??= new Sight()).of([...this.out, ...this.road.parts]);
    }
    // samples of the road by 16 tile squares
    nearMap() {
      const m = new Map();
      this.F.forEach((q, i) => {
        const k = K2(Math.floor(q.x / 16), Math.floor(q.z / 16));
        (m.get(k) ?? m.set(k, []).get(k)).push(i);
      });
      return m;
    }
    // the nearest sample to a place, within 80 tiles; ok(i) says which count
    nearest(x, z, ok, far = 80) {
      const X = Math.floor(x / 16), Z = Math.floor(z / 16), F = this.F;
      let best = -1, d = far * far;
      for (let r = 0; r * 16 - 16 <= Math.sqrt(d) && r < 7; r++)
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) != r) continue;
          for (const i of this.near.get(K2(X + a, Z + b)) ?? []) {
            const e = (F[i].x - x) ** 2 + (F[i].z - z) ** 2;
            if (e < d && (!ok || ok(i))) (d = e), (best = i);
          }
        }
      return [best, Math.sqrt(d)];
    }
    side(p, sg) {
      const s = p.sc, key = sg == p.main ? 'main' : 'other';
      p.sides ??= {};
      if (p.sides[key] !== undefined) return p.sides[key];
      const o = s[key] ?? null, b = s.both ?? null, all = (n) => [...(b?.[n] ?? []), ...(o?.[n] ?? [])];
      return (p.sides[key] = !o ? b : !b ? o : { ...b, ...o, land: o.land ?? b.land, bays: all('bays'), first: all('first'), last: all('last'), once: all('once') });
    }
    // the line ref tiles out of the deck's edge
    pts(sg, ref) {
      const F = this.F, w0 = sg > 0 ? 0 : 1, e = this.rimMode ? (j) => { let m = 0; for (let i = Math.max(0, j - 2); i <= Math.min(F.length - 1, j + 2); i++) if (!F[i].air) m = Math.max(m, this.rim[i][w0].out); return m; } : (j) => (sg > 0 ? F[j].R : F[j].L);
      return F.map((q, i) => {
        let w = e(i);
        if (!q.on) {
          let s = 0, n = 0;
          for (let j = Math.max(0, i - 3); j <= Math.min(F.length - 1, i + 3); j++) if (!F[j].on) (s += e(j)), n++;
          w = s / n;
        }
        const [nx, nz] = this.road.normal(q, sg);
        return [q.x + nx * (w + ref), q.z + nz * (w + ref)];
      });
    }
    // Walks bays along one side, each beginning where the last one ended. In a straight on the grid; in a bend by whole bays in the direction (45
    // degrees, or 90 where a part cannot) that keeps nearest to the curve, so that a wall never tears open.
    walk(sg, ref, ia, ib, next, over, skip = []) {
      const F = this.F, road = this.road, P = over ? F.map((q) => [q.x, q.z]) : this.pts(sg, ref), N = P.length - 1;
      const at = (t) => {
        const i = Math.min(N, Math.max(0, Math.floor(t))), j = Math.min(N, i + 1), f = t - i;
        return [lerp(P[i][0], P[j][0], f), lerp(P[i][1], P[j][1], f)];
      };
      const near = (p, t, far) => {
        let b = t, d = 1e9;
        for (let u = t; u <= Math.min(N, t + far); u += 0.1) {
          const q = at(u), e = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (e < d - 1e-4) (d = e), (b = u);
        }
        return [b, d];
      };
      const go = (t, d) => {
        const s = at(t);
        let u = t;
        while (u < Math.min(N, ib + d)) {
          u += 0.1;
          const q = at(u), h = F[Math.min(N, Math.round(u))];
          if ((q[0] - s[0]) * h.hx + (q[1] - s[1]) * h.hz > 0 && Math.hypot(q[0] - s[0], q[1] - s[1]) >= d - 0.05) return u;
        }
        return null;
      };
      let t = ia, leg = null, pos = null;
      for (let n = 0; n < 4000; n++) {
        const gap = skip.find((g) => t >= g[0] - 1.5 && t < g[1] - 0.5);
        if (gap) (t = gap[1]), (leg = null), (pos = null);
        let bay = next(n, t);
        if (!bay) return;
        if (bay.bend && !over) {
          const q = go(t, bay.len / 2);
          if (q != null) {
            let on = true;
            for (let j = Math.round(t); j <= Math.min(N, Math.round(go(q, bay.len / 2) ?? q)); j++) if (!F[j].on || F[j].k != F[Math.round(t)].k) on = false;
            if (!on) {
              const b = bay.bend, v = [b.put, ...(b.alt ?? [])];
              bay = { ...bay, alt: null, bend: null, ...b, put: v[n % v.length] };
            }
          }
        }
        const len = bay.len;
        if (!(len > 0)) {
          this.stand(bay, sg, ref, t, t, leg && { ...leg, k: leg.k * 2, a0: leg.end }, over, t, pos ?? at(t));
          continue;
        }
        const c = go(t, len / 2);
        if (c == null || c > ib + 0.5) return;
        const e = go(c, len / 2) ?? N, m = F[Math.round(c)];
        let st = null;
        if (m.on) {
          const d = DIR[m.k], al = (q) => d[0] * q[0] + d[1] * q[1];
          let a0 = leg && leg.k == m.k ? leg.end : Math.round(al(at(c)) - len / 2);
          if (!leg && pos) a0 = Math.round(al(pos));
          let ok = true;
          for (let j = Math.max(0, Math.ceil(t)); j <= Math.min(N, Math.floor(e)); j++) if ((!F[j].on || F[j].k != m.k) && Math.abs(road.along(F[j]) - (a0 + len / 2)) < len / 2 - 1) ok = false;
          if (ok) (leg = { k: m.k, end: a0 + len, m }), (st = { k: m.k * 2, a0, m });
        }
        if (st) {
          this.stand(bay, sg, ref, t, e, st, over, c);
          const d = DIR[st.m.k], al = (q) => d[0] * q[0] + d[1] * q[1];
          let u = t;
          while (u < Math.min(N, ib + len) && al(at(u)) < st.a0 + len - 0.05) u += 0.05;
          t = Math.max(u, t + 0.5);
          const nx = -d[1], nz = d[0], a = st.a0 + len, l = over ? st.m.x * nx + st.m.z * nz : sg * (road.gridEdge(st.m, sg, st.a0, a) + ref);
          pos = [nx * l + d[0] * a, nz * l + d[1] * a];
          continue;
        }
        leg = null;
        const can = this.can45(bay), p0 = pos ?? at(t);
        let best = null;
        for (let k = 0; k < 8; k += can ? 1 : 2) {
          const th = (k * Math.PI) / 4, dx = -Math.sin(th), dz = -Math.cos(th);
          if (dx * m.hx + dz * m.hz < 0.3) continue;
          const p1 = [p0[0] + dx * len, p0[1] + dz * len].map((v) => Math.round(v * (can ? 2 : 1)) / (can ? 2 : 1));
          const [u, off] = near(p1, t + 0.1, len * 2.5), [, o2] = near([(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], t, len * 2);
          const cost = off + o2 * 0.7 + (1 - dx * m.hx - dz * m.hz) * 0.8;
          if (!best || cost < best.cost) best = { cost, k, p1, u };
        }
        if (!best) return;
        this.stand(bay, sg, ref, t, best.u, null, over, c, [(p0[0] + best.p1[0]) / 2, (p0[1] + best.p1[1]) / 2], best.k);
        t = Math.max(best.u, t + 0.3);
        pos = best.p1;
        if (t >= ib) return;
      }
    }
    can45(bay) {
      return this.fine && bay.turn45 !== false && [bay.put, bay.down?.put].every((t) => this.g.list(t).every((p) => p.axis < 2));
    }
    // One bay: a rigid group of parts with one turn and one level. test: only say how much of it finds room (0 to 1).
    stand1(bay, sg, ref, t0, t1, st, over, c, centre, turn) {
      const { F, road, g } = this, len = bay.len || 0, N = F.length - 1, i0 = Math.max(0, Math.floor(t0)), i1 = Math.min(N, Math.ceil(t1));
      if (bay.gone || (bay.only && (bay.only == 'straight') != !!st)) return;
      if (bay.flat && Math.abs(F[i0].y - F[i1].y) > 0.4) return;
      let low = 1e9, high = -1e9;
      for (let i = i0; i <= i1; i++) (low = Math.min(low, F[i].yd ?? F[i].y)), (high = Math.max(high, F[i].yd ?? F[i].y));
      (low = Math.floor(low + 0.01)), (high = Math.floor(high + 0.01));
      let jo = bay.jo ?? 0, ja = bay.ja ?? 0;
      if (bay.jog && !bay.jo) {
        const j = (n) => Math.round((hash(Math.round(t0 * 3), n, this.now.seed + sg) - 0.5) * 2 * bay.jog[n]);
        (jo = j(0)), (ja = j(1));
      }
      const mi = F[Math.min(N, Math.round((t0 + t1) / 2))];
      let y = bay.level == 'high' ? high : bay.level == 'mid' ? Math.round((low + high) / 2) : low;
      const part = (f) => { const l = []; for (let i = i0; i <= i1; i++) l.push(f(F[i], i)); return l; };
      if (bay.from == 'lip') y = this.opt.ride && mi.r?.kind == 'wall' ? Math.max(...part((q) => (q.r?.kind == 'wall' ? q.r.top : -99))) : y + (sg > 0 ? mi.lipR : mi.lipL);
      if (bay.from == 'foot') y = Math.min(...part((q) => q.r?.foot ?? Math.floor(q.y)));
      if (bay.from == 'top') y = Math.max(...part((q) => (q.loop?.top ?? q.r?.top ?? Math.floor(q.y + 8))));
      if (bay.from == 'rim') y = Math.max(...part((q, i) => (q.air ? -99 : Math.max(...(over ? [0, 1] : [sg > 0 ? 0 : 1]).map((w) => this.rims()[i][w].top)))));
      if (y < -9) return;
      if (bay.from == 'floor') y = 0;
      if (bay.level == 'base') {
        let m = 1e9;
        for (let i = this.now.a; i <= this.now.b; i++) m = Math.min(m, F[i].y);
        y = Math.floor(m + 0.01);
      }
      let k8, ox, oz, wR, wL;
      const at0 = bay.at0;
      if (at0) {
        (k8 = at0.k * 2), (ox = at0.x), (oz = at0.z), (wR = Math.ceil(at0.w ?? F[i0].R)), (wL = Math.ceil(at0.w ?? F[i0].L));
        if (bay.from != 'floor') y = Math.floor(at0.y + 0.01);
      } else if (st) {
        k8 = st.k;
        const m = st.m, d = DIR[m.k], nx = -d[1], nz = d[0], am = st.a0 + len / 2;
        if (over) {
          const r = st.edge?.[0] ?? road.gridEdge(m, 1, st.a0, st.a0 + Math.max(1, len)), l = st.edge?.[1] ?? road.gridEdge(m, -1, st.a0, st.a0 + Math.max(1, len)), mid = bay.centre ? 0 : Math.floor((r - l) / 2);
          if (bay.centre) wR = wL = bay.centre;
          else (wR = r - mid), (wL = l + mid);
          (ox = nx * mid + d[0] * am), (oz = nz * mid + d[1] * am);
        } else {
          const e = st.edge?.[sg > 0 ? 0 : 1] ?? road.gridEdge(m, sg, st.a0, st.a0 + Math.max(1, len));
          (ox = nx * sg * (e + ref) + d[0] * am), (oz = nz * sg * (e + ref) + d[1] * am);
        }
      } else {
        if (!centre) return;
        const m = F[Math.min(N, Math.round(c))];
        if (turn == null) turn = (((Math.round(Math.atan2(-m.hx, -m.hz) / (Math.PI / 2)) * 2) % 8) + 8) % 8;
        k8 = turn;
        [ox, oz] = k8 % 2 ? centre.map((v) => Math.round(v * 2) / 2) : centre;
        if (over) (wR = Math.round(m.R)), (wL = Math.round(m.L));
      }
      if (bay.wide) (wR += bay.wide), (wL += bay.wide);
      // a landmark may stand further on where the ground right behind the end is taken by road
      if (this.now.shift) (ox += DIR[F[this.now.b].k][0] * this.now.shift), (oz += DIR[F[this.now.b].k][1] * this.now.shift);
      const th = (k8 * Math.PI) / 4, co = Math.cos(th), si = Math.sin(th), name = this.now.name + (bay.name ? ':' + bay.name : ''), odd = k8 % 2;
      const world = (o, a) => [ox + o * co - a * si, oz - o * si - a * co];
      const place = (p, o, mir, dy = 0) => {
        const r = (mir ? g.mirrored(p.id, p.rot, p.axis) : null) ?? [p.id, p.rot, p.axis];
        let [x, z] = world(o, p.a + ja - len / 2), rot, axis;
        if (odd) {
          if (r[2] > 1) return null;
          (rot = (r[1] + k8 / 2) % 4), (axis = r[2]), (x = Math.round(x * 2) / 2), (z = Math.round(z * 2) / 2);
        } else ([rot, axis] = g.turned(r[1], r[2], k8 / 2)), (x = Math.round(x)), (z = Math.round(z));
        return { id: r[0], rot, axis, x, y: y + p.u + dy, z, color: g.colourOf(this.pal, p.role, p.id), role: p.role, w: name };
      };
      const each = (p, f) => {
        if (!over) return f(sg * (p.o + jo - ref), sg < 0);
        if (p.mk == 'E') f(wR + p.o, false), f(-(wL + p.o), true);
        else if (p.mk == 'X') for (let x = -wL + p.o / 2; this.opt.snow || bay.wide ? x - p.o / 2 < wR - 0.01 : x < wR; x += p.o) f(x, false);
        else at0 ? f(sg * p.o, sg < 0) : f(p.o, false);
      };
      const parts = [], push = (q) => q && parts.push(q);
      for (const p of g.list(bay.put)) each(p, (o, m) => push(place(p, o, m)));
      if (bay.level == 'land' && parts.length) {
        let gr;
        if (this.opt.landBox) {
          const foot = parts.map(g.wbox).filter((b) => b[1] <= y + 0.3);
          gr = foot.length ? Math.min(...foot.map((b) => this.groundAt((b[0] + b[3]) / 2, (b[2] + b[5]) / 2))) : y;
        } else {
          const foot = parts.filter((q) => q.y <= y + 1);
          gr = foot.length ? Math.min(...foot.map((q) => this.groundAt(q.x, q.z))) : y;
        }
        for (const q of parts) q.y += gr - y;
        y = gr;
      }
      if (bay.level == 'each')
        for (let i = parts.length; i--; ) {
          const q = parts[i], h = this.groundAt(q.x, q.z);
          if (Math.abs(h - q.y) > 2) parts.splice(i, 1);
          else q.y = h;
        }
      if (bay.spin) for (const q of parts) if (q.id >= 1000 && !q.axis) q.rot = Math.floor(hash(q.x, q.z, this.now.seed) * 4);
      if (bay.down) {
        const step = bay.down.step ?? 1;
        for (const p of g.list(bay.down.put))
          each(p, (o, m) => {
            for (let d = 0; d < 90; d += step) {
              const q = place(p, o, m, -d);
              if (!q) break;
              const b = g.wbox(q), h = this.groundAt((b[0] + b[3]) / 2, (b[2] + b[5]) / 2);
              if (b[4] <= h + 0.01) break;
              if (b[1] < -0.01) {
                (q.y += Math.ceil(-b[1] - 0.01)), parts.push(q);
                break;
              }
              parts.push(q);
            }
          });
      }
      // under the game's floor nothing can stand; thin plates on the road's own tiles go
      let keep = [];
      for (const q of parts) {
        const b = g.wbox(q);
        if (b[4] <= 0.01 || b[1] < -0.3) continue;
        if (this.opt.plates && q.id == BRIDGE && b[4] - b[1] < 0.5) {
          let on = false;
          for (let x = Math.floor(b[0] + 0.05); x < b[3] - 0.05 && !on; x++) for (let z = Math.floor(b[2] + 0.05); z < b[5] - 0.05; z++) if (this.c.T.road.has(K(x, q.y, z))) on = true;
          if (on) continue;
        }
        keep.push(q);
      }
      if (!keep.length) return;
      if (bay.seek && at0) {
        const m = this.seekFree(keep, bay.seek, DIR[at0.k], bay.seekWay);
        if (!m) return this.note('bay without a free place: ' + name);
        for (const q of keep) (q.x += m[0]), (q.z += m[1]);
      }
      // What stands nearer to another stretch of the road than to its own belongs to that one's scene.
      const boat = /^boat/.test(bay.name ?? '');
      if (!bay.force && !boat && !this.now.shift && !at0) {
        const far = keep.filter((q) => this.foreign(q, mi));
        if (far.length) {
          if (!bay.trim && far.length > keep.length * 0.25 && !over) return this.note('bay in another stretch: ' + name);
          const s = new Set(far);
          keep = keep.filter((q) => !s.has(q));
        }
      }
      let bad = bay.force || boat ? [] : keep.filter((q) => this.free.hit(q));
      const e = world(sg * 8, 0), z = world(0, 0), X8 = Math.sign(Math.trunc(Math.round(e[0] - z[0]) / 4)), Z8 = Math.sign(Math.trunc(Math.round(e[1] - z[1]) / 4));
      // it stands right at the deck's edge: a tile or two further out it is clear of the car, and a gate is so much wider
      if (bad.length && !at0) {
        if (over && !bay.wide && !bay.centre && this.stand1({ ...bay, wide: 1, trim: false }, sg, ref, t0, t1, st, over, c, centre, turn)) return true;
        if (!over) for (const n of [1, 2]) {
          const m = keep.map((q) => ({ ...q, x: q.x + X8 * n, z: q.z + Z8 * n })), b = m.filter((q) => this.free.hit(q));
          if (b.length < bad.length * 0.5) (keep = m), (bad = b);
          if (!bad.length) break;
        }
      }
      if (bad.length && this.opt.moveOut && !bay.trim && !over) {
        for (let n = 1; n <= 10; n++) {
          const m = keep.map((q) => ({ ...q, x: q.x + X8 * n, z: q.z + Z8 * n }));
          if (m.some((q) => this.free.hit(q))) continue;
          (keep = m), (bad = []);
          break;
        }
      }
      if (bad.length) {
        const soft = (q) => q.id >= 1000 || SMALL.test(g.nameOf(q.id));
        if (!(bay.trim || (this.opt.soft && bad.every(soft)))) return this.note('bay in the driven space: ' + name);
        const s = new Set(bad);
        keep = keep.filter((q) => !s.has(q));
      }
      // clear: nothing of this bay hangs over the deck of another, lower stretch of the road
      if (bay.clear) {
        const deck = this.decks();
        keep = keep.filter((q) => {
          const b = g.wbox(q);
          let n = 0, all = 0;
          for (let x = Math.floor(b[0] + 0.01); x < b[3] - 0.01; x++) for (let z = Math.floor(b[2] + 0.01); z < b[5] - 0.01; z++) all++, (deck.get(K2(x, z)) ?? []).some((h) => h < b[1] - 1 && h <= y - 3.5 && b[1] - h < 16) && n++;
          return n <= all * 0.3;
        });
        for (let more = true; more; ) {
          more = false;
          keep = keep.filter((q) => {
            if (!/^Pillar/.test(g.nameOf(q.id))) return true;
            const b = g.wbox(q), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2;
            if (b[1] <= this.groundAt(cx, cz) + 0.1) return true;
            const held = keep.some((r) => {
              if (r === q) return false;
              const c = g.wbox(r);
              return c[1] < b[1] - 0.1 && c[4] >= b[1] - 0.1 && c[0] < cx && c[3] > cx && c[2] < cz && c[5] > cz;
            });
            if (!held) more = true;
            return held;
          });
        }
      }
      const no = ++this.bayNo;
      for (const q of keep) (q.g = no), (q.pi = this.now.i), over && (q.span = true), bay.loose && (q.loose = true), bay.trim && (q.trim = true), bay.row && (q.row = bay.row), this.out.push(q);
      return keep.length > 0;
    }
    decks() {
      if (this.deckAt) return this.deckAt;
      const m = new Map(), g = this.g;
      for (const [x, y, z] of this.c.T.roadTiles) {
        const n = g.nameOf(this.road.parts[this.c.T.road.get(K(x, y, z))].id);
        if (/Pillar/.test(n)) continue;
        const k = K2(x, z), l = m.get(k);
        l ? l.push(y) : m.set(k, [y]);
      }
      return (this.deckAt = m);
    }
    // stands nearer to a stretch of the road more than 24 tiles before or after than to its own
    foreign(q, mi) {
      const b = this.g.wbox(q), x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, own = this.nearest(x, z, (i) => Math.abs(this.F[i].s - mi.s) < 24)[1];
      if (own < 8) return false;
      const k = K2(Math.floor(x / 2), Math.floor(z / 2)) * 512 + Math.floor(mi.s / 8);
      let d = this.other.get(k);
      if (d == null) this.other.set(k, (d = this.nearest(x, z, (i) => Math.abs(this.F[i].s - mi.s) > 40 && this.F[i].y < b[4] + 6)[1]));
      return d < own * 0.85;
    }
    // A turn built by hand: written from its entry as if the road went straight on, up to the diagonal; the other half is its mirror picture.
    quarters(p) {
      const Q = p.sc.quarter, skip = [];
      if (!Q) return skip;
      const { road, F, g } = this, done = new Set();
      for (let i = p.a; i <= p.b; i++) {
        const j = road.roadAt(F[i].x, F[i].y, F[i].z);
        if (j < 0 || done.has(j)) continue;
        done.add(j);
        const r = road.parts[j], nm = g.nameOf(r.id).replace('Tilted', ''), w = Q[nm], R = { TurnSharp: 2, TurnShort: 6, TurnLong: 10, TurnLong2: 14, TurnLong3: 18 }[nm];
        if (!w || !R || r.axis || r.rot % 1) continue;
        let a = i, b = i;
        while (a > 0 && road.roadAt(F[a - 1].x, F[a - 1].y, F[a - 1].z) == j) a--;
        while (b < F.length - 1 && road.roadAt(F[b + 1].x, F[b + 1].y, F[b + 1].z) == j) b++;
        if (a < p.a - 3 || b > p.b + 3) continue;
        const loc = (x, z) => {
          for (let q = 0; q < r.rot; q++) [x, z] = [z, -x];
          return [r.x + x, r.z + z];
        };
        const e0 = loc(0, 2), e1 = loc(R, 2 - R), right = Math.hypot(F[a].x - e0[0], F[a].z - e0[1]) < Math.hypot(F[a].x - e1[0], F[a].z - e1[1]);
        const E0 = right ? e0 : e1, k = (r.rot + (right ? 0 : 1)) % 4, h = right ? 1 : -1, d = DIR[k], n = [-d[1], d[0]];
        for (const wh of ['out', 'in']) {
          if (!w[wh]) continue;
          const parts = [];
          for (const q of g.list(w[wh]))
            for (const half of w.whole ? [0] : [0, 1]) {
              let lat = (wh == 'in' ? 1 : -1) * (2 + q.o), al = q.a, mir = wh == 'out', kk = 0;
              if (half) ([lat, al] = [R - al, R - lat]), (mir = !mir), (kk = 1);
              if (h < 0) (lat = -lat), (mir = !mir), (kk = -kk);
              const m = mir ? g.mirrored(q.id, q.rot, q.axis) : [q.id, q.rot, q.axis];
              if (!m) continue;
              const [rot, axis] = g.turned(m[1], m[2], k + kk + 4);
              parts.push({ id: m[0], rot, axis, x: Math.round(E0[0] + n[0] * lat + d[0] * al), y: r.y + q.u, z: Math.round(E0[1] + n[1] * lat + d[1] * al), color: g.colourOf(this.pal, q.role, q.id), role: q.role, w: p.name + ':' + nm });
            }
          if (parts.some((q) => this.free.hit(q, true))) {
            this.note('quarter in the driven space: ' + p.name + ' ' + nm);
            continue;
          }
          const no = ++this.bayNo;
          for (const q of parts) if (g.wbox(q)[4] > 0.01 && !this.free.hit(q)) (q.g = no), (q.pi = p.i), this.out.push(q);
          skip.push([a, b + 1, wh == 'in' ? h : -h]);
        }
      }
      return skip;
    }
    bays0(p, sg, d, over, skip) {
      const rows = new Map(), F = this.F;
      for (const b of d.bays ?? []) (rows.get(b.row ?? 0) ?? rows.set(b.row ?? 0, []).get(b.row ?? 0)).push(b);
      const pick = (b, rep, r) => {
        if ((b.every && (rep + (b.phase ?? 0)) % b.every) || (b.odds != null && hash(rep, r * 31 + sg, p.seed + 7) > b.odds)) return { ...b, gone: true };
        if (!b.alt) return b;
        const v = [b.put, ...b.alt];
        return { ...b, put: v[b.pick == 'seed' ? Math.floor(hash(rep, r * 17 + sg, p.seed) * v.length) : rep % v.length] };
      };
      for (const [r, bs] of rows) {
        let n = 0;
        this.walk(sg, bs[0].ref ?? d.ref ?? 0, p.a, p.b, (m, t) => {
          if (bs[0].cyc) return pick(bs[0], Math.max(0, Math.floor((F[Math.min(F.length - 1, Math.round(t))].s - F[p.a].s) / bs[0].len + 0.5)), r);
          const b = bs[n % bs.length], rep = Math.floor(n++ / bs.length);
          return pick(b, rep, r);
        }, over, skip);
      }
      const once = (b, a) => {
        let done = false;
        this.walk(sg, b.ref ?? d.ref ?? 0, a, Math.min(F.length - 1, a + Math.ceil((b.len || 1) * 2.5)), () => (done ? null : ((done = true), b)), over);
      };
      for (const b of d.once ?? []) once(b, this.road.i(F[p.a].s + (b.at ?? 0)));
      for (const b of d.first ?? []) once(b, p.a);
      for (const b of d.last ?? []) once(b, Math.max(p.a, this.road.i(F[p.b].s - (b.len || 0) - 0.5)));
    }

    // ==== rides, jumps and finishes ==================================================================================
    // For every sample and side: how far the ride's wall reaches at any height, and how high it stands.
    rims() {
      return (this.rim ??= this.F.map((q) => [1, -1].map((sg) => {
        const [nx, nz] = this.road.normal(q, sg), y0 = Math.floor(q.y + 0.01);
        let top = y0, out = sg > 0 ? q.R : q.L, low = y0;
        for (let e = 0.25; e < 26; e += 0.5) {
          const c = this.c.T.roadCols.get(K2(Math.floor(q.x + nx * e), Math.floor(q.z + nz * e)));
          if (!c || c[0] > top + 3 || c[1] < low - 5) break;
          (out = Math.max(out, e + 0.25)), (top = Math.max(top, c[1])), (low = c[1]);
        }
        return { out: Math.round(out * 2) / 2, top: top + 1 };
      })));
    }
    // bays that follow the outside of a ride's wall instead of the deck's edge
    rimBays(p, sg, d, over, skip) {
      const { F, road } = this, rim = this.rims(), old = road.gridEdge, W = ['bays', 'once', 'first', 'last'], part = { ...d };
      for (const w of W) part[w] = (d[w] ?? []).filter((b) => b.edge == 'rim');
      if (over) for (const b of (d.once ?? []).filter((b) => b.whole)) {
        const l = F.slice(p.a, p.b + 1), x = l.map((q) => q.x), z = l.map((q) => q.z);
        this.stand(b, sg, 0, p.a, p.b, null, true, p.a, [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...z) + Math.max(...z)) / 2], F[p.a].k * 2);
      }
      if (!W.some((w) => part[w].length)) return;
      road.gridEdge = (q, s, a0, a1) => {
        const [dx, dz] = DIR[q.k], nx = -dz * s, nz = dx * s;
        let out = null;
        for (let i = Math.max(0, q.i - 40); i <= Math.min(F.length - 1, q.i + 40); i++) {
          const f = F[i], al = f.x * dx + f.z * dz;
          if (f.k != q.k || !f.on || f.air || al < a0 - 0.5 || al > a1 + 0.5) continue;
          out = Math.max(out ?? -1e9, f.x * nx + f.z * nz + rim[i][s > 0 ? 0 : 1].out);
        }
        return out == null ? old.call(road, q, s, a0, a1) : Math.ceil(out - 0.01);
      };
      this.rimMode = true;
      try { this.bays0(p, sg, part, over, skip); } finally { (road.gridEdge = old), (this.rimMode = false); }
    }
    bays(p, sg, d, over, skip) {
      const is = (b) => b.edge == 'rim' || b.whole, W = ['bays', 'once', 'first', 'last'];
      if (W.some((w) => (d[w] ?? []).some(is))) {
        const o = { ...d };
        for (const w of W) o[w] = (d[w] ?? []).filter((b) => !is(b));
        this.bays0(p, sg, o, over, skip), this.rimBays(p, sg, d, over, skip);
      } else this.bays0(p, sg, d, over, skip);
      const { F } = this;
      // round a loop: ahead counts from its middle, E from its two sides, once for each
      for (const b of d.loop ?? []) for (const l of this.road.loops) {
        if (!l.round || l.b < p.a || l.a > p.b) continue;
        const dd = DIR[l.k], al = F.slice(l.a, l.b + 1).map((q) => dd[0] * q.x + dd[1] * q.z), mid = Math.round((Math.min(...al) + Math.max(...al)) / 2), c = -l.x * dd[1] + l.z * dd[0];
        this.stand({ ...b, len: 0 }, 1, 0, l.a, l.b, { k: l.k * 2, m: { ...F[l.a], x: l.x, z: l.z, k: l.k }, a0: mid, edge: [Math.round(c + l.R), Math.round(-c + l.L)] }, true, (l.a + l.b) / 2);
      }
      // at a jump: near counts ahead from the last deck, far from the first deck behind it, mid from its middle
      for (const b of d.jump ?? []) for (let i = Math.max(1, p.a); i <= p.b; i++) {
        if (!F[i].air || F[i - 1].air) continue;
        let e = i;
        while (e < F.length - 1 && F[e].air) e++;
        if (F[e].s - F[i].s < 4) continue;
        const ii = b.side == 'near' ? i - 1 : b.side == 'far' ? e : (i + e) >> 1, m0 = F[ii], n0 = F[b.side == 'far' ? e : i - 1], k = n0.k, m = { ...m0, k, on: true }, c = -m.x * DIR[k][1] + m.z * DIR[k][0], w = m0.air ? n0 : m0;
        this.stand({ ...b, len: 0 }, sg, 0, ii, ii, { k: k * 2, m, a0: Math.round(DIR[k][0] * m.x + DIR[k][1] * m.z), edge: [Math.round(c + w.R), Math.round(-c + w.L)] }, over, ii);
      }
    }
    // One bay, with what it may try when there is no room: outs, give = further out, back = further ahead, or = the next form, shy = never nearer than n tiles to a driven line.
    stand(bay, ...r) {
      if (!(bay.shy || bay.outs || bay.back || bay.give || bay.or)) return this.stand1(bay, ...r);
      for (let f = bay; f; f = f.or && !Array.isArray(f.or) ? { ...f, or: null, ...f.or } : null) {
        const tries = f.outs ? f.outs.map((v) => [v, 0]) : f.back ? [[0, 0], ...f.back.map((v) => [0, v])] : Array.from({ length: (f.give ?? 0) + 1 }, (_, v) => [v, 0]);
        for (const [jo, ja] of tries) {
          const n = this.out.length;
          if (!this.stand1({ ...f, trim: f.outs ? false : f.trim, jo, ja }, ...r)) continue;
          if (!f.shy || !this.shyHit(f.shy, n, f.near == 'own')) return true;
          this.out.length = n;
        }
      }
      return false;
    }
    shyHit(n, from, others) {
      const { F, now: p } = this, B = this.out.slice(from).map(this.g.wbox), lo = [0, 2].map((j) => Math.min(...B.map((b) => b[j]))), hi = [3, 5].map((j) => Math.max(...B.map((b) => b[j])));
      for (let i = 0; i < F.length; i += 2) {
        if (others && i >= p.a - 16 && i <= p.b + 16) continue;
        const f = F[i];
        if (f.x < lo[0] - n || f.x > hi[0] + n || f.z < lo[1] - n || f.z > hi[1] + n) continue;
        for (const b of B) if (b[4] >= f.y - 2 && b[1] <= f.y + 14 && Math.max(b[0] - f.x, 0, f.x - b[3]) ** 2 + Math.max(b[2] - f.z, 0, f.z - b[5]) ** 2 < n * n) return true;
      }
      return false;
    }
    // A group in a frame of its own: fr = {x, z, k: heading, sg, wR, wL}, y = its level. Parts only, nothing is tested.
    build(bay, fr, y) {
      const g = this.g, th = (fr.k * Math.PI) / 2, co = Math.round(Math.cos(th)), si = Math.round(Math.sin(th)), name = (this.now.scene ?? this.now.name) + (bay.name ? ':' + bay.name : ''), parts = [];
      const one = (p, o, mir, dy = 0) => {
        const m = mir ? g.mirrored(p.id, p.rot, p.axis) : [p.id, p.rot, p.axis];
        if (!m) return null;
        const [rot, axis] = g.turned(m[1], m[2], fr.k), a = p.a;
        return { id: m[0], rot, axis, x: Math.round(fr.x + o * co - a * si), y: y + p.u + dy, z: Math.round(fr.z - o * si - a * co), color: g.colourOf(this.pal, p.role, p.id), role: p.role, w: name };
      };
      const each = (p, f) => {
        if (p.mk == 'E') f(fr.wR + p.o, false), f(-(fr.wL + p.o), true);
        else if (p.mk == 'X') for (let x = -fr.wL + p.o / 2; x - p.o / 2 < fr.wR - 0.01; x += p.o) f(x, false);
        else f(fr.sg * p.o, fr.sg < 0);
      };
      for (const p of g.list(bay.put)) each(p, (o, m) => { const q = one(p, o, m); if (q) parts.push(q); });
      if (bay.down) for (const p of g.list(bay.down.put)) each(p, (o, m) => {
        for (let d = 0, st = bay.down.step ?? 1; d < 120; d += st) {
          const q = one(p, o, m, -d);
          if (!q) break;
          const b = g.wbox(q);
          if (b[4] <= this.groundAt((b[0] + b[3]) / 2, (b[2] + b[5]) / 2) + 0.01) break;
          if (b[1] < -0.01) { (q.y += Math.ceil(-b[1] - 0.01)), parts.push(q); break; }
          parts.push(q);
        }
      });
      return parts.filter((q) => { const b = g.wbox(q); return b[4] > 0.01 && b[1] > -0.3; });
    }
    inRoad(q) {
      const b = this.g.wbox(q), T = this.c.T;
      for (let x = Math.floor(b[0] + 0.21); x < b[3] - 0.2; x++) for (let z = Math.floor(b[2] + 0.21); z < b[5] - 0.2; z++) {
        const c = T.roadCols.get(K2(x, z));
        if (c) for (let y = Math.max(c[0], Math.floor(b[1] + 0.21)); y <= c[1] && y < b[4] - 0.2; y++) if (T.road.has(K(x, y, z))) return true;
      }
      return false;
    }
    // cells of 2 x 2 x 2 that built parts fill
    cellsOf(q, f) {
      const b = this.g.wbox(q);
      for (let x = Math.floor((b[0] + 0.3) / 2); x <= Math.floor((b[3] - 0.3) / 2); x++) for (let z = Math.floor((b[2] + 0.3) / 2); z <= Math.floor((b[5] - 0.3) / 2); z++) for (let y = Math.floor((b[1] + 0.3) / 2); y <= Math.floor((b[4] - 0.3) / 2); y++) if (f(K(x, y, z)) === true) return true;
      return false;
    }
    // One group whole or not at all; thin things in the way are left out of it.
    tryPut(bay, fr, y, own) {
      const small = (q) => q.id >= 1000 || /^(BlockBridge|Pillar\w*)$/.test(this.g.nameOf(q.id)), busy = (this.busy ??= new Set());
      let parts = this.build(bay, fr, y), bad = parts.filter((q) => this.inRoad(q) || this.free.hit(q));
      if (!parts.length) return false;
      if (bad.length && (bay.trim || bad.every(small))) { const s = new Set(bad); (parts = parts.filter((q) => !s.has(q))), (bad = []); }
      if (bad.length || !parts.length) return false;
      if (!bay.over && parts.some((q) => !small(q) && this.cellsOf(q, (k) => busy.has(k) && !own?.has(k)))) return false;
      const no = ++this.bayNo;
      for (const q of parts) (q.g = no), (q.pi = this.now.i), this.out.push(q), this.cellsOf(q, (k) => { if (!busy.has(k)) own?.add(k); busy.add(k); });
      return true;
    }
    // The riding walls as faces: rows of quarter ramps and wall pieces with one back plane.
    // {d: back direction, p: back plane along d, a0, a1: along the wall, y0, y1, cols: a -> [foot, top], s0, s1: stations of the drive on it, along: 1, -1, 0 = straight up into it}
    faces() {
      if (this.rideFaces) return this.rideFaces;
      const { g, road, F } = this, l = [];
      for (const p of road.parts) {
        const n = g.nameOf(p.id);
        if (!/WallTrack|SlopeVertical|SlopeToVertical|UpVertical/.test(n) || p.rot % 1) continue;
        const v = g.local(p).v, b = g.wbox(p), h = b[4] - b[1], top = b[4] - p.y - 0.05, bot = b[1] - p.y + 0.05, cx = (b[0] + b[3]) / 2 - p.x, cz = (b[2] + b[5]) / 2 - p.z;
        let sx = 0, sz = 0, m = 0, d = -1;
        if (b[3] - b[0] < 0.6) d = (b[0] + b[3]) / 2 > p.x ? 3 : 1;
        else if (b[5] - b[2] < 0.6) d = (b[2] + b[5]) / 2 > p.z ? 2 : 0;
        else for (let i = 0; i < v.length; i += 3) if (/Top/.test(n) ? v[i + 1] < bot : v[i + 1] > top) (sx += v[i] - cx), (sz += v[i + 2] - cz), m++;
        if (d < 0) {
          if (!m || h < 1.5) continue;
          (sx /= m), (sz /= m);
          if (Math.max(Math.abs(sx), Math.abs(sz)) < 1 || Math.abs(Math.abs(sx) - Math.abs(sz)) < 0.7) continue;
          d = Math.abs(sx) > Math.abs(sz) ? (sx > 0 ? 3 : 1) : sz > 0 ? 2 : 0;
        }
        const a = d % 2 ? [b[2], b[5]] : [b[0], b[3]];
        l.push({ d, pl: Math.round(d == 3 ? b[3] : d == 1 ? -b[0] : d == 2 ? b[5] : -b[2]), a0: Math.round(a[0]), a1: Math.round(a[1]), y0: Math.round(b[1]), y1: Math.round(b[4]) });
      }
      const by = new Map(), out = [];
      for (const q of l) { const k = q.d + '/' + q.pl; (by.get(k) ?? by.set(k, []).get(k)).push(q); }
      for (const row of by.values()) for (const todo = new Set(row); todo.size; ) {
        const st = [todo.values().next().value], set = [];
        todo.delete(st[0]);
        while (st.length) { const q = st.pop(); set.push(q); for (const r of todo) if (r.a0 <= q.a1 && r.a1 >= q.a0 && r.y0 <= q.y1 + 2 && r.y1 >= q.y0 - 2) todo.delete(r), st.push(r); }
        const f = { d: row[0].d, p: row[0].pl, a0: Math.min(...set.map((q) => q.a0)), a1: Math.max(...set.map((q) => q.a1)), y0: Math.min(...set.map((q) => q.y0)), y1: Math.max(...set.map((q) => q.y1)), cols: new Map(), n: 0 };
        for (const q of set) for (let a = q.a0; a < q.a1; a++) { const c = f.cols.get(a); c ? ((c[0] = Math.min(c[0], q.y0)), (c[1] = Math.max(c[1], q.y1))) : f.cols.set(a, [q.y0, q.y1]); }
        const [dx, dz] = DIR[f.d];
        let best = [], run = [];
        F.forEach((q, i) => {
          const n = q.x * dx + q.z * dz, a = f.d % 2 ? q.z : q.x;
          if (q.air || n > f.p + 0.3 || n <= f.p - 7 || a <= f.a0 - 1 || a >= f.a1 + 1 || q.y <= f.y0 - 1.5 || q.y >= f.y1 + 1) return;
          if (run.length && i - run.at(-1) > 8) { if (run.length > best.length) best = run; run = []; }
          run.push(i);
        });
        if (run.length > best.length) best = run;
        f.n = best.length;
        if (best.length) {
          const a = F[best[0]], b = F[best.at(-1)], da = f.d % 2 ? b.z - a.z : b.x - a.x;
          let up = 0;
          for (let i = 1; i < best.length; i++) up += Math.abs(F[best[i]].y - F[best[i - 1]].y);
          (f.s0 = a.s), (f.s1 = b.s), (f.along = Math.abs(da) > Math.max(3, up * 0.6) ? Math.sign(da) : 0);
        }
        if (f.y1 - f.y0 >= 2 && f.a1 - f.a0 >= 2 && f.n > 1) out.push(f);
      }
      const r = [], used = new Set();
      out.sort((a, b) => a.s0 - b.s0);
      for (const f of out) for (const h of out) {
        if (f == h || used.has(f) || used.has(h) || (f.d + 2) % 4 != h.d || !f.along || !h.along) continue;
        const w = f.p + h.p, a0 = Math.max(f.a0, h.a0), a1 = Math.min(f.a1, h.a1);
        if (w >= 6 && w <= 30 && a1 - a0 >= 8 && Math.abs(f.y0 - h.y0) <= 3 && f.y1 < f.y0 + 14) used.add(f), used.add(h), r.push({ kind: 'pipe', faces: [f, h], a0, a1, s0: Math.min(f.s0, h.s0), s1: Math.max(f.s1, h.s1) });
      }
      for (const f of out) if (!used.has(f)) { if (f.along && f.a1 - f.a0 >= 8) r.push({ kind: 'wall', faces: [f], s0: f.s0, s1: f.s1 }); else if (!f.along && f.y1 - f.y0 >= 4) r.push({ kind: 'climb', faces: [f], s0: f.s0, s1: f.s1 }); }
      return (this.rideFaces = r.sort((a, b) => a.s0 - b.s0));
    }
    // Scenes that follow a riding wall, a pipe, a climb or the ground under a high road instead of the deck's edge (field frame).
    frames(p) {
      const sc = p.sc, { F } = this, T = this.c.T, own = new Set(), R = this.faces(), inR = (q) => q.s1 >= F[p.a].s - 3 && q.s0 <= F[p.b].s + 3, gone = (b, n) => b.every && (n + (b.phase ?? 0)) % b.every;
      const any = (bay, fr, yOf) => { for (const b of [bay, ...(bay.or ?? [])]) { const q = { ...bay, ...b, or: null }; if (b !== bay && !b.down) delete q.down; if (this.tryPut(q, fr, yOf(q), own)) return true; } return false; };
      const need = (h) => !sc.need || (h >= sc.need[0] && h <= sc.need[1]);
      if (sc.frame == 'wall') for (const r of R) {
        if (!inR(r) || (r.kind != 'wall' && !(r.kind == 'pipe' && sc.pipe))) continue;
        for (const f of r.faces) {
          if (!need(f.y1 - f.y0)) continue;
          const dv = DIR[f.d], al = f.along || 1, k = f.d % 2 ? (al > 0 ? 2 : 0) : al > 0 ? 3 : 1, sg = -DIR[k][1] * dv[0] + DIR[k][0] * dv[1], Len = f.a1 - f.a0;
          const at = (a) => { const t = al > 0 ? f.a0 + a : f.a1 - a; return f.d % 2 ? { x: dv[0] * f.p, z: t } : { x: t, z: dv[1] * f.p }; };
          const top = (a, n) => { let u = -1e9; for (let i = 0; i < Math.max(1, n); i++) { const c = f.cols.get(Math.floor(al > 0 ? f.a0 + a + i : f.a1 - a - i - 1)); if (c) u = Math.max(u, c[1]); } return u < -1e8 ? f.y1 : u; };
          const lay = (b, a, n) => any(b, { ...at(a), k, sg, wL: 0, wR: 0 }, (q) => (q.from == 'floor' ? 0 : q.from == 'deck' ? f.y0 : top(Math.max(0, Math.min(Len - 1, a)), Math.min(n, Len - Math.max(0, a))) + (q.up ?? 0)));
          const rows = new Map();
          for (const b of sc.rows ?? []) (rows.get(b.row ?? 0) ?? rows.set(b.row ?? 0, []).get(b.row ?? 0)).push(b);
          for (const bs of rows.values()) {
            const pick = [];
            let a = 0;
            for (let n = 0; a + bs[n % bs.length].len <= Len + (sc.end ?? 0); n++) { const b = bs[n % bs.length]; pick.push([b, a, Math.floor(n / bs.length)]), (a += b.len); }
            for (const [b, x, m] of pick) if (!gone(b, m)) lay(b, x + Math.floor((Len - a) / 2), b.len);
          }
          for (const b of sc.first ?? []) lay(b, -b.len, b.len);
          for (const b of sc.last ?? []) lay(b, Len, b.len);
          for (const b of sc.once ?? []) lay(b, Math.round(Len / 2 - b.len / 2 + (b.at ?? 0)), b.len);
          for (const b of sc.exit ?? []) for (const [da, o] of b.seek ?? [[0, 0]]) if (this.tryPut(b, { x: at(Len + da).x + dv[0] * o, z: at(Len + da).z + dv[1] * o, k, sg, wL: 0, wR: 0 }, b.from == 'deck' ? f.y0 : 0, own)) break;
        }
      }
      if (sc.frame == 'climb') for (const r of R) {
        const f = r.faces[0];
        if (!inR(r) || r.kind != 'climb' || !need(f.y1 - f.y0)) continue;
        const dv = DIR[f.d], m = Math.floor((f.a0 + f.a1) / 2), w = [f.a1 - m, m - f.a0], k = f.d, plus = f.d % 2 ? DIR[k][0] : -DIR[k][1];
        for (const b of sc.once ?? []) any(b, { x: f.d % 2 ? dv[0] * f.p : m, z: f.d % 2 ? m : dv[1] * f.p, k, sg: 1, wR: plus > 0 ? w[0] : w[1], wL: plus > 0 ? w[1] : w[0] }, (q) => (q.from == 'floor' ? 0 : q.from == 'deck' ? f.y0 : f.y1 + (q.up ?? 0)));
      }
      if (sc.frame == 'pipe') for (const r of R) {
        if (!inR(r) || r.kind != 'pipe') continue;
        const [f, h] = r.faces, al = f.along, lo = f.d < 2 ? -f.p : f.p, hi = h.d < 2 ? -h.p : h.p, c0 = Math.min(lo, hi), c1 = Math.max(lo, hi), m = Math.floor((c0 + c1) / 2), Len = r.a1 - r.a0, ax = f.d % 2, k = ax ? (al > 0 ? 2 : 0) : al > 0 ? 3 : 1, plus = ax ? -DIR[k][1] : DIR[k][0];
        if (sc.wide && (c1 - c0 < sc.wide[0] || c1 - c0 > sc.wide[1])) continue;
        const fr = (a) => { const t = al > 0 ? r.a0 + a : r.a1 - a; return { x: ax ? m : t, z: ax ? t : m, k, sg: 1, wR: plus > 0 ? c1 - m : m - c0, wL: plus > 0 ? m - c0 : c1 - m }; };
        const top = (a, n) => { let u = -1e9; for (const q of r.faces) for (let i = 0; i < Math.max(1, n); i++) { const c = q.cols.get(Math.floor(al > 0 ? r.a0 + a + i : r.a1 - a - i - 1)); if (c) u = Math.max(u, c[1]); } return u < -1e8 ? Math.max(f.y1, h.y1) : u; };
        const lay = (b, a) => any(b, fr(a), (q) => (q.from == 'floor' ? 0 : q.from == 'deck' ? f.y0 : top(Math.max(0, Math.min(Len - 1, a)), b.len) + (q.up ?? 0))), bs = sc.rows ?? [], pick = [];
        let a = 0;
        for (let n = 0; bs.length && a + bs[n % bs.length].len <= Len; n++) { const b = bs[n % bs.length]; pick.push([b, a, Math.floor(n / bs.length)]), (a += b.len); }
        for (const [b, x, n] of pick) if (!gone(b, n)) lay(b, x + Math.floor((Len - a) / 2));
      }
      // plots of 16 x 16 on the ground under and beside a high road
      if (sc.frame == 'field') {
        const G = 16, reach = sc.reach ?? 40, seen = new Set(), l = [], N = Math.ceil(reach / G), M = sc.margin ?? 8;
        for (let i = p.a; i <= p.b; i += 3) {
          const q = F[i];
          if (q.y < 6) continue;
          for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
            const gx = Math.floor(q.x / G) + a, gz = Math.floor(q.z / G) + b, k = gx * 10007 + gz, cx = gx * G + G / 2, cz = gz * G + G / 2, d = Math.max(Math.abs(cx - q.x), Math.abs(cz - q.z));
            if (d > reach || seen.has(k)) continue;
            seen.add(k), l.push([d, gx, gz, cx, cz, q]);
          }
        }
        for (const [, gx, gz, cx, cz, q] of l.sort((a, b) => a[0] - b[0])) {
          let low = 1e9, wet = false;
          for (let x = gx * G - M; x < gx * G + G + M; x++) for (let z = gz * G - M; z < gz * G + G + M; z++) { const r = T.roadCols.get(K2(x, z)); if (r) low = Math.min(low, r[0]); }
          for (let x = gx * G + 1; x < gx * G + G; x += 2) for (let z = gz * G + 1; z < gz * G + G; z += 2) if (this.groundAt(x, z) > 0.5) wet = true;
          if (wet || low - 3 < (sc.room ?? 3)) continue;
          const n = Math.floor(hash(gx, gz, p.seed) * 997), P = sc.plots, fx = q.x - cx, fz = q.z - cz, k = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : fz > 0 ? 0 : 2;
          for (const b of P.map((b, i) => P[(i + n) % P.length]).filter((b) => b.h <= low - 3)) if (this.tryPut(b, { x: cx, z: cz, k, sg: 1, wL: 0, wR: 0 }, 0)) break;
        }
      }
    }
    // Groups that stand at one point of the road: gap = the middle of a jump, loop, mouth = where a tube begins, ahead = the end of the stretch.
    fixOf(p, kind) {
      const F = this.F, dir = (i) => { let q = F[i]; for (let j = i; j > 5; j--) if (Math.hypot(F[j].x - F[j - 5].x, F[j].z - F[j - 5].z) > 3.5) { q = F[j]; break; } return Math.abs(q.hx) > Math.abs(q.hz) ? (q.hx < 0 ? 1 : 3) : q.hz < 0 ? 0 : 2; };
      if (kind == 'ahead') { const q = F[p.b]; return { x: q.x, y: q.y, z: q.z, k: dir(p.b), t: p.b }; }
      if (kind == 'gap') {
        let a = -1, b = -1;
        for (let i = p.a; i <= p.b; i++) if (F[i].air) { if (a < 0) a = i; b = i; }
        if (a < 0) return null;
        const A = F[Math.max(0, a - 1)], B = F[Math.min(F.length - 1, b + 1)];
        return { x: (A.x + B.x) / 2, y: Math.min(A.y, B.y), z: (A.z + B.z) / 2, k: dir(Math.max(0, a - 1)), t: (a + b) >> 1 };
      }
      if (kind == 'mouth') {
        const tube = (q) => q && q.lipL >= 5 && q.lipR >= 5 && Math.abs(q.lipL - q.lipR) < 3 && Math.abs(q.L - q.R) < 3 && Math.abs(q.hx) + Math.abs(q.hz) > 0.6;
        for (let i = p.a; i <= p.b; i++) if (tube(F[i]) && tube(F[i + 6]) && Math.abs(F[i + 6].y - F[i].y) < 1) return { x: F[i].x, y: F[i].y, z: F[i].z, k: dir(i), t: i, w: Math.max(F[i].L, F[i].R) };
        return null;
      }
      if (kind == 'loop') {
        const l = [];
        for (let i = Math.max(3, p.a); i <= p.b; i++) if (Math.abs(F[i].y - F[i - 3].y) > 0.55 * (F[i].s - F[i - 3].s)) l.push(F[i]);
        if (l.length < 6) return null;
        const mm = (f) => { const v = l.map(f); return (Math.min(...v) + Math.max(...v)) / 2; };
        return { x: mm((q) => q.x), y: Math.min(...l.map((q) => q.y)), z: mm((q) => q.z), k: dir(p.a), t: (p.a + p.b) >> 1 };
      }
      return null;
    }
    fixed(p) {
      for (const b of p.sc.fixed ?? []) {
        const f = this.fixOf(p, b.fix);
        if (!f) continue;
        if (b.one) {
          const l = (this.ones ??= []);
          if (l.some((q) => q.n == b.name && Math.hypot(q.x - f.x, q.z - f.z) < b.one)) continue;
          l.push({ n: b.name, x: f.x, z: f.z });
        }
        for (const sg of b.both ? [1, -1] : [b.mirror ? -p.main : p.main]) this.stand1({ ...b, at0: { ...f, x: Math.round(f.x), z: Math.round(f.z) } }, sg, 0, f.t, f.t, null, true, f.t, null);
      }
    }
    // the nearest place for a whole group where nothing of it stands in the driven space, in a road or in another scene
    seekFree(keep, n, d, only) {
      const g = this.g, T = this.c.T, cols = new Map(), me = this.now.i, busy = new Set();
      for (const q of keep) { const b = g.wbox(q); for (let x = Math.floor(b[0] + 0.05); x < b[3] - 0.05; x++) for (let z = Math.floor(b[2] + 0.05); z < b[5] - 0.05; z++) { const k = K2(x, z), c = cols.get(k); c ? c.push(b[1], b[4]) : cols.set(k, [b[1], b[4]]); } }
      const V = [...cols].map(([k, c]) => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096, c]);
      for (const p of this.out) if (p.g && p.pi !== me) this.cellsOf(p, (k) => { busy.add(k); });
      let alone = true;
      const bad = (X0, Z0) => {
        for (const [x, z, c] of V) {
          const r = T.roadCols.get(K2(x + X0, z + Z0)), l = this.free.c.get(K2(x + X0, z + Z0));
          for (let j = 0; j < c.length; j += 2) {
            if (r) for (let y = Math.max(r[0], Math.floor(c[j] + 0.1)); y <= r[1] && y < c[j + 1] - 0.1; y++) if (T.road.has(K(x + X0, y, z + Z0))) return true;
            if (l) for (let i = 0; i < l.length; i += 2) if (c[j + 1] > l[i] + 0.02 && c[j] < l[i + 1] - 0.02) return true;
            if (alone) for (let y = Math.floor((c[j] + 0.3) / 2); y <= Math.floor((c[j + 1] - 0.3) / 2); y++) if (busy.has(K((x + X0) >> 1, y, (z + Z0) >> 1))) return true;
          }
        }
        return false;
      };
      const wide = only == 'all' || only == 'side', o1 = only == 'axis' ? 0 : wide ? n : Math.min(n, 12), L = [];
      for (let a = wide ? -n : 0; a <= n; a += 2) for (let o = -o1; o <= o1; o += 2) L.push([a, o]);
      const v = (p) => (only == 'side' ? Math.abs(p[0]) * 3 + Math.abs(p[1]) : Math.abs(p[0]) + Math.abs(p[1]) * 2);
      L.sort((p, q) => v(p) - v(q));
      for (alone of [true, false]) for (const [a, o] of L) { const x = d[0] * a - d[1] * o, z = d[1] * a + d[0] * o; if (!bad(x, z)) return [x, z]; }
      return null;
    }

    // ==== the goal ===================================================================================================
    // The landmark is placed before anything else. From the driver's seat of the last 60 tiles, and from the whole way before, every free place behind and beside the
    // finish is looked at: how much of it is seen, how large, how near to where the car points. The best one wins; its sight lines stay open in the hills.
    // the last sample on the ground: what the line flies on after the finish is no drive
    last() {
      let n = this.F.length - 1;
      while (n > 0 && this.F[n].air) n--;
      return this.F.at(-1).s - this.F[n].s > 12 ? n : this.F.length - 1;
    }
    // buildings named by their place in a scene, as 'gate.over.once.0'
    named(l) {
      return (l ?? []).map((f) => { let q = this.W.scenes; for (const k of f.at.split('.')) q = q?.[k]; return { ...f, put: q?.put, name: f.at.split('.')[0], w: f.w ?? 0 }; }).filter((f) => f.put);
    }
    // the way the driver looks at each sample, up and down included: on a climb the horizon lies below the picture
    looks() {
      const F = this.F, n = F.length;
      return (this.views ??= F.map((q, i) => { const a = F[Math.max(0, i - 2)], b = F[Math.min(n - 1, i + 3)], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z) || 1; return Math.hypot(x, z) / l < 0.05 ? [q.hx * 0.05, Math.sign(y), q.hz * 0.05] : [x / l, y / l, z / l]; }));
    }
    goal() {
      const { F, W, g } = this, view = this.looks(), T = this.c.T, N = this.last(), e = F[N], G = W.goals ?? [];
      if (!G.length || this.o.noGoal) return null;
      const last = this.road.loops.at(-1), climb = last && !last.round && last.b >= N - 6 && F[last.a].r.up;
      // on the wall itself the heading says nothing: the way before it does
      const run0 = climb ? F[Math.max(0, last.a - 14)] : null, k = climb ? run0.up ?? run0.k : e.up ?? e.k, deck = Math.floor((e.yd ?? e.y) + 0.01), d = DIR[k], w = Math.min(16, Math.round(Math.max(e.L, e.R))), X = Math.round(e.x), Z = Math.round(e.z);
      let run = 0;
      for (let a = 0; a < 24; a++) if (this.road.roadAt(e.x + d[0] * a, e.y, e.z + d[1] * a) >= 0) run = a + 1; else if (a > 1) break;
      const eyes = [], hid = new Rays(trisOf(this.road.parts));
      let at = 1e9;
      for (let i = N; i >= 0; i--) { const q = F[i], end = e.s - q.s <= 60; if (at - q.s < (end ? 4 : 6)) continue; (at = q.s), eyes.push({ q, end, w: end ? 1 : 0, i }); }
      let best = null;
      // another landmark for some seeds, if it is seen about as well
      const alts = this.named(W.goalsAlt).filter((f) => !thingsOf(this.o.world, { g: 1, w: 'vista:' + f.name }).some((k) => this.o.no?.includes(k))), pick = Math.floor(hash(this.seed, 77) * (alts.length + 1)), alt = alts[pick - 1], steep = view.slice(Math.max(0, N - 24), N + 1).some((v) => v[1] > 0.2);
      const kind = G.filter((q) => !!q.climb == !!climb && deck >= q.high[0] && deck <= q.high[1]);
      this.now = { name: 'goal', scene: 'goal', seed: this.seed, i: this.put.length };
      for (const spec of kind.length ? kind : G.filter((q) => !q.climb)) {
        // hidden from the last stretch it may stand higher, on its own rock
        const forms = spec.climb || !alt ? spec.forms : [...spec.forms, { put: alt.put, name: alt.name, w: alt.w, crag: true }];
        forms.forEach((bay, fi) => { for (const lift of bay.fixed || spec.climb ? [0] : steep ? [0, 12, 24, 36, 50] : [0, 6, 12, 20, 30]) {
          if (lift && best && best.share > 0.75 && best.glimpses.length > 2) continue;
          const fr = { x: X, z: Z, k, sg: 1, wL: bay.w ?? w, wR: bay.w ?? w }, y = (bay.from == 'floor' || (bay.crag && deck < 3) ? 0 : deck) + lift, ps = this.build(bay, fr, y);
          if (!ps.length) continue;
          if (bay.crag) ps.push(...this.crag(ps, y));
          const cols = new Map(), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
          for (const q of ps) {
            const b = g.wbox(q);
            for (let j = 0; j < 3; j++) (B[j] = Math.min(B[j], b[j])), (B[j + 3] = Math.max(B[j + 3], b[j + 3]));
            for (let x = Math.floor(b[0] + 0.05); x < b[3] - 0.05; x++) for (let z = Math.floor(b[2] + 0.05); z < b[5] - 0.05; z++) { const q = K2(x, z), c = cols.get(q); c ? c.push(b[1], b[4]) : cols.set(q, [b[1], b[4]]); }
          }
          const V = [...cols].map(([q, c]) => [Math.floor(q / 8192) - 4096, (q % 8192) - 4096, c]), most = V.length * (bay.trim ? 0.03 : 0.004);
          const free = (dx, dz) => {
            let bad = 0;
            for (const [x, z, c] of V) {
              const q = K2(x + dx, z + dz), r = T.roadCols.get(q), l = this.free.c.get(q);
              let no = false;
              for (let j = 0; j < c.length && !no; j += 2) {
                if (r) for (let y = Math.max(r[0], Math.floor(c[j] + 0.1)); y <= r[1] && y < c[j + 1] - 0.1; y++) if (T.road.has(K(x + dx, y, z + dz))) no = true;
                if (l) for (let i = 0; i < l.length; i += 2) if (c[j + 1] > l[i] + 0.02 && c[j] < l[i + 1] - 0.02) no = true;
              }
              if (no && ++bad > most) return false;
            }
            return true;
          };
          // the points one looks for: three columns of its upper two thirds, where the building really is
          const mid = [(B[0] + B[3]) / 2, (B[2] + B[5]) / 2], H = B[4] - Math.max(B[1], 0), look = [];
          for (const u of [-0.22, 0, 0.22]) for (const h of [0.4, 0.62, 0.82, 0.95]) {
            const y = B[4] - H * (1 - h), x = mid[0] + (d[0] ? 0 : (B[3] - B[0]) * u), z = mid[1] + (d[0] ? (B[5] - B[2]) * u : 0);
            if (y > deck + 1 && (u == 0 || ps.some((q) => { const b = g.wbox(q); return b[4] >= y && b[1] <= y && b[0] <= x + 1 && b[3] >= x - 1 && b[2] <= z + 1 && b[5] >= z - 1; }))) look.push([x, y, z, u]);
          }
          if (!look.length) continue;
          const see = (o, dx, dz) => {
            const q = o.q, x = mid[0] + dx - q.x, z = mid[1] + dz - q.z, dist = Math.hypot(x, z), v = view[o.i], my = (Math.max(B[1], 0) * 0.35 + B[4] * 0.65) - q.y - 1, c = Math.abs(v[1]) < 0.12 ? (x * q.hx + z * q.hz) / dist : (x * v[0] + my * v[1] + z * v[2]) / Math.hypot(x, my, z);
            if (c < 0.62 || dist > 330 || dist < 6) return null;
            let n = 0;
            const a = [q.x, q.y + 1, q.z];
            for (const p of look) { const x = p[0] + dx - a[0], y = p[1] - a[1], z = p[2] + dz - a[2], l = Math.hypot(x, y, z); if (hid.shoot(a[0], a[1], a[2], x / l || 1e-9, y / l || 1e-9, z / l || 1e-9, l, null, true) < 0) n++; }
            return { seen: n / look.length, high: Math.min(1.2, (B[4] - Math.max(q.y - dist * 0.2, B[1])) / dist / 1.739), c, dist };
          };
          const tries = bay.fixed || spec.climb ? [[0, 0], [2, 0], [4, 0], [6, 0]] : [];
          if (!tries.length) for (let a = 0; a <= 96; a += 4) for (let o = -40; o <= 40; o += 4) if (Math.abs(o) <= a * 0.7 + 8) tries.push([a, o]);
          const found = [];
          for (const [a, o] of tries) {
            const dx = d[0] * a - d[1] * o, dz = d[1] * a + d[0] * o;
            if (!free(dx, dz)) continue;
            let v = -a * 0.012 - Math.abs(o) * 0.02 - (bay.crag ? -1.6 : fi * 0.8) - lift * (steep ? 0.015 : 0.05), got = 0, all = 0;
            for (const p of eyes) if (p.end) { const s = see(p, dx, dz), t = e.s - p.q.s, imp = t > 44 ? 0.7 : 1; all += imp; if (s) got += imp * s.seen * Math.min(1, s.high / 0.36) * (s.c > 0.97 ? 1 : s.c > 0.87 ? 0.75 : 0.35); }
            (v += (got / all) * 10), found.push({ a, o, dx, dz, v, bay, spec, fr, y, fi, share: got / all });
          }
          found.sort((a, b) => b.v - a.v);
          for (const f of found.slice(0, 24)) {
            // how often it is seen before: single glimpses, at least 24 tiles of road between them
            const l = [];
            for (const p of eyes) { if (p.end) continue; const s = see(p, f.dx, f.dz); if (s && s.seen > 0.3 && s.high > 0.055 && s.c > 0.72) l.push({ i: p.i, s: p.q.s, v: s.seen * s.high }); }
            l.sort((a, b) => a.s - b.s);
            const g2 = [];
            for (const p of l) { const q = g2.at(-1); if (q && p.s - q.end < 24) { q.end = p.s; if (p.v > q.v) (q.v = p.v), (q.i = p.i); } else g2.push({ ...p, end: p.s }); }
            (f.glimpses = g2), (f.v += Math.min(3, g2.length) * 1.3);
            if (this.nearDrive(ps.map((q) => ({ ...q, x: q.x + f.dx, z: q.z + f.dz })), 7)) f.v -= 2;
            if (this.nearDrive(ps.map((q) => ({ ...q, x: q.x + f.dx, z: q.z + f.dz })), 9, true)) f.v -= 5;
            if (!best || f.v > best.v) best = { ...f, B: B.map((v, j) => v + (j % 3 == 0 ? f.dx : j % 3 == 2 ? f.dz : 0)) };
          }
        } });
      }
      if (!best) return null;
      return Object.assign(best, { k, run, eyes: [...eyes.filter((p) => p.end).map((p) => p.i), ...best.glimpses.sort((a, b) => b.v - a.v).slice(0, 6).map((p) => p.i)] });
    }
    // air: only where the car flies, up to the last landing
    nearDrive(l, n, air) {
      const B = l.map(this.g.wbox), F = this.F, e = F.at(-1).s - 24, lo = [0, 2].map((j) => Math.min(...B.map((b) => b[j]))), hi = [3, 5].map((j) => Math.max(...B.map((b) => b[j])));
      return F.some((f, i) => i % 2 == 0 && (air ? f.air : f.s < e) && f.x > lo[0] - n && f.x < hi[0] + n && f.z > lo[1] - n && f.z < hi[1] + n && B.some((b) => b[4] > f.y + 1 && b[1] < f.y + 12 && Math.max(b[0] - f.x, 0, f.x - b[3]) ** 2 + Math.max(b[2] - f.z, 0, f.z - b[5]) ** 2 < n * n));
    }
    // the landmark and what belongs to it; all of it counts as one mark: nothing else stands inside
    putGoal() {
      const G = this.goalAt;
      if (!G) return;
      const p = { scene: G.spec.scene, name: G.spec.scene, mark: true, goal: true, i: this.put.length, a: Math.max(0, this.last() - 2), b: this.F.length - 1, from: this.road.len - 2, to: this.road.len, sc: { road: [] }, main: 1, seed: this.seed, sides: { main: null, other: null } };
      this.put.push(p), (this.now = p);
      const fr = { ...G.fr, x: G.fr.x + G.dx, z: G.fr.z + G.dz }, no = ++this.bayNo, lay = (l) => { for (const q of l) (q.g = no), (q.pi = p.i), (q.loose = true), this.out.push(q); };
      const main = this.build(G.bay, fr, G.y);
      if (G.bay.crag) main.push(...this.crag(main, G.y)), this.lower(main, G.y);
      lay(main.filter((q) => !this.inRoad(q) && !this.free.hit(q)));
      for (const b of G.bay.crag ? [] : G.spec.rest ?? []) for (const s of [b, ...(b.small ?? [])]) {
        const l = this.build({ ...b, ...s }, { ...fr, sg: b.mirror ? -1 : 1 }, b.from == 'floor' ? 0 : G.y), bad = l.filter((q) => this.inRoad(q) || this.free.hit(q));
        if (!l.length || bad.length > l.length * (b.trim ? 0.12 : 0)) continue;
        // a blank flank close to an earlier part of the drive is no gain
        if (this.nearDrive(l, 9)) continue;
        const t = new Set(bad), n2 = ++this.bayNo;
        for (const q of l) if (!t.has(q)) (q.g = n2), (q.pi = p.i), (q.loose = true), this.out.push(q);
        break;
      }
    }
    // A rock under a building: two broad steps with one cap line each, wider than what stands on it.
    // foot: the ground it stands on, on land high up
    crag(ps, y, foot = 0) {
      const g = this.g, o = this.o.hill ?? this.W.hill ?? {}, rock = o.rock ?? 'rock', turf = o.turf ?? 'turf', out = [];
      const up = y - foot;
      if (up < 3) return out;
      const key = (i, j) => (i + 2048) * 4096 + j + 2048, base = new Set(), N8 = [-1, 0, 1];
      for (const q of ps) { const b = g.wbox(q); if (b[1] < y + 1.5) for (let i = Math.floor((b[0] + 0.2) / 4); i <= Math.floor((b[3] - 0.2) / 4); i++) for (let j = Math.floor((b[2] + 0.2) / 4); j <= Math.floor((b[5] - 0.2) / 4); j++) base.add(key(i, j)); }
      const wider = (s) => { const r = new Set(s); for (const k of s) for (const a of N8) for (const b of N8) r.add(k + a * 4096 + b); return r; };
      const steps = [[base, y]];
      if (up >= 12) steps.push([wider(base), foot + Math.round(up * 0.62)]);
      if (up >= 26) steps.push([wider(steps[1][0]), foot + Math.round(up * 0.28)]);
      const put = (id, rot, axis, x, h, z, role) => out.push({ id, rot, axis, x, y: h, z, role, color: g.colourOf(this.pal, role, id), w: 'crag' });
      steps.forEach(([set, h], n) => {
        const low = steps[n + 1]?.[1] ?? foot;
        for (const k of set) {
          const x = (Math.floor(k / 4096) - 2048) * 4 + 2, z = ((k % 4096) - 2048) * 4 + 2;
          if (!steps[n - 1]?.[0].has(k)) put(BLOCK, 0, 0, x, h - 1, z, turf);
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (set.has(k + a * 4096 + b)) continue;
            for (let v = h; v > low; v -= 4) a ? put(BLOCK, 0, a > 0 ? 2 : 3, x + a, Math.max(foot + 2, v - 2), z, rock) : put(BLOCK, 0, b > 0 ? 4 : 5, x, Math.max(foot + 2, v - 2), z + b, rock);
            put(BLOCK, 0, 0, x + a, h - 1, z + b, turf);
            if (h - low >= 8 && hash(a ? z : x, h, 7) < 0.55) a ? put(g.UP, 3, a > 0 ? 2 : 3, x + a * 2, low + 6, z, rock) : put(g.UP, b > 0 ? 0 : 2, b > 0 ? 4 : 5, x, low + 6, z + b * 2, rock);
          }
        }
      });
      return out;
    }
    // earth inside a landmark's walls goes down to its foot
    lower(ps, y) {
      for (const q of ps) {
        const b = this.g.wbox(q);
        for (let i = Math.floor((b[0] + 0.3) / 2); i <= Math.floor((b[3] - 0.3) / 2); i++) for (let j = Math.floor((b[2] + 0.3) / 2); j <= Math.floor((b[5] - 0.3) / 2); j++) { const c = this.H.get(this.cell(i, j)); if (c && !c.road && c.h > b[1] + 0.5 && c.h > y) (c.up -= c.h - y), (c.h = Math.max(1, y)); }
      }
    }
    // Further landmarks on the way: wall rides, flights and long stretches without a sight get one tall building at the open side or the end of the view.
    // The need of every place is added up, then the best free places are taken one after the other; no building twice before all have been shown.
    vistas() {
      const { F, W, g } = this, forms = this.named(W.vistas).filter((f) => !thingsOf(this.o.world, { g: 1, w: 'vista:' + f.name }).some((k) => this.o.no?.includes(k))), view = this.looks(), len = F[this.last()].s, G = this.goalAt, T = this.c.T;
      this.vis = [];
      if (!forms.length || len < 90) return;
      const hid = new Rays(trisOf([...this.out.filter((p) => !this.put[p.pi]?.goal), ...this.road.parts])), eyes = [];
      let at = -99;
      const land = (q, a, l) => { for (let t = 6; t < l - 8; t += 5) if (this.groundAt(q.x + (a[0] * t) / l, q.z + (a[2] * t) / l) > q.y + 1 + (a[1] * t) / l) return true; return false; };
      const see = (q, x, y, z) => { const a = [x - q.x, y - q.y - 1, z - q.z], l = Math.hypot(...a); return hid.shoot(q.x, q.y + 1, q.z, a[0] / l || 1e-9, a[1] / l || 1e-9, a[2] / l || 1e-9, l, null, true) < 0 && !land(q, a, l); };
      const cosTo = (v, x, y, z) => (x * v[0] + y * v[1] + z * v[2]) / (Math.hypot(x, y, z) || 1);
      for (let i = 0; i < F.length; i++) {
        const q = F[i];
        if (q.s - at < 4 || q.s > len) continue;
        at = q.s;
        let need = q.r ? 2.2 : q.air ? 1.5 : q.L + q.R > 14 ? 1.3 : 1;
        if (len - q.s < 24) need = 0.1;
        else if (G) {
          const B = G.B, x = (B[0] + B[3]) / 2, z = (B[2] + B[5]) / 2, y = B[4] * 0.8 + Math.max(B[1], 0) * 0.2, d = Math.hypot(x - q.x, z - q.z);
          if (cosTo(view[i], x - q.x, y - q.y - 1, z - q.z) > 0.78 && (B[4] - Math.max(q.y, B[1])) / d > 0.12 && see(q, x, y, z)) need *= 0.15;
        }
        for (const p of this.put) if (p.mark && !p.goal && q.i <= p.a && F[p.a].s - q.s < 60) need *= 0.25;
        eyes.push({ q, v: view[i], need, i });
      }
      // what each eye sees over each place, at heights 12 layers apart
      const high = Math.max(...F.map((q) => q.y)) + 64, STEP = 8, hs = [];
      for (let y = 10; y < high; y += 12) hs.push(y);
      const spots = [], X = F.map((q) => q.x), Z = F.map((q) => q.z), x0 = Math.floor((Math.min(...X) - 70) / STEP) * STEP, x1 = Math.max(...X) + 70, z0 = Math.floor((Math.min(...Z) - 70) / STEP) * STEP, z1 = Math.max(...Z) + 70;
      for (let x = x0; x < x1; x += STEP) for (let z = z0; z < z1; z += STEP) {
        if (T.roadCols.has(K2(x, z))) continue;
        const [ni, nd] = this.nearest(x, z, null, 78);
        if (ni < 0 || nd < 14) continue;
        if (G && Math.hypot((G.B[0] + G.B[3]) / 2 - x, (G.B[2] + G.B[5]) / 2 - z) < 64) continue;
        const l = [];
        for (const e of eyes) {
          const { q, v } = e, dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz);
          if (d < 16 || d > 150 || cosTo(v, dx, Math.max(8, d * 0.15), dz) < 0.72) continue;
          const m = hs.map((y) => { const el = (y - q.y - 1) / d; return el > -0.12 && el < 1.3 && cosTo(v, dx, y - q.y - 1, dz) > 0.72 && see(q, x, y, z); });
          if (m.some(Boolean)) l.push({ e, d, m, c: Math.max(0.35, cosTo(v, dx, Math.max(6, d * 0.12), dz)) });
        }
        if (l.length < 2) continue;
        // a road high up: the building stands on the land up there, where it is wide enough
        let base = 1e9;
        for (const a of [-12, -6, 0, 6, 12]) for (const b of [-12, -6, 0, 6, 12]) base = Math.min(base, this.groundAt(x + a, z + b));
        spots.push({ x, z, l, base });
      }
      const most = Math.min(3, forms.length, Math.max(1, Math.round(len / 190))), used = new Map(), shape = new Map();
      if (G?.bay.crag) used.set(G.bay.name, 9);
      for (const p of this.put) if (p.mark && !p.goal) for (const f of forms) if (f.name.startsWith(p.scene)) used.set(f.name, 1);
      const worth = (s, y, H) => { let v = 0; const lo = y + H * 0.35, hi = y + H; for (const o of s.l) { if (o.e.need < 0.05) continue; let n = 0, all = 0; hs.forEach((h, j) => { if (h > lo && h <= hi) all++, o.m[j] && n++; }); if (n) v += o.e.need * (n / all) * o.c ** 3 * Math.min(1, (hi - Math.max(y, o.e.q.y - 2)) / o.d / 0.45); } return v; };
      for (let n = 0; n < most; n++) {
        const least = Math.min(...forms.map((f) => used.get(f.name) ?? 0)), list = [];
        for (const f of forms) {
          if ((used.get(f.name) ?? 0) > least) continue;
          for (const s of spots) for (const h of [0, 10, 20, 32, 44]) { const foot = s.base > 24 ? s.base - 4 : 0, y = foot + h; if (h + f.H < 24) continue; const v = worth(s, y, f.H) - h * 0.012 - (f.cost ?? 0); if (v > (this.vis.length ? 5 : 1.5)) list.push({ f, s, y, foot, v }); }
        }
        list.sort((a, b) => b.v - a.v);
        let got = null;
        for (const t of list.slice(0, 160)) {
          if (this.vis.some((o) => Math.hypot(o.x - t.s.x, o.z - t.s.z) < (o.name == t.f.name ? 170 : 72))) continue;
          // its front looks at those who see it best
          let ax = 0, az = 0;
          for (const o of t.s.l) (ax += ((o.e.q.x - t.s.x) / o.d) * o.e.need * o.c), (az += ((o.e.q.z - t.s.z) / o.d) * o.e.need * o.c);
          const k = Math.abs(ax) > Math.abs(az) ? (ax > 0 ? 1 : 3) : az > 0 ? 0 : 2, key = t.f.name + k;
          this.now = { name: 'vista', scene: 'vista', seed: this.seed, i: this.put.length };
          let sh = shape.get(key);
          if (!sh) {
            const l = this.build({ put: t.f.put, name: t.f.name }, { x: 0, z: 0, k, sg: 1, wL: t.f.w, wR: t.f.w }, 0).filter((q) => g.wbox(q)[4] < 200), b = l.map(g.wbox);
            shape.set(key, (sh = { k, mx: Math.round((Math.min(...b.map((b) => b[0])) + Math.max(...b.map((b) => b[3]))) / 2), mz: Math.round((Math.min(...b.map((b) => b[2])) + Math.max(...b.map((b) => b[5]))) / 2) }));
          }
          const fr = { x: Math.round((t.s.x - sh.mx) / 2) * 2, z: Math.round((t.s.z - sh.mz) / 2) * 2, k, sg: 1, wL: t.f.w, wR: t.f.w }, ps = this.build({ put: t.f.put, name: t.f.name }, fr, t.y);
          ps.push(...this.crag(ps, t.y, t.foot));
          if (ps.some((q) => this.inRoad(q) || this.free.hit(q)) || this.nearDrive(ps, 9) || this.nearDrive(ps, 12, true)) continue;
          got = { ...t, ps };
          break;
        }
        if (!got) { if (n == 0 && forms.length > 1 && !used.size) continue; for (const f of forms) if ((used.get(f.name) ?? 0) == least) used.set(f.name, least + 1); if (used.size == forms.length && [...used.values()].every((v) => v > 3)) break; continue; }
        const B = got.ps.map(g.wbox).reduce((a, b) => a.map((v, j) => (j < 3 ? Math.min : Math.max)(v, b[j])), [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
        used.set(got.f.name, (used.get(got.f.name) ?? 0) + 1);
        const see2 = got.s.l.filter((o) => o.e.need > 0.05).sort((a, b) => b.e.need * b.c - a.e.need * a.c).slice(0, 9);
        this.vis.push({ x: got.s.x, z: got.s.z, y: got.y, name: got.f.name, ps: got.ps, B, v: got.v, eyes: see2.map((o) => o.e.i) });
        for (const o of got.s.l) if (o.m.some(Boolean)) o.e.need *= 0.2;
      }
    }
    putVistas() {
      for (const v of this.vis ?? []) {
        const i = Math.min(...v.eyes), p = { scene: 'vista', name: 'vista', mark: true, vista: true, i: this.put.length, a: i, b: i, from: this.F[i].s, to: this.F[i].s, sc: { road: [] }, main: 1, seed: this.seed, sides: { main: null, other: null } }, no = ++this.bayNo;
        this.put.push(p), this.lower(v.ps, v.y);
        for (const q of v.ps) (q.w = 'vista:' + (q.w == 'crag' ? 'crag' : v.name)), (q.g = no), (q.pi = p.i), (q.loose = true), this.out.push(q);
      }
    }
    // The driver's view every 4 tiles: own flat faces of one colour within 12 tiles, as shares of the picture.
    look(far = 12, step = 4, was) {
      const F = this.F, R = (this.seeing = this.rays()), T = R.T, n0 = this.out.length, W = 48, H = 27, v = T.v, l = [], views = new Map(), face = new Map(), cell = new Array(W * H), other = [];
      // was: the look before; what has come or gone since
      if (was) { const a = new Set(was.out), b = new Set(this.out); for (const p of was.out) if (!b.has(p)) other.push(this.g.wbox(p)); for (const p of this.out) if (!a.has(p)) other.push(this.g.wbox(p)); }
      let last = -99;
      for (const q of F) {
        if (q.s - last < step) continue;
        last = q.s;
        const e = [q.x - q.hx * 1.1, q.y + 0.5, q.z - q.hz * 1.1], F1 = far + 2, old = was?.views.get(q);
        if (old && !other.some((b) => b[0] < e[0] + F1 && b[3] > e[0] - F1 && b[2] < e[2] + F1 && b[5] > e[2] - F1)) { views.set(q, old), l.push(...old); continue; }
        const mine = [];
        views.set(q, mine), cell.fill(null);
        for (let a = 0; a < W; a++) for (let b = 0; b < H; b++) {
          const x = ((a + 0.5) / W - 0.5) * 3.1, y = ((b + 0.5) / H - 0.5) * 1.74 + 0.05, dx = q.hx - q.hz * x || 1e-9, dz = q.hz + q.hx * x || 1e-9, m = Math.hypot(dx, y, dz), i = R.shoot(e[0], e[1], e[2], dx / m, y / m, dz / m, far);
          if (i < 0 || !R.front || T.part[i] >= n0) continue;
          const P = [e[0] + (dx / m) * R.t, e[1] + (y / m) * R.t, e[2] + (dz / m) * R.t];
          let c = face.get(i);
          if (c) { if (c[0]) cell[a * H + b] = [c[0], c[1], P, c[2]]; continue; }
          const j = i * 9, ax = v[j + 3] - v[j], ay = v[j + 4] - v[j + 1], az = v[j + 5] - v[j + 2], bx = v[j + 6] - v[j], by = v[j + 7] - v[j + 1], bz = v[j + 8] - v[j + 2];
          const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], nl = Math.hypot(...n) || 1, N = n.map((c) => Math.round((c / nl) * 20)), p = this.out[T.part[i]];
          c = N[1] < -18 || N[1] > 18 ? [null] : [N.join() + ':' + Math.round(((n[0] * v[j] + n[1] * v[j + 1] + n[2] * v[j + 2]) / nl) * 5) + ':' + p.color, p, N]; // ground and ceilings are no walls
          face.set(i, c);
          if (c[0]) cell[a * H + b] = [c[0], p, P, N];
        }
        // connected fields of one face
        for (let i = 0; i < W * H; i++) {
          if (!cell[i]) continue;
          const key = cell[i][0], st = [i], got = [];
          for (const c = cell[i]; st.length; ) {
            const k = st.pop();
            if (!cell[k] || cell[k][0] != key) continue;
            got.push(cell[k]), (cell[k] = null);
            if (k % H) st.push(k - 1);
            if (k % H < H - 1) st.push(k + 1);
            if (k >= H) st.push(k - H);
            if (k < W * H - H) st.push(k + H);
          }
          if (got.length > 0.08 * W * H) mine.push({ s: q.s, i: q.i, share: got.length / W / H, n: got[0][3], hits: got });
        }
        l.push(...mine);
      }
      return (this.looked = { out: this.out.slice(), views }), l;
    }
    // Sides with nothing between 2 and 45 tiles: [station, side]
    empty() {
      const F = this.F, R = this.seeing ?? this.rays(), l = [];
      let last = -99;
      for (const q of F) {
        if (q.air || q.s - last < 8 || !q.on) continue;
        last = q.s;
        for (const sg of [1, -1]) {
          let n = 0;
          for (const x of [0.35, 0.6, 0.9, 1.3]) for (const y of [-0.02, 0.06, 0.14]) { const v = [q.hx - q.hz * x * sg || 1e-9, y, q.hz + q.hx * x * sg || 1e-9], m = Math.hypot(...v); if (R.cast([q.x, q.y + 0.9, q.z], v.map((c) => c / m), 45)) n++; }
          if (n < 3) l.push([q.s, sg, q.i]);
        }
      }
      return l;
    }
    // What the look finds is changed: first another pass of relief, with the flattest pieces where there is little room; a bay that stays blank goes.
    lastLook() {
      const g = this.g;
      let l = this.look();
      const was = l.length;
      for (let n = 0; n < 2 && l.length; n++) {
        const before = this.out.length;
        this.relief(l);
        if (this.out.length == before) break;
        l = this.look(12, 4, this.looked);
      }
      const cnt = new Map(), gone = new Set();
      for (const q of l) for (const h of q.hits) if (h[1].g && !this.put[h[1].pi]?.goal) { const c = cnt.get(h[1].g) ?? cnt.set(h[1].g, [0, 0]).get(h[1].g); c[0]++, (c[1] = Math.max(c[1], q.share)); }
      for (const [k, c] of cnt) if (c[1] > 0.14 && c[0] > 140) gone.add(k);
      if (gone.size) (this.out = this.out.filter((p) => !gone.has(p.g))), this.settle(), (l = this.look(12, 4, this.looked));
      // one piece of earth that alone fills a quarter of the picture stands in the way, whatever it holds up
      const big = new Set();
      for (const q of l) if (q.share > 0.15) { const c = new Map(); for (const h of q.hits) c.set(h[1], (c.get(h[1]) ?? 0) + 1); for (const [p, n] of c) if (n > 90 && !this.put[p.pi]?.goal) big.add(p); }
      if (this.drop(big)) this.settle();
      this.stat = { ...(this.stat ?? {}), near: was, nearLeft: l.length, bare8: gone.size, eyes: this.freeEyes() };
    }
    // The camera must never be inside a part nor right before one while the road goes on: such parts go.
    freeEyes() {
      const F = this.F;
      let all = 0;
      for (let n = 0; n < 4; n++) {
        const T = trisOf([...this.out, ...this.road.parts]), R = new Rays(T), bad = new Set(), n0 = this.out.length;
        for (let i = 4; i < F.length; i++) {
          const q = F[i], a = [q.x - q.hx * 1.1, q.y + 0.5, q.z - q.hz * 1.1];
          for (const [y, m] of [[0.02, 200], [0.35, 9]]) {
            const h = R.cast(a, [q.hx + 1e-6, y, q.hz + 1e-6], m);
            if (!h || T.part[h.i] >= n0) continue;
            const p = this.out[T.part[h.i]];
            if (!h.front || (h.t < (y > 0.1 ? 5 : 9) && q.on && F[Math.min(F.length - 1, i + 8)].on && !this.put[p.pi]?.goal)) bad.add(p);
          }
        }
        if (!bad.size) break;
        all += this.drop(bad);
        this.settle();
      }
      return all;
    }
    // the same as bareFaces gives, for the faces the look found
    nearFaces(l) {
      const all = new Map();
      for (const q of l) {
        const [a, b, c] = q.n, k = a < -19 ? 0 : c > 19 ? 1 : a > 19 ? 2 : c < -19 ? 3 : -1;
        if (k < 0) continue;
        for (const [, p, P] of q.hits) {
          if (p.id >= 1000) continue;
          const at = P[k % 2 ? 2 : 0], pl = Math.round(at);
          if (Math.abs(at - pl) > 0.03) continue;
          const key = [k, pl, p.color, Math.floor(P[k % 2 ? 0 : 2] / 32), Math.floor(P[1] / 32)].join(':'), m = all.get(key) ?? all.set(key, { k, pl, color: p.color, n: 0, t: new Map() }).get(key), u = Math.floor(P[k % 2 ? 0 : 2]), v = Math.floor(P[1]);
          m.n++, m.t.set(u + ',' + v, [u, v, p]);
        }
      }
      return [...all.values()].sort((a, b) => b.n - a.n);
    }
    // Long quiet lines on a blank wall close to the road: courses of stone in uneven steps, each a little proud of the wall, and a pier where the wall is narrow.
    flat({ put, len, hi, role, J, land }) {
      const winter = this.opt.snow, rock = this.W.relief == 'rock', line = rock ? (this.pal.stone2 && !this.opt.sea ? 'stone2' : role) : winter ? (land ? 'stone' : 'wood') : 'stone2', mid = (len / 2) | 0;
      const run = (u) => { for (let a = 2; a < len + 2; a += 4) put(BRIDGE, 0, 0, line, 0, u, Math.max(2, Math.min(a, len - 2))); };
      if (len >= 4) for (let u = hi < 4 ? 1 : 2, n = 0; u < hi; u += 3 + (J(n++) < 0.4 ? 1 : 0)) run(u);
      if (len >= 4 && hi >= 4 && hi / len > 0.5) for (let a = len < 9 ? mid : 3; a < len; a += 7) for (let u = 2; u < hi + 2; u += 4) put(BRIDGE, 0, 5, role, 0, Math.min(u, hi - 2), a);
      if (len < 4) for (let u = 2; u < hi + 2; u += 4) put(BRIDGE, 0, 5, line, 0, Math.min(u, hi - 2), mid);
    }
    // What stands between the last 60 tiles and the landmark: bays go whole, rocks and beams on the cliffs one by one. Gates over the road may frame it.
    openGoal() {
      const G = this.goalAt;
      if (!G) return;
      const B = G.B, F = this.F, y0 = Math.max(B[1], 0), e = F[this.last()].s;
      for (let n = 0; n < 3; n++) {
        const R = this.rays(), T = R.T, n0 = this.out.length, bay = new Map(), over = new Map(), one = new Set();
        let all = 0;
        for (const i of G.eyes) {
          const q = F[i], a = [q.x, q.y + 1, q.z];
          if (e - q.s > 60) continue;
          for (const h of [0.45, 0.62, 0.8, 0.95]) for (const u of [0.3, 0.5, 0.7]) {
            const v = [B[0] + (B[3] - B[0]) * u - a[0], y0 + (B[4] - y0) * h - a[1], B[2] + (B[5] - B[2]) * u - a[2]], l = Math.hypot(...v), d = v.map((c) => c / l || 1e-9), r = R.cast(a, d, l);
            all++;
            if (!r || T.part[r.i] >= n0) continue;
            const p = this.out[T.part[r.i]];
            if (this.put[p.pi]?.goal || R.cast(a, d, l, (t) => T.part[t] < n0)) continue;
            if (p.span) { if (this.put[p.pi]?.mark && p.g) over.set(p.g, (over.get(p.g) ?? 0) + 1); continue; }
            if (p.g && !p.w.startsWith('land')) { const s = bay.get(p.g) ?? bay.set(p.g, new Set()).get(p.g); s.add(i + ':' + h + u); }
            else if (p.w == 'land:dress' || p.w == 'yard' || p.w.startsWith('relief')) one.add(p);
          }
        }
        const gone = new Set([...bay].filter(([, s]) => s.size > all * 0.04).map(([k]) => k));
        // a gate may frame it, but another landmark that hides a sixth of it does not
        for (const [k, c] of over) if (c > all * 0.16) gone.add(k);
        // the three best sights from earlier in the drive: at most three bays each make way for one
        if (n < 2) for (const p of [...G.glimpses].sort((a, b) => b.v - a.v).slice(0, 4)) {
          const q = F[p.i], a = [q.x, q.y + 1, q.z], in1 = new Map();
          let free = 0, shut = 0, tot = 0;
          for (const h of [0.45, 0.62, 0.8, 0.95]) for (const u of [0.3, 0.5, 0.7]) {
            const v = [B[0] + (B[3] - B[0]) * u - a[0], y0 + (B[4] - y0) * h - a[1], B[2] + (B[5] - B[2]) * u - a[2]], l = Math.hypot(...v), d = v.map((c) => c / l || 1e-9), seen = new Set();
            tot++;
            // everything in the way, not only the first
            let hard = false;
            const r = R.cast(a, d, l, (t) => { const o = T.part[t]; if (o >= n0) return false; const b = this.out[o]; if (this.put[b.pi]?.goal) return true; if (b.g && !b.w.startsWith('land') && !this.put[b.pi]?.mark) return true; return b.w == 'land:dress' || b.w == 'yard' || b.w.startsWith('relief'); });
            if (r) hard = true;
            for (let at = 0, k = 0; !hard && k < 6; k++) { const c = R.cast(a.map((c, j) => c + d[j] * at), d, l - at, (t) => T.part[t] >= n0 || seen.has(this.out[T.part[t]]?.g ?? -1) || !!this.put[this.out[T.part[t]].pi]?.goal); if (!c) break; const b = this.out[T.part[c.i]]; if (!b.g) { one.add(b); break; } seen.add(b.g); }
            if (hard) shut++; else if (!seen.size) free++; else for (const k of seen) in1.set(k, (in1.get(k) ?? 0) + 1);
          }
          if (free < tot * 0.35 && shut < tot * 0.5 && in1.size <= 5) for (const k of in1.keys()) gone.add(k);
        }
        if (!gone.size && !one.size) return;
        this.opened = (this.opened ?? 0) + gone.size + one.size;
        this.out = this.out.filter((p) => !one.has(p) && !gone.has(p.g));
      }
    }
    // Nothing of ours lies on the deck, and the camera behind the car is never inside something.
    offRoad() {
      const F = this.F, road = this.road;
      for (let n = 0; n < 3; n++) {
        const R = this.rays(), T = R.T, n0 = this.out.length, gone = new Set();
        for (let i = 0; i < F.length; i++) {
          const q = F[i];
          if (q.air) continue;
          const c = R.cast([q.x - q.hx * 1.1, q.y + 0.5, q.z - q.hz * 1.1], [q.hx + 1e-6, 0.02, q.hz + 1e-6], 200);
          if (c && !c.front && T.part[c.i] < n0) gone.add(this.out[T.part[c.i]]);
          if (q.r || q.loop) continue;
          const [nx, nz] = road.normal(q, 1);
          for (const t of [-0.8, -0.5, -0.15, 0.15, 0.5, 0.8]) {
            const w = (t > 0 ? q.R : q.L) * t, o = [q.x + nx * w + 0.013, q.y + 1.2, q.z + nz * w + 0.017], h = R.cast(o, [1e-9, -1, 1e-9], 1.6);
            if (!h || T.part[h.i] >= n0) continue;
            const b = R.cast(o, [1e-9, -1, 1e-9], 2.2, (k) => T.part[k] < n0);
            if (b && b.t - h.t > 0.03) gone.add(this.out[T.part[h.i]]);
          }
        }
        if (!gone.size) return;
        this.off = (this.off ?? 0) + gone.size;
        this.drop(gone);
      }
    }
    // how high land and hills may stand on the lines from the driver to the landmark (cells of 4 x 4)
    goalLid() {
      if (this.lid) return this.lid;
      const lid = (this.lid = new Map()), F = this.F, C = 4, key = (i, j) => (i + 2048) * 4096 + j + 2048;
      if (this.goalAt) {
        const B = this.goalAt.B, mx = (B[0] + B[3]) / 2, mz = (B[2] + B[5]) / 2, ty = Math.max(B[1], 0) * 0.55 + B[4] * 0.45;
        for (const i of this.goalAt.eyes) {
          const q = F[i], l = Math.hypot(mx - q.x, mz - q.z), w = 7;
          for (let t = 2; t <= l + 6; t += 2) for (let v = -w; v <= w; v += 3.5) {
            const u = Math.min(1, t / l), k = key(Math.floor((q.x + ((mx - q.x) * t) / l - ((mz - q.z) / l) * v) / C), Math.floor((q.z + ((mz - q.z) * t) / l + ((mx - q.x) / l) * v) / C)), h = q.y + (ty - q.y - 1) * u;
            if (h < (lid.get(k) ?? 1e9)) lid.set(k, h);
          }
        }
      }
      for (const o of this.vis ?? []) {
        const B = o.B, mx = o.x, mz = o.z, ty = Math.max(B[1], o.y) * 0.75 + B[4] * 0.25;
        for (const i of o.eyes) {
          const q = F[i], l = Math.hypot(mx - q.x, mz - q.z), w = 5;
          for (let t = 6; t <= l - 6; t += 2) for (let v = -w; v <= w; v += 2.5) {
            const u = t / l, k = key(Math.floor((q.x + (mx - q.x) * u - ((mz - q.z) / l) * v) / C), Math.floor((q.z + (mz - q.z) * u + ((mx - q.x) / l) * v) / C)), h = Math.max(q.y, q.y + (ty - q.y - 1) * u);
            if (h < (lid.get(k) ?? 1e9)) lid.set(k, h);
          }
        }
      }
      return lid;
    }

    // ==== the land: heights on cells of 2 x 2 tiles, then as few blocks as cover what can be seen ====================
    cell(cx, cz) {
      return (cx + 4096) * 8192 + cz + 4096;
    }
    groundAt(x, z) {
      const c = this.H?.get(this.cell(Math.floor(x / 2), Math.floor(z / 2)));
      return c && !c.hollow ? c.h : 0;
    }
    gap(rc) {
      return /Slope(Up|Down)(Left|Right)Wide/.test(this.g.nameOf(this.road.parts[rc.j]?.id));
    }
    land() {
      const { road, F, g, c: C } = this, T = C.T, cells = (this.H = new Map()), A = g.A, plain = { land: this.W.floor ?? [[0, 8, 0, 'ground', 'ground2']] };
      const scenes = this.put.filter((p) => !p.mark && !p.extra), landOf = (p, sg) => { const d = this.side(p, sg); return d?.land ? d : plain; };
      const at = new Int32Array(F.length).fill(-1);
      scenes.forEach((p, n) => { for (let i = p.a; i <= p.b; i++) if (at[i] < 0) at[i] = n; });
      for (let i = 0; i < F.length; i++) if (at[i] < 0) for (let d = 1; d < 60 && at[i] < 0; d++) at[i] = at[i - d] >= 0 ? at[i - d] : F[i + d] && at[i + d] >= 0 ? at[i + d] : -1;
      const seen = new Map(); // road part -> stations it is driven at
      F.forEach((q) => {
        if (q.air) return;
        for (const sg of [1, -1]) {
          const [nx, nz] = road.normal(q, sg);
          for (let e = 0; e < 26; e += 0.5) {
            const j = road.roadAt(q.x + nx * e, q.y, q.z + nz * e);
            if (j < 0) break;
            const l = seen.get(j);
            l ? ((l[0] = Math.min(l[0], q.s)), (l[1] = Math.max(l[1], q.s))) : seen.set(j, [q.s, q.s]);
          }
        }
      });
      // road columns: for each the lowest deck, and further decks over it
      const cols = new Map(), upper = [], many = new Map(), slopeOf = new Map();
      const slope = (j) => { let v = slopeOf.get(j); if (v == null) slopeOf.set(j, (v = !road.parts[j].axis && (A.twins[road.parts[j].id] ?? []).some((t) => /Slope/.test(g.nameOf(t[0]))))); return v; };
      for (const [x, y0, z] of T.roadTiles) {
        const j = T.road.get(K(x, y0, z)), n = g.nameOf(road.parts[j].id);
        if (/Pillar/.test(n)) continue;
        const y = slope(j) ? Math.min(y0, road.parts[j].y) : y0, k = K2(x, z) * 8192 + j, m = many.get(k);
        m ? ((m.y = Math.min(m.y, y)), (m.top = Math.max(m.top, y0))) : many.set(k, { x, z, y, j, top: y0, own: seen.has(j) });
      }
      // road nobody drives, far off or high above the way (a sign, a spare piece), gets no land of its own
      for (const [k, m] of many) {
        if (m.own) continue;
        const [i, d] = this.nearest(m.x, m.z, null, 48);
        if (i < 0 || d > 40 || Math.abs(F[i].y - m.y) > 14 || m.y > 240) many.delete(k);
      }
      for (const m of many.values()) { const k = K2(m.x, m.z), o = cols.get(k); if (!o || m.y < o.y) cols.set(k, m); }
      for (const m of many.values()) if (m.y > cols.get(K2(m.x, m.z)).y + 2) upper.push(m);
      const list = [...cols.values()], near = new Map();
      for (const c of [...list, ...upper]) { const k = this.cell(c.x >> 3, c.z >> 3); (near.get(k) ?? near.set(k, []).get(k)).push(c); }
      const deep = scenes.map((p) => Math.max(...[1, -1].map((s) => landOf(p, s).land.at(-1)[1]))), depth = Math.max(...deep) + 2;
      const roadCell = new Map(), holes = [];
      for (const c of list) { const k = this.cell(c.x >> 1, c.z >> 1), o = roadCell.get(k); if (!o || c.y < o.y) roadCell.set(k, c); }
      for (const c of roadCell.values()) if (this.gap(c)) holes.push(c);
      this.gaps = holes;
      const air = F.filter((q) => q.air);
      const prof = (p, sg, oc, s) => {
        const d = landOf(p, sg), L = d.land, r = d.rough ?? {}, b = Math.floor((s - F[p.a].s) / (r.len ?? 4));
        let o2 = oc;
        if (r.out && oc > (r.from ?? 4)) o2 -= Math.round(((hash(b, sg + 5, p.seed) - 0.5) * 2 * r.out) / 2) * 2;
        let n = L.findIndex((q) => o2 >= q[0] && o2 < q[1]);
        if (n < 0) n = o2 >= L.at(-1)[1] ? (oc < L.at(-1)[1] ? L.length - 1 : -1) : 0;
        if (n < 0) return null;
        const q = L[n];
        let up = q[2];
        if (up?.cyc) up = up.cyc[Math.max(0, Math.floor((s - F[p.a].s) / (up.len ?? 4) + 0.01)) % up.cyc.length];
        if (up == 'sea') return { sea: true, up: 0, top: q[3] ?? 'water', body: q[4] ?? 'water', lid: q[5] ?? 1, n, lip: false };
        if (Array.isArray(up)) up = lerp(up[0], up[1], (o2 - q[0]) / Math.max(1, q[1] - q[0]));
        if (r.up && oc > (r.from ?? 4)) up += Math.round((hash(Math.floor((s - F[p.a].s) / (r.len ?? 4)), n * 7 + sg + 99, p.seed) - 0.5) * 2 * r.up);
        return { up, hollow: !!q[6], top: q[3] ?? 'ground', body: q[4] ?? 'ground2', lid: q[5] ?? 1, n, lip: d.from == 'lip' };
      };
      // candidate cells, each with its nearest road column, by a wave outward from the road (exact enough: 8 neighbours, true distance)
      const cand = new Map();
      { let ring = [];
        const R = depth + 2;
        for (const c of list) { const k = this.cell(c.x >> 1, c.z >> 1); if (!cand.has(k)) cand.set(k, 1), ring.push(k); }
        for (let r = 0; r < R / 2 && ring.length; r++) {
          const nx = [];
          for (const k of ring) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = k + a * 8192 + b; if (!cand.has(q)) cand.set(q, 1), nx.push(q); }
          ring = nx;
        }
      }
      // a lower deck that is not simply the same slope a little further on
      const far = (y, x, z, s) => !F.some((f) => Math.abs(f.s - s) < 14 && Math.abs(f.y - y) < 1.2 && Math.abs(f.x - x * 4) < 9 && Math.abs(f.z - z * 4) < 9);
      const deckAt = this.decks(), okAir = (i) => !F[i].air;
      let count = 0;
      for (const k of cand.keys()) {
        const cx = Math.floor(k / 8192) - 4096, cz = (k % 8192) - 4096, X0 = cx * 2 + 1, Z0 = cz * 2 + 1, rc = roadCell.get(k);
        if (!(++count % 4000)) this.c.tick?.();
        let [bi, bd] = this.nearest(X0, Z0, okAir, depth + 24);
        if (bi < 0) continue;
        if (rc) { const own = seen.get(rc.j); if (own) { const [i2] = this.nearest(X0, Z0, (i) => F[i].s >= own[0] - 3 && F[i].s <= own[1] + 3, 40); if (i2 >= 0) bi = i2; } }
        const q = F[bi], p = scenes[at[bi]];
        if (!p) continue;
        const hx = q.on ? DIR[q.k][0] : q.hx, hz = q.on ? DIR[q.k][1] : q.hz, sg = (X0 - q.x) * -hz + (Z0 - q.z) * hx >= 0 ? 1 : -1;
        if (rc) {
          let hole = 99;
          for (const c of holes) hole = Math.min(hole, Math.max(Math.abs(c.x + 0.5 - X0), Math.abs(c.z + 0.5 - Z0)));
          if (this.opt.holes && hole < 7) continue;
          if ((this.opt.holes || (!this.side(p, 1)?.land && !this.side(p, -1)?.land)) && air.some((p) => Math.hypot(p.x - X0, p.z - Z0) < 11 && Math.abs(p.y - rc.y) < 8)) continue;
          const vt = landOf(p, sg).land[0]?.[3];
          let top = this.opt.sea ? (hole < 20 || !vt ? 'stone' : vt != 'water' ? vt : 'ground') : 'ground';
          // no earth under a loop or a scene that is open below; elsewhere it stays under a ride's lowest point and under a lower road close by
          if (p.sc.open || q.loop?.round) continue;
          let hr = Math.floor(rc.y + 0.01);
          for (let a = -3; a <= 4; a++) for (let b = -3; b <= 4; b++) for (const y of deckAt.get(K2(cx * 2 + a, cz * 2 + b)) ?? []) if (y < hr - 1 && (y < hr - 3 || far(y, cx * 2 + a, cz * 2 + b, q.s))) hr = y;
          for (const l of road.loops) if (l.round && l.foot < hr && Math.hypot(l.x - X0, l.z - Z0) < 10) hr = l.foot;
          if (hr <= 0) continue;
          cells.set(k, { cx, cz, h: hr, top, body: this.opt.sea ? 'stone' : 'ground2', lid: 1, road: rc, s: q.s });
          continue;
        }
        let nc = null, nd = 1e9, nq = null, nqd = 1e9;
        const reach = Math.ceil(Math.min(depth, bd + 14) / 8) + 1;
        for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) for (const c of near.get(this.cell((X0 >> 3) + a, (Z0 >> 3) + b)) ?? []) {
          const d = Math.max(0, Math.abs(c.x + 0.5 - X0) - 0.5) ** 2 + Math.max(0, Math.abs(c.z + 0.5 - Z0) - 0.5) ** 2;
          if (d < nd) (nd = d), (nc = c);
          if (d < nqd && Math.min(Math.abs(c.y - q.y), Math.abs(c.top - q.y)) < 1.7) (nqd = d), (nq = c);
        }
        if (!nc) continue;
        if (nq && nq != nc && nqd <= nd + 9) (nc = nq), (nd = nqd); // two decks over each other: the land belongs to the one driven here
        const oc = Math.sqrt(nd), m = prof(p, sg, oc, q.s);
        if (!m) continue;
        const base = m.lip ? nc.top + 1 : nc.y, SEA = this.o.sea ?? 1, rel = (o) => (o.sea ? Math.min(SEA - base, -1) : o.up);
        let up = m.sea ? rel(m) : m.up;
        // towards a neighbour the two profiles run into each other; towards nothing the land sinks to the deck's level
        const fade = p.sc.fade ?? 6, me = at[bi];
        for (const [end, nb] of [[p.b, scenes[me + 1]], [p.a, scenes[me - 1]]]) {
          const d = Math.abs(F[end].s - q.s);
          if (d >= fade || m.sea) continue;
          if (nb) { const o = prof(nb, sg, oc, F[end].s); up = o ? lerp(up, rel(o), 0.5 * (1 - ease(d / fade))) : lerp(up, 0, 1 - ease(d / fade)); }
          else if (m.n > 0) up = lerp(up, Math.min(up, 0), 1 - ease(d / fade));
        }
        // right at the deck the earth is never higher than the deck, at the lip of a ride never higher than the lip
        if (oc < 1.8 && !m.sea) up = Math.min(up, 0);
        if (m.lip && oc < 5 && nc.top - nc.y < 2) up = Math.min(up, -1);
        // the sight to the landmark stays open
        if (up > 0) { const l = this.goalLid().get((Math.floor(X0 / 4) + 2048) * 4096 + Math.floor(Z0 / 4) + 2048); if (l != null) up = Math.min(up, Math.max(0, Math.floor(l) - base)); }
        let h = Math.max(0, Math.round(base + up));
        // a hole in the deck: the ground stays well below it
        const rd = (a, b) => roadCell.has(this.cell(cx + a, cz + b));
        if ((rd(-1, 0) || rd(-2, 0)) && (rd(1, 0) || rd(2, 0)) && (rd(0, -1) || rd(0, -2)) && (rd(0, 1) || rd(0, 2))) h = Math.max(0, h - 3);
        // another road close by, over or under this place: the ground stays below it
        for (let a = -2; a <= 3; a++) for (let b = -2; b <= 3; b++) {
          const l = deckAt.get(K2(cx * 2 + a, cz * 2 + b));
          if (l) for (const y of l) if (y < h && !(Math.abs(y - nc.y) < 3 || (y > nc.y - 0.5 && y <= nc.top))) h = Math.max(0, Math.floor(y));
        }
        if (h <= 0) continue;
        cells.set(k, { cx, cz, h, top: m.top, body: m.body, lid: m.lid, up: Math.round(up), s: q.s, sg, name: p.name, pi: p.i, hollow: m.hollow && h > 2 && Math.abs(F[Math.min(F.length - 1, bi + 5)].y - F[Math.max(0, bi - 5)].y) < 0.4 });
      }
      // nothing of the land reaches into the space the car drives or flies in
      for (const [k, c] of cells) {
        let h = c.h;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
          const l = this.free.c.get(K2(c.cx * 2 + a, c.cz * 2 + b));
          if (l) for (let j = 0; j < l.length; j += 2) if (l[j] < h - 0.05 && l[j + 1] > 0) h = Math.max(0, Math.floor(l[j] + 0.05));
        }
        if (h < c.h) (c.up -= c.h - h), (c.h = h);
      }
      this.gorges(cells, roadCell);
      // the smallest block is 4 x 4: whatever is narrower than that goes down to its neighbours
      const nh = new Map();
      // a high road beside a lower one stands on an arcade: piers two cells wide, four open between them, the wall one cell back and darker
      const arc = [];
      for (const [k, c] of cells) {
        if (c.h < 5) continue;
        // beside a lower road that is driven the wall under the upper one stands a cell back, all along: room for a face
        if (c.road) {
          const by = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([u, v]) => cells.get(this.cell(c.cx + u, c.cz + v))).find((n) => n?.road && n.h <= c.h - 4 && seen.has(n.road.j));
          if (by) { arc.push([k, by]); continue; }
        }
        if (c.h < 7) continue;
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = cells.get(this.cell(c.cx + u, c.cz + v)), m = cells.get(this.cell(c.cx - u, c.cz - v));
          if (!n || !m || n.h > c.h - 6 || m.h < c.h - 1 || !(c.road || (n.road && m.road))) continue;
          if ((((u ? c.cz : c.cx) % 6) + 6) % 6 > 1) arc.push([k, n]);
          break;
        }
      }
      for (const [k, n] of arc) { const c = cells.get(k); cells.set(k, { ...n, cx: c.cx, cz: c.cz, arcade: 1 }); }
      for (const [k, c] of cells) {
        let best = 0;
        for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) {
          let m = 1e9;
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) m = Math.min(m, cells.get(this.cell(c.cx + a + i, c.cz + b + j))?.h ?? 0);
          best = Math.max(best, m);
        }
        nh.set(k, best);
      }
      for (const [k, h] of nh) { const c = cells.get(k); if (h <= 0) cells.delete(k); else if (h < c.h) (c.up -= c.h - h), (c.h = h); }
      // walls below a high road have one colour up to the deck, its neighbours of the same height too
      if (this.pal.under) {
        const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], to = (c, [u, v]) => cells.get(this.cell(c.cx + u, c.cz + v)), todo = [...cells.values()].filter((c) => c.road && N4.some((n) => (to(c, n)?.h ?? 0) < c.h));
        for (const c of todo) c.top = 'under';
        for (const c of todo) for (const n of N4) { const q = to(c, n); if (q?.road && q.h == c.h) q.top = 'under'; }
      }
      this.driven = seen;
    }
    // Under a jump the land falls away: a gorge eight layers deep or down to the floor, 10 to 18 tiles to either side, with something green or water at the bottom.
    gorges(cells, roadCell) {
      const F = this.F, G = this.W.gorge;
      if (!G) return;
      let n = 0;
      for (let i = 1; i < F.length; i++) {
        if (!F[i].air || F[i - 1].air) continue;
        let j = i;
        while (j < F.length - 1 && F[j + 1].air) j++;
        const a = F[i - 1], b = F[Math.min(F.length - 1, j + 1)], deck = Math.floor(Math.min(a.y, b.y) + 0.01);
        if (b.s - a.s < 7 || deck < 5) continue;
        const h = deck > 11 ? deck - 8 : 1, l = b.s - a.s || 1, wx = (b.x - a.x) / l, wz = (b.z - a.z) / l, wl = Math.hypot(wx, wz) || 1, L = Math.hypot(b.x - a.x, b.z - a.z);
        for (const [k, c] of cells) {
          if (c.road) continue;
          const x = c.cx * 2 + 1 - a.x, z = c.cz * 2 + 1 - a.z, t = (x * wx + z * wz) / wl, o = (-x * wz + z * wx) / wl, side = 10 + Math.floor(hash(Math.floor(t / 20), o > 0 ? 1 : 0, this.seed + i) * 3) * 4;
          if (t < 0 || t > L || Math.abs(o) > side) continue;
          let by = false;
          for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (roadCell.has(this.cell(c.cx + u, c.cz + v))) by = true;
          if (by) { if (!c.hollow && !/water/.test(c.top)) c.body = G[1]; continue; }
          if (c.h > h) (c.up -= c.h - h), (c.h = h);
          (c.top = Math.abs(o) < side - 4 ? G[0] : G[1]), (c.body = G[1]), (c.hollow = false), (c.gorge = 1), n++;
        }
      }
      this.stat = { ...(this.stat ?? {}), gorge: n };
    }
    // A loose sheet of water lies nowhere beside or on a road at its own level, and never as a strip.
    dry() {
      const g = this.g, T = this.c.T, l = this.out.filter((p) => /ShallowWater/.test(g.nameOf(p.id)) && p.g), gone = new Set(), wet = new Set();
      for (const p of l) {
        const b = g.wbox(p);
        near: for (let x = Math.floor(b[0]) - 5; x < b[3] + 5; x++) for (let z = Math.floor(b[2]) - 5; z < b[5] + 5; z++) { const r = T.roadCols.get(K2(x, z)); if (r && r[0] <= b[4] + 2.5) { gone.add(p); break near; } }
      }
      const cells = (p, f) => { const b = g.wbox(p); for (let x = Math.floor((b[0] + 0.3) / 2); x <= Math.floor((b[3] - 0.3) / 2); x++) for (let z = Math.floor((b[2] + 0.3) / 2); z <= Math.floor((b[5] - 0.3) / 2); z++) if (f(K2(x, z), x, z) === true) return true; return false; };
      for (const p of l) if (!gone.has(p)) cells(p, (k) => { wet.add(k); });
      for (const p of l) if (!gone.has(p) && !cells(p, (k, x, z) => { for (let a = -3; a <= 0; a++) for (let b = -3; b <= 0; b++) { let all = true; for (let u = 0; u < 4 && all; u++) for (let v = 0; v < 4 && all; v++) all = wet.has(K2(x + a + u, z + b + v)); if (all) return true; } return false; })) gone.add(p);
      if (gone.size) this.drop(gone);
    }
    // Beside a slope the ground is the road's own slope block again, moved out: no stairs.
    twins(mine) {
      const cells = this.H, { g, road } = this, E = root.TM.autodeco.engine;
      for (const j of mine.keys()) {
        const r = road.parts[j];
        if (r.axis || r.rot % 1 || !Number.isInteger(r.x + r.y + r.z)) continue;
        for (const t of (g.A.twins[r.id] ?? []).filter((t) => /Slope/.test(g.nameOf(t[0]))))
          for (const dir of [0, 1, -1])
            for (let n = dir ? 1 : 0; n < (dir ? 12 : 1); n++) {
              const c0 = E.turnPart({ id: t[0], x: t[1] + dir * 4 * n, y: t[2], z: t[3], rot: t[4], axis: 0 }, r.rot, 0, 0), p = { ...c0, x: c0.x + r.x, y: c0.y + r.y, z: c0.z + r.z };
              const foot = new Set();
              for (const [x, , z] of E.worldTiles(p)) foot.add(this.cell(x >> 1, z >> 1));
              const cs = [...foot].map((k) => cells.get(k));
              if (cs.some((c) => !c)) break;
              if (!dir) {
                if (cs.some((c) => !c.road)) continue;
                this.out.push({ ...p, color: g.colourOf(this.pal, cs[0].top, p.id), role: cs[0].top, w: 'land:under' });
                for (const c of cs) c.capped = true;
                continue;
              }
              if (cs.some((c) => c.road)) break;
              const u = cs[0].up;
              if (cs.some((c) => c.up != u || c.capped || c.h != r.y + u)) continue;
              this.out.push({ ...p, y: p.y + u, color: g.colourOf(this.pal, cs[0].top, p.id), role: cs[0].top, w: 'land:' + cs[0].name, pi: cs[0].pi });
              for (const c of cs) c.capped = true;
            }
      }
    }
    cover() {
      const cells = this.H, { g, pal } = this, need = new Map(), layers = new Map(), N = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const col = (c, y) => (y >= c.h - c.lid ? c.top : c.body);
      for (const [k, c] of cells) {
        const l = new Uint8Array(c.h), want = (y, v) => { if (!l[y]) (layers.get(y) ?? layers.set(y, []).get(y)).push(k); l[y] |= v; };
        need.set(k, l);
        N.forEach(([a, b], d) => {
          const n = cells.get(this.cell(c.cx + a, c.cz + b));
          for (let y = Math.max(n && !n.hollow ? n.h : 0, c.hollow ? c.h - 1 : 0); y < c.h; y++) want(y, 1 << d);
        });
        if (!c.capped && c.h > 0) want(c.h - 1, 16);
      }
      const put = (rot, axis, x, y, z, role, c) => this.out.push({ id: BLOCK, x, y, z, rot, axis, color: g.colourOf(pal, role, BLOCK), role, w: 'land:' + (c.name ?? 'under'), pi: c.pi });
      // the colour of every layer of every cell. A strip narrower than a block takes its neighbour's: never two colours in one plane
      const tints = new Map();
      const wins = (k) => { const r = []; for (const a of [-8192, 0]) for (const b of [-1, 0]) r.push([k + a + b, k + a + b + 8192, k + a + b + 1, k + a + b + 8193]); return r; };
      for (const [y, ks] of layers) {
        const tint = new Map(), solid = (k) => (cells.get(k)?.h ?? 0) > y;
        for (const k of ks) tint.set(k, col(cells.get(k), y));
        for (let n = 0; n < 30; n++) {
          let ch = 0;
          for (const k of ks) {
            const r = tint.get(k), ws = wins(k).filter((w) => w.every(solid));
            if (!ws.length || ws.some((w) => w.every((q) => !tint.has(q) || tint.get(q) == r))) continue;
            let best = null;
            for (const w of ws) {
              const c = new Map();
              for (const q of w) if (tint.has(q)) c.set(tint.get(q), (c.get(tint.get(q)) ?? 0) + 1);
              const [t, m] = [...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0], off = [...c.values()].reduce((x, y) => x + y, 0) - m;
              if (!best || off < best.off) best = { w, t, off };
            }
            for (const q of best.w) if (tint.has(q)) tint.set(q, best.t);
            ch++;
          }
          if (!ch) break;
        }
        tints.set(y, tint);
      }
      // tall faces: plates 4 x 4, one thick
      this.walls = [];
      for (const [k, c] of cells)
        N.forEach(([a, b], d) => {
          const f = 1 << d, k2 = this.cell(c.cx + Math.abs(b), c.cz + Math.abs(a));
          if (!cells.has(k2)) return;
          const n1 = need.get(k), n2 = need.get(k2);
          for (let y = 0; y + 4 <= c.h; y++) {
            if (!(n1[y] & n1[y + 1] & n1[y + 2] & n1[y + 3] & n2[y] & n2[y + 1] & n2[y + 2] & n2[y + 3] & f)) continue;
            const role = tints.get(y)?.get(k);
            let ok = true;
            for (let q = 0; q < 4 && ok; q++) for (const kk of [k, k2]) if (tints.get(y + q)?.get(kk) != role) ok = false;
            if (!ok) continue;
            for (let q = 0; q < 4; q++) for (const l of [n1, n2]) l[y + q] = (l[y + q] & ~f) | 32;
            const x = c.cx * 2, z = c.cz * 2;
            const back = cells.get(this.cell(c.cx + a, c.cz + b))?.arcade && cells.get(this.cell(c.cx + Math.abs(b) + a, c.cz + Math.abs(a) + b))?.arcade, r2 = back ? (role == 'ground2' ? 'stone' : 'ground2') : role;
            if (!back) this.walls.push({ d, a, bb: b, x: a ? (a > 0 ? x + 2 : x) : x + 2, y, z: a ? z + 2 : b > 0 ? z + 2 : z, role });
            if (a) put(0, a > 0 ? 3 : 2, a > 0 ? x + 2 : x, y + 2, z + 2, r2, c);
            else put(0, b > 0 ? 5 : 4, x + 2, y + 2, b > 0 ? z + 2 : z, r2, c);
          }
        });
      // the rest layer by layer, 4 x 4
      for (const [y, ks] of layers) {
        const tint = tints.get(y), solid = (k) => (cells.get(k)?.h ?? 0) > y, todo = new Set(ks.filter((k) => need.get(k)[y] & 31));
        for (const k of ks) {
          if (!todo.has(k)) continue;
          const r = tint.get(k);
          let best = null;
          for (const w of wins(k)) {
            if (!w.every(solid)) continue;
            let n = 0;
            for (const q of w) n += (todo.has(q) ? 1 : 0) - (tint.has(q) && tint.get(q) != r ? 9 : 0);
            if (!best || n > best.n) best = { n, w };
          }
          if (!best) continue;
          const c = cells.get(best.w[0]);
          put(0, 0, (c.cx + 1) * 2, y, (c.cz + 1) * 2, r, cells.get(k));
          for (const q of best.w) todo.delete(q);
        }
      }
    }
    // which parts lie near a place: a grid of 4 x 4
    grid(ps = this.out, room = 0) {
      const m = new Map(), g = this.g;
      const add = (p) => {
        const b = g.wbox(p), e = { p, b };
        for (let x = Math.floor((b[0] - room) / 4); x <= Math.floor((b[3] + room) / 4); x++) for (let z = Math.floor((b[2] - room) / 4); z <= Math.floor((b[5] + room) / 4); z++) { const k = K2(x, z); (m.get(k) ?? m.set(k, []).get(k)).push(e); }
      };
      ps.forEach(add);
      return { m, add, at: (x, z) => m.get(K2(Math.floor(x / 4), Math.floor(z / 4))) ?? [] };
    }
    // Bare walls of stone below the coast road: ribs of rock before them, or where another road runs close by a course of white stone and a store's door.
    dress() {
      const { g, pal } = this, G = this.grid(), cols = new Map(), flat = [];
      const inside = (x, y, z) => G.at(x, z).some(({ b }) => x > b[0] + 0.05 && x < b[3] - 0.05 && y > b[1] + 0.05 && y < b[4] - 0.05 && z > b[2] + 0.05 && z < b[5] - 0.05);
      for (const w of this.walls ?? []) {
        if (w.role != 'stone' && w.role != 'ground2') continue;
        const k = K2(w.x, w.z) * 8 + w.d, c = cols.get(k) ?? cols.set(k, { ...w, b: w.y, t: w.y + 4 }).get(k);
        (c.b = Math.min(c.b, w.y)), (c.t = Math.max(c.t, w.y + 4));
      }
      for (const c of cols.values()) {
        const t = Math.max(c.t, Math.min(c.t + 2, this.H.get(this.cell(Math.floor((c.x - c.a) / 2), Math.floor((c.z - c.bb) / 2)))?.h ?? 0));
        if (t - c.b < 5) continue;
        const nx = c.a, nz = c.bb, j = hash(c.x >> 4, c.z >> 4, 7) < 0.5 ? 0 : 1;
        let n = 0;
        for (const [out, top] of [[j, t], [2 + j, t - 6 - j]]) {
          if (top - c.b < 4) break;
          const y = Math.max(6, top - 2);
          if (y > top - 1.9 && y > c.t - 2) continue;
          const q = { id: g.UP, rot: nx ? 3 : nz > 0 ? 2 : 0, axis: nx < 0 ? 3 : nx > 0 ? 2 : nz > 0 ? 4 : 5, x: c.x + nx * out, y, z: c.z + nz * out, color: g.colourOf(pal, c.role, g.UP), role: c.role, w: 'land:dress' };
          if (inside(c.x + nx * (out + 0.6), Math.min(y - 1, c.t - 1), c.z + nz * (out + 0.6)) || inside(c.x + nx * (out + 1.5), y - 3, c.z + nz * (out + 1.5)) || this.free.hit(q)) break;
          this.out.push(q), G.add(q), n++;
          if (out) {
            const role = out > 1 && hash(c.z, c.x, 3) < 0.4 ? 'ground' : c.role, l = { id: BLOCK, rot: 0, axis: 0, x: c.x + nx * (out - 2), y: y + 1, z: c.z + nz * (out - 2), color: g.colourOf(pal, role, BLOCK), role, w: 'land:dress' };
            if (!this.free.hit(l)) this.out.push(l);
          }
        }
        if (!n && !inside(c.x + nx * 0.3, c.b + 2.5, c.z + nz * 0.3) && !inside(c.x + nx * 0.3, c.t - 1.5, c.z + nz * 0.3)) flat.push(c);
      }
      for (const c of flat) {
        const b = c.a ? 0 : 1, up = c.a ? 4 : 2, L = [[0, c.t - 1, 0, 0]], n = ((c.x + c.z) >> 2) & 1;
        // every other field a pier, between the piers a shuttered window high up or a store's door
        if (n) for (let y = c.b + 2; y < c.t - 1; y += 4) L.push([0, Math.min(y, c.t - 3), up, 0]);
        else if (c.t - c.b >= 7) for (let y = c.t - 4; y > c.b + 3; y -= 8) L.push([0, y, up, 2], [1, y, up, 3], [0, y - 3, 0, 0]);
        if (!n && c.t - c.b >= 5 && hash(c.x, c.z, 7) < 0.5) L.push([0, c.b + 2, up, 1], [1, c.b + 2, up, 1]);
        const l = L.map(([k, y, axis, kind]) => {
          const role = kind == 1 ? 'wood' : kind == 2 ? 'shut' : kind == 3 ? 'wall' : c.role == 'ground2' ? 'stone' : 'ground2';
          return { id: BRIDGE, rot: b, axis, x: c.x + (c.a ? 0 : k), y, z: c.z + (c.a ? k : 0), color: g.colourOf(pal, pal[role] ? role : 'stone2', BRIDGE), role, w: 'land:dress' };
        });
        // each thing whole or not at all; a pier may hang from the cornice down to where the car passes
        for (const w of [[0], ...(n ? l.slice(1).map((q, i) => [i + 1]) : [[1, 2, 3], [4, 5, 6], [7, 8, 9]].filter((w) => l[w[2]])), ...(L.at(-1)[3] == 1 ? [[l.length - 2, l.length - 1]] : [])]) {
          const ps = w.map((i) => l[i]);
          if (ps[0].done || ps.some((q) => this.free.hit(q))) continue;
          for (const { ...q } of ps) this.out.push(q);
          ps[0].done = true;
        }
      }
    }

    // ==== the town on its hill =======================================================================================
    // Behind the streets the ground rises in terraces of rock with green on top; houses, cypresses and trees stand on them and look down at the road.
    // A grid of 4 x 4. Height = the road's height near by + tiers by the distance from any road, bent by slow noise. Nothing where a scene or a view stands.
    hill(o0) {
      const { g, F, pal, road } = this, o = { start: 9, step: 8, rise: 6, tiers: 4, far: 13, depth: 88, noise: 7, houses: 0.9, trees: 0.3, wall: 7, rock: 'rock', turf: 'turf', over: 0.45, ribs: 0.38, ...o0 }, seed = this.seed, C = 4;
      const key = (i, j) => (i + 2048) * 4096 + j + 2048, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const sm = (x, z, s) => {
        const f = (a, b) => hash(a, b, seed + s), i = Math.floor(x), j = Math.floor(z), U = ease(x - i), V = ease(z - j);
        return lerp(lerp(f(i, j), f(i + 1, j), U), lerp(f(i, j + 1), f(i + 1, j + 1), U), V);
      };
      const rc = new Map(), dist = new Map();
      for (const [x, y, z] of this.c.T.roadTiles) { const k = key(Math.floor(x / C), Math.floor(z / C)), e = rc.get(k); e ? (e.lo = Math.min(e.lo, y)) : rc.set(k, { i: Math.floor(x / C), j: Math.floor(z / C), lo: y }); }
      // distance from any road in cells, by a wave; carries the road cell it came from
      const R = Math.ceil((o.depth + 20) / C);
      let ring = [...rc.values()].map((r) => ({ i: r.i, j: r.j, r }));
      for (const q of ring) dist.set(key(q.i, q.j), q.r);
      for (let n = 0; n < R; n++) {
        const nx = [];
        for (const q of ring) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(q.i + a, q.j + b); if (!dist.has(k)) dist.set(k, q.r), nx.push({ i: q.i + a, j: q.j + b, r: q.r }); }
        ring = nx;
      }
      const occ = new Map(), shut = new Set();
      for (const q of this.out) {
        if (!q.g) continue;
        const b = g.wbox(q);
        for (let i = Math.floor((b[0] + 0.3) / C); i <= Math.floor((b[3] - 0.3) / C); i++) for (let j = Math.floor((b[2] + 0.3) / C); j <= Math.floor((b[5] - 0.3) / C); j++) occ.set(key(i, j), Math.max(occ.get(key(i, j)) ?? 0, b[4]));
      }
      // views that stay open: the road ahead, and from the road to a landmark
      const line = (x0, z0, x1, z1, w) => {
        const l = Math.hypot(x1 - x0, z1 - z0);
        for (let t = 0; t <= l; t += 1.5) for (let a = -w; a <= w; a += 2) for (let b = -w; b <= w; b += 2) shut.add(key(Math.floor((x0 + ((x1 - x0) * t) / l + a) / C), Math.floor((z0 + ((z1 - z0) * t) / l + b) / C)));
      };
      for (let i = 0; i < F.length; i += 3) for (let j = i + 6; j < Math.min(F.length, i + 44); j += 6) line(F[i].x, F[i].z, F[j].x, F[j].z, 2.5);
      for (const p of this.put) if (p.mark && !p.goal && !p.vista) {
        const l = this.out.filter((q) => q.pi == p.i && q.g).map(g.wbox);
        if (!l.length) continue;
        const x = l.reduce((s, b) => s + b[0] + b[3], 0) / l.length / 2, z = l.reduce((s, b) => s + b[2] + b[5], 0) / l.length / 2;
        for (let i = Math.max(0, p.a - 60); i <= p.a; i += 6) line(F[i].x, F[i].z, x, z, 6);
      }
      const lid = this.goalLid();
      const cells = new Map(), outer = new Set(), S = F.filter((q, i) => i % 3 == 0);
      for (const [k, r] of dist) {
        if (rc.has(k) || shut.has(k) || occ.has(k)) continue;
        const i = Math.floor(k / 4096) - 2048, j = (k % 4096) - 2048, x = i * C + 2, z = j * C + 2, d = Math.hypot(Math.max(0, Math.abs(r.i - i) - 1), Math.max(0, Math.abs(r.j - j) - 1)) * C;
        if (d < 4) continue;
        const [ni, near] = this.nearest(x, z, null, o.depth + 8);
        if (ni < 0) { outer.add(k); continue; }
        const nq = F[ni], n = (sm(x / 17, z / 17, 1) - 0.5) * 2 * o.noise + (sm(x / 7, z / 7, 2) - 0.5) * 3, t = Math.floor((d - o.start + n) / o.step) + 1;
        if (t < 1) continue;
        const low = Math.min(nq.y, r.lo + Math.max(0, d - 10) * 0.35), base = Math.round(low * (o.sink ? 1 - o.sink * Math.max(0, Math.min(1, (low - 8) / 8)) : 1));
        // open sea stays open: the far shore begins behind it
        if (this.opt.sea) { const p = this.put.find((p) => !p.mark && !p.extra && ni >= p.a && ni <= p.b), sg = (x - nq.x) * -nq.hz + (z - nq.z) * nq.hx >= 0 ? 1 : -1, sea = p && this.side(p, sg)?.land?.filter((l) => l[2] == 'sea').at(-1); if (sea && near < sea[1] + (sg > 0 ? nq.R : nq.L) + 10) continue; }
        const h = Math.min(Math.floor(lid.get(k) ?? 1e9), base + (o.lift ?? 0) + Math.min(t, Math.round(o.tiers + o.far * Math.max(0.12, Math.min(1, (sm(x / 38, z / 38, 9) - 0.28) * 2)))) * o.rise + (o.calm ? 0 : Math.round((sm(x / 11, z / 11, 3) - 0.5) * 2) * 2));
        if (h <= this.groundAt(x, z) + 1) continue;
        cells.set(k, { i, j, x, z, h, d, near, nq, t, far: near > 50, low: lid.has(k) });
      }
      for (let n = 0; n < 3; n++) for (const [k, c] of cells) if (!D4.some(([a, b]) => { const q = cells.get(key(c.i + a, c.j + b)); return q && Math.abs(q.h - c.h) <= 2; })) cells.delete(k);
      // no wall higher than one tier: from its edges the hill goes up step by step
      for (let n = 0; n < 26; n++) {
        let ch = 0;
        for (const c of cells.values()) {
          let m = 1e9;
          for (const [a, b] of D4) { const kk = key(c.i + a, c.j + b), q = cells.get(kk); if (q) m = Math.min(m, q.h); else if (!occ.has(kk) && !outer.has(kk) && dist.has(kk)) m = Math.min(m, Math.max(this.groundAt(c.x + a * 3, c.z + b * 3), 0)); }
          if (m == 1e9) continue;
          const h = Math.min(c.h, m + o.wall - (hash(c.i >> 1, c.j >> 1, 3) < 0.4 ? 2 : 0));
          if (h != c.h) (c.h = h), ch++;
        }
        if (!ch) break;
      }
      // terraces of 2 x 2 for houses take one height
      const houses = [], used = new Set();
      for (const c of [...cells.values()].sort((a, b) => a.near - b.near || hash(a.i, a.j) - hash(b.i, b.j))) {
        if (used.has(key(c.i, c.j)) || c.low || hash(c.i, c.j, seed + 11) > o.houses * (c.near < 44 ? 1 : c.t > 7 ? 0.05 : 0.3)) continue;
        const q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => cells.get(key(c.i + a, c.j + b)));
        if (q.some((v) => !v || v.low || used.has(key(v.i, v.j)) || Math.abs(v.h - c.h) > 3)) continue;
        const cx = (c.i + 1) * C, cz = (c.j + 1) * C, dx = c.nq.x - c.nq.hx * 10 - cx, dz = c.nq.z - c.nq.hz * 10 - cz, f = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1], h = Math.max(...q.map((v) => v.h));
        for (const v of q) (v.h = h), (v.house = 1);
        for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) if ((a >= 0 && a < 2 && b >= 0 && b < 2) || (f[0] ? a == (f[0] > 0 ? 2 : -1) : b == (f[1] > 0 ? 2 : -1))) used.add(key(c.i + a, c.j + b));
        houses.push({ cx, cz, h, f, c });
      }
      const put = (id, rot, axis, x, y, z, role, no) => { const q = { id, x, y, z, rot, axis, color: g.colourOf(pal, role, id), role, w: 'hill', hill: true }; if (no) q.g = no; this.out.push(q); return q; };
      const seesFace = (x, z, nx, nz) => S.some((q) => (q.x - x) * nx + (q.z - z) * nz > 0 && Math.hypot(q.x - x, q.z - z) < 130);
      for (const [k, c] of cells) {
        const H0 = c.h, rk = o.turf == 'turf' && c.t > o.tiers + 2 + Math.round(sm(c.x / 9, c.z / 9, 14) * 2) ? 'turf' : o.rock;
        put(BLOCK, 0, 0, c.x, H0 - 1, c.z, o.turf);
        for (const [a, b] of D4) {
          const m = cells.get(key(c.i + a, c.j + b)), ok = occ.get(key(c.i + a, c.j + b));
          let lo = m ? m.h : Math.min(...[-1, 1].map((s) => this.groundAt(c.x + a * 3 + b * s, c.z + b * 3 + a * s)));
          if (lo >= H0 - 1 || !seesFace(c.x + a * 2, c.z + b * 2, a, b)) continue;
          const hh = hash(a ? c.i : c.i >> 1, a ? c.j >> 1 : c.j, seed + 4 + a + 3 * b), free = !m || m.h <= H0 - 3, outw = free && !ok && c.d > 5 ? (hh < o.over ? 1 : 0) : 0;
          for (let y = H0 - 1, n = 0; y > lo; y -= 4, n++) {
            const o1 = (outw && n % 2 == 0) || (outw && hh < 0.2) ? 1 : 0, x = c.x + a * (1 + o1), z = c.z + b * (1 + o1);
            if (a) put(BLOCK, 0, a > 0 ? 2 : 3, x, y - 2, c.z, rk);
            else put(BLOCK, 0, b > 0 ? 4 : 5, c.x, y - 2, z, rk);
          }
          const span = H0 - lo;
          if (free && !ok && c.d > 5 && span >= 3 && (!c.far || hh > 0.55)) {
            if (hh > 0.3) put(BLOCK, 0, 0, c.x + a, H0 - 1, c.z + b, o.turf); // the turf hangs over
            if (span >= 5 && hash(c.i, c.j, seed + (a + 2 * b) * 9) < (o.shelf ?? 0.4)) {
              const u = lo + 2 + Math.floor(hh * (span - 4));
              put(BLOCK, 0, 0, c.x + a * 2, u, c.z + b * 2, o.rock);
              if (hh < 0.6) put(BLOCK, 0, 0, c.x + a * 2, u - 1, c.z + b * 2, o.rock);
              if (hh > 0.4) put(g.BUSH, 0, 0, c.x + a * 3, u + 1, c.z + b * 3, 'leaf');
            }
            if (span >= 7 && (span >= 8 || lo > 0) && hh > 1 - o.ribs) a ? put(g.UP, 3, a > 0 ? 2 : 3, c.x + a * 2, lo + 6 - (span < 8 ? 1 : 0), c.z, o.rock) : put(g.UP, b > 0 ? 0 : 2, b > 0 ? 4 : 5, c.x, lo + 6 - (span < 8 ? 1 : 0), c.z + b * 2, o.rock);
          }
        }
        if (!c.house && !c.low) {
          const r = hash(c.i, c.j, seed + 21), grove = sm(c.x / 13, c.z / 13, 6);
          if (r < o.trees * (c.t > 6 ? 2.2 : grove > 0.5 ? 1.5 : 0.6)) {
            const id = o.plants ? g.byName(o.plants[Math.floor(hash(c.i, c.j, 5) * o.plants.length)]) : hash(c.i, c.j, 5) < 0.4 ? g.TALL : hash(c.i, c.j, 6) < 0.6 ? g.BIG : g.BUSH, jx = Math.round((hash(c.i, c.j, 7) - 0.5) * 2), jz = Math.round((hash(c.i, c.j, 8) - 0.5) * 2);
            put(id, Math.floor(r * 37) % 4, 0, c.x + jx, H0, c.z + jz, 'leaf');
            if (id == g.TALL && r < o.trees * 0.4) put(g.TALL, 1, 0, c.x - jx - (jx ? 0 : 1), H0, c.z - jz + (jx ? 0 : 1), 'leaf');
          }
        }
      }
      this.houseRow(houses, o, put);
    }
    // Few large quiet masses instead of many small steps: long cliffs with one cap line, whole slopes of turf or scree between them, woods in groups and
    // houses in rows on the edge of a terrace. bands: [tiles from any road, height of its cliff, steps of slope behind it (2 layers on 4 tiles each)].
    massif(o0) {
      const { g, F, pal } = this, o = { bands: [[10, 8, 3], [38, 9, 4], [66, 9, 5]], depth: 88, noise: 8, houses: 0.85, trees: 0.8, rock: 'rock', turf: 'turf', ...o0 }, seed = this.seed, C = 4;
      const key = (i, j) => (i + 2048) * 4096 + j + 2048, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], RAMP = g.byName('BlockSlopedUp'), OUTER = g.byName('BlockSlopedUpOuterCorner'), INNER = g.byName('BlockSlopedUpInnerCorner');
      const sm = (x, z, s) => {
        const f = (a, b) => hash(a, b, seed + s), i = Math.floor(x), j = Math.floor(z), U = ease(x - i), V = ease(z - j);
        return lerp(lerp(f(i, j), f(i + 1, j), U), lerp(f(i, j + 1), f(i + 1, j + 1), U), V);
      };
      const rc = new Map(), dist = new Map();
      for (const [x, y, z] of this.c.T.roadTiles) { const k = key(Math.floor(x / C), Math.floor(z / C)), e = rc.get(k); e ? (e.lo = Math.min(e.lo, y)) : rc.set(k, { i: Math.floor(x / C), j: Math.floor(z / C), lo: y }); }
      let ring = [...rc.values()].map((r) => ({ i: r.i, j: r.j, r }));
      for (const q of ring) dist.set(key(q.i, q.j), q.r);
      for (let n = 0, R = Math.ceil((o.depth + 20) / C); n < R; n++) {
        const nx = [];
        for (const q of ring) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(q.i + a, q.j + b); if (!dist.has(k)) dist.set(k, q.r), nx.push({ i: q.i + a, j: q.j + b, r: q.r }); }
        ring = nx;
      }
      const occ = new Map(), shut = new Set();
      for (const q of this.out) {
        if (!q.g) continue;
        const b = g.wbox(q);
        for (let i = Math.floor((b[0] + 0.3) / C); i <= Math.floor((b[3] - 0.3) / C); i++) for (let j = Math.floor((b[2] + 0.3) / C); j <= Math.floor((b[5] - 0.3) / C); j++) occ.set(key(i, j), Math.max(occ.get(key(i, j)) ?? 0, b[4]));
      }
      // views that stay open: the road ahead, and from the road to a landmark
      const line = (x0, z0, x1, z1, w) => {
        const l = Math.hypot(x1 - x0, z1 - z0);
        for (let t = 0; t <= l; t += 1.5) for (let a = -w; a <= w; a += 2) for (let b = -w; b <= w; b += 2) shut.add(key(Math.floor((x0 + ((x1 - x0) * t) / l + a) / C), Math.floor((z0 + ((z1 - z0) * t) / l + b) / C)));
      };
      for (let i = 0; i < F.length; i += 3) for (let j = i + 6; j < Math.min(F.length, i + 44); j += 6) line(F[i].x, F[i].z, F[j].x, F[j].z, 2.5);
      for (const p of this.put) if (p.mark && !p.goal && !p.vista) {
        const l = this.out.filter((q) => q.pi == p.i && q.g).map(g.wbox);
        if (!l.length) continue;
        const x = l.reduce((s, b) => s + b[0] + b[3], 0) / l.length / 2, z = l.reduce((s, b) => s + b[2] + b[5], 0) / l.length / 2;
        for (let i = Math.max(0, p.a - 60); i <= p.a; i += 6) line(F[i].x, F[i].z, x, z, 6);
      }
      const lid = this.goalLid(), cells = new Map(), S = F.filter((q, i) => i % 3 == 0), first = Math.min(...o.bands.map((b) => b[0]));
      const gapOf = (r, i, j) => Math.hypot(Math.max(0, Math.abs(r.i - i) - 1), Math.max(0, Math.abs(r.j - j) - 1)) * C;
      // squares of 8 x 8 decide, so no face is shorter than two blocks
      const squares = new Map();
      // far off squares of 24 x 24, in between of 16 x 16: few large forms with quiet faces
      const square = (i, j) => {
        for (const [m, far] of [[6, 46], [4, 20]]) { const q = squareOf(i, j, m); if (q.d >= far) return q.q; }
        return squareOf(i, j, 2).q;
      };
      const squareOf = (i, j, m) => {
        const a = Math.floor(i / m), b = Math.floor(j / m), k = key(a, b) * 8 + m;
        let w = squares.get(k), q;
        if (w) return w;
        let d = 1e9, lo = 1e9;
        for (let u = 0; u < m; u++) for (let v = 0; v < m; v++) { const r = dist.get(key(a * m + u, b * m + v)); if (r) (d = Math.min(d, gapOf(r, a * m + u, b * m + v))), (lo = Math.min(lo, r.lo)); }
        const x = (a + 0.5) * m * C, z = (b + 0.5) * m * C, [ni] = this.nearest(x, z, null, o.depth + 8);
        q = null;
        // calm ground between few groups: whole stretches behind the first rows stay the open floor
        const bare = d >= 8 && sm(x / 60, z / 60, 19) < (o.bare ?? 0.5);
        if (ni >= 0 && d < 1e8 && !bare) {
          const nq = F[ni], t = d + (sm(x / 34, z / 34, 1) - 0.5) * 2 * o.noise, open = sm(x / 46, z / 46, 9), low = Math.min(nq.y, lo + Math.max(0, d - 10) * 0.35);
          let n = 0;
          while (n < o.bands.length && t >= o.bands[n][0] + (n ? Math.max(0, 0.46 - open) * 160 : 0)) n++; // a third of the ring stays low: sky, sea
          if (n) {
            let up = 0;
            for (let m = 0; m < n; m++) up += o.bands[m][1] + (m ? o.bands[m - 1][2] * 2 : 0);
            q = { n, nq, top: Math.round((low * (o.sink ? 1 - o.sink * Math.max(0, Math.min(1, (low - 8) / 8)) : 1)) / 6) * 6 + (o.lift ?? 0) + up };
          }
        }
        squares.set(k, (w = { q, d }));
        return w;
      };
      for (const [k, r] of dist) {
        if (rc.has(k) || shut.has(k) || occ.has(k)) continue;
        const i = Math.floor(k / 4096) - 2048, j = (k % 4096) - 2048, x = i * C + 2, z = j * C + 2, d = gapOf(r, i, j);
        if (d < 4 || d > o.depth) continue;
        const s = square(i, j);
        if (!s) continue;
        const { nq } = s;
        if (this.opt.sea) { const [ni, near] = this.nearest(x, z, null, o.depth + 8), p = this.put.find((p) => !p.mark && !p.extra && ni >= p.a && ni <= p.b), sg = (x - nq.x) * -nq.hz + (z - nq.z) * nq.hx >= 0 ? 1 : -1, sea = p && this.side(p, sg)?.land?.filter((l) => l[2] == 'sea').at(-1); if (sea && near < sea[1] + (sg > 0 ? nq.R : nq.L) + 10) continue; }
        const L = lid.get(k), P = Math.min(s.top, L == null ? 1e9 : Math.floor(L / 3) * 3);
        if (P <= this.groundAt(x, z) + 2) continue;
        // another rock from place to place: whole stretches of the drive have their own colour
        const other = o.rock2 && sm(Math.floor(i / 12) * 0.9, Math.floor(j / 12) * 0.9, 41) > 0.56;
        cells.set(k, { i, j, x, z, P, n: s.n, d, nq, low: L != null, rock: other ? o.rock2 : o.rock, turf: other ? o.turf2 ?? o.turf : o.turf, foot: other ? null : o.foot });
      }
      // nothing narrower than two blocks
      const at = (i, j) => cells.get(key(i, j));
      for (let n = 0; n < 4; n++) {
        const gone = [];
        for (const [k, c] of cells) if (![[-1, -1], [0, -1], [-1, 0], [0, 0]].some(([a, b]) => at(c.i + a, c.j + b) && at(c.i + a + 1, c.j + b) && at(c.i + a, c.j + b + 1) && at(c.i + a + 1, c.j + b + 1))) gone.push(k);
        for (const k of gone) cells.delete(k);
        if (!gone.length) break;
      }
      // no loose crumbs: a piece of hill for itself is a large one
      const met = new Set();
      for (const k0 of [...cells.keys()]) {
        if (met.has(k0)) continue;
        const l = [k0];
        met.add(k0);
        for (let n = 0; n < l.length; n++) { const c = cells.get(l[n]); for (const [a, b] of D4) { const k = key(c.i + a, c.j + b); if (cells.has(k) && !met.has(k)) met.add(k), l.push(k); } }
        if (l.length < 50) for (const k of l) cells.delete(k);
      }
      // heights of the corners: from the edge of a terrace the slope climbs as far as its steps go
      const town = (x, z) => sm(x / 40, z / 40, 15), vk = (i, j, P) => key(i, j) * 512 + P + 64, vd = new Map();
      let wave = [];
      for (const c of cells.values()) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const k = vk(c.i + u, c.j + v, c.P);
        if (vd.has(k)) continue;
        let edge = c.low;
        for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const q = at(c.i + u + a, c.j + v + b); if (!q || q.P < c.P || q.low) edge = true; }
        if (edge) vd.set(k, 0), wave.push([c.i + u, c.j + v, c.P]);
      }
      for (let n = 1; n < 9 && wave.length; n++) {
        const nx = [];
        for (const [i, j, P] of wave) for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (at(i + a, j + b)?.P == P) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = vk(i + a + u, j + b + v, P); if (!vd.has(k)) vd.set(k, n), nx.push([i + a + u, j + b + v, P]); }
        wave = nx;
      }
      const steps = (i, j, c) => { const m = o.bands[c.n - 1][2], t = o.houses ? town(i * C, j * C) : 0.3; return Math.min(vd.get(vk(i, j, c.P)) ?? 9, Math.max(0, Math.round(m * Math.min(1, (0.58 - t) * 5)))); };
      const V = [[0, 0], [1, 0], [1, 1], [0, 1]];
      // the ramps by the heights of their corners (x0z0 x1z0 x1z1 x0z1)
      const RAMPS = (this.ramps ??= (() => {
        const m = new Map();
        for (const id of [RAMP, OUTER, INNER]) for (let rot = 0; rot < 4; rot++) {
          const v = g.local({ id, rot, axis: 0 }).v, h = V.map(([a, b]) => { let t = 0; for (let q = 0; q < v.length; q += 3) if (Math.abs(v[q] - (a * 4 - 2)) < 0.1 && Math.abs(v[q + 2] - (b * 4 - 2)) < 0.1) t = Math.max(t, v[q + 1]); return t > 1 ? 1 : 0; });
          m.set(h.join(''), [id, rot]);
        }
        return m;
      })());
      for (const c of cells.values()) {
        const h = V.map(([a, b]) => steps(c.i + a, c.j + b, c)), m = Math.min(...h);
        c.h = c.P + m * 2;
        c.v = h.map((v) => v - m);
        c.ramp = RAMPS.get(c.v.join(''));
        if (!c.ramp) c.v = [0, 0, 0, 0];
      }
      // rows of houses on the edge of a terrace: 2 x 2 blocks, looking down at the road
      const houses = [], used = new Set();
      for (const c of [...cells.values()].sort((a, b) => a.d - b.d || hash(a.i, a.j) - hash(b.i, b.j))) {
        if (!o.houses || used.has(key(c.i, c.j)) || c.low || c.ramp || town(c.x, c.z) < 0.56 || hash(c.i, c.j, seed + 11) > o.houses) continue;
        const q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => at(c.i + a, c.j + b));
        if (q.some((v) => !v || v.low || v.ramp || used.has(key(v.i, v.j)) || v.h != c.h)) continue;
        const cx = (c.i + 1) * C, cz = (c.j + 1) * C, dx = c.nq.x - c.nq.hx * 10 - cx, dz = c.nq.z - c.nq.hz * 10 - cz, f = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1];
        const front = [0, 1].map((n) => at(c.i + (f[0] ? (f[0] > 0 ? 2 : -1) : n), c.j + (f[1] ? (f[1] > 0 ? 2 : -1) : n)));
        if (front.some((v) => v && v.h >= c.h)) continue; // only the first row is seen
        for (const v of q) v.house = 1;
        for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) if (a >= 0 && a < 2 && b >= 0 && b < 2) used.add(key(c.i + a, c.j + b));
        houses.push({ cx, cz, h: c.h, f, c });
      }
      const put = (id, rot, axis, x, y, z, role, no) => { const q = { id, x, y, z, rot, axis, color: g.colourOf(pal, role, id), role, w: 'hill', hill: true }; if (no) q.g = no; this.out.push(q); return q; };
      const seesFace = (x, z, nx, nz) => S.some((q) => (q.x - x) * nx + (q.z - z) * nz > 0 && Math.hypot(q.x - x, q.z - z) < 130);
      const side = (c, a, b) => (a > 0 ? [1, 2] : a < 0 ? [0, 3] : b > 0 ? [2, 3] : [0, 1]).map((n) => c.h + c.v[n] * 2);
      for (const c of cells.values()) {
        if (c.ramp) put(c.ramp[0], c.ramp[1], 0, c.x, c.h, c.z, c.turf);
        if (!c.ramp || (c.i + c.j) % 2 == 0) put(BLOCK, 0, 0, c.x, c.h - 1, c.z, c.turf);
        for (const [a, b] of D4) {
          const m = at(c.i + a, c.j + b), kk = key(c.i + a, c.j + b), ok = occ.has(kk), lo = m ? Math.min(...side(m, -a, -b)) : Math.min(...[-1, 1].map((s) => this.groundAt(c.x + a * 3 + b * s, c.z + b * 3 + a * s))), hi = c.h;
          if (lo >= hi - 1 + (c.ramp ? 1 : 0) || !seesFace(c.x + a * 2, c.z + b * 2, a, b)) continue;
          const run = a ? c.j >> 2 : c.i >> 2, line = a ? c.i : c.j, way = a + 3 * b, hh = hash(run, line >> 1, seed + 4 + way), span = hi - lo, free = !m && !ok && c.d > 5 && !rc.has(kk) ? 1 : m && m.h <= hi - 3 ? 1 : 0;
          const X = (n) => c.x + a * n, Z = (n) => c.z + b * n, wall = (n, y, role) => (y < 0 ? 0 : a ? put(BLOCK, 0, a > 0 ? 2 : 3, X(n), y, c.z, role) : put(BLOCK, 0, b > 0 ? 4 : 5, c.x, y, Z(n), role));
          // the upper half of a long piece stands a tile forward, another piece runs out at its foot
          const bold = free && span >= 7 && hh < 0.4 ? 1 : 0;
          for (let y = hi, n = 0; y > lo; y -= 4, n++) wall(1 + (bold && y - lo > span * 0.45 ? 1 : 0), y - 2, c.foot && c.n == 1 && y - lo <= 4 ? c.foot : c.rock);
          if (free && span >= 3) put(BLOCK, 0, 0, X(1 + bold), hi - 1, Z(1 + bold), c.turf); // one cap line, a tile over the face
          // a high face has ledges, now and then with bushes on them: never one blank sheet
          const over = (occ.get(kk) ?? 0) + 2, wide = !m && c.d > 5 && !rc.has(kk);
          if (!free && wide && span >= 3 && hi - 2 > over) put(BLOCK, 0, 0, X(1), hi - 1, Z(1), c.turf);
          if ((free || wide) && span >= 14) for (let n = 0, y = lo + Math.round(Math.min(span, 26) * (0.4 + 0.1 * Math.floor(hh * 3))); y < hi - 5; y += 14 + Math.floor(hash(run, n, seed + 53 + way) * 3) * 3, n++) {
            if (y - 2 < over || hash(run + n * 7, line >> 1, seed + 51 + way) > 0.45) continue;
            put(BLOCK, 0, 0, X(1 + bold), y - 1, Z(1 + bold), o.ledge ?? c.rock);
            if (hash(c.i, c.j, seed + 52 + n) < 0.3) put(o.plants ? g.byName(o.plants[0]) : g.byName('SceneryBushBig'), c.i & 3, 0, X(2 + bold), y, Z(2 + bold), 'leaf');
          }
          if (free && span >= 7 && hh > 1 - (o.ribs ?? 0.35)) { const u = lo + 6 - (span < 8 ? 1 : 0); a ? put(g.UP, 3, a > 0 ? 2 : 3, X(2), u, c.z, c.rock) : put(g.UP, b > 0 ? 0 : 2, b > 0 ? 4 : 5, c.x, u, Z(2), c.rock); }
        }
        if (c.house || c.low) continue;
        // woods in groups, the slopes between them stay open
        const r = hash(c.i, c.j, seed + 21), grove = sm(c.x / 15, c.z / 15, 6);
        if (r < o.trees * (grove > 0.62 ? 1 : grove > 0.55 ? 0.35 : 0.015)) {
          const id = o.plants ? g.byName(o.plants[Math.floor(hash(c.i, c.j, 5) * o.plants.length)]) : hash(c.i, c.j, 5) < 0.35 ? g.TALL : g.BIG, jx = Math.round((hash(c.i, c.j, 7) - 0.5) * 2), jz = Math.round((hash(c.i, c.j, 8) - 0.5) * 2);
          put(id, Math.floor(r * 37) % 4, 0, c.x + (c.ramp ? 0 : jx), c.h + (c.ramp ? (c.v.reduce((s, v) => s + v) > 1 ? 1 : 0) : 0), c.z + (c.ramp ? 0 : jz), 'leaf');
        }
      }
      this.houseRow(houses, o, put);
    }
    // the houses: written with their front at -4 out, turned to look down
    houseRow(houses, o, put) {
      const { g } = this, crown = new Set();
      for (const q of [...houses].sort((a, b) => b.h - a.h || (a.c.near ?? a.c.d) - (b.c.near ?? b.c.d))) {
        if (crown.size >= (o.keeps ?? 2)) break;
        if ((q.c.near ?? q.c.d) >= 18 && ![...crown].some((k) => Math.hypot(k.cx - q.cx, k.cz - q.cz) < 60)) crown.add(q);
      }
      const heights = [8, 8, 12, 12, 12, 16], far = this.W.far ?? (o.houses ? this.g.D.worlds.oldtown?.far : null) ?? [];
      for (const q of houses) {
        const want = Math.min(heights[Math.floor(hash(q.c.i, q.c.j, 33) * 6)], o.maxh ?? 20), wall = hash(q.c.i, q.c.j, 32) < 0.5 ? 0 : far.length / 2, set = far.slice(wall, wall + far.length / 2).filter((f) => f.h == want), one = crown.has(q) ? this.W.keep : set[Math.floor(hash(q.c.i, q.c.j, 31) * set.length)]?.put;
        if (!one) continue;
        const no = ++this.bayNo, turn = [0, 1, 2, 3].find((k) => { const [x, z] = [-Math.round(Math.cos((k * Math.PI) / 2)), Math.round(Math.sin((k * Math.PI) / 2))]; return x == q.f[0] && z == q.f[1]; }), co = Math.round(Math.cos((turn * Math.PI) / 2)), si = Math.round(Math.sin((turn * Math.PI) / 2));
        for (const p of g.list(one)) {
          const lx = p.o, lz = -p.a, [rot, axis] = g.turned(p.rot, p.axis, turn);
          put(p.id, rot, axis, Math.round(q.cx + lx * co + lz * si), q.h + p.u, Math.round(q.cz - lx * si + lz * co), p.role, no).w = 'hill:house';
        }
      }
    }
    // ==== yards ======================================================================================================
    // The flat ground beside and between the roads, where no scene stands: fields of vines, orchards, lawns behind a low wall, as people who live there would use it.
    // First its colour (before the land is laid), then what stands on it.
    yards() {
      this.zones();
      const kinds = this.W.yard, { g } = this, H = this.H, T = this.c.T, near = new Map(), occ = new Map();
      this.plots = [];
      if (!kinds || this.bareYard) return;
      let ring = [];
      for (const [x, , z] of T.roadTiles) { const k = this.cell(x >> 1, z >> 1); if (!near.has(k)) near.set(k, 0), ring.push(k); }
      for (let n = 1; n < 12; n++) {
        const nx = [];
        for (const k of ring) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = k + a * 8192 + b; if (!near.has(q)) near.set(q, n), nx.push(q); }
        ring = nx;
      }
      for (const q of this.out) {
        if (!q.g) continue;
        const b = g.wbox(q);
        for (let x = Math.floor((b[0] - 0.9) / 2); x <= Math.floor((b[3] + 0.9) / 2); x++) for (let z = Math.floor((b[2] - 0.9) / 2); z <= Math.floor((b[5] + 0.9) / 2); z++) { const k = this.cell(x, z), o = occ.get(k); o ? ((o[0] = Math.min(o[0], b[1])), (o[1] = Math.max(o[1], b[4]))) : occ.set(k, [b[1], b[4]]); }
      }
      const hOf = (k) => { const c = H.get(k); return c ? (c.road || c.hollow || c.arcade || /water|dark/.test(c.top) ? -1 : c.h) : 0; }, lid = this.goalLid();
      const ok = new Map();
      for (const [k, n] of near) {
        if (n < 2 || n > 11) continue;
        const h = hOf(k), o = occ.get(k);
        if (h < 0 || (o && o[1] > h + 0.1)) continue;
        let flat = true;
        for (let a = -1; a <= 1 && flat; a++) for (let b = -1; b <= 1; b++) { const q = k + a * 8192 + b; if (near.get(q) !== 0 && hOf(q) >= 0 && hOf(q) != h) flat = false; }
        if (flat) ok.set(k, h);
      }
      // squares of 4 x 4 only
      for (const [k, h] of [...ok]) { let w = false; for (const a of [-8192, 0]) for (const b of [-1, 0]) if ([0, 1, 8192, 8193].every((d) => ok.get(k + a + b + d) === h)) w = true; if (!w) ok.set(k, -5); }
      const seen = new Set();
      for (const [k0, h] of ok) {
        if (h < 0 || seen.has(k0)) continue;
        const st = [k0], l = [];
        seen.add(k0);
        while (st.length) { const k = st.pop(); l.push(k); for (const d of [1, -1, 8192, -8192]) if (ok.get(k + d) === h && !seen.has(k + d)) seen.add(k + d), st.push(k + d); }
        if (l.length < 14) continue;
        const xs = l.map((k) => Math.floor(k / 8192) - 4096), zs = l.map((k) => (k % 8192) - 4096), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
        // a long strip is several plots, each about 32 tiles long
        for (let i = 0; i < l.length; i++) {
          const px = Math.floor((xs[i] - x0) / 18), pz = Math.floor((zs[i] - z0) / 18), key = px + ',' + pz;
          (l.by ??= new Map()).get(key)?.push(i) ?? l.by.set(key, [i]);
        }
        const n0 = Math.floor(hash(x0, z0, this.seed + 61) * kinds.length);
        let no = 0;
        for (const [key, is] of l.by) {
          if (is.length < 6) continue;
          const [px, pz] = key.split(',').map(Number), set = new Set(is.map((i) => l[i])), kind = kinds[(n0 + px + 2 * pz) % kinds.length];
          this.plots.push({ set, h, kind, wide: x1 - x0 > z1 - z0, no: no++ });
          if (kind.top && h > 0) for (const k of set) if (near.get(k) >= 2) H.get(k).top = kind.top;
        }
      }
      this.yardNear = near;
    }
    // The strip beside the road changes its ground every 30 tiles or so: pavement, bare earth, grass. near: the first two tiles and what lies under the road, far: behind it.
    zones() {
      const Z = this.W.verge, H = this.H, F = this.F, STEP = 30;
      if (!Z) return;
      const n = Math.ceil(F.at(-1).s / STEP) + 1, pick = [];
      for (let i = 0; i < n; i++) { let j = Math.floor(hash(i, 5, this.seed + 91) * Z.length); if (pick.length && Z[j] == pick.at(-1)) j = (j + 1) % Z.length; pick.push(Z[j]); }
      const road = [], from = /^(ground|under|stone)$/;
      for (const [k, c] of H) if (c.road) road.push(k);
      const at = new Map();
      for (const k of road) { let s = H.get(k).s; if (s == null) for (let r = 1; r < 4 && s == null; r++) for (let a = -r; a <= r && s == null; a++) for (let b = -r; b <= r; b++) { const q = H.get(k + a * 8192 + b); if (q && !q.road && q.s != null) { s = q.s; break; } } if (s != null) at.set(k, s); }
      const beside = new Set();
      for (const k of road) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = H.get(k + a * 8192 + b); if (q && !q.road) beside.add(k + a * 8192 + b); }
      let changed = 0;
      for (const [k, c] of H) {
        const s = c.road ? at.get(k) : c.s;
        if (s == null || c.gorge || !from.test(c.top) || c.hollow || c.arcade || !(c.h > 0)) continue;
        const z = pick[Math.floor(s / STEP)], near = c.road || beside.has(k);
        if (!z || (!near && c.top == 'stone')) continue;
        const r = near ? z[0] : z[1];
        if (r && r != c.top) (c.top = r), changed++;
      }
      this.stat = { ...(this.stat ?? {}), zoned: changed };
    }
    yardThings() {
      if (!this.plots?.length && !this.W.vergeThings) return;
      const { g, pal } = this, G = this.grid(), near = this.yardNear, F = this.F, SHORT = g.byName('PillarShort');
      let count = 0;
      const full = (b) => { for (let x = b[0] + 0.1; x < b[3]; x += 1.9) for (let z = b[2] + 0.1; z < b[5]; z += 1.9) for (const { b: q } of G.at(x, z)) if (q[0] < b[3] - 0.05 && q[3] > b[0] + 0.05 && q[2] < b[5] - 0.05 && q[5] > b[2] + 0.05 && q[4] > b[1] + 0.1 && q[1] < b[4] - 0.05) return true; return false; };
      const put = (id, rot, axis, x, y, z, role) => {
        const p = { id, rot, axis, x, y, z, role, color: g.colourOf(pal, role, id), w: 'yard', trim: true };
        if (this.free.hit(p) || full(g.wbox(p))) return false;
        this.out.push(p), G.add(p), count++;
        return true;
      };
      for (const { set, h, kind, wide, no } of this.plots) {
        const at = (x, z) => set.has(this.cell(Math.floor(x / 2), Math.floor(z / 2))), xs = [], zs = [];
        for (const k of set) xs.push(Math.floor(k / 8192) - 4096), zs.push((k % 8192) - 4096);
        const x0 = Math.min(...xs) * 2, x1 = Math.max(...xs) * 2 + 2, z0 = Math.min(...zs) * 2, z1 = Math.max(...zs) * 2 + 2, J = (a, b) => hash(a, b, this.seed + 71);
        const free = (x, z, r) => at(x - r, z - r) && at(x + r - 0.1, z - r) && at(x - r, z + r - 0.1) && at(x + r - 0.1, z + r - 0.1), dn = (x, z) => near.get(this.cell(Math.floor(x / 2), Math.floor(z / 2))) ?? 9;
        // a wall one layer high where the plot meets the road's verge
        if (kind.wall) for (const [ax, s] of [[0, 0], [0, 1], [1, 0], [1, 1]]) for (let u = ax ? z0 : x0; u < (ax ? z1 : x1); u += 2) {
          let run = 0;
          const [a0, a1] = ax ? [x0, x1] : [z0, z1], P = (a) => (ax ? [a + 0.5, u + (s ? 1.5 : 0.5)] : [u + (s ? 1.5 : 0.5), a + 0.5]), Q = (a) => (ax ? [a + 0.5, u + (s ? 2.5 : -0.5)] : [u + (s ? 2.5 : -0.5), a + 0.5]);
          const lay = (e) => {
            if (run < 8) return;
            for (let a = e - run, n = 0; a + 4 <= e; a += 4, n++) { const c = s ? u + 2 : u; if (J(a >> 3, u + ax) < 0.86) ax ? put(BRIDGE, 1, 0, a + 2, h, c, kind.wall) : put(BRIDGE, 0, 0, c, h, a + 2, kind.wall); }
          };
          for (let a = a0; a <= a1; a++) { const p = P(a), q = Q(a); if (a < a1 && at(...p) && !at(...q) && dn(...q) <= 3 && dn(...q) > 0) run++; else lay(a), (run = 0); }
        }
        if (kind.rows) {
          const { pitch, role } = kind.rows;
          for (let v = (wide ? z0 : x0) + 2; v < (wide ? z1 : x1) - 1; v += pitch) for (let u = (wide ? x0 : z0) + 1; u + 4 <= (wide ? x1 : z1); u += 4) {
            const ok = [0.5, 2, 3.5].every((d) => (wide ? at(u + d, v) : at(v, u + d)));
            if (ok) wide ? put(BRIDGE, 1, 0, u + 2, h, v, role) : put(BRIDGE, 0, 0, v, h, u + 2, role);
          }
        }
        if (kind.trees) {
          const { pitch, names, r = 2, grid } = kind.trees;
          for (let x = Math.ceil(x0 / pitch) * pitch; x < x1; x += pitch) for (let z = Math.ceil(z0 / pitch) * pitch; z < z1; z += pitch) {
            const j = J(x, z), a = grid ? x : x + Math.round((j - 0.5) * pitch * 0.7), b = grid ? z : z + Math.round((J(z, x) - 0.5) * pitch * 0.7);
            if (!free(a, b, r) || J(a, b + 9) > (kind.trees.odds ?? 0.9)) continue;
            put(g.byName(names[Math.floor(J(b, a) * names.length)]), Math.floor(j * 4), 0, a, h, b, kind.trees.role ?? 'leaf');
          }
        }
        // one group in the middle
        if (kind.heart && set.size >= 30) {
          let best = null;
          for (const k of set) { const x = (Math.floor(k / 8192) - 4096) * 2, z = ((k % 8192) - 4096) * 2; if (free(x, z, 5)) { const d = Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2); if (!best || d < best[0]) best = [d, x, z]; } }
          if (best) for (const [id, rot, axis, dx, dy, dz, role] of kind.heart) put(typeof id == 'string' ? g.byName(id) : id, rot, axis, best[1] + dx, h + dy, best[2] + dz, role);
        }
      }
      // single things along the strip, never closer than thirteen tiles to each other
      const VT = this.W.vergeThings, yes = [];
      if (VT && near) {
        const cand = [];
        for (const [k, n] of near) if (n >= 2 && n <= 4) cand.push([hash(k >> 13, k & 8191, this.seed + 81), k]);
        cand.sort((a, b) => a[0] - b[0]);
        const hOf = (k) => { const c = this.H.get(k); return c ? (c.hollow || c.arcade || /water|dark/.test(c.top) ? -1 : c.h) : -1; };
        for (const [j, k] of cand) {
          const h = hOf(k), x = (Math.floor(k / 8192) - 4096) * 2 + 1, z = ((k % 8192) - 4096) * 2 + 1;
          if (h < 0 || yes.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - z) < 13)) continue;
          let flat = true;
          for (const d of [1, -1, 8192, -8192]) if (hOf(k + d) != h) flat = false;
          if (!flat) continue;
          const t = VT[Math.floor(j * 7919) % VT.length], n0 = this.out.length;
          let all = true;
          for (const [id, rot, axis, dx, dy, dz, role] of t) if (!put(typeof id == 'string' ? g.byName(id) : id, rot, axis, x + dx, h + dy, z + dz, role)) { all = false; break; }
          all ? yes.push([x, z]) : (this.out.length = n0);
        }
      }
      this.stat = { ...(this.stat ?? {}), yard: count, verge: yes.length };
    }
    // Paved floor from the kerb outward, only where the bare floor lies beside a road on the floor.
    pave() {
      const { g, F } = this, cells = new Map(), occ = new Set(), id = BRIDGE;
      for (const q of this.out) {
        if (q.id >= 1000 || /^Pillar|Quarter/.test(g.nameOf(q.id))) continue;
        const b = g.wbox(q);
        if (b[1] > 0.3 || b[4] < 0.05) continue;
        for (let x = Math.floor(b[0] + 0.3); x < b[3] - 0.3; x++) for (let z = Math.floor(b[2] + 0.3); z < b[5] - 0.3; z++) occ.add(K2(x, z));
      }
      for (const p of this.put) {
        const w = p.sc.pave;
        if (!w) continue;
        for (let i = p.a; i <= p.b; i++) {
          const q = F[i], R = Math.ceil(w + Math.max(q.L, q.R));
          for (let x = Math.floor(q.x) - R; x <= q.x + R; x++) for (let z = Math.floor(q.z) - R; z <= q.z + R; z++) {
            const k = K2(x, z);
            if (cells.has(k) || Math.abs((x + 0.5 - q.x) * q.hx + (z + 0.5 - q.z) * q.hz) > 1.5 || occ.has(k) || this.groundAt(x, z) > 0) continue;
            const r = this.c.T.roadCols.get(k);
            if (r && r[0] < 1.6) continue;
            cells.set(k, { x, z, pi: p.i, n: p.name });
          }
        }
      }
      const todo = new Set(cells.keys());
      for (const c of cells.values()) {
        const k = K2(c.x, c.z);
        if (!todo.has(k)) continue;
        let best = null;
        for (const ax of [0, 1]) for (let o = -3; o <= 0; o++) {
          let n = 0, ok = true;
          for (let j = 0; j < 4 && ok; j++) { const kk = ax ? K2(c.x + o + j, c.z) : K2(c.x, c.z + o + j); if (!cells.has(kk)) ok = false; else if (todo.has(kk)) n++; }
          if (ok && (!best || n > best.n)) best = { n, ax, o };
        }
        if (!best) { todo.delete(k); continue; }
        const { ax, o } = best;
        for (let j = 0; j < 4; j++) todo.delete(ax ? K2(c.x + o + j, c.z) : K2(c.x, c.z + o + j));
        const p = { id, y: 0, ...(ax ? { x: c.x + o + 2, z: c.z, rot: 1, axis: 4 } : { x: c.x, z: c.z + o + 2, rot: 0, axis: 2 }) }, b = g.wbox(p);
        p.z += (ax ? c.z : c.z + o) - Math.round(b[2]);
        p.x += (ax ? c.x + o : c.x) - Math.round(b[0]);
        this.out.push({ ...p, color: g.colourOf(this.pal, 'stone', id), role: 'stone', w: 'pave:' + c.n, pi: c.pi });
      }
    }

    // ==== bare faces =================================================================================================
    // What the driver sees large, near and blank gets the world's own relief: looked for from the seat every few tiles, so land, houses and hill alike.
    // Masonry: blind arches between piers under a cornice; rock: ribs, leaning heads, clefts; houses: shuttered windows and a cornice. On top a cap.
    bareFaces(share) {
      const g = this.g, F = this.F, R = (this.seeing = this.rays()), T = R.T, n0 = this.out.length, W = 52, H = 22, all = new Map(), v = T.v;
      let last = -99;
      for (const q of F) {
        if (q.air || q.s - last < 4) continue;
        last = q.s;
        const e = [q.x - q.hx * 1.1, q.y + 0.5, q.z - q.hz * 1.1], mine = new Map();
        for (let a = 0; a < W; a++) for (let b = 0; b < H; b++) {
          const x = ((a + 0.5) / W - 0.5) * 3.2, y = ((b + 0.5) / H) * 1.25 - 0.3, dx = q.hx - q.hz * x || 1e-9, dz = q.hz + q.hx * x || 1e-9, l = Math.hypot(dx, y, dz), i = R.shoot(e[0], e[1], e[2], dx / l, y / l, dz / l, 30);
          if (i < 0 || !R.front) continue;
          const p = this.out[T.part[i]];
          if (!p || p.id >= 1000 || p.w.startsWith('relief')) continue;
          const j = i * 9, ax = v[j + 3] - v[j], ay = v[j + 4] - v[j + 1], az = v[j + 5] - v[j + 2], bx = v[j + 6] - v[j], by = v[j + 7] - v[j + 1], bz = v[j + 8] - v[j + 2];
          const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, nl = Math.hypot(nx, ny, nz) || 1, k = nx / nl < -0.99 ? 0 : nz / nl > 0.99 ? 1 : nx / nl > 0.99 ? 2 : nz / nl < -0.99 ? 3 : -1;
          if (k < 0) continue; // k: the way into the wall, as seen from the road
          const P = [e[0] + (dx / l) * R.t, e[1] + (y / l) * R.t, e[2] + (dz / l) * R.t], at = P[k % 2 ? 2 : 0], pl = Math.round(at);
          if (Math.abs(at - pl) > 0.03) continue;
          const key = k + ':' + pl + ':' + p.color + ':' + Math.floor(P[k % 2 ? 0 : 2] / 32) + ':' + Math.floor(P[1] / 32), m = mine.get(key) ?? mine.set(key, { k, pl, color: p.color, n: 0, t: [] }).get(key);
          m.n++, m.t.push([Math.floor(P[k % 2 ? 0 : 2]), Math.floor(P[1]), p]);
        }
        for (const [key, m] of mine) {
          if (m.n < share * W * H) continue;
          const o = all.get(key) ?? all.set(key, { ...m, n: 0, t: new Map() }).get(key);
          o.n += m.n;
          for (const [a, b, p] of m.t) o.t.set(a + ',' + b, [a, b, p]);
        }
      }
      return [...all.values()].sort((a, b) => b.n - a.n);
    }
    relief(only) {
      const g = this.g, W = this.W, kind = W.relief, add = [], OUT = [[1, 0], [0, -1], [-1, 0], [0, 1]], free = this.free, INN = g.byName('BlockInnerCorner'), SH = g.byName('BlockSlopedUpOuterCorner'), DN = g.byName('BlockSlopeDownLong');
      if (!kind) return;
      const houses = /^(wall|wall2|brick|accent)$/, done = only ? new Set() : (this.reliefDone = new Set());
      let faces = 0;
      for (const f of only ? this.nearFaces(only) : this.bareFaces(0.035)) {
        const R = this.seeing, { k } = f, into = OUT[k], al = DIR[k], P = (a, y, o) => (k % 2 ? [a, y, f.pl + into[1] * o] : [f.pl + into[0] * o, y, a]);
        // the whole blank face round what was seen, tile by tile, and how much room is before it
        const ts = [...f.t.values()], A0 = Math.min(...ts.map((t) => t[0])) - 6, A1 = Math.max(...ts.map((t) => t[0])) + 6, B0 = Math.max(0, Math.min(...ts.map((t) => t[1])) - 4), B1 = Math.max(...ts.map((t) => t[1])) + 6, w = A1 - A0 + 1, h = B1 - B0 + 1;
        const M = new Float32Array(w * h), who = new Map();
        for (let a = A0; a <= A1; a++) for (let b = B0; b <= B1; b++) {
          const key = k + ',' + f.pl + ',' + a + ',' + b;
          if (done.has(key)) continue;
          const s = P(a + 0.503, b + 0.497, -0.05), q = R.cast(s, [into[0] || 1e-9, 1e-9, into[1] || 1e-9], 0.2), p = q && q.front ? this.out[R.T.part[q.i]] : null;
          if (!p || p.color != f.color || p.id >= 1000 || (only && p.w.startsWith('relief'))) continue;
          const o = R.cast(s, [-into[0] || 1e-9, 1e-9, -into[1] || 1e-9], 3.2);
          M[(b - B0) * w + a - A0] = o ? o.t : 3.2;
          who.set((b - B0) * w + a - A0, p);
        }
        for (let n = 0; n < 5; n++) {
          // the largest rectangle that is left
          let best = null;
          const up = new Int32Array(w);
          for (let b = 0; b < h; b++) {
            for (let a = 0; a < w; a++) up[a] = M[b * w + a] > 0.45 ? up[a] + 1 : 0;
            for (let a = 0; a < w; a++) {
              if (up[a] < 2) continue;
              let m = 99;
              for (let c = a; c < w && up[c] >= 2; c++) { m = Math.min(m, up[c]); const s = Math.min(m, 24) * Math.min(c - a + 1, 40); if (c - a >= 2 && (!best || s > best.s)) best = { s, a, w: c - a + 1, b: b - m + 1, h: m }; }
            }
          }
          if (!best || best.s < 12) break;
          let room = 9;
          const roles = new Map();
          let land = 0;
          for (let a = best.a; a < best.a + best.w; a++) for (let b = best.b; b < best.b + best.h; b++) {
            const i = b * w + a, p = who.get(i);
            room = Math.min(room, M[i]), (M[i] = 0), done.add(k + ',' + f.pl + ',' + (a + A0) + ',' + (b + B0));
            roles.set(p.role, (roles.get(p.role) ?? 0) + 1), p.w.startsWith('land') || p.w.startsWith('hill') ? land++ : 0;
          }
          const role = [...roles].sort((x, y) => y[1] - x[1])[0][0], len = best.w, hi = best.h, y0 = best.b + B0, first = al[k % 2 ? 0 : 1] > 0 ? best.a + A0 : best.a + A0 + best.w, X = P(first, y0, 0), pi = who.values().next().value.pi;
          if (/^(dark|water|leaf|light|lit)$/.test(role)) continue;
          land = land > best.s / 2;
          if (this.c.debug) this.note('bare: ' + role + ' ' + who.values().next().value.w + ' ' + len + 'x' + hi + ' room ' + room.toFixed(1));
          const mine = [], th = (k * Math.PI) / 2, co = Math.round(Math.cos(th)), si = Math.round(Math.sin(th));
          const put = (id, rot, axis, r, o, u, a) => {
            const [r2, a2] = g.turned(rot, axis, k), p = { id, rot: r2, axis: a2, x: Math.round(X[0] + o * co - a * si), y: y0 + u, z: Math.round(X[2] - o * si - a * co), role: r, color: r == role ? f.color : g.colourOf(this.pal, r, id), w: 'relief', pi, trim: true };
            const b = g.wbox(p);
            if (this.c.debug && free.hit(p)) this.note('relief in the driven space');
            if (b[1] < -0.01 || b[4] < 0.01 || free.hit(p)) return (this.no = (this.no ?? 0) + 1), false;
            return mine.push(p), true;
          };
          const J = (n) => hash(X[0] + n * 7, X[2] + k, y0 + n), D = { put, len, hi, room, role, J, INN, land, far: who.values().next().value.w == 'hill', SH, DN, g, above: !R.cast(P(best.a + A0 + len / 2 + 0.03, y0 + hi + 0.4, 0.5), [1e-9, 1, 1e-9], 6) };
          const lay = () => {
          if (D.far && this.opt.snow) this.rocks(D); // mountains are rock, not masonry
          else if (houses.test(role)) this.windows(D);
          else if (kind == 'rock' && role != 'wood' && role != 'roof') (land || role == 'stone') && !(this.opt.sea && !land) ? this.rocks(D) : this.masonry(D);
          else if (role == 'wood' || role == 'roof') return;
          else this.masonry(D);
          };
          only ? this.flat(D) : lay();
          // where the deep pieces find no room the flat ones stand
          if (!only) for (const r of [1.5, 0.6]) if (mine.length < len / 5 && D.room > r) (mine.length = 0), (D.room = r), lay();
          if (land && !D.far && kind == 'rock' && D.above && W.cap && room >= 1 && hi >= 2) for (let a = 0; a + 2 < len; a += 4) if (len < 9 || J(a >> 5) < 0.75) put(BLOCK, 0, 0, W.cap, 1, hi - 0, Math.min(a + 2, len - 2));
          if (only && this.c.debug) this.note('again ' + role + ' ' + len + 'x' + hi + ' at ' + X.map(Math.round).join() + ' room ' + room.toFixed(1) + ' put ' + mine.length + ' refused ' + (this.no ?? 0)), (this.no = 0);
          if (mine.length) faces++;
          for (const p of mine) this.out.push(p);
        }
      }
      this.stat = { ...(this.stat ?? {}), [only ? 'bare2' : 'bare']: faces };
      if (!only) this.beams();
    }
    // Masonry, always with the world's second colour, or it is lost in the shade: blind arches ten long between piers, a string course, doors and lit
    // slits; lower or tighter only piers and course; a wall below the eye gets a coping and here and there a bush.
    masonry({ put, len, hi, room, role, J, INN, land, above, g }) {
      const winter = this.opt.snow, light = this.pal.lit ? 'lit' : 'light', trim = winter ? 'ground' : this.pal.brick ? 'brick' : 'stone2', ring = winter ? 'wood' : this.pal.brick ? 'brick' : role, deep = room >= 1 && land;
      const course = (u, r, d = deep) => { for (let a = 2; a < len + 2; a += 4) d ? put(BLOCK, 0, 0, r, 1, u, Math.min(a, len - 2)) : put(BRIDGE, 0, 0, r, 0, u, Math.min(a, len - 2)); };
      const pier = (a, n, top, r = role) => { for (let u = 2; u < top + 2; u += 4) for (let i = 0; i < n; i++) deep ? put(BLOCK, 0, 5, r, 1, Math.min(u, top - 2), a + i) : put(BRIDGE, 0, 5, r, 0, Math.min(u, top - 2), a + i); };
      if (len < 4) return;
      if (hi < 5) {
        if (above) course(hi, trim);
        if (above && deep && len >= 8 && !winter && this.fine && !this.bare) for (let a = 4, n = 0; a < len - 2; a += 9, n++) if (J(n) < 0.5) put(g.BUSH, Math.floor(J(n + 3) * 4), 0, 'leaf', 2, hi + 1, a);
        if (hi >= 3) for (let i = 0; i * 8 + 1 < len; i++) pier(i * 8, 1, hi, winter ? 'wood' : hi == 4 && deep ? role : trim);
        return;
      }
      if (room >= 1 && hi >= 7 && len >= 11) {
        const n = Math.floor((len - 1) / 10), a0 = (len - 2 - n * 10) >> 1, top = hi - 1;
        for (let i = 0; i <= n; i++) pier(Math.max(0, a0 + i * 10), 2, top);
        for (let i = 0; i < n; i++) {
          const a = a0 + 2 + i * 10, c = J(i);
          put(INN, 2, 3, ring, 0, top - 2, a + 2), put(INN, 1, 3, ring, 0, top - 2, a + 6);
          if (c < (winter ? 0.3 : 0.55)) put(BRIDGE, 0, 5, light, 0, Math.max(2, top - 6), a + 3), put(BRIDGE, 0, 5, 'dark', 0, Math.max(2, top - 6), a + 4);
          else if (c > 0.75) for (const j of [3, 4]) put(BRIDGE, 0, 5, 'dark', 0, 2, a + j);
        }
        course(hi - 1, trim);
        return;
      }
      const step = len < 14 ? 5 : 7, n = Math.max(1, Math.floor((len - 1) / step)), a0 = (len - 1 - n * step) >> 1;
      for (let i = 0; i <= n; i++) pier(a0 + i * step, 1, hi - 1, ring);
      for (let i = 0; i < n; i++) if (J(i) < 0.6) put(BRIDGE, 0, 5, J(i + 5) < (winter ? 0.3 : 0.65) ? light : 'dark', 0, Math.max(2, hi - 4), a0 + i * step + ((step + 1) >> 1));
      course(hi - 1, trim);
    }
    // A long low ceiling over the road, a passage or the underside of another road, gets beams every six tiles.
    beams() {
      const g = this.g, F = this.F, R = this.seeing, role = this.W.beam ?? 'wood';
      if (!R) return;
      let last = -99, n = 0;
      for (const q of F) {
        if (!q.on || q.air || q.s - last < 6 || Math.abs(q.slope) > 0.02) continue;
        const nx = -DIR[q.k][1], nz = DIR[q.k][0], up = (l) => R.cast([q.x + nx * l + 0.013, q.y + 0.6, q.z + nz * l + 0.017], [1e-9, 1, 1e-9], 12), c = up(0);
        if (!c) continue;
        const y = Math.round(q.y + 0.6 + c.t), hits = [-2, -1, 1, 2].map(up);
        if (y - q.y < 5.6 || Math.abs(q.y + 0.6 + c.t - y) > 0.05 || hits.some((h) => !h || Math.abs(h.t - c.t) > 0.1)) continue;
        // as wide as the ceiling is flat, at most to the walls
        const far = (sg) => { let l = 2; while (l < 14) { const h = up(sg * (l + 1)); if (!h || Math.abs(h.t - c.t) > 0.1) break; l++; } return l; };
        const X = Math.round(q.x), Z = Math.round(q.z), a = far(-1), b = far(1), mine = [];
        for (let l = -a + 2; ; l += 4) {
          const m = Math.min(l, b - 2), p = { id: BRIDGE, rot: nx ? 1 : 0, axis: 0, x: Math.round(X + nx * m), y: y - 1, z: Math.round(Z + nz * m), role, color: g.colourOf(this.pal, role, BRIDGE), w: 'relief:beam', trim: true };
          if (!this.free.hit(p)) mine.push(p);
          if (m >= b - 2) break;
        }
        if (!mine.length) continue;
        (last = q.s), n++;
        for (const p of mine) this.out.push(p);
      }
      this.stat.beams = n;
    }
    // rock: masses 8 to 16 long that lean out or run out at the foot, clefts between them, ledges where there is no room
    rocks({ put, len, hi, room, role, J, SH, DN, g, far }) {
      if (room >= 2 && hi >= 5) {
        for (let a = 2, n = 0; a <= len - 2; a += 4, n++) {
          const m = J(n >> 1), c = J(n + 40);
          if (c < 0.16 && n) continue;
          if (hi >= 8) {
            const drop = Math.min(hi - 8, m < 0.5 ? 0 : 2 + Math.floor(c * 3));
            put(g.UP, 3, 3, role, 0, 6 + (hi - 8 > 6 ? 0 : hi - 8 - drop), a);
            if (hi >= 13) put(m < 0.45 ? g.UP : DN, 1, 3, role, 0, m < 0.45 ? hi - 6 - (c < 0.5 ? 0 : 1) : hi - 2 - (c < 0.5 ? 0 : 1), a);
          } else put(SH, c < 0.5 ? 0 : 1, 3, role, 0, 2 + (c < 0.4 ? hi - 4 : 0), a);
        }
        return;
      }
      // strata: broken ledges, a carved slit here and there
      const lines = hi < 5 ? [hi - 2] : hi < 9 ? [2, hi - 2] : [2, Math.round(hi * 0.55), hi - 2];
      lines.forEach((u, i) => {
        for (let a = 2, n = 0; a <= len - 2; a += 4, n++) if (J((n >> 1) + i * 17) < 0.7) put(room >= 1 ? BLOCK : BRIDGE, 0, 0, i == 1 && !far && !this.opt.sea && this.pal.stone2 ? 'stone2' : role, room >= 1 ? 1 : 0, u, a);
      });
      if (hi >= 7 && !this.opt.sea) for (let a = 3, n = 0; a < len - 3; a += 7, n++) if (J(n + 70) < 0.5) put(BRIDGE, 0, 4, 'dark', 0, 5, a), J(n + 80) < 0.5 && put(BRIDGE, 0, 4, 'dark', 0, 5, a + 1);
    }
    // a blank side of a house: tall windows with shutters, floor by floor, and a course under the eaves
    windows({ put, len, hi, role, J }) {
      const shut = this.pal.shut ? 'shut' : 'wood', sill = this.pal.stone2 && this.W.theme != 'winter' ? 'stone' : 'light';
      if (len < 4) return;
      const n = Math.max(1, Math.floor(len / 6)), step = len / n;
      for (let u = hi >= 6 ? 4 : hi >= 5 ? 3 : 2; u + 2 <= hi - (hi >= 6 ? 1 : 0); u += 6)
        for (let i = 0; i < n; i++) {
          if (hi < 4 || (n > 2 && J(i + u * 3) < 0.18)) continue;
          const a = Math.round(step * (i + 0.5));
          put(BRIDGE, 0, 4, 'dark', 0, u, a), put(BRIDGE, 0, 4, shut, 0, u, a - 1), put(BRIDGE, 0, 4, shut, 0, u, a + 1);
          if (u >= 3) put(BRIDGE, 0, 0, sill, 0, u - 3, a);
        }
      if (hi >= 6) for (let a = 2; a < len + 2; a += 4) put(BRIDGE, 0, 0, sill, 0, hi - 1, Math.min(a, len - 2));
    }

    // ==== checks and repairs =========================================================================================
    // parts that nothing holds
    floating(ps = this.out) {
      const g = this.g, road = this.road.parts, n0 = ps.length, n = n0 + road.length, all = (i) => (i < n0 ? ps[i] : road[i - n0]), B = new Float64Array(n * 6), C = new Int32Array(n * 4), seen = new Uint8Array(n), st = [], late = [];
      const solid = (this.solids ??= new Map()), isSolid = (p) => { let v = solid.get(p.id); if (v == null) solid.set(p.id, (v = /^(Block|HalfBlock|QuarterBlock|BlockBridge|PillarMiddle|PillarShort|PillarTop|PillarBottom)$/.test(g.nameOf(p.id)))); return v && !(p.rot % 1); }, hard = new Uint8Array(n);
      // the squares of 4 x 4 each part reaches, and who is in each
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let i = 0; i < n; i++) {
        const p = all(i), b = g.box(p), o = i * 6, c = i * 4;
        (B[o] = b[0] + p.x), (B[o + 1] = b[1] + p.y), (B[o + 2] = b[2] + p.z), (B[o + 3] = b[3] + p.x), (B[o + 4] = b[4] + p.y), (B[o + 5] = b[5] + p.z);
        (C[c] = Math.floor((B[o] - 0.1) / 4)), (C[c + 1] = Math.floor((B[o + 3] + 0.1) / 4)), (C[c + 2] = Math.floor((B[o + 2] - 0.1) / 4)), (C[c + 3] = Math.floor((B[o + 5] + 0.1) / 4));
        if (C[c] < x0) x0 = C[c];
        if (C[c + 1] > x1) x1 = C[c + 1];
        if (C[c + 2] < z0) z0 = C[c + 2];
        if (C[c + 3] > z1) z1 = C[c + 3];
        hard[i] = isSolid(p) ? 1 : 0;
        if (i >= n0 || B[o + 1] <= 0.05) (seen[i] = 1), st.push(i);
      }
      if (!n) return [];
      const w = z1 - z0 + 1, off = new Int32Array((x1 - x0 + 1) * w + 1);
      for (let i = 0; i < n * 4; i += 4) for (let x = C[i]; x <= C[i + 1]; x++) for (let z = C[i + 2]; z <= C[i + 3]; z++) off[(x - x0) * w + z - z0 + 1]++;
      for (let i = 1; i < off.length; i++) off[i] += off[i - 1];
      const G = new Int32Array(off.at(-1)), at = off.slice();
      for (let i = 0; i < n * 4; i += 4) for (let x = C[i]; x <= C[i + 1]; x++) for (let z = C[i + 2]; z <= C[i + 3]; z++) G[at[(x - x0) * w + z - z0]++] = i / 4;
      // what holds is found from the ground up; a pair that needs a look at both surfaces waits until nothing simpler is left
      for (;;) {
        while (st.length) {
          const i = st.pop(), a = i * 6, c = i * 4;
          for (let x = C[c]; x <= C[c + 1]; x++) for (let z = C[c + 2]; z <= C[c + 3]; z++) {
            const k = (x - x0) * w + z - z0;
            for (let q = off[k]; q < off[k + 1]; q++) {
              const j = G[q];
              if (seen[j]) continue;
              // a pair that shares several squares is looked at in the first
              const d = j * 4;
              if (x != (C[c] > C[d] ? C[c] : C[d]) || z != (C[c + 2] > C[d + 2] ? C[c + 2] : C[d + 2])) continue;
              const b = j * 6, o0 = (B[a + 3] < B[b + 3] ? B[a + 3] : B[b + 3]) - (B[a] > B[b] ? B[a] : B[b]), o1 = (B[a + 4] < B[b + 4] ? B[a + 4] : B[b + 4]) - (B[a + 1] > B[b + 1] ? B[a + 1] : B[b + 1]), o2 = (B[a + 5] < B[b + 5] ? B[a + 5] : B[b + 5]) - (B[a + 2] > B[b + 2] ? B[a + 2] : B[b + 2]);
              if (o0 < -0.06 || o1 < -0.06 || o2 < -0.06 || (o0 > 0.08) + (o1 > 0.08) + (o2 > 0.08) < 2) continue;
              if (i >= n0 || (hard[i] && hard[j])) (seen[j] = 1), st.push(j);
              else late.push(i, j);
            }
          }
        }
        if (!late.length) break;
        const j = late.pop(), i = late.pop();
        if (!seen[j] && this.touch(ps[i], ps[j])) (seen[j] = 1), st.push(j);
      }
      return ps.filter((p, i) => !seen[i]);
    }
    // do two surfaces come within 0.3 of each other: the cells of one, each with its neighbours, and the points of the other
    touch(a, b) {
      const g = this.g, S = 0.3, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, memo = (this.touching ??= new Map()), grids = (this.grids ??= new Map()), ka = g.key(a), even = !((dx * 2) % 1 || (dy * 2) % 1 || (dz * 2) % 1 || Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) > 30);
      let m, v;
      const pair = ka * 1048576 + g.key(b), way = ((dx * 2 + 64) * 128 + dy * 2 + 64) * 128 + dz * 2 + 64;
      if (even) {
        m = memo.get(pair);
        if (!m) memo.set(pair, (m = new Map()));
        v = m.get(way);
        if (v !== undefined) return v;
      }
      let q = grids.get(ka);
      if (!q) {
        const A = g.cloud(a), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], c = new Int32Array(A.length);
        for (let i = 0; i < A.length; i++) { const t = (c[i] = Math.floor(A[i] / S)), j = i % 3; if (t < lo[j]) lo[j] = t; if (t > hi[j]) hi[j] = t; }
        const X = lo[0] - 1, Y = lo[1] - 1, Z = lo[2] - 1, w = hi[0] - lo[0] + 3, h = hi[1] - lo[1] + 3, l = hi[2] - lo[2] + 3, on = new Uint8Array(A.length ? w * h * l : 0);
        for (let i = 0; i < c.length; i += 3) on[((c[i] - X) * h + c[i + 1] - Y) * l + c[i + 2] - Z] |= 2;
        for (let i = 0; i < c.length; i += 3) {
          const k = ((c[i] - X) * h + c[i + 1] - Y) * l + c[i + 2] - Z;
          if (on[k] & 4) continue;
          on[k] |= 4;
          for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) on[k + (x * h + y) * l + z] |= 1;
        }
        grids.set(ka, (q = { X, Y, Z, w, h, l, on }));
      }
      const C = g.cloud(b), { X, Y, Z, w, h, l, on } = q;
      v = false;
      for (let i = 0; i < C.length; i += 3) {
        const px = C[i] + dx, py = C[i + 1] + dy, pz = C[i + 2] + dz, x = Math.floor(px / S), y = Math.floor(py / S), z = Math.floor(pz / S), ex = px / S - x, ey = py / S - y, ez = pz / S - z;
        if (x < X - 1 || y < Y - 1 || z < Z - 1 || x > X + w || y > Y + h || z > Z + l) continue;
        if (ex > 1e-9 && ex < 1 - 1e-9 && ey > 1e-9 && ey < 1 - 1e-9 && ez > 1e-9 && ez < 1 - 1e-9) v = x >= X && y >= Y && z >= Z && x < X + w && y < Y + h && z < Z + l && (on[((x - X) * h + y - Y) * l + z - Z] & 1) > 0;
        // right on the border of two cells: neighbour by neighbour, as the sums round
        else for (let r = 0; r < 27 && !v; r++) {
          const x = Math.floor((px + (((r / 9) | 0) - 1) * S) / S) - X, y = Math.floor((py + ((((r / 3) | 0) % 3) - 1) * S) / S) - Y, z = Math.floor((pz + ((r % 3) - 1) * S) / S) - Z;
          v = x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < l && (on[(x * h + y) * l + z] & 2) > 0;
        }
        if (v) break;
      }
      m?.set(way, v);
      return v;
    }
    drop(set) {
      if (set.size) this.out = this.out.filter((p) => !set.has(p));
      return set.size;
    }
    // What a landmark stands on stays, seen or not: without its feet the whole building would go.
    carried(gone) {
      const g = this.g, mark = (p) => { const q = this.put[p.pi]; return q?.goal || q?.vista; };
      for (let n = 0; n < 8 && gone.size; n++) {
        const cols = new Map();
        for (const p of this.floating(this.out.filter((p) => !gone.has(p)))) {
          if (!mark(p)) continue;
          const b = g.wbox(p);
          for (let x = Math.floor((b[0] - 0.1) / 2); x <= Math.floor((b[3] + 0.1) / 2); x++) for (let z = Math.floor((b[2] - 0.1) / 2); z <= Math.floor((b[5] + 0.1) / 2); z++) { const k = K2(x, z); if (!(cols.get(k) >= b[4])) cols.set(k, b[4]); }
        }
        if (!cols.size) break;
        let back = 0;
        for (const p of [...gone]) {
          const b = g.wbox(p);
          near: for (let x = Math.floor((b[0] - 0.1) / 2); x <= Math.floor((b[3] + 0.1) / 2); x++) for (let z = Math.floor((b[2] - 0.1) / 2); z <= Math.floor((b[5] + 0.1) / 2); z++) if (cols.get(K2(x, z)) >= b[1]) { gone.delete(p), back++; break near; }
        }
        if (!back) break;
      }
      return gone;
    }
    // What hangs free goes: thin and small things and loose rock one by one, of a building the whole bay.
    settle() {
      for (let n = 0; n < 6; n++) {
        const f = this.floating();
        if (!f.length) return;
        const all = new Map(), cnt = new Map(), gone = new Set(), whole = new Set();
        for (const p of this.out) if (p.g) all.set(p.g, (all.get(p.g) ?? 0) + 1);
        for (const p of f) if (p.g) cnt.set(p.g, (cnt.get(p.g) ?? 0) + 1);
        for (const p of f) {
          if (!p.g || p.id >= 1000 || p.trim || SMALL.test(this.g.nameOf(p.id)) || cnt.get(p.g) < all.get(p.g) * (p.loose ? 0.5 : 0.3)) gone.add(p);
          else whole.add(p.g);
        }
        if (whole.size) this.note('bays without a hold: ' + whole.size), (this.out = this.out.filter((p) => !whole.has(p.g)));
        this.drop(gone);
      }
      this.drop(new Set(this.floating()));
    }
    // A landmark keeps its ground: whatever else would stand inside it goes.
    claim() {
      for (const p of this.put) {
        if (!p.sc.claim && !p.mark && !p.sc.frame) continue;
        const mine = this.out.filter((q) => q.pi == p.i && q.g).map(this.g.wbox);
        if (!mine.length) continue;
        const B = [0, 1, 2].map((j) => Math.min(...mine.map((b) => b[j]))).concat([3, 4, 5].map((j) => Math.max(...mine.map((b) => b[j]))));
        const into = (q) => { const b = this.g.wbox(q); for (let j = 0; j < 3; j++) if (b[j + 3] < B[j] || b[j] > B[j + 3]) return false; return mine.some((m) => m[0] < b[3] - 0.25 && m[3] > b[0] + 0.25 && m[1] < b[4] - 0.25 && m[4] > b[1] + 0.25 && m[2] < b[5] - 0.25 && m[5] > b[2] + 0.25); };
        const all = new Map(), inn = new Map(), hit = new Set(), other = (q) => q.pi != p.i && !this.put[q.pi]?.mark && (!this.put[q.pi]?.sc.frame || p.mark) && (p.sc.claim != 'far' || !(this.put[q.pi]?.a <= p.b && this.put[q.pi]?.b >= p.a));
        for (const q of this.out) if (q.g && other(q)) { all.set(q.g, (all.get(q.g) ?? 0) + 1); if (into(q)) inn.set(q.g, (inn.get(q.g) ?? 0) + 1), hit.add(q); }
        const gone = new Set([...inn].filter(([g, n]) => n > all.get(g) * 0.12).map((e) => e[0]));
        this.out = this.out.filter((q) => !hit.has(q) && !(q.g && other(q) && gone.has(q.g)));
      }
    }
    // A boat lies only on open water: where another scene has its land or rock it looks for a place near by, else it is left out whole.
    boats() {
      const groups = new Map(), g = this.g, wet = (x, z) => { const h = this.H.get(this.cell(Math.floor(x / 2), Math.floor(z / 2))); return h?.top == 'water' ? h.h : 0; };
      for (const p of this.out) if (/:boat/.test(p.w ?? '')) (groups.get(p.g) ?? groups.set(p.g, []).get(p.g)).push(p);
      if (!groups.size) return;
      const rest = this.grid(this.out.filter((p) => !/:boat/.test(p.w ?? '')).concat(this.road.parts)), sh = [], gone = new Set(), put = [];
      for (let a = -28; a <= 28; a += 2) for (let b = -28; b <= 28; b += 2) sh.push([a, b]);
      sh.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
      for (const l of groups.values()) {
        const B = l.map(g.wbox), b = [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min : Math.max)(...B.map((q) => q[i])));
        let lv = 0;
        const ok = sh.find(([x, z]) => {
          lv = wet((b[0] + b[3]) / 2 + x, (b[2] + b[5]) / 2 + z);
          if (!lv) return false;
          const dy = lv - 1 - b[1], c = [b[0] + x - 1, b[1] + dy, b[2] + z - 1, b[3] + x + 1, b[4] + dy, b[5] + z + 1], hit = (q) => q[0] < c[3] && q[3] > c[0] && q[2] < c[5] && q[5] > c[2] && q[4] > c[1] + 1.5;
          for (let u = c[0]; u <= c[3]; u += 2) for (let v = c[2]; v <= c[5]; v += 2) if (wet(u, v) != lv || rest.at(u, v).some((e) => hit(e.b))) return false;
          return !put.some(hit) && !l.some((p) => this.free.hit({ ...p, x: p.x + x, z: p.z + z, y: p.y + dy }));
        });
        if (!ok) { l.forEach((p) => gone.add(p)); continue; }
        for (const p of l) (p.x += ok[0]), (p.z += ok[1]), (p.y += lv - 1 - b[1]);
        put.push([b[0] + ok[0], b[1], b[2] + ok[1], b[3] + ok[0], b[4], b[5] + ok[1]]);
      }
      this.drop(gone);
    }
    // the same part twice in one place
    once() {
      const seen = new Set(), g = this.g, same = /^(Block|BlockBridge|PillarMiddle)$/;
      this.out = this.out.filter((p) => {
        const b = g.box(p), k = same.test(g.nameOf(p.id)) && !(p.rot % 1) ? p.id + ':' + [p.x + b[0], p.y + b[1], p.z + b[2], b[3] - b[0], b[4] - b[1], b[5] - b[2]].map((v) => Math.round(v * 10)).join() : [p.id, p.x, p.y, p.z, p.rot, p.axis].join();
        return !seen.has(k) && !!seen.add(k);
      });
    }
    // The last word on faces: where a face of ours lies in one plane with a face of another colour, ours takes that colour. Seen faces only.
    oneColour() {
      const own = this.out.length, ps = [...this.out, ...this.road.parts], T = trisOf(ps), R = new Rays(T), v = T.v, F = this.F, planes = new Map(), eyes = F.filter((q, i) => i % 4 == 0);
      for (let i = 0, o = 0; i < T.n; i++, o += 9) {
        const a = v[o + 3] - v[o], b = v[o + 4] - v[o + 1], c = v[o + 5] - v[o + 2], d = v[o + 6] - v[o], e = v[o + 7] - v[o + 1], f = v[o + 8] - v[o + 2], x = b * f - c * e, y = c * d - a * f, z = a * e - b * d, l = Math.hypot(x, y, z);
        if (l < 0.4) continue;
        const q = { i, n: [x / l, y / l, z / l], c: [(v[o] + v[o + 3] + v[o + 6]) / 3, (v[o + 1] + v[o + 4] + v[o + 7]) / 3, (v[o + 2] + v[o + 5] + v[o + 8]) / 3] }, k = ((Math.round(q.n[0] * 50) + 50) * 101 + Math.round(q.n[1] * 50) + 50) * 101 + Math.round(q.n[2] * 50) + 50 + 1100000 * (Math.round((q.n[0] * v[o] + q.n[1] * v[o + 1] + q.n[2] * v[o + 2]) * 50) + 100000);
        (planes.get(k) ?? planes.set(k, []).get(k)).push(q);
      }
      const inside = (t, p) => {
        for (let e = 0; e < 3; e++) {
          const s = t.i * 9 + e * 3, u = t.i * 9 + ((e + 1) % 3) * 3, x = v[u] - v[s], y = v[u + 1] - v[s + 1], z = v[u + 2] - v[s + 2], X = p[0] - v[s], Y = p[1] - v[s + 1], Z = p[2] - v[s + 2];
          if ((y * Z - z * Y) * t.n[0] + (z * X - x * Z) * t.n[1] + (x * Y - y * X) * t.n[2] < 0.02) return false;
        }
        return true;
      };
      const seen = (q) => {
        const p = q.c.map((u, j) => u + q.n[j] * 0.05);
        return eyes.some((e) => { const x = e.x - p[0], y = e.y + 1 - p[1], z = e.z - p[2], l = Math.hypot(x, y, z); return l < 90 && x * q.n[0] + y * q.n[1] + z * q.n[2] > 0 && R.shoot(p[0], p[1], p[2], x / l || 1e-9, y / l || 1e-9, z / l || 1e-9, l, null, true) < 0; });
      };
      const tint = (i) => ps[i].color, can = (p, c) => c < 32 || p.id == BLOCK, to = new Set();
      let n = 0, found = 0, last = null;
      for (let turn = 0; turn < 8; turn++) {
      const pairs = new Map();
      for (const l of planes.values()) {
        if (l.length < 2 || (last && !l.some((q) => last.has(T.part[q.i]))) || !l.some((q) => tint(T.part[q.i]) != tint(T.part[l[0].i]))) continue;
        const by = new Map(), at = (q) => q.c.map((u) => Math.floor(u / 6));
        for (const q of l) { const w = at(q), k = ((w[0] + 2000) * 4096 + w[1] + 2000) * 4096 + w[2] + 2000; (by.get(k) ?? by.set(k, []).get(k)).push(q); }
        for (const q of l) {
          const A = T.part[q.i], c = at(q);
          for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const r of by.get(((c[0] + a + 2000) * 4096 + c[1] + b + 2000) * 4096 + c[2] + d + 2000) ?? []) {
            const B = T.part[r.i];
            if (B == A || tint(A) == tint(B) || (A >= own && B >= own)) continue;
            const k = Math.min(A, B) + ',' + Math.max(A, B);
            if (!pairs.has(k) && inside(r, q.c) && seen(q)) pairs.set(k, [Math.min(A, B), Math.max(A, B)]);
          }
        }
      }
      last = new Set(), (found ||= pairs.size);
      for (const [a, b] of pairs.values()) {
        const A = ps[a], B = ps[b];
        if (A.color == B.color) continue;
        // the road keeps its colour; of two of ours the one that has changed already keeps its own
        // round in a ring they would only swap: then the lower number wins
        if (turn > 1 && b < own && A.color < 32 && B.color < 32) { const low = Math.min(A.color, B.color), p = A.color == low ? b : a; (this.out[p] = ps[p] = { ...ps[p], color: low }), to.add(p), last.add(p), n++; continue; }
        const [p, c] = b >= own || !can(B, A.color) || (to.has(b) && !to.has(a) && can(A, B.color)) ? [a, B.color] : [b, A.color];
        if (can(ps[p], c)) (this.out[p] = ps[p] = { ...ps[p], color: c }), to.add(p), last.add(p), n++;
      }
      if (!last.size) break;
      }
      this.stat = { ...(this.stat ?? {}), pairs: found, tinted: n };
    }
    // Two colours in one plane shimmer. Every flat face is filed by its plane; a pair is mended by itself: a thin plate or plant goes, or one part takes the
    // other's colour (the land the building's), whichever leaves fewest pairs among the neighbours.
    planes() {
      const g = this.g, all = [...this.out, ...this.road.parts], n0 = this.out.length, n = all.length, gone = new Uint8Array(n), first1 = new Int32Array(n + 1);
      all.forEach((p, i) => (first1[i + 1] = first1[i] + g.faces(p).length));
      // face e: its part, shape, distance, corners t in the plane's own two directions and the frame b round them; mt + 16 x colour = what it looks like
      const m = first1[n], who = new Int32Array(m), fc = new Array(m), dist = new Float64Array(m), t = new Float64Array(m * 6), b = new Float64Array(m * 4), mt = new Int32Array(m), col = new Float64Array(n), from = new Int32Array(m + 1), cells = [];
      const ax = (n) => (Math.abs(n[0]) > 0.7 ? 0 : Math.abs(n[1]) > 0.7 ? 1 : 2), normals = new Map();
      // the squares of 4 x 4 in each plane, numbered as they come
      let size = 1 << 16, keys = new Float64Array(size), nums = new Int32Array(size), many = 0;
      const slot = (k, keys, size) => { let h = Math.imul(k % 4294967296 | 0, 0x9e3779b1) ^ Math.imul((k / 4294967296) | 0, 0x85ebca6b); h = (h ^ (h >>> 15)) & (size - 1); while (keys[h] && keys[h] != k) h = (h + 1) & (size - 1); return h; };
      const cell = (k) => {
        let h = slot(k, keys, size);
        if (keys[h]) return nums[h];
        if (many * 2 > size) {
          const K1 = new Float64Array(size * 2), N1 = new Int32Array(size * 2);
          for (let i = 0; i < size; i++) if (keys[i]) { const q = slot(keys[i], K1, size * 2); (K1[q] = keys[i]), (N1[q] = nums[i]); }
          (keys = K1), (nums = N1), (size *= 2), (h = slot(k, keys, size));
        }
        return (keys[h] = k), (nums[h] = many++);
      };
      for (let i = 0, e = 0; i < n; i++) {
        const p = all[i], fine = p.id >= 1000 || g.cat(p.id) != 'Block', at = [p.x, p.y, p.z];
        col[i] = p.color;
        for (const f of g.faces(p)) {
          const d = f.d + f.n[0] * p.x + f.n[1] * p.y + f.n[2] * p.z, a = ax(f.n), u = (a + 1) % 3, w = (a + 2) % 3, v = f.v, o = e * 6, q = e * 4;
          (who[e] = i), (fc[e] = f), (dist[e] = d), (mt[e] = fine ? f.m + 8 + (p.id >= 1000 ? 1e4 : 0) : 0);
          for (let j = 0; j < 3; j++) (t[o + j * 2] = v[j * 3 + u] + at[u]), (t[o + j * 2 + 1] = v[j * 3 + w] + at[w]);
          (b[q] = Math.min(t[o], t[o + 2], t[o + 4])), (b[q + 1] = Math.min(t[o + 1], t[o + 3], t[o + 5])), (b[q + 2] = Math.max(t[o], t[o + 2], t[o + 4])), (b[q + 3] = Math.max(t[o + 1], t[o + 3], t[o + 5]));
          let nk = normals.get(f.k);
          if (nk == null) normals.set(f.k, (nk = normals.size + 1));
          const U1 = Math.floor(b[q + 2] / 4 - 1e-6), W1 = Math.floor(b[q + 3] / 4 - 1e-6), dk = Math.round(d * 100) + 1048576;
          for (let x = Math.floor(b[q] / 4); x <= U1; x++) for (let z = Math.floor(b[q + 1] / 4); z <= W1; z++) cells.push(cell(((nk * 1024 + (x & 1023)) * 1024 + (z & 1023)) * 2097152 + dk));
          from[++e] = cells.length;
        }
      }
      const off = new Int32Array(many + 1), index = new Int32Array(cells.length);
      for (const c of cells) off[c + 1]++;
      for (let i = 0; i < many; i++) off[i + 1] += off[i];
      const next = off.slice();
      for (let e = 0; e < m; e++) for (let q = from[e]; q < from[e + 1]; q++) index[next[cells[q]]++] = e;
      let R = null;
      const outside = new Map(), skip = (t) => gone[R.T.part[t]];
      const seen = (e, m0, m1) => {
        // looked at from outside? a face covered by something else is nobody's
        const f = fc[e], n = f.n, a = ax(n), u = (a + 1) % 3, w = (a + 2) % 3, o = [0, 0, 0];
        (o[u] = m0), (o[w] = m1), (o[a] = (dist[e] - n[u] * m0 - n[w] * m1) / n[a]);
        const k = Math.round(o[0] * 20) + ',' + Math.round(o[1] * 20) + ',' + Math.round(o[2] * 20) + ',' + f.k;
        let v = outside.get(k);
        if (v == null) {
          if (n[1] < -0.9 && o[1] < 1.2) v = false;
          else {
            R ??= this.rays();
            v = !(R.shoot(o[0] + n[0] * 0.03, o[1] + n[1] * 0.03, o[2] + n[2] * 0.03, n[0] + 0.0131, n[1] + 0.0087, n[2] + 0.0071, 40, skip) >= 0 && !R.front);
          }
          outside.set(k, v);
        }
        return v;
      };
      const clip = (s, c) => {
        const o = (t[c + 2] - t[c]) * (t[c + 5] - t[c + 1]) - (t[c + 4] - t[c]) * (t[c + 3] - t[c + 1]) > 0 ? 1 : -1;
        let P = [t[s], t[s + 1], t[s + 2], t[s + 3], t[s + 4], t[s + 5]];
        for (let i = 0; i < 3 && P.length; i++) {
          const j1 = c + ((i + 1) % 3) * 2, ax = t[c + i * 2], ay = t[c + i * 2 + 1], bx = t[j1], by = t[j1 + 1], r = [];
          let x = P[0], y = P[1], fp = o * ((bx - ax) * (y - ay) - (by - ay) * (x - ax));
          for (let j = 2; j <= P.length; j += 2) {
            const q = j % P.length, X = P[q], Y = P[q + 1], fq = o * ((bx - ax) * (Y - ay) - (by - ay) * (X - ax));
            if (fp >= 0) r.push(x, y);
            if (fp >= 0 != fq >= 0) { const t = fp / (fp - fq); r.push(x + (X - x) * t, y + (Y - y) * t); }
            (x = X), (y = Y), (fp = fq);
          }
          P = r;
        }
        return P;
      };
      const meet = new Map(); // do two faces overlap, and is the place seen
      const overlap = (e, f) => {
        const E = e * 4, H = f * 4, x = (b[E + 2] < b[H + 2] ? b[E + 2] : b[H + 2]) - (b[E] > b[H] ? b[E] : b[H]), y = (b[E + 3] < b[H + 3] ? b[E + 3] : b[H + 3]) - (b[E + 1] > b[H + 1] ? b[E + 1] : b[H + 1]);
        if (x <= 0 || y <= 0 || x * y < 0.03) return false; // less than counts below
        const k = who[e] < who[f] ? e : f, l = k == e ? f : e, key = k * m + l;
        let v = meet.get(key);
        if (v !== undefined) return v;
        const P = clip(k * 6, l * 6), n = P.length;
        let s = 0, sx = 0, sy = 0;
        for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; (s += P[i] * P[j + 1] - P[j] * P[i + 1]), (sx += P[i]), (sy += P[i + 1]); }
        v = Math.abs(s) / 2 > 0.03 && seen(k, sx / (n / 2), sy / (n / 2));
        meet.set(key, v);
        return v;
      };
      // the pairs a part is in, as if its colour were c: how many, and the first of them in one
      const had = new Int32Array(n), calm = new Uint8Array(n0);
      let turn = 0, one = -1;
      const pairs = (i, c = col[i]) => {
        let r = 0;
        if (gone[i]) return r;
        turn++;
        for (let e = first1[i]; e < first1[i + 1]; e++) for (let q = from[e], mine = c * 16 + mt[e]; q < from[e + 1]; q++) for (let k = off[cells[q]], z = off[cells[q] + 1]; z - k > 0; k++) {
          const f = index[k], j = who[f];
          if (j == i || gone[j] || had[j] == turn) continue;
          if (i < n0 ? j < n0 && mine == col[j] * 16 + mt[f] : j >= n0) continue;
          if (overlap(e, f)) { if (!r++) one = j; had[j] = turn; }
        }
        return r;
      };
      // a new colour: its neighbours are looked at again in the next round, all others that were in no pair stay so
      const paint = (a, q) => {
        (all[a].color = q.color), (all[a].role = q.role), (col[a] = q.color);
        for (let e = first1[a]; e < first1[a + 1]; e++) for (let q = from[e]; q < from[e + 1]; q++) for (let k = off[cells[q]]; k < off[cells[q] + 1]; k++) if (who[index[k]] < n0) calm[who[index[k]]] = 0;
      };
      const D = g.colourOf(this.pal, 'dark', BLOCK), SN = this.opt.snow ? g.colourOf(this.pal, 'ground', BLOCK) : -1, block = (p) => g.cat(p.id) == 'Block';
      const cost = (p) => (p.id == BRIDGE ? 0.2 : p.id >= 1000 ? 0.15 : p.id == BLOCK && p.color == D && p.g ? 0.35 : /^Pillar|Slope/.test(g.nameOf(p.id)) ? 0.5 : p.trim || p.w == 'land:dress' ? 0.45 : p.w == 'land:under' || p.w == 'hill' ? 0.9 : 1.6);
      let left = 0, first = 0, dropped = 0;
      for (let pass = 0; pass < 5; pass++) {
        let bad = 0, done = 0;
        for (let i = 0; i < n0; i++) {
          if (gone[i] || calm[i]) continue;
          for (let guard = 0; guard < 6; guard++) {
            const ni = pairs(i);
            if (!ni) { calm[i] = 1; break; }
            bad++;
            const j = one, p = all[i], q = all[j], opts = [];
            const nj = j < n0 ? pairs(j) : 0;
            const land = (x) => /^(land|hill$|pave)/.test(x.w ?? '');
            const recolour = (a, b, na, other) => {
              if (a >= n0 || all[a].id >= 1000 || all[b].id >= 1000 || all[a].color == all[b].color || (!block(all[a]) && all[b].color > 3)) return;
              const k = pairs(a, all[b].color), snow = all[a].color == SN ? 0 : all[b].color == SN ? 0.4 : 0.1;
              opts.push({ v: k - na + (land(all[a]) ? 0.05 : 0.4) + snow, go: () => paint(a, all[b]) });
            };
            recolour(i, j, ni);
            recolour(j, i, nj);
            opts.push({ v: -ni + cost(p) * (pass < 3 ? 1 : 0.6), go: () => ((gone[i] = 1), dropped++) });
            if (j < n0) opts.push({ v: -nj + cost(q) * (pass < 3 ? 1 : 0.6), go: () => ((gone[j] = 1), dropped++) });
            opts.sort((a, b) => a.v - b.v);
            if (!opts.length || opts[0].v >= -0.01) break;
            opts[0].go(), done++;
            if (gone[i]) break;
          }
        }
        if (!pass) first = bad;
        left = bad - done;
        if (!done) break;
        if (this.c.tick) this.c.tick();
      }
      this.stat = { ...(this.stat ?? {}), planes: first, planesDropped: dropped };
      if (dropped) this.out = this.out.filter((p, i) => !gone[i]);
      return dropped;
    }
    // The driver sees the deck 8 to 26 tiles ahead wherever the bare road shows it: what of ours stands before it goes.
    hiders() {
      const g = this.g, F = this.F;
      let shut = null; // things only go here, so a sight once open stays open
      for (let n = 0; n < 4; n++) {
        const R = this.rays(), T = R.T, n0 = this.out.length, bad = new Set(), again = new Set(), mine = (t) => T.part[t] < n0, theirs = (t) => T.part[t] >= n0;
        for (let i = 0; i < F.length; i += 2) {
          if (F[i].air) continue;
          const q = F[i], a = [q.x, q.y + 0.55, q.z];
          for (let j = i + 8; j < Math.min(F.length, i + 27); j += 3) {
            if (shut && !shut.has(i * 65536 + j)) continue;
            const dx = F[j].x - a[0], dy = F[j].y + 0.3 - a[1], dz = F[j].z - a[2], l = Math.hypot(dx, dy, dz), x = dx / l || 1e-9, y = dy / l || 1e-9, z = dz / l || 1e-9, h = R.shoot(a[0], a[1], a[2], x, y, z, l - 0.3, theirs);
            if (h >= 0 && R.shoot(a[0], a[1], a[2], x, y, z, l - 0.3, mine, true) < 0) bad.add(this.out[T.part[h]]), again.add(i * 65536 + j);
          }
        }
        if (!bad.size) return;
        shut = again;
        const all = new Map(), cnt = new Map();
        for (const p of this.out) if (p.g) all.set(p.g, (all.get(p.g) ?? 0) + 1);
        for (const p of bad) if (p.g) cnt.set(p.g, (cnt.get(p.g) ?? 0) + 1);
        const whole = new Set([...bad].filter((p) => p.g && !p.trim && !p.loose && p.id < 1000 && !SMALL.test(g.nameOf(p.id)) && !/:(foot|rocks|skirt|shrubs|wood|pines)$/.test(p.w)).map((p) => p.g));
        this.note('before the road: ' + bad.size + ' parts, ' + whole.size + ' bays');
        this.hid = (this.hid ?? 0) + bad.size;
        // a landmark is worth more than one glimpse of the road: only the parts in the way go
        this.out = this.out.filter((p) => !bad.has(p) && !(whole.has(p.g) && !this.put[p.pi]?.mark));
      }
    }
    // What spans the road rests on both its banks, or it is not built.
    spans() {
      const g = this.g, m = new Map();
      for (const p of this.out) if (p.span && p.g) (m.get(p.g) ?? m.set(p.g, []).get(p.g)).push(p);
      if (!m.size) return;
      const G = this.grid(this.out, 0.3), bad = new Set();
      for (const [no, ps] of m) {
        const B = ps.map(g.wbox), lo = [0, 2].map((j) => Math.min(...B.map((b) => b[j]))), hi = [3, 5].map((j) => Math.max(...B.map((b) => b[j]))), k = hi[0] - lo[0] > hi[1] - lo[1] ? 0 : 1, w = hi[k] - lo[k], j = k * 2;
        if (w < 16) continue;
        const rests = (b) => {
          if (b[1] <= 0.05) return true;
          for (let x = Math.floor(b[0] / 4); x <= b[3] / 4; x++) for (let z = Math.floor(b[2] / 4); z <= b[5] / 4; z++)
            for (const { p, b: q } of G.at(x * 4 + 1, z * 4 + 1)) if (p.g != no && q[0] < b[3] + 0.1 && q[3] > b[0] - 0.1 && q[1] < b[4] - 0.2 && q[4] > b[1] - 0.1 && q[2] < b[5] + 0.1 && q[5] > b[2] - 0.1) return true;
          return false;
        };
        if (!B.some((b) => b[j] < lo[k] + w * 0.3 && rests(b)) || !B.some((b) => b[j + 3] > hi[k] - w * 0.3 && rests(b))) bad.add(no);
      }
      if (bad.size) this.note('spans without a bank: ' + bad.size), (this.out = this.out.filter((p) => !bad.has(p.g)));
    }
    // Too many parts: what matters least to the driver goes first. Land, walls and roofs stay; thin plates, posts and plants go by their size from the road.
    budget(limit) {
      const g = this.g, n = this.out.length - limit;
      if (n <= 0) return 0;
      const l = [];
      for (const p of this.out) {
        const thin = p.id == BRIDGE || p.id >= 1000 || SMALL.test(g.nameOf(p.id));
        if (!thin || p.w.startsWith('pave')) continue;
        const b = g.wbox(p), d = this.nearest((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, null, 110)[1], e = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((a, b) => b - a);
        l.push([(e[0] * e[1] * (p.id >= 1000 ? 1.6 : 1) * (this.put[p.pi]?.mark ? 2 : 1)) / (d + 3) ** 1.6, p]);
      }
      l.sort((a, b) => a[0] - b[0]);
      return this.drop(new Set(l.slice(0, n).map((e) => e[1])));
    }
    // Small things that no point of the drive sees go.
    prune(all) {
      const g = this.g, ps = this.out, R = this.rays(), T = R.T, gone = new Set(), F = this.F;
      const small = (p) => p.id == BRIDGE || (all && !p.w.startsWith('land')) || /Small/.test(g.nameOf(p.id));
      ps.forEach((p, i) => {
        if (!small(p) || p.w.startsWith('pave')) return;
        const b = g.wbox(p), c = [0, 1, 2].map((j) => (b[j] + b[j + 3]) / 2), e = [0, 1, 2].map((j) => (b[j + 3] - b[j]) / 2 - 0.04), big = e.indexOf(Math.max(...e)), pts = [];
        for (const t of [-0.85, 0, 0.85]) for (let j = 0; j < 3; j++) if (j != big) for (const s of [-1, 1]) { const q = c.slice(); (q[big] += t * e[big]), (q[j] += s * (e[j] + 0.09)), pts.push(q); }
        const near = new Set();
        for (let r = 0, X = Math.floor(c[0] / 16), Z = Math.floor(c[2] / 16); r <= 6; r++) for (let a = -r; a <= r; a++) for (let z = -r; z <= r; z++) if (Math.max(Math.abs(a), Math.abs(z)) == r) for (const n of this.near.get(K2(X + a, Z + z)) ?? []) if (n % 4 == 0) near.add(n);
        for (const n of near) {
          const q = F[n];
          if ((c[0] - q.x) * q.hx + (c[2] - q.z) * q.hz < -3) continue;
          for (const s of pts) {
            const v = [q.x - s[0] + 1e-5, q.y + 0.9 - s[1] + 1e-5, q.z - s[2] + 1e-5], l = Math.hypot(...v);
            if (!R.cast(s, v.map((x) => x / l), l - 0.2, (t) => T.part[t] == i)) return;
          }
        }
        gone.add(p);
      });
      return this.drop(gone);
    }
    // Land, hill and walls that no point of the drive sees go (only on a map with too many parts). First a fan of rays from the driver's eye all along the
    // way marks what is hit; what is left is looked at once more from its own faces, so that no narrow gap stays open.
    cullUnseen(need) {
      const g = this.g, ps = this.out, R = this.rays(), T = R.T, F = this.F, seen = new Uint8Array(ps.length + 1), W = 64, H = 26, eyes = [];
      let last = -99;
      for (const q of F) if (q.s - last >= 6) eyes.push(q), (last = q.s);
      for (const q of eyes) {
        const e = [q.x - q.hx * 1.1, q.y + 0.6, q.z - q.hz * 1.1];
        for (let a = 0; a < W; a++) for (let b = 0; b < H; b++) {
          const x = ((a + ((b * 0.37) % 1)) / W - 0.5) * 3.4, y = (b + 0.5) / H * 1.5 - 0.55, dx = q.hx - q.hz * x, dz = q.hz + q.hx * x, l = Math.hypot(dx, y, dz), h = R.shoot(e[0], e[1], e[2], dx / l || 1e-9, y / l || 1e-9, dz / l || 1e-9, 190);
          if (h >= 0) seen[Math.min(ps.length, T.part[h])] = 1;
        }
      }
      const gone = [], M = [];
      ps.forEach((p, i) => { if (!seen[i] && !p.w.startsWith('pave')) M.push(i); });
      // no more than has to go: first the faces of the land deep below, last what lies on top
      const rank = (p) => (p.w.startsWith('land') ? 0 : p.w.startsWith('hill') ? 1 : 2) * 100 + (p.axis ? 0 : 60) + p.y / 4;
      M.sort((a, b) => rank(ps[a]) - rank(ps[b]));
      for (const i of M) {
        if (gone.length >= need) break;
        const p = ps[i], pts = [], b = g.wbox(p), c = [0, 1, 2].map((j) => (b[j] + b[j + 3]) / 2);
        const ways = new Set();
        for (const f of g.faces(p)) {
          if (ways.has(f.k)) continue;
          ways.add(f.k);
          const v = f.v, m = [0, 1, 2].map((j) => (v[j] + v[j + 3] + v[j + 6]) / 3 + f.n[j] * 0.06);
          pts.push([m[0] + p.x, m[1] + p.y, m[2] + p.z, f.n]);
          if (pts.length >= 6) break;
        }
        if (!pts.length) pts.push([c[0], b[4] + 0.1, c[2], null]);
        const near = [];
        for (let r = 0, X = Math.floor(c[0] / 16), Z = Math.floor(c[2] / 16); r <= 5 && near.length < 10; r++) for (let a = -r; a <= r; a++) for (let z = -r; z <= r; z++) if (Math.max(Math.abs(a), Math.abs(z)) == r) for (const n of this.near.get(K2(X + a, Z + z)) ?? []) if (n % 8 == 0) near.push(n);
        let ok = false;
        const eyes2 = near.map((n) => F[n]).filter((q) => (c[0] - q.x) * q.hx + (c[2] - q.z) * q.hz >= -3);
        for (const s of pts) {
          for (const q of eyes2) {
            const v = [q.x - s[0] + 1e-5, q.y + 0.6 - s[1] + 1e-5, q.z - s[2] + 1e-5], nn = s[3];
            if (nn && nn[0] * v[0] + nn[1] * v[1] + nn[2] * v[2] <= 0) continue;
            const l = Math.hypot(v[0], v[1], v[2]);
            if (R.shoot(s[0], s[1], s[2], v[0] / l, v[1] / l, v[2] / l, l - 0.2, null, true) < 0) { ok = true; break; }
          }
          if (ok) break;
        }
        if (!ok) gone.push(p);
      }
      this.stat = { ...(this.stat ?? {}), unseen: (this.stat?.unseen ?? 0) + Math.min(need, gone.length) };
      return this.drop(this.carried(new Set(gone.slice(0, need))));
    }
    // Nothing reaches under the game's floor, and nothing stands in the two layers over a part of the track: the rule of the land too, which
    // counts whole tiles. A wall plate at the floor goes up where a plate of its colour stands over it (one behind the other shows nothing),
    // else flat blocks behind its face take its place. What else is there is small: it goes.
    onFloor() {
      const g = this.g, E = root.TM.autodeco.engine, plates = new Map(), over = (this.lanes ??= new Set()), add = [], gone = new Set();
      if (!over.size) {
        for (const p of this.c.T.parts) if (!(p.axis | 0)) for (const [x, y, z] of E.worldTiles(p)) over.add(K(x, y + 1, z)), over.add(K(x, y + 2, z));
        for (const p of this.c.T.parts) for (const t of E.worldTiles(p)) over.delete(K(...t));
      }
      const at = (p, y) => [p.x, y, p.z, p.axis % 2 ? p.axis - 1 : p.axis].join(), flat = (p) => p.id == BLOCK && p.axis > 1 && !(p.rot % 1);
      for (const p of this.out) if (flat(p)) plates.set(at(p, p.y), p);
      for (const p of this.out) {
        const t = E.worldTiles(p);
        if (t.some((q) => over.has(K(...q)))) { gone.add(p); continue; }
        if (!t.some((q) => q[1] < 0)) continue;
        gone.add(p);
        const b = g.wbox(p), top = Math.round(b[4]);
        if (!flat(p) || top < 1 || top > 3) continue;
        const up = plates.get(at(p, p.y + 4)), q = { ...p, y: 2 };
        if (up?.color == p.color && !gone.has(up) && !this.free.hit(q)) { add.push(q); continue; }
        const a = b[3] - b[0] < 1.5 ? 0 : 2, x = a ? p.x : 0, z = a ? 0 : p.z;
        // into the wall: the way the plate's back looks, else the other
        const l = [p.axis == 2 || p.axis == 4 ? b[a + 3] - 2 : b[a] + 2, p.axis == 2 || p.axis == 4 ? b[a] + 2 : b[a + 3] - 2].map((v) => Array.from({ length: top }, (_, y) => ({ ...p, rot: 0, axis: 0, x: a ? x : Math.round(v), z: a ? Math.round(v) : z, y }))).find((l) => !l.some((q) => this.free.hit(q) || E.worldTiles(q).some((t) => over.has(K(...t)))));
        if (l) add.push(...l);
      }
      if (gone.size) this.out = this.out.filter((p) => !gone.has(p)).concat(add);
      if (add.length) this.once();
    }
    // Beside a level deck nothing rises over it that a car could touch: one tile out, up to three layers.
    beside() {
      const g = this.g, T = this.c.T, E = root.TM.autodeco.engine, near = new Set(), side = new Map();
      for (const q of this.F) if (!q.air) for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (a * a + b * b < 50) near.add(K(Math.floor(q.x) + a, Math.floor(q.y), Math.floor(q.z) + b));
      for (const [x, y, z] of T.roadTiles) {
        const p = T.parts[T.road.get(K(x, y, z))];
        if (p.axis || !(near.has(K(x, y, z)) || near.has(K(x, y + 1, z))) || T.road.has(K(x, y + 1, z)) || /Wall|Vertical|Pillar|Slope|Climb|Tilt|Bank/.test(g.nameOf(p.id))) continue;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (![0, 1, -1].some((d) => T.road.has(K(x + a, y + d, z + b)))) { const k = K2(x + a, z + b); (side.get(k) ?? side.set(k, []).get(k)).push(y); }
      }
      const n0 = this.out.length;
      this.out = this.out.filter((p) => {
        const b = g.wbox(p);
        return !E.worldTiles(p).some(([x, y, z]) => (side.get(K2(x, z)) ?? []).some((v) => y > v - 2 && y <= v + 3 && b[4] > v + 0.95 && b[0] < x + 0.95 && b[3] > x + 0.05 && b[2] < z + 0.95 && b[5] > z + 0.05));
      });
      this.stat = { ...(this.stat ?? {}), beside: n0 - this.out.length };
    }
    // The last look by whole tiles, as the land counts: what touches neither ground nor road, nor anything that does, goes.
    held() {
      const E = root.TM.autodeco.engine, at = new Map(), left = new Set(this.out), todo = [];
      const tiles = new Map(this.out.map((p) => [p, E.worldTiles(p).map((t) => t.map(Math.floor))]));
      for (const [p, l] of tiles) for (const t of l) { const k = K(...t); (at.get(k) ?? at.set(k, []).get(k)).push(p); }
      const reach = (l) => { for (const [x, y, z] of l) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const q of at.get(K(x + a, y + b, z + c)) ?? []) if (left.delete(q)) todo.push(q); };
      for (const [p, l] of tiles) if (l.some((t) => t[1] <= 0) && left.delete(p)) todo.push(p);
      for (const p of this.c.T.parts) reach(E.worldTiles(p).map((t) => t.map(Math.floor)));
      while (todo.length) reach(tiles.get(todo.pop()));
      if (left.size) this.out = this.out.filter((p) => !left.has(p));
    }
    // no trees asked for: plants go, crowns of leaves, and the trunks that carried them
    fell() {
      const g = this.g, all = this.bare, gone = [];
      this.out = this.out.filter((p) => {
        const n = p.id >= 1000 ? g.nameOf(p.id) : '';
        if (!(n ? (all ? /Palm|Bush|Tree|Pine|Cact/.test(n) : /Palm|PineT|PineS|PineG|^SceneryPine$/.test(n)) : all && p.role == 'leaf' && p.g)) return true;
        gone.push(g.wbox(p));
        return false;
      });
      const at = new Map();
      for (const b of gone) for (let x = Math.floor(b[0] / 4); x <= b[3] / 4; x++) for (let z = Math.floor(b[2] / 4); z <= b[5] / 4; z++) { const k = K2(x, z); (at.get(k) ?? at.set(k, []).get(k)).push(b); }
      if (all) this.out = this.out.filter((p) => {
        if (!p.g || !/^(dark|wood|fruit|lemon)$/.test(p.role)) return true;
        const a = g.wbox(p);
        if (a[3] - a[0] > 2.1 || a[5] - a[2] > 2.1) return true;
        return !(at.get(K2(Math.floor((a[0] + a[3]) / 8), Math.floor((a[2] + a[5]) / 8))) ?? []).some((b) => a[0] < b[3] && a[3] > b[0] && a[2] < b[5] && a[5] > b[2] && a[4] > b[1] - 0.3 && a[1] < b[4]);
      });
    }
    // stock parts only: our plants and posts are built from the game's own
    toStock() {
      const g = this.g, r = root.TM.autodeco.engine.rng(this.seed), r2 = [];
      for (const p of this.out) {
        if (p.id < 1000) { r2.push(p); continue; }
        const n = g.nameOf(p.id).replace(/^Scenery/, '');
        if (/Small|Post|Lantern|Barrel|Crate/.test(n)) continue;
        const no = p.g || ++this.bayNo;
        const b = g.wbox(p), x = Math.round((b[0] + b[3]) / 2), z = Math.round((b[2] + b[5]) / 2);
        for (const q of root.TM.autodecoNature.make(n.replace(/Tall|Big/, ''), p.color, r)) { const m = { ...q, rot: q.rot ?? 0, axis: q.axis ?? 0, x: q.x + x, y: q.y + Math.max(0, Math.round(b[1])), z: q.z + z, w: p.w, pi: p.pi, g: p.g || no, was: n, trim: true, role: p.role }; if (!this.free.hit(m)) r2.push(m); }
      }
      this.out = r2;
    }
    lay() {
      const say = this.c.progress ?? (() => {}), { W, o } = this;
      this.now = { name: 'land', seed: this.seed };
      say(0.02, 'Looking for the place of the landmark');
      this.goalAt = this.goal();
      if (this.c.goalOnly) return this;
      say(0.05, 'Shaping the land');
      this.land();
      say(0.25, 'Building along the road');
      this.putGoal();
      for (const p of this.put) if (p.sc.frame) (this.now = p), this.frames(p);
      for (const p of this.put) {
        if (p.goal || p.vista || p.extra) continue;
        this.now = p;
        const skip = this.quarters(p);
        for (const sg of [1, -1]) { const d = this.side(p, sg); if (d) this.bays(p, sg, d, false, skip.filter((g) => g[2] == sg)); }
        if (p.sc.over) this.bays(p, p.main, p.sc.over, true);
        this.fixed(p);
        this.c.tick?.();
      }
      this.vistas();
      this.lid = null;
      this.putVistas();
      say(0.42);
      const whole = new Map();
      for (const p of this.out) if (p.g) whole.set(p.g, (whole.get(p.g) ?? 0) + 1);
      // a shelf of fruit is seen once on a map
      let shop = null;
      this.out = this.out.filter((p) => !/^(fruit|lemon)$/.test(p.role) || !/:arcade$/.test(p.w) || (shop ??= p.g) == p.g);
      this.claim();
      if (o.no?.length) this.out = this.out.filter((p) => !thingsOf(o.world, p).some((k) => o.no.includes(k)));
      this.yards();
      this.twins(this.driven);
      this.cover();
      if (this.opt.dress) this.dress();
      if (o.hill) {
        // as deep as the parts allow
        const room = o.limit * 0.45;
        if (this.out.length > room) this.cullUnseen(this.out.length - room);
        const before = this.out, no = this.bayNo;
        for (const depth of o.hill.depths ?? [88, 60, 40, 26]) {
          (this.out = [...before]), (this.bayNo = no);
          this[o.hill.bands ? 'massif' : 'hill']({ ...o.hill, sink: this.W.sink, depth });
          if (this.out.length < o.limit * 1.25) break;
        }
        this.out = this.out.filter((p) => !p.hill || !this.free.hit(p));
      }
      this.yardThings();
      this.dry();
      this.whole = new Map();
      for (const p of this.out) if (p.g) this.whole.set(p.g, (this.whole.get(p.g) ?? 0) + 1);
      this.openGoal();
      this.once();
      say(0.5, 'Standing it all on the ground');
      if (this.opt.sea) this.boats();
      if (this.bare || this.noPalms) this.fell();
      // earth that reaches into the driven space goes, whatever it leaves
      this.out = this.out.filter((p) => !(p.w?.startsWith('land:') && p.w != 'land:dress') || (p.w == 'land:under' && /Slope/.test(this.g.nameOf(p.id))) || !this.free.hit(p));
      this.settle();
      this.spans();
      this.settle();
      // (pave() is left out: its plates lie half under the game's floor, where no part may be.)
      if (o.stock) this.toStock();
      this.onFloor();
      this.relief();
      this.once();
      this.settle();
      say(0.62, 'Keeping the road in view');
      this.hiders();
      if (this.out.length > o.limit * 0.97) this.cullUnseen(this.out.length - o.limit * 0.95);
      say(0.72, 'Smoothing the faces');
      this.planes();
      this.settle();
      this.budget(o.limit);
      this.settle();
      say(0.9);
      if (this.planes()) this.settle();
      this.offRoad();
      this.lastLook();
      this.openGoal();
      this.settle();
      // what is left of a boat, a stall or a shed after all the cutting is no boat
      const left = new Map();
      for (const p of this.out) if (p.g) left.set(p.g, (left.get(p.g) ?? 0) + 1);
      this.out = this.out.filter((p) => { if (!p.g || this.put[p.pi]?.goal) return true; const a = whole.get(p.g) ?? 0, b = left.get(p.g); return !(/:boat/.test(p.w) ? b < a * 0.8 : a >= 6 && a <= 60 && b < a * 0.35); });
      this.onFloor();
      this.beside();
      this.settle();
      if (this.planes()) this.settle();
      this.oneColour();
      this.held();
      say(1);
      return this;
    }
  }

  // ==== what stands there ============================================================================================
  // The names of the scenes and of their groups tell what each is. key: the words of the prompt's reader.
  const STANDS = {
    canyon: { temple: /:temple$/, tower: /:beacon(-24)?$/, house: /^(city|city-open|houserow)$/, walls: /^citywall/, tunnel: /^hall/, bridge: /^bridge$|^vista:bridge$/, gate: /^gate|^vista:gate$/ },
    cliffroad: { lighthouse: /:light$|^(point|lightbend)$/, house: /^(village|strand):(houses|upper)$|:home$|:town[LR\d]$|^hill:house$/, boat: /:(boat\d+|hull)$/, ship: /:ship$/, viaduct: /^viaduct:arcade$/, bridge: /^(narrows|viaduct:arcade)$/, arch: /^(arch|viaduct:arcade)$/, tunnel: /:gallery$|^gallery$|^cave:mouth$/, church: /^chapel$/, tower: /^vista:leap$|^crownlight:leap$|^homelight:leap$/ },
    oldtown: { house: /:(gable|balcony|tall|tier\d|portico|oriel|lshape|court|farm|arcade|low|walk\d|uppertown|tall[LR]|back[LR]|arcade[LR])$|^passage:house$|^hill:house$/, church: /:church$|^(vista|goalhigh|goal):(chapel|convent)$/, tower: /:(tower|towers|uppertown)$/, market: /:(market2?|stall)$/, bridge: /:(span|arches)$/, arch: /:(span|arches)$/, walls: /^rampart:wall$|:townwall$/, gate: /:gate$/, tunnel: /^(passage:house|vault:ribs)$/ },
    winterfort: { castle: /:(keep|donjon)$/, tower: /:(tower|towers|turret|endtower|donjon|beacon|belltower|oldtower)$/, walls: /:(wall|outwall|ward|crown|hall|farwall)$/, house: /:(houses|hut)$/, church: /:(chapel|spire)$/, bridge: /^(footbridge:bridge|aqueduct:aqueduct)$/, aqueduct: /^aqueduct:/, arch: /^aqueduct:/, boat: /:ferry$/, ship: /:ferry$/, gate: /:gate$/, ruin: /^(breach:breach|ribs:rib|oldtower:keep|quiet:oldtower)$|:ruin$/ },
  };
  const SAME = { village: 'house', row: 'house', roofs: 'house', city: 'house', mountains: 'hills', mesa: 'cliffs' }, // told by another thing
    CALLED = { lighthouse: 'lighthouse/s', temple: 'temple/s', castle: 'castle/s', church: 'church/es', market: 'market/s', ruin: 'ruins', viaduct: 'viaduct/s', aqueduct: 'aqueduct/s', house: 'house/s', tower: 'tower/s', walls: 'walls', gate: 'gate/s', bridge: 'bridge/s', tunnel: 'covered way/s', ship: 'ship/s', boat: 'boat/s', water: 'water', cliffs: 'rock walls', hills: 'hills', trees: 'trees', pines: 'pines', palms: 'palms' },
    PLANTS = [['palms', /Palm/], ['pines', /Pine/], ['trees', /Tree/], ['cacti', /Cact/], ['rocks', /Boulder|Rock/]];
  const thingsOf = (world, p) => (p.g && p.w ? Object.keys(STANDS[world] ?? {}).filter((k) => STANDS[world][k].test(p.w)) : []);
  // Counted on the finished map: key -> how many. A group counts while half of it stands; groups that touch are one thing, houses are not.
  const standing = (L, world) => {
    const g = L.g, n = {}, groups = new Map(), sorts = new Map(), add = (k, v = 1) => (n[k] = (n[k] ?? 0) + v);
    let wet = 0, top = 0;
    for (const p of L.out) {
      if (p.role == 'water' || /Water/.test(g.nameOf(p.id))) wet++;
      if (!p.g) { top = Math.max(top, p.y); }
      const name = p.was ?? (p.id >= 1000 ? g.nameOf(p.id) : null), sort = name && PLANTS.find((q) => q[1].test(name))?.[0];
      if (sort) p.was ? (sorts.get(sort) ?? sorts.set(sort, new Set()).get(sort)).add(p.g) : add(sort);
      if (p.g) (groups.get(p.g) ?? groups.set(p.g, []).get(p.g)).push(p);
    }
    for (const [k, s] of sorts) add(k, s.size);
    const boxes = {};
    for (const [no, l] of groups) {
      const ks = thingsOf(world, l[0]);
      if (!ks.length || l.length < 0.5 * (L.whole?.get(no) ?? 0)) continue;
      const B = l.map(g.wbox), b = [0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min : Math.max)(...B.map((q) => q[i])));
      for (const k of ks) {
        const near = k == 'house' ? [] : (boxes[k] ??= []).filter((q) => q[0] < b[3] + 6 && q[3] > b[0] - 6 && q[2] < b[5] + 6 && q[5] > b[2] - 6);
        for (const q of near) boxes[k].splice(boxes[k].indexOf(q), 1);
        (boxes[k] ??= []).push([0, 1, 2, 3, 4, 5].map((i) => (i < 3 ? Math.min : Math.max)(b[i], ...near.map((q) => q[i]))));
      }
    }
    for (const k in boxes) add(k, boxes[k].length);
    if (wet >= 16) n.water = 1;
    if (top >= 12) n.hills = 1;
    if (/canyon|cliffroad/.test(world) && top >= 10) n.cliffs = 1;
    // a fort of walls and towers is a castle too, without a keep
    if (world == 'winterfort' && !n.castle && n.walls >= 2 && n.tower >= 2) n.castle = 1;
    return { n, boxes };
  };
  // What the player is told: what he asked for first, then what the world is known by. n: the counts
  const tellOf = (n, must) => {
    const l = [...new Set([...must.map((k) => SAME[k] ?? k), ...Object.keys(CALLED)])].filter((k) => CALLED[k] && n[k] > 0 && !(k == 'hills' && n.cliffs && !must.includes('hills') && !must.includes('mountains')));
    return l.slice(0, Math.max(6, must.length)).map((k) => { const [a, s] = CALLED[k].split('/'); return n[k] > 1 && s ? a + s : a; }).join(', ');
  };
  const TITLES = { canyon: (n) => (n.house ? 'City in the canyon' : n.temple ? 'Temple in the canyon' : 'Road through the canyon'), cliffroad: (n) => (n.lighthouse ? 'Road to the lighthouse' : n.house ? 'Village on the cliffs' : 'Road along the cliffs'), oldtown: (n) => (n.house ? 'Hill town' : 'Green hills'), winterfort: (n) => (n.castle ? 'Frozen fort' : 'Frozen walls') };

  // ==== the story ====================================================================================================
  // Reads the road in stretches and chooses which scene stands where: a search over the whole way at once, so that every scene stands where it fits
  // (shape, width, height, room), ends where a bend begins, meets its neighbour at one height, and the drive goes opening, travel, passage, reveal, goal.
  const NOT = { bridge: /bridge|aqueduct|viaduct|narrows|arch$/, aqueduct: /aqueduct/, viaduct: /viaduct/, arch: /arch$/, house: /village|street|houserow|city|market|lowside|outskirts|terrace|farm/, village: /village|street|^city|houserow|market|square/, market: /market/, water: /pool|oasis|harbour|boat|cove|haven|watergate/, boat: /boat|harbour|haven/, ship: /boat|harbour|haven/, castle: /keep|donjon|court|curtain/, tower: /tower|keep|beacon|lookout/, lighthouse: /point|lightbend/, church: /chapel|convent|cloister/, ruin: /breach|ribs|oldtower/, gate: /gate/, tunnel: /passage|hall|gallery|vault|arch$/, temple: /goal|columns/, walls: /wall|rampart|curtain/ };
  // What each world can show for what somebody asks: scenes to prefer, or '' for what is there anyhow. What is not in the list it cannot serve.
  const SHOWS = {
    canyon: { cliffs: '', mesa: 'mesas', mountains: '', hills: '', temple: 'goal|columns|hall', city: '', village: 'city|houserow', house: 'city|houserow', palms: 'oasis|avenue', water: 'oasis|pool', bridge: 'bridge', arch: 'bridge', tunnel: 'hall', walls: 'citywall', castle: 'citywall', tower: 'beacon' },
    cliffroad: { cliffs: '', hills: '', trees: '', water: 'harbour|cove', boat: 'harbour|boatyard', lighthouse: 'point|lightbend', village: 'village', house: 'village', bridge: 'viaduct|narrows', viaduct: 'viaduct', arch: 'arch|viaduct', tunnel: 'gallery|arch', church: 'chapel' },
    oldtown: { hills: '', trees: '', village: '', house: '', roofs: '', row: 'street', market: 'market|square', church: 'convent|chapel', tower: 'lookout|convent', bridge: 'farbridge', arch: 'farbridge', tunnel: 'passage', walls: 'rampart|townwall', cliffs: 'climb' },
    winterfort: { village: 'wards|lists', house: 'wards', castle: '', walls: '', tower: '', mountains: '', pines: 'firwood|avenue', trees: 'firwood|avenue', bridge: 'footbridge|aqueduct', arch: 'aqueduct', aqueduct: 'aqueduct', church: 'chapel|cloister', water: 'harbour|watergate', boat: 'harbour', tunnel: 'vault|gallery', ruin: 'breach|ribs|oldtower' },
  };
  // what a world is made of: who says no to it wants another world
  const IS = { canyon: ['cliffs', 'mountains', 'temple', 'rocks', 'tunnel'], cliffroad: ['cliffs', 'water', 'lighthouse', 'rocks', 'hills'], oldtown: ['village', 'house', 'hills', 'tower', 'church'], winterfort: ['castle', 'walls', 'tower', 'mountains', 'snow'] };
  // moods that ask for nothing a world has not
  const MOODS = /^(calm|cozy|detailed|busy|varied|modest|epic|daytime|deepsnow|abandoned)$/;
  // the wish of the prompt box, in the words of either form of the reader: {must, no}
  // A word like desert or harbour brings things along nobody named (cacti, piers): those the world may lack.
  const ALONG = /^(cacti|rocks|narrow|pier|lamp|lights|treasure|palms|signs|roofs|walls)$/, WILD = /^(trees|pines|palms|cacti|rocks|hills|mountains|flat)$/;
  const heard = (wish) => {
    const l = Array.isArray(wish?.must) ? wish.must.map((m) => m.key ?? m) : wish?.want instanceof Map ? [...wish.want.keys()] : [], said = (wish?.heard ?? []).join(' ').toLowerCase();
    return { must: [...new Set(l)].filter((k) => !ALONG.test(k) || said.includes(k.slice(0, 4))), no: [...new Set([...(wish?.avoid ?? []), ...(wish?.no ?? [])])] };
  };
  class Story {
    constructor(road, W, o) {
      Object.assign(this, { road, W, o, F: road.f, len: road.len, g: shapes() });
      const F = road.f, cols = road.T.roadCols;
      let land = -99;
      F.forEach((q, i) => { if (q.air) land = q.s; q.landing = q.s - land < 14 && !q.air; });
      // room beside the road, until another road
      this.room = F.map((q) => [-1, 1].map((sg) => {
        const [nx, nz] = road.normal(q, sg), w = sg > 0 ? q.R : q.L;
        for (let e = 3; e < 60; e += 2) { const r = cols.get(K2(Math.floor(q.x + nx * (w + e)), Math.floor(q.z + nz * (w + e)))); if (r && r[1] > q.y - 14 && r[0] < q.y + 16) return e; }
        return 60;
      }));
      this.fits = new Map();
      this.wish = o.want?.length ? new RegExp(o.want.join('|')) : null;
      this.clears = new Map();
      this.names = Object.keys(W.base).filter((n) => W.scenes[n] && !this.unwanted(n));
      this.scale = Math.max(1, this.len / 420);
      this.goals = !!W.goals?.length;
      this.locks = this.rides();
    }
    // Where the road itself asks for a scene: rides, pipes, loops, jumps, and the last stretch before the goal. In steps of 4 tiles, the more important first.
    rides() {
      const { W, F, road } = this, R = W.rides, STEP = 4, M = Math.max(1, Math.round(this.len / STEP)), own = new Array(M).fill(null), out = [];
      if (!R) return out;
      const fit = (names, s) => {
        const q = F[(s.a + s.b) >> 1], y = Math.min(q.y, F[s.a].y, F[s.b].y), h = F.slice(s.a, s.b + 1).filter((q) => q.r).map((q) => q.r.top - q.r.foot).sort((a, b) => a - b), high = s.high ?? h[h.length >> 1] ?? 0;
        const ok = (names ?? []).filter((n) => {
          const sc = W.scenes[n];
          if (!sc || this.unwanted(n)) return false;
          if (s.kind == 'wall' && !sc.frame && sc.width && (s.width < sc.width[0] - 1 || s.width > sc.width[1] + 6)) return false;
          if (sc.need && (high < sc.need[0] - 1 || high > sc.need[1] + 1)) return false;
          return !sc.high || (y >= sc.high[0] - 1.5 && y <= sc.high[1] + 3);
        });
        return ok[0] ?? null;
      };
      const rank = { loop: 0, climb: 1, wall: 2, bowl: 3, pipe: 3, jump: 4 };
      const lay = (n, from, to, main, soft) => { const a = Math.max(0, Math.round(from / STEP)), b = Math.min(M, Math.max(a + 2, Math.round(to / STEP))), L = { n, main: main || (hash(this.o.seed, a, n.length) < 0.5 ? 1 : -1) }; for (let i = a; i < b; i++) if (!own[i]) own[i] = L; };
      for (const s of [...road.shapes].sort((a, b) => rank[a.kind] - rank[b.kind])) {
        const n = rank[s.kind] == null ? null : fit(R[s.kind], s);
        if (!n) continue;
        if (s.kind == 'jump') { lay(n, s.from - 8, s.to + 8); if (R.landing) lay(R.landing, s.to + 6, s.to + 22); }
        else if (s.kind == 'pipe' && R.mouth) lay(R.mouth, s.from, s.from + 12), lay(n, s.from + 12, s.to);
        else lay(n, s.from - (s.kind == 'wall' ? 0 : 2), s.to + (s.kind == 'wall' ? 0 : 2), s.side);
        if (s.kind == 'loop' && R.before) lay(R.before, s.from - 24, s.from - 2);
      }
      // the last stretch leads to the goal
      const q = F.at(-1), g = W.goals?.find((g) => !g.climb && q.y >= g.high[0] && q.y <= g.high[1]), n = g?.approach && (typeof g.approach == 'string' ? g.approach : g.scene), sc = W.scenes[n];
      if (sc && !this.unwanted(n)) {
        let a = M;
        while (a > 0 && !own[a - 1] && (M - a) * STEP < 60) a--;
        const l = F.slice(this.road.i(a * STEP)), w = l.map((q) => q.L + q.R).sort((x, y) => x - y)[l.length >> 1] ?? 0;
        if ((M - a) * STEP >= 14 && w <= (sc.width?.[1] ?? 99) + 4) lay(n, a * STEP, this.len);
      }
      for (let i = 0; i < M; ) { let j = i; while (j < M && own[j] === own[i]) j++; if (own[i]) out.push({ ...own[i], a: i, b: j }); i = j; }
      // a gap too short for a scene belongs to its neighbour, a stump of a scene too
      const long = out.filter((l) => l.b - l.a >= 2);
      long.forEach((l, i) => { const p = long[i - 1]; if (p ? l.a - p.b < 3 : l.a < 3) p ? (p.b = l.a) : (l.a = 0); });
      const z = long.at(-1);
      if (z && M - z.b < 3) z.b = M;
      return long;
    }
    unwanted(n) {
      for (const k of this.o.no ?? []) if (NOT[k]?.test(n)) return true;
      return false;
    }
    side(sc, key) { return sc[key]?.land ?? sc.both?.land ?? this.W.floor; }
    height(land, d) {
      const l = land?.find((s) => d >= s[0] && d < s[1]) ?? land?.at(-1);
      if (!l || d >= l[1] + 8) return 0;
      const u = l[2];
      return u == 'sea' ? -2 : u?.cyc ? u.cyc[0] : Array.isArray(u) ? (u[0] + u[1]) / 2 : u;
    }
    // how well a scene suits each sample, added up along the road
    fit(n, main) {
      const key = n + main;
      let f = this.fits.get(key);
      if (f) return f;
      const sc = this.W.scenes[n], can = new Set(sc.road ?? ['straight']), F = this.F, [w0, w1] = sc.width ?? [0, 99], [h0, h1] = sc.high ?? [0, 99], deep = (k) => Math.min(22, Math.max(8, ...(sc[k]?.land ?? sc.both?.land ?? [[0, 8]]).map((l) => l[1]), sc[k]?.bays || sc.both?.bays ? Math.min(20, sc.depth ?? 12) : 0));
      const dm = deep('main'), dn = deep('other');
      f = new Float64Array(F.length + 1);
      for (let i = 0; i < F.length; i++) {
        const q = F[i], ds = i ? q.s - F[i - 1].s : 0;
        let v = -1;
        if (q.kind == 'left' || q.kind == 'right') {
          const inn = (q.kind == 'right') == main > 0;
          v = can.has('turn') || can.has(inn ? 'turn-in' : 'turn-out') || can.has(q.tight ? 'turn-tight' : 'turn-gentle') ? 1 : can.size == 1 ? -2.2 : -1.2;
          if (v > 0 && can.has(inn ? 'turn-in' : 'turn-out')) v = 1.25;
        } else if (q.kind == 'up' || q.kind == 'down') v = can.has('slope') || can.has(q.kind) ? 1 : -0.7;
        else if (q.kind == 'straight') v = can.has('straight') ? 1 : q.landing && can.has('landing') ? 1 : -0.8;
        else v = can.has(q.kind) ? 1.3 : q.kind == 'jump' ? 0.1 : 0.35;
        if (q.landing && can.has('landing')) v += 0.4;
        const w = q.L + q.R;
        if (!q.air && (w < w0 - 1 || w > w1 + 1.5)) v -= 1.3;
        if (q.y < h0 - 0.5) v -= Math.min(1.5, 0.4 + (h0 - q.y) * 0.15);
        if (q.y > h1 + 1) v -= h1 >= 30 ? Math.min(0.4, (q.y - h1) * 0.02) : Math.min(1.8, 0.6 + (q.y - h1) * 0.15);
        const r = this.room[i], a = r[main > 0 ? 1 : 0], b = r[main > 0 ? 0 : 1];
        v -= Math.max(0, 1 - a / (dm * 0.8)) * 1.1 + Math.max(0, 1 - b / (dn * 0.8)) * 0.7;
        f[i + 1] = f[i] + v * ds;
      }
      this.fits.set(key, f);
      return f;
    }
    // how free of road the ground is where a landmark would stand, seen from station s: 0 to 1
    clear(n, main, i, shift = 0) {
      const key = n + main + ':' + i + ':' + shift;
      let v = this.clears.get(key);
      if (v != null) return v;
      const sc = this.W.scenes[n], q = this.F[i], k = q.k, d = DIR[k], cols = this.road.T.roadCols;
      let shape = (this.shape ??= new Map()).get(n + main);
      if (!shape) {
        const at = new Set();
        for (const [key, m] of [['main', main], ['other', -main], ['over', 0], ['both', 1], ['both', -1]]) for (const w of ['last', 'once', ...(this.W.marks[n] ? ['bays', 'first'] : [])]) for (const b of sc[key]?.[w] ?? []) for (const t of [b.put, ...(b.alt ?? [])]) for (const p of this.g.list(t)) if (p.a > 5) at.add(Math.round((m ? m * (p.o + 3) : p.o) / 3) * 1000 + Math.round((p.a - (w == 'last' ? b.len || 0 : 0)) / 3));
        shape = [...at].map((v) => { const o = Math.round(v / 1000); return [o * 3, (v - o * 1000) * 3]; });
        this.shape.set(n + main, shape);
      }
      let bad = 0;
      for (const [o, a0] of shape) {
        const a = a0 + shift, x = Math.floor(q.x + d[0] * a - d[1] * o), z = Math.floor(q.z + d[1] * a + d[0] * o);
        if (cols.has(K2(x, z)) || cols.has(K2(x + 2, z)) || cols.has(K2(x - 2, z)) || cols.has(K2(x, z + 2)) || cols.has(K2(x, z - 2))) bad++;
      }
      this.clears.set(key, (v = shape.length ? 1 - bad / shape.length : 1));
      return v;
    }
    // landmarks on the axis where a straight ends, before anything else is chosen
    marks() {
      const { F, W, o } = this, L = [];
      let end = this.road.i(this.len - 3);
      while (!F[end].on && this.len - F[end].s < 14) end--;
      const cand = [];
      for (let i = 0; i < F.length; i += 3) if (F[i].on && !F[i].air) cand.push(i);
      if (F[end].on) cand.push(end);
      for (const n in W.marks) {
        if ((this.goals && (W.marks[n][1] == 'end' || W.alike?.includes(n))) || this.unwanted(n) || !W.scenes[n]) continue;
        const [worth, where] = W.marks[n], sc = W.scenes[n];
        for (const i of cand) {
          const q = F[i], last = i == end;
          if ((where == 'end' && !last) || (where == 'mid' && q.s > this.len - 30)) continue;
          if (this.goals ? q.s < 40 || q.s > this.len - 70 : !last && (q.s < 40 || q.s > this.len - 25)) continue;
          let run = 0;
          for (let j = i; j >= 0 && F[j].on && F[j].k == q.k && Math.abs(F[j].x * DIR[q.k][1] - F[j].z * DIR[q.k][0] - (q.x * DIR[q.k][1] - q.z * DIR[q.k][0])) < 6; j--) run = q.s - F[j].s;
          if (run < (last ? 0 : 18)) continue;
          // where the straight ends, not in its middle
          let on = 0;
          for (let j = i; j < F.length && F[j].on && F[j].k == q.k; j++) on = F[j].s - q.s;
          if (!last && (on > 14 || on < 1)) continue;
          const [h0, h1] = sc.high ?? [0, 99];
          if (q.y < h0 - 1 || q.y > h1 + 6) continue;
          for (const main of [1, -1]) {
            let shift = 0, c = this.clear(n, main, i);
            if (where != 'mid') for (const t of [8, 14, 20, 28, 36]) if (c < 0.97) { const e = this.clear(n, main, i, t); if (e > c + 0.02) (c = e), (shift = t); }
            if (c < (last ? 0.9 : 0.97)) continue;
            L.push({ scene: n, from: q.s, to: Math.min(this.len, q.s + 2), main, mark: true, shift, v: worth - shift * 0.12 + Math.min(run, 70) / 10 + (last ? 6 : 0) - (1 - c) * 30 + hash(o.seed, i, n.length) * 1.5 + (this.wish?.test(n) ? 8 : 0) });
          }
        }
      }
      L.sort((a, b) => b.v - a.v);
      const out = [], far = Math.max(110, this.len / 7), cost = (p) => ((W.scenes[p.scene].parts ?? 800) * (W.scenes[p.scene].len ?? 8)) / 10;
      let spent = 0;
      for (const p of L) {
        if (out.some((q) => Math.abs(q.from - p.from) < far)) continue;
        if (out.filter((q) => q.scene == p.scene).length >= 1 + Math.floor(this.scale / 2) || out.length >= 1 + Math.round(2 * this.scale)) continue;
        out.push(p), (spent += cost(p));
      }
      return out;
    }
    plan() {
      const { F, W, o, len } = this, STEP = 4, M = Math.max(1, Math.round(len / STEP)), at = (n) => (n >= M ? F.length - 1 : this.road.i(n * STEP)), idx = Array.from({ length: M + 1 }, (_, n) => at(n));
      const marks = this.marks(), room = (o.limit * 0.86) / Math.max(1, len / 10); // parts for ten tiles
      const bendAt = (i) => !F[i].on && F[Math.max(0, i - 4)].kind == F[i].kind && F[Math.min(F.length - 1, i + 4)].kind == F[i].kind && !F[Math.max(0, i - 4)].on && !F[Math.min(F.length - 1, i + 4)].on;
      const locks = this.locks, info = [...this.names, ...new Set(locks.map((l) => l.n).filter((n) => !W.base[n]))].map((n) => {
        const sc = W.scenes[n], [weight, a, b, most, role] = W.base[n] ?? [1, 8, 60, 0, 't'], unit = sc.len ?? 4, prof = {};
        for (const k of ['main', 'other']) prof[k] = [1, 4, 8, 12].map((d) => this.height(this.side(sc, k), d));
        // each seed likes some scenes more than others: so two maps of one road do not tell the same story
        const taste = this.wish?.test(n) ? 0.8 : (hash(this.o.seed, n.length * 5 + n.charCodeAt(0), n.charCodeAt(n.length - 1)) - 0.5) * 1.1;
        return { n, sc, weight: weight + taste, a: Math.ceil(a / STEP), b: Math.max(Math.ceil(a / STEP), Math.floor(b / STEP)), most: most ? Math.ceil(most * this.scale) : 0, role, prof, unit, parts: sc.parts ?? 250 };
      });
      const BEAM = 14, beam = Array.from({ length: M + 1 }, () => []);
      beam[0].push({ v: 0, prev: null, e: null, n: 0 });
      const SWITCH = 13; // each change of scene costs: few long scenes hold a map together
      const cuts = idx.map((i, n) => (n == 0 || n == M ? 0 : bendAt(i) ? -9 : F[Math.max(0, i - 3)].kind != F[Math.min(F.length - 1, i + 3)].kind ? 3 : 0));
      for (let n = 0; n < M; n++) {
        const B = beam[n].sort((a, b) => b.v - a.v).slice(0, BEAM);
        if (!B.length) continue;
        const past = B.map((s) => {
          const uses = new Map(), last = new Map(), same = { 1: 0, [-1]: 0 };
          let quiet = 99;
          for (let q = s, c = 0; q?.e; q = q.prev, c++) {
            uses.set(q.e.n, (uses.get(q.e.n) ?? 0) + 1);
            if (!last.has(q.e.n)) last.set(q.e.n, q.end);
            if (q.e.role.includes('p') && quiet == 99) quiet = (n - q.end) * STEP;
            if (c < 3) same[q.main]++;
          }
          return { uses, last, same, quiet };
        });
        const lock = locks.find((l) => l.a == n), next = locks.find((l) => l.a > n)?.a ?? 1e9;
        if (lock) {
          const e = info.find((e) => e.n == lock.n);
          for (const s of B) beam[lock.b].push({ v: s.v + (lock.b - lock.a) * STEP, prev: s, e, main: lock.main, start: n, end: lock.b });
          continue;
        }
        // the last way on: a simple scene as far as the next fixed one, however badly it fits; so every road has its finish
        for (const e of info) if (W.base[e.n] && /^[st]+$/.test(e.role)) for (const s of [...B].slice(0, 3)) {
          const m = Math.min(M, next, n + e.b);
          beam[m].push({ v: s.v - 45 - (this.fit(e.n, s.main || 1)[idx[m] + 1] - this.fit(e.n, s.main || 1)[idx[n] + 1] < 0 ? 15 : 0) - (s.e?.n == e.n ? 14 : 0), prev: s, e, main: s.main || 1, start: n, end: m });
        }
        for (const e of info)
          for (const main of [1, -1]) {
            if (!W.base[e.n]) continue;
            const f = this.fit(e.n, main), i0 = idx[n];
            const short = next - n < e.a && next - n >= 3 && !/[pgr]/.test(e.role), seam = B.map((s) => (s.e ? [1, -1].map((sg) => {
              const A = s.e.prof[sg == s.main ? 'main' : 'other'], C = e.prof[sg == main ? 'main' : 'other'];
              let mx = 0;
              for (let k = 0; k < 4; k++) mx = Math.max(mx, Math.abs(A[k] - C[k]) * (k < 3 ? 1 : 0.6));
              return Math.max(0, mx - 4) * 0.7;
            }) : null));
            for (let L = short ? next - n : e.a; L <= e.b || (n + L == M && L <= e.b + 2); L++) {
              const m = n + L;
              if (m > M || m > next) break;
              if ((M - m > 0 && M - m < 3) || (next - m > 0 && next - m < 3)) continue; // no stump at the end
              const i1 = idx[m], tiles = F[i1].s - F[i0].s, fit = (f[i1 + 1] - f[i0 + 1]) / Math.max(1, tiles);
              if (fit < -0.9 && !(m == next && L <= 6)) continue;
              let v = (short ? -10 : 0) + tiles * (Math.min(1.1, fit) - Math.max(0, 0.45 - fit) + 0.45 * (e.weight - 1)) + cuts[m] - Math.max(0, e.parts / room - 1) * tiles * 0.55 + hash(o.seed * 31 + n, e.n.length * 7 + e.n.charCodeAt(0) + e.n.charCodeAt(e.n.length - 1), L * 2 + main) * 5 - SWITCH;
              // whole units of a composed stretch, not half a house row
              if (e.unit >= 12) v -= Math.abs(tiles / e.unit - Math.max(1, Math.round(tiles / e.unit))) * 6;
              if (n == 0) v += e.role.includes('o') ? 14 : -4;
              else if (e.role == 'o') v -= 8;
              if (m == M) v += e.role.includes('g') ? 16 : e.role.includes('r') ? 5 : e.role == 'p' ? -10 : 0;
              else if (e.role == 'g') continue;
              if (/^(point|haven|lightbend)$/.test(e.n)) { const c = this.clear(e.n, main, i1); if (c < 0.85) continue; v += (c - 0.97) * 90; }
              for (let b = 0; b < B.length; b++) {
                const s = B[b], { last, quiet } = past[b], uses = past[b].uses.get(e.n) ?? 0, same = past[b].same[main], near = uses && n - last.get(e.n) < 40 ? 1 - (n - last.get(e.n)) / 40 : 0;
                let w = s.v + v;
                const before = s.e;
                if (before) {
                  if (before.n == e.n) w -= 14;
                  if (before.role.includes('p') && e.role.includes('p')) w -= 12;
                  if (before.role.includes('p') && e.role.includes('r')) w += 6;
                  (w -= seam[b][0]), (w -= seam[b][1]);
                }
                if (e.most && uses >= e.most) continue;
                w -= near * 12 + uses * (4 / this.scale) + (same == 3 ? 5 : 0);
                if (e.role.includes('p') && quiet > 50) w += 4;
                beam[m].push({ v: w, prev: s, e, main, start: n, end: m });
              }
            }
          }
        // keep the lists short
        for (let m = n + 1; m <= Math.min(M, n + 18); m++) if (beam[m].length > 400) beam[m] = beam[m].sort((a, b) => b.v - a.v).slice(0, 40);
      }
      // the best one that reaches the finish; else the furthest, and simple scenes from there
      let m = M;
      while (m > 0 && !beam[m].length) m--;
      let s = beam[m].sort((a, b) => b.v - a.v)[0];
      const put = [];
      if (m < M && !put.length) put.push({ scene: info.find((e) => e.role.includes('s'))?.n ?? info[0].n, from: F[idx[m]].s, to: len, main: 1 });
      for (; s?.e; s = s.prev) put.unshift({ scene: s.e.n, from: F[idx[s.start]].s, to: F[idx[s.end]].s, main: s.main, role: s.e.role });
      const high = W.rides?.all?.filter((n) => W.scenes[n] && !this.unwanted(n) && F.filter((q) => q.y >= 8).length > 30).map((n) => ({ scene: n, from: 0, to: len, main: 1, extra: true })) ?? [];
      return { put: [...put, ...marks.map(({ v, ...p }) => p), ...high], marks, worth: (beam[M][0]?.v ?? -99) / len, own: locks.reduce((n, l) => n + (l.b - l.a), 0) / M };
    }
  }

  // ==== the whole map ================================================================================================
  // Which world suits a wish: its name, or null when none of the four can honestly be what was asked for (the land of old makes that).
  // How well a world's scenes fit this road: the worth of its best story per tile, and how well its landmark is seen before the finish.
  function fits(w, T, S, seed = 1) {
    const W = root.TM_SCENES.worlds[w], road = new Road({ T, S, ownFrame: W.opt?.ride }), t = new Story(road, W, { seed, no: [], want: [], limit: LIMIT[3] }).plan();
    const G = new Lay({ T, S }, road, { W, pal: W.palettes[0], put: t.put, seed, limit: LIMIT[2], precision: 2, hill: null }).goal();
    return { story: t.worth, goal: G?.share ?? 0, times: G?.glimpses.length ?? 0, v: t.worth + (G ? 0.6 * Math.min(1, G.share * 1.6) + 0.05 * Math.min(3, G.glimpses.length) : 0) };
  }
  // scene: the player's choice in the panel. Town and castles are two worlds each; creatures live in none.
  function world(theme, wish, seed = 1, T, S, scene = 'any') {
    const D = root.TM_SCENES?.worlds, OF = { town: ['oldtown'], old: ['winterfort', 'canyon'] };
    if (!D || (scene && scene != 'any' && !OF[scene])) return null;
    const names = Object.keys(D).filter((w) => !OF[scene] || OF[scene].includes(w)), th = (w) => (w == 'cliffroad' ? ['meadow', 'autumn'] : [D[w].theme]);
    if (!wish) { const of = names.filter((w) => th(w).includes(theme)); if (of.length > 1 && T && S) { const v = of.map((w) => [fits(w, T, S, seed).v + (D[w].bias ?? 0) + hash(seed, w.length) * 0.08, w]); return v.sort((a, b) => b[0] - a[0])[0][1]; } return of.length > 1 ? ((seed >>> 0) % 4 == 2 ? 'cliffroad' : of.find((w) => w != 'cliffroad')) : of[0] ?? null; } // the coast is the weakest of the four on a road of pipes: every fourth seed
    if (wish.isCity || wish.city || wish.sections?.length || wish.colours?.all?.length || wish.kind == 'wild') return null;
    // what only the land keeps: nothing but one thing, a number, a size, a colour, a place on the way, room beside the road, very little
    const c = wish.colours ?? {}, own = (wish.must ?? []).filter?.((m) => m.asked) ?? [];
    if (wish.only || wish.light || wish.amount == 'least' || wish.clear != null || wish.water == 'most' || (wish.trees == 'many') || (wish.moods ?? []).some((m) => !MOODS.test(m))) return null;
    if (!wish.place && (c.ground || c.trees || c.accents?.length || c.walls?.length)) return null;
    if (own.some((m) => m.n || m.where || m.least || m.max || (m.size && !(m.size > 0 && m.key == 'castle')) || (m.colour && !(m.key == 'roofs' && m.colour == 33)))) return null;
    const FITS = { timber: 'oldtown', castle: 'winterfort', sandstone: 'canyon', italy: 'oldtown', jordan: 'canyon', old: 'oldtown' }, marks = [wish.style, wish.place, wish.look].filter(Boolean);
    if (marks.some((m) => !FITS[m])) return null; // another country's or age's look: the land has those
    const only = marks.map((m) => FITS[m]);
    const { must, no } = heard(wish), asked = wish.theme;
    if (wish.ruin && !wish.place) must.push('ruin');
    const l = must.length && must.every((k) => WILD.test(k)) ? [] : names.filter((w) => only.every((o) => o == w) && (!asked || th(w).includes(asked)) && must.every((k) => SHOWS[w][k] !== undefined) && !IS[w].some((k) => no.includes(k)));
    if (!l.length) return null;
    // the world where most of it stands of itself, then the theme of the map, then the dice
    const v = (w) => must.reduce((n, k) => n + (SHOWS[w][k] === '' ? 3 : SHOWS[w][k].split('|').some((x) => D[w].marks[x]) ? 2 : 1), 0) + (th(w).includes(theme) ? 1.5 : 0) + hash(seed, w.length) * 0.5 - (w == 'cliffroad' ? 0.15 : 0); // the coast needs a road without many pipes to look its best: one summer map in four
    return l.sort((a, b) => v(b) - v(a))[0];
  }
  // c: {world, T, S, seed, precision, driven, stock, no: [..], want: [..], progress(share, text), track env}
  function plan(c) {
    const D = root.TM_SCENES, W = D.worlds[c.world], g = shapes(), limit = LIMIT[c.precision ?? 2] * 0.985;
    const road = new Road({ ...c, ownFrame: W.opt?.ride }), said = heard(c.wish), no = [...new Set([...(c.no ?? []), ...said.no])], want = [...(c.want ?? []), ...said.must.map((k) => SHOWS[c.world]?.[k]).filter(Boolean)], seed = (c.seed ?? 1) >>> 0;
    c.progress?.(0, 'Telling the story of the road');
    const story = new Story(road, W, { seed, no, want, limit: LIMIT[3] * 0.985 }), t = story.plan();
    const pal = W.palettes[c.palette ?? (W.palettes.length > 1 && c.theme == 'autumn' ? 1 : W.palettes.length > 1 && c.wish?.theme == 'meadow' ? 0 : W.palettes.length > 1 ? Math.floor(hash(seed, 5) * W.palettes.length) : 0)] ?? W.palettes[0];
    // little: a smaller map, thinner woods and a lower share of houses; much: more of both. Blocky: the hill goes up in level steps only.
    const much = c.amount ?? 1, H = !no.includes('hills') ? (W.hill ?? W.scenes.hilltown?.hill ?? null) : null, few = no.some((k) => k == 'house' || k == 'village');
    const hill = H && { ...H, trees: no.includes('trees') ? 0 : much > 1 ? Math.max(0.8, (H.trees ?? 0.8) * 3) : (H.trees ?? 0.8) * (much < 1 ? 0.45 : 1), houses: few ? 0 : (H.houses ?? 0.85) * (much < 1 ? 0.5 : much > 1 ? 1.3 : 1), ...(much < 1 && { depths: [48, 34, 24] }), ...(c.terrain == 'blocky' && { ribs: 0, ...(H.bands && { bands: H.bands.map(([a, b]) => [a, b, 0]) }) }) };
    const L = new Lay({ ...c, progress: (s, x) => c.progress?.(0.06 + s * 0.94, x) }, road, { W, pal, put: t.put, seed, limit: limit * (much < 1 ? 0.6 : 1), precision: c.precision ?? 2, stock: c.stock, world: c.world, no: few ? [...no, 'house'] : no, hill });
    L.bare = no.includes('trees'), L.noPalms = no.includes('palms') || no.includes('pines');
    L.lay();
    // Counted, not promised. short: asked for by name and not there; still: refused and there. With either of them this is not the map he asked for.
    const { n, boxes } = standing(L, c.world), must = [...new Set((Array.isArray(c.wish?.must) ? c.wish.must : []).filter((m) => m.asked && !m.soft && !m.hint).map((m) => m.key))];
    const has = (k) => (n[SAME[k] ?? k] ?? 0) >= (k == 'village' ? 3 : 1);
    if (c.wish?.ruin && !c.wish.place) must.push('ruin');
    const short = must.filter((k) => !has(k) && k != 'roofs'), still = said.no.filter((k) => (SAME[k] ? k == 'village' && n.house : n[k]) > 0);
    const out = [...(c.wish?.no ?? [])], text = [tellOf(n, must), ...['trees', 'water', 'house', 'boat', 'castle', 'bridge', 'church', 'palms', 'pines', 'tower'].filter((k) => out.includes(k) && !still.includes(k) && !(/^(pines|palms)$/.test(k) && out.includes('trees'))).map((k) => 'no ' + (k == 'house' || k == 'boat' || k == 'bridge' || k == 'tower' || k == 'castle' ? k + 's' : k == 'church' ? 'churches' : k))].filter(Boolean).join(', ');
    const placed = Object.entries(boxes).flatMap(([k, l]) => l.map((b) => ({ name: k, x: Math.round((b[0] + b[3]) / 2), y: b[1], z: Math.round((b[2] + b[5]) / 2) })));
    return { parts: L.out, lay: L, story: { name: TITLES[c.world](n) }, put: t.put, count: n, text, short, still, placed, stats: { world: c.world, parts: L.out.length, scenes: t.put.length, hidden: L.hid ?? 0, offRoad: L.off ?? 0, opened: L.opened ?? 0, goalSeen: L.goalAt ? +L.goalAt.share.toFixed(2) : 0, vistas: (L.vis ?? []).map((v) => [v.name, v.x, v.y, v.z, +v.v.toFixed(1), Math.round(L.F[Math.min(...v.eyes)].s)].join(' ')), ...L.stat } };
  }

  Lay.Free = Free;
  root.TM.autodecoScenes = { plan, world, fits, Lay, Road, Story, shapes, Rays, trisOf, LIMIT };
})();
