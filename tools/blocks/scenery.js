// Scenery: rocks, trees, bushes, cacti, palms, cabins, fences, lamps, flags, stands and a few landmarks, for the editor's
// Scenery category and for Auto deco (tm_autodeco.js), which places them round a track instead of building them out of
// stock blocks. Every shape is generated here, faceted like the game's own models.
//
// They collide like any other block: the car hits the trunk, the rock, the wall. The collision mesh is the drawn one.
// Tall grass is the exception: its blades (SceneGrass, used nowhere else) are in build.js NO_PHYSICS, so a car drives
// through it, and a block with nothing solid adds nothing to the physics at all.
//
// Colours: faces that look up take the plain material (Leaf, Needle, RockTop, Grass...), the rest its B shade. The
// Scenery palette (build.js) recolours them by slot, like the game's own blocks: summer as written, winter snows on the
// faces that look up, desert dries them, and each custom slot paints every block's main part (its leaves, rock, roof,
// cloth, seats, pole or planks) that colour. The trunk, plaster, windows and the ground under a tree keep theirs.
const G = require('./geom');
const { Mesh, add, sub, mul, dot, cross, norm, TAU } = G;

// The same numbers on every build.
function rng(seed) {
  let a = seed >>> 0 || 1;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  return r;
}

// ---- convex hulls -------------------------------------------------------------------------------------------------
// Faces of the convex hull of pts (outward), as index triples. Incremental; fine for the few dozen points used here.
function hull(pts) {
  const n = pts.length;
  const normal = (a, b, c) => cross(sub(pts[b], pts[a]), sub(pts[c], pts[a]));
  // A starting tetrahedron from points far apart.
  let i0 = 0,
    i1 = 0;
  for (let i = 1; i < n; i++) if (pts[i][0] < pts[i0][0]) i0 = i;
  for (let i = 1; i < n; i++) if (G.len(sub(pts[i], pts[i0])) > G.len(sub(pts[i1], pts[i0]))) i1 = i;
  let i2 = -1,
    best = 0;
  for (let i = 0; i < n; i++) {
    const a = G.len(cross(sub(pts[i1], pts[i0]), sub(pts[i], pts[i0])));
    if (a > best) (best = a), (i2 = i);
  }
  let i3 = -1;
  best = 0;
  const n0 = normal(i0, i1, i2);
  for (let i = 0; i < n; i++) {
    const d = Math.abs(dot(n0, sub(pts[i], pts[i0])));
    if (d > best) (best = d), (i3 = i);
  }
  if (i2 < 0 || i3 < 0) throw new Error('flat hull');
  const centre = mul(add(add(pts[i0], pts[i1]), add(pts[i2], pts[i3])), 0.25);
  let faces = [];
  const addFace = (a, b, c) => {
    if (dot(normal(a, b, c), sub(pts[a], centre)) < 0) [b, c] = [c, b];
    faces.push([a, b, c]);
  };
  addFace(i0, i1, i2);
  addFace(i0, i1, i3);
  addFace(i0, i2, i3);
  addFace(i1, i2, i3);
  const used = new Set([i0, i1, i2, i3]);
  for (let p = 0; p < n; p++) {
    if (used.has(p)) continue;
    const vis = faces.map((f) => dot(normal(...f), sub(pts[p], pts[f[0]])) > 1e-7 * (1 + G.len(normal(...f))));
    if (!vis.some(Boolean)) continue;
    const edges = new Map();
    faces.forEach((f, k) => {
      if (!vis[k]) return;
      for (let e = 0; e < 3; e++) {
        const a = f[e],
          b = f[(e + 1) % 3];
        const back = b + ',' + a;
        if (edges.has(back)) edges.delete(back);
        else edges.set(a + ',' + b, [a, b]);
      }
    });
    faces = faces.filter((_, k) => !vis[k]);
    for (const [a, b] of edges.values()) faces.push([a, b, p]);
  }
  return faces;
}

// Puts a hull of pts into m; mat(normal, centre) picks each face's material.
function hullInto(m, pts, mat) {
  const c = mul(pts.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / pts.length);
  for (const [a, b, d] of hull(pts)) {
    const A = pts[a],
      B = pts[b],
      D = pts[d];
    const nr = norm(cross(sub(B, A), sub(D, A)));
    const fc = mul(add(add(A, B), D), 1 / 3);
    const want = dot(nr, sub(fc, c)) >= 0 ? nr : mul(nr, -1);
    m.triFacing(mat(want, fc), A, B, D, want);
  }
}
// Points on a lumpy ellipsoid round c (radii r), the lumps from r(). y below floor is pressed flat onto it.
function blobPts(r, c, rad, { n = 24, lump = 0.18, floor = null } = {}) {
  const out = [];
  const g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n,
      s = Math.sqrt(1 - y * y),
      a = i * g + r() * 0.6;
    const k = 1 + lump * (r() * 2 - 1);
    const p = [c[0] + Math.cos(a) * s * rad[0] * k, c[1] + y * rad[1] * k, c[2] + Math.sin(a) * s * rad[2] * k];
    if (floor != null && p[1] < floor) p[1] = floor;
    out.push(p);
  }
  return out;
}
// Up-facing faces one material, the rest another.
const byUp = (top, side, k = 0.55) => (nr) => (nr[1] > k ? top : side);

// ---- tubes --------------------------------------------------------------------------------------------------------
// A tube through points P with radii R, n sides, closed at both ends (the foot cap is left off when it sits on the
// ground or inside something).
function tube(m, mat, P, R, n = 7, { capTop = true, capFoot = false, topMat = mat } = {}) {
  let up = [0, 0, 1];
  const rings = [];
  for (let k = 0; k < P.length; k++) {
    const t = norm(sub(P[Math.min(P.length - 1, k + 1)], P[Math.max(0, k - 1)]));
    let u = sub(up, mul(t, dot(up, t)));
    if (G.len(u) < 1e-4) u = Math.abs(t[0]) < 0.9 ? cross(t, [1, 0, 0]) : cross(t, [0, 1, 0]);
    u = norm(u);
    up = u;
    const v = cross(t, u);
    // Never below the part's own layer (a leaning trunk's foot ring tilts).
    rings.push([...Array(n)].map((_, i) => {
      const q = add(P[k], add(mul(u, Math.cos((i / n) * TAU) * R[k]), mul(v, Math.sin((i / n) * TAU) * R[k])));
      return [q[0], Math.max(0, q[1]), q[2]];
    }));
  }
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < n; i++) {
      const a = rings[k][i],
        b = rings[k][(i + 1) % n],
        c = rings[k + 1][(i + 1) % n],
        d = rings[k + 1][i];
      const mid = mul(add(add(a, b), add(c, d)), 0.25);
      const cen = mul(add(P[k], P[k + 1]), 0.5);
      m.quadFacing(mat, a, b, c, d, sub(mid, cen));
    }
  const cap = (k, dir, mt) => {
    for (let i = 0; i < n; i++) m.triFacing(mt, P[k], rings[k][i], rings[k][(i + 1) % n], dir);
  };
  if (capTop) cap(P.length - 1, sub(P[P.length - 1], P[P.length - 2]), topMat);
  if (capFoot) cap(0, sub(P[0], P[1]), topMat);
}
// A bent trunk from the ground: the foot flared, thinning as it rises, its top leaning by lean (x, z).
function trunk(m, mat, h, r0, r1, lean = [0, 0], steps = 6) {
  const P = [],
    R = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    P.push([lean[0] * t * t, h * t, lean[1] * t * t]);
    R.push((k == 0 ? r0 * 1.35 : r0) + (r1 - r0) * t);
  }
  tube(m, mat, P, R, 7);
  return P[P.length - 1];
}

// ---- rocks --------------------------------------------------------------------------------------------------------
const rockMat = (nr, fc, r) => (nr[1] > 0.62 ? 'SceneRockTop' : (Math.floor(fc[0] * 0.7 + fc[1] * 1.3 + fc[2] * 0.9) & 1) ? 'SceneRockB' : 'SceneRock');
function rock(seed, rad, { n = 24, lump = 0.22, sink = 0.28, at = [0, 0, 0] } = {}) {
  const m = new Mesh();
  rockInto(m, seed, rad, { n, lump, sink, at });
  return m;
}
function rockInto(m, seed, rad, { n = 24, lump = 0.22, sink = 0.28, at = [0, 0, 0] } = {}) {
  const r = rng(seed);
  const pts = blobPts(r, [at[0], at[1] + rad[1] * (1 - sink), at[2]], rad, { n, lump, floor: at[1] });
  hullInto(m, pts, (nr, fc) => rockMat(nr, fc, r));
}

// ---- trees --------------------------------------------------------------------------------------------------------
// A grass mound at the foot.
function mound(m, seed, R, h) {
  const r = rng(seed);
  const pts = blobPts(r, [0, -h * 0.6, 0], [R, h * 1.6, R], { n: 18, lump: 0.12, floor: 0 });
  hullInto(m, pts, () => 'SceneMound');
}
// A crown of overlapping faceted blobs round c, up-facing faces light, the rest the darker shade.
function crown(m, seed, c, R, H, lobes = 4, mats = ['SceneLeaf', 'SceneLeafB']) {
  const r = rng(seed);
  hullInto(m, blobPts(r, c, [R, H, R], { n: 30, lump: 0.16 }), byUp(...mats, 0.35));
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * TAU + r() * 0.8,
      d = R * r.range(0.45, 0.7);
    const lr = R * r.range(0.5, 0.7);
    hullInto(m, blobPts(r, [c[0] + Math.cos(a) * d, c[1] - H * r.range(0.05, 0.35), c[2] + Math.sin(a) * d], [lr, lr * (H / R) * r.range(0.8, 1), lr], { n: 22, lump: 0.18 }), byUp(...mats, 0.35));
  }
}
// A broadleaf tree: a mound, a bent trunk with a few branches, a big rounded crown. No pole through the top.
function tree(seed, { h, R, H = R * 0.8, lean = [0, 0], lobes = 4, moundR = R * 0.45, tall = false }) {
  const m = new Mesh();
  const r = rng(seed);
  if (moundR) mound(m, seed + 1, moundR, Math.min(1.6, moundR * 0.3));
  const top = trunk(m, 'SceneBark', h, Math.max(0.6, R * 0.09), Math.max(0.35, R * 0.05), lean);
  // Branches out of the upper trunk into the crown.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + r() * 1.2,
      y = h * r.range(0.6, 0.85);
    const from = [lean[0] * (y / h) ** 2, y, lean[1] * (y / h) ** 2];
    const to = [from[0] + Math.cos(a) * R * 0.45, y + R * 0.35, from[2] + Math.sin(a) * R * 0.45];
    tube(m, 'SceneBark', [from, mul(add(from, to), 0.5), to], [R * 0.045 + 0.2, R * 0.035 + 0.15, R * 0.025 + 0.1], 5);
  }
  crown(m, seed + 2, [top[0], h + H * (tall ? 0.6 : 0.45), top[2]], R, H, lobes);
  return m;
}
// A conifer: a short trunk under stacked faceted cones, each a little smaller and turned.
function pine(seed, { h, R, tiers = 4 }) {
  const m = new Mesh();
  const r = rng(seed);
  const foot = h * 0.12;
  trunk(m, 'SceneBark', foot + h * 0.3, Math.max(0.5, R * 0.12), Math.max(0.3, R * 0.07));
  let y = foot;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const rr = R * (1 - f * 0.72),
      th = (h - foot) * (1.6 / (tiers + 0.6)),
      n = 7 + (t % 2);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.4 + r() * 0.2;
      const k = rr * r.range(0.85, 1.08);
      pts.push([Math.cos(a) * k, y + r.range(-0.3, 0.3) - th * 0.08, Math.sin(a) * k]);
      pts.push([Math.cos(a + 0.3) * k * 0.55, y - th * 0.18, Math.sin(a + 0.3) * k * 0.55]);
    }
    pts.push([r.range(-0.2, 0.2), y + th, r.range(-0.2, 0.2)]);
    hullInto(m, pts, byUp('SceneNeedle', 'SceneNeedleB', 0.3));
    y += th * 0.58;
  }
  return m;
}
function bush(seed, R) {
  const m = new Mesh();
  const r = rng(seed);
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU,
      d = i ? R * r.range(0.4, 0.7) : 0,
      rr = R * (i ? r.range(0.55, 0.75) : 1);
    hullInto(m, blobPts(r, [Math.cos(a) * d, rr * 0.55, Math.sin(a) * d], [rr, rr * 0.8, rr], { n: 20, lump: 0.2, floor: 0 }), byUp('SceneLeaf', 'SceneLeafB', 0.35));
  }
  return m;
}
// Tall grass: a clump of thin blades leaning out. Drawn only: cars drive through it (see the header).
function tuft(seed, R, h) {
  const m = new Mesh();
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU,
      d = R * Math.sqrt(r());
    const x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      hh = h * r.range(0.6, 1.1);
    const tip = [x * 1.5 + r.range(-0.3, 0.3), hh, z * 1.5 + r.range(-0.3, 0.3)];
    const w = 0.22;
    const b = [[x - w, 0, z - w], [x + w, 0, z - w], [x + w, 0, z + w], [x - w, 0, z + w]];
    for (let e = 0; e < 4; e++) {
      const c = mul(add(add(b[e], b[(e + 1) % 4]), tip), 1 / 3);
      m.triFacing('SceneGrass', b[e], b[(e + 1) % 4], tip, sub(c, [x, hh * 0.3, z]));
    }
  }
  return m;
}
// A saguaro: a ribbed column with arms that turn up.
function cactus(seed, h, arms) {
  const m = new Mesh();
  const r = rng(seed);
  const R = h * 0.09 + 0.5;
  // Ribs the B shade, the tops the plain one (snow in winter).
  const col = (P, rad) => tube(m, 'SceneCactusB', P, P.map((_, k) => (k == P.length - 1 ? rad * 0.75 : rad)), 8, { topMat: 'SceneCactus' });
  col([[0, 0, 0], [0, h * 0.5, 0], [0, h * 0.95, 0], [0, h, 0]], R);
  for (let i = 0; i < arms; i++) {
    const a = i * Math.PI + r.range(-0.4, 0.4),
      y = h * r.range(0.3, 0.55),
      out = R * 2.4;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    col([[dx * R * 0.5, y, dz * R * 0.5], [dx * out, y + R * 0.3, dz * out], [dx * out * 1.05, y + R * 1.6, dz * out * 1.05], [dx * out * 1.05, y + h * r.range(0.25, 0.4), dz * out * 1.05]], R * 0.68);
  }
  return m;
}
// A palm: a curved, ringed trunk and drooping fronds (thin, closed, seen from both sides).
function palm(seed, h) {
  const m = new Mesh();
  const r = rng(seed);
  const lean = [r.range(2, 4), 0, r.range(-1, 1)];
  const P = [],
    R = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    P.push([lean[0] * t * t, h * t, lean[2] * t * t]);
    R.push((k % 2 ? 0.62 : 0.72) - t * 0.2);
  }
  tube(m, 'SceneBark', P, R, 7);
  const top = P[P.length - 1];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + r() * 0.4,
      L = r.range(8.5, 11);
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const pts = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      pts.push([top[0] + dx * L * t, top[1] + 1.2 * Math.sin(t * Math.PI * 0.6) * 2 - t * t * 3.5, top[2] + dz * L * t]);
    }
    const side = [-dz, 0, dx];
    for (let s = 0; s < 5; s++) {
      const w0 = 1.4 * Math.sin(((s + 0.3) / 5.3) * Math.PI) + 0.1,
        w1 = 1.4 * Math.sin(((s + 1.3) / 5.3) * Math.PI) + 0.1;
      const a0 = add(pts[s], mul(side, w0)),
        b0 = add(pts[s], mul(side, -w0)),
        a1 = add(pts[s + 1], mul(side, w1)),
        b1 = add(pts[s + 1], mul(side, -w1));
      const ridge0 = add(pts[s], [0, 0.18, 0]),
        ridge1 = add(pts[s + 1], [0, 0.18, 0]);
      const under0 = add(pts[s], [0, -0.12, 0]),
        under1 = add(pts[s + 1], [0, -0.12, 0]);
      m.quadFacing('SceneLeaf', a0, ridge0, ridge1, a1, [0, 1, 0]);
      m.quadFacing('SceneLeaf', ridge0, b0, b1, ridge1, [0, 1, 0]);
      m.quadFacing('SceneLeafB', a0, under0, under1, a1, [0, -1, 0]);
      m.quadFacing('SceneLeafB', under0, b0, b1, under1, [0, -1, 0]);
    }
  }
  hullInto(m, blobPts(r, [top[0], top[1] - 0.6, top[2]], [1.1, 0.9, 1.1], { n: 14 }), () => 'SceneWoodB');
  return m;
}
// A dead tree: a bare trunk forking into crooked branches.
function deadTree(seed, h) {
  const m = new Mesh();
  const r = rng(seed);
  const top = trunk(m, 'SceneTimber', h * 0.6, 0.8, 0.45, [r.range(-1, 1), r.range(-1, 1)]);
  const branch = (from, a, len, rad, depth) => {
    const to = [from[0] + Math.cos(a) * len * 0.7, from[1] + len * 0.75, from[2] + Math.sin(a) * len * 0.7];
    tube(m, 'SceneTimber', [from, to], [rad, rad * 0.55], 5);
    if (depth > 0) for (const d of [-0.7, 0.8]) branch(to, a + d + r.range(-0.3, 0.3), len * 0.62, rad * 0.55, depth - 1);
  };
  for (let i = 0; i < 3; i++) branch(top, (i / 3) * TAU + r() * 0.6, h * 0.35, 0.42, 2);
  return m;
}
function log(seed, L, R) {
  const m = new Mesh();
  // Bark round it, both cut ends the paler wood inside.
  tube(m, 'SceneTimber', [[-L / 2, R, 0], [0, R * 1.02, 0], [L / 2, R, 0]], [R, R * 1.05, R * 0.95], 8, { capFoot: true, topMat: 'SceneWood' });
  return m;
}

// ---- built things -------------------------------------------------------------------------------------------------
// A gable roof along z over a w x d box whose walls stand h tall, with overhang o and thickness t.
function gable(m, w, d, h, rise, o = 1.2, t = 0.5) {
  const x = w / 2 + o,
    z = d / 2 + o;
  for (const s of [-1, 1]) {
    const e0 = [s * x, h - o * (rise / (w / 2)), -z],
      e1 = [s * x, h - o * (rise / (w / 2)), z],
      r0 = [0, h + rise, -z],
      r1 = [0, h + rise, z];
    const up = norm([s * rise, w / 2, 0]);
    m.quadFacing(s < 0 ? 'SceneRoof' : 'SceneRoofB', e0, r0, r1, e1, up);
    const dn = mul(up, -t);
    m.quadFacing('SceneWoodB', add(e0, dn), add(r0, dn), add(r1, dn), add(e1, dn), mul(up, -1));
    m.quadFacing('SceneWoodB', e0, add(e0, dn), add(e1, dn), e1, [s, 0, 0]);
    for (const zz of [-z, z]) m.quadFacing('SceneWoodB', [s * x, e0[1], zz], [0, h + rise, zz], add([0, h + rise, zz], dn), add([s * x, e0[1], zz], dn), [0, 0, Math.sign(zz)]);
  }
  // Gable ends of wall under the roof.
  for (const zz of [-d / 2, d / 2]) m.triFacing('SceneWall', [-w / 2, h, zz], [w / 2, h, zz], [0, h + rise - 0.1, zz], [0, 0, Math.sign(zz)]);
}
// A window or door: a panel standing a little proud of the wall face at x = wx (facing along +-x) or z = wz.
function panelX(m, mat, x, nx, z0, z1, y0, y1) {
  const xx = x + nx * 0.12;
  m.quadFacing(mat, [xx, y0, z0], [xx, y0, z1], [xx, y1, z1], [xx, y1, z0], [nx, 0, 0]);
}
function panelZ(m, mat, z, nz, x0, x1, y0, y1) {
  const zz = z + nz * 0.12;
  m.quadFacing(mat, [x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y1, zz], [0, 0, nz]);
}
function cabin(w, d, h, rise, { wall = 'SceneWood', storeys = 1 } = {}) {
  const m = new Mesh();
  m.box('SceneStone', [-w / 2 - 0.4, 0, -d / 2 - 0.4], [w / 2 + 0.4, 0.8, d / 2 + 0.4], 'SceneStoneB');
  m.box(wall, [-w / 2, 0.8, -d / 2], [w / 2, h, d / 2]);
  if (storeys > 1) m.box('SceneWoodB', [-w / 2 - 0.15, h * 0.48, -d / 2 - 0.15], [w / 2 + 0.15, h * 0.48 + 0.4, d / 2 + 0.15]);
  gable(m, w, d, h, rise);
  // Door on the front (-z), windows down both long sides and on the front.
  panelZ(m, 'SceneDark', -d / 2, -1, -1.1, 1.1, 0.8, 3.6);
  for (let s = 0; s < storeys; s++) {
    const y0 = 1.9 + s * (h * 0.48),
      y1 = y0 + 1.6;
    for (const z of [-d / 4, d / 4]) {
      panelX(m, 'SceneWindow', -w / 2, -1, z - 0.9, z + 0.9, y0, y1);
      panelX(m, 'SceneWindow', w / 2, 1, z - 0.9, z + 0.9, y0, y1);
    }
    if (s) for (const x of [-w / 4, w / 4]) panelZ(m, 'SceneWindow', -d / 2, -1, x - 0.9, x + 0.9, y0, y1);
  }
  // A stone chimney through the roof.
  m.box('SceneStone', [w / 4 - 0.8, h - 1, d / 4 - 0.8], [w / 4 + 0.8, h + rise + 1.5, d / 4 + 0.8], 'SceneStoneB');
  return m;
}
function fence(L = 20) {
  const m = new Mesh();
  for (let x = -L / 2 + 0.5; x <= L / 2; x += 5) m.box('SceneFence', [x - 0.25, 0, -0.25], [x + 0.25, 2.2, 0.25], 'SceneFenceB');
  for (const y of [0.9, 1.7]) m.box('SceneFenceB', [-L / 2 + 0.2, y, -0.12], [L / 2 - 0.2, y + 0.3, 0.12]);
  return m;
}
function stoneWall(seed, L = 20) {
  const m = new Mesh();
  const r = rng(seed);
  for (let x = -L / 2 + 1.2; x < L / 2 - 0.6; ) {
    const w = r.range(1.4, 2.4);
    rockInto(m, Math.floor(r() * 1e9), [w * 0.55, 0.9, 0.85], { n: 14, lump: 0.15, sink: 0.05, at: [x + w / 2, 0, r.range(-0.15, 0.15)] });
    x += w * 0.92;
  }
  for (let x = -L / 2 + 2.2; x < L / 2 - 1.5; ) {
    const w = r.range(1.4, 2.2);
    rockInto(m, Math.floor(r() * 1e9), [w * 0.5, 0.75, 0.7], { n: 12, lump: 0.15, sink: 0.05, at: [x + w / 2, 1.3, r.range(-0.1, 0.1)] });
    x += w * 1.05;
  }
  return m;
}
function lamp() {
  const m = new Mesh();
  m.box('SceneStone', [-0.6, 0, -0.6], [0.6, 0.6, 0.6], 'SceneStoneB');
  tube(m, 'ScenePole', [[0, 0.6, 0], [0, 8.6, 0]], [0.22, 0.16], 6);
  tube(m, 'ScenePole', [[0, 8.2, 0], [0, 8.9, -0.8], [0, 8.9, -1.8]], [0.12, 0.12, 0.12], 5);
  m.box('ScenePole', [-0.55, 8.1, -2.35], [0.55, 8.3, -1.25]);
  m.box('SceneWindow', [-0.45, 7.2, -2.25], [0.45, 8.1, -1.35]);
  m.box('ScenePole', [-0.6, 8.3, -2.4], [0.6, 8.6, -1.2]);
  return m;
}
// A flag on a pole, the cloth waving a little; thin but closed, so it reads from both sides.
function flag(h = 15) {
  const m = new Mesh();
  m.box('SceneStone', [-0.7, 0, -0.7], [0.7, 0.5, 0.7], 'SceneStoneB');
  tube(m, 'SceneMetal', [[0, 0.5, 0], [0, h, 0]], [0.18, 0.13], 6);
  hullInto(m, blobPts(rng(9), [0, h + 0.25, 0], [0.35, 0.35, 0.35], { n: 10 }), () => 'SceneMetal');
  const W = 6,
    H = 3.8,
    N = 6,
    t = 0.08;
  for (let i = 0; i < N; i++) {
    const x0 = 0.2 + (W * i) / N,
      x1 = 0.2 + (W * (i + 1)) / N;
    const z0 = Math.sin((i / N) * Math.PI * 1.5) * 0.45,
      z1 = Math.sin(((i + 1) / N) * Math.PI * 1.5) * 0.45;
    const y0 = h - 0.3 - H - (i / N) * 0.6,
      y1 = h - 0.3 - H - ((i + 1) / N) * 0.6;
    const mat = i % 2 ? 'SceneClothB' : 'SceneCloth';
    m.quadFacing(mat, [x0, y0, z0 + t], [x1, y1, z1 + t], [x1, h - 0.3, z1 + t], [x0, h - 0.3, z0 + t], [0, 0, 1]);
    m.quadFacing(mat, [x0, y0, z0 - t], [x1, y1, z1 - t], [x1, h - 0.3, z1 - t], [x0, h - 0.3, z0 - t], [0, 0, -1]);
  }
  return m;
}
// A small grandstand facing -z: three rows of seats on a frame under a canopy, 20 wide.
function stand() {
  const m = new Mesh();
  const W = 19.6;
  for (let row = 0; row < 4; row++) {
    const z = row * 2.6,
      y = 0.8 + row * 1.6;
    m.box('SceneMetal', [-W / 2, 0, z - 1.3], [W / 2, y - 0.5, z + 1.3]);
    m.box(row % 2 ? 'SceneSeat' : 'SceneSeatB', [-W / 2 + 0.3, y - 0.5, z - 0.9], [W / 2 - 0.3, y + 0.1, z + 0.4]);
    m.box(row % 2 ? 'SceneSeat' : 'SceneSeatB', [-W / 2 + 0.3, y + 0.1, z + 0.4], [W / 2 - 0.3, y + 1.1, z + 0.9]);
  }
  m.box('SceneMetal', [-W / 2, 0, 9], [W / 2, 9, 9.6]);
  for (const x of [-W / 2 + 0.4, 0, W / 2 - 0.4]) m.box('SceneMetal', [x - 0.25, 0, -1.6], [x + 0.25, 10.4, -1.1]);
  m.box('SceneCloth', [-W / 2 - 0.6, 10.4, -2.6], [W / 2 + 0.6, 10.9, 9.8], 'SceneClothB');
  return m;
}
// A windmill: a tapering stone tower, a conical cap and four lattice sails on the -z side.
function windmill(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const H = 22;
  tube(m, 'SceneWall', [[0, 0, 0], [0, H, 0]], [6.5, 4.6], 10, { capTop: false });
  const cone = [];
  for (let i = 0; i < 10; i++) cone.push([Math.cos((i / 10) * TAU) * 5.6, H - 0.3, Math.sin((i / 10) * TAU) * 5.6]);
  cone.push([0, H + 7, 0]);
  hullInto(m, cone, (nr) => (nr[1] > 0 ? 'SceneRoof' : 'SceneWoodB'));
  panelZ(m, 'SceneDark', -6.35, -1, -1.3, 1.3, 0, 3.8);
  for (const y of [8, 14]) panelZ(m, 'SceneWindow', -5.9 + (y - 8) * 0.12, -1, -0.8, 0.8, y, y + 1.6);
  const hub = [0, H - 2, -5.6];
  tube(m, 'SceneWoodB', [[0, H - 2, -3.5], hub], [0.6, 0.6], 6);
  const L = 14;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const tip = add(hub, [dx * L, dy * L, -0.3]);
    tube(m, 'SceneWoodB', [hub, tip], [0.35, 0.25], 5);
    const side = [-dy, dx, 0];
    const p0 = add(hub, [dx * 2.5, dy * 2.5, -0.35]),
      p1 = add(tip, [0, 0, -0.05]);
    const q0 = add(p0, mul(side, 2.6)),
      q1 = add(p1, mul(side, 2.6));
    m.quadFacing('SceneSail', p0, p1, q1, q0, [0, 0, -1]);
    m.quadFacing('SceneSail', add(p0, [0, 0, 0.15]), add(p1, [0, 0, 0.15]), add(q1, [0, 0, 0.15]), add(q0, [0, 0, 0.15]), [0, 0, 1]);
    tube(m, 'SceneWoodB', [q0, q1], [0.15, 0.15], 4);
  }
  void r;
  return m;
}
// A ruined tower: square stone walls with a broken top, dark window slits, rubble at the foot.
function ruin(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const W = 11,
    T = 1.4,
    H = 24;
  const wall = (x0, z0, x1, z1) => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n;
      const top = H - (i == 2 || i == 3 ? r.range(6, 11) : r.range(0, 3));
      m.box(i % 2 ? 'SceneStoneB' : 'SceneStone', [x0 + (x1 - x0) * a, 0, z0 + (z1 - z0) * a], [x0 + (x1 - x0) * b + (x1 == x0 ? T : 0), top, z0 + (z1 - z0) * b + (z1 == z0 ? T : 0)]);
    }
  };
  wall(-W / 2, -W / 2, W / 2, -W / 2);
  wall(-W / 2, W / 2 - T, W / 2, W / 2 - T);
  wall(-W / 2, -W / 2, -W / 2, W / 2);
  wall(W / 2 - T, -W / 2, W / 2 - T, W / 2);
  for (const y of [5, 12]) {
    panelZ(m, 'SceneDark', -W / 2, -1, -0.5, 0.5, y, y + 2.6);
    panelX(m, 'SceneDark', -W / 2, -1, -0.5, 0.5, y + 2, y + 4.6);
    panelX(m, 'SceneDark', W / 2, 1, -0.5, 0.5, y + 1, y + 3.6);
  }
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU,
      d = W * 0.62 + r() * 3;
    rockInto(m, Math.floor(r() * 1e9), [r.range(0.8, 1.6), r.range(0.6, 1.1), r.range(0.8, 1.6)], { n: 12, at: [Math.cos(a) * d, 0, Math.sin(a) * d] });
  }
  return m;
}
// A lighthouse: banded tapering tower, a gallery and a lit lamp room under a cap.
function lighthouse() {
  const m = new Mesh();
  const H = 26;
  for (let b = 0; b < 4; b++) {
    const y0 = (H / 4) * b,
      y1 = (H / 4) * (b + 1);
    tube(m, b % 2 ? 'SceneCloth' : 'SceneWall', [[0, y0, 0], [0, y1, 0]], [5 - y0 * 0.06, 5 - y1 * 0.06], 12, { capTop: false });
  }
  tube(m, 'SceneMetal', [[0, H, 0], [0, H + 0.6, 0]], [4.2, 4.2], 12);
  tube(m, 'SceneWindow', [[0, H + 0.6, 0], [0, H + 3.4, 0]], [2.4, 2.4], 10, { capTop: false });
  const cap = [];
  for (let i = 0; i < 10; i++) cap.push([Math.cos((i / 10) * TAU) * 2.9, H + 3.4, Math.sin((i / 10) * TAU) * 2.9]);
  cap.push([0, H + 5.6, 0]);
  hullInto(m, cap, () => 'SceneRoof');
  panelZ(m, 'SceneDark', -5, -1, -1.1, 1.1, 0, 3.6);
  return m;
}
// A rock arch: two leaning faceted legs joined by a span of overlapping boulders along an arc.
function rockArch(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const span = 13,
    H = 17;
  for (let i = 0; i <= 9; i++) {
    const t = i / 9,
      a = Math.PI * (1 - t);
    const x = Math.cos(a) * span,
      y = Math.sin(a) * (H - 5) + 1;
    const foot = i == 0 || i == 9;
    const s = foot ? 6.5 : 5;
    rockInto(m, Math.floor(r() * 1e9), [s * r.range(0.9, 1.1), s * 0.9, s * r.range(1.1, 1.35)], { n: 20, lump: 0.2, sink: foot ? 0.5 : 0, at: [x, Math.max(0, y - s * 0.9), r.range(-0.6, 0.6)] });
  }
  return m;
}
// A mesa: a flat-topped butte in two bands of rock, with fallen boulders round its foot.
function mesa(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const band = (y0, y1, R, mat) => {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + r() * 0.2,
        k = R * r.range(0.82, 1.08);
      pts.push([Math.cos(a) * k * 1.25, y0, Math.sin(a) * k]);
      pts.push([Math.cos(a + 0.1) * k * 1.18, y1, Math.sin(a + 0.1) * k * 0.94]);
    }
    hullInto(m, pts, (nr) => (nr[1] > 0.6 ? 'SceneRockTop' : mat));
  };
  band(0, 7, 13, 'SceneRock');
  band(7, 13, 11.5, 'SceneRockB');
  band(13, 18, 10.5, 'SceneRock');
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU;
    rockInto(m, Math.floor(r() * 1e9), [r.range(1.5, 3), r.range(1.2, 2.2), r.range(1.5, 3)], { n: 14, at: [Math.cos(a) * 17, 0, Math.sin(a) * 13.5] });
  }
  return m;
}
// Ice crystals: long faceted shards leaning out of a frozen base.
function crystals(seed) {
  const m = new Mesh();
  const r = rng(seed);
  rockInto(m, seed + 3, [6, 2, 5], { n: 18 });
  for (let i = 0; i < 8; i++) {
    const a = r() * TAU,
      d = r.range(0, 3.5),
      L = r.range(7, 17),
      lean = r.range(0.1, 0.5);
    const base = [Math.cos(a) * d, 0.5, Math.sin(a) * d];
    const dir = norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]);
    const w = r.range(0.9, 1.6);
    const side = norm(cross(dir, [0, 0, 1])),
      side2 = cross(dir, side);
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const q = (k / 6) * TAU;
      pts.push(add(base, add(mul(side, Math.cos(q) * w), mul(side2, Math.sin(q) * w))));
      pts.push(add(add(base, mul(dir, L * 0.8)), add(mul(side, Math.cos(q) * w * 0.85), mul(side2, Math.sin(q) * w * 0.85))));
    }
    pts.push(add(base, mul(dir, L)));
    hullInto(m, pts, (nr) => (nr[1] > 0.5 ? 'SceneIce' : 'SceneIceB'));
  }
  return m;
}

// ---- tall landmarks -----------------------------------------------------------------------------------------------
const lerp3 = (a, b, t) => add(a, mul(sub(b, a), t));
// A cone or pyramid: n corners at radius R on height y (the first at angle a0), the tip h above.
function cone(m, mat, y, R, h, n = 10, a0 = 0, c = [0, 0], under = 'SceneWoodB') {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([c[0] + Math.cos(a0 + (i / n) * TAU) * R, y, c[1] + Math.sin(a0 + (i / n) * TAU) * R]);
  pts.push([c[0], y + h, c[1]]);
  hullInto(m, pts, (nr) => (nr[1] > 0.05 ? mat : under));
}
// A flat disc standing a little proud of a wall at z (facing nz) or x (facing nx): a clock face.
function discZ(m, mat, z, nz, cx, cy, R, n = 12) {
  const zz = z + nz * 0.14;
  for (let i = 0; i < n; i++) m.triFacing(mat, [cx, cy, zz], [cx + Math.cos((i / n) * TAU) * R, cy + Math.sin((i / n) * TAU) * R, zz], [cx + Math.cos(((i + 1) / n) * TAU) * R, cy + Math.sin(((i + 1) / n) * TAU) * R, zz], [0, 0, nz]);
}
function discX(m, mat, x, nx, cz, cy, R, n = 12) {
  const xx = x + nx * 0.14;
  for (let i = 0; i < n; i++) m.triFacing(mat, [xx, cy, cz], [xx, cy + Math.sin((i / n) * TAU) * R, cz + Math.cos((i / n) * TAU) * R], [xx, cy + Math.sin(((i + 1) / n) * TAU) * R, cz + Math.cos(((i + 1) / n) * TAU) * R], [nx, 0, 0]);
}
// Nothing below the part's own layer: a leaning leg's foot is cut off flat on the ground.
function grounded(m) {
  for (const list of m.byMat.values()) for (const v of list) if (v[1] < 0) v[1] = 0;
  return m;
}
// A water tower: a banded tank under a cone roof on four braced legs, a riser pipe up the middle.
function waterTower() {
  const m = new Mesh();
  const H = 20;
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => [[sx * 6.6, 0, sz * 6.6], [sx * 4.2, H, sz * 4.2]]);
  for (const [a, b] of legs) {
    m.box('SceneStone', [a[0] - 1, 0, a[2] - 1], [a[0] + 1, 0.6, a[2] + 1], 'SceneStoneB');
    m.beam('SceneMetal', a, b, 0.4);
  }
  for (let i = 0; i < 4; i++) {
    const [a0, b0] = legs[i],
      [a1, b1] = legs[(i + 1) % 4];
    const at = (l, t) => lerp3(l[0], l[1], t);
    for (const [t0, t1] of [[0.08, 0.5], [0.5, 0.95]]) {
      m.beam('SceneMetal', at([a0, b0], t0), at([a1, b1], t1), 0.16);
      m.beam('SceneMetal', at([a1, b1], t0), at([a0, b0], t1), 0.16);
      m.beam('SceneMetal', at([a0, b0], t1), at([a1, b1], t1), 0.2);
    }
  }
  tube(m, 'SceneMetal', [[0, 0, 0], [0, H, 0]], [0.8, 0.8], 7, { capTop: false });
  // The walkway round the tank's foot, with a rail.
  tube(m, 'SceneMetal', [[0, H - 0.4, 0], [0, H, 0]], [7.4, 7.4], 12, { capFoot: true });
  for (let i = 0; i < 12; i++) {
    const p = (k) => [Math.cos((k / 12) * TAU) * 7.2, H, Math.sin((k / 12) * TAU) * 7.2];
    m.beam('SceneMetal', p(i), add(p(i), [0, 1.5, 0]), 0.1);
    m.beam('SceneMetal', add(p(i), [0, 1.5, 0]), add(p(i + 1), [0, 1.5, 0]), 0.1);
  }
  tube(m, 'SceneClothB', [[0, H, 0], [0, H + 2.2, 0]], [6, 6], 12, { capTop: false });
  tube(m, 'SceneCloth', [[0, H + 2.2, 0], [0, H + 6.4, 0]], [6, 6], 12, { capTop: false });
  tube(m, 'SceneClothB', [[0, H + 6.4, 0], [0, H + 8.2, 0]], [6, 6], 12, { capTop: false });
  cone(m, 'SceneRoof', H + 8.2, 6.5, 3.6, 12, 0, [0, 0], 'SceneMetal');
  tube(m, 'SceneMetal', [[0, H + 11.4, 0], [0, H + 13.4, 0]], [0.18, 0.12], 5);
  return m;
}
// A church: a nave under a gable roof and a square bell tower with a tall spire and a cross at the front (-z).
function church() {
  const m = new Mesh();
  const nave = new Mesh();
  const w = 11,
    d = 19,
    h = 9;
  nave.box('SceneStone', [-w / 2 - 0.4, 0, -d / 2 - 0.4], [w / 2 + 0.4, 0.9, d / 2 + 0.4], 'SceneStoneB');
  nave.box('SceneWall', [-w / 2, 0.9, -d / 2], [w / 2, h, d / 2]);
  gable(nave, w, d, h, 6.5);
  for (const z of [-5.5, 0, 5.5]) for (const s of [-1, 1]) panelX(nave, 'SceneWindow', (s * w) / 2, s, z - 0.8, z + 0.8, 3, 7.2);
  panelZ(nave, 'SceneWindow', d / 2, 1, -1, 1, 4, 9.5);
  m.merge(nave, [0, 0, 5.5]);
  // The tower, in front of the nave.
  const T = 3.9,
    tz = -7.6,
    TH = 25;
  m.box('SceneStone', [-T - 0.4, 0, tz - T - 0.4], [T + 0.4, 1.2, tz + T + 0.4], 'SceneStoneB');
  m.box('SceneWall', [-T, 1.2, tz - T], [T, TH, tz + T]);
  m.box('SceneStone', [-T - 0.5, TH, tz - T - 0.5], [T + 0.5, TH + 0.9, tz + T + 0.5], 'SceneStoneB');
  panelZ(m, 'SceneDark', tz - T, -1, -1.3, 1.3, 1.2, 5.2);
  panelZ(m, 'SceneWindow', tz - T, -1, -0.8, 0.8, 8.5, 12.5);
  // Belfry openings on all four sides.
  panelZ(m, 'SceneDark', tz - T, -1, -1.2, 1.2, 18.5, 23);
  panelZ(m, 'SceneDark', tz + T, 1, -1.2, 1.2, 18.5, 23);
  panelX(m, 'SceneDark', -T, -1, tz - 1.2, tz + 1.2, 18.5, 23);
  panelX(m, 'SceneDark', T, 1, tz - 1.2, tz + 1.2, 18.5, 23);
  cone(m, 'SceneRoof', TH + 0.9, 5.6, 17, 4, Math.PI / 4, [0, tz]);
  const top = TH + 17.6;
  m.beam('SceneMetal', [0, top - 1, tz], [0, top + 3.2, tz], 0.16);
  m.beam('SceneMetal', [-1.1, top + 1.9, tz], [1.1, top + 1.9, tz], 0.16);
  return m;
}
// A clock tower: a stone foot, a plastered shaft, a clock on every side, an open belfry and a pyramid roof.
function clockTower() {
  const m = new Mesh();
  const S = 3.8;
  m.box('SceneStone', [-5, 0, -5], [5, 1, 5], 'SceneStoneB');
  m.box('SceneStoneB', [-S - 0.4, 1, -S - 0.4], [S + 0.4, 5, S + 0.4]);
  m.box('SceneWall', [-S, 5, -S], [S, 27, S]);
  m.box('SceneStone', [-S - 0.5, 27, -S - 0.5], [S + 0.5, 27.9, S + 0.5], 'SceneStoneB');
  m.box('SceneWall', [-S, 27.9, -S], [S, 34.5, S]);
  m.box('SceneStone', [-S - 0.7, 34.5, -S - 0.7], [S + 0.7, 35.5, S + 0.7], 'SceneStoneB');
  panelZ(m, 'SceneDark', -S - 0.4, -1, -1.1, 1.1, 1, 4.4);
  for (const y of [9, 15, 21]) {
    panelZ(m, 'SceneWindow', -S, -1, -0.6, 0.6, y, y + 2.4);
    panelX(m, 'SceneWindow', S, 1, -0.6, 0.6, y + 1.5, y + 3.9);
    panelZ(m, 'SceneWindow', S, 1, -0.6, 0.6, y + 3, y + 5.4);
    panelX(m, 'SceneWindow', -S, -1, -0.6, 0.6, y + 1.5, y + 3.9);
  }
  // The clocks: a pale face, a dark rim behind it and two hands.
  const cy = 31.2;
  for (const s of [-1, 1]) {
    discZ(m, 'SceneDark', s * S - s * 0.06, s, 0, cy, 2.9);
    discZ(m, 'SceneSail', s * S, s, 0, cy, 2.5);
    panelZ(m, 'SceneDark', s * S + s * 0.1, s, -0.14, 0.14, cy - 0.2, cy + 2);
    panelZ(m, 'SceneDark', s * S + s * 0.1, s, -0.2, 1.5, cy - 0.16, cy + 0.16);
    discX(m, 'SceneDark', s * S - s * 0.06, s, 0, cy, 2.9);
    discX(m, 'SceneSail', s * S, s, 0, cy, 2.5);
    panelX(m, 'SceneDark', s * S + s * 0.1, s, -0.14, 0.14, cy - 0.2, cy + 2);
    panelX(m, 'SceneDark', s * S + s * 0.1, s, -0.2, 1.5, cy - 0.16, cy + 0.16);
  }
  // The belfry: four corner piers round a dark bell chamber.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('SceneStone', [sx * 3.9 - 0.7, 35.5, sz * 3.9 - 0.7], [sx * 3.9 + 0.7, 39.5, sz * 3.9 + 0.7], 'SceneStoneB');
  m.box('SceneDark', [-3.2, 35.5, -3.2], [3.2, 39.5, 3.2]);
  m.box('SceneStone', [-4.9, 39.5, -4.9], [4.9, 40.2, 4.9], 'SceneStoneB');
  cone(m, 'SceneRoof', 40.2, 7.4, 8.5, 4, Math.PI / 4);
  tube(m, 'SceneMetal', [[0, 48.2, 0], [0, 51, 0]], [0.2, 0.1], 5);
  return m;
}
// A timber lookout: four leaning legs with cross braces, a railed deck, a hut under a pyramid roof, a ladder.
function watchtower() {
  const m = new Mesh();
  const H = 23;
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => [[sx * 5.6, 0, sz * 5.6], [sx * 3.6, H, sz * 3.6]]);
  for (const [a, b] of legs) m.beam('SceneWood', a, b, 0.42);
  for (let i = 0; i < 4; i++) {
    const A = legs[i],
      B = legs[(i + 1) % 4];
    const at = (l, t) => lerp3(l[0], l[1], t);
    for (const [t0, t1] of [[0.05, 0.36], [0.36, 0.66], [0.66, 0.96]]) {
      m.beam('SceneWoodB', at(A, t0), at(B, t1), 0.2);
      m.beam('SceneWoodB', at(B, t0), at(A, t1), 0.2);
      m.beam('SceneWood', at(A, t1), at(B, t1), 0.24);
    }
  }
  m.box('SceneWood', [-5.6, H, -5.6], [5.6, H + 0.6, 5.6], 'SceneWoodB');
  const y = H + 0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('SceneWoodB', [sx * 5.3 - 0.22, y, sz * 5.3 - 0.22], [sx * 5.3 + 0.22, y + 2, sz * 5.3 + 0.22]);
  for (const s of [-1, 1]) {
    m.box('SceneWoodB', [-5.3, y + 1.7, s * 5.3 - 0.14], [5.3, y + 2, s * 5.3 + 0.14]);
    m.box('SceneWoodB', [s * 5.3 - 0.14, y + 1.7, -5.3], [s * 5.3 + 0.14, y + 2, 5.3]);
    m.box('SceneWoodB', [-5.3, y + 0.8, s * 5.3 - 0.1], [5.3, y + 1, s * 5.3 + 0.1]);
    m.box('SceneWoodB', [s * 5.3 - 0.1, y + 0.8, -5.3], [s * 5.3 + 0.1, y + 1, 5.3]);
  }
  m.box('SceneWood', [-3.2, y, -3.2], [3.2, y + 4.6, 3.2]);
  for (const s of [-1, 1]) {
    panelZ(m, 'SceneWindow', s * 3.2, s, -1.7, 1.7, y + 2, y + 3.6);
    panelX(m, 'SceneWindow', s * 3.2, s, -1.7, 1.7, y + 2, y + 3.6);
  }
  cone(m, 'SceneRoof', y + 4.6, 6.6, 4.4, 4, Math.PI / 4);
  // The ladder up the front.
  const foot = [0, 0, -7.2],
    head = [0, H, -5.75];
  for (const s of [-0.7, 0.7]) m.beam('SceneWoodB', add(foot, [s, 0, 0]), add(head, [s, 0, 0]), 0.12);
  for (let i = 1; i < 12; i++) m.beam('SceneWoodB', add(lerp3(foot, head, i / 12), [-0.7, 0, 0]), add(lerp3(foot, head, i / 12), [0.7, 0, 0]), 0.09);
  return m;
}
// Two grain silos: hooped drums under domes, a filler pipe up the tall one and over to the short one.
function silos() {
  const m = new Mesh();
  const drum = (cx, cz, R, H) => {
    tube(m, 'SceneStone', [[cx, 0, cz], [cx, 0.8, cz]], [R + 0.5, R + 0.5], 12, { topMat: 'SceneStone' });
    tube(m, 'SceneWall', [[cx, 0.8, cz], [cx, H, cz]], [R, R], 12, { capTop: false });
    for (let y = 4; y < H - 1; y += 4.5) tube(m, 'SceneMetal', [[cx, y, cz], [cx, y + 0.35, cz]], [R + 0.12, R + 0.12], 12, { capFoot: true });
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      pts.push([cx + Math.cos(a) * (R + 0.25), H, cz + Math.sin(a) * (R + 0.25)], [cx + Math.cos(a) * R * 0.72, H + R * 0.42, cz + Math.sin(a) * R * 0.72]);
    }
    pts.push([cx, H + R * 0.62, cz]);
    hullInto(m, pts, (nr) => (nr[1] > 0.05 ? (nr[1] > 0.75 ? 'SceneRoof' : 'SceneRoofB') : 'SceneMetal'));
  };
  drum(3.2, 0, 5.4, 25);
  drum(-7.2, 1.5, 4.2, 17);
  panelZ(m, 'SceneDark', -5.25, -1, 2.2, 4.2, 0.8, 4);
  tube(m, 'SceneMetal', [[3.2, 0, -6.1], [3.2, 27.5, -6.1], [3.2, 29.6, -4], [3.2, 29.2, -1]], [0.45, 0.45, 0.45, 0.45], 6);
  tube(m, 'SceneMetal', [[2, 28.6, 0.2], [-3, 24.5, 1], [-7.2, 20.2, 1.5]], [0.4, 0.4, 0.4], 6);
  return m;
}
// A radio mast: a three-legged lattice in red and white bands, an aerial and a lamp on top, a hut at its foot.
function radioMast() {
  const m = new Mesh();
  const H = 56,
    N = 8;
  const leg = (i, y) => {
    const R = 4.6 - (y / H) * 3.9,
      a = (i / 3) * TAU + Math.PI / 6;
    return [Math.cos(a) * R, y, Math.sin(a) * R];
  };
  for (let i = 0; i < 3; i++) m.box('SceneStone', add(leg(i, 0), [-1, 0, -1]), add(leg(i, 0.7), [1, 0, 1]), 'SceneStoneB');
  for (let s = 0; s < N; s++) {
    const y0 = (H / N) * s,
      y1 = (H / N) * (s + 1),
      mat = s % 2 ? 'SceneSail' : 'SceneCloth';
    for (let i = 0; i < 3; i++) {
      m.beam(mat, leg(i, y0), leg(i, y1), 0.3);
      m.beam(mat, leg(i, y1), leg((i + 1) % 3, y1), 0.16);
      m.beam(mat, s % 2 ? leg(i, y0) : leg((i + 1) % 3, y0), s % 2 ? leg((i + 1) % 3, y1) : leg(i, y1), 0.14);
    }
  }
  m.box('SceneMetal', [-1.1, H, -1.1], [1.1, H + 0.4, 1.1]);
  m.box('SceneWindow', [-0.45, H + 0.4, -0.45], [0.45, H + 1.4, 0.45]);
  tube(m, 'SceneMetal', [[0, H + 1.4, 0], [0, H + 8, 0]], [0.16, 0.08], 5);
  // Dishes on two legs.
  for (const [i, y] of [[0, 38], [1, 44]]) {
    const p = leg(i, y),
      o = norm([p[0], 0, p[2]]);
    const pts = [add(p, mul(o, 0.3))];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU,
        t = [-o[2], 0, o[0]];
      pts.push(add(add(p, mul(o, 1.2)), add(mul(t, Math.cos(a) * 1.5), [0, Math.sin(a) * 1.5, 0])));
    }
    hullInto(m, pts, () => 'SceneSail');
  }
  m.box('SceneWall', [5.5, 0, -2.2], [9.5, 3.2, 2.2]);
  m.box('SceneRoof', [5.2, 3.2, -2.5], [9.8, 3.7, 2.5], 'SceneRoofB');
  panelX(m, 'SceneDark', 5.5, -1, -0.7, 0.7, 0, 2.5);
  return m;
}
// A wind turbine: a tapering white tower, a nacelle and three long blades on the -z side.
function windTurbine() {
  const m = new Mesh();
  const H = 46;
  tube(m, 'SceneStone', [[0, 0, 0], [0, 0.8, 0]], [3.6, 3.6], 10, { topMat: 'SceneStone' });
  tube(m, 'SceneSail', [[0, 0.8, 0], [0, H, 0]], [2.2, 1.25], 10, { capTop: false });
  panelZ(m, 'SceneDark', -2.15, -1, -0.7, 0.7, 0.8, 3.4);
  m.box('SceneSail', [-1.5, H, -4.2], [1.5, H + 2.8, 3.6]);
  m.box('SceneMetal', [-1.2, H + 0.3, 3.6], [1.2, H + 2.5, 4]);
  const hub = [0, H + 1.4, -5.4];
  {
    const pts = [[0, H + 1.4, -6.9]];
    for (let k = 0; k < 8; k++) pts.push([Math.cos((k / 8) * TAU) * 1.3, H + 1.4 + Math.sin((k / 8) * TAU) * 1.3, -4.2], [Math.cos((k / 8) * TAU) * 1.3, H + 1.4 + Math.sin((k / 8) * TAU) * 1.3, -5.6]);
    hullInto(m, pts, () => 'SceneMetal');
  }
  const L = 19;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 1.75;
    const d = [Math.cos(a), Math.sin(a), 0],
      s = [-d[1], d[0], 0];
    const at = (t, w, th) => {
      const c = add(hub, mul(d, 0.8 + t * L));
      return [add(add(c, mul(s, w * 0.35)), [0, 0, -th]), add(add(c, mul(s, w * 0.35)), [0, 0, th]), add(add(c, mul(s, -w * 0.65)), [0, 0, th * 0.4]), add(add(c, mul(s, -w * 0.65)), [0, 0, -th * 0.4])];
    };
    hullInto(m, [...at(0, 1, 0.45), ...at(0.18, 2.3, 0.35), ...at(0.6, 1.5, 0.22), ...at(1, 0.5, 0.1)], () => 'SceneSail');
  }
  return m;
}
// An obelisk: a tapering stone needle with a metal tip on a stepped plinth.
function obelisk() {
  const m = new Mesh();
  m.box('SceneStone', [-5.5, 0, -5.5], [5.5, 1, 5.5], 'SceneStoneB');
  m.box('SceneStone', [-4.3, 1, -4.3], [4.3, 2, 4.3], 'SceneStoneB');
  m.box('SceneStone', [-3, 2, -3], [3, 6.5, 3], 'SceneStoneB');
  m.box('SceneStone', [-3.4, 6.5, -3.4], [3.4, 7.2, 3.4], 'SceneStoneB');
  for (const s of [-1, 1]) {
    panelZ(m, 'SceneDark', s * 3, s, -1.6, 1.6, 3.2, 5.4);
    panelX(m, 'SceneDark', s * 3, s, -1.6, 1.6, 3.2, 5.4);
  }
  const a = 2.2,
    b = 1.35,
    y0 = 7.2,
    y1 = 31;
  const pts = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) pts.push([sx * a, y0, sz * a], [sx * b, y1, sz * b]);
  hullInto(m, pts, (nr) => (Math.abs(nr[0]) > Math.abs(nr[2]) ? 'SceneStone' : 'SceneStoneB'));
  cone(m, 'SceneMetal', y1, b * Math.SQRT2, 2.6, 4, Math.PI / 4, [0, 0], 'SceneMetal');
  return m;
}
// A stone tower: a round keep with battlements, a turret under a cone roof and a pennant.
function keep() {
  const m = new Mesh();
  tube(m, 'SceneStoneB', [[0, 0, 0], [0, 2, 0]], [7.2, 6.4], 12, { capTop: false });
  tube(m, 'SceneStone', [[0, 2, 0], [0, 25, 0]], [6.4, 5.6], 12, { capTop: false });
  tube(m, 'SceneStoneB', [[0, 25, 0], [0, 26.4, 0]], [6.5, 6.5], 12, { capFoot: true, topMat: 'SceneStoneB' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      o = [Math.cos(a), 0, Math.sin(a)],
      t = [-o[2], 0, o[0]];
    const pts = [];
    for (const r of [5.2, 6.5]) for (const w of [-1.25, 1.25]) for (const y of [26.4, 28.6]) pts.push(add(add(mul(o, r), mul(t, w)), [0, y, 0]));
    hullInto(m, pts, byUp('SceneStone', 'SceneStoneB'));
  }
  panelZ(m, 'SceneDark', -6.9, -1, -1.2, 1.2, 0, 4);
  for (const [y, s] of [[8, -1], [13, 1], [18, -1]]) {
    panelZ(m, 'SceneDark', s * (6.4 - (y / 25) * 0.8) - s * 0.25, s, -0.35, 0.35, y, y + 2.6);
    panelX(m, 'SceneDark', -s * (6.4 - (y / 25) * 0.8) + s * 0.25, -s, -0.35, 0.35, y + 2, y + 4.6);
  }
  tube(m, 'SceneStone', [[0, 26.4, 0], [0, 32, 0]], [2.9, 2.9], 10, { capTop: false });
  for (const s of [-1, 1]) panelZ(m, 'SceneWindow', s * 2.75, s, -0.45, 0.45, 28.6, 30.6);
  cone(m, 'SceneRoof', 32, 3.7, 5.4, 10);
  tube(m, 'SceneMetal', [[0, 37, 0], [0, 43, 0]], [0.14, 0.1], 5);
  for (const dz of [-0.07, 0.07]) m.triFacing(dz < 0 ? 'SceneClothB' : 'SceneCloth', [0.1, 42.8, dz], [0.1, 40.4, dz], [4.4, 41.6, dz], [0, 0, dz]);
  return m;
}
// A rock pinnacle: a tall stack of weathered rock with a wider cap, fallen pieces round its foot.
function pinnacle(seed) {
  const m = new Mesh();
  const r = rng(seed);
  rockInto(m, seed + 1, [7, 5, 6.2], { n: 24, sink: 0.35 });
  for (const [x, y, z, rx, ry, rz] of [[0.4, 3, 0.2, 4.4, 7.5, 4.1], [1, 12, -0.3, 3.5, 7, 3.3], [0.5, 20.5, 0.4, 2.9, 6.5, 2.8]]) rockInto(m, Math.floor(r() * 1e9), [rx, ry, rz], { n: 18, lump: 0.2, sink: 0.05, at: [x, y, z] });
  rockInto(m, Math.floor(r() * 1e9), [4.6, 2.6, 4.2], { n: 18, lump: 0.18, sink: 0.1, at: [0.8, 30.5, 0.2] });
  for (let i = 0; i < 4; i++) {
    const a = r() * TAU;
    rockInto(m, Math.floor(r() * 1e9), [r.range(1.2, 2.4), r.range(1, 1.8), r.range(1.2, 2.4)], { n: 12, at: [Math.cos(a) * 8, 0, Math.sin(a) * 7.5] });
  }
  return m;
}
// An ice spire: one great shard and lesser ones leaning off it, out of a frozen base.
function iceSpire(seed) {
  const m = new Mesh();
  const r = rng(seed);
  rockInto(m, seed + 3, [7, 2.4, 6.2], { n: 18 });
  const shard = (base, dir, L, w) => {
    const side = norm(cross(dir, [0, 0, 1])),
      side2 = cross(dir, side);
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const q = (k / 6) * TAU;
      pts.push(add(base, add(mul(side, Math.cos(q) * w), mul(side2, Math.sin(q) * w))));
      pts.push(add(add(base, mul(dir, L * 0.78)), add(mul(side, Math.cos(q) * w * 0.8), mul(side2, Math.sin(q) * w * 0.8))));
    }
    pts.push(add(base, mul(dir, L)));
    hullInto(m, pts, (nr) => (nr[1] > 0.5 ? 'SceneIce' : 'SceneIceB'));
  };
  shard([0, 0.5, 0], norm([0.06, 1, -0.04]), 36, 3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + r() * 0.6,
      lean = r.range(0.18, 0.42);
    shard([Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6], norm([Math.cos(a) * lean, 1, Math.sin(a) * lean]), r.range(11, 24), r.range(1.1, 1.9));
  }
  return m;
}

// ---- more rocks, boulders, formations and crystals ----------------------------------------------------------------
// Built from the same faceted hulls, cut by planes where stone splits or weathers flat, so the facets stay crisp and
// each piece costs a few dozen triangles. Nothing floats: every piece stands on the ground or sinks into the one under it.

// The convex solid round pts cut by each plane [n, d] (keeps dot(n, p) <= d): its corners, for hullInto.
function clipPts(pts, planes) {
  let P = pts;
  for (const [n, d] of planes) {
    const s = P.map((p) => dot(n, p) - d);
    if (s.every((v) => v <= 1e-9)) continue;
    const out = P.filter((_, i) => s[i] <= 1e-9),
      seen = new Set();
    for (const f of hull(P))
      for (let e = 0; e < 3; e++) {
        const a = f[e],
          b = f[(e + 1) % 3],
          key = a < b ? a + ',' + b : b + ',' + a;
        if (seen.has(key)) continue;
        seen.add(key);
        if ((s[a] < -1e-9 && s[b] > 1e-9) || (s[a] > 1e-9 && s[b] < -1e-9)) out.push(add(P[a], mul(sub(P[b], P[a]), s[a] / (s[a] - s[b]))));
      }
    // Corners closer than 1 mm are one corner.
    P = out.filter((p, i) => out.findIndex((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-3) == i);
  }
  return P;
}
// p turned by t radians round the unit axis a through o.
function turnAbout(p, o, a, t) {
  const v = sub(p, o),
    c = Math.cos(t),
    s = Math.sin(t);
  return add(o, add(add(mul(v, c), mul(cross(a, v), s)), mul(a, dot(a, v) * (1 - c))));
}
const radAlong = (rad, n) => Math.hypot(n[0] * rad[0], n[1] * rad[1], n[2] * rad[2]);
// Side faces in bands of the two rock shades by height (layered stone); faces that look up take the top.
const strata = (step, off = 0) => (nr, fc) => (nr[1] > 0.62 ? 'SceneRockTop' : Math.floor(fc[1] / step + off) & 1 ? 'SceneRockB' : 'SceneRock');
const shadeMat = (mat) => (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : mat);
// One piece of stone: a lumpy ellipsoid round c (radii rad), turned by yaw round the vertical and leaning by lean
// (radians, round its own x axis), split flat by `cuts` random planes, its foot cut flat at floor and, with top,
// its head cut flat there too.
function chunk(m, seed, c, rad, { n = 18, lump = 0.16, cuts = 0, depth = [0.12, 0.32], up = [-0.25, 0.85], floor = 0, top = null, yaw = 0, lean = 0, planes = [], mat = rockMat } = {}) {
  const r = rng(seed);
  let pts = blobPts(r, [0, 0, 0], rad, { n, lump });
  const cut = [];
  for (let i = 0; i < cuts; i++) {
    const a = r() * TAU,
      y = r.range(up[0], up[1]),
      s = Math.sqrt(1 - y * y),
      nn = [Math.cos(a) * s, y, Math.sin(a) * s];
    cut.push([nn, radAlong(rad, nn) * (1 - r.range(depth[0], depth[1]))]);
  }
  pts = clipPts(pts, cut);
  pts = pts.map((p) => {
    let q = lean ? turnAbout(p, [0, 0, 0], [1, 0, 0], lean) : p;
    if (yaw) q = turnAbout(q, [0, 0, 0], [0, 1, 0], yaw);
    return add(q, c);
  });
  const flat = [...planes];
  if (top != null) flat.push([[0, 1, 0], top]);
  if (floor != null) flat.push([[0, -1, 0], -floor]);
  pts = clipPts(pts, flat);
  if (pts.length < 4) return;
  hullInto(m, pts, (nr, fc) => mat(nr, fc, r));
}
// An angular stone: a lump split flat on several sides, sunk a little into the ground.
function angular(seed, rad, cuts = 4, sink = 0.25) {
  const m = new Mesh();
  chunk(m, seed, [0, rad[1] * (1 - sink), 0], rad, { n: 20, lump: 0.2, cuts, depth: [0.15, 0.35] });
  return m;
}
// A smooth, rounded stone: many corners, hardly any lumps.
function roundStone(seed, rad, sink = 0.3) {
  const m = new Mesh();
  const r = rng(seed);
  hullInto(m, blobPts(r, [0, rad[1] * (1 - sink), 0], rad, { n: 34, lump: 0.05, floor: 0 }), (nr, fc) => rockMat(nr, fc, r));
  return m;
}
// A stone split in two along a near-vertical plane, the halves leaning apart with a gap between them.
function splitStone(seed, rad, gap = 1, sink = 0.22) {
  const m = new Mesh();
  const r = rng(seed);
  const pts = blobPts(r, [0, rad[1] * (1 - sink), 0], rad, { n: 26, lump: 0.14 });
  const a = r() * TAU,
    n = norm([Math.cos(a), r.range(-0.1, 0.1), Math.sin(a)]),
    axis = norm(cross(n, [0, 1, 0]));
  for (const s of [-1, 1]) {
    const nn = mul(n, s);
    let half = clipPts(pts, [[nn, 0]]).map((p) => add(p, mul(nn, -gap / 2)));
    // Each half leans away from the split round its foot.
    const foot = mul(nn, -gap / 2 - radAlong(rad, nn) * 0.3);
    half = clipPts(half.map((p) => turnAbout(p, foot, axis, s * r.range(0.06, 0.12))), [[[0, -1, 0], 0]]);
    hullInto(m, half, (nr, fc) => (Math.abs(dot(nr, nn)) > 0.9 && nr[1] < 0.62 ? 'SceneRockB' : rockMat(nr, fc, r)));
  }
  return m;
}
// A row of stones along x, one block long and staying inside it: a border for the road's edge.
function stoneRow(seed, L = 20) {
  const m = new Mesh();
  const r = rng(seed);
  const ws = [];
  for (let t = 0; t < L - 1.6; ) {
    const w = r.range(2.3, 3.3);
    ws.push(w);
    t += w * 0.9;
  }
  const k = (L - 0.5) / ws.reduce((s, w) => s + w * 0.9, 0) / 1.0;
  let x = -L / 2 + 0.25;
  for (const w0 of ws) {
    const w = w0 * Math.min(k, 1.1);
    chunk(m, Math.floor(r() * 1e9), [x + w * 0.45, r.range(0.5, 0.8), r.range(-0.35, 0.35)], [w * 0.5, r.range(1.3, 2), r.range(1.4, 1.8)], { n: 12, cuts: 2, yaw: r.range(-0.25, 0.25), planes: [[[1, 0, 0], L / 2 - 0.1], [[-1, 0, 0], L / 2 - 0.1]] });
    x += w * 0.9;
  }
  return m;
}
// Stones scattered over a patch round the middle: count of them, the biggest about size across.
function scatter(seed, count, R, size, { cuts = 1, n = 10 } = {}) {
  const m = new Mesh();
  const r = rng(seed);
  const at = [];
  for (let i = 0; i < count * 8 && at.length < count; i++) {
    const a = r() * TAU,
      d = R * Math.sqrt(r()),
      s = size * r.range(0.4, 1),
      p = [Math.cos(a) * d, Math.sin(a) * d];
    if (at.some(([q, t]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < (s + t) * 0.42)) continue;
    at.push([p, s]);
    chunk(m, Math.floor(r() * 1e9), [p[0], s * 0.16, p[1]], [s * 0.5, s * 0.34, s * r.range(0.35, 0.5)], { n, cuts, yaw: r() * TAU });
  }
  return m;
}
// Scree: a heap of broken stones, piled up towards one side (+z) where it would lean on a slope.
function scree(seed) {
  const m = new Mesh();
  const r = rng(seed);
  // The heap's height at (x, z): highest at the back, falling away to the front and the sides.
  const top = (x, z) => Math.max(0, 5.2 * (1 - Math.hypot(x / 9, (z - 6) / 13)));
  // A core under the stones, the stones' own colour so gaps show no grass.
  const core = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      x = Math.cos(a) * 8,
      z = 6 + Math.sin(a) * 12;
    core.push([x, 0, Math.min(z, 9)]);
  }
  core.push([0, 4.4, 6], [-3, 3.2, 5], [3, 3.2, 5], [0, 2.4, 0.5], [0, 4, 9]);
  hullInto(m, clipPts(core, [[[0, 0, 1], 9]]), () => 'SceneRockB');
  // Stones over it, bigger towards the foot, each sunk into the heap.
  for (let i = 0; i < 26; i++) {
    const x = r.range(-8, 8),
      z = r.range(-6.5, 9),
      h = top(x, z);
    if (h <= 0 && Math.hypot(x / 9, (z - 6) / 13) > 1.12) continue;
    const s = r.range(1, 1.9) * (1.3 - h / 10);
    chunk(m, Math.floor(r() * 1e9), [x, h + s * 0.15, Math.min(z, 9 - s)], [s, s * 0.62, s * r.range(0.75, 1)], { n: 10, cuts: 2, yaw: r() * TAU, floor: 0 });
  }
  return m;
}
// A standing stone: a tall slab, split flat on its faces, leaning a little.
function menhir(seed, h = 11) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed, [0, h * 0.48, 0], [h * 0.19, h * 0.55, h * 0.12], { n: 18, lump: 0.12, cuts: 3, up: [-0.1, 0.7], lean: r.range(-0.08, 0.08), yaw: r.range(-0.3, 0.3) });
  return m;
}
// A wedge: a stone split by one long slope down to the ground.
function wedge(seed) {
  const m = new Mesh();
  chunk(m, seed, [0, 2.2, 0], [4.8, 3.6, 3.2], { n: 20, cuts: 2, up: [-0.2, 0.3], planes: [[norm([0.8, 0.6, 0.1]), 1.6]] });
  return m;
}
// A flat slab of stone stood up steeply on one edge, its foot buried.
function slab(seed, rad = [4.6, 0.9, 3.4], tilt = 1.02) {
  const m = new Mesh();
  const r = rng(seed);
  const pts = clipPts(blobPts(r, [0, 0, 0], rad, { n: 18, lump: 0.1 }), [[[0, 1, 0], rad[1] * 0.7], [[0, -1, 0], rad[1] * 0.75]]).map((p) =>
    add(turnAbout(p, [0, 0, 0], [0, 0, 1], tilt), [0, rad[0] * Math.sin(tilt) * 0.62, 0]),
  );
  hullInto(m, clipPts(pts, [[[0, -1, 0], 0]]), (nr, fc) => rockMat(nr, fc, r));
  return m;
}
// A boulder with its top worn flat: a table of stone.
function flatTop(seed, rad, top) {
  const m = new Mesh();
  chunk(m, seed, [0, rad[1] * 0.72, 0], rad, { n: 26, lump: 0.12, cuts: 2, up: [-0.2, 0.3], top });
  return m;
}
// A column of stone: bands round a common outline, each from scale s0 at y0 to s1 at y1, so the column runs on
// unbroken with a kink at each band.
function outline(r, R, n = 9, rough = 0.16) {
  const k = [r.range(0, TAU), r.range(0, TAU), r.range(0, TAU)];
  return [...Array(n)].map((_, i) => {
    const a = (i / n) * TAU + r.range(-0.15, 0.15);
    const f = 1 + rough * (0.6 * Math.sin(a * 2 + k[0]) + 0.4 * Math.sin(a * 3 + k[1]) + 0.3 * Math.sin(a * 5 + k[2]));
    return [Math.cos(a) * R[0] * f, Math.sin(a) * R[1] * f];
  });
}
// rough: how far each band's own corners stray from the outline (a share of the radius).
function columnInto(m, at, shape, bands, r = null, rough = 0) {
  const ring = (y, sc, off = [0, 0]) => shape.map(([x, z]) => {
    const k = sc * (1 + (r ? r.range(-rough, rough) : 0));
    return [at[0] + x * k + off[0], at[1] + y, at[2] + z * k + off[1]];
  });
  let below = null;
  for (const [y0, y1, s0, s1, mat, off = [0, 0]] of bands) {
    const lo = below && below.y == y0 && below.s == s0 ? below.pts : ring(y0, s0),
      hi = ring(y1, s1, off);
    below = { y: y1, s: s1, pts: hi };
    hullInto(m, [...lo, ...hi], (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : mat));
  }
}
// A big boulder balanced on a narrow pedestal that pinches in under it.
function balanced(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const shape = outline(r, [2.6, 2.3], 8, 0.12);
  columnInto(m, [0, 0, 0], shape, [
    [0, 1.6, 1.35, 1.05, 'SceneRock'],
    [1.6, 3.6, 1.05, 0.7, 'SceneRockB'],
    [3.6, 5.4, 0.7, 0.62, 'SceneRock'],
  ]);
  chunk(m, seed + 7, [0.5, 5.1 + 3.8, -0.2], [6, 4.4, 5.2], { n: 28, lump: 0.12, cuts: 2, up: [-0.5, 0.6], floor: null, lean: r.range(-0.12, 0.12) });
  return m;
}
// A tall boulder leaning on a lower one.
function leaning(seed) {
  const m = new Mesh();
  chunk(m, seed, [3.4, 2.6, 0.4], [4.6, 3.6, 4.2], { n: 22, cuts: 2 });
  chunk(m, seed + 3, [-1.4, 6, 0], [3.4, 7.5, 3.6], { n: 22, lump: 0.14, cuts: 3, up: [-0.2, 0.6], lean: -0.32, yaw: Math.PI / 2 });
  return m;
}
// Boulders heaped up: four on the ground, two resting in the hollows between them.
function pile(seed) {
  const m = new Mesh();
  const r = rng(seed);
  for (const [x, z, s] of [[-3.6, -1.6, 4.4], [3.2, -2.4, 4], [0.4, 3.4, 4.6], [5.6, 3.4, 2.8]]) chunk(m, Math.floor(r() * 1e9), [x, s * 0.62, z], [s, s * 0.82, s * 0.92], { n: 22, cuts: 2, yaw: r() * TAU });
  chunk(m, Math.floor(r() * 1e9), [-0.4, 6.9, -0.2], [3.9, 3.1, 3.6], { n: 20, cuts: 2, floor: null, yaw: r() * TAU });
  chunk(m, Math.floor(r() * 1e9), [2.8, 6.6, 2.2], [2.5, 2.1, 2.3], { n: 16, cuts: 2, floor: null, yaw: r() * TAU });
  return m;
}
// A rough block of stone: corners worn off, faces near flat. Half sizes h.
function boxPts(r, h, jit = 0.1, edges = 0.25) {
  const out = [];
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        const k = Math.abs(x) + Math.abs(y) + Math.abs(z);
        // Corners and face middles, and only a few edge middles: enough for worn edges at a few dozen triangles.
        if (!k || (k == 2 && r() > edges)) continue;
        const s = k == 3 ? r.range(0.8, 0.94) : k == 2 ? r.range(0.93, 1.03) : r.range(0.98, 1.06);
        out.push([x * h[0] * s + r.range(-jit, jit) * h[0] * (x ? 0.4 : 1), y * h[1] * s + r.range(-jit, jit) * h[1] * (y ? 0.4 : 1), z * h[2] * s + r.range(-jit, jit) * h[2] * (z ? 0.4 : 1)]);
      }
  return out;
}
// One block of stone at c (half sizes h), turned by yaw, cut by planes [n, d] given in place, foot at floor.
function stone(m, seed, c, h, { yaw = 0, jit = 0.1, cuts = 0, floor = 0, top = null, planes = [], mat = rockMat } = {}) {
  const r = rng(seed);
  let pts = boxPts(r, h, jit);
  const cut = [];
  for (let i = 0; i < cuts; i++) {
    // Bevel one edge or corner a little deeper.
    const nn = norm([r.range(-1, 1) / h[0], r.range(-0.3, 1) / h[1], r.range(-1, 1) / h[2]]);
    cut.push([nn, radAlong(h, nn) * r.range(0.78, 0.9)]);
  }
  pts = clipPts(pts, cut).map((p) => add(yaw ? turnAbout(p, [0, 0, 0], [0, 1, 0], yaw) : p, c));
  const flat = [...planes];
  if (top != null) flat.push([[0, 1, 0], top]);
  if (floor != null) flat.push([[0, -1, 0], -floor]);
  pts = clipPts(pts, flat);
  if (pts.length >= 4) hullInto(m, pts, (nr, fc) => mat(nr, fc, r));
}
// A wall of layered stone from a to b at the foot (x, z): bands of rough blocks a layer or so tall, each band a little
// narrower than the one under it, the top worn flat. planes cut its ends flat, so walls set end to end meet face to
// face with their bands in line. h: height; D: depth at the foot.
function wallInto(m, r, a, b, h, D, planes = [], { band = 4.7, piece = 6.8, step = 0.1 } = {}) {
  const bands = Math.max(2, Math.round(h / band)),
    bh = h / bands,
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    yaw = -Math.atan2(dir[1], dir[0]),
    cnt = Math.max(1, Math.round(L / piece));
  for (let k = 0; k < bands; k++) {
    const depth = D * (1 - step * k),
      mat = (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : k & 1 ? 'SceneRockB' : 'SceneRock');
    for (let i = 0; i < cnt; i++) {
      const t = (i + 0.5 + r.range(-0.1, 0.1)) / cnt,
        off = r.range(-0.45, 0.45),
        c = [a[0] + (b[0] - a[0]) * t - dir[1] * off, k * bh + bh / 2, a[1] + (b[1] - a[1]) * t + dir[0] * off];
      stone(m, Math.floor(r() * 1e9), c, [(L / cnt) * r.range(0.62, 0.7), bh * r.range(0.56, 0.64), (depth / 2) * r.range(0.86, 1.06)], {
        yaw,
        floor: k ? null : 0,
        top: k == bands - 1 ? h - r.range(0, 0.7) : null,
        planes,
        mat,
      });
    }
  }
}
const END_X = [[[1, 0, 0], 10], [[-1, 0, 0], 10]];
function cliffWall(seed, L, h, D = 9) {
  const m = new Mesh();
  wallInto(m, rng(seed), [-L / 2 - 2, 0], [L / 2 + 2, 0], h, D, [[[1, 0, 0], L / 2], [[-1, 0, 0], L / 2]]);
  return m;
}
// The same wall turning a corner: in from the -x side of the block to its middle, then out of the +z side.
function cliffCorner(seed, h, D = 9) {
  const m = new Mesh();
  const r = rng(seed);
  wallInto(m, r, [-12, 0], [D / 2, 0], h, D, [[[-1, 0, 0], 10]]);
  wallInto(m, r, [0, -D / 2], [0, 12], h, D, [[[0, 0, 1], 10]]);
  return m;
}
// A shelf of rock in three worn-flat tiers, each set back from the one under it.
function ledge(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const tiers = [[0, 3.4, 11.5, 9, -0.5], [3.4, 7, 8.4, 6.4, 2], [7, 10.2, 5.2, 4.2, 3.6]];
  tiers.forEach(([y0, y1, rx, rz, z], k) => {
    const n = k ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * ((rx * 2) / n) + r.range(-0.6, 0.6);
      stone(m, Math.floor(r() * 1e9), [x, (y0 + y1) / 2 - 0.5, z + r.range(-0.8, 0.8)], [(rx / n) * 1.25, (y1 - y0) / 2 + 0.6, rz * r.range(0.85, 1)], {
        yaw: r.range(-0.2, 0.2),
        jit: 0.12,
        top: y1 - r.range(0, 0.35),
        floor: k ? y0 - 1.2 : 0,
        mat: shadeMat(k & 1 ? 'SceneRockB' : 'SceneRock'),
      });
    }
  });
  return m;
}
// An overhang: a mass of layered rock with a great slab on top jutting out over the -z side.
function overhang(seed) {
  const m = new Mesh();
  const r = rng(seed);
  wallInto(m, r, [-11, 2.6], [11, 2.6], 10.4, 9.4, END_X);
  // The slab: its back half lies on the mass, its front reaches 6 past the mass's face.
  for (const x of [-5, 5])
    stone(m, Math.floor(r() * 1e9), [x, 11.6, -0.4], [5.6, 1.9, 7.6], { yaw: r.range(-0.12, 0.12), jit: 0.12, floor: 9.9, planes: END_X, mat: shadeMat('SceneRockB') });
  return m;
}
// A hoodoo: a column of soft rock in worn bands, pinched in and out as it rises, under a hard cap stone.
function hoodooInto(m, seed, at, h) {
  const r = rng(seed);
  const k = (h / 14) ** 0.35,
    shape = outline(r, [2.2 * k, 2 * k], 8, 0.14),
    segs = Math.max(3, Math.round(h / 2.4)),
    sh = (h - 0.6) / segs,
    w = [...Array(segs + 1)].map((_, i) => (i % 2 ? 0.84 : 1) * (1 - (i / segs) * 0.38) * r.range(0.94, 1.06));
  w[0] = 1.25;
  columnInto(m, at, shape, [...Array(segs)].map((_, i) => [i * sh, (i + 1) * sh, w[i], w[i + 1], i % 3 == 1 ? 'SceneRockB' : 'SceneRock']), r, 0.05);
  stone(m, Math.floor(r() * 1e9), [at[0] + r.range(-0.3, 0.3), at[1] + h - 0.1, at[2]], [2.7 * k, 0.8, 2.4 * k], { yaw: r() * TAU, jit: 0.14, floor: null, mat: shadeMat('SceneRockB') });
}
function hoodoo(seed, h) {
  const m = new Mesh();
  const r = rng(seed);
  hoodooInto(m, seed, [0, 0, 0], h);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + r.range(-0.5, 0.5),
      d = r.range(3.4, 4.4);
    chunk(m, Math.floor(r() * 1e9), [Math.cos(a) * d, 0.5, Math.sin(a) * d], [r.range(0.9, 1.5), r.range(0.7, 1.1), r.range(0.8, 1.3)], { n: 10, cuts: 1 });
  }
  return m;
}
function hoodoos(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 0.2, 0], [10, 2.2, 8], { n: 18, lump: 0.08, cuts: 2, up: [0.5, 0.9] });
  for (const [x, z, h] of [[-4.5, -1.5, 16], [2.5, -3, 12], [5.5, 3, 9.5], [-1.5, 4, 13.5], [-6.5, 4.5, 8]]) hoodooInto(m, Math.floor(r() * 1e9), [x, 1.2, z], h);
  return m;
}
// A butte: a steep, flat-topped hill of banded rock standing on a skirt of scree, its sides broken into buttresses.
function butte(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const shape = outline(r, [10.6, 8.8], 16, 0.3);
  columnInto(m, [0, 0, 0], shape, [
    [0, 3.2, 1.4, 1.04, 'SceneRockB'],
    [3.2, 7.4, 1.0, 0.98, 'SceneRock'],
    [7.4, 8.8, 0.98, 0.96, 'SceneRockB', [0.2, -0.1]],
    [8.8, 12.6, 0.96, 0.92, 'SceneRock', [0.3, 0]],
  ], r, 0.07);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r.range(-0.3, 0.3),
      s = r.range(1.4, 2.4);
    chunk(m, Math.floor(r() * 1e9), [Math.cos(a) * 15.6, s * 0.35, Math.sin(a) * 13], [s, s * 0.75, s * 0.9], { n: 12, cuts: 1 });
  }
  return m;
}
// Basalt columns: six-sided pillars packed side by side, their tops worn at slight angles. heightAt(x, z) gives each
// column's height (give or take jitter); columns whose middle falls outside inside(x, z) are left out. Neighbours
// overlap a little: a hairline slit between two columns caught a car's nose and threw it a hundred units up.
function basalt(seed, inside, heightAt, jitter = 0.7) {
  const m = new Mesh();
  const r = rng(seed);
  const R = 1.5,
    W = 2.55;
  for (let q = -8; q <= 8; q++)
    for (let s = -8; s <= 8; s++) {
      const x = W * (q + s / 2),
        z = W * s * (Math.sqrt(3) / 2);
      if (!inside(x, z)) continue;
      const h = Math.max(0.8, heightAt(x, z) + r.range(-jitter, jitter));
      const tn = norm([r.range(-0.14, 0.14), 1, r.range(-0.14, 0.14)]),
        pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + Math.PI / 6,
          px = x + Math.cos(a) * R,
          pz = z + Math.sin(a) * R;
        pts.push([px, 0, pz], [px, h - (tn[0] * (px - x) + tn[2] * (pz - z)) / tn[1], pz]);
      }
      const side = (q + s * 2) % 3 == 0 ? 'SceneRockB' : 'SceneRock';
      hullInto(m, pts, (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : side));
    }
  return m;
}
// A ridge of jagged rock along x, two blocks long: tall broken shards leaning this way and that over a rubble spine.
function ridge(seed) {
  const m = new Mesh();
  const r = rng(seed);
  for (let x = -18.5; x <= 18.5; x += r.range(3.4, 4.4)) {
    const peak = 4 + 6 * Math.sin(((x + 21) / 42) * Math.PI) ** 1.4 + r.range(-1.5, 1.5);
    chunk(m, Math.floor(r() * 1e9), [x, peak * 0.48, r.range(-0.8, 0.8)], [r.range(2.2, 3.2), peak * 0.56, r.range(1.8, 2.6)], {
      n: 16,
      cuts: 3,
      up: [-0.1, 0.8],
      lean: r.range(-0.25, 0.25),
      yaw: r.range(-0.35, 0.35),
      mat: strata(2.8),
    });
  }
  for (let x = -17; x <= 17; x += r.range(4.5, 6)) chunk(m, Math.floor(r() * 1e9), [x, 0.8, r.range(-1, 1)], [r.range(3, 4), r.range(1.6, 2.4), r.range(2.6, 3.4)], { n: 12, cuts: 2, yaw: r() * TAU });
  return m;
}
// A natural bridge: a thick deck of layered rock on two piers, clear underneath across the middle block.
function naturalBridge(seed) {
  const m = new Mesh();
  const r = rng(seed);
  for (const s of [-1, 1]) wallInto(m, r, [s * 14, -6], [s * 14, 6], 12, 7.6, [[[-s, 0, 0], -10.4]], { band: 4, piece: 6, step: 0.04 });
  for (const z of [-3, 3])
    for (const x of [-13, 0, 13])
      stone(m, Math.floor(r() * 1e9), [x, 14, z + r.range(-0.3, 0.3)], [x ? 6.2 : 7.6, 2.8, 3.6], { yaw: r.range(-0.08, 0.08), jit: 0.12, floor: x ? 10 : 11.2, top: 16.6 + r.range(0, 0.5), mat: (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : nr[1] < -0.5 ? 'SceneRockB' : 'SceneRock') });
  return m;
}
// A rock tunnel over one block of road along z: walls of layered rock either side of a 21-wide opening and a roof 12
// up, all flat where they face the road. Its ends are cut flat at the block's edges, so tunnels set end to end run on.
function tunnel(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const ends = [[[0, 0, 1], 10], [[0, 0, -1], 10]];
  for (const s of [-1, 1]) wallInto(m, r, [s * 14.4, -12], [s * 14.4, 12], 12.4, 7.6, [...ends, [[-s, 0, 0], -10.6]], { band: 4.2, piece: 7, step: 0.04 });
  for (const z of [-6.6, 0, 6.6])
    for (const x of [-10.5, 0, 10.5])
      stone(m, Math.floor(r() * 1e9), [x, 14.6, z + r.range(-0.3, 0.3)], [x ? 7 : 6.6, 2.9, 4], { yaw: r.range(-0.1, 0.1), jit: 0.12, floor: 12, planes: ends, mat: (nr) => (nr[1] > 0.62 ? 'SceneRockTop' : nr[1] < -0.5 ? 'SceneRockB' : 'SceneRock') });
  return m;
}
// A ring of standing stones.
function standingStones(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const N = 8,
    R = 9.5;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + r.range(-0.12, 0.12),
      h = r.range(6.5, 10);
    chunk(m, Math.floor(r() * 1e9), [Math.cos(a) * R, h * 0.47, Math.sin(a) * R], [1.9, h * 0.55, 1.1], { n: 16, lump: 0.1, cuts: 3, up: [-0.1, 0.6], yaw: -a + Math.PI / 2, lean: r.range(-0.1, 0.1) });
  }
  // One fallen stone across the ring.
  chunk(m, Math.floor(r() * 1e9), [1.5, 0.8, 2], [4.6, 1.2, 1.8], { n: 14, cuts: 2, yaw: 0.7 });
  return m;
}
// A crag: tall broken shards of rock leaning out from a common foot.
function crag(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 2.4, 0], [7.4, 4, 6.6], { n: 20, cuts: 3 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + r.range(-0.3, 0.3),
      d = r.range(1.2, 3.6),
      h = r.range(7, 15) * (i ? 1 : 1.25);
    chunk(m, Math.floor(r() * 1e9), [Math.cos(a) * d, h * 0.5, Math.sin(a) * d], [r.range(1.8, 2.7), h * 0.55, r.range(1.4, 2)], {
      n: 16,
      cuts: 3,
      up: [-0.1, 0.8],
      yaw: -a,
      lean: r.range(0.08, 0.26),
      mat: strata(3),
    });
  }
  return m;
}

// Crystals: six-sided prisms with a pointed end, standing out of a base of rock. Facets alternate light and dark,
// so each one reads as a gem in any colour.
function crystalInto(m, base, dir, L, w, { tip = 0.26, spin = 0 } = {}) {
  dir = norm(dir);
  const side = norm(Math.abs(dir[1]) > 0.9 ? cross(dir, [1, 0, 0]) : cross(dir, [0, 1, 0])),
    side2 = cross(dir, side);
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const q = (k / 6) * TAU + spin,
      o = add(mul(side, Math.cos(q)), mul(side2, Math.sin(q)));
    pts.push(add(base, mul(o, w)), add(add(base, mul(dir, L * (1 - tip))), mul(o, w * 0.94)));
  }
  pts.push(add(base, mul(dir, L)));
  hullInto(m, pts, (nr) => {
    if (dot(nr, dir) > 0.3) return 'SceneIce';
    const q = Math.atan2(dot(nr, side2), dot(nr, side)) - spin;
    return Math.round(q / (TAU / 6) + 6) % 2 ? 'SceneIceB' : 'SceneIce';
  });
}
// A cluster of crystals out of a low rock: count of them, lengths in len, widths in wid, leaning up to lean (radians).
function clusterInto(m, r, at, count, len, wid, lean, spread = 0.8) {
  for (let i = 0; i < count; i++) {
    const a = r() * TAU,
      t = i ? r.range(0.15, lean) : r.range(0, 0.12),
      d = i ? r.range(0.2, spread) : 0;
    const dir = [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)];
    crystalInto(m, [at[0] + Math.cos(a) * d, at[1], at[2] + Math.sin(a) * d], dir, r.range(...len) * (i ? 1 : 1.25), r.range(...wid), { spin: r() * TAU });
  }
}
function crystalCluster(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 0.9, 0], [4.2, 1.8, 3.6], { n: 18, cuts: 2 });
  clusterInto(m, r, [0, 1.2, 0], 12, [3.5, 9.5], [0.6, 1.3], 0.75, 2.2);
  return m;
}
function crystalBig(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 1.2, 0], [5, 2.2, 4.4], { n: 18, cuts: 3 });
  crystalInto(m, [0, 1, 0], [0.18, 1, 0.08], 19, 2.6, { tip: 0.2, spin: 0.3 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + r.range(-0.3, 0.3),
      t = r.range(0.35, 0.8);
    crystalInto(m, [Math.cos(a) * 2, 1.3, Math.sin(a) * 2], [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)], r.range(4, 9), r.range(0.7, 1.2), { spin: r() * TAU });
  }
  return m;
}
function crystalPillar(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 0.8, 0], [4, 1.6, 3.6], { n: 16, cuts: 2 });
  crystalInto(m, [0, 0.6, 0], [0, 1, 0], 14, 2.3, { tip: 0.06, spin: 0.2 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + r.range(-0.4, 0.4),
      t = r.range(0.4, 0.7);
    crystalInto(m, [Math.cos(a) * 2.2, 1, Math.sin(a) * 2.2], [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)], r.range(2.5, 5), r.range(0.5, 0.9), { tip: 0.12, spin: r() * TAU });
  }
  return m;
}
function crystalsSmall(seed) {
  const m = new Mesh();
  const r = rng(seed);
  chunk(m, seed + 1, [0, 0.4, 0], [1.8, 0.9, 1.6], { n: 12, cuts: 1 });
  clusterInto(m, r, [0, 0.5, 0], 5, [1.6, 3.6], [0.32, 0.6], 0.7, 0.7);
  return m;
}
// A geode: a broken ring of rock round a hollow full of crystals.
function geode(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const N = 9,
    R = 5.6;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU,
      h = i == 2 || i == 3 ? r.range(1.6, 2.4) : r.range(3, 4.6);
    chunk(m, Math.floor(r() * 1e9), [Math.cos(a) * R, h * 0.5, Math.sin(a) * R], [2.5, h * 0.6, 2], { n: 14, cuts: 3, up: [-0.2, 0.6], yaw: -a + Math.PI / 2, lean: -0.22 });
  }
  chunk(m, seed + 1, [0, 0.4, 0], [5.6, 1, 5.2], { n: 16, lump: 0.08, top: 0.9 });
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU,
      d = r.range(0.4, 4),
      t = r.range(0.1, 0.55),
      out = [Math.cos(a), 0, Math.sin(a)];
    crystalInto(m, [out[0] * d, 0.7, out[2] * d], [out[0] * Math.sin(t), Math.cos(t), out[2] * Math.sin(t)], r.range(1.8, 4.8) * (1.2 - d / 8), r.range(0.4, 0.8), { spin: r() * TAU });
  }
  return m;
}
// A boulder split open by crystals growing out of it.
function crystalBoulder(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const c = [0, 3.6, 0];
  chunk(m, seed + 1, c, [5.4, 4.4, 4.8], { n: 24, cuts: 3 });
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU,
      t = r.range(0.2, 1.05),
      dir = [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)],
      base = add(c, [dir[0] * 2.4, dir[1] * 2, dir[2] * 2.2]);
    crystalInto(m, base, dir, r.range(4.5, 8), r.range(0.6, 1.1), { spin: r() * TAU });
  }
  return m;
}
// Small crystal clusters scattered over a block.
function crystalField(seed) {
  const m = new Mesh();
  const r = rng(seed);
  const at = [];
  while (at.length < 7) {
    const p = [r.range(-8, 8), r.range(-8, 8)];
    if (at.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 5)) continue;
    at.push(p);
    const s = r.range(0.7, 1.2);
    chunk(m, Math.floor(r() * 1e9), [p[0], 0.4 * s, p[1]], [1.7 * s, 0.9 * s, 1.5 * s], { n: 12, cuts: 1 });
    clusterInto(m, r, [p[0], 0.5 * s, p[1]], 4, [1.6 * s, 4.4 * s], [0.3 * s, 0.6 * s], 0.7, 0.7 * s);
  }
  return m;
}

// ---- the set ------------------------------------------------------------------------------------------------------
// The editor's Scenery category (build.js family Scenery), one tab per kind with headings inside.
function buildScenery() {
  const out = [];
  // put(name, label, tab, heading, mesh): no surface of its own, so a wheel on one grips like stock road.
  const put = (name, label, tab, sub, mesh) => out.push({ name: 'Scenery' + name, label, tab, sub, surface: 'Scenery', mesh, u: null });
  put('RockSmall', 'Rock, small', 'Rocks', 'Rocks', rock(11, [2.2, 1.6, 1.9], { n: 18 }));
  put('Rock', 'Rock', 'Rocks', 'Rocks', rock(12, [4, 3, 3.4]));
  put('RockFlat', 'Rock, flat', 'Rocks', 'Rocks', rock(13, [8, 2.2, 6.5], { n: 22, sink: 0.4 }));
  put('Boulder', 'Boulder', 'Rocks', 'Boulders', rock(14, [7, 5.6, 6.2], { n: 28 }));
  put('BoulderBig', 'Boulder, big', 'Rocks', 'Boulders', rock(15, [12, 9, 10.5], { n: 32 }));
  {
    // A spire: a tall narrow rock leaning on a wider foot.
    const m = new Mesh();
    rockInto(m, 16, [5.5, 6, 5], { n: 20, sink: 0.3 });
    rockInto(m, 116, [3.6, 12, 3.2], { n: 16, lump: 0.25, sink: 0.05, at: [0.6, 0, -0.4] });
    put('RockSpire', 'Rock spire', 'Rocks', 'Boulders', m);
  }
  {
    const m = new Mesh();
    const r = rng(17);
    for (const [x, z, s] of [[0, 0, 4.5], [5.5, 2, 3], [-4.5, 3, 2.6], [2, -4.2, 2.2], [-2.5, -3, 1.6], [7, -2.5, 1.5]]) rockInto(m, Math.floor(r() * 1e9), [s * r.range(1, 1.2), s * 0.8, s], { n: 18, at: [x, 0, z] });
    put('Rocks', 'Rocks, group', 'Rocks', 'Rocks', m);
  }
  {
    const m = new Mesh();
    const r = rng(18);
    for (const [x, z, sx, sy, sz] of [[0, 0, 9, 13, 7], [-9, 2, 7, 9, 6], [9, 1.5, 8, 10, 6.5], [-15, 3, 5, 6, 5], [15, 3, 5, 5, 4.5]]) rockInto(m, Math.floor(r() * 1e9), [sx, sy, sz], { n: 26, lump: 0.2, sink: 0.15, at: [x, 0, z] });
    put('Cliff', 'Cliff', 'Rocks', 'Formations', m);
  }
  put('Mesa', 'Mesa', 'Rocks', 'Formations', mesa(19));
  put('RockArch', 'Rock arch', 'Rocks', 'Formations', rockArch(20));
  put('Crystals', 'Ice crystals', 'Rocks', 'Crystals', crystals(21));
  put('TreeSmall', 'Tree, small', 'Trees', 'Broadleaf trees', tree(31, { h: 5.5, R: 5 }));
  put('Tree', 'Tree', 'Trees', 'Broadleaf trees', tree(32, { h: 8, R: 8, lean: [1.2, 0.4] }));
  put('TreeBig', 'Tree, big', 'Trees', 'Broadleaf trees', tree(33, { h: 11, R: 12, lean: [-1.5, 1] }));
  put('TreeHuge', 'Tree, huge', 'Trees', 'Broadleaf trees', tree(34, { h: 14, R: 16, H: 12, lean: [2, -1], lobes: 5 }));
  put('TreeBent', 'Tree, bent', 'Trees', 'Broadleaf trees', tree(35, { h: 10, R: 9, lean: [4.5, 0.5], lobes: 3 }));
  put('TreeTall', 'Tree, tall', 'Trees', 'Broadleaf trees', tree(36, { h: 7, R: 5, H: 12, lobes: 3, tall: true, moundR: 3 }));
  put('PineSmall', 'Pine, small', 'Trees', 'Pines', pine(41, { h: 11, R: 3.6, tiers: 3 }));
  put('Pine', 'Pine', 'Trees', 'Pines', pine(42, { h: 19, R: 5.5, tiers: 4 }));
  put('PineTall', 'Pine, tall', 'Trees', 'Pines', pine(43, { h: 29, R: 7, tiers: 5 }));
  put('Palm', 'Palm', 'Trees', 'Other trees', palm(44, 15));
  put('TreeDead', 'Dead tree', 'Trees', 'Other trees', deadTree(45, 13));
  put('BushSmall', 'Bush, small', 'Plants', 'Bushes', bush(51, 1.8));
  put('Bush', 'Bush', 'Plants', 'Bushes', bush(52, 3.4));
  put('BushBig', 'Bush, big', 'Plants', 'Bushes', bush(53, 5.5));
  put('Tuft', 'Tall grass', 'Plants', 'Grass', tuft(54, 1.2, 2.4));
  put('Cactus', 'Cactus', 'Plants', 'Cacti', cactus(55, 10, 2));
  put('CactusSmall', 'Cactus, small', 'Plants', 'Cacti', cactus(56, 5.5, 1));
  put('Log', 'Log', 'Plants', 'Fallen wood', log(57, 9, 1.1));
  put('Cabin', 'Cabin', 'Buildings', 'Houses', cabin(10, 13, 6, 4.5));
  put('House', 'House', 'Buildings', 'Houses', cabin(12, 16, 9.5, 5.5, { wall: 'SceneWall', storeys: 2 }));
  put('Windmill', 'Windmill', 'Buildings', 'Landmarks', windmill(61));
  put('Ruin', 'Ruined tower', 'Buildings', 'Landmarks', ruin(62));
  put('Lighthouse', 'Lighthouse', 'Buildings', 'Landmarks', lighthouse());
  put('Stand', 'Grandstand', 'Buildings', 'Stands', stand());
  put('Fence', 'Fence', 'Roadside', 'Fences and walls', fence());
  put('StoneWall', 'Stone wall', 'Roadside', 'Fences and walls', stoneWall(71));
  put('Lamp', 'Lamp post', 'Roadside', 'Lamps and flags', lamp());
  put('Flag', 'Flag', 'Roadside', 'Lamps and flags', flag());
  // Tall things, added later (new blocks go last, so the ones above keep their place in the block file).
  put('WaterTower', 'Water tower', 'Buildings', 'Landmarks', grounded(waterTower()));
  put('Church', 'Church', 'Buildings', 'Landmarks', church());
  put('ClockTower', 'Clock tower', 'Buildings', 'Landmarks', clockTower());
  put('Watchtower', 'Watchtower', 'Buildings', 'Landmarks', grounded(watchtower()));
  put('Keep', 'Stone tower', 'Buildings', 'Landmarks', keep());
  put('Silos', 'Silos', 'Buildings', 'Landmarks', silos());
  put('RadioMast', 'Radio mast', 'Buildings', 'Landmarks', grounded(radioMast()));
  put('WindTurbine', 'Wind turbine', 'Buildings', 'Landmarks', windTurbine());
  put('Obelisk', 'Obelisk', 'Buildings', 'Landmarks', obelisk());
  put('RockPinnacle', 'Rock pinnacle', 'Rocks', 'Formations', pinnacle(81));
  put('IceSpire', 'Ice spire', 'Rocks', 'Crystals', grounded(iceSpire(82)));
  put('TreeGiant', 'Tree, giant', 'Trees', 'Broadleaf trees', tree(83, { h: 22, R: 17, H: 15, lean: [1.5, 1], lobes: 6 }));
  put('PineGiant', 'Pine, giant', 'Trees', 'Pines', pine(84, { h: 46, R: 10, tiers: 7 }));
  // More rocks, boulders, formations and crystals (added later again, so last).
  put('Pebbles', 'Pebbles', 'Rocks', 'Rocks', scatter(201, 14, 7, 2.2));
  put('RockAngular', 'Rock, angular', 'Rocks', 'Rocks', angular(202, [3.6, 2.8, 3.2]));
  put('RockRound', 'Rock, round', 'Rocks', 'Rocks', roundStone(203, [3.4, 2.4, 2.9]));
  put('RockSlab', 'Rock, slab', 'Rocks', 'Rocks', slab(204));
  put('RockSplit', 'Rock, split', 'Rocks', 'Rocks', splitStone(205, [3.8, 3, 3.4], 0.7));
  put('RockWedge', 'Rock, wedge', 'Rocks', 'Rocks', wedge(206));
  put('StandingStone', 'Standing stone', 'Rocks', 'Rocks', menhir(207, 11));
  put('Scree', 'Scree', 'Rocks', 'Rocks', scree(208));
  put('RockRow', 'Rocks, row', 'Rocks', 'Rocks', stoneRow(209));
  put('BoulderRound', 'Boulder, round', 'Rocks', 'Boulders', roundStone(211, [6.6, 5.2, 6], 0.28));
  put('BoulderAngular', 'Boulder, angular', 'Rocks', 'Boulders', angular(212, [7.2, 5.8, 6.4], 5));
  put('BoulderFlat', 'Boulder, flat top', 'Rocks', 'Boulders', flatTop(213, [7.4, 5.6, 6.6], 7.2));
  put('BoulderSplit', 'Boulder, split', 'Rocks', 'Boulders', splitStone(214, [7, 6, 6.4], 1.4));
  put('BoulderBalanced', 'Boulder, balanced', 'Rocks', 'Boulders', balanced(215));
  put('BoulderLeaning', 'Boulder, leaning', 'Rocks', 'Boulders', leaning(216));
  put('BoulderPile', 'Boulders, pile', 'Rocks', 'Boulders', pile(217));
  put('BoulderHuge', 'Boulder, huge', 'Rocks', 'Boulders', angular(218, [16, 12, 14], 4, 0.3));
  put('CliffWall', 'Cliff wall', 'Rocks', 'Formations', cliffWall(221, 20, 14));
  put('CliffWallLong', 'Cliff wall, long', 'Rocks', 'Formations', cliffWall(222, 40, 14));
  put('CliffWallTall', 'Cliff wall, tall', 'Rocks', 'Formations', cliffWall(223, 20, 25, 11));
  put('CliffCorner', 'Cliff wall, corner', 'Rocks', 'Formations', cliffCorner(224, 14));
  put('Ledge', 'Rock ledge', 'Rocks', 'Formations', ledge(225));
  put('Overhang', 'Overhang', 'Rocks', 'Formations', overhang(226));
  put('Hoodoo', 'Hoodoo', 'Rocks', 'Formations', hoodoo(227, 14));
  put('Hoodoos', 'Hoodoos', 'Rocks', 'Formations', hoodoos(228));
  put('Butte', 'Butte', 'Rocks', 'Formations', butte(229));
  put('Basalt', 'Basalt columns', 'Rocks', 'Formations', basalt(230, (x, z) => Math.hypot(x, z * 1.1) < 9, (x, z) => 6.5 + z * 0.45 + 2.5 * Math.cos(x * 0.3)));
  put('BasaltSteps', 'Basalt steps', 'Rocks', 'Formations', basalt(231, (x, z) => Math.abs(x) < 9.2 && Math.abs(z) < 9.2, (x, z) => 1.3 + Math.floor((z + 10) / 4.4) * 1.3, 0.25));
  put('Ridge', 'Rock ridge', 'Rocks', 'Formations', ridge(232));
  put('NaturalBridge', 'Natural bridge', 'Rocks', 'Formations', naturalBridge(233));
  put('Tunnel', 'Rock tunnel', 'Rocks', 'Formations', tunnel(234));
  put('StandingStones', 'Standing stones', 'Rocks', 'Formations', standingStones(235));
  put('Crag', 'Crag', 'Rocks', 'Formations', crag(236));
  put('CrystalCluster', 'Crystal cluster', 'Rocks', 'Crystals', crystalCluster(241));
  put('CrystalBig', 'Crystal, big', 'Rocks', 'Crystals', crystalBig(242));
  put('CrystalPillar', 'Crystal pillar', 'Rocks', 'Crystals', crystalPillar(243));
  put('CrystalsSmall', 'Crystals, small', 'Rocks', 'Crystals', crystalsSmall(244));
  put('Geode', 'Crystal geode', 'Rocks', 'Crystals', geode(245));
  put('CrystalBoulder', 'Crystal boulder', 'Rocks', 'Crystals', crystalBoulder(246));
  put('CrystalField', 'Crystal field', 'Rocks', 'Crystals', crystalField(247));
  // Bare twins, for the editor's Grass on rocks toggle: every block with grass on its rock tops (SceneRockTop) gets a
  // hidden copy with bare rock there (SceneRockBare). The triangles are the same, so the block file holds them once
  // (build.js stores identical chunks once); only the top faces' material differs.
  for (const p of [...out]) {
    if (!p.mesh.byMat.has('SceneRockTop')) continue;
    const mesh = new Mesh();
    for (const [mat, l] of p.mesh.byMat) mesh.byMat.set(mat == 'SceneRockTop' ? 'SceneRockBare' : mat, l);
    mesh.tris = p.mesh.tris;
    mesh.soft = p.mesh.soft;
    out.push({ ...p, name: p.name + 'Bare', label: p.label + ', bare', mesh, hidden: true, bareOf: p.name });
  }
  return out;
}

module.exports = { buildScenery, hull };
