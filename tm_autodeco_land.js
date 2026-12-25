// Auto deco's landscape: the shape of the ground round a route and the one scene the whole map tells. Loaded after
// tm_autodeco_builds.js and before tm_autodeco.js, which reads the track and calls plan().
//
// Nothing is dropped at random. The seed only chooses between things that suit the track:
// 1. A scene for the map (STORIES): a valley of dinosaurs, a village by a lake, a ruined city... Everything on the map
//    belongs to it: its land, water, trees, creatures, buildings, bridges and their materials.
// 2. Bridges: where the road runs straight and level well over the floor with nothing under it, some stretches are
//    carried by a bridge instead of earth, built to the road's width, the stretch's length and its height, over a river.
// 3. The journey (journey, AREAS): the route is divided by its own shape into two or three areas in a sensible order
//    (forest, village, heights...), each with its own land, density and things. Where one ends the road goes through
//    a gate, a gorge or the like (gates), and the landmark stands where many stretches of the route look at it.
//    The course of the land (ideas): every stretch of the route gets one idea (open meadow, hill side, terrace...), and
//    some stretches, by the seed or the player's words, run between walls: a gorge, canyon or cutting, now and then with
//    an arch or a short tunnel over it (gorges, roofs), or as a street with houses on both sides.
//    The script of the drive (tm_autodeco_director.js) is asked first (script): it picks the scene whose landmark has a place
//    the road looks at, and orders landmark, gates, skyline, what big pieces of road are in this place and what stands beside
//    high road. The landmarks and one more at the end of the road are built as sites (staged, lastOne), the rest once the
//    land is finished (reserve, setPieces), all by tm_autodeco_stage.js. The land rises and falls as it says (ideas), stays
//    under its lines of sight (sightLines) and carries its rock gates in cuttings (passages).
// 4. Water where the route leaves the most room, best inside a bend, with banks, beaches and small islands.
// 5. The castle takes its ground first, then the gates, then the village: a square with well and church or market, houses
//    wall by wall along the street or a lane of their own, with gardens, fences and paths from their doors (village).
//    Sites for the scene's other buildings and creatures: every spot round the route is scored (room, how long and from where
//    it is seen, how near the road, what it should be next to) and the best ones are taken, most important first.
// 6. The ground: one height field over all of it, level with the road beside the road (road high up runs on a
//    mountain that goes up with it, whose earth is all laid here, see raised), then rising or falling away in hills,
//    terraces and cliffs, levelled where something stands, cut out where there is water, never into the driving nor
//    in front of a wall that is driven on. Floor that land and road close in on is filled (fillHoles, closeRest), and
//    so are pits; land too narrow to be a hill is cut down (fillPits, cutPosts). Edges of flat land are rounded and
//    dunes and drifts laid from big curved parts (shoulders, dunes). The outer edge is a curved bank or
//    cliff. Gentle land is laid in slopes (roll), beside road and open floor too (verges, soften); the rest is
//    covered with blocks a tile exact: grass on top, rock down the sides, fallen rock at the
//    foot (scree).
// 7. The builds on their sites, and then one after the other, each knowing what stands already: the animals
//    (tm_autodeco_herds.js, which also says before the ground is laid where it has to be level for them), the roadside,
//    without gates of its own where there is a script (tm_autodeco_road.js), the finish on walls and water (tm_autodeco_finish.js). Last what
//    grows: woods with a thick middle and a thin edge, rocks under the cliffs and round the water.
// 8. What the player keeps from an earlier map (c.keep, groups, keepPlaces) stays as it was: the new story is one that has
//    a place for it, and the new land takes its height there and grows up to it.
// 9. A route that never comes near the floor gets no mountain but a map of its own kind, islands or rocks in the sky
//    (tm_autodeco_sky.js, see aloft). It takes the place of sites, water and hills; the roadside is the same.
// What decides (above any measurement): the map has to make sense. It is ONE place that can be named in a sentence, and
// everything on it has a reason to be where it is: water in the lowest ground, boats and lighthouses at water, castles and
// towers where they command the road, mills on open high ground, houses facing their lane, a bridge over something, herds
// near grass and water, woods thick in valleys and thin on ridges. The road belongs to the land (cutting, embankment, bridge,
// gorge), the main sight comes up ahead of the driver, open and closed take turns, and what adds nothing is left out.
// Blocks are for what can be seen, and there may be plenty of them there (up to about 45000 on a big track): the inside of a
// hill that no road goes through stays empty. Where a road, tunnel, cave or gap does look in, its walls and roof are closed.
// Corners stay open to the eye: c.sight holds the tiles the driver looks through from the entry to the exit, and
// blockedGround and blockedObj include it. Bridges, piers and walls must keep out of it as well. Bare floor in there, where
// the road lies on the floor, is right and not a hole.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const C = { grey: 1, white: 2, sand: 3, black: 32, red: 33, orange: 34, yellow: 35, green: 36, teal: 37, navy: 38, purple: 39, brown: 40 };

  // What everything on a map is made of.
  const LOOKS = {
    timber: [
      { roofs: 'steep', wall: 2, frame: 40, stone: 1, stone2: 1, roof: 33, gable: 2, trim: 40, glass: 38, door: 32, cloth: 2, barn: 33 },
      { roofs: 'steep', wall: 2, frame: 40, stone: 1, stone2: 1, roof: 38, gable: 2, trim: 40, glass: 38, door: 40, cloth: 33, barn: 33 },
      { roofs: 'steep', wall: 3, frame: 40, stone: 1, stone2: 1, roof: 40, gable: 3, trim: 40, glass: 38, door: 32, cloth: 2, barn: 40 },
    ],
    alpine: [
      { roofs: 'steep', wall: 40, frame: 3, stone: 1, stone2: 1, roof: 2, gable: 40, trim: 3, glass: 35, door: 32, cloth: 33, barn: 40 },
      { roofs: 'steep', wall: 1, frame: 40, stone: 1, stone2: 1, roof: 2, gable: 40, trim: 40, glass: 35, door: 40, cloth: 38, barn: 33 },
    ],
    east: [
      { roofs: 'low', wall: 2, frame: 40, stone: 1, stone2: 1, roof: 32, gable: 2, trim: 33, glass: 35, door: 40, cloth: 2, gate: 33, gateC: 33, rail: 33 },
      { roofs: 'low', wall: 2, frame: 40, stone: 1, stone2: 1, roof: 37, gable: 2, trim: 40, glass: 35, door: 40, cloth: 33, gate: 33, gateC: 33, rail: 40 },
    ],
    castle: [
      { roofs: 'low', wall: 1, frame: 1, stone: 1, stone2: 1, roof: 38, gable: 1, trim: 40, glass: 32, door: 40, cloth: 33 },
      { roofs: 'low', wall: 1, frame: 1, stone: 1, stone2: 1, roof: 33, gable: 1, trim: 40, glass: 32, door: 40, cloth: 2 },
    ],
    marble: [{ roofs: 'low', wall: 2, frame: 2, stone: 2, stone2: 2, roof: 34, gable: 2, trim: 3, glass: 38, door: 40, cloth: 38 }],
    adobe: [
      { roofs: 'flat', wall: 3, frame: 3, stone: 3, stone2: 3, roof: 34, gable: 3, trim: 34, glass: 40, door: 37, cloth: 2 },
      { roofs: 'flat', wall: 2, frame: 3, stone: 3, stone2: 3, roof: 34, gable: 2, trim: 37, glass: 38, door: 37, cloth: 33 },
    ],
    sandstone: [{ roofs: 'low', wall: 3, frame: 34, stone: 3, stone2: 34, roof: 34, gable: 3, trim: 34, glass: 32, door: 40, cloth: 37 }],
    // Where nobody lives: only what a bridge is made of.
    wild: [{ roofs: 'steep', wall: 40, frame: 40, stone: 1, stone2: 1, roof: 40, gable: 40, trim: 40, glass: 38, door: 40, cloth: 2, bridges: ['trestle', 'arch', 'viaduct'] }],
    wildSand: [{ roofs: 'low', wall: 3, frame: 40, stone: 3, stone2: 3, roof: 34, gable: 3, trim: 40, glass: 38, door: 40, cloth: 2, bridges: ['trestle', 'arch', 'viaduct'] }],
  };

  // The scenes. kind: what the panel's Scene row picks between. land: how high the hills go and how much of them is cliff.
  // water: how big the lake is (tiles across), 0 none. herd: creatures that live together, the grown ones and their young,
  // beside the water; others: herds of their own further off; alone: one that hunts them or looks down from a rise. main: the one or two things the map is about;
  // town: what stands along the village's lane, in this order; far: single things further along the route. afloat: on the
  // water. trees: how much of the land is wooded. needs: what has to stand there for the name to be true (of each group between
  // commas one of the words): without it the map is told as another story or under another name (see plan and title).
  const STORIES = {
    meadow: [
      { name: 'Valley of the dinosaurs', needs: 'longneck horned plated hunter', way: ['forest', 'clearing', 'canyon'], kind: 'wild', look: 'wild', land: [11, 0.6], water: 30, herd: ['longneck'], alone: 'hunter', others: ['horned', 'plated'], trees: 0.5 },
      { name: 'The wild plains', needs: 'rhino', way: ['forest', 'clearing', 'heights'], kind: 'wild', look: 'wild', land: [8, 0.35], water: 26, herd: ['rhino'], trees: 0.4 },
      { name: 'A village by the lake', needs: 'village', way: ['shore', 'village', 'fields'], kind: 'town', look: 'timber', land: [7, 0.3], water: 38, main: ['church'], town: ['inn', 'house', 'house', 'well', 'house', 'house', 'manor'], far: ['windmill', 'barn'], afloat: ['boat'], trees: 0.42 },
      { name: 'Castle on the hill', needs: 'castle', way: ['forest', 'village', 'castle'], kind: 'old', look: 'castle', land: [10, 0.55], water: 24, main: ['castle'], town: ['house', 'house', 'well', 'house'], far: ['tower'], trees: 0.45, townLook: 'timber' },
      { name: 'A harbour', needs: 'village, ship boat', way: ['fields', 'quay', 'heights'], kind: 'town', look: 'timber', land: [6, 0.45], water: 56, main: ['lighthouse'], town: ['row', 'house', 'inn', 'house', 'house'], afloat: ['ship', 'boat'], trees: 0.35 },
    ],
    autumn: [
      { name: 'Harvest time', needs: 'village, windmill barn', way: ['forest', 'village', 'fields'], kind: 'town', look: 'timber', land: [7, 0.25], water: 22, main: ['windmill'], town: ['house', 'manor', 'market', 'house', 'house'], far: ['barn', 'barn'], herd: ['cow'], trees: 0.5 },
      { name: 'Temple in the maples', needs: 'pagoda', way: ['forest', 'village', 'heights'], kind: 'town', look: 'east', land: [10, 0.5], water: 26, main: ['pagoda'], town: ['house', 'house', 'house'], far: ['torii', 'tower'], afloat: ['boat'], trees: 0.55 },
      { name: 'The old kingdom', needs: 'castle', way: ['shore', 'ruins', 'castle'], kind: 'old', look: 'castle', land: [9, 0.55], water: 24, main: ['castle'], far: ['temple', 'tower'], ruin: true, trees: 0.55 },
      { name: 'The old wood', way: ['forest', 'clearing', 'heights'], kind: 'wild', look: 'wild', land: [9, 0.4], water: 24, trees: 0.62 },
      { name: 'Dinosaurs in the red forest', needs: 'horned longneck plated', way: ['forest', 'clearing', 'canyon'], kind: 'wild', look: 'wild', land: [11, 0.6], water: 28, herd: ['horned'], alone: 'hunter', others: ['longneck', 'plated'], trees: 0.5 },
    ],
    winter: [
      { name: 'Dinosaurs in the snow', needs: 'horned longneck plated', way: ['forest', 'clearing', 'canyon'], kind: 'wild', look: 'wild', land: [10, 0.5], water: 28, herd: ['horned'], others: ['plated'], trees: 0.35 },
      { name: 'Alpine village', needs: 'village', way: ['forest', 'village', 'heights'], kind: 'town', look: 'alpine', land: [12, 0.6], water: 22, main: ['church'], town: ['house', 'inn', 'house', 'well', 'house', 'house'], far: ['barn', 'tower'], trees: 0.5 },
      { name: 'The frozen fortress', needs: 'castle', way: ['shore', 'forest', 'castle'], kind: 'old', look: 'castle', land: [12, 0.7], water: 24, main: ['castle'], far: ['tower'], trees: 0.4 },
      { name: 'Northern harbour', needs: 'village, ship boat', way: ['forest', 'quay', 'heights'], kind: 'town', look: 'alpine', land: [9, 0.55], water: 54, main: ['lighthouse'], town: ['row', 'house', 'inn', 'house'], afloat: ['boat', 'boat'], trees: 0.4 },
    ],
    desert: [
      { name: 'Badlands', needs: 'horned plated sail', way: ['dunes', 'clearing', 'canyon'], kind: 'wild', look: 'wildSand', land: [13, 0.85], water: 18, herd: ['horned'], alone: 'sail', others: ['plated'], trees: 0.2 },
      { name: 'Oasis town', needs: 'village', way: ['dunes', 'oasis', 'canyon'], kind: 'town', look: 'adobe', land: [7, 0.5], water: 24, main: ['tower'], town: ['house', 'manor', 'market', 'house', 'house', 'house'], trees: 0.3 },
      { name: 'The lost city', needs: 'pyramid temple', way: ['dunes', 'canyon', 'ruins'], kind: 'old', look: 'sandstone', land: [9, 0.7], water: 18, main: ['pyramid'], far: ['temple', 'obelisk'], ruin: true, trees: 0.2 },
      { name: 'Savanna', needs: 'rhino', way: ['canyon', 'clearing', 'dunes'], kind: 'wild', look: 'wildSand', land: [7, 0.4], water: 26, herd: ['rhino'], trees: 0.22 },
    ],
  };
  // The areas a route leads through, one after the other (way in STORIES): how high the hills are there, how much of them is
  // cliff and how much of it is wooded, each times what the story says. home: people live there; wet: the lake is there;
  // rough: how uneven the ground is (1 when not told). label: what it is called.
  const AREAS = {
    forest: { hills: 0.9, cliffs: 0.7, trees: 1.6, label: 'The forest' },
    clearing: { hills: 0.65, cliffs: 0.5, trees: 0.45, wet: true, label: 'The clearing' },
    canyon: { hills: 1.35, cliffs: 1.6, trees: 0.6, label: 'The canyon' },
    heights: { hills: 1.4, cliffs: 1.1, trees: 0.8, label: 'The heights' },
    shore: { hills: 0.5, cliffs: 0.5, trees: 0.7, wet: true, label: 'The shore' },
    quay: { hills: 0.35, cliffs: 0.4, trees: 0.35, rough: 0.4, wet: true, home: true, label: 'The harbour' },
    village: { hills: 0.35, cliffs: 0.3, trees: 0.4, rough: 0.4, home: true, label: 'The village' },
    oasis: { hills: 0.3, cliffs: 0.3, trees: 1.3, rough: 0.3, wet: true, home: true, label: 'The oasis' },
    fields: { hills: 0.35, cliffs: 0.2, trees: 0.35, rough: 0.4, label: 'The fields' },
    castle: { hills: 1.3, cliffs: 1.3, trees: 0.7, label: 'The castle hill' },
    ruins: { hills: 0.8, cliffs: 0.8, trees: 1, label: 'The ruins' },
    dunes: { hills: 0.15, cliffs: 0.1, trees: 0.4, rough: 0.1, label: 'The dunes' },
  };
  // Where the story's things belong, the first of these areas that the route has.
  const BELONGS = {
    castle: ['castle', 'heights', 'canyon'], church: ['village', 'quay'], lighthouse: ['quay', 'shore'], windmill: ['fields', 'heights'], barn: ['fields', 'village'], pagoda: ['heights', 'castle'], pyramid: ['ruins', 'dunes'],
    tower: ['oasis', 'castle', 'heights', 'canyon'], temple: ['ruins', 'heights'], aqueduct: ['ruins', 'shore'], obelisk: ['ruins', 'dunes'], torii: ['forest', 'heights'],
  };
  // What a map is called that has something else than its story was about: by the first of these that stands there.
  const TITLES = [['castle', 'The castle'], ['pyramid', 'The old pyramid'], ['pagoda', 'The pagoda'], ['village', 'The village'], ['temple', 'The old temple'], ['lighthouse', 'The lighthouse'], ['church', 'The chapel'], ['windmill', 'The mill'], ['tower', 'The watchtower'], ['tree', 'The giant tree'], ['glacier', 'The glacier'], ['beast', 'Wild country'], ['rock', 'The great rock'], ['house', 'The lonely farm']],
    QUIET = { meadow: 'The green valley', autumn: 'The red forest', winter: 'The snowed-in pass', desert: 'The empty desert' };
  // The other colours of the ground: path under a village's lanes, patch where the land has another growth (leaves, bare
  // earth), shore at the water, soil the band under the grass at the top of a cliff (rock: none, a brown one is a stripe).
  const TONES = {
    meadow: { path: 3, patch: 35, shore: 3, soil: 1 },
    autumn: { path: 3, patch: 34, shore: 3, soil: 1 },
    winter: { path: 1, patch: 2, shore: 1, soil: 1 },
    desert: { path: 34, patch: 3, shore: 3, soil: 34 },
  };
  const KINDS = { any: 'Surprise me', wild: 'Creatures', town: 'Town', old: 'Old stones' };
  const BIG = new Set(['castle', 'pyramid']);
  const TALL = new Set(['castle', 'pyramid', 'pagoda', 'church', 'lighthouse', 'windmill', 'tower']); // landmarks: seen from all over the map
  const MANY = new Set(['barn', 'torii']); // what a long road may have more of: anything else stands once

  const HOMES = new Set(['house', 'row', 'inn', 'manor']);

  // A smooth random value 0..1 over the map, changing over about scale tiles.
  function noise(r, scale) {
    const ox = r() * 999,
      oz = r() * 999,
      salt = (r() * 4294967296) | 0;
    const h = (i, j) => {
      let v = Math.imul((Math.imul(i, 374761393) + Math.imul(j, 668265263)) ^ salt, 1274126177);
      v = Math.imul(v ^ (v >>> 13), 1274126177);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
    };
    const ease = (t) => t * t * (3 - 2 * t);
    return (x, z) => {
      const fx = x / scale + ox,
        fz = z / scale + oz,
        i = Math.floor(fx),
        j = Math.floor(fz),
        u = ease(fx - i),
        w = ease(fz - j);
      return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w;
    };
  }
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

  const MOST_PARTS = 45000; // the most a map may have: beyond that the editor and slow computers suffer

  // How finely a map is worked out (c.precision 0 to 3, the panel's Precision row): the same place at every level, carried
  // out with more or less care. What a level leaves out it leaves out whole.
  // small: the script's smaller things stand too; edge: how far from the road the land reaches
  // at most; finish: walls and shores get their finish; woods, deep: the share of the trees, and how far from the road they
  // stand at most; beside, stones: the share of what stands beside the road, of fallen rocks, reeds and tall grass; sky: times
  // the things of a place in the sky; folds: small folds in open ground, in layers; homes: more houses out in the land, one for
  // so many tiles of the drive; least: what a stone of a rock face must add to it to be laid, the smaller the finer the rock
  // (5 without); most: the parts the map may have, see narrower; under: what fills the ground between road and woods, pieces for each tile of the drive; stonework:
  // the stones, ledges and edges that walls and gates get, as a share of the land's parts (see crags in tm_autodeco_blend.js).
  const FINE = [
    { small: false, edge: 17, finish: false, woods: 0.5, deep: 24, beside: 0.35, stones: 0, sky: 0.55, least: 9, most: 15000 },
    { small: true, edge: 30, finish: true, woods: 0.8, deep: 40, beside: 0.7, stones: 0.5, sky: 0.75, least: 6.5, most: 25000 },
    { small: true, edge: 99, finish: true, woods: 1, deep: 99, beside: 1, stones: 1, sky: 1, most: MOST_PARTS },
    { small: true, edge: 99, finish: true, woods: 1, deep: 99, beside: 1, stones: 1, sky: 1.25, least: 3.6, most: MOST_PARTS, folds: 0.9, homes: 90, under: 20, stonework: 1.1 },
  ];

  // The smooth ground of the map at hand (tm_autodeco_smooth.js), or null: settle asks what is hidden inside it.
  let ground0 = null;
  // c: what tm_autodeco.js knows of the track (see its decorate). Gives {bridged(column), terrain(), scene(), story}.
  // A map is about something. Where the thing a story is named after finds no place on this track, the next story is tried.
  function plan(c) {
    ground0 = null;
    const tried = [];
    for (;;) {
      const land = attempt(c, tried);
      if (!land.lost || !c.out) return land;
      tried.push(land.lost);
      // Only its bridges are there so far.
      (c.out.length = 0), (c.placed.length = 0), c.taken.clear();
    }
  }
  function attempt(c, tried) {
    const { T, S, L, theme, themeName, amount, K, K2, turnPart, move, tiles, worldTiles, taken, roadDist, roadLayerNear, grid, blockedGround, blockedObj, sight, driven, corridor, flown, groundTop, slopeTop, placed, o, one, ISLAND: EARTH, WATER, area, stock } = c,
      B = root.TM.autodecoBuilds,
      shape = B.shapes(),
      rolls = c.terrain == 'smooth' && root.TM.autodecoSmooth, // the land is laid by tm_autodeco_smooth.js
      added = [], // all that is added here, in case tm_autodeco.js does not hand over its own list (c.out)
      fine = FINE[clamp(Math.round(c.precision ?? 2), 0, 3)];
    // The dice. What only some levels of precision do has dice of its own (extra), so that the rest comes out the same.
    let dice = c.r;
    const r = () => dice();
    (r.int = (a, b) => dice.int(a, b)), (r.pick = (list) => dice.pick(list)), (r.chance = (p) => dice.chance(p));
    const extra = (salt, does) => {
      const before = dice;
      dice = root.TM.autodeco.engine.rng((seed0 ^ Math.imul(salt, 0x9e3779b1)) >>> 0);
      try {
        return does();
      } finally {
        dice = before;
      }
    };
    const add = (ps) => {
      for (const p of ps) added.push(p);
      c.add(ps);
    };
    const { x0: GX, z0: GZ, w: GW, h: GH } = grid,
      N = GW * GH,
      at = (x, z) => (x < GX || z < GZ || x >= GX + GW || z >= GZ + GH ? -1 : (z - GZ) * GW + x - GX);
    // The engine lays earth under road up to layer EARTH. Where the route goes higher the land goes with it, as a mountain:
    // nearly all the road stands on ground then, and what little is higher still keeps the engine's floating ground.
    const ISLAND0 = (() => {
      if (T.roadCols.size > 55000) return EARTH; // too much road for that: a mountain under it would take over 60000 parts
      const lows = [...T.roadCols.values()].map((q) => q[0]).sort((a, b) => a - b),
        most = lows[Math.floor((lows.length - 1) * 0.97)];
      return Math.max(EARTH, lows[lows.length - 1] <= 110 ? lows[lows.length - 1] : Math.min(110, most));
    })();
    // A mountain is for a route that climbs it. One that never comes near the floor, or that is too high for a mountain, is
    // a place in the sky (tm_autodeco_sky.js), and the land only takes care of road lower down.
    const aloft = (() => {
      const ys = S.map((p) => p.y).sort((a, b) => a - b),
        over = (h) => ys.filter((y) => y > h).length > S.length * 0.5;
      if (root.TM.autodecoBlend?.mountain(T, S)) return false; // BLEND
      return S.length >= 12 && over(EARTH) && (ys[Math.floor(ys.length * 0.03)] >= 30 || over(ISLAND0));
    })();
    const ISLAND = aloft ? EARTH : ISLAND0;
    const raised = new Set(); // columns whose road is over EARTH: all the ground there is the land's own
    for (const [k, q] of T.roadCols) if (q[1] > EARTH && q[0] <= ISLAND) raised.add(k);
    // Road far from the way driven is no road but a sign, a name written in the sky: up there it gets no ground.
    const onWay = new Set(),
      far16 = (x, y, z) => K(Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16));
    for (const p of S) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let e = -2; e <= 2; e++) onWay.add(far16(p.x + 16 * a, p.y + 16 * b, p.z + 16 * e));
    const stray = new Set();
    for (const [k, q] of T.roadCols) if (q[0] > EARTH && !onWay.has(far16(Math.floor(k / 8192) - 4096, q[0], (k % 8192) - 4096))) stray.add(k);
    // What the engine has laid under signs over other road all the same.
    function noSigns() {
      const up = (y) => y > EARTH + 8;
      for (const [k, y] of groundTop) if (up(y) && !onWay.has(far16(Math.floor(k / 8192) - 4096, y, (k % 8192) - 4096))) groundTop.delete(k);
      if (!c.out) return;
      const keep = c.out.filter((p) => !up(p.y) || onWay.has(far16(p.x, p.y, p.z)));
      if (keep.length < c.out.length) keep.forEach((p, i) => (c.out[i] = p)), (c.out.length = keep.length);
    }
    // Where road crosses over road the engine's earth under the upper one hangs in the air, a cube with wings over the lower
    // one's drivers. It goes: the upper road spans the gap by itself. What rests on the ground beside the gap stays.
    function noCubes() {
      if (!c.out || aloft) return;
      const BLOCK = root.TM_AUTODECO.stock.Block,
        many = new (root.TM.autodecoKeys?.KeyMap ?? Map)();
      for (const p of c.out)
        for (const [x, y, z] of worldTiles(p)) {
          const k = K(x, y, z);
          many.set(k, (many.get(k) ?? 0) + 1);
        }
      const solid = (x, y, z) => many.get(K(x, y, z)) > 0 || T.occ.has(K(x, y, z)),
        gone = new Set();
      for (const p of c.out.filter((q) => q.id == BLOCK && !q.axis && q.y > 2).sort((a, b) => a.y - b.y)) {
        const ts = worldTiles(p);
        if (ts.some(([x, y, z]) => bridgeCols.has(K2(x, z)))) continue;
        if (ts.filter(([x, y, z]) => ![1, 2, 3].some((d) => solid(x, y - d, z))).length < (ts.some(([x, y, z]) => T.road.has(K(x, y + 1, z)) || T.road.has(K(x, y, z))) ? 11 : 7)) continue;
        gone.add(p);
        for (const [x, y, z] of ts) {
          const k = K(x, y, z),
            left = many.get(k) - 1;
          many.set(k, left);
          if (!left) c.taken.delete(k);
          if (T.roadCols.has(K2(x, z)) || groundTop.get(K2(x, z)) != y + 1) continue;
          let h = y;
          while (h > 0 && !(many.get(K(x, h - 1, z)) > 0)) h--;
          h ? groundTop.set(K2(x, z), h) : groundTop.delete(K2(x, z));
        }
      }
      const keep = c.out.filter((p) => !gone.has(p));
      keep.forEach((p, i) => (c.out[i] = p)), (c.out.length = keep.length);
    }
    // Decorating an area: what is built as one thing stands wholly inside it.
    const within = (x0, z0, x1, z1) => !area || (x0 > area.x0 && z0 > area.z0 && x1 <= area.x1 && z1 <= area.z1);
    const inside = (x, z) => !area || (x >= area.x0 && x <= area.x1 && z >= area.z0 && z <= area.z1);
    const unK2 = (k) => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096];

    // The tiles a stock block really reaches into (thin beams in both they stand between).
    const cellsOf = (p) => {
      const s = shape(p);
      if (!s) return worldTiles(p);
      const out = [];
      for (let x = Math.floor(s.lo[0] + 0.05); x < s.hi[0] - 0.05; x++) for (let y = Math.floor(s.lo[1] + 0.05); y < s.hi[1] - 0.05; y++) for (let z = Math.floor(s.lo[2] + 0.05); z < s.hi[2] - 0.05; z++) out.push([x + p.x, y + p.y, z + p.z]);
      return out;
    };

    // ---- the scene ----
    // How far the planning is, in plain words. How many things will fit is not known before: each one goes a part of the way
    // that is left.
    // (A second story goes on from where the first one had got to.)
    const planned = (what) => c.progress?.((tried.share = (tried.share ?? 0) * 0.93 + 0.0679), 'Planning the place: ' + what);
    // Kept from an earlier map (c.keep, see groups): each piece's things as they were noted then, or the whole piece as one.
    const kept0 = (c.keep ?? []).filter((g) => g.parts?.length).map((g) => {
      const b = g.box,
        list = Array.isArray(g.ground?.things) && g.ground.things.length ? g.ground.things : [{ name: g.kind, x: (b.x0 + b.x1 + 1) >> 1, z: (b.z0 + b.z1 + 1) >> 1, k: 0, h: b.y0, rects: [[b.x0, b.z0, b.x1 + 1, b.z1 + 1]] }];
      return { ...g, things: list, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
    });
    const keptNames = new Set(kept0.flatMap((g) => [g.kind, ...g.things.map((t) => t.name)]));
    const all = STORIES[themeName] ?? STORIES.meadow,
      slots = (s) => [...(s.main ?? []), ...(s.town ?? []), ...(s.far ?? []), ...(s.herd ?? []), ...(s.others ?? []), s.alone],
      // The new story has to have a place for what stays: the ones that share most with it.
      // (and houses of the same tradition, or a windmill would stand beside a village of the east)
      ofKept = kept0.find((g) => g.kind == 'village')?.ground?.look,
      share0 = (s) => [...keptNames].filter((k) => slots(s).includes(k)).length + (keptNames.has('village') && s.town ? 3 + ((s.townLook ?? s.look) == ofKept ? 9 : 0) : 0),
      best0 = kept0.length ? Math.max(...all.map(share0)) : 0,
      // Animals come only when asked for, in words or by the scene Creatures: else their stories are told as land where nobody lives.
      // (Words that say nothing of animals do not ask for any.)
      beasts = c.scene == 'wild' || ['animals', 'dinosaurs', ...Object.keys(root.TM.autodecoBuilds.BEASTS)].some((k) => c.wish?.want?.has(k)),
      calm = (s) => (beasts ? s : { ...s, herd: [], others: [], alone: null, ...(s.kind == 'wild' ? { calm: true, needs: '' } : {}) }),
      stories = (best0 ? all.filter((s) => share0(s) == best0) : all).map(calm),
      asked = stories.filter((s) => !c.scene || c.scene == 'any' || (s.kind == c.scene && (c.scene != 'wild' || s.herd))), // (that is the panel's Creatures)
      fresh = asked.filter((s) => !tried.includes(s.name));
    // What the player asked for in words (tm_autodeco_prompt.js) picks and changes the scene; the seed does the rest.
    // The script of the whole drive (tm_autodeco_director.js): it picks the story whose main thing has a place the road looks at,
    // and says where landmark, gates and skyline stand, what the road's own big pieces are and how high the land is at each side.
    const pool = c.wish ? [root.TM.autodecoPrompt.compose(c.wish, stories, themeName, c.scene, r)].map((s) => c.rules?.story(s) ?? s) : fresh.length ? fresh : asked.length ? asked : stories,
      drawn0 = r.pick(pool),
      seed0 = (r() * 4294967296) >>> 0,
      Stage = root.TM.autodecoStage,
      script = root.TM.autodecoDirector && Stage && !aloft && S.length >= 24 ? root.TM.autodecoDirector.plan({ S, L, T, K, sight, driven, themeName, stories: pool, looks: LOOKS, wish: !!c.wish, seed: seed0, stock: !!stock, amount, limit: MOST_PARTS, aloft: false }) : null;
    if (script && c.rules) script.orders = c.rules.orders(script.orders, S); // (nothing that was refused, see tm_autodeco_rules.js)
    const story = { ...(script?.story ?? drawn0) },
      SOILS = c.rules?.tones(TONES[themeName]) ?? TONES[themeName],
      PEAK = ISLAND + 10 + (c.rules?.peak ?? 0); // no land is higher
    const told = story.name;
    if (kept0.length) {
      // What is kept is not built a second time.
      for (const k of ['main', 'far', 'herd', 'others']) story[k] = (story[k] ?? []).filter((n) => !keptNames.has(n));
      if (keptNames.has('village')) (story.keptTown = true), (story.town = []);
      if (keptNames.has(story.alone)) story.alone = null;
    }
    const F = root.TM.autodecoFacade,
      design = root.TM.autodecoDesign,
      from0 = kept0.find((g) => g.ground?.look)?.ground, // new houses go with the kept ones
      row = (name) => (from0?.look == name ? LOOKS[name][from0.row] : null) ?? (script?.look == name && script.colour ? LOOKS[name][script.colour.row] : null) ?? r.pick(LOOKS[name]);
    const look = { theme: themeName, ruin: story.ruin, ...row(story.look), ...story.paint },
      townLook = story.townLook ? { ...look, ...row(story.townLook), ...story.paint } : look;
    if (story.bridges) look.bridges = townLook.bridges = story.bridges;
    look.stock = townLook.stock = !!stock;
    // Few colours: one roof colour for the whole map and two kinds of wall, in the schemes of the look's own tradition.
    const roofC = story.paint?.roof ?? from0?.roof ?? r.pick(F.SCHEMES[F.lookName(townLook)])[3],
      roofOf = (lk) => (F.lookName(lk) == 'alpine' ? 2 : roofC);
    for (const lk of [look, townLook]) if (!lk.wild && lk.roof != null) lk.roof = roofOf(lk);
    const schemes = new Map();
    const palette = (lk) => {
      if (!schemes.has(lk)) {
        const list = F.SCHEMES[F.lookName(lk)],
          roof = F.lookName(lk) == 'alpine' ? 2 : roofC,
          walls = [...new Set(list.map((q) => q[0]))].filter((w) => F.far(w, roof) >= 12).sort((a, b) => F.LIGHT[b] - F.LIGHT[a]),
          // (A castle is of the land's own stone.)
          two = story.paint?.wall ? [story.paint.wall] : ['castle', 'marble', 'sandstone'].includes(F.lookName(lk)) ? [lk.wall] : walls.length > 2 ? [walls[0], r.pick(walls.slice(1))] : walls;
        const fit = list.filter((q) => two.includes(q[0]));
        schemes.set(lk, (fit.length ? fit : list).map((q) => q.map((v, i) => (i == 3 ? roof : i == 0 && c.rules && story.paint?.wall ? story.paint.wall : v))));
      }
      return schemes.get(lk);
    };
    // One colour of leaves for the whole map, not the ground's.
    const leafC = !story.leaf && script?.colour && (themeName == 'meadow' || themeName == 'autumn') ? script.colour.wood.color : null;
    const note = (name, x, z, why) => placed.push({ name, x: Math.round(x), z: Math.round(z), why });

    // Words the text box did not know, but that the land has an answer for (a tunnel, a street): told as heard once built.
    const answered = (word) => {
      const said = c.wish?.missed ?? [],
        i = said.findIndex((w) => word.test(w));
      if (i >= 0) c.wish.heard.push(...said.splice(i, 1));
    };

    const keptTiles = new Set();
    for (const g of kept0) for (const p of g.parts) for (const t of worldTiles(p)) keptTiles.add(K(...t));

    // ==== bridges ====================================================================================================
    const bridgeCols = new Set(), // columns a bridge carries: no earth under the road there
      rivers = []; // {x, z, ax, az, half}: water across under each bridge
    const roadSet = new Set(T.roadTiles.map((t) => K(...t)));
    // From where to where the road reaches at (x, z) on layer y, across the axis l it runs along.
    const across = (x, z, y, l) => {
      let a = 0,
        b = 0;
      const has = (d) => roadSet.has(l == 'x' ? K(x, y, z + d) : K(x + d, y, z));
      while (a > -14 && has(a - 1)) a--;
      while (b < 14 && has(b + 1)) b++;
      const v = l == 'x' ? z : x;
      return [v + a, v + b];
    };
    const hits = (ps, blocked) => ps.some((p) => cellsOf(p).some(([x, y, z]) => y < 0 || blocked(K(x, y, z))));
    function bridges() {
      const found = [];
      const low = (x, z) => T.roadCols.get(K2(x, z));
      // Stretches: the same layer, along one axis, about the same width, and nothing else beside or under them.
      const stop = (k) => T.occ.has(k) || driven.has(k) || corridor.has(k) || flown.has(k) || sight.has(k);
      const open = (l, v, s0, s1, y) => {
        for (let a = s0 - 3; a <= s1 + 3; a++)
          for (let h = 0; h < y + 3; h++) {
            if (h >= y - 1 && a >= s0 - 1 && a <= s1 + 1) continue;
            if (stop(l == 'x' ? K(v, h, a) : K(a, h, v))) return false;
          }
        return true;
      };
      let cur = null;
      const close = () => {
        if (cur) {
          let a = null;
          for (let v = cur.a; v <= cur.b + 1; v++) {
            if (v <= cur.b && open(cur.l, v, cur.s0, cur.s1, cur.y)) a ??= v;
            else {
              if (a != null && v - a >= 14) found.push({ ...cur, a, b: v - 1 });
              a = null;
            }
          }
        }
        cur = null;
      };
      for (const p of S) {
        const x = Math.floor(p.x),
          z = Math.floor(p.z),
          q = low(x, z),
          l = Math.abs(p.hx) > 0.96 ? 'x' : Math.abs(p.hz) > 0.96 ? 'z' : null;
        if (!q || p.air || !l || q[0] != q[1] || q[0] < 3 || q[0] > 24) {
          close();
          continue;
        }
        const y = q[0],
          [s0, s1] = across(x, z, y, l),
          v = l == 'x' ? x : z;
        if (cur && (cur.l != l || cur.y != y || Math.max(cur.s1, s1) - Math.min(cur.s0, s0) > s1 - s0)) close();
        cur ??= { l, y, s0, s1, w: s1 - s0, a: v, b: v };
        (cur.a = Math.min(cur.a, v)), (cur.b = Math.max(cur.b, v)), (cur.s0 = Math.min(cur.s0, s0)), (cur.s1 = Math.max(cur.s1, s1));
      }
      close();
      // The best first: long and high over the floor, with a little chance in it.
      const rate = (f) => Math.min(60, f.b - f.a) * 0.6 + Math.min(16, f.y) * 1.5 + r() * 10;
      const want = Math.max(1, Math.round((S.length / 170) * Math.min(1.4, amount)) + (r() < 0.5 ? 1 : 0)) * (story.span ?? 1);
      const list = found.map((f) => [rate(f), f]).sort((a, b) => b[0] - a[0]).map((q) => q[1]);
      const made = [];
      for (const f of list) {
        if (made.length >= want) break;
        const room = f.b - f.a + 1;
        for (let t = 0; t < 10; t++) {
          const len = Math.min(room - 2, [room - 2, room - 2, 44, 44, 36, 36, 28, 24, 20, 16][t] + r.int(0, 6)),
            w = f.s1 - f.s0 + 1;
          if (len < 14 || w > 20) break;
          const a = f.a + 1 + Math.floor((room - 2 - len) * (0.3 + r() * 0.4)),
            mx = f.l == 'x' ? a + len / 2 : (f.s0 + f.s1 + 1) / 2,
            mz = f.l == 'x' ? (f.s0 + f.s1 + 1) / 2 : a + len / 2;
          if (made.some((q) => Math.hypot(q[0] - mx, q[1] - mz) < 44)) continue;
          const b = B.bridge(r, look, { len, w, h: f.y });
          if (!b || b.loose > 3) continue;
          const ps = f.l == 'z' ? move(b.parts, f.s0, 0, a) : move(b.parts.map((p) => turnPart(p, 1)), a, 0, f.s1 + 1);
          if (!(f.l == 'x' ? within(a - 1, f.s0 - 6, a + len + 1, f.s1 + 7) : within(f.s0 - 6, a - 1, f.s1 + 7, a + len + 1))) continue;
          if (hits(ps, (k) => T.occ.has(k) || driven.has(k) || corridor.has(k) || flown.has(k) || sight.has(k) || keptTiles.has(k))) continue;
          add(ps);
          made.push([mx, mz]);
          for (const p of ps) for (const [x, , z] of cellsOf(p)) bridgeCols.add(K2(x, z));
          for (let i = a; i < a + len; i++) for (let j = f.s0 - 2; j <= f.s1 + 2; j++) bridgeCols.add(f.l == 'x' ? K2(i, j) : K2(j, i));
          rivers.push({ x: mx, z: mz, ax: f.l == 'x' ? 0 : 1, az: f.l == 'x' ? 1 : 0, half: Math.max(4, Math.min(12, len * 0.27)) });
          note('Bridge: ' + b.kind, mx, mz, `a bridge ${len} tiles long carries the straight over the river`);
          break;
        }
      }
    }

    // ==== where things go ============================================================================================
    const HF = new Float32Array(N), // the ground's height, before it is cut into layers
      ceil = new Int16Array(N).fill(-1), // the first layer in a column the ground may not enter
      wet = new Uint8Array(N), // water
      kept = new Uint8Array(N), // taken by a site: 1 level ground with something on it, 2 a kept creature's, 3 only kept free of houses and woods, 4 level ground for a herd
      pads = []; // level ground, {x0, z0, x1, z1, h}
    // Road on its side or upside down is driven on from the way it faces: the tiles there, three deep.
    const faces = new Set(),
      front = new Map(), // columns up to nine tiles in front of it, with the wall's lowest layer: no hill comes that close to a wall that is driven on
      turned = new Set(); // columns whose lowest road is such a piece
    {
      const UP = [null, [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]],
        seen = new Set(),
        stand = (x, y, z) => front.set(K2(x, z), Math.min(y, front.get(K2(x, z)) ?? y));
      for (const i of T.road.values()) {
        const p = T.parts[i];
        if (seen.has(i)) continue;
        seen.add(i);
        // (A wall piece that stands upright faces the way its own turn says.)
        if (!p.axis && !(p.rot % 1) && p.id == root.TM_AUTODECO.stock.WallTrackMiddle) {
          const [nx, nz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][p.rot || 0];
          for (const [x, y, z] of worldTiles(p)) for (let d = 1; d <= 9 && !T.occ.has(K(x + nx * d, y, z + nz * d)); d++) stand(x + nx * d, y, z + nz * d);
        }
        const n = UP[p.axis || 0];
        if (!n) continue;
        for (const [x, y, z] of worldTiles(p)) {
          if (T.roadCols.get(K2(x, z))?.[0] == y) turned.add(K2(x, z));
          for (let d = 1; d <= 3; d++) faces.add(K(x + n[0] * d, y + n[1] * d, z + n[2] * d));
          if (!n[1]) for (let d = 1; d <= 9 && !T.occ.has(K(x + n[0] * d, y, z + n[2] * d)); d++) stand(x + n[0] * d, y, z + n[2] * d);
        }
      }
    }
    // How high the ground may get between two roads close to each other: a gap of up to four tiles between high walls
    // (a piece left out of a tube) is flown through and stays as low as the road, and a strip up to nine tiles wide
    // stays within a layer of the higher road, or it would stand there like a post.
    const roadAt = new Array(N).fill(null); // T.roadCols by column (all road is well inside the grid)
    for (const [k, c] of T.roadCols) roadAt[at(Math.floor(k / 8192) - 4096, (k % 8192) - 4096)] = c;
    const gapAt = (x, z) => {
      const own = T.roadCols.get(K2(x, z))?.[0] ?? 1e9;
      let most = 1e9;
      for (const along of [true, false]) {
        for (const high of [true, false]) {
          if (!high && own < 1e9) continue;
          const reach = high ? 4 : 9;
          let a = null,
            b = null,
            da = 0,
            db = 0;
          for (let d = 1; d <= reach && !a; d++) {
            const c = roadAt[along ? at(x + d, z) : at(x, z + d)];
            if (c && (!high || c[1] - c[0] >= 4)) (a = c), (da = d);
          }
          for (let d = 1; a && d <= reach && !b; d++) {
            const c = roadAt[along ? at(x - d, z) : at(x, z - d)];
            if (c && (!high || c[1] - c[0] >= 4)) (b = c), (db = d);
          }
          if (a && b && da + db <= (high ? 5 : 10)) most = Math.min(most, Math.max(a[0], b[0]) + (high ? 0 : 1));
        }
      }
      return most + 3 < own ? most : 1e9;
    };
    // The curled top of a wall that hangs over the way: nothing holds it up from below, cars drive there. Told from a deck
    // by the wall's lower part close by, in the direction it hangs from.
    const CURL = new Set(Object.entries(root.TM_AUTODECO.stock).filter(([n]) => /^WallTrack(Top|Ceiling)/.test(n)).map((e) => e[1]));
    const curls = new Set();
    for (const p of T.parts) if (CURL.has(p.id) && !p.axis) for (const [x, y, z] of worldTiles(p)) if (T.roadCols.get(K2(x, z))?.[0] == y) curls.add(K2(x, z));
    const overDrive = (k) => {
      if (!curls.has(k)) return false;
      const [x, z] = unK2(k),
        y = T.roadCols.get(k)[0];
      return y >= 4 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => [1, 2, 3, 4].some((d) => T.roadCols.get(K2(x + dx * d, z + dz * d))?.[0] <= y - 3));
    };
    // In front of a wall the ground stays within a layer of the lowest road near by, where cars get on and off it.
    const frontTop = (x, z) => {
      const own = T.roadCols.get(K2(x, z))?.[0] ?? 1e9;
      let low = 1e9;
      const wall = front.get(K2(x, z)) - 10; // (road far below the wall is another part of the mountain)
      for (let i = -20; i <= 20; i += 2)
        for (let j = -20; j <= 20; j += 2) {
          const y = T.roadCols.get(K2(x + i, z + j))?.[0] ?? 1e9;
          if (y >= wall) low = Math.min(low, y);
        }
      return low + 3 < own ? low + 1 : 1e9;
    };
    // Columns with anything in them that the ground has to keep out of: the others need no looking at.
    const busy = new Uint8Array(N);
    for (const set of [T.occ, driven, corridor, sight, faces])
      for (const k of set.keys()) {
        const q = at(Math.floor(k / 67108864) - 4096, (Math.floor(k / 8192) % 8192) - 4096);
        if (q >= 0) busy[q] = 1;
      }
    for (const p of S)
      for (let a = -4; a <= 4; a++)
        for (let b = -4; b <= 4; b++) {
          const q = at(Math.floor(p.x) + a, Math.floor(p.z) + b);
          if (q >= 0) busy[q] = 1;
        }
    // The road seated in its land (tm_autodeco_blend.js). // BLEND
    // (Never lower than medium: its last pass is the one that keeps two colours out of one plane.)
    const blend = root.TM.autodecoBlend?.make({ T, S, K, K2, unK2, worldTiles, turnPart, GX, GZ, GW, GH, driven, corridor: c.corridor, precision: Math.max(1, c.precision ?? 2), steeper: c.rules?.form == 'mountains' || c.rules?.cone ? 2 : 0, sight, flown, faces, front, ISLAND, dist: grid.dist, near: grid.near, inside, area, turns: L.turns, o, smooth: !!rolls, noise: (x, z) => NN.wide(x, z) }) ?? null; // BLEND
    const ceilOf = (i, x, z) => {
      if (ceil[i] >= 0) return ceil[i];
      if (!inside(x, z)) return (ceil[i] = 0);
      const most = Math.min(PEAK, gapAt(x, z), front.has(K2(x, z)) ? frontTop(x, z) : 1e9);
      let y = 0;
      if (busy[i]) while (y < most && !blockedGround(K(x, y, z)) && !faces.has(K(x, y, z))) y++;
      else y = most;
      return (ceil[i] = blend ? blend.ceilOf(i, y, groundTop.get(K2(x, z)) ?? 0) : y); // BLEND
    };
    const NN = { hill: noise(r, 42), small: noise(r, 17), edge: noise(r, 21), side: noise(r, 52), cliff: noise(r, 40), wide: noise(r, 27), rag: noise(r, 8), wood: noise(r, 26), wood2: noise(r, 9), crest: noise(r, 14), bit: noise(r, 4) };
    const smoothNear = new Float32Array(N),
      low0 = Float32Array.from(grid.near, (y) => (y > ISLAND ? 1 : y)); // the road's height nearest to each column
    // The mean of a map of columns over 11 of them along one axis: lines of len columns, step apart, next from line to line.
    const blur = (src, step, lines, len, next) => {
      const out = new Float32Array(N),
        R = 5;
      for (let l = 0; l < lines; l++) {
        let sum = 0;
        const s = l * next;
        for (let i = -R; i <= R; i++) sum += src[s + clamp(i, 0, len - 1) * step];
        for (let i = 0; i < len; i++) {
          out[s + i * step] = sum / (2 * R + 1);
          sum += src[s + Math.min(len - 1, i + R + 1) * step] - src[s + Math.max(0, i - R) * step];
        }
      }
      return out;
    };
    // How far each column is from road the land reaches up to (grid.dist counts road high in the air too).
    const low = new Float32Array(N).fill(1e9);
    for (const [k, q] of T.roadCols) if (q[0] <= ISLAND) low[at(...unK2(k))] = 0;
    spread(low);
    // Distances from the columns at 0 to all others.
    function spread(d) {
      const step = (q, e, w) => {
        if (d[e] + w < d[q]) d[q] = d[e] + w;
      };
      for (let q = GW + 1; q < N - GW - 1; q++) step(q, q - 1, 1), step(q, q - GW, 1), step(q, q - GW - 1, 1.414), step(q, q - GW + 1, 1.414);
      for (let q = N - GW - 2; q > GW; q--) step(q, q + 1, 1), step(q, q + GW, 1), step(q, q + GW + 1, 1.414), step(q, q + GW - 1, 1.414);
    }

    // ---- the journey ----
    // The route is divided into the areas of its story (way), one after the other: a cut comes where a corner begins or ends
    // or at a jump, and of the story's order and its reverse the one is taken that the road is made for (level road with room
    // beside it for a village, the high end for the castle). Short routes have fewer areas, the most important ones.
    const areas = [], // {name, i0, i1, ...AREAS}
      of = new Int32Array(N).fill(-1), // the sample of the route each column is nearest to
      own = {}; // hills, cliffs, trees of the area each column belongs to, running into each other at its edges
    const areaAt = (i) => areas.find((a) => i >= a.i0 && i <= a.i1);
    const areaOf = (kind) => (BELONGS[kind] ?? []).map((n) => areas.find((a) => a.name == n)).find(Boolean) ?? null;
    function journey() {
      const n = S.length;
      let way = [...(story.way ?? ['forest', 'clearing', 'heights'])];
      // Words can bring people, a castle or a lake into a scene without them.
      if ((story.town?.length || story.keptTown) && !way.some((k) => AREAS[k].home)) way[1] = 'village';
      for (const kind of story.main ?? []) if (BELONGS[kind] && !way.some((k) => BELONGS[kind].includes(k))) way[AREAS[way[2]]?.home ? 0 : 2] = BELONGS[kind][0];
      const worth = (k) => (AREAS[k].home ? 3 : 0) + ((story.main ?? []).some((m) => BELONGS[m]?.[0] == k) ? 2.5 : 0) + (AREAS[k].wet && story.water ? 1 : 0);
      const count = n < 90 ? 1 : n < 230 ? 2 : 3;
      while (way.length > count) {
        const least = Math.min(...way.map(worth));
        way.splice(way.findIndex((k) => worth(k) == least), 1);
      }
      const edges = L.turns.flatMap((t) => [t.i0, t.i1]);
      S.forEach((p, i) => i && p.air != S[i - 1].air && edges.push(i));
      const cuts = [0];
      for (let i = 1; i < way.length; i++) {
        const at0 = Math.round((n * (i + (r() - 0.5) * 0.3)) / way.length),
          near = edges.filter((e) => Math.abs(e - at0) < n * 0.09);
        cuts.push(near.length ? near.reduce((b, e) => (Math.abs(e - at0) < Math.abs(b - at0) ? e : b)) : at0);
      }
      cuts.push(n);
      // How well the road of a stretch suits an area.
      const suits = (k, i0, i1) => {
        let near = 0,
          far = 0,
          up = 0,
          steep = 0,
          m = 0;
        for (let i = i0; i < i1; i += 4, m++) {
          const p = S[i];
          up += p.y;
          steep += p.air ? 1 : Math.min(1, Math.abs((S[Math.min(n - 1, i + 4)].y - p.y) / 4) * 2);
          for (const g of [1, -1]) {
            const dist = (q) => grid.dist[at(Math.floor(p.x - p.hz * g * q), Math.floor(p.z + p.hx * g * q))] ?? 0;
            near += dist(14) > 9 ? 0.5 : 0;
            far += dist(26) > 18 ? 0.5 : 0;
          }
        }
        (near /= m || 1), (far /= m || 1), (steep /= m || 1), (up = Math.min(1, up / (m || 1) / 12));
        const q = AREAS[k];
        let v = q.home ? 2 * near - 2 * steep : ['castle', 'heights', 'canyon', 'ruins'].includes(k) ? up + far : 0;
        if (q.wet) v += far - 0.6 * up;
        for (const g of kept0) if (g.kind == 'village' ? q.home : BELONGS[g.kind]?.includes(k)) v += S.slice(i0, i1).some((p) => Math.hypot(p.x - g.x, p.z - g.z) < 30) ? 9 : 0;
        return v;
      };
      const rate = (list) => list.reduce((v, k, i) => v + suits(k, cuts[i], cuts[i + 1]), 0) + r() * 0.8,
        back = [...way].reverse();
      if (rate(back) > rate(way)) way = back;
      // The script has areas of its own, which its gates and hills go with. (A village that is wanted has to have its place in them.)
      const told2 = script?.areas ?? [];
      if (told2.length && !story.keptTown && told2.every((a) => AREAS[a.place]) && (!story.town?.length || told2.some((a) => AREAS[a.place].home)))
        told2.forEach((a, i) => areas.push({ name: a.place, i0: i ? a.i0 : 0, i1: i + 1 < told2.length ? told2[i + 1].i0 - 1 : n - 1, ...AREAS[a.place] }));
      else way.forEach((name, i) => areas.push({ name, i0: cuts[i], i1: cuts[i + 1] - 1, ...AREAS[name] }));

      const d = new Float32Array(N).fill(1e9);
      S.forEach((p, i) => {
        const q = at(Math.floor(p.x), Math.floor(p.z));
        if (q >= 0) (d[q] = 0), (of[q] = i);
      });
      const step = (q, e, w) => {
        if (d[e] + w < d[q]) (d[q] = d[e] + w), (of[q] = of[e]);
      };
      for (let q = GW + 1; q < N - GW - 1; q++) step(q, q - 1, 1), step(q, q - GW, 1), step(q, q - GW - 1, 1.414), step(q, q - GW + 1, 1.414);
      for (let q = N - GW - 2; q > GW; q--) step(q, q + 1, 1), step(q, q + GW, 1), step(q, q + GW + 1, 1.414), step(q, q + GW - 1, 1.414);
      for (const k of ['hills', 'cliffs', 'trees', 'rough']) {
        const v = new Float32Array(N).fill(1);
        for (let q = 0; q < N; q++) if (of[q] >= 0) v[q] = areaAt(of[q])[k] ?? 1;
        own[k] = blur(blur(v, 1, GH, GW, GW), GW, GW, GH, 1);
      }
    }

    // ---- the idea of each stretch ----
    // The route is cut into stretches of 60 to 150 tiles, each with one idea: a valley between hills, a hillside with the
    // view open on the other side, open country. lift: what that wishes for at each column, 1 a hill to -1 falling away.
    const lift = new Float32Array(N),
      rimmed = new Uint8Array(N); // the last tiles before the land's outer edge
    // What the script says of a side of the road, as lift.
    const SIDES = { hill: 1, hedge: 0.55, 'narrow hedge': 0.35, houses: 0.1, rock: 0.9, verge: -0.2, open: -0.85 };
    function ideas() {
      const sum = new Float32Array(N),
        kinds = [[0.95, 0.7], [1, -0.8], [-0.8, 1], [-0.25, -0.45], [0.55, 0.25]],
        long = clamp(S.length / 3, 45, 110);
      let left = 0,
        k = r.int(0, 4),
        gone = 9;
      const R = 22,
        weight = [];
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) weight.push(Math.exp(-(a * a + b * b) / 130));
      for (let i = 0; i < S.length; i++) {
        const p = S[i];
        if (left-- <= 0) (k = (k + r.int(1, 4)) % 5), (left = long * (0.8 + r() * 0.5));
        if (++gone < 4) continue;
        gone = 0;
        // The outside of a bend is backed by higher land, so that the road reads from afar; the inside stays low.
        const bend = L.turns.find((u) => i > u.i0 - 6 && i < u.i1 + 6);
        for (const side of [0, 1]) {
          const want = blend ? blend.side(i, side, bend, k, areaAt(i)) : !bend ? kinds[k][side] : bend.left == (side == 1) ? Math.max(0.85, kinds[k][side]) : Math.min(-0.3, kinds[k][side]), // BLEND
            told2 = script?.at(i)?.sides?.[side],
            wish = !told2 || (homesFirst && areaAt(i)?.home) || told2.what == 'none' || !(told2.what in SIDES) ? want : SIDES[told2.what] * 0.8 + want * 0.2,
            s = side ? 1 : -1, // 1: to the right of the way
            q = at(Math.floor(p.x - p.hz * s * 15), Math.floor(p.z + p.hx * s * 15));
          if (q < 0) continue;
          for (let b = -R, w = 0; b <= R; b++)
            for (let a = -R; a <= R; a++, w++) {
              const e = q + b * GW + a;
              if (e >= 0 && e < N) (lift[e] += weight[w] * wish), (sum[e] += weight[w]);
            }
        }
      }
      for (let q = 0; q < N; q++) lift[q] = sum[q] > 1e-4 ? lift[q] / sum[q] : 0.3;
      blend?.decide(lift); // BLEND
    }

    // ---- walled-in stretches ----
    // Now and then the road runs through a gorge, a canyon or a cutting: 20 to 45 tiles long with open road between
    // them, best round a bend, never where a jump starts or lands. Measured on community tracks: walls 11 to 15 apart,
    // full height within a few tiles, ending in a blunt shoulder, a deep plateau behind, the inside of a bend lower.
    const WALLS = {
      gorge: [0, 0, 1, 3.6, 6, 7.2, 7.7, 8], // height over the road at 0, 1, 2 ... tiles from its edge
      canyon: [0, 0, 0, 1, 1.4, 2.2, 3.4, 5.4, 6.6, 7.2],
      cutting: [0, 0, 0, 0.6, 2.7, 3.1, 3.4],
    };
    const walls = [], // {i0, i1, kind, lead, roof: [from, to, layer] | null}
      wallOf = new Int16Array(N).fill(-1), // the wall a column belongs to
      wallTop = new Float32Array(N),
      wallIn = new Float32Array(N), // 1 inside the stretch, falling to 0 past its ends
      wallAt = new Int32Array(N).fill(-1); // the route's sample a column is beside
    const CARRIED = new Set(['arch', 'canopy', 'ribs', 'tunnel']);
    function gorges() {
      const [top, cliffs] = story.land,
        roofed = !!c.wish?.want?.has('tunnel'),
        asked = roofed || !!c.wish?.want?.has('cliffs');
      if (aloft || S.length < 50 || top < 5) return;
      const bad = new Uint8Array(S.length);
      S.forEach((p, i) => {
        const x = Math.floor(p.x),
          z = Math.floor(p.z);
        if (p.air) bad.fill(1, Math.max(0, i - 12), i + 21);
        if (p.y > ISLAND) bad[i] = 1;
        if (bridgeCols.has(K2(x, z))) bad.fill(1, Math.max(0, i - 6), i + 7);
      });
      if (c.rules?.lakeside) return;
      if (script && !asked) return passages(bad);
      let want = Math.floor((S.length / 330) * (0.35 + cliffs) + r() * 0.9 + 0.25);
      want = Math.min(asked ? Math.max(2, want * 2) : want, 1 + Math.floor(S.length / 130), 8);
      if (blend && !asked) want = Math.ceil(want * 0.5); // BLEND
      for (let n = 0; n < want; n++) {
        // Who asks for one gets a shorter or tighter one rather than none.
        let best = null,
          bs = asked ? 0.7 : 1.25;
        for (let t = 0; t < (asked ? 240 : 70); t++) {
          const len = Math.min(r.int(asked && t > 90 ? 16 : 22, asked && t > 90 ? 26 : 45), Math.floor(S.length * 0.35)),
            i0 = r.int(4, Math.max(4, S.length - len - 5)),
            i1 = i0 + len;
          if (walls.some((w) => i0 < w.i1 + 30 && i1 > w.i0 - 30)) continue;
          let ok = true,
            room = [0, 0],
            all = 0,
            turn = 0;
          for (let i = i0; i <= i1 && ok; i++) {
            // (The route may come by the same place again: that is walled in already.)
            ok = !bad[i] && !(wallOf[at(Math.floor(S[i].x), Math.floor(S[i].z))] >= 0);
            turn += S[i].k ?? 0;
            if (i % 3) continue;
            all++;
            for (const s of [0, 1]) {
              // Out from the road: is there land enough before other road?
              const g = s ? 1 : -1;
              let most = 0;
              for (let q = 4; q <= 18; q += 2) {
                const e = at(Math.floor(S[i].x - S[i].hz * g * q), Math.floor(S[i].z + S[i].hx * g * q));
                if (e >= 0 && Math.abs(grid.near[e] - S[i].y) < 4) most = Math.max(most, grid.dist[e]);
              }
              room[s] += most >= 9 ? 1 : 0;
            }
          }
          // (Asked for where one side is always taken: a cliff along the other.)
          if (!ok || (Math.min(...room) < all * (asked ? 0.5 : 0.75) && !(t > 160 && Math.max(...room) > all * 0.7))) continue;
          // They belong in the wild areas, best at the way from one area into the next, and never among houses.
          const mid = (i0 + i1) >> 1,
            here = areaAt(mid);
          if (here.home || areaAt(i0).home || areaAt(i1).home) continue;
          const v = (room[0] + room[1]) / all + Math.min(0.6, Math.abs(turn) * 0.5) + r() * 0.5 + (here.cliffs > 1 ? 0.4 : here.cliffs < 0.5 ? -0.5 : 0) + (areas.some((a) => a.i0 && Math.abs(a.i0 - mid) < 26) ? 0.4 : 0);
          if (v > bs) (bs = v), (best = { i0, i1, turn, single: Math.min(...room) < all * 0.4 });
        }
        if (!best) break;
        const kind = blend && !asked ? (themeName == 'desert' && cliffs > 0.4 && r() < 0.5 ? 'canyon' : 'cutting') : (roofed && !n) || r() < 0.25 + 0.5 * cliffs ? (r() < 0.6 ? 'gorge' : 'canyon') : 'cutting', // BLEND
          w = { ...best, kind, lead: r.int(0, 1), tall: kind == 'cutting' ? 1 : 0.95 + r() * 0.35, roof: null };
        // A roof of rock over part of it: an arch, or a short tunnel, where the rock may stand high enough on both sides
        // all along (not where the driver looks through a corner).
        if (kind != 'cutting' && !best.single && r() < (roofed ? 1 : asked ? 0.85 : 0.65)) {
          const top = (i) => Math.floor(S[i].y) + 9,
            carries = (i, y) =>
              [1, -1].every((g) => {
                for (let d = 3, n = 0; d < 13; d++) {
                  const x = Math.floor(S[i].x - S[i].hz * g * d),
                    z = Math.floor(S[i].z + S[i].hx * g * d),
                    q = at(x, z);
                  n = q >= 0 && grid.dist[q] >= 2 && ceilOf(q, x, z) >= y ? n + 1 : 0;
                  if (n >= 4) return true;
                }
              });
          for (const [lo, hi] of roofed || r() < 0.5 ? [[9, 20], [5, 8]] : [[5, 8]]) {
            const spots = [];
            for (let a = best.i0 + 7; a + lo <= best.i1 - 7; a++) {
              let y = 0,
                b = a - 1;
              while (b < best.i1 - 7 && b - a < hi && carries(b + 1, top(b + 1)) && Math.abs(S[b + 1].y - S[a].y) < 3) (b++), (y = Math.max(y, S[b].y));
              if (b - a >= lo) spots.push([a, b, Math.floor(y) + 6]);
            }
            if (!spots.length) continue;
            const s = r.pick(spots);
            if (s[2] + 3 < ISLAND + 10) w.roof = s;
            break;
          }
        }
        wallIn2(w);
      }
    }
    // A passage grows out of the land: where the script has an arch, a canopy or a row of ribs, the road runs in a cutting for a
    // stretch before and after it, whose rock carries them.
    function passages(bad) {
      for (const o of script.orders) {
        if (o.role != 'chain' || !(CARRIED.has(o.what) || script.look.startsWith('wild'))) continue;
        const half = Math.round(9 + (o.d ?? 4) / 2),
          i0 = o.i - half - 3,
          i1 = o.i + half;
        if (i0 < 4 || i1 > S.length - 5) continue;
        let ok = true;
        for (let i = i0; i <= i1 && ok; i++) ok = !bad[i] && !areaAt(i)?.home && !(wallOf[at(Math.floor(S[i].x), Math.floor(S[i].z))] >= 0);
        if (ok) wallIn2({ i0, i1, turn: 0, single: false, kind: themeName == 'desert' ? 'canyon' : 'cutting', lead: o.seed & 1, tall: 1.15, roof: null, passage: true });
      }
    }
    // Marks the columns of a walled in stretch.
    function wallIn2(w) {
      {
        walls.push(w);
        const id = walls.length - 1,
          R = 34,
          near = new Map();
        for (let i = w.i0 - 6; i <= w.i1 + 6; i++) {
          const p = S[Math.max(0, Math.min(S.length - 1, i))];
          for (let b = -R; b <= R; b++)
            for (let a = -R; a <= R; a++) {
              const e = at(Math.floor(p.x) + a, Math.floor(p.z) + b),
                d = a * a + b * b;
              if (e >= 0 && d <= R * R && d < (near.get(e)?.[0] ?? 1e9)) near.set(e, [d, i]);
            }
        }
        for (const [q, [, i]] of near) {
          const p = S[Math.max(0, Math.min(S.length - 1, i))],
            x = GX + (q % GW) + 0.5 - p.x,
            z = GZ + Math.floor(q / GW) + 0.5 - p.z,
            right = -x * p.hz + z * p.hx > 0,
            ahead = x * p.hx + z * p.hz;
          // One side starts and ends a few tiles before the other.
          const from = w.i0 - (right == !!w.lead ? 4 : 0),
            to = w.i1 - (right == !!w.lead ? 4 : 0),
            inside = Math.min(i - from + (i <= from ? ahead : 0), to - i - (i >= to ? ahead : 0)) + (NN.rag(x + p.x, z + p.z) - 0.5) * 3,
            f = ease((inside + 1) / 4);
          if (f <= 0 || (wallOf[q] >= 0 && wallIn[q] > f)) continue;
          const inner = Math.abs(w.turn) > 0.5 && (w.turn > 0) == right ? 0.5 : 1;
          (wallOf[q] = id), (wallAt[q] = i), (wallIn[q] = f), (wallTop[q] = w.tall * inner);
        }
      }
    }
    // The wall's height over the road, d tiles from the road's edge.
    function wallHeight(q, x, z, d) {
      const w = walls[wallOf[q]],
        i = wallAt[q],
        roofed = w.roof && i >= w.roof[0] - 3 && i <= w.roof[1] + 3,
        P = blend?.CUTS[w.kind] ?? WALLS[w.kind], // BLEND
        e = Math.max(0, d + (NN.rag(x + 70, z) - 0.5) * 3 + (NN.bit(x, z) - 0.5) * 1.6),
        a = Math.min(P.length - 1, Math.floor(e)),
        b = Math.min(P.length - 1, a + 1);
      let h = P[a] + (P[b] - P[a]) * (e - a);
      if (e > 4) h += (NN.crest(x, z) - 0.5) * (w.kind == 'cutting' ? 1.4 : 4);
      h *= roofed ? 1 : wallTop[q];
      return roofed && e > 3.6 ? Math.max(h, w.roof[2] - Math.floor(S[Math.max(0, Math.min(S.length - 1, i))].y) + 2) : h;
    }

    function field() {
      // The road's height round each column, smoothed so that ground between two roads passes from one to the other.
      const a = new Float32Array(N);
      for (let i = 0; i < N; i++) a[i] = grid.near[i] > ISLAND ? 1 : grid.near[i];
      const b = blur(blur(blur(blur(a, 1, GH, GW, GW), GW, GW, GH, 1), 1, GH, GW, GW), GW, GW, GH, 1);
      smoothNear.set(b);
      journey();
      ideas();
      gorges();
      const [top, cliffs] = story.land,
        A = top * (0.8 + 0.35 * Math.min(1.4, amount)),
        // (Along a very long mountain road the land is narrower, or it would take more parts than a track can carry.)
        reach = (c.wish?.light ? 0.5 : 1) * (20 + 9 * Math.min(1.5, amount)) * (ISLAND > EARTH ? clamp(24000 / T.roadCols.size, 0.3, 1) : 1);
      const base = new Float32Array(N);
      for (let j = 0; j < GH; j++)
        for (let i = 0; i < GW; i++) {
          const q = j * GW + i,
            over = grid.near[q] > ISLAND, // under road high in the air the land runs on, low
            d = over ? low[q] : grid.dist[q];
          if (d > 62) continue;
          const x = GX + i,
            z = GZ + j,
            n = d < 3 ? a[q] : b[q] + (a[q] - b[q]) * clamp((8 - d) / 5),
            s = 2.5 + 3 * NN.wide(x, z),
            u = lift[q],
            // Hills rise from the road's own level; where the land falls away it goes down nearly to the floor.
            // A mountain falls away all round, whatever its road wishes for.
            fall = Math.max(ease((0.35 - u) / 0.7) * ease((d - s) / Math.max(7 + 10 * NN.edge(x + 300, z), n * 1.15)), 0.85 * clamp((n - 14) / 24) * ease((d - s - 4) / (30 + 12 * NN.edge(x + 300, z)))),
            stand = n + (Math.min(n, 1.6) - n) * fall,
            up = clamp((NN.hill(x, z) * 0.75 + NN.side(x, z) * 0.45 - 0.42) / 0.55),
            rise = clamp(u * 0.75 + up * 0.55 - 0.12) * A * own.hills[q] * ease((d - s - 0.5) / (9 + 7 * NN.edge(x, z + 300))),
            end = reach + Math.min(13, reach * 0.5) * NN.edge(x, z) + (u > 0.3 ? 3 : 0);
          let v = stand + rise + ((NN.small(x, z) - 0.5) * 1.8 * ease((d - s) / 8) + (NN.rag(x, z) - 0.5) * 0.7 * ease((d - 3) / 3)) * own.rough[q];
          v = Math.max(v, 1.3);
          // The rim: high land ends in a cliff, which is the skyline seen from the road; low land comes down first and ends
          // in a bank of a few layers. Both run in curves (slopes on their square cells would make teeth, see roll).
          if (d > end - 7) rimmed[q] = 1;
          const rim = ease((u * 0.8 + up * 0.5 - 0.35) / 0.3);
          if (rim < 1) v = Math.max(v * (1 - 0.6 * (1 - rim) * ease((d - end + 14) / 18)), 2.6 + 2.6 * NN.crest(x, z));
          v *= blend ? blend.rim(d - end) : 1 - ease((d - end - 2) / 2.5); // BLEND
          if (wallOf[q] >= 0 && !over && d < 34) {
            const y = Math.floor(S[Math.max(0, Math.min(S.length - 1, wallAt[q]))].y),
              own = Math.abs(grid.near[q] - y) < 3 || d > 7;
            if (own) {
              const h = y + wallHeight(q, x, z, d),
                back = 1 - ease((d - 15) / 16),
                w = v + (h - v) * back;
              v += ((d < 9 ? h : Math.max(v, w)) - v) * wallIn[q];
            }
          }
          // Where only an area is decorated the land runs out towards its edge.
          if (area) v = Math.min(v, 1.4 + 0.45 * Math.max(0, Math.min(x - area.x0, area.x1 - x, z - area.z0, area.z1 - z) - 3 * NN.rag(x, z)));
          HF[q] = over ? Math.min(v, 6) : Math.max(0, v);
          base[q] = n;
        }
      // Cliffs: in some places, and wherever the land is too steep to walk up, the height gathers into terraces instead of
      // a staircase of single steps. They count from the road's level and are not all as high.
      sightLines(3);
      blend?.shape({ want: HF, lift, base, held: (q) => (wallOf[q] >= 0 && walls[wallOf[q]].kind != "cutting" && grid.dist[q] < 22 ? wallIn[q] : 0) }); // BLEND
      sightLines(1);
      const raw = HF.slice();
      for (let j = 3; j < GH - 3; j++)
        for (let i = 3; i < GW - 3; i++) {
          const q = j * GW + i,
            v = raw[q] && raw[q] + (NN.rag(GX + i + 40, GZ + j) - 0.5) * 2.2 * ease((grid.dist[q] - 5) / 4);
          if (v < 0.5 || (wallOf[q] >= 0 && grid.dist[q] < 12)) continue;
          if (blend && (blend.back[q] < 7 || grid.dist[q] < (!!rolls ? 16 : 6) || blend.bank[q] > 0.4)) continue; // BLEND
          const steep = Math.hypot(raw[q + 3] - raw[q - 3], raw[q + 3 * GW] - raw[q - 3 * GW]) / 6,
            x = GX + i,
            z = GZ + j,
            c1 = rolls ? ease((steep - 0.5) / 0.25) * (themeName == 'meadow' ? 0.3 : 1) : NN.cliff(x, z) < cliffs * own.cliffs[q] * 0.8 ? 1 : ease((steep - 0.45) / 0.2),
            tall = rolls ? (steep > 0.9 ? 2.5 : 1.7) : steep > 1 ? 2 : 1; // the steeper, the higher the steps, or there would be no room to stand on them
          if (!c1) continue;
          const t = tall * (4 + Math.round(2.4 * NN.crest(x * 0.4, z * 0.4))),
            o0 = Math.round(base[q]) - 3 * t,
            f = (v - o0) / t,
            e = f - Math.floor(f);
          HF[q] = Math.max(Math.min(v, 1.3), v + (o0 + t * (Math.floor(f) + ease((e - 0.5) * 6 + 0.5)) - v) * c1);
        }
    }

    // The land stays under the lines the driver sees the script's landmarks along, but not lower than beside the road there.
    const capAt = (x, z) => (script ? script.cap(x, z) : 1e9);
    function sightLines(under) {
      if (!script) return;
      for (let q = 0; q < N; q++) {
        if (!HF[q] || grid.dist[q] < 2) continue;
        const y = capAt(GX + (q % GW), GZ + Math.floor(q / GW)) - under;
        if (HF[q] > y) HF[q] = Math.max(1.3, y);
      }
    }

    // The smooth style's land is as calm as it is going to be laid before anything is put on it.
    function calmly() {
      const fixed = new Float32Array(N).fill(-1),
        wall = Float32Array.from(wallIn, (v, q) => Math.max(blend ? blend.steep[q] : 0, wallOf[q] >= 0 && grid.dist[q] < 24 ? v : 0)); // BLEND
      const steep = (q) => c.rules?.form == 'mountains' || c.rules?.stays(GX + (q % GW), GZ + Math.floor(q / GW));
      if (c.rules) for (let q = 0; q < N; q++) if (steep(q)) wall[q] = Math.max(wall[q], ease((grid.dist[q] - 7) / 8) * ease((HF[q] - 9) / 8));
      for (const [k, col] of T.roadCols) if (col[0] <= ISLAND && at(...unK2(k)) >= 0) fixed[at(...unK2(k))] = Math.max(col[0], blend ? blend.wallHigh[at(...unK2(k))] : -1); // BLEND
      rolls.calm({ W: GW, H: GH, theme: themeName, want: HF, fixed, wall, dist: grid.dist, least: blend?.keep }); // BLEND
    }

    // The flanks of a mountain are built of whole blocks: a wall a block wide and four layers high is one part.
    function flanks() {
      if (ISLAND == EARTH || rolls) return;
      for (let j = 0; j + 4 <= GH; j += 4)
        for (let i = 0; i + 4 <= GW; i += 4) {
          const m = (j + 2) * GW + i + 2;
          let ok = HF[m] > 0;
          for (let e = 0; e < 16 && ok; e++) {
            const q = (j + (e >> 2)) * GW + i + (e & 3);
            ok = grid.dist[q] > 5 && !(wallOf[q] >= 0 && grid.dist[q] < 20);
          }
          if (ok) for (let e = 0; e < 16; e++) if (e != 10) HF[(j + (e >> 2)) * GW + i + (e & 3)] = HF[m];
        }
    }

    // Free rectangles: an image of the columns nothing may stand on, summed, so that a rectangle is one lookup.
    let sum = null;
    const refresh = (bad) => {
      sum = new Int32Array((GW + 1) * (GH + 1));
      for (let j = 0; j < GH; j++) {
        let row = 0;
        for (let i = 0; i < GW; i++) {
          row += bad(j * GW + i) ? 1 : 0;
          sum[(j + 1) * (GW + 1) + i + 1] = sum[j * (GW + 1) + i + 1] + row;
        }
      }
    };
    // How many columns of a rectangle are taken.
    const busyIn = (x0, z0, x1, z1) => {
      const [a, b, e, g] = [x0 - GX, z0 - GZ, x1 - GX, z1 - GZ];
      return a >= 0 && b >= 0 && e <= GW && g <= GH ? sum[g * (GW + 1) + e] - sum[b * (GW + 1) + e] - sum[g * (GW + 1) + a] + sum[b * (GW + 1) + a] : 1e9;
    };
    const clear = (x0, z0, x1, z1) => {
      const a = x0 - GX,
        b = z0 - GZ,
        e = x1 - GX,
        g = z1 - GZ;
      return a >= 0 && b >= 0 && e <= GW && g <= GH && sum[g * (GW + 1) + e] - sum[b * (GW + 1) + e] - sum[g * (GW + 1) + a] + sum[b * (GW + 1) + a] == 0;
    };
    // Where the gates over start and finish want to stand (tm_autodeco_road.js): no house, tower or animal takes that ground.
    const rooms = root.TM.autodecoRoad.room(c),
      gateRoom = (x, z) => {
        const i = at(x, z),
          is = () => rooms.some((q) => Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) < q.r);
        if (i < 0 || x % 1 || z % 1) return is();
        return (roomOf[i] ||= is() ? 2 : 1) == 2; // worked out once for each column
      },
      roomOf = new Uint8Array(N),
      forGate = new Uint8Array(N);
    for (let q = 0; q < N && rooms.length; q++) forGate[q] = gateRoom(GX + (q % GW), GZ + Math.floor(q / GW)) ? 1 : 0;
    // (A castle may stand where a gate's wall would run: the wall ends at it then.)
    const landFree = (gap, far = 44, big = false) => (i) => grid.dist[i] < gap || wet[i] || forGate[i] || c.rules?.stays(GX + (i % GW), GZ + Math.floor(i / GW)) || (kept[i] && !(big && kept[i] == 3)) || grid.dist[i] > far || grid.near[i] > ISLAND || (wallOf[i] >= 0 && grid.dist[i] < 20) || (blend && blend.back[i] < 4); // BLEND

    // How well a spot is seen from the route: samples that look towards it, near enough, the middle ones of a bend most.
    const eyes = S.filter((_, i) => i % 4 == 0);
    const seen = (x, z) => {
      let v = 0;
      for (const p of eyes) {
        const dx = x - p.x,
          dz = z - p.z,
          d = Math.hypot(dx, dz);
        if (d > 70 || d < 4) continue;
        const ahead = (dx * p.hx + dz * p.hz) / d;
        if (ahead > 0.2) v += (ahead * (70 - d)) / 70;
      }
      return Math.min(8, v);
    };

    let lake = null;
    const isles = []; // small islands in the lake: [x, z, r]
    const sees0 = (p, x, z) => looksAt(p, x, z, 4, HF);
    const looksAt = (p, x, z, off, h) => {
      const l = Math.hypot(x - p.x, z - p.z);
      // (What lies steeply below is hidden by the edge of the road.)
      const w = 1 + levelAt(x, z);
      if (p.y - w > 0.42 * l) return false;
      for (let a = 3; a < l - off; a += 1.5) {
        const u = Math.floor(p.x + ((x - p.x) * a) / l),
          v = Math.floor(p.z + ((z - p.z) * a) / l),
          y = p.y + 1.2 + ((w - p.y - 1.2) * a) / l,
          q = at(u, v);
        if ((q >= 0 && !wet[q] && h[q] > y + 0.6) || T.occ.has(K(u, Math.floor(y), v))) return false;
      }
      return true;
    };
    function water() {
      if (aloft) return;
      const home = areas.find((a) => a.home),
        sees = (p, x, z, off) => looksAt(p, x, z, off, HF),
        may = (x, z) => {
          if (!within(x - 4, z - 4, x + 8, z + 8)) return false;
          for (let i = x; i < x + 4; i++) for (let j = z; j < z + 4; j++) {
            const q = at(i, j);
            if (q < 0 || kept[q] || c.rules?.stays(i, j) || (blend && blend.back[q] < 11) || grid.dist[q] < 4 || ceilOf(q, i, j) <= SHORE || (wallOf[q] >= 0 && grid.dist[q] <= 14)) return false;
          }
          return true;
        },
        open = c.rules?.sea({ S, N, GW, GX, GZ, dist: grid.dist, near: grid.near, noise: NN, nearest, may, sees, home: home && [home.i0, home.i1] });
      if (c.rules && !c.rules.okKey('water')) rivers.length = 0;
      const pools = c.rules?.pools({ S, GX, GZ, GW, GH, K, dist: grid.dist, noise: NN, stop: (k) => T.occ.has(k) || taken.has(k), deck: (k) => T.road.has(k), wall: onWall, earth: (x, y, z) => grid.dist[at(x, z)] <= 2 && y < low0[at(x, z)] && y > low0[at(x, z)] - 3, may: mayLie });
      if (pools) for (const p of pools) pond(p);
      if (pools) lake = widest();
      else if (open) {
        paint((x, z) => open(x, z, grid.dist[at(x, z)]), GX + GW / 2, GZ + GH / 2, Math.max(GW, GH) / 2);
        // Boats lie where it is widest.
        let most = 0;
        for (const [x, z] of cells.values()) {
          let n = 0;
          for (let a = -16; a <= 16; a += 4) for (let b = -16; b <= 16; b += 4) n += cells.has(K2(x + a, z + b));
          if (n > most) (most = n), (lake = { x, z, R: Math.sqrt(n * 16 / Math.PI) });
        }
      } else if (story.water && S.length > 20) {
        // The roomiest place near the route, inside a bend if there is one.
        const shoreArea = areas.find((a) => a.wet && a.home) ?? areas.find((a) => a.wet);
        let best = null,
          bs = -1;
        const told3 = script?.water;
        if (told3) {
          const i = at(told3.x, told3.z);
          if (i >= 0 && grid.near[i] <= ISLAND && grid.dist[i] >= 8 && !kept[i] && !(blend && blend.back[i] < 16)) best = { x: told3.x, z: told3.z, d: Math.min(grid.dist[i], 30) };
        }
        for (let t = 0; t < 900 && !(best && (t >= 700 || told3)); t++) {
          const p = S[shoreArea && t < 700 ? r.int(shoreArea.i0, shoreArea.i1) : Math.floor(r() * S.length)],
            a = r() * 6.283,
            q = 8 + r() * 24,
            x = Math.round(p.x + Math.cos(a) * q),
            z = Math.round(p.z + Math.sin(a) * q),
            i = at(x, z);
          if (i < 0 || grid.near[i] > ISLAND) continue;
          const d = grid.dist[i];
          if (d < 8 || d > 30 || (wallOf[i] >= 0 && d < 20) || (blend && blend.back[i] < 16)) continue; // BLEND
          const inside = L.turns.some((u) => {
            const e = S[u.apex],
              s = u.left ? [e.hz, -e.hx] : [-e.hz, e.hx];
            return Math.hypot(x - e.x, z - e.z) < 34 && (x - e.x) * s[0] + (z - e.z) * s[1] > 4;
          });
          const v = Math.min(d, story.water * 0.6) + (inside ? 6 : 0) + seen(x, z) * 0.8 - grid.near[i] * 0.5 - Math.max(0, lift[i]) * 4 + r() * 3;
          if (v > bs) (bs = v), (best = { x, z, d });
        }
        if (best) {
          const R = Math.min(story.water / 2, best.d * 1.15 + 5),
            sx = 0.8 + r() * 0.5,
            shore = noise(r, 9);
          lake = { x: best.x, z: best.z, R };
          // (A small lake with an island in it is a moat.)
          if (R > 20 && !story.afloat?.length && r() < 0.75) {
            const a = r() * 6.283;
            isles.push([best.x + Math.cos(a) * R * 0.3, best.z + Math.sin(a) * R * 0.3, 5 + r() * 2]);
          }
          paint((x, z) => Math.max(Math.hypot((x - best.x) * sx, (z - best.z) / sx) - R * (0.72 + 0.5 * shore(x, z)), ...isles.map((q) => q[2] - Math.hypot(x - q[0], z - q[1]))), best.x, best.z, R * 1.7);
        }
      }
      for (const v of rivers) {
        const bend = noise(r, 16);
        paint((x, z) => {
          const along = (x - v.x) * v.ax + (z - v.z) * v.az,
            off = v.ax ? z - v.z : x - v.x;
          if (Math.abs(along) > 34) return 9;
          return Math.abs(off + (bend(along, 3.7) - 0.5) * 14 * ease((Math.abs(along) - 6) / 14)) - v.half * (0.55 + 0.35 * bend(along + 40, 9.1));
        }, v.x, v.z, 40, true);
      }
      for (let q = 0; q < N; q++) if (wet[q]) toWater[q] = 0;
      spread(toWater);
      // The level of the water that is nearest, up to where its banks end.
      if (ponds.size) {
        let ring = [];
        const has = new Uint8Array(N);
        for (let q = 0; q < N; q++) if (wet[q]) (has[q] = 1), ring.push(q);
        for (let n = 0; n < 18; n++) {
          const next = [];
          for (const q of ring) for (const d of [1, -1, GW, -GW]) if (q + d >= 0 && q + d < N && !has[q + d]) (has[q + d] = 1), (poolOf[q + d] = poolOf[q]), next.push(q + d);
          ring = next;
        }
      }
    }
    // ---- water on a level of its own (rules.pools) ----
    // It lies on level ground just under the road beside it, and the land round it comes down to it.
    const ponds = new Map(), // squares of water over the floor: [x, z, level]
      clearTo = new Uint8Array(N), // columns the driver looks through to it
      poolOf = new Int16Array(N), // the level of the water in each column, or the nearest to it
      levelAt = (x, z) => (ponds.size && at(x, z) >= 0 ? poolOf[at(x, z)] : 0);
    const WALL = new Set(Object.entries(root.TM_AUTODECO.stock).filter(([n]) => /^(WallTrack|PlaneWall)/.test(n)).map((e) => e[1]));
    function onWall(p) {
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) {
        const i = T.road.get(K(Math.floor(p.x) + a, Math.floor(p.y) + b, Math.floor(p.z) + e));
        if (i != null && (T.parts[i].axis || WALL.has(T.parts[i].id))) return true;
      }
      return false;
    }
    function mayLie(x, z, h) {
      if (!within(x - 4, z - 4, x + 8, z + 8)) return false;
      for (let i = x - 3; i < x + 7; i++) for (let j = z - 3; j < z + 7; j++) {
        const q = at(i, j),
          own = i >= x && j >= z && i < x + 4 && j < z + 4;
        if (q < 0) return false;
        const e = grid.dist[q],
          top = ceilOf(q, i, j);
        if (own ? kept[q] || c.rules?.stays(i, j) || e < 3 || top <= h || (wallOf[q] >= 0 && e <= 14) || (blend && blend.back[q] < 11) : roadAt[q] ? roadAt[q][0] < h - 1 : h && top < h && (e > 2 || low0[q] < h - 1)) return false;
        // (Not over other road that runs lower.)
        if (h && low0[q] < h - 1 && e < 3 + (h - low0[q])) return false;
      }
      return true;
    }
    function pond({ h, cells: list, look }) {
      for (const [x, z] of list) {
        h ? ponds.set(K2(x, z), [x, z, h]) : cells.set(K2(x, z), [x, z]);
        for (let i = x; i < x + 4; i++) for (let j = z; j < z + 4; j++) (wet[at(i, j)] = 1), (poolOf[at(i, j)] = h);
      }
      // Nothing of ours stands in the lines he sees it along, nor beside them.
      const least = new Map();
      for (const [x, y, z] of look) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
        const q = at(x + a, z + b);
        if (q < 0 || roadAt[q]) continue;
        const was = least.get(q);
        if (!was) least.set(q, [y, y]);
        else (was[0] = Math.min(was[0], y)), (was[1] = Math.max(was[1], y));
      }
      for (const [q, [y0, y1]] of least) {
        const x = GX + (q % GW),
          z = GZ + Math.floor(q / GW),
          to = Math.max(h, Math.floor(y0));
        clearTo[q] = 1;
        ceil[q] = Math.min(ceilOf(q, x, z), wet[q] ? h + 1 : to);
        if (!wet[q]) HF[q] = Math.min(HF[q], to);
        for (let y = to; y <= y1 + 1; y++) if (!wet[q] || (y > h && grid.dist[q] < 6)) sight.add(K(x, y, z)), c.look?.add(K(x, y, z));
      }
    }
    // Boats lie where it is widest.
    function widest() {
      let most = 0,
        got = null;
      const all = [...cells.values(), ...ponds.values()];
      for (const [x, z, h = 0] of all) {
        let n = 0;
        for (let a = -16; a <= 16; a += 4) for (let b = -16; b <= 16; b += 4) n += h ? ponds.get(K2(x + a, z + b))?.[2] == h : cells.has(K2(x + a, z + b));
        if (n > most) (most = n), (got = { x, z, R: Math.sqrt((n * 16) / Math.PI) });
      }
      return got;
    }
    // Water where f(x, z) < 0, on whole cells of the water block (4 by 4 tiles).
    const cells = new Map(),
      toWater = new Float32Array(N).fill(1e9),
      // Water of stock blocks is a layer of blue ones, so its banks are two layers high.
      SHORE = WATER == null ? 2 : 1;
    function paint(f, cx, cz, R, under = false) {
      const s = (v) => Math.floor(v / 4) * 4;
      for (let x = s(cx - R); x <= cx + R; x += 4)
        for (let z = s(cz - R); z <= cz + R; z += 4) {
          if (cells.has(K2(x, z)) || f(x + 2, z + 2) >= 0 || !within(x - 4, z - 4, x + 8, z + 8)) continue;
          let ok = true;
          for (let i = x; i < x + 4 && ok; i++)
            for (let j = z; j < z + 4 && ok; j++) {
              const q = at(i, j);
              if (q < 0 || kept[q] || c.rules?.stays(i, j) || (blend && !under && blend.back[q] < 11)) ok = false; // BLEND
              else if (under && bridgeCols.has(K2(i, j))) ok = !taken.has(K(i, 0, j));
              else ok = grid.dist[q] >= 4 && ceilOf(q, i, j) > SHORE && (wallOf[q] < 0 || grid.dist[q] > 14);
            }
          if (!ok) continue;
          cells.set(K2(x, z), [x, z]);
          for (let i = x; i < x + 4; i++) for (let j = z; j < z + 4; j++) wet[at(i, j)] = 1;
        }
    }
    // Banks: round most of the water the land comes down to it, a flat shore of a few tiles and then a gentle rise. The
    // rest stays cliff.
    const beach = new Uint8Array(N);
    function banks() {
      const broad = noise(r, 13);
      for (const [x, z, R] of isles)
        for (let b = -8; b <= 8; b++)
          for (let a = -8; a <= 8; a++) {
            const q = at(Math.round(x) + a, Math.round(z) + b);
            if (q >= 0 && !wet[q] && kept[q] != 1) HF[q] = SHORE + 2.2 * ease((R + 1 - Math.hypot(a, b)) / 3);
          }
      const small = (q) => isles.some(([x, z]) => Math.hypot(GX + (q % GW) - x, GZ + Math.floor(q / GW) - z) < 9);
      for (let q = 0; q < N; q++) {
        const d = toWater[q];
        if (d > 16 || !d || kept[q] == 1 || grid.dist[q] <= 3 || (wallOf[q] >= 0 && grid.dist[q] < 14) || small(q)) continue;
        const x = GX + (q % GW),
          z = GZ + Math.floor(q / GW);
        if (NN.cliff(x + 200, z) > 0.7) continue;
        const flat = 2.5 + 5 * broad(x, z),
          foot = SHORE + poolOf[q];
        if (poolOf[q]) HF[q] += (Math.max(HF[q], foot) - HF[q]) * ease((14 - d) / 8); // (a bank holds it)
        HF[q] = Math.max(poolOf[q] ? Math.min(HF[q], foot) : SHORE, Math.min(HF[q], foot + Math.max(0, d - flat) * 0.55));
        if (d <= flat && broad(x + 90, z) > 0.36) beach[q] = 1;
      }
    }

    // ---- sites ----
    // How much of a wood a spot is in, from below 0 (open) up: thick in the low land, thin on the heights, with clearings.
    const woodAt = (x, z) => {
      const i = at(Math.floor(x), Math.floor(z));
      return NN.wood(x, z) * 0.78 + NN.wood2(x, z) * 0.22 - 0.86 + story.trees * (story.trees > 0 && i >= 0 ? own.trees[i] : 1) * (0.7 + 0.2 * amount) - (i < 0 ? 0 : clamp((HF[i] - smoothNear[i] - 5) / 60, 0, 0.12)) - 0.35 * ease((NN.small(x + 300, z) - 0.7) / 0.08);
    };
    const things = []; // {build, x, z, k, h, why, name, rects: the ground it takes, group: what it belongs to}
    const made = new Map(); // builds are made once and used again, turned and from another side
    // Every building comes in the map's few colours (palette), the village's houses each in another form.
    const drawn = new Map(),
      castle0 = r.int(0, 2); // which of the whole castles is tried first
    const dressed = (kind, lk, i) => {
      if (!drawn.has(lk)) drawn.set(lk, F.village(lk, r));
      const own = drawn.get(lk)(i, kind);
      // (No town clock among old stones.)
      if (kind == 'tower' && lk == look && story.kind == 'old') own.form = r.pick(['l1', 'l2']);
      if (kind == 'tower' && F.lookName(lk) == 'adobe') own.form = 'l5';
      if (kind == 'castle') own.form = lk.ruin ? 's3' : ['s1', 's2', 's4'][(i + castle0) % 3];
      return { form: own.form, look: F.dress(lk, r.pick(palette(lk)), own.look.family) };
    };
    const build = (kind, lk, size = 1, variant = 0) => {
      planned(kind.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
      const key = [kind, size, variant, lk == look].join();
      if (!made.has(key)) {
        let b = null;
        // (A row of houses dresses each of them from its look's schemes: it gets the map's few.)
        const name = F.lookName(lk),
          all = F.SCHEMES[name];
        if (kind == 'row') (F.SCHEMES[name] = palette(lk)), (F.few = true);
        try {
          for (let t = 0; t < 3 && !b; t++) b = B.make(kind, r, { ...dressed(kind, lk, variant), size });
        } finally {
          (F.SCHEMES[name] = all), (F.few = false);
        }
        made.set(key, b);
      }
      return made.get(key);
    };
    // k turns that bring +x to look along (dx, dz).
    const towards = (dx, dz) => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz < 0 ? 1 : 3);
    const FRONT = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // where the front looks after k turns
    // The same thing for less room, from the pieces of the script (tm_autodeco_stage.js): [what, look, w, d, h, parts].
    const SMALLER = { castle: ['keep', 'castle', 22, 22, 30, 2200], temple: ['temple', 'sandstone', 18, 16, 18, 1100], pyramid: ['pyramid', 'sandstone', 32, 32, 24, 1500], lighthouse: ['lighthouse', 'timber', 10, 10, 28, 500], windmill: ['windmill', 'timber', 12, 12, 22, 500], church: ['church', 'timber', 14, 22, 28, 1100], pagoda: ['pagoda', 'east', 14, 14, 30, 900] };
    const smaller = (kind, v) => {
      const Stage = root.TM.autodecoStage;
      if (!SMALLER[kind] || !Stage || stock) return null;
      const [what, lk, w, d, h, parts] = SMALLER[kind];
      for (let n = 0; n < 4; n++) {
        const got = Stage.make({ what, look: lk, theme: themeName, role: 'main', x: 0, z: 0, y: 0, k: 0, w, d, h, parts, i: 0, seed: 1 + n + v * 7 + S.length * 13, stone: look.stone, roof: roofOf(look), accent: look.cloth, ground: () => 0, blocked: () => false });
        if (got?.box[1] >= 0) return { kind, parts: own4(got.parts), form: 'small ' + (got.form ?? ''), box: [[got.box[0], got.box[3] - 1], [got.box[1], got.box[4] - 1], [got.box[2], got.box[5] - 1]] };
      }
      return null;
    };
    const nearest = (x, z) => {
      let b = S[0],
        d = Infinity;
      for (const p of S) {
        const e = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (e < d) (d = e), (b = p);
      }
      return b;
    };
    // Takes the ground of a thing: nothing else is put there, and the land is level under it (see terrain).
    const claim = (s) => {
      for (const [x0, z0, x1, z1] of s.rects) for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) kept[at(x, z)] = 1;
      if (!s.afloat) for (const [x0, z0, x1, z1] of s.rects) pads.push({ x0, z0, x1, z1, h: s.hs ? s.hs[s.rects.findIndex((R) => R[0] == x0 && R[1] == z0)] + 1 : s.h });
      things.push(s);
      return s;
    };
    // How high the ground for a thing over these rectangles is: as the land is there, below what must stay free.
    const level = (rects, rise = 0) => {
      let h = 0,
        n = 0,
        lim = PEAK;
      for (const [x0, z0, x1, z1] of rects) for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) {
        const i = at(x, z);
        (h += HF[i]), n++;
        lim = Math.min(lim, ceilOf(i, x, z), blend ? blend.padTop(i) : 1e6); // BLEND
      }
      return Math.max(1, Math.min(lim, Math.round(h / n) + rise));
    };
    // The best place for a build: spots round (or along) the route, those with room for it, by score.
    function site(b, { gap = 4, near = 16, tries = 420, from = null, along = null, facing = null, score = () => 0, rise = 0, water: onWater = false, why, name, group = null, sure = false }) {
      if (!b) return null;
      // (What was asked for by name is tried in its place, or it would be left out at the end for the sake of the view.)
      const stands = (x, z, k, a, e) => {
        const h = onWater ? levelAt(x, z) : level([[x - a, z - e, x + a, z + e]], rise);
        return !hits(move(b.parts.map((p) => turnPart(p, k)), x, h, z), blockedObj);
      };
      const w = Math.max(-b.box[0][0], b.box[0][1]) + 1,
        d = Math.max(-b.box[2][0], b.box[2][1]) + 1;
      const open = landFree(gap, Math.max(44, gap + 2 * Math.min(w, d) + 6), BIG.has(b.kind));
      refresh(onWater ? (i) => !wet[i] || kept[i] || grid.dist[i] < 3 : open);
      let best = null,
        bs = -Infinity;
      for (let t = 0; t < tries; t++) {
        let x, z;
        if (from) {
          const a = r() * 6.283,
            q = from[2] + r() * (from[3] - from[2]);
          (x = from[0] + Math.cos(a) * q), (z = from[1] + Math.sin(a) * q);
        } else {
          const p = S[along ? r.int(along[0], along[1]) : Math.floor(r() * S.length)],
            s = r() < 0.5 ? 1 : -1,
            q = gap + (along ? 2 : 0) + Math.min(w, d) + r() * near;
          (x = p.x + p.hz * s * q), (z = p.z - p.hx * s * q);
        }
        (x = Math.round(x)), (z = Math.round(z));
        const p = nearest(x, z),
          f = facing ? facing(x, z) : [p.x - x, p.z - z],
          k = towards(f[0], f[1]),
          a = k % 2 ? d : w,
          e = k % 2 ? w : d;
        if (!within(x - a, z - e, x + a, z + e) || !clear(x - a, z - e, x + a, z + e) || things.some((q) => q.rects.some((R) => R[0] < x + a + 3 && R[2] > x - a - 3 && R[1] < z + e + 3 && R[3] > z - e - 3))) continue;
        const i = at(x, z),
          v = score(x, z, p) + seen(x, z) * 0.7 - grid.dist[i] * 0.12 - Math.abs(HF[i] - smoothNear[i] - 1) * 0.25 + r() * 1.5;
        if (v > bs && (!(c.rules && (sure || onWater)) || stands(x, z, k, a, e))) (bs = v), (best = { x, z, k, a, e });
      }
      if (!best) return null;
      const rects = [[best.x - best.a, best.z - best.e, best.x + best.a, best.z + best.e]],
        s = claim({ build: b, ...best, h: onWater ? levelAt(best.x, best.z) : level(rects, rise), rects, why, name: name ?? b.kind, afloat: onWater, group });
      return s;
    }
    const apart = (x, z, d, kinds) => (things.some((t) => (!kinds || kinds(t)) && Math.hypot(t.x - x, t.z - z) < d) ? -20 : 0);

    // ---- the village ----
    // Its street: a stretch of quiet, nearly level road with room on both sides, near the water if it can be.
    function findStreet(long, i00, i11) {
      const deep = 8;
      refresh(houseFree);
      let best = null,
        bs = 0.5;
      for (let i0 = Math.max(3, i00); i0 + long < Math.min(S.length - 3, i11 + 6); i0 += 3) {
        const i1 = i0 + long;
        if (walls.some((w) => i0 < w.i1 + 12 && i1 > w.i0 - 12)) continue;
        let lo = 99,
          hi = 0,
          turn = 0,
          room = 0,
          ok = true;
        for (let i = i0; i <= i1 && ok; i++) {
          const p = S[i];
          (lo = Math.min(lo, p.y)), (hi = Math.max(hi, p.y)), (turn += Math.abs(p.k ?? 0));
          ok = !p.air && p.y <= ISLAND && hi - lo < 5 && !bridgeCols.has(K2(Math.floor(p.x), Math.floor(p.z)));
          if (i % 4 == 0)
            for (const g of [1, -1])
              for (let q = deep + 4; q <= deep + 12; q += 2) {
                const x = Math.round(p.x + p.hz * g * q),
                  z = Math.round(p.z - p.hx * g * q);
                if (!clear(x - deep, z - deep, x + deep, z + deep)) continue;
                room += 4 / long;
                break;
              }
        }
        if (!ok) continue;
        const m = S[(i0 + i1) >> 1],
          v = room - turn * 0.25 + (lake ? 0.6 * clamp(1 - (Math.hypot(m.x - lake.x, m.z - lake.z) - lake.R) / 60) : 0) + r() * 0.3;
        if (v > bs) (bs = v), (best = [i0, i1]);
      }
      return best;
    }
    // Columns something solid would hide the road from: no house may take any.
    const looked = new Uint8Array(N);
    for (const k of sight) {
      const q = at(Math.floor(k / 67108864) - 4096, (Math.floor(k / 8192) % 8192) - 4096);
      if (q >= 0) looked[q] = 1;
    }
    const free3 = landFree(3),
      houseFree = (i) => looked[i] || free3(i);
    // The turned box of a build, [x0, z0, x1, z1] round its middle.
    const turnedBox = ({ box: [[x0, x1], , [z0, z1]] }, k) => [[x0, z0, x1, z1], [z0, -x1, z1, -x0], [-x1, -z1, -x0, -z0], [-z1, x0, -z0, x1]][k];
    // Beside the point p of a road or lane, on side g of it (1 or -1): the first free place for w tiles along it (from p on) and
    // d away from it. touch: how far from the first free column out it may begin.
    function beside(p, g, w, d, touch) {
      const alongX = Math.abs(p.hx) > Math.abs(p.hz),
        on = Math.sign(alongX ? p.hx : p.hz) || 1,
        out = Math.sign(alongX ? p.hx * g : -p.hz * g) || 1,
        a0 = alongX ? Math.floor(p.x) : Math.floor(p.z),
        b0 = alongX ? Math.floor(p.z) : Math.floor(p.x),
        a = on > 0 ? a0 : a0 - w;
      let first = 2;
      while (first < 26 && houseFree(alongX ? at(a0, b0 + out * first) : at(b0 + out * first, a0))) first++;
      for (let q = first; q <= first + touch; q++) {
        const b = out > 0 ? b0 + q : b0 - q - d,
          R = alongX ? [a, b, a + w, b + d] : [b, a, b + d, a + w];
        if (within(...R) && clear(...R) && !things.some((s) => s.rects.some((e) => e[0] < R[2] + 1 && e[2] > R[0] - 1 && e[1] < R[3] + 1 && e[3] > R[1] - 1))) return { R, k: alongX ? (out > 0 ? 1 : 3) : out > 0 ? 2 : 0, out, alongX };
      }
      return null;
    }
    // Sets a build into the rectangle R, its front at the side it looks to (k).
    function setIn(b, R, k, o2) {
      const t = turnedBox(b, k),
        f = FRONT[k],
        mid = [(R[0] + R[2] - t[0] - t[2]) / 2, (R[1] + R[3] - t[1] - t[3]) / 2],
        x = Math.round(f[0] > 0 ? R[2] - t[2] : f[0] < 0 ? R[0] - t[0] : mid[0]),
        z = Math.round(f[1] > 0 ? R[3] - t[3] : f[1] < 0 ? R[1] - t[1] : mid[1]),
        rects = [[x + t[0], z + t[1], x + t[2], z + t[3]], ...(o2.more ?? [])];
      const door = b.design?.door,
        [dx, dz] = door ? [[door.x, door.z], [door.z, -door.x], [-door.x, -door.z], [-door.z, door.x]][k] : [f[0] * 99, f[1] * 99];
      return claim({
        build: b, x, z, k, h: level(rects, o2.rise), rects, group: 'village', name: b.kind, why: 'a house of the village, its door to the road', ...o2,
        door: [f[0] ? (f[0] > 0 ? rects[0][2] + 2 : rects[0][0] - 2) : Math.round(x + (door ? dx : 0)), f[1] ? (f[1] > 0 ? rects[0][3] + 2 : rects[0][1] - 2) : Math.round(z + (door ? dz : 0))],
      });
    }
    // The houses on both sides of a line of points (the road, or a lane), wall by wall with an alley between now and then, each
    // designed for its plot and for who lives there, a garden behind it where there is room.
    const plots = []; // gardens: {R, k, s}
    let homes = 0;
    // The village stays together: every house is near another one.
    const joins = (R) => !things.some((s) => s.group == 'village') || things.some((s) => s.group == 'village' && s.rects.some((e) => e[0] < R[2] + 18 && e[2] > R[0] - 18 && e[1] < R[3] + 18 && e[3] > R[1] - 18));
    // A house designed for the place beside p, as large as there is room: [the ground it needs, w and d, and the plot to ask for].
    const PLOTS = [[[24, 26], [18, 22]], [[21, 22], [14, 16]], [[18, 19], [12, 14]]];
    function designed(p, g, touch, prior, end) {
      for (let j = r.pick([0, 0, 1]); j < PLOTS.length; j++) {
        const [[w0, d0], [w1, d1]] = PLOTS[j],
          at0 = beside(p, g, w0, d0, touch);
        if (!at0 || !joins(at0.R)) continue;
        const k = at0.k,
          m = lake && Math.hypot(p.x - lake.x, p.z - lake.z) < lake.R + 34;
        planned('the houses of the village');
        const b = B.make('house', r, {
          look: dressed('house', townLook, homes).look,
          site: {
            w: w1 + r.int(0, 2), d: d1 + r.int(0, 2), front: k, density: 'street', neighbours: prior ? [prior] : [],
            // Who lives there: fishers by the water, those who sell something on the square, a farmer at the end of the street.
            role: m && r() < 0.6 ? 'fisher' : paved.some((Q) => Math.hypot(p.x - (Q[0] + Q[2]) / 2, p.z - (Q[1] + Q[3]) / 2) < 26) ? r.pick(['merchant', 'baker', 'smith']) : end && r() < 0.6 ? 'farmer' : undefined,
            view: m ? (Math.abs(lake.x - p.x) > Math.abs(lake.z - p.z) ? (lake.x > p.x ? 'x+' : 'x-') : lake.z > p.z ? 'z+' : 'z-') : undefined, water: !!m,
          },
        });
        if (b && beside(p, g, b.box[2][1] - b.box[2][0], b.box[0][1] - b.box[0][0], touch)) return b;
      }
      return null;
    }
    function rows(line, kinds, n, touch) {
      const at0 = [r.int(0, 5), r.int(0, 5)],
        last = [null, null];
      let b = null,
        w = 0,
        got = 0,
        kind = null,
        miss = 0;
      while (got < n && at0.some((t) => t < line.length)) {
        const i = at0[0] <= at0[1] || at0[1] >= line.length ? (at0[0] < line.length ? 0 : 1) : 1,
          p = line[at0[i]],
          g = i ? -1 : 1;
        if (!b) {
          kind = kinds[homes % kinds.length] ?? 'house';
          if (kind == 'house' && design) {
            b = Math.max(Math.abs(p.hx), Math.abs(p.hz)) > 0.8 ? designed(p, g, touch, last[i], got == n - 1) : null;
            if (!b) {
              at0[i] += 2;
              continue;
            }
          } else b = build(kind, townLook, 1, homes);
          if (!b) return got;
          w = b.box[2][1] - b.box[2][0];
        }
        const d = b.box[0][1] - b.box[0][0],
          q0 = Math.max(Math.abs(p.hx), Math.abs(p.hz)) > 0.8 && beside(p, g, w, d, touch),
          q = q0 && joins(q0.R) ? q0 : null;
        if (!q) {
          at0[i] += 2;
          if (b.design) b = null; // (the next place gets a house of its own)
          // A big house that finds no room makes way for a small one, and the line is gone along again.
          if (kind != 'house' && ++miss > 12) (b = null), (kinds = kinds.filter((k) => k != kind).concat('house')), (at0[0] = at0[1] = miss = 0);
          continue;
        }
        const s = setIn(b, q.R, q.k, {});
        last[i] = b.design ?? null;
        at0[i] += w + (r() < 0.25 ? r.int(5, 8) : r.int(1, 3));
        got++, homes++;
        b = null;
        // The garden: behind it, as wide as the house.
        const deep = r.int(6, 9),
          G = q.alongX ? (q.out > 0 ? [q.R[0], q.R[3], q.R[2], q.R[3] + deep] : [q.R[0], q.R[1] - deep, q.R[2], q.R[1]]) : q.out > 0 ? [q.R[2], q.R[1], q.R[2] + deep, q.R[3]] : [q.R[0] - deep, q.R[1], q.R[0], q.R[3]];
        if (kind != 'well' && within(...G) && clear(...G) && !things.some((t) => t != s && t.rects.some((e) => e[0] < G[2] && e[2] > G[0] && e[1] < G[3] && e[3] > G[1]))) {
          for (let x = G[0]; x < G[2]; x++) for (let z = G[1]; z < G[3]; z++) kept[at(x, z)] = 1;
          s.rects.push(G), pads.push({ x0: G[0], z0: G[1], x1: G[2], z1: G[3], h: s.h });
          plots.push({ R: G, h: s.h, k: q.k, s });
        }
      }
      return got;
    }
    // A lane of its own away from the road, where there is not enough room beside the road: the freest strip 54 wide near the
    // area (or near the houses there are), else anywhere along the route, else one with room for houses on one side only.
    // A path leads from its end to the road. Gives its points, and the ground it takes.
    function laneOff(area, n) {
      let best = null,
        bs = 0;
      const there = things.filter((t) => t.group == 'village');
      refresh(houseFree);
      const ROUNDS = [[area, 0.62], [{ i0: 0, i1: S.length - 1 }, 0.62], [area, 0.42], [{ i0: 0, i1: S.length - 1 }, 0.42]];
      for (let t = 0; t < 1600 * ROUNDS.length && !(best && t % 1600 == 0); t++) {
        const [zone, need] = ROUNDS[Math.floor(t / 1600)],
          p = S[r.int(zone.i0, zone.i1)],
          a = r() * 6.283,
          q = 14 + r() * 34,
          x = Math.round(p.x + Math.cos(a) * q),
          z = Math.round(p.z + Math.sin(a) * q),
          len = r.pick([34, 46, 58]),
          alongX = r() < 0.5,
          [e, f] = alongX ? [len / 2, 27] : [27, len / 2],
          R = [x - e, z - f, x + e, z + f],
          W = alongX ? [R[0], z - 2, R[2], z + 2] : [x - 2, R[1], x + 2, R[3]];
        if (!within(...R) || !clear(...W)) continue;
        const free = 1 - busyIn(...R) / (54 * len);
        if (free < need || (there.length && !there.some((t) => t.rects.some((e) => e[0] < R[2] + 14 && e[2] > R[0] - 14 && e[1] < R[3] + 14 && e[3] > R[1] - 14)))) continue;
        const v = free * Math.min(len, n * 11) + r() * 5 - Math.abs(HF[at(R[0], z)] - HF[at(R[2] - 1, z)]) - Math.abs(HF[at(x, R[1])] - HF[at(x, R[3] - 1)]);
        if (v > bs) (bs = v), (best = { W, alongX, x, z, len });
      }
      if (!best) return null;
      const { W, alongX, x, z, len } = best,
        near = (a, b) => { const p = nearest(a, b); return Math.hypot(p.x - a, p.z - b); },
        back = alongX ? near(W[2], z) < near(W[0], z) : near(x, W[3]) < near(x, W[1]), // it begins at the end nearer to the road
        on = back ? -1 : 1,
        pts = Array.from({ length: len }, (_, i) => ({ x: alongX ? (back ? W[2] - 1 - i : W[0] + i) : x, z: alongX ? z : back ? W[3] - 1 - i : W[1] + i, hx: alongX ? on : 0, hz: alongX ? 0 : on }));
      lanes.push(W);
      ways.push({ door: [pts[0].x, pts[0].z], k: towards(-pts[0].hx, -pts[0].hz) });
      return { pts, mark: { rects: [W], gone: true, x, z } };
    }
    function hamlet(area, n) {
      const l = laneOff(area, n);
      if (!l) return;
      things.push(l.mark);
      rows(l.pts, ['house'], n, 3);
      things.splice(things.indexOf(l.mark), 1);
    }
    const ways = []; // where else a path to the road begins, as {door, k}
    // A square at the street with the church (or what else is the village's main house) at its end and the well or market in
    // its middle, then a side lane if there is room for one, and houses along both, close together.
    let street = null;
    function village() {
      const area = areas.find((a) => a.home) ?? areaAt(S.length >> 1),
        size = clamp(S.length / 160, 0.5, 2) * (amount < 0.8 ? 0.6 : amount > 1.2 ? 1.3 : 1),
        kinds = story.town.filter((k) => k != 'well' && k != 'market'), // (those stand on the square)
        n = c.wish ? Math.max(story.town.length, c.wish.want?.has('village') ? 7 : 0) : Math.round(clamp(5 + 6 * size, 5, 14));
      const long = Math.round(clamp(n * 9, 34, Math.max(34, Math.min(110, (area.i1 - area.i0) * 0.9))));
      for (let t = long; t >= 24 && !street; t = Math.floor(t * 0.75)) street = findStreet(t, area.i0, area.i1);
      street ??= findStreet(34, 0, S.length);
      if (!kinds.length) kinds.push('house');
      let line = S.slice(street?.[0] ?? area.i0, (street?.[1] ?? area.i1) + 1);
      const
inner = ['church', 'pagoda', 'tower', 'temple'].includes(story.main?.[0]) && !c.rules?.along(story.main[0]) && BELONGS[story.main[0]].some((k) => AREAS[k].home) ? story.main[0] : null;
      let core = line,
        tight = false; // hardly any room beside the road
      refresh(houseFree);
      if (line.length > 60) {
        // It begins where there is the most room beside the road: the best 60 tiles first, then the rest of it.
        const room = line.map((p, i) => (i % 3 ? 0 : [1, -1].filter((g) => Math.max(Math.abs(p.hx), Math.abs(p.hz)) > 0.8 && beside(p, g, 16, 20, 5)).length));
        let at0 = 0,
          most = -1;
        for (let i = 0; i + 60 <= line.length; i += 3) {
          const v = room.slice(i, i + 60).reduce((a, b) => a + b, 0);
          if (v > most) (most = v), (at0 = i);
        }
        core = line.slice(at0, at0 + 60);
        tight = most < 13;
      }
      let own = null; // the lane the village lies on where the road has no room for it
      if (n > 3) {
        const head = inner ? build(inner, look) : null,
          square = (mid) => {
            if (!mid) return false;
            const wd = head ? [head.box[2][1] - head.box[2][0], head.box[0][1] - head.box[0][0]] : [0, 0],
              md = Math.max(mid.box[0][1] - mid.box[0][0], mid.box[2][1] - mid.box[2][0]);
            let best = null,
              bs = 99;
            for (const h of head ? [head, null] : [null]) {
              const W = Math.max(md + 8, h ? wd[0] : 0),
                D = md + 7 + (h ? wd[1] : 0);
              for (let i = 0; i < core.length; i += 2)
                for (const g of [1, -1]) {
                  const v = Math.abs(i / core.length - 0.4) + r() * 0.2;
                  if (v >= bs || Math.max(Math.abs(core[i].hx), Math.abs(core[i].hz)) < 0.9) continue;
                  const q = beside(core[i], g, W, D, 6);
                  if (q) (bs = v), (best = { ...q, h });
                }
              if (best) break;
            }
            if (best) {
              // The square lies between the road and the main house: all of it paved.
              const f = FRONT[best.k],
                d2 = best.h ? wd[1] : 0,
                [x0, z0, x1, z1] = best.R,
                Q = [f[0] < 0 ? x0 : x0 + (f[0] ? d2 : 0), f[1] < 0 ? z0 : z0 + (f[1] ? d2 : 0), f[0] < 0 ? x1 - d2 : x1, f[1] < 0 ? z1 - d2 : z1],
                M = [Math.round((Q[0] + Q[2] - md) / 2), Math.round((Q[1] + Q[3] - md) / 2)],
                s = setIn(mid, [M[0], M[1], M[0] + md, M[1] + md], best.k, { why: 'in the middle of the village square', more: [Q], plaza: true });
              paved.push(Q);
              if (best.h) setIn(best.h, best.R, best.k, { why: 'at the head of the village square', group: 'village', rise: 0 }).h = s.h, (pads.at(-1).h = s.h);
              if (best.h) story.main = story.main.slice(1);
            }
            return !!best;
          };
        // A market hall where the village has one and the square is wide enough for it, else the well.
        own = tight ? laneOff(area, n) : null;
        if (own) (core = own.pts), things.push(own.mark);
        if (!((story.town.includes('market') || (n > 8 && r() < 0.4)) && square(build('market', townLook, 1, 50))) && (story.town.length > kinds.length || n > 5)) square(build('well', townLook, 1, 50));
        if (own) rows(core, kinds, n, 3), things.splice(things.indexOf(own.mark), 1);
        // The side lane: straight away from the street.
        if (n > 4 && !own) {
          let best = null,
            bs = 0;
          for (let i = 4; i < core.length - 4; i += 3)
            for (const g of [1, -1])
              for (const len of [54, 42, 32]) {
                const p = core[i],
                  v = len + r() * 12;
                if (v <= bs || Math.max(Math.abs(p.hx), Math.abs(p.hz)) < 0.9) continue;
                const q = beside(p, g, 6, len, 3);
                if (!q) continue;
                // Land on both sides of it for houses: most of a strip 44 wide has to be free.
                const [e, f] = q.alongX ? [19, 0] : [0, 19],
                  [x0, z0, x1, z1] = [q.R[0] - e, q.R[1] - f, q.R[2] + e, q.R[3] + f];
                if (within(x0, z0, x1, z1) && busyIn(x0, z0, x1, z1) < 0.3 * (x1 - x0) * (z1 - z0)) (bs = v), (best = q);
              }
          if (best) {
            const f = FRONT[best.k],
              [x0, z0, x1, z1] = best.R,
              cx = (x0 + x1) >> 1,
              cz = (z0 + z1) >> 1,
              len = best.alongX ? z1 - z0 : x1 - x0,
              pts = Array.from({ length: len - 2 }, (_, i) => ({ x: best.alongX ? cx : f[0] > 0 ? x1 - i : x0 + i, z: best.alongX ? (f[1] > 0 ? z1 - i : z0 + i) : cz, hx: -f[0], hz: -f[1] }));
            const W = best.alongX ? [cx - 2, z0, cx + 2, z1] : [x0, cz - 2, x1, cz + 2];
            // Out to the road's edge.
            (f[0] > 0 ? (W[2] += 7) : f[0] < 0 ? (W[0] -= 7) : f[1] > 0 ? (W[3] += 7) : (W[1] -= 7)), lanes.push(W);
            things.push({ rects: [W], gone: true, x: cx, z: cz });
            rows(pts, ['house'], Math.ceil(n * 0.5), 3);
            things.splice(things.findIndex((t) => t.rects[0] == W), 1);
          }
        }
      }
      let got = own ? 0 : rows(core, kinds, n - homes, 5);
      if (core != line && homes < n) got += rows(line, kinds, n - homes, 5);
      for (let t = 0; t < 2 && homes < n * 0.6; t++) hamlet(area, n - homes);
      // One or two houses are no village: a well or a market hall beside them would stand on an empty square (unless it is
      // the forecourt of a church or tower).
      if (homes < 3 && !c.wish && !things.some((t) => /at the head/.test(t.why)))
        for (const s of things.filter((t) => t.plaza)) {
          things.splice(things.indexOf(s), 1);
          paved.splice(paved.indexOf(s.rects[1]), 1);
          for (const [x0, z0, x1, z1] of s.rects) {
            for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) kept[at(x, z)] = 0;
            const n = pads.findIndex((q) => q.x0 == x0 && q.z0 == z0 && q.x1 == x1 && q.z1 == z1);
            if (n >= 0) pads.splice(n, 1);
          }
        }
      if (street && got > 2) {
        const m = S[(street[0] + street[1]) >> 1];
        note('Village street', m.x, m.z, 'houses on both sides of the road');
        answered(/street|lane|alley/i);
      }
    }
    const paved = [], // squares
      lanes = []; // straight lanes between houses, [x0, z0, x1, z1]

    // ---- gates ----
    // Where the route comes into the village, the castle's land or the old city it goes through a gate: two towers, an arch
    // from one to the other, and a wall that runs on into the land on both sides (see curtains).
    const gatesAt = [];
    function gates() {
      if (keptNames.has('gate')) return;
      if (story.kind == 'wild' || S.length < 50) return;
      const isIn = (a) => a.home || a.name == 'castle' || a.name == 'ruins',
        spots = areas.slice(1).filter((a, n) => isIn(a) != isIn(areas[n]) || a.name == 'castle' || areas[n].name == 'castle').map((a) => a.i0);
      if (areas.length == 1 && isIn(areas[0])) spots.push(Math.round(S.length * 0.2), Math.round(S.length * 0.8));
      for (const spot of spots.slice(0, 2)) {
        for (let t = 0; t < Math.max(90, S.length * 0.4); t++) {
          const i = spot + (t % 2 ? 1 : -1) * Math.ceil(t / 2) ,
            p = S[i];
          if (!p || i < 8 || i > S.length - 9) continue;
          const l = Math.abs(p.hx) > 0.985 ? 'x' : Math.abs(p.hz) > 0.985 ? 'z' : null;
          if (!l || [-6, 0, 6].some((d) => S[i + d].air || Math.abs(S[i + d].y - p.y) > 0.6)) continue;
          const x = Math.floor(p.x),
            z = Math.floor(p.z),
            y = T.roadCols.get(K2(x, z))?.[0];
          if (y == null || y > ISLAND || Math.abs(y - p.y) > 1.5 || bridgeCols.has(K2(x, z)) || wallOf[at(x, z)] >= 0 || gatesAt.some((q) => Math.hypot(q.x - x, q.z - z) < 50) || rooms.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 28)) continue;
          const [s0, s1] = across(x, z, y, l),
            w = s1 - s0 + 1;
          if (w < 4 || w > 16) continue;
          // How wide the tower on each side can be, and how high the ground is there (level with the road or lower).
          const T0 = [],
            G = [];
          for (const g of [0, 1])
            for (const t of [10, 6, 4]) {
              const [a, b] = g ? [w + 2, w + 2 + t] : [-2 - t, -2],
                e = t > 6 ? 5 : 3,
                R = l == 'x' ? [x - e, s0 + a, x + e, s0 + b] : [s0 + a, z - e, s0 + b, z + e];
              let h = within(...R) ? y : -1;
              for (let a = R[0]; a < R[2] && h >= 0; a++) for (let b = R[1]; b < R[3] && h >= 0; b++) {
                const q = at(a, b);
                h = q < 0 || kept[q] || wet[q] || grid.dist[q] < 1 ? -1 : Math.min(h, ceilOf(q, a, b));
              }
              if (h < Math.max(0, y - 6)) continue;
              // (Its foot goes a layer into the ground.)
              T0.push(R), G.push({ t, g: Math.max(0, h - 1) - y });
              break;
            }
          if (T0.length < 2) continue;
          // Both towers are alike: as wide as the narrower one.
          const least = Math.min(G[0].t, G[1].t);
          if (G[0].t != G[1].t) {
            const g = G[0].t > least ? 0 : 1,
              cut = G[g].t - least,
              e = least > 6 ? 5 : 3,
              R = T0[g],
              n = l == 'x' ? 1 : 0;
            g ? (R[n + 2] -= cut) : (R[n] += cut);
            (R[1 - n] = (l == 'x' ? x : z) - e), (R[3 - n] = (l == 'x' ? x : z) + e);
            G[g].t = least;
          }
          const lk = story.townLook && !areaAt(i).home && !areaAt(Math.min(S.length - 1, i + 30)).home ? look : townLook,
            L0 = dressed('tower', lk, 7).look,
            k0 = F.kit(L0);
          gateParts(k0, L0, w, G);
          const X = l == 'x' ? x : s0,
            Z = l == 'x' ? s0 : z,
            parts = l == 'x' ? k0.parts : k0.parts.map((q) => turnPart(q, 1)),
            out = move(parts, X, y, Z);
          if (hits(out, blockedObj)) continue;
          const s = claim({ build: { kind: 'gate', parts }, x: X, z: Z, k: 0, h: y, hs: G.map((q) => y + q.g), rects: T0, name: 'Gate', why: 'the road goes through it into ' + (AREAS[areaAt(Math.min(S.length - 1, i + 20)).name].label ?? 'the next place').replace('The', 'the'), group: 'gate' });
          gatesAt.push({ x, z, s, l, y, i, color: L0.stone, ends: T0 });
          // The wall's line is kept free of houses and woods.
          for (const g of [0, 1]) {
            const R = T0[g],
              o1 = g ? 1 : -1;
            for (let u = 0; u < 40; u++) for (let v = -3; v < 3; v++) {
              const q = l == 'x' ? at(x + v, (o1 > 0 ? R[3] : R[1] - 1) + o1 * u) : at((o1 > 0 ? R[2] : R[0] - 1) + o1 * u, z + v);
              if (q >= 0 && !kept[q]) kept[q] = 3;
            }
          }
          answered(/gate|arch|wall/i);
          break;
        }
      }
    }
    // Along x, over a road from z = 0 to w: a tower on both sides (sides: how wide, and its ground under the road's level), an
    // arch from one to the other, and what the look puts on top.
    function gateParts(k, Lk, w, sides) {
      const flat = Lk.roofs == 'flat' || sides[0].t < 10 || ['castle', 'marble', 'sandstone'].includes(F.lookName(Lk)),
        stone = Lk.stone,
        a = -2,
        b = w + 2,
        H = 15;
      const upright = B.solid('Block', [1, 4, 4]),
        across1 = B.solid('Block', [4, 4, 1]);
      sides.forEach(({ t, g }, i) => {
        const z0 = i ? b : a - t,
          e = t > 6 ? 5 : 3,
          V = H - g - 1,
          slit = [{ type: 'side', u: 4, v: 8 - g }];
        if (t > 6) k.body({ x0: -5, z0, x1: 5, z1: z0 + 10, y0: g, V, trim: V - 1, front: slit, back: slit }, { ...Lk, wall: flat ? Lk.wall : stone });
        else k.box(-e, g, z0, e, H, z0 + t, stone);
        if (flat) {
          k.box(-e - 1, H, z0 - 1, e + 1, H + 1, z0 + t + 1, stone);
          for (const u of [0, t - 2]) {
            for (const x of [-e - 1, e]) k.put(upright, x, H - 1, z0 - 1 + u, stone);
            for (const z of [z0 - 1, z0 + t]) k.put(across1, -e - 1 + (u ? 2 * e - 2 : 0), H - 1, z, stone);
          }
        } else k.cap(-5, z0, 10, H + 1, Lk, 'rod');
      });
      for (let x = -3; x < 3; x++) for (const e of [0, 1]) k.put(B.solid('BlockInnerCorner', [1, 4, 4], [[0, 1, e], [0, 0, e], [0, 1, 1 - e]], [[0, 0, 1 - e]]), x, 5, e ? b - 4 : a, stone);
      k.box(-3, 9, a, 3, 11, b, stone);
      // A banner in the colour of the map's roofs over the arch (a black one would look like a hole).
      const m = (a + b) >> 1;
      if (roofC != stone && roofC != C.black) for (const o of [1, -1]) for (const i of [-1, 0, 1]) k.side(2, o, 3 * o).boardV(m + i, 9, 4, roofC);
      if (flat) for (const x of [-3, 2]) for (const z of F.run(a, b, 7)) k.put(upright, x, 9, Math.min(z + 1, b - 4), stone);
      else k.gable(2, [-5, 5], [a, b], 10, Lk, { ends: ['open', 'open'] });
    }
    // ---- the script's things ----
    // Main things are built before water and village, on level ground the land rises to by itself (so they need no hill of
    // their own); all others take their ground now and are built on the finished land (setPieces).
    const KNOWN = { keep: 'castle', citadel: 'castle', minaret: 'tower' }, // the stories' words for them
      ON_LAND = new Set(['foot', 'stack', 'island', 'way']), // may reach into what stands already
      BIGGER = new Set(['main', 'chain', 'skyline']),
      ordered = []; // {o, R: its ground} still to be built
    const plain2 = (o) => ({ ...o, stone: look.stone, roof: roofOf(look), accent: look.cloth, leaf: leafC });
    const groundOf = (o) => {
      const [a, b] = (o.k ?? 0) % 2 ? [o.w, o.d] : [o.d, o.w]; // (d runs along the way it looks)
      return [Math.floor(o.x - a / 2), Math.floor(o.z - b / 2), Math.ceil(o.x + a / 2), Math.ceil(o.z + b / 2)];
    };
    const takenIn = (R, most = 0) => {
      let n = 0;
      for (let x = R[0]; x < R[2]; x++) for (let z = R[1]; z < R[3]; z++) if (at(x, z) < 0 || kept[at(x, z)] || c.rules?.stays(x, z)) n++;
      return n > most;
    };
    const mains0 = new Set(); // the groups whose main thing stands
    // Some parts take only the game's first four colours.
    const own4 = (ps) => (ps.forEach((p) => p.id < 1000 && !root.TM.autodeco.engine.okColour(p.id, p.color) && (p.color = 1)), ps);
    // The road ends at something: a tall building of the place on the line of the last stretch, where the script has none there.
    const ENDS = {
      wild: [['rock', 34, 20, 34, 420], ['tree', 20, 20, 30, 450]], wildSand: [['rock', 34, 20, 34, 420]], castle: [['tower', 16, 16, 40, 520], ['keep', 22, 22, 36, 1000]],
      sandstone: [['minaret', 18, 14, 36, 340], ['temple', 26, 22, 26, 600]], adobe: [['minaret', 18, 14, 36, 340], ['temple', 26, 22, 26, 600]], marble: [['temple', 26, 24, 28, 700], ['tower', 16, 16, 40, 520]],
      east: [['pagoda', 23, 25, 40, 1100]], harbour: [['lighthouse', 20, 22, 42, 620], ['tower', 16, 16, 40, 520]], timber: [['church', 18, 24, 32, 700], ['tower', 16, 16, 40, 520]], alpine: [['church', 18, 24, 32, 700], ['tower', 16, 16, 40, 520]],
    };
    function lastOne(mains) {
      const n = S.length,
        e = S[n - 1],
        [hx, hz] = [e.hx, e.hz];
      const out = [], // the places in the order of their worth; the first one it can really be built on is taken
        beside = [];
      if (n < 60 || e.air || Math.hypot(hx, hz) < 0.7) return out;
      for (const m of mains) {
        const a = (m.x - e.x) * hx + (m.z - e.z) * hz,
          b = Math.abs((m.x - e.x) * -hz + (m.z - e.z) * hx);
        if (a > 8 && a < 110 && b < a * 0.25 + 4) return out;
      }
      const k = Math.abs(hx) >= Math.abs(hz) ? (hx > 0 ? 2 : 0) : hz > 0 ? 1 : 3; // its front to who comes
      const has = new Set(mains.map((m) => m.what));
      for (const [what, w, d, h, parts] of [...(ENDS[story.look] ?? ENDS.castle)].sort((a, b) => has.has(a[0]) - has.has(b[0])))
        for (let far = 14 + d / 2; far < 72; far += 3)
          for (const off of [0, 3, -3, 6, -6]) {
            const x = Math.round(e.x + hx * far - hz * off),
              z = Math.round(e.z + hz * far + hx * off),
              R = groundOf({ x, z, w: w + 4, d: d + 4, k });
            if (!within(...R) || takenIn(R)) continue;
            let near = 99;
            for (const [u, v] of [[R[0], R[1]], [R[0], R[3]], [R[2], R[1]], [R[2], R[3]], [x, z]]) near = Math.min(near, grid.dist[at(u, v)] ?? 0);
            if (near < 5) continue;
            const g = level([R]);
            // (One this tall right beside another stretch of the road fills the view with its feet: such a place comes last.)
            (near < h * 0.3 ? beside : out).push({ what, w, d, h, x, z, k, y: Math.floor(Math.max(g, Math.min(e.y - 1, g + 12))), role: 'main', name: 'the ' + what + ' at the end', group: 'end', look: story.look, theme: themeName, seed: r.int(1, 1e9), stock: !!stock, parts, last: e });
          }
      return [...out, ...beside].slice(0, 24);
    }
    function staged() {
      if (!script) return;
      script.orders.splice(script.orders.findLastIndex((o) => o.role == 'main') + 1, 0, ...lastOne(script.orders.filter((o) => o.role == 'main')));
      for (const o of script.orders) {
        if (o.role != 'main') continue;
        if (o.last && mains0.has('end')) continue;
        const name = KNOWN[o.what] ?? o.what;
        if (keptNames.has(name) || c.wish?.no.has(name) || c.wish?.no.has(o.what)) continue;
        const R = groundOf(o);
        if (!within(...R) || takenIn(R)) continue;
        planned(o.name ?? o.what);
        const h = Math.max(1, Math.min(Math.max(o.y, level([R])), ...[0, 1, 2, 3].map((e) => ceilOf(at(e & 1 ? R[0] : R[2] - 1, e & 2 ? R[1] : R[3] - 1), e & 1 ? R[0] : R[2] - 1, e & 2 ? R[1] : R[3] - 1)))),
          made = (least) => Stage.make({ ...plain2(o), fine: least, y: h, ground: () => h, blocked: (x, y, z) => {
            const k = K(x, y, z);
            // (What stands behind the finish may stand where the boards before it are read: it is what is seen there.)
            return o.last && sight.has(k) ? T.occ.has(k) || driven.has(k) || corridor.has(k) : blockedObj(k);
          } }),
          got = made(fine.least) ?? (fine.least ? made() : null); // (what stands with middling stones stands at every level)
        if (!got) continue;
        const [x0, , z0, x1, , z1] = got.box,
          G = [[x0, z0, x1, z1]];
        if (takenIn(G[0])) continue;
        claim({ build: { kind: name, parts: own4(got.parts).map((p) => turnPart({ ...p, x: p.x - Math.round(o.x), y: p.y - h, z: p.z - Math.round(o.z) }, (4 - o.k) % 4)) }, x: Math.round(o.x), z: Math.round(o.z), k: o.k, h, rects: G, name, why: o.last ? 'the end of the road: the last stretch leads up to it' : 'what the map is about: the road looks at it again and again', staged: true });
        // Between the finish and what stands behind it the view stays open.
        if (o.last) for (let q = 0; q < N; q++) {
          const x = GX + (q % GW) - o.last.x,
            z = GZ + Math.floor(q / GW) - o.last.z,
            a = x * o.last.hx + z * o.last.hz;
          if (a < 0 || a > Math.hypot(o.x - o.last.x, o.z - o.last.z) || Math.abs(x * -o.last.hz + z * o.last.hx) > 8) continue;
          if (!kept[q]) kept[q] = 3;
          HF[q] = Math.min(HF[q], Math.max(1.3, o.last.y + 1));
        }
        mains0.add(o.group);
        story.main = (story.main ?? []).filter((k) => k != name);
      }
      if (!homesFirst) reserve();
    }
    // Who asks for a village, or is told of one, gets it before the gates have their ground.
    const homesFirst = !!(c.wish?.want?.has('village') || c.wish?.want?.has('house') || story.needs?.includes('village'));
    function reserve() {
      if (!script) return;
      const no = c.wish?.no ?? new Set(),
        without = (o) => no.has(o.what) || (no.has('trees') && (o.what == 'clump' || o.what == 'avenue' || o.what == 'fringe' || o.form == 'trees' || o.form == 'vines')) || (no.has('house') && (['house', 'annex', 'chapel', 'well', 'market', 'shrine'].includes(o.what) || (o.role == 'skyline' && o.what != 'ridge')));
      for (const o of script.orders) {
        if (without(o)) continue;
        if (o.role == 'main' || (o.role == 'lesser' && !mains0.has(o.group) && ['foot', 'stack', 'annex', 'way', 'wall'].includes(o.what))) continue;
        if (o.what == 'foot' || (o.what == 'stack' && o.role == 'lesser')) continue; // the land is their hill
        if (o.what == 'backing') continue; // the hill behind a wall is the land's (tm_autodeco_blend.js)
        const R = o.path ? null : groundOf(o);
        if (R && (!within(...R) || (o.role != 'chain' && takenIn(R)))) continue;
        ordered.push({ o, R });
        // The great ones keep their ground free of houses and woods; small ones come where it is free at the end.
        if (R && BIGGER.has(o.role)) for (let x = R[0]; x < R[2]; x++) for (let z = R[1]; z < R[3]; z++) if (at(x, z) >= 0 && !kept[at(x, z)]) kept[at(x, z)] = 3;
        if (o.role == 'skyline') pads.push({ x0: R[0], z0: R[1], x1: R[2], z1: R[3], h: Math.max(1, o.y) });
      }
    }
    // Only what is held by the ground, the road or something that stands already, itself or by way of its neighbours (tile
    // beside tile): along a pipe's lip a few bays can be left with nothing under them and no wall to lean on.
    function held(ps, top, objs) {
      const by = new Map(),
        tiles = ps.map((p) => worldTiles(p)),
        firm = new Set(),
        todo = [],
        take = (i) => firm.has(i) || (firm.add(i), todo.push(i));
      const round9 = (t, look) => {
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) if (look(K(Math.floor(t[0]) + a, Math.floor(t[1]) + b, Math.floor(t[2]) + d))) return true;
        return false;
      };
      tiles.forEach((ts, i) => ts.forEach(([x, y, z]) => {
        const k = K(Math.floor(x), Math.floor(y), Math.floor(z));
        by.has(k) ? by.get(k).push(i) : by.set(k, [i]);
      }));
      tiles.forEach((ts, i) => ts.some((t) => t[1] <= top(Math.floor(t[0]), Math.floor(t[2])) || round9(t, (k) => T.occ.has(k) || objs.has(k))) && take(i));
      while (todo.length && firm.size < ps.length) for (const t of tiles[todo.pop()]) round9(t, (k) => void by.get(k)?.forEach(take));
      return firm.size == ps.length ? ps : ps.filter((p, i) => firm.has(i));
    }
    // Builds them on the finished land.
    const spare = []; // columns kept free for what low precision leaves out
    function setPieces(objs) {
      const homes2 = things.some((t) => t.group == 'village' && !t.gone);
      let tooDeep = false;
      for (const { o, R } of ordered) {
        const small = !BIGGER.has(o.role) && R;
        if (small && takenIn(R)) continue;
        if (!fine.small && (o.role == 'lesser' || o.role == 'near')) {
          // Left out: its ground is kept free until the animals have found theirs, so that they are the same ones as with it.
          if (R) for (let x = R[0]; x < R[2]; x++) for (let z = R[1]; z < R[3]; z++) if (at(x, z) >= 0 && !kept[at(x, z)]) (kept[at(x, z)] = 1), spare.push(at(x, z));
          continue;
        }
        if (homes2 && ['house', 'well', 'barn', 'chapel', 'market'].includes(o.what) && things.some((t) => t.group == 'village' && Math.hypot(t.x - o.x, t.z - o.z) < 60)) continue; // (the village has its own)
        const gapOk = ON_LAND.has(o.what) && o.role != 'near',
          top = (x, z) => {
            const q = at(x, z);
            return q < 0 ? 0 : HH[q];
          };
        // Under road that lies on the land no piers are needed.
        if (o.what == 'trestle') {
          const mid = o.path[o.path.length >> 1];
          if (o.path.filter((p) => p.y - top(Math.floor(p.x), Math.floor(p.z)) > 4).length < o.path.length * 0.6 || !mid) continue;
        }
        // What stands far over the land is not built up from it.
        let deep = 0;
        if (R) for (let x = R[0]; x < R[2]; x += 3) for (let z = R[1]; z < R[3]; z += 3) deep = Math.max(deep, o.y - top(x, z));
        const tallLegs = o.role == 'chain' && deep > 18 && ['arch', 'canopy', 'gate', 'ribs'].includes(o.what);
        if (tallLegs && (deep > 60 || tooDeep)) continue; // (each try takes its time)
        const base = o.role == 'skyline' && deep > 10 ? o.y - deep + 4 : o.y;
        const made = (d, other, least) => Stage.make({
          fine: least,
          ...plain2(o), ...other, parts: Math.round((o.parts ?? 300) * (tallLegs ? 3 : 1.5)), x: o.x + d * S[o.i].hx, z: o.z + d * S[o.i].hz, y: small ? top(Math.floor(o.x), Math.floor(o.z)) : base,
          ground: top,
          blocked: (x, y, z) => {
            const k = K(x, y, z);
            return blockedObj(k) || keptTiles.has(k) || (!gapOk && objs.has(k));
          },
        });
        // (What stands with middling stones stands at every level.)
        const build = (d, other) => made(d, other, fine.least) ?? (fine.least ? made(d, other) : null);
        let got = build(0);
        // A passage that cannot stand where the script has it moves a little along the straight.
        if (!got && o.role == 'chain' && !o.path && Stage.why() == 'taken') for (const d of [4, -4, 8, -8, 12, -12, 16, -16]) {
          const p = S[o.i + d];
          if (!p || Math.abs(p.x - S[o.i].x - d * S[o.i].hx) > 0.3 || Math.abs(p.z - S[o.i].z - d * S[o.i].hz) > 0.3 || Math.abs(p.y - S[o.i].y) > 1) continue;
          if ((got = build(d))) break;
        }
        // Nor anywhere near: an arch needs the least room.
        if (!got && o.role == 'chain' && !o.path && ['bridge', 'canopy', 'ribs', 'gallery'].includes(o.what)) got = build(0, { what: 'arch', d: 4 });
        if (got?.box[1] < 0) got = null;
        if (tallLegs && !got) tooDeep = true;
        if (!got) continue;
        const firm = held(got.parts, top, objs);
        if (firm.length < got.parts.length * 0.5) continue;
        got.parts = firm;
        add(own4(firm));
        note(o.name ? o.name[0].toUpperCase() + o.name.slice(1) : o.what, o.x, o.z, { chain: 'the road goes through it', skyline: 'on the horizon, behind the woods', shape: "what the road's own big piece is in this place", near: 'beside the high road' }[o.role] ?? 'what the eye goes to at the end of the stretch');
        for (const p of got.parts) for (const [x, , z] of worldTiles(p)) if (at(x, z) >= 0 && !road[at(x, z)] && !kept[at(x, z)]) kept[at(x, z)] = 1;
      }
    }
    function sites() {
      if (aloft || S.length < 12) return;
      const scale = clamp(S.length / 160, 0.5, 2) * (amount < 0.8 ? 0.6 : amount > 1.2 ? 1.4 : 1),
        shoreOf = lake ? [lake.x, lake.z, lake.R * 0.9, lake.R * 1.3 + 26] : null,
        range = (a) => (a ? [a.i0, a.i1] : null);
      const lead = (x, z) => {
        // Straight ahead of the road before a bend: what a driver looks at longest.
        let v = 0;
        for (const u of L.turns) {
          const p = S[u.i0],
            dx = x - p.x,
            dz = z - p.z,
            d = Math.hypot(dx, dz);
          if (d < 60 && d > 6 && (dx * p.hx + dz * p.hz) / d > 0.88) v = Math.max(v, 4 - d / 20);
        }
        return v;
      };
      // From how many tenths of the route it is ahead of the driver: the landmark is seen again and again.
      const again = (x, z) => {
        const from = new Set();
        for (let i = 0; i < S.length; i += 4) {
          const dx = x - S[i].x,
            dz = z - S[i].z,
            d = Math.hypot(dx, dz);
          if (d > 8 && d < 130 && (dx * S[i].hx + dz * S[i].hz) / d > 0.55) from.add(Math.floor((i * 10) / S.length));
        }
        return from.size;
      };
      const height = (x, z) => HF[at(x, z)] - smoothNear[at(x, z)];
      const home = (x, z) => things.filter((t) => t.group == 'village').reduce((d, t) => Math.min(d, Math.hypot(t.x - x, t.z - z)), 120); // how far the village is
      const mains = (list) => {
       for (const kind of list) {
        const area = areaOf(kind),
          big = BIG.has(kind),
          score = (x, z) => lead(x, z) + again(x, z) * 0.9 + (lake && !big ? -Math.max(0, Math.hypot(x - lake.x, z - lake.z) - lake.R) * (kind == 'lighthouse' ? 0.5 : 0.05) : 0) - (kind == 'church' ? Math.max(0, home(x, z) - 26) * 0.3 : 0) + (big || kind == 'windmill' || kind == 'pagoda' ? Math.min(8, height(x, z)) * 0.3 : 0) - (big ? Math.max(0, grid.dist[at(x, z)] - 28) * 0.4 : 0),
          o2 = { gap: big ? 3 : 5, near: big ? 20 : 16, tries: big ? 2400 : 420, score, rise: big ? 3 : kind == 'pagoda' || kind == 'lighthouse' ? 2 : 1, why: 'what the map is about: the road looks at it again and again' };
        const place = (o3) => [0, 1, 2].some((v) => site(build(kind, look, 1, v), o3)); // (each draw has another form, narrower or not so deep)
        const own = c.rules?.along(kind); // (the part of the drive he named)
        if (own) {
          place({ ...o2, near: big ? 30 : 24, tries: 2400, along: own });
          continue;
        }
        place({ ...o2, along: range(area) }) || place(o2) || (big && !story.far?.some((k) => k == 'tower' || k == 'temple') && site(build('tower', look, 1, 9), { gap: 5, along: range(area), score, rise: 2, why: 'a tower where the road looks at it longest' }));
       }
      };
      // The castle takes its ground first, then the gates, then the village; what stands at the village comes after that.
      mains((story.main ?? []).filter((k) => BIG.has(k)));
      if (!script?.orders.some((o) => o.role == 'chain')) gates();
      if (story.town?.length) village();
      if (homesFirst) reserve();
      mains((story.main ?? []).filter((k) => !BIG.has(k)));
      for (const kind of (story.far ?? []).concat(scale > 1.4 ? (story.far ?? []).filter((k) => MANY.has(k)) : [])) {
        // One tall thing to steer by is enough: a second tower only a long way off, or when the player asked for it.
        if (script && TALL.has(kind) && !c.wish?.want.has(kind)) continue; // (the script has the landmarks)
        const tall = kind == 'tower' && !c.wish?.want.has('tower') ? things.filter((t) => TALL.has(t.name)) : [];
        if (tall.length && scale <= 1.4) continue;
        const b = build(kind, story.townLook && kind != 'tower' ? townLook : look, 1, things.length),
          area = areaOf(kind),
          high2 = kind == 'windmill' || kind == 'tower',
          o2 = { gap: 4, score: (x, z) => (tall.some((t) => Math.hypot(t.x - x, t.z - z) < 130) ? -Infinity : 0) + lead(x, z) * 0.6 + again(x, z) * 0.3 + (high2 ? Math.min(8, height(x, z)) * 0.3 : 0) + apart(x, z, 44, (t) => t.group != 'village'), rise: high2 ? 2 : 0, why: 'on its own in ' + (area?.label.replace('The', 'the') ?? 'the open') };
        const own = c.rules?.along(kind); // (the part of the drive he named)
        if (own && things.some((t) => t.name == kind)) continue;
        const s = own ? site(b, { ...o2, near: 30, tries: 2400, along: own }) : site(b, { ...o2, along: range(area) }) || site(b, o2) || site(build(kind, story.townLook && kind != 'tower' ? townLook : look, 1, things.length + 1), o2);
        if (s && kind != 'tower' && (kind == 'barn' || kind == 'windmill')) farmland(s);
      }
      for (const kind0 of story.afloat ?? []) {
        // It has water to sail on: a ship on a lake twice its length, else a boat, else nothing.
        const fits = (b) => b && lake && Math.max(b.box[0][1] - b.box[0][0], b.box[2][1] - b.box[2][0]) < lake.R * 1.1,
          b = [kind0, 'boat'].map((k) => (lake ? build(k, look, 1, r.int(0, 1)) : null)).find(c.rules?.sails ? (q) => q : fits);
        if (b && c.rules?.sails) [kind0, 'boat'].some((k) => site(build(k, look, 1, 0), { water: true, gap: 5, near: 40, tries: 1600, facing: () => [r() - 0.5, r() - 0.5], score: (x, z, p) => (sees0(p, x, z) ? 3 : 0) + apart(x, z, 40, (t) => t.group == 'boats'), why: 'on the water', group: 'boats' }));
        else if (b) site(b, { water: true, from: [lake.x, lake.z, 0, lake.R], facing: () => [r() - 0.5, r() - 0.5], why: 'on the lake', group: 'boats' });
      }
      if (fine.homes && people) extra(71, () => homesteads(Math.min(7, Math.round((S.length / fine.homes) * amount))));
    }
    // Houses of their own out in the land where people live anyway, each with its garden or a field.
    const people = !!story.town?.length && !story.ruin && !['house', 'town'].some((w) => c.wish?.no?.has(w));
    function homesteads(n) {
      for (let i = 0; i < n; i++) {
        const s = site(build('house', townLook, 1, 60 + (i % 3)), { gap: 10, near: 22, score: (x, z) => 4 * (woodAt(x, z) < 0.05) + apart(x, z, 30) - 12 * !!script?.orders?.some((o) => Math.hypot(o.x - x, o.z - z) < 24), why: 'a farm of its own', name: 'farmhouse' });
        if (!s) return;
        if (i % 2) farmland(s);
      }
    }
    // Ploughed strips with a fence round them beside a barn or a mill.
    function farmland(s) {
      if (themeName == 'winter' || themeName == 'desert') return;
      refresh(landFree(4));
      let best = null,
        bs = 1e9;
      for (let t = 0; t < 160; t++) {
        const w = r.int(4, 7) * 4,
          d = r.int(4, 6) * 4,
          x = s.x + r.int(-44, 44),
          z = s.z + r.int(-44, 44),
          R = [x, z, x + w, z + d];
        if (!within(...R) || !clear(...R) || things.some((q) => q.rects.some((e) => e[0] < R[2] + 2 && e[2] > R[0] - 2 && e[1] < R[3] + 2 && e[3] > R[1] - 2))) continue;
        const hs = [[x, z], [x + w - 1, z], [x, z + d - 1], [x + w - 1, z + d - 1]].map(([a, b]) => HF[at(a, b)]),
          v = (Math.max(...hs) - Math.min(...hs)) * 6 + Math.hypot(x + w / 2 - s.x, z + d / 2 - s.z) - w * d * 0.03;
        if (v < bs) (bs = v), (best = R);
      }
      if (!best || bs > 60) return;
      const [x0, z0, x1, z1] = best,
        l = x1 - x0 > z1 - z0 ? 0 : 2;
      claim({ build: { kind: 'field', parts: fence(0, 0, x1 - x0, z1 - z0, towards(s.x - (x0 + x1) / 2, s.z - (z0 + z1) / 2)) }, x: x0, z: z0, k: 0, h: level([best]), rects: [best], name: 'Field', why: 'the land the ' + s.name + ' belongs to', at: s, group: s.group });
      strips.push({ R: best, l });
    }
    const strips = []; // fields: {R, l: the axis the furrows run along}
    // A fence just inside the rectangle, open for one piece at the side the turn open looks to.
    function fence(x0, z0, x1, z1, open) {
      const k = B.kit(),
        ps = [],
        sides = [[2, x1 - 0.5, z0, z1, 0], [0, z0 + 0.5, x0, x1, 1], [2, x0 + 0.5, z0, z1, 2], [0, z1 - 0.5, x0, x1, 3]];
      for (const [l, v, a, b, side] of sides) {
        const n = Math.floor((b - a) / 4),
          from = a + Math.floor((b - a - 4 * n) / 2);
        for (let i = 0; i < n; i++) {
          if (side == open && i == n >> 1) continue;
          const u = from + 4 * i;
          if (stock) l == 0 ? k.beam(0, 1, u, 0, Math.floor(v), 4, C.brown) : k.beam(2, 1, Math.floor(v), 0, u, 4, C.brown);
          else ps.push({ id: FENCE, x: l == 0 ? u + 2 : Math.round(v), y: 0, z: l == 0 ? Math.round(v) : u + 2, rot: l == 0 ? 0 : 1, axis: 0, color: 1 });
        }
      }
      return ps.concat(k.parts);
    }
    const FENCE = 5311;

    // Paths: from every door of the village to the road or the nearest path, never straight for long.
    const lane = new Uint8Array(N);
    function paths() {
      const wob = noise(r, 11);
      for (const R of paved.concat(lanes)) for (let x = R[0]; x < R[2]; x++) for (let z = R[1]; z < R[3]; z++) {
        const q = at(x, z);
        if (q >= 0 && !wet[q] && grid.dist[q] >= 1) lane[q] = 1;
      }
      // Furrows: every other four tiles bare earth.
      for (const { R, l } of strips) for (let x = R[0]; x < R[2]; x++) for (let z = R[1]; z < R[3]; z++) if (((l ? x - R[0] : z - R[1]) >> 2) % 2 == 0) lane[at(x, z)] = 1;
      for (const s of ways.concat(things)) {
        if ((s.build || s.was ? (s.gone && !s.was) || s.beast || s.afloat || ['Gate', 'Field', 'gate'].includes(s.name) || s.plaza : !ways.includes(s))) continue;
        const f = FRONT[s.k],
          R = s.rects?.[0];
        let [x, z] = s.door ?? [f[0] ? (f[0] > 0 ? R[2] + 1 : R[0] - 1) : s.x, f[1] ? (f[1] > 0 ? R[3] + 1 : R[1] - 1) : s.z];
        const p = nearest(x, z);
        for (let n = 0; n < 60; n++) {
          const i = at(Math.floor(x), Math.floor(z));
          if (i < 0 || grid.dist[i] < 2.5 || (n > 3 && lane[i])) break;
          let blocked = false;
          for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) {
            const q = at(Math.floor(x) + a, Math.floor(z) + b);
            if (q < 0 || wet[q]) blocked = true;
            else if (!kept[q]) lane[q] = 2;
          }
          if (blocked) break;
          const dx = p.x - x,
            dz = p.z - z,
            d = Math.hypot(dx, dz) || 1,
            w = n < 3 ? 0 : (wob(x, z) - 0.5) * 1.6;
          (x += n < 3 ? f[0] : dx / d - (dz / d) * w), (z += n < 3 ? f[1] : dz / d + (dx / d) * w);
        }
        for (let q = 0; q < N; q++) if (lane[q] == 2) lane[q] = 1;
      }
    }

    // ==== the ground =================================================================================================
    const HH = new Int16Array(N), // the ground's height in layers
      road = new Uint8Array(N), // columns with road the land reaches up to
      closed = new Uint8Array(N), // columns of the finished land: hollow, but closed all round, so nothing has to be filled in under them (beside the engine's earth it closes what is left open)
      laid = new Uint8Array(N), // those of them where the engine has laid the earth already
      sloped = new Uint8Array(N); // columns a slope lies on, over their height
    const nb = [1, -1, GW, -GW];
    // Floor a wide enough way (2 R + 1 tiles) leads to from outside.
    function outside(bare, R) {
      refresh((q) => !bare[q] || roofed[q]);
      const open = new Uint8Array(N),
        seen = new Uint8Array(N),
        queue = [];
      const wide = (i, j) => sum[Math.min(GH, j + R + 1) * (GW + 1) + Math.min(GW, i + R + 1)] - sum[Math.max(0, j - R) * (GW + 1) + Math.min(GW, i + R + 1)] - sum[Math.min(GH, j + R + 1) * (GW + 1) + Math.max(0, i - R)] + sum[Math.max(0, j - R) * (GW + 1) + Math.max(0, i - R)] == 0;
      const go = (i, j) => {
        if (i < 0 || j < 0 || i >= GW || j >= GH || seen[j * GW + i] || !wide(i, j)) return;
        seen[j * GW + i] = 1;
        queue.push(j * GW + i);
      };
      for (let i = 0; i < GW; i++) go(i, 0), go(i, GH - 1);
      for (let j = 0; j < GH; j++) go(0, j), go(GW - 1, j);
      while (queue.length) {
        const q = queue.pop(),
          i = q % GW,
          j = (q - i) / GW;
        go(i + 1, j), go(i - 1, j), go(i, j + 1), go(i, j - 1);
      }
      // Open is every column within R of a place reached: first along the rows, then along the columns.
      const row = new Uint8Array(N);
      for (let j = 0; j < GH; j++)
        for (let i = 0, end = -1; i < GW; i++) {
          if (!seen[j * GW + i]) continue;
          for (let e = Math.max(end + 1, i - R); e <= Math.min(GW - 1, i + R); e++) row[j * GW + e] = 1;
          end = Math.min(GW - 1, i + R);
        }
      for (let i = 0; i < GW; i++)
        for (let j = 0, end = -1; j < GH; j++) {
          if (!row[j * GW + i]) continue;
          for (let e = Math.max(end + 1, j - R); e <= Math.min(GH - 1, j + R); e++) open[e * GW + i] = 1;
          end = Math.min(GH - 1, j + R);
        }
      return open;
    }
    const bareFloor = () => HH.map((h, q) => (!h && !wet[q] && !road[q] && !sloped[q] && !under[q] ? 1 : 0));
    const S0 = root.TM_AUTODECO.stock;
    const under = new Uint8Array(N), // under a bridge, where its feet leave no room
      roofed = new Uint8Array(N); // columns with road or its earth anywhere over them
    // No holes: bare floor that the land and the road close in on (or nearly: bays with a mouth under 17 tiles too)
    // becomes land as well, as high as what is round it. Only the open floor outside and the water stay.
    function fillHoles() {
      const bare = bareFloor(),
        open = outside(bare, 8);
      // From the edges of a hole inwards, each column a little lower than the land beside it, so that big ones become dells.
      let ring = [];
      for (let q = GW; q < N - GW; q++) if (HH[q] && !road[q]) ring.push(q);
      for (let n = 0; ring.length; n++) {
        const next = [];
        for (const q of ring)
          for (const d of nb) {
            const e = q + d;
            if (e < GW || e >= N - GW || !bare[e] || open[e] || HH[e]) continue;
            HH[e] = Math.min(Math.max(1, HH[q] - (n % 3 == 2 ? 1 : 0)), ceilOf(e, GX + (e % GW), GZ + Math.floor(e / GW)));
            bare[e] = 0;
            if (HH[e]) next.push(e);
          }
        ring = next;
      }
      // Loose bits of land that touch neither road nor water nor a site are left out.
      const seen = new Uint8Array(N);
      for (let q0 = GW; q0 < N - GW; q0++) {
        if (seen[q0] || !HH[q0]) continue;
        const piece = [q0];
        let touch = false;
        seen[q0] = 1;
        for (let i = 0; i < piece.length; i++) {
          const q = piece[i];
          touch ||= grid.dist[q] < 6 || !!kept[q] || !!wet[q];
          for (const d of nb) {
            const e = q + d;
            if (e >= GW && e < N - GW && !seen[e] && (HH[e] || wet[e])) (seen[e] = 1), piece.push(e);
          }
        }
        if (!touch && piece.length < 500) for (const q of piece) HH[q] = 0;
      }
    }
    // No pits: a hollow two or more layers deep with no way out is filled to its edge. Water, road, what is built on level
    // ground and columns the ground must stay low in are ways out.
    function fillPits() {
      const F = new Int16Array(N),
        drain = new Uint8Array(N);
      for (let q = 0; q < N; q++) {
        const i = q % GW;
        if (i < 2 || q < 2 * GW || i >= GW - 2 || q >= N - 2 * GW || road[q] || wet[q] || kept[q] == 1 || under[q]) drain[q] = 1;
      }
      const top = (q) => HH[q] + (sloped[q] ? 1 : 0);
      for (let t = 0; t < 6; t++) {
        const by = [];
        F.fill(-1);
        const push = (q, v) => ((F[q] = v), (by[v] ??= []).push(q));
        for (let q = 0; q < N; q++) if (drain[q]) push(q, top(q));
        for (let v = 0; v < by.length; v++)
          for (let n = 0; n < (by[v]?.length ?? 0); n++) {
            const q = by[v][n];
            for (const d of nb) {
              const e = q + d;
              if (e >= 0 && e < N && F[e] < 0) push(e, Math.max(v, top(e)));
            }
          }
        let again = false;
        for (let q = 0; q < N; q++)
          if (!drain[q] && F[q] >= top(q) + 2 && (sloped[q] || ceilOf(q, GX + (q % GW), GZ + Math.floor(q / GW)) < Math.min(F[q], top(q) + 2))) (drain[q] = 1), (again = true);
        if (!again) break;
      }
      for (let q = 0; q < N; q++) if (!drain[q] && F[q] >= top(q) + 2) HH[q] = Math.min(F[q], ceilOf(q, GX + (q % GW), GZ + Math.floor(q / GW)));
    }
    // No posts: land that stands over what is round it on less than seven tiles comes down to two layers over that.
    function cutPosts() {
      const run = (src, step, lines, len, next, pick) => {
        const out = new Int16Array(N);
        for (let l = 0; l < lines; l++)
          for (let i = 0; i < len; i++) {
            let v = src[l * next + i * step];
            for (let d = Math.max(0, i - 3); d <= Math.min(len - 1, i + 3); d++) v = pick(v, src[l * next + d * step]);
            out[l * next + i * step] = v;
          }
        return out;
      };
      const lo = (a, b) => (a < b ? a : b),
        hi = (a, b) => (a > b ? a : b),
        both = (s, pick) => run(run(s, 1, GH, GW, GW, pick), GW, GW, GH, 1, pick),
        open = both(both(HH.map((h, q) => h + (sloped[q] ? 1 : 0)), lo), hi);
      for (let q = 0; q < N; q++) if (HH[q] > open[q] + 2 && !road[q] && !kept[q] && !sloped[q] && !(wallOf[q] >= 0 && grid.dist[q] < 20)) HH[q] = open[q] + 2;
    }
    // Beside road on the floor there is no room for a whole layer: the ground rises from the road's edge in a slope.
    const D4 = [[0, -1, 0], [-1, 0, 1], [0, 1, 2], [1, 0, 3]]; // where the high side of a slope is, and the turn for it
    // Whether the floor layer of a column is out of the way of the car: not where it drove, nor close by where the route
    // comes down through the air or runs along road on its side.
    const lowWay = new Set();
    for (const p of S)
      if (p.y < (p.air ? 2.4 : 3.5))
        for (let a = -3; a <= 3; a++)
          for (let b = -3; b <= 3; b++) lowWay.add(K2(Math.floor(p.x) + a, Math.floor(p.z) + b));
    const floorFree = (q) => {
      const x = GX + (q % GW),
        z = GZ + Math.floor(q / GW),
        k = K(x, 0, z);
      return inside(x, z) && !T.occ.has(k) && !driven.has(k) && !sight.has(k) && !(lowWay.has(K2(x, z)) && (flown.has(k) || faces.has(k)));
    };
    // The main game's straight road is narrower than its tiles: along its edges two thirds of a tile stay bare. There the
    // slope starts under the edge of the deck. [columns of the piece that are such an edge, by its number]
    const edges = new Set();
    {
      const side = (x) => [-2, -1, 0, 1].map((z) => [x, z]),
        EDGE = { Straight: [-2, 1], Start: [-2, 1], Checkpoint: [-2, 1], Finish: [-2, 1], StraightWide: [1], StartWide: [-2, 5], CheckpointWide: [-2, 5], OuterCornerWide: [-2] },
        byId = new Map(Object.entries(EDGE).map(([n, xs]) => [S0[n], xs.flatMap(side)])),
        full = new Set();
      for (const i of new Set(T.road.values())) {
        const p = T.parts[i];
        if (p.y || p.axis || p.x % 1 || p.z % 1 || p.rot % 1) continue;
        const own = new Set((byId.get(p.id) ?? []).map(([x, z]) => {
          for (let t = 0; t < (p.rot || 0); t++) [x, z] = [z, -x - 1];
          return K2(x + p.x, z + p.z);
        }));
        for (const [x, , z] of worldTiles(p)) (own.has(K2(x, z)) ? edges : full).add(K2(x, z));
      }
      for (const k of full) edges.delete(k);
    }
    function verges() {
      const flat = (q) => road[q] && T.roadCols.get(K2(GX + (q % GW), GZ + Math.floor(q / GW)))[0] == 0;
      const free = (q) => !road[q] && !wet[q] && !sloped[q] && !kept[q] && !lane[q] && !bridgeCols.has(K2(GX + (q % GW), GZ + Math.floor(q / GW))) && !groundTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW)));
      for (const inRoad of [true, false])
       for (const [dx, dz, rot] of D4)
        for (let j = 6; j < GH - 6; j++)
          for (let i = 6; i < GW - 6; i++) {
            const q = j * GW + i,
              edgeOf = (e) => road[e] && !sloped[e] && edges.has(K2(GX + (e % GW), GZ + Math.floor(e / GW)));
            if (inRoad ? !edgeOf(q) || road[q + dz * GW + dx] : HH[q] || !free(q) || !flat(q - dz * GW - dx)) continue;
            const i0 = dx < 0 ? i - 3 : i,
              j0 = dz < 0 ? j - 3 : j;
            let ok = true,
              edge = 0;
            for (let b = 0; b < 4 && ok; b++)
              for (let a = 0; a < 4 && ok; a++) {
                const e = (j0 + b) * GW + i0 + a,
                  row = dx ? Math.abs(i0 + a - i) : Math.abs(j0 + b - j);
                ok = !row && inRoad ? edgeOf(e) && !sight.has(K(GX + i0 + a, 0, GZ + j0 + b)) : free(e) && (row > (inRoad ? 1 : 0) ? ceilOf(e, GX + i0 + a, GZ + j0 + b) >= 1 : floorFree(e));
                if (!row && flat(e - dz * GW - dx)) edge++;
                if (row == 3) ok &&= HH[e + dz * GW + dx] >= 1;
              }
            if (!ok || edge < 3) continue;
            slope('BlockSlopeUp', i0, j0, 0, rot, theme.ground, () => 0);
          }
    }
    // Floor that stays open (what the driver looks through at a corner) is no pit with walls: the land comes down to it in
    // slopes wherever its edge runs straight for a block's width and there is land enough behind.
    function soften() {
      const land = (q) => HH[q] > 0 && !sloped[q],
        one = (q) => HH[q] == 1 && !sloped[q] && !road[q] && !kept[q] && !lane[q] && !wet[q] && !groundTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW))),
        bare = (q) => !HH[q] && !sloped[q] && !wet[q] && !under[q];
      // Whether a block still fits over column q without taking in the cell at (i0, j0).
      const holds = (q, i0, j0) => {
        for (let e = 0; e < 16; e++) {
          const i = (q % GW) - (e & 3),
            j = Math.floor(q / GW) - (e >> 2);
          if (i < i0 + 4 && i + 4 > i0 && j < j0 + 4 && j + 4 > j0) continue;
          let ok = true;
          for (let f = 0; f < 16 && ok; f++) ok = land((j + (f >> 2)) * GW + i + (f & 3));
          if (ok) return true;
        }
        return false;
      };
      for (let j = 8; j < GH - 8; j++)
        for (let i = 8; i < GW - 8; i++) {
          const q = j * GW + i;
          if (grid.dist[q] > 14 || !one(q)) continue;
          for (const [dx, dz, rot] of D4) {
            if (!bare(q - dz * GW - dx)) continue;
            const i0 = dx < 0 ? i - 3 : i,
              j0 = dz < 0 ? j - 3 : j;
            let ok = true;
            for (let e = 0; e < 16 && ok; e++) {
              const a = i0 + (e & 3),
                b = j0 + (e >> 2),
                p = b * GW + a,
                row = dx ? Math.abs(a - i) : Math.abs(b - j);
              ok = one(p) && (row || bare(p - dz * GW - dx)) && (row < 3 || land(p + dz * GW + dx));
            }
            for (let b = j0 - 3; b < j0 + 7 && ok; b++)
              for (let a = i0 - 3; a < i0 + 7 && ok; a++) {
                const p = b * GW + a;
                ok = (a >= i0 && a < i0 + 4 && b >= j0 && b < j0 + 4) || !land(p) || laid[p] || holds(p, i0, j0);
              }
            if (!ok) continue;
            slope('BlockSlopeUp', i0, j0, 0, rot, theme.ground, () => 0);
            break;
          }
        }
    }
    // A slope on the 4 by 4 cell at (i0, j0), its foot at layer h. at(a, b): how high over h things may stand on it.
    const slopeParts = [];
    function slope(name, i0, j0, h, rot, colour, up) {
      slopeParts.push([o(name, GX + i0 + 2, h, GZ + j0 + 2, rot, 0, colour), i0, j0, h, up]);
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) (HH[(j0 + b) * GW + i0 + a] = h), (sloped[(j0 + b) * GW + i0 + a] = 1);
    }
    // Rolling land: where no cliffs are, the land is laid out on whole cells of 4 by 4 tiles whose corners are at even
    // layers, no more than two apart, so that slopes and their corner pieces close it to one surface.
    const patchOf = new Uint8Array(N); // cells of the land's second colour
    function roll() {
      const W = Math.floor(GW / 4),
        H = Math.floor(GH / 4),
        ok = new Uint8Array(W * H),
        V = new Int16Array((W + 1) * (H + 1)).fill(-1),
        raw = new Float32Array(V.length);
      for (let b = 1; b < H - 1; b++)
        for (let a = 1; a < W - 1; a++) {
          const x = GX + a * 4,
            z = GZ + b * 4;
          let good = NN.cliff(x + 2, z + 2) >= story.land[1] * own.cliffs[(b * 4 + 2) * GW + a * 4 + 2] * 0.72 - 0.05,
            any = 0;
          for (let j = 0; j < 4 && good; j++)
            for (let i = 0; i < 4 && good; i++) {
              const q = (b * 4 + j) * GW + a * 4 + i;
              good = !road[q] && !rimmed[q] && !wet[q] && !lane[q] && !kept[q] && !sloped[q] && grid.dist[q] >= 5 && toWater[q] > 2.5 && !(wallOf[q] >= 0 && grid.dist[q] < 20) && !bridgeCols.has(K2(x + i, z + j)) && ceilOf(q, x + i, z + j) >= HH[q] + 2;
              any += HH[q] ? 1 : 0;
            }
          if (good && any) ok[b * W + a] = 1;
        }
      // A slope or two between level ground would only be a wedge in the way: it takes a hill's worth of them.
      const seen = new Uint8Array(W * H);
      for (let c0 = 0; c0 < W * H; c0++) {
        if (!ok[c0] || seen[c0]) continue;
        const part = [c0];
        seen[c0] = 1;
        for (const c of part) for (const d of [1, -1, W, -W]) if (ok[c + d] && !seen[c + d]) (seen[c + d] = 1), part.push(c + d);
        if (part.length < 8) for (const c of part) ok[c] = 0;
      }
      const four = (a, b) => [b * (W + 1) + a, b * (W + 1) + a + 1, (b + 1) * (W + 1) + a + 1, (b + 1) * (W + 1) + a]; // NW NE SE SW
      for (let b = 1; b < H - 1; b++)
        for (let a = 1; a < W - 1; a++) {
          if (!ok[b * W + a]) continue;
          for (const v of four(a, b)) {
            if (V[v] >= 0) continue;
            const i = (v % (W + 1)) * 4,
              j = Math.floor(v / (W + 1)) * 4;
            let s = 0,
              n = 0,
              rim = false;
            for (let y = -2; y < 2; y++)
              for (let x = -2; x < 2; x++) {
                const q = (j + y) * GW + i + x;
                if (road[q]) continue;
                if (HH[q]) (s += HH[q]), n++;
                else if (!wet[q] && !sloped[q]) rim = true;
              }
            raw[v] = !n || (rim && s / n < 5.5) ? 0 : Math.max(1, s / n);
            V[v] = 0;
          }
        }
      // Evened out first, so that hills are broad and not pleated. A raised part is at least two cells wide, and so is a
      // hollow: corner pieces side by side on a slant would make a row of teeth.
      const W1 = W + 1,
        around = [-1, 1, -W1, W1],
        squares = [];
      for (let b = -2; b <= 0; b++) for (let a = -2; a <= 0; a++) squares.push([0, 1, 2, W1, W1 + 1, W1 + 2, 2 * W1, 2 * W1 + 1, 2 * W1 + 2].map((d) => d + b * W1 + a));
      for (let t = 0; t < 2; t++) {
        const was = raw.slice();
        for (let v = 0; v < V.length; v++) {
          if (V[v] < 0 || !was[v]) continue;
          let s = 2 * was[v],
            n = 2;
          for (const d of around) if (V[v + d] >= 0) (s += was[v + d]), n++;
          raw[v] = Math.max(1, s / n);
        }
      }
      for (let v = 0; v < V.length; v++) if (V[v] >= 0) V[v] = raw[v] ? Math.max(2, 2 * Math.round(raw[v] / 2)) : 0;
      const even = (a, b) => {
        const was = V.slice();
        for (let v = 0; v < V.length; v++) {
          if (was[v] < 0) continue;
          let r = null;
          for (const s of squares) {
            let m = null;
            for (const d of s) {
              const e = was[v + d];
              if (e >= 0) m = m == null ? e : a(m, e);
            }
            r = r == null ? m : b(r, m);
          }
          V[v] = r;
        }
      };
      even(Math.min, Math.max), even(Math.max, Math.min);
      // Never more than two layers between the corners of a cell, and no saddles.
      for (let n = 0, again = true; again && n < 60; n++) {
        again = false;
        for (let t = 0; t < W * H; t++) {
          const c = n % 2 ? W * H - 1 - t : t;
          if (!ok[c]) continue;
          const f = four(c % W, Math.floor(c / W)),
            lo = Math.min(...f.map((v) => V[v]));
          for (const v of f) if (V[v] > lo + 2) (V[v] = lo + 2), (again = true);
          if (V[f[0]] == V[f[2]] && V[f[1]] == V[f[3]] && V[f[0]] != V[f[1]]) for (const v of f) V[v] > lo && ((V[v] = lo), (again = true));
        }
      }
      const patch = SOILS.patch;
      for (let b = 1; b < H - 1; b++)
        for (let a = 1; a < W - 1; a++) {
          if (!ok[b * W + a]) continue;
          const h = four(a, b).map((v) => V[v]),
            lo = Math.min(...h),
            top = h.map((v) => v > lo),
            n = top.filter(Boolean).length,
            x = GX + a * 4 + 2,
            z = GZ + b * 4 + 2,
            // The ground is one colour, but for the fallen leaves under autumn's woods.
            other = lo + n > 0 && themeName == 'autumn' && woodAt(x, z) > 0.03;
          for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) (HH[(b * 4 + j) * GW + a * 4 + i] = lo), other && (patchOf[(b * 4 + j) * GW + a * 4 + i] = 1);
          if (!n || n == 4) continue;
          const turn = [0, 3, 2, 1]; // the turn that brings a piece's NW corner to NW, NE, SE, SW
          let name, rot, up;
          if (n == 1) (name = 'BlockSlopedUpOuterCorner'), (rot = turn[top.indexOf(true)]), (up = (u, v) => (Math.max(u, v) < 2 ? 1 : 0));
          else if (n == 3) (name = 'BlockSlopedUpInnerCorner'), (rot = turn[(top.indexOf(false) + 2) % 4]), (up = (u, v) => (Math.min(u, v) < 2 ? 1 : 0));
          else (name = 'BlockSlopedUp'), (rot = top[0] && top[1] ? 0 : top[0] && top[3] ? 1 : top[2] && top[3] ? 2 : 3), (up = (u, v) => (v < 2 ? 1 : 0));
          // up is told in the piece's own directions: turn the column back to them.
          slope(name, a * 4, b * 4, lo, rot, other ? patch : theme.ground, (i, j) => {
            for (let t = 0; t < rot; t++) [i, j] = [3 - j, i];
            return up(i, j);
          });
        }
    }
    // ---- smooth land ----
    // One of the big curved pieces over a cell 4 wide and 4 or 8 long whose low corner is (i0, j0), its foot at layer h, rising
    // the way D4[n] says. Up starts flat and gets steeper, Down starts steep and ends flat; the long ones rise two layers.
    function curve(name, i0, j0, h, n) {
      const long = name.endsWith('Long'),
        down = name.includes('Down'),
        [dx, dz, rot] = D4[n],
        mid = (d) => (!long ? 2 : d < 0 ? 6 : 2);
      const p = o(name, GX + i0 + (dx ? mid(dx) : 2), h, GZ + j0 + (dz ? mid(dz) : 2), down ? (rot + 2) % 4 : rot, 0, theme.ground);
      for (let c = 0; c < (long ? 2 : 1); c++) {
        const i = i0 + (dx ? 4 * c : 0),
          j = j0 + (dz ? 4 * c : 0),
          far = long && (dx + dz > 0 ? c : 1 - c); // the higher half
        slopeParts.push([c ? null : p, i, j, h, () => (far ? 1 : 0)]);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) (HH[(j + b) * GW + i + a] = h), (sloped[(j + b) * GW + i + a] = 1);
      }
    }
    // Rounded edges: where flat land ends in a drop of four layers or more, its last eight tiles bend down to it (four where
    // there is not room for that), as snow lies over a rock and sand over a ledge.
    const SOFT = { winter: 0.8, desert: 0.7, autumn: 0.35, meadow: 0.35 }[themeName] ?? 0.4;
    const plain = (q, h) => HH[q] == h && !sloped[q] && !road[q] && !lane[q] && !kept[q] && !wet[q] && !beach[q] && grid.dist[q] >= 4 && !under[q] && !groundTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW)));
    function shoulders() {
      const where = noise(r, 36);
      for (let j = 12; j < GH - 12; j++)
        for (let i = 12; i < GW - 12; i++) {
          const q = j * GW + i,
            h = HH[q];
          if (h < 5 || !plain(q, h) || where(GX + i, GZ + j) > SOFT || wallOf[q] >= 0) continue;
          for (let n = 0; n < 4; n++) {
            // The land rises the way of D4[n], so the drop is on the other side.
            const [dx, dz] = D4[n],
              out = -(dz * GW + dx);
            if (HH[q + out] > h - 4) continue;
            for (const len of [8, 4]) {
              const i0 = dx < 0 ? i - len + 1 : i,
                j0 = dz < 0 ? j - len + 1 : j;
              let ok = true;
              for (let b = 0; b < (dz ? len : 4) && ok; b++)
                for (let a = 0; a < (dx ? len : 4) && ok; a++) {
                  const e = (j0 + b) * GW + i0 + a,
                    deep = dx ? Math.abs(i0 + a - i) : Math.abs(j0 + b - j);
                  ok = plain(e, h) && (deep || HH[e + out] <= h - 4) && (deep < len - 1 || HH[e - out] >= h);
                }
              if (!ok) continue;
              curve(len == 8 ? 'BlockSlopeDownLong' : 'BlockSlopeDown', i0, j0, h - (len == 8 ? 2 : 1), n);
              break;
            }
            if (sloped[q]) break;
          }
        }
    }
    // Dunes and drifts: ridges across the wind, laid in strips four tiles wide. Each strip rises in a curve, runs up straight,
    // rounds over the top and falls the same way; the strips grow to the middle of the ridge and shift a little, so that it
    // bends. Each strip lies on level land, a layer or two over or under the next one's.
    function dunes() {
      const wind = r() < 0.5 ? 0 : 1, // the way across the ridges: 0 along x
        soft = areas.map((a) => (a.name == 'dunes' ? 1 : a.home ? 0.12 : SOFT * 0.45));
      const want = Math.round((S.length / 5) * amount);
      for (let t = 0, got = 0; t < want * 12 && got < want; t++) {
        const k = r.int(0, S.length - 1),
          p = S[k];
        if (r() > soft[areas.indexOf(areaAt(k))]) continue;
        const g = r() < 0.5 ? 1 : -1,
          d = 9 + r() * 34,
          ci = Math.floor(p.x + p.hz * g * d) - GX,
          cj = Math.floor(p.z - p.hx * g * d) - GZ,
          n = r.int(3, 9), // strips to each side
          tall = r.int(0, 2),
          bend = noise(r, 26);
        const q0 = cj * GW + ci;
        if (ci < 40 || cj < 40 || ci > GW - 40 || cj > GH - 40 || of[q0] < 0) continue;
        const h0 = HH[q0];
        if (!h0) continue;
        let some = 0;
        for (let m = -n; m <= n; m++) {
          const mid = Math.round((bend(m * 4, 5) - 0.5) * 22),
            h = HH[(wind ? cj + mid : cj + 4 * m + 2) * GW + (wind ? ci + 4 * m + 2 : ci + mid)];
          if (!h || Math.abs(h - h0) > 2) continue;
          for (let up = Math.round((tall + 0.4) * Math.sqrt(1 - (m / (n + 0.5)) ** 2)); up >= 0; up--) {
            const half = 8 + 4 * up,
              u0 = (wind ? cj : ci) + mid - half,
              v0 = (wind ? ci : cj) + 4 * m;
            let ok = u0 > 8 && u0 + 2 * half < (wind ? GH : GW) - 8;
            for (let u = 0; u < 2 * half && ok; u++)
              for (let v = 0; v < 4 && ok; v++) {
                const q = wind ? (u0 + u) * GW + v0 + v : (v0 + v) * GW + u0 + u,
                  x = GX + (q % GW),
                  z = GZ + Math.floor(q / GW);
                ok = plain(q, h) && inside(x, z) && grid.dist[q] >= 6 && toWater[q] > 5 && ceilOf(q, x, z) >= h + 2 + 2 * up;
              }
            if (!ok) continue;
            // Up on the low side, down again on the high one: D4 numbers of the way it rises.
            for (const [side, rise] of [[0, wind ? 2 : 3], [1, wind ? 0 : 1]]) {
              const cell = (c) => {
                const u = side ? u0 + 2 * half - 4 - 4 * c : u0 + 4 * c;
                return wind ? [v0, u] : [u, v0];
              };
              curve('BlockSlopeUp', ...cell(0), h, rise);
              for (let c = 0; c < up; c++) curve('BlockSlopedUp', ...cell(1 + c), h + 1 + 2 * c, rise);
              curve('BlockSlopeDown', ...cell(1 + up), h + 1 + 2 * up, rise);
            }
            some++;
            break;
          }
        }
        if (some > 2) got++;
      }
    }
    // Each layer only where a block fits whole.
    function fit(from) {
      // (All layers at once: a block fits in a layer where the lowest of its 16 columns reaches it, so a column keeps the
      // highest of those lowest over all blocks it could be in.)
      const H2 = new Int16Array(N);
      let most = 0;
      for (let q = 0; q < N; q++) if (HH[q] > most) most = HH[q];
      for (let j = 0; j + 4 <= GH; j++)
        for (let i = 0, q = j * GW; i + 4 <= GW; i++, q++) {
          let m = 32767;
          for (let b = 0, e = q; b < 4 && m > 0; b++, e += GW) m = Math.min(m, HH[e], HH[e + 1], HH[e + 2], HH[e + 3]);
          if (m <= 0) continue;
          for (let b = 0, e = q; b < 4; b++, e += GW) for (let a = 0; a < 4; a++) if (H2[e + a] < m) H2[e + a] = m;
        }
      for (let q = 0; q < N; q++) if (!laid[q]) HH[q] = H2[q];
      return most;
    }
    // What is still bare and closed in after that (strips beside road on the floor where no slope fits) becomes land up
    // to the road's edge, but for the space a car drove or flies through.
    function closeRest() {
      for (let n = 0; n < 3; n++) {
        // (Under the engine's own slopes beside climbing road, laid before this, the floor is not bare: no block goes over them.)
        const bare = bareFloor().map((b, q) => (b && !slopeTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW))) ? 1 : 0)),
          open = outside(bare, 5);
        let some = false;
        for (let q = GW; q < N - GW; q++) if (bare[q] && !open[q] && floorFree(q)) (HH[q] = 1), (some = true);
        if (!some) return;
        fit();
        // A gap too narrow for a block between the road and a slope: the slope there becomes land too.
        for (let q = GW; q < N - GW; q++) {
          if (!bare[q] || open[q] || HH[q] || !floorFree(q)) continue;
          for (let i = slopeParts.length - 1; i >= 0; i--) {
            const [p, i0, j0, h] = slopeParts[i],
              x = (q % GW) - i0,
              z = Math.floor(q / GW) - j0;
            if (h || p?.id != S0.BlockSlopeUp || x < -3 || x > 6 || z < -3 || z > 6) continue;
            let ok = true;
            for (let e = 0; e < 16; e++) ok &&= road[(j0 + (e >> 2)) * GW + i0 + (e & 3)] || floorFree((j0 + (e >> 2)) * GW + i0 + (e & 3));
            if (!ok) continue;
            slopeParts.splice(i, 1);
            for (let e = 0; e < 16; e++) {
              const c = (j0 + (e >> 2)) * GW + i0 + (e & 3);
              sloped[c] = 0;
              HH[c] = road[c] ? 0 : 1;
            }
          }
        }
        fit();
      }
    }

    // Level ground for the animals: a watering place at the shore, clearings (see tm_autodeco_herds.js).
    const kinds0 = keptNames.has('herd') || aloft || !(c.scene == 'wild' || story.herd?.length || story.others?.length || story.alone) ? null : B.BEASTS; // (a herd that is kept stays the only one)
    const ofLand = { water: (x, z) => { const i = at(x, z); return i >= 0 && !!wet[i]; }, lane: (x, z) => { const i = at(x, z); return i >= 0 && !!lane[i]; } };
    function pastures() {
      if (!kinds0) return;
      for (const g of root.TM.autodecoHerds.ground({ ...c, ...ofLand, height: (x, z) => HF[at(x, z)] ?? 0, things }, story, kinds0)) {
        const on = new Float32Array(N).fill(1e9);
        let sum = 0,
          n = 0;
        for (const [x, z] of g.columns) {
          const i = at(x, z);
          if (i < 0 || kept[i] || wet[i] || forGate[i]) continue;
          (on[i] = 0), (sum += HF[i]), n++;
        }
        if (!n) continue;
        spread(on);
        const h = g.shore ? SHORE : Math.max(1, Math.round(sum / n));
        for (let q = 0; q < N; q++) {
          if (on[q] >= 9 || kept[q] == 1 || wet[q]) continue;
          if (on[q]) HF[q] += (h - HF[q]) * (1 - ease(on[q] / 9));
          else (HF[q] = h), (kept[q] = 4);
        }
      }
    }

    // The land ends nearer to the road, but not round water or under anything that stands there.
    function nearer(edge, from = fromBuilt()) {
      const rag = Math.min(7, edge);
      for (let q = 0; q < N; q++) {
        const d = Math.min(grid.dist[q] - edge - rag * NN.edge(GX + (q % GW), GZ + Math.floor(q / GW)), from[q] - 6);
        if (HF[q] && d > 0 && !c.rules?.stays(GX + (q % GW), GZ + Math.floor(q / GW))) HF[q] *= 1 - ease(d / 6);
      }
    }
    // The blocky land is laid once only, so what it will come to is reckoned before: so many parts for each tile of its tops
    // and of its sides (as measured on nine large maps). Where that is more than the map may have, the land gets narrower.
    function shorter() {
      const own = (c.out ?? added).length,
        rest = 3000 + own * 0.7 + sky.reduce((n, g) => n + g.parts.length, 0) + things.reduce((n, s) => n + (s.gone ? 0 : s.build.parts.length), 0) +
          (script?.orders ?? []).reduce((n, o) => n + (o.role == 'main' ? 0 : Math.min(500, o.parts ?? 300)), 0) + Math.min(3500, 800 + S.length * 2 * amount),
        high = new Int16Array(N),
        most = new Int16Array(N);
      for (let q = 0; q < N; q++) if (HF[q] >= 0.5 && !wet[q]) most[q] = ceilOf(q, GX + (q % GW), GZ + Math.floor(q / GW));
      const parts = () => {
        let tops = 0,
          sides = 0;
        for (let q = 0; q < N; q++) high[q] = Math.min(most[q], Math.round(HF[q]));
        for (let q = GW; q < N - GW; q++) if (high[q] && !T.roadCols.has(K2(GX + (q % GW), GZ + Math.floor(q / GW)))) {
          tops++;
          for (const d of nb) sides += Math.max(0, high[q] - high[q + d]);
        }
        return tops * 0.08 + sides * 0.17;
      };
      const from = fromBuilt();
      let now = parts(),
        was = HF.slice();
      for (let edge = 44; edge >= 0 && now + rest > MOST_PARTS; edge -= edge > 12 ? 4 : 2) {
        nearer(edge, from);
        const then = parts();
        if (then > now * 1.002) {
          HF.set(was); // (in high country the new cliffs cost more than the narrower land saves)
          break;
        }
        (now = then), was.set(HF);
      }
      // Still too much: the hills get lower, all alike, but not under what is built.
      for (let i = 0; i < 9 && now + rest > MOST_PARTS; i++) {
        for (let q = 0; q < N; q++) HF[q] *= 1 - 0.1 * Math.min(1, from[q] / 10);
        now = parts();
      }
    }
    // Small folds in ground that is open and not steep.
    function folded(high) {
      const wave = extra(72, () => noise(r, 13)),
        was = HF.slice();
      for (let j = 2; j < GH - 2; j++)
        for (let i = 2; i < GW - 2; i++) {
          const q = j * GW + i;
          if (was[q] < 2.2 || kept[q] || wet[q] || lane[q] || toWater[q] < 8 || wallOf[q] >= 0 || (blend && (blend.back[q] < 9 || blend.steep[q] > 0))) continue;
          const steep = Math.hypot(was[q + 2] - was[q - 2], was[q + 2 * GW] - was[q - 2 * GW]) / 4;
          HF[q] = Math.max(1.3, was[q] + (wave(GX + i, GZ + j) - 0.5) * 2 * high * ease((grid.dist[q] - 7) / 7) * ease((0.4 - steep) / 0.2));
        }
    }

    // What still shows of the outsides of the road's walls is covered (tm_autodeco_blend.js). // BLEND
    const seal = () => // BLEND
      blend?.finish({ // BLEND
        add, // BLEND
        solid: (x, y, z) => taken.has(K(x, y, z)) || y < (road[at(x, z)] ? 0 : HH[at(x, z)]) || keptTiles.has(K(x, y, z)), // BLEND
        free: (k) => !blockedObj(k) && !keptTiles.has(k) && !bridgeCols.has(Math.floor(k / 8192)), // BLEND
        colour: () => theme.rock, // BLEND
        ground: () => theme.ground, // BLEND
        laid: () => added.filter((p) => p.id < 1000 && (p.color == theme.ground || p.color == theme.rock)), // BLEND
      }); // BLEND
    function terrain() {
      // Level under what stands there, easing back to the land round it.
      for (const s of pads) {
        const m = rolls ? 15 : 9;
        // Under something big the hill runs out further, here more and there less: it is not a table.
        const wide = Math.min(s.x1 - s.x0, s.z1 - s.z0) > 24 ? 20 : 4,
          reach = m + wide;
        for (let x = s.x0 - reach; x < s.x1 + reach; x++)
          for (let z = s.z0 - reach; z < s.z1 + reach; z++) {
            const i = at(x, z);
            if (i < 0) continue;
            const dx = Math.max(s.x0 - x, x - s.x1 + 1, 0),
              dz = Math.max(s.z0 - z, z - s.z1 + 1, 0),
              q = Math.hypot(dx, dz);
            if (q == 0) HF[i] = s.h;
            else if (kept[i] != 1 && !(q > 3 && c.rules?.stays(x, z))) HF[i] += (s.h - HF[i]) * (1 - ease((q - 1.5) / (m + wide * NN.edge(x, z) - 1.5)));
          }
      }
      // Where the engine has laid its slopes on the floor beside climbing road by now, no whole block goes over them.
      if (!rolls) for (const k of slopeTop.keys()) if (at(...unK2(k)) >= 0 && sight.has(k * 8192 + 1024)) ceil[at(...unK2(k))] = 0;
      noSigns();
      noCubes();
      c.progress?.(0.05, 'Shaping the land: banks and paths');
      banks();
      pastures();
      paths();
      if (fine.edge < 99) nearer(fine.edge);
      if (!rolls) shorter();
      if (fine.folds) folded(fine.folds);
      const max = blend ? Math.max(PEAK, blend.most + 8) : PEAK; // BLEND
      blend?.mend(HF, (q) => (kept[q] == 1 ? 1 : wet[q] ? 2 : 0), (q) => (wallOf[q] >= 0 && walls[wallOf[q]].kind != "cutting" && grid.dist[q] < 22 ? wallIn[q] : 0)); // BLEND
      for (let j = 0; j < GH; j++)
        for (let i = 0; i < GW; i++) {
          const q = j * GW + i,
            x = GX + i,
            z = GZ + j,
            k = K2(x, z),
            col = T.roadCols.get(k),
            bridge = bridgeCols.has(k);
          if (!inside(x, z)) continue; // the land ends in a closed side at an area's edge
          if (col && col[0] <= ISLAND) (road[q] = 1), (laid[q] = raised.has(k) ? 0 : 1);
          // Under a bridge the ground is as low as the river's banks, between the bridge's feet.
          if (bridge) (HH[q] = wet[q] || taken.has(K(x, 0, z)) || taken.has(K(x, 1, z)) ? 0 : Math.min(SHORE, ceilOf(q, x, z))), (under[q] = HH[q] ? 0 : 1), (road[q] = laid[q] = 0);
          else if (road[q]) HH[q] = Math.min(turned.has(k) ? Math.max(0, col[0] - 1) : col[0], ceilOf(q, x, z)); // the earth under the road is there already
          else if (wet[q]) HH[q] = Math.max(0, poolOf[q] - (WATER == null ? 1 : 0));
          else {
            HH[q] = Math.min(max, Math.round(HF[q]), HF[q] < 0.5 ? 0 : ceilOf(q, x, z));
            // What the passes before this one laid beside the road counts as ground too.
            if (grid.near[q] <= ISLAND) HH[q] = Math.max(HH[q], groundTop.get(k) ?? 0);
          }
        }
      // A bank all round the water, a layer over it.
      for (const [x, z] of cells.values())
        for (let i = x - 4; i < x + 8; i++)
          for (let j = z - 4; j < z + 8; j++) {
            const q = at(i, j);
            if (q >= 0 && !wet[q] && !road[q] && !under[q] && HH[q] < SHORE && grid.dist[q] >= 3) HH[q] = Math.min(SHORE, ceilOf(q, i, j));
          }
      for (const [x, z, h] of ponds.values())
        for (let i = x - 4; i < x + 8; i++)
          for (let j = z - 4; j < z + 8; j++) {
            const q = at(i, j);
            if (q >= 0 && !wet[q] && !road[q] && !under[q] && HH[q] < h + SHORE) HH[q] = Math.max(HH[q], Math.min(h + SHORE, ceilOf(q, i, j)));
          }
      for (const k of T.roadCols.keys()) roofed[at(...unK2(k))] = 1;
      for (const k of taken) {
        const c = Math.floor(k / 8192),
          q = at(...unK2(c));
        if (q >= 0) roofed[q] = 1;
      }
      c.progress?.(0.2, 'Shaping the land: hills and valleys');
      if (rolls) return smoothly();
      verges();
      fillHoles();
      fillPits();
      roll();
      cutPosts();
      fit();
      c.progress?.(0.4, 'Shaping the land: ' + ({ winter: 'snow drifts', desert: 'dunes' }[themeName] ?? 'soft banks'));
      shoulders();
      dunes();
      fit();
      if (!aloft) closeRest(); // (under road in the sky the floor is open country)
      fillPits();
      const topL = fit();
      blend?.beside(theme.ground, (q, foot) => HH[q] > 0 && HH[q] >= foot && !road[q] && !laid[q] && !sloped[q] && !wet[q] && !lane[q] && !kept[q] && !under[q] && !groundTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW))), (p, cells, foot) => { // BLEND
        const i0 = Math.min(...cells.map((e) => e[0] % GW)), j0 = Math.min(...cells.map((e) => Math.floor(e[0] / GW))), wide = Math.max(...cells.map((e) => e[0] % GW)) - i0 > 4, by = new Map(cells.map((e) => [e[0], e[1]])); // BLEND
        for (let n = 0; n < cells.length / 16; n++) { // BLEND
          const i = i0 + (wide ? 4 * n : 0), j = j0 + (wide ? 0 : 4 * n); // BLEND
          slopeParts.push([n ? null : p, i, j, foot, (a, b) => Math.floor(by.get((j + b) * GW + i + a) - foot)]); // BLEND
        } // BLEND
        for (const [q] of cells) (HH[q] = foot), (sloped[q] = 1); // BLEND
      }); // BLEND
      soften();
      c.progress?.(0.6, 'Laying the ground');
      decks();
      cover(topL);
      for (const [p, i0, j0, h, up] of slopeParts) {
        if (p) add([p]);
        for (let b = 0; b < 4; b++)
          for (let a = 0; a < 4; a++) {
            const k = K2(GX + i0 + a, GZ + j0 + b);
            groundTop.delete(k);
            slopeTop.set(k, h + up(a, b));
          }
      }
      c.progress?.(0.9, 'Laying the ground: fallen rock');
      scree();
      for (let q = 0; q < N; q++) closed[q] = HH[q] && !laid[q] && !under[q] && grid.dist[q] >= 3 ? 1 : 0;
      for (let q = 0; q < N; q++) {
        if (road[q] || under[q] || wet[q] || sloped[q] || !HH[q]) continue;
        const k = K2(GX + (q % GW), GZ + ((q / GW) | 0));
        slopeTop.has(k) || groundTop.set(k, HH[q]);
      }
      roofs();
      for (const [x, z] of cells.values()) add(WATER == null ? [o('Block', x + 2, 0, z + 2, 0, 0, C.navy)] : [{ id: WATER, x: x + 2, y: 0, z: z + 2, rot: 0, axis: 0, color: 0 }]);
      for (const [x, z, h] of ponds.values()) add(WATER == null ? [o('Block', x + 2, h - 1, z + 2, 0, 0, C.navy)] : [{ id: WATER, x: x + 2, y: h, z: z + 2, rot: 0, axis: 0, color: 0 }]);
    }

    // The smooth style: the same land, laid by tm_autodeco_smooth.js in one go. It gets the heights and what is fixed in them,
    // and gives the parts and the true height of the ground.
    function smoothly() {
      const A = root.TM.autodecoSmooth,
        KIND = A.KIND,
        { LAND, LEVEL, ROAD, EARTH: OURS, WATER: WET, UNDER } = KIND,
        kind = new Uint8Array(N),
        wall = new Float32Array(N);
      fillHoles();
      fillPits();
      cutPosts();
      // Where a creature stands the ground is level; so is a roof's footing at both sides of a gorge.
      for (const s of pads) if (s.beast) for (let x = s.x0; x < s.x1; x++) for (let z = s.z0; z < s.z1; z++) {
        const q = at(x, z);
        if (q >= 0 && kept[q] == 2 && !road[q] && !wet[q]) HH[q] = Math.min(s.h, ceilOf(q, x, z));
      }
      for (let q = 0; q < N; q++) {
        const x = GX + (q % GW),
          z = GZ + Math.floor(q / GW),
          w = wallOf[q] >= 0 ? walls[wallOf[q]] : null;
        if (w && grid.dist[q] < 24) wall[q] = wallIn[q];
        if (blend) wall[q] = Math.max(wall[q], blend.steep[q]); // BLEND
        if (c.rules?.form == 'mountains' || c.rules?.stays(GX + (q % GW), GZ + Math.floor(q / GW))) wall[q] = Math.max(wall[q], ease((grid.dist[q] - 9) / 7) * ease((HF[q] - 9) / 8)); // (a mountain is no meadow)
        kind[q] = under[q] ? UNDER : wet[q] ? (poolOf[q] && HH[q] ? LEVEL : WET) : road[q] ? (laid[q] ? ROAD : OURS) : (!HH[q] && !(blend && HF[q] > 0.05 && grid.dist[q] < 16 && toWater[q] > 5 && !kept[q] && !lane[q] && blend.fine(q, ceilOf(q, x, z)) > ceilOf(q, x, z) + 0.05)) || !inside(x, z) ? 0 : kept[q] == 1 || kept[q] == 2 || lane[q] || bridgeCols.has(K2(x, z)) || (w?.roof && HH[q] >= w.roof[2] - 1 && grid.dist[q] < 14 && wallAt[q] >= w.roof[0] - 2 && wallAt[q] <= w.roof[1] + 2) ? LEVEL : LAND; // BLEND
      }
      // The one great mountain is laid as it is meant, layer by layer, closed all round.
      if (c.rules?.peek?.()) for (let q = 0; q < N; q++) {
        const [x, z] = [GX + (q % GW), GZ + Math.floor(q / GW)],
          v = kind[q] == LAND && !kept[q] && !lane[q] && grid.dist[q] > 5 ? c.rules.coneAt(x, z) : 0;
        if (v > 2) (HH[q] = Math.min(Math.round(v), ceilOf(q, x, z))), (HF[q] = HH[q]), (wall[q] = 1), HH[q] > 1 && (kind[q] = LEVEL);
      }
      // A tower's wall that goes down into the edge of its plot closes that edge itself: the ground ends behind it, or snow
      // and stone would flicker in one plane.
      const behind = new Map(); // column of such a wall -> how high the ground stays there
      for (const s of things) {
        if (s.gone || s.afloat) continue;
        const foot = new Map(); // column of a wall -> how far down it goes there
        for (const p of move(s.build.parts.map((p) => turnPart(p, s.k)), s.x, s.h, s.z)) {
          if (p.id != S0.Block || (p.axis || 0) < 2) continue;
          const ts = cellsOf(p),
            low = Math.min(...ts.map((t) => t[1]));
          for (const [x, , z] of ts) if (!(foot.get(at(x, z)) <= low)) foot.set(at(x, z), Math.max(0, low));
        }
        for (const [q, low] of foot) if (q >= 0 && kind[q] == LEVEL && HH[q] > low && HH[q] <= low + 3 && !lane[q] && nb.some((d) => kind[q + d] != LEVEL || HH[q + d] < HH[q])) behind.set(q, low);
      }
      const plot = new Map([...behind.keys()].map((q) => [q, HH[q]]));
      for (const [q, low] of behind) (HH[q] = low), low || (kind[q] = 0);
      // Earth the engine has laid beside the road already stays as it is.
      const spot = (q) => [GX + (q % GW), GZ + Math.floor(q / GW)],
        earth = (q) => groundTop.get(K2(...spot(q))) ?? 0;
      const level = HH.slice(),
        want = HF.slice();
      // Road that stands on nothing, or far over what is under it, is a bridge: the ground goes on under it.
      const stands = (q, l) => {
        const [x, z] = spot(q),
          k = K(x, l, z);
        return T.occ.has(k) || taken.has(k);
      };
      const open = [];
      for (let q = 0; q < N; q++) {
        if (kind[q] != ROAD) continue;
        let some = 0,
          run = 0,
          most = 0;
        for (let l = 0; l < level[q]; l++) stands(q, l) ? (some++, (run = 0)) : (most = Math.max(most, ++run));
        if (level[q] && (!some || most > 14)) (kind[q] = LAND), (laid[q] = 0), (level[q] = 0), (want[q] = -1), open.push(q);
      }
      for (let n = 0, left = open; left.length && n < 40; n++) {
        const set = [];
        left = left.filter((q) => {
          const l = [1, -1, GW, -GW].filter((e) => want[q + e] >= 0 && kind[q + e] == LAND).map((e) => want[q + e]);
          return l.length ? (set.push([q, l.reduce((a, b) => a + b) / l.length]), false) : true;
        });
        for (const [q, v] of set) want[q] = v;
        if (!set.length) break;
      }
      for (const q of open) (want[q] = Math.max(0, want[q])), (HH[q] = Math.min(Math.round(want[q]), ceilOf(q, ...spot(q))));
      for (let q = 0; q < N; q++) if (kind[q] == LAND && earth(q) && !(blend && ((blend.back[q] < 20 && HH[q] > earth(q)) || (blend.riser(q) && HF[q] > earth(q) + 0.15 && ceilOf(q, ...spot(q)) > earth(q))))) (kind[q] = ROAD), (level[q] = earth(q)); // BLEND
      blend?.lean(want, HH, (q) => kind[q] == ROAD && level[q] > 0, (q) => kind[q] == LAND && !kept[q]); // BLEND
      if (blend) for (let q = 0; q < N; q++) if (kind[q] == LAND) level[q] = Math.min(level[q], HH[q]); // BLEND
      const decksNow = deckHeights(level); // BLEND
      blend?.beside(theme.ground, (q, foot) => kind[q] == LAND && !kept[q] && level[q] > foot - 4, (p, cells, foot) => { // BLEND
        for (const [q, y] of cells) (kind[q] = OURS), (level[q] = foot), (decksNow[q] = y); // BLEND
        add([p]); // BLEND
      }); // BLEND
      const job = {
          W: GW, H: GH, x0: GX, z0: GZ, theme: themeName, kind, wall, o,
          want: Float32Array.from(want, (h, q) => (road[q] || kind[q] == LEVEL || kind[q] == ROAD ? level[q] : h > 0.5 && HH[q] ? HH[q] + clamp(h - HH[q], -0.5, 0.5) : HH[q])),
          level, deck: decksNow, tone: lane, dist: grid.dist, shore: toWater, // BLEND
          base: SHORE, water: WATER == null ? 1 : 0.13, cells: [...cells.values()],
          ceil: (q) => (blend ? blend.fine(q, ceilOf(q, ...spot(q))) : ceilOf(q, ...spot(q))), // BLEND
          flush: (q, v) => {
            const [x, z] = spot(q);
            // (Level with one deck, it is not to stand as a wall at the very edge of another that lies lower.)
            for (const d of [1, -1, GW, -GW, GW + 1, GW - 1, 1 - GW, -GW - 1]) if (road[q + d] && decksAt[q + d] >= 0 && decksAt[q + d] < v - 1.1) return false;
            for (let y = ceilOf(q, x, z); y < v; y++) if (y > v + 1 || T.occ.has(K(x, y, z)) || driven.has(K(x, y, z)) || sight.has(K(x, y, z)) || flown.has(K(x, y, z)) || faces.has(K(x, y, z))) return false;
            return besideDeck(q, v);
          },
          free: (q, l) => {
            const [x, z] = spot(q),
              k = K(x, l, z);
            return inside(x, z) && !blockedGround(k) && !taken.has(k) && !faces.has(k) && !bridgeCols.has(K2(x, z));
          },
          stands,
          plain: !fine.small, noise: NN.wide, salt: (r() * 1e9) | 0, least: blend?.keep, face: blend?.face, tight: blend?.tight, steps: blend?.terrace, past: blend?.past, soil: blend ? blend.soil(themeName) : 2.6, // BLEND
          colour: { ground: theme.ground, path: SOILS.path, rock: theme.rock },
        };
      if (fine.most < MOST_PARTS) narrower(job, null);
      let got = A.lay(job);
      // More than the map may have in the end: the land is laid once more, narrower.
      if (fine.most == MOST_PARTS && narrower(job, got)) got = A.lay(job);
      c.progress?.(0.6, 'Laying the ground');
      for (let q = 0; q < N; q++) if (kind[q] == LAND || kind[q] == LEVEL || kind[q] == OURS || (wet[q] && (got.sloped[q] || got.HH[q] >= SHORE))) (HH[q] = got.HH[q]), (sloped[q] = got.sloped[q]);
      decks();
      add(got.parts.filter((p) => p.y > 3 || worldTiles(p).every((t) => t[1] >= 0)));
      for (let q = 0; q < N; q++) {
        if (kind[q] == ROAD && !road[q]) HH[q] = level[q];
        closed[q] = (HH[q] || sloped[q]) && !laid[q] && !under[q] && (!wet[q] || sloped[q] || HH[q] >= SHORE) || got.leans.has(q) ? 1 : 0;
        if (road[q] || under[q] || (wet[q] && !sloped[q] && HH[q] < SHORE) || (!HH[q] && !sloped[q])) continue;
        const k = K2(...spot(q));
        if (sloped[q]) groundTop.delete(k), slopeTop.set(k, Math.max(HH[q], Math.floor(got.top[q])));
        else slopeTop.has(k) || groundTop.set(k, HH[q]);
      }
      for (const [q, h] of plot) HH[q] = h; // (the building asks whether its plot came out level)
      ground0 = got;
      roofs();
      for (const [x, z] of cells.values()) add(WATER == null ? [o('Block', x + 2, 0, z + 2, 0, 0, C.navy)] : [{ id: WATER, x: x + 2, y: 0, z: z + 2, rot: 0, axis: 0, color: 0 }]);
      for (const [x, z, h] of ponds.values()) add(WATER == null ? [o('Block', x + 2, h - 1, z + 2, 0, 0, C.navy)] : [{ id: WATER, x: x + 2, y: h, z: z + 2, rot: 0, axis: 0, color: 0 }]);
    }

    // ---- the part limit ----
    // What the land will come to besides the ground: what the engine has laid that shows, the sky's islands, the script's
    // things and some room for woods and buildings.
    // (got: the ground as it was laid once. Without it, for a small budget, its parts are reckoned from its columns.)
    function narrower(job, got) {
      const LAND = root.TM.autodecoSmooth.KIND.LAND,
        own = [...(c.out ?? added), ...(got?.parts ?? [])],
        rest = sky.reduce((n, g) => n + g.parts.length, 0) + things.reduce((n, s) => n + (s.gone || s.was ? 0 : s.build.parts.length), 0) + Math.min(3500, 800 + S.length * 2 * amount);
      // How many parts of the ground lie how far off the road: from the outside in as many go as there are too many.
      const count = new Float32Array(80),
        put = (q, n) => (count[Math.min(79, Math.floor(grid.dist[q]))] += n);
      let over = own.length + rest - fine.most;
      if (got) {
        if (over <= 0) return false;
        over -= buried(own, got).size;
        for (const p of got.parts) if (at(Math.floor(p.x), Math.floor(p.z)) >= 0) put(at(Math.floor(p.x), Math.floor(p.z)), 1);
      } else {
        for (let q = 0; q < N; q++) if (job.kind[q] == LAND && HH[q]) put(q, 0.14);
        over += count.reduce((a, b) => a + b) - own.length * 0.6;
      }
      if (over <= 0) return false;
      let edge = 79;
      while (edge > (got ? 14 : 11) && over > 0) over -= count[edge--] * 0.85; // (the new edge takes some again)
      const from = fromBuilt();
      for (let q = 0; q < N; q++) {
        if (job.kind[q] != LAND || !HH[q]) continue;
        const d = Math.min(grid.dist[q] - edge - 4 * (NN.edge(GX + (q % GW), GZ + Math.floor(q / GW)) - 0.5), from[q] - 6);
        if (d <= -7) continue;
        const h = job.want[q] * (1 - ease((d + 7) / 7));
        (job.want[q] = h < 0.6 ? 0 : h), (HH[q] = Math.min(HH[q], Math.round(job.want[q]))), (job.level[q] = Math.min(job.level[q], HH[q]));
        if (!HH[q]) job.kind[q] = 0;
      }
      return true;
    }
    // How far every column is from water, paths and what is built.
    function fromBuilt() {
      const from = new Float32Array(N).fill(1e9);
      for (let q = 0; q < N; q++) if (kept[q] || wet[q] || lane[q] || c.rules?.stays(GX + (q % GW), GZ + Math.floor(q / GW))) from[q] = 0; // (the one great mountain counts as built)
      for (const s of pads) for (let x = s.x0; x < s.x1; x++) for (let z = s.z0; z < s.z1; z++) if (at(x, z) >= 0) from[at(x, z)] = 0;
      spread(from);
      return from;
    }
    // Blocks that lie wholly in smooth ground or between others: nobody ever sees them.
    function buried(ps, ground) {
      const { KeySet } = root.TM.autodecoKeys,
        solid = new KeySet(),
        full = (p) => p.id == S0.Block && p.x % 1 == 0 && p.y % 1 == 0 && p.z % 1 == 0 && !(p.rot % 1),
        ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
        gone = new Set();
      for (const p of ps) if (full(p)) for (const t of worldTiles(p)) solid.add(K(...t));
      // (Under road the ground may have gaps, so there only what lies there counts.)
      const shut = (x, y, z) => y < 0 || solid.has(K(x, y, z)) || (!T.roadCols.has(K2(x, z)) && ground.inside(x + 0.5, y + 0.5, z + 0.5));
      for (const p of ps) if (full(p) && worldTiles(p).every(([x, y, z]) => ways.every(([a, b, d]) => shut(x + a, y + b, z + d)))) gone.add(p);
      return gone;
    }
    // Called when all the ground is laid.
    function lighten() {
      if (!ground0 || !c.out || (c.out.length + 2000 < fine.most && fine.most == MOST_PARTS && !fine.under)) return;
      const gone = buried(c.out, ground0),
        keep = c.out.filter((p) => !gone.has(p));
      keep.forEach((p, i) => (c.out[i] = p)), (c.out.length = keep.length);
    }

    // How high the road's surface is in each of its columns, slopes and all: the ground beside a climbing road follows it.
    let decksAt = null;
    function deckHeights(level) {
      const deck = (decksAt = new Float32Array(N).fill(-1)),
        RISE = [[0, -1], [-1, 0], [0, 1], [1, 0]],
        CURVE = { BlockSlopeUp: [4, 1, (u) => (u * u) / 16], BlockSlopeUpLong: [8, 1, (u) => (u * u) / 32], BlockSlopedUp: [4, 1, (u) => u / 2], BlockSlopeDown: [4, -1, (u) => 1 - ((4 - u) * (4 - u)) / 16], BlockSlopeDownLong: [8, -1, (u) => 2 - ((8 - u) * (8 - u)) / 32] },
        curve = new Map(Object.entries(CURVE).map(([n, v]) => [S0[n], v]));
      for (const [k, col] of T.roadCols) if (at(...unK2(k)) >= 0 && road[at(...unK2(k))]) deck[at(...unK2(k))] = level[at(...unK2(k))];
      for (const i of new Set(T.road.values())) {
        const p = T.parts[i];
        if (p.axis || p.rot % 1) continue;
        for (const [id, dx, dy, dz, turn] of root.TM_AUTODECO.twins[p.id] ?? []) {
          const cu = curve.get(id);
          if (!cu) continue;
          const b = turnPart({ id, x: p.x + dx, y: p.y + dy, z: p.z + dz, rot: turn, axis: 0 }, p.rot || 0, p.x, p.z),
            [ax, az] = RISE[b.rot].map((v) => v * cu[1]);
          for (let u = 0; u < cu[0]; u++)
            for (let e = -2; e < 2; e++) {
              const x = Math.floor(b.x + ax * (u - 1.5) + Math.abs(az) * (e + 0.5)),
                z = Math.floor(b.z + az * (u - 1.5) + Math.abs(ax) * (e + 0.5)),
                q = at(x, z),
                y = b.y + cu[2](u + 0.5),
                low = T.roadCols.get(K2(x, z))?.[0];
              if (q >= 0 && road[q] && low <= y + 0.01 && low >= b.y - 1) deck[q] = y;
            }
        }
      }
      if (blend) for (let q = 0; q < N; q++) if (deck[q] >= 0 && blend.wallHigh[q] >= 0) deck[q] = blend.wallHigh[q]; // BLEND
      return deck;
    }
    // Is v the height of a deck within four tiles?
    function besideDeck(q, v) {
      for (let a = -4; a <= 4; a++) if (Math.abs(decksAt[q + a] - v) < 0.08 || Math.abs(decksAt[q + a * GW] - v) < 0.08) return true;
      return false;
    }
    // Under road that climbs on the mountain, the block that follows its deck, as the engine lays it lower down.
    function decks() {
      if (!raised.size) return;
      for (const i of new Set(T.road.values())) {
        const p = T.parts[i],
          twins = root.TM_AUTODECO.twins[p.id];
        if (!twins || p.axis || p.rot % 1 || p.x % 1 || p.y % 1 || p.z % 1) continue;
        const own = new Set(worldTiles(p).map((t) => K(...t)));
        for (const [id, dx, dy, dz, turn] of twins) {
          if (id == S0.Block) continue;
          const b = turnPart({ id, x: p.x + dx, y: p.y + dy, z: p.z + dz, rot: turn, axis: 0, color: theme.ground }, p.rot || 0, p.x, p.z),
            ts = worldTiles(b),
            foot = Math.min(...ts.map((t) => t[1]));
          if (ts.every(([x, y, z]) => {
            const k = K(x, y, z),
              q = at(x, z);
            return y >= 0 && raised.has(K2(x, z)) && HH[q] >= foot && inside(x, z) && !driven.has(k) && !sight.has(k) && (!T.occ.has(k) || own.has(k));
          })) add([b]);
        }
      }
    }

    // Blocks over all that shows of the land: tops in the ground's colours, then the sides under them in rock (and
    // a band of soil under the grass, if TONES has one). What is steep is rock on top too, so that a cliff is one thing from its foot to its edge.
    function cover(topL) {
      const TN = SOILS,
        COLOUR = [theme.ground, TN.path, TN.patch, TN.shore, theme.rock],
        steep = new Uint8Array(N);
      for (let q = 2 * GW + 2; q < N - 2 * GW - 2; q++) {
        if (!HH[q] || kept[q] == 1 || lane[q] || road[q]) continue;
        let lo = 99,
          hi = 0;
        for (const d of [-2, 2, -2 * GW, 2 * GW, -GW - 1, 1 - GW, GW - 1, GW + 1]) (lo = Math.min(lo, road[q + d] ? HH[q] : HH[q + d])), (hi = Math.max(hi, road[q + d] ? 0 : HH[q + d]));
        if (hi - lo >= (blend && grid.dist[q] < blend.green ? 7 : 3) && hi > HH[q]) steep[q] = 1; // BLEND
      }
      const tones = [], // by layer: what a column's face there is covered with (1 a top's colour, 2 rock, 3 soil)
        ways = [];
      const needs = (l, need) => {
        const tops = [],
          sides = [];
        for (let q = GW; q < N - GW; q++) {
          if (HH[q] <= l || laid[q]) continue;
          if (HH[q] == l + 1 && !sloped[q]) (need[q] = 1), tops.push(q);
          else if (HH[q + 1] <= l || HH[q - 1] <= l || HH[q + GW] <= l || HH[q - GW] <= l) (need[q] = 2), sides.push(q);
        }
        return [tops, sides];
      };
      // The whole block over column q that covers most of what is still open. fine(e): may it take in column e?
      const best = (q, l, need, tone, fine, side) => {
        let at0 = -1,
          most = -99;
        const qi = q % GW,
          qj = (q / GW) | 0;
        for (let a = 0; a < 4; a++)
          for (let b = 0; b < 4; b++) {
            const i = qi - a,
              j = qj - b;
            if (i < 0 || j < 0 || i + 4 > GW || j + 4 > GH) continue;
            let n = 0,
              ok = true;
            for (let v = 0; v < 4 && ok; v++)
              for (let u = 0; u < 4; u++) {
                const e = (j + v) * GW + i + u;
                if (HH[e] <= l || (need[e] && !fine(e))) {
                  ok = false;
                  break;
                }
                if (need[e] && !tone[e]) n += need[e] == 2 && !side ? -0.9 : 1;
              }
            if (ok && n > most) (most = n), (at0 = j * GW + i);
          }
        return at0;
      };
      const lay = (list, l, need, tone, me, fine, colour) => {
        for (const q of list) {
          if (tone[q]) continue;
          const b = best(q, l, need, tone, fine, me > 1);
          if (b < 0) continue;
          for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) if (need[b + v * GW + u]) tone[b + v * GW + u] = me;
          add([o('Block', GX + (b % GW) + 2, l, GZ + ((b / GW) | 0) + 2, 0, 0, colour)]);
        }
      };
      // The tops: first what each is to be, then the blocks.
      const plans = [];
      for (let l = topL - 1; l >= 0; l--) {
        const need = new Uint8Array(N),
          [tops] = needs(l, need),
          way = (ways[l] = new Uint8Array(N));
        plans.push([l, tops, need]);
        for (const q of tops) way[q] = lane[q] ? 1 : steep[q] ? 4 : beach[q] && HH[q] == SHORE ? 3 : patchOf[q] ? 2 : 0;
        const fits4 = (q, me) => {
          for (let a = 0; a < 4; a++)
            for (let b = 0; b < 4; b++) {
              const c0 = q - a - b * GW;
              let ok = c0 >= 0;
              for (let v = 0; v < 4 && ok; v++)
                for (let u = 0; u < 4; u++) {
                  const e = c0 + v * GW + u;
                  if (HH[e] <= l || (need[e] == 1 && way[e] != me) || (need[e] == 2 && me && me < 4)) {
                    ok = false;
                    break;
                  }
                }
              if (ok) return true;
            }
          return false;
        };
        const near = (q) => {
          for (const d of [1, -1, GW, -GW, 2, -2, 2 * GW, -2 * GW]) if (need[q + d] == 1 && way[q + d]) return way[q + d];
          return 0;
        };
        let bad = tops.filter((q) => !fits4(q, way[q]));
        for (let t = 0; t < 4 && bad.length; t++) {
          for (const q of bad) way[q] = way[q] ? 0 : lane[q] ? 1 : near(q);
          bad = tops.filter((q) => !fits4(q, way[q]));
        }
        // What no block of its own colour fits gives way to grass, a little at a time (ever less of the others: it ends).
        for (let t = 0; bad.length && t < 60; t++) {
          for (const q of bad) {
            if (way[q]) way[q] = 0;
            else for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) way[q + v * GW + u] = 0;
          }
          bad = tops.filter((q) => !fits4(q, way[q]));
        }
      }
      // A path, a patch or a beach of which only a block or two came through looks like a crate left lying: grass there.
      const look = new Uint8Array(N);
      for (const [l, tops] of plans) for (const q of tops) if (ways[l][q] < 4) look[q] = ways[l][q];
      for (let q0 = 0; q0 < N; q0++) {
        const w = look[q0];
        if (!w || w > 3) continue;
        const lot = [q0];
        look[q0] = 4;
        for (const q of lot) for (const d of [1, -1, GW, -GW, 2, -2, 2 * GW, -2 * GW]) if (look[q + d] == w) (look[q + d] = 4), lot.push(q + d);
        if (lot.length < 40) for (const q of lot) ways[HH[q] - 1][q] = 0;
      }
      for (const [l, tops, need] of plans) {
        const tone = (tones[l] = new Uint8Array(N)),
          way = ways[l];
        for (const w of [1, 2, 3, 4, 0]) lay(tops.filter((q) => way[q] == w), l, need, tone, 1, (e) => (need[e] == 1 ? way[e] == w : !tone[e] && !(w && w < 4)), COLOUR[w]);
        // Whatever is left takes a block over its neighbours' (settle makes the two one colour).
        lay(tops, l, need, tone, 1, () => true, theme.ground);
      }
      const need = new Uint8Array(N);
      // The high sides: blocks on edge, four layers at once.
      const SIDES = [[1, 0, GW, 2, -1], [-1, 0, GW, 3, 1], [GW, 0, 1, 4, -GW], [-GW, 0, 1, 5, GW]]; // the way it faces, -, along, up axis
      const shows = (q, l) => nb.some((d) => HH[q + d] <= l);
      for (let q = GW; q < N - 5 * GW; q++) {
        if (laid[q] || HH[q] < 6) continue;
        for (const [face, , along, axis] of SIDES) {
          if (HH[q + face] >= HH[q] - 5) continue;
          for (let top = HH[q] - 3; top >= 3; top -= 4) {
            const l0 = top - 3;
            let ok = true,
              n = 0;
            for (let a = 0; a < 4 && ok; a++) {
              const e = q + a * along;
              ok = !laid[e] && HH[e] >= top + 3;
              for (let l = l0; l <= top && ok; l++) {
                ok = !tones[l][e];
                if (HH[e + face] <= l) n++;
              }
            }
            if (!ok || n < 12) continue;
            for (let a = 0; a < 4; a++) for (let l = l0; l <= top; l++) tones[l][q + a * along] = 2;
            const x = GX + (q % GW),
              z = GZ + Math.floor(q / GW);
            add([o('Block', x + (axis == 2 ? 0 : axis == 3 ? 1 : 2), l0 + 2, z + (axis == 4 ? 0 : axis == 5 ? 1 : 2), 0, axis, theme.rock)]);
          }
        }
      }
      const cutOff = new Uint8Array(N);
      for (let l = topL - 1; l >= 0; l--) {
        need.fill(0), cutOff.fill(0);
        const [, sides] = needs(l, need),
          tone = tones[l];
        const soil = (e) => HH[e] == l + 2 && !sloped[e] && !ways[l + 1][e] && nb.some((d) => HH[e + d] < l);
        if (blend) { const low = (e) => !tone[e] && grid.dist[e] < blend.green && nb.every((d) => HH[e] - HH[e + d] <= blend.soil(themeName)); lay(sides.filter(low), l, need, tone, 1, (e) => (need[e] == 1 ? !ways[l][e] : tone[e] == 1 || low(e)), theme.ground); } // BLEND
        if (TN.soil != theme.rock && l) lay(sides.filter((q) => !tone[q] && soil(q)), l, need, tone, 3, (e) => need[e] == 2 && (tone[e] == 3 || (!tone[e] && soil(e))), TN.soil);
        lay(sides, l, need, tone, 2, (e) => need[e] == 2 && (!tone[e] || tone[e] == 2), theme.rock);
        lay(sides, l, need, tone, 1, (e) => (need[e] == 1 ? !ways[l][e] : !tone[e] || tone[e] == 1), theme.ground);
        lay(sides, l, need, tone, 2, () => true, theme.rock);
        diagonals(l, ways[l], cutOff, COLOUR);
      }
    }
    // Fallen rock along the foot of cliffs: slopes against the wall in some places, some of them ending in a corner piece.
    function scree() {
      const where = noise(r, 9),
        free = (q, h) => HH[q] == h && !lane[q] && !sloped[q] && !road[q] && !kept[q] && !wet[q] && !under[q] && !beach[q] && !slopeTop.has(K2(GX + (q % GW), GZ + Math.floor(q / GW)));
      for (let j = 6; j < GH - 6; j++)
        for (let i = 6; i < GW - 6; i++) {
          const q = j * GW + i,
            h = HH[q];
          if (!h || grid.dist[q] < 3 || !free(q, h) || where(GX + i, GZ + j) < 0.56) continue;
          for (const [dx, dz, rot] of D4) {
            if (HH[q + dz * GW + dx] < h + 4) continue;
            const i0 = dx > 0 ? i - 3 : i,
              j0 = dz > 0 ? j - 3 : j;
            let ok = true;
            for (let b = 0; b < 4 && ok; b++)
              for (let a = 0; a < 4 && ok; a++) {
                const e = (j0 + b) * GW + i0 + a;
                ok = free(e, h) && grid.dist[e] >= 2.5 && ceilOf(e, GX + i0 + a, GZ + j0 + b) >= h + 2;
                if (ok && (dx ? i0 + a == i : j0 + b == j)) ok = HH[e + dz * GW + dx] >= h + 3;
              }
            if (!ok) continue;
            slope('BlockSlopedUp', i0, j0, h, rot, theme.rock, () => 0);
            const [p] = slopeParts.pop();
            add([p]);
            for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) slopeTop.set(K2(GX + i0 + a, GZ + j0 + b), h), groundTop.delete(K2(GX + i0 + a, GZ + j0 + b));
            break;
          }
        }
    }
    // Stair-like edges at 45 degrees: a three-cornered block in the notches makes them one straight edge.
    function diagonals(l, way, cut, COLOUR) {
      const corner = [3 * GW, 3 * GW + 3, 3, 0]; // a column of the filled side, for each turn
      for (let j = 1; j + 5 < GH; j++)
        for (let i = 1; i + 5 < GW; i++)
          for (let t = 0; t < 4; t++) {
            const q0 = j * GW + i;
            if (HH[q0 + corner[t]] <= l || HH[q0 + corner[(t + 2) % 4]] != l) continue;
            let full = 0,
              open = 0,
              tops = 0,
              ok = true,
              w = -1;
            for (let b = 0; b < 4 && ok; b++)
              for (let a = 0; a < 4; a++) {
                const [u, v] = t == 0 ? [a, b] : t == 1 ? [3 - b, a] : t == 2 ? [3 - a, 3 - b] : [b, 3 - a]; // turned back to rot 0, where it fills u < v
                if (u > v) continue;
                const e = (j + b) * GW + i + a;
                if (HH[e] > l) {
                  if (u < v) full++;
                  if (HH[e] == l + 1 && !sloped[e]) {
                    if (w >= 0 && w != way[e]) ok = false;
                    w = way[e];
                    if (u < v) tops++;
                  }
                } else if (u < v || road[e] || wet[e] || under[e] || cut[e] || sloped[e] || lane[e] || kept[e] || HH[e] < l || grid.dist[e] < 2 || ceilOf(e, GX + i + a, GZ + j + b) <= l) ok = false;
                else open++;
                if (!ok) break;
              }
            if (!ok || open < 3 || (tops && tops < full)) continue;
            for (let b = 0; b < 4; b++)
              for (let a = 0; a < 4; a++) {
                const e = (j + b) * GW + i + a;
                if (HH[e] > l) continue;
                cut[e] = 1;
                groundTop.delete(K2(GX + i + a, GZ + j + b)), slopeTop.set(K2(GX + i + a, GZ + j + b), l);
              }
            add([o('HalfBlock', GX + i + 2, l, GZ + j + 2, t, 0, tops ? COLOUR[w] : theme.rock)]);
          }
    }

    // The roofs of rock over a gorge: an arch or a short tunnel from one plateau to the other, lower towards the walls.
    const roofCols = new Set();
    function roofs() {
      walls.forEach((w, id) => {
        if (!w.roof) return;
        const [from, to, y] = w.roof,
          cols = [],
          mark = new Uint8Array(N);
        for (let q = GW; q < N - GW; q++) if (wallOf[q] == id && wallAt[q] >= from - 1 && wallAt[q] <= to + 1 && grid.dist[q] < 14 && HH[q] < y + 2) cols.push(q), (mark[q] = 1);
        // It rests on land on both sides, and nothing is in its way.
        for (const q of cols) {
          const x = GX + (q % GW),
            z = GZ + Math.floor(q / GW);
          for (let l = y; l < y + 2; l++) if (l > HH[q] && (T.occ.has(K(x, l, z)) || driven.has(K(x, l, z)) || corridor.has(K(x, l, z)) || flown.has(K(x, l, z)) || sight.has(K(x, l, z)))) return;
        }
        for (let i = from + 1; i < to; i++)
          for (const g of [1, -1]) {
            let ok = false;
            for (let d = 1; d < 18 && !ok; d++) {
              const q = at(Math.floor(S[i].x - S[i].hz * g * d), Math.floor(S[i].z + S[i].hx * g * d));
              if (q < 0 || (HH[q] < y && !mark[q])) return;
              ok = HH[q] >= y + 1;
            }
            if (!ok) return;
          }
        const toLand = (q) => nb.some((d) => HH[q + d] > y - 1) || nb.some((d) => HH[q + 2 * d] > y - 1);
        for (let l = y + 1; l >= y - 2; l--) {
          const here = new Set(cols.filter((q) => HH[q] <= l && (l >= y || (grid.dist[q] >= (l == y - 1 ? 1 : 3) && toLand(q) && !blockedGround(K(GX + (q % GW), l, GZ + Math.floor(q / GW))))))),
            done = new Set();
          for (const q of here) {
            if (done.has(q)) continue;
            let b0 = -1,
              most = 0;
            for (let a = 0; a < 4; a++)
              for (let b = 0; b < 4; b++) {
                const c0 = q - a - b * GW;
                let n = 0,
                  ok = true;
                for (let v = 0; v < 4 && ok; v++)
                  for (let u = 0; u < 4; u++) {
                    const e = c0 + v * GW + u;
                    if (here.has(e)) n += done.has(e) ? 0 : 1;
                    else if (HH[e] <= l) {
                      ok = false;
                      break;
                    }
                  }
                if (ok && n > most) (most = n), (b0 = c0);
              }
            if (b0 < 0) continue;
            for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) done.add(b0 + v * GW + u);
            add([o('Block', GX + (b0 % GW) + 2, l, GZ + Math.floor(b0 / GW) + 2, 0, 0, l == y + 1 ? theme.ground : theme.rock)]);
          }
        }
        for (const q of cols) {
          const k = K2(GX + (q % GW), GZ + Math.floor(q / GW));
          roofCols.add(k);
          groundTop.set(k, y + 2), slopeTop.delete(k);
        }
        const m = S[(from + to) >> 1];
        note(to - from > 8 ? 'Tunnel' : 'Rock arch', m.x, m.z, 'the road runs through the rock');
        answered(/arch/i);
      });
      for (const w of walls) note(w.single ? 'Cliffs' : { gorge: 'Gorge', canyon: 'Canyon', cutting: 'Cutting' }[w.kind], S[(w.i0 + w.i1) >> 1].x, S[(w.i0 + w.i1) >> 1].z, w.single ? 'the road runs along a cliff' : 'the road is walled in for a stretch');
    }

    // The map's main things, for the player to keep (see tm_autodeco.js): the village with its gardens and lanes, the
    // landmark, a herd, a gate with its walls. ground: how each of them stands there, for the land that is later laid
    // round them again.
    const grouping = new Map();
    function grouped(s, ps) {
      if (s.name == 'house' && !s.group) s.group = 'village';
      const key = s.group ?? (s.at ?? s).name + things.indexOf(s.at ?? s);
      if (!grouping.has(key)) grouping.set(key, { kind: s.group ?? s.name, label: s.group ? { village: 'The village', herd: 'The herd', hunter: 'The lone creature', gate: 'The gate', boats: 'The boats' }[s.group] : undefined, ground: { look: s.group == 'village' && story.townLook ? story.townLook : story.look, row: LOOKS[story.look].findIndex((q) => q.roof == look.roof && q.wall == look.wall), roof: roofC, things: [] }, parts: [] });
      const g = grouping.get(key);
      g.parts.push(...ps);
      g.ground.things.push({ name: s.name, x: s.x, z: s.z, k: s.k, h: s.h, hs: s.hs, rects: s.rects, door: s.door ?? null, beast: !!s.beast, afloat: !!s.afloat, plaza: !!s.plaza });
      return g;
    }
    const groups = () => [...grouping.values(), ...kept0.map((g) => ({ kind: g.kind, label: g.label, ground: g.ground, kept: true, parts: g.now ?? [] }))].filter((g) => g.parts.length > 3 && (g.kind != 'village' || g.ground?.things?.some((t) => HOMES.has(t.name)) !== false));
    // What is kept takes its ground before anything new is placed: the land comes to its height there and meets it in a slope,
    // paths start at its doors again, and woods and plants grow right up to it.
    function keepPlaces() {
      for (const g of kept0)
        for (const t of g.things) {
          for (const [n, [x0, z0, x1, z1]] of t.rects.entries()) {
            for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) {
              const q = at(x, z);
              if (q >= 0) kept[q] = t.beast ? 2 : 1;
            }
            if (!t.afloat) pads.push({ x0, z0, x1, z1, h: t.hs ? t.hs[n] + 1 : t.h });
          }
          if (t.plaza && t.rects[1]) paved.push(t.rects[1]);
          things.push({ ...t, gone: true, was: true, group: g.kind });
        }
    }

    // A garden behind a house: a fence and a few rows of green.
    function gardens(put) {
      const plants = root.TM.autodecoLand.PLANTS[themeName] ?? root.TM.autodecoLand.PLANTS.meadow;
      for (const { R: [x0, z0, x1, z1], h, k, s } of plots) {
        if (s.gone) continue;
        let flat = true;
        for (let x = x0; x < x1 && flat; x++) for (let z = z0; z < z1 && flat; z++) flat = HH[at(x, z)] == h;
        const ps = flat && move(fence(x0, z0, x1, z1, k), 0, h, 0);
        if (!ps || hits(ps, blockedObj)) continue;
        add(ps);
        const g = grouped(s, []);
        g.ground.things[g.ground.things.length - 1] = { name: 'Garden', x: (x0 + x1) >> 1, z: (z0 + z1) >> 1, k, h, rects: [[x0, z0, x1, z1]] };
        g.parts.push(...ps);
        if (themeName == 'winter') continue;
        const l = k % 2 == 0 ? 2 : 0,
          small = themeName == 'desert' ? ['CactusSmall', 'Tuft'] : ['BushSmall', 'BushSmall', 'Tuft'];
        for (let u = (l ? z0 : x0) + 3; u < (l ? z1 : x1) - 2; u += 3) for (let v = (l ? x0 : z0) + 3; v < (l ? x1 : z1) - 2; v += 3) if (r() < 0.75) put(true, r.pick(small), l ? v : u, l ? u : v, 'in a garden', plants.grass);
        if (r() < 0.5) put(true, themeName == 'desert' ? 'Palm' : 'Tree', x0 + 3 + r.int(0, 3), z0 + 3 + r.int(0, 2), 'in a garden', r.pick(plants.leaf)[0]);
      }
    }

    // The walls that run on from a gate: a wall four tiles thick that goes up and down with the land in steps, teeth on it,
    // until it meets a hill, other road or water, or ends in a tower.
    function curtains({ x, z, s, l, y, color, ends }) {
      const g = grouped(s, []);
      g.ground.things.pop();
      const upright = l == 'x' ? B.solid('Block', [1, 4, 4]) : B.solid('Block', [4, 4, 1]);
      ends.forEach((R, side) => {
        const o1 = side ? 1 : -1;
        let u = l == 'x' ? (o1 > 0 ? R[3] : R[1]) : o1 > 0 ? R[2] : R[0],
          top = y + 10,
          n = 0,
          end = null;
        const all = [];
        for (; n < 9; n++) {
          const a = o1 > 0 ? u : u - 4,
            Q = l == 'x' ? [x - 2, a, x + 2, a + 4] : [a, z - 2, a + 4, z + 2];
          let lo = 999,
            hi = 0,
            ok = within(...Q);
          for (let i = Q[0] - 1; i <= Q[2] && ok; i++) for (let j = Q[1]; j < Q[3] && ok; j++) {
            const q = at(i, j);
            ok = q >= 0 && !road[q] && !wet[q] && kept[q] != 1 && kept[q] != 2 && grid.dist[q] > 1.5;
            if (ok) (lo = Math.min(lo, HH[q])), (hi = Math.max(hi, HH[q] + (sloped[q] ? 2 : 0)));
          }
          if (!ok || lo < 1 || top < hi + 1) break;
          const want = Math.max(hi + 6, Math.min(y + 10, hi + 9)),
            t = clamp(want, top - 2, top + 2);
          if (t < hi + 3) break;
          const k = B.kit();
          k.box(Q[0], Math.max(0, Math.min(lo, t - 4) - 1), Q[1], Q[2], t, Q[3], color);
          if (n % 2) for (const e of [0, 3]) l == 'x' ? k.put(upright, Q[0] + e, t - 2, Q[1], color) : k.put(upright, Q[0], t - 2, Q[1] + e, color);
          const inGround = (p) => cellsOf(p).every(([i, j, m]) => j < (HH[at(i, m)] ?? 0) + (sloped[at(i, m)] ? 2 : 0) || !(blockedObj(K(i, j, m)) || taken.has(K(i, j, m))));
          if (!k.parts.every(inGround)) break;
          all.push(...k.parts);
          top = t;
          u += 4 * o1;
          end = { Q, lo, t };
        }
        if (n < 3) return;
        // The tower at its end, half round the wall's last piece.
        const { Q, t } = end,
          k = B.kit(),
          E = [Q[0] - 2, Q[1] - 2, Q[2] + 2, Q[3] + 2];
        let low = 99,
          ok = within(...E);
        for (let i = E[0]; i < E[2] && ok; i++) for (let j = E[1]; j < E[3] && ok; j++) {
          const q = at(i, j);
          ok = q >= 0 && !road[q] && !wet[q] && kept[q] != 1 && kept[q] != 2 && HH[q] > 0;
          low = Math.min(low, HH[q]);
        }
        if (ok) {
          k.box(E[0], Math.max(0, low - 1), E[1], E[2], t + 3, E[3], color);
          k.box(E[0] - 1, t + 3, E[1] - 1, E[2] + 1, t + 4, E[3] + 1, color);
          const a = B.solid('Block', [1, 4, 4]),
            b = B.solid('Block', [4, 4, 1]);
          for (const v of [-1, 5]) {
            for (const i of [E[0] - 1, E[2]]) k.put(a, i, t + 2, E[1] + v, color);
            for (const j of [E[1] - 1, E[3]]) k.put(b, E[0] + v, t + 2, j, color);
          }
          if (!hits(k.parts.filter((p) => p.y >= low + 1), (q) => blockedObj(q))) all.push(...k.parts);
        }
        add(all);
        g.parts.push(...all);
      });
    }

    // The animals, each group doing one thing together. What they need stays free of plants: their own ground and the gap
    // through which the road sees them.
    function animals() {
      if (!kinds0) return [];
      const free = (x, z) => {
        const i = at(x, z);
        return i >= 0 && (!kept[i] || kept[i] == 4) && !forGate[i] && !lane[i] && !wet[i] && !road[i] && !under[i] && inside(x, z);
      };
      const kin = root.TM.autodecoHerds.plan({ ...c, ...ofLand, free, wood: woodAt, things: things.filter((t) => !t.gone), progress: (share, text) => c.progress?.(0.25 + 0.2 * share, text) }, story, look, kinds0);
      for (const g of kin) {
        add(g.parts);
        note(g.kind, g.x, g.z, g.why);
        c.rules?.met(g.kind, g.members.length);
        const lone = g.what == 'hunt' || g.what == 'watch';
        for (const m of g.members) {
          const cols = m.parts.flatMap((p) => worldTiles(p));
          grouped({ group: lone ? 'hunter' : 'herd', name: g.kind, x: m.x, z: m.z, k: m.turn, h: m.y, beast: true, afloat: g.what == 'swim', rects: [[0, 2].map((i) => Math.min(...cols.map((t) => t[i]))).concat([0, 2].map((i) => Math.max(...cols.map((t) => t[i])) + 1))] }, m.parts);
        }
        for (const [x, z] of g.keep) {
          const i = at(x, z);
          if (i >= 0) kept[i] = 1;
        }
      }
      return kin;
    }

    // ==== what stands on it ==========================================================================================
    function scene(put) {
      const bed = (c.out ?? added).slice(); // the land itself, before anything stands on it (for the cliffs) // BLEND
      // The builds: whole or not at all.
      c.progress?.(0.02, 'Putting up the buildings');
      for (const s of things) {
        if (s.was) continue; // kept: it is added below as it was
        const ps = move(s.build.parts.map((p) => turnPart(p, s.k)), s.x, s.h, s.z);
        // Only on ground that really came out level under all of it.
        let level = true;
        if (!wet[at(s.x, s.z)])
          for (const p of ps)
            for (const [x, y, z] of cellsOf(p)) if (s.hs ? s.rects.some((R, n) => x >= R[0] && x < R[2] && z >= R[1] && z < R[3] && HH[at(x, z)] < s.hs[n]) : y == s.h && HH[at(x, z)] != s.h) level = false;
        if (!level || hits(ps, blockedObj)) {
          for (const [x0, z0, x1, z1] of s.rects) for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) kept[at(x, z)] = 0;
          s.gone = true;
          continue;
        }
        add(ps);
        grouped(s, ps);
        note(s.name, s.x, s.z, s.why);
      }
      for (const g of kept0) {
        add((g.now = g.parts.map((p) => ({ ...p }))));
        for (const t of g.things) note(t.name, t.x, t.z, 'kept from the map before');
      }
      c.progress?.(0.1, 'Building gates and landmarks');
      const objs = new (root.TM.autodecoKeys?.KeySet ?? Set)();
      for (const p of (c.out ?? added).slice(bed.length)) for (const t of worldTiles(p)) objs.add(K(...t));
      setPieces(objs);
      c.progress?.(0.2, 'Building walls and laying out gardens');
      for (const g of gatesAt) if (!g.s.gone) curtains(g);
      gardens(put);
      for (const g of sky) {
        add(g.parts);
        if (!['land', 'plants', 'roots', 'clouds'].includes(g.kind)) note(g.kind, g.x, g.z, g.why);
      }
      c.progress?.(0.25, 'Bringing in the animals');
      // (On the plainer land of low precision there would be room for some the map does not have otherwise.)
      const kin = fine.small || c.wish || (story.needs ?? '').split(/[, ]+/).some((k) => k in B.BEASTS) ? animals() : [];
      for (const q of spare) if (kept[q] == 1) kept[q] = 0;
      title(kin);
      c.progress?.(0.45, 'Building along the road');
      for (const g of root.TM.autodecoRoad.plan({ ...c, ...ofLand, ISLAND, scripted: !!script }, story, townLook)) {
        // (Gates, stands and boards at start and finish hide the script's goals; what goes over the road is the script's.)
        if (script && /gate|finish|stand|starter|gallery|roof|walk|span|arcade|colonnade/.test(g.kind)) continue;
        add(g.parts), note(g.kind, g.x, g.z, g.why);
      }
      c.progress?.(0.5, 'Finishing walls and shores');
      if (!aloft && fine.finish)
        for (const g of root.TM.autodecoFinish.plan({ ...c, ...ofLand, out: c.out ?? added }, story, look)) {
          if (g.parts.some((p) => worldTiles(p).some((t) => t[1] < 0))) continue; // (foam on our water, whose face is the floor's: the game has nothing under that)
          add(g.parts), note(g.kind, g.x, g.z, g.why);
        }
      c.progress?.(0.55, 'Planting the woods');
      const plants = { ...(root.TM.autodecoLand.PLANTS[themeName] ?? root.TM.autodecoLand.PLANTS.meadow) };
      if (story.split != null) plants.split = story.split;
      const leaf0 = r.pick(plants.leaf),
        leaf = story.leaf ? [story.leaf, story.leaf] : leafC ? [leafC, leafC] : leaf0;
      const free = (x, z) => {
        const i = at(Math.floor(x), Math.floor(z));
        return i >= 0 && !(kept[i] & 1) && !wet[i] && !lane[i] && !bridgeCols.has(K2(Math.floor(x), Math.floor(z)));
      };
      // hang: puts a thing in the air, whole or not at all. top: how high the land is round a place. sees: whether nothing of the land is between.
      const hang = (ps, name, x, z, why) => ps.every((p) => inside(p.x, p.z)) && !hits(ps, (k) => blockedObj(k) || c.taken.has(k)) && (add(ps), note(name, x, z, why), true),
        top = (x, z, R) => {
          let h = 0;
          for (let a = -R; a <= R; a += 2) for (let b = -R; b <= R; b += 2) h = Math.max(h, HH[at(Math.floor(x + a), Math.floor(z + b))] ?? 0);
          return h;
        },
        sees = (p, x, y, z) => {
          const l = Math.hypot(x - p.x, z - p.z);
          for (let a = 3; a < l - 4; a += 2) {
            const u = Math.floor(p.x + ((x - p.x) * a) / l),
              v = Math.floor(p.z + ((z - p.z) * a) / l),
              h = p.y + 1 + ((y - p.y - 1) * a) / l;
            if ((HH[at(u, v)] ?? 0) > h || T.occ.has(K(u, Math.floor(h), v))) return false;
          }
          return true;
        };
      c.rules?.place({ S, put, roadDist, placed, free, hang, top, sees, stock: !!stock });
      const tree = (list, colour, x, z, why, d, dense) => free(x, z) && free(x + 1, z) && free(x, z + 1) && free(x - 2, z) && free(x, z - 2) && roadDist(x, z) >= d && put(true, r.pick(list), x, z, why, colour, dense);
      // The old trees of a wood, a house high and of stock blocks in both ways of building: on level ground, whole or not at all.
      const grand = (name, colour, x0, z0, why) => {
        const x = Math.round(x0),
          z = Math.round(z0),
          h = HH[at(x, z)];
        for (let a = -3; a < 3; a++) for (let b = -3; b < 3; b++) {
          const q = at(x + a, z + b);
          if (q < 0 || HH[q] != h || !h || sloped[q] || road[q] || !free(x + a, z + b)) return false;
        }
        const ps = move(root.TM.autodecoNature.make(name, colour, r).map((p) => turnPart(p, 1)), x, h, z);
        if (hits(ps, (k) => blockedObj(k) || c.taken.has(k)) || !ps.every((p) => inside(p.x, p.z))) return false;
        add(ps), note(name, x, z, why);
        return true;
      };
      // Shade over the animals that rest, cover for the one that hunts.
      for (const g of kin) for (const [x, z] of g.trees) tree(plants.kinds[0].mid, plants.kinds[0].colour == 'leaf' ? leaf[0] : plants.kinds[0].colour, x, z, 'over the animals', 3);
      const hem = plants.kinds.map((k) => ({ low: k.small.filter((n) => !/Tall|Palm/.test(n)).concat(plants.by[2].filter((n) => /Bush/.test(n))), high: k.small.concat(k.mid.slice(-1)), mid: k.mid, big: k.big, col: k.colour == 'leaf' ? leaf[0] : k.colour })); // BLEND
      if (fine.small) blend?.crags({ // BLEND
        ...(fine.stonework && !stock ? { most: Math.round(Math.min(bed.length * fine.stonework, Math.max(0, MOST_PARTS - (c.out ?? added).length) * 0.4)) } : {}),
        laid: bed, add, built: () => (c.out ?? added).slice(bed.length).filter((p) => p.color != C.white), // BLEND (thin stones have no white: they would be blue)
        soil: (p) => p.color == theme.ground || p.color == theme.rock, // BLEND
        ok: (x, y, z) => inside(x, z) && !blockedGround(K(x, y, z)) && !keptTiles.has(K(x, y, z)) && !bridgeCols.has(K2(x, z)) && !lane[at(x, z)] && !wet[at(x, z)], // BLEND
        busy: (k) => taken.has(k), // BLEND
        under: (x, y, z) => at(x, z) >= 0 && !road[at(x, z)] && y < HH[at(x, z)], // BLEND
        ground: () => theme.ground, rock: () => theme.rock, // BLEND
        plant: (kind, x, z) => { const k = hem[NN.wood(x * 0.3 + 900, z * 0.3) < 0.62 ? 0 : 1] ?? hem[0]; return tree(k[kind], k.col, x, z, 'at the foot of the cliff', 2.4); }, // BLEND
      }); // BLEND
      blend?.dress({ // BLEND
        r, amount, dense: (stock ? 0.3 : 1) * ({ desert: 0.4, winter: 0.7 }[themeName] ?? 1), // BLEND
        green: hem, // BLEND
        stones: plants.by[0].filter((n) => /Rock|Boulder/.test(n)), // BLEND
        plant: (names, x, z, why, d, col) => tree(names, col ?? plants.rock, x, z, why, d), // BLEND
      }); // BLEND
      // Woods: where one slow noise says so, thick and tall in the middle and thinning to bushes at the edge, more of
      // them outside the bends, on one kind of tree each; singles in the open.
      const step = 4,
        // The edge of the land is wooded all round, so that the eye does not run out over it.
        ring = story.trees < 0.3 ? () => 0 : (d) => 0.62 * ease((d - 11) / 10);
      const bendsOut = (x, z) => {
        for (const u of L.turns) {
          const e = S[u.apex],
            s = u.left ? [-e.hz, e.hx] : [e.hz, -e.hx];
          if (Math.hypot(x - e.x, z - e.z) < 24 && (x - e.x) * s[0] + (z - e.z) * s[1] > 3) return 0.1;
        }
        return 0;
      };
      const spots = [];
      for (let x = GX + 4; x < GX + GW - 4; x += step)
        for (let z = GZ + 4; z < GZ + GH - 4; z += step) {
          const px = x + (r() - 0.5) * 3,
            pz = z + (r() - 0.5) * 3,
            d = roadDist(px, pz);
          const i = at(Math.floor(px), Math.floor(pz));
          if (d < 3.5 || d > Math.min(62, fine.deep) || (!HH[i] && !sloped[i])) continue; // past the land's edge
          const v = woodAt(px, pz) + bendsOut(px, pz) + ring(d) - ease((7 - d) / 6) * 0.2;
          spots.push([v, px, pz, d]);
        }
      spots.sort((a, b) => b[0] - a[0]);
      const most = Math.round((stock ? 320 + S.length * 0.8 : 900 + S.length * 2) * amount); // (one of ours is one part, one of stock blocks up to thirty)
      let n = 0,
        old = Math.round((30 + S.length * 0.12) * amount);
      // On a very long track the ground alone takes most of the parts there may be. Then all woods are thinner by the same
      // share, so that the last stretch has its trees too. (The first ones show what a tree costs here.)
      const before = c.out.length;
      let left = spots.filter(([v]) => v >= 0).length,
        tried = 0,
        thin = 1;
      for (const [v, x, z, d] of spots) {
        if (v < 0 || n >= most) break;
        left--;
        if (n >= 25) thin = (MOST_PARTS - 2000 - c.out.length) / (((c.out.length - before) / tried) * Math.min(left, ((most - n) * tried) / n));
        if ((thin < 1 && r() >= thin) || (fine.woods < 1 && r() >= fine.woods)) continue;
        tried++;
        const kind = plants.kinds[NN.side(x * 1.7 + 90, z * 1.7) < plants.split ? 0 : 1],
          col = kind.colour == 'leaf' ? leaf[NN.wood(x + 500, z) > 0.62 ? 1 : 0] : kind.colour;
        if (old > 0 && kind.old && (!c.rules || c.rules.grand(kind.old, x, z)) && v > 0.12 && d > 9 && r() < 0.35 && grand(kind.old, col, x, z, 'in a wood')) old--, n++;
        else if (tree(v > 0.17 && d > 8 ? kind.big : v > 0.05 && d > 5 ? kind.mid : kind.small, col, x, z, v > 0.05 ? 'in a wood' : 'at the edge of a wood', 3)) n++;
      }
      for (const [v, x, z] of spots) if (v < -0.08 && v > -0.4 && r() < 0.035 * amount) tree(plants.kinds[0].mid, plants.kinds[0].colour == 'leaf' ? leaf[0] : plants.kinds[0].colour, x, z, 'a tree on its own', 4);
      // Small things beside the road, where a driver sees them best: little groups along some stretches, none along others.
      const near = noise(r, 34),
        tint = (n) => (/Rock|Boulder|Pebb/.test(n) ? plants.rock : /Snow|Log|Dead/.test(n) ? 1 : /Pine|Cactus|Palm/.test(n) ? plants.kinds.find((k) => k.small.concat(k.mid).some((m) => m.startsWith(n.slice(0, 4))))?.colour ?? 1 : /Tuft/.test(n) ? plants.grass : themeName == 'winter' ? 2 : leaf[0]);
      for (let i = 3; i < S.length - 3; i += 4)
        for (const g of [1, -1]) {
          const p = S[i];
          if (S[i].air || near(p.x + g * 40, p.z) < 0.4 || (fine.beside < 1 && r() >= fine.beside)) continue;
          // Out from the middle of the road until it is far enough from its edge.
          let q = 3,
            x,
            z;
          do (q += 0.5), (x = p.x + p.hz * g * q), (z = p.z - p.hx * g * q);
          while (roadDist(x, z) < 3 && q < 16);
          if (q >= 16) continue;
          const big = r.pick(r() < 0.5 ? plants.by[0] : plants.by[1]),
            far = /^Boulder/.test(big) ? 3 : 1.5;
          tree([big], tint(big), x + p.hz * g * far, z - p.hx * g * far, 'beside the road', 2.5);
          for (let t = r.int(2, 4); t > 0; t--) {
            const n = r.pick(plants.by[2]),
              a = r() * 6.283,
              d = 1.8 + r() * 2.4;
            tree([n], tint(n), x + Math.cos(a) * d, z + Math.sin(a) * d, 'beside the road', 2);
          }
        }
      c.progress?.(0.85, 'Scattering rocks and grass');
      // Rocks: fallen under the cliffs, and here and there along the shore with reeds between.
      for (let q = 2 * GW; q < N - 2 * GW; q++) {
        const x = GX + (q % GW),
          z = GZ + ((q / GW) | 0),
          h = HH[q];
        if (kept[q] || wet[q] || grid.dist[q] < 3 || (!h && !sloped[q]) || (fine.stones < 1 && r() >= fine.stones)) continue;
        let drop = 0,
          shore = false;
        for (const d of [2, -2, 2 * GW, -2 * GW]) (drop = Math.max(drop, HH[q + d] - h)), (shore ||= !!wet[q + d]);
        if (drop >= 4 && NN.rag(x * 0.6, z * 0.6) > 0.55 && r() < 0.12 * amount) tree(['Rock', 'Rocks', 'RockSmall', 'Boulder', 'Rocks'], plants.rock, x, z, 'fallen from the cliff', 2.5);
        else if (shore && !clearTo[q] && r() < 0.16) tree(r() < 0.45 ? ['RockSmall', 'Rock', 'RockFlat'] : plants.reeds, r() < 0.45 ? plants.rock : plants.grass, x, z, 'on the shore', 2.5);
        else if (h && plants.tuft && NN.wood2(x, z) > 0.66 && r() < 0.018 * amount) tree(plants.tuft, plants.grass, x, z, 'tall grass', 2);
      }
      // The woods closed up, crown into crown, and what grows and lies between them and the road, in patches with open ground
      // between: low close to the road, higher further off, thickest at the woods' edge and outside the bends.
      function undergrowth() {
        const patch = noise(r, 15),
          kindOf = noise(r, 30),
          most2 = Math.min(MOST_PARTS - 1500, c.out.length + S.length * fine.under * amount * (stock ? 0.6 : 1)),
          // Where plants and stones stand already, in squares of eight tiles: none comes closer to another than near.
          stems = new Map(),
          square = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8),
          stem = (x, z) => (stems.has(square(x, z)) ? stems.get(square(x, z)).push([x, z]) : stems.set(square(x, z), [[x, z]])),
          open = (x, z, near) => {
            for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) if (stems.get(square(x + a, z + b))?.some(([u, w]) => Math.hypot(u - x, w - z) < near)) return false;
            return true;
          },
          grow = (n, col, x, z, why, d, near) => open(x, z, near) && tree([n], col, x, z, why, d, !stock) && stem(x, z),
          list = [];
        for (const p of placed) if (/^(Tree|Pine|Palm|Cactus|Bush|Boulder|Rock|Tuft|Pebbles|Log)/.test(p.name)) stem(p.x, p.z);
        for (const [v, x, z, d] of spots) {
          if (v < -0.12 || c.out.length >= most2) break;
          const k = plants.kinds[NN.side(x * 1.7 + 90, z * 1.7) < plants.split ? 0 : 1];
          grow(r.pick(v > 0.17 && d > 10 ? k.big : v > 0.05 && d > 6 ? k.mid : k.small), k.colour == 'leaf' ? leaf[NN.wood(x + 500, z) > 0.62 ? 1 : 0] : k.colour, x, z, 'in a wood', 3.5, d > 24 ? 6 : 4.5);
        }
        for (let q = 3 * GW; q < N - 3 * GW; q++) {
          const d = grid.dist[q];
          if (d < 2.5 || d > 42 || (!HH[q] && !sloped[q]) || (kept[q] & 1) || wet[q] || lane[q] || r() > 0.5) continue;
          const x = GX + (q % GW),
            z = GZ + Math.floor(q / GW),
            v = patch(x, z) + 0.35 * clamp(woodAt(x, z) + 0.3, 0, 0.5) + bendsOut(x, z) - 0.008 * d + 0.1 * r();
          if (v > 0.36) list.push([v, x, z, d]);
        }
        list.sort((a, b) => b[0] - a[0]);
        for (const [v, x, z, d] of list) {
          if (c.out.length >= most2) break;
          const k = plants.kinds[NN.side(x * 1.7 + 90, z * 1.7) < plants.split ? 0 : 1],
            low = k.small.filter((n) => !/Tall|Palm/.test(n)).concat(plants.by[1]),
            names = d < 6 || r() < 0.4 ? plants.by[2] : kindOf(x, z) > 0.68 ? plants.by[0] : d < 11 || v < 0.6 ? low : k.small,
            n = r.pick(names);
          grow(n, names == plants.by[2] || names == plants.by[0] || !k.small.includes(n) ? tint(n) : k.colour == 'leaf' ? leaf[0] : k.colour, x, z, d < 8 ? 'beside the road' : 'before the woods', d < 6 ? 2 : 2.5, names == plants.by[2] ? 1.8 : 3.2);
        }
      }
      // Close to the road, where every plant and stone is seen by itself: beds of them along both sides, each about one thing
      // (stones, shrubs, a few young trees, tall grass), low in front and higher behind, with open ground here and there.
      function beds() {
        const about = noise(r, 19),
          gaps = noise(r, 11),
          stems = new Map(), // by squares of four tiles: [x, z, how wide it is]
          key = (x, z) => Math.floor(x / 4) * 4096 + Math.floor(z / 4),
          room = (x, z, w) => {
            for (let a = -4; a <= 4; a += 4) for (let b = -4; b <= 4; b += 4) if (stems.get(key(x + a, z + b))?.some((s) => Math.hypot(s[0] - x, s[1] - z) < (s[2] + w) / 2)) return false;
            return true;
          },
          stem = (x, z, w) => (stems.has(key(x, z)) ? stems.get(key(x, z)).push([x, z, w]) : stems.set(key(x, z), [[x, z, w]])),
          wide = (n) => (/Giant|Huge|Grand/.test(n) ? 5 : /^(Tree|Pine|Palm|Cactus)/.test(n) ? 3 : /Big|^Boulder|^Rocks|^Log/.test(n) ? 2.6 : /^(Bush|Rock)$|Flat/.test(n) ? 2 : 1.2),
          grow = (list, x, z, d) => {
            const n = r.pick(list),
              kind = plants.kinds.find((k) => k.small.includes(n) || k.mid.includes(n));
            if (!room(x, z, wide(n)) || !tree([n], kind ? (kind.colour == 'leaf' ? leaf[r() < 0.8 ? 0 : 1] : kind.colour) : tint(n), x, z, 'beside the road', d, !stock)) return;
            stem(x, z, wide(n));
          },
          small = plants.by[2],
          stones = plants.by[0],
          shrubs = plants.by[1].concat(plants.by[2].filter((n) => /Bush/.test(n))),
          young = plants.kinds.flatMap((k) => k.small).filter((n) => !/^Bush/.test(n)),
          grown = plants.kinds.flatMap((k) => k.mid);
        for (const p of placed) if (/^(Tree|Pine|Palm|Cactus|Bush|Boulder|Rock|Tuft|Pebbles|Log)/.test(p.name)) stem(p.x, p.z, wide(p.name));
        const step = stock ? 6 : Math.max(1, S.at(-1).s / 1000); // (never more than some thousands, however long the road is)
        // The tall ones first, then what fills the room between them: [how far off, what, how often], for one kind of bed (0..1).
        const rows = [
          () => [[8, plants.kinds.flatMap((k) => k.small.slice(0, 1)).concat(grown), 0.85], [10.5, grown, 0.8], [13, grown, 0.9], [16, grown, 0.8], [19, grown, 0.9], [26, grown, 0.8]],
          (kind) => [[2, kind < 0.4 ? stones : shrubs, 0.8], [5, kind < 0.4 ? stones.concat(shrubs) : kind > 0.55 ? young : shrubs, 0.8], [6.5, kind < 0.5 ? shrubs : young, 0.8], [9, kind < 0.5 ? shrubs.concat(stones) : young, 0.7]],
          (kind) => [[0, kind < 0.4 ? stones.concat(small) : small.concat(shrubs), 0.7], [1.5, small, 0.6], [3.5, small, 0.7], [5.5, small.concat(shrubs), 0.6], [7, small, 0.5]],
        ];
        for (const row of rows) {
          let last = -99;
          for (const p of S) {
            if (p.air || p.s - last < step) continue;
            last = p.s;
            for (const g of [1, -1]) {
              // Out from the middle of the road until it is far enough from its edge.
              let q = 2;
              while (q < 18 && roadDist(p.x + p.hz * g * q, p.z - p.hx * g * q) < 2) q += 0.5;
              if (q >= 18) continue;
              const open = clamp(gaps(p.x, p.z + 60 * g) * 3.5 - 0.15) * amount;
              for (const [from, list, share] of row(about(p.x + 60 * g, p.z))) {
                if (r() > share * open) continue;
                const o = q + from + r() * 3,
                  a = (r() - 0.5) * step;
                grow(list, p.x + p.hz * g * o + p.hx * a, p.z - p.hx * g * o + p.hz * a, from ? 3 : 2);
              }
            }
          }
        }
      }
      extra(75, () => {
        for (const [x, z] of onBanks) tree(plants.by[1].concat(plants.by[2]), tint(plants.by[2][0]), x, z, 'on a bank', 2, true);
      });
      if (fine.under) extra(74, beds), extra(73, undergrowth);
      return story;
    }

    // ---- plain rock faces beside the road's own walls ----
    // The end of the hill behind a quarter pipe is a sheer box to a driver who comes up to it. Its front is cut back into steep
    // turf, one or two tiers of it, in stretches of four tiles. Rock is only ever taken away, so nothing comes nearer to the road;
    // where the blocks round the cut cannot be laid again so that no hole stays, it is left as it was. Plants grow on it
    // (onBanks, at the end of scene).
    const onBanks = []; // [x, z]
    function cutBack() {
      if (aloft || !c.out) return;
      const BLOCK = root.TM_AUTODECO.stock.Block,
        SLOPE = root.TM_AUTODECO.stock.BlockSlopedUp,
        KS = root.TM.autodecoKeys?.KeySet ?? Set,
        KM = root.TM.autodecoKeys?.KeyMap ?? Map,
        out = c.out,
        WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]],
        steep = WAYS.map(([a, b]) => B.pieces().find((p) => p.id == SLOPE && p.planes.some((e) => Math.abs(e[1] - 0.447) < 0.02 && e[0] * a + e[2] * b > 0.4) && p.planes.some((e) => e[1] < -0.9))),
        boxes = [0, 2, 3, 4, 5].map((axis) => ({ axis, ts: worldTiles({ id: BLOCK, x: 0, y: 0, z: 0, rot: 0, axis }) })),
        whole = (p) => p.id == BLOCK && !(p.x % 1 || p.y % 1 || p.z % 1 || p.rot % 1);
      // The walls of the track: columns with three layers of it or more.
      const tall = [];
      {
        const n = new Map();
        for (const [x, , z] of T.roadTiles) n.set(K2(x, z), (n.get(K2(x, z)) ?? 0) + 1);
        for (const [k, v] of n) if (v > 2) tall.push(k);
      }
      if (!tall.length) return;
      const by = new Set(); // columns up to twelve tiles from one
      for (const k of tall) {
        const [x, z] = unK2(k);
        for (let a = -12; a < 13; a++) for (let b = -12; b < 13; b++) by.add(K2(x + a, z + b));
      }
      const holds = new KM(), // tile -> what lies there
        put1 = (p) => worldTiles(p).forEach((t) => {
          const k = K(...t),
            l = holds.get(k);
          l ? l.push(p) : holds.set(k, [p]);
        }),
        gone = new Set(),
        at1 = (k) => (holds.get(k) ?? []).filter((p) => !gone.has(p)),
        rocky = (k) => at1(k).some(whole);
      for (const p of out) if (worldTiles(p).some(([x, , z]) => by.has(K2(x, z)))) put1(p);
      const spare = (x, z) => {
          const i = at(x, z);
          return i >= 0 && (!kept[i] || kept[i] == 3) && !wet[i] && !lane[i] && !bridgeCols.has(K2(x, z)) && (!area || inside(x, z));
        },
        hash = noise(root.TM.autodeco.engine.rng((seed0 ^ 0x5bd1e995) >>> 0), 7),
        // How much of the driver's view it takes, looking ahead, from close by.
        seen = (x, y, z, a, b) => S.reduce((sum, p) => {
          const d = [x - p.x, y - p.y - 0.6, z - p.z],
            l = Math.hypot(...d),
            turn = -(a * d[0] + b * d[2]) / l;
          if (p.air || l > 22 || l < 2 || d[0] * p.hx + d[2] * p.hz < 0.45 * l || turn < 0.12) return sum;
          for (let k = 1; k < l - 1; k += 0.7) {
            const q = K(Math.floor(p.x + (d[0] * k) / l), Math.floor(p.y + 0.6 + (d[1] * k) / l), Math.floor(p.z + (d[2] * k) / l));
            if (rocky(q) || (k > 2 && T.occ.has(q))) return sum;
          }
          return sum + turn / (l * l);
        }, 0),
        empty = (k) => !T.occ.has(k) && !at1(k).length;
      // Tops of rock with nothing on them and nothing before them, by the way they face: [x, z, way, y of the highest tile].
      const heads = WAYS.map(() => new Map());
      for (const k of by) {
        const [x, z] = unK2(k);
        if (!spare(x, z)) continue;
        for (let y = 60, open = true; y >= 3; y--) {
          const q = K(x, y, z),
            r1 = rocky(q);
          if (r1 && open) WAYS.forEach(([a, b], w) => [0, 1, 2, 3].every((h) => rocky(q - h) && empty(K(x + a, y - h, z + b))) && heads[w].set(k, y));
          open = r1 ? false : empty(q) ? open : T.occ.has(q); // (a road over it is no hindrance: its edge lies over the slope like a bridge's)
        }
      }
      // What the driver sees most of comes first: of two faces at one corner only one can be cut.
      const list = [];
      heads.forEach((m, w) => {
        const [a, b] = WAYS[w],
          [ta, tb] = a ? [0, 1] : [1, 0];
        for (const [k, y] of m) {
          const [x, z] = unK2(k);
          if ([1, 2, 3].some((i) => m.get(K2(x + ta * i, z + tb * i)) != y)) continue;
          const much = seen(x + 2 * ta + a, y - 1, z + 2 * tb + b, a, b) + seen(x + 2 * ta + a, y - 3, z + 2 * tb + b, a, b);
          if (much > 0) list.push([much, w, x, y, z]);
        }
      });
      list.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2] || p[4] - q[4]);
      const used = new Set();
      let n = 0;
      for (const [, w, x, y, z] of list) {
        const [a, b] = WAYS[w],
          [ta, tb] = a ? [0, 1] : [1, 0],
          row = [0, 1, 2, 3].map((i) => [x + ta * i, z + tb * i]);
        if (n >= 120 || row.some(([i, j]) => used.has(K2(i, j)))) continue;
        // Only at a true corner, or next to one that is cut already: one piece in the middle of a long wall would be a niche.
        if (![[x - ta, z - tb], [x + 4 * ta, z + 4 * tb]].some(([i, j]) => used.has(K2(i, j)) || [0, 1, 2].every((u) => empty(K(i - a * u, y - 1, j - b * u)) && empty(K(i - a * u, y - 2, j - b * u))))) continue;
        {
          const v = hash(x + 0.37 * z, z - 0.37 * x);
          for (let tiers = v > 0.5 && !row.some(([i, j]) => T.roadCols.has(K2(i, j))) ? 2 : 1; tiers; tiers--) {
            const cut = new KS(),
              ps = [];
            let ok = true;
            for (let t = 0; t < tiers && ok; t++) // t: from the top; so much further in
              for (let u = 0; u < 2 * (tiers - t) && ok; u++) for (const [i, j] of row) {
                const X = i - a * u,
                  Z = j - b * u;
                if (!spare(X, Z)) ok = false;
                for (let h = 0; h < 4 && ok; h++) {
                  const q = K(X, y - 4 * t - h, Z);
                  if (y - 4 * t - h < 0 || !at1(q).length || !at1(q).every(whole) || (!t && !h && at1(q + 1).length > 0)) ok = false;
                  cut.add(q);
                }
              }
            if (!ok) continue;
            const off = new Set();
            for (const q of cut) for (const p of at1(q)) off.add(p);
            // What else they held is laid again, from blocks that lie wholly in the rock that stays.
            const left = new KS();
            for (const p of off) for (const e of worldTiles(p)) {
              const q = K(...e);
              if (!cut.has(q) && !at1(q).some((g) => !off.has(g))) left.add(q);
            }
            for (const q of [...left].sort((p, r) => (r % 8192) - (p % 8192) || p - r)) {
              if (!left.has(q)) continue;
              const X = Math.floor(q / 67108864) - 4096,
                Y = (q % 8192) - 1024,
                Z = (Math.floor(q / 8192) % 8192) - 4096;
              let best = null,
                most = 0;
              for (const s of boxes) for (const [i, j, l] of s.ts) {
                let g = 0;
                for (const [e, f, h] of s.ts) {
                  const u = K(X - i + e, Y - j + f, Z - l + h);
                  if (Y - j + f < 0 || cut.has(u) || !rocky(u)) {
                    g = -1;
                    break;
                  }
                  if (left.has(u)) g++;
                }
                if (g > most) (most = g), (best = { id: BLOCK, x: X - i, y: Y - j, z: Z - l, rot: 0, axis: s.axis, color: theme.rock });
              }
              if (!best) {
                ok = false;
                break;
              }
              if (!best.axis && worldTiles(best).some(([e, f, h]) => empty(K(e, f + 1, h)))) best.color = theme.ground;
              ps.push(best);
              for (const e of worldTiles(best)) left.delete(K(...e));
            }
            if (!ok) continue;
            for (let t = 0; t < tiers; t++) {
              const s = steep[w],
                u = 2 * (tiers - 1 - t);
              ps.push({ id: s.id, x: a ? (a > 0 ? x - u - 1 : x + u) - s.lo[0] : x - s.lo[0], y: y - 4 * t - 3 - s.lo[1], z: b ? (b > 0 ? z - u - 1 : z + u) - s.lo[2] : z - s.lo[2], rot: s.rot, axis: s.axis, color: theme.ground });
            }
            n++;
            for (const p of ps) if (p.id == SLOPE) turfed.add(p);
            for (const p of off) gone.add(p);
            for (const q of cut) taken.delete(q);
            add(ps), ps.forEach(put1);
            for (let u = 0; u < 2 * tiers; u++) for (const [i, j] of row) {
              const q = K2(i - a * u, j - b * u);
              used.add(q);
              if (T.roadCols.has(q)) continue;
              groundTop.delete(q), slopeTop.set(q, y - 3 - 4 * (tiers - 1 - Math.floor(u / 2)) + (u % 2 ? 2 : 0));
            }
            if (n % 2 && !T.roadCols.has(K2(...row[1]))) onBanks.push([row[1 + (n % 3 > 1)][0] - a, row[1 + (n % 3 > 1)][1] - b]);
            break;
          }
        }
      }
      if (gone.size) {
        const keep = out.filter((p) => !gone.has(p));
        keep.forEach((p, i) => (out[i] = p)), (out.length = keep.length);
      }
    }

    // For what is told of the land: how high its upper tenth stands over the road beside it, and how much of it is water.
    function measure() {
      const by = {}; // the land as it was wanted there -> heights
      let water = 0;
      for (let q = 0; q < N; q++) {
        if (wet[q]) water++;
        else if (HH[q] && grid.dist[q] > 8 && grid.dist[q] < 45) (by[c.rules?.formAt(GX + (q % GW), GZ + Math.floor(q / GW))] ??= []).push(HH[q] - Math.min(low0[q], smoothNear[q]));
      }
      const top = (l) => Math.round(l.sort((a, b) => a - b)[Math.floor(l.length * 0.9)] ?? 0);
      // The biggest water in squares of 4 tiles, and from how much of the drive water is near.
      const all4 = new Map([...cells, ...ponds]),
        left = new Map(all4);
      let big = 0,
        seen = 0;
      for (const [k0, c0] of all4) {
        if (!left.delete(k0)) continue;
        const pond = [c0];
        for (const [x, z] of pond) for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
          const k = K2(x + a, z + b);
          if (left.has(k)) pond.push(left.get(k)), left.delete(k);
        }
        big = Math.max(big, pond.length);
      }
      const wets = [...cells.values(), ...ponds.values()].map(([x, z]) => [x + 2, z + 2]);
      let looks = 0;
      if (c.rules && wets.length) for (let i = 0; i < S.length; i += 4) {
        const p = S[i];
        let n = 0;
        looks++;
        for (const [x, z] of wets) {
          const l = Math.hypot(x - p.x, z - p.z);
          if (l < 64 && (x - p.x) * p.hx + (z - p.z) * p.hz > 0.35 * l && looksAt(p, x, z, 2, HH) && (n += (16 * Math.max(0.4, p.y - 0.4)) / l ** 3) > 0.012) break;
        }
        if (n > 0.012) seen++; // (about a hundredth of what he sees)
      }
      return { water: { cells: all4.size, big, seen: looks ? seen / looks : 0 }, top: top(by[c.rules?.form] ?? Object.values(by).flat()), tops: Object.fromEntries(Object.entries(by).map(([k, l]) => [k, top(l)])), wet: water };
    }
    // Whether the story's name is true, and what to call the map if not. grown: the animals are there (or left out) by now.
    let kin0 = null;
    const stands = (k) => (k == 'village' ? !!story.keptTown || things.filter((t) => HOMES.has(t.name) && !t.gone).length > 2 : things.some((t) => t.name == k && (!t.gone || t.was)) || !!kin0?.some((g) => g.kind == k) || kept0.some((g) => g.kind == k));
    const missing = (grown) => (story.needs ?? '').split(', ').filter((one) => one && !one.split(' ').some((k) => stands(k) || (!grown && k in B.BEASTS && root.TM.autodecoHerds.sized(k, !!stock)))).length > 0;
    function title(kin) {
      kin0 = kin;
      if (aloft || (!story.calm && !missing(true))) return;
      const is = (k) => (k == 'beast' ? !!c.wish && kin.length > 0 : stands(k)); // (not without a wish: whether they find room is not the same at every precision)
      story.name = (TITLES.find(([k]) => is(k))?.[1] ?? QUIET[themeName]) + (c.wish ? ', your way' : '');
    }
    // In the sky: all of it but the roadside is made there, and its things leave the gates their room. What lives at the water
    // stays away.
    const make = B.make;
    if (aloft) B.make = (kind, ...more) => (planned(String(kind).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()), make(kind, ...more));
    const sky = aloft ? root.TM.autodecoSky.plan({ ...c, amount: amount * fine.sky, blockedObj: (k) => blockedObj(k) || gateRoom(...unK2(Math.floor(k / 8192))) }, { ...story, others: (story.others ?? []).filter((k) => k != 'crocodile') }, look) : [];
    B.make = make;
    if (sky.title) story.name = sky.title + (c.wish ? ', your way' : '');
    planned('bridges');
    bridges();
    planned('hills and valleys');
    field();
    c.rules?.lay({ S, of, GX, GZ, GW, GH, noise: NN.small });
    c.rules?.heights({ HF, dist: grid.dist, near: low0, mean: smoothNear, N, GW, GX, GZ, noise: NN, cap: capAt, smooth: !!rolls, reach: 30 + 10 * Math.min(1.5, amount), held: (q) => wallOf[q] >= 0 && grid.dist[q] < 12 });
    if (rolls) calmly();
    flanks();
    keepPlaces();
    staged();
    planned('water');
    water();
    c.rules?.works((kind, v, how) => site(build(kind, look, 1, v), how));
    sites();
    c.rules?.insist((kind, v, how) => site(how.small ? smaller(kind, v) : build(kind, look, 1, v), how), things, script?.orders ?? []);
    // The story to try no more, where its main thing has no place and there is another to tell.
    const lost = !aloft && !c.wish && fresh.length > 1 && missing(false) ? told : null;
    if (!lost) c.progress?.(1);
    // (Roofs over the road only count once they are built: the earth under the road goes in before that.)
    return { story, air: new Set(sky.flatMap((g) => g.parts)), bridged: (k) => closed[at(...unK2(k))] || bridgeCols.has(k) || raised.has(k) || stray.has(k) || roofCols.has(k) || overDrive(k) || !!sky.carried?.has(k) || !!blend?.through(k), lost, measure, terrain: () => (terrain(), seal()), cutBack, lighten, scene, things, groups, areas, height: (x, z) => ground0?.height(x, z) ?? null }; // (height: the true height of the smooth ground at a point, -1 where there is none) // BLEND // BLEND
  }

  // What grows: two kinds of tree (split: how much of the land is the first), the leaves' main and second colour. by: what
  // stands in small groups beside the road, the bigger things (rock, plant) and the small ones round them.
  const broad = { old: 'TreeGrand', big: ['TreeGiant', 'TreeHuge', 'TreeGiant'], mid: ['TreeHuge', 'TreeBig', 'TreeTall'], small: ['Tree', 'TreeTall', 'BushBig'], colour: 'leaf' },
    pine = (colour) => ({ old: 'PineGrand', big: ['PineGiant'], mid: ['PineGiant', 'PineTall'], small: ['PineTall', 'Pine'], colour });
  const PLANTS = {
    meadow: { kinds: [broad, pine(1)], split: 0.62, leaf: [[1, 1], [1, 36], [36, 1]], rock: 1, grass: 1, reeds: ['Tuft'], tuft: ['Tuft', 'Tuft', 'BushSmall'], by: [['Boulder', 'Rocks', 'Rock'], ['Bush', 'BushBig'], ['Tuft', 'Tuft', 'BushSmall', 'RockSmall', 'Pebbles']] },
    autumn: { kinds: [broad, pine(1)], split: 0.72, leaf: [[34, 33], [34, 35], [33, 34], [35, 34]], rock: 1, grass: 3, reeds: ['Tuft'], tuft: ['Tuft', 'BushSmall'], by: [['Boulder', 'Rocks', 'Log'], ['Bush', 'TreeSmall'], ['Tuft', 'BushSmall', 'BushSmall', 'RockSmall']] },
    winter: { kinds: [pine(2), { ...broad, colour: 2 }], split: 0.86, leaf: [[2, 2]], rock: 2, grass: 2, reeds: ['RockSmall'], tuft: null, by: [['Boulder', 'Rocks', 'Rock'], ['PineSmall', 'TreeDead'], ['RockSmall', 'RockSmall', 'Pebbles', 'BushSmall']] },
    desert: { kinds: [{ big: ['Cactus'], mid: ['Cactus', 'CactusSmall'], small: ['CactusSmall'], colour: 1 }, { big: ['Palm'], mid: ['Palm'], small: ['Palm', 'BushSmall'], colour: 1 }], split: 0.66, leaf: [[1, 1]], rock: 3, grass: 3, reeds: ['Palm', 'Tuft'], tuft: ['Tuft'], by: [['Rocks', 'RockFlat', 'Boulder'], ['CactusSmall', 'Cactus'], ['Tuft', 'Pebbles', 'RockSmall']] },
  };

  // Where faces of two pieces of ground lie in one plane in two colours, the picture would flicker between them: the one
  // of lower rank (soil, rock, the other tops, grass) takes the other's colour, and so on until no two are left. Which faces
  // show does not depend on the colours, so that is worked out once. own: the track's parts, whose blocks can hide a face too.
  const turfed = new WeakSet(); // slopes that stay turf, steep as they are (cutBack)
  function settle(out, own, grass, rock, progress) {
    for (const p of out) if (turfed.has(p)) p.color = grass;
    const shape = root.TM.autodecoBuilds.shapes(),
      BLOCK = root.TM_AUTODECO.stock.Block,
      soils = new Set(Object.values(TONES).map((t) => t.soil).filter((k) => k != rock)),
      rank = (k) => (k == grass ? 3 : k == rock ? 1 : soils.has(k) ? 0 : 2),
      { KeyMap } = root.TM.autodecoKeys ?? { KeyMap: Map }, // for tiles, see tm_autodeco_builds.js
      cells = new KeyMap(),
      cell = (x, y, z) => ((x + 4096) * 8192 + z + 4096) * 2048 + y + 1024;
    // An upright block looks the same in every turn, but only its first is in the table of shapes.
    for (const p of out) if (p.id == BLOCK && !p.axis) p.rot = 0;
    const all = [];
    for (const [ps, ours] of [[out, true], [own, false]])
      for (const p of ps) {
        const s = shape(p);
        if (!s) continue;
        const q = { p, s, groups: [] };
        for (let x = Math.floor(s.lo[0] + 0.01); x < s.hi[0] - 0.01; x++) for (let y = Math.floor(s.lo[1] + 0.01); y < s.hi[1] - 0.01; y++) for (let z = Math.floor(s.lo[2] + 0.01); z < s.hi[2] - 0.01; z++) {
          const k = cell(x + p.x, y + p.y, z + p.z);
          const list = cells.get(k);
          list ? list.push(q) : cells.set(k, [q]);
        }
        if (ours) all.push(q);
      }
    // A point of a face as one number: its plane and its place in twentieths of a tile, from the lowest there is. (As text
    // where that would be too big.)
    const low = [Infinity, Infinity, Infinity],
      high = [-Infinity, -Infinity, -Infinity];
    let most = 0;
    for (const { p, s } of all)
      for (const f of s.faces) {
        const at = [Math.round((f[1] + p.x) * 20), Math.round((f[2] + p.y) * 20), Math.round((f[3] + p.z) * 20)];
        for (let i = 0; i < 3; i++) {
          if (at[i] < low[i]) low[i] = at[i];
          if (at[i] > high[i]) high[i] = at[i];
        }
        if (f[0] > most) most = f[0];
      }
    const [nx, ny, nz] = high.map((v, i) => v - low[i] + 1),
      wide = !((most + 1) * nx * ny * nz < 9e15),
      faces = wide ? new Map() : new KeyMap();
    for (const [n, q] of all.entries()) {
      if (!(n % 1000)) progress?.((n / all.length) * 0.7, 'Matching the colours of the ground');
      for (const f of q.s.faces) {
        const a = Math.round((f[1] + q.p.x) * 20) - low[0],
          b = Math.round((f[2] + q.p.y) * 20) - low[1],
          c = Math.round((f[3] + q.p.z) * 20) - low[2],
          k = wide ? f[0] + '|' + a + '|' + b + '|' + c : ((f[0] * nx + a) * nz + c) * ny + b,
          g = faces.get(k);
        g ? g.list.push(q) : faces.set(k, { list: [q], f, q });
      }
    }
    // Does something lie before this face of the piece q?
    const covered = (f, q) => {
      const o = [f[1] + q.p.x + f[4] * 0.06, f[2] + q.p.y + f[5] * 0.06, f[3] + q.p.z + f[6] * 0.06];
      return o[1] < 0 || ground0?.inside(...o) || (cells.get(cell(Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2]))) ?? []).some(({ p, s }) => s.planes.every(([a, b, c, d]) => a * (o[0] - p.x) + b * (o[1] - p.y) + c * (o[2] - p.z) < d + 1e-3));
    };
    const todo = [];
    for (const g of faces.values()) {
      if (g.list.length < 2) continue;
      if (covered(g.f, g.q)) continue;
      for (const e of g.list) e.groups.push(g);
      if (g.list.some((e) => e.p.color != g.list[0].p.color)) todo.push(g);
    }
    // BLEND: on an upright face the rock wins over turf that shows little of its top: a whole wall must not turn green for
    // the edge of one plate that lies in its foot. (It only ever turns turf to rock, so it ends, new entries and all.)
    const tops = new Map(),
      topShows = (e) => {
        if (turfed.has(e.p)) return true;
        if (tops.has(e)) return tops.get(e);
        let n = 0,
          free = 0;
        for (const f of e.s.faces) if (f[5] > 0.5) n++, (free += !covered(f, e));
        tops.set(e, n > 0 && free > n * 0.34);
        return tops.get(e);
      },
      // How many plates of one wall lie on in each other: green would run on through all of them.
      plates = (g) => {
        const seen = new Set(g.list.filter((e) => e.p.axis && e.p.color == rock));
        for (const e of seen) if (seen.size < 4) for (const h of e.groups) if (Math.abs(h.f[5]) < 0.1) for (const w of h.list) if (w.p.axis && w.p.color == rock) seen.add(w);
        return seen.size;
      };
    for (const g of todo) {
      if (Math.abs(g.f[5]) > 0.1 || g.list.some((e) => turfed.has(e.p)) || !g.list.some((e) => e.p.color == rock) || g.list.some((e) => e.p.color != rock && e.p.color != grass) || (g.list.some((e) => e.p.color != rock && topShows(e)) && plates(g) < 3)) continue;
      for (const e of g.list) if (e.p.color != rock) (e.p.color = rock), todo.push(...e.groups);
    }
    // Colours only ever go up in rank (of two of one rank the lower number wins), so this ends.
    while (todo.length) {
      const g = todo.pop();
      let win = g.list[0].p.color;
      for (const e of g.list) if (rank(e.p.color) > rank(win) || (rank(e.p.color) == rank(win) && e.p.color < win)) win = e.p.color;
      for (const e of g.list) if (e.p.color != win) (e.p.color = win), todo.push(...e.groups);
    }
  }

  // The last look at the colours, over all that was built: what the driver sees within some 25 tiles must not show two colours in
  // one plane. (settle knows the ground by itself and by the middles of the tiles; here are the gates, bridges and houses that
  // came after it, and thin boards.) Of the two parts in one plane one takes the other's colour, and what then lies in one plane
  // with it goes along, as far as fewer such places are left in the end: the ground sooner than what stands on it, and grass
  // sooner on a face that looks up than on a wall. A thin board takes any colour. A post that is wholly inside other parts goes. thing(i): does part i belong to something that stands on the ground?
  // drive: {x, y, z, hx, hz} along the road, as analyseLine() gives it.
  function mend(parts, thing, drive, grass, rock) {
    const shape = root.TM.autodecoBuilds.shapes(),
      { KeyMap } = root.TM.autodecoKeys ?? { KeyMap: Map },
      BLOCK = root.TM_AUTODECO.stock.Block,
      BOARD = root.TM_AUTODECO.stock.BlockBridge,
      soils = new Set([grass, rock]),
      FAR = 26,
      cell = (x, y, z) => ((x + 4096) * 8192 + z + 4096) * 2048 + y + 1024,
      cars = new Map(), // by squares of eight tiles: the drive's points there
      square = (x, z) => (Math.floor(x / 8) + 1024) * 4096 + Math.floor(z / 8) + 1024;
    for (const c of drive) cars.has(square(c.x, c.z)) ? cars.get(square(c.x, c.z)).push(c) : cars.set(square(c.x, c.z), [c]);
    const carsAt = new Map(); // the same, all that are near a square
    const nearby = (x, z) => {
      const k = square(x, z);
      if (!carsAt.has(k)) {
        const l = [];
        for (let a = -32; a <= 32; a += 8) for (let b = -32; b <= 32; b += 8) l.push(...(cars.get(square(x + a, z + b)) ?? []));
        carsAt.set(k, l);
      }
      return carsAt.get(k);
    };
    // The parts near the drive, their tiles and their faces, those by plane and squares of eight tiles in it.
    const cells = new KeyMap(),
      solid = new KeyMap(),
      planes = new Map(),
      all = [],
      ways = new Map(); // which way a face looks -> a number
    parts.forEach((p, i) => {
      const s = shape(p);
      if (!s && p.id != BLOCK) return;
      if (!nearby(p.x, p.z).some((c) => Math.hypot(c.x - p.x, c.z - p.z) < FAR + 6)) return;
      const t = s ?? shape({ ...p, rot: 0 });
      if (!t) return;
      const q = { p, i, s: t, thing: !!thing(i), at: [p.x, p.y, p.z], met: null };
      all.push(q);
      for (let x = Math.floor(t.lo[0] + p.x + 0.01); x < t.hi[0] + p.x - 0.01; x++) for (let y = Math.floor(t.lo[1] + p.y + 0.01); y < t.hi[1] + p.y - 0.01; y++) for (let z = Math.floor(t.lo[2] + p.z + 0.01); z < t.hi[2] + p.z - 0.01; z++) {
        const k = cell(x, y, z),
          l = cells.get(k);
        l ? l.push(q) : cells.set(k, [q]);
        if (p.id == BLOCK) solid.set(k, 1);
      }
      t.spans ??= t.planes.map(([a, b, c, d]) => {
        const n = [a, b, c],
          m = [0, 1, 2].reduce((g, h) => (Math.abs(n[h]) > Math.abs(n[g]) + 1e-3 ? h : g), 0),
          [u, w] = [0, 1, 2].filter((h) => h != m),
          v = t.verts.filter((e) => Math.abs(a * e[0] + b * e[1] + c * e[2] - d) < 0.02).map((e) => [e[u], e[w]]),
          mid = [0, 1].map((h) => v.reduce((g, e) => g + e[h], 0) / v.length);
        v.sort((e, f) => Math.atan2(e[1] - mid[1], e[0] - mid[0]) - Math.atan2(f[1] - mid[1], f[0] - mid[0]));
        return { n, m, u, w, d, v, name: n.map((e) => Math.round(e * 50)).join(), lo: [0, 1].map((h) => Math.min(...v.map((e) => e[h]))), hi: [0, 1].map((h) => Math.max(...v.map((e) => e[h]))) };
      });
      q.faces = t.spans.map((f) => {
        if (!ways.has(f.name)) ways.set(f.name, ways.size);
        const D = f.d + f.n[0] * p.x + f.n[1] * p.y + f.n[2] * p.z,
          e = { q, f, D, x: q.at[f.u], y: q.at[f.w], keys: [] };
        for (let a = Math.floor((f.lo[0] + e.x + 0.01) / 8); a <= Math.floor((f.hi[0] + e.x - 0.01) / 8); a++) for (let b = Math.floor((f.lo[1] + e.y + 0.01) / 8); b <= Math.floor((f.hi[1] + e.y - 0.01) / 8); b++) e.keys.push([a, b]);
        return e;
      });
      for (const e of q.faces) for (const [a, b] of e.keys) {
        const k = keyOf(e, 0, a, b);
        planes.has(k) ? planes.get(k).push(e) : planes.set(k, [e]);
      }
    });
    function keyOf(e, t, a, b) {
      return (((ways.get(e.f.name) * 65536 + Math.round(e.D * 20) + t + 32768) * 1024 + a + 512) * 1024 + b + 512);
    }
    // What two faces in one plane share, or null.
    const shared = (e, g) => {
      let both = g.f.v.map((v) => [v[0] + g.x, v[1] + g.y]);
      const o = e.f.v;
      for (let i = 0; i < o.length && both.length > 2; i++) {
        const x0 = o[i][0] + e.x,
          y0 = o[i][1] + e.y,
          x1 = o[(i + 1) % o.length][0] + e.x,
          y1 = o[(i + 1) % o.length][1] + e.y,
          s = (v) => (x1 - x0) * (v[1] - y0) - (y1 - y0) * (v[0] - x0);
        both = both.flatMap((v, j) => {
          const n = both[(j + 1) % both.length],
            a = s(v),
            b = s(n),
            cut = a >= 0 == b >= 0 ? [] : [[0, 1].map((h) => v[h] + ((n[h] - v[h]) * a) / (a - b))];
          return a >= 0 ? [v, ...cut] : cut;
        });
      }
      return both.length > 2 && Math.abs(both.reduce((a, v, i) => a + v[0] * both[(i + 1) % both.length][1] - v[1] * both[(i + 1) % both.length][0], 0)) >= 0.02 ? both : null;
    };
    const filled = (o, but) => (cells.get(cell(Math.floor(o[0]), Math.floor(o[1]), Math.floor(o[2]))) ?? []).some((r) => r != but && r.s.planes.every(([a, b, c, d]) => a * (o[0] - r.at[0]) + b * (o[1] - r.at[1]) + c * (o[2] - r.at[2]) < d + 1e-3));
    // Whether the driver sees that place from close by, looking ahead.
    const seen = (o, n) => {
      for (const c of nearby(o[0], o[2])) {
        const d = [o[0] - c.x, o[1] - c.y - 0.6, o[2] - c.z],
          l = Math.hypot(...d);
        if (l > FAR || l < 0.5 || d[0] * c.hx + d[2] * c.hz < 0.42 * l || n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > -0.025 * l) continue;
        const k = Math.ceil(l * 2);
        let free = true;
        for (let m = 1; m < k - 1 && free; m++) free = !solid.has(cell(...o.map((v, h) => Math.floor(v + n[h] * 0.05 - (d[h] * m) / k))));
        if (free) return true;
      }
      return false;
    };
    const shows = (e, g) => {
      const both = shared(e, g);
      if (!both) return false;
      const { n, u, w, m } = e.f,
        mid = [0, 1].map((h) => both.reduce((s, v) => s + v[h], 0) / both.length);
      return [mid, ...both.map((v) => [0, 1].map((h) => v[h] * 0.85 + mid[h] * 0.15))].some((v) => {
        const o = [0, 0, 0];
        (o[u] = v[0]), (o[w] = v[1]), (o[m] = (Math.max(e.D, g.D) - n[u] * v[0] - n[w] * v[1]) / n[m]);
        for (let h = 0; h < 3; h++) o[h] += n[h] * 0.035;
        return o[1] > 0.05 && !filled(o) && seen(o, n);
      });
    };
    // Whom a part shares a plane with where it can be seen: part -> how many places. (Asked for few of them.)
    const touch = (e, t) => e.keys.flatMap(([a, b]) => planes.get(keyOf(e, t, a, b)) ?? []);
    const pairs = new Map(),
      meets = (q, r) => {
        const k = q.i < r.i ? q.i * 1e6 + r.i : r.i * 1e6 + q.i;
        if (!pairs.has(k)) {
          let n = 0;
          for (const e of q.faces) for (const g of r.faces) if (e.f.name == g.f.name && Math.abs(e.D - g.D) <= 0.03 && shows(e, g)) n++;
          pairs.set(k, n);
        }
        return pairs.get(k);
      },
      beside = (q) => (q.met ??= [...new Set(q.faces.flatMap((e) => [-1, 0, 1].flatMap((t) => touch(e, t).map((g) => g.q))))].filter((r) => r != q));
    const col = new Map(), // tried colours
      of = (q) => col.get(q) ?? q.p.color,
      clash = (q) => beside(q).filter((r) => of(r) != of(q) && meets(q, r)),
      may = (q) => q.p.id < 1000 && q.s.own != 'small' && soils.has(q.p.color);
    let bad = [];
    for (const l of planes.values()) if (l.some((e) => e.q.p.color != l[0].q.p.color)) for (const e of l) bad.push(e.q);
    bad = [...new Set(bad)].sort((a, b) => a.i - b.i);
    const count = (set) => {
      let n = 0;
      for (const q of set) for (const r of clash(q)) n += set.has(r) ? meets(q, r) / 2 : meets(q, r);
      return n;
    };
    // How much a part would look out of place in the colour: by what shows of its top and its sides.
    const cost = (q, c) => (q.thing ? (c == grass ? 0.8 : 0.25) : 0.05) + (c == grass && !q.s.spans.some((f) => f.n[1] > 0.5 && f.n[1] < 0.99) ? 0.1 : 0);
    for (let round = 0; round < 4; round++) {
      let changed = 0;
      for (const q of bad) {
        for (const r of clash(q)) {
          if (q.p.color == r.p.color) continue;
          let best = null;
          for (const [a, c] of [[q, r.p.color], [r, q.p.color]]) {
            if (!(may(a) && soils.has(c)) && !(a.p.id == BOARD && c < 1000)) continue;
            const set = new Set([a]);
            let paid = cost(a, c);
            for (let n = 0; n < 24; n++) {
              for (const e of set) col.set(e, c);
              const now = count(set);
              const next = now ? [...new Set([...set].flatMap(clash))].filter((e) => !set.has(e) && ((may(e) && soils.has(c)) || e.p.id == BOARD)) : [];
              col.clear();
              const gain = count(set) - now;
              if (gain > 0 && (!best || gain - paid > best.worth)) best = { set: [...set], c, worth: gain - paid };
              if (!next.length || set.size + next.length > 40) break;
              for (const e of next) set.add(e), (paid += cost(e, c));
            }
          }
          if (best && best.worth > 0) for (const e of best.set) e.p.color != best.c && ((e.p.color = best.c), changed++);
        }
      }
      if (!changed) break;
    }
    const gone = new Set();
    for (const q of bad) {
      if (q.s.own != 'small' || !clash(q).length) continue;
      const { lo, hi } = q.s,
        inner = [0.03, 0.5, 0.97].flatMap((h) => [0.1, 0.9].flatMap((a) => [0.1, 0.9].map((b) => [lo[0] + a * (hi[0] - lo[0]) + q.p.x, lo[1] + h * (hi[1] - lo[1]) + q.p.y, lo[2] + b * (hi[2] - lo[2]) + q.p.z])));
      if (inner.every((o) => filled(o, q))) gone.add(q.p);
    }
    return gone.size ? parts.filter((p) => !gone.has(p)) : parts;
  }

  // Nothing hollow may be looked into from the air or from a road high up (tests: scratch/jumpholes). The finished map in tiles: narrow is every
  // free tile no cube of N tiles reaches from outside, deep how far it lies behind that. What the car sees of it 3 tiles deep or more
  // is closed at its mouth, flush with the land beside it; a small steep pit gets level ground, bare floor between walls a skin of ground.
  // d: {parts, own, S, worldTiles, blocked(x, y, z), plant(p), thing(p): stands on the ground, name(p): its number, ground, rock}. Gives {add, drop: numbers of plants}.
  function closeHoles({ parts, own, S, worldTiles, blocked, plant, thing, name, ground, rock }) {
    const BLOCK = root.TM_AUTODECO.stock.Block,
      LOOK = 44, // tiles: what is further off is small in the picture
      add = [],
      drop = new Set();
    // ---- from where the car looks: in the air, on walls and high over the land beside it ----
    const tops = new Map(), // column -> how high the land is there
      col = (x, z) => (Math.floor(x) + 4096) * 8192 + Math.floor(z) + 4096;
    for (const p of parts) if (!plant(p)) for (const [x, y, z] of worldTiles(p)) if (!(tops.get(col(x, z)) > y)) tops.set(col(x, z), Math.floor(y) + 1);
    let eyes = [];
    S.forEach((p, i) => {
      if (i % 2) return;
      const a = S[Math.max(0, i - 1)],
        b = S[Math.min(S.length - 1, i + 2)];
      let air = false;
      for (let j = Math.max(0, i - 4); j <= Math.min(S.length - 1, i + 4); j++) air ||= !!S[j].air;
      const steep = Math.hypot(b.x - a.x, b.z - a.z) < Math.abs(b.y - a.y);
      let ok = air || steep;
      for (let k = 0, low = 0; k < 16 && !ok; k++) ok = (low += (tops.get(col(p.x + Math.cos((k * Math.PI) / 4) * (k < 8 ? 5 : 9), p.z + Math.sin((k * Math.PI) / 4) * (k < 8 ? 5 : 9))) ?? 0) <= p.y - 4) >= 5;
      if (!ok) return;
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        sx = (-(b.z - a.z) / l) * 3,
        sz = ((b.x - a.x) / l) * 3;
      for (const [u, s] of air ? [[0.6, 0], [3.6, 0], [1.6, 1], [1.6, -1]] : [[0.6, 0]]) {
        eyes.push([p.x + sx * s, p.y + u, p.z + sz * s, steep, s]);
      }
    });
    if (!eyes.length) return { add, drop };
    const low = (k) => Math.floor(eyes.reduce((a, e) => Math.min(a, e[k]), 1e9)),
      high = (k) => Math.ceil(eyes.reduce((a, e) => Math.max(a, e[k]), -1e9)),
      x0 = low(0) - LOOK - 8,
      z0 = low(2) - LOOK - 8,
      y0 = Math.max(0, low(1) - LOOK - 8),
      X = high(0) + LOOK + 8 - x0,
      Z = high(2) + LOOK + 8 - z0,
      Y = high(1) + 16 - y0,
      F = X * Z,
      L = F * Y;
    if (L > 6e7) return { add, drop };
    // ---- the map: 1 ours, 2 the track's, 0 free. tint: the colour of a tile that is one solid block of ours ----
    const occ = new Uint8Array(L),
      tint = new Uint8Array(L),
      built = new Uint8Array(L), // tiles of houses, gates and the like: their openings stay
      green = new Map(), // tile -> the plant there
      at = (x, y, z) => ((x -= x0), (z -= z0), (y -= y0), x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z ? -1 : (y * Z + z) * X + x),
      put = (p, v) => {
        const house = v == 1 && thing(p),
          full = v == 1 && !house && p.id == BLOCK && !(p.rot % 1) && p.x % 1 == 0 && p.y % 1 == 0 && p.z % 1 == 0;
        for (const [x, y, z] of worldTiles(p)) {
          const q = at(Math.floor(x), Math.floor(y), Math.floor(z));
          if (q < 0) continue;
          if (occ[q] != 2) occ[q] = v;
          if (full) tint[q] = p.color;
          if (house) built[q] = 1;
        }
      };
    for (const p of own) put(p, 2);
    for (const p of parts) {
      if (!plant(p)) put(p, 1);
      else for (const [x, y, z] of worldTiles(p)) green.set(at(Math.floor(x), Math.floor(y), Math.floor(z)), p);
    }
    const D6 = [1, -1, X, -X, F, -F],
      inner = (q) => q % X > 0 && q % X < X - 1 && ((q / X) | 0) % Z > 0 && ((q / X) | 0) % Z < Z - 1;
    function behind(n) {
      const deep = new Uint8Array(L).fill(255),
        run = new Uint8Array(L),
        wide = new Uint8Array(L),
        fit = new Uint8Array(L),
        go = new Int32Array(L);
      for (let q = L - 1; q >= 0; q--) run[q] = occ[q] ? 0 : Math.min(n, ((q + 1) % X ? run[q + 1] : 0) + 1);
      for (let q = 0; q < L; q++) {
        let ok = run[q] >= n && ((q / X) | 0) % Z <= Z - n;
        for (let k = 1; k < n && ok; k++) ok = run[q + k * X] >= n;
        wide[q] = +ok;
      }
      for (let q = 0; q < L; q++) {
        let ok = wide[q];
        for (let k = 1; k < n && ok; k++) ok = q + k * F >= L || wide[q + k * F];
        fit[q] = +!!ok;
      }
      let g = 0;
      const take = (q) => fit[q] && ((fit[q] = 0), (go[g++] = q));
      for (let q = L - F; q < L; q++) take(q);
      for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) take((y * Z + z) * X), take((y * Z + z) * X + X - n);
      for (let h = 0; h < g; h++) for (const e of D6) if (go[h] + e >= 0 && go[h] + e < L) take(go[h] + e);
      // Every tile the cube covers, one direction after the other: how many tiles of it are still to come.
      const on = run.fill(0);
      for (let h = 0; h < g; h++) on[go[h]] = n;
      for (const [e, first] of [[1, (q) => q % X == 0], [X, (q) => ((q / X) | 0) % Z == 0], [F, (q) => q < F]]) {
        for (let q = 0; q < L; q++) if (!on[q] && q >= e && on[q - e] > 1 && !first(q)) on[q] = on[q - e] - 1;
        for (let q = 0; q < L; q++) if (on[q]) on[q] = n;
      }
      for (let q = 0; q < L; q++) if (on[q]) deep[q] = 0;
      let line = [];
      for (let q = F; q < L - F; q++) if (!deep[q] && D6.some((e) => deep[q + e] == 255 && !occ[q + e])) line.push(q);
      for (let m = 1; m < 60 && line.length; m++) {
        const next = [];
        for (const q of line) for (const e of D6) if (q + e >= 0 && q + e < L && !occ[q + e] && deep[q + e] == 255) (deep[q + e] = m), next.push(q + e);
        line = next;
      }
      return deep;
    }
    eyes = eyes.filter((e) => !e[4] || !occ[at(...e.slice(0, 3).map(Math.floor))]);
    const by = new Map(); // the eyes by squares of 16
    eyes.forEach((e) => {
      const k = Math.floor(e[0] / 16) * 4096 + Math.floor(e[2] / 16);
      by.has(k) ? by.get(k).push(e) : by.set(k, [e]);
    });
    const near = new Set(); // round the camera nothing is closed, on a wall further off: it looks out sideways there
    for (const e of eyes) for (let R = e[3] ? 7 : 3, a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) if (a * a + b * b + c * c < (R + 0.6) ** 2) near.add(at(Math.floor(e[0]) + a, Math.floor(e[1]) + c, Math.floor(e[2]) + b));
    const seen = (q) => {
      const o = [(q % X) + x0 + 0.5, Math.floor(q / F) + y0 + 0.5, (((q / X) | 0) % Z) + z0 + 0.5];
      for (let a = -4; a < 5; a++) for (let b = -4; b < 5; b++) for (const e of by.get((Math.floor(o[0] / 16) + a) * 4096 + Math.floor(o[2] / 16) + b) ?? []) {
        const d = [o[0] - e[0], o[1] - e[1], o[2] - e[2]],
          n = Math.ceil(Math.hypot(...d) * 2);
        if (n > 2 * LOOK) continue;
        let free = true;
        for (let m = 1; m < n && free; m++) {
          const c = at(Math.floor(e[0] + (d[0] * m) / n), Math.floor(e[1] + (d[1] * m) / n), Math.floor(e[2] + (d[2] * m) / n));
          free = c < 0 || !occ[c];
        }
        if (free) return true;
      }
      return false;
    };
    const WAYS = [];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const h of [0, 1]) if (a || b) WAYS.push([a, h, b]);
    for (const e of [[1, 2, 0], [-1, 2, 0], [0, 2, 1], [0, 2, -1], [0, 1, 0]]) WAYS.push(e);
    // How much a tile is closed in: of 21 ways, level and up, those that end within 14 tiles.
    const shut = (q) => {
      const x = (q % X) + x0 + 0.5, y = Math.floor(q / F) + y0 + 0.5, z = (((q / X) | 0) % Z) + z0 + 0.5;
      let n = 0;
      for (const [a, b, c] of WAYS) {
        const l = Math.hypot(a, b, c);
        for (let t = 0.75; t < 14; t += 0.5) {
          const e = at(Math.floor(x + (a / l) * t), Math.floor(y + (b / l) * t), Math.floor(z + (c / l) * t));
          if (e < 0) break;
          if (occ[e]) {
            n++;
            break;
          }
        }
      }
      return n / WAYS.length;
    };
    const roofed = (q) => {
      for (let n = 1; n < 16 && q + n * F < L; n++) if (occ[q + n * F]) return occ[q + n * F] == 1;
      return false;
    };
    const way = new Uint8Array(L); // within 5 tiles of the drive
    for (const p of S) for (let c = -5; c < 6; c++) for (let a = -5; a < 6; a++) for (let b = -5; b < 6; b++) way[Math.max(0, at(Math.floor(p.x) + a, Math.floor(p.y) + c, Math.floor(p.z) + b))] = 1;
    // ---- what is to be filled ----
    const pits = new Set(),
      want = new Set(),
      free = (q) => q >= 0 && q < L && !occ[q] && inner(q) && !near.has(q) && !blocked((q % X) + x0, Math.floor(q / F) + y0, (((q / X) | 0) % Z) + z0);
    // Each narrow place by itself: it is only closed where that hides most of what was seen of it, or bars and shelves would be left.
    const mouth = (deep, least, bad) => {
      const was = new Uint8Array(L);
      for (let s = 0; s < L; s++) {
        if (occ[s] || was[s] || !(deep[s] >= least && deep[s] < 60)) continue;
        const room = [s],
          go = [],
          shutBy = new Set(),
          met = new Set();
        was[s] = 1;
        for (let h = 0; h < room.length; h++) {
          const q = room[h];
          if (inner(q) && (q < F ? !y0 : occ[q - F] || occ[q + 1] || occ[q - 1] || occ[q + X] || occ[q - X]) && bad(q) && seen(q)) go.push(q);
          for (const e of D6) if (q + e >= 0 && q + e < L && !occ[q + e] && !was[q + e] && deep[q + e] >= least && deep[q + e] < 60) (was[q + e] = 1), room.push(q + e);
        }
        if (!go.length) continue;
        let land = 0,
          house = 0;
        for (const q of go) for (const e of D6) if (occ[q + e] == 1) built[q + e] ? house++ : land++;
        if (house >= land) continue;
        // In from the open air as far as nothing may stand there (beside the deck, in the way of the car); the first free tiles are the lid.
        const line = [],
          enter = (q) => !met.has(q) && !occ[q] && deep[q] && (met.add(q), free(q) || want.has(q) ? shutBy.add(q) : line.push(q)),
          back = go.slice(),
          come = new Set(go);
        for (let h = 0; h < back.length; h++) {
          if (deep[back[h]] == 1) enter(back[h]);
          else for (const e of D6) if (!come.has(back[h] + e) && !occ[back[h] + e] && deep[back[h] + e] && deep[back[h] + e] < deep[back[h]]) come.add(back[h] + e), back.push(back[h] + e);
        }
        for (let h = 0; h < line.length && h < 4000; h++) for (const e of D6) if (line[h] + e >= 0 && line[h] + e < L) enter(line[h] + e);
        if (!shutBy.size) continue;
        // Closed by the lid alone, else by filling it up to its mouth, whichever leaves little enough to see.
        const left = (tiles) => {
          for (const q of tiles) occ[q] = 3;
          const n = go.filter((q) => occ[q] != 3 && seen(q)).length;
          for (const q of tiles) occ[q] = 0;
          return n;
        };
        if (left(shutBy) > go.length * 0.35) {
          const full = [...new Set([...come, ...room])].filter((q) => free(q) || want.has(q));
          if (full.length > 600 || left(full) > go.length * 0.6) {
            continue;
          }
          for (const q of full) shutBy.add(q);
        }
        for (const q of shutBy) want.add(q);
      }
    };
    const narrow = behind(3);
    mouth(narrow, 3, (q) => shut(q) >= 0.82);
    mouth(behind(5), 2, (q) => !way[q] && roofed(q) && shut(q) >= (q < F ? 0.5 : 0.78));
    // Pits: ground lower than all that is round it, as the water would stand in it.
    {
      const h = new Int16Array(F),
        lev = new Int16Array(F).fill(-1),
        rows = [];
      for (let q = 0; q < F; q++) {
        let y = Y - 1;
        while (y >= 0 && !occ[y * F + q]) y--;
        h[q] = y + 1;
      }
      const push = (q, v) => ((lev[q] = v), (rows[v] ??= []).push(q));
      for (let q = 0; q < F; q++) if (q < X || q >= F - X || q % X == 0 || q % X == X - 1) push(q, h[q]);
      for (let v = 0; v <= Y; v++) for (let i = 0; i < (rows[v]?.length ?? 0); i++) for (const e of [1, -1, X, -X]) {
        const q = rows[v][i] + e;
        if (q >= 0 && q < F && lev[q] < 0) push(q, Math.max(v, h[q]));
      }
      const was = new Uint8Array(F);
      for (let s = 0; s < F; s++) {
        if (was[s] || lev[s] - h[s] < 2) continue;
        const c = [s];
        was[s] = 1;
        let most = 0;
        for (let i = 0; i < c.length; i++) {
          most = Math.max(most, lev[c[i]] - h[c[i]]);
          for (const e of [1, -1, X, -X]) if (!was[c[i] + e] && lev[c[i] + e] - h[c[i] + e] >= 2) (was[c[i] + e] = 1), c.push(c[i] + e);
        }
        if (most < 3 || c.length > 60 || most < 0.6 * Math.sqrt(c.length) || !c.some((q) => seen(h[q] * F + q))) continue;
        // Level ground as high as nothing is in the way of most of it, and walls where that is lower.
        const can = new Map(c.map((q) => {
          let y = lev[q];
          while (y > h[q] && !free((y - 1) * F + q)) y--;
          return [q, y];
        }));
        let to = 0,
          most2 = 0;
        for (let v = 1; v <= Y; v++) {
          let n = 0,
            up = 0;
          for (const [q, y] of can) if (h[q] < v) (up += Math.min(y, v) - h[q]), (n += y >= Math.min(v, lev[q]) ? 1 : -1.5);
          if (n > 0 && up > most2) (most2 = up), (to = v);
        }
        if ([...can].filter(([q, y]) => y < lev[q] - 2).length <= c.length * 0.4) to = Y;
        const top = (q) => (can.has(q) ? Math.max(h[q], Math.min(to, can.get(q))) : 1e9);
        for (const q of c) for (let l = Math.max(h[q], Math.min(top(q) - 1, ...[1, -1, X, -X].map((e) => top(q + e)))); l < top(q); l++) if (free(l * F + q)) want.add(l * F + q), pits.add(l * F + q);
      }
    }
    // Bare floor in a gap no square of 7 fits into, walled in on three quarters of its rim.
    if (!y0) {
      const R = 7,
        calm = new Uint8Array(F),
        sum = new Int32Array((X + 1) * (Z + 1));
      for (let j = 0; j < Z; j++) for (let i = 0, r = 0; i < X; i++) (r += occ[j * X + i] ? 0 : 1), (sum[(j + 1) * (X + 1) + i + 1] = sum[j * (X + 1) + i + 1] + r);
      for (let j = 0; j + R <= Z; j++) for (let i = 0; i + R <= X; i++) if (sum[(j + R) * (X + 1) + i + R] - sum[j * (X + 1) + i + R] - sum[(j + R) * (X + 1) + i] + sum[j * (X + 1) + i] == R * R) for (let b = 0; b < R; b++) calm.fill(1, (j + b) * X + i, (j + b) * X + i + R);
      for (let n = 0; n < 3; n++) for (const q of [...calm.keys()].filter((q) => q >= X && q < F - X && !occ[q] && !calm[q] && (calm[q + 1] || calm[q - 1] || calm[q + X] || calm[q - X]))) calm[q] = 1;
      const was = new Uint8Array(F);
      for (let s = X; s < F - X; s++) {
        if (occ[s] || calm[s] || was[s]) continue;
        const c = [s];
        was[s] = 1;
        let rim = 0,
          wall = 0;
        for (let i = 0; i < c.length; i++) for (const e of [1, -1, X, -X]) {
          const q = c[i] + e;
          if (occ[q]) rim++, (wall += occ[q + F] && (occ[q] == 1 || (occ[q + 2 * F] && occ[q + 3 * F])) ? 1 : 0);
          else if (calm[q]) rim++;
          else if (q >= X && q < F - X && !was[q]) (was[q] = 1), c.push(q);
        }
        if (wall >= rim * 0.7 && c.length < 400 && c.some(seen)) for (const q of c) if (free(q)) want.add(q);
      }
    }
    // What makes more narrow places than it closes, beside a road say, is left out: heap by heap, by what is seen before and after.
    {
      const round = new Set(); // the tiles within 6 of what is to be filled
      for (const q of want) for (let a = -6; a < 7; a++) for (let b = -6; b < 7; b++) for (let c = -6; c < 7; c++) if (q + c * F >= F && q + c * F + b * X + a < L - F) round.add(q + a + b * X + c * F);
      const heap = new Map(), // tile -> its heap: how much it closes less what it opens
        dark = (deep) => {
          const l = new Set();
          for (const q of round) if (deep[q] >= 2 && !occ[q] && inner(q) && D6.some((e) => occ[q + e]) && shut(q) >= 0.8 && seen(q)) l.add(q);
          return l;
        };
      for (const s of want) {
        if (heap.has(s)) continue;
        const g = { n: 0, tiles: [s] };
        heap.set(s, g);
        for (let i = 0; i < g.tiles.length; i++) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
          const q = g.tiles[i] + a + b * X + c * F;
          if (want.has(q) && !heap.has(q)) heap.set(q, g), g.tiles.push(q);
        }
      }
      for (const q of want) heap.get(q).n += pits.has(q) ? 0.25 : 0;
      const was = dark(narrow);
      for (const q of want) occ[q] = 3;
      const is = dark(behind(3));
      for (const q of want) occ[q] = 0;
      for (const [l, o, v] of [[was, is, 1], [is, was, -1]]) for (const q of l) {
        if (o.has(q)) continue;
        // The nearest heap within 6 tiles answers for it.
        let best = null;
        for (let R = 0; R < 7 && !best; R++) for (let a = -R; a <= R && !best; a++) for (let b = -R; b <= R && !best; b++) for (let c = -R; c <= R && !best; c += Math.max(Math.abs(a), Math.abs(b)) == R ? 1 : 2 * R) best = heap.get(q + a + b * X + c * F);
        if (best) best.n += v;
      }
      for (const [q, g] of heap) if (g.n <= 0) want.delete(q);
    }
    // ---- the blocks: 4 by 4, 4 by 2 and 2 by 2, lying or upright, also into blocks of their own colour or where nobody sees them ----
    const hid = (q) => D6.every((e) => occ[q + e] || want.has(q + e)),
      shapes = [];
    const { Block, HalfBlock, QuarterBlock } = root.TM_AUTODECO.stock;
    for (const id of [Block, HalfBlock, QuarterBlock]) for (let axis = 0; axis < 6; axis++) for (let rot = 0; rot < 4; rot++) {
      const ts = worldTiles({ id, x: 0, y: 0, z: 0, rot, axis }),
        k = ts.map(String).sort().join('/');
      if (!shapes.some((s) => s.k == k)) shapes.push({ id, axis, rot, ts, k });
    }
    const left = new Set(want);
    // The colour most of the solid tiles beside these have. What lies open to the sky is ground.
    const colourOf = (ts) => {
      const n = new Map([[ground, 0], [rock, 0]]);
      for (const q of ts) {
        if (!occ[q + F] && !want.has(q + F)) n.set(ground, n.get(ground) + 0.5);
        for (const e of D6) if (tint[q + e]) n.set(tint[q + e], (n.get(tint[q + e]) ?? 0) + (Math.abs(e) == F ? 0.5 : 1));
      }
      return [...n].sort((a, b) => b[1] - a[1])[0][0];
    };
    for (const q0 of [...want].sort((a, b) => b - a)) {
      if (!left.has(q0)) continue;
      const x = (q0 % X) + x0, y = Math.floor(q0 / F) + y0, z = (((q0 / X) | 0) % Z) + z0;
      let best = null;
      for (const s of shapes) for (const [a, b, c] of s.ts) {
        const px = x - a, py = y - b, pz = z - c,
          ts = s.ts.map(([i, j, k]) => (py + j < 0 ? -1 : at(px + i, py + j, pz + k)));
        // Into a slope or out into the narrow place it may go too where it must, never into the way or the track.
        let n = 0;
        for (const q of ts) {
          if (q < 0 || occ[q] == 2) n = -99;
          else if (left.has(q)) n++;
          else if (!want.has(q) && !tint[q]) n -= blocked((q % X) + x0, Math.floor(q / F) + y0, (((q / X) | 0) % Z) + z0) ? 99 : occ[q] ? 0.12 : narrow[q] ? 0.06 : 0.4;
        }
        if (n <= 0) continue;
        if (best && n <= best.n) continue;
        const color = colourOf(ts.filter((q) => want.has(q)));
        if (ts.some((q) => !want.has(q) && tint[q] && tint[q] != color && !hid(q))) continue;
        best = { n, s, px, py, pz, ts, color };
      }
      if (!best) continue;
      add.push({ id: best.s.id, x: best.px, y: best.py, z: best.pz, rot: best.s.rot, axis: best.s.axis, color: best.color });
      for (const q of best.ts) {
        left.delete(q);
        // What grew there goes whole.
        for (const e of [q, q - F, q - 2 * F]) if (green.has(e)) drop.add(name(green.get(e)));
      }
    }
    return { add, drop };
  }

  // KEEPS: the panel may offer the pieces groups() names to keep for the next run.
  root.TM.autodecoLand = { plan, settle, mend, closeHoles, MOST_PARTS, STORIES, LOOKS, KINDS, PLANTS, KEEPS: true };
})();
