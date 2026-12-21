#!/usr/bin/env bash
# Creates the Android project for the Yatharth ERP app (if it isn't there yet)
# and applies the app's own Android files from android-overlay/.
# Run from anywhere:  bash mobile/tool/prepare_android.sh   (needs Flutter on PATH)
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f android/app/build.gradle.kts ] && [ ! -f android/app/build.gradle ]; then
  flutter create --platforms=android --org com.yatharthafoods --project-name yatharth_erp --no-pub .
fi

cp -R android-overlay/. android/
python3 tool/configure_gradle.py
echo "Android project ready in mobile/android"
