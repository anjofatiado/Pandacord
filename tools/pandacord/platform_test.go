package main

import (
	"testing"
)

func TestClassifyAsset(t *testing.T) {
	cases := []struct {
		name     string
		platform string
		label    string
		ok       bool
	}{
		{"PandacordInstaller.exe", "windows", "Windows (instalador)", true},
		{"pandacordinstaller.exe", "windows", "Windows (instalador)", true},
		{"PandacordInstallerCli.exe", "windows-cli", "Windows (CLI)", true},
		{"PandacordInstallerCli-Linux-x86_64", "linux-x64", "Linux x86_64 (CLI)", true},
		{"PandacordInstallerCli-Linux-aarch64", "linux-arm64", "Linux ARM64 (CLI)", true},
		{"PandacordMobile-0.1.0.apk", "android", "Android (APK)", true},
		{"desktop.asar", "asar", "desktop.asar (avançado)", true},
		{"pandacord.js", "bundle", "pandacord.js (mobile nativo)", true},
		{"PandacordManager-0.1.0.apk", "manager", "Pandacord Manager (APK)", true},
		{"SHA256SUMS.txt", "", "", false},
		{"LICENSE", "", "", false},
		{"browser.js", "", "", false},
		{"browser.css", "", "", false},
		{"PandacordInstaller.exe.sig", "", "", false},
		{"README.md", "", "", false},
		{"", "", "", false},
	}
	for _, tc := range cases {
		platform, label, ok := ClassifyAsset(tc.name)
		if platform != tc.platform || label != tc.label || ok != tc.ok {
			t.Errorf("ClassifyAsset(%q) = (%q, %q, %v), esperado (%q, %q, %v)",
				tc.name, platform, label, ok, tc.platform, tc.label, tc.ok)
		}
	}
}

func TestKnownPlatformIDs(t *testing.T) {
	ids := KnownPlatformIDs()
	if len(ids) != len(KnownPlatforms) {
		t.Fatalf("KnownPlatformIDs() devolveu %d ids, esperado %d", len(ids), len(KnownPlatforms))
	}
	seen := map[string]bool{}
	for _, id := range ids {
		if seen[id] {
			t.Errorf("id duplicado: %q", id)
		}
		seen[id] = true
		if platformByID(id) == nil {
			t.Errorf("platformByID(%q) devolveu nil", id)
		}
	}
}

func TestPlatformByNameUnknown(t *testing.T) {
	if platformByName("qualquer-coisa.zip") != nil {
		t.Error("platformByName deveria devolver nil para arquivo desconhecido")
	}
}

func TestIsChecksumAndSignatureFiles(t *testing.T) {
	if !isChecksumFile("SHA256SUMS.txt") || !isChecksumFile("sha256sums.txt") {
		t.Error("isChecksumFile deveria aceitar SHA256SUMS.txt em qualquer caixa")
	}
	if isChecksumFile("SHA256SUMS.txt.sig") {
		t.Error("isChecksumFile não deveria aceitar arquivo de assinatura")
	}
	if !isSignatureFile("arquivo.sig") || !isSignatureFile("arquivo.asc") {
		t.Error("isSignatureFile deveria aceitar .sig e .asc")
	}
	if isSignatureFile("arquivo.txt") {
		t.Error("isSignatureFile não deveria aceitar .txt")
	}
}
