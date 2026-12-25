// Renders what Auto deco builds on its own: node tools/autodeco/bench.js <out dir> [names...]
// Every creature, building and bridge (or the named ones), four seeds side by side, each in the next of the materials
// a map can have (LOOKS in tm_autodeco_land.js), seen from two corners. Prints parts, loose pieces and flicker.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
global.self = global;
for (const f of ['tm_parts', 'tm_runtime', 'tm_autodeco_data', 'tm_autodeco_builds', 'tm_autodeco_facade', 'tm_autodeco_houses', 'tm_autodeco_town', 'tm_autodeco_country', 'tm_autodeco_world', 'tm_autodeco_design', 'tm_autodeco_director', 'tm_autodeco_stage', 'tm_autodeco_beasts', 'tm_autodeco_menagerie', 'tm_autodeco_herds', 'tm_autodeco_nature', 'tm_autodeco_city', 'tm_autodeco_road', 'tm_autodeco_finish', 'tm_autodeco_places', 'tm_autodeco_prompt', 'tm_autodeco_smooth', 'tm_autodeco_blend', 'tm_autodeco_rules', 'tm_autodeco_estate_kit', 'tm_autodeco_estate', 'tm_autodeco_land', 'tm_autodeco_sky', 'tm_autodeco']) require(path.join(ROOT, f + '.js'));
const { render } = require('./render.js');

const out = process.argv[2] || path.join(ROOT, 'tools', 'autodeco', 'out');
const want = process.argv.slice(3);
const E = self.TM.autodeco.engine,
  B = self.TM.autodecoBuilds,
  looks = Object.values(self.TM.autodecoLand.LOOKS).flat();
(async () => {
  for (const n of [...Object.keys(B.BEASTS), ...Object.keys(B.BUILDINGS), ...Object.keys(B.BRIDGES)]) {
    if (want.length && !want.includes(n)) continue;
    const parts = [],
      said = [];
    let z = 0;
    for (let s = 0; s < 4; s++) {
      const r = E.rng(s * 7919 + 1),
        look = looks[(s * 3) % looks.length],
        b = B.BRIDGES[n] ? B.bridge(r, { ...look, bridges: null }, { len: 24 + 10 * s, w: [4, 4, 8, 12][s], h: 8 }, n) : B.make(n, r, { look });
      if (!b) {
        said.push('none');
        continue;
      }
      const zs = b.parts.flatMap((p) => E.worldTiles(p).map((t) => t[2])),
        lo = Math.min(...zs);
      parts.push(...E.move(b.parts, 0, 0, z - lo));
      z += Math.max(...zs) - lo + 6;
      said.push(`${b.parts.length} parts, loose ${b.loose}, flicker ${B.flicker(b.parts).length}`);
    }
    await render(parts, path.join(out, n + '.png'), { view: [0, 2], size: 900, pitch: 22 });
    console.log(n + ':', said.join(' | '));
  }
})();
