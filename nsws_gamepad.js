// Controller support (Gamepad API, standard layout, Xbox names). Driving goes straight into the race's controls;
// respawn, restart, pause and the camera press a key they are bound to; Rocket League moves join that mod's inputs.
// Every action takes two controller inputs, rebound in Settings > Controller. A steering wheel steers and brakes through
// mod/nsws_wheel.js, and only its buttons are read here. A stick bound to both Turn left and Turn right taps like a wheel
// (Stick steering below), unless a wheel is plugged in too.
(function () {
    if (!navigator.getGamepads) return;
    const TRIGGER = 0.25, PICK = 0.6;
    const BINDS_KEY = "_nswsPadBinds";
    // An input is "b<button>" or "a<axis><+|->"; across = sideways axes (0, 2), which steer from a lighter push.
    const BUTTONS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "Left stick press", "Right stick press", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Home"];
    const AXES = { "a0-": "Left stick left", "a0+": "Left stick right", "a1-": "Left stick up", "a1+": "Left stick down", "a2-": "Right stick left", "a2+": "Right stick right", "a3-": "Right stick up", "a3+": "Right stick down" };
    // What the menus use, so pressing it there does nothing in the race.
    const MENU_INPUTS = new Set(["b0", "b1", "b4", "b5", "b12", "b13", "b14", "b15", "a0-", "a0+", "a1-", "a1+", "a2-", "a2+", "a3-", "a3+"]);
    const across = i => i % 2 === 0;
    // [id, label, defaults]. kind: drive (the race's controls), key (a KeyBind's key), rocket (Rocket League move).
    const ACTIONS = [
        ["up", "Accelerate", ["b7", null], "drive"],
        ["down", "Brake", ["b6", null], "drive"],
        ["left", "Turn left", ["a0-", "b14"], "drive"],
        ["right", "Turn right", ["a0+", "b15"], "drive"],
        ["reset", "Checkpoint reset", ["b3", null], "key", 4],
        ["restart", "Start reset", ["b8", null], "key", 5],
        ["camera", "Cockpit camera", ["b11", null], "key", 6],
        ["pause", "Pause", ["b9", null], "key", 8],
        ["jump", "Jump", ["b0", null], "rocket"],
        ["boost", "Boost", ["b1", null], "rocket"],
        ["roll", "Air roll", ["b2", null], "rocket"],
        ["rollLeft", "Air roll left", ["b4", null], "rocket"],
        ["rollRight", "Air roll right", ["b5", null], "rocket"],
        ["pitchDown", "Tilt nose down", ["a1-", null], "rocket"],
        ["pitchUp", "Tilt nose up", ["a1+", null], "rocket"]
    ];

    const read = (key, fallback) => {
        try {
            return localStorage.getItem(key) ?? fallback;
        } catch (e) {
            return fallback;
        }
    };
    const valid = v => "string" == typeof v && (/^b\d+$/.test(v) || v in AXES);
    function loadBinds() {
        let saved = {};
        try {
            saved = JSON.parse(read(BINDS_KEY, "{}")) || {};
        } catch (e) {}
        const out = {};
        for (const [id, , def] of ACTIONS) {
            const v = saved[id];
            out[id] = Array.isArray(v) && 2 === v.length ? v.map(k => valid(k) ? k : null) : def.slice();
        }
        return out;
    }
    let binds = loadBinds();
    function saveBinds() {
        try {
            localStorage.setItem(BINDS_KEY, JSON.stringify(binds));
        } catch (e) {}
    }
    const inputName = k => !k ? "" : k[0] === "b" ? BUTTONS[+k.slice(1)] ?? "Button " + k.slice(1) : AXES[k];

    let controls = null;
    let wrote = {};
    let down = new Set();
    let keyCodes = new Map();
    let padAt = 0, otherAt = 0;
    let running = false;
    // Rebinding: the next input pressed goes to capture; inputs held when it started (or just bound) wait for release.
    let capture = null;
    let ignored = new Set();

    const wheel = () => window.__nswsWheel;
    // The first controller; a steering wheel only when there is nothing else, since its axes are pedals.
    function firstPad() {
        const pads = [...navigator.getGamepads()].filter(p => p && p.connected);
        return pads.find(p => !wheel()?.isWheel(p)) ?? pads[0] ?? null;
    }
    const isWheel = pad => !!wheel()?.isWheel(pad);

    // ---- Stick steering: how far the stick is pushed becomes taps and holds, as a wheel's angle does ----
    const STICK_KEY = "_nswsStick";
    const STICK_DEFAULTS = { mode: "tap", dead: 15, full: 90 };
    function loadStick() {
        let s = null;
        try {
            s = JSON.parse(read(STICK_KEY, "null"));
        } catch (e) {}
        const c = Object.assign({}, STICK_DEFAULTS);
        if (!s || typeof s !== "object") return c;
        if (["tap", "plain"].includes(s.mode)) c.mode = s.mode;
        if (Number.isInteger(s.dead) && s.dead >= 0 && s.dead <= 40) c.dead = s.dead;
        if (Number.isInteger(s.full) && s.full >= 30 && s.full <= 100) c.full = s.full;
        c.full = Math.max(c.full, c.dead + 10);
        return c;
    }
    let stick = loadStick();
    function saveStick() {
        try {
            localStorage.setItem(STICK_KEY, JSON.stringify(stick));
        } catch (e) {}
    }
    // The sideways axis whose two ends are bound to Turn left and Turn right, or null.
    function stickAxis() {
        for (const k of binds.left) {
            const m = /^a(\d+)-$/.exec(k ?? "");
            if (m && binds.right.includes("a" + m[1] + "+")) return +m[1];
        }
        return null;
    }
    const stickSteers = pad => stick.mode === "tap" && !!pad && !isWheel(pad) && null != stickAxis() && !wheel()?.find();
    // The turn (-1 to 1) for the stick at v, with the dead zone let go of a bit nearer the middle than it is left.
    function stickTurnOf(v, wasTurning, cfg = stick) {
        const m = Math.abs(v), dead = cfg.dead / 100, full = cfg.full / 100;
        if (!(m > (wasTurning ? dead * 0.6 : dead))) return 0;
        const d = Math.min(1, Math.max(0, m - dead * 0.6) / Math.max(0.01, full - dead * 0.6));
        // A turn too small to show in the saved degrees steers nothing, so the recording says what was pressed.
        return Math.abs(window.__nswsStick.degrees(d)) <= 3 ? 0 : Math.sign(v) * d;
    }
    let stickPulser = null, stickTurn = 0;
    function readStick(now) {
        const pad = firstPad(), i = stickAxis();
        if (!stickSteers(pad)) return stickTurn = 0, stickPulser?.reset(), null;
        const v = pad.axes[i] ?? 0;
        // A stick still held from the menus waits to be let go, as a button does.
        const turn = ignored.has("a" + i + (v < 0 ? "-" : "+")) ? 0 : stickTurnOf(v, stickTurn !== 0);
        stickTurn = turn;
        const side = (stickPulser ??= new (wheel().Pulser)()).step(turn, now);
        return { up: false, down: false, left: side < 0, right: side > 0 };
    }

    // The wheel's angle becomes taps much shorter than a screen frame apart, so it is read on a timer while racing.
    // So does a stick that steers.
    const WHEEL_MS = 4;
    let wheelTimer = null;
    let padState = { up: false, right: false, down: false, left: false };
    let wheelState = null;
    // What is recorded beside the keys: the wheel's degrees, or the stick's as a wheel with full steering at __nswsStick.FULL.
    let analog = null;
    function readWheel() {
        const now = performance.now();
        wheelState = analog = null;
        if (!capture && !editorOpen()) {
            wheelState = wheel()?.read(now) ?? null;
            if (wheelState) analog = { deg: wheel().angle() ?? 0, full: wheel().full(), stick: false };
            else if (wheelState = readStick(now)) analog = { deg: window.__nswsStick.degrees(stickTurn), full: window.__nswsStick.FULL, stick: true };
        }
        if (wheelState && (wheelState.up || wheelState.down || wheelState.left || wheelState.right)) padAt = now;
        const on = k => padState[k] || !!wheelState?.[k];
        write({ up: on("up"), right: on("right"), down: on("down"), left: on("left") });
    }
    // Official PolyTrack tracks and Kodub's community tracks keep vanilla rules: keyboard only. The race says which track
    // it is (track() below); on one of those the controller and wheel don't drive, and a notice says why.
    let raceTrack = null, vanilla = false, warned = null, noticeEl = null, noticeTimer = 0;
    function isVanilla(id) {
        const sets = window.__nswsTrackSets?.();
        if (!id || !sets) return false;
        const listed = sets.official.some(t => t.id === id) || sets.kodub.some(t => t.id === id);
        return listed && (window.__nswsTracks?.modeOf?.(id) ?? "normal") === "normal";
    }
    function vanillaNotice() {
        if (warned === raceTrack) return;
        warned = raceTrack;
        const wheelOn = !!wheel()?.find();
        if (!noticeEl) {
            noticeEl = document.createElement("div");
            noticeEl.id = "nsws-pad-vanilla";
            noticeEl.setAttribute("role", "status");
            noticeEl.style.cssText = "position:fixed;left:50%;top:84px;z-index:100600;transform:translateX(-50%);max-width:calc(100vw - 32px);box-sizing:border-box;padding:10px 20px;background:#192042;color:#fff;font-family:ForcedSquare,Arial,sans-serif;font-style:italic;font-size:17px;line-height:1.3;text-align:center;box-shadow:inset 0 -2px 0 #ff6b6b;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%);pointer-events:none;transition:opacity .3s;";
            document.body.appendChild(noticeEl);
        }
        noticeEl.textContent = (wheelOn ? "Steering wheel" : "Controller") + " turned off: it's against vanilla PolyTrack rules on official and community tracks. Use the keyboard here.";
        noticeEl.style.opacity = "1";
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => noticeEl.style.opacity = "0", 6000);
    }

    function wheelLoop() {
        const want = !!controls && !vanilla && (!!wheel()?.find() || stickSteers(firstPad()));
        if (want === (null != wheelTimer)) return;
        want ? wheelTimer = setInterval(readWheel, WHEEL_MS) : (clearInterval(wheelTimer), wheelTimer = null, wheelState = analog = null, stickTurn = 0, stickPulser?.reset());
    }
    // The Custom Tracks editor covers the game and reads the controller itself.
    const editorOpen = () => !!document.querySelector("#nsws-editor:not(.hidden)");
    function held(pad, k) {
        if (isWheel(pad) && k[0] === "a") return false;
        if (k[0] === "b") {
            const b = pad.buttons[+k.slice(1)];
            return !!b && (b.pressed || b.value > TRIGGER);
        }
        const i = +k[1], v = (pad.axes[i] ?? 0) * (k[2] === "-" ? -1 : 1);
        return v > (across(i) ? 0.35 : 0.5);
    }
    function allHeld(pad, at) {
        const out = [];
        pad.buttons.forEach((b, i) => (b.pressed || b.value > at) && out.push("b" + i));
        isWheel(pad) || pad.axes.forEach((v, i) => Math.abs(v) > at && out.push("a" + i + (v < 0 ? "-" : "+")));
        return out;
    }

    // A key bound to the action that no Rocket League move uses, so pressing it does only that.
    function keyFor(bind) {
        const s = window.__nswsKeyBindings?.settings();
        const rocket = new Set(window.__nswsRocket?.allKeys?.() ?? []);
        const list = (s?.getKeyBindings(bind) ?? []).filter(k => k && !k.includes("+") && !rocket.has(k));
        return list[0] ?? null;
    }
    function key(type, code) {
        window.dispatchEvent(new KeyboardEvent(type, { code, key: code.replace(/^Key/, "").toLowerCase(), bubbles: true, cancelable: true }));
    }

    function drive(state) {
        padState = state;
        const on = k => state[k] || !!wheelState?.[k];
        write({ up: on("up"), right: on("right"), down: on("down"), left: on("left") });
    }
    function write(state) {
        for (const k of ["up", "right", "down", "left"]) {
            if (wrote[k] === state[k]) continue;
            wrote[k] = state[k];
            controls && (controls[k] = state[k]);
        }
    }

    function poll() {
        const pad = firstPad();
        if (!pad) {
            running = false;
            wheelLoop();
            release();
            return;
        }
        wheelLoop();
        // In Better Editor's frame this only drives its Tests (tm_pad.js builds with the controller).
        if (editorOpen() || window.__nswsPadOnlyDriving && !controls) {
            release();
            for (const k of allHeld(pad, 0.3)) ignored.add(k);
            return void requestAnimationFrame(poll);
        }
        // Vanilla rules on this track: nothing from the controller or wheel reaches the race.
        if (vanilla && controls) {
            release();
            vanillaNotice();
            for (const k of allHeld(pad, 0.3)) ignored.add(k);
            return void requestAnimationFrame(poll);
        }
        const now = allHeld(pad, 0.5);
        now.length && (padAt = performance.now());
        for (const k of ignored) now.includes(k) || allHeld(pad, 0.3).includes(k) || ignored.delete(k);
        if (capture) {
            const pick = allHeld(pad, PICK).find(k => !ignored.has(k));
            pick ? (ignored.add(pick), capture(pick)) : release();
            return void requestAnimationFrame(poll);
        }
        // The ring in the menus has the controller (mod/nsws_padnav.js); what is held when it lets go isn't for the race.
        if (window.__nswsPadNav?.showing()) for (const k of allHeld(pad, 0.3)) MENU_INPUTS.has(k) && ignored.add(k);
        // A stick that steers is read on the timer (readStick), so its ends don't also steer from here.
        const axis = stickSteers(pad) ? "a" + stickAxis() : null;
        const steerAxis = (id, k) => null != axis && (id === "left" || id === "right") && k.slice(0, -1) === axis;
        const on = id => binds[id].some(k => k && !ignored.has(k) && !steerAxis(id, k) && held(pad, k));
        // A wheel that isn't laid out like a controller has other buttons where the triggers would be.
        const plain = isWheel(pad) && pad.mapping !== "standard";
        drive(plain ? { up: false, right: false, down: false, left: false } : { up: on("up"), right: on("right"), down: on("down"), left: on("left") });
        for (const [id, , , kind, bind] of ACTIONS) {
            if (kind !== "key" || on(id) === down.has(id)) continue;
            if (on(id)) {
                const code = keyFor(bind);
                down.add(id);
                code && (keyCodes.set(id, code), key("keydown", code));
            } else {
                down.delete(id);
                keyCodes.has(id) && (key("keyup", keyCodes.get(id)), keyCodes.delete(id));
            }
        }
        window.__nswsRocket?.pad?.(new Set(ACTIONS.filter(([id, , , kind]) => kind === "rocket" && on(id)).map(a => a[0])));
        requestAnimationFrame(poll);
    }
    function release() {
        wheelState = analog = null;
        drive({ up: false, right: false, down: false, left: false });
        for (const [, code] of keyCodes) key("keyup", code);
        keyCodes.clear();
        down.clear();
        window.__nswsRocket?.pad?.(new Set());
    }
    function start() {
        running || !firstPad() || (running = true, requestAnimationFrame(poll));
    }

    addEventListener("gamepadconnected", start);
    for (const type of ["keydown", "mousedown", "touchstart"]) addEventListener(type, e => e.isTrusted && (otherAt = performance.now()), true);
    start();

    // ---- Settings > Controller -------------------------------------------------------------------------

    let recording = null;
    function recordSlot(button, labelEl, label, id, slot) {
        recording?.cancel();
        const pad = firstPad();
        for (const k of pad ? allHeld(pad, 0.3) : []) ignored.add(k);
        button.textContent = "Press a controller button";
        labelEl.textContent = pad ? "Esc cancels, Backspace clears" : "Connect a controller and press a button (Esc cancels)";
        const end = input => {
            removeEventListener("keydown", onKey, true);
            capture = null;
            recording = null;
            undefined !== input && (binds[id][slot] = input, saveBinds());
            button.textContent = inputName(binds[id][slot]);
            labelEl.textContent = label;
        };
        const onKey = e => {
            if ("Escape" === e.code) e.preventDefault(), e.stopImmediatePropagation(), end(undefined);
            else if ("Backspace" === e.code) e.preventDefault(), e.stopImmediatePropagation(), end(null);
        };
        addEventListener("keydown", onKey, true);
        capture = end;
        recording = { cancel: () => end(undefined) };
        start();
    }
    function buildSettings(container, click) {
        const h3 = document.createElement("h3");
        h3.textContent = "Controller";
        container.appendChild(h3);
        const rows = [];
        for (const [id, label, , kind] of ACTIONS) {
            const row = document.createElement("div");
            row.className = "setting key-binding";
            const p = document.createElement("p");
            p.textContent = kind === "rocket" ? label + " (week 11)" : label;
            row.appendChild(p);
            const wrap = document.createElement("div");
            wrap.className = "button-wrapper";
            for (let slot = 0; slot < 2; slot++) {
                const b = document.createElement("button");
                b.className = "button";
                b.textContent = inputName(binds[id][slot]);
                b.addEventListener("click", () => {
                    click?.();
                    recordSlot(b, p, p.textContent, id, slot);
                });
                wrap.appendChild(b);
                rows.push(() => b.textContent = inputName(binds[id][slot]));
            }
            row.appendChild(wrap);
            container.appendChild(row);
        }
        const row = document.createElement("div");
        row.className = "setting";
        const p = document.createElement("p");
        p.textContent = "Controller buttons";
        row.appendChild(p);
        const wrap = document.createElement("div");
        wrap.className = "button-wrapper";
        const b = document.createElement("button");
        b.className = "button";
        b.textContent = "Reset to default";
        b.addEventListener("click", () => {
            click?.();
            recording?.cancel();
            binds = Object.fromEntries(ACTIONS.map(([id, , def]) => [id, def.slice()]));
            saveBinds();
            for (const r of rows) r();
        });
        wrap.appendChild(b);
        row.appendChild(wrap);
        container.appendChild(row);
        stickSettings(container, click);
        wheel()?.settings(container, click);
    }

    function stickSettings(container, click) {
        const add = (label, ...controls) => {
            const row = document.createElement("div");
            row.className = "setting key-binding";
            const p = document.createElement("p");
            p.textContent = label;
            const wrap = document.createElement("div");
            wrap.className = "button-wrapper";
            wrap.append(...controls);
            row.append(p, wrap);
            container.appendChild(row);
        };
        const button = (text, run) => {
            const b = document.createElement("button");
            b.className = "button";
            b.textContent = text;
            b.addEventListener("click", () => {
                click?.();
                run(b);
            });
            return b;
        };
        const h3 = document.createElement("h3");
        h3.textContent = "Stick steering";
        container.appendChild(h3);
        const refresh = [];
        const MODES = { tap: "Auto-tap", plain: "On or off" };
        const mode = button(MODES[stick.mode], () => {
            stick.mode = stick.mode === "tap" ? "plain" : "tap";
            saveStick();
            refresh.forEach(r => r());
        });
        refresh.push(() => mode.textContent = MODES[stick.mode]);
        add("Stick steering", mode);
        const stepper = (label, key, min, max) => {
            const text = document.createElement("span");
            text.style.cssText = "display:inline-block;align-self:center;min-width:80px;text-align:center;font-size:24px;color:var(--text-color);";
            const show = () => text.textContent = stick[key] + "%";
            const move = d => {
                stick[key] = Math.min(max, Math.max(min, stick[key] + d));
                // Full steering stays past the dead zone.
                key === "dead" ? stick.full = Math.max(stick.full, stick.dead + 10) : stick.dead = Math.min(stick.dead, stick.full - 10);
                saveStick();
                refresh.forEach(r => r());
            };
            show();
            refresh.push(show);
            add(label, button("-", () => move(-5)), text, button("+", () => move(5)));
        };
        stepper("Dead zone", "dead", 0, 40);
        stepper("Push for full steering", "full", 30, 100);
        // What the stick would press now, on a pulser of its own so a race's isn't touched.
        const live = document.createElement("div");
        live.style.cssText = "display:flex;align-items:center;gap:14px;font-size:22px;color:var(--text-color);";
        const icon = document.createElement("div");
        icon.style.cssText = "width:56px;height:56px;";
        icon.innerHTML = window.__nswsStick.ICON;
        const text = document.createElement("span");
        live.append(icon, text);
        add("Test it here", live);
        const pulser = new (wheel().Pulser)();
        let turn = 0;
        (function draw() {
            if (!live.isConnected && draw.shown) return;
            draw.shown ||= live.isConnected;
            const pad = firstPad(), i = stickAxis();
            const ok = !!pad && !isWheel(pad) && null != i;
            const v = ok ? pad.axes[i] ?? 0 : 0;
            turn = stick.mode === "tap" ? stickTurnOf(v, turn !== 0) : 0;
            const side = stick.mode === "tap" ? pulser.step(turn, performance.now()) : 0;
            icon.querySelector(".knob").setAttribute("cx", (Math.max(-1, Math.min(1, v)) * 22).toFixed(1));
            text.textContent = !pad ? "Connect a controller and move the stick." : null == i ? "Turn left and Turn right aren't on the two sides of one stick." :
                stick.mode !== "tap" ? "Pushed " + Math.round(Math.abs(v) * 100) + "%" :
                [Math.round(Math.abs(v) * 100) + "% pushed", Math.round(Math.abs(turn) * 100) + "% steering", side < 0 && "Left", side > 0 && "Right"].filter(Boolean).join("  ");
            requestAnimationFrame(draw);
        })();
        add("Stick settings", button("Reset to default", () => {
            stick = Object.assign({}, STICK_DEFAULTS);
            saveStick();
            refresh.forEach(r => r());
        }));
    }

    const nameOf = id => inputName(binds[id].find(Boolean)) || "(not bound)";
    window.__nswsGamepad = {
        reload() {
            binds = loadBinds();
            stick = loadStick();
        },
        // A race's controls (main.bundle.js); what the controller holds is written into the new one.
        controls(c) {
            controls = c;
            wrote = {};
            start();
        },
        // The track a new car races on (main.bundle.js). On an official or Kodub community track the controller and wheel
        // are off, with a notice once per track.
        track(id) {
            raceTrack = id;
            vanilla = isVanilla(id);
            vanilla || (warned = null);
            wheelLoop();
            vanilla && firstPad() && controls && (release(), vanillaNotice());
            start();
        },
        vanillaOnly: () => vanilla,
        controlsGone(c) {
            c === controls && (controls = null, wheelLoop());
        },
        // The wheel or steering stick in a run's recording (main.bundle.js), and where it is for the input display. Only
        // while one is driving.
        recordWheel(recording, frame) {
            if (null == wheelTimer || !analog) return;
            recording.recordWheel(frame, analog.deg, analog.full, wheelState.left || wheelState.right);
        },
        wheelAngle: () => null != wheelTimer && analog && !analog.stick ? analog.deg : null,
        // The steering stick's turn, -1 (full left) to 1.
        stickTurn: () => null != wheelTimer && analog?.stick ? stickTurn : null,
        capturing: () => !!capture,
        // The controller was used more recently than the keyboard, mouse or touch: hints name its inputs.
        recent: () => padAt > otherAt,
        get names() {
            return Object.fromEntries(ACTIONS.filter(a => a[3] === "rocket").map(([id]) => [id, nameOf(id)]));
        },
        // One action's controller input, by this file's action ids ("" when unbound).
        nameFor: id => binds[id]?.some(Boolean) ? nameOf(id) : "",
        get driveNames() {
            return ["up", "right", "down", "left"].map(nameOf);
        },
        settings: buildSettings
    };
})();
