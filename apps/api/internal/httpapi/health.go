package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"net/netip"
	"time"
)

const readinessTimeout = 2 * time.Second

// ReadinessChecker is the dependency required to report service readiness.
type ReadinessChecker interface {
	Ping(ctx context.Context) error
}

type healthResponse struct {
	Status  string    `json:"status"`
	Service string    `json:"service"`
	Version string    `json:"version"`
	Time    time.Time `json:"time"`
}

type readyResponse struct {
	Status string            `json:"status"`
	Checks map[string]string `json:"checks"`
}

type handlers struct {
	logger         *slog.Logger
	version        string
	readiness      ReadinessChecker
	auth           AuthService
	spaces         SpaceService
	ledger         LedgerService
	limiter        *attemptLimiter
	cookieSecure   bool
	allowedOrigins []string
	trustedProxies []netip.Prefix
}

func (h *handlers) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, h.logger, http.StatusOK, healthResponse{
		Status:  "ok",
		Service: "orrery-api",
		Version: h.version,
		Time:    time.Now().UTC(),
	})
}

func (h *handlers) ready(w http.ResponseWriter, r *http.Request) {
	if h.readiness == nil {
		writeJSON(w, h.logger, http.StatusServiceUnavailable, readyResponse{
			Status: "not_ready",
			Checks: map[string]string{"database": "not_configured"},
		})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), readinessTimeout)
	defer cancel()

	if err := h.readiness.Ping(ctx); err != nil {
		h.logger.Warn("readiness check failed", "check", "database", "error", err)
		writeJSON(w, h.logger, http.StatusServiceUnavailable, readyResponse{
			Status: "not_ready",
			Checks: map[string]string{"database": "unavailable"},
		})
		return
	}

	writeJSON(w, h.logger, http.StatusOK, readyResponse{
		Status: "ready",
		Checks: map[string]string{"database": "ok"},
	})
}
