# Scripts internos do Pandacord

Ferramentas de linha de comando para manter o projeto consistente. Todos os
scripts são independentes: não precisam instalar nada além do que já está no
sistema (Python 3 com biblioteca padrão, ou `curl` para o de API).

> Os scripts que falam com o GitHub usam a API pública (`api.github.com`).
> O repositório é privado: defina `GITHUB_TOKEN` com um token que tenha
> acesso de leitura ao repo.

## check-release.py — conferir uma release

Confere se uma release existe no GitHub e se todos os assets esperados
foram publicados.

```bash
python3 scripts/check-release.py --tag v0.1.0
python3 scripts/check-release.py --tag mobile-v0.1.0
python3 scripts/check-release.py                # release principal mais recente
python3 scripts/check-release.py --tag v0.1.0 --json
```

Assets esperados (a versão vem da tag):

- Release principal (`vX.Y.Z`): `browser.css`, `browser.js`, `desktop.asar`,
  `LICENSE`, `pandacord.js`, `PandacordInstaller.exe`,
  `PandacordInstallerCli-Linux-aarch64`, `PandacordInstallerCli-Linux-x86_64`,
  `PandacordInstallerCli.exe`, `PandacordManager-X.Y.Z.apk`,
  `PandacordMobile-X.Y.Z.apk` e `SHA256SUMS.txt`.
- Release mobile (`mobile-vX.Y.Z`): `pandacord.js`,
  `PandacordManager-X.Y.Z.apk` e `PandacordMobile-X.Y.Z.apk`.

Saída: `0` = release completa; `1` = incompleta; `2` = erro de uso ou da API.

## bump-version.py — subir a versão

Sobe a versão nos arquivos canônicos. Por padrão só mostra o diff
(dry-run); nada é alterado sem `--write`.

```bash
python3 scripts/bump-version.py 0.1.1            # só mostra o diff
python3 scripts/bump-version.py 0.1.1 --write    # aplica de verdade
python3 scripts/bump-version.py 0.2.0-beta.1 --write --include-mobile
```

Arquivos atualizados: `package.json`, `mod/package.json`,
`web/package.json` (campo `version`) e `tools/pandacord/version.go`
(`const Version`). Com `--include-mobile`, também
`mobile/app/build.gradle` (`versionName`) e
`mobile-native/scripts/build.mjs` (versão do bundle).

O script primeiro confere se todos os arquivos canônicos concordam na
versão atual e, depois de aplicar, lista os outros arquivos que ainda
mencionam a versão antiga (docs, workflows, testes) para revisão manual.

Não alterado aqui (de propósito):

- lockfiles (`mod/pnpm-lock.yaml`, `mobile-native/bun.lock`): rode
  `pnpm install` / `bun install` depois para regenerá-los;
- `versionCode` do Manager: é um input do disparo manual do workflow
  `mobile-manager.yml`, não um valor fixo no código;
- `versionName` padrão do Manager: é sobrescrito pelo workflow.

Saída: `0` = ok; `1` = erro; `2` = erro de uso.

## check-plugins.py — consistência dos plugins

Confere se os plugins próprios estão iguais em três lugares: as pastas em
`mod/src/pandacordplugins/`, os cartões da página `/plugins` em
`web/index.html` e (opcional) a resposta de `GET /api/plugins`.

```bash
python3 scripts/check-plugins.py
python3 scripts/check-plugins.py --root /caminho/do/repo
python3 scripts/check-plugins.py --api-url http://localhost:3000
```

Também confere se o número escrito no texto da página ("Dezessete plugins
exclusivos") bate com a quantidade de cartões, e se o `count` da API bate
com a quantidade de plugins devolvidos.

Saída: `0` = tudo consistente; `1` = divergência; `2` = erro de uso.

## check-api.sh — saúde da API do site

Testa os endpoints do site rodando (local ou remoto) e reporta o status
de cada um.

```bash
bash scripts/check-api.sh                        # http://localhost:3000
bash scripts/check-api.sh http://localhost:3000
bash scripts/check-api.sh https://pandacord.exemplo.com
CHECK_API_TIMEOUT=10 bash scripts/check-api.sh http://localhost:3000
```

Endpoints testados: `/api/health`, `/api/releases/latest`,
`/api/releases?limit=2`, `/api/changelog`, `/api/plugins`, `/api/bans`,
`/api/stats`, `/api/download/windows` (HEAD),
`/api/download/plataforma-invalida` (espera 404), `/` e `/plugins`.

Os endpoints que dependem do GitHub devolvem `502` quando o servidor não
tem `GITHUB_TOKEN` e o repo é privado. Nesse caso o teste é marcado como
AVISO (o servidor está no ar), não como falha.

Saída: `0` = tudo certo (avisos não contam como falha); `1` = alguma falha.
