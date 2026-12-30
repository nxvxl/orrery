package main

// Runs against a real PostgreSQL; skipped unless TEST_DATABASE_URL is set.

import (
	"context"
	"crypto/rand"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/database"
)

func TestSeed(t *testing.T) {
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
	defer db.Close()

	// The first day of a month is the edge: most of that month is still ahead.
	for _, day := range []string{"2026-03-01", "2026-12-30"} {
		now, err := time.Parse(time.DateOnly, day)
		if err != nil {
			t.Fatal(err)
		}
		username := "s" + strings.ToLower(rand.Text()[:16])
		passphrase := rand.Text()
		result, err := seed(ctx, db.Pool, username, passphrase, now)
		if err != nil {
			t.Fatalf("%s: seed: %v", day, err)
		}
		if result.Accounts != 4 || result.Assets != 4 || result.Transactions <= 5*len(schedule) {
			t.Errorf("%s: result = %+v", day, result)
		}
		if _, err := auth.NewService(db.Pool).SignIn(ctx, username, passphrase); err != nil {
			t.Errorf("%s: sign in: %v", day, err)
		}

		var negative int
		if err := db.Pool.QueryRow(ctx,
			`SELECT count(*) FROM account_balances b
			 JOIN space_members m ON m.space_id = b.space_id
			 JOIN users u ON u.id = m.user_id
			 WHERE u.username = $1 AND b.type <> 'credit_card' AND b.current_balance_minor < 0`,
			username,
		).Scan(&negative); err != nil {
			t.Fatalf("balances: %v", err)
		}
		if negative != 0 {
			t.Errorf("%s: %d accounts ended with a negative balance", day, negative)
		}

		if _, err := seed(ctx, db.Pool, username, passphrase, now); !errors.Is(err, auth.ErrUsernameUnavailable) {
			t.Errorf("%s: second seed error = %v", day, err)
		}
	}
}
