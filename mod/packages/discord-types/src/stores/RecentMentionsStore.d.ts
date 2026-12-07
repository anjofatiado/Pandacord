import { FluxStore, Message } from "..";

export class RecentMentionsStore extends FluxStore {
    get hasLoadedEver(): boolean;

    get lastLoaded(): number;
    getMentions(): Message[] | null;
    getSettingsFilteredMentions(): Message[] | null;
    hasMention(messageId: string): true | undefined;
    get loading(): boolean;
    get hasMore(): boolean;
    get guildFilter(): "ALL_SERVERS" | "THIS_SERVER";
    get everyoneFilter(): boolean;
    get roleFilter(): boolean;
    get mentionsAreStale(): boolean;

    get mentionCountByChannel(): Record<string, number>;
    getMentionCountForChannel(channelId: string): number;
}
