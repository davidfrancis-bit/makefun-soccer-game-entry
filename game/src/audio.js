// Pocket Pitch — synthesized sounds: every effect is built with WebAudio, so
// the game ships no audio files. All calls are safe before any user gesture
// (the context is created lazily and every play is guarded).

let ctx = null;
let crowdGain = null;

export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      crowdGain.connect(ctx.destination);
      startCrowdBed();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  } catch {
    return false;
  }
}

// A low crowd bed that swells with `excitement` (0..1) — called every frame.
export function setCrowd(excitement) {
  if (!ctx || !crowdGain) return;
  const target = 0.015 + excitement * 0.05;
  crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
}

function startCrowdBed() {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 0.6;
  noise.connect(filter);
  filter.connect(crowdGain);
  noise.start();
}

function tone(freq, duration, type, volume, slideTo) {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Sound is garnish; a failed note never breaks the game.
  }
}

function noiseBurst(duration, volume, freq) {
  if (!ctx) return;
  try {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    src.connect(filter);
    const gain = ctx.createGain();
    gain.gain.value = volume;
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // As above: never break the game for sound.
  }
}

export function playKick(power) {
  tone(160 - power * 60, 0.09, 'sine', 0.25 + power * 0.3, 60);
  noiseBurst(0.06, 0.12, 900);
}

export function playPass() {
  tone(300, 0.06, 'triangle', 0.12, 210);
}

export function playWhistle(times) {
  for (let i = 0; i < times; i += 1) {
    setTimeout(() => tone(2350, 0.28, 'square', 0.08), i * 340);
  }
}

export function playGoalCheer() {
  noiseBurst(1.4, 0.5, 1100);
  tone(523, 0.5, 'triangle', 0.12);
  setTimeout(() => tone(659, 0.5, 'triangle', 0.12), 120);
  setTimeout(() => tone(784, 0.7, 'triangle', 0.14), 240);
}

export function playClick() {
  tone(660, 0.05, 'triangle', 0.1);
}

export function playSave() {
  noiseBurst(0.25, 0.25, 500);
  tone(220, 0.18, 'sine', 0.2, 110);
}
