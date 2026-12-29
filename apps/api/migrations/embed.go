// Package migrations embeds the SQL migration files so the migrate command can
// run without access to the source tree.
package migrations

import "embed"

// FS contains every .sql migration file in this directory.
//
//go:embed *.sql
var FS embed.FS
