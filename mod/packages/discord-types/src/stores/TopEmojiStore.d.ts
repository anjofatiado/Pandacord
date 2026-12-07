import { FluxStore } from "..";

export interface TopEmojiState {

    topEmojisByGuildId: Record<string, string[]>;
}

export class TopEmojiStore extends FluxStore {
    getState(): TopEmojiState;
    getTopEmojiIdsByGuildId(guildId: string): string[] | undefined;
    getIsFetching(guildId: string): boolean | undefined;
}
