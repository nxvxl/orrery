package space

import (
	"testing"
	"time"
)

func TestBuildDailyFlowZeroFillsFullMonth(t *testing.T) {
	monthStart, err := time.Parse("2006-01", "2026-02")
	if err != nil {
		t.Fatalf("parse month: %v", err)
	}
	input := map[string]DailyFlowEntry{
		"2026-02-03": {Date: "2026-02-03", IncomeMinor: 250000, ExpenseMinor: 4200},
		"2026-02-28": {Date: "2026-02-28", ExpenseMinor: 1900},
	}

	flow := buildDailyFlow(monthStart, input)
	if len(flow) != 28 {
		t.Fatalf("len(flow) = %d, want 28", len(flow))
	}
	if flow[0].Date != "2026-02-01" || flow[0].IncomeMinor != 0 || flow[0].ExpenseMinor != 0 {
		t.Fatalf("unexpected first day: %+v", flow[0])
	}
	if flow[2].Date != "2026-02-03" || flow[2].IncomeMinor != 250000 || flow[2].ExpenseMinor != 4200 {
		t.Fatalf("unexpected populated day: %+v", flow[2])
	}
	if flow[27].Date != "2026-02-28" || flow[27].IncomeMinor != 0 || flow[27].ExpenseMinor != 1900 {
		t.Fatalf("unexpected last day: %+v", flow[27])
	}
}

func TestBuildDailyFlowLeapYearAndEmptyMonth(t *testing.T) {
	leapStart, err := time.Parse("2006-01", "2024-02")
	if err != nil {
		t.Fatalf("parse month: %v", err)
	}
	flow := buildDailyFlow(leapStart, nil)
	if len(flow) != 29 {
		t.Fatalf("len(flow) = %d, want 29", len(flow))
	}
	if flow[len(flow)-1].Date != "2024-02-29" {
		t.Fatalf("last date = %q, want 2024-02-29", flow[len(flow)-1].Date)
	}

	decemberStart, err := time.Parse("2006-01", "2026-12")
	if err != nil {
		t.Fatalf("parse month: %v", err)
	}
	december := buildDailyFlow(decemberStart, nil)
	if len(december) != 31 {
		t.Fatalf("len(december) = %d, want 31", len(december))
	}
	if december[30].Date != "2026-12-31" {
		t.Fatalf("last date = %q, want 2026-12-31", december[30].Date)
	}
}
