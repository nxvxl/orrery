package webui

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func testAssets() fstest.MapFS {
	return fstest.MapFS{
		"index.html":                 {Data: []byte("<html>shell</html>")},
		"manifest.webmanifest":       {Data: []byte(`{"name":"Orrery"}`)},
		"assets/index-abc123.js":     {Data: []byte("console.log('ok')")},
		"sw.js":                      {Data: []byte("self.addEventListener('install', () => {})")},
		"icons/icon-192.png":         {Data: []byte("png")},
		"assets/nested/index-def.js": {Data: []byte("nested")},
	}
}

func TestServesIndexAndSPARoutes(t *testing.T) {
	h := NewHandler(testAssets())

	for _, path := range []string{"/", "/transactions", "/spaces/123/assets"} {
		t.Run(path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, path, nil)
			h.ServeHTTP(rec, req)

			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200", rec.Code)
			}
			if body := rec.Body.String(); body != "<html>shell</html>" {
				t.Errorf("body = %q, want index shell", body)
			}
			if got := rec.Header().Get("Cache-Control"); got != "no-cache" {
				t.Errorf("Cache-Control = %q, want no-cache", got)
			}
			if got := rec.Header().Get("Content-Type"); !strings.HasPrefix(got, "text/html") {
				t.Errorf("Content-Type = %q, want text/html", got)
			}
		})
	}
}

func TestServesHashedAssetsImmutable(t *testing.T) {
	h := NewHandler(testAssets())

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/assets/index-abc123.js", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if body := rec.Body.String(); body != "console.log('ok')" {
		t.Errorf("body = %q", body)
	}
	if got := rec.Header().Get("Cache-Control"); got != "public, max-age=31536000, immutable" {
		t.Errorf("Cache-Control = %q, want immutable", got)
	}
	if got := rec.Header().Get("Content-Type"); !strings.Contains(got, "javascript") {
		t.Errorf("Content-Type = %q, want javascript", got)
	}
}

func TestServiceWorkerAndManifestRevalidate(t *testing.T) {
	h := NewHandler(testAssets())

	for _, name := range []string{"/sw.js", "/manifest.webmanifest", "/icons/icon-192.png"} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, name, nil))

		if rec.Code != http.StatusOK {
			t.Fatalf("%s status = %d, want 200", name, rec.Code)
		}
		if got := rec.Header().Get("Cache-Control"); got != "no-cache" {
			t.Errorf("%s Cache-Control = %q, want no-cache", name, got)
		}
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/manifest.webmanifest", nil))
	if got := rec.Header().Get("Content-Type"); got != "application/manifest+json" {
		t.Errorf("manifest Content-Type = %q", got)
	}
}

func TestMissingAssetIsNotFound(t *testing.T) {
	h := NewHandler(testAssets())

	for _, path := range []string{"/assets/missing-123.js", "/nope.css", "/icons/missing.png"} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s status = %d, want 404", path, rec.Code)
		}
	}
}

func TestRejectsNonReadMethods(t *testing.T) {
	h := NewHandler(testAssets())

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/", nil))

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status = %d, want 405", rec.Code)
	}
	if got := rec.Header().Get("Allow"); got != "GET, HEAD" {
		t.Errorf("Allow = %q, want GET, HEAD", got)
	}
}

func TestHeadReturnsHeadersWithoutBody(t *testing.T) {
	h := NewHandler(testAssets())

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodHead, "/assets/index-abc123.js", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if body, _ := io.ReadAll(rec.Body); len(body) != 0 {
		t.Errorf("HEAD body = %q, want empty", body)
	}
}

func TestEmbeddedHandlerUnavailableWithoutBuild(t *testing.T) {
	// In source checkouts without a baked web build only .gitkeep is embedded.
	if _, ok := EmbeddedHandler(); ok {
		t.Skip("web build is present in this checkout")
	}
}
