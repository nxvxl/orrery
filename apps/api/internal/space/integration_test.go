package space_test

// Integration tests run against a real PostgreSQL. They are skipped unless
// TEST_DATABASE_URL points at a disposable database (see `make test-db`).

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/database"
	"github.com/nxvxl/orrery/apps/api/internal/space"
)

type fixture struct {
	ctx     context.Context
	svc     *space.Service
	auth    *auth.Service
	owner   uuid.UUID
	spaceID uuid.UUID
	income  uuid.UUID
	expense uuid.UUID
	today   string
}

func setup(t *testing.T) fixture {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	if _, err := database.MigrateUp(url); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	ctx := context.Background()
	db, err := database.Open(ctx, url)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(db.Close)

	f := fixture{ctx: ctx, svc: space.NewService(db.Pool), auth: auth.NewService(db.Pool), today: time.Now().UTC().Format("2006-01-02")}
	f.owner, _ = f.user(t)

	created, err := f.svc.Create(ctx, f.owner, space.CreateInput{Name: "Books", BaseCurrency: "USD", Timezone: "UTC"})
	if err != nil {
		t.Fatalf("create space: %v", err)
	}
	f.spaceID = created.ID
	categories, err := f.svc.ListCategories(ctx, f.owner, f.spaceID, false)
	if err != nil {
		t.Fatalf("list categories: %v", err)
	}
	for _, c := range categories {
		if c.Kind == "income" {
			f.income = c.ID
		} else {
			f.expense = c.ID
		}
	}
	return f
}

func (f fixture) user(t *testing.T) (uuid.UUID, string) {
	t.Helper()
	name := "u" + uuid.NewString()[:8] + uuid.NewString()[:8]
	session, err := f.auth.Register(f.ctx, auth.RegisterInput{Username: name, Password: fmt.Sprintf("pw-%s", uuid.NewString())})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	return session.User.ID, name
}

func (f fixture) account(t *testing.T, name string, opening int64) uuid.UUID {
	t.Helper()
	a, err := f.svc.CreateAccount(f.ctx, f.owner, f.spaceID, space.AccountInput{Name: name, Type: "bank", OpeningBalanceMinor: &opening})
	if err != nil {
		t.Fatalf("create account: %v", err)
	}
	return a.ID
}

func (f fixture) post(t *testing.T, in space.TransactionInput) space.Transaction {
	t.Helper()
	in.Date = f.today
	res, err := f.svc.CreateTransaction(f.ctx, f.owner, f.spaceID, in, "")
	if err != nil {
		t.Fatalf("create %s: %v", in.Type, err)
	}
	return res.Transaction
}

func (f fixture) balances(t *testing.T) (map[uuid.UUID]space.Account, int64) {
	t.Helper()
	list, err := f.svc.ListAccounts(f.ctx, f.owner, f.spaceID, true)
	if err != nil {
		t.Fatalf("list accounts: %v", err)
	}
	byID := map[uuid.UUID]space.Account{}
	for _, a := range list.Accounts {
		byID[a.ID] = a
	}
	return byID, list.TotalBalanceMinor
}

func TestLedgerBalancesAndTotals(t *testing.T) {
	f := setup(t)
	a, b := f.account(t, "A", 1000), f.account(t, "B", -200)

	f.post(t, space.TransactionInput{Type: "income", AmountMinor: 500, TargetAccountID: &a, CategoryID: &f.income})
	spent := f.post(t, space.TransactionInput{Type: "expense", AmountMinor: 300, SourceAccountID: &a, CategoryID: &f.expense})
	f.post(t, space.TransactionInput{Type: "transfer", AmountMinor: 100, SourceAccountID: &a, TargetAccountID: &b})
	if _, err := f.svc.CreateAsset(f.ctx, f.owner, f.spaceID, space.AssetInput{
		Name: "Ring", Class: "gold", PurchasePriceMinor: 250, PurchaseDate: f.today, SourceAccountID: &a,
	}); err != nil {
		t.Fatalf("create asset: %v", err)
	}

	accounts, total := f.balances(t)
	if got := accounts[a].CurrentBalanceMinor; got != 850 { // 1000+500-300-100-250
		t.Errorf("A balance = %d, want 850", got)
	}
	if got := accounts[b].CurrentBalanceMinor; got != -100 {
		t.Errorf("B balance = %d, want -100", got)
	}
	if total != 750 {
		t.Errorf("total = %d, want 750", total)
	}
	if accounts[a].TransactionCount != 3 || accounts[b].TransactionCount != 1 {
		t.Errorf("counts = %d, %d; want 3, 1", accounts[a].TransactionCount, accounts[b].TransactionCount)
	}

	overview, err := f.svc.Overview(f.ctx, f.owner, f.spaceID, "")
	if err != nil {
		t.Fatalf("overview: %v", err)
	}
	if overview.Summary.IncomeMinor != 500 || overview.Summary.ExpensesMinor != 300 {
		t.Errorf("summary = %+v, want income 500 expenses 300", overview.Summary)
	}
	if overview.NetWorth.TotalMinor != 1000 { // accounts 750 + asset 250
		t.Errorf("net worth = %d, want 1000", overview.NetWorth.TotalMinor)
	}

	summary, err := f.svc.SummarizeTransactions(f.ctx, f.owner, f.spaceID, space.ListTransactionsFilter{AccountID: &a, Limit: 1})
	if err != nil {
		t.Fatalf("summarize: %v", err)
	}
	if summary.Count != 3 || summary.IncomeMinor != 500 || summary.ExpenseMinor != 300 || summary.FirstDate == nil || *summary.FirstDate != f.today {
		t.Errorf("summary = %+v", summary)
	}
	empty, err := f.svc.SummarizeTransactions(f.ctx, f.owner, f.spaceID, space.ListTransactionsFilter{Query: "no such note"})
	if err != nil || empty.Count != 0 || empty.FirstDate != nil {
		t.Errorf("empty summary = %+v, %v", empty, err)
	}

	if err := f.svc.DeleteTransaction(f.ctx, f.owner, f.spaceID, spent.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	accounts, _ = f.balances(t)
	if got := accounts[a].CurrentBalanceMinor; got != 1150 {
		t.Errorf("A balance after delete = %d, want 1150", got)
	}
	if err := f.svc.DeleteAccount(f.ctx, f.owner, f.spaceID, a); !errors.Is(err, space.ErrAccountHasActivity) {
		t.Errorf("delete used account error = %v", err)
	}
}

func TestPaginationVisitsEveryTransactionOnce(t *testing.T) {
	f := setup(t)
	a := f.account(t, "A", 0)
	for i := 1; i <= 5; i++ {
		f.post(t, space.TransactionInput{Type: "income", AmountMinor: int64(i), TargetAccountID: &a, CategoryID: &f.income})
	}
	seen, cursor := map[uuid.UUID]bool{}, ""
	for {
		page, err := f.svc.ListTransactions(f.ctx, f.owner, f.spaceID, space.ListTransactionsFilter{Limit: 2, Cursor: cursor})
		if err != nil {
			t.Fatalf("list: %v", err)
		}
		for _, tx := range page.Transactions {
			if seen[tx.ID] {
				t.Fatalf("transaction %s repeated", tx.ID)
			}
			seen[tx.ID] = true
		}
		if page.NextCursor == nil {
			break
		}
		cursor = *page.NextCursor
	}
	if len(seen) != 5 {
		t.Errorf("saw %d transactions, want 5", len(seen))
	}
}

func TestIdempotentCreate(t *testing.T) {
	f := setup(t)
	a := f.account(t, "A", 0)
	in := space.TransactionInput{Type: "income", AmountMinor: 10, Date: f.today, TargetAccountID: &a, CategoryID: &f.income}
	const key = "retry-key-0001"
	for i := 0; i < 2; i++ {
		res, err := f.svc.CreateTransaction(f.ctx, f.owner, f.spaceID, in, key)
		if err != nil || res.Replayed != (i == 1) {
			t.Fatalf("attempt %d: replayed=%v err=%v", i, res.Replayed, err)
		}
	}
	if accounts, _ := f.balances(t); accounts[a].CurrentBalanceMinor != 10 {
		t.Errorf("balance = %d, want 10", accounts[a].CurrentBalanceMinor)
	}
	in.AmountMinor = 11
	if _, err := f.svc.CreateTransaction(f.ctx, f.owner, f.spaceID, in, key); !errors.Is(err, space.ErrIdempotencyConflict) {
		t.Errorf("changed payload error = %v", err)
	}
}

func TestCategoryCountsAndReassignment(t *testing.T) {
	f := setup(t)
	a := f.account(t, "A", 0)
	custom, err := f.svc.CreateCategory(f.ctx, f.owner, f.spaceID, space.CategoryInput{Name: "Hobby", Kind: "expense"})
	if err != nil || custom.TransactionCount != 0 {
		t.Fatalf("create category: %+v, %v", custom, err)
	}
	f.post(t, space.TransactionInput{Type: "expense", AmountMinor: 5, SourceAccountID: &a, CategoryID: &custom.ID})

	name := "Crafts"
	renamed, err := f.svc.UpdateCategory(f.ctx, f.owner, f.spaceID, custom.ID, space.UpdateCategoryInput{Name: &name})
	if err != nil || renamed.TransactionCount != 1 {
		t.Fatalf("rename: %+v, %v", renamed, err)
	}
	var inUse *space.CategoryInUseError
	if err := f.svc.DeleteCategory(f.ctx, f.owner, f.spaceID, custom.ID, nil); !errors.As(err, &inUse) {
		t.Fatalf("delete used category error = %v", err)
	}
	if err := f.svc.DeleteCategory(f.ctx, f.owner, f.spaceID, custom.ID, &f.expense); err != nil {
		t.Fatalf("reassign: %v", err)
	}
	page, err := f.svc.ListTransactions(f.ctx, f.owner, f.spaceID, space.ListTransactionsFilter{Category: &f.expense})
	if err != nil || len(page.Transactions) != 1 {
		t.Errorf("reassigned = %d, %v", len(page.Transactions), err)
	}
}

func TestRolesAndSpaceIsolation(t *testing.T) {
	f := setup(t)
	a := f.account(t, "A", 0)
	viewer, viewerName := f.user(t)
	stranger, _ := f.user(t)

	invite, err := f.svc.CreateInvitation(f.ctx, f.owner, f.spaceID, space.InvitationInput{Username: viewerName, Role: "viewer"})
	if err != nil {
		t.Fatalf("invite: %v", err)
	}
	if _, err := f.svc.ListAccounts(f.ctx, viewer, f.spaceID, true); !errors.Is(err, space.ErrNotFound) {
		t.Errorf("pending invitee read error = %v, want not found", err)
	}
	if _, err := f.svc.AcceptInvitation(f.ctx, viewer, invite.ID); err != nil {
		t.Fatalf("accept: %v", err)
	}

	in := space.TransactionInput{Type: "income", AmountMinor: 1, Date: f.today, TargetAccountID: &a, CategoryID: &f.income}
	if _, err := f.svc.ListAccounts(f.ctx, viewer, f.spaceID, true); err != nil {
		t.Errorf("viewer read: %v", err)
	}
	if _, err := f.svc.CreateTransaction(f.ctx, viewer, f.spaceID, in, ""); !errors.Is(err, space.ErrForbidden) {
		t.Errorf("viewer write error = %v, want forbidden", err)
	}
	if _, err := f.svc.SummarizeTransactions(f.ctx, stranger, f.spaceID, space.ListTransactionsFilter{}); !errors.Is(err, space.ErrNotFound) {
		t.Errorf("stranger summary error = %v, want not found", err)
	}
	if _, err := f.svc.CreateTransaction(f.ctx, stranger, f.spaceID, in, ""); !errors.Is(err, space.ErrNotFound) {
		t.Errorf("stranger write error = %v, want not found", err)
	}

	// An account from another space must not be usable here.
	other := setup(t)
	foreign := other.account(t, "Theirs", 0)
	in.TargetAccountID = &foreign
	if _, err := f.svc.CreateTransaction(f.ctx, f.owner, f.spaceID, in, ""); err == nil {
		t.Error("cross-space account was accepted")
	}
}
