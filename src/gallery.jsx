import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

// bloqueio simples (só para leigos): sem menu de "salvar imagem", sem arrastar
export const noSave = { onContextMenu: (e) => e.preventDefault(), onDragStart: (e) => e.preventDefault() };

// Foto ampliada dentro do site: setas, deslizar o dedo, teclado (← → Esc)
export function Lightbox({ list, want, onErro, start = 0, onClose }) {
  const [i, setI] = useState(start);
  const sx = useRef(null);
  const n = list.length, p = list[i];
  const go = (d) => setI((k) => (k + d + n) % n);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [n, onClose]); // eslint-disable-line
  useEffect(() => { [list[(i + 1) % n], list[(i - 1 + n) % n]].forEach((q) => { if (q?.src) new Image().src = q.src; }); }, [i, list, n]);
  useEffect(() => { want?.([i, (i + 1) % n, (i - 1 + n) % n]); }, [i, n, want]);
  if (!p) return null;
  return (
    <div className="lightbox" role="dialog" aria-label="Foto ampliada" {...noSave}
      onPointerDown={(e) => { sx.current = e.clientX; }}
      onPointerUp={(e) => { if (sx.current == null) return; const dx = e.clientX - sx.current; sx.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      {p.src ? <img key={p.src} src={p.src} alt={p.caption} draggable="false" onError={() => p.direto && onErro?.(p.id)} /> : <p className="lb-cap">{p.erro ? 'Não consegui abrir esta foto' : 'Carregando…'}</p>}
      <p className="lb-cap">{p.caption}{n > 1 && ` · ${i + 1}/${n}`}</p>
      {n > 1 && <button className="lb-nav l" onClick={() => go(-1)} aria-label="Foto anterior"><ChevronLeft size={26} /></button>}
      {n > 1 && <button className="lb-nav r" onClick={() => go(1)} aria-label="Próxima foto"><ChevronRight size={26} /></button>}
      <button className="lb-close" onClick={onClose} aria-label="Fechar foto"><X size={22} /></button>
    </div>
  );
}

// Mural com todas as fotos (miniaturas carregam só quando aparecem na tela)
export function Mural({ list, want, onErro, onPick, onClose }) {
  const grid = useRef(null);
  useEffect(() => { // fotos do Drive: pede só as miniaturas que aparecem na tela
    if (!want || !grid.current) return;
    const io = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).map((e) => +e.target.dataset.k); if (v.length) want(v); }, { rootMargin: '300px' });
    grid.current.querySelectorAll('[data-k]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [want, list.length]);
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="mural" role="dialog" aria-label="Mural de fotos" {...noSave}>
      <header><h2>Nossa coleção de memórias</h2><button className="lb-close" onClick={onClose} aria-label="Fechar mural"><X size={22} /></button></header>
      {list.length ? (
        <div className="mural-grid" ref={grid}>
          {list.map((p, k) => (
            <button key={p.id || p.src} data-k={k} className="mural-item" style={{ '--r': `${((k * 37) % 7) - 3}deg` }} onClick={() => onPick(k)} aria-label={`Abrir ${p.caption}`}>
              {p.src ? <img src={p.mini || p.src} onError={() => p.direto && onErro?.(p.id)} alt="" loading="lazy" decoding="async" draggable="false" /> : <i className="mural-wait" />}
              <span>{p.caption}</span>
            </button>
          ))}
        </div>
      ) : <p className="mural-empty">Ainda não tem fotos aqui. Use “Adicionar foto” na galeria ♡</p>}
    </div>
  );
}
