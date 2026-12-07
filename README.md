# Tabuleiro do caos — estrelas, baús e traição entre amigos

Jogo de tabuleiro multiplayer no navegador, de **3 a 10 jogadores** (complete com bots). Original,
inspirado nos party games de tabuleiro: anda no tabuleiro, junta estrelas, abre baús para ganhar troféus
e disputa um minigame no fim de cada rodada.

## Rodar

```bash
npm install
npm start            # http://localhost:8080
```
Abra em duas abas (ou em dois computadores na mesma rede). Para testar sozinho: **Criar sala**, e na
sala de espera **+ bot** até ter 3 ou mais, depois **Começar**. O link `/?sala=CODIGO` entra direto.

Variáveis: `PORT` (8080), `MAX_ROOMS` (40), `MAX_CLIENTS` (400), `MAX_PER_IP` (10), `TRUST_PROXY`,
`ALLOWED_ORIGIN`, `CAOS_VERSION` (vai no `/api/health`). Para testes: `MINIGAME` (fixa um minigame), `TEMPO` (multiplica todas as esperas,
`0.05` = 20× mais rápido) e `MG_SEC` (corta o minigame).

Testes: `npm run check` (sintaxe) e `npm test` (regras puras e o servidor de verdade jogando uma partida
inteira de 3 rodadas com duas pessoas e bots). `node tools/fotos.js /tmp/fotos` tira prints com um Chromium.

## Regras

- Cada um começa com **35 ⭐**. Abrir o **baú** custa **40 ⭐** e dá **1 🏆 troféu**. Depois de aberto, o
  baú foge para outra casa longe dali.
- **Ordem**: na primeira rodada todo mundo rola o dado (do maior para o menor, empate na sorte). Nas
  seguintes, a ordem é a classificação do minigame anterior.
- **Seu turno**: use **1 item** (opcional) e role o **dado de 0 a 9**. A **luz dourada** mostra o caminho
  até o baú. Passou pelo baú com 40 ⭐? Escolha se abre. O tempo de decidir é limitado; se acabar, o dado
  rola sozinho (e o baú é aberto, se der).
- **Tabuleiro**: grande (169 casas), com um anel por fora e seis trilhas cortando o meio (Avenida, Descida,
  Mirante, Vale e as duas Ladeiras) que se cruzam em 15 cruzamentos (✚). Em cada cruzamento quem está
  andando escolhe por onde seguir (botões ou teclas 1, 2, 3; se o tempo acabar, segue a primeira). As
  trilhas têm sentido único (setinhas no chão). A câmera segue quem está jogando; arraste para olhar em
  volta, use a roda para aproximar e **M** ou o botão **Mapa** para ver o tabuleiro inteiro.
- **Casas**: azul +3 ⭐ · vermelha −3 ⭐ · item (ganha um, até 3 na mochila) · sorte (achou estrelas,
  perdeu estrelas, festa para todos, troca de lugar com alguém, o baú foge, presente).
- **Itens**: 🎲 Dado duplo (dois dados somados) · 🍄 Turbo (+4 no dado) · 🧤 Luva do ladrão (rouba até
  6 ⭐ de alguém) · 🪞 Espelho (troca de lugar com alguém).
- **Minigame** no fim de cada rodada, sorteado sem repetir o anterior. Prêmio por colocação: 10, 7, 5, 4, 3, 2, 1, 1 ⭐; o 1º ainda ganha
  um item. Empate divide a colocação.
- **Fim**: depois das rodadas escolhidas (3, 5, 10 ou 15), vence quem tiver mais troféus; empate vai
  para quem tiver mais estrelas.
- Quem sai no meio da partida é substituído por um bot até o fim. Quem chega no meio assiste e entra na
  próxima partida.

## Minigames

- **Bomba-relógio**: arena vista de cima com pilares. Alguém começa com a bomba; encostar em outro passa
  a bomba (quem acabou de passar não recebe de volta na hora). Quando o pavio acaba, quem estiver com ela
  explode e sai, e uma bomba nova vai para alguém ao acaso. O último de pé vence. Ande com WASD, setas ou
  segurando o mouse/dedo na direção. O pavio se ajusta ao número de jogadores para a partida ficar perto de 80 s.
- **Racha de carrinhos**: corrida vista de cima numa pista fechada, 4 voltas. ↑ acelera, ↓ freia, ← → vira
  (ou segure o mouse/dedo para onde quer ir). Fora do asfalto o carrinho atola na grama. A corrida acaba
  12 s depois do primeiro chegar; quem não chegou fica pela distância percorrida.
- **Corredor**: cada um na sua raia, os mesmos obstáculos para todos, cada vez mais rápido. Pule com
  Espaço, ↑, clique ou toque. O último de pé vence (até 75 s; quem ainda estiver vivo empata em 1º).

## Arquitetura

- `shared/constants.js` regras (estrelas, baú, dado, itens, prêmios, tempos)
- `shared/board.js` o tabuleiro (grafo de casas montado a partir de pontos fixos e trilhas), distâncias, caminho até o baú e sorteio do baú
- `shared/minigames.js` registro dos minigames (todos com a mesma cara: criar, passo, entrada, classificação, foto, bot)
- `shared/corredor.js` + `shared/corredor-bot.js` Corredor; `shared/bomba.js` Bomba-relógio; `shared/kart.js` Racha de carrinhos (determinísticos pela semente)
- `server/room.js` a partida: fases `espera → ordem → tabuleiro → minigame → prêmios → … → fim`
- `server/bot.js` bots do tabuleiro (itens, baú) e do minigame (pulam com erro que cresce com a velocidade)
- `client/main.js` rede, lobby, painéis e entrada; `client/draw.js` desenho do tabuleiro e do minigame

## Próximos passos

- Mais minigames (a ideia é chegar a uns 6 a 8 para variar bastante).
- Mais de um tabuleiro, perigos e NPCs entre as rodadas.
- Previsão local do pulo no minigame (hoje o pulo espera o servidor), controles de celular melhores, sons.
- Deploy na VPS no molde do assassino (`docs-tec/deploy.md`).
