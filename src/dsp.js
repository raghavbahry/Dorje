// Dorje sound engine. Every sound is computed live from physical models; there are no recordings.
// Runs unchanged in an AudioWorklet (live), a Worker (export) and Node (measurement).
const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const lvl = v => Math.pow(clamp(v, 0, 100) / 100, 1.7);

const DEFAULTS = {
  vol: 80, out: 0, drift: 30, soft: 0, sess: 100,
  bowlOn: 1, bowlLvl: 75, bowlMode: 0, root: 110, set: 0, pace: 9, human: 45, together: 1, order: 0,
  mallet: 25, force: 60, ring: 34, wob: 1.1, wobDepth: 70, bright: 45, rimSpeed: 0.5, water: 0,
  b1: 1, b2: 1, b3: 1, b4: 1, b5: 1, b6: 1, b7: 1, t1: 0, t2: 0, t3: 0, t4: 0, t5: 0, t6: 0, t7: 0,
  g1: 80, g2: 80, g3: 80, g4: 80, g5: 80, g6: 80, g7: 80,
  gongOn: 0, gongLvl: 65, gongHz: 48, gongPace: 45, gongBloom: 55, gongRing: 24,
  tingOn: 0, tingLvl: 40, tingHz: 2100, tingPace: 30, tingBeat: 5,
  room: 45, roomMix: 35, roomTone: 50,
  aOn: 0, aLvl: 65, aH: 18, aFlow: 60, aLand: 0, aDist: 15, aWall: 0, aWeight: 55, aSpray: 45, aBub: 50, aSurge: 35, aWide: 75, aPan: 0,
  bOn: 0, bLvl: 50, bH: 4, bFlow: 25, bLand: 1, bDist: 10, bWall: 0, bWeight: 35, bSpray: 45, bBub: 60, bSurge: 30, bWide: 40, bPan: 35,
  rainOn: 0, rainLvl: 60, rainHeavy: 45, rainDrop: 45, rainLand: 0, rainIn: 0, rainGust: 35, rainNear: 45,
  thOn: 0, thLvl: 90, thEvery: 40, thDist: 1.2, thVary: 45, thPower: 80, thShake: 85, thCrack: 55, thRoll: 60, thLand: 2, thDuck: 45,
  windOn: 0, windLvl: 50, windForce: 45, windHowl: 35, windGust: 50, windFlags: 0,
  strOn: 0, strLvl: 50, strSize: 35, strBub: 60,
  dripOn: 0, dripLvl: 45, dripPace: 35, dripTone: 50,
  bugOn: 0, bugLvl: 30, bugMany: 40, bugHz: 4300,
  fireOn: 0, fireLvl: 45, fireCrack: 50, fireSize: 45,
  humOn: 0, humLvl: 50, humHz: 48, humTone: 35
};
const STEP_KEYS = new Set(['out', 'bowlOn', 'bowlMode', 'set', 'together', 'order', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'gongOn', 'tingOn', 'aOn', 'bOn', 'aLand', 'bLand', 'rainOn', 'rainLand', 'thOn', 'thLand', 'windOn', 'strOn', 'dripOn', 'bugOn', 'fireOn', 'humOn', 'thEvery', 'thDist', 'pace', 'gongPace', 'tingPace']);

// values that should glide by ratio, not by difference, when a timeline moves them
const RATIO = new Set(['thDist', 'thEvery', 'pace', 'gongPace', 'tingPace', 'root', 'ring', 'aH', 'bH', 'gongHz', 'humHz']);

const SETS = [
  [1, 1.124, 1.262, 1.497, 1.689, 2.004, 2.251],            // old hand-beaten set, slightly off the piano
  [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8],           // seven notes
  [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4],                // pentatonic
  [1, 3 / 2, 2, 9 / 4, 3, 4, 9 / 2],                        // fifths and octaves
  [1, 9 / 8, 6 / 5, 3 / 2, 8 / 5, 2, 12 / 5],               // night minor
  [1, 16 / 15, 5 / 4, 4 / 3, 3 / 2, 8 / 5, 15 / 8],         // Bhairav
  [1, 1.045, 1.5, 1.568, 2, 2.09, 3],                       // close pairs
  [1, 285 / 174, 396 / 174, 528 / 174, 639 / 174, 741 / 174, 852 / 174]  // solfeggio numbers
];

class Rng {
  constructor(s) { this.s = (s | 0) || 1234567; for (let i = 0; i < 8; i++) this.u(); }
  u() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return (x >>> 0) / 4294967296; }
  bi() { return this.u() * 2 - 1; }
  r(a, b) { return a + (b - a) * this.u(); }
  n() { return (this.u() + this.u() + this.u() + this.u() - 2) * 1.732; }
}

// state-variable filter: bp has unit gain at its centre
class Svf {
  constructor(sr) { this.sr = sr; this.a = 0; this.b = 0; this.set(1000, 0.7); }
  set(f, q) {
    const g = Math.tan(Math.PI * clamp(f, 5, this.sr * 0.46) / this.sr);
    this.k = 1 / q; this.g1 = 1 / (1 + g * (g + this.k)); this.g2 = g * this.g1; this.g3 = g * this.g2;
  }
  lp(x) { const v3 = x - this.b, v1 = this.g1 * this.a + this.g2 * v3, v2 = this.b + this.g2 * this.a + this.g3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; return v2; }
  bp(x) { const v3 = x - this.b, v1 = this.g1 * this.a + this.g2 * v3, v2 = this.b + this.g2 * this.a + this.g3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; return v1 * this.k; }
  hp(x) { const v3 = x - this.b, v1 = this.g1 * this.a + this.g2 * v3, v2 = this.b + this.g2 * this.a + this.g3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; return x - this.k * v1 - v2; }
}
// gain that brings band-passed / low-passed white noise (uniform -1..1) to unit rms
const normBp = (sr, f, q) => 1 / Math.sqrt((1 / 3) * clamp((Math.PI / 2) * (f / q) / (sr / 2), 1e-5, 1));
const normLp = (sr, f) => 1 / Math.sqrt((1 / 3) * clamp(1.11 * f / (sr / 2), 1e-5, 1));

// slow smooth random, about -1..1, stepped once per block
class Wander {
  constructor(rng, rate, dt) { this.rng = rng; this.dt = dt; this.rate = rate; this.a = rng.bi(); this.b = rng.bi(); this.t = rng.u(); }
  step(rate) { this.t += (rate || this.rate) * this.dt; while (this.t >= 1) { this.t -= 1; this.a = this.b; this.b = this.rng.bi(); } const t = this.t, s = t * t * (3 - 2 * t); return this.a + (this.b - this.a) * s; }
}

// ringing metal: each mode is a pair of close frequencies, which is what makes a bowl wobble
class Modal {
  constructor(sr, rng, ratios, falls, weights) {
    this.sr = sr; this.n = ratios.length; this.rat = ratios; this.falls = falls; this.w = weights;
    const m = this.n * 2;
    this.re = new Float64Array(m); this.im = new Float64Array(m); this.cr = new Float64Array(m); this.ci = new Float64Array(m); this.wt = new Float64Array(m);
    this.gl = new Float64Array(m); this.gr = new Float64Array(m);
    this.jit = ratios.map((_, k) => k ? 1 + rng.bi() * 0.012 : 1);
    this.det = ratios.map((_, k) => k ? rng.r(0.7, 1.7) : 1);
    this.pulse = 0; this.plen = 1; this.pf = 0; this.alive = 0; this.f0 = 0; this.pan = 0; this.sing = 0; this.rot = rng.u(); this.env = 0; this.tone = 0.5;
  }
  tune(f0, beat, t60, depth, tone, mallet) {
    const sr = this.sr; this.f0 = f0;
    for (let k = 0; k < this.n; k++) {
      const f = f0 * this.rat[k] * this.jit[k], d = beat * this.det[k] * 0.5, dec = Math.pow(10, -3 / (Math.max(0.15, t60 * this.falls[k]) * sr));
      const ok = f < sr * 0.42 ? 1 : 0, wt = this.w[k] * Math.pow(0.25 + tone * 1.5, k * 0.55) * ok;
      for (let s = 0; s < 2; s++) {
        const j = k * 2 + s, w = TAU * (f + (s ? d : -d)) / sr;
        this.cr[j] = Math.cos(w) * dec; this.ci[j] = Math.sin(w) * dec; this.wt[j] = wt * (s ? depth : 1);
        const p = clamp(this.pan + (s ? 0.28 : -0.28), -1, 1), a = (p + 1) * Math.PI / 4; this.gl[j] = Math.cos(a); this.gr[j] = Math.sin(a);
      }
    }
  }
  hit(force, mallet) {   // felt stays in contact for longer, which mutes the overtones by itself
    const ms = lerp(2.4, 0.18, Math.pow(mallet, 0.5)); this.plen = Math.max(4, ms * 0.001 * this.sr); this.pulse = 0; this.pf = force * (TAU / 4) / this.plen; this.hitting = true; this.alive = 1;
  }
  render(L, R, n) {
    if (!this.alive) return;
    const m = this.n * 2, re = this.re, im = this.im;
    let e = null;
    if (this.hitting) { e = Modal.ex; for (let i = 0; i < n; i++) { const t = this.pulse + i; e[i] = t < this.plen ? Math.sin(Math.PI * t / this.plen) * this.pf : 0; } this.pulse += n; if (this.pulse >= this.plen) this.hitting = false; }
    let tot = 0;
    for (let j = 0; j < m; j++) {
      const wt = this.wt[j]; let a = re[j], b = im[j];
      if (!e && a * a + b * b < 1e-14) { re[j] = 0; im[j] = 0; continue; }
      const cr = this.cr[j], ci = this.ci[j], gl = this.gl[j], gr = this.gr[j];
      if (e && wt) for (let i = 0; i < n; i++) { const x = a * cr - b * ci + e[i] * wt; b = a * ci + b * cr; a = x; L[i] += b * gl; R[i] += b * gr; }
      else for (let i = 0; i < n; i++) { const x = a * cr - b * ci; b = a * ci + b * cr; a = x; L[i] += b * gl; R[i] += b * gr; }
      re[j] = a; im[j] = b; tot += a * a + b * b;
    }
    this.env = Math.sqrt(tot);
    if (tot < 1e-13 && !this.sing && !this.hitting) this.alive = 0;
  }
  // rubbing the rim: feed the lowest modes until they hold a level, with the pattern turning under the stick
  rub(target, dt, rotSpeed, rng) {
    this.rot += rotSpeed * dt; if (this.rot > 1) this.rot -= 1;
    if (target > 0) {
      this.alive = 1; const lim = this.n > 1 ? 2 : 1;
      for (let k = 0; k < lim; k++) for (let s = 0; s < 2; s++) {
        const j = k * 2 + s; let a = this.re[j], b = this.im[j], mag = Math.sqrt(a * a + b * b);
        const turn = this.br ? 0.85 : 0.62 + 0.38 * Math.cos(TAU * (this.rot * 2 + s * 0.5)), goal = target * (k ? 0.16 : 1) * turn * (s ? 0.8 : 1);
        if (mag < 1e-5) { this.re[j] += 2e-5 * rng.bi(); this.im[j] += 2e-5; mag = 2e-5; a = this.re[j]; b = this.im[j]; }
        if (mag < goal) { const g = 1 + Math.min(0.012, 0.9 * dt * (goal - mag) / mag); this.re[j] = a * g; this.im[j] = b * g; }
      }
    }
    this.sing = target > 0 ? 1 : 0;
  }
}
Modal.ex = new Float64Array(256);

// a pool of short decaying tones: bubbles, plinks and drops
class Blips {
  constructor(sr, rng, max) {
    this.sr = sr; this.rng = rng; this.max = max; const F = () => new Float64Array(max);
    this.a = F(); this.re = F(); this.im = F(); this.f = F(); this.up = F(); this.dc = F(); this.pl = F(); this.pr = F(); this.at = new Int32Array(max); this.k = 0; this.live = 0;
  }
  add(f, tau, amp, pan, rise, at) {
    if (f > this.sr * 0.42) return; let j = -1;
    for (let t = 0; t < this.max; t++) { const q = (this.k + t) % this.max; if (this.a[q] === 0) { j = q; break; } }
    if (j < 0) return; this.k = j + 1; const p = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
    this.a[j] = amp; this.re[j] = 1; this.im[j] = 0; this.f[j] = f; this.up[j] = rise; this.dc[j] = Math.exp(-1 / (tau * this.sr)); this.pl[j] = Math.cos(p); this.pr[j] = Math.sin(p); this.at[j] = at | 0;
  }
  bubble(r, amp, pan, rise, at) { const d = 0.13 / r + 0.0072 * Math.pow(r, -1.5); this.add(3 / r, 1 / d, amp, pan, rise * d, at); }
  render(L, R, n, g) {
    let live = 0;
    for (let j = 0; j < this.max; j++) {
      let a = this.a[j]; if (a === 0) continue; live++;
      const w = TAU * this.f[j] / this.sr, c = Math.cos(w), s = Math.sin(w), dc = this.dc[j], pl = this.pl[j] * g, pr = this.pr[j] * g; let x = this.re[j], y = this.im[j], i = this.at[j]; this.at[j] = 0;
      for (; i < n; i++) { const t = x * c - y * s; y = x * s + y * c; x = t; const o = y * a; a *= dc; L[i] += o * pl; R[i] += o * pr; }
      this.re[j] = x; this.im[j] = y; this.f[j] *= 1 + this.up[j] * n / this.sr; this.a[j] = Math.abs(a) < 2e-5 || this.f[j] > this.sr * 0.42 ? 0 : a;
    }
    this.live = live;
  }
}

// how the water sounds when it lands
//                    low   mid   hi    midF  hiF   slap  slapF  slapQ bub   bubR   lp     r1   r2   r3   res
const LAND = [
  /* deep pool   */ [1.00, 0.62, 0.34, 430, 4300, 0.06, 900, 0.8, 1.00, 1.00, 10000, 200, 400, 800, 0],
  /* stone slab  */ [0.45, 0.70, 0.72, 1050, 6200, 0.62, 2500, 0.9, 0.10, 0.60, 15000, 700, 1500, 2900, 0.10],
  /* broken rock */ [0.70, 0.95, 0.55, 760, 5000, 0.50, 1400, 0.8, 0.45, 0.85, 12500, 420, 980, 1900, 0.16],
  /* down a wall */ [0.18, 0.42, 0.62, 900, 3800, 0.07, 1800, 0.7, 0.50, 0.55, 8500, 300, 700, 1500, 0],
  /* hard floor  */ [0.32, 0.48, 0.95, 1500, 7800, 0.95, 3800, 1.0, 0.03, 0.50, 17000, 1200, 2300, 4700, 0.14],
  /* mud         */ [0.95, 0.55, 0.05, 260, 1600, 0.70, 210, 1.3, 0.34, 2.10, 1300, 95, 160, 270, 0.40],
  /* moss        */ [0.50, 0.62, 0.17, 540, 2600, 0.30, 620, 0.8, 0.22, 0.90, 3000, 200, 380, 700, 0.05],
  /* wood deck   */ [0.50, 0.50, 0.38, 640, 4200, 0.45, 1100, 1.0, 0.04, 0.70, 7500, 135, 290, 610, 0.75]
];

class Fall {
  constructor(sr, rng, dt) {
    this.sr = sr; this.rng = rng; this.s = [rng.u() * 2e9 | 1, rng.u() * 2e9 | 1]; this.g = [rng.u() * 2e9 | 1, rng.u() * 2e9 | 1];
    const S = () => [new Svf(sr), new Svf(sr)];
    this.low = S(); this.low2 = S(); this.sub = S(); this.mid = S(); this.hi = S(); this.slap = S(); this.r1 = S(); this.r2 = S(); this.r3 = S(); this.lp = S(); this.lp2 = S();
    this.bub = new Blips(sr, rng, 56);
    this.mods = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new Wander(rng, [0.35, 1.7, 3.1, 7, 9, 13, 0.12, 0.7][i], dt));
    this.t = null; this.amp = 0; this.gp = new Float64Array(12); this.bl = new Float64Array(256); this.br = new Float64Array(256); this.level = 0;
  }
  render(L, R, sendL, sendR, n, dt, on, p) {
    const target = on ? lvl(p.lv) : 0; this.amp += (target - this.amp) * Math.min(1, dt * 1.6);
    if (this.amp < 2e-4 && !on) { this.level = 0; return; }
    const src = LAND[p.land] || LAND[0]; if (!this.t) this.t = src.slice();
    const T = this.t, gl = Math.min(1, dt * 5); for (let i = 0; i < T.length; i++) T[i] += (src[i] - T[i]) * gl;
    const sr = this.sr, flow = clamp(p.flow / 100, 0, 1), H = clamp(p.h, 0.5, 150), v = Math.sqrt(2 * 9.81 * H), hN = clamp(Math.log(H / 0.5) / Math.log(300), 0, 1);
    const far = p.dist / 100, wall = p.wall / 100, surge = p.surge / 100, m = this.mods;
    // clumps: tall falls break up in the air and land in pulses
    const clump = surge * (0.25 + 0.75 * hN), a0 = m[0].step(0.18 + 0.3 * (1 - hN)), a1 = m[1].step(1.1 + 1.4 * (1 - hN)), a2 = m[2].step(), a3 = m[3].step(), a4 = m[4].step(), a5 = m[5].step(), a6 = m[6].step(), a7 = m[7].step();
    const big = clump * (0.32 * a0 + 0.30 * a1 + 0.18 * a7), body = Math.max(0.15, 1 + big + clump * 0.22 * a2);
    const fl = clamp(210 * Math.pow(H / 3, -0.32) * (1.25 - 0.4 * flow), 48, 260), dens = 25 * Math.pow(900, flow) * (0.6 + 0.8 * hN), pg = Math.min(0.5, dens / sr);
    const noisy = clamp((flow - 0.04) * 2.1, 0.02, 1), loud = (0.22 + 0.78 * Math.pow(flow, 0.8)) * (0.55 + 0.45 * hN);
    const wL = (0.18 + p.weight / 100 * 1.65) * (0.35 + 0.65 * flow) * (0.4 + 0.9 * hN), wS = p.spray / 100 * 1.7 * (0.6 + 0.5 * hN);
    const midF = T[3] * lerp(1.35, 0.75, flow), hiF = T[4] * lerp(1.12, 0.9, flow);
    const cut = clamp(T[10] * Math.pow(0.08, far * 0.9) * Math.pow(0.02, wall * 0.95), 110, sr * 0.45);
    const gn = this.gp, base = 0.135 * this.amp * loud * lerp(1, 0.42, far) * lerp(1, 1.25, wall);
    const G = [T[0] * wL * noisy * body, T[0] * wL * 0.9 * clamp((H - 6) / 40, 0, 1) * flow * Math.max(0.1, 1 + clump * (0.7 * a1 + 0.4 * a2)), T[1] * noisy * (1 + 0.6 * big + clump * 0.15 * a3) * 0.9, T[2] * wS * (0.2 + 0.8 * noisy) * (1 + 0.4 * big + 0.12 * a4), T[5] * (1.15 - 0.55 * flow) * (0.65 + 0.6 * hN) * (1 + 0.5 * big + 0.2 * a5), T[14] * (0.9 - 0.3 * flow) * (1 + 0.6 * big)];
    const grN = 1 / Math.sqrt(pg * 0.42);  // heavy-tailed grains, unit rms
    const N = [normLp(sr, fl), normBp(sr, 52, 0.9), normBp(sr, midF, 0.45), normBp(sr, hiF, 0.5), 0.577 * normBp(sr, T[6], T[7]) * grN, 0.577 * normBp(sr, T[12], 3) * grN];
    const pan = clamp(p.pan / 100, -1, 1), wide = p.wide / 100 * (1 - 0.6 * far) * (1 - 0.5 * wall), pa = (pan * 0.8 + 1) * Math.PI / 4, pL = Math.cos(pa) * 1.414, pR = Math.sin(pa) * 1.414;
    const bl = this.bl, br = this.br; bl.fill(0, 0, n); br.fill(0, 0, n);
    for (let c = 0; c < 2; c++) {
      this.low[c].set(fl, 0.75); this.low2[c].set(fl * 2.4, 0.6); this.sub[c].set(52 - 14 * hN, 0.9); this.mid[c].set(midF, 0.45); this.hi[c].set(hiF, 0.5); this.slap[c].set(T[6], T[7]);
      this.r1[c].set(T[11], 4); this.r2[c].set(T[12], 5); this.r3[c].set(T[13], 5); this.lp[c].set(cut, 0.6); this.lp2[c].set(Math.min(sr * 0.45, cut * 1.6), 0.6);
      let x = this.s[c] | 0, y = this.g[c] | 0; const o = c ? br : bl, th = pg * 4294967296;
      const lo = this.low[c], l2 = this.low2[c], sb = this.sub[c], md = this.mid[c], hh = this.hi[c], sl = this.slap[c], r1 = this.r1[c], r2 = this.r2[c], r3 = this.r3[c], hasRes = T[14] > 0.01;
      const off = c * 6; let g0 = gn[off], g1 = gn[off + 1], g2 = gn[off + 2], g3 = gn[off + 3], g4 = gn[off + 4], g5 = gn[off + 5];
      const e0 = G[0] * N[0], e1 = G[1] * N[1], e2 = G[2] * N[2], e3 = G[3] * N[3], e4 = G[4] * N[4], e5 = G[5] * N[5], d0 = (e0 - g0) / n, d1 = (e1 - g1) / n, d2 = (e2 - g2) / n, d3 = (e3 - g3) / n, d4 = (e4 - g4) / n, d5 = (e5 - g5) / n;
      const mix = noisy, gk = 0.6 * grN * (1 - noisy) + 0.25 * grN * noisy;
      for (let i = 0; i < n; i++) {
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const w = x * 4.6566129e-10; let gr = 0;
        y ^= y << 13; y ^= y >>> 17; y ^= y << 5; if ((y >>> 0) < th) { const q = Math.abs(w); gr = (w < 0 ? -1 : 1) * (0.12 + 1.7 * q * q * q); }
        g0 += d0; g1 += d1; g2 += d2; g3 += d3; g4 += d4; g5 += d5;
        let s = l2.lp(lo.lp(w)) * g0 + sb.bp(w) * g1 + md.bp(w * mix + gr * gk) * g2 + hh.bp(w * mix + gr * gk) * g3 + sl.bp(gr) * g4;
        if (hasRes) s += (r1.bp(gr) * 1.5 + r2.bp(gr) + r3.bp(gr) * 0.6) * g5;
        o[i] = s;
      }
      gn[off] = e0; gn[off + 1] = e1; gn[off + 2] = e2; gn[off + 3] = e3; gn[off + 4] = e4; gn[off + 5] = e5; this.s[c] = x; this.g[c] = y;
    }
    // bubbles, sized by what the water lands in
    const bg = T[8] * (p.bub / 50), rate = (18 + 420 * Math.pow(flow, 0.9)) * clamp(bg, 0, 2), rng = this.rng; let k = rate * n / sr; k = Math.floor(k) + (rng.u() < k % 1 ? 1 : 0);
    if (bg > 0.01) for (let i = 0; i < k; i++) { const u = rng.u(), r = 0.0006 * Math.pow(16 * (0.6 + 0.6 * hN), Math.pow(u, 1.25)) * T[9]; this.bub.bubble(r, 0.5 + 1.8 * Math.pow(rng.u(), 3), rng.bi() * wide, 0.02 + 0.1 * rng.u(), rng.u() * n); }
    this.bub.render(bl, br, n, 0.62 * Math.sqrt(clamp(bg, 0, 2)) * lerp(1.25, 0.5, flow));
    let pk = 0; const ws = 0.5 * (1 - wide), send = 0.12 + 0.3 * far;
    for (let i = 0; i < n; i++) {
      const a = bl[i], b = br[i], l = this.lp2[0].lp(this.lp[0].lp(a + (b - a) * ws)) * base * pL, r = this.lp2[1].lp(this.lp[1].lp(b + (a - b) * ws)) * base * pR;
      L[i] += l; R[i] += r; sendL[i] += l * send; sendR[i] += r * send; const q = l * l + r * r; if (q > pk) pk = q;
    }
    this.level += (Math.sqrt(pk) - this.level) * 0.2;
  }
}

//                 f1   f2    f3    q    g1   g2   g3   hiss hissF lp     drum drop bubble dropTau
const RAIN = [
  /* leaves    */ [780, 1900, 3900, 1.0, 0.9, 0.8, 0.45, 0.42, 4600, 7500, 0.10, 0.8, 0, 0.0030],
  /* tin roof  */ [540, 1240, 2650, 6.0, 0.9, 0.9, 0.55, 0.28, 5200, 9500, 0.55, 1.0, 0, 0.0220],
  /* window    */ [1500, 3100, 5600, 2.2, 0.5, 0.8, 0.6, 0.22, 6500, 10500, 0.12, 1.0, 0, 0.0040],
  /* tent      */ [230, 480, 1050, 1.4, 1.1, 0.9, 0.4, 0.10, 2600, 3000, 0.50, 1.0, 0, 0.0075],
  /* courtyard */ [2100, 4300, 7200, 0.8, 0.6, 0.8, 0.6, 0.70, 6800, 14000, 0.10, 0.7, 0.10, 0.0018],
  /* pond      */ [1100, 2600, 5200, 0.9, 0.25, 0.35, 0.3, 0.55, 5600, 11000, 0.06, 0.15, 1.0, 0.0030],
  /* umbrella  */ [380, 860, 1750, 2.4, 1.0, 1.0, 0.5, 0.18, 4200, 5200, 0.35, 1.0, 0, 0.0085]
];

class Rain {
  constructor(sr, rng, dt) {
    this.sr = sr; this.rng = rng; this.s = [rng.u() * 2e9 | 1, rng.u() * 2e9 | 1]; this.g = [rng.u() * 2e9 | 1, rng.u() * 2e9 | 1]; const S = () => [new Svf(sr), new Svf(sr)];
    this.a = S(); this.b = S(); this.c = S(); this.h = S(); this.d = S(); this.lp = S(); this.lp2 = S(); this.hp = S(); this.drops = new Blips(sr, rng, 40);
    this.w = [new Wander(rng, 0.09, dt), new Wander(rng, 0.4, dt), new Wander(rng, 5, dt), new Wander(rng, 5, dt)]; this.t = null; this.amp = 0; this.bl = new Float64Array(256); this.br = new Float64Array(256); this.gp = new Float64Array(5); this.level = 0;
  }
  render(L, R, sL, sR, n, dt, on, p) {
    this.amp += ((on ? lvl(p.rainLvl) : 0) - this.amp) * Math.min(1, dt * 1.6); if (this.amp < 2e-4 && !on) { this.level = 0; return; }
    const src = RAIN[p.rainLand] || RAIN[0]; if (!this.t) this.t = src.slice(); const T = this.t, gl = Math.min(1, dt * 5); for (let i = 0; i < T.length; i++) T[i] += (src[i] - T[i]) * gl;
    const sr = this.sr, gust = p.rainGust / 100, gm = 1 + gust * (0.45 * this.w[0].step() + 0.25 * this.w[1].step()), hv = clamp(p.rainHeavy / 100 * (0.7 + 0.3 * gm) , 0, 1), dz = p.rainDrop / 100, inn = p.rainIn / 100, near = p.rainNear / 100;
    const dens = 70 * Math.pow(300, hv), pg = Math.min(0.5, dens / sr), grN = 1 / Math.sqrt(pg * 0.42), sz = lerp(1.35, 0.72, dz), loud = (0.2 + 0.8 * Math.pow(hv, 0.8)) * gm;
    const cut = clamp(T[9] * Math.pow(0.05, inn * 0.95), 180, sr * 0.45), q = T[3], N = 0.577 * grN;
    const G = [T[4] * N * normBp(sr, T[0] * sz, q), T[5] * N * normBp(sr, T[1] * sz, q), T[6] * N * normBp(sr, T[2] * sz, q), T[7] * Math.pow(hv, 1.2) * 1.5 * normBp(sr, T[8], 0.5), T[10] * (0.4 + dz) * N * normLp(sr, 170) * 1.0];
    const base = 0.115 * this.amp * loud, bl = this.bl, br = this.br; bl.fill(0, 0, n); br.fill(0, 0, n); const gp = this.gp, th = pg * 4294967296;
    for (let c = 0; c < 2; c++) {
      const A = this.a[c], B = this.b[c], C = this.c[c], Hh = this.h[c], D = this.d[c]; A.set(T[0] * sz * (c ? 1.05 : 0.96), q); B.set(T[1] * sz * (c ? 0.97 : 1.04), q); C.set(T[2] * sz, q); Hh.set(T[8], 0.5); D.set(170, 0.8); this.lp[c].set(cut, 0.6); this.lp2[c].set(Math.min(sr * 0.45, cut * 1.5), 0.6);
      let x = this.s[c] | 0, y = this.g[c] | 0; const o = c ? br : bl, fl = 1 + 0.1 * this.w[2 + c].step();
      for (let i = 0; i < n; i++) {
        x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const w = x * 4.6566129e-10; let gr = 0; y ^= y << 13; y ^= y >>> 17; y ^= y << 5; if ((y >>> 0) < th) { const k = Math.abs(w); gr = (w < 0 ? -1 : 1) * (0.12 + 1.7 * k * k * k); }
        o[i] = (A.bp(gr) * G[0] + B.bp(gr) * G[1] + C.bp(gr) * G[2] + Hh.bp(w) * G[3] + D.lp(gr) * G[4]) * fl;
      }
      this.s[c] = x; this.g[c] = y;
    }
    // the drops close to you
    const rng = this.rng, rate = near * (3 + 46 * hv); let k = rate * n / sr; k = Math.floor(k) + (rng.u() < k % 1 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const amp = (0.3 + 1.1 * Math.pow(rng.u(), 3)) * (0.6 + dz), pan = rng.bi() * 0.95, at = rng.u() * n;
      if (rng.u() < T[12]) this.drops.bubble(0.0009 * Math.pow(5.5, rng.u()) * (0.7 + dz), amp * 1.5, pan, 0.03 + 0.1 * rng.u(), at);
      else { const f = [T[0], T[1], T[2]][rng.u() * 3 | 0] * sz * rng.r(0.8, 1.3); this.drops.add(f, T[13] * rng.r(0.6, 1.4), amp * T[11], pan, 0, at); if (T[13] > 0.015) this.drops.add(f * 2.76, T[13] * 0.5, amp * 0.5, pan, 0, at); }
    }
    this.drops.render(bl, br, n, 1.2 / Math.sqrt(0.4 + loud)); let pk = 0; const snd = 0.1 + 0.25 * inn, up = lerp(1, 1.5, inn);
    for (let i = 0; i < n; i++) { const l = this.lp2[0].lp(this.lp[0].lp(bl[i])) * base * up, r = this.lp2[1].lp(this.lp[1].lp(br[i])) * base * up; L[i] += l; R[i] += r; sL[i] += l * snd; sR[i] += r * snd; const e = l * l + r * r; if (e > pk) pk = e; }
    this.level += (Math.sqrt(pk) - this.level) * 0.2;
  }
}

// feedback delay network: used for the room, and again (longer and darker) for thunder rolling off the land
class Fdn {
  constructor(sr, ms) { this.n = ms.length; this.len = ms.map(m => Math.max(32, (m * sr / 1000) | 0)); this.buf = this.len.map(l => new Float32Array(l)); this.i = this.len.map(() => 0); this.lp = new Float64Array(this.n); this.lo = new Float64Array(this.n); this.sr = sr; this.g = new Float64Array(this.n); this.v = new Float64Array(this.n); this.set(2, 4000); }
  set(rt, damp) { for (let k = 0; k < this.n; k++) this.g[k] = Math.pow(10, -3 * this.len[k] / this.sr / rt); this.d = 1 - Math.exp(-TAU * damp / this.sr); }
  render(iL, iR, oL, oR, n, g) {
    const N = this.n, v = this.v, buf = this.buf, ix = this.i, len = this.len, lp = this.lp, d = this.d, G = this.g, h = 2 / N;
    for (let i = 0; i < n; i++) {
      let sum = 0, l = 0, r = 0;
      for (let k = 0; k < N; k++) { let y = buf[k][ix[k]]; lp[k] += d * (y - lp[k]); y = lp[k] * G[k]; v[k] = y; sum += y; if (k & 1) r += (k & 2) ? -y : y; else l += (k & 2) ? -y : y; }
      sum *= h; const a = iL[i], b = iR[i];
      for (let k = 0; k < N; k++) { buf[k][ix[k]] = v[k] - sum + ((k & 1) ? b : a) + 1e-20; if (++ix[k] >= len[k]) ix[k] = 0; }
      oL[i] += l * g; oR[i] += r * g;
    }
  }
}

// Thunder. A lightning channel is drawn as a crooked 3D path several kilometres long. Every few metres of it sends
// out one shock wave, and each reaches you when sound actually would. Where the channel runs side-on the shocks land
// together and you get a clap; where it runs away from you they string out and you get the roll.
class Thunder {
  constructor(sr, rng) {
    this.sr = sr; this.rng = rng; this.MAX = 9000; this.BL = Math.ceil(46 * sr / 128) + 4;
    this.slots = [0, 1, 2].map(() => ({ on: false, b: 0, last: 0, head: new Int32Array(this.BL), next: new Int32Array(this.MAX), at: new Uint8Array(this.MAX), T: new Float32Array(this.MAX), A: new Float32Array(this.MAX), pl: new Float32Array(this.MAX), pr: new Float32Array(this.MAX), bus: new Uint8Array(this.MAX), n: 0 }));
    const M = this.AM = 1400; this.ak = new Float64Array(M); this.aT = new Float64Array(M); this.aA = new Float64Array(M); this.al = new Float64Array(M); this.ar = new Float64Array(M); this.ab = new Uint8Array(M); this.an = 0;
    this.busL = [0, 1, 2].map(() => new Float64Array(256)); this.busR = [0, 1, 2].map(() => new Float64Array(256));
    this.fl = [0, 1, 2, 3, 4, 5].map(() => new Svf(sr)); this.fc = [11000, 2600, 700]; for (let b = 0; b < 3; b++) { this.fl[b * 2].set(this.fc[b], 0.6); this.fl[b * 2 + 1].set(this.fc[b], 0.6); }
    this.modes = [23, 29, 36, 45, 57, 72].map((f, i) => { const s = new Svf(sr); s.set(f, 3.2 + i * 0.25); return s; });
    this.subLp = [new Svf(sr), new Svf(sr)]; this.subLp[0].set(95, 0.7); this.subLp[1].set(95, 0.7);
    this.bodyL = new Svf(sr); this.bodyR = new Svf(sr); this.bodyL.set(105, 0.55); this.bodyR.set(105, 0.55); this.hpL = new Svf(sr); this.hpR = new Svf(sr); this.hpL.set(17, 0.7); this.hpR.set(17, 0.7);
    this.fdn = new Fdn(sr, [131, 167, 211, 263, 317, 379, 433, 499]); this.fdn.set(5.5, 420);
    this.sl = new Float64Array(256); this.srr = new Float64Array(256); this.wL = new Float64Array(256); this.wR = new Float64Array(256);
    this.env = 0; this.fast = 0; this.busy = 0; this.lvl = 0; this.ns = 77777; this.nz = new Svf(sr); this.nz.set(38, 0.8);
  }
  push(S, t, T, A, pan, bus) {
    if (S.n >= this.MAX || t < 0) return; const s = t * this.sr, b = Math.floor(s / 128); if (b >= this.BL - 1) return; const i = S.n++;
    S.at[i] = (s - b * 128) | 0; S.T[i] = Math.max(3, T * this.sr); S.A[i] = A; const p = (clamp(pan, -1, 1) + 1) * Math.PI / 4; S.pl[i] = Math.cos(p); S.pr[i] = Math.sin(p); S.bus[i] = bus; S.next[i] = S.head[b]; S.head[b] = i; if (b > S.last) S.last = b;
  }
  strike(o) {  // o: dist km, power, crack, roll 0..1, land 0..3, delay s
    const R = this.rng; let S = this.slots.find(s => !s.on); if (!S) S = this.slots.reduce((a, b) => a.b - a.last > b.b - b.last ? a : b);
    S.on = true; S.n = 0; S.b = 0; S.last = 0; S.head.fill(-1); const D = clamp(o.dist, 0.08, 15) * 1000, dl = o.delay || 0;
    // the channel: up from the ground, then along inside the cloud
    const az = R.r(-1, 1) * 1.1, gx = Math.sin(az) * D, gy = Math.cos(az) * D, top = R.r(2600, 4200), along = lerp(300, 9000, o.roll) * R.r(0.7, 1.25), step = 9;
    const px = [], py = [], pz = [], pw = []; let x = gx, y = gy, z = 0, dx = 0, dy = 0, dz = 1, hz = R.r(0, TAU), len = 0, total = top + along, up = true, mx = 0, my = 0, mz = 0, leg = 0;
    while (len < total && px.length < 1500) {
      if (leg-- <= 0) { leg = 6 + R.u() * 26 | 0; const k = up ? 0.75 : 0.6; mx = R.n() * k; my = R.n() * k; mz = R.n() * k * (up ? 0.35 : 0.3); if (R.u() < 0.2) hz += R.n() * 0.6; }
      if (up && z > top * 0.92) up = false;
      const bx = up ? 0 : Math.cos(hz), by = up ? 0 : Math.sin(hz), bz = up ? 1 : (z > top * 1.15 ? -0.15 : 0.02);
      dx = bx + mx + R.n() * 0.45; dy = by + my + R.n() * 0.45; dz = bz + mz + R.n() * 0.3; const q = step / (Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6), st = q * (up ? 1 : 1.5);
      x += dx * st; y += dy * st; z = Math.max(1, z + dz * st); len += step * (up ? 1 : 1.5); px.push(x); py.push(y); pz.push(z); pw.push((up ? 1 : 0.62) * Math.exp(R.n() * 0.35));
    }
    const main = px.length, nb = 2 + R.u() * 5 | 0;
    for (let b = 0; b < nb && px.length < 1900; b++) {  // side branches, weaker
      const i0 = R.u() * main * 0.6 | 0; let bx = px[i0], by = py[i0], bz = pz[i0]; const ba = R.r(0, TAU), bl = R.r(12, 70) | 0; let kx = Math.cos(ba), ky = Math.sin(ba);
      for (let i = 0; i < bl; i++) { bx += (kx + R.n() * 0.7) * step; by += (ky + R.n() * 0.7) * step; bz = Math.max(1, bz + (-0.5 + R.n() * 0.6) * step); px.push(bx); py.push(by); pz.push(bz); pw.push(0.34 * Math.exp(R.n() * 0.4)); }
    }
    const M = px.length, r = new Float32Array(M); let r0 = 1e9; for (let i = 0; i < M; i++) { r[i] = Math.sqrt(px[i] * px[i] + py[i] * py[i] + pz[i] * pz[i]); if (r[i] < r0) r0 = r[i]; }
    // loudness: measure the busiest tenth of a second so every strike lands with the weight you set
    const bins = new Float32Array(460), T0 = lerp(0.0032, 0.0125, o.power); let pk = 1e-9;
    for (let i = 0; i < M; i++) { const t = (r[i] - r0) / 340, a = pw[i] * r0 / r[i], b = t * 10 | 0; if (b < 459) { bins[b] += a * a; } }
    for (let b = 0; b < 460; b++) if (bins[b] > pk) pk = bins[b];
    const near = clamp(1 - Math.log(D / 150) / Math.log(60), 0, 1), gain = lerp(0.12, 0.56, near) / Math.sqrt(pk * (T0 / 0.1) + 0.012);
    const refl = [[], [[0.55, 0.42], [1.5, 0.28], [2.9, 0.17]], [[0.7, 0.5], [1.7, 0.4], [2.8, 0.3], [4.3, 0.22], [6.6, 0.15]], [[0.24, 0.6], [0.52, 0.46], [0.88, 0.36], [1.35, 0.27], [2.0, 0.2], [2.8, 0.14]]][o.land] || [];
    const taps = refl.map(([t, a]) => [t * R.r(0.8, 1.25), a * R.r(0.75, 1.2), R.bi()]);
    for (let i = 0; i < M; i++) {
      const t = (r[i] - r0) / 340, km = r[i] / 1000, a = pw[i] * r0 / r[i] * gain * (R.u() < 0.12 ? 1.9 : 1), T = T0 * (R.u() < 0.3 ? R.r(0.25, 0.6) : R.r(0.7, 1.7)) * Math.pow(Math.max(0.3, km), 0.25), pan = clamp(px[i] / (Math.abs(py[i]) + Math.abs(px[i]) + 250), -1, 1) * 0.9, bus = km < 1.1 ? 0 : km < 3.6 ? 1 : 2;
      this.push(S, dl + t, T, a, pan, bus);
      for (let e = 0; e < taps.length; e++) if ((i + e) % 3 === 0) this.push(S, dl + t * 1.04 + taps[e][0] + R.u() * 0.05, T * 1.5, a * taps[e][1] * 1.55, clamp(pan * 0.3 + taps[e][2], -1, 1), e > 1 || bus === 2 ? 2 : 1);
    }
    // the crack: a rip of tiny shocks from the branches nearest you, then the return strokes
    const cr = o.crack * clamp(1.25 - D / 2600, 0, 1);
    if (cr > 0.02) {
      for (let i = 0; i < 26; i++) this.push(S, dl + Math.max(0, 0.0 + i * 0.0024 * R.r(0.5, 1.5)), R.r(0.0003, 0.0009), cr * 0.3 * (i / 26) * (R.u() < 0.5 ? -1 : 1), R.bi() * 0.5, 0);
      const c0 = dl + 0.055, tail = 0.10 + 0.5 * clamp(D / 1500, 0, 1);
      for (let s = 0; s < 3; s++) this.push(S, c0 + s * R.r(0.004, 0.011), R.r(0.006, 0.012) * (1 + o.power), cr * gain * [5.2, 3.6, 2.8][s], az * 0.4 + R.bi() * 0.2, 0);
      for (let i = 0; i < 620; i++) { const t = -Math.log(1 - R.u() * 0.995) * tail; this.push(S, c0 + t, R.r(0.0003, 0.0022), cr * 0.75 * Math.exp(-t / tail) * Math.pow(R.u(), 1.8) * (R.u() < 0.5 ? -1 : 1), clamp(az * 0.4 + R.bi() * 0.8, -1, 1), 0); }
      let t = 0; const rs = 1 + R.u() * 3 | 0; for (let s = 0; s < rs; s++) { t += R.r(0.045, 0.11); for (let i = 0; i < 70; i++) this.push(S, c0 + t + R.u() * 0.03, R.r(0.0006, 0.004), cr * 0.6 * Math.pow(0.62, s) * Math.pow(R.u(), 1.8) * (R.u() < 0.5 ? -1 : 1), R.bi() * 0.7, 0); this.push(S, c0 + t, R.r(0.008, 0.016), cr * gain * 2.4 * Math.pow(0.62, s), az * 0.4, 0); }
    }
    this.busy = 1; return { delay: dl, dist: D / 1000 };
  }
  render(L, R, n, dt, p) {
    if (!this.busy) return; const sr = this.sr, bl = this.busL, br = this.busR; for (let b = 0; b < 3; b++) { bl[b].fill(0, 0, n); br[b].fill(0, 0, n); }
    let any = false;
    for (const S of this.slots) {
      if (!S.on) continue; any = true;
      for (let i = S.b < this.BL ? S.head[S.b] : -1; i >= 0; i = S.next[i]) { if (this.an >= this.AM) break; const j = this.an++; this.ak[j] = -S.at[i]; this.aT[j] = S.T[i]; this.aA[j] = S.A[i]; this.al[j] = S.pl[i]; this.ar[j] = S.pr[i]; this.ab[j] = S.bus[i]; }
      if (++S.b > S.last + 2) S.on = false;
    }
    for (let j = 0; j < this.an;) {
      const T = this.aT[j], A = this.aA[j], l = this.al[j], r = this.ar[j], oL = bl[this.ab[j]], oR = br[this.ab[j]], s = 2 / T, rise = Math.min(5, T * 0.2); let k = this.ak[j], i = k < 0 ? -k : 0; k += i;
      const m = Math.min(n, i + Math.ceil(T - k)); for (; i < m; i++, k++) { let v = A * (1 - k * s); if (k < rise) v *= k / rise; oL[i] += v * l; oR[i] += v * r; }
      if (k >= T) { const e = --this.an; this.ak[j] = this.ak[e]; this.aT[j] = this.aT[e]; this.aA[j] = this.aA[e]; this.al[j] = this.al[e]; this.ar[j] = this.ar[e]; this.ab[j] = this.ab[e]; } else { this.ak[j] = k; j++; }
    }
    const F = this.fl, wL = this.wL, wR = this.wR, sL = this.sl, sR = this.srr, shake = p.shake, g = p.gain, rel = Math.exp(-n / (sr * 0.55)), M = this.modes; let peak = 0; wL.fill(0, 0, n); wR.fill(0, 0, n);
    for (let i = 0; i < n; i++) {
      const l = F[0].lp(bl[0][i]) + F[2].lp(bl[1][i]) + F[4].lp(bl[2][i]), r = F[1].lp(br[0][i]) + F[3].lp(br[1][i]) + F[5].lp(br[2][i]);
      sL[i] = l * 0.30; sR[i] = r * 0.30; bl[0][i] = l; br[0][i] = r;
    }
    this.fdn.render(sL, sR, wL, wR, n, 0.55);
    let ns = this.ns | 0, lv = this.lvl, mx = 0;
    for (let i = 0; i < n; i++) {
      let l = bl[0][i] + wL[i], r = br[0][i] + wR[i]; const mono = (l + r) * 0.5, ab = Math.abs(mono); if (ab > peak) peak = ab;
      // what the ground and the walls do: slow heavy modes under 75 Hz, plus a pressure swell that follows the strike
      lv += (ab - lv) * (ab > lv ? 0.004 : 0.00006); ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5;
      const e = this.subLp[0].lp(mono); let sub = M[0].bp(e) * 1.5 + M[1].bp(e) * 1.5 + M[2].bp(e) * 1.4 + M[3].bp(e) * 1.2 + M[4].bp(e) + M[5].bp(e) * 0.8 + this.nz.bp(ns * 4.6566129e-10) * lv * 9;
      sub = Math.tanh(sub * 1.1 * (0.35 + shake)) * shake * 0.5;
      const lift = 0.5 + 1.1 * p.power; l += this.bodyL.bp(l) * lift; r += this.bodyR.bp(r) * lift;
      l = this.hpL.hp(l + sub); r = this.hpR.hp(r + sub); l = Math.tanh(l * 1.15) * g; r = Math.tanh(r * 1.15) * g; L[i] += l; R[i] += r; const q = Math.abs(l) + Math.abs(r); if (q > mx) mx = q;
    }
    this.ns = ns; this.lvl = lv; this.fast = Math.max(this.fast * rel, mx * 0.5); this.env += (this.fast - this.env) * 0.25;
    if (!any && this.an === 0 && mx < 1e-5) { this.busy = 0; this.env = 0; this.fast = 0; this.lvl = 0; }
  }
}

class Gong {
  constructor(sr, rng) {
    this.sr = sr; const n = this.n = 46; this.rat = []; let r = 1; for (let i = 0; i < n; i++) { this.rat.push(r); r *= 1 + (i < 5 ? 0.32 : 0.095) * rng.r(0.7, 1.3); }
    this.c = new Float64Array(n).fill(1); this.s = new Float64Array(n); this.a = new Float64Array(n); this.pend = new Float64Array(n); this.rate = new Float64Array(n); this.pl = new Float64Array(n); this.pr = new Float64Array(n);
    for (let i = 0; i < n; i++) { const p = (rng.bi() * 0.8 + 1) * Math.PI / 4; this.pl[i] = Math.cos(p); this.pr[i] = Math.sin(p); } this.rng = rng; this.alive = 0; this.env = 0;
  }
  hit(force, bloom) { this.alive = 1; for (let i = 0; i < this.n; i++) { const u = i / this.n; this.pend[i] += force * (i < 4 ? [1, 0.85, 0.7, 0.6][i] : 0.5 * Math.pow(1 - u * 0.75, 1.3) * lerp(0.35, 1.1, bloom)) * this.rng.r(0.55, 1.2); this.rate[i] = 1 / (0.010 + (i < 4 ? 0.012 : u * lerp(0.1, 1.9, bloom))); } }
  render(L, R, n, dt, f0, ring, bloom) {
    if (!this.alive) return; let tot = 0; const sr = this.sr;
    for (let i = 0; i < this.n; i++) {
      const f = f0 * this.rat[i]; if (f > sr * 0.42) continue; const a0 = this.a[i], tr = Math.min(1, dt * this.rate[i]), add = this.pend[i] * tr; this.pend[i] -= add;
      const t60 = ring / (1 + Math.pow(f / 520, 0.95)), a1 = (a0 + add) * Math.pow(10, -3 * dt / t60); this.a[i] = a1; if (a0 < 1e-6 && a1 < 1e-6) continue; tot += a1;
      const w = TAU * f * (1 + 0.004 * Math.min(1, this.env * 0.15)) / sr, cc = Math.cos(w), ss = Math.sin(w), da = (a1 - a0) / n, pl = this.pl[i], pr = this.pr[i]; let c = this.c[i], s = this.s[i], a = a0;
      for (let k = 0; k < n; k++) { const t = c * cc - s * ss; s = c * ss + s * cc; c = t; a += da; const o = s * a; L[k] += o * pl; R[k] += o * pr; }
      const m = 1.5 - 0.5 * (c * c + s * s); this.c[i] = c * m; this.s[i] = s * m;
    }
    this.env = tot; if (tot < 1e-5) this.alive = 0;
  }
}

class DorjeEngine {
  constructor(sr, seed, params) {
    this.sr = sr; const R = this.rng = new Rng(seed || 20261222); this.dt = 128 / sr; const dt = this.dt;
    this.p = Object.assign({}, DEFAULTS, params || {}); this.s = Object.assign({}, this.p); this.keys = Object.keys(DEFAULTS).filter(k => !STEP_KEYS.has(k));
    const RT = [1, 2.71, 5.02, 7.86, 11.1, 14.8, 18.9, 23.4], FD = [1, 0.62, 0.36, 0.22, 0.135, 0.085, 0.055, 0.04], WT = [1, 1.05, 0.82, 0.62, 0.46, 0.34, 0.24, 0.17];
    this.bowls = [0, 1, 2, 3, 4, 5, 6].map(i => { const b = new Modal(sr, R, RT, FD, WT); b.pan = [-0.1, 0.35, -0.42, 0.6, -0.66, 0.2, -0.25][i]; b.user = 0; b.auto = 0; b.goal = 0; b.br = 0; b.bg = 1; b.lv = new Wander(R, 0.05, dt); return b; });
    this.ting = new Modal(sr, R, [1, 1.48, 2.36, 2.93, 4.12, 5.4], [1, 0.7, 0.5, 0.35, 0.2, 0.12], [1, 0.4, 0.55, 0.35, 0.2, 0.12]); this.ting.pan = 0.3;
    this.gong = new Gong(sr, R); this.fallA = new Fall(sr, R, dt); this.fallB = new Fall(sr, R, dt); this.rain = new Rain(sr, R, dt); this.th = new Thunder(sr, R);
    this.str = new Blips(sr, R, 64); this.drip = new Blips(sr, R, 12); this.pops = new Blips(sr, R, 24);
    const S = () => new Svf(sr); this.wf = [S(), S(), S(), S(), S(), S(), S(), S()]; this.ff = [S(), S(), S(), S()]; this.sf = [S(), S()]; this.fi = [S(), S(), S(), S()]; this.hf = [S(), S(), S(), S()]; this.knock = [S(), S()];
    this.wd = [0.07, 0.23, 0.6, 0.11, 0.17, 0.31, 5.5, 0.4, 2.2, 6].map(r => new Wander(R, r, dt)); this.dr = [0.013, 0.017, 0.021, 0.009, 0.015].map(r => new Wander(R, r, dt)); this.sl = [new Wander(R, 0.8, dt), new Wander(R, 1.9, dt)];
    this.bugs = [0, 1, 2, 3, 4, 5].map(i => ({ ph: 0, t: R.u() * 2, f: R.r(0.94, 1.08), per: R.r(0.42, 0.95), pul: R.r(26, 34), np: 3 + (R.u() * 3 | 0), pan: R.bi() * 0.95, c: 1, s: 0, g: R.r(0.4, 1), e: 0 }));
    this.amp = { bowl: 0, gong: 0, ting: 0, wind: 0, str: 0, drip: 0, bug: 0, fire: 0, hum: 0 };
    this.room = new Fdn(sr, [29.7, 37.1, 41.1, 47.3, 53.9, 61.7, 71.3, 83.9]); this.ap = [[], []].map((_, c) => [4.7, 11.3, 23.1].map(m => { const b = new Float32Array(((m + c * 0.83) * sr / 1000) | 0); return { b, i: 0 }; }));
    const F = () => new Float64Array(256); this.L = F(); this.R = F(); this.tL = F(); this.tR = F(); this.sL = F(); this.sR = F(); this.bL = F(); this.bR = F(); this.xL = F(); this.xR = F();
    this.next = { bowl: 0.25, gong: 2.5, ting: 5, th: 3, rim: 0.2, drip: 0.5 }; this.time = 0; this.last = 0; this.dirn = 1; this.run = 0; this.runT = 1; this.runRate = 0.8; this.fade = 0; this.out = []; this.duck = 1;
    this.ph1 = 0; this.ph2 = 0; this.nz = [R.u() * 2e9 | 1, R.u() * 2e9 | 1]; this.brown = [0, 0]; this.flap = 0; this.flapT = 0; this.flapE = 0;
    const la = Math.round(sr * 0.004); this.lim = { la, bl: new Float64Array(la), br: new Float64Array(la), i: 0, g: 1, hold: 0, tgt: 1 }; this.sp = [S(), S(), S(), S(), S(), S(), S(), S(), S()]; this.sft = [S(), S()]; this.brBed = 1; this.arc = null; this.br = null; this.peak = 0; this.retune(true);
  }
  set(k, v) { if (k in this.p) { if (this.arc) { delete this.arc.tr[k]; if (this.arc.v) delete this.arc.v[k]; } this.p[k] = +v; if (STEP_KEYS.has(k)) this.s[k] = +v; if (k === 'thEvery') this.next.th = Math.min(this.next.th, v * 1.2); if (k === 'pace') this.next.bowl = Math.min(this.next.bowl, v); if (k === 'thOn' && v) this.next.th = Math.min(this.next.th, 2.5); if (k === 'gongOn' && v) this.next.gong = Math.min(this.next.gong, 0.6); if (k === 'tingOn' && v) this.next.ting = Math.min(this.next.ting, 1.2); if (k === 'bowlOn') this.tapHold = 0; if (k === 'bowlOn' && v) { this.next.bowl = 0.1; this.next.rim = 0.1; } } }
  setAll(o) { this.arc = null; this.br = null; for (const b of this.bowls) { b.br = 0; b.bg = 1; } this.brBed = 1; for (const k in o) this.set(k, o[k]); this.next.th = Math.min(this.next.th, 4); this.next.bowl = Math.min(this.next.bowl, 0.4); }
  warm() {  // build a few unheard strikes first, so the first real one is not slow enough to click
    const T = this.th, a = new Float64Array(256), b = new Float64Array(256); for (let i = 0; i < 16; i++) { T.strike({ dist: 0.3 + i * 0.3, power: 0.8, crack: 0.8, roll: 1, land: i % 4, delay: 0 }); for (let k = 0; k < 12; k++) T.render(a, b, 128, this.dt, { gain: 0, shake: 1, power: 1 }); } this.th = new Thunder(this.sr, this.rng); this.out = [];
  }
  snap() { for (const k of this.keys) this.s[k] = this.p[k]; this.retune(true); }
  bowlHz(i) { const s = this.s, r = SETS[this.p.set] || SETS[0]; return s.root * r[i] * Math.pow(2, s['t' + (i + 1)] / 1200); }
  retune(all) {
    const s = this.s, a = all ? 0 : this.rt = ((this.rt | 0) + 1) % 8, b = all ? 8 : a + 1, wat = s.water / 100;
    for (let i = a; i < b; i++) {
      if (i === 7) { this.ting.tune(s.tingHz, s.tingBeat, 9, 0.85, 0.6); continue; }
      const f = this.bowlHz(i), slosh = wat * (0.010 * this.sl0 + 0.006 * this.sl1) || 0;
      this.bowls[i].tune(f * (1 - 0.2 * wat) * (1 + slosh), s.wob, s.ring * Math.pow(110 / f, 0.3) * (1 - 0.35 * wat), s.wobDepth / 100, clamp(s.bright / 100 + this.dv[0] * 0.12, 0, 1));
    }
  }
  get dv() { return this._dv || (this._dv = [0, 0, 0, 0, 0]); }
  strikeBowl(i, force, manual) {
    const s = this.s, b = this.bowls[i]; if (!b) return; const f = this.bowlHz(i), g = 0.40 * Math.pow(110 / f, 0.12) * force; b.hit(g, clamp(s.mallet / 100, 0, 1)); this.thunk = (this.thunk || 0) + g * 0.16 * (0.15 + s.mallet / 100); this.thunkPan = b.pan; this.out.push({ t: 'bowl', i, f: force, m: manual ? 1 : 0 });
  }
  wakeBowls() { if (this.amp.bowl < 0.02) for (const b of this.bowls) { b.re.fill(0); b.im.fill(0); b.goal = 0; } this.tapHold = 1; this.amp.bowl = Math.max(this.amp.bowl, lvl(this.s.bowlLvl)); }
  bolt(kind) {
    const s = this.s, p = this.p, R = this.rng, dist = clamp(p.thDist * Math.pow(2, R.bi() * s.thVary / 100 * 2.2), 0.08, 15), o = { dist, power: s.thPower / 100, crack: s.thCrack / 100, roll: clamp(s.thRoll / 100 * R.r(0.75, 1.2), 0, 1), land: p.thLand, delay: Math.min(dist / 0.34, 24) };
    if (kind === 'now') { o.delay = Math.min(o.delay, 0.5); } else if (kind === 'crack') { o.dist = 0.12; o.crack = Math.max(0.85, o.crack); o.delay = 0.25; } else if (kind === 'roll') { o.dist = R.r(1.6, 2.6); o.roll = 1; o.delay = 0.7; o.power = Math.max(0.8, o.power); } else if (kind === 'far') { o.dist = R.r(6, 9); o.roll = 0.8; o.delay = 1; } else if (kind === 'double') { o.dist = 0.35; o.delay = 0.25; o.crack = Math.max(0.6, o.crack); this.second = 1.7; }
    this.th.strike(o); this.out.push({ t: 'flash', d: o.dist, delay: o.delay });
  }
  // A timeline: tr = { setting: [[seconds, value], ...] }, ev = [[seconds, event], ...], br = breathing pattern
  setArc(a, at) {
    this.arc = a ? { a, t: at || 0, i: 0, n: 0, done: 0, tr: Object.assign({}, a.tr) } : null; for (const b of this.bowls) { b.br = 0; b.bg = 1; } this.brBed = 1; if (!a) return;
    const A = this.arc; while (a.ev && A.i < a.ev.length && a.ev[A.i][0] < A.t - 0.01) A.i++; this.arcVals(); for (const k of this.keys) if (A.tr[k]) this.s[k] = this.p[k];
  }
  arcVals() {
    const A = this.arc, t = A.t; A.v = A.v || {};
    for (const k in A.tr) {
      const q = A.tr[k]; let j = 0; while (j < q.length - 1 && q[j + 1][0] <= t) j++; let v = q[j][1];
      if (j < q.length - 1 && t > q[j][0] && (!STEP_KEYS.has(k) || RATIO.has(k))) { const w = q[j + 1][1]; let u = (t - q[j][0]) / (q[j + 1][0] - q[j][0]); u = u * u * (3 - 2 * u); v = RATIO.has(k) ? v * Math.pow(w / v, u) : v + (w - v) * u; }
      if (this.p[k] !== v) { this.p[k] = v; if (STEP_KEYS.has(k)) this.s[k] = v; if (k === 'thEvery') this.next.th = Math.min(this.next.th, v * 1.5); if (k === 'pace') this.next.bowl = Math.min(this.next.bowl, v * 1.5); if (k === 'bowlOn') this.tapHold = 0; }
      A.v[k] = v;
    }
  }
  stepArc(dt) {
    const A = this.arc, a = A.a; if (A.done) return; A.t += dt;
    if (A.t >= a.len) { if (a.loop) { A.t -= a.len; A.i = 0; } else { A.t = a.len; A.done = 1; if (a.end === 'stop') { this.runT = 0; this.runRate = 1 / (a.fade || 6); } this.out.push({ t: 'end' }); } }
    while (a.ev && A.i < a.ev.length && a.ev[A.i][0] <= A.t) this.event(Object.assign({ auto: 1 }, a.ev[A.i++][1]));
    if (++A.n % 12 === 1 || A.done) this.arcVals();
    if (a.br) {  // the higher bowl is the breath in, the lower one the breath out, and the water swells with you
      const [I, H, O, E] = a.br.p, C = I + H + O + E, t0 = a.br.from || 0, u = (A.t - t0) % C, sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, live = A.t >= t0 && A.t < a.br.to; let gi = 0, go = 0, w = 0, ph = 3, x = 0, left = 0;
      if (live) {
        if (u < I) { gi = sm(u / I); w = gi; ph = 0; x = u / I; left = I - u; } else if (u < I + H) { gi = 1 - 0.35 * sm((u - I) / 1.5); w = 1; ph = 1; x = (u - I) / H; left = I + H - u; }
        else if (u < I + H + O) { const o = u - I - H; gi = (H ? 0.65 : 1) * (1 - sm(o / 1.1)); go = sm(o / 0.9) * (1 - 0.94 * sm(Math.pow(clamp((o - 0.9) / (O - 0.9), 0, 1), 1.5))); w = 1 - sm(o / O); ph = 2; x = o / O; left = O - o; } else { ph = 3; x = (u - I - H - O) / E; left = C - u; }
      }
      const hi = this.bowls[a.br.hi], lo = this.bowls[a.br.lo]; if (A.t < a.br.to) { hi.br = lo.br = 0.8; hi.bg += (gi - hi.bg) * Math.min(1, dt * 14); lo.bg += (go - lo.bg) * Math.min(1, dt * 14); }
      else for (const b of [hi, lo]) if (b.bg < 1) { b.br = 0; b.bg *= 1 - Math.min(1, dt * 3); const d = 1 - Math.min(1, dt * 4); for (let j = 0; j < b.re.length; j++) { b.re[j] *= d; b.im[j] *= d; } if (b.env < 0.003 && b.goal < 0.02) b.bg = 1; } this.brBed = live ? 0.60 + 0.40 * w : 1; this.br = live ? { ph, x, left } : null;
    }
  }
  event(e) {
    if (e.t === 'strike') { if (!this.p.bowlOn) this.wakeBowls(); this.strikeBowl(e.i, clamp(e.f || 0.7, 0.05, 1.2), !e.auto); }
    else if (e.t === 'rim') { this.bowls[e.i].user = e.v ? clamp(e.v, 0, 1) : 0; }
    else if (e.t === 'bolt') { this.manualTh = 1; this.bolt(e.k || 'now'); }
    else if (e.t === 'gong') { this.amp.gong = Math.max(this.amp.gong, lvl(this.s.gongLvl)); this.gongUser = 1; this.gong.hit(e.f || 0.85, this.s.gongBloom / 100); this.out.push({ t: 'gong' }); }
    else if (e.t === 'ting') { this.amp.ting = Math.max(this.amp.ting, lvl(this.s.tingLvl)); this.tingUser = 1; this.ting.hit(0.35, 0.95); this.out.push({ t: 'ting' }); }
    else if (e.t === 'run') { this.runT = e.v ? 1 : 0; this.runRate = 1 / Math.max(0.05, e.s || 1.2); }
  }
  pick() {
    const p = this.p, R = this.rng, on = []; for (let i = 0; i < 7; i++) if (p['b' + (i + 1)]) on.push(i); if (!on.length) return -1; let c = on.indexOf(this.last); if (c < 0) c = 0;
    if (p.order === 1) c = (c + 1) % on.length; else if (p.order === 2) c = (c - 1 + on.length) % on.length; else if (p.order === 3) { this.alt = !this.alt; c = this.alt ? 0 : (on.length > 1 ? 1 + (R.u() * (on.length - 1) | 0) : 0); }
    else { let k = c; for (let t = 0; t < 4 && k === c; t++) { const u = R.u(); k = u < 0.28 ? 0 : clamp(c + Math.round(R.n() * 1.9), 0, on.length - 1); } c = k; }
    return this.last = on[c];
  }
  // n must be 128 or less
  render(oL, oR, n) {
    const sr = this.sr, dt = n / sr, s = this.s, p = this.p, R = this.rng, A = this.amp; this.time += dt; if (this.arc && this.runT) this.stepArc(dt);
    const k1 = Math.min(1, dt * 9); for (let i = 0; i < this.keys.length; i++) { const k = this.keys[i], d = p[k] - s[k]; if (d) s[k] = Math.abs(d) < 1e-4 ? p[k] : s[k] + d * k1; }
    const dv = this.dv, dA = s.drift / 100; for (let i = 0; i < 5; i++) dv[i] = this.dr[i].step() * dA; this.sl0 = this.sl[0].step(); this.sl1 = this.sl[1].step(); this.retune(false);
    const L = this.L, Rr = this.R, tL = this.tL, tR = this.tR, sL = this.sL, sR = this.sR, bL = this.bL, bR = this.bR; for (const b of [L, Rr, tL, tR, sL, sR, bL, bR]) b.fill(0, 0, n);
    const ease = (k, on, l) => { A[k] += ((on ? lvl(l) : 0) - A[k]) * Math.min(1, dt * 1.8); return A[k]; };

    // ---- bowls
    const bo = p.bowlOn, md = p.bowlMode, human = s.human / 100, nx = this.next;
    if (bo && this.runT) {
      if (md !== 1 && (nx.bowl -= dt) <= 0) {
        const m = clamp(p.together, 1, 3); for (let j = 0; j < m; j++) { const i = this.pick(); if (i >= 0) this.strikeBowl(i, clamp(s.force / 100 * (1 + R.bi() * 0.35 * human), 0.08, 1.1) * (j ? 0.7 : 1), false); }
        nx.bowl = Math.max(0.35, p.pace * (1 + R.bi() * 0.75 * human));
      }
      if (md !== 0 && (nx.rim -= dt) <= 0) { const i = this.pick(); for (const b of this.bowls) b.auto = 0; if (i >= 0) this.bowls[i].auto = 0.75; nx.rim = Math.max(7, p.pace * 1.6 * (1 + R.bi() * 0.5 * human)); }
    }
    if (!bo || md === 0) for (const b of this.bowls) b.auto = 0;
    let anyUser = false; for (const b of this.bowls) if (b.user || b.br) anyUser = true;
    if (anyUser && !bo && !this.tapHold) this.wakeBowls();
    A.bowl += ((bo || this.tapHold ? lvl(s.bowlLvl) : 0) - A.bowl) * Math.min(1, dt * (bo || this.tapHold ? 6 : 2.2)); const bowlA = A.bowl;
    if (!bo && A.bowl < 5e-4) for (const b of this.bowls) if (b.alive) { b.re.fill(0); b.im.fill(0); b.alive = 0; b.env = 0; b.goal = 0; }
    const xL = this.xL, xR = this.xR;
    for (let i = 0; i < 7; i++) {
      const b = this.bowls[i], want = Math.max(b.user, b.br, b.auto && p['b' + (i + 1)] ? b.auto : 0); b.goal += (want - b.goal) * Math.min(1, dt * (want > b.goal ? 0.7 : 1.6)); const g = b.goal > 0.01 ? b.goal : 0;
      if (g || b.sing) b.rub(g * 0.30 * Math.pow(110 / Math.max(40, b.f0), 0.12), dt, s.rimSpeed, R); if (!b.alive) { b.env = 0; continue; }
      xL.fill(0, 0, n); xR.fill(0, 0, n); b.render(xL, xR, n); const g1 = lvl(s['g' + (i + 1)]) * 1.46, g0 = b.g0 === undefined ? g1 : b.g0, gt = g1 * b.bg, gs = (gt - g0) / n; b.g0 = gt;
      for (let k = 0; k < n; k++) { const gg = g0 + gs * k; bL[k] += xL[k] * gg; bR[k] += xR[k] * gg; }
      if (g > 0.05) { let x = this.nz[0] | 0; const f = this.knock[1]; f.set(2300, 1.2); const am = g * b.bg * 0.010 * (0.6 + 0.4 * Math.sin(TAU * b.rot * 2)); for (let k = 0; k < n; k++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const o = f.bp(x * 4.6566129e-10) * am; bL[k] += o; bR[k] += o; } this.nz[0] = x; }
    }
    if (this.thunk > 1e-5) { let x = this.nz[1] | 0, e = this.thunk; const f = this.knock[0], d = Math.exp(-1 / (sr * 0.006)); f.set(lerp(500, 2600, s.mallet / 100), 0.9); const a = (this.thunkPan + 1) * Math.PI / 4, l = Math.cos(a), r = Math.sin(a); for (let k = 0; k < n; k++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; const o = f.bp(x * 4.6566129e-10) * e; e *= d; bL[k] += o * l; bR[k] += o * r; } this.nz[1] = x; this.thunk = e; }
    const rs = s.roomMix / 100; for (let k = 0; k < n; k++) { const l = bL[k] * bowlA * 0.92, r = bR[k] * bowlA * 0.92; L[k] += l; Rr[k] += r; sL[k] += l * rs; sR[k] += r * rs; }

    // ---- gong and tingsha
    if (p.gongOn && this.runT && (nx.gong -= dt) <= 0) { this.gong.hit(R.r(0.6, 1), s.gongBloom / 100); this.out.push({ t: 'gong' }); nx.gong = p.gongPace * R.r(0.7, 1.35); }
    if (this.gong.alive) { const a = ease('gong', p.gongOn || this.gongUser, s.gongLvl) * 0.27; xL.fill(0, 0, n); xR.fill(0, 0, n); this.gong.render(xL, xR, n, dt, s.gongHz, s.gongRing, s.gongBloom / 100); for (let k = 0; k < n; k++) { const l = xL[k] * a, r = xR[k] * a; L[k] += l; Rr[k] += r; sL[k] += l * rs * 0.8; sR[k] += r * rs * 0.8; } } else { this.gongUser = 0; if (p.gongOn) A.gong = lvl(s.gongLvl); }
    if (p.tingOn && this.runT && (nx.ting -= dt) <= 0) { this.ting.hit(R.r(0.22, 0.36), 0.95); this.out.push({ t: 'ting' }); nx.ting = p.tingPace * R.r(0.6, 1.4); }
    if (this.ting.alive) { const a = ease('ting', p.tingOn || this.tingUser, s.tingLvl) * 0.62; xL.fill(0, 0, n); xR.fill(0, 0, n); this.ting.render(xL, xR, n); for (let k = 0; k < n; k++) { const l = xL[k] * a, r = xR[k] * a; L[k] += l; Rr[k] += r; sL[k] += l * rs * 1.3; sR[k] += r * rs * 1.3; } } else { this.tingUser = 0; if (p.tingOn) A.ting = lvl(s.tingLvl); }

    // ---- water
    const fa = this.fa || (this.fa = {}), fb = this.fb || (this.fb = {});
    for (const [o, x, d] of [[fa, 'a', dv[1]], [fb, 'b', dv[2]]]) { o.lv = s[x + 'Lvl'] * this.brBed; o.h = s[x + 'H']; o.flow = clamp(s[x + 'Flow'] + d * 16, 0, 100); o.land = p[x + 'Land']; o.dist = s[x + 'Dist']; o.wall = s[x + 'Wall']; o.weight = s[x + 'Weight']; o.spray = s[x + 'Spray']; o.bub = s[x + 'Bub']; o.surge = s[x + 'Surge']; o.wide = s[x + 'Wide']; o.pan = s[x + 'Pan']; }
    this.fallA.render(L, Rr, sL, sR, n, dt, p.aOn, fa); this.fallB.render(L, Rr, sL, sR, n, dt, p.bOn, fb);
    const rh = s.rainHeavy; s.rainHeavy = clamp(rh + dv[3] * 18, 0, 100); this.rain.render(L, Rr, sL, sR, n, dt, p.rainOn, s); s.rainHeavy = rh;

    // ---- stream
    const st = ease('str', p.strOn, s.strLvl);
    if (st > 2e-4) {
      const sz = s.strSize / 100, rate = (50 + 420 * sz) * (0.25 + s.strBub / 100 * 1.5); let k = rate * dt; k = Math.floor(k) + (R.u() < k % 1 ? 1 : 0); xL.fill(0, 0, n); xR.fill(0, 0, n);
      const gurg = 1 + 0.5 * this.wd[8].step(); for (let i = 0; i < k; i++) { const r = 0.0007 * Math.pow(9 + 6 * sz, Math.pow(R.u(), 1.1)); this.str.bubble(r, (0.35 + 2 * Math.pow(R.u(), 3)) * gurg, R.bi() * 0.9, 0.03 + 0.12 * R.u(), R.u() * n); }
      this.str.render(xL, xR, n, 0.5); let x = this.nz[0] | 0, y = this.nz[1] | 0; this.sf[0].set(lerp(1500, 750, sz), 0.5); this.sf[1].set(lerp(1650, 820, sz), 0.5); const ng = normBp(sr, 1100, 0.5) * (0.10 + 0.34 * sz), g = st * 0.17;
      for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; y ^= y << 13; y ^= y >>> 17; y ^= y << 5; const l = (xL[i] + this.sf[0].bp(x * 4.6566129e-10) * ng) * g, r = (xR[i] + this.sf[1].bp(y * 4.6566129e-10) * ng) * g; L[i] += l; Rr[i] += r; sL[i] += l * 0.12; sR[i] += r * 0.12; } this.nz[0] = x; this.nz[1] = y;
    }
    // ---- cave drips
    const dp = ease('drip', p.dripOn, s.dripLvl);
    if (dp > 2e-4) { if (p.dripOn && (nx.drip -= dt) <= 0) { const f = lerp(420, 1500, s.dripTone / 100) * R.r(0.7, 1.5), pan = R.bi() * 0.8, a = R.r(0.4, 1); this.drip.add(f, R.r(0.012, 0.035), a, pan, R.r(1, 6), 0); this.drip.add(f * 1.9, 0.006, a * 0.4, pan, 4, 8); if (R.u() < 0.35) this.drip.add(f * 1.25, 0.014, a * 0.5, pan, 5, 120); nx.drip = lerp(6, 0.18, Math.pow(s.dripPace / 100, 0.6)) * R.r(0.3, 1.7); } xL.fill(0, 0, n); xR.fill(0, 0, n); this.drip.render(xL, xR, n, dp * 0.5); for (let i = 0; i < n; i++) { L[i] += xL[i]; Rr[i] += xR[i]; sL[i] += xL[i] * 0.9; sR[i] += xR[i] * 0.9; } }

    // ---- wind and prayer flags
    const wd = ease('wind', p.windOn, s.windLvl);
    if (wd > 2e-4) {
      const W = this.wd, gu = s.windGust / 100, fo = clamp(s.windForce / 100 + dv[4] * 0.15, 0, 1), gx = Math.max(0.12, 1 + gu * (0.5 * W[0].step() + 0.4 * W[1].step() + 0.2 * W[2].step())), hw = s.windHowl / 100, f = this.wf, c1 = lerp(240, 620, fo) * (1 + 0.35 * W[3].step() * gx), c2 = c1 * 1.72 * (1 + 0.12 * W[4].step()), c3 = c1 * 2.9;
      f[0].set(lerp(160, 520, fo) * gx, 0.6); f[1].set(lerp(170, 540, fo) * gx, 0.6); f[2].set(c1, 9 + 14 * hw); f[3].set(c1 * 1.013, 9 + 14 * hw); f[4].set(c2, 14 + 18 * hw); f[5].set(c2 * 0.991, 14 + 18 * hw); f[6].set(c3, 1.1); f[7].set(c3 * 1.07, 1.1);
      const e = 0.16 * wd * gx * (0.4 + 0.6 * fo), n0 = normLp(sr, 300) * e * 0.9, n1 = normBp(sr, c1, 9 + 14 * hw) * e * hw * 0.55 * gx, n2 = normBp(sr, c2, 14 + 18 * hw) * e * hw * 0.3 * gx, n3 = normBp(sr, c3, 1.1) * e * 0.28 * fo; let x = this.nz[0] | 0, y = this.nz[1] | 0;
      const fg = s.windFlags / 100, fl = this.ff; if (fg > 0.01) { this.flapT -= dt; if (this.flapT <= 0) { this.flapE = R.r(0.35, 1) * gx; this.flapT = 1 / (lerp(3, 9, fo) * gx * R.r(0.6, 1.6)); this.flapF = R.r(280, 900); this.flapP = R.bi() * 0.7; } fl[0].set(this.flapF, 0.9); fl[1].set(this.flapF * 1.1, 0.9); } const fgA = fg * wd * 0.30 * this.flapE, fgB = fgA * Math.exp(-dt / 0.045); this.flapE *= Math.exp(-dt / 0.045); const pfl = (1 - (this.flapP || 0)) * 0.5, pfr = 1 - pfl;
      for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; y ^= y << 13; y ^= y >>> 17; y ^= y << 5; const a = x * 4.6566129e-10, b = y * 4.6566129e-10; let l = f[0].lp(a) * n0 + f[2].bp(a) * n1 + f[4].bp(a) * n2 + f[6].bp(a) * n3, r = f[1].lp(b) * n0 + f[3].bp(b) * n1 + f[5].bp(b) * n2 + f[7].bp(b) * n3; if (fg > 0.01) { const q = fgA + (fgB - fgA) * i / n; l += fl[0].bp(a) * q * pfl; r += fl[1].bp(b) * q * pfr; } L[i] += l; Rr[i] += r; } this.nz[0] = x; this.nz[1] = y;
    }
    // ---- crickets
    const bg = ease('bug', p.bugOn, s.bugLvl);
    if (bg > 2e-4) { const cnt = 1 + s.bugMany / 100 * 5; for (let j = 0; j < 6; j++) { const b = this.bugs[j], vis = clamp(cnt - j, 0, 1); b.t += dt; if (b.t > b.per) { b.t -= b.per; b.per = clamp(b.per * R.r(0.97, 1.03), 0.4, 1); if (R.u() < 0.04) b.t = -R.r(0.5, 2.5); } const w = TAU * s.bugHz * b.f / sr, cc = Math.cos(w), ss = Math.sin(w), q = (b.pan + 1) * Math.PI / 4, l = Math.cos(q), r = Math.sin(q); let c = b.c, u = b.s, e = b.e; for (let i = 0; i < n; i++) { const tt = b.t + i / sr, pn = tt * b.pul, on = tt >= 0 && pn < b.np ? Math.pow(Math.sin(Math.PI * (pn % 1)), 2) : 0; e += (on - e) * 0.02; const t = c * cc - u * ss; u = c * ss + u * cc; c = t; const o = u * e * bg * b.g * vis * 0.26; L[i] += o * l; Rr[i] += o * r; sL[i] += o * l * 0.2; sR[i] += o * r * 0.2; } const m = 1.5 - 0.5 * (c * c + u * u); b.c = c * m; b.s = u * m; b.e = e; } }
    // ---- fire
    const fr = ease('fire', p.fireOn, s.fireLvl);
    if (fr > 2e-4) { const sz = s.fireSize / 100, ck = s.fireCrack / 100, f = this.fi, W = this.wd, fk = 1 + 0.4 * W[6].step() + 0.35 * W[7].step(); f[0].set(lerp(260, 130, sz), 0.6); f[1].set(lerp(280, 140, sz), 0.6); f[2].set(1300, 0.5); f[3].set(1450, 0.5); const n0 = normLp(sr, 190) * 0.065 * fr * fk * (0.4 + sz), n1 = normBp(sr, 1350, 0.5) * 0.010 * fr * fk; let k = (1 + 26 * ck * ck) * Math.max(0.1, fk) * dt; if (R.u() < k) { const big = R.u() < 0.12, a = big ? R.r(1, 2) : R.r(0.1, 0.7), pan = R.bi() * 0.5, fq = big ? R.r(500, 1400) : R.r(1500, 6000); this.pops.add(fq, big ? 0.004 : 0.0012, a, pan, 0, R.u() * n); this.pops.add(fq * 1.7, 0.001, a * 0.8, pan, 0, R.u() * n); if (big) for (let q = 0; q < 5; q++) this.pops.add(R.r(1800, 6500), 0.0009, a * R.r(0.2, 0.6), pan, 0, R.u() * n); } let x = this.nz[0] | 0, y = this.nz[1] | 0; for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; y ^= y << 13; y ^= y >>> 17; y ^= y << 5; const a = x * 4.6566129e-10, b = y * 4.6566129e-10; L[i] += f[0].lp(a) * n0 + f[2].bp(a) * n1; Rr[i] += f[1].lp(b) * n0 + f[3].bp(b) * n1; } this.nz[0] = x; this.nz[1] = y; this.pops.render(L, Rr, n, fr * 0.27); }
    // ---- deep hum
    const hm = ease('hum', p.humOn, s.humLvl);
    if (hm > 2e-4) { const tn = s.humTone / 100, hz = s.humHz, h = this.hf, br = 1 + 0.12 * this.wd[7].a; h[0].set(hz * 2.2, 0.7); h[1].set(hz * 2.3, 0.7); h[2].set(hz * 3.4, 0.6); h[3].set(hz * 3.5, 0.6); const nn = normLp(sr, hz * 2.2) * 0.19 * hm * (1 - tn * 0.8) * br, tg = hm * tn * 0.20, w1 = hz / sr, w2 = (hz + 0.33) / sr; let x = this.nz[0] | 0, y = this.nz[1] | 0, a = this.ph1, b = this.ph2; for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; y ^= y << 13; y ^= y >>> 17; y ^= y << 5; a += w1; if (a > 1) a -= 1; b += w2; if (b > 1) b -= 1; const s1 = Math.sin(TAU * a), s2 = Math.sin(TAU * b), t1 = s1 + 0.38 * s1 * s2 + 0.16 * Math.sin(TAU * a * 3), t2 = s2 + 0.38 * s1 * s2 + 0.16 * Math.sin(TAU * b * 3); L[i] += h[2].lp(h[0].lp(x * 4.6566129e-10)) * nn + t1 * tg; Rr[i] += h[3].lp(h[1].lp(y * 4.6566129e-10)) * nn + t2 * tg; } this.ph1 = a; this.ph2 = b; this.nz[0] = x; this.nz[1] = y; }

    // ---- room
    const rm = s.room / 100; if ((this.rk = (this.rk | 0) + 1) % 16 === 1) this.room.set(0.35 * Math.pow(26, rm), lerp(1500, 9000, s.roomTone / 100));
    for (let c = 0; c < 2; c++) { const x = c ? sR : sL; for (const a of this.ap[c]) { const b = a.b, m = b.length; let i = a.i; for (let k = 0; k < n; k++) { const d = b[i], v = x[k] - 0.62 * d; b[i] = v; x[k] = d + 0.62 * v; if (++i >= m) i = 0; } a.i = i; } }
    this.room.render(sL, sR, L, Rr, n, lerp(0.62, 0.36, rm));

    // ---- thunder
    if (p.thOn && this.runT && (nx.th -= dt) <= 0) { this.bolt('auto'); nx.th = Math.max(2.5, p.thEvery * (0.35 - Math.log(1 - R.u() * 0.93) * 0.65)); }
    if (this.second > 0 && (this.second -= dt) <= 0) { this.second = 0; this.bolt('now'); }
    const tt = this.th; if (tt.busy) { const gT = (p.thOn || this.manualTh) ? lvl(s.thLvl) * 1.05 : 0; this.thG = (this.thG === undefined ? gT : this.thG + (gT - this.thG) * Math.min(1, dt * 2)); tt.render(tL, tR, n, dt, { gain: this.thG, shake: s.thShake / 100, power: s.thPower / 100 }); } else { this.thG = undefined; this.manualTh = 0; }
    const dk = 1 - s.thDuck / 100 * 0.62 * clamp(tt.env * 2.2, 0, 1), d0 = this.duck; this.duck += (dk - this.duck) * Math.min(1, dt * (dk < this.duck ? 28 : 1.4)); const dd = (this.duck - d0) / n;

    // ---- output: headphones, phone speaker or big speakers, then the limiter
    const sf = s.soft / 100, sF = this.sft; sF[0].set(17000 * Math.pow(0.024, sf), 0.6); sF[1].set(17000 * Math.pow(0.024, sf), 0.6); const V = Math.pow(s.vol / 100, 1.6) * 1.75 * Math.pow(s.sess / 100, 1.6), q = this.sp, mode = p.out, lm = this.lim, la = lm.la, rel = 1 - Math.exp(-1 / (sr * 0.22)), att = 1 - Math.exp(-1 / (sr * 0.0011)); q[0].set(22, 0.7); q[1].set(22, 0.7);
    if (mode === 1) { q[2].set(170, 0.7); q[3].set(170, 0.7); q[4].set(430, 0.55); q[5].set(430, 0.55); q[6].set(120, 0.8); q[7].set(120, 0.8); } else if (mode === 2) { q[2].set(55, 0.8); q[3].set(55, 0.8); }
    const r0 = this.run, r1 = clamp(r0 + (this.runT ? 1 : -1) * dt * this.runRate, 0, 1), rv = (r1 - r0) / n; this.run = r1; let pk = 0, g = lm.g;
    for (let i = 0; i < n; i++) {
      const u = d0 + dd * i; let l = q[0].hp(L[i] * u + tL[i]), r = q[1].hp(Rr[i] * u + tR[i]); const fl = sF[0].lp(l), fr = sF[1].lp(r), fm = sf < 0.06 ? sf / 0.06 : 1; l += (fl - l) * fm; r += (fr - r) * fm;
      if (mode === 1) { const a = q[2].lp(l), b = q[3].lp(r), ha = q[4].bp(Math.tanh(a * 5) * Math.abs(a) * 7 + Math.tanh(a * 7) * 0.32), hb = q[5].bp(Math.tanh(b * 5) * Math.abs(b) * 7 + Math.tanh(b * 7) * 0.32); l = q[6].hp(l) + ha; r = q[7].hp(r) + hb; } else if (mode === 2) { l += q[2].lp(l) * 0.5; r += q[3].lp(r) * 0.5; }
      const ru = r0 + rv * i, e = V * ru * ru * (3 - 2 * ru); l *= e; r *= e; const a = Math.max(Math.abs(l), Math.abs(r)); const need = a > 0.89 ? 0.89 / a : 1; if (need < lm.tgt) { lm.tgt = need; lm.hold = la; } else if (lm.hold > 0) lm.hold--; else lm.tgt += (1 - lm.tgt) * rel;
      g += (lm.tgt - g) * (lm.tgt < g ? att : 0.02); const j = lm.i, x = lm.bl[j] * g, y = lm.br[j] * g; lm.bl[j] = l; lm.br[j] = r; lm.i = j + 1 >= la ? 0 : j + 1;
      oL[i] = x > 0.97 ? 0.97 : x < -0.97 ? -0.97 : x; oR[i] = y > 0.97 ? 0.97 : y < -0.97 ? -0.97 : y; const z = Math.abs(x) + Math.abs(y); if (z > pk) pk = z;
    }
    lm.g = g; this.peak = Math.max(this.peak * 0.94, pk * 0.5);
  }
  meters() {
    const b = this.bowls.map(m => { const a = m.re, c = m.im, x = a[0] + a[1], y = c[0] + c[1]; return [Math.sqrt(x * x + y * y), Math.sqrt(a[2] * a[2] + c[2] * c[2]) + Math.sqrt(a[4] * a[4] + c[4] * c[4]), m.goal]; });
    const e = this.out; this.out = []; return { b, th: this.th.env, pk: this.peak, a: this.fallA.level, f: this.fallB.level, r: this.rain.level, ev: e, run: this.run, br: this.br, arc: this.arc ? { t: this.arc.t, v: this.arc.v, done: this.arc.done } : null, gong: this.gong.alive ? this.gong.env : 0 };
  }
}
if (typeof module !== 'undefined') module.exports = { DorjeEngine, DEFAULTS, SETS, LAND };
