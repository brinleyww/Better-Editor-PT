// Making GPS clips (tm_gps.js) in the track editor: the GPS tab beside Runs. A clip shows one of the Test runs; its trigger
// is one or more boxes, placed with a click on the track and taken off with another. The boxes and the run's line are
// drawn only while the panel is open: in a race a trigger can't be seen, as in Trackmania.
// 112.bundle.js opens it with the editor (TM.gpsEditor.open), after tm_tools.js and tm_select.js.
(() => {
  const G = () => self.TM.gps;
  const SIZE = 5;
  const BLUE = 0x46c8ff,
    DIM = 0x8a94b8,
    GREEN = 0x3ce06a,
    RED = 0xff5a4a;
  const LIMITS = { w: [1, 40], h: [1, 20], l: [1, 40] };

  let ed = null; // { ctx, three, camera }
  let ui = null;
  let css = null;
  let raf = 0;
  let sel = 0; // the clip the panel shows
  let placing = false; // clicks on the track add and remove triggers
  let brush = { w: 4, h: 2, l: 4 }; // tiles
  let mouse = null,
    down = null,
    next = 0,
    moved = false;
  let deleted = null; // { clip, at }: the last one deleted, till something else changes
  let drawn = []; // three.js objects of the clips
  let ghost = null; // the box under the cursor
  let runner = null; // the arrow going along the line
  let sig = '';
  let msgTimer = 0;

  const E = () => self.__beCupEditor;
  const api = () => E()?.select;
  const scene = () => E()?.scene();
  const clips = () => G().of(scene());
  const isOpen = () => !!ui && !ui.panel.hidden;
  const clock = (ms) => G().clock(ms);

  // ---- Changing the clips ------------------------------------------------------------------------------------------
  function commit(list) {
    const sc = scene();
    G().set(sc, list);
    sc.__beEdits = (sc.__beEdits ?? 0) + 1; // a new track code (__beSig)
    E().commit([], []);
    refresh();
  }
  function change(fields) {
    const list = clips().slice();
    if (!list[sel]) return;
    list[sel] = { ...list[sel], ...fields };
    deleted = null;
    commit(list);
  }

  // ---- The Test runs -----------------------------------------------------------------------------------------------
  const runs = () => (self.TM.tools?.runs() ?? []).filter((r) => r.rec?.T.length > 2);
  const bestOf = (list) => list.filter((r) => r.finish != null && !r.from).reduce((a, b) => (!a || b.finish < a.finish ? b : a), null) ?? list.filter((r) => !r.from).pop() ?? list[list.length - 1] ?? null;
  const packed = new WeakMap(); // recording -> clip run
  function runOf(r) {
    if (!packed.has(r.rec)) packed.set(r.rec, G().pack(r.rec));
    return packed.get(r.rec);
  }
  const nameOf = (r) => '#' + r.id + '  ' + (r.from ? 'from ' + r.from + '  ' : '') + (r.finish != null ? clock(r.finish) : 'no finish');
  function useRun(r) {
    const run = r && runOf(r),
      d = run && G().data(run);
    return d ? { run, from: d.t0, to: d.end } : null;
  }

  function add() {
    if (clips().length >= G().MAX_CLIPS) return say('A track can have ' + G().MAX_CLIPS + ' GPS');
    const c = useRun(bestOf(runs()));
    if (!c) return say('Press Test and drive the route first');
    sel = clips().length;
    deleted = null;
    commit([...clips(), { ...c, cam: 0, respawn: true, leave: false, once: false, boxes: [] }]);
    place(true);
  }
  function remove(i) {
    deleted = { clip: clips()[i], at: i };
    sel = Math.max(0, i < sel ? sel - 1 : Math.min(sel, clips().length - 2));
    commit(clips().filter((_, k) => k != i));
    clips().length || place(false);
  }
  function restore() {
    const list = clips().slice();
    list.splice(deleted.at, 0, deleted.clip);
    sel = deleted.at;
    deleted = null;
    commit(list);
  }
  // The run from where it comes nearest this clip's trigger.
  function fromTrigger() {
    const c = clips()[sel],
      b = c?.boxes[0];
    if (!b) return say('Add a trigger first');
    const d = G().data(c.run),
      mid = [0, 1, 2].map((k) => (b[k] + b[3 + k] / 2) * SIZE);
    let best = d.t0,
      far = Infinity;
    for (let t = d.t0; t < d.end; t += 20) {
      const p = G().place(d, t).p,
        q = Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]);
      q < far && ((far = q), (best = t));
    }
    change({ from: best, to: c.to > best + 500 ? c.to : d.end });
  }

  // ---- Placing triggers --------------------------------------------------------------------------------------------
  // Where a click here puts a trigger ({ box }), or the trigger of this clip it takes off ({ box, off }).
  function targetAt(x, y) {
    const a = self.TM.select?.aim(x, y, api().height() * SIZE);
    if (!a) return null;
    // On the near side of the surface, so a click on a block's top is on top of it.
    const p = a.at.clone().sub(a.dir.clone().multiplyScalar(0.05)),
      py = Math.max(0, p.y),
      off = (clips()[sel]?.boxes ?? []).findIndex((b) => p.x >= b[0] * SIZE && p.x < (b[0] + b[3]) * SIZE && py >= b[1] * SIZE - 0.1 && py < (b[1] + b[4]) * SIZE && p.z >= b[2] * SIZE && p.z < (b[2] + b[5]) * SIZE);
    if (off >= 0) return { box: clips()[sel].boxes[off], off };
    // The editor's grid, so that on the wide one the box covers a road piece exactly.
    const g = Math.max(1, api().step(null, false) || 1),
      corner = (v, n) => Math.round(v / SIZE / g) * g - (n >> 1);
    return { box: [corner(p.x, brush.w), Math.floor(py / SIZE), corner(p.z, brush.l), brush.w, brush.h, brush.l], off: -1 };
  }
  function tap(x, y) {
    const c = clips()[sel],
      t = c && targetAt(x, y);
    if (!t) return;
    if (t.off < 0 && c.boxes.length >= G().MAX_BOXES) return say('A GPS can have ' + G().MAX_BOXES + ' triggers');
    api().sound();
    change({ boxes: t.off >= 0 ? c.boxes.filter((_, i) => i != t.off) : [...c.boxes, t.box] });
    moved = true;
  }
  function place(on) {
    on = on && clips().length > 0;
    if (on) {
      self.TM.select?.setOn(false);
      api().hold();
    }
    placing = on;
    paintPlacing();
  }
  const ready = () => placing && isOpen() && !!api()?.ok();

  function onDown(e) {
    down = e.button == 0 && ready() && e.target === ed.ctx.canvas ? { x: e.clientX, y: e.clientY } : null;
  }
  function onClick(e) {
    if (!down || !ready() || e.target !== ed.ctx.canvas) return;
    const far = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    far > 6 || tap(e.clientX, e.clientY); // a drag turned the camera
  }
  function onMove(e) {
    mouse = { x: e.clientX, y: e.clientY, on: e.target === ed?.ctx.canvas };
    moved = true;
  }
  function onKey(e) {
    if (!ready() || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return;
    if ('Escape' == e.code) place(false);
    else if (api().key(e, 'EditorRotatePart')) turnBrush();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function turnBrush() {
    brush = { w: brush.l, h: brush.h, l: brush.w };
    moved = true;
    paintBrush();
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------------
  function drop(o) {
    if (!o) return;
    o.parent?.remove(o);
    for (const m of [o, ...o.children]) m.geometry?.dispose(), m.material?.dispose();
  }
  function boxMesh(b, color, fill) {
    const T = ed.three,
      g = new T.iNn(b[3] * SIZE, b[4] * SIZE, b[5] * SIZE),
      m = new T.eaF(g, new T.V9B({ color, transparent: true, opacity: fill, depthWrite: false, side: T.$EB })),
      [x, y, z] = [3, 4, 5].map((k) => (b[k] * SIZE) / 2),
      pts = [];
    for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]])
      for (const c of [i, j]) pts.push(new T.Pq0(c & 1 ? x : -x, c & 4 ? y : -y, c & 2 ? z : -z));
    const edges = new T.DXC(new T.LoY().setFromPoints(pts), new T.mrM({ color, transparent: true, opacity: 0.9, depthTest: false }));
    m.renderOrder = 20;
    edges.renderOrder = 21;
    m.add(edges);
    m.position.set((b[0] + b[3] / 2) * SIZE, (b[1] + b[4] / 2) * SIZE, (b[2] + b[5] / 2) * SIZE);
    return m;
  }
  // The part of the run the clip shows, as a band on the road.
  function lineMesh(c) {
    const T = ed.three,
      d = G().data(c.run);
    if (!d) return null;
    const pos = [];
    let last = null;
    for (let t = c.from; ; t = Math.min(c.to, t + 40)) {
      const s = G().stateAt(d, t),
        q = s.quaternion,
        p = s.position,
        rx = [1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.y + q.w * q.z), 2 * (q.x * q.z - q.w * q.y)],
        at = [-0.4, 0.4].map((k) => [p.x + rx[0] * k, p.y + rx[1] * k, p.z + rx[2] * k]);
      if (last && Math.hypot(p.x - last.p.x, p.y - last.p.y, p.z - last.p.z) < 12) pos.push(...last.at[0], ...last.at[1], ...at[0], ...last.at[1], ...at[1], ...at[0]);
      last = { p, at };
      if (t >= c.to) break;
    }
    if (!pos.length) return null;
    const g = new T.LoY();
    g.setAttribute('position', new T.THS(new Float32Array(pos), 3));
    const m = new T.eaF(g, new T.V9B({ color: BLUE, side: T.$EB, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    m.renderOrder = 10;
    return m;
  }
  function arrowMesh() {
    const T = ed.three,
      g = new T.LoY();
    g.setAttribute('position', new T.THS(new Float32Array([0, 1.2, 2.6, -1.5, 1.2, -1.8, 0, 1.2, -0.9, 0, 1.2, 2.6, 0, 1.2, -0.9, 1.5, 1.2, -1.8]), 3));
    const m = new T.eaF(g, new T.V9B({ color: 0xffffff, side: T.$EB, depthTest: false, transparent: true }));
    m.renderOrder = 22;
    return m;
  }
  function clearDrawing() {
    for (const m of drawn) drop(m);
    drop(ghost);
    drop(runner);
    drawn = [];
    ghost = runner = null;
    sig = '';
  }
  const ids = new WeakMap();
  let nextId = 1;
  const idOf = (c) => (ids.has(c) || ids.set(c, nextId++), ids.get(c));
  function draw(list) {
    for (const m of drawn) drop(m);
    drawn = [];
    drop(runner);
    runner = null;
    list.forEach((c, i) => {
      for (const b of c.boxes) drawn.push(boxMesh(b, i == sel ? BLUE : DIM, i == sel ? 0.2 : 0.08));
    });
    const line = list[sel] && lineMesh(list[sel]);
    if (line) drawn.push(line), (runner = arrowMesh());
    for (const m of drawn) ed.ctx.scene.add(m);
    runner && ed.ctx.scene.add(runner);
  }

  // Every frame: draws what changed (undo, another track), leaves placing when the hand holds a block or the Select tool
  // is on, and hides everything in a Test.
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!api() || !ui) return;
    if (isOpen() && others().some((o) => !o.panel.hidden)) toggle(false);
    if (placing && (!api().idle() || self.TM.select?.state().on)) place(false);
    const list = clips(),
      show = isOpen() && api().ok();
    if (sel >= list.length) sel = Math.max(0, list.length - 1);
    self.TM.tools?.hideLine(show && list.length > 0);
    const s = show ? sel + '|' + list.map(idOf).join() : '';
    if (s !== sig) {
      s ? draw(list) : clearDrawing();
      sig = s;
      refresh();
    }
    if (runner) {
      const c = list[sel],
        span = Math.max(1, c.to - c.from),
        st = G().stateAt(G().data(c.run), c.from + (now % (span + 600) > span ? span : now % (span + 600)));
      runner.position.set(st.position.x, st.position.y, st.position.z);
      runner.quaternion.set(st.quaternion.x, st.quaternion.y, st.quaternion.z, st.quaternion.w);
    }
    // The aim goes through every block, so on a big track it runs less often (at most 1/8 of the time).
    if (!show || !placing) return void (ghost && (drop(ghost), (ghost = null)));
    if (!moved || now < next) return;
    moved = false;
    const t0 = performance.now(),
      t = mouse?.on ? targetAt(mouse.x, mouse.y) : null;
    drop(ghost);
    ghost = t && boxMesh(t.box, t.off >= 0 ? RED : GREEN, 0.25);
    ghost && ed.ctx.scene.add(ghost);
    next = now + Math.max(16, 8 * (performance.now() - t0));
  }

  // ---- The panel ---------------------------------------------------------------------------------------------------
  // A map pin, drawn like the game's own white button icons.
  const ICON =
    'data:image/svg+xml,' +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><path d="M12 22C8 16.5 5 13 5 9a7 7 0 0 1 14 0c0 4-3 7.5-7 13z"/><circle cx="12" cy="9" r="2.4"/></svg>');

  function addCSS() {
    css = document.createElement('style');
    css.textContent = `
.be-gps [hidden] { display: none !important; }
/* The row of tabs ends at the cut and copy buttons. */
@media (max-width: 1200px) {
  body:not(.be-touch) :is(.be-gps-name, .be-runs-tab .be-last) { display: none; }
}
.be-gps > .be-runs-panel { width: 580px; max-height: calc(100vh - 150px); overflow-y: auto; scrollbar-width: thin; }
.be-gps-body > .be-gps-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); font-size: 20px; }
.be-gps-body > .be-gps-row > span { flex: none; }
.be-gps-body > .be-gps-row > div { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex: 1; min-width: 0; }
.be-gps .button.be-small { margin: 0; padding: 4px 14px; font-size: 19px; white-space: nowrap; }
.be-gps .button.on { background-color: var(--button-hover-color); }
.be-gps .be-gps-row b { min-width: 30px; font-weight: normal; text-align: center; }
.be-gps .be-gps-row .be-gps-t { min-width: 84px; text-align: right; font-variant-numeric: tabular-nums; }
.be-gps input[type="range"] { flex: 1; min-width: 60px; height: 24px; margin: 0; accent-color: #7272c2; }
.be-gps select { max-width: 330px; padding: 4px 10px; border: none; font: inherit; font-size: 19px; color: var(--text-color); background-color: var(--button-color); outline: none; }
.be-gps select:focus-visible { box-shadow: inset 0 0 4px #fff; }
.be-gps select option { background-color: var(--surface-color); }
.be-gps .be-gps-note { margin: 4px 0 6px 0; font-size: 18px; line-height: 1.35; opacity: 0.8; white-space: normal; }
.be-gps .be-gps-msg { margin: 4px 0 6px 0; font-size: 18px; color: #ffd84a; }
.be-gps .be-gps-msg:empty { display: none; }
`;
    document.head.appendChild(css);
  }
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    cls && (e.className = cls);
    text != null && (e.textContent = text);
    return e;
  };
  function button(text, title, fn) {
    const b = el('button', 'button be-small', text);
    b.title = title;
    b.addEventListener('click', () => (api()?.click(), fn()));
    return b;
  }
  function row(label, ...controls) {
    const r = el('div', 'be-gps-row'),
      box = el('div');
    box.append(...controls);
    r.append(el('span', '', label), box);
    return r;
  }

  function makeUI() {
    const root = api()?.root(),
      after = root?.querySelector('.top > .be-runs') ?? root?.querySelector('.top > .track-settings-container');
    if (!after) return null;
    css ?? addCSS();
    // The Runs tab's look, on the phone too (tm_tools.js, tm_touch.js).
    const box = el('div', 'be-runs be-gps');
    box.innerHTML =
      '<div class="be-runs-tab"><button class="button" title="Show players the route: triggers that play one of your Test runs"><img class="button-icon" src="' + ICON + '"><span class="be-gps-name"> GPS</span><span class="be-last"></span></button></div>' +
      '<div class="be-runs-panel" hidden><div class="be-runs-head"><span>GPS</span></div><div class="be-list"></div><p class="be-gps-note"></p><p class="be-gps-msg"></p><div class="be-gps-body"></div></div>';
    after.after(box);
    const q = (s) => box.querySelector(s),
      body = q('.be-gps-body'),
      u = { box, tab: q('.be-runs-tab > .button'), last: q('.be-last'), panel: q('.be-runs-panel'), list: q('.be-list'), body, note: q('.be-gps-note'), msg: q('.be-gps-msg') };
    u.undo = button('Undo delete', 'Bring back the GPS you deleted', restore);
    u.add = button('Add GPS', 'A new GPS with your best Test run', add);
    q('.be-runs-head').append(u.undo, u.add);

    u.run = el('select');
    u.run.title = 'Which Test run it shows';
    u.run.addEventListener('change', () => {
      const r = runs().find((r) => r.id == u.run.value),
        c = useRun(r);
      u.run.blur();
      c ? change(c) : refresh();
    });
    const slider = (key) => {
      const s = el('input');
      s.type = 'range';
      s.step = 50;
      const time = el('span', 'be-gps-t');
      const read = () => {
        const c = clips()[sel],
          d = G().data(c.run),
          v = +s.value >= +s.max ? d.end : +s.value;
        return key == 'from' ? { from: Math.max(d.t0, Math.min(v, c.to - 200)) } : { to: Math.min(d.end, Math.max(v, c.from + 200)) };
      };
      s.addEventListener('input', () => (time.textContent = clock(read()[key])));
      s.addEventListener('change', () => (change(read()), s.blur()));
      return { s, time };
    };
    u.from = slider('from');
    u.to = slider('to');
    u.place = button('Place triggers', 'Click the track to add a trigger, click a trigger to remove it (Escape to stop)', () => place(!placing));
    u.turn = button('Turn', 'Swap width and length (R)', turnBrush);
    const size = (k, title) => {
      const n = el('b'),
        by = (d) => () => {
          brush = { ...brush, [k]: Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], brush[k] + d)) };
          moved = true;
          paintBrush();
        };
      return { n, all: [button('−', title + ' less', by(-1)), n, button('+', title + ' more', by(1))] };
    };
    u.w = size('w', 'Width');
    u.l = size('l', 'Length');
    u.h = size('h', 'Height');
    u.chase = button('Behind the car', 'Camera behind the car', () => change({ cam: 0 }));
    u.cockpit = button('Cockpit', 'Camera in the car', () => change({ cam: 1 }));
    const flag = (k, title) => button('', title, () => change({ [k]: !clips()[sel][k] }));
    u.respawn = flag('respawn', 'A respawn takes the player back to their car');
    u.leave = flag('leave', 'It stops as soon as the car is out of the trigger');
    u.once = flag('once', 'It plays the first time the car drives into the trigger, and not again until a restart');
    body.append(
      row('Run', u.run),
      row('Starts at', button('From the trigger', 'Start where the run goes through the trigger', fromTrigger), u.from.s, u.from.time),
      row('Ends at', u.to.s, u.to.time),
      row('Triggers', u.place),
      row('Width, length', u.turn, ...u.w.all, ...u.l.all),
      row('Height', ...u.h.all),
      row('Camera', u.chase, u.cockpit),
      row('Stops on respawn', u.respawn),
      row('Stops outside the trigger', u.leave),
      row('Once per run', u.once),
    );
    u.tab.addEventListener('click', () => (api()?.click(), toggle(u.panel.hidden)));
    for (const ev of ['mousedown', 'touchstart', 'wheel']) box.addEventListener(ev, (e) => e.stopPropagation());
    return u;
  }
  // The tabs beside this one open over the same place.
  const others = () =>
    [
      ['.be-runs:not(.be-gps) > .be-runs-panel', '.be-runs:not(.be-gps) > .be-runs-tab > .button'],
      ['.be-ad > .be-ad-panel', '.be-ad > .be-ad-tab > .button'],
    ]
      .map(([p, t]) => ({ panel: ui?.box.parentElement?.querySelector(p), tab: ui?.box.parentElement?.querySelector(t) }))
      .filter((o) => o.panel && o.tab);
  function toggle(on) {
    if (on) for (const o of others()) o.panel.hidden || o.tab.click();
    ui.panel.hidden = !on;
    on || place(false);
    refresh();
  }

  function say(t) {
    if (!ui) return;
    ui.msg.textContent = t;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => ui && (ui.msg.textContent = ''), 3500);
  }
  function paintBrush() {
    for (const k of ['w', 'l', 'h']) ui[k].n.textContent = brush[k];
  }
  function paintPlacing() {
    if (!ui) return;
    ui.place.classList.toggle('on', placing);
    ui.place.textContent = placing ? 'Placing' : 'Place triggers';
    note();
  }
  function note() {
    const c = clips()[sel];
    ui.note.textContent = !clips().length
      ? runs().length
        ? 'Add GPS shows players your best Test run. Whoever drives into its trigger watches that run, then goes back to their own car.'
        : 'Press Test and drive the route you want to show, then come back here and press Add GPS.'
      : placing
        ? 'Click the track to add a trigger, click a trigger to remove it. Triggers can’t be seen while driving.'
        : !c?.boxes.length
          ? 'This GPS has no trigger yet, so it never plays.'
          : '';
    ui.note.hidden = !ui.note.textContent;
  }
  function refresh() {
    if (!ui) return;
    const list = clips(),
      c = list[sel];
    ui.tab.classList.toggle('open', isOpen());
    ui.last.textContent = list.length || '';
    ui.undo.hidden = !deleted;
    ui.body.hidden = !c;
    ui.list.textContent = '';
    list.forEach((k, i) => {
      const r = el('button', 'button' + (i == sel ? ' sel' : '')),
        x = el('span', 'be-del', '✕');
      x.title = 'Delete this GPS';
      x.addEventListener('click', (e) => (e.stopPropagation(), api()?.click(), remove(i)));
      r.append(el('span', 'be-res', 'GPS ' + (i + 1)), el('span', '', clock(k.to - k.from)), el('span', '', k.boxes.length + (k.boxes.length == 1 ? ' trigger' : ' triggers')), x);
      r.addEventListener('click', () => (api()?.click(), (sel = i), refresh()));
      ui.list.appendChild(r);
    });
    note();
    if (!c) return;
    const d = G().data(c.run),
      mine = runs().find((r) => packed.get(r.rec) === c.run);
    ui.run.textContent = '';
    if (!mine) ui.run.append(new Option('In the track  ' + (d?.finish != null ? clock(d.finish) : 'no finish'), ''));
    for (const r of runs().reverse()) ui.run.append(new Option(nameOf(r), r.id));
    ui.run.value = mine?.id ?? '';
    if (d)
      for (const k of ['from', 'to']) {
        const { s, time } = ui[k];
        s.min = d.t0;
        s.max = Math.ceil((d.end - d.t0) / 50) * 50 + d.t0;
        s.value = c[k];
        time.textContent = clock(c[k]);
      }
    ui.chase.classList.toggle('on', c.cam != 1);
    ui.cockpit.classList.toggle('on', c.cam == 1);
    for (const k of ['respawn', 'leave', 'once']) (ui[k].textContent = c[k] ? 'On' : 'Off'), ui[k].classList.toggle('on', c[k]);
    paintBrush();
    ui.place.classList.toggle('on', placing);
  }

  // Turn off Better Editor (tm_menu.js setPlain) hides the tab: PolyTrack itself doesn't play a GPS.
  self.addEventListener('be-plain', (e) => e.detail && isOpen() && toggle(false));

  self.TM.gpsEditor = {
    // ctx: the renderer context (scene, canvas); three: the bundle's three.js; camera(): the editor camera.
    open(ctx, three, camera) {
      try {
        this.close();
        ed = { ctx, three, camera };
        ui = makeUI();
        if (!ui) return void (ed = null);
        sel = 0;
        deleted = null;
        refresh();
        paintPlacing();
        window.addEventListener('mousedown', onDown, true);
        window.addEventListener('click', onClick, true);
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('mousemove', onMove, { passive: true });
        raf = requestAnimationFrame(frame);
      } catch (e) {
        console.warn('GPS editor:', e); // the editor works without it
        this.close();
      }
    },
    close() {
      if (!ed) return;
      cancelAnimationFrame(raf);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousemove', onMove);
      clearDrawing();
      self.TM.tools?.hideLine(false);
      ui?.box.remove();
      ed = ui = null;
      placing = false;
    },
    // For tools/test/gps.mjs.
    state: () => ({ open: isOpen(), placing, sel, brush, drawn: drawn.length, ghost: !!ghost, clips: clips() }),
    tap,
  };
})();
