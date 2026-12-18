// Ember & Tide — every sound is synthesised live with WebAudio: card snaps,
// lantern flares, the clash of minions, a small harp figure when you win.
// No audio files, nothing to download, and M silences the table.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, delay = 0, slide = null } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.12, gain = 0.08, delay = 0, freq = 1800 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  draw() { noise({ dur: 0.09, gain: 0.05, freq: 2600 }); },
  play() { noise({ dur: 0.07, gain: 0.09, freq: 1400 }); tone(392, { type: 'triangle', dur: 0.12, gain: 0.07 }); },
  summon() { tone(262, { type: 'triangle', dur: 0.16, gain: 0.1 }); tone(523, { type: 'triangle', dur: 0.2, gain: 0.08, delay: 0.07 }); },
  attack() { noise({ dur: 0.16, gain: 0.12, freq: 700 }); tone(140, { type: 'sawtooth', dur: 0.18, gain: 0.07, slide: 70 }); },
  hurt() { tone(220, { type: 'square', dur: 0.14, gain: 0.05, slide: 130 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, { type: 'sine', dur: 0.24, gain: 0.07, delay: i * 0.08 })); },
  freeze() { tone(1245, { type: 'sine', dur: 0.3, gain: 0.06, slide: 880 }); noise({ dur: 0.2, gain: 0.03, freq: 4200 }); },
  shield() { tone(987, { type: 'triangle', dur: 0.22, gain: 0.09 }); noise({ dur: 0.1, gain: 0.05, freq: 3200 }); },
  death() { tone(330, { type: 'triangle', dur: 0.3, gain: 0.09, slide: 110 }); },
  flare() { tone(880, { type: 'sine', dur: 0.16, gain: 0.08, slide: 1320 }); },
  select() { tone(660, { type: 'sine', dur: 0.07, gain: 0.045 }); },
  error() { tone(185, { type: 'square', dur: 0.12, gain: 0.045 }); },
  turn() { tone(440, { type: 'triangle', dur: 0.14, gain: 0.06 }); tone(587, { type: 'triangle', dur: 0.16, gain: 0.06, delay: 0.09 }); },
  win() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.42, gain: 0.1, delay: i * 0.13 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.09, delay: i * 0.17 })); },
};
