/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export function isPandacordPlugin(folderName?: string): boolean {
    return folderName?.startsWith("src/pandacordplugins/") ?? false;
}

export const isByaFluxPlugin = isPandacordPlugin;
