# Pandacord Manager

O **Pandacord Manager** é o instalador do Pandacord para Android — como o
CloudCord Manager e o KettuManager, ele instala o Pandacord dentro do app
oficial do Discord, sem WebView e sem configurar URL na mão.

## Como instalar (usuária)

1. Baixe o **`PandacordManager-0.1.0.apk`** da release
   [mobile-v0.1.0](https://github.com/anjofatiado/Pandacord/releases/tag/mobile-v0.1.0)
   e instale no celular (permita "instalar apps desconhecidos" se o Android
   pedir).
   - Se você já tem o APK antigo do Pandacord (WebView) instalado, o Manager
     atualiza ele no lugar: é o mesmo aplicativo (`com.pandacord.mobile`) e a
     mesma assinatura.
2. Abra o **Pandacord Manager** e toque em **Instalar**.
3. Ele baixa o Discord oficial, injeta o módulo do Pandacord, instala o
   **Pandacord** (o Discord modificado) e pronto — abra o Pandacord e faça
   login normal.
4. As insígnias do PandaBadges aparecem no perfil. O resto dos plugins do
   Pandacord ainda está sendo adaptado para o celular.

## O que o Manager faz por você

- Baixa o Discord oficial (sempre a versão estável mais recente).
- Injeta o módulo loader do Pandacord (o Discord modificado carrega o
  `pandacord.js` sozinho — nada de colar URL em configuração de
  desenvolvedor).
- Instala e atualiza o Discord modificado; mostra a versão instalada e
  avisa quando sai atualização do Manager.
- Atualiza o bundle: o loader baixa o `pandacord.js` mais recente sempre
  que abre o Discord (e tem o bundle embutido como reserva se a internet
  falhar na primeira abertura).

## O que ainda é manual

- A primeira instalação pede as permissões normais do Android (instalar
  apps, acesso a arquivos).
- Se o Discord lançar uma versão muito nova, pode ser preciso esperar uma
  atualização do loader (o KettuXposed, do qual o nosso loader deriva) —
  o Manager avisa, mas não consegue instalar uma versão incompatível.

## Arquitetura

```
mobile-manager/
├── manager/        # App Android do Manager (Kotlin/Compose)
│                   # Fork do KettuManager (OSL-3.0, ver manager/LICENSE),
│                   # rebrand completo para Pandacord.
├── loader/         # Scripts de patch do módulo loader + documentação.
│                   # O código do loader (KettuXposed) NÃO é vendido aqui:
│                   # o CI clona num commit fixo e aplica os patches.
└── README.md       # Este arquivo.
```

- **Manager** (`manager/`): baixa o Discord do espelho público
  (`tracker.vendetta.rocks` e alternativos), assina os APKs, embute o
  módulo loader com LSPatch, troca pacote (`com.pandacord.app`) e nome
  ("Pandacord"), instala via PackageInstaller (ou Shizuku, se configurado).
- **Loader** (`loader/`): o KettuXposed com a identidade Pandacord e a URL
  padrão do bundle apontando para
  `https://raw.githubusercontent.com/anjofatiado/Pandacord/mobile-updates/pandacord.js`
  (branch `mobile-updates`, atualizada a cada release). O APK do módulo vai
  embutido no Manager como `assets/pandacord-module.apk`.
- **Bundle** (`mobile-native/`): o `pandacord.js`, fork do Kettu com o
  plugin `pandacord.badges`.

## Créditos

- [KettuManager](https://github.com/C0C0B01/KettuManager) e
  [KettuXposed](https://github.com/C0C0B01/KettuXposed), de cocobo1 —
  base do Manager e do loader.
- [BunnyManager](https://github.com/pylixonly/BunnyManager) / Vendetta —
  linhagem do projeto.
- [CloudCord Manager](https://github.com/cloudcord-mod/android) — o
  padrão seguido aqui (módulo embutido no Manager, patches aplicados em CI).

## Publicar uma nova versão (mantenedora)

1. Atualize o bundle em `mobile-native/` e publique-o com o workflow
   **Publicar PandacordMobile Nativo**.
2. Rode o workflow **Publicar PandacordManager** (Actions > Run workflow)
   com a mesma versão (e um `version_code` maior que o anterior).
   Ele compila o loader com o bundle novo, compila o Manager assinado,
   publica o `PandacordManager-<versão>.apk` na release `mobile-v<versão>`
   e atualiza o `pandacord.js` da branch `mobile-updates`.
3. O Manager instalado avisa da atualização sozinho (ele consulta as
   releases `mobile-v*` do repositório).

## Build local (desenvolvimento)

O Gradle não funciona neste sandbox (o Java tem as conexões TCP bloqueadas),
então o build oficial é o do CI. Para compilar localmente (JDK 21 + Android
SDK 36):

```sh
cd manager
./gradlew :app:assembleDebug   # sem assinatura; o módulo vem de CI
```
