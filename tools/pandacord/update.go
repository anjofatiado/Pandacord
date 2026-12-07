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

// UpdateResult describes the outcome of `pandacord update check`.
type UpdateResult struct {
	// Installed is the version found locally (zero when unknown).
	Installed SemVer `json:"installed"`
	// InstalledSource says where the installed version came from, for
	// example the path of the version file.
	InstalledSource string `json:"installed_source"`
	// Latest is the version of the newest release on GitHub.
	Latest SemVer `json:"latest"`
	// LatestTag is the tag of the newest release, for example "v0.1.0".
	LatestTag string `json:"latest_tag"`
	// UpdateAvailable reports whether Latest is newer than Installed.
	UpdateAvailable bool `json:"update_available"`
	// UpToDate reports whether the installed version equals the latest.
	UpToDate bool `json:"up_to_date"`
}

// Summary renders the result as one or two human readable lines.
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

// defaultVersionFiles lists the places where an installed Pandacord
// version is recorded, in the order they are tried. The first file that
// exists and parses wins. PANDACORD_VERSION_FILE, when set, is tried
// before all of these.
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

// ReadInstalledVersion reads the installed Pandacord version. When
// explicitPath is non-empty only that file is tried. Otherwise the
// PANDACORD_VERSION_FILE environment variable is honoured first, then
// the default locations. It returns the version, the file it came from
// and an error when no usable file was found.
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

// readVersionFile reads a version from a file containing a version string
// such as "0.1.0" or "v0.1.0", optionally with trailing whitespace or a
// newline. It also accepts files whose first line is a version and
// ignores anything after it.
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

// CheckForUpdate compares the installed version with the latest GitHub
// release. When no installed version can be found it still reports the
// latest release, with Installed left as the zero version.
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
		// No local version: report the latest and let the caller decide.
		return result, nil
	}
	result.Installed = installed
	result.InstalledSource = source
	result.UpdateAvailable = installed.LessThan(latest)
	result.UpToDate = installed.Equal(latest)
	return result, nil
}

// currentPlatformID maps the runtime OS and architecture to the
// Pandacord platform identifier of the installer for this machine.
// It returns "" when the project publishes no installer for this
// platform (macOS, for example).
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

// InstallLatest downloads the installer asset of the latest release for
// the current machine into outDir, verifying its SHA256 when the release
// publishes one. It returns the path of the downloaded file and the
// release it came from.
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
