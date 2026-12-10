// "Não foi coincidência": servidor do site, rodando na sua conta Google (Apps Script).
// Este script guarda a senha, os textos da história, os trechos do chat e a lista de fotos.
// O site recebe esse conteúdo só depois da senha certa.
// Configuração (Configurações do projeto → Propriedades do script):
//   SENHAS   = senha1,senha2               (separadas por vírgula; espaço / . - são ignorados)
//   PASTA_ID = id da pasta de fotos do Drive (o trecho final do link da pasta)
// Para expulsar todo mundo (ex.: depois de trocar a senha), apague a propriedade SEGREDO.

const PROPS = PropertiesService.getScriptProperties();
const prop_ = (k) => PROPS.getProperty(k) || '';
const DIA = 24 * 3600 * 1000;

function doGet() { return ContentService.createTextOutput('ok'); }

function doPost(e) {
  let r;
  try { r = rota_(JSON.parse((e && e.postData && e.postData.contents) || '{}')); }
  catch (err) { r = { ok: false, erro: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function rota_(q) {
  if (q.acao === 'entrar') return entrar_(q.senha);
  if (!tokenOk_(q.token)) return { ok: false, erro: 'sessao' };
  if (q.acao === 'dados') return Object.assign({ ok: true, fotos: listar_(), video: video_() }, CONTEUDO); // textos, trechos e números (Conteudo.gs)
  if (q.acao === 'conversas') return conversas_();
  if (q.acao === 'video') return videoParte_(Number(q.parte) || 0);
  if (q.acao === 'foto') return foto_(q.id);
  if (q.acao === 'enviar') return enviar_(q);
  if (q.acao === 'apagar') return apagar_(q.id);
  return { ok: false, erro: 'acao' };
}

// ---------- senha (com trava contra chute: 10 erros = 1 hora bloqueado) ----------
const norm_ = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s\/.\-]/g, '');

function entrar_(senha) {
  const c = CacheService.getScriptCache();
  if (c.get('bloqueio')) return { ok: false, erro: 'bloqueado' };
  const lista = prop_('SENHAS').split(',').map(norm_).filter(Boolean);
  if (!lista.length) return { ok: false, erro: 'sem-senha' };
  if (lista.indexOf(norm_(senha)) >= 0) { c.remove('erros'); return { ok: true, token: novoToken_() }; }
  const n = Number(c.get('erros') || 0) + 1;
  if (n >= 10) { c.put('bloqueio', '1', 3600); c.remove('erros'); } else c.put('erros', String(n), 3600);
  return { ok: false, erro: 'senha' };
}

function segredo_() {
  let s = prop_('SEGREDO');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); PROPS.setProperty('SEGREDO', s); }
  return s;
}
const assina_ = (txt) => Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(txt, segredo_()));
function novoToken_() { const exp = String(Date.now() + 90 * DIA); return exp + '.' + assina_(exp); }
function tokenOk_(t) {
  const p = String(t || '').split('.');
  return p.length === 2 && Number(p[0]) > Date.now() && assina_(p[0]) === p[1];
}

// ---------- fotos (a pasta continua PRIVADA no Drive) ----------
const pasta_ = () => DriveApp.getFolderById(prop_('PASTA_ID'));
function naPasta_(f) {
  const alvo = prop_('PASTA_ID'), ps = f.getParents();
  while (ps.hasNext()) if (ps.next().getId() === alvo) return true;
  return false;
}

// ordem: pelo nome do arquivo (ex.: "01-nossa-primeira-foto.jpg" vem primeiro); as enviadas pelo site vão no fim
function listar_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('lista');
  if (hit) return JSON.parse(hit);
  const out = [], it = pasta_().getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!/^image\//.test(f.getMimeType())) continue;
    out.push({ id: f.getId(), nome: f.getName(), v: f.getLastUpdated().getTime(), t: f.getDateCreated().getTime(), site: f.getDescription() === 'site' ? 1 : 0 });
  }
  out.sort((a, b) => (a.site - b.site) || (a.site ? a.t - b.t : a.nome.localeCompare(b.nome, 'pt', { numeric: true, sensitivity: 'base' })));
  cache.put('lista', JSON.stringify(out), 300);
  return out;
}

// devolve a foto reduzida (máx. 1600px) em base64; se a miniatura do Drive falhar, manda o arquivo original
function foto_(id) {
  const f = DriveApp.getFileById(String(id));
  if (!naPasta_(f)) return { ok: false, erro: 'fora' };
  let blob = null;
  try {
    const auth = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
    const meta = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + f.getId() + '?fields=thumbnailLink', auth);
    const link = meta.getResponseCode() === 200 && JSON.parse(meta.getContentText()).thumbnailLink;
    if (link) {
      const r = UrlFetchApp.fetch(link.replace(/=s\d+$/, '') + '=s1600', auth);
      if (r.getResponseCode() === 200 && /^image\//.test(r.getBlob().getContentType())) blob = r.getBlob();
    }
  } catch (e) { /* usa o original */ }
  if (!blob) blob = f.getBlob();
  return { ok: true, tipo: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

function enviar_(q) {
  const bytes = Utilities.base64Decode(String(q.b64 || ''));
  if (!bytes.length || bytes.length > 8e6) return { ok: false, erro: 'tamanho' };
  const tipo = /^image\/(jpeg|png|webp)$/.test(q.tipo) ? q.tipo : 'image/jpeg';
  // o nome que ela escolheu vira o nome do arquivo (e a legenda no site)
  const leg = String(q.legenda || '').replace(/[\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const f = pasta_().createFile(Utilities.newBlob(bytes, tipo, (leg || 'site-' + Date.now()) + '.' + tipo.split('/')[1].replace('jpeg', 'jpg')));
  f.setDescription('site');
  CacheService.getScriptCache().remove('lista');
  return { ok: true, id: f.getId() };
}

// só apaga (vai para a lixeira do Drive) fotos que foram enviadas pelo próprio site
function apagar_(id) {
  const f = DriveApp.getFileById(String(id));
  if (!naPasta_(f) || f.getDescription() !== 'site') return { ok: false, erro: 'nao-pode' };
  f.setTrashed(true);
  CacheService.getScriptCache().remove('lista');
  return { ok: true };
}

// ---------- vídeo e conversas: pastas "Videos" e "Conversas" ao lado da pasta de fotos ----------
function irma_(re) {
  const ps = pasta_().getParents(); if (!ps.hasNext()) return null;
  const it = ps.next().getFolders();
  while (it.hasNext()) { const p = it.next(); if (re.test(p.getName().normalize('NFD').replace(/[̀-ͯ]/g, '').trim())) return p; }
  return null;
}
// o vídeo pode ficar RESTRITO no Drive: o site recebe só o código dele (para guardar no aparelho) e baixa pelo script
function video_() {
  const c = CacheService.getScriptCache(), hit = c.get('video');
  if (hit != null) return hit;
  let id = '';
  const p = irma_(/^videos?$/i);
  if (p) { const it = p.getFiles(); while (it.hasNext()) { const f = it.next(); if (/^video\//.test(f.getMimeType())) { id = f.getId(); break; } } }
  c.put('video', id, 600);
  return id;
}
// o vídeo vai em pedaços de 4 MB pelo próprio script: o arquivo pode ficar RESTRITO no Drive e não existe link para abrir no Drive
const PEDACO = 4 * 1024 * 1024;
function videoParte_(i) {
  const id = video_(); if (!id) return { ok: false, erro: 'sem-video' };
  const f = DriveApp.getFileById(id), total = f.getSize(), ini = i * PEDACO;
  if (i < 0 || ini >= total) return { ok: false, erro: 'fim' };
  const fim = Math.min(total, ini + PEDACO) - 1;
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Range: 'bytes=' + ini + '-' + fim }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 206 && r.getResponseCode() !== 200) return { ok: false, erro: 'drive ' + r.getResponseCode() };
  return { ok: true, total: total, pedaco: PEDACO, tipo: f.getMimeType(), v: f.getLastUpdated().getTime(), b64: Utilities.base64Encode(r.getContent()) };
}
// arquivo cifrado (AES-256): a pasta continua RESTRITA e sem a senha das conversas o conteúdo é ilegível
function conversas_() {
  const p = irma_(/^conversas$/i); if (!p) return { ok: false, erro: 'sem-conversas' };
  const it = p.getFilesByName('conversas.cifrado.json');
  if (!it.hasNext()) return { ok: false, erro: 'sem-conversas' };
  return { ok: true, cifrado: JSON.parse(it.next().getBlob().getDataAsString('UTF-8')) };
}

// Rode esta função uma vez pelo editor (botão "Executar") para autorizar o acesso ao Drive e testar a pasta.
function testar() {
  Logger.log('Senhas configuradas: ' + prop_('SENHAS').split(',').filter(Boolean).length);
  Logger.log('Pasta: ' + pasta_().getName() + ' | fotos: ' + listar_().length);
  Logger.log('Vídeo: ' + (video_() || 'não achei a pasta Videos') + ' | conversas: ' + (conversas_().ok ? 'ok' : 'não achei'));
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
}
