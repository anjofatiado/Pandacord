/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */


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
    } catch {}
}

export function listLocalBans(): AppBanRecord[] {
    return [...localBans.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function listSharedBans(): AppBanRecord[] {
    return [...sharedBans.values()].sort((a, b) => b.date.localeCompare(a.date));
}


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
        } catch {} finally {
            sharedFetchInFlight = null;
        }
    })();
    return sharedFetchInFlight;
}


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
