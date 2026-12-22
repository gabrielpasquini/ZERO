// Suoni e musica generati al momento: nessun file audio.
let ctx, noise;
const read = (key, fallback) => (localStorage.getItem(key) ?? fallback) === '1';
const on = { fx: read('zero-suoni', '1'), music: read('zero-musica', '0') };

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') {
    // I browser bloccano l'audio finché non si tocca la pagina.
    ctx.resume();
    return null;
  }
  return ctx;
}

function tone(freq, at, len, { type = 'triangle', gain = 0.12, to } = {}) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + len);
  osc.connect(g).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + len);
}

// Fruscio di carta.
function swish(at, len, freq, gain) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, at);
  f.frequency.exponentialRampToValueAtTime(freq * 0.4, at + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + len);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(at);
  src.stop(at + len);
}

const notes = (list, step, opts) => (t) => list.forEach((f, i) => tone(f, t + i * step, step * 2.2, opts));
const SOUNDS = {
  play: (t) => { swish(t, 0.12, 2600, 0.25); tone(190, t + 0.03, 0.12, { type: 'sine', gain: 0.35, to: 70 }); },
  draw: (t) => swish(t, 0.1, 3800, 0.22),
  hover: (t) => tone(520, t, 0.04, { gain: 0.03 }),
  click: (t) => tone(340, t, 0.06, { type: 'square', gain: 0.05, to: 240 }),
  turn: notes([523, 784], 0.08),
  call: notes([659, 880, 1175], 0.07, { type: 'square', gain: 0.06 }),
  bad: (t) => { tone(170, t, 0.3, { type: 'sawtooth', gain: 0.1, to: 60 }); swish(t, 0.2, 700, 0.3); },
  power: notes([330, 415, 554, 740], 0.05, { type: 'square', gain: 0.05 }),
  flip: (t) => { tone(140, t, 0.6, { type: 'sawtooth', gain: 0.08, to: 560 }); swish(t, 0.5, 500, 0.3); },
  tick: (t) => tone(900, t, 0.03, { type: 'square', gain: 0.05 }),
  dud: (t) => tone(120, t, 0.08, { type: 'square', gain: 0.07 }),
  boom: (t) => { swish(t, 0.5, 900, 0.7); tone(110, t, 0.5, { type: 'sine', gain: 0.5, to: 35 }); },
  win: notes([523, 659, 784, 1047, 784, 1047, 1319], 0.1, { type: 'square', gain: 0.06 }),
};

export function sound(name) {
  if (on.fx && audio()) SOUNDS[name](ctx.currentTime);
}

// ---------- Musica: accordi lenti con un arpeggio, sempre un po' diversi ----------

const CHORDS = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [146.8, 220, 261.6, 349.2], [164.8, 207.7, 246.9, 329.6]];
const BAR = 4.8;
let bar = 0, nextBar = 0, bus;

function music() {
  if (!on.music || document.hidden || !audio()) return;
  if (!bus) {
    bus = ctx.createGain();
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 900;
    bus.connect(low).connect(ctx.destination);
  }
  bus.gain.value = 0.5;
  if (nextBar > ctx.currentTime + 1) return;
  const t = Math.max(nextBar, ctx.currentTime + 0.1);
  const chord = CHORDS[bar++ % CHORDS.length];
  const voice = (freq, at, len, type, gain) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = Math.random() * 8 - 4;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.5, len * 0.2));
    g.gain.linearRampToValueAtTime(0, at + len);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + len);
  };
  for (const f of chord) voice(f, t, BAR + 0.6, 'sawtooth', 0.035);
  voice(chord[0] / 2, t, BAR, 'triangle', 0.18);
  for (let i = 0; i < 8; i++) if (Math.random() < 0.7) voice(chord[Math.floor(Math.random() * 4)] * 2, t + (i * BAR) / 8, 0.5, 'triangle', 0.07);
  nextBar = t + BAR;
}
setInterval(music, 500);

export const isOn = (what) => on[what];
export function toggle(what) {
  on[what] = !on[what];
  localStorage.setItem(what === 'fx' ? 'zero-suoni' : 'zero-musica', on[what] ? '1' : '0');
  if (what === 'music' && !on.music && bus) bus.gain.value = 0;
}
