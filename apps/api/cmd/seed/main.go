// Command seed creates a demo user with sample data for local development.
package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/nxvxl/orrery/apps/api/internal/auth"
	"github.com/nxvxl/orrery/apps/api/internal/config"
	"github.com/nxvxl/orrery/apps/api/internal/database"
)

func main() {
	if err := run(context.Background(), os.Getenv, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "seed:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, getenv func(string) string, out io.Writer) error {
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}
	if !cfg.IsDevelopment() {
		return errors.New("refusing to create demo data unless APP_ENV=development")
	}

	username := auth.NormalizeUsername(getenv("SEED_USERNAME"))
	if username == "" {
		username = "demo"
	}
	passphrase := getenv("SEED_PASSWORD")
	generated := passphrase == ""
	if generated {
		passphrase = strings.ToLower(rand.Text()[:16])
	}

	db, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}
	defer db.Close()

	result, err := seed(ctx, db.Pool, username, passphrase, time.Now())
	if errors.Is(err, auth.ErrUsernameUnavailable) {
		// Existing data is never changed or removed.
		fmt.Fprintf(out, "user %q already exists; nothing changed. Use SEED_USERNAME=<name> for another demo user.\n", username)
		return nil
	}
	if err != nil {
		return err
	}

	fmt.Fprintf(out, "created demo user with %d accounts, %d transactions and %d assets\n",
		result.Accounts, result.Transactions, result.Assets)
	fmt.Fprintf(out, "  username: %s\n", username)
	if generated {
		fmt.Fprintf(out, "  password: %s  (shown only now)\n", passphrase)
	} else {
		fmt.Fprintln(out, "  password: the value of SEED_PASSWORD")
	}
	return nil
}
