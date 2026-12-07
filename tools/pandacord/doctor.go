package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// CheckStatus is the outcome of one doctor check.
type CheckStatus string

// The possible outcomes of a doctor check.
const (
	// StatusOK means the check passed.
	StatusOK CheckStatus = "ok"
	// StatusWarn means something deserves attention but is not fatal.
	StatusWarn CheckStatus = "warn"
	// StatusFail means the check failed and the user should act.
	StatusFail CheckStatus = "fail"
	// StatusInfo means the check only reports information.
	StatusInfo CheckStatus = "info"
)

// Check is one item of a doctor report.
type Check struct {
	// Name is a short label, for example "Discord instalado".
	Name string `json:"name"`
	// Status is the outcome of the check.
	Status CheckStatus `json:"status"`
	// Detail explains the outcome in one or two sentences.
	Detail string `json:"detail"`
	// Hint suggests what to do next. Empty when nothing is needed.
	Hint string `json:"hint,omitempty"`
}

// DoctorReport is the full result of `pandacord doctor`.
type DoctorReport struct {
	// GeneratedAt is when the report was produced.
	GeneratedAt time.Time `json:"generated_at"`
	// ToolVersion is the version of the CLI that produced the report.
	ToolVersion string `json:"tool_version"`
	// Repository is the GitHub repository the report refers to.
	Repository string `json:"repository"`
	// Checks are the individual results, in display order.
	Checks []Check `json:"checks"`
}

// HasFailures reports whether any check failed.
func (r DoctorReport) HasFailures() bool {
	for _, check := range r.Checks {
		if check.Status == StatusFail {
			return true
		}
	}
	return false
}

// CountByStatus returns how many checks ended with the given status.
func (r DoctorReport) CountByStatus(status CheckStatus) int {
	n := 0
	for _, check := range r.Checks {
		if check.Status == status {
			n++
		}
	}
	return n
}

// RunDoctor runs every environment check and returns the report. The
// network checks use ctx and fail gracefully (as warnings) when the
// network is unavailable, so doctor is still useful offline.
func RunDoctor(ctx context.Context, client *GitHubClient, repo string) DoctorReport {
	report := DoctorReport{
		GeneratedAt: time.Now(),
		ToolVersion: Version,
		Repository:  repo,
	}

	report.Checks = append(report.Checks, checkOperatingSystem())
	report.Checks = append(report.Checks, checkDiskSpace(homeDir()))
	report.Checks = append(report.Checks, checkDownloadDir())
	report.Checks = append(report.Checks, checkDiscordInstalls(homeDir())...)
	report.Checks = append(report.Checks, checkGitHubConnectivity(ctx, client))
	report.Checks = append(report.Checks, checkLatestRelease(ctx, client, repo))
	report.Checks = append(report.Checks, checkMobileBundle(ctx, repo))
	return report
}

// homeDir returns the current user home directory, or "" when unknown.
func homeDir() string {
	home, _ := os.UserHomeDir()
	return home
}

// checkOperatingSystem reports the OS, architecture and Go toolchain.
func checkOperatingSystem() Check {
	return Check{
		Name:   "Sistema operacional",
		Status: StatusInfo,
		Detail: fmt.Sprintf("%s/%s, %d CPUs, Go %s", runtime.GOOS, runtime.GOARCH, runtime.NumCPU(), runtime.Version()),
	}
}

// checkDownloadDir verifies that the default download directory exists
// (or can be created) and is writable, since `pandacord download`
// writes there.
func checkDownloadDir() Check {
	const name = "Diretório de downloads"
	cfg, err := LoadConfig()
	dir := "."
	if err == nil {
		dir = cfg.EffectiveDownloadDir()
	}
	if dir == "" {
		dir = "."
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return Check{
			Name:   name,
			Status: StatusFail,
			Detail: fmt.Sprintf("não foi possível criar o diretório de downloads %s: %v", dir, err),
			Hint:   "Ajuste o diretório com: pandacord config set download_dir <caminho>",
		}
	}
	probe, err := os.CreateTemp(dir, ".pandacord-write-test-*")
	if err != nil {
		return Check{
			Name:   name,
			Status: StatusFail,
			Detail: fmt.Sprintf("sem permissão de escrita em %s: %v", dir, err),
			Hint:   "Ajuste o diretório com: pandacord config set download_dir <caminho>",
		}
	}
	probe.Close()
	_ = os.Remove(probe.Name())
	display := dir
	if display == "." {
		display = "o diretório atual"
	}
	return Check{
		Name:   name,
		Status: StatusOK,
		Detail: fmt.Sprintf("downloads serão salvos em %s.", display),
	}
}

// checkDiskSpace reports the free space on the volume holding path.
// Less than 1 GiB free is a warning; less than 256 MiB is a failure.
func checkDiskSpace(path string) Check {
	if path == "" {
		path = "."
	}
	free, err := freeDiskSpaceBytes(path)
	if err != nil {
		return Check{
			Name:   "Espaço em disco",
			Status: StatusWarn,
			Detail: fmt.Sprintf("não foi possível medir o espaço livre em %s: %v", path, err),
		}
	}
	const (
		oneGiB  = 1 << 30
		quarter = 256 << 20
	)
	switch {
	case free < quarter:
		return Check{
			Name:   "Espaço em disco",
			Status: StatusFail,
			Detail: fmt.Sprintf("só %s livres em %s; o Pandacord precisa de pelo menos 256 MB livres.", FormatBytes(int64(free)), path),
			Hint:   "Libere espaço antes de instalar ou atualizar.",
		}
	case free < oneGiB:
		return Check{
			Name:   "Espaço em disco",
			Status: StatusWarn,
			Detail: fmt.Sprintf("%s livres em %s; menos de 1 GB pode atrapalhar downloads grandes.", FormatBytes(int64(free)), path),
		}
	default:
		return Check{
			Name:   "Espaço em disco",
			Status: StatusOK,
			Detail: fmt.Sprintf("%s livres em %s.", FormatBytes(int64(free)), path),
		}
	}
}

// DiscordInstall describes one Discord installation found on disk.
type DiscordInstall struct {
	// Kind is "stable", "canary", "ptb" or "development".
	Kind string
	// Path is the installation directory (or the .app bundle on macOS).
	Path string
	// ResourcesDir is the directory holding app.asar, when known.
	ResourcesDir string
	// AsarPresent reports whether app.asar exists in ResourcesDir.
	AsarPresent bool
	// AsarSize is the size of app.asar in bytes, or 0 when absent.
	AsarSize int64
	// PandacordPatched reports whether the asar seems to contain
	// Pandacord (a case-insensitive "pandacord" marker was found in
	// its first bytes).
	PandacordPatched bool
}

// discordCandidates returns the paths where Discord is usually installed
// for the current operating system, given the user home directory.
func discordCandidates(home string) []DiscordInstall {
	switch runtime.GOOS {
	case "windows":
		localAppData := os.Getenv("LOCALAPPDATA")
		programFiles := os.Getenv("ProgramFiles")
		candidates := []DiscordInstall{
			{Kind: "stable", Path: filepath.Join(localAppData, "Discord")},
			{Kind: "canary", Path: filepath.Join(localAppData, "DiscordCanary")},
			{Kind: "ptb", Path: filepath.Join(localAppData, "DiscordPTB")},
		}
		if programFiles != "" {
			candidates = append(candidates, DiscordInstall{Kind: "stable", Path: filepath.Join(programFiles, "Discord")})
		}
		return candidates
	case "darwin":
		return []DiscordInstall{
			{Kind: "stable", Path: "/Applications/Discord.app"},
			{Kind: "canary", Path: "/Applications/Discord Canary.app"},
			{Kind: "ptb", Path: "/Applications/Discord PTB.app"},
			{Kind: "stable", Path: filepath.Join(home, "Applications", "Discord.app")},
		}
	default: // linux and other unix systems
		return []DiscordInstall{
			{Kind: "stable", Path: filepath.Join(home, ".config", "discord")},
			{Kind: "canary", Path: filepath.Join(home, ".config", "discordcanary")},
			{Kind: "ptb", Path: filepath.Join(home, ".config", "discordptb")},
			{Kind: "stable", Path: "/usr/share/discord"},
			{Kind: "stable", Path: "/opt/discord"},
			{Kind: "stable", Path: filepath.Join(home, ".var", "app", "com.discordapp.Discord", "config", "discord")},
			{Kind: "stable", Path: filepath.Join(home, "snap", "discord", "current", ".config", "discord")},
		}
	}
}

// resourcesDirFor returns the directory holding app.asar for an
// installation, or "" when the layout is unknown.
func resourcesDirFor(install DiscordInstall) string {
	switch runtime.GOOS {
	case "windows":
		versionDir := latestAppVersionDir(install.Path)
		if versionDir == "" {
			return ""
		}
		return filepath.Join(install.Path, "app-"+versionDir, "resources")
	case "darwin":
		return filepath.Join(install.Path, "Contents", "Resources")
	default:
		// On Linux the config dir and the install dir differ: the asar
		// lives next to the binary, under resources/.
		return filepath.Join(install.Path, "resources")
	}
}

// latestAppVersionDir picks the newest app-* directory inside a Windows
// Discord install (for example "app-1.0.9176"), or "" when there is none.
func latestAppVersionDir(installPath string) string {
	entries, err := os.ReadDir(installPath)
	if err != nil {
		return ""
	}
	best := ""
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		name := entry.Name()
		if strings.HasPrefix(name, "app-") && name > best {
			best = name
		}
	}
	return strings.TrimPrefix(best, "app-")
}

// FindDiscordInstalls scans the usual locations and returns the Discord
// installations that actually exist on disk, enriched with asar info.
func FindDiscordInstalls(home string) []DiscordInstall {
	found := []DiscordInstall{}
	for _, candidate := range discordCandidates(home) {
		if candidate.Path == "" {
			continue
		}
		if _, err := os.Stat(candidate.Path); err != nil {
			continue
		}
		candidate.ResourcesDir = resourcesDirFor(candidate)
		inspectAsar(&candidate)
		found = append(found, candidate)
	}
	return found
}

// maxAsarScanBytes bounds how much of app.asar is read when looking for
// the Pandacord marker.
const maxAsarScanBytes = 4 << 20

// inspectAsar fills AsarPresent, AsarSize and PandacordPatched for one
// installation by looking at its app.asar file.
func inspectAsar(install *DiscordInstall) {
	if install.ResourcesDir == "" {
		return
	}
	asarPath := filepath.Join(install.ResourcesDir, "app.asar")
	info, err := os.Stat(asarPath)
	if err != nil {
		return
	}
	install.AsarPresent = true
	install.AsarSize = info.Size()

	file, err := os.Open(asarPath)
	if err != nil {
		return
	}
	defer file.Close()
	head := make([]byte, maxAsarScanBytes)
	n, _ := io.ReadFull(file, head)
	install.PandacordPatched = bytes.Contains(bytes.ToLower(head[:n]), []byte("pandacord"))
}

// checkDiscordInstalls reports every Discord installation found, or a
// warning when none was found.
func checkDiscordInstalls(home string) []Check {
	installs := FindDiscordInstalls(home)
	if len(installs) == 0 {
		return []Check{{
			Name:   "Discord instalado",
			Status: StatusWarn,
			Detail: "nenhuma instalação do Discord foi encontrada nos caminhos usuais.",
			Hint:   "Instale o Discord oficial antes de instalar o Pandacord.",
		}}
	}
	checks := make([]Check, 0, len(installs))
	for _, install := range installs {
		detail := fmt.Sprintf("Discord %s encontrado em %s.", install.Kind, install.Path)
		status := StatusOK
		hint := ""
		switch {
		case install.AsarPresent && install.PandacordPatched:
			detail += fmt.Sprintf(" app.asar (%s) já parece conter o Pandacord.", FormatBytes(install.AsarSize))
		case install.AsarPresent:
			detail += fmt.Sprintf(" app.asar (%s) não parece conter o Pandacord.", FormatBytes(install.AsarSize))
			hint = "Rode o instalador do Pandacord para aplicar o mod."
		case install.ResourcesDir != "":
			detail += " app.asar não encontrado (instalação incompleta ou layout diferente)."
			status = StatusWarn
		}
		checks = append(checks, Check{
			Name:   "Discord instalado",
			Status: status,
			Detail: detail,
			Hint:   hint,
		})
	}
	return checks
}

// checkGitHubConnectivity verifies that api.github.com answers.
func checkGitHubConnectivity(ctx context.Context, client *GitHubClient) Check {
	start := time.Now()
	if err := client.CheckConnectivity(ctx); err != nil {
		return Check{
			Name:   "Conexão com o GitHub",
			Status: StatusFail,
			Detail: fmt.Sprintf("não foi possível falar com api.github.com: %v", err),
			Hint:   "Verifique a conexão com a internet e se nenhum firewall está bloqueando o GitHub.",
		}
	}
	return Check{
		Name:   "Conexão com o GitHub",
		Status: StatusOK,
		Detail: fmt.Sprintf("api.github.com respondeu em %s.", humanDuration(time.Since(start))),
	}
}

// checkLatestRelease verifies that the latest release can be read and
// reports its tag and asset count.
func checkLatestRelease(ctx context.Context, client *GitHubClient, repo string) Check {
	rel, err := client.LatestRelease(ctx, repo)
	if err != nil {
		status := StatusWarn
		if isAuthError(err) {
			status = StatusFail
		}
		return Check{
			Name:   "Última release",
			Status: status,
			Detail: fmt.Sprintf("não foi possível ler a release mais recente de %s: %v", repo, err),
			Hint:   "Se o repositório for privado, defina GITHUB_TOKEN.",
		}
	}
	downloadable := rel.DownloadableAssets()
	return Check{
		Name:   "Última release",
		Status: StatusOK,
		Detail: fmt.Sprintf("%s (%s) com %d %s para download.", rel.TagName, formatTime(rel.PublishedAt), len(downloadable), plural(len(downloadable), "asset", "assets")),
	}
}

// mobileBundleURL is where the native mobile bundle (pandacord.js) is
// published for the Kettu loader: the mobile-updates branch.
func mobileBundleURL(repo string) string {
	return "https://raw.githubusercontent.com/" + repo + "/mobile-updates/pandacord.js"
}

// checkMobileBundle verifies that the native mobile bundle is reachable
// on the mobile-updates branch. The loader in the Pandacord Manager
// downloads this file, so when it is missing or unreachable the mobile
// install cannot fetch updates.
func checkMobileBundle(ctx context.Context, repo string) Check {
	return checkMobileBundleURL(ctx, mobileBundleURL(repo))
}

// checkMobileBundleURL is checkMobileBundle with an injectable URL, so
// tests can point it at a local server.
func checkMobileBundleURL(ctx context.Context, bundleURL string) Check {
	name := "Bundle mobile (pandacord.js)"
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodHead, bundleURL, nil)
	if err != nil {
		return Check{Name: name, Status: StatusWarn, Detail: fmt.Sprintf("não foi possível verificar o bundle: %v", err)}
	}
	req.Header.Set("User-Agent", userAgent)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return Check{
			Name:   name,
			Status: StatusWarn,
			Detail: fmt.Sprintf("não foi possível alcançar %s: %v", bundleURL, err),
			Hint:   "Verifique a conexão e se a branch mobile-updates existe no repositório.",
		}
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return Check{
			Name:   name,
			Status: StatusWarn,
			Detail: fmt.Sprintf("%s respondeu %s; o loader do Manager pode não conseguir atualizar o bundle.", bundleURL, resp.Status),
			Hint:   "Publique o pandacord.js na branch mobile-updates (o workflow mobile-native faz isso).",
		}
	}
	detail := fmt.Sprintf("pandacord.js acessível em %s.", bundleURL)
	if resp.ContentLength > 0 {
		detail = fmt.Sprintf("pandacord.js acessível em %s (%s).", bundleURL, FormatBytes(resp.ContentLength))
	}
	return Check{Name: name, Status: StatusOK, Detail: detail}
}

// printDoctorReport renders a report as a human readable checklist.
func printDoctorReport(w io.Writer, report DoctorReport) {
	fmt.Fprintf(w, "Pandacord doctor — %s\n", formatTime(report.GeneratedAt))
	fmt.Fprintf(w, "ferramenta %s · repositório %s\n\n", report.ToolVersion, report.Repository)
	for _, check := range report.Checks {
		mark := checkMark(check.Status)
		fmt.Fprintf(w, "%s %s\n   %s\n", mark, check.Name, check.Detail)
		if check.Hint != "" {
			fmt.Fprintf(w, "   → %s\n", check.Hint)
		}
	}
	fmt.Fprintf(w, "\n%d %s, %d %s, %d %s, %d %s.\n",
		report.CountByStatus(StatusOK), plural(report.CountByStatus(StatusOK), "ok", "oks"),
		report.CountByStatus(StatusWarn), "avisos",
		report.CountByStatus(StatusFail), "falhas",
		report.CountByStatus(StatusInfo), "informativos")
	if report.HasFailures() {
		fmt.Fprintln(w, "há falhas a resolver antes de instalar o Pandacord.")
	} else {
		fmt.Fprintln(w, "tudo certo por aqui!")
	}
}

// checkMark returns the glyph used for a check status.
func checkMark(status CheckStatus) string {
	switch status {
	case StatusOK:
		return "✓"
	case StatusWarn:
		return "!"
	case StatusFail:
		return "✗"
	default:
		return "•"
	}
}
