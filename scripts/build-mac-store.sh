#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
profile="${1:?pass the Flavor Mac App Store provisioning profile}"
build="${2:?pass a numeric build number}"
identity="${APPLE_SIGNING_IDENTITY:?set the Apple Distribution identity}"
[[ "$build" =~ ^[1-9][0-9]*$ ]]
version="$(node -p 'require("./desktop/package.json").version.split("-")[0]')"
output="$root/dist/mac-store"
mkdir -p "$output"
stage="$(mktemp -d "$output/sign.XXXXXXXX")"
trap 'rm -f "$stage/profile.plist" "$stage/app.plist" "$stage/child.plist"; rmdir "$stage"' EXIT
security cms -D -k "${APPLE_KEYCHAIN:?set the signing keychain path}" -i "$profile" -o "$stage/profile.plist"
team="$(plutil -extract TeamIdentifier.0 raw "$stage/profile.plist")"
test "$(/usr/libexec/PlistBuddy -c 'Print :Entitlements:com.apple.application-identifier' "$stage/profile.plist")" = "$team.gg.tame.flavor"

config='{"version":"'"$version"'","bundle":{"macOS":{"bundleVersion":"'"$build"'"}}}'
(cd desktop && npm ci && VITE_FAKE_DAEMON=0 VITE_MAC_APP_STORE=1 npm run tauri build -- --runner "$root/scripts/cargo-auditable.sh" --features mac-app-store --no-sign --config src-tauri/tauri.store.json --config "$config")
app="$root/target/release/bundle/macos/Flavor.app"
helper="$app/Contents/MacOS/flavord"
CGO_ENABLED=0 ./scripts/go.sh build -trimpath -buildvcs=false -ldflags="-s -w -X git.lunarlabs.dev/flavor/flavor/internal/version.daemonVersion=$version" -o "$helper" ./cmd/flavord
cp "$profile" "$app/Contents/embedded.provisionprofile"

main="$stage/app.plist"
child="$stage/child.plist"
plutil -create xml1 "$main"
plutil -create xml1 "$child"
for file in "$main" "$child"; do
  /usr/libexec/PlistBuddy -c 'Add :com.apple.security.app-sandbox bool true' "$file"
done
/usr/libexec/PlistBuddy -c 'Add :com.apple.security.inherit bool true' "$child"
/usr/libexec/PlistBuddy -c "Add :com.apple.application-identifier string $team.gg.tame.flavor" \
  -c "Add :com.apple.developer.team-identifier string $team" \
  -c 'Add :com.apple.security.network.client bool true' \
  -c 'Add :com.apple.security.network.server bool true' "$main"

sign=(codesign --force --sign "$identity" --options runtime --timestamp)
sign+=(--keychain "$APPLE_KEYCHAIN")
"${sign[@]}" --entitlements "$child" "$helper"
"${sign[@]}" --entitlements "$main" "$app"
codesign --verify --deep --strict "$app"
if [[ -n "${APPLE_INSTALLER_IDENTITY:-}" ]]; then
  productbuild --component "$app" /Applications --sign "$APPLE_INSTALLER_IDENTITY" --keychain "$APPLE_KEYCHAIN" "$output/Flavor-$build.pkg"
  pkgutil --check-signature "$output/Flavor-$build.pkg"
fi
