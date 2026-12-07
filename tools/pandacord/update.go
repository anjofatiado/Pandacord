package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

type UpdateResult struct {
	Installed SemVer `json:"installed"`
	InstalledSource string `json:"installed_source"`
	Latest SemVer `json:"latest"`
	LatestTag string `json:"latest_tag"`
	UpdateAvailable bool `json:"update_available"`
	UpToDate bool `json:"up_to_date"`
}

func (r UpdateResult) Summary() string {
	var b strings.Builder
	if r.Installed.IsZero() {
		fmt.Fprintf(&b, "versão instalada: desconhecida (nenhum arquivo de versão encontrado)\n")
	} else {
		fmt.Fprintf(&b, "versão instalada: %s (%s)\n", r.Installed, r.InstalledSource)
	}
	fmt.Fprintf(&b, "versão mais recente: %s (%s)\n", r.Latest, r.LatestTag)
	switch {
	case r.UpdateAvailable:
		fmt.Fprintf(&b, "há uma atualização disponível! Baixe com: pandacord download <asset>")
	case r.UpToDate:
		b.WriteString("você já está na versão mais recente.")
	default:
		b.WriteString("a versão instalada é mais recente que a última release.")
	}
	return b.String()
}

func defaultVersionFiles() []string {
	home, _ := os.UserHomeDir()
	files := []string{"pandacord-version.txt", "version.txt"}
	if home != "" {
		files = append(files,
			filepath.Join(home, ".local", "share", "pandacord", "version.txt"),
			filepath.Join(home, ".config", "pandacord", "version.txt"),
		)
	}
	return files
}

func ReadInstalledVersion(explicitPath string) (SemVer, string, error) {
	candidates := []string{}
	if explicitPath != "" {
		candidates = append(candidates, explicitPath)
	} else {
		if envPath := strings.TrimSpace(os.Getenv("PANDACORD_VERSION_FILE")); envPath != "" {
			candidates = append(candidates, envPath)
		}
		candidates = append(candidates, defaultVersionFiles()...)
	}

	var lastErr error
	for _, path := range candidates {
		version, err := readVersionFile(path)
		if err == nil {
			return version, path, nil
		}
		lastErr = err
	}
	if lastErr != nil {
		return SemVer{}, "", lastErr
	}
	return SemVer{}, "", fmt.Errorf("nenhum arquivo de versão encontrado")
}

func readVersionFile(path string) (SemVer, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return SemVer{}, err
	}
	first := firstLine(string(data))
	if first == "" {
		return SemVer{}, fmt.Errorf("arquivo %s está vazio", path)
	}
	version, err := ParseSemVer(first)
	if err != nil {
		return SemVer{}, fmt.Errorf("arquivo %s: %w", path, err)
	}
	return version, nil
}

func CheckForUpdate(ctx context.Context, client *GitHubClient, repo, versionFile string) (*UpdateResult, error) {
	rel, err := client.LatestRelease(ctx, repo)
	if err != nil {
		return nil, err
	}
	latest, err := rel.Version()
	if err != nil {
		return nil, fmt.Errorf("a tag %q da release mais recente não é uma versão válida: %w", rel.TagName, err)
	}

	result := &UpdateResult{Latest: latest, LatestTag: rel.TagName}
	installed, source, err := ReadInstalledVersion(versionFile)
	if err != nil {
		return result, nil
	}
	result.Installed = installed
	result.InstalledSource = source
	result.UpdateAvailable = installed.LessThan(latest)
	result.UpToDate = installed.Equal(latest)
	return result, nil
}

func currentPlatformID() string {
	switch runtime.GOOS {
	case "windows":
		return "windows"
	case "linux":
		switch runtime.GOARCH {
		case "amd64":
			return "linux-x64"
		case "arm64":
			return "linux-arm64"
		}
	}
	return ""
}

func InstallLatest(ctx context.Context, client *GitHubClient, repo, outDir string, progressOut io.Writer) (string, *Release, error) {
	platform := currentPlatformID()
	if platform == "" {
		return "", nil, fmt.Errorf("não há instalador do Pandacord publicado para %s/%s; baixe manualmente com: pandacord download <asset>", runtime.GOOS, runtime.GOARCH)
	}
	rel, err := client.LatestRelease(ctx, repo)
	if err != nil {
		return "", nil, err
	}
	asset := rel.AssetByPlatform(platform)
	if asset == nil {
		return "", nil, fmt.Errorf("a %s não tem asset para a plataforma %q", rel.TagName, platform)
	}
	path, err := DownloadAsset(ctx, client, rel, asset, outDir, true, progressOut)
	if err != nil {
		return "", nil, err
	}
	return path, rel, nil
}
