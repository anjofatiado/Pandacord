#!/usr/bin/env python3
"""Confere se uma release do Pandacord existe no GitHub e se todos os assets esperados estão publicados.

Uso:
    python3 scripts/check-release.py --tag v0.1.0
    python3 scripts/check-release.py --tag mobile-v0.1.0
    python3 scripts/check-release.py                # usa a release principal mais recente
    python3 scripts/check-release.py --tag v0.1.0 --json

Autenticação: o repositório é privado, então é preciso um token com acesso
de leitura ao repo. Defina a variável de ambiente GITHUB_TOKEN (ou outra,
com --token-env). Sem token, a API do GitHub devolve 404 e o script explica
isso em vez de dizer que a release não existe.

Código de saída: 0 = release completa; 1 = release incompleta ou com
problema; 2 = erro de uso ou da API.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request

DEFAULT_REPO = "anjofatiado/Pandacord"
API_BASE = "https://api.github.com"

# Assets que não mudam de nome entre versões.
BASE_ASSETS = [
    "browser.css",
    "browser.js",
    "desktop.asar",
    "LICENSE",
    "pandacord.js",
    "PandacordInstaller.exe",
    "PandacordInstallerCli-Linux-aarch64",
    "PandacordInstallerCli-Linux-x86_64",
    "PandacordInstallerCli.exe",
    "SHA256SUMS.txt",
]

# Assets com a versão no nome: {v} vira a versão da tag (ex.: 0.1.0).
VERSIONED_MAIN_ASSETS = [
    "PandacordManager-{v}.apk",
    "PandacordMobile-{v}.apk",
]

MOBILE_ASSETS = [
    "pandacord.js",
    "PandacordManager-{v}.apk",
    "PandacordMobile-{v}.apk",
]


def parse_tag(tag):
    """Devolve (kind, version) para uma tag. kind é 'main' ou 'mobile'."""
    match = re.fullmatch(r"mobile-v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)", tag)
    if match:
        return "mobile", match.group(1)
    match = re.fullmatch(r"v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)", tag)
    if match:
        return "main", match.group(1)
    raise ValueError(
        f"tag inválida: {tag!r} (esperado vX.Y.Z ou mobile-vX.Y.Z, ex.: v0.1.0)"
    )


def expected_assets(tag):
    """Lista de assets esperados para uma tag."""
    kind, version = parse_tag(tag)
    if kind == "mobile":
        return [name.format(v=version) for name in MOBILE_ASSETS]
    return BASE_ASSETS + [
        name.format(v=version) for name in VERSIONED_MAIN_ASSETS
    ]


def github_get(path, token):
    """GET na API do GitHub. Devolve o JSON decodificado."""
    url = f"{API_BASE}{path}"
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "Pandacord-check-release",
            **({"Authorization": f"Bearer {token}"} if token else {}),
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        detail = ""
        try:
            detail = json.loads(body).get("message", "")
        except json.JSONDecodeError:
            detail = body.strip()[:200]
        hint = ""
        if exc.code in (401, 403):
            hint = " Verifique o token (GITHUB_TOKEN)."
        elif exc.code == 404 and not token:
            hint = (
                " O repositório é privado: sem token a API devolve 404 mesmo "
                "que a release exista. Defina GITHUB_TOKEN."
            )
        raise RuntimeError(f"GitHub API {exc.code} em {path}: {detail}.{hint}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Falha de rede ao acessar {url}: {exc}") from exc


def fetch_release(repo, tag, token):
    """Busca uma release por tag. Sem tag, usa a release principal mais recente."""
    if tag:
        return github_get(f"/repos/{repo}/releases/tags/{tag}", token)
    releases = github_get(f"/repos/{repo}/releases?per_page=20", token)
    for release in releases:
        if re.match(r"^v\d", release.get("tag_name", "")):
            return release
    raise RuntimeError(
        f"nenhuma release principal (vX.Y.Z) encontrada em {repo}."
    )


def check_release(release, expected):
    """Compara os assets da release com os esperados. Devolve o relatório."""
    present = {}
    for asset in release.get("assets", []):
        present[asset["name"]] = asset.get("size", 0)
    missing = [name for name in expected if name not in present]
    empty = [name for name in expected if name in present and not present[name]]
    extra = sorted(name for name in present if name not in expected)
    return {
        "tag": release.get("tag_name"),
        "name": release.get("name"),
        "draft": bool(release.get("draft")),
        "prerelease": bool(release.get("prerelease")),
        "html_url": release.get("html_url"),
        "expected": expected,
        "present": sorted(present),
        "missing": missing,
        "empty": empty,
        "extra": extra,
        "ok": not missing and not empty and not release.get("draft"),
    }


def format_report(report):
    lines = [
        f"Release: {report['tag']} — {report['name']}",
        f"URL: {report['html_url']}",
    ]
    if report["draft"]:
        lines.append("AVISO: a release está como rascunho (draft).")
    if report["prerelease"]:
        lines.append("AVISO: a release está marcada como pré-release.")
    for name in report["expected"]:
        if name in report["missing"]:
            lines.append(f"  FALTA: {name}")
        elif name in report["empty"]:
            lines.append(f"  VAZIO (0 bytes): {name}")
        else:
            lines.append(f"  OK: {name}")
    for name in report["extra"]:
        lines.append(f"  (extra, não esperado): {name}")
    lines.append(
        f"Resultado: {'COMPLETA' if report['ok'] else 'INCOMPLETA'} "
        f"({len(report['expected']) - len(report['missing']) - len(report['empty'])}"
        f"/{len(report['expected'])} assets esperados)"
    )
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Confere os assets de uma release do Pandacord no GitHub."
    )
    parser.add_argument("--tag", help="tag da release (ex.: v0.1.0, mobile-v0.1.0)")
    parser.add_argument("--repo", default=DEFAULT_REPO, help="owner/repo no GitHub")
    parser.add_argument(
        "--token-env",
        default="GITHUB_TOKEN",
        help="variável de ambiente com o token do GitHub (padrão: GITHUB_TOKEN)",
    )
    parser.add_argument("--json", action="store_true", help="saída em JSON")
    args = parser.parse_args(argv)

    token = os.environ.get(args.token_env, "")
    try:
        if args.tag:
            expected = expected_assets(args.tag)
        release = fetch_release(args.repo, args.tag, token)
        if not args.tag:
            expected = expected_assets(release["tag_name"])
    except (ValueError, RuntimeError) as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 2

    report = check_release(release, expected)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(format_report(report))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
