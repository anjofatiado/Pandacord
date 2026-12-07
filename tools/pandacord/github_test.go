package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const releaseFixture = `{
  "tag_name": "v0.1.0",
  "name": "Pandacord v0.1.0",
  "body": "Primeira release pública do Pandacord.",
  "draft": false,
  "prerelease": false,
  "published_at": "2026-12-06T23:00:00Z",
  "html_url": "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
  "assets": [
    {"name": "PandacordInstaller.exe", "size": 12345678, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/PandacordInstaller.exe", "url": "https://api.github.com/assets/1"},
    {"name": "PandacordInstallerCli-Linux-x86_64", "size": 2345678, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/PandacordInstallerCli-Linux-x86_64", "url": "https://api.github.com/assets/2"},
    {"name": "PandacordMobile-0.1.0.apk", "size": 2152807, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/PandacordMobile-0.1.0.apk", "url": "https://api.github.com/assets/3"},
    {"name": "SHA256SUMS.txt", "size": 512, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/SHA256SUMS.txt", "url": "https://api.github.com/assets/4"},
    {"name": "LICENSE", "size": 35149, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.0/LICENSE", "url": "https://api.github.com/assets/5"}
  ]
}`

func fixtureServer(t *testing.T) (*httptest.Server, *[]string) {
	t.Helper()
	var seen []string
	mux := http.NewServeMux()
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases/latest", func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Method+" "+r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, releaseFixture)
	})
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases/tags/v0.1.0", func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Method+" "+r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, releaseFixture)
	})
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases", func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Method+" "+r.URL.Path+"?"+r.URL.RawQuery)
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, "[%s]", releaseFixture)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Method+" "+r.URL.Path)
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"current_user_url": "https://api.github.com/user"}`)
	})
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server, &seen
}

func TestLatestRelease(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	rel, err := client.LatestRelease(context.Background(), "anjofatiado/Pandacord")
	if err != nil {
		t.Fatalf("LatestRelease: %v", err)
	}
	if rel.TagName != "v0.1.0" {
		t.Errorf("TagName = %q, esperado %q", rel.TagName, "v0.1.0")
	}
	if rel.Name != "Pandacord v0.1.0" {
		t.Errorf("Name = %q, esperado %q", rel.Name, "Pandacord v0.1.0")
	}
	if len(rel.Assets) != 5 {
		t.Fatalf("Assets = %d, esperado 5", len(rel.Assets))
	}
	if rel.Assets[0].Platform != "windows" {
		t.Errorf("Assets[0].Platform = %q, esperado %q", rel.Assets[0].Platform, "windows")
	}
	if rel.Assets[2].Platform != "android" {
		t.Errorf("Assets[2].Platform = %q, esperado %q", rel.Assets[2].Platform, "android")
	}
	if rel.Assets[3].Platform != "" {
		t.Errorf("SHA256SUMS.txt não deveria ter plataforma, tem %q", rel.Assets[3].Platform)
	}
	if got := rel.PublishedAt.Format(time.RFC3339); got != "2026-12-06T23:00:00Z" {
		t.Errorf("PublishedAt = %q", got)
	}
}

func TestReleaseHelpers(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	rel, err := client.LatestRelease(context.Background(), "anjofatiado/Pandacord")
	if err != nil {
		t.Fatalf("LatestRelease: %v", err)
	}

	if version, err := rel.Version(); err != nil || version.String() != "0.1.0" {
		t.Errorf("Version() = %v, %v", version, err)
	}
	if asset := rel.AssetByName("PandacordMobile-0.1.0.apk"); asset == nil || asset.Size != 2152807 {
		t.Errorf("AssetByName não encontrou o APK: %+v", asset)
	}
	if rel.AssetByName("inexistente.zip") != nil {
		t.Error("AssetByName deveria devolver nil para nome inexistente")
	}
	if asset := rel.AssetByPlatform("linux-x64"); asset == nil || asset.Name != "PandacordInstallerCli-Linux-x86_64" {
		t.Errorf("AssetByPlatform(linux-x64) = %+v", asset)
	}
	if rel.AssetByPlatform("asar") != nil {
		t.Error("AssetByPlatform(asar) deveria devolver nil (não há asar no fixture)")
	}
	if rel.ChecksumAsset() == nil || rel.ChecksumAsset().Name != "SHA256SUMS.txt" {
		t.Error("ChecksumAsset deveria encontrar o SHA256SUMS.txt")
	}
	if downloadable := rel.DownloadableAssets(); len(downloadable) != 3 {
		t.Errorf("DownloadableAssets() = %d, esperado 3", len(downloadable))
	}
}

func TestLatestReleaseSkipsMobileReleases(t *testing.T) {
	// A release mobile (mobile-vX.Y.Z) é criada depois da release do
	// desktop e é a "latest" por data; LatestRelease precisa pular ela.
	mux := http.NewServeMux()
	mux.HandleFunc("/repos/anjofatiado/Pandacord/releases", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `[
			{"tag_name": "mobile-v0.1.1", "name": "PandacordMobile v0.1.1", "draft": false, "prerelease": false, "published_at": "2026-12-07T17:27:23Z", "assets": [{"name": "PandacordManager-0.1.1.apk", "size": 22603347, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/mobile-v0.1.1/PandacordManager-0.1.1.apk"}]},
			{"tag_name": "v0.1.1", "name": "Pandacord v0.1.1", "draft": false, "prerelease": false, "published_at": "2026-12-07T17:27:00Z", "assets": [{"name": "desktop.asar", "size": 12345678, "browser_download_url": "https://github.com/anjofatiado/Pandacord/releases/download/v0.1.1/desktop.asar"}]},
			{"tag_name": "v0.1.0", "name": "Pandacord v0.1.0", "draft": false, "prerelease": false, "published_at": "2026-12-06T23:00:00Z", "assets": []}
		]`)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{}`)
	})
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)

	client := NewGitHubClient(server.URL, "")
	rel, err := client.LatestRelease(context.Background(), "anjofatiado/Pandacord")
	if err != nil {
		t.Fatalf("LatestRelease: %v", err)
	}
	if rel.TagName != "v0.1.1" {
		t.Errorf("TagName = %q, esperado %q (a mobile-v0.1.1 deveria ser pulada)", rel.TagName, "v0.1.1")
	}
	if rel.AssetByPlatform("asar") == nil {
		t.Error("a release escolhida deveria ter o desktop.asar")
	}
}

func TestReleaseByTag(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	rel, err := client.ReleaseByTag(context.Background(), "anjofatiado/Pandacord", "v0.1.0")
	if err != nil {
		t.Fatalf("ReleaseByTag: %v", err)
	}
	if rel.TagName != "v0.1.0" {
		t.Errorf("TagName = %q", rel.TagName)
	}
}

func TestListReleases(t *testing.T) {
	server, seen := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	releases, err := client.ListReleases(context.Background(), "anjofatiado/Pandacord", 5)
	if err != nil {
		t.Fatalf("ListReleases: %v", err)
	}
	if len(releases) != 1 || releases[0].TagName != "v0.1.0" {
		t.Fatalf("releases = %+v", releases)
	}
	if len(*seen) != 1 || !strings.Contains((*seen)[0], "per_page=5") {
		t.Errorf("requisições vistas: %v (esperava per_page=5)", *seen)
	}
}

func TestListAllReleases(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	releases, err := client.ListReleases(context.Background(), "anjofatiado/Pandacord", 0)
	if err != nil {
		t.Fatalf("ListReleases(0): %v", err)
	}
	if len(releases) != 1 {
		t.Errorf("len(releases) = %d, esperado 1", len(releases))
	}
}

func TestGitHubErrorMapping(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotFound)
		fmt.Fprint(w, `{"message": "Not Found", "documentation_url": "https://docs.github.com"}`)
	}))
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	_, err := client.LatestRelease(context.Background(), "alguem/privado")
	if err == nil {
		t.Fatal("esperava erro para 404")
	}
	if !isAuthError(err) {
		t.Errorf("isAuthError(%v) deveria ser true para 404", err)
	}
	if !strings.Contains(err.Error(), "Not Found") {
		t.Errorf("erro deveria conter a mensagem da API: %v", err)
	}
}

func TestGitHubRateLimitError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		fmt.Fprint(w, `{"message": "API rate limit exceeded"}`)
	}))
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	_, err := client.LatestRelease(context.Background(), "a/b")
	if err == nil {
		t.Fatal("esperava erro para 403")
	}
	if !isAuthError(err) {
		t.Errorf("isAuthError(%v) deveria ser true para 403", err)
	}
}

func TestGitHubSendsToken(t *testing.T) {
	var gotAuth string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, "[%s]", releaseFixture)
	}))
	defer server.Close()

	client := NewGitHubClient(server.URL, "ghp_teste123")
	if _, err := client.LatestRelease(context.Background(), "a/b"); err != nil {
		t.Fatalf("LatestRelease: %v", err)
	}
	if gotAuth != "Bearer ghp_teste123" {
		t.Errorf("Authorization = %q, esperado %q", gotAuth, "Bearer ghp_teste123")
	}
}

func TestGitHubCheckConnectivity(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")
	if err := client.CheckConnectivity(context.Background()); err != nil {
		t.Errorf("CheckConnectivity: %v", err)
	}
}

func TestParseSHA256SUMS(t *testing.T) {
	content := `# comentário
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  arquivo-vazio.bin
aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899 *com-asterisco.apk
AABBCCDDEEFF00112233445566778899AABBCCDDEEFF00112233445566778899  ./com-caminho.exe
linha-invalida-sem-checksum
`
	sums := ParseSHA256SUMS(content)
	if len(sums) != 3 {
		t.Fatalf("ParseSHA256SUMS devolveu %d entradas, esperado 3: %v", len(sums), sums)
	}
	if sums["arquivo-vazio.bin"] != "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" {
		t.Errorf("checksum do arquivo-vazio.bin errado: %q", sums["arquivo-vazio.bin"])
	}
	if sums["com-asterisco.apk"] != "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899" {
		t.Errorf("checksum do com-asterisco.apk errado: %q", sums["com-asterisco.apk"])
	}
	if _, ok := sums["./com-caminho.exe"]; ok {
		t.Error("o prefixo ./ deveria ter sido removido do nome")
	}
	if sums["com-caminho.exe"] != "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899" {
		t.Errorf("checksum do com-caminho.exe errado: %q", sums["com-caminho.exe"])
	}
}

func TestDecodeReleaseInvalidJSON(t *testing.T) {
	if _, err := decodeRelease([]byte("{json inválido")); err == nil {
		t.Error("decodeRelease deveria falhar com JSON inválido")
	}
}

func TestReleaseJSONRoundTrip(t *testing.T) {
	var rel Release
	if err := json.Unmarshal([]byte(releaseFixture), &rel); err != nil {
		t.Fatalf("json.Unmarshal: %v", err)
	}
	data, err := json.Marshal(rel)
	if err != nil {
		t.Fatalf("json.Marshal: %v", err)
	}
	var again Release
	if err := json.Unmarshal(data, &again); err != nil {
		t.Fatalf("json.Unmarshal do round-trip: %v", err)
	}
	if again.TagName != rel.TagName || len(again.Assets) != len(rel.Assets) {
		t.Error("round-trip JSON mudou a release")
	}
}
