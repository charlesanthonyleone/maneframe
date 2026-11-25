#!/usr/bin/env bash
# Build the ManeFrame Fire TV APK on a plain Linux box (no Gradle, no Android Studio).
# usage: ./build.sh https://your.public.host   -> out/ManeFrame-FireTV.apk
# Needs: JDK 17 (JAVA_HOME), Android SDK with platforms;android-34 and build-tools;34.0.0 (ANDROID_SDK_ROOT).
# The signing key lives OUTSIDE the repo: $MF_KEYSTORE (default ~/.maneframe-keys/maneframe-release.jks), password in $MF_KEYPASS file next to it.
set -euo pipefail
URL="${1:?public https URL, e.g. https://example.com}"; URL="${URL%/}"
case "$URL" in https://*) ;; *) echo "URL must be https" >&2; exit 1;; esac
HERE="$(cd "$(dirname "$0")" && pwd)"; cd "$HERE"
SDK="${ANDROID_SDK_ROOT:-/workspace/android/sdk}"; BT="$SDK/build-tools/34.0.0"; JAR="$SDK/platforms/android-34/android.jar"
export JAVA_HOME="${JAVA_HOME:-/workspace/android/jdk}"; export PATH="$JAVA_HOME/bin:$PATH"
KS="${MF_KEYSTORE:-$HOME/.maneframe-keys/maneframe-release.jks}"; KP="${MF_KEYPASS_FILE:-$HOME/.maneframe-keys/keypass}"
if [ ! -f "$KS" ]; then mkdir -p "$(dirname "$KS")"; chmod 700 "$(dirname "$KS")"; head -c 18 /dev/urandom | base64 | tr -d '/+=' > "$KP"; chmod 600 "$KP"
  keytool -genkeypair -keystore "$KS" -storepass "$(cat "$KP")" -keypass "$(cat "$KP")" -alias maneframe -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=ManeFrame, O=Charles Leone Productions, C=US"; fi
rm -rf build out; mkdir -p build/gen build/cls out
cat > build/gen/BuildUrl.java <<J
package com.maneframe.tv;
final class BuildUrl { static final String ORIGIN = "$URL/"; static final String START = "$URL/?tv=1"; }
J
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 22 --target-sdk-version 28 --version-code "${MF_VERSION_CODE:-2}" --version-name "${MF_VERSION_NAME:-1.1}" -o build/base.apk build/res.zip --java build/gen
javac --release 8 -classpath "$JAR" -d build/cls src/com/maneframe/tv/*.java build/gen/BuildUrl.java $(find build/gen -name R.java)
"$BT/d8" --release --lib "$JAR" --min-api 22 --output build $(find build/cls -name '*.class')
cp build/base.apk build/unsigned.apk; (cd build && "$BT/aapt" add -k unsigned.apk classes.dex >/dev/null)
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk 2>/dev/null || cp build/unsigned.apk build/aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-pass "file:$KP" --ks-key-alias maneframe --out out/ManeFrame-FireTV.apk build/aligned.apk
"$BT/apksigner" verify --print-certs out/ManeFrame-FireTV.apk | head -3
ls -la out/ManeFrame-FireTV.apk; sha256sum out/ManeFrame-FireTV.apk
