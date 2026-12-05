#!/bin/bash
# Build officepals.app and a DMG for Apple Silicon Macs.
#
#   mac/build.sh            → mac/dist/officepals-<version>-arm64.dmg
#                             (and mac/dist/app.noindex/officepals.app; the .noindex
#                             folder keeps it out of Spotlight, so searching for
#                             officepals finds only the copy you installed)
#
# Needs the Command Line Tools (swiftc, codesign, iconutil, hdiutil) and curl.
# The app bundles the official Node.js build (checked against nodejs.org's
# SHA-256 list) and officepals' own bin/, src/ and web/. It is signed ad hoc
# (no Apple Developer ID), so on another Mac the first open needs
# System Settings → Privacy & Security → Open Anyway.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
NODE_VERSION="${NODE_VERSION:-26.13.1}"
ARCH=arm64
VERSION="$(sed -nE 's/^  "version": "([^"]+)".*/\1/p' package.json)"
DIST="$ROOT/mac/dist"
CACHE="$ROOT/mac/.cache"
APP="$DIST/app.noindex/officepals.app"

echo "officepals $VERSION for Mac ($ARCH), with Node.js $NODE_VERSION"
mkdir -p "$DIST" "$CACHE"

# 1. Node.js: download once, verify, keep just the node binary.
NODE_TGZ="node-v$NODE_VERSION-darwin-$ARCH.tar.gz"
NODE_BIN="$CACHE/node-v$NODE_VERSION-$ARCH"
if [ ! -x "$NODE_BIN" ]; then
  echo "· downloading Node.js $NODE_VERSION"
  WORK="$(mktemp -d)"
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" -o "$WORK/SHASUMS256.txt"
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/$NODE_TGZ" -o "$WORK/$NODE_TGZ"
  EXPECTED="$(grep " $NODE_TGZ\$" "$WORK/SHASUMS256.txt" | cut -d' ' -f1)"
  ACTUAL="$(shasum -a 256 "$WORK/$NODE_TGZ" | cut -d' ' -f1)"
  if [ -z "$EXPECTED" ] || [ "$EXPECTED" != "$ACTUAL" ]; then
    echo "✗ Node.js checksum mismatch (expected ${EXPECTED:-none}, got $ACTUAL)" >&2
    exit 1
  fi
  echo "· checksum ok ($ACTUAL)"
  tar -xzf "$WORK/$NODE_TGZ" -C "$WORK" "node-v$NODE_VERSION-darwin-$ARCH/bin/node"
  mv "$WORK/node-v$NODE_VERSION-darwin-$ARCH/bin/node" "$NODE_BIN"
  rm -rf "$WORK"
fi

# 2. The Swift shell.
echo "· compiling"
mkdir -p "$DIST/build"
swiftc -swift-version 5 -O -target "$ARCH-apple-macos13.0" \
  -framework AppKit -framework WebKit -framework UserNotifications \
  "$ROOT"/mac/Sources/*.swift -o "$DIST/build/officepals"

# 3. The app bundle.
echo "· assembling officepals.app"
rm -rf "$APP" "$DIST/officepals.app" # (where earlier builds put it)
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/app"
cp "$DIST/build/officepals" "$APP/Contents/MacOS/officepals"
sed "s/__VERSION__/$VERSION/g" "$ROOT/mac/Info.plist" > "$APP/Contents/Info.plist"
cp "$NODE_BIN" "$APP/Contents/Resources/node"
cp -R "$ROOT/bin" "$ROOT/src" "$ROOT/web" "$ROOT/package.json" "$ROOT/LICENSE" "$APP/Contents/Resources/app/"

# The icon, from mac/icon/icon.png (1024×1024).
ICONSET="$DIST/build/AppIcon.iconset"
rm -rf "$ICONSET" && mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$ROOT/mac/icon/icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$ROOT/mac/icon/icon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

# 4. Sign ad hoc. The bundled node keeps Node.js's own signature.
echo "· signing (ad hoc)"
codesign --force --sign - "$APP"
codesign --verify --strict "$APP"

# 5. The DMG: the app and a shortcut to Applications.
echo "· making the DMG"
STAGE="$DIST/build.noindex/dmg"
rm -rf "$STAGE" && mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"
DMG="$DIST/officepals-$VERSION-$ARCH.dmg"
rm -f "$DMG"
hdiutil create -quiet -volname "officepals" -srcfolder "$STAGE" -format ULMO -ov "$DMG"
rm -rf "$STAGE" # its copy of the app would show up in Spotlight next to the real one

echo "✓ $APP"
echo "✓ $DMG ($(du -h "$DMG" | cut -f1))"
