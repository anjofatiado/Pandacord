/*
 * SPDX-License-Identifier: GPL-3.0
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 */

package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGetLatestDesktopReleaseSkipsMobile(t *testing.T) {
	// A release mobile (mobile-vX.Y.Z) é criada depois da release do
	// desktop e é a "latest" por data; a seleção precisa pular ela.
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `[
			{"tag_name": "mobile-v0.1.1", "name": "PandacordMobile v0.1.1", "draft": false, "prerelease": false, "assets": [{"name": "PandacordManager-0.1.1.apk", "size": 22603347, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/mobile-v0.1.1/PandacordManager-0.1.1.apk"}]},
			{"tag_name": "v0.1.1", "name": "Pandacord v0.1.1 71af0dfd2b54f7eaa64739de61c9afd0960d13fe", "draft": false, "prerelease": false, "assets": [{"name": "desktop.asar", "size": 12345678, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.1/desktop.asar"}]},
			{"tag_name": "v0.1.0", "name": "Pandacord v0.1.0 83aa004dfc6578493cb71005dd2fc795dfa7ec26", "draft": false, "prerelease": false, "assets": [{"name": "desktop.asar", "size": 12345678, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/desktop.asar"}]}
		]`)
	}))
	defer server.Close()

	rel, err := getLatestDesktopReleaseFrom(server.URL)
	if err != nil {
		t.Fatalf("getLatestDesktopReleaseFrom: %v", err)
	}
	if rel.TagName != "v0.1.1" {
		t.Errorf("TagName = %q, esperado %q (a mobile-v0.1.1 deveria ser pulada)", rel.TagName, "v0.1.1")
	}
	if len(rel.Assets) != 1 || rel.Assets[0].Name != "desktop.asar" {
		t.Errorf("Assets = %+v, esperado desktop.asar", rel.Assets)
	}
}

func TestGetLatestDesktopReleaseNoneFound(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `[
			{"tag_name": "mobile-v0.1.1", "name": "PandacordMobile v0.1.1", "draft": false, "prerelease": false, "assets": [{"name": "PandacordManager-0.1.1.apk", "size": 1, "browser_download_url": "https://example.com/x.apk"}]}
		]`)
	}))
	defer server.Close()

	if _, err := getLatestDesktopReleaseFrom(server.URL); err == nil {
		t.Error("esperava erro quando não há release do desktop")
	}
}
