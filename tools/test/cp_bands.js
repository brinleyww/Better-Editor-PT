// The expandable checkpoint shader (tm_water.js JOIN_VERTEX) tells posts and banner by their distance off the gate's
// plane: every arch vertex must be in its band and nothing else of the piece in either (the shadow pass draws the whole
// mesh with it). A floating piece's bottom bar is the one part in the banner band below y = 1.
// node tools/test/cp_bands.js
const fs = require('fs');
const path = require('path');
const site = path.join(__dirname, '..', '..');
const self = {};
new Function('self', fs.readFileSync(path.join(site, 'tm_parts.js'), 'utf8'))(self);
const D = self.TM_DATA,
  b = fs.readFileSync(path.join(site, 'models', 'tm_blocks.bin')),
  bin = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const post = (z) => z > 0.105 && z < 0.108,
  banner = (z) => z > 0.103 && z < 0.105;
let bad = 0, n = 0;
for (const p of D.parts.filter((p) => /CheckpointJoin/.test(p.n))) {
  n++;
  const out = [];
  for (const m of p.m) {
    const name = D.materialNames[m[0]],
      v = new Float32Array(bin, m[1], m[2]);
    for (let i = 0; i < v.length; i += 3) {
      const z = Math.abs(v[i + 2]),
        low = /JoinAir$/.test(p.n) && v[i + 1] < 1 && banner(z), // a floating piece's bottom bar: post colour, banner band
        ok = name == 'CpJoinPost' ? post(z) || low : name == 'CpJoinBanner' ? banner(z) && v[i + 1] > 1 : !post(z) && !banner(z);
      if (!ok) out.push(name + ' ' + [v[i], v[i + 1], v[i + 2]].map((x) => x.toFixed(4)).join(','));
    }
  }
  if (out.length) (bad++, console.log(p.i, p.n, out.length, out.slice(0, 4)));
}
console.log('pieces', n, 'bad', bad);
