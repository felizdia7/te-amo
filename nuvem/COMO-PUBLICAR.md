# Como ligar o site ao seu Google Drive

O script desta pasta roda na **sua** conta Google. Ele guarda a senha do site, **todos os textos da história**
(capítulos, datas, apelidos, mensagens escondidas, textos dos jogos), os trechos do chat e a lista de fotos.
O site só recebe isso depois da senha certa. Nada disso fica no código do GitHub.

- `Code.gs`: o script (pode ir para o GitHub, não tem nada secreto).
- `Conteudo.gs`: os textos da história e os trechos das conversas (**não** vai para o GitHub, está no .gitignore).
  Para mudar um texto do site, edite aqui (no Apps Script) e publique uma nova versão (veja "Mudou o script?").

## 1. Pasta de fotos no Drive
1. No Drive, crie uma pasta (ex.: **Fotos**) e coloque as fotos nela. Compartilhe como **"Qualquer pessoa com o link"**:
   assim as fotos carregam direto do Google, bem mais rápido. O link da pasta não aparece no site; o site só
   recebe os códigos das fotos depois da senha. A pasta **Conversas** fica **Restrito** (veja a seção "Vídeo e conversas").
2. **`Primeira foto.jpg`** abre a galeria. As outras seguem a data do nome (IMG_20250906..., IMG-20241119-WA...).
   **`Essa aqui.jpg`** não entra na galeria: aparece quando ela toca no coração do final.
   Um nome escrito vira legenda (`parque-do-japao.jpg` → "Parque do japao"); nomes do celular viram "Nossa lembrança N".
3. Abra a pasta e copie o código do fim do link. Em `drive.google.com/drive/folders/1AbC...xyz`, o código é `1AbC...xyz`.

## 2. Criar o script
1. Acesse **script.google.com** (com a conta do Drive) → **Novo projeto**. Dê um nome, por exemplo "Nosso site".
2. Apague o que estiver no arquivo `Código.gs` e cole todo o conteúdo de `nuvem/Code.gs`.
3. Clique em **+** (ao lado de "Arquivos") → **Script**, dê o nome `Conteudo` e cole todo o conteúdo de `nuvem/Conteudo.gs`.
4. Salve (ícone de disquete).

## 3. Senha e pasta
Na engrenagem **Configurações do projeto**, em **Propriedades do script**, clique em **Adicionar propriedade**:
| Propriedade | Valor |
|---|---|
| `SENHAS` | a(s) senha(s) do site, separadas por vírgula |
| `PASTA_ID` | o código da pasta (passo 1.3) |

## 4. Autorizar e testar
1. Volte ao editor (`< >`), escolha a função **testar** no menu de cima e clique em **Executar**.
2. O Google vai pedir permissão. Como o script é seu, clique em **Avançado → Acessar Nosso site (não seguro)** → **Permitir**.
3. O registro de execução deve mostrar o nome da pasta e quantas fotos tem nela.

## 5. Publicar
1. **Implantar → Nova implantação** → na engrenagem, escolha **App da Web**.
2. **Executar como:** Eu. **Quem pode acessar:** Qualquer pessoa.
   (Essa opção é necessária para o site conseguir chamar o script. Quem chamar sem a senha certa não recebe nada.)
3. **Implantar** → copie o **URL do app da Web** (termina em `/exec`) e mande para o Claude.
   Ele coloca o endereço em `src/config.js` (`nuvem: '...'`) e apaga a senha do código.

## Depois
- **Foto nova:** coloque direto na pasta do Drive (aparece no site em até 5 minutos) ou use "Adicionar foto" no site.
  As fotos enviadas pelo site vão para a mesma pasta e podem ser apagadas pelo X no site. As que vocês colocarem direto no Drive só saem pelo Drive.
- **Trocar a senha:** edite `SENHAS`. Para obrigar todo mundo a digitar de novo, apague a propriedade `SEGREDO`.
- **Trava:** 10 senhas erradas seguidas bloqueiam a entrada por 1 hora.
- **Mudou o script?** Use **Implantar → Gerenciar implantações → lápis → Versão: Nova versão**. Assim o endereço não muda.

## Atualização: textos da história no Google (faça uma vez)
1. No Apps Script, abra `Código.gs`, apague tudo e cole de novo o `nuvem/Code.gs` inteiro.
2. Abra `Conteudo.gs`, apague tudo e cole de novo o `nuvem/Conteudo.gs` inteiro (agora tem os textos da história).
3. Salve → **Implantar → Gerenciar implantações → lápis → Versão: Nova versão → Implantar**. O endereço continua o mesmo.

## Atualizar pelo computador (clasp, já configurado)
Esta pasta está ligada ao projeto "Nosso site" (`.clasp.json`). Para enviar mudanças de `Code.gs`/`Conteudo.gs`:
```
cd nuvem
clasp push --force
clasp create-version "o que mudou"
clasp update-deployment AKfycbzBguqKRJwaWEnC1-WTo_9gO1ewqXqKo58v_qd5747JZVImpi0kxvczDpz__YMBwG3B -V <número da versão criada>
```
O endereço do site continua o mesmo. Não use "Nova implantação" no Apps Script (isso cria outro endereço).

## Vídeo e conversas (ficam no Drive, não no GitHub)
As pastas **Videos** e **Conversas** ficam **ao lado** da pasta Fotos (mesma pasta-mãe no Drive).

**Vídeo**
1. Envie o vídeo (o original está em `video-original/`) para a pasta **Videos**.
2. No arquivo do vídeo: **Compartilhar → Acesso geral → "Qualquer pessoa com o link"** (precisa disso para tocar no site).
   O link do vídeo não está no código: o site só recebe o código dele depois da senha do site.
3. Leva até 10 minutos para o site enxergar (o Drive também precisa processar o vídeo).

**Conversas (cifradas com uma senha só de vocês)**
1. No terminal, dentro da pasta `nuvem`, rode `node cifrar-conversas.mjs`.
2. Crie a senha das conversas: **diferente** da senha do site, com 16+ caracteres. O melhor: 4 ou 5 palavras
   aleatórias (ex.: um estilo como "janela abacaxi trovão bicicleta", mas invente a sua). Digite duas vezes. Ela não aparece na tela e não é salva.
3. Sai o arquivo `visualizador-conversas/conversas.cifrado.json`. Envie para a pasta **Conversas** do Drive (deixe **Restrito**).
4. No site, o botão **Nossas conversas** aparece depois que ela vê a história até o fim. Ele pede essa senha.
   A conversa é aberta só no celular dela e não fica salva no aparelho.
5. **Guarde a senha** (num gerenciador de senhas ou papel). Sem ela, ninguém abre o arquivo, nem vocês, nem o Claude.
   Se perder, é só rodar o passo 1 de novo com uma senha nova e trocar o arquivo no Drive.
