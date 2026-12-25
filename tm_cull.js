// Track culling for big tracks. Page only, loaded after tm_runtime.js (which makes self.TM); tools/patch.js calls it
// where the track builds its meshes. Stock PolyTrack draws each part type as one mesh over the whole track, so the
// camera never skips any of it; the new blocks are far heavier than stock ones (a road piece about 600 triangles, a
// bobsleigh piece 30 000), so a big track drew all of them every frame. Here each part type is split into spatial
// chunks the camera's view can leave out. With Low performance mode on (Not So Weekly Shorts passes it, nsws_prefs.js)
// parts drop their flat ground shadows (a second draw of every part) and, in a Test, chunks past VIEW are hidden as NSWS
// hides them.
// A Test draws the track its own way (class Drive below): parts near the camera in full, the rest from simplified copies
// joined into a few meshes, with resolution, shadows and distances that follow how fast the device draws (LEVELS).
self.TM = self.TM || {};
self.TM.cull = (() => {
  // Units: NSWS's Low performance mode draws the track out to 900.
  const VIEW = 900;
  // Chunk width in tiles, so most of a big track is outside a view.
  const SPAN = 32;
  let low = false;
  try {
    low = window.parent !== window && localStorage.getItem('be_low_performance') == '1';
  } catch {}

  // Parts per chunk: about 24 000 triangles, at least 32 parts (as NSWS).
  function perMesh(geometry) {
    const tris = (geometry.index != null ? geometry.index.count : geometry.attributes.position.count) / 3;
    return Math.max(32, Math.floor(24000 / Math.max(tris, 1)));
  }

  // Splits parts (x, y, z in tiles) into spatially compact groups of at most `max`, each no wider than SPAN tiles unless
  // it is down to a third of `max`: median splits on the longest axis.
  function split(parts, geometry) {
    const max = perMesh(geometry),
      out = [],
      a = parts.slice(),
      stack = [0, a.length];
    while (stack.length) {
      const hi = stack.pop(),
        lo = stack.pop();
      if (hi - lo <= max / 3) {
        out.push(a.slice(lo, hi));
        continue;
      }
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = lo; i < hi; i++) {
        const p = a[i];
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); z0 = Math.min(z0, p.z);
        x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); z1 = Math.max(z1, p.z);
      }
      if (hi - lo <= max && Math.max(x1 - x0, y1 - y0, z1 - z0) <= SPAN) {
        out.push(a.slice(lo, hi));
        continue;
      }
      const axis = x1 - x0 >= z1 - z0 && x1 - x0 >= y1 - y0 ? 'x' : z1 - z0 >= y1 - y0 ? 'z' : 'y',
        mid = (lo + hi) >> 1;
      select(a, lo, hi - 1, mid, axis);
      stack.push(lo, mid, mid, hi);
    }
    return out;
  }
  // Quickselect: a[k] ends up where a full sort by `axis` would put it, smaller ones before, larger after.
  function select(a, lo, hi, k, axis) {
    while (hi > lo) {
      const pivot = a[(lo + hi) >> 1][axis];
      let i = lo,
        j = hi;
      while (i <= j) {
        while (a[i][axis] < pivot) i++;
        while (a[j][axis] > pivot) j--;
        if (i <= j) {
          const t = a[i];
          a[i] = a[j];
          a[j] = t;
          i++;
          j--;
        }
      }
      if (k <= j) hi = j;
      else if (k >= i) lo = i;
      else return;
    }
  }

  // ---- a Test's own drawing -----------------------------------------------------------------------------------------
  // What a Test draws, best first. ratio: screen pixels per CSS pixel at most; near: parts closer than this are drawn in
  // full; mid: closer than this, from the finer of two simplified copies; shadow: flat shadows reach this far; view: nothing is drawn past it. A computer starts at the best and only
  // steps down when frames come late; a phone or Low performance mode starts at PHONE, and may go one better.
  const LEVELS = [
    { ratio: Infinity, near: 120, mid: 450, shadow: Infinity, view: Infinity },
    { ratio: 1.5, near: 80, mid: 280, shadow: 250, view: 2000 },
    { ratio: 1, near: 45, mid: 100, shadow: 80, view: VIEW },
    { ratio: 0.8, near: 30, mid: 70, shadow: 0, view: 700 },
    { ratio: 0.6, near: 20, mid: 50, shadow: 0, view: 500 },
  ];
  const PHONE = 2;
  let phone = low;
  try {
    phone ||= matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  } catch {}
  const CELL = 50, // units: parts switch between full and simplified a cell at a time
    BLOCK = 4; // cells: a far block of BLOCK cells a side is one draw
  // Units: how coarse the finer and the coarser simplified copies are, the first pair whose coarser ones fit in MAX_VERTS.
  // The finer ones are made a block at a time as the camera nears it, and the furthest go when there are more than that.
  const GRID = [[0.35, 1], [0.7, 2], [1.5, 3], [3, 5]],
    MAX_VERTS = phone ? 800000 : 2000000;
  const HIDDEN = 0; // layer mask of a mesh the Test draws for itself (its tufts, children, still show)
  let hudNow = true, // whether the clock and the speed are written this frame: each time lays the page out again
    hudAt = 0;
  let driving = false,
    level = phone ? PHONE : 0;

  // Steps the level by how long frames take: down when they are late, up when there may be room. If even the lowest is no
  // faster, drawing isn't what holds the frames up: back to where it was, and no new try for a while. A step up that
  // didn't hold is not tried again.
  const pace = { last: 0, times: [], best: phone ? PHONE - 1 : 0, good: 0, before: 0, from: 0, restUntil: 0, rest: 60000, locked: false };
  function step(now) {
    const dt = now - pace.last;
    if (dt < 1) return; // another pass of the same frame
    pace.last = now;
    if (pace.locked) return;
    if (dt > 500) return void (pace.times.length = 0); // a pause, another tab, or the track loading
    pace.times.push(dt);
    if (pace.times.length < 45) return;
    // The mean without the slowest tenth, so one hitch is no reason.
    const t = pace.times.sort((a, b) => a - b),
      n = Math.floor(t.length * 0.9);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += t[i] / n;
    pace.times = [];
    if (pace.before) {
      if (mean < 0.9 * pace.before) {
        pace.before = 0; // it helped: this level is the best that holds
        pace.best = Math.max(pace.best, level);
      } else if (level < LEVELS.length - 1) return void level++;
      else {
        level = pace.from;
        pace.before = 0;
        pace.restUntil = now + pace.rest;
        pace.rest = Math.min(pace.rest * 2, 480000);
        return;
      }
    }
    if (mean > 21) {
      pace.good = 0;
      if (level < LEVELS.length - 1 && now >= pace.restUntil) {
        pace.before = mean;
        pace.from = level++;
      }
    } else if (mean < 17.5 && level > pace.best && ++pace.good >= 6) {
      pace.good = 0;
      level--;
    }
  }

  // A part's geometry with the corners in each cell of a grid joined into one. Flat things keep their heights, or
  // a road would sink into the ground (the grid is ten times finer upright for them), and a corner on the part's own edge wins its cell, so pieces still meet without gaps.
  const simpler = new WeakMap();
  function simplify(geometry, grid) {
    let of = simpler.get(geometry);
    if (!of) simpler.set(geometry, (of = {}));
    if (of[grid]) return of[grid];
    const { position: P, normal: N, color: C } = geometry.attributes,
      I = geometry.index,
      n = P.count;
    if (geometry.boundingBox == null) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox,
      up = max.y - min.y > 3 ? grid / 2 : grid / 10,
      cells = new Map(),
      cellOf = new Int32Array(n),
      win = [],
      rank = [];
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i),
        cx = Math.round(x / grid), cy = Math.round(y / up), cz = Math.round(z / grid),
        k = cx + 4096 + (cz + 4096) * 8192 + (cy + 32768) * 67108864,
        edge = (x - min.x < 0.01 || max.x - x < 0.01) + (z - min.z < 0.01 || max.z - z < 0.01) + (y - min.y < 0.01 || max.y - y < 0.01),
        r = edge * 100 - Math.abs(x / grid - cx) - Math.abs(z / grid - cz);
      let c = cells.get(k);
      if (c === undefined) {
        cells.set(k, (c = win.length));
        win.push(i);
        rank.push(r);
      } else if (r > rank[c]) {
        win[c] = i;
        rank[c] = r;
      }
      cellOf[i] = c;
    }
    const at = new Map(), // a corner's place, normal and colour -> its number
      paint = new Map(), // the few colours, numbered
      pos = [], nor = [], col = [], index = [],
      seen = new Set();
    const corner = (i) => {
      const w = win[cellOf[i]],
        nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), r = C.getX(i), g = C.getY(i), b = C.getZ(i),
        rgb = Math.round(r * 1023) * 1048576 + Math.round(g * 1023) * 1024 + Math.round(b * 1023);
      let ink = paint.get(rgb);
      if (ink === undefined) paint.set(rgb, (ink = paint.size));
      const k = ((((w * 17 + Math.round(nx * 8) + 8) * 17 + Math.round(ny * 8) + 8) * 17) + Math.round(nz * 8) + 8) * 4096 + ink;
      let v = at.get(k);
      if (v === undefined) {
        at.set(k, (v = pos.length / 3));
        pos.push(P.getX(w), P.getY(w), P.getZ(w));
        nor.push(nx, ny, nz);
        col.push(r, g, b);
      }
      return v;
    };
    const total = I ? I.count : n;
    for (let t = 0; t + 2 < total; t += 3) {
      const i = I ? I.getX(t) : t, j = I ? I.getX(t + 1) : t + 1, k = I ? I.getX(t + 2) : t + 2,
        a = cellOf[i], b = cellOf[j], c = cellOf[k];
      if (a === b || b === c || a === c) continue;
      // The same three cells, wound the same way, once.
      const S = win.length,
        key = a < b && a < c ? (a * S + b) * S + c : b < c ? (b * S + c) * S + a : (c * S + a) * S + b;
      if (seen.has(key)) continue;
      seen.add(key);
      index.push(corner(i), corner(j), corner(k));
    }
    return (of[grid] = { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), index: Uint32Array.from(index) });
  }

  // An instance colour stays the track's own business, unless it only carries tm_zfight.js' ranks: those go along with each part.
  const canJoin = (m) => {
    const a = m.geometry.attributes;
    return m.isInstancedMesh && !Array.isArray(m.material) && !m.material.transparent && m.material.vertexColors && a.position && a.normal && a.color?.itemSize === 3 && (!m.instanceColor || m.instanceColor.beRanks);
  };
  // A box squashed onto the ground by a flat shadow's matrix, as [x, y, z, radius]; null with the sun too low for one.
  function squashed(b, e) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 8; k++) {
      const x = b[k & 1 ? 3 : 0], y = b[k & 2 ? 4 : 1], z = b[k & 4 ? 5 : 2],
        w = e[3] * x + e[7] * y + e[11] * z + e[15];
      if (!(w > 1e-6)) return null;
      for (let j = 0; j < 3; j++) {
        const p = (e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]) / w;
        lo[j] = Math.min(lo[j], p);
        hi[j] = Math.max(hi[j], p);
      }
    }
    return ballOf([...lo, ...hi]);
  }
  const ballOf = (b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2];
  const emptyBox = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  function grow(b, c) {
    for (let j = 0; j < 3; j++) {
      b[j] = Math.min(b[j], c[j]);
      b[j + 3] = Math.max(b[j + 3], c[j + 3]);
    }
  }

  // The six planes of a camera's view; seen(ball) says whether any of the ball is inside.
  const planes = new Float64Array(24);
  function aim(camera) {
    const p = camera.projectionMatrix.elements,
      v = camera.matrixWorldInverse.elements,
      m = new Float64Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = p[r] * v[c * 4] + p[4 + r] * v[c * 4 + 1] + p[8 + r] * v[c * 4 + 2] + p[12 + r] * v[c * 4 + 3];
    for (let i = 0; i < 6; i++) {
      const r = i >> 1,
        s = i & 1 ? -1 : 1,
        o = i * 4;
      for (let c = 0; c < 4; c++) planes[o + c] = m[c * 4 + 3] + s * m[c * 4 + r];
      const l = Math.sqrt(planes[o] ** 2 + planes[o + 1] ** 2 + planes[o + 2] ** 2) || 1;
      for (let c = 0; c < 4; c++) planes[o + c] /= l;
    }
  }
  function seen(b) {
    if (!b) return true;
    for (let o = 0; o < 24; o += 4) if (planes[o] * b[0] + planes[o + 1] * b[1] + planes[o + 2] * b[2] + planes[o + 3] < -b[3]) return false;
    return true;
  }
  const away = (b, x, y, z) => {
    const dx = Math.max(b[0] - x, 0, x - b[3]), dy = Math.max(b[1] - y, 0, y - b[4]), dz = Math.max(b[2] - z, 0, z - b[5]);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };

  // The track of a Test, made from the meshes the track built (they stay in the scene, not drawn, and come back after).
  class Drive {
    constructor(scene, meshes, shadows) {
      this.scene = scene;
      this.own = [];
      this.masks = [];
      this.kinds = [];
      this.blocks = [];
      this.key = '';
      this.water = new Set(); // see-through materials three.js draws twice, back faces then front
      const cells = new Map(),
        kinds = new Map();
      let sample = null,
        flatOf = null;
      for (const m of meshes) {
        const shadow = shadows.get(m);
        for (const w of [m.material].flat()) if (w.transparent && w.side === 2 && !w.forceSinglePass) this.water.add(w);
        if (!canJoin(m)) continue;
        sample ??= m;
        if (shadow) flatOf ??= shadow;
        for (const o of shadow ? [m, shadow.mesh] : [m]) {
          this.masks.push([o, o.layers.mask]);
          o.layers.mask = HIDDEN;
        }
        const g = m.geometry;
        if (g.boundingBox == null) g.computeBoundingBox();
        const kk = g.id + '|' + m.material.id;
        let kind = kinds.get(kk);
        if (!kind) kinds.set(kk, (kind = { geometry: g, material: m.material, at: this.kinds.push(null) - 1, mesh: null, shadow: null, size: 0, count: 0 })), (this.kinds[kind.at] = kind);
        const { min, max } = g.boundingBox,
          a = m.instanceMatrix.array,
          ranks = m.instanceColor?.array;
        if (ranks) this.ranked = true;
        for (let i = 0; i < m.count; i++) {
          const e = a.slice(i * 16, i * 16 + 16),
            box = [e[12], e[13], e[14], e[12], e[13], e[14]];
          for (let j = 0; j < 3; j++)
            for (const [c, lo, hi] of [[e[j], min.x, max.x], [e[4 + j], min.y, max.y], [e[8 + j], min.z, max.z]]) {
              box[j] += Math.min(c * lo, c * hi);
              box[j + 3] += Math.max(c * lo, c * hi);
            }
          const at = [0, 1, 2].map((j) => Math.floor((box[j] + box[j + 3]) / 2 / CELL)),
            k = at.join('|') + '|' + m.material.id;
          let cell = cells.get(k);
          if (!cell) cells.set(k, (cell = { at, material: m.material, parts: [], box: emptyBox(), near: false, ball: null, flat: null, far: null }));
          cell.parts.push(kind, e, ranks ? ranks.slice(i * 3, i * 3 + 3) : null);
          grow(cell.box, box);
        }
      }
      if (!sample) return;
      this.sample = sample;
      this.flat = flatOf;
      this.root = this.holder(scene);
      // How coarse: the first grid whose copies fit.
      const blocks = new Map();
      for (const c of cells.values()) {
        const k = c.at.map((v) => Math.floor(v / BLOCK)).join('|') + '|' + c.material.id;
        let b = blocks.get(k);
        if (!b) blocks.set(k, (b = { cells: [], box: emptyBox(), material: c.material, verts: 0, far: null, fine: null }));
        b.cells.push(c);
        grow(b.box, c.box);
      }
      this.blocks = [...blocks.values()];
      const P = flatOf?.matrix.elements;
      for (const b of this.blocks) {
        for (const c of [b, ...b.cells]) {
          c.ball = ballOf(c.box);
          c.flat = P ? squashed(c.box, P) : null;
        }
      }
      // A phone's level has few pixels to show detail with, so it starts one coarser.
      for (const grid of level < PHONE ? GRID : GRID.slice(1)) {
        this.grid = grid;
        this.verts = 0;
        const made = [];
        for (const b of this.blocks) {
          const m = finish(this.bake(b, grid[1]));
          made.push(m);
          if ((this.verts += m.verts) > MAX_VERTS && grid !== GRID[GRID.length - 1]) break;
        }
        if (made.length < this.blocks.length || (this.verts > MAX_VERTS && grid !== GRID[GRID.length - 1])) continue;
        this.blocks.forEach((b, i) => (b.far = made[i].whole()));
        break;
      }
    }

    // Holds meshes without being drawn. Theirs never move, so the scene needn't work out where they are every frame.
    holder(parent) {
      const h = new this.sample.constructor(this.sample.geometry, this.sample.material, 0);
      h.layers.mask = HIDDEN;
      h.matrixAutoUpdate = h.matrixWorldAutoUpdate = false;
      h.updateMatrixWorld = h.raycast = () => {};
      parent.add(h);
      this.own.push(h);
      return h;
    }
    mesh(geometry, material, count, attribute, parent = this.root) {
      const M = this.sample,
        m = new M.constructor(geometry, material, 0);
      m.instanceMatrix = attribute;
      m.count = count;
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false;
      m.castShadow = M.castShadow;
      m.receiveShadow = M.receiveShadow;
      m.raycast = () => {};
      parent.add(m);
      this.own.push(m);
      return m;
    }
    // The same mesh as a flat shadow: the shadow's own material, squashed by its matrix.
    shade(geometry, count, attribute, parent) {
      if (!this.flat) return null;
      const { mesh, matrix } = this.flat,
        m = this.mesh(geometry, mesh.material, count, attribute, parent);
      m.castShadow = false;
      m.receiveShadow = mesh.receiveShadow;
      m.renderOrder = mesh.renderOrder;
      m.matrix.copy(matrix);
      m.matrixWorld.copy(matrix);
      return m;
    }
    // A mesh's bounds, given: three.js sorts by them, and would go through every corner to find them.
    sphere([x, y, z, radius]) {
      const G = this.sample.geometry;
      if (G.boundingSphere == null) G.computeBoundingSphere();
      const s = G.boundingSphere.clone();
      s.center.set(x, y, z);
      s.radius = radius;
      return s;
    }
    attribute(array, size) {
      const A = this.sample.instanceMatrix.constructor;
      return new A(array, size);
    }

    // A block's simplified parts in one set of buffers, cell after cell. Returns what makes the meshes that draw them: all of it
    // (whole) or one cell (cell).
    // In steps (a generator), so a block made while driving is spread over many frames.
    *bake(b, grid) {
      let nv = 0,
        ni = 0;
      for (const c of b.cells) for (let i = 0; i < c.parts.length; i += 3) {
        yield;
        const s = simplify(c.parts[i].geometry, grid);
        nv += s.pos.length;
        ni += s.index.length;
      }
      const pos = new Float32Array(nv), nor = new Float32Array(nv), col = new Float32Array(nv),
        index = nv / 3 > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let v = 0,
        o = 0;
      for (const c of b.cells) {
        c.start = o;
        for (let i = 0; i < c.parts.length; i += 3) {
          yield;
          const s = simplify(c.parts[i].geometry, grid),
            e = c.parts[i + 1],
            shift = self.TM.zfight?.shifts(c.parts[i + 2]),
            first = v / 3;
          for (let k = 0; k < s.pos.length; k += 3, v += 3) {
            const x = s.pos[k], y = s.pos[k + 1], z = s.pos[k + 2], a = s.nor[k], d = s.nor[k + 1], f = s.nor[k + 2];
            for (let j = 0; j < 3; j++) {
              pos[v + j] = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j];
              nor[v + j] = e[j] * a + e[4 + j] * d + e[8 + j] * f;
              col[v + j] = s.col[k + j];
            }
            // Faces in one plane with another part's: moved a hair apart here, a joined mesh has no ranks.
            const off = shift ? shift(nor[v], nor[v + 1], nor[v + 2]) : 0;
            if (off) for (let j = 0; j < 3; j++) pos[v + j] += off * nor[v + j];
          }
          for (let k = 0; k < s.index.length; k++) index[o++] = first + s.index[k];
        }
        c.count = o - c.start;
      }
      o = yield* this.buried(b, pos, index);
      const like = this.sample.geometry,
        A = like.attributes.position.constructor,
        [P, N, C, I] = yield* packed(pos, nor, col, index, o),
        attrs = [new A(P, 3), new A(N, 3), new A(C, 3), this.attribute(I, 1)],
        one = (this.one ??= this.attribute(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 16)),
        draw = (start, count, ball, parent) => {
          const g = new (this.Geometry ??= baseGeometry(like))();
          g.setAttribute('position', attrs[0]);
          g.setAttribute('normal', attrs[1]);
          g.setAttribute('color', attrs[2]);
          g.setIndex(attrs[3]);
          g.setDrawRange(start, count);
          const out = { mesh: this.mesh(g, b.material, 1, one, parent), shade: this.shade(g, 1, one, parent) };
          out.mesh.boundingSphere = this.sphere(ball);
          if (out.shade) out.shade.boundingSphere = this.sphere(ball);
          // Track shadows: each shadow map skips what it can't see, by these bounds.
          out.mesh.frustumCulled = out.mesh.castShadow;
          out.mesh.visible = false;
          if (out.shade) out.shade.visible = false;
          return out;
        };
      return { verts: P.length / 3, whole: () => draw(0, o, b.ball), cell: (c) => draw(c.start, c.count, c.ball, (b.holder ??= this.holder(this.root))) };
    }
    // Leaves out the faces of blocks that touch: two upright or level rectangles in the same place, facing each other, can't
    // be seen, and a big stack of blocks is mostly those. Both halves of a rectangle have its box, whichever way it is
    // cut. Closes the gaps in index, sets each cell's range again, and returns the new length.
    *buried(b, pos, index) {
      const n = index.length / 3,
        keys = new Float64Array(n),
        sides = new Map();
      for (let t = 0; t < n; t++) {
        if (!(t & 1023)) yield;
        const i = index[t * 3] * 3, j = index[t * 3 + 1] * 3, k = index[t * 3 + 2] * 3;
        let flat = -1,
          h1 = 17,
          h2 = 31,
          box = 1;
        for (let a = 0; a < 3; a++) {
          const lo = Math.min(pos[i + a], pos[j + a], pos[k + a]),
            hi = Math.max(pos[i + a], pos[j + a], pos[k + a]);
          if (hi - lo < 0.002) {
            if (flat >= 0) flat = 3;
            else flat = a;
          } else box *= hi - lo;
          const p = Math.round(lo * 64), q = Math.round(hi * 64);
          h1 = (Math.imul(h1, 31321) + p * 7 + Math.imul(q, 65599)) | 0;
          h2 = (Math.imul(h2, 48271) + q * 13 + Math.imul(p, 92821)) | 0;
        }
        if (flat < 0 || flat > 2) continue;
        const u = (flat + 1) % 3, v = (flat + 2) % 3,
          area = (pos[j + u] - pos[i + u]) * (pos[k + v] - pos[i + v]) - (pos[j + v] - pos[i + v]) * (pos[k + u] - pos[i + u]);
        if (Math.abs(Math.abs(area) - box) > 0.01 * box) continue; // not half of a rectangle
        const key = (keys[t] = (h1 >>> 0) * 1048576 + (h2 >>> 12) + 1);
        // Halves facing each way: 1 and 256.
        sides.set(key, (sides.get(key) ?? 0) + (area > 0 ? 1 : 256));
      }
      let o = 0;
      for (const c of b.cells) {
        const end = c.start + c.count,
          from = c.start;
        c.start = o;
        yield;
        for (let i = from; i < end; i += 3) {
          const s = keys[i / 3] ? sides.get(keys[i / 3]) : 0;
          if ((s & 255) > 1 && s > 511) continue;
          index[o++] = index[i];
          index[o++] = index[i + 1];
          index[o++] = index[i + 2];
        }
        c.count = o - c.start;
      }
      return o;
    }
    drop(d) {
      for (const m of [d.mesh, d.shade]) if (m) {
        m.parent.remove(m);
        this.own.splice(this.own.indexOf(m), 1);
        m.dispose();
      }
      d.mesh.geometry.dispose();
    }
    // The finer copies of a block, for as long as it stays among the nearest.
    refine(b, made) {
      b.verts = made.verts;
      b.fine = made.whole();
      for (const c of b.cells) c.far = made.cell(c);
      this.fine = (this.fine ?? 0) + b.verts;
      while (this.fine > MAX_VERTS) {
        const far = this.blocks.reduce((m, o) => (o.fine && o !== b && !(m && m.away >= o.away) ? o : m), null);
        if (!far) break;
        this.fine -= far.verts;
        this.drop(far.fine);
        far.fine = null;
        far.split = false;
        for (const c of far.cells) {
          this.drop(c.far);
          c.far = null;
        }
      }
    }

    // Before each render: which cells are drawn in full, which blocks and cells from their simplified copies.
    frame(camera) {
      for (const w of this.water) w.forceSinglePass = level > 0;
      if (!this.sample) return;
      const L = LEVELS[level],
        e = camera.matrixWorld.elements,
        x = e[12], y = e[13], z = e[14],
        casts = this.sample.castShadow; // shadow maps see parts the camera doesn't: three.js skips those itself
      aim(camera);
      const show = (it, c, on, d) => {
        if (!it) return;
        it.mesh.visible = on && (casts || seen(c.ball));
        if (it.shade) it.shade.visible = on && d < L.shadow && seen(c.flat);
      };
      const near = [];
      let key = '',
        next = null; // the nearest block still waiting for its finer copies: a few milliseconds a frame, so none is felt
      for (const b of this.blocks) {
        const d = (b.away = away(b.box, x, y, z));
        if (!b.fine && d < L.mid && (!next || d < next.away)) next = b;
      }
      if (this.making && this.making.b.away > L.mid * 1.5) this.making = null;
      if (!this.making && next) this.making = { b: next, steps: this.bake(next, this.grid[0]) };
      if (this.making) {
        const until = performance.now() + (next?.away < L.near ? 4 : 2);
        do {
          const s = this.making.steps.next();
          if (!s.done) continue;
          this.refine(this.making.b, s.value);
          this.making = null;
        } while (this.making && performance.now() < until);
      }
      for (const b of this.blocks) {
        const d = b.away,
          split = b.fine && d < L.near,
          fine = b.fine && !split && d < L.mid;
        if (b.holder) b.holder.visible = !!split;
        show(b.far, b, !split && !fine && d < L.view, d);
        show(b.fine, b, fine, d);
        if (!split) {
          if (b.split) for (const c of b.cells) show(c.far, c, false, 0);
          b.split = false;
          continue;
        }
        b.split = true;
        for (const c of b.cells) {
          const dc = away(c.box, x, y, z),
            full = dc < L.near;
          show(c.far, c, !full, dc);
          if (full && (casts || seen(c.ball) || (this.flat && dc < L.shadow && seen(c.flat)))) {
            near.push(c);
            key += (c.id ??= ids++) + ',';
          }
        }
      }
      const shadow = L.shadow > 0;
      if (key !== this.key || shadow !== this.shadow) {
        this.key = key;
        this.shadow = shadow;
        this.fill(near, shadow, x, y, z);
      }
    }
    // The parts of the near cells, one instanced mesh a kind.
    fill(near, shadow, x, y, z) {
      for (const k of this.kinds) k.count = 0;
      for (const c of near) for (let i = 0; i < c.parts.length; i += 3) c.parts[i].count++;
      for (const k of this.kinds) {
        if (k.count > k.size) {
          for (const m of [k.mesh, k.shadow]) if (m) {
            m.parent.remove(m);
            this.own.splice(this.own.indexOf(m), 1);
            m.dispose();
          }
          k.size = Math.max(8, Math.ceil(k.count * 1.5));
          const a = this.attribute(new Float32Array(k.size * 16), 16);
          a.setUsage?.(35048); // DYNAMIC_DRAW
          k.mesh = this.mesh(k.geometry, k.material, 0, a);
          k.shadow = this.shade(k.geometry, 0, a);
          if (this.ranked) (k.mesh.instanceColor = this.attribute(new Float32Array(k.size * 3).fill(1), 3)).setUsage?.(35048);
          for (const m of [k.mesh, k.shadow]) if (m) m.boundingSphere = this.sphere([0, 0, 0, 1]);
        }
        if (k.mesh) {
          k.mesh.count = k.count;
          k.mesh.visible = k.count > 0;
          k.mesh.boundingSphere.center.set(x, y, z); // drawn first, so what they hide costs less
          if (k.count) k.mesh.instanceMatrix.needsUpdate = true;
          if (k.count && k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true;
        }
        if (k.shadow) {
          k.shadow.count = k.count;
          k.shadow.visible = shadow && k.count > 0;
        }
        k.count = 0;
      }
      for (const c of near) for (let i = 0; i < c.parts.length; i += 3) {
        const k = c.parts[i];
        k.mesh.instanceMatrix.array.set(c.parts[i + 1], k.count * 16);
        if (c.parts[i + 2]) k.mesh.instanceColor.array.set(c.parts[i + 2], k.count * 3);
        k.count++;
      }
    }

    end() {
      for (const w of this.water) w.forceSinglePass = false;
      for (const [m, mask] of this.masks) m.layers.mask = mask;
      for (const m of this.own) {
        m.parent?.remove(m);
        m.dispose();
      }
      for (const b of this.blocks) for (const d of [b.far, b.fine, ...b.cells.map((c) => c.far)]) d?.mesh.geometry.dispose();
      this.own.length = this.masks.length = this.blocks.length = this.kinds.length = 0;
      this.sample = null;
    }
  }
  let ids = 1;
  function finish(steps) {
    for (;;) {
      const s = steps.next();
      if (s.done) return s.value;
    }
  }
  // The corners the first `count` of index use, and that index renumbered for them.
  function* packed(pos, nor, col, index, count) {
    const to = new Int32Array(pos.length / 3).fill(-1);
    let n = 0;
    for (let i = 0; i < count; i++) if (to[index[i]] < 0) to[index[i]] = n++;
    const out = [];
    for (const a of [pos, nor, col]) {
      yield;
      const b = new Float32Array(n * 3);
      for (let v = 0; v < to.length; v++) if (to[v] >= 0) for (let j = 0; j < 3; j++) b[to[v] * 3 + j] = a[v * 3 + j];
      out.push(b);
    }
    yield;
    const ix = new (n > 65535 ? Uint32Array : Uint16Array)(count);
    for (let i = 0; i < count; i++) ix[i] = to[index[i]];
    return [...out, ix];
  }
  // three.js's plain BufferGeometry, from a geometry made of it.
  function baseGeometry(g) {
    let p = Object.getPrototypeOf(g);
    while (Object.getPrototypeOf(p)?.isBufferGeometry) p = Object.getPrototypeOf(p);
    return p.constructor;
  }

  function watchTests() {
    const tools = self.TM.tools;
    if (!tools?.testStart || tools.cullWatched) return;
    tools.cullWatched = true;
    const { testStart, testEnd } = tools;
    tools.testStart = function () {
      driving = true;
      pace.times.length = 0;
      self.TM.ui?.pause?.(true);
      return testStart.apply(this, arguments);
    };
    tools.testEnd = function () {
      driving = false;
      self.TM.ui?.pause?.(false);
      for (const s of live) stop(s);
      return testEnd.apply(this, arguments);
    };
  }
  const live = new Set(); // scenes with a Drive
  function stop(s) {
    s.drive?.end();
    s.drive = null;
    live.delete(s);
  }

  const scenes = new WeakMap();
  function sceneOf(scene) {
    let s = scenes.get(scene);
    if (s) return s;
    scenes.set(scene, (s = { set: new Set(), shadows: new Map(), drive: null, dirty: false }));
    let culled = false;
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, _, camera) {
      if (driving && camera.isPerspectiveCamera) {
        for (const m of s.set)
          if (m.parent !== scene) {
            s.set.delete(m);
            s.shadows.delete(m);
            s.dirty = true;
          }
        if (s.dirty || !s.drive) {
          s.dirty = false;
          stop(s);
          const t0 = performance.now();
          s.drive = new Drive(scene, s.set, s.shadows);
          s.drive.took = performance.now() - t0;
          live.add(s);
          pace.times.length = 0;
        }
        const now = performance.now();
        step(now);
        hudNow = level === 0 || now - hudAt > 45;
        if (hudNow) hudAt = now;
        s.drive.frame(camera);
      }
      // What the Drive leaves alone (water, finish boxes, joined checkpoints) is only hidden past the view distance.
      if (driving || culled) {
        const { view, shadow } = LEVELS[level],
          c = camera.matrixWorld.elements;
        for (const m of s.set) {
          if (m.boundingSphere == null) m.computeBoundingSphere();
          const b = m.boundingSphere,
            dx = b.center.x - c[12], dy = b.center.y - c[13], dz = b.center.z - c[14],
            d = Math.sqrt(dx * dx + dy * dy + dz * dz) - b.radius,
            f = s.shadows.get(m)?.mesh;
          m.visible = !driving || d < view;
          if (f) f.visible = !driving || d < Math.min(view, shadow);
        }
        culled = driving;
      }
      return before.apply(this, arguments);
    };
    return s;
  }
  function add(scene, mesh) {
    watchTests();
    const s = sceneOf(scene);
    s.set.add(mesh);
    s.dirty = true;
  }

  // A flat ground shadow (the parts squashed onto the ground by the shadow mesh's own matrix, never skipped, so a big
  // track drew every part's shadow every frame) that the camera can skip: the squash goes into each instance, and its
  // bounds are the squashed corners of the parts' box.
  function flat(shadow, source) {
    const P = shadow.matrix.clone();
    if (source.parent && scenes.has(source.parent)) scenes.get(source.parent).shadows.set(source, { mesh: shadow, matrix: P });
    const M = new P.constructor();
    for (let i = 0; i < shadow.count; i++) {
      shadow.getMatrixAt(i, M);
      shadow.setMatrixAt(i, M.premultiply(P));
    }
    shadow.instanceMatrix.needsUpdate = true;
    shadow.matrix.identity();
    shadow.matrixWorld.identity();
    shadow.update = () => {};
    source.computeBoundingBox();
    source.computeBoundingSphere();
    const b = source.boundingBox,
      e = P.elements,
      lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 8; k++) {
      const x = k & 1 ? b.max.x : b.min.x,
        y = k & 2 ? b.max.y : b.min.y,
        z = k & 4 ? b.max.z : b.min.z,
        w = e[3] * x + e[7] * y + e[11] * z + e[15];
      // The sun at or below the horizon: no finite shadow, so it stays drawn as before.
      if (!(w > 1e-6)) return;
      const p = [(e[0] * x + e[4] * y + e[8] * z + e[12]) / w, (e[1] * x + e[5] * y + e[9] * z + e[13]) / w, (e[2] * x + e[6] * y + e[10] * z + e[14]) / w];
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], p[j]);
        hi[j] = Math.max(hi[j], p[j]);
      }
    }
    const S = source.boundingSphere.constructor,
      V = source.boundingSphere.center.constructor;
    shadow.boundingSphere = new S(new V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
    shadow.frustumCulled = true;
  }

  return {
    split,
    add,
    flat,
    get low() { return low; },
    // Screen pixels per CSS pixel for the renderer: a Test's level may lower it.
    ratio: (r) => (driving ? Math.min(r, LEVELS[level].ratio) : r),
    // On a phone's levels a Test's clock and speed are written 20 times a second.
    hud: () => !driving || hudNow,
    get driving() { return driving; },
    // For tools/test/drive_draw.mjs.
    get level() { return level; },
    get made() { return [...live].map((s) => ({ coarse: s.drive.verts, fine: s.drive.fine, ms: Math.round(s.drive.took), grid: s.drive.grid })); },
    lock(v) {
      pace.locked = v != null;
      if (v != null) level = v;
    },
  };
})();
