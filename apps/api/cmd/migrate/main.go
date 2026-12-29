package main

import (
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/nxvxl/orrery/apps/api/internal/config"
	"github.com/nxvxl/orrery/apps/api/internal/database"
)

const usage = "usage: migrate <up|down|version>"

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		os.Exit(1)
	}
}

func run(args []string, out io.Writer) error {
	if len(args) != 1 {
		return errors.New(usage)
	}

	command := args[0]
	switch command {
	case "up", "down", "version":
	default:
		return fmt.Errorf("unknown command %q; %s", command, usage)
	}

	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}

	switch command {
	case "up":
		result, err := database.MigrateUp(cfg.DatabaseURL)
		if err != nil {
			return err
		}
		if result.Changed {
			fmt.Fprintf(out, "migrated up: %s -> %s\n", versionLabel(result.PreviousVersion), versionLabel(result.Version))
		} else {
			fmt.Fprintf(out, "database is up to date at %s\n", versionLabel(result.Version))
		}
	case "down":
		result, err := database.MigrateDown(cfg.DatabaseURL)
		if err != nil {
			return err
		}
		if result.Changed {
			fmt.Fprintf(out, "rolled back: %s -> %s\n", versionLabel(result.PreviousVersion), versionLabel(result.Version))
		} else {
			fmt.Fprintln(out, "no migrations to roll back")
		}
	case "version":
		version, dirty, err := database.MigrationVersion(cfg.DatabaseURL)
		if err != nil {
			return err
		}
		if version == 0 {
			fmt.Fprintln(out, "no migrations applied")
			return nil
		}
		state := "clean"
		if dirty {
			state = "dirty"
		}
		fmt.Fprintf(out, "version %s (%s)\n", versionLabel(version), state)
	}
	return nil
}

func versionLabel(version uint) string {
	if version == 0 {
		return "none"
	}
	return fmt.Sprintf("%06d", version)
}
