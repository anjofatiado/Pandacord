/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── PandaAutoMod: banimento do APLICATIVO Pandacord ─────────────────────────
//
// O que é o ban do aplicativo (e o que ele NÃO é):
// - Banido do Pandacord = perde o acesso aos SERVIÇOS do Pandacord (API de
//   badges, recursos dos plugins próprios). NÃO é ban do servidor do Discord:
//   o mod não tem como banir ninguém de um servidor que não é dele, e a
//   usuária deixou claro que não é isso.
// - O ban por IP também não existe no lado do cliente: o mod não vê o IP de
//   ninguém no Discord. O bloqueio por IP vive no SERVIDOR da API
//   (web/src/server.ts): requests vindas de IPs banidos recebem 403 nos
//   serviços do Pandacord. O IP só é conhecido quando alguém usa os serviços.
//
// Duas listas:
// - LOCAL: guardada no DataStore do mod (só neste computador). O automod
//   adiciona aqui quando bane alguém, e o usuário gerencia no painel do plugin.
// - COMPARTILHADA: web/data/bans.json no repo, servida por GET /api/bans.
//   Só os responsáveis pelo projeto editam esse arquivo (à mão ou por PR).
//   O mod apenas LÊ (quando a URL da API está configurada nas settings).

import { DataStore } from "@api/index";

export interface AppBanRecord {
    id: string;
    reason: string;
    date: string;
    bannedBy: string;
}

const LOCAL_KEY = "pandaautomod-appbans-v1";
const SHARED_CACHE_MS = 10 * 60 * 1000;

const localBans = new Map<string, AppBanRecord>();
const sharedBans = new Map<string, AppBanRecord>();
let sharedFetchedAt = 0;
let sharedFetchInFlight: Promise<void> | null = null;

// Nomes dos plugins próprios do Pandacord (chaves do registro de plugins).
// Manter atualizado quando um plugin próprio novo for criado — a lista só é
// usada para parar os plugins próprios enquanto o usuário está suspenso;
// nomes que não existirem no registro são ignorados com segurança.
export const PANDACORD_PLUGIN_NAMES = [
    "PandaBadges",
    "AlwaysExtended",
    "BetterNitroGem",
    "FakeAccount",
    "FakeDM",
    "FakeDeafen",
    "FakeRoles",
    "FollowMe",
    "FollowUser",
    "ProfileBadges",
    "PandaNotes",
    "PandaCopy",
    "PandaVoiceTimer",
    "PandaLocalTime",
    "PandaReminders",
    "PandaGitHubLinks",
    "PandaAutoMod",
];

export async function loadLocalBans(): Promise<void> {
    try {
        const saved = (await DataStore.get(LOCAL_KEY)) as Record<string, AppBanRecord> | null | undefined;
        localBans.clear();
        if (saved) {
            for (const [id, record] of Object.entries(saved)) {
                if (record?.id) localBans.set(id, { ...record, id });
            }
        }
    } catch {
        localBans.clear();
    }
}

async function persistLocalBans(): Promise<void> {
    const obj: Record<string, AppBanRecord> = {};
    for (const [id, record] of localBans) obj[id] = record;
    try {
        await DataStore.set(LOCAL_KEY, obj);
    } catch {
        /* o banimento em memória continua valendo nesta sessão */
    }
}

export function listLocalBans(): AppBanRecord[] {
    return [...localBans.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function listSharedBans(): AppBanRecord[] {
    return [...sharedBans.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** Busca a lista compartilhada em {apiUrl}/api/bans (com cache de 10 min). Sem apiUrl ou se falhar, mantém o que já tem (nunca quebra o mod). */
export function refreshSharedBans(apiUrl: string): Promise<void> {
    const base = apiUrl.trim().replace(/\/+$/, "");
    if (!base) return Promise.resolve();
    const now = Date.now();
    if (now - sharedFetchedAt < SHARED_CACHE_MS) return Promise.resolve();
    if (sharedFetchInFlight) return sharedFetchInFlight;
    sharedFetchInFlight = (async () => {
        try {
            const res = await fetch(`${base}/api/bans`, { signal: AbortSignal.timeout(8000) });
            if (!res.ok) return;
            const data = (await res.json()) as { users?: AppBanRecord[] };
            if (Array.isArray(data.users)) {
                sharedBans.clear();
                for (const record of data.users) {
                    if (record?.id) sharedBans.set(record.id, record);
                }
                sharedFetchedAt = Date.now();
            }
        } catch {
            /* sem rede ou API fora do ar: a lista local continua valendo */
        } finally {
            sharedFetchInFlight = null;
        }
    })();
    return sharedFetchInFlight;
}

/** O registro do banimento (local primeiro, depois compartilhado) ou null. */
export function getAppBan(userId: string): AppBanRecord | null {
    return localBans.get(userId) ?? sharedBans.get(userId) ?? null;
}

export function isAppBanned(userId: string): boolean {
    return getAppBan(userId) !== null;
}

export async function addAppBan(userId: string, reason: string, bannedBy: string): Promise<AppBanRecord> {
    const record: AppBanRecord = {
        id: userId,
        reason: reason || "Infração grave detectada pelo PandaAutoMod.",
        date: new Date().toISOString(),
        bannedBy,
    };
    localBans.set(userId, record);
    await persistLocalBans();
    return record;
}

export async function removeAppBan(userId: string): Promise<void> {
    localBans.delete(userId);
    await persistLocalBans();
}
