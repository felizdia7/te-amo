import { useCallback, useEffect, useState } from 'react';
import { config } from './config';
import { aplicarTextos, T } from './segredos';

// Conversa com o script do Google (pasta nuvem/). Ele guarda a senha, as fotos e os trechos do chat;
// o site só recebe isso depois da senha certa. Sem config.nuvem, o site usa a senha local (config.senhas).
export const nuvemOn = !!config.nuvem;
const TK = 'nfc-token';
export const token = () => { try { return localStorage.getItem(TK) || ''; } catch { return ''; } };
const CK = 'nfc-dados'; // cópia dos textos/trechos neste aparelho: a 2ª visita abre na hora
const sair = () => { try { localStorage.removeItem(TK); localStorage.removeItem(CK); } catch { /* ok */ } };
const lerCache = () => { try { return token() ? JSON.parse(localStorage.getItem(CK) || 'null') : null; } catch { return null; } };
const cache0 = nuvemOn ? lerCache() : null;
if (cache0) aplicarTextos(cache0.textos);

async function chamar(q) {
  // corpo em texto puro: o navegador não faz pré-checagem de CORS e o Apps Script aceita
  const r = await fetch(config.nuvem, { method: 'POST', body: JSON.stringify(q) });
  return r.json();
}

// devolve true, 'senha' ou 'bloqueado'/'rede'/...
export async function entrar(senha) {
  try {
    const r = await chamar({ acao: 'entrar', senha });
    if (r.ok) { try { localStorage.setItem(TK, r.token); } catch { /* ok */ } return true; }
    return r.erro || 'senha';
  } catch { return 'rede'; }
}

export async function pedir(acao, extra = {}) {
  const r = await chamar({ acao, token: token(), ...extra });
  if (r.erro === 'sessao') { sair(); dispatchEvent(new Event('nfc-sessao')); }
  return r;
}

// trechos do chat, números e lista de fotos (só depois de entrar)
export function useNuvem(aberto) {
  const [dados, setDados] = useState(() => (token() ? cache0 : null));
  const recarregar = useCallback(async () => {
    if (!nuvemOn || !token()) return;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await pedir('dados');
        if (r.ok) { if (!aplicarTextos(r.textos)) T.pronto = true; try { localStorage.setItem(CK, JSON.stringify(r)); } catch { /* cheio */ } setDados(r); return; }
        if (r.erro === 'sessao') return;
      }
      catch (e) { console.warn('[nuvem] não consegui buscar os dados', e); }
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
    T.pronto = true; setDados((d) => d ?? { ok: false }); // sem internet: não deixa o botão preso em "Buscando…"
  }, []);
  useEffect(() => { if (aberto) recarregar(); }, [aberto, recarregar]);
  return { dados, recarregar };
}

// foto do Drive: fica guardada no aparelho (Cache Storage) para abrir rápido nas próximas vezes
const chave = (p) => new URL(`__nfc-fotos/${p.id}/${p.v}`, location.href).href;
export async function fotoNuvem(p) {
  let c = null;
  try { c = await caches.open('nfc-fotos'); const hit = await c.match(chave(p)); if (hit) return await hit.blob(); } catch { /* sem cache */ }
  const r = await pedir('foto', { id: p.id });
  if (!r.ok) throw new Error(r.erro);
  const bin = Uint8Array.from(atob(r.b64), (ch) => ch.charCodeAt(0));
  const blob = new Blob([bin], { type: r.tipo });
  try { await c?.put(chave(p), new Response(blob)); } catch { /* ok */ }
  return blob;
}

export const paraBase64 = (blob) => new Promise((ok, erro) => {
  const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = () => erro(fr.error); fr.readAsDataURL(blob);
});

// nosso vídeo: vem do Drive em pedaços pelo script (só depois da senha) e fica guardado no aparelho para abrir na hora depois
const b64bytes = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
export async function videoNuvem(id, onProg = () => {}) {
  const chaveV = new URL(`__nfc-video/${id}`, location.href).href;
  let c = null;
  try { c = await caches.open('nfc-video'); const hit = await c.match(chaveV); if (hit) { onProg(1); return await hit.blob(); } } catch { /* sem cache */ }
  const pedir1 = async (i) => {
    for (let t = 0; ; t++) {
      try { const r = await pedir('video', { parte: i }); if (r.ok) return r; if (r.erro === 'sessao' || r.erro === 'sem-video' || t >= 2) throw new Error(r.erro); }
      catch (e) { if (t >= 2 || ['sessao', 'sem-video'].includes(e.message)) throw e; }
      await new Promise((ok) => setTimeout(ok, 1500 * (t + 1)));
    }
  };
  const p0 = await pedir1(0);
  const n = Math.ceil(p0.total / p0.pedaco), partes = new Array(n);
  partes[0] = b64bytes(p0.b64);
  let feitos = 1; onProg(feitos / n);
  let prox = 1;
  const trabalhador = async () => { while (prox < n) { const i = prox++; partes[i] = b64bytes((await pedir1(i)).b64); onProg(++feitos / n); } };
  await Promise.all([trabalhador(), trabalhador(), trabalhador()]); // 3 pedaços ao mesmo tempo
  const blob = new Blob(partes, { type: p0.tipo || 'video/mp4' });
  if (blob.size !== p0.total) throw new Error('incompleto');
  try { await c?.put(chaveV, new Response(blob)); } catch { /* sem espaço: tudo bem, baixa de novo na próxima */ }
  return blob;
}
