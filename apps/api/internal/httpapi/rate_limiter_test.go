package httpapi

import (
	"testing"
	"time"
)

func TestAttemptLimiterBlocksAndRecovers(t *testing.T) {
	current := time.Date(2026, 12, 28, 10, 0, 0, 0, time.UTC)
	limiter := newAttemptLimiter()
	limiter.now = func() time.Time { return current }

	const (
		key    = "signin:alice:192.0.2.1"
		limit  = 3
		window = 15 * time.Minute
	)

	// Three failures spread five minutes apart: 0m, 5m, 10m.
	for i := 0; i < limit; i++ {
		if allowed, _ := limiter.Allow(key, limit, window); !allowed {
			t.Fatalf("attempt %d should not be blocked", i+1)
		}
		current = current.Add(5 * time.Minute)
	}

	// The loop leaves the clock at 15m; rewind to 10m, the moment of the third
	// failure, when all three attempts are inside the window.
	current = current.Add(-5 * time.Minute)
	allowed, retryAfter := limiter.Allow(key, limit, window)
	if allowed {
		t.Fatal("attempt above limit should be blocked")
	}
	if retryAfter != 5*time.Minute {
		t.Errorf("retryAfter = %v, want 5m", retryAfter)
	}

	// At 15m + 1s the oldest failure has expired, leaving two events.
	current = current.Add(5*time.Minute + time.Second)
	if allowed, _ := limiter.Allow(key, limit, window); !allowed {
		t.Fatal("key should unblock after the oldest attempt expires")
	}
	if allowed, _ := limiter.Allow(key, limit, window); allowed {
		t.Fatal("key should be blocked again after a fourth attempt")
	}

	limiter.Release(key)
	if allowed, _ := limiter.Allow(key, limit, window); !allowed {
		t.Fatal("Release should give one attempt back")
	}

	limiter.Reset(key)
	if allowed, _ := limiter.Allow(key, limit, window); !allowed {
		t.Fatal("Reset should clear recorded attempts")
	}
}

func TestAttemptLimiterAllowRecordsOnlyWhenAllowed(t *testing.T) {
	current := time.Date(2026, 12, 28, 10, 0, 0, 0, time.UTC)
	limiter := newAttemptLimiter()
	limiter.now = func() time.Time { return current }

	const (
		key    = "register:192.0.2.1"
		limit  = 2
		window = time.Hour
	)

	for i := 0; i < limit; i++ {
		if allowed, _ := limiter.Allow(key, limit, window); !allowed {
			t.Fatalf("attempt %d should be allowed", i+1)
		}
	}
	allowed, retryAfter := limiter.Allow(key, limit, window)
	if allowed {
		t.Fatal("attempt above limit should not be allowed")
	}
	if retryAfter != window {
		t.Errorf("retryAfter = %v, want %v", retryAfter, window)
	}

	current = current.Add(window + time.Second)
	if allowed, _ := limiter.Allow(key, limit, window); !allowed {
		t.Fatal("attempt should be allowed after the window passes")
	}
}
