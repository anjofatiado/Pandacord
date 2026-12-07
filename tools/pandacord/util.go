package main

import (
	"encoding/json"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"
)

// FormatBytes renders a byte count in a human readable form, for example
// "2,1 MB" (pt-BR decimal separator) or "512 B".
func FormatBytes(n int64) string {
	if n < 0 {
		n = 0
	}
	const unit = 1024
	if n < unit {
		return fmt.Sprintf("%d B", n)
	}
	units := []string{"KB", "MB", "GB", "TB", "PB"}
	value := float64(n)
	unitIndex := -1
	for value >= unit && unitIndex < len(units)-1 {
		value /= unit
		unitIndex++
	}
	text := strconv.FormatFloat(value, 'f', 1, 64)
	text = strings.Replace(text, ".", ",", 1)
	return text + " " + units[unitIndex]
}

// formatTime renders a time in a short, local, human readable form. Zero
// times render as "-".
func formatTime(t time.Time) string {
	if t.IsZero() {
		return "-"
	}
	return t.Local().Format("02/01/2006 15:04")
}

// writeJSON encodes v as indented JSON on stdout and returns exitCodeOK,
// or prints the error and returns exitCodeError.
func writeJSON(w io.Writer, v any) int {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	if err := enc.Encode(v); err != nil {
		fmt.Fprintf(w, "erro ao gerar JSON: %v\n", err)
		return exitCodeError
	}
	return exitCodeOK
}

// plural returns the singular form when n == 1 and the plural form
// otherwise. It is a tiny helper to keep user facing messages grammatical.
func plural(n int, singular, pluralForm string) string {
	if n == 1 {
		return singular
	}
	return pluralForm
}

// truncate shortens s to at most max runes, appending "…" when it was cut.
// It is used to keep long release notes readable in listings.
func truncate(s string, max int) string {
	if max <= 0 {
		return ""
	}
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	if max == 1 {
		return "…"
	}
	return string(runes[:max-1]) + "…"
}

// firstLine returns the first non-empty line of s, trimmed. It is used to
// show a one line summary of multi-line release notes.
func firstLine(s string) string {
	for _, line := range strings.Split(s, "\n") {
		if trimmed := strings.TrimSpace(line); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

// humanDuration renders a duration in a compact form such as "1m30s" or
// "350ms", dropping zero components where sensible.
func humanDuration(d time.Duration) string {
	if d < time.Second {
		return d.Round(time.Millisecond).String()
	}
	return d.Round(time.Second).String()
}
