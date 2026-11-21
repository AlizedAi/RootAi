package com.rootai.mobile

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.app.ActivityManager
import android.os.PowerManager
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.provider.OpenableColumns
import android.content.pm.PackageManager
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.ConsoleMessage
import android.util.Log
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import com.arm.aichat.ModelInferenceConfig
import com.arm.aichat.gguf.GgufMetadataReader
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import com.rootai.mobile.runtime.ResourceGovernor
import com.rootai.mobile.runtime.ResourceMode
import com.rootai.mobile.runtime.ResourceSample
import com.rootai.mobile.agent.AgentExecutionMode
import com.rootai.mobile.agent.AgentPlanner
import com.rootai.mobile.agent.AgentToolProvider
import com.rootai.mobile.agent.LocalAgentTextGenerator
import com.rootai.mobile.agent.LocalLlamaAgentPlanner
import com.rootai.mobile.agent.OpenAiCompatibleAgentPlanner
import com.rootai.mobile.agent.OpenAiCompatibleAgentTransport
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var engine: InferenceEngine
    private lateinit var openModel: ActivityResultLauncher<Array<String>>
    private lateinit var openAttachments: ActivityResultLauncher<Array<String>>
    private var fileChooserCallback: android.webkit.ValueCallback<Array<Uri>>? = null
    private lateinit var speechRecognizer: SpeechRecognizer
    private lateinit var requestAudioPermission: ActivityResultLauncher<String>
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val prefs by lazy { getSharedPreferences("root_ai", Context.MODE_PRIVATE) }
    private var generationJob: Job? = null
    private var startupRestorePending = true
    private var previousCpuTotalTicks = -1L
    private var previousCpuIdleTicks = -1L
    private val remoteHistory = mutableListOf<Pair<String, String>>()
    private val logLock = Any()
    private val loggedDiagnosticFailures = mutableSetOf<String>()
    @Volatile private var logWriteFailureReported = false
    private val logDirectory by lazy { File(filesDir, "logs").apply { if (!exists()) mkdirs() } }
    private val currentLogFile by lazy { File(logDirectory, "root-ai.log") }
    private var logcatProcess: Process? = null
    private var logcatThread: Thread? = null
    private var lastLoggedEngineState = ""
    private var crashHandlerInstalled = false
    private var previousCrashHandler: Thread.UncaughtExceptionHandler? = null
    private var startVoiceAfterPermission = false
    private val resourceGovernor = ResourceGovernor()
    @Volatile private var systemTrimPressure = 0
    @Volatile private var lastResourceModeLogged = ResourceMode.NORMAL

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        installCrashLogging()
        logEvent("MainActivity created", "LIFECYCLE")

        openModel = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            if (uri != null) importModel(uri)
        }
        openAttachments = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            fileChooserCallback?.onReceiveValue(uris.toTypedArray())
            fileChooserCallback = null
        }
        requestAudioPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            publish("microphonePermission", JSONObject().put("granted", granted))
            if (granted) {
                logEvent("Microphone permission granted", "VOICE")
                if (startVoiceAfterPermission) beginVoiceRecognition()
            } else {
                logEvent("Microphone permission denied", "VOICE", "WARN")
                publish("voiceError", JSONObject().put("message", "Microphone permission was denied"))
                if (!shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) {
                    publish("microphonePermission", JSONObject().put("granted", false).put("permanentlyDenied", true))
                    runOnUiThread { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
                }
            }
            startVoiceAfterPermission = false
        }

        startLogcatCapture()
        engine = AiChat.getInferenceEngine(applicationContext)
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = false
            settings.allowFileAccessFromFileURLs = false
            settings.allowUniversalAccessFromFileURLs = false
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                    val level = when (message.messageLevel()) {
                        ConsoleMessage.MessageLevel.ERROR -> "ERROR"
                        ConsoleMessage.MessageLevel.WARNING -> "WARN"
                        ConsoleMessage.MessageLevel.DEBUG -> "DEBUG"
                        else -> "INFO"
                    }
                    logEvent("WebView console: " + message.message() + " (" + message.sourceId() + ":" + message.lineNumber() + ")", "WEBVIEW", level)
                    return true
                }

                override fun onShowFileChooser(
                    webView: WebView,
                    filePathCallback: android.webkit.ValueCallback<Array<Uri>>,
                    fileChooserParams: WebChromeClient.FileChooserParams
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    logEvent("Android attachment picker opened", "FILES")
                    openAttachments.launch(arrayOf("*/*"))
                    return true
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    return !request.url.toString().startsWith("file:///android_asset/")
                }

                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    logEvent("WebView page loaded: " + url, "WEBVIEW")
                    view.evaluateJavascript("window.RootApp&&window.RootApp.init(" + snapshot().toString() + ")", null)
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                    super.onReceivedError(view, request, error)
                    if (request.isForMainFrame) {
                        logEvent("WebView main-frame error " + error.errorCode + ": " + error.description, "WEBVIEW", "ERROR")
                    }
                }

                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    logEvent("WebView renderer process terminated; didCrash=" + detail.didCrash(), "WEBVIEW", "ERROR")
                    return false
                }
            }
            addJavascriptInterface(RootBridge(), "RootAI")
        }

        setContentView(webView)
        startLogcatCapture()
        logEvent("Root AI WebView attached", "LIFECYCLE")
        webView.loadUrl("file:///android_asset/index.html")

        appScope.launch {
            engine.state.collect { state ->
                val stateName = stateLabel(state)
                if (stateName != lastLoggedEngineState) {
                    lastLoggedEngineState = stateName
                    val stateError = (state as? InferenceEngine.State.Error)?.exception
                    logEvent("Engine state changed: " + stateName, "ENGINE", if (stateError != null) "ERROR" else "INFO", stateError)
                }
                publish("engineState", JSONObject()
                    .put("status", stateLabel(state))
                    .put("ready", state == InferenceEngine.State.ModelReady || state == InferenceEngine.State.Generating)
                    .put("busy", state == InferenceEngine.State.LoadingModel || state == InferenceEngine.State.Generating)
                    .put("system", systemMetrics()))

                if (state == InferenceEngine.State.Initialized && startupRestorePending) {
                    startupRestorePending = false
                    restoreSavedModel()
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            publish("microphonePermission", JSONObject().put("granted", checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED))
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        val pressure = when (level) {
            android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL,
            android.content.ComponentCallbacks2.TRIM_MEMORY_MODERATE,
            android.content.ComponentCallbacks2.TRIM_MEMORY_COMPLETE -> 2
            android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW,
            android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_MODERATE,
            android.content.ComponentCallbacks2.TRIM_MEMORY_BACKGROUND -> 1
            else -> 0
        }
        if (pressure > systemTrimPressure) systemTrimPressure = pressure
        if (pressure > 0) logEvent("Android memory trim callback; level=$level pressure=$systemTrimPressure", "RESOURCE", if (pressure >= 2) "ERROR" else "WARN")
    }

    override fun onLowMemory() {
        super.onLowMemory()
        systemTrimPressure = 2
        logEvent("Android reported low memory", "RESOURCE", "ERROR")
    }

    private inner class RootBridge {
        @JavascriptInterface
        fun getSnapshot(): String = snapshot().toString()

        @JavascriptInterface
        fun refreshLogs() {
            appScope.launch {
                val all = readAllLogLines()
                val start = (all.size - 5000).coerceAtLeast(0)
                publish("logsLoaded", JSONObject()
                    .put("logs", JSONArray(all.takeLast(5000)))
                    .put("hasOlder", start > 0))
            }
        }

        @JavascriptInterface
        fun loadOlderLogs(beforeLine: String) {
            appScope.launch {
                try {
                    val all = readAllLogLines()
                    val end = all.indexOfLast { it == beforeLine }
                    if (end < 0) {
                        publish("olderLogsLoaded", JSONObject()
                            .put("logs", JSONArray())
                            .put("hasOlder", false)
                            .put("message", "Log archive changed. Refresh the log list."))
                        return@launch
                    }
                    val start = (end - 5000).coerceAtLeast(0)
                    publish("olderLogsLoaded", JSONObject()
                        .put("logs", JSONArray(all.subList(start, end)))
                        .put("hasOlder", start > 0))
                } catch (error: Exception) {
                    logEvent("Could not load older log entries", "LOGGING", "ERROR", error)
                    publish("olderLogsLoaded", JSONObject()
                        .put("logs", JSONArray())
                        .put("hasOlder", false)
                        .put("message", error.message ?: "Could not load older logs"))
                }
            }
        }

        @JavascriptInterface
        fun copyAllLogs() {
            val allLogs = readAllLogLines()
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Root AI diagnostics", allLogs.joinToString("\n")))
            logEvent("Copied complete log archive (" + allLogs.size + " lines)", "UI")
            publish("toast", JSONObject().put("message", "Complete log archive copied"))
        }

        @JavascriptInterface
        fun writeClientLog(level: String, category: String, message: String) {
            val safeLevel = level.uppercase(java.util.Locale.US).takeIf { it in setOf("DEBUG", "INFO", "WARN", "ERROR", "FATAL") } ?: "INFO"
            val safeCategory = category.replace(Regex("[^A-Za-z0-9_./-]"), "_").take(40).ifBlank { "WEB" }
            logEvent(message.take(8000), safeCategory, safeLevel)
        }

        @JavascriptInterface
        fun pickModel() {
            runOnUiThread { openModel.launch(arrayOf("application/octet-stream", "*/*")) }
        }

        @JavascriptInterface
        fun loadModel(name: String) {
            val folder = modelFolder().canonicalFile
            val file = File(folder, name).canonicalFile
            if (file.parentFile != folder || !file.isFile || !file.name.endsWith(".gguf", true)) {
                publish("nativeError", JSONObject().put("message", "Invalid model file"))
                logEvent("Model load rejected: invalid model file")
                return
            }
            if (file.name.contains("mmproj", true)) {
                publish("nativeError", JSONObject().put("message", "This GGUF is a multimodal projector sidecar. Load its matching text model instead."))
                logEvent("Projector sidecar cannot be loaded as the primary text model: " + file.name, "MEDIA", "WARN")
                return
            }

            appScope.launch {
                try {
                    val state = engine.state.first {
                        it == InferenceEngine.State.Initialized ||
                            it == InferenceEngine.State.ModelReady ||
                            it is InferenceEngine.State.Error
                    }
                    if (state is InferenceEngine.State.Error || state == InferenceEngine.State.ModelReady) {
                        engine.cleanUp()
                    }
                    publish("engineState", JSONObject().put("status", "Loading model…").put("busy", true))
                    engine.loadModel(file.absolutePath, modelConfig(file.name))

                    val systemPrompt = combinedSystemPrompt(modelConfig(file.name).systemPrompt)
                    if (systemPrompt.isNotBlank()) engine.setSystemPrompt(systemPrompt)

                    val capabilities = inspectModelCapabilities(file)
                    prefs.edit().putString("activeModel", file.name).putString("modelCapabilities", capabilities.toString()).apply()
                    remoteHistory.clear()
                    logEvent("Model loaded: " + file.name)
                    publish("modelLoaded", JSONObject()
                        .put("name", file.name)
                        .put("size", file.length())
                        .put("modelId", file.nameWithoutExtension)
                        .put("computeMode", modelConfig(file.name).computeMode)
                        .put("capabilities", capabilities)
                        .put("status", "ready"))
                } catch (error: Exception) {
                    prefs.edit().remove("activeModel").remove("modelCapabilities").apply()
                    publish("nativeError", JSONObject().put("message", error.message ?: "Could not load model"))
                    publish("modelUnloaded", JSONObject())
                    publish("engineState", JSONObject().put("status", "Model load failed").put("ready", false).put("busy", false))
                    logEvent("Model load failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
                }
            }
        }

        @JavascriptInterface
        fun unloadModel() {
            appScope.launch {
                try {
                    val state = engine.state.first {
                        it == InferenceEngine.State.ModelReady ||
                            it == InferenceEngine.State.Initialized ||
                            it is InferenceEngine.State.Error
                    }
                    if (state == InferenceEngine.State.ModelReady || state is InferenceEngine.State.Error) {
                        engine.cleanUp()
                    }
                    prefs.edit().remove("activeModel").remove("modelCapabilities").apply()
                    remoteHistory.clear()
                    publish("modelUnloaded", JSONObject())
                    logEvent("Model unloaded")
                } catch (error: Exception) {
                    publish("nativeError", JSONObject().put("message", error.message ?: "Could not unload model"))
                    logEvent("Model unload failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
                }
            }
        }

        @JavascriptInterface
        fun deleteModel(name: String) {
            val folder = modelFolder().canonicalFile
            val file = File(folder, name).canonicalFile
            if (file.parentFile != folder || !file.name.endsWith(".gguf", true)) {
                logEvent("Model delete rejected: invalid file path")
                publish("nativeError", JSONObject().put("message", "Invalid model file"))
                return
            }
            appScope.launch {
                try {
                    val wasActive = prefs.getString("activeModel", "") == file.name
                    if (wasActive) {
                        generationJob?.cancel()
                        val state = engine.state.first {
                            it == InferenceEngine.State.Initialized ||
                                it == InferenceEngine.State.ModelReady ||
                                it is InferenceEngine.State.Error
                        }
                        if (state == InferenceEngine.State.ModelReady || state is InferenceEngine.State.Error) {
                            engine.cleanUp()
                        }
                    }

                    val deleted = !file.exists() || file.delete()
                    if (!deleted) throw IllegalStateException("Could not delete the private model file")
                    val settings = JSONObject(prefs.getString("modelSettings", "{}").orEmpty())
                    settings.remove(file.name)
                    val editor = prefs.edit().putString("modelSettings", settings.toString())
                    if (wasActive) editor.remove("activeModel").remove("modelCapabilities")
                    editor.apply()
                    remoteHistory.clear()
                    if (wasActive) publish("modelUnloaded", JSONObject())
                    publish("modelsChanged", snapshot())
                    logEvent("Model deleted from private storage: " + file.name)
                    publish("toast", JSONObject().put("message", "Model deleted from Root AI storage"))
                } catch (error: Exception) {
                    publish("nativeError", JSONObject().put("message", error.message ?: "Could not delete model"))
                    logEvent("Model delete failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
                }
            }
        }

        @JavascriptInterface
        fun sendMessage(text: String, mode: String) {
            val prompt = text.trim()
            if (prompt.isEmpty()) return
            generationJob?.cancel()
            generationJob = appScope.launch {
                publish("generationStart", JSONObject())
                var generatedTokens = 0
                logEvent("Generation started; mode=" + mode + ", inputChars=" + prompt.length, if (mode == "server") "SERVER" else "INFERENCE")
                try {
                    if (mode == "server") {
                        streamFromServer(prompt)
                    } else {
                        if (engine.state.value != InferenceEngine.State.ModelReady) {
                            throw IllegalStateException("Load a GGUF model before starting a local chat")
                        }
                        val activeName = prefs.getString("activeModel", "").orEmpty()
                        val maxTokens = if (activeName.isBlank()) prefs.getInt("maxTokens", 512).coerceIn(32, 4096) else modelConfig(activeName).maxTokens
                        engine.sendUserPrompt(prompt, maxTokens).collect { token ->
                            generatedTokens += 1
                            publish("token", JSONObject().put("text", token))
                        }
                    }
                    publish("generationFinished", JSONObject())
                    logEvent(if (mode == "server") "Remote generation completed" else "Local generation completed; outputTokens=" + generatedTokens, if (mode == "server") "SERVER" else "INFERENCE")
                } catch (cancelled: CancellationException) {
                    publish("generationStopped", JSONObject())
                    logEvent("Generation stopped")
                    throw cancelled
                } catch (error: Exception) {
                    publish("generationError", JSONObject().put("message", error.message ?: "Generation failed"))
                    logEvent("Generation failed: " + (error.message ?: "unknown error"), "INFERENCE", "ERROR", error)
                }
            }
        }

        @JavascriptInterface
        fun sendMessageWithMedia(text: String, mode: String, attachmentsJson: String) {
            if (prefs.getString("appSettings", "{}").orEmpty().let { JSONObject(it).optBoolean("resourceAutoManage", true) } &&
                systemMetrics().optString("resourceMode") == "critical") {
                publish("generationError", JSONObject().put("message", "Media processing is temporarily paused because the device is under critical resource pressure. Text chat remains available."))
                return
            }
            if (mode != "device") {
                publish("generationError", JSONObject().put("message", "Image/audio attachments are currently supported only by a compatible local model"))
                return
            }
            try {
                val activeName = prefs.getString("activeModel", "").orEmpty()
                if (activeName.isBlank()) throw IllegalStateException("Load a local GGUF model first")
                val capabilities = JSONObject(prefs.getString("modelCapabilities", "{}").orEmpty())
                if (!capabilities.optBoolean("compatible") || !capabilities.optBoolean("chat") ||
                    !capabilities.optBoolean("textGeneration")) {
                    throw IllegalStateException("The active model has no verified chat-capable multimodal projector")
                }
                val projectorName = capabilities.optString("projector")
                val folder = modelFolder().canonicalFile
                val projector = File(folder, projectorName).canonicalFile
                if (projector.parentFile != folder || !projector.isFile || !projector.name.contains("mmproj", true)) {
                    throw IllegalStateException("The verified multimodal projector is missing. Re-import the matching mmproj GGUF.")
                }
                val memoryInfo = ActivityManager.MemoryInfo().also {
                    (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it)
                }
                if (memoryInfo.lowMemory || projector.length() > (memoryInfo.availMem * 0.25).toLong()) {
                    throw IllegalStateException("Not enough free RAM to load the multimodal projector safely. Close other apps or use a smaller projector.")
                }

                val incoming = JSONArray(attachmentsJson)
                if (incoming.length() !in 1..4) throw IllegalArgumentException("Attach between one and four media files")
                val mediaItems = mutableListOf<ByteArray>()
                var totalBytes = 0L
                for (index in 0 until incoming.length()) {
                    val item = incoming.optJSONObject(index) ?: throw IllegalArgumentException("Invalid media attachment")
                    val name = item.optString("name")
                    val extension = name.substringAfterLast('.', "").lowercase(java.util.Locale.US)
                    val kind = when (extension) {
                        "jpg", "jpeg", "png", "bmp", "gif" -> "image"
                        "wav", "mp3", "flac" -> "audio"
                        else -> throw IllegalArgumentException("Unsupported image/audio format: " + name)
                    }
                    if (!capabilities.optBoolean(kind)) {
                        throw IllegalArgumentException("The active model/projector does not support " + kind + " input")
                    }
                    val encoded = item.optString("data")
                    if (encoded.isBlank()) throw IllegalArgumentException("Attachment data is empty: " + name)
                    val bytes = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT)
                    if (bytes.isEmpty() || bytes.size > 10 * 1024 * 1024) {
                        throw IllegalArgumentException("Attachment exceeds the 10 MB limit: " + name)
                    }
                    if (kind == "image") {
                        val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
                        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                        val pixels = bounds.outWidth.toLong() * bounds.outHeight.toLong()
                        if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || pixels > 16L * 1024L * 1024L) {
                            throw IllegalArgumentException("Image dimensions are invalid or exceed 16 megapixels: " + name)
                        }
                    }
                    totalBytes += bytes.size
                    if (totalBytes > 12L * 1024L * 1024L) throw IllegalArgumentException("Combined media attachments exceed 12 MB")
                    mediaItems.add(bytes)
                }

                val prompt = text.trim().ifBlank { "Please analyze the attached image or audio." }
                generationJob?.cancel()
                generationJob = appScope.launch {
                    publish("generationStart", JSONObject())
                    var generatedTokens = 0
                    logEvent("Local multimodal generation started; attachments=" + mediaItems.size + ", bytes=" + totalBytes + ", promptChars=" + prompt.length, "MEDIA")
                    try {
                        val state = engine.state.first {
                            it == InferenceEngine.State.ModelReady || it == InferenceEngine.State.Initialized ||
                                it is InferenceEngine.State.Error
                        }
                        if (state != InferenceEngine.State.ModelReady) throw IllegalStateException("The local model is not ready")
                        val activeConfig = modelConfig(activeName)
                        engine.sendUserPromptWithMedia(prompt, projector.absolutePath, mediaItems, activeConfig.maxTokens).collect { token ->
                            generatedTokens += 1
                            publish("token", JSONObject().put("text", token))
                        }
                        publish("generationFinished", JSONObject())
                        logEvent("Local multimodal generation completed; outputTokens=" + generatedTokens, "MEDIA")
                    } catch (cancelled: CancellationException) {
                        publish("generationStopped", JSONObject())
                        logEvent("Multimodal generation stopped", "MEDIA")
                        throw cancelled
                    } catch (error: Exception) {
                        publish("generationError", JSONObject().put("message", error.message ?: "Multimodal generation failed"))
                        logEvent("Multimodal generation failed: " + (error.message ?: "unknown error"), "MEDIA", "ERROR", error)
                    }
                }
            } catch (error: Exception) {
                logEvent("Multimodal request rejected: " + (error.message ?: "invalid attachment"), "MEDIA", "WARN", error)
                publish("generationError", JSONObject().put("message", error.message ?: "Could not process media attachments"))
            }
        }

        @JavascriptInterface
        fun stopGeneration() {
            logEvent("Generation cancellation requested", "INFERENCE")
            generationJob?.cancel()
        }

        @JavascriptInterface
        fun requestMicAccess() {
            runOnUiThread {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    publish("microphonePermission", JSONObject().put("granted", true))
                } else {
                    startVoiceAfterPermission = false
                    requestAudioPermission.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }

        @JavascriptInterface
        fun startVoiceInput() { runOnUiThread { if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) beginVoiceRecognition() else { startVoiceAfterPermission = true; requestAudioPermission.launch(Manifest.permission.RECORD_AUDIO) } } }

        @JavascriptInterface
        fun stopVoiceInput() { runOnUiThread { if (::speechRecognizer.isInitialized) speechRecognizer.stopListening() } }

        @JavascriptInterface
        fun clearRemoteHistory() {
            remoteHistory.clear()
            logEvent("Remote conversation cleared")
        }

        @JavascriptInterface
        fun resetConversation() {
            generationJob?.cancel()
            remoteHistory.clear()
            val savedName = prefs.getString("activeModel", "").orEmpty()
            if (savedName.isBlank()) {
                publish("newConversation", JSONObject())
                return
            }

            appScope.launch {
                try {
                    val state = engine.state.first {
                        it == InferenceEngine.State.ModelReady ||
                            it == InferenceEngine.State.Initialized ||
                            it is InferenceEngine.State.Error
                    }
                    if (state is InferenceEngine.State.Error || state == InferenceEngine.State.ModelReady) {
                        engine.cleanUp()
                    }
                    val file = File(modelFolder(), savedName)
                    require(file.isFile) { "Saved model file is missing" }
                    engine.loadModel(file.absolutePath, modelConfig(file.name))
                    val systemPrompt = combinedSystemPrompt(modelConfig(file.name).systemPrompt)
                    if (systemPrompt.isNotBlank()) engine.setSystemPrompt(systemPrompt)
                    publish("newConversation", JSONObject())
                    logEvent("New local conversation started")
                } catch (error: Exception) {
                    if (engine.state.value is InferenceEngine.State.Error) {
                        engine.cleanUp()
                        prefs.edit().remove("activeModel").apply()
                        publish("modelUnloaded", JSONObject())
                    }
                    publish("nativeError", JSONObject().put("message", error.message ?: "Could not reset conversation"))
                    logEvent("Conversation reset failed: " + (error.message ?: "unknown error"), "CHAT", "ERROR", error)
                }
            }
        }

        @JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
            }
        }

        @JavascriptInterface
        fun performHapticFeedback() {
            runOnUiThread { webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread { finishAndRemoveTask() }
        }

        @JavascriptInterface
        fun saveSettings(json: String) {
            try {
                val data = JSONObject(json)
                val previousPrompt = combinedSystemPrompt()
                val nextPrompt = data.optString("systemPrompt", "")
                val appSettings = JSONObject((data.optJSONObject("appSettings") ?: JSONObject()).toString())
                val allowedAgentMode = appSettings.optString("agentMode", "hybrid").takeIf { it in setOf("local", "hybrid", "cloud") } ?: "hybrid"
                val incomingAgents = appSettings.optJSONArray("externalAgents") ?: JSONArray()
                val safeAgents = JSONArray()
                for (index in 0 until minOf(incomingAgents.length(), 20)) {
                    val item = incomingAgents.optJSONObject(index) ?: continue
                    val endpoint = item.optString("endpoint", "").trim()
                    if (!endpoint.startsWith("https://", true)) continue
                    safeAgents.put(JSONObject()
                        .put("id", item.optString("id", "agent-$index").take(80))
                        .put("name", item.optString("name", "External Agent").trim().take(48))
                        .put("endpoint", endpoint.take(2048))
                        .put("enabled", false))
                }
                appSettings.put("agentMode", allowedAgentMode)
                    .put("agentEnabled", appSettings.optBoolean("agentEnabled", false))
                    .put("agentRequireApproval", appSettings.optBoolean("agentRequireApproval", true))
                    .put("agentNetworkTools", appSettings.optBoolean("agentNetworkTools", false))
                    .put("agentFileTools", appSettings.optBoolean("agentFileTools", false))
                    .put("externalAgents", safeAgents)
                val nextContext = appSettings.optString("alwaysContext", prefs.getString("alwaysContext", "").orEmpty())
                val editor = prefs.edit()
                    .putString("systemPrompt", nextPrompt)
                    .putString("alwaysContext", nextContext)
                    .putString("appSettings", appSettings.toString())
                    .putInt("maxTokens", data.optInt("maxTokens", 512).coerceIn(32, 4096))
                    .putString("serverUrl", data.optString("serverUrl", "").trim())
                    .putString("serverModel", data.optString("serverModel", ""))
                    .putString("apiKey", data.optString("apiKey", ""))
                editor.apply()
                logEvent("Settings saved")

                val activeName = prefs.getString("activeModel", "").orEmpty()
                if (previousPrompt != combinedSystemPrompt() && activeName.isNotBlank()) {
                    appScope.launch {
                        try {
                            val state = engine.state.first {
                                it == InferenceEngine.State.ModelReady ||
                                    it == InferenceEngine.State.Initialized ||
                                    it is InferenceEngine.State.Error
                            }
                            if (state is InferenceEngine.State.Error || state == InferenceEngine.State.ModelReady) {
                                engine.cleanUp()
                            }
                            val modelFile = File(modelFolder(), activeName)
                            require(modelFile.isFile) { "The active model file is missing" }
                            engine.loadModel(modelFile.absolutePath, modelConfig(activeName))
                            val modelPrompt = combinedSystemPrompt(modelConfig(activeName).systemPrompt)
                            if (modelPrompt.isNotBlank()) engine.setSystemPrompt(modelPrompt)
                            val capabilities = inspectModelCapabilities(modelFile)
                            prefs.edit().putString("modelCapabilities", capabilities.toString()).apply()
                            publish("modelLoaded", JSONObject()
                                .put("name", modelFile.name)
                                .put("size", modelFile.length())
                                .put("capabilities", capabilities)
                                .put("status", "ready"))
                            publish("settingsSaved", JSONObject())
                        } catch (reloadError: Exception) {
                            if (engine.state.value is InferenceEngine.State.Error) {
                                engine.cleanUp()
                                prefs.edit().remove("activeModel").apply()
                                publish("modelUnloaded", JSONObject())
                            }
                            publish("nativeError", JSONObject().put("message", reloadError.message ?: "Could not apply the new system prompt"))
                            logEvent("System prompt update failed: " + (reloadError.message ?: "unknown error"), "INFERENCE", "ERROR", reloadError)
                        }
                    }
                } else {
                    publish("settingsSaved", JSONObject())
                }
            } catch (error: Exception) {
                publish("nativeError", JSONObject().put("message", "Settings could not be saved"))
                logEvent("Settings save failed: " + (error.message ?: "unknown error"), "SETTINGS", "ERROR", error)
            }
        }

        @JavascriptInterface
        fun saveServerProfiles(json: String, activeId: String) {
            try {
                val incoming = JSONArray(json)
                val normalized = JSONArray()
                var selected: JSONObject? = null
                for (index in 0 until incoming.length()) {
                    val item = incoming.optJSONObject(index) ?: continue
                    val id = item.optString("id", "").trim()
                    if (id.isBlank()) continue
                    val profile = JSONObject()
                        .put("id", id)
                        .put("name", item.optString("name", "Server").trim().ifBlank { "Server" }.take(48))
                        .put("url", item.optString("url", "").trim().take(2048))
                        .put("model", item.optString("model", "").trim().take(256))
                        .put("apiKey", item.optString("apiKey", "").take(1024))
                    normalized.put(profile)
                    if (id == activeId) selected = profile
                }
                require(normalized.length() <= 30) { "You can save up to 30 server profiles" }
                val active = selected ?: if (normalized.length() > 0) normalized.optJSONObject(0) else null
                val editor = prefs.edit().putString("serverProfiles", normalized.toString())
                    .putString("activeServerId", active?.optString("id", "").orEmpty())
                if (active != null) {
                    editor.putString("serverUrl", active.optString("url", ""))
                        .putString("serverModel", active.optString("model", ""))
                        .putString("apiKey", active.optString("apiKey", ""))
                } else {
                    editor.putString("serverUrl", "").putString("serverModel", "").putString("apiKey", "")
                }
                editor.apply()
                logEvent("Server profiles saved (" + normalized.length() + ")")
                publish("serverProfilesSaved", snapshot())
            } catch (error: Exception) {
                publish("nativeError", JSONObject().put("message", error.message ?: "Could not save server profiles"))
                logEvent("Server profiles save failed: " + (error.message ?: "unknown error"), "SERVER", "ERROR", error)
            }
        }

        @JavascriptInterface
        fun saveModelSettings(name: String, json: String) {
            try {
                val folder = modelFolder().canonicalFile
                val file = File(folder, name).canonicalFile
                require(file.parentFile == folder && file.isFile && file.name.endsWith(".gguf", true)) {
                    "Invalid model file"
                }
                val input = JSONObject(json)
                val normalized = JSONObject()
                    .put("contextSize", input.optInt("contextSize", 8192).coerceIn(512, 32768))
                    .put("threads", input.optInt("threads", 4).coerceIn(1, 16))
                    .put("temperature", input.optDouble("temperature", 0.3).coerceIn(0.0, 2.0))
                    .put("topK", input.optInt("topK", 40).coerceIn(0, 200))
                    .put("topP", input.optDouble("topP", 0.95).coerceIn(0.01, 1.0))
                    .put("repeatPenalty", input.optDouble("repeatPenalty", 1.05).coerceIn(1.0, 2.0))
                    .put("computeMode", input.optString("computeMode", "cpu").let { if (it in listOf("cpu", "gpu", "hybrid")) it else "cpu" })
                    .put("gpuLayers", input.optInt("gpuLayers", 20).coerceIn(1, 999))
                    .put("seed", input.optInt("seed", -1))
                    .put("maxTokens", input.optInt("maxTokens", 512).coerceIn(32, 4096))
                    .put("systemPrompt", input.optString("systemPrompt", ""))
                val all = JSONObject(prefs.getString("modelSettings", "{}").orEmpty())
                all.put(file.name, normalized)
                prefs.edit().putString("modelSettings", all.toString()).apply()
                logEvent("Model settings saved: " + file.name)
                publish("modelSettingsSaved", JSONObject().put("name", file.name)
                    .put("active", prefs.getString("activeModel", "") == file.name)
                    .put("settings", normalized))
                if (prefs.getString("activeModel", "") == file.name) {
                    loadModel(file.name)
                }
            } catch (error: Exception) {
                publish("nativeError", JSONObject().put("message", error.message ?: "Could not save model settings"))
                logEvent("Model settings save failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
            }
        }

        @JavascriptInterface
        fun testServer(url: String, apiKey: String) {
            appScope.launch {
                var connection: HttpURLConnection? = null
                try {
                    val base = url.trim().trimEnd('/').removeSuffix("/v1")
                    if (!base.startsWith("http://") && !base.startsWith("https://")) {
                        throw IllegalArgumentException("Enter a valid http:// or https:// address")
                    }
                    connection = URL(base + "/health").openConnection() as HttpURLConnection
                    connection.connectTimeout = 6000
                    connection.readTimeout = 10000
                    connection.requestMethod = "GET"
                    if (apiKey.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer " + apiKey)
                    val code = connection.responseCode
                    val ok = code in 200..299
                    publish("serverTest", JSONObject()
                        .put("ok", ok)
                        .put("status", code)
                        .put("message", if (ok) "llama-server is reachable" else "Server returned HTTP " + code))
                    logEvent(if (ok) "Server health check passed" else "Server health check: HTTP " + code)
                } catch (error: Exception) {
                    publish("serverTest", JSONObject().put("ok", false)
                        .put("message", error.message ?: "Could not reach server"))
                    logEvent("Server connection failed: " + (error.message ?: "unknown error"), "SERVER", "ERROR", error)
                } finally {
                    connection?.disconnect()
                }
            }
        }

        @JavascriptInterface
        fun clearLogs() {
            synchronized(logLock) {
                currentLogFile.delete()
                for (index in 1..3) File(logDirectory, "root-ai.log." + index).delete()
            }
            prefs.edit().remove("logs").apply()
            publish("logsCleared", JSONObject())
            logEvent("Log history cleared", "LOGS")
        }

        @JavascriptInterface
        fun copyText(text: String) {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Root AI", text))
            logEvent("Copied " + text.length + " characters to clipboard", "UI")
            publish("toast", JSONObject().put("message", "Copied to clipboard"))
        }
    }

    private fun importModel(uri: Uri) {
        appScope.launch {
            var partialTarget: File? = null
            try {
                val reader = GgufMetadataReader.create()
                val valid = reader.ensureSourceFileFormat(this@MainActivity, uri)
                if (!valid) throw IllegalArgumentException("The selected file is not a valid GGUF model")

                val rawName = queryDisplayName(uri) ?: "model-" + System.currentTimeMillis() + ".gguf"
                var safeName = rawName.replace(Regex("[^A-Za-z0-9._ -]"), "_").trim()
                if (safeName.isBlank()) safeName = "model-" + System.currentTimeMillis()
                if (!safeName.endsWith(".gguf", true)) safeName += ".gguf"

                val extension = ".gguf"
                val baseName = safeName.dropLast(extension.length)
                var target = File(modelFolder(), safeName)
                var suffix = 2
                while (target.exists()) {
                    target = File(modelFolder(), "$baseName ($suffix)$extension")
                    suffix++
                }
                partialTarget = target

                contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(target).use { output -> input.copyTo(output) }
                } ?: throw IllegalStateException("Cannot read the selected file")

                logEvent("Model imported: " + target.name)
                publish("modelImported", JSONObject()
                    .put("name", target.name)
                    .put("size", target.length())
                    .put("models", modelsJson()))
            } catch (error: Exception) {
                partialTarget?.delete()
                publish("nativeError", JSONObject().put("message", error.message ?: "Model import failed"))
                logEvent("Model import failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
            }
        }
    }

    private fun restoreSavedModel() {
        val savedName = prefs.getString("activeModel", "").orEmpty()
        if (savedName.isBlank()) return

        appScope.launch {
            try {
                val file = File(modelFolder(), savedName)
                if (!file.isFile) {
                    prefs.edit().remove("activeModel").remove("modelCapabilities").apply()
                    publish("modelUnloaded", JSONObject())
                    return@launch
                }
                engine.loadModel(file.absolutePath, modelConfig(file.name))
                val systemPrompt = combinedSystemPrompt(modelConfig(file.name).systemPrompt)
                if (systemPrompt.isNotBlank()) engine.setSystemPrompt(systemPrompt)
                val capabilities = inspectModelCapabilities(file)
                prefs.edit().putString("modelCapabilities", capabilities.toString()).apply()
                publish("modelLoaded", JSONObject()
                    .put("name", file.name)
                    .put("size", file.length())
                    .put("capabilities", capabilities)
                    .put("status", "ready"))
                logEvent("Model restored: " + file.name)
            } catch (error: Exception) {
                prefs.edit().remove("activeModel").remove("modelCapabilities").apply()
                publish("nativeError", JSONObject().put("message", error.message ?: "Could not restore saved model"))
                publish("modelUnloaded", JSONObject())
                logEvent("Saved model restore failed: " + (error.message ?: "unknown error"), "MODEL", "ERROR", error)
            }
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            if (cursor != null && cursor.moveToFirst()) cursor.getString(0) else null
        } finally {
            cursor?.close()
        }
    }

    private fun modelConfig(name: String): ModelInferenceConfig {
        val stored = JSONObject(prefs.getString("modelSettings", "{}").orEmpty()).optJSONObject(name)
            ?: JSONObject()
        val requestedCompute = stored.optString("computeMode", "cpu")
            .let { if (it in listOf("cpu", "gpu", "hybrid")) it else "cpu" }
        val gpuBackendAvailable = try {
            if (!::engine.isInitialized) false
            else engine.backendInfo().let { it.isNotBlank() && it !in listOf("CPU only", "Initializing", "Unavailable") }
        } catch (error: Exception) { logDiagnosticFailureOnce("model-config", "Saved model settings invalid; using defaults", error); false }
        val effectiveCompute = if (requestedCompute != "cpu" && !gpuBackendAvailable) "cpu" else requestedCompute
        return ModelInferenceConfig(
            contextSize = stored.optInt("contextSize", 8192).coerceIn(512, 32768),
            threads = stored.optInt("threads", 4).coerceIn(1, 16),
            temperature = stored.optDouble("temperature", 0.3).toFloat().coerceIn(0f, 2f),
            topK = stored.optInt("topK", 40).coerceIn(0, 200),
            topP = stored.optDouble("topP", 0.95).toFloat().coerceIn(0.01f, 1f),
            repeatPenalty = stored.optDouble("repeatPenalty", 1.05).toFloat().coerceIn(1f, 2f),
            computeMode = effectiveCompute,
            gpuLayers = stored.optInt("gpuLayers", 20).coerceIn(1, 999),
            seed = stored.optInt("seed", -1),
            maxTokens = stored.optInt("maxTokens", 512).coerceIn(32, 4096),
            systemPrompt = stored.optString("systemPrompt", ""),
        )
    }

    private fun combinedSystemPrompt(modelPrompt: String = ""): String {
        val base = modelPrompt.trim().ifBlank { prefs.getString("systemPrompt", "").orEmpty().trim() }
        val context = prefs.getString("alwaysContext", "").orEmpty().trim()
        return listOf(base, context).filter { it.isNotBlank() }.joinToString("\n\n")
    }

    /** Creates the planner adapter for the selected mode; tool execution remains registry/approval gated. */
    private fun createAgentPlanner(mode: AgentExecutionMode, tools: AgentToolProvider): AgentPlanner {
        val activeName = prefs.getString("activeModel", "").orEmpty()
        val localReady = activeName.isNotBlank() && engine.state.value == InferenceEngine.State.ModelReady
        val remoteUrl = prefs.getString("serverUrl", "").orEmpty().trim()
        val remoteModel = prefs.getString("serverModel", "").orEmpty().ifBlank { "local-model" }
        val remoteReady = remoteUrl.isNotBlank()
        val resourceMode = systemMetrics().optString("resourceMode", "normal")

        val useRemote = when (mode) {
            AgentExecutionMode.CLOUD -> true
            AgentExecutionMode.LOCAL -> false
            AgentExecutionMode.HYBRID -> remoteReady && (resourceMode == "critical" || !localReady)
        }
        if (useRemote) {
            if (!remoteReady) throw IllegalStateException("Cloud Agent requires a configured remote server")
            return OpenAiCompatibleAgentPlanner(
                OpenAiCompatibleAgentTransport(
                    baseUrl = remoteUrl,
                    model = remoteModel,
                    apiKey = prefs.getString("apiKey", "").orEmpty()
                ),
                tools
            )
        }
        if (!localReady) throw IllegalStateException("Local Agent requires a loaded local model")
        if (mode == AgentExecutionMode.HYBRID && resourceMode == "critical") {
            throw IllegalStateException("The device is under critical resource pressure and no remote Agent server is configured. Wait or configure Cloud mode.")
        }
        return LocalLlamaAgentPlanner(LocalAgentTextGenerator { prompt ->
            val output = StringBuilder()
            val tokenLimit = modelConfig(activeName).maxTokens.coerceIn(128, 768)
            engine.sendUserPrompt(prompt, tokenLimit).collect { token -> output.append(token) }
            output.toString()
        }, tools)
    }

    private suspend fun inspectModelCapabilities(file: File): JSONObject {
        return try {
            val metadata = file.inputStream().buffered().use { input ->
                GgufMetadataReader.create(skipKeys = emptySet(), arraySummariseThreshold = 64).readStructuredMetadata(input)
            }
            val arch = (metadata.architecture?.architecture
                ?: metadata.allMetadata["general.architecture"] as? String
                ?: "unknown").lowercase()

            // A filename or GGUF metadata hint is not proof of multimodal compatibility.
            // Ask libmtmd to load each imported mmproj against the active text model.
            val allProjectors = modelFolder().listFiles()
                ?.filter { it.isFile && it.name.endsWith(".gguf", true) && it.name.contains("mmproj", true) }
                ?.sortedBy { it.name.lowercase() }
                .orEmpty()
            val activityManager = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val memoryInfo = ActivityManager.MemoryInfo().also { activityManager.getMemoryInfo(it) }
            // Loading a projector for probing can consume substantial RAM. Skip oversized
            // sidecars rather than risk killing the active text model or the app.
            val safeProbeLimit = (memoryInfo.availMem * 0.25).toLong()
            val projectorCandidates = allProjectors.filter { it.length() <= safeProbeLimit }
            val skippedForMemory = allProjectors.size - projectorCandidates.size
            var mtmd = JSONObject()
            var compatibleProjector = ""
            for (candidate in projectorCandidates) {
                val result = try {
                    JSONObject(engine.probeMultimodal(candidate.absolutePath))
                } catch (probeError: Exception) {
                    logEvent("libmtmd projector probe failed for " + candidate.name + ": " +
                        (probeError.message ?: "unknown error"), "MEDIA", "WARN", probeError)
                    JSONObject()
                }
                if (result.optBoolean("compatible")) {
                    mtmd = result
                    compatibleProjector = candidate.name
                    break
                }
            }

            val vision = mtmd.optBoolean("vision")
            val audio = mtmd.optBoolean("audio")
            val chat = mtmd.optBoolean("chat")
            val textGeneration = mtmd.optBoolean("textGeneration")
            val compatible = mtmd.optBoolean("compatible") && chat && textGeneration
            val reason = if (compatible) {
                "libmtmd verified this projector and the local image/audio-to-prompt path is connected. Only formats listed in the attachment menu are accepted."
            } else if (allProjectors.isEmpty()) {
                "No imported mmproj sidecar was found. Architecture names and metadata hints are not treated as proof of multimodal support."
            } else if (projectorCandidates.isEmpty() && skippedForMemory > 0) {
                "Projector probing was deferred because the sidecar exceeds 25% of currently available RAM. No capability is assumed."
            } else {
                "No imported mmproj sidecar could be loaded as compatible with the active model by libmtmd."
            }

            JSONObject()
                .put("architecture", arch)
                .put("textFiles", true)
                .put("mtmdCompatible", compatible)
                .put("compatible", compatible)
                .put("chat", chat)
                .put("textGeneration", textGeneration)
                .put("projector", if (compatible) compatibleProjector else "")
                .put("modelDetectedVision", vision)
                .put("modelDetectedAudio", audio)
                .put("modelDetectedVideo", false)
                .put("visionProjectorFound", compatible && vision)
                // Only image/audio inputs with a verified projector have a complete decode/eval path.
                .put("image", compatible && vision)
                .put("video", false)
                .put("audio", compatible && audio)
                .put("documents", false)
                .put("tables", false)
                .put("slides", false)
                .put("ebooks", false)
                .put("archives", false)
                .put("reason", reason)
        } catch (error: Exception) {
            logEvent("GGUF metadata/libmtmd scan failed: " + (error.message ?: "unknown error"), "MODEL", "WARN", error)
            JSONObject()
                .put("architecture", "unknown")
                .put("textFiles", true)
                .put("mtmdCompatible", false)
                .put("projector", "")
                .put("modelDetectedVision", false)
                .put("modelDetectedAudio", false)
                .put("modelDetectedVideo", false)
                .put("visionProjectorFound", false)
                .put("image", false)
                .put("video", false)
                .put("audio", false)
                .put("documents", false)
                .put("tables", false)
                .put("slides", false)
                .put("ebooks", false)
                .put("archives", false)
                .put("reason", "Capability scan failed: " + (error.message ?: "unknown error"))
        }
    }

    private fun ensureSpeechRecognizer() {
        if (::speechRecognizer.isInitialized) return
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this)
        speechRecognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { publish("voiceState", JSONObject().put("listening", true)) }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() { publish("voiceState", JSONObject().put("listening", false)) }
            override fun onError(error: Int) { publish("voiceState", JSONObject().put("listening", false)); publish("voiceError", JSONObject().put("message", "Speech recognition failed (code $error). Check speech service and language pack.")) }
            override fun onResults(results: Bundle?) { val text=results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty(); publish("voiceState", JSONObject().put("listening", false)); if(text.isNotBlank())publish("voiceResult", JSONObject().put("text",text)) }
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
    }

    private fun beginVoiceRecognition() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { publish("voiceError", JSONObject().put("message", "No Android speech recognition service is available")); return }
        try {
            val appSettings = JSONObject(prefs.getString("appSettings", "{}").orEmpty())
            val language = appSettings.optString("language", "system")
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (language == "system" || language.isBlank()) java.util.Locale.getDefault().toLanguageTag() else language)
            }
            ensureSpeechRecognizer()
            speechRecognizer.startListening(intent); publish("voiceState", JSONObject().put("listening", true))
        } catch (error: Exception) {
            logEvent("Speech recognition start failed: " + (error.message ?: "unknown error"), "VOICE", "ERROR", error)
            publish("voiceError", JSONObject().put("message", error.message ?: "Could not start speech recognition"))
        }
    }

    private fun modelFolder(): File {
        return File(filesDir, "models").apply {
            if (!exists()) mkdirs()
        }
    }

    private fun modelsJson(): JSONArray {
        val files = modelFolder().listFiles { file -> file.isFile && file.name.endsWith(".gguf", true) }
            ?.sortedBy { it.name.lowercase() }.orEmpty()
        return JSONArray().apply {
            files.forEach { file ->
                put(JSONObject()
                    .put("name", file.name)
                    .put("size", file.length())
                    .put("kind", if (file.name.contains("mmproj", true)) "projector" else "model")
                    .put("active", prefs.getString("activeModel", "") == file.name))
            }
        }
    }

    private fun systemMetrics(): JSONObject {
        val memory = ActivityManager.MemoryInfo()
        (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(memory)
        val cpuUsage = try {
            val fields = File("/proc/stat").useLines { lines ->
                lines.firstOrNull()?.trim()?.split(Regex("\\s+")).orEmpty()
            }
            val ticks = fields.drop(1).mapNotNull { it.toLongOrNull() }
            if (ticks.size >= 8) {
                val totalTicks = ticks.take(8).sum()
                val idleTicks = ticks[3] + ticks[4]
                val deltaTotal = totalTicks - previousCpuTotalTicks
                val deltaIdle = idleTicks - previousCpuIdleTicks
                previousCpuTotalTicks = totalTicks
                previousCpuIdleTicks = idleTicks
                if (deltaTotal > 0 && deltaIdle >= 0) {
                    ((deltaTotal - deltaIdle).toDouble() / deltaTotal * 100.0).coerceIn(0.0, 100.0)
                } else -1.0
            } else -1.0
        } catch (error: Exception) { logDiagnosticFailureOnce("cpu-telemetry", "CPU telemetry unavailable", error); -1.0 }
        val thermal = try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                (getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus
            } else 0
        } catch (error: Exception) { logDiagnosticFailureOnce("thermal-telemetry", "Thermal telemetry unavailable", error); 0 }
        val backend = try {
            if (::engine.isInitialized && engine.state.value !is InferenceEngine.State.Uninitialized &&
                engine.state.value !is InferenceEngine.State.Initializing) engine.backendInfo()
            else "Initializing"
        } catch (error: Exception) { logDiagnosticFailureOnce("backend-telemetry", "Backend enumeration failed", error); "Unavailable" }
        val gpuReady = backend != "CPU only" && backend != "Initializing" && backend != "Unavailable"
        val engineState = if (::engine.isInitialized) engine.state.value else InferenceEngine.State.Uninitialized
        val inferenceActive = engineState == InferenceEngine.State.Generating ||
            engineState == InferenceEngine.State.ProcessingUserPrompt ||
            engineState == InferenceEngine.State.ProcessingSystemPrompt
        if (systemTrimPressure > 0 && memory.availMem > 1_850L * 1024L * 1024L &&
            !memory.lowMemory && thermal <= 2) systemTrimPressure = 0
        val resource = resourceGovernor.evaluate(ResourceSample(
            totalRamBytes = memory.totalMem,
            availableRamBytes = memory.availMem,
            systemLowMemory = memory.lowMemory,
            thermalStatus = thermal,
            cpuUsagePercent = cpuUsage,
            inferenceActive = inferenceActive,
            trimPressure = systemTrimPressure
        ))
        if (resource.mode != lastResourceModeLogged) {
            logEvent("Resource policy changed to ${resource.mode.name}: ${resource.reason}; availableRAM=${resource.availableRamBytes}",
                "RESOURCE", if (resource.mode == ResourceMode.CRITICAL) "ERROR" else if (resource.mode == ResourceMode.CONSERVE) "WARN" else "INFO")
            lastResourceModeLogged = resource.mode
        }
        return JSONObject()
            .put("resourceMode", resource.mode.name.lowercase(java.util.Locale.US))
            .put("resourceReason", resource.reason)
            .put("resourceRamUsedPercent", resource.ramUsedPercent)
            .put("resourceCpuUsagePercent", resource.cpuUsagePercent)
            .put("resourceInferenceActive", resource.inferenceActive)
            .put("resourceTrimPressure", systemTrimPressure)
            .put("ramTotal", memory.totalMem)
            .put("ramUsed", (memory.totalMem - memory.availMem).coerceAtLeast(0))
            .put("ramAvailable", memory.availMem)
            .put("ramLow", memory.lowMemory)
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("cpuUsagePercent", cpuUsage)
            .put("gpuBackend", backend)
            .put("gpuAvailable", gpuReady)
            .put("gpuRuntimeEnabled", gpuReady)
            .put("socModel", if (android.os.Build.VERSION.SDK_INT >= 31) android.os.Build.SOC_MODEL else "")
            .put("hardware", android.os.Build.HARDWARE ?: "Unknown")
            .put("supportedAbis", JSONArray(android.os.Build.SUPPORTED_ABIS.toList()))
            .put("thermalStatus", thermal)
    }

    private fun snapshot(): JSONObject {
        val state = if (::engine.isInitialized) engine.state.value else InferenceEngine.State.Uninitialized
        return JSONObject()
            .put("engineStatus", stateLabel(state))
            .put("appVersion", BuildConfig.VERSION_NAME)
            .put("engineReady", state == InferenceEngine.State.ModelReady)
            .put("loadedModel", prefs.getString("activeModel", ""))
            .put("modelCapabilities", JSONObject(prefs.getString("modelCapabilities", "{}").orEmpty()))
            .put("system", systemMetrics())
            .put("models", modelsJson())
            .put("modelSettings", JSONObject(prefs.getString("modelSettings", "{}").orEmpty()))
            .put("systemPrompt", prefs.getString("systemPrompt", ""))
            .put("alwaysContext", prefs.getString("alwaysContext", ""))
            .put("appSettings", JSONObject(prefs.getString("appSettings", "{}").orEmpty()))
            .put("microphonePermission", checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            .put("maxTokens", prefs.getInt("maxTokens", 512))
            .put("serverProfiles", JSONArray(prefs.getString("serverProfiles", "[]").orEmpty()))
            .put("activeServerId", prefs.getString("activeServerId", ""))
            .put("serverUrl", prefs.getString("serverUrl", ""))
            .put("serverModel", prefs.getString("serverModel", ""))
            .put("apiKey", prefs.getString("apiKey", ""))
            .put("logs", JSONArray(readLogLines()))
    }

    private fun stateLabel(state: InferenceEngine.State): String {
        return when (state) {
            InferenceEngine.State.Uninitialized -> "Starting engine"
            InferenceEngine.State.Initializing -> "Preparing llama.cpp"
            InferenceEngine.State.Initialized -> "Engine ready · no model"
            InferenceEngine.State.LoadingModel -> "Loading model"
            InferenceEngine.State.UnloadingModel -> "Unloading model"
            InferenceEngine.State.ModelReady -> "Model ready"
            InferenceEngine.State.Benchmarking -> "Benchmarking"
            InferenceEngine.State.ProcessingSystemPrompt -> "Applying system prompt"
            InferenceEngine.State.ProcessingUserPrompt -> "Reading prompt"
            InferenceEngine.State.Generating -> "Generating"
            is InferenceEngine.State.Error -> "Engine error"
        }
    }

    private fun publish(event: String, data: JSONObject) {
        if (!::webView.isInitialized) return
        val script = "window.RootApp&&window.RootApp.onNativeEvent(" +
            JSONObject.quote(event) + "," + data.toString() + ")"
        runOnUiThread { webView.evaluateJavascript(script, null) }
    }

    private fun installCrashLogging() {
        if (crashHandlerInstalled) return
        crashHandlerInstalled = true
        previousCrashHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            runCatching { logEvent("Uncaught exception on thread " + thread.name, "CRASH", "FATAL", error) }
            previousCrashHandler?.uncaughtException(thread, error)
        }
    }

    private fun redactLogText(value: String): String {
        var safe = value
        safe = Regex("""(?i)(bearer\s+)[A-Za-z0-9._~+/-]+=*""").replace(safe) { it.groupValues[1] + "[REDACTED]" }
        safe = Regex("""(?i)(api[_-]?key|authorization|access[_-]?token)(\s*[=:]\s*)[^\s,;]+""").replace(safe) {
            it.groupValues[1] + it.groupValues[2] + "[REDACTED]"
        }
        safe = Regex("""(?i)("(?:apiKey|api_key|token|authorization)"\s*:\s*")[^"]*(")""").replace(safe) {
            it.groupValues[1] + "[REDACTED]" + it.groupValues[2]
        }
        return safe.replace(Regex("""[\r\n]+"""), " | ")
    }

    private fun rotateLogFiles() {
        File(logDirectory, "root-ai.log.3").delete()
        for (index in 2 downTo 1) {
            val source = File(logDirectory, "root-ai.log." + index)
            if (source.exists()) source.renameTo(File(logDirectory, "root-ai.log." + (index + 1)))
        }
        if (currentLogFile.exists()) currentLogFile.renameTo(File(logDirectory, "root-ai.log.1"))
    }

    private fun appendLogLine(level: String, category: String, message: String): String {
        val stamp = java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", java.util.Locale.US).format(java.util.Date())
        val safeLevel = level.uppercase(java.util.Locale.US).takeIf { it in setOf("DEBUG", "INFO", "WARN", "ERROR", "FATAL") } ?: "INFO"
        val safeCategory = category.replace(Regex("[^A-Za-z0-9_./-]"), "_").take(40).ifBlank { "APP" }
        val line = stamp + " [" + safeLevel + "] [" + safeCategory + "] " + redactLogText(message).take(12000)
        try {
            synchronized(logLock) {
                if (!logDirectory.exists()) logDirectory.mkdirs()
                if (currentLogFile.exists() && currentLogFile.length() >= 4L * 1024L * 1024L) rotateLogFiles()
                currentLogFile.appendText(line + "\n", StandardCharsets.UTF_8)
            }
        } catch (error: Exception) {
            if (!logWriteFailureReported) {
                logWriteFailureReported = true
                Log.e("RootAI-Logger", "Persistent diagnostic log write failed", error)
            }
        }
        return line
    }

    private fun readAllLogLines(): List<String> {
        return synchronized(logLock) {
            val files = listOf(3, 2, 1).map { File(logDirectory, "root-ai.log." + it) } + currentLogFile
            val stored = files.filter { it.isFile }.flatMap { file ->
                runCatching { file.readLines(StandardCharsets.UTF_8) }.getOrDefault(emptyList<String>())
            }
            if (stored.isNotEmpty()) stored
            else prefs.getString("logs", "").orEmpty().split("\n").filter { it.isNotBlank() }
        }
    }

    private fun readLogLines(): List<String> = readAllLogLines().takeLast(5000)

    private fun logDiagnosticFailureOnce(key: String, message: String, error: Throwable) {
        val firstOccurrence = synchronized(logLock) { loggedDiagnosticFailures.add(key) }
        if (firstOccurrence) logEvent(message, "DIAGNOSTICS", "WARN", error)
    }

    private fun logEvent(message: String, category: String = "APP", level: String? = null, error: Throwable? = null) {
        val resolvedLevel = level ?: when {
            message.contains("failed", true) || message.contains("error", true) || error != null -> "ERROR"
            message.contains("warning", true) || message.contains("denied", true) -> "WARN"
            else -> "INFO"
        }
        val detail = if (error == null) message else message + "\n" + Log.getStackTraceString(error)
        val line = appendLogLine(resolvedLevel, category, detail)
        publish("log", JSONObject().put("message", line))
    }

    private fun startLogcatCapture() {
        if (logcatProcess?.isAlive == true) return
        try {
            val process = ProcessBuilder("logcat", "-v", "threadtime", "--pid=" + android.os.Process.myPid(), "*:V")
                .redirectErrorStream(true)
                .start()
            logcatProcess = process
            logcatThread = Thread({
                try {
                    BufferedReader(InputStreamReader(process.inputStream, StandardCharsets.UTF_8)).use { reader ->
                        while (!Thread.currentThread().isInterrupted) {
                            val line = reader.readLine() ?: break
                            if (line.isBlank()) continue
                            val match = Regex("\\s([VDIWEF])\\s+([^:]+):").find(line)
                            val level = when (match?.groupValues?.get(1)) {
                                "V", "D" -> "DEBUG"
                                "W" -> "WARN"
                                "E", "F" -> "ERROR"
                                else -> "INFO"
                            }
                            val tag = match?.groupValues?.get(2)?.trim() ?: "APP"
                            val entry = appendLogLine(level, "ANDROID/" + tag, line)
                            publish("log", JSONObject().put("message", entry))
                        }
                    }
                    if (process.isAlive && !Thread.currentThread().isInterrupted) {
                        logEvent("Android logcat stream ended unexpectedly", "LOGGING", "WARN")
                    }
                } catch (error: Exception) {
                    if (!Thread.currentThread().isInterrupted) logEvent("Android logcat capture failed: " + (error.message ?: "unknown error"), "LOGGING", "WARN", error)
                }
            }, "RootAI-Logcat")
            logcatThread?.isDaemon = true
            logcatThread?.start()
            logEvent("Android logcat capture started for this app process", "LOGGING")
        } catch (error: Exception) {
            logEvent("Could not start Android logcat capture: " + (error.message ?: "unknown error"), "LOGGING", "WARN", error)
        }
    }

    private fun streamFromServer(userText: String) {
        val base = prefs.getString("serverUrl", "").orEmpty().trim().trimEnd('/')
        if (base.isBlank()) throw IllegalStateException("Configure a server URL first")
        val apiBase = if (base.endsWith("/v1")) base else base + "/v1"
        val modelName = prefs.getString("serverModel", "").orEmpty().ifBlank { "local-model" }
        val host = runCatching { URL(apiBase).host }.getOrDefault("remote")
        logEvent("Opening remote SSE request; host=" + host + ", model=" + modelName, "SERVER")
        val connection = URL(apiBase + "/chat/completions").openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 8000
            connection.readTimeout = 120000
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "text/event-stream")
            val apiKey = prefs.getString("apiKey", "").orEmpty()
            if (apiKey.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer " + apiKey)

            val messages = JSONArray()
            val systemPrompt = combinedSystemPrompt()
            if (systemPrompt.isNotBlank()) messages.put(JSONObject().put("role", "system").put("content", systemPrompt))
            remoteHistory.forEach { item ->
                messages.put(JSONObject().put("role", item.first).put("content", item.second))
            }
            messages.put(JSONObject().put("role", "user").put("content", userText))

            val request = JSONObject()
                .put("model", modelName)
                .put("messages", messages)
                .put("stream", true)
                .put("max_tokens", prefs.getInt("maxTokens", 512))
            connection.outputStream.use { it.write(request.toString().toByteArray(StandardCharsets.UTF_8)) }

            val code = connection.responseCode
            logEvent("Remote server responded with HTTP " + code, "SERVER", if (code in 200..299) "INFO" else "ERROR")
            if (code !in 200..299) {
                throw IllegalStateException("Server HTTP " + code + ": " + connection.responseMessage)
            }

            val assistant = StringBuilder()
            var streamedCharacters = 0
            BufferedReader(InputStreamReader(connection.inputStream, StandardCharsets.UTF_8)).use { reader ->
                while (true) {
                    val line = reader.readLine() ?: break
                    if (!line.startsWith("data:")) continue
                    val data = line.removePrefix("data:").trim()
                    if (data == "[DONE]") break
                    val delta = JSONObject(data).optJSONArray("choices")
                        ?.optJSONObject(0)?.optJSONObject("delta")?.optString("content").orEmpty()
                    if (delta.isNotEmpty()) {
                        assistant.append(delta)
                        streamedCharacters += delta.length
                        publish("token", JSONObject().put("text", delta))
                    }
                }
            }
            remoteHistory.add("user" to userText)
            remoteHistory.add("assistant" to assistant.toString())
            logEvent("Remote SSE stream completed; generatedCharacters=" + streamedCharacters, "SERVER")
        } finally {
            connection.disconnect()
        }
    }

    override fun onDestroy() {
        logEvent("MainActivity destroyed", "LIFECYCLE")
        generationJob?.cancel()
        if (::speechRecognizer.isInitialized) speechRecognizer.destroy()
        logcatProcess?.destroy()
        logcatThread?.interrupt()
        logcatProcess = null
        logcatThread = null
        if (crashHandlerInstalled) Thread.setDefaultUncaughtExceptionHandler(previousCrashHandler)
        // InferenceEngine is a process-wide singleton. Keep it alive across Activity recreation;
        // Android will reclaim native resources when the app process is terminated.
        appScope.cancel()
        super.onDestroy()
    }
}
