// Synthesised WebAudio: sound effects + a gentle banner-hall music loop.
// No audio files, no network. Everything is created after a user gesture.

let ctx = null, master = null, musicTimer = null, step = 0;
export let muted = false;
try { muted = localStorage.getItem('ember-banner-muted') === '1'; } catch (e) { /* private mode */ }

export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('ember-banner-muted', m ? '1' : '0'); } catch (e) { /* ignore */ }
  if (master) master.gain.value = m ? 0 : 0.9;
}
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  startMusic();
}

function tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, vol = 0.12, freq = 1200, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { noise(0.12, 0.05, 500); },
  cancel() { tone(330, 0.09, 'triangle', 0.07, 240); },
  sword() { noise(0.16, 0.16, 2600); tone(1180, 0.12, 'sawtooth', 0.04, 420); },
  spear() { noise(0.13, 0.13, 1900); tone(880, 0.1, 'sawtooth', 0.035, 380); },
  axe() { noise(0.2, 0.18, 900); tone(220, 0.18, 'sawtooth', 0.06, 90); },
  bow() { tone(1400, 0.14, 'sine', 0.07, 500); noise(0.08, 0.06, 3200); },
  fire() { noise(0.35, 0.16, 700); tone(180, 0.3, 'sawtooth', 0.05, 60); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.28, 'sine', 0.09, null, i * 0.09)); },
  hurt() { tone(196, 0.16, 'square', 0.07, 130); },
  miss() { noise(0.1, 0.07, 3400); },
  crit() { tone(1568, 0.22, 'square', 0.08, 2093); noise(0.2, 0.14, 2800); },
  death() { tone(392, 0.5, 'triangle', 0.12, 98); },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.1)); },
  phase() { tone(262, 0.35, 'triangle', 0.1); tone(392, 0.35, 'triangle', 0.08, null, 0.12); },
  enemyPhase() { tone(220, 0.35, 'triangle', 0.1); tone(175, 0.4, 'triangle', 0.09, null, 0.12); },
  victory() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45, 'triangle', 0.11, null, i * 0.14)); },
  defeat() { [330, 262, 196, 131].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, null, i * 0.18)); },
  seize() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'sine', 0.1, null, i * 0.11)); },
};

// Slow D-dorian plucked loop over a soft drone — quiet enough to think over.
const MELODY = [293.7, 0, 349.2, 440, 0, 392, 349.2, 0, 293.7, 0, 261.6, 293.7, 0, 0, 220, 0,
                293.7, 0, 349.2, 440, 523.3, 0, 440, 392, 349.2, 0, 392, 329.6, 293.7, 0, 0, 0];
const BASS = [73.4, 0, 0, 0, 87.3, 0, 0, 0, 98, 0, 0, 0, 110, 0, 0, 0,
              73.4, 0, 0, 0, 87.3, 0, 0, 0, 65.4, 0, 0, 0, 73.4, 0, 0, 0];
function startMusic() {
  if (musicTimer) return;
  const tick = () => {
    if (!muted) {
      const m = MELODY[step % MELODY.length], b = BASS[step % BASS.length];
      if (m) tone(m, 0.55, 'triangle', 0.045);
      if (b) tone(b, 1.6, 'sine', 0.07);
      if (step % 16 === 0) tone(146.8, 3.2, 'sine', 0.025);
    }
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 340);
}
