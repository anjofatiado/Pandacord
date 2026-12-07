/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Bateria do bloqueio temporário de streams. Roda com:
// npx tsx src/pandacordplugins/pandaAutoMod/streamBlock.test.ts (a partir de mod/)

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { StreamBlockList } from "./streamBlock";

describe("StreamBlockList", () => {
    it("bloqueia, informa e libera após o prazo", () => {
        const list = new StreamBlockList();
        const now = 1_000_000;
        list.block("user1", "infração grave", 10 * 60_000, now);
        assert.equal(list.isBlocked("user1", now + 60_000), true);
        assert.equal(list.isBlocked("user1", now + 10 * 60_000), false);
        assert.equal(list.isBlocked("user1", now + 11 * 60_000), false);
    });

    it("liberação automática devolve os expirados", () => {
        const list = new StreamBlockList();
        const now = 1_000_000;
        list.block("user1", "a", 60_000, now);
        list.block("user2", "b", 5 * 60_000, now);
        const expired = list.takeExpired(now + 61_000);
        assert.equal(expired.length, 1);
        assert.equal(expired[0].userId, "user1");
        assert.equal(list.isBlocked("user1", now + 61_000), false);
        assert.equal(list.isBlocked("user2", now + 61_000), true);
    });

    it("bloquear de novo renova o prazo", () => {
        const list = new StreamBlockList();
        const now = 1_000_000;
        list.block("user1", "a", 60_000, now);
        list.block("user1", "b", 10 * 60_000, now + 30_000);
        assert.equal(list.isBlocked("user1", now + 90_000), true);
        assert.equal(list.get("user1")?.reason, "b");
    });

    it("release manual remove o bloqueio", () => {
        const list = new StreamBlockList();
        const now = 1_000_000;
        list.block("user1", "a", 10 * 60_000, now);
        const released = list.release("user1");
        assert.equal(released?.userId, "user1");
        assert.equal(list.isBlocked("user1", now), false);
    });
});
