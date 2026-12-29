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

	dailyRows, err := tx.Query(ctx,
		`SELECT date::text,
		        COALESCE(SUM(amount_minor) FILTER (WHERE type = 'income'), 0)::bigint,
		        COALESCE(SUM(amount_minor) FILTER (WHERE type = 'expense'), 0)::bigint
		 FROM transactions
		 WHERE space_id = $1 AND type IN ('income', 'expense')
		   AND date >= $2::date AND date < $3::date
		 GROUP BY date
		 ORDER BY date`,
		spaceID, rangeStart, rangeEnd,
	)
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("overview daily flow: %w", err)
	}
	dailyTotals := make(map[string]DailyFlowEntry)
	for dailyRows.Next() {
		var entry DailyFlowEntry
		if err := dailyRows.Scan(&entry.Date, &entry.IncomeMinor, &entry.ExpenseMinor); err != nil {
			dailyRows.Close()
			return OverviewResponse{}, fmt.Errorf("scan overview daily flow: %w", err)
		}
		dailyTotals[entry.Date] = entry
	}
	if err := dailyRows.Err(); err != nil {
		dailyRows.Close()
		return OverviewResponse{}, fmt.Errorf("iterate overview daily flow: %w", err)
	}
	dailyRows.Close()
	response.DailyFlow = buildDailyFlow(monthStart, dailyTotals)

	categoryRows, err := tx.Query(ctx,
		`SELECT c.id, c.name, SUM(t.amount_minor)::bigint
		 FROM transactions t
		 JOIN categories c ON c.space_id = t.space_id AND c.id = t.category_id
		 WHERE t.space_id = $1 AND t.type = 'expense'
		   AND t.date >= $2::date AND t.date < $3::date
		 GROUP BY c.id, c.name
		 ORDER BY SUM(t.amount_minor) DESC, lower(c.name), c.id`,
		spaceID, rangeStart, rangeEnd,
	)
	if err != nil {
		return OverviewResponse{}, fmt.Errorf("overview expense by category: %w", err)
	}
	response.ExpenseByCategory = make([]ExpenseCategoryTotal, 0)
	for categoryRows.Next() {
		var total ExpenseCategoryTotal
		if err := categoryRows.Scan(&total.CategoryID, &total.CategoryName, &total.AmountMinor); err != nil {
			categoryRows.Close()
			return OverviewResponse{}, fmt.Errorf("scan overview expense by category: %w", err)
		}
		response.ExpenseByCategory = append(response.ExpenseByCategory, total)
	}
	if err := categoryRows.Err(); err != nil {
		categoryRows.Close()
		return OverviewResponse{}, fmt.Errorf("iterate overview expense by category: %w", err)
	}
	categoryRows.Close()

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

// buildDailyFlow returns one entry for every calendar day in the month that
// starts at monthStart, filling days without activity with zeros.
func buildDailyFlow(monthStart time.Time, byDate map[string]DailyFlowEntry) []DailyFlowEntry {
	days := monthStart.AddDate(0, 1, -1).Day()
	flow := make([]DailyFlowEntry, 0, days)
	for day := 1; day <= days; day++ {
		date := monthStart.AddDate(0, 0, day-1).Format("2006-01-02")
		entry := DailyFlowEntry{Date: date}
		if total, ok := byDate[date]; ok {
			entry.IncomeMinor = total.IncomeMinor
			entry.ExpenseMinor = total.ExpenseMinor
		}
		flow = append(flow, entry)
	}
	return flow
}

func computeSavingsRate(income, expenses int64) *float64 {
	if income == 0 {
		return nil
	}
	rate := math.Round((float64(income-expenses)/float64(income)*100)*10) / 10
	return &rate
}
