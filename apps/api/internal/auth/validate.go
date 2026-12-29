package auth

import (
	"regexp"
	"strings"
	"unicode/utf8"
)

const (
	minPasswordRunes    = 12
	maxPasswordRunes    = 128
	maxDisplayNameRunes = 80
)

var usernamePattern = regexp.MustCompile(`^[a-z][a-z0-9_]{2,29}$`)

// NormalizeUsername trims and lowercases a submitted username.
func NormalizeUsername(raw string) string {
	return strings.ToLower(strings.TrimSpace(raw))
}

// ValidateNormalizedUsername checks a username after NormalizeUsername.
func ValidateNormalizedUsername(username string) *FieldError {
	if username == "" {
		return &FieldError{Field: "username", Code: "required", Message: "username is required"}
	}
	if !usernamePattern.MatchString(username) {
		return &FieldError{
			Field:   "username",
			Code:    "invalid_format",
			Message: "username must be 3–30 characters, start with a letter, and use only lowercase letters, digits, or underscores",
		}
	}
	return nil
}

// ValidatePassword enforces the MVP password policy.
func ValidatePassword(password string) *FieldError {
	if password == "" {
		return &FieldError{Field: "password", Code: "required", Message: "password is required"}
	}
	length := utf8.RuneCountInString(password)
	if length < minPasswordRunes {
		return &FieldError{Field: "password", Code: "too_short", Message: "password must be at least 12 characters"}
	}
	if length > maxPasswordRunes {
		return &FieldError{Field: "password", Code: "too_long", Message: "password must be at most 128 characters"}
	}
	return nil
}

// NormalizeDisplayName trims a required display name and validates its length.
func NormalizeDisplayName(raw string) (string, *FieldError) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", &FieldError{Field: "display_name", Code: "required", Message: "display name is required"}
	}
	if utf8.RuneCountInString(trimmed) > maxDisplayNameRunes {
		return "", &FieldError{Field: "display_name", Code: "too_long", Message: "display name must be at most 80 characters"}
	}
	return trimmed, nil
}

// RegistrationDisplayName applies the optional-display-name rule: blank falls
// back to the normalized username.
func RegistrationDisplayName(raw, username string) (string, *FieldError) {
	if strings.TrimSpace(raw) == "" {
		return username, nil
	}
	return NormalizeDisplayName(raw)
}
