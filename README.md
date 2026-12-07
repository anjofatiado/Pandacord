# PandacordMobile

App Android do Pandacord — **experimental, proof-of-concept**.

Baseado no [Equidroid](https://github.com/Equicord/Equidroid) (fork do Vendroid), adaptado
para o Pandacord. O app abre o site do Discord (`discord.com/app`) num WebView e injeta
o bundle web do Pandacord (`browser.js` + `browser.css`) baixado da release mais recente
do repositório `anjofatiado/Pandacord`.

## Limitações honestas

- É um WebView, não um cliente nativo. O próprio upstream avisa que o site mobile do
  Discord não é muito usável e que o app é só uma prova de conceito.
- O app precisa de internet ao abrir: ele baixa o `browser.js` da release mais recente
  do Pandacord no GitHub. Sem o `browser.js` publicado na release, o app abre o Discord
  sem o mod (e mostra erro no log).
- Nem todos os plugins funcionam bem no modo web/mobile; plugins de desktop não se
  aplicam aqui.

## Build local

Pré-requisitos: JDK 17 e Android SDK com `platforms;android-33` e `build-tools;33.0.0`.

```sh
# aponte o SDK (não commitar o local.properties)
echo "sdk.dir=/caminho/para/o/Android/sdk" > local.properties
./gradlew app:assembleRelease
```

O APK sai em `app/build/outputs/apk/release/app-release-unsigned.apk`.
Assine com o keystore de release (veja abaixo) usando `apksigner` do build-tools.

## Assinatura / release

O keystore de release **não** fica no repositório. O APK da v0.1.0 foi assinado com o
keystore guardado fora do repo (`~/workspace/pandacord-mobile-keystore.jks`); guarde-o
bem — sem ele não dá para publicar atualizações do mesmo app (o Android exige a mesma
chave). As próximas releases devem ser assinadas com esse mesmo keystore.

## Como o APK entra na release do Pandacord

1. O APK é publicado na release `mobile-v<versão>` do repositório, com o nome
   `PandacordMobile-<versão>.apk`.
2. A branch `mobile-updates` contém um `android.json` com `versionName`, `apkSize`
   (bytes) e `sha256` do APK.
3. O workflow de release (`scripts/include-mobile-release.py`) lê esse arquivo e
   inclui o APK na release principal (`v<versão>`).

## Licença

GPL-3.0, como o Pandacord e o Equidroid.
