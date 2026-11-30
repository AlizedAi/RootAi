# Root AI Agent — Architecture & Implementation Plan

**Status:** Planning document — not implemented yet  
**Target repository:** `AlizedAi/RootAi`  
**Android project:** `GPT work/app`  
**Document location:** `GPT work/app/src/main/assets/Agent.md`

## 1. Product vision

Root AI Agent is intended to turn Root AI into a cross-device assistant and control hub. It is not merely a chat interface with a few extra commands. The user should be able to describe a task naturally, while one central Agent decides where the task must run, selects the required tools, plans the steps, requests approval for sensitive actions, executes the task, and reports the result.

The Agent has three execution directions:

1. **Local Agent — act on this Android phone.**
2. **Remote Access — let another device send tasks to this phone.**
3. **Remote Device — use this phone to send tasks to and control another device, initially a Windows PC.**

All three directions must share one Agent Core, task model, permissions model, tool registry, and activity history. They must not become three unrelated agents with separate logic and memories.

## 2. Three execution directions

### 2.1 Local Agent: actions on the current Android device

Example request: “Find the official Root AI download, download it, and help me install it.”

Potential capabilities:
- Web search and browser navigation.
- Download files and show progress.
- Inspect file metadata and, where possible, verify source and checksum/signature.
- Manage files in user-approved locations.
- Launch installed applications through Android intents.
- Interact with supported app interfaces through Android Accessibility, only after the user explicitly enables the service.
- Use Android system APIs for notifications, sharing, and other permitted device functions.
- Report each step, failure, and required user action.

Important Android constraints:
- Android installation of APKs must respect the OS package installer and the user's “install unknown apps” permission. The Agent must not silently bypass the confirmation UI.
- Accessibility Service must be opt-in, clearly explained, scoped to the task, and stoppable by the user. It must not be used to collect credentials or secretly monitor other apps.
- Screen capture must use the Android MediaProjection consent flow. Do not assume silent screen capture.
- Background execution, battery optimization, foreground-service requirements, and Android version restrictions must be handled explicitly.
- Some applications, including social networks, may restrict automation or change their UI. Do not promise universal or unrestricted Instagram control; use official APIs where available and user-authorized UI interaction otherwise.

### 2.2 Remote Access: another device controls this Android phone

Example request from a computer: “On my S24, open the browser, visit this site, download this app, and prepare it for installation.”

Expected flow:
1. User pairs the remote device with Root AI on the phone.
2. Phone displays the identity of the requesting device and the requested permissions.
3. Remote device submits a task to the phone's Agent Core.
4. The phone validates the session, authorization, and task permissions.
5. The task runs locally on Android.
6. Progress, approval requests, and results are returned to the remote client.

The remote computer is a command console; the S24 remains the execution device. The remote client must never gain unrestricted access just because it is paired.

### 2.3 Remote Device: this Android phone controls another device

Initial target: Windows 10/11 PC.

Example request: “Open Lunacy on my PC, inspect the project errors, explain them, and fix the ones I approve.”

This requires a separate **Root AI Desktop Agent** installed on Windows:
- Securely pair Windows with the Android app.
- Receive authorized tasks from the phone.
- Launch applications and interact with supported windows.
- Read permitted files, logs, and UI Automation accessibility trees.
- Capture screen images only with clear user consent and visible status.
- Run approved commands in a restricted execution environment.
- Propose file edits and show diffs before applying changes.
- Return task status, logs, and results to the phone.

Windows UI Automation is the preferred starting point for inspecting and interacting with desktop application controls. Screen-based automation can be added for interfaces that expose no useful accessibility tree. Command execution must use an allowlist/sandbox and explicit approval for high-impact actions.

## 3. Shared architecture

### 3.1 Agent Core
Responsibilities:
- Receive natural-language requests.
- Convert requests into structured tasks and subtasks.
- Maintain task state, context, and user-approved memory.
- Select a target: current Android phone, paired device controlling this phone, or paired remote computer.
- Select tools through a registry with declared schemas and permission requirements.
- Track progress, retries, cancellation, timeouts, and errors.
- Summarize completed work and distinguish verified results from assumptions.

The Agent Core must be model-independent. Different local or remote models should be replaceable without rewriting the tools or device-connection layer.

### 3.2 Task Router
The Task Router determines:
- What the user wants done.
- Which device should execute the task.
- Which tools are needed.
- Whether the task needs a plan or can run as one action.
- Which steps require confirmation.
- What to do if a device disconnects or a tool fails.

### 3.3 Tool registry
Build tools as independent modules with explicit input/output schemas, capability declarations, permission checks, and audit events. Initial candidates:
- `WebTool`
- `DownloadTool`
- `FileTool`
- `AndroidAppLaunchTool`
- `AndroidAccessibilityTool`
- `AndroidScreenCaptureTool`
- `DevicePairingTool`
- `RemoteTaskTool`
- `WindowsUIAutomationTool`
- `WindowsFileTool`
- `WindowsCommandTool` (restricted and approval-gated)

A tool must not be available to a model merely because its name appears in a prompt. The application must validate every call, argument, target, permission, and result.

### 3.4 Device communication
Use a secure pairing flow, preferably QR-code based, with device identity and revocable credentials. WebRTC DataChannel can be evaluated for peer-to-peer data transport; a signaling mechanism is still needed for discovery and connection setup. A relay fallback may be required when direct connections fail.

Requirements:
- End-to-end encrypted transport.
- Strong device authentication and session expiry.
- Explicit pairing and revocation.
- Least-privilege scopes per device and per tool.
- Replay protection, request IDs, and signed/validated task envelopes.
- No open unauthenticated control port.
- LAN-first mode where practical, with optional remote connectivity.
- Visible connection state and an emergency disconnect control.

### 3.5 Permissions and safety
Require explicit confirmation for sensitive or irreversible actions, including:
- Installing packages or granting Android permissions.
- Sending messages, publishing content, or interacting with accounts.
- Deleting or overwriting files.
- Running shell/PowerShell commands or scripts.
- Changing system settings, security settings, or network configuration.
- Making purchases or financial transactions.

Use previews, diffs, destination paths, and clear action summaries before approval. Provide cancellation and an audit log. Never store passwords or session cookies in Agent memory or logs.

## 4. Proposed user interface

The Agent screen should expose three clearly separated entry cards:

1. **Local Agent** — “Run tasks on this phone”
   - Capabilities: Web, Downloads, Apps, Files, Device.
   - Show local permissions and currently active operations.

2. **Remote Access** — “Let another device control this phone”
   - Pairing QR code, paired devices, incoming requests, session permissions, connection status, revoke/disconnect controls.

3. **Remote Device** — “Control another device from this phone”
   - Paired computers, Windows Agent status, available capabilities, active desktop tasks, pairing and disconnect controls.

All three should open into a shared task/activity view with task plan, current step, target device, requested permissions, approval prompts, logs, cancel/retry, and final result.

## 5. Implementation roadmap

### Phase 1 — Agent Core foundation
- Define task, step, tool, device, permission, and result data models.
- Add a model-independent tool registry.
- Implement task planning, routing, progress events, cancellation, and logs.
- Add a confirmation/approval broker.
- Keep the existing chat UI and model runtime stable.

### Phase 2 — Local Android Agent
- Implement browser/web access and downloads.
- Implement user-approved file access.
- Add app launching through Android intents.
- Add optional Accessibility integration with onboarding and clear opt-in.
- Add MediaProjection only when screen capture is required and consented to.
- Test on the S24 and at least one lower-memory Android device.

### Phase 3 — Remote Access to Android
- Implement secure QR pairing and device identity.
- Add an authenticated task channel and remote task API.
- Show incoming requests and require the phone owner's approval according to configured scopes.
- Return progress and results to the remote client.
- Test on LAN first, then evaluate internet relay connectivity.

### Phase 4 — Windows Desktop Agent
- Build a separate Windows companion application/service.
- Implement pairing, secure task transport, status reporting, and revocation.
- Start with read-only file/log inspection and Windows UI Automation.
- Add application launch and approved file edits.
- Add restricted command execution only after the sandbox and approval model are ready.

### Phase 5 — Remote Device control from Android
- Connect the Android app to the paired Windows Agent.
- Route tasks to the selected PC.
- Show plans, approvals, progress, logs, and results on the phone.
- Test Lunacy inspection as an end-to-end example.

### Phase 6 — Integration and hardening
- Test all three directions and switching between devices.
- Test offline devices, reconnects, expired sessions, partial failures, cancellation, and duplicate requests.
- Review permissions, privacy, logs, battery use, memory use, and network security.
- Document supported OS versions and unsupported actions.

## 6. Approximate Android RAM impact

These are **planning estimates, not measured benchmark results**. They estimate additional memory attributable to Agent components, excluding the existing Root AI app baseline and excluding the loaded language model. Actual use depends on implementation, Android version, browser content, screen resolution, number of active sessions, and model runtime.

| Android Agent component | Approximate additional RAM while active |
|---|---:|
| Agent Core, task planner, tool registry | 15–35 MB |
| Android task/foreground service and state | 10–25 MB |
| Accessibility integration when enabled | 5–20 MB |
| Secure remote connection and task channel | 5–20 MB |
| Temporary task data, logs, and image buffers | 5–30 MB |
| Browser automation / additional WebView workload | 40–120 MB |
| Screen capture and image processing during use | 20–80 MB |

Estimated practical totals:
- **Idle / waiting, without an active browser task:** about 25–60 MB additional RAM.
- **Typical active task (web or file operation):** about 60–140 MB additional RAM.
- **Heavy task (browser + remote session + screen capture):** about 150–300 MB additional RAM, with short peaks possible above this.

These categories can overlap and should not simply be summed as a guaranteed total. Reuse the app's existing WebView where possible; avoid embedding a second browser engine. Use streaming, bounded queues, image downscaling, and release screen buffers promptly. Keep the Windows Agent off the phone: it runs on the PC and therefore does not consume Android RAM.

The local language model's memory is separate and can be much larger. Model weights, context/KV cache, native inference buffers, and GPU memory must be measured independently for each model and context size. Agent estimates must never be presented as including model memory.

## 7. Approximate application storage / download-size impact

These are rough estimates for a first practical implementation, not measured APK sizes:

| Deliverable | Estimated additional installed/download size |
|---|---:|
| Agent Core, task routing, permissions, logs | 1–3 MB |
| Android local tools and integrations | 2–6 MB |
| Pairing and encrypted device communication | 1–4 MB |
| UI resources and task/activity screens | 0.5–2 MB |
| Optional OCR / computer-vision support, if bundled | 5–20+ MB |

Expected Android app increase:
- **Lean implementation using Android's built-in APIs and existing WebView:** approximately 5–12 MB.
- **More complete implementation with extra automation/OCR libraries:** approximately 12–30 MB.

The separate Windows Desktop Agent is not part of the Android APK. A preliminary Windows installer could be around 20–60 MB depending on its runtime and bundled dependencies; this must be measured after choosing the implementation stack.

Do not bundle language models, browser engines, or large OCR models into the Android APK by default. Models should remain separately downloadable and selectable. The actual APK delta must be measured by comparing release builds before and after each phase.

## 8. Performance and compatibility principles

- Android-first; Windows companion second.
- Model-independent Agent Core.
- Modular tools and optional capabilities.
- Do not require all permissions at installation; request them just in time.
- Use Android system APIs rather than bundling replacements when possible.
- Keep background work bounded and battery-aware.
- Support cancellation and graceful recovery.
- Test memory and storage on both flagship and lower-memory devices.
- Keep the existing Root AI interface and current model functionality intact while adding Agent features incrementally.

## 9. Definition of done

The Agent project is not complete merely because the three cards appear in the UI. Completion requires:
- Local task can be planned, authorized, executed, cancelled, and reported on Android.
- A paired remote device can securely request an action on the phone.
- The phone can securely request an action from a paired Windows Agent.
- Sensitive operations require appropriate user approval.
- Logs clearly distinguish requested, approved, executed, failed, and verified actions.
- RAM, APK size, battery use, and connection reliability are measured on real devices.
- Security and permission behavior are tested, documented, and revocable.

## 10. Technical references to evaluate during implementation

- Android AccessibilityService: https://developer.android.com/reference/android/accessibilityservice/AccessibilityService
- Android MediaProjection: https://developer.android.com/guide/topics/large-screens/media-projection
- Android foreground services: https://developer.android.com/develop/background-work/services/foreground-services
- WebRTC DataChannels: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels
- Windows UI Automation: https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/
- Windows UI Automation overview: https://learn.microsoft.com/en-us/windows/win32/winauto/entry-uiauto-win32

---

**Important project note:** This file is a design and planning specification only. No Agent functionality is claimed to have been implemented or tested by adding this document.
