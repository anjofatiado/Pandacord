# Documentação interna do Pandacord

Documentação para quem desenvolve e mantém o Pandacord. Tudo aqui é
escrito a partir do código real do repositório — se algo mudar no código,
atualize a doc junto.

## O que é o Pandacord

O Pandacord é um mod para o cliente do Discord, baseado no Vencord e no
Equicord, com plugins exclusivos, instalador próprio (desktop e Android) e
site com API de downloads. Licença: **GPL-3.0** (ver `LICENSE` na raiz).

O repositório é privado (`anjofatiado/Pandacord`, branch `main`) — isso
afeta o site, a API e o Manager, como explicado em `api.md` e
`arquitetura.md`.

## Índice

| Documento | O que cobre |
|---|---|
| [arquitetura.md](arquitetura.md) | As peças do projeto e como elas conversam |
| [desenvolvimento.md](desenvolvimento.md) | Como rodar, compilar e testar cada parte |
| [plugins.md](plugins.md) | Como criar um plugin próprio + lista dos atuais |
| [api.md](api.md) | Endpoints do site e da API |
| [automod.md](automod.md) | PandaAutoMod e bans do aplicativo |
| [releases.md](releases.md) | Versionamento e processo de release |

## Estrutura do repositório

```
Pandacord/
├── mod/               # O mod (TypeScript, baseado em Vencord/Equicord)
│   └── src/pandacordplugins/   # Plugins próprios do Pandacord
├── installer/         # Instalador desktop em Go (GUI + CLI)
├── web/               # Site (Vite + TypeScript) e API de downloads
│   ├── src/server.ts  # Servidor Node da API
│   └── data/          # stats.json e bans.json (dados do site)
├── tools/pandacord/   # CLI em Go (releases, download, doctor, serve)
├── mobile-native/     # Bundle mobile (fork do Kettu) — gera pandacord.js
├── mobile-manager/    # Manager Android (Kotlin) + loader
├── mobile/            # APK WebView antigo (legado, não usar)
├── scripts/           # Scripts de apoio (ex.: include-mobile-release.py)
├── assets/            # Banner e imagens do projeto
├── brand.json         # Marca do projeto (repositório, etc.)
└── docs/              # Esta documentação
```

## Regras gerais

- **Não copie código do Vencord/Equicord para os plugins próprios.**
  Plugins próprios são escritos do zero, no padrão de
  `mod/src/pandacordplugins/`. Ver `plugins.md`.
- **Cabeçalho GPL-3.0** em todo arquivo novo do mod, no formato de
  `mod/scripts/header-new.txt`. Ver `plugins.md`.
- **Nunca mexa em `mod/src/plugins/equicordplugins/`** (código de
  terceiros, excluído do build).
- **Versão única:** `package.json` e `mod/package.json` têm a mesma
  versão, e a tag da release é `v<versão>`. Ver `releases.md`.
- **Repo privado:** nada que dependa de acesso anônimo ao GitHub
  funciona sem token. Ver `api.md` e `arquitetura.md`.
