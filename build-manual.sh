#!/usr/bin/env bash
# Build manual do APK do PandacordMobile sem Gradle.
#
# Por que manual: neste ambiente o daemon do Gradle nao consegue se comunicar
# (o sandbox intercepta as conexoes TCP do Java, inclusive loopback), entao o
# build usa direto as ferramentas do Android SDK: aapt2, javac, d8, zipalign
# e apksigner. O resultado e o mesmo APK que o `./gradlew app:assembleRelease`
# produziria.
#
# Uso:
#   ANDROID_HOME=/caminho/para/o/sdk \
#   KEYSTORE=/caminho/para/pandacord-mobile-keystore.jks \
#   KEYSTORE_PASS_FILE=/caminho/para/o/arquivo/com/a/senha \
#   ./build-manual.sh
#
# O keystore NAO fica no repositorio. Sem ele nao da para assinar atualizacoes
# do mesmo app (o Android exige a mesma chave).
set -euo pipefail

cd "$(dirname "$0")"

ANDROID_HOME="${ANDROID_HOME:?defina ANDROID_HOME}"
KEYSTORE="${KEYSTORE:?defina KEYSTORE (caminho do .jks)}"
KEYSTORE_PASS_FILE="${KEYSTORE_PASS_FILE:?defina KEYSTORE_PASS_FILE}"
JAVA_HOME="${JAVA_HOME:-$(dirname "$(dirname "$(command -v java)")")}"
export PATH="$JAVA_HOME/bin:$PATH"

BT="$ANDROID_HOME/build-tools/33.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-33/android.jar"
OUT="build-manual"
APK_NAME="PandacordMobile-0.1.0.apk"

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "== aapt2 compile =="
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/compiled.zip"

echo "== aapt2 link =="
# O aapt2 puro exige o atributo package no manifest (o Gradle injeta isso
# a partir do namespace); gera uma copia temporaria com o atributo.
sed 's|<manifest |<manifest package="com.pandacord.mobile" |' \
    app/src/main/AndroidManifest.xml > "$OUT/AndroidManifest.xml"
"$BT/aapt2" link -o "$OUT/app-unsigned.apk" \
    -I "$ANDROID_JAR" \
    --manifest "$OUT/AndroidManifest.xml" \
    "$OUT/compiled.zip" \
    --auto-add-overlay \
    --java "$OUT/gen" \
    --min-sdk-version 21 \
    --target-sdk-version 33 \
    --version-code 1 \
    --version-name 0.1.0

echo "== javac =="
# O BuildConfig e gerado pelo Gradle (AGP); no build manual ele e criado aqui.
cat > "$OUT/gen/com/pandacord/mobile/BuildConfig.java" <<'EOF'
package com.pandacord.mobile;
public final class BuildConfig {
    public static final boolean DEBUG = false;
    public static final String APPLICATION_ID = "com.pandacord.mobile";
    public static final String BUILD_TYPE = "release";
    public static final int VERSION_CODE = 1;
    public static final String VERSION_NAME = "0.1.0";
}
EOF
"$JAVA_HOME/bin/javac" --release 11 \
    -cp "$ANDROID_JAR" \
    -d "$OUT/classes" \
    "$OUT"/gen/com/pandacord/mobile/R.java \
    "$OUT"/gen/com/pandacord/mobile/BuildConfig.java \
    app/src/main/java/com/pandacord/mobile/*.java

echo "== d8 =="
# O d8 nao aceita um diretorio de .class como entrada: empacota num jar antes.
"$JAVA_HOME/bin/jar" --create --file "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" \
    --lib "$ANDROID_JAR" \
    --release \
    --output "$OUT/dex" \
    "$OUT/classes.jar"

echo "== add classes.dex =="
python3 - "$OUT/app-unsigned.apk" "$OUT/dex/classes.dex" <<'EOF'
import sys, zipfile
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED) as z:
    z.write(dex, "classes.dex")
EOF

echo "== zipalign =="
"$BT/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

echo "== apksigner =="
KS_PASS="$(cat "$KEYSTORE_PASS_FILE")"
"$BT/apksigner" sign \
    --ks "$KEYSTORE" \
    --ks-pass "pass:$KS_PASS" \
    --key-pass "pass:$KS_PASS" \
    --ks-key-alias pandacord \
    --out "$OUT/$APK_NAME" \
    "$OUT/app-aligned.apk"

echo "== verify =="
"$BT/apksigner" verify --print-certs "$OUT/$APK_NAME"

echo
echo "APK pronto: $OUT/$APK_NAME"
ls -la "$OUT/$APK_NAME"
