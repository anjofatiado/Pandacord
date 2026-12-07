import { EmojiIntention, LoadState } from "../../enums";
import { Channel, CustomEmoji, Emoji, FluxStore } from "..";


export type EmojiCategory =
    | "top guild emoji"
    | "favorites"
    | "recent"
    | "custom"
    | "people"
    | "nature"
    | "food"
    | "activity"
    | "travel"
    | "objects"
    | "symbols"
    | "flags";


export interface EmojiUsageRecord {

    totalUses: number;

    recentUses: number[];

    frecency: number;

    score: number;
}


export interface TrackOptions {

    timestamp?: number;

    usesSinceLastTrack?: number;
}


export interface EmojiFrecency {

    dirty: boolean;

    _frequently: Emoji[];

    numFrequentlyItems: number;

    maxSamples: number;

    computeBonus: () => number;

    computeWeight: (index: number) => number;

    computeFrecency: (totalUses: number, score: number, config: {

        numOfRecentUses?: number;

        maxTotalUse?: number;
    }) => number;

    calculateMaxTotalUse: boolean;

    lookupKey: (name: string) => Emoji | undefined;

    usageHistory: Record<string, EmojiUsageRecord>;

    afterCompute: () => void;


    overwriteHistory(history: Record<string, EmojiUsageRecord> | null, pendingUsages?: PendingUsage[]): void;

    markDirty(): void;

    isDirty(): boolean;

    track(key: string, options?: TrackOptions): void;

    getEntry(key: string): EmojiUsageRecord | null;

    getScore(key: string): number | null;

    getFrecency(key: string): number | null;

    compute(): void;

    get frequently(): Emoji[];
}


export interface GuildEmojis {

    id: string;

    _userId: string;

    _emojis: CustomEmoji[];

    _emojiMap: Record<string, CustomEmoji>;

    _emoticons: Emoticon[];

    _usableEmojis: CustomEmoji[];

    _canSeeServerSubIAP: boolean;

    get emojis(): CustomEmoji[];

    get usableEmojis(): CustomEmoji[];

    get emoticons(): Emoticon[];

    getEmoji(id: string): CustomEmoji | undefined;

    getUsableEmoji(id: string): CustomEmoji | undefined;

    isUsable(emoji: CustomEmoji): boolean;

    emojiIds(): string[];
}


export interface Emoticon {

    names: string[];

    surrogates: string;

    useSpriteSheet: boolean;
}


export interface PendingUsage {

    key: string;

    timestamp: number;
}


export interface EmojiStoreState {

    pendingUsages: PendingUsage[];

    emojiReactionPendingUsages: PendingUsage[];

    expandedSectionsByGuildIds: Set<string>;
}


export interface DisambiguatedEmojiContext {

    favorites: Emoji[] | null;

    favoriteNamesAndIds: Set<string> | null;

    topEmojis: Emoji[] | null;

    guildId: string | null;

    escapedEmoticonNames: string;

    disambiguatedEmoji: Emoji[];

    emoticonRegex: RegExp | null;

    frequentlyUsed: Emoji[] | null;

    frequentlyUsedReactionEmojis: Emoji[] | null;

    frequentlyUsedReactionNamesAndIds: Set<string> | null;

    unicodeAliases: Record<string, string>;

    customEmojis: Record<string, CustomEmoji>;

    groupedCustomEmojis: Record<string, CustomEmoji[]>;

    emoticonsByName: Record<string, Emoticon>;

    emojisByName: Record<string, Emoji>;

    emojisById: Record<string, CustomEmoji>;

    newlyAddedEmoji: Record<string, CustomEmoji[]>;

    isFavoriteEmojiWithoutFetchingLatest(emoji: Emoji): boolean;


    get favoriteEmojisWithoutFetchingLatest(): Emoji[];

    getDisambiguatedEmoji(): Emoji[];

    getCustomEmoji(): Record<string, CustomEmoji>;

    getGroupedCustomEmoji(): Record<string, CustomEmoji[]>;

    getByName(name: string): Emoji | undefined;

    getEmoticonByName(name: string): Emoticon | undefined;

    getById(id: string): Emoji | undefined;

    getCustomEmoticonRegex(): RegExp | null;

    getFrequentlyUsedEmojisWithoutFetchingLatest(): Emoji[];

    rebuildFrequentlyUsedReactionsEmojisWithoutFetchingLatest(): {
        frequentlyUsedReactionEmojis: Emoji[];
        frequentlyUsedReactionNamesAndIds: Set<string>;
    };

    getFrequentlyUsedReactionEmojisWithoutFetchingLatest(): Emoji[];

    isFrequentlyUsedReactionEmojiWithoutFetchingLatest(emoji: Emoji): boolean;

    rebuildFavoriteEmojisWithoutFetchingLatest(): {
        favorites: Emoji[];
        favoriteNamesAndIds: Set<string>;
    };

    getEmojiInPriorityOrderWithoutFetchingLatest(): Emoji[];

    getTopEmojiWithoutFetchingLatest(guildId: string): Emoji[];

    getNewlyAddedEmojiForGuild(guildId: string): CustomEmoji[];

    getEscapedCustomEmoticonNames(): string;

    nameMatchesChain(name: string): boolean;
}


export interface EmojiSearchOptions {

    channel: Channel;

    query: string;

    count?: number;

    intention: EmojiIntention;

    includeExternalGuilds?: boolean;

    showOnlyUnicode?: boolean;

    matchComparator?(name: string): boolean;
}


export interface EmojiSearchResults {

    locked: Emoji[];

    unlocked: Emoji[];
}


export interface TopEmojisMetadata {

    emojiIds: string[];

    topEmojisTTL: number;
}


export class EmojiStore extends FluxStore {

    get categories(): EmojiCategory[];

    get diversitySurrogate(): string;

    get emojiFrecencyWithoutFetchingLatest(): EmojiFrecency;

    get emojiReactionFrecencyWithoutFetchingLatest(): EmojiFrecency;

    get expandedSectionsByGuildIds(): Set<string>;

    get loadState(): LoadState;


    getCustomEmojiById(id?: string | null): CustomEmoji | undefined;

    getUsableCustomEmojiById(id?: string | null): CustomEmoji | undefined;

    getGuilds(): Record<string, GuildEmojis>;

    getGuildEmoji(guildId?: string | null): CustomEmoji[];

    getUsableGuildEmoji(guildId?: string | null): CustomEmoji[];

    getHiddenEmojiIds(guildId?: string | null): Set<string>;

    getNewlyAddedEmoji(guildId?: string | null): CustomEmoji[];

    getTopEmoji(guildId?: string | null): CustomEmoji[];

    getTopEmojisMetadata(guildId?: string | null): TopEmojisMetadata | undefined;

    hasFavoriteEmojis(guildId?: string | null): boolean;

    hasPendingUsage(): boolean;

    hasUsableEmojiInAnyGuild(): boolean;

    getSearchResultsOrder<T extends Emoji>(emojis: T[], query: string, count: number, intention: EmojiIntention): T[];

    getState(): EmojiStoreState;

    searchWithoutFetchingLatest(options: EmojiSearchOptions): EmojiSearchResults;

    getDisambiguatedEmojiContext(guildId?: string | null): DisambiguatedEmojiContext;
}
