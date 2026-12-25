// Reads .track files (PolyTrack1, PolyTrack2 and PolyTrackBE1 codes) in Node, for trying Auto deco on real tracks.
// readTrackFile(file) -> {name, env, sun, parts: [{id, x, y, z, rot, axis, color, cp, so}]}
const fs = require('fs');
const zlib = require('zlib');

const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const VAL = Object.fromEntries([...CH].map((c, i) => [c, i]));
const STARTS = new Set([5, 91, 92, 93]),
  CHECKS = new Set([52, 65, 75, 77]);

// The game's own base62: five bits for the values that begin 1111, else six.
function fromBase62(s) {
  const out = [];
  let t = 0;
  for (let i = 0; i < s.length; i++) {
    const v = VAL[s[i]];
    if (v === undefined) throw new Error('not base62');
    const n = (v & 30) == 30 ? 5 : 6,
      a = t >> 3,
      b = t & 7;
    while (a >= out.length) out.push(0);
    out[a] |= (v << b) & 255;
    if (b > 8 - n && i != s.length - 1) out.push(v >> (8 - b));
    t += n;
  }
  return Buffer.from(out);
}
const inflate = (b) => zlib.inflateSync(b, { finishFlush: zlib.constants.Z_SYNC_FLUSH });

function decode(code, isGate = () => ({})) {
  code = code.trim();
  const v = /^PolyTrack(1|2|BE1)/.exec(code)?.[1];
  if (!v) throw new Error('unknown track code');
  const b = inflate(fromBase62(inflate(fromBase62(code.slice(9 + v.length))).toString('latin1')));
  let n = 0;
  const text = () => {
    const l = b[n++];
    return b.toString('utf8', n, (n += l));
  };
  const name = text();
  text(); // the author
  if (v != '1' && b[n++] == 1) n += 4;
  const env = b[n++],
    sun = b[n++];
  const i32 = () => ((n += 4), b.readInt32LE(n - 4));
  const mx = i32(),
    my = i32(),
    mz = i32(),
    w = b[n++],
    W = [w & 3, (w >> 2) & 3, (w >> 4) & 3],
    half = v == 'BE1' && w & 64 ? 2 : 1;
  if (v == 'BE1') n += 2;
  const uint = (k) => ((n += k), b.readUIntLE(n - k, k));
  const parts = [];
  while (n < b.length) {
    let id = v == 'BE1' ? uint(2) : b[n++];
    const also = v == '1' ? { 40: [4, 'PillarTopSlope'], 84: [4, 'PillarShortSlope'], 99: [35, 'PillarTopSlope'], 100: [35, 'PillarShortSlope'] }[id] : null;
    if (also) id = also[0];
    const g = isGate(id),
      count = i32();
    for (let k = 0; k < count; k++) {
      const p = { id, x: (uint(W[0]) + mx) / half, y: (uint(W[1]) + my) / half, z: (uint(W[2]) + mz) / half };
      const r = b[n++];
      p.rot = (r & 3) + (r & 32 && v == 'BE1' ? 0.5 : 0);
      p.axis = v == '1' ? b[n++] : (r >> 2) & 7;
      p.color = b[n++];
      if (CHECKS.has(id) || g.check) p.cp = uint(2);
      if (STARTS.has(id) || g.start) p.so = i32();
      parts.push(p);
    }
  }
  return { name, env, sun, parts };
}

module.exports = { decode, readTrackFile: (f, g) => decode(fs.readFileSync(f, 'utf8'), g) };
