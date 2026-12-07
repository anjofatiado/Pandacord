package main

import (
	"regexp"
	"strings"
)

// Platform describes one downloadable flavour of Pandacord. The platform
// identifiers mirror the website API (web/src/server.ts) so the CLI, the
// website and the local server agree on names.
type Platform struct {
	// ID is the short identifier used on the command line and in URLs,
	// for example "windows" or "linux-x64".
	ID string
	// Label is the human readable description shown in listings.
	Label string
	// Pattern matches the release asset file name for this platform.
	Pattern *regexp.Regexp
}

// KnownPlatforms lists every platform the Pandacord releases publish,
// in the order they are shown to users.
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

// platformByID returns the platform with the given ID, or nil.
func platformByID(id string) *Platform {
	for i := range KnownPlatforms {
		if KnownPlatforms[i].ID == id {
			return &KnownPlatforms[i]
		}
	}
	return nil
}

// platformByName returns the platform whose asset file name matches name,
// or nil when the file is not a known Pandacord asset.
func platformByName(name string) *Platform {
	for i := range KnownPlatforms {
		if KnownPlatforms[i].Pattern.MatchString(name) {
			return &KnownPlatforms[i]
		}
	}
	return nil
}

// ClassifyAsset mirrors the website classifyAsset function: it maps a
// release asset file name to its platform and label. It returns
// ok == false for files that are not downloadable Pandacord assets, such
// as SHA256SUMS.txt, LICENSE or browser.js.
func ClassifyAsset(name string) (platform, label string, ok bool) {
	platformInfo := platformByName(name)
	if platformInfo == nil {
		return "", "", false
	}
	return platformInfo.ID, platformInfo.Label, true
}

// KnownPlatformIDs returns the list of platform identifiers accepted by
// `pandacord download` and by /api/download/<platform>.
func KnownPlatformIDs() []string {
	ids := make([]string, 0, len(KnownPlatforms))
	for _, platform := range KnownPlatforms {
		ids = append(ids, platform.ID)
	}
	return ids
}

// isChecksumFile reports whether name is a checksum file published with a
// release (SHA256SUMS.txt), which is used to verify downloads.
func isChecksumFile(name string) bool {
	return strings.EqualFold(name, "SHA256SUMS.txt")
}

// isSignatureFile reports whether name is a detached signature file. The
// tool ignores these when listing downloadable assets.
func isSignatureFile(name string) bool {
	lower := strings.ToLower(name)
	return strings.HasSuffix(lower, ".sig") || strings.HasSuffix(lower, ".asc")
}
