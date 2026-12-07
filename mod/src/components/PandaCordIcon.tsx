/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PANDACORD_ICON } from "@shared/pandacord";

export function PandacordSettingsIcon(props: { className?: string; }) {
    return <img src={PANDACORD_ICON} width={20} height={20} className={props.className} alt="Pandacord" />;
}
