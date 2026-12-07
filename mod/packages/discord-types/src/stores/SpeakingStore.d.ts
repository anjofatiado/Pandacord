import { FluxStore } from "..";
import { MediaEngineContextType } from "./MediaEngineStore";

export class SpeakingStore extends FluxStore {

    getSpeakingDuration(userId: string, now: number, context?: MediaEngineContextType): number;
    getSpeakers(context?: MediaEngineContextType): string[];
    isSpeaking(userId: string, context?: MediaEngineContextType): boolean;
    isPrioritySpeaker(userId: string, context?: MediaEngineContextType): boolean;
    isSoundSharing(userId: string, context?: MediaEngineContextType): boolean;
    isAnyoneElseSpeaking(context?: MediaEngineContextType): boolean;
    isCurrentUserSpeaking(context?: MediaEngineContextType): boolean;
    isCurrentUserPTTActive(): boolean;
    isAnyonePrioritySpeaking(context?: MediaEngineContextType): boolean;
    isCurrentUserPrioritySpeaker(context?: MediaEngineContextType): boolean;
    isCurrentUserPrioritySpeaking(context?: MediaEngineContextType): boolean;

    getVoiceVolume(userId: string, context?: MediaEngineContextType): number;
}
