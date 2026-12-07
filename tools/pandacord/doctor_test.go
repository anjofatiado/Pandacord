package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCheckDownloadDir(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("PANDACORD_CONFIG", filepath.Join(dir, "config.json"))
	cfg := &Config{DownloadDir: filepath.Join(dir, "downloads", "novo")}
	if err := cfg.Save(); err != nil {
		t.Fatalf("Save: %v", err)
	}
	check := checkDownloadDir()
	if check.Status != StatusOK {
		t.Errorf("diretório criável deveria ser OK: %+v", check)
	}
	if _, err := os.Stat(filepath.Join(dir, "downloads", "novo")); err != nil {
		t.Errorf("o diretório deveria ter sido criado: %v", err)
	}
}

func TestCheckDownloadDirInvalid(t *testing.T) {
	t.Setenv("PANDACORD_CONFIG", filepath.Join(t.TempDir(), "config.json"))
	cfg := &Config{DownloadDir: filepath.Join(t.TempDir(), "arquivo")}
	// Cria um arquivo onde deveria ser um diretório.
	if err := os.WriteFile(cfg.DownloadDir, []byte("x"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	if err := cfg.Save(); err != nil {
		t.Fatalf("Save: %v", err)
	}
	check := checkDownloadDir()
	if check.Status != StatusFail {
		t.Errorf("caminho inválido deveria falhar: %+v", check)
	}
}

func TestCheckDiskSpace(t *testing.T) {
	check := checkDiskSpace(t.TempDir())
	// O sandbox pode ter pouco espaço livre; o que importa é que o
	// check responda com um status válido e detalhe o espaço.
	if check.Status != StatusOK && check.Status != StatusWarn && check.Status != StatusFail {
		t.Errorf("status inválido: %v", check.Status)
	}
	if !strings.Contains(check.Detail, "livres") {
		t.Errorf("detalhe deveria mencionar espaço livre: %q", check.Detail)
	}

	check = checkDiskSpace(filepath.Join(t.TempDir(), "nao-existe"))
	if check.Status != StatusWarn {
		t.Errorf("caminho inexistente deveria ser aviso: %+v", check)
	}
}

func TestCheckOperatingSystem(t *testing.T) {
	check := checkOperatingSystem()
	if check.Status != StatusInfo {
		t.Errorf("status = %v, esperado info", check.Status)
	}
	if check.Detail == "" {
		t.Error("detalhe vazio")
	}
}

func TestFindDiscordInstallsNone(t *testing.T) {
	// Um home vazio não tem Discord em lugar nenhum.
	home := t.TempDir()
	if installs := FindDiscordInstalls(home); len(installs) != 0 {
		t.Errorf("FindDiscordInstalls devolveu %d instalações num home vazio", len(installs))
	}
	checks := checkDiscordInstalls(home)
	if len(checks) != 1 || checks[0].Status != StatusWarn {
		t.Errorf("sem Discord, esperava um aviso: %+v", checks)
	}
}

func TestFindDiscordInstallsFake(t *testing.T) {
	home := t.TempDir()
	discordDir := filepath.Join(home, ".config", "discord")
	resources := filepath.Join(discordDir, "resources")
	if err := os.MkdirAll(resources, 0o755); err != nil {
		t.Fatalf("MkdirAll: %v", err)
	}
	// Um app.asar falso contendo o marcador "pandacord".
	asar := make([]byte, 1024)
	copy(asar, "header do asar... pandacord ... resto")
	if err := os.WriteFile(filepath.Join(resources, "app.asar"), asar, 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}

	installs := FindDiscordInstalls(home)
	if len(installs) != 1 {
		t.Fatalf("FindDiscordInstalls = %d, esperado 1", len(installs))
	}
	install := installs[0]
	if !install.AsarPresent || !install.PandacordPatched {
		t.Errorf("install = %+v (esperava asar presente e com Pandacord)", install)
	}
	if install.AsarSize != int64(len(asar)) {
		t.Errorf("AsarSize = %d, esperado %d", install.AsarSize, len(asar))
	}

	// Sem o marcador, PandacordPatched deve ser false.
	plain := filepath.Join(home, ".config", "discordcanary", "resources", "app.asar")
	if err := os.MkdirAll(filepath.Dir(plain), 0o755); err != nil {
		t.Fatalf("MkdirAll: %v", err)
	}
	if err := os.WriteFile(plain, []byte("asar original do discord, sem mod"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	installs = FindDiscordInstalls(home)
	if len(installs) != 2 {
		t.Fatalf("FindDiscordInstalls = %d, esperado 2", len(installs))
	}
	for _, found := range installs {
		if found.Kind == "canary" && found.PandacordPatched {
			t.Error("o asar do canary não deveria ter o marcador")
		}
	}
}

func TestDoctorReport(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	report := RunDoctor(context.Background(), client, "anjofatiado/Pandacord")
	if report.ToolVersion != Version {
		t.Errorf("ToolVersion = %q, esperado %q", report.ToolVersion, Version)
	}
	if len(report.Checks) < 4 {
		t.Errorf("esperava ao menos 4 checks, vieram %d", len(report.Checks))
	}
	if report.HasFailures() {
		t.Errorf("o relatório do fixture não deveria ter falhas: %+v", report.Checks)
	}
	names := map[string]bool{}
	for _, check := range report.Checks {
		names[check.Name] = true
	}
	for _, want := range []string{"Sistema operacional", "Espaço em disco", "Conexão com o GitHub", "Última release"} {
		if !names[want] {
			t.Errorf("check %q ausente no relatório", want)
		}
	}
}

func TestDoctorReportOffline(t *testing.T) {
	// Cliente apontando para um servidor que sempre falha: os checks de
	// rede devem falhar com elegância, sem travar o doctor.
	client := NewGitHubClient("http://127.0.0.1:1", "")
	report := RunDoctor(context.Background(), client, "anjofatiado/Pandacord")
	if !report.HasFailures() {
		t.Error("sem rede, o relatório deveria ter falhas")
	}
	// Os checks locais (SO e disco) continuam presentes.
	if report.CountByStatus(StatusFail) < 1 {
		t.Error("esperava ao menos uma falha")
	}
}

func TestCheckMobileBundleURL(t *testing.T) {
	// Servidor que responde 200 com tamanho conhecido.
	okServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "519084")
		w.WriteHeader(http.StatusOK)
	}))
	defer okServer.Close()
	check := checkMobileBundleURL(context.Background(), okServer.URL+"/pandacord.js")
	if check.Status != StatusOK {
		t.Errorf("bundle acessível deveria ser OK: %+v", check)
	}
	if !strings.Contains(check.Detail, "506,9 KB") {
		t.Errorf("detalhe deveria mencionar o tamanho: %q", check.Detail)
	}

	// Servidor que responde 404.
	missingServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer missingServer.Close()
	check = checkMobileBundleURL(context.Background(), missingServer.URL+"/pandacord.js")
	if check.Status != StatusWarn {
		t.Errorf("bundle ausente deveria ser aviso: %+v", check)
	}

	// URL inválida.
	check = checkMobileBundleURL(context.Background(), "://url-invalida")
	if check.Status != StatusWarn {
		t.Errorf("URL inválida deveria ser aviso: %+v", check)
	}
}

func TestMobileBundleURL(t *testing.T) {
	got := mobileBundleURL("anjofatiado/Pandacord")
	want := "https://raw.githubusercontent.com/anjofatiado/Pandacord/mobile-updates/pandacord.js"
	if got != want {
		t.Errorf("mobileBundleURL = %q, esperado %q", got, want)
	}
}

func TestCheckMark(t *testing.T) {
	cases := map[CheckStatus]string{
		StatusOK:   "✓",
		StatusWarn: "!",
		StatusFail: "✗",
		StatusInfo: "•",
	}
	for status, want := range cases {
		if got := checkMark(status); got != want {
			t.Errorf("checkMark(%q) = %q, esperado %q", status, got, want)
		}
	}
}
