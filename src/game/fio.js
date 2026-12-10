// ============================================================================
//  FIO VERMELHO — segundo minijogo (canvas 2D puro, sem bibliotecas)
//  Os dois estão amarrados pelo fio vermelho do destino. Esquerda da tela = ELE,
//  direita = ELA. Toque = soltar (se está segurando) ou agarrar (se está no ar).
//  Um segura firme, o outro balança e agarra o próximo gancho. Subam até a lua.
//  Sem game over: cair só volta para a última lanterna acesa.
// ============================================================================
import { makeSfx, store } from './sfx.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const rr = (c, x, y, w, h, r) => {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
};
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join(',')})`; };

// ---- ajuste fino (distâncias em "U" = unidade de tela; aqui o y cresce PARA CIMA) ----
const ROPE = 3.2;      // comprimento do fio
const GRAV = 10;       // gravidade
const GRAB = 0.8;      // distância para conseguir agarrar um gancho
const PUMP = 9;         // "impulso" automático de quem está balançando
const VMAX = 12;       // velocidade máxima do balanço
const INTENT = 0.45;   // depois do toque, por quanto tempo a mão fica "procurando" um gancho
const XLIM = 3.3;      // largura do caminho (metade)
const CLOUD_LIFE = 4;  // segundos até uma nuvem sumir com alguém pendurado
const CLOUD_BACK = 3.5;
const PER_LANTERN = 7; // ganchos entre uma lanterna (ponto de retorno) e outra
const ZONES = [['telhados', 0], ['nuvens', 18], ['estrelas', 46], ['lua', 74]];
const ROOF = 0;
const BEST_KEY = 'fv-recorde';

export const DEFAULT_TEXTS = {
  titulo: 'Fio Vermelho',
  sub: 'Daqui até a lua — e depois, o céu 🌙',
  como: ['ELE: lado esquerdo da tela', 'ELA: lado direito da tela', 'Toque para soltar · toque de novo para agarrar', 'Um segura firme enquanto o outro balança'],
  dica: 'Um segura, o outro solta e balança até o gancho que brilha ✨',
  cores: 'Azul: só ELE · Rosa: só ELA',
  nuvem: 'Nuvens somem se demorar! ☁️',
  constelacao: 'Vocês estão desenhando uma constelação ✨',
  zonas: { telhados: 'Os telhados ☔', nuvens: 'Acima das nuvens ☁️', estrelas: 'Entre as estrelas ✨', lua: 'Quase lá… 🌙' },
  vaiComCalmaEla: 'Vai com calma! 😅', // os apelidos de verdade vêm do Google (textos.fio)
  vaiComCalmaEle: 'Vai com calma! 😅',
  cadeNuvem: 'Cadê a nuvem?! ☁️',
  doEle: 'Esse é do ELE! 💙', daEla: 'Esse é da ELA! 💗',
  pegou: ['Peguei! 💪', 'Te seguro! ❤️', 'Vem! 🤗', 'Juntinhos ✨'],
  // palavras guardadas no caminho (na ordem da subida: telhados → nuvens → estrelas).
  // Versículo: escreva "texto — referência" que a referência aparece embaixo, menor.
  palavras: [
    'Daqui até a lua… e de lá, até o céu. 🌙',
    'Aonde você for, irei; onde você ficar, ficarei. — Rute 1:16',
    'Nem muitas águas conseguem apagar o amor; os rios não conseguem levá-lo. — Cânticos 8:7',
    'Um cordão de três dobras não se rompe com facilidade. — Eclesiastes 4:12',
    'O amor é paciente, o amor é bondoso. — 1 Coríntios 13:4',
    'Você é toda linda, minha querida; em você não há defeito algum. — Cânticos 4:7',
    'Daqui até a lua, ida e volta. 💛',
    'Assim, permanecem agora estes três: a fé, a esperança e o amor. O maior deles, porém, é o amor. — 1 Coríntios 13:13',
  ],
  chegamos: 'Juntos até a lua! 🌙',
  final: 'Juntos até a lua… e depois, até o céu. ❤️',
  finalTodas: 'Todas as palavras guardadas no coração. Juntos até a lua… e depois, até o céu. 💛',
  quedas: 'Quedas', recorde: 'Novo recorde! 🏆', melhor: 'Melhor',
  pausa: 'Pausado', continuar: 'Toque para continuar',
  jogar: 'Começar', again: 'Jogar de novo', back: 'Voltar ao site',
};

const LOOK = {
  him: { skin: '#f0c9a6', hair: '#3a281d', top: '#2c3042', top2: '#454a63', pants: '#1f2330', col: '#5aa9ff' },
  her: { skin: '#f0c9a6', hair: '#5b2e1c', top: '#b3202a', top2: '#d9434d', pants: '#232634', col: '#ff6fa8' },
};
const other = (w) => (w === 'him' ? 'her' : 'him');

// --------------------------------------------------------------- fase
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const zoneAt = (y) => { let z = ZONES[0][0]; for (const [id, y0] of ZONES) if (y >= y0) z = id; return z; };

// A corrente de ganchos é gerada de forma que cada gancho fique ao alcance do
// balanço em volta do anterior (distância perto do comprimento do fio).
function buildLevel() {
  const R = rng(20231207), pegs = [], gems = [];
  const add = (x, y, kind) => { const p = { i: pegs.length, x, y, bx: x, by: y, kind, colored: false, par: 0, seg: 0, life: 0, gone: 0, amp: 0, ph: 0 }; pegs.push(p); return p; };
  // começo: ELA (direita) solta primeiro e balança embaixo do gancho DELE
  const startHer = add(1.3, 4.6, 'hook'), startHim = add(-1.3, 4.6, 'hook');
  startHer.seg = startHim.seg = -1;
  let prev = startHim, dir = -1, seg = 0, since = 0, lastCloud = false, n = 0;
  const gemSteps = new Set([3, 8, 14, 19, 25, 30, 36, 41]);
  while (zoneAt(prev.y) !== 'lua') {
    const lantern = since >= PER_LANTERN - 1 && !lastCloud;
    const dy = lantern ? 0.9 : 0.7 + R() * 0.8, d = 2.5 + R() * 0.4;
    let dx = Math.sqrt(d * d - dy * dy) * dir;
    if (Math.abs(prev.x + dx) > XLIM || R() < 0.25) dx = -dx;
    if (Math.abs(prev.x + dx) > XLIM) dx = -dx;
    dir = Math.sign(dx);
    const y = prev.y + dy, z = zoneAt(y);
    let kind = z === 'telhados' ? 'hook' : z === 'nuvens' ? 'ring' : 'star';
    if (lantern) kind = 'lantern';
    else if (z === 'nuvens' && !lastCloud && R() < 0.35) kind = 'cloud';
    const p = add(prev.x + dx, y, kind);
    if (lantern) { seg++; since = 0; p.seg = seg; } else { p.seg = seg; p.par = since % 2; since++; }
    if (!lantern && z !== 'telhados' && kind !== 'cloud' && (since === 1 || R() < 0.5)) p.colored = true;
    if (kind === 'star' && !p.colored && R() < 0.45) { p.amp = 0.45; p.ph = R() * TAU; }
    lastCloud = kind === 'cloud';
    if (gemSteps.has(n)) { // palavra (estrelinha) no arco do balanço que leva até este gancho
      const phi = Math.atan2(dy, Math.abs(dx)), mid = (-Math.PI / 2 + phi) / 2;
      gems.push({ x: prev.x + Math.sign(dx) * Math.cos(mid) * ROPE * 0.95, y: prev.y + Math.sin(mid) * ROPE * 0.95, got: false, k: gems.length });
    }
    prev = p; n++;
  }
  const moon = add(prev.x + (prev.x > 0 ? -2.3 : 2.3), prev.y + 1.1, 'moon');
  moon.seg = seg;
  return { pegs, gems, moon, startHim, startHer };
}

// ------------------------------------------------------------ desenho do casal
function limb(c, x0, y0, x1, y1, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }

function drawKid(c, U, p, sx, sy, t) {
  const L = LOOK[p.who], her = p.who === 'her', pose = p.pose;
  c.save(); c.translate(sx, sy); c.rotate(p.rot); c.scale(U, U);
  const sw = Math.sin(t * 7 + (her ? 1.3 : 0));
  // pernas
  let fl = [0.14, 1.22], fr = [-0.14, 1.22];
  if (pose === 'hang') { fl = [0.12 + sw * 0.08, 1.24]; fr = [-0.12 - sw * 0.08, 1.24]; }
  else if (pose === 'swing') { fl = [0.3, 1.18]; fr = [0.05, 1.25]; }
  else if (pose === 'fall') { fl = [0.4 + sw * 0.15, 1.1]; fr = [-0.4 - sw * 0.15, 1.1]; }
  else if (pose === 'sit') { fl = [0.55, 1.05]; fr = [0.45, 1.1]; }
  for (const [f, col] of [[fr, '#12151e'], [fl, L.pants]]) {
    if (pose === 'sit') { limb(c, 0, 0.72, f[0] - 0.05, 0.78, 0.2, col); limb(c, f[0] - 0.05, 0.78, f[0], f[1], 0.18, col); }
    else limb(c, f[0] * 0.3, 0.72, f[0], f[1], 0.2, col);
    c.fillStyle = '#f3f3f3'; c.beginPath(); c.ellipse(f[0] + 0.05, f[1] + 0.03, 0.15, 0.08, 0, 0, TAU); c.fill();
  }
  // braço de trás
  let ha = [-0.1, -0.5], hb = [0.1, -0.5];
  if (pose === 'swing') { ha = [0.08, -0.5]; hb = [0.5, 0.3 + sw * 0.08]; }
  else if (pose === 'fall') { ha = [-0.55, -0.25 + sw * 0.2]; hb = [0.55, -0.25 - sw * 0.2]; }
  else if (pose === 'sit') { ha = [-0.35, 0.62]; hb = [0.35, 0.62]; }
  limb(c, -0.18, 0.24, ha[0], ha[1], 0.15, L.top2);
  c.fillStyle = L.skin; c.beginPath(); c.arc(ha[0], ha[1], 0.08, 0, TAU); c.fill();
  // tronco
  c.fillStyle = L.top; rr(c, -0.24, 0.16, 0.48, 0.6, 0.16); c.fill();
  c.fillStyle = L.top2; rr(c, -0.24, 0.6, 0.48, 0.16, 0.08); c.fill();
  // cabeça
  if (her) { c.fillStyle = L.hair; rr(c, -0.3, -0.32, 0.6, 0.78, 0.2); c.fill(); }
  c.fillStyle = L.skin; c.beginPath(); c.arc(0, -0.06, 0.25, 0, TAU); c.fill();
  c.fillStyle = L.hair; c.beginPath(); c.arc(0, -0.09, 0.27, Math.PI * 1.02, TAU * 0.99); c.closePath(); c.fill();
  if (her) { c.beginPath(); c.ellipse(0.12, -0.22, 0.14, 0.08, 0.4, 0, TAU); c.fill(); c.fillStyle = '#e04652'; c.beginPath(); c.arc(0.2, -0.27, 0.06, 0, TAU); c.fill(); }
  // rosto
  c.fillStyle = '#2a1a14'; c.strokeStyle = '#2a1a14'; c.lineWidth = 0.035; c.lineCap = 'round';
  if (pose === 'fall') { for (const ex of [-0.08, 0.08]) { c.beginPath(); c.moveTo(ex - 0.035, -0.07); c.lineTo(ex + 0.035, -0.01); c.moveTo(ex + 0.035, -0.07); c.lineTo(ex - 0.035, -0.01); c.stroke(); } }
  else if (pose === 'sit' && p.kiss) { c.beginPath(); c.moveTo(-0.12, -0.04); c.lineTo(-0.04, -0.04); c.moveTo(0.04, -0.04); c.lineTo(0.12, -0.04); c.stroke(); }
  else { c.beginPath(); c.arc(-0.08, -0.04, 0.035, 0, TAU); c.arc(0.08, -0.04, 0.035, 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(255,120,130,.35)'; c.beginPath(); c.arc(-0.15, 0.04, 0.05, 0, TAU); c.arc(0.15, 0.04, 0.05, 0, TAU); c.fill();
  c.beginPath();
  if (pose === 'fall' || pose === 'swing') { c.fillStyle = '#2a1a14'; c.arc(0, 0.08, 0.04, 0, TAU); c.fill(); }
  else { c.arc(0, 0.04, 0.06, 0.2, Math.PI - 0.2); c.stroke(); }
  // braço da frente
  limb(c, 0.18, 0.24, hb[0], hb[1], 0.15, L.top);
  c.fillStyle = L.skin; c.beginPath(); c.arc(hb[0], hb[1], 0.08, 0, TAU); c.fill();
  c.restore();
}

// ------------------------------------------------------------------ motor
export function createGame(canvas, opts = {}) {
  const c = canvas.getContext('2d');
  const TX = { ...DEFAULT_TEXTS, ...(opts.texts || {}) };
  const sfx = makeSfx((tone, noise) => ({
    grab: () => { tone(660, 880, 0.08, 'triangle', 0.16); noise(0.04, 3000, 0.08); },
    let: () => tone(500, 300, 0.12, 'sine', 0.1),
    whoosh: () => noise(0.22, 700, 0.06),
    gem: () => [1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.25, 'sine', 0.15, i * 0.07)),
    lantern: () => { tone(392, 392, 0.3, 'triangle', 0.14); tone(523, 523, 0.4, 'triangle', 0.14, 0.12); },
    fall: () => { tone(520, 110, 0.45, 'sawtooth', 0.09); noise(0.15, 600, 0.15); },
    rescue: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.9, 'sine', 0.09, 0.25 + i * 0.16)); noise(1.2, 6000, 0.03); },
    poof: () => noise(0.3, 1800, 0.18),
    nope: () => tone(220, 180, 0.12, 'square', 0.08),
    win: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.6, 'sine', 0.14, i * 0.14)),
  }));
  const LV = buildLevel(), NGEMS = LV.gems.length, TOP = LV.moon.y;
  let W = 400, H = 800, U = 44, dpr = 1, raf = 0, lastT = 0, alive = true, btns = [];
  let state = 'intro', t = 0, playT = 0, camY = 0, camX = 0, maxIdx = 0, falls = 0, gemsGot = 0, cp = null, fade = 0, seqT = 0, endT = 0, rescT = 0, rescue = null, hand = null, beamFade = 0;
  let paused = false, auto = !!opts.auto, best = store.get(BEST_KEY), newBest = false, roofT = 0, wind = 0, zoneShown = '', hint = 0, hintTxt = '';
  let banner = { t: 0, txt: '' }, bubbles = [], parts = [], trail = [], lastBubble = -9, segMover = {}, shownCores = false, shownConst = false;
  const keys = { L: false, R: false }, ptrs = new Map();
  const P = { him: { who: 'him' }, her: { who: 'her' } };
  const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.6, tw: Math.random() * TAU }));
  const rain = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), l: 0.5 + Math.random(), s: 0.7 + Math.random() * 0.6 }));
  const clouds = Array.from({ length: 34 }, (_, i) => { const r = (k) => Math.abs(Math.sin(i * 91.7 + k * 47.3) * 43758.5) % 1; return { x: (r(1) - 0.5) * 14, y: 13 + r(2) * 36, w: 1.6 + r(3) * 2.6, a: 0.25 + r(4) * 0.35 }; });
  const city = [0.6, 0.8].map((f, li) => { const b = []; let x = -14; for (let i = 0; x < 14; i++) { const r = (k) => Math.abs(Math.sin(i * 127.1 + li * 311.7 + k * 74.7) * 43758.5453) % 1; const w = 1.1 + r(1) * 1.6, h = (li ? 3 : 5) + r(2) * (li ? 3 : 5); b.push({ x, w, h, seed: i + li * 50 }); x += w + r(5) * 0.3; } return { f, b, col: li ? '#0e1526' : '#0a1020' }; });

  const resize = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(240, r.width); H = Math.max(320, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    U = Math.min(H / 18, W / 8.4);
  };
  const camMin = () => (H * 0.36) / U;
  const sx = (x) => W / 2 + (x - camX) * U, sy = (y) => H * 0.5 - (y - camY) * U;
  const halfW = () => XLIM + ROPE + 0.6; // longe: a câmera acompanha os dois na horizontal

  // ------------------------------------------------------------ estado
  const pin = (p, peg) => { p.st = 'pinned'; p.peg = peg; p.x = peg.x; p.y = peg.y; p.vx = 0; p.vy = 0; p.pinT = 0; p.intent = 0; };
  function placeConfig(conf) {
    for (const w of ['him', 'her']) {
      const p = P[w], peg = conf[w];
      Object.assign(p, { st: 'free', peg: null, vx: 0, vy: 0, intent: 0, pinT: 0, rot: 0, pose: 'hang', kiss: false, onRoof: false });
      if (peg) pin(p, peg);
    }
    for (const w of ['him', 'her']) if (!conf[w]) { const o = P[other(w)]; P[w].x = o.x + 0.3; P[w].y = o.y - ROPE * 0.9; }
  }
  function reset() {
    for (const p of LV.pegs) { p.life = 0; p.gone = 0; }
    for (const g of LV.gems) g.got = false;
    cp = { him: LV.startHim, her: LV.startHer, y: LV.startHim.y }; segMover = {};
    placeConfig(cp); camY = camMin(); camX = 0; rescue = null; hand = null; beamFade = 0; maxIdx = 1; falls = 0; gemsGot = 0; playT = 0; seqT = 0; endT = 0; fade = 0;
    bubbles = []; parts = []; trail = [LV.startHer, LV.startHim]; banner.t = 0; paused = false; newBest = false; roofT = 0;
    zoneShown = ''; shownCores = false; shownConst = false; lastBubble = -9;
  }
  const begin = () => { reset(); state = 'play'; showHint(TX.dica, 9); };
  const showHint = (txt, d = 5) => { hintTxt = txt; hint = d; };
  const say = (txt, who, force) => { if (!force && t - lastBubble < 2.2) return; lastBubble = t; bubbles.push({ txt, who, t: 1.6 }); };
  const burst = (x, y, n, col, sp = 3) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = (0.3 + Math.random()) * sp; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 1.5, life: 0.5 + Math.random() * 0.5, max: 1, col, r: 0.04 + Math.random() * 0.06, g: 1 }); } };
  const heart = (x, y) => parts.push({ x, y, vx: (Math.random() - 0.5) * 0.8, vy: 1 + Math.random(), life: 2, max: 2, txt: Math.random() < 0.7 ? '❤' : '💛', size: 0.45 + Math.random() * 0.4, g: 0 });

  // dono do gancho colorido: depende de quem saiu primeiro depois da última lanterna
  const ownerOf = (peg) => { if (!peg.colored) return null; const m = segMover[peg.seg] || 'her'; return peg.par === 0 ? m : other(m); };
  const pegPos = (peg) => { if (peg.amp) { peg.x = peg.bx + Math.sin(t * 0.9 + peg.ph) * peg.amp; } return peg; };
  const pegVel = (peg) => (peg.amp ? Math.cos(t * 0.9 + peg.ph) * peg.amp * 0.9 : 0);

  function tryGrab(p) {
    const o = P[other(p.who)]; let bestPeg = null, bd = GRAB, blocked = null;
    for (const peg of LV.pegs) {
      if (peg.gone > 0 || Math.abs(peg.y - p.y) > GRAB + 0.1) continue;
      const d = Math.hypot(peg.x - p.x, peg.y - p.y); if (d > bd) continue;
      if (o.st === 'pinned' && (o.peg === peg || Math.hypot(peg.x - o.x, peg.y - o.y) > ROPE + 0.4)) continue;
      const own = ownerOf(peg); if (own && own !== p.who) { blocked = own; continue; }
      bestPeg = peg; bd = d;
    }
    if (!bestPeg) { if (blocked && p.intent > INTENT - 0.02) { say(blocked === 'him' ? TX.doEle : TX.daEla, p.who, true); sfx.nope(); p.intent = 0; } return; }
    grab(p, bestPeg);
  }
  function grab(p, peg) {
    pin(p, peg); sfx.grab(); burst(peg.x, peg.y + 0.55, 6, peg.kind === 'star' ? '#fff1b0' : '#ffd9a0', 1.5);
    const o = P[other(p.who)];
    if (peg.i > maxIdx) {
      if (segMover[peg.seg] == null && peg.kind !== 'lantern') segMover[peg.seg] = peg.par === 0 ? p.who : other(p.who);
      if (peg.i >= maxIdx + 1 && Math.random() < 0.35) say(TX.pegou[Math.floor(Math.random() * TX.pegou.length)], p.who);
      maxIdx = peg.i; trail.push(peg);
    }
    if (peg.kind === 'lantern' && (!cp.lantern || cp.lantern.i < peg.i)) {
      // ponto de retorno: guarda exatamente onde cada um está
      cp = { [p.who]: peg, [o.who]: o.st === 'pinned' ? o.peg : null, y: peg.y, lantern: peg };
      segMover[peg.seg] = o.who; sfx.lantern(); burst(peg.x, peg.y + 0.4, 18, '#ffb36b', 2.5);
    }
    if (peg.kind === 'moon') finish();
  }
  function tap(who) {
    const p = P[who]; if (state !== 'play') return;
    if (p.st === 'pinned') { p.st = 'free'; p.vx = pegVel(p.peg); p.vy = 0; p.peg = null; p.intent = 0; sfx.let(); }
    else { p.intent = INTENT; tryGrab(p); }
  }
  // Caiu? Em vez de "morrer", uma mão de luz desce do céu, segura o fio no meio
  // e leva os dois de volta até a última lanterna.
  function respawn() {
    falls++; roofT = 0; state = 'rescue'; rescT = 0;
    const tg = {};
    for (const w of ['him', 'her']) { const peg = cp[w]; if (peg) tg[w] = { x: peg.x, y: peg.y }; }
    for (const w of ['him', 'her']) if (!tg[w]) { const o = tg[other(w)]; tg[w] = { x: o.x + 0.3, y: o.y - ROPE * 0.9 }; }
    const from = { him: { x: P.him.x, y: P.him.y }, her: { x: P.her.x, y: P.her.y } };
    const mid = (q) => ({ x: (q.him.x + q.her.x) / 2, y: (q.him.y + q.her.y) / 2 });
    rescue = { from, tg, m0: mid(from), m1: mid(tg) };
    for (const p of [P.him, P.her]) { p.st = 'rescued'; p.peg = null; p.vx = 0; p.vy = 0; p.intent = 0; }
    const w = Math.random() < 0.5 ? 'him' : 'her'; say(w === 'her' ? TX.vaiComCalmaEla : TX.vaiComCalmaEle, w, true); sfx.rescue();
    opts.onFall && opts.onFall();
  }
  function rescueStep(dt) {
    rescT += dt; const R = rescue, e = (k) => k * k * (3 - 2 * k);
    const k1 = e(clamp(rescT / 0.8)), k2 = e(clamp((rescT - 0.8) / 1.5)), k3 = e(clamp((rescT - 2.3) / 0.6));
    const hx = lerp(R.m0.x, R.m1.x, k2), grabY = lerp(R.m0.y, R.m1.y, k2) + 2.3;
    hand = { x: hx, y: lerp(R.m0.y + 12, grabY, k1) + k3 * 2, a: 1 - k3 };
    for (const p of [P.him, P.her]) {
      const v = { x: hx + (p.who === 'him' ? -0.9 : 0.9) + Math.sin(t * 2.2 + (p.who === 'him' ? 0 : 1)) * 0.12, y: grabY - 2.3 }, s0 = R.from[p.who], g = R.tg[p.who];
      // 1) flutua até ficar pendurado na mão  2) sobe junto  3) encaixa de volta no gancho
      const k = e(clamp(rescT / 0.8)), px = lerp(s0.x, v.x, k), py = lerp(s0.y, v.y, k);
      p.x = lerp(px, g.x, k3); p.y = lerp(py, g.y, k3);
    }
    camY = Math.max(camMin(), lerp(camY, (P.him.y + P.her.y) / 2 + 0.8, Math.min(1, dt * 3)));
    camX = lerp(camX, clamp((P.him.x + P.her.x) / 2, -2.6, 2.6), Math.min(1, dt * 3));
    if (Math.random() < dt * 22) parts.push({ x: hx + (Math.random() - 0.5) * 2.4, y: hand.y - Math.random() * 3, vx: 0, vy: 0.8 + Math.random(), life: 1, max: 1, col: '#ffe6a6', r: 0.03 + Math.random() * 0.04, g: 0 });
    if (rescT >= 2.9) {
      for (const peg of LV.pegs) { peg.life = 0; peg.gone = 0; }
      placeConfig(cp); state = 'play'; rescue = null; beamFade = 0.7; hand = null;
    }
  }
  function finish() {
    state = 'moon'; seqT = 0; sfx.win(); saveBest();
    for (const p of [P.him, P.her]) { p.st = 'seat'; p.sx0 = p.x; p.sy0 = p.y; }
  }
  function saveBest() {
    if (auto) return;
    const tm = Math.round(playT);
    const better = !best || gemsGot > best.gems || (gemsGot === best.gems && tm < best.time);
    if (better) { newBest = !!best; best = { gems: gemsGot, time: tm, falls }; store.set(BEST_KEY, best); }
  }

  // ----------------------------------------------------------- física
  function physics(dt) {
    const A = P.him, B = P.her;
    wind = zoneAt(camY) === 'nuvens' ? Math.sin(t * 0.55) * 1.8 : wind * 0.98;
    for (const p of [A, B]) {
      p.intent = Math.max(0, p.intent - dt);
      if (p.st === 'pinned') { pegPos(p.peg); p.x = p.peg.x; p.y = p.peg.y; p.pinT += dt; continue; }
      p.vy -= GRAV * dt; p.vx += wind * dt * 0.6;
      p.vx *= 1 - 0.12 * dt; p.vy *= 1 - 0.05 * dt;
      const o = P[other(p.who)];
      if (o.st === 'pinned') { // balanço: empurrãozinho automático
        const rx = p.x - o.x, ry = p.y - o.y, d = Math.hypot(rx, ry);
        if (d > ROPE * 0.96 && ry < 0) {
          const tx = -ry / d, ty = rx / d, vt = p.vx * tx + p.vy * ty;
          // empurra só na direção do próximo gancho (na volta, o balanço vai sozinho)
          const nx = LV.pegs[Math.min(o.peg.i + 1, LV.pegs.length - 1)], s = Math.sign(nx.x - o.x) || 1;
          // e só até ter energia para alcançar ganchos ~48° acima (dar a volta inteira exigiria 4,8)
          const energy = 0.5 * (p.vx * p.vx + p.vy * p.vy) + GRAV * ry;
          const go = Math.abs(vt) < 0.4 ? rx * rx < 0.36 : Math.sign(vt) === s; // parado só ganha empurrão embaixo do gancho
          if (go && energy < GRAV * 3.6 && Math.hypot(p.vx, p.vy) < VMAX) { p.vx += tx * s * PUMP * dt; p.vy += ty * s * PUMP * dt; }
        }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const hw = halfW(); if (Math.abs(p.x) > hw) { p.x = Math.sign(p.x) * hw; p.vx *= -0.3; }
      if (p.y < ROOF + 0.75) { p.y = ROOF + 0.75; p.vy = 0; p.vx *= 0.8; p.onRoof = true; } else p.onRoof = false;
      if (p.intent > 0) tryGrab(p);
    }
    // o fio: nunca estica além do comprimento
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d > ROPE) {
      const nx = dx / d, ny = dy / d, ex = d - ROPE;
      const fa = A.st === 'pinned' ? 0 : B.st === 'pinned' ? 1 : 0.5, fb = 1 - fa;
      if (A.st !== 'pinned' || B.st !== 'pinned') {
        A.x += nx * ex * fa; A.y += ny * ex * fa; B.x -= nx * ex * fb; B.y -= ny * ex * fb;
        const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rv > 0) { A.vx += nx * rv * fa; A.vy += ny * rv * fa; B.vx -= nx * rv * fb; B.vy -= ny * rv * fb; }
      }
    }
  }

  // ------------------------------------------------------------ autoplay (testes)
  function autoplay() {
    const A = P.him, B = P.her;
    if (A.st === 'pinned' && B.st === 'pinned') {
      const mv = A.peg.i < B.peg.i ? A : B, nx = LV.pegs[Math.max(A.peg.i, B.peg.i) + 1];
      const own = nx && ownerOf(nx); const who = own || mv.who;
      if (P[who].pinT > 0.3) tap(who);
      return;
    }
    for (const p of [A, B]) {
      const o = P[other(p.who)]; if (p.st !== 'free' || o.st !== 'pinned') continue;
      const nx = LV.pegs[o.peg.i + 1]; if (!nx) continue;
      if (Math.hypot(nx.x - p.x, nx.y - p.y) < GRAB * 0.95) tap(p.who);
    }
  }

  function update(dt) {
    if (paused) return;
    t += dt; fade = Math.max(0, fade - dt); beamFade = Math.max(0, beamFade - dt); banner.t = Math.max(0, banner.t - dt); hint = Math.max(0, hint - dt);
    bubbles = bubbles.filter((b) => (b.t -= dt) > 0);
    for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy -= q.g * GRAV * 0.6 * dt; }
    parts = parts.filter((q) => q.life > 0);
    for (const peg of LV.pegs) { if (peg.gone > 0) { peg.gone -= dt; if (peg.gone <= 0) peg.life = 0; } if (peg.amp) pegPos(peg); }

    if (state === 'play') {
      playT += dt;
      if (auto) autoplay();
      const steps = 3; for (let i = 0; i < steps; i++) physics(dt / steps);
      // nuvens que somem
      for (const p of [P.him, P.her]) if (p.st === 'pinned' && p.peg.kind === 'cloud') {
        p.peg.life += dt;
        if (p.peg.life >= CLOUD_LIFE) { const peg = p.peg; peg.gone = CLOUD_BACK; p.st = 'free'; p.peg = null; sfx.poof(); burst(peg.x, peg.y + 0.5, 14, '#ffffff', 2); say(TX.cadeNuvem, p.who, true); }
      }
      // palavras / versículos (estrelinhas)
      for (const g of LV.gems) if (!g.got) for (const p of [P.him, P.her]) if (Math.hypot(g.x - p.x, g.y - p.y) < 0.8) {
        g.got = true; gemsGot++; const [txt, ref] = TX.palavras[g.k % TX.palavras.length].split(' — '); banner = { t: 2.6 + txt.length * 0.045, txt, ref }; sfx.gem(); burst(g.x, g.y, 16, '#ffe08a', 2.5);
        if (navigator.vibrate) { try { navigator.vibrate(20); } catch { /* ok */ } }
        break;
      }
      // zonas e dicas
      const top = Math.max(P.him.y, P.her.y), z = zoneAt(top);
      if (z !== zoneShown && (zoneShown === '' || ZONES.findIndex((q) => q[0] === z) > ZONES.findIndex((q) => q[0] === zoneShown))) {
        zoneShown = z; banner = { t: 2.6, txt: TX.zonas[z] || '', ref: '' };
        if (z === 'nuvens' && !shownCores) { shownCores = true; showHint(`${TX.nuvem} · ${TX.cores}`, 7); }
        if (z === 'estrelas' && !shownConst) { shownConst = true; showHint(TX.constelacao, 5); }
      }
      // câmera
      const avg = (P.him.y + P.her.y) / 2 + 0.8;
      camY = Math.max(camMin(), cp.y - 4, lerp(camY, avg, Math.min(1, dt * 2.6)));
      camX = lerp(camX, clamp((P.him.x + P.her.x) / 2, -2.6, 2.6), Math.min(1, dt * 2.2));
      // queda: saiu pela parte de baixo da tela ou ficou no telhado
      const bottom = camY - (H * 0.5) / U - 0.6;
      if ((P.him.st !== 'pinned' && P.him.y < bottom) || (P.her.st !== 'pinned' && P.her.y < bottom)) respawn();
      if (P.him.onRoof || P.her.onRoof) { roofT += dt; if (roofT > 1.1) respawn(); } else roofT = 0;
      if (P.him.st === 'free' && P.her.st === 'free' && Math.random() < dt * 0.6) sfx.whoosh();
    } else if (state === 'rescue') {
      rescueStep(dt);
    } else if (state === 'moon') {
      seqT += dt;
      const m = LV.moon, topY = m.y + 0.55 + 2 * 2.4, k = smooth(0, 1.6, seqT);
      for (const [p, off] of [[P.him, -0.55], [P.her, 0.55]]) { p.x = lerp(p.sx0, m.x + off, k); p.y = lerp(p.sy0, topY + 0.72, k) + Math.sin(k * Math.PI) * 1.5; p.kiss = seqT > 2.4; }
      camY = lerp(camY, topY + 0.5, Math.min(1, dt * 2)); camX = lerp(camX, m.x, Math.min(1, dt * 2));
      if (seqT > 1.8 && Math.random() < dt * 5) heart(m.x + (Math.random() - 0.5) * 2, topY + 1.8);
      if (seqT > 5) { state = 'end'; endT = 0; }
    } else if (state === 'end') { endT += dt; if (Math.random() < dt * 2.5) heart(LV.moon.x + (Math.random() - 0.5) * 8, camY - 8); }

    // poses e inclinação
    for (const p of [P.him, P.her]) {
      const o = P[other(p.who)];
      let rot = 0;
      if (p.st === 'pinned') { p.pose = 'hang'; rot = 0; }
      else if (p.st === 'rescued' && hand) { p.pose = 'hang'; rot = Math.atan2(hand.x - p.x, hand.y - p.y) * clamp(rescT / 0.8); }
      else if (p.st === 'seat') { p.pose = seqT > 1.6 ? 'sit' : 'fall'; rot = 0; }
      else {
        const d = Math.hypot(o.x - p.x, o.y - p.y), taut = d > ROPE * 0.95 && o.st === 'pinned';
        if (taut) { p.pose = 'swing'; rot = Math.atan2(o.x - p.x, o.y - p.y); }
        else { p.pose = p.vy < -5 ? 'fall' : 'swing'; rot = clamp(p.vx * 0.06, -0.6, 0.6); }
      }
      let dr = rot - (p.rot || 0); dr = Math.atan2(Math.sin(dr), Math.cos(dr)); p.rot = (p.rot || 0) + dr * Math.min(1, dt * 12);
    }
  }

  // ------------------------------------------------------------ cenário
  function drawSky() {
    const h = camY, K = [[0, '#070d1a', '#2b2a45'], [16, '#0d1336', '#4a3a6a'], [34, '#1a1450', '#7a4f86'], [50, '#04061c', '#1a2052'], [80, '#01020a', '#0a1030']];
    let i = 0; while (i < K.length - 2 && h > K[i + 1][0]) i++;
    const k = clamp((h - K[i][0]) / (K[i + 1][0] - K[i][0]));
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, mix(K[i][1], K[i + 1][1], k)); g.addColorStop(1, mix(K[i][2], K[i + 1][2], k));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const sa = smooth(8, 40, h);
    if (sa > 0.01) for (const s of stars) {
      const y = (((s.y * H * 2 + h * U * 0.12) % (H * 2)) + H * 2) % (H * 2) - H * 0.5; if (y < -2 || y > H) continue;
      c.globalAlpha = sa * (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2 + s.tw))); c.fillStyle = '#fff'; c.fillRect(s.x * W, y, s.s, s.s);
    }
    c.globalAlpha = 1;
    // a lua ao longe: o objetivo aparece desde o começo
    const far = 1 - smooth(TOP - 20, TOP - 11, h);
    if (far > 0.01) {
      const mx = W * 0.74, my = H * 0.15, r = U * (0.7 + 0.9 * clamp(h / TOP));
      c.globalAlpha = far; c.fillStyle = 'rgba(255,240,200,.18)'; c.beginPath(); c.arc(mx, my, r * 2.4, 0, TAU); c.fill();
      c.fillStyle = '#f6ecd0'; c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill(); c.globalAlpha = 1;
    }
  }
  function drawCity() {
    if (camY > 24) return;
    for (const L of city) {
      const base = H * 0.5 + (camY * L.f) * U + 0.6 * U; if (base - 11 * U > H) continue;
      for (const b of L.b) {
        const x = sx(b.x), w = b.w * U, h = b.h * U; if (x > W || x + w < 0) continue;
        c.fillStyle = L.col; c.fillRect(x, base - h, w, h + H);
        c.fillStyle = 'rgba(255,196,110,.45)';
        for (let a = 0; a < Math.floor(b.w / 0.45); a++) for (let d = 0; d < Math.floor(b.h / 0.7); d++) if (Math.abs(Math.sin(b.seed * 13.1 + a * 7.3 + d * 3.7) * 1e4) % 1 > 0.62) c.fillRect(x + (0.12 + a * 0.45) * U, base - h + (0.25 + d * 0.7) * U, 0.2 * U, 0.3 * U);
      }
    }
  }
  function drawRoof() {
    const y0 = sy(ROOF); if (y0 > H + 10) return;
    c.fillStyle = '#151a28'; c.fillRect(0, y0, W, H - y0 + 10);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, y0, W, 2);
    // caixa d'água, antena com luz piscando, chaminé
    c.fillStyle = '#1d2334'; c.fillRect(sx(2.6), y0 - 1.6 * U, 1.3 * U, 1.6 * U); c.fillRect(sx(2.5), y0 - 1.75 * U, 1.5 * U, 0.2 * U);
    c.fillStyle = '#1d2334'; c.fillRect(sx(-3.9), y0 - 3.6 * U, 0.08 * U, 3.6 * U); c.fillRect(sx(-4.25), y0 - 3.1 * U, 0.8 * U, 0.06 * U);
    c.fillStyle = Math.sin(t * 3) > 0 ? '#ff4d5a' : '#5a1a20'; c.beginPath(); c.arc(sx(-3.86), y0 - 3.65 * U, 0.08 * U, 0, TAU); c.fill();
    // varal com os dois ganchos do começo
    const vy = sy(LV.startHim.y + 0.55);
    c.fillStyle = '#2a3042'; for (const px of [-2.6, 2.6]) c.fillRect(sx(px) - 0.05 * U, vy - 0.1 * U, 0.1 * U, y0 - vy + 0.1 * U);
    c.strokeStyle = 'rgba(220,225,240,.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sx(-2.6), vy); c.lineTo(sx(2.6), vy); c.stroke();
  }
  function drawClouds() {
    for (const cl of clouds) {
      const x = sx(cl.x), y = sy(cl.y); if (y < -3 * U || y > H + 3 * U) continue;
      c.fillStyle = `rgba(235,225,255,${cl.a * smooth(10, 16, camY + 4)})`;
      for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x + (k - 1.5) * cl.w * 0.3 * U, y + Math.sin(k * 2.1) * 0.15 * U, cl.w * 0.38 * U, cl.w * 0.2 * U, 0, 0, TAU); c.fill(); }
    }
    if (Math.abs(wind) > 0.4) {
      c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1;
      for (let i = 0; i < 12; i++) { const yy = ((i * 97) % H), xx = ((((t * 300 * Math.sign(wind) + i * 173) % (W + 200)) + W + 200) % (W + 200)) - 100; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 40 * Math.sign(wind), yy); c.stroke(); }
    }
  }
  function drawRain(dt) {
    const k = 1 - smooth(6, 18, camY); if (k <= 0.02) return;
    const n = Math.floor(rain.length * k);
    c.strokeStyle = 'rgba(190,215,255,.3)'; c.lineWidth = 1.2; c.beginPath();
    for (let i = 0; i < n; i++) { const r = rain[i]; r.y += r.s * 1.4 * dt; r.x -= 0.1 * dt * r.s; if (r.y > 1.05) { r.y = -0.05; r.x = Math.random() * 1.1; } const x = r.x * W, y = r.y * H; c.moveTo(x, y); c.lineTo(x - 3 * r.l, y + 16 * r.l); }
    c.stroke();
  }
  function drawMoon() {
    const m = LV.moon, R = 2.4, cx = sx(m.x), cy = sy(m.y + 0.55 + R); if (cy - R * 3 * U > H || cy + R * 3 * U < 0) return;
    c.fillStyle = 'rgba(255,240,200,.14)'; c.beginPath(); c.arc(cx, cy, R * 2.2 * U, 0, TAU); c.fill();
    const g = c.createRadialGradient(cx - 0.6 * U, cy - 0.6 * U, 0, cx, cy, R * U); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#e6d6ae');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * U, 0, TAU); c.fill();
    c.fillStyle = 'rgba(180,160,120,.35)'; for (const [a, b, r] of [[-0.8, -0.5, 0.45], [0.7, 0.3, 0.35], [-0.2, 0.9, 0.28], [0.9, -0.9, 0.2]]) { c.beginPath(); c.arc(cx + a * U, cy + b * U, r * U, 0, TAU); c.fill(); }
    // gancho na ponta de baixo
    c.strokeStyle = '#ffd36b'; c.lineWidth = 0.08 * U; c.beginPath(); c.arc(sx(m.x), sy(m.y + 0.45), 0.18 * U, 0, TAU); c.stroke();
  }
  function drawTrail() {
    if (trail.length < 2) return;
    const bright = state === 'moon' || state === 'end' ? 0.8 : 0.22 + 0.25 * smooth(40, 60, camY);
    c.strokeStyle = `rgba(255,225,160,${bright})`; c.lineWidth = 1.5; c.setLineDash([4, 5]); c.beginPath();
    trail.forEach((p, i) => { const x = sx(p.x), y = sy(p.y + 0.55); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke(); c.setLineDash([]);
  }
  function star5(x, y, r) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } c.closePath(); }
  function drawPegs() {
    const next = LV.pegs[maxIdx + 1];
    for (const peg of LV.pegs) {
      if (peg.kind === 'moon') continue;
      const x = sx(peg.x), y = sy(peg.y + 0.55); if (y < -2 * U || y > H + 2 * U) continue;
      const own = ownerOf(peg), col = own ? LOOK[own].col : '#ffd36b';
      if (peg === next && state === 'play') { const pr = 0.5 + 0.5 * Math.sin(t * 5); c.strokeStyle = `rgba(255,240,190,${0.25 + 0.4 * pr})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, (0.45 + 0.12 * pr) * U, 0, TAU); c.stroke(); }
      if (peg.kind === 'lantern') {
        const lit = cp.lantern && cp.lantern.i >= peg.i;
        c.fillStyle = `rgba(255,150,80,${lit ? 0.35 : 0.15})`; c.beginPath(); c.arc(x, y - 0.3 * U, 1.0 * U, 0, TAU); c.fill();
        c.fillStyle = lit ? '#ff5a3c' : '#9a3a2c'; c.beginPath(); c.ellipse(x, y - 0.35 * U, 0.3 * U, 0.38 * U, 0, 0, TAU); c.fill();
        c.fillStyle = '#2a1a14'; c.fillRect(x - 0.18 * U, y - 0.78 * U, 0.36 * U, 0.08 * U); c.fillRect(x - 0.18 * U, y + 0.0 * U, 0.36 * U, 0.06 * U);
        c.strokeStyle = '#ffd36b'; c.lineWidth = 0.05 * U; c.beginPath(); c.arc(x, y + 0.12 * U, 0.1 * U, 0, TAU); c.stroke();
      } else if (peg.kind === 'cloud') {
        if (peg.gone > 0) continue;
        const k = peg.life / CLOUD_LIFE, wob = k > 0.5 ? Math.sin(t * 30) * 0.05 * U * k : 0;
        c.globalAlpha = 1 - k * 0.6; c.fillStyle = '#f4f0ff';
        for (const [a, b, r] of [[-0.35, 0, 0.32], [0, -0.15, 0.4], [0.38, 0, 0.3]]) { c.beginPath(); c.arc(x + a * U + wob, y - 0.25 * U + b * U, r * U, 0, TAU); c.fill(); }
        c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 0.07 * U; c.beginPath(); c.arc(x, y + 0.08 * U, 0.15 * U, 0, TAU); c.stroke();
      } else if (peg.kind === 'star') {
        c.fillStyle = own ? (own === 'him' ? 'rgba(90,169,255,.25)' : 'rgba(255,111,168,.25)') : 'rgba(255,230,150,.22)'; c.beginPath(); c.arc(x, y, 0.6 * U, 0, TAU); c.fill();
        c.fillStyle = col; star5(x, y, 0.3 * U); c.fill();
      } else {
        c.fillStyle = own ? (own === 'him' ? 'rgba(90,169,255,.25)' : 'rgba(255,111,168,.25)') : 'rgba(255,211,107,.16)'; c.beginPath(); c.arc(x, y, 0.45 * U, 0, TAU); c.fill();
        c.strokeStyle = col; c.lineWidth = 0.08 * U; c.beginPath(); c.arc(x, y, 0.17 * U, 0, TAU); c.stroke();
        if (peg.kind === 'hook') { c.fillStyle = '#8c94a8'; c.fillRect(x - 0.04 * U, y - 0.45 * U, 0.08 * U, 0.3 * U); }
      }
    }
    for (const g of LV.gems) {
      if (g.got) continue; const x = sx(g.x), y = sy(g.y) + Math.sin(t * 3 + g.k) * 0.08 * U; if (y < -U || y > H + U) continue;
      c.fillStyle = 'rgba(255,224,138,.25)'; c.beginPath(); c.arc(x, y, (0.5 + 0.08 * Math.sin(t * 4)) * U, 0, TAU); c.fill();
      c.fillStyle = '#fff3c4'; star5(x, y, 0.22 * U); c.fill();
    }
  }
  function drawRope() {
    const A = P.him, B = P.her;
    const ax = sx(A.x), ay = sy(A.y + 0.45), bx = sx(B.x), by = sy(B.y + 0.45);
    if (state === 'rescue' && hand && rescT > 0.5) { // o fio passa pela mão
      const hx = sx(hand.x), hy = sy(hand.y);
      for (const [w, col] of [[0.2, 'rgba(255,60,80,.22)'], [0.07, '#e0263c']]) { c.strokeStyle = col; c.lineWidth = w * U; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(hx, hy); c.lineTo(bx, by); c.stroke(); }
      return;
    }
    const d = Math.hypot(B.x - A.x, B.y - A.y), sag = Math.max(0, ROPE - d) * 0.55 * U;
    const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag;
    for (const [w, col] of [[0.2, 'rgba(255,60,80,.22)'], [0.07, '#e0263c']]) { c.strokeStyle = col; c.lineWidth = w * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(mx, my + sag * 0.3, bx, by); c.stroke(); }
  }
  // feixe de luz do céu (atrás do casal)
  function drawBeam() {
    const a = state === 'rescue' && hand ? Math.min(1, rescT * 2.5) * hand.a : (beamFade / 0.7) * 0.8; if (a <= 0.01) return;
    const x = sx(hand ? hand.x : (P.him.x + P.her.x) / 2), bottom = sy(Math.min(P.him.y, P.her.y)) + 1.6 * U, w = 2.8 * U;
    const g = c.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(255,236,180,0)'); g.addColorStop(0.5, `rgba(255,236,180,${0.32 * a})`); g.addColorStop(1, 'rgba(255,236,180,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.55, 0); c.lineTo(x + w * 0.55, 0); c.lineTo(x + w, bottom); c.lineTo(x - w, bottom); c.closePath(); c.fill();
    c.globalAlpha = a * (0.12 + 0.05 * Math.sin(t * 3)); c.fillStyle = '#fff4d0';
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(x + k * 0.12 * U, 0); c.lineTo(x + k * 0.9 * U - 0.2 * U, bottom); c.lineTo(x + k * 0.9 * U + 0.2 * U, bottom); c.closePath(); c.fill(); }
    c.globalAlpha = 1;
  }
  // a mão de luz, de cima para baixo, segurando o fio entre os dedos
  function drawHand() {
    if (state !== 'rescue' || !hand || hand.a <= 0.01) return;
    c.save(); c.translate(sx(hand.x), sy(hand.y)); c.scale(U * 1.25, U * 1.25); c.globalAlpha = hand.a;
    const g = c.createRadialGradient(0, -1, 0, 0, -1, 2.4); g.addColorStop(0, 'rgba(255,240,190,.6)'); g.addColorStop(1, 'rgba(255,240,190,0)');
    c.fillStyle = g; c.fillRect(-2.4, -3.4, 4.8, 4.8);
    c.lineWidth = 0.035; c.strokeStyle = 'rgba(214,168,96,.6)';
    const part = (x, y, w, h, r, col) => { c.fillStyle = col; rr(c, x, y, w, h, r); c.fill(); c.stroke(); };
    const sl = c.createLinearGradient(0, -3.6, 0, -1.3); sl.addColorStop(0, 'rgba(243,230,198,0)'); sl.addColorStop(1, '#f3e6c6');
    c.fillStyle = sl; c.beginPath(); c.moveTo(-0.85, -3.6); c.lineTo(0.85, -3.6); c.lineTo(0.62, -1.3); c.lineTo(-0.62, -1.3); c.closePath(); c.fill(); // manga (some na luz)
    part(-0.6, -1.55, 1.2, 0.22, 0.1, '#e9d7ae');                       // punho
    part(-0.46, -1.55, 0.92, 0.9, 0.34, '#fff6dc');                      // palma
    [[-0.36, 0.46], [-0.12, 0.6], [0.12, 0.58], [0.36, 0.44]].forEach(([fx, len]) => part(fx - 0.1, -0.9, 0.2, len, 0.1, '#fff6dc')); // dedos
    c.save(); c.translate(0.42, -1.05); c.rotate(0.75); part(-0.1, 0, 0.21, 0.6, 0.1, '#fff6dc'); c.restore(); // polegar
    c.restore();
  }
  function drawThreadHeart() {
    const m = LV.moon, k = smooth(2, 3.5, seqT); if (k <= 0) return;
    const cx = sx(m.x), cy = sy(m.y + 0.55 + 4.8 + 2.6), s = 0.075 * U * k;
    c.strokeStyle = '#e0263c'; c.lineWidth = 0.08 * U; c.beginPath();
    for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); if (i) c.lineTo(cx + x * s, cy - y * s); else c.moveTo(cx + x * s, cy - y * s); }
    c.stroke();
  }

  // --------------------------------------------------------------- interface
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
  // cartão de mensagem: quebra em linhas e mostra a referência do versículo embaixo
  function card(txt, ref, top, alpha) {
    const fs = Math.max(14, U * 0.36), rs = fs * 0.78, lh = fs * 1.38, maxW = Math.min(W - 40, 440);
    const font = `600 ${fs}px "DM Sans", system-ui, sans-serif`, rfont = `italic 500 ${rs}px "DM Sans", system-ui, sans-serif`;
    c.font = font; const lines = wrap(txt, maxW - fs * 1.8);
    let w = Math.max(...lines.map((l) => c.measureText(l).width));
    if (ref) { c.font = rfont; w = Math.max(w, c.measureText(ref).width); }
    w = Math.min(W - 24, w + fs * 1.8); const h = lines.length * lh + (ref ? rs * 1.7 : 0) + fs * 1.1;
    c.globalAlpha = alpha; c.fillStyle = 'rgba(8,13,26,.86)'; rr(c, W / 2 - w / 2, top, w, h, fs * 0.8); c.fill();
    c.strokeStyle = 'rgba(255,207,170,.45)'; c.lineWidth = 1; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font; c.fillStyle = '#fff';
    lines.forEach((l, i) => c.fillText(l, W / 2, top + fs * 0.55 + lh * (i + 0.5)));
    if (ref) { c.font = rfont; c.fillStyle = '#ffd29a'; c.fillText(ref, W / 2, top + fs * 0.55 + lh * lines.length + rs * 0.75); }
    c.globalAlpha = 1;
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function hud() {
    const bx = 16, by = 22, pw = W - 190, prog = clamp((Math.max(P.him.y, P.her.y) - 2) / (TOP - 2));
    { const tg = c.createLinearGradient(0, 0, 0, 60); tg.addColorStop(0, 'rgba(8,13,26,.62)'); tg.addColorStop(1, 'rgba(8,13,26,0)'); c.fillStyle = tg; c.fillRect(0, 0, W, 60); }
    c.fillStyle = 'rgba(255,255,255,.16)'; rr(c, bx, by - 4, pw, 8, 4); c.fill();
    const g = c.createLinearGradient(bx, 0, bx + pw, 0); g.addColorStop(0, '#ff5a6e'); g.addColorStop(1, '#ffe9b0'); c.fillStyle = g; rr(c, bx, by - 4, Math.max(8, pw * prog), 8, 4); c.fill();
    c.font = '16px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('❤', bx + Math.max(8, pw * prog), by); c.fillText('🌙', bx + pw + 14, by);
    c.font = '600 14px "DM Sans", system-ui, sans-serif'; c.textAlign = 'right'; c.fillStyle = '#ffe9b0'; c.fillText(`✨ ${gemsGot}/${NGEMS}`, W - 88, by);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(W - 64, by, 15, 0, TAU); c.fill();
    c.font = '15px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.globalAlpha = sfx.on ? 1 : 0.55; c.fillText(sfx.on ? '🔊' : '🔇', W - 64, by + 1); c.globalAlpha = 1;
    btns.push({ id: 'sound', x: W - 84, y: by - 20, w: 40, h: 40, fn: () => sfx.toggle() });
    c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(W - 24, by, 15, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = '16px sans-serif'; c.fillText('✕', W - 24, by + 1);
    btns.push({ id: 'close', x: W - 44, y: by - 20, w: 40, h: 40, fn: () => opts.onClose && opts.onClose() });
    if (state === 'play') {
      c.font = `700 ${Math.max(11, U * 0.26)}px "DM Sans", system-ui, sans-serif`; c.textBaseline = 'middle';
      c.fillStyle = 'rgba(140,190,255,.5)'; c.textAlign = 'left'; c.fillText('◀ ELE', 14, H - 22);
      c.fillStyle = 'rgba(255,150,190,.5)'; c.textAlign = 'right'; c.fillText('ELA ▶', W - 14, H - 22);
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(W / 2 - 0.5, H * 0.8, 1, H * 0.2);
      if (banner.t > 0) card(banner.txt, banner.ref, H * 0.1, Math.min(1, banner.t * 2));
      else if (hint > 0) chip(hintTxt, W / 2, H * 0.2, Math.max(12, U * 0.3), '#ffe9b0', Math.min(1, hint));
    }
  }
  function overlayIntro() {
    c.fillStyle = 'rgba(5,9,18,.8)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9b0';
    c.font = `700 ${Math.min(W * 0.11, U * 1.2)}px "Playfair Display", Georgia, serif`; c.fillText(TX.titulo, W / 2, H * 0.2);
    c.fillStyle = '#d7c5c1'; c.font = `${Math.max(14, U * 0.34)}px "DM Sans", system-ui, sans-serif`; c.fillText(TX.sub, W / 2, H * 0.2 + U * 1.1, W - 30);
    const fs = Math.max(14, U * 0.36); let y = H * 0.38;
    TX.como.forEach((l, i) => { c.fillStyle = i === 0 ? '#8cbfff' : i === 1 ? '#ff9cc4' : '#d7c5c1'; c.font = `${i < 2 ? 700 : 500} ${fs}px "DM Sans", system-ui, sans-serif`; c.fillText(l, W / 2, y, W - 30); y += i === 1 ? fs * 2.2 : fs * 1.5; });
    c.fillStyle = '#ffd29a'; c.font = `600 ${fs * 0.9}px "DM Sans", system-ui, sans-serif`; c.fillText(TX.cores, W / 2, y + fs * 0.6, W - 30);
    button('start', TX.jogar, W / 2 - 110, H * 0.74, 220, 54, begin);
  }
  function overlayEnd() {
    const a = clamp(endT / 0.8); c.fillStyle = `rgba(5,9,18,${0.65 * a})`; c.fillRect(0, 0, W, H);
    c.globalAlpha = a; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe9b0';
    c.font = `700 ${Math.min(W * 0.12, U * 1.3)}px "Playfair Display", Georgia, serif`; c.fillText(TX.chegamos, W / 2, H * 0.24, W - 32);
    const fs = Math.max(15, U * 0.38); c.font = `500 ${fs}px "DM Sans", system-ui, sans-serif`; c.fillStyle = '#f4e7d8';
    const tm = Math.round(playT);
    const rec = newBest ? TX.recorde : best && (best.gems !== gemsGot || best.time !== tm) ? `${TX.melhor}: ✨ ${best.gems}/${NGEMS} · ⏱ ${mmss(best.time)}` : '';
    const lines = [`✨ ${gemsGot}/${NGEMS} · ⏱ ${mmss(tm)} · ${TX.quedas}: ${falls}`, ...(rec ? [rec] : []), ...wrap(gemsGot >= NGEMS ? TX.finalTodas : TX.final, W - 56)];
    let y = H * 0.36; lines.forEach((l) => { c.fillText(l, W / 2, y, W - 30); y += fs * 1.6; });
    c.globalAlpha = 1;
    if (a >= 1) { button('again', TX.again, W / 2 - 120, H * 0.66, 240, 52, begin); button('back', TX.back, W / 2 - 120, H * 0.66 + 68, 240, 52, () => opts.onClose && opts.onClose(), false); }
  }

  function draw(dt) {
    btns = [];
    drawSky(); drawCity(); drawClouds(); drawRoof(); drawMoon(); drawTrail(); drawPegs(); drawBeam();
    if (state !== 'intro') drawRope();
    if (state === 'moon' || state === 'end') drawThreadHeart();
    for (const p of [P.him, P.her]) drawKid(c, U, p, sx(p.x), sy(p.y), t);
    drawHand();
    for (const q of parts) {
      const a = clamp((q.life / q.max) * 1.4), x = sx(q.x), y = sy(q.y); c.globalAlpha = a;
      if (q.txt) { c.font = `700 ${q.size * U}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff6b88'; c.fillText(q.txt, x, y); }
      else { c.fillStyle = q.col; c.beginPath(); c.arc(x, y, q.r * U, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
    for (const b of bubbles) { const p = P[b.who]; chip(b.txt, clamp(sx(p.x), W * 0.25, W * 0.75), sy(p.y) - 1.1 * U, Math.max(12, U * 0.3), '#fff', Math.min(1, b.t * 3)); }
    drawRain(dt);
    if (fade > 0) { c.fillStyle = `rgba(5,9,18,${fade})`; c.fillRect(0, 0, W, H); }
    hud();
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
  function press(side, x, y) {
    sfx.unlock();
    for (const b of btns) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.fn();
    if (paused) { paused = false; return; }
    if (state === 'play') tap(side === 'L' ? 'him' : 'her');
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => { const [x, y] = pos(e); const side = x < W / 2 ? 'L' : 'R'; ptrs.set(e.pointerId, side); press(side, x, y); e.preventDefault(); };
  const onUp = (e) => { ptrs.delete(e.pointerId); };
  const onKey = (e) => {
    const k = e.code, L = k === 'ArrowLeft' || k === 'KeyA', R = k === 'ArrowRight' || k === 'KeyL' || k === 'Space';
    if (e.type !== 'keydown') { if (L) keys.L = false; if (R) keys.R = false; return; }
    if (k === 'Escape') { opts.onClose && opts.onClose(); return; }
    if (k === 'KeyP' && state === 'play') { paused = !paused; return; }
    if (!L && !R) return; e.preventDefault(); if (e.repeat) return;
    if (state === 'intro') { sfx.unlock(); begin(); return; }
    if (L && !keys.L) { keys.L = true; press('L', -1, -1); }
    if (R && !keys.R) { keys.R = true; press('R', -1, -1); }
  };
  const onVis = () => { if (document.hidden && state === 'play') paused = true; };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('resize', resize); document.addEventListener('visibilitychange', onVis);
  resize(); reset(); raf = requestAnimationFrame(frame);

  return {
    destroy() { alive = false; cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); },
    // ---- para testes ----
    step, begin, tap, setAuto(v) { auto = v; }, sim(sec) { for (let i = 0; i < sec * 60 && (state === 'play' || state === 'moon' || state === 'rescue'); i++) update(1 / 60); }, fall() { if (state === 'play') respawn(); }, stop() { alive = false; cancelAnimationFrame(raf); }, setPaused(v) { paused = v; },
    level: () => ({ pegs: LV.pegs.length, top: TOP, gems: NGEMS }),
    peg: (i) => { const p = LV.pegs[i]; return p && { i, x: p.x, y: p.y, kind: p.kind, own: ownerOf(p) }; },
    dbg: () => ({ state, camY, maxIdx, falls, gemsGot, playT, cp: cp.lantern ? cp.lantern.i : -1, him: { st: P.him.st, x: P.him.x, y: P.him.y, peg: P.him.peg && P.him.peg.i }, her: { st: P.her.st, x: P.her.x, y: P.her.y, peg: P.her.peg && P.her.peg.i }, btns: btns.map((b) => b.id), best }),
  };
}
