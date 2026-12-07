# Deploy

> Publicado em `https://tabuleiro-do-caos.imp-software.cloud` (07/12/2026). O id do app na VPS é `caos`.

Mesmo arranjo do tiro e do brasa: um container, `caos-api`, serve a página, os módulos do
cliente e o WebSocket das salas (`/ws`). O Caddy compartilhado da VPS faz o TLS e repassa tudo para
ele. Guia geral: `vps-infra/docs/guia-novo-projeto.md`.

| Peça | Onde |
|---|---|
| Fonte na VPS | `~/apps/caos`, clone por HTTPS (o repositório é público, sem deploy key) |
| Stack | `docker-compose.prod.yml` (autônomo, sem base) |
| Container | `caos-api`, só na rede `edge`, nenhuma porta no host, `USER node`, `tini` como PID 1 |
| Imagem | `ghcr.io/jpmvale/tabuleiro-do-caos:<sha curto>` (pacote privado) |
| Estado | **nenhum**: salas e rodadas na memória |
| Segredos | nenhum: não há `.env` de produção |
| Roteamento | bloco `tabuleiro-do-caos.imp-software.cloud` no `vps-infra/caddy/Caddyfile` (sem `csp_em_vigor`: o app manda a própria CSP com nonce) |
| Esteira | `ci.yml` → `deploy.yml` → `~/bin/deploy.sh caos <sha>` por chave com forced command |
| Backup | não há (nada durável no servidor) |
| Sondas | interna (`metrica-sonda.sh caos`) e externa (Synthetic Monitoring) |

Contrato: `GET /api/health` → `{"status":"ok","version":"<sha>"}` e a raiz `/` em 200.

## Variáveis

`PORT` (3000 na imagem), `CAOS_VERSION` (sha, vai no health), `ALLOWED_ORIGIN` (origem aceita
no WebSocket), `TRUST_PROXY=1` (lê o IP do `X-Forwarded-For` do Caddy), `MAX_PER_IP` (10 conexões),
`MAX_ROOMS` (40), `MAX_CLIENTS` (400). `TEMPO` e `MG_SEC` existem só para os
testes.

## Primeira publicação (passo a passo)

Na VPS (usuário `deploy`):

1. DNS: registro A `tabuleiro-do-caos` → `187.77.242.128` no painel da Hostinger. Esperar resolver **na VPS**.
2. (repositório público: sem deploy key)
3. `git clone https://github.com/jpmvale/tabuleiro-do-caos.git ~/apps/caos`.
4. Do `vps-infra`: `bin/deploy.sh`, `bin/checkup-apps.conf`, `caddy/Caddyfile` (validar antes) e
   `crontab` (sonda). Recarregar o Caddy.

Na máquina de desenvolvimento:

5. Chave do Actions: `ssh-keygen -t ed25519 -f ~/.ssh/id_caos_deploy -C github-actions-caos@imp-software.cloud -N ''`,
   a `.pub` no `~/.ssh/authorized_keys` da VPS com `command="/home/deploy/bin/deploy.sh",no-agent-forwarding,no-port-forwarding,no-pty,no-X11-forwarding,no-user-rc`.
6. Secrets do repositório: `VPS_HOST`, `VPS_DEPLOY_KEY` (a privada do passo 5) e `VPS_HOST_KEY`
   (`ssh-keyscan -t ed25519 <host>`, a mesma linha usada no tiro).
7. Variável `DEPLOY_ENABLED=true` (o `deploy.yml` exige também no disparo manual) e Actions →
   Deploy → Run workflow. Conferir o checklist da §12 do guia.
8. Depois do primeiro acesso: `fail2ban-client reload caddy-login; fail2ban-client reload caddy-abuso`.
9. Sonda externa: `grafana/criar-sondas-externas.py` (o `caos` em `NOVOS`).

