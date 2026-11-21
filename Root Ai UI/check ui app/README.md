# Check UI App

Standalone Android wrapper for the supplied Root AI Lunacy prototype.

## Source assets

- `app/src/main/assets/index.html` is copied byte-for-byte from `Root Ai UI/Root Ai , UI source/prototype-index.html`.
- `app/src/main/assets/ui-artwork.svg` is the original `Root Ai - Complete UI and Flow.svg`, stored without editing or redrawing.
- The HTML prototype's own screen navigation and click regions are retained as supplied.

The Android activity only hosts those local assets in a WebView. It adds no application screens, visual components, replacement logo, or styling.

## Build

Open this folder in Android Studio and run the `assembleDebug` Gradle task. The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.
