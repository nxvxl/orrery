package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/config"
	"github.com/nxvxl/orrery/apps/api/internal/database"
	"github.com/nxvxl/orrery/apps/api/internal/httpapi"
	"github.com/nxvxl/orrery/apps/api/internal/space"
	"github.com/nxvxl/orrery/apps/api/internal/webui"
)

// version is set at build time via -ldflags "-X main.version=<version>".
var version = "dev"

const (
	startupTimeout    = 10 * time.Second
	readHeaderTimeout = 5 * time.Second
	readTimeout       = 15 * time.Second
	writeTimeout      = 30 * time.Second
	idleTimeout       = 60 * time.Second
	shutdownTimeout   = 10 * time.Second
)

func main() {
	if err := run(); err != nil {
		slog.Error("api exited with error", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))
	slog.SetDefault(logger)

	startupCtx, cancelStartup := context.WithTimeout(context.Background(), startupTimeout)
	defer cancelStartup()

	db, err := database.Open(startupCtx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}
	defer db.Close()
	logger.Info("database connection established")

	authService := auth.NewService(db.Pool)
	spaceService := space.NewService(db.Pool)

	webHandler, hasWeb := webui.EmbeddedHandler()
	if hasWeb {
		logger.Info("serving embedded web app")
	} else {
		logger.Warn("no embedded web app found; serving API only")
	}

	server := &http.Server{
		Addr: cfg.Addr(),
		Handler: httpapi.NewRouter(httpapi.Dependencies{
			Logger:         logger,
			Version:        version,
			AllowedOrigins: cfg.AllowedOrigins,
			Readiness:      db,
			Auth:           authService,
			Spaces:         spaceService,
			Ledger:         spaceService,
			CookieSecure:   !cfg.IsDevelopment(),
			TrustedProxies: cfg.TrustedProxies,
			WebUI:          webHandler,
		}),
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	serveErr := make(chan error, 1)
	go func() {
		logger.Info("api listening", "addr", server.Addr, "env", cfg.Env, "version", version)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serveErr <- err
			return
		}
		serveErr <- nil
	}()

	select {
	case err := <-serveErr:
		if err != nil {
			return fmt.Errorf("serve http: %w", err)
		}
		return nil
	case <-ctx.Done():
		logger.Info("shutdown signal received")
	}

	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancelShutdown()
	if err := server.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("graceful shutdown: %w", err)
	}

	logger.Info("api stopped gracefully")
	return nil
}
