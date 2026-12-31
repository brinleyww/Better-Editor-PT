// Applies every Better Editor change to the formatted bundles and writes the result to the repo root.
// Input: _original/formatted (from tools/deobfuscate.js). Each edit must match exactly once, or the build stops.
// Run: node tools/patch.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const from = path.join(root, '_original', 'formatted');
const to = root;

function apply(file, edits) {
  let s = fs.readFileSync(path.join(from, file), 'utf8').replace(/\r\n/g, '\n'); // a Windows checkout
  for (const [name, a, b] of edits) {
    const first = s.indexOf(a);
    if (first < 0) throw new Error(file + ': no match for "' + name + '"');
    if (s.indexOf(a, first + 1) >= 0) throw new Error(file + ': more than one match for "' + name + '"');
    s = s.slice(0, first) + b + s.slice(first + a.length);
  }
  fs.writeFileSync(path.join(to, file), s);
  console.log(file, edits.length, 'edits');
}

const G = '(0, R.gn)'; // the bundle's private-field getter in the app scope
// The new block categories in part.f order, from the block table (tm_parts.js). The game's PartCategory enum gets them as
// 9 + f, after its own 0-8. A table from before Dirt and Grass has no list; these five are what it had.
const FAMILIES = '(self.TM.data.families ?? ["Plastic", "Wood", "Stadium", "Ice", "Water"])';

apply('index.html', [
  // Better Editor's own logo and tab icon. New file names, since build-all.js copies the game's images over images/.
  ['menu logo preload', '<link rel="preload" href="images/logo.svg" as="image" type="image/svg+xml"/>', '<link rel="preload" href="images/better_editor_logo.svg" as="image" type="image/svg+xml"/>'],
  ['tab icon', '<link rel="manifest" href="manifest.json"/>', '<link rel="icon" href="favicon.ico" sizes="32x32"/><link rel="icon" href="images/better_editor_icon.svg" type="image/svg+xml"/><link rel="manifest" href="manifest.json"/>'],
  ['load the block table first', '<script defer="defer" src="error_screen.bundle.js"></script>', '<script defer="defer" src="nsws_prefs.js"></script><script defer="defer" src="tm_parts.js"></script><script defer="defer" src="tm_runtime.js"></script><script defer="defer" src="tm_cull.js"></script><script defer="defer" src="tm_menu.js"></script><script defer="defer" src="tm_water.js"></script><script defer="defer" src="tm_vehicles.js"></script><script defer="defer" src="tm_hud.js"></script><script defer="defer" src="tm_tools.js"></script><script defer="defer" src="tm_assets.js"></script><script defer="defer" src="tm_autodeco_data.js"></script><script defer="defer" src="tm_autodeco_builds.js"></script><script defer="defer" src="tm_autodeco_facade.js"></script><script defer="defer" src="tm_autodeco_houses.js"></script><script defer="defer" src="tm_autodeco_town.js"></script><script defer="defer" src="tm_autodeco_country.js"></script><script defer="defer" src="tm_autodeco_world.js"></script><script defer="defer" src="tm_autodeco_design.js"></script><script defer="defer" src="tm_autodeco_director.js"></script><script defer="defer" src="tm_autodeco_stage.js"></script><script defer="defer" src="tm_autodeco_beasts.js"></script><script defer="defer" src="tm_autodeco_menagerie.js"></script><script defer="defer" src="tm_autodeco_herds.js"></script><script defer="defer" src="tm_autodeco_nature.js"></script><script defer="defer" src="tm_autodeco_city.js"></script><script defer="defer" src="tm_autodeco_road.js"></script><script defer="defer" src="tm_autodeco_finish.js"></script><script defer="defer" src="tm_autodeco_places.js"></script><script defer="defer" src="tm_autodeco_prompt.js"></script><script defer="defer" src="tm_autodeco_smooth.js"></script><script defer="defer" src="tm_autodeco_blend.js"></script><script defer="defer" src="tm_autodeco_rules.js"></script><script defer="defer" src="tm_autodeco_estate_kit.js"></script><script defer="defer" src="tm_autodeco_estate.js"></script><script defer="defer" src="tm_autodeco_land.js"></script><script defer="defer" src="tm_autodeco_sky.js"></script><script defer="defer" src="tm_autodeco.js"></script><script defer="defer" src="error_screen.bundle.js"></script>'],
  ['NSWS bridge', '<script defer="defer" src="main.bundle.js"></script>', '<script defer="defer" src="main.bundle.js"></script><script defer="defer" src="nsws_bridge.js"></script>'],
  // Not So Weekly Shorts' Cuppa Build Off: the finish guard (only does anything when NSWS asks, through nsws_bridge.js).
  ['NSWS cup guard', '<script defer="defer" src="nsws_bridge.js"></script>', '<script defer="defer" src="nsws_bridge.js"></script><script defer="defer" src="nsws_cup.js"></script>'],
  // Cuppa Build Off: watching another builder (nsws_watch.js, only does anything when NSWS asks).
  ['NSWS cup watch', '<script defer="defer" src="nsws_cup.js"></script>', '<script defer="defer" src="nsws_cup.js"></script><script defer="defer" src="nsws_watch.js"></script>'],
  // Not So Weekly Shorts' Lock cursor key: first after the prefs, so it sees keys and clicks before the editor.
  ['NSWS cursor lock', '<script defer="defer" src="nsws_prefs.js"></script>', '<script defer="defer" src="nsws_prefs.js"></script><script defer="defer" src="nsws_cursor_lock.js"></script>'],
  ['Select tool', '<script defer="defer" src="tm_tools.js"></script>', '<script defer="defer" src="tm_tools.js"></script><script defer="defer" src="tm_select.js"></script>'],
  // Night lights (tm_lights.js): lamp posts and lit windows glow and light the blocks after dark.
  // tm_zfight.js: no flicker where faces of two parts share a plane.
  ["z-fighting", '<script defer="defer" src="tm_cull.js"></script>', '<script defer="defer" src="tm_cull.js"></script><script defer="defer" src="tm_zfight.js"></script>'],
  // GPS (tm_gps.js: clips in the track code and playing them in a race; tm_gps_editor.js: making them).
  ['GPS', '<script defer="defer" src="tm_select.js"></script>', '<script defer="defer" src="tm_select.js"></script><script defer="defer" src="tm_gps.js"></script><script defer="defer" src="tm_gps_editor.js"></script>'],
  ["night lights", "<script defer=\"defer\" src=\"main.bundle.js\"></script>", "<script defer=\"defer\" src=\"tm_lights.js\"></script><script defer=\"defer\" src=\"main.bundle.js\"></script>"],
  ['phones and controllers', '<script defer="defer" src="nsws_bridge.js"></script>', '<script defer="defer" src="nsws_wheel.js"></script><script defer="defer" src="nsws_gamepad.js"></script><script defer="defer" src="nsws_padnav.js"></script><script defer="defer" src="tm_touch.js"></script><script defer="defer" src="tm_pad.js"></script><script defer="defer" src="nsws_bridge.js"></script>'],
]);

apply('main.bundle.js', [
  ['menu logo', '.src = "images/logo.svg"', '.src = "images/better_editor_logo.svg"'],
  // 45 degree turns: rotation 0.5, 1.5, 2.5 or 3.5 is a part turned by an eighth. Only BE1 codes carry them (HALF_TURN bit).
  ['45 degree quaternion', 'return a[t][e].clone();', 'return e % 1 != 0 ? new i.PTz(...self.TM.quat(e, t)) : a[t][e].clone();'],
  [
    '45 degree tiles',
    'return new s((0, r.gn)(this, i, "f").map(([n, i, r]) => a.sR(n, i, r, e, t)));',
    'return e % 1 != 0\n              ? new s(self.TM.turnTiles((0, r.gn)(this, i, "f"), e, t))\n              : new s((0, r.gn)(this, i, "f").map(([n, i, r]) => a.sR(n, i, r, e, t)));',
  ],
  [
    '45 degree rotation byte',
    'e.push(255 & ((3 & s.rotation) | ((7 & s.rotationAxis) << 2)), 255 & s.color),',
    'e.push(255 & ((3 & s.rotation) | ((7 & s.rotationAxis) << 2) | (s.rotation % 1 != 0 ? self.TM.HALF_TURN : 0)), 255 & s.color),',
  ],
  // Royale spawns (tm_runtime.js spawnBit): a picked checkpoint keeps its pick in its rotation byte, the editor's track keeps
  // the picks in __beSpawns and hands them to the TrackData it makes, and back when it loads one.
  [
    'Royale spawn bit',
    '| (s.rotation % 1 != 0 ? self.TM.HALF_TURN : 0)), 255 & s.color),',
    '| (s.rotation % 1 != 0 ? self.TM.HALF_TURN : 0) | self.TM.spawnBit(this, s)), 255 & s.color),',
  ],
  [
    'Royale spawns: editor track to TrackData',
    '                t.checkpointOrder,\n                t.startOrder,\n              );\n            return e;\n          }\n          loadTrackData(e) {',
    '                t.checkpointOrder,\n                t.startOrder,\n              );\n            return (self.TM.setSpawns(e, this.__beSpawns), e);\n          }\n          loadTrackData(e) {',
  ],
  [
    'Royale spawns: TrackData to editor track',
    '                this.setPart(e, t, n, i, r, a, s, o, l);\n              }),\n              !0',
    '                this.setPart(e, t, n, i, r, a, s, o, l);\n              }),\n              self.TM.setSpawns(this, e.__beSpawns),\n              !0',
  ],
  // tm_cull.js: each part type in spatial chunks the camera can skip, and Low performance mode (from NSWS).
  // A Test's screen resolution follows how fast the device draws (tm_cull.js LEVELS).
  ["test speed text", ": (0, R.gn)(this, Sa, \"f\").update((0, R.gn)(this, Fa, \"f\").getSpeedKmh()),", ": self.TM.cull.hud() && (0, R.gn)(this, Sa, \"f\").update((0, R.gn)(this, Fa, \"f\").getSpeedKmh()),"],
  ["test clock text", "(0, R.gn)(this, ka, \"f\").update((0, R.gn)(this, Fa, \"f\")),", "(self.TM.cull.hud() || (0, R.gn)(this, Fa, \"f\").hasFinished()) && (0, R.gn)(this, ka, \"f\").update((0, R.gn)(this, Fa, \"f\")),"],
  ["test resolution", "s = Math.min(e * t, a);", "s = Math.min(self.TM?.cull ? self.TM.cull.ratio(e * t) : e * t, a);"],
  ["track meshes in chunks", "              const l = new b.ZLX(n.geometry, n.material, o.length);\n              ((l.matrixAutoUpdate = !1),\n                (l.matrixWorldAutoUpdate = !1),\n                (l.frustumCulled = !1),\n                (l.castShadow = i),\n                (l.receiveShadow = !0));\n              for (let e = 0; e < o.length; ++e) l.setMatrixAt(e, o[e].matrix);\n              if (\n                ((0, v.gn)(this, r, \"f\").scene.add(l),\n                (0, v.gn)(this, p, \"f\").push({ trackPartId: e.configuration.id, color: t, mesh: l }),\n                null != a)\n              ) {\n                const n = new M.t(l, a);\n                (n.update(new b.Zcv(new b.Pq0(0, 1, 0), 0), s),\n                  (0, v.gn)(this, r, \"f\").scene.add(n),\n                  (0, v.gn)(this, p, \"f\").push({ trackPartId: e.configuration.id, color: t, mesh: n }));\n              }\n", "              // tm_cull.js: the parts in chunks the camera can skip; Low performance mode drops their flat shadows.\n              const all = o;\n              for (const o of self.TM.cull.split(all, n.geometry)) {\n                const l = new b.ZLX(n.geometry, n.material, o.length);\n                ((l.matrixAutoUpdate = !1),\n                  (l.matrixWorldAutoUpdate = !1),\n                  (l.frustumCulled = !0),\n                  (l.castShadow = i),\n                  (l.receiveShadow = !0));\n                for (let e = 0; e < o.length; ++e) l.setMatrixAt(e, o[e].matrix);\n                // Penalty grass tufts (TM.tufts): their own meshes, children of this one.\n                if (n.userData.tufts)\n                  self.TM.tufts.beside({ InstancedMesh: b.ZLX, Matrix4: b.kn4 }, (0, v.gn)(this, r, \"f\").scene, l, n.userData.tufts.geometry, n.userData.tufts.material);\n                if (\n                  ((0, v.gn)(this, r, \"f\").scene.add(l),\n                  self.TM.cull.add((0, v.gn)(this, r, \"f\").scene, l),\n                  (0, v.gn)(this, p, \"f\").push({ trackPartId: e.configuration.id, color: t, mesh: l }),\n                  null != a && !self.TM.cull.low)\n                ) {\n                  const n = new M.t(l, a);\n                  (n.update(new b.Zcv(new b.Pq0(0, 1, 0), 0), s),\n                    self.TM.cull.flat(n, l),\n                    (0, v.gn)(this, r, \"f\").scene.add(n),\n                    (0, v.gn)(this, p, \"f\").push({ trackPartId: e.configuration.id, color: t, mesh: n }));\n                }\n              }\n"],
  // A No engine plate: the throttle doesn't rev the engine or spin the wheels in the air (tm_hud.js knows the effects).
  ["no engine: no air wheel spin", "const { up: t, down: n } = this.getControls(),\n                    r = 2 == i || 3 == i;", "const noEngine = !!self.TM.hud?.of(this)?.noEngine,\n                    { up: t0, down: n0 } = this.getControls(),\n                    t = t0 && !noEngine,\n                    n = n0 && !(noEngine && !(0, l.gn)(this, te, \"f\").brakeLightEnabled),\n                    r = 2 == i || 3 == i;"],
  ["no engine: no engine sound", "{ up: i, down: r } = this.getControls(),\n                a =\n                  this.hasStarted() &&", "{ up: i, down: r } = this.getControls(),\n                a =\n                  !self.TM.hud?.of(this)?.noEngine &&\n                  this.hasStarted() &&"],
  // nsws_bridge.js starts the editor without the menu.
  ['no first-launch race when embedded', '              : this.isFirstSession()\n                ? { type: "tutorial" }', '              : this.isFirstSession() && window.parent === window\n                ? { type: "tutorial" }'],
  // tm_runtime.js gives each physics worker the page's copy of the block file, so none downloads it again.
  ['workers share the block file', '(0, r.GG)(this, h, new Worker("simulation_worker.bundle.js"), "f"),', '(0, r.GG)(this, h, new Worker("simulation_worker.bundle.js"), "f"),\n              self.TM.shareBlocks((0, r.gn)(this, h, "f")),'],
  ['editor starter', '            J = (t, i, a, c, h) => {', '            beStart = (self.__beStartEditor = Q),\n            J = (t, i, a, c, h) => {'],
  // tm_water.js: splashes and spray where a car meets water.
  ['water splashes know the track', '((0, l.GG)(this, ee, e.id, "f"), (0, l.GG)(this, te, e.carState, "f"));', '((0, l.GG)(this, ee, e.id, "f"), (0, l.GG)(this, te, e.carState, "f"), self.TM.water.track(this, h));'],
  ['water splashes each frame', '(0, l.gn)(this, Ne, "f")?.update(e),', '(0, l.gn)(this, Ne, "f")?.update(e),\n              self.TM.water.update(this, (0, l.gn)(this, ge, "f"), e, (0, l.gn)(this, te, "f"), c),\n              self.TM.tools.car(this, (0, l.gn)(this, te, "f"), null != (0, l.gn)(this, ee, "f")),'],
  ['water splashes end with the car', '(0, l.gn)(this, Ne, "f")?.dispose());', '(0, l.gn)(this, Ne, "f")?.dispose(),\n              self.TM.water.dispose(this));'],
  // tm_hud.js: the effect banner and wheel info follow every physics frame's state, for the car the speedometer shows.
  ['HUD sees every car state', '(0, l.GG)(this, te, e, "f");\n            const i = 0.001;', '(0, l.GG)(this, te, e, "f");\n            self.TM.hud.state(this, e);\n            const i = 0.001;'],
  ['HUD follows the player', '(0, R.gn)(this, Sa, "f").update((0, R.gn)(this, Fa, "f").getSpeedKmh()),', '(0, R.gn)(this, Sa, "f").update((0, R.gn)(this, Fa, "f").getSpeedKmh()),\n            self.TM.hud.focus((0, R.gn)(this, Fa, "f")),'],
  ['HUD follows the watched replay', '(0, R.gn)(this, ng, "f").update(i.car));', '(0, R.gn)(this, ng, "f").update(i.car),\n                  self.TM.hud.focus(i.car));'],
  ['HUD follows the watched replay while it plays', '(0, R.gn)(this, ng, "f").update(s.car));', '(0, R.gn)(this, ng, "f").update(s.car),\n            self.TM.hud.focus(s.car));'],
  // A real game setting (saved by name with the others), Off by default, shown under Speedometer.
  ['Wheel info setting', '(e[(e.TouchSteeringSide = 23)] = "TouchSteeringSide"));', '(e[(e.TouchSteeringSide = 23)] = "TouchSteeringSide"),\n              (e[(e.WheelInfo = 24)] = "WheelInfo"),\n              (e[(e.WheelInfoScale = 25)] = "WheelInfoScale"));'],
  ['Wheel info default', '[P.A.TouchSteeringSide, "true"],', '[P.A.TouchSteeringSide, "true"],\n            [P.A.WheelInfo, "false"],\n            [P.A.WheelInfoScale, "auto"],'],
  [
    'Wheel info in the settings menu',
    `              P.A.Speedometer,
            ),
            (0, R.gn)(this, zs, "m", ro).call(this, Ns.getFromLanguage((0, R.gn)(this, Js, "f"), "Mobile")),`,
    `              P.A.Speedometer,
            ),
            (0, R.gn)(this, zs, "m", ao).call(
              this,
              "Wheel info",
              [
                { title: Ns.getFromLanguage((0, R.gn)(this, Js, "f"), "Off"), value: "false" },
                { title: Ns.getFromLanguage((0, R.gn)(this, Js, "f"), "On"), value: "true" },
              ],
              P.A.WheelInfo,
            ),
            (0, R.gn)(this, zs, "m", ao).call(
              this,
              "Wheel info size",
              [
                { title: "Speedometer width", value: "auto" },
                { title: "25%", value: "0.25" },
                { title: "50%", value: "0.5" },
                { title: "75%", value: "0.75" },
                { title: "100%", value: "1" },
                { title: "125%", value: "1.25" },
                { title: "150%", value: "1.5" },
              ],
              P.A.WheelInfoScale,
            ),
            (0, R.gn)(this, zs, "m", ro).call(this, Ns.getFromLanguage((0, R.gn)(this, Js, "f"), "Mobile")),`,
  ],
  [
    'Wheel info reaches the HUD',
    `            (0, R.gn)(this, cf, "f").set(t, n);
          }
        }`,
    `            (0, R.gn)(this, cf, "f").set(t, n);
          }
          self.TM.hud.setWheels(this.getSettingBoolean(P.A.WheelInfo));
          self.TM.hud.setWheelsSize?.(this.getSettingFloat(P.A.WheelInfoScale));
        }`,
  ],
  ['part ids', '(e[(e.PlaneCorner = 189)] = "PlaneCorner"));', '(e[(e.PlaneCorner = 189)] = "PlaneCorner"),\n              self.TM.addEnum(e));'],
  ['single instance check off when embedded', 'if (void 0 !== window.BroadcastChannel) {', 'if (void 0 !== window.BroadcastChannel && window.parent === window) {'],
  // nsws_bridge.js imports tracks through the saved-track store and the track codec.
  ['settings hook', "          const t = e.loadSettings();\n          null != t && this.updateSettings(t);\n", "          const t = e.loadSettings();\n          null != t && this.updateSettings(t);\n          self.__beSettings = { manager: this, names: P.A };\n"],
  ['track store hook', '(Bd.add(this),', '(Bd.add(this),\n            (self.__beTrackStore = this),\n            (self.__beTrackData = Ml.A),'],
  // Embedded in Not So Weekly Shorts, the custom track list is NSWS's My Tracks (nsws_bridge.js library mode): it tells
  // the track lists when that list changed, deletes the very track picked (names needn't be unique there) and saves an
  // imported code as a new track, never over the one open in the editor.
  ['track store: changed', '(self.__beTrackData = Ml.A),', '(self.__beTrackData = Ml.A),\n            (self.__beTracksChanged = () => (0, R.gn)(this, Bd, "m", Jd).call(this)),'],
  ['track list: delete this track', '? (0, i.gn)(this, S, "f").deleteCustomTrack(t.name)\n', '? (0, i.gn)(this, S, "f").deleteCustomTrack(t.name, t)\n'],
  // Not So Weekly Shorts draws the editor's Load list as rows like its My Tracks (nsws_bridge.js).
  ['track list: row hook', '              buttonContainer: c,\n            });\n          }),\n          (Q = function (e) {', '              buttonContainer: c,\n            });\n            self.__beTrackRow?.(c, e, n);\n          }),\n          (Q = function (e) {'],
  ['track list: delete this track after asking', '((0, i.gn)(this, S, "f").deleteCustomTrack(t.name), this.show());', '((0, i.gn)(this, S, "f").deleteCustomTrack(t.name, t), this.show());'],
  ['track info: delete this track', '(p.deleteCustomTrack(l.name), g());', '(p.deleteCustomTrack(l.name, l), g());'],
  ['import saves a new track (overwrite)', '(s.saveCustomTrack(e, a)\n                                      ? i.push({', '(s.saveCustomTrack(e, a, "import")\n                                      ? i.push({'],
  ['import saves a new track', ': (s.saveCustomTrack(e, a)\n                                  ? i.push({ trackMetadata', ': (s.saveCustomTrack(e, a, "import")\n                                  ? i.push({ trackMetadata'],
  ['categories', '(e[(e.Sign = 8)] = "Sign"));', `(e[(e.Sign = 8)] = "Sign"),\n              ${FAMILIES}.forEach((n, f) => (e[(e[n] = 9 + f)] = n)));`],
  [
    'part class',
    `constructor(e, t, n, i, r, a, s = null, o = null) {
            const c = [];
            for (const [e, t] of a)
              for (let n = e[0]; n <= t[0]; n++)
                for (let i = e[1]; i <= t[1]; i++)
                  for (let r = e[2]; r <= t[2]; r++) {
                    if (null != c.find(([e, t, a]) => e == n && t == i && a == r))
                      throw new Error("Duplicate tile in track part");
                    c.push([n, i, r]);
                  }`,
    `constructor(e, t, n, i, r, a, s = null, o = null, tm = null) {
            const c = [],
              seen = new Set();
            for (const [e, t] of a)
              for (let n = e[0]; n <= t[0]; n++)
                for (let i = e[1]; i <= t[1]; i++)
                  for (let r = e[2]; r <= t[2]; r++) {
                    const key = n + "|" + i + "|" + r;
                    if (seen.has(key)) throw new Error("Duplicate tile in track part");
                    (seen.add(key), c.push([n, i, r]));
                  }`,
  ],
  ['part class tm field', '(this.startOffset = o),\n              Object.freeze(this));', '(this.startOffset = o),\n              (this.tm = tm),\n              Object.freeze(this));'],
  [
    'register new parts',
    `],
          f = new Map();
        for (const e of u) {`,
    `].concat(
            self.TM.parts.map(
              (q) =>
                new d(
                  null,
                  r.A[${FAMILIES}[q.f]],
                  q.i,
                  [],
                  self.TM.palette(q) ?? self.TM.data.palettes[0],
                  q.c,
                  q.d ?? null,
                  q.o ? new i.Pq0(q.o[0], q.o[1], q.o[2]) : null,
                  q,
                ),
            ),
          ),
          f = new Map();
        for (const e of u) {`,
  ],
  [
    'lazy meshes for new parts',
    '      class ou {\n        constructor() {\n          (Yd.add(this), Zd.set(this, new Map()), $d.set(this, new Map()));',
    `      // New blocks build their mesh the first time a colour is asked for, so 886 blocks do not cost 886 x 12 meshes at startup.
      class TMColors extends Map {
        constructor(cfg, material, tuftMaterial) {
          super();
          this.cfg = cfg;
          this.material = material;
          this.tuftMaterial = tuftMaterial;
          for (const { id: e } of cfg.colors) super.set(e, null);
        }
        get(id) {
          const have = super.get(id);
          if (null != have || !super.has(id)) return have;
          const slot = this.cfg.colors.find((e) => e.id == id),
            rgb = (e) => {
              const t = new M.Q1f(e);
              return [t.r, t.g, t.b];
            },
            // Penalty grass tufts are drawn apart from the part (tm_runtime.js TM.tufts), beside each of the track's meshes.
            { pos: e, col: t, groups: g } = self.TM.renderArrays(this.cfg.id, slot.colors, rgb, null != this.tuftMaterial),
            n = new M.LoY();
          (n.setAttribute("position", new M.THS(e, 3)), n.setAttribute("color", new M.THS(t, 3)), n.computeVertexNormals());
          // Water gets its own see-through material (tm_water.js); merging keeps the vertex order, so the ranges still hold.
          const q = nu.ec(n);
          if (g) for (const [s, c, k] of g) q.addGroup(s, c, k);
          const i = new M.eaF(q, g ? [this.material, self.TM.water.material(M)] : this.material);
          if (null != this.tuftMaterial)
            i.userData.tufts = {
              geometry: self.TM.tufts.geometry({ BufferGeometry: M.LoY, BufferAttribute: M.THS }, this.cfg.id, slot.colors, rgb),
              material: this.tuftMaterial,
            };
          return (super.set(id, i), i);
        }
      }
      class ou {
        constructor() {
          (Yd.add(this), Zd.set(this, new Map()), $d.set(this, new Map()));`,
  ],
  // The penalty grass tufts' own material (tm_runtime.js TM.tufts), registered like the parts' for the track's shadows.
  [
    'grass tuft material',
    'const a = new M.G_z({ vertexColors: !0 });\n          e.addMaterial(a);',
    'const a = new M.G_z({ vertexColors: !0 });\n          e.addMaterial(a);\n          const tuftMaterial = self.TM.tufts ? self.TM.tufts.material(new M.G_z({ vertexColors: !0 })) : null;\n          null != tuftMaterial && e.addMaterial(tuftMaterial);\n          // Lit water joins the track\'s shadow setup too (tm_water.js lit).\n          self.TM.water && (self.TM.water.onLit = (m) => { m.__beLit !== e && ((m.__beLit = e), e.addMaterial(m)); });',
  ],
  ['use lazy meshes', 'colors: new Map(e.colors.map(({ id: e }) => [e, null])),', 'colors: e.tm ? new TMColors(e, a, tuftMaterial) : new Map(e.colors.map(({ id: e }) => [e, null])),'],
  [
    'skip glb lookup for new parts',
    `(0, R.gn)(this, Zd, "f").set(e.id, t);
              const r = await i;`,
    `(0, R.gn)(this, Zd, "f").set(e.id, t);
              if (e.tm) return (await self.TM.load(), void n.loadedResource());
              const r = await i;`,
  ],
  [
    'physics part list',
    `for (const { configuration: t, physicsShapeVertices: n } of (0, R.gn)(this, Zd, "f").values()) {
            if (null == n) throw new Error("Part model has not been loaded yet");`,
    `for (const q of self.TM.proxyConfigs()) e.push(q);
          for (const { configuration: t, physicsShapeVertices: n } of (0, R.gn)(this, Zd, "f").values()) {
            if (t.tm) continue;
            if (null == n) throw new Error("Part model has not been loaded yet");`,
  ],
  [
    'checksum check only covers stock parts',
    `for (const n of e) {
            const e = (0, R.gn)(this, Zd, "f").get(n);
            if (null == e) throw new Error("Part with id " + n.toString() + " does not exist");`,
    `for (const n of e) {
            if (self.TM.isTM(n)) continue;
            const e = (0, R.gn)(this, Zd, "f").get(n);
            if (null == e) throw new Error("Part with id " + n.toString() + " does not exist");`,
  ],
  [
    'category thumbnails',
    `case ru.A.Sign:
              n = this.getPart(iu.A.SignArrowLeft);`,
    `case ru.A.Sign:
              n = this.getPart(iu.A.SignArrowLeft);
              break;
            case ru.A.Plastic:
              n = this.getPart(iu.A.PlasticRoadCurve2);
              break;
            case ru.A.Wood:
              n = this.getPart(iu.A.WoodRoadCurve2);
              break;
            case ru.A.Stadium:
              n = this.getPart(iu.A.StadiumGrassMound);
              break;
            case ru.A.Ice:
              n = this.getPart(iu.A.IceBobCurve2);
              break;
            case ru.A.Water:
              n = this.getPart(iu.A.StadiumWaterCorner);
              break;
            // The first of these the block table has, so the icon still draws while a kit lacks its usual piece.
            case ru.A.Dirt:
              n = this.getPart(iu.A.DirtRoadCurve2 ?? iu.A.DirtOpenCurve2 ?? iu.A.DirtPlatBase ?? iu.A.PlasticRoadCurve2);
              break;
            case ru.A.Grass:
              n = this.getPart(iu.A.GrassPlatBase ?? iu.A.GrassPlatRound ?? iu.A.GrassRoadCurve2 ?? iu.A.StadiumGrassMound);
              break;
            case ru.A.Scenery:
              n = this.getPart(iu.A.SceneryTree ?? iu.A.SceneryTreeBig ?? iu.A.StadiumGrassMound);`,
  ],
  [
    'codec context',
    '        const M = class {\n          constructor(e, t) {\n            (i.add(this),\n              r.set(this, null),',
    `        const tmCtx = () => ({
          pako: u.Ay,
          fromBase62: g.D,
          create: (e, t) => new M(e, new (n(7929).A)(t)),
          environments: k.A,
          partIds: n(494).A,
          axes: n(7781).A,
          colors: n(2498).A,
          checkpointIds: T.bK,
          startIds: T.l1,
        });
        const M = class {
          hasExtendedParts() {
            return (0, d.gn)(this, o, "f").some((e) => e > 255) || self.TM.halfTurns(this);
          }
          constructor(e, t) {
            (i.add(this),
              r.set(this, null),`,
  ],
  [
    'binary: catalogue version',
    '              255 & (g | (m << 2) | (A << 4)),\n            );',
    `              255 & (g | (m << 2) | (A << 4)),
            );
            const tmExt = this.hasExtendedParts();
            tmExt && e.push(255 & self.TM.version, (self.TM.version >>> 8) & 255);`,
  ],
  ['binary: id range', 'if (r < 0 || r > 255) throw new Error("Part id is out of range");', 'if (r < 0 || r > 65535) throw new Error("Part id is out of range");'],
  [
    'binary: two byte ids',
    'e.push(255 & r, 255 & s, (s >>> 8) & 255, (s >>> 16) & 255, (s >>> 24) & 255);',
    `tmExt
                ? e.push(255 & r, (r >>> 8) & 255, 255 & s, (s >>> 8) & 255, (s >>> 16) & 255, (s >>> 24) & 255)
                : e.push(255 & r, 255 & s, (s >>> 8) & 255, (s >>> 16) & 255, (s >>> 24) & 255);`,
  ],
  [
    'track id bookkeeping',
    `(0, d.gn)(this, r, "f") ?? (0, f.sha256)((0, d.gn)(this, i, "m", h).call(this)),
                "f",
              ),
              (0, d.gn)(this, r, "f")`,
    `(0, d.gn)(this, r, "f") ?? (0, f.sha256)((0, d.gn)(this, i, "m", h).call(this)),
                "f",
              ),
              this.hasExtendedParts() && self.TM.extTrackIds.add((0, d.gn)(this, r, "f")),
              (0, d.gn)(this, r, "f")`,
  ],
  ['save string', 'return (r.push(n, !0), g.l(r.result));', 'return (r.push(n, !0), (this.hasExtendedParts() ? self.TM.SAVE_PREFIX : "") + g.l(r.result));'],
  [
    // A preload only warms the cache, and the page loads the image again where it is drawn. One failed request (a
    // flaky connection, GitHub Pages mid-deploy) used to throw and take the whole game down: retry, then carry on.
    'image preload retries',
    `            t.addEventListener("error", () => {
              throw (this.loadedResource(), new Error("Failed to load image: " + e));
            }),`,
    `            t.addEventListener("error", () => {
              const n = (t.tries = (t.tries ?? 0) + 1);
              if (n <= 3) return void setTimeout(() => (t.src = e + (e.includes("?") ? "&" : "?") + "retry=" + n), 500 * n);
              console.warn("Failed to load image: " + e);
              this.loadedResource();
            }),`,
  ],
  ['export string', 'return (f.push(c, !0), "PolyTrack2" + g.l(f.result));', 'return (f.push(c, !0), (this.hasExtendedParts() ? self.TM.EXPORT_PREFIX : "PolyTrack2") + g.l(f.result));'],
  [
    'read save string',
    `static fromSaveString(e) {
            const t = w._(e);`,
    `static fromSaveString(e) {
            const tm = self.TM.fromSave(e, tmCtx());
            if (null != tm) return tm;
            const t = w._(e);`,
  ],
  [
    'read export string',
    `const t = e.replace(/\\s+/g, ""),
              n = w.U(t);`,
    `const t = e.replace(/\\s+/g, ""),
              tm = self.TM.fromExport(t, tmCtx());
            if (null != tm) return tm;
            const n = w.U(t);`,
  ],
  [
    'never upload extended tracks to the official leaderboard',
    `if ((0, R.gn)(this, Rd, "f").determinismState != mo.Ok) return null;
          const a = (0, R.gn)(this, Pd, "f").getUserProfile(e);`,
    `if ((0, R.gn)(this, Rd, "f").determinismState != mo.Ok) return null;
          if (self.TM.extTrackIds.has(t)) return null;
          const a = (0, R.gn)(this, Pd, "f").getUserProfile(e);`,
  ],
  [
    'full rebuild only visits placed parts',
    `for (const e of (0, v.gn)(this, s, "f").getAllParts())
                for (const n of e.colors.keys()) (0, v.gn)(this, i, "m", A).call(this, e, n, t, h, c, l);`,
    `{
                const placed = this.__tmPlacedParts();
                for (const e of (0, v.gn)(this, s, "f").getAllParts())
                  if (placed.has(e))
                    for (const n of e.colors.keys()) (0, v.gn)(this, i, "m", A).call(this, e, n, t, h, c, l);
              }`,
  ],
  [
    'placed parts helper',
    `setPart(e, t, n, i, r, a, o, d, f) {
            const p = (0, v.gn)(this, s, "f").getPart(i);`,
    `__tmPlacedParts() {
            return new Set((0, v.gn)(this, l, "f").map((e) => e.trackPartData));
          }
          // Changes whenever anything a track code holds changes, so an unchanged track is not compressed again
          // (self.__beEditorCurrent). Parts only change through setPart, clear and the removal helper, which count edits.
          __beSig() {
            const sun = (0, v.gn)(this, o, "f");
            return this.environment + "|" + sun.x + "," + sun.y + "," + sun.z + "|" + (this.__beEdits ?? 0) + "|" + (0, v.gn)(this, l, "f").length;
          }
          setPart(e, t, n, i, r, a, o, d, f) {
            this.__beEdits = (this.__beEdits ?? 0) + 1;
            const p = (0, v.gn)(this, s, "f").getPart(i);`,
  ],
  [
    'edit count: clear',
    `clear() {
            (((0, v.gn)(this, l, "f").length = 0),`,
    `clear() {
            ((this.__beEdits = (this.__beEdits ?? 0) + 1),
              delete this.__beSpawns,
              ((0, v.gn)(this, l, "f").length = 0),`,
  ],
  [
    'edit count: part removed',
    `(g = function (e) {
            if (e < 0 || e >= (0, v.gn)(this, l, "f").length)
              throw new Error("Track part index out of bounds");`,
    `(g = function (e) {
            if (e < 0 || e >= (0, v.gn)(this, l, "f").length)
              throw new Error("Track part index out of bounds");
            this.__beEdits = (this.__beEdits ?? 0) + 1;`,
  ],
  // nsws_cup.js reads the placed parts (tiles, road ends, starts and finishes) without building a TrackData.
  ['placed parts list', '__tmPlacedParts() {', '__bePlaced() {\n            return (0, v.gn)(this, l, "f");\n          }\n          __tmPlacedParts() {'],
  // The fine grid: a track with parts on half steps (only ours, never stock parts) writes every position in half steps and says so in the byte widths (tm_runtime.js HALF_STEPS).
  ["fine grid: code writer scale", "            for (const [, e] of (0, d.gn)(this, l, \"f\"))\n              for (const a of e)\n                ((t = Math.min(a.x, t)),\n                  (n = Math.min(a.y, n)),\n                  (i = Math.min(a.z, i)),\n                  (r = Math.max(a.x, r)),\n                  (c = Math.max(a.y, c)),\n                  (h = Math.max(a.z, h)));", "            const tmK = this.hasExtendedParts() && self.TM.halfSteps(this) ? 2 : 1;\n            for (const [, e] of (0, d.gn)(this, l, \"f\"))\n              for (const a of e)\n                ((t = Math.min(a.x * tmK, t)),\n                  (n = Math.min(a.y * tmK, n)),\n                  (i = Math.min(a.z * tmK, i)),\n                  (r = Math.max(a.x * tmK, r)),\n                  (c = Math.max(a.y * tmK, c)),\n                  (h = Math.max(a.z * tmK, h)));"],
  ["fine grid: code writer flag", "              255 & (g | (m << 2) | (A << 4)),\n            );\n            const tmExt", "              255 & (g | (m << 2) | (A << 4) | (2 == tmK ? self.TM.HALF_STEPS : 0)),\n            );\n            const tmExt"],
  ["fine grid: code writer positions", "                const a = s.x - t,\n                  o = s.y - n,\n                  l = s.z - i;", "                const a = s.x * tmK - t,\n                  o = s.y * tmK - n,\n                  l = s.z * tmK - i;"],
  // The fine grid: a part on half steps is filed under every whole tile cell it overlaps, so the eraser, picking and overlap checks find it.
  ["fine grid: part grid keys", "            p.configuration.tiles.rotated(r, a).forEach((i, r, a) => {\n              const s = (e + i).toString() + \"|\" + (t + r).toString() + \"|\" + (n + a).toString();\n              if (t + r < 0) throw new Error(\"Track part below ground\");\n              {\n                const e = (0, v.gn)(this, c, \"f\").get(s);\n                null == e ? (0, v.gn)(this, c, \"f\").set(s, [y]) : e.push(y);\n              }\n            });", "            const beKeys = new Set();\n            p.configuration.tiles.rotated(r, a).forEach((i, r, a) => {\n              if (t + r < 0) throw new Error(\"Track part below ground\");\n              for (const s of self.TM.tileKeys(e + i, t + r, n + a)) beKeys.add(s);\n            });\n            for (const s of beKeys) {\n              const e = (0, v.gn)(this, c, \"f\").get(s);\n              null == e ? (0, v.gn)(this, c, \"f\").set(s, [y]) : e.push(y);\n            }"],
  ["fine grid: part grid removal", "            t.trackPartData.configuration.tiles.rotated(t.rotation, t.rotationAxis).forEach((e, n, i) => {\n              const r = (t.x + e).toString() + \"|\" + (t.y + n).toString() + \"|\" + (t.z + i).toString(),\n                a = (0, v.gn)(this, c, \"f\").get(r);\n              if (null == a) throw new Error(\"Track part section missing\");\n              {\n                const e = a.indexOf(t);\n                if (!(e >= 0)) throw new Error(\"Track part missing from parts by position map\");\n                (a.splice(e, 1), 0 == a.length && (0, v.gn)(this, c, \"f\").delete(r));\n              }\n            });", "            const beKeys = new Set();\n            t.trackPartData.configuration.tiles.rotated(t.rotation, t.rotationAxis).forEach((e, n, i) => {\n              for (const r of self.TM.tileKeys(t.x + e, t.y + n, t.z + i)) beKeys.add(r);\n            });\n            for (const r of beKeys) {\n              const a = (0, v.gn)(this, c, \"f\").get(r);\n              if (null == a) throw new Error(\"Track part section missing\");\n              {\n                const e = a.indexOf(t);\n                if (!(e >= 0)) throw new Error(\"Track part missing from parts by position map\");\n                (a.splice(e, 1), 0 == a.length && (0, v.gn)(this, c, \"f\").delete(r));\n              }\n            }"],
  // Cut and copy take a part when what is drawn of it reaches into the box (tm_runtime.js partInBox), half-step cells too.
  ["fine grid: parts within a box", "                s.trackPartData.configuration.tiles.rotated(s.rotation, s.rotationAxis).some((o, l, c) => {\n                  const h = s.x + o,\n                    d = s.y + l,\n                    u = s.z + c;\n                  return h >= e && h <= i && d >= t && d <= r && u >= n && u <= a;\n                }),", "                self.TM.partInBox(s, e, t, n, i, r, a, beCell),"],
  ["fine grid: delete parts within a box", "              h.trackPartData.configuration.tiles.rotated(h.rotation, h.rotationAxis).some((i, o, l) => {\n                const c = h.x + i,\n                  d = h.y + o,\n                  u = h.z + l;\n                return c >= e && c <= r && d >= t && d <= a && u >= n && u <= s;\n              }) &&", "              self.TM.partInBox(h, e, t, n, r, a, s, beCell) &&"],
  // The box's cells are half tiles on the fine grid (the editor passes 0.5; left out, whole tiles).
  ["fine grid: parts within a box, cell size", "          getPartsWithin(e, t, n, i, r, a) {", "          getPartsWithin(e, t, n, i, r, a, beCell) {"],
  ["fine grid: delete parts within a box, cell size", "          deletePartsWithin(e, t, n, r, a, s) {", "          deletePartsWithin(e, t, n, r, a, s, beCell) {"],
  // Lock cursor (nsws_cursor_lock.js): a locked mouse turns the camera and builds at the middle of the screen.
  ["cursor lock: orbit handler", "              (this._onPointerDown = x.bind(this)),", "              (this._onLockedMove = lockedMove.bind(this)),\n              (this._onPointerDown = x.bind(this)),"],
  ["cursor lock: orbit listens", "              this.domElement.addEventListener(\"pointerdown\", this._onPointerDown),", "              this.domElement.addEventListener(\"pointerdown\", this._onPointerDown),\n              this.domElement.addEventListener(\"pointermove\", this._onLockedMove),"],
  ["cursor lock: orbit stops listening", "            (this.domElement.removeEventListener(\"pointerdown\", this._onPointerDown),", "            (this.domElement.removeEventListener(\"pointerdown\", this._onPointerDown),\n              this.domElement.removeEventListener(\"pointermove\", this._onLockedMove),"],
  ["cursor lock: no pointer capture", "            (0 === this._pointers.length &&\n              (this.domElement.setPointerCapture(e.pointerId),", "            (0 === this._pointers.length &&\n              // setPointerCapture throws while the pointer is locked.\n              (document.pointerLockElement || this.domElement.setPointerCapture(e.pointerId),"],
  ["cursor lock: orbit turns by movement", "          !1 !== this.enabled && (\"touch\" === e.pointerType ? this._onTouchMove(e) : this._onMouseMove(e));\n        }\n", "          !1 !== this.enabled &&\n            (\"touch\" === e.pointerType ? this._onTouchMove(e) : self.__beCursorLock?.locked() || this._onMouseMove(e));\n        }\n        // clientX stands still under pointer lock: moving turns the camera, or pans it while a pan button is held.\n        function lockedMove(e) {\n          if (!1 === this.enabled || \"mouse\" !== e.pointerType || !self.__beCursorLock?.locked()) return;\n          if (this.state === g) {\n            if (!this.enablePan) return;\n            this._pan(e.movementX * this.panSpeed, e.movementY * this.panSpeed);\n          } else {\n            if (!this.enableRotate) return;\n            const turn = (d * this.rotateSpeed) / this.domElement.clientHeight;\n            (this._rotateLeft(turn * e.movementX), this._rotateUp(turn * e.movementY));\n          }\n          this.update();\n        }\n"],
  ["cursor lock: freecam angles", "            r = 0,\n            a = 0;\n          (e.canvas.addEventListener(\n            \"mousedown\",", "            r = 0,\n            a = 0;\n          // The game's Math is imprecise, so angles read back from the camera lose the heading looking straight up\n          // or down: they are only read when something else turned it.\n          const turnedTo = new M.PTz(0, 0, 0, 0),\n            readAngles = () => {\n              const q = (0, R.gn)(this, it, \"f\").quaternion;\n              if (q.equals(turnedTo)) return;\n              const look = new M.O9p().setFromQuaternion(q, \"YXZ\");\n              ((r = look.y), (a = look.x));\n            };\n          (e.canvas.addEventListener(\n            \"mousedown\","],
  ["cursor lock: freecam drag start", "                const t = new M.O9p().setFromQuaternion((0, R.gn)(this, it, \"f\").quaternion, \"YXZ\");\n                ((r = t.y), (a = t.x), (i = { x: e.clientX, y: e.clientY }));", "                (readAngles(), (i = { x: e.clientX, y: e.clientY }));"],
  ["cursor lock: freecam turns by movement", "                  if (n) {\n                    const t = Math.max(window.innerWidth, window.innerHeight),\n                      n = (e.clientX - i.x) / t,\n                      s = (e.clientY - i.y) / t;", "                  const locked = self.__beCursorLock?.locked();\n                  if (locked ? (0, R.gn)(this, rt, \"f\") : n) {\n                    locked && readAngles();\n                    const t = Math.max(window.innerWidth, window.innerHeight),\n                      n = (locked ? e.movementX : e.clientX - i.x) / t,\n                      s = (locked ? e.movementY : e.clientY - i.y) / t;"],
  ["cursor lock: freecam angles kept", "                    (0, R.gn)(this, it, \"f\").quaternion.copy(c).multiply(l);", "                    turnedTo.copy((0, R.gn)(this, it, \"f\").quaternion.copy(c).multiply(l));"],
  ["night tracks: const u = new a.A(i, ((sun) => (128 & t[n + 12] && (sun.nigh", "          l = n(7852),\n          c = n(7781),\n          h = n(7929),\n          d = n(2600);\n        function u(e, t) {\n          let n = e;\n          if (t.length - n < 1) return null;\n          const i = t[n];\n          if (((n += 1), !(i in l.A))) return null;\n          if (t.length - n < 1) return null;\n          const r = t[n];\n          if (((n += 1), !Number.isSafeInteger(r) || r < 0 || r >= 180)) return null;\n          const u = new a.A(i, new h.A(r));\n          if (t.length - n < 9) return null;\n          const f = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const p = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const g = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const m = 3 & t[n],\n            A = (t[n] >> 2) & 3,\n            v = (t[n] >> 4) & 3;\n          if (((n += 1), m < 1 || m > 4 || A < 1 || A > 4 || v < 1 || v > 4)) return null;\n          const b = [];", "          l = n(7852),\n          c = n(7781),\n          h = n(7929),\n          d = n(2600);\n        function u(e, t) {\n          let n = e;\n          if (t.length - n < 1) return null;\n          const i = t[n];\n          if (((n += 1), !(i in l.A))) return null;\n          if (t.length - n < 1) return null;\n          const r = t[n];\n          if (((n += 1), !Number.isSafeInteger(r) || r < 0 || r >= 180)) return null;\n          const u = new a.A(i, ((sun) => (128 & t[n + 12] && (sun.night = !0), sun))(new h.A(r)));\n          if (t.length - n < 9) return null;\n          const f = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const p = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const g = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const m = 3 & t[n],\n            A = (t[n] >> 2) & 3,\n            v = (t[n] >> 4) & 3;\n          if (((n += 1), m < 1 || m > 4 || A < 1 || A > 4 || v < 1 || v > 4)) return null;\n          const b = [];"],
  ["night tracks: (0, i.gn)(this, E, \"f\").add((this.nightHemi = new r.dth(3891", "              (0, i.GG)(this, E, new r.Z58(), \"f\"),\n              (0, i.gn)(this, b, \"m\", G).call(this),\n              (0, i.gn)(this, E, \"f\").add(new r.dth(3891597, 11714755, 4.7)),\n              document.addEventListener(\"fullscreenchange\", () => {\n                (0, i.gn)(this, b, \"m\", F).call(this);", "              (0, i.GG)(this, E, new r.Z58(), \"f\"),\n              (0, i.gn)(this, b, \"m\", G).call(this),\n              (0, i.gn)(this, E, \"f\").add((this.nightHemi = new r.dth(3891597, 11714755, 4.7))),\n              document.addEventListener(\"fullscreenchange\", () => {\n                (0, i.gn)(this, b, \"m\", F).call(this);"],
  ["night tracks: ((0, i.gn)(this, b, \"m\", z).call(this), (0, i.gn)(this, b, \"", "                (0, i.gn)(this, _, \"f\").update());\n            }\n            ((0, i.gn)(this, b, \"m\", z).call(this),\n              (0, i.gn)(this, b, \"m\", G).call(this),\n              (0, i.gn)(this, k, \"f\").render((0, i.gn)(this, E, \"f\"), (0, i.gn)(this, M, \"f\")));\n          }\n          addMaterial(e) {", "                (0, i.gn)(this, _, \"f\").update());\n            }\n            ((0, i.gn)(this, b, \"m\", z).call(this), (0, i.gn)(this, b, \"m\", G).call(this));\n            // Night tracks (track settings): moonlight and night fog, the dark sky is the sky dome's.\n            const night = !0 === e.night;\n            if (night || this.nightLit) {\n              this.nightLit = night;\n              const hemi = this.nightHemi;\n              hemi &&\n                (hemi.color.setHex(night ? 3821440 : 3891597),\n                hemi.groundColor.setHex(night ? 2304572 : 11714755),\n                (hemi.intensity = night ? 3.4 : 4.7));\n              for (const l of null != (0, i.gn)(this, P, \"f\") ? [(0, i.gn)(this, P, \"f\")] : ((0, i.gn)(this, _, \"f\")?.lights ?? []))\n                (l.color.setHex(night ? 10334463 : 16777215), (l.intensity = night ? 1.6 : 4.7));\n              (0, i.gn)(this, E, \"f\").fog?.color.setHex(night ? 1778229 : 10211839);\n            }\n            (0, i.gn)(this, k, \"f\").render((0, i.gn)(this, E, \"f\"), (0, i.gn)(this, M, \"f\"));\n          }\n          addMaterial(e) {"],
  ["night tracks: const u = new a.A(i, ((sun) => (128 & t[n + 12] && (sun.nigh", "          l = n(7852),\n          c = n(7781),\n          h = n(7929),\n          d = n(2600);\n        function u(e, t) {\n          let n = e;\n          if (t.length - n < 1) return null;\n          const i = t[n];\n          if (((n += 1), !(i in l.A))) return null;\n          if (t.length - n < 1) return null;\n          const r = t[n];\n          if (((n += 1), !Number.isSafeInteger(r) || r < 0 || r >= 180)) return null;\n          const u = new a.A(i, new h.A(r));\n          if (t.length - n < 9) return null;\n          const f = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const p = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const g = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const m = 3 & t[n],\n            A = (t[n] >> 2) & 3,\n            v = (t[n] >> 4) & 3;\n          if (((n += 1), m < 1 || m > 4 || A < 1 || A > 4 || v < 1 || v > 4)) return null;\n          for (; n < t.length;) {", "          l = n(7852),\n          c = n(7781),\n          h = n(7929),\n          d = n(2600);\n        function u(e, t) {\n          let n = e;\n          if (t.length - n < 1) return null;\n          const i = t[n];\n          if (((n += 1), !(i in l.A))) return null;\n          if (t.length - n < 1) return null;\n          const r = t[n];\n          if (((n += 1), !Number.isSafeInteger(r) || r < 0 || r >= 180)) return null;\n          const u = new a.A(i, ((sun) => (128 & t[n + 12] && (sun.night = !0), sun))(new h.A(r)));\n          if (t.length - n < 9) return null;\n          const f = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const p = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const g = t[n] | (t[n + 1] << 8) | (t[n + 2] << 16) | (t[n + 3] << 24);\n          n += 4;\n          const m = 3 & t[n],\n            A = (t[n] >> 2) & 3,\n            v = (t[n] >> 4) & 3;\n          if (((n += 1), m < 1 || m > 4 || A < 1 || A > 4 || v < 1 || v > 4)) return null;\n          for (; n < t.length;) {"],
  ["night tracks: const c = new s((0, r.gn)(this, i, \"f\"));", "          }\n          clone() {\n            return new s((0, r.gn)(this, i, \"f\"));\n          }\n          toDegrees() {", "          }\n          clone() {\n            const c = new s((0, r.gn)(this, i, \"f\"));\n            return (!0 === this.night && (c.night = !0), c);\n          }\n          toDegrees() {"],
  ["night tracks: (h = function (keepNight) {", "              : null;\n          }),\n          (h = function () {\n            const e = [];\n            (e.push((0, d.gn)(this, a, \"f\")), e.push((0, d.gn)(this, s, \"f\").representation));", "              : null;\n          }),\n          (h = function (keepNight) {\n            const e = [];\n            (e.push((0, d.gn)(this, a, \"f\")), e.push((0, d.gn)(this, s, \"f\").representation));"],
  ["night tracks: 255 & (g | (m << 2) | (A << 4) | (2 == tmK ? self.TM.HALF_ST", "              (i >>> 16) & 255,\n              (i >>> 24) & 255,\n              255 & (g | (m << 2) | (A << 4) | (2 == tmK ? self.TM.HALF_STEPS : 0)),\n            );\n            const tmExt = this.hasExtendedParts();", "              (i >>> 16) & 255,\n              (i >>> 24) & 255,\n              255 & (g | (m << 2) | (A << 4) | (2 == tmK ? self.TM.HALF_STEPS : 0) | (keepNight && !0 === (0, d.gn)(this, s, \"f\").night ? 128 : 0)),\n            );\n            const tmExt = this.hasExtendedParts();"],
  ["night tracks: create: (e, t, night) => {", "          pako: u.Ay,\n          fromBase62: g.D,\n          create: (e, t) => new M(e, new (n(7929).A)(t)),\n          environments: k.A,\n          partIds: n(494).A,", "          pako: u.Ay,\n          fromBase62: g.D,\n          create: (e, t, night) => {\n            const sun = new (n(7929).A)(t);\n            return (night && (sun.night = !0), new M(e, sun));\n          },\n          environments: k.A,\n          partIds: n(494).A,"],
  ["night tracks: const e = (0, d.gn)(this, i, \"m\", h).call(this, !0),", "          }\n          toSaveString() {\n            const e = (0, d.gn)(this, i, \"m\", h).call(this),\n              t = new u.Ay.Deflate({ level: 9, windowBits: 9, memLevel: 9 });\n            t.push(e, !0);", "          }\n          toSaveString() {\n            const e = (0, d.gn)(this, i, \"m\", h).call(this, !0),\n              t = new u.Ay.Deflate({ level: 9, windowBits: 9, memLevel: 9 });\n            t.push(e, !0);"],
  ["night tracks: const o = (0, d.gn)(this, i, \"m\", h).call(this, !0),", "              null != r && s.set(r, 1 + t.length + 1),\n              s.set(a, 1 + t.length + 1 + n));\n            const o = (0, d.gn)(this, i, \"m\", h).call(this),\n              l = new u.Ay.Deflate({ level: 9, windowBits: 9, memLevel: 9 });\n            (l.push(s, !1), l.push(o, !0));", "              null != r && s.set(r, 1 + t.length + 1),\n              s.set(a, 1 + t.length + 1 + n));\n            const o = (0, d.gn)(this, i, \"m\", h).call(this, !0),\n              l = new u.Ay.Deflate({ level: 9, windowBits: 9, memLevel: 9 });\n            (l.push(s, !1), l.push(o, !0));"],
  ["night tracks: night: { value: 0 },", "                cloudLight: { value: new M.Pq0(0.75, 0.75, 0.75) },\n                sunPosition: { value: new M.Pq0() },\n              },\n              vertexShader:", "                cloudLight: { value: new M.Pq0(0.75, 0.75, 0.75) },\n                sunPosition: { value: new M.Pq0() },\n                night: { value: 0 },\n              },\n              vertexShader:"],
  ["night tracks: \"\\n\\t\\t\\t\\tvarying vec3 fPos;\\n\\n\\t\\t\\t\\tuniform vec2 offset", "                \"\\n\\t\\t\\t\\tvarying vec3 fPos;\\n\\t\\t\\t\\t\\n\\t\\t\\t\\tvoid main() {\\n\\t\\t\\t\\t\\tvec4 modelViewPosition = modelViewMatrix * vec4(position, 1.0);\\n\\t\\t\\t\\t\\tgl_Position = projectionMatrix * modelViewPosition;\\n\\t\\t\\t\\t\\tgl_Position.z = 0.0;\\n\\t\\t\\t\\t\\tfPos = position;\\n\\t\\t\\t\\t}\\n\\t\\t\\t\",\n              fragmentShader:\n                \"\\n\\t\\t\\t\\tvarying vec3 fPos;\\n\\n\\t\\t\\t\\tuniform vec2 offset;\\n\\t\\t\\t\\tuniform vec2 scrollA;\\n\\t\\t\\t\\tuniform vec2 scrollB;\\n\\t\\t\\t\\tuniform sampler2D sampler;\\n\\n\\t\\t\\t\\tuniform float cloudDensity;\\n\\t\\t\\t\\tuniform vec3 cloudLight;\\n\\n\\t\\t\\t\\tuniform vec3 sunPosition;\\n\\n\\t\\t\\t\\tvoid main()\\n\\t\\t\\t\\t{\\n\\t\\t\\t\\t\\t#ifdef CLOUDS_ENABLED\\n\\t\\t\\t\\t\\t\\tfloat c00 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) - scrollB.x * 0.981, fPos.z / ((fPos.y + 0.06) / 0.1) - scrollB.y * 1.041) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c10 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) + scrollB.x * 0.821, fPos.z / ((fPos.y + 0.06) / 0.1) - scrollB.y * 0.951) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c01 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) - scrollB.x * 1.043, fPos.z / ((fPos.y + 0.06) / 0.1) + scrollB.y * 0.899) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c11 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) + scrollB.x * 0.901, fPos.z / ((fPos.y + 0.06) / 0.1) + scrollB.y * 1.045) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat cloud = min(1.0, max(0.0, (c00 + c10 + c01 + c11) / 4.0 - (1.0 - cloudDensity)) * 3.0);\\n\\n\\t\\t\\t\\t\\t\\tvec3 cloudColor = vec3(min(1.0, (c00 + c10 + c01 + c11) / 4.0 - (1.0 - cloudDensity)) * 4.0 + cloudDensity) * cloudLight;\\n\\t\\t\\t\\t\\t\\tfloat cloudIntensity = cloud * min(1.0, max(0.0, fPos.y * 2.0 / 1000000.0));\\n\\t\\t\\t\\t\\t#else\\n\\t\\t\\t\\t\\t\\tvec3 cloudColor = vec3(0.0);\\n\\t\\t\\t\\t\\t\\tfloat cloudIntensity = 0.0;\\n\\t\\t\\t\\t\\t#endif\\n\\t\\t\\t\\t\\t\\n\\t\\t\\t\\t\\tvec3 horizonColor = vec3(255.0 / 255.0, 255.0 / 255.0, 255.0 / 255.0);\\n\\t\\t\\t\\t\\tvec3 zenithColor = vec3(5.0 / 255.0, 140.0 / 255.0, 255.0 / 255.0);\\n\\t\\t\\t\\t\\tfloat h = pow(clamp(fPos.y / 1000000.0, 0.01, 1.0), 0.2);\\n\\t\\t\\t\\t\\tvec3 skyColor = zenithColor * h + horizonColor * (1.0 - h);\\n\\n\\t\\t\\t\\t\\tvec3 normal = normalize(-fPos);\\n\\t\\t\\t\\t\\tfloat sun = pow(max(0.0, max(0.0, dot(normal, sunPosition)) - 0.999), 4.0) * 60000000000.0;\\n\\t\\t\\t\\t\\tvec3 sunColor = vec3(20.0 * sun, 20.0 * sun, 19.0 * sun);\\n\\n\\t\\t\\t\\t\\tgl_FragColor = vec4((skyColor * (1.0 - cloudIntensity) + cloudColor * cloudIntensity) * max(vec3(0.0), vec3(1.0) - sunColor) + sunColor, 1.0);\\n\\t\\t\\t\\t}\\n\\t\\t\\t\",\n            });\n          ((s.side = M.hsX),", "                \"\\n\\t\\t\\t\\tvarying vec3 fPos;\\n\\t\\t\\t\\t\\n\\t\\t\\t\\tvoid main() {\\n\\t\\t\\t\\t\\tvec4 modelViewPosition = modelViewMatrix * vec4(position, 1.0);\\n\\t\\t\\t\\t\\tgl_Position = projectionMatrix * modelViewPosition;\\n\\t\\t\\t\\t\\tgl_Position.z = 0.0;\\n\\t\\t\\t\\t\\tfPos = position;\\n\\t\\t\\t\\t}\\n\\t\\t\\t\",\n              fragmentShader:\n                \"\\n\\t\\t\\t\\tvarying vec3 fPos;\\n\\n\\t\\t\\t\\tuniform vec2 offset;\\n\\t\\t\\t\\tuniform vec2 scrollA;\\n\\t\\t\\t\\tuniform vec2 scrollB;\\n\\t\\t\\t\\tuniform sampler2D sampler;\\n\\n\\t\\t\\t\\tuniform float cloudDensity;\\n\\t\\t\\t\\tuniform vec3 cloudLight;\\n\\n\\t\\t\\t\\tuniform vec3 sunPosition;\\n\\t\\t\\t\\tuniform float night;\\n\\n\\t\\t\\t\\tvoid main()\\n\\t\\t\\t\\t{\\n\\t\\t\\t\\t\\t#ifdef CLOUDS_ENABLED\\n\\t\\t\\t\\t\\t\\tfloat c00 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) - scrollB.x * 0.981, fPos.z / ((fPos.y + 0.06) / 0.1) - scrollB.y * 1.041) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c10 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) + scrollB.x * 0.821, fPos.z / ((fPos.y + 0.06) / 0.1) - scrollB.y * 0.951) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c01 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) - scrollB.x * 1.043, fPos.z / ((fPos.y + 0.06) / 0.1) + scrollB.y * 0.899) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat c11 = texture2D(sampler, vec2(fPos.x / ((fPos.y + 0.06) / 0.1) + scrollB.x * 0.901, fPos.z / ((fPos.y + 0.06) / 0.1) + scrollB.y * 1.045) + scrollA).r;\\n\\t\\t\\t\\t\\t\\tfloat cloud = min(1.0, max(0.0, (c00 + c10 + c01 + c11) / 4.0 - (1.0 - cloudDensity)) * 3.0);\\n\\n\\t\\t\\t\\t\\t\\tvec3 cloudColor = vec3(min(1.0, (c00 + c10 + c01 + c11) / 4.0 - (1.0 - cloudDensity)) * 4.0 + cloudDensity) * cloudLight * (1.0 - 0.82 * night);\\n\\t\\t\\t\\t\\t\\tfloat cloudIntensity = cloud * min(1.0, max(0.0, fPos.y * 2.0 / 1000000.0));\\n\\t\\t\\t\\t\\t#else\\n\\t\\t\\t\\t\\t\\tvec3 cloudColor = vec3(0.0);\\n\\t\\t\\t\\t\\t\\tfloat cloudIntensity = 0.0;\\n\\t\\t\\t\\t\\t#endif\\n\\t\\t\\t\\t\\t\\n\\t\\t\\t\\t\\tvec3 horizonColor = mix(vec3(1.0), vec3(0.11, 0.14, 0.23), night);\\n\\t\\t\\t\\t\\tvec3 zenithColor = mix(vec3(5.0 / 255.0, 140.0 / 255.0, 255.0 / 255.0), vec3(0.008, 0.016, 0.05), night);\\n\\t\\t\\t\\t\\tfloat h = pow(clamp(fPos.y / 1000000.0, 0.01, 1.0), 0.2);\\n\\t\\t\\t\\t\\tvec3 skyColor = zenithColor * h + horizonColor * (1.0 - h);\\n\\n\\t\\t\\t\\t\\tvec3 normal = normalize(-fPos);\\n\\t\\t\\t\\t\\tfloat sun = pow(max(0.0, max(0.0, dot(normal, sunPosition)) - 0.999), 4.0) * 60000000000.0;\\n\\t\\t\\t\\t\\tvec3 sunColor = mix(vec3(20.0 * sun, 20.0 * sun, 19.0 * sun), vec3(0.85, 0.9, 1.0) * min(1.0, sun * 0.5), night);\\n\\t\\t\\t\\t\\tvec3 dir = normalize(fPos);\\n\\t\\t\\t\\t\\tvec3 cell = floor(dir * 320.0);\\n\\t\\t\\t\\t\\tfloat star = step(0.9975, fract(sin(dot(cell, vec3(12.9898, 78.233, 45.164))) * 43758.5453)) * smoothstep(0.02, 0.2, dir.y) * night * (1.0 - cloudIntensity);\\n\\t\\t\\t\\t\\tskyColor += vec3(star * 0.9);\\n\\n\\t\\t\\t\\t\\tgl_FragColor = vec4((skyColor * (1.0 - cloudIntensity) + cloudColor * cloudIntensity) * max(vec3(0.0), vec3(1.0) - sunColor) + sunColor, 1.0);\\n\\t\\t\\t\\t}\\n\\t\\t\\t\",\n            });\n          ((s.side = M.hsX),"],
  ["night tracks: (((0, R.gn)(this, gu, \"f\").material.uniforms.night.value = !", "              ((0, R.gn)(this, gu, \"f\").material.needsUpdate = !0));\n          const i = n.getSunPosition();\n          ((0, R.gn)(this, gu, \"f\").material.uniforms.sunPosition.value.copy(i.negate()),\n            (0, R.gn)(this, gu, \"f\").position.copy(t.position),\n            (0, R.gn)(this, gu, \"f\").updateMatrix());", "              ((0, R.gn)(this, gu, \"f\").material.needsUpdate = !0));\n          const i = n.getSunPosition();\n          (((0, R.gn)(this, gu, \"f\").material.uniforms.night.value = !0 === n.night ? 1 : 0),\n            (0, R.gn)(this, gu, \"f\").material.uniforms.sunPosition.value.copy(i.negate()),\n            (0, R.gn)(this, gu, \"f\").position.copy(t.position),\n            (0, R.gn)(this, gu, \"f\").updateMatrix());"],
  ["test from checkpoint: null != t.beCp && self.TM.tools?.cpCross?.(t.beCp);", "              (0, r.gn)(this, h, \"f\").addEventListener(\"message\", (e) => {\n                const t = e.data;\n                switch (t.messageType) {\n                  case o.VerifyResult: {", "              (0, r.gn)(this, h, \"f\").addEventListener(\"message\", (e) => {\n                const t = e.data;\n                null != t.beCp && self.TM.tools?.cpCross?.(t.beCp);\n                switch (t.messageType) {\n                  case o.VerifyResult: {"],
  ["test from checkpoint: beSpawn: null == s ? (e.beSpawn ?? null) : null,", "              carId: g,\n              carRecording: s?.serialize() ?? null,\n            };\n            return (\n              (0, r.gn)(this, h, \"f\").postMessage(m),\n              {\n                id: g,\n                carState: {\n                  frames: 0,\n                  speedKmh: 0,\n                  hasStarted: !1,\n                  finishFrames: null,\n                  nextCheckpointIndex: 0,\n                  hasCheckpointToRespawnAt: !1,\n                  position: { x: e.position.x, y: e.position.y, z: e.position.z },\n                  quaternion: { x: e.quaternion.x, y: e.quaternion.y, z: e.quaternion.z, w: e.quaternion.w },", "              carId: g,\n              carRecording: s?.serialize() ?? null,\n              beSpawn: null == s ? (e.beSpawn ?? null) : null,\n            },\n            sp = null == s ? e.beSpawn : null;\n            return (\n              (0, r.gn)(this, h, \"f\").postMessage(m),\n              {\n                id: g,\n                carState: {\n                  frames: sp?.frames ?? 0,\n                  speedKmh: 3.6 * (sp?.speed ?? 0),\n                  hasStarted: !1,\n                  finishFrames: null,\n                  nextCheckpointIndex: sp?.next ?? 0,\n                  hasCheckpointToRespawnAt: null != sp?.respawn,\n                  position: { x: e.position.x, y: e.position.y, z: e.position.z },\n                  quaternion: { x: e.quaternion.x, y: e.quaternion.y, z: e.quaternion.z, w: e.quaternion.w },"],
  ["test from checkpoint: break;", "            case \"session-best\":\n              (c.classList.add(\"session-best\"), (c.textContent = t.get(\"NEW SESSION BEST\")));\n          }\n          (0, R.gn)(this, Ye, \"f\").appendChild(c);\n          const h = document.createElement(\"div\");", "            case \"session-best\":\n              (c.classList.add(\"session-best\"), (c.textContent = t.get(\"NEW SESSION BEST\")));\n              break;\n            case \"from-checkpoint\":\n              (c.classList.add(\"session-best\"), c.classList.remove(\"hidden\"), (c.textContent = \"FROM A CHECKPOINT\"));\n          }\n          const fromCp = \"from-checkpoint\" == s;\n          (0, R.gn)(this, Ye, \"f\").appendChild(c);\n          const h = document.createElement(\"div\");"],
  ["test from checkpoint: ((g.className = \"hidden\"), fromCp || (c.classList.remove(\"hi", "            null == a)\n          )\n            (c.classList.remove(\"hidden\"),\n              (g.className = \"hidden\"),\n              (0, R.gn)(this, Je, \"m\", et).call(this, n));\n          else {\n            const e = r.difference(a);\n            ((m.textContent = Ve.A.formatTimeString(e, !0)),\n              e.isNegative()\n                ? (c.classList.remove(\"hidden\"),\n                  (g.className = \"difference\"),\n                  (0, R.gn)(this, Je, \"m\", et).call(this, n))\n                : (g.className = \"difference red\"));\n          }", "            null == a)\n          )\n            ((g.className = \"hidden\"), fromCp || (c.classList.remove(\"hidden\"), (0, R.gn)(this, Je, \"m\", et).call(this, n)));\n          else {\n            const e = r.difference(a);\n            ((m.textContent = Ve.A.formatTimeString(e, !0)),\n              e.isNegative()\n                ? ((g.className = \"difference\"), fromCp || (c.classList.remove(\"hidden\"), (0, R.gn)(this, Je, \"m\", et).call(this, n)))\n                : (g.className = \"difference red\"));\n          }"],
  ["test from checkpoint: // A Test from a checkpoint (tm_tools.js): this car, and eve", "          const i = (0, R.gn)(this, Qr, \"f\").getStartTransform();\n          if (null == i) throw new Error(\"Start transform is null\");\n          const r = (0, R.GG)(this, Ya, ((t = (0, R.gn)(this, Ya, \"f\")), ++t), \"f\");\n          let a;", "          const i = (0, R.gn)(this, Qr, \"f\").getStartTransform();\n          if (null == i) throw new Error(\"Start transform is null\");\n          // A Test from a checkpoint (tm_tools.js): this car, and every restart, starts there.\n          const sp = null == (0, R.gn)(this, Wa, \"f\") ? self.TM.tools?.spawn?.() : null;\n          null != sp && (i.position.set(...sp.pos), i.quaternion.set(...sp.quat), (i.beSpawn = sp));\n          const r = (0, R.GG)(this, Ya, ((t = (0, R.gn)(this, Ya, \"f\")), ++t), \"f\");\n          let a;"],
  ["test from checkpoint: (s.__beSpawned = null != sp),", "          return (\n            (s.notificationAudioEnabled = !0),\n            s.addResetCallback(() => {\n              (((0, R.gn)(this, Da, \"f\").reset = !1),", "          return (\n            (s.notificationAudioEnabled = !0),\n            (s.__beSpawned = null != sp),\n            (s.__beSpawnVehicle = sp?.fx?.cpVehicle ?? null),\n            s.addResetCallback(() => {\n              (((0, R.gn)(this, Da, \"f\").reset = !1),"],
  ["test from checkpoint: if (!e.__beSpawned && (null == (0, R.gn)(this, $a, \"f\") || t", "              let a;\n              const s = (0, R.gn)(this, $a, \"f\");\n              if (null == (0, R.gn)(this, $a, \"f\") || t.lessThan((0, R.gn)(this, $a, \"f\").time)) {\n                if (\n                  ((a = (async () => {", "              let a;\n              const s = (0, R.gn)(this, $a, \"f\");\n              if (!e.__beSpawned && (null == (0, R.gn)(this, $a, \"f\") || t.lessThan((0, R.gn)(this, $a, \"f\").time))) {\n                if (\n                  ((a = (async () => {"],
  ["test from checkpoint: (!e.__beSpawned &&", "              const o = (0, R.gn)(this, es, \"f\");\n              if (\n                ((null == (0, R.gn)(this, es, \"f\") || t.lessThan((0, R.gn)(this, es, \"f\").time)) &&\n                  (0, R.GG)(this, es, { time: t, recording: i }, \"f\"),\n                null != (0, R.gn)(this, Wa, \"f\"))", "              const o = (0, R.gn)(this, es, \"f\");\n              if (\n                (!e.__beSpawned &&\n                  (null == (0, R.gn)(this, es, \"f\") || t.lessThan((0, R.gn)(this, es, \"f\").time)) &&\n                  (0, R.GG)(this, es, { time: t, recording: i }, \"f\"),\n                null != (0, R.gn)(this, Wa, \"f\"))"],
  ["test from checkpoint: e.__beSpawned ? \"from-checkpoint\" : \"personal-best\",", "                    t,\n                    s?.time ?? null,\n                    \"personal-best\",\n                    l,\n                    a,", "                    t,\n                    s?.time ?? null,\n                    e.__beSpawned ? \"from-checkpoint\" : \"personal-best\",\n                    l,\n                    a,"],
  ["test from checkpoint v2: // A car held by Get ready (tm_tools.js) sends the same fram", "                (0, l.gn)(this, te, \"f\").hasStarted &&\n                null == n.finishFrames &&\n                (0, l.gn)(this, re, \"f\").recordFrame(n.frames, (0, l.gn)(this, te, \"f\").controls),\n              (0, l.gn)(this, te, \"f\").nextCheckpointIndex > n.nextCheckpointIndex)", "                (0, l.gn)(this, te, \"f\").hasStarted &&\n                null == n.finishFrames &&\n                // A car held by Get ready (tm_tools.js) sends the same frame again: recorded once.\n                (0, l.gn)(this, te, \"f\").frames > n.frames &&\n                (0, l.gn)(this, re, \"f\").recordFrame(n.frames, (0, l.gn)(this, te, \"f\").controls),\n              (0, l.gn)(this, te, \"f\").nextCheckpointIndex > n.nextCheckpointIndex)"],
  ["test from checkpoint v2: null != sp && (i.position.set(...sp.pos), i.quaternion.set(.", "          // A Test from a checkpoint (tm_tools.js): this car, and every restart, starts there.\n          const sp = null == (0, R.gn)(this, Wa, \"f\") ? self.TM.tools?.spawn?.() : null;\n          null != sp && (i.position.set(...sp.pos), i.quaternion.set(...sp.quat), (i.beSpawn = sp));\n          const r = (0, R.GG)(this, Ya, ((t = (0, R.gn)(this, Ya, \"f\")), ++t), \"f\");\n          let a;", "          // A Test from a checkpoint (tm_tools.js): this car, and every restart, starts there.\n          const sp = null == (0, R.gn)(this, Wa, \"f\") ? self.TM.tools?.spawn?.() : null;\n          null != sp && (i.position.set(...sp.pos), i.quaternion.set(...sp.quat), (i.beSpawn = sp), self.TM.tools.ready?.(sp.hold));\n          const r = (0, R.GG)(this, Ya, ((t = (0, R.gn)(this, Ya, \"f\")), ++t), \"f\");\n          let a;"],
  ["test from checkpoint v2: // A Test from a checkpoint starts at once: Get ready holds ", "            ) {\n              const e = (0, R.gn)(this, Da, \"f\").getControls();\n              ((e.up || e.down) &&\n                ((0, R.gn)(this, Fa, \"f\").hasStarted() || (0, R.gn)(this, Fa, \"f\").start()),\n                (0, R.gn)(this, Fa, \"f\").hasStarted() ||", "            ) {\n              const e = (0, R.gn)(this, Da, \"f\").getControls();\n              // A Test from a checkpoint starts at once: Get ready holds it (tm_tools.js).\n              ((e.up || e.down || (0, R.gn)(this, Fa, \"f\").__beSpawned) &&\n                ((0, R.gn)(this, Fa, \"f\").hasStarted() || (0, R.gn)(this, Fa, \"f\").start()),\n                (0, R.gn)(this, Fa, \"f\").hasStarted() ||"],
  // Night lights (tm_lights.js): the SceneWindow faces of scenery (lamp posts, windows, the lighthouse's lamp room) glow
  // as the track settings' time nears night, and light the blocks and the ground round them. The block and ground
  // materials get the lamps' loop before the renderer wraps them; a part's mesh keeps where its lamps are, the track's
  // meshes say where the parts stand, and each frame picks the lamps nearest the camera.
  ["night lights: block material", "const a = new M.G_z({ vertexColors: !0 });\n          e.addMaterial(a);", "const a = new M.G_z({ vertexColors: !0 });\n          self.NightLights?.patch(a);\n          e.addMaterial(a);"],
  ["night lights: ground material", "e.addMaterial((0, s.gn)(this, g, \"f\")),", "self.NightLights?.patch((0, s.gn)(this, g, \"f\")),\n              e.addMaterial((0, s.gn)(this, g, \"f\")),"],
  ["night lights: mountain material", "e.addMaterial((0, s.gn)(this, m, \"f\")));", "self.NightLights?.patch((0, s.gn)(this, m, \"f\")),\n              e.addMaterial((0, s.gn)(this, m, \"f\")));"],
  ["night lights: a part's lamps", "const q = nu.ec(n);", "const q = self.NightLights ? self.NightLights.geometry(nu.ec(n), e, t, rgb) : nu.ec(n);"],
  ["night lights: placed parts", "l.setMatrixAt(e, o[e].matrix);", "l.setMatrixAt(e, o[e].matrix);\n                self.NightLights?.mesh(l);"],
  // tm_zfight.js: parts whose faces share a plane stop flickering. A rank per placed part, drawn as a tiny depth shift.
  ["z-fighting: block material", "self.NightLights?.patch(a);\n          e.addMaterial(a);", "self.NightLights?.patch(a);\n          self.TM.zfight?.patch(a);\n          e.addMaterial(a);"],
  ["z-fighting: a part placed", "(0, v.gn)(this, l, \"f\").push(y);\n", "(0, v.gn)(this, l, \"f\").push(y);\n            self.TM.zfight?.put(this, y, (0, v.gn)(this, c, \"f\"));\n"],
  ["z-fighting: an empty track", "delete this.__beSpawns,\n", "delete this.__beSpawns,\n              self.TM.zfight?.clear(this),\n"],
  ["z-fighting: parts in one tile", "null == e ? (0, v.gn)(this, c, \"f\").set(s, [y]) : e.push(y);", "null == e ? (0, v.gn)(this, c, \"f\").set(s, [y]) : (self.TM.zfight?.meet(y, e), e.push(y));"],
  ["z-fighting: a part taken away", "(0, v.gn)(this, l, \"f\").splice(e, 1);\n", "(0, v.gn)(this, l, \"f\").splice(e, 1);\n            self.TM.zfight?.drop(t);\n"],
  ["z-fighting: a mesh's parts", "self.NightLights?.mesh(l);", "self.NightLights?.mesh(l);\n                self.TM.zfight?.mesh(l, o);"],
  ["z-fighting: ranks once the meshes are built", "((0, v.gn)(this, i, \"m\", m).call(this), (0, v.gn)(this, u, \"f\").clear());", "((0, v.gn)(this, i, \"m\", m).call(this), (0, v.gn)(this, u, \"f\").clear());\n            self.TM.zfight?.refresh(this);"],
  ["night lights: each frame", "const night = !0 === e.night;", "const night = !0 === e.night;\n            self.NightLights?.frame((0, i.gn)(this, M, \"f\"), e);"],
  // Checkpoint colours (tm_runtime.js cpSlots): checkpoint parts get a colour slot per banner colour, and the track's
  // meshes take the slot of the ground a coloured checkpoint has, its own or the environment's (cpSlot).
  ["checkpoint colours: part slots", "(this.colors = r),", "(this.colors = self.TM.cpSlots(r, null != s && 0 == s.type)),"],
  ["checkpoint colours: known colours", "if (o != x.A.Default && !p.colors.has(o)) throw", "if (o != x.A.Default && !self.TM.cpHas(p.colors, o)) throw"],
  ["checkpoint colours: track meshes", "(r == x.A.Default && (r = n), i.trackPartData == e && r == t && o.push(i));", "(r == x.A.Default && (r = n), i.trackPartData == e && self.TM.cpSlot(r, n) == t && o.push(i));"],
  [
    "checkpoint colours: edited colours",
    "                t = x.A.Desert;\n            }\n            for (let n = 0; n < (0, v.gn)(this, p, \"f\").length; ++n) {",
    "                t = x.A.Desert;\n            }\n            for (const n of (0, v.gn)(this, u, \"f\").values()) self.TM.cpTouched(n, t);\n            for (let n = 0; n < (0, v.gn)(this, p, \"f\").length; ++n) {",
  ],
  // Checkpoint numbers while driving (tm_hud.js TM.cpNums): what the labels need from the track scene, put up by the
  // race and the replay sessions after they load the track, taken down when the scene loads another track.
  [
    "checkpoint numbers: scene kit",
    "          __tmPlacedParts() {",
    `          __beCpKit() {
            return {
              scene: (0, v.gn)(this, r, "f").scene,
              THREE: { Mesh: b.eaF, MeshBasicMaterial: b.V9B, PlaneGeometry: b.bdM, Texture: b.gPd, Vector3: b.Pq0, Quaternion: b.PTz, Euler: b.O9p },
              quat: (e, t) => T.hT(e, t),
              partSize: C.partSize,
            };
          }
          __tmPlacedParts() {`,
  ],
  ["checkpoint numbers: new track", "          loadTrackData(e) {\n            return (\n              this.clear(),", "          loadTrackData(e) {\n            return (\n              self.TM.cpNums?.hide(this),\n              this.clear(),"],
  ["checkpoint numbers: race", "n.loadTrackData(v),\n            n.refreshMeshes(),", "n.loadTrackData(v),\n            n.refreshMeshes(),\n            self.TM.cpNums?.show(n),"],
  ["checkpoint numbers: replay", "t.loadTrackData(i),\n            t.refreshMeshes(),", "t.loadTrackData(i),\n            t.refreshMeshes(),\n            self.TM.cpNums?.show(t),"],
  // A key press a script made doesn't mean there is a keyboard: a controller's keys leave the touch buttons up.
  ["touch: script keys", "            window.addEventListener(\"keydown\", () => {\n              if ((0, R.gn)(this, dg, \"f\")) {", "            window.addEventListener(\"keydown\", (e) => {\n              if (e.isTrusted && (0, R.gn)(this, dg, \"f\")) {"],
  // tm_touch.js sets the smallest scale the editor gets on a phone, where the usual one is too small to press.
  // A Test driven with a controller or a steering wheel (nsws_gamepad.js, nsws_wheel.js), with the player's key bindings.
  ["controller: drive a Test", "            Gt.set(this, void 0),\n            Ft.set(this, void 0),\n            Ot.set(this, []),\n            window.addEventListener(\n              \"keydown\",", "            Gt.set(this, void 0),\n            Ft.set(this, void 0),\n            Ot.set(this, []),\n            (window.__nswsKeyBindings = { settings: () => e }),\n            window.__nswsGamepad?.controls(this),\n            window.addEventListener(\n              \"keydown\","],
  ["controller: Test over", "          (window.removeEventListener(\"keydown\", (0, R.gn)(this, Gt, \"f\")),\n            window.removeEventListener(\"keyup\", (0, R.gn)(this, Ft, \"f\")));", "          (window.__nswsGamepad?.controlsGone(this),\n            window.removeEventListener(\"keydown\", (0, R.gn)(this, Gt, \"f\")),\n            window.removeEventListener(\"keyup\", (0, R.gn)(this, Ft, \"f\")));"],
  // The steering wheel's angle, sent to NSWS with a finished Test (nsws_bridge.js), whose recordings have a place for it.
  ["wheel: record its angle", "                (0, l.gn)(this, re, \"f\").recordFrame(n.frames, (0, l.gn)(this, te, \"f\").controls),\n", "                (0, l.gn)(this, re, \"f\").recordFrame(n.frames, (0, l.gn)(this, te, \"f\").controls),\n                null == n.finishFrames &&\n                (0, l.gn)(this, te, \"f\").hasStarted &&\n                (0, l.gn)(this, te, \"f\").frames > n.frames &&\n                (0, l.gn)(this, ie, \"f\") &&\n                window.__nswsGamepad?.recordWheel((0, l.gn)(this, re, \"f\"), n.frames),\n"],
  ["wheel: angles in a recording", "          recordFrame(e, t) {\n            if (e > r.maxFrames)", "          recordWheel(e, deg, full, steering) {\n            const w = (this.nswsWheel ??= { raw: [], used: !1, full });\n            steering && (w.used = !0);\n            (!w.raw.length || e >= w.raw.at(-1)[0] + 20) && w.raw.push([e, Math.round(deg)]);\n          }\n          recordFrame(e, t) {\n            if (e > r.maxFrames)"],
  ["touch: smallest scale", "          return Math.max(0.01, Math.min(1, Math.min(window.innerWidth, 1.4375 * window.innerHeight) / 1150));", "          return Math.max(self.__beUiFloor || 0.01, Math.min(1, Math.min(window.innerWidth, 1.4375 * window.innerHeight) / 1150));"],
  // tm_gps.js: a track's GPS clips go with it (editor track, TrackData, track code) and play in a race.
  ['GPS: cleared with the track', '              delete this.__beSpawns,\n', '              delete this.__beSpawns,\n              delete this.__beGps,\n'],
  ['GPS: editor track to TrackData', 'return (self.TM.setSpawns(e, this.__beSpawns), e);', 'return (self.TM.setSpawns(e, this.__beSpawns), self.TM.gps.set(e, this.__beGps), e);'],
  ['GPS: TrackData to editor track', '              self.TM.setSpawns(this, e.__beSpawns),\n', '              self.TM.setSpawns(this, e.__beSpawns),\n              self.TM.gps.set(this, e.__beGps),\n'],
  ['GPS: written behind a save string', 'return (r.push(n, !0), (this.hasExtendedParts() ? self.TM.SAVE_PREFIX : "") + g.l(r.result));', 'return (r.push(n, !0), (this.hasExtendedParts() ? self.TM.SAVE_PREFIX : "") + g.l(self.TM.gps.append(r.result, this)));'],
  ['GPS: written behind a track code', 'return (f.push(c, !0), (this.hasExtendedParts() ? self.TM.EXPORT_PREFIX : "PolyTrack2") + g.l(f.result));', 'return (f.push(c, !0), (this.hasExtendedParts() ? self.TM.EXPORT_PREFIX : "PolyTrack2") + g.l(self.TM.gps.append(f.result, this)));'],
  ['GPS: read from a save string', '          static fromSaveString(e) {\n            const tm = self.TM.fromSave(e, tmCtx());', '          static fromSaveString(e) {\n            return self.TM.gps.attach(M.__beFromSave(e), e, g.D);\n          }\n          static __beFromSave(e) {\n            const tm = self.TM.fromSave(e, tmCtx());'],
  ['GPS: read from a track code', '          static fromExportString(e) {\n            const t = e.replace(/\\s+/g, ""),\n              tm = ', '          static fromExportString(e) {\n            const t = M.__beFromExport(e);\n            return (t && self.TM.gps.attach(t.trackData, e, g.D), t);\n          }\n          static __beFromExport(e) {\n            const t = e.replace(/\\s+/g, ""),\n              tm = '],
  ['GPS: packs recordings', '        const tmCtx = () => ({', '        self.TM.gps.use(u.Ay);\n        const tmCtx = () => ({'],
  ['GPS: sees every car state', '            self.TM.hud.state(this, e);\n', '            self.TM.hud.state(this, e);\n            self.TM.gps.state(this, e);\n'],
  [
    'GPS: each frame of a race',
    '            self.TM.hud.focus((0, R.gn)(this, Fa, "f")),\n',
    `            self.TM.hud.focus((0, R.gn)(this, Fa, "f")),
            self.TM.gps.frame({
              car: (0, R.gn)(this, Fa, "f"),
              view: (0, R.gn)(this, Zr, "f"),
              data: (0, R.gn)(this, ga, "f"),
              dt: n,
              paused: !t,
              make: () =>
                new U.A(
                  null,
                  (0, R.gn)(this, Qr, "f").getStartTransform(),
                  null,
                  null,
                  (0, R.gn)(this, Zr, "f"),
                  (0, R.gn)(this, $r, "f"),
                  (0, R.gn)(this, Jr, "f"),
                  (0, R.gn)(this, Qr, "f"),
                  (0, R.gn)(this, ga, "f"),
                  (0, R.gn)(this, na, "f"),
                  null,
                ),
            }),
`,
  ],
  // Before the restart looks which of the car's cameras is on.
  ['GPS: a restart goes back first', '        (ps = function () {\n', '        (ps = function () {\n          self.TM.gps.stop();\n'],
  ['GPS: ends with the race', '            (0, R.gn)(this, Da, "f").dispose(),\n            (0, R.gn)(this, Fa, "f").dispose());', '            (0, R.gn)(this, Da, "f").dispose(),\n            self.TM.gps.close(),\n            (0, R.gn)(this, Fa, "f").dispose());'],
]);

apply('112.bundle.js', [
  // 45 degree turns. R and the rotate button step by 45 degrees while the step button says so; a pasted selection
  // keeps to whole quarter turns, because its parts sit on the tile grid.
  [
    '45 degree rotate key',
    '((0, i.GG)(this, ln, ((0, i.gn)(this, ln, "f") + 1) % 4, "f"),\n                          ((0, i.gn)(this, Ge, "f").rotation',
    '((0, i.GG)(this, ln, self.TM.nextTurn((0, i.gn)(this, ln, "f"), !!self.__beRot45 && null == (0, i.gn)(this, Wn, "f")), "f"),\n                          ((0, i.gn)(this, Ge, "f").rotation',
  ],
  [
    '45 degree rotate button',
    '((0, i.GG)(this, ln, ((0, i.gn)(this, ln, "f") + 1) % 4, "f"),\n                    ((0, i.gn)(this, Ge, "f").rotation',
    '((0, i.GG)(this, ln, self.TM.nextTurn((0, i.gn)(this, ln, "f"), !!self.__beRot45 && null == (0, i.gn)(this, Wn, "f")), "f"),\n                    ((0, i.gn)(this, Ge, "f").rotation',
  ],
  [
    '45 degree paste',
    `const { rotation: a, rotationAxis: r } = P.Dr(
                s.rotation,
                s.rotationAxis,
                (0, i.gn)(this, ln, "f"),
                (0, i.gn)(this, cn, "f"),
              ),
              h = P.yV(
                s.offset.x,
                s.offset.y,
                s.offset.z,
                (0, i.gn)(this, ln, "f"),`,
    `const { rotation: a, rotationAxis: r } = self.TM.turnPart(
                P.Dr,
                s.rotation,
                s.rotationAxis,
                Math.floor((0, i.gn)(this, ln, "f")),
                (0, i.gn)(this, cn, "f"),
              ),
              h = P.yV(
                s.offset.x,
                s.offset.y,
                s.offset.z,
                Math.floor((0, i.gn)(this, ln, "f")),`,
  ],
  [
    '45 degree paste ghost',
    'const t = P.hT((0, i.gn)(this, ln, "f"), (0, i.gn)(this, cn, "f")),\n                e = new w.Pq0(',
    'const t = P.hT(\n                  null != (0, i.gn)(this, Wn, "f") ? Math.floor((0, i.gn)(this, ln, "f")) : (0, i.gn)(this, ln, "f"),\n                  (0, i.gn)(this, cn, "f"),\n                ),\n                e = new w.Pq0(',
  ],
  [
    '45 degree step button',
    '(0, i.gn)(this, mt, "f").appendChild(u),',
    `(() => {
              const row = document.createElement("div"),
                step = document.createElement("button"),
                label = document.createElement("span");
              ((row.className = "be-turn"),
                (step.className = "rotate be-step"),
                (step.title = "Rotation step"),
                (self.__beRot45 = !1),
                (label.innerHTML = '90°<small>step</small>'),
                step.appendChild(label),
                step.addEventListener("click", () => {
                  (e.playUIClick(),
                    (self.__beRot45 = !self.__beRot45),
                    (label.innerHTML = (self.__beRot45 ? "45°" : "90°") + "<small>step</small>"),
                    step.classList.toggle("selected", self.__beRot45));
                }),
                row.appendChild(u),
                row.appendChild(step),
                (0, i.gn)(this, mt, "f").appendChild(row));
            })(),`,
  ],
  [
    '45 degree step button style',
    '.editor-side-toolbar-ui button.rotate > span {',
    '.editor-side-toolbar-ui > .be-turn { display: flex; flex-direction: row; } .editor-side-toolbar-ui button.be-step { width: 50px; } .editor-side-toolbar-ui.touch button.be-step { width: 60px; } .editor-side-toolbar-ui button.be-step.selected { background-color: rgba(37, 54, 105, 0.75); } .editor-side-toolbar-ui button.be-step > span { flex-direction: column; line-height: 1.1; } .editor-side-toolbar-ui button.be-step small { font-size: 11px; opacity: 0.8; } .editor-side-toolbar-ui button.rotate > span {',
  ],
  // Track settings: Clear all and restart, asking whether to save the current track first.
  ["track settings: clear argument", "        constructor(t, e, n, s, o, a, r, h) {\n          (zt.set(this, void 0), Nt.set(this, void 0), St.set(this, null), Tt.set(this, void 0));", "        constructor(t, e, n, s, o, a, r, h, clear = null) {\n          (zt.set(this, void 0), Nt.set(this, void 0), St.set(this, null), Tt.set(this, void 0));"],
  ["track settings: clear button", "              L.appendChild((0, i.gn)(this, St, \"f\"))),\n            window.addEventListener(", "              L.appendChild((0, i.gn)(this, St, \"f\"))),\n            null != clear &&\n              (() => {\n                // Clear all and restart: a new, unnamed track, after asking whether to save this one first.\n                const row = document.createElement(\"div\");\n                ((row.className = \"button-wrapper\"), d.appendChild(row));\n                const button = (parent, icon, text, onClick, disabled = !1) => {\n                  const b = document.createElement(\"button\");\n                  ((b.className = \"button\"),\n                    (b.disabled = disabled),\n                    (b.innerHTML = '<img class=\"button-icon\" src=\"images/' + icon + '\"> '),\n                    b.append(document.createTextNode(text)),\n                    b.addEventListener(\"click\", () => {\n                      (t.playUIClick(), onClick());\n                    }),\n                    parent.appendChild(b));\n                };\n                button(row, \"delete.svg\", \"Clear all and restart\", () => {\n                  const name = m.value.trim(),\n                    shown = [f, L, row];\n                  for (const el of shown) el.style.display = \"none\";\n                  const ask = document.createElement(\"section\");\n                  ((ask.className = \"content\"), d.appendChild(ask));\n                  const box = document.createElement(\"div\");\n                  ((box.className = \"setting\"), ask.appendChild(box));\n                  const title = document.createElement(\"label\");\n                  ((title.className = \"title\"),\n                    (title.textContent = \"Do you want to save the current track before everything is cleared?\"),\n                    box.appendChild(title));\n                  if (name.length == 0) {\n                    const hint = document.createElement(\"p\");\n                    ((hint.textContent = \"Give it a track name first to save it.\"),\n                      (hint.style.cssText = \"margin: 10px 0 0; font-size: 24px; color: var(--text-color); opacity: 0.6\"),\n                      box.appendChild(hint));\n                  }\n                  const buttons = document.createElement(\"div\");\n                  ((buttons.className = \"button-wrapper\"), d.appendChild(buttons));\n                  // Every button after the first floats right, so Save ends up rightmost.\n                  (button(buttons, \"cancel.svg\", e.get(\"Cancel\"), () => {\n                    (ask.remove(), buttons.remove());\n                    for (const el of shown) el.style.display = \"\";\n                  }),\n                    button(buttons, \"save.svg\", e.get(\"Save\"), () => clear(name, s), name.length == 0),\n                    button(buttons, \"delete.svg\", \"Don't save\", () => clear(null, s)));\n                });\n              })(),\n            window.addEventListener("],
  ["track settings: clear in the editor", "                    (t, e) => {\n                      ((0, i.gn)(this, Kt, \"m\", Bn).call(this, t),\n                        (0, i.gn)(this, Kt, \"m\", _n).call(this, e),\n                        (0, i.gn)(this, ye, \"f\")?.dispose(),\n                        (0, i.GG)(this, ye, null, \"f\"),\n                        ((0, i.gn)(this, re, \"f\").className = \"editor-ui\"));\n                    },\n                    null,\n                  ),", "                    (t, e) => {\n                      ((0, i.gn)(this, Kt, \"m\", Bn).call(this, t),\n                        (0, i.gn)(this, Kt, \"m\", _n).call(this, e),\n                        (0, i.gn)(this, ye, \"f\")?.dispose(),\n                        (0, i.GG)(this, ye, null, \"f\"),\n                        ((0, i.gn)(this, re, \"f\").className = \"editor-ui\"));\n                    },\n                    null,\n                    (name, env) => {\n                      const before = (0, i.gn)(this, un, \"f\");\n                      ((0, i.gn)(this, ye, \"f\")?.dispose(),\n                        (0, i.GG)(this, ye, null, \"f\"),\n                        ((0, i.gn)(this, re, \"f\").className = \"editor-ui\"));\n                      if (null == name) return void self.__beStartEditor();\n                      ((0, i.gn)(this, Kt, \"m\", Bn).call(this, name), (0, i.gn)(this, Kt, \"m\", _n).call(this, env));\n                      const save = () => {\n                        (0, i.gn)(this, $t, \"f\").saveCustomTrack(\n                          { name, author: (0, i.gn)(this, mn, \"f\"), lastModified: (0, i.gn)(this, vn, \"f\") },\n                          (0, i.gn)(this, jt, \"f\").getTrackData(),\n                        )\n                          ? ((0, i.gn)(this, te, \"f\").tryActivatePersistentStorage(), self.__beStartEditor())\n                          : (0, i.gn)(this, Kt, \"m\", Yn).call(this, (0, i.gn)(this, Vt, \"f\").get(\"Failed to save!\"), !1);\n                      };\n                      name !== before && (0, i.gn)(this, $t, \"f\").checkCustomTrackNameExists(name)\n                        ? (((0, i.gn)(this, re, \"f\").inert = !0),\n                          (0, i.gn)(this, ne, \"f\").showConfirm(\n                            (0, i.gn)(this, Vt, \"f\").get('Are you sure you want to overwrite \"{0}\"?', [name]),\n                            (0, i.gn)(this, Vt, \"f\").get(\"Cancel\"),\n                            (0, i.gn)(this, Vt, \"f\").get(\"Confirm\"),\n                            () => {\n                              (0, i.gn)(this, re, \"f\").inert = !1;\n                            },\n                            () => {\n                              (((0, i.gn)(this, re, \"f\").inert = !1), save());\n                            },\n                          ))\n                        : save();\n                    },\n                  ),"],
  // tm_tools.js: the driving line and test runs panel, and unsaved-work recovery.
  [
    'editor tools open with the editor and follow each test',
    `h.setCamera((0, i.gn)(this, bi, "f").camera),
            (0, i.gn)(this, bi, "f").setTestCallback(() => {
              (0, i.gn)(this, bi, "f").disable();
              const t = (0, i.gn)(this, bi, "f").getTrackMetadata();
              v(t, (0, i.gn)(this, pi, "f").getTrackData(), () => {
                ((0, i.gn)(this, bi, "f").enable(), h.setCamera((0, i.gn)(this, bi, "f").camera));
              });
            }));`,
    `h.setCamera((0, i.gn)(this, bi, "f").camera),
            self.TM.tools.open(h, w, () => (0, i.gn)(this, bi, "f")?.camera, (t, e, n) => (0, i.gn)(this, bi, "f")?.beLook(t, e, n)),
            (0, i.gn)(this, bi, "f").setTestCallback(() => {
              (0, i.gn)(this, bi, "f").disable();
              self.TM.tools.testStart((0, i.gn)(this, pi, "f"));
              const t = (0, i.gn)(this, bi, "f").getTrackMetadata();
              v(t, (0, i.gn)(this, pi, "f").getTrackData(), () => {
                ((0, i.gn)(this, bi, "f").enable(), h.setCamera((0, i.gn)(this, bi, "f").camera), self.TM.tools.testEnd());
              });
            }));`,
  ],
  // tm_tools.js moves the camera to a point (the end of a test run) without changing the editing height.
  [
    'editor camera look',
    '        resetView(t, e, n) {',
    `        beLook(t, e, n) {
          const s = new w.Pq0(t, e, n),
            o = (0, i.gn)(this, qe, "f").position.clone().sub((0, i.gn)(this, De, "f").target);
          ((0, i.gn)(this, qe, "f").position.copy(s).add(o), (0, i.gn)(this, De, "f").target.copy(s), (0, i.gn)(this, De, "f").update());
        }
        resetView(t, e, n) {`,
  ],
  ['editor tools close with the editor', 'dispose() {\n          ((0, i.gn)(this, bi, "f").dispose(), (0, i.gn)(this, pi, "f").clear());', 'dispose() {\n          (self.TM.tools.close(), (0, i.gn)(this, bi, "f").dispose(), (0, i.gn)(this, pi, "f").clear());'],
  // nsws_bridge.js opens saved tracks straight into the editor.
  ['exit goes back to NSWS when embedded', '        (Un = function (t) {\n          const e = () => {', '        (Un = function (t) {\n          if (self.__beExitHook?.()) return;\n          const e = () => {'],
  ['editor test hook and current track', '            x.addEventListener("click", () => {\n              ((0, i.gn)(this, Ft, "f").playUIClick(), (0, i.gn)(this, Kt, "m", Hn).call(this));\n            }),\n            k.appendChild(x));', '            x.addEventListener("click", () => {\n              ((0, i.gn)(this, Ft, "f").playUIClick(), self.__beTestHook?.() || (0, i.gn)(this, Kt, "m", Hn).call(this));\n            }),\n            k.appendChild(x),\n            (self.__beEditorCurrent = () => {\n              const t = (0, i.gn)(this, un, "f"),\n                e = { name: t ?? "Unnamed Track", author: (0, i.gn)(this, mn, "f"), lastModified: (0, i.gn)(this, vn, "f") },\n                // NSWS asks for the open track every few seconds and compressing a big one takes tens of ms (a stutter while\n                // editing or driving a Test), so the code is made again only when the track or its details changed.\n                key = (0, i.gn)(this, jt, "f").__beSig() + "|" + e.name + "|" + (e.author ?? "") + "|" + (e.lastModified?.getTime() ?? ""),\n                c = self.__beCurrentCode;\n              return (\n                c?.key !== key && (self.__beCurrentCode = { key, code: (0, i.gn)(this, jt, "f").getTrackData().toExportString(e) }),\n                { name: t, author: e.author, code: self.__beCurrentCode.code }\n              );\n            }));'],
  ['editor track loader', '                "cancel",\n                !0,\n                () => {\n                  (((0, i.gn)(this, re, "f").className = "editor-ui"), (0, i.gn)(this, we, "f").hide());\n                },\n                (t, e, n) => {', '                "cancel",\n                !0,\n                () => {\n                  (((0, i.gn)(this, re, "f").className = "editor-ui"), (0, i.gn)(this, we, "f").hide());\n                },\n                (self.__beEditorOpen = (t, e, n) => {'],
  ['editor track loader end', '                      .finally(() => {\n                        ((0, i.gn)(this, be, "f")?.dispose(), (0, i.GG)(this, be, null, "f"));\n                      }));\n                },\n              ),\n              "f",', '                      .finally(() => {\n                        ((0, i.gn)(this, be, "f")?.dispose(), (0, i.GG)(this, be, null, "f"));\n                      }));\n                }),\n              ),\n              "f",'],
  // nsws_bridge.js autosave: saves the open track under its name when it has unsaved changes.
  ['autosave hook', '            (0, i.GG)(this, vn, new Date(), "f"),\n            (0, i.GG)(this, Ye, !1, "f"));', '            (0, i.GG)(this, vn, new Date(), "f"),\n            (0, i.GG)(this, Ye, !1, "f"),\n            (self.__beEditorDirty = () => !(0, i.gn)(this, Ye, "f")),\n            (self.__beAutosave = () => {\n              if ((0, i.gn)(this, Ye, "f")) return { saved: !1, reason: "clean" };\n              const n = (0, i.gn)(this, un, "f");\n              if (null == n) return { saved: !1, reason: "unnamed" };\n              const ok = (0, i.gn)(this, $t, "f").saveCustomTrack(\n                { name: n, author: (0, i.gn)(this, mn, "f"), lastModified: (0, i.gn)(this, vn, "f") },\n                (0, i.gn)(this, jt, "f").getTrackData(),\n              );\n              return (ok && ((0, i.GG)(this, Ye, !0, "f"), (self.__beOwnName = n)), { saved: !!ok, name: n, reason: ok ? null : "failed" });\n            }));'],
  ['autosave hook cleared', '        dispose() {\n          ((0, i.GG)(this, ae, !1, "f"),', '        dispose() {\n          ((self.__beAutosave = self.__beEditorOpen = self.__beEditorDirty = self.__beEditorCurrent = self.__beOwnName = null),\n            (0, i.GG)(this, ae, !1, "f"),'],
  // Save asks before overwriting another saved track, not the one that is open (__beOwnName: the name it was loaded from or last saved under).
  ['save knows its own track: loaded', '                          (0, i.gn)(this, Kt, "m", In).call(this, t),\n                          (0, i.GG)(this, Ye, !0, "f"));', '                          (0, i.gn)(this, Kt, "m", In).call(this, t),\n                          (self.__beOwnName = t?.name ?? null),\n                          (0, i.GG)(this, Ye, !0, "f"));'],
  ['save knows its own track: saved', '                  (0, i.gn)(this, $t, "f").saveCustomTrack(e, n)\n                    ? ((0, i.gn)(this, te, "f").tryActivatePersistentStorage(),', '                  (0, i.gn)(this, $t, "f").saveCustomTrack(e, n)\n                    ? ((self.__beOwnName = t),\n                      (0, i.gn)(this, te, "f").tryActivatePersistentStorage(),'],
  ['save asks only for another track', '                (0, i.gn)(this, $t, "f").checkCustomTrackNameExists(e)\n                  ? (((0, i.gn)(this, re, "f").inert = !0),', '                (0, i.gn)(this, $t, "f").checkCustomTrackNameExists(e) && self.__beOwnName !== e\n                  ? (((0, i.gn)(this, re, "f").inert = !0),'],
  // Every stock block goes under one Road category (1) and its browser, like the four surfaces. So does the road kit
  // (the kits' shapes as stock road): the stock list comes first, so the browser is the stock one by then.
  [
    'stock blocks share the Road category',
    `const n = t[e];
            let s = (0, i.gn)(this, zn, "f").find((t) => t.category == n.configuration.category)?.partPanel;`,
    `const n = t[e],
              tm = n.configuration.tm ?? self.TM.ui.stockPart(n.configuration),
              cat = n.configuration.tm && "RoadKit" != ${FAMILIES}[n.configuration.tm.f] ? n.configuration.category : 1;
            let s = (0, i.gn)(this, zn, "f").find((t) => t.category == cat)?.partPanel;`,
  ],
  ['Road category icon', 'getCategoryMesh(\n                  n.configuration.category,', 'getCategoryMesh(\n                  cat,'],
  ['Road category button', 'Qn).call(this, n.configuration.category),', 'Qn).call(this, cat),'],
  ['Road category entry', '(0, i.gn)(this, zn, "f").push({\n                  category: n.configuration.category,', '(0, i.gn)(this, zn, "f").push({\n                  category: cat,'],
  ['Road category part', '              isStart: null != n.configuration.startOffset,\n              category: n.configuration.category,', '              isStart: null != n.configuration.startOffset,\n              category: cat,'],
  [
    'thumbnail renderer',
    `(Vn = function () {
          const t = (0, i.gn)(this, Jt, "f").getAllParts();`,
    `(Vn = function () {
          const t = (0, i.gn)(this, Jt, "f").getAllParts();
          self.TM.ui.setThumbnailRenderer((t, e) => {
            let n;
            switch ((0, i.gn)(this, jt, "f").environment) {
              case Dt.A.Summer:
                n = at.A.Summer;
                break;
              case Dt.A.Winter:
                n = at.A.Winter;
                break;
              case Dt.A.Desert:
                n = at.A.Desert;
            }
            const s = (0, i.gn)(this, Jt, "f").getPart(t).colors.get(n);
            ((e.className = "loading"),
              Rt(s).then((t) => {
                ((e.src = t), (e.className = ""));
              }));
          });
          // tm_menu.js picks blocks itself: the random dice and the rock grass toggle.
          self.TM.ui.setEditor({
            select: (t) => {
              const e = (0, i.gn)(this, Gn, "f").findIndex((e) => e.id === t);
              e >= 0 && (0, i.gn)(this, Kt, "m", $n).call(this, e);
            },
            click: () => (0, i.gn)(this, Ft, "f").playUIClick(),
          });`,
  ],
  [
    'new parts go in the browser panel',
    `              s.appendChild(o));
            const a = document.createElement("img");
            ((a.className = "loading"), o.appendChild(a));`,
    `              0);
            const a = document.createElement("img");
            ((a.className = "loading"), o.appendChild(a));
            self.TM.ui.add(s, o, a, tm);`,
  ],
  [
    'Road sits at the top of the category list, right under erase, then the surfaces and water',
    `}),
                (0, i.gn)(this, ue, "f").appendChild(e));
              const o = document.createElement("img");`,
    `}),
                n.configuration.tm
                  ? (0, i.gn)(this, ue, "f").insertBefore(e, (0, i.gn)(this, ue, "f").children[n.configuration.tm.f + 2] ?? null)
                  : (0, i.gn)(this, ue, "f").appendChild(e),
                self.TM.ui.labelCategory(e, cat));
              const o = document.createElement("img");`,
  ],
  [
    'label on the erase button',
    `((O.src = "images/erase.svg"),
            D.appendChild(O),`,
    `((O.src = "images/erase.svg"),
            D.appendChild(O),
            self.TM.ui.labelCategory(D, -1),`,
  ],
  [
    'the ghost of a new block shows its real colours, tinted by the valid / blocked colour',
    `} else if (((e = t.trackPartData.colors.get(at.A.Summer)?.clone()), null == e))
              throw new Error("Track part mesh has not loaded yet");
            ((e.material = (0, i.gn)(this, je, "f")),`,
    `} else if (((e = t.trackPartData.colors.get(at.A.Summer)?.clone()), null == e))
              throw new Error("Track part mesh has not loaded yet");
            const beLook = t.trackPartData?.configuration.tm || t.cpRows; // the stock checkpoints too: their ground and banner
            if (beLook) {
              // Show the colour that will actually be placed: the picked colour, or this environment's default.
              let n = (0, i.gn)(this, Kt, "m", Zn).call(this);
              if (n == at.A.Default)
                switch ((0, i.gn)(this, jt, "f").environment) {
                  case Dt.A.Summer:
                    n = at.A.Summer;
                    break;
                  case Dt.A.Winter:
                    n = at.A.Winter;
                    break;
                  case Dt.A.Desert:
                    n = at.A.Desert;
                }
              const s = t.trackPartData.colors.get(n);
              null != s && (e = s.clone());
            }
            ((e.material = beLook ? self.TM.ui.ghostMaterial(w, (0, i.gn)(this, je, "f")) : (0, i.gn)(this, je, "f")),`,
  ],
  ['no eager thumbnails', 'if (n.category == t && null != n.id && !n.image.hasAttribute("src")) {', 'if (n.category == t && null != n.id && !n.image.hasAttribute("src") && !n.button.__tm) {'],
  [
    'environment change',
    `for (const e of (0, i.gn)(this, Gn, "f"))
            if (null != e.id)
              if (e.category == (0, i.gn)(this, Nn, "f")) {`,
    `for (const e of (0, i.gn)(this, Gn, "f"))
            if (null != e.id && !self.TM.ui.skipEager(e))
              if (e.category == (0, i.gn)(this, Nn, "f")) {`,
  ],
  [
    'environment change refresh',
    `} else (e.image.removeAttribute("src"), (e.image.className = "loading"));
        }),`,
    `} else (e.image.removeAttribute("src"), (e.image.className = "loading"));
          self.TM.ui.refresh();
        }),`,
  ],
  [
    'selection follows into the browser',
    `const e = (0, i.gn)(this, Gn, "f")[t];
            e.isCheckpoint ? (0, i.gn)(this, ve, "f").show() : (0, i.gn)(this, ve, "f").hide();`,
    `const e = (0, i.gn)(this, Gn, "f")[t];
            self.TM.ui.onSelect(e.button.__tm?.part);
            e.isCheckpoint ? (0, i.gn)(this, ve, "f").show() : (0, i.gn)(this, ve, "f").hide();`,
  ],
  [
    'recent blocks',
    `(e.isStart && (r = (0, i.gn)(this, jt, "f").getNextStartOrder()),
                    (0, i.gn)(this, jt, "f").setPart(
                      t.x,`,
    `(e.isStart && (r = (0, i.gn)(this, jt, "f").getNextStartOrder()),
                    self.TM.ui.onPlaced(e.id),
                    (0, i.gn)(this, jt, "f").setPart(
                      t.x,`,
  ],
  // Thumbnails share one scene: a finish box's frame shell (tm_water.js) stayed in it and was drawn round the next ~30
  // thumbnails (ice blocks, sloped edges, slopes after Ice gates). Take it out after each thumbnail; a finish box puts it back.
  ['thumbnail drops the finish frame', '                Ut.remove(t),\n                e(Bt.domElement.toDataURL()));', '                Ut.remove(t),\n                Ut.getObjectByName("be-finish-frame")?.removeFromParent(),\n                e(Bt.domElement.toDataURL()));'],
  // A track loaded from Official/Community or an import that shares a custom track's name is not that track: Save asks.
  ['own name only for the same track', '                          (self.__beOwnName = t?.name ?? null),', '                          (self.__beOwnName = (() => {\n                            try {\n                              const c = null != t?.name ? (0, i.gn)(this, $t, "f").loadCustomTrack(t.name) : null;\n                              return null != c && c.trackData.getId() === e.getId() ? t.name : null;\n                            } catch {\n                              return null;\n                            }\n                          })()),'],
  // Save without a name goes through Track settings: ask there too before overwriting another saved track.
  ['unnamed save asks before overwriting', '                          (0, i.GG)(this, ye, null, "f"),\n                          t(e),\n                          ((0, i.gn)(this, re, "f").className = "editor-ui"));', '                          (0, i.GG)(this, ye, null, "f"),\n                          ((0, i.gn)(this, re, "f").className = "editor-ui"),\n                          (0, i.gn)(this, $t, "f").checkCustomTrackNameExists(e) && self.__beOwnName !== e\n                            ? (((0, i.gn)(this, re, "f").inert = !0),\n                              (0, i.gn)(this, ne, "f").showConfirm(\n                                (0, i.gn)(this, Vt, "f").get(\'Are you sure you want to overwrite "{0}"?\', [e]),\n                                (0, i.gn)(this, Vt, "f").get("Cancel"),\n                                (0, i.gn)(this, Vt, "f").get("Confirm"),\n                                () => {\n                                  (0, i.gn)(this, re, "f").inert = !1;\n                                },\n                                () => {\n                                  (t(e), ((0, i.gn)(this, re, "f").inert = !1));\n                                },\n                              ))\n                            : t(e));'],
  // NSWS library mode (nsws_bridge.js): which My Tracks entry is open, so Save writes to that entry. Set once the track has
  // loaded (a failed load keeps the track that was open); dispose clears it ("open track forgotten").
  ['open track known', '                          (self.__beOwnName = (() => {\n                            try {', '                          self.__beOpened?.(t),\n                          self.TM.tools.loaded(),\n                          (self.__beOwnName = (() => {\n                            try {'],
  // Clear all's save-first prompt: compare with the track that is open, not the name field (renamed into another track).
  ['clear all asks for another track', '                      name !== before && (0, i.gn)(this, $t, "f").checkCustomTrackNameExists(name)', '                      name !== self.__beOwnName && (0, i.gn)(this, $t, "f").checkCustomTrackNameExists(name)'],
  // tm_assets.js (public assets): the copy tool's box selection picks an asset's blocks, an asset from the library goes
  // to the paste tool like a copied selection, and a paste of it tells the library the asset was used.
  [
    'asset library: editor hooks',
    '            N.appendChild(T),\n            (0, i.GG)(this, de, document.createElement("button"), "f"),',
    `            N.appendChild(T),
            (self.__beAssetEditor = {
              select: () => {
                ((0, i.GG)(this, An, !0, "f"),
                  (0, i.GG)(this, Mn, !1, "f"),
                  (0, i.GG)(this, En, null, "f"),
                  (0, i.GG)(this, Wn, null, "f"),
                  (0, i.gn)(this, Kt, "m", $n).call(this, null));
              },
              selecting: () => (0, i.gn)(this, An, "f") || (0, i.gn)(this, Mn, "f"),
              cancel: () => {
                ((0, i.GG)(this, An, !1, "f"), (0, i.GG)(this, Mn, !1, "f"), (0, i.GG)(this, En, null, "f"));
              },
              part: (id) => {
                try {
                  return (0, i.gn)(this, Jt, "f").getPart(id) ?? null;
                } catch {
                  return null;
                }
              },
              paste: (parts, tag) => {
                const b = [];
                for (const t of parts)
                  (0, i.gn)(this, Jt, "f")
                    .getPart(t.id)
                    .configuration.tiles.rotated(t.rotation, t.rotationAxis)
                    .forEach((e, n, s) => {
                      b.push([e + t.offset.x, n + t.offset.y, s + t.offset.z]);
                    });
                const c = { parts, tiles: new ct.A(b), tag };
                return (
                  (0, i.GG)(this, Cn, c, "f"),
                  ((0, i.gn)(this, de, "f").disabled = !1),
                  (0, i.gn)(this, Kt, "m", Dn).call(this),
                  c
                );
              },
              clipboard: () => (0, i.gn)(this, Wn, "f"),
            }),
            (0, i.GG)(this, de, document.createElement("button"), "f"),`,
  ],
  ['asset library: empty selection', '          if (0 == h.length) return;', '          if (0 == h.length) return void (self.__beAssetPicking && self.__beAssetPicked(null));'],
  [
    'asset library: selection picked',
    '          const k = new ct.A(b);\n          ((0, i.GG)(this, Cn, { parts: w, tiles: k }, "f"),',
    '          const k = new ct.A(b);\n          if (self.__beAssetPicking) return void self.__beAssetPicked({ parts: w, tiles: k });\n          ((0, i.GG)(this, Cn, { parts: w, tiles: k }, "f"),',
  ],
  [
    'asset library: asset placed',
    '            (e.length > 0 || n.length > 0) &&\n              ((0, i.gn)(this, wn, "f").push({ removed: e, added: n }),',
    '            n.length > 0 && self.__beAssetPlaced?.((0, i.gn)(this, Wn, "f")),\n            (e.length > 0 || n.length > 0) &&\n              ((0, i.gn)(this, wn, "f").push({ removed: e, added: n }),',
  ],
  // nsws_cup.js (Cuppa Build Off): the editor parts the finish guard uses, and its lock. While locked (the last seconds of
  // building with no finish yet) picking any part gives a finish, and nothing else can be placed or pasted.
  [
    'cup guard: editor hooks',
    '            (self.__beAssetEditor = {',
    `            (self.__beCupEditor = {
              scene: () => (0, i.gn)(this, jt, "f"),
              types: () => (0, i.gn)(this, Jt, "f"),
              choose: (id) => {
                const g = (0, i.gn)(this, Gn, "f"),
                  n = g.findIndex((e) => e.id === id);
                return (
                  n >= 0 &&
                  ((0, i.gn)(this, Kt, "m", Qn).call(this, g[n].category), (0, i.gn)(this, Kt, "m", $n).call(this, n), !0)
                );
              },
              commit: (removed, added) => {
                ((removed.length > 0 || added.length > 0) &&
                  ((0, i.gn)(this, wn, "f").push({ removed, added }),
                  ((0, i.gn)(this, bn, "f").length = 0),
                  ((0, i.gn)(this, ge, "f").disabled = 0 == (0, i.gn)(this, wn, "f").length),
                  ((0, i.gn)(this, fe, "f").disabled = 0 == (0, i.gn)(this, bn, "f").length)),
                  (0, i.gn)(this, Kt, "m", ii).call(this));
              },
            }),
            (self.__beAssetEditor = {`,
  ],
  ['cup guard: hooks cleared', '((self.__beAutosave = self.__beEditorOpen = ', '((self.__beCupEditor = self.__beAutosave = self.__beEditorOpen = '],
  ['open track forgotten', '((self.__beCupEditor = self.__beAutosave = ', '((self.__beOpenKey = self.__beCupEditor = self.__beAutosave = '],
  ['cup guard: part pick', '        ($n = function (t) {\n', '        ($n = function (t) {\n          self.__beCupLock && (t = self.__beCupLock.pick(t, (0, i.gn)(this, Gn, "f")));\n'],
  ['cup guard: category pick', '        (Qn = function (t) {\n', '        (Qn = function (t) {\n          self.__beCupLock && (t = self.__beCupLock.category(t, (0, i.gn)(this, Gn, "f")));\n'],
  ['cup guard: no paste', '        (Dn = function () {\n          null != (0, i.gn)(this, Cn, "f") &&', '        (Dn = function () {\n          !self.__beCupLock?.active() &&\n          null != (0, i.gn)(this, Cn, "f") &&'],
  ['cup guard: no paste placed', '          if (null == (0, i.gn)(this, Wn, "f") || null == (0, i.gn)(this, rn, "f")) return;', '          if (null == (0, i.gn)(this, Wn, "f") || null == (0, i.gn)(this, rn, "f") || self.__beCupLock?.active()) return;'],
  // Also the random dice (tm_menu.js sameKind): a new block is picked after each one placed, so a held mouse does not
  // place the next pick on the same tile again.
  [
    'cup guard: only a finish is placed',
    `                else if (
                  null == (0, i.gn)(this, fn, "f") ||
                  (0, i.gn)(this, fn, "f").x != t.x ||
                  (0, i.gn)(this, fn, "f").y != t.y ||
                  (0, i.gn)(this, fn, "f").z != t.z ||
                  (0, i.gn)(this, fn, "f").id != e.id ||
                  (0, i.gn)(this, fn, "f").rotation != (0, i.gn)(this, ln, "f") ||
                  (0, i.gn)(this, fn, "f").rotationAxis != (0, i.gn)(this, cn, "f")
                ) {`,
    `                else if (
                  !self.__beCupLock?.refuse(e.id) &&
                  (null == (0, i.gn)(this, fn, "f") ||
                    (0, i.gn)(this, fn, "f").x != t.x ||
                    (0, i.gn)(this, fn, "f").y != t.y ||
                    (0, i.gn)(this, fn, "f").z != t.z ||
                    ((0, i.gn)(this, fn, "f").id != e.id && !self.TM.ui.sameKind((0, i.gn)(this, fn, "f").id, e.id)) ||
                    (0, i.gn)(this, fn, "f").rotation != (0, i.gn)(this, ln, "f") ||
                    (0, i.gn)(this, fn, "f").rotationAxis != (0, i.gn)(this, cn, "f"))
                ) {`,
  ],
  // nsws_watch.js (Cuppa Build Off, watching another builder): the scene redrawn after its parts change, without the
  // undo history or the unsaved mark (what ii does after an edit, less those), and the undo lists copied and put back.
  [
    'cup watch: editor hooks',
    "            (self.__beCupEditor = {\n              scene: () => (0, i.gn)(this, jt, \"f\"),\n",
    "            (self.__beCupEditor = {\n              scene: () => (0, i.gn)(this, jt, \"f\"),\n              refresh: () => {\n                ((0, i.gn)(this, jt, \"f\").refreshMeshes(),\n                  (0, i.gn)(this, kn, \"f\")?.refresh((0, i.gn)(this, jt, \"f\")),\n                  (0, i.gn)(this, ve, \"f\").setFromExistingCheckpoints((0, i.gn)(this, jt, \"f\")),\n                  (0, i.GG)(this, Ln, null, \"f\"));\n              },\n              history: (h) => {\n                if (!h) return [(0, i.gn)(this, wn, \"f\").slice(), (0, i.gn)(this, bn, \"f\").slice()];\n                const u = (0, i.gn)(this, wn, \"f\"),\n                  r = (0, i.gn)(this, bn, \"f\");\n                ((u.length = 0),\n                  u.push(...h[0]),\n                  (r.length = 0),\n                  r.push(...h[1]),\n                  ((0, i.gn)(this, ge, \"f\").disabled = 0 == u.length),\n                  ((0, i.gn)(this, fe, \"f\").disabled = 0 == r.length));\n              },\n",
  ],
  // nsws_watch.js follows the other builder's camera: [position, look-at] read and set.
  [
    'cup watch: camera',
    "        beLook(t, e, n) {\n",
    "        beView(v) {\n          const c = (0, i.gn)(this, qe, \"f\"),\n            o = (0, i.gn)(this, De, \"f\");\n          return (\n            v && (c.position.set(v[0], v[1], v[2]), o.target.set(v[3], v[4], v[5]), o.update()),\n            [c.position.x, c.position.y, c.position.z, o.target.x, o.target.y, o.target.z]\n          );\n        }\n        beLook(t, e, n) {\n",
  ],
  [
    'cup watch: camera hook',
    "self.TM.tools.open(h, w, () => (0, i.gn)(this, bi, \"f\")?.camera, (t, e, n) => (0, i.gn)(this, bi, \"f\")?.beLook(t, e, n)),",
    "self.TM.tools.open(h, w, () => (0, i.gn)(this, bi, \"f\")?.camera, (t, e, n) => (0, i.gn)(this, bi, \"f\")?.beLook(t, e, n)),\n            (self.__beCupView = (v) => (0, i.gn)(this, bi, \"f\")?.beView(v)),",
  ],
  // nsws_watch.js shows the watched builder's part in hand (the preview before it is placed) at their tile.
  ['cup watch: hand', "        beLook(t, e, n) {\n", "        // The part in this builder's hand: [id, x, y, z, rotation, axis, colour], or null (nothing held, eraser, off the grid).\n        // Given one (or null), the editor shows the watched builder's hand at their tile instead of its own cursor; false\n        // ends that and gives this player's own pick back.\n        beHand(h) {\n          if (void 0 === h) {\n            const t = (0, i.gn)(this, rn, \"f\"),\n              n = (0, i.gn)(this, xn, \"f\"),\n              e = null != n ? (0, i.gn)(this, Gn, \"f\")[n] : null;\n            return null != t && null != e && null != e.id && (0, i.gn)(this, Xe, \"f\").visible\n              ? [e.id, t.x, t.y, t.z, (0, i.gn)(this, ln, \"f\"), (0, i.gn)(this, cn, \"f\"), (0, i.gn)(this, Kt, \"m\", Zn).call(this)]\n              : null;\n          }\n          const pick = (t, cat, r, a, c) => {\n            ((0, i.GG)(this, yn, c, \"f\"), null != cat && (0, i.gn)(this, Kt, \"m\", Qn).call(this, cat), (0, i.gn)(this, Kt, \"m\", $n).call(this, t), (0, i.GG)(this, ln, r, \"f\"), ((0, i.gn)(this, Ge, \"f\").rotation = r), (0, i.GG)(this, cn, a, \"f\"), ((0, i.gn)(this, Ge, \"f\").rotationAxis = a));\n          };\n          if (!1 === h) {\n            if (void 0 === this.__beHand) return null;\n            const o = this.__beHandOwn;\n            return ((this.__beHand = void 0), (this.__beHandOwn = null), o && pick(o.t, o.cat, o.r, o.a, o.c), null);\n          }\n          void 0 === this.__beHand && (this.__beHandOwn = { t: (0, i.gn)(this, xn, \"f\"), cat: (0, i.gn)(this, Nn, \"f\"), r: (0, i.gn)(this, ln, \"f\"), a: (0, i.gn)(this, cn, \"f\"), c: (0, i.gn)(this, yn, \"f\") });\n          if (!Array.isArray(h)) return ((this.__beHand = null), null);\n          const g = (0, i.gn)(this, Gn, \"f\"),\n            n = g.findIndex((e) => e.id === h[0]);\n          if (n < 0) return ((this.__beHand = null), null);\n          (0, i.gn)(this, xn, \"f\") !== n || (0, i.gn)(this, yn, \"f\") !== h[6] ? pick(n, g[n].category, h[4], h[5], h[6]) : ((0, i.GG)(this, ln, h[4], \"f\"), ((0, i.gn)(this, Ge, \"f\").rotation = h[4]), (0, i.GG)(this, cn, h[5], \"f\"), ((0, i.gn)(this, Ge, \"f\").rotationAxis = h[5]));\n          return ((this.__beHand = { x: h[1], y: h[2], z: h[3] }), h);\n        }\n        beLook(t, e, n) {\n"],
  ['cup watch: hand at their tile', "(0, i.GG)(this, rn, (0, i.gn)(this, Kt, \"m\", oi).call(this), \"f\"),", "(0, i.GG)(this, rn, void 0 !== this.__beHand ? this.__beHand : (0, i.gn)(this, Kt, \"m\", oi).call(this), \"f\"),"],
  ['cup watch: hand hook', "            (self.__beCupView = (v) => (0, i.gn)(this, bi, \"f\")?.beView(v)),", "            (self.__beCupView = (v) => (0, i.gn)(this, bi, \"f\")?.beView(v)),\n            (self.__beCupHand = (h) => (0, i.gn)(this, bi, \"f\")?.beHand(h)),"],
  // The fine grid: the grid button goes large, small, fine (half steps for our blocks that are not gates, tm_runtime.js fineOk), then large again.
  ["fine grid: grid button", "          let d = !0;\n          const g = document.createElement(\"button\"),\n            f = document.createElement(\"img\");\n          ((f.src = \"images/grid_large.svg\"),\n            g.appendChild(f),\n            g.addEventListener(\"click\", () => {\n              (e.playUIClick(),\n                (d = !d),\n                (f.src = d ? \"images/grid_large.svg\" : \"images/grid_small.svg\"),\n                o(d));\n            }),", "          let d = !0;\n          const g = document.createElement(\"button\"),\n            f = document.createElement(\"img\");\n          ((f.src = \"images/grid_large.svg\"),\n            (self.__beGridFine = !1),\n            g.appendChild(f),\n            g.addEventListener(\"click\", () => {\n              (e.playUIClick(),\n                d ? ((d = !1), (self.__beGridFine = !1)) : self.__beGridFine ? ((d = !0), (self.__beGridFine = !1)) : (self.__beGridFine = !0),\n                (f.src = d ? \"images/grid_large.svg\" : self.__beGridFine ? \"images/grid_fine.svg\" : \"images/grid_small.svg\"),\n                o(d));\n            }),"],
  ["fine grid: back to whole heights", "                (t) => {\n                  ((0, i.GG)(this, dn, t, \"f\"),\n                    (0, i.GG)(this, An, !1, \"f\"),\n                    (0, i.GG)(this, Mn, !1, \"f\"),\n                    (0, i.GG)(this, En, null, \"f\"));\n                },", "                (t) => {\n                  ((0, i.GG)(this, dn, t, \"f\"),\n                    (0, i.GG)(this, An, !1, \"f\"),\n                    (0, i.GG)(this, Mn, !1, \"f\"),\n                    (0, i.GG)(this, En, null, \"f\"),\n                    self.__beGridFine || (0, i.GG)(this, Kt, Math.floor((0, i.gn)(this, Kt, \"a\", ti)), \"a\", ei));\n                },"],
  ["fine grid: editing height in half steps", "        (ti = function () {\n          return Math.floor((0, i.gn)(this, Ze, \"f\").position.y / 5);\n        }),", "        (ti = function () {\n          return Math.round((0, i.gn)(this, Ze, \"f\").position.y / 2.5) / 2;\n        }),"],
  ["fine grid: height key down", "f.checkKeyBinding(t, st.A.EditorMoveDown) &&\n                          ((0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - 1), \"a\", ei),", "f.checkKeyBinding(t, st.A.EditorMoveDown) &&\n                          ((0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - (self.__beGridFine ? 0.5 : 1)), \"a\", ei),"],
  ["fine grid: height key up", "f.checkKeyBinding(t, st.A.EditorMoveUp) &&\n                          ((0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + 1, \"a\", ei),", "f.checkKeyBinding(t, st.A.EditorMoveUp) &&\n                          ((0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + (self.__beGridFine ? 0.5 : 1), \"a\", ei),"],
  ["fine grid: height wheel", "(t.deltaY > 0\n                      ? (0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + 1, \"a\", ei)\n                      : t.deltaY < 0 &&\n                        (0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - 1), \"a\", ei));", "(t.deltaY > 0\n                      ? (0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + (self.__beGridFine ? 0.5 : 1), \"a\", ei)\n                      : t.deltaY < 0 &&\n                        (0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - (self.__beGridFine ? 0.5 : 1)), \"a\", ei));"],
  ["fine grid: height button up", "((0, i.gn)(this, Ft, \"f\").playUIClick(),\n                    (0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + 1, \"a\", ei));", "((0, i.gn)(this, Ft, \"f\").playUIClick(),\n                    (0, i.GG)(this, Kt, (0, i.gn)(this, Kt, \"a\", ti) + (self.__beGridFine ? 0.5 : 1), \"a\", ei));"],
  ["fine grid: height button down", "((0, i.gn)(this, Ft, \"f\").playUIClick(),\n                    (0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - 1), \"a\", ei));", "((0, i.gn)(this, Ft, \"f\").playUIClick(),\n                    (0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) - (self.__beGridFine ? 0.5 : 1)), \"a\", ei));"],
  // The fine grid: the cursor moves in half steps for a part that may sit on them, in the editing height too. The cut and
  // copy corners move in half steps (not while Auto deco picks an area: its grids are whole tiles), and so does a paste
  // whose parts may all sit on them (worked out once per copied selection).
  ["fine grid: cursor knows the part", "        (oi = function () {\n          let t;", "        (oi = function () {\n          let t;\n          const beW = (0, i.gn)(this, Wn, \"f\"),\n            beF =\n              !!self.__beGridFine &&\n              ((0, i.gn)(this, Mn, \"f\") || (0, i.gn)(this, An, \"f\")\n                ? !self.__beAreaPicking\n                : null != beW\n                  ? (beW.__beFine ??= beW.parts.every((p) => self.TM.fineOk(p.id)))\n                  : self.TM.fineOk((0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")]?.id));"],
  ["fine grid: cursor in half steps", "                  ? new w.Pq0(\n                      Math.round(n.point.x / W.A.partSize),\n                      Math.floor((0, i.gn)(this, Ze, \"f\").position.y / W.A.partSize),\n                      Math.round(n.point.z / W.A.partSize),\n                    )", "                  ? beF\n                    ? new w.Pq0(\n                        n.point.x / W.A.partSize,\n                        (0, i.gn)(this, Ze, \"f\").position.y / W.A.partSize,\n                        n.point.z / W.A.partSize,\n                      )\n                    : new w.Pq0(\n                        Math.round(n.point.x / W.A.partSize),\n                        Math.floor((0, i.gn)(this, Ze, \"f\").position.y / W.A.partSize),\n                        Math.round(n.point.z / W.A.partSize),\n                      )"],
  ["fine grid: snap x", "            ((e = (0, i.gn)(this, dn, \"f\") ? 4 : 1),\n              (n =\n                (0, i.gn)(this, Mn, \"f\") ||\n                (0, i.gn)(this, An, \"f\") ||\n                ((0, i.gn)(this, cn, \"f\") != ht.A.XPositive && (0, i.gn)(this, cn, \"f\") != ht.A.XNegative)\n                  ? Math.round(t.x / e) * e\n                  : Math.round(t.x)));\n            const s = Math.round(t.y) + (0, i.gn)(this, hn, \"f\");", "            ((e = (0, i.gn)(this, dn, \"f\") ? 4 : beF ? 0.5 : 1),\n              (n =\n                (0, i.gn)(this, Mn, \"f\") ||\n                (0, i.gn)(this, An, \"f\") ||\n                ((0, i.gn)(this, cn, \"f\") != ht.A.XPositive && (0, i.gn)(this, cn, \"f\") != ht.A.XNegative)\n                  ? Math.round(t.x / e) * e\n                  : beF\n                    ? Math.round(2 * t.x) / 2\n                    : Math.round(t.x)));\n            const s = (beF ? Math.round(2 * t.y) / 2 : Math.round(t.y)) + (0, i.gn)(this, hn, \"f\");"],
  ["fine grid: snap z", "                  ? Math.round(t.z / e) * e\n                  : Math.round(t.z)),", "                  ? Math.round(t.z / e) * e\n                  : beF\n                    ? Math.round(2 * t.z) / 2\n                    : Math.round(t.z)),"],
  // The fine grid: a part on half steps is in the way of whatever is in the whole cells its tiles overlap.
  ["fine grid: parts in the way", "            e.rotated((0, i.gn)(this, ln, \"f\"), (0, i.gn)(this, cn, \"f\")).forEach((e, s, o) => {\n              const a = t.x + e,\n                r = t.y + s,\n                h = t.z + o,\n                l = (0, i.gn)(this, jt, \"f\").getPartsAt(a, r, h);\n              l.length > 0 && n.push({ x: a, y: r, z: h, parts: l });\n            }),", "            e.rotated((0, i.gn)(this, ln, \"f\"), (0, i.gn)(this, cn, \"f\")).forEach((e, s, o) => {\n              for (const [a, r, h] of self.TM.tileCells(t.x + e, t.y + s, t.z + o)) {\n                const l = (0, i.gn)(this, jt, \"f\").getPartsAt(a, r, h);\n                l.length > 0 && n.push({ x: a, y: r, z: h, parts: l });\n              }\n            }),"],
  ["fine grid: any part in the way", "          return e.rotated((0, i.gn)(this, ln, \"f\"), (0, i.gn)(this, cn, \"f\")).some((e, n, s) => {\n            const o = t.x + e,\n              a = t.y + n,\n              r = t.z + s;\n            return (0, i.gn)(this, jt, \"f\").getPartsAt(o, a, r).length > 0;\n          });", "          return e.rotated((0, i.gn)(this, ln, \"f\"), (0, i.gn)(this, cn, \"f\")).some((e, n, s) =>\n            self.TM.tileCells(t.x + e, t.y + n, t.z + s).some(([o, a, r]) => (0, i.gn)(this, jt, \"f\").getPartsAt(o, a, r).length > 0),\n          );"],
  // The fine grid: a pasted selection with parts on half steps replaces what is in the whole cells they overlap.
  ["fine grid: paste replaces whole cells", "              .forEach((n, s, o) => {\n                const a = t.x + n,\n                  r = t.y + s,\n                  h = t.z + o,\n                  l = (0, i.gn)(this, jt, \"f\").deletePartsAt(a, r, h);\n                for (const t of l)\n                  e.push({\n                    id: t.id,\n                    x: t.x,\n                    y: t.y,\n                    z: t.z,\n                    rotation: t.rotation,\n                    rotationAxis: t.rotationAxis,\n                    color: t.color,\n                    checkpointOrder: t.checkpointOrder,\n                    startOrder: t.startOrder,\n                  });\n              });", "              .forEach((n, s, o) => {\n                for (const [a, r, h] of self.TM.tileCells(t.x + n, t.y + s, t.z + o)) {\n                  const l = (0, i.gn)(this, jt, \"f\").deletePartsAt(a, r, h);\n                  for (const t of l)\n                    e.push({\n                      id: t.id,\n                      x: t.x,\n                      y: t.y,\n                      z: t.z,\n                      rotation: t.rotation,\n                      rotationAxis: t.rotationAxis,\n                      color: t.color,\n                      checkpointOrder: t.checkpointOrder,\n                      startOrder: t.startOrder,\n                    });\n                }\n              });"],
  // The fine grid: the blue cells on the part being placed are half steps too, and redraw when the grid button changes.
  ["fine grid: ghost rebuild starts whole","        (Jn = function () {\n","        (Jn = function () {\n          this.__beFineGhost = !1;\n"],
  ["fine grid: ghost cells in half steps","            const n = new w.ZLX((0, i.gn)(this, $e, \"f\"), (0, i.gn)(this, Qe, \"f\"), t.tiles.length);\n            (t.tiles.forEach((t, e, i, s) => {\n              const o = new w.kn4().makeTranslation(t * W.A.partSize, e * W.A.partSize, i * W.A.partSize);\n              n.setMatrixAt(s, o);\n            }),","            const beF = (this.__beFineGhost = !!self.__beGridFine && self.TM.fineOk(t.id)),\n              n = new w.ZLX((0, i.gn)(this, $e, \"f\"), (0, i.gn)(this, Qe, \"f\"), t.tiles.length * (beF ? 8 : 1));\n            (t.tiles.forEach((t, e, i, s) => {\n              if (!beF) {\n                const o = new w.kn4().makeTranslation(t * W.A.partSize, e * W.A.partSize, i * W.A.partSize);\n                n.setMatrixAt(s, o);\n              } else\n                for (let q = 0; q < 8; q++) {\n                  const o = new w.kn4()\n                    .makeScale(0.5, 0.5, 0.5)\n                    .setPosition((t + (1 & q) / 2) * W.A.partSize, (e + ((q >> 1) & 1) / 2) * W.A.partSize, (i + (q >> 2) / 2) * W.A.partSize);\n                  n.setMatrixAt(8 * s + q, o);\n                }\n            }),"],
  ["fine grid: ghost follows the grid button","              (0, i.gn)(this, Kt, \"m\", Tn).call(this),\n              (0, i.GG)(this, rn, void 0 !== this.__beHand","              (0, i.gn)(this, Kt, \"m\", Tn).call(this),\n              !!this.__beFineGhost != (!!self.__beGridFine && null == (0, i.gn)(this, Wn, \"f\") && self.TM.fineOk((0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")]?.id)) &&\n                (0, i.gn)(this, Kt, \"m\", Jn).call(this),\n              (0, i.GG)(this, rn, void 0 !== this.__beHand"],
  // Lock cursor (nsws_cursor_lock.js): a locked mouse turns the camera and builds at the middle of the screen.
  ["cursor lock: build at the middle of the screen", "              (null != (0, i.gn)(this, sn, \"f\")\n                ? ((0, i.gn)(this, Ve, \"f\").setFromCamera(\n                    (0, i.gn)(this, sn, \"f\"),", "              // With the cursor locked the pointer is the middle of the screen.\n              (self.__beCursorLock?.locked() || null != (0, i.gn)(this, sn, \"f\")\n                ? ((0, i.gn)(this, Ve, \"f\").setFromCamera(\n                    self.__beCursorLock?.locked() ? new w.I9Y(0, 0) : (0, i.gn)(this, sn, \"f\"),"],
  ["cursor lock: camera still during a test", "        disable() {\n          ((0, i.GG)(this, ae, !1, \"f\"),", "        disable() {\n          ((0, i.GG)(this, ae, !1, \"f\"),\n            // update() stops during a test, and a locked cursor would keep turning this camera.\n            ((0, i.gn)(this, De, \"f\").enabled = !1),"],
  // tm_autodeco.js (decorating an area): the copy tool's two corners pick the area's box instead of copying what is in
  // it (an empty box counts too), and the picked area stays drawn in the editor as a see-through box.
  [
    'auto deco: area picked',
    '            (0, i.gn)(this, dn, "f") && ((t -= 2), (n -= 2), (s += 1), (a += 1)));\n          const h = (0, i.gn)(this, jt, "f").getPartsWithin(t, e, n, s, o, a);',
    '            (0, i.gn)(this, dn, "f") && ((t -= 2), (n -= 2), (s += 1), (a += 1)));\n          if (self.__beAreaPicking) return void self.__beAreaPicked?.({ x0: t, y0: e, z0: n, x1: s, y1: o, z1: a });\n          const h = (0, i.gn)(this, jt, "f").getPartsWithin(t, e, n, s, o, a);',
  ],
  [
    'auto deco: area box',
    '            (self.__beAssetEditor = {',
    `            (self.__beAreaBox = (b) => {
              const sc = (0, i.gn)(this, Zt, "f").scene;
              let m = self.__beAreaMesh;
              if (m && (!b || m.parent !== sc)) {
                m.parent?.remove(m);
                for (const o of [m, ...m.children]) (o.geometry.dispose(), o.material.dispose());
                m = self.__beAreaMesh = null;
              }
              if (!b) return;
              if (!m) {
                m = self.__beAreaMesh = new w.eaF(
                  new w.iNn(1, 1, 1),
                  new w.V9B({ color: 0x7dffa8, transparent: !0, opacity: 0.14, depthWrite: !1 }),
                );
                m.add(new w.eaF(new w.iNn(1, 1, 1), new w.V9B({ color: 0x7dffa8, wireframe: !0 })));
                m.renderOrder = 4;
                sc.add(m);
              }
              (m.position.set(((b.x0 + b.x1 + 1) / 2) * W.A.partSize, ((b.y0 + b.y1 + 1) / 2) * W.A.partSize, ((b.z0 + b.z1 + 1) / 2) * W.A.partSize),
                m.scale.set((b.x1 - b.x0 + 1) * W.A.partSize, (b.y1 - b.y0 + 1) * W.A.partSize, (b.z1 - b.z0 + 1) * W.A.partSize));
            }),
            (self.__beAssetEditor = {`,
  ],
  ["sun direction is the time of day: helpers","            k.appendChild(A));\n          const M = document.createElement(\"div\");\n          ((M.className = \"setting\"), f.appendChild(M));","            k.appendChild(A));\n          // The sun direction is the time of day (drawing only, players race the same track and board): the sun goes round\n          // once a day, 12:00 at the default 56 degrees and later as the angle goes up. 19:00 to 05:00 is a night track.\n          const todHour = (deg) => (((12 + (deg - 56) / 15) % 24) + 24) % 24,\n            todNight = (deg) => {\n              const h = todHour(deg);\n              return h >= 19 || h < 5;\n            },\n            todText = (sun) => {\n              const deg = sun.toDegrees(),\n                h = todHour(deg),\n                m = Math.round(60 * h) % 1440,\n                night = !0 === sun.night,\n                part =\n                  night != todNight(deg)\n                    ? night\n                      ? \"Night\"\n                      : \"Day\"\n                    : night\n                      ? \"Night\"\n                      : h < 7\n                        ? \"Sunrise\"\n                        : h < 11\n                          ? \"Morning\"\n                          : h < 13\n                            ? \"Noon\"\n                            : h < 17\n                              ? \"Afternoon\"\n                              : \"Sunset\";\n              return \"Time of day: \" + String(Math.floor(m / 60)).padStart(2, \"0\") + \":\" + String(m % 60).padStart(2, \"0\") + \" (\" + part + \")\";\n            };\n          const M = document.createElement(\"div\");\n          ((M.className = \"setting\"), f.appendChild(M));"],
  ["sun direction is the time of day: slider","            P.addEventListener(\"input\", () => {\n              ((o.sunDirection = qt.A.fromDegrees(parseInt(P.value, 10))),\n                (C.textContent = P.value),\n                W ??\n                  (W = setTimeout(() => {\n                    (o.refreshMeshes(), (W = null));\n                  }, 100)));\n            }),\n            M.appendChild(P));","            P.addEventListener(\"input\", () => {\n              const sun = qt.A.fromDegrees(parseInt(P.value, 10));\n              (todNight(sun.toDegrees()) && (sun.night = !0),\n                (o.sunDirection = sun),\n                (C.textContent = P.value),\n                (tod.textContent = todText(sun)),\n                W ??\n                  (W = setTimeout(() => {\n                    (o.refreshMeshes(), (W = null));\n                  }, 100)));\n            }),\n            M.appendChild(P));\n          const tod = document.createElement(\"div\");\n          ((tod.textContent = todText(o.sunDirection)),\n            (tod.style.cssText = \"margin: 6px 0 0; font-size: 24px; color: var(--text-color); opacity: 0.6\"),\n            M.appendChild(tod));"],
  ["test from checkpoint: k.appendChild(x));", "              ((0, i.gn)(this, Ft, \"f\").playUIClick(), self.__beTestHook?.() || (0, i.gn)(this, Kt, \"m\", Hn).call(this));\n            }),\n            k.appendChild(x),\n            (self.__beEditorCurrent = () => {\n              const t = (0, i.gn)(this, un, \"f\"),", "              ((0, i.gn)(this, Ft, \"f\").playUIClick(), self.__beTestHook?.() || (0, i.gn)(this, Kt, \"m\", Hn).call(this));\n            }),\n            k.appendChild(x));\n          // Test from checkpoint (tm_tools.js): click a checkpoint and the Test starts there, Trackmania respawn style.\n          const xc = document.createElement(\"button\");\n          ((xc.className = \"button\"),\n            (xc.innerHTML = '<img class=\"button-icon\" src=\"images/test.svg\"> '),\n            xc.append(\"From checkpoint\"),\n            (xc.title = \"Test from a checkpoint, with the speed and time you had going through it in your last Test\"),\n            xc.addEventListener(\"click\", () => {\n              if (((0, i.gn)(this, Ft, \"f\").playUIClick(), self.TM.tools.picking())) return;\n              if (null == (0, i.gn)(this, jt, \"f\").getStartTransform()) return (0, i.gn)(this, Kt, \"m\", Hn).call(this);\n              \"none\" == self.TM.tools.pickCheckpoint((0, i.gn)(this, jt, \"f\"), () => (0, i.gn)(this, Kt, \"m\", Hn).call(this)) &&\n                (0, i.gn)(this, Kt, \"m\", Yn).call(this, \"This track has no checkpoints\", !1);\n            }),\n            k.appendChild(xc),\n            (self.__beEditorCurrent = () => {\n              const t = (0, i.gn)(this, un, \"f\"),"],
  // tm_select.js, the Select tool: click a placed block to select it, click the same spot again for the next block
  // overlapping there. The editor gives it an empty hand (no part, eraser, paste or copy box), the category column for
  // its button, and what it needs to edit the selected block through the usual undo list (commit).
  [
    'select tool: editor side',
    `              types: () => (0, i.gn)(this, Jt, "f"),
              choose: (id) => {`,
    `              select: {
                root: () => (0, i.gn)(this, re, "f"),
                panel: () => (0, i.gn)(this, ue, "f"),
                idle: () =>
                  null == (0, i.gn)(this, xn, "f") &&
                  null == (0, i.gn)(this, Wn, "f") &&
                  !(0, i.gn)(this, An, "f") &&
                  !(0, i.gn)(this, Mn, "f"),
                hold: () => {
                  ((0, i.GG)(this, An, !1, "f"),
                    (0, i.GG)(this, Mn, !1, "f"),
                    (0, i.GG)(this, En, null, "f"),
                    (0, i.GG)(this, Wn, null, "f"),
                    (0, i.gn)(this, Kt, "m", $n).call(this, null),
                    (0, i.GG)(this, Nn, void 0, "f"));
                  for (const e of (0, i.gn)(this, zn, "f")) (e.button.classList.remove("selected"), e.partPanel.classList.add("hidden"));
                },
                ok: () => (0, i.gn)(this, Kt, "m", ci).call(this),
                key: (t, k) => f.checkKeyBinding(t, st.A[k]),
                label: (id) => (0, i.gn)(this, Gn, "f").find((e) => e.id === id)?.button.__tm?.label ?? null,
                take: (p) => {
                  const a = (0, i.gn)(this, Gn, "f").findIndex((e) => null != e.id && e.id == p.id);
                  return (
                    a >= 0 &&
                    ((0, i.GG)(this, ln, p.rotation, "f"),
                    ((0, i.gn)(this, Ge, "f").rotation = p.rotation),
                    (0, i.GG)(this, cn, p.rotationAxis, "f"),
                    ((0, i.gn)(this, Ge, "f").rotationAxis = p.rotationAxis),
                    (0, i.GG)(this, yn, p.color, "f"),
                    (0, i.gn)(this, Kt, "m", Qn).call(this, (0, i.gn)(this, Gn, "f")[a].category),
                    (0, i.gn)(this, Kt, "m", $n).call(this, a),
                    !0)
                  );
                },
                thumb: (id, c, front) =>
                  c == at.A.Default ? Promise.resolve("images/empty.svg") : Rt((0, i.gn)(this, Jt, "f").getPart(id).colors.get(c), front),
                envColor: () => {
                  const e = (0, i.gn)(this, jt, "f").environment;
                  return e == Dt.A.Winter ? at.A.Winter : e == Dt.A.Desert ? at.A.Desert : at.A.Summer;
                },
                // One grid step for moving the part: the editor's grid sideways, a whole tile (half on the fine grid) in height.
                step: (id, up) => (!up && (0, i.gn)(this, dn, "f") ? 4 : self.__beGridFine && self.TM.fineOk(id) ? 0.5 : 1),
                click: () => (0, i.gn)(this, Ft, "f").playUIClick(),
                sound: () => (0, i.gn)(this, Kt, "m", si).call(this),
              },
              types: () => (0, i.gn)(this, Jt, "f"),
              choose: (id) => {`,
  ],
  [
    'select tool: opens with the editor',
    '            (self.__beCupView = (v) => (0, i.gn)(this, bi, "f")?.beView(v)),',
    '            self.TM.select?.open(h, w, () => (0, i.gn)(this, bi, "f")?.camera),\n            (self.__beCupView = (v) => (0, i.gn)(this, bi, "f")?.beView(v)),',
  ],
  ['select tool: closes with the editor', '(self.TM.tools.close(), (0, i.gn)(this, bi, "f").dispose()', '(self.TM.tools.close(), self.TM.select?.close(), (0, i.gn)(this, bi, "f").dispose()'],
  // Expandable checkpoints: a piece placed against another (beside it or on top) takes that one's number, so they count
  // as one checkpoint (tm_runtime.js joinOrder), and joined pieces with one number get one number label between them.
  [
    'joined checkpoint number',
    'e.isCheckpoint && (a = (0, i.gn)(this, ve, "f").checkpointOrder);',
    'e.isCheckpoint &&\n                    (a =\n                      self.TM.joinOrder?.((0, i.gn)(this, jt, "f").getCheckpoints(), { id: e.id, x: t.x, y: t.y, z: t.z, rotation: (0, i.gn)(this, ln, "f"), rotationAxis: (0, i.gn)(this, cn, "f") }) ??\n                      (0, i.gn)(this, ve, "f").checkpointOrder);',
  ],
  ['joined checkpoint label', 'for (const n of e) {\n              const e = P.hT(n.rotation, n.rotationAxis),', 'for (const n of self.TM.joinLabels?.(e) ?? e) {\n              const e = P.hT(n.rotation, n.rotationAxis),'],
  // Checkpoint colours: a checkpoint's colour panel has a Ground and a Banner row instead of one button per colour slot
  // (tm_menu.js cpRows, filled the first time it shows), and the ghost of a new block shows the pair in hand.
  ["checkpoint colours: colour panel", "const t = [at.A.Default].concat(Array.from(n.colors.keys()));", "const t = self.TM.cpHas(n.colors, 48) ? [] : [at.A.Default].concat(Array.from(n.colors.keys()));"],
  [
    "checkpoint colours: rows",
    "              colorButtons: r,\n",
    `              colorButtons: r,
              cpRows: self.TM.cpHas(n.colors, 48)
                ? self.TM.ui.cpRows(h, n.colors, {
                    pick: (e) => {
                      ((0, i.gn)(this, Ft, "f").playUIClick(),
                        (0, i.GG)(this, yn, e, "f"),
                        (0, i.gn)(this, Kt, "m", Jn).call(this));
                    },
                    thumb: (e) => Rt((0, i.gn)(this, Jt, "f").getPart(n.configuration.id).colors.get(e), !0),
                  })
                : null,
`,
  ],
  // Their pictures: from the front and a little above, as large as fits, so the banner's colour shows on a small button.
  ["checkpoint colours: picture", "      async function Rt(t) {", "      async function Rt(t, beFront) {"],
  [
    "checkpoint colours: picture's view",
    "                _t.updateProjectionMatrix(),\n                Bt.clear(),\n                Ut.add(t),\n                Bt.render(Ut, _t),",
    `                beFront && self.TM.cpView(_t, t.geometry, n.center),
                _t.updateProjectionMatrix(),
                Bt.clear(),
                Ut.add(t),
                Bt.render(Ut, _t),
                beFront && (_t.position.set(1e3, 1e3, 1e3), _t.lookAt(0, 0, 0)),`,
  ],
  [
    "checkpoint colours: colour in hand",
    "          return (0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")].colorButtons.some(",
    "          const cp = (0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")];\n          if (cp.cpRows) return self.TM.cpHas(cp.trackPartData.colors, (0, i.gn)(this, yn, \"f\")) ? (0, i.gn)(this, yn, \"f\") : at.A.Default;\n          return (0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")].colorButtons.some(",
  ],
  [
    "checkpoint colours: rows shown",
    "            if (null != e.id)\n              for (const [t, s, o] of e.colorButtons)",
    "            e.cpRows?.paint(n);\n            if (null != e.id)\n              for (const [t, s, o] of e.colorButtons)",
  ],
  [
    "checkpoint colours: ghost",
    "const s = t.trackPartData.colors.get(n);\n              null != s && (e = s.clone());",
    "const env = (0, i.gn)(this, jt, \"f\").environment,\n                s = t.trackPartData.colors.get(self.TM.cpSlot(n, env == Dt.A.Winter ? at.A.Winter : env == Dt.A.Desert ? at.A.Desert : at.A.Summer));\n              null != s && (e = s.clone());",
  ],
  // Checkpoint numbers while driving: a toggle under the rotate buttons (tm_hud.js TM.cpNums keeps the setting), and the
  // editor's own scene drops any a Test put up.
  [
    "checkpoint numbers: toggle",
    "                row.appendChild(u),\n                row.appendChild(step),\n                (0, i.gn)(this, mt, \"f\").appendChild(row));\n            })(),",
    `                row.appendChild(u),
                row.appendChild(step),
                (0, i.gn)(this, mt, "f").appendChild(row));
              const nums = document.createElement("button"),
                show = () => {
                  const on = !!self.TM.cpNums?.on();
                  (nums.classList.toggle("selected", on), (nums.title = "Checkpoint numbers while driving: " + (on ? "on" : "off")));
                };
              ((nums.className = "be-cpnums"),
                (nums.innerHTML = "<span>123<small>driving</small></span>"),
                show(),
                nums.addEventListener("click", () => {
                  (e.playUIClick(), self.TM.cpNums?.set(!self.TM.cpNums.on()), show());
                }),
                (self.__beCpNumsShow = show),
                (0, i.gn)(this, mt, "f").appendChild(nums));
            })(),`,
  ],
  [
    "checkpoint numbers: toggle style",
    ".editor-side-toolbar-ui > .be-turn { display: flex; flex-direction: row; }",
    ".editor-side-toolbar-ui > .be-turn { display: flex; flex-direction: row; } .editor-side-toolbar-ui button.be-cpnums > span { display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.1; font-size: 20px; color: #fff; } .editor-side-toolbar-ui button.be-cpnums small { font-size: 11px; opacity: 0.8; } .editor-side-toolbar-ui button.be-cpnums.selected { background-color: rgba(37, 54, 105, 0.75); }",
  ],
  // The fine grid: the cut and copy box is made of half-tile cells, sideways and in height, and its corner is the cell
  // under the cursor (not the nearest half step, which can be beside it). Auto deco's area picking stays on whole tiles.
  ["fine grid: copy box cells", "              c = (0, i.gn)(this, dn, \"f\") ? 4 : 1;\n              const d = (r - s + c) * W.A.partSize,\n                g = (h - o + 1) * W.A.partSize,", "              const beC = self.__beGridFine && !self.__beAreaPicking ? 0.5 : 1;\n              c = (0, i.gn)(this, dn, \"f\") ? 4 : beC;\n              const d = (r - s + c) * W.A.partSize,\n                g = (h - o + beC) * W.A.partSize,"],
  ["fine grid: copy box cells in height", "                ((o + h + 1) / 2) * W.A.partSize,", "                ((o + h + beC) / 2) * W.A.partSize,"],
  ["fine grid: copy corner x under the cursor", "                  ? Math.round(t.x / e) * e\n                  : beF\n", "                  ? beF && ((0, i.gn)(this, Mn, \"f\") || (0, i.gn)(this, An, \"f\"))\n                    ? Math.floor(2 * t.x) / 2\n                    : Math.round(t.x / e) * e\n                  : beF\n"],
  ["fine grid: copy corner z under the cursor", "                  ? Math.round(t.z / e) * e\n                  : beF\n", "                  ? beF && ((0, i.gn)(this, Mn, \"f\") || (0, i.gn)(this, An, \"f\"))\n                    ? Math.floor(2 * t.z) / 2\n                    : Math.round(t.z / e) * e\n                  : beF\n"],
  ["fine grid: copy box picks half-tile cells", "          const h = (0, i.gn)(this, jt, \"f\").getPartsWithin(t, e, n, s, o, a);", "          const beC = self.__beGridFine && !(0, i.gn)(this, dn, \"f\") ? 0.5 : 1,\n            h = (0, i.gn)(this, jt, \"f\").getPartsWithin(t, e, n, s, o, a, beC);"],
  ["fine grid: cut takes half-tile cells", "            const r = (0, i.gn)(this, jt, \"f\").deletePartsWithin(t, e, n, s, o, a);", "            const r = (0, i.gn)(this, jt, \"f\").deletePartsWithin(t, e, n, s, o, a, beC);"],
  ["checkpoint numbers: back in the editor", "            (0, i.gn)(this, kn, \"f\")?.dispose(),\n            (0, i.GG)(this, kn, new z((0, i.gn)(this, Zt, \"f\")), \"f\"),", "            self.TM.cpNums?.hideAll(),\n            (0, i.gn)(this, kn, \"f\")?.dispose(),\n            (0, i.GG)(this, kn, new z((0, i.gn)(this, Zt, \"f\")), \"f\"),"],
  // Plain mode (tm_menu.js setPlain, Not So Weekly Shorts' "Turn off Better Editor"): nothing a stock PolyTrack2 code cannot
  // carry is offered. The grid button skips its fine step, and the 45 degree step button is hidden and off. The menu's
  // style sheet hides a checkpoint's Banner row (tm_menu.js cpRows).
  ["plain mode: no fine grid","d ? ((d = !1), (self.__beGridFine = !1)) : self.__beGridFine ? ((d = !0), (self.__beGridFine = !1)) : (self.__beGridFine = !0),","d ? ((d = !1), (self.__beGridFine = !1)) : self.__beGridFine || self.__bePlain ? ((d = !0), (self.__beGridFine = !1)) : (self.__beGridFine = !0),"],
  ["plain mode: fine grid steps back","            (self.__beGridFine = !1),\n            g.appendChild(f),","            (self.__beGridFine = !1),\n            (self.__beGridPlain = () => {\n              self.__beGridFine && ((self.__beGridFine = !1), (f.src = \"images/grid_small.svg\"), o(d));\n            }),\n            g.appendChild(f),"],
  ["plain mode: 45 degree step off","                row.appendChild(u),\n                row.appendChild(step),","                (self.__beTurnPlain = () => {\n                  (self.__beRot45 && ((self.__beRot45 = !1), (label.innerHTML = \"90°<small>step</small>\"), step.classList.remove(\"selected\")),\n                    (self.__beCupEditor?.turn() ?? 0) % 1 != 0 && r());\n                }),\n                row.appendChild(u),\n                row.appendChild(step),"],
  ["plain mode: editor hooks","              types: () => (0, i.gn)(this, Jt, \"f\"),","              types: () => (0, i.gn)(this, Jt, \"f\"),\n              // Plain mode (tm_menu.js): the turn in hand, and a checkpoint colour in hand goes back to its ground.\n              turn: () => (0, i.gn)(this, ln, \"f\"),\n              plainColour: () => self.TM.isCpColor((0, i.gn)(this, yn, \"f\")) && ((0, i.GG)(this, yn, self.TM.cpGround((0, i.gn)(this, yn, \"f\")), \"f\"), !0),"],
  // Phones and controllers (tm_touch.js, tm_pad.js).
  ["touch and controller: the editor's hand", "              types: () => (0, i.gn)(this, Jt, \"f\"),\n              // Plain mode (tm_menu.js)", "              types: () => (0, i.gn)(this, Jt, \"f\"),\n              // The editor's hand without a mouse or keyboard: the touch buttons (tm_touch.js) and a controller (tm_pad.js).\n              // Both aim at the middle of the view.\n              hand: {\n                kind: () =>\n                  (0, i.gn)(this, An, \"f\") || (0, i.gn)(this, Mn, \"f\")\n                    ? \"area\"\n                    : null != (0, i.gn)(this, Wn, \"f\")\n                      ? \"paste\"\n                      : null == (0, i.gn)(this, xn, \"f\")\n                        ? \"none\"\n                        : null == (0, i.gn)(this, Gn, \"f\")[(0, i.gn)(this, xn, \"f\")].id\n                          ? \"erase\"\n                          : \"part\",\n                corner: () => null != (0, i.gn)(this, En, \"f\"),\n                use: (on) => {\n                  (0, i.GG)(this, nn, on, \"f\");\n                },\n                tap: () => (0, i.gn)(this, Zt, \"f\").canvas.dispatchEvent(new MouseEvent(\"click\")),\n                erase: (on) => {\n                  (0, i.GG)(this, en, on, \"f\");\n                },\n                eraser: () => ((0, i.gn)(this, Kt, \"m\", Qn).call(this, null), (0, i.gn)(this, Kt, \"m\", $n).call(this, (0, i.gn)(this, Gn, \"f\").findIndex((e) => null == e.id))),\n                cancel: () =>\n                  (0, i.gn)(this, An, \"f\") || (0, i.gn)(this, Mn, \"f\")\n                    ? ((0, i.GG)(this, An, !1, \"f\"), (0, i.GG)(this, Mn, !1, \"f\"), (0, i.GG)(this, En, null, \"f\"), !0)\n                    : null != (0, i.gn)(this, Wn, \"f\")\n                      ? ((0, i.GG)(this, Wn, null, \"f\"), (0, i.gn)(this, Kt, \"m\", Jn).call(this), !0)\n                      : null != (0, i.gn)(this, xn, \"f\") && (self.__beCupEditor.select.hold(), !0),\n                rotate: () => {\n                  ((0, i.GG)(this, ln, self.TM.nextTurn((0, i.gn)(this, ln, \"f\"), !!self.__beRot45 && null == (0, i.gn)(this, Wn, \"f\")), \"f\"),\n                    ((0, i.gn)(this, Ge, \"f\").rotation = (0, i.gn)(this, ln, \"f\")),\n                    (0, i.gn)(this, Kt, \"m\", ni).call(this));\n                },\n                undo: () => (0, i.gn)(this, Kt, \"m\", Kn).call(this),\n                redo: () => (0, i.gn)(this, Kt, \"m\", Fn).call(this),\n                pick: () => (0, i.gn)(this, Kt, \"m\", Rn).call(this),\n                test: () => (0, i.gn)(this, Kt, \"m\", Hn).call(this),\n                height: (d) => {\n                  (0, i.GG)(this, Kt, Math.max(0, (0, i.gn)(this, Kt, \"a\", ti) + d * (self.__beGridFine ? 0.5 : 1)), \"a\", ei);\n                },\n                // Sideways and forwards (-1 to 1), turn and tilt (radians), and how many times as far away.\n                camera: (x, z, turn, tilt, zoom, seconds) => {\n                  const c = (0, i.gn)(this, qe, \"f\"),\n                    o = (0, i.gn)(this, De, \"f\"),\n                    v = new w.Pq0(x, 0, z).applyQuaternion(c.quaternion),\n                    flat = Math.hypot(v.x, v.z);\n                  if (flat > 1e-6) {\n                    const by = (1.6 * o.getDistance() * seconds * Math.min(1, Math.hypot(x, z))) / flat;\n                    (c.position.set(c.position.x + v.x * by, c.position.y, c.position.z + v.z * by),\n                      o.target.set(o.target.x + v.x * by, o.target.y, o.target.z + v.z * by));\n                  }\n                  const d = c.position.clone().sub(o.target),\n                    far = Math.max(o.minDistance, Math.min(o.maxDistance, d.length() * zoom)),\n                    a = Math.atan2(d.z, d.x) + turn,\n                    b = Math.max(0.02, Math.min(Math.PI / 2 - 0.001, Math.asin(d.y / d.length()) + tilt));\n                  (c.position.set(\n                    o.target.x + Math.cos(b) * Math.cos(a) * far,\n                    o.target.y + Math.sin(b) * far,\n                    o.target.z + Math.cos(b) * Math.sin(a) * far,\n                  ),\n                    o.update());\n                },\n              },\n              // Plain mode (tm_menu.js)"],
  ["controller: aim at the middle", "          if ((0, i.gn)(this, ie, \"f\").touchEnabled)\n            t = new w.Pq0(", "          if ((0, i.gn)(this, ie, \"f\").touchEnabled || self.__bePadAim)\n            t = new w.Pq0("],
  // tm_gps_editor.js: the GPS tab beside Runs.
  ['GPS: the editing height', '                click: () => (0, i.gn)(this, Ft, "f").playUIClick(),\n                sound:', '                height: () => (0, i.gn)(this, Kt, "a", ti),\n                click: () => (0, i.gn)(this, Ft, "f").playUIClick(),\n                sound:'],
  ['GPS: opens with the editor', '            self.TM.select?.open(h, w, () => (0, i.gn)(this, bi, "f")?.camera),\n', '            self.TM.select?.open(h, w, () => (0, i.gn)(this, bi, "f")?.camera),\n            self.TM.gpsEditor?.open(h, w, () => (0, i.gn)(this, bi, "f")?.camera),\n'],
  ['GPS: closes with the editor', 'self.TM.select?.close(), (0, i.gn)(this, bi, "f").dispose()', 'self.TM.select?.close(), self.TM.gpsEditor?.close(), (0, i.gn)(this, bi, "f").dispose()'],
]);

// The worker keeps its own copy of the part table and track reader, under different minified names.
{
  const file = 'simulation_worker.bundle.js';
  apply(file, [
    ['part ids', '(t[(t.PlaneCorner = 189)] = "PlaneCorner"));', '(t[(t.PlaneCorner = 189)] = "PlaneCorner"),\n          self.TM.addEnum(t));'],
    ['categories', '(t[(t.Sign = 8)] = "Sign"));', `(t[(t.Sign = 8)] = "Sign"),\n          ${FAMILIES}.forEach((n, f) => (t[(t[n] = 9 + f)] = n)));`],
    // 45 degree turns: rotation 0.5, 1.5, 2.5 or 3.5 is a part turned by an eighth.
    ['45 degree start', 'return eo[e][t].clone();', 'return t % 1 != 0 ? new D(...self.TM.quat(t, e)) : eo[e][t].clone();'],
    [
      '45 degree tiles',
      `rotated(t, e) {
          return new so(`,
      `rotated(t, e) {
          if (t % 1 != 0) return new so(self.TM.turnTiles(ji(this, ro, "f"), t, e));
          return new so(`,
    ],
    [
      'stock shapes for 45 degree parts',
      't.ccall("free", "void", ["number"], [A]));',
      't.ccall("free", "void", ["number"], [A]),\n                      self.TM.stockShape?.(c.id, c.vertices, c.detector));',
    ],
    [
      'part class',
      `constructor(t, e, i, r, s, n, a = null, o = null) {
          const l = [];
          for (const [t, e] of n)
            for (let i = t[0]; i <= e[0]; i++)
              for (let r = t[1]; r <= e[1]; r++)
                for (let s = t[2]; s <= e[2]; s++) {
                  if (null != l.find(([t, e, n]) => t == i && e == r && n == s))
                    throw new Error("Duplicate tile in track part");
                  l.push([i, r, s]);
                }`,
      `constructor(t, e, i, r, s, n, a = null, o = null) {
          const l = [],
            seen = new Set();
          for (const [t, e] of n)
            for (let i = t[0]; i <= e[0]; i++)
              for (let r = t[1]; r <= e[1]; r++)
                for (let s = t[2]; s <= e[2]; s++) {
                  const key = i + "|" + r + "|" + s;
                  if (seen.has(key)) throw new Error("Duplicate tile in track part");
                  (seen.add(key), l.push([i, r, s]));
                }`,
    ],
    [
      'register new parts',
      `],
        co = new Map();`,
      `].concat(
          self.TM.parts.map(
            (q) =>
              new lo(
                null,
                Xa[${FAMILIES}[q.f]],
                q.i,
                [],
                self.TM.palette(q) ?? self.TM.data.palettes[0],
                q.c,
                q.d ?? null,
                q.o ? new R(q.o[0], q.o[1], q.o[2]) : null,
              ),
          ),
        ),
        co = new Map();`,
    ],
    [
      'read save string',
      `static fromSaveString(t) {
          const e = (function (t) {`,
      `static fromSaveString(t) {
          const tm = self.TM.fromSave(t, {
            pako: Ma,
            fromBase62: Wa,
            create: (t, e) => new Ko(t, new Oa(e)),
            environments: Ha,
            partIds: Za,
            axes: Ka,
            colors: Ja,
            checkpointIds: uo,
            startIds: fo,
          });
          if (null != tm) return tm;
          const e = (function (t) {`,
    ],
    [
      'new blocks join the terrain mesh, gates use proxy parts',
      `function s(e, i, r, s, n) {
            const a = t.ccall("malloc", "number", ["number"], [4 * i.length]);`,
      `function s(e, i, r, s, n) {
            const tmCar = self.TM.prepareCar(e, i, r, s, (t, e, i) => Ao(t).tiles.rotated(e, i), t);
            i = tmCar.vertices;
            const a = t.ccall("malloc", "number", ["number"], [4 * i.length]);`,
    ],
    ['part record count', 'const o = s.numberOfParts,\n              l = t.ccall("malloc", "number", ["number"], [19 * o]);', 'const o = tmCar.records,\n              l = t.ccall("malloc", "number", ["number"], [19 * o]);'],
    [
      'part records',
      `(s.forEachPart((t, e, i, r, s, n, a, o) => {
              (c.setUint8(h, r),`,
      `(s.forEachPart((t, e, i, r, s, n, a, o) => {
              if (((r = self.TM.physicsId(r, s)), null == r)) return;
              (c.setUint8(h, r),`,
    ],
    [
      'effects around each physics frame',
      `function n(e, r) {
            t.ccall(
              "updateCarModel",
              "void",
              ["number", "boolean", "boolean", "boolean", "boolean", "boolean", "number"],
              [e.id, r.up, r.right, r.down, r.left, r.reset, i],
            );
            return new Uint8Array(t.HEAPU8.buffer, i, 227).slice().buffer;
          }`,
      `function n(e, r) {
            r = self.TM.fxControls(e.id, r);
            const tmHeld = self.TM.fxSkip(e.id, t.HEAPU8);
            // The recording is made from the state's controls: the keys pressed, not the ones fxControls changed.
            if (null != tmHeld) return (self.TM.fxRecord?.(e.id, tmHeld, !0), tmHeld);
            t.ccall(
              "updateCarModel",
              "void",
              ["number", "boolean", "boolean", "boolean", "boolean", "boolean", "number"],
              [e.id, r.up, r.right, r.down, r.left, r.reset, i],
            );
            const tmState = new Uint8Array(t.HEAPU8.buffer, i, 227).slice().buffer;
            self.TM.fxStep(e.id, t.HEAPU8, tmState);
            self.TM.fxRecord?.(e.id, tmState);
            return tmState;
          }`,
    ],
    ["test from checkpoint: // A Test from a checkpoint (tm_tools.js): the car starts th", "                      userControls: n,\n                      hasStarted: !1,\n                      frames: 0,\n                      targetSimulationFrames: null,\n                      isPaused: !1,", "                      userControls: n,\n                      hasStarted: !1,\n                      // A Test from a checkpoint (tm_tools.js): the car starts there, on the race time it had passing it.\n                      frames: null != n && null != t.beSpawn ? t.beSpawn.frames : 0,\n                      beSpawn: null != n ? (t.beSpawn ?? null) : null,\n                      targetSimulationFrames: null,\n                      isPaused: !1,"],
    ["test from checkpoint: null != e.beSpawn &&", "            // The recording is made from the state's controls: the keys pressed, not the ones fxControls changed.\n            if (null != tmHeld) return (self.TM.fxRecord?.(e.id, tmHeld, !0), tmHeld);\n            t.ccall(\n              \"updateCarModel\",", "            // The recording is made from the state's controls: the keys pressed, not the ones fxControls changed.\n            if (null != tmHeld) return (self.TM.fxRecord?.(e.id, tmHeld, !0), tmHeld);\n            null != e.beSpawn &&\n              (self.TM.cpSpawn(e.id, t.HEAPU8, e.beSpawn, (n) => t.ccall(\"malloc\", \"number\", [\"number\"], [n])), (e.beSpawn = null));\n            t.ccall(\n              \"updateCarModel\","],
    ["test from checkpoint: if (null != e.userControls) {", "            self.TM.fxStep(e.id, t.HEAPU8, tmState);\n            self.TM.fxRecord?.(e.id, tmState);\n            return tmState;\n          }", "            self.TM.fxStep(e.id, t.HEAPU8, tmState);\n            self.TM.fxRecord?.(e.id, tmState);\n            if (null != e.userControls) {\n              const cp = self.TM.cpCapture(e.id, t.HEAPU8, tmState);\n              null != cp && postMessage({ beCp: cp });\n            }\n            return tmState;\n          }"],
    ["test from checkpoint v2: (self.TM.cpSpawn(e.id, t.HEAPU8, e.beSpawn, (n) => t.ccall(\"", "            if (null != tmHeld) return (self.TM.fxRecord?.(e.id, tmHeld, !0), tmHeld);\n            null != e.beSpawn &&\n              (self.TM.cpSpawn(e.id, t.HEAPU8, e.beSpawn, (n) => t.ccall(\"malloc\", \"number\", [\"number\"], [n])), (e.beSpawn = null));\n            t.ccall(\n              \"updateCarModel\",", "            if (null != tmHeld) return (self.TM.fxRecord?.(e.id, tmHeld, !0), tmHeld);\n            null != e.beSpawn &&\n              (self.TM.cpSpawn(e.id, t.HEAPU8, e.beSpawn, (n) => t.ccall(\"malloc\", \"number\", [\"number\"], [n])),\n              (e.beHold = e.beSpawn.hold > 0 && self.TM.cpHold ? { sp: e.beSpawn, left: e.beSpawn.hold } : null),\n              (e.beSpawn = null));\n            // Get ready: the car is held where it spawned and the clock stands still.\n            if (null != e.beHold) {\n              const go = --e.beHold.left <= 0;\n              self.TM.cpHold(e.id, t.HEAPU8, e.beHold.sp, go);\n              go ? (e.beHold = null) : e.frames--;\n            }\n            t.ccall(\n              \"updateCarModel\","],
    ["test from checkpoint v2: // Keys pressed while held are stamped with frames the clock", "                if (t.hasStarted && t.frames < Qa.maxFrames && !t.isPaused)\n                  if (null != t.userControls) {\n                    for (; t.userControls.buffer.length > 0 && t.userControls.buffer[0].frame <= t.frames;) {\n                      const e = t.userControls.buffer.shift();\n                      null != e &&", "                if (t.hasStarted && t.frames < Qa.maxFrames && !t.isPaused)\n                  if (null != t.userControls) {\n                    // Keys pressed while held are stamped with frames the clock hasn't reached: they count at once.\n                    for (; t.userControls.buffer.length > 0 && (t.userControls.buffer[0].frame <= t.frames || null != t.beHold);) {\n                      const e = t.userControls.buffer.shift();\n                      null != e &&"],
    // Checkpoint colours (tm_runtime.js cpSlots): a checkpoint in one of them is a known colour here too.
    ["checkpoint colours: part slots", "(this.colors = s),", "(this.colors = self.TM.cpSlots(s, null != a && 0 == a.type)),"],
    ["checkpoint colours: known colours", "if (a != Ja.Default && !h.colors.has(a)) throw", "if (a != Ja.Default && !self.TM.cpHas(h.colors, a)) throw"],
  ]);
  // The enum IIFE runs at the top of the bundle, so the table has to be there before anything else.
  const p = path.join(to, file);
  fs.writeFileSync(p, 'importScripts("tm_parts.js", "tm_runtime.js");\n' + fs.readFileSync(p, 'utf8'));
}
void G;
console.log('done');
