package main

import (
	"os"
	"path/filepath"
	"testing"
)

// isolatedConfig points PANDACORD_CONFIG at a temp file for the test.
func isolatedConfig(t *testing.T) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.json")
	t.Setenv("PANDACORD_CONFIG", path)
	return path
}

func TestLoadConfigMissing(t *testing.T) {
	isolatedConfig(t)
	cfg, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig sem arquivo: %v", err)
	}
	if cfg.Repository != "" || cfg.DownloadDir != "" || cfg.DefaultPlatform != "" {
		t.Errorf("config vazia esperada: %+v", cfg)
	}
}

func TestConfigSaveAndLoad(t *testing.T) {
	path := isolatedConfig(t)
	cfg := &Config{Repository: "alguem/fork", DownloadDir: "/tmp/baixados", DefaultPlatform: "android"}
	if err := cfg.Save(); err != nil {
		t.Fatalf("Save: %v", err)
	}
	if info, err := os.Stat(path); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("config deveria ter permissão 0600: %v, %v", info, err)
	}
	loaded, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig: %v", err)
	}
	if loaded.Repository != "alguem/fork" || loaded.DownloadDir != "/tmp/baixados" || loaded.DefaultPlatform != "android" {
		t.Errorf("config carregada diferente: %+v", loaded)
	}
	if got := ConfigPath(); got != path {
		t.Errorf("ConfigPath() = %q, esperado %q", got, path)
	}
}

func TestConfigInvalidJSON(t *testing.T) {
	path := isolatedConfig(t)
	if err := os.WriteFile(path, []byte("{json quebrado"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	if _, err := LoadConfig(); err == nil {
		t.Error("JSON inválido deveria falhar")
	}
}

func TestConfigSetGet(t *testing.T) {
	cfg := &Config{}
	if !cfg.Set("repository", "a/b") || cfg.Repository != "a/b" {
		t.Error("Set(repository) falhou")
	}
	if !cfg.Set("download_dir", "/tmp/x") || cfg.DownloadDir != "/tmp/x" {
		t.Error("Set(download_dir) falhou")
	}
	if !cfg.Set("default_platform", "WINDOWS") || cfg.DefaultPlatform != "windows" {
		t.Errorf("Set(default_platform) deveria normalizar para minúsculas: %q", cfg.DefaultPlatform)
	}
	if cfg.Set("default_platform", "amiga") {
		t.Error("Set(default_platform) deveria rejeitar plataforma desconhecida")
	}
	if cfg.Set("chave-inexistente", "x") {
		t.Error("Set deveria rejeitar chave desconhecida")
	}
	if value, ok := cfg.Get("repository"); !ok || value != "a/b" {
		t.Errorf("Get(repository) = %q, %v", value, ok)
	}
	if _, ok := cfg.Get("nada"); ok {
		t.Error("Get deveria rejeitar chave desconhecida")
	}
	if keys := configKeys(); len(keys) != 3 {
		t.Errorf("configKeys() = %v", keys)
	}
}

func TestConfigEffectiveValues(t *testing.T) {
	isolatedConfig(t)
	empty := &Config{}
	if got := empty.EffectiveRepository(); got != defaultRepository {
		t.Errorf("EffectiveRepository vazio = %q", got)
	}
	if got := empty.EffectiveDownloadDir(); got != "." {
		t.Errorf("EffectiveDownloadDir vazio = %q", got)
	}
	cfg := &Config{Repository: "a/fork", DownloadDir: "/tmp/dl"}
	if got := cfg.EffectiveRepository(); got != "a/fork" {
		t.Errorf("EffectiveRepository = %q", got)
	}
	t.Setenv("PANDACORD_REPOSITORY", "b/outro")
	if got := cfg.EffectiveRepository(); got != "b/outro" {
		t.Errorf("a variável de ambiente deveria vencer: %q", got)
	}
	if got := cfg.EffectiveDownloadDir(); got != "/tmp/dl" {
		t.Errorf("EffectiveDownloadDir = %q", got)
	}
}
