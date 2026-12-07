package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Config holds the persistent user preferences of the pandacord CLI.
// It is stored as JSON in ~/.config/pandacord/config.json (or in the
// file named by PANDACORD_CONFIG).
//
// The config deliberately never stores credentials: GITHUB_TOKEN stays
// an environment variable so it never ends up in a plain text file.
type Config struct {
	// Repository overrides the default GitHub repository, for example
	// when pointing the tool at a fork.
	Repository string `json:"repository,omitempty"`
	// DownloadDir is the default directory for `pandacord download`
	// when --out is not given.
	DownloadDir string `json:"download_dir,omitempty"`
	// DefaultPlatform is the platform `pandacord download` uses when
	// no asset argument is given.
	DefaultPlatform string `json:"default_platform,omitempty"`
}

// configFileCandidates returns the paths tried for the config file, in
// order. PANDACORD_CONFIG wins over the default location.
func configFileCandidates() []string {
	if envPath := strings.TrimSpace(os.Getenv("PANDACORD_CONFIG")); envPath != "" {
		return []string{envPath}
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return nil
	}
	return []string{filepath.Join(home, ".config", "pandacord", "config.json")}
}

// ConfigPath returns the path of the config file that would be used, or
// "" when no location can be determined.
func ConfigPath() string {
	candidates := configFileCandidates()
	if len(candidates) == 0 {
		return ""
	}
	return candidates[0]
}

// LoadConfig reads the config file. A missing file is not an error: it
// yields an empty Config. A malformed file is an error.
func LoadConfig() (*Config, error) {
	path := ConfigPath()
	if path == "" {
		return &Config{}, nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return &Config{}, nil
		}
		return nil, fmt.Errorf("ler configuração %s: %w", path, err)
	}
	if len(strings.TrimSpace(string(data))) == 0 {
		return &Config{}, nil
	}
	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return nil, fmt.Errorf("configuração %s inválida: %w", path, err)
	}
	return &cfg, nil
}

// Save writes the config to disk, creating the parent directory when
// needed. The file is created with 0600 permissions because it may one
// day hold sensitive preferences.
func (c *Config) Save() error {
	path := ConfigPath()
	if path == "" {
		return fmt.Errorf("não foi possível determinar onde salvar a configuração")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return fmt.Errorf("criar diretório de configuração: %w", err)
	}
	data, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return fmt.Errorf("serializar configuração: %w", err)
	}
	data = append(data, '\n')
	if err := os.WriteFile(path, data, 0o600); err != nil {
		return fmt.Errorf("salvar configuração %s: %w", path, err)
	}
	return nil
}

// EffectiveRepository returns the repository to use: the environment
// variable wins, then the config file, then the built-in default.
func (c *Config) EffectiveRepository() string {
	if repo := strings.TrimSpace(os.Getenv("PANDACORD_REPOSITORY")); repo != "" {
		return repo
	}
	if strings.TrimSpace(c.Repository) != "" {
		return c.Repository
	}
	return defaultRepository
}

// EffectiveDownloadDir returns the default download directory: the
// config value wins, otherwise the current directory.
func (c *Config) EffectiveDownloadDir() string {
	if strings.TrimSpace(c.DownloadDir) != "" {
		return c.DownloadDir
	}
	return "."
}

// Set assigns one known key. It returns false when the key is unknown.
func (c *Config) Set(key, value string) bool {
	switch strings.ToLower(strings.TrimSpace(key)) {
	case "repository":
		c.Repository = strings.TrimSpace(value)
	case "download_dir", "downloaddir":
		c.DownloadDir = strings.TrimSpace(value)
	case "default_platform", "defaultplatform":
		if value != "" && platformByID(strings.ToLower(value)) == nil {
			return false
		}
		c.DefaultPlatform = strings.ToLower(strings.TrimSpace(value))
	default:
		return false
	}
	return true
}

// Get returns the value of one known key, and false when unknown.
func (c *Config) Get(key string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(key)) {
	case "repository":
		return c.Repository, true
	case "download_dir", "downloaddir":
		return c.DownloadDir, true
	case "default_platform", "defaultplatform":
		return c.DefaultPlatform, true
	default:
		return "", false
	}
}

// configKeys lists the keys accepted by `pandacord config set/get`.
func configKeys() []string {
	return []string{"repository", "download_dir", "default_platform"}
}
