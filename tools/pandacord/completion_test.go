package main

import (
	"strings"
	"testing"
)

func TestCompletionScript(t *testing.T) {
	for _, shell := range SupportedShells() {
		script, err := CompletionScript(shell)
		if err != nil {
			t.Errorf("CompletionScript(%q): %v", shell, err)
			continue
		}
		if !strings.Contains(script, "pandacord") {
			t.Errorf("script de %q deveria mencionar pandacord", shell)
		}
		if !strings.Contains(script, "download") || !strings.Contains(script, "doctor") {
			t.Errorf("script de %q deveria listar os comandos", shell)
		}
	}
	if _, err := CompletionScript("powershell"); err == nil {
		t.Error("powershell deveria ser rejeitado")
	}
	if _, err := CompletionScript(""); err == nil {
		t.Error("shell vazio deveria ser rejeitado")
	}
	if script, err := CompletionScript("BASH"); err != nil || !strings.Contains(script, "_pandacord") {
		t.Errorf("CompletionScript deveria aceitar caixa alta: %v", err)
	}
}
