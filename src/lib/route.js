import { clamp } from './frame.js';

const pickEven = (ws, m) => {
  const n = ws.length;
  if (m >= n) return ws.slice();
  if (m <= 1) return [ws[Math.floor((n - 1) / 2)]];
  return Array.from({ length: m }, (_, j) => ws[Math.round((j * (n - 1)) / (m - 1))]);
};

// Constrói a trajetória de um personagem como uma lista de segmentos com tempo.
// Posição (x,y em px de tela, y = pés), orientação e evento são decididos AQUI;
// a pose do corpo (animação do GLB) é só consequência do tipo do segmento.
export function buildRoute(o) {
  const { role, H, vw, script = {}, target = 10, delay = 0, perch, home, reduced } = o;
  let lines = o.lines.filter((l) => l.words.length);
  const speedK = role === 'him' ? 1.55 : 1.7; // velocidade de corrida (alturas do boneco por segundo)
  if (!lines.length) return { segs: [{ type: 'end', x0: vw / 2, y0: 200, dur: Infinity, t0: 0, t1: Infinity, h0: H, h1: H }], total: 0, settle: 0 };
  if (script.split) {
    const n = lines.length;
    lines = role === 'him' ? lines.slice(0, Math.ceil(n / 2)) : lines.slice(Math.floor(n / 2));
  }
  const offX = role === 'him' ? -H * 1.2 : vw + H * 1.2;
  const par = role === 'her' ? 1 : 0;

  const attempt = (dens) => {
    const segs = []; let t = 0, cur = null;
    const add = (s) => { s.t0 = t; if (Number.isFinite(s.dur)) t += s.dur; s.t1 = Number.isFinite(s.dur) ? t : Infinity; segs.push(s); return s; };
    const base = { h0: H, h1: H };
    if (reduced) {
      const w = lines[0].words[0];
      add({ ...base, type: 'end', x0: w.x0 + 6, y0: lines[0].y, x1: w.x0 + 6, y1: lines[0].y, dur: Infinity });
      return { segs, total: 0, settle: 0 };
    }
    if (delay > 0) add({ ...base, type: 'hidden', x0: offX, y0: lines[0].y, x1: offX, y1: lines[0].y, dur: delay });
    const meetIdx = script.meet ? Math.min(lines.length - 1, Math.floor(lines.length / 2)) : -1;
    const edge = H * 0.45; // não deixa o boneco sair pela borda da tela nas pontas das linhas
    const moveTo = (x, y, d, el) => {
      x = clamp(x, edge, vw - edge);
      if (!cur) {
        add({ ...base, type: 'run', x0: offX, y0: y, x1: x, y1: y, dir: d, dur: Math.max(0.3, Math.abs(x - offX) / (H * speedK)) });
      } else if (Math.abs(y - cur.y) < 2 && Math.abs(x - cur.x) < H * 1.1) {
        // espaço pequeno entre palavras na mesma linha: só continua correndo, sem pular
        if (Math.abs(x - cur.x) >= 1) add({ ...base, type: 'run', x0: cur.x, y0: cur.y, x1: x, y1: y, dir: Math.sign(x - cur.x), dur: Math.abs(x - cur.x) / (H * speedK), el });
      } else {
        const dx = x - cur.x, dy = y - cur.y, dist = Math.hypot(dx, dy);
        add({ ...base, type: 'jump', x0: cur.x, y0: cur.y, x1: x, y1: y, dir: Math.abs(dx) > 3 ? Math.sign(dx) : d,
          arc: clamp(0.12 * dist + 0.2 * H, 0.3 * H, 0.6 * H), dur: clamp(0.5 + dist / (H * 5), 0.55, 1.1), el });
      }
      cur = { x, y };
    };
    const runTo = (x, el) => {
      x = clamp(x, edge, vw - edge);
      if (Math.abs(x - cur.x) < 6) return;
      add({ ...base, type: 'run', x0: cur.x, y0: cur.y, x1: x, y1: cur.y, dir: Math.sign(x - cur.x), dur: Math.abs(x - cur.x) / (H * speedK), el });
      cur = { x, y: cur.y };
    };
    lines.forEach((ln, li) => {
      const d = (li + par) % 2 === 0 ? 1 : -1; // serpentina: eles sempre correm em sentidos opostos
      const ws = ln.words.slice().sort((a, b) => a.x0 - b.x0);
      const L = ws[0].x0, R = ws[ws.length - 1].x1, y = ln.y;
      if (li === meetIdx) {
        const gap = H * 0.5, stop = (L + R) / 2 - d * gap;
        moveTo(d > 0 ? L + 4 : R - 4, y, d, ws[d > 0 ? 0 : ws.length - 1].el);
        runTo(stop);
        add({ ...base, type: 'sync', id: 'meet', x0: stop, y0: y, x1: stop, y1: y, dir: d, dur: 0.9 });
        runTo(d > 0 ? R - 4 : L + 4);
      } else {
        let picks = pickEven(ws, Math.min(dens, ws.length));
        if (d < 0) picks = picks.reverse();
        picks.forEach((p) => {
          const ed = Math.min(5, (p.x1 - p.x0) * 0.2);
          moveTo(d > 0 ? p.x0 + ed : p.x1 - ed, y, d, p.el);
          runTo(d > 0 ? p.x1 - ed : p.x0 + ed);
        });
      }
    });
    // Tropeço roteirizado: na aterrissagem de um salto sobre texto do parágrafo.
    if (script.stumble && script.stumble.who === role) {
      const idxs = segs.map((s, i) => (s.type === 'jump' && s.el ? i : -1)).filter((i) => i >= 0);
      if (idxs.length) {
        const at = idxs[Math.min(idxs.length - 1, Math.floor(idxs.length * 0.5))];
        const j = segs[at];
        const mk = (type, dur) => ({ ...base, type, x0: j.x1, y0: j.y1, x1: j.x1, y1: j.y1, dir: j.dir, dur });
        segs.splice(at + 1, 0, mk('fall', 1.5), mk('recover', 1.0));
        t = 0; segs.forEach((s) => { s.t0 = t; if (Number.isFinite(s.dur)) { t += s.dur; s.t1 = t; } });
      }
    }
    const leap = (to, h1, extra) => {
      const dist = Math.hypot(to.x - cur.x, to.y - cur.y);
      add({ type: 'jump', x0: cur.x, y0: cur.y, x1: to.x, y1: to.y, dir: Math.sign(to.x - cur.x) || 1, h0: H, h1,
        arc: clamp(0.2 * dist + 0.6 * H, 1.2 * H, 2.6 * H), dur: clamp(0.7 + dist / (H * 8), 0.9, 1.6), ...extra });
      cur = { x: to.x, y: to.y };
    };
    const last = segs[segs.length - 1];
    cur = { x: last.x1 ?? last.x0, y: last.y1 ?? last.y0 };
    let face = script.endFace || 'reader', anim = 'idle', hEnd = H;
    if (script.home && home) {
      const p = role === 'him' ? home.him : home.her;
      hEnd = home.h; leap(p, hEnd);
      add({ type: 'sync', id: 'home', x0: p.x, y0: p.y, x1: p.x, y1: p.y, dir: 1, dur: 0.8, h0: hEnd, h1: hEnd });
      face = role === 'him' ? 'partner' : 'reader'; anim = role === 'her' ? 'kiss' : 'idle';
    } else if (script.perch && perch) {
      leap(role === 'him' ? perch.him : perch.her, H);
    }
    add({ type: 'end', x0: cur.x, y0: cur.y, x1: cur.x, y1: cur.y, dur: Infinity, h0: hEnd, h1: hEnd, face, anim, perch: !!script.perch });
    const entry = segs.find((s) => s.type === 'run');
    return { segs, total: t, settle: entry ? entry.t1 : 0 };
  };

  let best;
  // tenta pular palavra a palavra (saltos curtos) antes de espaçar
  for (const dens of [99, 8, 5]) { best = attempt(dens); if (best.total <= target) break; }
  return best;
}
