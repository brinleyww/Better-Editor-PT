// Auto deco's architect: designs a house for one spot instead of taking a finished form. Loaded after
// tm_autodeco_world.js (it uses the windows of that file, of tm_autodeco_country.js and of tm_autodeco_houses.js).
//
//   B.make('house', r, { look, site })      a house for this plot, looking along +x like every building
//   TM.autodecoDesign.house(r, look, site)  the same before make(): { k, design }
//
// site, all of it optional:
//   w, d        free tiles along the front and away from it
//   front       which way the house looks on the map, as the turn k the land gives it (0 +x, 1 -z, 2 -x, 3 +z); then slope,
//               sides and view are given as they lie on the map
//   slope       height of the ground at the corners [x- z-, x- z+, x+ z-, x+ z+], in tiles
//   sides       { left, right, back }: 'free', 'joined' (a neighbour's wall stands there) or 'road' (seen from it). left is
//               the left hand of someone in the door looking out, the low z side. With front: { 'x+', 'x-', 'z+', 'z-' }
//   role        who lives there, a name of ROLES; wealth 0..1; density: 'lone', 'village' or 'street'
//   neighbours  [design ...] of the houses next to it, for eaves, colours, who lives there, and so as not to look the same
//   view        the side the water or the landmark is on, named as in sides; water: true when it is water
//
// The design that comes back says what a caller needs to place it: plot (where the site lies round the build), lift, door,
// fits (false: the plot is under 14 tiles or falls more than 14, the house is bigger than it or stands high), and reach (how
// many tiles steps, signs and eaves go past each edge of the plot). An open edge wants 2 tiles to what is next to it.
//
// How it goes: the role gives the rooms (programme), they become volumes on the plot (massing), every volume gets a roof
// that meets the others (roofs), the walls get their openings by axes and storeys (fronts), and a critic marks the whole.
// Six are designed, the best one without a fault is built. Nothing here is a finished house: only rules.
//
// Everything is in tiles, y up. The plot is x 0..d (front at d) by z 0..w. u, v, p on a wall as in tm_autodeco_facade.js.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    B = root.TM.autodecoBuilds,
    F = root.TM.autodecoFacade,
    { solid, C, BUILDINGS } = B,
    { WINDOWS, DOORS, FAMILIES, far, run } = F,
    { abs, min, max, floor, ceil, round } = Math;
  const clamp = (v, a, b) => max(a, min(b, v)),
    even = (n) => 2 * round(n / 2),
    number = (v, other) => (Number.isFinite(v) ? v : other),
    sum = (list, f) => list.reduce((n, q) => n + f(q), 0);
  const SIDES = { front: [2, 1], back: [2, -1], right: [0, 1], left: [0, -1] },
    ACROSS = { front: 'back', back: 'front', left: 'right', right: 'left' };
  // Random numbers of their own for every try, so that one try more or less changes nothing in the others.
  const rng = (seed) => {
    let a = seed >>> 0 || 1;
    const r = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.int = (lo, hi) => lo + floor(r() * (hi - lo + 1));
    r.pick = (list) => list[floor(r() * list.length)];
    return r;
  };

  // ==== who lives there ==============================================================================================
  // size: how much room they need; rooms: what the house must have; maybe: what it gets when there is money or place;
  // tall: they build up, not out.
  const ROLES = {
    family: { size: 0.9, rooms: [], maybe: ['kitchen', 'porch', 'parlour'] },
    farmer: { size: 1, rooms: ['barn'], maybe: ['kitchen', 'shed'] },
    fisher: { size: 0.7, rooms: ['boat'], maybe: ['porch', 'shed'] },
    smith: { size: 0.85, rooms: ['forge'], maybe: ['kitchen'], hearth: 'forge' },
    baker: { size: 0.95, rooms: ['shop'], maybe: ['kitchen', 'shed'], hearth: 'breast' },
    innkeeper: { size: 1.6, rooms: ['parlour'], maybe: ['stable', 'kitchen', 'porch'], sign: true },
    merchant: { size: 1.15, rooms: ['shop', 'loft'], maybe: ['parlour', 'rooms', 'tower'], tall: true },
    miller: { size: 0.95, rooms: ['loft'], maybe: ['shed', 'barn'], tall: true },
    priest: { size: 0.85, rooms: ['chapel'], maybe: ['porch', 'kitchen'] },
    keeper: { size: 0.75, rooms: ['tower'], maybe: ['shed', 'porch'] },
    woodcutter: { size: 0.65, rooms: ['woodshed'], maybe: ['porch'] },
  };

  // ==== how each people builds =======================================================================================
  // roof: steep (one up over one), snow (flat and far out), hall (the east's), stone (low with a pediment) or flat.
  // widths: of a body across its ridge. gable: how readily it turns its gable to the road. pitch: from one window's middle
  // to the next. low, high: the window types of the ground and the upper floors in front, side: elsewhere, back.
  const CULTURES = {
    timber: { roof: 'steep', widths: [10, 12, 14, 16], gable: 0.45, pitch: 8, jetty: 0.35, studs: 0.45, stoneFoot: 0.4, chimneys: ['ridge', 'slim', 'breast'] },
    alpine: { roof: 'snow', widths: [12, 16], gable: 0.6, pitch: 8, stoneFoot: 1, balcony: 0.8, chimneys: ['slim', 'ridge'] },
    castle: { roof: 'steep', widths: [10, 12, 14, 16], gable: 0.5, pitch: 8, stepped: 0.65, chimneys: ['slim', 'breast'], slits: true, up: 1 },
    marble: { roof: 'stone', widths: [12, 16], gable: 0.35, pitch: 7, even: true, chimneys: [] },
    east: { roof: 'hall', widths: [12, 16], gable: 0.35, pitch: 8, even: false, chimneys: [] },
    adobe: { roof: 'flat', widths: [12, 14, 16], gable: 0.4, pitch: 7, chimneys: ['pot'], storey: 8 },
    sandstone: { roof: 'flat', widths: [12, 14], gable: 0.5, pitch: 7, chimneys: [], storey: 9, up: 1, even: false },
  };

  // ==== the site =====================================================================================================
  // The site with everything filled in, turned so that the house looks along +x.
  function settle(r, site, name) {
    const k = (((site.front ?? 0) % 4) + 4) % 4,
      NAMES = ['x+', 'z-', 'x-', 'z+'], // what the front is on the map at each turn
      local = ['front', 'left', 'back', 'right'], // the same way round
      onMap = (n) => NAMES[(local.indexOf(n) + k) % 4],
      sides = {};
    for (const n of local) sides[n] = site.sides?.[onMap(n)] ?? site.sides?.[n] ?? (n == 'front' ? 'road' : 'free');
    const view = local.find((n) => site.view && (onMap(n) == site.view || n == site.view)) ?? null;
    const joined = (sides.left == 'joined') + (sides.right == 'joined'),
      density = site.density ?? (joined ? 'street' : r.pick(['lone', 'village', 'village'])),
      near = Object.values(site.neighbours ?? []).filter(Boolean),
      wealth = clamp(number(site.wealth, 0.15 + 0.7 * r()), 0, 1);
    let role = site.role;
    if (!ROLES[role]) {
      const likely = density == 'street' ? ['merchant', 'baker', 'family', 'family', 'innkeeper', 'smith'] : density == 'lone' ? ['farmer', 'family', 'woodcutter', 'keeper', 'miller'] : ['family', 'family', 'farmer', 'smith', 'baker', 'priest', 'farmer', 'innkeeper'];
      if (view && site.water) likely.push('fisher', 'fisher', 'fisher');
      const others = likely.filter((q) => q == 'family' || near.every((n) => n.role != q));
      role = r.pick(others.length ? others : likely);
    }
    const W = max(14, floor(number(site.w, density == 'street' ? r.pick([14, 16, 20, 24]) : r.int(28, 38)))),
      D = max(14, floor(number(site.d, density == 'street' ? r.int(20, 28) : r.int(26, 36))));
    // Eaves hang over the walls: on a roomy plot the walls keep two tiles from its free edges. Only broad roofs reach out then,
    // by two tiles at most (design.reach says how far).
    const eaves = CULTURES[name].roof == 'flat' ? 1 : 2,
      side = clamp(floor((W - 20) / 2), 0, eaves),
      [ml, mr] = ['left', 'right'].map((n) => (sides[n] == 'joined' ? 0 : side)),
      mb = sides.back == 'joined' ? 0 : clamp(D - 24, 0, eaves),
      w = W - ml - mr,
      d = D - mb;
    // Corners by x and z of the house, low ones first, over the lowest of them.
    const raw = [0, 1, 2, 3].map((i) => number(site.slope?.[i], 0)),
      at = (hx, hz) => {
        const [X, Z] = [[hx, hz], [hz, 1 - hx], [1 - hx, 1 - hz], [1 - hz, hx]][k];
        return raw[2 * X + Z];
      },
      low = min(...raw),
      [g00, g01, g10, g11] = [at(0, 0), at(0, 1), at(1, 0), at(1, 1)].map((g) => g - low),
      ground = (x, z) => {
        const a = clamp((x + mb) / D, 0, 1),
          b = clamp((z + ml) / W, 0, 1);
        return (g00 * (1 - b) + g01 * b) * (1 - a) + (g10 * (1 - b) + g11 * b) * a;
      },
      over = (x0, z0, x1, z1, f) => f(ground(x0, z0), ground(x0, z1), ground(x1, z0), ground(x1, z1));
    // Is it a plot a house can stand on: 14 tiles each way, and no more than a storey or two from its low to its high end.
    const fits = number(site.w, 14) >= 14 && number(site.d, 14) >= 14 && max(g00, g01, g10, g11) <= 14;
    return { w, d, W, D, ml, mr, mb, fits, sides, view, water: !!site.water, joined, density, near, wealth, role, who: ROLES[role], ground, over, level: max(g00, g01, g10, g11) < 0.5, name };
  }

  // A look in the house's own colours: other ones than its neighbours have, where there is a choice.
  function dressed(r, look, S) {
    if (look.dressed) return apart(look, S);
    const next = F.village(look, r);
    let best = null,
      bs = -1;
    for (let i = 0; i < 5; i++) {
      const L = next(i, 'house').look,
        v = min(...S.near.map((n) => (n.wall != L.wall ? 2 : 0) + (n.roof != L.roof ? 1 : 0) + (n.family != L.family ? 0.5 : 0)), 9);
      if (v > bs) (bs = v), (best = L);
      if (v >= 3) break;
    }
    return apart(best, S);
  }
  // Where all houses of a people have one wall, the next one in a row takes another tone of the same stone, or a street
  // would look like one long wall. What the player asked for stays.
  const TONES = { sandstone: [3, 2], marble: [2, 3] };
  function apart(L, S) {
    const own = root.TM.autodecoLand?.LOOKS[S.name]?.some((q) => q.wall == L.wall),
      other = S.density != 'lone' && own && S.near.some((n) => n.wall == L.wall) && TONES[S.name]?.find((c) => c != L.wall && c != L.roof);
    return other ? paint(L, { wall: other, gable: L.gable == L.wall ? other : L.gable }) : L;
  }
  // A look with another wall, everything on it made to go with that.
  const paint = (L, change) => {
    const G = F.mend({ ...L, ...change });
    if (G.stock && (G.bar == 3 || G.bar == 40 ? 3 : 1) == G.wall) G.bar = G.wall == 3 ? 1 : 3;
    return F.frames(G);
  };

  // ==== volumes ======================================================================================================
  // One: { what, x0, z0, x1, z1, y (its floor), Y (top of its walls), tiers, join, host, side, R (its roof) }.
  // join: main, cross (its ridge at right angles into the host's), line (on in the host's own direction, lower), lean
  // (one slope against the host), tower (stands over a corner), top (on the host's flat roof). side: of the host.
  // A tier is a run of storeys with walls in one plane: { x0, z0, x1, z1, y0, V, L, levels: the feet of its windows }.
  const lat = (l) => (l == 2 ? ['x0', 'x1'] : ['z0', 'z1']), // across a ridge along l
    lng = (l) => (l == 2 ? ['z0', 'z1'] : ['x0', 'x1']),
    span = (v, l) => v[lat(l)[1]] - v[lat(l)[0]],
    area = (v) => (v.x1 - v.x0) * (v.z1 - v.z0),
    within = (q, x, z, o = 0) => x > q.x0 - o && x < q.x1 + o && z > q.z0 - o && z < q.z1 + o;

  // The roof's shape over a volume. l: its ridge; m: where that is across; e: how far it falls to each side of it; y: the
  // eaves' foot; rise; T: the ridge's height; [p, q]: from where to where along the ridge; ends: free, open (it runs into
  // the host) or flush (a neighbour's wall is there).
  function roofOf(v, P) {
    const { S, culture } = P,
      kind = v.flat ? 'flat' : culture.roof,
      l = v.l,
      [lo, hi] = lat(l).map((n) => v[n]),
      [s0, s1] = lng(l).map((n) => v[n]),
      names = l == 2 ? ['back', 'front', 'left', 'right'] : ['left', 'right', 'back', 'front'];
    if (kind == 'flat') return { kind, l, y: v.Y, T: v.Y + 2, a: lo, b: hi, p: s0, q: s1, m: (lo + hi) / 2 };
    const shut = names.map((n) => S.sides[n] == 'joined' && edgeOf(v, n, S));
    if (v.skirt) return { kind: 'hall', skirt: true, l, m: (lo + hi) / 2, e: [(hi - lo) / 2 + 4, (hi - lo) / 2 + 4], y: v.Y, T: v.Y + 2, rise: 0.5, p: s0 - (shut[2] ? 0 : 4), q: s1 + (shut[3] ? 0 : 4), ends: ['free', 'free'] };
    const W = hi - lo,
      steep = kind == 'steep',
      out = steep || v.join == 'lean' ? 2 : kind == 'snow' ? (shut[0] != shut[1] ? 4 : { 0: 4, 2: 3, 4: 2, 6: 5 }[W % 8]) : kind == 'hall' ? 4 : 2,
      rise = steep ? 1 : 0.5;
    let a = lo - (shut[0] ? 0 : out),
      b = hi + (shut[1] ? 0 : out);
    // One slope only: the ridge lies on the host's wall.
    let m = (a + b) / 2;
    if (v.join == 'lean') {
      const plus = v.side == 'front' || v.side == 'right',
        n = W + out,
        reach = steep ? n : 4 * ceil(n / 4);
      m = plus ? lo : hi;
      (a = plus ? m : m - reach), (b = plus ? m + reach : m);
    }
    const y = steep ? v.Y - 1 : v.Y,
      cut = steep ? 1 : 0, // the slope of a steep roof begins a tile inside its edge
      e = [max(0, m - a - cut), max(0, b - m - cut)],
      T = kind == 'hall' && v.join != 'lean' ? y + W / 2 : y + max(...e) * rise,
      reach = steep ? 1 : kind == 'snow' ? 3 : kind == 'hall' ? 4 : 1;
    const R = { kind, l, m, e, y, T, rise, p: s0 - (shut[2] ? 0 : reach), q: s1 + (shut[3] ? 0 : reach), ends: [shut[2] ? 'flush' : 'free', shut[3] ? 'flush' : 'free'] };
    if (v.join == 'cross' || v.join == 'line') {
      const H = v.host,
        plus = v.side == 'front' || v.side == 'right',
        wall = H[{ front: 'x1', back: 'x0', right: 'z1', left: 'z0' }[v.side]],
        sgn = plus ? 1 : -1;
      // Under the host's eaves it ends in the wall, else in the middle of the host's roof. A hipped one falls away again
      // behind that, inside the host.
      let to = v.join == 'line' || R.T <= H.Y - 1 ? wall - sgn * (kind == 'stone' ? 2 : 1) : H.R.m + sgn;
      if (kind == 'hall') to = v.join == 'line' ? wall - sgn * 6 : H.R.m - sgn * (W / 2 + 4);
      plus ? (R.p = to) : (R.q = to), (R.ends[plus ? 0 : 1] = 'open');
    }
    return R;
  }
  // Does a volume reach the plot's edge on that side?
  const edgeOf = (v, n, S) => ({ front: v.x1 >= S.d, back: v.x0 <= 0, left: v.z0 <= 0, right: v.z1 >= S.w }[n]);
  // A volume or a tier with n tiles round it, but for the sides where a neighbour stands: there it stays inside the wall.
  const wider = (v, n, S) => {
    const o = (name) => (S.sides[name] == 'joined' && edgeOf(v, name, S) ? -1 : n);
    return { x0: v.x0 - o('back'), x1: v.x1 + o('front'), z0: v.z0 - o('left'), z1: v.z1 + o('right') };
  };
  // How high a roof is over the middle of a tile, or nothing.
  function rises(R, x, z) {
    const c = R.l == 2 ? x : z,
      s = R.l == 2 ? z : x;
    if (s <= R.p || s >= R.q) return -1;
    if (R.kind == 'flat') return c > R.a && c < R.b ? R.y : -1;
    const t = c - R.m,
      e = t < 0 ? R.e[0] : R.e[1];
    if (abs(t) >= e) return -1;
    const slope = R.T - abs(t) * R.rise;
    if (R.kind != 'hall') return slope;
    // Hipped at the foot, a gable over that.
    const edge = min(e - abs(t), s - R.p, R.q - s) / 2,
      up = !R.skirt && min(s - R.p, R.q - s) > 4 && e - abs(t) > 5 ? R.T - abs(t) : 0;
    return max(R.y + min(edge, 2), up);
  }
  const inWalls = (v, x, y, z) => v.tiers.some((t) => y > t.y0 && y < t.y0 + t.V && within(t, x, z)) || (y > 0 && y < v.y && within(v, x, z));
  const inRoof = (v, x, y, z) => {
    const { R } = v;
    if (!R || y < R.y - (R.kind == 'hall' ? 1 : 0)) return false;
    const top = rises(R, x, z),
      s = R.l == 2 ? z : x,
      [s0, s1] = lng(R.l).map((n) => v[n]);
    // Past the walls under its ends a low roof is only as thick as its wedges: there is air below.
    if ((s < s0 || s > s1) && (R.kind == 'snow' || (R.kind == 'hall' && v.join == 'lean')) && y < top - 2) return false;
    return y < top;
  };

  // The storeys of a volume n floors high, and what they are of. Gives its tiers from floor y.
  function storeys(v, n, P, { L = P.L, foot = L } = {}) {
    const { culture } = P,
      { x0, z0, x1, z1 } = v,
      all = { x0, z0, x1, z1 },
      levels = (k, first = 1, h = 6) => Array.from({ length: k }, (_, i) => first + h * i);
    if (culture.roof == 'flat') {
      const h = culture.storey;
      v.tiers = [{ ...all, y0: v.y, V: h * n, L, levels: levels(n, 1, h) }];
    } else if (culture.roof == 'snow') {
      // One floor alone is a tile higher, so that a lower wing finds its place under the eaves.
      v.tiers = Array.from({ length: n }, (_, i) => ({ ...all, y0: v.y + 7 * i, V: n == 1 && v.join == 'main' ? 8 : 7, L: i ? L : foot, levels: [1] }));
    } else if (culture.roof == 'steep') {
      const out = v.jetty && n > 1 ? 1 : 0;
      if (n > 1 && (foot != L || out)) {
        const g = { ...all };
        if (out) for (const [e, s] of [['x1', -1], ['x0', 1], ['z0', 1], ['z1', -1]]) if (v.jetty.includes(e)) g[e] += s;
        v.tiers = [{ ...g, y0: v.y, V: out ? 6 : 7, L: foot, levels: [1], plain: true }, { ...all, y0: v.y + (out ? 7 : 6), V: 6 * (n - 1) + 2, L, levels: levels(n - 1), upper: true, floorBoard: !!out }];
        if (!out) v.tiers[0].V = 6;
      } else v.tiers = [{ ...all, y0: v.y, V: 6 * n + 2 + (v.knee ?? 0), L, levels: levels(n) }];
    } else v.tiers = Array.from({ length: n }, (_, i) => ({ ...all, y0: v.y + 7 * i, V: culture.roof == 'stone' && n == 1 && v.join == 'main' ? 8 : 7, L, levels: [1] }));
    const last = v.tiers[v.tiers.length - 1];
    v.Y = last.y0 + last.V;
    v.floors = n;
    return v;
  }
  // The floor of something over this ground: a tile over its highest corner.
  const floorAt = (S, q) => ceil(S.over(q.x0, q.z0, q.x1, q.z1, max) - 0.3) + 1;

  // ==== what a room needs of the plot ================================================================================
  // One line a room. W, P: how wide and how deep its volume is; at: how much it likes each side (road: a side that is seen
  // from it, view: the water's); join: how it may be put to the house.
  const ROOMS = {
    barn: { W: [10, 12, 14], P: [10, 16], at: { back: 2, left: 1.5, right: 1.5, front: 1 }, join: ['cross', 'line'], barn: true },
    stable: { W: [10, 12], P: [12, 13], at: { back: 2, left: 1, right: 1, front: 0 }, join: ['cross', 'line'], barn: true },
    boat: { W: [10, 12], P: [10, 14], at: { view: 5, left: 0.5, right: 0.5 }, join: ['cross', 'line'], barn: true },
    forge: { W: [10, 12], P: [12, 14], at: { road: 2.5, front: 1.5, left: 1, right: 1 }, join: ['cross', 'line'] },
    chapel: { W: [10], P: [9, 12], at: { road: 1.5, left: 1.5, right: 1.5, front: 1, back: 0.5 }, join: ['cross', 'line'] },
    parlour: { W: [10, 12], P: [4, 6], at: { front: 3, view: 2.5, road: 1 }, join: ['cross'], tall: true },
    rooms: { W: [10, 12, 14], P: [8, 13], at: { back: 2.5, view: 1.5, left: 1, right: 1 }, join: ['cross', 'line'], tall: true },
    kitchen: { W: [6, 8], P: [10, 18], at: { back: 2.5, left: 1, right: 1 }, join: ['lean'] },
    shed: { W: [6, 6], P: [9, 14], at: { left: 1.5, right: 1.5, back: 2 }, join: ['lean'] },
    woodshed: { W: [6, 6], P: [10, 14], at: { left: 2.5, right: 2.5, road: 1, back: 0.5 }, join: ['lean'] },
    tower: { at: { road: 1, view: 2, front: 2, left: 1.2, right: 1.2, back: 0.8 }, join: ['tower'] },
  };

  // Who may have columns before the door when there is money for them.
  const GRAND = ['priest', 'merchant', 'innkeeper'];
  // A yard is what these people work in; the rich have one to drive into. How likely they build round one.
  const YARDS = { farmer: 0.6, innkeeper: 0.6, merchant: 0.35, smith: 0.2 };

  // The volumes of a house: the main one, then each room where it goes best.
  function massing(r, P) {
    const { S, culture, who, L } = P,
      flat = culture.roof == 'flat';
    // ---- the main volume ----
    const front = S.sides.front,
      tight = S.joined == 2,
      small = who.size < 0.8 && S.wealth < 0.6,
      up = (S.density == 'street' ? 0.8 : 0.3) + S.wealth * 0.7 + (who.tall ? 0.6 : 0) + (culture.up ?? 0) * 0.4 + 0.9 * (r() - 0.5);
    let floors = small || (flat && r() < 0.45) ? 1 : up > 1.75 && r() < 0.7 ? 3 : up > 0.75 || r() < 0.4 ? 2 : 1;
    if (culture.roof == 'hall' || culture.roof == 'stone') floors = min(floors, S.wealth > 0.55 || (S.density == 'street' && r() < 0.6) ? 2 : 1);
    // A room the house cannot do without gets its side of the plot first; and walls high enough to be put to.
    const must = P.simple ? null : who.rooms.map((n) => ROOMS[n]).find((q) => q && q.join[0] != 'tower'),
      deep = !must ? 0 : must.join[0] == 'lean' ? 6 : must.tall ? 4 : flat ? 14 : 12,
      goes = !must ? null : ['back', 'left', 'right', 'front']
        .filter((n) => S.sides[n] != 'joined' && (must.at[n] || (S.view == n && must.at.view)) && (n == 'left' || n == 'right' ? S.w : S.d) - deep >= 13)
        .map((n) => [n, max(must.at[n] ?? 0, S.view == n ? must.at.view ?? 0 : 0) + 1.5 * r()]).sort((a, b) => b[1] - a[1])[0]?.[0];
    // Poor people build one floor also where the others have columns: their rooms are then in the house itself.
    const humble = culture.roof == 'stone' && S.wealth < 0.6 && !GRAND.includes(S.role);
    let kept = goes;
    if (deep >= 6 && (culture.roof == 'snow' || (culture.roof == 'stone' && !humble))) floors = max(floors, 2);
    if (humble && S.density != 'street') floors = 1;
    const eavesNear = S.near.filter((n) => n.eaves);
    if (S.joined && eavesNear.length && r() < 0.4) floors = clamp(round((eavesNear[0].eaves - 3) / 6), 1, 3);
    let gable = r() < culture.gable + (who.tall ? 0.3 : 0) + (S.role == 'fisher' && S.view == 'front' ? 0.4 : 0) + (S.w < 24 ? 0.3 : 0) - (S.near.some((n) => n.gable) ? 0.15 : 0);
    const need = (0.8 + 0.6 * r()) * who.size * (190 + 230 * S.wealth) * (culture.roof == 'hall' ? 1.35 : flat ? 1.3 : 1),
      // A tower stands out of the front and past an end.
      turret = who.rooms.includes('tower') && culture.roof != 'hall' && !S.joined && S.d >= culture.widths[0] + 6 && S.w >= culture.widths[0] + 3 ? 1 : 0,
      [roomX, roomZ] = [S.d - 4 * turret - (kept == 'back' || kept == 'front' ? deep : 0), S.w - 3 * turret - (kept == 'left' || kept == 'right' ? deep : 0)],
      fits = culture.widths.filter((W) => W <= min(roomZ, roomX - (kept ? 0 : 2))),
      wide = culture.roof == 'hall' && (floors > 1 || who.rooms.includes('tower')) && fits.includes(16) ? [16] : fits;
    // Two wings on one long house where the plot has room for them: both to one side round a yard, or one forward and one back.
    const yard = !S.joined && S.level && !P.simple && r() < ((YARDS[S.role] ?? 0) + 0.5 * S.wealth - 0.1) * (flat ? 0.35 : 1) ? yardOf(r, P, min(...wide)) : null;
    if (yard) (gable = false), (kept = null), (floors = max(floors, culture.roof == 'hall' ? 1 : flat ? floors : 2));
    if (!wide.length) return null;
    let W = wide[clamp(round((who.size - 0.6) * 1.6 + S.wealth * 1.4 + r() * 1.6 - 0.8), 0, wide.length - 1)];
    if (yard) W = wide.filter((q) => q <= S.d - yard.front - yard.back).pop();
    // A shop or a smithy needs a front with room for a door and more.
    const trade = who.rooms.some((n) => ['shop', 'forge', 'parlour'].includes(n));
    if (gable && trade && W < 16) fits.includes(16) ? (W = 16) : (gable = false);
    if (tight) {
      if (gable && (S.w > 18 || S.w % 2 || !culture.widths.includes(S.w))) gable = false;
      if (gable) W = S.w;
    }
    if (!gable && W + 2 > roomZ && !tight) gable = true;
    if (gable && (W > roomZ || (S.joined == 1 && culture.roof == 'stone'))) gable = false;
    const roomy = gable ? roomX : roomZ,
      most = min(even((yard ? 3.2 : 2.5) * W), roomy - (S.joined == 1 || flat ? 0 : 1)),
      least = min(most, yard ? yard.long : culture.roof == 'stone' && !gable && S.wealth > 0.2 ? max(18, W + 2) : W + 2), // so that columns fit before it
      len = tight && !gable ? S.w : clamp(even(need / (W * floors)), least, most);
    const l = gable ? 0 : 2,
      [X, Z] = gable ? [len, W] : [W, len];
    if (X > (yard ? S.d : roomX) || Z > (yard ? S.w : roomZ) || (yard && Z < yard.long)) return null;
    // Rooms wanted beside or in front of it take their part of the plot.
    const spareX = S.d - X,
      spareZ = S.w - Z,
      // Columns before the door of a people that builds with them.
      columns = !yard && !trade && kept != 'front' && kept != 'back' && culture.roof == 'stone' && S.wealth > (S.role == 'priest' ? 0.45 : 0.75) && S.ground(S.d, S.w / 2) > S.over(0, 0, S.d, S.w, max) - 3 && spareX >= (gable ? 11 : 7) && (gable || len >= 18) && r() < 0.85,
      tower = who.rooms.includes('tower') ? 4 : 0, // it stands out of a corner
      setback = yard ? yard.front + min(2, spareX - yard.front - yard.back) : kept == 'front' ? min(spareX, deep + 1) : kept == 'back' ? min(spareX - deep, floor(4 * r())) : columns ? min(spareX, gable ? 12 : 9) : S.density == 'street' ? min(spareX, 2) : max(min(max(tower, 2), spareX), floor(min(spareX, 7) * (0.2 + 0.8 * r()))),
      x1 = S.d - setback,
      z0 = S.sides.left == 'joined' ? 0 : S.sides.right == 'joined' ? spareZ : kept == 'left' ? spareZ : kept == 'right' ? 0 : r.pick(tower ? [0, spareZ] : [floor(spareZ / 2), floor(spareZ * 0.15), ceil(spareZ * 0.85)]);
    const main = { what: 'main', join: 'main', x0: x1 - X, x1, z0, z1: z0 + Z, l };
    main.y = floorAt(S, main);
    // In the east a second floor stands back on the roof of the first.
    const over = culture.roof == 'hall' && !must && !yard && (floors > 1 || who.rooms.includes('tower'));
    if (culture.roof == 'hall') main.y++, (floors = 1);
    if (over && (l == 2 || !S.joined) && min(main.x1 - main.x0, main.z1 - main.z0) >= 16) main.skirt = true;
    const stone = L.stone == L.wall ? L.stone2 : L.stone,
      foot = floors > 1 && r() < (culture.stoneFoot ?? 0) ? paint(L, { wall: culture.roof == 'snow' && (stone == L.wall || (r() < 0.5 && L.wall != 2)) ? 2 : stone }) : L;
    if (culture.jetty && floors > 1 && deep < 6 && r() < culture.jetty + (S.density == 'street' ? 0.25 : 0)) main.jetty = S.joined ? ['x1'] : gable || r() < 0.5 ? ['x0', 'x1', 'z0', 'z1'] : ['x1'];
    if (!flat && culture.roof == 'steep' && floors == 1 && (deep >= 6 || r() < 0.35)) main.knee = deep >= 6 ? 4 : r.pick([1, 4]);
    storeys(main, floors, P, { foot });
    main.R = roofOf(main, P);
    const vols = [main];
    P.vols = vols;
    if (columns) vols.push(portico(main, P));
    if (yard) {
      const seed = floor(r() * 1e9);
      for (const [i, w] of yard.wings.entries()) {
        const v = annex(rng(culture.even && !w.room.barn ? seed : seed + i), P, main, w.side, 'cross', w.room, w.name, i);
        if (!v || clash(v, P)) return null;
        vols.push(v);
      }
      P.court = yard.closed;
    }

    // ---- the rooms ----
    // There the higher floor is the tower.
    const fine = (n) => ROOMS[n] && !(culture.roof == 'hall' && n == 'tower'),
      wants = who.rooms.filter((n) => fine(n) && !yard?.wings.some((w) => w.name == n)),
      more = who.maybe.filter(fine);
    P.unmet = 0;
    P.inside = []; // rooms with no place of their own: they go into the ground floor of the house
    for (const n of more) if (!yard && r() < 0.45 + 0.4 * S.wealth && wants.length < 3) wants.push(n);
    if (S.wealth > 0.75 && r() < 0.4 && !wants.includes('tower') && !culture.even && culture.roof != 'hall') wants.push('tower');
    if (culture.even && !yard && S.wealth > 0.4 && S.w > Z + 16 && r() < 0.7) wants.push('pair');
    for (const n of wants) {
      const got = n == 'pair' ? pair(r, P) : settleRoom(r, P, n);
      if (got) vols.push(...got);
      else if (who.rooms.includes(n)) P.inside.push(n);
    }
    if (flat) upstairs(r, P);
    if (main.skirt) {
      const back = (n) => (S.sides[n] == 'joined' && edgeOf(main, n, S) ? 0 : 3), // a neighbour's wall is there
        top = { what: 'top', join: 'top', host: main, side: null, l: main.l, x0: main.x0 + back('back'), x1: main.x1 - back('front'), z0: main.z0 + back('left'), z1: main.z1 - back('right'), y: main.Y + 3 };
      storeys(top, 1, P);
      top.R = roofOf(top, P);
      vols.push(top);
    }
    return vols;
  }

  // The wings of a yard on this plot, the main body being W deep or more; or null. long: what the main body has to be.
  function yardOf(r, P, W) {
    const { S, culture } = P,
      flat = culture.roof == 'flat',
      steep = culture.roof == 'steep',
      small = flat || steep ? 10 : 8,
      kinds = { farmer: ['barn', 'stable'], innkeeper: ['stable', 'rooms'], smith: ['forge', 'rooms'] }[S.role] ?? ['rooms', 'rooms'],
      wings = (r() < 0.5 ? kinds : [...kinds].reverse()).map((name) => {
        const gate = ROOMS[name].barn || name == 'forge',
          w = gate && !flat ? 12 : small;
        return { name, w, room: { ...ROOMS[name], W: [w], P: gate ? [12, 14] : [8, 12] } };
      }),
      ends = wings[0].w + wings[1].w + 2 * (flat ? 0 : steep ? 3 : 4), // what the wings and the house's own corners take
      room = S.d - W;
    if (S.w < ends + 8) return null;
    const work = kinds[0] != 'rooms',
      ways = [];
    if (room >= 14) ways.push('back', 'back');
    if (room >= 14 && !work && S.w >= ends + 12) ways.push('front', 'front');
    if (room >= 28) ways.push('both');
    if (!ways.length) return null;
    const way = r.pick(ways),
      gap = way == 'front' ? 12 : way == 'back' && S.w >= ends + 12 ? 12 : 8;
    wings.forEach((w, i) => (w.side = way == 'both' ? (i ? 'front' : 'back') : way));
    return { wings, long: ends + gap, back: way == 'front' ? 0 : 14, front: way == 'back' ? 0 : 14, closed: way == 'back' && gap == 12 && (work || flat) };
  }

  // The roof goes on over a row of columns: before a gable as the end of the whole house, before a long wall as a small
  // gable over the door.
  function portico(main, P) {
    const temple = main.l == 0,
      n = main.z1 - main.z0,
      W = temple ? n : n >= 24 && main.x1 - main.x0 >= 16 ? 12 : 8,
      z0 = main.z0 + (n - W) / 2,
      v = { what: 'portico', join: temple ? 'line' : 'cross', host: main, side: 'front', x0: main.x1, x1: main.x1 + (temple ? 8 : 5), z0, z1: z0 + W, l: 0, y: main.y, Y: main.Y, tiers: [], floors: 0 };
    v.R = roofOf(v, P);
    if (temple) (main.R.q = main.x1), (main.R.ends[1] = 'open'), (v.R.p = main.x1);
    return v;
  }

  // The best place for a room: every side of the main volume (and of what stands there already), at either end of it or in
  // the middle, marked by what the room is for and by what it does to the whole.
  function settleRoom(r, P, name) {
    const { S, culture, vols } = P,
      room = ROOMS[name],
      flat = culture.roof == 'flat';
    let best = null,
      bs = -Infinity;
    const tryIt = (v, like) => {
      if (!v) return;
      const fault = clash(v, P);
      if (fault) return;
      const s = like + judge(v, P) + 2.2 * r();
      if (s > bs) (bs = s), (best = v);
    };
    const hosts = vols.filter((v) => v.join == 'main' || (v.join == 'cross' && r() < 0.3));
    for (const host of hosts)
      for (const side of Object.keys(SIDES)) {
        if (S.sides[side] == 'joined') continue;
        const like = max(room.at[side] ?? 0, S.view == side ? room.at.view ?? 0 : 0, S.sides[side] == 'road' ? room.at.road ?? 0 : 0) - (host.join == 'main' ? 0 : 1);
        if (like <= 0) continue;
        const eave = (SIDES[side][0] == 2) == (host.l == 2);
        // Eaves that go all round, or low ones, leave no wall to lean on: there it is a small wing.
        for (const join of (culture.roof == 'hall' || (host.floors == 1 && (culture.roof == 'stone' || culture.roof == 'snow'))) && room.join[0] == 'lean' ? ['cross', 'line'] : room.join) {
          if (join == 'tower') {
            if (host.join == 'main') for (const c of [0, 1]) tryIt(tower(r, P, host, side, c), like);
            continue;
          }
          if (join == 'cross' && !eave && !flat) continue;
          if (join == 'line' && eave && !flat) continue;
          for (const pos of [0, 0.5, 1]) tryIt(annex(r, P, host, side, join, room, name, pos), like + (pos == 0.5 ? -0.3 : 0.2));
        }
      }
    return best && [best];
  }
  // A room put to a side of a host. pos: 0 at the low end of that side, 1 at the high one.
  function annex(r, P, host, side, join, room, name, pos) {
    const { S, culture, L } = P,
      flat = culture.roof == 'flat',
      low = culture.roof == 'snow' || culture.roof == 'stone' || culture.roof == 'hall',
      [l, out] = SIDES[side],
      [a, b] = l == 2 ? [host.z0, host.z1] : [host.x0, host.x1],
      n = b - a,
      snug = culture.roof == 'hall' || culture.roof == 'stone' ? [8, 12] : culture.roof == 'snow' ? [8, 12] : null,
      gate = room.barn || name == 'forge'; // it is 6 wide and keeps clear of the corners
    if (gate && snug) snug.shift();
    if (snug && room.W.length == 1) snug.splice(0, 9, ...room.W);
    let along, deep;
    if (join == 'lean') {
      // Along the wall, a low lean-to 6 deep or a deeper one where the host is high enough to go on under its own slope.
      deep = low ? 6 : host.Y - host.y >= 13 && room.W[1] > 6 && r() < 0.5 ? 8 : 6;
      // Where its roof goes on from the host's it may run the whole length, else it stays 2 from the ends.
      const on = culture.roof == 'steep' && host.Y - host.y - 6 == deep && (SIDES[side][0] == 2) == (host.l == 2);
      along = on && r() < 0.6 ? n : min(n - (culture.roof == 'stone' ? 6 : 4), r.int(...room.P));
      if (along < (culture.roof == 'stone' ? 10 : 8)) return null;
    } else {
      const widths = (snug ?? room.W).filter((W) => (flat ? W <= n + 4 : join == 'line' ? W <= n - 2 : W <= n - (n - W < 6 ? 6 : 0) && W <= span(host, host.l) - (room.tall ? 2 : 0)));
      if (!widths.length) return null;
      const broad = gate ? widths.filter((W) => W >= 12) : []; // so that the gate may be in its end
      (along = r.pick(broad.length ? broad : widths)), (deep = room.join[0] == 'lean' ? 8 : r.int(...room.P));
      if (culture.roof == 'stone' || culture.roof == 'hall' || flat) deep = max(deep, 6);
      if (gate) deep = max(deep, flat ? 14 : 12);
    }
    // Wings keep 3 from the ends of the host, so that neither roof cuts the other's gable; in line one side may be flush.
    const keep = flat ? 0 : join == 'cross' ? (low ? 4 : 3) : join == 'lean' ? (along == n ? 0 : culture.roof == 'stone' ? 3 : 2) : 1,
      from = a + keep,
      to = b - keep - along;
    if (to < from) return null;
    let u = round(from + (to - from) * pos);
    // The coping of a low wall stands out a tile: it must not end where the host's wall is.
    if (flat && (u - a == 1 || b - u - along == 1)) u += u + 1 <= to && u - a == 1 ? 1 : -1;
    if (flat && (u < from || b - u - along == 1)) return null;
    const
      edge = host[{ front: 'x1', back: 'x0', right: 'z1', left: 'z0' }[side]],
      q = out > 0 ? [edge, edge + deep] : [edge - deep, edge],
      v = l == 2 ? { x0: q[0], x1: q[1], z0: u, z1: u + along } : { x0: u, x1: u + along, z0: q[0], z1: q[1] };
    Object.assign(v, { what: name, join, host, side, l: join == 'cross' ? 2 - l : l == 2 ? 2 : 0 });
    if (join == 'line') v.l = host.l;
    v.y = max(floorAt(S, v), 1);
    if (culture.roof == 'hall') v.y = max(v.y, host.y);
    if (abs(v.y - host.y) < 2 || room.tall) v.y = host.y;
    if (v.y < S.over(v.x0, v.z0, v.x1, v.z1, max)) return null;
    // What it is made of: barns are of boards on a frame, everything else as the house.
    const wood = room.barn && !flat && culture.roof != 'stone' ? paint(L, { wall: L.wall == 40 ? 1 : 40, gable: L.wall == 40 ? 1 : 40, corner: 2, lintel: 2, band: 2 }) : L,
      Lv = (name == 'forge' || name == 'chapel') && (culture.roof == 'steep' || culture.roof == 'snow') ? (L.stone != L.roof ? paint(L, { wall: L.stone, gable: L.stone }) : L) : wood;
    if (join == 'lean') {
      v.tiers = [{ x0: v.x0, z0: v.z0, x1: v.x1, z1: v.z1, y0: v.y, V: 6, L, levels: [1], lean: true }];
      v.Y = v.y + v.tiers[0].V, (v.floors = 1);
    } else {
      const f = room.tall ? (name == 'parlour' ? host.floors : max(1, host.floors - (r() < 0.6 ? 1 : 0))) : 1;
      storeys(v, f, P, { L: Lv });
      if (room.tall && name == 'parlour' && host.Y != v.Y) {
        // The same eaves as the host's, whatever its floors are made of.
        v.tiers = host.tiers.map((t) => ({ ...t, x0: v.x0, z0: v.z0, x1: v.x1, z1: v.z1 }));
        v.Y = host.Y;
      }
      // Two flat roofs side by side are never of one height.
      const higher = gate || name == 'chapel' ? 2 : -2;
      if (flat && abs(v.Y - host.Y) < 2) (v.tiers[0].V += higher), (v.Y += higher);
      if (room.barn && culture.roof == 'steep') (v.tiers[0].V = 9), (v.tiers[0].levels = []), (v.Y = v.y + 9);
      if (room.barn && low && culture.roof != 'hall') (v.tiers[0].V = clamp(host.Y - v.y, 7, 8)), (v.tiers[0].levels = []), (v.Y = v.y + v.tiers[0].V);
    }
    v.R = roofOf(v, P);
    return v;
  }
  // A square tower over a corner of the host: it covers the corner whole and is higher than the ridge.
  function tower(r, P, host, side, c) {
    const { S, culture, L } = P,
      [l] = SIDES[side],
      flat = culture.roof == 'flat',
      w = culture.roof == 'hall' || culture.roof == 'stone' ? 12 : flat ? 10 : 8,
      // It stands out of the side it is for, and two tiles past the end of the host, its walls not where the roof's edge is.
      eaves = (along) => (flat ? 0 : along ? host.R.q - host[lng(host.l)[1]] : host.R.m + host.R.e[1] + (culture.roof == 'steep' ? 1 : 0) - host[lat(host.l)[1]]),
      stone = culture.roof == 'stone', // its courses and cornices stand out 1 and 2
      out = stone ? 4 : r.pick([3, 4].filter((n) => n != eaves((l == 2) == (host.l == 0)))),
      past = stone || culture.roof == 'steep' ? 3 : eaves((l == 2) == (host.l == 2)) == 2 ? 1 : 2;
    let x0, z0;
    if (l == 2) (x0 = side == 'front' ? host.x1 - w + out : host.x0 - out), (z0 = c ? host.z1 - w + past : host.z0 - past);
    else (z0 = side == 'right' ? host.z1 - w + out : host.z0 - out), (x0 = c ? host.x1 - w + past : host.x0 - past);
    const v = { what: 'tower', join: 'tower', host, side, x0, z0, x1: x0 + w, z1: z0 + w, l: 0 };
    v.y = floorAt(S, v);
    if (abs(v.y - host.y) < 2) v.y = host.y;
    const top = (host.R?.T ?? host.Y) + (flat ? 8 : r.int(4, 6)),
      V = clamp(top - v.y, 14, 30);
    if (V > 3.4 * w) return null;
    const high = V - (flat ? 7 : 6);
    v.tiers = [{ x0, z0, x1: x0 + w, z1: z0 + w, y0: v.y, V, L, levels: high > 15 ? [1, 8, high] : [1, high], tower: true }];
    v.Y = v.y + V, (v.floors = 3);
    // Under gables or a point, or with a walk on it behind a breastwork.
    v.flat = flat || (culture.stepped && r() < 0.5);
    v.R = v.flat ? roofOf(v, P) : null;
    v.head = culture.roof == 'steep' ? 'gable' : 'hip';
    v.cap = v.Y + w / 2 + 2;
    return v;
  }
  // For a people that builds to a middle line: the same low wing at both ends.
  function pair(r, P) {
    const { S, culture, L } = P,
      host = P.vols[0],
      W = r.pick([8, 12].filter((q) => q <= span(host, host.l) - 2)),
      room = min(host.z0, S.w - host.z1),
      n = min(r.int(8, 12), room - 1);
    if (host.l != 2 || !W || n < 7) return null;
    const x0 = r.pick([host.x0 + round((host.x1 - host.x0 - W) / 2), host.x1 - W - 1]),
      two = [['left', host.z0 - n, host.z0], ['right', host.z1, host.z1 + n]].map(([side, z0, z1]) => {
        const v = { what: 'rooms', join: 'line', host, side, x0, x1: x0 + W, z0, z1, l: 2, y: host.y };
        if (S.over(x0, z0, x0 + W, z1, max) > v.y) return null;
        storeys(v, max(1, host.floors - 1), P, { L });
        if (v.Y >= host.Y) (v.tiers[0].V -= 1), (v.Y -= 1);
        v.R = roofOf(v, P);
        return v;
      });
    return two.every((v) => v && !clash(v, P)) ? two : null;
  }
  // Rooms on a flat roof: set back from the front, over part of the house, so that a terrace is left.
  function upstairs(r, P) {
    const { S, culture, L, vols } = P,
      n = (r() < 0.35 + 0.5 * S.wealth) + (S.wealth > 0.6 && r() < 0.4);
    let host = vols[0];
    for (let i = 0; i < n; i++) {
      const X = host.x1 - host.x0,
        Z = host.z1 - host.z0,
        w = max(10, floor(X * (0.55 + 0.3 * r()))),
        d = max(10, floor(Z * (0.45 + 0.3 * r())));
      if (w > X - 4 || d > Z - 4) return;
      // Broad rather than high.
      if (host.Y + culture.storey - vols[0].y > (culture.storey > 8 ? 1.5 : 1.15) * max(vols[0].x1 - vols[0].x0, vols[0].z1 - vols[0].z0)) return;
      const v = { what: 'top', join: 'top', host, side: null, l: host.l, x0: r() < 0.6 ? host.x0 + 2 : host.x1 - w - 2, z0: r() < 0.5 ? host.z0 + 2 : host.z1 - d - 2, y: host.Y };
      (v.x1 = v.x0 + w), (v.z1 = v.z0 + d);
      storeys(v, 1, P, { L });
      (v.tiers[0].V = 9), (v.Y = v.y + 9), (v.tiers[0].levels = [2]); // the sills clear of the low wall round the roof
      v.R = roofOf(v, P);
      // Not where another part of the house already goes up.
      if (vols.some((q) => q != host && q.Y > v.y && q.x0 < v.x1 + 3 && q.x1 > v.x0 - 3 && q.z0 < v.z1 + 3 && q.z1 > v.z0 - 3)) return;
      vols.push(v), (host = v);
    }
  }

  // ---- can it stand there ----
  // Why a volume cannot be added to those there are, or null.
  function clash(v, P) {
    const { S, vols, culture } = P;
    if (v.x0 < 0 || v.x1 > S.d || v.z0 < 0 || v.z1 > S.w) return 'off the plot';
    if (v.y > S.over(v.x0, v.z0, v.x1, v.z1, min) + 12) return 'too far off the ground';
    const H = v.host,
      flat = culture.roof == 'flat';
    for (const q of vols) {
      if (q == H) continue;
      const gx = max(v.x0 - q.x1, q.x0 - v.x1),
        gz = max(v.z0 - q.z1, q.z0 - v.z1);
      // Volumes that do not belong together keep a yard between them, wide enough for light.
      if (max(gx, gz) < (flat ? 5 : 7)) return 'too near';
    }
    if (v.join == 'tower') {
      if (H.jetty) return 'over a jetty';
      return null;
    }
    const { R } = v,
      HR = H.R;
    if (!flat && R.T % 1) return 'a ridge between two tiles';
    // No roof hangs over to a neighbour that stands wall to wall.
    const [z0, z1] = flat ? [v.z0, v.z1] : R.l == 2 ? [R.p, R.q] : [R.m - R.e[0] - (R.kind == 'steep'), R.m + R.e[1] + (R.kind == 'steep')];
    if ((S.sides.left == 'joined' && z0 < 0) || (S.sides.right == 'joined' && z1 > S.w)) return 'over the neighbour';
    if (flat) return v.join == 'lean' && v.Y > H.Y - 2 ? 'as high as the host' : null;
    if (v.join == 'cross') {
      if (R.T > HR.T - (R.kind == 'steep' ? 1 : 0.5)) return 'ridge over the host';
      if (v.Y > H.Y) return 'eaves over the host';
      // Just under the host's eaves its ridge would run into their edge.
      if (R.T > H.Y - 2 && R.T < H.Y + 2) return 'ridge at the eaves';
      if (R.kind == 'hall' && v.Y != H.Y) return 'eaves apart';
    }
    if (v.join == 'line') {
      if (R.T > HR.T - 2) return 'ridge as high as the host';
      if (v.Y > H.Y - (R.kind == 'hall' ? 0 : 1)) return 'eaves as high as the host';
      if (H.jetty) return 'under a jetty';
    }
    if (v.join == 'lean') {
      const eave = (SIDES[v.side][0] == 2) == (H.l == 2);
      // As high as the eaves only where it is the same slope from end to end.
      const whole = v.x1 - v.x0 == H.x1 - H.x0 || v.z1 - v.z0 == H.z1 - H.z0;
      if (eave && (R.T > H.Y || (R.T == H.Y && (R.kind != 'steep' || H.jetty || !whole)))) return 'over the eaves';
      if (!eave && R.T > HR.T - 4) return 'over the gable';
      if (H.jetty) return 'under a jetty';
    }
    return null;
  }
  // What it does to the whole: lower and smaller than the main volume, on the other side than the last one or making a yard
  // with it, away from joined neighbours, the front kept free.
  function judge(v, P) {
    const main = P.vols[0],
      { S } = P;
    let s = 0;
    s -= 3 * max(0, (area(v) * (v.Y - v.y)) / (area(main) * (main.Y - main.y)) - 0.65);
    s -= 0.05 * max(0, v.y - S.over(v.x0, v.z0, v.x1, v.z1, min) - 2);
    for (const q of P.vols.slice(1)) {
      if (q.side == v.side) s += q.join == v.join && v.join == 'cross' ? 1.2 : -1;
      if (q.side == ACROSS[v.side]) s += 0.6;
    }
    // On the free part of the plot rather than hard on its edge.
    s += 0.04 * min(v.z0, S.w - v.z1, 8);
    if (v.side == 'front') s -= 2.5 * max(0, (v.z1 - v.z0) / (main.z1 - main.z0) - 0.55);
    return s;
  }
  // Water has to run off: from every tile of a pitched roof downhill to an edge.
  function pond(P) {
    const { S, vols } = P;
    if (P.culture.roof == 'flat') return false;
    const w = S.w + 12,
      n = (S.d + 12) * w,
      h = new Float32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const x = floor(i / w) - 5.5,
        z = (i % w) - 5.5;
      for (const v of vols) h[i] = max(h[i], v.R ? rises(v.R, x, z) : within(v, x, z) ? v.cap : -1);
    }
    // Uphill from the open ground: what is not reached lies in a hollow.
    const seen = new Uint8Array(n),
      queue = [];
    for (let i = 0; i < n; i++) if (h[i] < 0) (seen[i] = 1), queue.push(i);
    for (let i = 0; i < queue.length; i++) for (const s of [1, -1, w, -w]) {
      const j = queue[i] + s;
      if (j >= 0 && j < n && !seen[j] && h[j] >= h[queue[i]] - 1e-3) (seen[j] = 1), queue.push(j);
    }
    return seen.some((q) => !q);
  }

  // ==== fronts =======================================================================================================
  // What stands at a point, but for the volumes given: walls, roofs, and the things put up so far (P.things: boxes).
  const boxed = ([x0, y0, z0, x1, y1, z1], x, y, z) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1;
  const taken = (P, x, y, z, but) => P.vols.some((q) => q != but && (inWalls(q, x, y, z) || inRoof(q, x, y, z) || (!q.R && y > q.Y - 1 && y < q.cap && within(q, x, z, 1)))) || P.things.some((b) => boxed(b, x, y, z));

  // Every wall of every tier: { v, t, n, l, out, face, u0, U, V, rank, list }. rank: 3 the front, 2 seen from the road or
  // turned to the view, 1 a side, 0 the back, -1 against a neighbour.
  function facesOf(P) {
    const { S, vols } = P,
      faces = [];
    for (const v of vols)
      for (const t of v.tiers)
        for (const n of Object.keys(SIDES)) {
          const [l, out] = SIDES[n],
            joined = S.sides[n] == 'joined' && edgeOf(v, n, S);
          faces.push({
            v, t, n, l, out, face: t[l == 2 ? (out > 0 ? 'x1' : 'x0') : out > 0 ? 'z1' : 'z0'], u0: l == 2 ? t.z0 : t.x0, U: l == 2 ? t.z1 - t.z0 : t.x1 - t.x0, V: t.V, list: [],
            rank: joined ? -1 : n == 'front' ? 3 : S.view == n || S.sides[n] == 'road' ? 2 : n == 'back' ? 0 : 1,
          });
        }
    return faces;
  }
  // A place on a wall: the middle of its tile (u, v), p out of it.
  const spot = (f, u, v, p) => (f.l == 2 ? [f.face + f.out * p, f.t.y0 + v, f.u0 + u] : [f.u0 + u, f.t.y0 + v, f.face + f.out * p]);
  const seenAt = (P, f, u, v, p = 0.5) => {
    const q = spot(f, u + 0.5, v + 0.5, p);
    return !taken(P, ...q, f.v);
  };
  // Is there air before the wall over [u0, u1) x [v0, v1), deep tiles out, and is it over the ground?
  const airy = (P, f, u0, u1, v0, v1, deep = 2) => {
    if (u0 < 0 || u1 > f.U) return false;
    for (let u = u0; u < u1; u++) {
      const [x, y, z] = spot(f, u + 0.5, v0, 1);
      if (P.S.ground(x, z) > y + 0.6) return false;
      // Not close over the low wall and the points round a flat roof either.
      for (let v = P.culture.roof == 'flat' ? max(0, v0 - 3) : v0; v < v1; v++) for (let p = 0.5; p < deep; p++) if (!seenAt(P, f, u, v, p)) return false;
    }
    return true;
  };
  // The free runs of a wall for things 4 high whose foot is at v.
  const runsOf = (P, f, v, h = 5) => {
    const out = [];
    let a = null;
    for (let u = 0; u <= f.U; u++) {
      const ok = u < f.U && airy(P, f, u, u + 1, v, v + h);
      if (ok && a == null) a = u;
      if (!ok && a != null) out.push([a, u]), (a = null);
    }
    return out;
  };
  const wideOf = (q) => q.w ?? (WINDOWS[q.type] ?? DOORS[q.type]).w,
    highOf = (q) => q.h ?? (WINDOWS[q.type] ?? DOORS[q.type]).h,
    // How far the frame of each reaches past its hole.
    frameOf = (type) => (type == 'shutters' || type == 'flowers' ? 2 : 1),
    narrow = (type) => (frameOf(type) > 1 ? 'sash' : type); // for a place where only a slim frame fits
  // Middles for n or fewer openings w wide on [a, b], the same from both ends, about pitch apart.
  function axes([a, b], w, pitch, margin, most = 9) {
    const room = b - a - 2 * margin - w;
    if (room < 0) return [];
    let n = min(most, 1 + floor(room / pitch));
    if (n == 1 && most > 1 && room >= w + 4) n = 2;
    if (n == 1) return [(a + b) / 2];
    const list = [];
    for (let i = 0; i < n; i++) list[i] = 2 * i < n - 1 ? floor(a + margin + w / 2 + (i * room) / (n - 1)) : 2 * i == n - 1 ? (a + b) / 2 : a + b - list[n - 1 - i];
    return list;
  }
  // Openings of these types over these middles. What does not fit its neighbours becomes a smaller one, or is left out.
  function set(P, [a, b], middles, types, v, small) {
    let [lo, hi] = [a + P.edge, b - P.edge],
      spread = P.edge > 3 || P.strips; // thick walls keep their corners
    const build = () => middles.map((c, i) => {
      const w = wideOf({ type: types[i] });
      return { type: types[i], v, c, w, u: max(lo, min(hi - w, floor(c - w / 2))) };
    });
    types = [...types];
    for (let go = 0; go < 9; go++) {
      const list = build();
      const bad = list.findIndex((q, i) => q.type && (q.u < lo || q.u + q.w > hi || (list[i + 1] && list[i + 1].u - q.u - q.w < frameOf(q.type) + frameOf(list[i + 1].type) + !P.strips))); // between strips frames may touch
      if (bad < 0) return list;
      const i = [bad, bad + 1].find((j) => list[j] && list[j].w > 2 && list[j].type != P.doorType);
      if (i != null) types[i] = small;
      else if (!spread && middles.length > 1) {
        // Out to the corner boards, evenly.
        (spread = true), (lo = a + 2), (hi = b - 2);
        middles = middles.map((_, m) => lo + 1 + (m * (hi - lo - 2)) / (middles.length - 1));
        types = types.map((t) => (t == P.doorType ? t : narrow(t)));
      } else if (list.length == 3) {
        // The middle one goes, or the two beside a door: what is left is still even.
        const out = types[1] == P.doorType ? [0, 2] : [1];
        (middles = middles.filter((_, m) => !out.includes(m))), (types = types.filter((_, m) => !out.includes(m)));
      } else {
        const j = list[bad].type == P.doorType && list[bad + 1] ? bad + 1 : bad;
        middles = middles.filter((_, m) => m != j), types.splice(j, 1);
      }
    }
    return [];
  }

  // The openings of the whole house.
  function fronts(r, P) {
    const { S, culture, who, L } = P,
      fam = FAMILIES[L.family] ?? FAMILIES.town,
      flat = culture.roof == 'flat',
      main = P.vols[0],
      east = culture.roof == 'hall',
      T = P.types = {
        main: flat ? (L.style2 ? 'grille' : r.pick(['shutters', 'grille'])) : fam.main == 'twin' ? 'cased' : fam.main,
        side: flat ? 'grille' : fam.side,
        accent: flat ? 'shutters' : fam.accent,
        back: flat ? 'grille' : 'plain',
      };
    if (east) (T.main = 'lattice'), (T.side = 'cased'), (T.accent = 'lattice');
    if (culture.roof == 'stone') T.accent = S.wealth > 0.4 ? 'crowned' : 'cased';
    P.strips = S.joined > 0 && (S.name == 'marble' || S.name == 'sandstone');
    P.doorType = east ? 'sliding' : flat ? 'plank' : S.wealth > 0.65 && culture.roof != 'snow' ? 'double' : fam.door == 'sliding' ? 'plank' : fam.door;
    const pitch = culture.pitch + r.pick([-1, 0, 1]);
    P.faces = facesOf(P);
    // How far openings stay from a corner: the pieces of the next wall are up to 4 deep there, where no board covers them.
    const edge = (P.edge = flat ? 4 : 3);
    const ground = (f) => f.t == f.v.tiers[0];

    // ---- the door ----
    let dw = wideOf({ type: P.doorType });
    let door = null,
      ds = -Infinity;
    for (const f of P.faces) {
      if (!ground(f) || f.t.lean || f.rank < 1 || !['main', 'parlour'].includes(f.v.what)) continue;
      for (const [a, b] of runsOf(P, f, 0, 6)) {
        if (b - a < dw + 2 * edge) continue;
        const [x, , z] = spot(f, (a + b) / 2, 0, 1),
          s = (f.n == 'front' ? 6 : f.rank) + (f.v == main ? 1.5 : 0) + min(b - a, 20) * 0.08 - 0.5 * max(0, f.t.y0 - S.ground(x, z) - 2) + r();
        if (s > ds) (ds = s), (door = { f, a, b });
      }
    }
    if (!door) return 'no place for a door';
    // Whoever comes along the road has to see where to go in.
    if (door.f.n != 'front' && S.sides.front == 'road' && !P.lenient) return 'no door to the road';
    const F0 = door.f,
      whole = [door.a, door.b];
    P.front = F0;
    // Two leaves only where windows go beside them.
    if ((P.doorType == 'double' || (P.doorType == 'lights' && culture.even)) && door.b - door.a < 22) (P.doorType = culture.roof == 'stone' ? 'hooded' : 'plank'), (dw = 2);
    // ---- the ground floor of the front ----
    let mids = axes(whole, 2, pitch, edge);
    if (mids.length == 2 && door.b - door.a >= 23 && dw + 2 * 2 + 14 <= door.b - door.a) mids = [mids[0], (door.a + door.b) / 2, mids[1]];
    const centre = culture.even || mids.length % 2 == 0 ? false : r() < (S.wealth > 0.5 ? 0.75 : 0.45);
    let at = culture.even || centre ? floor((mids.length - 1) / 2) : r.pick(mids.length > 3 ? [0, 1, mids.length - 2, mids.length - 1] : [0, mids.length - 1]);
    if (culture.even && mids.length % 2 == 0) (mids = [mids[0], (door.a + door.b) / 2, mids[mids.length - 1]]), (at = 1);
    // On a slope it is at the high end, where the steps are few.
    const [ga, gb] = whole.map((u) => { const [x, , z] = spot(F0, u, 0, 1); return S.ground(x, z); });
    if (!culture.even && abs(ga - gb) > 1.5) at = ga > gb ? 0 : mids.length - 1;
    // Beside a wing the door is in the corner it makes, out of the wind.
    const wing = P.vols.find((q) => q.join == 'cross' && q.side == F0.n && q.host == F0.v);
    if (wing && !culture.even) at = (F0.l == 2 ? wing.z0 : wing.x0) - F0.u0 >= door.b ? mids.length - 1 : 0;
    // What people live on opens to the road in the ground floor when it has no wing of its own: panes under an awning, the
    // broad windows of a tap room, the arch of a smithy, the gate of a byre or a boat house. A door at one end, that over the rest.
    const WORK = { shop: { type: 'shop', least: 4, h: 5, v: 0 }, parlour: { type: east ? 'lattice' : 'casement', least: 4, h: 4, v: 1 }, forge: { type: 'forge', least: 4, h: 5, v: 0, gate: true }, barn: { type: 'barn', least: 4, h: 5, v: 0, gate: true }, boat: { type: 'barn', least: 4, h: 5, v: 0, gate: true } };
    const work = F0.t.levels.length ? (who.rooms.includes('shop') ? 'shop' : P.inside.find((n) => WORK[n])) : null,
      tight = work && door.b - door.a < 2 * edge + dw + 3 + max(6, WORK[work].least),
      e = !tight ? edge : flat || P.strips ? 3 : 2,
      open = work && door.b - door.a >= 2 * e + dw + 3 + WORK[work].least ? WORK[work] : null;
    if (work && !open) P.unmet++;
    P.unmet += P.inside.filter((n) => n != work && !['woodshed', 'loft'].includes(n) && n != 'chapel').length;
    P.work = open && work;
    if (open) {
      const right = at > (mids.length - 1) / 2,
        u = right ? door.b - e - dw : door.a + e,
        [a, b] = right ? [door.a + e, u - 3] : [u + dw + 3, door.b - e],
        n = open.gate || b - a < 15 ? 1 : 2,
        w = open.gate ? (b - a >= 6 ? 6 : 4) : clamp(2 * floor((b - a - 4 * (n - 1)) / n / 2), 4, 8),
        q = { type: open.type, w, h: open.h, v: open.v, gate: open.gate };
      F0.list.push({ type: P.doorType, u, v: 0, w: dw, door: true });
      for (let i = 0; i < n; i++) F0.list.push({ ...q, u: n == 1 ? floor((a + b - w) / 2) : i ? b - w : a });
      // A gate leaves the rest of a long wall to a window.
      if (open.gate) {
        const g = floor((a + b - w) / 2);
        for (const [c, d] of [[a, g - 3], [g + w + 3, b]]) if (d - c >= 2) F0.list.push({ type: T.side, w: 2, v: 1, u: floor((c + d) / 2) - 1 });
      }
    } else {
      const types = mids.map((_, i) => (i == at ? P.doorType : T.main));
      for (const q of set(P, whole, mids, types, 0, T.side)) F0.list.push(q.type == P.doorType ? { ...q, door: true } : { ...q, v: 1 });
    }
    P.door = F0.list.find((q) => q.door);
    if (!P.door) return 'the door did not fit';

    // ---- what the rooms open with ----
    for (const v of P.vols) {
      const own = P.faces.filter((f) => f.v == v && ground(f) && f.rank >= 0),
        put = (types, like, h = 7) => {
          let best = null,
            bs = -Infinity;
          for (const f of own)
            for (const [a, b] of runsOf(P, f, 0, h)) {
              const type = types.find((t) => wideOf({ type: t }) + 2 * edge <= b - a);
              if (!type) continue;
              const [x, , z] = spot(f, (a + b) / 2, 0, 1),
                s = like(f) + min(b - a, 16) * 0.05 - max(0, f.t.y0 - S.ground(x, z) - 1) * 0.4;
              if (s > bs) (bs = s), (best = { f, type, a, b });
            }
          if (!best) return null;
          const w = wideOf(best),
            q = { type: best.type, w, h: highOf(best), v: 0, u: floor((best.a + best.b - w) / 2), gate: true };
          return best.f.list.push(q), { ...best, q };
        };
      if (v.what == 'barn' || v.what == 'stable') {
        const got = put(['gate', 'barn'], (f) => (f.n == 'front' ? 3 : f.rank) + (f.n == v.side ? 0.6 : 0));
        if (!got) return 'no gate for the barn';
      }
      if (v.what == 'boat') {
        const got = put(['gate', 'barn'], (f) => (f.n == S.view ? 4 : 0) + (f.n == v.side ? 2 : 0));
        if (!got) return 'no gate for the boats';
      }
      if (v.what == 'forge') {
        const got = put(['forge'], (f) => (f.n == 'front' ? 3 : f.rank) + (S.sides[f.n] == 'road' ? 1 : 0));
        if (!got) return 'no door for the smithy';
      }
      if (v.what == 'chapel') for (const f of own) {
        const mid = f.n == v.side || f.n == 'front' ? 1 : 2;
        for (const run of runsOf(P, f, 1)) for (const c of axes(run, 2, 6, edge, mid)) f.list.push(east || culture.roof == 'stone' ? { type: T.side, w: 2, v: 1, u: floor(c - 1) } : { type: 'gothic', w: 2, h: 4, v: 1, u: floor(c - 1), tall: 6 });
      }
      if (v.what == 'woodshed') {
        // Open to the side: the logs stand there in the dry.
        const f = own.filter((q) => airy(P, q, 1, q.U - 1, 0, 4)).sort((a, b) => b.U - a.U)[0];
        if (!f || f.U < 8) return 'no place for the wood';
        f.list.push({ type: 'logs', u: 2, v: 0, w: f.U - 4, h: 4 });
      }
    }

    // Firewood without a shed of its own stands in a bay of a side wall.
    if (P.inside.includes('woodshed')) {
      const place = P.faces.filter((f) => f.v == main && ground(f) && f.rank >= 0 && f != F0).sort((a, b) => b.rank - a.rank)
        .flatMap((f) => runsOf(P, f, 0).filter(([a, b]) => b - a >= 6 + 2 * edge).map((run) => ({ f, run })))[0];
      place ? place.f.list.push({ type: 'logs', w: 6, h: 4, v: 0, u: place.run[0] + edge, gate: true }) : P.unmet++;
    }

    // ---- windows ----
    const slits = !!culture.slits;
    for (const f of P.faces) {
      if (f.rank < 0 || f.v.what == 'woodshed' || f.v.what == 'chapel') continue;
      for (const lv of f.t.levels) {
        if (f == F0 && lv == f.t.levels[0]) continue;
        const [first] = f.t.levels,
          low = ground(f) && lv == first,
          barnish = f.v.what == 'barn' || f.v.what == 'stable' || f.v.what == 'boat';
        if (barnish) continue;
        // The end of a lean-to has room for one.
        if (f.t.lean && f.U == 6 && !flat) {
          if (airy(P, f, 1, 5, lv, lv + 5)) f.list.push({ type: f.rank ? narrow(T.side) : T.back, u: 2, v: lv, w: 2 });
          continue;
        }
        const free = runsOf(P, f, lv).filter(([a, b]) => b - a >= 8);
        for (const run of free) {
          if (f.t.tower) {
            // A stair behind slits, one light room at the top.
            const top = lv == f.t.levels[f.t.levels.length - 1];
            if (top || (f.rank >= 2 && lv == first)) f.list.push({ type: flat ? 'grille' : T.side, u: floor((run[0] + run[1]) / 2) - 1, v: lv, w: 2 });
            else if (f.rank > 0) f.list.push({ type: 'slit', u: floor((run[0] + run[1]) / 2), v: lv, w: 1 });
            continue;
          }
          const front = f.rank == 3 && f.v == F0.v,
            seen = f.rank >= 2,
            type = f.t.lean ? narrow(T.side) : seen ? (low ? T.main : T.side) : f.rank ? T.side : T.back;
          let c = front && run[0] == whole[0] && run[1] == whole[1] && !open ? mids : axes(run, seen && low ? wideOf({ type }) : 2, seen ? pitch : f.rank ? pitch + 2 : pitch + 4, edge, seen ? 9 : f.rank ? 3 : 2);
          if (slits && low && !seen) {
            for (const m of c.slice(0, 2)) f.list.push({ type: 'slit', u: floor(m), v: lv, w: 1 });
            continue;
          }
          let types = c.map(() => type);
          if (front && !low) {
            // The best window over the door, or one at each end.
            const over = P.door.c ?? P.door.u + dw / 2,
              i = c.findIndex((m) => abs(m - over) < 1.5),
              hood = T.accent == 'flowers' && ['hooded', 'double'].includes(P.doorType); // its gable reaches where the box would hang
            P.accents ??= r() < 0.5 ? 'door' : 'ends';
            if (T.accent != T.side) types = types.map((t, j) => ((P.accents == 'door' ? (j == i || c.length == 1) && !hood : c.length > 1 && (j == 0 || j == c.length - 1) && !(hood && j == i)) ? T.accent : t));
          }
          for (const q of set(P, run, c, types, lv, T.side)) if (airy(P, f, q.u - 1, q.u + q.w + 1, lv, lv + 5)) f.list.push(q);
        }
      }
    }
    // Two that came too near each other: the later one goes, never a door or a gate.
    for (const f of P.faces) {
      const list = [];
      for (const q of [...f.list].sort((a, b) => !!(b.door || b.gate) - !!(a.door || a.gate))) {
        const near = list.some((o) => {
          const g = max(q.u - o.u - o.w, o.u - q.u - q.w),
            e = max(q.v - o.v - (o.tall ?? highOf(o)), o.v - q.v - (q.tall ?? highOf(q)));
          return e < 1 && g < frameOf(q.type) + frameOf(o.type) + !P.strips;
        });
        if (!near) list.push(q);
      }
      f.list = list;
    }
    // A people that builds to a middle line has nothing on one side that is not on the other.
    if (culture.even && !open) {
      const twin = (f, q, o) => o.v == q.v && abs(o.u + wideOf(o) / 2 + q.u + wideOf(q) / 2 - 2 * (P.door.u + dw / 2)) <= 1;
      for (const f of P.faces) if (f.v == F0.v && f.n == F0.n) f.list = f.list.filter((q) => q.door || q.gate || f.list.some((o) => twin(f, q, o)));
    }
    return null;
  }
  // ==== building it ==================================================================================================
  const keeper = (k) => (draw) => {
    const n = k.parts.length;
    draw();
    for (let i = n; i < k.parts.length; i++) k.fixed.add(k.parts[i]);
  };
  // Covers the tiles of a wall for which f(u, v) is 1, over u0..u1 and v0..v1, never one where it is 2; where it is 0 (or 6: another board stands before it)
  // nothing is needed. deep(u, v): may a piece 4 deep stand there, or only one a tile thick? ends: which ends are
  // corners of the house, where pieces 4 deep would show in the next wall; a board stands there instead.
  function cover(k, s, u0, u1, v0, v1, f, c, { deep = () => true, ends = [false, false] } = {}) {
    const U = u1 - u0,
      H = v1 - v0,
      need = new Uint8Array(U * H);
    for (let u = 0; u < U; u++) for (let v = 0; v < H; v++) need[u * H + v] = f(u0 + u, v0 + v);
    const may = (u, v, name) => name == 'plate' || deep(u0 + u, v0 + v);
    for (const [w, h, name] of [[4, 4, 'plate'], [4, 1, 'row'], [1, 4, 'post']]) {
      const [e0, e1] = [0, 1].map((i) => (ends[i] && name != 'plate' ? 1 : 0));
      if (name == 'row') for (const u of [e0 && 0, e1 && U - 1]) if (u || e0) for (const [a, b] of stretch(0, H, (v) => need[u * H + v] == 1)) {
        let [lo, hi] = [a, b];
        while (hi - lo < 4 && lo > 0 && need[u * H + lo - 1] % 5 == 0) lo--;
        while (hi - lo < 4 && hi < H && need[u * H + hi] % 5 == 0) hi++;
        if (hi - lo >= 4) s.boardV(u0 + u, v0 + lo, hi - lo, c), need.fill(5, u * H + a, u * H + b);
      }
      for (let least = w * h; least > 0; least--) {
        // Small rests are left to the deeper pieces, but where only thin ones may stand.
        if (name == 'plate' && least < 4 && !need.some((q, i) => q == 1 && ((ends[0] && i < H) || (ends[1] && i >= (U - 1) * H) || !deep(u0 + floor(i / H), v0 + (i % H))))) break;
        for (let u = e0; u <= U - w - e1; u++)
          for (let v = 0; v <= H - h; v++) {
            let gain = 0;
            for (let i = 0; i < w && gain >= 0; i++) for (let j = 0; j < h; j++) {
              const q = need[(u + i) * H + v + j];
              if (q == 2 || !may(u + i, v + j, name)) { gain = -1; break; }
              gain += q == 1;
            }
            if (gain < least) continue;
            s[name](u0 + u, v0 + v, c);
            for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) need[(u + i) * H + v + j] = 5;
          }
      }
    }
    k.missed += need.reduce((n, q) => n + (q == 1), 0);
  }

  // ---- openings of this file ----
  const pane = ({ s, keep, u, v, w, h }, c, p = 0) => keep(() => {
    if (w >= 4 && h >= 4) for (const a of run(u, u + w)) for (const b of run(v, v + h)) s.plate(a, b, c, p);
    else for (let a = u; a < u + w; a++) for (const b of run(v, v + h)) s.post(a, b, c, p);
  });
  // The open front of a smithy: dark, with the hearth in it, under a heavy beam on two posts.
  DOORS.forge = { w: 6, h: 6, draw(o) {
    const { s, keep, L, u, w, h } = o;
    let { v } = o;
    pane(o, C.black);
    if (w < 6) v++; // a narrow one: the hearth stands clear of the feet of the posts
    keep(() => s.box(u + w / 2 - 2, v, -3, u + w / 2 + 2, v + 2, 1, L.brick == L.wall ? L.stone == L.wall ? 1 : L.stone : L.brick)), keep(() => s.tip(u + w / 2 - 2, v + 2, C.orange, 1));
    for (const a of [u, u + w]) s.rodV(a, o.v, h - 1, L.jamb);
    s.boardH(u - 1, o.v + h - 1, w + 2, L.lintel);
  } };
  // The door of a loft in the wall of the top floor, its beam and rope over it.
  DOORS.hoist = { w: 2, h: 4, draw(o) {
    const { s, k, L, u, v } = o;
    pane(o, L.door);
    for (const a of [u, u + 2]) s.rodV(a, v, 4, L.jamb);
    s.shelf(u - 1, v, 4, L.lintel), s.boardH(u - 1, v + 4, 4, L.lintel);
    s.rodOut(u + 1, v + 5, 4, 40, -1), k.rod(1, ...s.at(s.face + 2 * s.out, v + 2, u + 1), 3, 40);
  } };
  // Firewood stacked under the eaves of an open side: the ends of the logs before the dark, between posts.
  WINDOWS.logs = { w: 6, h: 4, draw(o) {
    const { s, L, u, v, w, h } = o;
    pane(o, C.black);
    for (let e = 0; e < 3; e++) for (let a = 1; a < w; a++) s.rodOut(u + a, v + e, 2, 40, -1);
    for (const p of [0, 1]) for (const a of [u, u + w]) s.rodV(a, v, h - 1, L.jamb, false, p);
    s.boardH(u - 1, v + h - 1, w + 2, L.lintel);
  } };

  // ---- walls ----
  function walls(k, P) {
    const keep = keeper(k),
      { culture, S } = P,
      bare = { ...P, things: [] }, // the wall goes on behind stairs and chimneys
      sides = new Map();
    for (const f of P.faces) {
      const { v, t, U, V } = f,
        L = t.L,
        s = k.side(f.l, f.out, f.face, f.u0, t.y0),
        steep = culture.roof == 'steep' && !(t.tower && v.flat),
        flat = v.R?.kind == 'flat' && !v.slab,
        last = t == v.tiers[v.tiers.length - 1],
        // The eaves and the gables of a steep roof hang over the last row; a flat roof has a low wall round it.
        trim = last && (steep || (v.R?.kind == 'stone' && f.rank >= 0)) ? V - 1 : V, // a cornice of stone lies on the wall
        top = flat && last ? V + 1 : trim,
        gap = f.gap ?? [0, 0];
      f.s = s;
      sides.set(f, s);
      const seen = [];
      for (let u = -1; u <= U; u++) for (let e = -1; e <= top; e++) seen[(u + 1) * (top + 2) + e + 1] = u < 0 || u >= U || e < 0 || e >= top ? false : seenAt(bare, f, u, e);
      const at = (u, e) => seen[(u + 1) * (top + 2) + e + 1],
        open = (u, e) => at(u, e) || at(u - 1, e) || at(u + 1, e) || at(u, e - 1) || at(u, e + 1);
      // Where a board or a beam may go: not behind a chimney.
      const free = (f.at = (u, e) => at(u, e) && seenAt(P, f, u, e));
      const list = f.list.map((q) => ({ ...q, T: WINDOWS[q.type] ?? DOORS[q.type], w: wideOf(q), h: highOf(q) })),
        hole = (u, e) => list.some((q) => !q.T.flat && u >= q.u && u < q.u + q.w && e >= q.v && e < q.v + q.h),
        // A corner of the house: no other part of it goes on from there. Asked for from both of its walls, the answer is
        // the same, and so are the boards on them, also where a roof hides one of the two.
        turn = [0, 1].map((i) => (e) => {
          const two = [0.5, -0.5].map((p) => {
            const q = spot(f, i ? U - 0.5 : 0.5, 0, p);
            if (p < 0) q[f.l] += i ? 1 : -1;
            return (h, but) => (but ? P.vols.some((o) => o != v && inWalls(o, q[0], q[1] + h + 0.5, q[2])) : !taken(bare, q[0], q[1] + h + 0.5, q[2], v));
          });
          return !two.some((q) => q(e, true)) && two.some((q) => [e - 1, e, e + 1].some((h) => h >= 0 && h < trim && q(h)));
        }),
        plain = culture.roof == 'flat' || f.rank < 0,
        boards = [0, 1].map((i) => {
          const next = f.l == 2 ? (i ? 'right' : 'left') : i ? 'front' : 'back';
          if (plain || (S.sides[next] == 'joined' && edgeOf(v, next, S))) return [];
          return stretch(0, trim, turn[i]).map(([a, b]) => (b - a >= 4 ? [a, b] : [max(0, b - 4), max(4, b)]));
        });
      cover(k, s, 0, U, 0, top, (u, e) => {
        if (hole(u, e)) return 2;
        if (e >= V && u >= gap[0] && u < gap[1]) return 2;
        if (e >= V && S.name == 'castle' && (u < 4 || u >= U - 4)) return 0; // a merlon stands there
        if ((u == 0 || u == U - 1) && boards[u ? 1 : 0].some(([a, b]) => e >= a && e < b)) return 6;
        return open(u, e) ? 1 : 0;
      }, L.wall, { ends: turn.map((q) => culture.roof != 'flat' && stretch(0, trim, q).length > 0), deep: (u, e) => e < (flat ? V - 1 : V) || list.some((q) => q.v + q.h > V - 3 && u > q.u - 4 && u < q.u + q.w + 4) });
      // Against a neighbour the roof has no eaves to cover the last row: closed a tile in, where the slope begins.
      if (steep && last && f.rank < 0) s.boardH(1, V - 1, U - 2, P.L.verge, -1);
      for (const q of list) q.T.draw({ k, s, keep, L, ...q, over: q.door ? P.canopy != null : q.over });
      boards.forEach((list, i) => list.forEach(([a, b]) => s.boardV(i ? U - 1 : 0, a, b - a, L.corner)));
      // Pale houses wall to wall: a strip of another stone near where one ends.
      if (P.strips && f.rank == 3) for (const [i, n] of [[0, 'left'], [1, 'right']]) if (S.sides[n] == 'joined' && edgeOf(v, n, S)) for (const [a, b] of stretch(0, V - 1, (e) => free(i ? U - 2 : 1, e))) if (b - a >= 4) s.boardV(i ? U - 2 : 1, a, b - a, L.corner);
      // Boards along the wall, where it is seen and nothing opens.
      for (const e of t.bands ?? []) for (const [a, b] of stretch(1, U - 1, (u) => free(u, e) && free(u, e - 1) && !hole(u, e) && !list.some((q) => q.gate && e == q.v + q.h && u >= q.u - 1 && u <= q.u + q.w))) if (b - a >= 4) s.boardH(a, e, b - a, L.band);
      if (t.studs && f.rank > 0) studs(P, f, s, list, trim);
      if (flat && last) crown(k, P, f, s, at, gap);
    }
  }
  // The stretches of a..b where f holds.
  const stretch = (a, b, f) => {
    const out = [];
    let from = null;
    for (let u = a; u <= b; u++) {
      const ok = u < b && f(u);
      if (ok && from == null) from = u;
      if (!ok && from != null) out.push([from, u]), (from = null);
    }
    return out;
  };
  // A frame of timber on show: posts from board to board, halfway between the openings and by the corners.
  function studs(P, f, s, list, trim) {
    const { t, U } = f,
      foots = t.levels.map((e) => [e == 1 ? (t.upper ? 1 : 0) : e - 1, min(trim, e + (e == t.levels[t.levels.length - 1] ? 6 : 4))]);
    for (const [v0, v1] of foots) {
      const near = list.filter((q) => q.v < v1 && q.v + q.h > v0),
        free = (u) => u > 0 && u < U - 1 && near.every((q) => u < q.u - frameOf(q.type) - 1 || u > q.u + q.w + frameOf(q.type)) && [v0, v1 - 1].every((e) => f.at(u, e)),
        ends = [...near].sort((a, b) => a.u - b.u),
        us = new Set([3, U - 4]);
      ends.forEach((q, i) => i && us.add(round((ends[i - 1].u + ends[i - 1].w + q.u - 1) / 2)));
      let last = -9;
      for (const u of [...us].sort((a, b) => a - b)) if (free(u) && u - last > 2 && v1 - v0 >= 4) s.boardV(u, v0, v1 - v0, t.L.corner), (last = u);
    }
  }
  // The top of a wall with a flat roof behind it. In the desert a coping with raised corners and the ends of the beams under
  // it; in the towns of sandstone a row of small teeth over a painted course.
  function crown(k, P, f, s, at, gap) {
    const { U, V } = f,
      { L } = f.t,
      ends = f.l == 2 ? ['left', 'right'] : ['back', 'front'],
      shut = ends.map((n) => P.S.sides[n] == 'joined' && edgeOf(f.v, n, P.S)),
      free = (u) => at(clamp(u, 0, U - 1), V) && (u < gap[0] || u >= gap[1]) && !(u < 0 && shut[0]) && !(u >= U && shut[1]);
    if (f.rank < 0) return;
    if (P.S.name == 'castle') {
      // Merlons: one at each corner, others between.
      s.boardH(0, V - 3, U, L.band);
      for (const u of U > 13 ? [0, (U >> 1) - 2, U - 4] : [0, U - 4]) s.plate(u, V - 1, L.wall);
      return;
    }
    if (P.S.name == 'sandstone') {
      for (const [a, b] of stretch(+shut[0], U - shut[1], (u) => free(u) && at(u, V - 1))) if (b - a >= 4) {
        s.boardH(a, V - 1, b - a, L.band);
        // Small even teeth, a tile apart, the same at both ends.
        for (let u = a + 1; u < b; u += 2) s.rodV(u, V + 1, 1, L.wall);
      }
      return;
    }
    for (const [a, b] of stretch(-1, U + 1, free)) if (b - a >= 4) s.shelf(a, V + 1, b - a, L.verge);
    if (P.raised) for (const u of [0, U - 4]) if ([0, 1, 2, 3].every((i) => free(u + i))) s.plate(u, V - 2, L.wall);
    if (f.rank > 0 && f.n != 'back') for (let u = 2; u < U - 1; u += 3) if (airy(P, f, u - 1, u + 1, V - 1, V, 1) && !f.list.some((q) => q.v + (q.tall ?? highOf(q) + (q.door ? 3 : 0)) >= V - 1 && u > q.u - 3 && u < q.u + wideOf(q) + 3)) s.rodOut(u, V - 1, 1, 40);
  }
  // The steps before the door, or before the deck there: y, their top; u0, where they begin; n, how far down the ground is.
  // side: too many to go straight out, they lie along the wall as a flight of run steps towards dir (the way that is
  // shorter and has the room, fits), as the ground there may be higher or lower than before the door.
  function stairOf(P) {
    const { S, deck, front: f } = P,
      { u, w } = P.door,
      out = deck ? 4 : 0,
      y = f.t.y0 - (deck ? 1 : 0),
      u0 = deck ? floor(u + w / 2) - 2 : w == 2 ? u - 1 : u,
      down = (a) => {
        const [x, , z] = spot(f, a, 0, out + 1.5);
        return max(0, round(y - S.ground(x, z)));
      },
      n = down(u0 + 2),
      side = n > (S.density == 'street' ? 2 : 4);
    if (!side) return { y, out, u0, n, side, fits: true };
    const [lo, hi] = f.l == 2 ? [-f.u0, S.w - f.u0] : [-f.u0, S.d - f.u0],
      ways = [1, -1].map((dir) => {
        let run = n;
        for (let i = 0; i < 8; i++) run = clamp(down(dir > 0 ? u0 + 3 + run : u0 + 1 - run), 1, 40);
        return { dir, run, fits: dir > 0 ? u0 + 3 + run <= hi : u0 + 1 - run >= lo };
      });
    const best = ways[0].fits != ways[1].fits ? ways.find((q) => q.fits) : ways[0].run != ways[1].run ? (ways[0].run < ways[1].run ? ways[0] : ways[1]) : ways[u + w / 2 < f.U / 2 ? 0 : 1];
    return { y, out, u0, n, side, ...best };
  }
  // A landing with its top at the foot of s, on stone deep tiles down, and a flight along the wall, n steps down towards dir;
  // a rail on its open side.
  function flight(s, u0, n, dir, L, deep) {
    if (deep > n) s.box(u0, -deep, -1, u0 + 4, -n, 4, L.stone);
    for (let i = 0; i < n; i++) {
      const long = n - i - 1;
      s.box(dir > 0 ? u0 : u0 - long, -n + i, -1, dir > 0 ? u0 + 4 + long : u0 + 4, -n + i + 1, 4, L.stone);
    }
    for (const a of [0, 2, 4]) s.rodV(u0 + a, 0, 2, 40, false, 4);
    s.rodH(u0, 2, 4, 40, false, 4);
  }
  // The stone under a floor, down to the ground, and what lies between two storeys.
  function feet(k, P) {
    const { S } = P;
    for (const v of P.vols) {
      const t = v.tiers[0] ?? v,
        g = floor(S.over(t.x0, t.z0, t.x1, t.z1, min)),
        c = v.tiers[0]?.L.stone ?? P.L.stone,
        n = v.y - g;
      if (v.join == 'top' || !v.tiers.length) continue;
      if (n < 4) k.box(t.x0, g, t.z0, t.x1, v.y, t.z1, c);
      else {
        for (const s of Object.values(k.sides(t.x0, t.z0, t.x1, t.z1, g))) cover(k, s, 0, s.l == 2 ? t.z1 - t.z0 : t.x1 - t.x0, 0, n, () => 1, c);
        k.box(t.x0, g, t.z0, t.x1, g + 1, t.z1, c);
        // A course under the wall, so that the high foot is no blank box; not where stairs go up along it.
        if (v == P.front.v && !P.deck && stairOf(P).side) continue;
        for (const [n, s] of Object.entries(k.sides(t.x0, t.z0, t.x1, t.z1, v.y))) {
          if (S.sides[n] == 'joined' && edgeOf(v, n, S)) continue;
          const U = s.l == 2 ? t.z1 - t.z0 : t.x1 - t.x0,
            f = { v, t: { y0: v.y }, l: s.l, out: s.out, face: s.face, u0: s.l == 2 ? t.z0 : t.x0 };
          for (const [a, b] of stretch(0, U, (u) => seenAt(P, f, u, -1))) if (b - a >= 4) s.shelf(a, -1, b - a, P.L.corner == c ? P.L.band : P.L.corner);
        }
      }
      for (const q of v.tiers) if (q.floorBoard) k.box(q.x0, q.y0 - 1, q.z0, q.x1, q.y0, q.z1, q.L.band);
    }
  }

  // ---- roofs ----
  function roofs(k, P) {
    const keep = keeper(k);
    for (const v of P.vols) {
      const L = { ...P.L, gable: v.tiers.length ? (v.tiers[v.tiers.length - 1].L == P.L ? P.L.gable : v.tiers[v.tiers.length - 1].L.wall) : P.L.gable };
      if (v.join == 'tower' && v.R?.kind != 'flat') heads(k, P, v, L);
      else if (v.R.kind == 'flat') {
        const top = L.roof == L.wall ? L.stone : L.roof;
        if (v.slab) {
          // Low rooms have no wall round the roof: a slab lies on them, a tile out, up to the host's wall.
          const q = wider(v, 1, P.S),
            to = { front: 'x0', back: 'x1', right: 'z0', left: 'z1' }[v.side];
          k.box(...((q[to] = v[to]), [q.x0, v.Y, q.z0, q.x1, v.Y + 1, q.z1]), top);
          continue;
        }
        // Between its walls, and up to the wall of what it is put to.
        const q = { ...v };
        for (const [n, e, d] of [['front', 'x1', -1], ['back', 'x0', 1], ['right', 'z1', -1], ['left', 'z0', 1]]) if (v.join == 'tower' || v.join == 'top' || n != ACROSS[v.side] || v.Y > v.host.Y) q[e] += d;
        k.box(q.x0, v.Y - 1, q.z0, q.x1, v.Y, q.z1, top);
        // And up to a wing that is higher.
        for (const o of P.vols) if (o.host == v && o.side && o.join != 'tower' && o.Y > v.Y) {
          const [x0, x1, z0, z1] = [max(o.x0, v.x0 + 1), min(o.x1, v.x1 - 1), max(o.z0, v.z0 + 1), min(o.z1, v.z1 - 1)],
            s = { front: [v.x1 - 4, v.x1, z0, z1], back: [v.x0, v.x0 + 4, z0, z1], right: [x0, x1, v.z1 - 4, v.z1], left: [x0, x1, v.z0, v.z0 + 4] }[o.side];
          k.box(s[0], v.Y - 1, s[2], s[1], v.Y, s[3], top);
        }
      }
      else ({ steep, snow, stone, hall })[v.R.kind](k, keep, v, v.R, L, P);
    }
  }
  function heads(k, P, v, L) {
    const w = v.x1 - v.x0,
      { Y } = v;
    if (v.head == 'gable') {
      // A plain steep roof, its gable to the side it was built for.
      const l = SIDES[v.side][0] == 2 ? 0 : 2,
        [a, b] = l ? [v.x0, v.x1] : [v.z0, v.z1],
        [p, q] = l ? [v.z0, v.z1] : [v.x0, v.x1];
      k.gable(l, [a - 2, b + 2], [p - 1, q + 1], Y - 1, L);
    } else {
      k.box(v.x0 - 2, Y - 1, v.z0 - 2, v.x1 + 2, Y, v.z1 + 2, L.verge);
      const t = k.hipped(v.x0 - 2, v.z0 - 2, v.x1 + 2, v.z1 + 2, Y, L);
      k.rod(1, v.x0 + w / 2, t - 1, v.z0 + w / 2, 4, L.ridge == 2 ? 1 : L.ridge);
    }
  }
  // Triangles a tile thick along both slopes at depth at, a grown roof's higher by grow and from from up.
  function slices(k, R, at, grow, from, c) {
    const { l, m, T, e } = R,
      q = (i, j) => (l == 0 ? [0, j, i] : [i, j, 0]);
    [0, 1].forEach((side) => {
      if (!e[side]) return;
      const E = e[side] + grow,
        y = T + grow - E,
        p = solid('HalfBlock', l == 0 ? [1, 4, 4] : [4, 4, 1], [q(1 - side, 0), q(side, 0), q(1 - side, 1)], [q(side, 1)]);
      for (const i of run(from, E)) {
        const u = side ? m + E - i - 4 : m - E + i;
        l == 0 ? k.put(p, at, y + i, u, c) : k.put(p, u, y + i, at, c);
      }
    });
  }
  // One up over one. Each free end: a gable a tile out, behind it the raised edge, then the roof with lines along its courses.
  function steep(k, keep, v, R, L, P) {
    const { l, m, e, y, T } = R;
    let [from, to] = [R.p, R.q];
    R.ends.forEach((end, i) => {
      if (end == 'open') return;
      const out = i ? 1 : -1,
        wall = P.stepped && v.join != 'lean',
        plane = end == 'flush' || !wall ? (i ? R.q : R.p) : i ? R.q - 1 : R.p + 1,
        at = i ? plane - 1 : plane, // the gable's own tile
        s = k.side(2 - l, out, plane, 0, y),
        o = v.gables?.[i];
      if (wall && end != 'flush') {
        // A wall that goes up past the roof in steps.
        const [lo, hi] = lat(l).map((n) => v[n]), // beside a neighbour the ridge is not in the middle
          half = m - lo,
          steps = [];
        for (let h = half; h >= 2; h -= 2) steps.push([h, 2 * steps.length + 3]);
        if (half % 2) steps.push([2, steps[steps.length - 1][1] + 2]);
        const w = o ? [m - o.w / 2, m + o.w / 2] : [0, 0];
        cover(k, s, m - half, m + half, -2, steps[steps.length - 1][1] + 1, (u, h) => ((o && u >= w[0] && u < w[1] && h >= o.v && h < o.v + 4) || u < lo || u >= hi ? 2 : steps.some(([a, b]) => abs(u + 0.5 - m) < a && h < b + 1) ? 1 : 2), v.tiers[v.tiers.length - 1].L.wall, { deep: (u, h) => h + 1 <= max(...e) - max(abs(u - m), abs(u + 1 - m)) });
        if (o) gableLight(k, keep, s, o, L, m);
        i ? (to = plane - 1) : (from = plane + 1);
        return;
      }
      slices(k, R, at, 0, 0, L.gable);
      cover(k, s, m - e[0], m + e[1], 0, max(...e), (u, h) => {
        const t = max(abs(u - m), abs(u + 1 - m)), // the outer side of the tile
          E = u < m ? e[0] : e[1];
        if (o && u >= m - o.w / 2 && u < m + o.w / 2 && h >= o.v && h < o.v + 4) return 2;
        if (h + 1 > E - t) return 2;
        if (!h && R.sunk && end != 'flush') return 0; // behind the hips; against a neighbour there are none
        return run(0, E).some((j) => t <= E - j && t - 1 >= E - j - 4 && h >= j && h < j + 4) ? 0 : 1;
      }, L.gable, { deep: (u, h) => h % 3 != 1 || h + 1 < e[0] + (e[0] ? 0 : e[1]) - max(abs(u - m), abs(u + 1 - m)) }); // clear of the boards on the roof
      if (o) gableLight(k, keep, s, o, L, m);
      const a = at - out;
      slices(k, R, a, 1, 0, L.verge), slices(k, { ...R, e: e.map((q) => q && q + 1 - 2), T: T + 1 }, a, 0, 0, L.verge);
      i ? (to = at - 1) : (from = at + 2);
    });
    for (let at = from; at < to; at++) slices(k, R, at, 0, 0, L.roof);
    if (to - from >= 4) {
      const board = (u, h) => (l == 0 ? k.beam(0, 1, from, h, u, to - from, L.course) : k.beam(2, 1, u, h, from, to - from, L.course));
      for (let i = 2; i < max(...e) - 1; i += 3) {
        if (e[0]) board(m - e[0] + i, y + i - 1);
        if (e[1]) board(m + e[1] - i, y + i - 1);
      }
      if (v.join != 'lean') l == 0 ? k.rod(0, from, T, m, to - from, L.ridge) : k.rod(2, m, T, from, to - from, L.ridge);
    }
  }
  // A window, or the door of a loft with its hoist, in a gable. s: the gable's face with u along the world's own axis.
  function gableLight(k, keep, s, o, L, m) {
    const lintel = far(L.lintel, L.gable) < 15 ? L.verge : L.lintel,
      G = { ...L, lintel, wall: L.gable },
      u = m - o.w / 2;
    if (o.type == 'hoist') {
      const door = far(L.door, L.gable) >= 12 ? L.door : L.leaf;
      keep(() => { for (const a of [0, 1]) s.post(u + a, o.v, door); });
      for (const a of [u, u + 2]) s.rodV(a, o.v, 4, G.jamb);
      if (!o.v) s.shelf(u - 1, 0, 4, lintel, -1); // its underside, seen from below
      s.shelf(u - 1, o.v, 4, lintel), s.boardH(u - 1, o.v + 4, 4, lintel);
      // The beam with its rope over the door.
      s.rodOut(m, o.v + 6, 4, 40, -1), k.rod(1, ...s.at(s.face + 2 * s.out, o.v + 3, m), 3, 40);
      return;
    }
    WINDOWS[o.type].draw({ k, s, keep, L: G, u, v: o.v, w: o.w, h: 4 });
    if (!o.v) s.shelf(u - 1, 0, o.w + 2, lintel, -1); // its underside, seen from below
  }
  // The wedges of a low roof from a to b along its ridge, up tiles higher, every step tiles across.
  function wedges(k, R, a, b, up, c, list = null) {
    const { l, m, e, y } = R;
    [0, 1].forEach((side) => {
      if (!e[side]) return;
      for (const i of list ?? run(0, e[side])) {
        const u = side ? m + e[side] - i - 4 : m - e[side] + i;
        l == 0 ? k.slope(a, u, b, u + 4, y + up + i / 2, side ? 2 : 3, c) : k.slope(u, a, u + 4, b, y + up + i / 2, side ? 0 : 1, c);
      }
    });
  }
  const ridgeRod = (k, R, a, b, c) => (R.l == 0 ? k.rod(0, a, R.T, R.m, b - a, c) : k.rod(2, R.m, R.T, a, b - a, c));
  // The full tiles of the wall under a low roof's end from lo to hi, but for a window.
  const under = (k, s, R, c, o, [lo, hi] = [R.m - R.e[0], R.m + R.e[1]]) =>
    cover(k, s, R.e[0] ? lo : lo - 4, R.e[1] ? hi : hi + 4, 0, floor(max(...R.e) / 2), (u, h) => {
      if (u < lo || u >= hi) return 0; // inside the wall it leans on
      const t = max(abs(u - R.m), abs(u + 1 - R.m)),
        E = u < R.m ? R.e[0] : R.e[1];
      if (o && u >= R.m - o.w / 2 && u < R.m + o.w / 2 && h >= o.v && h < o.v + o.h) return 2;
      // Up to the foot of the wedge there; what is over that is its own end.
      return h < 2 * floor((E - t) / 4) ? 1 : h + 1 <= (E - t) / 2 ? 0 : 2;
    }, c);
  // Full of snow and far out. What stands out past the end walls is as thick all the way up.
  function snow(k, keep, v, R, L, P) {
    wedges(k, R, R.p, R.q, 0, L.roof);
    const [s0, s1] = lng(R.l).map((n) => v[n]);
    R.ends.forEach((end, i) => {
      if (end == 'open') return;
      const s = k.side(2 - R.l, i ? 1 : -1, i ? s1 : s0, 0, R.y),
        room = max(...R.e) / 2 - 2,
        o = v.join == 'lean' || end == 'flush' ? null : room >= 4 ? { type: 'loft', w: 4, h: 2, v: 1 } : null;
      under(k, s, R, end == 'flush' ? L.roof : L.gable, o, lat(R.l).map((n) => v[n]));
      if (o) WINDOWS.loft.draw({ k, s, keep, L: { ...L, lintel: far(L.lintel, L.gable) < 15 ? L.verge : L.lintel }, u: R.m - 2, v: 1, w: 4, h: 2 });
      if (end == 'flush') return;
      [0, 1].forEach((side) => {
        const c = (a, b) => (R.l ? [a, b, 0] : [0, b, a]);
        if (R.e[side]) for (const j of run(0, R.e[side])) if (j >= 4) k.put(solid('BlockSlopedUp', [4, 2, 4], [c(side, 0), c(side, 1)], [c(1 - side, 0)]), ...s.at(s.back(3, 4), j / 2 - 2, side ? R.m + R.e[1] - j - 4 : R.m - R.e[0] + j), L.roof);
      });
    });
    const stack = P.extras.find((q) => q.hearth == 'breast' && q.v == v)?.end; // the ridge ends inside a chimney there
    if (v.join != 'lean') ridgeRod(k, R, R.p + (stack === 0 ? 3 : 1), R.q - (stack === 1 ? 3 : 1), L.ridge);
  }
  // Low, of tiles, each free end a painted triangle before a raised edge.
  function stone(k, keep, v, R, L) {
    const { l, m, e, y } = R,
      E = max(...e);
    let [from, to] = [R.p, R.q];
    R.ends.forEach((end, i) => {
      if (end == 'flush') under(k, k.side(2 - l, i ? 1 : -1, i ? R.q : R.p, 0, y), R, L.roof);
      if (end != 'free') return;
      const at = i ? R.q - 4 : R.p,
        edge = i ? R.q - 5 : R.p + 1,
        s = k.side(2 - l, i ? 1 : -1, i ? R.q : R.p, 0, y);
      wedges(k, R, at, at + 4, 0, L.gable), under(k, s, R, L.gable);
      wedges(k, R, edge, edge + 4, 1, L.verge, Array.from({ length: E / 2 - 1 }, (_, j) => 2 * j));
      for (const side of [0, 1]) if (e[side]) {
        const u = side ? m + e[1] - 4 : m - e[0];
        l == 0 ? k.box(edge, y, u, edge + 4, y + 1, u + 4, L.verge) : k.box(u, y, edge, u + 4, y + 1, edge + 4, L.verge);
      }
      i ? (to = R.q - 5) : (from = R.p + 5);
    });
    // The tiles go on under the raised edge; the boards on them end at it.
    const [t0, t1] = [from - (R.ends[0] == 'free'), to + (R.ends[1] == 'free')];
    if (t1 - t0 < 4) return k.missed++;
    wedges(k, R, t0, t1, 0, L.roof);
    // Back from a neighbour's wall.
    const [a, b] = [from, to].map((e, i) => (R.ends[i] == 'flush' ? e + (i ? -4 : 4) : e)),
      board = (u, h, c) => b - a >= 4 && (l == 0 ? k.beam(0, 2, a, h, u, b - a, c) : k.beam(2, 0, u, h, a, b - a, c));
    for (let i = 4; i < E; i += 4) {
      if (e[0]) board(m - e[0] + i, y + i / 2, L.course);
      if (e[1]) board(m + e[1] - i - 1, y + i / 2, L.course);
    }
    if (v.join != 'lean') for (const u of [-1, 0]) board(m + u, y + E / 2, L.ridge);
  }
  // Hipped at the foot with turned-up corners, a gable over that, as in the east.
  function hall(k, keep, v, R, L, P) {
    const { l, m, y } = R;
    if (v.join == 'lean') return wedges(k, R, R.p, R.q, 0, L.roof), R.ends.forEach((end, i) => under(k, k.side(2 - l, i ? 1 : -1, v[lng(l)[i]], 0, y), R, L.gable, null, lat(l).map((n) => v[n])));
    const [lo, hi] = [m - R.e[0], m + R.e[1]],
      [x0, x1, z0, z1] = l == 2 ? [lo, hi, R.p, R.q] : [R.p, R.q, lo, hi];
    const w = wider(v, 1, P.S);
    k.box(w.x0, y - 1, w.z0, w.x1, y, w.z1, L.verge);
    k.hip(x0, z0, x1, z1, y, L.roof, 2);
    // Its edge, where no other roof lies over it.
    const sides = k.sides(x0, z0, x1, z1, y - 1);
    for (const n in sides) {
      if (P.S.sides[n] == 'joined' && edgeOf(v, n, P.S)) continue;
      const s = sides[n],
        [, out] = SIDES[n],
        U = s.l == 2 ? z1 - z0 : x1 - x0,
        free = (u) => {
          const q = s.at(s.face - 0.5 * out, 0.9, u + 0.5);
          return !taken({ ...P, things: [] }, ...q, v);
        };
      for (const [a, b] of stretch(0, U, free)) if (b - a >= 4) s.boardH(a, 0, b - a, L.verge);
    }
    for (const i of [0, 1]) for (const j of [0, 1]) {
      const x = i ? x1 - 4 : x0,
        z = j ? z1 - 4 : z0;
      if (!taken({ ...P, things: [] }, x + 2, y + 1, z + 2, v)) k.put(solid('BlockSlopedUpOuterCorner', [4, 2, 4], [[i, 1, j]], [[1 - i, 1, j], [i, 1, 1 - j], [1 - i, 1, 1 - j]]), x, y, z, L.roof);
    }
    if (R.skirt) {
      // The floor of the room up there, with a rail round it.
      const [a, b, c, d] = [v.x0 + 1, v.z0 + 1, v.x1 - 1, v.z1 - 1],
        wood = L.stock ? L.lintel : 40;
      k.box(a, y + 2, b, c, y + 3, d, L.lintel);
      for (const [n, s] of Object.entries(k.sides(a, b, c, d, y + 3))) {
        if (P.S.sides[n] == 'joined' && edgeOf(v, n, P.S)) continue;
        const U = s.l == 2 ? d - b : c - a;
        for (let u = 0; u <= U; u = u < U ? min(U, u + 3) : U + 1) s.rodV(u, 0, 2, wood);
        s.rodH(0, 2, U, wood);
      }
      return;
    }
    // The gabled part: its open end goes on to the middle of the host's.
    const W = span(v, l),
      top = { ...R, sunk: true, e: [W / 2 - 1, W / 2 - 1], y: y + 1, p: v[lng(l)[0]] + 1, q: v[lng(l)[1]] - 1 },
      open = R.ends.indexOf('open');
    if (open >= 0) {
      const plus = !open,
        t = v.join == 'line' ? v[lng(l)[open]] + (plus ? -1 : 1) : v.host.R.m + (plus ? 1 : -1);
      plus ? (top.p = t) : (top.q = t);
    }
    top.T = y + W / 2;
    steep(k, keep, { ...v, gables: null }, top, L, {});
  }
  // ==== what goes with it ============================================================================================
  // Chosen before the windows, as it takes room on the walls: the hearth's chimney where that stands outside, and in the
  // south the stairs to the roof. Everything here is { draw(k), box }: box is what it fills.
  function early(r, P) {
    const { S, culture, who, L } = P,
      main = P.vols[0];
    P.extras = [];
    // ---- chimneys ----
    const kinds = culture.chimneys;
    if (kinds.length && culture.roof != 'flat') {
      const forge = P.vols.find((v) => v.what == 'forge');
      if (forge) P.extras.push({ hearth: 'forge', v: forge });
      const kind = who.hearth == 'breast' ? 'breast' : r.pick(kinds),
        ends = lng(main.l),
        names = main.l == 2 ? ['left', 'right'] : ['back', 'front'];
      const outside = () => {
        for (const i of r() < 0.5 ? [0, 1] : [1, 0]) {
          if (names[i] == 'front' || main.R.ends[i] != 'free' || P.vols.some((q) => q.host == main && (q.side == names[i] || q.join == 'tower'))) continue;
          const c = main.R.m,
            end = main[ends[i]],
            [a, b] = i ? [end, end + 2] : [end - 2, end],
            y1 = main.R.T + (P.stepped ? 5 : 3),
            q = main.l == 2 ? [c - 3, 0, a, c + 3, y1, b] : [a, 0, c - 3, b, y1, c + 3];
          return { hearth: 'breast', v: main, end: i, box: q, c, a, b, y1 };
        }
        return null;
      };
      P.extras.push((kind == 'breast' && outside()) || { hearth: kind == 'breast' ? 'slim' : kind, v: main });
      // A second fire only in a big house, in another part of it.
      const other = P.vols.find((v) => ['rooms', 'parlour'].includes(v.what) && v.join != 'tower');
      if (S.wealth > 0.55 && other && r() < 0.6) P.extras.push({ hearth: 'slim', v: other });
    }
    // ---- stairs to the roof ----
    const up = P.vols.find((v) => v.join == 'top');
    if (up && up.host == main && culture.roof == 'flat') {
      const h = main.Y - main.y;
      let best = null;
      for (const f of facesOf(P)) {
        if (f.v != main || f.rank < 0 || f.n == 'front' || h > 10) continue;
        for (const [a, b] of runsOf(P, f, 0, h + 2).map(([a, b]) => [max(a, 1), min(b, f.U - 1)])) for (const dir of [1, -1]) {
          const n = h + 3;
          if (b - a < n || !S.level) continue;
          // It ends where the terrace is, not under the wall of the room up there.
          const u = dir > 0 ? b - n : a + n,
            top = spot(f, dir > 0 ? u + n - 2 : u - n + 2, h + 1, -2.5);
          if (inWalls(up, ...top)) continue;
          const [x0, , z0] = spot(f, min(u, u + dir * n), 0, f.out > 0 ? 0 : 4),
            q = f.l == 2 ? [x0, 0, z0, x0 + 4, main.Y, z0 + n] : [x0, 0, z0, x0 + n, main.Y, z0 + 4];
          if (q[0] < 0 || q[2] < 0 || q[3] > S.d || q[5] > S.w) continue;
          const s = r() - f.rank;
          if (!best || s > best.s) best = { s, f, u, dir, h, box: q, gap: dir > 0 ? [u + n - 4, u + n] : [u - n, u - n + 4] };
        }
      }
      if (best) P.stairs = best;
    }
    P.things = [...P.extras.map((q) => q.box), P.stairs?.box].filter(Boolean);
  }

  // Chosen when the windows are known: what makes a wall and a roof more than holes and slopes. Little on a poor house and
  // on the sides nobody sees.
  function late(r, P) {
    const { S, culture, who, L } = P,
      main = P.vols[0],
      F0 = P.front,
      door = P.door,
      steepish = culture.roof == 'steep';
    // ---- frames and courses ----
    const banded = r() < 0.6,
      framed = r() < (culture.studs ?? 0);
    for (const v of P.vols) for (const [i, t] of v.tiers.entries()) {
      if (t.lean || culture.roof == 'flat') continue;
      const top = t.levels.slice(0, -1).map((e) => e + 4);
      t.bands = t.tower ? [t.V - 8] : steepish ? [...(banded || framed ? top : []), ...(t.plain && !v.tiers[i + 1].floorBoard ? [5] : [])] : [];
      if (framed && !t.plain && (t.L == L || t.L == P.L) && (i || v.tiers.length == 1) && !t.tower) t.studs = true;
    }
    // ---- over the door ----
    const w = door.w,
      kinds = P.portico || ['hooded', 'double'].includes(door.type) || culture.roof == 'hall' ? [] : culture.roof == 'flat' ? ['slab', null] : culture.roof == 'stone' ? ['slab'] : ['slab', 'lean', 'gable', null],
      clear = airy(P, F0, door.u - 2, door.u + w + 2, 4, 6, 4) && !F0.list.some((q) => q != door && q.v < 8 && q.v + highOf(q) > 3 && q.u - frameOf(q.type) < door.u + w + 3 && q.u + wideOf(q) + frameOf(q.type) > door.u - 3),
      box = P.faces.some((f) => f.v == F0.v && f.n == F0.n && f.list.some((q) => q.type == 'flowers' && abs(q.u + 1 + f.u0 - F0.u0 - door.u - w / 2) < 6)),
      pick = kinds.length && clear ? r.pick(who.maybe.includes('porch') && steepish ? ['lean', 'gable'] : kinds) : null;
    if (pick) P.canopy = pick == 'gable' && box ? 'slab' : pick; // a small gable would reach the box of flowers over it
    // ---- windows in the gables ----
    let loft = !who.rooms.includes('loft');
    for (const v of P.vols) {
      if (v.R?.kind != 'steep' || !v.tiers.length || v.join == 'lean') continue;
      v.gables = v.R.ends.map((end, i) => {
        if (end != 'free' || v.what == 'tower') return null;
        const e = max(...v.R.e),
          n = v.l == 2 ? ['left', 'right'][i] : ['back', 'front'][i],
          at = v[lng(v.l)[i]] + (i ? 1.5 : -1.5),
          free = (c, y) => !(v.l == 2 ? taken(P, c, y, at, v) : taken(P, at, y, c, v));
        if (e < 7 || ![-1.5, -0.5, 0.5, 1.5].every((c) => [-0.7, 0.5, 4.5].every((h) => free(v.R.m + c, v.R.y + h)))) return null;
        const under = P.faces.find((f) => f.v == v && f.n == n && f.t == v.tiers[v.tiers.length - 1]),
          foot = e >= 8 && !P.stepped ? 1 : 0;
        if (P.stepped && e < 8) return null; // no room for one between the steps
        if (e >= 8 && !loft && (n == 'front' || r() < 0.7 || i)) return (loft = true), { type: 'hoist', w: 2, v: 0 };
        if (under && under.rank == 0 && e < 9) return r() < 0.6 ? { type: 'sixpane', w: 2, v: foot } : null;
        if (e >= 9 && under?.rank >= 2 && ['casement', 'leaded'].includes(P.types.main)) return { type: P.types.main, w: 4, v: foot };
        return { type: v.what == 'barn' || v.what == 'boat' || v.what == 'stable' ? 'louvre' : 'sixpane', w: 2, v: foot };
      });
    }
    // ---- dormers ----
    P.dormers = [];
    if (steepish && main.l == 2 && span(main, 2) >= 14 && !main.knee && r() < 0.35 + 0.4 * S.wealth) {
      for (const n of ['front', 'back']) {
        const f = P.faces.find((q) => q.v == main && q.n == n && q.t == main.tiers[main.tiers.length - 1]),
          mids = f.list.filter((q) => q.v == max(...f.list.map((o) => o.v))).map((q) => q.u + wideOf(q) / 2),
          ok = mids.map((c) => floor(c) - 2).filter((u) => u >= 3 && u + 4 <= f.U - 3 && [0, 2, 5].every((h) => [0.5, 3.5].every((a) => [-1, 1].every((p) => {
            const q = spot(f, u + a, f.V + h, p);
            return !P.vols.some((o) => o != main && (inWalls(o, ...q) || inRoof(o, ...q)));
          })))),
          few = ok.filter((u, i) => !i || u - ok[i - 1] >= 7),
          sel = n == 'back' ? few.slice(0, 1) : few.length > 2 && few.length % 2 ? (r() < 0.5 ? [few[(few.length - 1) / 2]] : [few[0], few[few.length - 1]]) : few.length > 2 ? [few[0], few[few.length - 1]] : few;
        for (const u of sel) P.dormers.push({ f, u });
      }
    }
    // ---- a balcony ----
    if (culture.balcony && r() < culture.balcony) {
      const f = P.faces.filter((q) => q.v == main && q.t.levels.length && q.t != main.tiers[0] && q.rank >= 2).sort((a, b) => (S.view == b.n) - (S.view == a.n) || b.rank - a.rank)[0];
      if (f) {
        const run = runsOf(P, f, 0, 6)[0];
        if (run && run[1] - run[0] >= 10) {
          const whole = r() < 0.6 || run[1] - run[0] < 14,
            mid = floor((run[0] + run[1]) / 2),
            // Its ends stay clear of the sills.
            sill = (u) => f.list.find((q) => u > q.u - 3 && u < q.u + wideOf(q) + 3);
          let [a, b] = whole ? [run[0] + 1, run[1] - 1] : [mid - 5, mid + 5];
          while (b - a >= 8 && sill(a)) a++;
          while (b - a >= 8 && sill(b)) b--;
          if (b - a >= 8) P.balcony = { f, u: a, w: b - a };
          // The way out onto it, in place of the window nearest the middle.
          const near = [...f.list].sort((p, q) => abs(p.u + 1 - mid) - abs(q.u + 1 - mid))[0];
          if (P.balcony && near && near.u > a + 1 && near.u + 3 < b) (near.type = 'plank'), (near.v = 0), (near.out = true);
          // The rail carries the flowers.
          if (P.balcony) for (const q of f.list) if (q.type == 'flowers') q.type = P.types.side;
        }
      }
    }
    // ---- the loft of who trades in sacks ----
    // Without a gable for it: a door in the top floor over the road, in place of a window that is not over the entrance.
    if (!loft && !culture.even && culture.roof != 'hall') {
      const f = P.faces.find((q) => q.v == main && q.n == 'front' && q.t == main.tiers[main.tiers.length - 1]),
        lv = f.t.levels[f.t.levels.length - 1],
        over = (q) => abs(q.u + wideOf(q) / 2 - door.u - door.w / 2),
        q = f.t.y0 + lv < main.y + 7 || P.balcony?.f == f ? null : f.list.filter((o) => o.v == lv && !(P.canopy == 'gable' && over(o) < 4)).sort((a, b) => over(b) - over(a))[0];
      if (q) (q.u = floor(q.u + wideOf(q) / 2) - 1), (q.w = 2), (q.type = 'hoist'), (loft = true);
      else P.unmet += 0.5;
    }
    // ---- roofs without a wall round them ----
    // Where a window or gate comes close under the edge there is no room for that wall's thick blocks.
    if (culture.roof == 'flat') for (const v of P.vols) if (v.side && v.join != 'tower' && P.faces.some((f) => f.v == v && f.list.some((q) => q.v + highOf(q) > f.V - 3))) v.slab = true;
    // ---- the sign of a trade ----
    if (who.sign || who.rooms.includes('shop') || who.rooms.includes('forge')) {
      const f = F0,
        v = 6;
      const u = (door.u < f.U / 2 ? [2, f.U - 2] : [f.U - 2, 2]).find((q) => !f.list.some((o) => o.u - 3 < q && o.u + wideOf(o) + 3 > q && o.v + highOf(o) > v - 3 && o.v < v + 1) && airy(P, f, q - 1, q + 1, 3, 8, 4));
      if (u != null) P.sign = { u, v };
    }
    // ---- a dome ----
    if (culture.roof == 'flat') {
      const v = P.vols.filter((q) => q.R?.kind == 'flat' && min(q.x1 - q.x0, q.z1 - q.z0) >= 10 && !P.vols.some((o) => o.host == q && o.join == 'top') && (q.join == 'top' || q.what == 'chapel' || q.what == 'tower' || (q == main && P.inside.includes('chapel')))).sort((a, b) => (b.what == 'chapel') - (a.what == 'chapel') || b.Y - a.Y)[0];
      if (v && !v.slab && r() < (S.role == 'priest' ? 1 : S.wealth > 0.85 ? 0.4 : 0)) P.dome = v; // the mark of a chapel, or of the very rich
    }
  }

  // ---- drawn ----
  // A slender shaft of four boards, 2 wide with its low corner at (x, z).
  const shaft = (k, x, z, y, h, c) => {
    for (const i of [0, 1]) k.beam(1, 2, x + 2 * i, y, z, h, c), k.beam(1, 2, x + 2 * i, y, z + 1, h, c), k.beam(1, 0, x, y, z + 2 * i, h, c), k.beam(1, 0, x + 1, y, z + 2 * i, h, c);
  };
  function chimneys(k, P) {
    const { L, S } = P,
      c = L.brick == L.roof ? (L.stone != L.roof ? L.stone : 1) : L.brick,
      Lc = { ...L, brick: c };
    for (const q of P.extras) {
      const { v } = q,
        { R } = v,
        [s0, s1] = lng(v.l).map((n) => v[n]);
      if (q.hearth == 'breast') {
        const g = 0,
          low = v.y + 6,
          at = (a, b, y0, y1, w) => (v.l == 2 ? k.box(q.c - w, y0, a, q.c + w, y1, b, c) : k.box(a, y0, q.c - w, b, y1, q.c + w, c));
        at(q.a, q.b, g, low, 3), at(q.a, q.b, low, q.y1, 2);
        // Its cap, a board out all round, and two pots.
        for (let i = 0; i < 4; i++) v.l == 2 ? k.beam(2, 0, q.c - 2 + i, q.y1, q.a - 1, 4, c) : k.beam(0, 2, q.a - 1, q.y1, q.c - 2 + i, 4, c);
        for (const i of [-1, 1]) v.l == 2 ? k.rod(1, q.c + i, q.y1, q.a + 1, 1, 3) : k.rod(1, q.a + 1, q.y1, q.c + i, 1, 3);
        continue;
      }
      // Up through the roof near one end of the house, clear of what else stands on the roof.
      const wide = q.hearth == 'forge' ? 4 : q.hearth == 'ridge' ? 4 : 2,
        off = q.hearth == 'slim' ? (P.slimSide ?? 0) : 0,
        m = R.m + off,
        spots = [s0 + 3, s1 - 3 - wide, s0 + 5, s1 - 5 - wide, round((s0 + s1 - wide) / 2)];
      if (P.chimneyEnd) spots.reverse();
      const a = spots.find((a) => a >= s0 + 2 && a + wide <= s1 - 2 && [a, a + wide].every((e) => {
        const p = (y, o = 0) => (v.l == 2 ? [m + o, y, e] : [e, y, m + o]);
        return ![-2.5, 2.5].some((o) => P.vols.some((n) => n != v && [-1.5, 2, 5, 8].some((h) => inWalls(n, ...p(R.T + h, o)) || inRoof(n, ...p(R.T + h, o))))) && !P.dormers.some((d) => v == d.f.v && a < d.u + d.f.u0 + 6 && a + wide > d.u + d.f.u0 - 2);
      }));
      if (a == null) continue;
      const put = (dx, dz) => (v.l == 2 ? [m - dx, a] : [a, m - dz]);
      if (q.hearth == 'ridge') {
        const [x, z] = put(1, 1);
        k.chimney(v.l == 2 ? 2 : 0, x, z, R.T - 4, R.T + (P.tallStack ?? 3), Lc);
      } else if (q.hearth == 'forge') {
        const [x, z] = put(2, 2);
        k.box(x, R.T - 4, z, x + 4, R.T + 3, z + 4, c), k.box(x - 1, R.T + 3, z - 1, x + 5, R.T + 4, z + 5, c);
        shaft(k, x + 1, z + 1, R.T + 4, 4, c);
      } else {
        const [x, z] = put(1, 1),
          y1 = R.T + (P.tallStack ?? 3) - 1;
        shaft(k, x, z, y1 - 6 - abs(off), 6 + abs(off), c);
        for (const i of [0, 1]) k.beam(0, 2, x - 1, y1, z + i, 4, c);
        k.rod(1, x + 1, y1, z + 1, 1, 3);
      }
    }
    if (P.culture.chimneys.includes('pot') && P.vols[0].R.kind == 'flat') {
      // In the desert a small vent by the back of the roof.
      const v = P.vols[0],
        x = v.x0 + 2,
        z = [v.z1 - 5, v.z0 + 3].find((e) => !P.vols.some((q) => q.join == 'top' && within(q, x + 1, e + 1, 3)));
      if (z != null) shaft(k, x, z, v.Y, 4, L.wall), k.beam(0, 2, x - 1, v.Y + 4, z, 4, L.wall), k.beam(0, 2, x - 1, v.Y + 4, z + 1, 4, L.wall);
    }
  }
  // Steps up to a door from the ground, or along the wall when it is high up.
  function doorstep(k, P) {
    const { L, front: f } = P,
      { y, out, u0, n, side, dir, run } = stairOf(P);
    if (P.portico || !n) return;
    const s = k.side(f.l, f.out, f.face + f.out * out, f.u0, y);
    side ? flight(s, u0, run, dir, L, n) : k.steps(s, u0, 4, L, n);
  }
  // A dome w wide round (x, z), from y (the one of tm_autodeco_world.js): quarter discs side by side both ways.
  function cupola(k, x, z, w, y, c) {
    const R = w / 2,
      m = R - 4;
    for (const l of [0, 2]) for (let d = 0; d < R - 1; d++) for (const face of [d + 1, -d]) {
      const s = k.side(l, 1, (l == 2 ? x : z) + face, (l == 2 ? z : x) - R, y),
        v = d - m < 2 ? 0 : -1;
      s.arc(0, v, c, 1, 0), s.arc(w - 4, v, c, 0, 0);
    }
    if (m) k.box(x - m, y, z - m, x + m, y + 4, z + m, c), k.hip(x - 4, z - 4, x + 4, z + 4, y + 3, c);
    k.rod(1, x, y + (m ? 4 : 3), z, 3, 40);
  }
  function details(k, P) {
    const { S, L, culture } = P,
      f = P.front,
      s = f.s,
      { u, w } = P.door,
      main = P.vols[0];
    // ---- by the door ----
    if (P.canopy) {
      const a = w == 2 ? u - 1 : u;
      if (P.canopy == 'gable') k.canopy(s, a, 4, 4, L, 'gable');
      else if (P.canopy == 'lean') s.lean(u - w / 2, 4, 2 * w, L.roof, 4), [0, 2 * w].forEach((e) => {
        const q = u - w / 2 + e,
          [x, , z] = spot(f, q, 0, 3),
          n = max(0, floor(f.t.y0 - S.ground(x, z)));
        s.rodV(q, -n, 4 + n, L.lintel == 2 ? 1 : L.lintel, false, 3);
      });
      else k.canopy(s, u - 1, 4, w + 2, culture.roof == 'flat' ? { ...L, roof: L.leaf == L.wall ? L.verge : L.leaf } : L);
    }
    doorstep(k, P);
    for (const d of P.dormers) k.dormer(d.f.s, d.u, d.f.V, L);
    // ---- balcony ----
    if (P.balcony) {
      const { f: g, u: a, w: b } = P.balcony;
      k.balcony(g.s, a, 0, b, { ...L, bar: 40 });
      const n = max(1, floor((b - 1) / 8)),
        gap = (b - 6 * n) / (n + 1);
      for (let i = 0; i < n; i++) {
        const q = a + round(gap * (i + 1) + 6 * i);
        g.s.shelf(q, 1, 6, 40, 2), g.s.boardH(q, 1, 6, 40, 3), g.s.shelf(q + 1, 2, 4, L.bloom, 2);
      }
    }
    // ---- a sign on an arm ----
    if (P.sign) {
      const { u: a, v } = P.sign;
      s.rodOut(a, v, 5, 40);
      for (const p of [2, 4]) k.rod(1, ...s.at(s.face + s.out * p, v - 1, a), 1, 40);
      for (const e of [1, 2]) k.beam(s.n, 1, ...s.at(s.back(5, 4), v - 1 - e, a), 4, e == 2 ? L.leaf : L.box);
    }
    // ---- the wall that closes a yard, its gate in the middle ----
    if (P.court) {
      const wings = P.vols.filter((v) => v.join == 'cross' && v.side == 'back').sort((p, q) => p.z0 - q.z0),
        x = max(...wings.map((v) => v.x0)) + 1,
        [z0, z1] = [wings[0].z1, wings[1].z0],
        way = floor((z0 + z1) / 2) - 2;
      for (const [a, b] of [[z0, way], [way + 4, z1]]) k.box(x, 0, a, x + 1, 4, b, L.stone == L.wall ? L.wall : L.stone);
    }
    // ---- stairs to the roof ----
    if (P.stairs) {
      const { f: g, u: a, dir, h } = P.stairs,
        c = L.wall,
        side = k.side(g.l, g.out, g.face, g.u0, 0);
      const n = h + 3 + main.y;
      for (let i = 0; i < main.Y; i++) {
        const long = max(4, n - i);
        dir > 0 ? side.box(a + h + 3 - long, i, 0, a + h + 3, i + 1, 4, c) : side.box(a - h - 3, i, 0, a - h - 3 + long, i + 1, 4, c);
      }
    }
    if (P.dome) {
      const v = P.dome,
        x = round((v.x0 + v.x1) / 2),
        z = round((v.z0 + v.z1) / 2),
        n = min(v.x1 - v.x0, v.z1 - v.z0) >= 14 ? 12 : 8;
      k.box(x - n / 2, v.Y, z - n / 2, x + n / 2, v.Y + 1, z + n / 2, L.verge), cupola(k, x, z, n, v.Y + 1, L.leaf == 2 || L.leaf == L.wall ? L.verge : L.leaf);
    }
    // ---- the chapel's bell, on a small frame over its gable ----
    const chapel = P.vols.find((v) => v.what == 'chapel') ?? (P.inside.includes('chapel') && !P.portico && main);
    if (chapel && culture.roof != 'flat') {
      const { R } = chapel,
        plus = chapel == main ? !main.l : chapel.side == 'front' || chapel.side == 'right',
        back = culture.roof == 'hall' ? 3 : chapel == main ? 2 : 1, // behind the gable
        e = plus ? chapel[lng(chapel.l)[1]] - 4 - back : chapel[lng(chapel.l)[0]] + back,
        [x, z] = chapel.l == 2 ? [R.m - 2, e] : [e, R.m - 2],
        y = ceil(R.T); // beside a neighbour a low ridge can lie half a tile up
      k.box(x, y - 2, z, x + 4, y + 1, z + 4, L.stone);
      for (const i of [0, 4]) for (const j of [0, 4]) k.rod(1, x + i, y + 1, z + j, 2, 40);
      k.box(x, y + 3, z, x + 4, y + 4, z + 4, L.verge);
      const t = chapel.l == 2 ? k.side(0, 1, z + 4, x, y + 4) : k.side(2, 1, x + 4, z, y + 4);
      for (let d = 0; d > -4; d--) t.tip(0, 0, L.roof, d);
      k.rod(1, x + 2, y + 2, z + 2, 1, 40), k.prop(1882, x + 2, y + 1, z + 2);
    }
  }

  // The columns of a portico, the deck of a veranda, courses round stone walls.
  function ordered(k, P) {
    const { S, L, culture } = P,
      T = L.lintel; // as the sills: they end in one plane with the courses
    if (culture.roof == 'stone') for (const v of P.vols) if (v.R?.kind == 'stone') {
      const slab = (q, y) => k.box(q.x0, y, q.z0, q.x1, y + 1, q.z1, T);
      slab(wider(v, 2, S), v.Y - 1);
      v.tiers.forEach((t, i) => i && slab(wider(t, 1, S), t.y0));
    }
    if (P.portico) {
      const v = P.portico,
        W = v.z1 - v.z0,
        // Two, or two pairs with a wide way in between them.
        from = W >= 16 ? [0, 4, W - 6, W - 2] : [0, W - 2],
        g = floor(S.over(v.x0, v.z0, v.x1 + 1, v.z1, min));
      k.box(v.x0, g, v.z0, v.x1, v.y, v.z1, L.stone);
      for (const e of from) {
        const z = v.z0 + e,
          x = v.x1 - 2;
        shaft(k, x, z, v.y + 1, v.Y - v.y - 3, L.wall);
        for (const y of [v.y, v.Y - 2]) k.box(x - 1, y, z - 1, x + 3, y + 1, z + 3, T);
      }
      const s = k.side(2, 1, v.x1, v.z0, v.y),
        up = max(0, round(v.y - S.ground(v.x1 + 1, (v.z0 + v.z1) / 2)));
      if (up) k.steps(s, 0, v.z1 - v.z0, L, min(up, 4));
    }
    if (P.deck) {
      const { x, z0, z1, gap, y, Y } = P.deck,
        c = L.stock ? L.lintel : 40,
        g = floor(S.over(x, z0, x + 4, z1, min));
      k.box(x, y - 1, z0, x + 4, y, z1, c), k.box(x - 1, g, z0 + 1, x + 3, y - 1, z1 - 1, L.stone);
      const n = max(1, round((z1 - z0) / 5)),
        s = k.side(2, 1, x + 3, z0, y); // the posts stand back from the edge of the eaves
      // Beside a neighbour the last post keeps clear of his.
      const [p0, p1] = [z0 + (S.sides.left == 'joined' && z0 <= 1), z1 - (S.sides.right == 'joined' && z1 >= S.w - 1)];
      for (let i = 0; i <= n; i++) k.rod(1, x + 3, y, p0 + round((i * (p1 - p0)) / n), Y - 1 - y, 40);
      k.rod(2, x + 3, Y - 1, z0, z1 - z0, 40);
      for (const [a, b] of [[0, gap[0] - z0], [gap[1] - z0, z1 - z0]]) {
        if (b - a < 3) continue;
        s.rodH(a, 2, b - a, 40);
        for (let u = a + 1; u < b; u += 2) s.rodV(u, 0, 2, 40);
      }
    }
  }

  // What lies between the house and the road: a way to the door and one thing that belongs to the people who live there.
  function yard(r, k, P) {
    const { S, L, culture } = P,
      f = P.front;
    if (!S.level || f.n != 'front') return;
    const x0 = f.face + (P.deck ? 9 : P.portico ? P.portico.x1 - P.portico.x0 + 3 : 3),
      z = f.u0 + P.door.u + P.door.w / 2 - 2,
      way = S.d - x0,
      T = L.stone;
    for (let i = 0; i + 2 <= way; i += 2) k.beam(2, 0, x0 + i, 0, z, 4, T);
    // Props by the wall, where no opening and no other part of the house is.
    const s = runsOf(P, f, 0, 3).flatMap(([a, b]) => stretch(a, b, (u) => !f.list.some((q) => q.v < 4 && u >= q.u - 1 && u <= q.u + wideOf(q)))).filter(([a, b]) => b - a >= 3);
    if (s.length && !P.deck && f.t.y0 == 1) {
      const [a] = r.pick(s),
        at = (u, p) => [f.face + p, 0, f.u0 + u];
      const kind = { baker: [1881, 1881], merchant: [1881, 1882], miller: [1881, 1881], innkeeper: [1882, 1882], fisher: [1881, 1882] }[S.role] ?? [r.pick([1881, 1882]), 1882];
      k.prop(kind[0], ...at(a + 1, 1)), k.prop(kind[1], ...at(a + 2, 1)), r() < 0.5 && k.prop(kind[0], ...at(a + 1, 2));
    }
    if (S.density == 'street' || way < 4) return;
    // The edge of the garden along the road, open where the way comes in and before every gate.
    const X = S.d - 1,
      gates = P.faces.filter((q) => q.n == 'front').flatMap((q) => q.list.filter((o) => o.gate).map((o) => [q.u0 + o.u - 1, q.u0 + o.u + o.w + 1])),
      open = [[z - 1, z + 5], ...gates],
      kind = r.pick(culture.roof == 'flat' || culture.slits ? ['wall', 'wall', null] : culture.roof == 'stone' ? ['hedge', 'hedge', null] : culture.roof == 'hall' ? ['hedge', 'wall', null] : ['fence', 'fence', 'hedge', null]);
    if (!kind || P.vols.some((v) => v.x1 > X - 2)) return;
    for (const [a, b] of stretch(2, S.w - 2, (q) => !open.some(([c, d]) => q >= c && q < d))) {
      const n = (b - a) & ~1;
      if (n < 8) continue; // a scrap of fence encloses nothing
      if (kind != 'fence') {
        // A tile thick and two high, of boards: a hedge, or a low wall.
        const c = kind == 'hedge' ? C.green : T;
        for (const x of [X - 1, X]) for (const y of [0, 1]) k.beam(2, 1, x, y, a, n, c);
        k.beam(2, 0, X - 1, 2, a, n, c);
      } else {
        for (let i = 0; i <= n; i += 2) k.rod(1, X, 0, a + i, 2, 40);
        for (const y of [1, 2]) k.rod(2, X, y, a, n, 40);
      }
    }
  }
  // ==== the critic ===================================================================================================
  // How good a design is, 0 to 1 on each line, and the sum of it. What cannot be built at all never gets here.
  const good = (v, a, b, slack) => clamp(1 - max(a - v, v - b, 0) / slack, 0, 1); // 1 from a to b, falling to 0 slack beyond
  function critic(P) {
    const { S, culture, vols } = P,
      main = vols[0],
      size = (v) => area(v) * (v.Y - v.y),
      m = {};
    // The front of the main volume neither a tower nor a shed, its roof in proportion to its walls.
    const U = main.z1 - main.z0,
      H = main.Y - main.y;
    m.proportion = 0.6 * good(U / H, S.density == 'street' ? 0.7 : 1, 2.6, 1) + 0.4 * (culture.roof == 'steep' ? good((main.R.T - main.Y) / H, 0.4, 1.15, 0.6) : 1);
    // One main thing, the others clearly less. More than four parts are too many.
    const rest = vols.slice(1).filter((v) => v.tiers.length),
      next = max(0, ...rest.map(size)) / size(main);
    m.hierarchy = good(next, 0, 0.6, 0.5) * good(rest.length, S.wealth > 0.3 && S.density != 'street' ? 1 : 0, 3, 2.5);
    // Walls: how much of what is seen opens, the widest stretch with nothing in it, and how close things stand.
    let blank = 0,
      share = 0,
      n = 0;
    let worst = 1; // the emptiest storey of what the road sees
    for (const f of P.faces) {
      if (f.rank < 1) continue;
      const w = f.rank == 1 ? 0.4 : 1,
        seen = sum(stretch(0, f.U, (u) => seenAt(P, f, u, 2)), ([a, b]) => b - a);
      if (seen < 6) continue;
      const barn = f.v.what == 'barn' || f.v.what == 'boat' || f.v.what == 'stable' || f.t.lean,
        feet = f.t.levels.length ? f.t.levels : [1];
      // Storey by storey: a window upstairs does not fill the wall under it.
      const bare = feet.map((lv, i) => {
        const to = feet[i + 1] ?? f.V,
          cols = stretch(0, f.U, (u) => seenAt(P, f, u, lv + 1) && !f.list.some((q) => q.v < to && q.v + highOf(q) > lv && u >= q.u - 1 && u <= q.u + wideOf(q)));
        return good(max(0, ...cols.map(([a, b]) => b - a)), 0, barn ? 12 : f.rank == 1 ? 9 : 7, 5);
      });
      blank += (w * sum(bare, (q) => q)) / bare.length;
      if (f.rank == 3 && !barn) worst = min(worst, ...bare);
      if (f.t.tower) {
        n += w, (share += w); // narrow, and lit by slits
        continue;
      }
      share += w * good(sum(f.list, (q) => wideOf(q) * highOf(q)) / (seen * f.V), barn ? 0 : f.rank == 1 ? 0.04 : 0.09, 0.36, 0.1);
      n += w;
    }
    m.walls = n ? (0.5 * blank) / n + 0.5 * worst : 0;
    m.openings = n ? share / n : 0;
    // The front is the same from both sides, or clearly not: nearly is what looks wrong.
    const f = P.front,
      free = runsOf(P, f, 0, 5).find(([a, b]) => P.door.u >= a && P.door.u < b) ?? [0, f.U],
      off = abs(P.door.u + P.door.w / 2 - (free[0] + free[1]) / 2) / (free[1] - free[0]);
    m.order = off < 0.03 ? 1 : off > 0.16 ? 0.95 : 0.35;
    if (culture.even && off >= 0.03 && !P.work) m.order = 0.3;
    // What it is for.
    m.purpose = 1 / (1 + 0.8 * P.unmet);
    // The place: a high foot is a poor fit, the good side looks at the view, the eaves go on from the neighbour's.
    m.place = good(max(...vols.filter((v) => v.join != 'top').map((v) => v.y - S.over(v.x0, v.z0, v.x1, v.z1, min))), 0, 5, 9);
    if (S.view && S.view != 'front') m.place *= P.faces.some((q) => q.n == S.view && q.list.length > 1) ? 1 : 0.8;
    const by = S.near.filter((q) => q.eaves);
    if (S.joined && by.length) m.place *= good(min(...by.map((q) => abs(q.eaves - main.Y))), 0, 4, 10);
    // Not the house next door once more, nor one of the few before that.
    P.massing = massingOf(P);
    const row = S.near.flatMap((q) => q.row ?? [q.massing]);
    m.fresh = (S.near.some((q) => q.massing == P.massing) ? 0.1 : row.includes(P.massing) ? 0.5 : 1) * (by.some((q) => q.eaves == main.Y && q.gable == (main.l == 0)) ? 0.7 : 1);
    const weight = { proportion: 1.2, hierarchy: 1.2, walls: 1.4, openings: 1, order: 1, purpose: 1.6, place: 1.2, fresh: 2.4 };
    P.marks = m;
    P.score = sum(Object.keys(m), (q) => m[q] * weight[q]) / sum(Object.keys(m), (q) => weight[q]);
  }
  // The volumes in short, to tell two houses apart: ridge, storeys, and what is put to which end of which side.
  function massingOf({ vols: [main, ...rest] }) {
    const end = (v) => {
      const [a, b] = SIDES[v.side][0] == 2 ? ['z0', 'z1'] : ['x0', 'x1'],
        d = v[a] - main[a] - main[b] + v[b];
      return abs(d) < 4 ? 'mid' : d < 0 ? 'low' : 'high';
    };
    return [main.l == 0 ? 'gable' : 'eaves', main.floors, ...rest.map((v) => v.join + (v.side ? '-' + v.side + '-' + end(v) : '')).sort()].join(' ');
  }
  // The plan's letter, found from where the volumes ended up: nobody asks for one.
  function shapeOf(P) {
    const [main, ...rest] = P.vols,
      cross = rest.filter((v) => v.join == 'cross' && v.what != 'portico' && (v.side == 'front' || v.side == 'back' ? v.x1 - v.x0 : v.z1 - v.z0) > 3),
      long = max(main.x1 - main.x0, main.z1 - main.z0) / min(main.x1 - main.x0, main.z1 - main.z0),
      names = [];
    if (cross.length > 1) names.push(P.court ? 'court' : cross.some((v, i) => cross.some((q, j) => j > i && q.side == v.side)) ? 'U' : 'Z');
    else if (cross.length) {
      const v = cross[0],
        e = main.l == 2 ? ['z0', 'z1'] : ['x0', 'x1'],
        a = v[e[0]] - main[e[0]],
        b = main[e[1]] - v[e[1]];
      names.push(min(a, b) < 5 && abs(a - b) > 3 ? 'L' : 'T');
    } else names.push((main.Y - main.y) / (main.z1 - main.z0) > 1.1 ? 'tall' : long > 1.7 ? 'long' : 'block');
    for (const [join, name] of [['line', 'stepped'], ['lean', 'lean-to'], ['tower', 'tower'], ['top', 'terrace']]) if (rest.some((v) => v.join == join)) names.push(name);
    if (rest.some((v) => v.join != 'top' && abs(v.y - main.y) > 1)) names.push('split');
    return names.join('+');
  }

  // ==== all of it ====================================================================================================
  // One try: a plan with its marks, or the reason it is none.
  // simple: without a place kept for the rooms it should have, where the plot is too small for that.
  // lenient: a door on another side than the road's will do.
  function design(r, S, L, simple, lenient) {
    const P = { S, L, simple, lenient, culture: CULTURES[S.name], who: S.who, things: [], vols: [], unmet: 0 };
    if (S.name == 'sandstone') L.style2 = true;
    if (!massing(r, P)) return 'no main volume';
    if (P.culture.roof != 'flat' && pond(P)) return 'water would stand on the roof';
    P.stepped = !!P.culture.stepped && r() < P.culture.stepped;
    P.raised = r() < 0.6;
    P.slimSide = r.pick([0, 0, 3, -3]);
    P.tallStack = r.pick([2, 3, 3, 4]);
    P.chimneyEnd = r() < 0.5;
    P.portico = P.vols.find((v) => v.what == 'portico');
    if (P.inside.includes('chapel')) P.chimneyEnd = P.vols[0].l == 2; // the bell hangs over the other end
    early(r, P);
    const fault = fronts(r, P);
    if (fault) return fault;
    if (P.culture.roof == 'hall' && P.front.n == 'front') {
      const f = P.front,
        run = runsOf(P, f, 0, 5).find(([a, b]) => P.door.u >= a && P.door.u < b);
      P.deck = { x: f.face, z0: f.u0 + run[0], z1: f.u0 + run[1], gap: [f.u0 + P.door.u, f.u0 + P.door.u + P.door.w], y: f.t.y0, Y: f.v.Y };
    }
    // No flight of steps before a neighbour's house.
    if (S.joined && !lenient && P.front.n == 'front' && !stairOf(P).fits) return 'steps before the neighbour';
    late(r, P);
    critic(P);
    P.taste = 0.08 * r(); // among good ones it is not always the same that wins
    return P;
  }
  // The plan as parts. What lies deep inside another volume is left out.
  function build(P) {
    const k = F.kit(P.L);
    walls(k, P), feet(k, P), roofs(k, P), ordered(k, P), chimneys(k, P), details(k, P), yard(P.yardR, k, P);
    const of = B.shapes(),
      deep = (v, x, y, z) => v.tiers.length && v.tiers.every((t) => within(t, x, z, -0.9)) && y > v.y && y < max(v.Y - 1.1, v.R && v.R.kind != 'flat' ? rises(v.R, x, z) - 1.6 : 0),
      parts = k.parts.filter((p) => {
        if (k.fixed.has(p)) return true;
        const s = of(p),
          xs = [s.lo[0] + p.x, s.hi[0] + p.x],
          ys = [s.lo[1] + p.y, s.hi[1] + p.y],
          zs = [s.lo[2] + p.z, s.hi[2] + p.z];
        return !P.vols.some((v) => xs.every((x) => ys.every((y) => zs.every((z) => deep(v, x, y, z)))));
      }),
      low = round(min(...parts.map((p) => of(p).lo[1] + p.y)));
    for (const p of parts) p.y -= low;
    k.parts = parts;
    P.low = low;
    return k;
  }

  // Which colours a part may have: only the blocks take more than the first four, the game refuses a track with others.
  const takes = (p, c) => c <= 3 || root.TM_AUTODECO.cat[p.id] == 'Block';

  // Does anything hang in the air?
  const STEP = 0.5; // shapes() gives the points of a part every half tile
  const loose = (parts) => {
    const of = B.shapes();
    return B.grounded(parts, (p) => of(p).pts.map((q) => [q[0] + p.x / STEP, q[1] + p.y / STEP, q[2] + p.z / STEP])).length < parts.length;
  };

  // Makes one colour of what lies in one plane, when that is a spot or two: the smaller part takes the other's colour.
  // Says whether nothing is left that would flicker.
  const flush = (parts) => {
    const of = B.shapes(),
      done = new Set(),
      size = (p) => [0, 1, 2].reduce((n, i) => n * (of(p).hi[i] - of(p).lo[i]), 1);
    for (let go = 0; go < 3; go++) {
      const list = B.planes(parts);
      if (!list.length) return true;
      if (list.length > 8) return false;
      for (const q of list) {
        const [a, b] = q.parts.sort((p, o) => done.has(p) - done.has(o) || size(p) - size(o));
        done.add(a);
        // Posts have the colour of what they are made of.
        if (a.id < 1000 && b.id < 1000) takes(a, b.color) ? (a.color = b.color) : takes(b, a.color) && (b.color = a.color);
        else {
          const [stock, own] = a.id < 1000 ? [a, b] : [b, a],
            c = own.id < 1700 ? C.white : C.brown;
          if (stock.id < 1000 && size(stock) < 8 && takes(stock, c)) stock.color = c;
        }
      }
    }
    return false;
  };

  // Where the door is, and how many tiles the house with its steps and eaves goes past each edge of its plot.
  const doorOf = (P) => {
    const [x, , z] = spot(P.front, P.door.u + P.door.w / 2, 0, 0);
    return { x, z };
  };
  const reachOf = (k, S) => {
    const of = B.shapes(),
      far = (i, c, hi) => max(...k.parts.map((p) => (hi ? of(p).hi[i] + p[c] : -of(p).lo[i] - p[c]))),
      out = (v) => max(0, ceil(v - 0.25)); // boards and rods stand a fifth of a tile out
    return { front: out(far(0, 'x', true) - S.d), back: out(far(0, 'x', false) - S.mb), left: out(far(2, 'z', false) - S.ml), right: out(far(2, 'z', true) - S.w - S.mr) };
  };

  const stats = { houses: 0, fell: 0, why: {} };
  function house(r, look, site = {}) {
    const name = F.lookName(look),
      S = settle(r, site, name),
      L = { ...dressed(r, look, S) },
      seeds = Array.from({ length: 6 }, () => floor(r() * 4294967296)),
      plans = [];
    stats.houses++;
    // Six designs; one that has no answer to the plot is drawn again a few times.
    for (const seed of seeds)
      for (let t = 0; t < 6; t++) {
        const P = design(rng(seed + t * 7919), S, L, t > 2, t > 4);
        if (typeof P == 'string') {
          stats.why[P] = (stats.why[P] ?? 0) + 1;
          continue;
        }
        P.yardR = rng(seed + 1);
        plans.push(P);
        break;
      }
    plans.sort((a, b) => b.score + b.taste - a.score - a.taste);
    for (const P of plans) {
      let k = null,
        bad = null;
      try {
        k = build(P);
        bad = k.missed ? 'a hole in a wall' : loose(k.parts) ? 'a loose part' : flush(k.parts) ? null : 'two colours in one plane';
      } catch (e) {
        bad = e.message; // a piece no block can make
      }
      if (bad) {
        stats.why[bad] = (stats.why[bad] ?? 0) + 1;
        continue;
      }
      const main = P.vols[0];
      return {
        k,
        design: {
          role: S.role, wealth: S.wealth, shape: shapeOf(P), massing: P.massing, row: [P.massing, ...(S.near[0]?.row ?? [])].slice(0, 4), storeys: main.floors, gable: main.l == 0, eaves: main.Y - P.low, ridge: (main.R.T ?? main.Y) - P.low,
          wall: L.wall, roof: L.roof, family: L.family, look: name, score: round(P.score * 100) / 100, marks: P.marks, tries: plans.length,
          // The plot in the house's own tiles; make() below turns this into where it lies round the finished build.
          plot: { x: -S.mb, z: -S.ml, d: S.D, w: S.W }, lift: P.low, fits: S.fits, reach: reachOf(k, S), door: doorOf(P),
        },
      };
    }
    stats.fell++;
    const o = BUILDINGS.house(r, L, null);
    return { ...o, design: null };
  }

  // make('house', r, { look, site }) comes here; without a site it stays as it was.
  const make = B.make;
  let last = null;
  BUILDINGS.designed = (r, look) => (last = house(r, look, look.site));
  B.make = function (kind, r, o = {}) {
    if (kind != 'house' || !o.site) return make(kind, r, o);
    const b = make('designed', r, { ...o, look: { ...o.look, site: o.site } });
    if (!b) return b;
    b.kind = 'house';
    b.design = last.design;
    if (b.design) {
      // How far make() moved it to bring its middle to the origin.
      const first = last.k.parts[0],
        dx = b.parts[0].x - first.x,
        dz = b.parts[0].z - first.z;
      for (const q of [b.design.plot, b.design.door]) (q.x += dx), (q.z += dz);
    }
    return b;
  };

  root.TM.autodecoDesign = { house, stats, ROLES, CULTURES };
})();
