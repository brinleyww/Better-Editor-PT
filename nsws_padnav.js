// Menus with a controller, on consoles and computers: the left stick or D-pad moves a ring between the buttons on screen, A
// presses, B goes back, the right stick and the shoulder buttons scroll, and left and right change sliders and lists.
// It works on whatever is on screen (the game's menus, this mod's windows, the ones in shadow roots), so new windows need
// nothing. Off while a race is being driven. Better Editor has the same file for its frame (keep the copies equal).
(function () {
    // Consoles' browsers: menus stay clear of a television's edges, and the Xbox gives the page its controller.
    const CONSOLE = /Xbox|PlayStation/i.test(navigator.userAgent);
    if (CONSOLE) {
        document.documentElement.classList.add("nsws-console");
        // In the frame the page around it already keeps clear.
        if (window.parent === window) {
            const s = document.createElement("style");
            s.textContent = "html.nsws-console #ui,html.nsws-console #nsws-editor{box-sizing:border-box;border:solid transparent;border-width:2.5vh 2.5vw;}";
            document.head.appendChild(s);
        }
        try {
            // Edge on Xbox otherwise turns the controller into a mouse pointer and the page never sees it.
            if ("gamepadInputEmulation" in navigator) navigator.gamepadInputEmulation = "gamepad";
        } catch (e) {}
    }
    if (!navigator.getGamepads) return;

    const PUSH = 0.55, LET_GO = 0.35;
    const REPEAT_AFTER_MS = 380, REPEAT_MS = 110, CHECK_MS = 200;
    const SCROLL_PX_PER_S = 1400;
    const A = 0, B = 1, LB = 4, RB = 5;
    const PRESSABLE = "button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab]";
    const BACK = /^(back|cancel|close|done|no thanks|not now|x|\u00d7|\u2715|\u2716)$/i;

    let ring = null, now = null, on = false;
    // The ring was put here, not moved here: a menu still appearing can bring its main button later.
    let placed = false;
    let moved = { dir: null, at: 0, next: 0 }, was = new Set(), waitFor = new Set(), checkAt = 0, last = 0;
    // The page around decides more: { active(): bool | null, edge(dir): bool, back(): bool, within(): Element | null }.
    const gate = () => window.__nswsPadGate ?? null;

    function pad() {
        const wheel = window.__nswsWheel;
        return [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === "standard" && !wheel?.isWheel(p)) ?? null;
    }

    // A race is on: until it is paused or finished, or a window opens over it.
    function driving() {
        if (!document.querySelector(".game-toolbar-ui") || document.querySelector("dialog[open], .pause-screen-ui:not(.fade-out), .message-box-ui, .session-end-ui")) return false;
        let car = null;
        try {
            // Better Editor's Tests give theirs as __bePlayer (nsws_bridge.js there).
            car = (window.__getPlayerState ?? window.__bePlayer)?.() ?? null;
        } catch (e) {}
        return !car?.hasFinished?.();
    }
    function active() {
        if (window.__nswsGamepad?.capturing?.() || window.__nswsWheel?.capturing?.()) return false;
        const g = gate()?.active?.();
        return g ?? !driving();
    }

    // ---- What can be pressed ----

    function roots() {
        const out = [document];
        for (const e of document.querySelectorAll("body > *, #ui > *")) e.shadowRoot && out.push(e.shadowRoot);
        return out;
    }
    const over = e => e.parentElement ?? (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null);
    const holds = (outer, e) => {
        for (; e; e = over(e)) if (e === outer) return true;
        return false;
    };
    // The element on top at a point, looking into shadow roots.
    function topAt(x, y) {
        let e = document.elementFromPoint(x, y);
        while (e?.shadowRoot) {
            const inner = e.shadowRoot.elementFromPoint(x, y);
            if (!inner || inner === e) break;
            e = inner;
        }
        return e;
    }
    function scroller(e) {
        for (e = over(e); e && e !== document.body; e = over(e)) {
            const s = getComputedStyle(e);
            if (/auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4) return e;
            if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 4) return e;
        }
        return null;
    }
    const hit = (e, x, y) => {
        const top = topAt(x, y);
        return !!top && (holds(e, top) || top.tagName === "LABEL" && top.control === e);
    };
    function usable(e, r) {
        if (r.width < 6 || r.height < 6 || e.disabled || e.closest("[inert]")) return false;
        if (e.checkVisibility && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (x > 0 && y > 0 && x < innerWidth && y < innerHeight && (hit(e, x, y) || hit(e, r.left + 5, y) && hit(e, r.right - 5, y))) return true;
        // Scrolled out of its list: it counts when the list itself is on top.
        const s = scroller(e);
        if (!s) return false;
        const b = s.getBoundingClientRect();
        if (x > b.left && x < b.right && y > b.top && y < b.bottom) return false;
        const top = topAt(b.left + b.width / 2, b.top + b.height / 2);
        return !!top && holds(s, top);
    }
    function all() {
        const within = gate()?.within?.() ?? null, found = new Set();
        for (const root of roots()) {
            for (const e of root.querySelectorAll(PRESSABLE)) found.add(e);
            // Rows and tiles that are pressed but aren't buttons show the hand cursor.
            for (const e of root.querySelectorAll("div,span,li,tr,label,p")) {
                const r = e.getBoundingClientRect();
                if (!r.width || r.bottom < 0 || r.top > innerHeight || r.width * r.height > innerWidth * innerHeight * 0.5) continue;
                if (getComputedStyle(e).cursor !== "pointer" || e.closest(PRESSABLE)) continue;
                const up = over(e);
                (!up || getComputedStyle(up).cursor !== "pointer") && !e.querySelector(PRESSABLE) && found.add(e);
            }
        }
        const out = [];
        for (const e of found) {
            if (within && !holds(within, e)) continue;
            const r = e.getBoundingClientRect();
            usable(e, r) && out.push({ e, r });
        }
        return out;
    }

    // ---- Moving ----

    // How far a rectangle is in a direction: along it, and twice as much to the side. Infinity when it isn't that way.
    function away(from, to, dir) {
        const across = dir === "left" || dir === "right";
        const [a0, a1, b0, b1] = across ? [from.left, from.right, to.left, to.right] : [from.top, from.bottom, to.top, to.bottom];
        const [c0, c1, d0, d1] = across ? [from.top, from.bottom, to.top, to.bottom] : [from.left, from.right, to.left, to.right];
        const ahead = dir === "right" || dir === "down";
        if (ahead ? (b0 + b1) / 2 <= (a0 + a1) / 2 + 2 || b1 <= a1 + 1 : (b0 + b1) / 2 >= (a0 + a1) / 2 - 2 || b0 >= a0 - 1) return Infinity;
        const along = Math.max(0, ahead ? b0 - a1 : a0 - b1);
        const side = Math.max(0, d0 - c1, c0 - d1);
        // Sideways stays in the row: at its end the ring doesn't jump to another corner of the screen.
        if (across && side > 3 * along + 60) return Infinity;
        return along + 2 * side + Math.abs((c0 + c1) / 2 - (d0 + d1) / 2) * 0.15;
    }
    function go(dir) {
        const list = all();
        const cur = now && list.find(c => c.e === now);
        if (!cur) return start(list);
        if (dir === "left" || dir === "right") if (adjust(cur.e, dir === "right" ? 1 : -1)) return;
        let best = null, least = Infinity;
        for (const c of list) {
            if (c.e === cur.e || holds(cur.e, c.e)) continue;
            const d = away(cur.r, c.r, dir);
            d < least && (least = d, best = c);
        }
        if (best) return focusOn(best);
        gate()?.edge?.(dir);
    }
    // Where the ring starts: a window's main button, else the biggest one.
    function first(list) {
        const size = c => Math.min(c.r.width, 600) * Math.min(c.r.height, 200) * (c.e.matches(".primary,.selected") || /^play$/i.test(c.e.textContent.trim()) ? 3 : 1) * (BACK.test(c.e.textContent.trim()) || c.e.disabled ? 0.1 : 1);
        return list.filter(c => c.r.top >= 0 && c.r.bottom <= innerHeight + 1).sort((a, b) => size(b) - size(a))[0] ?? list[0] ?? null;
    }
    function start(list = all()) {
        focusOn(first(list));
        placed = true;
    }
    function focusOn(c) {
        now = c?.e ?? null;
        placed = false;
        if (!now) return place();
        now.scrollIntoView({ block: "nearest", inline: "nearest" });
        for (const type of ["mouseover", "mousemove"]) send(now, type);
        place();
    }

    function place() {
        if (!ring) {
            ring = document.createElement("div");
            ring.id = "nsws-pad-ring";
            ring.setAttribute("popover", "manual");
            ring.style.cssText = "position:fixed;margin:0;padding:0;border:4px solid #ffd26b;box-shadow:0 0 0 2px rgba(0,0,0,.65),0 0 16px rgba(255,210,107,.65);background:transparent;pointer-events:none;z-index:2147483647;box-sizing:border-box;inset:auto;overflow:visible;";
        }
        if (!on || !now) return hide();
        const r = now.getBoundingClientRect();
        if (!ring.isConnected) document.body.appendChild(ring);
        // The top layer, over any dialog. Opened again when a newer dialog is over it.
        if (ring.showPopover && !ring.matches(":popover-open")) ring.showPopover();
        Object.assign(ring.style, { left: r.left - 5 + "px", top: r.top - 5 + "px", width: r.width + 10 + "px", height: r.height + 10 + "px" });
    }
    function hide() {
        if (!ring?.isConnected) return;
        ring.hidePopover && ring.matches(":popover-open") && ring.hidePopover();
        ring.remove();
    }
    let dialogs = 0;
    function raise() {
        const n = document.querySelectorAll("dialog[open]").length;
        n > dialogs && ring?.isConnected && hide();
        dialogs = n;
    }

    // ---- Pressing ----

    function send(e, type, extra) {
        const r = e.getBoundingClientRect();
        const o = Object.assign({ bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, extra);
        return e.dispatchEvent(type.startsWith("pointer") ? new PointerEvent(type, Object.assign({ pointerId: 1, pointerType: "mouse", isPrimary: true }, o)) : new MouseEvent(type, o));
    }
    let held = null;
    function press() {
        const list = all();
        if (!now || !list.some(c => c.e === now)) return start(list);
        const e = now;
        held = e;
        send(e, "pointerdown", { buttons: 1 });
        send(e, "mousedown", { buttons: 1 });
    }
    function letGo() {
        const e = held;
        held = null;
        if (!e?.isConnected) return;
        send(e, "pointerup");
        send(e, "mouseup");
        if (e.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=file]),textarea,select")) {
            e.focus();
            // Opens the list or the console's keyboard where the browser allows it; a list also changes with left and right.
            try {
                e.showPicker?.();
            } catch (err) {}
            return;
        }
        // Not focused: a focused button would take Space and Enter from the race.
        e.click();
    }
    function adjust(e, by) {
        const range = e.matches("input[type=range]");
        if (!range && e.tagName !== "SELECT") return false;
        if (range) {
            const was = e.value;
            const step = Number(e.step) || (e.step === "any" ? (e.max - e.min) / 50 : 1);
            e.value = Number(e.value) + by * Math.max(step, ((e.max || 100) - (e.min || 0)) / 40);
            if (e.value === was) return false;
        } else {
            let i = e.selectedIndex + by;
            while (e.options[i]?.disabled) i += by;
            if (!e.options[i]) return false;
            e.selectedIndex = i;
        }
        e.dispatchEvent(new Event("input", { bubbles: true }));
        e.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
    }
    function key(code) {
        for (const type of ["keydown", "keyup"]) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true, composed: true }));
    }
    function back() {
        if (gate()?.back?.()) return;
        // A paused race goes on with Escape; its Exit button leaves it.
        if (!document.querySelector(".game-toolbar-ui")) {
            const say = e => (e.getAttribute("aria-label") || e.title || e.textContent).trim();
            const b = all().filter(({ e }) => BACK.test(say(e)) || e.querySelector('img[src$="back.svg"],img[src$="cancel.svg"]'));
            if (b.length) {
                // Of several, the one in the window on top: the last in the page.
                const e = b[b.length - 1].e;
                send(e, "pointerdown", { buttons: 1 });
                send(e, "pointerup");
                return e.click();
            }
        }
        key("Escape");
    }
    function scrollBy(dx, dy) {
        let s = now && scroller(now);
        if (!s) {
            const e = topAt(innerWidth / 2, innerHeight / 2);
            s = e && (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY) ? e : scroller(e));
        }
        s?.scrollBy(dx, dy);
    }

    // ---- Reading the controller ----

    function stick(p) {
        if (p.buttons[12]?.pressed) return "up";
        if (p.buttons[13]?.pressed) return "down";
        if (p.buttons[14]?.pressed) return "left";
        if (p.buttons[15]?.pressed) return "right";
        const [x = 0, y = 0] = p.axes, limit = moved.dir ? LET_GO : PUSH;
        if (Math.max(Math.abs(x), Math.abs(y)) < limit) return null;
        return Math.abs(x) > Math.abs(y) ? x > 0 ? "right" : "left" : y > 0 ? "down" : "up";
    }
    function off() {
        if (!on) return;
        on = false;
        held = null;
        now = null;
        hide();
    }
    function frame(t) {
        requestAnimationFrame(frame);
        const p = pad(), passed = Math.min(0.1, (t - last) / 1000);
        last = t;
        const pressed = new Set(p ? p.buttons.flatMap((b, i) => b.pressed || b.value > 0.5 ? [i] : []) : []);
        for (const b of waitFor) pressed.has(b) || waitFor.delete(b);
        if (!p || document.hidden || !active()) {
            // What is held when a menu opens was meant for the race.
            for (const b of pressed) waitFor.add(b);
            was = pressed;
            moved = { dir: "wait", at: t, next: Infinity };
            return off();
        }
        const dir = stick(p);
        const fresh = b => pressed.has(b) && !was.has(b) && !waitFor.has(b);
        const any = dir && dir !== moved.dir && moved.dir !== "wait" || [A, B, LB, RB].some(fresh);
        if (any && !on) {
            on = true;
            // The first push only shows where the ring is.
            if (!fresh(B)) {
                start();
                moved = { dir, at: t, next: t + REPEAT_AFTER_MS };
                was = pressed;
                for (const b of pressed) waitFor.add(b);
                return;
            }
        }
        if (moved.dir === "wait") dir || (moved.dir = null);
        else if (dir !== moved.dir) {
            moved = { dir, at: t, next: t + REPEAT_AFTER_MS };
            dir && go(dir);
        } else if (dir && t >= moved.next) {
            moved.next = t + REPEAT_MS;
            go(dir);
        }
        if (on) {
            fresh(A) && press();
            held && !pressed.has(A) && letGo();
            fresh(B) && back();
            fresh(LB) && scrollBy(0, -innerHeight * 0.6);
            fresh(RB) && scrollBy(0, innerHeight * 0.6);
            const [, , x = 0, y = 0] = p.axes;
            if (Math.abs(x) > 0.2 || Math.abs(y) > 0.2) scrollBy(x * SCROLL_PX_PER_S * passed, y * SCROLL_PX_PER_S * passed);
            if (t >= checkAt) {
                checkAt = t + CHECK_MS;
                raise();
                // The window changed under the ring.
                if (!held && (!now?.isConnected || !usable(now, now.getBoundingClientRect()) || placed && first(all())?.e !== now)) start();
            }
            place();
        }
        was = pressed;
    }
    requestAnimationFrame(frame);
    for (const type of ["mousemove", "mousedown", "touchstart", "keydown", "wheel"])
        addEventListener(type, e => e.isTrusted && off(), { capture: true, passive: true });

    window.__nswsPadNav = {
        console: CONSOLE,
        // The controller moves the ring now, so the race and the editor leave it alone.
        active: () => active(),
        showing: () => on,
        // Shows the ring without waiting for a push (the editor hands the controller over).
        show(e) {
            on = true;
            const list = all();
            const at = list.find(c => c.e === e);
            at ? focusOn(at) : start(list);
        },
        off
    };
})();
