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

type CheckStatus string

const (
	StatusOK CheckStatus = "ok"
	StatusWarn CheckStatus = "warn"
	StatusFail CheckStatus = "fail"
	StatusInfo CheckStatus = "info"
)

type Check struct {
	Name string `json:"name"`
	Status CheckStatus `json:"status"`
	Detail string `json:"detail"`
	Hint string `json:"hint,omitempty"`
}

type DoctorReport struct {
	GeneratedAt time.Time `json:"generated_at"`
	ToolVersion string `json:"tool_version"`
	Repository string `json:"repository"`
	Checks []Check `json:"checks"`
}

func (r DoctorReport) HasFailures() bool {
	for _, check := range r.Checks {
		if check.Status == StatusFail {
			return true
		}
	}
	return false
}

func (r DoctorReport) CountByStatus(status CheckStatus) int {
	n := 0
	for _, check := range r.Checks {
		if check.Status == status {
			n++
		}
	}
	return n
}

// network checks use ctx and fail gracefully (as warnings) when the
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

func homeDir() string {
	home, _ := os.UserHomeDir()
	return home
}

func checkOperatingSystem() Check {
	return Check{
		Name:   "Sistema operacional",
		Status: StatusInfo,
		Detail: fmt.Sprintf("%s/%s, %d CPUs, Go %s", runtime.GOOS, runtime.GOARCH, runtime.NumCPU(), runtime.Version()),
	}
}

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

type DiscordInstall struct {
	Kind string
	Path string
	ResourcesDir string
	AsarPresent bool
	AsarSize int64
	PandacordPatched bool
}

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
	default:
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
		return filepath.Join(install.Path, "resources")
	}
}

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

const maxAsarScanBytes = 4 << 20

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

func mobileBundleURL(repo string) string {
	return "https://raw.githubusercontent.com/" + repo + "/mobile-updates/pandacord.js"
}

func checkMobileBundle(ctx context.Context, repo string) Check {
	return checkMobileBundleURL(ctx, mobileBundleURL(repo))
}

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
