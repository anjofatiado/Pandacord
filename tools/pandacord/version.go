package main

import (
	"encoding/json"
	"fmt"
	"runtime"
	"strconv"
	"strings"
)

// Version is the current Pandacord version. It must match the version used
// by the project releases (tags are named v<Version>).
const Version = "0.1.0"

// BuildCommit is filled in at build time with:
//
//	go build -ldflags "-X main.BuildCommit=<hash>"
//
// It defaults to "dev" for local builds without that flag.
var BuildCommit = "dev"

// runtimeVersion returns the Go toolchain version used to build this
// binary, for example "go1.22.5".
func runtimeVersion() string {
	return runtime.Version()
}

// SemVer is a semantic version: MAJOR.MINOR.PATCH with an optional
// pre-release suffix such as "-beta.1". Build metadata (the part after a
// "+") is accepted by ParseSemVer but ignored by Compare, as the semver
// specification requires.
type SemVer struct {
	Major uint64
	Minor uint64
	Patch uint64
	Pre   string
}

// String renders the version back in its canonical form.
func (v SemVer) String() string {
	base := fmt.Sprintf("%d.%d.%d", v.Major, v.Minor, v.Patch)
	if v.Pre != "" {
		return base + "-" + v.Pre
	}
	return base
}

// IsZero reports whether the version is 0.0.0 without a pre-release tag.
// ParseSemVer returns the zero version for empty input.
func (v SemVer) IsZero() bool {
	return v.Major == 0 && v.Minor == 0 && v.Patch == 0 && v.Pre == ""
}

// MarshalJSON renders the version as a JSON string, for example "0.1.0".
func (v SemVer) MarshalJSON() ([]byte, error) {
	return json.Marshal(v.String())
}

// UnmarshalJSON parses a JSON string back into a SemVer.
func (v *SemVer) UnmarshalJSON(data []byte) error {
	var s string
	if err := json.Unmarshal(data, &s); err != nil {
		return err
	}
	parsed, err := ParseSemVer(s)
	if err != nil {
		return err
	}
	*v = parsed
	return nil
}

// Compare orders two versions following the semver rules:
//
//   - the numeric parts are compared first, most significant first;
//   - a version without a pre-release tag is greater than the same version
//     with one (1.0.0 > 1.0.0-beta);
//   - two pre-release tags are compared dot by dot: numeric identifiers
//     compare numerically, alphanumeric identifiers compare lexically and
//     numeric identifiers are always lower than alphanumeric ones; a tag
//     with fewer identifiers is lower when all the shared ones are equal.
//
// Compare returns -1 when v < other, 0 when they are equal and +1 when
// v > other.
func (v SemVer) Compare(other SemVer) int {
	if v.Major != other.Major {
		return compareUint(v.Major, other.Major)
	}
	if v.Minor != other.Minor {
		return compareUint(v.Minor, other.Minor)
	}
	if v.Patch != other.Patch {
		return compareUint(v.Patch, other.Patch)
	}
	return comparePreRelease(v.Pre, other.Pre)
}

// LessThan reports whether v is strictly lower than other.
func (v SemVer) LessThan(other SemVer) bool {
	return v.Compare(other) < 0
}

// GreaterThan reports whether v is strictly greater than other.
func (v SemVer) GreaterThan(other SemVer) bool {
	return v.Compare(other) > 0
}

// Equal reports whether v and other describe the same version.
func (v SemVer) Equal(other SemVer) bool {
	return v.Compare(other) == 0
}

func compareUint(a, b uint64) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	default:
		return 0
	}
}

// comparePreRelease compares two pre-release tags. An empty tag means
// "this is a stable release" and sorts above any non-empty tag.
func comparePreRelease(a, b string) int {
	if a == b {
		return 0
	}
	if a == "" {
		return 1
	}
	if b == "" {
		return -1
	}

	aParts := strings.Split(a, ".")
	bParts := strings.Split(b, ".")
	for i := 0; i < len(aParts) && i < len(bParts); i++ {
		if aParts[i] == bParts[i] {
			continue
		}
		aNum, aErr := strconv.ParseUint(aParts[i], 10, 64)
		bNum, bErr := strconv.ParseUint(bParts[i], 10, 64)
		switch {
		case aErr == nil && bErr == nil:
			return compareUint(aNum, bNum)
		case aErr == nil:
			// Numeric identifiers have lower precedence than alphanumeric.
			return -1
		case bErr == nil:
			return 1
		default:
			return strings.Compare(aParts[i], bParts[i])
		}
	}
	// All shared identifiers are equal: the tag with fewer identifiers
	// has lower precedence.
	return compareUint(uint64(len(aParts)), uint64(len(bParts)))
}

// ParseSemVer parses strings such as "v1.2.3", "1.2.3", "0.1.0-beta.1"
// and "2.0.0+build.5" into a SemVer. A leading "v" is optional and
// whitespace around the input is ignored. An empty string parses to the
// zero version without an error, which is convenient when a version file
// is missing or empty.
func ParseSemVer(s string) (SemVer, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return SemVer{}, nil
	}
	s = strings.TrimPrefix(s, "v")
	s = strings.TrimPrefix(s, "V")

	// Build metadata is ignored for comparison purposes.
	if i := strings.IndexByte(s, '+'); i >= 0 {
		s = s[:i]
	}

	var out SemVer
	rest := s
	if i := strings.IndexByte(s, '-'); i >= 0 {
		out.Pre = s[i+1:]
		rest = s[:i]
		if out.Pre == "" {
			return SemVer{}, fmt.Errorf("versão inválida %q: sufixo pré-release vazio", s)
		}
		if err := validatePreRelease(out.Pre); err != nil {
			return SemVer{}, err
		}
	}

	parts := strings.Split(rest, ".")
	if len(parts) != 3 {
		return SemVer{}, fmt.Errorf("versão inválida %q: esperado MAJOR.MINOR.PATCH", s)
	}
	numbers := make([]uint64, 3)
	for i, part := range parts {
		if part == "" {
			return SemVer{}, fmt.Errorf("versão inválida %q: componente vazio", s)
		}
		n, err := strconv.ParseUint(part, 10, 64)
		if err != nil {
			return SemVer{}, fmt.Errorf("versão inválida %q: %q não é um número", s, part)
		}
		numbers[i] = n
	}
	out.Major, out.Minor, out.Patch = numbers[0], numbers[1], numbers[2]
	return out, nil
}

// validatePreRelease rejects empty identifiers and identifiers with
// leading zeroes in numeric positions, following the semver spec.
func validatePreRelease(pre string) error {
	for _, ident := range strings.Split(pre, ".") {
		if ident == "" {
			return fmt.Errorf("versão inválida: identificador pré-release vazio")
		}
		for _, r := range ident {
			if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r == '-') {
				return fmt.Errorf("versão inválida: caractere %q no pré-release", r)
			}
		}
		if _, err := strconv.ParseUint(ident, 10, 64); err == nil && len(ident) > 1 && ident[0] == '0' {
			return fmt.Errorf("versão inválida: identificador numérico %q com zero à esquerda", ident)
		}
	}
	return nil
}

// ParseTagVersion parses a GitHub release tag such as "v0.1.0" or
// "mobile-v0.1.0" into a SemVer, ignoring any prefix before the version
// number. It returns an error when the tag contains no parseable version.
func ParseTagVersion(tag string) (SemVer, error) {
	tag = strings.TrimSpace(tag)
	// Find the first digit: everything before it is a prefix (for
	// example "v" or "mobile-v").
	start := -1
	for i := 0; i < len(tag); i++ {
		if tag[i] >= '0' && tag[i] <= '9' {
			start = i
			break
		}
	}
	if start < 0 {
		return SemVer{}, fmt.Errorf("tag %q não contém uma versão", tag)
	}
	return ParseSemVer(tag[start:])
}

// CurrentSemVer returns the version of this tool as a SemVer.
func CurrentSemVer() SemVer {
	v, err := ParseSemVer(Version)
	if err != nil {
		// Version is a compile-time constant; this should never happen.
		return SemVer{}
	}
	return v
}
