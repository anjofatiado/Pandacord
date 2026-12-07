import { FluxStore, OnlineStatus } from "..";


export type FriendGroupingMode = 0 | 1 | 2;


export type FriendSectionType = 0 | 1 | 2 | 3 | 4;

export interface FriendRowState {
    groupingMode: FriendGroupingMode;
    voiceGroupingEnabled: boolean;
}

export interface FriendRow {
    type: 0;
    userId: string;
    name: string;
    status: OnlineStatus;
    gameAppId: string | null;
    gameName: string | null;
    gameAssetUrl: string | null;
    gameActivityIndex: number | null;
    isListening: boolean;
    voiceChannelId: string | null;
}

export interface FriendVoiceGroupRow {
    type: 1;
    key: string;
    channelId: string;
    rows: FriendRow[];

    extraMemberCount: number;
}

export interface FriendRowSection {
    key: string;
    type: FriendSectionType;
    label: string | undefined;
    gameAppId: string | undefined;
    gameAssetUrl: string | undefined;
    rows: (FriendVoiceGroupRow | FriendRow)[];
}

export class FriendRowStore extends FluxStore {
    getState(): FriendRowState;
    getGroupingMode(): FriendGroupingMode;
    isVoiceGroupingEnabled(): boolean;
    getSections(): readonly FriendRowSection[];
    getRow(userId: string): FriendRow | undefined;
}
