// ============================================================================
//  CENÁRIOS DO MINIJOGO — desenhados em canvas 2D, inspirados nas fotos de vocês.
//  Nenhuma foto é carregada aqui: tudo é forma + cor, então é leve no celular.
//  Cada cena recebe `e` = { W, H, GY, U, dist, t } e pinta a tela inteira.
//  Para mexer: cores no começo de cada função, posições em "U" (unidade de tela).
// ============================================================================
const TAU = Math.PI * 2;
const h = (i, k = 0) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1;
const mod = (a, n) => ((a % n) + n) % n;
const lin = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); for (const [o, col] of stops) g.addColorStop(o, col); return g; };
const rad = (c, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); for (const [o, col] of stops) g.addColorStop(o, col); return g; };

function clouds(c, e, { y, span, f, n, col, drift = 0.1, sc = 1 }) {
  const P = e.W + 6 * e.U * sc;
  c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const x = mod(h(i, 1) * P - e.dist * e.U * f - e.t * e.U * drift, P) - 3 * e.U * sc;
    const cy = y + h(i, 2) * span, w = (2.2 + h(i, 3) * 2.6) * e.U * sc;
    for (let k = 0; k < 5; k++) {
      const rr = w * (0.28 + 0.14 * Math.sin(k * 1.7 + i));
      c.beginPath(); c.ellipse(x + (k - 2) * w * 0.28, cy + Math.sin(k + i) * w * 0.05, rr * 1.25, rr * 0.62, 0, 0, TAU); c.fill();
    }
  }
}
const cypress = (c, x, base, w, hh, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2, base); c.quadraticCurveTo(x - w * 0.5, base - hh * 0.55, x, base - hh); c.quadraticCurveTo(x + w * 0.5, base - hh * 0.55, x + w / 2, base); c.closePath(); c.fill(); };

// ------------------------------------------------------------ CATEDRAL
function catedral(c, e) {
  const { W, H, GY, U, dist, t } = e, cx = W * 0.5;
  c.fillStyle = lin(c, 0, GY, [[0, '#1d2433'], [0.5, '#5b6270'], [1, '#bdb2a2']]); c.fillRect(0, 0, W, GY + 2);
  // luz atravessando as nuvens: "Deus sempre presente"
  c.fillStyle = rad(c, cx, U * 2.4, U * 9.5, [[0, 'rgba(255,244,214,.95)'], [0.35, 'rgba(255,236,190,.35)'], [1, 'rgba(255,236,190,0)']]); c.fillRect(0, 0, W, GY);
  c.save(); c.globalAlpha *= 0.14 + 0.04 * Math.sin(t * 0.6); c.fillStyle = '#fff3d0';
  for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(cx + k * U * 0.2, U * 1.8); c.lineTo(cx + k * U * 2.6 - U * 0.6, GY); c.lineTo(cx + k * U * 2.6 + U * 0.6, GY); c.closePath(); c.fill(); }
  c.restore();
  clouds(c, e, { y: U * 0.2, span: U * 3.5, f: 0.02, n: 7, col: 'rgba(38,44,58,.78)', sc: 1.5, drift: 0.05 });
  clouds(c, e, { y: U * 4.6, span: U * 4, f: 0.04, n: 6, col: 'rgba(96,102,116,.55)', sc: 1.2, drift: 0.08 });
  // prédios ao fundo
  for (let i = 0; i < 14; i++) {
    const w = (1.0 + h(i, 4) * 0.9) * U, hh = (2.6 + h(i, 5) * 3.4) * U, x = mod(i * 2.7 * U - dist * U * 0.1, 14 * 2.7 * U) - 3 * U;
    c.fillStyle = '#4a4e58'; c.fillRect(x, GY - 0.4 * U - hh, w, hh);
    c.fillStyle = 'rgba(255,230,170,.35)';
    for (let a = 0; a < 3; a++) for (let d = 0; d < Math.floor(hh / (0.7 * U)); d++) if (h(i * 9 + a * 3 + d, 6) > 0.55) c.fillRect(x + (0.14 + a * 0.3) * U, GY - 0.4 * U - hh + (0.2 + d * 0.7) * U, 0.16 * U, 0.26 * U);
  }
  // a catedral (um cone alto com a cruz e as aletas triangulares na base)
  const x = cx + (215 - dist) * U * 0.45;
  if (x > -6 * U && x < W + 6 * U) {
    const baseY = GY - 0.3 * U, bw = 1.95 * U, topY = baseY - 10.6 * U;
    c.fillStyle = '#3a3c35'; c.beginPath(); c.moveTo(x - bw, baseY); c.lineTo(x - 0.11 * U, topY); c.lineTo(x + 0.11 * U, topY); c.lineTo(x + bw, baseY); c.closePath(); c.fill();
    c.fillStyle = '#56574c'; c.beginPath(); c.moveTo(x - bw, baseY); c.lineTo(x - 0.11 * U, topY); c.lineTo(x - 0.03 * U, topY); c.lineTo(x - bw + 0.38 * U, baseY); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.moveTo(x + bw, baseY); c.lineTo(x + 0.11 * U, topY); c.lineTo(x + 0.03 * U, topY); c.lineTo(x + bw - 0.5 * U, baseY); c.closePath(); c.fill();
    // faixa vazada perto do topo
    const by = topY + 2.1 * U, bwid = 0.55 * U; c.fillStyle = '#4b4d44'; c.fillRect(x - bwid, by, bwid * 2, 0.8 * U);
    c.fillStyle = 'rgba(20,20,18,.55)'; for (let a = 0; a < 5; a++) for (let d = 0; d < 3; d++) c.fillRect(x - bwid + 0.06 * U + a * 0.2 * U, by + 0.08 * U + d * 0.24 * U, 0.1 * U, 0.14 * U);
    // cruz
    c.strokeStyle = '#26261f'; c.lineWidth = 0.1 * U; c.lineCap = 'butt';
    c.beginPath(); c.moveTo(x, topY - 1.15 * U); c.lineTo(x, topY + 0.05 * U); c.moveTo(x - 0.28 * U, topY - 0.8 * U); c.lineTo(x + 0.28 * U, topY - 0.8 * U); c.stroke();
    // pé da catedral: base de pedra larga embaixo das aletas
    c.fillStyle = '#2c2d28'; c.fillRect(x - 4.3 * U, baseY - 0.3 * U, 8.6 * U, GY - baseY + 0.3 * U);
    c.fillStyle = 'rgba(150,155,135,.3)'; c.fillRect(x - 4.3 * U, baseY - 0.3 * U, 8.6 * U, 0.05 * U);
    // aletas
    for (const [off, hh] of [[-3.4, 1.7], [-2.3, 2.3], [-1.15, 3.0], [0, 3.3], [1.15, 3.0], [2.3, 2.3], [3.4, 1.7]]) {
      const ax = x + off * U, w2 = 0.62 * U;
      c.fillStyle = '#34352f'; c.beginPath(); c.moveTo(ax - w2, baseY); c.lineTo(ax, baseY - hh * U); c.lineTo(ax + w2, baseY); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(150,155,135,.45)'; c.lineWidth = 0.035 * U; c.beginPath();
      for (let k = -2; k <= 2; k++) { c.moveTo(ax + k * 0.2 * U, baseY); c.lineTo(ax + k * 0.07 * U, baseY - hh * U * (0.88 - Math.abs(k) * 0.12)); }
      c.stroke();
    }
  }
  // gramado, caminho e sebe
  for (let i = 0; i < 18; i++) { const bx = mod(i * 1.6 * U - dist * U * 0.6, 18 * 1.6 * U) - 2 * U; c.fillStyle = i % 2 ? '#2b3a20' : '#33452a'; c.beginPath(); c.ellipse(bx, GY - 0.05 * U, 0.9 * U, 0.42 * U, 0, 0, TAU); c.fill(); }
  c.fillStyle = lin(c, GY, H, [[0, '#3c4b25'], [1, '#141b0e']]); c.fillRect(0, GY, W, H - GY);
  c.fillStyle = 'rgba(190,170,140,.55)'; c.fillRect(0, GY + (H - GY) * 0.32, W, (H - GY) * 0.1);
  c.fillStyle = 'rgba(0,0,0,.16)'; const per = 3 * U, off = (dist * U) % per; for (let xx = -off; xx < W; xx += per) c.fillRect(xx, GY + (H - GY) * 0.32, 0.05 * U, (H - GY) * 0.1);
  // pássaros
  c.strokeStyle = '#1b1e26'; c.lineWidth = 0.05 * U; for (let i = 0; i < 3; i++) { const bx = mod(i * 5 * U + t * U * 0.7 + 3 * U, W + 6 * U) - 3 * U, by = U * (3.6 + i * 0.9) + Math.sin(t * 2 + i) * 0.1 * U, fl = Math.sin(t * 6 + i) * 0.14 * U; c.beginPath(); c.moveTo(bx - 0.2 * U, by + fl); c.lineTo(bx, by); c.lineTo(bx + 0.2 * U, by + fl); c.stroke(); }
}

// ------------------------------------------------ CASTELO DE LUZES (Cianorte)
function castelo(c, e) {
  const { W, H, GY, U, dist, t } = e, cx = W * 0.5;
  c.fillStyle = lin(c, 0, GY, [[0, '#01030a'], [1, '#0b1431']]); c.fillRect(0, 0, W, GY + 2);
  for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * h(i, 7) * (0.6 + 0.4 * Math.sin(t * 2 + i))})`; c.fillRect(h(i, 8) * W, h(i, 9) * GY * 0.5, 0.05 * U, 0.05 * U); }
  c.fillStyle = rad(c, W * 0.16, U * 1.7, U * 1.6, [[0, 'rgba(250,248,235,.9)'], [0.25, 'rgba(250,248,235,.25)'], [1, 'rgba(250,248,235,0)']]); c.fillRect(0, 0, W * 0.5, U * 4);
  c.fillStyle = '#f4f1e6'; c.beginPath(); c.arc(W * 0.16, U * 1.7, 0.32 * U, 0, TAU); c.fill();
  // fios de luzinhas
  const P = 6 * U, ox = mod(dist * U * 0.55, P);
  for (let k = -1; k * P - ox < W + P; k++) {
    const x0 = k * P - ox, y0 = U * 2.9;
    c.strokeStyle = 'rgba(80,80,90,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + P / 2, y0 + 0.9 * U, x0 + P, y0); c.stroke();
    for (let b = 1; b < 8; b++) { const u = b / 8, bx = x0 + P * u, by = y0 + 2 * 0.9 * U * u * (1 - u) * 1; c.fillStyle = 'rgba(255,214,140,.25)'; c.beginPath(); c.arc(bx, by + 2, 0.2 * U, 0, TAU); c.fill(); c.fillStyle = '#ffe2a8'; c.beginPath(); c.arc(bx, by + 2, 0.06 * U, 0, TAU); c.fill(); }
  }
  // castelo de luzes (azul e dourado)
  const x = cx + (256 - dist) * U * 0.5, baseY = GY - 1.15 * U;
  const towers = [[-3.1, 0.95, 3.4, 1.9], [-1.75, 1.05, 4.4, 2.3], [0, 1.45, 6.1, 3.3], [1.75, 1.05, 4.4, 2.3], [3.1, 0.95, 3.4, 1.9]];
  if (x > -7 * U && x < W + 7 * U) {
    c.fillStyle = rad(c, x, baseY - 3 * U, 6 * U, [[0, 'rgba(255,190,90,.35)'], [1, 'rgba(255,190,90,0)']]); c.fillRect(x - 6 * U, baseY - 9 * U, 12 * U, 12 * U);
    const dots = (x0, y0, w, hh, step, col) => { c.fillStyle = col; for (let yy = y0 + step / 2; yy < y0 + hh; yy += step) for (let xx = x0 + step / 2; xx < x0 + w; xx += step) c.fillRect(xx, yy, 0.07 * U, 0.07 * U); };
    c.fillStyle = '#a8701d'; c.fillRect(x - 3.4 * U, baseY - 2.4 * U, 6.8 * U, 2.4 * U);
    dots(x - 3.4 * U, baseY - 2.4 * U, 6.8 * U, 2.4 * U, 0.2 * U, '#ffd98a');
    for (let k = -8; k <= 8; k++) { c.fillStyle = '#2d63e8'; c.fillRect(x + k * 0.4 * U - 0.14 * U, baseY - 2.4 * U - 0.3 * U, 0.28 * U, 0.3 * U); }
    for (const [off, w, hh, rh] of towers) {
      const tx = x + off * U, tw = w * U, ty = baseY - hh * U;
      c.fillStyle = '#b9791f'; c.fillRect(tx - tw / 2, ty, tw, hh * U);
      dots(tx - tw / 2, ty, tw, hh * U, 0.2 * U, '#ffe3a0');
      c.fillStyle = '#0d1a4a'; c.beginPath(); c.arc(tx, ty + 0.9 * U, 0.22 * U, Math.PI, 0); c.fillRect(tx - 0.22 * U, ty + 0.9 * U, 0.44 * U, 0.6 * U); c.fill();
      c.fillStyle = '#2a5ad8'; c.beginPath(); c.moveTo(tx - tw * 0.62, ty); c.lineTo(tx, ty - rh * U); c.lineTo(tx + tw * 0.62, ty); c.closePath(); c.fill();
      dots(tx - tw * 0.4, ty - rh * U * 0.9, tw * 0.8, rh * U * 0.85, 0.16 * U, 'rgba(190,215,255,.85)');
      c.strokeStyle = 'rgba(230,240,255,.9)'; c.lineWidth = 0.05 * U; c.beginPath(); c.moveTo(tx - tw * 0.62, ty); c.lineTo(tx, ty - rh * U); c.lineTo(tx + tw * 0.62, ty); c.stroke();
    }
    c.fillStyle = '#0b1230'; c.beginPath(); c.moveTo(x - 0.5 * U, baseY); c.lineTo(x - 0.5 * U, baseY - 1.1 * U); c.arc(x, baseY - 1.1 * U, 0.5 * U, Math.PI, 0); c.lineTo(x + 0.5 * U, baseY); c.closePath(); c.fill();
  }
  // arco de coração (vermelho)
  const hx = cx + (272 - dist) * U * 0.62;
  if (hx > -4 * U && hx < W + 4 * U) {
    c.strokeStyle = '#ff2f45'; c.lineWidth = 0.22 * U; c.lineCap = 'round';
    for (const s of [0, 0.3]) { c.beginPath(); c.moveTo(hx, GY - 1.0 * U); c.bezierCurveTo(hx - 2.4 * U + s * U, GY - 1.0 * U, hx - 2.2 * U + s * U, GY - 4.6 * U + s * U, hx, GY - 3.0 * U + s * U); c.bezierCurveTo(hx + 2.2 * U - s * U, GY - 4.6 * U + s * U, hx + 2.4 * U - s * U, GY - 1.0 * U, hx, GY - 1.0 * U); c.stroke(); }
    c.fillStyle = 'rgba(255,60,80,.18)'; c.beginPath(); c.arc(hx, GY - 2.5 * U, 2.8 * U, 0, TAU); c.fill();
  }
  // espelho d'água com fontes roxas e reflexo
  c.fillStyle = lin(c, GY - 1.15 * U, GY, [[0, '#040813'], [1, '#0a1228']]); c.fillRect(0, GY - 1.15 * U, W, 1.15 * U);
  if (x > -7 * U && x < W + 7 * U) for (const [off, w] of [[-3.1, 0.95], [-1.75, 1.05], [0, 1.45], [1.75, 1.05], [3.1, 0.95]]) { c.fillStyle = 'rgba(70,120,255,.22)'; c.fillRect(x + off * U - w * U * 0.4 + Math.sin(t * 2 + off) * 0.05 * U, GY - 1.15 * U, w * U * 0.8, 1.15 * U); }
  for (let i = 0; i < 9; i++) {
    const jx = mod(i * 2.7 * U - dist * U * 0.6, 9 * 2.7 * U) - 2 * U, jh = (1.3 + 0.7 * Math.sin(t * 1.8 + i * 1.3) * 0.5 + h(i, 3) * 0.7) * U;
    const g = c.createLinearGradient(0, GY - 1.1 * U - jh, 0, GY - 1.1 * U); g.addColorStop(0, 'rgba(190,140,255,0)'); g.addColorStop(1, 'rgba(200,150,255,.85)');
    c.strokeStyle = g; c.lineWidth = 0.1 * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(jx, GY - 1.1 * U); c.quadraticCurveTo(jx + 0.05 * U, GY - 1.1 * U - jh, jx + 0.12 * U, GY - 1.1 * U - jh * 0.8); c.stroke();
    c.fillStyle = 'rgba(190,140,255,.35)'; c.beginPath(); c.ellipse(jx, GY - 1.05 * U, 0.4 * U, 0.08 * U, 0, 0, TAU); c.fill();
  }
  // postes de luz
  for (let i = 0; i < 4; i++) {
    const px = mod(i * 5.5 * U - dist * U * 0.85, 4 * 5.5 * U) - 2 * U;
    c.fillStyle = '#9aa0ad'; c.fillRect(px - 0.04 * U, GY - 5.2 * U, 0.08 * U, 4.2 * U);
    c.fillStyle = rad(c, px, GY - 5.3 * U, 2.2 * U, [[0, 'rgba(255,255,255,.95)'], [0.2, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(px - 2.3 * U, GY - 7.5 * U, 4.6 * U, 4.6 * U);
  }
  // chão escuro com brilho verde do gramado
  c.fillStyle = lin(c, GY, H, [[0, '#0d1d12'], [1, '#030604']]); c.fillRect(0, GY, W, H - GY);
  for (let i = 0; i < 6; i++) { const gx = mod(i * 3.3 * U - dist * U, 6 * 3.3 * U) - 2 * U; c.fillStyle = rad(c, gx, GY + (H - GY) * 0.25, 3 * U, [[0, 'rgba(40,200,90,.28)'], [1, 'rgba(40,200,90,0)']]); c.fillRect(gx - 3 * U, GY, 6 * U, (H - GY) * 0.7); }
  c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(0, GY, W, 2);
}

// ------------------------------------------------------------- ODY PARK
function ody(c, e) {
  const { W, H, GY, U, dist, t } = e;
  c.fillStyle = lin(c, 0, GY, [[0, '#2f8be0'], [0.6, '#8fd0ff'], [1, '#e3f5ff']]); c.fillRect(0, 0, W, GY + 2);
  c.fillStyle = rad(c, W * 0.82, U * 1.6, U * 4, [[0, 'rgba(255,252,220,.95)'], [0.25, 'rgba(255,248,200,.35)'], [1, 'rgba(255,248,200,0)']]); c.fillRect(0, 0, W, U * 6);
  clouds(c, e, { y: U * 1, span: U * 4, f: 0.03, n: 6, col: 'rgba(255,255,255,.88)', sc: 1.3, drift: 0.12 });
  // colinas
  c.fillStyle = '#4ea35a'; c.beginPath(); c.moveTo(0, GY - 2.6 * U); for (let x = 0; x <= W; x += 12) c.lineTo(x, GY - 3.2 * U - Math.sin((x + dist * U * 0.1) / (3.2 * U)) * 0.45 * U - Math.sin((x + dist * U * 0.1) / (1.7 * U)) * 0.15 * U); c.lineTo(W, GY); c.lineTo(0, GY); c.closePath(); c.fill();
  // tobogã
  const sx = W * 0.5 + (160 - dist) * U * 0.3;
  if (sx > -6 * U && sx < W + 6 * U) {
    c.strokeStyle = '#e8f6ff'; c.lineWidth = 0.78 * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx + 2.6 * U, GY - 6.6 * U); c.bezierCurveTo(sx - 1.4 * U, GY - 6.2 * U, sx + 2.4 * U, GY - 3.6 * U, sx - 2.4 * U, GY - 2.5 * U); c.stroke();
    c.strokeStyle = '#2a8ff0'; c.lineWidth = 0.56 * U; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.1 * U; c.beginPath(); c.moveTo(sx + 2.6 * U, GY - 6.78 * U); c.bezierCurveTo(sx - 1.4 * U, GY - 6.38 * U, sx + 2.4 * U, GY - 3.78 * U, sx - 2.4 * U, GY - 2.68 * U); c.stroke();
    c.fillStyle = '#c9ced6'; for (const px of [2.6, 0.6, -1.4]) c.fillRect(sx + px * U - 0.06 * U, GY - 5 * U + (2.6 - px) * 0.3 * U, 0.12 * U, 3 * U);
  }
  // guarda-sóis
  for (let i = 0; i < 12; i++) {
    const ux = mod(i * 2.3 * U - dist * U * 0.45, 12 * 2.3 * U) - 2 * U, uy = GY - 2.5 * U;
    c.fillStyle = '#6b5a45'; c.fillRect(ux - 0.03 * U, uy - 0.9 * U, 0.06 * U, 0.9 * U);
    c.fillStyle = i % 2 ? '#f5c518' : '#1f5fbf'; c.beginPath(); c.arc(ux, uy - 0.9 * U, 0.62 * U, Math.PI, 0); c.closePath(); c.fill();
    c.fillStyle = i % 2 ? '#1f5fbf' : '#f5c518'; c.beginPath(); c.arc(ux, uy - 0.9 * U, 0.62 * U, Math.PI * 1.35, Math.PI * 1.65); c.lineTo(ux, uy - 0.9 * U); c.fill();
  }
  // piscina
  c.fillStyle = lin(c, GY - 2.5 * U, GY - 0.8 * U, [[0, '#35c0ff'], [1, '#0a74c8']]); c.fillRect(0, GY - 2.5 * U, W, 1.7 * U);
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 0.05 * U; c.lineCap = 'round';
  for (let i = 0; i < 22; i++) { const wx = mod(i * 1.3 * U - dist * U * 0.7 + t * U * 0.3, W + 2 * U) - U, wy = GY - 2.3 * U + h(i, 2) * 1.4 * U; c.beginPath(); c.moveTo(wx, wy); c.quadraticCurveTo(wx + 0.25 * U, wy - 0.1 * U, wx + 0.5 * U, wy); c.stroke(); }
  for (let i = 0; i < 20; i++) { const rx = mod(i * 1.1 * U - dist * U * 0.9, 20 * 1.1 * U) - U; c.fillStyle = i % 3 ? '#8d8f94' : '#a6a8ad'; c.beginPath(); c.ellipse(rx, GY - 0.8 * U, 0.55 * U, 0.3 * U, 0, 0, TAU); c.fill(); }
  // coqueiros
  for (let i = 0; i < 7; i++) {
    const px = mod(i * 4.3 * U - dist * U * 0.65, 7 * 4.3 * U) - 3 * U, ph = (5.2 + h(i, 4) * 2) * U, lean = (h(i, 5) - 0.5) * 1.2 * U, by = GY - 0.9 * U, ty = by - ph;
    c.strokeStyle = '#7a5a3a'; c.lineWidth = 0.3 * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, by); c.quadraticCurveTo(px + lean, by - ph * 0.5, px + lean * 1.6, ty); c.stroke();
    const tx = px + lean * 1.6;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + h(i, 6), len = (1.9 + 0.4 * Math.sin(k * 2 + i)) * U, ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.45 + len * 0.35 * Math.abs(Math.cos(a));
      c.strokeStyle = k % 2 ? '#1f7a2e' : '#2f9a3e'; c.lineWidth = 0.3 * U; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * len * 0.55, ty - 0.55 * U + Math.sin(a) * len * 0.2, ex, ey + 0.1 * U); c.stroke();
    }
    c.fillStyle = '#6b4a2a'; for (const o of [-0.16, 0.05, 0.2]) { c.beginPath(); c.arc(tx + o * U, ty + 0.2 * U, 0.12 * U, 0, TAU); c.fill(); }
  }
  // deck
  c.fillStyle = lin(c, GY - 0.8 * U, H, [[0, '#dfc08f'], [1, '#a77a4a']]); c.fillRect(0, GY - 0.8 * U, W, H - GY + 0.8 * U);
  c.strokeStyle = 'rgba(120,80,40,.3)'; c.lineWidth = 1; const per = 1.8 * U, off = (dist * U) % per; for (let x = -off; x < W; x += per) { c.beginPath(); c.moveTo(x, GY); c.lineTo(x - 0.5 * U, H); c.stroke(); }
  c.beginPath(); c.moveTo(0, GY + (H - GY) * 0.5); c.lineTo(W, GY + (H - GY) * 0.5); c.stroke();
}

// ---------------------------------------------------------- PARQUE DO JAPÃO
function japao(c, e) {
  const { W, H, GY, U, dist, t } = e;
  c.fillStyle = lin(c, 0, GY, [[0, '#c4ced6'], [1, '#e9ecea']]); c.fillRect(0, 0, W, GY + 2);
  clouds(c, e, { y: U * 0.8, span: U * 3, f: 0.02, n: 5, col: 'rgba(255,255,255,.55)', sc: 1.5, drift: 0.05 });
  // colinas distantes com casinhas
  c.fillStyle = '#9fb28d'; c.beginPath(); c.moveTo(0, GY); for (let x = 0; x <= W; x += 10) c.lineTo(x, GY - 3.9 * U - Math.sin((x + dist * U * 0.08) / (2.8 * U)) * 0.3 * U); c.lineTo(W, GY); c.closePath(); c.fill();
  for (let i = 0; i < 16; i++) { const hx = mod(i * 1.9 * U - dist * U * 0.08, 16 * 1.9 * U) - U; c.fillStyle = i % 3 ? '#e9e4da' : '#c86a4a'; c.fillRect(hx, GY - 4.1 * U, 0.5 * U, 0.3 * U); }
  c.fillStyle = '#8ea777'; c.fillRect(0, GY - 1.35 * U, W, 1.4 * U);
  // pavilhão sobre palafitas
  const px = W * 0.5 + (70 - dist) * U * 0.3;
  if (px > -6 * U && px < W + 6 * U) {
    const by = GY - 2.5 * U;
    c.fillStyle = '#f2f2ee'; c.fillRect(px - 3.6 * U, by - 1.4 * U, 7.2 * U, 1.2 * U);
    c.fillStyle = '#2f3237'; c.beginPath(); c.moveTo(px - 3.1 * U, by - 1.4 * U); c.lineTo(px - 1.6 * U, by - 2.7 * U); c.lineTo(px + 1.6 * U, by - 2.7 * U); c.lineTo(px + 3.1 * U, by - 1.4 * U); c.closePath(); c.fill();
    c.fillStyle = '#3d4046'; c.beginPath(); c.moveTo(px - 4 * U, by - 1.05 * U); c.lineTo(px - 3.2 * U, by - 1.6 * U); c.lineTo(px + 3.2 * U, by - 1.6 * U); c.lineTo(px + 4 * U, by - 1.05 * U); c.closePath(); c.fill();
    c.fillStyle = '#8a6a4a'; c.fillRect(px - 3.9 * U, by - 0.35 * U, 7.8 * U, 0.15 * U);
    c.fillStyle = '#fff'; for (let k = -9; k <= 9; k++) c.fillRect(px + k * 0.4 * U - 0.01 * U, by - 0.35 * U - 0.4 * U, 0.03 * U, 0.4 * U);
    c.fillStyle = '#d8d8d2'; for (const k of [-3.2, -1.6, 0, 1.6, 3.2]) c.fillRect(px + k * U - 0.07 * U, by - 0.2 * U, 0.14 * U, 0.2 * U + 1.2 * U);
  }
  // cipreste e arbustos
  for (let i = 0; i < 12; i++) { const tx = mod(i * 3.1 * U - dist * U * 0.55, 12 * 3.1 * U) - 2 * U; cypress(c, tx, GY - 1.2 * U, (0.9 + h(i, 3) * 0.5) * U, (2.4 + h(i, 4) * 2.2) * U, i % 2 ? '#255a2d' : '#2e6a35'); }
  // lago com duas fontes
  const lx = W * 0.5 + (78 - dist) * U * 0.55;
  c.fillStyle = lin(c, GY - 1.5 * U, GY - 0.1 * U, [[0, '#9fb0b3'], [1, '#6d8286']]);
  c.beginPath(); c.ellipse(lx, GY - 0.9 * U, 5.2 * U, 0.85 * U, 0, 0, TAU); c.fill();
  for (const fx of [-1.5, 1.3]) { const x = lx + fx * U; c.fillStyle = 'rgba(255,255,255,.9)'; for (let k = -4; k <= 4; k++) { c.beginPath(); c.ellipse(x + k * 0.1 * U, GY - 1.3 * U - (0.5 - Math.abs(k) * 0.08) * U * (0.8 + 0.2 * Math.sin(t * 6 + k + fx)), 0.06 * U, 0.3 * U, k * 0.12, 0, TAU); c.fill(); } c.beginPath(); c.ellipse(x, GY - 0.95 * U, 0.55 * U, 0.15 * U, 0, 0, TAU); c.fill(); }
  c.fillStyle = '#5c4a3a'; for (let k = -12; k <= 12; k++) { const rx = lx + k * 0.43 * U, ry = GY - 0.9 * U + Math.sqrt(Math.max(0, 1 - (k * 0.43 / 5.2) ** 2)) * 0.82 * U; c.beginPath(); c.ellipse(rx, ry, 0.28 * U, 0.15 * U, 0, 0, TAU); c.fill(); }
  // lanterna de pedra
  c.fillStyle = '#b4b2aa'; c.fillRect(lx + 4.2 * U, GY - 1.6 * U, 0.12 * U, 0.7 * U); c.fillRect(lx + 4 * U, GY - 1.9 * U, 0.5 * U, 0.3 * U); c.beginPath(); c.moveTo(lx + 3.9 * U, GY - 1.9 * U); c.lineTo(lx + 4.25 * U, GY - 2.2 * U); c.lineTo(lx + 4.6 * U, GY - 1.9 * U); c.fill();
  // buganvília
  const bx = W * 0.5 + (60 - dist) * U * 0.6;
  for (let i = 0; i < 16; i++) { c.fillStyle = i % 3 ? '#d63a8a' : '#f06aa8'; c.beginPath(); c.arc(bx + (h(i, 1) - 0.5) * 1.8 * U, GY - 1.0 * U - h(i, 2) * 0.9 * U, (0.2 + h(i, 3) * 0.22) * U, 0, TAU); c.fill(); }
  // gramado e caminho
  c.fillStyle = lin(c, GY, H, [[0, '#b5b158'], [1, '#6a6a2d']]); c.fillRect(0, GY, W, H - GY);
  c.fillStyle = 'rgba(160,100,80,.75)'; c.beginPath(); c.moveTo(0, GY + (H - GY) * 0.3); c.lineTo(W, GY + (H - GY) * 0.22); c.lineTo(W, GY + (H - GY) * 0.4); c.lineTo(0, GY + (H - GY) * 0.48); c.closePath(); c.fill();
  c.fillStyle = 'rgba(80,70,30,.25)'; for (let i = 0; i < 16; i++) { const tx = mod(i * 1.7 * U - dist * U, W + 2 * U) - U; c.beginPath(); c.ellipse(tx, GY + (H - GY) * (0.6 + h(i, 5) * 0.35), 0.5 * U, 0.1 * U, 0, 0, TAU); c.fill(); }
}

// ---------------------------------------------------------- PARQUE DO INGÁ
function inga(c, e) {
  const { W, H, GY, U, dist, t } = e;
  c.fillStyle = lin(c, 0, GY, [[0, '#8f9bab'], [1, '#d8dde0']]); c.fillRect(0, 0, W, GY + 2);
  clouds(c, e, { y: U * 0.6, span: U * 3.2, f: 0.02, n: 7, col: 'rgba(120,130,146,.6)', sc: 1.5, drift: 0.05 });
  clouds(c, e, { y: U * 3.4, span: U * 2.4, f: 0.03, n: 5, col: 'rgba(240,243,246,.7)', sc: 1.3, drift: 0.08 });
  // mata ao fundo
  for (let i = 0; i < 30; i++) { const tx = mod(i * 1.1 * U - dist * U * 0.1, 30 * 1.1 * U) - 2 * U, r = (0.9 + h(i, 3) * 0.9) * U; c.fillStyle = i % 2 ? '#22402a' : '#2e5a36'; c.beginPath(); c.arc(tx, GY - 4.0 * U - h(i, 4) * 0.5 * U, r, 0, TAU); c.fill(); }
  c.fillStyle = '#22402a'; c.fillRect(0, GY - 4.0 * U, W, 0.9 * U);
  // lago
  c.fillStyle = lin(c, GY - 3.2 * U, GY - 0.7 * U, [[0, '#6b7560'], [1, '#3a4630']]); c.fillRect(0, GY - 3.2 * U, W, 2.5 * U);
  c.strokeStyle = 'rgba(220,230,220,.3)'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { const wx = mod(i * 1.7 * U - dist * U * 0.4 + t * U * 0.2, W + 2 * U) - U, wy = GY - 3.1 * U + h(i, 2) * 2.2 * U; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + 0.4 * U, wy); c.stroke(); }
  // barquinhos de piratas
  const boat = (bx, by, s) => {
    c.fillStyle = '#2a1a14'; c.beginPath(); c.moveTo(bx - 0.9 * s, by); c.lineTo(bx + 0.9 * s, by); c.lineTo(bx + 0.6 * s, by + 0.4 * s); c.lineTo(bx - 0.6 * s, by + 0.4 * s); c.closePath(); c.fill();
    c.fillStyle = '#e9e6dc'; for (const o of [-0.45, 0.35]) { c.beginPath(); c.moveTo(bx + o * s, by - 1.3 * s); c.lineTo(bx + o * s + 0.5 * s, by - 0.3 * s); c.lineTo(bx + o * s - 0.1 * s, by - 0.1 * s); c.closePath(); c.fill(); c.fillStyle = '#1a1a1a'; c.fillRect(bx + o * s - 0.04 * s, by - 1.5 * s, 0.06 * s, 1.5 * s); c.fillStyle = '#e9e6dc'; }
    c.fillStyle = '#ff9a2a'; c.fillRect(bx - 0.3 * s, by - 0.15 * s, 0.14 * s, 0.14 * s); c.fillRect(bx + 0.1 * s, by - 0.15 * s, 0.14 * s, 0.14 * s);
  };
  for (let i = 0; i < 5; i++) { const bx = mod(i * 3.6 * U + Math.sin(t * 0.3 + i) * 0.3 * U - dist * U * (0.18 + i * 0.03) + t * U * 0.1, W + 4 * U) - 2 * U; boat(bx, GY - 2.7 * U + (i % 3) * 0.55 * U, U * (0.5 + (i % 3) * 0.18)); }
  // pedalinhos de cisne
  for (let i = 0; i < 3; i++) { const sx = mod(i * 2.6 * U - dist * U * 0.3 + 1.6 * U, 3 * 2.6 * U + 2 * U) - U, sy = GY - 1.0 * U; c.fillStyle = '#f4f6f6'; c.beginPath(); c.ellipse(sx, sy, 0.75 * U, 0.34 * U, 0, 0, TAU); c.fill(); c.strokeStyle = '#f4f6f6'; c.lineWidth = 0.2 * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx + 0.45 * U, sy - 0.1 * U); c.quadraticCurveTo(sx + 0.9 * U, sy - 0.2 * U, sx + 0.7 * U, sy - 0.85 * U); c.stroke(); c.fillStyle = '#f08a2a'; c.fillRect(sx + 0.7 * U, sy - 0.88 * U, 0.26 * U, 0.08 * U); }
  // margem de areia com a capivara
  c.fillStyle = lin(c, GY - 0.5 * U, H, [[0, '#b99363'], [1, '#6a4d30']]); c.fillRect(0, GY - 0.5 * U, W, H - GY + 0.5 * U);
  for (let i = 0; i < 18; i++) { const tx = mod(i * 1.4 * U - dist * U * 0.8, 18 * 1.4 * U) - U; c.fillStyle = i % 2 ? '#3d6a3a' : '#4d7d44'; c.beginPath(); c.ellipse(tx, GY - 0.5 * U, 0.55 * U, 0.3 * U, 0, 0, TAU); c.fill(); }
  const cx = W * 0.5 + (122 - dist) * U * 0.8;
  if (cx > -2 * U && cx < W + 2 * U) {
    c.fillStyle = '#8a6a4a'; c.beginPath(); c.ellipse(cx, GY - 0.05 * U, 0.85 * U, 0.42 * U, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(cx - 0.8 * U, GY + 0.02 * U, 0.34 * U, 0.28 * U, 0, 0, TAU); c.fill();
    c.fillStyle = '#6a4d33'; c.beginPath(); c.ellipse(cx - 1.02 * U, GY + 0.08 * U, 0.14 * U, 0.12 * U, 0, 0, TAU); c.fill(); c.fillRect(cx - 0.82 * U, GY - 0.3 * U, 0.1 * U, 0.12 * U);
    c.fillStyle = '#20150e'; c.beginPath(); c.arc(cx - 0.72 * U, GY - 0.02 * U, 0.035 * U, 0, TAU); c.fill();
  }
  c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 14; i++) { const tx = mod(i * 1.9 * U - dist * U, W + 2 * U) - U; c.beginPath(); c.ellipse(tx, GY + (H - GY) * (0.45 + h(i, 6) * 0.45), 0.55 * U, 0.09 * U, 0, 0, TAU); c.fill(); }
}

const SCENES = { catedral, castelo, ody, japao, inga };
export const SCENE_RAIN = { rua: 1, catedral: 0, castelo: 0, ody: 0, japao: 0, inga: 0 };
export const hasScene = (id) => id in SCENES;
export const drawScene = (id, c, env) => SCENES[id](c, env);
