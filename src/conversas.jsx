import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Lock } from 'lucide-react';
import { pedir } from './nuvem';

// "Nossas conversas": o arquivo vem do Google CIFRADO (AES-256-GCM) e só é aberto aqui, no aparelho, com a senha das conversas.
// O texto aberto fica só na memória enquanto esta tela está aberta: nada é salvo no aparelho.
let cifrado = null; // o arquivo cifrado pode ficar na memória entre aberturas (sem a senha é ilegível)
const u8 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
// senha "do jeito que a gente fala": sem maiúsculas, sem acentos e sem espaços sobrando (igual ao cifrar-conversas.mjs)
export const normalizar = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
// o celular costuma pôr espaço no fim (sugestão de palavra) e letra maiúscula no começo: tenta essas variações também
const variantes = (s, c) => (c.norm ? [normalizar(s)] : [...new Set([s, s.trim(), s.trim().replace(/\s+/g, ' '), s.trim().replace(/^./, (x) => x.toLowerCase()), s.trim().toLowerCase()])]);
// descompacta: usa o do navegador e, se ele não tiver (iPhone com sistema antigo), um pequeno descompactador que só baixa nessa hora
async function abrirGzip(buf) {
  if (typeof DecompressionStream !== 'undefined') return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const { gunzipSync, strFromU8 } = await import('fflate');
  return strFromU8(gunzipSync(new Uint8Array(buf)));
}
async function decifrar(c, senha) {
  if (!c || c.v !== 1 || !(c.it >= 100000)) throw new Error('formato');
  if (!globalThis.crypto?.subtle) throw new Error(location.protocol === 'https:' ? 'navegador' : 'https');
  for (const s of variantes(senha, c)) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(s.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: u8(c.salt), iterations: c.it }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let gz; try { gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(c.iv) }, k, u8(c.ct)); } catch { continue; } // senha errada: tenta a próxima variação
    return JSON.parse(await abrirGzip(gz));
  }
  throw new Error('senha');
}

// ---------- utilitários (horários guardados "como no Brasil": ler sempre com getUTC*) ----------
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const d0 = (t) => new Date(t * 60000);
const pad = (n) => String(n).padStart(2, '0');
const hora = (t) => { const d = d0(t); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
const diaKey = (t) => Math.floor(t / 1440);
const mesKey = (t) => { const d = d0(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1); };
const fmtDia = (t) => { const d = d0(t); return SEM[d.getUTCDay()] + ', ' + d.getUTCDate() + ' de ' + MES[d.getUTCMonth()] + ' de ' + d.getUTCFullYear(); };
const fmtCurto = (t) => { const d = d0(t); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (s) => esc(s).replace(/(https?:\/\/[^\s<"']+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const durTxt = (s) => (s >= 3600 ? Math.floor(s / 3600) + 'h' : '') + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
const MIDIA = { p: '📷 foto', v: '🎬 vídeo', a: '🎤 áudio', s: '✨ figurinha', d: '📄 arquivo' };
const midia = (k) => '<span class="muted">' + (MIDIA[k] || '📎 mídia') + '</span>';

// cada mês vira uma página; meses muito cheios viram várias, quebrando na virada do dia
function paginar(msgs) {
  const meses = [];
  msgs.forEach((m, i) => {
    const k = mesKey(m.t), last = meses[meses.length - 1];
    const n = last ? last.i1 - last.i0 : 0, novoDia = last && diaKey(msgs[last.i1].t) !== diaKey(m.t);
    if (!last || last.k !== k || (n >= 1200 && novoDia) || n >= 2500) meses.push({ k, i0: i, i1: i });
    else last.i1 = i;
  });
  return meses;
}
function rotulo(msgs, M) {
  const a = d0(msgs[M.i0].t), b = d0(msgs[M.i1].t), mes = MES[a.getUTCMonth()] + ' de ' + a.getUTCFullYear();
  const inteiro = (M.i0 === 0 || mesKey(msgs[M.i0 - 1].t) !== M.k) && (M.i1 === msgs.length - 1 || mesKey(msgs[M.i1 + 1].t) !== M.k);
  return inteiro ? mes : (a.getUTCDate() === b.getUTCDate() ? a.getUTCDate() : a.getUTCDate() + '–' + b.getUTCDate()) + ' ' + mes;
}
function textoWA(x) {
  if (x === '<Mídia oculta>') return '<span class="muted">📎 mídia que não veio na exportação</span>';
  if (/^(Mensagem apagada|Esta mensagem foi apagada|Você apagou esta mensagem)\.?$/.test(x)) return '<span class="muted">🚫 ' + esc(x) + '</span>';
  if (x === 'null') return '<span class="muted">(mensagem de visualização única)</span>';
  return link(x);
}
function bolha(app, m, i, prev) {
  if (m.s === 2) return '<div class="sys" data-i="' + i + '">' + esc(m.x || '') + '</div>';
  const out = m.s === 1, gap = !prev || prev.s !== m.s || diaKey(prev.t) !== diaKey(m.t) || m.t - prev.t > 30;
  const partes = [];
  if (app === 'wa') {
    if (m.f) partes.push(midia(m.f));
    if (m.x != null) partes.push(textoWA(m.x));
  } else {
    if (m.m) partes.push(m.m.map(midia).join(' '));
    if (m.sh) {
      const [l, t, o] = m.sh, ok = /^https?:\/\//.test(l || '');
      partes.push('<' + (ok ? 'a href="' + esc(l) + '" target="_blank" rel="noopener noreferrer"' : 'span') + ' class="share">' + (o ? '<span class="dono">@' + esc(o) + '</span>' : '') +
        '<span class="txt">' + esc(t || 'Publicação compartilhada') + '</span>' + (ok ? '<span class="ver">Ver no Instagram ↗</span></a>' : '</span>'));
    }
    if (m.c != null && m.c > 0) partes.push('📞 ' + durTxt(m.c));
    if (m.x) partes.push(link(m.x));
  }
  let h = '<div class="row' + (out ? ' out' : '') + (gap ? ' gap' : '') + '" data-i="' + i + '"><div class="b">' + partes.join('\n') +
    (m.e ? '<span class="ed">editada</span>' : '') + '<span class="hora">' + hora(m.t) + '</span></div></div>';
  if (m.r) h += '<div class="reac' + (out ? ' out' : '') + '"><span>' + m.r.map((r) => esc(r[0])).join('') + '</span></div>';
  return h;
}

// ---------- tela da senha ----------
function Cadeado({ onAbrir, onClose }) {
  const [v, setV] = useState(''), [aviso, setAviso] = useState(''), [busy, setBusy] = useState(false), [espera, setEspera] = useState(0);
  const erros = useRef(0);
  useEffect(() => { if (!espera) return undefined; const t = setTimeout(() => setEspera((s) => s - 1), 1000); return () => clearTimeout(t); }, [espera]);
  const tentar = async (e) => {
    e.preventDefault();
    if (busy || espera || !v) return;
    setBusy(true); setAviso('');
    try {
      if (!cifrado) {
        const r = await pedir('conversas');
        if (!r.ok) { setAviso(r.erro === 'sem-conversas' ? 'As conversas ainda não foram colocadas no Drive.' : r.erro === 'sessao' ? 'Entre no site de novo.' : 'Não consegui buscar as conversas agora.'); setBusy(false); return; }
        cifrado = r.cifrado;
      }
    } catch { setAviso('Sem conexão agora… tenta de novo daqui a pouco.'); setBusy(false); return; }
    try { const d = await decifrar(cifrado, v); setV(''); onAbrir(d); return; }
    catch (err) {
      if (err?.message === 'navegador' || err?.message === 'https') { setAviso(err.message === 'https' ? 'Abra o site pelo endereço que começa com https:// para ver as conversas.' : 'Esse aparelho não consegue abrir as conversas. Atualize o sistema do celular.'); setBusy(false); return; }
      if (err?.message !== 'senha') { console.warn('[conversas]', err); setAviso('O arquivo das conversas veio com defeito. Me avise.'); setBusy(false); return; }
      erros.current++; setV('');
      if (erros.current >= 5) { erros.current = 0; setEspera(30); setAviso('Muitas tentativas. Espera um pouquinho.'); }
      else setAviso('Senha errada.');
    }
    setBusy(false);
  };
  return (
    <form className="cv-lock" onSubmit={tentar}>
      <button type="button" className="cv-x" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
      <Lock size={30} />
      <h2>Nossas conversas</h2>
      <p>Tudo o que a gente já se escreveu. Fica trancado com uma senha só nossa.</p>
      <input type="password" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck="false"
        placeholder="senha das conversas" aria-label="Senha das conversas" autoFocus disabled={busy || !!espera} />
      <button type="submit" disabled={!v || busy || !!espera}>{busy ? 'Abrindo…' : espera ? `Espera ${espera}s` : 'Abrir'}</button>
      <small role="status">{aviso || ' '}</small>
    </form>
  );
}

// ---------- leitor (WhatsApp e Instagram) ----------
function Leitor({ D, onClose }) {
  const APPS = useMemo(() => ({
    wa: { nome: 'Beatriz', msgs: D.wa || [], meses: paginar(D.wa || []) },
    ig: { nome: 'Beatriz💕', msgs: D.ig || [], meses: paginar(D.ig || []) },
  }), [D]);
  const [app, setApp] = useState(() => { try { return localStorage.getItem('conv-app') === 'ig' ? 'ig' : 'wa'; } catch { return 'wa'; } });
  const [pag, setPag] = useState({ idx: 0, foco: null });
  const [q, setQ] = useState(''), [busca, setBusca] = useState(''), [res, setRes] = useState(false);
  const lista = useRef(null);
  const A = APPS[app];

  useEffect(() => { const t = setTimeout(() => setBusca(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setRes(norm(busca).length >= 2); }, [busca]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') { if (res) setRes(false); else onClose(); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [res, onClose]);
  const trocar = (a) => { if (a === app) return; setApp(a); try { localStorage.setItem('conv-app', a); } catch { /* ok */ } setPag({ idx: 0, foco: null }); setQ(''); setBusca(''); };
  const irPara = (i) => { const k = A.meses.findIndex((M) => i >= M.i0 && i <= M.i1); if (k >= 0) setPag({ idx: k, foco: i }); };

  useLayoutEffect(() => {
    const L = lista.current, M = A.meses[pag.idx]; if (!L) return;
    if (!M) { L.innerHTML = '<p class="sys">Nenhuma mensagem aqui.</p>'; return; }
    let h = pag.idx > 0 ? '<button class="nav" data-go="-1">◀ ' + esc(rotulo(A.msgs, A.meses[pag.idx - 1])) + '</button>' : '';
    let prevDia = -1;
    for (let i = M.i0; i <= M.i1; i++) {
      const m = A.msgs[i], dk = diaKey(m.t);
      if (dk !== prevDia) { h += '<div class="dia"><span>' + fmtDia(m.t) + '</span></div>'; prevDia = dk; }
      h += bolha(app, m, i, i > M.i0 ? A.msgs[i - 1] : null);
    }
    if (pag.idx < A.meses.length - 1) h += '<button class="nav" data-go="1">' + esc(rotulo(A.msgs, A.meses[pag.idx + 1])) + ' ▶</button>';
    L.innerHTML = h; // todo texto passa por esc(): nada vira HTML de verdade
    const el = pag.foco != null && L.querySelector('[data-i="' + pag.foco + '"]');
    if (el) { L.scrollTop = el.offsetTop - L.clientHeight / 2 + el.offsetHeight / 2; (el.querySelector('.b') || el).classList.add('flash'); } else L.scrollTop = 0; // só a lista rola (scrollIntoView mexia no site por trás)
  }, [A, app, pag]);

  const achados = useMemo(() => {
    const n = norm(busca); if (n.length < 2) return { total: 0, itens: [] };
    const itens = []; let total = 0;
    A.msgs.forEach((m, i) => { if (norm((m.x || '') + (m.sh ? ' ' + m.sh[1] : '')).includes(n)) { total++; if (itens.length < 300) itens.push(i); } });
    return { total, itens };
  }, [A, busca]);
  const trecho = (s) => {
    const n = norm(busca), k = norm(s).indexOf(n); if (k < 0) return s.slice(0, 160);
    const a = Math.max(0, k - 50);
    return <>{a ? '…' : ''}{s.slice(a, k)}<mark>{s.slice(k, k + busca.length)}</mark>{s.slice(k + busca.length, k + 120)}…</>;
  };
  const ultimo = A.msgs[A.msgs.length - 1];

  return (
    <div className={`cv-app ${app}`}>
      <header className="cv-top">
        <div className="cv-tabs">
          <button data-on={app === 'wa'} onClick={() => trocar('wa')}>WhatsApp</button>
          <button data-on={app === 'ig'} onClick={() => trocar('ig')}>Instagram</button>
        </div>
        <button className="cv-x" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        <div className="cv-tools">
          <select value={pag.idx} onChange={(e) => setPag({ idx: +e.target.value, foco: null })} aria-label="Mês">
            {A.meses.map((M, i) => <option key={i} value={i}>{rotulo(A.msgs, M)} ({(M.i1 - M.i0 + 1).toLocaleString('pt-BR')})</option>)}
          </select>
          <input type="date" aria-label="Ir para a data" onChange={(e) => {
            if (!e.target.value) return;
            const [y, mo, d] = e.target.value.split('-').map(Number), alvo = Date.UTC(y, mo - 1, d) / 60000;
            let i = A.msgs.findIndex((m) => m.t >= alvo); if (i < 0) i = A.msgs.length - 1; irPara(i);
          }} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nas conversas…" aria-label="Buscar" />
        </div>
      </header>
      <div className="cv-chat">
        <div className="cv-head"><div className="av">B</div><div><b>{A.nome}</b>
          {ultimo && <small>{A.msgs.length.toLocaleString('pt-BR')} mensagens · {fmtCurto(A.msgs[0].t)} → {fmtCurto(ultimo.t)}</small>}</div></div>
        <div className="cv-lista" ref={lista} onClick={(e) => { const nav = e.target.closest('[data-go]'); if (nav) setPag((p) => ({ idx: p.idx + +nav.dataset.go, foco: null })); }} />
      </div>
      {res && (
        <div className="cv-res" onClick={(e) => e.target === e.currentTarget && setRes(false)}>
          <div className="box">
            <div className="info">{achados.total ? `${achados.total.toLocaleString('pt-BR')} resultado(s)${achados.total > 300 ? ' — mostrando os 300 primeiros' : ''}. Toque para ir até a mensagem.` : 'Nada encontrado.'}</div>
            {achados.itens.map((i) => { const m = A.msgs[i]; return (
              <button key={i} className="it" onClick={() => { setRes(false); irPara(i); }}>
                <div className="q">{fmtCurto(m.t)} {hora(m.t)} · {m.s === 1 ? 'você' : m.s === 0 ? 'ela' : 'aviso'}</div>
                <div className="t">{trecho(m.x || (m.sh ? m.sh[1] : ''))}</div>
              </button>); })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Conversas({ onClose }) {
  const [D, setD] = useState(null); // conversas abertas: só aqui, na memória
  useEffect(() => { if (D) return undefined; const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [D, onClose]);
  return (
    <div className="cv" role="dialog" aria-label="Nossas conversas">
      {D ? <Leitor D={D} onClose={onClose} /> : <Cadeado onAbrir={setD} onClose={onClose} />}
    </div>
  );
}
