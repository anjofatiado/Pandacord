import { ApplicationFlags, ApplicationIntegrationType } from "../../enums";
import { Application, ApplicationInstallParams, FluxStore, Guild, ProfileEffect,User } from "..";

export interface MutualFriend {

    key: string;

    status: "online" | "offline" | "idle" | "dnd";

    user: User;
}

export interface MutualGuild {

    guild: Guild;

    nick: string | null;

}

export interface ProfileBadge {
    id: string;
    description: string;
    icon: string;
    link?: string;
}

export interface ConnectedAccount {
    type: "twitch" | "youtube" | "skype" | "steam" | "leagueoflegends" | "battlenet" | "bluesky" | "bungie" | "reddit" | "twitter" | "twitter_legacy" | "spotify" | "facebook" | "xbox" | "samsung" | "contacts" | "instagram" | "mastodon" | "soundcloud" | "github" | "playstation" | "playstation-stg" | "epicgames" | "riotgames" | "roblox" | "paypal" | "ebay" | "tiktok" | "crunchyroll" | "domain" | "amazon-music";

    id: string;

    name: string;
    verified: boolean;
    metadata?: Record<string, string>;
    revoked: boolean;
    showActivity: boolean;
}

export interface ProfileApplication {
    id: string;
    customInstallUrl: string | undefined;
    installParams: ApplicationInstallParams | undefined;
    flags: ApplicationFlags;
    popularApplicationCommandIds?: string[];
    integrationTypesConfig: Record<ApplicationIntegrationType, Partial<{
        oauth2_install_params: ApplicationInstallParams;
    }>>;
    primarySkuId: string | undefined;
    storefront_available: boolean;
}

export interface UserProfileBase extends Pick<User, "banner"> {
    accentColor: number | null;

    badges: ProfileBadge[];
    bio: string | undefined;
    collectibles: ProfileEffect[];
    popoutAnimationParticleType: string | null;
    profileEffectExpiresAt: number | Date | undefined;
    profileEffectId: undefined | string;
    profileEffect: ProfileEffect;

    pronouns: string | "" | undefined;
    themeColors: [number, number] | undefined;
    userId: string;
}

export interface ApplicationRoleConnection {
    application: Application;
    application_metadata: Record<string, any>;
    metadata: Record<string, any>;
    platform_name: string;
    platform_username: string;
}

export interface UserProfile extends UserProfileBase, Pick<User, "premiumType"> {

    application: ProfileApplication | null;
    applicationRoleConnections: ApplicationRoleConnection[] | undefined;
    connectedAccounts: ConnectedAccount[] | undefined;
    fetchStartedAt: number;
    fetchEndedAt: number;
    legacyUsername: string | undefined;
    premiumGuildSince: Date | null;
    premiumSince: Date | null;
}

export interface WishlistSettings {
    privacy: number;
}

export class UserProfileStore extends FluxStore {
    get isSubmitting(): boolean;

    getFirstWishlistId(userId: string): string | null;
    getGuildMemberProfile(userId: string, guildId: string | undefined): UserProfileBase | null;

    getMutualFriends(userId: string): MutualFriend[] | undefined;
    getProfileReadStateSectionAckedAt(userId: string, section: string): number | null;

    getMutualFriendsCount(userId: string): number | undefined;

    getMutualGuilds(userId: string): MutualGuild[] | undefined;
    getUserProfile(userId: string): UserProfile | undefined;

    getWidgets(userId: string): any[] | undefined;
    getWishlistIds(userId: string): string[];
    getWishlistSettings(userId: string, wishlistId: string): WishlistSettings | null;

    isFetchingFriends(userId: string): boolean;

    isFetchingProfile(userId: string, guildId?: string): boolean;
    takeSnapshot(): Record<string, UserProfile>;
}
