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
  `/api/client/profiles/*`: 120/min). Acima do limite, **429**
  `{ "error": "Muitas requisições." }`.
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
`linux-arm64`, `android`, `asar`. Sem token e com repo privado: **502**.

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

### `GET /api/client/profiles/:id/badges`

Usada pelo PandaBadges. `:id` é o ID do Discord (17 a 20 dígitos).
Resposta atual: `{ "profileId": "...", "badges": [], "layout": null, "revision": 0 }`.
Usuário banido do aplicativo: **403**
`{ "error": "Este usuário está banido do Pandacord." }`. IPs banidos:
**403** em todas as rotas `/api/client/*`.

### Rotas de badge-layout

Qualquer caminho começando com `/api/client/badge-layout` devolve
**501**: `{ "error": "O editor de layout de badges ainda não está disponível nesta API." }`.

### Qualquer outra rota `/api/*`

**404** `{ "error": "Rota não encontrada." }`.

## Rotas do site (não são API)

O servidor serve o `index.html` nas rotas SPA `/`, `/downloads`,
`/plugins` e `/sobre` (o roteador é no cliente, com History API).
Qualquer outro caminho sem arquivo correspondente devolve **404**
(ou a página `404.html`, se existir em `dist/`/`public/`).

## Arquivos de dados

- `web/data/stats.json` — contadores de downloads/instalações.
  Escrito pelo servidor.
- `web/data/bans.json` — banimentos do aplicativo
  (`{ "users": [...], "ips": [...] }`). Editado só pelos responsáveis
  pelo projeto, à mão ou por PR. **O mod nunca escreve aqui** — só lê
  via `GET /api/bans`. Ver `automod.md`.
- `PANDACORD_DATA_DIR` muda o diretório desses dois arquivos.
