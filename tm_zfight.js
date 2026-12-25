// No z-fighting between track parts. Page only, loaded after tm_runtime.js (which makes self.TM); tools/patch.js calls it
// where the track places, removes and draws parts. Where faces of two parts lie in the same plane (two blocks in one
// place, half over each other, a road on a block's top) the depth buffer cannot tell which is in front, and they flicker.
// Here a part gets a rank for each way its faces can look (up, down, the four sides, sloped): 0 for nearly all of them, and
// one more than any part under it where its faces lie in another part's planes in another colour. The block material's
// vertex shader draws those faces a hair closer to the camera per rank (upright ones: the other faces a hair further), so the
// same part wins from everywhere. Only the
// depth drawn on screen changes: nothing moves, and track data, physics, picking and shadow maps never see it. The winner
// goes by what the parts are and where, never by the order they were placed.
self.TM = self.TM || {};
self.TM.zfight = (() => {
  const MAX = 15; // the highest rank (4 bits); the shader holds back how far forward ranks bring a part (CLOSE)
  const WAYS = 9; // the ways a face can look, see wayOf
  const ALL = (1 << WAYS) - 1;
  const PLANES = 64; // planes looked at per part, the biggest ones: small rounded edges are left out
  const FLAT = 0.004; // planes this close are one plane, in units (a tile is 5)
  const CLOSE = 0.1; // ranks never bring a face forward by more than this, but for the last step far away
  const AHEAD = 0.25; // to a far camera planes this close are one too (a window plate is 0.21): there the one in front stays in front
  const WIDE = 0.05; // faces must overlap by this much both ways
  // Ranks travel in the instance colour (three.js already carries one), too small to see: three ways to a channel.
  const SCALE = 4194304;
  // Which way a face looks, on the track: +x -x +y -y +z -z, sloped up, sloped down, upright but turned. The shader has the same.
  const wayOf = (x, y, z) => (Math.abs(x) > 0.999 ? (x > 0 ? 0 : 1) : Math.abs(y) > 0.999 ? (y > 0 ? 2 : 3) : Math.abs(z) > 0.999 ? (z > 0 ? 4 : 5) : y > 0.1 ? 6 : y < -0.1 ? 7 : 8);

  // Upright faces: here a rank counts the parts over this one and draws the face further away. The side of a floor tile hidden
  // against the next tile would come through the joint as a dotted line if it was brought forward.
  const BACK = 0b100110011;

  // ---- the shader ---------------------------------------------------------------------------------------------------
  // Only the faces looking a way the part has a rank for. Per rank, in clip space: first a shift by a fraction of the
  // distance (the rounding of positions far from the origin), then two steps of a 24 bit depth buffer, and the last part
  // follows how fast depth changes across a pixel of a face seen at a low angle (corners snap to a fraction of a pixel, so
  // two triangulations of one plane differ). All ranks together never move a face out by more than CLOSE, so a plate on a
  // wall (0.21 thick) is not lost behind it; only where the depth buffer itself can hardly tell those apart (past about 900
  // units) is one step still taken. More than that one makes more flicker on big tracks than it takes away.
  const VERT_BODY = `#include <project_vertex>
    #ifdef USE_INSTANCING_COLOR
    {
      ivec3 zfRanks = ivec3((instanceColor - 1.0) * ${SCALE}.0 + 0.5);
      float zfRank = 0.0;
      int zfWay = 0;
      if (zfRanks != ivec3(0)) {
        vec3 zfW = normalize(mat3(instanceMatrix) * normal);
        zfWay = abs(zfW.x) > 0.999 ? (zfW.x > 0.0 ? 0 : 1) : abs(zfW.y) > 0.999 ? (zfW.y > 0.0 ? 2 : 3) : abs(zfW.z) > 0.999 ? (zfW.z > 0.0 ? 4 : 5) : zfW.y > 0.1 ? 6 : zfW.y < -0.1 ? 7 : 8;
        zfRank = float((zfRanks[zfWay / 3] >> (4 * (zfWay % 3))) & 15);
      }
      if (zfRank > 0.0) {
        vec3 zfN = normalize(transformedNormal);
        float zfOff = max(abs(dot(zfN, mvPosition.xyz)), 0.2);
        float zfSlope = (abs(zfN.x) / projectionMatrix[0][0] + abs(zfN.y) / projectionMatrix[1][1]) / zfOff;
        float zfMost = max(${CLOSE} * abs(projectionMatrix[3][2]) / zfOff, gl_Position.w * 1.6e-7);
        float zfShift = min(zfRank * (3e-5 + gl_Position.w * (2.4e-7 + 4e-6 * zfSlope)), zfMost);
        gl_Position.z += ((${BACK} >> zfWay) & 1) == 1 ? zfShift : -zfShift;
      }
    }
    #endif`;
  // Before the renderer's addMaterial: it wraps the material's onBeforeCompile as it is then.
  function patch(material) {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = function zfight(shader, renderer) {
      before && before.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', VERT_BODY);
    };
    return material;
  }

  // ---- which parts share a plane --------------------------------------------------------------------------------------
  // A mesh's flat faces, one entry per plane and colour: normal, distance, box, colour, area.
  const planeLists = new WeakMap();
  function planesOf(geometry) {
    let list = planeLists.get(geometry);
    if (list) return list;
    const P = geometry.attributes.position.array,
      C = geometry.attributes.color?.array,
      I = geometry.index?.array,
      n = I ? I.length : P.length / 3,
      by = new Map();
    for (let i = 0; i < n; i += 3) {
      const a = (I ? I[i] : i) * 3,
        b = (I ? I[i + 1] : i + 1) * 3,
        c = (I ? I[i + 2] : i + 2) * 3,
        ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const len = Math.hypot(x, y, z);
      if (len < 1e-6) continue;
      ((x /= len), (y /= len), (z /= len));
      const d = x * P[a] + y * P[a + 1] + z * P[a + 2],
        color = C ? (Math.round(C[a] * 255) << 16) | (Math.round(C[a + 1] * 255) << 8) | Math.round(C[a + 2] * 255) : 0,
        key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500) + ',' + Math.round(d * 100) + ',' + color;
      let f = by.get(key);
      if (!f) by.set(key, (f = { x, y, z, d, color, area: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }));
      f.area += len / 2;
      for (const k of [a, b, c])
        for (let j = 0; j < 3; j++) {
          f.lo[j] = Math.min(f.lo[j], P[k + j]);
          f.hi[j] = Math.max(f.hi[j], P[k + j]);
        }
    }
    list = [...by.values()].sort((a, b) => b.area - a.area).slice(0, PLANES);
    planeLists.set(geometry, list);
    return list;
  }

  // Whether faces of part b, moved by e (column-major, b's frame to a's), lie in planes of a in another colour. For each way
  // a face can look (turn: a's frame to the track's) a bit in one of three groups: a's face is just in front (a pillar
  // standing out of a wall by a hair, whose tops are level), b's is, or they are level.
  // same: both parts have the same colour picked. Otherwise equal colours count too: a part in the default colour takes
  // another one when the environment changes.
  function meets(A, B, e, turn, same) {
    let ahead = 0,
      behind = 0,
      level = 0;
    for (const g of B) {
      const x = e[0] * g.x + e[4] * g.y + e[8] * g.z,
        y = e[1] * g.x + e[5] * g.y + e[9] * g.z,
        z = e[2] * g.x + e[6] * g.y + e[10] * g.z,
        d = g.d + x * e[12] + y * e[13] + z * e[14];
      let lo = null,
        hi,
        way;
      for (const f of A) {
        if ((same && f.color == g.color) || Math.abs(f.d - d) > AHEAD || f.x * x + f.y * y + f.z * z < 0.9999) continue;
        if (!lo) {
          ((lo = [0, 0, 0]), (hi = [0, 0, 0]));
          way = 1 << wayOf(turn[0] * x + turn[4] * y + turn[8] * z, turn[1] * x + turn[5] * y + turn[9] * z, turn[2] * x + turn[6] * y + turn[10] * z);
          for (let j = 0; j < 3; j++) {
            let mid = e[12 + j],
              half = 0;
            for (let k = 0; k < 3; k++) {
              mid += (e[k * 4 + j] * (g.lo[k] + g.hi[k])) / 2;
              half += (Math.abs(e[k * 4 + j]) * (g.hi[k] - g.lo[k])) / 2;
            }
            ((lo[j] = mid - half), (hi[j] = mid + half));
          }
        }
        let wide = 0,
          near = true;
        for (let j = 0; j < 3; j++) {
          const o = Math.min(f.hi[j], hi[j]) - Math.max(f.lo[j], lo[j]);
          if (o > WIDE) wide++;
          else if (o < -AHEAD) near = false;
        }
        if (!near || wide < 2) continue;
        if (Math.abs(f.d - d) <= FLAT) level |= way;
        else if (f.d > d) ahead |= way;
        else behind |= way;
      }
    }
    // Each in front of the other somewhere: as if level.
    const both = ahead & behind;
    return (ahead & ~both) | ((behind & ~both) << WAYS) | (((level & ~(ahead | behind)) | both) << (2 * WAYS));
  }

  // The same pair of parts, placed the same way to each other, comes back all over a track, so answers are kept.
  const pairs = new Map(),
    ids = new WeakMap();
  let nextId = 1;
  const geometryId = (g) => ids.get(g) ?? (ids.set(g, nextId), nextId++);
  function overlap(p, q) {
    const G = p.beMesh.geometry,
      H = q.beMesh.geometry,
      a = p.matrix.elements,
      b = q.matrix.elements,
      key = geometryId(G) + '|' + geometryId(H) + '|' + p.rotation + '|' + p.rotationAxis + '|' + q.rotation + '|' + q.rotationAxis + '|' + (q.x - p.x) + '|' + (q.y - p.y) + '|' + (q.z - p.z) + '|' + (p.color == q.color);
    let r = pairs.get(key);
    if (r === undefined) {
      const e = new Float64Array(16);
      for (let j = 0; j < 3; j++) {
        for (let k = 0; k < 3; k++) e[k * 4 + j] = a[j * 4] * b[k * 4] + a[j * 4 + 1] * b[k * 4 + 1] + a[j * 4 + 2] * b[k * 4 + 2];
        e[12 + j] = a[j * 4] * (b[12] - a[12]) + a[j * 4 + 1] * (b[13] - a[13]) + a[j * 4 + 2] * (b[14] - a[14]);
      }
      r = meets(planesOf(G), planesOf(H), e, a, p.color == q.color);
      if (pairs.size > 200000) pairs.clear();
      pairs.set(key, r);
    }
    return r;
  }

  // ---- which one wins -------------------------------------------------------------------------------------------------
  // Signs and gates over roads, roads over planes and wall track, those over blocks, scenery under everything. Then by id,
  // colour and turn, and for the same part in the same turn by where it is: a tile and its neighbours are told apart by
  // the first count, which keeps rows of overlapping blocks from piling up ranks.
  const LEVELS = [5, 4, 4, 4, 3, 1, 2, 1, 5];
  const level = (category) => {
    if (category < 9) return LEVELS[category] ?? 2;
    const family = self.TM.data?.families?.[category - 9];
    return family == 'Scenery' ? 0 : family == 'RoadKit' ? 4 : 3;
  };
  const place = (p) => ((((2 * p.x + 4 * p.y + 8 * p.z) % 7) + 7) % 7);
  function above(p, q) {
    const c = p.trackPartData.configuration,
      d = q.trackPartData.configuration;
    return level(c.category) - level(d.category) || c.id - d.id || p.color - q.color || p.rotationAxis - q.rotationAxis || p.rotation - q.rotation || place(p) - place(q) || p.x - q.x || p.y - q.y || p.z - q.z;
  }

  // ---- the track's parts ----------------------------------------------------------------------------------------------
  // A part keeps its mesh and place there (beMesh, beAt), its ranks (beRanks), the parts in its tiles not looked at yet
  // (beNear) and those whose planes it shares (beHits: a bit per way for over it, and WAYS higher for under it).
  // setPart: a part placed on a track, and each of its tiles that holds others. cells is the track's own table of the
  // parts in each tile ("x|y|z").
  function put(track, p, cells) {
    ((track.beCells = cells), (p.beTrack = track));
    (track.beFresh ??= []).push(p);
  }
  function meet(p, others) {
    p.beNear ??= new Set();
    for (const q of others) p.beNear.add(q);
  }
  // A part taken away: the ranks of those that shared its planes may come down.
  function drop(p) {
    p.beGone = true;
    if (p.beHits)
      for (const q of p.beHits.keys()) {
        q.beHits.delete(p);
        if (q.beTrack) (q.beTrack.beLoose ??= new Set()).add(q);
      }
    p.beHits = null;
  }
  function clear(track) {
    ((track.beFresh = null), (track.beOut = null), (track.beLoose = null));
  }

  // Some parts are drawn past their own tiles (a pillar has one tile and stands on its corner): the other tiles a part's
  // box reaches into, from its own place. track.beOut keeps which parts reach into a tile like that.
  const TILE = 5;
  const reaches = new Map();
  function reachOf(p) {
    const g = p.beMesh.geometry,
      fine = [p.x, p.y, p.z].map((v) => v - Math.floor(v)),
      key = geometryId(g) + '|' + p.rotation + '|' + p.rotationAxis + '|' + fine;
    let out = reaches.get(key);
    if (out) return out;
    out = [];
    const own = new Set();
    p.trackPartData.configuration.tiles.rotated(p.rotation, p.rotationAxis).forEach((x, y, z) => own.add(x + '|' + y + '|' + z));
    if (g.boundingBox == null) g.computeBoundingBox();
    const e = p.matrix.elements,
      { min, max } = g.boundingBox,
      a = [min.x, min.y, min.z],
      b = [max.x, max.y, max.z],
      lo = [0, 0, 0],
      hi = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      let mid = fine[j] * TILE,
        half = 0;
      for (let k = 0; k < 3; k++) ((mid += (e[k * 4 + j] * (a[k] + b[k])) / 2), (half += (Math.abs(e[k * 4 + j]) * (b[k] - a[k])) / 2));
      ((lo[j] = Math.floor((mid - half + WIDE) / TILE)), (hi[j] = Math.floor((mid + half - WIDE) / TILE)));
    }
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) if (!own.has(x + '|' + y + '|' + z)) out.push([x, y, z]);
    reaches.set(key, out);
    return out;
  }
  function lookPast(track, p, before) {
    const near = (p.beNear ??= new Set()),
      out = (track.beOut ??= new Map()),
      x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
    for (const [x, y, z] of reachOf(p)) {
      const key = x0 + x + '|' + (y0 + y) + '|' + (z0 + z),
        there = out.get(key);
      for (const q of track.beCells.get(key) ?? []) near.add(q);
      if (there) (there.forEach((q) => near.add(q)), there.add(p));
      else out.set(key, new Set([p]));
    }
    // Parts from earlier edits that reach into this one's tiles.
    if (before)
      p.trackPartData.configuration.tiles.rotated(p.rotation, p.rotationAxis).forEach((x, y, z) => {
        for (const key of self.TM.tileKeys(p.x + x, p.y + y, p.z + z)) {
          const there = out.get(key);
          if (there) for (const q of there) q.beGone ? there.delete(q) : near.add(q);
        }
      });
    near.delete(p);
  }

  function write(p, colors) {
    const r = p.beRanks;
    for (let k = 0; k < 3; k++) colors[p.beAt * 3 + k] = 1 + (r[k * 3] | (r[k * 3 + 1] << 4) | (r[k * 3 + 2] << 8)) / SCALE;
  }
  // A mesh of the track and the parts it draws, in order.
  function mesh(m, parts) {
    const a = new Float32Array(parts.length * 3).fill(1);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      ((p.beMesh = m), (p.beAt = i));
      if (p.beRanks) write(p, a);
    }
    m.instanceColor = new m.instanceMatrix.constructor(a, 3);
    m.instanceColor.beRanks = true; // for tm_cull.js: no real colour
  }

  // For a Test's joined far copies (tm_cull.js), which have no ranks: how far a face of the part with these instance colours
  // goes along its normal, by the way it looks. Null when the part has no ranks.
  function shifts(c) {
    if (!c || (c[0] === 1 && c[1] === 1 && c[2] === 1)) return null;
    const bits = [0, 1, 2].map((k) => Math.round((c[k] - 1) * SCALE));
    return (x, y, z) => {
      const way = wayOf(x, y, z),
        rank = (bits[Math.floor(way / 3)] >> (4 * (way % 3))) & 15;
      return Math.min(0.05 * rank, CLOSE) * ((BACK >> way) & 1 ? -1 : 1);
    };
  }

  // Ranks for one way to look, after the parts in seeds changed: only those and the parts over them, and over those, can get
  // another one. Each goes one above the highest it lies over, the lower ones first. (For the ways in BACK the other way up:
  // over and under change places.) Parts can lie over each other in a ring (one stands out by a hair, another wins by what
  // it is): those are taken out as groups (Tarjan's way to find them) and put in the order of above() alone. So ranks depend
  // only on the parts there, not on the edits that led to them.
  let run = 0;
  function settle(seeds, way) {
    const back = (BACK >> way) & 1,
      over = 1 << (back ? way + WAYS : way),
      under = 1 << (back ? way : way + WAYS),
      nodes = [],
      here = ++run;
    for (const p of seeds) if (p.beHits && p.beRun != here) ((p.beRun = here), nodes.push(p));
    // beNo: when the walk below came to it, 0 not yet. beLow: the first one it leads back to, Infinity once it is ranked.
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      p.beNo = p.beLow = 0;
      for (const [q, hit] of p.beHits) if (hit & under && q.beRun != here) ((q.beRun = here), nodes.push(q));
    }
    let no = 0;
    const open = [],
      path = [];
    const enter = (p) => ((p.beNo = p.beLow = ++no), open.push(p), path.push([p, p.beHits.entries()]));
    const rank = (p) => {
      let r = 0;
      for (const [q, hit] of p.beHits) if (hit & over && (q.beRun != here || q.beLow == Infinity)) r = Math.max(r, (q.beRanks?.[way] ?? 0) + 1);
      p.beLow = Infinity;
      r = Math.min(r, MAX);
      if (r == (p.beRanks?.[way] ?? 0)) return;
      (p.beRanks ??= new Uint8Array(WAYS))[way] = r;
      write(p, p.beMesh.instanceColor.array);
      p.beMesh.instanceColor.needsUpdate = true;
    };
    for (const first of nodes) {
      if (first.beNo) continue;
      enter(first);
      walk: while (path.length) {
        const [p, rest] = path[path.length - 1];
        for (let n = rest.next(); !n.done; n = rest.next()) {
          const [q, hit] = n.value;
          if (!(hit & over) || q.beRun != here || q.beLow == Infinity) continue;
          if (!q.beNo) {
            enter(q);
            continue walk;
          }
          p.beLow = Math.min(p.beLow, q.beLow);
        }
        path.pop();
        if (path.length) path[path.length - 1][0].beLow = Math.min(path[path.length - 1][0].beLow, p.beLow);
        if (p.beLow != p.beNo) continue;
        const group = open.splice(open.lastIndexOf(p));
        if (group.length > 1) group.sort(back ? (p, q) => above(q, p) : above);
        group.forEach(rank);
      }
    }
  }

  // The track's meshes are up to date: ranks for the parts placed since the last time, and for those that
  // shared planes with parts taken away.
  function refresh(track) {
    const list = track.beFresh ?? [],
      loose = track.beLoose ?? [],
      before = track.beOut?.size > 0,
      seeds = Array.from({ length: WAYS }, () => new Set());
    ((track.beFresh = null), (track.beLoose = null));
    for (const p of loose) if (!p.beGone && p.beMesh) for (const s of seeds) s.add(p);
    for (const p of list) {
      if (p.beGone || !p.beMesh) continue;
      lookPast(track, p, before);
      const near = p.beNear;
      p.beNear = null;
      for (const q of near) {
        if (q.beGone || !q.beMesh) continue;
        // a wins where the two are level. Always asked that way round, as the overlap of boxes in a's frame is not quite that in b's.
        const [a, b] = above(p, q) >= 0 ? [p, q] : [q, p],
          o = overlap(a, b);
        if (!o) continue;
        const over = (o & ALL) | (o >> (2 * WAYS)),
          under = (o >> WAYS) & ALL;
        (a.beHits ??= new Map()).set(b, over | (under << WAYS));
        (b.beHits ??= new Map()).set(a, under | (over << WAYS));
        for (let way = 0; way < WAYS; way++) if (((over | under) >> way) & 1) (seeds[way].add(p), seeds[way].add(q));
      }
    }
    for (let way = 0; way < WAYS; way++) settle(seeds[way], way);
  }

  return { patch, put, meet, drop, clear, mesh, refresh, shifts };
})();
