import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { Canvas } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { Heart, Moon, Volume2, VolumeX, CloudRain, Play, Pause, RotateCcw, SkipBack, SkipForward, Smartphone, Camera, ChevronLeft, ChevronRight, X, ImagePlus, Film, Maximize2, LayoutGrid, Lock } from 'lucide-react';
import { config } from './config';
import { Director, RAIN, partes } from './lib/director';
import { CAFE, IMG, computeFrame, clamp, isWide } from './lib/frame';
import { CAMS } from './lib/director';
import Stage from './stage/Stage';
import { usePhotos } from './photos';
import { Lightbox, Mural, noSave } from './gallery';
import { ChatModal, Numeros } from './lembrancas';
import { nuvemOn, useNuvem, entrar, token, videoNuvem } from './nuvem';
import { T, TEXTOS, diasJuntos, ehNossoDia } from './segredos';
import { Gate, gateOpen, Sky, usePuzzle, Piece, PuzzleCount, UVLight, Hearts, Reveal } from './extras';
const Game = React.lazy(() => import('./game/Game')); // só baixa quando o jogo é aberto
const Fio = React.lazy(() => import('./game/JogoFio')); // segundo minijogo (Fio Vermelho), também só sob demanda
const Conversas = React.lazy(() => import('./conversas')); // conversas cifradas: só baixa quando abre
import './style.css';

const BASE = import.meta.env.BASE_URL;
const DEBUG = new URLSearchParams(location.search).has('debug');
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency || 8) <= 4;
const bigScreen = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches && innerWidth * innerHeight > 900 * 700; // PC/notebook: tela grande = muitos pixels por quadro

// ---------- textos dos easter eggs (troque à vontade) ----------
const SHAKE_MIN = 13; // força do balanço (m/s², sem a gravidade) para todo mundo cair; menor = mais sensível
// os textos de verdade (história, datas, apelidos) vêm do Google depois da senha: veja segredos.js

class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error('[3D]', e); this.props.onError?.(); }
  render() { return this.state.failed ? null : this.props.children; }
}

// ---------- chuva (áudio) ----------
function useRainAudio(level) {
  const ctx = useRef(null), src = useRef(null), gain = useRef(null);
  const [on, setOn] = useState(false);
  const toggle = () => {
    if (on) { try { src.current?.stop(); } catch {} src.current = null; setOn(false); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = ctx.current || (ctx.current = new AC()); c.resume();
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.25;
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
    const g = c.createGain(); g.gain.value = 0.08 + 0.1 * level; gain.current = g;
    n.connect(hp).connect(lp).connect(g).connect(c.destination); n.start();
    src.current = n; setOn(true);
  };
  useEffect(() => { if (gain.current) gain.current.gain.value = 0.08 + 0.1 * level; }, [level]);
  useEffect(() => () => { try { src.current?.stop(); ctx.current?.close(); } catch {} }, []);
  return [on, toggle];
}

// ---------- agitar o celular (opcional, só após toque explícito) ----------
function useShake(enabled, onShake) {
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const h = (e) => {
      const a = e.acceleration, g = e.accelerationIncludingGravity;
      let m;
      if (a && a.x != null) m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      else if (g && g.x != null) m = Math.abs(Math.hypot(g.x || 0, g.y || 0, g.z || 0) - 9.81);
      else return;
      const now = Date.now();
      if (m > SHAKE_MIN && now - last > 3000) { last = now; onShake(m); }
    };
    window.addEventListener('devicemotion', h);
    return () => window.removeEventListener('devicemotion', h);
  }, [enabled, onShake]);
}

function Words({ text, k }) {
  const parts = text.split(/(\s+)/);
  return parts.map((p, i) => (/^\s+$/.test(p) ? (p.includes('\n') ? <br key={i} /> : ' ') : <span className="w" data-k={k} key={i}>{p}</span>));
}

function Polaroid({ index, D, F, say, onZoom, onMural }) {
  const photo = F.list[index];
  const [missing, setMissing] = useState(false), [busy, setBusy] = useState(false);
  const inp = useRef(null);
  useEffect(() => { setMissing(false); const n = F.list[index + 1]; if (n?.src) new Image().src = n.src; }, [index, F.list]);
  useEffect(() => { F.want?.([index, index + 1, index + 2]); }, [index, F.want]); // fotos do Drive: baixa a atual e as próximas
  useEffect(() => { if (F.list.length && index >= F.list.length) D.seekPhoto(F.list.length - 1); }, [index, F.list.length, D]); // foto removida: volta para a última
  const [pend, setPend] = useState(null), [nome, setNome] = useState(''); // fotos escolhidas esperando o nome
  const pick = (e) => {
    const files = [...(e.target.files || [])]; e.target.value = ''; if (!files.length) return;
    setNome(''); setPend(files); D.setPlaying(false);
  };
  const guardar = async (e) => {
    e?.preventDefault(); const files = pend; setPend(null);
    setBusy(true); const before = F.list.length; const n = await F.add(files, nome.trim()); setBusy(false);
    if (n) { say(n > 1 ? `${n} fotos novas guardadas ♡` : 'Foto nova guardada ♡', 3000); setTimeout(() => D.seekPhoto(before), 50); }
    else say('Não consegui guardar a foto 😕', 3000);
  };
  const del = () => { if (photo?.added && confirm('Tirar esta foto da nossa galeria?')) F.remove(photo.id); };
  return (
    <figure className="polaroid" {...noSave}>
      <div className="pic">
        {!photo ? <div className="miss"><Camera size={26} /><span>Adicione nossa primeira foto</span></div>
          : missing || photo.erro ? <div className="miss"><Camera size={26} /><span>Foto {String(index + 1).padStart(2, '0')}</span></div>
          : !photo.src ? <div className="miss"><Camera size={26} /><span>Carregando…</span></div>
          : <img key={photo.src} src={photo.src} alt={photo.caption} draggable="false" onError={() => (photo.direto ? F.falhouDireto(photo.id) : setMissing(true))} />}
        {photo?.src && !missing && <button className="pzoom" aria-label="Ver foto ampliada" onClick={() => onZoom(index)}><Maximize2 size={16} /></button>}
        {photo && <button className="pnav l" aria-label="Foto anterior" onClick={() => D.seekPhoto(index - 1)}><ChevronLeft size={20} /></button>}
        {photo && <button className="pnav r" aria-label="Próxima foto" onClick={() => D.seekPhoto(index + 1)}><ChevronRight size={20} /></button>}
        {photo?.added && <button className="pdel" aria-label="Remover esta foto" onClick={del}><X size={16} /></button>}
      </div>
      <figcaption>{photo ? `${photo.caption} · ${index + 1}/${F.list.length}` : 'Nossa galeria'}</figcaption>
      <button className="padd" onClick={() => inp.current?.click()} disabled={busy} aria-label="Adicionar fotos na galeria">
        <ImagePlus size={17} /> {busy ? 'Guardando…' : 'Adicionar foto'}
      </button>
      <button className="padd" onClick={onMural} aria-label="Ver todas as fotos em mural"><LayoutGrid size={17} /> Ver mural</button>
      <input ref={inp} type="file" accept="image/*" multiple hidden onChange={pick} />
      {pend && createPortal(
        <div className="ch-modal" role="dialog" aria-label="Nome da lembrança" onClick={(e) => e.target === e.currentTarget && setPend(null)}>
          <form className="ch-sheet pnome" onSubmit={guardar}>
            <header><b>Nova lembrança ♡</b><button type="button" onClick={() => setPend(null)} aria-label="Cancelar"><X size={20} /></button></header>
            <label htmlFor="pnome-in">{pend.length > 1 ? `Que nome essas ${pend.length} fotos vão ter?` : 'Que nome essa foto vai ter?'}</label>
            <input id="pnome-in" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="ex.: Parque do Japão" autoComplete="off" />
            <button type="submit" className="pnome-ok">Guardar nas lembranças</button>
          </form>
        </div>, document.body)}
    </figure>
  );
}

// o vídeo fica no Drive: o id dele só chega depois da senha do site
function VideoModal({ id, onClose }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  // player do próprio site: o vídeo chega em pedaços pelo script do Google (sem link nem botão do Drive)
  const [url, setUrl] = useState(''), [prog, setProg] = useState(0), [erro, setErro] = useState(false), [tent, setTent] = useState(0);
  useEffect(() => {
    if (!id) return undefined;
    let vivo = true, u = '';
    setErro(false); setProg(0);
    videoNuvem(id, (p) => vivo && setProg(p))
      .then((blob) => { if (!vivo) return; u = URL.createObjectURL(blob); setUrl(u); })
      .catch((e) => { console.warn('[vídeo]', e); if (vivo) setErro(true); });
    return () => { vivo = false; if (u) URL.revokeObjectURL(u); };
  }, [id, tent]);
  return (
    <div className="video-modal" role="dialog" aria-label="Nosso vídeo" onClick={(e) => e.target === e.currentTarget && onClose()}>
      {url ? <video src={url} controls autoPlay playsInline controlsList="nodownload noremoteplayback" disablePictureInPicture onContextMenu={(e) => e.preventDefault()} />
        : !id ? <p className="vazio">O vídeo ainda está a caminho… ♡</p>
        : erro ? <div className="vazio">Não consegui carregar o vídeo agora…<br /><button className="chat-chip" onClick={() => setTent((n) => n + 1)}>Tentar de novo</button></div>
        : <div className="vcarrega"><p>Preparando o nosso vídeo… {Math.round(prog * 100)}%</p><i style={{ '--p': prog }} /><small>Só demora assim na primeira vez ♡</small></div>}
      <button className="vclose" onClick={onClose} aria-label="Fechar vídeo"><X size={20} /></button>
    </div>
  );
}

function Progress({ children }) { return children(useProgress().progress); }

function App() {
  const [ui, setUi] = useState({ started: false, playing: false, ch: 0, photo: 0, ended: false });
  const [aberto, setAberto] = useState(() => (nuvemOn ? !!token() : gateOpen(config.senhas)));
  useEffect(() => { const h = () => setAberto(false); addEventListener('nfc-sessao', h); return () => removeEventListener('nfc-sessao', h); }, []); // senha venceu: pede de novo
  const N = useNuvem(aberto); // trechos do chat, números e fotos vêm do Google depois da senha
  const CHATS = N.dados?.chats || {};
  const F = usePhotos(N);
  const D = useMemo(() => new Director(config.chapters, { reduced, photoCount: Math.max(1, F.list.length), onChange: () => setUi(D.snapshot()) }), []);
  useEffect(() => { D.photoCount = Math.max(1, F.list.length); }, [D, F.list.length]); // galeria cresce com as fotos novas
  useEffect(() => { D.refreshText(); }, [D, N.dados]); // textos do Google chegaram: recalcula o tempo de leitura
  const dom = useRef({ markers: [] });
  const cardRef = useRef(null), barRef = useRef(null);
  const [ready, setReady] = useState(false), [timeout_, setTimeout_] = useState(false);
  const [shake, setShake] = useState(false), [rainOn, setRainOn] = useState(true);
  const level = RAIN[ui.ch] ?? 0.4;
  const [sound, toggleSound] = useRainAudio(level);
  const bgm = useRef(null); // música de fundo: as faixas de MUSICAS tocam em sequência, em loop
  const toggleAll = () => {
    if (!bgm.current) {
      const MUSICAS = ['audio.mp3', 'audio2.mp3']; // Up, depois Aladdin (public/audio)
      let k = 0;
      const a = new Audio(`${BASE}audio/${MUSICAS[0]}`); a.volume = 0.3;
      a.addEventListener('ended', () => { k = (k + 1) % MUSICAS.length; a.src = `${BASE}audio/${MUSICAS[k]}`; a.play().catch(() => {}); });
      bgm.current = a;
    }
    if (sound) bgm.current.pause(); else bgm.current.play().catch((e) => console.warn('[música] não consegui tocar a música', e));
    toggleSound();
  };
  useEffect(() => () => bgm.current?.pause(), []);

  // aviso curtinho na parte de baixo (easter eggs)
  const [toast, setToast] = useState('');
  const toastT = useRef(0);
  const say = useCallback((t, ms = 4200) => { setToast(t); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), ms); }, []);
  const P = usePuzzle(say);
  const [uv, setUv] = useState(false);
  const [video, setVideo] = useState(false);
  const [conv, setConv] = useState(false); // nossas conversas (cifradas)
  const [chat, setChat] = useState(null); // capítulo do "do nosso chat" aberto, ou 'num' (nossos números)
  const openChat = (k) => { D.setPlaying(false); setChat(k); };
  const [lb, setLb] = useState(null), [mural, setMural] = useState(false), [esp, setEsp] = useState(false); // foto ampliada (índice) e mural
  const openLb = (k) => { D.setPlaying(false); setLb(k); };
  const openVideo = () => { D.setPlaying(false); bgm.current?.pause(); setVideo(true); };
  const closeVideo = () => { setVideo(false); if (soundRef.current) bgm.current?.play().catch(() => {}); };
  const soundRef = useRef(false); soundRef.current = sound;
  const sfx = useRef(null); // efeito de queda: public/audio/efeito-de-queda.mp3 — só quando o casal sentado (grande) cai, com o som ligado
  const primeSfx = () => { // o navegador só libera som depois de um toque: "destrava" no botão Começar
    try {
      if (!sfx.current) { sfx.current = new Audio(`${BASE}audio/efeito-de-queda.mp3`); sfx.current.volume = 0.8; }
      const a = sfx.current; a.muted = true;
      a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; });
    } catch { /* sem áudio: segue sem o efeito */ }
  };
  const playFall = () => { const a = sfx.current; if (!a || !soundRef.current) return; try { a.currentTime = 0; a.play().catch(() => {}); } catch { /* ok */ } };
  const tumbleAll = (msg = TEXTOS.vaiComCalma) => { D.tumble(); playFall(); say(msg, 3500); };
  const taps = useRef({ n: 0, t: 0 });
  const brandTap = () => { // 5 toques rápidos no ✦
    const now = Date.now(), k = taps.current;
    k.n = now - k.t < 1500 ? k.n + 1 : 1; k.t = now;
    if (k.n >= 5) { k.n = 0; tumbleAll(TEXTOS.segredo); setTimeout(() => P.take(7), 3600); } // peça 8: segredo do ✦
  };
  const [game, setGame] = useState(false); // false | 'prego' | 'fio'
  const openConv = () => { D.setPlaying(false); setConv(true); };
  const openGame = (qual = 'prego') => { D.setPlaying(false); setGame(qual); };
  // lembranças do jogo: a foto de cada lugar vem do Google (textos.jogo.fotosArquivos = começo do nome no Drive),
  // ou de uma foto renomeada no Drive como "jogo 1" … "jogo 6" (na ordem do jogo)
  // (cada lugar pode ter mais de uma foto: ["foto", "foto extra"]; a extra aparece no outro canto)
  const fotosJogo = useMemo(() => [1, 2, 3, 4, 5, 6].map((n) => {
    const e = T.jogo?.fotosArquivos?.[n - 1];
    const ks = (Array.isArray(e) ? e : [e]).filter(Boolean).map((nome) => F.list.findIndex((p) => p.nome?.toLowerCase().startsWith(nome.toLowerCase()))).filter((k) => k >= 0);
    if (!ks.length) { const k = F.list.findIndex((p) => new RegExp(`^jogo\\s*0?${n}(\\D|$)`, 'i').test(p.nome || '')); if (k >= 0) ks.push(k); }
    return ks;
  }), [F.list, T.pronto]); // eslint-disable-line
  useEffect(() => { if (game === 'prego') F.want?.(fotosJogo.flat()); }, [game, fotosJogo, F.want]);
  const closeGame = () => setGame(false);
  const goCafe = () => { if (!D.started) return; D.go(6); D.setPlaying(true); say(TEXTOS.primeiroEncontro, 2500); }; // toque no contador 00/00
  const seatTalk = useRef(0);
  const seatTap = () => { D.seatFall(); playFall(); say(TEXTOS.sentados[seatTalk.current++ % TEXTOS.sentados.length], 4500); if (seatTalk.current === 2) setTimeout(() => P.take(3), 4600); }; // toque no casal: eles caem (2º toque: peça 4)

  const drops = useMemo(() => { const n = reduced ? 0 : lite ? 6 : 10; return Array.from({ length: n }, (_, i) => ({
    '--x': `${Math.random() * 92}%`, '--y': `${((i + Math.random() * 0.8) / n) * 92}%`,
    '--s': `${6 + Math.random() * 9}px`, '--run': `${30 + Math.random() * 60}px`,
    '--t': `${6 + Math.random() * 6}s`, '--d': `${Math.random() * 8}s`,
  })); }, []);
  const c = config.chapters[ui.ch];
  const partesCap = partes(c.text), nPartes = partesCap.length, textoParte = partesCap[Math.min(ui.parte || 0, nPartes - 1)]; // capítulo longo em partes (--- no texto)
  // fotos escolhidas para o capítulo (textos.capitulos[i].fotos = começo do nome do arquivo no Drive)
  const [fotoCap, setFotoCap] = useState(false);
  const fotosCap = useMemo(() => (c.fotos || []).flatMap((n) => F.list.filter((p) => p.nome?.toLowerCase().startsWith(n.toLowerCase())).slice(0, 1)).map((p) => ({ ...p, caption: c.title })), [c, F.list]);
  const wantCap = useCallback((idx) => F.want(idx.map((k) => F.list.findIndex((p) => p.id === fotosCap[k]?.id)).filter((k) => k >= 0)), [F, fotosCap]);
  useEffect(() => setFotoCap(false), [ui.ch]);
  // o vídeo só aparece depois que ela chega ao final da história (fica guardado no aparelho)
  const [viuTudo, setViuTudo] = useState(() => { try { return localStorage.getItem('nfc-viu-tudo') === '1'; } catch { return false; } });
  useEffect(() => { if (ui.started && c.ending && !viuTudo) { setViuTudo(true); try { localStorage.setItem('nfc-viu-tudo', '1'); } catch { /* ok */ } } }, [ui.started, c, viuTudo]);
  // capítulo longo: diminui a letra (até 4 níveis; no 5º o texto rola) para o cartão caber na tela, acima do contador de peças.
  // Galeria e final têm botões embaixo: no celular, o cartão também termina acima do casal sentado (senão eles cobrem os botões).
  useLayoutEffect(() => {
    const el = cardRef.current; if (!el) return undefined;
    const limite = () => {
      let l = innerHeight - 76;
      if (c.gallery && !isWide(innerWidth, innerHeight)) {
        const Fr = computeFrame(innerWidth, innerHeight, CAMS[ui.ch] || CAMS[0]);
        l = Math.min(l, Fr.ty + (CAFE.seats[0].y - CAFE.seatedH * CAFE.seatedScale) * Fr.s - 6);
      }
      if (c.ending) document.querySelectorAll('.game-play').forEach((g) => { l = Math.min(l, g.getBoundingClientRect().top - 8); }); // final: acima dos botões dos jogos
      return l;
    };
    const fit = () => {
      let n = 0; const l = limite(); el.dataset.fit = '0';
      // 1º aperta as linhas (tight/tighter), depois diminui a letra (data-fit): tudo aqui, para os dois não brigarem (piscava no cap. 7)
      el.classList.remove('tight', 'tighter');
      if (!isWide(innerWidth, innerHeight)) for (const k of ['tight', 'tighter']) if (el.getBoundingClientRect().bottom > innerHeight * 0.78) el.classList.add(k);
      while (n < 5 && el.offsetTop + el.offsetHeight > l) el.dataset.fit = String(++n); };
    fit(); document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(() => requestAnimationFrame(fit)); ro.observe(el); // o final cresce depois (texto que aparece aos poucos)
    addEventListener('resize', fit); return () => { ro.disconnect(); removeEventListener('resize', fit); };
  }, [ui.ch, ui.parte, ui.started, N.dados]); // eslint-disable-line
  const motionApi = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;

  useEffect(() => { const t = setTimeout(() => setTimeout_(true), 15000); return () => clearTimeout(t); }, []);

  // moldura inicial do fundo (antes do canvas existir) e fallback se o 3D falhar
  const placeBg = useCallback(() => {
    const F = computeFrame(innerWidth, innerHeight, CAMS[D.ch] || CAMS[0]);
    const tf = `translate3d(${F.tx}px,${F.ty}px,0) scale(${F.s})`;
    if (dom.current.bg) dom.current.bg.style.transform = tf;
    if (dom.current.front) dom.current.front.style.transform = tf;
  }, [D]);
  useLayoutEffect(() => { placeBg(); addEventListener('resize', placeBg); return () => removeEventListener('resize', placeBg); }, [placeBg]);

  // relógio do diretor (único dono do tempo)
  useEffect(() => {
    let raf, last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      D.tick(dt);
      const p = D.started ? (D.ch + clamp(D.t / D.dur())) / D.chapters.length : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
      cardRef.current?.classList.toggle('leaving', D.playing && D.t > D.dur() - 0.6 && D.ch < D.chapters.length - 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { if (document.hidden) D.setPlaying(false); };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); };
  }, [D]);

  // medição das palavras reais (plataformas) — cacheada por assinatura
  const lastSig = useRef('');
  // (o aperto do texto longo no celular — tight/tighter e data-fit — fica no efeito de encaixe do card, lá em cima)
  const measure = useCallback(() => {
    const card = cardRef.current; if (!card) return;
    const items = [...card.querySelectorAll('.w')].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, x0: r.left, x1: r.right, top: r.top, h: r.height, k: el.dataset.k };
    });
    const lines = [];
    for (const it of items) {
      let ln = lines.find((l) => l.k === it.k && Math.abs(l.top - it.top) < it.h * 0.5);
      if (!ln) { ln = { k: it.k, top: it.top, words: [] }; lines.push(ln); }
      ln.words.push(it);
    }
    lines.sort((a, b) => a.top - b.top);
    lines.forEach((l) => { l.y = l.top + l.words[0].h * 0.2; });
    const po = card.querySelector('.polaroid')?.getBoundingClientRect();
    const fontPx = parseFloat(getComputedStyle(card.querySelector('.text')).fontSize) || 16;
    const sig = D.ch + '|' + lines.map((l) => `${Math.round(l.top / 6)}:${l.words.map((w) => Math.round(w.x0 / 6)).join(',')}`).join(';') + (po ? Math.round(po.top) + ',' + Math.round(po.left) : '');
    if (sig === lastSig.current && D.layout?.ch === D.ch) return;
    lastSig.current = sig;
    D.layout = { ch: D.ch, v: (D.layout?.v || 0) + 1, lines, fontPx, polaroid: po ? { x0: po.left, x1: po.right, top: po.top + 2 } : null };
  }, [D]);
  useLayoutEffect(() => {
    lastSig.current = ''; measure();
    const ro = new ResizeObserver(measure); if (cardRef.current) ro.observe(cardRef.current);
    document.fonts?.ready.then(measure);
    addEventListener('resize', measure);
    return () => { ro.disconnect(); removeEventListener('resize', measure); };
  }, [ui.ch, ui.parte, ui.started, measure]);

  // teclado e duplo toque
  useEffect(() => {
    const key = (e) => {
      if (e.target !== document.body) return;
      if (e.code === 'Space') { e.preventDefault(); D.setPlaying(!D.playing); }
      if (e.code === 'ArrowRight') D.next();
      if (e.code === 'ArrowLeft') D.prev();
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [D]);
  const onShake = useCallback(() => { if (D.started) tumbleAll(); }, [D]); // chacoalhou: todo mundo cai
  useShake(shake, onShake);
  const enableShake = async () => {
    try {
      const R = window.DeviceMotionEvent?.requestPermission;
      if (typeof R === 'function' && (await R.call(window.DeviceMotionEvent)) !== 'granted') return;
      setShake(true);
    } catch { /* sensor indisponível: o duplo toque continua funcionando */ }
  };
  const toggleShake = () => (shake ? setShake(false) : enableShake());

  const textosOk = !nuvemOn || T.pronto; // espera os textos do Google (depois da senha)
  const canStart = (ready || timeout_ || !D.stage) && textosOk;
  const toggle = () => { if (ui.ended) say(TEXTOS.recomecar, 2500); D.setPlaying(!D.playing); };
  const finalText = config.ending === 'proposal' ? 'Quer casar comigo? 💍' : 'Nossa história continua... ❤️';

  return (
    <main className="app" onDoubleClick={() => D.started && D.poke()}>
      {!aberto && <Gate senhas={config.senhas} checar={nuvemOn ? entrar : null} dica={config.dicaSenha} onOpen={() => setAberto(true)} />}
      <img className="bgimg" ref={(e) => (dom.current.bg = e)} src={`${BASE}imagens/bg-k3m8.png`} alt="" width={IMG.w} height={IMG.h} draggable="false" />
      <div className={`shade ch-${ui.ch}`} />
      <Sky ch={ui.started ? ui.ch : -1} />
      <div className="gl" aria-hidden="true">
        <Boundary onError={() => { D.stage = false; setReady(true); }}>
          <Canvas orthographic camera={{ position: [0, 0, 1000], zoom: 1, near: 1, far: 3000 }}
            dpr={lite ? 1 : bigScreen ? [1, 1.25] : [1, 1.75]} gl={{ alpha: true, antialias: !lite }}
            frameloop={game || video || conv ? 'never' : 'always'}>{/* jogo/vídeo/conversas abertos: o 3D para de desenhar por trás (era o que engasgava) */}
            <Suspense fallback={null}><Stage director={D} dom={dom} lite={lite} onReady={() => setReady(true)} /></Suspense>
          </Canvas>
        </Boundary>
      </div>
      <img className={`bgimg front ${ui.ch === config.chapters.length - 1 ? 'off' : ''}`} ref={(e) => (dom.current.front = e)}
        src={`${BASE}imagens/bg-k3m8.png`} alt="" style={{ clipPath: CAFE.tableClip }} draggable="false" />
      {DEBUG && <div className="debug">{Array.from({ length: 6 }, (_, i) => <i key={i} ref={(e) => (dom.current.markers[i] = e)} />)}</div>}
      <button className="seat-hit" ref={(e) => (dom.current.seatHit = e)} onClick={seatTap} aria-label="Casal sentado no café" />
      <div className="lens" aria-hidden="true">{drops.map((d, i) => <i key={i} style={d} />)}</div>
      {game === 'prego' && <Suspense fallback={null}><Game texts={T.jogo} photos={fotosJogo.map((ks) => (ks.length ? ks.map((k) => F.list[k]?.src || null) : null))} onClose={closeGame} /></Suspense>}
      {game === 'fio' && <Suspense fallback={null}><Fio texts={T.fio} onClose={closeGame} /></Suspense>}
      {toast && <div className="toast" role="status" key={toast}>{toast}</div>}
      {ui.started && c.ending && !reduced && <Hearts />}
      {ui.started && <PuzzleCount P={P} onOpen={() => { D.setPlaying(false); setUv(true); }} say={say} />}
      {uv && <UVLight onClose={() => setUv(false)} onChat={CHATS.uv ? () => setChat('uv') : null} />}
      {video && <VideoModal id={N.dados?.video} onClose={closeVideo} />}
      {conv && <Suspense fallback={null}><Conversas onClose={() => setConv(false)} /></Suspense>}
      {chat != null && (chat === 'num' ? <Numeros numeros={N.dados?.numeros} quebra={N.dados?.quebra} intro={N.dados?.numerosIntro} onClose={() => setChat(null)} /> : <ChatModal blocos={CHATS[chat]} onClose={() => setChat(null)} />)}
      {mural && <Mural list={F.list} want={F.want} onErro={F.falhouDireto} onPick={openLb} onClose={() => setMural(false)} />}
      {esp && F.especial && <Lightbox list={[F.especial]} onErro={F.falhouDireto} start={0} onClose={() => setEsp(false)} />}{/* coração do final: "Essa aqui.jpg" do Drive */}
      {lb != null && <Lightbox list={F.list} want={F.want} onErro={F.falhouDireto} start={lb} onClose={() => setLb(null)} />}
      {fotoCap && fotosCap.length > 0 && <Lightbox list={fotosCap} want={wantCap} onErro={F.falhouDireto} start={0} onClose={() => setFotoCap(false)} />}{/* fotos escolhidas para o capítulo */}

      {ui.started && (
        <section className={`card ${c.gallery ? 'gallery' : ''} ${c.ending ? 'final' : ''}`} key={`${ui.ch}-${ui.parte}`} ref={cardRef} aria-label={`Capítulo ${ui.ch + 1} de ${config.chapters.length}`}>
          <span className="eyebrow">{c.eyebrow}{nPartes > 1 && ` · parte ${ui.parte + 1}/${nPartes}`}</span>
          {ui.ch === 0 && <Piece i={0} P={P} className="tr hint" />}
          {ui.ch === 1 && <Piece i={3} P={P} className="br" />}
          {ui.ch === 2 && <Piece i={1} P={P} className="bl" />}
          {ui.ch === 3 && <Piece i={2} P={P} className="tl" />}
          {ui.ch === 5 && <Piece i={4} P={P} className="br" />}
          {ui.ch === 7 && <Piece i={6} P={P} className="tr" />}
          {ui.ch === 8 && <Piece i={7} P={P} className="tl" />}
          {ui.ch === 11 && <Piece i={8} P={P} className="bl" />}
          <h2 className="title"><Words text={c.title} k="t" /></h2>
          <p className="text"><Words text={textoParte} k="p" /></p>
          {nPartes > 1 && ui.parte < nPartes - 1 && <button className="chat-chip cont" onClick={(e) => { e.stopPropagation(); D.next(); }}>continua →</button>}
          {ui.ch === 6 && <span className="memory-note">{T.nota6} <Piece i={5} P={P} className="inline" /></span>}
          {!c.ending && ui.parte >= nPartes - 1 && (CHATS[ui.ch] || fotosCap.length > 0) && (
            <div className="chip-row">
              {CHATS[ui.ch] && <button className="chat-chip" onClick={(e) => { e.stopPropagation(); openChat(ui.ch); }}>💬 do nosso chat</button>}
              {fotosCap.length > 0 && <button className="chat-chip" onClick={(e) => { e.stopPropagation(); D.setPlaying(false); setFotoCap(true); }}>📷 {fotosCap.length > 1 ? 'nossas fotos' : 'nossa foto'}</button>}
            </div>
          )}
          {c.gallery && <Polaroid index={ui.photo} D={D} F={F} say={say} onZoom={openLb} onMural={() => { D.setPlaying(false); setMural(true); }} />}
          {c.ending && ui.parte >= nPartes - 1 && ( // final em partes: botões e despedida só na última
            <div className="ending">
              <div className="end-row">
                <button className="ghost" onClick={() => { say(TEXTOS.coracao, 4500); if (F.especial) { F.querEspecial(); D.setPlaying(false); setEsp(true); } }} aria-label="Mensagem escondida"><Heart size={26} /></button>
                {CHATS[ui.ch] && <button className="chat-chip" onClick={(e) => { e.stopPropagation(); openChat(ui.ch); }}>💬 Chat</button>}
                {N.dados?.numeros && <button className="chat-chip" onClick={(e) => { e.stopPropagation(); openChat('num'); }}>📊 Números</button>}
                <button className="chat-chip" onClick={(e) => { e.stopPropagation(); openVideo(); }}>🎞️ Vídeo</button>
                {nuvemOn && <button className="chat-chip" onClick={(e) => { e.stopPropagation(); openConv(); }}>🔒 Conversas</button>}
              </div>
              <strong>{finalText}</strong>
              <em className="faith">{TEXTOS.fe}</em>
              <button className="ghost date" onClick={() => say(diasJuntos(), 5000)}>{T.dataFinal}</button>
            </div>
          )}
        </section>
      )}

      {ui.started && c.ending && !game && ( // botão do minijogo: fora do cartão para não ficar atrás do casal
        <>
          <button className="game-play" onClick={() => openGame('prego')} aria-label="Jogar o minijogo"><span className="gp-ico"><Play size={20} fill="currentColor" /></span><span className="gp-txt">Jogar nossa aventura</span></button>
          <button className="game-play second" onClick={() => openGame('fio')} aria-label="Jogar o minijogo Fio Vermelho"><span className="gp-ico"><Moon size={19} fill="currentColor" /></span><span className="gp-txt">Fio Vermelho: até a lua</span></button>
        </>
      )}
      <header className="hud">
        <div className="brand"><span className="star" onClick={brandTap}>✦</span> <span className="bt">não foi coincidência.</span><small className="cnt" onClick={goCafe}>{String(ui.ch + 1).padStart(2, '0')}/{config.chapters.length}</small></div>
        <div className="controls">
          <button onClick={() => D.prev()} aria-label="Capítulo anterior" disabled={!ui.started}><SkipBack size={16} /></button>
          <button className="play" onClick={() => (ui.started ? toggle() : D.start())} aria-label={ui.playing ? 'Pausar história' : ui.ended ? 'Rever história' : 'Reproduzir história'} disabled={!ui.started}>
            {ui.playing ? <Pause size={18} /> : ui.ended ? <RotateCcw size={17} /> : <Play size={18} />}
          </button>
          <button onClick={() => D.next()} aria-label="Próximo capítulo" disabled={!ui.started}><SkipForward size={16} /></button>
          <button onClick={() => { D.rainVisible = !D.rainVisible; setRainOn(D.rainVisible); }} aria-pressed={rainOn} aria-label="Alternar chuva visual"><CloudRain size={17} /></button>
          <button onClick={toggleAll} aria-pressed={sound} aria-label="Alternar som de chuva">{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
          {viuTudo && <button onClick={openVideo} aria-label="Assistir nosso vídeo"><Film size={17} /></button>}
          {motionApi && <button onClick={toggleShake} aria-pressed={shake} aria-label="Agitar o celular para brincar com eles"><Smartphone size={17} /></button>}
        </div>
      </header>
      <div className="progress"><i ref={barRef} /></div>

      {!ui.started && (
        <div className="welcome">
          {T.boasVindas.tiny && <span className="tiny">{T.boasVindas.tiny}</span>}
          <h1><Reveal key={T.boasVindas.titulo} text={T.boasVindas.titulo} /></h1>
          {T.boasVindas.sub && <p>{T.boasVindas.sub}</p>}
          {ehNossoDia() && <p className="today">{TEXTOS.hoje}</p>}
          <button onClick={() => { primeSfx(); if (motionApi) enableShake(); D.start(); }} disabled={!canStart}>
            {canStart ? <>Começar nossa história <Heart size={17} /></> : (ready || timeout_ || !D.stage) ? <>Buscando nossa história…</> : <Progress>{(p) => <>Preparando os personagens… {Math.round(p)}%</>}</Progress>}
          </button>
          {viuTudo && canStart && ( // depois que ela já viu a história toda: atalhos para o vídeo e os jogos
            <div className="welcome-extra">
              <button onClick={openVideo}><Film size={15} /> Nosso vídeo</button>
              <button onClick={() => openGame('prego')}><Play size={15} /> Nossa aventura</button>
              <button onClick={() => openGame('fio')}><Moon size={15} /> Fio Vermelho</button>
              {nuvemOn && <button onClick={openConv}><Lock size={15} /> Nossas conversas</button>}
            </div>
          )}
          <small>Para ouvir a chuva, toque no ícone de som. Toque duas vezes na tela para mexer com eles.</small>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
