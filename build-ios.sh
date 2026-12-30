#!/usr/bin/env bash
#
# Build an unsigned iOS IPA for Wholesale Family 3.4.0 (Liquid Glass).
#
# REQUIRES macOS with Xcode installed. This cannot run on Linux/Windows.
# The resulting IPA is UNSIGNED — you need your own Apple Developer
# certificate + provisioning profile to install it on a real device.
#
# Usage:
#   chmod +x build-ios.sh && ./build-ios.sh
#
# Run this from the extracted project root (the folder containing package.json).

set -euo pipefail
cd "$(dirname "$0")"

echo "==> Checking for macOS + Xcode"
if [ "$(uname)" != "Darwin" ]; then
  echo "ERROR: iOS builds require macOS. Detected: $(uname)." >&2
  exit 1
fi
if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "ERROR: xcodebuild not found. Install Xcode from the Mac App Store." >&2
  exit 1
fi
xcodebuild -version

echo "==> Installing Node dependencies"
if [ ! -d node_modules ]; then
  npm ci
fi

echo "==> Building web bundle and syncing native project"
npm run native:sync
python3 scripts/configure-native.py

echo "==> Building unsigned device app (iphoneos, no signing)"
set -o pipefail
xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build-ios \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY='' \
  build | tee ios-build.log

echo "==> Packaging unsigned IPA"
rm -rf unsigned-iphone
mkdir -p unsigned-iphone/Payload
cp -R build-ios/Build/Products/Release-iphoneos/App.app unsigned-iphone/Payload/
( cd unsigned-iphone && zip -qry Wholesale-Family-3.4.0-UNSIGNED.ipa Payload )

echo
echo "==> Done. IPA saved at:"
ls -la unsigned-iphone/Wholesale-Family-3.4.0-UNSIGNED.ipa
echo
echo "NOTE: This IPA is unsigned. To install on a device you must:"
echo "  1. Sign it with your Apple Developer certificate and provisioning profile"
echo "     (e.g. via Xcode Organizer, or xcodebuild with -signingDevelopmentTeam),"
echo "  2. or run the app from Xcode to a connected device with a free Apple ID."
