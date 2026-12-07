import { FluxStore } from "..";

export class TypingStore extends FluxStore {

    getTypingUsers(channelId: string): Record<string, number>;

    getTypingUsersByGuild(guildId: string): Record<string, Record<string, number>>;
    isTyping(channelId: string, userId: string): boolean;
    getCustomTypingIndicatorConfig(userId: string): unknown;
}
