// The block browser in the editor's side panel: one for each surface, and one for the stock road blocks.
// Page only, loaded after tm_runtime.js.
// Keeps the game's own look: its navy surfaces, button colours, font and section headings.
(() => {
  const TABS = self.TM.data.tabs;
  // The new block kits in part.f order; their categories are 9 + f in the game's enum. Older tables had these five.
  const FAMILIES = self.TM.data.families ?? ['Plastic', 'Wood', 'Stadium', 'Ice', 'Water'];
  const ROAD = 'road'; // the stock blocks' browser; not a number, so it never meets a kit's f
  // The stock blocks, by their enum names: [tab, heading, [[name, label], ...]]. Tabs are the game's old categories.
  const ROAD_LAYOUT = [
    ['Gates', 'Start', [['Start', 'Start'], ['StartWide', 'Start, wide'], ['PlaneStart', 'Start on plane'], ['PlaneStartWide', 'Start on plane, wide']]],
    ['Gates', 'Checkpoint', [['Checkpoint', 'Checkpoint'], ['CheckpointWide', 'Checkpoint, wide'], ['PlaneCheckpoint', 'Checkpoint on plane'], ['PlaneCheckpointWide', 'Checkpoint on plane, wide']]],
    ['Gates', 'Finish', [['Finish', 'Finish'], ['FinishWide', 'Finish, wide'], ['PlaneFinish', 'Finish on plane'], ['PlaneFinishWide', 'Finish on plane, wide']]],
    ['Road', 'Straights', [['Straight', 'Straight'], ['StraightPillarBottom', 'Straight on pillar'], ['StraightPillarShort', 'Straight on short pillar']]],
    ['Road', 'Sharp turns', [['TurnSharp', 'Sharp turn'], ['TurnSharpPillarBottom', 'Sharp turn on pillar'], ['TurnSharpPillarShort', 'Sharp turn on short pillar']]],
    ['Road', 'Junctions', [
      ['IntersectionT', 'T junction'], ['IntersectionTPillarBottom', 'T junction on pillar'], ['IntersectionTPillarShort', 'T junction on short pillar'],
      ['IntersectionCross', 'Crossroads'], ['IntersectionCrossPillarBottom', 'Crossroads on pillar'], ['IntersectionCrossPillarShort', 'Crossroads on short pillar'],
      ['IntersectionY', 'Y junction'], ['IntersectionYLong', 'Y junction, long'],
    ]],
    ['Road', 'Slopes', [['SlopeUp', 'Slope up'], ['SlopeUpLong', 'Slope up, long'], ['SlopeDown', 'Slope down'], ['SlopeDownLong', 'Slope down, long'], ['Slope', 'Slope']]],
    ['Road', 'Steep slopes', [['SlopeUpVertical', 'Slope up to vertical'], ['SlopeToVertical', 'Slope to vertical']]],
    ['Road', 'Banked', [['StraightTilted', 'Banked straight'], ['ToTiltedLeft', 'To banked, left'], ['ToTiltedRight', 'To banked, right']]],
    ['Turns', 'Turns', [['TurnShort', 'Short turn'], ['TurnLong', 'Long turn'], ['TurnLong2', 'Long turn 2'], ['TurnLong3', 'Long turn 3']]],
    ['Turns', 'S-turns', [['TurnSLeft', 'S-turn, left'], ['TurnSRight', 'S-turn, right'], ['TurnSLongLeft', 'Long S-turn, left'], ['TurnSLongRight', 'Long S-turn, right']]],
    ['Turns', 'Turns onto wide road', [['TurnShortLeftWide', 'Short turn, left'], ['TurnShortRightWide', 'Short turn, right'], ['TurnLongLeftWide', 'Long turn, left'], ['TurnLongRightWide', 'Long turn, right']]],
    ['Turns', 'Banked turns', [['TurnShortTilted', 'Banked short turn'], ['TurnLongTilted', 'Banked long turn'], ['TurnLong2Tilted', 'Banked long turn 2'], ['TurnLong3Tilted', 'Banked long turn 3']]],
    ['Wide road', 'To wide road', [['ToWideMiddle', 'To wide, middle'], ['ToWideLeft', 'To wide, left'], ['ToWideRight', 'To wide, right'], ['ToWideDouble', 'To wide, double'], ['ToWideDiagonal', 'To wide, diagonal']]],
    ['Wide road', 'Straights and corners', [['StraightWide', 'Wide straight'], ['InnerCornerWide', 'Inner corner'], ['OuterCornerWide', 'Outer corner']]],
    ['Wide road', 'Slopes', [
      ['SlopeUpLeftWide', 'Slope up, left'], ['SlopeUpRightWide', 'Slope up, right'], ['SlopeUpLongLeftWide', 'Slope up long, left'], ['SlopeUpLongRightWide', 'Slope up long, right'],
      ['SlopeDownLeftWide', 'Slope down, left'], ['SlopeDownRightWide', 'Slope down, right'], ['SlopeDownLongLeftWide', 'Slope down long, left'], ['SlopeDownLongRightWide', 'Slope down long, right'],
      ['SlopeLeftWide', 'Slope, left'], ['SlopeRightWide', 'Slope, right'],
    ]],
    ['Wide road', 'Steep slopes', [['SlopeUpVerticalLeftWide', 'Slope up to vertical, left'], ['SlopeUpVerticalRightWide', 'Slope up to vertical, right'], ['SlopeToVerticalLeftWide', 'Slope to vertical, left'], ['SlopeToVerticalRightWide', 'Slope to vertical, right']]],
    ['Planes', 'Flat', [['Plane', 'Plane'], ['PlanePillarBottom', 'Plane on pillar'], ['PlanePillarShort', 'Plane on short pillar'], ['HalfPlane', 'Half plane'], ['QuarterPlane', 'Quarter plane'], ['PlaneCorner', 'Plane corner']]],
    ['Planes', 'Slopes', [
      ['PlaneSlopeUp', 'Slope up'], ['PlaneSlopeUpLong', 'Slope up, long'], ['PlaneSlopeDown', 'Slope down'], ['PlaneSlopeDownLong', 'Slope down, long'], ['PlaneSlope', 'Slope'],
      ['HalfPlaneSlopeBottomLeft', 'Half slope, bottom left'], ['HalfPlaneSlopeBottomRight', 'Half slope, bottom right'], ['HalfPlaneSlopeTopLeft', 'Half slope, top left'], ['HalfPlaneSlopeTopRight', 'Half slope, top right'],
    ]],
    ['Planes', 'Steep slopes', [['PlaneSlopeVerticalBottom', 'Vertical slope, bottom'], ['PlaneSlopeToVertical', 'Slope to vertical']]],
    ['Planes', 'Bridges', [['PlaneBridge', 'Bridge'], ['PlaneBridgeCorner', 'Bridge corner'], ['PlaneBridgeIntersectionT', 'Bridge T junction'], ['PlaneBridgeIntersectionCross', 'Bridge crossroads']]],
    ['Planes', 'Walls', [['PlaneWall', 'Wall'], ['PlaneWallCorner', 'Wall corner'], ['PlaneWallInnerCorner', 'Wall inner corner']]],
    ['Planes', 'Wall slopes', [
      ['PlaneWallSlopeLeft', 'Wall slope, left'], ['PlaneWallSlopeRight', 'Wall slope, right'],
      ['PlaneWallSlopeUpLeft', 'Wall slope up, left'], ['PlaneWallSlopeUpRight', 'Wall slope up, right'], ['PlaneWallSlopeDownLeft', 'Wall slope down, left'], ['PlaneWallSlopeDownRight', 'Wall slope down, right'],
      ['PlaneWallSlopeUpLongLeft', 'Wall slope up long, left'], ['PlaneWallSlopeUpLongRight', 'Wall slope up long, right'], ['PlaneWallSlopeDownLongLeft', 'Wall slope down long, left'], ['PlaneWallSlopeDownLongRight', 'Wall slope down long, right'],
    ]],
    ['Blocks', 'Blocks', [['Block', 'Block'], ['HalfBlock', 'Half block'], ['QuarterBlock', 'Quarter block'], ['BlockInnerCorner', 'Inner corner'], ['BlockOuterCorner', 'Outer corner']]],
    ['Blocks', 'Sloped edges', [
      ['BlockSlopedDown', 'Sloped down'], ['BlockSlopedDownInnerCorner', 'Sloped down, inner corner'], ['BlockSlopedDownOuterCorner', 'Sloped down, outer corner'],
      ['BlockSlopedUp', 'Sloped up'], ['BlockSlopedUpInnerCorner', 'Sloped up, inner corner'], ['BlockSlopedUpOuterCorner', 'Sloped up, outer corner'],
    ]],
    ['Blocks', 'Slopes', [
      ['BlockSlopeUp', 'Slope up'], ['BlockSlopeUpLong', 'Slope up, long'], ['BlockSlopeDown', 'Slope down'], ['BlockSlopeDownLong', 'Slope down, long'],
      ['HalfBlockSlopeBottomLeft', 'Half slope, bottom left'], ['HalfBlockSlopeBottomRight', 'Half slope, bottom right'], ['HalfBlockSlopeTopLeft', 'Half slope, top left'], ['HalfBlockSlopeTopRight', 'Half slope, top right'],
    ]],
    ['Blocks', 'Steep slopes', [
      ['BlockSlopeVerticalTop', 'Vertical slope, top'], ['BlockSlopeVerticalBottom', 'Vertical slope, bottom'], ['BlockSlopeToVertical', 'Slope to vertical'],
      ['BlockSlopeVerticalCornerTop', 'Vertical corner, top'], ['BlockSlopeVerticalCornerBottom', 'Vertical corner, bottom'],
      ['BlockSlopeVerticalInnerCornerTop', 'Vertical inner corner, top'], ['BlockSlopeVerticalInnerCornerBottom', 'Vertical inner corner, bottom'],
    ]],
    ['Blocks', 'Bridges', [['BlockBridge', 'Bridge'], ['BlockBridgeCorner', 'Bridge corner'], ['BlockBridgeIntersectionT', 'Bridge T junction'], ['BlockBridgeIntersectionCross', 'Bridge crossroads']]],
    ['Wall track', 'Walls', [['WallTrackBottom', 'Bottom'], ['WallTrackMiddle', 'Middle'], ['WallTrackTop', 'Top'], ['WallTrackSlopeToVertical', 'Slope to vertical']]],
    ['Wall track', 'Corners', [
      ['WallTrackBottomCorner', 'Bottom corner'], ['WallTrackMiddleCorner', 'Middle corner'], ['WallTrackTopCorner', 'Top corner'],
      ['WallTrackBottomInnerCorner', 'Bottom inner corner'], ['WallTrackInnerCorner', 'Inner corner'], ['WallTrackTopInnerCorner', 'Top inner corner'],
    ]],
    ['Wall track', 'Floor and ceiling', [
      ['WallTrackFloor', 'Floor'], ['WallTrackFloorCorner', 'Floor corner'], ['WallTrackFloorPlaneCorner', 'Floor to plane corner'],
      ['WallTrackCeiling', 'Ceiling'], ['WallTrackCeilingCorner', 'Ceiling corner'], ['WallTrackCeilingPlaneCorner', 'Ceiling to plane corner'],
    ]],
    ['Pillars', 'Pillars', [['PillarShort', 'Short'], ['PillarBottom', 'Bottom'], ['PillarMiddle', 'Middle'], ['PillarTop', 'Top'], ['PillarShortSlope', 'Short, on slope'], ['PillarTopSlope', 'Top, on slope']]],
    ['Pillars', 'Branches', [1, 2, 3, 4, 5].flatMap((k) => [['PillarBranch' + k, 'Branch ' + k], ['PillarBranch' + k + 'Bottom', 'Branch ' + k + ', bottom'], ['PillarBranch' + k + 'Middle', 'Branch ' + k + ', middle'], ['PillarBranch' + k + 'Top', 'Branch ' + k + ', top']])],
    ['Signs', 'Signs', [['SignArrowLeft', 'Arrow left'], ['SignArrowRight', 'Arrow right'], ['SignArrowUp', 'Arrow up'], ['SignArrowDown', 'Arrow down'], ['SignWarning', 'Warning'], ['SignWrongWay', 'Wrong way']]],
  ];
  // The road kit's blocks (the kits' shapes as stock road, family "RoadKit") share this browser: the ones on a tab of the
  // same name join the stock blocks there, the rest get the kit's own tabs after the stock ones.
  const ROAD_TABS = [...new Set(ROAD_LAYOUT.map((r) => r[0])), 'Open road', 'Platform', 'Walls and loops', 'Half-pipe', 'Pipes', 'Magnet', 'Effects', 'Vehicle gates', 'Connectors', 'Penalty grass', 'Other'];
  let stockParts = null; // stock id -> menu entry { i, f, t, s, l, o }, built on first use from the game's enum
  const stockPart = (cfg) => {
    if (!stockParts) {
      stockParts = new Map();
      let o = 0;
      for (const [t, s, list] of ROAD_LAYOUT)
        for (const [name, l] of list) {
          const i = self.TM.stockIds.get(name);
          if (i != null) stockParts.set(i, { i, f: ROAD, t, s, l, o: ++o });
        }
    }
    // A stock block missing from the layout still shows up, under Other.
    return stockParts.get(cfg.id) ?? { i: cfg.id, f: ROAD, t: 'Other', s: 'Other', l: 'Block ' + cfg.id, o: 1e9 };
  };
  const RECENT_KEY = 'better_editor_recent_parts';
  const RECENT_MAX = 12;
  let thumb = null; // set by the editor: (partId, img) => renders the thumbnail for the current environment
  let editor = null; // set by the editor: { select(id), click() }
  const panels = new Map(); // part-panel element -> its browser state
  const owner = new Map(); // part id -> { state, entry }

  // A grassy scenery rock has a bare twin (its table entry has bo = the grassy one's id), hidden from the menu. The
  // Scenery browser's grass toggle decides which one a pick places, the menu's thumbnails show that one.
  const GRASS_KEY = 'better_editor_rock_grass';
  let grass = (() => {
    try {
      return localStorage.getItem(GRASS_KEY) != '0';
    } catch {
      return true;
    }
  })();
  let bareOf = null, grassOf = null;
  const twins = () => {
    if (bareOf) return;
    bareOf = new Map();
    grassOf = new Map();
    for (const p of self.TM.data.parts) if (p.bo != null) (bareOf.set(p.bo, p.i), grassOf.set(p.i, p.bo));
  };
  const asGrassy = (id) => (twins(), grassOf.get(id) ?? id);
  const wanted = (id) => (twins(), grass ? asGrassy(id) : bareOf.get(id) ?? id);
  const toggles = [];

  // Random blocks: the dice first in each Scenery section picks one of the section's blocks, and a new one after each
  // block placed, until another block is picked. picking marks the editor selections that the dice (or the grass
  // toggle) makes, so they do not end it.
  let random = null; // { state, dice, label, ids: Set of grassy ids, last }
  let picking = false;
  const choose = (id) => {
    picking = true;
    try {
      editor?.select(id);
    } finally {
      picking = false;
    }
  };
  const DICE_IMG =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#241d4a" stroke-width="2.4" stroke-linejoin="round">' +
        '<path d="M32 8 56 21 32 34 8 21Z" fill="#f6f6f8"/><path d="M8 21 32 34 32 60 8 47Z" fill="#d6d6de"/><path d="M32 34 56 21 56 47 32 60Z" fill="#b7b8c4"/></g>' +
        '<g fill="#241d4a"><ellipse cx="32" cy="21" rx="4.6" ry="2.6"/><circle cx="15" cy="32.5" r="2.8"/><circle cx="25" cy="48.5" r="2.8"/>' +
        '<circle cx="38" cy="37.5" r="2.6"/><circle cx="44" cy="41" r="2.6"/><circle cx="50" cy="44.5" r="2.6"/></g></svg>',
    );
  const isScenery = (f) => FAMILIES[f] == 'Scenery';
  function addDice(state, s, part) {
    const b = document.createElement('button'),
      img = document.createElement('img');
    img.src = DICE_IMG;
    b.appendChild(img);
    const label = 'Random ' + part.s.toLowerCase();
    b.title = label + ': a new one after each you place';
    b.__tm = { dice: true, part: { o: -1 }, label, hay: ('random ' + part.s + ' ' + part.t).toLowerCase() };
    b.addEventListener('mouseenter', () => (state.name.textContent = b.title));
    b.addEventListener('mouseleave', () => (state.name.textContent = state.selected?.label ?? ''));
    b.addEventListener('click', () => {
      editor?.click();
      const ids = new Set([...s.grid.children].filter((c) => !c.__tm.dice).map((c) => c.__tm.part.i));
      if (random?.dice != b) endRandom();
      random ??= { state, dice: b, label, ids, last: null };
      random.ids = ids;
      b.classList.add('selected');
      pickRandom();
    });
    s.grid.insertBefore(b, s.grid.firstChild);
    s.dice = b;
  }
  function pickRandom() {
    if (!random) return;
    const l = [...random.ids].filter((id) => id != random.last);
    const id = l.length ? l[Math.floor(Math.random() * l.length)] : random.last;
    random.last = id;
    choose(wanted(id));
  }
  function endRandom() {
    if (!random) return;
    random.dice.classList.remove('selected');
    random = null;
  }
  let selectedId = null; // the block in hand, as the editor last reported it
  function grassToggle(head) {
    const b = document.createElement('button');
    b.className = 'tm-grass';
    b.textContent = 'Grass on rocks';
    b.addEventListener('click', () => {
      editor?.click();
      setGrass(!grass);
    });
    head.appendChild(b);
    toggles.push(b);
    paintToggles();
  }
  function paintToggles() {
    for (const b of toggles) {
      b.classList.toggle('on', grass);
      b.title = grass ? 'Rocks, boulders and formations come with grass on top. Click for bare rock.' : 'Rocks, boulders and formations come bare. Click for grass on top.';
    }
  }
  function setGrass(v) {
    grass = v;
    try {
      localStorage.setItem(GRASS_KEY, v ? '1' : '0');
    } catch {}
    paintToggles();
    twins();
    for (const st of panels.values())
      for (const e of st.entries)
        if (bareOf.has(e.part.i)) {
          e.image.removeAttribute('src');
          e.image.className = 'loading';
          seen.unobserve(e.button);
          seen.observe(e.button);
        }
    // The block in hand follows.
    if (selectedId != null && wanted(selectedId) != selectedId) choose(wanted(selectedId));
  }

  const css = document.createElement('style');
  css.textContent = `
.editor-ui > .side > .side-panel > .part-panel.tm { padding: 0; overflow: hidden; width: 372px; }
.editor-ui > .side > .side-panel > .part-panel.tm:not(.hidden) { display: inline-flex; flex-direction: column; }
.part-panel.tm .tm-head { flex: none; padding: 6px 6px 4px 6px; background-color: var(--surface-color); }
.part-panel.tm .tm-search { display: block; box-sizing: border-box; width: 100%; padding: 4px 8px; font: inherit; font-size: 20px; color: var(--text-color);
  background-color: var(--button-color); border: 2px solid rgb(38, 31, 88); outline: none; pointer-events: auto; }
.part-panel.tm .tm-search:focus { border-color: #fff; }
.part-panel.tm .tm-search::placeholder { color: var(--text-color); opacity: 0.55; }
.part-panel.tm .tm-title { font-size: 20px; line-height: 24px; margin: 0 2px 5px 2px; color: var(--text-color); }
.editor-ui > .side > .side-panel > .category-panel > button { position: relative; }
.editor-ui > .side > .side-panel > .category-panel > button > .tm-cat-label { position: absolute; left: 0; right: 0; bottom: 3px; font-size: 14px; line-height: 15px;
  text-align: center; color: #fff; text-shadow: 0 0 3px #000, 0 0 3px #000; pointer-events: none; white-space: nowrap; overflow: hidden; }
.part-panel.tm .tm-name { height: 22px; margin-top: 4px; font-size: 16px; line-height: 22px; color: var(--text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.part-panel.tm .tm-body { flex: 1; display: flex; min-height: 0; }
.part-panel.tm .tm-tabs { flex: none; width: 98px; padding: 2px; box-sizing: border-box; overflow-y: auto; scrollbar-width: thin; background-color: var(--surface-color); }
.editor-ui > .side > .side-panel .part-panel.tm .tm-tabs button { display: block; width: 100%; margin: 0 0 2px 0; padding: 7px 3px; font: inherit; font-size: 16px; line-height: 17px; text-align: left; color: var(--text-color); }
.editor-ui > .side > .side-panel .part-panel.tm .tm-tabs button.empty { display: none; }
.part-panel.tm .tm-list { flex: 1; min-width: 0; padding: 0 2px 8px 4px; overflow-x: hidden; overflow-y: scroll; scrollbar-width: thin; }
.part-panel.tm .tm-heading { margin: 8px 2px 4px 2px; padding-bottom: 1px; font-size: 15px; font-style: italic; color: var(--text-color); opacity: 0.8; border-bottom: 1px solid rgba(255, 255, 255, 0.7); }
.part-panel.tm .tm-grid { display: grid; grid-template-columns: repeat(3, 78px); gap: 2px; }
.editor-ui > .side > .side-panel .part-panel.tm .tm-grid button { margin: 0; }
.part-panel.tm .tm-none { padding: 14px 4px; font-size: 18px; color: var(--text-color); opacity: 0.75; }
.part-panel.tm .tm-group.off, .part-panel.tm .tm-grid button.off, .part-panel.tm .tm-heading.off { display: none; }
html.be-plain .editor-ui > .side > .side-panel > .category-panel > button.tm-ext, html.be-plain .editor-ui > .side > .side-panel .part-panel.tm .tm-tabs button.tm-ext,
html.be-plain .editor-side-toolbar-ui button.be-step, html.be-plain .be-as-tab, html.be-plain .be-as-tray, html.be-plain .be-as, html.be-plain .be-as-banner, html.be-plain .be-ad, html.be-plain .be-gps,
html.be-plain .be-cp-row.banner:not(.set), html.be-plain .be-cp-row.banner button:not(.keep) { display: none !important; }
.be-cp-row > span { color: var(--text-color); white-space: nowrap; }
.be-cp-row button:disabled { opacity: 0.35; }
.be-cp-row button { position: relative; }
.be-cp-row button > small { position: absolute; left: 0; right: 0; bottom: 1px; font-size: 10px; line-height: 11px; text-align: center; color: var(--text-color); pointer-events: none; }
.editor-ui > .side > .side-panel { position: relative; }
.editor-ui > .side > .side-panel > .color-panel.be-cp { position: absolute; right: 100%; bottom: 42px; width: 299px; height: auto; max-height: calc(100% - 100px); padding: 4px 6px 6px; background-color: var(--surface-color); overflow-y: auto; }
.color-panel.be-cp > .be-cp-row > span { display: block; margin: 2px 2px 3px; font-size: 16px; line-height: 20px; }
.color-panel.be-cp > .be-cp-row > div { display: grid; grid-template-columns: repeat(5, 55px); gap: 3px; }
.editor-ui > .side > .side-panel > .color-panel.be-cp button { width: 55px; height: 55px; margin: 0; padding: 1px; }
.editor-ui > .side > .side-panel > .color-panel.be-cp button > img { width: 100%; height: 100%; margin: 0; }
/* Nine in one row: a taller box would cover the middle of the view, where blocks are placed. */
.color-panel.be-cp > .be-cp-row.block > div { grid-template-columns: repeat(9, 30px); gap: 2px; }
.editor-ui > .side > .side-panel > .color-panel.be-cp > .be-cp-row.block button { width: 30px; height: 30px; }
.be-plain-note { position: absolute; left: calc(8px + var(--safe-area-left, 0px)); top: 158px; z-index: 3; max-width: min(560px, calc(100% - 480px)); padding: 5px 14px; font-size: 17px; line-height: 21px;
  color: var(--text-color); background-color: var(--surface-color); box-shadow: inset 0 -3px 0 #c98a1b; pointer-events: none; }
.part-panel.tm .tm-head { position: relative; }
.editor-ui > .side > .side-panel .part-panel.tm .tm-grass { position: absolute; top: 5px; right: 6px; margin: 0; padding: 2px 8px 2px 6px; font: inherit; font-size: 15px; line-height: 20px;
  color: var(--text-color); pointer-events: auto; }
.part-panel.tm .tm-grass::before { content: ''; display: inline-block; width: 13px; height: 13px; margin-right: 6px; vertical-align: -2px; border: 2px solid currentColor; box-sizing: border-box; }
.editor-ui > .side > .side-panel .part-panel.tm .tm-grass.on { background-color: #2f7a45; }
.part-panel.tm .tm-grass.on::before { background-color: #9be27a; box-shadow: inset 0 0 0 2px #2f7a45; }
.editor-ui > .side > .side-panel .part-panel.tm .tm-grid button[data-tm-limited] { position: relative; }
.part-panel.tm .tm-grid button[data-tm-limited]::after { content: 'LIMITED'; position: absolute; left: 0; top: 0; padding: 0 4px 0 3px; font-size: 11px; line-height: 14px; letter-spacing: 0.5px;
  color: #fff; background-color: #c8202a; box-shadow: inset 0 -2px 0 #8f1219; pointer-events: none; }
.part-panel.tm .tm-tabs button.tm-limited::after { content: 'LIMITED'; display: block; width: max-content; margin-top: 3px; padding: 0 4px 0 3px; font-size: 11px; line-height: 14px; letter-spacing: 0.5px;
  color: #fff; background-color: #c8202a; box-shadow: inset 0 -2px 0 #8f1219; }
@media (max-width: 860px) { .editor-ui > .side > .side-panel > .part-panel.tm { width: 292px; } .part-panel.tm .tm-grid { grid-template-columns: repeat(2, 78px); } }
`;
  document.head.appendChild(css);

  const loadRecent = () => {
    try {
      const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
      return Array.isArray(v) ? v.filter((id) => Number.isInteger(id)) : [];
    } catch {
      return [];
    }
  };
  const saveRecent = (l) => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(l));
    } catch {}
  };

  // Only draw thumbnails that are on screen: rendering every block up front would stall the menu.
  // Paused during a Test (tm_cull.js): the menu is hidden, and the browser checked its thousands of blocks every frame.
  const pausable = (cb) => {
    const io = new IntersectionObserver(cb),
      on = new Set();
    let paused = false;
    return {
      observe(e) {
        on.add(e);
        if (!paused) io.observe(e);
      },
      unobserve(e) {
        on.delete(e);
        io.unobserve(e);
      },
      pause(v) {
        if (v === paused) return;
        paused = v;
        if (v) io.disconnect();
        else for (const e of on) io.observe(e);
      },
    };
  };
  const seen = pausable((list) => {
    for (const it of list) {
      if (!it.isIntersecting) continue;
      const img = it.target.querySelector('img');
      if (img && !img.hasAttribute('src') && thumb) thumb(wanted(+it.target.dataset.tm), img);
    }
  });

  function build(panel, f) {
    const tabList = f == ROAD ? ROAD_TABS : TABS;
    panel.classList.add('tm');
    const head = document.createElement('div');
    head.className = 'tm-head';
    const title = document.createElement('div');
    title.className = 'tm-title';
    head.appendChild(title);
    const search = document.createElement('input');
    search.className = 'tm-search';
    search.type = 'text';
    search.placeholder = 'Search blocks';
    search.spellcheck = false;
    const name = document.createElement('div');
    name.className = 'tm-name';
    head.append(search, name);
    const body = document.createElement('div');
    body.className = 'tm-body';
    const tabs = document.createElement('div');
    tabs.className = 'tm-tabs';
    const list = document.createElement('div');
    list.className = 'tm-list';
    const none = document.createElement('div');
    none.className = 'tm-none';
    none.textContent = 'No blocks found';
    none.style.display = 'none';
    body.append(tabs, list);
    panel.append(head, body);
    if (isScenery(f)) grassToggle(head);

    const state = { f, panel, title, search, name, tabs, list, none, tab: tabList[0], groups: new Map(), tabButtons: new Map(), entries: [], selected: null, recentGroup: null };

    const tabButton = (t) => {
      const b = document.createElement('button');
      b.textContent = t;
      b.addEventListener('click', () => {
        search.value = '';
        setTab(state, t);
      });
      // tm-ext: no stock block on this tab (yet), so plain mode hides it.
      if (t != 'Recent') b.classList.add('empty', 'tm-ext');
      tabs.appendChild(b);
      state.tabButtons.set(t, b);
      return b;
    };
    state.tabButton = tabButton;
    tabButton('Recent');
    for (const t of tabList) tabButton(t);
    list.appendChild(none);
    // Stock headings in layout order, whatever order the game lists its blocks in.
    if (f == ROAD) for (const [t, s] of ROAD_LAYOUT) group(state, t, s);

    // Typing must not reach the editor's shortcuts (WASD moves the camera, R rotates, ...).
    for (const type of ['keydown', 'keyup', 'keypress']) search.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type == 'keydown' && e.key == 'Escape') {
        search.value = '';
        search.blur();
        applyFilter(state);
      }
    });
    search.addEventListener('input', () => applyFilter(state));
    panel.addEventListener('wheel', (e) => e.stopPropagation());
    panels.set(panel, state);
    return state;
  }

  function group(state, tab, sub) {
    let g = state.groups.get(tab);
    if (!g) {
      g = { el: document.createElement('div'), subs: new Map() };
      g.el.className = 'tm-group off';
      state.list.appendChild(g.el);
      state.groups.set(tab, g);
    }
    let s = g.subs.get(sub);
    if (!s) {
      const h = document.createElement('div');
      h.className = 'tm-heading';
      h.textContent = sub;
      const grid = document.createElement('div');
      grid.className = 'tm-grid';
      g.el.append(h, grid);
      s = { heading: h, grid };
      g.subs.set(sub, s);
    }
    return s;
  }

  function setTab(state, tab) {
    state.tab = tab;
    for (const [t, b] of state.tabButtons) b.classList.toggle('selected', t == tab);
    if (tab == 'Recent') fillRecent(state);
    applyFilter(state);
    state.list.scrollTop = 0;
  }

  function applyFilter(state) {
    const q = state.search.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    let shown = 0;
    if (state.recentGroup) state.recentGroup.classList.toggle('off', state.tab != 'Recent' || words.length > 0);
    if (state.tab == 'Recent' && !words.length) shown += state.recentCount ?? 0;
    for (const [t, g] of state.groups) {
      let any = false;
      for (const s of g.subs.values()) {
        let subAny = false;
        for (const b of s.grid.children) {
          const e = b.__tm;
          const match = !gone(e) && (words.length ? words.every((w) => e.hay.includes(w)) : t == state.tab);
          b.classList.toggle('off', !match);
          if (match) {
            subAny = true;
            shown++;
          }
        }
        s.heading.classList.toggle('off', !subAny);
        any = any || subAny;
      }
      g.el.classList.toggle('off', !any);
    }
    shown += fillOthers(state, words);
    state.none.textContent = state.tab == 'Recent' && !words.length ? 'Blocks you place show up here' : 'No blocks found';
    state.none.style.display = shown == 0 ? 'block' : 'none';
    for (const [t, b] of state.tabButtons) b.classList.toggle('selected', !words.length && t == state.tab);
  }

  // A search also lists what matches in the other categories (box gates live only under Stadium, so a search for
  // checkpoints from Plastic found none of them), under a heading per category after this one's own. Clicking one opens
  // its category with the same search and picks it there. At most OTHERS_MAX, so a short word stays quick.
  const OTHERS_MAX = 96;
  const catButtons = new Map(); // the game's category number -> its button in the category column
  const catOf = (st) => (st.f == ROAD || FAMILIES[st.f] == 'RoadKit' ? 1 : 9 + st.f);
  const lazyThumb = pausable((list) => {
    for (const it of list) if (it.isIntersecting) it.target.__tmLoad?.();
  });
  function fillOthers(state, words) {
    if (!state.others) {
      state.others = document.createElement('div');
      state.others.className = 'tm-group';
    }
    const g = state.others;
    for (const b of g.querySelectorAll('button')) lazyThumb.unobserve(b);
    g.textContent = '';
    state.list.appendChild(g); // after any heading added since
    if (!words.length) return 0;
    let n = 0;
    for (const st of panels.values()) {
      if (st == state || !catButtons.has(catOf(st))) continue;
      if (plain() && st.f != ROAD) continue;
      const hits = st.entries.filter((e) => !gone(e) && words.every((w) => e.hay.includes(w)));
      if (!hits.length || n >= OTHERS_MAX) continue;
      const h = document.createElement('div');
      h.className = 'tm-heading';
      h.textContent = 'In ' + SURFACE_NAMES[st.f == ROAD ? ROAD : st.f] + ' blocks';
      const grid = document.createElement('div');
      grid.className = 'tm-grid';
      for (const e of hits.slice(0, OTHERS_MAX - n)) {
        const b = document.createElement('button'),
          img = document.createElement('img'),
          orig = e.image;
        img.className = 'loading';
        b.__tmLoad = () => {
          b.__tmLoad = null;
          const copy = () => {
            img.src = orig.src;
            img.className = '';
          };
          if (orig.getAttribute('src')) copy();
          else {
            orig.addEventListener('load', copy, { once: true });
            thumb?.(wanted(e.part.i), orig);
          }
        };
        b.appendChild(img);
        e.part.lt && (b.dataset.tmLimited = '1');
        b.title = e.label;
        b.addEventListener('mouseenter', () => (state.name.textContent = e.label));
        b.addEventListener('click', () => {
          const q = state.search.value;
          catButtons.get(catOf(st)).click();
          st.search.value = q;
          applyFilter(st);
          e.button.click();
        });
        grid.appendChild(b);
        lazyThumb.observe(b);
        n++;
      }
      g.append(h, grid);
    }
    return n;
  }

  function fillRecent(state) {
    if (!state.recentGroup) {
      state.recentGroup = document.createElement('div');
      state.recentGroup.className = 'tm-group off';
      state.list.insertBefore(state.recentGroup, state.none.nextSibling);
    }
    const g = state.recentGroup;
    g.textContent = '';
    const grid = document.createElement('div');
    grid.className = 'tm-grid';
    grid.style.marginTop = '6px';
    let n = 0;
    for (const id of loadRecent()) {
      const o = owner.get(id);
      if (!o || o.state != state || gone(o.entry)) continue;
      const src = o.entry.button;
      const b = document.createElement('button');
      const img = document.createElement('img');
      const orig = o.entry.image;
      if (orig.getAttribute('src')) img.src = orig.src;
      else {
        img.className = 'loading';
        thumb?.(wanted(id), orig);
        const copy = () => {
          img.src = orig.src;
          img.className = '';
        };
        orig.addEventListener('load', copy, { once: true });
      }
      b.appendChild(img);
      o.entry.part.lt && (b.dataset.tmLimited = '1');
      b.title = o.entry.label;
      b.addEventListener('click', () => src.click());
      b.addEventListener('mouseenter', () => (state.name.textContent = o.entry.label));
      grid.appendChild(b);
      n++;
    }
    state.recentCount = n;
    g.appendChild(grid);
  }

  // ---- Plain mode -------------------------------------------------------------------------------------------------
  // Not So Weekly Shorts' "Turn off Better Editor": the editor keeps its tools (Select, cut and copy, the driving line,
  // Test from a checkpoint) but offers nothing a stock PolyTrack2 code cannot carry, so the track's code still loads in
  // the main game. Gone while it is on: every new block (the surface categories and the Road browser's kit shapes),
  // the fine grid step and the 45 degree step (112.bundle.js), checkpoint colours, Royale spawn picks (tm_select.js),
  // Assets and Auto deco, which place new blocks. A track that already has such things keeps them, with a note.
  const plain = () => !!self.__bePlain;
  const gone = (e) => plain() && e.part.f != ROAD;
  let plainNote = null,
    plainTimer = null;
  function checkPlainNote() {
    let ext = false;
    try {
      ext = plain() && !!self.__beCupEditor?.scene().getTrackData().hasExtendedParts();
    } catch {}
    const root = ext ? document.querySelector('#ui > .editor-ui') : null;
    if (!root) return void (plainNote?.remove(), (plainNote = null));
    if (plainNote?.parentNode == root) return;
    plainNote?.remove();
    plainNote = document.createElement('div');
    plainNote.className = 'be-plain-note';
    plainNote.textContent = "This track has Better Editor blocks or turns, so its code won't load in the main game. Turn Better Editor on to change them.";
    root.appendChild(plainNote);
  }
  function setPlain(v) {
    v = !!v;
    if (plain() == v) return;
    self.__bePlain = v;
    document.documentElement.classList.toggle('be-plain', v);
    if (v) {
      endRandom();
      try {
        self.__beGridPlain?.();
        self.__beTurnPlain?.();
      } catch (e) {
        console.warn('plain mode:', e);
      }
      // A new block in hand, or a surface's browser left open, gives way to the stock straight.
      const o = selectedId != null ? owner.get(asGrassy(selectedId)) : null;
      const open = [...panels.values()].some((st) => st.f != ROAD && FAMILIES[st.f] != 'RoadKit' && !st.panel.classList.contains('hidden'));
      if (open || (o ? gone(o.entry) : selectedId != null && self.TM.isTM(selectedId))) {
        const id = self.TM.stockIds.get('Straight');
        try {
          id != null && self.__beCupEditor?.choose(id);
        } catch (e) {
          console.warn('plain mode:', e);
        }
      }
      // A checkpoint colour in hand goes back to its ground's; picking the block again repaints its colour buttons.
      try {
        self.__beCupEditor?.plainColour() && selectedId != null && choose(selectedId);
      } catch (e) {
        console.warn('plain mode:', e);
      }
    }
    for (const st of panels.values()) {
      if (v && st.f == ROAD && st.tab != 'Recent' && st.tabButtons.get(st.tab)?.classList.contains('tm-ext')) {
        st.search.value = '';
        setTab(st, ROAD_TABS[0]);
      } else {
        if (st.tab == 'Recent') fillRecent(st);
        applyFilter(st);
      }
    }
    clearInterval(plainTimer);
    plainTimer = v ? setInterval(checkPlainNote, 1500) : null;
    checkPlainNote();
    self.dispatchEvent(new CustomEvent('be-plain', { detail: v }));
  }

  const SURFACE_NAMES = { ...FAMILIES.map((n) => (n == 'RoadKit' ? 'Road' : n)), [ROAD]: 'Road' };
  // Category names under the editor's icons. Stock categories by their enum number, -1 is the eraser, kits from 9.
  const CATEGORY_NAMES = { '-1': 'Erase', 0: 'Start & gates', 1: 'Road', 2: 'Turns', 3: 'Wide road', 4: 'Planes', 5: 'Blocks', 6: 'Wall track', 7: 'Pillars', 8: 'Signs' };
  FAMILIES.forEach((n, f) => (CATEGORY_NAMES[9 + f] = n));
  // Limited (part.lt): an event's block, marked in the menu with a LIMITED tag on its square and its tab.
  const describe = (p) => {
    if (!p.b) return SURFACE_NAMES[p.f] + ': ' + p.l;
    const size = (a) => Math.round((p.b[1][a] - p.b[0][a]) / 5) || 1;
    return SURFACE_NAMES[p.f] + ': ' + p.l + ' (' + Math.max(1, Math.round(size(0) / 4)) + 'x' + Math.max(1, Math.round(size(2) / 4)) + ', ' + size(1) + ' high)' + (p.lt ? ', limited' : '');
  };

  // A checkpoint's colour choices, for its panel in the block menu and for the Select tool: one row for the ground, one
  // for the banner, and a third for blocks that also come in the Block colours. Each click changes its own row only
  // (tm_runtime.js cpPair). There is no id for a Block colour under a coloured banner, so with the one the other can't be
  // clicked. host: an empty element, filled the first time paint(colour) is called; slots: the part's colour slots;
  // o.pick(colour): a click; o.thumb(slot): a promise of the part's picture in that colour slot; o.cls: the buttons'
  // class. Every button shows the block as a click on it would leave it, so a new ground redraws the banners and back.
  const GROUNDS = ['Default', 'Summer', 'Winter', 'Desert'];
  const BLOCK_NAMES = ['Black', 'Red', 'Brown', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Dark brown']; // ids 32 to 40
  const cpShown = new Map(); // a filled panel -> draws its pictures again (the map's environment changed)
  function cpRows(host, slots, o) {
    const TM = self.TM;
    let now = 0,
      list = null; // [{ kind, c, b, r, im, title }]
    const pics = new Map(); // colour slot -> promise of its picture
    const env = () => self.__beCupEditor?.select?.envColor?.() ?? 1;
    function picture(im, color) {
      const e = env(),
        slot = TM.cpSlot(color || e, e);
      if (im.beSlot === slot) return;
      im.beSlot = slot;
      if (!im.hasAttribute('src')) im.className = 'loading';
      if (!pics.has(slot)) pics.set(slot, o.thumb(slot));
      pics
        .get(slot)
        .then((u) => im.beSlot === slot && ((im.src = u), (im.className = '')))
        .catch(() => (pics.delete(slot), im.beSlot === slot && (im.beSlot = null)));
    }
    host.classList.add('be-cp');
    function fill() {
      list = [];
      const row = (kind, name, ids, title, to) => {
        const r = host.appendChild(document.createElement('div')),
          box = document.createElement('div');
        r.className = 'be-cp-row ' + kind;
        r.appendChild(document.createElement('span')).textContent = name;
        r.appendChild(box);
        for (const c of ids) {
          const b = box.appendChild(document.createElement('button')),
            im = b.appendChild(document.createElement('img'));
          b.className = o.cls ?? '';
          b.setAttribute('aria-label', name + ': ' + title(c));
          b.addEventListener('mousedown', (e) => e.stopPropagation());
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            const v = to(c);
            paint(v);
            o.pick(v);
          });
          if ('ground' == kind && !c) b.appendChild(document.createElement('small')).textContent = 'Default';
          list.push({ kind, c, b, r, im, title: title(c) });
        }
      };
      const have = [...slots.keys()];
      row('ground', 'Ground', [0, 1, 2, 3].filter((c) => !c || slots.has(c)), (c) => GROUNDS[c], (c) => TM.cpPair(c, TM.cpBanner(now)));
      row('banner', 'Banner', [0, ...TM.CP_COLORS.map((c) => c.id)], (c) => (c ? TM.cpName(c) : 'Yellow'), (c) => TM.cpPair(TM.cpGround(now), c));
      const blocks = have.filter((c) => c >= 32 && c < 32 + BLOCK_NAMES.length);
      if (blocks.length) row('block', 'Block color', blocks, (c) => BLOCK_NAMES[c - 32], (c) => c);
    }
    function paint(color) {
      if (!list) fill();
      for (const h of cpShown.keys()) h.isConnected || cpShown.delete(h);
      cpShown.set(host, () => paint(now));
      now = color;
      const banner = TM.cpBanner(now),
        ground = TM.cpGround(now);
      for (const { kind, c, b, r, im, title } of list) {
        const on = 'banner' == kind ? c == banner : c == ground,
          off = 'banner' == kind ? !!c && ground > 3 : 'block' == kind && !!banner;
        // A Block colour has no coloured banners: those stay on the map's own ground.
        picture(im, 'banner' == kind ? TM.cpPair(c && ground > 3 ? 0 : ground, c) : 'ground' == kind ? TM.cpPair(c, banner) : c);
        b.classList.toggle('selected', on);
        b.disabled = off;
        b.title = off ? ('banner' == kind ? 'Not with a block color' : 'Only with a yellow banner') : title;
        // Plain mode shows no banner colours, but for the one that a block already has, and yellow to take it off.
        if ('banner' == kind) (b.classList.toggle('keep', on || !c), r.classList.toggle('set', !!banner));
      }
    }
    return { paint };
  }

  self.TM.ui = {
    cpRows,
    // Whether a Test hides the menu: its thumbnails need no watching then.
    pause(v) {
      seen.pause(v);
      lazyThumb.pause(v);
    },
    setThumbnailRenderer(fn) {
      thumb = fn;
    },
    setEditor(o) {
      editor = o;
    },
    stockPart,
    add(panel, button, image, part) {
      // A hidden block (part.h) still loads on tracks and the pipette can pick it, but the menu does not offer it. It
      // still gets an entry so the editor leaves its thumbnail undrawn and onSelect knows it (a rock's bare twin).
      if (part.h) {
        button.__tm = { part, button, image, hidden: true };
        return;
      }
      const state = panels.get(panel) ?? build(panel, part.f);
      if (!state.title.textContent) state.title.textContent = SURFACE_NAMES[part.f] + ' blocks';
      const s = group(state, part.t, part.s);
      // A tab the table's list does not name still gets a button, at the end, so its blocks can be reached.
      const tabBtn = state.tabButtons.get(part.t) ?? state.tabButton(part.t);
      tabBtn.classList.remove('empty');
      part.f == ROAD && tabBtn.classList.remove('tm-ext');
      const label = describe(part);
      const entry = { part, button, image, label, hay: (part.l + ' ' + part.s + ' ' + part.t + (part.lt ? ' limited' : '')).toLowerCase() };
      // (a data attribute on the square: the editor rewrites a block button's class when the selection changes)
      if (part.lt) ((button.dataset.tmLimited = '1'), tabBtn.classList.add('tm-limited'));
      button.__tm = entry;
      button.dataset.tm = part.i;
      button.title = label;
      button.addEventListener('mouseenter', () => (state.name.textContent = label));
      button.addEventListener('mouseleave', () => (state.name.textContent = state.selected?.label ?? ''));
      // Stock blocks keep their layout order inside a heading; surface blocks arrive in order already.
      const next = part.o == null ? null : [...s.grid.children].find((b) => b.__tm.part.o > part.o);
      s.grid.insertBefore(button, next ?? null);
      s.heading.classList.remove('off'); // a heading made ahead of its blocks was hidden as empty
      if (isScenery(part.f) && !s.dice && s.grid.children.length >= 2) addDice(state, s, part);
      state.entries.push(entry);
      owner.set(part.i, { state, entry });
      seen.observe(button);
      if (state.entries.length == 1) setTab(state, part.t);
      // Plain mode: the new blocks stay out of sight as they arrive.
      else if (plain() && !state.refilter) ((state.refilter = true), queueMicrotask(() => ((state.refilter = false), applyFilter(state))));
    },
    // Keeps the visible tab on the selected block, including when the pipette picks one from the track.
    onSelect(part) {
      if (!picking) endRandom();
      selectedId = part?.i ?? null;
      if (!part) return;
      // The grass toggle decides between a rock and its bare twin, however it was picked (a menu click, the pipette).
      if (!picking && wanted(part.i) != part.i) queueMicrotask(() => selectedId == part.i && choose(wanted(part.i)));
      const o = owner.get(asGrassy(part.i));
      if (!o) return;
      const { state, entry } = o;
      if (random) {
        // The dice stays the selected square; the name says what it picked.
        entry.button.classList.remove('selected');
        state.selected = { label: random.label + ': ' + entry.part.l };
        state.name.textContent = state.selected.label;
        return;
      }
      entry.button.classList.add('selected'); // a bare twin shows as its grassy square
      state.selected = entry;
      state.name.textContent = entry.label;
      const visible = !entry.button.classList.contains('off');
      if (!visible && state.tab != 'Recent') {
        state.search.value = '';
        setTab(state, part.t);
      }
      if (!entry.button.classList.contains('off')) entry.button.scrollIntoView({ block: 'nearest' });
    },
    // Draws a block's menu thumbnail into img (the one shown for this environment); false if the menu has no such block.
    thumbInto(id, img) {
      const o = owner.get(asGrassy(id));
      if (!o || !thumb) return false;
      const orig = o.entry.image;
      const copy = () => {
        img.src = orig.src;
        img.className = '';
      };
      if (orig.getAttribute('src')) copy();
      else {
        img.className = 'loading';
        orig.addEventListener('load', copy, { once: true });
        thumb(wanted(o.entry.part.i), orig);
      }
      return true;
    },
    // Called when a block is actually placed.
    onPlaced(id) {
      id = asGrassy(id);
      // Random: the next block, once this placement is done.
      if (random?.ids.has(id)) queueMicrotask(pickRandom);
      if (!owner.has(id)) return;
      const l = loadRecent().filter((x) => x != id);
      l.unshift(id);
      l.length = Math.min(l.length, RECENT_MAX);
      saveRecent(l);
      const o = owner.get(id);
      if (o && o.state.tab == 'Recent') {
        fillRecent(o.state);
        applyFilter(o.state);
      }
    },
    // Both blocks come from the same dice: dragging over one tile places once, not again for every new pick.
    sameKind(a, b) {
      return !!random && random.ids.has(asGrassy(a)) && random.ids.has(asGrassy(b));
    },
    // The Select tool's grass toggle: the other one of a rock and its bare twin (null if it has none).
    grassTwin(id) {
      twins();
      return bareOf.get(id) ?? grassOf.get(id) ?? null;
    },
    isBare(id) {
      twins();
      return grassOf.has(id);
    },
    // Environment changed: stock code cleared the images, draw whatever is on screen again.
    refresh() {
      for (const [h, again] of cpShown) h.classList.contains('hidden') || again(); // not offsetParent: the track settings hide the whole menu
      for (const st of panels.values())
        for (const e of st.entries) {
          seen.unobserve(e.button);
          seen.observe(e.button);
        }
    },
    setPlain,
    labelCategory(button, category) {
      catButtons.set(+category, button);
      // Plain mode hides the surface categories; the road kit's blocks share the stock Road browser.
      +category >= 9 && FAMILIES[category - 9] != 'RoadKit' && button.classList.add('tm-ext');
      const name = CATEGORY_NAMES[category];
      if (!name || button.querySelector('.tm-cat-label')) return;
      const l = document.createElement('span');
      l.className = 'tm-cat-label';
      l.textContent = name;
      button.appendChild(l);
      button.title = name;
    },
    // The placement ghost for a new block: its own colours, slightly see-through, with the editor's
    // valid / blocked colour mixed in as a glow (it shares that colour object, so it follows it live).
    ghostMaterial(three, stockGhost) {
      const m = new three.G_z({ vertexColors: true, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -0.3, depthWrite: false });
      m.emissive = stockGhost.color;
      m.emissiveIntensity = 0.15;
      return m;
    },
    skipEager(entry) {
      if (!entry.button.__tm) return false;
      entry.image.removeAttribute('src');
      entry.image.className = 'loading';
      return true;
    },
  };
})();
