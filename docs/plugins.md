# Plugins próprios do Pandacord

## Como criar um plugin próprio

Plugins próprios vivem em `mod/src/pandacordplugins/<nomeDoPlugin>/`,
com um `index.tsx` (ou `index.ts`) que exporta o plugin com
`definePlugin`. A lista de plugins é gerada automaticamente a partir
das pastas (`pnpm generatePandacordPluginJson`) — não é preciso
registrar nada manualmente.

### Estrutura mínima

```
mod/src/pandacordplugins/meuPlugin/
├── index.tsx       # definePlugin + lógica
└── README.md       # (opcional, recomendado para plugins maiores)
```

### Padrão

Exemplo real e simples: `pandaCopy/index.tsx`. O padrão é:

```tsx
/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

export const settings = definePluginSettings({
    minhaOpcao: {
        type: OptionType.BOOLEAN,
        name: "Minha opção",
        description: "O que essa opção faz.",
        default: true,
    },
});

export default definePlugin({
    name: "MeuPlugin",
    description: "O que o plugin faz, em uma frase.",
    authors: [{ name: "Haru", id: 1227436212982251533n }], // autor(a) do plugin, com o ID do Discord
    settings,
    // patches, flux, start/stop...
});
```

Confira um plugin parecido com o que você quer fazer antes de
escrever: `pandaCopy` (menu de contexto), `pandaNotes` (menu de
usuário + modal + DataStore), `pandaVoiceTimer` (barra superior +
intervalo), `pandaBadges` (chamada à API do site), `pandaAutoMod`
(detecção + painel de configurações).

APIs úteis que os plugins atuais usam: `@api/ContextMenu`
(`addContextMenuPatch`), `@api/Settings` (`definePluginSettings`),
`@webpack/common` (stores e componentes), `DataStore` (persistência
local) e `Toasts` (avisos). Tudo que o plugin salva fica **só no
computador de quem usa**, salvo indicação contrária no README do
plugin.

### Regras

1. **Cabeçalho GPL-3.0** em todo arquivo novo, no formato dos
   arquivos do mod:
   ```ts
   /*
    * Pandacord, a Discord client mod
    * Copyright (c) 2026 Pandacord contributors
    * SPDX-License-Identifier: GPL-3.0-or-later
    */
   ```
   (O arquivo de referência é `mod/scripts/header-new.txt`; os
   plugins próprios usam o cabeçalho "Pandacord".)
2. **Não copie código do Vencord/Equicord.** Plugins próprios são
   escritos do zero. Se a funcionalidade já existe no Vencord ou no
   Equicord, não duplique — o mod já inclui mais de 200 plugins
   deles.
3. **Nada invasivo:** nada de logar mensagens de outros usuários,
   nada de espiar, nada de burlar limites do Discord para prejudicar
   terceiros. Funcionalidades que agem sobre outros usuários (ex.:
   PandaAutoMod) devem ser configuráveis e documentar suas limitações
   no README do plugin.
4. **Não invente IDs, endpoints ou serviços.** Se o plugin precisar
   de rede, use só o que já existe no projeto (a API do site, dados
   públicos do GitHub).
5. **Descrição honesta:** o `description` do `definePlugin` é o que
   aparece na lista de plugins do site (`GET /api/plugins` lê o
   `name` e o `description` direto do código) e na página `/plugins`.

### Como testar

```bash
cd mod
pnpm testTsc        # typecheck (obrigatório passar)
pnpm buildStandalone # build do mod
```

O CI valida a cada push. Para plugins com lógica testável (ex.:
detector do PandaAutoMod), crie um arquivo `<nome>.test.ts` junto do
plugin e rode com `npx tsx`.

## Plugins próprios atuais (17)

Descrições tiradas do código e da página `/plugins` do site.

| Plugin | O que faz |
|---|---|
| **PandaBadges** | Badges exclusivas do Pandacord no perfil, buscadas na API do site (`GET {apiUrl}/api/client/profiles/:id/badges`). A URL da API é configurável e fica vazia por padrão. |
| **AlwaysExtended** | Mantém a área de badges dos perfis expandida, mostrando todas sem agrupar em +N. |
| **BetterNitroGem** | Substitui as badges de Boost por gemas animadas, incluindo as do FakeBadges. |
| **FakeAccount** | Perfis visuais pelo botão direito, ou criados com nome e foto. |
| **FakeDM** | Mensagens e registros de chamadas visuais em DMs e grupos. Salvo localmente. |
| **FakeDeafen** | Fake Mute: exibe o mute sem silenciar o microfone local. |
| **FakeRoles** | Cargos visuais para o perfil em cada servidor, visíveis só no seu Discord. |
| **FollowMe** | Move um usuário para acompanhar você nos canais de voz (se tiver permissão). Botão direito no usuário. |
| **FollowUser** | Impede a troca automática de canal de voz enquanto você compartilha a tela ou transmite a câmera. |
| **ProfileBadges** | Escolha badges visuais para o seu perfil, visíveis só no seu Discord. |
| **PandaNotes** | Anotações sobre outros usuários, vistas no perfil deles como badge. Salvas só no seu computador. |
| **PandaCopy** | Copiar o ID, o link ou o texto de qualquer mensagem, no menu da mensagem. |
| **PandaVoiceTimer** | Relógio na barra superior mostrando há quanto tempo você está na call atual. |
| **PandaLocalTime** | Horário local de um usuário no perfil dele, a partir do fuso que você configurou. |
| **PandaReminders** | Lembretes rápidos dentro do Discord, com aviso quando o tempo acaba. Continuam valendo após fechar o Discord. |
| **PandaGitHubLinks** | Links do GitHub nas mensagens ganham um cartão com nome do repositório, estrelas e descrição. |
| **PandaAutoMod** | Moderação automática em PT-BR (ver `automod.md`). |

### O que ainda não foi portado para o celular

Plugins de desktop não rodam como estão no mobile — a API do Kettu
é outra. Na v0.1.0, só o **PandaBadges** foi portado
(`pandacord.badges` em `mobile-native/`). Não portados:
betterNitroGem, profileBadges, followUser/followMe, fakeDeafen,
fakeDM/fakeRoles e fakeAccount (ver `mobile-native/README.md` para o
motivo de cada um).
