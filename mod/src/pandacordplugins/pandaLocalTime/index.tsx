/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, notifyBadgeUpdates, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { addContextMenuPatch, NavContextMenuPatchCallback, removeContextMenuPatch } from "@api/ContextMenu";
import { DataStore } from "@api/index";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { t, Toasts } from "@shared/nightcordCompat";
import definePlugin, { OptionType } from "@utils/types";
import { Menu, Modal, openModal, React, UserStore } from "@webpack/common";

import type { RenderModalProps } from "@vencord/discord-types";

const DS_KEY = "pandalocaltime-v1";

const CLOCK_ICON = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#5865F2" d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z"/></svg>'
);

type ZonesMap = Record<string, string>;

const zones = new Map<string, string>();

const FALLBACK_ZONES = [
    "America/Sao_Paulo",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Mexico_City",
    "America/Bogota",
    "America/Lima",
    "America/Santiago",
    "America/Argentina/Buenos_Aires",
    "Atlantic/Reykjavik",
    "Europe/London",
    "Europe/Lisbon",
    "Europe/Madrid",
    "Europe/Paris",
    "Europe/Berlin",
    "Europe/Moscow",
    "Africa/Cairo",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Dhaka",
    "Asia/Bangkok",
    "Asia/Singapore",
    "Asia/Shanghai",
    "Asia/Tokyo",
    "Asia/Seoul",
    "Australia/Sydney",
    "Pacific/Auckland",
];

function timeZones(): string[] {
    try {
        const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone");
        if (supported?.length) return supported;
    } catch {
        /* usa a lista de reserva abaixo */
    }
    return FALLBACK_ZONES;
}

function formatTime(timeZone: string, date = new Date()): string | null {
    try {
        return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone }).format(date);
    } catch {
        return null;
    }
}

export const settings = definePluginSettings({
    showBadge: {
        type: OptionType.BOOLEAN,
        name: "Mostrar horário no perfil",
        description: "Exibe o horário local de um usuário no perfil dele, quando você configurou o fuso horário dele.",
        default: true,
    },
});

async function persist() {
    const obj: ZonesMap = {};
    for (const [id, zone] of zones) obj[id] = zone;
    await DataStore.set(DS_KEY, obj);
}

async function setZone(userId: string, zone: string) {
    zones.set(userId, zone);
    await persist();
    notifyBadgeUpdates();
}

async function removeZone(userId: string) {
    zones.delete(userId);
    await persist();
    notifyBadgeUpdates();
    Toasts.show({ message: t("Fuso horário removido."), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
}

function TimeZoneModal({ userId, userName, onClose, ...props }: RenderModalProps & { userId: string; userName: string; }) {
    const existing = zones.get(userId);
    const [zone, setZoneState] = React.useState(existing ?? "America/Sao_Paulo");

    async function save() {
        if (!formatTime(zone)) return;
        await setZone(userId, zone);
        Toasts.show({ message: t("Fuso horário salvo."), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
        onClose();
    }

    return (
        <Modal {...props} onClose={onClose} title={`Fuso horário de ${userName}`} size="md">
            <Paragraph>Escolha o fuso horário dessa pessoa. O horário local dela aparece no perfil como uma badge. O fuso fica salvo só no seu computador.</Paragraph>
            <select
                value={zone}
                onChange={e => setZoneState(e.currentTarget.value)}
                style={{ width: "100%", padding: "10px", borderRadius: 4, background: "var(--background-tertiary)", color: "var(--text-normal)", border: "1px solid var(--background-modifier-accent)" }}
            >
                {timeZones().map(tz => (
                    <option key={tz} value={tz}>{tz.replace("_", " ")}</option>
                ))}
            </select>
            <Paragraph>{`Agora lá são ${formatTime(zone) ?? "?"} (o seu horário é ${formatTime(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? "?"}).`}</Paragraph>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
                <Button type="button" onClick={save}>Salvar</Button>
            </div>
        </Modal>
    );
}

function openTimeZoneModal(userId: string) {
    const user = UserStore.getUser(userId);
    const name = user?.globalName ?? user?.username ?? userId;
    openModal(props => <TimeZoneModal {...props} userId={userId} userName={name} />);
}

function showLocalTime(userId: string) {
    const zone = zones.get(userId);
    if (!zone) return;
    const time = formatTime(zone);
    const user = UserStore.getUser(userId);
    const name = user?.globalName ?? user?.username ?? userId;
    Toasts.show({ message: `Agora para ${name} são ${time ?? "?"} (${zone.replace("_", " ")}).`, type: Toasts.Type.SUCCESS, id: Toasts.genId() });
}

const provider: ProfileBadge = {
    id: "pandalocaltime_clock",
    position: BadgePosition.END,
    getBadges: ({ userId }) => {
        if (!settings.store.showBadge) return [];
        const zone = zones.get(userId);
        if (!zone) return [];
        const time = formatTime(zone);
        if (!time) return [];
        return [{
            id: `pandalocaltime_${userId}`,
            name: "Horário local",
            description: `Agora são ${time} no fuso horário ${zone.replace("_", " ")}.`,
            detail: time,
            infoLabel: "PandaLocalTime",
            iconSrc: CLOCK_ICON,
        }];
    },
};

const ctxPatch: NavContextMenuPatchCallback = (children, props) => {
    const userId: string | undefined = props?.user?.id;
    if (!userId) return;
    const hasZone = zones.has(userId);
    children.push(
        <Menu.MenuItem
            id="pandalocaltime-set"
            label={hasZone ? t("Editar fuso horário") : t("Definir fuso horário")}
            action={() => openTimeZoneModal(userId)}
        />
    );
    if (hasZone) {
        children.push(
            <Menu.MenuItem
                id="pandalocaltime-show"
                label={t("Ver horário local")}
                action={() => showLocalTime(userId)}
            />,
            <Menu.MenuItem
                id="pandalocaltime-remove"
                label={t("Remover fuso horário")}
                action={() => removeZone(userId)}
            />
        );
    }
};

export default definePlugin({
    name: "PandaLocalTime",
    description: "Veja o horário local de um usuário no perfil dele. Botão direito em um usuário → Definir fuso horário. O horário é calculado a partir do fuso que você configurou.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    async start() {
        const saved = await DataStore.get(DS_KEY) as ZonesMap | null | undefined;
        if (saved) {
            for (const [id, zone] of Object.entries(saved)) {
                if (zone && formatTime(zone)) zones.set(id, zone);
            }
        }
        addProfileBadge(provider);
        addContextMenuPatch("user-context", ctxPatch);
        addContextMenuPatch("user-profile-actions", ctxPatch);
    },

    stop() {
        removeProfileBadge(provider);
        removeContextMenuPatch("user-context", ctxPatch);
        removeContextMenuPatch("user-profile-actions", ctxPatch);
    },
});
