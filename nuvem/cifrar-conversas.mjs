// Cifra as conversas (visualizador-conversas/dados.js) para o site, com uma senha forte SÓ SUA.
// Rode no seu terminal, dentro da pasta nuvem:   node cifrar-conversas.mjs
// A senha é digitada escondida e nunca é salva. Sai o arquivo visualizador-conversas/conversas.cifrado.json,
// que vai para a pasta "Conversas" do Drive (Restrito). Sem a senha, o arquivo é só ruído.
// Cifra: PBKDF2-SHA256 (600.000 rodadas, sal aleatório) -> AES-256-GCM (IV aleatório), texto comprimido (gzip) antes.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { webcrypto as C, randomBytes } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

export const ITER = 600000;
const AQUI = dirname(fileURLToPath(import.meta.url));
const ENTRADA = join(AQUI, '..', 'visualizador-conversas', 'dados.js');
const SAIDA = join(AQUI, '..', 'visualizador-conversas', 'conversas.cifrado.json');

// lê dados.js e tira os nomes dos arquivos de mídia (as mídias não vão para o site; fica só o tipo)
export function carregar(arq = ENTRADA) {
  const txt = readFileSync(arq, 'utf8').replace(/^\s*window\.DADOS\s*=\s*/, '').replace(/;\s*$/, '');
  const D = JSON.parse(txt);
  const tipoWA = (f) => (/(^|-)STK-/.test(f) || /\.(webp|was)$/i.test(f) ? 's' : /\.(jpe?g|png|gif)$/i.test(f) ? 'p' : /\.(opus|mp3|aac|m4a|ogg|wav)$/i.test(f) ? 'a' : /\.(mp4|3gp|mov|webm)$/i.test(f) ? 'v' : 'd');
  const wa = D.wa.map((m) => { const n = { ...m }; if (n.f) n.f = tipoWA(n.f); return n; });
  const ig = D.ig.map((m) => { const n = { ...m }; if (n.m) n.m = n.m.map((x) => x[0]); return n; });
  return { wa, ig };
}

const b64 = (u) => Buffer.from(u).toString('base64');
// a senha vale "do jeito que a gente fala": maiúsculas, acentos e espaços sobrando não importam (o site faz igual)
export const normalizar = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
export async function cifrar(dados, senha) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const base = await C.subtle.importKey('raw', new TextEncoder().encode(normalizar(senha).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const chave = await C.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await C.subtle.encrypt({ name: 'AES-GCM', iv }, chave, gzipSync(Buffer.from(JSON.stringify(dados)), { level: 9 }));
  return { v: 1, norm: 1, kdf: 'PBKDF2-SHA256', it: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

// senha forte: 16+ caracteres e pelo menos 3 palavras ou 3 tipos de caractere
export function fraca(s) {
  if (s.length < 16) return 'tem menos de 16 caracteres';
  if (/^(.)\1+$/.test(s) || /^[\d\s/.-]+$/.test(s)) return 'é fácil de adivinhar (nada de só números ou datas)';
  const palavras = s.trim().split(/[\s\-_.]+/).filter((w) => w.length >= 3).length;
  const tipos = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((r) => r.test(s)).length;
  if (palavras < 3 && tipos < 3) return 'use pelo menos 3 palavras separadas por espaço (ex.: 4 palavras aleatórias) ou misture letras, números e símbolos';
  return '';
}

// lê uma linha sem mostrar o que é digitado
function perguntaEscondida(msg) {
  return new Promise((res, rej) => {
    const i = process.stdin; let s = '';
    if (!i.isTTY) return rej(new Error('Rode este script num terminal de verdade (a senha precisa ser digitada).'));
    process.stdout.write(msg); i.setRawMode(true); i.resume(); i.setEncoding('utf8');
    const on = (ch) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { i.setRawMode(false); i.pause(); i.off('data', on); process.stdout.write('\n'); return res(s); }
        if (c === '\u0003') { process.stdout.write('\n'); process.exit(1); }
        if (c === '\u007f' || c === '\b') { if (s) { s = [...s].slice(0, -1).join(''); process.stdout.write('\b \b'); } continue; }
        s += c; process.stdout.write('•');
      }
    };
    i.on('data', on);
  });
}

async function main() {
  const dados = carregar();
  console.log(`Conversas: ${dados.wa.length} mensagens no WhatsApp, ${dados.ig.length} no Instagram.`);
  console.log('Crie uma senha forte SÓ para as conversas (diferente da senha do site). Dica: 4 ou 5 palavras aleatórias.');
  let senha;
  for (;;) {
    senha = await perguntaEscondida('Senha: ');
    const p = fraca(senha); if (p) { console.log(`Senha fraca: ${p}. Tente outra.`); continue; }
    if ((await perguntaEscondida('Repita a senha: ')) !== senha) { console.log('As duas não batem. De novo.'); continue; }
    break;
  }
  console.log('Cifrando… (leva alguns segundos)');
  const out = await cifrar(dados, senha);
  writeFileSync(SAIDA, JSON.stringify(out));
  console.log(`Pronto: ${SAIDA} (${(JSON.stringify(out).length / 1048576).toFixed(1)} MB).`);
  console.log('Envie esse arquivo para a pasta "Conversas" do Drive (deixe Restrito). Guarde a senha: sem ela ninguém abre, nem eu.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e.message); process.exit(1); });
