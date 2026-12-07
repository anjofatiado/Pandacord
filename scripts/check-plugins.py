#!/usr/bin/env python3
"""Confere se os plugins próprios do Pandacord estão consistentes entre três lugares:

1. as pastas em mod/src/pandacordplugins/ (o código de verdade);
2. os cartões da página /plugins em web/index.html (lista estática do site);
3. (opcional, com --api-url) a resposta de GET /api/plugins do site rodando.

O que é conferido:
  - todo plugin com pasta precisa aparecer no site e na API;
  - todo plugin do site e da API precisa ter uma pasta com index.tsx/index.ts;
  - o número escrito no texto da página ("Dezessete plugins exclusivos")
    precisa bater com a quantidade de cartões;
  - o campo count da API precisa bater com a quantidade de plugins.

Uso:
    python3 scripts/check-plugins.py
    python3 scripts/check-plugins.py --root /caminho/do/repo
    python3 scripts/check-plugins.py --api-url http://localhost:3000

A comparação ignora maiúsculas/minúsculas (a pasta é "pandaBadges" e o
cartão é "PandaBadges").

Código de saída: 0 = tudo consistente; 1 = divergência encontrada;
2 = erro de uso (pastas/arquivos não encontrados).
"""

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

PLUGINS_REL = Path("mod/src/pandacordplugins")
SITE_REL = Path("web/index.html")

# Números por extenso em PT-BR, para conferir o texto da página.
NUMBER_WORDS = {
    "um": 1, "dois": 2, "três": 3, "tres": 3, "quatro": 4, "cinco": 5,
    "seis": 6, "sete": 7, "oito": 8, "nove": 9, "dez": 10, "onze": 11,
    "doze": 12, "treze": 13, "quatorze": 14, "catorze": 14, "quinze": 15,
    "dezesseis": 16, "dezessete": 17, "dezoito": 18, "dezenove": 19,
    "vinte": 20,
}


def repo_root(explicit=None):
    if explicit:
        return Path(explicit).resolve()
    return Path(__file__).resolve().parent.parent


def plugin_dirs(root):
    """Pastas de plugins com index.tsx ou index.ts (igual ao /api/plugins)."""
    plugins_dir = root / PLUGINS_REL
    if not plugins_dir.is_dir():
        raise RuntimeError(f"pasta de plugins não encontrada: {plugins_dir}")
    found = set()
    for entry in sorted(plugins_dir.iterdir()):
        if not entry.is_dir() or entry.name.startswith("_"):
            continue
        if (entry / "index.tsx").is_file() or (entry / "index.ts").is_file():
            found.add(entry.name.lower())
    return found


def site_plugins(root):
    """Nomes dos cartões da página /plugins e o número escrito no texto."""
    site_file = root / SITE_REL
    if not site_file.is_file():
        raise RuntimeError(f"arquivo do site não encontrado: {site_file}")
    html = site_file.read_text(encoding="utf-8")
    cards = set()
    for match in re.finditer(
        r'<article class="card">\s*<span class="card__n">Exclusivo</span>\s*<h3>([^<]+)</h3>',
        html,
    ):
        cards.add(match.group(1).strip().lower())
    stated = None
    match = re.search(r"(\w+)\s+plugins exclusivos", html, re.IGNORECASE)
    if match:
        word = match.group(1).lower()
        stated = NUMBER_WORDS.get(word)
        if stated is None and word.isdigit():
            stated = int(word)
    return cards, stated


def api_plugins(base_url):
    """Plugins de GET {base_url}/api/plugins. Devolve (nomes, count) ou None."""
    url = base_url.rstrip("/") + "/api/plugins"
    request = urllib.request.Request(
        url, headers={"User-Agent": "Pandacord-check-plugins"}
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            data = json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"{url} devolveu HTTP {exc.code}")
    except urllib.error.URLError as exc:
        raise RuntimeError(f"não consegui acessar {url}: {exc.reason}")
    plugins = data.get("plugins", [])
    names = set()
    for plugin in plugins:
        if isinstance(plugin, dict):
            names.add(str(plugin.get("id") or plugin.get("name", "")).lower())
        else:
            names.add(str(plugin).lower())
    names.discard("")
    return names, data.get("count")


def report_set(title, items):
    print(f"  {title} ({len(items)}):")
    for item in sorted(items):
        print(f"    - {item}")


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Confere a consistência dos plugins próprios do Pandacord."
    )
    parser.add_argument(
        "--root", default=None,
        help="raiz do repo (padrão: pasta acima de scripts/)",
    )
    parser.add_argument(
        "--api-url", default=None,
        help="base do site rodando (ex.: http://localhost:3000) para conferir /api/plugins",
    )
    args = parser.parse_args(argv)

    root = repo_root(args.root)
    problems = []

    try:
        dirs = plugin_dirs(root)
        cards, stated = site_plugins(root)
    except RuntimeError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        return 2

    print(f"Pastas em {PLUGINS_REL}: {len(dirs)}")
    print(f"Cartões na página /plugins: {len(cards)}")
    if stated is not None:
        print(f"Número escrito no texto da página: {stated}")

    only_dirs = dirs - cards
    only_site = cards - dirs
    if only_dirs:
        problems.append(f"plugins com pasta mas sem cartão no site: {sorted(only_dirs)}")
    if only_site:
        problems.append(f"plugins no site mas sem pasta: {sorted(only_site)}")
    if stated is not None and stated != len(cards):
        problems.append(
            f"o texto da página diz {stated} plugins exclusivos, "
            f"mas há {len(cards)} cartões"
        )

    api = None
    if args.api_url:
        try:
            api, api_count = api_plugins(args.api_url)
        except RuntimeError as exc:
            print(f"AVISO: API não conferida: {exc}")
        else:
            print(f"Plugins em GET {args.api_url.rstrip('/')}/api/plugins: {len(api)}")
            if api_count is not None and api_count != len(api):
                problems.append(
                    f"a API diz count={api_count}, mas devolveu {len(api)} plugins"
                )
            only_api = api - dirs
            only_dirs_api = dirs - api
            if only_api:
                problems.append(f"plugins na API mas sem pasta: {sorted(only_api)}")
            if only_dirs_api:
                problems.append(
                    f"plugins com pasta mas fora da API: {sorted(only_dirs_api)}"
                )

    if only_dirs:
        report_set("Só nas pastas (falta no site)", only_dirs)
    if only_site:
        report_set("Só no site (falta a pasta)", only_site)
    if api is not None:
        only_api = api - dirs
        only_dirs_api = dirs - api
        if only_api:
            report_set("Só na API (falta a pasta)", only_api)
        if only_dirs_api:
            report_set("Só nas pastas (falta na API)", only_dirs_api)

    if problems:
        print("\nDivergências encontradas:")
        for problem in problems:
            print(f"  - {problem}")
        return 1
    print("\nTudo consistente: pastas, site e API (quando conferida) batem.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
