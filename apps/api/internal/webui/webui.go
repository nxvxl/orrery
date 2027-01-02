// Package webui serves the production web build bundled into the API binary.
package webui

import (
	"bytes"
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"
)

// dist is populated at build time (see the root Dockerfile and `make build`).
// The committed .gitkeep keeps the embed pattern valid in API-only development.
//
//go:embed all:dist
var embedded embed.FS

// EmbeddedHandler returns the handler for the web build baked into the binary.
// It reports false when the binary was compiled without a web build.
func EmbeddedHandler() (http.Handler, bool) {
	dist, err := fs.Sub(embedded, "dist")
	if err != nil {
		return nil, false
	}
	if _, err := fs.Stat(dist, "index.html"); err != nil {
		return nil, false
	}
	return NewHandler(dist), true
}

// NewHandler serves static assets from assets, falling back to index.html for
// extensionless paths so client-side routes work on a full page load.
func NewHandler(assets fs.FS) http.Handler {
	return &handler{assets: assets}
}

type handler struct {
	assets fs.FS
}

func (h *handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if name == "" {
		name = "index.html"
	}

	data, found := h.read(name)
	if found {
		h.serve(w, r, name, data, cacheControl(name))
		return
	}

	// Missing files with an extension (for example a stale hashed asset) are a
	// real 404; extensionless paths are SPA routes and get index.html.
	if path.Ext(name) != "" {
		http.NotFound(w, r)
		return
	}

	index, ok := h.read("index.html")
	if !ok {
		http.NotFound(w, r)
		return
	}
	h.serve(w, r, "index.html", index, "no-cache")
}

func (h *handler) read(name string) ([]byte, bool) {
	if !fs.ValidPath(name) {
		return nil, false
	}
	info, err := fs.Stat(h.assets, name)
	if err != nil || info.IsDir() {
		return nil, false
	}
	data, err := fs.ReadFile(h.assets, name)
	if err != nil {
		return nil, false
	}
	return data, true
}

func (h *handler) serve(w http.ResponseWriter, r *http.Request, name string, data []byte, cacheControl string) {
	w.Header().Set("Cache-Control", cacheControl)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
	if name == "manifest.webmanifest" {
		w.Header().Set("Content-Type", "application/manifest+json")
	}
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
}

func cacheControl(name string) string {
	// Vite emits content-hashed bundles under assets/; everything else
	// (index.html, service worker, manifest, icons) must revalidate.
	if strings.HasPrefix(name, "assets/") {
		return "public, max-age=31536000, immutable"
	}
	return "no-cache"
}
