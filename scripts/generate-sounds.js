/**
 * Generates Dawri's sound effects as small WAV files in assets/sounds/.
 * They are made from plain sine waves right here, so they are 100% original
 * (no licensing questions). Run again after changing a sound:
 *
 *   node scripts/generate-sounds.js
 */
const fs = require('node:fs');
const path = require('node:path');

const SAMPLE_RATE = 22050; // plenty for short UI tones, keeps files tiny
const OUT_DIR = path.join(__dirname, '..', 'assets', 'sounds');

/**
 * One soft "bell" note: a sine wave plus a quiet overtone, with a quick fade-in
 * (no click) and an exponential fade-out (sounds natural).
 */
function note({ freq, start, duration, volume = 0.5, decay = 6, glideTo }) {
  return { freq, start, duration, volume, decay, glideTo: glideTo ?? freq };
}

function render(notes, totalSeconds) {
  const samples = new Float32Array(Math.ceil(totalSeconds * SAMPLE_RATE));
  for (const n of notes) {
    const first = Math.floor(n.start * SAMPLE_RATE);
    const count = Math.floor(n.duration * SAMPLE_RATE);
    let phase = 0;
    for (let i = 0; i < count && first + i < samples.length; i++) {
      const t = i / SAMPLE_RATE;
      const progress = i / count;
      // Optional pitch glide (used for the "pop" of a new asset).
      const freq = n.freq + (n.glideTo - n.freq) * Math.min(1, progress * 3);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.006); // 6 ms fade-in
      const release = Math.min(1, (count - i) / (0.02 * SAMPLE_RATE)); // 20 ms fade-out at the end
      const envelope = attack * release * Math.exp(-n.decay * t);
      const wave = Math.sin(phase) + 0.25 * Math.sin(2 * phase) + 0.08 * Math.sin(3 * phase);
      samples[first + i] += (wave / 1.33) * n.volume * envelope;
    }
  }
  return samples;
}

/** 16-bit mono PCM WAV. */
function toWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => {
    const clamped = Math.max(-1, Math.min(1, s));
    data.writeInt16LE(Math.round(clamped * 32767), i * 2);
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const SOUNDS = {
  // Task marked done: a bright, rising two-note chime (C6 → G6).
  success: render(
    [
      note({ freq: 1046.5, start: 0, duration: 0.35, volume: 0.42, decay: 9 }),
      note({ freq: 1568.0, start: 0.09, duration: 0.55, volume: 0.42, decay: 6 }),
    ],
    0.66,
  ),
  // Asset created: one short, soft "pop" that glides up (A5 → E6).
  created: render([note({ freq: 880, glideTo: 1318.5, start: 0, duration: 0.22, volume: 0.4, decay: 14 })], 0.24),
  // Something failed: two low, gentle notes going down (E4 → C4). Not a harsh buzzer.
  error: render(
    [
      note({ freq: 329.6, start: 0, duration: 0.18, volume: 0.45, decay: 10 }),
      note({ freq: 261.6, start: 0.13, duration: 0.3, volume: 0.45, decay: 8 }),
    ],
    0.45,
  ),
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, samples] of Object.entries(SOUNDS)) {
  const file = path.join(OUT_DIR, `${name}.wav`);
  fs.writeFileSync(file, toWav(samples));
  const seconds = (samples.length / SAMPLE_RATE).toFixed(2);
  console.log(`${path.relative(process.cwd(), file)}  ${seconds}s  ${fs.statSync(file).size} bytes`);
}
