package config

import (
	"log/slog"
	"reflect"
	"testing"
)

func env(values map[string]string) func(string) (string, bool) {
	return func(key string) (string, bool) {
		value, ok := values[key]
		return value, ok
	}
}

func TestLoadDefaults(t *testing.T) {
	cfg, err := load(env(map[string]string{
		"DATABASE_URL": "postgres://orrery:orrery@localhost:5432/orrery?sslmode=disable",
	}))
	if err != nil {
		t.Fatalf("load() error = %v", err)
	}

	if cfg.Env != "production" {
		t.Errorf("Env = %q, want production", cfg.Env)
	}
	if cfg.Port != 8080 {
		t.Errorf("Port = %d, want 8080", cfg.Port)
	}
	if cfg.Addr() != ":8080" {
		t.Errorf("Addr() = %q, want :8080", cfg.Addr())
	}
	if cfg.IsDevelopment() {
		t.Error("IsDevelopment() = true, want false")
	}
	if cfg.LogLevel != slog.LevelInfo {
		t.Errorf("LogLevel = %v, want info", cfg.LogLevel)
	}
	if want := []string{"http://localhost:5173"}; !reflect.DeepEqual(cfg.AllowedOrigins, want) {
		t.Errorf("AllowedOrigins = %v, want %v", cfg.AllowedOrigins, want)
	}
}

func TestLoadOverrides(t *testing.T) {
	cfg, err := load(env(map[string]string{
		"APP_ENV":              "production",
		"PORT":                 "9090",
		"DATABASE_URL":         "postgres://example",
		"CORS_ALLOWED_ORIGINS": "https://orrery.app, https://www.orrery.app ,",
		"LOG_LEVEL":            "debug",
	}))
	if err != nil {
		t.Fatalf("load() error = %v", err)
	}

	if cfg.Env != "production" || cfg.IsDevelopment() {
		t.Errorf("Env = %q, want production", cfg.Env)
	}
	if cfg.Port != 9090 {
		t.Errorf("Port = %d, want 9090", cfg.Port)
	}
	if cfg.LogLevel != slog.LevelDebug {
		t.Errorf("LogLevel = %v, want debug", cfg.LogLevel)
	}
	wantOrigins := []string{"https://orrery.app", "https://www.orrery.app"}
	if !reflect.DeepEqual(cfg.AllowedOrigins, wantOrigins) {
		t.Errorf("AllowedOrigins = %v, want %v", cfg.AllowedOrigins, wantOrigins)
	}
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	tests := []struct {
		name string
		env  map[string]string
	}{
		{name: "missing database url", env: map[string]string{}},
		{name: "non numeric port", env: map[string]string{"DATABASE_URL": "postgres://example", "PORT": "abc"}},
		{name: "port out of range", env: map[string]string{"DATABASE_URL": "postgres://example", "PORT": "70000"}},
		{name: "invalid trusted proxy", env: map[string]string{"DATABASE_URL": "postgres://example", "TRUSTED_PROXIES": "proxy.local"}},
		{name: "invalid log level", env: map[string]string{"DATABASE_URL": "postgres://example", "LOG_LEVEL": "verbose"}},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := load(env(tt.env)); err == nil {
				t.Fatal("load() error = nil, want an error")
			}
		})
	}
}
