#!/usr/bin/env bash
# Builds, signs and publishes the Android app on the VPS, where acapela.app
# serves it at /descargas/acapela.apk (docker/nginx.conf; the folder
# /opt/acapela/descargas is mounted into the site by Dokploy). The page
# acapela.app/android reads /descargas/android.json.
#
# Use: scripts/android-publish.sh            (build, then publish)
#      scripts/android-publish.sh --no-build (publish the APK already built)
#
# Needs: the release key (~/Android/keys/acapela-keystore.properties, see
# android/app/build.gradle), the Bibles in data/biblias (they go inside the
# APK), ssh access to hostinger-vps. Raise versionCode in
# android/version.properties for every APK you publish.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST=${ACAPELA_VPS:-hostinger-vps}
DIR=/opt/acapela/descargas
APK=android/app/build/outputs/apk/release/app-release.apk
export JAVA_HOME=${JAVA_HOME:-$HOME/Android/jdk-21}
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Android/Sdk}
APKSIGNER=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)apksigner

prop() { grep -E "^$1=" android/version.properties | cut -d= -f2; }
VERSION=$(prop versionName)
CODE=$(prop versionCode)

if [ "${1:-}" != "--no-build" ]; then
  node scripts/generate-songbook-manifest.mjs
  node scripts/build-bibles.mjs
  pnpm android:icons
  pnpm android:release
fi

# Signed with our key, or nothing is published.
CERT=$(PATH="$JAVA_HOME/bin:$PATH" "$APKSIGNER" verify --print-certs "$APK" | sed -n 's/.*certificate SHA-256 digest: //p' | head -1)
[ -n "$CERT" ] || { echo "El APK no está firmado." >&2; exit 1; }
CERT=$(echo "$CERT" | tr 'a-f' 'A-F' | sed 's/../&:/g; s/:$//')
EXPECTED="C7:A2:DD:B6:BD:CB:A8:A5:E5:F9:A8:DE:EB:3F:93:02:AC:C5:4B:DF:ED:98:C0:F8:74:BF:12:15:04:CB:2D:E5"
[ "$CERT" = "$EXPECTED" ] || { echo "El APK no está firmado con la clave de Acapela ($CERT)." >&2; exit 1; }

# A lower or equal versionCode would not install over the published one.
PUBLISHED=$(ssh "$HOST" "cat $DIR/android.json 2>/dev/null" | sed -n 's/.*"versionCode": *\([0-9]*\).*/\1/p' || true)
if [ -n "$PUBLISHED" ] && [ "$CODE" -le "$PUBLISHED" ]; then
  echo "versionCode $CODE no es mayor que el publicado ($PUBLISHED): súbelo en android/version.properties." >&2
  exit 1
fi

SIZE=$(stat -c %s "$APK")
SHA=$(sha256sum "$APK" | cut -d' ' -f1)
DATE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
JSON=$(mktemp)
cat > "$JSON" <<EOF
{
  "version": "$VERSION",
  "versionCode": $CODE,
  "size": $SIZE,
  "date": "$DATE",
  "certificate": "$CERT",
  "sha256": "$SHA",
  "url": "/descargas/acapela.apk",
  "minAndroid": "7.0"
}
EOF

# Upload beside, then swap: nobody downloads half a file. The JSON last, so
# the page never announces an APK that is not there yet.
ssh "$HOST" "mkdir -p $DIR"
scp -q "$APK" "$HOST:$DIR/acapela.apk.new"
scp -q "$JSON" "$HOST:$DIR/android.json.new"
ssh "$HOST" "cd $DIR && chmod 644 acapela.apk.new android.json.new && mv acapela.apk.new acapela.apk && mv android.json.new android.json"
rm -f "$JSON"

echo "Publicada la versión $VERSION ($CODE), $((SIZE / 1000000)) MB, en $HOST:$DIR"
