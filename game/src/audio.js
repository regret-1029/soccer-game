// audio.js — synthesised WebAudio sounds for Golden Boot Derby.
// Whistle, kick thump, goal cheer and click: all generated, no files.
export function createAudio() {
  return { ctx: null, muted: false, enabled: true };
}

function ensureCtx(audio) {
  if (!audio.ctx) {
    try {
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      audio.ctx = null;
    }
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

function tone(audio, freq, dur, type, vol, slideTo) {
  const ctx = ensureCtx(audio);
  if (!ctx || audio.muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

function noise(audio, dur, vol, filterFreq) {
  const ctx = ensureCtx(audio);
  if (!ctx || audio.muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq || 1200;
  const gain = ctx.createGain();
  gain.gain.value = vol || 0.15;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}

export const sfx = {
  kick(audio) { tone(audio, 140, 0.09, 'triangle', 0.22, 70); },
  whistle(audio, long) {
    tone(audio, 2350, long ? 0.7 : 0.28, 'square', 0.07);
    tone(audio, 2350, long ? 0.7 : 0.28, 'square', 0.05);
  },
  goal(audio) {
    noise(audio, 0.9, 0.2, 900);
    tone(audio, 523, 0.25, 'sine', 0.14);
    setTimeout(() => tone(audio, 659, 0.25, 'sine', 0.14), 140);
    setTimeout(() => tone(audio, 784, 0.4, 'sine', 0.16), 280);
  },
  click(audio) { tone(audio, 880, 0.05, 'sine', 0.08); },
  bounce(audio) { tone(audio, 220, 0.05, 'sine', 0.06, 160); },
};
