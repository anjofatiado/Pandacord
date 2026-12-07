import { RelationshipType } from "../../enums";
import { FluxStore } from "..";
import { Message, MessageJSON } from "../common/messages";

export class RelationshipStore extends FluxStore {
    getBlockedIDs(): string[];
    getBlockedOrIgnoredIDs(): Set<string>;
    getFriendCount(): number;
    getFriendIDs(): string[];
    getIgnoredIDs(): string[];

    getMutableRelationships(): Map<string, RelationshipType>;
    getNickname(userId: string): string | undefined;
    getNote(userId: string): string | undefined;
    getOriginApplicationId(userId: string): string | undefined;
    getOutgoingCount(): number;
    getPendingCount(): number;
    getPendingIgnoredCount(): number;
    getRelationshipCount(): number;


    getRelationshipType(userId: string): RelationshipType;
    getSince(userId: string): string;
    getSinces(): Record<string, string>;
    getSpamCount(): number;
    getVersion(): number;

    isBlocked(userId: string): boolean;
    isBlockedForMessage(message: Message | MessageJSON): boolean;


    isBlockedOrIgnored(userId: string): boolean;
    isBlockedOrIgnoredForMessage(message: Message | MessageJSON): boolean;

    isFriend(userId: string): boolean;
    isIgnored(userId: string): boolean;
    isIgnoredForMessage(message: Message | MessageJSON): boolean;
    isSpam(userId: string): boolean;
    isStranger(userId: string): boolean | undefined;
    isUnfilteredPendingIncoming(userId: string): boolean;
}
