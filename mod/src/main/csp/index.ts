/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { NativeSettings, RendererSettings } from "@main/settings";
import { session } from "electron";

type PolicyMap = Record<string, string[]>;

export const ConnectSrc = ["connect-src"];
export const ImageSrc = [...ConnectSrc, "img-src"];
export const CssSrc = ["style-src", "font-src"];
export const ImageAndMediaSrc = [...ImageSrc, "media-src"];
export const ImageAndCssSrc = [...ImageSrc, ...CssSrc];
export const ImageScriptsAndCssSrc = [...ImageAndCssSrc, "script-src", "worker-src"];
export const ImageMediaAndCssSrc = [...ImageAndMediaSrc, ...CssSrc];


export const CspPolicies: PolicyMap = {
    "http://localhost:*": ImageAndCssSrc,
    "http://127.0.0.1:*": ImageAndCssSrc,
    "localhost:*": ImageAndCssSrc,
    "127.0.0.1:*": ImageAndCssSrc,
    "ws://localhost:*": ConnectSrc,
    "ws://127.0.0.1:*": ConnectSrc,

    "*.github.io": ImageAndCssSrc,
    "github.com": ImageMediaAndCssSrc,
    "raw.githubusercontent.com": ImageMediaAndCssSrc,
    "*.gitlab.io": ImageAndCssSrc,
    "gitlab.com": ImageAndCssSrc,
    "*.codeberg.page": ImageAndCssSrc,
    "codeberg.org": ImageAndCssSrc,

    "*.githack.com": ImageAndCssSrc,
    "jsdelivr.net": ImageAndCssSrc,

    "fonts.googleapis.com": [...ConnectSrc, ...CssSrc],

    "i.imgur.com": ImageSrc,
    "i.ibb.co": ImageSrc,
    "i.pinimg.com": ImageSrc,
    "files.catbox.moe": ImageAndCssSrc,

    "cdn.discordapp.com": ImageMediaAndCssSrc,
    "media.discordapp.net": ImageSrc,

    "cdnjs.cloudflare.com": ImageScriptsAndCssSrc,
    "cdn.jsdelivr.net": ImageScriptsAndCssSrc,

    "api.github.com": ConnectSrc,
    "ws.audioscrobbler.com": ConnectSrc,
    "musicbrainz.org": ConnectSrc,
    "*.listenbrainz.org": ConnectSrc,
    "coverartarchive.org": ConnectSrc,
    "archive.org": ConnectSrc,
    "*.archive.org": ConnectSrc,
    "translate-pa.googleapis.com": ConnectSrc,
    "*.vencord.dev": ImageSrc,
    "manti.vendicated.dev": ImageSrc,
    "decor.fieryflames.dev": ConnectSrc,
    "ugc.decor.fieryflames.dev": ImageSrc,
    "sponsor.ajay.app": ConnectSrc,
    "dearrow-thumb.ajay.app": ImageSrc,
    "usrbg.is-hardly.online": ImageSrc,
    "icons.duckduckgo.com": ImageSrc,

    "*.tenor.com": ImageAndMediaSrc,
    "*.tenor.co": ImageAndMediaSrc,
    "*.giphy.com": ImageAndMediaSrc,

    "equicord.org": ImageSrc,
    "*.equicord.org": ImageSrc,

    "fonts.gstatic.com": [...ConnectSrc, ...CssSrc],
    "fonts.google.com": ConnectSrc,
    "images-ext-1.discordapp.net": ImageSrc,
    "images-ext-2.discordapp.net": ImageSrc,
    "static.klipy.com": ImageAndMediaSrc,
    "avatars.githubusercontent.com": ImageSrc,
    "api.spotify.com": ConnectSrc,
    "*.scdn.co": ImageAndMediaSrc,
    "*.sndcdn.com": ImageAndMediaSrc,
    "*.mzstatic.com": ImageSrc,
    "audio-ssl.itunes.apple.com": ImageAndMediaSrc,
    "*.tidal.com": ImageAndMediaSrc,
    "embed.tidal.com": ["frame-src"],
    "lrclib.net": ConnectSrc,
    "spotify-lyrics-api-pi.vercel.app": ConnectSrc,
    "translate.googleapis.com": ConnectSrc,
    "dc.songspotlight.nexpid.xyz": ConnectSrc,
    "api.stats.fm": ConnectSrc,
    "timezone.creations.works": ConnectSrc,
    "openrouter.ai": ConnectSrc,
    "aiapi.serversmp.xyz": ConnectSrc,
    "embed.sammcheese.net": ConnectSrc,
    "encrypting.host": ConnectSrc,
    "api.thecatapi.com": ConnectSrc,
    "api.thedogapi.com": ConnectSrc,
    "www.reddit.com": ConnectSrc,
    "nekos.best": ConnectSrc,
    "huggingface.co": ConnectSrc,
    "*.huggingface.co": ConnectSrc,
    "*.hf.co": ConnectSrc,
    "st.ayaka.one": ImageSrc,
    "placeholder.nin0.dev": ImageSrc,
    "twemoji.maxcdn.com": ImageSrc,
    "shiggy.thororen.com": ImageSrc,

    "gb.obamabot.me": ImageSrc,
    "nekocord.dev": ImageSrc,
    "paicord.llsc12.me": ImageSrc,
    "file.coffee": ImageSrc,
    "backend.aliucord.com": ImageSrc,
    "sysspa.alyxia.dev": ImageSrc,
};

const findHeader = (headers: PolicyMap, headerName: Lowercase<string>) => {
    return Object.keys(headers).find(h => h.toLowerCase() === headerName);
};

const parsePolicy = (policy: string): PolicyMap => {
    const result: PolicyMap = {};
    policy.split(";").forEach(directive => {
        const [directiveKey, ...directiveValue] = directive.trim().split(/\s+/g);
        if (directiveKey && !Object.prototype.hasOwnProperty.call(result, directiveKey)) {
            result[directiveKey] = directiveValue;
        }
    });

    return result;
};

const stringifyPolicy = (policy: PolicyMap): string =>
    Object.entries(policy)
        .filter(([, values]) => values?.length)
        .map(directive => directive.flat().join(" "))
        .join("; ");

const patchCsp = (headers: PolicyMap) => {
    const reportOnlyHeader = findHeader(headers, "content-security-policy-report-only");
    if (reportOnlyHeader)
        delete headers[reportOnlyHeader];

    const header = findHeader(headers, "content-security-policy");

    if (header) {
        const csp = parsePolicy(headers[header][0]);

        const pushDirective = (directive: string, ...values: string[]) => {
            csp[directive] ??= [...(csp["default-src"] ?? [])];
            csp[directive].push(...values);
        };

        pushDirective("style-src", "'unsafe-inline'");
        // we could make unsafe-inline safe by using strict-dynamic with a random nonce on our Vencord loader script https://content-security-policy.com/strict-dynamic/
        pushDirective("script-src", "'unsafe-inline'", "'unsafe-eval'");

        for (const directive of ["style-src", "connect-src", "img-src", "font-src", "media-src", "worker-src"]) {
            pushDirective(directive, "blob:", "data:", "vencord:", "vesktop:", "equicord:", "equibop:");
        }

        for (const [host, directives] of Object.entries(NativeSettings.store.customCspRules)) {
            for (const directive of directives) {
                pushDirective(directive, host);
            }
        }

        for (const [host, directives] of Object.entries(CspPolicies)) {
            for (const directive of directives) {
                pushDirective(directive, host);
            }
        }

        headers[header] = [stringifyPolicy(csp)];
    }
};

export function isHostAllowed(host: string, directives: string[]) {
    return [...Object.entries(CspPolicies), ...Object.entries(NativeSettings.store.customCspRules)].some(([source, allowed]) =>
        (source === host || source.startsWith("*.") && host.endsWith(source.slice(1)) || source.endsWith(":*") && host.startsWith(source.slice(0, -1)))
        && directives.every(d => allowed.includes(d))
    );
}

function migrateThemeLinks() {
    if (NativeSettings.store.migratedThemeLinkCsp) return;

    const { themeLinks = [], enabledThemeLinks = [] } = RendererSettings.store;
    for (const link of new Set([...themeLinks, ...enabledThemeLinks])) {
        const url = URL.parse(link.replace(/^@(light|dark) /, ""));
        if (url?.protocol !== "https:") continue;

        if (!isHostAllowed(url.host, ["style-src"])) NativeSettings.store.customCspRules[url.host] = ["style-src", "img-src", "font-src"];
    }

    NativeSettings.store.migratedThemeLinkCsp = true;
}

export function initCsp() {
    migrateThemeLinks();

    session.defaultSession.webRequest.onHeadersReceived(({ responseHeaders, resourceType, url }, cb) => {
        if (responseHeaders) {
            if (url === DESKTOP_MONACO_EDITOR_URL) {
                const header = findHeader(responseHeaders, "content-type") ?? "content-type";
                responseHeaders[header] = ["text/html"];
            }
            if (resourceType === "mainFrame")
                patchCsp(responseHeaders);

            if (resourceType === "stylesheet") {
                const header = findHeader(responseHeaders, "content-type");
                if (header)
                    responseHeaders[header] = ["text/css"];
            }
        }

        cb({ cancel: false, responseHeaders });
    });

    session.defaultSession.webRequest.onHeadersReceived = () => { };
}
