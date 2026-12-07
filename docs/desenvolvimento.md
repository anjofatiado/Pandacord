# Desenvolvimento

Pré-requisitos gerais: **Node.js >= 24** e **pnpm 12.18.0**
(`package.json` na raiz declara `packageManager: pnpm@12.18.0` e
`engines.node >= 24`). Go e Bun só são necessários nas partes
indicadas abaixo.

```bash
git clone https://github.com/anjofatiado/Pandacord.git
cd Pandacord
pnpm install   # instala as dependências (o postinstall roda scripts/dev.mjs install)
```

## Mod (`mod/`)

```bash
cd mod
pnpm install              # dependências do mod (se ainda não instaladas)
pnpm build                # build do mod (desktop.asar)
pnpm buildStandalone      # build standalone (sem updater)
pnpm buildWeb             # build para web
pnpm watch                # build com watch (desenvolvimento)
pnpm testTsc              # typecheck (tsc --noEmit)
pnpm lint                 # oxlint
pnpm test                 # buildStandalone + testTsc + lint + fmt + generatePluginJson
```

Na raiz do repo também funcionam: `pnpm build` (build do mod com
updater desativado), `pnpm typecheck` e `pnpm inject` / `pnpm uninject`
/ `pnpm repair` (instala/desinstala/repara o mod no Discord usando o
instalador local).

A lista de plugins próprios é gerada a partir das pastas de
`mod/src/pandacordplugins/`:

```bash
pnpm generatePandacordPluginJson   # gera a lista dos plugins próprios
```

## Instalador desktop (`installer/`)

Go 1.26.2 (ver `installer/go.mod`). O módulo é `equilotl`.

```bash
cd installer
make build        # compila (GUI ou CLI conforme as flags do Makefile)
go vet ./...      # verificação estática
go test ./...     # testes (quando houver)
```

O `Makefile` aceita `GUI=1` (interface gráfica, precisa de CGO),
`PLATFORM`/`ARCH` e `VERSION` (padrão: última tag git). Sem GUI, o
build gera a CLI (`TAGS=cli`). Saídas em `installer/build/`.

## Site e API (`web/`)

Node >= 20 (ver `web/package.json`, `engines.node >= 20`).

```bash
cd web
pnpm install
pnpm dev          # Vite na porta 5173 + servidor com watch (proxy /api -> localhost:3000)
pnpm typecheck    # tsc do servidor e do cliente
pnpm build        # tsc + vite build (gera dist/ e dist-server/)
pnpm test         # node --test test/*.test.mjs (roda o build antes)
pnpm start        # node dist-server/server.js (porta 3000 por padrão)
```

Variáveis de ambiente do servidor (ver `web/src/server.ts`):

| Variável | Padrão | O que faz |
|---|---|---|
| `PORT` | `3000` | Porta do servidor |
| `HOST` | `0.0.0.0` | Host do servidor |
| `PANDACORD_REPOSITORY` | lido de `brand.json` | Repositório no GitHub |
| `GITHUB_TOKEN` | (vazio) | Token para ler o repo privado — sem ele, as rotas de releases devolvem 502 |
| `PANDACORD_DATA_DIR` | `web/data` | Onde ficam `stats.json` e `bans.json` |

## CLI em Go (`tools/pandacord/`)

Go 1.22, só biblioteca padrão (sem dependências externas).

```bash
cd tools/pandacord
go build -o pandacord .   # compila
make build                # mesmo, via Makefile
make test                 # go test ./...
make vet                  # go vet ./...
```

Ver `tools/pandacord/README.md` para a lista de comandos.

## Mobile nativo (`mobile-native/`)

Precisa do [Bun](https://bun.sh).

```bash
cd mobile-native
bun i
bun run build   # gera dist/pandacord.js
bun run serve   # serve dist/pandacord.js em http://<ip>:4040/pandacord.js
```

## Manager Android (`mobile-manager/`)

Kotlin (baseado no KettuManager). O build é feito pelo CI — ver
`.github/workflows/mobile-manager.yml`. Não há build local documentado
neste repo; a publicação é por disparo manual do workflow. Ver
`releases.md`.

## Testes

| Parte | Comando | O que cobre |
|---|---|---|
| mod | `pnpm --dir mod testTsc` | Typecheck do mod |
| mod | `pnpm --dir mod test` | Suite completa (build, typecheck, lint, fmt, lista de plugins) |
| web | `pnpm --dir web test` | Testes da API e das rotas (node --test) |
| CLI Go | `make test` em `tools/pandacord` | Testes unitários da CLI |
| automod | `npx tsx src/pandacordplugins/pandaAutoMod/detector.test.ts` (a partir de `mod/`) | Bateria de treino do PandaAutoMod |

O CI (`.github/workflows/ci.yml` e `test.yml`) roda essas
verificações a cada push/PR. Antes de abrir PR, rode ao menos o
typecheck e os testes da parte que você mexeu.
