package main

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// releaseCacheTTL is how long a fetched release is served without
// contacting GitHub again.
const releaseCacheTTL = 10 * time.Minute

// releaseCacheStale is how long a cached release may be served when
// GitHub cannot be reached.
const releaseCacheStale = 24 * time.Hour

// downloadRateLimit is the maximum number of /api/download requests per
// client IP per minute.
const downloadRateLimit = 60

// rateWindow is the length of one rate limit window.
const rateWindow = time.Minute

// Server is the local Pandacord API server. It mirrors the website API
// (web/src/server.ts) using only the standard library:
//
//	GET  /api/health             {"ok": true}
//	GET  /api/releases/latest    latest release with platform assets
//	GET  /api/download/<platform>  302 redirect to the GitHub asset
//	GET  /api/stats              download/install counters
//	POST /api/client/install     count one install
//	POST /api/client/open        count one open
//	GET  /                       small index page
type Server struct {
	client *GitHubClient
	repo   string

	mu       sync.Mutex
	stats    serverStats
	cache    *Release
	cachedAt time.Time

	rateMu sync.Mutex
	rate   map[string]*rateEntry
}

// serverStats counts what the website counts: downloads per platform,
// installs and opens reported by the client, and when counting started.
type serverStats struct {
	Downloads  map[string]int `json:"downloads"`
	Installs   int            `json:"installs"`
	Opens      int            `json:"opens"`
	Since      time.Time      `json:"since"`
	TotalBytes int64          `json:"total_bytes"`
}

// rateEntry tracks requests from one IP inside the current window.
type rateEntry struct {
	count       int
	windowStart time.Time
}

// NewServer builds a server for repo using client to fetch releases.
func NewServer(client *GitHubClient, repo string) *Server {
	return &Server{
		client: client,
		repo:   repo,
		stats: serverStats{
			Downloads: make(map[string]int),
			Since:     time.Now(),
		},
		rate: make(map[string]*rateEntry),
	}
}

// Run starts listening on addr and blocks until the server stops or
// fails. It installs sensible timeouts so slow clients cannot hold
// connections forever.
func (s *Server) Run(addr string) error {
	httpServer := &http.Server{
		Addr:         addr,
		Handler:      s.Handler(),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
	}
	return httpServer.ListenAndServe()
}

// Handler returns the HTTP handler with all routes registered.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", s.handleHealth)
	mux.HandleFunc("/api/releases/latest", s.handleLatestRelease)
	mux.HandleFunc("/api/releases", s.handleListReleases)
	mux.HandleFunc("/api/download/", s.handleDownload)
	mux.HandleFunc("/api/stats", s.handleStats)
	mux.HandleFunc("/api/client/install", s.handleClientEvent("install"))
	mux.HandleFunc("/api/client/open", s.handleClientEvent("open"))
	mux.HandleFunc("/", s.handleIndex)
	return mux
}

// writeJSON writes v as JSON with the given status code.
func writeJSONResponse(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// writeError writes a JSON error object with the given status code.
func writeError(w http.ResponseWriter, status int, message string) {
	writeJSONResponse(w, status, map[string]string{"error": message})
}

// handleHealth answers liveness checks.
func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "método não permitido")
		return
	}
	writeJSONResponse(w, http.StatusOK, map[string]any{"ok": true})
}

// latestRelease returns the cached latest release when fresh, fetches a
// new one when the cache expired, and falls back to a stale cached copy
// when GitHub is unreachable.
func (s *Server) latestRelease(ctx context.Context) (*Release, error) {
	s.mu.Lock()
	cached := s.cache
	age := time.Since(s.cachedAt)
	s.mu.Unlock()

	if cached != nil && age < releaseCacheTTL {
		return cached, nil
	}

	rel, err := s.client.LatestRelease(ctx, s.repo)
	if err != nil {
		if cached != nil && age < releaseCacheStale {
			return cached, nil
		}
		return nil, err
	}

	s.mu.Lock()
	s.cache = rel
	s.cachedAt = time.Now()
	s.mu.Unlock()
	return rel, nil
}

// releaseInfo is the JSON shape of /api/releases/latest, matching the
// website API.
type releaseInfo struct {
	Repository  string         `json:"repository"`
	Tag         string         `json:"tag"`
	Version     string         `json:"version"`
	Name        string         `json:"name"`
	Notes       string         `json:"notes"`
	PublishedAt time.Time      `json:"publishedAt"`
	URL         string         `json:"url"`
	Assets      []releaseAsset `json:"assets"`
}

// releaseAsset is one downloadable asset in the latest release payload.
type releaseAsset struct {
	Platform string `json:"platform"`
	Label    string `json:"label"`
	Name     string `json:"name"`
	Size     int64  `json:"size"`
	Download string `json:"download"`
}

// handleLatestRelease serves the latest release with its platform assets.
func (s *Server) handleLatestRelease(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "método não permitido")
		return
	}
	rel, err := s.latestRelease(r.Context())
	if err != nil {
		if isAuthError(err) {
			writeError(w, http.StatusBadGateway, "não foi possível ler as releases do GitHub (repositório privado ou sem acesso). Defina GITHUB_TOKEN.")
			return
		}
		writeError(w, http.StatusBadGateway, fmt.Sprintf("não foi possível ler as releases do GitHub: %v", err))
		return
	}
	version, _ := rel.Version()
	assets := make([]releaseAsset, 0, len(rel.Assets))
	for _, asset := range rel.DownloadableAssets() {
		assets = append(assets, releaseAsset{
			Platform: asset.Platform,
			Label:    asset.Label,
			Name:     asset.Name,
			Size:     asset.Size,
			Download: "/api/download/" + asset.Platform,
		})
	}
	writeJSONResponse(w, http.StatusOK, releaseInfo{
		Repository:  s.repo,
		Tag:         rel.TagName,
		Version:     version.String(),
		Name:        rel.Name,
		Notes:       rel.Body,
		PublishedAt: rel.PublishedAt,
		URL:         rel.HTMLURL,
		Assets:      assets,
	})
}

// handleListReleases serves the most recent releases, newest first.
// The ?limit= query parameter caps the result (default 5, max 100).
func (s *Server) handleListReleases(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "método não permitido")
		return
	}
	limit := 5
	if raw := r.URL.Query().Get("limit"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			writeError(w, http.StatusBadRequest, "limit deve ser um número entre 1 e 100")
			return
		}
		limit = n
	}
	releases, err := s.client.ListReleases(r.Context(), s.repo, limit)
	if err != nil {
		if isAuthError(err) {
			writeError(w, http.StatusBadGateway, "não foi possível ler as releases do GitHub (repositório privado ou sem acesso). Defina GITHUB_TOKEN.")
			return
		}
		writeError(w, http.StatusBadGateway, fmt.Sprintf("não foi possível ler as releases do GitHub: %v", err))
		return
	}
	out := make([]releaseInfo, 0, len(releases))
	for _, rel := range releases {
		version, _ := rel.Version()
		assets := make([]releaseAsset, 0, len(rel.Assets))
		for _, asset := range rel.DownloadableAssets() {
			assets = append(assets, releaseAsset{
				Platform: asset.Platform,
				Label:    asset.Label,
				Name:     asset.Name,
				Size:     asset.Size,
				Download: "/api/download/" + asset.Platform,
			})
		}
		out = append(out, releaseInfo{
			Repository:  s.repo,
			Tag:         rel.TagName,
			Version:     version.String(),
			Name:        rel.Name,
			Notes:       rel.Body,
			PublishedAt: rel.PublishedAt,
			URL:         rel.HTMLURL,
			Assets:      assets,
		})
	}
	writeJSONResponse(w, http.StatusOK, out)
}

// handleDownload redirects to the GitHub download URL of the asset for
// the requested platform, counting the download first. It enforces a
// per-IP rate limit of 60 requests per minute, like the website.
func (s *Server) handleDownload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		writeError(w, http.StatusMethodNotAllowed, "método não permitido")
		return
	}
	platform := strings.TrimPrefix(r.URL.Path, "/api/download/")
	platform = strings.Trim(platform, "/")
	if platform == "" || strings.Contains(platform, "/") {
		writeError(w, http.StatusBadRequest, "plataforma inválida")
		return
	}
	if platformByID(platform) == nil {
		writeError(w, http.StatusNotFound, fmt.Sprintf("plataforma desconhecida: %q (use uma de: %s)", platform, strings.Join(KnownPlatformIDs(), ", ")))
		return
	}

	ip := clientIP(r)
	if !s.allowDownload(ip) {
		writeError(w, http.StatusTooManyRequests, "muitas requisições, tente novamente em um minuto.")
		return
	}

	rel, err := s.latestRelease(r.Context())
	if err != nil {
		writeError(w, http.StatusBadGateway, fmt.Sprintf("não foi possível ler as releases do GitHub: %v", err))
		return
	}
	asset := rel.AssetByPlatform(platform)
	if asset == nil {
		writeError(w, http.StatusNotFound, fmt.Sprintf("a %s não tem asset para a plataforma %q", rel.TagName, platform))
		return
	}

	s.mu.Lock()
	s.stats.Downloads[platform]++
	s.stats.TotalBytes += asset.Size
	s.mu.Unlock()

	w.Header().Set("Location", asset.BrowserDownloadURL)
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusFound)
}

// allowDownload implements the fixed-window rate limit. It returns false
// when the IP already used its quota in the current window.
func (s *Server) allowDownload(ip string) bool {
	now := time.Now()
	s.rateMu.Lock()
	defer s.rateMu.Unlock()
	entry, ok := s.rate[ip]
	if !ok || now.Sub(entry.windowStart) >= rateWindow {
		s.rate[ip] = &rateEntry{count: 1, windowStart: now}
		return true
	}
	if entry.count >= downloadRateLimit {
		return false
	}
	entry.count++
	return true
}

// clientIP returns the remote address of a request, preferring
// X-Forwarded-For when the server sits behind a proxy.
func clientIP(r *http.Request) string {
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		if ip, _, found := strings.Cut(forwarded, ","); found {
			return strings.TrimSpace(ip)
		}
		return strings.TrimSpace(forwarded)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// handleStats serves the download and install counters.
func (s *Server) handleStats(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "método não permitido")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	total := 0
	for _, n := range s.stats.Downloads {
		total += n
	}
	byPlatform := make(map[string]int, len(s.stats.Downloads))
	for platform, n := range s.stats.Downloads {
		byPlatform[platform] = n
	}
	writeJSONResponse(w, http.StatusOK, map[string]any{
		"downloads":  total,
		"byPlatform": byPlatform,
		"installs":   s.stats.Installs,
		"opens":      s.stats.Opens,
		"since":      s.stats.Since,
	})
}

// handleClientEvent returns a handler that counts one install or open
// event reported by the Pandacord client, like the website does.
func (s *Server) handleClientEvent(kind string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "método não permitido")
			return
		}
		s.mu.Lock()
		switch kind {
		case "install":
			s.stats.Installs++
		case "open":
			s.stats.Opens++
		}
		s.mu.Unlock()
		writeJSONResponse(w, http.StatusOK, map[string]any{"ok": true})
	}
}

// handleIndex serves a tiny landing page pointing at the API routes.
func (s *Server) handleIndex(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		writeError(w, http.StatusNotFound, "rota não encontrada")
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprintf(w, `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Pandacord — API local</title></head>
<body>
<h1>Pandacord — API local</h1>
<p>Servidor local da CLI <code>pandacord</code> (versão %s) para o repositório %s.</p>
<ul>
  <li><a href="/api/health">/api/health</a> — saúde do servidor</li>
  <li><a href="/api/releases/latest">/api/releases/latest</a> — última release</li>
  <li><a href="/api/releases?limit=5">/api/releases</a> — releases recentes</li>
  <li><a href="/api/stats">/api/stats</a> — estatísticas de download</li>
</ul>
<p>Downloads: /api/download/&lt;plataforma&gt; — plataformas: %s.</p>
</body>
</html>
`, html.EscapeString(Version), html.EscapeString(s.repo), html.EscapeString(strings.Join(KnownPlatformIDs(), ", ")))
}
