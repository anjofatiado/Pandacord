package main

import (
	"testing"
	"time"
)

func TestFormatBytes(t *testing.T) {
	cases := []struct {
		n    int64
		want string
	}{
		{0, "0 B"},
		{512, "512 B"},
		{1023, "1023 B"},
		{1024, "1,0 KB"},
		{1536, "1,5 KB"},
		{1048576, "1,0 MB"},
		{2152807, "2,1 MB"},
		{1073741824, "1,0 GB"},
		{-5, "0 B"},
	}
	for _, tc := range cases {
		if got := FormatBytes(tc.n); got != tc.want {
			t.Errorf("FormatBytes(%d) = %q, esperado %q", tc.n, got, tc.want)
		}
	}
}

func TestFormatTime(t *testing.T) {
	if got := formatTime(time.Time{}); got != "-" {
		t.Errorf("formatTime(zero) = %q, esperado \"-\"", got)
	}
	when := time.Date(2026, 12, 7, 9, 5, 0, 0, time.Local)
	if got := formatTime(when); got != "07/12/2026 09:05" {
		t.Errorf("formatTime = %q", got)
	}
}

func TestTruncate(t *testing.T) {
	if got := truncate("curto", 10); got != "curto" {
		t.Errorf("truncate = %q", got)
	}
	if got := truncate("um texto bem longo mesmo", 10); got != "um texto …" {
		t.Errorf("truncate = %q", got)
	}
	if got := truncate("abc", 0); got != "" {
		t.Errorf("truncate com max 0 = %q", got)
	}
	if got := truncate("abc", 1); got != "…" {
		t.Errorf("truncate com max 1 = %q", got)
	}
}

func TestFirstLine(t *testing.T) {
	if got := firstLine("\n\n  primeira linha  \nsegunda\n"); got != "primeira linha" {
		t.Errorf("firstLine = %q", got)
	}
	if got := firstLine(""); got != "" {
		t.Errorf("firstLine vazio = %q", got)
	}
}

func TestPlural(t *testing.T) {
	if plural(1, "asset", "assets") != "asset" {
		t.Error("plural(1) deveria ser singular")
	}
	if plural(0, "asset", "assets") != "assets" {
		t.Error("plural(0) deveria ser plural")
	}
	if plural(2, "asset", "assets") != "assets" {
		t.Error("plural(2) deveria ser plural")
	}
}

func TestHumanDuration(t *testing.T) {
	if got := humanDuration(350 * time.Millisecond); got != "350ms" {
		t.Errorf("humanDuration = %q", got)
	}
	if got := humanDuration(90 * time.Second); got != "1m30s" {
		t.Errorf("humanDuration = %q", got)
	}
}
