package main

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestReadVersionFile(t *testing.T) {
	dir := t.TempDir()

	path := filepath.Join(dir, "version.txt")
	if err := os.WriteFile(path, []byte("v0.1.0\n"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	v, err := readVersionFile(path)
	if err != nil || v.String() != "0.1.0" {
		t.Errorf("readVersionFile = %v, %v", v, err)
	}

	withComment := filepath.Join(dir, "com-comentario.txt")
	if err := os.WriteFile(withComment, []byte("1.2.3-beta.1\nqualquer coisa depois\n"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	v, err = readVersionFile(withComment)
	if err != nil || v.String() != "1.2.3-beta.1" {
		t.Errorf("readVersionFile = %v, %v", v, err)
	}

	if _, err := readVersionFile(filepath.Join(dir, "inexistente.txt")); err == nil {
		t.Error("arquivo inexistente deveria falhar")
	}
	empty := filepath.Join(dir, "vazio.txt")
	if err := os.WriteFile(empty, []byte("   \n"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	if _, err := readVersionFile(empty); err == nil {
		t.Error("arquivo vazio deveria falhar")
	}
	bad := filepath.Join(dir, "ruim.txt")
	if err := os.WriteFile(bad, []byte("não-é-uma-versão\n"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	if _, err := readVersionFile(bad); err == nil {
		t.Error("versão inválida deveria falhar")
	}
}

func TestReadInstalledVersionExplicit(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "minha-versao.txt")
	if err := os.WriteFile(path, []byte("0.0.9"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	v, source, err := ReadInstalledVersion(path)
	if err != nil {
		t.Fatalf("ReadInstalledVersion: %v", err)
	}
	if v.String() != "0.0.9" || source != path {
		t.Errorf("ReadInstalledVersion = %v, %q", v, source)
	}
}

func TestReadInstalledVersionFromEnv(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "env-versao.txt")
	if err := os.WriteFile(path, []byte("0.1.0"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	t.Setenv("PANDACORD_VERSION_FILE", path)
	v, source, err := ReadInstalledVersion("")
	if err != nil {
		t.Fatalf("ReadInstalledVersion: %v", err)
	}
	if v.String() != "0.1.0" || source != path {
		t.Errorf("ReadInstalledVersion = %v, %q", v, source)
	}
}

func TestCheckForUpdate(t *testing.T) {
	server, _ := fixtureServer(t)
	client := NewGitHubClient(server.URL, "")

	// Instalado mais antigo que a release: há atualização.
	dir := t.TempDir()
	oldPath := filepath.Join(dir, "velha.txt")
	if err := os.WriteFile(oldPath, []byte("0.0.9"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	result, err := CheckForUpdate(context.Background(), client, "anjofatiado/Pandacord", oldPath)
	if err != nil {
		t.Fatalf("CheckForUpdate: %v", err)
	}
	if !result.UpdateAvailable || result.UpToDate {
		t.Errorf("UpdateAvailable = %v, UpToDate = %v (esperava true/false)", result.UpdateAvailable, result.UpToDate)
	}
	if result.Latest.String() != "0.1.0" || result.LatestTag != "v0.1.0" {
		t.Errorf("Latest = %v (%q)", result.Latest, result.LatestTag)
	}
	if !contains(result.Summary(), "atualização disponível") {
		t.Errorf("Summary deveria avisar da atualização: %q", result.Summary())
	}

	// Instalado igual à release: em dia.
	samePath := filepath.Join(dir, "igual.txt")
	if err := os.WriteFile(samePath, []byte("v0.1.0"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	result, err = CheckForUpdate(context.Background(), client, "anjofatiado/Pandacord", samePath)
	if err != nil {
		t.Fatalf("CheckForUpdate: %v", err)
	}
	if result.UpdateAvailable || !result.UpToDate {
		t.Errorf("UpdateAvailable = %v, UpToDate = %v (esperava false/true)", result.UpdateAvailable, result.UpToDate)
	}

	// Instalado mais novo que a release: sem atualização.
	newPath := filepath.Join(dir, "nova.txt")
	if err := os.WriteFile(newPath, []byte("9.9.9"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	result, err = CheckForUpdate(context.Background(), client, "anjofatiado/Pandacord", newPath)
	if err != nil {
		t.Fatalf("CheckForUpdate: %v", err)
	}
	if result.UpdateAvailable || result.UpToDate {
		t.Errorf("UpdateAvailable = %v, UpToDate = %v (esperava false/false)", result.UpdateAvailable, result.UpToDate)
	}

	// Sem arquivo de versão: instalado desconhecido, mas a release vem.
	result, err = CheckForUpdate(context.Background(), client, "anjofatiado/Pandacord", filepath.Join(dir, "nao-existe.txt"))
	if err != nil {
		t.Fatalf("CheckForUpdate: %v", err)
	}
	if !result.Installed.IsZero() || result.Latest.String() != "0.1.0" {
		t.Errorf("resultado sem versão instalada: %+v", result)
	}
	if !contains(result.Summary(), "desconhecida") {
		t.Errorf("Summary deveria dizer que a versão é desconhecida: %q", result.Summary())
	}
}

func TestInstallLatest(t *testing.T) {
	body := []byte("instalador falso para install")
	server := downloadFixtureServer(t, body)
	client := NewGitHubClient(server.URL, "")

	dir := t.TempDir()
	var progress bytes.Buffer
	path, rel, err := InstallLatest(context.Background(), client, "anjofatiado/Pandacord", dir, &progress)
	if err != nil {
		// Em macOS não há instalador publicado: o erro é esperado.
		if runtime.GOOS == "darwin" {
			t.Skipf("sem instalador para darwin: %v", err)
		}
		t.Fatalf("InstallLatest: %v", err)
	}
	if rel.TagName != "v0.1.0" {
		t.Errorf("rel.TagName = %q", rel.TagName)
	}
	if path == "" {
		t.Fatal("path vazio")
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	if !bytes.Equal(got, body) {
		t.Error("arquivo instalado diferente do esperado")
	}
}

func TestCurrentPlatformID(t *testing.T) {
	platform := currentPlatformID()
	switch runtime.GOOS {
	case "windows":
		if platform != "windows" {
			t.Errorf("currentPlatformID = %q", platform)
		}
	case "linux":
		if runtime.GOARCH == "amd64" && platform != "linux-x64" {
			t.Errorf("currentPlatformID = %q", platform)
		}
		if runtime.GOARCH == "arm64" && platform != "linux-arm64" {
			t.Errorf("currentPlatformID = %q", platform)
		}
	case "darwin":
		if platform != "" {
			t.Errorf("currentPlatformID deveria ser vazio no macOS: %q", platform)
		}
	}
}

func contains(s, sub string) bool {
	return len(s) >= len(sub) && (func() bool {
		for i := 0; i+len(sub) <= len(s); i++ {
			if s[i:i+len(sub)] == sub {
				return true
			}
		}
		return false
	})()
}
