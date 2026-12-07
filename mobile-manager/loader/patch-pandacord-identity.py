#!/usr/bin/env python3
"""Replace user-visible KettuXposed branding in the loader module with Pandacord.

Usage: patch-pandacord-identity.py <kettuxposed-checkout-dir>

The loader module (KettuXposed) is cloned in CI at a pinned commit and patched
there — its source is NOT vendored in this repository. Every replacement must
match exactly once; if upstream renames something, the build fails loudly
instead of shipping a half-rebranded module.
"""
import sys
from pathlib import Path


def replace_once(path: Path, old: str, new: str) -> None:
    source = path.read_text(encoding="utf-8")
    if source.count(old) != 1:
        raise SystemExit(f"Unexpected loader branding in {path} (expected 1x {old!r}, found {source.count(old)}x)")
    path.write_text(source.replace(old, new), encoding="utf-8")


if __name__ == "__main__":
    root = Path(sys.argv[1])
    replace_once(
        root / "app/src/main/kotlin/io/github/revenge/xposed/Constants.kt",
        'const val LOADER_NAME = "KettuXposed"',
        'const val LOADER_NAME = "Pandacord"',
    )
    replace_once(
        root / "app/src/main/kotlin/io/github/revenge/xposed/Constants.kt",
        'const val USER_AGENT = "KettuXposed"',
        'const val USER_AGENT = "Pandacord"',
    )
    replace_once(
        root / "app/src/main/res/values/strings.xml",
        '<string name="app_name">KettuXposed</string>',
        '<string name="app_name">Pandacord</string>',
    )
    replace_once(
        root / "app/src/main/AndroidManifest.xml",
        'android:value="an Xposed module to inject Kettu into discord"',
        'android:value="An Xposed module to inject Pandacord into Discord"',
    )
    replace_once(
        root / "app/src/main/kotlin/io/github/revenge/xposed/modules/LogBoxModule.kt",
        'text = "KettuXposed Recovery"',
        'text = "Pandacord Recovery"',
    )
    print("Pandacord loader identity applied")
