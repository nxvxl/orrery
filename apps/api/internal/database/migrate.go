package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/golang-migrate/migrate/v4"
	pgxmigrate "github.com/golang-migrate/migrate/v4/database/pgx/v5"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/nxvxl/orrery/apps/api/migrations"
)

const migrationPingTimeout = 5 * time.Second

// MigrationStatus describes the schema version after a migration operation.
type MigrationStatus struct {
	Version         uint
	PreviousVersion uint
	Dirty           bool
	Changed         bool
}

// MigrateUp applies every pending migration. An already-current database is
// not an error; Changed is false in that case.
func MigrateUp(databaseURL string) (MigrationStatus, error) {
	m, err := newMigrator(databaseURL)
	if err != nil {
		return MigrationStatus{}, err
	}
	defer closeMigrator(m)

	previous, dirty, err := versionOf(m)
	if err != nil {
		return MigrationStatus{}, err
	}
	if dirty {
		return MigrationStatus{}, fmt.Errorf("database is dirty at version %d; repair it before migrating", previous)
	}

	if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return MigrationStatus{}, fmt.Errorf("apply migrations: %w", err)
	}

	version, dirty, err := versionOf(m)
	if err != nil {
		return MigrationStatus{}, err
	}
	return MigrationStatus{
		Version:         version,
		PreviousVersion: previous,
		Dirty:           dirty,
		Changed:         version != previous,
	}, nil
}

// MigrateDown rolls back the most recently applied migration.
func MigrateDown(databaseURL string) (MigrationStatus, error) {
	m, err := newMigrator(databaseURL)
	if err != nil {
		return MigrationStatus{}, err
	}
	defer closeMigrator(m)

	previous, dirty, err := versionOf(m)
	if err != nil {
		return MigrationStatus{}, err
	}
	if dirty {
		return MigrationStatus{}, fmt.Errorf("database is dirty at version %d; repair it before migrating", previous)
	}
	if previous == 0 {
		return MigrationStatus{PreviousVersion: 0, Version: 0, Changed: false}, nil
	}

	if err := m.Steps(-1); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return MigrationStatus{}, fmt.Errorf("roll back migration: %w", err)
	}

	version, dirty, err := versionOf(m)
	if err != nil {
		return MigrationStatus{}, err
	}
	return MigrationStatus{
		Version:         version,
		PreviousVersion: previous,
		Dirty:           dirty,
		Changed:         version != previous,
	}, nil
}

// MigrationVersion reports the currently applied schema version. Version 0
// means no migrations have been applied yet.
func MigrationVersion(databaseURL string) (version uint, dirty bool, err error) {
	m, err := newMigrator(databaseURL)
	if err != nil {
		return 0, false, err
	}
	defer closeMigrator(m)

	return versionOf(m)
}

func newMigrator(databaseURL string) (*migrate.Migrate, error) {
	sourceDriver, err := iofs.New(migrations.FS, ".")
	if err != nil {
		return nil, fmt.Errorf("create migration source: %w", err)
	}

	db, err := sql.Open("pgx/v5", databaseURL)
	if err != nil {
		_ = sourceDriver.Close()
		return nil, fmt.Errorf("open migration database: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(context.Background(), migrationPingTimeout)
	defer cancel()
	if err := db.PingContext(pingCtx); err != nil {
		_ = db.Close()
		_ = sourceDriver.Close()
		return nil, fmt.Errorf("ping migration database: %w", err)
	}

	databaseDriver, err := pgxmigrate.WithInstance(db, &pgxmigrate.Config{})
	if err != nil {
		_ = db.Close()
		_ = sourceDriver.Close()
		return nil, fmt.Errorf("create migration database driver: %w", err)
	}

	m, err := migrate.NewWithInstance("iofs", sourceDriver, "pgx5", databaseDriver)
	if err != nil {
		_ = databaseDriver.Close()
		_ = sourceDriver.Close()
		return nil, fmt.Errorf("create migrator: %w", err)
	}
	return m, nil
}

func versionOf(m *migrate.Migrate) (uint, bool, error) {
	version, dirty, err := m.Version()
	if errors.Is(err, migrate.ErrNilVersion) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("read migration version: %w", err)
	}
	return version, dirty, nil
}

func closeMigrator(m *migrate.Migrate) {
	_, _ = m.Close()
}
