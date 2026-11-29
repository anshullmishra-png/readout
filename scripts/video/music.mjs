// "Minimal pulse": 30 s, 120 BPM, synthesised from scratch (no samples), 44.1 kHz stereo WAV.
// Before (0-6 s): soft pad and a clock-like tick. After (6 s on): kick and bass pulse join.
import { writeFileSync } from 'node:fs';

const SR = 44100, DUR = 30, N = SR * DUR, BEAT = 0.5;
const L = new Float32Array(N), R = new Float32Array(N);
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
const add = (i, l, r = l) => { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } };

// Chords, two bars (4 s) each: Am, F, C, G.
const CHORDS = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]];
const chordAt = (t) => CHORDS[Math.floor(t / 4) % 4];
const DROP = 6;

// Pad: soft harmonics, slow crossfade between chords, low-passed by a one-pole filter.
let lpL = 0, lpR = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const blend = Math.min(1, (t % 4) / 0.6);
  const prev = chordAt(Math.max(0, t - 4)), cur = chordAt(t);
  let sL = 0, sR = 0;
  for (const [chord, w] of [[prev, 1 - blend], [cur, blend]]) {
    if (w <= 0) continue;
    for (const f of chord) {
      const v = Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * 2 * f * t) + 0.12 * Math.sin(TAU * 3 * f * t);
      sL += w * v * (1 + 0.003 * Math.sin(TAU * 0.3 * t));
      sR += w * Math.sin(TAU * f * 1.003 * t + 0.4) * 0.9 + w * 0.3 * Math.sin(TAU * 2 * f * t + 1);
    }
  }
  const cutoff = t < DROP ? 0.06 : 0.12; // muffled before, opens up after
  lpL += cutoff * (sL - lpL); lpR += cutoff * (sR - lpR);
  // duck under the kick after the drop
  const phase = (t % BEAT) / BEAT;
  const duck = t >= DROP ? 0.55 + 0.45 * Math.min(1, phase * 3) : 1;
  const amp = 0.045 * duck * Math.min(1, t / 1.2);
  add(i, lpL * amp, lpR * amp);
}

// Kick on every beat from the drop.
for (let b = DROP / BEAT; b * BEAT < DUR; b++) {
  const start = Math.round(b * BEAT * SR);
  let ph = 0;
  for (let k = 0; k < SR * 0.35; k++) {
    const t = k / SR;
    const f = 45 + 85 * Math.exp(-t * 28);
    ph += TAU * f / SR;
    const v = Math.sin(ph) * Math.exp(-t * 9) * 0.55;
    add(start + k, v);
  }
}

// Bass pulse: off-beat 8ths on the chord root, an octave down.
for (let e = DROP / (BEAT / 2); e * BEAT / 2 < DUR; e++) {
  if (e % 2 === 0) continue;
  const t0 = e * BEAT / 2;
  const f = chordAt(t0)[0] / 2;
  const start = Math.round(t0 * SR);
  for (let k = 0; k < SR * 0.2; k++) {
    const t = k / SR;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 14);
    const v = (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * env * 0.2;
    add(start + k, v);
  }
}

// Ticks / hats on the 8ths throughout: quiet like a clock before, brighter after.
let hp = 0, last = 0;
for (let e = 0; e * BEAT / 2 < DUR; e++) {
  const t0 = e * BEAT / 2;
  const after = t0 >= DROP;
  if (!after && e % 2 === 1) continue; // before: one tick per beat
  const start = Math.round(t0 * SR);
  const decay = after ? (e % 2 ? 60 : 110) : 160;
  const amp = after ? (e % 2 ? 0.07 : 0.035) : 0.05;
  const pan = after ? (e % 4 < 2 ? 0.8 : 1.2) : 1;
  for (let k = 0; k < SR * 0.06; k++) {
    const n = rnd();
    hp = n - last; last = n; // crude high-pass
    const v = hp * Math.exp(-(k / SR) * decay) * amp;
    add(start + k, v * (2 - pan), v * pan);
  }
}

// Riser into the drop, then a soft impact.
for (let i = Math.round(4.5 * SR); i < DROP * SR; i++) {
  const t = i / SR, x = (t - 4.5) / 1.5;
  add(i, rnd() * 0.05 * x * x, rnd() * 0.05 * x * x);
}

// Master: soft clip, fades, normalise.
const fadeIn = 0.4, fadeOut = 1.6;
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = Math.min(1, t / fadeIn) * Math.min(1, (DUR - t) / fadeOut);
  L[i] = Math.tanh(L[i] * 1.2) * g; R[i] = Math.tanh(R[i] * 1.2) * g;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.85 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(L[i] * norm * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(R[i] * norm * 32767), 46 + i * 4);
}
writeFileSync(process.argv[2] ?? 'music.wav', buf);
console.log('peak before normalise', peak.toFixed(3));
