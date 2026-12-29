package space

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var (
	defaultIncomeCategories = []string{
		"Salary",
		"Freelance",
		"Gifts received",
		"Interest",
		"Other income",
	}

	defaultExpenseCategories = []string{
		"Dining",
		"Groceries",
		"Health",
		"Housing",
		"Other",
		"Shopping",
		"Subscriptions",
		"Transport",
		"Travel",
		"Utilities",
	}
)

// SeedDefaultCategories inserts the seeded default income and expense
// categories for a newly created space. It must run inside the caller's
// transaction so space creation and seeding commit together.
func SeedDefaultCategories(ctx context.Context, tx pgx.Tx, spaceID uuid.UUID) error {
	for _, name := range defaultIncomeCategories {
		if _, err := tx.Exec(ctx,
			`INSERT INTO categories (space_id, name, kind, is_default) VALUES ($1, $2, 'income', true)`,
			spaceID, name,
		); err != nil {
			return fmt.Errorf("seed income category %q: %w", name, err)
		}
	}
	for _, name := range defaultExpenseCategories {
		if _, err := tx.Exec(ctx,
			`INSERT INTO categories (space_id, name, kind, is_default) VALUES ($1, $2, 'expense', true)`,
			spaceID, name,
		); err != nil {
			return fmt.Errorf("seed expense category %q: %w", name, err)
		}
	}
	return nil
}
