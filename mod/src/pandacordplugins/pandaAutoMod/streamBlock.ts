/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── PandaAutoMod: bloqueio temporário de streams (lógica pura) ─────────────
// Este arquivo NÃO importa nada do Discord: dá pra testar com `node` puro.
//
// HONESTIDADE: um mod de cliente NÃO consegue desligar a câmera nem a
// transmissão de tela de outra pessoa no servidor. O que ele consegue é
// bloquear LOCALMENTE: esconder o vídeo e mutar o áudio daquele usuário
// só para quem está rodando o mod. Esta classe só gerencia a lista e os
// prazos; quem aplica o bloqueio de fato é o index.tsx, usando os métodos
// reais do MediaEngineStore (setLocalVideoDisabled / setLocalMute).

export interface StreamBlock {
    userId: string;
    /** Motivo em PT-BR, para o log. */
    reason: string;
    /** Quando o bloqueio expira (ms desde epoch). */
    until: number;
    /** O vídeo já estava desabilitado antes do automod bloquear? (para não reativar o que não fomos nós que desligamos). */
    videoWasDisabled: boolean;
    /** O áudio já estava mutado antes do automod bloquear? */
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

    /** Devolve os bloqueios que já expiraram (para liberação automática) e os remove. */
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
