# Pedro & Nice — Game Room

Frontend próprio, pronto para hospedagem na Vercel. Os três jogos e o layout são os mesmos da versão original. A Vercel encaminha exclusivamente a API de partidas para o servidor online existente, preservando sincronização, salas e placar. A URL exibida aos jogadores é a URL da Vercel.

## Publicar na Vercel

1. Extraia o ZIP.
2. Crie um novo repositório GitHub (por exemplo, `pedro-nice`).
3. Envie o conteúdo da pasta extraída para a raiz do repositório, incluindo `vercel.json`, `package.json`, `public/` e `src/`.
4. Abra https://vercel.com/new, importe o repositório e escolha o nome de projeto `pedroenice` (se disponível).
5. O arquivo `vercel.json` configura a pasta `public` e o encaminhamento da API. Não é necessário banco de dados adicional para esta versão, nem configurar chaves.
6. Clique em Deploy. Abra o endereço fornecido pela Vercel, crie uma sala e envie o link de convite ao segundo jogador.

### Alternativa por terminal

Na pasta extraída, execute `npx vercel --prod`. Entre na sua conta Vercel quando solicitado e confirme a criação de um novo projeto.

### Editar o código

O frontend está em `src/`. Os arquivos estáticos em `public/` já foram compilados. Para alterar o frontend, execute `npm install` e `npm run build` antes de publicar novamente.

### Dependência do multiplayer

O único serviço externo necessário nesta versão é a API já publicada em https://pedro-nice-game-room.pebblymaxim4.chatgpt.site/api/game. Não despublique o site original: ele mantém o banco de dados e a lógica das salas. O endereço público na Vercel somente será confirmado após o deploy na sua conta.
