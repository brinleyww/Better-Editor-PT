// The Select tool of the track editor: a click on a placed block selects it, and a click on the same spot again selects
// the next block overlapping there (two blocks in the same tile, or z-fighting on one surface). The selected block can
// be deleted, turned, moved, recoloured or taken in hand, each one undo step.
// 112.bundle.js opens it with the editor (TM.select.open) and gives it the editor's side through self.__beCupEditor.select.
(() => {
  self.TM = self.TM || {};
  const SIZE = 5; // world units per tile (the editor's partSize)
  const BLUE = 0x46c8ff;
  const SAME_SPOT = 10; // px: a click this close to the last one picks the next block there
  const COPLANAR = 0.5; // world units: hits this close behind the nearest one are on the same surface

  let ed = null; // { ctx, three, camera }
  let on = false; // the Select tool is in the editor's hand
  let sel = null; // the selected part: the track's own record of it
  let cands = []; // the parts the last click could pick, nearest first
  let last = null; // where the last click was, screen px
  let btn = null, ui = null, css = null, raf = 0;
  let mark = null, hoverMark = null; // three.js objects drawing the selection and the block under the cursor
  let ray = null, probe = null, hits = [];
  let mouse = null, hoverDirty = false, hoverNext = 0, down = null;
  let msgTimer = 0;
  const thumbs = new Map(); // "id|colour" -> image url

  const E = () => self.__beCupEditor;
  const api = () => E()?.select;
  const placed = () => E()?.scene().__bePlaced() ?? [];
  const idOf = (p) => p.trackPartData.configuration.id;
  const desc = (p) => ({
    id: idOf(p),
    x: p.x,
    y: p.y,
    z: p.z,
    rotation: p.rotation,
    rotationAxis: p.rotationAxis,
    color: p.color,
    checkpointOrder: p.checkpointOrder,
    startOrder: p.startOrder,
  });
  const same = (a, b) =>
    idOf(a) == b.id && a.x == b.x && a.y == b.y && a.z == b.z && a.rotation == b.rotation && a.rotationAxis == b.rotationAxis && a.color == b.color;
  // The mesh a part is drawn with: Default colour is the environment's own, a checkpoint colour's depends on its ground.
  const geometryOf = (p) => p.trackPartData.colors.get(0 == p.color ? api().envColor() : self.TM.cpSlot(p.color, api().envColor()))?.geometry ?? null;

  // ---- Picking ---------------------------------------------------------------------------------------------------

  // Every placed part the ray from this screen point goes through, nearest first, with where it first hits.
  function hitsAt(cx, cy) {
    const T = ed.three,
      cv = ed.ctx.canvas,
      b = cv.getBoundingClientRect(),
      locked = self.__beCursorLock?.locked();
    ray ??= new T.tBo();
    probe ??= new T.eaF(undefined, new T.V9B({ side: T.$EB }));
    probe.matrixAutoUpdate = !1;
    ray.setFromCamera(locked ? new T.I9Y(0, 0) : new T.I9Y(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1), ed.camera());
    const out = [];
    for (const p of placed()) {
      const g = geometryOf(p);
      if (!g) continue;
      probe.geometry = g;
      probe.matrixWorld.copy(p.matrix);
      hits.length = 0;
      probe.raycast(ray, hits);
      if (!hits.length) continue;
      let h = hits[0];
      for (const o of hits) o.distance < h.distance && (h = o);
      out.push({ p, d: h.distance, at: h.point.clone() });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  // Where this screen point aims: the nearest block's surface, else the level at height y. { at, dir, part }, or null.
  function aim(cx, cy, y) {
    const h = hitsAt(cx, cy)[0],
      dir = ray.ray.direction.clone();
    if (h) return { at: h.at, dir, part: h.p };
    const o = ray.ray.origin,
      t = (y - o.y) / dir.y;
    return t > 0 && Number.isFinite(t) ? { at: o.clone().add(dir.clone().multiplyScalar(t)), dir, part: null } : null;
  }

  // What a click here could select, nearest first: the nearest block, the ones z-fighting with it, and every block that
  // shares the tile the click went into (so a block hidden inside another can be reached too).
  function candidatesAt(cx, cy) {
    const h = hitsAt(cx, cy);
    if (!h.length) return [];
    const first = h[0],
      into = first.at.clone().add(ray.ray.direction.clone().multiplyScalar(0.05)),
      cell = [Math.floor(into.x / SIZE), Math.floor(into.y / SIZE), Math.floor(into.z / SIZE)], // tile x covers [5x, 5x + 5)
      sc = E().scene(),
      inCell = new Set();
    for (const [a, b, c] of self.TM.tileCells(...cell))
      for (const d of sc.getPartsAt(a, b, c)) for (const p of placed()) same(p, d) && inCell.add(p);
    const out = h.filter((o) => o.d <= first.d + COPLANAR || inCell.has(o.p)).map((o) => o.p);
    for (const p of inCell) out.includes(p) || out.push(p);
    return out;
  }

  function onDown(e) {
    down = e.button == 0 && active() && e.target === ed.ctx.canvas ? { x: e.clientX, y: e.clientY } : null;
  }
  function onClick(e) {
    if (!down || !active() || e.target !== ed.ctx.canvas) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6) return; // a drag turned the camera
    const c = candidatesAt(e.clientX, e.clientY),
      again = last && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= SAME_SPOT;
    last = { x: e.clientX, y: e.clientY };
    cands = c;
    if (!c.length) return select(null);
    const i = again && sel ? c.indexOf(sel) : -1;
    select(c[i >= 0 ? (i + 1) % c.length : 0]);
  }

  // ---- Showing it ------------------------------------------------------------------------------------------------

  function dropMark(m) {
    if (!m) return;
    m.parent?.remove(m);
    for (const o of m.children) o.geometry !== m.userData.shared && o.geometry.dispose();
    for (const o of m.children) o.material.dispose();
  }
  // A see-through overlay on the part's own mesh (drawn over it, so it wins any z-fight), and its box drawn through
  // everything in front of it.
  function makeMark(p, fill, color = BLUE) {
    const T = ed.three,
      g = geometryOf(p);
    if (!g) return null;
    g.boundingBox ?? g.computeBoundingBox();
    const { min: a, max: b } = g.boundingBox,
      c = [
        [a.x, a.y, a.z], [b.x, a.y, a.z], [b.x, a.y, b.z], [a.x, a.y, b.z],
        [a.x, b.y, a.z], [b.x, b.y, a.z], [b.x, b.y, b.z], [a.x, b.y, b.z],
      ],
      pts = [];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]])
      pts.push(new T.Pq0(...c[i]), new T.Pq0(...c[j]));
    const box = new T.DXC(new T.LoY().setFromPoints(pts), new T.mrM({ color, transparent: !0, opacity: fill ? 0.9 : 0.55, depthTest: !1 }));
    box.renderOrder = 1000;
    const m = new T.YJl();
    m.matrixAutoUpdate = !1;
    m.matrix.copy(p.matrix);
    m.add(box);
    if (fill) {
      const o = new T.eaF(
        g,
        new T.V9B({ color, transparent: !0, opacity: 0.4, depthWrite: !1, polygonOffset: !0, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
      );
      o.renderOrder = 999;
      m.add(o);
      m.userData.shared = g;
    }
    m.visible = !0;
    ed.ctx.scene.add(m);
    return m;
  }
  function redraw() {
    dropMark(mark);
    mark = sel ? makeMark(sel, !0) : null;
    paint();
  }

  // ---- Editing ---------------------------------------------------------------------------------------------------

  // Takes exactly this part off the track. deleteSpecificPart removes the first part with its id, place and turn, so
  // a twin in another colour that comes before it in the track's list is moved behind it first.
  function removeExact(p) {
    const sc = E().scene(),
      list = sc.__bePlaced(),
      i = list.indexOf(p),
      d = desc(p);
    if (i < 0) return null;
    const twin = list.slice(0, i).some((q) => idOf(q) == d.id && q.x == d.x && q.y == d.y && q.z == d.z && q.rotation == d.rotation && q.rotationAxis == d.rotationAxis);
    twin && (list.splice(i, 1), list.unshift(p));
    return sc.deleteSpecificPart(d.id, d.x, d.y, d.z, d.rotation, d.rotationAxis) && d;
  }
  function aboveGround(n) {
    let ok = !0;
    E().types().getPart(n.id).configuration.tiles.rotated(n.rotation, n.rotationAxis).forEach((dx, dy) => n.y + dy < 0 && (ok = !1));
    return ok;
  }
  // The selected part again with some of its fields changed, as one undo step; the selection follows it.
  function change(fields, why) {
    if (!sel) return;
    const n = { ...desc(sel), ...fields };
    if (!aboveGround(n)) return say(why ?? 'It would go below the ground');
    if (self.__beCupLock?.refuse(n.id)) return;
    const sc = E().scene(),
      from = self.TM.spawnKey(sel.x, sel.y, sel.z),
      spawn = sel.checkpointOrder != null && !!sc.__beSpawns?.has(from);
    const r = removeExact(sel);
    if (!r) return select(null);
    // A Royale spawn checkpoint stays one where it goes.
    spawn && (sc.__beSpawns.delete(from), sc.__beSpawns.add(self.TM.spawnKey(n.x, n.y, n.z)));
    sc.setPart(n.x, n.y, n.z, n.id, n.rotation, n.rotationAxis, n.color, n.checkpointOrder, n.startOrder);
    const list = sc.__bePlaced();
    sel = list[list.length - 1];
    api().sound();
    E().commit([r], [n]);
    cands = [];
    redraw();
  }
  // A new colour for the selection. A joined checkpoint is one checkpoint, so every piece of it takes the colour (one
  // undo step); a piece that doesn't have the colour keeps its own.
  function recolour(c) {
    if (!sel || sel.color == c) return;
    if (!joinOf(sel)) return change({ color: c });
    if (self.__beCupLock?.refuse(idOf(sel))) return;
    const all = placed()
        .filter((p) => joinOf(p))
        .map((p) => ({ ...desc(p), ref: p })),
      start = all.find((q) => q.ref === sel);
    if (!start) return;
    const group = self.TM.joinGroup(all, start, !0).filter((q) => q.color != c && (0 == c || self.TM.cpHas(q.ref.trackPartData.colors, c))),
      sc = E().scene(),
      at = desc(sel),
      removed = [],
      added = [];
    for (const q of group) {
      const r = removeExact(q.ref);
      if (!r) continue;
      const n = { ...r, color: c };
      sc.setPart(n.x, n.y, n.z, n.id, n.rotation, n.rotationAxis, n.color, n.checkpointOrder, n.startOrder);
      removed.push(r);
      added.push(n);
    }
    if (!added.length) return;
    sel = placed().find((p) => idOf(p) == at.id && p.x == at.x && p.y == at.y && p.z == at.z && p.rotation == at.rotation && p.rotationAxis == at.rotationAxis) ?? null;
    api().sound();
    E().commit(removed, added);
    cands = [];
    redraw();
  }
  function remove() {
    if (!sel) return;
    const r = removeExact(sel);
    r && (api().sound(), E().commit([r], []));
    select(null);
  }
  function turn() {
    sel && change({ rotation: self.TM.nextTurn(sel.rotation, !!self.__beRot45) });
  }
  // dir: 'left', 'right', 'away', 'near' (along the grid axis closest to the camera's view), 'up' or 'down'.
  function move(dir) {
    if (!sel) return;
    const up = 'up' == dir || 'down' == dir,
      s = api().step(idOf(sel), up);
    if (up) return change({ y: sel.y + ('up' == dir ? s : -s) });
    const f = new ed.three.Pq0();
    ed.camera().getWorldDirection(f);
    const fwd = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z)],
      right = [-fwd[1], fwd[0]],
      v = { away: fwd, near: [-fwd[0], -fwd[1]], right, left: [-right[0], -right[1]] }[dir];
    change({ x: sel.x + v[0] * s, z: sel.z + v[1] * s });
  }
  // Puts a block like this one in hand (same turn and colour) and leaves the Select tool.
  function take() {
    if (!sel) return;
    const d = desc(sel);
    select(null);
    api().take(d) || say('This block is not in the menu');
  }

  // ---- Expandable checkpoints: taller and shorter ----------------------------------------------------------------
  // An expandable checkpoint (tm_runtime.js joinInfo) gets taller by an extension on top of each column of the joined
  // checkpoint it is part of, and shorter by taking the top row of extensions off again. One undo step each. A floating
  // piece is its own extension: another one goes on top, and the top row comes off down to one row.
  const joinOf = (p) => (p ? (self.TM.joinInfo?.(idOf(p)) ?? null) : null);
  const partNamed = (n) => self.TM.data.parts.find((q) => q.n == n)?.i ?? null;
  // The joined checkpoint the selection is part of, in columns along its up: [{ h, list: pieces bottom first }].
  function joinColumns() {
    const all = placed()
        .filter((p) => joinOf(p))
        .map((p) => ({ ...desc(p), ref: p })),
      start = all.find((q) => q.ref === sel);
    if (!start) return null;
    const M = self.TM.rotM(sel.rotationAxis, sel.rotation),
      u = [M[1], M[4], M[7]].map(Math.round),
      cols = new Map();
    for (const q of self.TM.joinGroup(all, start, !1)) {
      const h = q.x * u[0] + q.y * u[1] + q.z * u[2],
        key = [q.x - h * u[0], q.y - h * u[1], q.z - h * u[2]].join('|');
      cols.has(key) || cols.set(key, []);
      cols.get(key).push({ ...q, h });
    }
    return { u, cols: [...cols.values()].map((l) => l.sort((a, b) => a.h - b.h)) };
  }
  function taller() {
    const J = joinColumns();
    if (!J) return;
    const top = Math.max(...J.cols.flat().map((q) => q.h)),
      sc = E().scene(),
      added = [];
    for (const col of J.cols) {
      const t = col[col.length - 1],
        info = self.TM.joinInfo(t.id),
        id = info.air ? t.id : partNamed(info.fam + 'CheckpointJoin' + (info.road ? 'Road' : '') + 'Up');
      if (null == id || self.__beCupLock?.refuse(id)) continue;
      // Every column up to one above the top of the highest, so the checkpoint stays square.
      for (let h = t.h + 1; h <= top + 1; h++) {
        const k = h - t.h,
          n = { id, x: t.x + J.u[0] * k, y: t.y + J.u[1] * k, z: t.z + J.u[2] * k, rotation: t.rotation, rotationAxis: t.rotationAxis, color: self.TM.cpHas(E().types().getPart(id).colors, t.color) ? t.color : 0, checkpointOrder: sel.checkpointOrder, startOrder: null };
        sc.setPart(n.x, n.y, n.z, n.id, n.rotation, n.rotationAxis, n.color, n.checkpointOrder, n.startOrder);
        added.push(n);
      }
    }
    if (!added.length) return say('No extension for this block');
    api().sound();
    E().commit([], added);
    redraw();
  }
  function shorter() {
    const J = joinColumns();
    if (!J) return;
    // The top row's extensions, where a column has a piece under them.
    const top = Math.max(...J.cols.flat().map((q) => q.h)),
      off = J.cols.filter((c) => c.length > 1 && c[c.length - 1].h == top && (joinOf(c[c.length - 1].ref).up || joinOf(c[c.length - 1].ref).air)).map((c) => c[c.length - 1]);
    if (!off.length) return say('It is as short as it goes');
    // A selected piece that goes hands the selection to the one under it.
    const mine = J.cols.find((c) => c.some((q) => q.ref === sel)),
      keep = off.some((q) => q.ref === sel) ? mine[mine.length - 2] : null,
      removed = off.map((q) => removeExact(q.ref)).filter(Boolean);
    if (!removed.length) return;
    api().sound();
    E().commit(removed, []);
    keep ? select(keep.ref) : redraw();
  }

  // ---- Royale spawns -----------------------------------------------------------------------------------------------
  // Not So Weekly Shorts' Royale mode (nsws_bridge.js sets self.__beRoyale while it is picked): after a car crosses a
  // checkpoint number, a reset puts it at the checkpoint of that number picked here (tm_runtime.js spawnKey). A
  // checkpoint is every piece of its number within GROUP world units of another (wide, side by side or expandable), the
  // way NSWS's physics worker groups them, and all of its pieces are picked together.
  const GROUP = 25;
  const GREEN = 0x3ce06a;
  // Not in plain mode (tm_menu.js setPlain): a spawn pick makes the track a BE1 code.
  const royale = () => !!self.__beRoyale && !self.__bePlain;
  const isGate = (p) => p?.checkpointOrder != null;
  const keyOf = (p) => self.TM.spawnKey(p.x, p.y, p.z);
  const isSpawn = (p, sc) => isGate(p) && !!sc.__beSpawns?.has(keyOf(p));
  let spawnMarks = [],
    spawnSig = null;
  function gateGroup(p, list) {
    const left = list.filter((q) => q !== p && q.checkpointOrder === p.checkpointOrder),
      out = [p];
    for (let i = 0; i < out.length; i++)
      for (let j = left.length - 1; j >= 0; j--) {
        const a = out[i],
          b = left[j];
        Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * SIZE <= GROUP && out.push(left.splice(j, 1)[0]);
      }
    return out;
  }
  function toggleSpawn() {
    if (!sel || !isGate(sel)) return;
    if (0 != sel.rotationAxis) return say('A Royale spawn has to stand upright');
    const sc = E().scene(),
      list = placed(),
      group = gateGroup(sel, list),
      was = group.some((p) => isSpawn(p, sc)),
      set = (sc.__beSpawns ??= new Set());
    // One spawn per number: picking a checkpoint drops the other picks of its number.
    for (const p of list) p.checkpointOrder === sel.checkpointOrder && set.delete(keyOf(p));
    if (!was) for (const p of group) set.add(keyOf(p));
    set.size || delete sc.__beSpawns;
    sc.__beEdits = (sc.__beEdits ?? 0) + 1; // a new track code (__beSig)
    api().sound();
    E().commit([], []);
    say(was ? 'Not a Royale spawn any more' : 'Resets after checkpoint ' + (sel.checkpointOrder + 1) + ' come back here');
    paint();
  }
  // Every picked checkpoint drawn green, while Royale is picked and the editor shows its track.
  function drawSpawns(show) {
    const sc = E()?.scene(),
      sig = show && sc ? sc.__beSig() : '';
    if (sig !== spawnSig) {
      spawnSig = sig;
      for (const m of spawnMarks) dropMark(m);
      spawnMarks = sig ? placed().filter((p) => isSpawn(p, sc)).map((p) => makeMark(p, !0, GREEN)).filter(Boolean) : [];
      paint();
    }
  }

  // ---- Selection and its panel -----------------------------------------------------------------------------------

  function select(p) {
    sel = p;
    p || (cands = []);
    hoverDirty = !0;
    redraw();
  }
  function active() {
    return !!ed && on && !!api()?.ok();
  }

  function addCSS() {
    css = document.createElement('style');
    css.textContent = `
.be-sel { position: absolute; left: 50%; bottom: 14px; z-index: 3; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px;
  padding: 8px 26px 10px 18px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); color: var(--text-color);
  background-color: var(--surface-color); pointer-events: auto; font-size: 20px; white-space: nowrap; }
.be-sel[hidden] { display: none; }
*:has(> .be-recover:not([hidden])) > .be-sel { bottom: 72px; } /* above tm_tools.js's unsaved-work offer */
.be-sel > .be-sel-head { display: flex; align-items: baseline; gap: 14px; }
.be-sel > .be-sel-head > b { font-weight: normal; font-size: 22px; max-width: 520px; overflow: hidden; text-overflow: ellipsis; }
.be-sel > .be-sel-head > span { font-size: 16px; opacity: 0.75; }
.be-sel > .be-sel-row { display: flex; align-items: center; gap: 6px; }
.be-sel .button { margin: 0; padding: 4px 12px; font-size: 18px; display: inline-flex; align-items: center; gap: 6px; }
.be-sel .button > img { width: 22px; height: 22px; pointer-events: none; }
.be-sel .button.be-del { background-color: #8a2c2c; }
.be-sel .button.be-del:hover { background-color: #b23a3a; }
.be-sel .be-sel-gap { width: 10px; }
.be-sel .be-sel-join { display: flex; align-items: center; gap: 6px; }
.be-sel .be-sel-join[hidden] { display: none; }
.be-sel .button.selected { background-color: #2f7a45; }
.be-sel .be-sel-colors { display: flex; gap: 4px; }
.be-sel .be-sel-colors .button { padding: 2px 4px; }
.be-sel .be-sel-colors .button > img { width: 34px; height: 34px; }
.be-sel .be-sel-colors.be-cp { flex-direction: column; align-items: flex-start; }
.be-sel .be-cp-row { display: flex; align-items: center; }
.be-sel .be-cp-row > span { width: 104px; font-size: 18px; }
.be-sel .be-cp-row > div { display: flex; gap: 4px; }
.be-sel .be-cp-row .button.selected { box-shadow: inset 0 0 0 2px #46c8ff; }
.be-sel .be-sel-colors .button.selected { background-color: var(--button-hover-color); outline: 2px solid #46c8ff; }
.be-sel > .be-sel-msg { font-size: 16px; color: #ffd84a; }
.be-sel > .be-sel-msg:empty { display: none; }
.editor-ui > .side > .side-panel > .category-panel > button.be-select-tool > img { padding: 6px; box-sizing: border-box; }
`;
    document.head.appendChild(css);
  }
  function button(parent, html, title, fn, cls) {
    const b = document.createElement('button');
    b.className = 'button' + (cls ? ' ' + cls : '');
    b.innerHTML = html;
    b.title = title;
    b.addEventListener('mousedown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => (e.stopPropagation(), api()?.click(), fn()));
    parent.appendChild(b);
    return b;
  }
  function makeUI() {
    css ?? addCSS();
    const box = document.createElement('div');
    box.className = 'be-sel';
    box.hidden = !0;
    box.innerHTML = '<div class="be-sel-head"><b></b><span></span></div><div class="be-sel-row"></div><div class="be-sel-row be-sel-colors"></div><div class="be-sel-msg"></div>';
    const row = box.children[1],
      img = (n, r) => '<img src="images/' + n + '.svg"' + (r ? ' style="transform: rotate(' + r + 'deg)"' : '') + '>';
    button(row, img('paint') + 'Pick', 'Take a block like this in hand, same turn and colour (G)', take);
    button(row, img('rotate') + 'Turn', 'Turn it (R)', turn);
    row.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-gap' }));
    button(row, img('arrow_left'), 'Move left (Shift + Left)', () => move('left'));
    button(row, img('arrow_up'), 'Move away from the camera (Shift + Up)', () => move('away'));
    button(row, img('arrow_down'), 'Move toward the camera (Shift + Down)', () => move('near'));
    button(row, img('arrow_right'), 'Move right (Shift + Right)', () => move('right'));
    button(row, img('arrow_up') + 'Up', 'Move up (Shift + Page Up)', () => move('up'));
    button(row, img('arrow_down') + 'Down', 'Move down (Shift + Page Down)', () => move('down'));
    // Expandable checkpoints only.
    const join = row.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-join' }));
    join.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-gap' }));
    button(join, img('arrow_up') + 'Taller', 'Make the checkpoint one layer taller (Shift + T)', taller);
    button(join, img('arrow_down') + 'Shorter', 'Make the checkpoint one layer shorter (Shift + G)', shorter);
    // Royale checkpoints only.
    const spawn = row.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-join' }));
    spawn.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-gap' }));
    const spawnBtn = button(spawn, img('checkpoint') + 'Royale spawn', 'Royale: a reset after this checkpoint number puts the car here (Shift + S)', toggleSpawn);
    // Scenery rocks only: grass on top, or the bare twin (tm_menu.js).
    const grass = row.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-join' }));
    grass.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-gap' }));
    const grassBtn = button(grass, 'Grass', 'Grass on top of this rock, or bare rock', toggleGrass);
    row.appendChild(Object.assign(document.createElement('span'), { className: 'be-sel-gap' }));
    button(row, img('delete') + 'Delete', 'Delete it (Delete)', remove, 'be-del');
    api().root().appendChild(box);
    return { box, name: box.querySelector('b'), info: box.querySelector('.be-sel-head > span'), colors: box.children[2], msg: box.children[3], join, spawn, spawnBtn, grass, grassBtn, colorsOf: null };
  }
  function toggleGrass() {
    const t = sel && self.TM.ui?.grassTwin?.(idOf(sel));
    t != null && change({ id: t });
  }
  function say(t) {
    if (!ui) return;
    ui.msg.textContent = t;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => ui && (ui.msg.textContent = ''), 2500);
  }
  // Fills the panel for the selection (hidden when there is none).
  function paint() {
    if (!ui) return;
    ui.box.hidden = !sel;
    if (!sel) return;
    const id = idOf(sel),
      n = cands.length,
      i = cands.indexOf(sel);
    ui.name.textContent = api().label(id) ?? 'Block ' + id;
    ui.join.hidden = !joinOf(sel);
    ui.spawn.hidden = !(royale() && isGate(sel));
    ui.spawnBtn.classList.toggle('selected', !ui.spawn.hidden && gateGroup(sel, placed()).some((p) => isSpawn(p, E().scene())));
    ui.grass.hidden = self.TM.ui?.grassTwin?.(id) == null;
    ui.grassBtn.classList.toggle('selected', !ui.grass.hidden && !self.TM.ui.isBare(id));
    ui.info.textContent = n > 1 && i >= 0 ? i + 1 + ' of ' + n + ' here, click again for the next' : '';
    // Colour choices, as in the block menu: Default (the environment's) and each colour the block has.
    const plain = !!self.__bePlain,
      key = id + '|' + sel.color + (plain ? '|plain' : '');
    if (ui.colorsOf === key) return;
    ui.colorsOf = key;
    ui.colors.innerHTML = '';
    const slots = sel.trackPartData.colors,
      colours = [...slots.keys()],
      cp = self.TM.cpHas(slots, self.TM.CP_COLORS[0].id);
    ui.colors.classList.toggle('be-cp', cp);
    // Checkpoints have a row for the ground and one for the banner (tm_menu.js).
    if (cp) {
      const thumb = (c) => {
        const k = id + '|' + c;
        return thumbs.has(k)
          ? Promise.resolve(thumbs.get(k))
          : api()
              .thumb(id, c, true)
              .then((u) => (thumbs.set(k, u), u));
      };
      return self.TM.ui.cpRows(ui.colors, slots, { cls: 'button', thumb, pick: (c) => (api()?.click(), recolour(c)) }).paint(sel.color);
    }
    if (colours.length <= 1) return;
    for (const c of [0, ...colours]) {
      const b = button(ui.colors, '<img>', 0 == c ? 'Default colour' : 'Colour', () => recolour(c));
      c == sel.color && b.classList.add('selected');
      const im = b.firstChild,
        k = id + '|' + c;
      thumbs.has(k)
        ? (im.src = thumbs.get(k))
        : api()
            .thumb(id, c)
            .then((u) => (thumbs.set(k, u), (im.src = u)))
            .catch(() => {});
    }
  }

  function onKey(e) {
    if (!active() || !sel || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if ('INPUT' == tag || 'TEXTAREA' == tag) return;
    const a = api();
    let act = null;
    if (e.shiftKey && ('KeyT' == e.code || 'KeyG' == e.code) && joinOf(sel)) act = 'KeyT' == e.code ? taller : shorter;
    else if (e.shiftKey && 'KeyS' == e.code && royale() && isGate(sel)) act = toggleSpawn;
    else if ('Escape' == e.code) act = () => select(null);
    else if ('Backspace' == e.code || a.key(e, 'EditorDelete')) act = remove;
    else if (a.key(e, 'EditorRotatePart')) act = turn;
    else if (a.key(e, 'EditorPick')) act = take;
    else if (e.shiftKey) {
      const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'away', ArrowDown: 'near', PageUp: 'up', PageDown: 'down' }[e.code];
      d && (act = () => move(d));
    }
    if (!act) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    (e.repeat && act === remove) || act(); // a held Delete does not go on to the next block
  }
  function onMove(e) {
    mouse = { x: e.clientX, y: e.clientY, on: e.target === ed?.ctx.canvas };
    hoverDirty = !0;
  }

  // Every frame: leave the tool when the editor's hand holds something again, drop a selection that undo took away,
  // hide everything while a dialog is open or the track is being tested, and mark the block under the cursor.
  function frame() {
    raf = requestAnimationFrame(frame);
    const a = api();
    if (!a) return;
    if (on && !a.idle()) setOn(!1);
    if (sel && !placed().includes(sel)) {
      const d = desc(sel);
      select(placed().find((p) => same(p, d)) ?? null);
    }
    const show = on && a.ok();
    mark && (mark.visible = show);
    drawSpawns(royale() && a.ok());
    ui && (ui.box.hidden = !show || !sel);
    // The hover test goes through every block, so on a big track it runs less often (at most 1/8 of the time).
    const now = performance.now();
    if ((hoverDirty && now >= hoverNext) || (!show && hoverMark)) {
      hoverDirty = !1;
      let p = show && mouse?.on && !self.__beCursorLock?.locked() ? (hitsAt(mouse.x, mouse.y)[0]?.p ?? null) : null;
      hoverNext = now + Math.max(30, 8 * (performance.now() - now));
      p === sel && (p = null);
      if (p !== (hoverMark?.userData.part ?? null)) {
        dropMark(hoverMark);
        hoverMark = p && makeMark(p, !1);
        hoverMark && (hoverMark.userData.part = p);
      }
    }
  }

  function setOn(v) {
    if (on == v) return;
    on = v;
    btn?.classList.toggle('selected', v);
    v ? api().hold() : (select(null), (last = null), dropMark(hoverMark), (hoverMark = null));
  }

  self.addEventListener('be-plain', () => {
    try {
      ui && (ui.colorsOf = null);
      paint();
    } catch (e) {
      console.warn('select:', e);
    }
  });

  self.TM.select = {
    // ctx: the renderer context (scene, canvas); three: the bundle's three.js; camera(): the editor camera.
    open(ctx, three, camera) {
      try {
        this.attach(ctx, three, camera);
      } catch (err) {
        console.warn('Select tool:', err); // the editor works without it
        this.close();
      }
    },
    attach(ctx, three, camera) {
      this.close();
      ed = { ctx, three, camera };
      const a = api();
      if (!a) return (ed = null);
      ui = makeUI();
      btn = document.createElement('button');
      btn.className = 'be-select-tool';
      btn.innerHTML = '<img src="images/select.svg">';
      btn.title = 'Select: click a block to select it, click the same spot again for the next block there';
      const l = document.createElement('span');
      l.className = 'tm-cat-label';
      l.textContent = 'Select';
      btn.appendChild(l);
      btn.addEventListener('click', () => (a.click(), setOn(!0)));
      a.panel().prepend(btn);
      window.addEventListener('mousedown', onDown, !0);
      window.addEventListener('click', onClick, !0);
      window.addEventListener('keydown', onKey, !0);
      window.addEventListener('mousemove', onMove, { passive: !0 });
      raf = requestAnimationFrame(frame);
    },
    close() {
      if (!ed) return;
      setOn(!1);
      cancelAnimationFrame(raf);
      window.removeEventListener('mousedown', onDown, !0);
      window.removeEventListener('click', onClick, !0);
      window.removeEventListener('keydown', onKey, !0);
      window.removeEventListener('mousemove', onMove);
      dropMark(mark);
      dropMark(hoverMark);
      mark = hoverMark = null;
      for (const m of spawnMarks) dropMark(m);
      spawnMarks = [];
      spawnSig = null;
      btn?.remove();
      ui?.box.remove();
      ed = ui = btn = null;
      on = !1;
      sel = null;
    },
    // For tools/test/select.mjs.
    state: () => ({ on, sel: sel ? desc(sel) : null, cands: cands.map(desc), hover: hoverMark?.userData.part ? desc(hoverMark.userData.part) : null, spawnMarks: spawnMarks.length }),
    select: (p) => (setOn(!0), select(p)),
    // For a controller (tm_pad.js): what the keys do to the selected block.
    has: () => !!sel,
    // The open editor's camera, which tm_touch.js centres in the part of the screen no panel covers.
    camera: () => ed?.camera() ?? null,
    remove: () => sel && remove(),
    turn: () => sel && turn(),
    take: () => sel && take(),
    drop: () => sel && (select(null), !0),
    nudge: (d) => sel && move(d),
    toggleSpawn,
    setOn: (v) => setOn(!!v),
    aim: (x, y, height) => (ed ? aim(x, y, height) : null), // for the GPS triggers (tm_gps_editor.js)
    // Page px of a world point, for tests.
    screen(x, y, z) {
      if (!ed) return null;
      const v = new ed.three.Pq0(x, y, z).project(ed.camera()),
        r = ed.ctx.canvas.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    },
  };
})();
