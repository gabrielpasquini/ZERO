// Suoni a 8 bit generati al momento.
let ctx;
let muted = localStorage.getItem('zero-muto') === '1';

const TUNES = {
  play: [[330, 0.05], [494, 0.06]],
  draw: [[220, 0.05], [175, 0.06]],
  turn: [[587, 0.07], [784, 0.1]],
  call: [[659, 0.07], [880, 0.07], [1175, 0.14]],
  bad: [[196, 0.09], [147, 0.16]],
  win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]],
};

export function sound(name) {
  if (muted) return;
  ctx ??= new AudioContext();
  // I browser bloccano l'audio finché non si tocca la pagina.
  if (ctx.state !== 'running') return void ctx.resume();
  let t = ctx.currentTime;
  for (const [freq, len] of TUNES[name]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.04, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + len);
    t += len;
  }
}

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('zero-muto', muted ? '1' : '0');
}
