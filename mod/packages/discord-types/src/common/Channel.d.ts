import { ChannelFlags, ChannelType, ForumLayout, PermissionOverwriteType, SafetyWarningType, UserFlags, VideoQualityMode } from "../../enums";
import { DiscordRecord } from "./Record";


export interface PermissionOverwrite {
    id: string;

    type: PermissionOverwriteType;
    deny: bigint;
    allow: bigint;
}


export interface AvatarDecorationData {
    asset: string;
    expires_at: string | null;
    skuId: string;
}


export interface ClanData {
    badge: string;
    tag: string;
    identityEnabled: boolean;
    identityGuildId: string;
}


export interface DisplayNameStyles {
    colors: number[];
    effect_id: number;
    font_id: number;
}


export interface CollectibleItem {
    asset: string;
    expires_at: string | null;
    label: string;
    palette: string;
    type: number;
    skuId: string;
}


export interface Collectibles {
    nameplate?: CollectibleItem;
}


export interface RawRecipient {
    id: string;
    avatar: string | null;
    avatar_decoration_data: AvatarDecorationData | null;
    bot: boolean;
    clan: ClanData | null;
    collectibles: Collectibles | null;
    discriminator: string;
    display_name: string | null;
    display_name_styles: DisplayNameStyles | null;
    global_name: string | null;
    primary_guild: ClanData | null;
    public_flags: UserFlags;
    username: string;
}


export interface ThreadMetadata {
    archived: boolean;
    autoArchiveDuration: number;
    archiveTimestamp: string | undefined;
    createTimestamp: string | undefined;
    locked: boolean;
    invitable: boolean;
}


export interface ChannelIconEmoji {
    id: string | null;
    name: string;
}


export interface ThreadMember {
    flags: number;
    joinTimestamp: string;
    muted: boolean;
    muteConfig: {
        end_time: string | null;
        selected_time_window: number;
    } | null;
}


export interface ForumTag {
    id: string;
    name: string;
    emojiId: string | null;
    emojiName: string | null;
    moderated: boolean;
    color: number | null;
}


export interface DefaultReactionEmoji {
    emojiId: string | null;
    emojiName: string;
}


export interface LinkedLobby {
    application_id: string;
    lobby_id: string;
    linked_by: string;
    linked_at: string;
    require_application_authorization: boolean;
}


export interface SafetyWarning {
    id: string;
    type: SafetyWarningType;
    expiry: string;
    dismiss_timestamp: string | null;
}


export type ForumSortOrder = 0 | 1;


export type ForumTagSetting = "match_all" | "match_some";


export class Channel extends DiscordRecord {
    constructor(channel: object);


    application_id: string | undefined;

    appliedTags: string[] | undefined;

    availableTags: ForumTag[] | undefined;

    bitrate_: number | undefined;

    blockedUserWarningDismissed: boolean | undefined;

    defaultAutoArchiveDuration: number | undefined;

    defaultForumLayout: ForumLayout | undefined;

    defaultReactionEmoji: DefaultReactionEmoji | undefined;

    defaultSortOrder: ForumSortOrder | undefined;

    defaultTagSetting: ForumTagSetting | undefined;

    defaultThreadRateLimitPerUser: number | undefined;

    flags_: ChannelFlags;

    guild_id: string;

    hdStreamingBuyerId: string | undefined;

    hdStreamingUntil: string | undefined;

    icon: string | undefined;

    iconEmoji: ChannelIconEmoji | undefined;

    id: string;

    isMessageRequest: boolean;

    isMessageRequestTimestamp: string | null;

    isSpam: boolean;

    lastMessageId: string | null;

    lastPinTimestamp: string | undefined;

    linkedLobby: LinkedLobby | null;

    member: ThreadMember | undefined;

    memberCount: number | undefined;

    memberIdsPreview: string[] | undefined;

    memberListId: string | undefined;

    messageCount: number | undefined;

    name: string;

    nicks: Record<string, string>;

    nsfw_: boolean;

    originChannelId: string | undefined;

    ownerId: string | undefined;

    parent_id: string;

    parentChannelThreadType: ChannelType | undefined;

    permissionOverwrites_: Record<string, PermissionOverwrite>;

    position_: number;

    rateLimitPerUser_: number;

    rawRecipients: RawRecipient[];

    recipientFlags: number;

    recipients: string[];

    rtcRegion: string | null;

    safetyWarnings: SafetyWarning[];

    template: string | undefined;

    themeColor: number | undefined;

    threadMetadata: ThreadMetadata | undefined;

    topic_: string | null;

    totalMessageSent: number | undefined;

    type: ChannelType;

    userLimit_: number | undefined;

    version: number | undefined;

    videoQualityMode: VideoQualityMode | undefined;


    get accessPermissions(): bigint;

    get bitrate(): number;

    get flags(): ChannelFlags;

    get isHDStreamSplashed(): boolean;

    get nsfw(): boolean;

    get permissionOverwrites(): Record<string, PermissionOverwrite>;

    get position(): number;

    get rateLimitPerUser(): number;

    get topic(): string;

    get userLimit(): number;


    computeLurkerPermissionsAllowList(): bigint | undefined;

    getApplicationId(): string | undefined;

    getDefaultLayout(): ForumLayout;

    getDefaultSortOrder(): ForumSortOrder;

    getDefaultTagSetting(): ForumTagSetting;

    getGuildId(): string;

    getRecipientId(): string | undefined;

    hasFlag(flag: number): boolean;

    merge(props: Record<string, unknown>): this;

    set(key: string, value: unknown): this;

    toJS(): Record<string, unknown>;

    isActiveThread(): boolean;

    isAnnouncementThread(): boolean;

    isArchivedLockedThread(): boolean;

    isArchivedThread(): boolean;

    isCategory(): boolean;

    isDM(): boolean;

    isDirectory(): boolean;

    isForumChannel(): boolean;

    isForumLikeChannel(): boolean;

    isForumPost(): boolean;

    isGroupDM(): boolean;

    isGuildStageVoice(): boolean;

    isGuildVocal(): boolean;

    isGuildVocalOrThread(): boolean;

    isGuildVoice(): boolean;

    isGuildVoiceOrThread(): boolean;

    isListenModeCapable(): boolean;

    isLockedThread(): boolean;

    isManaged(): boolean;

    isMediaChannel(): boolean;

    isMediaPost(): boolean;

    isModeratorReportChannel(): boolean;

    isMultiUserDM(): boolean;

    isNSFW(): boolean;

    isObfuscated(): boolean;

    isOwner(userId: string): boolean;

    isPrivate(): boolean;

    isRingable(): boolean;

    isRoleSubscriptionTemplatePreviewChannel(): boolean;

    isScheduledForDeletion(): boolean;

    isSystemDM(): boolean;

    isThread(): boolean;

    isVocal(): boolean;

    isVocalThread(): boolean;


    addRecipient(userId: string, nick?: string | null, currentUserId?: string): this;

    removeRecipient(userId: string): this;
}
