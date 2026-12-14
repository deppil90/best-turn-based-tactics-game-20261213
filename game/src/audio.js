// Lanternfall Tactics — tiny procedural WebAudio sounds. No audio files,
// no network: every blip is synthesised, and silence is always an option.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = on;
  return enabled;
}
export function soundEnabled() {
  return enabled;
}

function ensureCtx() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const now = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noise(dur, gain, filterFreq) {
  const ac = ensureCtx();
  if (!ac) return;
  const frames = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start();
}

export const sfx = {
  select() { tone(660, 0.07, "sine", 0.05); },
  move() { noise(0.12, 0.05, 700); tone(220, 0.1, "triangle", 0.03, 180); },
  shoot() { noise(0.09, 0.08, 3200); tone(880, 0.12, "sawtooth", 0.025, 320); },
  melee() { noise(0.14, 0.12, 900); tone(140, 0.16, "square", 0.05, 70); },
  zap() { tone(1400, 0.18, "sawtooth", 0.05, 240); noise(0.16, 0.06, 5200); },
  hit() { tone(196, 0.14, "triangle", 0.09, 130); noise(0.1, 0.07, 1200); },
  miss() { noise(0.16, 0.05, 2400); tone(520, 0.14, "sine", 0.03, 700); },
  heal() { tone(523, 0.22, "sine", 0.06); setTimeout(() => tone(784, 0.28, "sine", 0.06), 90); },
  buff() { tone(440, 0.16, "sine", 0.05, 660); },
  lantern() {
    tone(659, 0.3, "sine", 0.07);
    setTimeout(() => tone(988, 0.42, "sine", 0.07), 120);
  },
  death() { tone(320, 0.4, "triangle", 0.08, 80); noise(0.3, 0.06, 600); },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => tone(f, 0.4, "triangle", 0.08), i * 140));
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) =>
      setTimeout(() => tone(f, 0.45, "triangle", 0.08), i * 170));
  },
  turn() { tone(494, 0.12, "sine", 0.05); setTimeout(() => tone(740, 0.16, "sine", 0.05), 80); },
};
