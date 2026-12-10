export const config = {
  title: 'Não foi coincidência.',
  // Tela de senha: qualquer resposta desta lista abre o site (maiúsculas, espaços, / . - são ignorados).
  // Para tirar a senha, deixe a lista vazia: senhas: [],
  senhas: [], // a senha agora fica só no Google (propriedade SENHAS do script)
  // Endereço do script do Google (pasta nuvem/, veja nuvem/COMO-PUBLICAR.md). Com ele preenchido, a senha,
  // as fotos e os trechos do chat ficam só no Google, e a lista "senhas" acima deve ficar vazia: senhas: [],
  nuvem: 'https://script.google.com/macros/s/AKfycbzBguqKRJwaWEnC1-WTo_9gO1ewqXqKo58v_qd5747JZVImpi0kxvczDpz__YMBwG3B/exec',
  dicaSenha: '', // dica depois de 2 erros (fica no código público: não escreva nada que ajude a adivinhar)
  ending: 'anniversary', // 'anniversary' ou 'proposal' — altere somente quando decidir
  names: { him: 'Ele', her: 'Ela' },
  // os títulos e textos de verdade ficam no Google (nuvem/Conteudo.gs → textos.capitulos)
  chapters: [
    {title:'Nossa história',eyebrow:'vamos relembrar',text:'…'},
    {title:'Capítulo 1',eyebrow:'CAPÍTULO 01',text:'…'},
    {title:'Capítulo 2',eyebrow:'CAPÍTULO 02',text:'…'},
    {title:'Capítulo 3',eyebrow:'CAPÍTULO 03',text:'…'},
    {title:'Capítulo 4',eyebrow:'CAPÍTULO 04',text:'…'},
    {title:'Capítulo 5',eyebrow:'CAPÍTULO 05',text:'…'},
    {title:'Capítulo 6',eyebrow:'CAPÍTULO 06',text:'…'},
    {title:'Capítulo 7',eyebrow:'CAPÍTULO 07',text:'…'},
    {title:'Capítulo 8',eyebrow:'CAPÍTULO 08',text:'…'},
    {title:'Capítulo 9',eyebrow:'CAPÍTULO 09',text:'…'},
    {title:'Capítulo 10',eyebrow:'CAPÍTULO 10',text:'…'},
    {title:'Capítulo 11',eyebrow:'CAPÍTULO 11',text:'…',gallery:true},
    {title:'Capítulo 12',eyebrow:'CAPÍTULO 12',text:'…',ending:true}
  ],
  photos: Array.from({ length: 30 }, (_, i) => ({ src: `${import.meta.env.BASE_URL}fotos/${String(i+1).padStart(2,'0')}.jpg`, caption: `Nossa lembrança ${i+1}` })),
};
