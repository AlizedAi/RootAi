# Root AI — GPT work continuation guide

## Workspace boundaries
- Workspace: `D:\Github\Root Ai\GPT work`
- Editable WebView UI: `app\src\main\assets\index.html`
- Original supplied artboard exports copied to: `app\src\main\assets\artboards\`
- Android host and JavaScript bridge: `app\src\main\java\com\rootai\mobile\MainActivity.kt`
- Copied Android llama binding module: `llama-android-lib\`
- Shared llama.cpp source: `D:\Github\Root Ai\Engine\llama.cpp`
- Existing Android app and original Lunacy source are not edited by this workspace.

## Mandatory working rules
1. Keep all further implementation inside this GPT work folder unless the user explicitly asks otherwise.
2. Preserve the seven original artboards and global navigation. Add controls only inside the large content panel of each existing page.
3. Never download dependencies, build, install, push, delete or change the original project without explicit user authorization.
4. Never describe a placeholder as operational.
5. Read this guide and inspect current files before continuing; update the session log after each coherent work slice.

## Architecture
- Single Android Activity hosts a WebView loading `file:///android_asset/index.html`.
- Web UI uses the seven copied artboard PNGs as the exact screen backgrounds. The added controls are HTML/CSS elements layered inside each page's large panel.
- JavaScript bridge name: `window.RootAI`.
- Native model files are imported through Android's document picker and copied into app-private `files/models`.
- llama.cpp binding is the copied `:llama` module; its CMake points to the shared repository source at `../Engine/llama.cpp`.
- The project is configured for ARM64 and Android API 28+ so it can install on the user's Galaxy Note 8 (Android 9/API 28) as well as the S24 Ultra.

## Current implementation status

### Connected in source (not yet build/runtime verified)
- Seven-page navigation, internal panel scrolling and responsive artboard scaling.
- Model GGUF import with magic-header validation, model list, load/unload/delete, per-model sampler/context/thread/system-prompt settings and visible loading status.
- Local llama.cpp text generation with token events to the WebView. New chat resets native KV/chat/sampler state without unloading the model.
- Server profile add/edit/select/delete, connection test, and OpenAI-compatible remote chat request.
- Settings persistence, local chat session history, clipboard, logs and device RAM/CPU/backend snapshot.
- API key generation and storage (not a working local REST endpoint).

### Designed placeholders (intentionally not connected)
- MCP client/transport and actual MCP execution.
- Tools registry, external tool execution and approval workflow.
- Agent planner/runtime and automatic resource governor.
- Media attachment pipeline and multimodal capability probing in the app UI.
- Full localization.
- GPU/Vulkan inference; this workspace uses an offline-safe CPU CMake configuration.

## Known constraints
- `minSdk = 28`; this preserves the user's previously stated Galaxy Note 8 (Android 9/API 28) compatibility requirement. The S24 Ultra is also within the supported range. Runtime compatibility remains unverified until build and device testing.
- Remote chat currently sends a non-streaming OpenAI-compatible request with only the current user turn. Local llama.cpp generation streams tokens and retains context only in the currently loaded engine session.
- Chat sessions are stored in WebView local storage. Reopening an older session restores its visible transcript but does not replay archived turns into llama.cpp context.
- API Key is generated and stored in ordinary app preferences, but this build does not expose a local REST API endpoint.
- MCP and Tools switches persist their selected state only; no transport or tool registry is connected.
- Language selection is stored; translations are not implemented. Resource, warning and haptic switches are UI preferences only in this build.
- Model compute mode is CPU only. GPU/Hybrid options are disabled in the UI.

## Validation and authorization
- The UI JavaScript passed `node --check`.
- Android manifest parsed as XML.
- The CMake source path resolves to the shared llama.cpp tree.
- The workspace CMake file has no FetchContent/ExternalProject/Git repository declaration and explicitly disables Vulkan to avoid an implicit dependency download.
- No Gradle build, CMake configure, APK packaging, APK install, device launch, dependency download, GitHub commit or push has been performed.

## Session log — 2026-11-23
- Created this isolated Android workspace in `D:\Github\Root Ai\GPT work`.
- Copied the Gradle wrapper, version catalog, Android resources, llama Android binding module and seven artboard PNG exports. The original UI source and existing Android project were left unchanged.
- Replaced the copied module CMake file with an offline-safe CPU baseline that references the existing repository llama.cpp source and disables Vulkan/FetchContent.
- Added a new Android WebView host and JavaScript bridge for model import/load/unload/delete, local text generation, remote server profiles/chat, settings, API key generation, clipboard and logs.
- Added the seven-page HTML interface. New controls stay inside each artboard's large panel; the page shell and vertical navigation are retained.
- Added persistent chat sessions and internal scrolling. Added visible model-loading state in the Models list.
- Added GGUF magic-header validation during import.
- Added a native conversation reset JNI path that clears chat/KV/sampler state while retaining the loaded model; new chat and session switching invoke it.
- Added API Key generation/storage, MCP/Tools preference switches and Settings placeholders; each unimplemented runtime is labelled as unavailable.
- Tuned Gradle to a 2 GB heap, two workers and in-process Kotlin compilation for the 8 GB development PC.
- Static checks: UI JavaScript syntax passed; manifest XML passed; all seven required artboards present; local SDK path exists; engine source path resolved; no network-fetch declarations found in the workspace CMake file.
- Not performed: Gradle/Kotlin/C++ build, APK build/install, runtime/device test, dependency download, GitHub commit/push.
- Lowered both app and llama library minSdk to API 28 to preserve the user's known Note 8 (Android 9) requirement; target/compile SDK remain 36.
- Next: after explicit authorization, run a local/offline debug build, fix compiler errors, then test installation and runtime behavior on both the Note 8 and S24 Ultra.


### 2026-11-23 — UI completion pass (isolated workspace)
- Re-inspected the current GPT work project, Android host/bridge, WebView UI, manifest, Gradle module wiring and llama.cpp CMake path before editing.
- Confirmed all seven original artboard PNGs in the workspace are byte-identical to the supplied PNG exports (SHA-256 checked). Copied the seven original SVG exports into `design-reference\\artboards\\` for reference only; they are not packaged into the APK. The source Lunacy folder and the existing Android project were not modified.
- Preserved the seven-page structure, page artwork, global navigation and the single large content panel per page.
- Completed the API page's Tools card below the existing API Key and MCP cards. It now shows the saved preference state and the four planned tool groups with their access scope/status. The UI explicitly states that enabling the preference does not grant permissions or execute tools until the Tool Registry is implemented.
- Fixed the Tools/MCP/API toggle change path so it saves the preference and updates its status in place instead of re-rendering the whole page. This preserves the user's scroll position inside the API/Settings content panel when toggling a control near the bottom.
- Removed duplicated trailing HTML/script markup discovered at the end of the UI file.
- Created a pre-edit backup at `_session_backups\\2026-11-23_ui-completion\\` for the editable UI, Android host, app Gradle file, manifest, README and this guide.
- Validation: extracted inline JavaScript passed `node --check`; exactly one inline script, one body closing tag and one html closing tag remain; Tools card/status hooks found; no full-page render remains in the switch handler; all seven artboard PNG SHA-256 comparisons passed; seven SVG reference files are present.
- Not performed: Gradle/CMake build, APK packaging, installation, device launch/runtime testing, dependency download, GitHub commit or push. No files outside `D:\\Github\\Root Ai\\GPT work` were changed.
- Next: continue auditing each page against its original artboard and the known feature inventory; connect only features already in scope, and keep MCP/Tools/Agent/multimedia/GPU functions visibly marked as unavailable until their runtime implementations are actually complete and tested.

### 2026-11-23 — Existing-code reuse and GGUF metadata
- Audited the wider `D:\\Github\\Root Ai` tree instead of assuming the GPT work folder contained all reusable code.
- Found reusable Agent foundations in the existing Android project: `AgentRuntime.kt`, `AgentPlanners.kt`, and `ResourceGovernor.kt`. Copied these three source files into the isolated GPT work app under the matching package paths. SHA-256 hashes of each source/destination pair matched. They are reusable foundations only; no Agent tool provider, approval UI, or live resource-governor loop is claimed as connected.
- Confirmed the copied llama Android binding already contains a streaming GGUF metadata reader, multimodal projector probe API, image/audio inference interface, and native libmtmd implementation. This avoids rewriting those components. Actual multimedia support remains gated on projector compatibility and runtime verification; video is disabled in the current CMake configuration.
- Reused the existing GGUF metadata reader during model import. Import now parses the GGUF header/metadata before copying the file, stores architecture, quantization, model size label, trained context, block count, embedding size, vocabulary, tensor count and metadata-entry count, and exposes those values in the expanded per-model details panel. Deleting a model also removes its stored metadata record.
- Removed an unnecessary full-page render after the native `settingsSaved` acknowledgement. Settings/API switches now refresh persisted state without jumping the scroll position back to the top of the content panel.
- API page already had the Tools card beneath API Key and MCP; confirmed it is inside the same scrollable content panel, with no new global navigation item.
- Validation after this slice: inline UI JavaScript passed `node --check`; AndroidManifest XML parsed successfully; seven original SVG references are present; seven source PNGs remain byte-identical to the provided exports.
- Not performed: Kotlin/Gradle/CMake compilation, APK build/install, device runtime tests, downloads, GitHub commit/push. The new Kotlin metadata import path therefore still requires compilation and runtime verification.
- Next: continue comparing the Model, Settings, Server, Chat, Dashboard and Logs panels with their source artboards; then connect only existing, verified bridge/runtime features. Preserve the no-build/no-download boundary until explicitly authorized.
- Added compact Agent mode, Mic placeholder and Chat memory controls inside the existing Chat content panel. Agent mode and Chat memory save preferences; Mic reports that speech input is not yet connected. No control was added to the global navigation or outside the page panel.
- Revalidated after the Chat controls: `node --check` passed; the API cards remain in the requested order (API Key, key management, MCP, MCP details, Tools); Agent/Mic/Memory controls are present; switch handling preserves panel scroll; HTML has one script/body/html close sequence.


### 2026-11-23 — Multimodal projector capability probe
- Reused the existing `InferenceEngine.probeMultimodal()` API and native `libmtmd` capability probe; no duplicate parser or native probe was written.
- Added an Android document picker for GGUF projector files and copied the selected projector into app-private `files/projectors`. Importing another projector changes the active selection but keeps earlier imported files intact.
- Added a Settings → Multimedia capability panel showing the active text model, imported projector, compatibility result, vision/audio capability, and the current build's video limitation.
- Added a native bridge action that probes the imported projector against the currently loaded, idle text model. The probe result is persisted with both model and projector names; the UI hides stale results whenever either side changes.
- The native probe releases its temporary libmtmd context after checking compatibility. The UI warns that loading a projector can temporarily consume significant RAM.
- This is capability detection only. Media selection/attachment in Chat and actual calls to `sendUserPromptWithMedia()` are still not connected. Video remains disabled in CMake; documents are not handled by libmtmd.
- Static validation: inline JavaScript passed `node --check`; UI native bridge calls were checked against `@JavascriptInterface` methods with no missing methods; `pickProjector` and `probeMultimodal` are exposed.
- Not performed: Kotlin/Gradle/CMake compilation, APK build/install, device testing, dependency downloads, GitHub commit/push. The new Kotlin bridge still needs compilation and runtime verification.