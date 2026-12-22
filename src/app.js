'use strict';
{
const $ = id => document.getElementById(id), DSP = $('src-dsp').textContent, LAME = $('src-lame').textContent;
const { DEFAULTS, SETS } = new Function(DSP + '\nreturn { DEFAULTS, SETS };')();
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

// ------------------------------------------------------------------ words and numbers
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const note = hz => { const m = Math.round(69 + 12 * Math.log2(hz / 440)); return NOTES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };
const hzT = v => v < 100 ? v.toFixed(1) + ' Hz' : Math.round(v) + ' Hz';
const pitch = v => note(v) + ', ' + hzT(v);
const secs = v => v < 10 ? v.toFixed(1) + ' s' : v < 100 ? Math.round(v) + ' s' : (v / 60).toFixed(1) + ' min';
const metres = v => v < 10 ? v.toFixed(1) + ' m' : Math.round(v) + ' m';
const pct = v => String(Math.round(v));
const LANDS = ['Deep pool', 'Stone slab', 'Broken rocks', 'Down a wall', 'Hard floor', 'Mud', 'Moss', 'Wood deck'];
const LANDW = ['into a deep pool', 'onto a stone slab', 'over broken rocks', 'down a rock wall', 'onto a hard floor', 'into mud', 'onto moss', 'onto a wood deck'];
const RAINS = ['Leaves', 'Tin roof', 'Window', 'Tent', 'Courtyard', 'Pond', 'Umbrella'];
const RAINW = ['on leaves', 'on a tin roof', 'on a window', 'on a tent', 'on a stone courtyard', 'on a pond', 'on an umbrella'];
const TERR = ['Open plain', 'Valley', 'Mountains', 'Canyon'];
const TUNES = ['Hand-beaten', 'Seven notes', 'Pentatonic', 'Fifths', 'Night minor', 'Bhairav', 'Close pairs', 'Solfeggio'];
const flowW = v => v < 12 ? 'Trickle' : v < 35 ? 'Gentle' : v < 62 ? 'Steady' : v < 85 ? 'Heavy' : 'Torrent';

// ------------------------------------------------------------------ every control
const r = (k, label, min, max, o) => Object.assign({ k, label, min, max }, o || {});
const c = (k, label, opts, o) => Object.assign({ k, label, opts }, o || {});
const fallCtl = (x, n) => [
  { shapes: x, label: 'Start from' },
  c(x + 'Land', 'Lands', LANDS, { full: 1 }),
  r(x + 'H', 'Height', 1, 120, { log: 1, f: metres, ends: ['Garden spout', 'Cliff'] }),
  r(x + 'Flow', 'Water', 0, 100, { f: flowW, ends: ['Trickle', 'Torrent'] }),
  r(x + 'Weight', 'Weight', 0, 100, { ends: ['Light', 'Deep roar'] }),
  r(x + 'Spray', 'Spray', 0, 100, { ends: ['None', 'Hissing'] }),
  r(x + 'Bub', 'Bubbles', 0, 100, {}),
  r(x + 'Surge', 'Surge', 0, 100, { hint: 'Water landing in clumps. Stronger from a height.' }),
  r(x + 'Dist', 'How far away', 0, 100, { f: v => metres(2 * Math.pow(150, v / 100)) }),
  r(x + 'Wall', 'Heard through a wall', 0, 100, { ends: ['In the open', 'Next room'] }),
  r(x + 'Wide', 'Width', 0, 100, {}),
  r(x + 'Pan', 'Left or right', -100, 100, { f: v => Math.abs(v) < 4 ? 'Centre' : (v < 0 ? 'Left ' : 'Right ') + Math.abs(Math.round(v)) })
];
const fallSum = x => p => metres(p[x + 'H']) + ' ' + LANDW[p[x + 'Land']] + ', ' + flowW(p[x + 'Flow']).toLowerCase();
const CH = [
  { id: 'bowl', name: 'Singing bowls', sum: p => ['Struck', 'Rim-sung', 'Struck and sung'][p.bowlMode] + ', lowest bowl ' + pitch(p.root), ctl: [
    c('bowlMode', 'Played', ['Struck', 'Rim-sung', 'Both']), c('order', 'Order', ['Wander', 'Climb', 'Descend', 'Root and answer']),
    c('set', 'Tuning', TUNES, { full: 1 }),
    r('root', 'Lowest bowl', 50, 340, { log: 1, f: pitch }), r('pace', 'Time between strikes', 0.6, 60, { log: 1, f: secs }),
    r('ring', 'Ring', 4, 90, { log: 1, f: secs, hint: 'How long a strike takes to die away.' }), r('wob', 'Wobble speed', 0, 8, { step: 0.05, f: v => v.toFixed(2) + ' Hz', hint: 'The slow wah-wah inside each note.' }),
    r('wobDepth', 'Wobble depth', 0, 100), r('bright', 'Overtones', 0, 100, { ends: ['Pure', 'Shimmering'] }),
    r('mallet', 'Mallet', 0, 100, { f: v => v < 25 ? 'Felt' : v < 55 ? 'Leather' : v < 80 ? 'Suede on wood' : 'Bare wood', ends: ['Felt', 'Wood'] }), r('force', 'Strike force', 5, 100),
    c('together', 'Bowls per strike', ['1', '2', '3'], { from: 1 }), r('human', 'Looseness', 0, 100, { ends: ['Clockwork', 'By hand'] }),
    r('rimSpeed', 'Stick speed on the rim', 0.1, 2.5, { step: 0.05, f: v => v.toFixed(2) + ' turns/s' }), r('water', 'Water in the bowls', 0, 100, { ends: ['Dry', 'Full'], hint: 'Lowers the note and makes it bend.' }),
    { seven: 1, label: 'Each bowl' }] },
  { id: 'gong', name: 'Gong', sum: p => 'About every ' + secs(p.gongPace) + ', ' + pitch(p.gongHz), ctl: [{ hits: [['Strike the gong', { t: 'gong' }]] }, r('gongHz', 'Size', 24, 110, { log: 1, f: pitch, ends: ['Huge', 'Small'] }), r('gongPace', 'Time between strikes', 6, 240, { log: 1, f: secs }), r('gongBloom', 'Bloom', 0, 100, { hint: 'The roar that swells up after the hit.' }), r('gongRing', 'Ring', 6, 80, { log: 1, f: secs })] },
  { id: 'ting', name: 'Tingsha bells', sum: p => 'About every ' + secs(p.tingPace) + ', ' + hzT(p.tingHz), ctl: [{ hits: [['Ring the bells', { t: 'ting' }]] }, r('tingHz', 'Pitch', 900, 3600, { log: 1, f: hzT }), r('tingPace', 'Time between rings', 4, 180, { log: 1, f: secs }), r('tingBeat', 'Shimmer', 0, 14, { step: 0.1, f: v => v.toFixed(1) + ' Hz' })] },
  { id: 'a', name: 'Waterfall', sum: fallSum('a'), ctl: fallCtl('a') },
  { id: 'b', name: 'Second waterfall', sum: fallSum('b'), ctl: fallCtl('b') },
  { id: 'rain', name: 'Rain', sum: p => (p.rainHeavy < 25 ? 'Light' : p.rainHeavy < 60 ? 'Steady' : p.rainHeavy < 85 ? 'Heavy' : 'Cloudburst') + ' ' + RAINW[p.rainLand], ctl: [c('rainLand', 'Falls on', RAINS, { full: 1 }), r('rainHeavy', 'How heavy', 0, 100, { ends: ['Drizzle', 'Cloudburst'] }), r('rainDrop', 'Drop size', 0, 100, { ends: ['Fine', 'Fat'] }), r('rainNear', 'Drops near you', 0, 100), r('rainGust', 'Comes in waves', 0, 100), r('rainIn', 'Heard from indoors', 0, 100)] },
  { id: 'th', name: 'Thunder', sum: p => 'About every ' + secs(p.thEvery) + ', ' + (p.thDist < 0.6 ? 'right overhead' : p.thDist < 1 ? Math.round(p.thDist * 1000) + ' m away' : p.thDist.toFixed(1) + ' km away'), ctl: [
    { hits: [['Overhead crack', { t: 'bolt', k: 'crack' }], ['Long roll', { t: 'bolt', k: 'roll' }], ['Double strike', { t: 'bolt', k: 'double' }], ['Far off', { t: 'bolt', k: 'far' }], ['My settings', { t: 'bolt', k: 'now' }]] },
    r('thShake', 'Shake', 0, 100, { ends: ['None', 'Chest and floor'], hint: 'The part below 75 Hz that you feel. Use headphones or a subwoofer.' }), r('thPower', 'Weight', 0, 100, { ends: ['Sharp', 'Massive'] }),
    r('thCrack', 'Crack', 0, 100, { hint: 'The rip before the boom. Fades beyond about 3 km.' }), r('thRoll', 'Roll', 0, 100, { ends: ['One clap', 'Rolls for ages'] }),
    r('thDist', 'Distance', 0.1, 12, { log: 1, f: v => v < 1 ? Math.round(v * 1000) + ' m' : v.toFixed(1) + ' km', hint: 'Thunder follows its flash by about 3 seconds per km.' }), r('thVary', 'Vary the distance', 0, 100),
    r('thEvery', 'Time between strikes', 5, 300, { log: 1, f: secs }), r('thDuck', 'Hush the rest', 0, 100, { hint: 'Everything else dips while it hits.' }), c('thLand', 'Echoes off', TERR, { full: 1 })] },
  { id: 'wind', name: 'Wind', sum: p => (p.windForce < 30 ? 'Breeze' : p.windForce < 65 ? 'Mountain wind' : 'Gale') + (p.windFlags > 8 ? ' with prayer flags' : ''), ctl: [r('windForce', 'Strength', 0, 100), r('windGust', 'Gusts', 0, 100), r('windHowl', 'Howl', 0, 100), r('windFlags', 'Prayer flags', 0, 100)] },
  { id: 'str', name: 'Stream', sum: p => p.strSize < 35 ? 'Small brook' : p.strSize < 70 ? 'Running stream' : 'River', ctl: [r('strSize', 'Size', 0, 100, { ends: ['Brook', 'River'] }), r('strBub', 'Babble', 0, 100)] },
  { id: 'drip', name: 'Cave drips', sum: p => p.dripPace < 30 ? 'Slow' : p.dripPace < 70 ? 'Steady' : 'Quick', ctl: [r('dripPace', 'Pace', 0, 100), r('dripTone', 'Pitch', 0, 100, { ends: ['Deep', 'High'] })] },
  { id: 'bug', name: 'Crickets', sum: p => p.bugMany < 30 ? 'One or two' : p.bugMany < 70 ? 'A few' : 'A field of them', ctl: [r('bugMany', 'How many', 0, 100), r('bugHz', 'Pitch', 2600, 6000, { f: hzT })] },
  { id: 'fire', name: 'Fire', sum: p => p.fireSize < 40 ? 'Small fire' : 'Bonfire', ctl: [r('fireSize', 'Size', 0, 100), r('fireCrack', 'Crackle', 0, 100)] },
  { id: 'hum', name: 'Deep hum', sum: p => (p.humTone < 40 ? 'Brown rumble' : 'Low drone') + ' at ' + hzT(p.humHz), ctl: [r('humHz', 'Pitch', 24, 110, { log: 1, f: hzT }), r('humTone', 'Character', 0, 100, { ends: ['Rumble', 'Drone'] })] },
  { id: 'room', name: 'Room around the bowls', none: 1, sum: p => p.room < 20 ? 'Small room' : p.room < 50 ? 'Stone hall' : p.room < 78 ? 'Temple' : 'Cavern', ctl: [r('room', 'Size', 0, 100, { ends: ['Small room', 'Cavern'] }), r('roomMix', 'Echo amount', 0, 100), r('roomTone', 'Walls', 0, 100, { ends: ['Cloth', 'Bare stone'] })] }
];
const SPEC = {}; for (const ch of CH) for (const q of ch.ctl) if (q.k) SPEC[q.k] = q;

const SHAPES = [
  ['Garden spout', { H: 1.2, Flow: 12, Land: 0, Weight: 15, Spray: 20, Bub: 85, Surge: 15, Dist: 0, Wide: 25 }],
  ['Rock steps', { H: 4, Flow: 38, Land: 2, Weight: 35, Spray: 45, Bub: 60, Surge: 30, Dist: 5, Wide: 60 }],
  ['Wall of water', { H: 9, Flow: 55, Land: 3, Weight: 30, Spray: 60, Bub: 45, Surge: 15, Dist: 5, Wide: 85 }],
  ['Cliff veil', { H: 70, Flow: 28, Land: 2, Weight: 40, Spray: 70, Bub: 25, Surge: 70, Dist: 25, Wide: 70 }],
  ['Jungle plunge', { H: 28, Flow: 72, Land: 0, Weight: 75, Spray: 45, Bub: 70, Surge: 45, Dist: 12, Wide: 85 }],
  ['Slab slap', { H: 14, Flow: 45, Land: 1, Weight: 45, Spray: 65, Bub: 10, Surge: 55, Dist: 5, Wide: 65 }],
  ['Mud chute', { H: 10, Flow: 55, Land: 5, Weight: 80, Spray: 5, Bub: 60, Surge: 55, Dist: 5, Wide: 60 }],
  ['Spillway', { H: 50, Flow: 100, Land: 4, Weight: 95, Spray: 60, Bub: 10, Surge: 40, Dist: 15, Wide: 100 }]
];

// ------------------------------------------------------------------ scenes: only what differs from the defaults
const F = (x, i, o) => { const a = {}; a[x + 'On'] = 1; for (const k in SHAPES[i][1]) a[x + k] = SHAPES[i][1][k]; for (const k in o || {}) a[x + k] = o[k]; return a; };
const S = (n, d, ...o) => ({ n, d, p: Object.assign({}, ...o) });
const SCENES = [
  ['Bowls', [
    S('First light', 'Slow felt strikes in a stone hall', { pace: 9, ring: 40, root: 110, room: 48 }),
    S('Deep temple', 'Big bowls, a huge gong, long echo', { root: 65, ring: 65, pace: 14, wob: 0.6, room: 72, roomMix: 48, mallet: 12, order: 3, set: 3, gongOn: 1, gongHz: 36, gongPace: 70, gongRing: 45, gongLvl: 58, humOn: 1, humLvl: 34, humHz: 32 }),
    S('Endless rim', 'Bowls sung without a break', { bowlMode: 1, root: 98, set: 2, wob: 0.7, rimSpeed: 0.35, room: 60, roomMix: 45, pace: 12 }),
    S('Slow wobble', 'Close pairs beating against each other', { set: 6, together: 2, root: 82, wob: 0.45, wobDepth: 100, ring: 60, pace: 13, bright: 25 }),
    S('Water bowls', 'Half-full bowls that bend and slosh', { water: 62, root: 165, mallet: 55, pace: 5, bright: 60, set: 2, dripOn: 1, dripLvl: 34 }),
    S('Bhairav dawn', 'Morning raga notes, climbing', { set: 5, order: 1, pace: 5.5, root: 131, ring: 28, room: 40, tingOn: 1, tingPace: 55 }),
    S('Solfeggio', 'Seven bowls from 174 to 852 Hz', { set: 7, root: 174, pace: 6, ring: 48, mallet: 30, order: 1, bowlLvl: 92 })
  ]],
  ['Waterfalls', [
    S('Behind the falls', 'A plunge pool with bowls ringing through', F('a', 4), { pace: 10, root: 98, room: 62 }),
    S('Monsoon cliff', 'Seventy metres of water breaking up in the air', F('a', 3, { Flow: 60, Weight: 75 }), F('b', 4, { Dist: 55, Lvl: 45 }), { bowlOn: 0, windOn: 1, windLvl: 40 }),
    S('Stone and steel', 'Water slapping a slab, wood on bronze', F('a', 5), { mallet: 85, pace: 5, root: 147, bright: 70 }),
    S('Wall of water', 'A sheet sliding down rock, rims singing', F('a', 2), { bowlMode: 1, root: 110, set: 3 }),
    S('Mud chute', 'Thick, dull and heavy', F('a', 6, { Lvl: 78 }), { bowlOn: 0, humOn: 1, humLvl: 35 }),
    S('Garden spout', 'A thin stream into a pool, small bells', F('a', 0, { Lvl: 90 }), { root: 196, set: 2, pace: 7, tingOn: 1, tingPace: 26, tingLvl: 34, bugOn: 1, bugLvl: 20 }),
    S('Two falls', 'Rock steps on the left, a far plunge on the right', F('a', 1, { Pan: -70 }), F('b', 4, { Pan: 70, Dist: 45, Lvl: 65 }), { pace: 12, bowlLvl: 62 }),
    S('Spillway', 'Everything the dam has', F('a', 7, { Lvl: 85 }), { bowlOn: 0 })
  ]],
  ['Storms', [
    S('Thunder temple', 'Close strikes, bowls answering', { thOn: 1, thDist: 0.7, thEvery: 28, thShake: 95, rainOn: 1, rainLand: 4, rainHeavy: 55, rainLvl: 52, pace: 11, root: 82, room: 62, thLand: 2 }),
    S('Floor shaker', 'Only thunder, as heavy as it goes', { bowlOn: 0, thOn: 1, thDist: 0.45, thVary: 60, thEvery: 16, thPower: 100, thShake: 100, thCrack: 75, thRoll: 80, thLvl: 100, rainOn: 1, rainLand: 0, rainHeavy: 40, rainLvl: 38 }),
    S('Mountain storm', 'Echoing peaks, wind and prayer flags', { thOn: 1, thDist: 2.2, thEvery: 35, thRoll: 90, thLand: 2, windOn: 1, windForce: 68, windFlags: 55, windHowl: 50, windLvl: 58, pace: 15, root: 73, bowlLvl: 62 }),
    S('Tin roof', 'Cloudburst on metal, thunder on top', { bowlOn: 0, rainOn: 1, rainLand: 1, rainHeavy: 80, rainDrop: 65, rainLvl: 66, thOn: 1, thDist: 1.1, thEvery: 32, thShake: 90 }),
    S('Canyon', 'Every strike slaps off both walls', { thOn: 1, thLand: 3, thDist: 0.6, thEvery: 24, thCrack: 85, thRoll: 40, bowlOn: 0, ...F('a', 3, { Dist: 40, Lvl: 66 }) }),
    S('Storm over the falls', 'Water and thunder together', F('a', 4, { Lvl: 68 }), { thOn: 1, thDist: 0.9, thEvery: 30, thShake: 100, thDuck: 60, rainOn: 1, rainLvl: 38, pace: 16, root: 65, bowlLvl: 66 }),
    S('Distant front', 'Rumbles far off, rain on leaves', { thOn: 1, thDist: 6, thVary: 30, thEvery: 26, thRoll: 85, thLvl: 82, rainOn: 1, rainHeavy: 30, rainLvl: 48, pace: 14, bowlLvl: 58 })
  ]],
  ['Night', [
    S('Heavy sleep', 'Brown rumble, a far fall, no surprises', F('a', 4, { Dist: 40, Spray: 12, Weight: 90, Surge: 15 }), { bowlOn: 0, humOn: 1, humLvl: 62, humHz: 42, humTone: 15 }),
    S('Tent in the rain', 'Fat drops on canvas, thunder moving away', { bowlOn: 0, rainOn: 1, rainLand: 3, rainHeavy: 52, rainLvl: 66, thOn: 1, thDist: 4.5, thEvery: 60, thRoll: 85, thCrack: 0, thLvl: 80 }),
    S('Next-door waterfall', 'Heard through a thick wall', F('a', 4, { Wall: 72, Lvl: 82, Weight: 80 }), { bowlOn: 0, humOn: 1, humLvl: 36 }),
    S('Cave', 'Drips, a rim-sung bowl, a long dark echo', { bowlMode: 1, root: 73, set: 3, dripOn: 1, dripPace: 28, dripLvl: 48, room: 88, roomMix: 62, roomTone: 25, bowlLvl: 58, strOn: 1, strLvl: 24, strSize: 15 }),
    S('Fire and bowls', 'Crackle, crickets, slow bronze', { fireOn: 1, fireLvl: 60, bugOn: 1, bugLvl: 26, bugMany: 30, pace: 13, root: 98, room: 25, windOn: 1, windLvl: 22, windForce: 25 }),
    S('Low drone', 'One endless note with a gong under it', { bowlMode: 1, root: 62, set: 3, b3: 0, b4: 0, b5: 0, b6: 0, b7: 0, humOn: 1, humHz: 31, humTone: 75, humLvl: 52, gongOn: 1, gongHz: 31, gongPace: 120, gongLvl: 48, room: 66 })
  ]]
];

// ------------------------------------------------------------------ state
const st = Object.assign({}, DEFAULTS), ui = Object.assign({ flash: !calm, wake: true, len: 15, fmt: 'mp3', loop: true, tab: 'scenes', name: 'Storm over the falls', desc: '' }, store.get('dorje-ui', {}));
const KEEP = ['vol', 'out', 'drift'];
let ctx = null, node = null, on = false, eng = null, wl = null, meter = { b: [], th: 0, run: 0 }, timerEnd = 0, timerMin = 0;
const send = m => { if (node && node.port) node.port.postMessage(m); else if (eng) { if (m.set) for (const k in m.set) eng.set(k, m.set[k]); if (m.all) eng.setAll(m.all); if (m.ev) eng.event(m.ev); } };
let saveT = 0; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { store.set('dorje-state', st); store.set('dorje-ui', ui); }, 250); };
const put = (k, v) => { if (!(k in st) || !isFinite(v)) return; st[k] = +v; send({ set: { [k]: +v } }); persist(); };
function clean(o) { const p = {}; for (const k in o) if (k in DEFAULTS && isFinite(o[k])) { const q = SPEC[k]; p[k] = q && !q.opts ? Math.min(q.max, Math.max(q.min, +o[k])) : +o[k]; } return p; }
function useScene(p, name, desc) { const keep = {}; for (const k of KEEP) keep[k] = st[k]; Object.assign(st, DEFAULTS, clean(p), keep); ui.name = name; ui.desc = desc || ''; send({ all: Object.assign({}, st) }); syncAll(); persist(); }
const edited = () => { if (!ui.name.endsWith(', edited')) { ui.name += ', edited'; showNow(); for (const b of document.querySelectorAll('.scene')) b.setAttribute('aria-pressed', 'false'); } };

// ------------------------------------------------------------------ audio
const PROC = `
class DorjeProc extends AudioWorkletProcessor {
  constructor(o) { super(); const d = o.processorOptions; this.e = new DorjeEngine(sampleRate, d.seed, d.params); this.e.warm(); this.e.runT = 0; this.k = 0; this.port.onmessage = m => { const x = m.data; if (x.set) for (const k in x.set) this.e.set(k, x.set[k]); if (x.all) this.e.setAll(x.all); if (x.ev) this.e.event(x.ev); }; }
  process(i, o) { const c = o[0], n = c[0].length; for (let a = 0; a < n; a += 128) this.e.render(a ? c[0].subarray(a) : c[0], c.length > 1 ? (a ? c[1].subarray(a) : c[1]) : new Float32Array(n), Math.min(128, n - a)); if (++this.k % 12 === 0) this.port.postMessage(this.e.meters()); return true; }
}
registerProcessor('dorje', DorjeProc);`;
async function openAudio() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('This browser has no Web Audio.');
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  if (ctx) { const old = ctx; ctx = null; try { node && node.disconnect(); } catch (e) {} try { old.close(); } catch (e) {} } node = null; eng = null;
  const cx = ctx = new AC({ latencyHint: 'playback' }); cx.resume(); const opt = { seed: (Date.now() & 0x7fffffff) | 1, params: Object.assign({}, st) };
  if (cx.audioWorklet && window.AudioWorkletNode) {
    const u = URL.createObjectURL(new Blob([DSP + PROC], { type: 'application/javascript' }));
    try { await cx.audioWorklet.addModule(u); node = new AudioWorkletNode(cx, 'dorje', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: opt }); node.port.onmessage = m => onMeter(m.data); node.connect(cx.destination); } catch (e) { node = null; } URL.revokeObjectURL(u);
  }
  if (!node) {  // older browsers
    const E = new Function(DSP + '\nreturn DorjeEngine;')(); eng = new E(cx.sampleRate, opt.seed, opt.params); eng.warm(); eng.runT = 0; const sp = cx.createScriptProcessor(4096, 0, 2); let k = 0;
    sp.onaudioprocess = e => { const l = e.outputBuffer.getChannelData(0), q = e.outputBuffer.getChannelData(1); for (let a = 0; a < l.length; a += 128) eng.render(l.subarray(a), q.subarray(a), 128); if (++k % 1 === 0) onMeter(eng.meters()); }; sp.connect(cx.destination); ctx._sp = sp;
  }
  if (cx.state !== 'running') await Promise.race([cx.resume(), new Promise(f => setTimeout(f, 1500))]);
}
let starting = null;
async function start() {
  if (on) return; if (starting) return starting;
  starting = (async () => { try { $('stat-t').textContent = 'Starting'; await openAudio(); on = true; send({ ev: { t: 'run', v: 1, s: 1.4 } }); keepAwake(true); media(); armTimer(); } catch (e) { $('stat-t').textContent = 'Sound could not start. Tap Start again.'; } starting = null; showPlay(); wakeLoop(); })();
  return starting;
}
function stop(fade) {
  if (!on) return; on = false; const f = fade || 1.2, cx = ctx; send({ ev: { t: 'run', v: 0, s: f } }); keepAwake(false); timerEnd = 0; showPlay(); media();
  setTimeout(() => { if (!on && ctx === cx && cx) { try { cx.suspend(); } catch (e) {} meter = { b: [], th: 0, run: 0 }; } }, f * 1000 + 300);
}
async function keepAwake(v) { try { if (v && ui.wake && navigator.wakeLock && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } else if (!v && wl) { const w = wl; wl = null; await w.release(); } } catch (e) { wl = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !on) return; keepAwake(true); wakeLoop();
  if (ctx && ctx.state !== 'running') { ctx.resume().catch(() => {}); setTimeout(() => { if (on && ctx && ctx.state !== 'running') { on = false; showPlay(); $('stat-t').textContent = 'Paused by the phone. Tap Start.'; } }, 1500); }
});
function media() { try { if (!('mediaSession' in navigator)) return; navigator.mediaSession.metadata = new MediaMetadata({ title: ui.name, artist: 'Dorje' }); navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; navigator.mediaSession.setActionHandler('play', start); navigator.mediaSession.setActionHandler('pause', () => stop()); } catch (e) {} }
function showPlay() { const b = $('play'); b.textContent = on ? 'Stop' : 'Start'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $('stat').classList.toggle('live', on); $('stat-t').textContent = on ? (timerEnd ? left() : 'Playing') : 'Silent'; }
const left = () => { const m = Math.ceil((timerEnd - Date.now()) / 60000); return m > 1 ? 'Stops in ' + m + ' min' : 'Stopping soon'; };
function armTimer() { timerEnd = on && timerMin ? Date.now() + timerMin * 60000 : 0; showPlay(); }
setInterval(() => { if (!on || !timerEnd) return; const d = timerEnd - Date.now(); if (d <= 30000) stop(Math.max(4, d / 1000)); else $('stat-t').textContent = left(); }, 1000);

// ------------------------------------------------------------------ the table of bowls
const cv = $('table'), g2 = cv.getContext('2d'); let W = 0, H = 0, D = 1, sprites = [], rings = [], flash = 0, amps = [0, 0, 0, 0, 0, 0, 0], over = [0, 0, 0, 0, 0, 0, 0], sing = [0, 0, 0, 0, 0, 0, 0], ph = 0, looping = false, last = 0;
const SPOT = [[0.5, 0.49, 0.190], [0.205, 0.243, 0.160], [0.765, 0.21, 0.146], [0.86, 0.545, 0.124], [0.68, 0.815, 0.114], [0.355, 0.835, 0.104], [0.135, 0.625, 0.114]];
const bowlHz = i => st.root * (SETS[st.set] || SETS[0])[i] * Math.pow(2, st['t' + (i + 1)] / 1200) * (1 - 0.2 * st.water / 100);
function sprite(R, seed) {
  const pad = Math.ceil(R * 0.46), s = Math.ceil(R * 2 + pad * 2), c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), m = s / 2; let q = seed * 9301 + 49297; const rnd = () => (q = (q * 9301 + 49297) % 233280) / 233280;
  let gr = g.createRadialGradient(m + R * 0.06, m + R * 0.16, R * 0.72, m + R * 0.06, m + R * 0.16, R * 1.24); gr.addColorStop(0, 'rgba(30,2,4,.75)'); gr.addColorStop(1, 'rgba(30,2,4,0)'); g.fillStyle = gr; g.beginPath(); g.arc(m + R * 0.06, m + R * 0.16, R * 1.24, 0, 7); g.fill();
  const disc = (rr, f) => { g.beginPath(); g.arc(m, m, rr, 0, Math.PI * 2); g.fillStyle = f; g.fill(); };
  if (g.createConicGradient) { const k = g.createConicGradient(-2.3 + seed, m, m); [['#ffe9b8', 0], ['#c98a3a', 0.09], ['#7a4518', 0.22], ['#d79b48', 0.36], ['#ffdf9c', 0.47], ['#9a5f24', 0.6], ['#663711', 0.74], ['#c58638', 0.88], ['#ffe9b8', 1]].forEach(([a, t]) => k.addColorStop(t, a)); disc(R, k); } else disc(R, '#c98a3a');
  gr = g.createRadialGradient(m - R * 0.24, m - R * 0.28, R * 0.05, m, m, R * 0.9); gr.addColorStop(0, '#7c4416'); gr.addColorStop(0.45, '#9b5f22'); gr.addColorStop(0.8, '#5b2f10'); gr.addColorStop(1, '#2c1206'); disc(R * 0.9, gr);
  g.save(); g.beginPath(); g.arc(m, m, R * 0.89, 0, 7); g.clip();
  for (let k = 0; k < 7; k++) { const rr = R * (0.36 + k * 0.083), n = Math.round(rr * TAU / (R * 0.12)); for (let j = 0; j < n; j++) { const a = j / n * TAU + k * 0.4 + rnd() * 0.12, x = m + Math.cos(a) * rr, y = m + Math.sin(a) * rr, d = R * (0.038 + rnd() * 0.018); g.fillStyle = `rgba(20,6,0,${0.10 + rnd() * 0.14})`; g.beginPath(); g.arc(x + d * 0.25, y + d * 0.25, d, 0, 7); g.fill(); g.fillStyle = `rgba(255,214,140,${0.05 + rnd() * 0.10})`; g.beginPath(); g.arc(x - d * 0.2, y - d * 0.2, d * 0.72, 0, 7); g.fill(); } }
  gr = g.createLinearGradient(m - R, m - R, m + R * 0.7, m + R * 0.7); gr.addColorStop(0, 'rgba(15,3,0,.55)'); gr.addColorStop(0.42, 'rgba(15,3,0,0)'); gr.addColorStop(0.75, 'rgba(255,205,120,0)'); gr.addColorStop(1, 'rgba(255,205,120,.32)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); g.restore();
  g.lineWidth = Math.max(1, R * 0.012); g.strokeStyle = 'rgba(255,240,200,.55)'; g.beginPath(); g.arc(m, m, R * 0.985, 0, 7); g.stroke(); g.strokeStyle = 'rgba(25,8,0,.6)'; g.beginPath(); g.arc(m, m, R * 0.905, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,214,140,.22)'; g.beginPath(); g.arc(m, m, R * 0.30, 0, 7); g.stroke();
  return { c, off: s / 2 };
}
const TAU = Math.PI * 2;
function size() { const b = cv.getBoundingClientRect(); if (!b.width) return; D = Math.min(2.5, devicePixelRatio || 1); W = b.width; H = b.height; cv.width = Math.round(W * D); cv.height = Math.round(H * D); sprites = SPOT.map((s, i) => sprite(s[2] * W * D, i + 1)); draw(0); }
const at = i => [SPOT[i][0] * W, SPOT[i][1] * H, SPOT[i][2] * W];
function draw(dt) {
  const g = g2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
  const sh = calm ? 0 : Math.min(1, (meter.th || 0) * 1.5) * 7; g.setTransform(D, 0, 0, D, (Math.random() - 0.5) * sh * D, (Math.random() - 0.5) * sh * D); ph += dt;
  for (let i = 0; i < 7; i++) {
    const [x, y, R] = at(i), s = sprites[i], mute = !st['b' + (i + 1)] || !st.bowlOn, m = meter.b[i] || [0, 0, 0]; amps[i] += (Math.min(1, m[0] * 3.4) - amps[i]) * 0.5; over[i] += (Math.min(1, m[1] * 4) - over[i]) * 0.5; sing[i] += (m[2] - sing[i]) * 0.2; const a = amps[i], o = over[i];
    g.globalAlpha = mute && a < 0.03 ? 0.5 : 1; g.drawImage(s.c, x - s.off / D, y - s.off / D, s.c.width / D, s.c.height / D); g.globalAlpha = 1;
    if (st.water > 1) { g.fillStyle = `rgba(190,215,215,${0.06 + st.water / 100 * 0.14})`; g.beginPath(); g.arc(x, y, R * (0.45 + st.water / 100 * 0.4), 0, TAU); g.fill(); }
    if (a > 0.008 || o > 0.008) {   // standing waves: four petals for the lowest note, six for the overtones
      for (let k = 1; k <= 5; k++) { const rr = R * 0.165 * k, w4 = 0.16 * a * Math.cos(ph * 5.2 - k * 1.25), w6 = 0.10 * o * Math.cos(ph * 8.7 - k * 1.8); g.beginPath(); for (let j = 0; j <= 60; j++) { const t = j / 60 * TAU, q = rr * (1 + w4 * Math.cos(4 * t + i) + w6 * Math.cos(6 * t + i * 2)), px = x + Math.cos(t) * q, py = y + Math.sin(t) * q; j ? g.lineTo(px, py) : g.moveTo(px, py); } g.strokeStyle = `rgba(255,236,190,${Math.min(0.85, 0.75 * a + 0.35 * o)})`; g.lineWidth = 1.3; g.stroke(); }
      g.strokeStyle = `rgba(255,232,170,${Math.min(0.9, a)})`; g.lineWidth = 2.2; g.beginPath(); for (let j = 0; j <= 64; j++) { const t = j / 64 * TAU, q = R * (0.955 + 0.022 * a * Math.cos(2 * t + i) * Math.cos(ph * 14)); j ? g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q) : g.moveTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.stroke();
    }
    if (sing[i] > 0.04) { const t = drag && drag.i === i && drag.rub ? drag.a : ph * TAU * st.rimSpeed + i; g.lineCap = 'round'; g.strokeStyle = `rgba(255,226,150,${Math.min(1, sing[i] * 1.3)})`; g.lineWidth = Math.max(4, R * 0.09); g.beginPath(); g.arc(x, y, R * 0.955, t - 0.30, t); g.stroke(); g.lineCap = 'butt'; }
    g.fillStyle = mute ? 'rgba(251,238,216,.45)' : 'rgba(255,241,212,.92)'; g.font = `650 ${Math.max(13, R * 0.23)}px "Anek Latin",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(note(bowlHz(i)), x, y + 1);
  }
  for (const q of rings) { q.t += dt; const [x, y, R] = at(q.i), u = q.t / 0.8; if (u < 1) { g.strokeStyle = `rgba(255,214,130,${(1 - u) * (1 - u) * q.f})`; g.lineWidth = 3 * (1 - u) + 0.5; g.beginPath(); g.arc(x, y, R * (1 + 0.30 * Math.sqrt(u)), 0, TAU); g.stroke(); } } rings = rings.filter(q => q.t < 0.8);
  if (flash > 0) { flash = Math.max(0, flash - dt * 1.9); $('flash').style.opacity = (flash * flash * 0.5).toFixed(3); }
}
function loop(t) {
  if (!looping) return; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; const seen = cv.getBoundingClientRect().bottom > 0 && $('black').hidden; if (seen) draw(dt); else if (flash) { flash = 0; $('flash').style.opacity = 0; }
  const quiet = !on && !rings.length && flash <= 0 && amps.every(a => a < 0.004); if (quiet || document.visibilityState !== 'visible') { looping = false; if (quiet) draw(0); return; } requestAnimationFrame(loop);
}
function wakeLoop() { if (looping) return; looping = true; last = performance.now(); requestAnimationFrame(loop); }
let buzz = 0;
function onMeter(m) {
  meter = m; for (const e of m.ev || []) { if (e.t === 'bowl') rings.push({ i: e.i, t: 0, f: 0.4 + e.f * 0.6 }); else if (e.t === 'flash' && ui.flash && !calm && $('black').hidden) flash = Math.max(flash, e.d < 1 ? 1 : e.d < 4 ? 0.75 : 0.5); }
  if (m.th > 0.18 && on && navigator.vibrate && performance.now() > buzz) { buzz = performance.now() + 220; try { navigator.vibrate(Math.min(200, 60 + m.th * 260)); } catch (e) {} } wakeLoop();
}
// touch: a tap strikes, going round the rim makes it sing
let drag = null; const hit = (x, y) => { let b = -1, bd = 1e9; for (let i = 0; i < 7; i++) { const [cx, cy, R] = at(i), d = Math.hypot(x - cx, y - cy) / R; if (d < 1.1 && d < bd) { bd = d; b = i; } } return b; };
const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
cv.addEventListener('touchstart', e => { const t = e.touches[0], b = cv.getBoundingClientRect(); if (hit(t.clientX - b.left, t.clientY - b.top) >= 0) e.preventDefault(); }, { passive: false });
const strike = (i, f) => { send({ ev: { t: 'strike', i, f } }); };
cv.addEventListener('pointerdown', e => { const [x, y] = pos(e), i = hit(x, y); if (i < 0) return; try { cv.setPointerCapture(e.pointerId); } catch (q) {} const [cx, cy, R] = at(i), d = Math.min(1, Math.hypot(x - cx, y - cy) / R); drag = { i, id: e.pointerId, x, y, a: Math.atan2(y - cy, x - cx), turn: 0, rub: false, t: e.timeStamp, v: 0, was: on, f: 0.45 + 0.45 * d }; if (on) strike(i, drag.f); });
cv.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return; const [x, y] = pos(e), [cx, cy] = at(drag.i), a = Math.atan2(y - cy, x - cx); let da = a - drag.a; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; const dt = Math.max(1, e.timeStamp - drag.t); drag.a = a; drag.t = e.timeStamp; drag.turn += Math.abs(da); drag.v += (Math.abs(da) / dt * 1000 - drag.v) * 0.25;
  if (drag.turn > 0.6 && on) { drag.rub = true; send({ ev: { t: 'rim', i: drag.i, v: Math.min(1, 0.35 + drag.v / 9) } }); }
});
const drop = async e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.rub) send({ ev: { t: 'rim', i: d.i, v: 0 } }); if (!d.was && e.type === 'pointerup') { await start(); strike(d.i, d.f); } };
cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); cv.addEventListener('contextmenu', e => e.preventDefault());

// ------------------------------------------------------------------ building controls
const el = (t, a, ...k) => { const n = document.createElement(t); for (const x in a || {}) x === 'on' ? Object.entries(a.on).forEach(([e, f]) => n.addEventListener(e, f)) : x === 'text' ? n.textContent = a[x] : n.setAttribute(x, a[x]); for (const c of k) if (c) n.append(c); return n; };
const syncers = []; const syncAll = () => { for (const f of syncers) f(); showNow(); if (!looping && W) draw(0); };
const toPos = (q, v) => q.log ? Math.log(v / q.min) / Math.log(q.max / q.min) * 1000 : v, fromPos = (q, x) => q.log ? q.min * Math.pow(q.max / q.min, x / 1000) : x;
const paint = n => n.style.setProperty('--v', ((n.value - n.min) / (n.max - n.min) * 100).toFixed(2) + '%');
function slider(q, after) {
  const id = 'c-' + q.k, inp = el('input', { type: 'range', id, min: q.log ? 0 : q.min, max: q.log ? 1000 : q.max, step: q.log ? 1 : q.step || 1 }), out = el('output', { for: id }), f = q.f || pct;
  const sync = () => { inp.value = toPos(q, st[q.k]); paint(inp); out.textContent = f(st[q.k]); inp.setAttribute('aria-valuetext', out.textContent); };
  inp.addEventListener('input', () => { put(q.k, fromPos(q, +inp.value)); paint(inp); out.textContent = f(st[q.k]); inp.setAttribute('aria-valuetext', out.textContent); edited(); after && after(); }); syncers.push(sync);
  return el('div', { class: 'ctl' }, el('div', { class: 'row' }, el('label', { for: id, text: q.label }), out), inp, q.ends && el('div', { class: 'ends' }, el('span', { text: q.ends[0] }), el('span', { text: q.ends[1] })), q.hint && el('p', { class: 'hint', text: q.hint }));
}
function chips(q, after) {
  const box = el('div', { class: 'chips', role: 'group', 'aria-label': q.label }), from = q.from || 0; q.opts.forEach((t, i) => box.append(el('button', { text: t, on: { click: () => { put(q.k, i + from); if (q.k === 'set' && i === 7) put('root', 174); edited(); syncAll(); after && after(); } } })));
  syncers.push(() => [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', st[q.k] === i + from))); return el('div', { class: 'ctl' + (q.full ? ' full' : '') }, el('div', { class: 'lbl', text: q.label }), box);
}
function seven() {
  let pick = 0; const box = el('div', { class: 'chips seven' }), mini = el('div'), lab = el('div', { class: 'lbl' }), sw = el('button', { class: 'sw', role: 'switch', 'aria-label': 'This bowl on or off' }), lv = { inp: el('input', { type: 'range', min: 0, max: 100, 'aria-label': 'This bowl, level' }), out: el('output') }, tu = { inp: el('input', { type: 'range', min: -200, max: 200, 'aria-label': 'This bowl, fine tune in cents' }), out: el('output') };
  for (let i = 0; i < 7; i++) box.append(el('button', { on: { click: () => { pick = i; sync(); if (on) strike(i, 0.7); } } }));
  const sync = () => { [...box.children].forEach((b, i) => { b.replaceChildren(note(bowlHz(i)), el('small', { text: Math.round(bowlHz(i)) })); b.setAttribute('aria-pressed', i === pick); b.classList.toggle('mute', !st['b' + (i + 1)]); }); const n = pick + 1; lab.textContent = 'Bowl ' + n + ', ' + pitch(bowlHz(pick)); sw.setAttribute('aria-checked', !!st['b' + n]); lv.inp.value = st['g' + n]; lv.out.textContent = pct(st['g' + n]); tu.inp.value = st['t' + n]; tu.out.textContent = (st['t' + n] > 0 ? '+' : '') + pct(st['t' + n]) + ' cents'; paint(lv.inp); paint(tu.inp); };
  sw.addEventListener('click', () => { const k = 'b' + (pick + 1); put(k, st[k] ? 0 : 1); edited(); syncAll(); }); lv.inp.addEventListener('input', () => { put('g' + (pick + 1), +lv.inp.value); edited(); sync(); }); tu.inp.addEventListener('input', () => { put('t' + (pick + 1), +tu.inp.value); edited(); sync(); }); syncers.push(sync);
  mini.append(el('div', { class: 'row', style: 'align-items:center;padding:6px 0' }, lab, sw), el('div', { class: 'ctl' }, el('div', { class: 'row' }, el('label', { text: 'Level' }), lv.out), lv.inp), el('div', { class: 'ctl' }, el('div', { class: 'row' }, el('label', { text: 'Fine tune' }), tu.out), tu.inp));
  return el('div', { class: 'ctl full' }, el('div', { class: 'lbl', text: 'Each bowl' }), box, mini);
}
for (const ch of CH) {
  const onK = ch.id + 'On', lvK = ch.id + 'Lvl', sum = el('small'), body = el('div', { class: 'body', id: 'b-' + ch.id, hidden: '' }), ref = () => { sum.textContent = ch.sum(st); };
  const head = el('button', { class: 'ch-t', 'aria-expanded': 'false', 'aria-controls': 'b-' + ch.id }); head.innerHTML = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 1.5 10 7l-5.5 5.5"/></svg>'; head.append(el('span', {}, el('b', { text: ch.name }), sum));
  const box = el('div', { class: 'ch' }); head.addEventListener('click', () => { const o = body.hidden; body.hidden = !o; box.classList.toggle('open', o); head.setAttribute('aria-expanded', o); });
  const top = el('div', { class: 'ch-h' }, head); box.append(top);
  if (!ch.none) {
    const sw = el('button', { class: 'sw', role: 'switch', 'aria-label': ch.name }), lv = el('input', { type: 'range', min: 0, max: 100, id: 'c-' + lvK, 'aria-label': ch.name + ' level' }); top.append(sw);
    const flip = v => { put(onK, v); sync(); }; const sync = () => { sw.setAttribute('aria-checked', !!st[onK]); box.classList.toggle('off', !st[onK]); lv.value = st[lvK]; paint(lv); };
    sw.addEventListener('click', () => { flip(st[onK] ? 0 : 1); edited(); if (st[onK] && !on) start(); }); lv.addEventListener('input', () => { put(lvK, +lv.value); paint(lv); if (!st[onK] && +lv.value > 0) flip(1); edited(); }); syncers.push(sync); box.append(lv);
  }
  for (const q of ch.ctl) {
    if (q.hits) { const b = el('div', { class: 'chips hit' }); for (const [t, ev] of q.hits) b.append(el('button', { text: t, on: { click: async () => { await start(); send({ ev }); } } })); body.append(el('div', { class: 'ctl full' }, b)); }
    else if (q.shapes) { const b = el('div', { class: 'chips' }); for (const [t, o] of SHAPES) b.append(el('button', { text: t, on: { click: () => { for (const k in o) put(q.shapes + k, o[k]); put(q.shapes + 'On', 1); edited(); syncAll(); if (!on) start(); } } })); body.append(el('div', { class: 'ctl full' }, el('div', { class: 'lbl', text: 'Start from' }), b)); }
    else if (q.seven) body.append(seven()); else body.append(q.opts ? chips(q, ref) : slider(q, () => { ref(); if (q.k === 'root' || q.k === 'water') { for (const f of syncers) f(); if (!looping) draw(0); } }));
  }
  syncers.push(ref); box.append(body); $('mixer').append(box);
}
// master and settings
for (const k of ['vol', 'drift']) { const i = $('c-' + k), o = $('o-' + k), s = () => { i.value = st[k]; paint(i); o.textContent = pct(st[k]); }; i.addEventListener('input', () => { put(k, +i.value); paint(i); o.textContent = pct(st[k]); }); syncers.push(s); }
{ const b = document.querySelector('[data-k=out]'); ['Headphones', 'Phone speaker', 'Big speakers'].forEach((t, i) => b.append(el('button', { text: t, on: { click: () => { put('out', i); syncAll(); } } }))); syncers.push(() => [...b.children].forEach((x, i) => x.setAttribute('aria-pressed', st.out === i))); }
{ const b = $('timer'), T = [0, 15, 30, 45, 60, 90], s = () => [...b.children].forEach((x, i) => x.setAttribute('aria-pressed', timerMin === T[i])); T.forEach(m => b.append(el('button', { text: m ? m + ' min' : 'Never', on: { click: () => { timerMin = m; armTimer(); s(); $('timer-msg').textContent = m ? (on ? 'Fades out over the last 30 seconds.' : 'The countdown begins when you press Start.') : 'Plays until you stop it.'; } } }))); s(); }
const tog = (id, k, f) => { const b = $(id), s = () => b.setAttribute('aria-checked', !!ui[k]); b.addEventListener('click', () => { ui[k] = !ui[k]; s(); persist(); f && f(); }); s(); };
tog('s-flash', 'flash'); tog('s-wake', 'wake', () => { const w = ui.wake; keepAwake(false).then(() => w && on && keepAwake(true)); });
$('s-black').addEventListener('click', () => { $('black').hidden = false; }); $('black').addEventListener('click', () => { $('black').hidden = true; });
// scenes
function showNow() { $('now-n').textContent = ui.name; $('now-d').textContent = ui.desc; media(); }
const sceneBtn = (s, f) => { const b = el('button', { class: 'scene', 'aria-pressed': 'false', on: { click: f } }, s.n, s.d && el('small', { text: s.d })); syncers.push(() => b.setAttribute('aria-pressed', ui.name === s.n)); return b; };
for (const [g, list] of SCENES) $('scene-list').append(el('div', { class: 'grp' }, el('h2', { text: g }), el('div', { class: 'scenes' }, ...list.map(s => sceneBtn(s, () => { useScene(s.p, s.n, s.d); start(); })))));
let mine = store.get('dorje-mine', []); if (!Array.isArray(mine)) mine = [];
const diff = () => { const o = {}; for (const k in DEFAULTS) if (!KEEP.includes(k) && Math.abs(st[k] - DEFAULTS[k]) > 1e-6) o[k] = Math.round(st[k] * 1000) / 1000; return o; };
function drawMine() { $('mine').replaceChildren(...mine.map((s, i) => { const b = el('button', { class: 'scene', text: s.n, 'aria-pressed': ui.name === s.n, on: { click: () => { useScene(s.p, s.n, 'Your scene'); drawMine(); start(); } } }); return el('div', {}, b, el('button', { class: 'small', text: 'Delete', 'aria-label': 'Delete ' + s.n, on: { click: () => { mine.splice(i, 1); store.set('dorje-mine', mine); drawMine(); } } })); })); }
$('mine-add').addEventListener('click', () => { const n = $('mine-n').value.trim() || 'My mix ' + (mine.length + 1); mine = mine.filter(s => s.n !== n); mine.push({ n, p: diff() }); store.set('dorje-mine', mine); $('mine-n').value = ''; ui.name = n; ui.desc = 'Your scene'; syncAll(); drawMine(); persist(); $('mine-msg').textContent = 'Saved on this device.'; });
$('mine-link').addEventListener('click', async () => { const u = location.origin + location.pathname + '#m' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: ui.name.replace(', edited', ''), p: diff() })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); try { await navigator.clipboard.writeText(u); $('mine-msg').textContent = 'Link copied. Anyone who opens it hears this mix.'; } catch (e) { $('mine-msg').textContent = 'Could not copy. Your browser blocked the clipboard.'; } });
const pickR = (a, b) => a + Math.random() * (b - a), coin = p => Math.random() < p;
$('dice').addEventListener('click', () => {
  const p = {}, water = coin(0.75), storm = coin(0.5); Object.assign(p, { bowlOn: coin(0.85) ? 1 : 0, bowlMode: [0, 0, 1, 2][Math.random() * 4 | 0], root: pickR(58, 190), set: Math.random() * 7 | 0, order: Math.random() * 4 | 0, pace: pickR(5, 16), ring: pickR(20, 70), wob: pickR(0.3, 3), mallet: pickR(5, 80), bright: pickR(20, 75), room: pickR(20, 88), roomMix: pickR(25, 58), water: coin(0.2) ? pickR(20, 80) : 0 });
  if (water) { const i = Math.random() * SHAPES.length | 0; Object.assign(p, F('a', i, { H: pickR(1.5, 90), Dist: pickR(0, 45), Lvl: pickR(52, 78) })); if (coin(0.3)) Object.assign(p, F('b', Math.random() * SHAPES.length | 0, { Pan: pickR(-80, 80), Lvl: pickR(35, 58), Dist: pickR(20, 60) })); }
  if (storm) Object.assign(p, { thOn: 1, thDist: 0.3 * Math.pow(18, Math.random()), thEvery: pickR(16, 55), thPower: pickR(60, 100), thShake: pickR(75, 100), thRoll: pickR(35, 95), thCrack: pickR(20, 90), thLand: Math.random() * 4 | 0 });
  if (storm || coin(0.35)) Object.assign(p, { rainOn: 1, rainLand: Math.random() * 7 | 0, rainHeavy: pickR(20, 85), rainDrop: pickR(20, 80), rainLvl: pickR(38, 62) });
  if (coin(0.3)) Object.assign(p, { windOn: 1, windForce: pickR(20, 75), windLvl: pickR(25, 55), windFlags: coin(0.4) ? pickR(25, 70) : 0 }); if (coin(0.25)) Object.assign(p, { gongOn: 1, gongHz: pickR(28, 64), gongPace: pickR(35, 110) }); if (coin(0.25)) Object.assign(p, { humOn: 1, humHz: pickR(28, 60), humLvl: pickR(30, 55), humTone: pickR(0, 80) }); if (!water && !storm && coin(0.6)) Object.assign(p, [{ dripOn: 1, dripLvl: 42 }, { fireOn: 1 }, { strOn: 1, strLvl: 42 }, { bugOn: 1 }][Math.random() * 4 | 0]);
  if (!p.bowlOn && !water && !storm) p.bowlOn = 1; useScene(p, 'Surprise mix', CH.filter(q => p[q.id + 'On']).map(q => q.name).join(', ')); drawMine(); start();
});
$('play').addEventListener('click', () => on ? stop() : start());
// tabs
const TABS = ['scenes', 'mixer', 'save', 'set']; const tab = t => { ui.tab = t; for (const k of TABS) { $('t-' + k).setAttribute('aria-selected', k === t); $('t-' + k).tabIndex = k === t ? 0 : -1; $('p-' + k).hidden = k !== t; } persist(); };
for (const k of TABS) $('t-' + k).addEventListener('click', () => { const n = document.querySelector('.tabs'), y = n.getBoundingClientRect().top + scrollY; tab(k); if (scrollY > y - 4) scrollTo(0, y); });
$('tablist').addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; const i = (TABS.indexOf(ui.tab) + d + 4) % 4; tab(TABS[i]); $('t-' + TABS[i]).focus(); });

// ------------------------------------------------------------------ audio file
const WORK = `
self.onmessage = ({ data: d }) => {
  const sr = 48000, N = Math.round(d.secs * sr / 128) * 128, X = d.loop ? 8 * sr - (8 * sr) % 128 : 0, e = new DorjeEngine(sr, d.seed, d.params), L = new Float32Array(128), R = new Float32Array(128);
  e.run = 1; e.runT = 1; const warm = d.loop ? 6 : 0.05; for (let i = 0; i < warm * sr; i += 128) { e.render(L, R, 128); e.out.length = 0; }
  const mp3 = d.fmt === 'mp3' ? new lamejs.Mp3Encoder(2, sr, d.kbps) : null, B = 1152, l16 = new Int16Array(B), r16 = new Int16Array(B); let fill = 0, parts = [], held = 0, seed = 1;
  const dith = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const flush = f => { if (!parts.length || (!f && held < 400000)) return; self.postMessage({ parts }, parts.map(p => p.buffer)); parts = []; held = 0; };
  const out = (l, r) => { l16[fill] = Math.max(-32768, Math.min(32767, Math.round(l * 32767 + dith()))); r16[fill] = Math.max(-32768, Math.min(32767, Math.round(r * 32767 + dith()))); if (++fill === B) pack(B); };
  const pack = n => { let p; if (mp3) { p = new Uint8Array(mp3.encodeBuffer(n === B ? l16 : l16.subarray(0, n), n === B ? r16 : r16.subarray(0, n))); } else { const v = new Int16Array(n * 2); for (let i = 0; i < n; i++) { v[i * 2] = l16[i]; v[i * 2 + 1] = r16[i]; } p = new Uint8Array(v.buffer); } if (p.length) { parts.push(p); held += p.length; } fill = 0; flush(false); };
  const hL = new Float32Array(X), hR = new Float32Array(X), T = N + X, fi = 2 * sr, fo = 6 * sr; let t0 = Date.now();
  for (let t = 0; t < T; t += 128) {
    e.render(L, R, 128); e.out.length = 0;
    for (let i = 0; i < 128; i++) { const k = t + i;
      if (!d.loop) { const g = Math.min(1, k / fi) * Math.min(1, (N - k) / fo); out(L[i] * g, R[i] * g); }
      else if (k < X) { hL[k] = L[i]; hR[k] = R[i]; } else if (k < N) out(L[i], R[i]); else { const u = (k - N) / X * Math.PI / 2, a = Math.cos(u), b = Math.sin(u); out(L[i] * a + hL[k - N] * b, R[i] * a + hR[k - N] * b); } }
    if (t % (sr - sr % 128) === 0) self.postMessage({ at: t / T });
  }
  if (fill) pack(fill); if (mp3) { const p = new Uint8Array(mp3.flush()); if (p.length) parts.push(p); } flush(true); self.postMessage({ done: 1, frames: N });
};`;
const X = { w: null, blob: null, name: '', url: null }, LEN = [1, 5, 15, 30, 60], KBPS = 256;
const lenB = $('x-len'), fmtB = $('x-fmt');
function xs() { [...lenB.children].forEach((b, i) => { b.setAttribute('aria-pressed', ui.len === LEN[i]); }); [...fmtB.children].forEach((b, i) => b.setAttribute('aria-pressed', ui.fmt === ['mp3', 'wav'][i])); $('x-loop').setAttribute('aria-checked', !!ui.loop); const mb = ui.fmt === 'mp3' ? ui.len * 60 * KBPS / 8000 : ui.len * 60 * 0.192; $('x-size').textContent = 'About ' + (mb < 10 ? mb.toFixed(1) : Math.round(mb)) + ' MB. ' + (ui.fmt === 'mp3' ? 'Plays anywhere.' : 'Full quality, and repeats with no gap at all.') + (ui.fmt === 'wav' && ui.len > 15 ? ' Too big for a phone to build; pick 15 min or less, or MP3.' : ''); $('x-go').disabled = !!X.w && false; }
LEN.forEach(m => lenB.append(el('button', { text: m + ' min', on: { click: () => { ui.len = m; xs(); persist(); } } }))); ['MP3', 'WAV'].forEach(t => fmtB.append(el('button', { text: t, on: { click: () => { ui.fmt = t.toLowerCase(); xs(); persist(); } } }))); $('x-loop').addEventListener('click', () => { ui.loop = !ui.loop; xs(); persist(); }); xs();
const id3 = title => { const fr = (id, t) => { const b = new TextEncoder().encode(t), h = new Uint8Array(11 + b.length); h.set([...id].map(c => c.charCodeAt(0))); new DataView(h.buffer).setUint32(4, b.length + 1); h[10] = 3; h.set(b, 11); return h; }, f = [fr('TIT2', title), fr('TPE1', 'Dorje')], n = f.reduce((a, b) => a + b.length, 0), h = new Uint8Array([73, 68, 51, 3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]); return [h, ...f]; };
const wavHead = n => { const b = new DataView(new ArrayBuffer(44)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, 48000, true); b.setUint32(28, 192000, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n, true); return new Uint8Array(b.buffer); };
function endRender(msg) { if (X.w) { X.w.terminate(); X.w = null; } $('x-go').textContent = 'Make audio file'; $('x-msg').textContent = msg; if (!on) keepAwake(false); }
$('x-go').addEventListener('click', () => {
  if (X.w) { endRender('Cancelled.'); $('x-bar').style.width = '0'; return; } if (ui.fmt === 'wav' && ui.len > 15) { $('x-prog').hidden = false; $('x-msg').textContent = 'WAV stops at 15 min here. Pick a shorter length or MP3.'; return; }
  const title = ui.name.replace(', edited', ''), fmt = ui.fmt, parts = [], t0 = Date.now(), secsN = ui.len * 60; $('x-done').hidden = true; $('x-prog').hidden = false; $('x-bar').style.width = '0'; $('x-msg').textContent = 'Starting. Keep this open.'; $('x-go').textContent = 'Cancel'; if (X.url) { $('x-play').removeAttribute('src'); URL.revokeObjectURL(X.url); X.url = null; }
  const u = URL.createObjectURL(new Blob([DSP, '\n', LAME, '\n', WORK], { type: 'application/javascript' })); const w = X.w = new Worker(u); keepAwake(true);
  w.onerror = () => endRender('The file could not be made. Try a shorter length.');
  w.onmessage = ({ data: d }) => {
    if (d.parts) parts.push(...d.parts); if (d.at !== undefined) { $('x-bar').style.width = (d.at * 100).toFixed(1) + '%'; const el = (Date.now() - t0) / 1000; if (el > 1.5 && d.at > 0.01) { const r = el / d.at - el; $('x-msg').textContent = Math.round(d.at * 100) + '% done, ' + (r > 90 ? Math.ceil(r / 60) + ' min left' : Math.ceil(r) + ' s left') + '. Keep this open.'; } }
    if (d.done) { X.name = 'Dorje ' + title.replace(/[^\p{L}\p{N} ._-]/gu, '') + ' ' + ui.len + ' min.' + fmt; X.blob = fmt === 'mp3' ? new Blob([...id3(title), ...parts], { type: 'audio/mpeg' }) : new Blob([wavHead(d.frames * 4), ...parts], { type: 'audio/wav' }); URL.revokeObjectURL(u); endRender('Done. ' + (X.blob.size / 1e6).toFixed(1) + ' MB.'); $('x-bar').style.width = '100%'; X.url = URL.createObjectURL(X.blob); $('x-play').src = X.url; $('x-done').hidden = false; }
  };
  w.postMessage({ params: Object.assign({}, st, { out: st.out }), secs: secsN, fmt, kbps: KBPS, loop: ui.loop, seed: (Date.now() & 0x7fffffff) | 1 });
});
$('x-play').addEventListener('play', () => { if (on) stop(); });
$('x-save').addEventListener('click', async () => {
  if (!X.blob) return; const file = new File([X.blob], X.name, { type: X.blob.type });
  if (coarse) try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: X.name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = el('a', { href: X.url, download: X.name }); document.body.append(a); a.click(); a.remove();
});

// ------------------------------------------------------------------ begin
{
  const saved = store.get('dorje-state', null); let shared = null; try { const m = /^#m([\w-]+)$/.exec(location.hash); if (m) { shared = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); history.replaceState(null, '', location.pathname); } } catch (e) {}
  if (saved) Object.assign(st, clean(saved)); if (shared && shared.p) useScene(shared.p, String(shared.n || 'Shared mix').slice(0, 40), 'Shared with you'); else if (!saved) { const s = SCENES[2][1].find(q => q.n === 'Storm over the falls'); if (coarse) st.out = 0; useScene(s.p, s.n, s.d); }
  drawMine(); syncAll(); tab(TABS.includes(ui.tab) ? ui.tab : 'scenes'); new ResizeObserver(size).observe(cv); if (document.fonts) document.fonts.ready.then(() => { if (!looping) draw(0); });
}
if ('serviceWorker' in navigator && window.isSecureContext) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(g => { if (g.active) g.active.postMessage('check'); $('offline').textContent = 'Saved on this device. Works with no signal.'; }).catch(() => {}); });
window.__dorje = { st, get meter() { return meter; }, get on() { return on; }, get ctx() { return ctx; }, X, SCENES };
}
