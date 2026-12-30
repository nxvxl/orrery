package space

import (
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
)

var (
	ErrOnboardingRequired  = errors.New("onboarding required")
	ErrAccountHasActivity  = errors.New("account has activity")
	ErrCategoryNameTaken   = errors.New("category name taken")
	ErrCategoryIsDefault   = errors.New("category is default")
	ErrIdempotencyConflict = errors.New("idempotency conflict")
)

// CategoryInUseError means a custom category is referenced by transactions and
// needs a reassignment target before it can be deleted.
type CategoryInUseError struct {
	TransactionCount int
}

func (e *CategoryInUseError) Error() string {
	return fmt.Sprintf("category is used by %d transactions; reassign them before deleting", e.TransactionCount)
}

type Account struct {
	ID                  uuid.UUID  `json:"id"`
	SpaceID             uuid.UUID  `json:"space_id"`
	Name                string     `json:"name"`
	Type                string     `json:"type"`
	OpeningBalanceMinor int64      `json:"opening_balance_minor"`
	CurrentBalanceMinor int64      `json:"current_balance_minor"`
	TransactionCount    int64      `json:"transaction_count"`
	ArchivedAt          *time.Time `json:"archived_at"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type AccountListResponse struct {
	Accounts          []Account `json:"accounts"`
	TotalBalanceMinor int64     `json:"total_balance_minor"`
}

type AccountInput struct {
	Name                string
	Type                string
	OpeningBalanceMinor *int64
}

type UpdateAccountInput struct {
	Name                *string
	Type                *string
	OpeningBalanceMinor *int64
}

type Category struct {
	ID               uuid.UUID  `json:"id"`
	SpaceID          uuid.UUID  `json:"space_id"`
	Name             string     `json:"name"`
	Kind             string     `json:"kind"`
	IsDefault        bool       `json:"is_default"`
	TransactionCount int64      `json:"transaction_count"`
	ArchivedAt       *time.Time `json:"archived_at"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}

type CategoryListResponse struct {
	Categories []Category `json:"categories"`
}

type CategoryInput struct {
	Name string
	Kind string
}

type UpdateCategoryInput struct {
	Name *string
	Kind *string
}

type Transaction struct {
	ID              uuid.UUID  `json:"id"`
	SpaceID         uuid.UUID  `json:"space_id"`
	Type            string     `json:"type"`
	AmountMinor     int64      `json:"amount_minor"`
	Date            string     `json:"date"`
	Note            *string    `json:"note"`
	SourceAccountID *uuid.UUID `json:"source_account_id"`
	TargetAccountID *uuid.UUID `json:"target_account_id"`
	CategoryID      *uuid.UUID `json:"category_id"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type TransactionInput struct {
	Type            string
	AmountMinor     int64
	Date            string
	Note            *string
	SourceAccountID *uuid.UUID
	TargetAccountID *uuid.UUID
	CategoryID      *uuid.UUID
}

type TransactionListResponse struct {
	Transactions []Transaction `json:"transactions"`
	NextCursor   *string       `json:"next_cursor"`
}

// TransactionSummary totals every transaction matching a filter, so clients do
// not have to download the history to count or add it up.
type TransactionSummary struct {
	Count        int64 `json:"count"`
	IncomeMinor  int64 `json:"income_minor"`
	ExpenseMinor int64 `json:"expense_minor"`
	// FirstDate is the oldest matching date, or null when nothing matches.
	FirstDate *string `json:"first_date"`
}

type ListTransactionsFilter struct {
	Type      string
	AccountID *uuid.UUID
	Category  *uuid.UUID
	From      string
	To        string
	Query     string
	Limit     int
	Cursor    string
}

type CreateTransactionResult struct {
	Transaction  Transaction
	Replayed     bool
	ReplayStatus int
	ReplayBody   []byte
}

type Asset struct {
	ID                 uuid.UUID  `json:"id"`
	SpaceID            uuid.UUID  `json:"space_id"`
	Name               string     `json:"name"`
	Class              string     `json:"class"`
	PurchasePriceMinor int64      `json:"purchase_price_minor"`
	PurchaseDate       string     `json:"purchase_date"`
	Quantity           *string    `json:"quantity"`
	Unit               *string    `json:"unit"`
	SourceAccountID    *uuid.UUID `json:"source_account_id"`
	Note               *string    `json:"note"`
	CreatedByUserID    *uuid.UUID `json:"created_by_user_id"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

type AssetAllocation struct {
	Class      string `json:"class"`
	ValueMinor int64  `json:"value_minor"`
}

type AssetListResponse struct {
	Assets          []Asset           `json:"assets"`
	TotalValueMinor int64             `json:"total_value_minor"`
	Allocation      []AssetAllocation `json:"allocation"`
}

type AssetSummary struct {
	ID                 uuid.UUID  `json:"id"`
	Name               string     `json:"name"`
	Class              string     `json:"class"`
	PurchasePriceMinor int64      `json:"purchase_price_minor"`
	PurchaseDate       string     `json:"purchase_date"`
	SourceAccountID    *uuid.UUID `json:"source_account_id"`
}

type MonthSummary struct {
	Month           string   `json:"month"`
	IncomeMinor     int64    `json:"income_minor"`
	ExpensesMinor   int64    `json:"expenses_minor"`
	NetSavingsMinor int64    `json:"net_savings_minor"`
	SavingsRate     *float64 `json:"savings_rate"`
}

type NetWorthSummary struct {
	TotalMinor         int64 `json:"total_minor"`
	AccountsTotalMinor int64 `json:"accounts_total_minor"`
	AssetsTotalMinor   int64 `json:"assets_total_minor"`
}

type OverviewResponse struct {
	SpaceID            uuid.UUID              `json:"space_id"`
	Summary            MonthSummary           `json:"summary"`
	NetWorth           NetWorthSummary        `json:"net_worth"`
	DailyFlow          []DailyFlowEntry       `json:"daily_flow"`
	ExpenseByCategory  []ExpenseCategoryTotal `json:"expense_by_category"`
	AssetAllocation    []AssetAllocation      `json:"asset_allocation"`
	Assets             []AssetSummary         `json:"assets"`
	RecentTransactions []Transaction          `json:"recent_transactions"`
	HasAccounts        bool                   `json:"has_accounts"`
	HasTransactions    bool                   `json:"has_transactions"`
	HasAssets          bool                   `json:"has_assets"`
}

// DailyFlowEntry is one calendar day's income and expense totals for the
// selected month. Every day of the month is present, zero-filled.
type DailyFlowEntry struct {
	Date         string `json:"date"`
	IncomeMinor  int64  `json:"income_minor"`
	ExpenseMinor int64  `json:"expense_minor"`
}

// ExpenseCategoryTotal is one category's contribution to the selected month's
// expenses, including archived categories that still have transactions.
type ExpenseCategoryTotal struct {
	CategoryID   uuid.UUID `json:"category_id"`
	CategoryName string    `json:"category_name"`
	AmountMinor  int64     `json:"amount_minor"`
}
