#!/usr/bin/env python3
"""Sobe a versão do Pandacord em todos os arquivos canônicos.

Uso:
    python3 scripts/bump-version.py 0.1.1            # só mostra o diff (dry-run)
    python3 scripts/bump-version.py 0.1.1 --write    # aplica de verdade
    python3 scripts/bump-version.py 0.2.0-beta.1 --write --include-mobile

Por padrão o script NÃO altera nada: ele só mostra o diff e diz o que faria.
Use --write para aplicar.

Arquivos canônicos (sempre atualizados):
    package.json, mod/package.json, web/package.json
    (campo "version") e tools/pandacord/version.go (const Version).

Com --include-mobile, também atualiza:
    mobile/app/build.gradle (versionName) e
    mobile-native/scripts/build.mjs (versão do bundle).

O script NÃO altera:
    - lockfiles (mod/pnpm-lock.yaml, mobile-native/bun.lock): rode
      pnpm install / bun install depois para regenerá-los;
    - versionCode do Manager: ele é um input do disparo manual do workflow
      mobile-manager.yml, não um valor fixo no código;
    - versionName padrão do Manager (mobile-manager/.../build.gradle.kts):
      é sobrescrito pelo workflow;
    - docs, workflows e testes que citam a versão antiga como exemplo.

Depois de aplicar, o script lista os outros arquivos que ainda mencionam a
versão antiga, para revisão manual.

Código de saída: 0 = ok; 1 = erro (versão inválida, arquivos divergentes,
nenhuma alteração aplicada); 2 = erro de uso.
"""

import argparse
import difflib
import os
import re
import sys
from pathlib import Path

SEMVER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$")

# (caminho relativo à raiz do repo, padrão regex com {old} e {new})
CANONICAL_EDITS = [
    # O grupo (\s*:\s*) preserva o espaçamento original (o web/package.json
    # é minificado: "version":"0.1.0" sem espaço).
    ("package.json", r'"version"(\s*:\s*)"{old}"', r'"version"\1"{new}"'),
    ("mod/package.json", r'"version"(\s*:\s*)"{old}"', r'"version"\1"{new}"'),
    ("web/package.json", r'"version"(\s*:\s*)"{old}"', r'"version"\1"{new}"'),
    ("tools/pandacord/version.go", r'const Version = "{old}"', 'const Version = "{new}"'),
]

MOBILE_EDITS = [
    ("mobile/app/build.gradle", r'versionName "{old}"', 'versionName "{new}"'),
    (
        "mobile-native/scripts/build.mjs",
        r'version:\s*`"v{old}"`',
        'version: `"v{new}"`',
    ),
]

# Arquivos ignorados na varredura por menções à versão antiga.
SKIP_DIRS = {".git", "node_modules", "dist", "dist-server", ".next", "out"}
SKIP_SUFFIXES = (".lock", ".lockb", ".png", ".jpg", ".jpeg", ".gif", ".webp",
                 ".ico", ".mp4", ".asar", ".apk", ".exe", ".zip", ".gz")
SCAN_SUFFIXES = (".json", ".js", ".mjs", ".ts", ".tsx", ".md", ".yml", ".yaml",
                 ".toml", ".gradle", ".kts", ".go", ".txt", ".sh")
MAX_SCAN_BYTES = 1_000_000


def repo_root(explicit=None):
    if explicit:
        return Path(explicit).resolve()
    # scripts/ fica na raiz do repo.
    return Path(__file__).resolve().parent.parent


def read_current_version(root):
    """Lê a versão atual do package.json da raiz."""
    text = (root / "package.json").read_text(encoding="utf-8")
    match = re.search(r'"version"\s*:\s*"([^"]+)"', text)
    if not match:
        raise RuntimeError("não achei o campo \"version\" em package.json")
    return match.group(1)


def apply_edit(text, pattern, replacement, path):
    """Aplica uma substituição exata; exige exatamente uma ocorrência."""
    matches = re.findall(pattern, text)
    if len(matches) != 1:
        raise RuntimeError(
            f"{path}: esperado 1 ocorrência do padrão, achei {len(matches)}"
        )
    return re.sub(pattern, replacement, text, count=1)


def compute_edits(root, old, new, include_mobile):
    """Devolve [(caminho, texto_antigo, texto_novo)] para os arquivos canônicos."""
    edits = []
    specs = list(CANONICAL_EDITS) + (list(MOBILE_EDITS) if include_mobile else [])
    for rel, pattern_tpl, replacement_tpl in specs:
        path = root / rel
        if not path.is_file():
            print(f"AVISO: {rel} não existe, pulando.", file=sys.stderr)
            continue
        old_text = path.read_text(encoding="utf-8")
        pattern = pattern_tpl.format(old=re.escape(old))
        replacement = replacement_tpl.format(new=new)
        new_text = apply_edit(old_text, pattern, replacement, rel)
        if new_text != old_text:
            edits.append((rel, old_text, new_text))
    return edits


def scan_other_mentions(root, old):
    """Lista arquivos (fora dos canônicos) que ainda citam a versão antiga."""
    mentions = []
    canonical = {rel for rel, _, _ in CANONICAL_EDITS + MOBILE_EDITS}
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            path = Path(dirpath) / name
            rel = str(path.relative_to(root))
            if rel in canonical or path.suffix not in SCAN_SUFFIXES:
                continue
            if name.endswith(SKIP_SUFFIXES):
                continue
            try:
                if path.stat().st_size > MAX_SCAN_BYTES:
                    continue
                if old in path.read_text(encoding="utf-8", errors="ignore"):
                    mentions.append(rel)
            except OSError:
                continue
    return sorted(mentions)


def show_diff(rel, old_text, new_text):
    diff = difflib.unified_diff(
        old_text.splitlines(keepends=True),
        new_text.splitlines(keepends=True),
        fromfile=f"a/{rel}",
        tofile=f"b/{rel}",
    )
    print("".join(diff), end="")


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Sobe a versão do Pandacord nos arquivos canônicos."
    )
    parser.add_argument("version", help="nova versão (ex.: 0.1.1, 0.2.0-beta.1)")
    parser.add_argument(
        "--write", action="store_true",
        help="aplica as alterações (sem isso, só mostra o diff)",
    )
    parser.add_argument(
        "--include-mobile", action="store_true",
        help="inclui também mobile/app/build.gradle e mobile-native/scripts/build.mjs",
    )
    parser.add_argument(
        "--root", default=None,
        help="raiz do repo (padrão: pasta acima de scripts/)",
    )
    args = parser.parse_args(argv)

    if not SEMVER_RE.match(args.version):
        print(
            f"Erro: versão inválida: {args.version!r} "
            "(esperado X.Y.Z, com -pré-release opcional).",
            file=sys.stderr,
        )
        return 2

    root = repo_root(args.root)
    if not (root / "package.json").is_file():
        print(f"Erro: {root} não parece ser a raiz do repo (sem package.json).",
              file=sys.stderr)
        return 2

    try:
        old = read_current_version(root)
    except RuntimeError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 1
    if old == args.version:
        print(f"A versão já é {old}. Nada a fazer.")
        return 0

    try:
        edits = compute_edits(root, old, args.version, args.include_mobile)
    except RuntimeError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 1

    if not edits:
        print("Nenhum arquivo canônico precisou mudar. Verifique a versão atual:")
        print(f"  atual: {old}  nova: {args.version}")
        return 1

    print(f"Versão atual: {old}  →  nova: {args.version}\n")
    for rel, old_text, new_text in edits:
        show_diff(rel, old_text, new_text)
        print()

    if not args.write:
        print("Dry-run: nada foi alterado. Rode com --write para aplicar.")
        return 0

    for rel, _old_text, new_text in edits:
        (root / rel).write_text(new_text, encoding="utf-8")
        print(f"Atualizado: {rel}")
    print("\nLembrete: rode pnpm install / bun install para regenerar os lockfiles,")
    print("e confira o versionCode do Manager no disparo manual do workflow.")

    mentions = scan_other_mentions(root, old)
    if mentions:
        print("\nOutros arquivos que ainda mencionam a versão antiga (não alterados):")
        for rel in mentions:
            print(f"  - {rel}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
