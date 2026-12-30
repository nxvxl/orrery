package main

import (
	"context"
	"fmt"
	"math/rand/v2"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/space"
)

// Amounts are whole rupiah: IDR has no minor unit in this app.
const (
	demoCurrency = "IDR"
	demoTimezone = "Asia/Jakarta"
	demoMonths   = 6
)

type monthlyEntry struct {
	day      int
	kind     string // income, expense, or transfer
	amount   int64
	spread   int64 // random extra, in thousands of rupiah
	from, to string
	category string
	note     string
}

// schedule repeats every month. Income and transfers come first in the month so
// that balances stay believable.
var schedule = []monthlyEntry{
	{day: 1, kind: "income", amount: 12_500_000, to: "Bank", category: "Salary", note: "Monthly salary"},
	{day: 2, kind: "expense", amount: 3_500_000, from: "Bank", category: "Housing", note: "Apartment rent"},
	{day: 3, kind: "transfer", amount: 1_500_000, from: "Bank", to: "Cash", note: "ATM withdrawal"},
	{day: 3, kind: "transfer", amount: 1_200_000, from: "Bank", to: "E-wallet", note: "Top up"},
	{day: 4, kind: "expense", amount: 450_000, spread: 100, from: "Bank", category: "Utilities", note: "Electricity and water"},
	{day: 5, kind: "expense", amount: 350_000, from: "Credit card", category: "Utilities", note: "Home internet"},
	{day: 6, kind: "expense", amount: 650_000, spread: 250, from: "Credit card", category: "Groceries", note: "Weekly groceries"},
	{day: 7, kind: "expense", amount: 45_000, spread: 40, from: "Cash", category: "Dining", note: "Lunch"},
	{day: 8, kind: "expense", amount: 186_000, from: "Credit card", category: "Subscriptions", note: "Streaming and music"},
	{day: 9, kind: "expense", amount: 80_000, spread: 60, from: "E-wallet", category: "Transport", note: "Ride hailing"},
	{day: 11, kind: "expense", amount: 120_000, spread: 90, from: "E-wallet", category: "Dining", note: "Dinner with friends"},
	{day: 13, kind: "expense", amount: 550_000, spread: 250, from: "Bank", category: "Groceries", note: "Weekly groceries"},
	{day: 15, kind: "income", amount: 1_800_000, spread: 900, to: "Bank", category: "Freelance", note: "Side project"},
	{day: 16, kind: "expense", amount: 200_000, spread: 150, from: "Cash", category: "Health", note: "Pharmacy"},
	{day: 18, kind: "expense", amount: 90_000, spread: 50, from: "E-wallet", category: "Transport", note: "Fuel"},
	{day: 20, kind: "expense", amount: 600_000, spread: 250, from: "Credit card", category: "Groceries", note: "Weekly groceries"},
	{day: 22, kind: "expense", amount: 300_000, spread: 600, from: "Credit card", category: "Shopping", note: "Clothes and household"},
	{day: 24, kind: "expense", amount: 55_000, spread: 45, from: "Cash", category: "Dining", note: "Coffee and snacks"},
	{day: 26, kind: "transfer", amount: 2_200_000, from: "Bank", to: "Credit card", note: "Card payment"},
	{day: 28, kind: "income", amount: 35_000, spread: 20, to: "Bank", category: "Interest", note: "Savings interest"},
}

var demoAccounts = []struct {
	name, kind string
	opening    int64
}{
	{"Bank", "bank", 18_000_000},
	{"Cash", "cash", 750_000},
	{"E-wallet", "ewallet", 400_000},
	{"Credit card", "credit_card", 0},
}

var demoAssets = []struct {
	name, class, quantity, unit, from string
	price                             int64
	monthsAgo                         int
}{
	{name: "Gold bar", class: "gold", quantity: "5", unit: "gram", from: "Bank", price: 6_250_000, monthsAgo: 4},
	{name: "Gold bar", class: "gold", quantity: "3", unit: "gram", from: "Bank", price: 3_900_000, monthsAgo: 1},
	{name: "Index fund", class: "stocks", quantity: "1200", unit: "unit", from: "Bank", price: 3_000_000, monthsAgo: 3},
	// No funding account: owned before the ledger started.
	{name: "Motorcycle", class: "vehicle", price: 19_500_000, monthsAgo: 14},
}

type summary struct {
	Accounts     int
	Transactions int
	Assets       int
}

// seed registers a new user and fills their Personal space with demo data. It
// goes through the same services as the API, so the same rules apply. The data
// ends today in the demo timezone and is the same for every run on that date.
func seed(ctx context.Context, pool *pgxpool.Pool, username, passphrase string, now time.Time) (summary, error) {
	var result summary
	location, err := time.LoadLocation(demoTimezone)
	if err != nil {
		return result, fmt.Errorf("load timezone: %w", err)
	}
	today := now.In(location)

	authService, spaces := auth.NewService(pool), space.NewService(pool)
	session, err := authService.Register(ctx, auth.RegisterInput{Username: username, Password: passphrase, DisplayName: "Demo User"})
	if err != nil {
		return result, fmt.Errorf("register %q: %w", username, err)
	}
	userID := session.User.ID
	// The session is only a by-product of registering.
	if err := authService.SignOut(ctx, session.RefreshToken); err != nil {
		return result, fmt.Errorf("end registration session: %w", err)
	}

	list, err := spaces.List(ctx, userID)
	if err != nil || len(list) != 1 {
		return result, fmt.Errorf("find personal space: %d found: %w", len(list), err)
	}
	spaceID := list[0].ID
	currency, timezone := demoCurrency, demoTimezone
	if _, err := spaces.Update(ctx, userID, spaceID, space.UpdateInput{BaseCurrency: &currency, Timezone: &timezone}); err != nil {
		return result, fmt.Errorf("set up space: %w", err)
	}

	accounts := map[string]uuid.UUID{}
	for _, a := range demoAccounts {
		opening := a.opening
		created, err := spaces.CreateAccount(ctx, userID, spaceID, space.AccountInput{Name: a.name, Type: a.kind, OpeningBalanceMinor: &opening})
		if err != nil {
			return result, fmt.Errorf("create account %q: %w", a.name, err)
		}
		accounts[a.name] = created.ID
		result.Accounts++
	}

	categoryList, err := spaces.ListCategories(ctx, userID, spaceID, false)
	if err != nil {
		return result, fmt.Errorf("list categories: %w", err)
	}
	categories := map[string]uuid.UUID{}
	for _, c := range categoryList {
		categories[c.Name] = c.ID
	}
	reference := func(ids map[string]uuid.UUID, name string) (*uuid.UUID, error) {
		if name == "" {
			return nil, nil
		}
		id, ok := ids[name]
		if !ok {
			return nil, fmt.Errorf("demo data refers to unknown name %q", name)
		}
		return &id, nil
	}

	random := rand.New(rand.NewPCG(1, 2))
	thisMonth := time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, location)
	for monthsAgo := demoMonths - 1; monthsAgo >= 0; monthsAgo-- {
		month := thisMonth.AddDate(0, -monthsAgo, 0)
		for _, e := range schedule {
			date := month.AddDate(0, 0, e.day-1)
			if date.After(today) {
				continue
			}
			amount := e.amount
			if e.spread > 0 {
				amount += random.Int64N(e.spread) * 1000
			}
			source, err := reference(accounts, e.from)
			if err != nil {
				return result, err
			}
			target, err := reference(accounts, e.to)
			if err != nil {
				return result, err
			}
			category, err := reference(categories, e.category)
			if err != nil {
				return result, err
			}
			note := e.note
			if _, err := spaces.CreateTransaction(ctx, userID, spaceID, space.TransactionInput{
				Type: e.kind, AmountMinor: amount, Date: date.Format(time.DateOnly), Note: &note,
				SourceAccountID: source, TargetAccountID: target, CategoryID: category,
			}, ""); err != nil {
				return result, fmt.Errorf("create %q on %s: %w", e.note, date.Format(time.DateOnly), err)
			}
			result.Transactions++
		}
	}

	for _, a := range demoAssets {
		source, err := reference(accounts, a.from)
		if err != nil {
			return result, err
		}
		input := space.AssetInput{
			Name: a.name, Class: a.class, PurchasePriceMinor: a.price, SourceAccountID: source,
			PurchaseDate: thisMonth.AddDate(0, -a.monthsAgo, 0).Format(time.DateOnly),
		}
		if a.quantity != "" {
			quantity, unit := a.quantity, a.unit
			input.Quantity, input.Unit = &quantity, &unit
		}
		if _, err := spaces.CreateAsset(ctx, userID, spaceID, input); err != nil {
			return result, fmt.Errorf("create asset %q: %w", a.name, err)
		}
		result.Assets++
	}
	return result, nil
}
