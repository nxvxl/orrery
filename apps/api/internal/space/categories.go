package space

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/nxvxl/orrery/apps/api/internal/validate"
)

const categoryColumns = `id, space_id, name, kind, is_default, archived_at, created_at, updated_at,
	(SELECT count(*) FROM transactions t
	  WHERE t.space_id = categories.space_id AND t.category_id = categories.id)`

// ListCategories returns active categories by default, or all categories when
// includeArchived is true. Any member may read.
func (s *Service) ListCategories(ctx context.Context, callerID, spaceID uuid.UUID, includeArchived bool) ([]Category, error) {
	if _, err := s.callerRole(ctx, spaceID, callerID); err != nil {
		return nil, err
	}

	rows, err := s.pool.Query(ctx,
		`SELECT `+categoryColumns+`
		 FROM categories
		 WHERE space_id = $1 AND ($2 OR archived_at IS NULL)
		 ORDER BY CASE kind WHEN 'income' THEN 0 ELSE 1 END,
		          (archived_at IS NOT NULL), lower(name), id`,
		spaceID, includeArchived,
	)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer rows.Close()

	categories := make([]Category, 0)
	for rows.Next() {
		category, err := scanCategory(rows)
		if err != nil {
			return nil, fmt.Errorf("scan category: %w", err)
		}
		categories = append(categories, category)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate categories: %w", err)
	}
	return categories, nil
}

func (s *Service) CreateCategory(ctx context.Context, callerID, spaceID uuid.UUID, input CategoryInput) (Category, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Category{}, fmt.Errorf("begin create category transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return Category{}, err
	}

	var fields []validate.FieldError
	name, nameErr := normalizeCategoryName(input.Name)
	kind, kindErr := normalizeCategoryKind(input.Kind)
	if nameErr != nil {
		fields = append(fields, *nameErr)
	}
	if kindErr != nil {
		fields = append(fields, *kindErr)
	}
	if len(fields) > 0 {
		return Category{}, validate.New(fields...)
	}

	category, err := scanCategory(tx.QueryRow(ctx,
		`INSERT INTO categories (space_id, name, kind, is_default)
		 VALUES ($1, $2, $3, false)
		 RETURNING `+categoryColumns,
		spaceID, name, kind,
	))
	if err != nil {
		if isUniqueViolation(err, "categories_space_kind_name_key") {
			return Category{}, ErrCategoryNameTaken
		}
		return Category{}, fmt.Errorf("insert category: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Category{}, fmt.Errorf("commit create category: %w", err)
	}
	return category, nil
}

func (s *Service) UpdateCategory(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, input UpdateCategoryInput) (Category, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Category{}, fmt.Errorf("begin update category transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return Category{}, err
	}

	var (
		currentName string
		currentKind string
	)
	err = tx.QueryRow(ctx,
		`SELECT name, kind FROM categories WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		categoryID, spaceID,
	).Scan(&currentName, &currentKind)
	if errors.Is(err, pgx.ErrNoRows) {
		return Category{}, ErrNotFound
	}
	if err != nil {
		return Category{}, fmt.Errorf("load category for update: %w", err)
	}
	if input.Name == nil && input.Kind == nil {
		return Category{}, validate.New(validate.FieldError{Field: "body", Code: "required", Message: "at least one of name or kind is required"})
	}

	var fields []validate.FieldError
	nextName := currentName
	if input.Name != nil {
		name, fieldErr := normalizeCategoryName(*input.Name)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else {
			nextName = name
		}
	}
	if input.Kind != nil {
		kind, fieldErr := normalizeCategoryKind(*input.Kind)
		if fieldErr != nil {
			fields = append(fields, *fieldErr)
		} else if kind != currentKind {
			fields = append(fields, validate.FieldError{
				Field:   "kind",
				Code:    "kind_immutable",
				Message: "category kind cannot be changed after creation",
			})
		}
	}
	if len(fields) > 0 {
		return Category{}, validate.New(fields...)
	}

	category, err := scanCategory(tx.QueryRow(ctx,
		`UPDATE categories SET name = $3
		 WHERE id = $1 AND space_id = $2
		 RETURNING `+categoryColumns,
		categoryID, spaceID, nextName,
	))
	if err != nil {
		if isUniqueViolation(err, "categories_space_kind_name_key") {
			return Category{}, ErrCategoryNameTaken
		}
		return Category{}, fmt.Errorf("update category: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Category{}, fmt.Errorf("commit update category: %w", err)
	}
	return category, nil
}

func (s *Service) SetCategoryArchived(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, archived bool) (Category, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Category{}, fmt.Errorf("begin archive category transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return Category{}, err
	}

	var lockedID uuid.UUID
	err = tx.QueryRow(ctx,
		`SELECT id FROM categories WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		categoryID, spaceID,
	).Scan(&lockedID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Category{}, ErrNotFound
	}
	if err != nil {
		return Category{}, fmt.Errorf("lock category for archive: %w", err)
	}

	if archived {
		_, err = tx.Exec(ctx, `UPDATE categories SET archived_at = COALESCE(archived_at, now()) WHERE id = $1 AND space_id = $2`, categoryID, spaceID)
	} else {
		_, err = tx.Exec(ctx, `UPDATE categories SET archived_at = NULL WHERE id = $1 AND space_id = $2`, categoryID, spaceID)
	}
	if err != nil {
		return Category{}, fmt.Errorf("set category archive state: %w", err)
	}
	category, err := getCategoryTx(ctx, tx, spaceID, categoryID)
	if err != nil {
		return Category{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Category{}, fmt.Errorf("commit archive category: %w", err)
	}
	return category, nil
}

// DeleteCategory deletes a custom category. If transactions reference it, a
// reassignTo target (active, same kind, same space) is required and the
// reassignment plus deletion happen atomically.
func (s *Service) DeleteCategory(ctx context.Context, callerID, spaceID, categoryID uuid.UUID, reassignTo *uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete category transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := s.requireEditorTx(ctx, tx, spaceID, callerID); err != nil {
		return err
	}

	var (
		kind      string
		isDefault bool
	)
	err = tx.QueryRow(ctx,
		`SELECT kind, is_default FROM categories WHERE id = $1 AND space_id = $2 FOR UPDATE`,
		categoryID, spaceID,
	).Scan(&kind, &isDefault)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("load category for delete: %w", err)
	}
	if isDefault {
		return ErrCategoryIsDefault
	}

	var transactionCount int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM transactions WHERE space_id = $1 AND category_id = $2`,
		spaceID, categoryID,
	).Scan(&transactionCount); err != nil {
		return fmt.Errorf("count category transactions: %w", err)
	}

	if transactionCount > 0 {
		if reassignTo == nil {
			return &CategoryInUseError{TransactionCount: transactionCount}
		}
		if *reassignTo == categoryID {
			return validate.New(validate.FieldError{
				Field:   "reassign_to_category_id",
				Code:    "invalid_target",
				Message: "replacement category must be different from the category being deleted",
			})
		}

		var (
			targetKind     string
			targetArchived pgtype.Timestamptz
		)
		err := tx.QueryRow(ctx,
			`SELECT kind, archived_at FROM categories WHERE id = $1 AND space_id = $2 FOR SHARE`,
			*reassignTo, spaceID,
		).Scan(&targetKind, &targetArchived)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			return validate.New(validate.FieldError{Field: "reassign_to_category_id", Code: "target_not_found", Message: "replacement category does not exist in this space"})
		case err != nil:
			return fmt.Errorf("load reassignment category: %w", err)
		}
		if targetArchived.Valid {
			return validate.New(validate.FieldError{Field: "reassign_to_category_id", Code: "target_archived", Message: "replacement category must be active"})
		}
		if targetKind != kind {
			return validate.New(validate.FieldError{Field: "reassign_to_category_id", Code: "target_kind_mismatch", Message: "replacement category must have the same kind"})
		}

		if _, err := tx.Exec(ctx,
			`UPDATE transactions SET category_id = $3 WHERE space_id = $1 AND category_id = $2`,
			spaceID, categoryID, *reassignTo,
		); err != nil {
			return fmt.Errorf("reassign category transactions: %w", err)
		}
	}

	if _, err := tx.Exec(ctx, `DELETE FROM categories WHERE id = $1 AND space_id = $2`, categoryID, spaceID); err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete category: %w", err)
	}
	return nil
}

func getCategoryTx(ctx context.Context, tx pgx.Tx, spaceID, categoryID uuid.UUID) (Category, error) {
	category, err := scanCategory(tx.QueryRow(ctx,
		`SELECT `+categoryColumns+`
		 FROM categories WHERE id = $1 AND space_id = $2`,
		categoryID, spaceID,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return Category{}, ErrNotFound
	}
	if err != nil {
		return Category{}, fmt.Errorf("load category: %w", err)
	}
	return category, nil
}

func scanCategory(row rowScanner) (Category, error) {
	var (
		category   Category
		archivedAt pgtype.Timestamptz
	)
	if err := row.Scan(
		&category.ID, &category.SpaceID, &category.Name, &category.Kind, &category.IsDefault,
		&archivedAt, &category.CreatedAt, &category.UpdatedAt, &category.TransactionCount,
	); err != nil {
		return Category{}, err
	}
	if archivedAt.Valid {
		t := archivedAt.Time.UTC()
		category.ArchivedAt = &t
	}
	category.CreatedAt = category.CreatedAt.UTC()
	category.UpdatedAt = category.UpdatedAt.UTC()
	return category, nil
}

func normalizeCategoryName(raw string) (string, *validate.FieldError) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", &validate.FieldError{Field: "name", Code: "required", Message: "name is required"}
	}
	if utf8.RuneCountInString(name) > 60 {
		return "", &validate.FieldError{Field: "name", Code: "too_long", Message: "name must be at most 60 characters"}
	}
	return name, nil
}

func normalizeCategoryKind(raw string) (string, *validate.FieldError) {
	kind := strings.ToLower(strings.TrimSpace(raw))
	if kind == "" {
		return "", &validate.FieldError{Field: "kind", Code: "required", Message: "kind is required"}
	}
	if _, ok := categoryKinds[kind]; !ok {
		return "", &validate.FieldError{Field: "kind", Code: "invalid_kind", Message: "kind must be income or expense"}
	}
	return kind, nil
}
