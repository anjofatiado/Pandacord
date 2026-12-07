/*
 * SPDX-License-Identifier: GPL-3.0
 * Vencord Installer, a cross platform gui/cli app for installing Vencord
 * Copyright (c) 2023 Vendicated and Vencord contributors
 */

package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	path "path/filepath"
	"regexp"
	"strconv"
	"strings"
)

type GithubRelease struct {
	Name       string `json:"name"`
	TagName    string `json:"tag_name"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name        string `json:"name"`
		Size        int64  `json:"size"`
		DownloadURL string `json:"browser_download_url"`
	} `json:"assets"`
}

var ReleaseData GithubRelease
var GithubError error
var GithubDoneChan chan bool

var InstalledHash = "None"
var LatestHash = "Unknown"
var IsDevInstall bool

func GetGithubRelease(url, fallbackUrl string) (*GithubRelease, error) {
	Log.Debug("Fetching", url)

	res, err := httpGet(url)
	if err != nil {
		Log.Error("Failed to send Request", err)
		return nil, err
	}

	defer res.Body.Close()

	if res.StatusCode >= 300 {
		isRateLimitedOrBlocked := res.StatusCode == 401 || res.StatusCode == 403 || res.StatusCode == 429
		triedFallback := url == fallbackUrl

		if isRateLimitedOrBlocked && !triedFallback {
			Log.Error(fmt.Sprintf("Failed to fetch %s (status code %d). Trying fallback url %s", url, res.StatusCode, fallbackUrl))
			return GetGithubRelease(fallbackUrl, fallbackUrl)
		}

		err = errors.New(res.Status)
		Log.Error(url, "returned Non-OK status", GithubError)
		return nil, err
	}

	var data GithubRelease

	if err = json.NewDecoder(res.Body).Decode(&data); err != nil {
		Log.Error("Failed to decode GitHub JSON Response", err)
		return nil, err
	}

	if err := validateStableRelease(data); err != nil {
		return nil, err
	}
	return &data, nil
}

func InitGithubDownloader() {
	GithubDoneChan = make(chan bool, 1)

	IsDevInstall = os.Getenv("EQUICORD_DEV_INSTALL") == "1"
	Log.Debug("Is Dev Install: ", IsDevInstall)
	if IsDevInstall {
		GithubDoneChan <- true
		return
	}

	go func() {
		// Make sure UI updates once the request either finished or failed
		defer func() {
			GithubDoneChan <- GithubError == nil
		}()

		data, err := GetGithubRelease(ReleaseUrl, ReleaseUrlFallback)
		if err != nil {
			GithubError = err
			return
		}

		ReleaseData = *data

		i := strings.LastIndex(data.Name, " ") + 1
		LatestHash = data.Name[i:]
		Log.Debug("Finished fetching GitHub Data")
		Log.Debug("Latest hash is", LatestHash, "Local Install is", Ternary(LatestHash == InstalledHash, "up to date!", "outdated!"))
	}()

	// either .asar file or directory with main.js file (in DEV)
	EquicordFile := EquicordDirectory

	stat, err := os.Stat(EquicordFile)
	if err != nil {
		return
	}

	// dev
	if stat.IsDir() {
		EquicordFile = path.Join(EquicordFile, "main.js")
	}

	// Check hash of installed version if exists
	b, err := os.ReadFile(EquicordFile)
	if err != nil {
		return
	}

	Log.Debug("Found existing Pandacord Install. Checking for hash...")

	re := regexp.MustCompile(`// Pandacord (\w+)`)
	match := re.FindSubmatch(b)
	if match != nil {
		InstalledHash = string(match[1])
		Log.Debug("Existing hash is", InstalledHash)

	} else {
		Log.Debug("Didn't find hash")

	}
}

// validatePandacordAsar checks that path holds a usable Pandacord build.
//
// A truncated or corrupt build is worse than no build at all: the
// installer would happily patch Discord to require it, and Discord
// would then crash on launch when the main process tries to load it.
// The build banner ("// Pandacord <hash>") sits at the very start of
// the bundle, so a truncated download can still contain it — a size
// check is needed as well.
const minPandacordAsarSize = 1024 * 1024

var pandacordBannerRe = regexp.MustCompile(`// Pandacord \w+`)

func validatePandacordAsar(asarPath string) error {
	stat, err := os.Stat(asarPath)
	if err != nil {
		return fmt.Errorf("Pandacord build not found at %s: %w", asarPath, err)
	}
	// Dev install: a directory containing main.js
	if stat.IsDir() {
		if _, err := os.Stat(path.Join(asarPath, "main.js")); err != nil {
			return fmt.Errorf("Pandacord dev directory at %s has no main.js: %w", asarPath, err)
		}
		return nil
	}
	if stat.Size() < minPandacordAsarSize {
		return fmt.Errorf("Pandacord build at %s is only %d bytes (expected at least %d) — the download was probably truncated", asarPath, stat.Size(), minPandacordAsarSize)
	}
	f, err := os.Open(asarPath)
	if err != nil {
		return fmt.Errorf("cannot open Pandacord build at %s: %w", asarPath, err)
	}
	defer f.Close()
	head := make([]byte, 64*1024)
	n, err := io.ReadFull(f, head)
	if err != nil && err != io.ErrUnexpectedEOF {
		return fmt.Errorf("cannot read Pandacord build at %s: %w", asarPath, err)
	}
	if !pandacordBannerRe.Match(head[:n]) {
		return fmt.Errorf("Pandacord build at %s has no build banner — the file is corrupt or not a Pandacord build", asarPath)
	}
	return nil
}

func installLatestBuilds() (retErr error) {
	Log.Debug("Installing latest builds...")

	if IsDevInstall {
		Log.Debug("Skipping due to dev install")
		return
	}

	downloadUrl := ""
	for _, ass := range ReleaseData.Assets {
		if ass.Name == "desktop.asar" {
			downloadUrl = ass.DownloadURL
			break
		}
	}

	if downloadUrl == "" {
		retErr = errors.New("Didn't find desktop.asar download link")
		Log.Error(retErr)
		return
	}

	Log.Debug("Downloading desktop.asar")

	res, err := httpGet(downloadUrl)
	if err != nil {
		Log.Error("Failed to download desktop.asar:", err)
		retErr = err
		return
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		retErr = errors.New(res.Status)
		Log.Error("Failed to download desktop.asar:", retErr)
		return
	}

	// Download to a temp file in the same directory first. Writing
	// straight to EquicordDirectory would truncate a good install on
	// failure and leave a corrupt asar behind, which crashes Discord
	// on launch. Only move it into place once it is fully validated.
	dir := path.Dir(EquicordDirectory)
	tmp, err := os.CreateTemp(dir, ".pandacord-download-*")
	if err != nil {
		retErr = fmt.Errorf("Failed to create temp download file: %w", err)
		Log.Error(retErr)
		return
	}
	tmpName := tmp.Name()
	defer func() {
		_ = tmp.Close()
		if retErr != nil {
			_ = os.Remove(tmpName)
		}
	}()

	read, err := io.Copy(tmp, res.Body)
	if err != nil {
		Log.Error("Failed to download to", tmpName+":", err)
		retErr = err
		return
	}
	if err := tmp.Close(); err != nil {
		Log.Error("Failed to close", tmpName+":", err)
		retErr = err
		return
	}
	// Only enforce Content-Length when the server actually sent one.
	// Some CDNs omit it (chunked encoding); rejecting a complete
	// download as "unexpected end of input" would break installs.
	if contentLength := res.Header.Get("Content-Length"); contentLength != "" {
		if expected := strconv.FormatInt(read, 10); expected != contentLength {
			retErr = errors.New("Unexpected end of input. Content-Length was " + contentLength + ", but I only read " + expected)
			Log.Error(retErr.Error())
			return
		}
	}

	if err := validatePandacordAsar(tmpName); err != nil {
		Log.Error("Downloaded Pandacord build failed validation:", err)
		retErr = err
		return
	}

	if err := os.Rename(tmpName, EquicordDirectory); err != nil {
		retErr = fmt.Errorf("Failed to install downloaded build: %w", err)
		Log.Error(retErr)
		return
	}

	_ = FixOwnership(EquicordDirectory)

	InstalledHash = LatestHash
	return
}

func validateStableRelease(release GithubRelease) error {
	if release.Draft || release.Prerelease || !regexp.MustCompile(`^v[0-9]+\.[0-9]+\.[0-9]+$`).MatchString(release.TagName) {
		return errors.New("Expected a stable Pandacord release")
	}
	for _, asset := range release.Assets {
		if asset.Name == "desktop.asar" && asset.Size > 0 {
			return nil
		}
	}
	return errors.New("Stable Pandacord release has no desktop.asar")
}
