package space

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

var (
	assetClasses  = []string{"gold", "silver", "stocks", "bonds", "property", "vehicle", "other"}
	assetClassSet = map[string]struct{}{
		"gold": {}, "silver": {}, "stocks": {}, "bonds": {}, "property": {}, "vehicle": {}, "other": {},
	}
	quantityExpr = regexp.MustCompile(`^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,8})?$`)
)

const assetSelect = `
SELECT id, space_id, name, class, purchase_price_minor, purchase_date,
       trim_scale(quantity)::text, unit, source_account_id, note,
       created_by_user_id, created_at, updated_at
FROM assets`

// AssetInput is the full representation used to create or replace an asset purchase.
type AssetInput struct {
	Name               string
	Class              string
	PurchasePriceMinor int64
	PurchaseDate       string
	Quantity           *string
	Unit               *string
	SourceAccountID    *uuid.UUID
	Note               *string
}

func (s *Service) ListAssets(ctx context.Context, callerID, spaceID uuid.UUID) (AssetListResponse, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return AssetListResponse{}, err
	}

	rows, err := s.pool.Query(ctx, assetSelect+`
		WHERE space_id = $1
		ORDER BY purchase_date DESC, created_at DESC, id DESC`, spaceID)
	if err != nil {
		return AssetListResponse{}, fmt.Errorf("list assets: %w", err)
	}
	assets, err := collectAssets(rows)
	if err != nil {
		return AssetListResponse{}, err
	}
	return buildAssetListResponse(assets), nil
}

func (s *Service) GetAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID) (Asset, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return Asset{}, err
	}
	asset, err := scanAsset(s.pool.QueryRow(ctx, assetSelect+` WHERE space_id = $1 AND id = $2`, spaceID, assetID))
	if errors.Is(err, pgx.ErrNoRows) {
		return Asset{}, ErrNotFound
	}
	if err != nil {
		return Asset{}, fmt.Errorf("get asset: %w", err)
	}
	return asset, nil
}

func (s *Service) CreateAsset(ctx context.Context, callerID, spaceID uuid.UUID, input AssetInput) (Asset, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Asset{}, fmt.Errorf("begin create asset transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var onboarding bool
	var timezone pgtype.Text
	err = tx.QueryRow(ctx,
		`SELECT onboarding_complete, timezone FROM spaces WHERE id = $1 FOR UPDATE`, spaceID,
	).Scan(&onboarding, &timezone)
	if errors.Is(err, pgx.ErrNoRows) {
		return Asset{}, ErrNotFound
	}
	if err != nil {
		return Asset{}, fmt.Errorf("lock space for asset create: %w", err)
	}
	role, err := lockMemberRole(ctx, tx, spaceID, callerID)
	if errors.Is(err, ErrNotFound) {
		return Asset{}, ErrNotFound
	}
	if err != nil {
		return Asset{}, err
	}
	if role != roleOwner && role != roleEditor {
		return Asset{}, ErrForbidden
	}
	if !onboarding || !timezone.Valid {
		return Asset{}, ErrOnboardingRequired
	}
	today, err := currentDateInTimezone(timezone.String, s.now())
	if err != nil {
		return Asset{}, err
	}

	prepared, fields, err := prepareAsset(ctx, tx, spaceID, input, today, nil)
	if err != nil {
		return Asset{}, err
	}
	if len(fields) > 0 {
		return Asset{}, validate.New(fields...)
	}

	created, err := scanAsset(tx.QueryRow(ctx,
		`INSERT INTO assets
		   (space_id, name, class, purchase_price_minor, purchase_date, quantity, unit,
		    source_account_id, note, created_by_user_id)
		 VALUES ($1, $2, $3, $4, $5::date, $6::numeric(20,8), $7, $8, $9, $10)
		 RETURNING id, space_id, name, class, purchase_price_minor, purchase_date,
		           trim_scale(quantity)::text, unit, source_account_id, note,
		           created_by_user_id, created_at, updated_at`,
		spaceID, prepared.Name, prepared.Class, prepared.PurchasePriceMinor, prepared.PurchaseDate,
		stringValue(prepared.Quantity), stringValue(prepared.Unit),
		uuidValue(prepared.SourceAccountID), stringValue(prepared.Note), callerID,
	))
	if err != nil {
		return Asset{}, fmt.Errorf("insert asset: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Asset{}, fmt.Errorf("commit create asset: %w", err)
	}
	return created, nil
}

func (s *Service) UpdateAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID, input AssetInput) (Asset, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Asset{}, fmt.Errorf("begin update asset transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, timezone, err := s.lockSpaceForLedgerWrite(ctx, tx, spaceID, callerID)
	if err != nil {
		return Asset{}, err
	}
	if timezone == "" {
		return Asset{}, ErrNotFound
	}
	existing, err := scanAsset(tx.QueryRow(ctx,
		assetSelect+` WHERE space_id = $1 AND id = $2 FOR UPDATE`, spaceID, assetID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Asset{}, ErrNotFound
	}
	if err != nil {
		return Asset{}, fmt.Errorf("load asset for update: %w", err)
	}
	today, err := currentDateInTimezone(timezone, s.now())
	if err != nil {
		return Asset{}, err
	}
	prepared, fields, err := prepareAsset(ctx, tx, spaceID, input, today, &existing)
	if err != nil {
		return Asset{}, err
	}
	if len(fields) > 0 {
		return Asset{}, validate.New(fields...)
	}

	updated, err := scanAsset(tx.QueryRow(ctx,
		`UPDATE assets
		 SET name = $3, class = $4, purchase_price_minor = $5, purchase_date = $6::date,
		     quantity = $7::numeric(20,8), unit = $8, source_account_id = $9, note = $10
		 WHERE space_id = $1 AND id = $2
		 RETURNING id, space_id, name, class, purchase_price_minor, purchase_date,
		           trim_scale(quantity)::text, unit, source_account_id, note,
		           created_by_user_id, created_at, updated_at`,
		spaceID, assetID, prepared.Name, prepared.Class, prepared.PurchasePriceMinor, prepared.PurchaseDate,
		stringValue(prepared.Quantity), stringValue(prepared.Unit),
		uuidValue(prepared.SourceAccountID), stringValue(prepared.Note),
	))
	if err != nil {
		return Asset{}, fmt.Errorf("update asset: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Asset{}, fmt.Errorf("commit update asset: %w", err)
	}
	return updated, nil
}

func (s *Service) DeleteAsset(ctx context.Context, callerID, spaceID, assetID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete asset transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, _, err := s.lockSpaceForLedgerWrite(ctx, tx, spaceID, callerID); err != nil {
		return err
	}
	var lockedID uuid.UUID
	err = tx.QueryRow(ctx, `SELECT id FROM assets WHERE space_id = $1 AND id = $2 FOR UPDATE`, spaceID, assetID).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("lock asset for delete: %w", err)
	}
	if _, err := tx.Exec(ctx, `DELETE FROM assets WHERE space_id = $1 AND id = $2`, spaceID, assetID); err != nil {
		return fmt.Errorf("delete asset: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete asset: %w", err)
	}
	return nil
}

func prepareAsset(ctx context.Context, tx pgx.Tx, spaceID uuid.UUID, input AssetInput, today string, existing *Asset) (AssetInput, []validate.FieldError, error) {
	prepared := AssetInput{
		PurchasePriceMinor: input.PurchasePriceMinor,
		SourceAccountID:    input.SourceAccountID,
	}
	var fields []validate.FieldError

	name := strings.TrimSpace(input.Name)
	if name == "" {
		fields = append(fields, validate.FieldError{Field: "name", Code: "required", Message: "name is required"})
	} else if utf8.RuneCountInString(name) > 100 {
		fields = append(fields, validate.FieldError{Field: "name", Code: "too_long", Message: "name must be at most 100 characters"})
	} else {
		prepared.Name = name
	}

	class := strings.ToLower(strings.TrimSpace(input.Class))
	if class == "" {
		fields = append(fields, validate.FieldError{Field: "class", Code: "required", Message: "class is required"})
	} else if _, ok := assetClassSet[class]; !ok {
		fields = append(fields, validate.FieldError{Field: "class", Code: "invalid_class", Message: "class must be gold, silver, stocks, bonds, property, vehicle, or other"})
	} else {
		prepared.Class = class
	}

	if input.PurchasePriceMinor < 0 || input.PurchasePriceMinor > maxMoneyMinor {
		fields = append(fields, validate.FieldError{Field: "purchase_price_minor", Code: "out_of_range", Message: "purchase price must be between 0 and 9,000,000,000,000,000"})
	}

	purchaseDate := strings.TrimSpace(input.PurchaseDate)
	switch {
	case purchaseDate == "":
		fields = append(fields, validate.FieldError{Field: "purchase_date", Code: "required", Message: "purchase date is required"})
	case len(purchaseDate) != 10:
		fields = append(fields, validate.FieldError{Field: "purchase_date", Code: "invalid_date", Message: "purchase date must use YYYY-MM-DD"})
	default:
		if _, err := parseDate(purchaseDate); err != nil {
			fields = append(fields, validate.FieldError{Field: "purchase_date", Code: "invalid_date", Message: "purchase date must be a valid YYYY-MM-DD date"})
		} else if purchaseDate < "1900-01-01" {
			fields = append(fields, validate.FieldError{Field: "purchase_date", Code: "too_early", Message: "purchase date must not be before 1900-01-01"})
		} else if purchaseDate > today {
			fields = append(fields, validate.FieldError{Field: "purchase_date", Code: "future_date", Message: "purchase date must not be in the future"})
		} else {
			prepared.PurchaseDate = purchaseDate
		}
	}

	if input.Quantity != nil {
		quantity := strings.TrimSpace(*input.Quantity)
		if quantity == "" || !quantityExpr.MatchString(quantity) || !hasNonZeroDigit(quantity) {
			fields = append(fields, validate.FieldError{Field: "quantity", Code: "invalid_quantity", Message: "quantity must be a positive decimal with at most 8 fractional digits"})
		} else {
			prepared.Quantity = &quantity
		}
	}

	if input.Unit != nil {
		unit := strings.TrimSpace(*input.Unit)
		if unit != "" {
			if utf8.RuneCountInString(unit) > 20 {
				fields = append(fields, validate.FieldError{Field: "unit", Code: "too_long", Message: "unit must be at most 20 characters"})
			} else {
				prepared.Unit = &unit
			}
		}
	}
	if prepared.Quantity != nil && prepared.Unit == nil {
		fields = append(fields, validate.FieldError{Field: "unit", Code: "required", Message: "unit is required when quantity is provided"})
	}

	if input.Note != nil {
		note := strings.TrimSpace(*input.Note)
		if note != "" {
			if utf8.RuneCountInString(note) > 500 {
				fields = append(fields, validate.FieldError{Field: "note", Code: "too_long", Message: "note must be at most 500 characters"})
			} else {
				prepared.Note = &note
			}
		}
	}

	if len(fields) > 0 {
		return prepared, fields, nil
	}
	if prepared.SourceAccountID != nil {
		allowArchived := existing != nil && existing.SourceAccountID != nil && *existing.SourceAccountID == *prepared.SourceAccountID
		if fieldErr := checkAccountReference(ctx, tx, spaceID, *prepared.SourceAccountID, "source_account_id", allowArchived); fieldErr != nil {
			fields = append(fields, *fieldErr)
		}
	}
	return prepared, fields, nil
}

func collectAssets(rows pgx.Rows) ([]Asset, error) {
	defer rows.Close()
	assets := make([]Asset, 0)
	for rows.Next() {
		asset, err := scanAsset(rows)
		if err != nil {
			return nil, fmt.Errorf("scan asset: %w", err)
		}
		assets = append(assets, asset)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate assets: %w", err)
	}
	return assets, nil
}

func scanAsset(row rowScanner) (Asset, error) {
	var (
		asset     Asset
		dateValue pgtype.Date
		quantity  pgtype.Text
		unit      pgtype.Text
		source    pgtype.UUID
		note      pgtype.Text
		createdBy pgtype.UUID
	)
	if err := row.Scan(
		&asset.ID, &asset.SpaceID, &asset.Name, &asset.Class, &asset.PurchasePriceMinor, &dateValue,
		&quantity, &unit, &source, &note, &createdBy, &asset.CreatedAt, &asset.UpdatedAt,
	); err != nil {
		return Asset{}, err
	}
	if dateValue.Valid {
		asset.PurchaseDate = dateValue.Time.Format("2006-01-02")
	}
	asset.Quantity = textPointer(quantity)
	asset.Unit = textPointer(unit)
	asset.SourceAccountID = uuidPointer(source)
	asset.Note = textPointer(note)
	asset.CreatedByUserID = uuidPointer(createdBy)
	asset.CreatedAt = asset.CreatedAt.UTC()
	asset.UpdatedAt = asset.UpdatedAt.UTC()
	return asset, nil
}

func buildAssetListResponse(assets []Asset) AssetListResponse {
	totals := make(map[string]int64, len(assetClasses))
	var total int64
	for _, asset := range assets {
		totals[asset.Class] += asset.PurchasePriceMinor
		total += asset.PurchasePriceMinor
	}
	allocation := make([]AssetAllocation, 0, len(assetClasses))
	for _, class := range assetClasses {
		allocation = append(allocation, AssetAllocation{Class: class, ValueMinor: totals[class]})
	}
	return AssetListResponse{Assets: assets, TotalValueMinor: total, Allocation: allocation}
}

func parseDate(value string) (time.Time, error) {
	return time.Parse("2006-01-02", value)
}

func hasNonZeroDigit(value string) bool {
	for _, r := range value {
		if r >= '1' && r <= '9' {
			return true
		}
	}
	return false
}

func stringValue(value *string) any {
	if value == nil {
		return nil
	}
	return *value
}

func textPointer(value pgtype.Text) *string {
	if !value.Valid {
		return nil
	}
	text := value.String
	return &text
}
