package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

func ResolveAsset(rel *Release, query string) (*Asset, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, fmt.Errorf("nenhum asset informado")
	}

	for i := range rel.Assets {
		if strings.EqualFold(rel.Assets[i].Name, query) {
			return &rel.Assets[i], nil
		}
	}

	if platform := platformByID(strings.ToLower(query)); platform != nil {
		if asset := rel.AssetByPlatform(platform.ID); asset != nil {
			return asset, nil
		}
		return nil, fmt.Errorf("a %s não tem asset para a plataforma %q", rel.TagName, platform.ID)
	}

	matches := ListMatches(rel, query)
	switch len(matches) {
	case 0:
		return nil, fmt.Errorf("nenhum asset de %q na %s", query, rel.TagName)
	case 1:
		return matches[0], nil
	default:
		names := make([]string, 0, len(matches))
		for _, match := range matches {
			names = append(names, match.Name)
		}
		return nil, fmt.Errorf("%q é ambíguo, seja mais específico: %s", query, strings.Join(names, ", "))
	}
}

func ListMatches(rel *Release, query string) []*Asset {
	query = strings.ToLower(query)
	var out []*Asset
	for i := range rel.Assets {
		if strings.Contains(strings.ToLower(rel.Assets[i].Name), query) {
			out = append(out, &rel.Assets[i])
		}
	}
	return out
}

// when enabled) succeeds, so a failed download never leaves a partial
func DownloadAsset(ctx context.Context, client *GitHubClient, rel *Release, asset *Asset, outDir string, verify bool, progressOut io.Writer) (string, error) {
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return "", fmt.Errorf("criar diretório %s: %w", outDir, err)
	}
	dest := filepath.Join(outDir, asset.Name)
	tmp := dest + ".part"

	if err := downloadToFile(ctx, client, asset, tmp, progressOut); err != nil {
		_ = os.Remove(tmp)
		return "", err
	}

	if verify {
		if err := verifyDownload(ctx, client, rel, asset, tmp); err != nil {
			_ = os.Remove(tmp)
			return "", err
		}
	}

	if err := os.Rename(tmp, dest); err != nil {
		_ = os.Remove(tmp)
		return "", fmt.Errorf("mover arquivo para %s: %w", dest, err)
	}
	return dest, nil
}

func downloadToFile(ctx context.Context, client *GitHubClient, asset *Asset, path string, progressOut io.Writer) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, asset.BrowserDownloadURL, nil)
	if err != nil {
		return fmt.Errorf("criar requisição: %w", err)
	}
	req.Header.Set("User-Agent", client.UserAgent)
	if client.Token != "" {
		req.Header.Set("Authorization", "Bearer "+client.Token)
	}

	resp, err := client.httpClient().Do(req)
	if err != nil {
		return fmt.Errorf("baixar %s: %w", asset.Name, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("baixar %s: servidor respondeu %s", asset.Name, resp.Status)
	}

	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("criar arquivo %s: %w", path, err)
	}
	defer file.Close()

	total := resp.ContentLength
	if total <= 0 {
		total = asset.Size
	}

	var writer io.Writer = file
	var bar *ProgressBar
	if progressOut != nil {
		bar = NewProgressBar(progressOut, total)
		writer = io.MultiWriter(file, bar)
	}
	if _, err := io.Copy(writer, resp.Body); err != nil {
		return fmt.Errorf("salvar %s: %w", asset.Name, err)
	}
	if bar != nil {
		bar.Finish()
	}
	if total > 0 {
		if info, err := file.Stat(); err != nil {
			return fmt.Errorf("verificar %s: %w", asset.Name, err)
		} else if info.Size() != total {
			return fmt.Errorf("baixar %s: download incompleto (esperado %d bytes, recebido %d)", asset.Name, total, info.Size())
		}
	}
	return nil
}

// with a warning on stderr.
func verifyDownload(ctx context.Context, client *GitHubClient, rel *Release, asset *Asset, path string) error {
	sums, err := client.FetchChecksumMap(ctx, rel)
	if err != nil {
		return fmt.Errorf("obter checksums: %w", err)
	}
	if len(sums) == 0 {
		fmt.Fprintln(os.Stderr, "aviso: a release não publica SHA256SUMS.txt; verificação pulada.")
		return nil
	}
	want, ok := sums[asset.Name]
	if !ok {
		fmt.Fprintf(os.Stderr, "aviso: %s não está no SHA256SUMS.txt; verificação pulada.\n", asset.Name)
		return nil
	}
	got, err := SHA256File(path)
	if err != nil {
		return fmt.Errorf("calcular SHA256: %w", err)
	}
	if !strings.EqualFold(got, want) {
		return fmt.Errorf("SHA256 não confere para %s: esperado %s, obtido %s", asset.Name, want, got)
	}
	fmt.Fprintf(os.Stderr, "SHA256 OK: %s\n", asset.Name)
	return nil
}

func SHA256File(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	return SHA256Reader(file)
}

func SHA256Reader(r io.Reader) (string, error) {
	hash := sha256.New()
	if _, err := io.Copy(hash, r); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func SHA256Bytes(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
