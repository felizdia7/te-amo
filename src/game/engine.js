// ============================================================================
//  PREGO & MARTELO — minijogo escondido (canvas 2D puro, sem bibliotecas)
//  Esquerda da tela = ELE (pula / vira o prego)   Direita = ELA (pula / martela)
//  Sem game over: cair só atrapalha e é engraçado.
// ============================================================================
import { drawScene, SCENE_RAIN } from './scenes.js';
import { makeSfx, store } from './sfx.js';
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rr = (c, x, y, w, h, r) => {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
};

// ---- ajuste fino (distâncias em "U" = unidade de tela) ----
const LEN = 300;            // comprimento da fase
const BASE = 4.2;           // velocidade (U/s)
const JUMP_T = 0.8, JUMP_H = 3;
const G = (8 * JUMP_H) / (JUMP_T * JUMP_T), V0 = (G * JUMP_T) / 2;
const SCRIPT = [
  ['puddle', 18], ['photo', 27], ['puddle', 38], ['crate', 54], ['photo', 68], ['puddle', 80],
  ['nail', 98], ['photo', 114], ['puddle', 126], ['puddle', 134], ['crate', 152], ['photo', 168],
  ['nail', 186], ['puddle', 204], ['photo', 216], ['crate', 234], ['puddle', 244], ['photo', 256], ['puddle', 266], ['crate', 278],
];
const NPHOTOS = SCRIPT.filter((s) => s[0] === 'photo').length;
// cenários por trecho: [id, distância onde começa]. 'rua' = noite de chuva (desenhada aqui); o resto vem de scenes.js
const PHASES = [['rua', 0], ['japao', 40], ['inga', 88], ['ody', 140], ['catedral', 190], ['castelo', 235], ['rua', 288]];
const FADE = 6;

export const DEFAULT_TEXTS = {
  titulo: 'Prego & Martelo',
  sub: 'Uma fase só de vocês dois',
  como: ['ELE: lado esquerdo da tela', 'pula · segura para virar o prego', 'ELA: lado direito da tela', 'pula · toca para martelar'],
  vaiComCalma: 'Vai com calma! 😅',
  vaiComCalmaEla: 'Vai com calma! 😅', // os apelidos de verdade vêm do Google (textos.jogo)
  vaiComCalmaEle: 'Vai com calma! 😅',
  aiCabeca: 'Ai, minha cabeça!',
  segurar: 'ELE precisa segurar!',
  martelar: 'ELA: toque para martelar 🔨',
  prego: ['ELE: segure a esquerda (vira o prego)', 'ELA: toque na direita para martelar'],
  fotos: [
    'Uma lembrança nossa ❤️', 'Uma lembrança nossa 🌸', 'Uma lembrança nossa 🦫',
    'Uma lembrança nossa ☀️', 'Uma lembrança nossa ✨', 'Uma lembrança nossa ❤️', // as legendas de verdade vêm do Google
  ],
  chegamos: 'Chegamos! ❤️',
  final: 'Juntos até aqui, como sempre. 💛',
  final5: 'Você lembrou de todas! 💛',
  jogar: 'Começar', again: 'Jogar de novo', back: 'Voltar ao site',
  cafe: 'Café',
  tropecos: 'Tropeços', recorde: 'Novo recorde! 🏆', melhor: 'Melhor',
  pausa: 'Pausado', continuar: 'Toque para continuar',
};

// ---- sons sintetizados (Web Audio, em sfx.js): nenhum arquivo extra ----
const BEST_KEY = 'pm-recorde';
const makeSounds = () => makeSfx((tone, noise) => ({
  jump: () => tone(320, 620, 0.14, 'triangle', 0.18),
  land: () => noise(0.06, 900, 0.12),
  photo: () => { tone(988, 988, 0.12, 'sine', 0.22); tone(1319, 1319, 0.28, 'sine', 0.22, 0.09); },
  fall: () => { tone(520, 110, 0.4, 'sawtooth', 0.1); noise(0.12, 600, 0.2); },
  toc: () => { tone(260, 120, 0.09, 'square', 0.14); noise(0.05, 2500, 0.18); },
  crate: () => { noise(0.25, 1200, 0.35); tone(140, 60, 0.2, 'triangle', 0.25); },
  bridge: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.14, i * 0.08)),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.5, 'sine', 0.16, i * 0.13)),
}));

const LOOK = {
  him: { skin: '#f0c9a6', hair: '#3a281d', top: '#2c3042', top2: '#454a63', pants: '#1f2330', shoe: '#f3f3f3' },
  her: { skin: '#f0c9a6', hair: '#5b2e1c', top: '#b3202a', top2: '#d9434d', pants: '#232634', shoe: '#f3f3f3' },
};

const person = (who) => ({
  who, x: 0, tx: 0, lift: 0, vy: 0, air: false, pose: 'run', fallT: 0, inv: 0, squash: 1,
  hamT: 0, face: 1, phase: who === 'him' ? 0 : 1.7, lean: 0, buf: 0,
});

// ---------------------------------------------------------------- desenho
function limb(c, x, y, ang, len, w, col) {
  const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len;
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
  return [ex, ey];
}

function drawPerson(c, U, p, t, GY) {
  const L = LOOK[p.who], pose = p.pose, her = p.who === 'her';
  const y = GY - p.lift * U;
  // sombra
  c.fillStyle = 'rgba(0,0,0,.28)';
  c.beginPath(); c.ellipse(p.x, GY + U * 0.08, U * (0.55 - p.lift * 0.08), U * 0.13, 0, 0, TAU); c.fill();

  let legF = 0, legB = 0, armF = 0, armB = 0, bob = 0, torso = 0, hip = -0.95, sit = false;
  let eyes = 'open', mouth = 'smile', rot = 0, rotA = 0, hammer = false;
  const ph = p.phase + t * 13;
  if (pose === 'run') { const s = Math.sin(ph); legF = s * 0.85; legB = -s * 0.85; armF = -s * 0.95; armB = s * 0.95; bob = -Math.abs(Math.cos(ph)) * 0.07; torso = 0.1; }
  else if (pose === 'idle') { armF = 0.06; armB = -0.06; bob = Math.sin(t * 2 + p.phase) * 0.015; }
  else if (pose === 'jump') { legF = 0.95; legB = -0.45; armF = -2.7; armB = -2.3; torso = 0.06; mouth = 'o'; }
  else if (pose === 'fall') {
    eyes = 'x'; mouth = 'o'; armF = -2.2; armB = -1.7; legF = 0.5; legB = -0.3;
    rotA = p.fallT > 0.7 ? clamp((0.95 - p.fallT) / 0.25) : p.fallT > 0.3 ? 1 : clamp(p.fallT / 0.3);
    rot = rotA * (Math.PI / 2);
  } else if (pose === 'nail') { armF = -3.05; armB = -3.05; eyes = 'shut'; mouth = 'flat'; }
  else if (pose === 'hammer') {
    hammer = true; const k = clamp(1 - p.hamT / 0.34); armF = lerp(-2.8, 0.9, k * k); armB = -0.3; legF = 0.25; legB = -0.25; torso = 0.12 * k; mouth = k > 0.8 ? 'o' : 'smile';
  } else if (pose === 'sit' || pose === 'kiss') {
    sit = true; hip = -1.0; armF = 0.5; armB = 0.2; torso = pose === 'kiss' ? 0.2 : 0.02;
    if (pose === 'kiss') { eyes = 'shut'; mouth = 'kiss'; }
  }

  c.save();
  c.translate(p.x, y - 0.3 * U * rotA);
  c.rotate(rot * p.face);
  const sy = p.squash, sx = 1 + (1 - sy) * 0.55;
  c.scale(p.face * U * sx, U * sy);
  c.translate(0, bob);

  const legs = (ang, col) => {
    if (sit) {
      const k = limb(c, 0, hip, Math.PI / 2 - 0.05, 0.55, 0.22, col);
      const f = limb(c, k[0], k[1], 0.05, 0.93, 0.2, col);
      c.fillStyle = L.shoe; c.beginPath(); c.ellipse(f[0] + 0.1, f[1] + 0.02, 0.19, 0.1, 0, 0, TAU); c.fill();
    } else {
      const e = limb(c, 0, hip, ang, 0.95, 0.22, col);
      c.fillStyle = L.shoe; c.beginPath(); c.ellipse(e[0] + 0.1, e[1] + 0.02, 0.19, 0.1, 0, 0, TAU); c.fill();
    }
  };
  const arm = (ang, col) => {
    const e = limb(c, 0, hip - 0.68 + 0.0, ang, 0.62, 0.17, col);
    c.fillStyle = L.skin; c.beginPath(); c.arc(e[0], e[1], 0.1, 0, TAU); c.fill();
    return e;
  };

  // costas: perna e braço de trás
  legs(legB, '#12151e'); arm(armB, L.top2);
  // tronco (pivô no quadril)
  c.save(); c.translate(0, hip); c.rotate(torso);
  c.fillStyle = L.top; rr(c, -0.31, -0.78, 0.62, 0.8, 0.2); c.fill();
  c.fillStyle = L.top2; rr(c, -0.31, -0.2, 0.62, 0.22, 0.1); c.fill();
  if (her) { c.fillStyle = '#e04652'; rr(c, -0.2, -0.86, 0.4, 0.15, 0.07); c.fill(); }
  else { c.fillStyle = L.top2; c.beginPath(); c.ellipse(-0.12, -0.8, 0.22, 0.12, 0, 0, TAU); c.fill(); }
  // cabeça
  const hx = 0.04, hy = -1.12;
  if (her) { c.fillStyle = L.hair; rr(c, -0.36, hy - 0.26, 0.5, 0.95, 0.22); c.fill(); }
  c.fillStyle = L.skin; c.beginPath(); c.arc(hx, hy, 0.3, 0, TAU); c.fill();
  c.fillStyle = L.hair; c.beginPath(); c.arc(hx, hy - 0.02, 0.325, Math.PI * 0.92, TAU * 1.02); c.closePath(); c.fill();
  c.beginPath(); c.ellipse(hx + 0.2, hy - 0.2, 0.14, 0.09, 0.3, 0, TAU); c.fill();
  // rosto
  c.strokeStyle = '#2a1a14'; c.fillStyle = '#2a1a14'; c.lineWidth = 0.04; c.lineCap = 'round';
  const ex1 = hx + 0.07, ex2 = hx + 0.2, ey = hy + 0.02;
  if (eyes === 'open') { c.beginPath(); c.arc(ex1, ey, 0.04, 0, TAU); c.arc(ex2, ey, 0.04, 0, TAU); c.fill(); }
  else if (eyes === 'shut') { c.beginPath(); c.moveTo(ex1 - 0.04, ey); c.lineTo(ex1 + 0.04, ey); c.moveTo(ex2 - 0.04, ey); c.lineTo(ex2 + 0.04, ey); c.stroke(); }
  else { for (const ex of [ex1, ex2]) { c.beginPath(); c.moveTo(ex - 0.04, ey - 0.04); c.lineTo(ex + 0.04, ey + 0.04); c.moveTo(ex + 0.04, ey - 0.04); c.lineTo(ex - 0.04, ey + 0.04); c.stroke(); } }
  const mx = hx + 0.15, my = hy + 0.15;
  c.beginPath();
  if (mouth === 'smile') c.arc(mx, my - 0.03, 0.06, 0.15, Math.PI - 0.15);
  else if (mouth === 'o') c.arc(mx, my, 0.045, 0, TAU);
  else if (mouth === 'kiss') { c.fillStyle = '#d6475a'; c.arc(mx + 0.03, my, 0.04, 0, TAU); c.fill(); }
  else { c.moveTo(mx - 0.05, my); c.lineTo(mx + 0.05, my); }
  c.stroke();
  c.restore();
  // frente: perna e braço
  legs(legF, '#1b1e2a');
  const e = arm(armF, L.top);
  if (hammer) {
    c.save(); c.translate(e[0], e[1]); c.rotate(-armF);
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 0.1; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 0.7); c.stroke();
    c.fillStyle = '#7d8696'; rr(c, -0.3, 0.6, 0.6, 0.28, 0.05); c.fill();
    c.fillStyle = '#a7b0bf'; rr(c, -0.3, 0.6, 0.6, 0.08, 0.04); c.fill();
    c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ motor
export function createGame(canvas, opts = {}) {
  const c = canvas.getContext('2d');
  const TX = { ...DEFAULT_TEXTS, ...(opts.texts || {}) };
  // opts.photos = ['/fotos/a.webp', ...] (opcional): a foto real aparece como polaroid ao coletar
  // cada lembrança pode ter 1 foto ou [foto, foto extra] (a extra aparece no outro canto)
  const loadImgs = (list) => (list || []).map((u) => (!u ? null : (Array.isArray(u) ? u : [u]).map((x) => { if (!x) return null; const im = new Image(); im.src = x; return im; })));
  let photoImgs = loadImgs(opts.photos); // as fotos do Drive podem chegar depois que o jogo abriu (setPhotos)
  let W = 400, H = 800, U = 44, GY = 540, ORG = 208, dpr = 1, raf = 0, lastT = 0, alive = true;
  let state = 'intro', t = 0, dist = 0, mode = 'run', slow = 1, slowT = 0, shake = 0, rainBoost = 1;
  let obs = [], got = 0, banner = { t: 0, txt: '' }, bubbles = [], parts = [], nail = null, seatT = 0, endT = 0, hint = 0;
  let lastBubble = -9, firstHit = false, stumbles = 0, auto = !!opts.auto, btns = [], heartT = 0, autoHold = false, autoTapT = 0;
  const P = { him: person('him'), her: person('her') };
  const sfx = makeSounds();
  let paused = false, best = store.get(BEST_KEY), newBest = false;
  const ptrs = new Map(), keys = { L: false, R: false };
  const rain = Array.from({ length: 110 }, (_, i) => ({ x: Math.random(), y: Math.random(), l: 0.5 + Math.random(), s: 0.7 + Math.random() * 0.6, i }));
  const layers = [0.12, 0.28].map((f, li) => {
    let x = 0; const b = [];
    for (let i = 0; i < 70; i++) {
      const r = (k) => Math.abs(Math.sin(i * 127.1 + li * 311.7 + k * 74.7) * 43758.5453) % 1;
      const w = 1.1 + r(1) * 1.7, h = (li ? 3.2 : 4.6) + r(2) * (li ? 3 : 4.5);
      const win = []; const cols = Math.floor(w / 0.45), rows = Math.floor(h / 0.7);
      for (let a = 0; a < cols; a++) for (let d = 0; d < rows; d++) if (r(3 + a * 7 + d * 13) > 0.62) win.push([0.12 + a * 0.45, 0.25 + d * 0.7]);
      b.push({ x, w, h, win }); x += w + (r(5) * 0.3);
    }
    return { f, b, total: x, col: li ? '#0e1526' : '#0a1020' };
  });

  const resize = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(240, r.width); H = Math.max(320, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    U = Math.min(H / 18, W / 8); GY = H * 0.68; ORG = W * 0.52;
  };

  function reset() {
    dist = 0; mode = 'run'; slow = 1; slowT = 0; got = 0; nail = null; seatT = 0; endT = 0; bubbles = []; parts = []; banner.t = 0;
    rainBoost = 1; stumbles = 0; shake = 0; firstHit = false; lastBubble = -9; heartT = 0; paused = false; newBest = false; P.her.crate = null;
    obs = SCRIPT.map(([type, d]) => ({ type, d, done: false, hit: false, bridged: false }));
    for (const p of [P.him, P.her]) Object.assign(p, { lift: 0, vy: 0, air: false, pose: 'run', fallT: 0, inv: 0, squash: 1, hamT: 0, face: 1, lean: 0, buf: 0 });
    P.him.x = P.him.tx = W * 0.3; P.her.x = P.her.tx = W * 0.52;
  }
  const begin = () => { reset(); state = 'play'; hint = 7; };

  const say = (txt, who, force) => { if (!force && t - lastBubble < 2.4) return; lastBubble = t; bubbles.push({ txt, who, t: 1.5 }); };
  const burst = (x, y, n, col, sp = 3) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = (0.4 + Math.random()) * sp * U; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - U * 1.5, life: 0.5 + Math.random() * 0.4, max: 0.9, col, r: U * (0.04 + Math.random() * 0.06) }); } };
  const heart = (x, y) => parts.push({ x, y, vx: (Math.random() - 0.5) * U * 0.8, vy: -U * (1 + Math.random()), life: 1.6, max: 1.6, txt: Math.random() < 0.7 ? '❤' : '💛', size: U * (0.5 + Math.random() * 0.4) });

  function jump(p) {
    if (!p.air && p.fallT <= 0 && p.hamT <= 0 && mode !== 'nail') { p.air = true; p.vy = V0; p.buf = 0; p.squash = 1.15; if (!auto) sfx.jump(); }
    else if (p.air && p.vy < 0 && !auto) p.buf = 0.14; // apertou um pouco antes de tocar o chão: pula assim que aterrissar
  }
  function stumble(p) {
    if (p.fallT > 0) return;
    p.fallT = 0.95; p.inv = 2.2; p.air = false; p.lift = 0; p.vy = 0; slowT = Math.max(slowT, 0.9); stumbles++;
    say(p.who === 'her' ? TX.vaiComCalmaEla : TX.vaiComCalmaEle, p.who); burst(p.x, GY, 12, '#a9c8ff'); shake = 0.25; sfx.fall(); opts.onFall && opts.onFall();
  }
  const crateInRange = () => obs.find((o) => o.type === 'crate' && !o.done && (() => { const dx = ORG + (o.d - dist) * U - (P.her.x + 0.2 * U); return dx > -0.7 * U && dx < 4.2 * U; })());

  function rightAction() {
    const her = P.her;
    if (her.fallT > 0 || her.hamT > 0) return;
    if (mode === 'nail' && nail) {
      if (nail.state !== 'wait') return;
      if (held()) {
        her.hamT = 0.34; nail.pend = true;
      } else say(TX.segurar, 'her', true);
      return;
    }
    const cr = crateInRange();
    if (cr) { her.hamT = 0.34; her.crate = cr; } else jump(her);
  }
  const held = () => autoHold || keys.L || [...ptrs.values()].some((s) => s.side === 'L');

  function press(side, x, y) {
    sfx.unlock();
    for (const b of btns) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.fn();
    if (paused) { paused = false; return; }
    if (state === 'play') { if (side === 'L') jump(P.him); else rightAction(); }
  }

  // ----------------------------------------------------------- atualização
  function autoplay(dt) {
    autoHold = false;
    if (state !== 'play') return;
    for (const o of obs) {
      if (o.done) continue; const ox = ORG + (o.d - dist) * U;
      for (const p of [P.him, P.her]) {
        if (o.type === 'puddle') { const gap = ox - (p.x + 0.15 * U); if (gap > 0 && gap < 0.8 * U) jump(p); }
        if (o.type === 'photo') { const gap = ox - p.x; if (gap > 0.1 * U && gap < 1.0 * U) jump(p); }
      }
    }
    if (mode === 'nail' && nail) { autoHold = true; autoTapT -= dt; if (autoTapT <= 0 && P.him.pose === 'nail') { autoTapT = 0.6; rightAction(); } }
    else if (mode !== 'nail') { const cr = crateInRange(); if (cr) { const dx = ORG + (cr.d - dist) * U - (P.her.x + 0.2 * U); if (dx < 2.5 * U) rightAction(); } }
  }

  function saveBest() {
    if (auto) return;
    const better = !best || got > best.got || (got === best.got && stumbles < best.stumbles);
    if (better) { newBest = !!best; best = { got, stumbles }; store.set(BEST_KEY, best); }
  }

  function update(dt) {
    if (paused) return;
    t += dt; shake = Math.max(0, shake - dt); banner.t = Math.max(0, banner.t - dt); hint = Math.max(0, hint - dt); heartT -= dt;
    bubbles = bubbles.filter((b) => (b.t -= dt) > 0);
    for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.txt ? 0 : U * 9) * dt; }
    parts = parts.filter((q) => q.life > 0);
    if (state === 'intro' || state === 'end') { for (const p of [P.him, P.her]) p.phase += 0; }
    if (auto) autoplay(dt);

    for (const p of [P.him, P.her]) {
      p.inv = Math.max(0, p.inv - dt);
      if (p.fallT > 0) p.fallT = Math.max(0, p.fallT - dt);
      if (p.hamT > 0) p.hamT = Math.max(0, p.hamT - dt);
      p.buf = Math.max(0, p.buf - dt);
      if (p.air) {
        p.vy -= G * dt; p.lift += p.vy * dt;
        if (p.lift <= 0) {
          p.lift = 0; p.air = false; p.vy = 0; p.squash = 0.8;
          for (let i = 0; i < 6; i++) parts.push({ x: p.x + (Math.random() - 0.5) * U * 0.6, y: GY, vx: (Math.random() - 0.5) * U * 2.4, vy: -U * (0.4 + Math.random() * 0.6), life: 0.35, max: 0.35, col: 'rgba(210,215,230,.55)', r: U * 0.06 });
          if (!auto) sfx.land();
          if (p.buf > 0) jump(p);
        }
      }
      p.squash += (1 - p.squash) * Math.min(1, dt * 14);
      p.x += (p.tx - p.x) * Math.min(1, dt * 6);
    }
    // martelada da ELA no meio da batida
    const her = P.her;
    if (her.hamT > 0 && her.hamT <= 0.17) {
      if (her.crate) { const o = her.crate; her.crate = null; o.done = true; const ox = ORG + (o.d - dist) * U; burst(ox + 0.8 * U, GY - 1.5 * U, 26, '#b27a3c', 4); shake = 0.3; sfx.crate(); if (mode === 'crate') mode = 'run'; }
      if (nail && nail.pend) { nail.pend = false; nail.hits++; P.him.squash = 0.72; sfx.toc(); if (nail.hits === 1 && !firstHit) { firstHit = true; say(TX.aiCabeca, 'him', true); } burst(P.him.x, GY - 2.3 * U, 10, '#ffe08a', 2.5); shake = 0.2; parts.push({ x: P.him.x + 0.3 * U, y: GY - 3 * U, vx: 0, vy: -U * 1.2, life: 0.7, max: 0.7, txt: 'TOC!', size: U * 0.6 }); if (nail.hits >= 3) { nail.state = 'bridge'; nail.t = 0; sfx.bridge(); } }
    }

    if (state === 'play') {
      // alvos de posição
      if (mode === 'run' || mode === 'crate') { P.him.tx = W * 0.3; P.her.tx = W * 0.52; }
      slow += ((slowT > 0 ? 0.35 : 1) - slow) * Math.min(1, dt * 8); slowT = Math.max(0, slowT - dt);
      let v = mode === 'run' ? BASE : 0;
      if (dist > LEN - 8) v *= clamp((LEN - dist) / 6, 0.05, 1);
      dist += v * slow * dt;

      for (const o of obs) {
        if (o.done) continue; const ox = ORG + (o.d - dist) * U;
        if (o.type === 'puddle') {
          for (const p of [P.him, P.her]) if (p.inv <= 0 && p.lift < 0.5 && ox <= p.x + 0.15 * U && ox + 1.8 * U >= p.x - 0.15 * U) stumble(p);
          if (ox + 1.8 * U < -U) o.done = true;
        } else if (o.type === 'photo') {
          const yc = GY - 3.2 * U + Math.sin(t * 3 + o.d) * 0.12 * U;
          for (const p of [P.him, P.her]) {
            if (Math.abs(p.x - ox) < 0.6 * U && yc + 0.5 * U >= GY - p.lift * U - 2.3 * U && yc - 0.5 * U <= GY - p.lift * U) {
              o.done = true; got++; const li = obs.filter((x) => x.type === 'photo' && x.d < o.d).length; /* cada lembrança é de um lugar, mesmo se pular uma */ banner = { t: 3.8, txt: TX.fotos[Math.min(li, TX.fotos.length - 1)], img: photoImgs[li] || null };
              burst(ox, yc, 16, '#ffe08a', 3); sfx.photo(); if (navigator.vibrate) { try { navigator.vibrate(25); } catch { /* ok */ } }
              break;
            }
          }
          if (ox < -U) o.done = true;
        } else if (o.type === 'crate') {
          if (ox <= her.x + 0.3 * U && ox + 1.6 * U >= her.x - 0.3 * U && mode === 'run') { mode = 'crate'; if (!o.hit) { o.hit = true; stumble(her); } }
        } else if (o.type === 'nail') {
          if (mode === 'run' && ox - (her.x + 0.3 * U) <= 1.2 * U) {
            mode = 'nail'; nail = { o, hits: 0, state: 'wait', t: 0, pend: false };
            P.him.tx = ox - 0.75 * U; P.her.tx = ox - 2.05 * U; P.him.air = false; P.him.lift = 0; P.her.air = false; P.her.lift = 0;
          }
        }
      }
      if (mode === 'nail' && nail) {
        if (nail.state === 'bridge') {
          nail.t += dt; nail.o.bridge = clamp(nail.t / 0.9);
          if (nail.t >= 1.1) { nail.o.bridged = true; nail.o.done = true; nail = null; mode = 'run'; slowT = 0; slow = 1; }
        }
      }
      if (dist >= LEN - 0.02 && mode === 'run') { state = 'seat'; seatT = 0; for (const p of [P.him, P.her]) { p.fallT = 0; p.inv = 9; } sfx.win(); saveBest(); }
    } else if (state === 'seat') {
      seatT += dt;
      const tx = ORG + (LEN - dist) * U + (W / 2 - ORG);
      P.him.tx = tx - 1.0 * U; P.her.tx = tx + 1.0 * U;
      if (seatT >= 1.7) { P.him.face = 1; P.her.face = -1; }
      if (seatT >= 3.0) { rainBoost = lerp(rainBoost, 1.8, dt * 0.8); if (heartT <= 0) { heartT = 0.32; heart((P.him.x + P.her.x) / 2, GY - 3.2 * U); } }
      if (seatT >= 7.5) { state = 'end'; endT = 0; }
    } else if (state === 'end') { endT += dt; if (Math.random() < dt * 2.2) heart(W * (0.15 + Math.random() * 0.7), H * 0.95); }

    // poses
    for (const p of [P.him, P.her]) {
      const moving = state === 'play' && mode === 'run' && !(p.fallT > 0);
      if (p.fallT > 0) p.pose = 'fall';
      else if (state === 'seat' && seatT >= 3.0) p.pose = 'kiss';
      else if (state === 'seat' && seatT >= 1.7) p.pose = 'sit';
      else if (state === 'seat') p.pose = Math.abs(p.x - p.tx) > 3 ? 'run' : 'idle';
      else if (mode === 'nail' && state === 'play') p.pose = p.who === 'him' ? (held() && nail && nail.state === 'wait' ? 'nail' : 'idle') : p.hamT > 0 ? 'hammer' : (Math.abs(p.x - p.tx) > 3 ? 'run' : 'idle');
      else if (p.hamT > 0) p.pose = 'hammer';
      else if (p.air) p.pose = 'jump';
      else if (moving) p.pose = Math.abs(p.x - p.tx) > 3 && slow < 0.99 ? 'run' : 'run';
      else p.pose = state === 'intro' || state === 'end' ? 'idle' : 'idle';
    }
    if (state === 'seat' && seatT >= 1.7) { P.him.x = P.him.tx; P.her.x = P.her.tx; }
  }

  // --------------------------------------------------------------- desenho
  function phaseAt(d) {
    let i = 0; for (let k = 1; k < PHASES.length; k++) if (d >= PHASES[k][1] - FADE / 2) i = k;
    const nx = PHASES[i + 1]; if (!nx) return [PHASES[i][0], null, 0];
    const m = clamp((d - (nx[1] - FADE / 2)) / FADE); return [PHASES[i][0], nx[0], m];
  }
  function drawBackdrop(id) {
    if (id === 'rua') { drawSky(); drawGround(); } else drawScene(id, c, { W, H, GY, U, dist, t });
  }
  function drawBackground() {
    const [a, b, m] = phaseAt(dist);
    if (!b || m <= 0) { drawBackdrop(a); return; }
    if (m >= 1) { drawBackdrop(b); return; }
    drawBackdrop(a); c.globalAlpha = m; drawBackdrop(b); c.globalAlpha = 1;
  }
  const rainMul = () => { const [a, b, m] = phaseAt(dist); const f = (id) => SCENE_RAIN[id] ?? 0; return b ? lerp(f(a), f(b), m) : f(a); };
  function drawSky() {
    const g = c.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, '#070d1a'); g.addColorStop(0.6, '#15213a'); g.addColorStop(1, '#2b2a45');
    c.fillStyle = g; c.fillRect(0, 0, W, GY + 2);
    for (const L of layers) {
      const off = (dist * U * L.f) % (L.total * U);
      c.fillStyle = L.col;
      for (const b of L.b) for (const k of [0, L.total * U]) {
        const x = b.x * U - off + k; if (x > W || x + b.w * U < 0) continue;
        c.fillStyle = L.col; c.fillRect(x, GY - b.h * U, b.w * U, b.h * U);
        c.fillStyle = 'rgba(255,196,110,.5)';
        for (const [wx, wy] of b.win) c.fillRect(x + wx * U, GY - b.h * U + wy * U, 0.2 * U, 0.3 * U);
      }
    }
  }
  function drawGround() {
    const g = c.createLinearGradient(0, GY, 0, H); g.addColorStop(0, '#242838'); g.addColorStop(1, '#0b0e16');
    c.fillStyle = g; c.fillRect(0, GY, W, H - GY);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(0, GY, W, 2);
    c.fillStyle = 'rgba(255,255,255,.1)';
    const per = 3.6 * U, off = (dist * U) % per, ly = GY + (H - GY) * 0.5;
    for (let x = -off; x < W; x += per) c.fillRect(x, ly, 1.8 * U, 0.1 * U);
    for (let n = Math.floor((dist - 10) / 14); n * 14 < dist + 12; n++) {
      if (n < 0) continue; const x = ORG + (n * 14 - dist) * U; if (x < -3 * U || x > W + 3 * U) continue;
      c.fillStyle = '#10141f'; c.fillRect(x - 0.06 * U, GY - 4.2 * U, 0.12 * U, 4.2 * U);
      const gl = c.createRadialGradient(x, GY - 4.2 * U, 0, x, GY - 4.2 * U, 3.4 * U); gl.addColorStop(0, 'rgba(255,200,120,.38)'); gl.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = gl; c.fillRect(x - 3.5 * U, GY - 7.6 * U, 7 * U, 7 * U);
      c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(x, GY - 4.2 * U, 0.16 * U, 0, TAU); c.fill();
    }
  }
  function drawCafe() {
    const cx = ORG + (LEN - dist) * U + (W / 2 - ORG); if (cx - 5 * U > W) return;
    const top = GY - 6.4 * U;
    const g = c.createLinearGradient(0, top, 0, GY); g.addColorStop(0, '#5a3a22'); g.addColorStop(1, '#b3763a');
    c.fillStyle = g; c.fillRect(cx - 4.4 * U, top, 8.8 * U, 6.4 * U);
    c.fillStyle = 'rgba(255,214,150,.18)'; c.fillRect(cx - 3.8 * U, GY - 4 * U, 7.6 * U, 3.9 * U);
    // toldo
    for (let i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#f4efe6' : '#c9322f'; c.fillRect(cx - 4.4 * U + i * 0.8 * U, GY - 4.6 * U, 0.8 * U, 0.75 * U); }
    // letreiro
    c.fillStyle = '#1b6a58'; rr(c, cx - 3.2 * U, top + 0.35 * U, 6.4 * U, 1.35 * U, 0.3 * U); c.fill();
    c.strokeStyle = '#f7d27a'; c.lineWidth = 0.08 * U; rr(c, cx - 3.2 * U, top + 0.35 * U, 6.4 * U, 1.35 * U, 0.3 * U); c.stroke();
    c.fillStyle = '#ffe9b0'; c.font = `700 ${U * 0.72}px "Playfair Display", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(TX.cafe, cx, top + 1.05 * U);
    // mesa e cadeiras
    c.fillStyle = '#7a1d1d'; rr(c, cx - 1.65 * U, GY - 1.05 * U, 0.7 * U, 0.1 * U, 0.03 * U); c.fill(); c.fillRect(cx - 1.65 * U, GY - 2.1 * U, 0.1 * U, 1.1 * U);
    rr(c, cx + 0.95 * U, GY - 1.05 * U, 0.7 * U, 0.1 * U, 0.03 * U); c.fill(); c.fillRect(cx + 1.55 * U, GY - 2.1 * U, 0.1 * U, 1.1 * U);
    c.fillStyle = '#3b2a20'; rr(c, cx - 0.75 * U, GY - 1.15 * U, 1.5 * U, 0.12 * U, 0.05 * U); c.fill(); c.fillRect(cx - 0.05 * U, GY - 1.05 * U, 0.1 * U, 1.05 * U);
    const gl = c.createRadialGradient(cx, GY - 1.4 * U, 0, cx, GY - 1.4 * U, 1.6 * U); gl.addColorStop(0, 'rgba(255,190,100,.55)'); gl.addColorStop(1, 'rgba(255,190,100,0)');
    c.fillStyle = gl; c.fillRect(cx - 2 * U, GY - 3 * U, 4 * U, 3 * U);
    c.fillStyle = '#ffd68a'; c.beginPath(); c.ellipse(cx, GY - 1.28 * U, 0.12 * U, 0.16 * U, 0, 0, TAU); c.fill();
  }
  function drawObstacles() {
    for (const o of obs) {
      const ox = ORG + (o.d - dist) * U; if (ox > W + 6 * U || ox < -6 * U) continue;
      if (o.type === 'puddle' && !o.done) {
        c.fillStyle = 'rgba(120,165,230,.38)'; c.beginPath(); c.ellipse(ox + 0.9 * U, GY + 0.16 * U, 1.0 * U, 0.26 * U, 0, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(200,225,255,.55)'; c.lineWidth = 2; c.beginPath(); c.ellipse(ox + 0.9 * U, GY + 0.16 * U, 0.7 * U, 0.16 * U, 0, 0.2, Math.PI - 0.2); c.stroke();
      } else if (o.type === 'crate' && !o.done) {
        const w = 1.6 * U, h = 3.4 * U, y = GY - h; c.fillStyle = '#8a5a2b'; c.fillRect(ox, y, w, h);
        c.strokeStyle = '#4e3216'; c.lineWidth = 0.1 * U; c.strokeRect(ox + 0.05 * U, y + 0.05 * U, w - 0.1 * U, h - 0.1 * U);
        c.lineWidth = 0.07 * U; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(ox, y + (h * k) / 4); c.lineTo(ox + w, y + (h * k) / 4); c.stroke(); }
        c.beginPath(); c.moveTo(ox, y); c.lineTo(ox + w, y + h); c.moveTo(ox + w, y); c.lineTo(ox, y + h); c.stroke();
      } else if (o.type === 'nail') {
        const w = 4.5 * U, dy = (H - GY) * 0.3;
        if (!o.bridged) { // valeta de terra (antes era um retângulo preto que destoava nos cenários de dia)
          const vg = c.createLinearGradient(0, GY, 0, GY + dy); vg.addColorStop(0, '#2a1d12'); vg.addColorStop(0.45, '#120c07'); vg.addColorStop(1, '#050403');
          c.fillStyle = vg; c.beginPath(); c.moveTo(ox - 0.15 * U, GY); c.lineTo(ox + w + 0.15 * U, GY); c.lineTo(ox + w - 0.2 * U, GY + dy); c.lineTo(ox + 0.2 * U, GY + dy); c.closePath(); c.fill();
          c.fillStyle = '#5a4128'; c.fillRect(ox - 0.15 * U, GY - 1, w + 0.3 * U, 0.08 * U);
          c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(ox + w / 2, GY + 0.06 * U, w / 2, 0.1 * U, 0, 0, TAU); c.fill();
        }
        const pr = o.bridged ? 1 : (o.bridge || 0);
        if (pr > 0) for (let i = 0; i < 5; i++) { const k = clamp(pr * 5 - i); if (k <= 0) continue; c.globalAlpha = k; c.fillStyle = i % 2 ? '#9a6b35' : '#8a5a2b'; c.fillRect(ox + i * 0.9 * U, GY - 0.05 * U - (1 - k) * U * 0.6, 0.86 * U, 0.2 * U); c.globalAlpha = 1; }
      } else if (o.type === 'photo' && !o.done) {
        const yc = GY - 3.2 * U + Math.sin(t * 3 + o.d) * 0.12 * U;
        c.save(); c.translate(ox, yc); c.rotate(Math.sin(t * 2 + o.d) * 0.12);
        const gl = c.createRadialGradient(0, 0, 0, 0, 0, 1.2 * U); gl.addColorStop(0, 'rgba(255,224,138,.5)'); gl.addColorStop(1, 'rgba(255,224,138,0)'); c.fillStyle = gl; c.fillRect(-1.3 * U, -1.3 * U, 2.6 * U, 2.6 * U);
        c.fillStyle = '#fbf6ec'; rr(c, -0.45 * U, -0.52 * U, 0.9 * U, 1.05 * U, 0.06 * U); c.fill();
        const pg = c.createLinearGradient(0, -0.4 * U, 0, 0.2 * U); pg.addColorStop(0, '#f2a65a'); pg.addColorStop(1, '#d65a74'); c.fillStyle = pg; c.fillRect(-0.37 * U, -0.44 * U, 0.74 * U, 0.7 * U);
        c.fillStyle = '#fff'; c.font = `${U * 0.42}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('❤', 0, -0.1 * U);
        c.restore();
      }
    }
  }
  function drawRain(dt) {
    const rm = rainMul(); if (rm <= 0.02) return;
    const n = Math.floor(rain.length * Math.min(1, 0.5 * rainBoost) * rm), spd = H * 1.4;
    c.strokeStyle = 'rgba(190,215,255,.32)'; c.lineWidth = 1.2; c.beginPath();
    for (let i = 0; i < n; i++) { const r = rain[i]; r.y += (r.s * spd * dt) / H; r.x -= 0.12 * dt * r.s; if (r.y > 1.05) { r.y = -0.05; r.x = Math.random() * 1.1; } const x = r.x * W, y = r.y * H; c.moveTo(x, y); c.lineTo(x - 3 * r.l, y + 16 * r.l); }
    c.stroke();
  }
  function chip(txt, x, y, size, col = '#ffe9b0', alpha = 1) {
    c.font = `600 ${size}px "DM Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = Math.min(W - 24, c.measureText(txt).width + size * 1.4);
    c.globalAlpha = alpha; c.fillStyle = 'rgba(8,13,26,.82)'; rr(c, x - w / 2, y - size * 0.95, w, size * 1.9, size * 0.9); c.fill();
    c.strokeStyle = 'rgba(255,207,170,.4)'; c.lineWidth = 1; c.stroke(); c.fillStyle = col; c.fillText(txt, x, y, W - 36); c.globalAlpha = 1;
  }
  function wrap(txt, maxW) { const out = []; let cur = ''; for (const w of txt.split(' ')) { const tt = cur ? cur + ' ' + w : w; if (c.measureText(tt).width > maxW && cur) { out.push(cur); cur = w; } else cur = tt; } if (cur) out.push(cur); return out; }
  function button(id, label, x, y, w, h, fn, primary = true) {
    btns.push({ id, x, y, w, h, fn });
    c.fillStyle = primary ? '#f3b57a' : 'rgba(255,255,255,.12)'; rr(c, x, y, w, h, h / 2); c.fill();
    if (!primary) { c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; c.stroke(); }
    c.fillStyle = primary ? '#2a1608' : '#f4e7d8'; c.font = `700 ${Math.max(15, U * 0.38)}px "DM Sans", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x + w / 2, y + h / 2 + 1);
  }
  function hud() {
    const bx = 16, by = 22, pw = W - 190, prog = clamp(dist / LEN);
    { const tg = c.createLinearGradient(0, 0, 0, 60); tg.addColorStop(0, 'rgba(8,13,26,.62)'); tg.addColorStop(1, 'rgba(8,13,26,0)'); c.fillStyle = tg; c.fillRect(0, 0, W, 60); }
    c.fillStyle = 'rgba(255,255,255,.16)'; rr(c, bx, by - 4, pw, 8, 4); c.fill();
    const g = c.createLinearGradient(bx, 0, bx + pw, 0); g.addColorStop(0, '#f3b57a'); g.addColorStop(1, '#ff7b92'); c.fillStyle = g; rr(c, bx, by - 4, Math.max(8, pw * prog), 8, 4); c.fill();
    c.font = '16px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('❤', bx + Math.max(8, pw * prog), by); c.fillText('☕', bx + pw + 14, by);
    c.font = `600 14px "DM Sans", system-ui, sans-serif`; c.textAlign = 'right'; c.fillStyle = '#ffe9b0'; c.fillText(`📷 ${got}/${NPHOTOS}`, W - 88, by);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(W - 64, by, 15, 0, TAU); c.fill();
    c.font = '15px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.globalAlpha = sfx.on ? 1 : 0.55; c.fillText(sfx.on ? '🔊' : '🔇', W - 64, by + 1); c.globalAlpha = 1;
    btns.push({ id: 'sound', x: W - 84, y: by - 20, w: 40, h: 40, fn: () => sfx.toggle() });
    c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(W - 24, by, 15, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = '16px sans-serif'; c.textAlign = 'center'; c.fillText('✕', W - 24, by + 1);
    btns.push({ id: 'close', x: W - 44, y: by - 20, w: 40, h: 40, fn: () => opts.onClose && opts.onClose() });
    if (state === 'play') {
      c.font = `700 ${Math.max(11, U * 0.26)}px "DM Sans", system-ui, sans-serif`; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,233,176,.35)';
      c.textAlign = 'left'; c.fillText('◀ ELE', 14, H - 22); c.textAlign = 'right'; c.fillText('ELA ▶', W - 14, H - 22);
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(W / 2 - 0.5, H * 0.74, 1, H * 0.26);
      const cr = mode !== 'nail' && crateInRange();
      if (mode === 'nail' && nail) { chip(TX.prego[0], W / 2, H * 0.2, Math.max(13, U * 0.34)); chip(TX.prego[1], W / 2, H * 0.2 + U * 1.15, Math.max(13, U * 0.34)); chip(`🔨 ${nail.hits}/3`, W / 2, H * 0.2 + U * 2.3, Math.max(13, U * 0.34)); }
      else if (cr && ORG + (cr.d - dist) * U < W) chip(TX.martelar, W / 2, H * 0.2, Math.max(13, U * 0.36), '#ffe9b0', 0.8 + 0.2 * Math.sin(t * 8));
      else if (hint > 0) chip('ELE pula na esquerda · ELA pula na direita', W / 2, H * 0.2, Math.max(12, U * 0.3), '#ffe9b0', Math.min(1, hint));
      if (banner.t > 0) chip(banner.txt, W / 2, H * 0.12 + U * 0.2, Math.max(13, U * 0.34), '#fff', Math.min(1, banner.t * 2));
    }
  }
  function overlayIntro() {
    c.fillStyle = 'rgba(5,9,18,.8)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9b0';
    c.font = `700 ${Math.min(W * 0.11, U * 1.2)}px "Playfair Display", Georgia, serif`; c.fillText(TX.titulo, W / 2, H * 0.2);
    c.fillStyle = '#d7c5c1'; c.font = `${Math.max(14, U * 0.34)}px "DM Sans", system-ui, sans-serif`; c.fillText(TX.sub, W / 2, H * 0.2 + U * 1.1);
    const fs = Math.max(14, U * 0.36); c.font = `600 ${fs}px "DM Sans", system-ui, sans-serif`;
    let y = H * 0.38;
    TX.como.forEach((l, i) => { c.fillStyle = i % 2 ? '#d7c5c1' : '#ffd29a'; c.font = `${i % 2 ? 500 : 700} ${fs}px "DM Sans", system-ui, sans-serif`; c.fillText(l, W / 2, y); y += i % 2 ? fs * 2.1 : fs * 1.4; });
    button('start', TX.jogar, W / 2 - 110, H * 0.74, 220, 54, begin);
  }
  function overlayEnd() {
    const a = clamp(endT / 0.8); c.fillStyle = `rgba(5,9,18,${0.7 * a})`; c.fillRect(0, 0, W, H);
    c.globalAlpha = a; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9b0';
    c.font = `700 ${Math.min(W * 0.12, U * 1.3)}px "Playfair Display", Georgia, serif`; c.fillText(TX.chegamos, W / 2, H * 0.24);
    const fs = Math.max(15, U * 0.38); c.font = `500 ${fs}px "DM Sans", system-ui, sans-serif`; c.fillStyle = '#f4e7d8';
    const stats = `📷 ${got}/${NPHOTOS} · ${TX.tropecos}: ${stumbles}`;
    const rec = newBest ? TX.recorde : best && (best.got !== got || best.stumbles !== stumbles) ?`${TX.melhor}: 📷 ${best.got}/${NPHOTOS} · ${best.stumbles} ${TX.tropecos.toLowerCase()}` : '';
    const lines = [stats, ...(rec ? [rec] : []), ...wrap(got >= NPHOTOS ? TX.final5 : TX.final, W - 56)]; let y = H * 0.36;
    lines.forEach((l) => { c.fillText(l, W / 2, y); y += fs * 1.6; });
    c.globalAlpha = 1;
    if (a >= 1) { button('again', TX.again, W / 2 - 120, H * 0.66, 240, 52, begin); button('back', TX.back, W / 2 - 120, H * 0.66 + 68, 240, 52, () => opts.onClose && opts.onClose(), false); }
  }

  function draw(dt) {
    btns = [];
    c.save();
    if (shake > 0) c.translate((Math.random() - 0.5) * U * 0.25 * shake * 4, (Math.random() - 0.5) * U * 0.25 * shake * 4);
    drawBackground(); drawCafe(); drawObstacles();
    drawPerson(c, U, P.him, t, GY); drawPerson(c, U, P.her, t, GY);
    for (const q of parts) {
      const a = clamp(q.life / q.max * 1.4);
      if (q.txt) { c.globalAlpha = a; c.font = `700 ${q.size}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = q.txt === 'TOC!' ? '#ffe08a' : '#ff6b88'; c.fillText(q.txt, q.x, q.y); c.globalAlpha = 1; }
      else { c.globalAlpha = a; c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); c.globalAlpha = 1; }
    }
    for (const b of bubbles) { const p = P[b.who]; chip(b.txt, clamp(p.x, W * 0.3, W * 0.7), GY - p.lift * U - 3.4 * U, Math.max(12, U * 0.3), '#fff', Math.min(1, b.t * 3)); }
    drawRain(dt);
    c.restore();
    hud();
    if (banner.t > 0 && banner.img) (Array.isArray(banner.img) ? banner.img : [banner.img]).slice(0, 2).forEach((im, k) => {
      if (!im || !im.complete || !im.naturalWidth) return;
      // a foto de verdade: polaroid pequena no canto (a 1ª à direita, a extra à esquerda), recorte sem esticar a foto
      const pw = Math.min(W * 0.25, 104), ph = pw * 1.2, a = clamp(banner.t * 2), pop = 1 - Math.pow(1 - clamp((3.8 - banner.t - k * 0.25) * 4), 3);
      const ar = im.naturalWidth / im.naturalHeight, sw = ar > pw / ph ? im.naturalHeight * (pw / ph) : im.naturalWidth, sh = ar > pw / ph ? im.naturalHeight : im.naturalWidth / (pw / ph);
      c.save(); c.globalAlpha = a; c.translate(k ? pw / 2 + 18 : W - pw / 2 - 18, Math.max(190, H * 0.25) + ph / 2 + 60 * (1 - pop)); c.rotate(k ? -0.07 : 0.06); c.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
      c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 12; c.fillStyle = '#fbf6ec'; c.fillRect(-pw / 2 - 5, -ph / 2 - 5, pw + 10, ph + 22); c.shadowBlur = 0;
      c.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, -pw / 2, -ph / 2, pw, ph); c.restore();
    });
    if (state === 'intro') overlayIntro();
    if (state === 'end') overlayEnd();
    if (paused) {
      c.fillStyle = 'rgba(5,9,18,.72)'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffe9b0'; c.font = `700 ${Math.min(W * 0.11, U * 1.1)}px "Playfair Display", Georgia, serif`; c.fillText(TX.pausa, W / 2, H * 0.42);
      c.fillStyle = '#d7c5c1'; c.font = `500 ${Math.max(14, U * 0.36)}px "DM Sans", system-ui, sans-serif`; c.fillText(TX.continuar, W / 2, H * 0.42 + U * 1.2);
    }
  }

  // ------------------------------------------------------------------ loop
  const step = (dt) => { update(dt); draw(dt); };
  const frame = (ts) => { if (!alive) return; const dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016); lastT = ts; step(dt); raf = requestAnimationFrame(frame); };

  // ---------------------------------------------------------------- entrada
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => { const [x, y] = pos(e); const side = x < W / 2 ? 'L' : 'R'; ptrs.set(e.pointerId, { side }); press(side, x, y); e.preventDefault(); };
  const onUp = (e) => { ptrs.delete(e.pointerId); };
  const onKey = (e) => {
    const k = e.code; const L = k === 'ArrowLeft' || k === 'KeyA', R = k === 'ArrowRight' || k === 'KeyL' || k === 'Space';
    if (e.type === 'keydown' && k === 'Escape') { opts.onClose && opts.onClose(); return; }
    if (e.type === 'keydown' && k === 'KeyP' && state === 'play') { paused = !paused; return; }
    if (!L && !R) return; e.preventDefault();
    if (e.type === 'keydown' && state === 'intro' && !e.repeat) { sfx.unlock(); begin(); return; }
    if (e.type === 'keydown') { if (L) { if (!keys.L) press('L', -1, -1); keys.L = true; } if (R && !e.repeat) press('R', -1, -1); }
    else if (L) keys.L = false;
  };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('pointerleave', onUp);
  const onVis = () => { if (document.hidden && state === 'play') { paused = true; keys.L = false; ptrs.clear(); } };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVis);
  resize(); reset(); raf = requestAnimationFrame(frame);

  return {
    destroy() { alive = false; cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('pointerleave', onUp); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); },
    // ---- para testes ----
    step, begin, setAuto(v) { auto = v; }, stop() { alive = false; cancelAnimationFrame(raf); },
    setDist(d) { dist = d; for (const o of obs) if (o.d < d - 2) o.done = true; },
    dbg: () => ({ state, mode, dist, got, stumbles, seatT, W, H, U, btns: btns.map((b) => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h })), him: P.him.pose, her: P.her.pose, paused, best }),
    setPaused(v) { paused = v; },
    setPhotos(list) { photoImgs = loadImgs(list); },
  };
}
