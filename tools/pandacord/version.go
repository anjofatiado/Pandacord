package main

import (
	"encoding/json"
	"fmt"
	"runtime"
	"strconv"
	"strings"
)

const Version = "0.1.1"

var BuildCommit = "dev"

func runtimeVersion() string {
	return runtime.Version()
}

type SemVer struct {
	Major uint64
	Minor uint64
	Patch uint64
	Pre   string
}

func (v SemVer) String() string {
	base := fmt.Sprintf("%d.%d.%d", v.Major, v.Minor, v.Patch)
	if v.Pre != "" {
		return base + "-" + v.Pre
	}
	return base
}

func (v SemVer) IsZero() bool {
	return v.Major == 0 && v.Minor == 0 && v.Patch == 0 && v.Pre == ""
}

func (v SemVer) MarshalJSON() ([]byte, error) {
	return json.Marshal(v.String())
}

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

func (v SemVer) LessThan(other SemVer) bool {
	return v.Compare(other) < 0
}

func (v SemVer) GreaterThan(other SemVer) bool {
	return v.Compare(other) > 0
}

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
			return -1
		case bErr == nil:
			return 1
		default:
			return strings.Compare(aParts[i], bParts[i])
		}
	}
	return compareUint(uint64(len(aParts)), uint64(len(bParts)))
}

// and "2.0.0+build.5" into a SemVer. A leading "v" is optional and
func ParseSemVer(s string) (SemVer, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return SemVer{}, nil
	}
	s = strings.TrimPrefix(s, "v")
	s = strings.TrimPrefix(s, "V")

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

func ParseTagVersion(tag string) (SemVer, error) {
	tag = strings.TrimSpace(tag)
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

func CurrentSemVer() SemVer {
	v, err := ParseSemVer(Version)
	if err != nil {
		// Version is a compile-time constant; this should never happen.
		return SemVer{}
	}
	return v
}
