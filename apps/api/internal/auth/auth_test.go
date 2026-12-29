package auth

import (
	"strings"
	"testing"
)

func TestNormalizeAndValidateUsername(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		want     string
		wantCode string
	}{
		{name: "trims and lowercases", input: "  Ayu_01 ", want: "ayu_01"},
		{name: "minimum length", input: "abc", want: "abc"},
		{name: "maximum length", input: "a" + strings.Repeat("b", 29), want: "a" + strings.Repeat("b", 29)},
		{name: "too short", input: "ab", want: "ab", wantCode: "invalid_format"},
		{name: "too long", input: "a" + strings.Repeat("b", 30), want: "a" + strings.Repeat("b", 30), wantCode: "invalid_format"},
		{name: "must start with a letter", input: "1abc", want: "1abc", wantCode: "invalid_format"},
		{name: "no hyphens", input: "ayu-01", want: "ayu-01", wantCode: "invalid_format"},
		{name: "empty", input: "   ", want: "", wantCode: "required"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			normalized := NormalizeUsername(tt.input)
			if normalized != tt.want {
				t.Fatalf("NormalizeUsername(%q) = %q, want %q", tt.input, normalized, tt.want)
			}
			fieldErr := ValidateNormalizedUsername(normalized)
			if tt.wantCode == "" {
				if fieldErr != nil {
					t.Fatalf("ValidateNormalizedUsername(%q) = %+v, want nil", normalized, fieldErr)
				}
				return
			}
			if fieldErr == nil || fieldErr.Code != tt.wantCode {
				t.Fatalf("ValidateNormalizedUsername(%q) = %+v, want code %q", normalized, fieldErr, tt.wantCode)
			}
		})
	}
}

func TestValidatePassword(t *testing.T) {
	tests := []struct {
		name     string
		password string
		wantCode string
	}{
		{name: "empty", password: "", wantCode: "required"},
		{name: "too short", password: strings.Repeat("a", 11), wantCode: "too_short"},
		{name: "minimum", password: strings.Repeat("a", 12)},
		{name: "spaces allowed", password: "correct horse battery staple"},
		{name: "unicode characters counted as runes", password: strings.Repeat("é", 12)},
		{name: "maximum", password: strings.Repeat("a", 128)},
		{name: "too long", password: strings.Repeat("a", 129), wantCode: "too_long"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			fieldErr := ValidatePassword(tt.password)
			if tt.wantCode == "" {
				if fieldErr != nil {
					t.Fatalf("ValidatePassword() = %+v, want nil", fieldErr)
				}
				return
			}
			if fieldErr == nil || fieldErr.Code != tt.wantCode {
				t.Fatalf("ValidatePassword() = %+v, want code %q", fieldErr, tt.wantCode)
			}
		})
	}
}

func TestDisplayNameRules(t *testing.T) {
	t.Run("registration blank falls back to username", func(t *testing.T) {
		got, fieldErr := RegistrationDisplayName("   ", "ayu_01")
		if fieldErr != nil || got != "ayu_01" {
			t.Fatalf("RegistrationDisplayName() = %q, %+v; want ayu_01, nil", got, fieldErr)
		}
	})

	t.Run("registration trims and validates", func(t *testing.T) {
		got, fieldErr := RegistrationDisplayName("  Ayu  ", "ayu_01")
		if fieldErr != nil || got != "Ayu" {
			t.Fatalf("RegistrationDisplayName() = %q, %+v; want Ayu, nil", got, fieldErr)
		}
		_, fieldErr = RegistrationDisplayName(strings.Repeat("x", 81), "ayu_01")
		if fieldErr == nil || fieldErr.Code != "too_long" || fieldErr.Field != "display_name" {
			t.Fatalf("overlong display name error = %+v, want too_long", fieldErr)
		}
	})

	t.Run("update requires non-blank", func(t *testing.T) {
		_, fieldErr := NormalizeDisplayName("   ")
		if fieldErr == nil || fieldErr.Code != "required" {
			t.Fatalf("NormalizeDisplayName(blank) = %+v, want required", fieldErr)
		}
		got, fieldErr := NormalizeDisplayName("  Alice  ")
		if fieldErr != nil || got != "Alice" {
			t.Fatalf("NormalizeDisplayName() = %q, %+v; want Alice, nil", got, fieldErr)
		}
	})
}

func TestPasswordHashing(t *testing.T) {
	password := "Correct Horse Battery Staple"
	encoded, err := HashPassword(password)
	if err != nil {
		t.Fatalf("HashPassword() error = %v", err)
	}
	if !strings.HasPrefix(encoded, "$argon2id$v=19$m=19456,t=2,p=1$") {
		t.Fatalf("HashPassword() = %q, want Argon2id PHC format with baseline parameters", encoded)
	}

	other, err := HashPassword(password)
	if err != nil {
		t.Fatalf("HashPassword() second error = %v", err)
	}
	if other == encoded {
		t.Fatal("two hashes of the same password should use different salts")
	}

	ok, err := VerifyPassword(password, encoded)
	if err != nil || !ok {
		t.Fatalf("VerifyPassword(correct) = %v, %v; want true, nil", ok, err)
	}
	ok, err = VerifyPassword("wrong password", encoded)
	if err != nil || ok {
		t.Fatalf("VerifyPassword(wrong) = %v, %v; want false, nil", ok, err)
	}

	ok, err = VerifyPassword(password, "not-a-hash")
	if err == nil || ok {
		t.Fatalf("VerifyPassword(malformed) = %v, %v; want error", ok, err)
	}
}

func TestNewToken(t *testing.T) {
	raw, hash, err := newToken()
	if err != nil {
		t.Fatalf("newToken() error = %v", err)
	}
	if len(raw) != 43 {
		t.Fatalf("raw token length = %d, want 43 base64url chars for 256 bits", len(raw))
	}
	if len(hash) != 32 {
		t.Fatalf("hash length = %d, want 32", len(hash))
	}
	if string(hash) != string(hashToken(raw)) {
		t.Fatal("newToken() hash does not match hashToken(raw)")
	}

	raw2, _, err := newToken()
	if err != nil {
		t.Fatalf("newToken() second error = %v", err)
	}
	if raw2 == raw {
		t.Fatal("two generated tokens should differ")
	}
}
