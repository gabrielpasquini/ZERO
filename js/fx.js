// Effetti: sfondo di vernice in movimento, particelle, scritte che saltano, scosse.
import { PALETTE } from './sprites.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reduced.matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Animazione che non resta mai appesa, neppure con la scheda in secondo piano.
export function animate(el, frames, opts) {
  if (calm() || document.hidden) return Promise.resolve();
  const a = el.animate(frames, opts);
  return Promise.race([a.finished.catch(() => {}), wait((opts.delay ?? 0) + opts.duration + 80)]);
}

// ---------- Sfondo ----------

// Rotazione e fasi si calcolano qui e non nello shader: sui telefoni i numeri dello shader hanno
// poca precisione e con il passare dei minuti lo sfondo andrebbe a scatti.
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 size, spin; uniform vec2 phase[4]; uniform vec3 a, b, c;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * size) / min(size.x, size.y);
  float r = length(p);
  float turn = 2.6 / (1.0 + 1.3 * r + 0.8 * r * r);
  float co = cos(turn), si = sin(turn);
  p = mat2(co, -si, si, co) * p;
  p = mat2(spin.x, -spin.y, spin.y, spin.x) * p * 3.2;
  p += 0.6 * sin(p.yx * 1.6 + phase[0]);
  p += 0.6 * sin(p.yx * 1.7 + phase[1]);
  p += 0.6 * sin(p.yx * 1.8 + phase[2]);
  p += 0.6 * sin(p.yx * 1.9 + phase[3]);
  // Pochi toni netti, come vernice in pixel.
  float v = floor((0.5 + 0.5 * sin(p.x + p.y)) * 5.0) / 4.0;
  vec3 col = mix(a, b, min(v, 1.0));
  if (cos(p.x * 0.7 - p.y * 1.3) > 0.6) col = mix(col, c, 0.7);
  col *= 1.0 - 0.09 * floor(r * 4.0) * 0.8;
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const MOODS = {
  menu: ['#8e2a33', '#1c4f7d', '#17233a'],
  r: ['#5e1f2b', '#8a2c33', '#3a1622'], y: ['#6b4517', '#8f6420', '#43290f'],
  g: ['#1d4b3c', '#2b6b4c', '#12322d'], b: ['#1b3f6b', '#275c91', '#122746'],
  o: ['#5c2a1a', '#7d3c1f', '#24141c'], p: ['#4f1b45', '#742757', '#240f2a'],
  t: ['#133f49', '#1b5e61', '#0c2430'], v: ['#33215f', '#4a3183', '#181031'],
  w: ['#33304f', '#46406a', '#1d1a30'],
};
let moodNow = MOODS.menu;
let target = moodNow.map(rgb);
let current = target.map((c) => [...c]);

export function mood(name) {
  const next = MOODS[name] ?? MOODS.menu;
  if (next === moodNow) return;
  moodNow = next;
  target = next.map(rgb);
  wake();
}

// Sfondo fermo e carte che non ondeggiano: scelto dal giocatore, o da soli se il dispositivo fatica.
let lite = false;
let auto = true;
let wake = () => {};
// Mentre una carta si muove lo sfondo aspetta: tutta la potenza va alla carta.
let quietUntil = 0;
export const quiet = (ms) => (quietUntil = Math.max(quietUntil, performance.now() + ms));
export const isLite = () => lite;
export function setLite(on, chosen = false) {
  lite = on;
  if (chosen) auto = false;
  document.body.classList.toggle('lite', on);
  wake();
}

export function startBackground(canvas) {
  // Dispositivi con poca memoria o pochi processori: si parte già leggeri.
  if (auto && ((navigator.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2)) setLite(true);
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return; // resta il colore del CSS
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['size', 'spin', 'phase', 'a', 'b', 'c'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  const TAU = Math.PI * 2;
  const phases = new Float32Array(8);
  let clock = 0; // secondi di movimento
  let last = 0, seen = 0, running = false;
  let slow = 0, count = 0, since = 0;

  const resize = () => {
    // Pixel dello sfondo grandi 6 punti: bastano poche migliaia di pixel da calcolare.
    canvas.width = Math.ceil(innerWidth / 6);
    canvas.height = Math.ceil(innerHeight / 6);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    wake();
  };

  // Se per tre controlli di fila le immagini al secondo restano poche, si alleggerisce tutto.
  const watch = (now) => {
    if (!auto || lite) return;
    if (now - seen > 400) since = 0; // la pagina era in pausa
    seen = now;
    if (!since) return void ([since, count] = [now, 0]);
    count++;
    if (now - since < 2000) return;
    slow = count / ((now - since) / 1000) < 40 ? slow + 1 : 0;
    since = 0;
    if (slow >= 2) setLite(true);
  };

  const frame = (now) => {
    watch(now);
    const still = lite || calm();
    // 30 immagini al secondo a passo regolare: di più su questi toni netti non si nota.
    if (now - last >= 30 && now > quietUntil) {
      clock += still ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      let moving = false;
      current.forEach((c, i) => c.forEach((v, k) => {
        const d = target[i][k] - v;
        if (Math.abs(d) > 0.002) moving = true;
        c[k] = Math.abs(d) > 0.002 ? v + d * 0.09 : target[i][k];
      }));
      for (let i = 0; i < 4; i++) {
        phases[i * 2] = (20 + 0.23 * clock + i * 1.4) % TAU;
        phases[i * 2 + 1] = (20 - 0.19 * (clock % (TAU / 0.19)) + i * 1.4) % TAU;
      }
      gl.uniform2fv(u.phase, phases);
      gl.uniform2f(u.spin, Math.cos(0.04 * clock), Math.sin(0.04 * clock));
      gl.uniform3fv(u.a, current[0]);
      gl.uniform3fv(u.b, current[1]);
      gl.uniform3fv(u.c, current[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Fermo e con il colore giusto: non serve più disegnare finché qualcosa non cambia.
      if (still && !moving) return void (running = false);
    }
    requestAnimationFrame(frame);
  };
  wake = () => {
    if (running) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  };
  // Sui telefoni la barra degli indirizzi cambia di continuo l'altezza: per così poco non si ricomincia da capo.
  addEventListener('resize', () => {
    const w = Math.ceil(innerWidth / 6), h = Math.ceil(innerHeight / 6);
    if (w !== canvas.width || Math.abs(h - canvas.height) > 20) resize();
  });
  canvas.addEventListener('webglcontextlost', () => (canvas.hidden = true)); // resta il colore del CSS
  resize();
}

// ---------- Particelle ----------

const PX = 4;
let layer, pen, bits = [];

export function startParticles(canvas) {
  layer = canvas;
  pen = canvas.getContext('2d');
  canvas.hidden = true;
}

function tick() {
  pen.clearRect(0, 0, layer.width, layer.height);
  bits = bits.filter((b) => --b.life > 0 && b.y < layer.height + 4);
  for (const b of bits) {
    b.x += b.vx;
    b.y += b.vy;
    b.vy += b.g;
    b.vx *= 0.97;
    pen.fillStyle = b.color;
    pen.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.flat && b.life % 8 < 4 ? 1 : b.size);
  }
  if (bits.length) requestAnimationFrame(tick);
  else layer.hidden = true; // nessun livello a tutto schermo quando non serve
}

function add(list) {
  if (calm() || document.hidden) return;
  const idle = !bits.length;
  bits.push(...(lite ? list.filter((_, i) => i % 3 === 0) : list));
  if (!idle) return;
  layer.width = Math.ceil(innerWidth / PX);
  layer.height = Math.ceil(innerHeight / PX);
  layer.hidden = false;
  requestAnimationFrame(tick);
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shades = (color) => (PALETTE[color] ? [PALETTE[color].base, PALETTE[color].light, '#fbeecb'] : ['#fccb52', '#f0642a', '#fbeecb']);

export function burst(rect, color, n = 22, power = 1.6) {
  if (!rect) return;
  const x = (rect.x + rect.width / 2) / PX, y = (rect.y + rect.height / 2) / PX;
  add(Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * power;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, g: 0.05, life: 18 + Math.random() * 22, size: 1 + Math.floor(Math.random() * 2), color: pick(shades(color)) };
  }));
}

export function confetti() {
  const colors = Object.values(PALETTE).map((p) => p.light);
  add(Array.from({ length: 160 }, () => ({
    x: Math.random() * innerWidth / PX, y: -Math.random() * 90, vx: Math.random() - 0.5, vy: 0.6 + Math.random(), g: 0.006,
    life: 260, size: 2, flat: true, color: pick(colors),
  })));
}

// ---------- Scritte e scosse ----------

export function popup(text, rect, color = '#fbeecb', delay = 0) {
  if (!rect || document.hidden) return;
  const e = document.createElement('div');
  e.className = 'popup';
  e.textContent = text;
  e.style.color = color;
  document.body.append(e);
  const x = Math.max(8, Math.min(innerWidth - e.offsetWidth - 8, rect.x + rect.width / 2 - e.offsetWidth / 2));
  const y = Math.max(8, rect.y + rect.height / 2 - e.offsetHeight / 2);
  const at = (dy, s, r) => `translate(${x}px, ${y + dy}px) scale(${s}) rotate(${r}deg)`;
  const r = Math.random() * 8 - 4;
  const frames = calm()
    ? [{ transform: at(0, 1, 0), opacity: 1 }, { transform: at(0, 1, 0), opacity: 1 }]
    : [
        { transform: at(10, 0.2, r * 3), opacity: 0 }, { transform: at(-6, 1.35, -r), opacity: 1, offset: 0.14 },
        { transform: at(0, 1, r), opacity: 1, offset: 0.28 }, { transform: at(-10, 1, r), opacity: 1, offset: 0.8 }, { transform: at(-34, 0.8, r), opacity: 0 },
      ];
  e.animate(frames, { duration: 1300, delay, fill: 'both', easing: 'ease-out' });
  setTimeout(() => e.remove(), 1350 + delay);
}

export function shake(el, power = 6) {
  if (lite) return; // muove tutta la pagina

  const p = () => (Math.random() * 2 - 1) * power;
  animate(el, [{ transform: 'none' }, ...Array.from({ length: 5 }, (_, i) => ({ transform: `translate(${p() / (1 + i * 0.5)}px, ${p() / (1 + i * 0.5)}px) rotate(${p() * 0.06}deg)` })), { transform: 'none' }], { duration: 280 });
}

export const pop = (el, s = 1.18) => animate(el, [{ scale: 1 }, { scale: s, offset: 0.3 }, { scale: 0.96, offset: 0.65 }, { scale: 1 }], { duration: 260 });
