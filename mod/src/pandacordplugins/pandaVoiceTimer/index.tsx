/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { HeaderBarButton } from "@api/HeaderBar";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy, findStoreLazy } from "@webpack";
import { React, useEffect, useState } from "@webpack/common";

const VoiceStateStore = findStoreLazy("VoiceStateStore");
const ChannelStore = findStoreLazy("ChannelStore");
const UserStore = findStoreLazy("UserStore");
const FluxDispatcher = findByPropsLazy("dispatch", "subscribe");

export const settings = definePluginSettings({
    showSeconds: {
        type: OptionType.BOOLEAN,
        name: "Mostrar segundos",
        description: "Mostra os segundos no tempo da call. Se desligado, mostra só os minutos.",
        default: true,
    },
});

let joinedAt: number | null = null;
let channelId: string | null = null;
let fluxUnsub: (() => void) | null = null;
let checkInterval: ReturnType<typeof setInterval> | null = null;

const listeners = new Set<() => void>();
function notifyAll() { listeners.forEach(fn => fn()); }

function useVoiceTimer() {
    const [, tick] = useState(0);
    useEffect(() => {
        const fn = () => tick(n => n + 1);
        listeners.add(fn);
        return () => { listeners.delete(fn); };
    }, []);
    return { joinedAt, channelId };
}

function getMyVoiceChannel(): string | null {
    try {
        const currentUser = UserStore?.getCurrentUser?.();
        if (!currentUser) return null;
        return VoiceStateStore?.getVoiceStateForUser?.(currentUser.id)?.channelId ?? null;
    } catch { return null; }
}

function refresh() {
    const ch = getMyVoiceChannel();
    if (ch !== channelId) {
        channelId = ch;
        joinedAt = ch ? Date.now() : null;
        notifyAll();
    }
}

function startFlux() {
    if (fluxUnsub) return;
    const handler = () => refresh();
    FluxDispatcher?.subscribe?.("VOICE_STATE_UPDATES", handler);
    FluxDispatcher?.subscribe?.("VOICE_STATE_UPDATE", handler);

    if (checkInterval) clearInterval(checkInterval);
    checkInterval = setInterval(() => {
        refresh();
        if (joinedAt) notifyAll();
    }, 1000);

    fluxUnsub = () => {
        FluxDispatcher?.unsubscribe?.("VOICE_STATE_UPDATES", handler);
        FluxDispatcher?.unsubscribe?.("VOICE_STATE_UPDATE", handler);
        if (checkInterval) { clearInterval(checkInterval); checkInterval = null; }
    };
}

function stopFlux() {
    fluxUnsub?.();
    fluxUnsub = null;
    if (checkInterval) { clearInterval(checkInterval); checkInterval = null; }
}

function formatElapsed(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");
    if (hours > 0) return `${hours}:${mm}:${ss}`;
    if (settings.store.showSeconds) return `${mm}:${ss}`;
    return `${minutes} min`;
}

function ClockIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24">
            <path fill="currentColor" d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z" />
        </svg>
    );
}

function VoiceTimerButton() {
    const { joinedAt: since, channelId: chId } = useVoiceTimer();
    if (!since || !chId) return null;

    const channel = ChannelStore?.getChannel?.(chId);
    const name = channel?.name ? `#${channel.name}` : "call";
    const elapsed = formatElapsed(Date.now() - since);

    return (
        <HeaderBarButton
            icon={() => <ClockIcon />}
            tooltip={`Na call em ${name} há ${elapsed}`}
        />
    );
}

export default definePlugin({
    name: "PandaVoiceTimer",
    description: "Mostra há quanto tempo você está na call atual, com um relógio na barra superior.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    headerBarButton: {
        icon: ClockIcon,
        render: VoiceTimerButton,
        priority: 5,
    },

    start() {
        refresh();
        startFlux();
    },

    stop() {
        stopFlux();
        joinedAt = null;
        channelId = null;
    },
});
