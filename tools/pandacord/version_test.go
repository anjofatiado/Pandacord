package main

import (
	"testing"
)

func TestParseSemVerEdgeCases(t *testing.T) {
	// Pre-release numérico com zero à esquerda é inválido.
	if _, err := ParseSemVer("1.0.0-01"); err == nil {
		t.Error("1.0.0-01 deveria falhar")
	}
	// Build metadata não afeta a comparação.
	a, _ := ParseSemVer("1.0.0+20130313144700")
	b, _ := ParseSemVer("1.0.0+exp.sha.5114f85")
	if !a.Equal(b) {
		t.Error("build metadata não deveria afetar a igualdade")
	}
	// Pre-release 1.0.0-0.3.7 < 1.0.0-0.3.7.1 e < 1.0.0.
	c, _ := ParseSemVer("1.0.0-0.3.7")
	d, _ := ParseSemVer("1.0.0-0.3.7.1")
	if !c.LessThan(d) || !d.LessThan(SemVer{Major: 1}) {
		t.Error("ordenação de pre-release com números falhou")
	}
	// Tag com prefixo longo.
	v, err := ParseTagVersion("pandacord-v2.3.4-rc.2")
	if err != nil || v.String() != "2.3.4-rc.2" {
		t.Errorf("ParseTagVersion = %v, %v", v, err)
	}
}

func TestParseSemVer(t *testing.T) {
	cases := []struct {
		input string
		want  SemVer
	}{
		{"0.1.0", SemVer{Major: 0, Minor: 1, Patch: 0}},
		{"v0.1.0", SemVer{Major: 0, Minor: 1, Patch: 0}},
		{"V1.2.3", SemVer{Major: 1, Minor: 2, Patch: 3}},
		{"  1.2.3  ", SemVer{Major: 1, Minor: 2, Patch: 3}},
		{"1.0.0-beta.1", SemVer{Major: 1, Patch: 0, Pre: "beta.1"}},
		{"2.0.0+build.5", SemVer{Major: 2}},
		{"1.2.3-rc.1+build.9", SemVer{Major: 1, Minor: 2, Patch: 3, Pre: "rc.1"}},
		{"10.20.30", SemVer{Major: 10, Minor: 20, Patch: 30}},
		{"", SemVer{}},
	}
	for _, tc := range cases {
		got, err := ParseSemVer(tc.input)
		if err != nil {
			t.Errorf("ParseSemVer(%q) devolveu erro inesperado: %v", tc.input, err)
			continue
		}
		if got != tc.want {
			t.Errorf("ParseSemVer(%q) = %+v, esperado %+v", tc.input, got, tc.want)
		}
	}
}

func TestParseSemVerInvalid(t *testing.T) {
	invalid := []string{
		"1.2",
		"1.2.3.4",
		"a.b.c",
		"1..3",
		"1.2.x",
		"1.0.0-",
		"1.0.0-01",
		"1.0.0-beta..1",
		"1.0.0-bad_char!",
		"v",
		"-1.2.3",
	}
	for _, input := range invalid {
		if _, err := ParseSemVer(input); err == nil {
			t.Errorf("ParseSemVer(%q) deveria falhar, mas passou", input)
		}
	}
}

func TestSemVerString(t *testing.T) {
	cases := []struct {
		v    SemVer
		want string
	}{
		{SemVer{Major: 0, Minor: 1, Patch: 0}, "0.1.0"},
		{SemVer{Major: 1, Minor: 2, Patch: 3, Pre: "beta.1"}, "1.2.3-beta.1"},
		{SemVer{}, "0.0.0"},
	}
	for _, tc := range cases {
		if got := tc.v.String(); got != tc.want {
			t.Errorf("(%+v).String() = %q, esperado %q", tc.v, got, tc.want)
		}
	}
}

func TestSemVerCompare(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"0.1.0", "0.1.0", 0},
		{"0.1.0", "0.2.0", -1},
		{"0.2.0", "0.1.0", 1},
		{"1.0.0", "0.9.9", 1},
		{"1.0.0", "1.0.1", -1},
		{"1.0.0-alpha", "1.0.0", -1},
		{"1.0.0", "1.0.0-alpha", 1},
		{"1.0.0-alpha", "1.0.0-alpha.1", -1},
		{"1.0.0-alpha.1", "1.0.0-alpha.beta", -1},
		{"1.0.0-alpha.beta", "1.0.0-beta", -1},
		{"1.0.0-beta", "1.0.0-beta.2", -1},
		{"1.0.0-beta.2", "1.0.0-beta.11", -1},
		{"1.0.0-beta.11", "1.0.0-rc.1", -1},
		{"1.0.0-rc.1", "1.0.0", -1},
		{"1.0.0+build.1", "1.0.0+build.2", 0},
		{"v0.1.0", "0.1.0", 0},
	}
	for _, tc := range cases {
		a, err := ParseSemVer(tc.a)
		if err != nil {
			t.Fatalf("ParseSemVer(%q): %v", tc.a, err)
		}
		b, err := ParseSemVer(tc.b)
		if err != nil {
			t.Fatalf("ParseSemVer(%q): %v", tc.b, err)
		}
		if got := a.Compare(b); got != tc.want {
			t.Errorf("Compare(%q, %q) = %d, esperado %d", tc.a, tc.b, got, tc.want)
		}
		if tc.want < 0 && !a.LessThan(b) {
			t.Errorf("LessThan(%q, %q) deveria ser true", tc.a, tc.b)
		}
		if tc.want > 0 && !a.GreaterThan(b) {
			t.Errorf("GreaterThan(%q, %q) deveria ser true", tc.a, tc.b)
		}
		if tc.want == 0 && !a.Equal(b) {
			t.Errorf("Equal(%q, %q) deveria ser true", tc.a, tc.b)
		}
	}
}

func TestParseTagVersion(t *testing.T) {
	cases := []struct {
		tag  string
		want string
	}{
		{"v0.1.0", "0.1.0"},
		{"mobile-v0.1.0", "0.1.0"},
		{"v1.4.3", "1.4.3"},
		{"release-2.0.0-beta.1", "2.0.0-beta.1"},
	}
	for _, tc := range cases {
		got, err := ParseTagVersion(tc.tag)
		if err != nil {
			t.Errorf("ParseTagVersion(%q) devolveu erro: %v", tc.tag, err)
			continue
		}
		if got.String() != tc.want {
			t.Errorf("ParseTagVersion(%q) = %q, esperado %q", tc.tag, got.String(), tc.want)
		}
	}
	for _, tag := range []string{"", "latest", "nightly"} {
		if _, err := ParseTagVersion(tag); err == nil {
			t.Errorf("ParseTagVersion(%q) deveria falhar", tag)
		}
	}
}

func TestCurrentSemVer(t *testing.T) {
	v := CurrentSemVer()
	if v.String() != Version {
		t.Errorf("CurrentSemVer() = %q, esperado %q", v.String(), Version)
	}
	if v.IsZero() {
		t.Error("CurrentSemVer() não deveria ser a versão zero")
	}
}
