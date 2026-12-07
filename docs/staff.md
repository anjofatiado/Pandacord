# Painel staff

O painel staff fica em **`/staff`** (não aparece no menu do site —
só quem conhece o endereço chega lá). Ele é para quem administra o
Pandacord: ver o estado da API, gerenciar os bans do aplicativo e
setar as badges dos usuários.

## Proteção: STAFF_TOKEN

Os endpoints do painel (`/api/staff/*`) usam um token simples via
variável de ambiente **`STAFF_TOKEN`** no servidor. Nenhum token
fica no código.

- Com `STAFF_TOKEN` definido: cada requisição precisa do header
  `Authorization: Bearer <token>` ou `X-Staff-Token: <token>`.
  Sem token (ou com token errado): **401**.
- Sem `STAFF_TOKEN` definido: os endpoints funcionam sem token,
  mas o painel mostra um aviso bem visível de que está **ABERTO** e
  que é preciso definir o `STAFF_TOKEN`.

No painel, o token é digitado no campo "Token de staff" e fica só na
memória da aba (não é salvo em `localStorage`).

Exemplo (produção):

```sh
STAFF_TOKEN=um-token-longo-e-aleatorio node dist-server/server.js
```

## O que o painel mostra

- **Status da API e do GitHub** (`GET /api/diagnostics`): versão do
  site, repositório, tempo no ar, se o GitHub está alcançável,
  quantos plugins próprios e quantos bans existem. Tudo lido do
  estado real do servidor — nada é inventado.
- **Versão/release atual** (`GET /api/releases/latest`) e a lista de
  plugins próprios (`GET /api/plugins`).
- **Banimentos do aplicativo**: usuários e IPs com motivo, data e
  quem baniu; adicionar e remover bans (grava de verdade em
  `web/data/bans.json`). Quem é banido perde as badges e os
  serviços do Pandacord (a API passa a devolver 403).
- **Badges dos usuários**: carregar um usuário pelo ID do Discord,
  ver as badges dele, adicionar, remover e salvar. As badges são
  servidas por `GET /api/client/profiles/:id/badges` e exibidas no
  perfil pelo plugin PandaBadges.

## Badges: como funciona

Não existe um catálogo fixo de badges no Pandacord. Cada badge é
definida pela staff, com:

| Campo | Regra |
| --- | --- |
| `id` | letras, números, `_` ou `-`, até 80 caracteres, único no perfil |
| `name` | até 200 caracteres |
| `description` | até 200 caracteres |
| `icon` | `data:image/webp;base64,...` (obrigatório nesse formato) |

O formato do ícone é exigido porque é o único que o cliente
PandaBadges aceita (ele descarta qualquer outro formato em
silêncio). No painel, dá para enviar um arquivo de imagem
(PNG/JPG) que é convertido para WebP no navegador, ou colar um
data URI WebP direto, com pré-visualização.

As badges ficam em `web/data/profiles.json`, com `revision`
incrementada a cada gravação (o cliente usa a revisão para saber se
o perfil mudou). O layout (ordem e badges ocultas) é publicado pelo
próprio dono do perfil, no editor dentro do Discord — o painel só
exibe o layout quando ele existe.

> Atenção: o cliente desktop do PandaBadges ainda busca as badges na
> URL antiga do ByaFlux (`https://byaflux.discloud.dev`, em
> `mod/src/pandacordplugins/pandaBadges/native.ts`). A API do site já
> serve as badges, mas o mod só vai buscá-las aqui quando o `mod/`
> for atualizado para a URL da API do Pandacord.

## Log de moderação

O log de moderação do PandaAutoMod **não fica no servidor**: ele
fica no computador de quem usa o Discord, no DataStore do cliente
(chave `pandaautomod-log-v1`). O painel é honesto sobre isso — ele
não inventa um log. O registro de moderação que o servidor conhece
é a lista de banimentos do aplicativo: quem é banido pelo
PandaAutoMod entra em `web/data/bans.json`, perde as badges e os
serviços, e vê a tela de conta suspensa ao abrir o Discord.

## Referência: ByaFlux

O sistema de badges foi inspirado no ByaFlux
(`https://github.com/ByaFlux/byaflux`, licença **GPL-3.0**): o
formato de perfil que o cliente espera
(`{ profileId, badges[], layout, revision }`) e o fluxo do editor de
layout são os mesmos. O código foi implementado do zero no servidor
web do Pandacord — nenhum código do ByaFlux foi copiado. O
repositório do ByaFlux não tem servidor web, painel de staff,
automod nem moderação: não havia mais nada de lá para aproveitar
além do formato das badges.
