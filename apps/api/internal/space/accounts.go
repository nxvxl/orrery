package space

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const (
	maxMoneyMinor = int64(9_000_000_000_000_000)
	minMoneyMinor = -maxMoneyMinor
)

var (
	accountTypes = map[string]struct{}{
		"cash": {}, "bank": {}, "ewallet": {}, "credit_card": {}, "other": {},
	}
	categoryKinds = map[string]struct{}{"income": {}, "expense": {}}
)

// ListAccounts returns all (or only active) accounts with derived balances and
// the space-wide account total. Any member may read.
func (s *Service) ListAccounts(ctx context.Context, callerID, spaceID uuid.UUID, includeArchived bool) (AccountListResponse, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return AccountListResponse{}, err
	}

	rows, err := s.pool.Query(ctx,
		accountSelect+`
		 WHERE space_id = $1 AND ($2 OR archived_at IS NULL)
		 ORDER BY (archived_at IS NOT NULL), lower(name), created_at, account_id`,
		spaceID, includeArchived,
	)
	if err != nil {
		return AccountListResponse{}, fmt.Errorf("list accounts: %w", err)
	}
	defer rows.Close()

	response := AccountListResponse{Accounts: make([]Account, 0)}
	for rows.Next() {
		account, err := scanAccount(rows)
		if err != nil {
			return AccountListResponse{}, fmt.Errorf("scan account: %w", err)
		}
		response.Accounts = append(response.Accounts, account)
	}
	if err := rows.Err(); err != nil {
		return AccountListResponse{}, fmt.Errorf("iterate accounts: %w", err)
	}

	if err := s.pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(current_balance_minor), 0)::bigint FROM account_balances WHERE space_id = $1`,
		spaceID,
	).Scan(&response.TotalBalanceMinor); err != nil {
		return AccountListResponse{}, fmt.Errorf("sum account balances: %w", err)
	}
	return response, nil
}

func (s *Service) GetAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID) (Account, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return Account{}, err
	}
	account, err := scanAccount(s.pool.QueryRow(ctx, accountSelect+` WHERE account_id = $1 AND space_id = $2`, accountID, spaceID))
	if errors.Is(err, pgx.ErrNoRows) {
		return Account{}, ErrNotFound
	}
	if err != nil {
		return Account{}, fmt.Errorf("get account: %w", err)
	}
	return account, nil
}

func (s *Service) CreateAccount(ctx context.Context, callerID, spaceID uuid.UUID, input AccountInput) (Account, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Account{}, fmt.Errorf("begin create account transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	onboarding, err := s.lockSpaceForCreate(ctx, tx, spaceID, callerID)
	if err != nil {
		return Account{}, err
	}
	if !onboarding {
		return Account{}, ErrOnboardingRequired
	}

	name, accountType, opening, fields := validateAccountInput(input)
	if len(fields) > 0 {
		return Account{}, validate.New(fields...)
	}

	var accountID uuid.UUID
	if err := tx.QueryRow(ctx,
		`INSERT INTO accounts (space_id, name, type, opening_balance_minor)
		 VALUES ($1, $2, $3, $4) RETURNING id`,
		spaceID, name, accountType, opening,
	).Scan(&accountID); err != nil {
		return Account{}, fmt.Errorf("insert account: %w", err)
	}
	account, err := getAccountTx(ctx, tx, spaceID, accountID)
	if err != nil {
		return Account{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Account{}, fmt.Errorf("commit create account: %w", err)
	}
	return account, nil
}

func (s *Service) UpdateAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID, input UpdateAccountInput) (Account, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Account{}, fmt.Errorf("begin update account transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return Account{}, err
	}

	var (
		name                string
		accountType         string
		openingBalanceMinor int64
	)
	err = tx.QueryRow(ctx,
		`SELECT name, type, opening_balance_minor
		 FROM accounts WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		accountID, spaceID,
	).Scan(&name, &accountType, &openingBalanceMinor)
	if errors.Is(err, pgx.ErrNoRows) {
		return Account{}, ErrNotFound
	}
	if err != nil {
		return Account{}, fmt.Errorf("load account for update: %w", err)
	}
	if input.Name == nil && input.Type == nil && input.OpeningBalanceMinor == nil {
		return Account{}, validate.New(validate.FieldError{Field: "body", Code: "required", Message: "at least one of name, type, or opening_balance_minor is required"})
	}

	var fields []validate.FieldError
	if input.Name != nil {
		normalized, fieldErr := normalizeAccountName(*input.Name)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			name = normalized
		}
	}
	if input.Type != nil {
		normalized, fieldErr := normalizeAccountType(*input.Type)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			accountType = normalized
		}
	}
	if input.OpeningBalanceMinor != nil {
		if *input.OpeningBalanceMinor < minMoneyMinor || *input.OpeningBalanceMinor > maxMoneyMinor {
			fields = append(fields, validate.FieldError{Field: "opening_balance_minor", Code: "out_of_range", Message: "opening balance is out of range"})
		} else {
			openingBalanceMinor = *input.OpeningBalanceMinor
		}
	}
	if len(fields) > 0 {
		return Account{}, validate.New(fields...)
	}

	if _, err := tx.Exec(ctx,
		`UPDATE accounts SET name = $3, type = $4, opening_balance_minor = $5
		 WHERE id = $1 AND space_id = $2`,
		accountID, spaceID, name, accountType, openingBalanceMinor,
	); err != nil {
		return Account{}, fmt.Errorf("update account: %w", err)
	}
	account, err := getAccountTx(ctx, tx, spaceID, accountID)
	if err != nil {
		return Account{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Account{}, fmt.Errorf("commit update account: %w", err)
	}
	return account, nil
}

func (s *Service) SetAccountArchived(ctx context.Context, callerID, spaceID, accountID uuid.UUID, archived bool) (Account, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Account{}, fmt.Errorf("begin archive account transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return Account{}, err
	}

	var lockedID uuid.UUID
	err = tx.QueryRow(ctx,
		`SELECT id FROM accounts WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		accountID, spaceID,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Account{}, ErrNotFound
	}
	if err != nil {
		return Account{}, fmt.Errorf("lock account for archive: %w", err)
	}

	if archived {
		_, err = tx.Exec(ctx, `UPDATE accounts SET archived_at = COALESCE(archived_at, now()) WHERE id = $1 AND space_id = $2`, accountID, spaceID)
	} else {
		_, err = tx.Exec(ctx, `UPDATE accounts SET archived_at = NULL WHERE id = $1 AND space_id = $2`, accountID, spaceID)
	}
	if err != nil {
		return Account{}, fmt.Errorf("set account archive state: %w", err)
	}
	account, err := getAccountTx(ctx, tx, spaceID, accountID)
	if err != nil {
		return Account{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Account{}, fmt.Errorf("commit archive account: %w", err)
	}
	return account, nil
}

func (s *Service) DeleteAccount(ctx context.Context, callerID, spaceID, accountID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete account transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return err
	}

	var lockedID uuid.UUID
	err = tx.QueryRow(ctx,
		`SELECT id FROM accounts WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		accountID, spaceID,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("lock account for delete: %w", err)
	}

	var hasActivity bool
	if err := tx.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM transactions WHERE space_id = $1 AND (source_account_id = $2 OR target_account_id = $2))
		     OR EXISTS (SELECT 1 FROM assets WHERE space_id = $1 AND source_account_id = $2)`,
		spaceID, accountID,
	).Scan(&hasActivity); err != nil {
		return fmt.Errorf("check account activity: %w", err)
	}
	if hasActivity {
		return ErrAccountHasActivity
	}

	if _, err := tx.Exec(ctx, `DELETE FROM accounts WHERE id = $1 AND space_id = $2`, accountID, spaceID); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return ErrAccountHasActivity
		}
		return fmt.Errorf("delete account: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete account: %w", err)
	}
	return nil
}

const accountSelect = `
SELECT account_id, space_id, name, type, opening_balance_minor, current_balance_minor,
       archived_at, created_at, updated_at,
       (SELECT count(*) FROM transactions t
         WHERE t.space_id = account_balances.space_id
           AND (t.source_account_id = account_balances.account_id
             OR t.target_account_id = account_balances.account_id))
FROM account_balances`

func getAccountTx(ctx context.Context, tx pgx.Tx, spaceID, accountID uuid.UUID) (Account, error) {
	account, err := scanAccount(tx.QueryRow(ctx, accountSelect+` WHERE account_id = $1 AND space_id = $2`, accountID, spaceID))
	if errors.Is(err, pgx.ErrNoRows) {
		return Account{}, ErrNotFound
	}
	if err != nil {
		return Account{}, fmt.Errorf("load account: %w", err)
	}
	return account, nil
}

func scanAccount(row rowScanner) (Account, error) {
	var (
		account    Account
		archivedAt pgtype.Timestamptz
	)
	if err := row.Scan(
		&account.ID, &account.SpaceID, &account.Name, &account.Type,
		&account.OpeningBalanceMinor, &account.CurrentBalanceMinor,
		&archivedAt, &account.CreatedAt, &account.UpdatedAt, &account.TransactionCount,
	); err != nil {
		return Account{}, err
	}
	if archivedAt.Valid {
		t := archivedAt.Time.UTC()
		account.ArchivedAt = &t
	}
	account.CreatedAt = account.CreatedAt.UTC()
	account.UpdatedAt = account.UpdatedAt.UTC()
	return account, nil
}

func validateAccountInput(input AccountInput) (name, accountType string, opening int64, fields []validate.FieldError) {
	name, nameErr := normalizeAccountName(input.Name)
	accountType, typeErr := normalizeAccountType(input.Type)
	if nameErr != nil {
		fields = append(fields, *nameErr)
	}
	if typeErr != nil {
		fields = append(fields, *typeErr)
	}
	if input.OpeningBalanceMinor != nil {
		opening = *input.OpeningBalanceMinor
	}
	if opening < minMoneyMinor || opening > maxMoneyMinor {
		fields = append(fields, validate.FieldError{Field: "opening_balance_minor", Code: "out_of_range", Message: "opening balance is out of range"})
	}
	return name, accountType, opening, fields
}

func normalizeAccountName(raw string) (string, *validate.FieldError) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", &validate.FieldError{Field: "name", Code: "required", Message: "name is required"}
	}
	if utf8.RuneCountInString(name) > 80 {
		return "", &validate.FieldError{Field: "name", Code: "too_long", Message: "name must be at most 80 characters"}
	}
	return name, nil
}

func normalizeAccountType(raw string) (string, *validate.FieldError) {
	accountType := strings.ToLower(strings.TrimSpace(raw))
	if accountType == "" {
		return "", &validate.FieldError{Field: "type", Code: "required", Message: "type is required"}
	}
	if _, ok := accountTypes[accountType]; !ok {
		return "", &validate.FieldError{Field: "type", Code: "invalid_type", Message: "type must be cash, bank, ewallet, credit_card, or other"}
	}
	return accountType, nil
}

// lockSpaceForCreate locks the space row and requires an owner/editor caller.
// It returns whether onboarding is complete.
func (s *Service) lockSpaceForCreate(ctx context.Context, tx pgx.Tx, spaceID, callerID uuid.UUID) (bool, error) {
	var onboarding bool
	err := tx.QueryRow(ctx, `SELECT onboarding_complete FROM spaces WHERE id = $1 FOR UPDATE`, spaceID).Scan(&onboarding)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, ErrNotFound
	}
	if err != nil {
		return false, fmt.Errorf("lock space for create: %w", err)
	}
	role, err := lockMemberRole(ctx, tx, spaceID, callerID)
	if errors.Is(err, ErrNotFound) {
		return false, ErrNotFound
	}
	if err != nil {
		return false, err
	}
	if role != roleOwner && role != roleEditor {
		return false, ErrForbidden
	}
	return onboarding, nil
}

// requireEditorTx checks membership and verifies the caller is owner or editor
// without locking the space row (reads and space-scoped row locks preserve
// read concurrency).
func (s *Service) requireEditorTx(ctx context.Context, tx pgx.Tx, spaceID, callerID uuid.UUID) error {
	var role string
	err := tx.QueryRow(ctx, `SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2`, spaceID, callerID).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load caller role: %w", err)
	}
	if role != roleOwner && role != roleEditor {
		return ErrForbidden
	}
	return nil
}
