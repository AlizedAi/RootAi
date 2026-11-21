# Root AI â€” Project Continuation Guide

PURPOSE
This is the durable hand-off document for every AI assistant or developer continuing Root AI. Read it first, inspect the current files before editing, and update the Session Log and Next Actions at the end of every work session.

## 1. Project paths

- Android project root: D:\Github\Root Ai\Root Ai UI\Root AI Android
- Editable UI source: D:\Github\Root Ai\Root Ai UI\Root Ai , UI source\index.html
- Packaged WebView UI: app\src\main\assets\index.html
- llama.cpp source: D:\Github\Root Ai\Engine\llama.cpp
- Android llama binding: D:\Github\Root Ai\Engine\llama.cpp\examples\llama.android\lib
- Desktop Commander device ID: 8b723b7e-405a-47e6-b04e-c17fd38150ce

## 2. User rules â€” mandatory

1. Preserve the existing UI theme and design. The midnight navy / electric-blue theme is already designed. Do not redesign from scratch.
2. Work locally in the project. Never create, delete, commit, push, or otherwise modify GitHub content unless the user explicitly asks.
3. Do not build, install APKs, or download dependencies unless the user asks.
4. Never claim a control, setting, endpoint, or connection works unless it is wired and verified.
5. Update this file at the end of every session. Record changed files, completed work, validation, known issues, and next steps.
6. At the start of every future session, read this guide and inspect the current working files. Do not assume the tree is unchanged.

## 3. Architecture

### Android host
- app/src/main/java/com/rootai/mobile/MainActivity.kt
- Creates a WebView and loads file:///android_asset/index.html.
- Exposes JavaScript bridge window.RootAI.
- Uses SharedPreferences file root_ai for app settings and logs.
- Android document picker imports GGUF files; GgufMetadataReader validates them; files are copied to app-private files/models.
- Uses AiChat.getInferenceEngine(applicationContext) for local inference.
- Handles local token streaming and outbound remote OpenAI-compatible SSE requests.

### UI
- Source of truth: ../Root Ai , UI source/index.html
- app/build.gradle.kts defines syncRootAiUi, which copies the source index.html into app/src/main/assets before preBuild.
- Edit the source UI, not only the packaged asset.
- prototype-index.html is a preserved clickable artwork prototype. Do not overwrite it.
- Existing theme: dark midnight navy, blue accents, cards, subtle borders/glows, responsive mobile layout and bottom navigation.

### Native llama.cpp binding
- Module: ../../Engine/llama.cpp/examples/llama.android/lib relative to Android project root.
- Interface: lib/src/main/java/com/arm/aichat/InferenceEngine.kt
- JNI wrapper: lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt
- Native implementation: lib/src/main/cpp/ai_chat.cpp
- CMake: lib/src/main/cpp/CMakeLists.txt
- Runtime uses global native model/context/batch/sampler state and is effectively single-model.

## 4. Verified current feature inventory (2026-11-21)

| Area | Existing implementation | Work remaining |
|---|---|---|
| Dashboard | Animated splash, About/Hint/System swipe pager, RAM/CPU/backend/model/server cards, Agent mode advisor, resource-pressure banner and automatic secondary-work reduction | Device calibration and resource governor runtime verification |
| Chat | Local token streaming, remote SSE, stop/new chat, local transcript persistence, favorites, session switcher, Agent/Mic/Chat Memory dropdown, bounded archived-chat context injection, image/audio ingestion, local/remote Agent planner adapters and mode selector factory | Agent chat bridge, tool registry, approval UI, full native transcript replay and video/document processing |
| Models | GGUF import/validation/private storage/load/unload/delete; per-model generation and CPU/GPU/hybrid layer settings | GPU backend enablement, metadata display and runtime validation |
| Servers | Up to 30 saved profiles, active profile, /health test, remote SSE | Advanced headers/timeouts and runtime validation |
| API | Active profile, URL, route, auth state, sample request and copy | Deeper diagnostics; local REST endpoint is not exposed |
| Settings | Global prompt, always-on context, language preference, session retention, Android permission shortcut, RAM/thermal warnings, automatic resource protection, haptics; Agent Local/Hybrid/Cloud modes, approval policy and external Agent profiles | Registered tools, MCP/external Agent transport and approval UI; full localization |
| Logs | Persistent diagnostics with filters, copy/clear, resource-policy transitions and Agent audit contract | Export/share and runtime verification |
| Theme | Existing midnight/navy + electric-blue theme | Preserve; restrained glow/focus/active states only |

## 5. Verified Android/build configuration

- Namespace: com.rootai.mobile
- Application ID: ai.root.app
- compileSdk 36; targetSdk 36; minSdk 33
- ABIs: arm64-v8a and x86_64
- Java/Kotlin target: 17
- App version 0.1.0, versionCode 1
- llama library NDK: 29.0.13113456
- CMake: 3.31.6
- Gradle wrapper: 8.14.3
- AGP: 8.13.2
- Kotlin plugin: 2.3.0
- local.properties currently points to C:/Users/Aliz/AppData/Local/Android/Sdk. Do not silently change it to the Unity SDK path.
- The app currently uses minSdk 33. Keep the supported-device target aligned with the project's intended hardware; review native/AndroidX compatibility before changing it.

## 6. Verified native inference behavior

From ai_chat.cpp and InferenceEngineImpl.kt:
- Model loading now accepts per-model CPU/GPU/hybrid selection and sets llama_model_params.n_gpu_layers. GPU selection is rejected with a clear error when no non-CPU ggml backend is loaded.
- Context size is configurable per model (default 8192, clamped 512â€“32768) through g_context_size; context shifting, prompt truncation and generation-stop checks use that active value.
- Batch and ubatch remain fixed at 512.
- CPU threads are configurable per model (default 4), clamped to available processor cores and 1â€“16.
- Temperature, top-k, top-p, repeat penalty and seed are configurable per model through ModelInferenceConfig and JNI prepare.
- Max output tokens and model-specific system prompt are stored per model in the Android host and used by local chat/load flows.
- InferenceEngine.loadModel accepts ModelInferenceConfig with defaults. JNI prepare accepts context size, threads, temperature, top-k, top-p, repeat penalty and seed.
- The expanded Kotlin/JNI/C++ path has not yet been compiled or runtime-tested. JNI names and signatures must remain exactly aligned.
- Current Android CMake configuration enables CPU backends only. NDK glslc exists, but SPIRV-Headers/Vulkan CMake package files were not found in the Unity AndroidPlayer SDK, so actual Vulkan GPU execution is not yet enabled in this build.
- Native engine is a singleton and serializes operations on a single-thread dispatcher. Avoid concurrent JNI/model operations.

## 7. Current JavaScript bridge

MainActivity currently exposes:
getSnapshot, pickModel, loadModel(name), unloadModel, deleteModel(name), sendMessage(text, mode), stopGeneration, clearRemoteHistory, resetConversation, saveSettings(json), saveModelSettings(name, json), saveServerProfiles(json, activeId), testServer(url, apiKey), clearLogs(), copyText(text).

Current preference keys:
- activeModel
- modelSettings (JSON object keyed by GGUF filename)
- systemPrompt
- maxTokens
- serverProfiles (JSON array)
- activeServerId
- serverUrl
- serverModel
- apiKey
- logs

Models are stored in app-private files/models/*.gguf. Per-model settings are keyed by GGUF filename. Logs are newline-separated, capped at 100 entries. Server profiles are stored as JSON with one active profile feeding the legacy remote client.

## 8. Known risks and implementation rules

2. Per-model settings are currently keyed by GGUF filename and are wired to the native load path. Validate the saved/applied behavior with real model loads; consider a stable internal model ID if renaming becomes supported.
3. Native sampler/context/thread configuration is wired end-to-end but remains uncompiled/unverified. Build and test before claiming runtime support.
4. Multi-server profiles are persisted, but only one is active at a time. Do not imply simultaneous connections; all remote chat uses the selected active profile.
5. The embedded local engine uses JNI and does not currently expose a public local REST endpoint. The API page describes outbound remote-server integration.
6. API key is currently stored in ordinary SharedPreferences and sent to the WebView snapshot. Avoid logging or unnecessarily exposing it; investigate encrypted storage only after checking dependencies/min API.
7. UI source is authoritative; packaged asset is copied by Gradle syncRootAiUi.
8. Remote stream cancellation may not immediately disconnect its HttpURLConnection; review when improving Stop.
9. Preserve the original UI source and prototype. Create backups before modifying existing source files.

## 9. Required workflow for every session

1. Read this guide completely.
2. Confirm the project path and inspect the current files and changes.
3. Create a dated backup folder under _session_backups\YYYY-MM-DD_short-name for every existing file being changed.
4. Implement one coherent feature slice at a time, wiring UI, bridge, persistence and native code as needed.
5. Preserve existing visual design and working behavior.
6. Verify edits by reading the changed source and checking relevant references. Build/test only when authorized.
7. Update the Session Log and Next Actions before ending the session. Explicitly record anything not verified.

## 10. Roadmap

- [x] P0 Baseline: source/asset sync contract retained; guide and backups created.
- [~] P1 Models: per-model settings UI, persistence and native load wiring implemented; metadata extraction and runtime validation remain.
- [~] P2 Native config: sampler/context/thread plus per-model GPU layer selection are wired; actual Vulkan backend enablement and compile/device verification remain.
- [~] P3 Servers: multi-profile CRUD, active profile, validation, health test and existing remote SSE path integrated; advanced headers/timeouts remain.
- [~] P4 API: active profile, endpoint details, request example and copy action available; deeper diagnostics remain.
- [~] P5 Settings and Logs: global prompt, always-on context, app preferences, session retention, haptics, RAM/thermal warnings, automatic resource protection, Android settings shortcut, exit/About, Agent Local/Hybrid/Cloud settings, chat controls, planner adapters and bounded AgentRuntime contract added; registered tools, MCP/external Agent transport, approval UI, full localization and log export remain.
- [ ] P7 Build/install/runtime/regression tests after user authorization.

## 11. Session Log

### 2026-11-21 â€” Initial project audit and hand-off guide
- Inspected Android project structure, UI source, packaged asset, manifest, Gradle configuration, version catalog, README, MainActivity, llama interface, JNI wrapper and native C++ implementation.
- Confirmed seven existing UI sections and source-to-assets Gradle copy task.
- Confirmed GGUF import/load/unload/delete, local generation and remote SSE flows.
- Confirmed sampler temperature fixed at 0.3, context fixed at 8192, batch fixed at 512 and CPU threads clamped to 2â€“4.
- Created initial backups in _session_backups\2026-11-21_initial for UI source, MainActivity, InferenceEngine interface, InferenceEngineImpl and ai_chat.cpp.
- No application source files changed during this audit. No build, install, GitHub operation or device test performed.
- Guide created as the initial durable hand-off baseline. Feature implementation remains pending.

### 2026-11-21 â€” Models, native configuration, Servers and Logs
- Added the persistent per-project continuation guide and kept initial backups under _session_backups\\2026-11-21_initial.
- Models page now has per-model controls for Temperature, Top P, Top K, repeat penalty, context length, CPU threads, max output tokens, seed and model-specific system prompt.
- Added model settings persistence in SharedPreferences keyed by GGUF filename. Active model settings trigger a native model reload; inactive model settings apply on next load.
- Extended ModelInferenceConfig, InferenceEngineImpl and the llama.cpp JNI prepare path to apply temperature, top-k, top-p, repeat penalty, seed, context size and thread count. GPU backend enablement remains pending in the current CPU-only Android CMake build.
- Added server profile creation, selection, saving and deletion (up to 30 profiles). The active profile updates the existing remote chat/test-server configuration.
- API page now identifies the active server profile. Logs page now supports filtering, copying and clearing persisted logs.
- Updated the Settings notice so it no longer incorrectly says sampling controls are unavailable.
- Synced editable UI source to app/src/main/assets/index.html.
- Validation: Node.js syntax check passed (exit 0); all static JS ID references exist; no duplicate HTML IDs; UI source and packaged asset are byte-identical.
- Not performed: Gradle/Kotlin/C++ build, APK install, runtime test on phone, or device runtime test. Do not claim the native path is build-verified yet.
- Modified files: UI source index.html; packaged app asset index.html; MainActivity.kt; InferenceEngine.kt; InferenceEngineImpl.kt; ai_chat.cpp; PROJECT_GUIDE.md.

## 12. Next actions
1. Run an authorized Gradle/native build and fix any Kotlin/JNI/C++ integration errors before device testing.
2. Test per-model save/load/reload, token limits, system prompt, temperature, top-k/top-p, repeat penalty, context and threads on a real device.
3. Test server profile persistence, switching, deleting, health checks and remote SSE chat.
4. Add model metadata display and investigate safe metadata extraction from GGUF files.
5. Complete API diagnostics and advanced server options (headers/timeouts) if needed.
6. Enable and validate an Android GPU backend (Vulkan) once SPIRV-Headers/Vulkan CMake dependencies are available.

### 2026-11-21 â€” Dashboard experience and compute-device selection
- Added an animated black startup overlay with a large Root AI mark that scales and travels to the top-bar logo position, then reveals the app.
- Replaced the old dashboard overview with a three-panel swipe pager: About, Hint and Dashboard. Added tab/dot navigation and left/right swipe gestures.
- Added About product/version/developer/engine details and a guided summary of Chat, Models, Servers, API, Settings and Logs.
- Added system dashboard cards for RAM use, CPU core count/system load, native compute backend, engine state, loaded model filename/ID and active remote server/port.
- Added Android-side RAM/CPU-load/backend snapshot data and periodic WebView refresh.
- Added per-model Compute device selector (CPU, GPU, CPU + GPU) and hybrid GPU layer count, persisted with the existing model profile.
- Extended ModelInferenceConfig, JNI load signature and llama_model_params.n_gpu_layers. GPU requests fail explicitly if no non-CPU ggml backend is registered; they are never silently treated as GPU execution.
- Current native CMake setup remains CPU-only. The Unity AndroidPlayer SDK has glslc but the SPIRV-Headers/Vulkan CMake package required by llama.cpp's Vulkan backend was not found. Thus CPU selection is usable by design, while GPU/hybrid selection is wired but cannot execute until Vulkan backend dependencies are supplied and built.
- Synced UI source and packaged Android asset.
- Validation: Node.js JavaScript syntax check passed; source/asset SHA-256 hashes match; no duplicate HTML IDs found.
- Not performed: Gradle/Kotlin/C++ compilation, APK build/install, emulator/phone runtime tests, GPU inference tests.
- Backup: _session_backups\2026-11-21_dashboard-gpu.
- Modified files: UI source index.html; packaged asset index.html; MainActivity.kt; InferenceEngine.kt; InferenceEngineImpl.kt; ai_chat.cpp; PROJECT_GUIDE.md.

### 2026-11-21 — Settings and Conversations experience
- Rebuilt Settings as a prioritized, responsive section list: language preference; always-on context; conversation memory; Android access/permissions; RAM/thermal/model-load warnings; per-button haptics; MCP; Agent; generation defaults; About; Exit.
- Added persistent always-on context and combined it with global or model-specific system instructions for local model initialization/reload and remote server system messages.
- Added app preference persistence in SharedPreferences, including language choice, memory toggle, warning toggles and haptics.
- Added native Android app-permissions deep link, WebView haptic feedback bridge and Exit action.
- Added RAM (>85%) and severe thermal-state in-app warnings, plus a confirmation for models larger than 2 GB when the warning is enabled.
- Added chat header controls: top-right plus for a new conversation; tilde opens the session list; sessions can be starred and filtered under Important.
- Added local chat transcript persistence (up to 100 sessions) in WebView localStorage and a preference to disable/clear persistent session storage.
- Added Android document picker integration for image/video/file selection and attachment chips. The UI explicitly tells users that media bytes are not yet passed to the model; text-only inference remains the supported path.
- Chat composer now has an attachment menu above the plus button, centered expanding text input, and visualViewport/adjustResize-aware behavior for the keyboard and multiline input.
- MCP and Agent sections are designed but clearly marked unavailable; no fake runtime or tool actions were added. Language preference is saved, but complete UI localization is pending.
- Important limitation: switching to a past session restores its transcript and resets native conversation state; prior user/assistant turns are not replayed into llama.cpp context yet.
- Validation: Node.js syntax check passed (exit 0); no duplicate HTML IDs; source and packaged asset SHA-256 hashes match. Legacy dashboard metric references are guarded because their former display nodes no longer exist.
- Not performed: Gradle/Kotlin/C++ compilation, APK build/install, file picker runtime test, haptic/thermal test, session persistence test, keyboard/device runtime test.
- Backup: _session_backups\2026-11-21_settings-chat (original UI source, packaged asset, MainActivity.kt and AndroidManifest.xml).
- Modified files: UI source index.html; packaged app asset index.html; MainActivity.kt; PROJECT_GUIDE.md.


### 2026-11-21 — Language direction, MCP manager and AI Tools catalog
- Added the 12 requested language choices to Settings: Persian, Arabic, English, Simplified Chinese, Japanese, Russian, French, Spanish, Hindi, German, Turkish and Korean.
- Added a separate text-direction selector (Automatic / LTR / RTL). Automatic currently selects RTL for Persian and Arabic; manual direction is applied to the document and selected layout elements.
- Added a Tools entry in Settings and a dedicated Tools page grouping Web & Research, Phone Files, Media & Apps, and Device & System capabilities. Added approval-first and folder-scoped permission design.
- Added a dedicated MCP connections page with server endpoint, transport and authentication design, plus permission policy and registry placeholders. Save/connect is intentionally disabled because no MCP client runtime, secure token store or approval bridge exists yet. No tools are advertised as executable.
- The existing Servers and API pages remain the source of truth for remote OpenAI-compatible server profiles and outbound SSE chat. The app still does not expose a local REST API endpoint.
- Restricted the chat attachment menu to Video and Word/PDF/TXT. Added a model-capability status strip and a capability-driven UI contract (snapshot.modelCapabilities.video / .documents). Both options remain disabled unless a native capability scan explicitly reports support. The current Android/native bridge does not yet provide this metadata, parse these documents or send media to llama.cpp; media transmission remains unavailable and selected attachments are not sent as text-only messages.
- Removed the image picker from the chat attachment menu as requested. Video picker accepts video MIME types; document picker filter is limited to DOC/DOCX/PDF/TXT.
- Validation: inline JavaScript syntax check passed; no duplicate HTML IDs; 12 language options found; MCP and Tools views found; video/document attachment controls found; image attachment/picker absent; source and packaged asset byte-match.
- Not performed: full UI translation dictionaries, Android/Kotlin/C++ build, MCP handshake, tool execution, model metadata capability scan, document extraction, video frame decoding, multimodal inference, APK install or device runtime test.
- Backup: _session_backups\2026-11-21-localization-tools-mcp (source UI, packaged asset, MainActivity.kt and guide before changes; helper scripts and validation output also stored there).
- Modified files: editable UI source index.html; packaged WebView asset index.html; PROJECT_GUIDE.md. MainActivity.kt and native llama.cpp files were not changed. No GitHub operations, build, install or dependency downloads were performed.

Next actions:
1. Implement complete translation resources and apply translations to every visible UI string, error, toast, navigation label and dialog for all 12 languages.
2. Implement reliable model capability detection from GGUF metadata and vision projector availability, plus remote server capability discovery; only then set snapshot.modelCapabilities flags.
3. Implement Word/PDF/TXT extraction and safe prompt handoff; implement video frame extraction and connect a compatible multimodal llama.cpp path before enabling attachment controls.
4. Implement MCP client transport, server discovery, secure credential storage, per-tool approval prompts and revocation/audit logs.
5. Implement Android tool adapters for web, SAF-scoped file operations, media session control, app launching, notifications and device status; expose only supported actions to the model.
6. Review and extend Servers/API diagnostics without claiming a local REST endpoint; validate existing remote server profiles and SSE after authorized build/device testing.
7. Run Gradle/Kotlin/C++ compilation and S24 runtime regression only after explicit user authorization.


### 2026-11-21 — MCP placement, media capability scan and chat voice input
This entry supersedes the previous session's separate MCP page design. The dedicated MCP page/navigation item has been removed.

#### Implemented in this session
- MCP configuration now lives only in Settings: enabled preference, server URL, Streamable HTTP / legacy SSE transport, authentication mode, approval requirement, network-tool permission and selected-phone-file permission.
- The bearer-token control is intentionally disabled until encrypted Android Keystore storage is implemented. MCP enablement is a saved preference only; it does not create a live protocol connection.
- The API page's MCP area is reduced to the requested feature on/off switch and configured server address. The switch mirrors the Settings value. It explicitly does not claim that MCP is connected.
- Chat now lists common media/file groups: text/code/data, images, video, audio, PDF/Office documents, spreadsheets, presentations, eBooks and archives.
- Capability state is tied to the active local model snapshot. Remote-server mode does not inherit local model capability flags; attachments are disabled there because remote model capabilities are not discovered.
- Plain text/code/data attachments are supported for a loaded local model: TXT, MD, CSV, JSON, XML, HTML, logs, YAML, INI/config, and common source/config files. WebView extracts text and prepends it to the prompt. Limits: 512 KB per file and 900,000 characters combined. File-only prompts are accepted.
- Other file groups are present in the UI but stay disabled until both the model and a real parser/decoder/inference path support them. This includes image, video, audio, PDF, Word, spreadsheets, presentations, eBooks and archives.
- Extended the GGUF metadata model with an allMetadata map, populated from the GGUF key/value section. On successful model load/restore/reload, Root AI reads general.architecture, multimodal-related metadata keys, and looks for an mmproj sidecar in the model folder.
- The capability report distinguishes model-detected vision/audio hints from executable runtime capabilities. image, video, audio, PDF/Office and other rich-file capability flags remain false because the Android app's CMake target does not link llama.cpp mtmd, a video frame decoder, audio input processing or document parsers. The upstream llama.cpp tree does contain tools/mtmd, but it is not part of the Android target.
- Added a microphone button beside Send. Android SpeechRecognizer is initialized on demand, asks for RECORD_AUDIO permission only when used, requests the selected app language and prefers offline recognition. Recognized speech is inserted into the composer; the user taps Send to submit it.
- Added the microphone permission and Android speech-recognition service visibility query. Microphone hardware is marked optional for installation.
- The voice feature is speech-to-text input only. Model audio output/TTS is not implemented. Actual recognition depends on an installed Android speech service and matching language pack; offline operation is a preference, not a guarantee.
- Updated Settings' microphone permission explanation and corrected the splash overlay's element lookup discovered during static ID review.

#### Validation performed
- Node.js inline JavaScript syntax check passed.
- No duplicate HTML IDs.
- 12 language options remain present.
- MCP dedicated page and navigation target are absent; MCP Settings and API switch/address are present.
- Nine media capability groups are present.
- AndroidManifest.xml parses as valid XML.
- Editable UI source and packaged WebView asset are byte-identical.
- Confirmed Android app CMake links llama and llama-common only; it does not link mtmd.
- Confirmed upstream llama.cpp/tools/mtmd source exists but is not wired into this Android module.
- Confirmed app module currently has no src/test or src/androidTest directory.
- Static JavaScript ID scan still reports metricEngine, metricModel and metricModels; these are legacy dashboard metric nodes and their references are guarded by existence checks. The splash #splash false positive in the broad scan came from the CSS selector; JavaScript now uses the correct getElementById key.
- Not performed: Kotlin compilation, Gradle build, C++ build, APK creation/install, S24 device runtime, real GGUF metadata scan against an imported model, microphone permission/runtime recognition test, file picker test, or attachment-to-inference runtime test. Do not claim these have passed.

#### Backup and modified files
- Backup folder: _session_backups\\2026-11-21-mcp-media-voice
- Backup contains the pre-change editable UI source (source-index.html), packaged UI (index.html), MainActivity.kt, AndroidManifest.xml, GgufMetadata.kt and GgufMetadataReaderImpl.kt.
- Modified: editable UI index.html; packaged app/src/main/assets/index.html; MainActivity.kt; AndroidManifest.xml; llama Android binding GgufMetadata.kt; GgufMetadataReaderImpl.kt; this guide.
- No GitHub operations, build, install or dependency downloads were performed.

#### Current completeness audit
| Area | Status | Remaining work |
|---|---|---|
| Dashboard / navigation | UI and native snapshots implemented | Real GPU telemetry, UX/runtime validation |
| Chat / local inference | Local text generation and streaming integrated | Replay saved session turns into native model context |
| Chat / remote inference | OpenAI-compatible SSE path and server profiles integrated | Advanced headers/timeouts, robust capability discovery |
| Chat / plain text files | Text/code/data extraction is connected to prompt | Better size handling, content previews and security review |
| Images / video / audio files | UI categories and GGUF detection hints only | Link mtmd, vision/audio projectors, frame/audio decoding and multimodal JNI prompt path |
| PDF / Word / Office / sheets / slides | UI categories only | Add document parsers and safe extraction pipeline |
| eBooks / archives | UI categories only | Add safe readers/unpackers and limits |
| Voice | Android speech-to-text input bridge added | Device test, language-pack handling, partial results, optional TTS output |
| Models / GGUF | Import/load/unload and metadata scan | Show richer model metadata, sidecar pairing UX, runtime validation |
| GPU / Hybrid | Vulkan CMake backend enabled, dynamic backend loading wired, runtime device inventory and CPU fallback | Native build and actual S24 Vulkan inference test remain pending |
| Servers | Profile CRUD, health check and SSE chat | Advanced auth/headers/timeouts and runtime tests |
| API | Outbound remote API details and request sample | Local REST API is not exposed; diagnostics and remote model capabilities absent |
| MCP | Settings persistence and API toggle/address only | MCP transport/client, discovery/handshake, secure tokens, tool invocation, approvals and audit |
| Tools | Catalog/permission design only | Implement Android/web tool adapters and model tool-call orchestration |
| Agent | Placeholder settings only | Planner, execution loop, cancellation, permissions and audit |
| Localization | 12 language choices and RTL/LTR preference | Full translation dictionaries and complete RTL layout pass (deferred until final phase as requested) |
| Settings / safety | Preferences, always-on context, warnings and haptics wired | Device runtime verification, more granular permission UX |
| Conversations | Local transcript persistence/favorites/session list | Replay context on session switch; currently transcript restoration resets native context |
| Logs | Persistent Android/WebView/Kotlin/llama.cpp diagnostics, search, severity/category filters, 5,000-line archive paging, Copy all, selected-text floating Copy/Select all and clear | Export/share and device persistence/runtime tests |
| Tests / release | Node.js UI syntax/ID/icon checks and local Vulkan dependency-path checks | Authorized Gradle/Kotlin/C++ build, APK, install and S24 regression |

#### Next actions
1. Implement and link the Android mtmd target and JNI multimodal input path; inspect model metadata plus required projector/encoder sidecars before enabling image/audio.
2. Add video frame extraction and audio decoding/feature input before enabling video/audio attachments.
3. Add PDF/Word/Office, spreadsheet, presentation, eBook and archive parsers with file size, decompression and prompt-length limits.
4. Add MCP client transport and server discovery, encrypted credential storage, per-tool approval UI, revocation and audit logs.
5. Implement tool execution adapters (web, SAF-scoped files, media sessions, app launch, notifications, device status) and connect them to a model tool-call loop.
6. Implement saved-session context replay and test long conversations.
7. Complete GPU backend support and real device telemetry.
8. Keep full translation work deferred until the final localization pass, as requested.
9. Build/install and run S24 runtime tests only after explicit user authorization.

### 2026-11-21 — Dashboard model advisor, model lifecycle and CPU/GPU status
- Added a Dashboard model-download advisor using current available RAM, total RAM, CPU core count, sampled system CPU utilization, thermal status and the native GPU backend flag. It estimates a conservative GGUF Q4_K_M model-size/parameter tier and suggests context length and CPU thread count. This is a heuristic estimate, not a model benchmark or guaranteed fit.
- Added native system metrics for available RAM/low-memory state, CPU utilization from deltas in /proc/stat, SoC model, hardware identifier and supported ABIs. The first CPU utilization sample can be unavailable until a second sample is collected.
- Dashboard CPU card now shows core count and measured system CPU utilization. GPU card reports the actual llama.cpp backend state and SoC identity; it does not claim GPU acceleration from hardware presence alone.
- Confirmed existing import behavior: Android Storage Access Framework reads the selected GGUF URI and copies bytes into app-private files/models; it does not move, rename or modify the Downloads/original source file. Confirmed existing startup restoration uses the saved activeModel preference to reload the app-private copy after engine initialization.
- Changed model deletion: the red Delete action now unloads the model first if active, deletes only the private GGUF copy, removes that model's saved inference settings and active-model preference, then refreshes the library. The original file outside app-private storage is not touched.
- Model compute settings now disable GPU/Hybrid controls when the native backend reports CPU-only. The native load config also falls back to CPU when a saved GPU request exists but no GPU backend is available, avoiding a false GPU claim or failed restore.
- Synced the editable UI source to app/src/main/assets/index.html.
- Validation: Node.js inline JavaScript syntax check passed; no duplicate HTML IDs (114 unique IDs); source and packaged asset SHA-256 hashes match. Static source inspection confirmed private-copy import and startup model restore paths.
- Not performed: Kotlin/Gradle/C++ compilation, APK build/install, physical S24 testing, actual model load/delete test, CPU telemetry runtime test or GPU inference test. No compiler/Gradle executable was available through the current shell inspection; no build was attempted.
- GPU limitation remains: current Android llama.cpp build is CPU-only. Vulkan/GPU inference cannot be claimed complete until the Vulkan backend and its required CMake dependencies are integrated and validated on the S24.
- Backup: _session_backups\\2026-11-21-dashboard-model-cpu-gpu (source UI, packaged UI, MainActivity.kt and this guide before edits).
- Modified files: UI source index.html; packaged app asset index.html; MainActivity.kt; PROJECT_GUIDE.md.

## Updated next actions
1. Authorize a Gradle/Kotlin/C++ build and fix any integration errors before device testing.
2. Test model import from Downloads, confirm original file remains unchanged, confirm private copy and automatic startup restore, and test deleting both active and inactive models.
3. Validate model-advisor recommendations under low/normal RAM and thermal conditions on the S24; tune safety margins using real load measurements.
4. Authorize the native build, resolve any compile/link issues, then validate actual Vulkan device discovery and GPU layer offload on the S24; until that test passes, GPU inference remains unverified.
5. Continue remaining multimodal parser/runtime work and full localization only in the final phase.

### 2026-11-21 — Vulkan backend wiring, diagnostics archive and SVG icon pass

- Enabled the llama.cpp Vulkan backend in the Android native configuration with **GGML_VULKAN=ON** and dynamic backend loading (**GGML_BACKEND_DL=ON**). The JNI startup loads backend libraries from the app native-library directory before llama_backend_init().
- Native backend discovery now reports the registered backend/device names, device description and available/total memory when the driver exposes it. Detailed inventory is logged once at startup; periodic Dashboard polling does not repeatedly flood the log. GPU availability is still derived from a real non-CPU backend with at least one registered device. CPU fallback remains active when no Vulkan device is registered.
- Vulkan build configuration uses the already-present Android SDK packages: NDK **27.2.12479018**, CMake **4.1.2**, NDK glslc, SPIR-V headers, Vulkan loader stubs for Android API 33, and the installed Visual Studio 2022 C++ host tools required by the shader-generator subproject.
- Updated the Android project's local.properties SDK path to D:/Unity LTD/Editor/Data/PlaybackEngines/AndroidPlayer/SDK, matching the installed SDK location. Updated the llama Android module to the installed NDK/CMake versions rather than versions absent from that SDK.
- Vulkan is wired in source, but it is not yet proven to compile or run on the S24. The actual runtime GPU mode remains unavailable until a native build succeeds and the phone reports a Vulkan backend/device.
- Expanded persistent diagnostics:
  - Android logcat capture for this app process, including Kotlin, Android runtime and JNI logs. Both llama_log_set and ggml_log_set route engine diagnostics to Android logcat; native VERBOSE/DEBUG logging remains enabled in release builds.
  - WebView console messages, main-frame load errors, renderer termination, JavaScript errors and unhandled promise rejections.
  - Engine state transitions, uncaught Kotlin exceptions with stack traces, model load/delete outcomes, inference configuration, backend inventory, server status, voice activity, attachment metadata and user navigation/control changes.
  - UI field changes record field IDs and value lengths only; prompt text, speech transcripts and credential values are not written to the log. Bearer tokens/API keys/access tokens continue to be redacted.
  - Persistent files rotate at 4 MiB per file across the active log and three backups (up to approximately 16 MiB). The Logs page displays 5,000 entries at a time and can load older pages; Copy all still copies the complete retained archive.
- Added a category filter alongside search and severity. The floating selection toolbar appears when text inside the log list is selected and provides Copy and Select all. Copy uses Android's clipboard bridge.
- Completed the theme-matched inline SVG icon pass across navigation, bottom navigation, dashboard/system cards, settings sections, model/server/chat/log actions, attachment controls and the log-selection toolbar. Replaced the attachment image glyph with the dedicated image icon.
- Synced Root Ai , UI source/index.html to app/src/main/assets/index.html.
- Validation performed:
  - Node.js parsed the complete inline application JavaScript successfully.
  - 118 HTML IDs are unique; no duplicate IDs.
  - All 40 SVG icon shapes referenced by the UI are present.
  - Source UI and packaged WebView asset SHA-256 hashes match: BA43D486391E9E0708471493197AB3F6939D0F9ADC6014A5A498D06B32692F99.
  - Confirmed NDK glslc, SPIR-V headers, Vulkan loader stubs for both arm64-v8a and x86_64 at API 33, CMake 4.1.2, and Visual Studio cl.exe/vcvars64.bat are present.
  - Static source checks confirm Vulkan Gradle/CMake flags, dynamic backend loading, actual device reporting, logcat/crash capture and older-log paging.
- Not performed: CMake configure, Gradle/Kotlin/C++ compilation, APK build, install, model inference, or physical S24 Vulkan/logging tests. No GitHub operations were performed.
- Backup: _session_backups/2026-11-21-vulkan-logs-icons-0514 (pre-change UI source/asset, MainActivity, llama.cpp CMake/Gradle/C++ files, logging.h, project guide and local.properties).
- Modified files: UI source index.html; packaged app asset index.html; MainActivity.kt; llama Android CMakeLists.txt; llama Android build.gradle.kts; llama.cpp ai_chat.cpp and logging.h; project local.properties; PROJECT_GUIDE.md.

## Updated next actions
1. Authorize a native Gradle/CMake build and resolve any Vulkan shader-generator, linker or packaging errors.
2. Install and test on the S24: confirm Vulkan backend registration, device description/memory reporting, GPU layer offload and CPU fallback on unsupported devices.
3. Exercise the Logs page on-device: confirm logcat/native capture, selection toolbar Copy/Select all, category/severity filters, older-page loading, Copy all and log rotation.
4. Continue remaining multimodal parser/runtime work and full localization only in the final phase.

### 2026-11-21 — User boundary and read-only Vulkan preflight

- User's explicit operating boundary for this phase: do not install anything, do not build or compile, do not delete files, and do not change anything outside the Android project root. No GitHub operations.
- Read the full PROJECT_GUIDE.md and inspected current project configuration and Vulkan-related source before proceeding.
- No application source, Gradle, CMake, Kotlin, C++, SDK, NDK, or device files were changed in this phase. No build/configure/test/install command was run.
- Read-only checks confirmed:
  - Android project root is D:\Github\Root Ai\Root Ai UI\Root AI Android.
  - settings.gradle.kts includes the llama module using ../../Engine/llama.cpp/examples/llama.android/lib; this module and its source are outside the Android project root. Do not modify those external files under the current boundary.
  - local.properties is inside the project and currently points to the already configured Unity Android SDK path.
  - App uses compile/target SDK 36, min SDK 33, Java/Kotlin 17, and ABIs arm64-v8a and x86_64.
  - llama Android module declares NDK 27.2.12479018 and CMake 4.1.2; Vulkan and dynamic backend flags are present in Gradle/CMake source.
  - App's preBuild task syncs the UI source into the packaged asset. It was not invoked, so no automatic asset copy occurred.
  - llama.cpp dynamic backend loader scans the supplied native-library directory for backend shared libraries. Static source inspection alone does not establish that libggml-vulkan.so is actually packaged into the app's native library directory.
  - Vulkan shader generation uses an external host build step (vulkan-shaders-gen) and Windows Visual Studio host compiler configuration. This remains unverified without CMake configure/build, which is prohibited in this phase.
- Result: source-level Vulkan integration exists, but Android Vulkan backend packaging, successful native compilation, and runtime GPU inference remain unverified. Do not label GPU inference as operational.
- No deletions, installations, builds, downloads, or changes outside the Android project root were performed.
- Backup of this guide before this note: _session_backups\2026-11-21-readonly-preflight\PROJECT_GUIDE.md.

## Updated next actions (respecting current authorization)
1. Continue only read-only inspection or source/configuration edits strictly inside the Android project root.
2. Do not edit D:\Github\Root Ai\Engine\llama.cpp or any other path outside the Android project root unless the user explicitly changes this boundary.
3. Do not configure, build, compile, install, download, or delete anything unless the user explicitly authorizes that exact operation.
4. If the user later authorizes a build, first clarify whether they also authorize changes to the external llama.cpp module, because Gradle includes that module from outside the Android project root.


### 2026-11-21 — Corrected project boundary clarification

- User clarified that “outside the project” means outside the top-level project folder **D:\\Github\\Root Ai**, not outside the nested Android project folder.
- This clarification supersedes the narrower boundary recorded in the immediately preceding read-only preflight entry.
- Authorized working boundary now includes all project content under D:\\Github\\Root Ai, including:
  - D:\\Github\\Root Ai\\Root Ai UI\\Root AI Android
  - D:\\Github\\Root Ai\\Root Ai UI\\Root Ai , UI source
  - D:\\Github\\Root Ai\\Engine\\llama.cpp
- No files or folders outside D:\\Github\\Root Ai may be modified.
- The user's other restrictions remain unchanged: do not install, download, build, compile, or delete anything unless separately and explicitly authorized. No GitHub operations without explicit instruction.
- Re-read this guide and inspected the current Android Gradle/CMake configuration and llama.cpp JNI implementation after the clarification. Confirmed the Android project includes the llama module from the Engine folder inside the now-authorized Root Ai boundary.
- Static source review only; no source code was changed in this correction. No build, configure, install, download, deletion, or GitHub operation was performed.
- Backup: _session_backups\\2026-11-21-root-boundary-correction\\PROJECT_GUIDE.md.

## Corrected operating boundary and next actions

1. Work anywhere inside D:\\Github\\Root Ai when needed, including the llama.cpp Android module.
2. Keep all edits, backups, and generated project artifacts inside D:\\Github\\Root Ai.
3. Continue static implementation and source validation without building or installing.
4. For build, compile, install, download, deletion, or GitHub operations, obtain separate explicit authorization first.
5. Keep Vulkan backend packaging and actual S24 runtime inference marked unverified until the user authorizes the required build and device test.


### 2026-11-21 — libmtmd integration and real projector capability probe

- Began the multimedia work after the user clarified that the allowed edit boundary is the complete top-level project folder D:\\Github\\Root Ai. All changes in this phase remain inside that folder.
- Android llama module CMake arguments now explicitly enable the standalone **libmtmd** target, disable unrelated llama.cpp CLI tools, and disable MTMD's FFmpeg/subprocess video helper on Android:
  - LLAMA_BUILD_TOOLS=OFF
  - LLAMA_BUILD_MTMD=ON
  - MTMD_VIDEO=OFF
- Linked the Android JNI library against `mtmd` and included the public mtmd headers.
- Added a native JNI probe that attempts to load each imported `mmproj*.gguf` against the currently loaded text model using `mtmd_init_from_file`, then queries `mtmd_helper_get_capabilities`, `mtmd_support_vision`, and `mtmd_support_audio`.
- The probe releases the temporary projector context immediately after detection so a second large model is not kept resident in RAM. It does not infer capability from architecture names or metadata-key hints.
- MainActivity searches imported projector sidecars and calls the native probe. Projector files larger than 25% of currently available RAM are skipped to reduce the risk of an out-of-memory termination; the capability report explains when probing was deferred.
- The Models library now identifies files named as mmproj sidecars separately, shows a Projector label instead of Load/settings, and the native bridge rejects attempts to load a projector as the primary text model.
- UI capability chips can now distinguish an actual libmtmd model detection from an unsupported model, including video detection when the backend reports it.
- **Important safety gate:** image, audio, video, document, spreadsheet, presentation, eBook and archive runtime attachment flags remain false. This phase adds actual projector/model compatibility detection only; it does not yet pass media bytes through the chat inference path. No attachment is enabled merely because an architecture or sidecar filename looks multimodal.
- The editable UI source was synchronized to the packaged WebView asset.
- Validation performed:
  - Node.js syntax check of the complete inline UI JavaScript passed.
  - UI source and packaged asset SHA-256 hashes match: 1CC834244D62322BF001703B8E717AA30E7C8A49851CD753C15FB89141916505.
  - Static checks confirmed MTMD CMake flags, native target linkage, JNI symbol, Kotlin declaration/wrapper, MainActivity probe call, projector-only handling, and that runtime media flags remain gated.
- Not performed: CMake configure, Gradle/Kotlin/C++ compilation, APK build/install, model/projector loading, media inference, or S24 runtime testing. No build, install, download, deletion, or GitHub operation was performed.
- Backup: _session_backups\\2026-11-21-mtmd-capability-probe (pre-change Gradle, CMake, JNI C++, Kotlin interface/implementation, MainActivity, UI source/asset, and project guide; also contains the extracted JS syntax-check file).
- Modified files: Engine/llama.cpp/examples/llama.android/lib/build.gradle.kts; Engine/llama.cpp/examples/llama.android/lib/src/main/cpp/CMakeLists.txt; Engine/llama.cpp/examples/llama.android/lib/src/main/cpp/ai_chat.cpp; Engine/llama.cpp/examples/llama.android/lib/src/main/java/com/arm/aichat/InferenceEngine.kt; Engine/llama.cpp/examples/llama.android/lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt; Root Ai UI/Root AI Android/app/src/main/java/com/rootai/mobile/MainActivity.kt; Root Ai UI/Root Ai , UI source/index.html; Root Ai UI/Root AI Android/app/src/main/assets/index.html; this guide.

## Updated next actions (multimedia)

1. Implement image and audio byte-buffer ingestion through libmtmd: Android picker/URI read, bounded buffers, image/audio bitmap creation, mtmd tokenization, media chunk evaluation, and native chat generation. Keep each UI attachment disabled until that complete path is present.
2. Implement Android-native video frame extraction (MediaExtractor/MediaCodec or MediaMetadataRetriever) and feed sampled frames to mtmd; do not enable video while the decoder path is absent. MTMD_VIDEO remains OFF because its helper depends on FFmpeg/subprocess.
3. Add safe parsers and extraction limits for PDF, Word/Office, spreadsheets, presentations, eBooks and archives. These formats should be gated by actual parser availability; their extracted text can then use the text model.
4. Add sidecar pairing/selection UX and expose the verified projector name/capability reason in the Models/Chat UI.
5. After separate user authorization, configure/build the native and Android targets, resolve integration errors, then test image/audio/video/document paths and capability detection on the Samsung Galaxy S24.
6. Keep full translations deferred until the final localization phase, as requested.


### 2026-11-21 — Local image/audio attachment ingestion through libmtmd

- Continued inside the authorized top-level project boundary D:\\Github\\Root Ai. All modified files and backups remain under that folder.
- Implemented a local-only image/audio attachment path from the Chat composer through the Android bridge and JNI into libmtmd:
  - The UI reads selected media files with FileReader and sends base64 payloads to the Android JavaScript bridge; prompt text and attachment names remain separate.
  - MainActivity validates the active model's verified capability record, canonical projector path, local inference mode, memory headroom, file extensions, attachment count and byte limits. It decodes the bytes and forwards them to the native engine.
  - The Kotlin InferenceEngine interface and JNI wrapper now expose sendUserPromptWithMedia.
  - Native C++ loads the selected projector for the current media turn, decodes image/audio buffers using mtmd_helper_bitmap_init_from_buf, inserts mtmd's media markers into the chat-formatted user prompt, tokenizes with mtmd_tokenize, and evaluates the text/media chunks through mtmd_helper_eval_chunks before normal token generation continues.
  - The projector context is scoped with unique_ptr and is released automatically after preprocessing/evaluation (including error paths), before text generation begins. It is not kept resident in RAM for the rest of the conversation.
- Capability reporting now enables image/audio only when libmtmd verifies a compatible projector with chat and text-generation support. Audio additionally requires a valid model input sample rate. The image/audio UI buttons are still capability-gated; video and document-related categories remain disabled.
- Supported image extensions in this phase: JPG/JPEG, PNG, BMP and GIF. Supported audio extensions: WAV, MP3 and FLAC. WebP, HEIC, M4A, AAC, OGG and video are intentionally not advertised as supported.
- Safety limits:
  - Up to 4 media attachments per message.
  - 10 MB maximum per file and 12 MB combined compressed payload.
  - Image dimensions are preflighted in Android and limited to 16 megapixels.
  - Android miniaudio decode is now capped at 16 MiB of PCM before vector allocation; native input also enforces 16 MiB per audio bitmap and 64 MiB combined decoded media.
  - The projector is not loaded when Android reports low memory or its file size exceeds 25% of currently available RAM. This is a conservative heuristic, not a guarantee of memory fit.
- Added libmtmd helper diagnostics to the existing Android logcat callback, so media decode/preprocessing errors reach the app's Logs archive.
- Updated the Chat attachment picker to use format-specific filters and updated the attachment disclaimer. Text-file extraction remains separate; mixed text + binary media in one send is rejected rather than silently mishandled.
- UI source synchronized to the packaged WebView asset.
- Validation performed:
  - Node.js syntax check of the complete inline UI JavaScript passed.
  - All 118 HTML IDs are unique.
  - UI source and packaged asset SHA-256 match: BAD09A06573296C67B8BCCC0BA4AC3F3127E750F7CB60771DEC45816F0F55615.
  - Static checks confirmed libmtmd build flags and linkage, media helper/tokenization/evaluation APIs, JNI symbol, Kotlin interface/wrapper, Android bridge validation, capability gates, RAII projector lifetime, audio PCM allocation cap, and continued video/document gating.
- **Not verified at runtime:** no CMake configure, Gradle/Kotlin/C++ build or compile, APK generation/install, model/projector load, media decoding/inference, or Samsung Galaxy S24 test. The image/audio path is wired in source but must not yet be described as proven working on-device.
- No installation, download, build, compile, deletion, or GitHub operation was performed.
- Backup: _session_backups\\2026-11-21-mtmd-media-ingestion (pre-change C++, Kotlin interface/implementation, MainActivity, UI source/asset, project guide, and mtmd-helper.cpp; extracted UI JS syntax-check file also retained).
- Modified files: Engine/llama.cpp/examples/llama.android/lib/src/main/cpp/ai_chat.cpp; Engine/llama.cpp/examples/llama.android/lib/src/main/java/com/arm/aichat/InferenceEngine.kt; Engine/llama.cpp/examples/llama.android/lib/src/main/java/com/arm/aichat/internal/InferenceEngineImpl.kt; Engine/llama.cpp/tools/mtmd/mtmd-helper.cpp; Root Ai UI/Root AI Android/app/src/main/java/com/rootai/mobile/MainActivity.kt; Root Ai UI/Root Ai , UI source/index.html; Root Ai UI/Root AI Android/app/src/main/assets/index.html; this guide.

## Updated next actions (multimedia)

1. When the user explicitly authorizes a build/compile, run the native Gradle/CMake build and resolve C++/Kotlin/JNI integration errors. Do not build before that authorization.
2. On the S24, test compatible vision and audio models with their exact matching mmproj files; verify JPEG/PNG/BMP/GIF and WAV/MP3/FLAC input, memory guards, stop/cancel behavior, logs and CPU/GPU behavior.
3. Review projector RAM estimates against actual S24 memory use and tune limits based on measured runtime data.
4. Implement Android-native video frame extraction and feed sampled frames into libmtmd; keep video disabled until the decoder and per-model video-template path are implemented and tested.
5. Add safe, bounded parsers for PDF, Word/Office, spreadsheets, presentations, eBooks and archives; enable each category only after its parser is actually connected.
6. Keep full translations deferred until the final localization phase, as requested.


### 2026-11-21 — Agent foundation, execution modes, chat controls and memory

- Continued only inside the authorized top-level workspace `D:\\Github\\Root Ai`. No build, compile, install, download, deletion, or GitHub operation was performed.
- Created backup set under `_session_backups\\2026-11-21-agent-foundation` for the editable UI, packaged WebView UI, MainActivity and this guide. The folder also contains the extracted inline JavaScript used for syntax validation.
- Reworked the Chat `~` control into a left-anchored dropdown panel sized to approximately half the viewport width, opening below the control. It contains Agent Mode, Mic Access, Chat Memory and a subdued RECENT session list.
- Agent Mode is gated by the global Root AI Agent setting. Until the planner/model adapter and tool providers are connected, sending a message while Agent Mode is selected is deliberately blocked with an explicit explanation; it does not silently fall back to ordinary chat.
- Mic Access reflects the actual Android RECORD_AUDIO permission. Added a dedicated permission request bridge, permanently-denied handling that opens Android app settings, a permission snapshot field, and an onResume refresh after returning from system settings. Turning the switch off opens Android app settings because an app cannot revoke its own runtime permission.
- Chat Memory is independent of transcript retention. When enabled, the most recent four stored sessions (up to eight messages each, bounded to 8,000 characters) are injected as reference-only, untrusted context into local, remote and image/audio prompts. When disabled, no archived session context is added. The existing Save conversation sessions preference still controls local transcript persistence.
- Replaced the reserved Agent settings placeholder with Root AI Agent enablement, Local/Hybrid/Cloud mode selection, approval policy, network/file permission preferences, and External Agent profile management (up to 20 HTTPS endpoint profiles). Profiles are saved but are not connected; no external handshake or tool execution is claimed.
- Added a Dashboard Agent Mode Advisor using available RAM, CPU load/core count, thermal status, loaded local model and configured remote server. It recommends a mode only; it never changes the user's selected mode.
- Added `app/src/main/java/com/rootai/mobile/agent/AgentRuntime.kt`: shared Local/Hybrid/Cloud execution-mode types, planner/provider/approval interfaces, per-tool permission and risk contracts, bounded step/output limits, cancellation checks and audit events. It is an orchestration core contract, not yet wired to a real model planner, registered Android/MCP tools, external-agent transport or approval UI.
- Android settings persistence validates execution mode, caps external-agent profiles at 20, accepts HTTPS endpoints only, and forces external profiles to remain disabled until a real connection layer exists.
- Synced editable UI source to the packaged Android WebView asset.
- Static validation:
  - Node.js inline JavaScript syntax check passed.
  - 134 HTML IDs found; zero duplicate IDs.
  - Required Agent, microphone, Chat Memory and dashboard advisor UI IDs are present.
  - Static source checks passed for microphone permission bridge/snapshot, external-agent profile validation, approval policy persistence, AgentRuntime orchestration loop, permission contract, approval gate and bounded execution.
  - UI source and packaged asset SHA-256 match: `D52A2FD03F777E5EC8CCAB526EB2F85F8BB357C068A5BE9A935D7D384157EA95`.
- Not verified: Kotlin compilation, Android build, runtime UI, microphone permission flow on device, resource advisor calibration, Agent model-planner integration, tool registry, approval prompts, MCP handshake or external-agent connectivity. No build/compile was run, as required.
- Modified files: `Root Ai UI/Root Ai , UI source/index.html`; `Root Ai UI/Root AI Android/app/src/main/assets/index.html`; `Root Ai UI/Root AI Android/app/src/main/java/com/rootai/mobile/MainActivity.kt`; new `Root Ai UI/Root AI Android/app/src/main/java/com/rootai/mobile/agent/AgentRuntime.kt`; this guide.

## Updated next actions — Agent

1. Implement the concrete tool registry with strict JSON schemas, argument validation, per-tool permissions, scoped Storage Access Framework handles, network allowlists and cancellation.
2. Implement a tool registry with per-tool schemas, scoped Android Storage Access Framework access, network allowlists, risk classification and cancellation.
3. Build the approval UI and audit-log bridge; sensitive actions must always require explicit approval regardless of general settings.
4. Implement MCP transport/handshake and external Agent protocol adapters; profiles remain non-executable until authenticated, validated and explicitly enabled.
5. Test Chat Memory retrieval, session switching, mic permission grant/denial/permanent denial, Agent mode gating and dashboard recommendations on the Samsung Galaxy S24.
6. Only after the user separately authorizes it, run the native Gradle/CMake build and resolve Kotlin/JNI/C++ errors. Do not build before that authorization.
7. Keep video/document parser expansion and full localization deferred until their planned phases.


### 2026-11-21 — Agent planner adapters and adaptive resource protection

- Continued within `D:\\Github\\Root Ai` only. Created pre-change backups of MainActivity, UI source, packaged asset and project guide under `_session_backups\\2026-11-21-resource-governor`. No build, compile, install, download, deletion or GitHub operation was performed.
- Added `runtime/ResourceGovernor.kt`:
  - Tracks NORMAL, CONSERVE and CRITICAL modes using Android available RAM, low-memory state, thermal status, CPU load and Android trim callbacks.
  - Uses hysteresis to avoid rapidly switching modes around thresholds.
  - CRITICAL is triggered by Android low-memory/critical trim, under 700 MB available RAM, under 7.5% RAM headroom or thermal status 4+.
  - CONSERVE is triggered by under 1.45 GB available RAM, under 16% headroom, 85%+ RAM usage, severe thermal status, Android trim pressure or 95%+ CPU load (including during inference; only secondary work is reduced).
  - Recovery requires additional headroom; CRITICAL recovers first to CONSERVE, then to NORMAL.
  - The governor only changes secondary-work policy. It never unloads the model, cancels generation or modifies inference settings.
- MainActivity now evaluates resource policy in system snapshots and exposes mode/reason/RAM/CPU/inference/trim metadata. It observes Android `onTrimMemory` and `onLowMemory`, and logs mode transitions.
- Added Settings switch `Automatic resource protection` (default on).
- Added a persistent red high-pressure banner for both CONSERVE and CRITICAL (with a stronger red treatment for CRITICAL), including available RAM, CPU and reason.
- With automatic protection enabled:
  - UI animations/transitions, expensive visual filters and bottom-navigation blur are suppressed in CONSERVE/CRITICAL.
  - Snapshot polling backs off from 5 seconds to 10 seconds in CONSERVE and 15 seconds in CRITICAL.
  - In CRITICAL, new image/audio attachment processing is disabled in the UI and rejected again by the Android bridge; ordinary text chat remains available.
  - In CRITICAL, archived Chat Memory is temporarily omitted from new prompts to reduce prompt/context overhead. The user's Chat Memory and session retention preferences are not changed.
  - The native resource guard does not cancel an already-running model generation. Android may still throttle or terminate apps under OS-level extreme pressure; this cannot be guaranteed against by application code.
- Added `agent/AgentPlanners.kt`:
  - Local llama.cpp planner adapter with a strict JSON action/final response protocol and allow-listed registered tool names.
  - OpenAI-compatible non-streaming tool-call transport with timeouts and API-key support.
  - OpenAI-compatible planner adapter that converts registered tool definitions to function schemas and strictly parses the first returned tool call.
- Added a MainActivity planner factory that selects Local, Cloud or Hybrid planning based on the user-selected mode, loaded local model, configured remote server and critical resource state. Hybrid prefers remote planning during critical device pressure when a remote server is configured; if none exists it returns a clear error rather than starting a new local planner workload.
- Planner adapters are not yet exposed through the Chat bridge because the actual tool registry, per-tool argument validation, approval UI and audit persistence are the next required slice. No tool is currently executable through these adapters.
- UI source synchronized to packaged WebView asset.
- Static validation:
  - Node.js syntax check passed.
  - 139 HTML IDs; no duplicates.
  - 130 JavaScript ID references checked; zero missing required IDs (the three legacy dashboard metric IDs are intentionally optional/guarded).
  - UI source and packaged asset SHA-256 match: `E8E2840052980BA841D4F318EED789D22DA33542567906C0E924473D0655870B`.
  - Required Kotlin source files exist.
- Not verified: Kotlin compilation, Android build, runtime resource thresholds, Android trim callback behavior, visual banner on device, media rejection under critical pressure, planner local generation, remote tool-call server compatibility, or S24 behavior. No build/compile was run.
- Modified files: `Root Ai UI/Root Ai , UI source/index.html`; packaged WebView asset; `MainActivity.kt`; new `runtime/ResourceGovernor.kt`; `agent/AgentRuntime.kt`; new `agent/AgentPlanners.kt`; this guide.

## Updated next actions — Agent and resource management

1. Implement a concrete tool registry with strict JSON schemas, argument validation, per-tool permissions, scoped Storage Access Framework handles, network allowlists and cancellation.
2. Implement the approval dialog and persistent audit bridge; sensitive/external actions must always require explicit approval.
3. Wire `createAgentPlanner` and `AgentRuntime` to the Chat bridge, including safe serialization of planner calls, generation exclusivity, stop/cancel and visible execution steps. Keep Agent Mode unavailable until the complete path is connected.
4. Add MCP transport/handshake and external Agent protocol adapters. Saved external profiles remain non-executable until authenticated, validated and explicitly enabled.
5. Test ResourceGovernor thresholds, hysteresis, trim callbacks, banner visibility, automatic feature shedding and recovery on the Samsung Galaxy S24 under controlled memory/CPU/thermal conditions.
6. Test local and OpenAI-compatible planner responses against representative models/servers, including malformed JSON, unsupported tool calls, timeout and cancellation.
7. Resume the authorized Gradle/CMake build after the missing AGP 8.13.2 and other required dependencies are available in a permitted offline cache or through an explicitly authorized accessible repository.
8. Keep video/document parser expansion and full localization deferred until their planned phases.

### 2026-11-21 — First authorized build attempt and device preflight

- User explicitly authorized moving to the software build and test phase. APK installation remains a separate action and was not performed.
- Re-read this guide and inspected the active Android project, Gradle settings/version catalog, app Gradle configuration, local.properties, llama Android library Gradle configuration and native CMakeLists.
- Confirmed host tooling: Temurin JDK 17.0.20.1; Gradle wrapper 8.14.3; Android SDK platforms include android-36; build-tools 36.0.0; NDK 27.2.12479018; CMake 4.1.2; Visual Studio 2022 C++ compiler; NDK SPIR-V headers and glslc are present. local.properties points to the Unity Android SDK under D:\\Unity LTD.
- Checked adb devices -l; no Android device was listed. The Samsung Galaxy S24 is therefore not currently available for ADB runtime testing.
- Attempted :app:assembleDebug --offline without downloading dependencies. The build stopped during plugin resolution, before Kotlin/C++ compilation or any APK task: the configured Android Gradle Plugin 8.13.2 is not available in the existing offline dependency cache.
- Existing Gradle cache contains AGP 8.13.1 and Kotlin Gradle plugin 2.3.0 artifacts, but isolated offline resolution did not resolve AGP even when mapped to 8.13.1. No project plugin versions were changed to work around this.
- No APK was produced; no Kotlin/JNI/C++ compilation, install, app launch, model load, inference or S24 runtime test occurred. No dependency download was performed.
- Workspace-local build support/cache paths created under D:\\Github\\Root Ai: .gradle-user-home, .gradle-ro-cache (junction to the pre-existing Gradle modules cache, used read-only), .android-user-home, .android-sdk-home, .build-temp, .offline-build.init.gradle, and a local copy of the existing Gradle modules-2 cache. Gradle also generated the project-local build/reports/problems/problems-report.html. These are build-support artifacts, not application source changes.
- No application source, Android configuration or UI files were modified in this session. This guide is the only project document updated. Backup: _session_backups\\2026-11-21-first-build-attempt\\PROJECT_GUIDE.md.before.

## Updated next actions — Build and S24 validation

1. Obtain the exact configured AGP 8.13.2 plugin and any other missing Android/Gradle dependencies through an accessible repository or a supplied offline cache. Do not download anything until the user explicitly authorizes it; do not assume Google repositories are reachable.
2. Re-run :app:assembleDebug, then fix actual Kotlin, JNI and C++ compiler errors one at a time. Keep the project's declared toolchain versions unless a deliberate version change is agreed.
3. Connect the Samsung Galaxy S24 with USB debugging enabled and accept its RSA authorization prompt; confirm it appears in adb devices -l.
4. After a successful APK build, request/confirm separate permission before installing it on the S24, then test startup, UI navigation, permissions, model import/load, text inference, resource governor, media capability gates, server chat and logs.
5. Keep Agent tool execution, MCP, full localization, video and document parsing gated until their implementation and runtime validation are complete.

### 2026-11-21 — Authorized dependency resolution and first full debug-build attempt

- User explicitly authorized downloading missing Gradle dependencies from non-Google mirrors and confirmed the Samsung Galaxy S24 was connected by USB.
- ADB identified the connected handset as Samsung Galaxy S24 (SM-S928B). USB/ADB was not used to install or launch the app.
- Verified the Aliyun Google Maven mirror could serve the exact AGP 8.13.2 artifact. Added a workspace-local temporary Gradle init script at `D:\\Github\\Root Ai\\.aliyun-build.init.gradle` to put Aliyun Google and public mirrors ahead of the project's normal repositories. No project repository/version configuration was changed.
- Downloaded Gradle/Android/Kotlin dependency artifacts into the workspace-local Gradle home `D:\\Github\\Root Ai\\.gradle-user-home`; Android user state and temporary build files were also directed under `D:\\Github\\Root Ai`. No Google-hosted dependency download was used in this run.
- The first mirror-backed attempt exposed conflicting `ANDROID_SDK_HOME` and `ANDROID_USER_HOME` environment values. Retried with only `ANDROID_USER_HOME` set; no Android SDK path or project configuration was edited.
- The corrected attempt configured both Android projects and ran resource/manifest tasks successfully. `:app:mergeDebugResources`, `:app:processDebugMainManifest`, `:app:processDebugManifest` and `:app:processDebugResources` completed; merged manifest reported SUCCESS.
- `:llama:compileDebugKotlin` completed using the Kotlin daemon. One warning remains at `InferenceEngineImpl.kt:221:42`: implementation parameter name differs from supertype parameter name (`systemPrompt`); this is a warning, not a compilation error.
- The build then entered `:app:mergeExtDexDebug` and began D8 dexing transforms for AndroidX/Material dependencies. The Gradle process was force-terminated after the host became unresponsive; its final process output reported SIGKILL after 893 seconds. The build did not reach a successful `:app:assembleDebug` completion. App-module Kotlin compilation, CMake configuration/native C++ compilation, APK packaging and APK verification are not confirmed.
- A follow-up attempt configured Kotlin in-process execution, a 3 GB Gradle heap and a maximum of two workers to reduce memory pressure, but Desktop Commander could not start it because the host PowerShell command guard did not receive a response within 15 seconds. No second build was launched.
- No APK installation, app launch, model load, inference, or runtime test was performed. No application source, UI, Gradle version, NDK version or CMake version was changed during this build session. The S24 remained connected but was not used for runtime tests.
- The previous guide snapshot remains at `_session_backups\\2026-11-21-first-build-attempt\\PROJECT_GUIDE.md.before`. Build logs/output remain in the Gradle/Android build directories inside the authorized workspace.

## Updated next actions — Resume build and S24 testing

1. Before retrying, confirm Windows/PowerShell and Desktop Commander have recovered and inspect whether any Gradle/Kotlin daemon processes from the interrupted build remain.
2. Confirm the debug APK does not already exist or is not incomplete; if present, verify its timestamp and package before relying on it.
3. Retry `:app:assembleDebug` with the Aliyun init script, `-Pkotlin.compiler.execution.strategy=in-process`, `--max-workers=2`, and a suitable Gradle heap. Keep all Gradle caches, Android user state and TEMP/TMP under `D:\\Github\\Root Ai`.
4. Continue one error at a time through app Kotlin compilation, CMake configure, native C++/JNI compilation, dexing and APK packaging. Investigate the `systemPrompt` parameter-name warning separately; do not change it unless it is relevant to a real failure.
5. Verify APK existence, package ID, ABI contents and signature. Do not install until a successful APK is verified and installation is separately authorized.
6. Re-confirm `adb devices -l` lists the S24, then install only after authorization. Test startup, navigation, Android permissions, model import/load, local text inference, resource governor, media gates, server chat and log capture.

- Scope note: the Kotlin compiler daemon command line showed its default run-files directory as `C:\\Users\\Aliz\\AppData\\Local\\kotlin\\daemon`, outside the authorized workspace. The daemon may have created/updated runtime files there. No cleanup or deletion was attempted. Future builds must set `kotlin.daemon.runFilesPath` to a workspace-local path (or use the in-process compiler strategy) before invoking Kotlin compilation.


### 2026-11-21 — Backup copy of downloaded Gradle dependencies into Unity AndroidPlayer

- At the user's request, copied the workspace-local Gradle Maven artifact cache into the Unity AndroidPlayer directory without moving or deleting the source files.
- Source: `D:\\Github\\Root Ai\\.gradle-user-home\\caches\\modules-2\\files-2.1`
- Backup destination: `D:\\Unity LTD\\Editor\\Data\\PlaybackEngines\\AndroidPlayer\\Gradle-Dependencies\\modules-2\\files-2.1`
- Copied 1,973 files across 3,389 directories; total size 872,182,580 bytes (about 0.81 GiB). Robocopy reported 0 failed files and 0 mismatches; the subsequent source/destination inventory confirmed identical file counts and byte totals.
- This is a backup of Gradle/Maven dependencies (including Android Gradle Plugin, Kotlin and AndroidX artifacts), not a replacement for the Android SDK, NDK or CMake packages. Existing Unity SDK/NDK/CMake directories were not changed.
- No build, install, app launch or runtime test was started as part of this copy operation.


### 2026-11-21 — Native build resumed with shortened workspace path

- Continued the authorized offline `:app:assembleDebug` build. No downloads were performed; Gradle remained `--offline`.
- Confirmed app and llama Kotlin compilation and Android resource/manifest/dex preparation tasks were up-to-date/successful.
- First native attempt reached 35/553 Ninja steps, then the nested Vulkan shader-generator host CMake configure failed during MSVC compiler ABI detection. The CMake configure log showed the nested CMakeScratch object directory exceeded the 250-character path threshold and MSVC C1041 occurred while opening its PDB. The `/FS` flag was in fact passed, so the remaining issue was the excessive absolute path length rather than a missing flag. The Gradle daemon then disappeared as that attempt was interrupted; no APK resulted.
- To shorten paths without moving project files or changing anything outside the authorized workspace, created a temporary per-session `subst R: D:\\Github\\Root Ai` mapping and launched Gradle using `R:\\Root Ai UI\\Root AI Android`. Gradle user home, Android user state, TEMP/TMP and all generated files remain physically under `D:\\Github\\Root Ai`.
- Retried offline with `CMAKE_BUILD_PARALLEL_LEVEL=2`, `--max-workers=2`, and MSVC `CL=/FS`. CMake configured successfully through the Android ARM64 project, detected Vulkan 1.3.275 and glslc, and configured the Vulkan host shader-generator toolchain. This confirms the shortened path fixed the previous nested CMake compiler-ABI/PDB path failure.
- Latest observed progress: `:llama:buildCMakeRelease[arm64-v8a]` at 426/1007 Ninja steps, compiling llama.cpp/KleidiAI ARM64 sources. No new compiler error had appeared in the latest log check. Build is still running; no APK has yet been produced or verified.
- Current build logs: `D:\\Github\\Root Ai\\gradle-stdout.log` and `D:\\Github\\Root Ai\\gradle-stderr.log`. Current temporary drive alias: `R:` maps to `D:\\Github\\Root Ai`.
- Next: continue monitoring the same Gradle process, resolve any actual compile errors one at a time, finish APK packaging, verify APK package/signature/ABI contents, then request separate permission before installing on S24. Do not download, clean, delete or install without the applicable user authorization.

- Follow-up monitoring after the shortened-path retry: native ARM64 build advanced to 438/1007 Ninja steps. The latest observed commands were compiling the ARMv8.2 CPU backend; no compiler error or failed task had appeared in the latest log tail. Gradle remains active and APK packaging has not yet been reached.


### 2026-11-21 — Short-path offline build failure diagnosis

- Checked the latest Gradle run: it terminated with `BUILD FAILED` after 14m 29s; there are no active Desktop Commander terminal sessions for that build.
- Native ARM64 Ninja reached approximately 523/1007 steps. The immediate failure is in the nested Windows host build for `vulkan-shaders-gen`, not in Android Clang compilation: MSVC reports `fatal error C1083: Cannot open include file: 'float.h': No such file or directory` while compiling `vulkan-shaders-gen.cpp`.
- Confirmed `vcvars64.bat` sets `INCLUDE` to the MSVC 14.44.35207 include directory and the directory exists, but `VC\Tools\MSVC\14.44.35207\include\float.h` is absent. Therefore this is an incomplete/missing MSVC standard-header installation or component issue. No downloads or Visual Studio modifications were attempted.
- Verified the expected debug APK path does not exist. No APK was built, verified, installed or launched.
- Next: inspect the installed Visual Studio C++ toolchain/header components and available local copies/caches without downloading or modifying the installation. Ask the user before any download or installation action. Once headers are available, resume the offline build; do not reinstall the app until the APK is verified and installation is authorized.

## 2026-11-21 — GitHub build preparation and workspace cleanup

- Preserved the Android application source, Gradle wrapper/configuration, UI source, and the complete vendored `Engine/llama.cpp` source tree.
- Moved local-only Gradle/Android caches and daemon/temp data from the repository root to `D:\Root Ai Project Dependence\LocalBuildCaches\`.
- Moved offline build init scripts to `D:\Root Ai Project Dependence\LocalBuildCaches\BuildScripts\`.
- Moved local diagnostic logs and process snapshots to `D:\Root Ai Project Dependence\BuildLogs\`.
- Moved Android Gradle/CMake generated build directories to `D:\Root Ai Project Dependence\AndroidBuildArtifacts\`. This includes the previous native CMake build trees; they can be regenerated by Gradle.
- Moved session backups to `D:\Root Ai Project Dependence\ProjectBackups\AndroidProject-session-backups\`; nothing was deleted.
- Archived the previous `vendor-llama-cpp.yml` workflow at `D:\Root Ai Project Dependence\GitHubWorkflowArchive\`. It performed a destructive upstream rsync into the vendored source and is not needed for normal APK builds.
- Added repository-root `.gitignore` rules for Gradle/CMake outputs, local SDK paths, APKs, and logs.
- Added `.github/workflows/android-build.yml`: GitHub Actions installs JDK 17, Android API 36, Build Tools 36.0.0, NDK 27.2.12479018, and CMake 4.1.2, then builds `:app:assembleDebug` and uploads the APK artifact.
- Local SDK configuration in the ignored Android `local.properties` remains unchanged. No SDK/NDK/CMake packages were downloaded or moved.
- The Windows build had not produced a verified APK before this cleanup. The GitHub Actions workflow has been authored but has not yet been run; successful cloud compilation and APK output remain unverified.
- For a future local offline build, point `GRADLE_USER_HOME` at `D:\Root Ai Project Dependence\LocalBuildCaches\.gradle-user-home` and use the moved init script if needed. Build caches may be regenerated if missing.


### 2026-11-21 — Vulkan-Hpp dependency for Android native builds
- Diagnosed the GitHub Actions native build failure: `ggml-vulkan-types.h` includes `<vulkan/vulkan.hpp>`, which is not shipped by Android NDK 27.2.12479018. The NDK does provide the Vulkan loader stub, C headers, SPIR-V headers and `glslc`, but not Vulkan-Hpp.
- Added KhronosGroup/Vulkan-Headers as a CMake FetchContent dependency, pinned to commit `d277a0a3cda9c682708c93279f0c72cd6b0ae3f3` for reproducible builds. Vulkan-Hpp and its matching Vulkan C headers are taken from that checkout; the Android NDK remains the source of the ABI-specific `libvulkan.so` stub, `glslc`, and SPIR-V headers.
- Disabled upstream Vulkan-Headers tests, install rules and C++ module generation for this embedded dependency.
- Kept `GGML_VULKAN=ON`; no CPU-only fallback or removal of Vulkan functionality was introduced.
- Validation so far: inspected the failed Actions compiler command and confirmed the missing header; verified the pinned upstream commit exists and the upstream CMake project exposes headers under `include`. A fresh Android build is required to validate CMake integration and compilation.
- Not performed: local PC dependency download, local build, APK install, or physical-device Vulkan test.
- Modified files: `Engine/llama.cpp/examples/llama.android/lib/src/main/cpp/CMakeLists.txt`; this guide.
- Next: run the GitHub Actions Android build; inspect any subsequent compiler/linker errors; after a successful APK, verify artifact upload before sharing a download link.
