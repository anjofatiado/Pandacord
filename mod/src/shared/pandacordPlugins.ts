/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Built-in PandaCord plugins have their own source directory, like Equicord plugins.
export function isPandacordPlugin(folderName?: string): boolean {
    return folderName?.startsWith("src/pandacordplugins/") ?? false;
}

// Nome antigo (ByaFlux), mantido por compatibilidade com imports existentes.
export const isByaFluxPlugin = isPandacordPlugin;
