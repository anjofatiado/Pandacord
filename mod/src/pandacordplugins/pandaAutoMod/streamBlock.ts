/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */


export interface StreamBlock {
    userId: string;

    reason: string;

    until: number;

    videoWasDisabled: boolean;

    audioWasMuted: boolean;
}

export class StreamBlockList {
    private blocks = new Map<string, StreamBlock>();

    block(userId: string, reason: string, durationMs: number, now: number, prior?: { videoWasDisabled: boolean; audioWasMuted: boolean; }): StreamBlock {
        const entry: StreamBlock = {
            userId,
            reason,
            until: now + durationMs,
            videoWasDisabled: prior?.videoWasDisabled ?? false,
            audioWasMuted: prior?.audioWasMuted ?? false,
        };
        this.blocks.set(userId, entry);
        return entry;
    }

    isBlocked(userId: string, now: number): boolean {
        const entry = this.blocks.get(userId);
        if (!entry) return false;
        if (entry.until <= now) {
            this.blocks.delete(userId);
            return false;
        }
        return true;
    }

    get(userId: string): StreamBlock | undefined {
        return this.blocks.get(userId);
    }

    release(userId: string): StreamBlock | undefined {
        const entry = this.blocks.get(userId);
        this.blocks.delete(userId);
        return entry;
    }


    takeExpired(now: number): StreamBlock[] {
        const expired: StreamBlock[] = [];
        for (const [id, entry] of this.blocks) {
            if (entry.until <= now) {
                expired.push(entry);
                this.blocks.delete(id);
            }
        }
        return expired;
    }

    list(now: number): StreamBlock[] {
        this.takeExpired(now);
        return [...this.blocks.values()];
    }

    clear() {
        this.blocks.clear();
    }
}
