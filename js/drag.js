// Trascinare le carte della mano: seguono il dito con un po' di molla, si possono posare o lanciare.
import { calm } from './fx.js';

const START = { mouse: 7, touch: 10 }; // pixel prima di considerarlo un trascinamento
const HOLD = 300; // millisecondi di dito fermo per leggere la carta
const THROW = 0.55; // pixel al millisecondo: oltre è un lancio
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

let current = null;
export const dragging = () => current?.slot ?? null;

// handlers: tap(slot), hold(slot) e release(slot) (dito tenuto fermo), start(slot), move(slot, x, y), drop(slot, { x, y, vx, vy })
export function draggable(slot, handlers) {
  slot.addEventListener('pointerdown', (e) => {
    if (e.button || current) return;
    const r = slot.getBoundingClientRect();
    const drag = (current = {
      slot, id: e.pointerId, moved: false, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      // Il centro della carta scivola sotto il dito.
      cx: r.x + r.width / 2, cy: r.y + r.height / 2, angle: 0, home: measure(slot), trail: [[e.timeStamp, e.clientX, e.clientY]],
    });

    const timer = e.pointerType !== 'mouse' && setTimeout(() => {
      if (drag.moved || !slot.isConnected) return;
      drag.read = true;
      handlers.hold(slot);
    }, HOLD);

    const move = (ev) => {
      if (ev.pointerId !== drag.id) return;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      drag.trail.push([ev.timeStamp, drag.x, drag.y]);
      if (drag.trail.length > 6) drag.trail.shift();
      if (!drag.moved && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > (START[e.pointerType] ?? START.touch)) {
        drag.moved = true;
        clearTimeout(timer);
        slot.classList.add('held');
        handlers.start(slot);
        requestAnimationFrame(follow);
      }
    };
    const follow = () => {
      if (current !== drag || !slot.isConnected) return;
      const k = calm() ? 1 : 0.38;
      const dx = drag.x - drag.cx;
      drag.cx += dx * k;
      drag.cy += (drag.y - drag.cy) * k;
      drag.angle += (clamp(dx * 0.35, 28) - drag.angle) * 0.25;
      place(slot, drag.home, drag.cx, drag.cy, drag.angle);
      handlers.move(slot, drag.x, drag.y);
      requestAnimationFrame(follow);
    };
    const end = (ev) => {
      if (ev.pointerId !== drag.id) return;
      for (const [type, fn] of listeners) removeEventListener(type, fn);
      current = null;
      clearTimeout(timer);
      if (drag.read && !drag.moved) return handlers.release(slot); // stava solo leggendo
      if (!drag.moved) return ev.type === 'pointerup' && handlers.tap(slot);
      const [t, x, y] = drag.trail[0];
      const dt = Math.max(8, ev.timeStamp - t);
      const still = ev.timeStamp - drag.trail.at(-1)[0] > 90; // fermo prima di lasciare: non è un lancio
      const v = still ? 0 : 1;
      handlers.drop(slot, { x: drag.x, y: drag.y, vx: (v * (drag.x - x)) / dt, vy: (v * (drag.y - y)) / dt, cancelled: ev.type === 'pointercancel' });
    };
    const listeners = [['pointermove', move], ['pointerup', end], ['pointercancel', end]];
    for (const [type, fn] of listeners) addEventListener(type, fn);
  });
  // Tastiera: Invio e spazio arrivano come click senza puntatore.
  slot.addEventListener('click', (e) => e.detail === 0 && handlers.tap(slot));
  slot.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Misure prese una volta sola, all'inizio del trascinamento.
function measure(slot) {
  const r = slot.parentElement.getBoundingClientRect();
  return { x: r.x + slot.offsetWidth / 2, y: r.bottom - slot.offsetHeight / 2 };
}

// Mette il centro della carta in un punto dello schermo.
function place(slot, home, x, y, angle) {
  slot.style.transform = `translate(${x - home.x}px, ${y - home.y}px) rotate(${angle}deg)`;
}

// Quale bersaglio riceve la carta: quello sotto il dito, o quello verso cui è stata lanciata.
// targets: rettangoli.
export function targetOf(rects, { x, y, vx = 0, vy = 0 }) {
  const near = (r, px, py, pad) => px > r.left - pad && px < r.right + pad && py > r.top - pad && py < r.bottom + pad;
  const under = rects.findIndex((r) => near(r, x, y, 34));
  if (under >= 0) return under;
  const speed = Math.hypot(vx, vy);
  if (speed < THROW) return -1;
  let best = -1, most = Math.cos(0.5); // circa 29 gradi di tolleranza
  rects.forEach((r, i) => {
    const dx = r.x + r.width / 2 - x, dy = r.y + r.height / 2 - y;
    const aim = (dx * vx + dy * vy) / (Math.hypot(dx, dy) * speed);
    if (aim > most) [best, most] = [i, aim];
  });
  return best;
}
