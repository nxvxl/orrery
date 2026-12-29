package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
)

type stubAuthService struct {
	registerSession auth.Session
	registerErr     error
	lastRegister    auth.RegisterInput

	signInSession auth.Session
	signInErr     error
	signInCalls   int

	refreshSession auth.Session
	refreshErr     error
	lastRefresh    string

	signOutErr         error
	lastSignOut        string
	signOutAccessToken string

	authenticateUser auth.User
	authenticateErr  error
	lastAccessToken  string

	profileUser auth.User
	profileErr  error

	updateUser auth.User
	updateErr  error

	changePasswordErr error
	changeCurrent     string
	changeNew         string
}

func (s *stubAuthService) Register(_ context.Context, input auth.RegisterInput) (auth.Session, error) {
	s.lastRegister = input
	return s.registerSession, s.registerErr
}

func (s *stubAuthService) SignIn(_ context.Context, _, _ string) (auth.Session, error) {
	s.signInCalls++
	return s.signInSession, s.signInErr
}

func (s *stubAuthService) Refresh(_ context.Context, raw string) (auth.Session, error) {
	s.lastRefresh = raw
	return s.refreshSession, s.refreshErr
}

func (s *stubAuthService) SignOut(_ context.Context, raw string) error {
	s.lastSignOut = raw
	return s.signOutErr
}

func (s *stubAuthService) SignOutByAccessToken(_ context.Context, raw string) error {
	s.signOutAccessToken = raw
	return s.signOutErr
}

func (s *stubAuthService) Authenticate(_ context.Context, raw string) (auth.User, error) {
	s.lastAccessToken = raw
	return s.authenticateUser, s.authenticateErr
}

func (s *stubAuthService) Profile(_ context.Context, _ uuid.UUID) (auth.User, error) {
	return s.profileUser, s.profileErr
}

func (s *stubAuthService) UpdateDisplayName(_ context.Context, _ uuid.UUID, _ string) (auth.User, error) {
	return s.updateUser, s.updateErr
}

func (s *stubAuthService) ChangePassword(_ context.Context, _ uuid.UUID, current, next string) error {
	s.changeCurrent, s.changeNew = current, next
	return s.changePasswordErr
}

func newAuthTestRouter(svc AuthService) http.Handler {
	return NewRouter(Dependencies{
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
		Version:        "test",
		AllowedOrigins: []string{"http://localhost:5173"},
		Readiness:      stubReadiness{},
		Auth:           svc,
	})
}

func testUser() auth.User {
	return auth.User{
		ID:          uuid.MustParse("00000000-0000-0000-0000-0000000000a1"),
		Username:    "alice_01",
		DisplayName: "Alice",
	}
}

func doRequest(t *testing.T, router http.Handler, method, path, body string, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func refreshCookie(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, cookie := range rec.Result().Cookies() {
		if cookie.Name == refreshCookieName {
			return cookie
		}
	}
	return nil
}

func TestRegisterWebFlow(t *testing.T) {
	svc := &stubAuthService{
		registerSession: auth.Session{
			User:             testUser(),
			AccessToken:      "access-1",
			TokenType:        "Bearer",
			ExpiresIn:        900,
			RefreshToken:     "refresh-1",
			RefreshExpiresIn: 2592000,
		},
	}
	router := newAuthTestRouter(svc)

	rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/register",
		`{"username":"alice_01","password":"Correct Horse Battery Staple","display_name":"Alice"}`, nil)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", rec.Code, rec.Body.String())
	}
	if svc.lastRegister.Username != "alice_01" || svc.lastRegister.DisplayName != "Alice" {
		t.Errorf("Register input = %+v", svc.lastRegister)
	}

	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body["access_token"] != "access-1" {
		t.Errorf("access_token = %v, want access-1", body["access_token"])
	}
	if _, ok := body["refresh_token"]; ok {
		t.Error("web register response must not include refresh_token in JSON")
	}

	cookie := refreshCookie(rec)
	if cookie == nil {
		t.Fatal("refresh cookie missing")
	}
	if cookie.Value != "refresh-1" || cookie.Path != refreshCookiePath || !cookie.HttpOnly {
		t.Errorf("refresh cookie = %+v", cookie)
	}
	if cookie.SameSite != http.SameSiteLaxMode || cookie.Secure {
		t.Errorf("dev refresh cookie SameSite=%v Secure=%v, want Lax and false", cookie.SameSite, cookie.Secure)
	}
	if cookie.MaxAge != 2592000 {
		t.Errorf("cookie MaxAge = %d, want 2592000", cookie.MaxAge)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control = %q, want no-store", got)
	}
}

func TestRegisterValidationErrorUsesDetailsEnvelope(t *testing.T) {
	svc := &stubAuthService{
		registerErr: &auth.ValidationError{Fields: []auth.FieldError{
			{Field: "username", Code: "invalid_format", Message: "username is invalid"},
			{Field: "password", Code: "too_short", Message: "password must be at least 12 characters"},
		}},
	}
	rec := doRequest(t, newAuthTestRouter(svc), http.MethodPost, "/api/v1/auth/register",
		`{"username":"1","password":"short"}`, nil)

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", rec.Code)
	}
	var body errorEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body.Error.Code != "validation_error" || len(body.Error.Details) != 2 {
		t.Errorf("error = %+v, want validation_error with 2 details", body.Error)
	}
}

func TestMobileLoginReturnsRefreshTokenWithoutCookie(t *testing.T) {
	svc := &stubAuthService{
		signInSession: auth.Session{
			User:             testUser(),
			AccessToken:      "access-m",
			TokenType:        "Bearer",
			ExpiresIn:        900,
			RefreshToken:     "refresh-m",
			RefreshExpiresIn: 2592000,
		},
	}
	rec := doRequest(t, newAuthTestRouter(svc), http.MethodPost, "/api/v1/auth/login",
		`{"username":"alice_01","password":"Correct Horse Battery Staple"}`,
		map[string]string{"X-Client-Type": "mobile"})

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	var body auth.Session
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body.RefreshToken != "refresh-m" {
		t.Errorf("refresh_token = %q, want refresh-m", body.RefreshToken)
	}
	if cookie := refreshCookie(rec); cookie != nil {
		t.Errorf("mobile login must not set refresh cookie, got %+v", cookie)
	}
}

func TestRefreshCookieRequiresAllowedOriginAndRotates(t *testing.T) {
	svc := &stubAuthService{
		refreshSession: auth.Session{
			User:             testUser(),
			AccessToken:      "access-2",
			TokenType:        "Bearer",
			ExpiresIn:        900,
			RefreshToken:     "refresh-2",
			RefreshExpiresIn: 2500000,
		},
	}
	router := newAuthTestRouter(svc)

	t.Run("missing origin", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/refresh", "", map[string]string{
			"Cookie": refreshCookieName + "=refresh-1",
		})
		if rec.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", rec.Code)
		}
		if svc.lastRefresh != "" {
			t.Fatal("refresh service must not be called when CSRF origin is invalid")
		}
	})

	t.Run("disallowed origin", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/refresh", "", map[string]string{
			"Cookie": refreshCookieName + "=refresh-1",
			"Origin": "https://evil.example",
		})
		if rec.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", rec.Code)
		}
	})

	t.Run("allowed origin", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/refresh", "", map[string]string{
			"Cookie": refreshCookieName + "=refresh-1",
			"Origin": "http://localhost:5173",
		})
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
		}
		if svc.lastRefresh != "refresh-1" {
			t.Errorf("Refresh token = %q, want refresh-1", svc.lastRefresh)
		}
		cookie := refreshCookie(rec)
		if cookie == nil || cookie.Value != "refresh-2" {
			t.Errorf("rotated cookie = %+v, want value refresh-2", cookie)
		}
		if strings.Contains(rec.Body.String(), "refresh_token") {
			t.Error("web refresh response must not include refresh_token in JSON")
		}
	})
}

func TestRefreshMobileBodyTokenNeedsNoOrigin(t *testing.T) {
	svc := &stubAuthService{
		refreshSession: auth.Session{
			User:             testUser(),
			AccessToken:      "access-new",
			TokenType:        "Bearer",
			ExpiresIn:        900,
			RefreshToken:     "refresh-new",
			RefreshExpiresIn: 2500000,
		},
	}
	rec := doRequest(t, newAuthTestRouter(svc), http.MethodPost, "/api/v1/auth/refresh",
		`{"refresh_token":"refresh-mobile"}`,
		map[string]string{"X-Client-Type": "mobile"})

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if svc.lastRefresh != "refresh-mobile" {
		t.Errorf("Refresh token = %q, want refresh-mobile", svc.lastRefresh)
	}
	if cookie := refreshCookie(rec); cookie != nil {
		t.Errorf("mobile refresh must not set a cookie, got %+v", cookie)
	}
	var body auth.Session
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.RefreshToken != "refresh-new" {
		t.Fatalf("body = %+v, err = %v", body, err)
	}
}

func TestLogoutIsIdempotentAndRequiresOriginForCookie(t *testing.T) {
	svc := &stubAuthService{}
	router := newAuthTestRouter(svc)

	t.Run("no credentials is 204", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/logout", "", nil)
		if rec.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204", rec.Code)
		}
	})

	t.Run("cookie without valid origin is rejected", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/logout", "", map[string]string{
			"Cookie": refreshCookieName + "=refresh-1",
		})
		if rec.Code != http.StatusForbidden {
			t.Fatalf("status = %d, want 403", rec.Code)
		}
		if svc.lastSignOut != "" {
			t.Fatal("SignOut must not be called when origin is invalid")
		}
	})

	t.Run("cookie with allowed origin is revoked and cleared", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/logout", "", map[string]string{
			"Cookie": refreshCookieName + "=refresh-1",
			"Origin": "http://localhost:5173",
		})
		if rec.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204: %s", rec.Code, rec.Body.String())
		}
		if svc.lastSignOut != "refresh-1" {
			t.Errorf("SignOut token = %q, want refresh-1", svc.lastSignOut)
		}
		cookie := refreshCookie(rec)
		if cookie == nil || cookie.MaxAge >= 0 || cookie.Value != "" {
			t.Errorf("cleared cookie = %+v, want empty with negative MaxAge", cookie)
		}
	})

	t.Run("bearer fallback", func(t *testing.T) {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/logout", "", map[string]string{
			"Authorization": "Bearer access-9",
		})
		if rec.Code != http.StatusNoContent {
			t.Fatalf("status = %d, want 204", rec.Code)
		}
		if svc.signOutAccessToken != "access-9" {
			t.Errorf("SignOutByAccessToken token = %q, want access-9", svc.signOutAccessToken)
		}
	})
}

func TestMeRequiresBearer(t *testing.T) {
	svc := &stubAuthService{authenticateUser: testUser()}
	router := newAuthTestRouter(svc)

	rec := doRequest(t, router, http.MethodGet, "/api/v1/me", "", nil)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", rec.Code)
	}
	if rec.Header().Get("WWW-Authenticate") != "Bearer" {
		t.Errorf("WWW-Authenticate = %q, want Bearer", rec.Header().Get("WWW-Authenticate"))
	}
	if svc.lastAccessToken != "" {
		t.Error("Authenticate must not be called without a bearer token")
	}

	rec = doRequest(t, router, http.MethodGet, "/api/v1/me", "", map[string]string{
		"Authorization": "Bearer access-1",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("authenticated status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if svc.lastAccessToken != "access-1" {
		t.Errorf("Authenticate token = %q, want access-1", svc.lastAccessToken)
	}
	var user auth.User
	if err := json.Unmarshal(rec.Body.Bytes(), &user); err != nil || user.Username != "alice_01" {
		t.Errorf("body user = %+v, err = %v", user, err)
	}
}

func TestLoginRateLimitAfterTenFailures(t *testing.T) {
	svc := &stubAuthService{signInErr: auth.ErrInvalidCredentials}
	router := newAuthTestRouter(svc)

	for i := 0; i < signInLimit; i++ {
		rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/login",
			`{"username":"alice_01","password":"wrong password here"}`, nil)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d status = %d, want 401", i+1, rec.Code)
		}
	}

	rec := doRequest(t, router, http.MethodPost, "/api/v1/auth/login",
		`{"username":"alice_01","password":"wrong password here"}`, nil)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("11th attempt status = %d, want 429", rec.Code)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Error("429 response missing Retry-After header")
	}
	if svc.signInCalls != signInLimit {
		t.Errorf("SignIn calls = %d, want %d (blocked attempt must not call service)", svc.signInCalls, signInLimit)
	}
}
