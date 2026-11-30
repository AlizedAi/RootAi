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


## 11. Model Context Protocol (MCP) integration

### 11.1 Role of MCP in Root AI

Use the **Model Context Protocol (MCP)** as a standard interface for connecting the Agent to tools and external services. MCP complements the Agent architecture; it does not replace the Agent Core, Task Router, permission broker, device pairing, or secure remote transport.

The responsibility split is:

- **Agent Core:** understands the user's goal, plans tasks, chooses targets, applies policy, and decides when approval is required.
- **MCP Client Manager:** connects to configured MCP servers, discovers their capabilities, manages sessions, and issues protocol requests.
- **MCP Servers:** expose specific tools, resources, and (where useful) prompts through the MCP protocol.
- **Permission / Approval Broker:** independently validates every requested operation and enforces user consent. A tool description or server response is never itself an authorization.

MCP uses JSON-RPC messages and defines the Host, Client, and Server roles. In Root AI, the Android application is the MCP Host; its MCP Client Manager creates client connections to individual servers. Each server exposes only the capabilities it is designed and authorized to provide.

MCP does not automatically implement a tool, grant Android or Windows privileges, or make a device remotely reachable. Root AI must implement the actual tools, operating-system integrations, identity, authorization, and connectivity.

### 11.2 How MCP fits the three Agent directions

**A. Local Agent — tools on this Android phone**

- Implement Android capabilities first as native Kotlin modules/adapters (for example, file access, app launching, downloads, and approved accessibility actions).
- Let the Agent Core call these through a common internal tool interface.
- Where MCP interoperability is useful, expose selected capabilities through an embedded/local MCP server or an MCP adapter.
- Avoid spawning a separate operating-system process for every Android tool. Prefer a central manager and in-process native modules to reduce memory, startup overhead, and lifecycle complexity.
- Android permissions and confirmation screens remain controlled by Android and Root AI, not by MCP.

**B. Remote Access — another device requests actions on this phone**

- Root AI may optionally expose an authenticated MCP server endpoint so an approved remote MCP client can discover and call selected phone capabilities.
- This endpoint must be disabled until explicitly configured and paired. It must not be an unauthenticated open control port.
- Device pairing, identity, encryption, session expiry, revocation, network reachability, and Android foreground/background restrictions are separate responsibilities from MCP.
- A remote MCP tool call is still passed through the phone's Agent policy and permission broker. The phone owner remains in control of sensitive actions.

**C. Remote Device — this phone operates another device**

- The Windows companion can run a separate MCP Server exposing a deliberately limited set of desktop tools.
- Root AI on Android connects as an MCP Client to that Windows server after secure device pairing.
- Candidate server tools include approved file inspection, application launch, Windows UI Automation, log retrieval, and restricted command execution.
- Windows commands, file modifications, deletion, and other high-impact operations require local policy checks and approval on the appropriate device.

### 11.3 MCP Client Manager

Add a central **MCP Client Manager** to Root AI with responsibilities to:

- Add, edit, enable, disable, and remove configured MCP servers.
- Store server identity and connection configuration securely.
- Establish and close client sessions and handle reconnects/timeouts.
- Discover available tools, resources, and prompts.
- Present tool names, descriptions, input schemas, and server identity for review.
- Maintain an allowlist of enabled tools per server.
- Validate arguments against the advertised schema and Root AI's own policy.
- Route tool calls through the Agent Core and permission broker.
- Record connection events, discovery results, approvals, failures, and tool-call summaries.
- Support immediate disconnect and credential revocation.

Do not automatically trust a newly discovered server or enable all of its tools. Discovery is informational; activation and permission grants require user action.

### 11.4 MCP transports and remote connectivity

Choose transport according to the deployment:

- **stdio:** suitable when the host can launch and supervise a local MCP server process. This is generally more natural on desktop systems than on Android.
- **Streamable HTTP:** suitable for remote MCP connections, with appropriate authentication, TLS, session handling, and authorization.
- **WebRTC DataChannel:** may be evaluated as an additional peer-to-peer device transport or tunnel after pairing. It is not itself the definition of MCP and does not replace MCP message semantics, authentication policy, or server authorization.

For Android, prefer in-process Kotlin adapters for local capabilities rather than relying on a collection of child processes. If an embedded MCP server is exposed to another device, use a carefully controlled service lifecycle and authenticated encrypted connections. LAN-first connectivity can be used where practical, with an authenticated relay option considered later.

### 11.5 Proposed MCP Manager UI

Add an MCP Manager screen or section under the app's settings/tools area. It should include:

- **Add Server** — configure a local or remote MCP server.
- **Import Configuration** — import a user-provided server configuration after validation and preview.
- **Discover Tools** — request and display the server's available capabilities.
- **Server Status** — show identity, transport, connection state, and last connection result.
- **Enabled Tools** — allow the user to enable or disable individual tools.
- **Permissions** — show the exact access granted to each tool and target device.
- **Connection Logs** — show connection, discovery, authorization, and error events.
- **Disconnect / Remove** — immediately close the session and optionally revoke stored credentials.

The UI must distinguish clearly between discovered tools, enabled tools, and tools currently authorized for a particular action.

### 11.6 Security requirements for MCP

- Treat server metadata, tool descriptions, resource contents, prompts, and tool outputs as untrusted input.
- Authenticate server identity and protect remote connections with encryption.
- Do not connect to or trust unknown servers automatically.
- Apply least privilege per server, tool, device, and session.
- Validate tool arguments and target paths independently of model-generated content.
- Require explicit approval for destructive, externally visible, financial, account-related, installation, or command-execution actions.
- Show the user which server and tool will perform an action and on which device.
- Keep secrets and credentials out of model context, ordinary logs, and exported diagnostics.
- Support session expiry, immediate disconnect, and credential revocation.
- Prevent a server from expanding its own permissions or silently enabling additional tools.
- Log enough information for audit and troubleshooting while minimizing sensitive data retention.

### 11.7 MCP implementation roadmap

1. Define a Root AI internal tool interface and permission contract that is independent of MCP.
2. Build the MCP Client Manager, server configuration model, connection lifecycle, and discovery UI.
3. Connect one carefully selected test MCP server and validate tool discovery, schema validation, errors, and approvals.
4. Implement native Android tool adapters and decide which capabilities, if any, should be exposed through an embedded MCP server.
5. Add an authenticated embedded server for the Remote Access direction only after pairing, transport security, and lifecycle controls are ready.
6. Implement a Windows MCP Server for the Desktop Agent with a small, read-only initial tool set.
7. Connect Android Root AI to the paired Windows server and add approved write/automation tools incrementally.
8. Test malicious or malformed tool metadata, invalid arguments, server disconnects, expired credentials, duplicate requests, and denied approvals.

### 11.8 Model compatibility and resource use

MCP is intended to keep tool connectivity separate from the language model. Different supported models (for example, Qwen or Gemma variants) should use the same Agent Core and tool interfaces, subject to their ability to produce valid tool requests and the application's orchestration layer.

Keep one central MCP Client Manager and avoid unnecessary background processes on Android. Measure the actual memory, CPU, battery, and storage impact after implementation; do not assume MCP has zero overhead. MCP server processes running on a paired Windows computer consume that computer's resources, not Android RAM. Language-model weights, KV cache, and inference buffers remain separate from MCP and Agent memory estimates.

### 11.9 MCP definition of done

MCP integration is complete only when:

- Root AI can securely configure and connect to a supported MCP server.
- Server identity and discovered capabilities are visible to the user.
- Tools remain disabled until explicitly enabled and permissioned.
- Every tool call is validated and routed through Root AI policy.
- Sensitive operations receive the correct approval prompt.
- Disconnect and credential revocation work reliably.
- The Android and Windows use cases are tested independently.
- Failures, invalid schemas, malformed responses, timeouts, and reconnects are handled safely.
- Documentation clearly distinguishes MCP protocol responsibilities from Agent planning, device pairing, operating-system permissions, and remote transport.

### 11.10 MCP technical references

- MCP architecture overview: https://modelcontextprotocol.io/docs/learn/architecture
- MCP specification: https://modelcontextprotocol.io/specification
- MCP tools concept: https://modelcontextprotocol.io/docs/concepts/tools
- MCP authorization: https://modelcontextprotocol.io/specification/draft/basic/authorization
- MCP security best practices: https://modelcontextprotocol.io/specification/draft/basic/security_best_practices

---

**MCP project note:** This section defines the intended architecture and implementation plan. It does not claim that an MCP Client, MCP Server, MCP Manager UI, or any MCP-connected tool has already been implemented or tested.


## 12. Final architecture decisions and implementation handoff

This section is the **authoritative clarification** of the intended architecture. If an earlier paragraph in this document sounds as though MCP creates additional Agent directions or requires a separate Windows MCP application, follow the decisions in this section.

### 12.1 There are exactly three Agent execution directions

Root AI has only these three user-facing Agent directions:

1. **Local Agent:** Root AI performs tasks on the Android phone where it is installed.
2. **Remote Access:** another authorized device sends tasks to Root AI, and the Android phone performs those tasks locally.
3. **Remote Device:** Root AI on Android sends tasks to an authorized remote device, initially a Windows PC, and that device performs them.

MCP does **not** add three more directions. There are not six Agent paths. MCP is a shared tool-connection protocol/layer that can be used by one or more of the three directions where it is useful.

### 12.2 MCP is a shared integration layer, not a second Agent

Keep the Agent Core, task router, shared task model, policy engine, permission/approval broker, and activity history common to all three directions.

The Agent Core decides what the user wants, where the work should happen, and which capabilities are appropriate. It may invoke native internal tools directly or invoke tools exposed by an MCP server through the MCP Client Manager. Every invocation, including MCP calls, must pass Root AI validation and permission policy.

MCP is optional for a particular tool. Do not wrap every internal function in MCP merely for uniformity. Use native interfaces when they are simpler, safer, and more efficient; use MCP where standardized discovery and interoperability with an MCP client/server are valuable.

### 12.3 Windows implementation decision: one Windows Agent application with an embedded MCP Server

Build **one Root AI Windows Agent / companion application**. It must contain the actual Windows-side capability implementations and an embedded MCP Server interface.

This means:
- The Windows Agent is the installed/running computer-side software that actually interacts with Windows.
- Its native modules perform the real work: Windows UI Automation, application launching, approved file access, log inspection, and restricted command execution.
- Its embedded MCP Server exposes selected, permission-checked capabilities to Root AI using MCP.
- Root AI on Android connects to that server as an MCP Client after the Windows device has been securely paired.
- Do **not** create a second, separately installed MCP-only application for the Windows Agent in the initial design.
- Do **not** assume MCP alone can control Windows. Without a running server implementation and underlying Windows tools, MCP is only a protocol and cannot perform the actions.

The Windows Agent may run as a desktop application initially. A Windows service or background component can be considered later if required, with clear installation, lifecycle, security, and user-visibility design.

### 12.4 Android implementation decision

- Implement local Android capabilities as native Kotlin modules/adapters called by the shared Agent tool interface.
- Root AI may use its MCP Client Manager to connect to external MCP servers.
- An embedded MCP Server on Android is optional and is only needed when the Remote Access design specifically requires other MCP clients to discover and call phone capabilities through MCP.
- Do not create a separate Android MCP app or a separate Agent for each direction.
- Keep Android permissions, consent prompts, and sensitive-action approvals under Root AI and Android OS control.

### 12.5 How the three directions use the shared architecture

| Agent direction | Where the task executes | How tools are provided |
|---|---|---|
| Local Agent | Current Android phone | Native Kotlin tools first; MCP connections when useful |
| Remote Access | Current Android phone, at the request of a paired device | Authenticated remote task interface; optionally an embedded Android MCP Server |
| Remote Device | Paired remote computer, initially Windows | Windows Agent's native tools exposed through its embedded MCP Server |

Device pairing and secure connectivity are still required for remote operation. MCP does not replace pairing, device identity, encryption, authorization, or network transport.

### 12.6 Implementation order when the user says “implement the Agent”

Treat the following as the default execution checklist. Do not ask the user to remember or restate this architecture.

1. Inspect the current Root AI repository, existing Android code, UI assets, and build setup before editing. Preserve the user's supplied UI and existing working model/chat functionality.
2. Map the existing project structure and identify the correct integration points. Do not invent a replacement UI or create duplicate project structures.
3. Define shared Agent task, step, tool, device, permission, approval, and result models.
4. Implement the model-independent Agent Core, Task Router, Tool Registry, permission/approval broker, task lifecycle, cancellation, and audit events.
5. Implement Local Agent capabilities on Android using native Kotlin modules and Android's supported APIs, requesting permissions only when needed.
6. Implement secure device pairing and the Remote Access task channel so an authorized external device can request approved actions on the phone.
7. Build one Windows companion application containing both the actual Windows tool implementations and its embedded MCP Server. Do not split this into two separately installed programs unless a later technical requirement justifies it.
8. Add the Android MCP Client Manager and connect Root AI to the paired Windows Agent's embedded MCP Server. Add external MCP server support as a controlled, optional capability.
9. Add an embedded Android MCP Server only if required for the chosen Remote Access interoperability design; do not make it a prerequisite for local Android tools.
10. Integrate the three directions into the existing Agent UI and provide clear target-device, connection, permission, approval, progress, and result states.
11. Test each direction separately, then test cross-device workflows, security boundaries, failure/reconnect behavior, cancellation, and resource usage.
12. Report precisely what was implemented, what built successfully, what was tested on an actual device/computer, and what remains incomplete. Never describe a planned feature as implemented or claim physical-device testing that was not performed.

### 12.7 Non-negotiable design rules

- Exactly three Agent execution directions; MCP is not another direction.
- One shared Agent Core and one shared permission/approval policy.
- One Windows Agent application with an embedded MCP Server in the initial Windows design.
- Native Android tools first; embedded Android MCP Server only when needed for remote MCP interoperability.
- No separate MCP-only Windows companion application in the initial design.
- No unauthenticated remote control endpoints.
- No silent or unapproved sensitive actions.
- Preserve the user's existing UI and working app features; integrate incrementally.
- Keep this document as the implementation handoff and update it when architectural decisions are explicitly changed.

**Handoff note:** When the user later asks to implement the Agent, use this document as the source of truth and proceed from repository inspection and the implementation order above. The user should not need to memorize or re-explain the architecture.
