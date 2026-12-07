# API do site

O servidor Node (`web/src/server.ts`) serve o site e a API. Porta
padrão **3000** (`PORT`), host padrão `0.0.0.0` (`HOST`). O repositório
consultado é `PANDACORD_REPOSITORY` ou o lido de `brand.json`
(`anjofatiado/Pandacord`).

Base: `http://localhost:3000` em desenvolvimento (o Vite na porta
5173 faz proxy de `/api` para `http://localhost:3000`).

## Regras gerais

- Respostas de sucesso são JSON. Erros também são JSON:
  `{ "error": "mensagem" }`.
- **Cache:** as respostas do GitHub ficam em cache por 10 minutos
  (`config.cacheMs`), com stale de 24h. Rotas com
  `Cache-Control: public, max-age=60` indicam 60s de cache no
  cliente.
- **Rate limit:** algumas rotas limitam requisições por IP (ex.:
  `/api/download/*`: 60/min; `POST /api/client/*`: 20/min;
  `/api/client/profiles/*`: 120/min; escritas do staff: 60/min).
  Acima do limite, **429** `{ "error": "Muitas requisições." }`.
- **Repo privado sem token:** sem `GITHUB_TOKEN`, as rotas que leem o
  GitHub devolvem **502** (`{ "error": "Não foi possível consultar..." }`),
  porque a API do GitHub responde 404 para repositório privado sem
  autenticação. Com o token (leitura do repo), funcionam normalmente.

## Endpoints

### `GET /api/health`

```json
{ "ok": true }
```

### `GET /api/releases/latest`

A release mais recente do GitHub.

```json
{
  "tag": "v0.1.0",
  "name": "Pandacord v0.1.0 ...",
  "notes": "...",
  "publishedAt": "2026-12-06T...",
  "url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
  "assets": [
    {
      "platform": "windows",
      "label": "Windows (instalador)",
      "name": "PandacordInstaller.exe",
      "size": 12345678,
      "download": "/api/download/windows"
    }
  ]
}
```

Plataformas conhecidas: `windows`, `windows-cli`, `linux-x64`,
`linux-arm64`, `android`, `android-manager` (o APK do Pandacord
Manager), `asar`. Sem token e com repo privado: **502**.

### `GET /api/releases?limit=10`

Lista as releases. `limit` é opcional (padrão 10, entre 1 e 100).

```json
[
  {
    "tag": "v0.1.0",
    "name": "Pandacord v0.1.0 ...",
    "publishedAt": "2026-12-06T...",
    "draft": false,
    "prerelease": false,
    "url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0"
  }
]
```

Sem token e com repo privado: **502**.

### `GET /api/changelog`

As notas da release mais recente.

```json
{
  "tag": "v0.1.0",
  "name": "Pandacord v0.1.0 ...",
  "body": "...",
  "publishedAt": "2026-12-06T...",
  "url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0"
}
```

Sem token e com repo privado: **502**.

### `GET /api/plugins`

Lista os plugins próprios, lidos direto do código em
`mod/src/pandacordplugins/` (o `name` e o `description` de cada
`definePlugin({ ... })`, ordenados por nome em pt-BR).

```json
{
  "count": 17,
  "plugins": [
    { "id": "pandaBadges", "name": "PandaBadges", "description": "..." }
  ]
}
```

Pastas começadas com `_` são ignoradas. Em caso de erro ao ler: **502**.

### `GET /api/bans`

Lista pública de banimentos do aplicativo, lida de
`web/data/bans.json`. **Os IPs nunca são expostos** — só a contagem
(IP é dado pessoal e a lista é pública).

```json
{
  "users": [],
  "ips": 0
}
```

`users` é a lista de usuários banidos (com os campos registrados no
`bans.json`); `ips` é só o número de IPs banidos.

### `GET /api/stats`

Contadores do site (desde o início do processo do servidor).

```json
{
  "downloads": 12,
  "byPlatform": { "windows": 10, "android": 2 },
  "installs": 5,
  "since": "2026-12-07T00:00:00.000Z"
}
```

### `GET /api/download/<platform>`

Redireciona (**302**) para o `browser_download_url` do asset no
GitHub e conta o download nas estatísticas.

- Plataforma desconhecida: **404**
  `{ "error": "Plataforma desconhecida: plan9.", "platforms": [...] }`
  (com a lista de plataformas válidas).
- Asset não publicado para a plataforma: **404**
  `{ "error": "Arquivo não encontrado para esta plataforma." }`
- Sem token e com repo privado: **502**.

### `POST /api/client/install` e `POST /api/client/open`

Usadas pelo instalador (e pelo mod) para reportar instalações e
aberturas. Corpo JSON validado (`validReport`); dados inválidos: **400**.
Resposta: `{ "ok": true }`. IPs banidos recebem **403** em todas as
rotas `/api/client/*`.

### `GET /api/diagnostics`

Diagnóstico interno do servidor (para quem mantém o projeto).

```json
{
  "version": "0.1.1",
  "repository": "anjofatiado/Pandacord",
  "startedAt": "2026-12-07T00:00:00.000Z",
  "uptimeSeconds": 3600,
  "github": { "reachable": true, "status": 200, "error": null, "checkedAt": "..." },
  "plugins": { "count": 17, "error": null },
  "bans": { "users": 0, "ips": 0 },
  "staffAuthEnabled": false
}
```

`github.reachable` é uma checagem ao vivo (5s de timeout) e nunca
derruba o endpoint: se o GitHub estiver fora do ar, vem
`reachable: false` com o erro em `error`. `version` é lida do
`web/package.json`.

### `GET /api/staff/bans`, `POST /api/staff/bans`, `DELETE /api/staff/bans/:type/:id`

Gerenciamento dos bans do aplicativo (painel staff, ver
`docs/staff.md`). Protegidos por `STAFF_TOKEN` quando a variável
está definida (header `Authorization: Bearer <token>` ou
`X-Staff-Token`); sem ela, funcionam abertos e devolvem
`authEnabled: false`. O `GET` devolve os IPs completos (é um
endpoint de staff, não público). O `POST` recebe
`{ "type": "user"|"ip", "id": "...", "reason": "..." }` e grava em
`web/data/bans.json` (201; 409 se já banido; 400 se o ID/IP for
inválido). O `DELETE` recebe `type=user|ip` e o id (200; 404 se não
houver ban).

### `GET /api/staff/profiles`, `GET|PUT|DELETE /api/staff/profiles/:id/badges`

Gerenciamento das badges dos usuários (painel staff, ver
`docs/staff.md`). Mesma proteção por `STAFF_TOKEN` do staff. O `PUT`
substitui a lista de badges do usuário e grava em
`web/data/profiles.json`, incrementando `revision` a cada gravação.
Cada badge é `{ "id", "name", "description", "icon" }` e o ícone
precisa ser `data:image/webp;base64,...` — o formato que o cliente
PandaBadges aceita; outro formato é recusado com 400 (o cliente
descartaria a badge em silêncio). Máximo de 128 badges por perfil.
O `GET /api/staff/profiles` lista os perfis com contagem de badges
e revisão.

### `GET /api/client/profiles/:id/badges`

Usada pelo PandaBadges. `:id` é o ID do Discord (17 a 20 dígitos).
Devolve as badges registradas pela staff em
`web/data/profiles.json` (ou lista vazia, se o usuário não tiver
badges): `{ "profileId": "...", "badges": [...], "layout": null, "revision": 0 }`.
Usuário banido do aplicativo: **403**
`{ "error": "Este usuário está banido do Pandacord." }`. IPs banidos:
**403** em todas as rotas `/api/client/*`.

> Atenção: o cliente desktop do PandaBadges (`mod/src/pandacordplugins/pandaBadges/native.ts`
> e `layout-native.ts`) ainda aponta para a URL antiga do ByaFlux
> (`https://byaflux.discloud.dev`). A API do site já serve as badges,
> mas o mod só vai buscá-las aqui quando o `mod/` for atualizado para
> a URL da API do Pandacord.

### Rotas de badge-layout

Qualquer caminho começando com `/api/client/badge-layout` devolve
**501**: `{ "error": "O editor de layout de badges ainda não está disponível nesta API." }`.

### Qualquer outra rota `/api/*`

**404** `{ "error": "Rota não encontrada." }`.

## Rotas do site (não são API)

O servidor serve o `index.html` nas rotas SPA `/`, `/downloads`,
`/plugins`, `/sobre` e `/staff` (o roteador é no cliente, com
History API). As rotas SPA também valem com barra final
(`/downloads/` é `/downloads`). Qualquer outro caminho sem arquivo
correspondente devolve **404** (ou a página `404.html`, se existir
em `dist/`/`public/`).

## Logs estruturados

Cada requisição gera uma linha JSON no stdout:

```json
{"ts":"2026-12-07T00:00:00.000Z","level":"info","msg":"request","method":"GET","path":"/api/health","status":200,"ms":2}
```

Avisos (ex.: arquivo de dados ilegível) e erros internos usam
`level: "warn"` e `"error"` com o mesmo formato.

## Arquivos de dados

- `web/data/stats.json` — contadores de downloads/instalações.
  Escrito pelo servidor.
- `web/data/bans.json` — banimentos do aplicativo
  (`{ "users": [...], "ips": [...] }`). Editado só pelos responsáveis
  pelo projeto, à mão, por PR ou pelo painel staff. **O mod nunca escreve aqui** — só lê
  via `GET /api/bans`. Ver `automod.md`.
- `web/data/profiles.json` — badges dos usuários
  (`{ "profiles": { "<id>": { "profileId", "badges": [...], "layout", "revision", "updatedAt" } } }`).
  Escrito pelo servidor via painel staff (`PUT /api/staff/profiles/:id/badges`) e lido
  pelo PandaBadges via `GET /api/client/profiles/:id/badges`. Ver `docs/staff.md`.
- `PANDACORD_DATA_DIR` muda o diretório desses arquivos.
