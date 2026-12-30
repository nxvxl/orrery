package httpapi

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"testing"
)

func TestClientIP(t *testing.T) {
	h := &handlers{trustedProxies: []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}}
	tests := []struct {
		name, remote, forwarded, want string
	}{
		{"direct client cannot spoof", "203.0.113.9:1000", "198.51.100.1", "203.0.113.9"},
		{"behind a trusted proxy", "10.0.0.2:1000", "198.51.100.1", "198.51.100.1"},
		{"spoofed left entry ignored", "10.0.0.2:1000", "192.0.2.66, 198.51.100.1, 10.0.0.3", "198.51.100.1"},
		{"no header", "10.0.0.2:1000", "", "10.0.0.2"},
		{"garbage header", "10.0.0.2:1000", "nonsense", "10.0.0.2"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, "/", nil)
			r.RemoteAddr = tt.remote
			if tt.forwarded != "" {
				r.Header.Set("X-Forwarded-For", tt.forwarded)
			}
			if got := h.clientIP(r); got != tt.want {
				t.Errorf("clientIP() = %q, want %q", got, tt.want)
			}
		})
	}
}
