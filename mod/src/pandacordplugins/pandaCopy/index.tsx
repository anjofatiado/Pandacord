/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addContextMenuPatch, NavContextMenuPatchCallback, removeContextMenuPatch } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import { t, Toasts } from "@shared/nightcordCompat";
import definePlugin, { OptionType } from "@utils/types";
import { Menu, React } from "@webpack/common";

export const settings = definePluginSettings({
    copyId: {
        type: OptionType.BOOLEAN,
        name: "Copiar ID",
        description: "Mostra a opção de copiar o ID da mensagem.",
        default: true,
    },
    copyLink: {
        type: OptionType.BOOLEAN,
        name: "Copiar link",
        description: "Mostra a opção de copiar o link da mensagem.",
        default: true,
    },
    copyText: {
        type: OptionType.BOOLEAN,
        name: "Copiar texto",
        description: "Mostra a opção de copiar o texto da mensagem.",
        default: true,
    },
});

async function copy(text: string, what: string) {
    try {
        await navigator.clipboard.writeText(text);
        Toasts.show({ message: t("Copiado: {}").replace("{}", what), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
    } catch {
        Toasts.show({ message: t("Não foi possível copiar."), type: Toasts.Type.FAILURE, id: Toasts.genId() });
    }
}

const ctxPatch: NavContextMenuPatchCallback = (children, props) => {
    const message = props?.message;
    if (!message?.id) return;
    const channelId: string | undefined = message.channel_id ?? props?.channel?.id;
    if (!channelId) return;

    if (settings.store.copyId) {
        children.push(
            <Menu.MenuItem
                id="pandacopy-id"
                label={t("Copiar ID da mensagem")}
                action={() => copy(message.id, "ID")}
            />
        );
    }

    if (settings.store.copyLink) {
        const guildId = message.guild_id ?? "@me";
        const link = `https://discord.com/channels/${guildId}/${channelId}/${message.id}`;
        children.push(
            <Menu.MenuItem
                id="pandacopy-link"
                label={t("Copiar link da mensagem")}
                action={() => copy(link, "link")}
            />
        );
    }

    if (settings.store.copyText && message.content) {
        children.push(
            <Menu.MenuItem
                id="pandacopy-text"
                label={t("Copiar texto da mensagem")}
                action={() => copy(message.content, "texto")}
            />
        );
    }
};

export default definePlugin({
    name: "PandaCopy",
    description: "Copie o ID, o link ou o texto de qualquer mensagem direto no menu da mensagem.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    start() {
        addContextMenuPatch("message", ctxPatch);
    },

    stop() {
        removeContextMenuPatch("message", ctxPatch);
    },
});
