// Decorates the bundled tracks and checks every result: node tools/autodeco/check.js [share] [of] [seeds]
// (share 0 of 4: every fourth track from the first, so four runs side by side cover all). For each track it checks that
// nothing stands in the space over the road, every part is one the game takes, none is there twice or is the track's
// own, nothing hangs in the air, the same seed gives the same result, and counts the places where two colours would flicker in one plane.
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..', '..');
global.self = global;
for (const f of ['tm_parts', 'tm_runtime', 'tm_autodeco_data', 'tm_autodeco_builds', 'tm_autodeco_facade', 'tm_autodeco_houses', 'tm_autodeco_town', 'tm_autodeco_country', 'tm_autodeco_world', 'tm_autodeco_design', 'tm_autodeco_director', 'tm_autodeco_stage', 'tm_autodeco_beasts', 'tm_autodeco_menagerie', 'tm_autodeco_herds', 'tm_autodeco_nature', 'tm_autodeco_city', 'tm_autodeco_road', 'tm_autodeco_finish', 'tm_autodeco_places', 'tm_autodeco_prompt', 'tm_autodeco_smooth', 'tm_autodeco_blend', 'tm_autodeco_rules', 'tm_autodeco_estate_kit', 'tm_autodeco_estate', 'tm_autodeco_land', 'tm_autodeco_sky', 'tm_autodeco']) require(path.join(ROOT, f + '.js'));
const { readTrackFile } = require('./tracks.js'),
  floating = require('./floating.js');
const E = self.TM.autodeco.engine,
  B = self.TM.autodecoBuilds;
const [share = 0, of = 1, seeds = 1] = process.argv.slice(2).map(Number);
const themes = Object.keys(E.THEMES),
  scenes = Object.keys(self.TM.autodecoLand.KINDS);
let n = 0,
  bad = 0;
for (const d of ['official', 'community'])
  for (const f of fs.readdirSync(path.join(ROOT, 'tracks', d))) {
    if (!f.endsWith('.track') || n++ % of != share) continue;
    const file = readTrackFile(path.join(ROOT, 'tracks', d, f)),
      parts = file.parts.filter((p) => E.isRoad(p.id));
    if (!parts.length || parts.length > 1700) continue;
    for (let s = 0; s < seeds; s++) {
      // PLAIN=1: as the panel stands when it opens, so tracks that suit it get the design with one main building.
      const o = process.env.PLAIN ? { theme: ['meadow', 'winter', 'desert'][file.env], scene: 'any', blocks: 'all', amount: 1, seed: n * 100 + s, terrain: 'smooth', precision: 2, land: 'all', road: true, env: file.env } : { theme: themes[(n + s) % 4], scene: scenes[(n * 3 + s) % scenes.length], blocks: (n + s) % 3 ? 'all' : 'stock', amount: [1, 0.55, 1.5][(n + s) % 3], seed: n * 100 + s, terrain: ((n >> 2) + s) % 2 ? 'smooth' : 'blocky', precision: [2, 0, 3, 1][((n >> 4) + n + s) % 4], land: ((n >> 3) + s) % 2 ? 'all' : 'stock' },
        wrong = [],
        t0 = Date.now(),
        before = JSON.stringify(parts),
        res = E.decorate(parts, o),
        ms = Date.now() - t0;
      if (JSON.stringify(parts) != before) wrong.push("the track's own parts changed");
      const over = new Set(),
        own = new Set(parts.map((p) => [p.id, p.x, p.y, p.z, p.rot | 0, p.axis | 0].join())),
        seen = new Set();
      for (const p of parts) if (!(p.axis | 0)) for (const [x, y, z] of E.worldTiles(p)) for (let i = 1; i < 3; i++) over.add(E.K(x, y + i, z));
      for (const p of parts) for (const t of E.worldTiles(p)) over.delete(E.K(...t)); // the ground under a deck shares its tiles
      let inWay = 0,
        twice = 0,
        colour = 0,
        low = 0;
      for (const p of res.add) {
        const k = [p.id, p.x, p.y, p.z, p.rot | 0, p.axis | 0].join();
        if (seen.has(k) || own.has(k)) twice++;
        seen.add(k);
        if (p.id < 1000 && !E.okColour(p.id, p.color)) colour++;
        const ts = E.worldTiles(p);
        if (ts.some(([x, y, z]) => over.has(E.K(x, y, z)))) inWay++;
        if (ts.some((t) => t[1] < 0) || ![p.x, p.y, p.z].every(Number.isFinite)) low++;
      }
      if (o.blocks == 'stock' && res.add.some((p) => p.id >= 1000 || p.rot % 1 || p.x % 1 || p.y % 1 || p.z % 1)) wrong.push('not all stock blocks');
      if (inWay) wrong.push(inWay + ' in the way');
      try {
        structuredClone(res); // as the worker sends it
      } catch (e) {
        wrong.push('cannot leave the worker: ' + e.message.slice(0, 80));
      }
      const loose = floating(E, parts, res).filter((g) => !(res.stats.sky && g.parts.length >= 60)); // (islands and airships are meant to)
      if (loose.length) wrong.push(loose.length + ' hang in the air: ' + loose.slice(0, 3).map((g) => g.parts.length + ' at ' + g.box.slice(0, 3).join()).join(' / '));
      if (twice) wrong.push(twice + ' twice');
      if (colour) wrong.push(colour + ' in a colour the game refuses');
      if (low) wrong.push(low + ' under the floor');
      if (s == 0 && n % 5 == 0 && JSON.stringify(E.decorate(parts, o).add) != JSON.stringify(res.add)) wrong.push('the same seed gave another result');
      const fl = B.flicker(res.add).length;
      if (wrong.length) bad++;
      console.log(d + '/' + f.slice(0, -6), Object.values(o).join(' '), '|', res.stats.story, res.stats.estate ? 'one main building' : '', '|', res.add.length, 'parts', ms, 'ms, flicker', fl, wrong.length ? 'WRONG: ' + wrong.join(', ') : 'ok');
    }
  }
console.log(bad ? bad + ' wrong' : 'all right');
process.exitCode = bad ? 1 : 0;
