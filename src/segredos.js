import { config } from './config';

// Os textos VERDADEIROS do site (história, datas, apelidos, mensagens) ficam no Google (nuvem/Conteudo.gs → textos)
// e só chegam depois da senha certa. Aqui ficam versões neutras, para o código público não contar a nossa história.
export const T = {
  pronto: false,
  inicio: null, // Date do começo da nossa história
  boasVindas: { tiny: '', titulo: 'Uma história que\nnão foi coincidência.', sub: '' },
  nota6: '',
  dataFinal: 'Para todo o sempre.',
  uv: { nome: '', frase: '', amor: '' },
  frag: ['♡', '♡', '♡', '♡', '♡', '♡', '♡', '♡', '♡'],
  jogo: {}, fio: {}, especial: '',
};
export const TEXTOS = {
  vaiComCalma: 'Vai com calma! 😅', segredo: 'Você achou! 💛', sentados: ['💛'], fe: '', recomecar: 'Voltando para o começo…',
  primeiroEncontro: 'Voltando ao começo ☕', coracao: '💛', hoje: 'Hoje é o nosso dia ✨',
};

// aplica os textos do Google por cima das versões neutras (os objetos são os mesmos usados pelo site todo)
export function aplicarTextos(t) {
  if (!t) return false;
  (t.capitulos || []).forEach((c, i) => { if (config.chapters[i]) Object.assign(config.chapters[i], c); });
  Object.assign(TEXTOS, t.easter || {});
  ['boasVindas', 'nota6', 'dataFinal', 'uv', 'frag', 'jogo', 'fio', 'especial'].forEach((k) => { if (t[k] != null) T[k] = t[k]; });
  if (t.inicio) { const [a, m, d] = t.inicio.split('-').map(Number); T.inicio = new Date(a, m - 1, d); }
  T.pronto = true;
  return true;
}

export const diasJuntos = () => (T.inicio ? `Já são ${Math.floor((Date.now() - T.inicio) / 864e5).toLocaleString('pt-BR')} dias desde o começo da nossa história ♡` : '♡');
export const ehNossoDia = () => { const h = new Date(); return !!T.inicio && h.getMonth() === T.inicio.getMonth() && h.getDate() === T.inicio.getDate(); };
