import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nuvemOn, pedir, fotoNuvem, paraBase64 } from './nuvem';
import { T } from './segredos';
import { config } from './config';

// pasta de fotos pública por link: a foto vem direto do Google, já no tamanho certo (rápido). Se falhar, vem pelo script.
const DIRETA = config.fotoDireta ?? 'https://lh3.googleusercontent.com/d/';

// 1) Fotos da pasta src/fotos/: basta colocar o arquivo lá (ex.: "03-parque-do-japao.jpg") e rodar o build.
//    A ordem segue o nome do arquivo; a legenda vem do nome (sem o número). Sem nome, vira "Nossa lembrança N".
const files = import.meta.glob('./fotos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', { eager: true, query: '?url', import: 'default' });
const CAMERA = /^(img|pxl|dsc|dcim|mvimg|whatsapp|screenshot|captura|image|site|snapchat)([\s_\-\d]|$)|^\d{6,}/i; // nome automático do celular
const legenda = (path, i) => {
  const nome = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/^(jogo\s*)?\d+[\s_-]*/i, '').replace(/[-_]+/g, ' ').trim();
  return nome && !CAMERA.test(nome) ? nome[0].toUpperCase() + nome.slice(1) : `Nossa lembrança ${i + 1}`;
};
// foto enviada pelo site: a legenda é exatamente o nome que ela escolheu ("site-123.jpg" = sem nome)
const nomeSite = (n) => { const t = n.replace(/\.[^.]+$/, '').trim(); return !t || /^site-\d+$/.test(t) ? 'Nova lembrança nossa ♡' : t; };
export const FOLDER = Object.keys(files).sort().map((k, i) => ({ src: files[k], caption: legenda(k, i) }));

// 2) Fotos adicionadas pelo botão "+" no próprio site: ficam salvas NESTE aparelho/navegador (IndexedDB).
const DB = 'nfc-fotos', ST = 'fotos';
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(ST, mode), out = fn(t.objectStore(ST));
    t.oncomplete = () => res(out.result); t.onerror = () => rej(t.error);
  });
};
// reduz para no máx. 1600px (JPEG ~85%) para não lotar o armazenamento do celular
async function shrink(file, max = 1600) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return await new Promise((r) => cv.toBlob((b) => r(b || file), 'image/jpeg', 0.85));
  } catch { return file; }
}

// 3) Fotos do Google Drive (quando config.nuvem existe): a lista chega inteira, mas cada foto só é baixada
//    quando vai aparecer (want), para não gastar a internet do celular com centenas de fotos de uma vez.
function useFotosNuvem(N) {
  const urls = useRef(new Map()); // id -> blob URL (reaproveita entre recarregamentos)
  const fila = useRef({ pedidos: [], ativos: 0, andando: new Set(), falhou: new Set() });
  const rodar = useRef(null);
  const semDireto = useRef(new Set()); // ids cujo link direto falhou
  const [ver, setVer] = useState(0);
  const direto = (id) => !!DIRETA && !semDireto.current.has(id);
  const item = (p) => (direto(p.id)
    ? { src: `${DIRETA}${p.id}=w1600`, mini: `${DIRETA}${p.id}=w400`, direto: true }
    : { src: urls.current.get(p.id) || '', mini: '', direto: false });
  const PRIMEIRA = /^(\d+[\s_-]*)?(nossa[\s_-]+)?primeira[\s_-]+foto/i; // "primeira foto.jpg" sempre abre a galeria
  const bruta = N?.dados?.fotos;
  const ESPECIAL = /^essa[\s_-]+aqui/i; // "Essa aqui.jpg" não entra na galeria: aparece no coração do final
  // ordem: "primeira foto" -> por data no nome (IMG_20250906_094706, IMG-20241119-WA0003) -> sem data -> enviadas pelo site
  const quando = (p) => { const m = p.nome.match(/(20\d{6})[_-]?(\d{6})?/); return PRIMEIRA.test(p.nome) ? '0' : p.site ? `9${p.t}` : m ? m[1] + (m[2] || '000000') + p.nome : `8${p.nome}`; };
  const lista = useMemo(() => bruta && bruta.filter((p) => !ESPECIAL.test(p.nome)).map((p) => [quando(p), p]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((x) => x[1]), [bruta]); // eslint-disable-line
  const especialP = useMemo(() => bruta?.find((p) => ESPECIAL.test(p.nome)), [bruta]); // eslint-disable-line
  const list = useMemo(() => (lista || []).map((p, i) => ({
    id: p.id, nome: p.nome, ...item(p), caption: PRIMEIRA.test(p.nome) ? 'Nossa primeira foto' : p.site ? nomeSite(p.nome) : legenda(p.nome, i), added: !!p.site, erro: fila.current.falhou.has(p.id),
  })), [lista, ver]); // eslint-disable-line
  rodar.current = () => {
    const f = fila.current;
    while (f.ativos < 3 && f.pedidos.length) {
      const p = f.pedidos.shift();
      if (urls.current.has(p.id) || f.andando.has(p.id)) continue;
      f.ativos++; f.andando.add(p.id);
      fotoNuvem(p)
        .then((blob) => { urls.current.set(p.id, URL.createObjectURL(blob)); })
        .catch((e) => { f.falhou.add(p.id); console.warn('[fotos] não consegui baixar', p.nome, e); })
        .finally(() => { f.ativos--; f.andando.delete(p.id); setVer((v) => v + 1); rodar.current(); });
    }
  };
  const baixar = (ps) => {
    const f = fila.current;
    const novos = ps.filter((p) => p && !urls.current.has(p.id) && !f.andando.has(p.id) && !f.falhou.has(p.id));
    f.pedidos = [...novos, ...f.pedidos.filter((p) => !novos.includes(p))].slice(0, 40); // os pedidos mais novos primeiro
    rodar.current();
  };
  const want = useCallback((idx) => { if (lista) baixar(idx.map((i) => lista[i]).filter((p) => p && !direto(p.id))); }, [lista]); // eslint-disable-line
  const querEspecial = useCallback(() => { if (especialP && !direto(especialP.id)) baixar([especialP]); }, [especialP]); // eslint-disable-line
  const falhouDireto = useCallback((id) => { // link direto não abriu: busca pelo script
    if (semDireto.current.has(id)) return;
    semDireto.current.add(id); const p = bruta?.find((x) => x.id === id); if (p) baixar([p]); setVer((v) => v + 1);
  }, [bruta]); // eslint-disable-line
  const especial = especialP && { id: especialP.id, ...item(especialP), caption: T.especial || '♡', erro: fila.current.falhou.has(especialP.id) };
  useEffect(() => { want([0, 1, 2]); }, [want]); // as primeiras já vão chegando
  const add = useCallback(async (fileList, legenda = '') => {
    let n = 0;
    for (const f of fileList) {
      if (!f.type.startsWith('image/')) continue;
      try {
        const blob = await shrink(f);
        const r = await pedir('enviar', { tipo: 'image/jpeg', legenda, b64: await paraBase64(blob) });
        if (r.ok) { urls.current.set(r.id, URL.createObjectURL(blob)); n++; } else console.warn('[fotos] o Drive recusou', r.erro);
      } catch (e) { console.warn('[fotos] não consegui enviar', f.name, e); }
    }
    if (n) await N.recarregar();
    return n;
  }, [N]);
  const remove = useCallback(async (id) => { try { await pedir('apagar', { id }); } catch { /* ok */ } await N.recarregar(); }, [N]);
  return { list, add, remove, want, especial, querEspecial, falhouDireto, folderCount: 0 };
}

export function usePhotos(N) {
  const nuvem = useFotosNuvem(N);
  const [added, setAdded] = useState([]);
  const reload = useCallback(async () => {
    try {
      const rows = (await tx('readonly', (s) => s.getAll())) || [];
      setAdded((old) => { old.forEach((p) => URL.revokeObjectURL(p.src)); return rows.map((r) => ({ id: r.id, src: URL.createObjectURL(r.blob), caption: r.caption, added: true })); });
    } catch (e) { console.warn('[fotos] armazenamento indisponível', e); }
  }, []);
  useEffect(() => { if (!nuvemOn) reload(); }, [reload]);
  const add = useCallback(async (fileList, legenda = '') => {
    let n = 0;
    for (const f of fileList) {
      if (!f.type.startsWith('image/')) continue;
      try { const blob = await shrink(f); await tx('readwrite', (s) => s.add({ blob, caption: legenda || 'Nova lembrança nossa ♡', t: Date.now() })); n++; }
      catch (e) { console.warn('[fotos] não consegui salvar', f.name, e); }
    }
    await reload(); return n;
  }, [reload]);
  const remove = useCallback(async (id) => { try { await tx('readwrite', (s) => s.delete(id)); } catch { /* ok */ } await reload(); }, [reload]);
  if (nuvemOn) return nuvem;
  return { list: [...FOLDER, ...added], add, remove, folderCount: FOLDER.length };
}
