/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const DEFAULT_BANNER_FORMAT = "{byafluxIcon} ByaFlux {byafluxVersion}";
const LEGACY_BANNER_FORMAT = "{equicordIcon} Equicord {equicordVersion} ({equicordHash})";

export function normalizeBannerFormat(format?: string) {
    return !format || format === LEGACY_BANNER_FORMAT ? DEFAULT_BANNER_FORMAT : format;
}
