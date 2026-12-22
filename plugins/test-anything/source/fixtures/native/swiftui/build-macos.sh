#!/bin/sh
# build-macos.sh [out-dir]: Tiny Shop as a macOS app (Tiny Shop.app) from the same SwiftUI source
# as the iPhone's, with no Xcode project, ad hoc signed. Copy it into a macOS twin's /Applications.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out=${1:-$here/build}
app="$out/Tiny Shop.app"
rm -rf "$app" && mkdir -p "$app/Contents/MacOS"
xcrun --sdk macosx swiftc -parse-as-library -O -target "$(uname -m)-apple-macos14.0" \
  -o "$app/Contents/MacOS/TinyShop" "$here/TinyShop.swift"
sed -e 's|<key>MinimumOSVersion</key><string>17.0</string>|<key>LSMinimumSystemVersion</key><string>14.0</string>|' \
  -e '/UIDeviceFamily/d' -e '/UILaunchScreen/d' -e '/UIApplicationSceneManifest/d' \
  "$here/Info.plist" >"$app/Contents/Info.plist"
codesign --force --sign - "$app" >/dev/null 2>&1
echo "$app"
