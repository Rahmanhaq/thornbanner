// THORNBANNER — synthesised WebAudio, no assets: bowstring, spear, hedge-fire,
// a miss whistling past, the banner bell, victory and defeat stingers.
let ctx = null;
export let muted = false;
export function toggleMute() { muted = !muted; return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0, delay = 0) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  step: () => tone(180, 0.05, 'triangle', 0.03, -60),
  bow: () => { tone(900, 0.16, 'sawtooth', 0.03, -650); },
  spear: () => { tone(320, 0.12, 'square', 0.04, -180); },
  hit: () => { tone(140, 0.14, 'square', 0.09, -70); tone(90, 0.2, 'sine', 0.1, -40); },
  crit: () => { tone(1200, 0.1, 'square', 0.06); tone(160, 0.25, 'square', 0.1, -90, 0.05); },
  miss: () => tone(1400, 0.18, 'sine', 0.04, -900),
  heal: () => { tone(523, 0.14, 'sine', 0.06); tone(784, 0.2, 'sine', 0.06, 0, 0.1); },
  fire: () => { tone(220, 0.4, 'sawtooth', 0.05, 300); tone(110, 0.4, 'triangle', 0.06, 160); },
  bell: () => { tone(1046, 0.5, 'sine', 0.07); tone(1568, 0.4, 'sine', 0.04, 0, 0.02); },
  fall: () => tone(220, 0.5, 'triangle', 0.09, -150),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.08, 0, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.08, 0, i * 0.16)),
};
