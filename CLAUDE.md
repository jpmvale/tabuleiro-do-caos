# tabuleiro-do-caos — guia para o Claude Code

Tabuleiro do caos: jogo de tabuleiro multiplayer no navegador, de 3 a 10 jogadores, com minigames entre
as rodadas (Node + `ws` no servidor, canvas 2D no cliente, sem build). Mesmo padrão do `jpmvale/tiro` e do
`jpmvale/assassino`. O que o jogo tem: [`README.md`](README.md).

1. Idioma: código, comentários, commits e conversa em pt-BR. Commits `tipo: frase`.
2. `shared/` roda nos dois lados (regras, tabuleiro, simulação dos minigames) e não pode tocar DOM.
3. O servidor decide tudo: ordem, dado, movimento, estrelas, baú, itens e o minigame. O cliente só pede
   (`roll`, `item`, `buy`, `jump`) e desenha.
4. Inspirado no gênero "party game de tabuleiro", mas original: nada de nomes, arte, personagens ou
   minigames copiados de jogo existente.
5. Minigame novo: simulação pura em `shared/<id>.js` registrada em `shared/minigames.js` (criar, passo, entrada,
   classificação, foto e bot),
   desenho em `client/draw.js`, e um teste de duração/equilíbrio em `tools/regras.js` (alvo 30 a 90 s).
6. Antes de entregar: `npm run check && npm test`. Mexeu no visual: `node tools/fotos.js /tmp/fotos`.
7. Produção (quando ligada): push na `main` com CI verde publica sozinho se `DEPLOY_ENABLED=true`, no molde
   do assassino. Contrato: `GET /api/health` com `{"status":"ok","version":"<sha>"}` e a raiz `/` em 200.
