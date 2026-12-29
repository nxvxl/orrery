package config

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
)

const (
	defaultPort          = 8080
	defaultAllowedOrigin = "http://localhost:5173"
	defaultEnvironment   = "development"
)

// Config holds the runtime configuration for the API process.
type Config struct {
	Env            string
	Port           int
	DatabaseURL    string
	AllowedOrigins []string
	LogLevel       slog.Level
}

// Load reads configuration from the process environment.
func Load() (Config, error) {
	return load(os.LookupEnv)
}

func load(lookup func(string) (string, bool)) (Config, error) {
	cfg := Config{
		Env:            valueOrDefault(lookup, "APP_ENV", defaultEnvironment),
		Port:           defaultPort,
		AllowedOrigins: []string{defaultAllowedOrigin},
		LogLevel:       slog.LevelInfo,
	}

	if raw, ok := lookup("PORT"); ok && strings.TrimSpace(raw) != "" {
		port, err := strconv.Atoi(strings.TrimSpace(raw))
		if err != nil || port < 1 || port > 65535 {
			return Config{}, errors.New("PORT must be an integer between 1 and 65535")
		}
		cfg.Port = port
	}

	databaseURL, _ := lookup("DATABASE_URL")
	cfg.DatabaseURL = strings.TrimSpace(databaseURL)
	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is required")
	}

	if raw, ok := lookup("CORS_ALLOWED_ORIGINS"); ok {
		cfg.AllowedOrigins = splitList(raw)
	}

	if raw, ok := lookup("LOG_LEVEL"); ok && strings.TrimSpace(raw) != "" {
		level, err := parseLogLevel(raw)
		if err != nil {
			return Config{}, err
		}
		cfg.LogLevel = level
	}

	return cfg, nil
}

// Addr returns the listen address for the HTTP server.
func (c Config) Addr() string {
	return fmt.Sprintf(":%d", c.Port)
}

// IsDevelopment reports whether the API is running in development mode.
func (c Config) IsDevelopment() bool {
	return c.Env == defaultEnvironment
}

func valueOrDefault(lookup func(string) (string, bool), key, fallback string) string {
	value, ok := lookup(key)
	if !ok || strings.TrimSpace(value) == "" {
		return fallback
	}
	return strings.TrimSpace(value)
}

func splitList(raw string) []string {
	parts := strings.Split(raw, ",")
	values := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			values = append(values, trimmed)
		}
	}
	return values
}

func parseLogLevel(raw string) (slog.Level, error) {
	var level slog.Level
	if err := level.UnmarshalText([]byte(strings.TrimSpace(raw))); err != nil {
		return 0, fmt.Errorf("LOG_LEVEL must be one of debug, info, warn, error: %w", err)
	}
	return level, nil
}
