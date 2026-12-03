// Editor tools for going back and forth between building and testing. Page only, loaded after tm_menu.js.
// - Driving line: every Test run is recorded, and back in the editor the line you drove is drawn on the track,
//   coloured by speed, with a pin where the run ended. Hover the line for the speed and time at that point.
// - Test runs: a list of the runs since the editor opened, with times, checkpoints reached and the gap to the best.
// - Test from checkpoint: like a respawn in Trackmania, a Test can start at any checkpoint with the speed, race time and
//   checkpoints the car had when it last went through it in a Test (never driven through: a standing start, at 0:00).
// - Recovery: unsaved changes are copied to this browser every few seconds, and the next time the editor opens it
//   offers them back (the standalone site only; inside NSWS, NSWS saves the track itself).
// Hooks (tools/patch.js): open / close with the editor, testStart / testEnd round a Test, car() every car frame.
self.TM.tools = (() => {
  const MAX_RUNS = 12;
  const STEP = 20; // ms of physics between recorded points
  const JUMP = 8; // a point this far from the last one is a respawn: the line breaks there
  const WIDTH = 0.55; // half width of the drawn line
  const DROP = 0.04; // the line sits this far below the car's centre, along the car's up: just above the deck
  const RECOVERY_KEY = 'be-recovery';
  const PANEL_KEY = 'be-runs-open';
  const LINE_KEY = 'be-runs-line';

  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
      } catch {}
    },
  };

  let ed = null; // { ctx, three, camera, look }: the open editor
  let testing = false;
  let checkpoints = 0;
  let runs = [];
  let current = null;
  let carRef = null;
  let picked = null; // the run whose line is drawn (null: the latest)
  let showLine = store.get(LINE_KEY) != '0';
  let mesh = null;
  let pin = null;
  let ui = null;
  let nextId = 1;

  // ---- recording ----------------------------------------------------------------------------------------------
  // own: false for ghosts, which are updated like the player's car. A run is listed once the car sets off and ends
  // on the physics frame it finishes, not on the next drawn one: nothing counts from there until the reset.
  function car(obj, s, own) {
    if (!testing || own === false || !s || !s.position || s.finishFrames != null) return;
    if (!current || obj !== carRef || s.frames < current.last) {
      const r = { id: null, pts: [], last: -Infinity, cp: 0, total: checkpoints, finish: null, max: 0, from: armed?.label ?? null };
      carRef = obj;
      current = r;
      obj.addFinishCallback(() => {
        if (!testing || r !== current) return;
        const end = obj.getCarState();
        list(r);
        point(r, end);
        r.finish = end.finishFrames;
      });
    }
    if (s.hasStarted) list(current);
    if (s.frames - current.last >= STEP) point(current, s);
  }

  // Over the limit the oldest run without a finish goes first, then the oldest finish that isn't the best.
  function list(r) {
    if (r.id != null) return;
    r.id = nextId++;
    runs.push(r);
    if (runs.length <= MAX_RUNS) return;
    const past = runs.slice(0, -1),
      best = Math.min(...past.map((o) => o.finish ?? Infinity)),
      drop = past.find((o) => o.finish == null) ?? past.find((o) => o.finish > best) ?? past[0];
    runs.splice(runs.indexOf(drop), 1);
  }

  function point(r, s) {
    const f = s.frames,
      p = s.position,
      q = s.quaternion,
      prev = r.pts[r.pts.length - 1];
    r.pts.push({
      x: p.x,
      y: p.y,
      z: p.z,
      // The car's up and right axes, from its rotation: the line lies flat on whatever the car drives on.
      ux: 2 * (q.x * q.y - q.w * q.z),
      uy: 1 - 2 * (q.x * q.x + q.z * q.z),
      uz: 2 * (q.y * q.z + q.w * q.x),
      rx: 1 - 2 * (q.y * q.y + q.z * q.z),
      ry: 2 * (q.x * q.y + q.w * q.z),
      rz: 2 * (q.x * q.z - q.w * q.y),
      v: Math.abs(s.speedKmh ?? 0),
      f,
      gap: !!prev && Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > JUMP,
    });
    r.last = f;
    r.cp = s.nextCheckpointIndex ?? r.cp;
    r.max = Math.max(r.max, Math.abs(s.speedKmh ?? 0));
  }

  // ---- the line -----------------------------------------------------------------------------------------------
  const shown = () => (picked != null ? runs.find((r) => r.id == picked) : null) ?? [...runs].reverse().find((r) => r.pts.length > 1) ?? null;
  // Slow is blue, through green and yellow, to red at the run's top speed.
  function speedColor(v, max) {
    const t = Math.max(0, Math.min(1, v / max)),
      h = (1 - t) * 0.66,
      k = (n) => (n + h * 12) % 12,
      f = (n) => 0.5 - 0.5 * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [f(0), f(8), f(4)];
  }
  const topOf = (r) => Math.max(100, r.max);

  function removeLine() {
    for (const m of [mesh, pin]) {
      if (!m) continue;
      ed?.ctx.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    mesh = pin = null;
  }

  function drawLine() {
    removeLine();
    const r = shown();
    if (!ed || testing || !showLine || !r || r.pts.length < 2) return;
    const T = ed.three,
      P = r.pts,
      top = topOf(r),
      pos = [],
      col = [],
      at = []; // the point each triangle belongs to, for hovering
    const corner = (p, side) => [p.x - p.ux * DROP + p.rx * WIDTH * side, p.y - p.uy * DROP + p.ry * WIDTH * side, p.z - p.uz * DROP + p.rz * WIDTH * side];
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i],
        b = P[i + 1];
      if (b.gap) continue;
      const ca = speedColor(a.v, top),
        cb = speedColor(b.v, top),
        al = corner(a, -1),
        ar = corner(a, 1),
        bl = corner(b, -1),
        br = corner(b, 1);
      pos.push(...al, ...ar, ...bl, ...ar, ...br, ...bl);
      col.push(...ca, ...ca, ...cb, ...ca, ...cb, ...cb);
      at.push(i, i);
    }
    const g = new T.LoY();
    g.setAttribute('position', new T.THS(new Float32Array(pos), 3));
    g.setAttribute('color', new T.THS(new Float32Array(col), 3));
    mesh = new T.eaF(g, new T.V9B({ vertexColors: true, side: 2, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    mesh.renderOrder = 10;
    mesh.userData.at = at;
    mesh.userData.run = r;
    ed.ctx.scene.add(mesh);

    // A pin where the run ended: green on a finish, red where the car stopped, fell or was reset.
    const e = P[P.length - 1],
      h = 2.2,
      s = 0.6,
      c = [e.x + e.ux * h, e.y + e.uy * h, e.z + e.uz * h],
      tip = [e.x, e.y, e.z],
      ring = [
        [c[0] + s, c[1], c[2]],
        [c[0], c[1], c[2] + s],
        [c[0] - s, c[1], c[2]],
        [c[0], c[1], c[2] - s],
      ],
      head = [c[0] + e.ux * s * 1.4, c[1] + e.uy * s * 1.4, c[2] + e.uz * s * 1.4],
      pp = [];
    for (let k = 0; k < 4; k++) pp.push(...ring[k], ...ring[(k + 1) % 4], ...tip, ...ring[(k + 1) % 4], ...ring[k], ...head);
    const pg = new T.LoY();
    pg.setAttribute('position', new T.THS(new Float32Array(pp), 3));
    pin = new T.eaF(pg, new T.V9B({ color: r.finish != null ? 0x2fd05a : 0xe8392c, side: 2, depthTest: false, transparent: true }));
    pin.renderOrder = 11;
    ed.ctx.scene.add(pin);
  }

  // ---- hovering the line --------------------------------------------------------------------------------------
  let ray = null;
  function hover(e) {
    if (!ed || !mesh || testing) return hideTip();
    const cv = ed.ctx.canvas,
      b = cv.getBoundingClientRect(),
      cam = ed.camera();
    if (!cam || e.target !== cv) return hideTip(); // over the 3D view, not a panel on top of it
    ray ??= new ed.three.tBo();
    // A locked cursor's clientX stands still: it points at the middle of the screen.
    const mid = self.__beCursorLock?.locked(),
      x = mid ? b.left + b.width / 2 : e.clientX,
      y = mid ? b.top + b.height / 2 : e.clientY;
    ray.setFromCamera({ x: ((x - b.left) / b.width) * 2 - 1, y: -((y - b.top) / b.height) * 2 + 1 }, cam);
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit) return hideTip();
    const r = mesh.userData.run,
      p = r.pts[mesh.userData.at[hit.faceIndex]];
    ui.tip.textContent = Math.round(p.v) + ' km/h  ·  ' + clock(p.f);
    ui.tip.style.left = x + 14 + 'px';
    ui.tip.style.top = y + 14 + 'px';
    ui.tip.hidden = false;
  }
  const hideTip = () => ui && (ui.tip.hidden = true);

  // ---- the runs panel -----------------------------------------------------------------------------------------
  const clock = (ms) => {
    const m = Math.floor(ms / 60000),
      s = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
    return m + ':' + s;
  };

  // A stopwatch, drawn like the game's own white button icons.
  const ICON =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><circle cx="12" cy="13.5" r="8.5"/><path d="M12 13.5V8.6M9 2h6M12 2v3M19.2 5.8l1.6-1.6" stroke-linecap="round"/></svg>',
    );

  let css = null;
  function addCSS() {
    css = document.createElement('style');
    css.textContent = `
.be-runs { display: inline-block; position: relative; vertical-align: top; margin: -1px 0 0 -6px; }
.be-runs [hidden], .be-tip[hidden], .be-recover[hidden] { display: none !important; }
.be-runs > .be-runs-tab { padding: 6px 7px 6px 16px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); background: var(--surface-secondary-color); pointer-events: auto; }
.be-runs > .be-runs-tab > .button { white-space: nowrap; }
.be-runs > .be-runs-tab > .button > .be-last { margin-left: 10px; font-size: 24px; opacity: 0.75; }
.be-runs > .be-runs-tab > .button.open { background-color: var(--button-hover-color); }
.be-runs > .be-runs-panel { position: absolute; left: 0; top: calc(100% + 6px); box-sizing: border-box; width: 540px; padding: 12px 26px 14px 12px;
  clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); color: var(--text-color); background-color: var(--surface-color); pointer-events: auto; font-size: 22px; }
.be-runs-panel > .be-runs-head { display: flex; align-items: center; gap: 12px; margin: 0 0 8px 0; }
.be-runs-panel > .be-runs-head > span { flex: 1; font-size: 26px; }
.be-runs-panel .button.be-small { padding: 4px 16px; font-size: 20px; }
.be-runs-panel > .be-legend { display: flex; align-items: center; gap: 8px; margin: 0 0 8px 0; font-size: 17px; }
.be-runs-panel > .be-legend > i { flex: 1; height: 8px; background: linear-gradient(90deg, hsl(240 100% 55%), hsl(180 100% 50%), hsl(120 100% 45%), hsl(60 100% 50%), hsl(0 100% 55%)); }
.be-runs-panel > .be-list { max-height: 214px; overflow-y: auto; scrollbar-width: thin; }
.be-runs-panel > .be-list > .button { display: flex; gap: 12px; box-sizing: border-box; width: calc(100% - 4px); margin: 0 0 4px 0; padding: 5px 20px; font-size: 20px; text-align: left; white-space: nowrap; }
.be-runs-panel > .be-list > .button.sel { background-color: var(--button-hover-color); }
.be-runs-panel > .be-list > .button > .be-n { width: 34px; opacity: 0.6; }
.be-runs-panel > .be-list > .button > .be-res { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.be-runs-panel > .be-list > .button > .be-gap.best { color: #ffd84a; }
.be-runs-panel > .be-empty { margin: 4px 0 2px 0; font-size: 19px; line-height: 1.35; color: var(--text-color); opacity: 0.8; white-space: normal; }
.be-runs-panel > .be-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
.be-tip { position: fixed; z-index: 20; padding: 4px 14px; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); font-size: 18px; color: var(--text-color);
  background-color: var(--surface-color); pointer-events: none; white-space: nowrap; }
.be-recover { position: absolute; left: 50%; bottom: 14px; z-index: 4; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 10px 26px 10px 18px;
  clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); color: var(--text-color); background-color: var(--surface-color); pointer-events: auto; font-size: 22px; white-space: nowrap; }
.be-recover > .button { padding: 4px 16px; font-size: 20px; }
.be-cp-pick { position: fixed; inset: 0; z-index: 15; pointer-events: none; }
.be-cp-hint { position: absolute; left: 50%; top: 96px; transform: translateX(-50%); padding: 8px 26px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  font-size: 24px; color: var(--text-color); background-color: var(--surface-color); white-space: nowrap; }
.be-cp-tag { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; padding: 4px 16px 6px; border: 0;
  clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); font: inherit; font-size: 18px; line-height: 1.15; color: var(--text-color);
  background-color: #1f8a4c; pointer-events: auto; cursor: pointer; white-space: nowrap; }
.be-cp-tag.edge { opacity: 0.75; }
.be-cp-tag:hover { background-color: #27b062; }
.be-cp-tag.cold { background-color: var(--surface-color); }
.be-cp-tag.cold:hover { background-color: var(--button-hover-color); }
.be-cp-tag > b { font-weight: normal; font-size: 21px; }
.be-cp-tag > span { opacity: 0.85; }
`;
    document.head.appendChild(css);
    window.addEventListener('mousemove', hover, { passive: true });
  }

  // Builds the Runs tab next to the track name in this editor's top bar, and its drop-down panel. The tab lives in the
  // editor's own UI, so it hides with it while testing. Returns null if the editor has no top bar to put it in.
  function makeUI() {
    css ?? addCSS();
    const root = document.querySelector('#ui > .editor-ui') ?? document.querySelector('.editor-ui'),
      settings = root?.querySelector('.top > .track-settings-container');
    if (!settings) return null;
    const box = document.createElement('div');
    box.className = 'be-runs';
    box.innerHTML =
      '<div class="be-runs-tab"><button class="button" title="Your test runs, and the line you drove"><img class="button-icon" src="' + ICON + '"> Runs<span class="be-last"></span></button></div>' +
      '<div class="be-runs-panel" hidden>' +
      '<div class="be-runs-head"><span>Test runs</span><button class="button be-small be-line" title="Draw the line you drove on the track"></button></div>' +
      '<div class="be-legend"><span>0</span><i></i><span class="be-top"></span></div>' +
      '<div class="be-list"></div>' +
      '<p class="be-empty">Press Test and drive. The line you take is drawn on the track, coloured by speed, and you can hover it for the speed at any point.</p>' +
      '<div class="be-foot"><button class="button be-small be-end" title="Move the camera to where the selected run ended">Go to end</button><button class="button be-small be-clear">Clear</button></div>' +
      '</div>';
    settings.after(box);
    const tip = document.createElement('div');
    tip.className = 'be-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    const recover = document.createElement('div');
    recover.className = 'be-recover';
    recover.hidden = true;
    recover.innerHTML = '<span></span><button class="button be-restore">Restore</button><button class="button be-discard">Discard</button>';
    root.appendChild(recover);

    const q = (s) => box.querySelector(s);
    const u = { box, tip, recover, tab: q('.be-runs-tab > .button'), last: q('.be-last'), panel: q('.be-runs-panel'), list: q('.be-list'), empty: q('.be-empty'), top: q('.be-top'), line: q('.be-line'), legend: q('.be-legend'), foot: q('.be-foot'), clear: q('.be-clear'), end: q('.be-end') };
    u.panel.hidden = store.get(PANEL_KEY) != '1';
    u.tab.addEventListener('click', () => {
      u.panel.hidden = !u.panel.hidden;
      store.set(PANEL_KEY, u.panel.hidden ? '0' : '1');
      refresh();
    });
    u.line.addEventListener('click', () => {
      showLine = !showLine;
      store.set(LINE_KEY, showLine ? '1' : '0');
      drawLine();
      refresh();
    });
    u.end.addEventListener('click', () => {
      const r = shown(),
        e = r?.pts[r.pts.length - 1];
      if (e) ed?.look?.(e.x, e.y, e.z);
      hideTip();
    });
    u.clear.addEventListener('click', () => {
      runs = [];
      picked = null;
      current = null;
      drawLine();
      refresh();
    });
    // Clicks and the wheel on the panel stay on the panel instead of building or zooming underneath.
    for (const ev of ['mousedown', 'touchstart', 'wheel']) box.addEventListener(ev, (e) => e.stopPropagation());
    return u;
  }

  function refresh() {
    if (!ui) return;
    const done = runs.filter((r) => r.pts.length > 1),
      best = Math.min(...done.filter((r) => r.finish != null && !r.from).map((r) => r.finish)),
      sel = shown(),
      last = done[done.length - 1];
    ui.tab.classList.toggle('open', !ui.panel.hidden);
    ui.last.textContent = last ? (last.finish != null ? clock(last.finish) + (last.finish == best && !last.from && done.length > 1 ? ' ★' : '') : 'No finish') : '';
    ui.line.textContent = 'Line: ' + (showLine ? 'On' : 'Off');
    ui.list.textContent = '';
    for (const r of [...done].reverse()) {
      const row = document.createElement('button'),
        n = document.createElement('span'),
        res = document.createElement('span'),
        gap = document.createElement('span');
      row.className = 'button' + (r === sel ? ' sel' : '');
      n.className = 'be-n';
      res.className = 'be-res';
      gap.className = 'be-gap';
      n.textContent = '#' + r.id;
      if (r.from) {
        res.textContent = 'From ' + r.from + '  ·  ' + (r.finish != null ? clock(r.finish) : 'No finish  ·  ' + clock(r.last));
        row.title = 'Show this run’s line (started from a checkpoint, so it has no place in the times)';
      } else if (r.finish != null) {
        res.textContent = clock(r.finish) + '  ·  top ' + Math.round(r.max) + ' km/h';
        if (r.finish == best) {
          gap.textContent = '★ best';
          gap.classList.add('best');
        } else gap.textContent = '+' + ((r.finish - best) / 1000).toFixed(3);
      } else res.textContent = 'No finish  ·  ' + (r.total ? 'CP ' + r.cp + '/' + r.total + '  ·  ' : '') + clock(r.last);
      row.append(n, res, gap);
      row.title ||= 'Show this run’s line';
      row.addEventListener('click', () => {
        picked = r.id;
        showLine = true;
        store.set(LINE_KEY, '1');
        drawLine();
        refresh();
      });
      ui.list.appendChild(row);
    }
    ui.empty.hidden = done.length > 0;
    ui.legend.hidden = !sel || !showLine;
    ui.foot.hidden = done.length == 0;
    if (sel) ui.top.textContent = Math.round(topOf(sel)) + ' km/h';
  }

  // ---- recovery -----------------------------------------------------------------------------------------------
  const standalone = window.parent === window;
  let saver = null;
  let wasDirty = false;
  let savedCode = null;

  function autosave() {
    if (!ed || testing || !self.__beEditorDirty || !self.__beEditorCurrent) return;
    const dirty = self.__beEditorDirty();
    if (dirty) {
      try {
        const t = self.__beEditorCurrent();
        // Written again only after a change, not every 4 s while the track stays unsaved.
        if (t.code !== savedCode) {
          store.set(RECOVERY_KEY, JSON.stringify({ name: t.name, code: t.code, time: Date.now() }));
          savedCode = t.code;
        }
      } catch {}
    } else if (wasDirty) {
      store.set(RECOVERY_KEY, null); // saved, or the changes were thrown away on purpose
      savedCode = null;
    }
    wasDirty = dirty;
  }

  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(t).toLocaleDateString();
  };

  function offerRecovery() {
    let saved = null;
    try {
      saved = JSON.parse(store.get(RECOVERY_KEY) ?? 'null');
    } catch {}
    if (!saved || !saved.code) return;
    ui.recover.querySelector('span').textContent = 'Unsaved changes to ' + (saved.name ? '“' + saved.name + '”' : 'an unnamed track') + ' from ' + ago(saved.time) + '.';
    ui.recover.hidden = false;
    ui.recover.querySelector('.be-restore').onclick = () => {
      ui.recover.hidden = true;
      const parsed = self.__beTrackData?.fromExportString(saved.code);
      if (!parsed || !self.__beEditorOpen) return;
      self.__beEditorOpen(parsed.trackMetadata, null, () => Promise.resolve(parsed.trackData));
    };
    ui.recover.querySelector('.be-discard').onclick = () => {
      ui.recover.hidden = true;
      // Only if it still holds the offered copy: editing since then has saved the new changes over it.
      if (store.get(RECOVERY_KEY)?.includes("\"time\":" + saved.time)) store.set(RECOVERY_KEY, null);
    };
  }

  // ---- testing from a checkpoint ------------------------------------------------------------------------------
  // The part rotations (the game's own table: axis, then turn) and the turn its start blocks get on top.
  const ROT = [
    [[0, 0, 0, 1], [0, 0.7071067811865475, 0, 0.7071067811865476], [0, 1, 0, 0], [0, 0.7071067811865476, 0, -0.7071067811865475]],
    [[0, 0, 1, 0], [0.7071067811865475, 0, 0.7071067811865476, 0], [1, 0, 0, 0], [0.7071067811865476, 0, -0.7071067811865475, 0]],
    [[0, 0, -0.7071067811865477, 0.7071067811865475], [0.5, 0.5, -0.5, 0.5], [0.7071067811865475, 0.7071067811865477, 0, 0], [0.5, 0.5, 0.5, -0.5]],
    [[0, 0, 0.7071067811865475, 0.7071067811865476], [0.5, -0.5, 0.5, 0.5], [0.7071067811865476, -0.7071067811865475, 0, 0], [0.5, -0.5, -0.5, -0.5]],
    [[0.7071067811865475, 0, 0, 0.7071067811865476], [0.5, 0.5, 0.5, 0.5], [0, 0.7071067811865476, 0.7071067811865475, 0], [-0.5, 0.5, 0.5, -0.5]],
    [[-0.7071067811865477, 0, 0, 0.7071067811865475], [-0.5, -0.5, 0.5, 0.5], [0, -0.7071067811865475, 0.7071067811865477, 0], [0.5, -0.5, 0.5, -0.5]],
  ];
  const qMul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
  const qRot = ([x, y, z, w], [vx, vy, vz]) => {
    const tx = 2 * (y * vz - z * vy),
      ty = 2 * (z * vx - x * vz),
      tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx];
  };
  const PART = 5; // world units per grid step
  // Where the physics puts a respawn: this far above the gate's floor and behind it (measured on a wood checkpoint).
  const RESPAWN_UP = 0.35,
    RESPAWN_BACK = 1.35;

  let gates = []; // the checkpoints: { key, order, at: [x, y, z] world, quat }
  const crossed = new Map(); // gate key -> what the car had going through it (tm_runtime.js cpCapture)
  let armed = null; // where the next Test starts (and its restarts), till it ends
  let picking = null;

  function gatesOf(track) {
    try {
      return track.getCheckpoints().map((g) => {
        // A gate turned 45 degrees (rotation 0.5, 1.5, ...) isn't in the table: tm_runtime.js turns it.
        const turn = (g.rotation % 1 ? self.TM?.quat?.(g.rotation, g.rotationAxis) : ROT[g.rotationAxis]?.[g.rotation]) ?? [0, 0, 0, 1],
          quat = qMul(turn, [0, 1, 0, 0]),
          d = g.detector?.center,
          c = Array.isArray(d) ? d : d ? [d.x, d.y, d.z] : [0, 0, 0],
          off = qRot(turn, c),
          base = [g.x * PART, g.y * PART, g.z * PART],
          fwd = qRot(quat, [0, 0, 1]),
          up = qRot(turn, [0, RESPAWN_UP, 0]),
          gate = qRot(turn, [c[0], 0, c[2]]);
        return {
          key: g.x + ',' + g.y + ',' + g.z,
          order: g.checkpointOrder,
          at: [base[0] + off[0], base[1] + off[1], base[2] + off[2]],
          respawn: [0, 1, 2].map((k) => base[k] + gate[k] + up[k] - fwd[k] * RESPAWN_BACK),
          quat,
        };
      });
    } catch {
      return [];
    }
  }
  const floatsOf = (ints) => Array.from(new Float32Array(Int32Array.from(ints).buffer));

  // From the worker: the player's car just went through a checkpoint.
  function cpCross(d) {
    if (!testing || armed?.cp >= d.cp || !Array.isArray(d.respawn)) return;
    const f = floatsOf(d.respawn),
      pos = [f[0], f[1], f[2]],
      dist = (g) => Math.hypot(g.at[0] - pos[0], g.at[1] - pos[1], g.at[2] - pos[2]),
      near = (list) => list.reduce((a, g) => (!a || dist(g) < dist(a) ? g : a), null),
      g = near(gates.filter((g) => g.order == d.cp - 1)) ?? near(gates);
    if (!g || dist(g) > 40) return;
    crossed.set(g.key, { ...d, pos, quat: [f[4], f[5], f[6], f[7]] });
  }

  // How a Test from this checkpoint starts.
  function spawnAt(g) {
    const c = crossed.get(g.key),
      n = gates.filter((o) => o.order <= g.order).map((o) => o.order).filter((o, i, a) => a.indexOf(o) == i).length,
      label = 'CP ' + n;
    if (!c) {
      const pos = g.respawn;
      return { label, pos, quat: g.quat, speed: 0, frames: 0, next: g.order + 1, cp: g.order + 1, respawn: Array.from(new Int32Array(Float32Array.from([...pos, 0, ...g.quat, 0]).buffer)).map((v, i) => (i == 8 ? g.order + 1 : v)), fx: null };
    }
    const fwd = qRot(c.quat, [0, 0, 1]),
      along = c.vel[0] * fwd[0] + c.vel[1] * fwd[1] + c.vel[2] * fwd[2];
    return { label, kmh: c.kmh, pos: c.pos, quat: c.quat, speed: along > 0 ? Math.hypot(...c.vel) : 0, frames: c.frames, next: c.cp, cp: c.cp, respawn: c.respawn, fx: c.fx };
  }

  // Pick mode: a tag on every checkpoint; clicking one (or near it) starts the Test there. Escape or a click away stops.
  function pickCheckpoint(track, start) {
    stopPicking();
    if (!ed) return 'closed';
    gates = gatesOf(track);
    if (!gates.length) return 'none';
    css ?? addCSS();
    const box = document.createElement('div');
    box.className = 'be-cp-pick';
    const hint = document.createElement('div');
    hint.className = 'be-cp-hint';
    hint.textContent = 'Click a checkpoint to test from it  ·  Esc to cancel';
    box.appendChild(hint);
    const tags = gates.map((g) => {
      const sp = spawnAt(g),
        t = document.createElement('button');
      t.className = 'be-cp-tag' + (crossed.has(g.key) ? '' : ' cold');
      t.innerHTML = '<b></b><span></span>';
      t.querySelector('b').textContent = sp.label;
      t.querySelector('span').textContent = crossed.has(g.key) ? Math.round(sp.kmh ?? sp.speed * 3.6) + ' km/h  ·  ' + clock(sp.frames) : 'Standing start';
      t.addEventListener('mousedown', (e) => (e.stopPropagation(), e.preventDefault()));
      t.addEventListener('click', (e) => (e.stopPropagation(), go(g)));
      box.appendChild(t);
      return { g, t, sx: 0, sy: 0, on: false };
    });
    document.body.appendChild(box);
    const go = (g) => {
      armed = spawnAt(g);
      stopPicking();
      start();
    };
    const cv = ed.ctx.canvas,
      v = new ed.three.Pq0();
    const place = () => {
      const cam = ed?.camera(),
        b = cv.getBoundingClientRect();
      if (!cam) return;
      // One out of view is pinned to the edge on its side, still clickable.
      for (const m of tags) {
        v.set(m.g.at[0], m.g.at[1] + 1.5, m.g.at[2]).project(cam);
        const behind = v.z > 1;
        let x = behind ? -v.x : v.x,
          y = behind ? -v.y : v.y;
        m.on = !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1;
        if (!m.on) {
          const k = 1 / Math.max(Math.abs(x), Math.abs(y), 1e-6);
          (x *= k), (y *= k);
        }
        m.sx = b.left + Math.min(b.width - 90, Math.max(90, ((x + 1) / 2) * b.width));
        m.sy = b.top + Math.min(b.height - 10, Math.max(150, ((1 - y) / 2) * b.height));
        m.t.classList.toggle('edge', !m.on);
        m.t.style.transform = 'translate(' + Math.round(m.sx) + 'px,' + Math.round(m.sy) + 'px) translate(-50%, -100%)';
      }
      picking.raf = requestAnimationFrame(place);
    };
    const onDown = (e) => {
      if (e.target !== cv) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.button != 0) return stopPicking();
      const near = tags.filter((m) => m.on).map((m) => ({ m, d: Math.hypot(m.sx - e.clientX, m.sy - e.clientY) })).sort((a, b) => a.d - b.d)[0];
      near && near.d < 80 ? go(near.m.g) : stopPicking();
    };
    const onKey = (e) => {
      if (e.code != 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      stopPicking();
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    picking = { box, onDown, onKey, raf: requestAnimationFrame(place) };
    return 'picking';
  }
  function stopPicking() {
    if (!picking) return;
    cancelAnimationFrame(picking.raf);
    window.removeEventListener('mousedown', picking.onDown, true);
    window.removeEventListener('keydown', picking.onKey, true);
    picking.box.remove();
    picking = null;
  }

  return {
    car,
    cpCross,
    pickCheckpoint,
    picking: () => !!picking,
    // The start of a Test from a checkpoint (main.bundle.js gs), or null for the track's own start.
    spawn: () => (testing ? armed : null),
    crossings: () => crossed, // for tests
    runs: () => runs, // for tools/test/tools.mjs
    // What is drawn, for tools/test/tools.mjs.
    drawn: () => ({ line: !!mesh, pin: pin ? pin.geometry.attributes.position.count : 0, inScene: !!pin && ed?.ctx.scene.children.includes(pin) }),
    // ctx: the renderer context (scene, canvas); three: the bundle's three.js; camera(): the editor camera;
    // look(x, y, z): points the editor camera at a spot.
    open(ctx, three, camera, look) {
      ed = { ctx, three, camera, look };
      ui = makeUI();
      runs = [];
      picked = null;
      current = null;
      refresh();
      if (standalone && ui) {
        wasDirty = false;
        offerRecovery();
        saver = setInterval(autosave, 4000);
      }
    },
    close() {
      stopPicking();
      crossed.clear();
      armed = null;
      removeLine();
      clearInterval(saver);
      hideTip();
      ui?.tip.remove();
      ui = null; // the tab and the recovery bar go with the editor's own UI
      ed = null;
      testing = false;
    },
    // Another track was loaded into the open editor: the runs belong to the one before.
    loaded() {
      crossed.clear();
      runs = [];
      picked = null;
      current = null;
      drawLine();
      refresh();
    },
    // trackMesh: the editor's track, for its checkpoint count.
    testStart(trackMesh) {
      autosave();
      stopPicking();
      testing = true;
      carRef = current = null;
      try {
        checkpoints = trackMesh.getTotalNumberOfCheckpointIndices() ?? 0;
      } catch {
        checkpoints = 0;
      }
      gates = gatesOf(trackMesh);
      removeLine();
      hideTip();
      if (ui) ui.recover.hidden = true;
    },
    testEnd() {
      testing = false;
      carRef = current = null;
      runs = runs.filter((r) => r.pts.length > 1);
      // Runs from another track (one loaded or generated since) start somewhere else: drop them.
      const last = runs.filter((r) => !r.from).pop();
      if (last) runs = runs.filter((r) => r.from || Math.hypot(r.pts[0].x - last.pts[0].x, r.pts[0].y - last.pts[0].y, r.pts[0].z - last.pts[0].z) < 30);
      armed = null;
      picked = null;
      drawLine();
      refresh();
    },
    // The line of the best finished run since the editor opened (else the longest run), for Auto deco
    // (tm_autodeco.js): [{x, y, z, v}] in world units, or null when nothing was driven. keep(run): which runs count.
    bestLine(keep = () => true) {
      const mine = runs.filter((r) => !r.from && keep(r)),
        done = mine.filter((r) => r.finish != null);
      const r = done.length ? done.reduce((a, b) => (b.finish < a.finish ? b : a)) : mine.reduce((a, b) => (!a || b.pts.length > a.pts.length ? b : a), null);
      return r && r.pts.length > 10 ? { pts: r.pts.map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.v })), finished: r.finish != null } : null;
    },
  };
})();
