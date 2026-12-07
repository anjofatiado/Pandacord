package main

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func downloadFixtureServer(t *testing.T, assetBody []byte) *httptest.Server {
	t.Helper()
	sum := SHA256Bytes(assetBody)
	mux := http.NewServeMux()
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases/latest", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{
  "tag_name": "v0.1.0",
  "name": "Pandacord v0.1.0",
  "body": "Primeira release.",
  "draft": false,
  "prerelease": false,
  "published_at": "2026-12-06T23:00:00Z",
  "html_url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
  "assets": [
    {"name": "PandacordInstaller.exe", "size": %d, "browser_download_url": "http://%s/PandacordInstaller.exe", "url": "http://%s/api/assets/1"},
    {"name": "PandacordInstallerCli-Linux-x86_64", "size": %d, "browser_download_url": "http://%s/PandacordInstallerCli-Linux-x86_64", "url": "http://%s/api/assets/3"},
    {"name": "SHA256SUMS.txt", "size": 100, "browser_download_url": "http://%s/SHA256SUMS.txt", "url": "http://%s/api/assets/2"}
  ]
}`, len(assetBody), r.Host, r.Host, len(assetBody), r.Host, r.Host, r.Host, r.Host)
	})
	mux.HandleFunc("/PandacordInstallerCli-Linux-x86_64", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Length", fmt.Sprint(len(assetBody)))
		_, _ = w.Write(assetBody)
	})
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases/tags/v0.1.0", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{
  "tag_name": "v0.1.0",
  "name": "Pandacord v0.1.0",
  "body": "Primeira release.",
  "draft": false,
  "prerelease": false,
  "published_at": "2026-12-06T23:00:00Z",
  "html_url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
  "assets": [
    {"name": "PandacordInstaller.exe", "size": %d, "browser_download_url": "http://%s/PandacordInstaller.exe", "url": "http://%s/api/assets/1"},
    {"name": "SHA256SUMS.txt", "size": 100, "browser_download_url": "http://%s/SHA256SUMS.txt", "url": "http://%s/api/assets/2"}
  ]
}`, len(assetBody), r.Host, r.Host, r.Host, r.Host)
	})
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `[{
  "tag_name": "v0.1.0",
  "name": "Pandacord v0.1.0",
  "body": "Primeira release.",
  "draft": false,
  "prerelease": false,
  "published_at": "2026-12-06T23:00:00Z",
  "html_url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
  "assets": [
    {"name": "PandacordInstaller.exe", "size": %d, "browser_download_url": "http://%s/PandacordInstaller.exe", "url": "http://%s/api/assets/1"},
    {"name": "PandacordInstallerCli-Linux-x86_64", "size": %d, "browser_download_url": "http://%s/PandacordInstallerCli-Linux-x86_64", "url": "http://%s/api/assets/3"},
    {"name": "SHA256SUMS.txt", "size": 100, "browser_download_url": "http://%s/SHA256SUMS.txt", "url": "http://%s/api/assets/2"}
  ]
}]`, len(assetBody), r.Host, r.Host, len(assetBody), r.Host, r.Host, r.Host, r.Host)
	})
	mux.HandleFunc("/PandacordInstaller.exe", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Length", fmt.Sprint(len(assetBody)))
		_, _ = w.Write(assetBody)
	})
	mux.HandleFunc("/SHA256SUMS.txt", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "%s  PandacordInstaller.exe\n%s  PandacordInstallerCli-Linux-x86_64\n", sum, sum)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{}`)
	})
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server
}

func pointCLIAt(t *testing.T, server *httptest.Server) {
	t.Helper()
	t.Setenv("PANDACORD_GITHUB_API", server.URL)
	t.Setenv("PANDACORD_REPOSITORY", "anjofatiado/Pandacord")
	t.Setenv("GITHUB_TOKEN", "")
	t.Setenv("PANDACORD_CONFIG", filepath.Join(t.TempDir(), "config.json"))
}

func TestRunReleasesIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"releases", "--limit", "1"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(releases) = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), "v0.1.0") {
		t.Errorf("saída deveria listar a v0.1.0: %q", out.String())
	}
}

func TestRunReleasesJSONIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"releases", "--json"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(releases --json) = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), `"tag_name": "v0.1.0"`) {
		t.Errorf("saída JSON deveria conter a tag: %q", out.String())
	}
}

func TestRunReleasesShowIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"releases", "--show", "v0.1.0"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(releases --show) = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), "Primeira release.") {
		t.Errorf("a saída deveria trazer as notas da release: %q", out.String())
	}
	if !strings.Contains(out.String(), "v0.1.0") {
		t.Errorf("a saída deveria trazer a tag: %q", out.String())
	}
}

func TestRunDownloadIntegration(t *testing.T) {
	body := []byte("instalador falso para teste de integração")
	server := downloadFixtureServer(t, body)
	pointCLIAt(t, server)

	dir := t.TempDir()
	var out, errOut bytes.Buffer
	if code := run([]string{"download", "windows", "--out", dir}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(download) = %d, stderr: %s", code, errOut.String())
	}
	downloaded, err := os.ReadFile(filepath.Join(dir, "PandacordInstaller.exe"))
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	if !bytes.Equal(downloaded, body) {
		t.Error("arquivo baixado diferente do esperado")
	}
	if !strings.Contains(out.String(), "salvo em:") {
		t.Errorf("saída deveria confirmar o salvamento: %q", out.String())
	}
}

func TestRunDownloadListIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"download", "--list"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(download --list) = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), "PandacordInstaller.exe") {
		t.Errorf("a lista deveria mostrar os assets: %q", out.String())
	}
}

func TestRunDownloadUnknownAsset(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"download", "coisa-inexistente"}, &out, &errOut); code == exitCodeOK {
		t.Errorf("download de asset inexistente deveria falhar: %q", out.String())
	}
}

func TestRunUpdateCheckJSONIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	dir := t.TempDir()
	versionFile := filepath.Join(dir, "version.txt")
	if err := os.WriteFile(versionFile, []byte("0.1.0"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	var out, errOut bytes.Buffer
	if code := run([]string{"update", "check", "--json", "--file", versionFile}, &out, &errOut); code != exitCodeOK {
		t.Errorf("run(update check --json) = %d, esperado 0; stderr: %q", code, errOut.String())
	}
	if !strings.Contains(out.String(), `"up_to_date": true`) {
		t.Errorf("saída JSON deveria dizer up_to_date: %q", out.String())
	}
	if !strings.Contains(out.String(), `"latest": "0.1.0"`) {
		t.Errorf("saída JSON deveria conter latest: %q", out.String())
	}
}

func TestRunUpdateCheckIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	dir := t.TempDir()
	versionFile := filepath.Join(dir, "version.txt")
	if err := os.WriteFile(versionFile, []byte("0.0.1"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	var out, errOut bytes.Buffer
	if code := run([]string{"update", "check", "--file", versionFile}, &out, &errOut); code != 3 {
		t.Errorf("run(update check) = %d, esperado 3; saída: %q, stderr: %q", code, out.String(), errOut.String())
	}
	if !strings.Contains(out.String(), "atualização disponível") {
		t.Errorf("saída deveria avisar da atualização: %q", out.String())
	}
}

func TestRunDoctorJSONIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"doctor", "--json"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("run(doctor --json) = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), fmt.Sprintf(`"tool_version": %q`, Version)) {
		t.Errorf("saída JSON deveria conter a versão da ferramenta: %q", out.String())
	}
	if !strings.Contains(out.String(), "Sistema operacional") {
		t.Errorf("saída JSON deveria listar os checks: %q", out.String())
	}
}

func TestRunConfigIntegration(t *testing.T) {
	server := downloadFixtureServer(t, []byte("x"))
	pointCLIAt(t, server)

	var out, errOut bytes.Buffer
	if code := run([]string{"config", "set", "download_dir", "/tmp/pandacord-dl"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("config set = %d, stderr: %s", code, errOut.String())
	}
	out.Reset()
	if code := run([]string{"config", "get", "download_dir"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("config get = %d, stderr: %s", code, errOut.String())
	}
	if strings.TrimSpace(out.String()) != "/tmp/pandacord-dl" {
		t.Errorf("config get = %q", out.String())
	}
	out.Reset()
	if code := run([]string{"config", "show"}, &out, &errOut); code != exitCodeOK {
		t.Fatalf("config show = %d, stderr: %s", code, errOut.String())
	}
	if !strings.Contains(out.String(), "anjofatiado/Pandacord") {
		t.Errorf("config show deveria mostrar o repositório efetivo: %q", out.String())
	}
}
