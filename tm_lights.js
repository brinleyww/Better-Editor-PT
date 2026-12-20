// Night lights: the lit faces of Better Editor scenery (lamp posts, house and tower windows, the lighthouse's lamp room:
// the SceneWindow paint) glow as it gets dark, and light the blocks and the ground around them. The same file is Better
// Editor's tm_lights.js and Not So Weekly Shorts' mod/nsws_nightlights.js: keep them identical.
// No three.js lights are added (their count is part of every shader program's key, so a lamp coming into view would
// rebuild them all): the block and ground materials get a short loop over the nearest lamps instead, fed by uniforms.
// Coloured lights (the festive blocks' bulbs and firework sparks: TINT_HEX) glow in their own colour and light nothing.
(function () {
  'use strict';
  const KEY_HEX = '#ffd98a'; // SceneWindow (BE tools/blocks/build.js); no colour slot repaints it
  const TINT_HEX = ['#ff3b30', '#35e06a', '#3d8bff']; // FestBulbRed, FestBulbGreen, FestBulbBlue (the same file)
  const MAX_DRAWN = 12; // lamps the materials light at once
  const MAX_NEAR = 24; // lamps kept for the page's own effects (Prism's halos), nearest first
  const RANGE = 300; // lamps further than this from the camera are left out
  const PER_PART = 8;
  const LIGHT = [1.7, 1.2, 0.62]; // a lamp's light: the paint's colour, a little whiter

  const key = [1, 0.694, 0.254];
  // the same colours as the renderer has them (linear), so they are right before the first part is built
  const linear = (hex) => [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const tints = new Float32Array(TINT_HEX.flatMap(linear));
  const U = {
    nlGlow: { value: 0 },
    nlKey: { value: key },
    nlTint: { value: tints },
    nlCount: { value: 0 },
    nlPos: { value: new Float32Array(MAX_DRAWN * 4) },
    nlCol: { value: new Float32Array(MAX_DRAWN * 3) },
  };

  const VERT_DECL = 'varying vec3 nlWorld;\nvoid main() {';
  const VERT_BODY = `#include <project_vertex>
    {
      vec4 nlAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        nlAt = instanceMatrix * nlAt;
      #endif
      nlWorld = (modelMatrix * nlAt).xyz;
    }`;
  const FRAG_DECL = `varying vec3 nlWorld;
    uniform float nlGlow;
    uniform vec3 nlKey;
    uniform vec3 nlTint[${TINT_HEX.length}];
    uniform int nlCount;
    uniform vec4 nlPos[${MAX_DRAWN}];
    uniform vec3 nlCol[${MAX_DRAWN}];
    void main() {`;
  const FRAG_BODY = `#include <emissivemap_fragment>
    if (nlGlow > 0.0) {
      bool nlLit = false;
      bool nlOwn = false;
      #ifdef USE_COLOR
        vec3 nlOff = vColor.rgb - nlKey;
        nlLit = dot(nlOff, nlOff) < 0.0005;
        for (int nlT = 0; nlT < ${TINT_HEX.length}; nlT++) {
          vec3 nlD = vColor.rgb - nlTint[nlT];
          if (dot(nlD, nlD) < 0.0005) nlOwn = true;
        }
      #endif
      if (nlLit) {
        // a warm pane, kept under white so it stays yellow where nothing blooms it
        totalEmissiveRadiance += vec3(1.12, 0.86, 0.46) * nlGlow;
      } else if (nlOwn) {
        // a coloured bulb: its own colour, lit from inside
        #ifdef USE_COLOR
          totalEmissiveRadiance += vColor.rgb * (1.15 * nlGlow);
        #endif
      } else if (nlCount > 0) {
        vec3 nlN = normalize(cross(dFdx(nlWorld), dFdy(nlWorld)));
        if (dot(nlN, nlWorld - cameraPosition) > 0.0) nlN = -nlN;
        vec3 nlSum = vec3(0.0);
        for (int nlI = 0; nlI < ${MAX_DRAWN}; nlI++) {
          if (nlI >= nlCount) break;
          vec3 nlTo = nlPos[nlI].xyz - nlWorld;
          float nlD2 = dot(nlTo, nlTo), nlR = nlPos[nlI].w;
          if (nlD2 >= nlR * nlR) continue;
          float nlA = 1.0 - nlD2 / (nlR * nlR);
          float nlF = max(dot(nlN, nlTo) * inversesqrt(nlD2 + 0.0001), 0.0);
          nlSum += nlCol[nlI] * (nlA * nlA * (0.22 + 0.78 * nlF) / (1.0 + nlD2 * 0.008));
        }
        totalEmissiveRadiance += diffuseColor.rgb * nlSum;
      }
    }`;

  // Before the renderer's addMaterial: it wraps the material's onBeforeCompile as it is then.
  function patch(material) {
    if (!material || material.userData.nightLights) return material;
    material.userData.nightLights = true;
    const before = material.onBeforeCompile;
    material.onBeforeCompile = function (shader, renderer) {
      before && before.call(this, shader, renderer);
      if (!shader.fragmentShader.includes('#include <emissivemap_fragment>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
      Object.assign(shader.uniforms, U);
      shader.vertexShader = shader.vertexShader.replace('void main() {', VERT_DECL).replace('#include <project_vertex>', VERT_BODY);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', FRAG_DECL).replace('#include <emissivemap_fragment>', FRAG_BODY);
    };
    return material;
  }

  // ---- where the lamps are ------------------------------------------------------------------------------------------
  // A part's lamps in its own frame, from its triangles (pos, col: three corners each, as TM.renderArrays gives them) and
  // the colour its SceneWindow faces got: [x, y, z, radius, strength] each, or null. Faces within reach of each other
  // are one lamp. A pane on a wall (a thin box) shines from just outside the wall; a lamp head shines all round.
  function lightsOf(pos, col, rgb) {
    const k = rgb(KEY_HEX),
      groups = [];
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i += 3) for (let a = 0; a < 3; a++) ((lo[a] = Math.min(lo[a], pos[i + a])), (hi[a] = Math.max(hi[a], pos[i + a])));
    for (let i = 0; i + 8 < pos.length; i += 9) {
      if (Math.abs(col[i] - k[0]) + Math.abs(col[i + 1] - k[1]) + Math.abs(col[i + 2] - k[2]) > 0.01) continue;
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2],
        vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2],
        area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2,
        c = [0, 1, 2].map((a) => (pos[i + a] + pos[i + 3 + a] + pos[i + 6 + a]) / 3);
      let g = groups.find((g) => Math.hypot(g.c[0] / g.area - c[0], g.c[1] / g.area - c[1], g.c[2] / g.area - c[2]) < 2.6);
      if (!g) groups.push((g = { c: [0, 0, 0], area: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
      const w = Math.max(area, 1e-4);
      g.area += w;
      for (let a = 0; a < 3; a++) {
        g.c[a] += c[a] * w;
        for (let j = 0; j < 9; j += 3) ((g.lo[a] = Math.min(g.lo[a], pos[i + j + a])), (g.hi[a] = Math.max(g.hi[a], pos[i + j + a])));
      }
    }
    if (!groups.length) return null;
    groups.sort((a, b) => b.area - a.area);
    const out = [];
    for (const g of groups.slice(0, PER_PART)) {
      const p = g.c.map((v) => v / g.area),
        size = [0, 1, 2].map((a) => g.hi[a] - g.lo[a]);
      let wide = 1.35;
      for (const a of [0, 2]) {
        const b = 2 - a;
        if (size[a] < 0.5 && size[b] > 0.8 && size[1] > 0.8) {
          p[a] += (p[a] >= (lo[a] + hi[a]) / 2 ? 1 : -1) * 0.9;
          wide = 1;
        }
      }
      const radius = Math.min(80, Math.max(16, (13 + 6 * Math.sqrt(g.area)) * wide));
      out.push(p[0], p[1], p[2], radius, Math.min(2.4, 0.9 + radius / 45));
    }
    return new Float32Array(out);
  }
  // A part's mesh as it is built: keeps its lamps on the geometry the track's meshes share.
  function geometry(geom, pos, col, rgb) {
    const l = lightsOf(pos, col, rgb);
    if (l) geom.userData.nightLights = l;
    const k = rgb(KEY_HEX);
    ((key[0] = k[0]), (key[1] = k[1]), (key[2] = k[2]));
    TINT_HEX.forEach((h, i) => tints.set(rgb(h), i * 3));
    return geom;
  }
  // local lamps through a column-major 4x4 (a part's matrix), appended to out
  function place(local, e, out) {
    for (let i = 0; i < local.length; i += 5) {
      const x = local[i], y = local[i + 1], z = local[i + 2];
      out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], local[i + 3], local[i + 4]);
    }
  }

  // Two ways in. group(key, parts): a track's placed parts ({ matrix, geometry }) in one go, null to forget them (NSWS,
  // whose small parts are baked into joined meshes). mesh(m): an InstancedMesh of a part with lamps, forgotten once it
  // leaves its scene (BE, whose editor rebuilds one part type at a time).
  const groups = new Map(),
    meshes = new Set();
  function group(k, parts) {
    if (!parts) return void groups.delete(k);
    const out = [];
    for (const p of parts) {
      const l = p.geometry?.userData?.nightLights;
      l && place(l, p.matrix.elements, out);
    }
    out.length ? groups.set(k, new Float32Array(out)) : groups.delete(k);
  }
  function mesh(m) {
    const l = m?.geometry?.userData?.nightLights;
    if (!l || !m.isInstancedMesh) return;
    const out = [],
      a = m.instanceMatrix.array;
    for (let i = 0; i < m.count; i++) place(l, a.subarray(i * 16, i * 16 + 16), out);
    m.userData.nightLightsAt = new Float32Array(out);
    meshes.add(m);
  }

  // ---- each frame ---------------------------------------------------------------------------------------------------
  // How lit the lamps are for a track's sun (SunDirection: night, toDegrees): full on a night track, and coming on over
  // the hour and a half before 19:00 (going off after 05:00), when the track settings' time is near the switch.
  function glowFor(sun) {
    if (!sun) return 0;
    if (sun.night === true) return 1;
    const deg = sun.toDegrees?.();
    if (!Number.isFinite(deg)) return 0;
    const h = (((12 + (deg - 56) / 15) % 24) + 24) % 24,
      t = h >= 12 ? (h - 17.5) / 1.5 : (6.5 - h) / 1.5,
      s = Math.min(1, Math.max(0, t));
    return s * s * (3 - 2 * s);
  }
  const near = [];
  const api = {
    MAX_DRAWN,
    MAX_NEAR,
    patch,
    lightsOf,
    geometry,
    group,
    mesh,
    glowFor,
    uniforms: U,
    // Set by the page when its own sky is darker than the track says (Prism's time of day).
    skyGlow: 0,
    // Lamps the materials light: fewer on a slow machine, 0 for the glow alone.
    drawn: MAX_DRAWN,
    glow: 0,
    count: 0, // lamps in `near`
    near: new Float32Array(MAX_NEAR * 9), // x, y, z, radius, r, g, b, fade, and how much of it the materials draw
    // camera: a three.js camera. sun: the track's SunDirection, or a number 0 to 1.
    frame(camera, sun) {
      // The page sets skyGlow again every frame it draws its sky.
      const trackGlow = typeof sun == 'number' ? sun : glowFor(sun),
        skyGlow = api.skyGlow || 0,
        glow = Math.max(trackGlow, skyGlow);
      api.skyGlow = 0;
      api.glow = U.nlGlow.value = glow;
      api.count = U.nlCount.value = 0;
      if (!(glow > 0) || !camera) return;
      const e = camera.matrixWorld.elements,
        cx = e[12], cy = e[13], cz = e[14];
      near.length = 0;
      let worst = RANGE;
      const offer = (L) => {
        for (let i = 0; i < L.length; i += 5) {
          const d = Math.hypot(L[i] - cx, L[i + 1] - cy, L[i + 2] - cz) - L[i + 3] * 0.5;
          if (d >= worst) continue;
          let j = near.length;
          while (j > 0 && near[j - 1].d > d) j--;
          near.splice(j, 0, { d, L, i });
          // one more than is used: its distance is where the others fade out, so none pops
          if (near.length > MAX_NEAR + 1) near.pop();
          if (near.length > MAX_NEAR) worst = near[MAX_NEAR].d;
        }
      };
      for (const L of groups.values()) offer(L);
      for (const m of meshes) m.parent ? m.visible !== false && offer(m.userData.nightLightsAt) : meshes.delete(m);
      const fadeAt = (n) => (near.length > n ? near[n].d : RANGE),
        fill = (d, edge) => {
          const t = Math.min(1, Math.max(0, (edge - d) / Math.max(1, edge * 0.2)));
          return t * t * (3 - 2 * t);
        };
      // a daytime track near the switch: the lamps are on, but the day drowns their light
      const power = trackGlow >= 1 || skyGlow > 0 ? glow : glow * glow * 0.35,
        drawn = Math.max(0, Math.min(MAX_DRAWN, api.drawn | 0)),
        P = U.nlPos.value,
        C = U.nlCol.value,
        N = api.near;
      let n = 0;
      for (; n < Math.min(near.length, MAX_NEAR); n++) {
        const { d, L, i } = near[n],
          s = L[i + 4] * power,
          own = n < drawn ? fill(d, fadeAt(drawn)) : 0;
        if (n < drawn) {
          const f = s * own;
          (P[n * 4] = L[i]), (P[n * 4 + 1] = L[i + 1]), (P[n * 4 + 2] = L[i + 2]), (P[n * 4 + 3] = L[i + 3]);
          (C[n * 3] = LIGHT[0] * f), (C[n * 3 + 1] = LIGHT[1] * f), (C[n * 3 + 2] = LIGHT[2] * f);
        }
        const o = n * 9;
        (N[o] = L[i]), (N[o + 1] = L[i + 1]), (N[o + 2] = L[i + 2]), (N[o + 3] = L[i + 3]);
        (N[o + 4] = LIGHT[0] * s), (N[o + 5] = LIGHT[1] * s), (N[o + 6] = LIGHT[2] * s);
        N[o + 7] = fill(d, fadeAt(MAX_NEAR));
        N[o + 8] = own;
      }
      api.count = n;
      U.nlCount.value = Math.min(n, drawn);
    },
  };
  self.NightLights = api;
})();
