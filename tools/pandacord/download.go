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

// ResolveAsset finds the asset a user asked for in a release. The query
// may be:
//
//   - an exact asset file name ("PandacordInstaller.exe");
//   - a platform identifier ("windows", "android", "asar", ...);
//   - a case-insensitive substring of the file name
//     ("installer", "manager");
//
// Exact names win over platforms, and platforms win over substrings.
// When several assets match a substring, the first one in release order
// is returned and the ambiguity is reported in the error message of the
// caller through ListMatches.
func ResolveAsset(rel *Release, query string) (*Asset, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, fmt.Errorf("nenhum asset informado")
	}

	// 1. Exact file name (case-insensitive).
	for i := range rel.Assets {
		if strings.EqualFold(rel.Assets[i].Name, query) {
			return &rel.Assets[i], nil
		}
	}

	// 2. Platform identifier.
	if platform := platformByID(strings.ToLower(query)); platform != nil {
		if asset := rel.AssetByPlatform(platform.ID); asset != nil {
			return asset, nil
		}
		return nil, fmt.Errorf("a %s não tem asset para a plataforma %q", rel.TagName, platform.ID)
	}

	// 3. Substring of the file name.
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

// ListMatches returns every asset whose file name contains query
// (case-insensitive), in release order.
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

// DownloadAsset downloads one release asset into outDir, showing a
// progress bar on progressOut. When verify is true and the release
// publishes a SHA256SUMS.txt, the downloaded file is checked against it
// and deleted when the checksum does not match. The file is first written
// to a temporary file and renamed only when the download (and the check,
// when enabled) succeeds, so a failed download never leaves a partial
// file behind. It returns the final path of the downloaded file.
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

// downloadToFile streams one asset to path, showing progress on
// progressOut when it is not nil.
func downloadToFile(ctx context.Context, client *GitHubClient, asset *Asset, path string, progressOut io.Writer) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, asset.BrowserDownloadURL, nil)
	if err != nil {
		return fmt.Errorf("criar requisição: %w", err)
	}
	req.Header.Set("User-Agent", client.UserAgent)
	if client.Token != "" {
		// Download links are public, but sending the token also works
		// for assets of private repositories.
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
	return nil
}

// verifyDownload checks the file at path against the release checksum
// map. When the release has no SHA256SUMS.txt the check is skipped
// silently; when the asset is not listed in it, the check is skipped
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

// SHA256File returns the lowercase hex SHA256 of the file at path.
func SHA256File(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	return SHA256Reader(file)
}

// SHA256Reader returns the lowercase hex SHA256 of everything read from r.
func SHA256Reader(r io.Reader) (string, error) {
	hash := sha256.New()
	if _, err := io.Copy(hash, r); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

// SHA256Bytes returns the lowercase hex SHA256 of data.
func SHA256Bytes(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
