// The editor with a controller, on consoles and computers. Building aims at the middle of the view, as on a phone:
//   left stick moves, right stick turns, triggers zoom, A builds (or selects), X erases, Y rotates, B puts away,
//   LB and RB change the height, D-pad: up blocks, left undo, right redo, down picks up. Menu tests, View opens the menus.
// In the menus and in every window nsws_padnav.js moves a ring between the buttons, and in a Test nsws_gamepad.js drives.
// Those two and nsws_wheel.js are Not So Weekly Shorts' files (mod/): keep the copies equal.
(function () {
  'use strict';
  // Outside a Test the controller belongs to this file.
  window.__nswsPadOnlyDriving = true;
  if (!navigator.getGamepads) return;
  const DEAD = 0.18, TURN = 2.2, TILT = 1.6, ZOOM = 1.6, REPEAT_AFTER_MS = 380, REPEAT_MS = 120;
  const [A, B, X, Y, LB, RB, LT, RT, VIEW, MENU] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [UP, DOWN, LEFT, RIGHT] = [12, 13, 14, 15];

  // The car being driven, for nsws_padnav.js: once it finished, the controller is for the menus again.
  const hud = self.TM?.hud, focus = hud?.focus;
  if (focus) hud.focus = function (car) {
    self.__bePlayer = () => car;
    return focus.apply(this, arguments);
  };

  const editor = () => self.__beCupEditor ?? null;
  const hand = () => editor()?.hand ?? null;
  const nav = () => window.__nswsPadNav;
  const building = () => !!editor()?.select.ok();
  const pad = () => [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === 'standard' && !window.__nswsWheel?.isWheel(p)) ?? null;

  // menu: the ring is in the editor's own buttons. self.__bePadOff: it is in the bar around this frame (nsws_bridge.js).
  let menu = false, using = false, was = new Set(), last = 0, held = null, repeat = null, ui = null;

  window.__nswsPadGate = {
    active: () => (self.__bePadOff ? false : building() ? menu : null),
    edge(dir) {
      if (dir !== 'up' || !self.__bePadBar) return;
      setMenu(false);
      self.__bePadOff = true;
      self.__bePadBar();
    },
    back() {
      if (!building() || !menu) return false;
      setMenu(false);
      return true;
    },
  };
  function setMenu(on, at) {
    if (menu === on) return;
    menu = on;
    draw();
    on ? nav()?.show(at) : nav()?.off();
  }
  // A picked block, the Select tool and the eraser are for building with: back to the track.
  document.addEventListener('click', (e) => {
    if (menu && e.target.closest?.('.part-panel .tm-grid button, .be-select-tool, .category-panel > button:has(img[src="images/erase.svg"])')) setTimeout(() => setMenu(false), 0);
  }, !0);

  function letGo() {
    const h = held;
    held = null;
    h?.release?.();
  }
  const hold = (button, press, release) => {
    letGo();
    held = { button, release };
    press();
  };
  function selectHere() {
    const c = document.getElementById('screen'), r = c.getBoundingClientRect();
    const c0 = self.__beTouchUI?.center() ?? [r.left + r.width / 2, r.top + r.height / 2];
    const o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: c0[0], clientY: c0[1] };
    for (const t of ['mousedown', 'mouseup', 'click']) c.dispatchEvent(new MouseEvent(t, o));
  }
  const selectTool = () => document.querySelector('.be-select-tool:not(.selected)')?.click();

  const DO = {
    [A]() {
      const k = hand().kind();
      if (k === 'none') return selectTool(), selectHere();
      if (k === 'area' || k === 'paste') return hand().tap();
      hold(A, () => hand().use(!0), () => hand()?.use(!1));
    },
    [X]() {
      const k = hand().kind(), s = self.TM.select;
      if (k === 'part') return hold(X, () => hand().erase(!0), () => hand()?.erase(!1));
      if (k === 'erase') return hold(X, () => hand().use(!0), () => hand()?.use(!1));
      if (k === 'none') s?.has() ? s.remove() : hand().eraser();
    },
    [Y]() {
      const s = self.TM.select;
      hand().kind() === 'none' && s?.has() ? s.turn() : hand().rotate();
    },
    [B]() {
      const s = self.TM.select;
      if (hand().kind() === 'none' && s?.has()) return s.drop();
      hand().cancel();
      hand().kind() === 'none' && selectTool();
    },
    [LB]: () => hand().height(-1),
    [RB]: () => hand().height(1),
    [LEFT]: () => hand().undo(),
    [RIGHT]: () => hand().redo(),
    [DOWN]() {
      const s = self.TM.select;
      hand().kind() === 'none' && s?.has() ? s.take() : hand().pick();
    },
    [UP]: () => (self.__beTouchUI?.blocks(), 0) || setMenu(true, document.querySelector('.part-panel:not(.hidden) .tm-grid button.selected') ?? document.querySelector('.category-panel > button.selected') ?? document.querySelector('.category-panel > button')),
    [VIEW]: () => (self.__beTouchUI?.menu(), 0) || setMenu(true, document.querySelector('.editor-ui > .top .button')),
    [MENU]: () => hand().test(),
  };
  const AGAIN = new Set([LB, RB, LEFT, RIGHT]);

  // ---- What is on screen: a dot in the middle, and what the buttons do ----

  const NAMES = { none: ['Select', 'Erase'], part: ['Place', 'Erase'], erase: ['Erase', 'Erase'], area: ['Corner', ''], paste: ['Paste', ''] };
  let shown = '';
  function draw() {
    const on = using && building() && !menu && !self.__bePadOff;
    self.__bePadAim = using && building();
    // The open block list covers half of a small screen: away while building, back with D-pad up.
    document.body.classList.toggle('be-pad-build', on);
    if (!on) {
      if (ui) ui.style.display = 'none';
      shown = '';
      return;
    }
    if (!ui) {
      ui = document.createElement('div');
      ui.id = 'be-pad';
      ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;font-family:ForcedSquare,Arial,sans-serif;color:#fff;';
      ui.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.6)"></div>' +
        '<div class="keys" style="position:absolute;left:50%;bottom:max(8px,var(--safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:3px 14px;width:min(56vw,760px);padding:6px 14px;background:rgba(17,32,82,.72);font-size:clamp(12px,1.5vw,20px)"></div>';
      document.body.appendChild(ui);
    }
    ui.style.display = '';
    const mid = self.__beTouchUI?.center();
    Object.assign(ui.firstChild.style, { left: mid ? mid[0] + 'px' : '50%', top: mid ? mid[1] + 'px' : '50%' });
    const k = hand().kind(), [a, x] = NAMES[k], sel = k === 'none' && self.TM.select?.has();
    const list = [['A', a], ['X', sel ? 'Delete' : x], ['Y', 'Rotate'], ['B', 'Put away'], ['LB RB', 'Height'], ['LT RT', 'Zoom'], ['D-pad \u2191', 'Blocks'], ['\u2190 \u2192', 'Undo, redo'], ['\u2193', 'Pick up'], ['View', 'Menus'], ['Menu', 'Test']].filter((r) => r[1]);
    const now = list.join();
    if (now === shown) return;
    shown = now;
    ui.lastChild.replaceChildren(...list.map(([key, text]) => {
      const s = document.createElement('span'), b = document.createElement('b');
      b.textContent = key + ' ';
      b.style.cssText = 'font-weight:normal;color:#ffd26b';
      s.append(b, text);
      return s;
    }));
  }

  const style = document.createElement('style');
  style.textContent = 'body.be-pad-build .editor-ui .part-panel{visibility:hidden;}';
  document.head.appendChild(style);

  const push = (v) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD));
  let ready = false;
  function frame(t) {
    requestAnimationFrame(frame);
    const passed = Math.min(0.1, (t - last) / 1000), p = pad();
    last = t;
    const now = new Set(p ? p.buttons.flatMap((b, i) => (b.pressed || b.value > 0.5 ? [i] : [])) : []);
    if (!building()) menu = false;
    const mine = !!p && building() && !menu && !self.__bePadOff && !document.hidden;
    if (!mine || !ready) {
      letGo();
      // What is held when the track comes back was meant for the menu before it.
      ready = mine && !now.size;
      was = now;
      return draw();
    }
    const [lx = 0, ly = 0, rx = 0, ry = 0] = p.axes.map(push);
    const zoom = (p.buttons[LT]?.value ?? 0) - (p.buttons[RT]?.value ?? 0);
    if (now.size || lx || ly || rx || ry) using = true;
    if (lx || ly || rx || ry || Math.abs(zoom) > 0.05) hand().camera(lx, ly, -rx * TURN * passed, -ry * TILT * passed, Math.exp(zoom * ZOOM * passed), passed);
    held && !now.has(held.button) && letGo();
    repeat && !now.has(repeat.b) && (repeat = null);
    for (const b of now) {
      if (was.has(b) || !DO[b]) continue;
      if (AGAIN.has(b)) repeat = { b, at: t + REPEAT_AFTER_MS };
      DO[b]();
      // The press may have opened a window or the menus.
      if (!building() || menu) break;
    }
    if (repeat && t >= repeat.at && building() && !menu) (repeat.at = t + REPEAT_MS), DO[repeat.b]();
    was = now;
    draw();
  }
  requestAnimationFrame(frame);
  for (const type of ['mousemove', 'mousedown', 'touchstart', 'keydown'])
    addEventListener(type, (e) => {
      if (!e.isTrusted) return;
      using = false;
      menu = false;
    }, { capture: true, passive: true });
})();
