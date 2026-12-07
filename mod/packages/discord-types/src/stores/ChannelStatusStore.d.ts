import { Channel, FluxStore } from "..";

export class ChannelStatusStore extends FluxStore {

    getChannelStatus(channel: Channel | null | undefined): string | null | undefined;
    hasRequestedStatuses(guildId: string): boolean;
}
