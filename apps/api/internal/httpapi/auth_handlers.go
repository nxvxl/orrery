package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
)

const (
	refreshCookieName = "orrery_refresh"
	refreshCookiePath = "/api/v1/auth"

	signInLimit  = 10
	signInWindow = 15 * time.Minute
	// Caps failed sign-ins from one address across all usernames.
	signInIPLimit        = 50
	registerLimit        = 20
	registerWindow       = time.Hour
	passwordChangeLimit  = 5
	passwordChangeWindow = 15 * time.Minute
)

// AuthService is the identity and session behavior required by auth handlers.
type AuthService interface {
	Register(ctx context.Context, input auth.RegisterInput) (auth.Session, error)
	SignIn(ctx context.Context, username, password string) (auth.Session, error)
	Refresh(ctx context.Context, rawRefreshToken string) (auth.Session, error)
	SignOut(ctx context.Context, rawRefreshToken string) error
	SignOutByAccessToken(ctx context.Context, rawAccessToken string) error
	Authenticate(ctx context.Context, rawAccessToken string) (auth.User, error)
	Profile(ctx context.Context, userID uuid.UUID) (auth.User, error)
	UpdateDisplayName(ctx context.Context, userID uuid.UUID, rawDisplayName string) (auth.User, error)
	ChangePassword(ctx context.Context, userID uuid.UUID, currentPassword, newPassword string) error
}

type authUserKey struct{}

func userFromContext(ctx context.Context) (auth.User, bool) {
	user, ok := ctx.Value(authUserKey{}).(auth.User)
	return user, ok
}

func (h *handlers) register(w http.ResponseWriter, r *http.Request) {
	ip := h.clientIP(r)
	if allowed, retryAfter := h.limiter.Allow("register:"+ip, registerLimit, registerWindow); !allowed {
		writeRateLimited(w, h.logger, retryAfter)
		return
	}

	var req struct {
		Username    string `json:"username"`
		Password    string `json:"password"`
		DisplayName string `json:"display_name"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	session, err := h.auth.Register(r.Context(), auth.RegisterInput{
		Username:    req.Username,
		Password:    req.Password,
		DisplayName: req.DisplayName,
	})
	if err != nil {
		h.writeAuthError(w, "register", err)
		return
	}
	h.writeSession(w, r, http.StatusCreated, session)
}

func (h *handlers) login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	// Reserve the attempt before checking the password so that parallel
	// requests cannot all pass the limit check.
	ip := h.clientIP(r)
	key, ipKey := signInKey(req.Username, ip), "signin-ip:"+ip
	if allowed, retryAfter := h.limiter.Allow(ipKey, signInIPLimit, signInWindow); !allowed {
		writeRateLimited(w, h.logger, retryAfter)
		return
	}
	if allowed, retryAfter := h.limiter.Allow(key, signInLimit, signInWindow); !allowed {
		h.limiter.Release(ipKey)
		writeRateLimited(w, h.logger, retryAfter)
		return
	}

	session, err := h.auth.SignIn(r.Context(), req.Username, req.Password)
	if err != nil {
		// Only wrong credentials count against the limits.
		if !errors.Is(err, auth.ErrInvalidCredentials) {
			h.limiter.Release(key)
			h.limiter.Release(ipKey)
		}
		h.writeAuthError(w, "login", err)
		return
	}

	h.limiter.Release(ipKey)
	h.limiter.Reset(key)
	h.writeSession(w, r, http.StatusOK, session)
}

func (h *handlers) refresh(w http.ResponseWriter, r *http.Request) {
	token, usingCookie, ok := h.refreshTokenFromRequest(w, r)
	if !ok {
		return
	}
	if token == "" {
		h.writeAuthError(w, "refresh", auth.ErrUnauthenticated)
		return
	}

	session, err := h.auth.Refresh(r.Context(), token)
	if err != nil {
		if usingCookie {
			h.clearRefreshCookie(w)
		}
		h.writeAuthError(w, "refresh", err)
		return
	}
	h.writeSession(w, r, http.StatusOK, session)
}

func (h *handlers) logout(w http.ResponseWriter, r *http.Request) {
	token, usingCookie, ok := h.refreshTokenFromRequest(w, r)
	if !ok {
		return
	}

	var err error
	switch {
	case token != "":
		err = h.auth.SignOut(r.Context(), token)
	default:
		if accessToken, hasAccess := bearerToken(r.Header.Get("Authorization")); hasAccess {
			err = h.auth.SignOutByAccessToken(r.Context(), accessToken)
		}
	}
	if err != nil {
		h.writeAuthError(w, "logout", err)
		return
	}

	if usingCookie {
		h.clearRefreshCookie(w)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) me(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "profile", auth.ErrUnauthenticated)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, user)
}

func (h *handlers) updateMe(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "profile", auth.ErrUnauthenticated)
		return
	}

	var req struct {
		DisplayName string `json:"display_name"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	updated, err := h.auth.UpdateDisplayName(r.Context(), user.ID, req.DisplayName)
	if err != nil {
		h.writeAuthError(w, "profile", err)
		return
	}
	writeJSON(w, h.logger, http.StatusOK, updated)
}

func (h *handlers) changePassword(w http.ResponseWriter, r *http.Request) {
	user, ok := userFromContext(r.Context())
	if !ok {
		h.writeAuthError(w, "change_password", auth.ErrUnauthenticated)
		return
	}

	key := passwordChangeKey(user.ID, h.clientIP(r))
	var req struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if apiErr := decodeJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return
	}

	if allowed, retryAfter := h.limiter.Allow(key, passwordChangeLimit, passwordChangeWindow); !allowed {
		writeRateLimited(w, h.logger, retryAfter)
		return
	}

	if err := h.auth.ChangePassword(r.Context(), user.ID, req.CurrentPassword, req.NewPassword); err != nil {
		if !errors.Is(err, auth.ErrInvalidCredentials) {
			h.limiter.Release(key)
		}
		h.writeAuthError(w, "change_password", err)
		return
	}

	h.limiter.Reset(key)
	h.clearRefreshCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func (h *handlers) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, ok := bearerToken(r.Header.Get("Authorization"))
		if !ok {
			w.Header().Set("WWW-Authenticate", "Bearer")
			h.writeAuthError(w, "authenticate", auth.ErrUnauthenticated)
			return
		}

		user, err := h.auth.Authenticate(r.Context(), token)
		if err != nil {
			if errors.Is(err, auth.ErrUnauthenticated) {
				w.Header().Set("WWW-Authenticate", "Bearer")
			}
			h.writeAuthError(w, "authenticate", err)
			return
		}

		ctx := context.WithValue(r.Context(), authUserKey{}, user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// refreshTokenFromRequest returns the refresh token from the web cookie or,
// when no cookie is present, from the optional JSON body. Cookie-based calls
// must pass an Origin/Referer check; body-based calls are not cookie
// authenticated and are intended for the future mobile client.
func (h *handlers) refreshTokenFromRequest(w http.ResponseWriter, r *http.Request) (token string, usingCookie bool, handled bool) {
	if cookie, err := r.Cookie(refreshCookieName); err == nil && cookie.Value != "" {
		if !h.validCSRFOrigin(r) {
			writeError(w, h.logger, http.StatusForbidden, "csrf_failed", "request origin is not allowed")
			return "", true, false
		}
		return cookie.Value, true, true
	}

	var req struct {
		RefreshToken string `json:"refresh_token"`
	}
	if apiErr := decodeOptionalJSON(w, r, &req); apiErr != nil {
		writeHTTPError(w, h.logger, apiErr)
		return "", false, false
	}
	return req.RefreshToken, false, true
}

func (h *handlers) writeSession(w http.ResponseWriter, r *http.Request, status int, session auth.Session) {
	if isMobileClient(r) {
		// Mobile clients receive the refresh token in JSON and store it in OS-protected storage.
	} else {
		h.setRefreshCookie(w, session.RefreshToken, session.RefreshExpiresIn)
		session.RefreshToken = ""
	}
	writeJSON(w, h.logger, status, session)
}

func (h *handlers) setRefreshCookie(w http.ResponseWriter, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    token,
		Path:     refreshCookiePath,
		MaxAge:   maxAge,
		Expires:  time.Now().Add(time.Duration(maxAge) * time.Second).UTC(),
		HttpOnly: true,
		Secure:   h.cookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *handlers) clearRefreshCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    "",
		Path:     refreshCookiePath,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0).UTC(),
		HttpOnly: true,
		Secure:   h.cookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *handlers) writeAuthError(w http.ResponseWriter, operation string, err error) {
	var validation *auth.ValidationError
	if errors.As(err, &validation) {
		details := make([]fieldError, 0, len(validation.Fields))
		message := "validation failed"
		for i, field := range validation.Fields {
			if i == 0 {
				message = field.Message
			}
			details = append(details, fieldError{Field: field.Field, Code: field.Code, Message: field.Message})
		}
		writeValidationError(w, h.logger, message, details)
		return
	}

	switch {
	case errors.Is(err, auth.ErrInvalidCredentials):
		message := "invalid username or password"
		if operation == "change_password" {
			message = "current password is incorrect"
		}
		writeError(w, h.logger, http.StatusUnauthorized, "invalid_credentials", message)
	case errors.Is(err, auth.ErrUsernameUnavailable):
		writeError(w, h.logger, http.StatusConflict, "username_unavailable", "username is already taken")
	case errors.Is(err, auth.ErrUnauthenticated):
		writeError(w, h.logger, http.StatusUnauthorized, "unauthenticated", "authentication required or session expired")
	default:
		h.logger.Error("auth operation failed", "operation", operation, "error", err)
		writeError(w, h.logger, http.StatusInternalServerError, "internal_error", "an unexpected error occurred")
	}
}

func writeHTTPError(w http.ResponseWriter, logger *slog.Logger, apiErr *httpError) {
	writeError(w, logger, apiErr.status, apiErr.code, apiErr.message)
}

func writeRateLimited(w http.ResponseWriter, logger *slog.Logger, retryAfter time.Duration) {
	seconds := int(math.Ceil(retryAfter.Seconds()))
	if seconds < 1 {
		seconds = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(seconds))
	writeError(w, logger, http.StatusTooManyRequests, "rate_limited", "too many attempts; try again later")
}

func (h *handlers) validCSRFOrigin(r *http.Request) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	if origin == "" {
		referer := strings.TrimSpace(r.Header.Get("Referer"))
		if referer == "" {
			return false
		}
		parsed, err := url.Parse(referer)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			return false
		}
		origin = parsed.Scheme + "://" + parsed.Host
	}

	normalized := strings.TrimRight(origin, "/")
	for _, allowed := range h.allowedOrigins {
		allowed = strings.TrimRight(strings.TrimSpace(allowed), "/")
		if allowed == "" || allowed == "*" {
			continue
		}
		if strings.EqualFold(allowed, normalized) {
			return true
		}
	}

	parsed, err := url.Parse(normalized)
	return err == nil &&
		(parsed.Scheme == "http" || parsed.Scheme == "https") &&
		strings.EqualFold(parsed.Host, r.Host)
}

func isMobileClient(r *http.Request) bool {
	return strings.EqualFold(strings.TrimSpace(r.Header.Get("X-Client-Type")), "mobile")
}

func bearerToken(header string) (string, bool) {
	parts := strings.Fields(header)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || parts[1] == "" {
		return "", false
	}
	return parts[1], true
}

// clientIP returns the address used for rate limiting. X-Forwarded-For is only
// read when the direct peer is a trusted proxy, and then from the right, so a
// client cannot choose its own address.
func (h *handlers) clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil || host == "" {
		host = r.RemoteAddr
	}
	if host == "" {
		return "unknown"
	}
	if !h.isTrustedProxy(host) {
		return host
	}

	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0; i-- {
		addr, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break
		}
		host = addr.Unmap().String()
		if !h.isTrustedProxy(host) {
			break
		}
	}
	return host
}

func (h *handlers) isTrustedProxy(host string) bool {
	addr, err := netip.ParseAddr(host)
	if err != nil {
		return false
	}
	for _, prefix := range h.trustedProxies {
		if prefix.Contains(addr.Unmap()) {
			return true
		}
	}
	return false
}

func signInKey(username, ip string) string {
	normalized := auth.NormalizeUsername(username)
	if len(normalized) > 64 {
		normalized = normalized[:64]
	}
	return "signin:" + normalized + ":" + ip
}

func passwordChangeKey(userID uuid.UUID, ip string) string {
	return "password:" + userID.String() + ":" + ip
}
