package httpapi

import (
	"sync"
	"time"
)

// attemptLimiter is an in-memory sliding-window limiter for auth attempts.
// It is per API process; a shared store is required before horizontal scaling.
type attemptLimiter struct {
	mu     sync.Mutex
	now    func() time.Time
	events map[string][]time.Time
}

func newAttemptLimiter() *attemptLimiter {
	return &attemptLimiter{
		now:    time.Now,
		events: make(map[string][]time.Time),
	}
}

// Blocked reports whether key has reached limit within window. It does not
// record an attempt.
func (l *attemptLimiter) Blocked(key string, limit int, window time.Duration) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	recent := l.pruneLocked(key, now, window)
	if len(recent) < limit {
		return false, 0
	}
	retryAfter := recent[0].Add(window).Sub(now)
	if retryAfter < time.Second {
		retryAfter = time.Second
	}
	return true, retryAfter
}

// Allow checks the limit and records an attempt when allowed. It is used for
// registration, where every attempt counts.
func (l *attemptLimiter) Allow(key string, limit int, window time.Duration) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	recent := l.pruneLocked(key, now, window)
	if len(recent) >= limit {
		retryAfter := recent[0].Add(window).Sub(now)
		if retryAfter < time.Second {
			retryAfter = time.Second
		}
		return false, retryAfter
	}
	l.events[key] = append(recent, now)
	return true, 0
}

// Record records a failed attempt (for example, a bad password).
func (l *attemptLimiter) Record(key string, window time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	recent := l.pruneLocked(key, now, window)
	l.events[key] = append(recent, now)
}

// Reset clears a key after a successful attempt.
func (l *attemptLimiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.events, key)
}

func (l *attemptLimiter) pruneLocked(key string, now time.Time, window time.Duration) []time.Time {
	cutoff := now.Add(-window)
	events := l.events[key]
	kept := events[:0]
	for _, event := range events {
		if event.After(cutoff) {
			kept = append(kept, event)
		}
	}
	if len(kept) == 0 {
		delete(l.events, key)
		return nil
	}
	l.events[key] = kept
	return kept
}
