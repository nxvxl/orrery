package auth

import (
	"errors"
	"time"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const (
	// AccessTokenTTL is the lifetime of an opaque bearer access token (SRS-AUTH-003).
	AccessTokenTTL = 15 * time.Minute
	// RefreshTokenTTL is the absolute lifetime of a session and its refresh family.
	RefreshTokenTTL = 30 * 24 * time.Hour
)

var (
	ErrInvalidCredentials  = errors.New("invalid credentials")
	ErrUsernameUnavailable = errors.New("username unavailable")
	ErrUnauthenticated     = errors.New("unauthenticated")
)

// FieldError and ValidationError are aliases of the shared validation types.
type FieldError = validate.FieldError

type ValidationError = validate.ValidationError

// RegisterInput is the payload for creating a user.
type RegisterInput struct {
	Username    string
	Password    string
	DisplayName string
}

// User is the public profile of an account.
type User struct {
	ID          uuid.UUID `json:"id"`
	Username    string    `json:"username"`
	DisplayName string    `json:"display_name"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// Session is the result of registration, sign-in, or refresh.
type Session struct {
	User             User   `json:"user"`
	AccessToken      string `json:"access_token"`
	TokenType        string `json:"token_type"`
	ExpiresIn        int    `json:"expires_in"`
	RefreshToken     string `json:"refresh_token,omitempty"`
	RefreshExpiresIn int    `json:"refresh_expires_in"`
}

func validationError(fields ...FieldError) error {
	return validate.New(fields...)
}
