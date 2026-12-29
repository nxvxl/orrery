package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestRunRejectsInvalidUsage(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want string
	}{
		{name: "no arguments", args: nil, want: "usage:"},
		{name: "too many arguments", args: []string{"up", "down"}, want: "usage:"},
		{name: "unknown command", args: []string{"sideways"}, want: "unknown command"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var out bytes.Buffer
			err := run(tt.args, &out)
			if err == nil {
				t.Fatal("run() error = nil, want an error")
			}
			if !strings.Contains(err.Error(), tt.want) {
				t.Errorf("run() error = %q, want it to contain %q", err, tt.want)
			}
			if out.Len() != 0 {
				t.Errorf("stdout = %q, want empty output", out.String())
			}
		})
	}
}

func TestVersionLabel(t *testing.T) {
	tests := []struct {
		version uint
		want    string
	}{
		{version: 0, want: "none"},
		{version: 1, want: "000001"},
		{version: 12, want: "000012"},
		{version: 1234567, want: "1234567"},
	}

	for _, tt := range tests {
		if got := versionLabel(tt.version); got != tt.want {
			t.Errorf("versionLabel(%d) = %q, want %q", tt.version, got, tt.want)
		}
	}
}
