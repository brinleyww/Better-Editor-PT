// GPS, as in Trackmania's MediaTracker: a track carries recorded runs and trigger boxes, and when the car drives into a
// box the view cuts to a ghost driving the recorded run. The race goes on meanwhile: the clock runs and the car can still
// be driven. The view goes back at the end of the clip, on a respawn (if the clip says so), on a restart, at the finish
// and when the camera is changed. The editor's side is tm_gps_editor.js.
//
// A track (TrackData or the editor's own) keeps its clips in __beGps. Clips and runs are never changed in place, so copies
// of a track share them:
//   clip { run, from, to, cam, respawn, leave, once, boxes }   from, to: ms of the run's clock; cam 0 chase, 1 cockpit
//   box  [x, y, z, w, h, l]                                    its lowest tile and its size in tiles
//   run  { raw }                                               the packed recording (pack), unpacked when first needed
// In a track code they go behind the end of the outer zlib stream, after a zero byte. Inflate stops there, so the main game
// and older readers load the track without them, and the track's id doesn't change. See docs/TRACK_CODE_FORMAT.md.
self.TM.gps = (() => {
  const SIZE = 5; // world units per tile
  const VERSION = 1;
  const MAGIC = [71, 80, 83]; // "GPS", the last bytes of a code that has clips
  const MAX_CLIPS = 16,
    MAX_BOXES = 32,
    MAX_KNOTS = 60000;
  const VEHICLES = ['Stadium', 'Snow', 'Rally', 'Desert'];
  const EVERY = 10; // ms between recorded points
  const JUMP = 3; // world units between two physics frames: a respawn
  const POS = 256,
    ROT = 4096,
    SUSP = 100,
    STEER = 200; // steps per unit in a packed run
  const GRID = 50; // ms between a run's flag bytes
  const F = { UP: 16, DOWN: 32, BRAKE: 64, SKID: 128 }; // bits 0 to 3: the wheels on the ground
  // The wheels' places on the car and their radius, for where they touch the ground.
  const HUBS = [[0.627909, 0.27, 1.3478], [-0.627909, 0.27, 1.3478], [0.720832, 0.27, -1.52686], [-0.720832, 0.27, -1.52686]];
  const RADIUS = 0.331;

  let pako = null;

  const of = (track) => track?.__beGps ?? [];
  function set(track, clips) {
    if (clips?.length) track.__beGps = clips.slice();
    else delete track.__beGps;
  }

  // ---- bytes ------------------------------------------------------------------------------------------------------
  function writer() {
    const b = [];
    const w = {
      b,
      u8: (v) => b.push(v & 255),
      i16: (v) => b.push(v & 255, (v >> 8) & 255),
      u32: (v) => b.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255),
      uint(v) {
        for (; v > 127; v = Math.floor(v / 128)) b.push((v % 128) | 128);
        b.push(v);
      },
      int: (v) => w.uint(v < 0 ? -2 * v - 1 : 2 * v),
      bytes(a) {
        for (const v of a) b.push(v);
      },
    };
    return w;
  }
  function reader(a) {
    let n = 0;
    const r = {
      u8() {
        if (n >= a.length) throw new Error('GPS data ends early');
        return a[n++];
      },
      i16: () => ((r.u8() | (r.u8() << 8)) << 16) >> 16,
      u32: () => (r.u8() | (r.u8() << 8) | (r.u8() << 16) | (r.u8() << 24)) >>> 0,
      uint() {
        let v = 0;
        for (let m = 1; ; m *= 128) {
          const c = r.u8();
          v += (c & 127) * m;
          if (c < 128) return v;
          if (m > 2 ** 40) throw new Error('GPS number too long');
        }
      },
      int() {
        const v = r.uint();
        return v % 2 ? -(v + 1) / 2 : v / 2;
      },
      bytes(k) {
        if (n + k > a.length) throw new Error('GPS data ends early');
        return a.slice(n, (n += k));
      },
    };
    return r;
  }

  // ---- the curve through a run's points ---------------------------------------------------------------------------
  // T: times; V: the values, `dim` to a point; gap[i]: the car was put somewhere else between points i - 1 and i.
  function slope(T, V, dim, gap, i, c) {
    const before = i > 0 && !gap[i],
      after = i + 1 < T.length && !gap[i + 1],
      a = before ? (V[i * dim + c] - V[(i - 1) * dim + c]) / (T[i] - T[i - 1]) : 0,
      b = after ? (V[(i + 1) * dim + c] - V[i * dim + c]) / (T[i + 1] - T[i]) : 0;
    if (!before) return b;
    if (!after) return a;
    const h0 = T[i] - T[i - 1],
      h1 = T[i + 1] - T[i];
    return (a * h1 + b * h0) / (h0 + h1);
  }
  // The curve's value at t between points i and i + 1; rate: how fast it changes there, per ms.
  function curve(T, V, dim, gap, i, c, t, rate) {
    const h = T[i + 1] - T[i],
      u = (t - T[i]) / h,
      p0 = V[i * dim + c],
      p1 = V[(i + 1) * dim + c],
      m0 = slope(T, V, dim, gap, i, c) * h,
      m1 = slope(T, V, dim, gap, i + 1, c) * h;
    if (rate) return ((6 * u * u - 6 * u) * (p0 - p1) + (3 * u * u - 4 * u + 1) * m0 + (3 * u * u - 2 * u) * m1) / h;
    return (2 * u * u * u - 3 * u * u + 1) * p0 + (u * u * u - 2 * u * u + u) * m0 + (3 * u * u - 2 * u * u * u) * p1 + (u * u * u - u * u) * m1;
  }

  // ---- recording --------------------------------------------------------------------------------------------------
  const recs = new WeakMap(); // car -> its recording
  let recording = false;

  function flagsOf(s) {
    let f = 0;
    for (let i = 0; i < 4; i++) {
      if (!s.wheelContact[i]) continue;
      f |= 1 << i;
      // The game's own test for skid marks.
      if (s.wheelSkidInfo[i] < 0.5 * Math.min(1, Math.abs(s.wheelDeltaRotation[i]) / 0.08) ** 3) f |= F.SKID;
    }
    return f | (s.controls.up ? F.UP : 0) | (s.controls.down ? F.DOWN : 0) | (s.brakeLightEnabled ? F.BRAKE : 0);
  }
  function put(r, s, gap) {
    const p = s.position,
      q = s.quaternion,
      n = r.Q.length;
    // One rotation has two quaternions: the one nearer the last point's keeps the curve short.
    const k = n && q.x * r.Q[n - 4] + q.y * r.Q[n - 3] + q.z * r.Q[n - 2] + q.w * r.Q[n - 1] < 0 ? -1 : 1;
    r.T.push(s.frames);
    r.P.push(p.x, p.y, p.z);
    r.Q.push(k * q.x, k * q.y, k * q.z, k * q.w);
    r.S.push(...s.wheelSuspensionLength, s.steering);
    r.flags.push(flagsOf(s));
    r.gap.push(gap);
  }
  function record(car, s) {
    let r = recs.get(car);
    if (!r) recs.set(car, (r = { T: [], P: [], Q: [], S: [], flags: [], gap: [], veh: [], last: null, finish: null, style: null }));
    if (r.finish != null) return;
    const l = r.last;
    if (l && s.frames <= l.frames) {
      if (!r.T.length || !s.hasStarted) r.last = s;
      return;
    }
    r.last = s;
    if (!s.hasStarted) return;
    if (!r.T.length) put(r, l ?? s, false);
    const end = r.T[r.T.length - 1],
      jumped = l && Math.hypot(s.position.x - l.position.x, s.position.y - l.position.y, s.position.z - l.position.z) > JUMP;
    if (jumped && l.frames > end) put(r, l, false);
    if (s.frames > r.T[r.T.length - 1] && (jumped || s.finishFrames != null || s.frames - end >= EVERY)) put(r, s, !!jumped);
    const v = Math.max(0, VEHICLES.indexOf(self.TM.vehicles?.of?.(car) ?? 'Stadium'));
    if (v != (r.veh[r.veh.length - 1]?.[1] ?? -1)) r.veh.push([r.veh.length ? s.frames : r.T[0], v]);
    if (s.finishFrames != null) r.finish = s.finishFrames;
    r.style ??= car.getCarStyle?.() ?? null;
  }

  // ---- packing a run ----------------------------------------------------------------------------------------------
  // The fewest points whose curve stays within a couple of centimetres and half a degree of every recorded one: starts
  // with one every 400 ms and halves wherever it is off.
  function thin(r) {
    const n = r.T.length,
      keep = new Uint8Array(n);
    let from = 0;
    for (let i = 0; i < n; i++) {
      if (r.gap[i]) from = i;
      if ((i - from) % 40 == 0 || i == n - 1 || r.gap[i + 1]) keep[i] = 1;
    }
    for (let pass = 0; pass < 12; pass++) {
      const at = [];
      for (let i = 0; i < n; i++) keep[i] && at.push(i);
      const T = at.map((i) => r.T[i]),
        gap = at.map((i) => r.gap[i]),
        P = at.flatMap((i) => [r.P[3 * i], r.P[3 * i + 1], r.P[3 * i + 2]]),
        Q = at.flatMap((i) => [r.Q[4 * i], r.Q[4 * i + 1], r.Q[4 * i + 2], r.Q[4 * i + 3]]);
      let more = false;
      for (let k = 0; k + 1 < at.length; k++) {
        if (gap[k + 1] || at[k + 1] - at[k] < 2) continue;
        let off = false;
        for (let i = at[k] + 1; i < at[k + 1] && !off; i++) {
          for (let c = 0; c < 3 && !off; c++) off = Math.abs(curve(T, P, 3, gap, k, c, r.T[i]) - r.P[3 * i + c]) > 0.02;
          for (let c = 0; c < 4 && !off; c++) off = Math.abs(curve(T, Q, 4, gap, k, c, r.T[i]) - r.Q[4 * i + c]) > 0.004;
        }
        if (off) (keep[(at[k] + at[k + 1]) >> 1] = 1), (more = true);
      }
      if (!more) return at;
    }
    const at = [];
    for (let i = 0; i < n; i++) keep[i] && at.push(i);
    return at;
  }
  function pack(r) {
    if (!r || r.T.length < 3) return null;
    const at = thin(r),
      w = writer(),
      t0 = r.T[0],
      end = r.T[r.T.length - 1];
    w.u8(VERSION);
    const style = r.style?.serializeBinary?.() ?? new Uint8Array(0);
    w.u8(style.length);
    w.bytes(style);
    w.uint(t0);
    w.uint(r.finish == null ? 0 : r.finish + 1);
    w.uint(r.veh.length);
    for (const [t, v] of r.veh) w.uint(t - t0), w.u8(v);
    w.uint(at.length);
    at.forEach((i, k) => k && w.uint(r.T[i] - r.T[at[k - 1]]));
    const gaps = at.map((i, k) => (r.gap[i] ? k : -1)).filter((k) => k >= 0);
    w.uint(gaps.length);
    gaps.forEach((g, k) => w.uint(g - (gaps[k - 1] ?? 0)));
    // Each value as how far it is from going on in a straight line from the two points before.
    const column = (V, dim, c, unit, line) => {
      let a = 0,
        b = 0;
      at.forEach((i, k) => {
        const v = Math.round(V[i * dim + c] * unit),
          guess = line && k > 1 ? b + Math.round(((b - a) * (r.T[i] - r.T[at[k - 1]])) / (r.T[at[k - 1]] - r.T[at[k - 2]])) : b;
        w.int(v - guess);
        a = b;
        b = v;
      });
    };
    for (let c = 0; c < 3; c++) column(r.P, 3, c, POS, true);
    for (let c = 0; c < 4; c++) column(r.Q, 4, c, ROT, true);
    for (let c = 0; c < 5; c++) column(r.S, 5, c, c < 4 ? SUSP : STEER, false);
    const runs = [];
    for (let t = t0, i = 0; t <= end; t += GRID) {
      while (i + 1 < r.T.length && r.T[i + 1] <= t) i++;
      const f = r.flags[i],
        l = runs[runs.length - 1];
      l && l[1] == f ? l[0]++ : runs.push([1, f]);
    }
    w.uint(runs.length);
    for (const [k, f] of runs) w.uint(k), w.u8(f);
    const z = new pako.Deflate({ level: 9, raw: true });
    z.push(Uint8Array.from(w.b), true);
    return { raw: z.result };
  }

  const unpacked = new WeakMap();
  // { t0, end, finish, style, veh, T, P, Q, S, gap, flags }, or null if the recording can't be read.
  function data(run) {
    let d = unpacked.get(run);
    if (d === undefined) {
      try {
        d = unpack(run.raw);
      } catch (e) {
        console.warn('GPS run:', e);
        d = null;
      }
      unpacked.set(run, d);
    }
    return d;
  }
  function unpack(raw) {
    const z = new pako.Inflate({ raw: true });
    z.push(raw, true);
    if (z.err || !(z.result instanceof Uint8Array)) throw new Error('not a recording');
    const r = reader(z.result);
    if (r.u8() != VERSION) throw new Error('newer version');
    const style = r.bytes(r.u8()),
      t0 = r.uint(),
      fin = r.uint(),
      veh = [];
    for (let k = r.uint(); k > 0; k--) veh.push([t0 + r.uint(), VEHICLES[r.u8()] ?? 'Stadium']);
    const n = r.uint();
    if (n < 2 || n > MAX_KNOTS) throw new Error('bad length');
    const T = new Float64Array(n),
      gap = new Uint8Array(n);
    T[0] = t0;
    for (let i = 1; i < n; i++) {
      const dt = r.uint();
      if (!(dt > 0)) throw new Error('bad time');
      T[i] = T[i - 1] + dt;
    }
    for (let k = r.uint(), g = 0; k > 0; k--) gap[(g += r.uint())] = 1;
    const column = (V, dim, c, unit, line) => {
      let a = 0,
        b = 0;
      for (let k = 0; k < n; k++) {
        const v = r.int() + (line && k > 1 ? b + Math.round(((b - a) * (T[k] - T[k - 1])) / (T[k - 1] - T[k - 2])) : b);
        V[k * dim + c] = v / unit;
        a = b;
        b = v;
      }
      return V;
    };
    const P = new Float64Array(3 * n),
      Q = new Float64Array(4 * n),
      S = new Float64Array(5 * n);
    for (let c = 0; c < 3; c++) column(P, 3, c, POS, true);
    for (let c = 0; c < 4; c++) column(Q, 4, c, ROT, true);
    for (let c = 0; c < 5; c++) column(S, 5, c, c < 4 ? SUSP : STEER, false);
    const end = T[n - 1],
      flags = new Uint8Array(Math.floor((end - t0) / GRID) + 1);
    for (let k = r.uint(), i = 0; k > 0; k--) {
      const m = r.uint(),
        f = r.u8();
      flags.fill(f, i, (i += m));
    }
    return { t0, end, finish: fin ? fin - 1 : null, style, veh, T, P, Q, S, gap, flags };
  }

  // Where the car is at time t: the last point at or before it.
  function find(d, t) {
    let lo = 0,
      hi = d.T.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      d.T[m] <= t ? (lo = m) : (hi = m - 1);
    }
    return Math.min(lo, d.T.length - 2);
  }
  function place(d, t) {
    t = Math.max(d.t0, Math.min(d.end, t));
    const i = find(d, t);
    // Between a crash and the respawn there is nothing to draw a curve through.
    const v = (V, dim, c) => (d.gap[i + 1] ? V[(t < d.T[i + 1] ? i : i + 1) * dim + c] : curve(d.T, V, dim, d.gap, i, c, t));
    const q = [0, 1, 2, 3].map((c) => v(d.Q, 4, c)),
      len = Math.hypot(...q) || 1,
      vel = [0, 1, 2].map((c) => (d.gap[i + 1] ? 0 : curve(d.T, d.P, 3, d.gap, i, c, t, true) * 1000));
    return { i, t, p: [0, 1, 2].map((c) => v(d.P, 3, c)), q: q.map((x) => x / len), vel };
  }
  const turn = ([x, y, z, w], [a, b, c]) => {
    const tx = 2 * (y * c - z * b),
      ty = 2 * (z * a - x * c),
      tz = 2 * (x * b - y * a);
    return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
  };
  // The run at time t as one of the game's car states.
  function stateAt(d, t) {
    const { i, p, q, vel } = place(d, t),
      u = Math.max(0, Math.min(1, (t - d.T[i]) / (d.T[i + 1] - d.T[i]))),
      mix = (c) => (d.gap[i + 1] ? d.S[5 * i + c] : d.S[5 * i + c] + u * (d.S[5 * (i + 1) + c] - d.S[5 * i + c])),
      f = d.flags[Math.min(d.flags.length - 1, Math.max(0, Math.floor((t - d.t0) / GRID)))] ?? 0,
      up = turn(q, [0, 1, 0]),
      ahead = turn(q, [0, 0, 1]),
      along = vel[0] * ahead[0] + vel[1] * ahead[1] + vel[2] * ahead[2],
      speed = Math.hypot(...vel) * (along < 0 ? -1 : 1),
      susp = [0, 1, 2, 3].map(mix),
      steering = mix(4);
    let vehicle = 'Stadium';
    for (const [at, v] of d.veh) if (at <= t) vehicle = v;
    return {
      frames: Math.round(t),
      speedKmh: 3.6 * speed,
      hasStarted: true,
      finishFrames: null,
      nextCheckpointIndex: 0,
      hasCheckpointToRespawnAt: false,
      position: { x: p[0], y: p[1], z: p[2] },
      quaternion: { x: q[0], y: q[1], z: q[2], w: q[3] },
      collisionImpulses: [],
      wheelContact: HUBS.map((h, k) => {
        if (!(f & (1 << k))) return null;
        const o = turn(q, [h[0], h[1] - susp[k] - RADIUS, h[2]]);
        return { position: { x: p[0] + o[0], y: p[1] + o[1], z: p[2] + o[2] }, normal: { x: up[0], y: up[1], z: up[2] } };
      }),
      wheelSuspensionLength: susp,
      wheelSuspensionVelocity: [0, 0, 0, 0],
      wheelDeltaRotation: [0, 1, 2, 3].map(() => speed / RADIUS / 1000),
      wheelSkidInfo: [0, 1, 2, 3].map(() => (f & F.SKID ? 0 : 1)),
      steering,
      brakeLightEnabled: !!(f & F.BRAKE),
      controls: { up: !!(f & F.UP), down: !!(f & F.DOWN), left: steering > 0.02, right: steering < -0.02, reset: false },
      tmVehicle: vehicle, // tm_vehicles.js dresses the car as this one
    };
  }

  // ---- in the track code ------------------------------------------------------------------------------------------
  // The outer zlib stream of a track code with the track's clips behind it.
  function append(z, track) {
    const clips = of(track);
    if (!clips.length) return z;
    const runs = [...new Set(clips.map((c) => c.run))],
      w = writer();
    w.u8(0); // where Inflate stops
    w.u8(VERSION);
    w.u8(runs.length);
    for (const r of runs) w.u32(r.raw.length), w.bytes(r.raw);
    w.u8(clips.length);
    for (const c of clips) {
      w.u8(runs.indexOf(c.run));
      w.uint(Math.round(c.from));
      w.uint(Math.round(c.to));
      w.u8((c.cam & 3) | (c.respawn ? 4 : 0) | (c.leave ? 8 : 0) | (c.once ? 16 : 0));
      w.u8(c.boxes.length);
      for (const b of c.boxes) w.i16(b[0]), w.i16(b[1]), w.i16(b[2]), w.u8(b[3]), w.u8(b[4]), w.u8(b[5]);
    }
    w.u32(w.b.length);
    w.bytes(MAGIC);
    const out = new Uint8Array(z.length + w.b.length);
    out.set(z);
    out.set(w.b, z.length);
    return out;
  }
  // Gives a track read from this code the clips behind it. fromBase62: the site's own decoder.
  function attach(track, code, fromBase62) {
    if (!track || typeof code != 'string') return track;
    try {
      const a = fromBase62(code.replace(/\s+/g, '').replace(/^(PolyTrackBE1|PolyTrack2|~BE1)/, ''));
      if (!a) return track;
      // Unpacking base62 can leave one spare byte at the end.
      const end = [a.length, a.length - 1].find((e) => MAGIC.every((m, k) => a[e - 3 + k] == m));
      if (!end) return track;
      const len = reader(a.slice(end - 7, end - 3)).u32(),
        start = end - 7 - len;
      if (start < 0) return track;
      const r = reader(a.slice(start, end - 7));
      if (r.u8() != 0 || r.u8() != VERSION) return track;
      const runs = [],
        clips = [];
      for (let k = r.u8(); k > 0; k--) runs.push({ raw: r.bytes(r.u32()) });
      for (let k = r.u8(); k > 0; k--) {
        const run = runs[r.u8()],
          from = r.uint(),
          to = r.uint(),
          f = r.u8(),
          boxes = [];
        for (let b = r.u8(); b > 0; b--) boxes.push([r.i16(), r.i16(), r.i16(), r.u8(), r.u8(), r.u8()]);
        if (run) clips.push({ run, from, to, cam: f & 3, respawn: !!(f & 4), leave: !!(f & 8), once: !!(f & 16), boxes });
      }
      set(track, clips.slice(0, MAX_CLIPS));
    } catch (e) {
      console.warn('GPS:', e); // the track itself is fine
    }
    return track;
  }

  // ---- driving ----------------------------------------------------------------------------------------------------
  const inBox = (b, x, y, z) => x >= b[0] * SIZE && x < (b[0] + b[3]) * SIZE && y >= b[1] * SIZE && y < (b[1] + b[4]) * SIZE && z >= b[2] * SIZE && z < (b[2] + b[5]) * SIZE;

  // The race on screen: { car, view, o (what frame() last got), clips, inside: clips the car is in, done: clips it has set
  // off, want: the clip to start, over: stop the one playing }.
  let race = null;
  let play = null; // { clip, d, car, cam, back, t, near }
  let hud = null;

  // Every physics frame of every car (VisualCar.setCarState).
  function state(car, s) {
    if (!race || car !== race.car || !s?.position) return;
    try {
      if (recording) record(car, s);
      if (race.clips.length) watch(s);
    } catch (e) {
      console.warn('GPS off:', e);
      race.clips = [];
      race.over = true;
    }
  }
  function watch(s) {
    if (s.finishFrames != null) return void (race.over = !!play), (race.want = null);
    if (!s.hasStarted) return;
    if (s.controls?.reset && play?.clip.respawn) race.over = true;
    const p = s.position;
    for (const c of race.clips) {
      const now = c.boxes.some((b) => inBox(b, p.x, p.y, p.z));
      if (now == race.inside.has(c)) continue;
      if (!now) {
        race.inside.delete(c);
        if (c.leave) {
          if (play?.clip === c) race.over = true;
          if (race.want === c) race.want = null;
        }
        continue;
      }
      race.inside.add(c);
      if ((c.once && race.done.has(c)) || play?.clip === c) continue;
      race.done.add(c);
      race.want = c;
      race.over = false;
    }
  }

  // Once per drawn frame. o: { car: the player's, view: the renderer context, data: the track, dt: seconds the race went on,
  // paused, make(): a car that isn't simulated }.
  function frame(o) {
    try {
      if (race?.car !== o.car) {
        stop();
        race = { car: o.car, clips: of(o.data).filter((c) => c.boxes.length && data(c.run)), inside: new Set(), done: new Set(), want: null, over: false };
      }
      race.view = o.view;
      if (play && (race.over || o.view.camera !== play.cam)) stop();
      race.over = false;
      if (race.want) {
        const c = race.want;
        race.want = null;
        start(c, o);
      }
      if (play) step(o);
    } catch (e) {
      console.warn('GPS off:', e);
      stop();
      if (race) race.clips = [];
    }
  }

  function start(clip, o) {
    stop();
    // Not over the free camera.
    if (o.view.camera !== o.car.cameraOrbit && o.view.camera !== o.car.cameraCockpit) return;
    const d = data(clip.run),
      from = Math.max(d.t0, Math.min(d.end, clip.from)),
      car = o.make();
    play = { clip, d, car, back: o.view.camera, t: from, to: Math.max(from, Math.min(d.end, clip.to)), at: from };
    try {
      car.setCarStyle(d.style.length ? o.car.getCarStyle().constructor.deserializeBinary(d.style) : o.car.getCarStyle());
    } catch {}
    car.setCarState(stateAt(d, from), true);
    play.cam = clip.cam == 1 ? car.cameraCockpit : car.cameraOrbit;
    o.view.setCamera(play.cam);
    showHud(clip);
  }
  function step(o) {
    const { d, car } = play;
    play.t += o.dt * 1000;
    if (play.t >= play.to) return stop();
    // In steps of 10 ms, which the game's smoke and sounds go by.
    while (play.at + EVERY < play.t) car.setCarState(stateAt(d, (play.at += EVERY)), false);
    car.setCarState(stateAt(d, (play.at = play.t)), false);
    car.audioVolume = o.paused ? 0 : 1;
    car.update(o.dt);
    car.updateCameras(o.dt);
    // Two cars in one place (a GPS from the start, set off at the start) would flicker through each other.
    const near = car.getPosition().distanceTo(o.car.getPosition()) < 4;
    if (near != play.near) o.car.setVisible(!(play.near = near));
    hud.time.textContent = clock(play.t);
  }
  function stop() {
    if (!play) return;
    const p = play;
    play = null;
    if (race) race.over = false;
    if (p.near) race?.car.setVisible(true);
    if (race?.view?.camera === p.cam) race.view.setCamera(p.back);
    p.car.dispose();
    hud?.box.remove();
  }

  const clock = (ms) => Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
  function showHud(clip) {
    if (!hud) {
      const css = document.createElement('style');
      css.textContent = `
.be-gps-hud { position: fixed; left: 50%; top: 14%; z-index: 1; transform: translateX(-50%); display: flex; align-items: baseline; gap: 16px; padding: 6px 28px 8px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  font-size: 28px; font-style: italic; color: var(--text-color); background-color: var(--surface-color); pointer-events: none; white-space: nowrap; }
.be-gps-hud > .be-gps-time { font-size: 22px; font-variant-numeric: tabular-nums; }
.be-gps-hud > .be-gps-tip { font-size: 18px; opacity: 0.8; }
`;
      document.head.appendChild(css);
      const box = document.createElement('div');
      box.className = 'be-gps-hud';
      box.innerHTML = 'GPS<span class="be-gps-time"></span><span class="be-gps-tip"></span>';
      hud = { box, time: box.children[0], tip: box.children[1] };
    }
    hud.tip.textContent = clip.respawn ? 'Respawn to go back to your car' : 'Restart to go back to your car';
    hud.time.textContent = '';
    document.body.appendChild(hud.box);
  }

  return {
    MAX_CLIPS,
    MAX_BOXES,
    SIZE,
    of,
    set,
    use: (p) => (pako = p),
    append,
    attach,
    data,
    place,
    stateAt,
    clock,
    state,
    frame,
    stop,
    // The race is gone.
    close() {
      stop();
      race = null;
    },
    // Test runs (tm_tools.js): every run driven while this is on is recorded, and pack makes one a clip's run.
    recording: (on) => (recording = !!on),
    recordingOf: (car) => recs.get(car) ?? null,
    pack,
    // For tests.
    now: () => ({ playing: !!play, t: play?.t ?? null, clip: play ? race.clips.indexOf(play.clip) : null, own: !!race && (race.view?.camera === race.car.cameraOrbit || race.view?.camera === race.car.cameraCockpit), car: play?.car ?? null, player: race?.car ?? null }),
  };
})();
