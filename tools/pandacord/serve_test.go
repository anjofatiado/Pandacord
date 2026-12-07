package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func newTestServer(t *testing.T) *Server {
	t.Helper()
	api, _ := fixtureServer(t)
	return NewServer(NewGitHubClient(api.URL, ""), "anjofatiado/Pandacord")
}

func TestHealthEndpoint(t *testing.T) {
	server := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, esperado 200", rec.Code)
	}
	var body map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body["ok"] != true {
		t.Errorf("body = %v, esperado {ok: true}", body)
	}

	req = httptest.NewRequest(http.MethodPost, "/api/health", nil)
	rec = httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST /api/health = %d, esperado 405", rec.Code)
	}
}

func TestLatestReleaseEndpoint(t *testing.T) {
	server := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/releases/latest", nil)
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	firstBody := rec.Body.String()
	var info releaseInfo
	if err := json.Unmarshal([]byte(firstBody), &info); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if info.Tag != "v0.1.0" || info.Version != "0.1.0" {
		t.Errorf("tag/version = %q/%q", info.Tag, info.Version)
	}
	if info.Repository != "anjofatiado/Pandacord" {
		t.Errorf("repository = %q", info.Repository)
	}
	if len(info.Assets) != 3 {
		t.Fatalf("assets = %d, esperado 3 (só os baixáveis)", len(info.Assets))
	}
	for _, asset := range info.Assets {
		if asset.Platform == "" || asset.Label == "" {
			t.Errorf("asset sem plataforma/label: %+v", asset)
		}
		if !strings.HasPrefix(asset.Download, "/api/download/") {
			t.Errorf("download = %q, esperado prefixo /api/download/", asset.Download)
		}
	}

	req = httptest.NewRequest(http.MethodGet, "/api/releases/latest", nil)
	rec2 := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec2, req)
	if rec2.Code != http.StatusOK || rec2.Body.String() != firstBody {
		t.Error("segunda chamada deveria devolver o mesmo JSON (cache)")
	}
}

func TestListReleasesEndpoint(t *testing.T) {
	server := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/releases?limit=1", nil)
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	var list []releaseInfo
	if err := json.NewDecoder(rec.Body).Decode(&list); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(list) != 1 || list[0].Tag != "v0.1.0" {
		t.Errorf("list = %+v", list)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/releases?limit=0", nil)
	rec = httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("limit=0 = %d, esperado 400", rec.Code)
	}
	req = httptest.NewRequest(http.MethodGet, "/api/releases?limit=abc", nil)
	rec = httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("limit=abc = %d, esperado 400", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/releases", nil)
	rec = httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("/api/releases sem limit = %d", rec.Code)
	}
	var all []releaseInfo
	if err := json.NewDecoder(rec.Body).Decode(&all); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(all) != 1 {
		t.Errorf("len = %d, esperado 1", len(all))
	}
}

func TestDownloadEndpoint(t *testing.T) {
	server := newTestServer(t)
	handler := server.Handler()

	req := httptest.NewRequest(http.MethodGet, "/api/download/windows", nil)
	req.RemoteAddr = "127.0.0.1:1234"
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusFound {
		t.Fatalf("status = %d, esperado 302: %s", rec.Code, rec.Body.String())
	}
	location := rec.Header().Get("Location")
	if !strings.Contains(location, "PandacordInstaller.exe") {
		t.Errorf("Location = %q, esperado link do instalador", location)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/download/amiga", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Errorf("plataforma desconhecida = %d, esperado 404", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/download/", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Errorf("/api/download/ vazio = %d, esperado 400", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/download/asar", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Errorf("asar sem asset = %d, esperado 404", rec.Code)
	}
}

func TestDownloadRateLimit(t *testing.T) {
	server := newTestServer(t)
	handler := server.Handler()
	ip := "10.0.0.99:5555"
	limited := false
	for i := 0; i < downloadRateLimit+5; i++ {
		req := httptest.NewRequest(http.MethodGet, "/api/download/windows", nil)
		req.RemoteAddr = ip
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code == http.StatusTooManyRequests {
			limited = true
			break
		}
	}
	if !limited {
		t.Errorf("esperava 429 após %d requisições do mesmo IP", downloadRateLimit)
	}
}

func TestStatsEndpoint(t *testing.T) {
	server := newTestServer(t)
	handler := server.Handler()

	req := httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var stats map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&stats); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if stats["downloads"] != float64(0) {
		t.Errorf("downloads inicial = %v, esperado 0", stats["downloads"])
	}

	req = httptest.NewRequest(http.MethodGet, "/api/download/android", nil)
	req.RemoteAddr = "127.0.0.1:1"
	handler.ServeHTTP(httptest.NewRecorder(), req)

	req = httptest.NewRequest(http.MethodPost, "/api/client/install", nil)
	handler.ServeHTTP(httptest.NewRecorder(), req)

	req = httptest.NewRequest(http.MethodPost, "/api/client/open", nil)
	handler.ServeHTTP(httptest.NewRecorder(), req)

	req = httptest.NewRequest(http.MethodGet, "/api/stats", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if err := json.NewDecoder(rec.Body).Decode(&stats); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if stats["downloads"] != float64(1) {
		t.Errorf("downloads = %v, esperado 1", stats["downloads"])
	}
	if stats["installs"] != float64(1) {
		t.Errorf("installs = %v, esperado 1", stats["installs"])
	}
	if stats["opens"] != float64(1) {
		t.Errorf("opens = %v, esperado 1", stats["opens"])
	}
	byPlatform, ok := stats["byPlatform"].(map[string]any)
	if !ok || byPlatform["android"] != float64(1) {
		t.Errorf("byPlatform = %v, esperado android: 1", stats["byPlatform"])
	}

	req = httptest.NewRequest(http.MethodGet, "/api/client/install", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("GET /api/client/install = %d, esperado 405", rec.Code)
	}
}

func TestIndexEndpoint(t *testing.T) {
	server := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	body := rec.Body.String()
	if !strings.Contains(body, "Pandacord") || !strings.Contains(body, "/api/health") {
		t.Errorf("página inicial deveria mencionar o Pandacord e a API: %q", body)
	}

	req = httptest.NewRequest(http.MethodGet, "/rota-inexistente", nil)
	rec = httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Errorf("rota inexistente = %d, esperado 404", rec.Code)
	}
}

func TestServerStaleCache(t *testing.T) {
	api, _ := fixtureServer(t)
	client := NewGitHubClient(api.URL, "")
	server := NewServer(client, "anjofatiado/Pandacord")

	if _, err := server.latestRelease(context.Background()); err != nil {
		t.Fatalf("primeira busca: %v", err)
	}
	client.BaseURL = "http://127.0.0.1:1"
	server.mu.Lock()
	server.cachedAt = time.Now().Add(-11 * time.Minute)
	server.mu.Unlock()

	rel, err := server.latestRelease(context.Background())
	if err != nil {
		t.Fatalf("com GitHub fora do ar, o cache deveria responder: %v", err)
	}
	if rel.TagName != "v0.1.0" {
		t.Errorf("tag do cache = %q", rel.TagName)
	}
}

func TestClientIP(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "203.0.113.7:1234"
	if got := clientIP(req); got != "203.0.113.7" {
		t.Errorf("clientIP = %q", got)
	}
	req.Header.Set("X-Forwarded-For", "198.51.100.9, 203.0.113.7")
	if got := clientIP(req); got != "198.51.100.9" {
		t.Errorf("clientIP com proxy = %q", got)
	}
}

func TestServerRunInvalidAddr(t *testing.T) {
	server := newTestServer(t)
	errCh := make(chan error, 1)
	go func() {
		errCh <- server.Run("256.256.256.256:1")
	}()
	select {
	case err := <-errCh:
		if err == nil {
			t.Error("Run com endereço inválido deveria falhar")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Run não retornou com endereço inválido")
	}
}

func TestDownloadEndpointHEAD(t *testing.T) {
	server := newTestServer(t)
	req := httptest.NewRequest(http.MethodHead, "/api/download/windows", nil)
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusFound {
		t.Errorf("HEAD /api/download/windows = %d, esperado 302", rec.Code)
	}
	if loc := rec.Header().Get("Location"); !strings.Contains(loc, "PandacordInstaller.exe") {
		t.Errorf("Location = %q", loc)
	}
}

func TestServeEndToEnd(t *testing.T) {
	server := newTestServer(t)
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skipf("sem rede local para o teste: %v", err)
	}
	httpServer := &http.Server{Handler: server.Handler()}
	go func() {
		_ = httpServer.Serve(listener)
	}()
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = httpServer.Shutdown(ctx)
	}()

	url := fmt.Sprintf("http://%s/api/health", listener.Addr().String())
	resp, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(body), `"ok":true`) {
		t.Errorf("GET /api/health = %d %q", resp.StatusCode, string(body))
	}
}
