// Effetti: sfondo di vernice in movimento, particelle, scritte che saltano, scosse.
import { PALETTE } from './sprites.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Animazione che non resta mai appesa, neppure con la scheda in secondo piano.
export function animate(el, frames, opts) {
  if (calm() || document.hidden) return Promise.resolve();
  const a = el.animate(frames, opts);
  return Promise.race([a.finished.catch(() => {}), wait((opts.delay ?? 0) + opts.duration + 80)]);
}

// ---------- Sfondo ----------

const FRAGMENT = `
precision mediump float;
uniform vec2 size; uniform float time; uniform vec3 a, b, c;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * size) / min(size.x, size.y);
  float r = length(p);
  float turn = 2.6 * exp(-1.1 * r) + 0.04 * time;
  p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p * 3.2;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    p += 0.6 * sin(p.yx * 1.6 + vec2(0.23, -0.19) * time + k * 1.4);
    p *= 1.05;
  }
  // Pochi toni netti, come vernice in pixel.
  float v = floor((0.5 + 0.5 * sin(p.x + p.y)) * 5.0) / 4.0;
  float w = 0.5 + 0.5 * cos(p.x * 0.7 - p.y * 1.3);
  vec3 col = mix(a, b, clamp(v, 0.0, 1.0));
  if (w > 0.8) col = mix(col, c, 0.7);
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
let target = MOODS.menu.map(rgb);
let current = target.map((c) => [...c]);

export function mood(name) {
  target = (MOODS[name] ?? MOODS.menu).map(rgb);
}

export function startBackground(canvas) {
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
  const u = Object.fromEntries(['size', 'time', 'a', 'b', 'c'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    // Bastano 25 immagini al secondo, e nessuna se la pagina è nascosta.
    if (document.hidden || now - last < 40) return;
    last = now;
    const w = Math.ceil(innerWidth / 5), h = Math.ceil(innerHeight / 5);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    current.forEach((c, i) => c.forEach((v, k) => (c[k] = v + (target[i][k] - v) * 0.07)));
    gl.uniform2f(u.size, w, h);
    gl.uniform1f(u.time, calm() ? 20 : now / 1000);
    ['a', 'b', 'c'].forEach((n, i) => gl.uniform3fv(u[n], current[i]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(frame);
}

// ---------- Particelle ----------

const PX = 4;
let layer, pen, bits = [];

export function startParticles(canvas) {
  layer = canvas;
  pen = canvas.getContext('2d');
}

function tick() {
  layer.width = Math.ceil(innerWidth / PX);
  layer.height = Math.ceil(innerHeight / PX);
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
}

function add(list) {
  if (calm() || document.hidden) return;
  const idle = !bits.length;
  bits.push(...list);
  if (idle) requestAnimationFrame(tick);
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
  const p = () => (Math.random() * 2 - 1) * power;
  animate(el, [{ transform: 'none' }, ...Array.from({ length: 5 }, (_, i) => ({ transform: `translate(${p() / (1 + i * 0.5)}px, ${p() / (1 + i * 0.5)}px) rotate(${p() * 0.06}deg)` })), { transform: 'none' }], { duration: 280 });
}

export const pop = (el, s = 1.18) => animate(el, [{ scale: 1 }, { scale: s, offset: 0.3 }, { scale: 0.96, offset: 0.65 }, { scale: 1 }], { duration: 260 });
