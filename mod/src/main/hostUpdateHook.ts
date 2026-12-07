/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */


import Module from "module";
import { basename, dirname, join, resolve as resolvePath, sep } from "path";

import { findStaleSibling, patchResourcesDir } from "./applyHostPatch";

interface DiscordVersions {
    current_host?: number[];
    current_modules?: Record<string, string>;
    last_successful_update?: unknown;
}

interface StartCurrentVersionOptions {
    allowObsoleteHost?: boolean;
}

interface DiscordBuildInfo {
    releaseChannel: string;
    version: string;
}

interface DiscordHostUpdater {
    committedHostVersion?: number[];
    rootPath?: string;
    on?(event: "host-updated", handler: () => void): void;
    queryCurrentVersionsSync?(): DiscordVersions;
    startCurrentVersion?(queryOptions?: object, options?: StartCurrentVersionOptions): Promise<void>;
    startCurrentVersionSync?(options?: StartCurrentVersionOptions): void;
}

interface DiscordUpdaterModule {
    getUpdater?(): DiscordHostUpdater | null | undefined;
    tryInitUpdater?(buildInfo: DiscordBuildInfo, repositoryUrl: string, useRustBspatch: boolean): boolean;
    __equicordTryInitWrapped?: boolean;
}

interface DiscordDesktopCoreStartupOpts {
    updater?: DiscordUpdaterModule;
    [key: string]: unknown;
}

interface DiscordDesktopCore {
    startup?(opts: DiscordDesktopCoreStartupOpts): void;
    __equicordStartupWrapped?: boolean;
}

const error = (...args: unknown[]) => console.error("[ByaFlux:HostUpdate]", ...args);

const hookedUpdaters = new WeakSet<DiscordHostUpdater>();
let hooked = false;

const getPatcherJsPath = () => join(__dirname, "patcher.js");

const resourcesPathFor = (versionDir: string): string => {
    if (process.platform !== "darwin") return join(versionDir, "resources");

    const segs = process.execPath.split(sep);
    for (let i = segs.length - 1; i >= 0; i--) {
        if (segs[i].endsWith(".app")) {
            return join(versionDir, segs[i], "Contents", "Resources");
        }
    }
    return join(versionDir, "Contents", "Resources");
};

const currentVersionDir = (): string => {
    if (process.platform === "darwin") {
        return resolvePath(process.execPath, "..", "..", "..", "..");
    }
    return dirname(process.execPath);
};

const resolveCommittedVersion = (updater: DiscordHostUpdater): number[] | undefined => {
    if (Array.isArray(updater.committedHostVersion)) return updater.committedHostVersion;
    try {
        const versions = updater.queryCurrentVersionsSync?.();
        if (Array.isArray(versions?.current_host)) return versions.current_host;
    } catch (err) {
        error("queryCurrentVersionsSync failed", err);
    }
    return undefined;
};

const retainEquicord = (updater: DiscordHostUpdater, reason: string) => {
    try {
        const committed = resolveCommittedVersion(updater);
        const { rootPath } = updater;

        if (!committed || !rootPath) {
            if (process.platform !== "win32") return;
            const stale = findStaleSibling(dirname(process.execPath));
            if (stale) patchResourcesDir(stale, getPatcherJsPath());
            return;
        }

        const versionDir = join(rootPath, `app-${committed.join(".")}`);
        if (resolvePath(versionDir) === resolvePath(currentVersionDir())) return;

        patchResourcesDir(resourcesPathFor(versionDir), getPatcherJsPath());
    } catch (err) {
        error(`[${reason}] retain failed:`, err);
    }
};

const attachToUpdater = (updater: DiscordHostUpdater | null | undefined) => {
    if (!updater || hookedUpdaters.has(updater)) return;
    try {
        hookedUpdaters.add(updater);
    } catch (err) {
        error("Failed to track updater instance", err);
        return;
    }

    updater.on?.("host-updated", () => retainEquicord(updater, "host-updated"));

    const sync = updater.startCurrentVersionSync;
    if (typeof sync === "function") {
        const bound = sync.bind(updater);
        updater.startCurrentVersionSync = (options?: StartCurrentVersionOptions) => {
            bound(options);
            try { retainEquicord(updater, "startCurrentVersionSync"); } catch (e) { error(e); }
        };
    }
    const async_ = updater.startCurrentVersion;
    if (typeof async_ === "function") {
        const bound = async_.bind(updater);
        updater.startCurrentVersion = async (queryOptions?: object, options?: StartCurrentVersionOptions) => {
            await bound(queryOptions, options);
            try { retainEquicord(updater, "startCurrentVersion"); } catch (e) { error(e); }
        };
    }
};

const wrapStartup = (coreExports: DiscordDesktopCore | null | undefined) => {
    if (!coreExports?.startup || coreExports.__equicordStartupWrapped) return;
    coreExports.__equicordStartupWrapped = true;

    const origStartup = coreExports.startup;
    coreExports.startup = function (opts, ...rest) {
        try {
            const updaterModule = opts?.updater;
            const inst = updaterModule?.getUpdater?.();
            if (inst) {
                attachToUpdater(inst);
            } else if (typeof updaterModule?.tryInitUpdater === "function" && !updaterModule.__equicordTryInitWrapped) {
                updaterModule.__equicordTryInitWrapped = true;
                const origTry = updaterModule.tryInitUpdater.bind(updaterModule);
                updaterModule.tryInitUpdater = (buildInfo, repositoryUrl, useRustBspatch) => {
                    const ok = origTry(buildInfo, repositoryUrl, useRustBspatch);
                    try { attachToUpdater(updaterModule.getUpdater?.()); } catch (e) { error(e); }
                    return ok;
                };
            }
        } catch (e) {
            error("wrap updater failed:", e);
        }
        return origStartup.call(this, opts, ...rest);
    };
};

export const installHostUpdateHook = () => {
    if (hooked) return;
    hooked = true;

    const origRequire = Module.prototype.require;
    Module.prototype.require = function (this: Module, id: string) {
        const result = origRequire.call(this, id);
        if (!id.includes("discord_desktop_core")) return result;

        if (basename(id.replace(/\\/g, "/")) === "discord_desktop_core") {
            try { wrapStartup(result?.default ?? result); } catch (e) { error(e); }
            Module.prototype.require = origRequire;
        }
        return result;
    } as typeof Module.prototype.require;
};
