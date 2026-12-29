package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nxvxl/orrery/apps/api/internal/space"
)

// Service implements identity, session, and profile persistence.
type Service struct {
	pool *pgxpool.Pool
	now  func() time.Time
}

// NewService creates an auth service backed by the given pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, now: time.Now}
}

type rowScanner interface {
	Scan(dest ...any) error
}

type sessionTokens struct {
	accessRaw       string
	accessHash      []byte
	refreshRaw      string
	refreshHash     []byte
	accessExpiresAt time.Time
}

// Register creates a user, their default Personal space with seeded
// categories, and a signed-in session in one transaction.
func (s *Service) Register(ctx context.Context, input RegisterInput) (Session, error) {
	username := NormalizeUsername(input.Username)
	displayName, displayNameErr := RegistrationDisplayName(input.DisplayName, username)

	var fields []FieldError
	if fieldErr := ValidateNormalizedUsername(username); fieldErr != nil {
		fields = append(fields, *fieldErr)
	}
	if fieldErr := ValidatePassword(input.Password); fieldErr != nil {
		fields = append(fields, *fieldErr)
	}
	if displayNameErr != nil {
		fields = append(fields, *displayNameErr)
	}
	if len(fields) > 0 {
		return Session{}, validationError(fields...)
	}

	passwordHash, err := HashPassword(input.Password)
	if err != nil {
		return Session{}, fmt.Errorf("hash password: %w", err)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Session{}, fmt.Errorf("begin registration transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	user, err := scanUser(tx.QueryRow(ctx,
		`INSERT INTO users (username, display_name, password_hash)
		 VALUES ($1, $2, $3)
		 RETURNING id, username, display_name, created_at, updated_at`,
		username, displayName, passwordHash,
	))
	if err != nil {
		if isUniqueViolation(err, "users_username_key") {
			return Session{}, ErrUsernameUnavailable
		}
		return Session{}, fmt.Errorf("insert user: %w", err)
	}

	var spaceID uuid.UUID
	if err := tx.QueryRow(ctx,
		`INSERT INTO spaces (name) VALUES ('Personal') RETURNING id`,
	).Scan(&spaceID); err != nil {
		return Session{}, fmt.Errorf("insert default space: %w", err)
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO space_members (space_id, user_id, role) VALUES ($1, $2, 'owner')`,
		spaceID, user.ID,
	); err != nil {
		return Session{}, fmt.Errorf("insert owner membership: %w", err)
	}

	if err := space.SeedDefaultCategories(ctx, tx, spaceID); err != nil {
		return Session{}, err
	}

	session, err := s.createSession(ctx, tx, user)
	if err != nil {
		return Session{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return Session{}, fmt.Errorf("commit registration: %w", err)
	}
	return session, nil
}

// SignIn verifies a username/password pair and creates a new session.
func (s *Service) SignIn(ctx context.Context, usernameInput, password string) (Session, error) {
	username := NormalizeUsername(usernameInput)

	var fields []FieldError
	if username == "" {
		fields = append(fields, FieldError{Field: "username", Code: "required", Message: "username is required"})
	}
	if password == "" {
		fields = append(fields, FieldError{Field: "password", Code: "required", Message: "password is required"})
	}
	if len(fields) > 0 {
		return Session{}, validationError(fields...)
	}

	// Invalid usernames and overlong passwords cannot match a stored account;
	// still spend the Argon2id work so timing does not reveal the failure reason.
	if ValidateNormalizedUsername(username) != nil || utf8.RuneCountInString(password) > maxPasswordRunes {
		VerifyDummyPassword(password)
		return Session{}, ErrInvalidCredentials
	}

	var user User
	var passwordHash string
	err := s.pool.QueryRow(ctx,
		`SELECT id, username, display_name, password_hash, created_at, updated_at
		 FROM users WHERE username = $1`,
		username,
	).Scan(&user.ID, &user.Username, &user.DisplayName, &passwordHash, &user.CreatedAt, &user.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		VerifyDummyPassword(password)
		return Session{}, ErrInvalidCredentials
	}
	if err != nil {
		return Session{}, fmt.Errorf("find user: %w", err)
	}
	user.CreatedAt = user.CreatedAt.UTC()
	user.UpdatedAt = user.UpdatedAt.UTC()

	ok, err := VerifyPassword(password, passwordHash)
	if err != nil {
		return Session{}, fmt.Errorf("verify password: %w", err)
	}
	if !ok {
		return Session{}, ErrInvalidCredentials
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Session{}, fmt.Errorf("begin sign-in transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	session, err := s.createSession(ctx, tx, user)
	if err != nil {
		return Session{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Session{}, fmt.Errorf("commit sign-in: %w", err)
	}
	return session, nil
}

// Refresh rotates a refresh credential. Presenting an already-used token
// revokes the whole session family and returns ErrUnauthenticated.
func (s *Service) Refresh(ctx context.Context, rawRefreshToken string) (Session, error) {
	if strings.TrimSpace(rawRefreshToken) == "" {
		return Session{}, ErrUnauthenticated
	}
	tokenHash := hashToken(rawRefreshToken)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Session{}, fmt.Errorf("begin refresh transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		refreshID      uuid.UUID
		tokenExpiresAt time.Time
		usedAt         pgtype.Timestamptz
		sessionID      uuid.UUID
		sessionExpires time.Time
		revokedAt      pgtype.Timestamptz
		user           User
	)
	err = tx.QueryRow(ctx,
		`SELECT rt.id, rt.expires_at, rt.used_at,
		        s.id, s.expires_at, s.revoked_at,
		        u.id, u.username, u.display_name, u.created_at, u.updated_at
		 FROM auth_refresh_tokens rt
		 JOIN auth_sessions s ON s.id = rt.session_id
		 JOIN users u ON u.id = s.user_id
		 WHERE rt.token_hash = $1
		 FOR UPDATE OF rt, s`,
		tokenHash,
	).Scan(
		&refreshID, &tokenExpiresAt, &usedAt,
		&sessionID, &sessionExpires, &revokedAt,
		&user.ID, &user.Username, &user.DisplayName, &user.CreatedAt, &user.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, ErrUnauthenticated
	}
	if err != nil {
		return Session{}, fmt.Errorf("find refresh token: %w", err)
	}
	user.CreatedAt = user.CreatedAt.UTC()
	user.UpdatedAt = user.UpdatedAt.UTC()

	now := s.now().UTC()
	if revokedAt.Valid || !sessionExpires.After(now) {
		return Session{}, ErrUnauthenticated
	}

	if usedAt.Valid {
		// Reuse of an already-rotated token: revoke the entire session family.
		if _, err := tx.Exec(ctx,
			`UPDATE auth_sessions
			 SET revoked_at = $2, revoked_reason = 'reuse_detected'
			 WHERE id = $1 AND revoked_at IS NULL`,
			sessionID, now,
		); err != nil {
			return Session{}, fmt.Errorf("revoke reused session: %w", err)
		}
		if err := tx.Commit(ctx); err != nil {
			return Session{}, fmt.Errorf("commit session revocation: %w", err)
		}
		return Session{}, ErrUnauthenticated
	}

	if !tokenExpiresAt.After(now) {
		return Session{}, ErrUnauthenticated
	}

	tokens, err := makeSessionTokens(now, sessionExpires)
	if err != nil {
		return Session{}, err
	}

	var newRefreshID uuid.UUID
	if err := tx.QueryRow(ctx,
		`INSERT INTO auth_refresh_tokens (session_id, token_hash, issued_at, expires_at)
		 VALUES ($1, $2, $3, $4)
		 RETURNING id`,
		sessionID, tokens.refreshHash, now, sessionExpires,
	).Scan(&newRefreshID); err != nil {
		return Session{}, fmt.Errorf("insert rotated refresh token: %w", err)
	}

	if _, err := tx.Exec(ctx,
		`UPDATE auth_refresh_tokens
		 SET used_at = $2, replaced_by_token_id = $3
		 WHERE id = $1`,
		refreshID, now, newRefreshID,
	); err != nil {
		return Session{}, fmt.Errorf("mark refresh token used: %w", err)
	}

	if _, err := tx.Exec(ctx,
		`UPDATE auth_sessions
		 SET access_token_hash = $2, access_expires_at = $3, last_used_at = $4
		 WHERE id = $1`,
		sessionID, tokens.accessHash, tokens.accessExpiresAt, now,
	); err != nil {
		return Session{}, fmt.Errorf("update session access token: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return Session{}, fmt.Errorf("commit refresh: %w", err)
	}

	return Session{
		User:             user,
		AccessToken:      tokens.accessRaw,
		TokenType:        "Bearer",
		ExpiresIn:        durationSeconds(tokens.accessExpiresAt.Sub(now)),
		RefreshToken:     tokens.refreshRaw,
		RefreshExpiresIn: durationSeconds(sessionExpires.Sub(now)),
	}, nil
}

// SignOut revokes the session belonging to a refresh token. It is idempotent
// and succeeds when the token is missing, unknown, or already revoked.
func (s *Service) SignOut(ctx context.Context, rawRefreshToken string) error {
	if strings.TrimSpace(rawRefreshToken) == "" {
		return nil
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE auth_sessions
		 SET revoked_at = now(), revoked_reason = 'logout'
		 WHERE revoked_at IS NULL
		   AND id = (SELECT session_id FROM auth_refresh_tokens WHERE token_hash = $1)`,
		hashToken(rawRefreshToken),
	)
	if err != nil {
		return fmt.Errorf("revoke session: %w", err)
	}
	return nil
}

// SignOutByAccessToken revokes the session that owns the presented access
// token. It is used when a client signs out without a refresh credential and
// is idempotent for unknown tokens.
func (s *Service) SignOutByAccessToken(ctx context.Context, rawAccessToken string) error {
	if strings.TrimSpace(rawAccessToken) == "" {
		return nil
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE auth_sessions
		 SET revoked_at = now(), revoked_reason = 'logout'
		 WHERE revoked_at IS NULL AND access_token_hash = $1`,
		hashToken(rawAccessToken),
	)
	if err != nil {
		return fmt.Errorf("revoke session by access token: %w", err)
	}
	return nil
}

// Authenticate resolves an opaque bearer access token to its active user.
func (s *Service) Authenticate(ctx context.Context, rawAccessToken string) (User, error) {
	if strings.TrimSpace(rawAccessToken) == "" {
		return User{}, ErrUnauthenticated
	}
	user, err := scanUser(s.pool.QueryRow(ctx,
		`SELECT u.id, u.username, u.display_name, u.created_at, u.updated_at
		 FROM auth_sessions s
		 JOIN users u ON u.id = s.user_id
		 WHERE s.access_token_hash = $1
		   AND s.revoked_at IS NULL
		   AND s.access_expires_at > now()
		   AND s.expires_at > now()`,
		hashToken(rawAccessToken),
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrUnauthenticated
	}
	if err != nil {
		return User{}, fmt.Errorf("authenticate access token: %w", err)
	}
	return user, nil
}

// Profile returns the current user profile.
func (s *Service) Profile(ctx context.Context, userID uuid.UUID) (User, error) {
	user, err := scanUser(s.pool.QueryRow(ctx,
		`SELECT id, username, display_name, created_at, updated_at FROM users WHERE id = $1`,
		userID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrUnauthenticated
	}
	if err != nil {
		return User{}, fmt.Errorf("find profile: %w", err)
	}
	return user, nil
}

// UpdateDisplayName changes the display name and returns the updated profile.
func (s *Service) UpdateDisplayName(ctx context.Context, userID uuid.UUID, rawDisplayName string) (User, error) {
	displayName, fieldErr := NormalizeDisplayName(rawDisplayName)
	if fieldErr != nil {
		return User{}, validationError(*fieldErr)
	}

	user, err := scanUser(s.pool.QueryRow(ctx,
		`UPDATE users SET display_name = $2 WHERE id = $1
		 RETURNING id, username, display_name, created_at, updated_at`,
		userID, displayName,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrUnauthenticated
	}
	if err != nil {
		return User{}, fmt.Errorf("update display name: %w", err)
	}
	return user, nil
}

// ChangePassword verifies the current password, stores the new hash, and
// revokes every session for the user in one transaction.
func (s *Service) ChangePassword(ctx context.Context, userID uuid.UUID, currentPassword, newPassword string) error {
	var fields []FieldError
	if currentPassword == "" {
		fields = append(fields, FieldError{Field: "current_password", Code: "required", Message: "current password is required"})
	}
	if fieldErr := ValidatePassword(newPassword); fieldErr != nil {
		fieldErr.Field = "new_password"
		fields = append(fields, *fieldErr)
	}
	if len(fields) > 0 {
		return validationError(fields...)
	}

	var storedHash string
	err := s.pool.QueryRow(ctx, `SELECT password_hash FROM users WHERE id = $1`, userID).Scan(&storedHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrUnauthenticated
	}
	if err != nil {
		return fmt.Errorf("find user password: %w", err)
	}

	ok, err := VerifyPassword(currentPassword, storedHash)
	if err != nil {
		return fmt.Errorf("verify current password: %w", err)
	}
	if !ok {
		return ErrInvalidCredentials
	}

	newHash, err := HashPassword(newPassword)
	if err != nil {
		return fmt.Errorf("hash new password: %w", err)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin password change transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `UPDATE users SET password_hash = $2 WHERE id = $1`, userID, newHash); err != nil {
		return fmt.Errorf("update password: %w", err)
	}
	if _, err := tx.Exec(ctx,
		`UPDATE auth_sessions
		 SET revoked_at = now(), revoked_reason = 'password_change'
		 WHERE user_id = $1 AND revoked_at IS NULL`,
		userID,
	); err != nil {
		return fmt.Errorf("revoke sessions after password change: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit password change: %w", err)
	}
	return nil
}

func (s *Service) createSession(ctx context.Context, tx pgx.Tx, user User) (Session, error) {
	now := s.now().UTC()
	expiresAt := now.Add(RefreshTokenTTL)
	tokens, err := makeSessionTokens(now, expiresAt)
	if err != nil {
		return Session{}, err
	}

	var sessionID uuid.UUID
	if err := tx.QueryRow(ctx,
		`INSERT INTO auth_sessions (user_id, created_at, expires_at, access_token_hash, access_expires_at)
		 VALUES ($1, $2, $3, $4, $5)
		 RETURNING id`,
		user.ID, now, expiresAt, tokens.accessHash, tokens.accessExpiresAt,
	).Scan(&sessionID); err != nil {
		return Session{}, fmt.Errorf("insert session: %w", err)
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO auth_refresh_tokens (session_id, token_hash, issued_at, expires_at)
		 VALUES ($1, $2, $3, $4)`,
		sessionID, tokens.refreshHash, now, expiresAt,
	); err != nil {
		return Session{}, fmt.Errorf("insert refresh token: %w", err)
	}

	return Session{
		User:             user,
		AccessToken:      tokens.accessRaw,
		TokenType:        "Bearer",
		ExpiresIn:        durationSeconds(tokens.accessExpiresAt.Sub(now)),
		RefreshToken:     tokens.refreshRaw,
		RefreshExpiresIn: durationSeconds(expiresAt.Sub(now)),
	}, nil
}

func makeSessionTokens(now, sessionExpiresAt time.Time) (sessionTokens, error) {
	accessRaw, accessHash, err := newToken()
	if err != nil {
		return sessionTokens{}, err
	}
	refreshRaw, refreshHash, err := newToken()
	if err != nil {
		return sessionTokens{}, err
	}

	accessExpiresAt := now.Add(AccessTokenTTL)
	if accessExpiresAt.After(sessionExpiresAt) {
		accessExpiresAt = sessionExpiresAt
	}

	return sessionTokens{
		accessRaw:       accessRaw,
		accessHash:      accessHash,
		refreshRaw:      refreshRaw,
		refreshHash:     refreshHash,
		accessExpiresAt: accessExpiresAt,
	}, nil
}

func scanUser(row rowScanner) (User, error) {
	var user User
	if err := row.Scan(&user.ID, &user.Username, &user.DisplayName, &user.CreatedAt, &user.UpdatedAt); err != nil {
		return User{}, err
	}
	user.CreatedAt = user.CreatedAt.UTC()
	user.UpdatedAt = user.UpdatedAt.UTC()
	return user, nil
}

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}

func durationSeconds(d time.Duration) int {
	seconds := int(d / time.Second)
	if seconds < 0 {
		return 0
	}
	return seconds
}
