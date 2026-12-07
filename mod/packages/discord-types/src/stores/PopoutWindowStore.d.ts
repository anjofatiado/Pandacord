import { FluxStore } from "..";


export type PopoutWindowKey =
    | "DISCORD_CHANNEL_CALL_POPOUT"
    | "DISCORD_CALL_TILE_POPOUT"
    | "DISCORD_SOUNDBOARD"
    | "DISCORD_RTC_DEBUG_POPOUT"
    | "DISCORD_CHANNEL_POPOUT"
    | "DISCORD_ACTIVITY_POPOUT"
    | "DISCORD_OVERLAY_POPOUT"
    | "DISCORD_DEVTOOLS_POPOUT";


export type PopoutWindowEventType = "loaded" | "unloaded";


export interface PopoutWindowState {

    x: number;

    y: number;

    width: number;

    height: number;

    alwaysOnTop?: boolean;
}


export interface BrowserWindowFeatures {

    toolbar?: boolean;

    menubar?: boolean;

    location?: boolean;

    directories?: boolean;

    width?: number;

    height?: number;

    defaultWidth?: number;

    defaultHeight?: number;

    left?: number;

    top?: number;

    defaultAlwaysOnTop?: boolean;

    movable?: boolean;

    resizable?: boolean;

    frame?: boolean;

    alwaysOnTop?: boolean;

    hasShadow?: boolean;

    transparent?: boolean;

    skipTaskbar?: boolean;

    titleBarStyle?: string | null;

    backgroundColor?: string;

    outOfProcessOverlay?: boolean;
}


export class PopoutWindowStore extends FluxStore {

    getWindow(key: string): Window | undefined;


    getWindowState(key: string): PopoutWindowState | undefined;


    getWindowKeys(): string[];


    getWindowOpen(key: string): boolean;


    getIsAlwaysOnTop(key: string): boolean;


    getWindowFocused(key: string): boolean;


    getWindowVisible(key: string): boolean;


    getState(): Record<string, PopoutWindowState>;


    isWindowFullyInitialized(key: string): boolean;


    isWindowFullScreen(key: string): boolean;


    unmountWindow(key: string): void;
}


export interface PopoutActions {

    open(key: string, render: (key: string) => React.ReactNode, features?: BrowserWindowFeatures): void;


    close(key: string): void;


    setAlwaysOnTop(key: string, alwaysOnTop: boolean): void;


    addStylesheet?(url: string, integrity?: string): void;


    openChannelCallPopout?(channel: { id: string; }): void;


    openCallTilePopout?(channelId: string, participantId: string): void;
}
