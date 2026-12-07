package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

// a higher rate limit. The token value is never logged or printed.
type GitHubClient struct {
	BaseURL string
	Token string
	HTTP *http.Client
	UserAgent string
}

func NewGitHubClient(baseURL, token string) *GitHubClient {
	if strings.TrimSpace(baseURL) == "" {
		baseURL = defaultGitHubAPI
	}
	return &GitHubClient{
		BaseURL:   strings.TrimSuffix(baseURL, "/"),
		Token:     token,
		UserAgent: userAgent,
		HTTP:      &http.Client{Timeout: requestTimeout},
	}
}

func (c *GitHubClient) httpClient() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: requestTimeout}
}

type Asset struct {
	Name string `json:"name"`
	Size int64 `json:"size"`
	BrowserDownloadURL string `json:"browser_download_url"`
	APIURL string `json:"url"`
	Platform string `json:"-"`
	Label string `json:"-"`
}

type Release struct {
	TagName string `json:"tag_name"`
	Name string `json:"name"`
	Body string `json:"body"`
	Draft bool `json:"draft"`
	Prerelease bool `json:"prerelease"`
	PublishedAt time.Time `json:"published_at"`
	HTMLURL string `json:"html_url"`
	Assets []Asset `json:"assets"`
}

func (r *Release) Version() (SemVer, error) {
	return ParseTagVersion(r.TagName)
}

func (r *Release) AssetByName(name string) *Asset {
	for i := range r.Assets {
		if r.Assets[i].Name == name {
			return &r.Assets[i]
		}
	}
	return nil
}

func (r *Release) AssetByPlatform(platform string) *Asset {
	for i := range r.Assets {
		if r.Assets[i].Platform == platform {
			return &r.Assets[i]
		}
	}
	return nil
}

func (r *Release) ChecksumAsset() *Asset {
	for i := range r.Assets {
		if isChecksumFile(r.Assets[i].Name) {
			return &r.Assets[i]
		}
	}
	return nil
}

func (r *Release) DownloadableAssets() []Asset {
	out := make([]Asset, 0, len(r.Assets))
	for _, asset := range r.Assets {
		if asset.Platform == "" {
			continue
		}
		out = append(out, asset)
	}
	return out
}

// to the user (it never contains credentials).
type GitHubError struct {
	Status  int
	Message string
}

func (e *GitHubError) Error() string {
	if e.Message != "" {
		return fmt.Sprintf("GitHub respondeu %d: %s", e.Status, e.Message)
	}
	return fmt.Sprintf("GitHub respondeu %d", e.Status)
}

func isAuthError(err error) bool {
	var ghErr *GitHubError
	if !errors.As(err, &ghErr) {
		return false
	}
	return ghErr.Status == http.StatusUnauthorized ||
		ghErr.Status == http.StatusForbidden ||
		ghErr.Status == http.StatusNotFound
}

func apiErrorMessage(body []byte) string {
	var payload struct {
		Message string `json:"message"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return ""
	}
	return strings.TrimSpace(payload.Message)
}

func (c *GitHubClient) get(ctx context.Context, path string, query url.Values) ([]byte, error) {
	endpoint := c.BaseURL + path
	if len(query) > 0 {
		endpoint += "?" + query.Encode()
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("criar requisição: %w", err)
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", c.UserAgent)
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return nil, fmt.Errorf("falar com o GitHub: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, fmt.Errorf("ler resposta do GitHub: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		msg := apiErrorMessage(body)
		if msg == "" {
			msg = strings.TrimSpace(http.StatusText(resp.StatusCode))
		}
		return nil, &GitHubError{Status: resp.StatusCode, Message: msg}
	}
	return body, nil
}

func decodeRelease(body []byte) (*Release, error) {
	var rel Release
	if err := json.Unmarshal(body, &rel); err != nil {
		return nil, fmt.Errorf("decodificar release: %w", err)
	}
	classifyReleaseAssets(&rel)
	return &rel, nil
}

func classifyReleaseAssets(rel *Release) {
	for i := range rel.Assets {
		platform, label, ok := ClassifyAsset(rel.Assets[i].Name)
		if ok {
			rel.Assets[i].Platform = platform
			rel.Assets[i].Label = label
		}
	}
}

// Tags de releases do app desktop, como "v0.1.1". Releases mobile usam tags
// "mobile-vX.Y.Z" e não trazem os assets do desktop (instaladores, asar).
var desktopReleaseTagRe = regexp.MustCompile(`^v\d+\.\d+\.\d+$`)

func isDesktopRelease(rel *Release) bool {
	return rel != nil && !rel.Draft && !rel.Prerelease && desktopReleaseTagRe.MatchString(rel.TagName)
}

func (c *GitHubClient) LatestRelease(ctx context.Context, repo string) (*Release, error) {
	// /releases/latest devolve a release mais recente por data de criação,
	// o que inclui as releases mobile (mobile-vX.Y.Z). Elas não têm os
	// assets do desktop, então a lista é filtrada pela tag vX.Y.Z.
	releases, err := c.ListReleases(ctx, repo, 30)
	if err != nil {
		return nil, err
	}
	for _, rel := range releases {
		if isDesktopRelease(rel) {
			return rel, nil
		}
	}
	return nil, fmt.Errorf("nenhuma release estável do desktop encontrada em %s", repo)
}

func (c *GitHubClient) ReleaseByTag(ctx context.Context, repo, tag string) (*Release, error) {
	body, err := c.get(ctx, "/repos/"+repo+"/releases/tags/"+url.PathEscape(tag), nil)
	if err != nil {
		return nil, err
	}
	return decodeRelease(body)
}

func (c *GitHubClient) ListReleases(ctx context.Context, repo string, perPage int) ([]*Release, error) {
	if perPage <= 0 {
		return c.listAllReleases(ctx, repo)
	}
	query := url.Values{}
	query.Set("per_page", fmt.Sprint(perPage))
	body, err := c.get(ctx, "/repos/"+repo+"/releases", query)
	if err != nil {
		return nil, err
	}
	var releases []*Release
	if err := json.Unmarshal(body, &releases); err != nil {
		return nil, fmt.Errorf("decodificar releases: %w", err)
	}
	for _, rel := range releases {
		classifyReleaseAssets(rel)
	}
	return releases, nil
}

func (c *GitHubClient) listAllReleases(ctx context.Context, repo string) ([]*Release, error) {
	var all []*Release
	for page := 1; page <= 10; page++ {
		query := url.Values{}
		query.Set("per_page", "100")
		query.Set("page", fmt.Sprint(page))
		body, err := c.get(ctx, "/repos/"+repo+"/releases", query)
		if err != nil {
			return nil, err
		}
		var releases []*Release
		if err := json.Unmarshal(body, &releases); err != nil {
			return nil, fmt.Errorf("decodificar releases: %w", err)
		}
		if len(releases) == 0 {
			break
		}
		for _, rel := range releases {
			classifyReleaseAssets(rel)
		}
		all = append(all, releases...)
		if len(releases) < 100 {
			break
		}
	}
	return all, nil
}

func ParseSHA256SUMS(content string) map[string]string {
	out := make(map[string]string)
	for _, line := range strings.Split(content, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		sum := strings.ToLower(fields[0])
		name := strings.TrimPrefix(fields[1], "*")
		name = strings.TrimPrefix(name, "./")
		if len(sum) == 64 {
			out[name] = sum
		}
	}
	return out
}

func (c *GitHubClient) FetchChecksumMap(ctx context.Context, rel *Release) (map[string]string, error) {
	asset := rel.ChecksumAsset()
	if asset == nil {
		return nil, nil
	}
	body, err := c.DownloadBytes(ctx, asset.BrowserDownloadURL)
	if err != nil {
		return nil, fmt.Errorf("baixar SHA256SUMS.txt: %w", err)
	}
	return ParseSHA256SUMS(string(body)), nil
}

func (c *GitHubClient) DownloadBytes(ctx context.Context, rawURL string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("criar requisição: %w", err)
	}
	req.Header.Set("User-Agent", c.UserAgent)
	resp, err := c.httpClient().Do(req)
	if err != nil {
		return nil, fmt.Errorf("baixar %s: %w", rawURL, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("baixar %s: servidor respondeu %s", rawURL, resp.Status)
	}
	return io.ReadAll(io.LimitReader(resp.Body, 512<<20))
}

func (c *GitHubClient) CheckConnectivity(ctx context.Context) error {
	_, err := c.get(ctx, "/", nil)
	return err
}
