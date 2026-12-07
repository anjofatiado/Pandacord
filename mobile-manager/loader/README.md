# Módulo loader do Pandacord

O app que roda no celular é o Discord oficial modificado. Quem injeta o
Pandacord dentro dele é um **módulo loader** (um módulo Xposed embutido no
APK do Discord com LSPatch pelo manager).

## De onde vem

O loader é o [KettuXposed](https://github.com/C0C0B01/KettuXposed) (OSL-3.0,
mesma licença do manager). O código dele **não é vendido neste repositório**:
o workflow de CI (`.github/workflows/mobile-manager.yml`) clona o
KettuXposed num commit fixo, aplica os patches abaixo, embute o
`pandacord.js` atual e compila o APK do módulo, que depois vai embutido no
manager como `assets/pandacord-module.apk`.

Commit fixo usado: `8e3c4a9b655af5ec2a56ab6e7cd9cefa9b4fb78d` (o mesmo validado
pelo CloudCord Manager — se o upstream mudar algo, os scripts falham com
erro claro em vez de gerar um módulo errado).

## Patches aplicados em CI

- `patch-pandacord-identity.py` — troca a marca do módulo (nome do loader,
  user-agent, nome do app, descrição no manifest, tela de recuperação) de
  KettuXposed para Pandacord.
- `patch-pandacord-bundle.py` — aponta a URL padrão do bundle para o
  Pandacord:
  - base: `https://raw.githubusercontent.com/anjofatiado/Pandacord/mobile-updates/`
  - bundle: `pandacord.js`

  O arquivo `pandacord.js` da branch `mobile-updates` é atualizado pelo
  próprio workflow do manager a cada release. Assim, todo loader instalado
  baixa sempre o bundle publicado mais recente, sem precisar reinstalar o
  manager. Ativar "Load from custom url" dentro do Discord continua
  funcionando e tem prioridade sobre essa URL, como no upstream.

## Bundle embutido

Além do download, o `pandacord.js` compilado na hora é copiado para
`assets/revenge.bundle` dentro do módulo: se o download falhar na primeira
abertura, o loader usa o bundle embutido.

## Atualizar o commit fixo

Só mude o pin no workflow depois de conferir que os scripts de patch ainda
passam contra o novo commit (o CI valida cada âncora). Nunca aponte para
`main` sem pin: um commit novo do upstream poderia mudar o comportamento do
loader sem ninguém perceber.
