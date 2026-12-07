/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── PandaAutoMod: bateria de treino ─────────────────────────────────────────
// Exemplos reais em PT-BR. Roda com: npx tsx src/pandacordplugins/pandaAutoMod/detector.test.ts
// (a partir de mod/). Regra de ouro: ZERO falso positivo e ZERO falso
// negativo aqui. Se um caso ficar cinzento demais, ele sai da bateria e vai
// para o README como limitação documentada — nunca é forçado.

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analyzeContent, AnalyzeOptions, FloodTracker } from "./detector";

const OPTS: AnalyzeOptions = {
    wordFilter: true,
    inviteFilter: true,
    linkFilter: true,
    capsFilter: true,
    capsThreshold: 70,
    allowedDomains: ["github.com", "raw.githubusercontent.com", "youtube.com", "youtu.be", "discord.com"],
};

function categories(content: string, opts: AnalyzeOptions = OPTS): string[] {
    return analyzeContent(content, opts).map(d => d.category);
}

function has(content: string, category: string, opts: AnalyzeOptions = OPTS): boolean {
    return categories(content, opts).includes(category);
}

// ─── DEVEM ser sinalizadas ───────────────────────────────────────────────────

describe("deve sinalizar", () => {
    it("ofensas diretas", () => {
        assert.ok(has("vai tomar no cu", "profanity"));
        assert.ok(has("seu idiota", "offense"));
        assert.ok(has("que merda de jogo", "profanity"));
        assert.ok(has("seu retardado", "offense"));
        assert.ok(has("cala a boca seu escroto", "offense"));
        assert.ok(has("seu corno", "offense"));
        assert.ok(has("seu babaca", "offense"));
        assert.ok(has("desgraçado", "offense"));
        assert.ok(has("fdp do caralho", "profanity"));
        assert.ok(has("vsf mano", "profanity"));
        assert.ok(has("que bosta de update", "profanity"));
        assert.ok(has("krl que raiva", "profanity"));
        assert.ok(has("tnc véi", "profanity"));
        assert.ok(has("pqp perdi tudo", "profanity"));
    });

    it("variações de acento e repetição de letras", () => {
        assert.ok(has("otário do caramba", "offense"));
        assert.ok(has("caralhoooo mano", "profanity"));
        assert.ok(has("poooorra que saco", "profanity"));
        assert.ok(has("idiotaaaa", "offense"));
        assert.ok(has("merdaaaa", "profanity"));
        assert.ok(has("vai se foder", "profanity"));
        assert.ok(has("filho da puta", "profanity"));
        assert.ok(has("foda-se isso", "profanity"));
    });

    it("termos de ódio", () => {
        assert.ok(has("eu te odeio seu viado", "hate"));
        assert.ok(has("sai daqui sua bicha", "hate"));
        assert.ok(has("se mata", "hate"));
        assert.ok(has("se mate logo", "hate"));
        assert.ok(has("seu traveco nojento", "hate"));
    });

    it("convites e links suspeitos", () => {
        assert.ok(has("entra no meu servidor discord.gg/abc123", "invite"));
        assert.ok(has("convite: https://discord.com/invite/xyz", "invite"));
        assert.ok(has("olha esse link https://bit.ly/abc", "suspicious_link"));
        assert.ok(has("GANHEI DINHEIRO https://tinyurl.com/xyz", "suspicious_link"));
        assert.ok(has("clica aqui https://t.co/abc123", "suspicious_link"));
    });

    it("CAPS excessivo", () => {
        assert.ok(has("AAAAAAA QUE ÓDIO DESSE JOGO", "caps"));
        assert.ok(has("VOCÊS SÃO TODOS UNS INÚTEIS", "caps"));
        assert.ok(has("EU NÃO AGUENTO MAIS ESSE SERVIDOR", "caps"));
    });

    it("flood e spam", () => {
        const tracker = new FloodTracker();
        const now = Date.now();
        let hit: string | null = null;
        for (let i = 0; i < 6; i++) {
            const d = tracker.record("user1", `mensagem diferente ${i}`, now + i * 1000, { maxMessages: 5, windowSec: 10, repeatCount: 3 });
            if (d) hit = d.category;
        }
        assert.equal(hit, "flood");

        const spam = new FloodTracker();
        let spamHit: string | null = null;
        for (let i = 0; i < 3; i++) {
            const d = spam.record("user2", "alguém aí?", now + i * 5000, { maxMessages: 5, windowSec: 10, repeatCount: 3 });
            if (d) spamHit = d.category;
        }
        assert.equal(spamHit, "spam");
    });
});

// ─── NÃO DEVEM ser sinalizadas (falsos positivos) ────────────────────────────

describe("não deve sinalizar", () => {
    it("palavras normais que contêm trechos parecidos", () => {
        assert.deepEqual(categories("cata essa bola pra mim"), []);
        assert.deepEqual(categories("vou catar o livro na estante"), []);
        assert.deepEqual(categories("a catarata do rio é bonita"), []);
        assert.deepEqual(categories("que saco, perdi de novo"), []);
        assert.deepEqual(categories("vou jogar de burro no minecraft"), []);
        assert.deepEqual(categories("tá de sacanagem comigo?"), []);
        assert.deepEqual(categories("vou no lixo jogar isso fora"), []);
        assert.deepEqual(categories("o macaco do zoológico é legal"), []);
        assert.deepEqual(categories("que foda esse jogo, muito bom"), []);
    });

    it("risadas e CAPS isolado", () => {
        assert.deepEqual(categories("kkkkkkkk muito bom"), []);
        assert.deepEqual(categories("KkkkkK que engraçado"), []);
        assert.deepEqual(categories("HAHAHAHAHA"), []);
        assert.deepEqual(categories("NÃO, sério kkkk"), []);
        assert.deepEqual(categories("alguém viu meu CHAVEIRO?"), []);
        assert.deepEqual(categories("o que é isso??? KKK"), []);
        assert.deepEqual(categories("SIM, pode deixar"), []);
    });

    it("links permitidos e links normais do Discord", () => {
        assert.deepEqual(categories("olha esse repo https://github.com/anjofatiado/Pandacord"), []);
        assert.deepEqual(categories("assisti no https://www.youtube.com/watch?v=abc"), []);
        assert.deepEqual(categories("entra no discord.com/channels/123/456"), []);
        assert.deepEqual(categories("baixa em https://raw.githubusercontent.com/anjofatiado/Pandacord/main/README.md"), []);
    });

    it("conversa normal", () => {
        assert.deepEqual(categories("oi gente, bom dia!"), []);
        assert.deepEqual(categories("alguém quer jogar mais tarde?"), []);
        assert.deepEqual(categories("o update ficou muito bom, parabéns"), []);
        assert.deepEqual(categories("vou catar o link do github e mandar aqui"), []);
        assert.deepEqual(categories(""), []);
        assert.deepEqual(categories("   "), []);
    });

    it("ritmo normal não é flood", () => {
        const tracker = new FloodTracker();
        const now = Date.now();
        const hits: string[] = [];
        for (let i = 0; i < 3; i++) {
            const d = tracker.record("user3", `mensagem ${i}`, now + i * 15_000, { maxMessages: 5, windowSec: 10, repeatCount: 3 });
            if (d) hits.push(d.category);
        }
        assert.deepEqual(hits, []);

        const twice = new FloodTracker();
        const hits2: string[] = [];
        for (let i = 0; i < 2; i++) {
            const d = twice.record("user4", "alguém aí?", now + i * 5000, { maxMessages: 5, windowSec: 10, repeatCount: 3 });
            if (d) hits2.push(d.category);
        }
        assert.deepEqual(hits2, []);
    });
});
