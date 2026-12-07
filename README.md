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
`ALLOWED_ORIGIN`, `CAOS_VERSION` (vai no `/api/health`). Para testes: `MINIGAME` (fixa um minigame), `TABULEIRO` (no `tools/smoke.js` e no `tools/fotos.js`), `TEMPO` (multiplica todas as esperas,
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
- **Tabuleiros** (o anfitrião escolhe na sala de espera):
  - **Grande Cruzamento**: 169 casas, um anel por fora e seis trilhas cortando o meio que se cruzam em
    15 cruzamentos.
  - **Pântano Torto**: 147 casas em trilhas tortas de lama entre lagos de contorno irregular, casas em forma
    de pedra e 8 cruzamentos (Trilha do lodo, Ponte podre, Brejo, Vau dos sapos, Raiz velha).
  Em cada cruzamento (✚) quem está andando escolhe por onde seguir (botões ou teclas 1, 2, 3; se o tempo
  acabar, segue a primeira). As trilhas têm sentido único (setinhas no chão). A câmera segue quem está
  jogando; arraste para olhar em volta, use a roda para aproximar e **M** ou o botão **Mapa** para ver tudo.
- **Casas**: azul +3 ⭐ · vermelha −3 ⭐ · item (ganha um, até 3 na mochila) · sorte (achou estrelas,
  perdeu estrelas, festa para todos, troca de lugar com alguém, o baú foge, presente).
- **Itens**: 🎲 Dado duplo (dois dados somados) · 🍄 Turbo (+4 no dado) · 🧤 Luva do ladrão (rouba até
  6 ⭐ de alguém) · 🪞 Espelho (troca de lugar com alguém).
- **Minigame** no fim de cada rodada, de um saco embaralhado (todos saem antes de repetir). Prêmio por colocação: 10, 7, 5, 4, 3, 2, 1, 1 ⭐; o 1º ainda ganha
  um item. Empate divide a colocação.
- **Fim**: depois das rodadas escolhidas (3, 5, 10 ou 15), vence quem tiver mais troféus; empate vai
  para quem tiver mais estrelas.
- **Peças**: cada um escolhe um bicho (no lobby ou na sala de espera); dois na mesma sala não repetem.
- Quem sai no meio da partida é substituído por um bot até o fim. Quem chega no meio assiste e entra na
  próxima partida.

## Minigames

Um por rodada, tirado de um saco embaralhado: todos saem antes de algum repetir, e entre duas vezes do mesmo passam pelo menos metade dos outros. Todos de 30 a 90 s, para 3 a 10 pessoas, com bots.

- **Corredor**: cada um na sua raia, os mesmos obstáculos para todos, cada vez mais rápido. Pule com
  Espaço, ↑, clique ou toque. O último de pé vence.
- **Bomba-relógio**: arena com pilares. Encostar em alguém passa a bomba; quem estiver com ela quando o
  pavio acaba explode e sai. O último de pé vence.
- **Racha de carrinhos**: corrida vista de cima, 4 voltas, grama que atola. ↑ acelera, ↓ freia, ← → vira
  (ou segure o mouse/dedo para onde quer ir). Acaba 12 s depois do primeiro chegar.
- **Chão que cai**: ladrilhos de gelo fino. Pisou, rachou; pisou de novo num rachado, caiu. Parado também
  cai, e depois de 25 s o chão começa a desabar sozinho. O último de pé vence.
- **Chuva de estrelas**: 40 s juntando estrelas (a dourada vale 3). Sombras avisam onde vai cair bomba:
  quem estiver embaixo fica tonto e perde 2.
- **Rei da colina**: 45 s. Ficar sozinho no círculo dourado soma pontos; dividido, quase nada. O círculo
  troca de lugar (o próximo aparece tracejado). Espaço (ou dois toques) dá um tranco que empurra.
- **Toque no ritmo**: círculos numerados aparecem pela tela e um anel se fecha em cada um; clique (ou Z/X
  com o mouse em cima) quando o anel encosta. Na hora certa vale 300, quase 100, atrasado 50; o combo soma
  bônus e errar zera o combo. Mais pontos em uns 40 s vence.
- **Holofotes**: arena no escuro, vista de cima. Os holofotes acendem 5 s depois do começo e vagam ao acaso
  (com o tempo aparecem mais, crescem e passam a caçar). Ficou 1 s seguido na luz, saiu. A cada 5 s um
  clarão rápido mostra onde todo mundo está. O último no escuro vence.
- **Siga a sequência**: aparece uma sequência de setas; depois cada um repete com setas/WASD ou os botões.
  Cada fase tem uma seta a mais; errou ou demorou, saiu. Quem for mais longe vence.
- **Palco**: notas descem em 4 pistas coloridas até a linha do palco; aperte D F J K (ou 1 2 3 4, setas,
  ou toque na pista) quando a nota chega. Acertos seguidos sobem o multiplicador até ×4; deixar passar ou
  apertar à toa zera. Uns 44 s, a música vai acelerando e ganhando acordes.
- **Banquisa**: todo mundo num bloco de gelo de contorno torto que derrete pelas bordas. O gelo escorrega,
  Espaço (ou dois toques) dá um tranco que empurra. Caiu na água, saiu. O último no gelo vence.
- **Conta-bichos**: 3 rodadas. Aparece qual bicho contar e uma manada atravessa o pasto, misturada com
  outros bichos. Espaço (ou +1) soma, ↓ (ou −1) desfaz. Na mosca vale 10, errou por 1 vale 6, por 2 vale 3.
- **Tinta**: 40 s pintando o chão quadriculado com a sua cor por onde passa (e cobrindo a dos outros).
  Baldes 🪣 pintam uma mancha grande em volta. Mais chão pintado vence.
- **Cofre**: cada um tem uma fila de cofres com senhas de 1 a 100 (diferentes para cada pessoa). Digite e
  aperte Enter: o cofre diz mais alto ou mais baixo. Mais cofres abertos em 40 s vence.
- **Balões**: balões sobem balançando; clique ou toque para estourar. Colorido +1, dourado +3, preto 💀 −2.
  Cada balão é de quem clicar primeiro.
- **Rastro**: cada um é uma risca que não para e deixa rastro; vire com WASD/setas ou deslizando o dedo.
  Bateu em parede, em rastro ou de frente com alguém, saiu. 3 baterias; em cada uma você ganha um ponto por
  quem saiu antes (e o último riscando leva mais um).
- **Conta rápida**: 8 contas de cabeça, cada vez mais difíceis. Digite e Enter: acertou vale 5, mais +3, +2,
  +1 para os três primeiros; errou tira 1 e trava 1 s.
- **Dança dos tocos**: anda-se pela clareira enquanto a música toca; quando ela para, aparecem tocos de
  contorno torto, sempre menos que gente. Quem não sentar sai. Até sobrar um.
- **Caça-pares**: 20 cartas viradas, cada um com o seu baralho embaralhado. Clique em duas: iguais ficam
  abertas. Quem achar os 10 pares primeiro vence; no fim do tempo, conta quantos pares cada um achou.
- **Troncos rolando**: troncos atravessam a clareira, primeiro na horizontal e depois também na vertical,
  cada vez maiores e mais rápidos. Encostou, saiu.
- **Infla e para**: 4 rodadas enchendo um balão de limite escondido (Espaço ou o botão enche, Enter ou Parar
  guarda). Guardou, soma o tamanho; estourou, não soma nada.
- **Labirinto**: todos largam do mesmo canto de um labirinto de cerca viva sorteado; primeiro na 🏁 vence,
  e quem não chegar é classificado pela distância que faltava.
- **Ache o intruso**: 8 rodadas de uma grade de desenhos iguais com um parecido no meio (cada vez mais
  cartas). Os três primeiros a clicar nele ganham 6, 4 e 3; errar tira 1 e trava 1 s.

Andar nas arenas: WASD, setas, ou segurar o mouse/dedo na direção.

## Arquitetura

- `shared/constants.js` regras (estrelas, baú, dado, itens, prêmios, tempos)
- `shared/board.js` os tabuleiros (grafos de casas montados a partir de pontos fixos e trilhas curvas), distâncias, caminho até o baú e sorteio do baú
- `shared/minigames.js` registro dos minigames (todos com a mesma cara: criar, passo, entrada, classificação, foto, bot)
- `shared/corredor.js` (+ `corredor-bot.js`), `bomba.js`, `kart.js`, `chao.js`, `estrelas.js`, `colina.js`, `ritmo.js`,
  `holofotes.js`, `sequencia.js`, `palco.js`, `banquisa.js`, `contagem.js`,
  `tinta.js`, `cofre.js`, `baloes.js`, `rastro.js`, `conta.js`, `tocos.js`,
  `memoria.js`, `troncos.js`, `infla.js`, `labirinto.js`, `intruso.js`: um arquivo por minigame,
  determinístico pela semente; `shared/arena.js` o que as arenas vistas de cima têm em comum
- `server/room.js` a partida: fases `espera → ordem → tabuleiro → minigame → prêmios → … → fim`
- `server/bot.js` bots do tabuleiro (itens, baú) e do minigame (pulam com erro que cresce com a velocidade)
- `client/main.js` rede, lobby, painéis e entrada; `client/draw.js` desenho do tabuleiro e do minigame

## Próximos passos

- Mais tabuleiros, perigos e NPCs entre as rodadas.
- Previsão local do pulo no minigame (hoje o pulo espera o servidor), controles de celular melhores, sons.
- Deploy na VPS no molde do assassino (`docs-tec/deploy.md`).
