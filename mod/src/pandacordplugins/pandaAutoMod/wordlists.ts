/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */


export type WordCategory = "profanity" | "offense" | "hate";

export interface WordEntry {
    word: string;
    severity: 1 | 2 | 3;
}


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


export const HATE: WordEntry[] = [
    { word: "viado", severity: 3 },
    { word: "viadinho", severity: 3 },
    { word: "bicha", severity: 3 },
    { word: "bichinha", severity: 3 },
    { word: "sapatão", severity: 3 },
    { word: "traveco", severity: 3 },
];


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
