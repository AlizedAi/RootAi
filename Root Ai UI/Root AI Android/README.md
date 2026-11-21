# Root AI for Android

Root AI is an Android application with a native llama.cpp inference runtime.

## Project layout

- app/ — Root AI WebView UI, Android bridge, model manager, settings and server client.
- ../../Engine/llama.cpp — vendored upstream llama.cpp source.
- ../../Engine/llama.cpp/examples/llama.android/lib — Android JNI/CMake binding built against the vendored engine.
- ../Root Ai , UI source/index.html — editable UI source; copied into app/src/main/assets/index.html for packaging.
- ../Root Ai , UI source/prototype-index.html — preserved original clickable artwork prototype.

## Features

- Dashboard, chat, GGUF model library, server, API, settings and logs.
- Import GGUF files using Android's document picker; validate GGUF format and copy into app-private storage.
- Load/unload models through the bundled llama.cpp Android JNI binding.
- Stream local model tokens into chat.
- Optional OpenAI-compatible /v1/chat/completions SSE client and /health check for a remote llama-server.
- Persist preferences and recent runtime logs locally.

## Build requirements

- Android Studio / Android SDK Platform 36
- Android NDK 29.0.13113456
- CMake 3.31.6
- JDK 17

Open this directory in Android Studio, sync Gradle, and install missing SDK components through SDK Manager. Then build :app:assembleDebug.

On Windows, run from this directory:

    .\gradlew.bat :app:assembleDebug

The Android application currently targets API 36 and minimum API 33, with arm64-v8a and x86_64 native ABIs.

## Model storage

Models imported through the app are copied to the application's private files/models directory. They are not bundled into the APK. The user must provide a GGUF model suitable for the device's RAM and storage.

## Network security

The optional remote server connection supports HTTP or HTTPS. For local development over a trusted LAN, cleartext HTTP is enabled in this initial build. Do not expose an unauthenticated llama-server to an untrusted network.
