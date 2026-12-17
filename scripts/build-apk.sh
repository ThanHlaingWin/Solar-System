#!/usr/bin/env bash
# Builds dist/SolarSystemTV.apk without Gradle: aapt2 + javac + d8 + zipalign + apksigner.
#
# Requirements (override with environment variables if yours live elsewhere):
#   JAVA_HOME         JDK 17+            default: $TV_TOOLS/jdk/*  (TV_TOOLS defaults to ~/AppData/Local/TVBuildTools)
#   ANDROID_SDK_ROOT  Android SDK        default: $TV_TOOLS/sdk
#                     needs platforms/android-34 and build-tools/34.0.0
set -euo pipefail
cd "$(dirname "$0")/.."

TV_TOOLS="${TV_TOOLS:-$HOME/AppData/Local/TVBuildTools}"
if [ -z "${JAVA_HOME:-}" ]; then
  JDK_DIR="$(ls -d "$TV_TOOLS"/jdk/*/ 2>/dev/null | head -n 1 || true)"
  [ -n "$JDK_DIR" ] || { echo "JDK not found. Set JAVA_HOME." >&2; exit 1; }
  JAVA_HOME="${JDK_DIR%/}"
fi
SDK="${ANDROID_SDK_ROOT:-$TV_TOOLS/sdk}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
JAVA="$JAVA_HOME/bin/java"
JAVAC="$JAVA_HOME/bin/javac"
KEYTOOL="$JAVA_HOME/bin/keytool"
for f in "$JAVA" "$JAVAC" "$KEYTOOL" "$BT/aapt2.exe" "$BT/zipalign.exe" "$BT/lib/d8.jar" "$BT/lib/apksigner.jar" "$PLATFORM"; do
  [ -e "$f" ] || { echo "Missing build tool: $f" >&2; exit 1; }
done
win() { cygpath -m "$1" 2>/dev/null || printf '%s' "$1"; }

SRC="android/app/src/main"
BUILD="android/build"
DIST="dist"
KS="android/keystore/solar-tv.keystore"
KS_PASS="${KS_PASS:-solartv2026}"
KS_ALIAS="solartv"
APP_NAME="SolarSystemTV"

echo "==> 1/7 Sync web app into assets/www"
# Build outputs are overwritten in place (no recursive deletes needed).
mkdir -p "$SRC/assets/www" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$DIST"
cp -R public/. "$SRC/assets/www/"
echo "    $(find "$SRC/assets/www" -type f | wc -l | tr -d ' ') files"

echo "==> 2/7 Compile resources (aapt2)"
"$BT/aapt2.exe" compile --dir "$SRC/res" -o "$BUILD/res.zip"

echo "==> 3/7 Link resources + manifest + assets (aapt2)"
"$BT/aapt2.exe" link \
  -o "$BUILD/base.apk" \
  -I "$(win "$PLATFORM")" \
  --manifest "$SRC/AndroidManifest.xml" \
  -R "$BUILD/res.zip" \
  -A "$SRC/assets" \
  --java "$BUILD/gen" \
  --auto-add-overlay \
  --min-sdk-version 24 --target-sdk-version 34

echo "==> 4/7 Compile Java (javac)"
"$JAVAC" -source 8 -target 8 -Xlint:-options -encoding UTF-8 \
  -bootclasspath "$(win "$PLATFORM")" -classpath "$(win "$PLATFORM")" \
  -d "$BUILD/classes" \
  $(find "$SRC/java" "$BUILD/gen" -name '*.java')

echo "==> 5/7 Dex (d8)"
"$JAVA" -cp "$(win "$BT/lib/d8.jar")" com.android.tools.r8.D8 --release \
  --lib "$(win "$PLATFORM")" --min-api 24 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')
# Repack base.apk with classes.dex (a clean rewrite keeps zipalign happy), then align.
python - "$BUILD/base.apk" "$BUILD/dex/classes.dex" "$BUILD/with-dex.apk" << 'PY'
import sys, zipfile
src, dex, dst = sys.argv[1], sys.argv[2], sys.argv[3]
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, 'w') as zout:
    for info in zin.infolist():
        zi = zipfile.ZipInfo(info.filename, date_time=info.date_time)
        zi.compress_type = info.compress_type
        zi.external_attr = info.external_attr
        zout.writestr(zi, zin.read(info.filename))
    zi = zipfile.ZipInfo('classes.dex', date_time=(2026, 1, 1, 0, 0, 0))
    zi.compress_type = zipfile.ZIP_DEFLATED
    zout.writestr(zi, open(dex, 'rb').read())
print('    classes.dex added')
PY
"$BT/zipalign.exe" -f -p 4 "$BUILD/with-dex.apk" "$BUILD/aligned.apk"

echo "==> 6/7 Sign (apksigner)"
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  "$KEYTOOL" -genkeypair -keystore "$(win "$KS")" -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10950 \
    -dname "CN=Solar System TV, OU=Mobile, O=Solar System Show, L=Yangon, C=MM" >/dev/null 2>&1
  echo "    created signing key $KS (password: $KS_PASS — keep it for future updates)"
fi
"$JAVA" -cp "$(win "$BT/lib/apksigner.jar")" com.android.apksigner.ApkSignerTool sign \
  --ks "$(win "$KS")" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" \
  --out "$DIST/$APP_NAME.apk" "$BUILD/aligned.apk"

echo "==> 7/7 Verify"
"$JAVA" -cp "$(win "$BT/lib/apksigner.jar")" com.android.apksigner.ApkSignerTool verify --verbose --print-certs "$DIST/$APP_NAME.apk" | grep -E "Verified|Signer #1 certificate DN|Signer #1 certificate SHA-256" || true
"$BT/aapt2.exe" dump badging "$DIST/$APP_NAME.apk" | grep -E "^package:|^sdkVersion|^targetSdkVersion|^uses-feature|^application-label:|^launchable-activity|^application:" | head -n 12
ls -lh "$DIST/$APP_NAME.apk" | awk '{print "    APK: " $9 "  " $5}'
echo "Done."
