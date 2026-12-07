package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestReorderFlags(t *testing.T) {
	cases := []struct {
		in   []string
		want []string
	}{
		{[]string{"windows", "--out", "/tmp/x"}, []string{"--out", "/tmp/x", "windows"}},
		{[]string{"--out", "/tmp/x", "windows"}, []string{"--out", "/tmp/x", "windows"}},
		{[]string{"windows", "--no-verify"}, []string{"--no-verify", "windows"}},
		{[]string{"--limit=3", "x"}, []string{"--limit=3", "x"}},
		{[]string{"a", "b"}, []string{"a", "b"}},
		{[]string{}, []string{}},
		{[]string{"--", "--out"}, []string{"--out"}},
	}
	valueFlags := map[string]bool{"out": true, "limit": true}
	for _, tc := range cases {
		got := reorderFlags(tc.in, valueFlags)
		if len(got) != len(tc.want) {
			t.Errorf("reorderFlags(%v) = %v, esperado %v", tc.in, got, tc.want)
			continue
		}
		for i := range got {
			if got[i] != tc.want[i] {
				t.Errorf("reorderFlags(%v) = %v, esperado %v", tc.in, got, tc.want)
				break
			}
		}
	}
}

func TestRunVersion(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"version"}, &out, &errOut); code != exitCodeOK {
		t.Errorf("run(version) = %d, esperado 0", code)
	}
	if !strings.Contains(out.String(), Version) {
		t.Errorf("saída deveria conter a versão %q: %q", Version, out.String())
	}
	if errOut.Len() != 0 {
		t.Errorf("stderr deveria estar vazio: %q", errOut.String())
	}

	out.Reset()
	if code := run([]string{"version", "--json"}, &out, &errOut); code != exitCodeOK {
		t.Errorf("run(version --json) = %d, esperado 0", code)
	}
	if !strings.Contains(out.String(), `"version": "0.1.1"`) {
		t.Errorf("saída JSON deveria conter a versão: %q", out.String())
	}

	out.Reset()
	if code := run([]string{"version", "--yaml"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(version --yaml) = %d, esperado %d", code, exitCodeUsage)
	}
}

func TestRunHelp(t *testing.T) {
	for _, args := range [][]string{{"help"}, {"-h"}, {"--help"}} {
		var out, errOut bytes.Buffer
		if code := run(args, &out, &errOut); code != exitCodeOK {
			t.Errorf("run(%v) = %d, esperado 0", args, code)
		}
		if !strings.Contains(out.String(), "pandacord") {
			t.Errorf("run(%v) deveria mostrar ajuda: %q", args, out.String())
		}
	}
}

func TestRunUnknownCommand(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"explodir"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(comando desconhecido) = %d, esperado %d", code, exitCodeUsage)
	}
	if !strings.Contains(errOut.String(), "desconhecido") {
		t.Errorf("stderr deveria dizer que o comando é desconhecido: %q", errOut.String())
	}
}

func TestRunNoArgs(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run(nil, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run() sem argumentos = %d, esperado %d", code, exitCodeUsage)
	}
}

func TestRunUpdateWithoutSubcommand(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"update"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(update) = %d, esperado %d", code, exitCodeUsage)
	}
	if code := run([]string{"update", "explodir"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(update explodir) = %d, esperado %d", code, exitCodeUsage)
	}
}

func TestRunConfigAndCompletionUsage(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"config"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(config) = %d, esperado %d", code, exitCodeUsage)
	}
	if code := run([]string{"completion"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(completion) = %d, esperado %d", code, exitCodeUsage)
	}
	if code := run([]string{"completion", "powershell"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(completion powershell) = %d, esperado %d", code, exitCodeUsage)
	}
}

func TestRunCompletion(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"completion", "bash"}, &out, &errOut); code != exitCodeOK {
		t.Errorf("run(completion bash) = %d, esperado 0", code)
	}
	if !strings.Contains(out.String(), "_pandacord") {
		t.Errorf("completion bash deveria definir _pandacord: %q", out.String())
	}
}

func TestRunDownloadWithoutAsset(t *testing.T) {
	var out, errOut bytes.Buffer
	if code := run([]string{"download"}, &out, &errOut); code != exitCodeUsage {
		t.Errorf("run(download) sem asset = %d, esperado %d", code, exitCodeUsage)
	}
}

func TestRepositoryFromEnv(t *testing.T) {
	t.Setenv("PANDACORD_REPOSITORY", "outro/repo")
	if got := repositoryFromEnv(); got != "outro/repo" {
		t.Errorf("repositoryFromEnv = %q", got)
	}
	t.Setenv("PANDACORD_REPOSITORY", "   ")
	if got := repositoryFromEnv(); got != defaultRepository {
		t.Errorf("valor vazio deveria voltar ao padrão: %q", got)
	}
}

func TestGitHubAPIFromEnv(t *testing.T) {
	t.Setenv("PANDACORD_GITHUB_API", "https://exemplo.test/api/")
	if got := githubAPIFromEnv(); got != "https://exemplo.test/api" {
		t.Errorf("githubAPIFromEnv = %q (a barra final deveria ser removida)", got)
	}
}
