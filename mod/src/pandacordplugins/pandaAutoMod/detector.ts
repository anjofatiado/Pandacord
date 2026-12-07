/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── PandaAutoMod: lógica pura de detecção ───────────────────────────────────
// Este arquivo NÃO importa nada do Discord: dá pra testar com `node` puro.
// Toda decisão de agir (apagar, avisar, logar) vive em index.tsx.

import { PHRASES, SUSPICIOUS_SHORTENERS, WordCategory, WordEntry, WORDLISTS } from "./wordlists";

export type DetectionCategory =
    | WordCategory
    | "invite"
    | "suspicious_link"
    | "spam"
    | "flood"
    | "caps";

export interface Detection {
    category: DetectionCategory;
    severity: 1 | 2 | 3;
    /** O trecho que disparou a regra (palavra, link ou padrão). */
    matched: string;
    /** Explicação em PT-BR, pronta para o log. */
    reason: string;
}

export interface AnalyzeOptions {
    wordFilter: boolean;
    inviteFilter: boolean;
    linkFilter: boolean;
    capsFilter: boolean;
    /** % mínima de letras maiúsculas para considerar CAPS (0–100). Padrão 70. */
    capsThreshold: number;
    /** Domínios permitidos (sem o `https://`, ex.: "github.com"). */
    allowedDomains: string[];
}

// ─── Normalização ────────────────────────────────────────────────────────────
// A mesma função normaliza o texto E as entradas da lista, então variações
// de acento, caixa e repetição de letras casam sem falso positivo:
// "poooorra" → "pora", e a entrada "porra" também vira "pora".
export function normalizeText(input: string): string {
    return input
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/ç/g, "c")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/(.)\1+/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

const normalizedEntries: { entry: WordEntry; category: WordCategory; normalized: string; }[] = [];
for (const [category, list] of Object.entries(WORDLISTS) as [WordCategory, WordEntry[]][]) {
    for (const entry of list) {
        normalizedEntries.push({ entry, category, normalized: normalizeText(entry.word) });
    }
}
const normalizedPhrases = PHRASES.map(p => ({ ...p, normalized: normalizeText(p.phrase) }));

/** Casa por PALAVRA INTEIRA: "catar" nunca dispara nada, "cu" só dispara o token "cu". */
function detectWords(normalized: string): Detection[] {
    const tokens = new Set(normalized.split(" ").filter(Boolean));
    const found: Detection[] = [];

    for (const { entry, category, normalized: word } of normalizedEntries) {
        if (tokens.has(word)) {
            found.push({
                category,
                severity: entry.severity,
                matched: entry.word,
                reason: `Palavra sinalizada (${category}): "${entry.word}"`,
            });
        }
    }

    const padded = ` ${normalized} `;
    for (const phrase of normalizedPhrases) {
        if (padded.includes(` ${phrase.normalized} `)) {
            found.push({
                category: phrase.category,
                severity: phrase.severity,
                matched: phrase.phrase,
                reason: `Frase sinalizada (${phrase.category}): "${phrase.phrase}"`,
            });
        }
    }

    return found;
}

// ─── Links ───────────────────────────────────────────────────────────────────

const INVITE_RE = /(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[\w-]+/i;
const URL_RE = /https?:\/\/[^\s<>"')]+/gi;

function hostOf(url: string): string | null {
    try {
        return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
        return null;
    }
}

function isAllowed(host: string, allowedDomains: string[]): boolean {
    return allowedDomains.some(d => {
        const domain = d.trim().toLowerCase().replace(/^www\./, "");
        return !!domain && (host === domain || host.endsWith(`.${domain}`));
    });
}

function detectLinks(content: string, opts: AnalyzeOptions): Detection[] {
    const found: Detection[] = [];

    const invite = content.match(INVITE_RE);
    if (opts.inviteFilter && invite) {
        found.push({
            category: "invite",
            severity: 2,
            matched: invite[0],
            reason: `Convite do Discord detectado: ${invite[0]}`,
        });
    }

    if (opts.linkFilter) {
        for (const url of content.match(URL_RE) ?? []) {
            const host = hostOf(url);
            if (!host) continue;
            if (isAllowed(host, opts.allowedDomains)) continue;
            if (host === "discord.gg" || host.endsWith(".discord.gg")) continue; // já coberto pelo filtro de convite
            if (host === "discord.com" || host.endsWith(".discord.com")) continue; // links normais do Discord não são suspeitos
            if (SUSPICIOUS_SHORTENERS.includes(host)) {
                found.push({
                    category: "suspicious_link",
                    severity: 1,
                    matched: url,
                    reason: `Link encurtado suspeito: ${url}`,
                });
            }
        }
    }

    return found;
}

// ─── CAPS ────────────────────────────────────────────────────────────────────

/** Remove risadas ("kkk", "hahaha") antes de medir: risada não é grito. */
function stripLaughter(content: string): string {
    return content
        .replace(/\b[hk]+(?:[hk]+)\b/gi, "")
        .replace(/(ha){2,}/gi, "")
        .replace(/\s+/g, " ");
}

export function capsStats(content: string): { letters: number; ratio: number; } {
    const cleaned = stripLaughter(content);
    const letters = [...cleaned].filter(c => /\p{L}/u.test(c));
    if (letters.length === 0) return { letters: 0, ratio: 0 };
    const upper = letters.filter(c => c === c.toUpperCase() && c !== c.toLowerCase()).length;
    return { letters: letters.length, ratio: upper / letters.length };
}

function detectCaps(content: string, opts: AnalyzeOptions): Detection[] {
    if (!opts.capsFilter) return [];
    const { letters, ratio } = capsStats(content);
    // Exige um mínimo de letras reais (depois de tirar a risada) para não
    // sinalizar "OK", "SIM" ou uma palavra solta em maiúsculas.
    if (letters >= 12 && ratio * 100 >= opts.capsThreshold) {
        return [{
            category: "caps",
            severity: 1,
            matched: `${Math.round(ratio * 100)}% em maiúsculas`,
            reason: `CAPS excessivo (${Math.round(ratio * 100)}% das letras em maiúsculas)`,
        }];
    }
    return [];
}

// ─── Anti-flood / anti-spam ──────────────────────────────────────────────────

export interface FloodOptions {
    /** Nº máximo de mensagens na janela antes de sinalizar. Padrão 5. */
    maxMessages: number;
    /** Janela em segundos. Padrão 10. */
    windowSec: number;
    /** Repetições da mesma mensagem em 60s antes de sinalizar. Padrão 3. */
    repeatCount: number;
}

interface UserHistory {
    times: number[];
    lastContent: string;
    repeats: number;
    lastAt: number;
}

export class FloodTracker {
    private users = new Map<string, UserHistory>();

    record(userId: string, content: string, now: number, opts: FloodOptions): Detection | null {
        const windowMs = opts.windowSec * 1000;
        let history = this.users.get(userId);
        if (!history) {
            history = { times: [], lastContent: "", repeats: 0, lastAt: 0 };
            this.users.set(userId, history);
        }

        history.times = history.times.filter(t => now - t < windowMs);
        history.times.push(now);

        const normalized = normalizeText(content);
        if (normalized && normalized === history.lastContent && now - history.lastAt < 60_000) {
            history.repeats += 1;
        } else {
            history.repeats = 1;
        }
        history.lastContent = normalized;
        history.lastAt = now;

        // Limpa usuários sem atividade há mais de 2 minutos.
        if (this.users.size > 500) {
            for (const [id, h] of this.users) {
                if (now - h.lastAt > 120_000) this.users.delete(id);
            }
        }

        if (history.repeats >= opts.repeatCount && normalized.length > 0) {
            return {
                category: "spam",
                severity: 2,
                matched: content.slice(0, 80),
                reason: `Mensagem repetida ${history.repeats}x em menos de 1 minuto`,
            };
        }

        if (history.times.length > opts.maxMessages) {
            return {
                category: "flood",
                severity: 2,
                matched: `${history.times.length} msgs em ${opts.windowSec}s`,
                reason: `Flood: ${history.times.length} mensagens em ${opts.windowSec} segundos`,
            };
        }

        return null;
    }

    reset(userId?: string) {
        if (userId) this.users.delete(userId);
        else this.users.clear();
    }
}

// ─── Análise principal ───────────────────────────────────────────────────────

export function analyzeContent(content: string, opts: AnalyzeOptions): Detection[] {
    const found: Detection[] = [];
    if (!content || !content.trim()) return found;

    if (opts.wordFilter) found.push(...detectWords(normalizeText(content)));
    found.push(...detectLinks(content, opts));
    found.push(...detectCaps(content, opts));

    return found;
}

/** A detecção de maior severidade (para decidir a ação). */
export function worstDetection(detections: Detection[]): Detection | null {
    if (detections.length === 0) return null;
    return detections.reduce((a, b) => (b.severity > a.severity ? b : a));
}
