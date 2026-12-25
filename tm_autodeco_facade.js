// Auto deco's walls, windows, doors, roofs and colours: what every building of tm_autodeco_houses.js and the files after
// it is put together from. Loaded after tm_autodeco_builds.js.
//
// How a building is made here:
// - One flat wall a side, with holes exactly where the openings are. Wall, glass and door leaves all have their front in
//   the wall's own plane and never overlap. What gives the wall its life stands on it: boards 0.2 out, rods 0.2 out, sills
//   and flower boxes a tile out, steps and canopies two.
// - A 45 degree roof with a gable a tile out, a raised edge in its own colour, lines along the courses and a ridge.
// - One scheme of colours and one family of windows for the whole building.
//
// Rules that keep two colours out of one plane:
// - a board and a rod of different colours never cross on one line (0.196 and 0.2 look like one plane): a rod ends where
//   a board begins. The thin rods are 0.1 and may cross both.
// - openings keep 4 tiles from a corner, and 3 from each other;
// - two boards of different colours never overlap in one plane.
//
// Everything is in tiles, y up. u runs along a wall from its low corner, v up from the wall's foot, p out of the wall.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    { solid, C } = B,
    { abs, min, max, floor } = Math;

  // ==== colours ======================================================================================================
  // How light each colour is, 0 to 100.
  const LIGHT = { 1: 53, 2: 84, 3: 62, 32: 11, 33: 26, 34: 49, 35: 61, 36: 42, 37: 42, 38: 21, 39: 29, 40: 23 };
  const far = (a, b) => abs(LIGHT[a] - LIGHT[b]);
  // One line a scheme: wall gable stone | roof verge course ridge | corner band | glass lintel bar | door leaf brick
  // (and stone2, a second stone). verge: the raised edge of the roof; course: the lines along it; corner: the boards on
  // the corners; band: the board between two storeys; lintel: window heads and sills; bar: glazing bars; leaf: shutters.
  const ROLES = ['wall', 'gable', 'stone', 'roof', 'verge', 'course', 'ridge', 'corner', 'band', 'glass', 'lintel', 'bar', 'door', 'leaf', 'brick', 'stone2'];
  const SCHEMES = {
    timber: [
      [2, 2, 1, 33, 40, 40, 40, 40, 40, 38, 40, 2, 37, 36, 1],
      [3, 3, 1, 1, 2, 2, 1, 2, 2, 38, 2, 2, 36, 37, 3],
      [37, 37, 1, 40, 2, 3, 3, 2, 2, 35, 2, 40, 33, 2, 33],
      [2, 2, 1, 38, 2, 1, 1, 40, 40, 38, 40, 2, 33, 38, 1],
      [34, 34, 1, 32, 2, 1, 1, 2, 2, 38, 2, 2, 36, 2, 1],
      [2, 2, 1, 37, 2, 40, 40, 40, 40, 38, 40, 2, 33, 33, 1],
      [33, 33, 1, 1, 2, 2, 1, 2, 2, 35, 2, 40, 37, 2, 1],
      [3, 2, 1, 33, 2, 40, 40, 40, 40, 38, 2, 2, 37, 36, 1],
      [2, 40, 1, 34, 2, 40, 40, 40, 40, 38, 40, 2, 36, 36, 1],
    ],
    alpine: [
      [40, 40, 1, 2, 3, 1, 1, 3, 3, 35, 3, 40, 33, 36, 1],
      [33, 33, 1, 2, 40, 1, 1, 2, 2, 35, 2, 40, 37, 2, 1],
      [3, 40, 1, 2, 40, 1, 40, 40, 40, 38, 40, 2, 36, 36, 1],
      [38, 38, 1, 2, 3, 1, 1, 2, 2, 35, 2, 40, 34, 3, 1],
      [37, 40, 1, 2, 40, 1, 1, 2, 2, 35, 2, 40, 33, 2, 33],
    ],
    east: [
      [2, 2, 1, 37, 33, 40, 33, 33, 33, 35, 40, 40, 38, 38, 1],
      [2, 2, 1, 32, 33, 1, 33, 40, 33, 35, 40, 40, 33, 33, 1],
      [3, 3, 1, 38, 33, 1, 2, 33, 40, 2, 40, 40, 37, 40, 1],
      [33, 33, 1, 32, 35, 1, 35, 2, 35, 35, 40, 40, 37, 2, 1],
    ],
    castle: [
      [1, 1, 1, 38, 2, 1, 1, 2, 2, 32, 2, 2, 34, 33, 1, 2],
      [1, 1, 1, 33, 2, 1, 40, 2, 2, 32, 2, 2, 34, 38, 1, 2],
      [3, 3, 3, 37, 2, 40, 40, 2, 1, 32, 2, 2, 33, 37, 3, 1],
      [2, 2, 1, 38, 1, 1, 1, 1, 1, 38, 1, 1, 33, 33, 1, 1],
    ],
    marble: [
      [2, 2, 2, 34, 1, 40, 34, 3, 3, 38, 3, 2, 40, 38, 2, 3],
      [2, 38, 2, 33, 2, 1, 33, 1, 1, 38, 1, 2, 40, 33, 2, 1],
    ],
    adobe: [
      [3, 3, 3, 34, 34, 40, 34, 34, 40, 38, 40, 40, 37, 37, 3],
      [2, 2, 3, 3, 3, 40, 3, 3, 40, 38, 40, 40, 34, 37, 3],
      [34, 34, 3, 3, 2, 40, 3, 2, 40, 38, 2, 40, 37, 2, 3],
      [3, 3, 34, 34, 2, 40, 34, 2, 37, 38, 2, 2, 33, 37, 3],
      [2, 2, 34, 34, 37, 40, 34, 37, 37, 38, 37, 40, 34, 37, 3],
    ],
    sandstone: [
      [3, 3, 3, 34, 2, 40, 34, 2, 34, 32, 2, 2, 37, 37, 3, 34],
      [3, 3, 3, 37, 2, 40, 35, 2, 37, 32, 2, 2, 33, 33, 3, 2],
    ],
  };
  // The names of a look's schemes: which one of SCHEMES suits these materials (LOOKS in tm_autodeco_land.js).
  function lookName(L) {
    if (L.style && SCHEMES[L.style]) return L.style;
    if (L.roofs == 'flat') return 'adobe';
    if (L.gate) return 'east';
    if (L.roofs == 'low') return L.stone == 3 ? 'sandstone' : L.stone == 2 ? 'marble' : L.frame == 40 ? 'east' : 'castle';
    return L.roof == 2 ? 'alpine' : 'timber';
  }
  // What the player asked for in words: a role of the look that no look of its name has.
  function painted(L) {
    const own = root.TM.autodecoLand?.LOOKS[lookName(L)],
      out = {};
    if (own) for (const k of ['wall', 'roof']) if (L[k] && !own.some((o) => o[k] == L[k])) out[k] = L[k];
    return out;
  }
  // Any set of colours made to work: what is too close to its neighbour is changed, the wall and the roof last.
  function mend(L) {
    const pick = (now, list, ok) => (ok(now) ? now : list.find(ok) ?? now);
    if (far(L.wall, L.roof) < 12) L.verge = pick(L.verge, [2, 40, 3, 1], (c) => far(c, L.wall) >= 20 && far(c, L.roof) >= 20);
    L.verge = pick(L.verge, [2, 40, 3, 1], (c) => c != L.roof && far(c, L.gable) >= 20);
    L.course = pick(L.course, [1, 40, 2, 3], (c) => far(c, L.roof) >= 12);
    L.corner = pick(L.corner, [2, 40, 1], (c) => far(c, L.wall) >= 20);
    L.band = pick(L.band, [L.corner], (c) => far(c, L.wall) >= 20);
    L.lintel = pick(L.lintel, [L.corner, 2, 40], (c) => far(c, L.wall) >= 20);
    L.glass = pick(L.glass, [38, 35], (c) => far(c, L.wall) >= 35 || far(c, L.lintel) >= 35);
    L.bar = pick(L.bar, [2, 40, 3], (c) => far(c, L.glass) >= 30);
    L.door = pick(L.door, [37, 33, 36, 34, 38], (c) => c != L.wall && c != L.corner && c != L.lintel && c != 32 && (far(c, L.wall) >= 10));
    L.leaf = pick(L.leaf, [36, 33, 37, 2], (c) => c != L.wall && far(c, L.wall) >= 10);
    return L;
  }
  // Only the brown and the white bars come thin, and with stock blocks none do. Where they are as thick as the jambs all
  // of a window's rods are of one colour.
  function frames(L) {
    L.thick = !!L.stock || (L.bar != 2 && L.bar != 40);
    L.jamb = L.thick ? L.bar : L.lintel;
    return L;
  }
  // A scheme laid over a look: the look with all of ROLES in it, and the old names other builds still read.
  function dress(look, scheme, family) {
    const L = { ...look };
    ROLES.forEach((k, i) => (L[k] = scheme[i] ?? (k == 'stone2' ? scheme[2] : L[k])));
    const want = painted(look);
    if (want.wall && want.wall != L.wall) (L.wall = want.wall), (L.gable = want.wall);
    if (want.roof) L.roof = want.roof;
    // Stock rods come in grey and sand only: paper light behind them would show no bars, so the glass is dark there.
    if (L.stock && L.glass == 35 && L.wall != 38) L.glass = 38;
    mend(L);
    L.frame = L.trim = L.corner;
    frames(L);
    L.box = L.lintel == 2 ? L.leaf == 2 ? 40 : L.leaf : 40;
    L.bloom = [33, 34, 2, 35, 39].find((c) => c != L.wall && c != L.box && far(c, L.wall) > 15) ?? 33;
    L.family = family;
    L.dressed = true;
    return L;
  }
  // A look ready for building: as it is when village() has made it, else with a scheme and a family drawn from r.
  function style(look, r, kind) {
    if (look.dressed) return look;
    const name = lookName(look);
    return dress(look, r.pick(fitting(name, look)), r.pick(familiesOf(name, kind)));
  }
  // The schemes that have the wall and roof the player asked for, or all of them.
  function fitting(name, look) {
    const want = Object.entries(painted(look)),
      fit = SCHEMES[name].filter((s) => want.every(([k, c]) => s[ROLES.indexOf(k)] == c));
    return fit.length ? fit : SCHEMES[name];
  }

  // ==== families of windows ==========================================================================================
  // main: ground floor in front; side: the lighter one for upper floors, sides and back; accent: in the best place of the
  // upper floor; door. All names of WINDOWS and DOORS below. tall: its windows need walls of 9 or more, so no kind of
  // building in STOREYS (those with floors of 6) gets it.
  const STOREYS = new Set(['house']);
  const FAMILIES = {
    cottage: { looks: ['timber', 'alpine'], main: 'shutters', side: 'sash', accent: 'flowers', door: 'plank' },
    farm: { looks: ['timber', 'alpine'], main: 'casement', side: 'shutters', accent: 'flowers', door: 'stable' },
    town: { looks: ['timber', 'castle', 'marble', 'sandstone'], main: 'casement', side: 'sixpane', accent: 'flowers', door: 'lights' },
    leaded: { looks: ['timber', 'castle'], main: 'leaded', side: 'sixpane', accent: 'leaded', door: 'plank' },
    cased: { looks: ['timber', 'marble', 'alpine'], main: 'twin', side: 'cased', accent: 'cased', door: 'hooded' },
    hall: { tall: true, looks: ['castle', 'marble', 'sandstone'], main: 'twin', side: 'gothic', accent: 'gothic', door: 'double' },
    paper: { looks: ['east'], main: 'lattice', side: 'cased', accent: 'diamond', door: 'sliding' },
    desert: { looks: ['adobe'], main: 'niche', side: 'niche', accent: 'shutters', door: 'plank' },
  };
  const familiesOf = (name, kind) => {
    const own = Object.keys(FAMILIES).filter((f) => FAMILIES[f].looks.includes(name) && !(FAMILIES[f].tall && STOREYS.has(kind)));
    return own.length ? own : ['town'];
  };

  // ==== the kit ======================================================================================================
  // Rods: [long part, short part, thin part, their colour]. White ones are our cream posts, whose upper end is blue: end
  // them in something. The main game's have grey and sand only, so with stock blocks alone the others become one of those.
  const RODS = { 40: [1858, 1857, 1859, 1], 2: [1415, 1414, 1416, 1], 1: [0, 20, 0, 1], 3: [0, 20, 0, 3] };
  const rodColour = (c, stock) => (stock ? { 1: 1, 3: 3, 2: 1, 40: 3, 38: 1 }[c] ?? 1 : RODS[c] ? c : LIGHT[c] > 45 ? 3 : 40);
  // The turn that brings a part's own up to axis a.
  const upTo = [0, 1, 2].map((a) => {
    let found = null;
    root.TM_DATA.rotations.forEach((ts, axis) => ts.forEach((M, rot) => (found ??= M[3 * a + 1] > 0.9 ? { rot, axis } : null)));
    return found;
  });
  // Runs of n that cover a..b.
  const run = (a, b, n = 4) => {
    const out = [];
    for (let i = a; i < b - n; i += n) out.push(i);
    out.push(b - n);
    return out;
  };

  // The kit of tm_autodeco_builds.js (put, box, beam, slope, hip ...) with walls, openings and roofs on top. A build made
  // on it is { k }: make() keeps the colours of what is in k.fixed (glass and doors).
  function kit(look = {}) {
    const k = B.kit(),
      parts = k.parts,
      stock = !!look.stock;
    k.stock = stock;
    k.fixed = new Set();
    k.missed = 0; // tiles of a wall no block fits: an opening in a bad place
    const keep = (draw) => {
      const n = parts.length;
      draw();
      for (let i = n; i < parts.length; i++) k.fixed.add(parts[i]);
    };

    // A small thing of ours (barrel 1882, crate 1881, log 1883, hedge 3357, lamp 5313 ...); nothing with stock blocks only.
    k.prop = (id, x, y, z, rot = 0, color = 1) => {
      if (!stock) parts.push({ id, x, y, z, rot, axis: 0, color });
    };

    // A rod along axis l (0 x, 1 y, 2 z) from (x, y, z), len long, its middle on the line. thin: half as thick, for the
    // bars in a pane; needs 4 or more.
    k.rod = (l, x, y, z, len, c, thin = false) => {
      const [long, short, fine, color] = RODS[rodColour(c, stock)],
        id = thin && fine && len >= 4 ? fine : long && len >= 4 ? long : short;
      for (const e of run(0, len, id == short ? 1 : 4)) {
        const q = [x, y, z];
        q[l] += e;
        parts.push({ id, x: q[0], y: q[1], z: q[2], ...upTo[l], color });
      }
    };

    // ---- a side ----
    // One face to build on. l: the axis it runs along (2 for a face that looks along x, 0 for one along z); out: 1 when
    // it looks to the plus side, -1 to the minus; face: where its plane is; u0, y0: where u and v begin.
    // In all of these p is how far out of the wall the front is (0: flush), and pieces of 4 can be up to 4 deep.
    k.side = (l, out, face, u0 = 0, y0 = 0) => {
      const n = 2 - l,
        at = (q, v, u) => {
          const a = [0, y0 + v, 0];
          (a[n] = q), (a[l] = u0 + u);
          return a;
        },
        back = (p, deep) => (out > 0 ? face + p - deep : face - p), // the low side of a thing deep tiles deep
        dims = (u, v, p) => {
          const d = [0, v, 0];
          (d[l] = u), (d[n] = p);
          return d;
        };
      const s = {
        l, n, out, face, u0, y0, at, back,
        // Blocks with their front at p: a plate 4 x 4 and 1 deep, a row 4 wide and 1 high, a post 1 wide and 4 high.
        plate: (u, v, c, p = 0) => k.put(solid('Block', dims(4, 4, 1)), ...at(back(p, 1), v, u), c),
        row: (u, v, c, p = 0) => k.put(solid('Block', dims(4, 1, 4)), ...at(back(p, 4), v, u), c),
        post: (u, v, c, p = 0) => k.put(solid('Block', dims(1, 4, 4)), ...at(back(p, 4), v, u), c),
        // Boards 0.4 thick lying flat on the plane p, a tile wide, 4 or longer: upright, and along the wall.
        boardV: (u, v, len, c, p = 0) => k.beam(1, l, ...at(face + out * p, v, u), len, c),
        boardH: (u, v, len, c, p = 0) => k.beam(l, 1, ...at(face + out * p, v, u), len, c),
        // Boards on edge, from p to p + 1: a shelf along the line v, and a fin up the line u.
        shelf: (u, v, len, c, p = 0) => k.beam(l, n, ...at(back(p + 1, 1), v, u), len, c),
        fin: (u, v, len, c, p = 0) => k.beam(1, n, ...at(back(p + 1, 1), v, u), len, c),
        // Rods on the plane p, and one standing out of the wall.
        rodV: (u, v, len, c, thin = false, p = 0) => k.rod(1, ...at(face + out * p, v, u), len, c, thin),
        rodH: (u, v, len, c, thin = false, p = 0) => k.rod(l, ...at(face + out * p, v, u), len, c, thin),
        rodOut: (u, v, len, c, p = 0) => k.rod(n, ...at(out > 0 ? face + p : face - p - len, v, u), len, c == 2 ? 1 : c), // white ones have a blue end
        // A box from (u0, v0, p0) to (u1, v1, p1); at least two of its sides 4 or longer.
        box: (a, v0, p0, b, v1, p1, c) => {
          const lo = at(min(face + out * p0, face + out * p1), v0, a),
            hi = at(max(face + out * p0, face + out * p1), v1, b);
          k.box(...lo, ...hi, c);
        },
        // Triangles a tile thick with their front at p. half: 4 x 4, its right angle low or high at the u side given
        // (0 low u, 1 high u). tip: a gable 4 wide and 2 high, down: on its point. arc: a quarter disc 4 x 4 with its middle at that corner,
        // hollow: what is left of the square round it, the corner being the solid one.
        half: (u, v, c, side, up = 0, p = 0) => k.put(corner('HalfBlock', side, up), ...at(back(p, 1), v, u), c),
        arc: (u, v, c, side, up = 0, p = 0) => k.put(corner('BlockOuterCorner', side, up), ...at(back(p, 1), v, u), c),
        hollow: (u, v, c, side, up = 0, p = 0) => k.put(corner('BlockInnerCorner', side, up), ...at(back(p, 1), v, u), c),
        tip: (u, v, c, p = 0, down = false) => {
          const q = (a, b) => (l == 2 ? [0, down ? 1 - b : b, a] : [a, down ? 1 - b : b, 0]);
          k.put(solid('QuarterBlock', dims(4, 2, 1), [q(0, 0), q(1, 0)], [q(0, 1), q(1, 1)]), ...at(back(p, 1), v, u), c);
        },
        // A wedge 2 high that falls away from the wall over 4 tiles, w wide.
        lean: (u, v, w, c, p = 4) => {
          for (const e of run(0, w)) {
            const [x, y, z] = at(back(p, 4), v, u + e);
            k.slope(x, z, x + 4, z + 4, y, l == 2 ? (out > 0 ? 0 : 1) : out > 0 ? 2 : 3, c);
          }
        },
      };
      const corner = (name, sd, up) => {
        const q = (a, b) => (l == 2 ? [0, b, a] : [a, b, 0]);
        return solid(name, dims(4, 4, 1), [q(sd, up), q(1 - sd, up), q(sd, 1 - up)], [q(1 - sd, 1 - up)]);
      };
      return s;
    };
    // The four sides of a box standing on y0. front looks along +x; front and back run along z, left and right along x.
    k.sides = (x0, z0, x1, z1, y0 = 1) => ({ front: k.side(2, 1, x1, z0, y0), back: k.side(2, -1, x0, z0, y0), right: k.side(0, 1, z1, x0, y0), left: k.side(0, -1, z0, x0, y0) });

    // A wall U wide from v0 to v1 (4 or more) without the holes [u0, u1, v0, v1]: plates where they fit, rows and posts
    // in what is left. corners: how high the corner board at each end is.
    k.wall = (s, U, v1, holes, c, v0 = 0, corners = [0, 0]) => {
      const H = v1 - v0,
        need = new Uint8Array(U * H).fill(1);
      // Behind a corner board nothing is needed; what stood there would reach into the next wall's openings.
      [0, U - 1].forEach((u, i) => need.fill(0, u * H, u * H + max(0, min(H, corners[i] - v0))));
      for (const [a, b, d, e] of holes) for (let u = max(0, a); u < min(U, b); u++) for (let v = max(v0, d); v < min(v1, e); v++) need[u * H + v - v0] = 2;
      for (const [w, h, name] of [[4, 4, 'plate'], [4, 1, 'row'], [1, 4, 'post']]) {
        // Best first: what a place adds only ever falls, so one pass for each amount finds the same as always looking anew.
        for (let least = w * h; least > (w * h == 16 ? 3 : 0); least--)
          for (let u = 0; u <= U - w; u++)
            for (let v = 0; v <= H - h; v++) {
              let gain = 0;
              for (let i = 0; i < w && gain >= 0; i++) for (let j = 0; j < h; j++) {
                const q = need[(u + i) * H + v + j];
                if (q == 2) { gain = -1; break; }
                gain += q;
              }
              if (gain < least) continue;
              s[name](u, v0 + v, c);
              for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) need[(u + i) * H + v + j] = 0;
            }
      }
      k.missed += need.reduce((n, q) => n + (q == 1), 0);
    };

    // ---- a wall with everything on it ----
    // openings: [{ type, u, v, w, h ... }], type a name of WINDOWS or DOORS (or a family's role: main, side, accent,
    // door). o: { below: [height, colour] a foot of another colour, 4 or higher; bands: [v ...] boards along the wall;
    // corners: [low, high] which ends have a corner board; trim: how high those are, V if not given }.
    k.facade = (s, U, V, openings, L, o = {}) => {
      const fam = FAMILIES[L.family] ?? FAMILIES.town,
        list = openings.map((q) => {
          const type = fam[q.type] ?? q.type,
            T = WINDOWS[type] ?? DOORS[type];
          return { ...q, T, w: q.w ?? T.w, h: q.h ?? T.h };
        }),
        holes = list.filter((q) => !q.T.flat).map((q) => [q.u, q.u + q.w, q.v, q.v + q.h]);
      const ends = (o.corners ?? [1, 1]).map((e) => e && (o.trim ?? V));
      if (o.below) k.wall(s, U, o.below[0], holes, o.below[1], 0, ends);
      k.wall(s, U, V, holes, L.wall, o.below?.[0] ?? 0, ends);
      for (const q of list) q.T.draw({ k, s, keep, L, ...q });
      [0, U - 1].forEach((u, i) => ends[i] && s.boardV(u, 0, ends[i], L.corner));
      for (const v of o.bands ?? []) s.boardH(1, v, U - 2, L.band);
      return s;
    };
    // A whole body: a flush stone foot a tile high and four walls V high on it. q: { x0, z0, x1, z1, V, y0 = 0, foot = true,
    // front, back, left, right: openings, skip: [sides left out], trim = V - 1 (the roof takes the last row), bands, corners: as facade() takes them, by side: { front: ... } }.
    // Gives its sides. A gable a tile out begins at V, so nothing of the end wall may reach higher than V - 1.
    k.body = (q, L) => {
      const { x0, z0, x1, z1, V, y0 = 0, foot = true, skip = [], trim = V - 1 } = q,
        S = k.sides(x0, z0, x1, z1, y0 + (foot ? 1 : 0));
      if (foot) k.box(x0, y0, z0, x1, y0 + 1, z1, L.stone);
      for (const n in S) if (!skip.includes(n)) k.facade(S[n], n == 'front' || n == 'back' ? z1 - z0 : x1 - x0, V, q[n] ?? [], L, { trim, below: q.below, bands: q.bands?.[n], corners: q.corners?.[n] });
      return S;
    };

    // ---- roofs ----
    // A 45 degree triangle a tile thick across [a, b] at depth at, h high; fill: the middle too.
    const triangle = (l, a, b, at, y, h, c, fill, inward = 1, light = null) => {
      const put = (u, v, side) => {
        const q = (i, j) => (l == 0 ? [0, j, i] : [i, j, 0]);
        const s = solid('HalfBlock', l == 0 ? [1, 4, 4] : [4, 4, 1], [q(1 - side, 0), q(side, 0), q(1 - side, 1)], [q(side, 1)]);
        l == 0 ? k.put(s, at, v, u, c) : k.put(s, u, v, at, c);
      };
      const slab = (u, v, w) => (l == 0 ? k.box(at, v, u, at + 1, v + 4, u + w, c) : k.box(u, v, at, u + w, v + 4, at + 1, c));
      for (const i of run(0, h)) {
        put(a + i, y + i, 0), put(b - i - 4, y + i, 1);
        const u0 = a + i + 4,
          u1 = b - i - 4;
        if (!fill || u1 <= u0) continue;
        if (!i && light) {
          light(u0, u1);
          continue;
        }
        if (u1 - u0 >= 4) slab(u0, y + i, u1 - u0);
        else {
          // The last one to three tiles up the middle: posts reaching inwards.
          const p = solid('Block', l == 0 ? [4, 4, 1] : [1, 4, 4]),
            deep = inward > 0 ? at : at - 3;
          for (let u = u0; u < u1; u++) l == 0 ? k.put(p, deep, y + i, u, c) : k.put(p, u, y + i, deep, c);
        }
      }
    };
    // A 45 degree roof with its ridge along l (0 x, 2 z). [a, b]: from eave to eave, an even span of 10 or more; [p, q]:
    // along the ridge; y: the eaves' foot. Over walls 0..W with their top at Y: a = -2, b = W + 2, y = Y - 1, p and q a
    // tile past the end walls. ends: 'gable', 'light' (a gable with a window at its foot, for b - a of 16 or more) or
    // 'open' (it runs into another roof) for p and q. Gives the ridge's height.
    k.gable = (l, [a, b], [p, q], y, L, { ends = ['gable', 'gable'], step = 3, ridge = true } = {}) => {
      const h = (b - a) / 2,
        [e0, e1] = ends.map((e) => e != 'open');
      // The window: a head board covers its top row, where the slopes' second pair of triangles comes in behind it.
      const window = (e, face, out) => e != 'light' || h < 8 ? null : (u0, u1) => {
        const s = k.side(2 - l, out, face, 0, y),
          u = (a + b) / 2 - 1;
        k.wall(k.side(2 - l, out, face, u0, y), u1 - u0, 4, [[u - u0, u - u0 + 2, 0, 4]], L.gable);
        const lintel = far(L.lintel, L.gable) < 15 ? L.verge : L.lintel;
        WINDOWS.sixpane.draw({ k, s, keep, L: { ...L, lintel }, u, v: 0, w: 2, h: 4 });
        s.shelf(u - 1, 0, 4, lintel, -1); // its underside, seen from below
      };
      // The raised edge is two rows of triangles, half a length apart: one alone comes to nothing where two of them meet,
      // and shows the inside of the house there.
      const edge = (at) => (triangle(l, a, b, at, y, h, L.verge, false), triangle(l, a + 2, b - 2, at, y + 2, h - 2, L.verge, false));
      if (e0) triangle(l, a + 1, b - 1, p, y, h - 1, L.gable, true, 1, window(ends[0], p, -1)), edge(p + 1);
      if (e1) triangle(l, a + 1, b - 1, q - 1, y, h - 1, L.gable, true, -1, window(ends[1], q, 1)), edge(q - 2);
      const from = p + (e0 ? 2 : 0),
        to = q - (e1 ? 2 : 0),
        m = (a + b) / 2;
      for (let at = from; at < to; at++) triangle(l, a + 1, b - 1, at, y, h - 1, L.roof, false);
      if (to - from >= 4)
        for (let i = step - 1; i < h - 2; i += step) for (const u of [a + 1 + i, b - 1 - i]) l == 0 ? k.beam(0, 1, from, y + i - 1, u, to - from, L.course) : k.beam(2, 1, u, y + i - 1, from, to - from, L.course);
      if (ridge) l == 0 ? k.rod(0, from, y + h - 1, m, to - from, L.ridge) : k.rod(2, m, y + h - 1, from, to - from, L.ridge);
      return y + h - 1;
    };
    // Four gables over a square tower with its corner at (x, z), w wide (even, 8 or more), its top at y, on a course a tile
    // out that takes the tower's last row. top: 'rod', 'lantern' or null. Gives the height of what is on top.
    k.cap = (x, z, w, y, L, top = 'rod') => {
      k.box(x - 1, y - 1, z - 1, x + w + 1, y, z + w + 1, L.band);
      for (const l of [0, 2]) k.gable(l, l ? [x - 1, x + w + 1] : [z - 1, z + w + 1], l ? [z - 1, z + w + 1] : [x - 1, x + w + 1], y, L);
      const m = [x + w / 2, z + w / 2],
        t = y + w / 2;
      if (top == 'rod') return k.rod(1, m[0], t - 1, m[1], 5, L.ridge), t + 4;
      if (top != 'lantern') return t;
      k.box(m[0] - 2, t - 3, m[1] - 2, m[0] + 2, t + 4, m[1] + 2, L.wall);
      k.box(m[0] - 3, t + 4, m[1] - 3, m[0] + 3, t + 5, m[1] + 3, L.verge);
      k.helm(m[0] - 2, t + 5, m[1] - 2, L);
      k.rod(1, m[0], t + 6, m[1], 5, 40);
      return t + 11;
    };
    // The same four gables 4 x 4 and 2 high, for a lantern or a post.
    k.helm = (x, y, z, L) => {
      const S = k.sides(x, z, x + 4, z + 4, y);
      for (const s of [S.front, S.right]) for (let d = 0; d > -4; d--) s.tip(0, 0, d == 0 || d == -3 ? L.verge : L.roof, d);
    };
    // A flatter roof, two up over four, for snow and wide eaves. As gable(), but [a, b] is a multiple of 8 and the eaves
    // may hang out as far as you like over walls [c, d] (their top at y). Its ends are closed with rows in L.gable, in
    // steps along the ridge at p0 and q0, the end walls' planes.
    k.low = (l, [a, b], [p, q], y, L, { walls: [c, d], ends: [p0, q0] }) => {
      const n = (b - a) / 8;
      for (let i = 0; i < n; i++)
        for (const [u, dir] of [[a + 4 * i, 1], [b - 4 * i - 4, 0]]) l == 0 ? k.slope(p, u, q, u + 4, y + 2 * i, dir + 2, L.roof) : k.slope(u, p, u + 4, q, y + 2 * i, dir, L.roof);
      for (const [face, out] of [[p0, -1], [q0, 1]]) {
        const s = k.side(2 - l, out, face, 0, y);
        for (let v = 0; v < 2 * n - 1; v++) {
          const u0 = max(c, a + 2 * v + 2),
            u1 = min(d, b - 2 * v - 2);
          if (u1 - u0 >= 4) for (const u of run(u0, u1)) s.row(u, v, L.gable);
        }
      }
      const m = (a + b) / 2;
      l == 0 ? k.rod(0, p + 1, y + 2 * n, m, q - p - 2, L.ridge) : k.rod(2, m, y + 2 * n, p + 1, q - p - 2, L.ridge);
      return y + 2 * n;
    };
    // A hipped roof with a board hanging along its eaves (it takes the row below y) and a ridge. Sides 8, 12, 16 ... close to a point or a ridge.
    k.hipped = (x0, z0, x1, z1, y, L, up = 99) => {
      const t = k.hip(x0, z0, x1, z1, y, L.roof, up);
      for (const s of Object.values(k.sides(x0, z0, x1, z1, y - 1))) s.boardH(0, 0, s.l == 2 ? z1 - z0 : x1 - x0, L.verge);
      const w = min(x1 - x0, z1 - z0) / 2,
        long = abs(x1 - x0 - z1 + z0);
      if (up == 99 && long > 3) x1 - x0 > z1 - z0 ? k.rod(0, x0 + w, t, z0 + w, long, L.ridge) : k.rod(2, x0 + w, t, z0 + w, long, L.ridge);
      return t;
    };
    // A dormer 4 wide on a wall's plane with its window's foot at v, which is the wall's top or higher. The ridge behind
    // it must be 7 or more over v.
    k.dormer = (s, u, v, L) => {
      for (const a of [u, u + 3]) s.post(a, v, L.wall);
      keep(() => { for (const a of [u + 1, u + 2]) s.post(a, v, L.glass); });
      for (const a of [u + 1, u + 3]) s.rodV(a, v, 4, L.jamb);
      s.rodV(u + 2, v, 4, L.bar, true), s.shelf(u, v, 4, L.lintel);
      for (let d = 1; d > -6; d--) s.tip(u, v + 4, d == 1 ? L.verge : L.roof, d);
    };
    // A small gable across the eave over a wall w wide (8 or more, even) from u, its roof running back deep tiles into the
    // main one. V: the main gable's y as seen from the wall's foot (its walls' top - 1). The main ridge must be w / 2 + 3 or
    // more over V. From w 12 on it has a window.
    k.crossGable = (s, u, w, V, L, deep) => {
      const p = [s.face + s.out, s.face - s.out * deep];
      return k.gable(s.n, [s.u0 + u - 2, s.u0 + u + w + 2], [min(...p), max(...p)], s.y0 + V + 1, L, { ends: s.out > 0 ? ['open', 'light'] : ['light', 'open'] });
    };

    // ---- on and round the walls ----
    // A chimney 4 long along l and 2 wide from y0 to y1, a slab on it (of the same colour: their ends meet in one
    // plane) and pots on that.
    k.chimney = (l, x, z, y0, y1, L) => {
      const [w, d] = l == 0 ? [4, 2] : [2, 4];
      k.box(x, y0, z, x + w, y1, z + d, L.brick);
      for (let i = 0; i < 4; i++) l == 0 ? k.beam(2, 0, x + i, y1, z - 1, 4, L.brick) : k.beam(0, 2, x - 1, y1, z + i, 4, L.brick);
      for (const i of [1, 3]) l == 0 ? k.rod(1, x + i, y1, z + 1, 1, 3) : k.rod(1, x + 1, y1, z + i, 1, 3);
    };
    // A course a tile out all round the top of walls, and under it, when teeth (a colour), a short rod every other tile.
    k.cornice = (x0, z0, x1, z1, y, c, teeth = null) => {
      k.box(x0 - 1, y, z0 - 1, x1 + 1, y + 1, z1 + 1, c);
      if (teeth) for (const s of Object.values(k.sides(x0, z0, x1, z1, y))) for (let u = 1; u < (s.l == 2 ? z1 - z0 : x1 - x0); u += 2) s.rodV(u, -1, 1, teeth);
    };
    // A balcony w wide, its floor's top at v, 2 out: rail posts of rods, a rail, and brackets under it.
    k.balcony = (s, u, v, w, L) => {
      s.box(u, v - 1, -2, u + w, v, 2, L.corner == L.wall ? L.lintel : L.corner);
      const c = L.bar == 40 || far(L.wall, 40) > 20 ? 40 : 2;
      for (let i = 0; i <= w; i += i + 2 > w && i < w ? w - i : 2) s.rodV(u + i, v, 2, c, false, 2);
      s.shelf(u, v + 2, w, L.lintel, 1);
      for (const i of [0, w]) s.rodOut(u + i, v + 1, 2, c);
      for (const i of [1, w - 1]) s.rodOut(u + i, v - 1, 1, c);
    };
    // A roof over a door or window from u, w wide (4 or more), its foot at v. kind: 'slab', 'lean' (falls away over four
    // tiles, on two posts from the ground when posts) or 'gable' (4 wide).
    k.canopy = (s, u, v, w, L, kind = 'slab', posts = false) => {
      if (kind == 'gable') {
        for (const d of [2, 1]) s.tip(u, v, d == 2 ? L.verge : L.roof, d);
      } else if (kind == 'lean') {
        s.lean(u, v, w, L.roof, posts ? 4 : 2);
        if (posts) for (const e of [0, w]) s.rodV(u + e, -s.y0, v + s.y0, L.lintel, false, 3);
      } else {
        s.box(u, v, -2, u + w, v + 1, 2, L.roof);
      }
    };
    // Steps up to a door: n of them, each a tile high and two out.
    k.steps = (s, u, w, L, n = 1) => {
      for (let i = 0; i < n; i++) s.box(u - i, -1 - i, -2, u + w + i, -i, 2 + 2 * i, L.stone);
    };

    // ---- round towers ----
    // The four corners of a drum w wide round (cx, cz), one tile high at y: quarter discs when round, else cut at 45 degrees
    // so that all eight sides are about as long. full: closed to the middle, not only along the edge.
    const cutOf = (w, round) => (round || w < 18 ? 4 : w < 24 ? 6 : 8);
    const corners = (cx, cz, w, y, c, round, full) => {
      const o = w / 2,
        n = cutOf(w, round);
      for (const a of [0, 1]) for (const b of [0, 1]) {
        const p = solid(round ? 'BlockOuterCorner' : 'HalfBlock', [4, 1, 4], [[1 - a, 0, 1 - b], [a, 0, 1 - b], [1 - a, 0, b]], [[a, 0, b]]),
          put = (q, i, j) => k.put(q, a ? cx + o - 4 - i : cx - o + i, y, b ? cz + o - 4 - j : cz - o + j, c);
        for (const i of run(0, n)) put(p, i, n - 4 - i);
        if (full && n > 4) put(n == 8 ? solid('Block', [4, 1, 4]) : p, n - 4, n - 4);
      }
    };
    // A drum w wide (12 or more, even) round (cx, cz), from y, h high (4 or more): four flat sides and four corners, cut at
    // 45 degrees, or with round: true rounded (a good circle at 12, a square with soft corners above 16). Closed on top.
    // openings: { front, back, left, right } as for facade(), with u from the flat side's own low end; flat(w) says how
    // wide that is. Stack them with w falling by 2 for a tower that tapers. Gives its sides.
    k.flat = (w, round = false) => w - 2 * cutOf(w, round);
    k.drum = (cx, cz, w, y, h, L, openings = {}, { round = false, c = L.wall } = {}) => {
      const o = w / 2,
        n = cutOf(w, round),
        S = { front: k.side(2, 1, cx + o, cz - o + n, y), back: k.side(2, -1, cx - o, cz - o + n, y), right: k.side(0, 1, cz + o, cx - o + n, y), left: k.side(0, -1, cz - o, cx - o + n, y) };
      for (const m in S) k.facade(S[m], w - 2 * n, h, openings[m] ?? [], { ...L, wall: c }, { corners: [0, 0] });
      for (let v = 0; v < h - 1; v++) corners(cx, cz, w, y + v, c, round);
      k.disc(cx, cz, w, y + h - 1, c, round);
      return S;
    };
    // One whole layer of a drum, for floors, courses and rims.
    k.disc = (cx, cz, w, y, c, round = false) => {
      const o = w / 2,
        n = cutOf(w, round);
      corners(cx, cz, w, y, c, round, true);
      k.box(cx - o, y, cz - o + n, cx + o, y + 1, cz + o - n, c), k.box(cx - o + n, y, cz - o, cx + o - n, y + 1, cz + o, c);
    };
    return k;
  }

  // ==== windows ======================================================================================================
  // w, h: the hole. draw({ k, s, keep, L, u, v, w, h, ...what the opening has besides }): keep(() => ...) round the
  // glass. They stay within one tile either side of the hole (shutters and flowers two), and between v - 1 and v + h + 1.
  // Where boards of two colours end side by side one is longer: equal ends would lie in one plane.
  const pane = ({ s, keep, L, u, v, w, h }, c = L.glass, p = 0) => keep(() => {
    if (w >= 4 && h >= 4) for (const a of run(u, u + w)) for (const b of run(v, v + h)) s.plate(a, b, c, p);
    else for (let a = u; a < u + w; a++) for (const b of run(v, v + h)) s.post(a, b, c, p);
  });
  // Jambs either side up to a head board over the hole's top row, and a sill a tile out.
  const casing = ({ s, L, u, v, w, h }, jamb = L.jamb) => {
    for (const a of [u, u + w]) s.rodV(a, v, h - 1, jamb);
    s.boardH(u - 1, v + h - 1, w + 2, L.lintel), s.shelf(u - 1, v, w + 2, L.lintel);
  };
  // Where a rod's end stays in the open the white ones, blue there, are grey instead.
  const plain = (L) => (L.jamb == 2 ? 1 : L.jamb);
  // The thin bars are 4 long and reach through that head: a shelf along its top covers their ends.
  const cover = ({ s, L, u, v, w, h }) => s.shelf(u - 1, v + h, w + 2, L.lintel);
  const WINDOWS = {
    // Two tall lights between a shelf and a sill.
    sash: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o), s.rodV(u + 1, v, 4, L.bar, true), s.shelf(u - 1, v, 4, L.jamb), cover(o);
      for (const a of [u, u + 2]) s.rodV(a, v, 4, L.jamb);
    } },
    // Under a head board with a bar across, two small panes over two large, all of the frame in the bars' colour.
    sixpane: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o), casing(o, L.bar), s.rodV(u + 1, v, 3, L.bar), s.rodH(u, v + 2, 2, L.bar);
    } },
    // A taller light between open shutters, a shelf over and under it.
    shutters: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o), s.rodV(u + 1, v, 4, L.bar, true), s.rodH(u, v + 2, 2, L.bar);
      for (const a of [u - 1, u + 2]) s.boardV(a, v, 4, L.leaf);
      for (const e of [0, 4]) s.shelf(u - 2, v + e, 6, L.lintel);
    } },
    // Four lights across with a bar near the top, for a ground floor.
    casement: { w: 4, h: 4, draw(o) {
      const { s, L, u, v, w } = o;
      pane(o), casing(o), cover(o), s.rodH(u, v + 2, w, L.bar, true);
      for (let a = 1; a < w; a++) s.rodV(u + a, v, a == w / 2 || L.thick ? 3 : 4, L.bar, a != w / 2);
    } },
    // A sash over a box of flowers.
    flowers: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o), cover(o), s.rodV(u + 1, v, 4, L.bar, true);
      for (const a of [u, u + 2]) s.rodV(a, v, 4, L.jamb);
      s.shelf(u - 2, v - 1, 6, L.box), s.boardH(u - 2, v - 1, 6, L.box, 1), s.shelf(u - 1, v, 4, L.bloom);
    } },
    // In a frame of flat boards under a small shelf.
    cased: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o), s.rodV(u + 1, v, 4, L.bar, true), s.rodH(u, v + 2, 2, L.bar);
      for (const a of [u - 1, u + 2]) s.boardV(a, v, 4, L.lintel);
      for (const e of [0, 4]) s.shelf(u - 1, v + e, 4, L.lintel);
    } },
    // Two of those with one board between them.
    twin: { w: 5, h: 4, draw(o) {
      const { s, keep, L, u, v } = o;
      keep(() => { for (const a of [0, 1, 3, 4]) s.post(u + a, v, L.glass); });
      s.post(u + 2, v, L.wall);
      for (const a of [-1, 2, 5]) s.boardV(u + a, v, 4, L.lintel);
      for (const a of [1, 4]) s.rodV(u + a, v, 4, L.bar, true);
      for (const a of [0, 3]) s.rodH(u + a, v + 2, 2, L.bar);
      for (const e of [0, 4]) s.shelf(u - 1, v + e, 7, L.lintel);
    } },
    // Small leaded panes, any width from 4.
    leaded: { w: 4, h: 4, draw(o) {
      const { s, L, u, v, w } = o;
      pane(o), casing(o), cover(o);
      for (let a = 1; a < w; a++) (a % 2 == 0 || !L.thick) && s.rodV(u + a, v, a % 2 ? 4 : 3, L.bar, a % 2 > 0);
      for (const e of [1, 2]) s.rodH(u, v + e, w, L.bar, true);
    } },
    // Paper behind a lattice, between two boards.
    lattice: { w: 4, h: 4, draw(o) {
      const { s, L, u, v, w } = o;
      pane(o);
      for (let a = 0; a <= w; a++) s.rodV(u + a, v, 4, L.bar, a > 0 && a < w);
      for (const e of [1, 3]) s.rodH(u, v + e, w, L.bar, true);
      for (const e of [0, 4]) s.shelf(u - 1, v + e, w + 2, L.lintel);
    } },
    // A narrow light under a small gable of its own.
    gothic: { w: 2, h: 7, draw(o) {
      const { s, L, u, v, h } = o;
      pane(o), s.rodV(u + 1, v, h, L.bar, true);
      for (const a of [u, u + 2]) s.rodV(a, v, h, L.jamb);
      for (let e = 2; e < h; e += 2) s.rodH(u, v + e, 2, L.jamb);
      s.tip(u - 1, v + h, L.lintel, 1), s.shelf(u - 1, v, 4, L.lintel);
    } },
    // A pointed church window 4 wide: glass and wall meet along the two slopes of its head. h from 8.
    lancet: { w: 4, h: 9, draw(o) {
      const { s, k, keep, L, u, v, h } = o,
        n = 2 - s.l;
      pane({ ...o, h: h - 4 });
      for (const a of [0, 1])
        for (const inner of [0, 1]) {
          // Two steep triangles 2 wide and 4 high fill each half of the head: the wall outside, the glass inside.
          const q = (i, j) => (s.l == 2 ? [0, j, i] : [i, j, 0]),
            hi = inner ? 1 - a : a,
            d = [4, 4, 4];
          d[s.l] = 2;
          const p = inner ? solid('BlockSlopedUp', d, [q(hi, 0), q(1 - hi, 0), q(hi, 1)], [q(1 - hi, 1)]) : solid('BlockSlopedUp', d, [q(hi, 1), q(1 - hi, 1), q(hi, 0)], [q(1 - hi, 0)]);
          const put = () => k.put(p, ...s.at(s.back(0, d[n]), v + h - 4, u + 2 * a), inner ? L.glass : L.wall);
          inner ? keep(put) : put();
        }
      for (const a of [u, u + 4]) s.rodV(a, v, h - 4, plain(L));
      s.rodV(u + 2, v, h, plain(L));
      for (let e = 2; e < h - 3; e += 2) s.rodH(u, v + e, 4, plain(L));
      s.shelf(u - 1, v, 6, L.lintel);
    } },
    // A round window 8 across with a wheel in it, for the end of a church or a hall.
    rose: { w: 8, h: 8, draw(o) {
      const { s, keep, L, u, v } = o;
      for (const a of [0, 1]) for (const b of [0, 1]) keep(() => s.arc(u + 4 * a, v + 4 * b, o.colours?.[(a + b) % 2] ?? L.glass, 1 - a, 1 - b)), s.hollow(u + 4 * a, v + 4 * b, L.wall, a, b);
      s.rodV(u + 4, v, 8, plain(L)), s.rodH(u, v + 4, 8, plain(L));
      for (const a of [2, 6]) s.rodV(u + a, v + 1, 6, plain(L)), s.rodH(u + 1, v + a, 6, plain(L));
    } },
    // A light standing on its point in a niche with a frame.
    diamond: { w: 4, h: 4, draw(o) {
      const { s, keep, L, u, v } = o;
      s.plate(u, v, L.wall, -1);
      keep(() => { s.tip(u, v + 2, L.glass), s.tip(u, v, L.glass, 0, true); });
      s.rodV(u + 2, v, 4, L.bar, true), s.rodH(u, v + 2, 4, L.bar, true);
      for (const a of [u, u + 4]) s.rodV(a, v, 4, L.jamb);
      for (const e of [0, 4]) s.shelf(u - 1, v + e, 6, L.lintel);
    } },
    // An arrow slit.
    slit: { w: 1, h: 4, draw(o) {
      pane(o, C.black);
    } },
    // Deep in a thick wall under a wooden head.
    niche: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o, L.glass, -1), s.boardH(u - 1, v + 3, 4, L.lintel);
      s.rodV(u + 1, v, 3, L.bar, false, -1);
    } },
    // Slats across a dark opening, for a belfry or a barn.
    louvre: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      pane(o, C.black), casing(o);
      for (const e of [1, 2]) s.rodH(u, v + e, 2, L.jamb);
    } },
    // A glazed bay a tile out on a sill, under a roof of its own.
    oriel: { w: 6, h: 5, flat: true, draw(o) {
      const { s, keep, L, u, v, w } = o;
      s.box(u, v, -3, u + w, v + 5, 1, L.lintel);
      keep(() => { for (const a of run(u + 1, u + w - 1)) s.boardH(a, v + 1, 4, L.glass, 1), s.boardH(a, v + 2, 4, L.glass, 1), s.boardH(a, v + 3, 4, L.glass, 1); });
      for (const a of [u, u + w - 1]) s.boardV(a, v, 5, L.lintel, 1);
      s.boardH(u + 1, v + 4, w - 2, L.lintel, 1), s.boardH(u + 1, v, w - 2, L.lintel, 1);
      for (let a = 2; a < w - 1; a += 2) s.fin(u + a, v, 5, L.lintel, 1);
      s.shelf(u, v, w, L.lintel, 1), s.lean(u, v + 5, w, L.roof, 2);
    } },
    // A shop's window over a painted panel, under a striped awning.
    shop: { w: 4, h: 5, draw(o) {
      const { s, L, u, v, w, h } = o;
      pane({ ...o, v: v + 1, h: h - 1 }), s.row(u, v, L.leaf), w > 4 && s.row(u + w - 4, v, L.leaf);
      for (const a of [u, u + w]) s.rodV(a, v, h - 1, L.jamb);
      for (let a = 1; a < w; a++) s.rodV(u + a, v + 1, a == w / 2 || L.thick ? 3 : 4, L.bar, a != w / 2);
      s.shelf(u - 1, v + 1, w + 2, L.lintel), s.boardH(u - 1, v + h - 1, w + 2, L.lintel);
      s.lean(u - 1, v + h, w + 2, L.leaf, 3);
    } },
  };

  // ==== doors ========================================================================================================
  // As windows; v is 0. All but the gates are 4 high with a head board or a shelf in the row over them. over: true leaves
  // the head board out, for a slab or lean-to that takes its place.
  const leaf = (o, c = o.L.door) => pane(o, c);
  const DOORS = {
    // Planks between posts.
    plank: { w: 2, h: 4, draw(o) {
      const { s, L, u, v } = o;
      leaf(o), s.rodV(u + 1, v, 4, L.jamb, true);
      for (const a of [u, u + 2]) s.rodV(a, v, 4, L.jamb);
      if (!o.over) s.boardH(u - 1, v + 4, 4, L.lintel);
    } },
    // In two halves, one over the other.
    stable: { w: 2, h: 4, draw(o) {
      DOORS.plank.draw(o), o.s.rodH(o.u, o.v + 2, 2, o.L.jamb);
    } },
    // Under a small gable on brackets.
    hooded: { w: 2, h: 4, draw(o) {
      const { s, k, L, u, v } = o;
      leaf(o), s.rodV(u + 1, v, 4, L.jamb, true), s.rodH(u, v + 2, 2, L.jamb);
      for (const a of [u, u + 2]) s.rodV(a, v, 4, L.jamb);
      k.canopy(s, u - 1, v + 4, 4, L, 'gable');
    } },
    // Between two narrow lights.
    lights: { w: 4, h: 4, draw(o) {
      const { s, keep, L, u, v } = o;
      keep(() => { for (const a of [0, 3]) s.post(u + a, v, L.glass); for (const a of [1, 2]) s.post(u + a, v, L.door); });
      for (const a of [0, 1, 3, 4]) s.rodV(u + a, v, 4, L.jamb);
      if (!o.over) s.boardH(u - 1, v + 4, 6, L.lintel);
    } },
    // Two leaves in a frame of boards, a gable over them.
    double: { w: 4, h: 4, draw(o) {
      const { s, L, u, v } = o;
      leaf(o), s.rodV(u + 2, v, 4, L.jamb);
      for (const a of [1, 3]) s.rodV(u + a, v, 4, L.jamb, true);
      for (const a of [u - 1, u + 4]) s.boardV(a, v, 4, L.lintel);
      s.shelf(u - 1, v + 4, 6, L.lintel), s.tip(u, v + 4, L.lintel, 1);
    } },
    // A lattice that slides.
    sliding: { w: 4, h: 4, draw(o) {
      const { s, L, u, v, w } = o;
      pane(o);
      for (let a = 0; a <= w; a++) s.rodV(u + a, v, 4, L.bar, a % 2 > 0);
      for (const e of [1, 2, 3]) s.rodH(u, v + e, w, L.bar, true);
      if (!o.over) s.boardH(u - 1, v + 4, w + 2, L.lintel);
    } },
    // A gate 8 wide under a round arch, its leaves a tile deep. h from 8.
    arch: { w: 8, h: 8, draw(o) {
      const { s, L, u, v, h } = o;
      pane(o, o.open ? C.black : L.door, -1);
      for (const a of [0, 1]) s.hollow(u + 4 * a, v + h - 4, o.ring ?? L.wall, a, 1);
      if (o.open) return;
      if (!L.stock) s.rodV(u + 4, v, h, 40, true, -1);
      for (const e of [1, h - 4]) s.boardH(u, v + e, 8, C.black, -1);
    } },
    // Two barn doors with a frame and a cross board each.
    barn: { w: 6, h: 6, draw(o) {
      const { s, L, u, v, w, h } = o;
      leaf(o);
      for (const a of [-1, w]) s.boardV(u + a, v, h, L.lintel);
      s.boardH(u - 1, v + h, w + 2, L.lintel), s.rodV(u + w / 2, v, h, L.jamb);
      for (const e of [1, 4]) s.rodH(u, v + e, w, L.jamb);
    } },
  };

  // ==== a village ====================================================================================================
  // Forms by kind; each file of buildings adds its own: F.FORMS.house = ['h1' ...], the first three the plainest.
  const FORMS = {};
  const shuffled = (list, r) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Decks for one village, drawn once from r: gives (i, kind) => ({ form, look }) for make(kind, r, { form, look }), so
  // that no two houses of it are alike: each has the next form, the next scheme of colours and the next family.
  function village(look, r) {
    const name = lookName(look),
      schemes = shuffled(fitting(name, look), r),
      decks = new Map(),
      seen = new Set();
    // Neighbours in the deck have neither wall nor roof in common where it can be helped.
    for (let i = 1; i < schemes.length; i++) {
      const j = schemes.findIndex((s, n) => n >= i && s[0] != schemes[i - 1][0] && s[3] != schemes[i - 1][3]);
      if (j > i) [schemes[i], schemes[j]] = [schemes[j], schemes[i]];
    }
    const deck = (kind) => {
      if (!decks.has(kind)) {
        const all = FORMS[kind] ?? [null];
        decks.set(kind, { forms: [...shuffled(all.slice(0, 3), r), ...shuffled(all.slice(3), r)], families: shuffled(familiesOf(name, kind), r) });
      }
      return decks.get(kind);
    };
    return (i, kind = 'house') => {
      const { forms, families } = deck(kind);
      for (let t = 0; ; t++) {
        const form = forms[i % forms.length],
          a = (i + t) % schemes.length,
          b = (i + floor(i / families.length) + floor(t / schemes.length)) % families.length,
          key = [kind, form, a, families[b]].join();
        if (seen.has(key) && t < schemes.length * families.length) continue;
        seen.add(key);
        return { form, look: dress(look, schemes[a], families[b]) };
      }
    };
  }

  root.TM.autodecoFacade = { kit, style, village, dress, mend, frames, lookName, SCHEMES, ROLES, FAMILIES, WINDOWS, DOORS, FORMS, STOREYS, LIGHT, far, run };
})();
