package main

import (
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func releaseForDownload(serverURL string, body []byte, sum string) *Release {
	rel := &Release{
		TagName: "v0.1.0",
		Name:    "Pandacord v0.1.0",
		Assets: []Asset{
			{Name: "PandacordInstaller.exe", Size: int64(len(body)), BrowserDownloadURL: serverURL + "/PandacordInstaller.exe"},
			{Name: "SHA256SUMS.txt", Size: 100, BrowserDownloadURL: serverURL + "/SHA256SUMS.txt"},
		},
	}
	classifyReleaseAssets(rel)
	_ = sum
	return rel
}

func TestResolveAsset(t *testing.T) {
	rel := &Release{
		TagName: "v0.1.0",
		Assets: []Asset{
			{Name: "PandacordInstaller.exe", Platform: "windows"},
			{Name: "PandacordInstallerCli-Linux-x86_64", Platform: "linux-x64"},
			{Name: "PandacordMobile-0.1.0.apk", Platform: "android"},
			{Name: "pandacord.js", Platform: "bundle"},
		},
	}

	cases := []struct {
		query string
		want  string
	}{
		{"PandacordInstaller.exe", "PandacordInstaller.exe"},
		{"pandacordinstaller.exe", "PandacordInstaller.exe"},
		{"windows", "PandacordInstaller.exe"},
		{"ANDROID", "PandacordMobile-0.1.0.apk"},
		{"linux-x64", "PandacordInstallerCli-Linux-x86_64"},
		{"mobile", "PandacordMobile-0.1.0.apk"},
		{"pandacord.js", "pandacord.js"},
	}
	for _, tc := range cases {
		asset, err := ResolveAsset(rel, tc.query)
		if err != nil {
			t.Errorf("ResolveAsset(%q): %v", tc.query, err)
			continue
		}
		if asset.Name != tc.want {
			t.Errorf("ResolveAsset(%q) = %q, esperado %q", tc.query, asset.Name, tc.want)
		}
	}
}

func TestResolveAssetErrors(t *testing.T) {
	rel := &Release{
		TagName: "v0.1.0",
		Assets: []Asset{
			{Name: "PandacordInstaller.exe", Platform: "windows"},
			{Name: "PandacordInstallerCli.exe", Platform: "windows-cli"},
		},
	}

	if _, err := ResolveAsset(rel, ""); err == nil {
		t.Error("query vazia deveria falhar")
	}
	if _, err := ResolveAsset(rel, "inexistente"); err == nil {
		t.Error("asset inexistente deveria falhar")
	}
	if _, err := ResolveAsset(rel, "asar"); err == nil {
		t.Error("plataforma sem asset na release deveria falhar")
	}
	if _, err := ResolveAsset(rel, "installer"); err == nil {
		t.Error("query ambígua deveria falhar")
	} else if !strings.Contains(err.Error(), "ambíguo") {
		t.Errorf("erro de ambiguidade deveria dizer isso: %v", err)
	}
}

func TestListMatches(t *testing.T) {
	rel := &Release{Assets: []Asset{
		{Name: "PandacordInstaller.exe"},
		{Name: "PandacordInstallerCli.exe"},
		{Name: "pandacord.js"},
	}}
	if got := ListMatches(rel, "installer"); len(got) != 2 {
		t.Errorf("ListMatches(installer) = %d, esperado 2", len(got))
	}
	if got := ListMatches(rel, "PANDACORD"); len(got) != 3 {
		t.Errorf("ListMatches(PANDACORD) = %d, esperado 3", len(got))
	}
	if got := ListMatches(rel, "apk"); len(got) != 0 {
		t.Errorf("ListMatches(apk) = %d, esperado 0", len(got))
	}
}

func TestSHA256Helpers(t *testing.T) {
	data := []byte("conteúdo de teste do pandacord")
	want := "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
	if got := SHA256Bytes([]byte{}); got != want {
		t.Errorf("SHA256Bytes(vazio) = %q, esperado %q", got, want)
	}
	got := SHA256Bytes(data)
	if len(got) != 64 {
		t.Errorf("SHA256Bytes devolveu %q (tamanho errado)", got)
	}
	readerSum, err := SHA256Reader(bytes.NewReader(data))
	if err != nil || readerSum != got {
		t.Errorf("SHA256Reader = %q, %v; esperado %q", readerSum, err, got)
	}

	dir := t.TempDir()
	path := filepath.Join(dir, "arquivo.bin")
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	fileSum, err := SHA256File(path)
	if err != nil || fileSum != got {
		t.Errorf("SHA256File = %q, %v; esperado %q", fileSum, err, got)
	}
	if _, err := SHA256File(filepath.Join(dir, "inexistente")); err == nil {
		t.Error("SHA256File deveria falhar para arquivo inexistente")
	}
}

func TestDownloadAsset(t *testing.T) {
	body := []byte("conteúdo falso do instalador, só para teste")
	sum := SHA256Bytes(body)

	mux := http.NewServeMux()
	mux.HandleFunc("/PandacordInstaller.exe", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Length", fmt.Sprint(len(body)))
		_, _ = w.Write(body)
	})
	mux.HandleFunc("/SHA256SUMS.txt", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "%s  PandacordInstaller.exe\n", sum)
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	rel := releaseForDownload(server.URL, body, sum)
	asset, err := ResolveAsset(rel, "windows")
	if err != nil {
		t.Fatalf("ResolveAsset: %v", err)
	}

	dir := t.TempDir()
	var progress bytes.Buffer
	path, err := DownloadAsset(context.Background(), client, rel, asset, dir, true, &progress)
	if err != nil {
		t.Fatalf("DownloadAsset: %v", err)
	}
	if path != filepath.Join(dir, "PandacordInstaller.exe") {
		t.Errorf("path = %q", path)
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	if !bytes.Equal(got, body) {
		t.Error("conteúdo baixado diferente do esperado")
	}
	if _, err := os.Stat(path + ".part"); !os.IsNotExist(err) {
		t.Error("arquivo .part não deveria permanecer após o download")
	}
}

func TestDownloadAssetChecksumMismatch(t *testing.T) {
	body := []byte("conteúdo corrompido")
	mux := http.NewServeMux()
	mux.HandleFunc("/PandacordInstaller.exe", func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(body)
	})
	mux.HandleFunc("/SHA256SUMS.txt", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "%s  PandacordInstaller.exe\n", SHA256Bytes([]byte("outro conteúdo")))
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	rel := releaseForDownload(server.URL, body, "")
	asset, _ := ResolveAsset(rel, "windows")

	dir := t.TempDir()
	if _, err := DownloadAsset(context.Background(), client, rel, asset, dir, true, nil); err == nil {
		t.Fatal("DownloadAsset deveria falhar com checksum divergente")
	} else if !strings.Contains(err.Error(), "SHA256") {
		t.Errorf("erro deveria mencionar SHA256: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "PandacordInstaller.exe")); !os.IsNotExist(err) {
		t.Error("arquivo com checksum errado não deveria permanecer no disco")
	}
}

func TestDownloadAssetHTTPError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	rel := releaseForDownload(server.URL, nil, "")
	asset, _ := ResolveAsset(rel, "windows")
	if _, err := DownloadAsset(context.Background(), client, rel, asset, t.TempDir(), false, nil); err == nil {
		t.Error("DownloadAsset deveria falhar com 404")
	}
}

func TestDownloadAssetTruncated(t *testing.T) {
	// Servidor fecha o corpo antes do tamanho anunciado no asset: o
	// download deve falhar em vez de salvar um arquivo truncado.
	body := []byte("x")
	mux := http.NewServeMux()
	mux.HandleFunc("/PandacordInstaller.exe", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		// Envia os headers sem Content-Length para a resposta sair em
		// chunks: sem isso o servidor guardaria o corpo pequeno e
		// anunciaria o Content-Length correto.
		w.WriteHeader(http.StatusOK)
		if f, ok := w.(http.Flusher); ok {
			f.Flush()
		}
		_, _ = w.Write(body)
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	client := NewGitHubClient(server.URL, "")
	rel := releaseForDownload(server.URL, make([]byte, 100), "")
	asset, _ := ResolveAsset(rel, "windows")

	dir := t.TempDir()
	if _, err := DownloadAsset(context.Background(), client, rel, asset, dir, false, nil); err == nil {
		t.Fatal("DownloadAsset deveria falhar com download truncado")
	} else if !strings.Contains(err.Error(), "incompleto") {
		t.Errorf("erro deveria mencionar download incompleto: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "PandacordInstaller.exe")); !os.IsNotExist(err) {
		t.Error("arquivo truncado não deveria permanecer no disco")
	}
}

func TestProgressBar(t *testing.T) {
	var out bytes.Buffer
	bar := NewProgressBar(&out, 100)
	if _, err := bar.Write(make([]byte, 40)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	if bar.Written != 40 {
		t.Errorf("Written = %d, esperado 40", bar.Written)
	}
	if _, err := bar.Write(make([]byte, 60)); err != nil {
		t.Fatalf("Write: %v", err)
	}
	bar.Finish()
	if !strings.Contains(out.String(), "100.0%") {
		t.Errorf("a barra deveria mostrar 100.0%%, mostrou: %q", out.String())
	}
	if bar.Speed() <= 0 {
		t.Error("Speed() deveria ser maior que zero após escrever")
	}
	bar.Finish()
}

func TestProgressBarUnknownTotal(t *testing.T) {
	var out bytes.Buffer
	bar := NewProgressBar(&out, -1)
	_, _ = bar.Write([]byte("olá"))
	bar.Finish()
	if !strings.Contains(out.String(), "baixados") {
		t.Errorf("barra sem total deveria mostrar bytes baixados: %q", out.String())
	}
}
