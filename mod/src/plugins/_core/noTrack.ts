/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2022 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { definePluginSettings } from "@api/Settings";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, StartAt } from "@utils/types";
import { WebpackRequire } from "@vencord/discord-types/webpack";
import { Flux, FluxDispatcher } from "@webpack/common";

const settings = definePluginSettings({
    disableAnalytics: {
        type: OptionType.BOOLEAN,
        description: "Block Discord's tracking analytics",
        default: true,
        restartNeeded: true
    },
    disableStackDumping: {
        type: OptionType.BOOLEAN,
        description: "Print a native stack trace to the console when Discord crashes. Requires full restart.",
        default: false,
        restartNeeded: true,
        target: "DESKTOP"
    },
    allowBadgeTracking: {
        type: OptionType.BOOLEAN,
        description: "Still send the events needed for badges to track your progress (eg: hours played, hours streamed)",
        default: true,
        restartNeeded: true,
        disabled() { return !this.store.disableAnalytics; }
    }
});

const gameEvents = new Set(["launch_game", "running_game_heartbeat"]);
const streamEvents = new Set(["media_session_joined", "video_stream_started", "video_stream_ended"]);

export default definePlugin({
    name: "NoTrack",
    description: "Disable Discord's tracking (analytics/'science'), metrics and Sentry crash reporting",
    authors: [Devs.Cyn, Devs.Ven, Devs.Nuckyz, Devs.Arrow, Devs.Cramber],
    tags: ["Utility"],
    required: true,

    settings,

    patches: [
        {
            find: "AnalyticsActionHandlers.handle",
            predicate: () => settings.store.disableAnalytics && !settings.store.allowBadgeTracking,
            replacement: {
                match: /\(0,\i\.analyticsTrackingStoreMaker\)/,
                replace: "$self.analyticsTrackingStoreMaker",
            },
        },
        {
            find: '"AnalyticsTrackingStore"',
            predicate: () => settings.store.disableAnalytics && settings.store.allowBadgeTracking,
            group: true,
            replacement: [
                {
                    match: /handleTrack=function\((\i)\){/,
                    replace: "$&if(!$self.isBadgeEvent($1.event,$1.properties))return false;"
                },
                {
                    match: /function \i\((\i),\i\){(?=let \i=Date\.now\(\))/,
                    replace: "$&$1=$1.filter(e=>$self.isBadgeEvent(e.type,e.properties));if(!$1.length)return Promise.resolve();"
                }
            ]
        },
        {
            find: ".METRICS_V2",
            replacement: [
                {
                    match: /this\._intervalId=/,
                    replace: "this._intervalId=void 0&&"
                },
                {
                    match: /(?:increment|distribution)\(\i(?:,\i)?\){/g,
                    replace: "$&return;"
                }
            ]
        },
        {
            find: ".BetterDiscord||null!=",
            replacement: {
                match: /(?=let \i=window;)/,
                replace: "return false;"
            }
        }
    ],

    flux: {
        TRACK(event) {
            event?.resolve?.();
        }
    },

    startAt: StartAt.Init,
    start() {

        Object.defineProperty(Function.prototype, "d", {
            configurable: true,

            set(this: WebpackRequire, esmDeclareFunc: WebpackRequire["d"]) {
                Object.defineProperty(this, "d", {
                    value: esmDeclareFunc,
                    configurable: true,
                    enumerable: true,
                    writable: true
                });

                const { stack } = new Error();
                if (this.c != null || !stack?.includes("http") || !String(this).includes("exports:{}")) {
                    return;
                }

                const assetPath = stack.match(/http.+?(?=:\d+?:\d+?$)/m)?.[0];
                if (!assetPath) {
                    return;
                }

                const srcRequest = new XMLHttpRequest();
                srcRequest.open("GET", assetPath, false);
                srcRequest.send();

                if (!srcRequest.responseText.includes(".DiscordSentry=")) {
                    return;
                }

                new Logger("NoTrack", "#8caaee").info("Disabling Sentry by erroring its WebpackInstance");

                Reflect.deleteProperty(Function.prototype, "d");
                Reflect.deleteProperty(window, "DiscordSentry");

                throw new Error("Sentry successfully disabled");
            }
        });

        Object.defineProperty(window, "DiscordSentry", {
            configurable: true,

            set() {
                new Logger("NoTrack", "#8caaee").error("Failed to disable Sentry. Falling back to deleting window.DiscordSentry");

                Reflect.deleteProperty(Function.prototype, "d");
                Reflect.deleteProperty(window, "DiscordSentry");
            }
        });
    },

    isBadgeEvent(type: string, properties?: Record<string, unknown>) {
        if (gameEvents.has(type)) return true;

        return streamEvents.has(type) && properties?.context === "stream" && properties.participant_type !== "receiver";
    },

    analyticsTrackingStoreMaker() {
        class AnalyticsTrackingStoreStub extends Flux.Store {
            static displayName = "AnalyticsTrackingStore";

            requestDrain() { }

            async submitEventsImmediately() {

                throw {
                    ok: false,
                    status: 500,
                    body: {
                        message: "Analytics tracking is disabled by NoTrack",
                        code: 0
                    },
                    headers: {},
                    text: JSON.stringify({
                        message: "Analytics tracking is disabled by NoTrack",
                        code: 0
                    })
                };
            }
        }

        return new AnalyticsTrackingStoreStub(FluxDispatcher);
    }
});
