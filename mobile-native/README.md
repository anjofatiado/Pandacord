# Pandacord Mobile (nativo, baseado no Kettu)

Mod nativo do Pandacord para o Discord no Android — **sem WebView**.

Isto é um fork do [Kettu](https://codeberg.org/cocobo1/Kettu) (continuação do
Bunny/Vendetta, licença BSD-3-Clause — ver `LICENSE`), com a marca do
Pandacord e os plugins próprios do Pandacord portados para mobile.

## Como funciona

Não é um APK standalone. O deliverable é um **bundle JavaScript**
(`pandacord.js`) que um **loader** injeta no app oficial do Discord
(React Native):

- **Sem root:** [KettuManager](https://github.com/C0C0B01/KettuManager)
  (app Kotlin) — baixa o Discord oficial e injeta o bundle.
- **Com root:** KettuXposed.

## Instalação no celular

1. Instale o KettuManager e deixe ele baixar/instalar o Discord oficial
   (o app do Discord modificado fica separado do Discord normal).
2. Abra o Discord modificado, vá em **Configurações > Geral** e ative
   **Developer Settings**.
3. Ative **Load from custom url** e cole a URL do bundle da versão que
   você quer usar, sempre com a versão na URL (nunca `latest`):

   ```
   https://github.com/anjofatiado/Pandacord/releases/download/mobile-v0.1.0/pandacord.js
   ```

4. Reinicie o Discord. O Pandacord vai aparecer nas configurações,
   com a página de plugins.
5. **PandaBadges:** o plugin vem habilitado por padrão, mas só mostra
   insígnias depois que você configurar a URL base da API do Pandacord
   nas configurações do plugin (o campo fica vazio até a API ter um
   endereço público). Sem a API, ele não faz nada.

## Build local

```sh
bun i
bun run build   # gera dist/pandacord.js
```

Para testar com o seu celular na mesma rede:

```sh
bun run serve   # serve dist/pandacord.js em http://<ip>:4040/pandacord.js
```

## Plugins do Pandacord

Plugins de desktop (Vencord) **não rodam como estão** no celular — a API
do Kettu é outra (Metro `findByName`, `after`/`before`, `FluxDispatcher`,
`onJsxCreate`). Estado do porte na v0.1.0:

| Plugin | Estado |
| --- | --- |
| **PandaBadges** | ✅ Portado (`pandacord.badges`). Busca `GET {apiUrl}/api/client/profiles/:id/badges` e exibe as insígnias no perfil. Precisa da URL da API configurada. |
| betterNitroGem | ❌ Não portado. Depende do `BadgeDirectoryStore` e das gemas animadas do desktop; exige patch no catálogo de badges do app RN. |
| profileBadges | ❌ Não portado. Editor de badges em modal de desktop; precisa de UI em React Native. |
| followUser / followMe | ❌ Não portado. Lógica de voz via Flux é portável em princípio, mas menus e botões precisam de equivalentes RN. |
| fakeDeafen / fakeMute | ❌ Não portado. Dependem do engine de voz do desktop e de keybinds de teclado. |
| fakeDM / fakeRoles | ❌ Não portado. Dependem de DOM (`getBoundingClientRect`, `ReactDOM`) e dos menus do desktop. |
| fakeAccount | ❌ Não portado. Troca de conta patcheando o `UserStore`; arriscado sem teste real no aparelho. |

## Publicação (CI)

O workflow `.github/workflows/mobile-native.yml` (disparo manual, Actions →
Publicar PandacordMobile Nativo) compila o bundle com bun e publica
`pandacord.js` na release `mobile-v<versão>` e na release principal
`v<versão>`.

## Limitações honestas

- É o app oficial do Discord modificado por um loader de terceiros — cada
  atualização grande do Discord pode quebrar o bundle até o upstream
  (Kettu) se adaptar.
- Não testado num aparelho Android real neste ambiente — o teste final de
  login e plugins fica com a usuária.
- O APK WebView antigo (`mobile/`) continua na release v0.1.0 até o
  nativo ser validado no aparelho; o `android.json` da branch
  `mobile-updates` continua apontando para aquele APK.
