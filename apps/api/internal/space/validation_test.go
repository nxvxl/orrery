package space

import (
	"strings"
	"testing"
)

func TestNormalizeCurrency(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		want     string
		wantCode string
	}{
		{name: "uppercase", input: "USD", want: "USD"},
		{name: "lowercase and whitespace", input: "  idr ", want: "IDR"},
		{name: "zero decimal currency", input: "JPY", want: "JPY"},
		{name: "three decimal currency", input: "KWD", want: "KWD"},
		{name: "empty", input: "  ", wantCode: "required"},
		{name: "unknown code", input: "XYZ", wantCode: "invalid_currency"},
		{name: "too short", input: "US", wantCode: "invalid_currency"},
		{name: "non letters", input: "U1D", wantCode: "invalid_currency"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, fieldErr := NormalizeCurrency(tt.input)
			if tt.wantCode == "" {
				if fieldErr != nil || got != tt.want {
					t.Fatalf("NormalizeCurrency(%q) = %q, %+v; want %q, nil", tt.input, got, fieldErr, tt.want)
				}
				return
			}
			if fieldErr == nil || fieldErr.Code != tt.wantCode || fieldErr.Field != "base_currency" {
				t.Fatalf("NormalizeCurrency(%q) error = %+v, want field base_currency code %q", tt.input, fieldErr, tt.wantCode)
			}
		})
	}
}

func TestNormalizeTimezone(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		want     string
		wantCode string
	}{
		{name: "iana zone", input: "Asia/Jakarta", want: "Asia/Jakarta"},
		{name: "trimmed", input: "  Europe/Berlin  ", want: "Europe/Berlin"},
		{name: "utc", input: "UTC", want: "UTC"},
		{name: "empty", input: " ", wantCode: "required"},
		{name: "local alias rejected", input: "Local", wantCode: "invalid_timezone"},
		{name: "unknown zone", input: "Mars/Olympus", wantCode: "invalid_timezone"},
		{name: "fixed offset is not iana", input: "+07:00", wantCode: "invalid_timezone"},
		{name: "too long", input: strings.Repeat("a", 65), wantCode: "invalid_timezone"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, fieldErr := NormalizeTimezone(tt.input)
			if tt.wantCode == "" {
				if fieldErr != nil || got != tt.want {
					t.Fatalf("NormalizeTimezone(%q) = %q, %+v; want %q, nil", tt.input, got, fieldErr, tt.want)
				}
				return
			}
			if fieldErr == nil || fieldErr.Code != tt.wantCode || fieldErr.Field != "timezone" {
				t.Fatalf("NormalizeTimezone(%q) error = %+v, want field timezone code %q", tt.input, fieldErr, tt.wantCode)
			}
		})
	}
}

func TestNormalizeName(t *testing.T) {
	got, fieldErr := NormalizeName("  Household  ")
	if fieldErr != nil || got != "Household" {
		t.Fatalf("NormalizeName() = %q, %+v; want Household, nil", got, fieldErr)
	}

	if _, fieldErr := NormalizeName("   "); fieldErr == nil || fieldErr.Code != "required" {
		t.Fatalf("NormalizeName(blank) = %+v, want required", fieldErr)
	}
	if _, fieldErr := NormalizeName(strings.Repeat("x", 81)); fieldErr == nil || fieldErr.Code != "too_long" {
		t.Fatalf("NormalizeName(81 chars) = %+v, want too_long", fieldErr)
	}
	if _, fieldErr := NormalizeName(strings.Repeat("é", 80)); fieldErr != nil {
		t.Fatalf("NormalizeName(80 runes) = %+v, want nil", fieldErr)
	}
}
