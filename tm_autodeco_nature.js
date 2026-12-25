// Auto deco's trees, rocks and plants out of stock blocks only, for maps made with Better Editor blocks off. The other
// way they are our own Scenery parts, one part each (tm_autodeco_land.js names them and says where they stand).
// They are built the way people build them in the community's tracks: pillars or thin beams for the trunk, and for
// crowns and rocks the few blocks with slanted sides, laid round a middle that is a corner between tiles. Every piece
// touches the trunk or a piece that does, and two colours of one plant never lie in one plane. Stock blocks are at least
// 4 tiles long one way, so the small plants are about as small as these can be.
// make(name, colour, r) -> [{id, x, y, z, rot, axis, color}] on layer 0 round the origin.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};
  const GREY = 1,
    WHITE = 2,
    SAND = 3,
    BROWN = 34,
    GREEN = 36,
    BARK = 40;

  // Pieces are asked for by the box they fill (its low corner) and the corners of it they reach, whatever turn that takes.
  function kit() {
    const solid = root.TM.autodecoBuilds.solid,
      parts = [];
    const put = (name, dims, has, lacks, x, y, z, color) => {
      const p = solid(name, dims, has, lacks);
      parts.push({ id: p.id, x: Math.round(x - p.lo[0]), y: Math.round(y - p.lo[1]), z: Math.round(z - p.lo[2]), rot: p.rot, axis: p.axis, color });
    };
    const k = {
      parts,
      // A stack of pillars from the ground, n high: slim, and in the middle of what stands round it.
      stem: (n) => {
        for (let y = 0; y < n; y++) parts.push({ id: root.TM_AUTODECO.stock.PillarMiddle, x: 0, y, z: 0, rot: 0, axis: 0, color: SAND });
      },
      // A beam standing 4 high: 0.4 thick with its middle on the line x, z to z + 1. across: the same with x and z swapped.
      post: (x, y, z, c, across = false) => (across ? put('BlockBridge', [1, 4, 0.392], [], [], x, y, z - 0.196, c) : put('BlockBridge', [0.392, 4, 1], [], [], x - 0.196, y, z, c)),
      // An arm 4 long from (x, y, z) along x: a beam on its edge, a tile high.
      bar: (x, y, z, c) => put('BlockBridge', [4, 1, 0.392], [], [], x, y, z - 0.196, c),
      // The same lying flat, its middle on layer y.
      board: (x, y, z, c) => put('BlockBridge', [4, 0.392, 1], [], [], x, y - 0.196, z, c),
      // A branch 2 long from the stem, way: one of its four sides. It is a pillar of the game too, as brown as the stem.
      branch: (y, way) => parts.push({ id: root.TM_AUTODECO.stock.PillarBranch1Middle, x: 0, y, z: 0, rot: way, axis: 0, color: SAND }),
      // Four posts like a pinwheel: a trunk 2 wide with ribs.
      trunk: (x, y, z, c) => (k.post(x, y, z, c), k.post(x, y, z - 1, c), k.post(x, y, z, c, true), k.post(x - 1, y, z, c, true)),
      // A quarter of a low pyramid in the box from (x, y, z), 4 by 4 and 2 high, its tip over the corner (a, b).
      corner: (x, y, z, a, b, c) => put('BlockSlopedUpOuterCorner', [4, 2, 4], [[a, 1, b]], [[1 - a, 1, b], [a, 1, 1 - b], [1 - a, 1, 1 - b]], x, y, z, c),
      // A low slope 4 by 4 and 2 high from (x, y, z), falling along x (0) or z (2); its high side is the low one or (s) the other.
      low: (l, x, y, z, s, c) => {
        const e = (h, i) => (l ? [i, 1, h] : [h, 1, i]);
        put('BlockSlopedUp', [4, 2, 4], [e(s, 0), e(s, 1)], [e(1 - s, 0), e(1 - s, 1)], x, y, z, c);
      },
      // A crag round (x, z), 4 by 4 and 4 high: a steep wedge (top), and behind its wall a piece that falls to the corner b.
      crag: (x, y, z, b, c, top) => {
        put('BlockSlopedUp', [2, 4, 4], [[1, 1, 0], [1, 1, 1]], [[0, 1, 0], [0, 1, 1]], x - 2, y, z - 2, top);
        put('BlockSlopedUpOuterCorner', [2, 4, 4], [[1, 0, b], [0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1], [1, 0, 1 - b]], x, y, z - 2, c);
      },
      // A steep roof 4 by 4 and 4 high, its ridge along x (0) or z (2), or the same upside down.
      roof: (l, x, y, z, c, down = false) => {
        const t = down ? 0 : 1;
        for (const s of [0, 1])
          if (l == 0) put('BlockSlopedUp', [4, 4, 2], [[0, t, 1 - s], [1, t, 1 - s]], [[0, t, s], [1, t, s]], x - 2, y, z - 2 + 2 * s, c);
          else put('BlockSlopedUp', [2, 4, 4], [[1 - s, t, 0], [1 - s, t, 1]], [[s, t, 0], [s, t, 1]], x - 2 + 2 * s, y, z - 2, c);
      },
      // One roof upside down and one across it: a crown like a cut stone, 4 wide. over: how far one reaches into the other,
      // which leaves it 8 - over high.
      gem: (l, over, x, y, z, c, top = c) => (k.roof(l, x, y, z, c, true), k.roof(2 - l, x, y + 4 - over, z, top)),
      // Two steep roofs crossed: a pointed top, 4 wide and 4 high.
      peak: (x, y, z, c) => (k.roof(0, x, y, z, c), k.roof(2, x, y, z, c)),
      // An upright gable a tile thick from (x, y, z), 4 long along x (0) or z (2) and 2 high; gables: one across the other.
      gable: (l, x, y, z, c) => (l ? put('QuarterBlock', [1, 2, 4], [[0, 0, 0], [0, 0, 1]], [[0, 1, 0]], x, y, z, c) : put('QuarterBlock', [4, 2, 1], [[0, 0, 0], [1, 0, 0]], [[0, 1, 0]], x, y, z, c)),
      gables: (x, y, z, c) => (k.gable(0, x - 2, y, z, c), k.gable(2, x, y, z - 2, c)),
      // Four upright fins like a pinwheel: 8 across, 4 high, falling one to one. m: the pinwheel turns the other way, so
      // fins of two colours stand side by side where they reach the same height and never in one plane.
      fins: (x, y, z, c, m = 0) => {
        put('HalfBlock', [4, 4, 1], [[0, 1, 0], [1, 0, 0]], [[1, 1, 0]], x, y, z - m, c);
        put('HalfBlock', [4, 4, 1], [[1, 1, 0], [0, 0, 0]], [[0, 1, 0]], x - 4, y, z - 1 + m, c);
        put('HalfBlock', [1, 4, 4], [[0, 1, 0], [0, 0, 1]], [[0, 1, 1]], x - 1 + m, y, z, c);
        put('HalfBlock', [1, 4, 4], [[0, 1, 1], [0, 0, 0]], [[0, 1, 0]], x - m, y, z - 4, c);
      },
    };
    return k;
  }

  // One crown 6 high: a cut stone, or in one colour also a bud with a small or a pointed top (their tops would share
  // planes with the undersides).
  function crown(k, r, x, y, z, c, t) {
    const w = c == t ? r() : 0;
    if (w < 0.4) return k.gem(0, 2, x, y, z, c, t);
    k.roof(0, x, y, z, c, true);
    w < 0.75 ? k.gables(x, y + 4, z, t) : k.peak(x, y + 2, z, t);
  }
  // A crown of several stones, one in the middle and n round it, each at its own place and height. All lie the same way:
  // so the white tops and the green undersides never share a plane.
  function cluster(k, r, n, wide, side, y, c, t) {
    k.gem(0, n > 2 ? 1 : 2, 0, y + 1, 0, c, t);
    const s = r.pick([-side, side]),
      round = [[wide, -s], [s, wide], [-wide, s], [-s, -wide]],
      first = r.int(0, 3),
      step = n > 2 ? 1 : r.int(1, 2);
    for (let i = 0; i < n; i++) {
      const [a, b] = round[(first + i * step) % 4];
      n > 2 ? k.gem(0, 2, a, y + ((i * 2 + first) % 3) - 1, b, c, t) : crown(k, r, a, y + ((i * 2 + first) % 3) - 1, b, c, t);
    }
  }
  // Each: (kit, r, c: the leaves, t: their tops, white in winter, b: the bark of thick trunks).
  const TREES = {
    TreeSmall(k, r, c, t) {
      k.stem(2);
      k.gem(0, 3, 0, 1, 0, c, t);
    },
    Tree(k, r, c, t) {
      const y = r.int(1, 2);
      k.stem(y + 2);
      crown(k, r, 0, y, 0, c, t);
    },
    TreeTall(k, r, c, t) {
      k.stem(4);
      k.gem(0, r.int(0, 1), 0, 2, 0, c, t);
    },
    // Two crowns, the lower one on a branch to the side.
    TreeBent(k, r, c, t) {
      k.stem(5);
      crown(k, r, 0, 4, 0, c, t);
      k.branch(3, 0);
      k.gem(0, 3, 0, 2, -3, c, t);
    },
    TreeBig(k, r, c, t, b) {
      k.trunk(0, 0, 0, b);
      cluster(k, r, 2, 2, 0, 2, c, t);
    },
    TreeHuge(k, r, c, t, b) {
      k.trunk(0, 0, 0, b);
      cluster(k, r, 4, 3, 1, 3, c, t);
    },
    TreeGiant(k, r, c, t, b) {
      k.trunk(0, 0, 0, b);
      k.trunk(0, 3, 0, b);
      cluster(k, r, 4, 4, 1, 5, c, t);
    },
    // The old trees of a wood, as high as a house: two storeys of crowns.
    TreeGrand(k, r, c, t, b) {
      for (const y of [0, 4, 8]) k.trunk(0, y, 0, b);
      cluster(k, r, 4, 4, 1, r.int(6, 7), c, t);
      k.gem(0, 1, 0, 11, 0, c, t);
    },
    PineGrand(k, r, c, t) {
      const n = r.int(3, 4);
      k.stem(4);
      for (let i = 0; i <= n; i++) k.fins(0, 4 + 3 * i, 0, i < n ? c : t, i % 2);
    },
    PineSmall(k, r, c, t) {
      k.stem(1);
      k.peak(0, 1, 0, t);
      if (c != t) k.gables(0, 0, 0, c);
    },
    Pine(k, r, c, t) {
      k.stem(2);
      k.gables(0, 1, 0, c);
      k.peak(0, 2, 0, t);
    },
    PineTall(k, r, c, t) {
      k.stem(2);
      k.fins(0, 2, 0, c);
      k.peak(0, 5, 0, t);
    },
    PineGiant(k, r, c, t) {
      k.stem(3);
      k.fins(0, 3, 0, c);
      k.fins(0, 6, 0, c, 1);
      k.peak(0, 9, 0, t);
    },
    // Four leaves that rise and fall, and a tuft in their middle.
    Palm(k, r, c) {
      const y = r.int(4, 6);
      k.stem(y + 1);
      k.gable(0, 0, y, -1, c);
      k.gable(0, -4, y, 0, c);
      k.gable(2, 0, y, 0, c);
      k.gable(2, -1, y, -4, c);
      k.gables(0, y, 0, c);
    },
    // A ribbed column that narrows to its top, with an arm or two.
    Cactus(k, r, c) {
      const y = r.int(2, 3);
      k.trunk(0, 0, 0, c);
      k.post(0, y, 0, c);
      k.post(0, y, 0, c, true);
      k.bar(-1, y - 1, 0, c);
      k.post(3, y - 1, 0, c);
      if (r.chance(0.5)) k.bar(-3, 3 - y, 0, c), k.post(-3, 3 - y, 0, c);
    },
    // A column whose ribs end one above the other, or a low rosette of leaves.
    CactusSmall(k, r, c) {
      if (r.chance(0.6)) return k.gables(0, 0, 0, c);
      k.post(0, 0, 0, c);
      k.post(-1, 0, 0, c, true);
      k.post(0, r.int(0, 1), 0, c, true);
      k.post(0, r.int(1, 2), -1, c);
    },
    Bush(k, r, c, t) {
      k.gables(0, 0, 0, c);
      k.gables(r.pick([-1, 1]), 1, 1, t);
    },
    BushBig(k, r, c, t) {
      k.gables(0, 0, 0, c);
      k.gables(2, 0, 1, c);
      k.gables(1, 1, -1, t);
    },
    BushSmall(k, r, c, t) {
      k.gables(0, 0, 0, t);
    },
    // A bare stem with two branches.
    TreeDead(k, r) {
      k.stem(5);
      k.branch(r.int(2, 3), 0);
      k.branch(4, r.int(1, 3));
    },
    // A fallen trunk, hollow.
    Log(k, r, c, t, b) {
      k.bar(-2, 0, 0, b);
      k.bar(-2, 0, 1, b);
      k.board(-2, 1, 0, b);
    },
    // Blades of grass and pebbles are far finer than the smallest block.
    Tuft() {},
    Pebbles() {},
  };
  // Rocks keep to 4 by 4 tiles, so that they find room at the foot of a cliff.
  const ROCKS = {
    RockSmall(k, r, c, t) {
      if (r.chance(0.5)) k.gable(0, -2, 0, -1, c), k.gable(0, -1, 0, 0, t);
      else k.corner(-2, 0, -2, 0, 0, c), k.gable(2, 0, 0, -2, t);
    },
    RockFlat(k, r, c, t) {
      k.corner(-2, 0, -2, 0, 0, c);
      k.corner(-2, 0, -2, 1, 1, t);
    },
    Rock(k, r, c, t) {
      const b = r.int(0, 1);
      k.crag(0, 0, 0, b, c, t);
      k.corner(-2, 0, -2, 1, 1 - b, t);
    },
    Rocks(k, r, c, t) {
      k.low(0, -2, 0, -2, r.int(0, 1), c);
      k.low(2, -2, 0, -2, r.int(0, 1), c);
      k.gable(0, -2, 1, 0, t);
    },
    Boulder(k, r, c, t) {
      const b = r.int(0, 1);
      k.crag(0, 0, 0, b, c, t);
      k.low(2, -2, 0, -2, 1 - b, t);
    },
  };
  // The nearest thing to a name that is not here: the longest one it begins with, else by what it sounds like.
  const ALL = { ...TREES, ...ROCKS };
  function nearest(name) {
    if (ALL[name]) return name;
    const begins = Object.keys(ALL).filter((n) => name.startsWith(n)).sort((a, b) => b.length - a.length)[0];
    if (begins) return begins;
    for (const [is, n] of [[/rock|stone|cliff/i, 'Rock'], [/pine|fir|spruce/i, 'Pine'], [/palm/i, 'Palm'], [/cact/i, 'Cactus'], [/bush|hedge|fern|shrub/i, 'Bush'], [/grass|reed|flower/i, 'Tuft']]) if (is.test(name)) return n;
    return 'Tree';
  }
  // colour: 1 as the season is, 2 snow on the tops, 3 sand or dry, 32 to 40 as it says.
  function make(name, colour, r) {
    const k = kit(),
      n = nearest(name),
      top = colour || GREY,
      body = top == WHITE ? (ROCKS[n] ? GREY : GREEN) : top == GREY && !ROCKS[n] ? GREEN : top;
    ALL[n](k, r, body, top == WHITE ? WHITE : body, body == BROWN ? BARK : BROWN);
    return k.parts;
  }

  root.TM.autodecoNature = { make, names: () => Object.keys(ALL) };
})();
