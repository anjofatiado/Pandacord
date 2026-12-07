package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// GitHubClient is a small, dependency-free client for the public GitHub
// REST API. It only reads public data; when GITHUB_TOKEN is configured it
// sends it as a bearer token, which also unlocks private repositories and
// a higher rate limit. The token value is never logged or printed.
type GitHubClient struct {
	// BaseURL is the API root, usually https://api.github.com. Tests
	// point it at a local httptest server.
	BaseURL string
	// Token is an optional personal access token. Empty means anonymous.
	Token string
	// HTTP is the transport used for requests. When nil, a default
	// client with a 15s timeout is used.
	HTTP *http.Client
	// UserAgent is sent on every request.
	UserAgent string
}

// NewGitHubClient builds a client for baseURL with the given token. An
// empty baseURL falls back to the public api.github.com.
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

// httpClient returns the configured transport or a safe default.
func (c *GitHubClient) httpClient() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return &http.Client{Timeout: requestTimeout}
}

// Asset is one file attached to a GitHub release.
type Asset struct {
	// Name is the file name as published, for example
	// "PandacordInstaller.exe".
	Name string `json:"name"`
	// Size is the file size in bytes.
	Size int64 `json:"size"`
	// BrowserDownloadURL is the public download link.
	BrowserDownloadURL string `json:"browser_download_url"`
	// APIURL is the API endpoint used to download the asset with
	// authentication (unused for public downloads).
	APIURL string `json:"url"`
	// Platform is the Pandacord platform identifier (windows, android,
	// ...) or "" when the file is not a known asset.
	Platform string `json:"-"`
	// Label is the human readable platform description.
	Label string `json:"-"`
}

// Release is one GitHub release of the Pandacord repository.
type Release struct {
	// TagName is the git tag, for example "v0.1.0".
	TagName string `json:"tag_name"`
	// Name is the release title.
	Name string `json:"name"`
	// Body is the release notes in Markdown.
	Body string `json:"body"`
	// Draft reports whether the release is a draft.
	Draft bool `json:"draft"`
	// Prerelease reports whether the release is marked as pre-release.
	Prerelease bool `json:"prerelease"`
	// PublishedAt is when the release was published.
	PublishedAt time.Time `json:"published_at"`
	// HTMLURL is the release page on github.com.
	HTMLURL string `json:"html_url"`
	// Assets are the files attached to the release.
	Assets []Asset `json:"assets"`
}

// Version parses the release tag into a SemVer, ignoring any prefix such
// as "mobile-v". It returns an error when the tag has no version in it.
func (r *Release) Version() (SemVer, error) {
	return ParseTagVersion(r.TagName)
}

// AssetByName returns the asset with the exact file name, or nil.
func (r *Release) AssetByName(name string) *Asset {
	for i := range r.Assets {
		if r.Assets[i].Name == name {
			return &r.Assets[i]
		}
	}
	return nil
}

// AssetByPlatform returns the first asset for the given platform, or nil.
func (r *Release) AssetByPlatform(platform string) *Asset {
	for i := range r.Assets {
		if r.Assets[i].Platform == platform {
			return &r.Assets[i]
		}
	}
	return nil
}

// ChecksumAsset returns the SHA256SUMS.txt asset when the release has
// one, or nil.
func (r *Release) ChecksumAsset() *Asset {
	for i := range r.Assets {
		if isChecksumFile(r.Assets[i].Name) {
			return &r.Assets[i]
		}
	}
	return nil
}

// DownloadableAssets returns only the assets that map to a known
// Pandacord platform, skipping checksum files, signatures and anything
// else the website does not offer as a download.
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

// GitHubError is an error returned by the GitHub API. Status is the HTTP
// status code and Body is a short excerpt of the response, safe to show
// to the user (it never contains credentials).
type GitHubError struct {
	Status  int
	Message string
}

// Error implements the error interface.
func (e *GitHubError) Error() string {
	if e.Message != "" {
		return fmt.Sprintf("GitHub respondeu %d: %s", e.Status, e.Message)
	}
	return fmt.Sprintf("GitHub respondeu %d", e.Status)
}

// isAuthError reports whether err is a GitHubError caused by missing or
// insufficient authentication (401, 403 or 404 on a private repository).
func isAuthError(err error) bool {
	var ghErr *GitHubError
	if !errors.As(err, &ghErr) {
		return false
	}
	return ghErr.Status == http.StatusUnauthorized ||
		ghErr.Status == http.StatusForbidden ||
		ghErr.Status == http.StatusNotFound
}

// apiErrorMessage extracts a human readable message from a GitHub error
// payload such as {"message": "Not Found"}. It returns "" when the
// payload has no message field.
func apiErrorMessage(body []byte) string {
	var payload struct {
		Message string `json:"message"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return ""
	}
	return strings.TrimSpace(payload.Message)
}

// get performs an authenticated GET request against the API and returns
// the response body. The caller must close nothing: get reads the whole
// body before returning. Non-2xx responses become *GitHubError.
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

// decodeRelease parses one release payload and classifies its assets.
func decodeRelease(body []byte) (*Release, error) {
	var rel Release
	if err := json.Unmarshal(body, &rel); err != nil {
		return nil, fmt.Errorf("decodificar release: %w", err)
	}
	classifyReleaseAssets(&rel)
	return &rel, nil
}

// classifyReleaseAssets fills Platform and Label for every asset of a
// release, using the same rules as the website.
func classifyReleaseAssets(rel *Release) {
	for i := range rel.Assets {
		platform, label, ok := ClassifyAsset(rel.Assets[i].Name)
		if ok {
			rel.Assets[i].Platform = platform
			rel.Assets[i].Label = label
		}
	}
}

// LatestRelease returns the latest (non-draft) release of repo, which
// must look like "owner/name".
func (c *GitHubClient) LatestRelease(ctx context.Context, repo string) (*Release, error) {
	body, err := c.get(ctx, "/repos/"+repo+"/releases/latest", nil)
	if err != nil {
		return nil, err
	}
	return decodeRelease(body)
}

// ReleaseByTag returns the release with the given tag.
func (c *GitHubClient) ReleaseByTag(ctx context.Context, repo, tag string) (*Release, error) {
	body, err := c.get(ctx, "/repos/"+repo+"/releases/tags/"+url.PathEscape(tag), nil)
	if err != nil {
		return nil, err
	}
	return decodeRelease(body)
}

// ListReleases returns the most recent releases of repo, newest first.
// When perPage is 0 all releases are fetched page by page (up to 10 pages
// as a safety limit); otherwise a single page of at most perPage items is
// returned.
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

// listAllReleases fetches every release page until an empty page or the
// safety limit of 10 pages is reached.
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

// ParseSHA256SUMS parses the content of a SHA256SUMS.txt file into a map
// from file name to lowercase hex checksum. Lines look like:
//
//	<hex>  <filename>
//	<hex> *<filename>
//
// Blank lines and lines starting with "#" are ignored.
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
		// Some tools emit paths like "./file"; strip a leading "./".
		name = strings.TrimPrefix(name, "./")
		if len(sum) == 64 {
			out[name] = sum
		}
	}
	return out
}

// FetchChecksumMap downloads the SHA256SUMS.txt asset of a release and
// parses it. It returns nil, nil when the release has no checksum asset.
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

// DownloadBytes fetches a URL (usually a browser_download_url) and
// returns its body, following redirects. It does not send the GitHub
// token: download links are public.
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

// CheckConnectivity performs a cheap request against the GitHub API root
// and returns nil when the API answers. It is used by `doctor` and by
// the local server health reporting.
func (c *GitHubClient) CheckConnectivity(ctx context.Context) error {
	_, err := c.get(ctx, "/", nil)
	return err
}
