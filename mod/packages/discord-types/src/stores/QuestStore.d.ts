import {
    QuestDismissibleContentFlags,
    QuestErrorType,
    QuestFeature,
    QuestPlacement,
    QuestPlatform,
    QuestPlatformMode,
    QuestRewardAssignmentMethod,
    QuestRewardExpirationMode,
    QuestRewardType,
    QuestSharePolicy,
    QuestTargetedContent,
    QuestTaskJoinOperator,
    QuestTaskType,
    QuestTranscriptFetchStatus,
} from "../../enums";
import { FluxStore } from "./FluxStore";


export interface QuestVideoAsset {

    url: string;

    width: number;

    height: number;

    thumbnail: string;

    caption?: string;

    transcript?: string;
}


export interface QuestTaskVideoAssets {

    video: QuestVideoAsset;

    videoLowRes?: QuestVideoAsset;

    videoHls?: QuestVideoAsset;
}


export interface QuestTaskVideoMessages {
    videoTitle: string;
}


export interface QuestTaskAchievementMessages {
    taskTitle: string;
    taskDescription: string;
}


export interface QuestTaskApplication {

    id: string;
}


interface QuestTaskBase {

    target: number;
}


export interface QuestTaskPlayOnDesktop extends QuestTaskBase {
    type: QuestTaskType.PLAY_ON_DESKTOP;

    applications: QuestTaskApplication[];
}


export interface QuestTaskPlayOnDesktopV2 extends QuestTaskBase {
    type: QuestTaskType.PLAY_ON_DESKTOP_V2;
    applications: QuestTaskApplication[];
}


export interface QuestTaskStreamOnDesktop extends QuestTaskBase {
    type: QuestTaskType.STREAM_ON_DESKTOP;
    applications: QuestTaskApplication[];
}


export interface QuestTaskPlayActivity extends QuestTaskBase {
    type: QuestTaskType.PLAY_ACTIVITY;
    applications: QuestTaskApplication[];
}


export interface QuestTaskPlayOnXbox extends QuestTaskBase {
    type: QuestTaskType.PLAY_ON_XBOX;

    externalIds: string[];
    applications: QuestTaskApplication[];
}


export interface QuestTaskPlayOnPlayStation extends QuestTaskBase {
    type: QuestTaskType.PLAY_ON_PLAYSTATION;

    externalIds: string[];
    applications: QuestTaskApplication[];
}


export interface QuestTaskWatchVideo extends QuestTaskBase {
    type: QuestTaskType.WATCH_VIDEO;
    assets: QuestTaskVideoAssets;
    messages: QuestTaskVideoMessages;
}


export interface QuestTaskWatchVideoOnMobile extends QuestTaskBase {
    type: QuestTaskType.WATCH_VIDEO_ON_MOBILE;
    assets: QuestTaskVideoAssets;
    messages: QuestTaskVideoMessages;
}


export interface QuestTaskAchievementInGame extends QuestTaskBase {
    type: QuestTaskType.ACHIEVEMENT_IN_GAME;

    eventName: string;
    messages: QuestTaskAchievementMessages;
    applications: QuestTaskApplication[];
}


export interface QuestTaskAchievementInActivity extends QuestTaskBase {
    type: QuestTaskType.ACHIEVEMENT_IN_ACTIVITY;
    eventName: string;
    messages: QuestTaskAchievementMessages;
    applications: QuestTaskApplication[];
}


export type QuestTask =
    | QuestTaskPlayOnDesktop
    | QuestTaskPlayOnDesktopV2
    | QuestTaskStreamOnDesktop
    | QuestTaskPlayActivity
    | QuestTaskPlayOnXbox
    | QuestTaskPlayOnPlayStation
    | QuestTaskWatchVideo
    | QuestTaskWatchVideoOnMobile
    | QuestTaskAchievementInGame
    | QuestTaskAchievementInActivity;


export interface QuestTaskConfig {

    tasks: Partial<Record<QuestTaskType, QuestTask>>;

    joinOperator: QuestTaskJoinOperator;
}


export interface QuestRewardMessages {

    redemptionInstructionsByPlatform: Partial<Record<QuestPlatform, string>>;

    name: string;

    nameWithArticle: string;
}


interface QuestRewardBase {

    skuId: string;
    messages: QuestRewardMessages;
}


export interface QuestRewardCode extends QuestRewardBase {
    type: QuestRewardType.REWARD_CODE;

    asset?: string;

    assetVideo?: string | null;

    approximateCount?: number | null;

    redemptionLink?: string | null;
}


export interface QuestRewardInGame extends QuestRewardBase {
    type: QuestRewardType.IN_GAME;
    asset?: string;
    assetVideo?: string | null;
}


export interface QuestRewardCollectible extends QuestRewardBase {
    type: QuestRewardType.COLLECTIBLE;
    asset?: string;
    assetVideo?: string | null;

    expiresAt?: string;

    expirationMode?: QuestRewardExpirationMode;

    expiresAtPremium?: string | null;
}


export interface QuestRewardVirtualCurrency extends QuestRewardBase {
    type: QuestRewardType.VIRTUAL_CURRENCY;

    orbQuantity: number;
}


export interface QuestRewardFractionalPremium extends QuestRewardBase {
    type: QuestRewardType.FRACTIONAL_PREMIUM;
    asset?: string;
    assetVideo?: string | null;

    quantity: number;
}


export type QuestReward =
    | QuestRewardCode
    | QuestRewardInGame
    | QuestRewardCollectible
    | QuestRewardVirtualCurrency
    | QuestRewardFractionalPremium;


export interface QuestRewardsConfig {

    assignmentMethod: QuestRewardAssignmentMethod;

    rewards: QuestReward[];

    rewardsExpireAt: string;

    platforms: QuestPlatform[];
}


export interface QuestAssets {

    hero: string;

    heroVideo: string | null;

    questBarHero: string;

    questBarHeroVideo: string | null;

    gameTile: string;

    logotype: string;

    gameTileLight: string;

    gameTileDark: string;

    logotypeLight: string;

    logotypeDark: string;
}


export interface QuestColors {

    primary: string;

    secondary: string;
}


export interface QuestMessages {

    questName: string;

    gameTitle: string;

    gamePublisher: string;
}


export interface QuestApplication {

    id: string;

    name: string;
}


export interface QuestCtaPlatformConfig {

    androidAppId?: string;

    iosAppId?: string;
}


export interface QuestCtaConfig {

    link: string;

    buttonLabel: string;

    subtitle?: string;

    android?: QuestCtaPlatformConfig;

    ios?: QuestCtaPlatformConfig;
}


export interface QuestCosponsorMetadata {

    name: string;

    logotype: string;

    redemptionInstructions: string;

    logotypeLight: string;

    logotypeDark: string;
}


export interface QuestConfig {

    id: string;

    configVersion: number;

    startsAt: string;

    expiresAt: string;

    features: QuestFeature[];

    application: QuestApplication;

    assets: QuestAssets;

    colors: QuestColors;

    messages: QuestMessages;

    taskConfigV2: QuestTaskConfig;

    rewardsConfig: QuestRewardsConfig;

    cosponsorMetadata?: QuestCosponsorMetadata;

    sharePolicy: QuestSharePolicy;

    ctaConfig: QuestCtaConfig;
}


export interface QuestProgressHeartbeat {

    lastBeatAt: string;

    expiresAt: string | null;
}


export interface QuestTaskProgress {

    eventName: string;

    value: number;

    updatedAt: string;

    completedAt: string | null;

    heartbeat: QuestProgressHeartbeat | null;
}


export interface QuestUserStatus {

    userId: string;

    questId: string;

    enrolledAt: string;

    completedAt: string | null;

    claimedAt: string | null;

    claimedTier: number | null;

    lastStreamHeartbeatAt: string | null;

    streamProgressSeconds: number;

    dismissedQuestContent: QuestDismissibleContentFlags;

    progress: Record<string, QuestTaskProgress>;
}


export interface Quest {

    id: string;

    preview: boolean;

    config: QuestConfig;

    userStatus: QuestUserStatus | null;

    targetedContent: QuestTargetedContent[];
}


export interface ExcludedQuest {

    id: string;

    replacementId: string;
}


export interface EarnedQuestDeliveryDecision {

    fetchedAt: number;

    ttlMillis: number;
    shouldDeliver: boolean;
}


export interface EarnedQuestDeliveryDecisions {
    earnedDecisionByQuestId: Map<string, EarnedQuestDeliveryDecision>;
}


export interface StreamHeartbeatFailure {

    questId: string;

    streamKey: string;

    firstFailedAt: number;
}


export interface QuestClaimedRewardCode {
    userId: string;
    questId: string;

    code: string;

    platform: QuestPlatform;

    claimedAt: string;

    tier: number | null;
}


export interface QuestEntitlementItem {

    skuId: string;

    tenantMetadata: {
        questRewards?: {
            reward: {
                tag: QuestRewardType;
                rewardCode?: QuestClaimedRewardCode;
            };
        };
    } | null;

    consumed: boolean;
}


export interface QuestEntitlementError {
    code?: string;
    message?: string;
}


export interface QuestEntitlements {

    claimedAt: string;

    items: QuestEntitlementItem[];

    errors: QuestEntitlementError[];
}


export interface QuestVideoProgress {

    timestampSec: number;

    duration: number;

    maxTimestampSec: number;
}


export interface QuestTranscriptAsset {
    questId: string;
    fetchStatus: QuestTranscriptFetchStatus;

    text?: string;

    url?: string;
}


export interface QuestConsoleErrorHint {
    type: QuestErrorType;

    message: string;

    connected_account_id: string;

    connected_account_type: string;
}


export interface QuestTaskDetails {
    taskType: QuestTaskType;

    targetMinutes: number;

    percentComplete: number;

    applications?: QuestTaskApplication[];
}


export interface QuestThirdPartyTaskDetails {
    description: string;

    progress: number;

    target: number;

    percentComplete: number;
    title?: string;
}


export class QuestStore extends FluxStore {

    get quests(): Map<string, Quest>;


    get excludedQuests(): Map<string, ExcludedQuest>;


    get claimedQuests(): Map<string, Quest>;


    get isFetchingCurrentQuests(): boolean;


    get isFetchingClaimedQuests(): boolean;


    get lastFetchedCurrentQuests(): number;


    get questEnrollmentBlockedUntil(): Date | null;


    get questAccessSuspendedUntil(): Date | null;


    get isQuestAccessSuspended(): boolean;


    get isFetchingEarnedQuestToDeliver(): boolean;


    get earnedQuestForPlacement(): Map<string, EarnedQuestDeliveryDecisions>;


    isFetchingQuestPreview(questId: string): boolean;


    isFetchingEarnedQuestToDeliverByPlacement(content: string): boolean;


    getQuestPreviewOverride(placement: QuestPlacement): Quest | undefined;


    isAdContentDismissed(adCreativeId: string): boolean;


    getFetchQuestPreviewError(questId: string): QuestErrorType | undefined;


    isEnrolling(questId: string): boolean;


    isClaimingReward(questId: string): boolean;


    isFetchingRewardCode(questId: string): boolean;


    isDismissingContent(questId: string): boolean;


    getRewardCode(questId: string): QuestClaimedRewardCode | undefined;


    getRewards(questId: string): QuestEntitlementItem[] | undefined;


    getStreamHeartbeatFailure(streamKey: string): StreamHeartbeatFailure | undefined;


    getQuest(questId: string): Quest | undefined;


    getQuestConfig(questId: string): QuestConfig | undefined;


    isProgressingOnDesktop(questId: string): boolean;


    selectedTaskPlatform(questId: string): QuestPlatformMode | null;


    getOptimisticProgress(questId: string, taskEventName: string): number | undefined;


    getExpiredQuestsMap(): Map<string, boolean>;


    isQuestExpired(questId: string): boolean;


    getQuestLoadedViaPreview(questId: string): Quest | undefined;
}
