#!/usr/bin/env python3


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
