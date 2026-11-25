# Root AI — GPT work

An isolated Android application workspace based on the seven supplied Lunacy artboards.

## Design contract
- The only top-level screens are Dashboard, Chat, Model, Server, API, Settings and Logs.
- Original artboard PNGs are used as the screen backgrounds.
- The global shell and vertical navigation are preserved.
- All added controls are placed inside the large content panel of their corresponding screen.
- Scrolling is confined to that panel.

## Project structure
- `app/src/main/assets/index.html`: editable WebView UI.
- `app/src/main/assets/artboards/`: original exported page backgrounds.
- `app/src/main/java/com/rootai/mobile/MainActivity.kt`: Android host and native bridge.
- `llama-android-lib/`: copied Android llama.cpp binding module.
- `../Engine/llama.cpp`: shared engine source already present in the repository.

## Current connected functions
GGUF import and private storage, model load/unload/delete, per-model inference settings, local token generation, remote OpenAI-compatible server profiles and chat, settings persistence, chat sessions, logs and clipboard.

## Planned / not connected
MCP transport, Tools registry/execution, Agent runtime/approval flow, multimodal attachment UI and capability probing, full localization, local REST API endpoint and GPU/Vulkan execution. Their UI locations are present and clearly marked as unavailable.

## Build
The project uses the existing Gradle wrapper and dependency version catalog. The local SDK path is in the ignored `local.properties`. No build or dependency download has been run in this session.

Open this folder in Android Studio, then (after authorization and dependency-cache verification) use:

```powershell
$env:GRADLE_USER_HOME = 'D:\Root Ai Project Dependence\LocalBuildCaches\.gradle-user-home'
$env:CMAKE_BUILD_PARALLEL_LEVEL = '2'
.\gradlew.bat :app:assembleDebug --offline
```

The native module is configured for CPU-only ARM64 and references the repository's existing `../Engine/llama.cpp` tree. Vulkan is deliberately disabled so CMake does not attempt to fetch dependencies.

**Minimum Android version: API 28 (Android 9).** This preserves compatibility with the Galaxy Note 8 as well as newer S24 Ultra devices. Runtime compatibility has not yet been tested.

## Design references and current UI behavior
- The canonical complete vector layout and navigation flow is in the sibling `../UI/Root Ai - Complete UI and Flow.svg`; the app uses matching PNG exports from `app/src/main/assets/artboards/`.
- The API page keeps Tools beneath the existing API Key and MCP content in the same scrollable panel. Its switch stores a preference only; the tool runtime is not implemented.
- Switching API/Settings preferences does not rebuild the page, so the content panel keeps its current scroll position.
- The Chat content panel now includes Agent mode and Chat memory preference controls plus a Mic placeholder. Agent runtime, speech input and archived-turn memory injection remain unimplemented and are clearly labelled.
