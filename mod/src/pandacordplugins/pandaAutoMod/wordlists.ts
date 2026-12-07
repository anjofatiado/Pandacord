/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── Listas de palavras do PandaAutoMod ──────────────────────────────────────
// Material de moderação: estas listas existem apenas para DETECÇÃO, nunca para
// exibição ou uso fora do filtro. Amplie com cuidado: cada palavra nova aqui
// passa a sinalizar mensagens que a contenham como palavra inteira.
//
// Regras de curadoria (para não gerar falso positivo):
// - Só entram palavras que, usadas como palavra inteira, são ofensivas na
//   imensa maioria dos contextos. Palavras normais que só "contêm" um trecho
//   ("catar", "saco", "burro", "lixo", "macaco") NÃO entram — o detector
//   casa por palavra inteira, mas a lista nem chega a ter esses casos.
// - Gírias com uso positivo frequente ("foda", "sacanagem") NÃO entram como
//   palavra isolada; o uso ofensivo delas é coberto por frases ("foda se").
// - A lista é propositalmente enxuta. Servidores têm culturas diferentes:
//   amplie no README do plugin, não "no chute".

export type WordCategory = "profanity" | "offense" | "hate";

export interface WordEntry {
    word: string;
    severity: 1 | 2 | 3;
}

/** Palavrões e vulgaridades (severidade 1). */
export const PROFANITY: WordEntry[] = [
    { word: "porra", severity: 1 },
    { word: "caralho", severity: 1 },
    { word: "crl", severity: 1 },
    { word: "merda", severity: 1 },
    { word: "bosta", severity: 1 },
    { word: "cacete", severity: 1 },
    { word: "foder", severity: 1 },
    { word: "fode", severity: 1 },
    { word: "fodeu", severity: 1 },
    { word: "fodendo", severity: 1 },
    { word: "puta", severity: 1 },
    { word: "puto", severity: 1 },
    { word: "cu", severity: 1 },
    { word: "buceta", severity: 1 },
    { word: "pqp", severity: 1 },
    { word: "vsf", severity: 1 },
    { word: "tnc", severity: 1 },
    { word: "krl", severity: 1 },
    { word: "krlh", severity: 1 },
    { word: "fdp", severity: 1 },
];

/** Ofensas diretas a uma pessoa (severidade 2). */
export const OFFENSE: WordEntry[] = [
    { word: "idiota", severity: 2 },
    { word: "otario", severity: 2 },
    { word: "imbecil", severity: 2 },
    { word: "retardado", severity: 2 },
    { word: "escroto", severity: 2 },
    { word: "babaca", severity: 2 },
    { word: "corno", severity: 2 },
    { word: "arrombado", severity: 2 },
    { word: "desgraçado", severity: 2 },
    { word: "desgraca", severity: 2 },
];

/**
 * Termos de ódio (severidade 3). Lista mínima e extensível — são termos que
 * atacam pessoas por quem elas são. Se a sua comunidade sofre com outros
 * termos, adicione-os aqui seguindo o mesmo formato.
 */
export const HATE: WordEntry[] = [
    { word: "viado", severity: 3 },
    { word: "viadinho", severity: 3 },
    { word: "bicha", severity: 3 },
    { word: "bichinha", severity: 3 },
    { word: "sapatão", severity: 3 },
    { word: "traveco", severity: 3 },
];

/** Frases inteiras que disparam por si só (normalizadas antes do match). */
export const PHRASES: { phrase: string; category: WordCategory; severity: 1 | 2 | 3; }[] = [
    { phrase: "foda se", category: "profanity", severity: 1 },
    { phrase: "se mata", category: "hate", severity: 3 },
    { phrase: "se mate", category: "hate", severity: 3 },
];

export const WORDLISTS: Record<WordCategory, WordEntry[]> = {
    profanity: PROFANITY,
    offense: OFFENSE,
    hate: HATE,
};

/** Encurtadores de link tratados como suspeitos (o link em si não prova nada, mas pede atenção). */
export const SUSPICIOUS_SHORTENERS = [
    "bit.ly",
    "tinyurl.com",
    "t.co",
    "goo.gl",
    "is.gd",
    "cutt.ly",
    "rb.gy",
    "shorturl.at",
    "ow.ly",
    "shorte.st",
    "adf.ly",
];
