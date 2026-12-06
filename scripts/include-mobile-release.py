import base64
import hashlib
import json
import subprocess
from pathlib import Path

def gh(*args):
    return subprocess.check_output(["gh", *args], text=True)
repo = "anjofatiado/Pandacord"
try:
    record = json.loads(gh("api", f"repos/{repo}/contents/android.json?ref=mobile-updates"))
except subprocess.CalledProcessError:
    # Sem branch mobile-updates / android.json: nao ha APK mobile configurado.
    # A release segue sem ele em vez de falhar.
    print("Sem release mobile configurada (android.json na branch mobile-updates nao encontrado). Pulando APK.")
    raise SystemExit(0)
channel = json.loads(base64.b64decode(record["content"]))
version = channel["versionName"]
if not all(c.isdigit() or c in ".-abcdefghijklmnopqrstuvwxyz" for c in version):
    raise ValueError("Invalid mobile version")
name = f"PandacordMobile-{version}.apk"
gh("release", "download", "mobile-v" + version, "--repo", repo, "--pattern", name, "--dir", "publish")
apk = Path("publish") / name
if apk.stat().st_size != channel["apkSize"] or hashlib.sha256(apk.read_bytes()).hexdigest() != channel["sha256"]:
    raise ValueError("Invalid mobile APK")

