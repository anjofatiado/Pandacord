import { FluxStore } from "..";

export interface WindowSize {
    width: number;
    height: number;
}

export class WindowStore extends FluxStore {

    getFocusedWindowId(): string | null;
    getLastFocusedWindowId(): string;

    isAppFocused(): boolean;

    isElementFullScreen(windowId?: string): boolean;

    isFocused(windowId?: string): boolean;

    isVisible(windowId?: string): boolean;

    windowSize(windowId?: string): WindowSize;
}
