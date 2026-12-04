// Compares what the physics reads of every block between two builds: collision mesh, bounce and magnet faces, surface,
// regions, triggers, effects, proxy slot and tiles. A change limited to drawing prints no differences.
// node tools/test/physdiff.js <old tm_parts.js> <old tm_blocks.bin> [new tm_parts.js] [new tm_blocks.bin]
const fs = require('fs');
const path = require('path');
const site = path.join(__dirname, '..', '..');
const load = (js, bin) => {
  const self = {};
  new Function('self', fs.readFileSync(js, 'utf8'))(self);
  const b = fs.readFileSync(bin);
  return { D: self.TM_DATA, bin: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
};
const A = load(process.argv[2], process.argv[3]);
const B = load(process.argv[4] ?? path.join(site, 'tm_parts.js'), process.argv[5] ?? path.join(site, 'models', 'tm_blocks.bin'));
const noPhys = (X) => new Set((X.D.noPhysics ?? []).map((i) => X.D.materialNames[i]));
const meshList = (X, p) => (p.ph ? [p.ph] : p.m.filter((m) => !noPhys(X).has(X.D.materialNames[m[0]])));
const arr = (X, m) => [...new Float32Array(X.bin, m[1], m[2])].join(',') + '|' + [...new Uint16Array(X.bin, m[3], m[4])].join(',');
const phys = (X, p) =>
  JSON.stringify({
    mesh: meshList(X, p).map((m) => arr(X, m)),
    bw: p.bw ? arr(X, p.bw) : null,
    mg: p.mg ? arr(X, p.mg) : null,
    u: p.u ?? null, r: p.r ?? null, d: p.d ?? null, o: p.o ?? null, x: p.x ?? null, p: p.p ?? null, c: p.c, sd: p.sd ?? null,
  });
const byId = new Map(B.D.parts.map((p) => [p.i, p]));
let same = 0, diff = 0;
for (const p of A.D.parts) {
  const q = byId.get(p.i);
  if (!q) { console.log('missing', p.i, p.n); diff++; continue; }
  if (phys(A, p) == phys(B, q)) same++;
  else { diff++; if (diff < 20) console.log('differs', p.i, p.n); }
}
console.log('parts', A.D.parts.length, 'same', same, 'differs', diff, 'new', B.D.parts.length - A.D.parts.length);
for (const k of Object.keys(A.D)) if (!['parts', 'materials', 'materialNames', 'noPhysics', 'hash', 'binBytes', 'palettes'].includes(k) && JSON.stringify(A.D[k]) != JSON.stringify(B.D[k])) console.log('top-level differs:', k);
