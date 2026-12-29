package space

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

// Overview returns the per-space monthly summary, net worth, asset allocation,
// asset summaries, recent transactions, and empty-state flags from one
// consistent read-only snapshot.
func (s *Service) Overview(ctx context.Context, callerID, spaceID uuid.UUID, requestedMonth string) (OverviewResponse, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("begin overview transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var role string
	err = tx.QueryRow(ctx,
		`SELECT role FROM space_members WHERE space_id = $1 AND user_id = $2`,
		spaceID, callerID,
	).Scan(&role)
	if errors.Is(err, pgx.ErrNoRows) {
		return OverviewResponse{}, ErrNotFound
	}
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("load overview caller role: %w", err)
	}

	var (
		onboarding bool
		timezone   pgtype.Text
	)
	if err := tx.QueryRow(ctx,
		`SELECT onboarding_complete, timezone FROM spaces WHERE id = $1`, spaceID,
	).Scan(&onboarding, &timezone); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return OverviewResponse{}, ErrNotFound
		}
		return OverviewResponse{}, fmt.Errorf("load overview space: %w", err)
	}
	timezoneName := "UTC"
	if timezone.Valid && timezone.String != "" {
		timezoneName = timezone.String
	}
	location, err := time.LoadLocation(timezoneName)
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("load space timezone %q: %w", timezoneName, err)
	}
	now := s.now().In(location)
	currentMonth := now.Format("2006-01")

	month := strings.TrimSpace(requestedMonth)
	if month == "" {
		month = currentMonth
	}
	if fieldErr := validateOverviewMonth(month, currentMonth); fieldErr != nil {
		return OverviewResponse{}, validate.New(*fieldErr)
	}
	monthStart, err := time.Parse("2006-01", month)
	if err != nil {
		return OverviewResponse{}, validate.New(validate.FieldError{Field: "month", Code: "invalid_month", Message: "month must use YYYY-MM"})
	}
	rangeStart := monthStart.Format("2006-01-02")
	rangeEnd := monthStart.AddDate(0, 1, 0).Format("2006-01-02")

	response := OverviewResponse{SpaceID: spaceID}
	response.Summary.Month = month

	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(SUM(amount_minor) FILTER (WHERE type = 'income'), 0)::bigint,
		        COALESCE(SUM(amount_minor) FILTER (WHERE type = 'expense'), 0)::bigint
		 FROM transactions
		 WHERE space_id = $1 AND type IN ('income', 'expense')
		   AND date >= $2::date AND date < $3::date`,
		spaceID, rangeStart, rangeEnd,
	).Scan(&response.Summary.IncomeMinor, &response.Summary.ExpensesMinor); err != nil {
		return OverviewResponse{}, fmt.Errorf("overview monthly summary: %w", err)
	}
	response.Summary.NetSavingsMinor = response.Summary.IncomeMinor - response.Summary.ExpensesMinor
	response.Summary.SavingsRate = computeSavingsRate(response.Summary.IncomeMinor, response.Summary.ExpensesMinor)

	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(SUM(current_balance_minor), 0)::bigint FROM account_balances WHERE space_id = $1`,
		spaceID,
	).Scan(&response.NetWorth.AccountsTotalMinor); err != nil {
		return OverviewResponse{}, fmt.Errorf("overview accounts total: %w", err)
	}

	rows, err := tx.Query(ctx, assetSelect+`
		WHERE space_id = $1
		ORDER BY purchase_date DESC, created_at DESC, id DESC`, spaceID)
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("overview assets: %w", err)
	}
	assets, err := collectAssets(rows)
	if err != nil {
		return OverviewResponse{}, err
	}
	assetList := buildAssetListResponse(assets)
	response.NetWorth.AssetsTotalMinor = assetList.TotalValueMinor
	response.NetWorth.TotalMinor = response.NetWorth.AccountsTotalMinor + response.NetWorth.AssetsTotalMinor
	response.AssetAllocation = assetList.Allocation
	response.Assets = make([]AssetSummary, 0, len(assets))
	for _, asset := range assets {
		response.Assets = append(response.Assets, AssetSummary{
			ID:                 asset.ID,
			Name:               asset.Name,
			Class:              asset.Class,
			PurchasePriceMinor: asset.PurchasePriceMinor,
			PurchaseDate:       asset.PurchaseDate,
			SourceAccountID:    asset.SourceAccountID,
		})
	}
	response.HasAssets = len(assets) > 0

	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM accounts WHERE space_id = $1)`, spaceID).Scan(&response.HasAccounts); err != nil {
		return OverviewResponse{}, fmt.Errorf("overview has_accounts: %w", err)
	}
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM transactions WHERE space_id = $1)`, spaceID).Scan(&response.HasTransactions); err != nil {
		return OverviewResponse{}, fmt.Errorf("overview has_transactions: %w", err)
	}

	recentRows, err := tx.Query(ctx, transactionSelect+`
		WHERE space_id = $1
		ORDER BY date DESC, created_at DESC, id DESC
		LIMIT 5`, spaceID)
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("overview recent transactions: %w", err)
	}
	response.RecentTransactions = make([]Transaction, 0, 5)
	for recentRows.Next() {
		transaction, err := scanTransaction(recentRows)
		if err != nil {
			recentRows.Close()
			return OverviewResponse{}, fmt.Errorf("scan recent transaction: %w", err)
		}
		response.RecentTransactions = append(response.RecentTransactions, transaction)
	}
	if err := recentRows.Err(); err != nil {
		recentRows.Close()
		return OverviewResponse{}, fmt.Errorf("iterate recent transactions: %w", err)
	}
	recentRows.Close()
	_ = role
	_ = onboarding

	if err := tx.Commit(ctx); err != nil {
		return OverviewResponse{}, fmt.Errorf("commit overview read: %w", err)
	}
	return response, nil
}

func validateOverviewMonth(month, currentMonth string) *validate.FieldError {
	if len(month) != 7 {
		return &validate.FieldError{Field: "month", Code: "invalid_month", Message: "month must use YYYY-MM"}
	}
	if _, err := time.Parse("2006-01", month); err != nil {
		return &validate.FieldError{Field: "month", Code: "invalid_month", Message: "month must be a valid YYYY-MM value"}
	}
	if month < "1900-01" {
		return &validate.FieldError{Field: "month", Code: "too_early", Message: "month must not be before 1900-01"}
	}
	if month > currentMonth {
		return &validate.FieldError{Field: "month", Code: "future_month", Message: "month must not be in the future"}
	}
	return nil
}

func computeSavingsRate(income, expenses int64) *float64 {
	if income == 0 {
		return nil
	}
	rate := math.Round((float64(income-expenses)/float64(income)*100)*10) / 10
	return &rate
}
