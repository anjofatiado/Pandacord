# Pandacord v0.1.1

Correção de bugs da v0.1.0 — um mod do Discord baseado no Vencord/Equicord, com plugins próprios do Pandacord.

## Instalação

- **Windows:** baixe `PandacordInstaller.exe` (ou `PandacordInstallerCli.exe` para a versão de terminal) e execute.
- **Linux:** baixe `PandacordInstallerCli-Linux-x86_64` (ou `-aarch64` para ARM64), dê permissão de execução e rode.
- **Android:** baixe o APK mobile da release (ou o Manager da release `mobile-v0.1.1`).
- **Mod standalone:** baixe `desktop.asar` para usar com o instalador.

## O que mudou nesta versão

- Correção de crash na instalação: o download do `desktop.asar` agora é atômico e validado antes de aplicar o patch, o instalador não morre mais com `panic` no Linux e o Discord mostra uma mensagem clara em vez de fechar em silêncio se o `app.asar` original estiver faltando.
- Novos plugins próprios do Pandacord (em `mod/src/pandacordplugins/`), incluindo PandaNotes, PandaCopy, PandaVoiceTimer, PandaLocalTime, PandaReminders e PandaGitHubLinks.
- Melhorias na API do site (`web/`): novos endpoints de releases, plugins e changelog.
- CLI `pandacord` em Go (`tools/pandacord/`).

## Notas

- Requer o Discord instalado. O instalador faz backup do `app.asar` original antes de aplicar o patch.
- Problemas e sugestões: https://github.com/anjofatiado/Pandacord/issues
