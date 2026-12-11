#!/bin/sh
# build.sh [out.apk]: Tiny Shop for Android from plain sources, with no Gradle: javac, d8, aapt2
# and apksigner from the Android SDK (ANDROID_HOME, or ~/Library/Android/sdk), a JDK 17+ on PATH
# or in JAVA_HOME. Signed with a throwaway debug key made beside the output.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
tools=$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)
platform=$(ls -d "$sdk"/platforms/android-* | sort -V | tail -1)/android.jar
out=${1:-$here/build/tiny-shop.apk}
java_bin=${JAVA_HOME:+$JAVA_HOME/bin/}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$(dirname "$out")"
"${java_bin}javac" --release 17 -nowarn -classpath "$platform" -d "$work/classes" \
  $(find "$here/src" -name '*.java')
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" $(find "$work/classes" -name '*.class')
"$tools/aapt2" link -o "$work/unsigned.apk" -I "$platform" --manifest "$here/AndroidManifest.xml"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
key="$(dirname "$out")/debug.keystore"
[ -f "$key" ] || "${java_bin}keytool" -genkeypair -keystore "$key" -storepass android -keypass android \
  -alias debug -keyalg RSA -validity 10000 -dname "CN=Tiny Shop" >/dev/null 2>&1
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out "$out" "$work/aligned.apk"
echo "$out"
