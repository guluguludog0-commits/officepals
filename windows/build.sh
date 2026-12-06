#!/usr/bin/env bash
# Build a per-user Windows x64 installer from macOS or Linux.
# Requires the .NET SDK, curl, Python 3, sips (macOS) or ImageMagick (Linux), and NSIS.
set -euo pipefail

cd "$(dirname "$0")/.."
VERSION="$(sed -nE 's/^  "version": "([^"]+)".*/\1/p' package.json)"
NODE_VERSION=26.13.1
MAKENSIS="${MAKENSIS:-makensis}"
DOTNET="${DOTNET:-dotnet}"
DIST="$PWD/windows/dist"
CACHE="$DIST/cache"
OUTPUT="$DIST/officepals-$VERSION-windows-x64-hidpi-custom-setup.exe"
mkdir -p "$CACHE"
STAGE="$(mktemp -d "$DIST/stage.XXXXXX")"
cleanup="$STAGE-cleanup.nsh"
trap 'rm -r "$STAGE"; rm -f "$cleanup"' EXIT

checksum() {
  if command -v shasum >/dev/null; then shasum -a 256 "$1" | cut -d' ' -f1
  else sha256sum "$1" | cut -d' ' -f1
  fi
}
fetch() {
  local url="$1" file="$2"
  if [ ! -f "$file" ]; then
    curl -fsSL --retry 2 "$url" -o "$file.part"
    mv "$file.part" "$file"
  fi
}
verify() {
  local file="$1" sums="$2" name="$3" expected
  expected="$(awk -v name="$name" '$2 == name || $2 == "*" name { print $1 }' "$sums")"
  if [ -z "$expected" ] || [ "$(checksum "$file")" != "$expected" ]; then
    printf 'SHA-256 mismatch: %s\n' "$file" >&2
    exit 1
  fi
}

node_url="https://nodejs.org/dist/v$NODE_VERSION"
node_exe="node-v$NODE_VERSION-win-x64.exe"
bootstrapper="$CACHE/MicrosoftEdgeWebview2Setup.exe"
fetch "$node_url/win-x64/node.exe" "$CACHE/$node_exe"
fetch "$node_url/SHASUMS256.txt" "$CACHE/node-v$NODE_VERSION-sums.txt"
fetch "https://raw.githubusercontent.com/nodejs/node/v$NODE_VERSION/LICENSE" "$CACHE/node-v$NODE_VERSION-LICENSE"
fetch "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "$bootstrapper"
verify "$CACHE/$node_exe" "$CACHE/node-v$NODE_VERSION-sums.txt" win-x64/node.exe

app="$STAGE/resources/app"
mkdir -p "$app/windows"
cp "$CACHE/$node_exe" "$STAGE/resources/node.exe"
cp "$CACHE/node-v$NODE_VERSION-LICENSE" "$STAGE/resources/Node-LICENSE.txt"
cp -R bin src web LICENSE package.json "$app/"
cp windows/backend.mjs "$app/windows/"

icon_png="$STAGE/icon.png"
if command -v sips >/dev/null; then
  sips -z 256 256 mac/icon/icon.png --out "$icon_png" >/dev/null
elif command -v magick >/dev/null; then
  magick mac/icon/icon.png -resize 256x256 "$icon_png"
else
  convert mac/icon/icon.png -resize 256x256 "$icon_png"
fi
python3 - "$icon_png" "$app/windows/officepals.ico" <<'PY'
import pathlib, struct, sys
source, output = map(pathlib.Path, sys.argv[1:])
png = source.read_bytes()
output.write_bytes(struct.pack('<HHHBBBBHHII', 0, 1, 1, 0, 0, 0, 0, 1, 32, len(png), 22) + png)
source.unlink()
PY

DOTNET_CLI_TELEMETRY_OPTOUT=1 "$DOTNET" build windows/OfficePals.csproj -c Release -o "$DIST/native" \
  "-p:BaseIntermediateOutputPath=$DIST/obj/" "-p:Version=$VERSION" "-p:ApplicationIcon=$app/windows/officepals.ico"
cp "$DIST/native/OfficePals.exe" "$DIST/native/OfficePals.exe.config" "$DIST/native/"Microsoft.Web.WebView2.*.dll \
  "$DIST/native/WebView2Loader.dll" "$DIST/native/WebView2-LICENSE.txt" "$STAGE/"
# Generate exact removal instructions from the payload so a custom directory can
# retain files the user adds, including files inside OfficePals subdirectories.
python3 - "$STAGE" "$cleanup" <<'PY_CLEANUP'
from pathlib import Path
import sys

stage, output = map(Path, sys.argv[1:])
entries = sorted(stage.rglob('*'), reverse=True)
lines = ['!macro RemoveInstalledFiles root', r'  Delete "${root}\Uninstall.exe"']
for entry in entries:
    relative = str(entry.relative_to(stage)).replace('/', '\\').replace('$', '$$')
    command = 'RMDir' if entry.is_dir() else 'Delete'
    lines.append(f'  {command} "${{root}}\\{relative}"')
lines += ['  RMDir "${root}"', '!macroend']
output.write_text('\n'.join(lines) + '\n', encoding='utf-8')
PY_CLEANUP
"$MAKENSIS" -V2 "-DCLEANUP=$cleanup" "-DVERSION=$VERSION" "-DSTAGE=$STAGE" "-DOUTPUT=$OUTPUT" "-DBOOTSTRAPPER=$bootstrapper" windows/installer.nsi
printf 'Installer: %s\n' "$OUTPUT"
checksum "$OUTPUT"
