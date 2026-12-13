// Tideglass Tactics — every sound synthesised in the browser: gull-cries
// for the cursor, a wet thock for hits, the bell for the Bellkeeper.
let ctx = null, muted = false;

export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;

function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const g = ctx.createGain(); g.gain.value = gain;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(880, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.05); tone(240, 0.1, 'sine', 0.04, 180); },
  hit: () => { noise(0.16, 0.16); tone(150, 0.18, 'square', 0.07, 70); },
  miss: () => tone(1200, 0.16, 'sine', 0.05, 500),
  death: () => { tone(320, 0.5, 'triangle', 0.1, 60); noise(0.4, 0.08, 0.05); },
  pearl: () => { tone(1320, 0.12, 'sine', 0.08); tone(1760, 0.2, 'sine', 0.08, null, 0.09); },
  flood: () => { noise(0.9, 0.14); tone(90, 0.9, 'sine', 0.1, 55); },
  bell: () => { tone(392, 1.1, 'sine', 0.14); tone(587, 0.9, 'sine', 0.07); tone(784, 0.6, 'sine', 0.04); },
  mark: () => tone(1560, 0.14, 'triangle', 0.08, 1180),
  turn: () => tone(660, 0.08, 'triangle', 0.05),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
};
