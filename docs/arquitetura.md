# Arquitetura do Pandacord

## Visão geral

O Pandacord tem 6 peças. O **mod** é o coração; o resto existe para
instalar, distribuir e dar suporte a ele.

```
                    ┌──────────────────┐
                    │  GitHub Releases │
                    │  vX.Y.Z / mobile │
                    │  -vX.Y.Z         │
                    └──────┬───┬───────┘
                           │   │
              ┌────────────┘   └──────────────┐
              ▼                               ▼
   ┌───────────────────┐            ┌──────────────────┐
   │  Site + API (web) │            │  Manager Android │
   │  /api/download/*  │            │  (mobile-manager)│
   └───────┬───────────┘            └──────┬───────────┘
           │                               │
           ▼                               ▼
   ┌───────────────────┐            ┌──────────────────┐
   │ Instalador (Go)   │            │ Discord oficial  │
   │ desktop / CLI     │            │ + bundle         │
   └───────┬───────────┘            └──────────────────┘
           ▼
   ┌───────────────────┐
   │  Mod (mod/)       │◄── plugins próprios
   │  desktop.asar     │    (pandacordplugins/)
   └───────────────────┘
```

## 1. O mod (`mod/`)

TypeScript, baseado no Vencord e no Equicord (ver `UPSTREAM.json` na
raiz). O build gera o `desktop.asar`, que o instalador injeta no
Discord desktop.

- `mod/src/plugins/` — plugins do Vencord (mais de 200). Não mexer
  em `equicordplugins/` (pasta de terceiros, excluída do build).
- `mod/src/pandacordplugins/` — os 17 plugins próprios do Pandacord
  (ver `plugins.md`). A lista é gerada automaticamente a partir das
  pastas (`pnpm generatePandacordPluginJson`).
- O mod também tem builds para web (`buildWeb`) e o `buildStandalone`
  (sem updater).

## 2. O instalador desktop (`installer/`)

Go (módulo `equilotl`, Go 1.26.2), com interface gráfica (giu/imgui)
e versão CLI. Ele:

1. Encontra as instalações do Discord (Windows, Linux, macOS).
2. Baixa o `desktop.asar` mais recente do GitHub.
3. Injeta o `desktop.asar` no Discord (patch).
4. Pode instalar/desinstalar o OpenAsar.
5. Reporta instalações e aberturas para a API do site
   (`POST /api/client/install`, `POST /api/client/open`).

Saídas do build (ver `.github/workflows/release.yml`): `PandacordInstaller.exe`
(GUI Windows), `PandacordInstallerCli.exe` (CLI Windows),
`PandacordInstallerCli-Linux-x86_64` e `PandacordInstallerCli-Linux-aarch64`.

## 3. O site e a API (`web/`)

Vite + TypeScript. O servidor Node (`web/src/server.ts`, compilado
para `dist-server/`) serve o site e a API.

- **Rotas do site (SPA):** `/`, `/downloads`, `/plugins`, `/sobre`.
  O roteador é no cliente (`web/src/main.ts`, History API); o servidor
  serve o `index.html` nessas rotas e 404 em qualquer outro caminho
  sem arquivo.
- **API:** ver `api.md`. Em resumo: `/api/health`,
  `/api/releases/latest`, `/api/releases`, `/api/changelog`,
  `/api/plugins`, `/api/bans`, `/api/stats`,
  `/api/download/<platform>` (redirect 302 para o GitHub) e as rotas
  `/api/client/*` usadas pelo instalador e pelo PandaBadges.
- **Configuração:** `PORT` (padrão 3000), `HOST` (padrão `0.0.0.0`),
  `PANDACORD_REPOSITORY` (padrão lido de `brand.json`:
  `anjofatiado/Pandacord`), `GITHUB_TOKEN`, `PANDACORD_DATA_DIR`.
- **Cache:** respostas do GitHub ficam em cache por 10 minutos
  (`config.cacheMs`), com stale de 24h.
- **Dados:** `web/data/stats.json` (downloads/instalações) e
  `web/data/bans.json` (banimentos do aplicativo). O mod nunca escreve
  nesses arquivos — só lê `GET /api/bans`.
- **Repo privado:** sem `GITHUB_TOKEN`, as rotas que leem o GitHub
  devolvem **502**, porque a API do GitHub responde 404 para
  repositório privado sem autenticação. Ver `api.md`.

## 4. A CLI em Go (`tools/pandacord/`)

Ferramenta de linha de comando em Go (só biblioteca padrão, sem
dependências externas — compila até offline). Complementa o instalador
com tarefas do dia a dia: `version`, `releases`, `download` (com
verificação SHA256 contra o `SHA256SUMS.txt` da release),
`update check` / `update install`, `doctor`, `serve` (servidor local
que espelha a API do site), `config` e `completion`. Ver o
`tools/pandacord/README.md`.

## 5. O mobile nativo (`mobile-native/`)

Fork do [Kettu](https://codeberg.org/cocobo1/Kettu) (continuação do
Bunny/Vendetta, licença BSD-3-Clause — ver `mobile-native/LICENSE`),
com a marca do Pandacord. O deliverable **não é um APK**: é um bundle
JavaScript (`pandacord.js`) que um loader injeta no app oficial do
Discord (React Native).

- Build local: `bun i` + `bun run build` (gera `dist/pandacord.js`).
- Teste no celular na mesma rede: `bun run serve` (serve o bundle em
  `http://<ip>:4040/pandacord.js`).
- Plugins de desktop **não rodam como estão** no celular — a API do
  Kettu é outra. Na v0.1.0 só o PandaBadges foi portado
  (`pandacord.badges`); ele precisa da URL base da API configurada
  nas configurações do plugin, senão não faz nada.
- Publicação: o workflow `.github/workflows/mobile-native.yml`
  (disparo manual) compila o bundle com bun e publica o `pandacord.js`
  na release `mobile-v<versão>` e na release principal `v<versão>`.

## 6. O Manager Android (`mobile-manager/`)

O **Pandacord Manager** é o instalador do Pandacord para Android
(Kotlin, baseado no KettuManager). Ele baixa o Discord oficial, injeta
o módulo do Pandacord e instala o Discord já modificado (pacote
`com.pandacord.app`).

- O loader baixa o `pandacord.js` mais recente da branch
  `mobile-updates` sempre que o Discord abre (com o bundle embutido
  como reserva se a internet falhar).
- `mobile-manager/loader/` contém os scripts de patch aplicados em CI
  sobre o KettuXposed — não há código do KettuXposed copiado no repo.
- O Manager busca commits, releases e o bundle **sem token**, direto
  na API do GitHub e no link raw. Como o repo é privado, o GitHub
  responde 404 sem autenticação — a lista de commits fica vazia e o
  aviso de atualização não funciona. Deixar o repo público resolve;
  manter privado exige suporte a token dentro do Manager.
- Publicação: o workflow `.github/workflows/mobile-manager.yml` só
  publica quando disparado manualmente (`workflow_dispatch`, com
  `version` e `version_code`). Ver `releases.md`.

## Fluxos principais

### Instalar no desktop

1. Usuário baixa o instalador na release `vX.Y.Z` (ou no site, via
   `/api/download/<platform>`, que redireciona para o GitHub).
2. O instalador baixa o `desktop.asar` mais recente e injeta no
   Discord.
3. O instalador reporta a instalação para a API
   (`POST /api/client/install`).

### Instalar no Android

1. Usuário baixa o `PandacordManager-X.Y.Z.apk` da release
   `mobile-vX.Y.Z` (ou da `vX.Y.Z`).
2. O Manager baixa o Discord oficial, injeta o módulo com o
   `pandacord.js` e instala o app modificado.
3. Ao abrir o Discord modificado, o loader baixa o `pandacord.js`
   mais recente da branch `mobile-updates`.

### PandaBadges

O plugin busca `GET {apiUrl}/api/client/profiles/:id/badges` na API
do site e exibe as insígnias no perfil. A `apiUrl` é configurável nas
configurações do plugin e fica vazia por padrão — sem ela, o plugin
não faz nada. Usuários banidos do aplicativo recebem **403** (ver
`automod.md`).

### Bans do aplicativo

A lista compartilhada vive em `web/data/bans.json`, servida por
`GET /api/bans`. A API nega os serviços do Pandacord para usuários e
IPs banidos (403 em `/api/client/*`). O mod lê a lista e, se quem
está rodando estiver banido, mostra a tela de suspensão. Ver
`automod.md`.
