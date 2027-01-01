// Better Editor runtime: loaded by the page and by the physics worker, right after tm_parts.js.
// Holds the extended part table, the geometry file, the PolyTrackBE1 track code and the effect plates.
self.TM = (() => {
  const D = self.TM_DATA;
  const FIRST_ID = 1000;
  const byId = new Map(D.parts.map((p) => [p.i, p]));
  const proxyParts = D.proxies;
  // Test rigs only (tools/test/tmphys.mjs): a worker started as simulation_worker.bundle.js?tmtest=<json> can give parts
  // another surface ({u: {PartName: u}}), start its cars as another vehicle ({vehicle}) or drive them with a circling
  // bot ({bot}), try other surface settings ({surf}, below SURFACES) or post each car's tyres every {trace} frames. The game always starts its worker without a query, so none of this runs in play.
  const TEST = (() => {
    try {
      const m = /[?&]tmtest=([^&]*)/.exec(self.location.search);
      return m ? JSON.parse(decodeURIComponent(m[1])) : null;
    } catch (e) {
      return null;
    }
  })();
  if (TEST && TEST.u) for (const p of D.parts) if (p.n in TEST.u) p.u = TEST.u[p.n];

  // ---- part table --------------------------------------------------------------------------------------------
  const isTM = (id) => id >= FIRST_ID;
  const stockIds = new Map(); // stock part name -> id, read from the game's own enum before ours are added
  const addEnum = (e) => {
    for (const k in e) if (typeof e[k] == 'number') stockIds.set(k, e[k]);
    for (const p of D.parts) {
      e[p.n] = p.i;
      e[p.i] = p.n;
    }
  };

  // ---- geometry --------------------------------------------------------------------------------------------------
  let bin = null;
  // The parts whose bytes bin holds, or null when it holds the whole file. Not So Weekly Shorts hands over a buffer the
  // size of the file with only one track's parts filled in (useBlocks), so a week track downloads its own blocks only.
  let have = null;
  // Every mesh of a part ([material, position offset, floats, index offset, indices]) and its byte ranges in the file.
  const meshesOf = (p) => [...p.m, p.ph, p.bw, p.mg].filter(Boolean);
  const rangesOf = (id) => {
    const p = byId.get(id);
    return p ? meshesOf(p).flatMap((m) => [[m[1], m[1] + m[2] * 4], [m[3], m[3] + m[4] * 2]]) : [];
  };
  const fits = (set, ids) => set == null || (ids != null && ids.every((id) => !isTM(id) || set.has(id)));
  const hasBlocks = (ids) => bin != null && fits(have, ids);
  // TM_BASE: where another site (Not So Weekly Shorts) loads this from; unset here.
  const binUrl = () => (self.TM_BASE || '') + 'models/tm_blocks.bin';
  // The page hands its copy of the file to its physics workers as a blob: URL ({tmBin} message, or TM_BIN_URL set by the
  // embedding site's own worker code). A worker that downloads the file again stays busy, and its cars frozen, until it has it.
  // A copy with only some parts in it names them after #tm= in the URL itself, so every worker that is handed the URL,
  // however it gets there, knows what it holds.
  const isPage = typeof document != 'undefined';
  let blobUrl = null;
  const shared = new Set();
  const blocksUrl = () =>
    isPage && bin ? (blobUrl ??= URL.createObjectURL(new Blob([bin]))) + (have ? '#tm=' + [...have].sort((a, b) => a - b).join(',') : '') : null;
  const partsIn = (url) => {
    const h = /#tm=([\d,]*)$/.exec(url);
    return h ? new Set(h[1] ? h[1].split(',').map(Number) : []) : null;
  };
  const tell = (worker) => {
    try {
      const tmBin = blocksUrl();
      if (tmBin) worker.postMessage({ tmBin });
    } catch {}
  };
  const shareBlocks = (worker) => {
    shared.add(worker);
    tell(worker);
  };
  if (!isPage && typeof self.addEventListener == 'function')
    self.addEventListener('message', (e) => {
      const u = e.data?.tmBin;
      if (typeof u == 'string' && u.startsWith('blob:')) self.TM_BIN_URL = u;
    });
  const accept = (buffer, parts = null) => {
    if (buffer?.byteLength != D.binBytes) throw new Error('models/tm_blocks.bin does not match tm_parts.js');
    bin = buffer;
    have = parts ? new Set(parts) : null;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
    for (const worker of shared) tell(worker);
  };
  // The page's way in for a file it put together itself: a buffer the size of the whole file holding the bytes of the
  // parts listed (rangesOf). Called again with the same buffer after more parts were written into it.
  const useBlocks = (buffer, parts) => accept(buffer, parts);
  // Not So Weekly Shorts (its frame's address has blk=1) keeps its own copy of the file, downloaded while its menus are
  // idle, so the frame asks the page first. The page answers blocks-wait while it is still downloading, then the file, or
  // nothing (the frame downloads it as before). No answer at all in 5 s: an older page, so the frame downloads it.
  const PARENT = /^(https:\/\/(brinleyww|notweeklyshorts)\.github\.io|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
  const fromParent = () => {
    if (!isPage || self.parent === self || !/[?&]blk=1(&|$)/.test(location.search) || !D.hash) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      let timer = 0;
      const done = (buffer) => {
        clearTimeout(timer);
        removeEventListener('message', on);
        resolve(buffer);
      };
      const wait = (ms) => {
        clearTimeout(timer);
        timer = setTimeout(() => done(null), ms);
      };
      const on = (e) => {
        const m = e.data;
        if (e.source !== self.parent || !PARENT.test(e.origin) || m?.nsws !== 'be' || m.id !== id) return;
        if (m.type === 'blocks-wait') wait(60000);
        else if (m.type === 'blocks') done(m.buffer instanceof ArrayBuffer && m.buffer.byteLength == D.binBytes ? m.buffer : null);
      };
      addEventListener('message', on);
      wait(5000);
      try {
        self.parent.postMessage({ nsws: 'be', type: 'blocks-want', id, hash: D.hash, bytes: D.binBytes }, '*');
      } catch {
        done(null);
      }
    });
  };
  let loading = null;
  const load = () => {
    if (bin && !have) return Promise.resolve();
    return (loading ??= fromParent()
      .then(
        (buffer) =>
          buffer ??
          fetch(binUrl()).then((r) => {
            if (!r.ok) throw new Error('Failed to load ' + binUrl() + ': ' + r.status);
            return r.arrayBuffer();
          }),
      )
      .then(accept)
      .catch((e) => {
        loading = null;
        throw e;
      }));
  };
  // Workers have no await point before their first message, so they read the file synchronously when needed. ids: the
  // parts about to be used (null: all of them). The page's copy is read only when it holds them; else the whole file.
  const loadSync = (ids = null) => {
    if (hasBlocks(ids)) return;
    const read = (url) => {
      const x = new XMLHttpRequest();
      x.open('GET', url, false);
      x.responseType = 'arraybuffer';
      x.send(null);
      return x.response;
    };
    const page = self.TM_BIN_URL;
    if (page && fits(partsIn(page), ids))
      try {
        const buffer = read(page.replace(/#.*$/, ''));
        if (buffer?.byteLength == D.binBytes) return accept(buffer, partsIn(page));
      } catch {}
    accept(read(binUrl()));
  };
  const positions = (m) => new Float32Array(bin, m[1], m[2]);
  const indices = (m) => new Uint16Array(bin, m[3], m[4]);

  // ---- penalty grass tufts ----------------------------------------------------------------------------------------
  // Little clumps of three blades stand on penalty grass (the Grass and GrassB materials), as on Trackmania 2020's, so
  // it reads as penalty and not as a lawn to drive on. They are only drawn: made here when a part's mesh is built, never
  // stored in the blocks file, and the physics never sees them. One clump per `per` square units of grass facing up, at
  // most `max` a part (a big part spreads them thinner); a blade is one triangle seen from both sides, `height` tall,
  // leaning out up to `lean`, in one of `tones` (times the colour of the grass under it). They ride in the part's own
  // mesh, so they cost no draw of their own and are culled with it. Not So Weekly Shorts has a setting for them
  // (Penalty grass sprites, off on Low performance mode); its embedded editor takes that setting as the frame loads.
  const TUFT = { per: 4, max: 200, height: [0.2, 0.42], width: 0.14, lean: 0.18, tones: [1.35, 0.65, 1.12] };
  const TUFT_ON = new Set(['Grass', 'GrassB']);
  const tuftCache = new Map();
  let tuftsFrame = null;
  const tuftsWanted = () => {
    try {
      if (typeof self.__nswsGrassTufts == 'function') return self.__nswsGrassTufts() !== false;
      if (typeof self.__nswsSettingBoolean == 'function') return self.__nswsSettingBoolean('LowPerformanceMode') !== true;
      if (self.parent !== self) {
        // nsws_prefs.js writes it from NSWS's settings when the frame loads; the frame keeps that for its whole visit, so
        // no block is drawn with tufts beside one built without.
        tuftsFrame ??= localStorage.getItem('be_grass_tufts');
        if (tuftsFrame == '1' || tuftsFrame == '0') return tuftsFrame == '1';
      }
      return !(self.TM.cull && self.TM.cull.low);
    } catch {
      return true;
    }
  };
  // Whether a part has penalty grass (so its mesh changes with the setting); NSWS rebuilds only those.
  const hasTufts = (id) => !!byId.get(id)?.m?.some((m) => TUFT_ON.has(D.materialNames[m[0]]));
  // Not So Weekly Shorts' Water quality setting (Low: tm_water.js draws water flat and joined). Like the tufts, the
  // embedded editor reads it once from nsws_prefs.js's key.
  let waterFrame = null;
  const waterLow = () => {
    try {
      if (typeof self.__nswsWaterQuality == 'function') return self.__nswsWaterQuality() == 'low';
      if (self.parent !== self) return (waterFrame ??= localStorage.getItem('be_water_low')) == '1';
    } catch {}
    return false;
  };
  const WATER_MATS = new Set(['Water', 'WaterSide']);
  const hasWater = (id) => !!byId.get(id)?.m?.some((m) => WATER_MATS.has(D.materialNames[m[0]]));
  // Whether a part's water is one box: a flat surface at one level with every water vertex inside its extent and under
  // it (tm_water.js boxesOf's "simple"). Low quality joins those; any other water keeps its own surface.
  const waterBoxes = new Map();
  function waterIsBox(p) {
    let r = waterBoxes.get(p.i);
    if (r != null) return r;
    const water = p.m.filter((m) => WATER_MATS.has(D.materialNames[m[0]])).map((m) => [positions(m), indices(m)]);
    let L = null;
    r = true;
    for (const [P, I] of water)
      for (let k = 0; k < I.length; k += 3) {
        const a = I[k] * 3,
          b = I[k + 1] * 3,
          c = I[k + 2] * 3;
        if (Math.abs(P[a + 1] - P[b + 1]) > 1e-3 || Math.abs(P[a + 1] - P[c + 1]) > 1e-3) continue;
        if (!L) L = { y: P[a + 1], x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity, area: 0 };
        else if (Math.abs(L.y - P[a + 1]) > 1e-3) r = false;
        L.area += Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) / 2;
        for (const v of [a, b, c]) {
          L.x0 = Math.min(L.x0, P[v]);
          L.z0 = Math.min(L.z0, P[v + 2]);
          L.x1 = Math.max(L.x1, P[v]);
          L.z1 = Math.max(L.z1, P[v + 2]);
        }
      }
    // A curve's surface fits its extent too, without filling it.
    if (!L || Math.abs(L.area - (L.x1 - L.x0) * (L.z1 - L.z0)) > 0.01) r = false;
    const e = 5e-3;
    for (const [P, I] of water)
      for (let k = 0; r && k < I.length; k++) {
        const v = I[k] * 3;
        if (P[v] < L.x0 - e || P[v] > L.x1 + e || P[v + 2] < L.z0 - e || P[v + 2] > L.z1 + e || P[v + 1] > L.y + e) r = false;
      }
    waterBoxes.set(p.i, r);
    return r;
  }
  function tuftsOf(p) {
    if (tuftCache.has(p.i)) return tuftCache.get(p.i);
    // Grass triangles facing up: [material, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, area].
    const faces = [];
    let area = 0;
    for (const m of p.m) {
      if (!TUFT_ON.has(D.materialNames[m[0]])) continue;
      const P = positions(m),
        I = indices(m);
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3,
          b = I[i + 1] * 3,
          c = I[i + 2] * 3,
          ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2],
          vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2],
          nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx,
          l = Math.hypot(nx, ny, nz);
        if (l < 1e-6 || ny / l < 0.3) continue;
        faces.push([m[0], P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], nx / l, ny / l, nz / l, l / 2]);
        area += l / 2;
      }
    }
    if (!faces.length) return (tuftCache.set(p.i, null), null);
    // The same clumps on every machine and every load: a small seeded generator (mulberry32).
    let seed = (Math.imul(p.i + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const per = Math.max(TUFT.per, area / TUFT.max),
      pos = [],
      mat = [],
      tone = [];
    for (const f of faces) {
      const [mi, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, A] = f;
      // Two directions along the face: its first edge, and the one square to that.
      let tx = bx - ax, ty = by - ay, tz = bz - az;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
      for (let n = Math.floor(A / per + rnd()); n > 0; n--) {
        const r = Math.sqrt(rnd()),
          q = rnd(),
          wa = 1 - r,
          wb = r * (1 - q),
          wc = r * q,
          x = ax * wa + bx * wb + cx * wc,
          y = ay * wa + by * wb + cy * wc,
          z = az * wa + bz * wb + cz * wc,
          turn = rnd() * 6.2832;
        for (let k = 0; k < 3; k++) {
          const ang = turn + k * 2.0944 + (rnd() - 0.5) * 0.9,
            ca = Math.cos(ang),
            sa = Math.sin(ang),
            dx = tx * ca + sx * sa, dy = ty * ca + sy * sa, dz = tz * ca + sz * sa,
            h = TUFT.height[0] + (TUFT.height[1] - TUFT.height[0]) * rnd(),
            out = 0.05 + TUFT.lean * (0.4 + 0.6 * rnd()),
            w = TUFT.width * (0.4 + 0.2 * rnd()),
            // Half the blade's foot, square to the way it leans; the foot sits a hair under the grass.
            ex = (sx * ca - tx * sa) * w, ey = (sy * ca - ty * sa) * w, ez = (sz * ca - tz * sa) * w,
            fx = x + dx * 0.05 - nx * 0.03, fy = y + dy * 0.05 - ny * 0.03, fz = z + dz * 0.05 - nz * 0.03,
            px = x + dx * out + nx * h, py = y + dy * out + ny * h, pz = z + dz * out + nz * h,
            shade = Math.floor(rnd() * TUFT.tones.length);
          pos.push(fx - ex, fy - ey, fz - ez, fx + ex, fy + ey, fz + ez, px, py, pz, fx + ex, fy + ey, fz + ez, fx - ex, fy - ey, fz - ez, px, py, pz);
          mat.push(mi, mi);
          tone.push(shade, shade);
        }
      }
    }
    const made = pos.length ? { pos: new Float32Array(pos), mat, tone } : null;
    tuftCache.set(p.i, made);
    return made;
  }

  // The clumps drawn apart (TM.tufts), for a page that asks renderArrays for a part without them (noTufts): their own
  // instanced mesh beside the part's, far cheaper than riding in it. One triangle a blade on a two-sided material (in
  // the part's mesh each blade is two, one a side), lit and shadowed as before but casting no shadow (the shadow map
  // and the flat ground shadow drew every blade twice more, for shadows too small to see), and only near the camera:
  // blades shrink into the grass between fade[0] and fade[1] units away (by then a blade is a pixel or two), and groups
  // `cell` units across are skipped once wholly past fade[1]. A field of 576 StadiumGrass drew about 360 000 tuft
  // triangles a frame in the part's mesh, 41 000 this way. A page that does not know TM.tufts still gets them in the
  // part's mesh, as before.
  const TUFT_DRAW = { fade: [90, 180], cell: 40 };
  // three: { BufferGeometry, BufferAttribute }. The part's clumps in a colour slot as a geometry (null: none, or off):
  // position, normal, color, and tuftLift, how far each corner moves as the blade shrinks (its tip: down to its foot).
  function tuftGeometry(three, id, slotColors, toRgb) {
    const p = byId.get(id),
      t = p && tuftsWanted() ? tuftsOf(p) : null;
    if (!t) return null;
    // tuftsOf gives each blade as two triangles, front and back: the first of each pair.
    const n = t.mat.length >> 1,
      pos = new Float32Array(n * 9),
      nor = new Float32Array(n * 9),
      col = new Float32Array(n * 9),
      lift = new Float32Array(n * 9),
      base = new Map();
    for (let b = 0; b < n; b++) {
      const s = b * 18,
        o = b * 9,
        mi = t.mat[b * 2];
      for (let j = 0; j < 9; j++) pos[o + j] = t.pos[s + j];
      const ux = pos[o + 3] - pos[o], uy = pos[o + 4] - pos[o + 1], uz = pos[o + 5] - pos[o + 2],
        vx = pos[o + 6] - pos[o], vy = pos[o + 7] - pos[o + 1], vz = pos[o + 8] - pos[o + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      let rgb = base.get(mi);
      if (!rgb) base.set(mi, (rgb = toRgb(slotColors[D.materialNames[mi]] ?? D.materials[mi])));
      const k = TUFT.tones[t.tone[b * 2]];
      for (let v = 0; v < 3; v++) {
        nor[o + v * 3] = nx;
        nor[o + v * 3 + 1] = ny;
        nor[o + v * 3 + 2] = nz;
        col[o + v * 3] = Math.min(1, rgb[0] * k);
        col[o + v * 3 + 1] = Math.min(1, rgb[1] * k);
        col[o + v * 3 + 2] = Math.min(1, rgb[2] * k);
      }
      for (let j = 0; j < 3; j++) lift[o + 6 + j] = pos[o + 6 + j] - (pos[o + j] + pos[o + 3 + j]) / 2;
    }
    const g = new three.BufferGeometry();
    g.setAttribute('position', new three.BufferAttribute(pos, 3));
    g.setAttribute('normal', new three.BufferAttribute(nor, 3));
    g.setAttribute('color', new three.BufferAttribute(col, 3));
    g.setAttribute('tuftLift', new three.BufferAttribute(lift, 3));
    g.computeBoundingSphere();
    return g;
  }
  // Makes a vertex-coloured material (the page's own kind, so it can register it for its shadows like its others) the
  // clumps' one: two-sided, blades shrinking with distance. Returns it.
  function tuftMaterial(m) {
    const [near, far] = TUFT_DRAW.fade.map((v) => v.toFixed(1));
    m.side = 2; // THREE.DoubleSide
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec3 tuftLift;\nvoid main() {')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec4 tuftAt = modelMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vec4 tuftAt = modelMatrix * vec4(position, 1.0);
          #endif
          transformed -= tuftLift * smoothstep(${near}, ${far}, distance(tuftAt.xyz, cameraPosition));`,
        );
    };
    m.customProgramCacheKey = () => 'tmTufts';
    return m;
  }
  // three: { InstancedMesh, Matrix4 }. Puts the clumps of the parts an InstancedMesh draws (its instance matrices place
  // them in world space, as the track's do) beside it: children, so they leave, hide and are disposed with it, in groups
  // by CELL for the distance skip; they take no picks. Returns them.
  const tuftScenes = new WeakMap();
  function tuftsBeside(three, scene, parent, geometry, material) {
    if (!geometry || !material || !parent?.count) return [];
    const cells = new Map(),
      M = new three.Matrix4(),
      c = TUFT_DRAW.cell;
    for (let i = 0; i < parent.count; i++) {
      parent.getMatrixAt(i, M);
      const e = M.elements,
        k = Math.floor(e[12] / c) + ',' + Math.floor(e[13] / c) + ',' + Math.floor(e[14] / c);
      let l = cells.get(k);
      if (!l) cells.set(k, (l = []));
      l.push(M.clone());
    }
    const kids = [];
    for (const l of cells.values()) {
      const m = new three.InstancedMesh(geometry, material, l.length);
      for (let i = 0; i < l.length; i++) m.setMatrixAt(i, l[i]);
      m.matrixAutoUpdate = false;
      m.matrixWorldAutoUpdate = false;
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = true;
      m.raycast = () => {};
      m.computeBoundingSphere();
      parent.add(m);
      kids.push(m);
    }
    const dispose = parent.dispose;
    parent.dispose = function () {
      for (const m of kids) m.dispose();
      return dispose.apply(this, arguments);
    };
    let set = tuftScenes.get(scene);
    if (!set) {
      tuftScenes.set(scene, (set = new Set()));
      const before = scene.onBeforeRender,
        far = TUFT_DRAW.fade[1];
      scene.onBeforeRender = function (renderer, s, camera) {
        const e = camera.matrixWorld.elements;
        for (const m of set) {
          if (m.parent?.parent !== scene) {
            set.delete(m);
            continue;
          }
          // Squared distances: this runs for every tuft mesh in every pass of every frame, and Math.hypot is slow
          // on a page that swapped Math for its physics (Not So Weekly Shorts).
          const b = m.boundingSphere,
            dx = b.center.x - e[12],
            dy = b.center.y - e[13],
            dz = b.center.z - e[14],
            reach = far + b.radius;
          m.visible = dx * dx + dy * dy + dz * dz < reach * reach;
        }
        return before.apply(this, arguments);
      };
    }
    for (const m of kids) set.add(m);
    return kids;
  }
  const tuftDraw = { geometry: tuftGeometry, material: tuftMaterial, beside: tuftsBeside, fade: TUFT_DRAW.fade };

  // Render geometry for one colour slot: non-indexed positions and a matching colour array.
  // `toRgb(hex)` must return linear [r,g,b] (the page passes THREE.Color so it matches stock vertex colours).
  // Water is drawn last, surface before sides, and `groups` ([first vertex, count, material 1]) marks it for the
  // see-through water material; it is null for parts without water. Finish boxes use the same group (material 1) for
  // their own see-through material, and expandable checkpoints for the material that joins them side by side:
  // renderArrays.seeThrough says which one the last call's group is ('water', 'finish' or 'checkpoint'), and
  // tm_water.js's material() reads it, since every caller asks for that material straight after.
  const WATER_ORDER = { Water: 1, WaterSide: 2, FinishBox: 3, CpJoinPost: 4, CpJoinBanner: 4 };
  // A pool's floor top (StadiumWater's at 0.21) is exactly as high as a flat plate's, so a plate placed in a pool fought
  // with its floor in jagged stripes seen through the water (week 13 map 3's river has 131). Drawn 0.02 lower, under the
  // water's footprint, along with the water's bottom on it, the plate wins. Only where the block has a floor under its
  // water: water that reaches the block's lowest point is left alone, so a pool never sinks into the ground. Drawing
  // only: physics keeps the floor where it is.
  // Two pools overlapping fought the same way, floor against floor, where their floors differ (a shallow pool's lighter
  // one, another colour): each kind of pool and floor colour sinks by one of four depths (POOL_SINK plus 0 to 3
  // POOL_STEP), so two different floors mostly lie in different planes. Same kind and colour share one, which is fine:
  // their floors look the same.
  const POOL_SINK = 0.02,
    POOL_STEP = 0.01;
  function sinkPoolFloor(pos, groups, col, id) {
    let bottom = Infinity,
      low = Infinity,
      x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (let o = 1; o < pos.length; o += 3) low = Math.min(low, pos[o]);
    for (const [first, count] of groups)
      for (let o = first * 3; o < (first + count) * 3; o += 3) {
        bottom = Math.min(bottom, pos[o + 1]);
        x0 = Math.min(x0, pos[o]);
        x1 = Math.max(x1, pos[o]);
        z0 = Math.min(z0, pos[o + 2]);
        z1 = Math.max(z1, pos[o + 2]);
      }
    if (!(bottom > low + 1e-3)) return;
    const e = 1e-3,
      floor = [];
    for (let o = 0; o < pos.length; o += 3)
      if (Math.abs(pos[o + 1] - bottom) < 1e-4 && pos[o] > x0 - e && pos[o] < x1 + e && pos[o + 2] > z0 - e && pos[o + 2] < z1 + e) floor.push(o);
    if (!floor.length) return;
    // The water pieces' ids run in a row, so id % 4 sets neighbouring kinds apart; the colour shifts it.
    let h = 0;
    for (let k = 0; k < 3; k++) h = Math.imul(h ^ Math.round(col[floor[0] + k] * 255), 2246822519) ^ (h >>> 13);
    const sink = POOL_SINK + POOL_STEP * (((id | 0) + ((h >>> 0) % 4)) % 4);
    for (const o of floor) pos[o + 1] -= sink;
  }
  // noTufts: the page draws the grass tufts itself (TM.tufts), so they stay out of this mesh.
  function renderArrays(id, slotColors, toRgb, noTufts = false) {
    if (!hasBlocks([id])) console.warn('Better Editor part ' + id + ' is drawn before its blocks loaded');
    const p = byId.get(id),
      tufts = !noTufts && tuftsWanted() ? tuftsOf(p) : null;
    // Low water quality: water that isn't one box keeps only its surface (tm_water.js joins the boxes).
    const box = waterLow() && hasWater(id) ? waterIsBox(p) : null,
      kept = box === false ? p.m.filter((m) => D.materialNames[m[0]] != 'WaterSide') : p.m;
    renderArrays.waterBox = box === true;
    let tris = tufts ? tufts.pos.length / 3 : 0;
    for (const m of kept) tris += m[4];
    const pos = new Float32Array(tris * 3),
      col = new Float32Array(tris * 3),
      order = (m) => WATER_ORDER[D.materialNames[m[0]]] ?? 0,
      meshes = [...kept].sort((a, b) => order(a) - order(b)),
      groups = [];
    let o = 0;
    if (tufts) {
      pos.set(tufts.pos);
      const base = new Map();
      for (let t = 0; t < tufts.mat.length; t++) {
        const mi = tufts.mat[t];
        let rgb = base.get(mi);
        if (!rgb) base.set(mi, (rgb = toRgb(slotColors[D.materialNames[mi]] ?? D.materials[mi])));
        const k = TUFT.tones[tufts.tone[t]];
        for (let v = 0; v < 3; v++, o += 3) {
          col[o] = Math.min(1, rgb[0] * k);
          col[o + 1] = Math.min(1, rgb[1] * k);
          col[o + 2] = Math.min(1, rgb[2] * k);
        }
      }
    }
    for (const m of meshes) {
      if (order(m)) {
        const last = groups[groups.length - 1];
        if (last && last[3] == order(m)) last[1] += m[4];
        else groups.push([o / 3, m[4], 1, order(m)]);
      }
      const name = D.materialNames[m[0]],
        rgb = toRgb(slotColors[name] ?? D.materials[m[0]]),
        P = positions(m),
        I = indices(m);
      for (let i = 0; i < I.length; i++, o += 3) {
        const v = I[i] * 3;
        pos[o] = P[v];
        pos[o + 1] = P[v + 1];
        pos[o + 2] = P[v + 2];
        col[o] = rgb[0];
        col[o + 1] = rgb[1];
        col[o + 2] = rgb[2];
      }
    }
    renderArrays.seeThrough = !groups.length ? null : groups[0][3] == 3 ? 'finish' : groups[0][3] == 4 ? 'checkpoint' : 'water';
    if (renderArrays.seeThrough == 'water') sinkPoolFloor(pos, groups, col, id);
    if (!groups.length) return { pos, col, groups: null };
    groups.unshift([0, groups[0][0], 0]);
    return { pos, col, groups: groups.map((g) => g.slice(0, 3)) };
  }

  // ---- physics ---------------------------------------------------------------------------------------------------
  // The wasm reads part ids as one byte, so new blocks never reach it by id. Their triangles are transformed into
  // world space and appended to the terrain mesh it already takes; gates also send a proxy part for the trigger box.
  // Rotations are exact integer matrices, so the same track gives the same floats on every machine.
  const noPhysics = new Set(D.noPhysics ?? []);
  // Blocks carry a plain collision mesh (ph) next to their patterned render meshes.
  const physicsMeshes = (p) => (p.ph ? [p.ph] : p.m.filter((m) => !noPhysics.has(m[0])));
  function rotate(M, x, y, z) {
    return [M[0] * x + M[1] * y + M[2] * z, M[3] * x + M[4] * y + M[5] * z, M[6] * x + M[7] * y + M[8] * z];
  }

  // ---- 45 degree turns ----------------------------------------------------------------------------------------------
  // A part's rotation is a number of quarter turns about its axis, 0-3, or a half one more (0.5, 1.5, 2.5, 3.5): an
  // eighth turn. Track codes keep the half in bit 5 of the rotation byte (HALF_TURN). The physics engine only knows
  // quarter turns (its turn table has 24 entries), so a part turned by an eighth never reaches it as itself: its
  // triangles join the terrain mesh, a stock part's too (stockShape), and a checkpoint or finish is found here
  // (gateStep). Its matrix is the quarter turns' integer matrix times a 45 degree turn about the part's own up, so every
  // entry is 0, +-1 or +-sqrt(1/2) and the same track gives the same floats on every machine.
  const HALF_TURN = 32;
  const isHalf = (rot) => rot % 1 != 0;
  // Off the engine's grid: turned by an eighth, or on a half step (the editor's smallest grid). The engine takes neither, so
  // a stock part or gate there is built the same way as one turned by an eighth.
  const offGrid = (x, y, z, rot) => isHalf(rot) || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z);
  // The editor's R: an eighth turn with the 45 degree step on, else the next whole quarter (so a 45 degree part snaps back).
  const nextTurn = (rot, half) => (half ? (rot + 0.5) % 4 : (Math.floor(rot) + 1) % 4);
  // A part in a pasted selection: turn (selRot, selAxis) applied to (rot, axis). dr is the editor's own whole-turn rule.
  // The eighth turns the other way on axes 1, 3 and 5, so it changes sides when the part lands on one of those.
  function turnPart(dr, rot, axis, selRot, selAxis) {
    const out = dr(Math.floor(rot), axis, selRot, selAxis);
    if (isHalf(rot)) out.rotation = (out.rotation + ((axis & 1) == (out.rotationAxis & 1) ? 0.5 : 3.5)) % 4;
    return out;
  }
  const SQ = Math.SQRT1_2,
    halfMats = new Map();
  function rotM(axis, rot) {
    if (!isHalf(rot)) return D.rotations[axis][rot];
    const key = axis * 8 + rot * 2;
    let M = halfMats.get(key);
    if (M) return M;
    // The game turns parts on the negative axes the other way (its tile rotation and quaternion table agree).
    const A = D.rotations[axis][Math.floor(rot)],
      s = axis % 2 ? -SQ : SQ,
      Y = [SQ, 0, s, 0, 1, 0, -s, 0, SQ];
    M = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M.push(A[i * 3] * Y[j] + A[i * 3 + 1] * Y[3 + j] + A[i * 3 + 2] * Y[6 + j]);
    halfMats.set(key, M);
    return M;
  }
  // The game's own quaternion table (main.bundle.js module 5494), [axis][quarter turns], xyzw.
  const QUATS = [
    [[0, 0, 0, 1], [0, 0.7071067811865475, 0, 0.7071067811865476], [0, 1, 0, 0], [0, 0.7071067811865476, 0, -0.7071067811865475]],
    [[0, 0, 1, 0], [0.7071067811865475, 0, 0.7071067811865476, 0], [1, 0, 0, 0], [0.7071067811865476, 0, -0.7071067811865475, 0]],
    [[0, 0, -0.7071067811865477, 0.7071067811865475], [0.5, 0.5, -0.5, 0.5], [0.7071067811865475, 0.7071067811865477, 0, 0], [0.5, 0.5, 0.5, -0.5]],
    [[0, 0, 0.7071067811865475, 0.7071067811865476], [0.5, -0.5, 0.5, 0.5], [0.7071067811865476, -0.7071067811865475, 0, 0], [0.5, -0.5, -0.5, -0.5]],
    [[0.7071067811865475, 0, 0, 0.7071067811865476], [0.5, 0.5, 0.5, 0.5], [0, 0.7071067811865476, 0.7071067811865475, 0], [-0.5, 0.5, 0.5, -0.5]],
    [[-0.7071067811865477, 0, 0, 0.7071067811865475], [-0.5, -0.5, 0.5, 0.5], [0, -0.7071067811865475, 0.7071067811865477, 0], [0.5, -0.5, 0.5, -0.5]],
  ];
  // sin and cos of 22.5 degrees, written out (Math.sin may differ in the last bit between browsers)
  const S8 = 0.3826834323650898,
    C8 = 0.9238795325112867;
  // A part's turn as a quaternion [x, y, z, w]: the table's entry for whole quarter turns, and for a half one more that
  // times an eighth turn about the part's own up. The game's hT (both bundles) asks here for a half turn.
  function quat(rot, axis) {
    const q = QUATS[axis][Math.floor(rot)];
    if (!isHalf(rot)) return q.slice();
    const s = axis % 2 ? -S8 : S8,
      [x, y, z, w] = q;
    return [x * C8 - z * s, y * C8 + w * s, z * C8 + x * s, w * C8 - y * s];
  }
  // The tile cells (5-unit cubes, whole numbers) a part's tiles take up once turned: for quarter turns each tile is one
  // cell, the game's own TrackPart tiles.rotated; turned by an eighth a tile is a diamond over up to nine cells, and every
  // cell it overlaps by more than a hair is taken (so the editor's overlap checks, the eraser and the surfaces see it).
  // list: [x, y, z] tiles in the part's own frame, the tile at (0, 0, 0) spanning 0-1 on each axis.
  function turnTiles(list, rot, axis) {
    const M = rotM(axis, rot),
      cols = columns(M),
      ext = [0, 1, 2].map((d) => 0.5 * (Math.abs(M[d * 3]) + Math.abs(M[d * 3 + 1]) + Math.abs(M[d * 3 + 2]))),
      // the axes that can part a turned unit cube from a cell: the grid's, the cube's, and their cross products
      axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], ...cols];
    for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]])
      for (const b of cols) {
        const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        if (Math.hypot(c[0], c[1], c[2]) > 1e-9) axes.push(c);
      }
    const radius = axes.map((L) => 0.5 * (Math.abs(L[0]) + Math.abs(L[1]) + Math.abs(L[2])) + 0.5 * cols.reduce((t, b) => t + Math.abs(L[0] * b[0] + L[1] * b[1] + L[2] * b[2]), 0)),
      seen = new Set(),
      out = [],
      e = 1e-6;
    for (const [i, j, k] of list) {
      const c = rotate(M, i + 0.5, j + 0.5, k + 0.5),
        lo = [0, 1, 2].map((d) => Math.floor(c[d] - ext[d] + e)),
        hi = [0, 1, 2].map((d) => Math.ceil(c[d] + ext[d] - e) - 1);
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const key = x + '|' + y + '|' + z;
            if (seen.has(key)) continue;
            const dx = x + 0.5 - c[0],
              dy = y + 0.5 - c[1],
              dz = z + 0.5 - c[2];
            if (axes.some((L, n) => Math.abs(dx * L[0] + dy * L[1] + dz * L[2]) >= radius[n] - e * Math.hypot(L[0], L[1], L[2]))) continue;
            seen.add(key);
            out.push([x, y, z]);
          }
    }
    return out;
  }
  // Tile boxes ([[x0, y0, z0], [x1, y1, z1]], whole tiles, ends included: a part's c, or TM_DATA.stockTiles) as a list.
  function boxTiles(boxes) {
    const out = [];
    for (const [a, b] of boxes) for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) out.push([i, j, k]);
    return out;
  }
  // turnTiles of a part's tile boxes, kept with the boxes (a track has many copies of one part).
  const turnedBoxes = new WeakMap();
  function turnBoxes(boxes, rot, axis) {
    let m = turnedBoxes.get(boxes);
    if (!m) turnedBoxes.set(boxes, (m = new Map()));
    const key = axis * 8 + rot * 2;
    let out = m.get(key);
    if (!out) m.set(key, (out = turnTiles(boxTiles(boxes), rot, axis)));
    return out;
  }
  // Does any part of a track sit turned by an eighth or on a half step, is any checkpoint a Royale spawn, or has any checkpoint one of the
  // checkpoint colours? Such a track is always written as a PolyTrackBE1 code.
  function halfTurns(track) {
    let half = false;
    const spawns = track.__beSpawns;
    track.forEachPart((x, y, z, id, rot, axis, color, order) => {
      if (offGrid(x, y, z, rot) || (order != null && (spawns?.has(spawnKey(x, y, z)) || isCpColor(color)))) half = true;
    });
    return half;
  }
  // Checkpoint colours: more part colours (the game's colour byte, PartColor ids from CP_FIRST) that only checkpoints
  // have, each painting the banner and the line on the road (materials Checkpoint and CpJoinBanner). Never red, so a
  // checkpoint can't be taken for the finish. The ground under the banner is a choice of its own:
  //   0 to 3    yellow banner, the ground follows the environment (0) or is Summer's, Winter's or Desert's (1, 2, 3)
  //   48 to 55  banner k (0 to 7), the ground follows the environment
  //   56 to 79  banner k on a fixed ground g (1 Summer, 2 Winter, 3 Desert): 56 + (g - 1) * 8 + k
  // so each pair of ground and banner has exactly one id (cpPair, and back: cpGround, cpBanner). Every checkpoint part's
  // colour list (cpSlots, from the part's constructor in main.bundle.js and the simulation worker) gets one slot per
  // banner on the Summer colours, and hidden ones on the Winter and Desert colours. The track's meshes take the slot of
  // the ground a checkpoint really has (cpSlot), so 56 to 79 share these and need none of their own. Hidden ids are
  // never saved.
  const CP_FIRST = 48;
  const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
  const linHex = (r, g, b) => '#' + [r, g, b].map((c) => srgb(c).toString(16).padStart(2, '0')).join('');
  // Linear colours about as bright as the stock yellow (0.8, 0.597, 0).
  const CP_COLORS = [
    ['Blue', 0.02, 0.16, 0.8],
    ['Cyan', 0.0, 0.5, 0.75],
    ['Green', 0.04, 0.55, 0.04],
    ['Lime', 0.32, 0.75, 0.0],
    ['Orange', 0.9, 0.17, 0.0],
    ['Purple', 0.3, 0.04, 0.75],
    ['Pink', 0.85, 0.12, 0.45],
    ['White', 0.8, 0.8, 0.8],
  ].map(([name, r, g, b], k) => ({ id: CP_FIRST + k, name, hex: linHex(r, g, b) }));
  // One set of banners for each ground: the environment's, Summer, Winter, Desert.
  const isCpColor = (c) => c >= CP_FIRST && c < CP_FIRST + 4 * CP_COLORS.length;
  // The banner's own id (48 to 55), or 0 for the yellow one.
  const cpBanner = (c) => (isCpColor(c) ? CP_FIRST + ((c - CP_FIRST) % CP_COLORS.length) : 0);
  // The ground's colour id: 0 follows the environment. A checkpoint in a Block colour has that.
  const cpGround = (c) => (isCpColor(c) ? Math.floor((c - CP_FIRST) / CP_COLORS.length) : c);
  // The one id for a ground (0 to 3) and a banner (0 or 48 to 55).
  const cpPair = (ground, banner) => (banner ? banner + ground * CP_COLORS.length : ground);
  // Does a part with these colour slots (a Map) have this colour?
  const cpHas = (slots, c) => slots.has(cpBanner(c) || c);
  // The camera for a picture of a checkpoint on its colour buttons (112.bundle.js Rt): from the front and a little above.
  function cpView(cam, geometry, center) {
    geometry.boundingBox ?? geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox,
      d = [0.5, 0.62, 1].map((v) => v * 1e3),
      lo = [Infinity, Infinity],
      hi = [-Infinity, -Infinity];
    cam.position.set(center.x + d[0], center.y + d[1], center.z + d[2]);
    cam.lookAt(center.x, center.y, center.z);
    cam.updateMatrixWorld();
    for (let i = 0; i < 8; i++) {
      const p = cam.worldToLocal(center.clone().set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z));
      [p.x, p.y].forEach((v, k) => ((lo[k] = Math.min(lo[k], v)), (hi[k] = Math.max(hi[k], v))));
    }
    cam.translateX((lo[0] + hi[0]) / 2);
    cam.translateY((lo[1] + hi[1]) / 2);
    cam.zoom = 1.9 / Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  }
  const CP_HIDDEN = 256;
  const cpHiddenId = (c, env) => CP_HIDDEN + (c - CP_FIRST) * 4 + env;
  const cpHidden = (id) => id >= CP_HIDDEN;
  // PartColor ids of the environments' own colours: Summer 1, Winter 2, Desert 3.
  function cpSlots(slots, isCheckpoint) {
    if (!isCheckpoint || !Array.isArray(slots)) return slots;
    const env = new Map(slots.map((s) => [s.id, s])),
      base = env.get(1) ?? slots[0] ?? { colors: {} },
      out = slots.slice();
    for (const c of CP_COLORS) {
      const paint = { Checkpoint: c.hex, CpJoinBanner: c.hex };
      out.push({ id: c.id, colors: { ...base.colors, ...paint } });
      for (const e of [2, 3]) if (env.has(e)) out.push({ id: cpHiddenId(c.id, e), colors: { ...env.get(e).colors, ...paint } });
    }
    return out;
  }
  // The colour slot a placed part's mesh comes from: a checkpoint colour on Winter or Desert ground, its own or else the
  // environment's, takes that one's road colours. envColor is the environment's own PartColor id.
  function cpSlot(color, envColor) {
    if (!isCpColor(color)) return color;
    const ground = cpGround(color) || envColor,
      banner = cpBanner(color);
    return ground == 2 || ground == 3 ? cpHiddenId(banner, ground) : banner;
  }
  // The colours a track's edits touched (a Set), with the slots their meshes come from.
  function cpTouched(set, envColor) {
    for (const c of [...set]) isCpColor(c) && set.add(cpSlot(c, envColor));
  }
  // Royale spawns (Not So Weekly Shorts' Royale mode): after a car crosses a checkpoint number, a reset puts it at the
  // checkpoint of that number picked here. A track (TrackData or the editor's own) keeps them in __beSpawns, a Set of
  // "x|y|z" tile positions; a BE1 code sets ROYALE_SPAWN in each picked checkpoint's rotation byte. Readers from before
  // this ignore the bit.
  const ROYALE_SPAWN = 64;
  const spawnKey = (x, y, z) => x + '|' + y + '|' + z;
  const spawnsOf = (track) => (track?.__beSpawns?.size ? track.__beSpawns : null);
  function setSpawns(track, set) {
    if (set?.size) track.__beSpawns = new Set(set);
    else delete track.__beSpawns;
  }
  // The bit a part's rotation byte gets in a BE1 code (writers in main.bundle.js and the simulation worker).
  const spawnBit = (track, p) => (p.checkpointOrder != null && track.__beSpawns?.has(spawnKey(p.x, p.y, p.z)) ? ROYALE_SPAWN : 0);
  // A matrix's columns: the turned part's own x, y and z axes.
  const columns = (M) => [[M[0], M[3], M[6]], [M[1], M[4], M[7]], [M[2], M[5], M[8]]];
  // Two boxes, each a centre c, three unit axes A (A[k] = [x, y, z]) and half sizes h: do they overlap?
  function boxesMeet(c1, A1, h1, c2, A2, h2) {
    const d0 = c2[0] - c1[0],
      d1 = c2[1] - c1[1],
      d2 = c2[2] - c1[2];
    const apart = (L) => {
      const r =
        h1[0] * Math.abs(A1[0][0] * L[0] + A1[0][1] * L[1] + A1[0][2] * L[2]) +
        h1[1] * Math.abs(A1[1][0] * L[0] + A1[1][1] * L[1] + A1[1][2] * L[2]) +
        h1[2] * Math.abs(A1[2][0] * L[0] + A1[2][1] * L[1] + A1[2][2] * L[2]) +
        h2[0] * Math.abs(A2[0][0] * L[0] + A2[0][1] * L[1] + A2[0][2] * L[2]) +
        h2[1] * Math.abs(A2[1][0] * L[0] + A2[1][1] * L[1] + A2[1][2] * L[2]) +
        h2[2] * Math.abs(A2[2][0] * L[0] + A2[2][1] * L[1] + A2[2][2] * L[2]);
      return Math.abs(d0 * L[0] + d1 * L[1] + d2 * L[2]) > r;
    };
    for (const L of A1) if (apart(L)) return false;
    for (const L of A2) if (apart(L)) return false;
    for (const a of A1)
      for (const b of A2) {
        const L = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        if (L[0] * L[0] + L[1] * L[1] + L[2] * L[2] > 1e-12 && apart(L)) return false;
      }
    return true;
  }
  // A list of [x, y, z] tiles in the shape of the game's tile sets (forEach(x, y, z)).
  const listTiles = (list) => ({ forEach: (f) => list.forEach((q) => f(q[0], q[1], q[2])) });
  // Stock parts' tile boxes, by id (TM_DATA.stockTiles is by name).
  let stockById = null;
  function stockBoxes(id) {
    if (!stockById && stockIds.size) stockById = new Map([...stockIds].map(([n, i]) => [i, D.stockTiles?.[n]]));
    return stockById?.get(id) ?? null;
  }
  // The engine's collision shape (9 floats a triangle, the part's own frame) and trigger box of each stock part, kept as
  // the physics worker hands them to the engine (simulation_worker.bundle.js Init): a stock part turned by an eighth goes
  // into the terrain mesh instead, and its trigger box to gateStep.
  const stockShapes = new Map(),
    stockDetectors = new Map();
  // A checkpoint turned by an eighth (or on a half step) goes to the engine as this: a checkpoint whose trigger box is far out of reach, so
  // the engine still counts its order and holds the finish until it is passed (gateStep passes it).
  const FAR_CHECKPOINT = 254;
  const proxyById = new Map(proxyParts.map((q) => [q.id, q]));
  function stockShape(id, vertices, detector) {
    if (proxyById.has(id) || id == FAR_CHECKPOINT) return;
    stockShapes.set(id, vertices);
    if (detector) stockDetectors.set(id, detector);
    else stockDetectors.delete(id);
  }
  // The trigger box ({type, center, size}) of an id the engine sees, or null.
  const detectorOf = (pid) => (pid == null ? null : proxyById.has(pid) ? proxyById.get(pid).detector : stockDetectors.get(pid) ?? null);
  // A car's own axes from its quaternion (x, y, z; +z its nose), as the columns of its turn.
  const carAxes = (qx, qy, qz, qw) => [
    [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qw * qz), 2 * (qx * qz - qw * qy)],
    [2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)],
    [2 * (qx * qz + qw * qy), 2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy)],
  ];
  // Triangle t (index into I) of a part's mesh P, turned by M and moved to (wx, wy, wz), into T (9 numbers): the same
  // sums as rotate, without the small arrays (bobsleigh pieces have tens of thousands of triangles).
  const TRI = new Array(9).fill(0);
  function worldTri(M, P, I, t, wx, wy, wz, T) {
    for (let j = 0; j < 3; j++) {
      const q = I[t + j] * 3,
        x = P[q],
        y = P[q + 1],
        z = P[q + 2];
      T[3 * j] = M[0] * x + M[1] * y + M[2] * z + wx;
      T[3 * j + 1] = M[3] * x + M[4] * y + M[5] * z + wy;
      T[3 * j + 2] = M[6] * x + M[7] * y + M[8] * z + wz;
    }
  }

  // A mesh's triangles placed in the physics' vertex array from out[o] on; returns where they end. On its own, with
  // plain numbers: this runs for every corner of every collision triangle (4.5 million on week 13's map 5).
  function placeTris(out, o, M, P, I, wx, wy, wz, ox, oy, oz) {
    const m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5], m6 = M[6], m7 = M[7], m8 = M[8];
    for (let i = 0; i < I.length; i++, o += 3) {
      const v = I[i] * 3,
        a = P[v],
        b = P[v + 1],
        c = P[v + 2];
      out[o] = m0 * a + m1 * b + m2 * c + wx - ox;
      out[o + 1] = m3 * a + m4 * b + m5 * c + wy - oy;
      out[o + 2] = m6 * a + m7 * b + m8 * c + wz - oz;
    }
    return o;
  }

  // mod: the physics module (Emscripten), from a worker that knows eighth turns: gateStep makes respawn points with its
  // malloc. A track with a part turned by an eighth needs it (and stockShape's shapes), or the car would drive a
  // different track than the one drawn.
  function prepareCar(carId, mountain, off, track, rotatedTiles, mod = null) {
    let extra = 0,
      records = 0,
      half = false;
    const gates = [];
    const zones = [],
      cells = new Map(),
      spawns = [],
      // Plastic collision triangles by 5-unit cell, world coordinates: the bounce reads its surface normal from these.
      walls = { tris: [], cells: new Map() },
      // Level faces of bobsleigh ice by 5-unit column, world coordinates: the tops of its walls (see iceTop).
      tops = { tris: [], cells: new Map() },
      // Magnet faces (part.mg) by 5-unit cell, world coordinates: they hold the car (MAGNET).
      mags = { tris: [], cells: new Map() },
      used = new Set();
    let steps = false; // an engine part (stock, or a gate of ours) on a half step
    track.forEachPart((x, y, z, id, rot) => {
      const off = offGrid(x, y, z, rot);
      if (off && physicsId(id) != null) half = true;
      if (isHalf(rot)) half = true;
      else if (off && physicsId(id) != null) steps = true;
      if (physicsId(id, off ? 0.5 : rot) != null) records++;
      if (!isTM(id)) {
        if (off) {
          const shape = stockShapes.get(id);
          if (!shape) throw new Error('Better Editor: this track has a stock part turned by 45 degrees or on a half step, which this physics worker cannot build');
          extra += shape.length;
        }
        return;
      }
      const p = byId.get(id);
      used.add(id);
      for (const m of physicsMeshes(p)) extra += m[4] * 3;
    });
    if (half && !mod) throw new Error('Better Editor: this track has parts turned by 45 degrees or on half steps, which this physics worker cannot drive');
    fxBegin(carId, zones, cells, extra > 0, spawns, walls, tops, mags, gates, mod);
    cars.get(carId).floors = floorSpots(track, (id) => stockShapes.get(id));
    // A copy of the terrain tells Not So Weekly Shorts' worker that this car needs fxStep.
    if (extra == 0 && !half) return { vertices: cars.get(carId).floors.length ? mountain.slice() : mountain, records };

    loadSync([...used]);
    const out = new Float32Array(mountain.length + extra);
    out.set(mountain, 0);
    let o = mountain.length;
    const { x: ox, y: oy, z: oz } = off;
    // Cells a stock part takes up (its tiles), for markOverlaps.
    const stock = new Set();
    track.forEachPart((x, y, z, id, rot, axis, color, order) => {
      // A checkpoint or finish turned by an eighth or on a half step: gateStep tests its trigger box (the engine's for a stock gate, the
      // proxy's for one of ours), turned the way the part is, in world space.
      const half = offGrid(x, y, z, rot),
        det = half ? detectorOf(isTM(id) ? byId.get(id).p : id) : null;
      if (det && (det.type == 0 || det.type == 1)) {
        const M = rotM(axis, rot),
          c = rotate(M, det.center[0], det.center[1], det.center[2]);
        gates.push({ type: det.type, order: order ?? null, id, x, y, z, rot, axis, c: [x * 5 + c[0], y * 5 + c[1], z * 5 + c[2]], A: columns(M), h: [det.size[0] / 2, det.size[1] / 2, det.size[2] / 2] });
      }
      if (!isTM(id)) {
        if (!half) {
          rotatedTiles(id, rot, axis).forEach((tx, ty, tz) => stock.add(cellKey(x + tx, y + ty, z + tz)));
          return;
        }
        // A stock part turned by an eighth or on a half step: the engine's own shape for it (stockShape), turned, in the terrain mesh, with
        // stock road's grip (no surface of ours), its cells listed like one of our parts so overlaps find its faces.
        const M = rotM(axis, rot),
          V = stockShapes.get(id),
          o0 = o,
          wx = x * 5 - ox,
          wy = y * 5 - oy,
          wz = z * 5 - oz;
        for (let i = 0; i < V.length; i += 3, o += 3) {
          const a = V[i],
            b = V[i + 1],
            d = V[i + 2];
          out[o] = M[0] * a + M[1] * b + M[2] * d + wx;
          out[o + 1] = M[3] * a + M[4] * b + M[5] * d + wy;
          out[o + 2] = M[6] * a + M[7] * b + M[8] * d + wz;
        }
        const boxes = stockBoxes(id);
        if (boxes) addCells(cells, { u: null }, x, y, z, M, listTiles(turnBoxes(boxes, rot, axis)), [o0, o]);
        return;
      }
      const p = byId.get(id),
        M = rotM(axis, rot),
        wx = x * 5,
        wy = y * 5,
        wz = z * 5,
        o0 = o;
      const bouncy = p.u != null && SURFACES[p.u].bounce;
      for (const m of physicsMeshes(p)) o = placeTris(out, o, M, positions(m), indices(m), wx, wy, wz, ox, oy, oz);
      // The bounce's walls: the part's own bounce list (no deco, poles or gate banners) when it has one; the magnet's
      // faces from the part's magnet list.
      for (const [grid, list] of [[walls, bouncy ? (p.bw ? [p.bw] : physicsMeshes(p)) : []], [mags, p.mg ? [p.mg] : []]])
        for (const m of list) {
          const P = positions(m),
            I = indices(m);
          for (let t = 0; t < I.length; t += 3) {
            const k = grid.tris.length / 9;
            worldTri(M, P, I, t, wx, wy, wz, TRI);
            const T = TRI;
            grid.tris.push(T[0], T[1], T[2], T[3], T[4], T[5], T[6], T[7], T[8]);
            const x1 = Math.floor(Math.max(T[0], T[3], T[6]) / 5),
              y0 = Math.floor(Math.min(T[1], T[4], T[7]) / 5),
              y1 = Math.floor(Math.max(T[1], T[4], T[7]) / 5),
              z0 = Math.floor(Math.min(T[2], T[5], T[8]) / 5),
              z1 = Math.floor(Math.max(T[2], T[5], T[8]) / 5);
            for (let cx = Math.floor(Math.min(T[0], T[3], T[6]) / 5); cx <= x1; cx++)
              for (let cy = y0; cy <= y1; cy++)
                for (let cz = z0; cz <= z1; cz++) {
                  const key = cellKey(cx, cy, cz),
                    l = grid.cells.get(key);
                  l ? l.push(k) : grid.cells.set(key, [k]);
                }
          }
        }
      if (p.u != null && SURFACES[p.u].ice && SURFACES[p.u].ice.follow)
        for (const m of physicsMeshes(p)) {
          const P = positions(m),
            I = indices(m);
          for (let t = 0; t < I.length; t += 3) {
            worldTri(M, P, I, t, wx, wy, wz, TRI);
            const T = TRI;
            // Faces within 46 degrees of level, either winding (a steep slope's wall tops too).
            const ex = T[3] - T[0],
              ey = T[4] - T[1],
              ez = T[5] - T[2],
              fx = T[6] - T[0],
              fy = T[7] - T[1],
              fz = T[8] - T[2],
              ny = ez * fx - ex * fz;
            if (Math.abs(ny) < 0.69 * Math.hypot(ey * fz - ez * fy, ny, ex * fy - ey * fx)) continue;
            const k = tops.tris.length / 9;
            tops.tris.push(T[0], T[1], T[2], T[3], T[4], T[5], T[6], T[7], T[8]);
            for (let cx = Math.floor(Math.min(T[0], T[3], T[6]) / 5); cx <= Math.floor(Math.max(T[0], T[3], T[6]) / 5); cx++)
              for (let cz = Math.floor(Math.min(T[2], T[5], T[8]) / 5); cz <= Math.floor(Math.max(T[2], T[5], T[8]) / 5); cz++) {
                const key = cellKey(cx, 0, cz),
                  l = tops.cells.get(key);
                l ? l.push(k) : tops.cells.set(key, [k]);
              }
          }
        }
      addCells(cells, p, x, y, z, M, isHalf(rot) ? listTiles(turnBoxes(p.c, rot, axis)) : rotatedTiles(id, rot, axis), [o0, o]);
      if (p.sd && p.d) {
        // A gate whose road is not square to the grid: remember where it is and which way its road runs.
        const c = rotate(M, p.d.center[0], p.d.center[1], p.d.center[2]);
        spawns.push({ x: wx + c[0], y: wy + c[1], z: wz + c[2], dir: rotate(M, p.sd[0], p.sd[1], p.sd[2]) });
      }
      if (p.x) zones.push(zoneOf(p, wx, wy, wz, M));
    });
    markOverlaps(cells, stock, out, off);
    if (steps) engineParts(track); // last: it changes the next walk over the track
    return { vertices: out, records };
  }
  // The worker lists the engine's parts right after prepareCar, with one walk over the track (physicsId of each id and
  // turn, then its place as whole numbers). For a track with engine parts on half steps that walk is given the ones off
  // the grid as turned by an eighth, so physicsId leaves them out or puts FAR_CHECKPOINT there. This walk only.
  function engineParts(track) {
    const walk = track.forEachPart;
    track.forEachPart = function (f) {
      delete track.forEachPart;
      return walk.call(track, (x, y, z, id, rot, ...rest) => (offGrid(x, y, z, rot) ? f(Math.floor(x), Math.floor(y), Math.floor(z), id, 0.5, ...rest) : f(x, y, z, id, rot, ...rest)));
    };
  }

  // ---- respawns on roads that are not flat ------------------------------------------------------------------------------
  // The engine puts a respawn 0.35 over the checkpoint's own origin and level, whatever its road does: on a slope, a bank
  // or the bump road's crown the car came back inside the road and was thrown out or fell through. For every upright
  // checkpoint whose road is not the flat deck, floorSpots works out where the car stands on it instead, lying along the
  // road, once for each way through. A checkpoint with no floor of its own (the floating ones) takes the road it is over.
  const SPOT = { back: 1.35, up: 0.35, deck: 0.21, side: 0.7, ahead: 1.2 };
  // The highest face of tris (9 floats each, turned by M, moved to wx, wy, wz) straight under (x, top, z), or -Infinity.
  function faceUnder(tris, M, wx, wy, wz, x, top, z) {
    let best = -Infinity;
    for (let i = 0; i + 9 <= tris.length; i += 9) {
      const T = TRI;
      for (let v = 0; v < 9; v += 3) {
        const a = tris[i + v],
          b = tris[i + v + 1],
          c = tris[i + v + 2];
        T[v] = M[0] * a + M[1] * b + M[2] * c + wx;
        T[v + 1] = M[3] * a + M[4] * b + M[5] * c + wy;
        T[v + 2] = M[6] * a + M[7] * b + M[8] * c + wz;
      }
      const ux = T[3] - T[0],
        uz = T[5] - T[2],
        vx = T[6] - T[0],
        vz = T[8] - T[2],
        det = ux * vz - uz * vx;
      if (Math.abs(det) < 1e-9) continue; // upright, or no area
      const px = x - T[0],
        pz = z - T[2],
        a = (px * vz - pz * vx) / det,
        b = (ux * pz - uz * px) / det;
      if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue;
      const y = T[1] + a * (T[4] - T[1]) + b * (T[7] - T[1]);
      if (y <= top && y > best) best = y;
    }
    return best;
  }
  const solidTris = new Map();
  function trisOf(id, stockShapeOf) {
    if (!isTM(id)) return stockShapeOf(id) ?? null;
    let T = solidTris.get(id);
    if (T) return T;
    const p = byId.get(id);
    if (!p) return null;
    loadSync([id]);
    const ms = physicsMeshes(p);
    T = new Float32Array(ms.reduce((n, m) => n + m[4] * 3, 0));
    let o = 0;
    for (const m of ms) {
      const P = positions(m),
        I = indices(m);
      for (let i = 0; i < I.length; i++, o += 3) for (let k = 0; k < 3; k++) T[o + k] = P[I[i] * 3 + k];
    }
    solidTris.set(id, T);
    return T;
  }
  // One entry for each way through every such checkpoint: at (the engine's respawn point), pos and quat (the right one),
  // gate (its tile). stockShapeOf(id): a stock part's triangles.
  function floorSpots(track, stockShapeOf) {
    const out = [],
      gates = [];
    track.forEachPart((x, y, z, id, rot, axis, color, order) => {
      const p = order != null && axis == 0 && isTM(id) ? byId.get(id) : null;
      if (p?.d?.type === 0 && !/Checkpoint(Wall|Join(Road|Open)?Up)$/.test(p.n)) gates.push({ x, y, z, id, rot, p });
    });
    let all = null;
    for (const g of gates) {
      const M = rotM(0, g.rot),
        wx = g.x * 5,
        wy = g.y * 5,
        wz = g.z * 5,
        top = wy + g.p.d.center[1],
        own = trisOf(g.id, stockShapeOf);
      let list = [[own, M, wx, wy, wz]];
      const under = (x, z, from = top) => {
        let y = -Infinity;
        for (const [T, R, a, b, c] of list) y = Math.max(y, faceUnder(T, R, a, b, c, x, from, z));
        return y < wy - 2.5 ? null : y;
      };
      if (under(wx - M[2] * SPOT.back, wz - M[8] * SPOT.back) == null) {
        // Nothing of its own to stand on: what else is there.
        if (!all) {
          all = [];
          track.forEachPart((x, y, z, id, rot, axis) => all.push([x, y, z, id, rot, axis]));
        }
        list = [];
        for (const [x, y, z, id, rot, axis] of all) {
          if (Math.abs(x - g.x) > 24 || Math.abs(y - g.y) > 24 || Math.abs(z - g.z) > 24) continue;
          const T = trisOf(id, stockShapeOf);
          if (T?.length) list.push([T, rotM(axis, rot), x * 5, y * 5, z * 5]);
        }
      }
      for (const s of [1, -1]) {
        const fx = M[2] * s,
          fz = M[8] * s,
          x = wx - fx * SPOT.back,
          z = wz - fz * SPOT.back,
          y = under(x, z);
        if (y == null) continue;
        // The road's lie under the wheels: ahead and behind, right and left ((fz, -fx) is the car's own x).
        // Looked for from just over the spot: uphill the road can be higher than the middle of the trigger.
        const a = under(x + fx * SPOT.ahead, z + fz * SPOT.ahead, y + 2),
          b = under(x - fx * SPOT.ahead, z - fz * SPOT.ahead, y + 2),
          c = under(x + fz * SPOT.side, z - fx * SPOT.side, y + 2),
          d = under(x - fz * SPOT.side, z + fx * SPOT.side, y + 2),
          along = a == null || b == null ? 0 : (a - b) / (2 * SPOT.ahead),
          across = c == null || d == null ? 0 : (c - d) / (2 * SPOT.side);
        if (Math.abs(y - wy - SPOT.deck) < 0.1 && Math.abs(along) < 0.02 && Math.abs(across) < 0.02) continue; // the flat deck
        // Up is square to both, forward lies along the road.
        const n = Math.sqrt(along * along + across * across + 1),
          U = [(-along * fx - across * fz) / n, 1 / n, (-along * fz + across * fx) / n],
          m = Math.sqrt(1 + along * along),
          F = [fx / m, along / m, fz / m],
          X = [U[1] * F[2] - U[2] * F[1], U[2] * F[0] - U[0] * F[2], U[0] * F[1] - U[1] * F[0]],
          h = SPOT.up - SPOT.deck;
        out.push({ gate: g.x + '|' + g.y + '|' + g.z, at: [x, wy + SPOT.up, z], pos: [x + U[0] * h, y + U[1] * h, z + U[2] * h], quat: axesQuat(X, U, F) });
      }
    }
    return out;
  }
  // The quaternion (x, y, z, w) of the turn whose columns are X, Y and Z.
  function axesQuat(X, Y, Z) {
    const t = X[0] + Y[1] + Z[2];
    if (t > 0) {
      const s = 2 * Math.sqrt(t + 1);
      return [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4];
    }
    if (X[0] > Y[1] && X[0] > Z[2]) {
      const s = 2 * Math.sqrt(1 + X[0] - Y[1] - Z[2]);
      return [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s];
    }
    if (Y[1] > Z[2]) {
      const s = 2 * Math.sqrt(1 + Y[1] - X[0] - Z[2]);
      return [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s];
    }
    const s = 2 * Math.sqrt(1 + Z[2] - X[0] - Y[1]);
    return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s];
  }
  // The car passed a checkpoint: if its fresh respawn record is one of the floorSpots', put it on the road.
  function settleSpawn(c, carId, heap, stateBuffer) {
    const s = new DataView(stateBuffer),
      cp = s.getUint16(12 + (s.getUint8(11) & 2 ? 3 : 0), true);
    if (cp <= c.floorCp) return;
    c.floorCp = cp;
    const U = viewsOf(heap).U,
      car = carPointer(U, carId),
      rec = car ? U[(car + 180) >> 2] : 0;
    if (!rec) return;
    const F = viewsOf(heap).F,
      r = rec >> 2,
      q = c.floors.find((q) => Math.abs(q.at[0] - F[r]) + Math.abs(q.at[1] - F[r + 1]) + Math.abs(q.at[2] - F[r + 2]) < 0.05);
    if (!q) return;
    F.set(q.pos, r);
    F.set(q.quat, r + 4);
  }

  // The surface cells of one placed part (tile coordinates x, y, z; tiles: its rotated footprint). span: where its
  // collision triangles sit in the physics' vertex array (prepareCar); with it a part with no surface of its own gets an
  // entry too, so markOverlaps sees it covering another part's surface.
  function addCells(cells, p, x, y, z, M, tiles, span = null) {
    if (p.u == null && !p.r && !span) return;
    const entry = { u: p.u ?? null, r: p.r ? { x: x * 5, y: y * 5, z: z * 5, M, boxes: p.r, byCell: new Map() } : null, span };
    // On the fine grid (half steps) a tile straddles whole cells: the part goes in each cell it overlaps, once, and
    // those cells test all its boxes (byCell lists are per whole tile of the part).
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) {
      tiles.forEach((tx, ty, tz) => {
        for (const cx of cellsOf(x + tx))
          for (const cy of cellsOf(y + ty))
            for (const cz of cellsOf(z + tz)) {
              const k = cellKey(cx, cy, cz),
                l = cells.get(k);
              if (!l) cells.set(k, [entry]);
              else if (!l.includes(entry)) l.push(entry);
            }
      });
      return;
    }
    tiles.forEach((tx, ty, tz) => {
      const k = cellKey(x + tx, y + ty, z + tz),
        l = cells.get(k);
      l ? l.push(entry) : cells.set(k, [entry]);
      if (entry.r) entry.r.byCell.set(k, tileBoxes(p.r, M, tx, ty, tz));
    });
  }
  // A part's region boxes that reach into one of its tiles (tx, ty, tz: the tile's offset from the part, turned the way
  // the part is placed), in their order, so cellAt tests a few boxes instead of every box of a long curved verge. Any box
  // holding a point of the tile is in the list, so the surface found is the same. Shared by every copy of the part.
  const tileBoxCache = new WeakMap();
  function tileBoxes(boxes, M, tx, ty, tz) {
    let byTile = tileBoxCache.get(boxes);
    if (!byTile) tileBoxCache.set(boxes, (byTile = new Map()));
    const key = M.join() + '|' + tx + ',' + ty + ',' + tz;
    let list = byTile.get(key);
    if (list) return list;
    // the tile in the part's own frame: the world offsets [t * 5, t * 5 + 5] through M's transpose
    const W = [[tx * 5, tx * 5 + 5], [ty * 5, ty * 5 + 5], [tz * 5, tz * 5 + 5]],
      lo = [0, 0, 0],
      hi = [0, 0, 0];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const m = M[j * 3 + i];
        lo[i] += m * (m >= 0 ? W[j][0] : W[j][1]);
        hi[i] += m * (m >= 0 ? W[j][1] : W[j][0]);
      }
    const e = 1e-6;
    list = boxes.filter(([a, b]) => a[0] <= hi[0] + e && b[0] >= lo[0] - e && a[1] <= hi[1] + e && b[1] >= lo[1] - e && a[2] <= hi[2] + e && b[2] >= lo[2] - e);
    byTile.set(key, list);
    return list;
  }
  // Overlapping parts: where a cell holds more than one part (ours, or ours and a stock part) and one of ours has a
  // surface of its own, a wheel takes the surface of the part whose collision face it rests on, which is the face drawn
  // on top, not the first part listed (cellAt). l.over maps each entry of such a cell to its part's triangles that come
  // within OVER.reach of the cell (world coordinates, 9 numbers each), filled in by overTris when a wheel first rests
  // there (all of them up front were 185 MB on week 13's map 5); l.stock: a stock part is there too.
  // touch: how near a face the contact must be to count as resting on it; faces within tie of the nearest are a tie
  // (the same face twice, as two parts placed in the same spot), which the order of the parts settles as before.
  const OVER = { reach: 0.5, touch: 0.02, tie: 0.002 };
  function markOverlaps(cells, stock, out, off) {
    let source = null;
    for (const [k, l] of cells) {
      if (l.length + (stock.has(k) ? 1 : 0) < 2 || !l.some((e) => e.u != null || e.r)) continue;
      l.over = new Map();
      l.stock = stock.has(k);
      l.source = source ??= { out, x: off.x, y: off.y, z: off.z };
    }
  }
  // The triangles of entry e within OVER.reach of cell (cx, cy, cz), whose list is l, in the part's own order.
  function overTris(l, e, cx, cy, cz) {
    let T = l.over.get(e);
    if (T) return T;
    const L = [];
    if (e.span) {
      const { out, x, y, z } = l.source,
        R = OVER.reach;
      for (let i = e.span[0]; i < e.span[1]; i += 9) {
        const ax = out[i] + x,
          bx = out[i + 3] + x,
          gx = out[i + 6] + x;
        if (Math.floor((Math.min(ax, bx, gx) - R) / 5) > cx || Math.floor((Math.max(ax, bx, gx) + R) / 5) < cx) continue;
        const az = out[i + 2] + z,
          bz = out[i + 5] + z,
          gz = out[i + 8] + z;
        if (Math.floor((Math.min(az, bz, gz) - R) / 5) > cz || Math.floor((Math.max(az, bz, gz) + R) / 5) < cz) continue;
        const ay = out[i + 1] + y,
          by = out[i + 4] + y,
          gy = out[i + 7] + y;
        if (Math.floor((Math.min(ay, by, gy) - R) / 5) > cy || Math.floor((Math.max(ay, by, gy) + R) / 5) < cy) continue;
        L.push(ax, ay, az, bx, by, bz, gx, gy, gz);
      }
    }
    T = new Float64Array(L);
    l.over.set(e, T);
    return T;
  }
  // overTris of part i of the cell, with each triangle's bounds, OVER.touch wider (B: x from, to, y from, to, z from, to).
  function overFaces(l, i, cx, cy, cz) {
    const all = (l.faces ??= []),
      e = l[i];
    let f = all[i];
    if (f && f.e === e) return f;
    const T = overTris(l, e, cx, cy, cz),
      B = new Float64Array((T.length / 9) * 6),
      t = OVER.touch;
    for (let k = 0, b = 0; k < T.length; k += 9)
      for (let a = 0; a < 3; a++) {
        B[b++] = Math.min(T[k + a], T[k + a + 3], T[k + a + 6]) - t;
        B[b++] = Math.max(T[k + a], T[k + a + 3], T[k + a + 6]) + t;
      }
    return (all[i] = { e, T, B });
  }
  // How far (x, y, z) is from the nearest of the triangles T (9 numbers each), or Infinity past OVER.touch.
  const overPt = [0, 0, 0];
  function faceGap(faces, x, y, z) {
    const { T, B } = faces,
      t = OVER.touch;
    let best = Infinity;
    for (let i = 0, b = 0; i < T.length; i += 9, b += 6) {
      if (x < B[b] || x > B[b + 1] || z < B[b + 4] || z > B[b + 5] || y < B[b + 2] || y > B[b + 3]) continue;
      closestOnTri(x, y, z, T, i, overPt);
      const d = Math.hypot(x - overPt[0], y - overPt[1], z - overPt[2]);
      if (d < best) best = d;
    }
    return best <= t ? best : Infinity;
  }
  // A placed part's effect box in world space. fwd, right and up are the part's own +z, +x and +y turned the way it
  // is placed (bumpers kick along right), centre the middle of the box.
  // A box's half sizes (hx, hy, hz in the part's frame) turned by M, as world half sizes: for a quarter-turn matrix the
  // turned vector itself (min and max take its size), for an eighth turn the box's world bounds (min and max then hold the
  // turned box, and its obb the box itself, which fxTouch and zoneHas test).
  const halfWorld = (M, hx, hy, hz) =>
    M.some((v) => v % 1 != 0) ? [0, 3, 6].map((r) => Math.abs(M[r]) * hx + Math.abs(M[r + 1]) * hy + Math.abs(M[r + 2]) * hz) : rotate(M, hx, hy, hz);
  const obbOf = (M, centre, hx, hy, hz) => (M.some((v) => v % 1 != 0) ? { c: centre, A: columns(M), h: [hx, hy, hz] } : null);
  function zoneOf(p, wx, wy, wz, M) {
    const c = rotate(M, p.x.center[0], p.x.center[1], p.x.center[2]),
      s = halfWorld(M, p.x.size[0] / 2, p.x.size[1] / 2, p.x.size[2] / 2);
    // a bumper plate (the gates are driven through): how high the part stands, and the box that high (bumperTouch)
    let deck = null;
    if ((p.x.type == 'Bumper' || p.x.type == 'Bumper2') && !p.n.includes('Gate')) {
      const height = p.b[1][1],
        dc = rotate(M, p.x.center[0], height / 2, p.x.center[2]),
        ds = halfWorld(M, p.x.size[0] / 2, height / 2, p.x.size[2] / 2),
        base = [wx + dc[0], wy + dc[1], wz + dc[2]];
      deck = { height, base, min: [0, 1, 2].map((i) => [wx, wy, wz][i] + dc[i] - Math.abs(ds[i])), max: [0, 1, 2].map((i) => [wx, wy, wz][i] + dc[i] + Math.abs(ds[i])), obb: obbOf(M, base, p.x.size[0] / 2, height / 2, p.x.size[2] / 2) };
    }
    return {
      obb: obbOf(M, [wx + c[0], wy + c[1], wz + c[2]], p.x.size[0] / 2, p.x.size[1] / 2, p.x.size[2] / 2),
      deck,
      type: p.x.type,
      // a turbo plate, which pushes only while the car is on it (TURBO); the turbo gates keep their timed boost
      hold: (p.x.type in TURBO || p.x.type == 'Roulette') && !p.n.includes('Gate'),
      min: [wx + c[0] - Math.abs(s[0]), wy + c[1] - Math.abs(s[1]), wz + c[2] - Math.abs(s[2])],
      max: [wx + c[0] + Math.abs(s[0]), wy + c[1] + Math.abs(s[1]), wz + c[2] + Math.abs(s[2])],
      surface: p.x.surface != null ? wy + rotate(M, 0, p.x.surface, 0)[1] : null, // water level
      centre: [wx + c[0], wy + c[1], wz + c[2]],
      fwd: rotate(M, 0, 0, 1),
      right: rotate(M, 1, 0, 0),
      up: rotate(M, 0, 1, 0),
    };
  }
  // Effect blocks fire on first contact: the moment any part of the car, its hull or a wheel, reaches the effect's box
  // (the whole plate, edge to edge), not when the car's middle gets there (it used to be the middle 12 units of a
  // 20-unit plate, 5.7 units, 165 ms at 120 km/h, late). FX_BOX: the hull with its wheels round it, in the car's own
  // frame (+z its nose, +y its up; the car state's position and quaternion): hull centre (0, 0.616, -0.153), half
  // extents (0.773, 0.382, 1.843), wheels to 0.85 out and down to their tyres' bottoms. fxTouch tests it against an
  // effect box on the six face axes (the box's and the car's), so a car turned across a plate's corner can count a few
  // hundredths of a unit early, never late. Water keeps its own test (the car's middle, see fxStep). The page uses the
  // same function, so its banner and wheel looks fire on the same frame.
  const FX_BOX = { c: [0, 0.4, -0.153], h: [0.85, 0.6, 1.843] };
  // The zones fxStep has to look at: the ones the car can reach from where it is, and the ones it is still inside, in
  // track order. A zone only fires once FX_BOX (never more than 2.55 from the car's position) reaches its box, and water
  // takes the car's middle up to 3 over its surface, so a zone more than ZONE_PAD from the position on an axis is never
  // hit. Tracks drawn with thousands of effect plates spent most of a frame testing every one of them.
  const ZONE_PAD = 4,
    ZONE_CELL = 20,
    zoneGrids = new WeakMap();
  function zoneList(zones, inside, x, y, z) {
    let G = zoneGrids.get(zones);
    if (!G) {
      G = { all: zones.map((q, i) => i), always: [], cells: new Map(), cx: null, cy: null, cz: null, last: null };
      if (zones.length >= 32)
        zones.forEach((q, i) => {
          const lo = [0, 1, 2].map((a) => Math.floor((q.min[a] - ZONE_PAD) / ZONE_CELL)),
            hi = [0, 1, 2].map((a) => Math.floor((Math.max(q.max[a], a == 1 && q.surface != null ? q.surface : -Infinity) + ZONE_PAD) / ZONE_CELL));
          if (!lo.concat(hi).every(Number.isFinite) || (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 4096) return void G.always.push(i);
          for (let cx = lo[0]; cx <= hi[0]; cx++)
            for (let cy = lo[1]; cy <= hi[1]; cy++)
              for (let cz = lo[2]; cz <= hi[2]; cz++) {
                const k = cx + ',' + cy + ',' + cz,
                  l = G.cells.get(k);
                l ? l.push(i) : G.cells.set(k, [i]);
              }
        });
      zoneGrids.set(zones, G);
    }
    if (zones.length < 32 || !(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) return G.all;
    const cx = Math.floor(x / ZONE_CELL),
      cy = Math.floor(y / ZONE_CELL),
      cz = Math.floor(z / ZONE_CELL);
    // the car is nearly always in the cell it was in last time
    if (G.cx !== cx || G.cy !== cy || G.cz !== cz) (G.last = G.cells.get(cx + ',' + cy + ',' + cz) || []), (G.cx = cx), (G.cy = cy), (G.cz = cz);
    const cell = G.last;
    if (!G.always.length && !inside.size) return cell;
    const set = new Set(cell);
    for (const i of G.always) set.add(i);
    for (const i of inside) set.add(i);
    return set.size == cell.length ? cell : [...set].sort((a, b) => a - b);
  }
  // Each zone's bounds (from, to, by axis), ZONE_PAD wider: a car further out is not in it, nor near its water.
  function zoneReach(zones) {
    let B = zones.reach;
    if (!B) {
      B = zones.reach = new Float64Array(zones.length * 6);
      zones.forEach((q, i) => {
        for (let a = 0; a < 3; a++) {
          B[i * 6 + a * 2] = q.min[a] - ZONE_PAD;
          B[i * 6 + a * 2 + 1] = Math.max(q.max[a], a == 1 && q.surface != null ? q.surface : -Infinity) + ZONE_PAD;
        }
      });
    }
    return B;
  }
  function zoneFar(B, i, x, y, z) {
    const b = i * 6;
    return x < B[b] || x > B[b + 1] || z < B[b + 4] || z > B[b + 5] || y < B[b + 2] || y > B[b + 3];
  }
  function fxTouch(q, x, y, z, qx, qy, qz, qw) {
    const X0 = 1 - 2 * (qy * qy + qz * qz),
      X1 = 2 * (qx * qy + qw * qz),
      X2 = 2 * (qx * qz - qw * qy),
      Y0 = 2 * (qx * qy - qw * qz),
      Y1 = 1 - 2 * (qx * qx + qz * qz),
      Y2 = 2 * (qy * qz + qw * qx),
      Z0 = 2 * (qx * qz + qw * qy),
      Z1 = 2 * (qy * qz - qw * qx),
      Z2 = 1 - 2 * (qx * qx + qy * qy),
      c = FX_BOX.c,
      h = FX_BOX.h,
      C0 = x + X0 * c[0] + Y0 * c[1] + Z0 * c[2],
      C1 = y + X1 * c[0] + Y1 * c[1] + Z1 * c[2],
      C2 = z + X2 * c[0] + Y2 * c[1] + Z2 * c[2],
      r0 = Math.abs(X0) * h[0] + Math.abs(Y0) * h[1] + Math.abs(Z0) * h[2],
      r1 = Math.abs(X1) * h[0] + Math.abs(Y1) * h[1] + Math.abs(Z1) * h[2],
      r2 = Math.abs(X2) * h[0] + Math.abs(Y2) * h[1] + Math.abs(Z2) * h[2];
    if (C0 + r0 < q.min[0] || C0 - r0 > q.max[0] || C1 + r1 < q.min[1] || C1 - r1 > q.max[1] || C2 + r2 < q.min[2] || C2 - r2 > q.max[2]) return false;
    // a box turned by an eighth: min and max only bound it, so test the box itself
    if (q.obb) return boxesMeet([C0, C1, C2], [[X0, X1, X2], [Y0, Y1, Y2], [Z0, Z1, Z2]], h, q.obb.c, q.obb.A, q.obb.h);
    const b0 = (q.max[0] - q.min[0]) / 2,
      b1 = (q.max[1] - q.min[1]) / 2,
      b2 = (q.max[2] - q.min[2]) / 2,
      d0 = q.min[0] + b0 - C0,
      d1 = q.min[1] + b1 - C1,
      d2 = q.min[2] + b2 - C2;
    if (Math.abs(d0 * X0 + d1 * X1 + d2 * X2) > b0 * Math.abs(X0) + b1 * Math.abs(X1) + b2 * Math.abs(X2) + h[0]) return false;
    if (Math.abs(d0 * Y0 + d1 * Y1 + d2 * Y2) > b0 * Math.abs(Y0) + b1 * Math.abs(Y1) + b2 * Math.abs(Y2) + h[1]) return false;
    if (Math.abs(d0 * Z0 + d1 * Z1 + d2 * Z2) > b0 * Math.abs(Z0) + b1 * Math.abs(Z1) + b2 * Math.abs(Z2) + h[2]) return false;
    return true;
  }
  // A bumper plate kicks only a car that touches it. Its effect box is 5 units high and the kick's own hop stays inside
  // that, so by the box alone the next plates kicked a car flying over them, again and again (tmphys: 11 kicks from one
  // touch on a field of them). In the box (fxTouch) and: a wheel stands on something at the plate's height, so a car on
  // the ground is kicked as its nose reaches the plate, or the car is on its side or roof and its hull is down in the
  // deck. The box still decides when the car has left, so a hop that lands back on the same plate is no second kick.
  // points: the contact points of the wheels on the ground, 3 numbers each.
  const DECK_REACH = 0.5;
  // Is the point (x, y, z) in effect box q (water: the car's middle)? A box turned by an eighth is tested in its own
  // frame. flat: only across, the height is the caller's (water reaches from under its box to over its surface).
  function zoneHas(q, x, y, z, flat = false) {
    if (!q.obb) return x >= q.min[0] && x <= q.max[0] && (flat || (y >= q.min[1] && y <= q.max[1])) && z >= q.min[2] && z <= q.max[2];
    if (x < q.min[0] || x > q.max[0] || z < q.min[2] || z > q.max[2] || (!flat && (y < q.min[1] || y > q.max[1]))) return false;
    const { c, A, h } = q.obb,
      dx = x - c[0],
      dy = y - c[1],
      dz = z - c[2];
    for (let k = 0; k < 3; k++) if ((!flat || Math.abs(A[k][1]) < 0.5) && Math.abs(dx * A[k][0] + dy * A[k][1] + dz * A[k][2]) > h[k]) return false;
    return true;
  }
  function bumperTouch(q, points, x, y, z, qx, qy, qz, qw) {
    const D = q.deck,
      P = q.up;
    if (!D) return true;
    for (let i = 0; i < points.length; i += 3) {
      const h = (points[i] - D.base[0]) * P[0] + (points[i + 1] - D.base[1]) * P[1] + (points[i + 2] - D.base[2]) * P[2];
      if (Math.abs(h) <= D.height / 2 + DECK_REACH) return true;
    }
    const upright = 2 * (qx * qy - qw * qz) * P[0] + (1 - 2 * (qx * qx + qz * qz)) * P[1] + 2 * (qy * qz + qw * qx) * P[2];
    return upright < 0.5 && fxTouch(D, x, y, z, qx, qy, qz, qw);
  }
  // The contact points of the car's wheels that are on the ground (bumperTouch).
  function groundPoints(carId, heap) {
    const U = viewsOf(heap).U,
      F = viewsOf(heap).F,
      car = carPointer(U, carId),
      out = [];
    if (!car) return out;
    const wheels = U[(U[(car + 32) >> 2] + 144) >> 2];
    for (let w = 0; w < 4; w++) {
      const a = wheels + w * 284,
        g = a >> 2;
      if (heap[a + 84]) out.push(F[g + 4], F[g + 5], F[g + 6]);
    }
    return out;
  }
  // Every effect box on a track, for the page (water splashes, vehicle gates, bumpers).
  function zones(track) {
    const out = [];
    track.forEachPart((x, y, z, id, rot, axis) => {
      const p = isTM(id) ? byId.get(id) : null;
      if (p?.x) out.push(zoneOf(p, x * 5, y * 5, z * 5, rotM(axis, rot)));
    });
    return out;
  }
  // A part's footprint turned the way it is placed, in tiles: the game's own TrackPart tiles.rotated, for the page,
  // which has no worker to ask (axis: 0 +y, 1 -y, 2 +x, 3 -x, 4 +z, 5 -z).
  function tilesOf(p, rot, axis) {
    if (isHalf(rot)) return listTiles(turnBoxes(p.c, rot, axis));
    const out = [];
    for (const [a, b] of p.c)
      for (let i = a[0]; i <= b[0]; i++)
        for (let j = a[1]; j <= b[1]; j++)
          for (let k = a[2]; k <= b[2]; k++) {
            let t = i,
              e = j,
              n = k;
            if (axis == 1 || axis == 3 || axis == 5) [t, n] = rot == 1 ? [-n - 1, t] : rot == 2 ? [-t - 1, -n - 1] : rot == 3 ? [n, -t - 1] : [t, n];
            else [t, n] = rot == 1 ? [n, -t - 1] : rot == 2 ? [-t - 1, -n - 1] : rot == 3 ? [-n - 1, t] : [t, n];
            if (axis == 1) [t, e] = [-t - 1, -e - 1];
            else if (axis == 2) [t, e] = [e, -t - 1];
            else if (axis == 3) [t, e] = [-e - 1, t];
            else if (axis == 4) [e, n] = [-n - 1, e];
            else if (axis == 5) [e, n] = [n, -e - 1];
            out.push([t, e, n]);
          }
    return { forEach: (f) => out.forEach((q) => f(q[0], q[1], q[2])) };
  }
  // For the page (tyre looks, Wheel info): the same surface cells the physics builds for a car. surfaceAt(index, x, y,
  // z, px, py, pz) is the surface index (part.u) at that world point, or null for stock road; ask a little way under a
  // wheel's contact point (contact - 0.1 x normal) and pass the contact point itself, as the physics does. Where our
  // parts share a tile with each other or with a stock part (a grass curve's corner beside a road curve, a grass mound
  // over a stock turn), the wheel takes the surface of the part whose face it rests on (markOverlaps), so every part is
  // listed, a plain road too, and stock parts' tiles come from TM_DATA.stockTiles. Instead of gathering each shared
  // tile's faces up front, a lookup there measures each part's own faces near the contact point (pageGap), the same
  // nearest face markOverlaps' lists give within OVER.touch, so a big track costs nothing up front.
  // A race on older physics (Not So Weekly Shorts pins a week's tracks to a Better Editor commit) gets that physics'
  // rule: before version OVERLAP_PHYSICS the first part with a surface in the tile won, whatever the wheel rested on.
  const OVERLAP_PHYSICS = 26;
  let stockNames = null;
  // The index is kept with its track: every new car (each restart) and the HUD ask for it, and on a 46,000-part track
  // building it stops the page for over 100 ms. A walk over the parts (under 1 ms there) tells if it still fits, since
  // the editor changes a track in place.
  const builtIndex = new WeakMap();
  function surfaceIndex(track) {
    let physics = null;
    try {
      physics = self.__nswsWeekBE?.(track.getId())?.physics ?? null;
    } catch (e) {}
    const old = physics != null && physics < OVERLAP_PHYSICS;
    let n = 0,
      a = 0,
      b = 0;
    track.forEachPart((x, y, z, id, rot, axis) => {
      // positions are in half steps at the finest
      const at = Math.imul(x * 2, 73856093) ^ Math.imul(y * 2, 19349663) ^ Math.imul(z * 2, 83492791),
        what = (id << 6) | ((rot * 2) << 3) | axis;
      a = Math.imul(a ^ at, 16777619) + what;
      b = Math.imul(b + what, 31) ^ Math.imul(at, 2654435761);
      n++;
    });
    const key = n + ':' + a + ':' + b + ':' + old,
      had = builtIndex.get(track);
    if (had?.key === key) return had.cells;
    const cells = new Map(),
      stock = new Set();
    if (!old && !stockNames && stockIds.size) stockNames = new Map([...stockIds].map(([n, i]) => [i, n]));
    track.forEachPart((x, y, z, id, rot, axis) => {
      const p = isTM(id) ? byId.get(id) : null;
      if (!p) {
        const c = !old && D.stockTiles?.[stockNames?.get(id)];
        if (c) tilesOf({ c }, rot, axis).forEach((tx, ty, tz) => stock.add(cellKey(x + tx, y + ty, z + tz)));
        return;
      }
      // here the span is the placed part itself, for its faces later
      const M = rotM(axis, rot);
      if (old) addCells(cells, p, x, y, z, M, tilesOf(p, rot, axis));
      else addCells(cells, p, x, y, z, M, tilesOf(p, rot, axis), { p, id, M, x, y, z });
    });
    if (!old)
      for (const [k, l] of cells)
        if (l.length + (stock.has(k) ? 1 : 0) >= 2 && l.some((e) => e.u != null || e.r)) {
          l.over = PAGE_OVER;
          l.stock = stock.has(k);
        }
    builtIndex.set(track, { key, cells });
    return cells;
  }
  // A part's collision triangles in its own frame (9 numbers each) and, by OWN_BIN-unit bin of that frame, the
  // triangles that reach each bin: built once per part, the first time a wheel rests in a shared tile of one, or null
  // while its blocks are not loaded.
  const OWN_BIN = 2,
    ownTris = new WeakMap(),
    PAGE_OVER = new Map();
  function partTris(p, id) {
    const had = ownTris.get(p);
    if (had || !hasBlocks([id])) return had ?? null;
    const T = [],
      bins = new Map();
    for (const m of physicsMeshes(p)) {
      const P = positions(m),
        I = indices(m);
      for (let i = 0; i < I.length; i++) T.push(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]);
    }
    for (let i = 0; i < T.length; i += 9) {
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(T[i + k], T[i + 3 + k], T[i + 6 + k]) / OWN_BIN)),
        hi = [0, 1, 2].map((k) => Math.floor(Math.max(T[i + k], T[i + 3 + k], T[i + 6 + k]) / OWN_BIN));
      for (let bx = lo[0]; bx <= hi[0]; bx++)
        for (let by = lo[1]; by <= hi[1]; by++)
          for (let bz = lo[2]; bz <= hi[2]; bz++) {
            const k = cellKey(bx, by, bz),
              l = bins.get(k);
            l ? l.push(i) : bins.set(k, [i]);
          }
    }
    const g = { T: new Float64Array(T), bins };
    ownTris.set(p, g);
    return g;
  }
  // faceGap for a page lookup: how far the contact point is from the placed part's nearest face (q: the placed part),
  // or Infinity past OVER.touch, measured in the part's own frame (its turn keeps distances).
  const pageGap = (q, x, y, z) => {
    const g = partTris(q.p, q.id);
    if (!g) return Infinity;
    const M = q.M,
      dx = x - q.x * 5,
      dy = y - q.y * 5,
      dz = z - q.z * 5,
      lx = M[0] * dx + M[3] * dy + M[6] * dz,
      ly = M[1] * dx + M[4] * dy + M[7] * dz,
      lz = M[2] * dx + M[5] * dy + M[8] * dz,
      t = OVER.touch,
      T = g.T;
    let best = Infinity;
    const seen = new Set();
    for (let bx = Math.floor((lx - t) / OWN_BIN); bx <= Math.floor((lx + t) / OWN_BIN); bx++)
      for (let by = Math.floor((ly - t) / OWN_BIN); by <= Math.floor((ly + t) / OWN_BIN); by++)
        for (let bz = Math.floor((lz - t) / OWN_BIN); bz <= Math.floor((lz + t) / OWN_BIN); bz++)
          for (const i of g.bins.get(cellKey(bx, by, bz)) ?? []) {
            if (seen.has(i)) continue;
            seen.add(i);
            if (lx < Math.min(T[i], T[i + 3], T[i + 6]) - t || lx > Math.max(T[i], T[i + 3], T[i + 6]) + t) continue;
            if (ly < Math.min(T[i + 1], T[i + 4], T[i + 7]) - t || ly > Math.max(T[i + 1], T[i + 4], T[i + 7]) + t) continue;
            if (lz < Math.min(T[i + 2], T[i + 5], T[i + 8]) - t || lz > Math.max(T[i + 2], T[i + 5], T[i + 8]) + t) continue;
            closestOnTri(lx, ly, lz, T, i, overPt);
            const d = Math.hypot(lx - overPt[0], ly - overPt[1], lz - overPt[2]);
            if (d < best) best = d;
          }
    return best <= t ? best : Infinity;
  };
  const surfaceAt = (index, x, y, z, px, py, pz) => cellAt(index, x, y, z, px, py, pz);
  // id written into the wasm's one-byte part record, or null when the part has no record there. A part turned by an
  // eighth (rot) has none, but a checkpoint's place is taken by FAR_CHECKPOINT so the engine still counts it.
  const physicsId = (id, rot = 0) => {
    const q = isTM(id) ? (byId.get(id).p ?? null) : id;
    if (q == null || !isHalf(rot)) return q;
    return detectorOf(q)?.type === 0 ? FAR_CHECKPOINT : null;
  };
  // Expandable checkpoints (catalog.js joinCheckpoint): pieces that touch draw as one checkpoint (tm_water.js), so the
  // editor gives them one number and one label. joinInfo: null, or what kind of piece the part is (road: road width,
  // up: an extension, air: a floating piece, which is its own extension).
  const JOIN_RE = /CheckpointJoin(Road|Open|Air)?(Up)?$/;
  function joinInfo(id) {
    const p = byId.get(id),
      m = p && JOIN_RE.exec(p.n);
    return m ? { fam: p.n.slice(0, m.index), road: !!m[1] && m[1] != 'Air', up: !!m[2], air: m[1] == 'Air' } : null;
  }
  // Two placed pieces ({ id or type, x, y, z, rotation, rotationAxis }, tile units) touch: one block (4 tiles) apart along
  // the banner, or one layer apart along their up, with the same up and the banners in line (back to front counts).
  function joinTouch(a, b) {
    const A = rotM(a.rotationAxis, a.rotation),
      B = rotM(b.rotationAxis, b.rotation),
      dot = (i, j) => A[i] * B[j] + A[i + 3] * B[j + 3] + A[i + 6] * B[j + 6];
    if (Math.abs(dot(0, 0)) < 0.99 || dot(1, 1) < 0.99) return false;
    const d = [b.x - a.x, b.y - a.y, b.z - a.z],
      along = (c, k) => Math.hypot(d[0] - A[c] * k, d[1] - A[c + 3] * k, d[2] - A[c + 6] * k) < 0.01;
    return along(0, 4) || along(0, -4) || along(1, 1) || along(1, -1);
  }
  const joinId = (p) => p.id ?? p.type;
  // Every piece joined to start through touching ones (same number only when sameOrder), start included.
  function joinGroup(list, start, sameOrder) {
    const out = [start],
      left = list.filter((q) => q !== start && joinInfo(joinId(q)) && (!sameOrder || q.checkpointOrder == start.checkpointOrder));
    for (let i = 0; i < out.length; i++)
      for (let j = left.length - 1; j >= 0; j--) if (joinTouch(out[i], left[j])) out.push(left.splice(j, 1)[0]);
    return out;
  }
  // The number a piece placed here takes: the lowest of the pieces it touches, or null (not a piece, or alone).
  function joinOrder(list, part) {
    if (!joinInfo(part.id)) return null;
    let best = null;
    for (const q of list) if (q.checkpointOrder != null && joinInfo(joinId(q)) && joinTouch(part, q) && (best == null || q.checkpointOrder < best)) best = q.checkpointOrder;
    return best;
  }
  // The editor's checkpoint number labels (112.bundle.js, getCheckpoints() entries): one for each joined checkpoint, in
  // the middle of its bottom row, instead of one on every piece.
  function joinLabels(cps) {
    const out = [],
      done = new Set();
    for (const c of cps) {
      if (done.has(c)) continue;
      if (!joinInfo(c.type)) {
        out.push(c);
        continue;
      }
      const g = joinGroup(cps, c, true),
        y = Math.min(...g.map((q) => q.y)),
        low = g.filter((q) => q.y == y);
      for (const q of g) done.add(q);
      out.push({ ...c, x: low.reduce((t, q) => t + q.x, 0) / low.length, y, z: low.reduce((t, q) => t + q.z, 0) / low.length });
    }
    return out;
  }
  // The fine grid: every part may sit on half steps. The engine only takes whole ones, so its own parts (stock ones and
  // gates) are built like parts turned by an eighth there (offGrid).
  const fineOk = (id) => id != null && (isTM(id) ? byId.has(id) : stockBoxes(id) != null);
  // The whole tile cells a coordinate's tile covers: its own, or the two a half step straddles.
  const cellsOf = (v) => (Number.isInteger(v) ? [v] : [Math.floor(v), Math.floor(v) + 1]);
  // The editor's part grid ("x|y|z" keys of whole cells): the cells a tile at (x, y, z) covers, as triples or keys, and
  // whether the tile overlaps a box of tiles. The box's corners are its first and last cells, both included, and its
  // cells are `cell` tiles wide: 1, or 0.5 for the cut and copy box on the fine grid (corners on half steps). For a box
  // of whole cells that is the same as any of its cells being inside.
  function tileCells(x, y, z) {
    const out = [];
    for (const a of cellsOf(x)) for (const b of cellsOf(y)) for (const c of cellsOf(z)) out.push([a, b, c]);
    return out;
  }
  const tileKeys = (x, y, z) => tileCells(x, y, z).map(([a, b, c]) => a + '|' + b + '|' + c);
  const spans = (v, lo, hi, cell = 1) => v < hi + cell && v + 1 > lo;
  const tileInBox = (x, y, z, x0, y0, z0, x1, y1, z1, cell = 1) =>
    spans(x, x0, x1, cell) && spans(y, y0, y1, cell) && spans(z, z0, z1, cell);

  // ---- cut and copy by shape ------------------------------------------------------------------------------------------
  // The copy and cut box (corners and cell size as tileInBox) takes a part when what is drawn of it reaches into the box,
  // not when one of its tile cells does: the empty inside of a turn or the air over a slope takes nothing. A triangle
  // counts when it goes into the box anywhere, in the part's own cells or out of them (slope fills, slope pillars and
  // finish boxes are drawn past their cells, and a curve's edge cuts the corners of cells next to its own by up to 0.3);
  // out of them it must go in by more than SEL_OUT, so a sliver too thin to see doesn't take it. A triangle lying flat on
  // a face of the box over some area counts only where that face is in one of the part's own cells: on the cell's own
  // edge always (a road's deck on the box's floor, a wall drawn on the far side of its cell), and where a half-tile box
  // cuts through the cell only when the triangle faces out of the box, its solid inside (so the air over a half-height
  // block or beside a wall takes nothing). The next block's side on the box's edge never counts, and a triangle that only
  // meets a face along an edge or at a corner doesn't.
  const SEL_EPS = 0.01,
    SEL_OUT = 0.1;
  // What is drawn of a part, 9 floats a triangle in its own frame: a stock part's merged models (its store entry keeps
  // them as physicsShapeVertices), a new block's render meshes (tufts are only drawn on top, so left out). null while a
  // new block's bytes are not here.
  const selShapes = new Map();
  function selTris(entry) {
    const cfg = entry.configuration;
    if (!cfg.tm) return entry.physicsShapeVertices ?? null;
    let T = selShapes.get(cfg.id);
    if (T) return T;
    const p = byId.get(cfg.id);
    if (!p || !hasBlocks([cfg.id])) return null;
    let n = 0;
    for (const m of p.m) n += m[4];
    T = new Float32Array(n * 3);
    let o = 0;
    for (const m of p.m) {
      const P = positions(m),
        I = indices(m);
      for (let i = 0; i < I.length; i++, o += 3) T.set(P.subarray(I[i] * 3, I[i] * 3 + 3), o);
    }
    selShapes.set(cfg.id, T);
    return T;
  }
  // Does triangle T (9 numbers) meet the box at c with half sizes h? Separating axes: the box's, the triangle's normal
  // and the nine edge-by-axis crosses. Touching counts.
  const SV = [new Float64Array(3), new Float64Array(3), new Float64Array(3)],
    SE = [new Float64Array(3), new Float64Array(3), new Float64Array(3)],
    SA = new Float64Array(3);
  function triHitsBox(T, c, h) {
    for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) SV[k][d] = T[k * 3 + d] - c[d];
    for (let d = 0; d < 3; d++) {
      const a = SV[0][d],
        b = SV[1][d],
        e = SV[2][d];
      if (Math.min(a, b, e) > h[d] || Math.max(a, b, e) < -h[d]) return false;
    }
    for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) SE[k][d] = SV[(k + 1) % 3][d] - SV[k][d];
    const e0 = SE[0],
      e1 = SE[1],
      nx = e0[1] * e1[2] - e0[2] * e1[1],
      ny = e0[2] * e1[0] - e0[0] * e1[2],
      nz = e0[0] * e1[1] - e0[1] * e1[0],
      s = nx * SV[0][0] + ny * SV[0][1] + nz * SV[0][2];
    if (Math.abs(s) > h[0] * Math.abs(nx) + h[1] * Math.abs(ny) + h[2] * Math.abs(nz)) return false;
    const a = SA;
    for (const e of SE)
      for (let d = 0; d < 3; d++) {
        // the axis: unit d crossed with edge e
        a[d] = 0;
        a[(d + 1) % 3] = -e[(d + 2) % 3];
        a[(d + 2) % 3] = e[(d + 1) % 3];
        const r = h[0] * Math.abs(a[0]) + h[1] * Math.abs(a[1]) + h[2] * Math.abs(a[2]),
          p0 = a[0] * SV[0][0] + a[1] * SV[0][1] + a[2] * SV[0][2],
          p1 = a[0] * SV[1][0] + a[1] * SV[1][1] + a[2] * SV[1][2],
          p2 = a[0] * SV[2][0] + a[1] * SV[2][1] + a[2] * SV[2][2];
        if (Math.min(p0, p1, p2) > r || Math.max(p0, p1, p2) < -r) return false;
      }
    return true;
  }
  // Does world triangle T reach into region [lo, hi] (world units), a cell's share of the box, as the section's comment
  // says? own: per face (2 * axis + 0 low, 1 high), whether it is the cell's own edge or a cut through it; sg: -1 when the
  // part's matrix mirrors it (its triangles then face the other way, as three.js draws them).
  const SC = [0, 0, 0],
    SH = [0, 0, 0];
  function triInRegion(T, lo, hi, own, sg) {
    const e = SEL_EPS;
    for (let d = 0; d < 3; d++) {
      SC[d] = (lo[d] + hi[d]) / 2;
      SH[d] = (hi[d] - lo[d]) / 2 - e;
    }
    if (triHitsBox(T, SC, SH)) return true;
    // flat on a face: within e of its plane at all three corners, and over its inside (pulled in by e) the other two ways
    for (let d = 0; d < 3; d++)
      for (let s = 0; s < 2; s++) {
        const at = s ? hi[d] : lo[d];
        if (Math.abs(T[d] - at) >= e || Math.abs(T[3 + d] - at) >= e || Math.abs(T[6 + d] - at) >= e) continue;
        if (!own[2 * d + s]) {
          // its normal along d (the triangle's corners in order, as drawn: it is seen from the side it points to)
          const a = (d + 1) % 3,
            b = (d + 2) % 3,
            n = sg * ((T[3 + a] - T[a]) * (T[6 + b] - T[b]) - (T[3 + b] - T[b]) * (T[6 + a] - T[a]));
          if (s ? n <= 0 : n >= 0) continue;
        }
        const c = SC[d],
          h = SH[d];
        SC[d] = at;
        SH[d] = e;
        const hit = triHitsBox(T, SC, SH);
        SC[d] = c;
        SH[d] = h;
        if (hit) return true;
      }
    return false;
  }
  // What is drawn of a part fits in this box in its own frame (min xyz, max xyz), worked out once per shape.
  const selBounds = new WeakMap();
  function shapeBounds(S) {
    let B = selBounds.get(S);
    if (B) return B;
    B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 3 <= S.length; i += 3)
      for (let d = 0; d < 3; d++) {
        if (S[i + d] < B[d]) B[d] = S[i + d];
        if (S[i + d] > B[3 + d]) B[3 + d] = S[i + d];
      }
    selBounds.set(S, B);
    return B;
  }
  // Does shape S placed by matrix M (column-major) come within SEL_EPS of the world box [lo, hi]? Its bounds' corners.
  function boundsMeet(S, M, lo, hi) {
    const B = shapeBounds(S),
      wlo = [Infinity, Infinity, Infinity],
      whi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 8; k++) {
      const x = B[k & 1 ? 3 : 0],
        y = B[k & 2 ? 4 : 1],
        z = B[k & 4 ? 5 : 2];
      for (let d = 0; d < 3; d++) {
        const v = M[d] * x + M[4 + d] * y + M[8 + d] * z + M[12 + d];
        if (v < wlo[d]) wlo[d] = v;
        if (v > whi[d]) whi[d] = v;
      }
    }
    for (let d = 0; d < 3; d++) if (whi[d] < lo[d] - SEL_EPS || wlo[d] > hi[d] + SEL_EPS) return false;
    return true;
  }
  // q: a placed part of the editor's track (main.bundle.js getPartsWithin and deletePartsWithin); the box's corners and
  // cell size as tileInBox.
  const SEL_T = new Float64Array(9),
    BC = [0, 0, 0],
    BH = [0, 0, 0];
  function partInBox(q, x0, y0, z0, x1, y1, z1, cell = 1) {
    const B0 = [x0, y0, z0],
      B1 = [x1 + cell, y1 + cell, z1 + cell],
      regions = [];
    let whole = true;
    q.trackPartData.configuration.tiles.rotated(q.rotation, q.rotationAxis).forEach((i, j, k) => {
      const c = [q.x + i, q.y + j, q.z + k];
      if (!tileInBox(c[0], c[1], c[2], x0, y0, z0, x1, y1, z1, cell)) return void (whole = false);
      const lo = [0, 0, 0],
        hi = [0, 0, 0],
        own = [];
      for (let d = 0; d < 3; d++) {
        lo[d] = Math.max(c[d], B0[d]);
        hi[d] = Math.min(c[d] + 1, B1[d]);
        own.push(lo[d] == c[d], hi[d] == c[d] + 1);
      }
      if (!own.every(Boolean)) whole = false;
      regions.push([lo.map((v) => v * 5), hi.map((v) => v * 5), own]);
    });
    // every cell inside the box: so is everything drawn
    if (whole && regions.length) return true;
    const S = selTris(q.trackPartData);
    if (!S) return regions.length > 0;
    const lo = B0.map((v) => v * 5),
      hi = B1.map((v) => v * 5),
      M = q.matrix.elements,
      T = SEL_T;
    if (!boundsMeet(S, M, lo, hi)) return false;
    const sg =
      M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0 ? -1 : 1;
    for (let d = 0; d < 3; d++) {
      BC[d] = (lo[d] + hi[d]) / 2;
      BH[d] = (hi[d] - lo[d]) / 2 - SEL_OUT;
    }
    for (let t = 0; t + 9 <= S.length; t += 9) {
      for (let v = 0; v < 9; v += 3) {
        const x = S[t + v],
          y = S[t + v + 1],
          z = S[t + v + 2];
        T[v] = M[0] * x + M[4] * y + M[8] * z + M[12];
        T[v + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
        T[v + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      }
      if (!near(T, lo, hi)) continue;
      if (triHitsBox(T, BC, BH)) return true;
      for (const [a, b, own] of regions) if (near(T, a, b) && triInRegion(T, a, b, own, sg)) return true;
    }
    return false;
  }
  // T's bounds meet [lo, hi] grown by SEL_EPS
  function near(T, lo, hi) {
    for (let d = 0; d < 3; d++)
      if (Math.max(T[d], T[3 + d], T[6 + d]) < lo[d] - SEL_EPS || Math.min(T[d], T[3 + d], T[6 + d]) > hi[d] + SEL_EPS) return false;
    return true;
  }
  function halfSteps(track) {
    let half = false;
    track.forEachPart((x, y, z) => {
      if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) half = true;
    });
    return half;
  }

  function proxyConfigs() {
    // A tiny triangle far below the world: the wasm needs a shape, and only the trigger box matters.
    const shape = new Float32Array([0, -4000, 0, 0.01, -4000, 0, 0, -4000, 0.01]);
    return proxyParts
      .map((q) => ({ id: q.id, vertices: shape, detector: q.detector, startOffset: q.startOffset }))
      .concat([{ id: FAR_CHECKPOINT, vertices: shape, detector: { type: 0, center: [0, -1e30, 0], size: [0, 0, 0] }, startOffset: null }]);
  }

  // ---- surfaces and effect plates -----------------------------------------------------------------------------------
  // All of this runs per physics frame (1 ms) around updateCarModel, so ghosts and verification see the same thing.
  // Turbo plates (zone hold) push the car along its nose only while it touches the plate with a wheel on the ground:
  // push units/s^2, nothing after it leaves. Crossing a 20-long plate at 180 km/h (about 24 units with the car's length)
  // gains what the old timed boost gave, +100 / +150 / +190 km/h; slower cars stay on longer and gain more.
  // Turbo gates (the arches, 3 long) keep the timed boost: hardest the moment you cross them, fading to nothing over
  // `frames`, accel the average.
  const TURBO = { Turbo: { accel: 28, frames: 1000, push: 60 }, Super: { accel: 42, frames: 1400, push: 90 }, Ultra: { accel: 52, frames: 1800, push: 110 } };
  // Reactor boosts, after TM2020's oriented ReactorBoost(2): two plates, the reactor boost and the super one. Which way it
  // boosts depends on the way you cross the plate: along its arrow it is an UP boost, against it a DOWN boost. It lasts
  // `frames` from the plate whether it is used or not; a later reactor plate replaces it with a fresh timer.
  // Nothing holds the car up, level or on a course: the boost only adds forces while the gas is held, and everything
  // else (its attitude, its spin, its momentum, the game's gravity, damping and downforce) is the stock car's own.
  // UP: on the ground nothing (the car drives as it does without one); in the air the jets push it up along world up
  // with `lift` units/s^2 (REACTOR_AIR from, full: only once it has been off the ground a moment, so a kerb or a seam
  // never starts a climb). DOWN: on the ground it presses the car into the ground (along the wheels' mean contact
  // normal, so it sticks to walls and over crests), in the air it pushes it down along world down; press: units/s^2.
  // In the air, up or down, the jets also push along the nose and steering turns the car (REACTOR_AIR).
  // level: 1 reactor, 2 super. G: the game's gravity (tools/test/tmphys.mjs reactor: in free fall the car gains 15.5
  // units/s^2 at 2 units/s, less the faster it falls, as the game damps all velocity by about 0.17 per second: 16 at
  // rest, not 9.81). A reactor's lift is a little over gravity, so with the game's own damping and downforce (and its
  // nose pitching down as it flies) the car falls much slower than without (leaving a ledge on the gas: 5 units in 3 s
  // at 150 km/h, 22 at 300, against 60 and 78); a super one climbs (20 and 3 units). TM2020's numbers sit in encrypted
  // packs; these are this project's estimates.
  // frames: how long a boost lasts; fade: over its last `fade` frames the push and the press die away to nothing,
  // exactly as the wheel jets do (tm_vehicles.js reads both from here), so the jets and the boost end on the same physics
  // frame. When it ends the car flies on with whatever speed it has.
  const G = 16;
  const REACTOR_TIME = { frames: 6000, fade: 500 };
  const REACTOR = {
    ReactorUp: { level: 1, dir: 1, ...REACTOR_TIME, lift: 1.1 * G },
    ReactorDown: { level: 1, dir: -1, ...REACTOR_TIME, press: 1.3 * G },
    Reactor2Up: { level: 2, dir: 1, ...REACTOR_TIME, lift: 1.6 * G },
    Reactor2Down: { level: 2, dir: -1, ...REACTOR_TIME, press: 2.2 * G },
  };
  // No grip (TM2020's NoGrip plate): for `frames` the tyres keep only `grip` of their grip, so the car slides as on ice
  // and keeps its drive (SLIDE_DRIVE gives back all the drive the slides cut), the last `fade` frames easing back to
  // full grip. With grip that low Bullet's tyres hardly turn the car, so it steers and its slides straighten as on ice
  // (ice: the same settings as a surface's ice, weaker than platform ice). It ends early on a Reset effects or Reset
  // wheels plate, a checkpoint or a respawn.
  const NOGRIP = { frames: 5000, fade: 400, grip: 0.12, ice: { yaw: 0.9, pull: 0.003, spin: 0.0015, align: 1.2, loss: 0.08, stick: 0, follow: 0 } };
  // The plates (part.x types) and the effect they give. arrow 1: the arrow on the plate points the way the road runs at
  // rotation 0 (the part's -z); -1 the other way: the old down plates, which no longer show in the menu but still load.
  // The old up plates are the two plates the menu offers; the old oriented ones (hidden too) work like them.
  const REACTOR_PLATES = {
    ReactorUp: { level: 1, arrow: 1 },
    ReactorDown: { level: 1, arrow: -1 },
    Reactor2Up: { level: 2, arrow: 1 },
    Reactor2Down: { level: 2, arrow: -1 },
    ReactorOriented: { level: 1, arrow: 1 },
    Reactor2Oriented: { level: 2, arrow: 1 },
  };
  // Which boost a reactor plate q gives a car that has moved (dx, dy, dz) since the last physics frame and whose
  // quaternion is (qx, qy, qz, qw): up along the arrow, down against it. A car crossing nearly sideways (its move less
  // than `band` of its length along the arrow), or standing still, goes by its nose instead. The page (tm_hud.js,
  // tm_vehicles.js) calls this same function with the same car states, so it shows the same boost.
  const REACTOR_PICK = { band: 0.2 };
  function reactorPick(q, dx, dy, dz, qx, qy, qz, qw) {
    const P = REACTOR_PLATES[q.type];
    if (!P) return null;
    const a = -P.arrow,
      ax = q.fwd[0] * a,
      ay = q.fwd[1] * a,
      az = q.fwd[2] * a,
      s = Math.hypot(dx, dy, dz),
      d = dx * ax + dy * ay + dz * az,
      along = s > 1e-6 && Math.abs(d) >= REACTOR_PICK.band * s ? d : 2 * (qx * qz + qw * qy) * ax + 2 * (qy * qz - qw * qx) * ay + (1 - 2 * (qx * qx + qy * qy)) * az;
    return (P.level == 2 ? 'Reactor2' : 'Reactor') + (along >= 0 ? 'Up' : 'Down');
  }
  // ReactorAirControl, after TM2020's reactor flight (players: you steer as normal and "accelerate towards where the
  // nose of the car is pointing"): with all four wheels off the ground while a reactor is on (up or down):
  //   Turning: the car's spin about its own up is pulled (pull per frame) towards yaw x the steering (rad/s, + left), so
  //     it turns at a steady rate while steering and stops turning when let go. Only that one axis: its pitch and roll
  //     spin are its own, and nothing turns the way it is going; the course bends only as the push along the nose does.
  //   On the gas the jets push along the nose (thrust [reactor, super] units/s^2, the nose as it points, up or down
  //     too), so the car speeds up where the game's damping would slow it, and the push follows the car as it turns.
  //   The brake does what it does in any jump (the game's own air brake steadies the car's pitch).
  //   The vertical push (REACTOR lift, press) and the push along the nose come in between `from` and `full` frames off
  //   the ground (over seams and kerbs nothing); turning after AIR.after frames, as the alt cars' air control. All of it
  //   dies away with the boost (REACTOR fade).
  // nose: on an up boost with the gas held in the air, this share per frame of the pitch spin that drops the nose is taken
  // away (only while the nose is dropping), so a climbing car noses down less; nothing else about its attitude is held.
  const REACTOR_AIR = { from: 60, full: 250, thrust: [8, 12], yaw: 1.2, pull: 0.02, nose: 0.0004 };
  if (TEST && TEST.rair) Object.assign(REACTOR_AIR, TEST.rair);
  // Water, after Trackmania 2020. How deep the car is decides how much it counts (k, 0 to 1: deep water counts fully once
  // the car's underside is `depth` units under). Drag grows with speed, lin x v + quad x v^2 (units/s^2), so it bleeds
  // speed away without setting a top speed; the engine only pulls (1 - engine x k) as hard; lift holds the car up against
  // gravity and sink damps its vertical speed (per second), so it sinks slowly; right (rad/s^2) turns it back upright.
  // Shallow water sits over a floor the car drives on: only a little drag and a softer engine.
  // Bounce: the car skips off deep water like a stone when it hits the surface from above at minSpeed or more along the
  // water (units/s), falling no steeper than maxSlope (fall speed / speed along), upright at least `upright`. It comes back
  // up at rebound x its fall speed (at least minUp), keeps `keep` of its speed and has its pitch and roll spin x calm.
  // Steering never adds speed to a bounce. guard: frames before another bounce can start. The bounce itself turns the
  // car round in one frame, so its touch of the water counts as the `contact` frames from the bounce while the car's
  // underside is still within `touch` units over the surface (it rises 0.2 in that time): steering turns it a little
  // then, the whole car, heading and way together about world up, at steer rad/s (full lock: about 3 degrees a skip),
  // so a skip changes neither its speed nor its slide; in the air between skips nothing.
  // Wet tyres are in TYRES.
  const WATER = {
    deep: { lin: 0.02, quad: 0.0008, engine: 0.6, lift: 6.4, sink: 1.5, right: 4, depth: 1 },
    shallow: { lin: 0.01, quad: 0.0003, engine: 0.4, lift: 0, sink: 0, right: 0, depth: 0.5 },
    bounce: { minSpeed: 41.7, maxSlope: 0.35, upright: 0.7, rebound: 0.5, minUp: 5, keep: 0.985, calm: 0.5, guard: 80, steer: 1.3, contact: 40, touch: 0.5 },
    under: 0.45, // car origin to its underside
  };
  // The surfaces a tyre ices up on (and an iced tyre keeps its grip on), for pages made before TYRES.
  const ICING = { surfaces: [3, 4, 7] };

  // Tyres, after TM2020: every wheel carries how wet (its WetnessValue01, here per tyre), iced (Icing01) and muddy its
  // tyre is, 0 to 1, and the ground under it adds or takes each away, so one surface undoes another: dirt scrubs ice off
  // and soaks water up, water washes mud off and thaws ice, ice and snow freeze a wet tyre. TM2020's tunings sit in
  // encrypted packs: every rate and grip loss here is this project's estimate of how TM2020 plays (a water section soaks
  // the tyres, wet wood is its SlidingWood; ice and snow ice the tyres up), not a measurement.
  // table: a row per surface (part.u 0-8; road: the stock road and tech 8; water: a wheel under a water surface, whatever
  // floor it is on; air: off the ground). Rates per second:
  //   soak: wetness on; dry: wetness off; ice: icing on (only for a car whose tyres ice up there, VEHICLES ices);
  //   freeze: share of the wetness that freezes per second (it leaves the tyre, and iceGain x as much icing comes on for a
  //   car that ices up there); thaw: icing off; mud: mud on while under mudCap (dry dirt dusts the tyre, no more);
  //   wetMud: mud on per unit of wetness (a wet tyre on dirt picks up mud fast); wear: mud off.
  // A sliding tyre is hot (heat 0 to 1, see heatOf: wheelspin, a drift, locked brakes), so its drying, thawing and mud
  // wear go 1 + HEAT x heat times as fast: a burnout clears the tyres, though drying never passes the row's dryMax
  // (wood barely dries a tyre: 0.01 a second, 0.02 at most hot, so a soaked car slides on wood for a long way). Off
  // the ground only a little dries and falls off.
  // shed: the cars built for loose ground (Rally, Desert) throw mud off a little faster.
  // Grip: a full state takes wetLoss, iceLoss, mudLoss of the grip on that row's surface, x (1 - loss x state). The three
  // multiply, but together never take more than the worst one alone leaves x KEEP, so stacking them cannot zero the
  // grip; only the states' own worst cases come near that (soaked wood x0.15 front, x0.08 rear of wood's grip). After
  // TM2020's wet materials: wet tech (WetAsphalt) loses little, wet dirt is a mud road (WetDirtRoad, slippery, wetRoll: a
  // little more rolling drag, share of the speed per second), wet grass is slick (WetGrass), wet wood is SlidingWood.
  // Wet wood is its own slide, not ice: a loose, playful power-slide. The rear tyres lose more (wetLossRear) and sooner
  // (by wetness^wetCurveRear), so the tail steps out on turn-in, and `slick` steers the car like ice (fxStep) but quicker
  // and looser: the spin follows the steering at `pull` per frame towards `yaw` rad/s (x lift off the gas, lift-off
  // oversteer), the way the car goes swings round to the nose at align x sin(slip) per wheel on it, and sliding costs
  // loss x sin^2(slip) of the speed per second. Let go of the steering and the nose swings back onto the way the car is
  // going (towards self x slip rad/s, at most selfMax, by selfPull per frame), so it straightens up in about 0.3 s where
  // ice slides on. How much of that it gets goes with the tyres' wetness (curve, over the four wheels), and the slide is
  // held to angle x that^capCurve radians (capPull), so a lightly wet car is a little loose and a soaked one slides wide.
  // Iced tyres lose half their grip off ice and snow; muddy ones lose up to 30% on hard surfaces
  // (tech, plastic, wood) and nothing on dirt and grass, where the mud is the ground. Dry tyres change nothing.
  // The road, plastic, wood and penalty grass wet losses and the icing rates (0.8 on, 0.4 off on hard ground) are the
  // ones tracks were driven with when wetness was one value for the car.
  const TYRES = {
    table: {
      air: { dry: 0.03, thaw: 0.05, wear: 0.02 },
      water: { soak: 0.6, thaw: 1, wear: 1.5 },
      road: { dry: 0.1, thaw: 0.4, wear: 0.25, wetLoss: 0.15, iceLoss: 0.5, mudLoss: 0.3 },
      0: { dry: 0.1, thaw: 0.4, wear: 0.3, wetLoss: 0.3, iceLoss: 0.5, mudLoss: 0.3 }, // plastic
      1: { dry: 0.01, dryMax: 0.02, thaw: 0.4, wear: 0.25, wetLoss: 0.85, wetLossRear: 0.92, wetCurveRear: 0.5, iceLoss: 0.5, mudLoss: 0.3, slick: { yaw: 1.6, pull: 0.012, spin: 0.004, align: 2.6, loss: 0.06, lift: 1.3, self: 5, selfMax: 2.5, selfPull: 0.015, curve: 1, angle: 0.6, capCurve: 1, capPull: 0.015 } }, // wood
      2: { dry: 0.25, thaw: 0.8, wetMud: 0.1, wear: 0.1, wetLoss: 0.3, iceLoss: 0.5 }, // penalty grass
      3: { ice: 0.8, freeze: 1, wetLoss: 0.25 }, // platform ice: mud stays on
      4: { ice: 0.8, freeze: 1, wetLoss: 0.25 }, // bobsleigh
      5: { dry: 0.6, thaw: 2, mud: 0.08, mudCap: 0.25, wetMud: 1.5, wetLoss: 0.4, wetRoll: 0.05, iceLoss: 0.5 }, // dirt
      6: { dry: 0.3, thaw: 1, wetMud: 0.15, wear: 0.1, wetLoss: 0.4, iceLoss: 0.5 }, // grass
      7: { ice: 0.8, freeze: 0.6, wear: 0.15, wetLoss: 0.1 }, // snow
    },
    iceGain: 1.5,
    HEAT: 3,
    KEEP: 0.6,
    shed: { Rally: 1.5, Desert: 1.3 },
    // Wheel surface codes besides part.u: the stock road, and no ground.
    ROAD: -1,
    AIR: -2,
    fresh: () => ({ wet: 0, ice: 0, mud: 0 }),
    // How hot a tyre runs from the physics' skidInfo (1 while it grips, lower once its grip runs out: a drift, wheelspin,
    // locked brakes): none above 0.9, fully hot from 0.4.
    heatOf: (skid) => Math.max(0, Math.min(1, (0.9 - skid) / 0.5)),
    row(u) {
      return u == null || u == -1 || u == 8 ? this.table.road : u == -2 ? this.table.air : this.table[u] || this.table.road;
    },
    // One physics frame (dt seconds) of a tyre t ({wet, ice, mud}) on surface u (part.u, null or ROAD: stock road, AIR),
    // in water or not, at heat 0 to 1, on the named vehicle.
    step(t, u, inWater, heat, vehicle, dt) {
      const R = inWater ? this.table.water : this.row(u),
        V = VEHICLES[vehicle],
        ices = !!(R.ice || R.freeze) && !!V && V.ices.includes(u),
        hot = 1 + this.HEAT * heat;
      let wet = t.wet,
        ice = t.ice,
        mud = t.mud;
      if (R.soak) wet = Math.min(1, wet + R.soak * dt);
      if (R.freeze && wet > 0) {
        const f = wet * R.freeze * dt;
        wet -= f;
        if (ices) ice = Math.min(1, ice + f * this.iceGain);
      }
      if (R.ice && ices) ice = Math.min(1, ice + R.ice * dt);
      if (R.dry && wet > 0) wet = Math.max(0, wet - (R.dryMax ? Math.min(R.dryMax, R.dry * hot) : R.dry * hot) * dt);
      if (R.thaw && ice > 0) ice = Math.max(0, ice - R.thaw * hot * dt);
      if (R.mud && mud < R.mudCap) mud = Math.min(R.mudCap, mud + R.mud * dt);
      if (R.wetMud && wet > 0) mud = Math.min(1, mud + R.wetMud * wet * dt);
      if (R.wear && mud > 0) mud = Math.max(0, mud - R.wear * hot * (this.shed[vehicle] || 1) * dt);
      t.wet = wet;
      t.ice = ice;
      t.mud = mud;
    },
    // What the tyre's state does to its grip on surface u: 1 for a clean, dry tyre (and off the ground).
    factor(u, t, rear) {
      if (t.wet == 0 && t.ice == 0 && t.mud == 0) return 1;
      const R = this.row(u),
        a = rear && R.wetLossRear != null ? 1 - R.wetLossRear * t.wet ** (R.wetCurveRear || 1) : 1 - (R.wetLoss || 0) * t.wet,
        b = 1 - (R.iceLoss || 0) * t.ice,
        m = 1 - (R.mudLoss || 0) * t.mud;
      return Math.max(a * b * m, this.KEEP * Math.min(a, b, m));
    },
    // A wheel's grip as fxStep sets it, as a share of the Stadium car's on dry stock road: the surface (front or rear
    // tyres), wood's braking grip, the vehicle's multiplier, the tyre's state. Left out: the cap on extra grip under heavy
    // load, plastic countersteer and bugslides (they need the physics' own forces).
    grip(u, t, vehicle, braking, rear) {
      if (u == -2) return 0;
      const S = u == null || u < 0 ? null : SURFACES[u],
        V = VEHICLES[vehicle];
      let g = S ? (rear ? S.gripRear : S.gripFront) : 1;
      if (S && S.brakeGrip && braking) g = Math.min(g, S.brakeGrip);
      if (V) g *= (rear && V.rearGrip ? V.rearGrip : V.grip)[u == null || u < 0 || u == 8 ? 0 : u + 1];
      return g * this.factor(u, t, rear);
    },
  };

  // What each new surface does to a wheel touching it. Index = part.u (null: stock road, TM2020's Tech).
  // The newer surfaces also use: engine, the share of what the engine gains along the nose each frame that the surface
  // takes back (the tyres cannot put it down); brake, the share of the braking it takes back; roll, rolling drag (share of
  // the speed lost per second); slide, the share of the speed lost per second per sin^2(slip) while sliding; settle, see
  // the slide settling in fxStep; align (rad/s), how fast a let-go drift's path swings back to the nose (fxStep); yawAcc
  // and steerHelp, how the spin follows the steering (fxStep); loose,
  // ground where steering into a slide catches it (see fxStep); studBrake, the share of the braking taken back from a car
  // whose tyres hold on ice (iceAssist < 1), where the others brake badly anyway.
  // All by the share of wheels on the surface.
  const SURFACES = [
    // Plastic: almost no grip (30% more than the first 0.45 / 0.36), very strong acceleration at low speed, and it throws the
    // car back when hit side-on or roof-first. The rear lets go first, but a held full lock settles into a slide of about 20
    // degrees (cap) instead of spinning round (it spun at 100 to 250 km/h: 48 degrees after 1 s, 170 after 2), and off the
    // steering or countersteering the slide straightens like loose ground's (settle, align: the way the car goes swings
    // round to its nose keeping its speed), so a slide is easy to hold and to catch.
    { gripFront: 0.585, gripRear: 0.468, launch: 34, launchUntil: 45, bounce: true, settle: 0.003, align: 2.5, cap: { from: 0.3, self: 5, max: 2.5, pull: 0.015 } },
    // Wood: grips hard, like TM2020 dry wood: half as much again as before. The tyres' grip also limits braking, so while
    // the brake is down wood holds the car with brakeGrip instead, or it would stop dead.
    // Its extra push grows exponentially with speed (expo) up to `peak`, then fades to nothing by `end` (units per second),
    // so it pulls harder the faster you go without running away.
    // Like TM2020 wood it grips more the faster the car goes (turn). More tyre friction alone changes nothing here: the
    // game narrows the steering with speed (0.41 rad at full lock from rest, 0.04 at 200 km/h, 0.02 at 300), so the car
    // turns only as tightly as its front wheels point and its tyres never reach their limit on flat ground (tmphys.mjs:
    // wood at grip 1, 1.8 and 5 turns the same). So on wood the turn the steering asks for is made stronger: `turn` lists
    // [speed (units/s), extra share of that turn], in between straight lines, past the last one its value. Measured as
    // the full-lock turn rate against the stock car at the same speed after 1 s held (tmphys.mjs steer): low grip at low
    // speed, high at high speed, x1.06 at 20 km/h, x1.12 at 36, x1.4 at 100, x1.9 at 180, x2.3 at 260 and x2.5 from 330
    // up. The extra builds up the longer the steering is held (TURN_BUILD), so a short turn grips less than a long one.
    // turnFree: the same off the steering, where only the wheels' own turn is left (in a loop, or while they straighten
    // after a turn): the earlier table, so the no-steer offset loops, chaotic round a seam near the R20 top, still come
    // out on their line.
    // loadCap 2: the extra tyre grip holds up to twice the resting load (a hard corner, a compression), not a loop.
    { gripFront: 1.8, gripRear: 1.8, brakeGrip: 1.2, launch: 0, launchUntil: 0, bounce: false, expo: { push: 4, scale: 50, max: 24, peak: 83, end: 139 }, turn: [[3, 0], [6, 0.086], [8.2, 0.19], [10.7, 0.27], [14.1, 0.34], [18.4, 0.375], [24.3, 0.43], [27.8, 0.476], [32.9, 0.586], [44.3, 0.86], [50, 1.0], [57.3, 1.115], [66, 1.27], [72.2, 1.38], [82, 1.49], [91.7, 1.577], [110, 1.566], [127, 1.54]], turnFree: [[3, 0], [6, 1.725], [8.2, 2.408], [10.7, 2.281], [14.1, 1.895], [18.4, 1.393], [24.3, 1.225], [32.9, 1.149], [44.3, 1.032], [57.3, 0.935], [73.6, 0.908], [91.8, 0.893], [114, 0.878], [127, 0.875]], turnLevel: [3, 8], loadCap: 2 },
    // Penalty grass: soft grip and heavy drag that bleeds speed away while the wheels are on it.
    { gripFront: 0.55, gripRear: 0.5, launch: 0, launchUntil: 0, bounce: false, drag: 1.1 },
    // Platform ice: the tyres barely hold, so the car slides; steering turns the car itself (ice.yaw, rad/s) and the
    // way it is going swings round to its nose at ice.align x sin(slip) rad/s, so a held turn settles into a steady
    // slide instead of spinning. Sliding costs ice.loss x sin^2(slip) of the speed per second, and nothing else: the
    // engine keeps driving through a slide (SLIDE_DRIVE), so the car slides wider instead of slowing down, and a held
    // slide can gain (SLIDE_TECH). The tyres cannot put the engine down well either, so the launch push stands in for
    // it up to launchUntil. stick (units/s^2) presses the
    // car onto bobsleigh ice, and near the top of a bobsleigh wall `follow` (per second) turns the car's climb up the wall
    // into speed along the channel, so the walls carry the car round a curve instead of throwing it over the top. It
    // starts where the wall's normal has `from` upward (0.5: a 60 degree wall) and grows with the square of the way
    // from there to straight up, so the car rides freely up the lower and middle wall and is held at the lip. Measured
    // from the top of the wall (ICE_TOP) it never starts more than about 2 units under it, so the upright upper wall of
    // the high-wall pieces can be ridden too. The hold takes out at most followMax units/s^2 of the climb (x the same
    // near^2), plus followCurve x what the channel's bend asks of the car (its speed over the ground x how fast the wall's
    // facing turns under the wheels, see fxStep): round a curve the walls carry the car as before, but where the channel
    // runs straight a hard climb up the wall goes on over the lip, so the car can fly out over the top (steering into a
    // straight's wall at 25 degrees and 300 km/h it was held 0.1 under the lip; now it flies 43 units up). A car aimed
    // over the top is let go anywhere, curves too: as its nose turns from aim[0] to aim[1] degrees up the wall (aimSteer
    // fewer while the steering turns it further up), the hold fades to nothing, so it flies out with the speed it has.
    // Before, round a curve it was held 1.5 under the top of the wall, nose up, and slid along losing speed (a high outer
    // wall at 200 km/h, steered up mid-curve: 221 to 150 km/h, over the top only by toppling); now it clears the top by
    // about 9 at 218. Driven along the channel the nose stays under 30 degrees up the wall (a car that enters a curve of
    // radius 50 or more without steering, up to 320 km/h: at most 28), so the walls carry it round exactly as before.
    // And the hold lets go as the car's highest wheel rises over the top of the wall, by lip[1] units over it: past the
    // lip there is no wall left. It used to pin a car pressing up with its middle at the top edge, the upper wheels
    // hanging over it and the lower ones still pushing, so the car rolled over the edge like a log (300 to 500 deg/s)
    // and its body caught on the wall top, from 258 to 10 km/h in one frame at worst; now it goes over with its climb
    // (a plain radius 70 curve steered up at 190 to 320 km/h: clears the top by 20 to 36, keeps its speed, no catch).
    // A car carried round a high wall keeps its upper wheels under the top (curves of radius 50, 70 and 90 entered at
    // 130 to 320 km/h without steering), so those runs are unchanged.
    { gripFront: 0.16, gripRear: 0.11, launch: 16, launchUntil: 75, bounce: false, studBrake: 0.25, ice: { yaw: 1.3, pull: 0.005, spin: 0.0015, align: 2.2, loss: 0.25, stick: 0, follow: 0 } },
    // Bobsleigh ice: as slippery to brake and accelerate on, but the car turns less and follows the channel more.
    { gripFront: 0.22, gripRear: 0.17, launch: 16, launchUntil: 75, bounce: false, studBrake: 0.25, ice: { yaw: 1.0, pull: 0.004, spin: 0.002, align: 3, loss: 0.2, stick: 14, follow: 300, from: 0.5, followMax: 120, followCurve: 150, aim: [30, 40], aimSteer: 10, lip: [0, 0.4] } },
    // The four below are this project's estimates of TM2020's surfaces relative to its Tech road (= PolyTrack's stock road);
    // TM2020's own tunings sit in encrypted packs and were not read. Targets: grip as the share of stock cornering
    // grip, times as multiples of the stock car's 0-100 / 0-200 / 120-0 braking distance (tools/test/tmphys.mjs).
    // Dirt (TM DirtRoad): about 0.65 of the grip (cornering speed on a circle x0.8), the rear lets go first so it drifts,
    // but the drift settles when you let go of the steering; slower to accelerate (measured x1.17 to 100, x1.31 to 200)
    // and to brake (x1.6 the distance); rolling drag costs about 8% of the speed a second and a slide scrubs some
    // (slide), but keeps its drive (SLIDE_DRIVE), so a drift carries its speed.
    { gripFront: 0.7, gripRear: 0.6, launch: 0, launchUntil: 0, bounce: false, engine: 0.08, brake: 0.22, roll: 0.08, slide: 0.5, settle: 0.004, align: 3, loose: true },
    // Grass (TM's drivable grass, not the penalty verges): about half the grip, light and lively where dirt digs in: the
    // rear steps out easily (front grip a little over the rear's) and the slide is easy to hold and catch, with
    // steering help (steerHelp) and the spin's change held to yawAcc (see fxStep), so a slalom swings through like the
    // stock car's instead of stalling and snapping (tmphys grass: reversal at 180 km/h 50 ms collapse + 125 ms stall
    // before, a smooth 200 ms swing now; full lock gets to 90% of its turn in 195 ms, was 250). Rolling drag 12% a
    // second (was 20%: it felt heavy) still holds it well under the road's top end, and slides scrub little (slide).
    // x2 the braking distance.
    { gripFront: 0.58, gripRear: 0.48, launch: 0, launchUntil: 0, bounce: false, engine: 0, brake: 0.28, roll: 0.12, slide: 0.3, settle: 0.003, align: 2.5, loose: true, yawAcc: 12, steerHelp: [1, 0.01] },
    // Snow: about 0.4 of the grip (x0.6 cornering speed), x1.3 to 100 (a small launch push makes up for tyres that
    // spin from rest), x2.5 the braking distance, little drag: between dirt and platform ice.
    { gripFront: 0.43, gripRear: 0.38, launch: 3, launchUntil: 50, bounce: false, engine: 0, brake: 0.18, roll: 0.005, slide: 0.2, settle: 0.003, align: 2, loose: true },
    // Tech: the stock road itself, for blocks that need their own entry (its wet grip, the vehicles' tables).
    { gripFront: 1, gripRear: 1, launch: 0, launchUntil: 0, bounce: false },
  ];
  // Test rigs only: {surf: {u: {setting: value}}} tries other settings for a surface.
  if (TEST && TEST.surf) for (const k in TEST.surf) for (const [n, val] of Object.entries(TEST.surf[k])) SURFACES[k][n] = n == 'ice' ? { ...SURFACES[k].ice, ...val } : val;
  // TM2020's cars. The Stadium car is PolyTrack's own; the others change how it drives, after TM2020's Snow, Rally and
  // Desert cars. Every number here is this project's estimate of how TM2020's cars relate to the Stadium car (their
  // tunings are in encrypted packs that were not read).
  // grip: multiplies the tyres' grip by surface, in the order stock road, plastic, wood, penalty grass, platform ice,
  //   bobsleigh, dirt, grass, snow (tech road counts as stock road).
  // iceAssist: how much of the ice's steering and slide help the car still gets (the Snow car's tyres hold on ice).
  // accel: multiplies what the engine gains per frame, [up to units/s, factor] in order; topSpeed (units/s) and topDrag:
  //   above it a drag of topDrag x (speed over)^2 units/s^2 holds the car near its top end.
  // susp: stiff multiplies the springs, damp both dampers, roll the body roll, rest is added to the spring's rest length
  //   (units; the car rides that much higher). See suspension() for how the springs are softened. dampIn, where given,
  //   multiplies the compression damper instead of damp: the stock one (200) is many times critical, so x0.6 changed
  //   nothing measurable (tmphys.mjs susp: no sink on landing, the same ride over ripples). Rally x0.3: soaks up a
  //   little. Desert, TM2020's bouncy car: the rebound damper does the bouncing (x0.02: the spring throws the body back
  //   up past its ride height; at x0.6 no car ever bounced), the compression one (x0.1) and a stiffer, longer spring than
  //   before (x0.6, +0.1) keep it off the bump stops: it bounces once on a 30 unit drop and keeps its speed (226 km/h
  //   1 s after, Stadium 227; softer compression dampers bottomed out and lost up to 30%), and soaks up dirt ripples
  //   (106 km/h out where the Stadium car leaves at 85). stop, bump, bumpDamp: a bump stop under the soft spring (see
  //   suspension()). Bobsleigh ice's stick presses about 1.4 g on top of the downforce, and the Desert car's spring sank
  //   its body onto the ice: wheels pushed up to -0.25 in a curve (Stadium -0.11), where it scraped, shook and stopped
  //   (a high-walled curve at 230 km/h: down to 32 in 0.15 s, then tumbling back). Past -0.07 the stop now holds it
  //   about where the Stadium car rides: out of that curve at 235, bobsleigh curves and chicanes at the Stadium car's
  //   speed and shake. Nothing on the road reaches it but the deepest landings (a 6-tile drop sinks 0.21, was 0.26,
  //   still one bounce, 227 km/h 1 s on); 0-100, 0-200, braking and the R60 circle are unchanged on every surface.
  //   The Rally car sank the same way (-0.21 in a high-walled curve, out at 100 km/h where the Stadium car leaves at
  //   140, a chicane at 200 left at 13); its stop at -0.05 brings it to the Stadium car's speeds (that curve 138, the
  //   chicane 137) and nothing on the road reaches it (ride, landings, ripples and the quick table are unchanged).
  // air: in the air, steering yaws the car this much harder than nothing (1: no help). Every car is at 1 now: the Snow
  //   (1.2) and Desert (1.8) cars turned at 21 and 48 deg/s on the steering in the air, which felt like Rocket League's
  //   air control and tipped them over in a jump (the Desert car 45 degrees over 1 s into a jump with the steering held,
  //   the Stadium car 22), so no car steers in the air, as the Stadium car never did. The brake in the air is the game's
  //   own for every car: it steadies the car, and nothing here adds to it.
  // flight: the alt cars' steadier flights (see FLIGHT).
  // ices: the surfaces its tyres ice up on (see ICING); in TM2020 the Stadium car's tyres ice up too (the Snow car's
  //   studs never do). loose: on dirt, grass and snow the engine pulls with this factor instead of accel, and the top end
  //   drag does not count there (the Rally car is geared for loose ground).
  // look: hints for the page's car (tint: colour of the parts it adds).
  const VEHICLES = {
    Stadium: { grip: [1, 1, 1, 1, 1, 1, 1, 1, 1], iceAssist: 1, accel: null, topSpeed: 0, topDrag: 0, susp: null, air: 1, ices: [3, 4, 7], look: { tint: null } },
    // Snow: x3.5 on ice still slid like plastic and spun when let go (tmphys.mjs), so its studded tyres hold more,
    // the rear most (rearGrip: the rear tyres' own multipliers where given).
    Snow: { grip: [0.85, 0.85, 0.95, 1, 4.5, 3.5, 1.1, 1.1, 2.4], rearGrip: [0.85, 0.85, 0.95, 1, 5.5, 4.2, 1.1, 1.1, 2.4], iceAssist: 0.3, accel: [[1e9, 0.9]], topSpeed: 230 / 3.6, topDrag: 0.012, susp: { stiff: 0.7, damp: 1, roll: 1, rest: 0.08 }, air: 1, flight: true, ices: [], look: { tint: '#e9eef4' } },
    Rally: { grip: [0.9, 0.9, 1, 1, 1.3, 1.2, 1.45, 1.45, 1.2], iceAssist: 1, accel: [[150 / 3.6, 0.95], [1e9, 0.85]], loose: 1.05, topSpeed: 260 / 3.6, topDrag: 0.012, susp: { stiff: 0.6, damp: 0.8, dampIn: 0.3, roll: 1.5, rest: 0.03, stop: -0.05, bump: 2.5, bumpDamp: 1 }, air: 1, flight: true, ices: [3, 4, 7], look: { tint: '#c94a2a' } },
    Desert: { grip: [0.72, 0.75, 0.85, 1, 1, 1, 1.25, 1.25, 1], iceAssist: 1, accel: [[1e9, 1.05]], topSpeed: 330 / 3.6, topDrag: 0.012, susp: { stiff: 0.6, damp: 0.02, dampIn: 0.1, roll: 1.2, rest: 0.1, stop: -0.07, bump: 2.5, bumpDamp: 1 }, air: 1, flight: true, ices: [3, 4, 7], look: { tint: '#d6a24a' } },
  };
  // Test rigs only: {veh: {name: {setting: value}}} tries other settings for a vehicle.
  if (TEST && TEST.veh) for (const k in TEST.veh) Object.assign(VEHICLES[k], TEST.veh[k]);
  const GATES = { CarSnow: 'Snow', CarRally: 'Rally', CarDesert: 'Desert', CarStadium: 'Stadium' };
  // Air control for the cars that have it (air > 1): after `after` frames off the ground, steering pulls the yaw rate
  // towards yaw x steer, by pull x (air - 1) per frame.
  const AIR = { after: 20, yaw: 1.2, pull: 0.01 };
  // The alt cars' flights (VEHICLES flight): their softer, taller suspension throws the body off a ramp spinning harder
  // than the Stadium car (tmphys: off a kicker the Desert car pitched at up to 55 deg/s where the Stadium car leaves at
  // 24 to 40, and rolled up to 17 deg/s, so long jumps ended in flips). In the air, from the first frame off the ground,
  // their pitch spin is pulled (pull per frame) back inside +-pitchMax rad/s (the Stadium car's own range) and their roll
  // spin towards none (roll per frame). Nothing about their shape or hitbox changes, and the Stadium car is left exactly
  // as it is.
  const FLIGHT = { pitchMax: 0.62, pull: 0.02, roll: 0.01 };
  // Bumpers (TM2020's Bumper and Super bumper): one sideways kick per touch (bumperTouch), square to the way the car is going in the
  // plate's plane, away from the line through the plate's centre along that way (inside `centre` units of it: to the
  // right), plus a hop (units/s). Platforms are driven every way, so the plate's own axes would brake a car crossing a
  // turned one. TM2020's bumpers fling the car hard: x2.5 the first kicks (14 and 24 units/s sideways, 2.5 and 4 up)
  // and a higher hop, so the tyres leave the deck and the kick is not scrubbed straight off by their grip (tmphys: 3 to
  // 4 times as far sideways 1 s on, the nose still pointing down the road).
  const BUMPER = { Bumper: { side: 36, up: 5 }, Bumper2: { side: 60, up: 7 }, centre: 0.25 };
  // A collision is added up over the frames it lasts (hit: per-frame velocity change that counts as contact,
  // window: longest collision in frames), then judged as a whole.
  // The bounce mirrors the car's velocity off the surface: the part along it is kept, the part into it comes back at
  // restitution x the speed it hit with, plus pop. Each bounce that follows another before the car is back on its wheels
  // (or within `chain` frames) has that rebound scaled by fade again, so a crash settles instead of hopping forever.
  // While the hit lasts the car's spin is held down (grip), and after the bounce it is zeroed and kept damped for
  // `steady` frames (calm per frame), so the car flies off flat the same way every time instead of tumbling.
  // A hit stays open through up to `gap` quiet frames (no change over `hit`): at speed a rolled car's roof or a side
  // touches, lets go for 2 to 4 frames and touches again, and judged in pieces no piece stopped enough of the speed it
  // started with to count (tmphys bounce: a car rolled 135 degrees landing at 500 and 600 km/h never bounced).
  const BOUNCE = { hit: 0.5, window: 30, gap: 8, minInto: 3, share: 0.45, restitution: 1, pop: 3, cooldown: 150, grip: 0.6, steady: 250, calm: 0.97, chain: 8000, fade: 0.55 };

  // Magnet road (tools/blocks/magnet.js; after TrackMania Turbo's and TM2 Canyon's magnet surfaces): while the car's
  // middle is within reach of a magnet face (part.mg) that faces the way its up points (it drives on it, or has just left
  // it: off a lip, over a bump, in the air between two pieces), the world's gravity is taken away and the car is pulled
  // towards the face along its normal at pull x the game's gravity instead, so it sticks to walls, round loops and upside
  // down on a ceiling as it would to a floor; on a flat magnet floor that is exactly gravity. In full within full units,
  // easing out to none at reach. The tyres grip as on the stock road (the magnet parts are surface 8). The car is also
  // turned to face the face it is held to: its spin square to the face's normal is pulled (hold per frame, in full off
  // the ground, a quarter of it on two or three wheels, none on four) towards level x the angle between its up and the
  // normal (rad/s per rad), so off a twist or a bump it comes down on its wheels instead of rolling over onto its roof.
  const MAGNET = { reach: 3, full: 1.6, pull: 1, facing: 0.5, level: 6, hold: 0.02 };
  if (TEST && TEST.magnet) Object.assign(MAGNET, TEST.magnet);
  // Countersteering on plastic and loose ground, once the car slides more than `from` (radians) above minSpeed (units
  // per second): the yaw rate is pulled by `pull` per frame towards catchRate x slip, eased off to at most maxRate
  // (rad/s). It builds up over rampIn frames of countersteer and fades over `hold` frames after it, so catching a big
  // slide swings the car round instead of snapping it. The way the car goes swings round to its nose meanwhile (the
  // surface's align, keeping its speed). Plastic's front tyres used to grip x2.4 while catching instead: they scrubbed the
  // slide off as speed (a 30 degree slide at 200 km/h caught by 300 ms of countersteer was at 184 km/h 1 s later, now
  // 218; straight again after 0.97 s, now 0.37).
  const SLIDE = { minSpeed: 8, from: 0.1, catchRate: 3, maxRate: 2.2, pull: 0.012, rampIn: 180, hold: 300 };
  // The brake on ice: spins and tighter slides (see fxStep, iceBrake).
  const ICE_BRAKE = { minSpeed: 8, ramp: 250, fall: 150, spin: { yaw: 4, pull: 0.006, free: 0.85 }, counter: { yaw: 0.35, align: 2 } };
  if (TEST && TEST.slide) Object.assign(SLIDE, TEST.slide);
  // The extra turn of a surface's `turn` (wood) builds up the longer the steering is held one way, so a long turn grips
  // more than a short one: in full after `frames` frames (eased in), and it drops `fade` times as fast when the steering
  // is let go or turned the other way. A turn starts with `tap` of the extra (a 200 ms tap gets about a quarter, 400 ms
  // about half), and slow turns with more, `slow` up to slowFrom units per second, easing to `tap` by slowTo, so slow
  // hairpins bite at once. Off the steering the wheels' own turn, as in a loop, gets all of the surface's turnFree, eased
  // in over `settle` frames once the steering is let go, so the wheels straightening after a turn do not kick the car on.
  const TURN_BUILD = { frames: 800, fade: 3, tap: 0.1, slow: 0.4, slowFrom: 8, slowTo: 14, settle: 300 };
  if (TEST && TEST.turnBuild) Object.assign(TURN_BUILD, TEST.turnBuild);
  // Bugslides: start above minSpeed (units per second) and minSlip (radians) on a landing after `air` frames off the
  // ground or when two wheels' contact normals differ by more than acos(kink); last up to `frames`; tyres at grip;
  // speed kept at keep per frame (about 2% a second lost); over below endSlip.
  const BUG = { minSpeed: 100 / 3.6, minSlip: 0.17, endSlip: 0.05, frames: 1200, air: 120, window: 150, kink: 0.99, grip: 0.55, keep: 0.99998 };
  // Where the top of a bobsleigh wall is looked for: reach units straight out behind the wheel's contact (inside the
  // wall, under its top face; the wall tops are 2.2 wide), from below units under the contact up, on faces leaning
  // less than lean (sine) towards or away from the channel. The wall holds the car (follow) fully from hold under that
  // top and not at all from hold + band under it: on the plain channel always at least as much as its steepness asks
  // (from 2 units under the lip, where the wall passes 60 degrees), so there it changes nothing.
  const ICE_TOP = { reach: 1, below: 0.3, lean: 0.3, hold: 0.25, band: 2 };
  // Slides on slippery ground keep the engine (TM2020: a car drifting on ice keeps rolling and keeps its drive). The
  // game's tyres (Bullet's raycast vehicle) share one friction limit, suspension force x friction slip, between the
  // sideways pull and the drive: once the sideways pull alone passes it, the wheel's drive is cut by the same factor
  // (its skidInfo, +280). On stock road the limit is far above any slide, but on ice it is a tenth of that, so the
  // first degrees of slide took nearly all the drive away (tmphys: full lock at 240 km/h on ice, the rear wheels' skid
  // 0.29 straight, 0.0006 sliding; the car lost 2.6 km/h per 100 ms against 0.5 straight). The drive that cut took, over
  // what the drive alone leaves (straight-line wheelspin stays as it is), is given back along the nose, by how slippery
  // the ground is: ice, bobsleigh and snow (ice), wet wood by its wetness (wet), an iced tyre by its icing (iced), dirt
  // and grass (loose). So a slide never drives harder than going straight. On loose ground only once the car slides
  // (in full past looseSlip[1] degrees, none under looseSlip[0]): a car cornering on the grip limit there (about 1
  // degree) keeps the cut, or the drive it got back pushed it into a slide (tmphys R60 circle on dirt: 145 km/h, 100
  // with the full give-back). Weaving while it still grips costs speed as before (the tyres' own limit).
  const SLIDE_DRIVE = { ice: 1, wet: 1, iced: 1, loose: 1, looseSlip: [0.5, 2] };
  if (TEST && TEST.slideDrive) Object.assign(SLIDE_DRIVE, TEST.slideDrive);
  // Speedslides and neoslides, after TM2020's techniques (trackmania.wiki Speedslide and Neoslide), fitted to PolyTrack's
  // speeds: TM2020's Stadium car tops out about 1000 km/h on the flat and PolyTrack's stock car about 676 (tmphys top),
  // so TM's speeds are taken x0.67 (400 km/h -> 270, 598 -> 400, 200 -> 135, 191 -> 128). Every window and strength is
  // this project's estimate of how they play in TM2020, not a measurement. Never on the stock road, dry wood or penalty
  // grass, so stock tracks stay exactly stock.
  // speed: a speedslide, a small slide held on the gas that beats driving straight: the car gets a push along the way it
  // is going of whatever brings its gain of speed this frame up to (1 + k) x its straight-line acceleration there (the
  // drive its wheels would put down going straight, the launch and wood pushes, less the game's damping and the rolling
  // drag; gravity along a slope counts as it would going straight), at most `cap` units/s^2, all of it once k reaches
  // `full` and that share of it below. So a slide held in the window, whatever it costs, gains k over driving straight,
  // and near the top speed, where that acceleration is nothing, it cannot push past it. k is the ground's value (by the
  // share of wheels) times how well the slide is held, in three kinds:
  //   ice: ice-sliding at the angle that accelerates best (TM's ice speedslide): platform ice, bobsleigh, snow (ice) and
  //     iced tyres (iced, by their icing); slip (degrees) inside slip [in, full from, full to, out], speed inside kmh.
  //   low: dirt and grass (loose), plastic and wet wood (wet, by the tyres' wetness as their grip goes): from about
  //     135 km/h (kmh: none under the first, all from the second), at a small angle that falls with speed (best:
  //     [km/h, degrees], 6 at 135 down to 2.5 near the top).
  //   road: the Trackmania road surface (tech, u 8; the bump road): from about 270 km/h, at a larger angle (10 at 270
  //     down to 5).
  //   low and road take the slide inside `window` x the best angle [in, full from, full to, out], and keep their push for
  //   up to `hold` frames while the slide swings through straight (a wiggle: quick alternating steering speedslides in a
  //   straight line). All three fade while the car spins (yaw rate rad/s), and ice also while its slide grows fast
  //   (slipRate rad/s).
  // neo: what a neoslide drift keeps: a little push (k) while it is held between end[0] and end[1] degrees, so a held
  // neoslide drift does not lose speed. The neoslide itself is a way to start a drift (KICK).
  const SLIDE_TECH = {
    speed: {
      ice: { ice: 0.4, iced: 0.3, slip: [3, 6, 8, 12], kmh: [100, 150] },
      low: { loose: 0.45, plastic: 0.3, wet: 0.25, kmh: [115, 135], best: [[135, 6], [650, 2.5]] },
      road: { tech: 0.25, kmh: [240, 270], best: [[270, 10], [650, 5]] },
      window: [0.5, 0.75, 1.4, 2],
      hold: 130,
      yaw: [1, 2],
    },
    neo: { k: 0.08, end: [5, 45], kmh: [20, 40] },
    slipRate: [0.4, 1.2],
    damp: 0.10536,
    cap: 30,
    full: 0.08,
  };
  // Starting a slide (TM2020's techniques, speeds x0.67 as above): the rear steps out to an angle at once, the yaw pulled
  // turned towards that slip by `gain` of the gap a frame (at most `step` radians) for `frames`, while the rear tyres keep `rear`
  // of their grip (back to all of it over the kick). The brake in the inputs counts as a tap: the speed it took is given
  // back when the kick starts and the brake is held off for `noBrake` frames.
  //   neo: a neoslide (TM's way to start a drift at low speed on full grip): steer one way for at least `held` frames,
  //     let go for gap[0] to gap[1] frames, then steer again with the brake pressed within `brake` frames of it. A drift
  //     of `deg` degrees from minKmh up, on plastic, dry wood, dirt, grass and the road surface (tech).
  //   s4d: a brake tap (at most `tap` frames) while steering, above the speedslide's speed for the ground (low or road
  //     kinds): a speedslide-sized slide (its best angle) without the brake's scrub.
  //   auto: an autoslide: above `kmh` on flat ground (wheels square to it), steering held longer than ms [at kmh[0],
  //     at kmh[1]] (shorter the faster) makes the rear step out to the best angle, once a press; a change of slope under
  //     the car while steering does too. Low and road kinds only, never on ice.
  const KICK = {
    gain: 0.03,
    step: 0.003,
    neo: { held: 100, gap: [30, 250], brake: 80, deg: 15, minKmh: 25, frames: 250, rear: 0.5, noBrake: 200 },
    s4d: { tap: 150, frames: 200, rear: 0.6 },
    auto: { kmh: [400, 650], ms: [100, 30], frames: 200, rear: 0.7 },
  };
  if (TEST && TEST.kick) for (const k in TEST.kick) typeof KICK[k] == 'object' ? Object.assign(KICK[k], TEST.kick[k]) : (KICK[k] = TEST.kick[k]);
  if (TEST && TEST.slideTech) for (const k in TEST.slideTech) typeof SLIDE_TECH[k] == 'object' ? Object.assign(SLIDE_TECH[k], TEST.slideTech[k]) : (SLIDE_TECH[k] = TEST.slideTech[k]);
  // How slippery a wheel's ground is by table T (SLIDE_DRIVE, SLIDE_TECH's): surface f, tyre t, and loose: what loose
  // ground counts for (SLIDE_DRIVE looseSlip).
  const slippery = (T, f, t, loose = 1) => {
    const S = f == null || f < 0 ? null : SURFACES[f];
    let k = S && (S.ice || f == 7) ? T.ice : S && S.loose ? T.loose * loose : 0;
    if (t.wet > 0 && TYRES.row(f).slick) k = Math.max(k, t.wet ** (TYRES.row(f).wetCurveRear || 1) * T.wet);
    if (t.ice > 0) k = Math.max(k, t.ice * T.iced);
    return k;
  };
  // A [x, y] table (x rising) at x: straight lines in between, its end values past either end.
  const lerpTable = (T, x) => {
    for (let i = 1; i < T.length; i++) if (x < T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * Math.max(0, x - T[i - 1][0])) / (T[i][0] - T[i - 1][0]);
    return T[T.length - 1][1];
  };
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  // A wheel's speedslide kinds (SLIDE_TECH speed: ice, low, road) by its ground f and tyre t, added into into[0..2].
  const speedKinds = (f, t, into) => {
    const T = SLIDE_TECH.speed,
      S = f == null || f < 0 ? null : SURFACES[f];
    let ice = S && (S.ice || f == 7) ? T.ice.ice : 0,
      low = S && S.loose && f != 7 ? T.low.loose : f === 0 ? T.low.plastic : 0;
    if (t.ice > 0) ice = Math.max(ice, t.ice * T.ice.iced);
    if (t.wet > 0 && TYRES.row(f).slick) low = Math.max(low, t.wet ** (TYRES.row(f).wetCurveRear || 1) * T.low.wet);
    into[0] += ice;
    into[1] += low;
    into[2] += f === 8 ? T.road.tech : 0;
  };
  // Whether a neoslide can start on a wheel's ground: plastic, dry wood, dirt, grass and the road surface (tech).
  const neoGround = (f, t) => f === 0 || f === 5 || f === 6 || f === 8 || (f === 1 && t.wet < 0.05 && t.ice < 0.5);

  // Tile coordinates fit well inside these ranges, and the key stays an exact double.
  const cellKey = (x, y, z) => (x + 50000) * 1e10 + (y + 5000) * 1e5 + (z + 50000);
  // Surface under a point: regions inside a part win (each box [lo, hi, u]; a box without u is penalty grass), then the
  // part's own surface. (px, py, pz): the wheel's contact point, where parts overlap (markOverlaps): only the parts whose
  // faces it rests on count, and resting on none of ours where a stock part is too, it is on the stock part.
  const cellGaps = []; // how far each part of the cell is, in cellAt
  // A car's cells never change, and its wheels stay in one for many frames: the last ones looked up.
  const carCell = (cells, k, at) => {
    const m = (cells.last ??= { k: new Float64Array(16).fill(NaN), l: [] });
    if (m.k[at] !== k) (m.k[at] = k), (m.l[at] = cells.get(k) || null);
    return m.l[at];
  };
  // The one surface all parts of a cell have, or null: which of them the wheel is on makes no difference then.
  const oneGround = (l) => {
    if (l.one === undefined) {
      const u = l[0].u;
      l.one = u != null && l.every((e) => !e.r && e.u === u) ? u : null;
    }
    return l.one;
  };
  // car: cells are a car's own (fxBegin)
  const cellAt = (cells, x, y, z, px, py, pz, car = false) => {
    const cx = Math.floor(x / 5),
      cy = Math.floor(y / 5),
      cz = Math.floor(z / 5),
      k = cellKey(cx, cy, cz);
    const l = car ? carCell(cells, k, (cx + 3 * cz + 5 * cy) & 15) : cells.get(k);
    if (!l) return null;
    // limit: the parts whose faces are further than this from the contact point don't count (null: all of them do)
    let limit = null;
    if (l.over && px != null && (l.stock || l.length > 1)) {
      const one = car ? oneGround(l) : null;
      if (one != null && !l.stock) return one;
      let near = Infinity;
      for (let i = 0; i < l.length && !(one != null && near < Infinity); i++) near = Math.min(near, (cellGaps[i] = l.over === PAGE_OVER ? pageGap(l[i].span, px, py, pz) : faceGap(overFaces(l, i, cx, cy, cz), px, py, pz)));
      if (near < Infinity) {
        if (one != null) return one;
        limit = near + OVER.tie;
      } else if (l.stock) return null;
    }
    for (let i = 0; i < l.length; i++) {
      const e = l[i];
      if (!e.r || (limit != null && !(cellGaps[i] <= limit))) continue;
      const { M } = e.r,
        dx = x - e.r.x,
        dy = y - e.r.y,
        dz = z - e.r.z,
        // the inverse of an orthonormal integer rotation is its transpose
        lx = M[0] * dx + M[3] * dy + M[6] * dz,
        ly = M[1] * dx + M[4] * dy + M[7] * dz,
        lz = M[2] * dx + M[5] * dy + M[8] * dz;
      const boxes = e.r.byCell?.get(k) ?? e.r.boxes;
      for (let n = 0; n < boxes.length; n++) {
        const q = boxes[n],
          a = q[0],
          b = q[1];
        if (lx >= a[0] && lx <= b[0] && ly >= a[1] && ly <= b[1] && lz >= a[2] && lz <= b[2]) return q[2] ?? 2;
      }
    }
    for (let i = 0; i < l.length; i++) if (l[i].u != null && (limit == null || cellGaps[i] <= limit)) return l[i].u;
    return null;
  };

  // Closest point to p on triangle abc, written into out.
  function closestOnTri(px, py, pz, T, i, out) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2],
      abx = T[i + 3] - ax, aby = T[i + 4] - ay, abz = T[i + 5] - az,
      acx = T[i + 6] - ax, acy = T[i + 7] - ay, acz = T[i + 8] - az,
      apx = px - ax, apy = py - ay, apz = pz - az,
      d1 = abx * apx + aby * apy + abz * apz,
      d2 = acx * apx + acy * apy + acz * apz;
    const set = (u, v) => {
      out[0] = ax + abx * u + acx * v;
      out[1] = ay + aby * u + acy * v;
      out[2] = az + abz * u + acz * v;
    };
    if (d1 <= 0 && d2 <= 0) return set(0, 0);
    const bpx = px - T[i + 3], bpy = py - T[i + 4], bpz = pz - T[i + 5],
      d3 = abx * bpx + aby * bpy + abz * bpz,
      d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return set(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1 / (d1 - d3), 0);
    const cpx = px - T[i + 6], cpy = py - T[i + 7], cpz = pz - T[i + 8],
      d5 = abx * cpx + aby * cpy + abz * cpz,
      d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return set(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return set(1 - w, w);
    }
    const den = 1 / (va + vb + vc);
    return set(vb * den, vc * den);
  }
  // The plastic surface a hit came from: the nearest plastic triangle within reach of the car's centre whose face
  // points the way the car was pushed (dx,dy,dz, unit) and not along the car's up (ux,uy,uz: that is the floor under its
  // wheels, which pushes on the tyres, not the body). Returns its normal, facing the car, or null. The floor is passed
  // over rather than taken and thrown away: it is nearer than any wall (about 0.5 units against 1 to 2.3), so a wall
  // hit whose push leant a little upwards (a car climbing or rolling into the wall, more so at speed) used to find the
  // floor and never bounced.
  const nearPt = [0, 0, 0];
  function plasticNormal(walls, x, y, z, dx, dy, dz, ux, uy, uz) {
    const T = walls.tris,
      cx = Math.floor(x / 5),
      cy = Math.floor(y / 5),
      cz = Math.floor(z / 5);
    let best = null,
      bestD = 3.5 * 3.5;
    const seen = new Set();
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const l = walls.cells.get(cellKey(cx + i, cy + j, cz + k));
          if (!l) continue;
          for (const t of l) {
            if (seen.has(t)) continue;
            seen.add(t);
            const b = t * 9;
            closestOnTri(x, y, z, T, b, nearPt);
            const ex = x - nearPt[0],
              ey = y - nearPt[1],
              ez = z - nearPt[2],
              d = ex * ex + ey * ey + ez * ez;
            if (d >= bestD) continue;
            let nx = (T[b + 4] - T[b + 1]) * (T[b + 8] - T[b + 2]) - (T[b + 5] - T[b + 2]) * (T[b + 7] - T[b + 1]),
              ny = (T[b + 5] - T[b + 2]) * (T[b + 6] - T[b]) - (T[b + 3] - T[b]) * (T[b + 8] - T[b + 2]),
              nz = (T[b + 3] - T[b]) * (T[b + 7] - T[b + 1]) - (T[b + 4] - T[b + 1]) * (T[b + 6] - T[b]);
            const nl = Math.hypot(nx, ny, nz);
            if (nl < 1e-9) continue;
            ((nx /= nl), (ny /= nl), (nz /= nl));
            if (nx * ex + ny * ey + nz * ez < 0) ((nx = -nx), (ny = -ny), (nz = -nz));
            // A surface that pushed the car must face roughly the way it was pushed; the scrape's friction skews that.
            if (nx * dx + ny * dy + nz * dz < 0.3 || nx * ux + ny * uy + nz * uz > 0.5) continue;
            best = [nx, ny, nz];
            bestD = d;
          }
        }
    return best;
  }
  // The magnet face nearest the car's middle within reach (MAGNET), skipping faces that do not face the way the car's
  // up points (a magnet ceiling over a car on the floor, a wall beside it): [distance, normal towards the car], or null.
  function magnetNear(mags, x, y, z, ux, uy, uz) {
    const T = mags.tris,
      cx = Math.floor(x / 5),
      cy = Math.floor(y / 5),
      cz = Math.floor(z / 5);
    let best = null,
      bestD = MAGNET.reach * MAGNET.reach;
    const seen = new Set();
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const l = mags.cells.get(cellKey(cx + i, cy + j, cz + k));
          if (!l) continue;
          for (const t of l) {
            if (seen.has(t)) continue;
            seen.add(t);
            const b = t * 9;
            closestOnTri(x, y, z, T, b, nearPt);
            const ex = x - nearPt[0],
              ey = y - nearPt[1],
              ez = z - nearPt[2],
              d = ex * ex + ey * ey + ez * ez;
            if (d >= bestD) continue;
            let nx = (T[b + 4] - T[b + 1]) * (T[b + 8] - T[b + 2]) - (T[b + 5] - T[b + 2]) * (T[b + 7] - T[b + 1]),
              ny = (T[b + 5] - T[b + 2]) * (T[b + 6] - T[b]) - (T[b + 3] - T[b]) * (T[b + 8] - T[b + 2]),
              nz = (T[b + 3] - T[b]) * (T[b + 7] - T[b + 1]) - (T[b + 4] - T[b + 1]) * (T[b + 6] - T[b]);
            const nl = Math.hypot(nx, ny, nz);
            if (nl < 1e-9) continue;
            ((nx /= nl), (ny /= nl), (nz /= nl));
            if (nx * ex + ny * ey + nz * ez < 0) ((nx = -nx), (ny = -ny), (nz = -nz));
            if (nx * ux + ny * uy + nz * uz < MAGNET.facing) continue;
            best = [Math.sqrt(d), nx, ny, nz];
            bestD = d;
          }
        }
    return best;
  }
  // The top of the bobsleigh ice above a point inside its wall: the lowest face over (x, z) at or above y that does not
  // lean towards or away from the channel (ox, oz: unit, out of the channel; the wall's own faces do), or null.
  function iceTop(tops, x, y, z, ox, oz) {
    const T = tops.tris,
      l = tops.cells.get(cellKey(Math.floor(x / 5), 0, Math.floor(z / 5)));
    let best = null;
    if (l)
      for (const t of l) {
        const b = t * 9,
          ax = T[b + 3] - T[b],
          az = T[b + 5] - T[b + 2],
          bx = T[b + 6] - T[b],
          bz = T[b + 8] - T[b + 2],
          px = x - T[b],
          pz = z - T[b + 2],
          det = ax * bz - az * bx;
        if (Math.abs(det) < 1e-9) continue;
        const u = (px * bz - pz * bx) / det,
          w = (ax * pz - az * px) / det;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const h = T[b + 1] + u * (T[b + 4] - T[b + 1]) + w * (T[b + 7] - T[b + 1]);
        if (h < y || (best != null && h >= best)) continue;
        const ay = T[b + 4] - T[b + 1],
          by = T[b + 7] - T[b + 1],
          nx = ay * bz - az * by,
          nz = ax * by - ay * bx;
        if (Math.abs(nx * ox + nz * oz) > ICE_TOP.lean * Math.hypot(nx, det, nz)) continue;
        best = h;
      }
    return best;
  }

  // The physics memory as numbers, made again only when it has moved (it grows into a new buffer).
  let views = null;
  function viewsOf(heap) {
    const b = heap.buffer;
    return views && views.b === b ? views : (views = { b, U: new Uint32Array(b), I: new Int32Array(b), F: new Float32Array(b) });
  }
  // The same properties in the same order on every row of a table: the browser reads them several times faster that way.
  const alike = (T) => {
    const all = {};
    for (const k in T) for (const n in T[k]) all[n] = undefined;
    for (const k in T) T[k] = { ...all, ...T[k] };
  };
  alike(SURFACES);
  alike(VEHICLES);
  alike(TYRES.table);

  const cars = new Map();
  function fxBegin(carId, zones, cells, active, spawns = [], walls = { tris: [], cells: new Map() }, tops = { tris: [], cells: new Map() }, mags = { tris: [], cells: new Map() }, gates = [], mod = null) {
    // vehicle: the car it is now; cpVehicle: the car it was when it crossed its last checkpoint (a respawn goes back
    // to that); tyres: each wheel's tyre state (TYRES); susp0: the stock suspension, read on the first frame.
    const start = (TEST && TEST.vehicle) || 'Stadium';
    cars.set(carId, { zones, cells, active, spawns, gates, mod, floors: [], floorCp: 0, walls, tops, mags, magK: 0, lastCp: 0, hit: null, reactor: null, reactorLeft: 0, slow: false, slowTick: 0, lastState: null, ctl: null, tyres: [0, 1, 2, 3].map(TYRES.fresh), waterGuard: 0, overWater: false, skim: 0, yawWas: null, slipWas: null, slipRate: 0, boost: null, boostLeft: 0, holds: {}, iceSpin: 0, iceSide: 0, noEngine: false, noBrake: false, noSteer: false, cruise: false, fragile: false, noGripLeft: 0, inside: new Set(), speed: 0, pulseReset: false, stockGrip: null, gas: false, justReset: false, last: null, bounceWait: 0, steady: 0, chainLeft: 0, chainLevel: 1, air: 0, landing: 0, bug: 0, bugV: 0, catchRamp: 0, gripRamp: 0, gripSide: 0, gripIdle: 1e6, kickLeft: 0, kickFrames: 1, kickRear: 1, kickSide: 0, kickDeg: 0, kickWant: null, ctlFrames: 0, steerWas: 0, steerHeld: 0, steerGap: 1e6, neoArmed: false, neoAt: -1, neoSide: 0, brakeAt: -1e9, downRaw: false, tapSide: 0, noBrakeLeft: 0, canNeo: false, canTap: false, tapV: 0, tapAt: -1e9, downWas: false, autoSide: 0, pathWas: null, ssGap: 1e6, ssKeep: 0, neo: false, wallH: null, wallRate: 0, vehicle: start, cpVehicle: start, susp0: null, suspSet: false });
  }
  // Every effect on the car ends (effect blocks), no grip too. On a Reset effects block, a checkpoint and a respawn.
  // The vehicle stays (TM2020 keeps the car through effect resets), and so do wet, iced and muddy tyres: they are the
  // tyres' own state, not effects, and dry or thaw on the road. Only a respawn (or the respawn key) and the Reset wheels
  // block give clean tyres, see fxStep.
  const clear = (c) => {
    c.boostLeft = 0;
    c.boost = null;
    c.reactorLeft = 0;
    c.reactor = null;
    c.slow = false;
    c.noEngine = c.noBrake = c.noSteer = c.cruise = c.fragile = false;
    c.noGripLeft = 0;
  };
  // Filters the controls going into the car. Always returns a fresh object; stock tracks pass straight through.
  function fxControls(carId, r) {
    const c = cars.get(carId);
    if (TEST && TEST.bot && c) r = testBot(c, r);
    if (TEST && TEST.slipBot && c) r = slipBot(c, r);
    if (!c || !c.active) return r;
    c.raw = { up: !!r.up, right: !!r.right, down: !!r.down, left: !!r.left };
    const out = { up: r.up, right: r.right, down: r.down, left: r.left, reset: r.reset };
    if (c.pulseReset) {
      out.reset = true;
      c.pulseReset = false;
    }
    if (out.reset) {
      // The car it was at the checkpoint comes back in fxStep (justReset), however near the checkpoint it already was.
      clear(c);
      c.bug = c.catchRamp = c.gripRamp = c.kickLeft = c.noBrakeLeft = c.iceSpin = 0;
      c.kickWant = null;
      c.neo = false;
      c.justReset = true;
    }
    // Test rigs only: holds the gas while a reactor is on and the car is under hover.y (by its height lead seconds on).
    if (TEST && TEST.hover && c.reactorLeft > 0 && c.last) out.up = c.last.y + c.last.vy * TEST.hover.lead < TEST.hover.y;
    if (c.noEngine) out.up = false;
    if (c.noBrake) out.down = false;
    // Starting slides (KICK), from the controls as given: the neoslide's pattern (a held steer, a short gap, then the
    // steering again with the brake within `brake` frames of it) and the brake tap while steering (s4d). fxStep starts
    // the kick next, if the ground allows (canNeo, canTap from its last frame).
    {
      const K = KICK.neo,
        s = (r.left ? 1 : 0) - (r.right ? 1 : 0),
        down = !!r.down;
      c.ctlFrames++;
      if (s != 0 && s == c.steerWas) c.steerHeld++;
      else if (s != 0) {
        if (c.steerWas == 0 && c.neoArmed && c.steerGap >= K.gap[0] && c.steerGap <= K.gap[1]) (c.neoAt = c.ctlFrames), (c.neoSide = s);
        if (c.steerWas != 0) c.neoArmed = false;
        c.steerHeld = 1;
      } else {
        if (c.steerWas != 0) (c.neoArmed = c.steerHeld >= K.held), (c.steerGap = 0);
        c.steerGap = Math.min(1e6, c.steerGap + 1);
        c.steerHeld = 0;
      }
      c.steerWas = s;
      if (down && !c.downRaw) (c.brakeAt = c.ctlFrames), (c.tapSide = s);
      if (c.neoAt >= 0 && c.ctlFrames - c.neoAt > K.brake) c.neoAt = -1;
      if (c.neoAt >= 0 && s == c.neoSide && Math.abs(c.brakeAt - c.neoAt) <= K.brake && (down || c.ctlFrames == c.brakeAt) && c.canNeo) {
        c.kickWant = { neo: true, side: s };
        c.neoAt = -1;
        c.neoArmed = false;
        c.tapSide = 0;
        c.noBrakeLeft = K.noBrake;
      } else if (!down && c.downRaw && c.tapSide != 0 && s == c.tapSide && c.ctlFrames - c.brakeAt <= KICK.s4d.tap && c.canTap) c.kickWant = { neo: false, side: s };
      c.downRaw = down;
      // the brake of a neoslide counts as a tap
      if (c.noBrakeLeft > 0) c.noBrakeLeft--, (out.down = false);
    }
    if (c.noSteer) out.left = out.right = false;
    if (c.cruise) {
      out.up = true;
      out.down = false;
    }
    c.gas = out.up && !out.down;
    c.ctl = out;
    return out;
  }
  // Test rigs only: from frame `from` holds the car in a slide of `deg` degrees (within band) turning to side (1 left,
  // -1 right): steers in while the slide is smaller, countersteers while it is larger; for `lift` frames from `from` the
  // gas is off (and after that until the slide reaches liftTo degrees), for `brake` frames the brake is on, and for
  // `kick` frames it steers in whatever the slide (a neoslide's start).
  function slipBot(c, r) {
    const B = TEST.slipBot,
      f = c.tFrame ?? 0,
      out = { up: true, right: false, down: false, left: false, reset: false };
    if (f < B.from) return out;
    const sl = (-B.side * (c.tSlip ?? 0) * 180) / Math.PI;
    // the gas is off for `lift` frames and after that until the slide reaches liftTo degrees (at most liftMax frames)
    if (B.lift && f < B.from + B.lift) c.tLift = true;
    else if (c.tLift && (!B.liftTo || sl >= B.liftTo || f >= B.from + (B.liftMax || 1500))) c.tLift = false;
    if (c.tLift) out.up = false;
    if (B.brake && f < B.from + B.brake) (out.up = false), (out.down = true);
    // steering in (or out) for a share of every 40 frames that grows with how far off the slide is (gain per degree)
    const e = B.deg - sl,
      // base: the share of steering in while the slide is about right (on loose ground a slide let go of straightens)
      inn = e > -B.band ? Math.min(1, Math.max(0, (B.base || 0) + (e - B.band) * (B.gain ?? 1e9) - (B.kd || 0) * (c.slipRate || 0))) : 0,
      out2 = e < -B.band && B.counter !== false ? Math.min(1, (-e - B.band) * (B.gain ?? 1e9)) : 0,
      st = f < B.from + (B.kick || 0) ? B.side : f % 40 < inn * 40 ? B.side : f % 40 < out2 * 40 ? -B.side : 0;
    if (st > 0) out.left = true;
    else if (st < 0) out.right = true;
    return out;
  }
  // Test rigs only: holds a car on a circle of radius r round (x, z). It steers the car's path towards the circle's
  // tangent bent in or out by how far off the line it is (full bend at `band` units), catches slides of more than
  // `catch` radians by steering out, and lifts off the gas while more than `slack` units outside the line (or above vmax).
  function testBot(c, r) {
    const B = TEST.bot,
      out = { up: true, right: false, down: false, left: false, reset: false };
    if (!c.botAt || !c.botPrev) return out;
    const [x, z, nx, nz] = c.botAt,
      vx = (x - c.botPrev[0]) * 1000,
      vz = (z - c.botPrev[1]) * 1000,
      ex = x - B.x,
      ez = z - B.z,
      d = Math.hypot(ex, ez) || 1,
      ix = -ex / d,
      iz = -ez / d;
    // tangent along the way the car goes; a > 0 bends the wanted path inwards
    let tx = -iz,
      tz = ix;
    if (tx * vx + tz * vz < 0) ((tx = -tx), (tz = -tz));
    const a = Math.max(-1, Math.min(1, (d - B.r) / B.band)) * 0.6,
      wx = tx * Math.cos(a) + ix * Math.sin(a),
      wz = tz * Math.cos(a) + iz * Math.sin(a),
      sp = Math.hypot(vx, vz) || 1,
      // + when the wanted path / the nose is to the left of the way the car is going (yaw + turns left)
      want = (vz * wx - vx * wz) / sp,
      nose = (vz * nx - vx * nz) / sp / (Math.hypot(nx, nz) || 1);
    let steer = Math.abs(want) > 0.01 ? Math.sign(want) : 0;
    if (Math.abs(nose) > Math.sin(B.catch) && Math.sign(nose) == steer) steer = -steer;
    if (steer > 0) out.left = true;
    if (steer < 0) out.right = true;
    // vmax (units/s): a speed cap, so a skid-pad run can hold a set speed to find where the tyres let go
    out.up = d < B.r + B.slack && !(B.vmax && sp > B.vmax);
    return out;
  }
  // Finds the C++ Car object in the wasm's unordered_map<int, Car*> (bucket array at 18848, bucket count at 18852).
  function carPointer(U, id) {
    const count = U[18852 >> 2];
    if (count == 0) return 0;
    const pow2 = (count & (count - 1)) == 0,
      bucketOf = (h) => (pow2 ? h & (count - 1) : h % count),
      bucket = bucketOf(id >>> 0),
      before = U[(U[18848 >> 2] >> 2) + bucket];
    for (let node = before ? U[before >> 2] : 0; node; node = U[node >> 2]) {
      if (U[(node >> 2) + 2] == id >>> 0) return U[(node >> 2) + 3];
      if (bucketOf(U[(node >> 2) + 1]) != bucket) return 0;
    }
    return 0;
  }
  // The vehicle's suspension, written just before the physics step (fxSkip runs right before updateCarModel).
  // Checked headless (tools/test/tmphys.mjs probe): the wheels' rest length (+204), damping (+220, +224) and roll
  // influence (+244) are read by the step and keep what is written; the spring stiffness (+216) is set again by the
  // game before every step, so a softer spring is made from the rest length instead: with the wheel compressed to
  // length L, a rest length of R - (1 - stiff) x (R - L) gives exactly stiff x the spring force. Travel is left alone:
  // the stock car's is 10 units, which never limits it. Stock values are read on the car's first frame and written
  // back when it turns into the Stadium car again.
  function suspension(c, heap, carId) {
    const V = VEHICLES[c.vehicle];
    if (!V.susp && !c.suspSet) return;
    const U = viewsOf(heap).U,
      F = viewsOf(heap).F,
      car = carPointer(U, carId);
    if (!car) return;
    const wheels = U[(U[(car + 32) >> 2] + 144) >> 2];
    if (!c.susp0) {
      c.susp0 = [];
      for (let w = 0; w < 4; w++) {
        const g = (wheels + w * 284) >> 2;
        c.susp0.push([F[g + 51], F[g + 55], F[g + 56], F[g + 61]]);
      }
    }
    for (let w = 0; w < 4; w++) {
      const a = wheels + w * 284,
        g = a >> 2,
        s0 = c.susp0[w];
      if (!V.susp) {
        F[g + 51] = s0[0];
        F[g + 55] = s0[1];
        F[g + 56] = s0[2];
        F[g + 61] = s0[3];
        continue;
      }
      // Under the soft spring a bump stop (stop, where given): pushed up past that length the wheel meets bump x the
      // stock spring more per unit, and both dampers are at least bumpDamp x the stock ones there, so the stop catches
      // the body without throwing it back up.
      const S = V.susp,
        rest = s0[0] + S.rest,
        L = F[g + 8],
        past = S.stop != null && heap[a + 84] ? Math.max(0, S.stop - L) : 0,
        bd = past > 0 ? S.bumpDamp ?? 0 : 0;
      F[g + 51] = heap[a + 84] && L < rest ? rest - (1 - S.stiff) * (rest - L) + (past > 0 ? S.bump * past : 0) : rest;
      F[g + 55] = s0[1] * Math.max(S.dampIn ?? S.damp, bd);
      F[g + 56] = s0[2] * Math.max(S.damp, bd);
      F[g + 61] = s0[3] * S.roll;
    }
    c.suspSet = !!V.susp;
  }
  // A car's effect, tyre and vehicle state, for code that rewinds the wasm heap (Not So Weekly Shorts' Cuppa bots save
  // and restore the heap only): fxSave copies it, fxLoad puts a copy back. The track's tables are shared, not copied.
  function fxSave(carId) {
    const c = cars.get(carId);
    if (!c) return null;
    // mod (the physics module, functions) can't be copied at all.
    const { zones, cells, spawns, floors, walls, tops, mags, gates, mod, ...own } = c;
    return structuredClone(own);
  }
  function fxLoad(carId, saved) {
    const c = cars.get(carId);
    if (!c || !saved) return;
    Object.assign(c, structuredClone(saved));
    // The names come back as new strings, and the browser throws its compiled fxStep away for every one it meets.
    for (const n in VEHICLES) {
      if (c.vehicle === n) c.vehicle = n;
      if (c.cpVehicle === n) c.cpVehicle = n;
    }
  }
  // The car state's controls are what the page records a run from, and fxControls changes them (no brake while a
  // neoslide starts, No steer, No engine, No brake, Cruise; a held slow-motion frame repeats the last ones). A replay
  // feeds the recording through fxControls again, so a recording of the changed keys missed a neoslide's brake or the
  // steering under No steer: the replay drove another line and failed its check. fxRecord puts the keys the player
  // pressed (as the last fxControls got them) back into a state buffer (ArrayBuffer or Uint8Array, the layout fxStep
  // reads) before the worker hands it on; held: the state is a held slow-motion frame. The reset bit stays as driven: a
  // reset fxControls adds itself (Fragile) comes again on the replay. Stock tracks: nothing changes.
  function fxRecord(carId, state, held) {
    const c = cars.get(carId),
      r = c && c.active ? c.raw : null;
    if (!r || !c.ctl) return;
    const u = state instanceof Uint8Array ? state : new Uint8Array(state),
      flags = u[11];
    // id, frames, speed, flags, [finish], next checkpoint, position, quaternion, impulses, wheel contacts, 4 x 4 wheel
    // floats, steering, then the controls byte.
    let o = 12 + (flags & 2 ? 3 : 0) + 2 + 12 + 16;
    if (o >= u.length) return;
    o += 1 + 4 * u[o];
    for (let w = 0; w < 4; w++) if (flags & (8 << w)) o += 24;
    o += 64 + 4;
    if (o >= u.length) return;
    const bits = (x) => (x.up ? 1 : 0) | (x.right ? 2 : 0) | (x.down ? 4 : 0) | (x.left ? 8 : 0);
    // A stepped frame's byte holds the keys the car was given (c.ctl); anything else is not the controls byte.
    if (!held && (u[o] & 15) != bits(c.ctl)) return;
    u[o] = (u[o] & ~15) | bits(r);
  }
  // Testing from a checkpoint (the editor, tm_tools.js), the way Trackmania respawns: the car comes back at the
  // checkpoint's respawn point with the speed, race time and checkpoints it had when it went through. Car: frames at +172 (the
  // physics has more frame counts at +668 and +828; setting those on a new car ran the wasm out of bounds),
  // next checkpoint +176, respawn record +180 (36 bytes: position, pad, quaternion, checkpoint
  // count; the physics makes a new one at every checkpoint, so its bytes are copied), body +36: transform +4 (rows 16
  // bytes apart, origin +52), its interpolated copy +68, velocity +312 and +132, spin +328 and +148.
  const cpLast = new Map();
  // The player's car passed a checkpoint this frame: what to start a new car with there, or null.
  function cpCapture(carId, heap, stateBuffer) {
    const s = new DataView(stateBuffer),
      flags = s.getUint8(11),
      cp = s.getUint16(12 + (flags & 2 ? 3 : 0), true),
      last = cpLast.get(carId) ?? 0;
    cpLast.set(carId, cp);
    if (cp <= last || flags & 2) return null;
    const U = viewsOf(heap).U,
      I = viewsOf(heap).I,
      F = viewsOf(heap).F,
      car = carPointer(U, carId),
      rec = car ? U[(car + 180) >> 2] : 0,
      body = car ? U[(car + 36) >> 2] : 0;
    if (!rec || !body) return null;
    const v = (body + 312) >> 2,
      w = (body + 328) >> 2;
    return {
      cp,
      kmh: s.getFloat32(7, true),
      frames: I[(car + 172) >> 2],
      respawn: Array.from(I.subarray(rec >> 2, (rec >> 2) + 9)),
      // The body's transform (3 rows of 4, then the origin), velocity and spin.
      pose: Array.from(F.subarray((body + 4) >> 2, ((body + 4) >> 2) + 16)),
      vel: [F[v], F[v + 1], F[v + 2]],
      spin: [F[w], F[w + 1], F[w + 2]],
      fx: fxSave(carId),
    };
  }
  // A new car's first frame: put it at sp.pose (else sp.pos / sp.quat) moving at sp.vel (else forward at sp.speed,
  // units/s), with the race time, checkpoints and respawn record of sp. malloc(n): the wasm's.
  function cpSpawn(carId, heap, sp, malloc) {
    const U = viewsOf(heap).U,
      I = viewsOf(heap).I,
      car = carPointer(U, carId),
      body = car ? U[(car + 36) >> 2] : 0;
    if (!body) return false;
    cpPose(heap, body, sp, true);
    I[(car + 172) >> 2] = sp.frames;
    I[(car + 176) >> 2] = sp.next;
    if (sp.respawn) {
      let rec = U[(car + 180) >> 2];
      if (!rec) U[(car + 180) >> 2] = rec = malloc(36);
      if (rec) I.set(sp.respawn, rec >> 2);
    }
    cpLast.set(carId, sp.next);
    if (sp.fx) fxLoad(carId, sp.fx);
    return true;
  }
  // Get ready after a spawn: every held frame the car goes back to sp, still and on sp's race time; go: the last one,
  // which lets it go as it was (velocity, spin and Better Editor's record).
  function cpHold(carId, heap, sp, go) {
    const U = viewsOf(heap).U,
      car = carPointer(U, carId),
      body = car ? U[(car + 36) >> 2] : 0;
    if (!body) return false;
    cpPose(heap, body, sp, go);
    viewsOf(heap).I[(car + 172) >> 2] = sp.frames;
    if (go && sp.fx) fxLoad(carId, sp.fx);
    return true;
  }
  function cpPose(heap, body, sp, moving) {
    const F = viewsOf(heap).F;
    if (Array.isArray(sp.pose) && sp.pose.length == 16) {
      for (const at of [body + 4, body + 68]) F.set(sp.pose, at >> 2);
      for (let k = 0; k < 3; k++) {
        F[((body + 312) >> 2) + k] = F[((body + 132) >> 2) + k] = moving ? sp.vel?.[k] ?? 0 : 0;
        F[((body + 328) >> 2) + k] = F[((body + 148) >> 2) + k] = moving ? sp.spin?.[k] ?? 0 : 0;
      }
      return;
    }
    const [x, y, z, w] = sp.quat,
      rows = [
        [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
        [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
        [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
      ],
      fwd = [rows[0][2], rows[1][2], rows[2][2]];
    for (const at of [body + 4, body + 68]) {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) F[(at >> 2) + 4 * r + k] = rows[r][k];
      for (let k = 0; k < 3; k++) F[(at >> 2) + 12 + k] = sp.pos[k];
    }
    for (let k = 0; k < 3; k++) {
      F[((body + 312) >> 2) + k] = F[((body + 132) >> 2) + k] = moving ? fwd[k] * sp.speed : 0;
      F[((body + 328) >> 2) + k] = F[((body + 148) >> 2) + k] = 0;
    }
  }
  // Slow motion: the car only gets every other physics frame while the race clock keeps counting, so it moves at half speed.
  // Returns the held state for a skipped frame, or null to run the frame normally.
  function fxSkip(carId, heap) {
    const c = cars.get(carId);
    if (c && c.active) suspension(c, heap, carId);
    if (!c || !c.slow || !c.lastState) return null;
    c.slowTick ^= 1;
    if (!c.slowTick) return null;
    const I = viewsOf(heap).I,
      car = carPointer(viewsOf(heap).U, carId);
    if (!car) return null;
    const frames = ++I[(car + 172) >> 2],
      out = c.lastState.slice(0),
      b = new Uint8Array(out);
    b[4] = frames & 255;
    b[5] = (frames >> 8) & 255;
    b[6] = (frames >> 16) & 255;
    // The returned buffer is transferred to the page and detaches, so keep a copy for the next held frame.
    c.lastState = out.slice(0);
    return out;
  }

  // Rotates the velocity at F[v] by -turn about the axis u (the car's up), towards the nose when turn has the slip's sign
  // (slip > 0: moving to the left of the nose).
  function turnVelocity(F, v, ux, uy, uz, turn) {
    turnBy(F, v, ux, uy, uz, Math.cos(-turn), Math.sin(-turn));
  }
  // The vector at F[v] turned about the unit axis u, by an angle's cosine and sine.
  function turnBy(F, v, ux, uy, uz, c0, s0) {
    const x = F[v],
      y = F[v + 1],
      z = F[v + 2],
      k = ux * x + uy * y + uz * z,
      cx = uy * z - uz * y,
      cy = uz * x - ux * z,
      cz = ux * y - uy * x;
    F[v] = x * c0 + cx * s0 + ux * k * (1 - c0);
    F[v + 1] = y * c0 + cy * s0 + uy * k * (1 - c0);
    F[v + 2] = z * c0 + cz * s0 + uz * k * (1 - c0);
  }

  // Turns the whole car by a (radians, + = left) about its up axis u through its centre of mass: heading, velocity and
  // spin together, so the tyres see no new slip and push back nothing (no roll, no wobble). Bullet keeps the body's
  // orientation twice, as the basis of its world transform (+4) and of its interpolated one (+68), rows 16 bytes apart.
  function turnCar(F, body, v, av, ux, uy, uz, a) {
    const c0 = Math.cos(a),
      s0 = Math.sin(a);
    turnBy(F, v, ux, uy, uz, c0, s0);
    turnBodyBy(F, body, av, ux, uy, uz, c0, s0);
  }
  // Turns the car's body (and its spin) by a radians about the unit axis u, leaving the way it goes as it was.
  function turnBody(F, body, av, ux, uy, uz, a) {
    turnBodyBy(F, body, av, ux, uy, uz, Math.cos(a), Math.sin(a));
  }
  function turnBodyBy(F, body, av, ux, uy, uz, c0, s0) {
    turnBy(F, av, ux, uy, uz, c0, s0);
    for (let n = 0, b = (body + 4) >> 2; n < 2; n++, b += 16)
      for (let j = 0; j < 3; j++) {
        // column j of the basis: the car's own axis j in the world
        const x = F[b + j],
          y = F[b + 4 + j],
          z = F[b + 8 + j],
          k = ux * x + uy * y + uz * z;
        F[b + j] = x * c0 + (uy * z - uz * y) * s0 + ux * k * (1 - c0);
        F[b + 4 + j] = y * c0 + (uz * x - ux * z) * s0 + uy * k * (1 - c0);
        F[b + 8 + j] = z * c0 + (ux * y - uy * x) * s0 + uz * k * (1 - c0);
      }
  }

  // The share of what the engine gains along the nose that the surfaces under the car (their engine share, by the share
  // of wheels, less where the vehicle grips better) and the vehicle's accel (or, on loose ground, its loose factor) let
  // it keep (fxStep).
  function engineKeep(on, V, spd, looseWheels, contacts) {
    let keep = 1;
    for (let u = 0; u < on.length; u++) if (on[u] && SURFACES[u].engine) keep -= (SURFACES[u].engine * on[u]) / 4 / V.grip[u + 1];
    if (V.accel)
      for (const [until, k] of V.accel)
        if (spd < until) {
          keep *= V.loose && looseWheels ? k + ((V.loose - k) * looseWheels) / contacts : k;
          break;
        }
    return keep;
  }

  // ---- gates turned by an eighth ---------------------------------------------------------------------------------------
  // After each physics step the engine tests the car's trigger box (GATE_BOX, read out of the wasm: in the car's frame)
  // against the trigger boxes of the next checkpoint in order, or once every checkpoint is passed against the finishes,
  // and takes the first part that meets it; its boxes are square to the grid. A gate turned by an eighth reaches it as
  // FAR_CHECKPOINT (out of reach, still counted) or not at all (a finish), and gateStep does the same test right after the
  // same step, with the box turned the way the part is, then writes what the engine writes: the count, a respawn point
  // for an upright checkpoint, the finish frame, and the car's state to match. If the engine took a gate this frame
  // itself, gateStep looks for the next one, so a frame never takes more than one each.
  const GATE_BOX = { c: [0, 0.48, -0.15], h: [0.89, 0.22, 1.8] };
  // sin of k * 22.5 degrees (cos is k + 4), written out like S8 and C8
  const SIN8 = [0, S8, SQ, C8, 1, C8, SQ, S8, 0, -S8, -SQ, -C8, -1, -C8, -SQ, -S8],
    sin8 = (k) => SIN8[((k % 16) + 16) % 16];
  // Returns the heap to go on with: malloc may grow the wasm's memory, which leaves the old one empty.
  function gateStep(c, carId, heap, stateBuffer) {
    const s = new DataView(stateBuffer),
      flags = s.getUint8(11);
    if (flags & 2) return heap;
    let U = viewsOf(heap).U,
      I = viewsOf(heap).I,
      F = viewsOf(heap).F;
    const car = carPointer(U, carId);
    if (!car) return heap;
    // The track's checkpoint orders, sorted and each once (the engine's own list), and the count passed so far.
    const track = U[(car + 20) >> 2],
      first = U[(track + 48) >> 2],
      total = (U[(track + 52) >> 2] - first) >> 2,
      count = I[(car + 176) >> 2],
      finish = count >= total,
      want = finish ? null : I[(first >> 2) + count];
    // position and quaternion, right after the checkpoint count (no finish bytes yet)
    const x = s.getFloat32(14, true),
      y = s.getFloat32(18, true),
      z = s.getFloat32(22, true),
      A = carAxes(s.getFloat32(26, true), s.getFloat32(30, true), s.getFloat32(34, true), s.getFloat32(38, true)),
      b = GATE_BOX.c,
      centre = [0, 1, 2].map((k) => [x, y, z][k] + A[0][k] * b[0] + A[1][k] * b[1] + A[2][k] * b[2]);
    let hit = null;
    for (const g of c.gates)
      if ((finish ? g.type == 1 : g.type == 0 && g.order == want) && boxesMeet(centre, A, GATE_BOX.h, g.c, g.A, g.h)) {
        hit = g;
        break;
      }
    if (!hit) return heap;
    const u8 = new Uint8Array(stateBuffer);
    if (finish) {
      // finish frame = this frame (the engine counted it before the step); the state gains the three finish bytes
      const fr = I[(car + 172) >> 2];
      I[(car + 168) >> 2] = fr;
      u8.copyWithin(15, 12, u8.length - 3);
      u8[12] = fr & 255;
      u8[13] = (fr >> 8) & 255;
      u8[14] = (fr >> 16) & 255;
      u8[11] = flags | 2;
      return heap;
    }
    I[(car + 176) >> 2] = count + 1;
    s.setUint16(12, count + 1, true);
    // The engine makes a respawn point only at an upright checkpoint: facing the gate's way, turned round when the car
    // goes through it backwards, 0.35 up and 1.35 back from the part's origin (and 10 along a wide checkpoint).
    if (hit.axis != 0) return heap;
    const body = U[(car + 36) >> 2],
      vx = F[(body + 312) >> 2],
      vz = F[(body + 320) >> 2],
      k = hit.rot * 2, // eighth turns; the yaw is k * 45 degrees, sin8 takes 22.5 degree steps
      back = vx * sin8(2 * k) + vz * sin8(2 * k + 4) < 0,
      kf = back ? k + 4 : k,
      wide = !isTM(hit.id) && WIDE_CHECKPOINTS.some((n) => stockIds.get(n) == hit.id) ? 10 : 0;
    const rec = c.mod.ccall('malloc', 'number', ['number'], [36]);
    if (!rec) return heap;
    heap = c.mod.HEAPU8;
    U = viewsOf(heap).U;
    I = viewsOf(heap).I;
    F = viewsOf(heap).F;
    const r = rec >> 2;
    F[r] = hit.x * 5 - 1.35 * sin8(2 * kf) + wide * sin8(2 * k + 4);
    F[r + 1] = hit.y * 5 + 0.35;
    F[r + 2] = hit.z * 5 - 1.35 * sin8(2 * kf + 4) - wide * sin8(2 * k);
    F[r + 3] = 0;
    F[r + 4] = 0;
    F[r + 5] = sin8(kf);
    F[r + 6] = 0;
    F[r + 7] = sin8(kf + 4);
    I[r + 8] = count + 1;
    U[(car + 180) >> 2] = rec;
    u8[11] = flags | 4;
    return heap;
  }
  const WIDE_CHECKPOINTS = ['CheckpointWide', 'PlaneCheckpointWide'];

  const TURN_LEVEL = [3, 8],
    turnCos = []; // by surface
  function fxStep(carId, heap, stateBuffer) {
    const c = cars.get(carId);
    if (c && c.gates.length) heap = gateStep(c, carId, heap, stateBuffer);
    if (c && c.floors.length) settleSpawn(c, carId, heap, stateBuffer);
    if (TEST && TEST.bot && c) {
      const S = new DataView(stateBuffer),
        p = 12 + (S.getUint8(11) & 2 ? 3 : 0) + 2;
      c.botPrev = c.botAt;
      const qx = S.getFloat32(p + 12, true),
        qy = S.getFloat32(p + 16, true),
        qz = S.getFloat32(p + 20, true),
        qw = S.getFloat32(p + 24, true);
      c.botAt = [S.getFloat32(p, true), S.getFloat32(p + 8, true), 2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)];
    }
    if (!c || !c.active) return;
    // Car state layout: id u32, frames u24, speed f32, flags u8, [finish u24], next checkpoint u16, position, quaternion.
    const s = new DataView(stateBuffer),
      speed = s.getFloat32(7, true),
      flags = s.getUint8(11),
      pos = 12 + (flags & 2 ? 3 : 0) + 2,
      x = s.getFloat32(pos, true),
      y = s.getFloat32(pos + 4, true),
      z = s.getFloat32(pos + 8, true);
    if (flags & 2) return; // finished
    c.lastState = c.slow ? stateBuffer.slice(0) : null;
    let water = null; // the water the car is in or just above

    // A respawn moves the car further in one frame than it can drive. It comes back as the car it was at the checkpoint,
    // with clean tyres. The respawn key counts too, even when the car was already near the checkpoint (with no
    // checkpoint passed yet it does nothing).
    if ((c.last && Math.abs(x - c.last.x) + Math.abs(y - c.last.y) + Math.abs(z - c.last.z) > 5) || (c.justReset && c.lastCp > 0)) {
      clear(c);
      c.vehicle = c.cpVehicle;
      // and no plastic bounce carries over: a hit still being added up would be judged at the checkpoint and fling the car
      c.hit = null;
      c.steady = c.bounceWait = c.chainLeft = 0;
      c.chainLevel = 1;
      for (const t of c.tyres) t.wet = t.ice = t.mud = 0;
    }
    const cp = s.getUint16(pos - 2, true);
    if (cp > c.lastCp) {
      clear(c);
      c.cpVehicle = c.vehicle;
    }

    // Passing a diagonal checkpoint: the physics just saved a respawn point facing along the grid. Turn it to face
    // along the diagonal road, the way the car was going, and move it to just behind the gate on that line.
    if (cp > c.lastCp && c.spawns.length) {
      let best = null,
        bestD = 625;
      for (const g of c.spawns) {
        const d = (g.x - x) ** 2 + (g.z - z) ** 2;
        if (d < bestD && Math.abs(g.y - y) < 8) {
          best = g;
          bestD = d;
        }
      }
      const U = viewsOf(heap).U,
        car = best ? carPointer(U, carId) : 0,
        rec = car ? U[(car + 180) >> 2] : 0;
      if (rec) {
        const F = viewsOf(heap).F,
          body = U[(car + 36) >> 2],
          v = (body + 312) >> 2,
          ahead = F[v] * best.dir[0] + F[v + 2] * best.dir[2] >= 0 ? 1 : -1,
          dx = best.dir[0] * ahead,
          dz = best.dir[2] * ahead,
          yaw = Math.atan2(dx, dz),
          r = rec >> 2;
        // Record layout: position xyz, padding, quaternion xyzw, checkpoint count.
        F[r] = best.x - dx * 1.35;
        F[r + 2] = best.z - dz * 1.35;
        F[r + 4] = 0;
        F[r + 5] = Math.sin(yaw / 2);
        F[r + 6] = 0;
        F[r + 7] = Math.cos(yaw / 2);
      }
    }
    c.lastCp = cp;

    const inside = c.inside;
    let kick = null, // a bumper's kick, applied below once the car's velocity is at hand
      ground = null, // where the wheels stand, read once a bumper plate needs it
      plate = null; // the strongest turbo plate the car is on (TURBO push)
    const sqx = s.getFloat32(pos + 12, true),
      sqy = s.getFloat32(pos + 16, true),
      sqz = s.getFloat32(pos + 20, true),
      sqw = s.getFloat32(pos + 24, true);
    const near = zoneList(c.zones, inside, x, y, z),
      reach = zoneReach(c.zones);
    for (let k = 0; k < near.length; k++) {
      const i = near[k];
      if (!inside.has(i) && zoneFar(reach, i, x, y, z)) continue;
      const q = c.zones[i],
        wet = q.type == 'Water' || q.type == 'Shallow',
        // water by the car's middle; every effect from the first touch of the car's hull or wheels (fxTouch)
        hit = wet ? zoneHas(q, x, y, z) : fxTouch(q, x, y, z, sqx, sqy, sqz, sqw);
      if (wet && y >= q.min[1] - 1 && y <= q.surface + 3 && zoneHas(q, x, y, z, true)) water = q;
      if (!hit) {
        inside.delete(i);
        if (q.hold) delete c.holds[i];
        continue;
      }
      if (inside.has(i)) {
        const b = q.hold && TURBO[c.holds[i]];
        if (b && (!plate || b.push > plate.push)) plate = b;
        continue;
      }
      if (q.deck && !bumperTouch(q, (ground ??= groundPoints(carId, heap)), x, y, z, sqx, sqy, sqz, sqw)) continue; // over it, not on it
      inside.add(i);
      if (TEST && TEST.trace) postMessage({ tmProbe: { fr: s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16), carId, enter: q.type } });
      switch (q.type) {
        case 'Turbo':
        case 'Super':
        case 'Ultra':
        case 'Roulette': {
          // The roulette lands on one of three turbos depending on the exact frame you cross it.
          const f = s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16),
            t = q.type == 'Roulette' ? ['Turbo', 'Super', 'Ultra'][f % 3] : q.type;
          if (q.hold) {
            c.holds[i] = t;
            if (!plate || TURBO[t].push > plate.push) plate = TURBO[t];
            break;
          }
          c.boost = TURBO[t];
          c.boostLeft = c.boost.frames;
          break;
        }
        case 'ReactorUp':
        case 'ReactorDown':
        case 'Reactor2Up':
        case 'Reactor2Down':
        case 'ReactorOriented':
        case 'Reactor2Oriented': {
          // Up or down by the way the car crosses it (reactorPick): its move since the last frame, or its nose.
          const L = c.last,
            moved = L && Math.abs(x - L.x) + Math.abs(y - L.y) + Math.abs(z - L.z) < 5;
          c.reactor = REACTOR[reactorPick(q, moved ? x - L.x : 0, moved ? y - L.y : 0, moved ? z - L.z : 0, s.getFloat32(pos + 12, true), s.getFloat32(pos + 16, true), s.getFloat32(pos + 20, true), s.getFloat32(pos + 24, true))];
          c.reactorLeft = c.reactor.frames;
          break;
        }
        case 'Slow':
          c.slow = true;
          break;
        case 'Reset':
          clear(c);
          break;
        case 'ResetWheels':
          // Clean, dry tyres and full grip again: wet, iced and muddy tyres and no grip end; every other effect stays.
          for (const t of c.tyres) t.wet = t.ice = t.mud = 0;
          c.noGripLeft = 0;
          break;
        case 'NoGrip':
          c.noGripLeft = NOGRIP.frames;
          break;
        case 'NoEngine':
          c.noEngine = true;
          break;
        case 'NoBrake':
          c.noBrake = true;
          break;
        case 'NoSteer':
          c.noSteer = true;
          break;
        case 'Cruise':
          c.cruise = true;
          break;
        case 'Fragile':
          c.fragile = true;
          break;
        case 'Bumper':
        case 'Bumper2':
          kick = q;
          break;
        case 'CarSnow':
        case 'CarRally':
        case 'CarDesert':
        case 'CarStadium':
          // A new car has new tyres: nothing on them carries over (CarStadium gives back exactly the stock car).
          if (c.vehicle != GATES[q.type]) for (const t of c.tyres) t.wet = t.ice = t.mud = 0;
          c.vehicle = GATES[q.type];
          break;
      }
    }
    if (c.fragile && c.speed - speed > 12) c.pulseReset = true; // a hard hit sends you back to the last checkpoint
    c.speed = speed;

    const U = viewsOf(heap).U,
      F = viewsOf(heap).F,
      car = carPointer(U, carId);
    if (!car) return;
    const body = U[(car + 36) >> 2],
      v = (body + 312) >> 2,
      // Car axes from the quaternion. +z of the car frame is its nose.
      qx = s.getFloat32(pos + 12, true),
      qy = s.getFloat32(pos + 16, true),
      qz = s.getFloat32(pos + 20, true),
      qw = s.getFloat32(pos + 24, true),
      fx = 2 * (qx * qz + qw * qy),
      fy = 2 * (qy * qz - qw * qx),
      fz = 1 - 2 * (qx * qx + qy * qy);

    // Slides. The car's +x axis is its left and +y its up; lat is the sideways speed, + when the car moves to the left of
    // where its nose points, and slip the angle between the nose and the way the car is going. Yaw + turns left.
    const av = (body + 328) >> 2,
      lx = 1 - 2 * (qy * qy + qz * qz),
      ly = 2 * (qx * qy + qw * qz),
      lz = 2 * (qx * qz - qw * qy),
      upx = 2 * (qx * qy - qw * qz),
      upy = 1 - 2 * (qx * qx + qz * qz),
      upz = 2 * (qy * qz + qw * qx),
      lat = F[v] * lx + F[v + 1] * ly + F[v + 2] * lz,
      fwd = F[v] * fx + F[v + 1] * fy + F[v + 2] * fz,
      slip = Math.atan2(lat, Math.abs(fwd)),
      steer = c.ctl ? (c.ctl.left ? 1 : 0) - (c.ctl.right ? 1 : 0) : 0,
      // Countersteering: steering towards the side the car is sliding to.
      counter = Math.hypot(lat, fwd) > SLIDE.minSpeed && steer != 0 && Math.sign(steer) == Math.sign(lat) && Math.abs(slip) > SLIDE.from;
    if (TEST && (TEST.slipBot || TEST.holdSlip)) (c.tFrame = s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16)), (c.tSlip = slip);
    // How far into the catch the car is, 0 to 1 (see SLIDE).
    c.catchRamp = counter ? Math.min(1, c.catchRamp + 1 / SLIDE.rampIn) : Math.max(0, c.catchRamp - 1 / SLIDE.hold);
    const ease = c.catchRamp * c.catchRamp * (3 - 2 * c.catchRamp);
    // How far the surfaces' extra turn has built up (TURN_BUILD), 0 to 1, and the way the steering is held.
    if (steer != 0 && steer == c.gripSide) c.gripRamp = Math.min(1, c.gripRamp + 1 / TURN_BUILD.frames);
    else if (c.gripRamp > 0) c.gripRamp = Math.max(0, c.gripRamp - TURN_BUILD.fade / TURN_BUILD.frames);
    else c.gripSide = steer;
    c.gripIdle = steer != 0 ? 0 : Math.min(1e6, c.gripIdle + 1);

    // A bumper kicks the car sideways, once, as it enters (see BUMPER). R: the car's right in the plate's plane
    // (velocity x plate up).
    if (kick) {
      const K = BUMPER[kick.type],
        P = kick.up;
      let R = [F[v + 1] * P[2] - F[v + 2] * P[1], F[v + 2] * P[0] - F[v] * P[2], F[v] * P[1] - F[v + 1] * P[0]];
      const n = Math.hypot(R[0], R[1], R[2]);
      R = n > 1e-6 ? R.map((q) => q / n) : kick.right;
      const off = (x - kick.centre[0]) * R[0] + (y - kick.centre[1]) * R[1] + (z - kick.centre[2]) * R[2],
        side = Math.abs(off) > BUMPER.centre ? Math.sign(off) : 1;
      for (let i = 0; i < 3; i++) F[v + i] += R[i] * side * K.side + P[i] * K.up;
    }

    // Tyres: each wheel gets the grip of the surface under it for the next frame.
    // Wheels are btWheelInfo structs: normal at +0, contact point at +16, in contact at +84, wheel centre at +140,
    // radius at +212, friction slip at +228.
    const wheels = U[(U[(car + 32) >> 2] + 144) >> 2],
      V = VEHICLES[c.vehicle],
      normals = [],
      // the contact points of the same wheels
      points = [],
      // Wheels on each surface (by part.u), so pushes and drag count each surface by its own share of the wheels.
      on = [0, 0, 0, 0, 0, 0, 0, 0, 0],
      // and what their tyres' states leave of their grip, added up (TYRES.factor), for the grip that grows with speed
      tyreOn = [0, 0, 0, 0, 0, 0, 0, 0, 0],
      // the load on the front (steered) wheels on each surface, added up (suspension force, +276), for the extra turn
      frontLoad = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let plasticWheels = 0,
      wetRoll = 0, // the wet tyres' extra rolling drag (TYRES wetRoll), share of the speed per second, all wheels added up
      slideWheels = 0, // wheels on wet wood, each by its wetness, and how they handle (TYRES slick)
      slideIce = null,
      slideOn = 0; // and how many wheels that is
    if (c.stockGrip == null) c.stockGrip = F[(wheels + 228) >> 2];
    // No grip (NOGRIP), 0 to 1: in full until its last `fade` frames.
    const ngK = c.noGripLeft > 0 ? Math.min(1, c.noGripLeft / NOGRIP.fade) : 0;
    if (TEST && TEST.wheelGeo && !c.geoSent) (c.geoSent = true), postMessage({ tmProbe: { carId, geo: [0, 1, 2, 3].map((w) => { const g = (wheels + w * 284) >> 2; return { conn: [F[g + 39], F[g + 40], F[g + 41]], rest: F[g + 51], len: F[g + 8], radius: F[g + 53], centre: [F[g + 35], F[g + 36], F[g + 37]] }; }), pos: [x, y, z], q: [s.getFloat32(pos + 12, true), s.getFloat32(pos + 16, true), s.getFloat32(pos + 20, true), s.getFloat32(pos + 24, true)] } });
    // The old surfaces' pushes and drag (launch, expo, penalty grass, ice) keep their own rule, exactly as before the newer
    // surfaces: the wheels on such surfaces count, the last of them sets the numbers.
    let launchWheels = 0,
      launch = 0,
      launchUntil = 0,
      dragWheels = 0,
      drag = 0,
      expoWheels = 0,
      expo = null,
      iceWheels = 0,
      ice = null,
      looseWheels = 0,
      drive = 0, // the drive to give back (SLIDE_DRIVE), as an impulse
      straight = 0, // the drive the wheels would put down going straight, as an impulse (once capped, below)
      straightCap = 0,
      // how much loose ground counts for SLIDE_DRIVE by how far the car slides (looseSlip)
      looseSlide = smooth(((Math.abs(slip) * 180) / Math.PI - SLIDE_DRIVE.looseSlip[0]) / (SLIDE_DRIVE.looseSlip[1] - SLIDE_DRIVE.looseSlip[0])),
      speedK = [0, 0, 0], // SLIDE_TECH speed's kinds (ice, low, road) by the ground, all wheels added up
      neoWheels = 0, // wheels on ground a neoslide starts on (neoGround)
      contacts = 0;
    for (let w = 0; w < 4; w++) {
      const a = wheels + w * 284,
        g = a >> 2,
        // the tyre's state, and how hot it runs from its skidInfo (+280)
        t = c.tyres[w],
        heat = TYRES.heatOf(F[g + 70]);
      // Test rigs only: {tyres: {wet, ice, mud}} holds every tyre in that state.
      if (TEST && TEST.tyres) Object.assign(t, TEST.tyres);
      if (TEST && TEST.trace) (c.probe ??= { u: [], grip: [] }), (c.probe.u[w] = TYRES.AIR), (c.probe.grip[w] = 0);
      if (TEST && TEST.trace && c.probe.load) c.probe.load[w] = 0;
      if (!heap[a + 84]) {
        // Off the ground the tyre is in the water while the car's underside is.
        TYRES.step(t, TYRES.AIR, water != null && y - WATER.under < water.surface, heat, c.vehicle, 0.001);
        continue;
      }
      contacts++;
      // A little way under the contact point is inside the deck, whichever way the deck faces.
      const f = cellAt(c.cells, F[g + 4] - F[g] * 0.1, F[g + 5] - F[g + 1] * 0.1, F[g + 6] - F[g + 2] * 0.1, F[g + 4], F[g + 5], F[g + 6], true),
        surface = f == null ? null : SURFACES[f];
      if (f != null) on[f]++;
      let grip = surface ? (w < 2 ? surface.gripFront : surface.gripRear) : 1; // wheels 0 and 1 steer
      if (surface && surface.brakeGrip && c.ctl && c.ctl.down) grip = Math.min(grip, surface.brakeGrip);
      const vg = (w >= 2 && V.rearGrip ? V.rearGrip : V.grip)[f == null || f == 8 ? 0 : f + 1];
      if (vg != 1) grip *= vg;
      if (grip > 1) {
        // Extra grip is a fixed amount, sized at the wheel's resting load: it does not grow with load.
        // In a loop the tyres carry many times their resting load, and grip that scaled with it would spin
        // the car round at the first steering input. Suspension force is at +276. A surface's loadCap sizes it at that
        // many resting loads instead, so the outer tyres of a hard corner keep it all while a loop still caps it.
        const load = F[g + 69],
          rest = ((9.81 / F[(body + 344) >> 2]) / 4) * ((surface && surface.loadCap) || 1);
        if (load > rest) grip = 1 + ((grip - 1) * rest) / load;
      }
      if (surface && surface.bounce) plasticWheels++;
      if (surface && surface.loose) looseWheels++;
      if (c.bug > 0) grip *= BUG.grip;
      // Wet, iced and muddy tyres (TYRES): from the state they came in with, so it counts from the next frame.
      const tk = TYRES.factor(f, t, w >= 2);
      if (tk != 1) grip *= tk;
      if (ngK > 0) grip *= 1 - (1 - NOGRIP.grip) * ngK;
      // A slide being started (KICK): the rear tyres let go a little, back to full grip over the kick.
      // Only until the slide is there, so a slippery deck does not spin round.
      if (w >= 2 && c.kickLeft > 0 && (Math.abs(slip) * 180) / Math.PI < c.kickDeg) grip *= 1 - (1 - c.kickRear) * (c.kickLeft / c.kickFrames);
      if (f != null) tyreOn[f] += tk;
      if (f != null && w < 2) frontLoad[f] += F[g + 69];
      if (t.wet > 0 && TYRES.row(f).wetRoll) wetRoll += TYRES.row(f).wetRoll * t.wet;
      if (t.wet > 0 && TYRES.row(f).slick) (slideWheels += t.wet), slideOn++, (slideIce = TYRES.row(f).slick);
      normals.push(F[g], F[g + 1], F[g + 2]);
      points.push(F[g + 4], F[g + 5], F[g + 6]);
      // The drive the slide took off this wheel in the last step (SLIDE_DRIVE): engine force at +252, by the friction
      // slip (+228) that step used, before it is set for the next.
      if (c.gas && F[g + 63] > 0 && F[g + 69] > 0) {
        const e = F[g + 63] * 0.001,
          alone = Math.min(1, (F[g + 69] * 0.001 * F[g + 57]) / (0.5 * e)),
          sd = ngK > 0 ? Math.max(ngK * SLIDE_DRIVE.ice, slippery(SLIDE_DRIVE, f, t, looseSlide)) : slippery(SLIDE_DRIVE, f, t, looseSlide);
        // what the driven wheels would put down driving straight (SLIDE_TECH): their drive and grip limits added up, so
        // a slide's shift of load from one side to the other does not count
        straight += e;
        straightCap += F[g + 69] * 0.001 * F[g + 57];
        // No grip keeps all of the drive: the wheelspin the low grip gives costs nothing either (NOGRIP).
        const al = ngK > 0 ? alone + (1 - alone) * ngK : alone;
        if (sd > 0 && al > F[g + 70]) drive += e * (al - F[g + 70]) * sd;
      }
      speedKinds(f, t, speedK);
      if (neoGround(f, t)) neoWheels++;
      F[g + 57] = c.stockGrip * grip;
      if (TEST && TEST.trace) (c.probe.u[w] = f ?? TYRES.ROAD), (c.probe.grip[w] = +grip.toFixed(3));
      if (TEST && TEST.trace) (c.probe.load ??= [0, 0, 0, 0]), (c.probe.load[w] = Math.round(F[g + 69]));
      // On the ground the tyre is in the water when its contact is under the surface (shallow water's floor).
      TYRES.step(t, f, water != null && F[g + 5] < water.surface, heat, c.vehicle, 0.001);
      if (surface && surface.drag) {
        dragWheels++;
        drag = surface.drag;
      }
      if (surface && surface.expo) {
        expoWheels++;
        expo = surface.expo;
      }
      if (surface && surface.ice) {
        iceWheels++;
        ice = surface.ice;
      }
      // On ice and snow the launch push stands in for tyres that cannot grip, so a car whose tyres do (iceAssist < 1:
      // the Snow car's studs) does without it; with it the Snow car pulled away faster on snow than on the road.
      if (surface && surface.launch > 0 && !(V.iceAssist != 1 && (surface.ice || f == 7))) {
        launchWheels++;
        launch = surface.launch;
        launchUntil = surface.launchUntil;
      }
    }

    // Grass (SURFACES yawAcc): the tyres change the car's spin no faster than yawAcc rad/s per second, on two wheels or
    // more on such ground (their mean). Bullet's tyres either hold fully or slide at their limit, and on ground this
    // slippery they flipped between the two through every change of steering: the spin collapsed from 50 deg/s to
    // nothing in 50 ms, stalled, then jumped (tmphys grass slalom), where the stock car swings smoothly through.
    {
      let ya = 0,
        yw = 0;
      for (let u = 0; u < on.length; u++) if (on[u] && SURFACES[u].yawAcc) (ya += SURFACES[u].yawAcc * on[u]), (yw += on[u]);
      if (yw >= 2 && c.yawWas != null) {
        const lim = (ya / yw) * 0.001,
          yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
          d = yaw - c.yawWas;
        if (Math.abs(d) > lim) {
          const k = c.yawWas + Math.sign(d) * lim - yaw;
          F[av] += upx * k;
          F[av + 1] += upy * k;
          F[av + 2] += upz * k;
        }
      }
    }

    if (straight > 0) straight *= Math.min(1, straightCap / (0.5 * straight));
    // Countersteering on plastic: the car's spin is pulled towards the way it is going, so a slide can be caught instead
    // of spinning out (and the way it goes swings round to the nose: align, below).
    // The pull fades over `hold` frames past the countersteer, so catching a slide does not whip the car round the other way.
    if (ease > 0 && plasticWheels >= 2) {
      const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
        d = (SLIDE.maxRate * Math.tanh((SLIDE.catchRate * slip) / SLIDE.maxRate) - yaw) * SLIDE.pull * ease;
      F[av] += upx * d;
      F[av + 1] += upy * d;
      F[av + 2] += upz * d;
    }

    // Bugslides: landing, or crossing a sharp change of slope, while already sliding fast locks the car into a slide
    // that keeps its speed (gravity still counts) and turns less, until the slide straightens, the car leaves the
    // ground, or the gas is let go or the brake pressed.
    let kink = false;
    for (let i = 0; i < normals.length; i += 3)
      for (let j = i + 3; j < normals.length; j += 3)
        if (normals[i] * normals[j] + normals[i + 1] * normals[j + 1] + normals[i + 2] * normals[j + 2] < BUG.kink) kink = true;
    // A sliding car lands one or two wheels first, so the first touch after real airtime opens a short landing window.
    if (contacts >= 1 && c.air >= BUG.air) c.landing = BUG.window;
    else if (c.landing > 0) c.landing--;
    const spd = Math.hypot(F[v], F[v + 1], F[v + 2]);
    c.air = contacts == 0 ? c.air + 1 : 0;
    if (c.bug == 0 && c.gas && (contacts >= 2 && c.landing > 0 || contacts >= 3 && kink) && Math.abs(slip) >= BUG.minSlip && spd >= BUG.minSpeed) {
      c.bug = BUG.frames;
      c.bugV = spd;
      c.landing = 0;
    }
    if (c.bug > 0) {
      c.bug--;
      if (!c.gas || Math.abs(slip) < BUG.endSlip || c.air > BUG.air) c.bug = 0;
      else {
        c.bugV = Math.max(spd, c.bugV * BUG.keep - 0.00981 * (F[v + 1] / spd));
        if (spd < c.bugV) {
          const k = c.bugV / spd;
          F[v] *= k;
          F[v + 1] *= k;
          F[v + 2] *= k;
        }
      }
    }

    // Ice: the tyres alone can hardly turn the car, so steering turns it directly, and the slide straightens out slowly
    // by swinging the velocity round to the nose without losing its length.
    // Wet wood (TYRES slick) does the same its own way when the car is not on ice already: its steering help by the
    // tyres' wetness over the four wheels (iceWeight), so drying tyres ease out of it, and off the steering the nose
    // swings back onto the way the car goes.
    let iceWeight = 1,
      slick = null;
    // Wet wood's pull of the nose towards the way the car goes (rad/s, + left) for the slide past `cap` radians.
    const held = (S, slip, cap) => {
      const x = Math.sign(slip) * Math.max(0, Math.abs(slip) - cap);
      return S.selfMax * Math.tanh((S.self * x) / S.selfMax);
    };
    if (iceWheels < 2 && slideWheels > 0) {
      if (!ice) ice = slick = slideIce;
      iceWeight = slick ? Math.min(1, slideWheels / 4) ** slick.curve : Math.min(1, slideWheels / 2);
      // A sliding tyre puts next to no sideways force down (its skid cuts it), so the way the car goes swings round to
      // the nose only by `align`: on wet wood by every wheel on it however wet, or a lightly wet car slid on straight.
      iceWheels += slick ? slideOn : slideWheels;
    }
    // No grip: steering and slides as on ice (NOGRIP ice), by how much of it is left, wherever the car is not on ice.
    if (ngK > 0 && contacts >= 2 && !(ice && !slick && iceWheels >= 2)) {
      ice = NOGRIP.ice;
      slick = null;
      iceWeight = ngK;
      iceWheels = contacts;
    }
    // The brake on ice (and no grip), above minSpeed (units/s): steering into the turn with it, the spin's target grows
    // from ice.yaw to spin.yaw (rad/s) and its pull to spin.pull over `ramp` frames, and the path's swing back to the
    // nose (ice.align) loses up to spin.free of its strength, so a held brake and steer turns the car right round (a 360)
    // where gas and steer settle into a slide (about 36 degrees on platform ice); let go and it dies away over `fall`
    // frames. Countersteering with it, the nose comes back counter.yaw as fast and the path swings round to the nose
    // counter.align as fast, so the slide's line tightens.
    // A spin keeps going on the same steering past half a turn, where the car slides backwards and that steering reads as
    // countersteering (iceSide: the way it started). A spin only starts going forwards, so reversing on ice (the brake
    // held) steers as before.
    const iceBrake = !slick && (iceWheels >= 2 || iceWeight < 1) && !!c.ctl?.down && spd > ICE_BRAKE.minSpeed,
      spinning = iceBrake && steer != 0 && (c.iceSpin > 0 && steer == c.iceSide ? true : !counter && (c.iceSpin > 0 || fwd > 0));
    if (spinning && c.iceSpin == 0) c.iceSide = steer;
    c.iceSpin = spinning && steer == c.iceSide ? Math.min(1, c.iceSpin + 1 / ICE_BRAKE.ramp) : Math.max(0, c.iceSpin - 1 / ICE_BRAKE.fall);
    if (iceWheels >= 2 || iceWeight < 1) {
      // A car whose tyres hold on ice (the Snow car) gets only iceAssist of the steering and slide help; the spin still
      // dies away off the steering.
      const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
        help = V.iceAssist,
        sp = slick ? 0 : c.iceSpin,
        tight = iceBrake && counter && fwd > 0 && !(spinning && steer == c.iceSide),
        d0 =
          steer != 0
            ? (steer * (ice.yaw + (ICE_BRAKE.spin.yaw - ice.yaw) * sp) * (tight ? ICE_BRAKE.counter.yaw : 1) * Math.min(1, spd / 15) * (slick && !c.gas ? slick.lift : 1) - yaw) * (ice.pull + (ICE_BRAKE.spin.pull - ice.pull) * sp)
            : slick && Math.abs(slip) < 1.2 && spd > 3
              ? (held(slick, slip, 0) - yaw) * slick.selfPull
              : -yaw * ice.spin,
        // wet wood: a slide past what the tyres' wetness allows (slick angle x iceWeight^capCurve) is pulled back in, in
        // full whatever the wetness, so a less wet car slides less
        d = (help != 1 && steer != 0 ? d0 * help : d0) * iceWeight + (slick && steer != 0 ? held(slick, slip, slick.angle * iceWeight ** slick.capCurve) * slick.capPull : 0);
      F[av] += upx * d;
      F[av + 1] += upy * d;
      F[av + 2] += upz * d;
      const sn = Math.sin(Math.abs(slip)),
        turn = Math.sign(slip) * Math.min(Math.abs(slip), (help != 1 ? help : 1) * ice.align * (1 - ICE_BRAKE.spin.free * sp) * (tight ? ICE_BRAKE.counter.align : 1) * sn * 0.001 * (iceWheels / 4));
      if (spd > 1 && turn != 0 && Math.abs(slip) < 1.4) {
        turnVelocity(F, v, upx, upy, upz, turn);
        const keep = 1 - ice.loss * sn * sn * 0.001 * (iceWheels / 4);
        F[v] *= keep;
        F[v + 1] *= keep;
        F[v + 2] *= keep;
      }
      if (ice.stick) {
        // Into the ice along the wheels' contact normals.
        let nx = 0,
          ny = 0,
          nz = 0;
        for (let i = 0; i < normals.length; i += 3) {
          nx += normals[i];
          ny += normals[i + 1];
          nz += normals[i + 2];
        }
        const nl = Math.hypot(nx, ny, nz),
          k = (ice.stick * 0.001) / (nl || 1);
        F[v] -= nx * k;
        F[v + 1] -= ny * k;
        F[v + 2] -= nz * k;
        // Uphill along the wall: world up with the wall's normal taken out. Only on walls steeper than `from`.
        const ax = nx / (nl || 1),
          ay = ny / (nl || 1),
          az = nz / (nl || 1);
        // How fast the wall's facing turns under the wheels (rad/s, smoothed over about 20 ms), for followCurve: on a
        // straight it stays put, round a curve it turns at speed / radius.
        if (ice.follow && nl > 0 && ay < 0.9) {
          const hh = Math.atan2(ax, az);
          if (c.wallH != null) {
            const dh = hh - c.wallH;
            c.wallRate += (Math.abs(Math.atan2(Math.sin(dh), Math.cos(dh))) * 1000 - c.wallRate) * 0.05;
          }
          c.wallH = hh;
        } else (c.wallH = null), (c.wallRate *= 0.995);
        if (ice.follow && nl > 0 && ay < ice.from) {
          let wx = -ax * ay,
            wy = 1 - ay * ay,
            wz = -az * ay;
          const wl = Math.hypot(wx, wy, wz);
          wx /= wl;
          wy /= wl;
          wz /= wl;
          const up = F[v] * wx + F[v + 1] * wy + F[v + 2] * wz;
          if (up > 0) {
            // How near the top: by how steep the wall is, but no nearer than the highest wheel's height under the top
            // of the ice above it says (ICE_TOP). On the plain channel that never holds the car sooner than the
            // steepness does; a high wall stands straight up for 5 units over the lip, and by steepness alone it
            // would hold the car from its foot, so its upper part could never be reached.
            let near = 1 - ay / ice.from;
            let h = 0;
            for (let i = 3; i < points.length; i += 3) if (points[i + 1] > points[h + 1]) h = i;
            const ox = -normals[h],
              oz = -normals[h + 2],
              ol = Math.hypot(ox, oz);
            // A little way into the wall, behind the contact, the top is the first level face above.
            const top = ol > 0.05 ? iceTop(c.tops, points[h] + (ox / ol) * ICE_TOP.reach, points[h + 1] - ICE_TOP.below, points[h + 2] + (oz / ol) * ICE_TOP.reach, ox / ol, oz / ol) : null;
            if (top != null) near = Math.min(near, 1 - (top - points[h + 1] - ICE_TOP.hold) / ICE_TOP.band);
            // Aimed over the top (ice.aim): how far the nose points up the wall (degrees), aimSteer more while the
            // steering turns it further up (the side of the car that faces up the wall is the side it steers to).
            const aim = (Math.asin(Math.max(-1, Math.min(1, fx * wx + fy * wy + fz * wz))) * 180) / Math.PI + (ice.aim && steer * (lx * wx + ly * wy + lz * wz) > 0.5 ? ice.aimSteer : 0),
              aimGo = ice.aim ? smooth((aim - ice.aim[0]) / (ice.aim[1] - ice.aim[0])) : 0,
              // over the lip (ice.lip): the highest wheel hub (+36: its world height) over the top of the wall
              hubTop = Math.max(F[(wheels >> 2) + 36], F[((wheels + 284) >> 2) + 36], F[((wheels + 568) >> 2) + 36], F[((wheels + 852) >> 2) + 36]),
              lipGo = ice.lip && top != null ? smooth((hubTop - top - ice.lip[0]) / (ice.lip[1] - ice.lip[0])) : 0,
              letGo = 1 - (1 - aimGo) * (1 - lipGo),
              before = Math.hypot(F[v], F[v + 1], F[v + 2]),
              cap = (ice.followMax ?? 1e9) + (ice.followCurve ?? 0) * Math.hypot(F[v], F[v + 2]) * c.wallRate,
              d = near > 0 ? Math.min(up * Math.min(1, ice.follow * 0.001 * near * near), cap * 0.001 * near * near) * (1 - letGo) : 0;
            F[v] -= wx * d;
            F[v + 1] -= wy * d;
            F[v + 2] -= wz * d;
            const after = Math.hypot(F[v], F[v + 1], F[v + 2]);
            if (after > 1e-6) {
              const k2 = before / after;
              F[v] *= k2;
              F[v + 1] *= k2;
              F[v + 2] *= k2;
            }
          }
        }
      }
    }

    // Plastic launch: strongest from a standstill, gone by launchUntil (units per second). Measured on the real speed:
    // the game's own speed turns negative once a slide passes 90 degrees, which would switch the push on full.
    let launchA = 0; // the launch push, units/s^2 (SLIDE_TECH)
    if (c.gas && launchWheels > 0) {
      const now = spd,
        fade = 1 - now / launchUntil;
      if (fade > 0) {
        const dv = launch * fade * (launchWheels / 4) * 0.001;
        launchA = dv * 1000;
        F[v] += fx * dv;
        F[v + 1] += fy * dv;
        F[v + 2] += fz * dv;
      }
    }

    // The drive a slide took (SLIDE_DRIVE), back along the nose, less what the surfaces and the vehicle take of the
    // engine's gain (engineKeep), as they would have of it. Body inverse mass at +344.
    if (drive > 0) {
      const dv = drive * F[(body + 344) >> 2] * engineKeep(on, V, spd, looseWheels, contacts);
      F[v] += fx * dv;
      F[v + 1] += fy * dv;
      F[v + 2] += fz * dv;
    }
    // Wood: extra push that grows exponentially with speed while the gas is down.
    let expoA = 0; // units/s^2 (SLIDE_TECH)
    if (c.gas && expoWheels > 0) {
      const now = Math.abs(speed) / 3.6,
        fade = Math.min(1, Math.max(0, (expo.end - now) / (expo.end - expo.peak))),
        a = Math.min(expo.max, expo.push * (Math.exp(now / expo.scale) - 1)) * fade * (expoWheels / 4) * 0.001;
      F[v] += fx * a;
      F[v + 1] += fy * a;
      F[v + 2] += fz * a;
      expoA = a * 1000;
    }

    // Grip that grows with speed (SURFACES turn): the turn the front wheels ask for, forward speed x tan(steering) /
    // wheelbase, is made stronger by turning the whole car further. Only while the tyres hold (nothing left in a slide of
    // 20 degrees), less on wet, iced or muddy tyres (what their states leave of the grip there, over the wheels on the
    // surface), times the vehicle's own grip there, by the share of wheels on the surface.
    // The car turns about the ground under it (the wheels' mean contact normal), and only while it sits square on that
    // ground (turnLevel: in full within the first angle, in degrees, none past the second): with a wheel up on a kerb the
    // body is tipped against the deck, and turning about its own up would tip its speed up into the air.
    let gx = 0,
      gy = 0,
      gz = 0;
    for (let i = 0; i < normals.length; i += 3) {
      gx += normals[i];
      gy += normals[i + 1];
      gz += normals[i + 2];
    }
    const gl = Math.hypot(gx, gy, gz),
      square = gl > 0 ? (upx * gx + upy * gy + upz * gz) / gl : 0;
    for (let u = 0; u < on.length; u++) {
      if (!on[u] || c.bug > 0) continue;
      const T = SURFACES[u].turn;
      if (!T) continue;
      const Lv = SURFACES[u].turnLevel || TURN_LEVEL,
        ends = (turnCos[u] ??= [Math.cos((Lv[1] * Math.PI) / 180), Math.cos((Lv[0] * Math.PI) / 180)]),
        lo = ends[0],
        hi = ends[1],
        level = Math.max(0, Math.min(1, (square - lo) / (hi - lo)));
      if (level == 0) continue;
      const B = TURN_BUILD,
        r = c.gripRamp,
        start = B.slow + (B.tap - B.slow) * Math.max(0, Math.min(1, (spd - B.slowFrom) / (B.slowTo - B.slowFrom))),
        held = 1 - (1 - start) * (1 - r * r * (3 - 2 * r)),
        build = steer != 0 ? held : held + (1 - held) * smooth(c.gripIdle / B.settle);
      const k = lerpTable(steer == 0 && SURFACES[u].turnFree ? SURFACES[u].turnFree : T, spd);
      // steering at +232 (wheels 0 and 1, 284 bytes apart); the wheels' places in the car at +156, z (+164) along the nose
      const angle = (F[(wheels + 232) >> 2] + F[(wheels + 284 + 232) >> 2]) / 2,
        base = F[(wheels + 164) >> 2] - F[(wheels + 2 * 284 + 164) >> 2],
        hold = Math.max(0, 1 - Math.abs(slip) / 0.35),
        tyres = tyreOn[u] / on[u],
        // The extra turn is the front tyres' grip, so it needs them on the surface and carrying weight: all of it while
        // the two front wheels there carry a resting wheel's load between them (a third of what they carry at rest),
        // none with them off the ground. Going light over a crest or off the lip of a jump, with the rear wheels still
        // touching, the car used to keep turning the way it was going (17 deg/s at 150 km/h where the stock road's car
        // turns 2), which felt like steering in the air.
        light = Math.min(1, frontLoad[u] / ((9.81 / F[(body + 344) >> 2]) / 4)),
        a = ((fwd * Math.tan(angle)) / base) * k * build * hold * level * tyres * V.grip[u + 1] * (on[u] / 4) * light * (1 - ngK) * 0.001;
      // Not while the game's own steering countersteers a slide against the way the steering is held (its wheels point
      // the other way): the extra turn then turned the car out of its own slide, and a wet car slid on in a straight line.
      if (a != 0 && base > 0.5 && !(steer != 0 && angle * steer < 0)) turnCar(F, body, v, av, gx / gl, gy / gl, gz / gl, a);
    }
    // Penalty grass: the share of wheels on it, squared, so one or two wheels only drag a little and all four drag fully
    // (per second: 1 wheel about 7%, 2 about 24%, 3 about 46%, 4 about 67% of the speed).
    if (dragWheels > 0) {
      const k = 1 - drag * 0.001 * (dragWheels / 4) ** 2;
      F[v] *= k;
      F[v + 1] *= k;
      F[v + 2] *= k;
    }

    // The newer surfaces' rolling drag, and the speed a slide scrubs off (sin^2 of the slip: nothing driving straight),
    // each by its own share of the wheels.
    for (let u = 0; u < on.length; u++) {
      const n = on[u],
        S = SURFACES[u];
      if (!n || !(S.roll || S.slide)) continue;
      const sn = Math.sin(Math.min(Math.abs(slip), Math.PI / 2)),
        k = 1 - ((S.roll || 0) + (S.slide || 0) * sn * sn) * (n / 4) * 0.001;
      F[v] *= k;
      F[v + 1] *= k;
      F[v + 2] *= k;
    }
    // Wet tyres on dirt drive a mud road: a little more rolling drag (TYRES wetRoll), by the share of wheels.
    if (wetRoll > 0) {
      const k = 1 - (wetRoll / 4) * 0.001;
      F[v] *= k;
      F[v + 1] *= k;
      F[v + 2] *= k;
    }

    // Starting slides (KICK): a neoslide or a brake tap asked for by fxControls, and autoslides; then the kick itself.
    const kmh = spd * 3.6,
      fastKind = speedK[2] > speedK[1] ? SLIDE_TECH.speed.road : SLIDE_TECH.speed.low,
      best = lerpTable(fastKind.best, kmh), // the speedslide's best angle here (degrees), low or road kind
      // a speedslide-sized slide can start here: on low or road ground (more of it than ice) at its speed
      tapGround = contacts >= 2 && speedK[1] + speedK[2] > speedK[0] && kmh >= fastKind.kmh[1];
    {
      const K = KICK,
        start = (side, deg, P) => {
          c.kickLeft = c.kickFrames = P.frames;
          c.kickRear = P.rear;
          c.kickSide = side;
          c.kickDeg = deg;
          // the brake in the inputs was a tap: the speed it took comes back
          if (c.tapV > spd && spd > 1 && c.ctlFrames - c.tapAt < 400) {
            const m = Math.min(c.tapV / spd, 1.25);
            F[v] *= m;
            F[v + 1] *= m;
            F[v + 2] *= m;
          }
        };
      if (c.ctl && c.ctl.down && !c.downWas) (c.tapV = spd), (c.tapAt = c.ctlFrames);
      c.downWas = !!(c.ctl && c.ctl.down);
      c.canNeo = contacts >= 2 && neoWheels * 2 >= contacts && kmh >= K.neo.minKmh && c.bug == 0;
      c.canTap = tapGround && c.bug == 0;
      if (c.kickWant) {
        const w = c.kickWant;
        c.kickWant = null;
        if (w.neo && c.canNeo) start(w.side, K.neo.deg, K.neo), (c.neo = true);
        else if (!w.neo && c.canTap) start(w.side, best, K.s4d);
      }
      // Autoslide: above auto.kmh on flat ground, the steering held long enough (or a change of slope under the car).
      if (steer == 0 || steer != c.autoSide) c.autoSide = 0;
      if (steer != 0 && c.autoSide == 0 && c.kickLeft == 0 && tapGround && kmh >= K.auto.kmh[0] && contacts >= 3) {
        const A = K.auto,
          ms = A.ms[0] + (A.ms[1] - A.ms[0]) * Math.min(1, (kmh - A.kmh[0]) / (A.kmh[1] - A.kmh[0]));
        if (kink || (square > 0.9945 && c.steerHeld >= ms)) start(steer, best, A), (c.autoSide = steer);
      }
      // The nose turned towards the slip asked for (- for a slide to the left: the car goes right of its nose), at most
      // step radians a frame, about the ground under the car.
      const toward = (deg, side, gain, step) => {
        const want = (-side * deg * Math.PI) / 180,
          a = Math.max(-step, Math.min(step, (slip - want) * gain));
        if (gl > 0) turnBody(F, body, av, gx / gl, gy / gl, gz / gl, a);
      };
      // Test rigs only: {holdSlip: {from, to, deg, side}} holds the car in a slide of deg degrees from frame `from` (until `to`).
      if (TEST && TEST.holdSlip && c.tFrame >= TEST.holdSlip.from && !(c.tFrame >= TEST.holdSlip.to) && contacts >= 2) toward(TEST.holdSlip.deg, TEST.holdSlip.side, 0.2, 0.01);
      // the way the car goes (heading about world up) and how fast it turns (rad/s), for the kick's end
      const path = Math.atan2(F[v], F[v + 2]),
        pathRate = c.pathWas == null ? 0 : (((path - c.pathWas + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * 1000;
      c.pathWas = path;
      if (c.kickLeft > 0) {
        if (contacts >= 2) toward(c.kickDeg, c.kickSide, K.gain, K.step);
        // at its end the car spins as fast as its way turns, so the drift goes on from there instead of swinging wider
        if (--c.kickLeft == 0 && contacts >= 2 && Math.abs(upy) > 0.9) {
          const d = pathRate - (F[av] * upx + F[av + 1] * upy + F[av + 2] * upz);
          F[av] += upx * d;
          F[av + 1] += upy * d;
          F[av + 2] += upz * d;
        }
      }
    }

    // Speedslides and the neoslide drift's push (SLIDE_TECH), along the way the car is going.
    {
      const T = SLIDE_TECH,
        N = T.neo,
        S = T.speed,
        a = (Math.abs(slip) * 180) / Math.PI,
        was = c.slipWas ?? a;
      if (c.neo && contacts == 0) c.neo = false;
      else if (c.neo && c.kickLeft == 0 && (a < N.end[0] || a > N.end[1])) c.neo = false;
      c.slipWas = a;
      // how fast the slide grows (degrees/s), smoothed over about 50 ms: one frame's slip jitters with the contacts
      c.slipRate = (c.slipRate ?? 0) + ((a - was) * 1000 - (c.slipRate ?? 0)) * 0.02;
      if (c.gas && contacts > 0 && fwd > 0 && spd > 5 && (speedK[0] + speedK[1] + speedK[2] > 0 || c.neo)) {
        const trap = (x, w) => smooth((x - w[0]) / (w[1] - w[0])) * (1 - smooth((x - w[2]) / (w[3] - w[2]))),
          ramp = (x, w) => smooth((x - w[0]) / (w[1] - w[0])),
          yaw = Math.abs(F[av] * upx + F[av + 1] * upy + F[av + 2] * upz),
          calm = 1 - smooth(((Math.abs(c.slipRate) * Math.PI) / 180 - T.slipRate[0]) / (T.slipRate[1] - T.slipRate[0])),
          spin = 1 - smooth((yaw - S.yaw[0]) / (S.yaw[1] - S.yaw[0])),
          win = (B, n) => (n > 0 ? (n / 4) * trap(a / lerpTable(B.best, kmh), S.window) * ramp(kmh, B.kmh) : 0);
        // low and road kinds: in the window round the best angle, kept through a quick swing across straight (wiggle)
        let kw = win(S.low, speedK[1]) + win(S.road, speedK[2]);
        if (kw > 0) (c.ssKeep = kw), (c.ssGap = 0);
        else if (speedK[1] + speedK[2] > 0 && c.ssGap < S.hold && a < best * S.window[0]) (kw = c.ssKeep), c.ssGap++;
        else c.ssGap = S.hold;
        const ks = ((speedK[0] / 4) * trap(a, S.ice.slip) * ramp(kmh, S.ice.kmh) * calm + kw) * spin,
          kn = c.neo ? N.k * ramp(kmh, N.kmh) : 0,
          k = Math.max(ks, kn);
        if (k > 0) {
          // the straight-line acceleration here (units/s^2), and how fast the car is gaining speed this frame so far (the
          // game step and everything above), gravity along the way (G) taken out
          let roll = wetRoll / 4;
          for (let u = 0; u < on.length; u++) if (on[u] && SURFACES[u].roll) roll += (SURFACES[u].roll * on[u]) / 4;
          const sp = Math.hypot(F[v], F[v + 1], F[v + 2]),
            over = V.topSpeed && spd > V.topSpeed ? V.topDrag * (V.loose && contacts ? 1 - looseWheels / contacts : 1) * (spd - V.topSpeed) ** 2 : 0,
            net = straight * F[(body + 344) >> 2] * 1000 * engineKeep(on, V, spd, looseWheels, contacts) + launchA + expoA - (T.damp + roll) * spd - over,
            gain = c.last ? (sp - Math.hypot(c.last.vx, c.last.vy, c.last.vz)) * 1000 + (G * F[v + 1]) / spd : (1 + k) * net,
            push = Math.min(1, k / T.full) * Math.max(0, Math.min(T.cap, (1 + k) * Math.max(0, net) - gain));
          if (push > 0 && sp > 1) {
            const m = 1 + (push * 0.001) / sp;
            F[v] *= m;
            F[v + 1] *= m;
            F[v + 2] *= m;
          }
        }
      }
    }

    // Loose ground (dirt, grass, snow) lets the rear go. Steering into the slide catches it as on plastic: the yaw rate is
    // pulled towards catchRate x slip (SLIDE). Off the steering, and while catching (on plastic too),
    // the spin also dies away (settle: share of the yaw rate lost per frame, by the share of wheels), so a drift
    // straightens out when you let go or countersteer instead of spinning the car round.
    if (ease > 0 && looseWheels >= 2) {
      const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
        d = (SLIDE.maxRate * Math.tanh((SLIDE.catchRate * slip) / SLIDE.maxRate) - yaw) * SLIDE.pull * ease * (looseWheels / 4);
      F[av] += upx * d;
      F[av + 1] += upy * d;
      F[av + 2] += upz * d;
    }
    // Steering help (SURFACES steerHelp: [rate rad/s, pull per frame], by the share of wheels): while steering, the spin is
    // also pulled towards the steering's way at that rate. On grass both axles' tyres reach their limit together and
    // their pulls on the spin nearly cancel (front grip x its arm against the rear's), so on a change of steering the car
    // stalled at about 3 deg/s for 100 to 200 ms before it turned the new way (tmphys grass slalom).
    if (steer != 0 && contacts > 0 && spd > 5) {
      let d = 0;
      const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz;
      for (let u = 0; u < on.length; u++) if (on[u] && SURFACES[u].steerHelp) d += (steer * SURFACES[u].steerHelp[0] - yaw) * SURFACES[u].steerHelp[1] * (on[u] / 4);
      if (d) {
        F[av] += upx * d;
        F[av + 1] += upy * d;
        F[av + 2] += upz * d;
      }
    }
    // A surface's slide cap (SURFACES cap: {from, self, max, pull}, by the share of wheels): steering into the turn, a
    // slide past `from` radians is pulled back in (the spin eased off by max x tanh(self x the slide past it / max) x pull
    // rad/s a frame), so a held full lock settles into a slide instead of spinning round.
    if (steer != 0 && !counter && contacts > 0 && spd > SLIDE.minSpeed) {
      let d = 0;
      for (let u = 0; u < on.length; u++) {
        const C = on[u] && SURFACES[u].cap;
        if (!C) continue;
        const x = Math.sign(slip) * Math.max(0, Math.abs(slip) - C.from);
        d += C.max * Math.tanh((C.self * x) / C.max) * C.pull * (on[u] / 4);
      }
      if (d) {
        F[av] += upx * d;
        F[av + 1] += upy * d;
        F[av + 2] += upz * d;
      }
    }
    let settle = 0,
      align = 0;
    for (let u = 0; u < on.length; u++)
      if (on[u]) {
        settle += ((SURFACES[u].settle || 0) * on[u]) / 4;
        align += ((SURFACES[u].align || 0) * on[u]) / 4;
      }
    if (settle && (steer == 0 || counter)) {
      const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz;
      F[av] -= upx * yaw * settle;
      F[av + 1] -= upy * yaw * settle;
      F[av + 2] -= upz * yaw * settle;
    }
    // The same times: the way the car goes swings round to its nose at align x sin(slip) rad/s (by the share of wheels),
    // keeping its length, as on ice. Without it the tyres scrubbed the slide off as speed: let go of a 54 degree drift on
    // dirt at 91 km/h and the car came out of it at 19 (tmphys.mjs feel); with align 3 at 65 (countersteering: 72).
    if (align && (steer == 0 || counter) && spd > 1 && Math.abs(slip) < 1.4) {
      const turn = Math.sign(slip) * Math.min(Math.abs(slip), align * Math.sin(Math.abs(slip)) * 0.001);
      if (turn != 0) turnVelocity(F, v, upx, upy, upz, turn);
    }

    // What the engine and the brakes do this frame, as the change of speed along the nose since the last frame: the
    // surfaces' engine and brake shares and the vehicle's accel take part of it back (or add to it). A car whose tyres
    // grip a surface better (its grip multiplier there) loses that much less of it, and on loose ground a vehicle with
    // `loose` pulls with that factor instead of its accel (the Rally car is built for dirt and grass).
    if (c.last && contacts > 0) {
      const gain = fwd - (c.last.vx * fx + c.last.vy * fy + c.last.vz * fz);
      let cut = 0;
      if (c.gas && gain > 0 && gain < 0.05) {
        const keep = engineKeep(on, V, spd, looseWheels, contacts);
        if (keep != 1) cut = gain * (1 - keep);
      } else if (c.ctl && c.ctl.down && fwd > 0 && gain < 0 && gain > -0.2) {
        let back = 0;
        for (let u = 0; u < on.length; u++) {
          if (!on[u]) continue;
          const S = SURFACES[u];
          if (S.brake) back += (S.brake * on[u]) / 4 / V.grip[u + 1];
          if (S.studBrake && V.iceAssist != 1) back += (S.studBrake * on[u]) / 4;
        }
        if (back) cut = gain * back;
      }
      if (cut) {
        F[v] -= fx * cut;
        F[v + 1] -= fy * cut;
        F[v + 2] -= fz * cut;
      }
    }

    // The vehicle's top end: a drag that grows with the square of the speed over topSpeed (for a car with `loose`, only by
    // the share of its wheels on firm ground).
    const firm = V.loose && contacts ? 1 - looseWheels / contacts : 1;
    if (V.topSpeed && spd > V.topSpeed && firm > 0) {
      const k = 1 - Math.min(spd, V.topDrag * firm * (spd - V.topSpeed) ** 2 * 0.001) / spd;
      F[v] *= k;
      F[v + 1] *= k;
      F[v + 2] *= k;
    }
    // The vehicle's air control (see AIR): not while a reactor boost steers the car in the air itself.
    if (V.air > 1 && contacts == 0 && c.air > AIR.after && c.reactorLeft == 0 && c.ctl) {
      const pull = AIR.pull * (V.air - 1),
        yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
        dy = (steer * AIR.yaw - yaw) * pull;
      F[av] += upx * dy;
      F[av + 1] += upy * dy;
      F[av + 2] += upz * dy;
      // Nothing about the pitch: the brake in the air steadies these cars exactly as it does the stock car (the game's
      // own air brake). It used to lift the nose here on top of that, which tipped the car instead of steadying it.
    }

    // The alt cars' steadier flights (FLIGHT): pitch spin back inside +-pitchMax, roll spin towards none.
    if (V.flight && contacts == 0) {
      const pitch = F[av] * lx + F[av + 1] * ly + F[av + 2] * lz,
        roll = F[av] * fx + F[av + 1] * fy + F[av + 2] * fz,
        dp = (Math.max(-FLIGHT.pitchMax, Math.min(FLIGHT.pitchMax, pitch)) - pitch) * FLIGHT.pull,
        dr = -roll * FLIGHT.roll;
      F[av] += lx * dp + fx * dr;
      F[av + 1] += ly * dp + fy * dr;
      F[av + 2] += lz * dp + fz * dr;
    }

    // Water (see WATER).
    const W = water ? (water.type == 'Water' ? WATER.deep : WATER.shallow) : null,
      under = y - WATER.under,
      k = W ? Math.min(1, Math.max(0, (water.surface - under) / W.depth)) : 0;
    if (c.waterGuard > 0) c.waterGuard--;
    if (water && water.type == 'Water') {
      const B = WATER.bounce,
        along = Math.hypot(F[v], F[v + 2]),
        fall = -F[v + 1];
      // Skipping off the surface: only on the way down, from above it, fast, flat and upright.
      if (c.overWater && under <= water.surface && fall > 0 && c.waterGuard == 0 && along >= B.minSpeed && fall <= B.maxSlope * along && upy >= B.upright) {
        F[v + 1] = Math.max(B.rebound * fall, B.minUp);
        F[v] *= B.keep;
        F[v + 2] *= B.keep;
        // Keep the spin about the car's up axis (its heading), calm pitch and roll.
        const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz;
        for (let a = 0; a < 3; a++) F[av + a] = (F[av + a] - [upx, upy, upz][a] * yaw) * B.calm + [upx, upy, upz][a] * yaw;
        c.waterGuard = B.guard;
        c.skim = B.contact;
      }
      // Steering while a bounce still has the car on the water.
      if (c.skim > 0) {
        if (under > water.surface + B.touch) c.skim = 0;
        else {
          c.skim--;
          if (steer != 0) turnCar(F, body, v, av, 0, 1, 0, steer * B.steer * 0.001);
        }
      }
      c.overWater = under > water.surface;
    } else (c.overWater = true), (c.skim = 0);
    if (k > 0) {
      // Drag along the way the car is going, growing with speed.
      const sp = Math.hypot(F[v], F[v + 1], F[v + 2]);
      if (sp > 0.01) {
        const d = Math.min(sp, k * (W.lin * sp + W.quad * sp * sp) * 0.001) / sp;
        F[v] -= F[v] * d;
        F[v + 1] -= F[v + 1] * d;
        F[v + 2] -= F[v + 2] * d;
      }
      // A softer engine: take back part of what the car gained along its nose this frame while on the gas.
      if (c.gas && c.last && contacts > 0) {
        const gain = fwd - (c.last.vx * fx + c.last.vy * fy + c.last.vz * fz);
        if (gain > 0 && gain < 0.05) {
          const cut = gain * W.engine * k;
          F[v] -= fx * cut;
          F[v + 1] -= fy * cut;
          F[v + 2] -= fz * cut;
        }
      }
      if (W.lift) F[v + 1] = F[v + 1] * (1 - W.sink * k * 0.001) + W.lift * k * 0.001;
      if (W.right && upy < 0.95) {
        // Turn back towards upright about the axis between the car's up and the world's.
        const ax = -upz,
          az = upx,
          n = Math.hypot(ax, az) || 1,
          t = W.right * k * 0.001;
        F[av] += (ax / n) * t;
        F[av + 2] += (az / n) * t;
      }
    }

    // Magnet road (MAGNET): the pull towards the face under the car in place of gravity.
    c.magK = 0;
    if (c.mags.tris.length) {
      const m = magnetNear(c.mags, x, y, z, upx, upy, upz);
      if (m) {
        const k = 1 - smooth((m[0] - MAGNET.full) / (MAGNET.reach - MAGNET.full)),
          a = G * k * 0.001;
        c.magK = k;
        F[v] -= m[1] * a * MAGNET.pull;
        F[v + 1] += a - m[2] * a * MAGNET.pull;
        F[v + 2] -= m[3] * a * MAGNET.pull;
        const hold = MAGNET.hold * k * (contacts == 0 ? 1 : contacts < 4 ? 0.25 : 0);
        if (hold > 0) {
          // about car up x normal, by the angle between them; the spin about the normal is the car's own
          const ax = upy * m[3] - upz * m[2],
            ay = upz * m[1] - upx * m[3],
            az = upx * m[2] - upy * m[1],
            sn = Math.hypot(ax, ay, az),
            g = sn > 1e-6 ? (Math.atan2(sn, upx * m[1] + upy * m[2] + upz * m[3]) * MAGNET.level) / sn : 0,
            sp = F[av] * m[1] + F[av + 1] * m[2] + F[av + 2] * m[3];
          F[av] += (ax * g - (F[av] - m[1] * sp)) * hold;
          F[av + 1] += (ay * g - (F[av + 1] - m[2] * sp)) * hold;
          F[av + 2] += (az * g - (F[av + 2] - m[3] * sp)) * hold;
        }
      }
    }

    // Reactor boost (REACTOR): on the gas, an up boost pushes the car up in the air, a down boost presses it into the
    // ground or down through the air (at once, so it holds the car over a crest); in the air the jets also push along
    // the nose and steering turns it (REACTOR_AIR).
    if (c.reactorLeft > 0) {
      c.reactorLeft--;
      const R = c.reactor,
        A = REACTOR_AIR,
        // the last stretch dies away with the jets: 0 on the boost's last frame
        fade = Math.min(1, c.reactorLeft / R.fade),
        // the pushes in the air come in a moment after the wheels leave the ground
        aired = contacts == 0 ? smooth((c.air - A.from) / (A.full - A.from)) * fade : 0;
      if (c.gas) {
        if (R.dir > 0) F[v + 1] += R.lift * aired * 0.001;
        else {
          let nx = 0,
            ny = 0,
            nz = 0;
          for (let i = 0; i < normals.length; i += 3) {
            nx += normals[i];
            ny += normals[i + 1];
            nz += normals[i + 2];
          }
          const nl = Math.hypot(nx, ny, nz),
            k = R.press * fade * 0.001;
          if (contacts > 0 && nl > 0) {
            F[v] -= (nx / nl) * k;
            F[v + 1] -= (ny / nl) * k;
            F[v + 2] -= (nz / nl) * k;
          } else F[v + 1] -= k;
        }
        if (aired > 0) {
          const k = A.thrust[R.level - 1] * aired * 0.001;
          F[v] += fx * k;
          F[v + 1] += fy * k;
          F[v + 2] += fz * k;
        }
        // up boost: the nose drops less (only the spin that is dropping it, about the car's own pitch axis)
        if (R.dir > 0 && A.nose && aired > 0) {
          const drop = F[av + 2] * fx - F[av] * fz;
          if (drop < 0) {
            const p = (F[av] * lx + F[av + 1] * ly + F[av + 2] * lz) * A.nose * aired;
            F[av] -= lx * p;
            F[av + 1] -= ly * p;
            F[av + 2] -= lz * p;
          }
        }
      }
      // turning in the air: only the spin about the car's own up
      if (contacts == 0 && c.air > AIR.after) {
        const yaw = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz,
          dy = (steer * A.yaw - yaw) * A.pull * fade;
        F[av] += upx * dy;
        F[av + 1] += upy * dy;
        F[av + 2] += upz * dy;
      }
    }

    // Plastic bounce: a hit on the side or roof of the car throws it back off the plastic, the way it came.
    // A real collision takes several frames, so the velocity change is added up over the whole hit and judged at its end.
    // It counts when it stopped a good share of the speed the car hit the surface with.
    const vx = F[v],
      vy = F[v + 1],
      vz = F[v + 2],
      last = c.last,
      w = (body + 328) >> 2,
      // The plastic surface normal behind a hit (h: summed velocity change), if the hit was on the car's body (nose, tail,
      // sides or roof: anything but the wheels).
      normalOf = (h) => {
        const m = Math.sqrt(h.sx * h.sx + h.sy * h.sy + h.sz * h.sz);
        if (m < 1e-6 || !c.walls.tris.length) return null;
        return plasticNormal(c.walls, x, y, z, h.sx / m, h.sy / m, h.sz / m, upx, upy, upz);
      };
    if (c.bounceWait > 0) c.bounceWait--;
    // Back on three or four wheels: the next bounce is a fresh one.
    if (c.chainLeft > 0) c.chainLeft = contacts >= 3 ? 0 : c.chainLeft - 1;
    if (c.steady > 0) {
      c.steady--;
      F[w] *= BOUNCE.calm;
      F[w + 1] *= BOUNCE.calm;
      F[w + 2] *= BOUNCE.calm;
    }
    if (last && !c.justReset && Math.abs(x - last.x) + Math.abs(y - last.y) + Math.abs(z - last.z) < 5) {
      const dx = vx - last.vx,
        dy = vy - last.vy,
        dz = vz - last.vz,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz),
        H = c.hit;
      if (d > BOUNCE.hit && (!H || H.frames < BOUNCE.window)) {
        if (!H) c.hit = { sx: dx, sy: dy, sz: dz, vx: last.vx, vy: last.vy, vz: last.vz, frames: 1, quiet: 0 };
        else {
          H.sx += dx;
          H.sy += dy;
          H.sz += dz;
          H.frames++;
          H.quiet = 0;
        }
        // Mid-hit on plastic: hold the spin down now, before the contact has had time to tumble the car.
        const n = c.bounceWait == 0 ? normalOf(c.hit) : null;
        if (n) {
          F[w] *= BOUNCE.grip;
          F[w + 1] *= BOUNCE.grip;
          F[w + 2] *= BOUNCE.grip;
        }
      } else if (H && d <= BOUNCE.hit && H.quiet < BOUNCE.gap && H.frames < BOUNCE.window) {
        // a quiet frame inside the hit: it may touch again
        H.sx += dx;
        H.sy += dy;
        H.sz += dz;
        H.quiet++;
      } else if (H) {
        c.hit = null;
        const n = c.bounceWait == 0 ? normalOf(H) : null;
        if (TEST && TEST.bounceTrace) {
          const r2 = (q) => +q.toFixed(2),
            hitIn = n ? -(H.vx * n[0] + H.vy * n[1] + H.vz * n[2]) : null,
            stopped = n ? H.sx * n[0] + H.sy * n[1] + H.sz * n[2] : null;
          postMessage({ tmProbe: { fr: s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16), carId, bounce: { frames: H.frames, sum: [H.sx, H.sy, H.sz].map(r2), vin: [H.vx, H.vy, H.vz].map(r2), n: n && n.map(r2), wait: c.bounceWait, hitIn: hitIn && r2(hitIn), stopped: stopped && r2(stopped), fired: !!n && hitIn > BOUNCE.minInto && stopped > BOUNCE.share * hitIn } } });
        }
        if (n) {
          const [ax, ay, az] = n,
            hitIn = -(H.vx * ax + H.vy * ay + H.vz * az),
            stopped = H.sx * ax + H.sy * ay + H.sz * az;
          if (hitIn > BOUNCE.minInto && stopped > BOUNCE.share * hitIn) {
            // Mirror the velocity the car hit with, like light off a mirror: the part along the surface is kept whole,
            // the part into it comes back out at restitution plus pop. A glancing hit leaves a little faster, nearly
            // the way it was going; a head-on hit sends the car straight back; a roof hit sends it up.
            c.chainLevel = c.chainLeft > 0 ? c.chainLevel * BOUNCE.fade : 1;
            c.chainLeft = BOUNCE.chain;
            const out = (hitIn * BOUNCE.restitution + BOUNCE.pop) * c.chainLevel;
            F[v] = H.vx + ax * (hitIn + out);
            F[v + 1] = H.vy + ay * (hitIn + out);
            F[v + 2] = H.vz + az * (hitIn + out);
            F[w] = F[w + 1] = F[w + 2] = 0;
            c.steady = BOUNCE.steady;
            c.bounceWait = BOUNCE.cooldown;
          }
        }
      }
    }
    c.justReset = false;

    if (c.noGripLeft > 0) c.noGripLeft--;
    if (c.boostLeft > 0) {
      c.boostLeft--;
      const dv = c.boost.accel * 2 * (c.boostLeft / c.boost.frames) * 0.001;
      F[v] += fx * dv;
      F[v + 1] += fy * dv;
      F[v + 2] += fz * dv;
    }
    if (plate && contacts > 0) {
      const dv = plate.push * 0.001;
      F[v] += fx * dv;
      F[v + 1] += fy * dv;
      F[v + 2] += fz * dv;
    }
    // Test rigs only: {launch: {at, v, yaw, roll, lift, vy}} (or a list of them) sets the car going at frame `at`: v units/s
    // along its nose, turned yaw radians left, rolled roll radians about its nose, lifted `lift` units, plus vy units/s up,
    // no spin; {at, spin: [x, y, z]} only sets its spin (rad/s, world axes).
    if (TEST && TEST.launch) for (const Lc of [].concat(TEST.launch)) if ((s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16)) == Lc.at) {
      if (Lc.spin) {
        [F[av], F[av + 1], F[av + 2]] = Lc.spin;
        continue;
      }
      F[v] = fx * Lc.v;
      F[v + 1] = fy * Lc.v;
      F[v + 2] = fz * Lc.v;
      F[av] = F[av + 1] = F[av + 2] = 0;
      if (Lc.yaw) turnCar(F, body, v, av, upx, upy, upz, Lc.yaw);
      if (Lc.roll) {
        const n = Math.hypot(F[v], F[v + 1], F[v + 2]) || 1;
        turnBody(F, body, av, F[v] / n, F[v + 1] / n, F[v + 2] / n, Lc.roll);
      }
      if (Lc.lift) for (const o of [(body + 52) >> 2, (body + 116) >> 2]) F[o + 1] += Lc.lift;
      F[v + 1] += Lc.vy || 0;
      c.hit = null;
    }
    c.last = { x, y, z, vx: F[v], vy: F[v + 1], vz: F[v + 2] };
    c.yawWas = F[av] * upx + F[av + 1] * upy + F[av + 2] * upz; // the spin about the car's up, for yawAcc
    if (TEST && TEST.trace) {
      const fr = s.getUint8(4) | (s.getUint8(5) << 8) | (s.getUint8(6) << 16);
      // per wheel; full: the exact values too (to compare against the page's own)
      const r3 = (q) => +q.toFixed(3);
      if (fr % TEST.trace == 0) postMessage({ tmProbe: { fr, carId, vehicle: c.vehicle, reactor: c.reactorLeft > 0 ? Object.keys(REACTOR).find((k) => REACTOR[k] === c.reactor) : null, reactorLeft: c.reactorLeft, wallRate: r3(c.wallRate), mag: r3(c.magK), gas: c.gas, neo: c.neo, kick: c.kickLeft, kickDeg: r3(c.kickDeg), ssGap: c.ssGap, canTap: c.canTap, held: c.steerHeld, wet: c.tyres.map((t) => r3(t.wet)), ice: c.tyres.map((t) => r3(t.ice)), mud: c.tyres.map((t) => r3(t.mud)), u: c.probe ? [...c.probe.u] : null, grip: c.probe ? [...c.probe.grip] : null, load: c.probe && c.probe.load ? [...c.probe.load] : null, ...(TEST.full ? { tyres: c.tyres.map((t) => [t.wet, t.ice, t.mud]) } : {}) } });
    }
  }

  // ---- PolyTrackBE1 track code ------------------------------------------------------------------------------------
  // Same layering as PolyTrack2: zlib + base62 twice. See docs/TRACK_CODE_FORMAT.md.
  const SAVE_PREFIX = '~BE1',
    EXPORT_PREFIX = 'PolyTrackBE1',
    HALF_STEPS = 64, // a flag in the byte widths' spare bits
    NIGHT = 128; // the other spare bit: the track is drawn at night (left out of the track's id)

  function decodeBody(t, start, ctx) {
    let n = start;
    if (t.length - n < 2) return null;
    const env = t[n++];
    if (!(env in ctx.environments)) return null;
    const sun = t[n++];
    if (!Number.isSafeInteger(sun) || sun < 0 || sun >= 180) return null;
    if (t.length - n < 15) return null;
    const i32 = () => {
      const v = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);
      n += 4;
      return v;
    };
    const minX = i32(),
      minY = i32(),
      minZ = i32(),
      sizes = t[n++],
      sx = sizes & 3,
      sy = (sizes >> 2) & 3,
      sz = (sizes >> 4) & 3,
      // HALF_STEPS: every position is in half steps (a track with parts on the fine grid).
      half = sizes & HALF_STEPS ? 2 : 1;
    if (sx < 1 || sy < 1 || sz < 1) return null;
    n += 2; // catalogue version: informational, unknown part ids are what actually reject a code
    const track = ctx.create(env, sun, (sizes & NIGHT) != 0);
    const uint = (w) => {
      let v = 0;
      for (let k = 0; k < w; k++) v |= t[n + k] << (8 * k);
      n += w;
      return v;
    };
    while (n < t.length) {
      if (t.length - n < 6) return null;
      const id = t[n] | (t[n + 1] << 8);
      n += 2;
      if (!(id in ctx.partIds)) return null;
      const count = i32();
      for (let k = 0; k < count; k++) {
        if (t.length - n < sx + sy + sz + 2) return null;
        const x = (uint(sx) + minX) / half,
          y = (uint(sy) + minY) / half,
          z = (uint(sz) + minZ) / half,
          b = t[n++],
          rot = (b & 3) + (b & HALF_TURN ? 0.5 : 0),
          axis = (b >> 2) & 7;
        if (!(axis in ctx.axes)) return null;
        const color = t[n++];
        if (!(color in ctx.colors) && !isCpColor(color)) return null;
        let cp = null;
        if (ctx.checkpointIds.includes(id)) {
          if (t.length - n < 2) return null;
          cp = uint(2);
        }
        let so = null;
        if (ctx.startIds.includes(id)) {
          if (t.length - n < 4) return null;
          so = i32();
        }
        track.addPart(x, y, z, id, rot, axis, color, cp, so);
        if (b & ROYALE_SPAWN && cp != null) (track.__beSpawns ??= new Set()).add(spawnKey(x, y, z));
      }
    }
    return track;
  }

  function unpack(str, ctx) {
    const a = ctx.fromBase62(str);
    if (a == null) return null;
    const i1 = new ctx.pako.Inflate({ to: 'string' });
    if ((i1.push(a, true), i1.err)) return null;
    if (typeof i1.result != 'string') return null;
    const b = ctx.fromBase62(i1.result);
    if (b == null) return null;
    const i2 = new ctx.pako.Inflate();
    if ((i2.push(b, true), i2.err)) return null;
    return i2.result instanceof Uint8Array ? i2.result : null;
  }

  function fromSave(str, ctx) {
    if (!str.startsWith(SAVE_PREFIX)) return null;
    const bytes = unpack(str.slice(SAVE_PREFIX.length), ctx);
    return bytes && decodeBody(bytes, 0, ctx);
  }

  function fromExport(str, ctx) {
    if (!str.startsWith(EXPORT_PREFIX)) return null;
    const c = unpack(str.slice(EXPORT_PREFIX.length), ctx);
    if (!c) return null;
    let h = 0;
    if (c.length < 2) return null;
    const nameLen = c[h++],
      name = new TextDecoder('utf-8').decode(c.subarray(h, h + nameLen));
    h += nameLen;
    const authorLen = c[h++];
    const author = authorLen > 0 ? new TextDecoder('utf-8').decode(c.subarray(h, h + authorLen)) : null;
    h += authorLen;
    let lastModified = null;
    const hasDate = c[h++];
    if (hasDate == 1) {
      lastModified = new Date(1000 * (c[h] | (c[h + 1] << 8) | (c[h + 2] << 16) | (c[h + 3] << 24)));
      h += 4;
    } else if (hasDate != 0) return null;
    const track = decodeBody(c, h, ctx);
    return track ? { trackMetadata: { name, author, lastModified }, trackData: track } : null;
  }

  // Tracks with new blocks have ids Kodub's servers can never verify, so they never get uploaded there.
  const extTrackIds = new Set();

  return {
    data: D,
    version: D.version,
    isTM,
    addEnum,
    stockIds,
    parts: D.parts,
    byId,
    load,
    useBlocks,
    hasBlocks,
    blocksParts: () => (have ? [...have] : null),
    rangesOf,
    blocksUrl,
    shareBlocks,
    renderArrays,
    hasTufts,
    hasWater,
    waterLow,
    prepareCar,
    physicsId,
    proxyConfigs,
    zones,
    fxZones: zones,
    // Grass tufts drawn apart from the parts' meshes (renderArrays' noTufts).
    tufts: tuftDraw,
    surfaceIndex,
    zoneList, // the effect boxes near a point, for the HUD's step
    surfaceAt,
    fxControls,
    fxStep,
    fxSkip,
    fxSave,
    fxLoad,
    fxRecord,
    cpCapture,
    cpSpawn,
    cpHold,
    surfaces: SURFACES,
    // For the page: the cars (VEHICLES[name].look has the hints for drawing them), which gate gives which car, and the
    // tyre model itself (TYRES: the page steps its tyres with the same code). The page works out the car the same way: a
    // Car* zone entered switches it, a checkpoint keeps it for respawns, a respawn or the respawn key goes back to it, a
    // new car (start over) is the Stadium car.
    VEHICLES,
    vehicleGates: GATES,
    // The reactor boosts (the page's HUD and wheel jets work out the same effect from the car's states with reactorPick).
    REACTOR,
    REACTOR_TIME,
    REACTOR_PLATES,
    reactorPick,
    NOGRIP,
    FX_BOX,
    fxTouch,
    bumperTouch,
    WATER,
    ICING,
    TYRES,
    fromSave,
    fromExport,
    SAVE_PREFIX,
    EXPORT_PREFIX,
    HALF_STEPS,
    // 45 degree turns (rotation 0.5, 1.5, 2.5, 3.5): see rotM
    HALF_TURN,
    isHalf,
    floorSpots,
    nextTurn,
    turnPart,
    halfTurns,
    ROYALE_SPAWN,
    CP_COLORS,
    isCpColor,
    cpSlots,
    cpView,
    cpSlot,
    cpBanner,
    cpGround,
    cpPair,
    cpHas,
    cpTouched,
    cpHidden,
    cpName: (c) => CP_COLORS[cpBanner(c) - CP_FIRST]?.name ?? null,
    spawnKey,
    spawnsOf,
    setSpawns,
    spawnBit,
    rotM,
    quat,
    turnTiles,
    stockShape,
    FAR_CHECKPOINT,
    zoneHas,
    fineOk,
    joinInfo,
    joinTouch,
    joinGroup,
    joinOrder,
    joinLabels,
    cellsOf,
    halfSteps,
    tileCells,
    tileKeys,
    tileInBox,
    partInBox,
    shapeTris: selTris,
    extTrackIds,
    palette: (p) => D.palettes[p.f],
    ranges: (p) => p.c,
    // A new block's collision triangles in its own frame, 9 floats each, or null while its bytes are not here. Not So
    // Weekly Shorts' Build Off (nsws_cup.js) reads where a road piece ends from them.
    physicsTris: (id) => {
      const p = byId.get(id);
      if (!p || !hasBlocks([id])) return null;
      const out = [];
      for (const m of physicsMeshes(p)) {
        const P = positions(m),
          I = indices(m);
        for (let i = 0; i < I.length; i++) out.push(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]);
      }
      return new Float32Array(out);
    },
  };
})();
