#!/usr/bin/env python3
"""Point the loader module's default bundle URL at the Pandacord bundle.

Usage: patch-pandacord-bundle.py <kettuxposed-checkout-dir>

Upstream, the loader downloads its bundle from the Kettu dist directory on
Codeberg. For Pandacord, the default bundle is `pandacord.js`, published on
the `mobile-updates` branch of the Pandacord repo, so every installed loader
fetches the latest published Pandacord bundle from a stable URL:

    https://raw.githubusercontent.com/anjofatiado/Pandacord/mobile-updates/pandacord.js

The loader first tries `<base>/info.json`; that file does not exist on the
branch, so it falls back to `<base>/pandacord.js` (see UpdaterModule.kt).
Enabling "Load from custom url" inside Discord still overrides this URL,
exactly like upstream.
"""
import sys
from pathlib import Path


def replace_once(path: Path, old: str, new: str) -> None:
    source = path.read_text(encoding="utf-8")
    if source.count(old) != 1:
        raise SystemExit(f"Unexpected loader URL in {path} (expected 1x {old!r}, found {source.count(old)}x)")
    path.write_text(source.replace(old, new), encoding="utf-8")


if __name__ == "__main__":
    root = Path(sys.argv[1])
    updater = root / "app/src/main/kotlin/io/github/revenge/xposed/modules/UpdaterModule.kt"
    replace_once(
        updater,
        'private const val DEFAULT_BASE_URL = "https://codeberg.org/cocobo1/Kettu/raw/branch/dist/"',
        'private const val DEFAULT_BASE_URL = "https://raw.githubusercontent.com/anjofatiado/Pandacord/mobile-updates/"',
    )
    replace_once(
        updater,
        'private const val DEFAULT_BUNDLE_NAME = "kettu.min.js"',
        'private const val DEFAULT_BUNDLE_NAME = "pandacord.js"',
    )
    print("Pandacord loader bundle URL applied")
