package space

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

// Service implements space listing, creation, settings, onboarding, and
// deletion with membership/role enforcement.
type Service struct {
	pool *pgxpool.Pool
	now  func() time.Time
}

// NewService creates a space service backed by the given pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, now: time.Now}
}

type rowScanner interface {
	Scan(dest ...any) error
}

// List returns every space the user is an active member of, ordered by name
// case-insensitively, then creation time, then id.
func (s *Service) List(ctx context.Context, userID uuid.UUID) ([]Space, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT s.id, s.name, s.base_currency, s.timezone, s.onboarding_complete,
		        sm.role, s.created_at, s.updated_at
		 FROM spaces s
		 JOIN space_members sm ON sm.space_id = s.id
		 WHERE sm.user_id = $1
		 ORDER BY lower(s.name), s.created_at, s.id`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list spaces: %w", err)
	}
	defer rows.Close()

	spaces := make([]Space, 0)
	for rows.Next() {
		sp, err := scanSpace(rows)
		if err != nil {
			return nil, fmt.Errorf("scan space: %w", err)
		}
		spaces = append(spaces, sp)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate spaces: %w", err)
	}
	return spaces, nil
}

// Get returns one space if the user is a member; non-members get ErrNotFound.
func (s *Service) Get(ctx context.Context, userID, spaceID uuid.UUID) (Space, error) {
	sp, err := scanSpace(s.pool.QueryRow(ctx,
		`SELECT s.id, s.name, s.base_currency, s.timezone, s.onboarding_complete,
		        sm.role, s.created_at, s.updated_at
		 FROM spaces s
		 JOIN space_members sm ON sm.space_id = s.id
		 WHERE s.id = $1 AND sm.user_id = $2`,
		spaceID, userID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Space{}, ErrNotFound
	}
	if err != nil {
		return Space{}, fmt.Errorf("get space: %w", err)
	}
	return sp, nil
}

// Create makes an onboarding-complete space owned by the caller, seeds default
// categories, and returns it.
func (s *Service) Create(ctx context.Context, userID uuid.UUID, input CreateInput) (Space, error) {
	name, nameErr := NormalizeName(input.Name)
	currency, currencyErr := NormalizeCurrency(input.BaseCurrency)
	timezone, timezoneErr := NormalizeTimezone(input.Timezone)

	var fields []validate.FieldError
	if nameErr != nil {
		fields = append(fields, *nameErr)
	}
	if currencyErr != nil {
		fields = append(fields, *currencyErr)
	}
	if timezoneErr != nil {
		fields = append(fields, *timezoneErr)
	}
	if len(fields) > 0 {
		return Space{}, validate.New(fields...)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Space{}, fmt.Errorf("begin create space transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	sp := Space{
		Name:               name,
		BaseCurrency:       &currency,
		Timezone:           &timezone,
		OnboardingComplete: true,
		Role:               roleOwner,
	}
	if err := tx.QueryRow(ctx,
		`INSERT INTO spaces (name, base_currency, timezone, onboarding_complete)
		 VALUES ($1, $2, $3, true)
		 RETURNING id, created_at, updated_at`,
		name, currency, timezone,
	).Scan(&sp.ID, &sp.CreatedAt, &sp.UpdatedAt); err != nil {
		return Space{}, fmt.Errorf("insert space: %w", err)
	}
	sp.CreatedAt = sp.CreatedAt.UTC()
	sp.UpdatedAt = sp.UpdatedAt.UTC()

	if _, err := tx.Exec(ctx,
		`INSERT INTO space_members (space_id, user_id, role) VALUES ($1, $2, 'owner')`,
		sp.ID, userID,
	); err != nil {
		return Space{}, fmt.Errorf("insert owner membership: %w", err)
	}

	if err := SeedDefaultCategories(ctx, tx, sp.ID); err != nil {
		return Space{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return Space{}, fmt.Errorf("commit create space: %w", err)
	}
	return sp, nil
}

// Update applies owner-only settings changes. Default-space onboarding
// completes when base currency and timezone are both set (in one request).
// Base currency is immutable once any account or asset exists.
func (s *Service) Update(ctx context.Context, userID, spaceID uuid.UUID, input UpdateInput) (Space, error) {
	if input.Name == nil && input.BaseCurrency == nil && input.Timezone == nil {
		return Space{}, validate.New(validate.FieldError{
			Field:   "body",
			Code:    "required",
			Message: "at least one of name, base_currency, or timezone is required",
		})
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Space{}, fmt.Errorf("begin update space transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	current, err := scanSpace(tx.QueryRow(ctx,
		`SELECT s.id, s.name, s.base_currency, s.timezone, s.onboarding_complete,
		        sm.role, s.created_at, s.updated_at
		 FROM spaces s
		 JOIN space_members sm ON sm.space_id = s.id
		 WHERE s.id = $1 AND sm.user_id = $2
		 FOR UPDATE OF s`,
		spaceID, userID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Space{}, ErrNotFound
	}
	if err != nil {
		return Space{}, fmt.Errorf("load space for update: %w", err)
	}
	if current.Role != roleOwner {
		return Space{}, ErrForbidden
	}

	nextName := current.Name
	nextCurrency := current.BaseCurrency
	nextTimezone := current.Timezone
	currencyProvided := false
	var fields []validate.FieldError

	if input.Name != nil {
		name, fieldErr := NormalizeName(*input.Name)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			nextName = name
		}
	}
	if input.BaseCurrency != nil {
		currency, fieldErr := NormalizeCurrency(*input.BaseCurrency)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			currencyProvided = true
			nextCurrency = &currency
		}
	}
	if input.Timezone != nil {
		timezone, fieldErr := NormalizeTimezone(*input.Timezone)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			nextTimezone = &timezone
		}
	}
	if len(fields) > 0 {
		return Space{}, validate.New(fields...)
	}

	nextOnboarding := current.OnboardingComplete
	if !current.OnboardingComplete {
		switch {
		case nextCurrency == nil && nextTimezone == nil:
			// Name-only change while onboarding is still incomplete.
		case nextCurrency == nil:
			return Space{}, validate.New(validate.FieldError{
				Field:   "base_currency",
				Code:    "required",
				Message: "base currency is required to complete onboarding",
			})
		case nextTimezone == nil:
			return Space{}, validate.New(validate.FieldError{
				Field:   "timezone",
				Code:    "required",
				Message: "timezone is required to complete onboarding",
			})
		default:
			nextOnboarding = true
		}
	} else if currencyProvided && nextCurrency != nil && (current.BaseCurrency == nil || *nextCurrency != *current.BaseCurrency) {
		var hasFinancialData bool
		if err := tx.QueryRow(ctx,
			`SELECT EXISTS (SELECT 1 FROM accounts WHERE space_id = $1)
			     OR EXISTS (SELECT 1 FROM assets WHERE space_id = $1)`,
			spaceID,
		).Scan(&hasFinancialData); err != nil {
			return Space{}, fmt.Errorf("check space financial data: %w", err)
		}
		if hasFinancialData {
			return Space{}, ErrBaseCurrencyLocked
		}
	}

	var updatedAt time.Time
	if err := tx.QueryRow(ctx,
		`UPDATE spaces
		 SET name = $2, base_currency = $3, timezone = $4, onboarding_complete = $5
		 WHERE id = $1
		 RETURNING updated_at`,
		spaceID, nextName, nextCurrency, nextTimezone, nextOnboarding,
	).Scan(&updatedAt); err != nil {
		return Space{}, fmt.Errorf("update space: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return Space{}, fmt.Errorf("commit update space: %w", err)
	}

	current.Name = nextName
	current.BaseCurrency = nextCurrency
	current.Timezone = nextTimezone
	current.OnboardingComplete = nextOnboarding
	current.UpdatedAt = updatedAt.UTC()
	return current, nil
}

// Delete removes a space and all dependent rows. Only the owner may delete;
// members without that role get ErrForbidden and non-members get ErrNotFound.
func (s *Service) Delete(ctx context.Context, userID, spaceID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete space transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var role string
	err = tx.QueryRow(ctx,
		`SELECT sm.role
		 FROM spaces s
		 JOIN space_members sm ON sm.space_id = s.id
		 WHERE s.id = $1 AND sm.user_id = $2
		 FOR UPDATE OF s`,
		spaceID, userID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load space for delete: %w", err)
	}
	if role != roleOwner {
		return ErrForbidden
	}

	if _, err := tx.Exec(ctx, `DELETE FROM spaces WHERE id = $1`, spaceID); err != nil {
		return fmt.Errorf("delete space: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete space: %w", err)
	}
	return nil
}

func scanSpace(row rowScanner) (Space, error) {
	var (
		sp       Space
		base     pgtype.Text
		timezone pgtype.Text
	)
	if err := row.Scan(
		&sp.ID, &sp.Name, &base, &timezone, &sp.OnboardingComplete,
		&sp.Role, &sp.CreatedAt, &sp.UpdatedAt,
	); err != nil {
		return Space{}, err
	}
	if base.Valid {
		value := base.String
		sp.BaseCurrency = &value
	}
	if timezone.Valid {
		value := timezone.String
		sp.Timezone = &value
	}
	sp.CreatedAt = sp.CreatedAt.UTC()
	sp.UpdatedAt = sp.UpdatedAt.UTC()
	return sp, nil
}
