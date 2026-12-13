// audio.js — synthesized WebAudio sound effects. No audio files, no network:
// every cue is oscillators and filtered noise shaped in code.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, lowpass = 1200, delay = 0) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

// Named cues the rest of the game triggers.
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noiseBurst(0.12, 0.045, 700); tone(196, 0.1, 'triangle', 0.04, 147); },
  sword: () => { noiseBurst(0.16, 0.12, 3200); tone(880, 0.12, 'sawtooth', 0.05, 220); },
  bow: () => { tone(1200, 0.14, 'triangle', 0.07, 500); noiseBurst(0.08, 0.05, 2400); },
  fire: () => { noiseBurst(0.4, 0.16, 900); tone(110, 0.35, 'sawtooth', 0.07, 55); },
  heal: () => { tone(523, 0.22, 'sine', 0.08); tone(784, 0.3, 'sine', 0.08, null, 0.1); },
  hurt: () => tone(180, 0.16, 'square', 0.07, 90),
  miss: () => noiseBurst(0.14, 0.05, 4000),
  crit: () => { tone(1320, 0.2, 'square', 0.07, 660); noiseBurst(0.2, 0.12, 3600); },
  death: () => { tone(320, 0.5, 'triangle', 0.1, 60); noiseBurst(0.45, 0.08, 600); },
  levelup: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, null, i * 0.09)),
  turn: () => { tone(392, 0.18, 'triangle', 0.09); tone(587, 0.24, 'triangle', 0.09, null, 0.12); },
  enemyTurn: () => { tone(262, 0.22, 'triangle', 0.09); tone(196, 0.3, 'triangle', 0.09, null, 0.14); },
  victory: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.17)),
};
