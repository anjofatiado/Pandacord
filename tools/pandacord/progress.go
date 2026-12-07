package main

import (
	"fmt"
	"io"
	"strings"
	"time"
)

const progressBarWidth = 32

type ProgressBar struct {
	Total int64
	Written int64
	Start time.Time

	out      io.Writer
	lastDraw time.Time
	done     bool
}

func NewProgressBar(out io.Writer, total int64) *ProgressBar {
	return &ProgressBar{
		Total: total,
		Start: time.Now(),
		out:   out,
	}
}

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

func (b *ProgressBar) Finish() {
	if b.done {
		return
	}
	b.done = true
	b.draw()
	fmt.Fprintln(b.out)
}

func (b *ProgressBar) Speed() float64 {
	elapsed := time.Since(b.Start).Seconds()
	if elapsed <= 0 {
		return 0
	}
	return float64(b.Written) / elapsed
}
