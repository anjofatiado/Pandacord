package main

import (
	"regexp"
	"strings"
)

type Platform struct {
	ID string
	Label string
	Pattern *regexp.Regexp
}

var KnownPlatforms = []Platform{
	{ID: "windows", Label: "Windows (instalador)", Pattern: regexp.MustCompile(`(?i)^PandacordInstaller\.exe$`)},
	{ID: "windows-cli", Label: "Windows (CLI)", Pattern: regexp.MustCompile(`(?i)^PandacordInstallerCli\.exe$`)},
	{ID: "linux-x64", Label: "Linux x86_64 (CLI)", Pattern: regexp.MustCompile(`(?i)^PandacordInstallerCli-Linux-x86_64$`)},
	{ID: "linux-arm64", Label: "Linux ARM64 (CLI)", Pattern: regexp.MustCompile(`(?i)^PandacordInstallerCli-Linux-aarch64$`)},
	{ID: "android", Label: "Android (APK)", Pattern: regexp.MustCompile(`(?i)^PandacordMobile-.*\.apk$`)},
	{ID: "asar", Label: "desktop.asar (avançado)", Pattern: regexp.MustCompile(`(?i)^desktop\.asar$`)},
	{ID: "bundle", Label: "pandacord.js (mobile nativo)", Pattern: regexp.MustCompile(`(?i)^pandacord\.js$`)},
	{ID: "manager", Label: "Pandacord Manager (APK)", Pattern: regexp.MustCompile(`(?i)^PandacordManager-.*\.apk$`)},
}

func platformByID(id string) *Platform {
	for i := range KnownPlatforms {
		if KnownPlatforms[i].ID == id {
			return &KnownPlatforms[i]
		}
	}
	return nil
}

func platformByName(name string) *Platform {
	for i := range KnownPlatforms {
		if KnownPlatforms[i].Pattern.MatchString(name) {
			return &KnownPlatforms[i]
		}
	}
	return nil
}

func ClassifyAsset(name string) (platform, label string, ok bool) {
	platformInfo := platformByName(name)
	if platformInfo == nil {
		return "", "", false
	}
	return platformInfo.ID, platformInfo.Label, true
}

func KnownPlatformIDs() []string {
	ids := make([]string, 0, len(KnownPlatforms))
	for _, platform := range KnownPlatforms {
		ids = append(ids, platform.ID)
	}
	return ids
}

func isChecksumFile(name string) bool {
	return strings.EqualFold(name, "SHA256SUMS.txt")
}

func isSignatureFile(name string) bool {
	lower := strings.ToLower(name)
	return strings.HasSuffix(lower, ".sig") || strings.HasSuffix(lower, ".asc")
}
