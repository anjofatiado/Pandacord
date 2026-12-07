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

import { AudioProcessor } from "@api/AudioPlayer";
import type { ProfileBadge } from "@api/Badges";
import type { ChatBarButtonData, ChatBarButtonWrapperData } from "@api/ChatButtons";
import type { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { HeaderBarButtonData } from "@api/HeaderBar";
import type { MemberListDecoratorFactory } from "@api/MemberListDecorators";
import type { MessageAccessoryFactory } from "@api/MessageAccessories";
import type { MessageDecorationFactory } from "@api/MessageDecorations";
import type { MessageClickListener, MessageEditListener, MessageSendListener } from "@api/MessageEvents";
import type { MessagePopoverButtonData } from "@api/MessagePopover";
import type { NicknameIconFactory } from "@api/NicknameIcons";
import { ProfileCollectionData } from "@api/ProfileCollections";
import { ProfileSectionData } from "@api/ProfileSections";
import type { UserAreaButtonData } from "@api/UserArea";
import type { Command, FluxEvents } from "@vencord/discord-types";
import type { ReactNode } from "react";
import type { LiteralUnion } from "type-fest";

export default function definePlugin<P extends PluginDef>(p: P & Record<PropertyKey, any>) {
    return p as typeof p & Plugin;
}

export function makeRange(start: number, end: number, step = 1) {
    const ranges: number[] = [];
    for (let value = start; value <= end; value += step) {
        ranges.push(Math.round(value * 100) / 100);
    }
    return ranges;
}

export const PluginTags = [
    "Accessibility",
    "Activity",
    "Appearance",
    "Chat",
    "Commands",
    "Console",
    "Customisation",
    "Developers",
    "Emotes",
    "Friends",
    "Fun",
    "Media",
    "Notifications",
    "Organisation",
    "Privacy",
    "Reactions",
    "Roles",
    "Servers",
    "Shortcuts",
    "Utility",
    "Voice"
] as const;

export type PluginTag = typeof PluginTags[number];

export type ReplaceFn = (match: string, ...groups: string[]) => string;

export interface PatchReplacement {
    match: string | RegExp;
    replace: string | ReplaceFn;
    /** Do not warn if this replacement did no changes */
    noWarn?: boolean;
    /**
     * A function which returns whether this patch replacement should be applied.
     * This is ran before patches are registered, so if this returns false, the patch will never be registered.
     */
    predicate?(): boolean;
    fromBuild?: number;
    toBuild?: number;
}

export interface Patch {
    plugin: string;
    find: string | RegExp;
    replacement: PatchReplacement | PatchReplacement[];
    all?: boolean;
    /** Do not warn if this patch did no changes */
    noWarn?: boolean;
    group?: boolean;
    /**
     * A function which returns whether this patch replacement should be applied.
     * This is ran before patches are registered, so if this returns false, the patch will never be registered.
     */
    predicate?(): boolean;
    fromBuild?: number;
    toBuild?: number;
}

export interface PluginAuthor {
    name: string;
    id: BigInt;
}

export interface Plugin extends PluginDef {
    patches?: Patch[];
    started: boolean;
    isDependency?: boolean;
}

export type IconComponent = (props: IconProps & Record<string, any>) => ReactNode;
export type IconProps = { height?: number | string; width?: number | string; className?: string; };
export interface PluginDef {
    name: string;
    description: string;
    searchTerms?: string[];
    tags?: PluginTag[];
    authors: PluginAuthor[];
    start?(): void;
    stop?(): void;
    patches?: Omit<Patch, "plugin">[];
    commands?: Command[];
    dependencies?: string[],
    required?: boolean;
    hidden?: boolean;
    enabledByDefault?: boolean;
    requiresRestart?: boolean;
    startAt?: StartAt,
    reporterTestable?: number;
    settings?: DefinedSettings;
    settingsAboutComponent?: React.ComponentType<{}>;
    flux?: Partial<{
        [E in LiteralUnion<FluxEvents, string>]: (event: any) => void | Promise<void>;
    }>;
    contextMenus?: Record<string, NavContextMenuPatchCallback>;
    toolboxActions?: Record<string, () => void> | (() => ReactNode);

    managedStyle?: string;

    userProfileBadge?: ProfileBadge;
    userProfileBadges?: ProfileBadge[];

    messagePopoverButton?: MessagePopoverButtonData;
    chatBarButton?: ChatBarButtonData;

    onMessageClick?: MessageClickListener;
    onBeforeMessageSend?: MessageSendListener;
    onBeforeMessageEdit?: MessageEditListener;

    renderMessageAccessory?: MessageAccessoryFactory;
    renderMessageDecoration?: MessageDecorationFactory;

    renderMemberListDecorator?: MemberListDecoratorFactory;

    renderNicknameIcon?: NicknameIconFactory;
    headerBarButton?: HeaderBarButtonData;
    audioProcessor?: AudioProcessor;
    userAreaButton?: UserAreaButtonData;
    renderProfileCollection?: ProfileCollectionData;
    chatBarButtonWrapper?: ChatBarButtonWrapperData;
    renderProfileSection?: ProfileSectionData;

    isModified?: boolean;
}

export const enum StartAt {
    Init = "Init",
    DOMContentLoaded = "DOMContentLoaded",
    WebpackReady = "WebpackReady"
}

export const enum ReporterTestable {
    None = 1 << 1,
    Start = 1 << 2,
    Patches = 1 << 3,
    FluxEvents = 1 << 4
}

export function defineDefault<T = any>(value: T) {
    return value;
}

export const enum OptionType {
    STRING,
    NUMBER,
    BIGINT,
    BOOLEAN,
    SELECT,
    SLIDER,
    COMPONENT,
    CUSTOM
}

export type SettingsDefinition = Record<string, PluginSettingDef>;
export type SettingsChecks<D extends SettingsDefinition> = {
    [K in keyof D]?: D[K] extends PluginSettingComponentDef ? IsDisabledOrHidden<DefinedSettings<D>> :
    (IsDisabledOrHidden<DefinedSettings<D>> & IsValid<PluginSettingType<D[K]>, DefinedSettings<D>>);
};

export type PluginSettingDef =
    | PluginSettingCustomDef
    | PluginSettingComponentDef
    | PluginSettingStringDef
    | PluginSettingNumberDef
    | PluginSettingBooleanDef
    | PluginSettingSelectDef
    | PluginSettingSliderDef
    | PluginSettingBigIntDef;

export interface PluginSettingDefCommon extends IsDisabledOrHidden, IsValid<unknown> {
    description: string;
    displayName?: string;
    placeholder?: string;
    onChange?(newValue: any): void;
    restartNeeded?: boolean;
    componentProps?: Record<string, any>;
    target?: "WEB" | "DESKTOP" | "BOTH";
}

interface IsDisabledOrHidden<D extends DefinedSettings = DefinedSettings> {
    disabled?: boolean | ((this: D) => boolean);
    hidden?: boolean | ((this: D) => boolean);
}

interface IsValid<T, D extends DefinedSettings = DefinedSettings> {
    isValid?(this: D, value: T): boolean | string;
}

export interface PluginSettingStringDef extends PluginSettingDefCommon {
    type: OptionType.STRING;
    default?: string;
    multiline?: boolean;
}
export interface PluginSettingNumberDef extends PluginSettingDefCommon {
    type: OptionType.NUMBER;
    default?: number;
    min?: number;
    max?: number;
}
export interface PluginSettingBigIntDef extends PluginSettingDefCommon {
    type: OptionType.BIGINT;
    default?: BigInt;
    min?: bigint;
    max?: bigint;
}
export interface PluginSettingBooleanDef extends PluginSettingDefCommon {
    type: OptionType.BOOLEAN;
    default?: boolean;
}

export interface PluginSettingSelectDef extends PluginSettingDefCommon {
    type: OptionType.SELECT;
    options: readonly PluginSettingSelectOption[];
}

export interface PluginSettingSelectOption {
    label: string;
    value: string | number | boolean;
    default?: boolean;
}

export interface PluginSettingCustomDef extends PluginSettingDefCommon {
    type: OptionType.CUSTOM;
    default?: any;
    onChange?: PluginSettingDefCommon["onChange"];
}

export interface PluginSettingSliderDef extends PluginSettingDefCommon {
    type: OptionType.SLIDER;
    markers: number[];
    default: number;
    stickToMarkers?: boolean;
}

export interface PluginSettingComponentDef extends Omit<PluginSettingDefCommon, "description" | "placeholder" | "displayName"> {
    type: OptionType.COMPONENT;
    component: (props: PluginSettingComponentProps) => ReactNode | Promise<ReactNode>;
    default?: any;
}
export interface PluginSettingComponentProps {
    setValue(newValue: any): void;
    option: PluginSettingComponentDef;
    closePluginSettings(): void;
}

type PluginSettingType<O extends PluginSettingDef> = O extends PluginSettingStringDef ? string :
    O extends PluginSettingNumberDef ? number :
    O extends PluginSettingBigIntDef ? BigInt :
    O extends PluginSettingBooleanDef ? boolean :
    O extends PluginSettingSelectDef ? O["options"][number]["value"] :
    O extends PluginSettingSliderDef ? number :
    O extends PluginSettingComponentDef ? O extends { default: infer Default; } ? Default : any :
    O extends PluginSettingCustomDef ? O extends { default: infer Default; } ? Default : any :
    never;

type PluginSettingDefaultType<O extends PluginSettingDef> = O extends PluginSettingSelectDef ? (
    O["options"] extends { default?: boolean; }[] ? O["options"][number]["value"] : undefined
) : O extends { default: infer T; } ? T : undefined;

type SettingsStore<D extends SettingsDefinition> = {
    [K in keyof D]: PluginSettingType<D[K]> | PluginSettingDefaultType<D[K]>;
};

export interface DefinedSettings<
    Def extends SettingsDefinition = SettingsDefinition,
    PrivateSettings extends object = {}
> {
    def: Def;
    store: SettingsStore<Def> & PrivateSettings;
    plain: SettingsStore<Def> & PrivateSettings;
    use<F extends Extract<keyof Def | keyof PrivateSettings, string>>(filter?: F[]): Pick<SettingsStore<Def> & PrivateSettings, F>;
    pluginName: string;
    withPrivateSettings<T extends object>(): DefinedSettings<Def, T>;
}

export type PartialExcept<T, R extends keyof T> = Partial<T> & Required<Pick<T, R>>;

export type IpcRes<V = any> = { ok: true; value: V; } | { ok: false, error: any; };

export type PluginNative<PluginExports extends Record<string, (event: Electron.IpcMainInvokeEvent, ...args: any[]) => any>> = {
    [key in keyof PluginExports]:
    PluginExports[key] extends (event: Electron.IpcMainInvokeEvent, ...args: infer Args) => infer Return
    ? (...args: Args) => Return extends Promise<any> ? Return : Promise<Return>
    : never;
};

export type AllOrNothing<T> = T | { [K in keyof T]?: never; };

export type ConstEnumToRuntimeEnum<T> = {
    [K in keyof T as T[K] extends number ? T[K] : never]: K;
} & {
    [K in keyof T]: T[K];
};
