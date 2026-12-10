import React, { useCallback, useMemo, useRef, useState } from 'react';
import { T } from './segredos';

// ---------- céu: nuvens suaves + feixe de luz ("Deus sempre presente") ----------
export const BEAM_CHAPTERS = [3, 7, 9, 12]; // reencontro, beijo, aliança e final
export function Sky({ ch }) {
  return (
    <div className="sky" aria-hidden="true">
      <i className="cloud c1" /><i className="cloud c2" /><i className="cloud c3" /><i className="cloud c4" />
      {BEAM_CHAPTERS.includes(ch) && <i className="beam" key={ch} />}
    </div>
  );
}

// ---------- quebra-cabeça de 9 peças ----------
// as 9 palavras do quebra-cabeça e a tinta UV vêm do Google depois da senha (segredos.js)

export function usePuzzle(say) {
  const [got, setGot] = useState([]); // só na memória: sair ou recarregar o site zera as peças
  const take = useCallback((i) => {
    setGot((g) => {
      if (g.includes(i)) return g;
      const n = [...g, i];
      const w = T.frag[n.length - 1]; // a frase sai sempre na ordem: 1ª peça achada = 1ª palavra, não importa qual peça foi
      const msg = n.length === 9 ? `🧩 9/9 — "${w}". Você completou! Toque no 🧩 aqui embaixo ✨`
        : n.length === 1 ? `🧩 Você achou uma peça: "${w}". Tem mais 8 escondidas pela nossa história…`
        : `🧩 ${n.length}/9 — "${w}"`;
      setTimeout(() => say(msg, 5200), 0);
      return n;
    });
  }, [say]);
  return { got, take, done: got.length >= 9 };
}

const PieceIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d="M9 3a2 2 0 0 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 0 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 0 0-4 0v1H5a1 1 0 0 1-1-1v-4h1a2 2 0 0 0 0-4H4V5a1 1 0 0 1 1-1h4V3z" />
  </svg>
);

// peça escondida: some depois de coletada. `className` define o canto/visibilidade.
export function Piece({ i, P, className = '' }) {
  if (P.got.includes(i)) return null;
  return (
    <button className={`piece ${className}`} onClick={(e) => { e.stopPropagation(); P.take(i); }} aria-label="Peça de quebra-cabeça escondida">
      <PieceIcon />
    </button>
  );
}

// em que capítulo cada peça está (índice da peça -> capítulo); usado nas dicas do contador
export const PIECE_CH = [0, 2, 3, 1, 5, 6, 7, 8, 11];
export function PuzzleCount({ P, onOpen, say }) {
  return (
    <button className={`pz-count ${P.done ? 'done' : ''}`} aria-label={`Quebra-cabeça: ${P.got.length} de 9 peças`}
      onClick={() => (P.done ? onOpen() : say(`Faltam ${9 - P.got.length} peças. Procure nos capítulos ${[...new Set(PIECE_CH.filter((_, i) => !P.got.includes(i)))].sort((a, b) => a - b).map((c) => (c ? String(c).padStart(2, '0') : 'prólogo')).join(', ')} ✦`, 5200))}>
      <PieceIcon /> {P.got.length}/9
    </button>
  );
}

// ---------- lanterna UV ----------
const Heart = () => (
  <svg viewBox="0 0 100 90" className="uv-heart" aria-hidden="true">
    <path d="M50 86 C20 64 4 48 4 28 4 14 15 4 28 4 38 4 46 10 50 18 54 10 62 4 72 4 85 4 96 14 96 28 96 48 80 64 50 86Z" />
  </svg>
);
export function UVLight({ onClose, onChat }) {
  const ref = useRef(null), last = useRef(null), dist = useRef(0);
  const [all, setAll] = useState(false);
  const move = (e) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    el.style.setProperty('--mx', `${x}px`); el.style.setProperty('--my', `${y}px`);
    if (last.current) { dist.current += Math.hypot(x - last.current.x, y - last.current.y); if (dist.current > 3200) setAll(true); }
    last.current = { x, y };
  };
  const Ink = () => (<><Heart />{T.uv.nome && <p className="uv-name">{T.uv.nome}</p>}<p className="uv-phrase">{T.uv.frase}</p>{T.uv.extra && <p className="uv-extra">{T.uv.extra}</p>}<p className="uv-love">{T.uv.amor}</p></>);
  return (
    <div className={`uv ${all ? 'all' : ''}`} ref={ref} onPointerMove={move} onPointerDown={move} role="dialog" aria-label="Lanterna UV">
      <p className="uv-hint">{all ? '' : <>isso te lembra alguma coisa?<br />Arraste o dedo pela tela: a lanterna UV revela o que está escondido 🔦</>}</p>
      <div className="uv-ink masked"><Ink /></div>
      {all && <div className="uv-ink full"><Ink /></div>}
      <i className="uv-glow" />
      <div className="uv-actions">
        {all && onChat && <button onClick={onChat}>💬 do nosso chat</button>}
        <button onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}

// ---------- corações flutuando no final ----------
export function Hearts() {
  const hs = useMemo(() => Array.from({ length: 12 }, () => ({
    '--x': `${4 + Math.random() * 92}%`, '--s': `${10 + Math.random() * 16}px`, '--t': `${7 + Math.random() * 6}s`,
    '--d': `${Math.random() * 7}s`, '--sw': `${(Math.random() - 0.5) * 60}px`,
  })), []);
  return <div className="hearts" aria-hidden="true">{hs.map((s, i) => <i key={i} style={s}>♥</i>)}</div>;
}

// título que surge letra a letra
// ---------- tela de senha (afasta curiosos; não é segurança forte) ----------
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s/.\-]/g, '');
const GATE_KEY = 'nfc-entrou';
export const gateOpen = (senhas) => { if (!senhas?.length) return true; try { return localStorage.getItem(GATE_KEY) === '1'; } catch { return false; } };
// checar (opcional): confere a senha no script do Google; devolve true, 'senha', 'bloqueado' ou 'rede'
export function Gate({ senhas, checar, dica, onOpen }) {
  const [v, setV] = useState(''), [erro, setErro] = useState(0), [aviso, setAviso] = useState(''), [busy, setBusy] = useState(false);
  const tentar = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (checar) {
      setBusy(true); const r = await checar(v); setBusy(false);
      if (r === true) return onOpen();
      if (r !== 'senha') return setAviso(r === 'bloqueado' ? 'Muitas tentativas erradas... espera um pouquinho e tenta de novo ♡' : 'Sem conexão agora... tenta de novo daqui a pouco');
    } else if (senhas.some((s) => norm(s) === norm(v))) { try { localStorage.setItem(GATE_KEY, '1'); } catch { /* ok */ } return onOpen(); }
    setAviso(''); setErro((n) => n + 1); setV('');
  };
  return (
    <form className="gate" onSubmit={tentar}>
      <span className="gate-heart" aria-hidden="true">♥</span>
      <h1>Só pra nós dois.</h1>
      <p>Qual é a nossa senha?</p>
      <input key={erro} className={erro ? 'shake' : ''} value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false"
        placeholder="você sabe" aria-label="Senha" autoFocus />
      <button type="submit" disabled={!v.trim() || busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      <small className={erro || aviso ? 'on' : ''}>{aviso || (erro ? (erro > 1 && dica ? dica : 'oxi Muié, tá ficando doida?') : ' ')}</small>
    </form>
  );
}

export function Reveal({ text, delay = 0.25, step = 0.035 }) {
  let k = 0;
  return text.split('\n').map((ln, li) => (
    <React.Fragment key={li}>
      {li > 0 && <br />}
      {ln.split(' ').map((w, wi) => (
        <React.Fragment key={wi}>
          {wi > 0 && ' '}
          <span className="rw">{[...w].map((ch, ci) => <span className="rl" key={ci} style={{ animationDelay: `${delay + step * k++}s` }}>{ch}</span>)}</span>
        </React.Fragment>
      ))}
    </React.Fragment>
  ));
}
