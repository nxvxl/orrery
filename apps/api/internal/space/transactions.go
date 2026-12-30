package space

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const (
	idempotencyCreateTransactionEndpoint = "POST /transactions"
	maxTransactionNoteRunes              = 500
)

var (
	transactionTypes   = map[string]struct{}{"income": {}, "expense": {}, "transfer": {}}
	idempotencyKeyExpr = regexp.MustCompile(`^[!-~]{8,128}$`)
)

type preparedTransaction struct {
	Type            string
	AmountMinor     int64
	Date            string
	Note            *string
	SourceAccountID *uuid.UUID
	TargetAccountID *uuid.UUID
	CategoryID      *uuid.UUID
}

// CreateTransaction creates an income, expense, or transfer. When
// idempotencyKey is supplied, equivalent retries within 24 hours replay the
// stored response and a different payload returns ErrIdempotencyConflict.
func (s *Service) CreateTransaction(ctx context.Context, callerID, spaceID uuid.UUID, input TransactionInput, idempotencyKey string) (CreateTransactionResult, error) {
	if idempotencyKey != "" && !idempotencyKeyExpr.MatchString(idempotencyKey) {
		return CreateTransactionResult{}, validate.New(validate.FieldError{
			Field:   "idempotency_key",
			Code:    "invalid_format",
			Message: "Idempotency-Key must be 8-128 visible ASCII characters",
		})
	}

	for attempt := 0; attempt < 2; attempt++ {
		result, retry, err := s.createTransactionAttempt(ctx, callerID, spaceID, input, idempotencyKey)
		if err != nil {
			return CreateTransactionResult{}, err
		}
		if !retry {
			return result, nil
		}
	}
	return CreateTransactionResult{}, fmt.Errorf("could not resolve concurrent idempotent transaction")
}

func (s *Service) createTransactionAttempt(ctx context.Context, callerID, spaceID uuid.UUID, input TransactionInput, idempotencyKey string) (result CreateTransactionResult, retry bool, err error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CreateTransactionResult{}, false, fmt.Errorf("begin create transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	onboarding, timezone, err := s.lockSpaceForLedgerWrite(ctx, tx, spaceID, callerID)
	if err != nil {
		return CreateTransactionResult{}, false, err
	}
	if !onboarding || timezone == "" {
		return CreateTransactionResult{}, false, ErrOnboardingRequired
	}

	today, err := currentDateInTimezone(timezone, s.now())
	if err != nil {
		return CreateTransactionResult{}, false, err
	}
	prepared, err := prepareTransaction(ctx, tx, spaceID, input, today, nil)
	if err != nil {
		return CreateTransactionResult{}, false, err
	}

	fingerprint, err := transactionFingerprint(prepared)
	if err != nil {
		return CreateTransactionResult{}, false, err
	}

	if idempotencyKey != "" {
		if _, err := tx.Exec(ctx,
			`DELETE FROM idempotency_records
			 WHERE space_id = $1 AND endpoint = $2 AND key = $3 AND expires_at <= now()`,
			spaceID, idempotencyCreateTransactionEndpoint, idempotencyKey,
		); err != nil {
			return CreateTransactionResult{}, false, fmt.Errorf("clean expired idempotency record: %w", err)
		}

		var (
			existingFingerprint []byte
			replayStatus        int16
			replayBody          []byte
		)
		err := tx.QueryRow(ctx,
			`SELECT request_fingerprint, response_status, response_body
			 FROM idempotency_records
			 WHERE space_id = $1 AND endpoint = $2 AND key = $3`,
			spaceID, idempotencyCreateTransactionEndpoint, idempotencyKey,
		).Scan(&existingFingerprint, &replayStatus, &replayBody)
		switch {
		case err == nil:
			if !bytes.Equal(existingFingerprint, fingerprint) {
				return CreateTransactionResult{}, false, ErrIdempotencyConflict
			}
			return CreateTransactionResult{
				Replayed:     true,
				ReplayStatus: int(replayStatus),
				ReplayBody:   replayBody,
			}, false, nil
		case !errors.Is(err, pgx.ErrNoRows):
			return CreateTransactionResult{}, false, fmt.Errorf("look up idempotency record: %w", err)
		}
	}

	created, err := scanTransaction(tx.QueryRow(ctx,
		`INSERT INTO transactions
		   (space_id, type, amount_minor, date, note, source_account_id, target_account_id, category_id)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		 RETURNING id, space_id, type, amount_minor, date, note,
		           source_account_id, target_account_id, category_id, created_at, updated_at`,
		spaceID, prepared.Type, prepared.AmountMinor, prepared.Date, prepared.Note,
		uuidValue(prepared.SourceAccountID), uuidValue(prepared.TargetAccountID), uuidValue(prepared.CategoryID),
	))
	if err != nil {
		return CreateTransactionResult{}, false, fmt.Errorf("insert transaction: %w", err)
	}

	if idempotencyKey != "" {
		responseBody, err := json.Marshal(created)
		if err != nil {
			return CreateTransactionResult{}, false, fmt.Errorf("encode idempotent response: %w", err)
		}
		_, err = tx.Exec(ctx,
			`INSERT INTO idempotency_records
			   (space_id, endpoint, key, request_fingerprint, response_status, response_body)
			 VALUES ($1, $2, $3, $4, 201, $5)`,
			spaceID, idempotencyCreateTransactionEndpoint, idempotencyKey, fingerprint, responseBody,
		)
		if err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "idempotency_records_pkey" {
				return CreateTransactionResult{}, true, nil
			}
			return CreateTransactionResult{}, false, fmt.Errorf("insert idempotency record: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return CreateTransactionResult{}, false, fmt.Errorf("commit create transaction: %w", err)
	}
	return CreateTransactionResult{Transaction: created}, false, nil
}

func (s *Service) GetTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID) (Transaction, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return Transaction{}, err
	}
	transaction, err := scanTransaction(s.pool.QueryRow(ctx,
		transactionSelect+` WHERE space_id = $1 AND id = $2`,
		spaceID, transactionID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Transaction{}, ErrNotFound
	}
	if err != nil {
		return Transaction{}, fmt.Errorf("get transaction: %w", err)
	}
	return transaction, nil
}

// UpdateTransaction fully replaces an existing transaction and applies the
// archived-reference exception only when the type and that reference are
// unchanged.
func (s *Service) UpdateTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID, input TransactionInput) (Transaction, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Transaction{}, fmt.Errorf("begin update transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	onboarding, timezone, err := s.lockSpaceForLedgerWrite(ctx, tx, spaceID, callerID)
	if err != nil {
		return Transaction{}, err
	}
	if timezone == "" {
		return Transaction{}, ErrNotFound
	}
	_ = onboarding

	existing, err := scanTransaction(tx.QueryRow(ctx,
		transactionSelect+` WHERE space_id = $1 AND id = $2 FOR UPDATE`,
		spaceID, transactionID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Transaction{}, ErrNotFound
	}
	if err != nil {
		return Transaction{}, fmt.Errorf("load transaction for update: %w", err)
	}

	today, err := currentDateInTimezone(timezone, s.now())
	if err != nil {
		return Transaction{}, err
	}
	prepared, err := prepareTransaction(ctx, tx, spaceID, input, today, &existing)
	if err != nil {
		return Transaction{}, err
	}

	updated, err := scanTransaction(tx.QueryRow(ctx,
		`UPDATE transactions
		 SET type = $3, amount_minor = $4, date = $5, note = $6,
		     source_account_id = $7, target_account_id = $8, category_id = $9
		 WHERE space_id = $1 AND id = $2
		 RETURNING id, space_id, type, amount_minor, date, note,
		           source_account_id, target_account_id, category_id, created_at, updated_at`,
		spaceID, transactionID, prepared.Type, prepared.AmountMinor, prepared.Date, prepared.Note,
		uuidValue(prepared.SourceAccountID), uuidValue(prepared.TargetAccountID), uuidValue(prepared.CategoryID),
	))
	if err != nil {
		return Transaction{}, fmt.Errorf("update transaction: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Transaction{}, fmt.Errorf("commit update transaction: %w", err)
	}
	return updated, nil
}

func (s *Service) DeleteTransaction(ctx context.Context, callerID, spaceID, transactionID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, _, err := s.lockSpaceForLedgerWrite(ctx, tx, spaceID, callerID); err != nil {
		return err
	}

	var lockedID uuid.UUID
	err = tx.QueryRow(ctx,
		`SELECT id FROM transactions WHERE space_id = $1 AND id = $2 FOR UPDATE`,
		spaceID, transactionID,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("lock transaction for delete: %w", err)
	}
	if _, err := tx.Exec(ctx, `DELETE FROM transactions WHERE space_id = $1 AND id = $2`, spaceID, transactionID); err != nil {
		return fmt.Errorf("delete transaction: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete transaction: %w", err)
	}
	return nil
}

// ListTransactions returns a keyset-paginated page ordered by date, creation
// time, and id descending. All filters are combined with AND.
func (s *Service) ListTransactions(ctx context.Context, callerID, spaceID uuid.UUID, filter ListTransactionsFilter) (TransactionListResponse, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return TransactionListResponse{}, err
	}

	limit := filter.Limit
	if limit == 0 {
		limit = 50
	} else if limit < 0 {
		return TransactionListResponse{}, validate.New(validate.FieldError{Field: "limit", Code: "invalid_limit", Message: "limit must be between 1 and 100"})
	} else if limit > 100 {
		limit = 100
	}

	where, args, cursor, err := transactionConditions(spaceID, filter)
	if err != nil {
		return TransactionListResponse{}, err
	}
	query := transactionSelect + where
	addArg := func(value any) string {
		args = append(args, value)
		return fmt.Sprintf("$%d", len(args))
	}
	if cursor != nil {
		datePh := addArg(cursor.Date)
		createdPh := addArg(cursor.CreatedAt)
		idPh := addArg(cursor.ID)
		query += ` AND (date, created_at, id) < (` + datePh + `::date, ` + createdPh + `::timestamptz, ` + idPh + `::uuid)`
	}
	query += ` ORDER BY date DESC, created_at DESC, id DESC LIMIT ` + addArg(limit+1)

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return TransactionListResponse{}, fmt.Errorf("list transactions: %w", err)
	}
	defer rows.Close()

	transactions := make([]Transaction, 0, limit)
	for rows.Next() {
		transaction, err := scanTransaction(rows)
		if err != nil {
			return TransactionListResponse{}, fmt.Errorf("scan transaction: %w", err)
		}
		transactions = append(transactions, transaction)
	}
	if err := rows.Err(); err != nil {
		return TransactionListResponse{}, fmt.Errorf("iterate transactions: %w", err)
	}

	var nextCursor *string
	if len(transactions) > limit {
		transactions = transactions[:limit]
		encoded, err := encodeTransactionCursor(transactions[limit-1])
		if err != nil {
			return TransactionListResponse{}, err
		}
		nextCursor = &encoded
	}
	return TransactionListResponse{Transactions: transactions, NextCursor: nextCursor}, nil
}

// SummarizeTransactions totals the transactions matching filter. Paging fields
// are ignored. Any member may read.
func (s *Service) SummarizeTransactions(ctx context.Context, callerID, spaceID uuid.UUID, filter ListTransactionsFilter) (TransactionSummary, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return TransactionSummary{}, err
	}
	filter.Cursor = ""
	where, args, _, err := transactionConditions(spaceID, filter)
	if err != nil {
		return TransactionSummary{}, err
	}
	var summary TransactionSummary
	if err := s.pool.QueryRow(ctx,
		`SELECT count(*),
		        COALESCE(SUM(amount_minor) FILTER (WHERE type = 'income'), 0)::bigint,
		        COALESCE(SUM(amount_minor) FILTER (WHERE type = 'expense'), 0)::bigint,
		        MIN(date)::text
		 FROM transactions`+where, args...,
	).Scan(&summary.Count, &summary.IncomeMinor, &summary.ExpenseMinor, &summary.FirstDate); err != nil {
		return TransactionSummary{}, fmt.Errorf("summarize transactions: %w", err)
	}
	return summary, nil
}

// transactionConditions validates filter and builds its WHERE clause.
func transactionConditions(spaceID uuid.UUID, filter ListTransactionsFilter) (string, []any, *transactionCursor, error) {
	var fields []validate.FieldError
	transactionType := strings.ToLower(strings.TrimSpace(filter.Type))
	if transactionType != "" {
		if _, ok := transactionTypes[transactionType]; !ok {
			fields = append(fields, validate.FieldError{Field: "type", Code: "invalid_type", Message: "type must be income, expense, or transfer"})
		}
	}
	from, fromErr := validateFilterDate(filter.From)
	if fromErr != nil {
		fields = append(fields, *fromErr)
	}
	to, toErr := validateFilterDate(filter.To)
	if toErr != nil {
		fields = append(fields, *toErr)
	}
	if from != "" && to != "" && from > to {
		fields = append(fields, validate.FieldError{Field: "from", Code: "invalid_range", Message: "from must not be after to"})
	}
	var cursor *transactionCursor
	if filter.Cursor != "" {
		decoded, err := decodeTransactionCursor(filter.Cursor)
		if err != nil {
			fields = append(fields, validate.FieldError{Field: "cursor", Code: "invalid_cursor", Message: "cursor is invalid"})
		} else {
			cursor = decoded
		}
	}
	if len(fields) > 0 {
		return "", nil, nil, validate.New(fields...)
	}

	query := ` WHERE space_id = $1`
	args := []any{spaceID}
	addArg := func(value any) string {
		args = append(args, value)
		return fmt.Sprintf("$%d", len(args))
	}
	if transactionType != "" {
		query += ` AND type = ` + addArg(transactionType)
	}
	if filter.AccountID != nil {
		placeholder := addArg(*filter.AccountID)
		query += ` AND (source_account_id = ` + placeholder + ` OR target_account_id = ` + placeholder + `)`
	}
	if filter.Category != nil {
		query += ` AND category_id = ` + addArg(*filter.Category)
	}
	if from != "" {
		query += ` AND date >= ` + addArg(from) + `::date`
	}
	if to != "" {
		query += ` AND date <= ` + addArg(to) + `::date`
	}
	if search := strings.TrimSpace(filter.Query); search != "" {
		query += ` AND note ILIKE ` + addArg(escapeLikePattern(search)) + ` ESCAPE E'\\'`
	}
	return query, args, cursor, nil
}

const transactionSelect = `
SELECT id, space_id, type, amount_minor, date, note,
       source_account_id, target_account_id, category_id, created_at, updated_at
FROM transactions`

func scanTransaction(row rowScanner) (Transaction, error) {
	var (
		transaction Transaction
		dateValue   time.Time
		note        pgtype.Text
		source      pgtype.UUID
		target      pgtype.UUID
		category    pgtype.UUID
	)
	if err := row.Scan(
		&transaction.ID, &transaction.SpaceID, &transaction.Type, &transaction.AmountMinor,
		&dateValue, &note, &source, &target, &category, &transaction.CreatedAt, &transaction.UpdatedAt,
	); err != nil {
		return Transaction{}, err
	}
	transaction.Date = dateValue.Format("2006-01-02")
	if note.Valid {
		value := note.String
		transaction.Note = &value
	}
	transaction.SourceAccountID = uuidPointer(source)
	transaction.TargetAccountID = uuidPointer(target)
	transaction.CategoryID = uuidPointer(category)
	transaction.CreatedAt = transaction.CreatedAt.UTC()
	transaction.UpdatedAt = transaction.UpdatedAt.UTC()
	return transaction, nil
}

func prepareTransaction(ctx context.Context, tx pgx.Tx, spaceID uuid.UUID, input TransactionInput, today string, existing *Transaction) (preparedTransaction, error) {
	var fields []validate.FieldError
	prepared := preparedTransaction{
		Type:            strings.ToLower(strings.TrimSpace(input.Type)),
		AmountMinor:     input.AmountMinor,
		Date:            strings.TrimSpace(input.Date),
		SourceAccountID: input.SourceAccountID,
		TargetAccountID: input.TargetAccountID,
		CategoryID:      input.CategoryID,
	}

	if _, ok := transactionTypes[prepared.Type]; !ok {
		fields = append(fields, validate.FieldError{Field: "type", Code: "invalid_type", Message: "type must be income, expense, or transfer"})
	}
	if prepared.AmountMinor < 1 || prepared.AmountMinor > maxMoneyMinor {
		fields = append(fields, validate.FieldError{Field: "amount_minor", Code: "out_of_range", Message: "amount_minor must be greater than zero and within range"})
	}
	if prepared.Date == "" {
		fields = append(fields, validate.FieldError{Field: "date", Code: "required", Message: "date is required"})
	} else if len(prepared.Date) != 10 {
		fields = append(fields, validate.FieldError{Field: "date", Code: "invalid_date", Message: "date must use YYYY-MM-DD"})
	} else if _, err := time.Parse("2006-01-02", prepared.Date); err != nil {
		fields = append(fields, validate.FieldError{Field: "date", Code: "invalid_date", Message: "date must be a valid YYYY-MM-DD date"})
	} else if prepared.Date < "1900-01-01" {
		fields = append(fields, validate.FieldError{Field: "date", Code: "too_early", Message: "date must not be before 1900-01-01"})
	} else if prepared.Date > today {
		fields = append(fields, validate.FieldError{Field: "date", Code: "future_date", Message: "date must not be in the future"})
	}

	if input.Note != nil {
		trimmed := strings.TrimSpace(*input.Note)
		if trimmed != "" {
			if utf8.RuneCountInString(trimmed) > maxTransactionNoteRunes {
				fields = append(fields, validate.FieldError{Field: "note", Code: "too_long", Message: "note must be at most 500 characters"})
			} else {
				prepared.Note = &trimmed
			}
		}
	}

	if _, typeOK := transactionTypes[prepared.Type]; typeOK {
		switch prepared.Type {
		case "income":
			if prepared.SourceAccountID != nil {
				fields = append(fields, validate.FieldError{Field: "source_account_id", Code: "must_be_empty", Message: "income must not have a source account"})
			}
			if prepared.TargetAccountID == nil {
				fields = append(fields, validate.FieldError{Field: "target_account_id", Code: "required", Message: "income requires a target account"})
			}
			if prepared.CategoryID == nil {
				fields = append(fields, validate.FieldError{Field: "category_id", Code: "required", Message: "income requires a category"})
			}
		case "expense":
			if prepared.TargetAccountID != nil {
				fields = append(fields, validate.FieldError{Field: "target_account_id", Code: "must_be_empty", Message: "expense must not have a target account"})
			}
			if prepared.SourceAccountID == nil {
				fields = append(fields, validate.FieldError{Field: "source_account_id", Code: "required", Message: "expense requires a source account"})
			}
			if prepared.CategoryID == nil {
				fields = append(fields, validate.FieldError{Field: "category_id", Code: "required", Message: "expense requires a category"})
			}
		case "transfer":
			if prepared.CategoryID != nil {
				fields = append(fields, validate.FieldError{Field: "category_id", Code: "must_be_empty", Message: "transfer must not have a category"})
			}
			if prepared.SourceAccountID == nil {
				fields = append(fields, validate.FieldError{Field: "source_account_id", Code: "required", Message: "transfer requires a source account"})
			}
			if prepared.TargetAccountID == nil {
				fields = append(fields, validate.FieldError{Field: "target_account_id", Code: "required", Message: "transfer requires a target account"})
			}
			if prepared.SourceAccountID != nil && prepared.TargetAccountID != nil && *prepared.SourceAccountID == *prepared.TargetAccountID {
				fields = append(fields, validate.FieldError{Field: "target_account_id", Code: "same_account", Message: "transfer source and target accounts must be different"})
			}
		}
	}

	if len(fields) > 0 {
		return preparedTransaction{}, validate.New(fields...)
	}

	sameType := existing != nil && existing.Type == prepared.Type
	if prepared.SourceAccountID != nil {
		if fieldErr := checkAccountReference(ctx, tx, spaceID, *prepared.SourceAccountID, "source_account_id", sameType && existing.SourceAccountID != nil && *existing.SourceAccountID == *prepared.SourceAccountID); fieldErr != nil {
			fields = append(fields, *fieldErr)
		}
	}
	if prepared.TargetAccountID != nil {
		if fieldErr := checkAccountReference(ctx, tx, spaceID, *prepared.TargetAccountID, "target_account_id", sameType && existing.TargetAccountID != nil && *existing.TargetAccountID == *prepared.TargetAccountID); fieldErr != nil {
			fields = append(fields, *fieldErr)
		}
	}
	if prepared.CategoryID != nil {
		expectedKind := prepared.Type // income/expense
		if fieldErr := checkCategoryReference(ctx, tx, spaceID, *prepared.CategoryID, expectedKind, "category_id", sameType && existing.CategoryID != nil && *existing.CategoryID == *prepared.CategoryID); fieldErr != nil {
			fields = append(fields, *fieldErr)
		}
	}
	if len(fields) > 0 {
		return preparedTransaction{}, validate.New(fields...)
	}
	return prepared, nil
}

func checkAccountReference(ctx context.Context, tx pgx.Tx, spaceID, accountID uuid.UUID, field string, allowArchived bool) *validate.FieldError {
	var archivedAt pgtype.Timestamptz
	err := tx.QueryRow(ctx,
		`SELECT archived_at FROM accounts WHERE space_id = $1 AND id = $2 FOR SHARE`,
		spaceID, accountID,
	).Scan(&archivedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return &validate.FieldError{Field: field, Code: "account_not_found", Message: "account does not exist in this space"}
	}
	if err != nil {
		return &validate.FieldError{Field: field, Code: "account_lookup_failed", Message: "account could not be validated"}
	}
	if archivedAt.Valid && !allowArchived {
		return &validate.FieldError{Field: field, Code: "account_archived", Message: "account is archived"}
	}
	return nil
}

func checkCategoryReference(ctx context.Context, tx pgx.Tx, spaceID, categoryID uuid.UUID, expectedKind, field string, allowArchived bool) *validate.FieldError {
	var (
		kind       string
		archivedAt pgtype.Timestamptz
	)
	err := tx.QueryRow(ctx,
		`SELECT kind, archived_at FROM categories WHERE space_id = $1 AND id = $2 FOR SHARE`,
		spaceID, categoryID,
	).Scan(&kind, &archivedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return &validate.FieldError{Field: field, Code: "category_not_found", Message: "category does not exist in this space"}
	}
	if err != nil {
		return &validate.FieldError{Field: field, Code: "category_lookup_failed", Message: "category could not be validated"}
	}
	if archivedAt.Valid && !allowArchived {
		return &validate.FieldError{Field: field, Code: "category_archived", Message: "category is archived"}
	}
	if expectedKind == "income" || expectedKind == "expense" {
		if kind != expectedKind {
			return &validate.FieldError{Field: field, Code: "category_kind_mismatch", Message: "category kind must match the transaction type"}
		}
	}
	return nil
}

// lockSpaceForLedgerWrite takes a share lock on the space row (blocking space
// settings/deletion while still allowing concurrent ledger writes), requires
// an owner/editor caller, and returns onboarding state and timezone.
func (s *Service) lockSpaceForLedgerWrite(ctx context.Context, tx pgx.Tx, spaceID, callerID uuid.UUID) (bool, string, error) {
	var (
		onboarding bool
		timezone   pgtype.Text
	)
	err := tx.QueryRow(ctx,
		`SELECT onboarding_complete, timezone FROM spaces WHERE id = $1 FOR SHARE`,
		spaceID,
	).Scan(&onboarding, &timezone)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, "", ErrNotFound
	}
	if err != nil {
		return false, "", fmt.Errorf("lock space for ledger write: %w", err)
	}

	var role string
	err = tx.QueryRow(ctx,
		`SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2`,
		spaceID, callerID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, "", ErrNotFound
	}
	if err != nil {
		return false, "", fmt.Errorf("load caller role: %w", err)
	}
	if role != roleOwner && role != roleEditor {
		return false, "", ErrForbidden
	}
	return onboarding, timezone.String, nil
}

func currentDateInTimezone(timezone string, now time.Time) (string, error) {
	location, err := time.LoadLocation(timezone)
	if err != nil {
		return "", fmt.Errorf("load space timezone %q: %w", timezone, err)
	}
	return now.In(location).Format("2006-01-02"), nil
}

func validateFilterDate(raw string) (string, *validate.FieldError) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", nil
	}
	if len(value) != 10 {
		return "", &validate.FieldError{Field: "date", Code: "invalid_date", Message: "date filters must use YYYY-MM-DD"}
	}
	if _, err := time.Parse("2006-01-02", value); err != nil {
		return "", &validate.FieldError{Field: "date", Code: "invalid_date", Message: "date filters must use YYYY-MM-DD"}
	}
	return value, nil
}

func escapeLikePattern(raw string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return "%" + replacer.Replace(raw) + "%"
}

type transactionCursor struct {
	Date      string    `json:"d"`
	CreatedAt time.Time `json:"t"`
	ID        uuid.UUID `json:"i"`
}

func encodeTransactionCursor(transaction Transaction) (string, error) {
	payload, err := json.Marshal(transactionCursor{
		Date:      transaction.Date,
		CreatedAt: transaction.CreatedAt,
		ID:        transaction.ID,
	})
	if err != nil {
		return "", fmt.Errorf("encode transaction cursor: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(payload), nil
}

func decodeTransactionCursor(raw string) (*transactionCursor, error) {
	payload, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return nil, err
	}
	var cursor transactionCursor
	if err := json.Unmarshal(payload, &cursor); err != nil {
		return nil, err
	}
	if len(cursor.Date) != 10 || cursor.ID == uuid.Nil || cursor.CreatedAt.IsZero() {
		return nil, errors.New("incomplete cursor")
	}
	if _, err := time.Parse("2006-01-02", cursor.Date); err != nil {
		return nil, err
	}
	return &cursor, nil
}

func transactionFingerprint(prepared preparedTransaction) ([]byte, error) {
	payload, err := json.Marshal(struct {
		Type            string     `json:"type"`
		AmountMinor     int64      `json:"amount_minor"`
		Date            string     `json:"date"`
		Note            *string    `json:"note"`
		SourceAccountID *uuid.UUID `json:"source_account_id"`
		TargetAccountID *uuid.UUID `json:"target_account_id"`
		CategoryID      *uuid.UUID `json:"category_id"`
	}{
		Type:            prepared.Type,
		AmountMinor:     prepared.AmountMinor,
		Date:            prepared.Date,
		Note:            prepared.Note,
		SourceAccountID: prepared.SourceAccountID,
		TargetAccountID: prepared.TargetAccountID,
		CategoryID:      prepared.CategoryID,
	})
	if err != nil {
		return nil, fmt.Errorf("fingerprint transaction request: %w", err)
	}
	sum := sha256.Sum256(payload)
	return sum[:], nil
}

func uuidValue(id *uuid.UUID) any {
	if id == nil {
		return nil
	}
	return *id
}

func uuidPointer(value pgtype.UUID) *uuid.UUID {
	if !value.Valid {
		return nil
	}
	id := uuid.UUID(value.Bytes)
	return &id
}
