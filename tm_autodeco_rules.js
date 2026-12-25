// Auto deco's word: what the player typed, kept. tm_autodeco_places.js reads the sentence, this file sees to it that the map
// is what the sentence says. Loaded after tm_autodeco_prompt.js and before tm_autodeco_land.js. Without a wish there are no
// rules, and nothing here runs: such a map is the same as ever.
//
// make(wish, theme) -> rules, of which the engine and the land ask:
// - gate: everything that is added to a map goes through add() and is then named in placed: both ask here (pass, named).
//   What was refused, or is not among what "only" allows, does not come in, whoever built it. This is the one place for it:
//   a new kind of planting or building needs no line of its own, only its name in NAMES or its part in kindOf.
// - swap: what grows, by its place on the map: the trees that belong there instead of the season's.
// - story, orders: the plan without what is refused, so that no ground is taken for it.
// - theme, tones: the colours of the ground. heights: mountains, hills and flat land. sea: the shape of the water.
// - place: what the wish promises and nobody has built so far. sections: each part of the drive in its own land.
// - last, report: the finished map once more, counted. What is told comes from there and never from the wish.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
    ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
    words = (s) => s.trim().split(/\s+/);

  // ==== what a thing is ===============================================================================================
  // The keys are those of THINGS in tm_autodeco_places.js, and a few that have no word there: bushes, grass, buildings.
  const SPECIES = ['trees', 'pines', 'palms', 'cacti', 'deadtrees', 'xmastree'],
    HOMES = ['house', 'village', 'manor', 'inn', 'row'],
    BUILT = [...HOMES, 'church', 'tower', 'barn', 'windmill', 'lighthouse', 'castle', 'temple', 'pagoda', 'pyramid', 'market', 'camp'],
    HOME = /^(house|row|inn|manor|cabin)$/i,
    DINOS = ['longneck', 'horned', 'plated', 'armoured', 'hunter', 'sail'];
  // What grows and lies there by itself, and what an empty land goes without.
  const WILD = [...SPECIES, 'bushes', 'grass', 'log', 'rocks', 'water', 'waterfall', 'cliffs', 'mesa', 'rockarch'],
    LEFT = ['animals', 'dinosaurs', 'lamp', 'lights', 'flags', 'signs', 'fence', 'barrier', 'mesa', 'rockarch', 'boat', 'ship', 'pier', 'water', 'waterfall', 'obelisk', 'statue', 'torii', 'shrine', 'aqueduct', 'well', 'crops', 'log', 'bench', 'tunnel', 'gate'];
  // The names things get when they are placed (placed[].name). The first line that fits: a thing may be several.
  const NAMES = [
    // (of the cities)
    [/^(rialto|canal bridge|footbridge)$/, 'bridge'], [/^(campanile|needle|ironTower|redTower)$/, 'tower lattice needle built'], [/^dome$/, 'church built'], [/^empire$/, 'skyscraper built'], [/^liberty$/, 'statue built'], [/^(railway|tram)$/, 'train'], [/^taxi$/, 'vehicles'],
    [/^(signals|crossing)$/, 'street'], [/^banner$/, 'flags signs neon'], [/^vend$/, 'shops'],
    [/^bridge: (\w+)/i, (m) => ['bridge', { cable: 'stayed' }[m[1].toLowerCase()] ?? m[1].toLowerCase()]],
    [/^(PineGrand|Pine)/, 'pines'], [/^XmasTree/, 'pines xmastree'], [/^(TreeDead)/, 'deadtrees trees'], [/^Tree/, 'trees'], [/^Palm|group of palms/i, 'palms'], [/^Cactus/, 'cacti'],
    [/^Bush/, 'bushes'], [/^(Tuft|grass|reeds)/i, 'grass'], [/^Log/, 'log'],
    [/rock with a tree/i, 'rocks trees'], [/red rock|overgrown rock/i, 'rocks'],
    [/^(Rock arch|Jagged ridge|Rocks? that (stand|lean))/i, 'rockarch rocks'], [/^gate into/i, 'gate built'],
    // (Before the rock arches: an arch of ice is ice.)
    [/^IceSpire/, 'iceberg'], [/\bice\b|icicle|glacier/i, 'ice'], [/^snow(?!man)/i, 'snow'],
    [/^Mesa|^Butte|^Hoodoo|table rock/i, 'mesa rocks'], [/^(RockArch|natural arch)/i, 'rockarch rocks'], [/^(Crystal|Geode)/, 'crystals'], [/^StandingStones?$/, 'stonering graves rocks'],
    [/^(Boulder|Rock|Pebble|Scree|Crag\w|fallen rock|wet rock|stone in the water)|rock (needle|horns|spires)|the rock at the end/i, 'rocks'], [/natural bridge/i, 'rocks'],
    [/trees that meet|row of trees|group of trees|giant tree|one tree|tree at the end|tall trees/i, 'trees'],
    [/^(Lamp|Lights)|lamp|lantern|harbour light|beacon/i, 'lamp lights'], [/^Fence|^rail$|fence|corner barrier/i, 'fence barrier'], [/^Flag|flags|banner|bunting/i, 'flags'],
    [/^(corner board|signpost|finish board|board)/i, 'signs'], [/^(masonry|coping|balustrade|rail|milestone|colonnade|arcade|pergola)|roofed|the way to its door/i, 'laid'], [/^Stand$/, 'stadium built'], [/^DirtHay|^hay/i, 'hay'], [/^Ruin$/, 'ruins built'],
    [/^(castle|citadel|keep)$|castle at the end|keep at the end/i, 'castle built'], [/gatehouse|battlement|castle wall|^gate$|bastion|castlewall/i, 'castle built gate'],
    [/roofs on the ridge|city in the cliff/i, 'house built'], [/(?<!light)house|^(annex|row|inn|manor|cabin)$/i, (m, s) => [...(HOMES.includes(s) && s != 'house' ? [s] : []), 'house', 'built']],
    [/^(church|chapel)|chapel|church/i, 'church built'], [/minaret|watch ?tower|^tower|tower at the end|small towers/i, 'tower built'], [/clocktower/i, 'clocktower built'], [/watertower/i, 'watertower built'],
    [/barn/i, 'barn built'], [/silos/i, 'silo built'], [/windmill|mill\b/i, 'windmill built'], [/WindTurbine/, 'turbine built'], [/lighthouse/i, 'lighthouse built'], [/temple/i, 'temple built'], [/pagoda/i, 'pagoda built'],
    [/pyramid/i, 'pyramid built'], [/torii/i, 'torii built'], [/shrine/i, 'shrine built'], [/aqueduct/i, 'aqueduct built'], [/obelisk/i, 'obelisk built'], [/statue/i, 'statue obelisk built'], [/standing stone/i, 'obelisk rocks'],
    [/^(the )?well$/i, 'well built'], [/market|^stall$/i, 'market built'], [/tent|camp/i, 'camp built'], [/road hut|gallery|arches from edge/i, 'built'], [/^(Village street)$/, 'village house street built'],
    [/^flower(field|plot|bed)$/, 'flowerfield flowerbed flowers lavender'], [/^containers?$/, 'container built'], [/^station$/, 'base built'], [/^(mast)?crane$/, 'crane built'], [/^umbrellas$/, 'umbrellas'], [/^gasstation$/, 'gasstation built'], [/^motel$/, 'motel built'], [/^saloon$/, 'saloon built'], [/^factory$/, 'factory chimney built'], [/^pit$/, 'pit built'], [/^tyre/, 'tyres barrier'], [/^bamboo$/, 'bamboo'], [/^fountain$/, 'fountain'],
    [/^Field$|crop/i, 'crops'], [/footbridge|viaduct|trestle|skybridge/i, 'bridge'], [/^ship/i, 'ship boat'], [/^boat/i, 'boat'], [/^pier/i, 'pier'], [/waterfall|frozen fall/i, 'waterfall water'], [/^foam/i, 'water'],
    [/^Tunnel/i, 'tunnel'], [/^(Snowman)/, 'snowman'], [/^Igloo/, 'igloo'], [/^Present/, 'presents'], [/^(Candy)/, 'candy'], [/^balloon$/i, 'hotair'], [/^Balloon/, 'balloons'], [/^airship/i, 'airship'], [/^cloud/i, 'skysail'], [/^Firework/, 'fireworks'], [/^bench/i, 'bench'],
  ].map(([re, k]) => [re, typeof k == 'string' ? words(k) : k]);
  const named0 = new Map();
  function keysOf(name) {
    if (!named0.has(name)) {
      const feast = root.TM.autodecoFeast?.keysOf(name);
      const beasts = root.TM.autodecoBuilds?.BEASTS ?? {};
      let got = [];
      if (feast) got = feast;
      else if (Object.hasOwn(beasts, name)) got = ['animals', name, ...(DINOS.includes(name) ? ['dinosaurs'] : [])];
      else for (const [re, k] of NAMES) {
        const m = re.exec(name ?? '');
        if (m) { got = typeof k == 'function' ? k(m, name) : k; break; }
      }
      named0.set(name, got);
    }
    return named0.get(name);
  }
  // A single part, by its own name: only the ones that are a thing by themselves.
  const parts0 = new Map();
  function kindOf(id) {
    if (!parts0.size) {
      for (const p of root.TM_DATA.parts) {
        const [, s] = /^Scenery(\w+?)(Bare)?$/.exec(p.n) ?? [];
        let k = null;
        if (s) k = keysOf(s);
        else if (/^Grass(Tree|TreeBent|TreeTall)$/.test(p.n)) k = ['trees'];
        else if (/^Grass(Bush|BushBig|Hedge)$/.test(p.n)) k = ['bushes'];
        else if (/^(DirtRock|DirtRockBig|GrassRock)$/.test(p.n)) k = ['rocks'];
        else if (/^(Plastic|Wood|Dirt|Grass)Fence$/.test(p.n)) k = ['fence'];
        else if (p.n == 'StadiumFlag') k = ['flags'];
        else if (/^StadiumShallowWater/.test(p.n)) k = ['water'];
        else if (/^DirtHay/.test(p.n)) k = ['hay'];
        else if (p.n == 'IcePlatBase') k = ['water'];
        if (k?.length) parts0.set(p.i, k);
      }
      for (const n of ['SignArrowLeft', 'SignArrowRight', 'SignArrowUp', 'SignArrowDown', 'SignWarning', 'SignWrongWay']) if (root.TM_AUTODECO.stock[n] != null) parts0.set(root.TM_AUTODECO.stock[n], ['signs']);
    }
    return parts0.get(id);
  }

  // The same rock without the grass on it.
  const bare0 = new Map();
  function bareOf(id) {
    if (!bare0.size) {
      const ids = new Map(root.TM_DATA.parts.map((p) => [p.n, p.i]));
      for (const [n, i] of ids) bare0.set(i, ids.get(n + 'Bare') ?? i);
    }
    return bare0.get(id) ?? id;
  }

  // What grows, by kind and size.
  const GROWS = {
    trees: { big: ['TreeGiant', 'TreeHuge', 'TreeGiant'], mid: ['TreeHuge', 'TreeBig', 'TreeTall'], small: ['Tree', 'TreeTall'] },
    pines: { big: ['PineGiant'], mid: ['PineGiant', 'PineTall'], small: ['PineTall', 'Pine'] },
    palms: { big: ['Palm'], mid: ['Palm'], small: ['Palm'] },
    cacti: { big: ['Cactus'], mid: ['Cactus', 'CactusSmall'], small: ['CactusSmall'] },
    deadtrees: { big: ['TreeDead'], mid: ['TreeDead'], small: ['TreeDead'] },
    xmastree: { big: ['XmasTreeBig'], mid: ['XmasTree'], small: ['XmasTreeSmall'] },
    rocks: { big: ['BoulderBig', 'BoulderPile', 'RockSpire'], mid: ['Boulder', 'Rocks', 'BoulderSplit'], small: ['Rock', 'RockFlat', 'RockRound'] },
  };
  const speciesOf = (model) => (/^Xmas/.test(model) ? 'xmastree' : /^TreeDead/.test(model) ? 'deadtrees' : /^Tree/.test(model) ? 'trees' : /^Pine/.test(model) ? 'pines' : /^Palm/.test(model) ? 'palms' : /^Cactus/.test(model) ? 'cacti' : null),
    sizeOf = (model) => (/Giant|Huge|XmasTreeBig/.test(model) ? 'big' : /Small|^Tree$|^Pine$/.test(model) ? 'small' : 'mid');
  // What is there as a Scenery part and only has to be put up: [models, how many on a drive of 200 tiles, how near the road].
  const READY = {
    mesa: [['Mesa', 'Butte', 'Hoodoos'], 5, 9], rockarch: [['RockArch', 'NaturalBridge'], 2, 9], iceberg: [['IceSpire'], 6, 7], crystals: [['CrystalCluster', 'CrystalPillar', 'CrystalBig', 'CrystalField'], 12, 5],
    stonering: [['StandingStones'], 2, 6], graves: [['StandingStone', 'StandingStone', 'RockSlab'], 14, 4], xmastree: [['XmasTreeBig', 'XmasTree'], 8, 5], presents: [['Presents', 'PresentBig', 'PresentTall'], 9, 4],
    candy: [['CandyCaneBig', 'CandyCane', 'Gingerbread'], 12, 4], snowman: [['Snowman'], 5, 4], igloo: [['Igloo'], 3, 5], balloons: [['Balloons', 'BalloonArch'], 6, 4], fireworks: [['Firework', 'FireworkRing', 'FireworkWillow'], 5, 9],
    lights: [['Lights'], 6, 4], clocktower: [['ClockTower'], 1, 6], deadtrees: [['TreeDead'], 12, 4], rocks: [['Boulder', 'BoulderBig', 'Rocks', 'RockSpire'], 12, 5], obelisk: [['Obelisk'], 2, 5], lamp: [['Lamp'], 10, 3], flags: [['Flag'], 8, 3],
    flowers: [['BushSmall', 'Bush', 'BushSmall', 'BushBig'], 45, 3], pumpkins: [['BushSmall', 'BushSmall', 'Bush'], 25, 3], fence: [['Fence'], 10, 3.5], lighthouse: [['Lighthouse'], 1, 6], windmill: [['Windmill'], 1, 6], church: [['Church'], 1, 6], tower: [['Watchtower'], 1, 6], watertower: [['WaterTower'], 1, 6], silo: [['Silos'], 2, 6], mast: [['RadioMast'], 1, 8],
    // (what hangs in the sky: see aloft)
    hotair: [['balloon'], 4, 0], airship: [['airship'], 1, 0], skysail: [['cloud'], 7, 0],
    turbine: [['WindTurbine'], 3, 10], stadium: [['Stand'], 4, 5], house: [['House', 'Cabin'], 4, 5], palms: [['Palm'], 10, 4], pines: [['PineTall', 'PineGiant'], 12, 4], cacti: [['Cactus'], 8, 4], hay: [['DirtHayBale', 'DirtHayRoll', 'DirtHayStack', 'DirtHayBale'], 9, 4], ruins: [['Ruin'], 5, 5], trees: [['TreeBig', 'TreeTall'], 10, 4], village: [['House', 'Cabin', 'House'], 5, 5],
  };
  const LABEL = { pier: 'a pier', trees: 'trees', built: 'buildings', horned: 'triceratops', plated: 'stegosaurus', hunter: 'T. rex', sail: 'spinosaurus', stag: 'deer' };
  const AIR = new Set(['hotair', 'airship', 'skysail']),
    // Of these the driver's view is not asked: land, colours, and what is told in another way.
    hiddenOk = new Set(words('water mountains hills cliffs flat dunes ground rocks lava fire snowcaps rainbow toyblocks canal beach island village street narrow roofs walls sky sections volcano tunnel bridge fence barrier lamp lights flags signs flowers bushes grass'));
  const labelOf = (k) => LABEL[k] ?? root.TM.autodecoPlaces?.THINGS?.[k]?.label ?? k;

  // The rock that goes with a ground, and the ground's other colours (see TONES in tm_autodeco_land.js).
  const ROCK = { 1: 32, 2: 1, 3: 34, 32: 40, 33: 34, 34: 33, 35: 34, 36: 1, 37: 1, 38: 1, 39: 32, 40: 1 },
    SEASON = { meadow: { ground: 36, rock: 1 }, autumn: { ground: 36, rock: 1 }, winter: { ground: 2, rock: 1 }, desert: { ground: 3, rock: 34 } };
  const SINGLE = new Set(words('windmill lighthouse castle pyramid temple pagoda church barn obelisk torii turbine fountain saloon motel gasstation base')),
    WOOD = /^(?:forests?|woods?|woodlands?|groves?|orchards?|jungle)$/,
    OTHER = { desert: [33, 35, 40], meadow: [40], autumn: [40], winter: [40] }, // the land's lesser colours
    LAVA = new Set(['volcano', 'lava', 'fire']),
    WALLS = { woodhouses: 40, whitehouses: 2, stonehouses: 1 };
  // A number from 0 to 1 for a place on the map, always the same one there.
  const chance = (x, z, salt) => {
    let v = Math.imul((Math.imul(Math.round(x), 374761393) + Math.imul(Math.round(z), 668265263)) ^ salt, 1274126177);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };

  // ==== small works that a word can ask for ==========================================================================
  // They stand beside the other buildings of tm_autodeco_builds.js and are sited like them (see insist); only a wish brings them.
  // dress.hue: the colours of the flowers in the fields, set by the map being made.
  const dress = { hue: [33, 35, 39] };
  function works() {
    const { BUILDINGS: B, kit } = root.TM.autodecoBuilds,
      [GREY, WHITE, SAND, BLACK, RED, ORANGE, YELLOW, GREEN, , NAVY, , BROWN] = [1, 2, 3, 32, 33, 34, 35, 36, 37, 38, 39, 40];
    // Rows of flowers a tile high on dark soil.
    const beds = (w, d, step) => (r) => {
      const k = kit(),
        n = Math.floor(w / step);
      k.box(0, 0, 0, w, 1, d, dress.hue.includes(BROWN) ? GREEN : BROWN);
      const first = Math.floor(r() * dress.hue.length);
      for (let i = 0; i < n; i++) k.beam(2, 1, 1 + i * step, 1, 2, d - 4, dress.hue[(first + Math.floor(i / 2)) % dress.hue.length]);
      return { k };
    };
    B.flowerfield = beds(24, 28, 2);
    B.flowerplot = beds(16, 18, 2);
    B.flowerbed = beds(8, 12, 2);
    B.containers = (r) => B.container(r, null, null, 2);
    B.container = (r, look, form, rows = 3) => {
      const k = kit(),
        hues = [RED, NAVY, ORANGE, GREEN, WHITE, YELLOW],
        from = Math.floor(r() * 6);
      let n = 0;
      for (let row = 0; row < rows; row++) for (let j = 0; j < rows - 1; j++) {
        const high = 1 + Math.floor(r() * 3);
        for (let y = 0; y < high; y++) {
          const x = row * 6, z = j * 14, c = hues[(from + n++ * 5) % 6];
          k.box(x, y * 4, z, x + 4, y * 4 + 4, z + 12, c);
          for (const u of [1, 2]) k.beam(1, 0, x + u, y * 4, z + 12, 4, c == WHITE ? GREY : WHITE); // its doors
        }
      }
      return { k };
    };
    // A harbour crane: a portal on four legs, a long arm out to the front, a cab and a load on its rope.
    B.crane = (r) => {
      const k = kit(),
        c = [RED, ORANGE, NAVY][Math.floor(r() * 3)];
      for (const z of [0, 11]) {
        for (const x of [0, 11]) k.box(x, 0, z, x + 1, 20, z + 4, c);
        k.box(0, 10, z, 12, 11, z + 4, c);
      }
      k.box(-1, 20, -1, 13, 22, 16, c);
      k.box(-7, 22, 5, 25, 24, 10, c);
      k.box(4, 24, 5, 8, 32, 10, c);
      k.box(12, 17, 5, 17, 22, 10, WHITE);
      for (const z of [6, 7, 8]) k.beam(1, 2, 17, 18, z, 4, NAVY);
      k.box(-7, 18, 5, -2, 22, 10, GREY);
      for (const y of [18, 14, 10]) k.beam(1, 2, 22, y, 7, 4, BLACK);
      k.box(20, 6, 2, 24, 10, 13, YELLOW);
      return { k };
    };
    // The same for little room: a mast with an arm across it.
    B.mastcrane = (r) => {
      const k = kit(),
        c = [YELLOW, RED, ORANGE][Math.floor(r() * 3)];
      k.box(-1, 0, -1, 5, 2, 5, GREY), k.box(0, 2, 0, 4, 28, 4, c);
      k.box(-7, 28, 0, 19, 30, 4, c), k.box(0, 30, 0, 4, 34, 4, c);
      k.box(-7, 24, 0, -3, 28, 4, GREY), k.box(4, 24, 0, 8, 28, 4, WHITE);
      for (const y of [24, 20, 16]) k.beam(1, 2, 16, y, 1, 4, BLACK);
      k.box(14, 12, 0, 18, 16, 4, NAVY);
      return { k };
    };
    B.umbrellas = (r) => {
      const k = kit(),
        hues = [RED, YELLOW, NAVY, ORANGE, WHITE],
        a = Math.floor(r() * 5);
      for (let i = 0; i < 2; i++) {
        const z = i * 11, x = i ? 2 : 0, c = hues[(a + i * 2) % 5];
        k.beam(1, 2, x + 4, 0, z + 4, 4, WHITE);
        k.hip(x, z, x + 8, z + 8, 4, c);
        for (const v of [1, 6]) k.beam(0, 2, x + 6, 0, z + v, 4, hues[(a + i * 2 + 1) % 5]); // towels
      }
      return { k };
    };
    B.gasstation = (r) => {
      const k = kit(),
        c = [RED, NAVY, GREEN, ORANGE][Math.floor(r() * 4)],
        L = { wall: WHITE, frame: GREY, glass: NAVY, door: BLACK };
      k.box(-13, 0, 0, 18, 1, 22, GREY);
      k.storey(-12, 0, -1, 21, 1, L, (s) => (s == 0 ? 'tall' : null));
      k.box(-13, 6, -1, 0, 7, 22, c);
      k.box(3, 8, 0, 17, 9, 22, WHITE), k.box(3, 9, 0, 17, 10, 22, c);
      for (const z of [3, 17]) {
        k.box(8, 1, z, 12, 8, z + 1, WHITE);
        for (const y of [1, 2]) k.beam(0, 1, 13, y, z, 4, c), k.beam(0, 1, 4, y, z, 4, c); // the pumps
      }
      // The sign beside the road.
      k.box(16, 0, 23, 17, 10, 27, WHITE), k.box(16, 10, 22, 17, 15, 28, c);
      return { k };
    };
    B.motel = (r) => {
      const k = kit(),
        c = [RED, ORANGE, NAVY][Math.floor(r() * 3)],
        L = { wall: r() < 0.5 ? SAND : WHITE, frame: BROWN, glass: NAVY, door: c };
      k.box(-1, 0, -1, 16, 1, 37, GREY);
      for (const y of [1, 6]) k.storey(0, 0, 11, 36, y, L, (s, i) => (s == 0 ? (i % 2 ? 'window' : 'door') : s == 1 ? 'window' : null));
      k.box(11, 5, 0, 15, 6, 36, WHITE);
      for (let z = 0; z <= 32; z += 8) k.beam(1, 2, 14, 1, z, 4, WHITE), k.beam(1, 2, 14, 6, z, 4, WHITE);
      k.box(-1, 11, -1, 16, 12, 37, c);
      // The tall sign.
      k.box(14, 0, 40, 15, 12, 44, WHITE), k.box(14, 12, 38, 15, 18, 46, c);
      for (const y of [13, 15]) k.beam(2, 1, 15, y, 40, 4, YELLOW);
      return { k };
    };
    B.saloon = (r) => {
      const k = kit(),
        L = { wall: BROWN, frame: SAND, glass: NAVY, door: BLACK },
        c = [RED, SAND, WHITE][Math.floor(r() * 3)];
      k.box(-1, 0, -1, 17, 1, 22, BROWN);
      for (const y of [1, 6]) k.storey(0, 0, 11, 21, y, L, (s, i) => (s == 0 ? (y == 1 && (i == 1 || i == 2) ? 'door' : 'window') : i % 2 ? 'window' : null));
      k.steep(0, [0, 21], [0, 10], 11, BROWN);
      // The false front, with steps and the board of its name.
      k.box(10, 11, 0, 11, 17, 21, SAND), k.box(10, 17, 4, 11, 21, 17, SAND);
      k.box(11, 12, 3, 12, 16, 18, c);
      k.box(11, 5, 0, 16, 6, 21, BROWN);
      for (const z of [0, 5, 10, 15, 20]) k.beam(1, 2, 15, 1, z, 4, SAND);
      return { k };
    };
    B.factory = (r) => {
      const k = kit(),
        L = { wall: r() < 0.5 ? RED : GREY, frame: BLACK, glass: NAVY, door: BLACK };
      k.box(-1, 0, -1, 22, 1, 32, GREY == L.wall ? BLACK : GREY);
      k.storey(0, 0, 21, 31, 1, L, (s, i) => (s == 0 && (i == 2 || i == 3) ? 'gate' : null));
      k.storey(0, 0, 21, 31, 6, L, () => 'tall');
      // A roof like a saw.
      k.box(0, 11, 0, 21, 12, 31, BLACK);
      for (let z = 0; z + 8 <= 32; z += 8) {
        const e = Math.min(z + 8, 31);
        k.box(1, 12, e - 1, 20, 16, e, L.wall), k.slope(1, e - 5, 20, e - 1, 12, 3, GREY), k.slope(1, e - 5, 20, e - 1, 14, 3, GREY);
      }
      // Two tall chimneys with bands.
      for (const [z, h] of [[4, 32], [20, 27]]) {
        k.box(-8, 0, z, -3, h, z + 5, L.wall == RED ? BROWN : RED);
        for (const y of [h - 3, h - 9]) k.box(-9, y, z - 1, -2, y + 2, z + 6, WHITE);
      }
      return { k };
    };
    // A small pyramid, for where there is no room for a great one.
    B.smallpyramid = (r, L) => {
      const k = kit();
      for (let i = 0; i < 8; i++) k.box(i, i * 2, i, 20 - i, i * 2 + 2, 20 - i, SAND);
      return { k };
    };
    // The building of the pit lane: garages below, glass and a terrace above, a wall before it.
    B.pit = (r) => {
      const k = kit(),
        c = [RED, NAVY, ORANGE][Math.floor(r() * 3)],
        L = { wall: WHITE, frame: GREY, glass: NAVY, door: BLACK };
      k.box(-1, 0, 0, 20, 1, 46, GREY);
      k.storey(0, 0, 11, 46, 1, L, (s) => (s == 0 ? 'gate' : null));
      k.storey(0, 0, 11, 46, 6, L, (s) => (s == 1 ? null : 'tall'));
      k.box(-1, 11, -1, 15, 12, 47, c);
      for (let z = 5; z < 44; z += 10) k.beam(2, 1, 11, 5, z, 4, c);
      for (let z = 1; z < 44; z += 4) for (const y of [1, 2]) k.beam(2, 1, 19, y, z, 4, ((z >> 2) + y) % 2 ? c : WHITE);
      for (const z of [4, 23, 42]) k.flag(6, 12, z, 8, c);
      return { k };
    };
    // Tyres in stacks: rows of black with red and white, two high.
    B.tyrestack = (r) => B.tyres(r, null, null, 8);
    B.tyres = (r, look, form, long = 20) => {
      const k = kit();
      for (let z = 0; z < long; z += 4) {
        for (const x of [0, 1, 2]) k.beam(2, 1, x, 0, z, 4, BLACK), k.beam(2, 1, x, 1, z, 4, (z >> 2) % 2 ? RED : WHITE);
        k.beam(2, 0, 0, 2, z, 4, BLACK), k.beam(2, 0, 1, 2, z, 4, BLACK);
      }
      return { k };
    };
    // Thin green stems, high and close, their leaves in tufts at the top.
    B.bamboo = (r) => {
      const k = kit();
      for (let x = 0; x < 11; x += 3) for (let z = 0; z < 11; z += 3) {
        if (r() < 0.12) continue;
        const a = x + Math.floor(r() * 2), b = z + Math.floor(r() * 2), n = 3 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) k.beam(1, i % 2 ? 0 : 2, a, i * 4, b, 4, i == n - 1 || r() < 0.8 ? GREEN : YELLOW);
        for (const y of [n * 4 - 2, n * 4]) r() < 0.5 ? k.beam(0, 2, a - 1 - (y & 2), y, b, 4, GREEN) : k.beam(2, 0, a, y, b - 1 - (y & 2), 4, GREEN);
      }
      return { k };
    };
    // A station on empty ground: a dome, two round huts joined to it by tunnels, a mast with a dish, panels for the sun.
    B.station = (r) => {
      const k = kit(),
        c = [ORANGE, NAVY, RED][Math.floor(r() * 3)];
      const hut = (x, z, w, h) => {
        k.box(x, 0, z, x + w, h, z + w, WHITE);
        for (let i = 1; i < 3; i++) k.box(x + i, h + i - 1, z + i, x + w - i, h + i, z + w - i, WHITE);
        for (let v = 2; v + 4 < w; v += 5) k.beam(2, 1, x + w, 3, z + v, 4, NAVY);
        k.beam(2, 1, x + w, h - 1, z + (w >> 1) - 2, 4, c);
      };
      hut(0, 12, 16, 7), hut(2, 0, 9, 5), hut(2, 31, 9, 5);
      k.box(4, 0, 9, 9, 4, 12, GREY), k.box(4, 0, 28, 9, 4, 31, GREY);
      for (const y of [9, 13]) k.beam(1, 2, 8, y, 20, 4, GREY);
      k.box(6, 17, 18, 11, 18, 23, GREY);
      for (const z of [2, 32]) {
        k.box(13, 0, z, 19, 1, z + 7, GREY);
        for (let i = 0; i < 6; i++) k.beam(2, 0, 13 + i, 1, z + 1, 4, NAVY);
      }
      return { k };
    };
    B.fountain = () => {
      const k = kit();
      k.box(0, 0, 0, 12, 1, 12, GREY);
      for (const [a, b, c, d] of [[0, 0, 12, 1], [0, 11, 12, 12], [0, 1, 1, 11], [11, 1, 12, 11]]) for (let i = 0; i < 1; i++) c - a > d - b ? k.beam(0, 1, a, 1, b, c - a, GREY) : k.beam(2, 1, a, 1, b, d - b, GREY);
      k.box(1, 1, 1, 11, 2, 11, 37);
      k.box(4, 2, 4, 8, 4, 8, GREY), k.box(3, 4, 3, 9, 5, 9, GREY), k.box(4, 5, 4, 8, 6, 8, 37);
      for (const [x, z] of [[5, 5], [6, 6]]) k.beam(1, 2, x, 6, z, 4, WHITE);
      return { k };
    };
  }
  // The key that asks for it: [the building, how many of it on a drive of 200 tiles, its look by day].
  // LESS: a smaller one of it where the first finds no room.
  const LESS = { tyres: 'tyrestack', flowerfield: 'flowerplot', flowerplot: 'flowerbed', container: 'containers', crane: 'mastcrane' },
    FIRST = ['base', 'pit', 'crane', 'factory', 'gasstation', 'motel', 'saloon'];
  const WORKS = { base: ['station', 1], container: ['container', 4], crane: ['crane', 2], umbrellas: ['umbrellas', 7], gasstation: ['gasstation', 1], motel: ['motel', 1], saloon: ['saloon', 1], factory: ['factory', 3], pit: ['pit', 1], tyres: ['tyres', 8], bamboo: ['bamboo', 14], fountain: ['fountain', 1], flowerfield: ['flowerfield', 6], lavender: ['flowerfield', 6], flowerbed: ['flowerbed', 5] };
  if (root.TM.autodecoBuilds) works();

  // What a holiday's own scene brings, each in one place (see the end of this file): it is not strewn over the map as well.
  const FESTIVE = new Set(words('xmastree presents candy snowman igloo lights fireworks balloons lanterns graves pumpkins eggs flowers flags sleigh crystals cakes lollipops market house village church stag rabbit bear animals'));
  function make(wish, themeName, seed = 1, text = '') {
    const parties = feastsOf(wish),
      feasts = cityOf(wish) ? [] : parties, // (in a city see cityFeast)
      // (What he asked for and a piece of the holiday's scene is, comes as that piece alone.)
      hasOwn = (k) => feasts.some((q) => q.ask.keys.has(k)),
      // (What only the holiday's name brought is no promise: the scene has it, or something better.)
      must = feasts.length ? (wish.must ?? []).filter((m) => (m.asked ? !hasOwn(m.key) : !FESTIVE.has(m.key) || m.key == 'xmastree' || m.key == 'graves')).map((m) => (m.asked ? m : { ...m, soft: true })) : wish.must ?? [],
      asked = must.filter((m) => m.asked),
      musts = new Set(must.map((m) => m.key)),
      salt = Math.imul(seed | 0, 2654435761) | 0,
      city = !!cityOf(wish),
      // ("A canal": water like any other.)
      canal0 = !city && !wish.water && asked.some((m) => m.key == 'canal') && !wish.no?.has('water') && (wish.water = 'canal'),
      // "Empty", "lonely": the land and little on it, but for what was asked for by name.
      least = !city && wish.amount == 'least';

    // What he asked for or the place is known by, and what belongs to a village.
    const beasts = Object.keys(root.TM.autodecoBuilds?.BEASTS ?? {}),
      mine = new Set(must.filter((m) => m.asked || !m.soft).map((m) => m.key));
    if (mine.has('village')) for (const k of [...HOMES, 'well', 'market', 'street']) mine.add(k);
    if (HOMES.some((k) => mine.has(k))) mine.add('house');

    // ---- refused ----
    const no = new Set(wish.no ?? []);
    const beach = !city && ['sea', 'most'].includes(wish.water) && themeName == 'desert' && !no.has('water');
    // (What the reader has no word of its own for.)
    const without = (w) => new RegExp('\\b(no|without|without any|zero|remove|delete)( the| all)? (' + w + ')\\b', 'i').test(text);
    if (without('plants?|vegetation|greenery')) no.add('plants');
    if (without('bush(es)?|shrubs?|hedges?')) no.add('bushes');
    if (without('grass|reeds')) no.add('grass');
    if (no.has('lights')) no.add('lamp'); // ("no neon" is about signs: the street lamps stay)
    if (no.has('lamp')) no.add('lights');
    if (no.has('barrier')) no.add('fence');
    if (no.has('fence')) no.add('barrier');
    if (no.has('castle') && no.has('church') && no.has('house')) no.add('built');
    if (no.has('plants')) for (const k of [...SPECIES, 'bushes', 'grass', 'crops']) no.add(k);
    if (no.has('bridge')) for (const k of ['arch', 'viaduct', 'trestle', 'suspension', 'stayed', 'truss', 'covered']) no.add(k);
    if (no.has('trees')) for (const k of SPECIES) if (!asked.some((m) => m.key == k)) no.add(k);
    if (no.has('temple')) no.add('shrine');
    if (wish.iced && !mine.has('waterfall')) no.add('waterfall');
    if (no.has('balloons')) no.add('hotair');
    // (Snow and ice are one thing: "no snow" has no icicles either.)
    if (no.has('snow')) for (const k of ['ice', 'iceberg']) if (!asked.some((m) => m.key == k)) no.add(k);
    const refuse = new Set(no);
    // "Abandoned", "ruins": what stands there is broken, on empty land too.
    const ruins = !city && wish.ruin === true && !no.has('built');
    if (ruins) mine.add('ruins').add('ruinhouse');
    if (!city) {
      // Ice belongs to the winter.
      if (themeName != 'winter' && !(wish.sections ?? []).some((s) => s.theme == 'winter')) refuse.add('ice'), refuse.add('snow');
      // What does not belong in the place that was named, unless he asked for it himself.
      for (const k of wish.avoid ?? []) if (!musts.has(k)) refuse.add(k);
      if (wish.trees == 'none') refuse.add('trees');
      if (least) for (const k of [...BUILT, 'built', ...LEFT, ...beasts]) if (!mine.has(k)) refuse.add(k);
      if (refuse.has('trees') && !no.has('trees')) for (const k of SPECIES) if (!musts.has(k)) refuse.add(k);
      // A place on sand has the plants it is told with: cacti are for America.
      const place = wish.place || must.some((m) => !m.asked && !m.hint);
      // On the floor of the sea stand no trees and no towns.
      if (wish.water == 'most' && musts.has('coral')) for (const k of [...SPECIES, 'built']) if (!musts.has(k)) refuse.add(k);
      // A place has the animals it is told with, and a farm's on green land.
      if (place && !['animals', 'dinosaurs'].some((k) => musts.has(k) || wish.want?.has(k)))
        for (const b of Object.keys(root.TM.autodecoBuilds?.BEASTS ?? {})) if (!musts.has(b) && !wish.want?.has(b) && !(themeName == 'meadow' && /^(cow|sheep|horse)$/.test(b) && !wish.colours?.ground)) refuse.add(b);
      if (refuse.has('village') && !HOMES.some((k) => musts.has(k))) for (const k of HOMES) refuse.add(k);
      if (place && themeName == 'desert') for (const k of ['cacti', 'palms']) if (!musts.has(k) && !wish.plants?.includes(k)) refuse.add(k);
    }
    for (const k of [...refuse]) if (asked.some((m) => m.key == k) && !no.has(k)) refuse.delete(k);
    // "Only": what is not among these stays away. The land itself always stands.
    let only = null;
    if (wish.only && !city) {
      // ("Just grass": the bare land. "Only nature", "only a desert": what belongs there and all that grows, nothing built.)
      only = new Set(asked.length ? asked.map((m) => m.key) : ruins ? ['ruins', 'temple', 'built', 'rocks'] : wish.bareLand ? ['grass'] : [...must.map((m) => m.key), ...WILD]);
      const more = (k, ...l) => only.has(k) && l.forEach((q) => only.add(q));
      more('trees', 'pines', 'deadtrees'), more('village', ...HOMES, 'well', 'market', 'street', 'fence', 'crops'), more('house', 'village', 'street'), more('dinosaurs', ...DINOS), more('mountains', 'rocks'), more('cliffs', 'rocks', 'mesa', 'rockarch');
      more('water', 'waterfall', 'grass'), more('castle', 'gate'), more('animals', ...Object.keys(root.TM.autodecoBuilds?.BEASTS ?? {}));
      if (asked.some((m) => /flower|coral|lavender/.test(m.key))) only.add('bushes');
      if (ruins) only.add('ruins');
      only.add('skysail'); // (a land in the sky keeps its clouds)
      for (const b of Object.keys(root.TM.autodecoBuilds?.BEASTS ?? {})) if (only.has(b)) only.add('animals');
    }
    const bald = !city && !HOMES.some((k) => mine.has(k)) && (refuse.has('built') || (!!only && !only.has('built') && ![...only].some((k) => BUILT.includes(k))));
    // (A thing of several kinds is not refused for "built" when it was asked for by its own name.)
    const dead = must.some((m) => m.key == 'deadtrees' && (m.asked || !no.has('trees'))); // (bare trees by name come where no green ones are wanted)
    const ok = (keys) => !keys?.length || (!keys.some((k) => refuse.has(k) && !(k == 'built' && keys.some((q) => mine.has(q))) && !(k == 'trees' && keys.includes('deadtrees') && dead)) && (!only || keys.some((k) => only.has(k))));
    // "3 trees", "one house": a number that was typed is kept, no more of that kind come. (Not of "one forest".)
    const caps = new Map(city ? [] : asked.filter((m) => m.n > 0 && !m.land && (SPECIES.includes(m.key) || (BUILT.includes(m.key) && m.key != 'village')) && !WOOD.test(m.raw ?? '')).map((m) => [m.key, m.n])),
      capOf = (keys) => [...caps.keys()].find((k) => keys.includes(k)) ?? (keys.some((k) => SPECIES.includes(k) && !asked.some((m) => m.key == k)) ? [...caps.keys()].find((k) => SPECIES.includes(k)) : null) ?? null,
      came = new Map();
    let placing = false; // what place() puts up is counted there
    if ([...caps.keys()].some((k) => HOMES.includes(k))) for (const k of [...BUILT, 'built', 'street', 'laid', 'gate', 'market', 'camp', 'shrine']) if (!asked.some((m) => m.key == k)) refuse.add(k);
    // Whether a thing may come in under this name; it is counted.
    // What is said of a piece of a holiday's scene.
    const said = (name) => {
      const w = /^holiday way/i.test(name ?? '') && parties.find((f) => name.toLowerCase() == f.kit.way);
      if (w) {
        const [n, i] = w.state.now;
        w.state.ways.push(i), n != 'string' && (w.state.gate = true);
        return n == 'heart' ? 'gate with a heart' : Fe.NAMED[n];
      }
      const q = /^holiday (finish|sight)/.test(name ?? '') && parties.find((f) => name == f.kit.end || name == f.kit.mid);
      if (!q) return name;
      const n = /^holiday finish/.test(name) ? q.plan.end : q.state.mid ?? q.plan.mid;
      return n == 'tree' && q.feast.key != 'christmas' ? 'great tree with lights' : Fe.NAMED[n];
    };
    const enter = (name) => {
      const keys = keysOf(name);
      if (!ok(keys)) return false;
      const k = placing ? null : capOf(keys);
      if (!k) return true;
      if (SPECIES.includes(k) || (came.get(k) ?? 0) >= caps.get(k)) return false;
      came.set(k, (came.get(k) ?? 0) + 1);
      return true;
    };
    const fewTrees = asked.some((m) => SPECIES.includes(m.key) && m.size < 0 && !(m.n > 0));
    const okName = (name) => ok(keysOf(name)),
      okKey = (k) => ok([k, ...(BUILT.includes(k) ? ['built'] : [])]),
      okPart = (p) => ok(kindOf(p.id));
    const names = (s) => !s || okName(s);

    // ---- what grows ----
    const hasSea = ['sea', 'most'].includes(wish.water) && !refuse.has('water');
    const mixOf = (keys, plants, theme, bare) => {
      const kinds = SPECIES.filter((k) => (keys.has(k) || plants?.includes(k)) && okKey(k)),
        mix = {};
      if (keys.has('blossom') || keys.has('maples') || keys.has('species') || keys.has('mushrooms')) okKey('trees') && kinds.push('trees');
      if (bare) return mix;
      for (const k of kinds) mix[k] = { deadtrees: 1.4, xmastree: 0.35 }[k] ?? 1;
      if (mix.xmastree && okKey('pines')) mix.pines ??= 1;
      if (mix.deadtrees && !mix.trees && !mix.pines && !refuse.has('trees') && theme != 'desert') mix.trees = 0.5;
      return Object.keys(mix).length ? mix : null;
    };
    const none = SPECIES.every((k) => !okKey(k));
    let mix = mixOf(musts, wish.plants, themeName, none);
    if (feasts.length && feasts.every((q) => q.feast.key == 'halloween' && q.feast.mood != 'gentle') && okKey('deadtrees') && !asked.some((m) => SPECIES.includes(m.key))) mix = { deadtrees: 1 }; // (bare trees alone)
    // (A forest in the snow is one of firs, with some other trees.)
    const firs = themeName == 'winter' && !none && okKey('pines') && !only && asked.some((m) => m.key == 'trees' && !m.colour && WOOD.test(m.raw ?? '')) && !['pines', 'palms', 'deadtrees', 'cacti'].some((k) => musts.has(k));
    if (firs) mix = { pines: 1, trees: 0.45 };
    // The season's own trees, but not the refused ones: another kind stands in for them.
    if (!mix) {
      const own = { meadow: ['trees', 'pines'], autumn: ['trees', 'pines'], winter: ['pines', 'trees'], desert: ['cacti', 'palms'] }[themeName].filter(okKey);
      if (own.length < 2 || hasSea) mix = own.length ? Object.fromEntries(own.map((k) => [k, 1])) : okKey('trees') && !only ? { trees: 1 } : {};
    }
    const stony = only?.has('rocks') && none; // "only rocks": they stand where trees would
    if (stony) mix = { rocks: 1 };
    const pickOf = (m, x, z) => {
      // In masses: one kind for each patch of about twenty tiles, with a few of the others in it.
      const list = Object.entries(m),
        all = list.reduce((a, [, v]) => a + v, 0);
      let v = (chance(x, z, salt + 5) < 0.75 ? chance(Math.floor(x / 20), Math.floor(z / 20), salt) : chance(x, z, salt + 9)) * all;
      for (const [k, w] of list) if ((v -= w) <= 0) return k;
      return list[0]?.[0] ?? null;
    };
    const flower = must.find((m) => ['flowers', 'flowerfield', 'flowerbed', 'lavender', 'coral', 'rainbow', 'pumpkins', 'cakes', 'lollipops'].includes(m.key)),
      gay = flower?.colour ? [flower.colour] : { pumpkins: [34, 35], lavender: [39] }[flower?.key] ?? { sunflower: [35], poppy: [33], poppies: [33], rose: [33, 39], daisy: [2, 35], daffodil: [35, 2], lavender: [39] }[/^(sunflower|poppy|poppies|rose|daisy|daffodil|lavender)/.exec(flower?.raw ?? '')?.[0]] ?? (wish.colours?.accents?.length > 2 ? wish.colours.accents : [33, 35, 39, 2]);
    const rockC = must.find((m) => m.key == 'rocks' && m.colour)?.colour ?? (beach && !wish.colours?.ground ? 1 : wish.colours?.ground ? ROCK[wish.colours.ground] : null);
    const leafC = wish.colours?.trees ?? null;
    // The plant that stands at (x, z) instead of this one: [name, colour], or null for none.
    function swap(model, colour, x, z) {
      const as = swap0(model, colour, x, z),
        kind = as && speciesOf(as[0]);
      if (!kind) return as;
      if (summit && (cone ? stays(x, z) : coneAt(x, z) > 7)) return null; // nothing grows on a volcano, nor high up on the one mountain
      if (capOf([kind]) || (fewTrees && chance(x, z, salt + 41) > 0.14)) return null;
      if (bank && chance(x, z, salt + 43) > 0.15 && bank(x, z)) return null;
      // The shore of the lake that was asked for is open, so that it is seen.
      return lake && Math.min(Math.hypot(x - lake.x, z - lake.z), lake.more ? Math.hypot(x - lake.more[1], z - lake.more[2]) : 1e9) < lake.R + 18 && chance(x, z, salt + 43) > 0.2 ? null : as;
    }
    function swap0(model, colour, x, z) {
      if (!model || (least && !asked.some((m) => keysOf(model).includes(m.key)) && chance(x, z, salt + 31) > 0.3)) return null;
      const s = sectionAt(x, z),
        m = s?.mix ?? mix,
        theme = s?.theme ?? themeName;
      const kind = speciesOf(model);
      // A wood in flames: every third tree is burnt bare, the others are red, orange and yellow.
      if (kind && kind != 'rocks' && (s ? s.fire : burns) && okKey('trees')) return chance(x, z, salt + 23) < 0.33 && okKey('deadtrees') ? ['TreeDead', 32] : [kind == 'trees' ? model : GROWS.trees[sizeOf(model)][0], flame(x, z)];
      if (kind) {
        if (s?.bare != null && chance(x, z, salt + 21) > s.bare) return null;
        if (!m) return okKey(kind) ? [model, kind == 'trees' && theme == 'meadow' ? leaves(colour, x, z) : colour] : null;
        const dyed = (k, from) => (k == 'trees' && (theme == 'meadow' || sweet) ? leaves(tint(k, colour, theme, from), x, z) : tint(k, colour, theme, from));
        if (m[kind] && Object.keys(m).length == 1) return [model, dyed(kind, kind)];
        const to = pickOf(m, x, z);
        if (!to) return null;
        if (to == 'rocks' && chance(x, z, salt + 3) > 0.3) return null;
        // (Palms and bare trees are thin: they stand closer than one thinks, but not on every spot of a wood.)
        if (kind == to) return [model, dyed(kind, kind)];
        const list = GROWS[to][sizeOf(model)];
        return [list[Math.floor(chance(x, z, salt + 1) * list.length)], dyed(to, kind)];
      }
      const keys = keysOf(model);
      if (!ok(keys)) return null;
      if (keys[0] == 'bushes') {
        if (s?.ground == 32) return null;
        if (flower && okKey('bushes') && chance(x, z, salt + 7) < 0.7) return [model, gay[Math.floor(chance(Math.floor(x / 7), Math.floor(z / 7), salt + 8) * gay.length)]];
        if (s) return [model, { winter: 2, desert: 1, autumn: 34 }[theme] ?? 1];
      }
      if (keys.includes('rocks')) return [model, s ? { desert: 34, winter: 2 }[s.theme] ?? 1 : rockC ?? colour];
      if (keys[0] == 'grass' && s) return [model, { winter: 2, desert: 3 }[theme] ?? 1];
      return [model, colour];
    }
    // The leaves of a green land, two greens in patches; in spring some trees are in blossom. Trees like lollipops: each its own.
    const toys = !city && musts.has('toyblocks'),
      sweet = toys ? [33, 35, 38, 36] : musts.has('lollipops') ? wish.colours?.accents?.length > 1 ? wish.colours.accents : [39, 37, 35] : null,
      blooms = must.some((m) => m.key == 'blossom' && m.soft);
    function leaves(colour, x, z) {
      if (sweet) return sweet[Math.floor(chance(x, z, salt + 33) * sweet.length)];
      if (leafC || colour != 1) return colour;
      const v = chance(Math.floor(x / 14), Math.floor(z / 14), salt + 35);
      return blooms && v < 0.35 ? 39 : v > 0.7 ? 36 : 1;
    }
    const tint = (kind, colour, theme, from) => (kind == 'pines' ? (theme == 'winter' ? 2 : 1) : kind == 'trees' ? (theme == 'winter' ? 2 : leafC ?? (from == 'trees' && theme == themeName ? colour : theme == 'autumn' ? 34 : 1)) : kind == 'deadtrees' ? (wish.colours?.ground == 32 ? 1 : 1) : kind == 'rocks' ? rockC ?? { desert: 34, winter: 2 }[theme] ?? 1 : 1);

    // ---- the gate ----
    const cleared = { parts: 0, names: 0 },
      heads = {}; // how many there are of each animal
    const met = (kind, n) => (heads[kind] = (heads[kind] ?? 0) + n);
    // What of these parts may come in.
    function pass(ps) {
      let bad = 0;
      // (With a number of trees asked for, none grows on a rock or a wall either.)
      const stays = (p) => okPart(p) && (placing || !caps.size || !(kindOf(p.id) ?? []).some((k) => SPECIES.includes(k) && SPECIES.includes(capOf([k]))));
      for (const p of ps) if (!stays(p)) bad++;
      if (!bad) return ps;
      cleared.parts += bad;
      return ps.filter(stays);
    }

    // ---- the plan ----
    let walls = null; // the colour the houses get
    const MAINS = ['castle', 'pyramid', 'pagoda', 'church', 'lighthouse', 'windmill', 'temple', 'tower', 'aqueduct', 'obelisk', 'torii', 'barn'],
      LESSER = ['market', 'camp', 'manor', 'inn'];
    function story(s) {
      const known = wish.place || must.some((m) => !m.hint);
      for (const k of ['main', 'town', 'far', 'afloat', 'herd', 'others']) s[k] = (s[k] ?? []).filter(okName);
      if (!names(s.alone)) s.alone = null;
      if (known) {
        // Only what was told: a landmark nobody spoke of would make another place of it.
        const want = (k) => musts.has(k) || wish.want?.has(k),
          home = s.town.length > 0 || want('village'),
          look = s.townLook ?? s.look;
        s.main = s.main.filter(want), (s.far = s.far.filter((k) => want(k) || (k == 'barn' && musts.has('crops'))));
        if (!want('boat') && !want('ship') && !hasSea) s.afloat = [];
        else if (want('boat') && okKey('boat') && !s.afloat.length) s.afloat = ['boat', 'boat'];
        if (!home) s.town = [];
        const goal = { timber: 'church', alpine: 'church', east: 'pagoda', adobe: 'tower', castle: 'church' }[look];
        if (!s.main.length && home && goal && okKey(goal)) s.main = [goal];
        if (!s.town.length && !s.main.some((k) => k != 'obelisk') && !wish.look) (s.kind = 'wild'), (s.look = themeName == 'desert' ? 'wildSand' : 'wild'), delete s.townLook;
        s.needs = undefined;
      }
      // "No buildings", "just grass": nothing of a town's kind over the road either, no gate house and no towers on a bridge.
      if (bald) (s.kind = 'wild'), (s.look = themeName == 'desert' ? 'wildSand' : 'wild'), (s.town = []), delete s.townLook, (s.main = s.main.filter((k) => mine.has(k))), (s.bridges = undefined);
      for (const m of asked) if (Object.hasOwn(root.TM.autodecoBuilds.BEASTS, m.key) && okKey(m.key) && ![...s.herd, ...s.others, s.alone].includes(m.key)) s.herd = [m.key, ...s.herd].slice(0, 3), (s.count ??= {})[m.key] = m.n || null;
      // A small village is a village all the same.
      const homes0 = [...caps.keys()].filter((k) => HOMES.includes(k));
      if (homes0.length) (s.town = homes0.flatMap((k) => Array(Math.min(12, caps.get(k))).fill(k))), (s.count ??= {});
      if ((musts.has('village') || must.some((m) => m.key == 'ruinhouse' && m.asked)) && !homes0.length && okKey('house') && s.town.filter((k) => HOMES.includes(k)).length < 5) s.town = ['house', 'house', 'well', 'house', 'house', 'house'].filter(okName).concat(s.town.filter((k) => k != 'house' && k != 'well'));
      // Ruins and no word of what: an old temple.
      if (wish.ruin === true && !s.town.length && !['castle', 'temple', 'aqueduct', 'pyramid'].some((k) => s.main.includes(k)) && okKey('temple') && okKey('built')) (s.main = ['temple', ...s.main]), (s.ruin = temple = true);
      if (refuse.has('water') || (only && !only.has('water'))) (s.water = 0), (s.afloat = []);
      if (!okKey('bridge')) (s.span = 0), (s.bridges = undefined);
      if (none && !stony) s.trees = -1;
      else if (stony) s.trees = 0.5;
      else if (fewTrees || caps.has('trees')) s.trees = 0.08;
      else if (wish.leafy) s.trees = Math.max(s.trees, 0.95);
      else if (musts.has('crops') && !asked.some((m) => SPECIES.includes(m.key)) && !['many', 'dense'].includes(wish.trees)) s.trees = Math.min(s.trees, 0.12); // fields are open land
      else if (wish.trees) s.trees = { few: 0.15, some: 0.35, many: 0.65, dense: 0.95 }[wish.trees] ?? s.trees;
      if (leafC) s.leaf ??= leafC;
      // (Red woods are autumn's: nobody asked for that here.)
      else if (themeName == 'meadow') s.leaf = 1;
      // Houses of wood, stone or lime are to look it.
      for (const k in WALLS) if (musts.has(k)) (s.paint ??= {}), s.paint.wall ? 0 : (s.paint.wall = s.paint.gable = s.paint.barn = WALLS[k]);
      walls = s.paint?.wall ?? null;
      if (least) (s.trees = s.trees < 0 ? -1 : asked.some((m) => SPECIES.includes(m.key)) ? s.trees : 0.08), (s.far = s.far.filter((k) => mine.has(k)));
      if (feasts.length) festive(s);
      if (form == 'flat') s.land = [3, 0.02];
      else if (form == 'hills') s.land = [12, 0.1];
      else if (form == 'mountains') s.land = [24, 0.6];
      return s;
    }
    // The main thing he asked for, or that makes the place, once more with less to choose from. site(kind, form, how) puts it there or not.
    let temple = false; // stands for the ruins he asked for
    // (Where in the drive a thing belongs.)
    const partOf = (m) => {
        const s = sections.find((q) => q.keys.has(m.key));
        return { start: [0, 0.3], middle: [0.3, 0.7], end: [0.7, 1] }[m.where] ?? (s ? s.drive : [0, 1]);
      },
      where1 = (m) => {
        const [a, b] = partOf(m),
          n = line.length - 1;
        return a > 0 || b < 1 ? { along: [Math.floor(a * n), Math.ceil(b * n)] } : {};
      },
      // Whether a place on the map is in the part of the drive where this thing belongs: a road that comes by there will do.
      inPart = (m, x, z) => {
        const [a, b] = partOf(m);
        if (a <= 0 && b >= 1) return true;
        let d = Infinity,
          own = Infinity;
        line.forEach((p, i) => {
          const e = Math.hypot(p.x - x, p.z - z),
            v = i / (line.length - 1);
          (d = Math.min(d, e)), v >= a - 0.03 && v <= b + 0.03 && (own = Math.min(own, e));
        });
        return own < d + 8;
      },
      // For the land's own landmarks: from where to where, or null.
      along1 = (kind) => {
        const m = must.find((q) => q.key == kind && okKey(kind));
        return (m && where1(m).along) ?? null;
      };
    // ---- holidays (what they are made of stands at the end of this file) ----
    const Fe = root.TM.autodecoFeast,
      off = (n, over) => words(Fe.KEYS[(over ? 'over ' : '') + n] ?? '').some((k) => no.has(k)) || (n == 'tree' && no.has('trees') && no.has('pines')),
      offGroup = (n) => words(Fe.GROUPED[n][1]).some((k) => no.has(k)) || (n == 'snowmen' && (no.has('snow') || themeName == 'desert')) || (n == 'huts' && no.has('house')) || (['marigolds', 'roses', 'clover'].includes(n) && no.has('plants'));
    if (parties.length) Fe.now.stock = true; // (until celebrate knows better)
    for (const [i, q] of parties.entries()) {
      const all = Fe.sceneOf(q.feast),
        // Another great piece of the same holiday where one was refused. (What he asked for at the finish or on the way goes first.)
        big = [q.ask.end ?? all.end, q.ask.mid ?? (q.ask.end && q.ask.end != all.end ? all.end : all.mid), all.end, all.mid, ...({ christmas: ['tree', 'santa', 'lodge'], halloween: ['manor', 'pumpkin'], newyear: ['clock', 'monument', 'hall'], lunar: ['pagoda', 'temple'], birthday: ['cake', 'tent'] }[q.feast.key] ?? [])].filter((n, i, l) => l.indexOf(n) == i && !off(n)),
        gate = no.has('gate') || (bald && !q.ask.gate) ? null : [...(q.ask.gate ? [q.ask.gate] : []), all.gate, 'bow', 'string'].find((n) => !off(n, true));
      q.plan = { ...all, end: big[0] ?? null, mid: big[1] ?? null, gate, string: !off('string', true), groups: [...q.ask.groups, ...all.groups].filter((n) => !offGroup(n)), fireworks: no.has('fireworks') ? 0 : Math.max(all.fireworks ?? 0, q.ask.keys.has('fireworks') ? 5 : 0), tints: q.ask.tints, light: q.ask.tints.lights?.[0] ?? null, lit: !!q.feast.lit };
      q.state = { end: true, ways: [] };
      q.kit = Fe.kinds(q.feast, q.state, new Set([...no, ...(no.has('stag') ? ['animals'] : [])]), q.plan, i);
    }
    const feastAt = (v) => parties.find((q) => v >= q.from && v <= q.to) ?? null;
    // The colours of the houses are the holiday's, there are few of them, and no animals but Santa's.
    let told = null, stand = null; // the landmarks he asked for; the script's own for want of one
    function festive(s) {
      const q = feasts.find((f) => f.to >= 1) ?? feasts[0],
        C = q.kit.C;
      s.paint = { ...s.paint, wall: C.wall, gable: C.wall, barn: C.wall, roof: C.roof }, (walls = null);
      s.herd = [], s.others = s.others.filter((k) => mine.has(k)), s.alone = null;
      s.main = s.main.filter((k) => mine.has(k)), s.far = s.far.filter((k) => mine.has(k));
      s.main = [...s.main], (told = s.main);
      if (!s.main.length) s.main.push('church'), (told = null); // (the script looks for the place of a landmark; ours goes there: see orders)
      if (!asked.some((m) => HOMES.includes(m.key) || m.key == 'village')) s.town = [];
      if (!told) stand = s.main;
      if (!asked.some((m) => BRIDGES.includes(m.key))) s.bridges = ['arch', 'viaduct', 'trestle']; // (a roof or a girder over the road hides what stands at the end)
      delete s.townLook, (s.needs = undefined);
    }
    const BRIDGES = ['covered', 'truss', 'suspension', 'stayed', 'trestle', 'viaduct', 'arch', 'aqueduct'];
    // The great pieces and the gates: the script has the places, the holiday what stands there.
    function celebrate(list) {
      if (stand) stand.length = 0; // (it was only there for its place)
      Fe.now.stock = !!(list.stock ?? list.find((o) => o.stock != null)?.stock);
      const S = line,
        n = S.length,
        e = { ...S[n - 1], ...finish }, // (the middle of the finish itself, not of the car's way through it)
        out = [],
        last = feastAt(1),
        big0 = list.find((o) => o.role == 'main') ?? { seed: 1, look: 'timber', theme: themeName, role: 'main', stock: !!list.stock },
        // Whether something round (x, z) stands before the eye of who comes down the last stretch: the great piece is to be seen from there.
        before = (x, z, R) => { if (!last?.plan.end) return false; const a = (x - e.x) * e.hx + (z - e.z) * e.hz, b = Math.abs((x - e.x) * -e.hz + (z - e.z) * e.hx); return a > -64 && a < 40 && b < R; },
        roadAt = (x0, z0, x1, z1) => { let d = 99; for (const p of S) d = Math.min(d, Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1))); return d; };
      const asked1 = (o) => o.role == 'main' && must.some((m) => m.asked && m.key == words(WHAT[o.what] ?? '-')[0]);
      // Behind the finish, its middle on the road's own middle, as big as there is room for.
      const ends = [];
      // (What he asked for by name has the first choice of the ground.)
      for (const o of list) if (asked1(o)) {
        const near = last && Math.hypot(o.x - e.x, o.z - e.z) < 110 && (o.x - e.x) * e.hx + (o.z - e.z) * e.hz > 8;
        out.push(near ? { ...o, sight: (last.state.castle = {}) } : o);
      }
      if (last?.plan.end && !e.air && Math.hypot(e.hx, e.hz) > 0.7) {
        const k = Math.abs(e.hx) >= Math.abs(e.hz) ? (e.hx > 0 ? 2 : 0) : e.hz > 0 ? 1 : 3,
          room = Fe.ROOM[last.plan.end];
        for (const size of [2, 1, 0]) {
          const [w, d] = room[size];
          for (let far = 13 + d / 2; far < 80; far += 1) {
            const X = e.x + e.hx * far,
              Z = e.z + e.hz * far,
              x = Math.round(X),
              z = Math.round(Z),
              aside = Math.abs((x - e.x) * -e.hz + (z - e.z) * e.hx),
              [a, b] = k % 2 ? [w / 2, d / 2] : [d / 2, w / 2];
            if (aside > 0.26 || (ends.length && ends.at(-1).big == size && far - ends.at(-1).far < 4) || roadAt(x - a, z - b, x + a, z + b) < 7) continue;
            ends.push({ ...big0, i: n - 1, what: last.kit.end, name: Fe.NAMED[last.plan.end], w, d, h: 70, x, z, k, y: Math.max(1, Math.floor(Math.min(e.y - 1, 12))), role: 'main', group: 'end', parts: 4200, last: e, big: size, far, aside, path: undefined });
          }
        }
        ends.sort((p, q) => q.big - p.big || p.far - q.far);
        out.push(...ends.slice(0, 40), { ...big0, what: 'holiday none', name: null, w: 0, d: 0, h: 4, x: Math.round(e.x), z: Math.round(e.z), k, y: 1, role: 'main', group: 'end', last: e, path: undefined });
      }
      if (last && !ends.length) last.state.end = false;
      // On the way: where the script has its landmark, else where most of the drive looks at it.
      for (const q of parties) {
        const n0 = q == last ? q.plan.mid ?? q.plan.end : q.plan.end ?? q.plan.mid;
        if (!n0) continue;
        if (q != last) q.state.end = false; // (a part of the drive before the last has its own great piece)
        const [w, d] = Fe.ROOM[n0][q == last && ends.length ? 0 : 1],
          R = Math.max(w, d) / 2,
          part = S.filter((p, i) => feastAt(i / (n - 1)) == q && Math.hypot(p.hx, p.hz) > 0.85),
          far = (x, z) => !ends.length || Math.hypot(x - e.x, z - e.z) > 74,
          can = list.filter((o) => o.role == 'main' && !asked1(o) && feastAt(o.i / (n - 1)) == q && far(o.x, o.z)).map((o) => ({ x: Math.round(o.x), z: Math.round(o.z), k: o.k, y: o.y, i: o.i, v: 1e3 }));
        for (let i = 6; i < part.length; i += 9) for (const go of [26, 38, 52]) for (const g of [0, 16, -16, 30, -30]) {
          const p = part[i],
            x = Math.round(p.x + p.hx * go + p.hz * g),
            z = Math.round(p.z + p.hz * go - p.hx * g);
          if (!far(x, z) || roadAt(x - R, z - R, x + R, z + R) < 5) continue;
          let v = 0,
            hx = 0,
            hz = 0;
          for (let j = 0; j < part.length; j += 3) {
            const l = Math.hypot(x - part[j].x, z - part[j].z),
              c = ((x - part[j].x) * part[j].hx + (z - part[j].z) * part[j].hz) / l;
            if (l < 95 && c > 0.72) (v += (c - 0.6) * (30 / (24 + l))), (hx += part[j].hx * (c - 0.6)), (hz += part[j].hz * (c - 0.6));
          }
          can.push({ x, z, i: S.indexOf(p), v, y: Math.max(1, Math.min(10, Math.floor(p.y) - 1)), k: Math.abs(hx) >= Math.abs(hz) ? (hx > 0 ? 2 : 0) : hz > 0 ? 1 : 3 });
        }
        can.sort((a, b) => b.v - a.v);
        const put = [];
        // (Asked for at one part of the drive: there first.)
        const [w0, w1] = q.ask.parts['big ' + n0] ?? (q == last && !ends.length && q.ask.end ? [0.7, 1] : [0, 1]);
        if (w0 > 0 || w1 < 1) for (const c of can) if (c.i / (n - 1) >= w0 && c.i / (n - 1) <= w1) c.v += 1e4;
        can.sort((a, b) => b.v - a.v);
        for (const c of can) if (put.length < 9 && put.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > 9)) put.push(c);
        for (const { v, ...c } of put) out.push({ ...big0, ...c, what: q.kit.mid, name: 'landmark', role: 'main', group: 'sight', sight: q.state, w, d, h: 70, parts: 3600, path: undefined });
      }
      for (const o of list) {
        const v = o.i / (n - 1),
          q = feastAt(v);
        if (!q) { asked1(o) || out.push(o); continue; }
        if (o.role == 'main') {
        } else if (o.role == 'chain') continue;
        else if (['clump', 'way', 'foot', 'ridge', 'backing', 'lipwork', 'fringe', 'tree'].includes(o.what) || /rock|bones/.test(o.what)) {
          if (o.what == 'lipwork' || o.what == 'fringe') { if (!['icicles', 'trees', 'boulders', 'balustrade', 'lanterns'].includes(o.form)) o.form = 'balustrade'; }
          else if (o.what == 'foot' || o.what == 'way') continue;
          out.push(o);
        }
      }
      // One great gate for each holiday, early on its part of the drive; after it a few light strings.
      const chain = list.filter((o) => o.role == 'chain' && o.deck != null && o.left != null && !o.path).sort((a, b) => a.i - b.i);
      for (const q of parties) {
        const own = chain.filter((o) => feastAt(o.i / (n - 1)) == q && !/float|bracket/.test(o.form ?? '') && !before(o.x, o.z, 26));
        // Where the script has too few places: straight, level road near the ground.
        const straight = (i) => { for (let j = i - 5; j < i + 9; j++) if (!S[j] || S[j].air || S[j].y > 14 || Math.abs(S[j].y - S[i].y) > 0.4 || Math.abs(S[j].hx * S[i].hz - S[j].hz * S[i].hx) > 0.03) return false; return Math.max(Math.abs(S[i].hx), Math.abs(S[i].hz)) > 0.99; };
        for (let i = 12; i < n - 10 && own.length < 5; i += 2) if (feastAt(i / (n - 1)) == q && straight(i) && !before(S[i].x, S[i].z, 26) && own.every((o) => Math.abs(o.i - i) > 26)) {
          const p = S[i];
          own.push({ seed: 1 + i * 7, clear: 6, minH: 0, look: big0.look, theme: themeName, stock: big0.stock, role: 'chain', group: 'own' + i, i, x: p.x, y: Math.max(0, Math.floor(p.y)), z: p.z, hx: p.hx, hz: p.hz, k: Math.abs(p.hx) > Math.abs(p.hz) ? (p.hx > 0 ? 0 : 2) : p.hz < 0 ? 1 : 3, deck: +p.y.toFixed(2), left: 4.5, right: 4.5 });
        }
        own.sort((a, b) => a.i - b.i);
        // (Not at once behind the start: those come last, for a string.)
        const [g0, g1] = q.ask.parts[q.plan.gate] ?? [0, 1],
          there = (o) => o.i / (n - 1) >= g0 && o.i / (n - 1) <= g1;
        for (const o of [...own.filter((o) => o.i > 14 && there(o)), ...own.filter((o) => o.i > 14 && !there(o)), ...own.filter((o) => o.i <= 14)].slice(0, 9).flatMap((o, i, l) => (i == l.length - 1 ? [o, ...l.map((p) => ({ ...p, slim: 1 })), ...l.map((p) => ({ ...p, slim: 2 }))] : [o]))) out.push({ ...o, form: null, what: q.kit.way, name: q.kit.way, d: 12, w: Math.max(o.w ?? 0, 46), h: 60, parts: 2600 });
      }
      return out;
    }
    // Its groups, spread along the drive: what is worth most first, in the middle of what is still empty.
    const order = (i, many) => (i * [1, 1, 1, 1, 3, 2, 5, 3, 3, 4][many] + (many >> 1)) % many;
    function groups(site) {
      for (const q of feasts) {
        const n = line.length,
          a = Math.max(6, Math.floor(q.from * n)),
          b = Math.min(n - 6, Math.ceil(q.to * n)),
          // (Few, with calm between them: each as often as the scene has it, on a very long drive twice. One team of reindeer, whatever comes.)
          all = q.plan.groups,
          list = (b - a > 560 ? [...all, ...all.filter((k) => !['sleigh', 'snowmen', 'gold', 'rabbit'].includes(k))] : all).slice(0, clamp(Math.round((b - a) / 55), 2, 9)),
          many = list.length;
        for (let i = 0, last = null; i < many; i++) {
          const kind = list[i],
            [v0, v1] = q.ask.parts[kind] ?? [0, 1],
            same = list.filter((k) => k == kind).length,
            nth = list.slice(0, i).filter((k) => k == kind).length,
            // (Asked for at one part of the drive: there; else each has its own stretch.)
            u = v0 > 0 || v1 < 1 ? n * (v0 + ((v1 - v0) * (nth + 0.5)) / same) : a + ((b - a) * (order(i, many) + 0.5)) / many,
            half = Math.max(10, ((b - a) / many) * 0.45),
            how = { gap: 3, near: 9, tries: 1400, name: Fe.GROUPED[kind][0], why: 'a group of the holiday, in one place', score: (x, z) => (last && Math.hypot(last.x - x, last.z - z) < 40 ? -6 : 0) };
          last = site(q.kit.made['small' + kind], 0, { ...how, along: [Math.floor(Math.max(a, u - half)), Math.ceil(Math.min(b, u + half))] }) ?? site(q.kit.made['small' + kind], 0, { ...how, near: 22, along: [a, b] }) ?? last;
        }
      }
    }
    // In a city, before its houses take the ground: the great piece behind the finish, the gate, the strings and a few groups, all from
    // the floor up. Gives the tiles that are theirs. d: {S, K, add, blocked, roadDist, worldTiles, placed, inside(x0, z0, x1, z1)}
    function cityFeast(d) {
      const mine = new Set();
      if (!parties.length || d.S.length < 40) return mine;
      line = d.S;
      const Stage = root.TM.autodecoStage,
        E = root.TM.autodeco.engine,
        lies = []; // [x0, z0, x1, z1] of what stands
      const put = (ps, box, name, x, z, why, over) => {
        if (!d.inside(box[0], box[2], box[3], box[5]) || lies.some((q) => q[0] < box[3] + 2 && q[2] > box[0] - 2 && q[1] < box[5] + 2 && q[3] > box[2] - 2)) return false;
        if (ps.some((p) => d.worldTiles(p).some(([a, b, c]) => b < 0 || d.blocked(d.K(a, b, c))))) return false;
        for (const p of ps) if (p.id < 1000 && !E.okColour(p.id, p.color)) p.color = 1; // (some parts take only the game's first colours)
        d.add(ps), d.placed.push({ name, x: Math.round(x), z: Math.round(z), why });
        lies.push([box[0], box[2], box[3], box[5]]);
        if (over) for (const p of ps) for (const [a, b, c] of d.worldTiles(p)) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) for (let y = 0; y <= b; y++) mine.add(d.K(a + i, y, c + j));
        // (Nothing of the city over it or close before it.)
        else for (let a = box[0] - 1; a <= box[3]; a++) for (let c = box[2] - 1; c <= box[5]; c++) for (let y = 0; y < 90; y++) mine.add(d.K(a, y, c));
        return true;
      };
      let end = false;
      for (const o of celebrate(Object.assign([], { stock: !!d.stock }))) {
        const main = o.role == 'main';
        if (main && o.group == 'end' && end) continue;
        if (!main && o.y > 1) continue;
        const got = Stage.make({ stone: 1, roof: 33, accent: 33, ...o, y: main ? 0 : o.y, ground: () => 0, blocked: (x, y, z) => d.blocked(d.K(x, y, z)) }),
          why = o.group == 'end' ? 'the end of the road: the last stretch leads up to it' : main ? 'what the map is about: the road looks at it again and again' : 'the road goes through it';
        const stands = !!got && put(got.parts.map(({ bay, plant, ...p }) => ({ ...p })), got.box, o.what, o.x, o.z, why, !main);
        if (main && o.group == 'end') end ||= stands;
        else if (main && got && !stands) o.sight.sight = false;
        if (stands && o.group == 'end') for (const p of [0]) for (let u = 0; u < Math.hypot(o.x - o.last.x, o.z - o.last.z); u++) for (let v = -7; v < 8; v++) for (let y = 0; y < 40; y++) mine.add(d.K(Math.floor(o.last.x + o.last.hx * u - o.last.hz * v), y, Math.floor(o.last.z + o.last.hz * u + o.last.hx * v)));
      }
      for (const q of parties) {
        const n = line.length,
          list = q.plan.groups,
          many = clamp(Math.round(((q.to - q.from) * n) / 50), 2, 9);
        let at = q.from * n + 14;
        for (let g = 0; g < many && list.length; g++) {
          const kind = list[g % list.length],
            b = root.TM.autodecoBuilds.make(q.kit.made['small' + kind], null, {});
          if (!b) continue;
          let ok = false;
          for (let i = Math.floor(at); i < Math.min(n - 4, q.to * n) && !ok; i += 2) {
            const p = line[i];
            if (p.y > 5 || p.air || Math.max(Math.abs(p.hx), Math.abs(p.hz)) < 0.95) continue;
            for (const side of g % 2 ? [1, -1] : [-1, 1]) {
              const deep = (b.box[0][1] - b.box[0][0]) / 2,
                x = Math.round(p.x + p.hz * side * (deep + 7)),
                z = Math.round(p.z - p.hx * side * (deep + 7)),
                fx = p.x - x,
                fz = p.z - z,
                k = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 0 : 2) : fz > 0 ? 3 : 1,
                ps = E.move(b.parts.map((s) => E.turnPart(s, k)), x, 0, z),
                ts = ps.flatMap((s) => d.worldTiles(s)),
                box = [0, 1, 2].map((c) => ts.reduce((v, t) => Math.min(v, t[c]), 1e9)).concat([0, 1, 2].map((c) => ts.reduce((v, t) => Math.max(v, t[c] + 1), -1e9))).map(Math.floor);
              if (ts.some(([a, , c]) => d.roadDist(a, c) < 2.5)) continue;
              if (!put(ps, box, Fe.GROUPED[kind][0], x, z, 'a group of the holiday, in one place')) continue;
              (ok = true), (at = i + Math.max(24, ((q.to - q.from) * n) / many - 6));
              break;
            }
          }
        }
      }
      return mine;
    }
    // What a city says of itself, with the holiday's own things after its name.
    const partyText = (list, text) => {
      const own = [...new Set(list.map((p) => p.name).filter((n) => n != Fe.NAMED.string && Fe.keysOf(n)))].slice(0, 6),
        [head, ...rest] = String(text ?? '').split(', ');
      return [head, ...own, ...rest].filter(Boolean).join(', ');
    };
    // Rockets that have burst over the finish.
    function rockets(d) {
      const q = feastAt(1),
        e = d.S.at(-1);
      if (!q?.plan.fireworks || !(Math.hypot(e.hx, e.hz) > 0.7)) return;
      const k = Math.abs(e.hx) >= Math.abs(e.hz) ? (e.hx > 0 ? 2 : 0) : e.hz > 0 ? 1 : 3,
        C = q.kit.C,
        hues = [[C.a, C.b], [C.leaf, C.a], [C.b, C.leaf]].map((l) => l.map((c) => ([32, 1, 40].includes(c) ? 35 : c)));
      let i = 0;
      placing = true;
      for (const [side, up, R] of [[-26, 34, 9], [26, 34, 9], [-44, 22, 7], [44, 22, 7], [-13, 50, 8], [13, 50, 8]].slice(0, q.plan.fireworks + (q.plan.fireworks & 1))) {
        const E = root.TM.autodeco.engine,
          [c, c2] = hues[(i++ >> 1) % hues.length];
        for (const far of [64, 54, 74, 46]) {
          const x = Math.round(e.x + e.hx * far - e.hz * side),
            z = Math.round(e.z + e.hz * far + e.hx * side),
            y = Math.round(Math.max(d.top(x, z, R) + R + 5, e.y + up)),
            ps = E.move(Fe.burst(R, c, c == c2 ? 2 : c2).map((p) => E.turnPart(p, k)), x, y, z);
          if (!d.hang(ps, 'Firework', x, z, 'fireworks over the finish')) continue;
          for (const p of ps) air.add(p);
          break;
        }
      }
      placing = false;
    }
    function insist(site, things, orders) {
      for (const m of temple ? [...must, { key: 'temple' }] : must) {
        if (m.soft || m.max || !(MAINS.includes(m.key) || (m.asked && LESSER.includes(m.key))) || !okKey(m.key)) continue;
        const many = m.n > 0 ? Math.min(6, m.n) : m.least ?? 1,
          there = (all) => things.filter((t) => t.name == m.key && !t.gone && (all || inPart(m, t.x, t.z))).length + orders.filter((o) => !/wall/.test(o.what) && words(WHAT[o.what] ?? '-')[0] == m.key && (all || inPart(m, o.x, o.z))).length >= many;
        for (const how of [{ gap: 3, near: 34, tries: 2600, ...where1(m) }, { gap: 2, near: 46, tries: 5200, ...where1(m) }, { small: true, gap: 2, near: 40, tries: 3000, ...where1(m) }]) for (let v = 0; v < 2 + many && !there(); v++) site(m.key, v, { ...how, sure: true, why: m.asked ? 'you asked for it' : 'what this place is known by' });
        // (No room there: then where there is some, and the box says so.)
        if (where1(m).along && !READY[m.key]) for (const small of [false, true]) for (let v = 0; v < 2 + many && !there(true); v++) site(m.key, v, { small, sure: true, gap: 2, near: 46, tries: 5200, why: m.asked ? 'you asked for it' : 'what this place is known by' });
        if (m.key == 'pyramid' && !there(true)) site('smallpyramid', 0, { gap: 3, near: 40, tries: 3000, name: 'pyramid', ...where1(m), why: 'you asked for it' });
      }
      if (feasts.length) groups(site);
    }
    // The works a word asks for (see WORKS), before anything else takes the ground.
    function works(site) {
      const at = where1;
      dress.hue = gay;
      const once = new Set();
      for (const m of city ? [] : [...must.filter((q) => FIRST.includes(q.key)), ...must.filter((q) => !FIRST.includes(q.key))]) {
        const [kind, most] = WORKS[m.key] ?? [];
        if (!kind || m.max || once.has(kind) || !okKey(m.key)) continue;
        once.add(kind);
        const single = most == 1 || (m.asked && !m.n && m.raw && !/s$/.test(m.raw) && ['crane', 'factory'].includes(kind)),
          many = m.n > 0 ? Math.ceil(m.n / ({ umbrellas: 2, container: 6 }[kind] ?? 1)) : single ? 1 : Math.max(2, Math.round(most * clamp(line.length / 200, 0.5, 2.5) * (m.size > 0 ? 1.6 : m.size < 0 ? 0.5 : 1) * (m.asked ? 1 : 0.6))),
          close = ['tyres', 'umbrellas', 'flowerbed'].includes(kind),
          put = [];
        for (let v = 0; v < many; v++) {
          let as = kind;
          const how = { gap: close ? 2 : 3, near: { tyres: 9, umbrellas: 9, flowerbed: 8, bamboo: 16 }[kind] ?? (v % 2 ? 26 : 14), tries: many > 3 ? (close ? 900 : 500) : 1600, ...at(m), score: (x, z) => (put.some((q) => Math.hypot(q.x - x, q.z - z) < (kind == 'container' || kind == 'bamboo' ? 20 : 34)) ? -3 : 0), why: m.asked ? 'you asked for it' : 'it belongs in this place' };
          let s = site(as, v % 4, how);
          while (!s && (as = LESS[as])) s = site(as, v % 4, how);
          if (s) put.push(s);
          else if (v > 2) break;
        }
      }
    }
    // The old giants of a wood are of one kind only: where another grows they stay away.
    const grand = (name, x, z) => speciesOf(swap(name, 1, x, z)?.[0] ?? '') == speciesOf(name);
    // The road's colour goes with the ground it lies on: stone on dark land.
    const road = (ground) => (G && [32, 1, 37, 38, 39].includes(G) ? 2 : G ? 3 : ground);
    // The script's orders without what is refused. (lipwork: what stands along the edge of a pipe.)
    const WHAT = { house: 'house', annex: 'house', rooftops: 'house', cliffcity: 'house', clump: 'trees', canopy: 'trees', tree: 'trees', outcrop: 'rocks', rock: 'rocks', stack: 'rocks', lantern: 'lamp', bridge: 'bridge', skybridge: 'bridge', trestle: 'bridge', gate: 'gate built', longwall: 'castle built', keep: 'castle built', citadel: 'castle built', chapel: 'church built', church: 'church built', barn: 'barn built', well: 'well built', shrine: 'temple built', temple: 'temple built', tower: 'tower built', minaret: 'tower built', stone: 'obelisk', camp: 'camp built', torii: 'torii built', pagoda: 'pagoda built', pyramid: 'pyramid built', windmill: 'windmill built', lighthouse: 'lighthouse built', arch: 'built', ribs: 'built', gallery: 'built', glacier: 'ice', wall: 'castle built' };
    // (A wall ride or a pipe still needs something behind it: the same in earth or plain stone for the ice and the castle wall.)
    const PLAIN = { ice: { glacier: 'hill', icicles: 'boulders', ice: 'cave', icering: 'ringstone' }, castle: { castlewall: 'terrace', battlement: 'balustrade', gatehouse: 'culvert' } },
      CALLED = { hill: 'flank of the hill', boulders: 'standing stones on the edge', cave: 'cave mouth', ringstone: 'ring of stone', terrace: 'terraced hillside', balustrade: 'lamps on the edge', culvert: 'mouth of the channel' };
    function orders(list, S) {
      if (S) line = S;
      if (feasts.length && line.length > 30) list = celebrate(list);
      for (const o of list) for (const k in PLAIN) if (refuse.has(k) && PLAIN[k][o.form] && !['gate', 'arch', 'bridge'].includes(o.what)) (o.form = o.what == 'fringe' ? 'lanterns' : PLAIN[k][o.form]), (o.name = CALLED[o.form] ?? 'lanterns');
      return list.filter((o) => {
        if (/^holiday /.test(o.what)) return true; // (what was refused is not in its plan)
        const wild = /wild/i.test(o.look ?? '') || /rock|bones/i.test(o.name ?? ''),
          own = o.role == 'main' && must.find((m) => m.key == words(WHAT[o.what] ?? '-')[0]);
        if (own && !inPart(own, o.x, o.z)) return false; // (it belongs to another part of the drive)
        if (bald && ['bridge', 'skybridge', 'gallery', 'hoop', 'longwall', 'mouth'].includes(o.what)) return false;
        if (bald && only && ['arch', 'ribs', 'canopy', 'gate', 'trestle', 'pylon'].includes(o.what)) return false;
        const keys = wild && ['arch', 'ribs', 'canopy', 'gate'].includes(o.what) ? ['rocks'] : words(WHAT[o.what] ?? '').filter(Boolean);
        if (o.what == 'lipwork' && o.form == 'trees' && none) o.form = only ? 'boulders' : 'balustrade';
        if (o.name && keysOf(o.name[0].toUpperCase() + o.name.slice(1)).some((k) => refuse.has(k))) return false;
        if (o.what == 'gate' && refuse.has('castle')) return false;
        // A beach is open land: no rock stands over the road there.
        if (beach && ['arch', 'ribs', 'canopy', 'gate', 'stack', 'rock', 'outcrop', 'gallery', 'longwall'].includes(o.what) && !asked.some((m) => /rock|arch|cliff|castle/.test(m.key))) return false;
        return ok(keys) && !capOf(keys);
      });
    }

    // ---- colours ----
    const G = wish.colours?.ground ?? null,
      lava = must.some((m) => LAVA.has(m.key));
    // "Red cliffs": the rock of the whole land, whatever lies on top of it.
    const faceC = city ? null : must.find((m) => ['cliffs', 'mesa'].includes(m.key) && m.colour)?.colour ?? null;
    const theme = (t) => (faceC && faceC != (G ?? t.ground) ? { ...t, ground: G ?? t.ground, rock: faceC } : G && !city ? { ...t, ground: G, rock: ROCK[G] ?? t.rock } : beach ? { ...t, rock: 1 } : t);
    const tones = (t) => (G && !city ? { path: { 32: 1, 33: 3, 34: 3 }[G] ?? t.path, patch: bow && !toys ? RAINBOW : lava ? 33 : { 32: 1, 34: 33, 33: 34, 36: 35 }[G] ?? t.patch, shore: { 32: 1 }[G] ?? t.shore, soil: lava ? 33 : ROCK[G] } : faceC ? { ...t, soil: faceC } : hasSea ? { ...t, shore: 3 } : t);

    // ---- the heights ----
    // What the land is to be: mountains, hills, flat or cliffs, by what was asked, else by the place.
    const form = (() => {
      if (must.some((m) => m.key == 'mountains' && m.n == 1) && !no.has('mountains')) return 'mountains'; // (one on a plain)
      for (const k of ['mountains', 'hills', 'flat', 'cliffs']) if (asked.some((m) => m.key == k)) return k;
      if (musts.has('mountains') && !no.has('mountains') && wish.land != 'flat') return 'mountains';
      if (asked.some((m) => m.key == 'dunes')) return 'hills';
      if (no.has('hills')) return 'flat';
      if (least && !['mountains', 'cliffs'].some((k) => musts.has(k))) return 'flat';
      if (wish.water == 'most' && !wish.land && !musts.has('mountains')) return 'flat';
      const l = { steep: 'hills' }[wish.land] ?? wish.land ?? (musts.has('mountains') ? 'mountains' : null);
      if (no.has('mountains') && (!l || l == 'mountains')) return 'low';
      return l && no.has(l) ? 'low' : l;
    })();
    const flame = (x, z) => [33, 34, 34, 35][Math.floor(chance(Math.floor(x / 6), Math.floor(z / 6), salt + 24) * 4)];
    const burns = !city && asked.some((m) => m.key == 'fire') && !(wish.sections ?? []).some((s) => s.must?.includes('fire'));
    const lone = form == 'mountains' && must.some((m) => m.key == 'mountains' && m.n == 1); // Mount Fuji is one mountain and no chain
    // A volcano is one dark cone with a crater, wherever it was asked for.
    const cone = !city && !least && okKey('volcano') ? must.find((m) => m.key == 'volcano' && !m.max && (m.asked || !m.soft)) ?? null : null;
    let summit = null; // where it stands: {x, z, R, h}
    const peak = form == 'mountains' || cone ? 60 : form == 'cliffs' ? 8 : 0; // how many layers over the land's usual limit
    // Where the parts of the drive have land of their own, only the part that was meant gets it.
    const formAt = (x, z) => (sections.some((s) => s.land) ? sectionAt(x, z)?.land ?? null : form);
    // The one mountain: hollow sides, steeper towards the flat top, a few shallow furrows down them. How high it is there, or 0.
    const coneAt = (x, z) => {
      if (!summit) return 0;
      const a = Math.atan2(z - summit.z, x - summit.x),
        t = Math.hypot(x - summit.x, z - summit.z) / (summit.R * (0.93 + 0.05 * Math.cos(a * 5 + salt % 7) + 0.03 * Math.cos(a * 9 + 1)));
      if (t >= 1) return 0;
      const v = 1.4 + Math.min(summit.h * (cone ? 0.72 : 0.9), summit.h * Math.pow(1 - t, 1.4) * 1.05);
      // (The crater of a volcano is a bowl.)
      return cone && t < 0.13 ? v - 4 : v;
    };
    // d: {HF, dist, near, mean: the road's height round each column, N, GW, GX, GZ, held(q), cap(x, z), noise: {hill, small, side}}
    function heights(d) {
      lowEnd(d);
      shape(d);
      lowEnd(d);
    }
    // Where the great piece of a holiday stands behind the finish, and before the eye of who drives up to it, the land is low: else it
    // stands on a high rock, or behind one. (Other road that crosses there keeps its banks.)
    function lowEnd(d) {
      const last = line && feasts.length ? feastAt(1) : null,
        e = last?.plan.end && line[line.length - 1];
      if (!e || e.air || Math.hypot(e.hx, e.hz) < 0.7) return;
      for (let q = 0; q < d.N; q++) {
        const x = d.GX + (q % d.GW) + 0.5 - e.x,
          z = d.GZ + Math.floor(q / d.GW) + 0.5 - e.z,
          a = x * e.hx + z * e.hz,
          b = Math.abs(z * e.hx - x * e.hz),
          out = Math.max(0, b - (a > 6 ? 25 : 10), a - 64, -40 - a);
        if (out > 24 || d.HF[q] <= 1.3 || d.held(q)) continue;
        const bank = d.dist[q] < 7 ? d.near[q] - Math.max(0, d.dist[q] - 3) * 2 : 0;
        d.HF[q] = Math.max(1.3, Math.min(d.HF[q], Math.max(e.y + (a > 6 ? 3 : 1.5) + out * 1.3, bank)));
      }
    }
    function shape(d) {
      if ((!form || form == 'cliffs') && !cone && !sections.some((s) => s.land)) return;
      const { HF, dist, mean, near, N, GW, GX, GZ, noise } = d;
      const part = cone && sections.find((s) => s.keys.has('volcano'));
      if (lone || cone) for (const least of [20, 15, 11]) {
        if (summit) break;
        // It stands where the land is widest and most of the drive looks at it.
        let most = -Infinity;
        for (let j = 12; j < N / GW - 12; j += 4) for (let i = 12; i < GW - 12; i += 4) {
          const e = dist[j * GW + i];
          if (e < least || e > 36 || (part && sectionAt(GX + i, GZ + j) != part)) continue;
          let v = Math.min(e, 42) * 1.5; // (room for a high one goes before all)
          for (let k = 0; k < line.length; k += 8) {
            const p = line[k],
              l = Math.hypot(GX + i - p.x, GZ + j - p.z);
            if (l < 110 && ((GX + i - p.x) * p.hx + (GZ + j - p.z) * p.hz) / l > 0.8 && Math.hypot(p.hx, p.hz) > 0.9) v += 500 / line.length;
          }
          if (v > most) (most = v), (summit = { x: GX + i, z: GZ + j, R: Math.min(38, Math.max(e + 2, least < 20 ? 17 : 0)) });
        }
        if (summit) summit.h = Math.min(50, 8 + summit.R * 1.1);
      }
      for (let q = 0; q < N; q++) {
        if (summit) {
          const x = GX + (q % GW),
            z = GZ + Math.floor(q / GW),
            v = coneAt(x, z);
          if (v && dist[q] > 3 && !d.held(q)) {
            HF[q] = v;
            continue;
          } else if (lone && !cone) {
            if (HF[q] && dist[q] >= 4 && !d.held(q)) HF[q] = Math.max(1.3, Math.min(HF[q], Math.min(mean[q], near[q]) + 6));
            continue;
          }
        }
        if (!HF[q] || dist[q] < 4 || d.held(q)) continue;
        const x = GX + (q % GW),
          z = GZ + Math.floor(q / GW),
          form = summit && formAt(x, z) == 'mountains' ? 'hills' : formAt(x, z), // (no chain hides the one mountain)
          e = dist[q],
          base = Math.min(mean[q], near[q]),
          was = HF[q];
        let v = was;
        if (form == 'flat') v = Math.min(was, Math.max(1.3, base + (was - base) * (1 - 0.88 * ease((e - 4) / 6))));
        else if (form == 'low') v = Math.min(was, base + 7);
        else if (form == 'hills') {
          const wave = noise.hill(x * 1.25 + 40, z * 1.25) * 0.7 + noise.small(x, z + 70) * 0.3;
          v = Math.max(Math.min(was, base + 16), Math.min(was, base * 0.4) + 15 * ease((wave - 0.32) / 0.42) * ease((e - 5) / 13));
        } else if (form == 'mountains') {
          // A chain of peaks behind the road's own banks: ridges where the slow noise passes its middle, broken by the quick one.
          const a = 1 - Math.abs(2 * noise.hill(x * 1.1 + 200, z * 1.1) - 1),
            b = 1 - Math.abs(2 * noise.small(x + 90, z) - 1),
            rise = ease((e - 8) / 20),
            fall = 1 - ease((e - d.reach + 2) / 10) * 0.55;
          v = Math.max(was, Math.min(base, 16) + (12 + 46 * a * a + 14 * b) * (d.smooth ? 1 : 0.5) * rise * fall);
        }
        if (v > was) v = Math.max(was, Math.min(v, d.cap(x, z) - 1));
        HF[q] = Math.max(1.3, v);
      }
    }

    // ---- the water ----
    // The sea: open water on the side of the map with the most room for it (round all of it where the place is an island); a
    // river or canal: a band along the road. Below 0 where it is wet. d: {S, N, GW, GX, GZ, dist, near, noise}.
    function sea(d) {
      const kind = refuse.has('water') || (only && !only.has('water')) ? null : wish.water;
      if (kind == 'lake' && !city && must.some((m) => m.key == 'water' && !m.soft)) return lakeOf(d);
      if (!['sea', 'most', 'river', 'canal'].includes(kind) || city) return null;
      const { S, N, GW, GX, GZ, dist, near } = d,
        cx = S.reduce((a, p) => a + p.x, 0) / S.length,
        cz = S.reduce((a, p) => a + p.z, 0) / S.length;
      if (kind == 'river' || kind == 'canal') {
        const off = kind == 'canal' ? 11 : asked.some((m) => m.key == 'water') ? 10 : 15; // (one he asked for runs close beside the road)
        if (off == 10) {
          // It is broad, and on the side of the road where the land is open the longest and the drive looks at it.
          const room = [1, -1].map((g) => {
              let v = 0;
              for (let i = 0; i < S.length; i += 2) {
                const p = S[i],
                  x = Math.floor(p.x + p.hz * g * 13),
                  z = Math.floor(p.z - p.hx * g * 13);
                if (p.y < 10 && d.may(x - 2, z - 2)) v += d.sees(p, p.x + p.hx * 22 + p.hz * g * 13, p.z + p.hz * 22 - p.hx * g * 13, 18) ? 2 : 1;
              }
              return v;
            }),
            on = room[0] >= room[1] ? 1 : -1;
          bank = (x, z) => {
            const p = d.nearest(x, z);
            return ((x - p.x) * p.hz - (z - p.z) * p.hx) * on > 0 && Math.hypot(x - p.x, z - p.z) < 21;
          };
          return (x, z, e) => {
            const p = d.nearest(x, z);
            return ((x - p.x) * p.hz - (z - p.z) * p.hx) * on < 0 ? 9 : Math.abs(e - 13 - 5 * (d.noise.wide(x, z) - 0.5)) - 6.5;
          };
        }
        return (x, z, e) => {
          const p = d.nearest(x, z),
            side = (x - p.x) * -p.hz + (z - p.z) * p.hx;
          return side < 0 ? 9 : Math.abs(e - off - 5 * d.noise.wide(x, z)) - (kind == 'canal' ? 3.4 : 3.8);
        };
      }
      let way = null,
        most = -1;
      for (let a = 0; a < 16; a++) {
        const ux = Math.cos((a * Math.PI) / 8),
          uz = Math.sin((a * Math.PI) / 8);
        // How much of the drive has open low land on that side, and looks at it.
        let v = 0;
        for (let i = 0; i < S.length; i += 3) for (const e of [16, 24, 32]) {
          const x = Math.floor(S[i].x + ux * e),
            z = Math.floor(S[i].z + uz * e),
            q = (z - GZ) * GW + x - GX;
          if (x < GX || z < GZ || x >= GX + GW || q < 0 || q >= N) continue;
          if (dist[q] > e * 0.7) v += (S[i].y < 9 ? 1 : 0.3) * (1 + Math.max(0, S[i].hx * ux + S[i].hz * uz));
        }
        if (v > most) (most = v), (way = [ux, uz]);
      }
      const all = kind == 'most' || musts.has('island');
      // The town by the sea needs land: one stretch of the drive keeps it, where the village looks for its street.
      let town = null;
      if (HOMES.some((k) => musts.has(k)) || musts.has('whitehouses') || musts.has('colourhouses')) {
        const [a, b] = d.home ?? [0, S.length - 1],
          mid = clamp((a + b) >> 1, 26, S.length - 27);
        let best = Infinity;
        for (let i = Math.max(26, a); i <= Math.min(S.length - 27, b); i += 3) {
          let v = Math.abs(i - mid) * 0.05;
          for (let k = i - 26; k <= i + 26; k += 2) v += (S[k].y > 14 ? 3 : 0) + (S[k].air ? 1 : 0) + (Math.max(Math.abs(S[k].hx), Math.abs(S[k].hz)) < 0.85 ? 1 : 0);
          if (v < best) (best = v), (town = [i - 26, i + 26]);
        }
      }
      return (x, z, e) => {
        const p = d.nearest(x, z);
        if (town && e < 34 && S.indexOf(p) >= town[0] && S.indexOf(p) <= town[1]) return 9;
        const
          l = Math.hypot(x - p.x, z - p.z) || 1,
          to = ((x - p.x) * way[0] + (z - p.z) * way[1]) / l,
          turn = all ? 1 : to; // looking out from the road, how much this is the sea's side
        return e > 56 ? 9 : (all || turn > 0.25 ? 7 + 6 * d.noise.wide(x, z) + (all ? 0 : 9 * ease((0.7 - turn) / 0.45)) : 99) - e;
      };
    }

    // Water that was asked for lies where the driver sees it. From seats all along the drive rays go down past the edge of the deck;
    // wherever one comes through the height of a water (just under the road, or lower) before the track stops it, that place would be
    // seen there. The waters are laid where the most of the drive sees enough of them, each on one level.
    // d: {S, GX, GZ, GW, GH, K, dist, stop(k): the track is there, deck(k): it is road there, may(x, z, h): whether a square of 4 tiles can be water on level h}
    // Gives [{h, cells: [[x, z]], look: [[x, y, z]]: what has to stay open}] or null.
    const wetWish = !city && !refuse.has('water') && !(only && !only.has('water')) && (must.some((m) => (m.key == 'water' || m.key == 'canal') && !m.soft) || (hasSea && wish.water));
    function pools(d) {
      if (!wetWish) return null;
      const { S, GX, GZ, GW, GH, K, dist } = d,
        m = must.find((q) => q.key == 'water') ?? {},
        kind = wish.water ?? 'pond',
        size = m.size > 0 ? 1.35 : m.size < 0 ? 0.6 : 1,
        // (reach: how far one goes from its middle; band: how far from the road a river lies; want: of how much of the drive; most: how many)
        [reach, band0, want, most] = { lake: [66, 60, 0.5, 6], pond: [16, 36, 0.3, 5], river: [46, 27, 0.4, 14], canal: [46, 17, 0.35, 14], sea: [70, 60, 0.5, 5], most: [90, 60, 0.7, 9] }[kind] ?? [18, 36, 0.25, 4],
        R = reach * size,
        far = { river: 42, canal: 30 }[kind] ?? band0, // (where the land beside a high road has no room, further off)
        W = Math.floor(GW / 4),
        H = Math.floor(GH / 4),
        ox = Math.ceil(GX / 4) * 4,
        oz = Math.ceil(GZ / 4) * 4,
        cellOf = (x, z) => {
          const i = Math.floor((x - ox) / 4),
            j = Math.floor((z - oz) / 4);
          return i < 1 || j < 1 || i >= W - 1 || j >= H - 1 ? -1 : j * W + i;
        },
        seats = Math.min(60, S.length >> 1),
        U = 44,
        V = 16,
        part = 0.62 / 1.74 / (U * V), // of the picture, for each ray
        good = Math.ceil((kind == 'river' ? 0.034 : 0.043) / part),
        hits = [], // level -> square -> the seats that see it, one entry for each ray
        rays = []; // [seat, dx, dy, dz, how far it is open]
      for (let s = 0; s < seats; s++) {
        const p = S[Math.floor(((s + 0.5) / seats) * S.length)];
        if (Math.hypot(p.hx, p.hz) < 0.85 || d.wall(p)) continue; // (from a loop, a steep climb or a wall nobody looks at a lake)
        const ex = p.x - p.hx * 1.1,
          ey = p.y + 0.48,
          ez = p.z - p.hz * 1.1;
        for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) {
          const side = ((u + 0.5) / (U / 2) - 1) * 1.55,
            dy = -((v + 0.5) / V) * 0.62,
            dx = p.hx - p.hz * side,
            dz = p.hz + p.hx * side;
          let a = 0.8,
            was = Math.ceil(ey - 0.13);
          for (; a < 60; a += a < 12 ? 0.4 : 0.8) {
            const y = ey + dy * a,
              x = Math.floor(ex + dx * a),
              z = Math.floor(ez + dz * a),
              h = Math.ceil(y - 0.13); // the lowest level it has not come to yet
            if (y >= 0) {
              const l = Math.floor(y),
                k = K(x, l, z);
              // (Over a deck he looks past its low walls. The earth beside it is as high as it.)
              if ((d.stop(k) && !(d.deck(k) && y - l > 0.2)) || d.deck(K(x, l + 1, z)) || d.earth(x, y, z)) break;
            }
            for (let l = was - 1; l >= Math.max(0, h); l--) {
              const c = cellOf(x, z);
              if (c < 0) continue;
              const at = (hits[l] ??= new Map());
              at.has(c) ? at.get(c).push(rays.length) : at.set(c, [rays.length]);
            }
            was = Math.min(was, h);
            if (y < 0.13) break;
          }
          rays.push([s, ex, ey, ez, dx, dy, dz]);
        }
      }
      let band = band0;
      const can = hits.map(() => new Map()), // whether a square can be water on a level, asked once
        may = (l, c) => {
          if (!can[l].has(c)) {
            const x = ox + (c % W) * 4,
              z = oz + Math.floor(c / W) * 4,
              e = dist[(z + 2 - GZ) * GW + x + 2 - GX];
            // (The far bank of a river comes nearer and goes back.)
            can[l].set(c, e <= (band < 28 ? band * (0.72 + 0.28 * d.noise.small(x, z)) : band) && d.may(x, z, l));
          }
          return can[l].get(c);
        },
        done = new Map(), // seat -> rays that see water by now
        used = new Map(), // square -> level
        out = [],
        open = (l, c) => may(l, c) && !used.has(c) && ![1, -1, W, -W, W + 1, W - 1, 1 - W, -W - 1].some((e) => (used.get(c + e) ?? l) != l);
      const worth = (l, cells) => {
        const n = new Map();
        for (const c of cells) for (const i of hits[l].get(c) ?? []) n.set(rays[i][0], (n.get(rays[i][0]) ?? 0) + 1);
        let v = 0;
        for (const [s, k] of n) {
          const had = done.get(s) ?? 0;
          if (had < good) v += had + k >= good ? 1 : (0.25 * k) / good;
        }
        return [v, n];
      };
      // The water round a square: all that hangs together with it and is not too far off, its edge in and out a little.
      const grown = (l, c0) => {
        const x0 = c0 % W,
          z0 = Math.floor(c0 / W),
          got = new Set([c0]),
          rag = (c) => 0.72 + 0.56 * d.noise.small(ox + (c % W) * 5.5, oz + Math.floor(c / W) * 5.5);
        for (const c of got) for (const e of [1, -1, W, -W]) {
          const q = c + e,
            l1 = Math.hypot((q % W) - x0, Math.floor(q / W) - z0) * 4;
          if (!got.has(q) && l1 < R * rag(q) && open(l, q)) got.add(q);
        }
        // (No arms one square wide.)
        for (let t = 0; t < 2; t++) for (const c of [...got]) if ([1, -1, W, -W].filter((e) => got.has(c + e)).length < 2) got.delete(c);
        return [...got];
      };
      for (let n = 0; n < most; n++) {
        const seen = [...done.values()].filter((v) => v >= good).length;
        if (seen >= want * seats) break;
        const seeds = [];
        hits.forEach((at, l) => {
          for (const [c, list] of at) {
            if (!open(l, c)) continue;
            let v = 0;
            for (const i of list) if (!((done.get(rays[i][0]) ?? 0) >= good)) v++;
            if (v) seeds.push([v, l, c]);
          }
        });
        seeds.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
        const tried = new Set();
        let best = null,
          tries = 0;
        for (const [, l, c] of seeds) {
          // (Of places close together one is enough.)
          const near = l + ' ' + Math.floor((c % W) / 3) + ' ' + Math.floor(c / W / 3);
          if (tried.has(near)) continue;
          tried.add(near);
          if (++tries > 60) break;
          const cells = grown(l, c);
          if (cells.length < (kind == 'pond' || !wish.water ? 4 : 8)) continue;
          const [v, by] = worth(l, cells);
          if (!best || v > best.v) best = { v, l, cells, by };
        }
        if (!best || best.v < (band < far ? 1 : n ? 0.6 : 0.2)) {
          if (band >= far) break;
          band = far;
          can.forEach((m) => m.clear());
          continue;
        }
        for (const c of best.cells) used.set(c, best.l);
        for (const [s, k] of best.by) done.set(s, (done.get(s) ?? 0) + k);
        out.push(best);
      }
      // Then each goes on as far as the driver sees it from somewhere.
      if (kind != 'pond' && kind != 'canal' && wish.water) for (const b of out) {
        const got = new Set(b.cells);
        for (const c of got) for (const e of [1, -1, W, -W]) {
          const q = c + e,
            list = hits[b.l].get(q);
          if (got.size > 900 || !(list?.length > 1) || got.has(q) || !open(b.l, q)) continue;
          got.add(q), used.set(q, b.l);
          for (const i of list) done.set(rays[i][0], (done.get(rays[i][0]) ?? 0) + 1);
        }
        b.cells = [...got];
      }
      if (!out.length) return null;
      pooled = { n: out.length, seen: [...done.values()].filter((v) => v >= good).length / seats };
      return out.map(({ l, cells }) => {
        // What the driver looks through on the way to it.
        const look = [],
          mine = new Set(cells.flatMap((c) => hits[l].get(c) ?? []));
        for (const i of mine) {
          const [, ex, ey, ez, dx, dy, dz] = rays[i];
          for (let a = 1.5; ey + dy * a > l + 0.13; a += 0.4) look.push([Math.floor(ex + dx * a), ey + dy * a, Math.floor(ez + dz * a)]);
        }
        return { h: l, cells: cells.map((c) => [ox + (c % W) * 4, oz + Math.floor(c / W) * 4]), look };
      });
    }
    let pooled = null; // what became of it: how many, and from how much of the drive enough of it is seen

    // One real lake: where the most of a round one of that size has room and the drive looks at it the longest.
    // d.may(x, z): whether a square of 4 tiles from there can be water.
    let lake = null,
      bank = null; // (x, z) -> whether it lies on the river's side, up to the water
    function lakeOf(d) {
      const { S, N, GW, GX, GZ, dist } = d,
        m = must.find((q) => q.key == 'water'),
        R = /pond|puddle/.test(m.raw ?? '') ? 9 : m.size > 0 ? 30 : m.size < 0 ? 13 : 22,
        W = Math.floor(GW / 4),
        H = Math.floor(N / GW / 4),
        ox = Math.ceil(GX / 4) * 4,
        oz = Math.ceil(GZ / 4) * 4,
        may = new Uint8Array(W * H),
        reach = Math.ceil(R / 4);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) may[j * W + i] = d.may(ox + i * 4, oz + j * 4) ? 1 : 0;
      const spots = [];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = ox + i * 4 + 2,
          z = oz + j * 4 + 2,
          e = dist[Math.min(N - 1, (z - GZ) * GW + x - GX)];
        if (!may[j * W + i] || e > R + 14) continue;
        let n = 0;
        for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) if (a * a + b * b <= (R / 4) ** 2 && i + a >= 0 && i + a < W && j + b >= 0 && j + b < H) n += may[(j + b) * W + i + a];
        let seen = 0;
        for (let k = 0; k < S.length; k += 5) {
          if (!may[j * W + i]) break;
          const l = Math.hypot(x - S[k].x, z - S[k].z);
          // (From a loop or a steep climb nobody looks at a lake.)
          if (l < R + 26 && Math.hypot(S[k].hx, S[k].hz) > 0.9 && S[k].y < 16 && ((x - S[k].x) * S[k].hx + (z - S[k].z) * S[k].hz) / (l || 1) > 0.2 && d.sees(S[k], x, z, Math.min(R * 0.7, l - 5))) seen += 1.2 - l / (R + 26);
        }
        if (n >= 6) spots.push([n * (0.1 + Math.min(14, seen)), x, z]);
      }
      spots.sort((a, b) => b[0] - a[0]);
      if (!spots.length) return null;
      // Longer than it is wide: a second round one beside the first, where that is seen best.
      const [, x, z] = spots[0],
        next = R > 15 ? spots.find((q) => { const e = Math.hypot(q[1] - x, q[2] - z); return e > R * 0.9 && e < R * 1.5; }) : null;
      lake = { x, z, R, more: next && next[0] > spots[0][0] * 0.4 ? next : null };
      return (a, b) => Math.min(Math.hypot(a - x, b - z), lake.more ? Math.hypot(a - lake.more[1], b - lake.more[2]) : 1e9) - R * (0.85 + 0.35 * d.noise.small(a * 1.4, b * 1.4));
    }

    // ---- parts of the drive ----
    const lands = (wish.sections ?? []).filter((s) => s.theme || s.trees || s.must?.length);
    let where = null; // (x, z) -> its section
    const sections = [];
    if (!city && lands.length && (lands.length > 1 || lands[0].theme)) {
      let last = 0;
      for (const s of [...lands].sort((a, b) => a.from - b.from)) {
        const keys = new Set(s.must ?? []),
          th = s.theme ?? themeName,
          season = SEASON[th] ?? SEASON.meadow,
          fire = keys.has('fire') || /burning|in flames|on fire/i.test(s.name ?? ''),
          dark = !fire && /volcan|lava|dark mountain/i.test([s.name, s.place, ...keys].join(' ')),
          ground = s.colours?.ground ?? (dark || fire ? 32 : null) ?? (th == themeName && G ? G : season.ground),
          bare = s.empty || dark || s.trees == 'none',
          m0 = mixOf(keys, null, th, bare) ?? (!keys.size || th != themeName || lands.length > 1 ? Object.fromEntries({ meadow: ['trees'], autumn: ['trees'], winter: ['pines'], desert: ['cacti', 'palms'] }[th].filter(okKey).map((k) => [k, 1])) : null);
        sections.push({ from: Math.max(last, s.from), to: s.to, name: fire ? (keys.has('trees') ? 'burning wood' : 'burning land') : s.name?.replace(/\s*\(.*\)/, ''), theme: th, ground, fire, rock: fire && !s.colours?.ground ? 33 : s.colours?.ground || dark ? ROCK[ground] ?? season.rock : season.rock, mix: m0, bare: bare ? 0 : th == 'desert' && !keys.has('trees') ? 0.3 : null, keys, land: dark ? 'mountains' : ['mountains', 'hills', 'flat'].find((k) => keys.has(k)) ?? { flat: 'flat', hills: 'hills', mountains: 'mountains' }[s.land] ?? null, drive: [s.from, s.to], share: 0 });
        last = s.to;
      }
      // ("Mountains, then a flat desert": the land nobody has yet is that of the part without any.)
      if (sections.some((s) => s.land)) for (const k of ['mountains', 'hills', 'flat']) if (asked.some((m) => m.key == k) && !sections.some((s) => s.land == k)) for (const s of sections) s.land ??= k;
      // What lies between two of them belongs to the nearer one.
      for (let i = 1; i < sections.length; i++) if (sections[i].from != sections[i - 1].to) sections[i].from = sections[i - 1].to = (sections[i].from + sections[i - 1].to) / 2;
      // (One part only, "snow at the end": the rest is the map's own land.)
    }
    const sectionAt = (x, z) => (where ? where(x, z) : null);
    // Which section a column is in: that of the nearest road; the border wanders a little. d: {S, GX, GZ, GW, GH, N, of: the sample each column is nearest to}
    function lay(d) {
      const { S, of, GX, GZ, GW, GH } = d,
        n = S.length;
      line = S;
      slow = d.noise;
      along = (x, z) => of[clamp(Math.floor(z) - GZ, 0, GH - 1) * GW + clamp(Math.floor(x) - GX, 0, GW - 1)] + 6 * d.noise(x, z);
      if (!sections.length) return;
      // Where the road comes back over itself a part of the drive may have hardly any land of its own: then the borders
      // move, so that each part has its share.
      const land = new Float64Array(n + 1);
      for (let q = 0; q < of.length; q++) if (of[q] >= 0 && Math.hypot(S[of[q]].x - GX - (q % GW), S[of[q]].z - GZ - Math.floor(q / GW)) < 34) land[of[q] + 1]++;
      for (let i = 0; i < n; i++) land[i + 1] += land[i];
      const all = land[n] || 1,
        upTo = (v) => land[Math.round(v * n)] / all;
      if (sections.length > 1 && sections.some((s) => upTo(s.to) - upTo(s.from) < 0.4 * (s.to - s.from)))
        for (let i = 1; i < sections.length; i++) {
          let k = 0;
          while (k < n && land[k] / all < sections[i].from) k++;
          sections[i].from = sections[i - 1].to = k / n;
        }
      where = (x, z) => {
        const i = clamp(Math.floor(x) - GX, 0, GW - 1),
          j = clamp(Math.floor(z) - GZ, 0, GH - 1),
          a = of[j * GW + i];
        if (a < 0) return null;
        const v = a / n + (d.noise(x, z) - 0.5) * Math.min(0.06, 14 / n);
        return sections.find((s) => v >= s.from && v < s.to) ?? null;
      };
    }
    // A rainbow: patches of the ground in all colours, one after the other along the road.
    const bow = toys ? [33, 35, 38, 36] : musts.has('rainbow') && !city ? [33, 34, 35, 36, 38, 39] : null;
    let white = 0, // parts of the peaks in snow
      finish = null, // the middle of the finish: {x, z, hx, hz}
      line = [], // the drive
      along = null,
      slow = () => 0; // a slow noise over the map
    const RAINBOW = 39;
    const bowAt = (x, z) => bow[Math.floor(Math.max(0, along(x, z)) / 14) % bow.length];
    // What is built takes the colours of the place too: no yellow gate stands on black land. (The ground's own colours stay.)
    const DYE = city ? null : !G ? (beach ? { 34: 1 } : null) : { 32: { 2: 1, 3: 1, 34: 40, 35: 33, 36: 32, 37: 33, 38: 40, 39: 33 }, 33: { 3: 34, 35: 34, 36: 33, 2: 3 }, 1: { 3: 2, 34: 32, 35: 32, 36: 1, 37: 38 }, 38: { 3: 2, 34: 39 }, 39: { 3: 2, 34: 38 } }[G];
    // The ground and rock of each section in its own colours, once all else is done with them. ps: the ground's parts.
    function colour(out, earth, ground, rock, thing) {
      const was = out.map((p) => p.color);
      colour0(out, earth, ground, rock, thing);
      if (whole) dyeAll(out, earth, ground, rock);
      // Trees that stood in the land's own green where all burns or lies in snow.
      if (burns || sections.some((s) => s.fire || s.theme == 'winter')) for (const p of out) {
        if (p.id < 1000 || ![1, 36].includes(p.color || 1)) continue;
        const k = kindOf(p.id) ?? [],
          s = sectionAt(p.x, p.z),
          grown = k.some((q) => SPECIES.includes(q)) || k.includes('bushes') || k.includes('grass');
        if (grown && (s ? s.fire : burns)) p.color = flame(p.x, p.z);
        else if (grown && s?.theme == 'winter') p.color = 2;
      }
      // A colour he does not want is on nothing that is built either.
      if (!city) for (const c of wish.noColours ?? []) if (![ground, rock, G, ...must.map((m) => m.colour)].includes(c)) for (const p of out.slice(earth)) if (p.id < 1000 && p.color == c) p.color = c == 1 ? 3 : 1;
      // Where no green belongs the rocks have no grass on them: the same ones without.
      if ((wish.noColours ?? []).includes(36) || (G && G != 36)) for (const p of out) if (p.id > 999) p.id = bareOf(p.id);
      // (Some parts of the game come in three colours only.)
      const can = root.TM.autodeco.engine.okColour;
      if (whole) return void out.forEach((p, i) => p.id < 1000 && p.color != was[i] && !can(p.id, p.color) && (p.color = was[i]));
      out.forEach((p, i) => p.id < 1000 && p.color != was[i] && !can(p.id, p.color) && (p.color = was[i]));
    }
    // "Everything red": what grows and what is built too. White, grey and black stay in what is built: edges and windows.
    const whole = !city && wish.colours?.whole ? wish.colours.all : null,
      spare = wish.colours?.spare ?? null, // what keeps its own colour
      hue = whole ? G ?? whole[0] : null,
      second = whole ? whole.find((c) => c != hue) ?? hue : null;
    function dyeAll(out, earth, ground, rock) {
      out.forEach((p, i) => {
        if (p.w || kindOf(p.id)?.includes('water')) return;
        if (p.id > 999) {
          const k = kindOf(p.id) ?? [];
          const plant = k.some((q) => SPECIES.includes(q) || q == 'bushes' || q == 'grass'),
            is = plant ? 'plants' : k.includes('rocks') ? 'ground' : 'houses';
          if (nameOf(p.id).startsWith('Scenery') && is != spare) p.color = plant && !k.includes('grass') || !k.length ? second : hue;
        } else if (i < earth) p.color = spare == 'ground' ? p.color : p.color == rock && whole.length > 1 ? second : p.color == ground || p.color == rock || ![1, 2, 32].includes(p.color) ? hue : p.color;
        else if (spare == 'houses') return;
        else if (![1, 2, 32, ground].includes(p.color)) p.color = [33, 34, 40, 36, 37].includes(p.color) ? hue : second;
        else if (p.color == 1 || (p.color == 2 && chance(p.x >> 4, p.z >> 4, salt + 71) < 0.5)) p.color = second;
      });
    }
    function colour0(out, earth, ground, rock, thing) {
      const roofs = must.find((m) => m.key == 'roofs')?.colour;
      const ps = out.slice(0, earth);
      if (bow && along) {
        // Rainbow: the land in stripes across the road, and each thing that is built in one colour of it.
        // (A land of toys: every step of it in one bright colour, the sides in another.)
        if (toys) {
          for (const p of ps) p.color = p.color == ground ? bowAt(p.x, p.z) : bow[(bow.indexOf(bowAt(p.x, p.z)) + 1 + Math.floor(Math.max(0, p.y) / 8)) % 4];
        } else for (const p of ps) if (p.color == RAINBOW || (p.color == ground && Math.max(0, along(p.x, p.z)) % 14 < 5)) p.color = bowAt(p.x, p.z);
        const hue = new Map();
        for (const p of out.slice(earth)) {
          if (p.id > 999 || !p.color || p.color == 2) continue;
          const t = thing(p);
          if (!hue.has(t)) hue.set(t, bowAt(p.x, p.z));
          p.color = p.color == 3 ? 2 : p.color == ground ? ground : hue.get(t);
        }
        return;
      }
      // White houses with blue roofs: what still is of clay or has a roof of another colour.
      if (musts.has('whitehouses') && !city) for (const p of out.slice(earth)) if (p.id < 1000) p.color = p.color == 3 && ground != 2 ? 2 : roofs && [33, 35, 37, 40].includes(p.color) ? roofs : p.color;
      if (DYE) for (const p of out) if (p.id < 1000 && DYE[p.color] && p.color != ground && p.color != rock) p.color = DYE[p.color];
      // Lava: glowing veins through the black land.
      if (lava && G == 32) for (const p of ps) {
        if (p.color != ground && p.color != rock) continue;
        // (As the river runs: over the rock too, red at its edges.)
        const v = Math.abs(slow(p.x, p.z) - 0.5);
        if (v < 0.07) p.color = v < 0.04 ? 34 : 33;
      }
      // The volcano: black, fire in its crater and running down from it.
      if (cone && summit) {
        const fire = okKey('lava'),
          // (One stream comes down towards the road, the others beside it.)
          near = line.reduce((a, p) => (Math.hypot(p.x - summit.x, p.z - summit.z) < Math.hypot(a.x - summit.x, a.z - summit.z) ? p : a), line[0]),
          way = Math.atan2(near.z - summit.z, near.x - summit.x),
          streams = [0, 1, -1.1, 2.2, -2.3].map((k) => way + k + 0.4 * (chance(Math.round(k * 9), 5, salt + 61) - 0.5));
        for (const [i, p] of out.entries()) {
          if (p.id > 999 || p.w || (p.color != ground && p.color != rock)) continue;
          const x = p.x - summit.x,
            z = p.z - summit.z,
            l = Math.hypot(x, z),
            t = l / summit.R;
          if (t > 0.85 + 0.3 * (slow(p.x, p.z) - 0.5)) continue;
          if (i >= earth) {
            p.color = 32;
            continue;
          }
          const off = Math.min(...streams.map((a) => Math.abs(((Math.atan2(z, x) - a - 0.7 * (slow(p.x, p.z) - 0.5) + 9 * Math.PI) % (2 * Math.PI)) - Math.PI))) * l;
          p.color = !fire ? 32 : t < 0.28 ? (t < 0.16 ? 34 : 33) : t < 0.8 && off < 3.4 ? (off < 1.8 ? 34 : 33) : 32;
        }
      }
      // Snow on the peaks only: the upper part of the high land.
      if (musts.has('snowcaps') && form == 'mountains') {
        let top = 0;
        const low = line.reduce((a, p) => a + Math.min(p.y, 16), 0) / (line.length || 1);
        for (const p of ps) if (p.color == ground || p.color == rock) top = Math.max(top, p.y);
        if (top - low >= (summit ? 14 : 20)) for (const p of ps) if ((p.color == ground || p.color == rock) && p.y > low + (top - low) * 0.55 + 5 * (slow(p.x, p.z) - 0.5)) p.color = 2, white++;
      }
      if (!where) return;
      for (const p of ps) {
        const s = where(p.x, p.z);
        if (!s) continue;
        if (p.color == ground) p.color = s.ground;
        else if (p.color == rock || (s.theme != themeName && OTHER[themeName].includes(p.color))) p.color = s.rock;
        else continue;
        // Glowing streaks through what burns, snow on most of the rock where all is frozen.
        const v = slow(p.x, p.z);
        if (s.fire && Math.abs(v - 0.5) < 0.09) p.color = Math.abs(v - 0.5) < 0.05 ? 34 : 33;
        else if (s.theme == 'winter' && p.color == 1 && s.ground == 2 && v < 0.62) p.color = 2;
      }
      // What is built of the land's own stone goes with its part too, each thing in one.
      const part = new Map();
      for (const p of out.slice(earth)) {
        if (p.id > 999 || (p.color != ground && p.color != rock)) continue;
        const t = thing(p);
        if (!part.has(t)) part.set(t, where(p.x, p.z));
        const s = part.get(t);
        if (s) p.color = p.color == ground ? s.ground : s.rock;
      }
    }

    // ---- what is promised ----
    // d: {S, put, roadDist, placed, count: {key: number}, range}. Puts up what is missing and there is a part for.
    function place(d) {
      const { S, put, placed } = d,
        have = new Map();
      if (feasts.length) rockets(d);
      for (const p of placed) for (const k of keysOf(p.name)) have.set(k, (have.get(k) ?? 0) + 1);
      have.set('village', placed.filter((p) => HOME.test(p.name)).length);
      const accents = wish.colours?.accents ?? [];
      const once = new Set(); // (asked for, and known of the place too: that is one thing)
      for (const m of ruins && !musts.has('ruins') ? [...must, { key: 'ruins', asked: true, size: 0 }] : must) {
        if (once.has(m.key)) continue;
        once.add(m.key);
        const ready = READY[m.key];
        if (AIR.has(m.key) && !city && okKey(m.key) && !m.max) aloft(d, m, ready);
        if (AIR.has(m.key) || !ready || city || !okKey(m.key) || m.max) continue;
        if (['trees', 'pines', 'palms', 'cacti', 'deadtrees'].includes(m.key) && !m.asked && wish.trees == 'none') continue;
        const [models0, most, gap] = ready,
          great = GROWS[m.key] && m.size > 0 && m.key != 'rocks' ? GROWS[m.key].big : null, // ("one giant tree")
          models = great ? [great[0]] : models0,
          one1 = MAINS.includes(m.key) && !m.least && !(m.n > 0) && !(m.size > 0),
          long = S.length / 200,
          few = most <= 2,
          wood = m.asked && !firs && m.key == 'trees' && WOOD.test(m.raw ?? '') && !(m.size < 0), // a forest is close
          want = m.n > 0 ? m.n : wood ? Math.round(S.length * 0.65) : m.least ? m.least : one1 ? 1 : Math.max(few ? 1 : 2, Math.round(most * Math.min(few ? 1.5 : 3, long) * (m.size > 0 ? 1.6 : m.size < 0 ? 0.5 : 1) * (m.soft ? 0.5 : 1)));
        if (m.key == flower?.key) for (const p of placed) if (/^Bush/.test(p.name)) have.set(m.key, (have.get(m.key) ?? 0) + 1);
        const tight = flower?.key == m.key, // bushes for flowers stand in beds
          colourOf = (x, z) => (tight ? gay[Math.floor(chance(Math.floor(x / 7), Math.floor(z / 7), salt + 8) * gay.length)] : m.colour ?? (m.key == 'hay' ? 0 : m.key == 'crystals' || m.key == 'balloons' ? accents.length ? accents[n % accents.length] : [37, 39, 2][n % 3] : m.key == 'mesa' || m.key == 'rockarch' ? faceC ?? ROCK[G] ?? { desert: 34, winter: 2 }[themeName] ?? 1 : m.key == 'rocks' ? rockC ?? { desert: 34, winter: 2 }[themeName] ?? 1 : m.key == 'iceberg' ? 2 : 1));
        if (one1 || few) have.set(m.key, placed.filter((p) => keysOf(p.name).includes(m.key) && inPart(m, p.x, p.z)).length);
        // What the woods bring by themselves needs none of these but a few in good places.
        let n = ['trees', 'pines', 'palms', 'house', 'village', 'castle', 'church', 'lighthouse', 'windmill', 'tower', 'obelisk', 'fence', 'lamp'].includes(m.key) ? have.get(m.key) ?? 0 : 0;
        const [a, b] = partOf(m)[0] > 0 || partOf(m)[1] < 1 ? partOf(m) : [0.03, 0.97],
          back = m.where == 'back';
        const old = [];
        // A few things he asked for stand where the drive sees them best, and not just anywhere.
        const best = [];
        if (m.asked && want <= 6 && !back) {
          const salt2 = salt + m.key.length * 131;
          for (let t = 0; t < 260; t++) {
            const p = S[Math.floor((a + (b - a) * chance(t, 3, salt2)) * (S.length - 1))],
              g = chance(t, 4, salt2) < 0.5 ? 1 : -1,
              q = gap + 1 + chance(t, 6, salt2) * 14,
              x = p.x + p.hz * g * q,
              z = p.z - p.hx * g * q;
            if (d.roadDist(x, z) < gap || !d.free(x, z)) continue;
            let seen = 0;
            for (let i = 0; i < S.length; i += 3) {
              const e = S[i],
                l = Math.hypot(x - e.x, z - e.z);
              if (l > 6 && l < 60 && ((x - e.x) * e.hx + (z - e.z) * e.hz) / l > 0.72 && d.sees(e, x, d.top(x, z, 1) + 3, z)) seen += 20 / (12 + l);
            }
            if (seen > 1) best.push([seen, x, z]);
          }
          best.sort((u, v) => v[0] - u[0]);
        }
        for (const [, x, z] of best) {
          if (n >= want) break;
          if (old.some(([u, v]) => Math.hypot(u - x, v - z) < (few ? 40 : 22)) || (summit && stays(x, z))) continue;
          const model = models[Math.floor(chance(Math.round(x), Math.round(z), salt + 13) * models.length)];
          placing = true;
          if (put(true, model, x, z, 'you asked for it', colourOf(x, z), false, true)) n++, old.push([x, z]);
          placing = false;
        }
        const tries = few ? 500 : 40 * want + 60;
        // (No room at all in that part of the drive: then in the others, and the box says so.)
        for (let t = 0, a1 = a, b1 = b; n < want && t < 2 * tries; t++) {
          if (t >= tries) {
            if (n || !few || (a <= 0.03 && b >= 0.97)) break;
            (a1 = 0.03), (b1 = 0.97);
          }
          const i = Math.floor((a1 + (b1 - a1) * ((t * 0.618034 + chance(t, want, salt)) % 1)) * (S.length - 1)),
            p = S[i],
            g = chance(i, t, salt + 11) < 0.5 ? 1 : -1,
            q = gap + (back ? 18 : 2) + chance(t, i, salt + 12) * (back ? 18 : 6 + Math.min(22, t / want / 3)),
            x = p.x + p.hz * g * q,
            z = p.z - p.hx * g * q;
          if (d.roadDist(x, z) < gap || old.some(([u, v]) => Math.hypot(u - x, v - z) < (few ? 50 : tight ? 2.5 : wood ? 4 : 8))) continue;
          const model = models[Math.floor(chance(t, i, salt + 13) * models.length)],
            c = colourOf(x, z);
          const free = d.free(x, z) && !(summit && stays(x, z));
          placing = true;
          if (free && put(true, model, x, z, m.asked ? 'you asked for it' : 'it belongs in this place', c, false, true)) n++, old.push([x, z]);
          placing = false;
        }
      }
    }

    // What hangs in the sky: ahead of the driver and to the side, well over land and road, where most of the drive sees it.
    const air = new Set(); // the parts that are meant to float
    function aloft(d, m, [[name], most]) {
      const { S } = d,
        dice = root.TM.autodeco.engine.rng((seed ^ (salt + name.length * 977)) >>> 0),
        s = sections.find((q) => q.keys.has(m.key)),
        [a, b] = s ? [s.from, s.to] : { start: [0, 0.3], middle: [0.3, 0.7], end: [0.7, 1] }[m.where] ?? [0, 0.95],
        single = m.asked && m.key != 'skysail' && !m.n && !!m.raw && !/s$|festival/.test(m.raw),
        want = m.n > 0 ? Math.min(12, m.n) : single ? 1 : Math.max(m.least ?? (name == 'airship' ? 1 : 2), Math.round(most * clamp(S.length / 200, 0.6, 2.5) * (m.size > 0 ? 1.6 : 1) * (m.soft ? 0.5 : 1))),
        old = [];
      for (let n = 0; n < want; n++) {
        const can = [];
        for (let t = 0; t < 60; t++) {
          const p = S[Math.floor((a + (b - a) * ((n + dice()) / want)) * (S.length - 1))],
            g = dice() < 0.5 ? 1 : -1,
            u = 24 + dice() * 34,
            v = 15 + dice() * 20,
            x = Math.round(p.x + p.hx * u + p.hz * g * v),
            z = Math.round(p.z + p.hz * u - p.hx * g * v),
            R = name == 'airship' ? 22 : 9;
          if (d.roadDist(x, z) < R + 5 || old.some(([i, j]) => Math.hypot(i - x, j - z) < 26)) continue;
          const y = Math.round(Math.max(d.top(x, z, R) + 6, p.y + (name == 'balloon' ? 5 : 13) + dice() * 9)),
            mid = y + (name == 'balloon' ? 12 : 4);
          let seen = 0;
          for (let i = 0; i < S.length; i += 3) {
            const q = S[i],
              l = Math.hypot(x - q.x, z - q.z);
            if (l > 12 && l < 100 && ((x - q.x) * q.hx + (z - q.z) * q.hz) / l > 0.75 && mid - q.y < 0.7 * l && mid > q.y - 0.3 * l && d.sees(q, x, mid, z)) seen += 40 / (20 + l);
          }
          can.push([seen, x, y, z]);
        }
        can.sort((i, j) => j[0] - i[0]);
        for (const [, x, y, z] of can.slice(0, 12)) {
          const sky = root.TM.autodecoSky,
            made = name == 'cloud' ? sky.cloud(dice, Math.floor(dice() * 3), d.stock) : sky[name](dice, d.stock),
            e = root.TM.autodeco.engine,
            t = Math.floor(dice() * 4),
            ps = e.move(made.map((p) => ({ ...e.turnPart(p, t), ...(m.colour != null && name != 'cloud' && { color: m.colour }) })), x, y, z);
          placing = true;
          const up = d.hang(ps, name, x, z, m.asked ? 'you asked for it' : 'it belongs in this place');
          placing = false;
          if (!up) continue;
          for (const p of ps) air.add(p);
          old.push([x, z]);
          break;
        }
      }
    }

    // How much of all the ground and rock round a part of the drive has that part's colours, whoever's land it is: 0 to 1.
    function shareOf(s, parts) {
      const from = Math.floor(s.drive[0] * line.length),
        to = Math.ceil(s.drive[1] * line.length),
        // (Rock of the same colour in two of the lands proves nothing.)
        others = new Set([...sections.filter((q) => q != s).flatMap((q) => [q.ground, q.rock]), ...(G ? [G] : [SEASON[themeName].ground, SEASON[themeName].rock])]),
        lands = new Set([s.ground, s.rock, ...others].filter((c) => c == s.ground || c != s.rock || !others.has(c))),
        near = new Map(); // squares of 8 tiles within sight of it
      for (let i = from; i < to; i += 3) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b < 18) {
        const k = (Math.floor(line[i].x / 8) + a) * 4096 + Math.floor(line[i].z / 8) + b;
        near.set(k, (near.get(k) ?? 0) + 1);
      }
      let all = 0,
        own = 0;
      for (const p of parts) {
        if (p.id > 999 || !lands.has(p.color)) continue;
        const v = near.get(Math.floor(p.x / 8) * 4096 + Math.floor(p.z / 8)) ?? 0; // (what is passed for longer counts for more)
        (all += v), (own += p.color == s.ground || p.color == s.rock || (s.fire && (p.color == 33 || p.color == 34)) ? v : 0);
      }
      return all ? own / all : 0;
    }

    // ---- the last look ----
    // Takes out of the finished parts what is refused and came in all the same. list: all parts. Gives those that stay.
    function last(list) {
      const keep = list.filter(okPart);
      // A frozen lake: where the water would be lies ice, plate for plate.
      if (wish.iced && !city) for (const p of keep) if (nameOf(p.id) == 'StadiumShallowWater' && !p.axis) p.id = icePlate(), p.color = 0;
      cleared.parts += list.length - keep.length;
      return keep;
    }
    // What the driver sees: rays from seats all along the drive, against the tiles of the finished map. Gives for each thing (the key
    // of its kind) from how much of the drive it fills a part of his view that he notices. of: a part -> the name of its thing.
    function sights(d) {
      if (!d.of || !line.length) return null;
      const e = root.TM.autodeco.engine,
        occ = new Map(),
        ids = new Map(),
        names = [],
        out = {};
      let y1 = 0;
      for (const p of d.parts) {
        const own = kindOf(p.id),
          name = summit && p.id < 1000 && p.y > summit.h * 0.4 && Math.hypot(p.x - summit.x, p.z - summit.z) < summit.R * 0.7 ? 'summit' : own?.includes('water') ? 'water' : own ? 'part ' + p.id : d.of(p) ?? '';
        if (!ids.has(name)) ids.set(name, names.push(name) - 1);
        for (const [x, y, z] of e.worldTiles(p)) occ.set(e.K(x, y, z), ids.get(name)), (y1 = Math.max(y1, y));
      }
      const keys = names.map((n) => (n == 'water' || n == 'summit' ? [n] : n.startsWith('part ') ? kindOf(+n.slice(5)) : n ? keysOf(n) : [])),
        seats = Math.min(56, line.length);
      for (let s = 0; s < seats; s++) {
        const p = line[Math.floor(((s + 0.5) / seats) * line.length)],
          got = new Map();
        for (let v = 0; v < 18; v++) for (let u = 0; u < 32; u++) {
          const side = ((u + 0.5) / 16 - 1) * 1.5,
            up = (1 - (v + 0.5) / 9) * 0.87,
            dx = p.hx - p.hz * side,
            dz = p.hz + p.hx * side;
          for (let a = 1.5; a < 110; a += a < 20 ? 0.7 : 1.3) {
            const y = p.y + 0.9 + up * a;
            if (y < 0 || (up > 0 && y > y1 + 1)) break;
            const k = e.K(Math.floor(p.x + dx * a), Math.floor(y), Math.floor(p.z + dz * a));
            if (d.road.has(k)) break;
            const t = occ.get(k);
            if (t === undefined) continue;
            for (const key of keys[t]) got.set(key, (got.get(key) ?? 0) + 1);
            break;
          }
        }
        // (A slim tower is noticed too.)
        for (const [k, v] of got) if (v >= 3 || (v > 0 && k != 'water' && k != 'summit')) out[k] = (out[k] ?? 0) + Math.min(1, v / 3) / seats;
      }
      return out;
    }
    // What really stands there. d: {parts, placed, top: height of the land's upper tenth beside the road, wet: columns of water, story}
    function report(d) {
      const n = new Map(),
        add = (k, v = 1) => n.set(k, (n.get(k) ?? 0) + v);
      for (const p of d.placed) for (const k of new Set(keysOf(p.name))) add(k);
      const inParts = new Map();
      for (const p of d.parts) for (const k of kindOf(p.id) ?? []) inParts.set(k, (inParts.get(k) ?? 0) + 1);
      for (const [k, v] of inParts) if (!(n.get(k) >= v)) n.set(k, v);
      // Water counts from a size that is seen: the lake that was asked for, water all along the drive for "everywhere".
      const W = d.water ?? { big: 0, seen: 0 },
        small = wish.water == 'lake' && must.find((m) => m.key == 'water')?.size < 0,
        wetEnough = ['most', 'sea'].includes(wish.water) ? W.big >= 50 : wish.water == 'lake' && !small ? W.big >= 24 && W.seen > 0.02 : musts.has('water') ? W.big >= 5 : W.big >= 16 && W.seen >= 0.05,
        // (A low road with an edge: the water lies all round and he sees little of it.)
        view = sights(d),
        hidden = W.seen < (wish.water == 'most' ? 0.5 : 0.08) || (view && !((view.water ?? 0) >= 0.08)),
        // One great thing he asked for that no place on the drive really shows.
        dim = (k) => !!view && !hiddenOk.has(k) && !(view[k] > 0.011);
      n.set('water', 0);
      if (cone) n.set('volcano', summit && d.parts.some((p) => p.color == 32 && p.y > summit.h * 0.55 && Math.hypot(p.x - summit.x, p.z - summit.z) < 12) ? 1 : 0);
      if (wetEnough) for (const k of ['water', ...(wish.water == 'canal' ? ['canal'] : []), ...(hasSea ? ['beach'] : []), ...(wish.water == 'most' ? ['island'] : [])]) add(k);
      const homes = d.placed.filter((p) => HOME.test(p.name)).length;
      n.set('castle', d.placed.filter((p) => /^(castle|keep|citadel)$/.test(p.name)).length);
      n.set('village', homes >= 3 ? 1 : 0), n.set('house', homes || (n.get('house') ?? 0));
      // The land, by what was measured on it: 1 where it is what was asked for.
      const top = d.top,
        of = (k) => d.tops?.[k] ?? top,
        lands = { mountains: of('mountains') >= 20, hills: of('hills') >= 9 && (of('hills') < 45 || form == 'mountains'), flat: of('flat') <= 8, cliffs: top >= 10, dunes: true };
      for (const k in lands) n.set(k, lands[k] ? 1 : 0);
      if (n.get('rocks') || n.get('cliffs')) n.set('rubble', 1);
      // Rock walls on both sides of the road are cliffs too.
      if (d.placed.some((p) => /^(canyon|gorge|cliffs)$/i.test(p.name))) (lands.cliffs = true), n.set('cliffs', Math.max(1, n.get('cliffs') ?? 0));
      if (G) n.set('ground', 1);
      let dyedAll = 0;
      if (whole) {
        const plant = (p) => (kindOf(p.id) ?? []).some((k) => SPECIES.includes(k) || k == 'bushes' || k == 'grass'),
          l = d.parts.filter((p) => !kindOf(p.id)?.includes('water') && !(spare == 'plants' && plant(p)));
        dyedAll = l.filter((p) => whole.includes(p.color)).length / (l.length || 1);
      }
      if (bow) n.set(toys ? 'toyblocks' : 'rainbow', d.parts.filter((p) => bow.includes(p.color) && p.id < 1000).length > 60 ? 1 : 0);
      // Lava, bright bushes and snow count where they are enough to be seen.
      const dyed = (re, colours) => d.parts.filter((p) => colours.includes(p.color) && re.test(nameOf(p.id))).length,
        soil = d.parts.filter((p) => p.id < 1000 && !p.w).length;
      const hot = sections.find((s) => s.fire || s.keys.has('lava')),
        glow = hot ? d.parts.filter((p) => p.id < 1000 && !p.w && sectionAt(p.x, p.z) == hot) : null;
      if (lava) n.set('lava', (glow ? glow.filter((p) => [33, 34].includes(p.color)).length > 0.05 * glow.length : dyed(/^/, [33, 34]) > 0.05 * soil) ? 1 : 0), n.set('fire', n.get('lava'));
      if (summit) n.set('mountains', d.parts.some((p) => p.y > summit.h * 0.7 && Math.hypot(p.x - summit.x, p.z - summit.z) < 12) ? 1 : 0), (lands.mountains = !!n.get('mountains')), wish.land == 'flat' && n.set('flat', 1); // (the plain it stands on)
      if (musts.has('snowcaps')) n.set('snowcaps', lands.mountains && white > 60 ? 1 : 0);
      if (flower) {
        const v = ['lollipops', 'cakes', 'rainbow'].includes(flower.key) ? 0 : dyed(/^SceneryBush/, gay);
        if (v > 9) n.set(flower.key, v);
      }
      if (sweet) n.set('lollipops', dyed(/^SceneryTree/, sweet) > 9 ? 1 : 0);
      const like = { ...{ colourhouses: 'house', whitehouses: 'house', woodhouses: 'house', stonehouses: 'house', palehouses: 'house', beachhuts: 'house', ruinhouse: 'house', terraces: 'hills', blossom: 'trees', maples: 'trees', species: 'trees', minaret: 'tower', barrier: 'fence', row: 'house' } };
      const built = [],
        notPlaced = [],
        said = new Set();
      let few = '';
      const info = root.TM.autodecoPlaces?.THINGS ?? {},
        able = root.TM.autodecoPlaces?.able,
        // What stands for a thing we have not: its key and how it is called, as the reader promises it.
        proxy = (k) => (!info[k] || able.has(k) || ['part', 'city'].includes(info[k].how) ? null : { near: info[k].near, say: info[k].nearSay }),
        painted = (k) => !(k in WALLS) || walls == WALLS[k],
        // Whether the colour it was promised in is on the map.
        inColour = (m) => !m.colour || !['cliffs', 'mesa', 'rocks', 'roofs', 'trees', 'flowers', 'balloons', 'crystals'].includes(m.key) || d.parts.filter((p) => p.color == m.colour).length > (['cliffs', 'mesa'].includes(m.key) ? 150 : 5),
        count = (k) => (k in heads ? heads[k] : n.get(k) || n.get(like[k]) || heads[proxy(k)?.near] || n.get(proxy(k)?.near) || 0),
        tint = leafC && (wish.reading ?? '').match(/\b(?:red|orange|yellow|purple|pink|white|blue|brown|black|golden) trees\b/i)?.[0].toLowerCase(),
        some = (k, v) => k == 'trees' && tint ? tint : v > 1 && caps.get(k) == v ? v + ' ' + several(labelOf(k)) : k == 'water' && wish.water == 'most' ? (hidden ? 'water all round (most of it hidden by the edge of the road)' : 'much water') : k == 'water' && hidden ? (wish.iced && d.parts.some((p) => nameOf(p.id) == 'IcePlatBase') ? 'frozen ' : wish.iced ? 'open, not frozen ' : '') + (hasSea ? 'sea' : lake ? 'lake' : wish.water == 'river' ? 'river' : 'water') + ' (hardly seen from the road)' : k == 'water' && wish.iced ? (d.parts.some((p) => nameOf(p.id) == 'IcePlatBase') ? 'a frozen ' + (lake ? 'lake' : ['river', 'sea'].includes(wish.water) ? wish.water : 'water') : 'water (not frozen: ice needs all blocks)') : k == 'water' && lake ? 'a lake' : k == 'water' && wish.water == 'river' ? 'a river' : great1(k) ? (v > 1 ? v + ' giant ' + several(single(labelOf(k))) : 'a giant ' + single(labelOf(k))) : k == 'mountains' && lone ? 'one mountain' : v > 1 && SINGLE.has(k) ? v + ' ' + several(labelOf(k)) : k in heads || proxy(k)?.near in heads ? ((q) => (v > 1 ? (v < 13 ? v + ' ' : '') + several(q) : 'one ' + single(q)))(labelOf(k in heads ? k : proxy(k).near)) : proxy(k)?.say ? proxy(k).say : !painted(k) ? (v > 1 && v < 13 ? v + ' ' : '') + labelOf('house') : k in lands || ['rainbow', 'snowcaps', 'toyblocks'].includes(k) ? labelOf(k) : (v > 1 && v < 13 && /s$/.test(labelOf(k)) && !SPECIES.includes(k) && !['fence', 'rocks', 'lamp', 'water', 'container', 'umbrellas', 'tyres', 'chimney', 'bamboo', 'flowers'].includes(k) ? v + ' ' : '') + (v == 1 ? single(labelOf(k)) : labelOf(k));
      // ("One giant tree": it is one of the greatest there are.)
      function great1(k) {
        const m = must.find((q) => q.key == k);
        return SPECIES.includes(k) && caps.has(k) && m?.size > 0 && d.placed.some((q) => GROWS[k].big.includes(q.name));
      }
      // How many trees for each step of the drive, or of that part of it that is to be a wood.
      const woodOf = (m) => {
        const s = sections.length > 1 || m.slot != null ? sections.find((q) => q.keys.has(m.key)) : null;
        return s ? d.placed.filter((p) => keysOf(p.name).some((k) => SPECIES.includes(k)) && sectionAt(p.x, p.z) == s).length / (line.length * Math.max(0.05, s.to - s.from)) : SPECIES.reduce((a, k) => a + (n.get(k) ?? 0), 0) / line.length;
      };
      for (const m of must) {
        if (said.has(m.key) || (m.key == 'flat' && form == 'hills') || ['roofs', 'walls', 'sky', 'ground'].includes(m.key)) continue;
        said.add(m.key);
        let v = inColour(m) ? count(m.key) : 0;
        // Several were promised and there is only one, a forest and there are only some trees.
        if (v && m.least && v < m.least) (v = 0), (few = ' (only ' + count(m.key) + ')');
        else if (m.asked && WOOD.test(m.raw ?? '') && m.key == 'trees' && !(m.size < 0) && woodOf(m) < 0.5) (v = 0), (few = ' (only single trees)');
        else if (v && ['whitehouses', 'colourhouses', 'woodhouses', 'stonehouses', 'house'].includes(m.key) && !(m.n > 0) && homes < 3 && !m.asked) (v = 0), (few = homes ? ' (only ' + homes + ')' : '');
        else few = '';
        const near = proxy(m.key)?.near,
          herd = near in heads ? near : null; // (one kind of animal stands for several: told once)
        const same = like[m.key] ?? herd ?? m.key;
        if (v && said.has('=' + same)) continue;
        said.add('=' + same);
        const p = proxy(m.key);
        const same2 = v && built.some((b) => single(b.label.replace(/^an? /, '')) == single(some(m.key, v).replace(/^an? /, '')));
        if (same2) continue; // (two keys that show as one thing)
        // (Where in the drive, when it stands somewhere else.)
        const at1 = v && (MAINS.includes(m.key) || SINGLE.has(m.key)) ? d.placed.filter((q) => keysOf(q.name).includes(m.key) && q.x != null) : [],
          [a1, b1] = at1.length && !at1.some((q) => inPart(m, q.x, q.z)) ? partOf(m) : [0, 1];
        if (v && ok([m.key])) built.push({ key: m.key, label: some(m.key, v) + (a1 <= 0 && b1 >= 1 ? '' : b1 >= 0.95 ? ' (no room for it near the finish)' : a1 <= 0.05 ? ' (no room for it at the start)' : ' (no room for it in that part of the drive)') + (m.key == 'volcano' || (m.key == 'mountains' && lone) ? (view && !(view.summit >= 0.06) ? ' (hardly seen from the road)' : '') : m.asked && dim(p?.near ?? same) ? ' (hardly seen from the road)' : ''), n: v });
        // Fewer than he said.
        if (v && m.asked && m.n > v && !m.max && !(m.key in lands) && !['village', 'water'].includes(m.key)) notPlaced.push({ key: m.key, label: m.n + ' ' + several(labelOf(m.key)) + ' (only ' + v + ')', asked: true, why: 'no room' });
        // (What was promised in its place and is not there is told by that name.)
        else if (!v && !m.soft && !m.hint) notPlaced.push({ key: m.key, ...(herd || Object.hasOwn(root.TM.autodecoBuilds?.BEASTS ?? {}, near ?? m.key) ? { near: near ?? m.key } : {}), label: (p?.near && m.shown ? p.say : m.label || labelOf(m.key)) + (m.key == 'water' && W.big > 5 ? (wish.water == 'most' ? ' everywhere' : ' in view of the road') : few), asked: m.asked, why: refuse.has(m.key) ? 'refused' : m.can || READY[m.key] || (p?.near && m.shown) ? 'no room' : 'not built' });
      }
      // "Everything red", as far as it is.
      if (whole) {
        const name = 'everything ' + whole.map((c) => COLOURS[c]).join(' and ');
        if (spare && dyedAll > 0.2) built.unshift({ key: 'ground', label: whole.map((c) => COLOURS[c]).join(' and ') + ' ' + ['ground', 'plants', 'houses'].filter((k) => k != spare).join(' and '), n: 1 });
        else if (dyedAll > 0.6) built.unshift({ key: 'ground', label: name + ' (' + Math.round(dyedAll * 100) + '% of the map)', n: 1 });
        else notPlaced.push({ key: 'ground', label: name, asked: true, why: 'not built' });
      }
      for (let i = notPlaced.length; i--; ) if (notPlaced.slice(0, i).some((q) => q.near && q.near == notPlaced[i].near)) notPlaced.splice(i, 1); // (one stand-in for several is missing once)
      // The land the place is known by, when nobody asked for it by name, and the parts of the drive.
      if (form in lands && !lands[form] && !least && !must.some((m) => m.key == form) && !sections.length) notPlaced.push({ key: form, label: labelOf(form), asked: false, why: 'no room' });
      // The words the place was told with, and the ruins.
      const rubble = n.get('ruins') ?? 0;
      n.set('ruins', broken || (fallen ? 1 : rubble));
      const text = feasts.length ? null : wish.promise,
        lost = (text?.keys ?? []).filter((k) => (n.has(k) || k in lands || BUILT.includes(k)) && !count(k));
      if (lost.length && lost.length == text.keys.length && !notPlaced.some((m) => lost.includes(m.key))) notPlaced.push({ key: lost[0], label: text.text, asked: false, why: 'no room' });
      if (ruins && !fallen) fallen = ['temple', 'aqueduct'].find((k) => n.get(k)) ?? null;
      // A holiday is told by what stands for it.
      if (feasts.length) {
        const own = d.placed.map((p) => (/^Santa/.test(p.name) ? p.name : p.name[0].toLowerCase() + p.name.slice(1))).filter((t, i, l) => t != Fe.NAMED.string && Fe.keysOf(t) && l.indexOf(t) == i),
          great = own.filter((t) => Object.values(Fe.NAMED).includes(t) || /^(gate with a heart|great tree with lights)$/.test(t)),
          wants = (t) => Fe.keysOf(t).some((k) => feasts.some((q) => q.ask.keys.has(k)));
        own.sort((a, b) => wants(b) - wants(a));
        // What he asked for and no piece of the scene stands for: there was no room.
        for (const m of (wish.must ?? []).filter((m) => m.asked && hasOwn(m.key))) {
          said.add(m.key);
          const at = d.placed.filter((p) => (Fe.keysOf(p.name) ?? keysOf(p.name)).includes(m.key) && p.x != null);
          if (!at.length && !d.parts.some((p) => kindOf(p.id)?.includes(m.key))) notPlaced.push({ key: m.key, label: m.label || labelOf(m.key), asked: true, why: 'no room' });
          else if (at.length && !at.some((p) => inPart(m, p.x, p.z))) notPlaced.push({ key: m.key, label: (m.label || labelOf(m.key)) + ' at that part of the drive (it stands elsewhere)', asked: true, why: 'no room' });
          else if (at.length && !at.some((p) => Fe.keysOf(p.name))) built.push({ key: m.key, label: m.label || labelOf(m.key), n: 1 });
        }
        built.unshift(...[...great, ...own.filter((t) => !great.includes(t)).slice(0, Math.max(3, own.filter((t) => !great.includes(t) && wants(t)).length))].map((t) => ({ key: Fe.keysOf(t)[0] ?? 'feast', label: t, n: 1 })));
        for (let i = built.length; i--; ) if (built.findIndex((b) => b.label == built[i].label) < i) built.splice(i, 1);
        for (const t of own) for (const k of Fe.keysOf(t)) said.add(k);
        for (let i = built.length; i--; ) if (i >= great.length + 3 && ['tower', 'temple', 'pagoda', 'xmastree', 'graves', 'lights'].includes(built[i].key) && !asked.some((m) => m.key == built[i].key)) built.splice(i, 1);
      }
      const same = built.find((b) => b.key == fallen);
      if (same) same.label = 'a ruined ' + labelOf(fallen);
      else if (ruins && fallen) built.push({ key: 'ruins', label: 'a ruined ' + labelOf(fallen), n: 1 }), said.add(fallen);
      if (ruins && broken && !built.some((b) => b.key == 'ruinhouse')) built.push({ key: 'ruins', label: broken > 1 ? broken + ' ruined houses' : 'one ruined house', n: broken });
      else if (ruins && !fallen && !broken && rubble) built.some((b) => b.key == 'ruins') || built.push({ key: 'ruins', label: 'ruins', n: rubble });
      else if (ruins && !fallen && !broken && !notPlaced.some((m) => /ruin/.test(m.label))) notPlaced.push({ key: 'ruins', label: 'ruins', asked: true, why: 'no room' });
      for (const s of sections) s.share = shareOf(s, d.parts);
      for (const s of sections) if (s.share < 0.5 && s.name) notPlaced.push({ key: 'sections', label: s.name + ' at the ' + (s.drive[0] < 0.2 ? 'start' : s.drive[1] > 0.8 ? 'end' : 'middle'), asked: true, why: 'no room' });
      const told = new Set([...(feasts.length ? ['tower', 'temple', 'pagoda', 'house', 'obelisk', 'barn', 'castle', 'church'] : []), fallen, ...built.map((b) => like[b.key] ?? proxy(b.key)?.near ?? b.key)]);
      if (told.has('village')) told.add('house');
      if (told.has('canal')) told.add('water');
      // Animals by their names.
      const beasts = [...new Set(d.placed.map((p) => p.name))].filter((k) => Object.hasOwn(root.TM.autodecoBuilds?.BEASTS ?? {}, k));
      if (told.has('animals') || told.has('dinosaurs') || beasts.some((b) => told.has(b))) told.add('animals').add('dinosaurs');
      const more = ['castle', 'pyramid', 'pagoda', 'temple', 'lighthouse', 'church', 'windmill', 'tower', 'village', 'house', ...(told.has('animals') ? [] : beasts.slice(0, 2)), 'water', 'trees', 'pines', 'palms', 'cacti', 'rocks'];
      for (const k of more) {
        if (built.length >= 6) break;
        const v = n.get(k) ?? 0;
        if (told.has(k) || (k == 'house' && told.has('village')) || !v || !ok([k]) || (k == 'water' && hidden) || (SPECIES.includes(k) && v < 12) || (k == 'castle' && !d.placed.some((p) => /^(castle|keep|citadel)$/.test(p.name)))) continue;
        told.add(k), built.push({ key: k, label: some(k, v), n: v });
      }
      const refused = {};
      for (const k of no) if (kindNames.has(k)) refused[k] = Math.max(k == 'village' ? 0 : 0, ...[inParts.get(k) ?? 0, d.placed.filter((p) => keysOf(p.name).includes(k)).length]);
      return {
        // (What was kept away on purpose is said with it.)
        built, builtText: [...built.map((b) => b.label), ...((wish.reading ?? '').match(/\bno [^,.;:]+/gi) ?? []).map((t) => t.toLowerCase().trim())].join(', '), notPlaced, refused, cleared: cleared.parts,
        noRoom: notPlaced.filter((m) => m.why == 'no room').map((m) => m.label).join(', '),
        land: { asked: form, top, ok: form ? form == 'low' || !(form in lands) || lands[form] : true },
        kinds: Object.fromEntries(n), view,
        ...(sections.length ? { sections: sections.map((s) => ({ from: +s.from.toFixed(2), to: +s.to.toFixed(2), name: s.name, theme: s.theme, built: s.share >= 0.5, share: +s.share.toFixed(2), ...(s.share >= 0.5 ? {} : { why: 'the road runs through other land there' }) })) } : {}),
      };
    }
    // The same for a city (tm_autodeco_city.js), whose streets are houses, shops and rows all in one.
    function cityReport(d) {
      const n = new Map();
      for (const p of d.placed) for (const k of new Set([p.name, ...keysOf(p.name)])) n.set(k, (n.get(k) ?? 0) + 1);
      for (const p of d.parts) for (const k of kindOf(p.id) ?? []) if (!n.has(k)) n.set(k, 1);
      if (d.towers > 4) n.set('skyscraper', d.towers);
      if (n.get('house') > 5) for (const k of ['shops', 'midrise', 'row', 'palehouses', 'colourhouses', 'street', 'narrow', 'village', 'whitehouses', 'terraces']) n.set(k, n.get('house'));
      if (n.get('water')) n.set('canal', n.get('water'));
      const built = [],
        notPlaced = [];
      for (const m of must) {
        if (n.get(m.key) && ok([m.key]) && (m.can || m.key != 'narrow')) built.push({ key: m.key, label: labelOf(m.key), n: n.get(m.key) });
        else if (!m.soft && !m.hint && !['signs', 'neon'].includes(m.key) && (!m.can || refuse.has(m.key))) notPlaced.push({ key: m.key, label: m.label || labelOf(m.key), asked: m.asked, why: refuse.has(m.key) ? 'refused' : 'not built' }); // (what found no room: the reader's own tell knows a city's things better)
      }
      const refused = {};
      for (const k of no) if (kindNames.has(k)) refused[k] = Math.max(d.parts.filter((p) => kindOf(p.id)?.includes(k)).length, d.placed.filter((p) => keysOf(p.name).includes(k)).length);
      return { built, builtText: built.slice(0, 6).map((b) => b.label).join(', '), notPlaced, refused, cleared: cleared.parts };
    }
    // What the map is called: the parts in their order, else the place that was named.
    function title(name, told) {
      const l = [...new Set(sections.filter((s) => s.share >= 0.5 && s.name).map((s) => s.name))],
        nice = (t) => t[0].toUpperCase() + t.slice(1).toLowerCase();
      if (l.length > 1) return nice(l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
      // A name that speaks of a thing is only true with that thing on the map.
      if (cone && told.kinds.volcano && !sections.length && asked.includes(cone)) return 'The volcano';
      if (only && ruins && !asked.length) return 'Ruins';
      if (burns) return 'Burning land';
      if (/, your way$/.test(name) && (wish.title || whole)) name = whole ? nice(whole.map((c) => COLOURS[c]).join(' and ') + ' land') : nice(wish.title);
      const lacks = NEEDS.find(([re]) => re.test(name));
      if (!(only && asked.length) && !wish.bareLand && !(least && !asked.length) && !(lacks && !lacks[1].some((k) => told.kinds[k])) && !(/^castle/i.test(name) && !told.kinds.castle)) return name;
      if (wish.bareLand || (least && !asked.length)) return wish.bareLand ? { meadow: 'Grass land', autumn: 'Grass land', winter: 'Snow field', desert: 'Open sand' }[themeName] : 'Open land';
      const first = told.built.filter((b) => asked.some((m) => m.key == b.key));
      return first.length ? nice(first.slice(0, 2).map((b) => b.label.split(' (')[0]).filter((t, i, l) => !i || !l[0].includes(t)).join(' and ')) : { meadow: 'Green valley', autumn: 'Autumn woods', winter: 'Snowy land', desert: 'Desert land' }[themeName];
    }
    const high = sections.some((s) => s.land == 'mountains');
    const nothing = () => none && !stony;
    // The one great mountain is not cut where the land has to end nearer to the road.
    const stays = (x, z) => !!summit && Math.hypot(x - summit.x, z - summit.z) < summit.R;
    // ---- ruins ----
    // "Abandoned", "ruins": the houses have lost their roofs and the upper part of their walls, more and more to one side.
    let broken = 0;
    let fallen = null; // the castle, church or tower that is one
    const falls = (name) => {
      const great = /^(castle|church|tower|manor|inn)$/.exec(name)?.[1];
      if (!ruins || !(great || keysOf(name).some((k) => HOMES.includes(k))) || /street|city in|roofs on/i.test(name)) return false;
      if (great) fallen = !fallen || great == 'castle' ? great : fallen;
      else broken++;
      return true;
    };
    function wreck(ps, tiles) {
      let y0 = Infinity,
        y1 = -Infinity,
        x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const p of ps) for (const [x, y, z] of tiles(p)) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)), (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
      const h = y1 - y0 + 1,
        turn = chance(x0, y0, salt + 51) < 0.5,
        far = (x, z) => (x1 - x0 > z1 - z0 ? (x - x0) / (x1 - x0) : (z - z0) / Math.max(1, z1 - z0)),
        top = (x, z) => y0 + Math.max(3, h * (0.1 + 0.55 * (turn ? far(x, z) : 1 - far(x, z)) + 0.25 * chance(Math.floor(x / 3), Math.floor(z / 3), salt + 53)));
      const left = ps.filter((p) => tiles(p).every(([x, y, z]) => y < top(x, z))),
        at = new Map(); // tile -> the parts in it
      for (const p of left) for (const t of tiles(p)) at.set(t.join(), [...(at.get(t.join()) ?? []), p]);
      // Only what still hangs together with the ground stays.
      const firm = new Set(left.filter((p) => tiles(p).some((t) => t[1] < y0 + 2)));
      for (const p of firm) for (const [x, y, z] of tiles(p)) for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) for (const q of at.get([x + a, y + b, z + c].join()) ?? []) firm.add(q);
      const stay = left.filter((p) => firm.has(p));
      return stay.length < 4 ? ps : stay;
    }
    const lakeside = !city && ['lake', 'most', 'river', 'sea', 'canal', 'pond'].includes(wish.water) && must.some((m) => (m.key == 'water' || m.key == 'canal') && m.asked) && !['cliffs', 'canyon', 'mountains', 'tunnel', 'cave'].some((k) => musts.has(k));
    // The volcano is black but for its fire, once the land's own colours are settled.
    const darken = (out, rock) => {
      if (cone && summit) for (const p of out) if (p.id < 1000 && p.color == rock && coneAt(p.x, p.z) > 0) p.color = 32;
    };
    return { goal: (f) => (finish = f), said, cityFeast, partyText, air, along: along1, coneAt, darken, pools, pooled: () => pooled, cone: !!cone, peek: () => summit, lakeside, sails: !city && ['sea', 'most', 'lake'].includes(wish.water) && must.some((m) => m.key == 'boat' || m.key == 'ship' || (m.key == 'water' && !m.soft)), enter, falls, wreck, met, stays, insist, formAt, grand, road, wish, no, refuse, only, form: high ? 'mountains' : form, peak: high ? 60 : peak, mix: () => mix, hard: no, okName, okKey, okPart, pass, swap, story, orders, theme, tones, heights, sea, lay, colour, sections, works, place, last, report, cityReport, title, nothing, cleared, keysOf, ground: G, MAINS };
  }
  // The holidays a wish means and the part of the drive for each: [{feast, from, to}].
  function feastsOf(wish) {
    const Fe = root.TM.autodecoFeast;
    if (!Fe) return [];
    const all = feasts0(wish);
    for (const q of all) q.ask = Fe.asks(q, (wish.must ?? []).filter((m) => m.asked && (m.slot == null || all.length < 2 || (m.slot >= q.from - 0.01 && m.slot <= q.to + 0.01))), wish.no ?? new Set());
    return all;
  }
  function feasts0(wish) {
    const l = (wish.sections ?? []).filter((s) => s.feast).map((s) => ({ feast: s.feast, from: s.from, to: s.to })).sort((a, b) => a.from - b.from);
    // ("Christmas and then New Year with fireworks at the end": what no part of the drive has of its own is the whole's.)
    if (l.length && wish.feast) {
      const gaps = [];
      let at = 0;
      for (const q of [...l, { from: 1, to: 1 }]) { if (q.from - at > 0.15) gaps.push({ feast: wish.feast, from: at, to: q.from }); at = Math.max(at, q.to); }
      if (l.every((q) => q.feast.key != wish.feast.key)) l.push(...gaps), l.sort((a, b) => a.from - b.from);
    }
    if (l.length || !wish.feast) return l;
    return [{ feast: wish.feast, from: 0, to: 1 }];
  }
  // What the names of the stories promise.
  const NEEDS = [
    [/castle|keep\b|fortress/i, ['castle']], [/harbour|port\b|ships?\b/i, ['pier', 'boat', 'ship']], [/lighthouse/i, ['lighthouse']], [/tower|beacon/i, ['tower']], [/bones|skeleton/i, ['animals']], [/village|town/i, ['village']], [/windmill|mill\b/i, ['windmill']], [/pyramid|lost city/i, ['pyramid', 'temple']],
    [/dinosaur/i, ['dinosaurs']], [/savanna|plains/i, ['animals']], [/giant tree/i, ['trees', 'pines']], [/pagoda|maples|temple/i, ['pagoda', 'temple']], [/chapel|church|monastery/i, ['church']], [/farm/i, ['barn', 'crops', 'village']], [/oasis|lake/i, ['water']],
  ];
  const nameOf = (() => {
    const list = new Map();
    return (id) => {
      if (!list.size) for (const p of root.TM_DATA.parts) list.set(p.i, p.n);
      return list.get(id) ?? '';
    };
  })();
  const icePlate = () => root.TM_DATA.parts.find((p) => p.n == 'IcePlatBase').i;
  const COLOURS = { 1: 'grey', 2: 'white', 3: 'beige', 32: 'black', 33: 'red', 34: 'orange', 35: 'yellow', 36: 'green', 37: 'teal', 38: 'blue', 39: 'purple', 40: 'brown' };
  const several = (w) => (/(s|sheep|deer|rex)$/.test(w) ? w : /(ch|sh|x)$/.test(w) ? w + 'es' : w + 's');
  const single = (w) => (/^(water|dunes|grass)$|us$|ops$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'));
  const kindNames = new Set([...SPECIES, ...BUILT, 'built', 'bridge', 'water', 'waterfall', 'boat', 'ship', 'pier', 'animals', 'dinosaurs', 'rocks', 'lamp', 'lights', 'fence', 'barrier', 'flags', 'signs', 'bushes', 'grass', 'obelisk', 'statue', 'well', 'crops', 'tunnel', 'aqueduct', 'torii', ...DINOS]);

  // The old towns a place name means are made by the city's builder too, when nothing else was asked for with them.
  function cityOf(wish) {
    if (!wish) return null;
    const own = wish.city ?? null;
    return own ?? (['venice', 'amsterdam'].includes(wish.style) && wish.place == wish.style && !wish.sections?.length && root.TM.autodecoCity?.STYLES[wish.style] && !(wish.must ?? []).some((m) => m.asked && !m.can) ? wish.style : null);
  }
  // From here on these can be asked for: the reader looks here before it says that something is not possible.
  for (const k of ['groundColour', 'sections', 'deadtrees', 'mesa', 'rockarch', 'iceberg', 'crystals', 'stonering', 'graves', 'xmastree', 'presents', 'candy', 'snowman', 'igloo', 'balloons', 'fireworks', 'lights', 'clocktower', 'watertower', 'silo', 'mast', 'turbine', 'stadium', 'hotair', 'airship', 'skysail', 'volcano', 'snowcaps', 'rainbow', 'flags', 'hay', 'toyblocks', 'pier']) root.TM.autodecoPlaces?.able.add(k);
  root.TM.autodecoRules = { make, cityOf, keysOf, kindOf };
})();

// ==== holidays =======================================================================================================
// Christmas, New Year, Halloween and the others: each one designed scene. One big thing at the end of the drive with its door or
// its face on the road's own middle, another one where the script looks at a landmark, one great gate, a few light strings over the
// road, and three to five groups that belong together, each in one place. Three colours for what is built and one that shines.
// tm_autodeco_places.js reads which holiday is meant (wish.feast, or sections[].feast for a part of the drive); make() above asks here.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis,
    Stage = root.TM.autodecoStage,
    F = root.TM.autodecoFacade,
    B = root.TM.autodecoBuilds;
  if (!Stage || !F || !B) return;
  const { abs, min, max, floor, ceil, round, hypot, sin, cos, PI } = Math,
    [GREY, WHITE, CREAM, BLACK, RED, ORANGE, GOLD, GREEN, TEAL, NAVY, PURPLE, BROWN] = [1, 2, 3, 32, 33, 34, 35, 36, 37, 38, 39, 40];

  // wall, roof, trim: the building. a, b: cloth, balls, pennants. foot: its stone. leaf: what is green in it.
  const COLOURS = {
    christmas: { wall: CREAM, roof: RED, trim: BROWN, a: RED, b: WHITE, foot: GREY, leaf: GREEN },
    santa: { wall: BROWN, roof: RED, trim: WHITE, a: RED, b: WHITE, foot: GREY, leaf: GREEN },
    gentle: { wall: CREAM, roof: PURPLE, trim: BROWN, a: ORANGE, b: PURPLE, foot: GREY, leaf: GOLD },
    candy: { wall: ORANGE, roof: BROWN, trim: WHITE, a: RED, b: WHITE, foot: WHITE, leaf: GREEN },
    newyear: { wall: NAVY, roof: BLACK, trim: GOLD, a: NAVY, b: GOLD, foot: GREY, leaf: GOLD },
    lunar: { wall: RED, roof: BLACK, trim: GOLD, a: RED, b: GOLD, foot: GREY, leaf: GOLD },
    halloween: { wall: BLACK, roof: PURPLE, trim: ORANGE, a: ORANGE, b: PURPLE, foot: GREY, leaf: ORANGE },
    dead: { wall: CREAM, roof: RED, trim: PURPLE, a: ORANGE, b: PURPLE, foot: CREAM, leaf: ORANGE },
    easter: { wall: WHITE, roof: GOLD, trim: TEAL, a: GOLD, b: PURPLE, foot: WHITE, leaf: GREEN },
    birthday: { wall: WHITE, roof: PURPLE, trim: RED, a: RED, b: GOLD, foot: GREY, leaf: TEAL },
    carnival: { wall: PURPLE, roof: PURPLE, trim: GOLD, a: PURPLE, b: GOLD, foot: GREY, leaf: GREEN },
    valentine: { wall: WHITE, roof: RED, trim: PURPLE, a: RED, b: WHITE, foot: WHITE, leaf: PURPLE },
    hanukkah: { wall: WHITE, roof: NAVY, trim: GOLD, a: NAVY, b: WHITE, foot: GREY, leaf: GOLD },
    diwali: { wall: CREAM, roof: ORANGE, trim: PURPLE, a: ORANGE, b: PURPLE, foot: CREAM, leaf: GOLD },
    ramadan: { wall: WHITE, roof: TEAL, trim: GOLD, a: TEAL, b: GOLD, foot: CREAM, leaf: GOLD },
    harvest: { wall: RED, roof: BROWN, trim: WHITE, a: ORANGE, b: GOLD, foot: GREY, leaf: ORANGE },
    stpatrick: { wall: WHITE, roof: GREEN, trim: BROWN, a: GREEN, b: GOLD, foot: GREY, leaf: GREEN },
    national: { wall: WHITE, roof: NAVY, trim: GREY, a: RED, b: WHITE, foot: GREY, leaf: NAVY },
  };
  // end: what the drive ends at, the bigger first; mid: the landmark on the way. gate: the one great gate; string: what hangs over
  // the road elsewhere. groups: in the order of their worth. small: what stands singly by the road.
  const SCENES = {
    christmas: { end: 'tree', mid: 'santa', gate: 'canes', groups: ['market', 'sleigh', 'snowmen', 'presents', 'market'] },
    'christmas market': { end: 'tree', mid: 'lodge', gate: 'canes', groups: ['market', 'presents', 'market', 'snowmen', 'market'] },
    'christmas santa': { end: 'santa', mid: 'tree', gate: 'canes', groups: ['sleigh', 'workshops', 'presents', 'snowmen', 'workshops'] },
    'christmas candy': { end: 'gingerbread', mid: 'tree', gate: 'canes', groups: ['canes', 'huts', 'presents', 'canes', 'huts'] },
    newyear: { end: 'clock', mid: 'tree', gate: 'year', groups: ['rockets', 'lampsquare', 'balloons', 'lampsquare'], fireworks: 5 },
    lunar: { end: 'pagoda', mid: 'temple', gate: 'paifang', groups: ['lanterns', 'drums', 'lanterns', 'rockets', 'lanterns'], fireworks: 3 },
    halloween: { end: 'manor', mid: 'pumpkin', gate: 'pumpkins', groups: ['graveyard', 'patch', 'graveyard', 'patch', 'deadtrees'] },
    'halloween gentle': { end: 'pumpkin', mid: 'hall', gate: 'pumpkins', groups: ['patch', 'hay', 'patch', 'lampsquare', 'patch'] },
    dead: { end: 'altar', mid: 'altar', gate: 'bow', groups: ['graveyard', 'marigolds', 'marigolds', 'candles'] },
    easter: { end: 'egg', mid: 'egg', gate: 'bow', groups: ['nest', 'flowerbeds', 'nest', 'flowerbeds', 'nest'] },
    birthday: { end: 'cake', mid: 'cake', gate: 'balloons', groups: ['balloons', 'presents', 'balloons', 'presents'], fireworks: 0 },
    'birthday party': { end: 'cake', mid: 'tent', gate: 'balloons', groups: ['balloons', 'presents', 'balloons', 'lampsquare'], fireworks: 3 },
    carnival: { end: 'tent', mid: 'tent', gate: 'balloons', groups: ['balloons', 'banners', 'balloons', 'banners'], fireworks: 2 },
    valentine: { end: 'heart', mid: 'heart', gate: 'heart', groups: ['roses', 'balloons', 'roses', 'roses'] },
    hanukkah: { end: 'menorah', mid: 'hall', gate: 'pylons', groups: ['candles', 'presents', 'candles', 'candles'] },
    diwali: { end: 'temple', mid: 'temple', gate: 'bow', groups: ['candles', 'marigolds', 'candles', 'rockets'], fireworks: 4 },
    ramadan: { end: 'crescent', mid: 'temple', gate: 'bow', groups: ['lanterns', 'candles', 'lanterns', 'candles'], fireworks: 0 },
    harvest: { end: 'barn', mid: 'pumpkin', gate: 'harvest', groups: ['patch', 'hay', 'patch', 'hay', 'patch'] },
    stpatrick: { end: 'shamrock', mid: 'hall', gate: 'rainbow', groups: ['clover', 'banners', 'clover', 'gold'] },
    national: { end: 'hall', mid: 'monument', gate: 'pylons', groups: ['banners', 'rockets', 'banners', 'lampsquare'], fireworks: 5 },
  };
  // What each piece is called on the map: its words also say which refusals take it away.
  const NAMED = {
    castle: 'castle', church: 'church', tower: 'tower', lighthouse: 'lighthouse', windmill: 'windmill',
    tree: 'great Christmas tree', santa: "Santa's house", lodge: 'lodge', gingerbread: 'gingerbread house', clock: 'clock tower at midnight', pagoda: 'pagoda in red and gold', manor: 'haunted house', altar: 'altar with candles', pumpkin: 'giant pumpkin', egg: 'giant painted egg', cake: 'birthday cake', tent: 'striped tent',
    heart: 'great heart', menorah: 'candlestick with nine lights', hall: 'town hall', temple: 'temple with lamps', crescent: 'hall with a crescent', barn: 'harvest barn', shamrock: 'great shamrock', monument: 'monument',
    canes: 'gate of candy canes', year: 'gate of the new year', paifang: 'red gate', pumpkins: 'gate with pumpkins', bow: 'arch over the road', balloons: 'balloon arch', pylons: 'gate with flags', harvest: 'gate of beams and hay', rainbow: 'rainbow over the road', string: 'pennants over the road',
  };
  const GROUPED = {
    market: ['market stalls', 'market'], sleigh: ["Santa's sleigh with his team", 'sleigh'], snowmen: ['snowmen', 'snowman'], presents: ['heap of presents', 'presents'], huts: ['gingerbread houses', 'candy'], workshops: ['workshops', 'house village'], lithouses: ['houses with strings of lights', 'house lights village roofs'], rabbit: ['Easter rabbit', 'rabbit'], canes: ['row of candy canes', 'candy'], rockets: ['fireworks', 'fireworks'], lampsquare: ['lamps round a square', 'lights'],
    balloons: ['balloons', 'balloons'], lanterns: ['row of lanterns', 'lanterns'], drums: ['drums', 'flags'], graveyard: ['graveyard', 'graves'], patch: ['pumpkin patch', 'pumpkins'], deadtrees: ['bare trees', 'deadtrees'], marigolds: ['bed of marigolds', 'flowers'], candles: ['steps with candles', 'lights candles'], nest: ['nest of painted eggs', 'eggs'],
    flowerbeds: ['bed of spring flowers', 'flowers'], banners: ['row of banners', 'flags'], roses: ['bed of roses round a heart', 'flowers hearts'], hay: ['stack of hay', 'hay'], clover: ['bed of clover', 'flowers'], gold: ['pot of gold', 'gold'],
  };

  // ---- shapes ----
  // Round things by the sculptor, made once: a shape is {box, d(x, y, z)}, whose col is the colour itself.
  // What each of them is, in the keys of the reader: refused is what has one of these; the report counts them.
  const KEYS = {
    castle: 'castle built', church: 'church built', tower: 'tower built', lighthouse: 'lighthouse built', windmill: 'windmill built',
    tree: 'xmastree', santa: 'house built sleigh', lodge: 'house built', gingerbread: 'house built candy', clock: 'clocktower tower built', pagoda: 'pagoda built', manor: 'house built', altar: 'built', egg: 'eggs', cake: 'cakes', tent: 'camp built', heart: 'hearts', menorah: 'lights', hall: 'house built', temple: 'temple built',
    crescent: 'temple built', barn: 'barn built', shamrock: 'clover', monument: 'obelisk built', pumpkin: 'pumpkins',
    'over canes': 'candy gate', 'over year': 'gate built', 'over paifang': 'gate built', 'over pumpkins': 'pumpkins gate built', 'over bow': 'gate', 'over balloons': 'balloons gate', 'over pylons': 'flags gate built', 'over harvest': 'gate built', 'over heart': 'gate', 'over rainbow': 'rainbow rainbowarch', 'over string': 'flags',
  };
  const words = (t) => t.split(' ').filter(Boolean);
  // The name on the map -> its keys.
  const called = new Map();
  function keysOf(name) {
    if (!called.size) {
      for (const n in NAMED) if (!['castle', 'church', 'tower', 'lighthouse', 'windmill'].includes(n)) called.set(NAMED[n], words(KEYS[n] ?? KEYS['over ' + n])); // (a castle is a castle: that name has its keys)
      called.set(NAMED.heart, ['hearts']), called.set('gate with a heart', ['gate']), called.set('great tree with lights', ['xmastree']);
      for (const n in GROUPED) called.set(GROUPED[n][0], words(GROUPED[n][1]));
    }
    return called.get(name) ?? called.get((name ?? '').slice(0, 1).toLowerCase() + (name ?? '').slice(1));
  }
  // What a player can ask for by name -> the piece of a holiday's scene that it is, whatever the holiday.
  const ASK = {
    big: { castle: 'castle', church: 'church', tower: 'tower', lighthouse: 'lighthouse', windmill: 'windmill', pagoda: 'pagoda', temple: 'temple', barn: 'barn', obelisk: 'monument', clocktower: 'clock', cakes: 'cake', hearts: 'heart', camp: 'tent', eggs: 'egg', pumpkins: 'pumpkin', xmastree: 'tree' },
    groups: { market: 'market', sleigh: 'sleigh', snowman: 'snowmen', presents: 'presents', candy: 'canes', fireworks: 'rockets', lights: 'lampsquare', balloons: 'balloons', lanterns: 'lanterns', graves: 'graveyard', pumpkins: 'patch', eggs: 'nest', flags: 'banners', hay: 'hay', hearts: 'roses', gold: 'gold', candles: 'candles', rabbit: 'rabbit' },
    over: { rainbowarch: 'rainbow' },
  };
  // (Flowers are the ones of the holiday.)
  const bloomOf = (feast) => (typeof feast == 'object' && feast ? sceneOf(feast).groups.find((g) => words(GROUPED[g][1]).includes('flowers')) : null) ?? null;
  const gives = (feast, k) => !!feast && ((k == 'flowers' && !!bloomOf(feast)) || k in ASK.groups || k in ASK.over || k in ASK.big);
  const PARTS = { start: [0, 0.34], middle: [0.3, 0.7], end: [0.62, 1] };
  // -> {end, mid, gate, groups, keys: what is settled by that, tints: key -> colours, parts: piece -> the part of the drive it is wanted at}
  function asks(q, list, no) {
    const scene = sceneOf(q.feast),
      out = { end: null, mid: null, gate: null, groups: [], keys: new Set(), tints: {}, parts: {} };
    for (const m of list) {
      const k = m.key;
      if (m.tints?.length) out.tints[k] = m.tints;
      const big = ASK.big[k],
        group = k == 'flowers' ? bloomOf(q.feast) : ASK.groups[k],
        at = m.where && PARTS[m.where],
        great = big && (!group || m.big == 'big' || m.n == 1);
      if (great && (big == scene.end || big == scene.mid) && m.where != 'end') (k != 'xmastree' || m.big == 'big') && out.keys.add(k);
      else if (great && !(k == 'xmastree' && !(m.big == 'big' || m.where))) {
        if (!out.end && (m.where == 'end' || (!m.where && !group && k != 'xmastree'))) out.end = big;
        else if (!out.mid) (out.mid = big), at && (out.parts['big ' + big] = at);
        out.keys.add(k);
      } else if (great) continue;
      if (group && !(great && !scene.groups.includes(group) && !group.includes('patch'))) {
        for (let i = 0; i < (m.size > 0 && m.big != 'big' && !['sleigh', 'gold', 'rabbit'].includes(group) ? 3 : 1); i++) out.groups.push(group);
        out.keys.add(k), at && (out.parts[group] = at);
      }
      if (ASK.over[k]) (out.gate = ASK.over[k]), out.keys.add(k), at && (out.parts[out.gate] = at);
    }
    // Lights on the houses: houses of ours that have them, no others.
    if (q.feast.lit && !no.has('house')) out.groups.unshift('lithouses', 'lithouses', 'lithouses'), ['house', 'lights', 'village', 'roofs'].forEach((k) => out.keys.add(k)), (out.groups = out.groups.filter((g) => g != 'lampsquare'));
    return out;
  }
  const shapes = new Map();
  function shape(k, key, x, y, z, model, o = {}) {
    if (!shapes.has(key)) shapes.set(key, B.sculpt({ col: 0, ...model() }, { out: 0.45, least: 4, skin: 1.2, ...o }).parts.map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, rot: p.rot, axis: p.axis, color: p.color })));
    for (const p of shapes.get(key)) k.parts.push({ ...p, x: p.x + x, y: p.y + y, z: p.z + z });
  }
  const span = (o, h) => [[-ceil(o) - 1, ceil(o) + 1], [0, ceil(h) + 1], [-ceil(o) - 1, ceil(o) + 1]];
  // A cone of so many sides, its foot at y.
  function cone(k, x, y, z, w, h, c, sides = 8, top = 0) {
    shape(k, ['cone', w, h, c, sides, top].join(), x, y, z, () => {
      const o = w / 2, t = hypot(o - top, h),
        N = Array.from({ length: sides }, (_, i) => [cos((i * 2 * PI) / sides), sin((i * 2 * PI) / sides)]);
      return { box: span(o, h), d(a, b, e) { this.col = c; let v = max(-b - 0.01, b - h); for (const [n, q] of N) v = max(v, ((a * n + e * q - o) * h + b * (o - top)) / t); return v; } };
    });
  }
  // The small round things are plain blocks: a cross in the middle, narrower over and under it. list: its colours from the foot up.
  function bulb(k, x, y, z, w, h, list) {
    if (w < 6) return ball(k, x, y, z, list[list.length >> 1]);
    const o = w / 2, i = o - 1, of = (v) => list[min(list.length - 1, floor((v / h) * list.length))];
    const cross = (a, b, c) => { k.box(x - o, a, z - i, x + o, b, z + i, c), k.box(x - i, a, z - o, x + i, b, z + o, c); };
    k.box(x - i, y, z - i, x + i, y + 1, z + i, of(0)), k.box(x - i, y + h - 1, z - i, x + i, y + h, z + i, of(h - 1));
    let a = 1;
    for (let v = 1; v <= h - 1; v++) if (v == h - 1 || of(v) != of(a)) cross(y + a, y + v, of(a)), (a = v);
  }
  // An egg or a ball standing on y: colours in bands from its foot up.
  function egg(k, x, y, z, w, h, list, wave = 0) {
    if (w <= 8) return bulb(k, x, y, z, w & ~1, h, list);
    shape(k, ['egg', w, h, list, wave].join(), x, y, z, () => ({
      box: span(w / 2, h),
      d(a, b, e) {
        const t = b / h, r = hypot(a, e), o = (w / 2) * (1 + 0.14 * (0.5 - t));
        this.col = list[max(0, min(list.length - 1, floor(t * list.length + (wave ? 0.45 * (round(((Math.atan2(e, a) / PI) * wave)) & 1) - 0.2 : 0))))];
        return (hypot(r / o, (b - h / 2) / (h / 2)) - 1) * min(o, h / 2) * 0.9;
      },
    }), w > 10 ? {} : { least: 2.5 });
  }
  // A small ball four wide: a cross of three plates of blocks.
  function ball(k, x, y, z, c) { k.box(x - 2, y, z - 1, x + 2, y + 4, z + 1, c), k.box(x - 1, y, z - 2, x + 1, y + 4, z + 2, c); }
  // Something bright set into a wall, a tile proud of it, with a frame: u, v, w, h on the side S.
  function pane(S, u, v, w, h, c, frame) {
    S.box(u, v, -3, u + w, v + h, 1, c);
    if (frame) S.boardV(u - 1, v, h, frame), S.boardV(u + w, v, h, frame), S.boardH(u - 1, v + h, max(4, w + 2), frame);
  }
  // A pumpkin: broad and low, its ribs standing out, with a stalk; lit: a face in yellow to the front (1) or the back (-1).
  function pumpkin(k, x, y, z, w0, lit = 0) {
    const w = max(6, w0 & ~1), h = max(4, round(w * 0.7)), o = w / 2, i = o - 1;
    k.box(x - i, y, z - i, x + i, y + h, z + i, ORANGE);
    k.box(x - o, y + 1, z - i, x + o, y + h - 1, z + i, ORANGE), k.box(x - i, y + 1, z - o, x + i, y + h - 1, z + o, ORANGE);
    if (w >= 8) for (const s of [1, -1]) for (const u of [-2, 2]) (lit && s == lit) || k.beam(1, 2, x + s * o, y + 1, z + u - (u > 0 ? 0 : 1), max(4, h - 2), BROWN), k.beam(1, 0, x + u - (u > 0 ? 0 : 1), y + 1, z + s * o, max(4, h - 2), BROWN);
    if (lit) {
      const S = k.side(2, lit, x + lit * o, z, y), at = lit > 0 ? x + o : x - o - 1;
      // Two eyes, and a mouth where there is room for one.
      if (w >= 8) for (const u of [-4, 0]) S.tip(u, h - 4, GOLD, 1);
      if (w >= 12) k.beam(2, 1, at, y + 2, z - 4, 8, GOLD), k.beam(2, 1, at, y + 1, z - 3, 6, GOLD);
    }
    k.beam(1, 0, x, y + h - 1, z, 4, GREEN);
  }
  // A flat figure that looks along x: inside(u, v) is negative within it (u across, v up), deep tiles thick, a little rounder than a board.
  function figure(k, key, x, y, z, [w, h], deep, d2, colour) {
    shape(k, [key, w, h, deep, colour(0, h / 2)].join(), x, y, z, () => ({
      box: [[-ceil(deep / 2) - 1, ceil(deep / 2) + 1], [0, h + 1], [-ceil(w / 2) - 1, ceil(w / 2) + 1]],
      d(a, b, e) { this.col = colour(e, b); const f = d2(e, b); return max(abs(a) - deep / 2, f, -b - 0.01); },
    }));
  }
  const heart2 = (w, h) => (u, v) => {
    // Two circles and a point.
    const s = w / 2, x = abs(u) / s, y = v / h, o = 0.52;
    const lobe = hypot((x - 0.48) * s, (y - 0.7) * h * 0.95) - o * s,
      cone0 = (x - y * 1.3 - 0.02) * s * 0.6;
    return y < 0.62 ? max(cone0, (x - 1) * s) : min(lobe, max((x - 0.5) * s, (y - 0.86) * h));
  };
  // Plain things of the solid: a box round (x, z), dx along the way it looks, dz across.
  const slab = (m, x, z, dx, dz, y0, y1, c) => m.box(round(x - dx / 2), y0, round(z - dz / 2), round(x + dx / 2), y1, round(z + dz / 2), c);
  // Wide steps all round, n of them, each a tile high.
  const plinth = (m, dx, dz, n, c, c2 = c, x = 0) => { for (let i = 0; i < n; i++) slab(m, x, 0, dx - 2 * i, dz - 2 * i, i, i + 1, i % 2 ? c2 : c); return n; };
  // A pointed star twelve tiles wide and high, its foot at y; small: a gem four wide.
  function star(k, x, y, z, c, s = 4) {
    const put = (name, dims, has, lacks, u, v) => k.put(B.solid(name, dims, has, lacks), x - 2, v, u, c);
    if (s < 4) {
      for (let i = 0; i < 4; i++) for (const up of [0, 1]) k.put(B.solid('QuarterBlock', [1, 2, 4], [[0, 1 - up, 0], [0, 1 - up, 1]], [[0, up, 0], [0, up, 1]]), x - 2 + i, y + 2 * up, z - 2, c);
      return;
    }
    k.box(x - 2, y + 4, z - 2, x + 2, y + 8, z + 2, c);
    for (const e of [0, 1]) for (const f of [0, 1]) {
      put('BlockSlopedUp', [4, 4, 2], [[0, 1 - f, 1 - e], [0, 1 - f, e], [0, f, 1 - e]], [[0, f, e]], z - 2 + 2 * e, y + (f ? 8 : 0));
      put('BlockSlopedUp', [4, 2, 4], [[0, 1 - e, 1 - f], [0, e, 1 - f], [0, 1 - e, f]], [[0, e, f]], z + (f ? 2 : -6), y + 4 + 2 * e);
    }
  }
  // Figures of a clock's or a year's kind: bars of one tile on the front at x, lit in c.
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function digits(k, x, y, z, text, c) {
    // Each is 5 wide and 9 high, 2 between them; seen from the front the text runs from its left to its right (towards -z).
    const n = text.length, all = 5 * n + 2 * (n - 1);
    [...text].forEach((ch, i) => {
      const z0 = z + all / 2 - 5 - i * 7;
      for (const s of SEG[ch] ?? '') {
        if (s == 'a') k.beam(2, 1, x, y + 8, z0, 5, c);
        if (s == 'g') k.beam(2, 1, x, y + 4, z0, 5, c);
        if (s == 'd') k.beam(2, 1, x, y, z0, 5, c);
        if (s == 'b') k.beam(1, 2, x, y + 4, z0, 5, c);
        if (s == 'c') k.beam(1, 2, x, y, z0, 5, c);
        if (s == 'f') k.beam(1, 2, x, y + 4, z0 + 4, 5, c);
        if (s == 'e') k.beam(1, 2, x, y, z0 + 4, 5, c);
      }
    });
  }
  // A flame on a candle.
  const flame = (k, x, y, z, c = GOLD) => star(k, x, y, z, c, 3),
    candle = (k, x, y, z, h = 4) => { k.rod(1, x, y, z, h, 2), flame(k, x, y + h - 1, z); };
  // What the kit dresses a house with.
  const dressed = (C, stock, family, more = {}) => {
    const L = F.dress({ stock }, [C.wall, C.gable ?? C.wall, C.foot, C.roof, C.trim, C.course ?? C.trim, GREY, C.trim, C.trim, C.glass ?? GOLD, C.trim, C.bar ?? BROWN, C.door ?? C.a, C.leaf, GREY, C.foot], family);
    return Object.assign(L, more);
  };
  // Windows w wide spread evenly and about the middle of a wall U wide.
  const evenly = (U, v, type, w, pitch, edge = 4, not = 0) => {
    const n = max(0, floor((U - 2 * edge - w) / pitch) + 1),
      out = [];
    for (let i = 0; i < n; i++) {
      const u = round(U / 2 - w / 2 + (i - (n - 1) / 2) * pitch);
      if (abs(u + w / 2 - U / 2) >= not) out.push({ type, u, v });
    }
    return out;
  };

  // ---- the big things ----
  // t: { k, m, f, C, L, size, year, bans }: the front looks along +x, the road's middle is z = 0.
  const BIG = {
    // Five skirts of a fir with a bright hem and balls on them, a star on its top, on a round of steps.
    tree({ k, m, C, size, bans, f }) {
      const w = [18, 24, 30][size], n = 3 + size + (size > 0), step = w / (n + 0.6);
      let y = plinth(m, w * 0.7 + 4 & ~1, w * 0.7 + 4 & ~1, 2, C.foot);
      slab(m, 0, 0, 6, 6, y, y + 5, BROWN);
      y += 3;
      for (let i = 0; i < n; i++) {
        const v = round((w - i * step) / 2) * 2, h = round(v * 0.42 + 4), c = C.fir ?? GREEN;
        cone(k, 0, y, 0, v, h, c, 8, max(1, v / 2 - h * 0.75));
        // The hem and its balls.
        const o = v / 2;
        if (v >= 12) k.disc(0, 0, v + 2, y - 1, C.b);
        const many = v >= 20 ? 8 : 4;
        if (v >= 12) for (let j = 0; j < many; j++) { const a = ((j + (many < 8 ? 0.5 * (i & 1) : 0)) / many) * 2 * PI; ball(k, round(cos(a) * o), y - 5, round(sin(a) * o), [C.a, GOLD][(i + j) % 2]); }
        y += round(h * 0.62);
      }
      star(k, 0, y + 2, 0, GOLD, size ? 4 : 3);
      if (!bans.has('presents')) for (const [x, z, id] of [[w * 0.36, 5, 5688], [w * 0.36, -5, 5688], [w * 0.36 + 2, 8, 5689], [w * 0.36 + 2, -8, 5689]]) k.prop(id, round(x), 1, z, 0);
      return 'tree';
    },
    // A long lodge under a steep red roof, its gable to the road, a tower with a cap behind the ridge.
    santa(t) { return lodge(t, true); },
    lodge(t) { return lodge(t, false); },
    gingerbread(t) { return lodge(t, true, true); },
    // The clock tower of the square: five to twelve is over, both hands stand upright.
    clock({ k, m, C, size, year }) {
      const w = [10, 14, 16][size], H = [30, 36, 42][size], o = w / 2;
      const y0 = plinth(m, w + 10, 36, 2, C.foot, WHITE);
      slab(m, 0, 0, w + 4, 30, y0, y0 + 21, C.wall), slab(m, 0, 0, w + 6, 32, y0 + 21, y0 + 22, C.trim);
      slab(m, 0, 0, w, w, y0, H, C.wall);
            slab(m, 0, 0, w + 2, w + 2, H, H + 1, C.trim);
      const T = H + 1, D = max(12, w), c = T + D / 2;
      slab(m, 0, 0, w + 2, w + 2, T, T + D, C.wall), slab(m, 0, 0, w + 4, w + 4, T + D, T + D + 1, C.trim);
      // Four faces with a gold rim.
      for (const [l, s] of [[2, 1], [2, -1], [0, 1], [0, -1]]) {
        const S = k.side(l, s, s * (o + 1), 0, 0);
        for (const [R, p, col] of [[D / 2, 1, C.trim], [D / 2 - 1, 2, WHITE]]) for (let u = -R; u < R; u += 4) for (let v = -R; v < R; v += 4) {
          const a = min(u, R - 4), b = min(v, R - 4), e = a == -R ? 1 : a == R - 4 ? 0 : null, g = b == -R ? 1 : b == R - 4 ? 0 : null;
          e != null && g != null ? S.arc(a, c + b, col, e, g, p) : S.plate(a, c + b, col, p);
        }
        for (const e of [-1, 0]) S.boardV(e, c - 1, D / 2 - 1, BLACK, 2);
        for (const e of [-2, 1]) S.boardV(e, c - 1, 4, BLACK, 2);
      }
      cone(k, 0, T + D + 1, 0, w + 6, round(w * 1.3), C.roof, 4);
      k.rod(1, 0, T + D + round(w * 1.3) - 1, 0, 5, 40), egg(k, 0, T + D + round(w * 1.3) + 1, 0, 5, 5, [C.trim]);
      // The year over the door, and the door with a lit window either side.
      const p = (w + 4) / 2, S = k.side(2, 1, p, 0, y0);
      digits(k, p, y0 + 11, 0, String(year), C.trim);
      pane(S, -2, 0, 4, 8, BLACK, C.trim);
      for (const u of [-10, 7]) pane(S, u, 2, 3, 5, GOLD, C.trim);
      return 'clock';
    },
    // A crooked black house: two steep gables, a thin tower with a pointed hat, lit windows.
    manor({ k, m, C, L, size, f }) {
      const w = [20, 24, 28][size], d = [14, 16, 18][size], V = [11, 13, 15][size], o = w / 2;
      plinth(m, d + 6, w + 6, 1, C.foot);
      const door = { type: 'double', u: o - 2, v: 0 };
      k.body({ x0: -d / 2, z0: -o, x1: d / 2, z1: o, V, y0: 1, front: [door, ...evenly(w, 1, 'main', 2, 6, 4, 5), ...evenly(w, 7, 'side', 2, 6, 4)], back: evenly(w, 6, 'side', 2, 6), left: evenly(d, 6, 'side', 2, 6), right: evenly(d, 6, 'side', 2, 6) }, L);
      k.gable(2, [-d / 2 - 2, d / 2 + 2], [-o - 1, o + 1], V + 1, L);
      // The gable over the door.
      k.gable(0, [-6, 6], [0, d / 2 + 2], V + 2, L, { ends: ['open', 'gable'] });
      slab(m, d / 2 - 1, 0, 4, 10, V + 1, V + 3, C.wall);
      for (const s of [1, -1]) {
        const z = s * (o - 1), tw = 8, H = V + (s > 0 ? 17 : 11);
        slab(m, d / 2 - 2, z, tw, tw, 1, H, C.wall), slab(m, d / 2 - 2, z, tw + 2, tw + 2, H, H + 1, C.trim);
        cone(k, d / 2 - 2, H + 1, z, tw + 4, round(tw * (s > 0 ? 2 : 1.6)), C.roof, 8);
        const S = k.side(2, 1, d / 2 + 2, 0, 0);
        for (const y of [H - 7, 8]) pane(S, z - 1, y, 2, 4, GOLD, C.trim);
      }
      for (const s of [1, -1]) if (!f.stock) k.prop(5297, d / 2 + 6, 0, s * 8, s > 0 ? 0 : 2, BLACK);
      for (const s of [1, -1]) pumpkin(k, d / 2 + 5, 0, s * 4 + s, 6, true);
      return 'manor';
    },
    // The egg stands in a nest of green, two small ones beside it.
    egg({ k, m, C, size }) {
      const w = [14, 18, 22][size], h = round(w * 1.3);
      m.fill(-w, 0, -w, w, 3, w, (x, y, z) => hypot(x, z) < w * 0.72 - y * 1.2 && C.leaf);
      egg(k, 0, 2, 0, w, h, [C.b, C.b, WHITE, C.a, C.a, C.trim, WHITE, C.b, C.b]);
      for (const s of [1, -1]) egg(k, 3, 0, s * (w / 2 + 6), 7, 10, s > 0 ? [C.a, WHITE, C.a] : [C.trim, WHITE, C.trim]);
      return 'egg';
    },
    // One pumpkin as big as a house; for Halloween with a face of light.
    pumpkin({ k, m, C, size, key }) {
      const R = [9, 11, 13][size], H = round(R * 1.35), X = round(R * 0.8), lit = key == 'halloween';
      m.fill(-R, 0, -R, R, H, R, (x, y, z) => {
        const a = Math.atan2(z, x), v = (y - H / 2) / (H / 2 + 1);
        return x < X && hypot(x, z) < R * Math.sqrt(max(0, 1 - Math.pow(abs(v), 2.6))) && (hypot(x, z) > R * 0.7 && abs(sin(a * 4)) < 0.24 ? BROWN : ORANGE);
      });
      slab(m, 0, 0, 4, 4, H, H + 5, GREEN);
      if (lit) {
        const S = k.side(2, 1, X, 0, 0), e = floor(H * 0.55);
        for (const u of [-6, 2]) S.tip(u, e, GOLD, 1), S.tip(u, e - 4, GOLD, 1, true);
        k.box(X, 2, -6, X + 1, 6, 6, GOLD);
      }
      return 'pumpkin';
    },
    // Three tiers with a rim of cream, candles on the top one.
    cake({ k, m, C, size }) {
      const w = [20, 26, 32][size], y0 = plinth(m, w + 4, w + 4, 1, C.foot);
      let y = y0;
      const tiers = [[w, 9, C.wall, C.a], [w - 8, 8, C.a, C.wall], [w - 16, 7, C.wall, C.roof]];
      for (const [v, h, c, rim] of tiers) {
        m.fill(-v, y, -v, v, y + h, v, (a, b, e) => { const r = max(abs(a), abs(e), (abs(a) + abs(e)) * 0.72); return r < v / 2 && (b > y + h - 2 || b < y + 1 ? rim : c); });
        y += h;
      }
      const n = size > 1 ? 3 : 2;
      for (let i = 0; i < n; i++) { const z = round((i - (n - 1) / 2) * (w - 16 - 4) / (n - 1)); candle(k, 0, y, z, 6); }
      return 'cake';
    },
    // A round tent in stripes with a pointed roof.
    tent({ k, m, C, size, f }) {
      const w = [20, 26, 32][size], H = [8, 9, 11][size];
      m.fill(-w, 0, -w, w, H, w, (a, b, e) => { const r = max(abs(a), abs(e), (abs(a) + abs(e)) * 0.72); if (r >= w / 2) return 0; if (a > w / 2 - 3 && abs(e) < 3 && b < 7) return 0; const u = abs(a) > abs(e) ? e : a; return floor((u + 2 + 400) / 4) % 2 ? C.a : C.b; });
      slab(m, 0, 0, w - 4, 10, 0, 7, BLACK);
      shape(k, ['tentroof', w, C.a, C.b].join(), 0, H, 0, () => ({ box: span(w / 2 + 2, w * 0.62), d(a, b, e) { const an = ((Math.atan2(e, a) / PI) * 8 + 32.5) | 0, r = max(abs(a), abs(e), (abs(a) + abs(e)) * 0.72); this.col = an % 2 ? C.a : C.b; return max(-b - 0.01, (r - (w / 2 + 2)) * 0.72 + b * 0.62); } }));
      const T = H + round((w / 2 + 2) * 1.16);
      k.rod(1, 0, T - 3, 0, 8, 40), k.beam(2, 1, 0, T + 3, 0, 5, C.leaf), k.beam(2, 1, 0, T + 2, 0, 4, C.leaf);
      return 'tent';
    },
    // A heart as high as a house on white steps.
    heart({ k, m, C, size }) {
      const w = [18, 24, 28][size], h = round(w * 0.9), y = plinth(m, 14, w * 0.7 & ~1, 3, C.foot, WHITE);
      slab(m, 0, 0, 6, 8, y, y + 3, WHITE);
      figure(k, 'heart', 0, y + 2, 0, [w, h], 5, heart2(w, h), () => C.a);
      for (const s of [1, -1]) figure(k, 'heart', 4, 0, s * (w / 2 + 3), [8, 8], 3, heart2(8, 8), () => C.leaf);
      return 'heart';
    },
    // A straight stem with four arms either side and nine lights, the middle one higher.
    menorah({ k, m, C, size }) {
      const a = size ? 5 : 4, H = size ? 26 : 20, y = plinth(m, 14, 26, 4, C.foot, WHITE), c = C.trim;
      slab(m, 0, 0, 4, 2, y, H + 3, c), slab(m, 0, 0, 6, 8, y, y + 2, c), slab(m, 0, 0, 6, 6, y + 2, y + 3, c);
      for (let i = 1; i <= 4; i++) {
        const u = a * i, v = H - 3 - i * (size ? 4 : 3);
        for (const s of [1, -1]) {
          const z0 = s > 0 ? 0 : -u - 1, z1 = s > 0 ? u + 1 : 0;
          m.box(-2, v, z0, 2, v + 2, z1, c), slab(m, 0, s * u, 4, 2, v, H, c);
        }
      }
      for (let i = -4; i <= 4; i++) { const z = i * a, v = i ? H : H + 3; slab(m, 0, z, 4, 4, v, v + 1, c); candle(k, 0, v + 1, z, 5); }
      return 'menorah';
    },
    // A white hall with columns, a gable and a dome; long banners in the colours of the day.
    hall({ k, m, C, size, f }) {
      const w = [24, 30, 38][size], d = [14, 16, 18][size], V = 12, y = plinth(m, d + 10, w + 6, 3, C.foot, WHITE), o = w / 2, x = d / 2;
      slab(m, 0, 0, d, w, y, y + V, C.wall), slab(m, 0, 0, d + 6, w + 2, y + V, y + V + 2, C.wall), slab(m, 0, 0, d + 8, w + 4, y + V + 2, y + V + 3, C.trim);
      const S = k.side(2, 1, x, 0, y);
      pane(S, -2, 0, 4, 8, BLACK, GOLD);
      const n = floor((o - 5) / 6);
      for (let i = 0; i <= n; i++) for (const s of [1, -1]) {
        const z = s * (5 + i * 6);
        k.box(x, y, z - 1, x + 4, y + V, z + 1, C.wall);
        if (i < n) { const z0 = z + s * 3 - 1; k.beam(1, 2, x + 3, y + 4, z0, V - 4, [C.a, C.b == C.wall ? C.leaf : C.b][i % 2]), k.beam(1, 2, x + 3, y + 4, z0 + 1, V - 4, [C.a, C.b == C.wall ? C.leaf : C.b][i % 2]); }
      }
      // The gable over the columns, and the dome on its drum behind it.
      const T = y + V + 3;
      for (let i = 0; i < 5; i++) if (o - i * 3 > 5) slab(m, x - 1, 0, 6, w + 2 - i * 6, T + i, T + i + 1, C.wall);
      const dw = [12, 14, 18][size];
      slab(m, -2, 0, dw + 2, dw + 2, T, T + 5, C.wall), slab(m, -2, 0, dw + 4, dw + 4, T + 5, T + 6, C.trim);
      shape(k, ['dome', dw, C.roof].join(), -2, T + 6, 0, () => ({ box: span(dw / 2, dw * 0.6), d(a, b, e) { this.col = C.roof; return max(-b - 0.01, hypot(a, b / 1.1, e) - dw / 2); } }));
      k.rod(1, -2, T + 5 + round(dw * 0.55), 0, 9, 40);
      k.beam(2, 1, -2, T + 12 + round(dw * 0.55), 0, 5, C.a), k.beam(2, 1, -2, T + 11 + round(dw * 0.55), 0, 5, C.b), k.beam(2, 1, -2, T + 10 + round(dw * 0.55), 0, 5, C.leaf);
      return 'hall';
    },
    // A pillar with a gold ball on wide steps, banners round its foot.
    monument({ k, m, C, size }) {
      const H = [22, 30, 36][size], y = plinth(m, 22, 22, 3, C.foot, WHITE);
      slab(m, 0, 0, 10, 10, y, y + 5, WHITE), slab(m, 0, 0, 12, 12, y + 5, y + 6, C.a), slab(m, 0, 0, 6, 6, y + 6, H, WHITE), slab(m, 0, 0, 8, 8, H, H + 1, C.a), slab(m, 0, 0, 4, 4, H + 1, H + 3, C.leaf);
      star(k, 0, H + 3, 0, GOLD, 4);
      for (const [x, z] of [[8, 8], [8, -8], [-8, 8], [-8, -8]]) { k.box(x - 2, y - 2, z - 1, x + 2, y + 10, z, x > 0 == z > 0 ? C.a : C.leaf); }
      return 'monument';
    },
    // Terraces with a lamp on every step, a small temple with a dome on the highest.
    temple({ k, m, C, size, f }) {
      const w = [24, 32, 38][size], d = w - 4, n = 3;
      for (let i = 0; i < n; i++) {
        slab(m, 0, 0, d - i * 6, w - i * 6, i * 2, i * 2 + 2, i % 2 ? WHITE : C.wall);
        const x = (d - i * 6) / 2 - 1, y = i * 2 + 2;
        for (let z = 7; z < (w - i * 6) / 2 - 2; z += 6) for (const s of [1, -1]) lampOn(k, x - 1, y, s * z, C);
      }
      m.box(d / 2 - 2 - n * 3, 0, -3, d / 2 + 4, 2, 3, WHITE), m.box(d / 2 - 2 - n * 3, 2, -3, d / 2 + 1, 4, 3, WHITE), m.box(d / 2 - 2 - n * 3, 4, -3, d / 2 - 2, 6, 3, WHITE);
      const v = w - 18, y = 2 * n, V = 10, o = v / 2;
      slab(m, 0, 0, v, v, y, y + V, C.wall), slab(m, 0, 0, v + 2, v + 2, y + V, y + V + 1, C.trim), slab(m, 0, 0, v - 2, v - 2, y + V + 1, y + V + 4, C.wall), slab(m, 0, 0, v, v, y + V + 4, y + V + 5, C.trim);
      for (const [l, s] of [[2, 1], [2, -1], [0, 1], [0, -1]]) { const S = k.side(l, s, s * o, 0, y); pane(S, -2, 0, 4, 7, l == 2 && s > 0 ? BLACK : GOLD, C.trim); }
      const T = y + V + 5, dw = v;
      shape(k, ['onion', dw, C.roof].join(), 0, T, 0, () => ({ box: span(dw / 2 + 1, dw), d(a, b, e) { this.col = C.roof; const q = b / dw, r = q < 0.3 ? dw * (0.46 + 0.16 * sin((q / 0.3) * PI * 0.5)) * 0.82 : dw * 0.51 * Math.pow(max(0, 1 - (q - 0.3) / 0.7), 0.62); return max(-b - 0.01, b - dw, (hypot(a, e) - r) * 0.8); } }));
      k.rod(1, 0, T + dw - 2, 0, 6, 40), egg(k, 0, T + dw + 1, 0, 4, 4, [GOLD]);
      for (const x of [1, -1]) for (const z of [1, -1]) { slab(m, x * (o + 4), z * (o + 4), 4, 4, y - 2, y + V - 1, C.wall), slab(m, x * (o + 4), z * (o + 4), 6, 6, y + V - 1, y + V, C.trim), cone(k, x * (o + 4), y + V, z * (o + 4), 6, 6, C.roof, 8); }
      return 'temple';
    },
    // The same hall for the end of the fast: a gold crescent on its tower.
    crescent({ k, m, C, size }) {
      const w = [22, 28, 34][size], y = plinth(m, 22, w + 6, 2, C.foot, WHITE), V = 11, o = w / 2, R = [7, 9, 10][size];
      slab(m, 0, 0, 14, w, y, y + V, C.wall), slab(m, 0, 0, 16, w + 2, y + V, y + V + 1, C.trim);
      const S = k.side(2, 1, 7, 0, y);
      pane(S, -3, 0, 6, 8, BLACK, C.roof);
      for (let z = 8; z < o - 2; z += 5) for (const s of [1, -1]) pane(S, s * z - 1, 3, 2, 5, GOLD, C.trim);
      slab(m, 0, 0, 12, 12, y + V + 1, y + V + 6, C.wall), slab(m, 0, 0, 14, 14, y + V + 6, y + V + 7, C.roof);
      const T = y + V + 7;
      slab(m, 0, 0, 4, 4, T, T + 3, C.trim);
      figure(k, 'crescent', 0, T + 2, 0, [2 * R, 2 * R], 3, (u, v) => max(hypot(u, v - R) - R, R * 0.82 - hypot(u + R * 0.42, v - R)), () => GOLD);
      for (const s of [1, -1]) { const z = s * (o + 1), H = y + V + 14; slab(m, 0, z, 6, 6, y, H, C.wall), slab(m, 0, z, 8, 8, H - 5, H - 4, C.trim), slab(m, 0, z, 8, 8, H, H + 1, C.trim), cone(k, 0, H + 1, z, 8, 9, C.roof, 8); }
      return 'crescent';
    },
    // Its floor of candles and flowers in steps up to an arch of marigolds.
    altar({ k, m, C, size }) {
      const w = [20, 26, 32][size], n = 5;
      for (let i = 0; i < n; i++) {
        slab(m, -i, 0, 22 - i * 2, w - i * 2, i * 2, i * 2 + 2, i % 2 ? C.b : C.wall);
        for (let z = 3; z < w / 2 - i - 2; z += 6) for (const s of [1, -1]) lampOn(k, 11 - i * 2 - 2, i * 2 + 2, s * z, C);
      }
      const y = 2 * n, R = w / 2 - 4;
      figure(k, 'bow', -6, y - 1, 0, [2 * R, R + 8], 5, (u, v) => { const r = v < 8 ? abs(u) : hypot(u, v - 8); return max(r - R, R - 4.4 - r); }, (u, v) => (floor(Math.atan2(v - 8, u) * 5 + 40) % 2 && v > 8 ? GOLD : C.a));
      slab(m, -6, 0, 6, R, y, y + 5, WHITE), slab(m, -6, 0, 8, R + 2, y + 5, y + 6, C.roof);
      star(k, -6, y + 7, 0, C.b, 3);
      return 'altar';
    },
    // The red barn with white boards, pumpkins and hay before its door.
    barn({ k, m, C, L, size }) {
      const w = [18, 22, 26][size], d = [22, 26, 30][size], V = 11, o = w / 2, x = d / 2;
      k.body({ x0: -x, z0: -o, x1: x, z1: o, V, front: [{ type: 'barn', u: o - 3, v: 0 }, ...evenly(w, 2, 'side', 2, 14, 2, 7)], back: evenly(w, 4, 'side', 2, 6), left: evenly(d, 4, 'side', 2, 7), right: evenly(d, 4, 'side', 2, 7) }, L);
      const top = k.gable(0, [-o - 2, o + 2], [-x - 1, x + 1], V, L, { ends: ['light', 'light'] });
      // The silo beside it, and what was brought in.
      const z = -o - 7;
      m.fill(-6, 0, z - 6, 6, V + 9, z + 6, (a, b, e) => max(abs(a), abs(e - z), (abs(a) + abs(e - z)) * 0.72) < 5 && (floor(b) % 6 == 5 ? WHITE : GREY));
      cone(k, 0, V + 9, z, 12, 6, C.roof, 8);
      for (const s of [1, -1]) pumpkin(k, x + 5, 0, s * 7, 8), pumpkin(k, x + 9, 0, s * 9, 5), pumpkin(k, x + 4, 0, s * 12, 5);
      return 'barn';
    },
    // Three hearts and a stalk on a green mound, a pot of gold before it.
    shamrock({ k, m, C, size }) {
      const s = [9, 11, 13][size], y = 3;
      m.fill(-14, 0, -16, 14, y, 16, (a, b, e) => hypot(a, e * 0.85) < 13.5 - b * 1.6 && GREEN);
      const lobe = heart2(s * 1.15, s * 1.05), H = s * 2.3;
      figure(k, 'shamrock', 0, y - 1, 0, [round(s * 2.5), ceil(H + s * 1.2)], 5, (u, v) => {
        const c = H * 0.62, w = v - c;
        let b = max(abs(u + (v - c) * 0.12) - 1.4, w, -v);
        for (const a of [0, 2.05, -2.05]) { const p = u * cos(a) + w * sin(a), q = -u * sin(a) + w * cos(a); b = min(b, lobe(p, q)); }
        return b;
      }, () => GREEN);
      pot(k, m, 9, 2, 0);
      return 'shamrock';
    },
    castle: (t) => other(t, 'castle', ['citadel', 'keep']),
    church: (t) => other(t, 'timber', ['church']),
    tower: (t) => other(t, 'castle', ['tower']),
    lighthouse: (t) => other(t, 'harbour', ['lighthouse']),
    windmill: (t) => other(t, 'timber', ['windmill']),
    pagoda({ k, m, f, P, o, C }) {
      const L = { ...P.L, wall: C.wall, gable: C.wall, roof: C.roof, verge: C.trim, ridge: C.trim, trim: C.trim, corner: C.trim, band: C.trim, glass: GOLD, frame: C.trim };
      return Stage.KINDS.pagoda(k, m, f, { ...P, L, roof: C.roof, wall: C.wall, trim: C.trim, accent: C.trim, wood: C.trim }, o);
    },
  };
  // tints: the colours he said of it, wall first.
  function other({ k, m, f, o, C, tints, key }, look, kinds) {
    const [a, b] = tints[look == 'castle' && kinds.length > 1 ? 'castle' : kinds[0]] ?? [],
      stone = a ?? (look == 'castle' && [CREAM, BROWN].includes(C.wall) ? WHITE : C.wall),
      P = Stage.style({ ...o, look, stone, roof: b ?? (C.roof == stone ? C.b : C.roof), accent: C.a });
    for (const what of kinds) { const got = Stage.KINDS[what](k, m, f, P, { ...o, form: null }); if (got) return got; }
    return null;
  }
  // A small lamp of clay: a gold flame on a foot.
  const lampOn = (k, x, y, z, C) => { k.beam(2, 0, x - 1, y, z - 2, 4, C.a), k.beam(2, 0, x, y, z - 2, 4, C.a), flame(k, x, y, z); };
  function pot(k, m, x, y, z) {
    slab(m, x, z, 6, 6, y, y + 4, BLACK), slab(m, x, z, 8, 8, y + 4, y + 5, BLACK), slab(m, x, z, 6, 6, y + 5, y + 6, GOLD), slab(m, x, z, 4, 4, y + 6, y + 7, GOLD);
  }
  // Santa's house and the gingerbread house: one plan in other colours.
  function lodge({ k, m, C, L, size, bans, f, lit }, cap, sweet = false) {
    const w = [16, 20, 24][size], d = [20, 24, 28][size], V = [10, 11, 13][size], o = w / 2, x = d / 2;
    k.body({ x0: -x, z0: -o, x1: x, z1: o, V, front: [{ type: 'double', u: o - 2, v: 0 }, ...evenly(w, 2, 'main', 2, 6, 3, 5)], back: evenly(w, 4, 'side', 2, 6), left: evenly(d, 3, 'main', 2, 6), right: evenly(d, 3, 'main', 2, 6) }, L);
    const top = k.gable(0, [-o - 2, o + 2], [-x - 1, x + 1], V, L, { ends: ['light', 'gable'] });
    // Wings to both sides, lower.
    const a = [8, 10, 14][size], v = V - 2, q = 6;
    for (const s of [1, -1]) {
      const z0 = s > 0 ? o : -o - a, z1 = s > 0 ? o + a : -o;
      k.body({ x0: -q - 1, z0, x1: q + 1, z1, V: v, skip: [s > 0 ? 'left' : 'right'], front: evenly(a, 2, 'main', 2, 6, 3), back: evenly(a, 2, 'side', 2, 6, 3), left: evenly(2 * q + 2, 3, 'side', 2, 6), right: evenly(2 * q + 2, 3, 'side', 2, 6) }, L);
      k.gable(2, [-q - 3, q + 3], s > 0 ? [o - 2, z1 + 1] : [z0 - 1, 2 - o], v, L, { ends: s > 0 ? ['open', 'gable'] : ['gable', 'open'] });
    }
    // The tower behind, with a red cap, a white brim and a ball.
    if (cap) {
      const H = top + [6, 8, 10][size], tx = -x + 6, c = sweet ? [C.b, C.a] : [C.wall];
      m.fill(tx - 5, V, -5, tx + 5, H, 5, (p, y) => c[floor(y / 4) % c.length]);
      slab(m, tx, 0, 14, 14, H, H + 2, WHITE), cone(k, tx, H + 2, 0, 13, [13, 15, 18][size], RED, 8), egg(k, tx, H + 1 + [12, 14, 17][size], 0, 5, 5, [WHITE]);
      const S = k.side(2, 1, tx + 5, 0, 0);
      pane(S, -2, H - 6, 4, 4, GOLD, WHITE);
    }
    // Sugar on the eaves of the gingerbread, a cane either side of the door.
    if (sweet || lit) for (const s of [1, -1]) for (let i = -x + 1, n = 0; i + 4 < x; i += 5, n++) k.beam(0, 2, i, V - 1, s > 0 ? o + 1 : -o - 2, 4, [C.a, C.leaf][n % 2]);
    if (!f.stock && (sweet || !bans.has('candy'))) for (const s of [1, -1]) k.prop(5692, x + 3, 0, s * 5, 1);
    if (!f.stock && !bans.has('presents') && !sweet) k.prop(5689, x + 4, 0, 8, 0), k.prop(5688, x + 4, 0, -8, 0);
    return 'lodge';
  }

  // ---- over the road ----
  // The opening runs from f.z0 to f.z1 and is f.clear high over the deck f.D; everything is centred on its middle.
  function twin(t, w, d, H, c) {
    const { m, f } = t, g = [f.ground(-d / 2, f.z0 - w, d / 2, f.z0), f.ground(-d / 2, f.z1, d / 2, f.z1 + w)];
    m.box(-d / 2, g[0], f.z0 - w, d / 2, H, f.z0, c), m.box(-d / 2, g[1], f.z1, d / 2, H, f.z1 + w, c);
    return [f.z0 - w / 2, f.z1 + w / 2];
  }
  const OVER = {
    // Two striped canes that meet over the road.
    canes(t) {
      const { m, f, C, k } = t, T = f.D + f.clear + 1, R = f.W / 2, mid = (f.z0 + f.z1) / 2, H = T + min(6, R * 0.6), tone = (n) => (floor(n / 2 + 400) % 2 ? C.a : C.b);
      for (const [s, z] of [[-1, f.z0 - 4], [1, f.z1]]) { const g = f.ground(-2, z, 2, z + 4); m.fill(-2, g, z, 2, T, z + 4, (x, y) => tone(y - T)); }
      // The bow: steps of the same stripes.
      const rise = 6;
      for (let z = f.z0 - 4; z < f.z1 + 4; z++) {
        const u = abs(z + 0.5 - mid) / (R + 4), y = T + round(rise * Math.sqrt(max(0, 1 - u * u)));
        m.box(-2, max(T, y - 4), z, 2, y + 1, z + 1, tone(abs(z + 0.5 - mid) - 1));
      }
      return true;
    },
    // Two towers that carry a board with the year on it.
    year(t) {
      const { k, f, C, m } = t, T = f.D + f.clear + 1, mid = (f.z0 + f.z1) / 2, [a, b] = twin(t, 6, 6, T, C.wall), o = max(15, f.W / 2 + 7);
      m.box(-2, T, mid - o, 2, T + 12, mid + o, C.wall), m.box(-3, T + 12, mid - o - 1, 3, T + 13, mid + o + 1, C.trim), m.box(-3, T - 1, mid - o - 1, 3, T, mid + o + 1, C.trim);
      digits(k, 2, T + 2, mid, String(t.year), C.trim), digits2(k, -2, T + 2, mid, String(t.year), C.trim);
      for (const z of [mid - o + 2, mid + o - 2]) cone(k, 0, T + 13, z, 6, 7, C.roof, 4), egg(k, 0, T + 19, z, 4, 4, [C.trim]);
      for (const z of [a, b]) { const g = f.ground(-4, z - 4, 4, z + 4); slab(m, 0, z, 8, 8, g, g + 2, C.trim); }
      return true;
    },
    // Four red pillars and three roofs, the middle one higher.
    paifang(t) {
      const { k, f, C, m } = t, T = f.D + f.clear + 1, mid = (f.z0 + f.z1) / 2, W = f.W, s = 7;
      const post = (z) => { const g = f.ground(-2, z - 2, 2, z + 2); slab(m, 0, z, 4, 4, g, T + 4, C.a), slab(m, 0, z, 6, 6, g, g + 2, C.foot); };
      for (const z of [f.z0 - 2, f.z1 + 2, f.z0 - 2 - s - 2, f.z1 + 2 + s + 2]) post(z);
      m.box(-2, T, f.z0 - 4, 2, T + 4, f.z1 + 4, C.a), m.box(-2, T + 1, mid - 5, 3, T + 5, mid + 5, C.b);
      const roof = (z, w, y) => { m.box(-4, y, z - w / 2, 4, y + 1, z + w / 2, C.b), k.hip(-6, z - w / 2 - 2, 6, z + w / 2 + 2, y + 1, C.roof), k.beam(2, 1, 0, y + 6, z - w / 2 + 3, max(4, w - 6), C.b); };
      const even = (v) => 4 * round(v / 4);
      roof(mid, even(W + 8), T + 5);
      for (const e of [-1, 1]) { const z = e < 0 ? f.z0 - 8 : f.z1 + 8; m.box(-2, T - 5, z - 5, 2, T - 2, z + 5, C.a), roof(z, 8, T - 2); }
      return true;
    },
    // Two pillars of dark stone with a lit pumpkin on each, a thin bow of iron between them.
    pumpkins(t) {
      const { k, f, C, m } = t, T = f.D + f.clear + 2, H = T + 1, [a, b] = twin(t, 6, 6, H, C.foot), mid = (f.z0 + f.z1) / 2;
      for (const z of [a, b]) { m.box(-4, H, z - 4, 4, H + 1, z + 4, C.wall), pumpkin(k, 0, H + 1, z, 10, -1); const g = f.ground(-4, z - 4, 4, z + 4); slab(m, 0, z, 8, 8, g, g + 2, C.wall); }
      m.box(-2, T, f.z0, 2, T + 2, f.z1, C.wall), pumpkin(k, 0, T + 2, mid, 7);
      const S = k.side(2, 1, 0, 0, 0), n = floor(f.W / 4);
      for (let i = 0; i < n; i++) S.tip(round(mid - 2 * n + 4 * i), T - 1, [C.b, C.a][i % 2], 0, true);
      return true;
    },
    // A round bow on two feet: flowers, marigolds or painted wood.
    bow(t) {
      const { k, f, C, m } = t, T = f.D + f.clear - 1, mid = (f.z0 + f.z1) / 2, R = f.W / 2 + 4, [a, b] = twin(t, 4, 6, T, C.wall);
      m.fill(-3, T, mid - R, 3, T + R, mid + R, (x, y, z) => { const r = hypot(z - mid, (y - T) * (R / (R - 1))); return r < R && r > R - 4.3 ? (floor(Math.atan2(y - T, z - mid) * R / 4 + 0.5) % 2 ? C.a : C.b) : 0; });
      for (const z of [a, b]) { m.box(-4, T - 1, z - 3, 4, T, z + 3, C.trim); const g = f.ground(-4, z - 3, 4, z + 3); slab(m, 0, z, 8, 6, g, g + 2, C.foot); }
      star(k, 0, T + R - 1, mid, C.leaf == C.a ? C.b : C.leaf, 3);
      return true;
    },
    // Balloons in a bow from one side to the other.
    balloons(t) {
      const { k, f, C } = t, T = f.D + f.clear, mid = (f.z0 + f.z1) / 2, R = f.W / 2 + 3, all = [C.a, C.b, C.leaf, C.roof], g = f.ground(-3, f.z0 - 6, 3, f.z1 + 6);
      let n = 0;
      const put = (z, y) => egg(k, 0, round(y), round(z), 6, 6, [all[n++ % all.length]]);
      for (let y = g; y < T - 2; y += 4) put(mid - R - 0.01, y);
      const steps = max(5, round((PI * R) / 4.4));
      for (let i = 0; i <= steps; i++) { const a = PI - (i / steps) * PI; put(mid + cos(a) * R, T - 2 + sin(a) * (R * 0.72)); }
      for (let y = T - 6; y >= g; y -= 4) put(mid + R, y);
      return true;
    },
    // Two broad pylons in the colours of the day, a beam and a crown of flags or lights.
    pylons(t) {
      const { k, f, C, m, year, key } = t, T = f.D + f.clear + 1, H = T + 8, [a, b] = twin(t, 6, 8, H, C.wall), mid = (f.z0 + f.z1) / 2;
      for (const z of [a, b]) {
        const g = f.ground(-4, z - 3, 4, z + 3);
        slab(m, 0, z, 10, 8, g, g + 2, C.foot), slab(m, 0, z, 10, 8, H, H + 1, C.trim);
        for (const s of [1, -1]) for (const [e, c] of [[-2, C.a], [-1, C.a], [0, C.leaf], [1, C.leaf]]) k.beam(1, 2, s > 0 ? 5 : -5, f.D + 3, z + e, H - f.D - 5, c);
        key == 'hanukkah' ? candle(k, 0, H + 1, z, 5) : star(k, 0, H + 1, z, GOLD, 3);
      }
      m.box(-2, T, f.z0, 2, T + 4, f.z1, C.a), m.box(-3, T + 4, f.z0, 3, T + 5, f.z1, C.trim);
      star(k, 0, T + 5, mid, GOLD, 3);
      return true;
    },
    heart(t) {
      const { k, f, C, m } = t, T = f.D + f.clear + 1, [a, b] = twin(t, 4, 4, T + 4, C.wall), mid = (f.z0 + f.z1) / 2;
      m.box(-2, T, f.z0 - 4, 2, T + 3, f.z1 + 4, C.wall), m.box(-3, T + 3, f.z0 - 5, 3, T + 4, f.z1 + 5, C.trim);
      for (const z of [a, b]) { const g = f.ground(-3, z - 3, 3, z + 3); slab(m, 0, z, 6, 6, g, g + 3, C.trim); figure(k, 'heart', 0, T + 3, z, [6, 6], 3, heart2(6, 6), () => C.leaf); }
      figure(k, 'heart', 0, T + 3, mid, [12, 11], 4, heart2(12, 11), () => C.a);
      return true;
    },
    // Beams of a barn over the road, bales and pumpkins at their feet.
    harvest(t) {
      const { k, f, C, m } = t, T = f.D + f.clear + 1, [a, b] = twin(t, 4, 4, T + 4, BROWN), mid = (f.z0 + f.z1) / 2;
      m.box(-2, T, f.z0 - 6, 2, T + 3, f.z1 + 6, BROWN);
      k.gable(0, [f.z0 - 6, f.z1 + 6], [-4, 4], T + 3, t.L);
      for (const [z, s] of [[a, -1], [b, 1]]) { const g = f.ground(-5, z - 3, 5, z + 6 * s); m.box(-4, g, s > 0 ? z + 2 : z - 6, 4, g + 4, s > 0 ? z + 6 : z - 2, GOLD), pumpkin(k, 0, g + 4, z + s * 4, 5); }
      return true;
    },
    // Five colours from one side of the road to the other.
    rainbow(t) {
      const { f, m, C, k } = t, T = f.D + f.clear - 5, mid = (f.z0 + f.z1) / 2, r0 = f.W / 2 + 1, all = [NAVY, GREEN, GOLD, ORANGE, RED], v = t.o.slim ? 1 : 3, R = r0 + all.length * v, g = f.ground(-3, f.z0 - 16, 3, f.z1 + 16);
      m.fill(-2, g, mid - R, 2, T + R, mid + R, (x, y, z) => { const r = y < T ? abs(z - mid) : hypot(z - mid, y - T), i = floor((r - r0) / v); return i >= 0 && i < all.length ? all[i] : 0; });
      if (!t.o.slim) for (const s of [1, -1]) shape(k, 'cloud', 0, g, mid + s * (r0 + 7.5), () => ({ box: [[-7, 7], [0, 7], [-13, 13]], d(a, b, e) { this.col = WHITE; return max(-b - 0.01, min(hypot(a, b, e) - 5.4, hypot(a, b, e - 6.5) - 4.2, hypot(a, b, e + 6.5) - 4.2)); } }));
      return true;
    },
    // Two posts and a line of pennants. The light one: it comes more than once.
    string(t) {
      const { k, f, C, m, key } = t, T = f.D + f.clear + 1, mid = (f.z0 + f.z1) / 2, z0 = f.z0 - 1, z1 = f.z1 + 1;
      for (const z of [z0 - 1, z1]) { const g = f.ground(-2, z, 2, z + 1); k.beam(1, 2, 0, g, z, T + 4 - g, C.post ?? C.trim), k.beam(1, 0, 1, g, z, T + 4 - g, C.post ?? C.trim), slab(m, 0, z, 4, 4, g, g + 1, C.foot), k.box(-1, T + 4, z - 2, 3, T + 5, z + 2, C.b); }
      const S = k.side(2, 1, 0, 0, 0), n = floor((z1 - z0) / 4);
      k.beam(2, 1, 0, T + 2, z0, z1 - z0, C.trim);
      for (let i = 0; i < n; i++) S.tip(round(mid - 2 * n + 4 * i), T, [C.a, C.b][i % 2], 0, true);
      return true;
    },
  };
  // The same figures from behind.
  function digits2(k, x, y, z, text, c) {
    const n = k.parts.length;
    digits(k, 0, y, 0, text, c);
    for (const p of k.parts.splice(n)) { const q = root.TM.autodeco.engine.turnPart(p, 2); k.parts.push({ ...q, x: q.x + x, z: q.z + z }); }
  }

  // ---- groups beside the road ----
  // Small scenes some twelve to twenty tiles wide, their front to the road.
  const SMALL = {
    // Three stalls in a half circle, a fir with lights in their middle.
    market({ k, m, C, bans, f, P }) {
      const stall = (x, z, turn, c) => {
        const g = k.parts.length, dx = 4, dz = 6;
        m.box(x - dx / 2, 0, z - dz / 2, x + dx / 2, 3, z + dz / 2, BROWN), m.box(x - dx / 2, 3, z - dz / 2, x - dx / 2 + 1, 6, z + dz / 2, BROWN);
        for (const e of [0, 1]) k.box(x - 2, 3, e ? z + 2 : z - 3, x + 2, 7, e ? z + 3 : z - 2, BROWN);
        for (let i = 0; i < 2; i++) k.slope(x - 2 + 0, z - 4 + i * 4, x + 6, z + i * 4, 7, 0, i % 2 ? C.b : c);
      };
      stall(-5, 0, 0, C.a), stall(-3, -10, 0, C.a), stall(-3, 10, 0, C.a);
      if (!f.stock) bans.has('xmastree') ? 0 : k.prop(5684, 3, 0, 0), k.prop(5702, 3, 0, 6), k.prop(5702, 3, 0, -6);
      return 'market';
    },
    // The red sleigh with a sack on it and two pairs of reindeer before it, in one line along the road.
    sleigh({ k, m, C, bans }) {
      m.box(-3, 2, -16, 3, 6, -6, C.a), m.box(-3, 6, -16, 3, 9, -12, C.a), m.box(-3, 5, -6, 3, 8, -5, WHITE), m.box(-3, 9, -16, 3, 10, -12, WHITE);
      for (const x of [-3, 2]) k.beam(2, 0, x, 1, -17, 14, GOLD), k.beam(1, 0, x, 1, -14, 4, GOLD), k.beam(1, 0, x, 1, -8, 4, GOLD);
      k.box(-2, 6, -12, 2, 10, -8, BROWN);
      if (!bans.has('presents')) k.box(-2, 6, -8, 2, 10, -6, GREEN);
      if (!bans.has('animals')) for (const z of [2, 11]) for (const x of [-3, 3]) {
        k.box(x - 1, 3, z - 3, x + 1, 7, z + 3, BROWN);
        for (const e of [-3, 2]) for (const u of [-1, 0]) k.beam(1, 0, x + u, 0, z + e, 4, BROWN);
        k.box(x - 1, 6, z + 2, x + 1, 10, z + 6, BROWN);
        for (const g of [-1, 1]) k.rod(1, x + g * 0.5 - 0.5, 10, z + 3, 2, CREAM), k.rod(0, x + (g < 0 ? -3 : 1), 12, z + 3, 2, CREAM), k.rod(1, x + (g < 0 ? -3 : 2), 12, z + 3, 2, CREAM);
        if (z > 5 && x > 0) k.beam(0, 1, x - 2, 7, z + 6, 4, RED);
      }
      return 'sleigh';
    },
    snowmen({ k, f, C }) {
      // Built ones, a man high and a half: three balls, a hat, a scarf.
      for (const [x, z, s, c] of [[0, 0, 1, C.a], [-2, 9, 0, NAVY], [-2, -9, 0, GREEN]]) {
        const w = s ? 8 : 6, v = w - 2;
        egg(k, x, 0, z, w, w - 1, [WHITE]), egg(k, x, w - 2, z, v, v, [WHITE]);
        k.box(x - v / 2, w - 2 + v, z - 2, x - v / 2 + 4, w - 1 + v, z + 2, BLACK), k.box(x - 2, w - 1 + v, z - 1, x + 2, w + 3 + v, z + 1, BLACK);
        k.beam(2, 1, x + v / 2, w - 2, z - 2, 4, c), k.beam(0, 1, x + v / 2, w, z, 4, ORANGE);
      }
      return 'snowmen';
    },
    presents({ k, m, C }) {
      const box = (x, z, w, h, y, c, r) => { slab(m, x, z, w, w, y, y + h, c), slab(m, x, z, 1, w, y, y + h, r); k.beam(2, 0, x - 1, y + h, z - w / 2, w, r), k.beam(0, 2, x - w / 2, y + h, z - 1, w, r), k.beam(1, 2, x + w / 2, y, z - 1, max(4, h), r); };
      box(0, 0, 8, 7, 0, C.a, C.b == C.a ? GOLD : C.b), box(2, 8, 6, 5, 0, C.leaf == C.a ? GOLD : C.leaf, GOLD), box(1, -8, 6, 6, 0, C.b, C.a), box(0, 0, 4, 4, 7, C.leaf, C.b);
      return 'presents';
    },
    // Two small houses with sugar on the roof.
    huts({ k, m, C, key, mood, f }) {
      const L0 = COLOURS[mood == 'candy' ? 'candy' : 'santa'], L = dressed(L0, f.stock, 'cottage', {});
      for (const [z, x] of [[-7, 0], [7, -2]]) {
        k.body({ x0: x - 5, z0: z - 5, x1: x + 5, z1: z + 5, V: 6, front: [{ type: 'door', u: 4, v: 0 }], back: evenly(10, 1, 'side', 2, 6), left: evenly(10, 1, 'main', 2, 6), right: evenly(10, 1, 'main', 2, 6) }, L);
        k.gable(0, [z - 7, z + 7], [x - 6, x + 6], 6, L);
      }
      if (!f.stock && mood == 'candy') k.prop(5692, 7, 0, 0, 1);
      return 'huts';
    },
    workshops(t) { return SMALL.huts(t); },
    // Three houses in a row, lamps in several colours all along their eaves and up their gables.
    lithouses({ k, m, C, f, key, light }) {
      const L = dressed(C, f.stock, 'cottage', {}), all = light ? [light, WHITE] : key == 'christmas' ? [RED, GOLD, GREEN] : [C.a, GOLD, C.b == WHITE ? C.leaf : C.b];
      for (const [z, x] of [[-13, -1], [0, 1], [13, -1]]) {
        k.body({ x0: x - 5, z0: z - 5, x1: x + 5, z1: z + 5, V: 7, front: [{ type: 'door', u: 4, v: 0 }], back: evenly(10, 1, 'side', 2, 6), left: evenly(10, 2, 'main', 2, 6), right: evenly(10, 2, 'main', 2, 6) }, L);
        k.gable(0, [z - 7, z + 7], [x - 6, x + 6], 7, L);
        // (A row over the door and one along each eave.)
        let n = 0;
        for (let u = -5; u < 5; u += 2) k.beam(2, 0, x + 5, 6, z + u, 1, all[n++ % all.length]);
      }
      return 'lithouses';
    },
    // A white rabbit as high as a man, sitting with an egg before it.
    rabbit({ k, m, C }) {
      k.box(-3, 0, -3, 3, 7, 3, WHITE), k.box(-4, 0, -4, 4, 4, 4, WHITE), k.box(-2, 7, -3, 4, 12, 3, WHITE), k.box(-5, 1, -1, -4, 3, 1, WHITE);
      for (const s of [1, -1]) { const z = s > 0 ? 1 : -3; k.box(-1, 12, z, 1, 19, z + 2, WHITE), k.beam(1, 2, 1, 13, z, 5, C.b), k.beam(1, 2, 1, 13, z + 1, 5, C.b), k.beam(1, 0, 4, 9, s > 0 ? 1 : -2, 2, BLACK), k.box(4, 0, s > 0 ? 1 : -3, 6, 2, s > 0 ? 3 : -1, WHITE); }
      k.beam(2, 1, 4, 8, -1, 2, C.b), egg(k, 8, 0, 6, 6, 8, [C.a, WHITE, C.a]), egg(k, 8, 0, -6, 6, 8, [C.b, WHITE, C.b]);
      return 'rabbit';
    },
    // Three canes as high as a house in one row.
    canes({ m, C }) {
      for (let i = 0; i < 3; i++) {
        const z = -15 + i * 14, H = [9, 13, 9][i], tone = (n) => (floor(n / 2 + 400) % 2 ? C.a : C.b);
        m.fill(-2, 0, z - 2, 2, H, z + 2, (x, y) => tone(y - H)), m.fill(-2, H, z - 2, 2, H + 4, z + 8, (x, y, u) => tone(u - z)), m.fill(-2, H - 4, z + 4, 2, H, z + 8, (x, y) => tone(H - y));
      }
      return 'canes';
    },
    // Rockets on their racks and two that are up: they stand still in the air, a burst on a thin trail.
    rockets({ k, m, f, C }) {
      for (const z of [-8, 0, 8]) { slab(m, 0, z, 4, 4, 0, 2, BROWN), k.box(-1, 2, z - 2, 1, 6, z + 2, z ? C.a : C.b); cone(k, 0, 6, z, 4, 4, z ? C.b : C.a, 8); }
      if (!f.stock) k.prop(5709, -4, 0, 4, 1), k.prop(5707, -4, 0, -5, 1);
      return 'rockets';
    },
    lampsquare({ k, m, C, f, light }) {
      slab(m, 0, 0, 14, 22, 0, 1, C.foot);
      for (const z of [-9, 9]) for (const x of [-5, 5]) lantern(k, m, x, 1, z, 8, C, light ?? GOLD);
      slab(m, 0, 0, 6, 6, 1, 3, WHITE), slab(m, 0, 0, 4, 4, 3, 8, C.a), slab(m, 0, 0, 6, 6, 8, 9, C.b), star(k, 0, 9, 0, GOLD, 3);
      return 'lampsquare';
    },
    balloons({ k, m, C }) {
      const all = [C.a, C.b, C.leaf, C.roof, C.a];
      [[-8, 11], [-4, 15], [0, 12], [4, 16], [8, 11]].forEach(([z, y], i) => { k.rod(1, 0, 1, z >> 1, y - 1, 1), k.rod(2, 0, y, min(z, z >> 1), max(1, abs(z - (z >> 1))), 1), egg(k, 0, y, z, 7, 8, [all[i]]); });
      slab(m, 0, 0, 6, 12, 0, 2, C.trim);
      return 'balloons';
    },
    // Red lanterns on a row of posts.
    lanterns({ k, m, C }) {
      for (let i = 0; i < 4; i++) { const z = -15 + i * 10; k.box(-2, 0, z - 1, 2, 12, z, C.foot == CREAM ? BROWN : C.b), k.box(-2, 12, z - 5, 2, 13, z + 4, C.foot == CREAM ? BROWN : C.b), round1(k, 0, 5, z - 3.5, C.a), round1(k, 0, 5, z + 2.5, C.a); }
      return 'lanterns';
    },
    drums({ k, m, C }) {
      for (const [z, w] of [[0, 10], [-10, 6], [10, 6]]) { m.box(-3, 0, z - 2, 3, 2, z + 2, BROWN); m.fill(-3, 2, z - w, 3, 2 + w, z + w, (x, y, u) => max(abs(y - 2 - w / 2), abs(u - z), (abs(y - 2 - w / 2) + abs(u - z)) * 0.74) < w / 2 && (abs(x) > 2 ? CREAM : C.a)); }
      return 'drums';
    },
    // Old stones in two rows behind a low wall, two bare trees.
    graveyard({ k, m, C, f, key }) {
      const c = key == 'dead' ? WHITE : GREY;
      for (const z of [-10, -5, 5, 10]) for (const x of [-3, 3]) {
        const h = 4 + ((z * 7 + x) & 1);
        if (x > 0 && abs(z) == 10 && key != 'dead') k.box(x - 2, 0, z, x + 2, 8, z + 1, c), k.box(x - 2, 5, z - 2, x + 2, 6, z + 3, c);
        else k.box(x, 0, z - 2, x + 1, h, z + 2, c), k.beam(2, 1, x, h, z - 2, 4, c);
        if (key == 'dead') k.beam(1, 2, x + 2, 0, z, 4, GOLD);
      }
      for (const [a, b] of [[-14, -4], [4, 14]]) k.box(7, 0, a, 8, 4, b, C.wall);
      if (!f.stock && key != 'dead') k.prop(5297, -6, 0, 0, 0, BLACK), k.prop(5297, -6, 0, 12, 1, BLACK);
      return 'graveyard';
    },
    deadtrees({ k, f }) {
      if (f.stock) return null;
      slab({ box: (...a) => k.box(...a) }, 0, 0, 4, 4, 0, 1, GREY);
      [[0, 0], [3, 6], [-3, 7], [2, -6], [-4, -7], [-6, 0]].forEach(([x, z], i) => k.prop(5297, x, 0, z, i % 4, BLACK));
      return 'deadtrees';
    },
    patch({ k, C, key }) {
      const lit = key == 'halloween';
      [[0, 0, 12, 1], [3, 9, 7, 0], [2, -9, 8, 0], [-4, 6, 6, 0], [7, 4, 5, 0], [7, -4, 5, 1]].forEach(([x, z, w, e]) => pumpkin(k, x, 0, z, w, lit && e ? 1 : 0));
      return 'patch';
    },
    marigolds({ k, m, C }) { return bed(k, m, [C.a, GOLD, C.b], 14, 22); },
    flowerbeds({ k, m, C }) { return bed(k, m, [C.a, WHITE, C.b], 14, 22); },
    clover({ k, m }) {
      bed(k, m, [GREEN, WHITE, GREEN], 12, 20);
      return 'clover';
    },
    roses({ k, m, C }) { bed(k, m, [C.a, C.leaf, WHITE], 14, 22, true); slab(m, 0, 0, 4, 6, 1, 4, WHITE), figure(k, 'heart', 0, 3, 0, [10, 9], 3, heart2(10, 9), () => C.a); return 'roses'; },
    // Low steps with lamps on them.
    candles({ k, m, C }) {
      for (let i = 0; i < 3; i++) { slab(m, -i * 2, 0, 12 - i * 4, 20 - i * 6, i * 2, i * 2 + 2, i % 2 ? WHITE : C.foot); for (let z = 2; z < 9 - i * 3; z += 4) for (const s of [1, -1]) k.beam(1, 2, 4 - i * 4, i * 2 + 2, s * z, 4, GOLD), k.beam(2, 0, 3 - i * 4, i * 2 + 2, s * z - 2, 4, C.a); }
      return 'candles';
    },
    nest({ k, m, C }) {
      m.fill(-9, 0, -12, 9, 2, 12, (x, y, z) => hypot(x * 1.3, z) < 11 - y * 1.5 && GREEN);
      egg(k, 0, 1, 0, 8, 11, [C.a, WHITE, C.b, WHITE, C.a]), egg(k, 2, 1, 8, 6, 8, [C.b, WHITE, C.b]), egg(k, 2, 1, -8, 6, 8, [C.trim, WHITE, C.trim]);
      return 'nest';
    },
    // Five long flags on their poles.
    banners({ k, m, C }) {
      for (let i = 0; i < 5; i++) { const z = -16 + i * 8, H = [11, 13, 15, 13, 11][i]; k.box(-2, 0, z - 1, 2, 1, z + 3, C.foot), k.box(0, 3, z, 1, H, z + 4, [C.a, C.b, C.leaf, C.b, C.a][i]), k.rod(1, 0, 1, z, H + 1, 40); }
      return 'banners';
    },
    hay({ k, m, C }) {
      for (const [x, z, y] of [[0, -5, 0], [0, 0, 0], [0, 5, 0], [0, -2, 4], [0, 3, 4], [0, 0, 8]]) { m.box(x - 4, y, z - 2, x + 4, y + 4, z + 2, GOLD); for (const s of [1, -1]) k.beam(1, 2, s > 0 ? 4 : -4, y, z - 1, 4, BROWN); }
      pumpkin(k, 7, 0, 5, 6), pumpkin(k, 7, 0, -4, 5);
      return 'hay';
    },
    gold({ k, m }) { slab(m, 0, 0, 12, 12, 0, 1, GREEN), pot(k, m, 0, 1, 0); return 'gold'; },
  };
  const round1 = (k, x, y, z, c) => (egg(k, x, y, round(z), 5, 5, [c]), k.rod(1, x, y + 4, round(z), 3, 40));
  function lantern(k, m, x, y, z, h, C, light) { slab(m, x, z, 4, 4, y, y + 1, C.foot), k.rod(1, x, y + 1, z, h - 1, 40), slab(m, x, z, 4, 4, y + h, y + h + 4, light), k.hip(x - 4, z - 4, x + 4, z + 4, y + h + 4, C.roof); }
  // Flowers in rows on dark earth with a border.
  function bed(k, m, list, d, w, open = false) {
    slab(m, 0, 0, d, w, 0, 1, BROWN);
    for (let i = 0, z = -w / 2 + 1; z < w / 2 - 1; z += 3, i++) if (!open || abs(z) > 4) k.beam(0, 1, -d / 2 + 1, 1, z, d - 2, list[i % list.length]), k.beam(0, 2, -d / 2 + 1, 1, z + 1, d - 2, list[i % list.length]);
    return 'bed';
  }

  // A rocket that has burst, high in the air, flat to who comes along x: rays of short bars in two rings and a middle.
  function burst(R, c, c2) {
    const k = B.kit();
    ball(k, 0, -2, 0, WHITE);
    for (const [r, n, hue] of [[R * 0.55, 8, c2], [R, 12, c]]) for (let i = 0; i < n; i++) {
      const a = ((i + (n == 12 ? 0.5 : 0)) / n) * 2 * PI, u = cos(a), v = sin(a), up = abs(v) > abs(u), z = round(u * r), y = round(v * r);
      k.beam(up ? 1 : 2, 0, 0, up ? y - 2 : y, up ? z : z - 2, 4, hue);
    }
    return k.parts;
  }

  // How big the big ones get [across, deep], small to large.
  const ROOM = { castle: [[24, 24], [34, 30], [44, 36]], church: [[18, 24], [18, 24], [22, 28]], tower: [[16, 16], [16, 16], [20, 20]], lighthouse: [[20, 22], [20, 22], [22, 24]], windmill: [[18, 18], [20, 20], [24, 24]], tree: [[20, 20], [26, 26], [32, 32]], santa: [[34, 30], [42, 34], [54, 38]], lodge: [[34, 30], [42, 34], [54, 38]], gingerbread: [[34, 30], [42, 34], [54, 38]], clock: [[26, 22], [30, 26], [34, 28]], manor: [[30, 28], [34, 30], [38, 32]], egg: [[34, 22], [40, 28], [46, 34]], pumpkin: [[22, 22], [26, 26], [30, 30]], cake: [[24, 24], [30, 30], [36, 36]],
    tent: [[24, 24], [30, 30], [36, 36]], heart: [[32, 16], [38, 16], [42, 16]], menorah: [[38, 16], [46, 16], [46, 16]], hall: [[30, 26], [36, 28], [44, 30]], monument: [[24, 24], [24, 24], [24, 24]], temple: [[26, 28], [34, 36], [40, 42]], crescent: [[32, 24], [38, 24], [44, 24]], altar: [[22, 24], [28, 24], [34, 24]],
    barn: [[38, 42], [42, 46], [46, 50]], shamrock: [[34, 30], [34, 30], [36, 30]], pagoda: [[23, 25], [25, 27], [27, 29]] };

  const sceneOf = (feast) => SCENES[feast.key + ' ' + feast.mood] ?? SCENES[feast.key];
  // Makes the kinds of piece one holiday needs known to the stage; the names say all that a piece depends on.
  // state.end: the great piece stands at the finish (then the one on the way is the other of the two).
  // no: which holiday of the map it is (the names are also what the box says it is building).
  function kinds(feast, state, bans, plan = null, no = 0) {
    const id = ' '.repeat(no),
      scene = plan ?? sceneOf(feast),
      C0 = { ...(COLOURS[feast.mood] ?? COLOURS[feast.key]) },
      C = C0,
      own = feast.colours;
    // The colours he said, or a country's: cloth and gate take them, for a national day the roof too.
    if (own?.length) { C.a = own[0], C.b = own[1] ?? C.b; if (feast.key == 'national') (C.leaf = own[2] ?? own[0]), (C.roof = own.find((c) => ![WHITE, GOLD, BLACK].includes(c)) ?? own[0]); else if (feast.key != 'christmas') C.leaf = own[2] ?? C.leaf; }
    const year = feast.year ?? 2027;
    const family = { harvest: 'farm', halloween: 'leaded', christmas: 'cottage' }[feast.key] ?? 'town';
    const wrap = (build, C = C0) => (k, m, f, P, o) => {
      const t = { k, m, f, P, o, tints: scene.tints ?? {}, light: scene.light, lit: scene.lit, C, L: dressed(C, f.stock, family), size: o.big ?? 1, year, bans, key: feast.key, mood: feast.mood };
      return build(t);
    };
    // (In the colours he said of it.)
    const dyed = (list, n) => {
      const tint = Object.entries(scene.tints ?? {}).find(([k]) => k != 'lights' && (ASK.groups[k] == n || ASK.big[k] == n))?.[1];
      return wrap(list[n], tint ? { ...C, a: tint[0], b: tint[1] ?? C.b } : C);
    };
    const made = {};
    for (const [group, list] of [['big', BIG], ['over', OVER], ['small', SMALL]]) for (const n in list) {
      const name = `holiday ${group} ${n}${id}`;
      Stage.KINDS[name] = dyed(list, n);
      made[group + n] = name;
    }
    // On the way: the great piece where the end has none, else the other one. (nameless until then: see state.at)
    const midName = `holiday sight${id}`;
    Stage.KINDS[midName] = (k, m, f, P, o) => {
      const n = state.sight ? null : state.end ? scene.mid : scene.end;
      n && (state.mid = n);
      return n && dyed(BIG, n)(k, m, f, P, { ...o, big: state.end ? 0 : 1 }) && n;
    };
    const endName = `holiday finish${id}`;
    Stage.KINDS[endName] = (k, m, f, P, o) => (state.end = true, state.castle?.sight ? null : dyed(BIG, scene.end)(k, m, f, P, o)); // (a castle he asked for goes first)
    // Over the road: the one great gate at the first place where it can really stand, then a few light strings.
    // (state.now: what is being tried; rules.said hears when it stands.)
    const wayName = `holiday way${id}`;
    Stage.KINDS[wayName] = (k, m, f, P, o) => {
      // (slim: the great one has found no room at any place, so a lighter one, then only strings.)
      const n = scene.gate && !state.gate && !(o.slim == 2) ? (o.slim && scene.gate != 'rainbow' ? 'bow' : scene.gate) : o.slim != 1 && scene.string && state.ways.length < 4 && state.ways.every((i) => abs(i - o.i) > 26) ? 'string' : null;
      state.now = n && [n, o.i];
      return n && wrap(OVER[n])(k, m, f, P, o);
    };
    // The last of the places for the end: whoever comes here knows that none of them would do.
    Stage.KINDS['holiday none'] = () => (state.end = false, null);
    return { scene, C, made, mid: midName, end: endName, way: wayName, id };
  }
  // Several places are tried for the landmark on the way; the first where it stands is the one.
  const stand0 = Stage.make;
  Stage.make = function (o) {
    const got = stand0.apply(this, arguments);
    if (got && o.sight) o.sight.sight = true;
    return got;
  };
  // now.stock: the map takes the game's own blocks only (said by make() above for each map).
  const now = { stock: true };
  // A group as a building that is sited like the others, its middle at the origin.
  const make0 = B.make;
  B.make = function (kind, ...more) {
    if (!/^holiday small /.test(kind)) return make0.call(this, kind, ...more);
    const got = Stage.make({ what: kind, x: 0, y: 0, z: 0, k: 0, w: 60, d: 60, h: 60, seed: 1, role: 'lesser', look: 'timber', theme: 'meadow' });
    if (!got?.parts.length) return null;
    if (now.stock) got.parts = got.parts.filter((p) => p.id < 1000);
    const [x0, y0, z0, x1, y1, z1] = got.box,
      mx = round((x0 + x1) / 2),
      mz = round((z0 + z1) / 2);
    return { kind, afloat: false, loose: got.loose, parts: got.parts.map(({ bay, ...p }) => ({ ...p, x: p.x - mx, z: p.z - mz })), box: [[x0 - mx, x1 - mx], [y0, y1], [z0 - mz, z1 - mz]] };
  };
  root.TM.autodecoFeast = { now, asks, gives, ASK, kinds, sceneOf, keysOf, KEYS, burst, SCENES, COLOURS, NAMED, GROUPED, ROOM, BIG, OVER, SMALL, shapes };
})();
