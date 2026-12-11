#!/bin/sh
# build.sh [out-dir]: Tiny Shop as an iOS Simulator app (TinyShop.app), with no Xcode project:
# swiftc for the Simulator's SDK, the Info.plist beside it, ad hoc signed. Needs Xcode
# (DEVELOPER_DIR, or the newest /Applications/Xcode*.app). Install: simctl install <device> TinyShop.app.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
: "${DEVELOPER_DIR:=$(ls -d /Applications/Xcode*.app 2>/dev/null | grep -v Xcodes.app | sort | tail -1)/Contents/Developer}"
export DEVELOPER_DIR
out=${1:-$here/build}
app="$out/TinyShop.app"
rm -rf "$app" && mkdir -p "$app"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator swiftc -parse-as-library -O -sdk "$sdk" \
  -target "$(uname -m)-apple-ios17.0-simulator" -o "$app/TinyShop" "$here/TinyShop.swift"
cp "$here/Info.plist" "$app/Info.plist"
codesign --force --sign - "$app" >/dev/null 2>&1
echo "$app"
