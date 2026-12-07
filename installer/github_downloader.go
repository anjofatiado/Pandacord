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

// GetLatestDesktopRelease returns the newest stable desktop release
// (tag vX.Y.Z with a desktop.asar asset).
//
// /releases/latest cannot be used: it returns the newest release by
// creation date, which is a mobile release (mobile-vX.Y.Z) whenever the
// mobile release was published after the desktop one. Those releases
// have no desktop.asar and their tag fails validateStableRelease, so
// fetching "latest" breaks both the mod download and the self-update
// check. Listing releases and picking the first desktop one avoids that.
func GetLatestDesktopRelease() (*GithubRelease, error) {
	return getLatestDesktopReleaseFrom(ReleasesListUrl)
}

func getLatestDesktopReleaseFrom(listUrl string) (*GithubRelease, error) {
	Log.Debug("Fetching", listUrl)

	res, err := httpGet(listUrl)
	if err != nil {
		Log.Error("Failed to send Request", err)
		return nil, err
	}

	defer res.Body.Close()

	if res.StatusCode >= 300 {
		err = errors.New(res.Status)
		Log.Error(listUrl, "returned Non-OK status", res.Status)
		return nil, err
	}

	var releases []GithubRelease

	if err = json.NewDecoder(res.Body).Decode(&releases); err != nil {
		Log.Error("Failed to decode GitHub JSON Response", err)
		return nil, err
	}

	for i := range releases {
		if err := validateStableRelease(releases[i]); err == nil {
			return &releases[i], nil
		}
	}
	return nil, errors.New("No stable Pandacord desktop release found")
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
		defer func() {
			GithubDoneChan <- GithubError == nil
		}()

		data, err := GetLatestDesktopRelease()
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

	EquicordFile := EquicordDirectory

	stat, err := os.Stat(EquicordFile)
	if err != nil {
		return
	}

	if stat.IsDir() {
		EquicordFile = path.Join(EquicordFile, "main.js")
	}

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

const minPandacordAsarSize = 1024 * 1024

var pandacordBannerRe = regexp.MustCompile(`// Pandacord \w+`)

func validatePandacordAsar(asarPath string) error {
	stat, err := os.Stat(asarPath)
	if err != nil {
		return fmt.Errorf("Pandacord build not found at %s: %w", asarPath, err)
	}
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
