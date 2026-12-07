# Releases

## Versionamento

A versão vive em **dois lugares e tem que ser igual nos dois**:

- `package.json` (raiz)
- `mod/package.json`

O workflow de release verifica isso (`test "$version" = "$mod_version"`)
e, em tags, verifica que a tag é `v<versão>` (`test "$GITHUB_REF_NAME" = "v$version"`).
A versão segue o formato `X.Y.Z` (semver).

## Release principal (`vX.Y.Z`)

Workflow: `.github/workflows/release.yml` ("Publicar PandaCord").

**Disparo:** push na `main` mexendo em `package.json` ou
`mod/package.json`, push de tag `v*`, PR (só valida, não publica) ou
disparo manual (`workflow_dispatch`).

**Jobs:** `mod` (build do `desktop.asar`) → `installer` (instaladores
Windows) → `linux` (CLIs Linux) → `release` (publica). O job `release`
só roda se `mod`, `installer` e `linux` passarem, e só publica fora
de PR, na `main` ou em tag `v*`.

**O que é publicado na release `vX.Y.Z`:**

| Arquivo | Origem |
|---|---|
| `desktop.asar` | build do mod |
| `LICENSE` | raiz do repo |
| `PandacordInstaller.exe` | instalador GUI Windows |
| `PandacordInstallerCli.exe` | instalador CLI Windows |
| `PandacordInstallerCli-Linux-x86_64` | CLI Linux x86_64 |
| `PandacordInstallerCli-Linux-aarch64` | CLI Linux ARM64 |
| `PandacordMobile-X.Y.Z.apk` | incluído se houver release mobile configurada (ver abaixo) |
| `SHA256SUMS.txt` | gerado na hora, com o hash de todos os arquivos acima |

O `SHA256SUMS.txt` é gerado no job (`sha256sum` sobre os arquivos).
Se a tag já existir, os arquivos são enviados por cima (`gh release upload --clobber`);
se não existir, a release é criada como rascunho e depois publicada
(`gh release create --draft` + `gh release edit --draft=false`), com
o título `Pandacord vX.Y.Z <sha>` e as notas de `RELEASE_NOTES.md`.

**APK mobile na release principal:** o script
`scripts/include-mobile-release.py` lê o `android.json` da branch
`mobile-updates` (canal com `versionName`, `apkSize` e `sha256`) e
baixa o `PandacordMobile-X.Y.Z.apk` da release `mobile-vX.Y.Z`,
validando tamanho e SHA256. Sem `android.json` na branch, a release
segue sem o APK em vez de falhar.

## Release mobile (`mobile-vX.Y.Z`)

O bundle mobile (`pandacord.js`) é publicado pelo workflow
`.github/workflows/mobile-native.yml` (disparo manual), na release
`mobile-v<versão>` **e** na release principal `v<versão>`.

O Manager é publicado pelo workflow
`.github/workflows/mobile-manager.yml`:

- **Push** em `mobile-manager/**`, `mobile-native/**` ou no próprio
  workflow: só compila e valida — **não publica**.
- **Disparo manual** (`workflow_dispatch`, com `version` e
  `version_code`): compila o Manager, valida o APK (inclusive o
  `versionCode` por badging) e publica o
  `PandacordManager-X.Y.Z.apk` na release `mobile-vX.Y.Z`
  (criando-a se não existir, ou enviando por cima com `--clobber`).
- O `version_code` é um **input do disparo**, não um valor fixo no
  código (o padrão no `build.gradle.kts` e no workflow é 2). **Sempre
  use um número maior que o anterior** para o Android atualizar o app
  instalado por cima.
- O workflow também atualiza o `pandacord.js` na branch
  `mobile-updates` (de onde o loader do Manager baixa o bundle).

**Atenção:** o upload de assets pela API de releases
(`uploads.github.com`) **não funciona com o token guardado**
(retorna 401). Para anexar um arquivo manualmente numa release, use
a página da release no navegador (editar release → anexar arquivo).
O workflow em si publica normalmente, porque usa o `GITHUB_TOKEN`
do Actions.

## Passo a passo de uma release nova

1. Suba a versão em `package.json` e em `mod/package.json` (iguais).
2. Atualize `RELEASE_NOTES.md` com as notas da versão.
3. Commite e crie a tag: `git tag vX.Y.Z && git push origin vX.Y.Z`
   (ou crie a tag pela API do GitHub).
4. Acompanhe o run do `release.yml` (Actions → Publicar PandaCord).
   Se algum job falhar, leia os logs e corrija.
5. Confira a release `vX.Y.Z` no GitHub (assets + `SHA256SUMS.txt`).
6. Para o mobile: dispare manualmente o `mobile-native.yml` (bundle)
   e o `mobile-manager.yml` (Manager, com `version` e `version_code`
   maior que o anterior).
7. Confira as releases `mobile-vX.Y.Z` e `vX.Y.Z`.

## CI e testes

- `.github/workflows/ci.yml` — verificações rápidas a cada push/PR.
- `.github/workflows/test.yml` — suite completa (PRs, manual e
  segundas 06:00 UTC).
- O CI roda `testTsc` e `buildStandalone` do mod, typecheck/build/
  testes do site e `go vet`/`go test` do instalador. Antes de
  versionar, garanta que o CI da `main` está verde.
