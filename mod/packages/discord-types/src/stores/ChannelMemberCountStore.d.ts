import { FluxStore } from "..";

export interface ChannelMemberCount {
    online: number | null;
    total: number | null;
}

export class ChannelMemberCountStore extends FluxStore {

    getState(): Record<string, ChannelMemberCount>;
    getMemberCount(channelId: string): ChannelMemberCount;
    requestCount(guildId: string, channelId: string): void;
}
