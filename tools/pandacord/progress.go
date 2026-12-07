package main

import (
	"fmt"
	"io"
	"strings"
	"time"
)

// progressBarWidth is the width in characters of the bar itself.
const progressBarWidth = 32

// ProgressBar draws a single-line download progress indicator on an
// io.Writer (usually os.Stdout). It is safe to use as an io.Writer: every
// Write updates the bar, and Finish completes it with a newline.
type ProgressBar struct {
	// Total is the expected number of bytes, or -1 when unknown.
	Total int64
	// Written is how many bytes have been written so far.
	Written int64
	// Start is when the download began.
	Start time.Time

	out      io.Writer
	lastDraw time.Time
	done     bool
}

// NewProgressBar creates a bar for a download of total bytes. Pass -1
// when the size is unknown (the bar then shows bytes only).
func NewProgressBar(out io.Writer, total int64) *ProgressBar {
	return &ProgressBar{
		Total: total,
		Start: time.Now(),
		out:   out,
	}
}

// Write implements io.Writer. It counts the bytes and redraws the bar at
// most every 100ms so fast downloads do not flood the terminal.
func (b *ProgressBar) Write(p []byte) (int, error) {
	n := len(p)
	b.Written += int64(n)
	if b.done {
		return n, nil
	}
	now := time.Now()
	if now.Sub(b.lastDraw) >= 100*time.Millisecond || (b.Total > 0 && b.Written >= b.Total) {
		b.draw()
		b.lastDraw = now
	}
	return n, nil
}

// draw renders the current state on one line, using \r to overwrite it.
func (b *ProgressBar) draw() {
	elapsed := time.Since(b.Start)
	if b.Total <= 0 {
		fmt.Fprintf(b.out, "\r%s baixados (%s)  ", FormatBytes(b.Written), humanDuration(elapsed))
		return
	}
	ratio := float64(b.Written) / float64(b.Total)
	if ratio > 1 {
		ratio = 1
	}
	filled := int(ratio * progressBarWidth)
	bar := strings.Repeat("#", filled) + strings.Repeat("-", progressBarWidth-filled)
	percent := ratio * 100

	speed := ""
	if elapsed > time.Second {
		speed = "  " + FormatBytes(int64(float64(b.Written)/elapsed.Seconds())) + "/s"
	}
	eta := ""
	if ratio > 0.01 && ratio < 1 {
		remaining := time.Duration(float64(elapsed) / ratio * (1 - ratio))
		eta = "  falta " + humanDuration(remaining)
	}
	fmt.Fprintf(b.out, "\r[%s] %5.1f%%  %s / %s%s%s", bar, percent, FormatBytes(b.Written), FormatBytes(b.Total), speed, eta)
}

// Finish completes the bar, forcing one final draw and a newline so the
// next output starts on a fresh line.
func (b *ProgressBar) Finish() {
	if b.done {
		return
	}
	b.done = true
	b.draw()
	fmt.Fprintln(b.out)
}

// Speed returns the average transfer rate in bytes per second so far.
func (b *ProgressBar) Speed() float64 {
	elapsed := time.Since(b.Start).Seconds()
	if elapsed <= 0 {
		return 0
	}
	return float64(b.Written) / elapsed
}
