// Matemática de enquadramento: imagem do café <-> tela.
// Todas as coordenadas "img" são em pixels da imagem original (1672x941),
// medidas diretamente na foto (assentos, chão, tampo da mesa).
export const IMG = { w: 1672, h: 941 };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const smooth = (t) => t * t * (3 - 2 * t);

export const CAFE = {
  seats: [{ x: 1148, y: 802 }, { x: 1323, y: 800 }], // centro do assento de cada cadeira
  floorY: 905,        // onde os pés das cadeiras tocam o chão
  seatedH: 295,       // altura de uma pessoa sentada (mesa=75cm=~170px -> 1px~0,44cm -> 130cm~295px)
  seatedScale: 0.58, // encolhe o casal sentado (1 = tamanho original)
  hipAboveSeat: 12,   // px da imagem: quadril um pouco acima do centro do assento
  yaw: [1.0, -1.0],   // 3/4 virados um para o outro (as cadeiras se olham de frente)
  home: [{ x: 1186, y: 912 }, { x: 1280, y: 912 }], // onde os aventureiros "voltam" no final
  // tampo + pé da mesa, redesenhados NA FRENTE dos personagens (oclusão)
  tableClip: 'polygon(1140px 726px,1330px 726px,1330px 750px,1244px 750px,1246px 910px,1210px 910px,1224px 750px,1140px 750px)',
};

// mesma regra do CSS (style.css: @media min-aspect-ratio 4/3 e min-width 900px)
export const isWide = (vw, vh) => vw >= 900 && vw / vh >= 4 / 3;

export function computeFrame(vw, vh, cam) {
  const portrait = vw / vh < 0.95;
  const base = portrait ? vw / (0.52 * IMG.w) : Math.max(vw / IMG.w, vh / IMG.h);
  const s = base * cam.zoom;
  const W = IMG.w * s, H = IMG.h * s;
  // tela larga (PC): o cartão fica à esquerda, então o foco da câmera vai para a direita
  const anchor = isWide(vw, vh) ? 0.72 : 0.5;
  const tx = W <= vw ? (vw - W) / 2 : clamp(vw * anchor - cam.fx * W, vw - W, 0);
  const ty = H <= vh ? vh - H : clamp(vh / 2 - cam.fy * H, vh - H, 0);
  return { s, tx, ty, W, H, portrait };
}
export const imgToScreen = (F, x, y) => ({ x: F.tx + x * F.s, y: F.ty + y * F.s });
