// Steering wheels. The game only knows "left held" and "right held", so the wheel's angle becomes key presses: a small
// turn is short taps far apart, more turn taps faster, more again holds longer, and a full turn never lets go. Pedals are
// on or off. mod/nsws_gamepad.js drives with this; Better Editor has the same file for its Tests (keep the copies equal).
// proxy/src/wheel.js checks a run's presses against its recorded wheel with the same curve: change both together.
(function () {
    const SVG = '<svg viewBox="-50 -50 100 100"><circle r="42" fill="none" stroke="currentColor" stroke-width="9"/>' +
        '<path d="M-40 -3H40M0 0V40" stroke="currentColor" stroke-width="9" fill="none"/><circle r="11" fill="currentColor"/>' +
        '<path d="M-6 -46H6V-38H-6Z" fill="#ff6b6b"/></svg>';
    // Replays and the owner's leaderboard marks draw it too, on devices with no controller support.
    window.__nswsWheelIcon = SVG;
    // A controller's stick steers like a wheel (mod/nsws_gamepad.js) and is saved in the same channel, as the degrees of a
    // wheel whose full steering is FULL. No wheel setting can be that (they move in tens), so a recording says which it was.
    // proxy/src/wheel.js has the same number.
    window.__nswsStick = {
        FULL: 501,
        ICON: '<svg viewBox="-50 -50 100 100"><circle r="42" fill="none" stroke="currentColor" stroke-width="7" opacity=".55"/>' +
            '<path d="M-30 0H30" stroke="currentColor" stroke-width="5" opacity=".55"/><circle class="knob" r="20" fill="currentColor"/></svg>',
        // A stick's turn (-1 to 1) from the degrees saved for it.
        share: deg => Math.abs(deg) <= 3 ? 0 : Math.sign(deg) * Math.min(1, (Math.abs(deg) - 1.8) / (501 - 1.8)),
        // And the degrees saved for a turn.
        degrees: turn => turn ? Math.sign(turn) * Math.round(1.8 + Math.abs(turn) * (501 - 1.8)) : 0
    };

    // The wheel and the stick in the input display beside the keys (main.bundle.js), drawn the same in exported videos
    // (mod/nsws_cinematic.js). Both are in a 120 x 120 box around 0, 0, and an arc round the edge shows how far left or right:
    // the wheel's turn up to half a turn, and the stick's steering, full steering reaching the bottom.
    const WHEEL_TINT = "#8fe3ff", STICK_TINT = "#c6b3ff", MARK = "#ff6b6b";
    // A point r from the middle, a degrees clockwise from the top.
    const at = (r, a) => [r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)];
    // The arc from the top to a degrees (clamped to a half turn each way), or "" for none.
    function arcPath(r, a) {
        a = Math.max(-179.5, Math.min(179.5, a));
        if (Math.abs(a) < 0.5) return "";
        const [x, y] = at(r, a);
        return "M0 " + -r + "A" + r + " " + r + " 0 0 " + (a > 0 ? 1 : 0) + " " + x.toFixed(2) + " " + y.toFixed(2);
    }
    const grip = from => {
        const [x0, y0] = at(40, from), [x1, y1] = at(40, from + 60);
        return "M" + x0.toFixed(2) + " " + y0.toFixed(2) + "A40 40 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2);
    };
    const WHEEL = {
        rim: "M-40 0A40 40 0 1 1 40 0A40 40 0 1 1 -40 0",
        grips: grip(60) + grip(240),
        spokes: "M-37 4H-15L-8 14H8L15 4H37M0 14V37",
        hub: "M-11 0A11 11 0 1 1 11 0A11 11 0 1 1 -11 0"
    };
    const label = (side, text) => side < 0 ? "\u25c0 " + text : side > 0 ? text + " \u25b6" : text;
    window.__nswsSteerDraw = {
        wheelSvg: '<svg viewBox="-60 -60 120 120">' +
            '<circle r="54" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="4"/>' +
            '<path class="arc" fill="none" stroke="' + WHEEL_TINT + '" stroke-width="4" stroke-linecap="round"/>' +
            '<g class="turn">' +
            '<path d="' + WHEEL.rim + '" fill="none" stroke="#fff" stroke-width="8"/>' +
            '<path d="' + WHEEL.grips + '" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/>' +
            '<path d="' + WHEEL.spokes + '" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>' +
            '<path d="' + WHEEL.hub + '" fill="#fff"/><circle r="5" fill="rgba(0,0,0,.25)"/>' +
            '<rect x="-4" y="-46" width="8" height="12" rx="2" fill="' + MARK + '"/></g></svg>',
        stickSvg: '<svg viewBox="-60 -60 120 120">' +
            '<circle r="54" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="4"/>' +
            '<path class="arc" fill="none" stroke="' + STICK_TINT + '" stroke-width="4" stroke-linecap="round"/>' +
            '<circle r="45" fill="rgba(0,0,0,.25)" stroke="rgba(255,255,255,.3)" stroke-width="3"/>' +
            '<path d="M-31 0H31" stroke="rgba(255,255,255,.18)" stroke-width="6" stroke-linecap="round"/>' +
            '<path d="M0 -8V8" stroke="rgba(255,255,255,.4)" stroke-width="3"/>' +
            '<g class="knob"><circle r="15" fill="#fff"/><circle r="8" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="3"/></g></svg>',
        // deg: right is positive.
        setWheel(svg, span, deg) {
            svg.querySelector(".turn").setAttribute("transform", "rotate(" + deg.toFixed(1) + ")");
            svg.querySelector(".arc").setAttribute("d", arcPath(54, deg));
            span.textContent = label(Math.round(deg), Math.abs(Math.round(deg)) + "\u00b0");
        },
        // share: -1 (full left) to 1.
        setStick(svg, span, share) {
            share = Math.max(-1, Math.min(1, share));
            svg.querySelector(".knob").setAttribute("transform", "translate(" + (30 * share).toFixed(1) + " 0)");
            svg.querySelector(".arc").setAttribute("d", arcPath(54, 180 * share));
            const pct = Math.round(100 * Math.abs(share));
            span.textContent = label(pct ? Math.sign(share) : 0, pct + "%");
        },
        // The same on a canvas, already moved to the middle and scaled so the box is 120 wide.
        paintWheel(g, deg) {
            const stroke = (d, color, width) => {
                g.strokeStyle = color;
                g.lineWidth = width;
                g.stroke(new Path2D(d));
            };
            g.lineCap = g.lineJoin = "round";
            stroke("M0 -54A54 54 0 1 1 0 54A54 54 0 1 1 0 -54", "rgba(255,255,255,.15)", 4);
            const arc = arcPath(54, deg);
            arc && stroke(arc, WHEEL_TINT, 4);
            g.save();
            g.rotate(deg * Math.PI / 180);
            g.lineCap = "butt";
            stroke(WHEEL.rim, "#fff", 8);
            g.lineCap = "round";
            stroke(WHEEL.grips, "#fff", 13);
            stroke(WHEEL.spokes, "#fff", 7);
            g.fillStyle = "#fff";
            g.fill(new Path2D(WHEEL.hub));
            g.fillStyle = "rgba(0,0,0,.25)";
            g.beginPath();
            g.arc(0, 0, 5, 0, 2 * Math.PI);
            g.fill();
            g.fillStyle = MARK;
            g.beginPath();
            g.roundRect ? g.roundRect(-4, -46, 8, 12, 2) : g.rect(-4, -46, 8, 12);
            g.fill();
            g.restore();
        },
        paintStick(g, share) {
            share = Math.max(-1, Math.min(1, share));
            const x = 30 * share;
            const circle = (r, fill, stroke, width) => {
                g.beginPath();
                g.arc(0, 0, r, 0, 2 * Math.PI);
                fill && (g.fillStyle = fill, g.fill());
                stroke && (g.strokeStyle = stroke, g.lineWidth = width, g.stroke());
            };
            const line = (d, color, width, cap) => {
                g.lineCap = cap;
                g.strokeStyle = color;
                g.lineWidth = width;
                g.stroke(new Path2D(d));
            };
            circle(54, null, "rgba(255,255,255,.15)", 4);
            const arc = arcPath(54, 180 * share);
            arc && line(arc, STICK_TINT, 4, "round");
            circle(45, "rgba(0,0,0,.25)", "rgba(255,255,255,.3)", 3);
            line("M-31 0H31", "rgba(255,255,255,.18)", 6, "round");
            line("M0 -8V8", "rgba(255,255,255,.4)", 3, "butt");
            g.save();
            g.translate(x, 0);
            circle(15, "#fff");
            circle(8, null, "rgba(0,0,0,.18)", 3);
            g.restore();
        },
        wheelLabel: deg => label(Math.round(deg), Math.abs(Math.round(deg)) + "\u00b0"),
        stickLabel: share => {
            const pct = Math.round(100 * Math.abs(share));
            return label(pct ? Math.sign(share) : 0, pct + "%");
        }
    };
    if (!navigator.getGamepads) return;
    const KEY = "_nswsWheel";
    const DEFAULTS = { use: "auto", range: 900, full: 120, dead: 3, steer: null, up: null, down: null };
    const WHEEL_ID = /wheel|racing|driving force|\bG(25|27|29|920|923)\b|thrustmaster.*\b(T\d{2,3}|TMX|TX|TS)|fanatec|clubsport|simucube|simagic|moza|cammus|\bPXN\b|046d.*c(24f|260|261|262|266|267|26d|26e|294|298|299|29a|29b)\b|0eb7|346e/i;
    // Logitech's pedals as Chrome lists them; they rest at 1 and read -1 when pressed.
    const PEDALS = [
        [/\bG(25|27|29)\b|c(24f|260|299|29b|294|298|29a)\b/i, 2, 5],
        [/\bG(920|923)\b|c(261|262|266|267|26d|26e)\b/i, 1, 2]
    ];
    const MIN_MS = 45, MAX_OFF_MS = 450, HOLD_AT = 0.93, SHORTEST_MS = 20;
    const PEDAL_ON = 0.25, PEDAL_OFF = 0.15;

    let cfg = load();
    function load() {
        let s = null;
        try {
            s = JSON.parse(localStorage.getItem(KEY));
        } catch (e) {}
        const c = Object.assign({}, DEFAULTS);
        if (!s || typeof s !== "object") return c;
        const num = (v, min, max, d) => typeof v === "number" && v >= min && v <= max ? v : d;
        if (["auto", "on", "off"].includes(s.use)) c.use = s.use;
        c.range = num(s.range, 90, 2000, c.range);
        c.full = num(s.full, 20, 900, c.full);
        c.dead = num(s.dead, 0, 15, c.dead);
        const bind = b => b && typeof b === "object" && typeof b.pad === "string" && Number.isInteger(b.i) ? b : null;
        for (const k of ["steer", "up", "down"]) c[k] = bind(s[k]);
        return c;
    }
    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(cfg));
        } catch (e) {}
    }

    const pads = () => [...navigator.getGamepads()].filter(p => p && p.connected);
    function isWheel(pad) {
        if (cfg.use === "off") return false;
        if (cfg.steer?.pad === pad.id) return true;
        return WHEEL_ID.test(pad.id) || cfg.use === "on" && pad.mapping !== "standard";
    }
    const find = () => pads().find(p => cfg.steer?.pad === p.id && isWheel(p)) ?? pads().find(isWheel) ?? null;

    // A pedal reads 0 until it first moves, which on a pedal resting at 1 would look half pressed.
    const moved = new Map();
    function axis(pad, i) {
        const v = pad.axes[i] ?? 0, key = pad.index + ":" + i;
        if (v !== 0) moved.set(key, true);
        return moved.has(key) ? v : null;
    }
    function defaultPedal(pad, which) {
        if (pad.mapping === "standard") return { pad: pad.id, i: which === "up" ? 7 : 6, button: true };
        const row = PEDALS.find(([re]) => re.test(pad.id));
        return row ? { pad: pad.id, i: which === "up" ? row[1] : row[2], rest: 1, full: -1 } : null;
    }
    function pedalValue(b) {
        const pad = b && pads().find(p => p.id === b.pad);
        if (!pad) return 0;
        if (b.button) return pad.buttons[b.i]?.value || (pad.buttons[b.i]?.pressed ? 1 : 0);
        const v = axis(pad, b.i);
        return v == null ? 0 : (v - b.rest) / (b.full - b.rest);
    }

    // [ms held, ms let go] for a turn of d (0 to 1). Their share is d, so the car turns that much on average.
    function pulse(d) {
        return d < 0.5 ? [MIN_MS, Math.min(MAX_OFF_MS, MIN_MS * (1 - d) / d)] : [MIN_MS * d / (1 - d), MIN_MS];
    }
    const turnOf = (deg, full, dead) => Math.sign(deg) * Math.min(1, Math.max(0, Math.abs(deg) - dead) / Math.max(1, full - dead));

    class Pulser {
        side = 0;
        on = false;
        at = -1e9;
        // turn: -1 (full left) to 1 (full right). Returns the side pressed now: -1, 0 or 1.
        step(turn, now) {
            const side = Math.sign(turn), d = Math.abs(turn), age = now - this.at;
            if (this.on && side === -this.side) this.on = false, this.at = -1e9;
            else if (this.on && !side) age >= SHORTEST_MS && (this.on = false, this.at = now);
            else if (this.on) d < HOLD_AT && age >= pulse(d)[0] && (this.on = false, this.at = now);
            if (!this.on && side) {
                const wait = side !== this.side ? 0 : d >= HOLD_AT ? MIN_MS : pulse(d)[1];
                if (now - this.at >= wait) this.on = true, this.side = side, this.at = now;
            }
            return this.on ? this.side : 0;
        }
        reset() {
            this.on = false;
            this.side = 0;
            this.at = -1e9;
        }
    }

    const pulser = new Pulser();
    let angle = null, turning = false, state = { up: false, down: false, left: false, right: false };
    // The driving keys the wheel presses now, or null with no wheel.
    function read(now = performance.now()) {
        const pad = find();
        if (!pad) {
            angle = null;
            pulser.reset();
            return null;
        }
        const s = cfg.steer?.pad === pad.id ? cfg.steer : { i: 0 };
        angle = (axis(pad, s.i) ?? 0) * (s.invert ? -1 : 1) * cfg.range / 2;
        // Letting go of the middle takes the whole dead zone, coming back to it a bit less, so a shaking wheel doesn't tap.
        turning = Math.abs(angle) > (turning ? cfg.dead * 0.6 : cfg.dead);
        const side = pulser.step(turning ? turnOf(angle, cfg.full, cfg.dead * 0.6) : 0, now);
        const pedal = which => pedalValue(cfg[which] ?? defaultPedal(pad, which)) > (state[which] ? PEDAL_OFF : PEDAL_ON);
        return state = { up: pedal("up"), down: pedal("down"), left: side < 0, right: side > 0 };
    }

    // ---- Setup: the next axis or button that moves far enough ----
    let watching = null;
    function capture(what, done) {
        watching?.stop();
        const from = new Map(pads().map(p => [p.index, { axes: [...p.axes], buttons: p.buttons.map(b => b.value) }]));
        const seen = new Map();
        const timer = setInterval(() => {
            for (const p of pads()) {
                const start = from.get(p.index);
                if (!start) {
                    from.set(p.index, { axes: [...p.axes], buttons: p.buttons.map(b => b.value) });
                    continue;
                }
                for (let i = 0; i < p.axes.length; i++) {
                    const id = p.index + ":" + i, v = p.axes[i];
                    // The first value after an untouched 0 is where the pedal rests, not a press.
                    if (start.axes[i] === 0 && Math.abs(v) > 0.9 && !seen.has(id)) {
                        seen.set(id, true);
                        start.axes[i] = v;
                        continue;
                    }
                    const d = v - start.axes[i];
                    if (Math.abs(d) < (what === "steer" ? 0.12 : 0.6)) continue;
                    const rest = Math.abs(start.axes[i]) > 0.8 ? Math.sign(start.axes[i]) : 0;
                    return end(what === "steer" ? { pad: p.id, i, invert: d < 0 } : { pad: p.id, i, rest, full: Math.sign(d) });
                }
                if (what !== "steer")
                    for (let i = 0; i < p.buttons.length; i++)
                        if (p.buttons[i].value - start.buttons[i] > 0.6) return end({ pad: p.id, i, button: true });
            }
        }, 16);
        const onKey = e => {
            if (e.code !== "Escape") return;
            e.preventDefault();
            e.stopImmediatePropagation();
            end(null);
        };
        addEventListener("keydown", onKey, true);
        function end(bind) {
            clearInterval(timer);
            removeEventListener("keydown", onKey, true);
            watching = null;
            if (bind) cfg[what] = bind, save();
            done(bind);
        }
        watching = { stop: () => end(null) };
    }

    function buildSettings(container, click) {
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
            return p;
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
        h3.textContent = "Steering wheel";
        container.appendChild(h3);
        const refresh = [];
        const USES = { auto: "Automatic", on: "On", off: "Off" };
        const use = button(USES[cfg.use], () => {
            const all = Object.keys(USES);
            cfg.use = all[(all.indexOf(cfg.use) + 1) % all.length];
            save();
            refresh.forEach(r => r());
        });
        refresh.push(() => use.textContent = USES[cfg.use]);
        add("Use a steering wheel", use);
        const stepper = (label, key, by, min, max) => {
            const text = document.createElement("span");
            text.style.cssText = "display:inline-block;align-self:center;min-width:80px;text-align:center;font-size:24px;color:var(--text-color);";
            const show = () => text.textContent = cfg[key] + "\u00b0";
            const move = d => {
                cfg[key] = Math.min(max, Math.max(min, cfg[key] + d));
                save();
                show();
            };
            show();
            refresh.push(show);
            add(label, button("-", () => move(-by)), text, button("+", () => move(by)));
        };
        stepper("Turn for full steering", "full", 10, 20, 900);
        stepper("Wheel rotation, end to end", "range", 90, 90, 1980);
        stepper("Dead zone", "dead", 1, 0, 15);
        const ASK = { steer: ["Steering", "Turn the wheel to the right"], up: ["Accelerator pedal", "Press the accelerator"], down: ["Brake pedal", "Press the brake"] };
        const nameOf = k => {
            const b = cfg[k];
            return b ? (b.button ? "Button " : "Axis ") + b.i : "Automatic";
        };
        for (const k of Object.keys(ASK)) {
            const b = button(nameOf(k), () => {
                b.textContent = "...";
                label.textContent = ASK[k][1] + " (Esc cancels)";
                capture(k, () => {
                    label.textContent = ASK[k][0];
                    b.textContent = nameOf(k);
                });
            });
            const label = add(ASK[k][0], b);
            refresh.push(() => b.textContent = nameOf(k));
        }
        const live = document.createElement("div");
        live.style.cssText = "display:flex;align-items:center;gap:14px;font-size:22px;color:var(--text-color);";
        const icon = document.createElement("div");
        icon.style.cssText = "width:56px;height:56px;";
        icon.innerHTML = SVG;
        const text = document.createElement("span");
        live.append(icon, text);
        add("Test it here", live);
        (function draw() {
            if (!live.isConnected && draw.shown) return;
            draw.shown ||= live.isConnected;
            const s = read();
            icon.firstChild.style.transform = "rotate(" + (angle ?? 0) + "deg)";
            text.textContent = !s ? "No wheel found. Turn it or press a button on it." : [Math.round(angle) + "\u00b0", s.left && "Left", s.right && "Right", s.up && "Accelerate", s.down && "Brake"].filter(Boolean).join("  ");
            requestAnimationFrame(draw);
        })();
        add("Wheel settings", button("Reset to default", () => {
            watching?.stop();
            cfg = Object.assign({}, DEFAULTS);
            save();
            refresh.forEach(r => r());
        }));
    }

    window.__nswsWheel = {
        isWheel,
        find,
        read,
        reload: () => cfg = load(),
        // Degrees the wheel is turned, right positive; null with no wheel.
        angle: () => angle,
        // What a recording needs to be checked later: the turn that is full steering.
        full: () => cfg.full,
        capturing: () => !!watching,
        settings: buildSettings,
        Pulser,
        turnOf
    };
})();
