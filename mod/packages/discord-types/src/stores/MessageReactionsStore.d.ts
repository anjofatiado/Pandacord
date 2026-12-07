import { FluxStore, ReactionEmoji, User } from "..";


export type ReactionType = 0 | 1 | 2;

export class MessageReactionsStore extends FluxStore {

    getReactions(channelId: string, messageId: string, emoji: ReactionEmoji, limit: number, type: ReactionType): Map<string, User> | undefined;
}
