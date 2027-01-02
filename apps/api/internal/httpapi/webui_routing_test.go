package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWebUIFallbackOnlyForNonAPIPaths(t *testing.T) {
	web := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = io.WriteString(w, "<html>web</html>")
	})
	router := NewRouter(Dependencies{
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:        "test",
		AllowedOrigins: []string{"http://localhost:5173"},
		Readiness:      stubReadiness{},
		WebUI:          web,
	})

	t.Run("spa route served by web ui", func(t *testing.T) {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/transactions", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200", rec.Code)
		}
		if body := rec.Body.String(); body != "<html>web</html>" {
			t.Errorf("body = %q, want web shell", body)
		}
	})

	t.Run("unknown api path stays json 404", func(t *testing.T) {
		for _, path := range []string{"/api", "/api/v1/missing", "/api/anything"} {
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
			if rec.Code != http.StatusNotFound {
				t.Fatalf("%s status = %d, want 404", path, rec.Code)
			}
			if ct := rec.Header().Get("Content-Type"); ct != "application/json; charset=utf-8" {
				t.Errorf("%s Content-Type = %q, want JSON", path, ct)
			}
			if !strings.Contains(rec.Body.String(), `"not_found"`) {
				t.Errorf("%s body = %q, want error envelope", path, rec.Body.String())
			}
		}
	})

	t.Run("api routes still work", func(t *testing.T) {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/health", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200", rec.Code)
		}
	})
}
