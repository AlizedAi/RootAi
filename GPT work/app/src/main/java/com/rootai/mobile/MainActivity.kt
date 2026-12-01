package com.rootai.mobile

import android.app.ActivityManager
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Debug
import android.os.PowerManager
import android.os.SystemClock
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.Manifest
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.webkit.WebViewClient
import android.provider.OpenableColumns
import android.provider.MediaStore
import android.content.ContentValues
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import com.arm.aichat.ModelInferenceConfig
import com.arm.aichat.gguf.FileType
import com.arm.aichat.gguf.GgufMetadataReader
import com.arm.aichat.isModelLoaded
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.Locale
import java.util.UUID

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs by lazy { getSharedPreferences("root_ai_gpt_work", Context.MODE_PRIVATE) }
    private val modelsDir by lazy { File(filesDir, "models").apply { mkdirs() } }
    private val projectorsDir by lazy { File(filesDir, "projectors").apply { mkdirs() } }
    @Volatile private var inference: InferenceEngine? = null
    @Volatile private var sending = false
    @Volatile private var pendingChatImageUri: Uri? = null
    private val processStartCpuMs = android.os.Process.getElapsedCpuTime()
    private val processStartElapsedMs = SystemClock.elapsedRealtime()

    private val modelPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch(Dispatchers.IO) { importModel(uri) }
    }

    private val projectorPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch(Dispatchers.IO) { importProjector(uri) }
    }

    private val chatImagePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try { contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) {}
            pendingChatImageUri = uri
            emit("chatMediaSelected", JSONObject().put("name", queryDisplayName(uri) ?: "Image").put("size", 0))
        }
    }

    private val microphonePermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        emit("microphonePermission", JSONObject().put("granted", granted))
    }

    private val speechInputLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == android.app.Activity.RESULT_OK) {
            val spoken = result.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
            if (spoken.isNotBlank()) emit("speechResult", JSONObject().put("text", spoken))
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enterImmersiveMode()
        webView = WebView(this).apply {
            setBackgroundColor(android.graphics.Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = false
            settings.allowFileAccessFromFileURLs = true
            settings.allowUniversalAccessFromFileURLs = false
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                    appendLog("JS", "${message.message()} (line ${message.lineNumber()})")
                    return true
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean =
                    !url.startsWith("file:///android_asset/")

                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    appendLog("WEBVIEW", "Page started: $url")
                }

                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    appendLog("WEBVIEW", "Page finished: $url")
                    view.evaluateJavascript(
                        "(function(){return JSON.stringify({ready:document.readyState,uiLoaded:!!window.RootAiUI,startupPresent:!!document.getElementById('startup-screen'),stagePresent:!!document.getElementById('stage'),bodyChildren:document.body?document.body.children.length:0})})()"
                    ) { result -> appendLog("WEBVIEW_DIAG", result ?: "No diagnostic result") }
                }

                override fun onReceivedError(
                    view: WebView,
                    request: android.webkit.WebResourceRequest,
                    error: android.webkit.WebResourceError
                ) {
                    super.onReceivedError(view, request, error)
                    if (request.isForMainFrame) {
                        appendLog("WEBVIEW_ERROR", "Main frame load failed: ${error.errorCode} ${error.description}")
                    } else {
                        appendLog("WEBVIEW_RESOURCE", "Resource load failed: ${request.url} (${error.errorCode})")
                    }
                }

                override fun onReceivedHttpError(
                    view: WebView,
                    request: android.webkit.WebResourceRequest,
                    errorResponse: android.webkit.WebResourceResponse
                ) {
                    super.onReceivedHttpError(view, request, errorResponse)
                    appendLog("WEBVIEW_HTTP", "HTTP ${errorResponse.statusCode}: ${request.url}")
                }

                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    appendLog("WEBVIEW_FATAL", "WebView renderer process exited; didCrash=${detail.didCrash()}")
                    return super.onRenderProcessGone(view, detail)
                }
            }
            addJavascriptInterface(RootBridge(), "RootAI")
        }
        setContentView(webView)
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)
        webView.loadUrl("file:///android_asset/index.html")
        appendLog("INFO", "Application started")
        appendLog("INFO", "Main activity created; WebView initialized")

        // Runtime permissions are requested from the black startup screen after its logo is visible.
        // File imports use Android's document picker and need no broad storage permission.
    }

    private fun enterImmersiveMode() {
        // Android 15+ enforces edge-to-edge; explicitly let WebView use the full window.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersiveMode()
    }

    private fun emit(event: String, data: JSONObject = JSONObject()) {
        val js = "window.RootApp&&window.RootApp.onNativeEvent(" +
            JSONObject.quote(event) + "," + data.toString() + ");"
        if (::webView.isInitialized) webView.post { webView.evaluateJavascript(js, null) }
    }

    private fun appendLog(level: String, message: String) {
        val rows = try { JSONArray(prefs.getString("logs", "[]")) } catch (_: Exception) { JSONArray() }
        rows.put(JSONObject().put("time", System.currentTimeMillis()).put("level", level).put("message", message.take(1200)))
        val trimmed = JSONArray()
        for (i in (rows.length() - 300).coerceAtLeast(0) until rows.length()) trimmed.put(rows.getJSONObject(i))
        prefs.edit().putString("logs", trimmed.toString()).apply()
    }

    private fun engine(): InferenceEngine {
        return inference ?: synchronized(this) {
            inference ?: AiChat.getInferenceEngine(applicationContext).also { inference = it }
        }
    }

    private suspend fun readyEngine(): InferenceEngine {
        val current = engine()
        withTimeout(120_000) {
            current.state.first {
                it is InferenceEngine.State.Initialized ||
                    it is InferenceEngine.State.ModelReady ||
                    it is InferenceEngine.State.Error
            }
        }
        val state = current.state.value
        if (state is InferenceEngine.State.Error) throw state.exception
        return current
    }

    /** Stable app-level model identities, independent of display names and GGUF filenames. */
    private fun ensureModelRegistry(): JSONObject {
        val registry = try { JSONObject(prefs.getString("modelRegistry", "{}")) } catch (_: Exception) { JSONObject() }
        val metadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
        val modelSettings = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
        var changed = false
        modelsDir.listFiles()?.filter { it.isFile && it.name.endsWith(".gguf", true) }?.forEach { file ->
            var modelId: String? = null
            val keys = registry.keys()
            while (keys.hasNext()) { val key = keys.next(); if (registry.optJSONObject(key)?.optString("fileName") == file.name) { modelId = key; break } }
            if (modelId == null) {
                val generatedId = "mdl_" + UUID.randomUUID().toString().replace("-", "")
                modelId = generatedId
                registry.put(generatedId, JSONObject().put("id", generatedId).put("displayName", file.nameWithoutExtension).put("fileName", file.name).put("createdAt", System.currentTimeMillis()))
                changed = true
            } else {
                val existingId = modelId!!
                val entry = registry.optJSONObject(existingId) ?: JSONObject()
                if (!entry.has("id")) { entry.put("id", existingId); changed = true }
                if (!entry.has("displayName") || entry.optString("displayName").isBlank()) { entry.put("displayName", file.nameWithoutExtension); changed = true }
                if (entry.optString("fileName") != file.name) { entry.put("fileName", file.name); changed = true }
                registry.put(existingId, entry)
            }
            val stableId = modelId!!
            if (metadata.has(file.name)) { if (!metadata.has(stableId)) metadata.put(stableId, metadata.optJSONObject(file.name) ?: JSONObject()); metadata.remove(file.name); changed = true }
            if (modelSettings.has(file.name)) { if (!modelSettings.has(stableId)) modelSettings.put(stableId, modelSettings.optJSONObject(file.name) ?: JSONObject()); modelSettings.remove(file.name); changed = true }
        }
        if (changed || !prefs.contains("modelRegistry")) prefs.edit().putString("modelRegistry", registry.toString()).putString("modelMetadata", metadata.toString()).putString("modelSettings", modelSettings.toString()).apply()
        return registry
    }

    private fun resolveModelRecord(idOrFileName: String): Pair<String, JSONObject> {
        val registry = ensureModelRegistry()
        val keys = registry.keys()
        while (keys.hasNext()) { val id = keys.next(); val entry = registry.optJSONObject(id) ?: continue
            if (id == idOrFileName || entry.optString("fileName") == idOrFileName) return id to entry
        }
        throw IllegalArgumentException("The selected model is no longer registered in Root AI.")
    }

    private fun modelSettings(idOrFileName: String): JSONObject {
        val all = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
        val id = try { resolveModelRecord(idOrFileName).first } catch (_: Exception) { idOrFileName }
        return all.optJSONObject(id) ?: all.optJSONObject(idOrFileName) ?: JSONObject()
    }

    private fun inferenceConfig(name: String): ModelInferenceConfig {
        val m = modelSettings(name)
        return ModelInferenceConfig(
            contextSize = m.optInt("contextSize", settings().optInt("contextSize", 8192)).coerceIn(512, 32768),
            threads = settings().optInt("cpuThreads", settings().optInt("defaultThreads", 4)).coerceIn(1, 16),
            temperature = m.optDouble("temperature", settings().optDouble("temperature", 0.3)).toFloat().coerceIn(0f, 2f),
            topK = m.optInt("topK", 40).coerceIn(0, 200),
            topP = m.optDouble("topP", 0.95).toFloat().coerceIn(0.01f, 1f),
            repeatPenalty = m.optDouble("repeatPenalty", 1.05).toFloat().coerceIn(1f, 2f),
            seed = m.optInt("seed", -1),
            maxTokens = m.optInt("maxTokens", settings().optInt("maxTokens", 512)).coerceIn(16, 8192),
            systemPrompt = m.optString("systemPrompt", ""),
            computeMode = settings().optString("computeMode", "auto"),
            gpuLayers = settings().optInt("gpuLayers", 20).coerceIn(1, 999),
            fallbackToCpu = settings().optBoolean("gpuFallbackToCpu", true),
            gpuBackend = settings().optString("gpuBackend", "auto")
        )
    }

    private suspend fun importModel(uri: Uri) {
        try {
            val displayName = queryDisplayName(uri) ?: "model.gguf"
            if (!displayName.lowercase(Locale.ROOT).endsWith(".gguf")) {
                emit("error", JSONObject().put("message", "Only GGUF model files can be imported."))
                return
            }
            if (displayName.lowercase(Locale.ROOT).startsWith("mmproj")) {
                emit("error", JSONObject().put("message", "A projector file cannot be imported as the main text model."))
                return
            }

            // Reuse the existing streaming GGUF parser before copying a potentially huge file.
            val metadata = contentResolver.openInputStream(uri)?.use {
                GgufMetadataReader.create().readStructuredMetadata(it)
            } ?: throw IllegalStateException("Android could not open the selected file.")
            val metadataJson = JSONObject()
                .put("version", metadata.version.label)
                .put("architecture", metadata.architecture?.architecture ?: JSONObject.NULL)
                .put("quantization", FileType.fromCode(metadata.architecture?.fileType).label)
                .put("sizeLabel", metadata.basic.sizeLabel ?: JSONObject.NULL)
                .put("contextLength", metadata.dimensions?.contextLength ?: JSONObject.NULL)
                .put("embeddingSize", metadata.dimensions?.embeddingSize ?: JSONObject.NULL)
                .put("blockCount", metadata.dimensions?.blockCount ?: JSONObject.NULL)
                .put("vocabSize", metadata.architecture?.vocabSize ?: JSONObject.NULL)
                .put("tensorCount", metadata.tensorCount)
                .put("metadataEntries", metadata.kvCount)

            val safeName = displayName.replace(Regex("[^A-Za-z0-9._ -]"), "_")
            var target = File(modelsDir, safeName)
            if (target.exists()) target = File(modelsDir, "${target.nameWithoutExtension}-${System.currentTimeMillis()}.gguf")
            contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().buffered().use { output -> input.copyTo(output, 1024 * 1024) }
            } ?: throw IllegalStateException("Android could not open the selected file.")
            require(target.length() > 8) { "The selected GGUF file is empty or incomplete." }

            val modelId = resolveModelRecord(target.name).first
            val allMetadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
            allMetadata.put(modelId, metadataJson)
            prefs.edit().putString("modelMetadata", allMetadata.toString()).apply()

            appendLog("INFO", "Imported and parsed GGUF model ${target.name} (${target.length()} bytes)")
            emit("modelImported", JSONObject().put("name", target.name).put("size", target.length()).put("snapshot", snapshot()))
        } catch (e: Exception) {
            appendLog("ERROR", "Model import failed: ${e.message}")
            emit("error", JSONObject().put("message", e.message ?: "Model import failed"))
        }
    }

    private suspend fun importProjector(uri: Uri) {
        try {
            val displayName = queryDisplayName(uri) ?: "mmproj.gguf"
            require(displayName.lowercase(Locale.ROOT).endsWith(".gguf")) {
                "Projector must be a GGUF file (usually named mmproj-*.gguf)."
            }
            val safeName = displayName.replace(Regex("[^A-Za-z0-9._ -]"), "_")
            val target = File(projectorsDir, safeNameWithoutCollision(safeName, projectorsDir))
            contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().buffered().use { output -> input.copyTo(output, 1024 * 1024) }
            } ?: throw IllegalStateException("Android could not open the selected projector.")
            require(target.length() > 8) { "The selected projector file is empty or incomplete." }

            // Keep previously imported projectors intact; only switch the active selection.
            prefs.edit().putString("projectorPath", target.absolutePath)
                .putString("projectorName", target.name).remove("multimodalProbe")
                .remove("multimodalProbeModel").remove("multimodalProbeModelId").remove("multimodalProbeProjector").apply()
            appendLog("INFO", "Imported multimodal projector ${target.name} (${target.length()} bytes)")
            emit("projectorImported", snapshot())
        } catch (e: Exception) {
            appendLog("ERROR", "Projector import failed: ${e.message}")
            emit("error", JSONObject().put("message", e.message ?: "Projector import failed"))
        }
    }

    private fun safeNameWithoutCollision(name: String, directory: File): String {
        val candidate = File(directory, name)
        return if (!candidate.exists()) name else "${candidate.nameWithoutExtension}-${System.currentTimeMillis()}.gguf"
    }

    private fun queryDisplayName(uri: Uri): String? {
        var cursor: Cursor? = null
        return try {
            cursor = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            if (cursor != null && cursor.moveToFirst()) cursor.getString(0) else null
        } finally { cursor?.close() }
    }

    private suspend fun loadModel(idOrFileName: String) {
        if (sending) throw IllegalStateException("Wait until the current generation finishes.")
        val (modelId, record) = resolveModelRecord(idOrFileName)
        val fileName = record.optString("fileName")
        val displayName = record.optString("displayName", File(fileName).nameWithoutExtension)
        val file = File(modelsDir, fileName)
        require(file.exists() && file.isFile) { "The selected model file no longer exists." }
        val engine = engine()
        withTimeout(120_000) { engine.state.first { it is InferenceEngine.State.Initialized || it is InferenceEngine.State.ModelReady || it is InferenceEngine.State.Error } }
        if (engine.state.value.isModelLoaded || engine.state.value is InferenceEngine.State.Error) engine.cleanUp()
        emit("modelStatus", JSONObject().put("status", "loading").put("id", modelId).put("name", displayName))
        val config = inferenceConfig(modelId)
        engine.loadModel(file.absolutePath, config)
        val appSettings = settings()
        val systemPrompt = listOf(appSettings.optString("alwaysOnContext", ""), identitySystemPrompt(appSettings, displayName), config.systemPrompt).filter { it.isNotBlank() }.joinToString("\n\n")
        if (systemPrompt.isNotBlank()) engine.setSystemPrompt(systemPrompt)
        val backend = engine.backendInfo()
        val backendDetected = backend.isNotBlank() && !backend.equals("CPU only", true) && !backend.equals("CPU", true) && !backend.equals("Unavailable", true) && !backend.equals("Not initialized", true)
        val gpuAvailable = backendDetected && (config.gpuBackend.equals("auto", true) || backend.contains(config.gpuBackend, true))
        val activeComputeMode = when (config.computeMode.lowercase(Locale.ROOT)) {
            "gpu" -> "GPU"; "hybrid" -> if (gpuAvailable) "CPU + GPU" else "CPU"; "auto" -> if (gpuAvailable) "CPU + GPU" else "CPU"; else -> "CPU"
        }
        val activeGpuLayers = when (activeComputeMode) { "GPU" -> -1; "CPU + GPU" -> config.gpuLayers; else -> 0 }
        prefs.edit().putString("activeModel", fileName).putString("activeModelId", modelId).putString("activeComputeMode", activeComputeMode).putInt("activeGpuLayers", activeGpuLayers).apply()
        appendLog("INFO", "Loaded model $displayName ($modelId) using ${config.computeMode.uppercase(Locale.ROOT)}")
        emit("modelLoaded", JSONObject().put("id", modelId).put("name", displayName).put("fileName", fileName).put("snapshot", snapshot()))
    }

    private suspend fun unloadModel() {
        val engine = inference
        if (engine?.state?.value?.isModelLoaded == true) engine.cleanUp()
        prefs.edit().remove("activeModel").remove("activeModelId").remove("activeComputeMode").remove("activeGpuLayers").apply()
        appendLog("INFO", "Model unloaded")
        emit("modelUnloaded", snapshot())
    }

    private suspend fun deleteModel(idOrFileName: String) {
        require(!sending) { "Wait until the current generation finishes before deleting a model." }
        val (modelId, record) = resolveModelRecord(idOrFileName)
        val safeName = record.optString("fileName")
        val displayName = record.optString("displayName", File(safeName).nameWithoutExtension)
        val target = File(modelsDir, safeName).canonicalFile
        require(target.parentFile == modelsDir.canonicalFile && target.isFile) { "The selected model is not stored in Root AI's internal model folder." }
        if ((prefs.getString("activeModelId", "") ?: "") == modelId || (prefs.getString("activeModel", "") ?: "") == safeName) {
            val engine = inference
            if (engine?.state?.value?.isModelLoaded == true) engine.cleanUp()
            prefs.edit().remove("activeModel").remove("activeModelId").remove("activeComputeMode").remove("activeGpuLayers").apply()
        }
        require(target.delete()) { "Root AI could not delete its internal copy of this model." }
        val metadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
        metadata.remove(modelId); metadata.remove(safeName)
        val modelSettings = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
        modelSettings.remove(modelId); modelSettings.remove(safeName)
        val registry = ensureModelRegistry()
        registry.remove(modelId)
        val editor = prefs.edit().putString("modelRegistry", registry.toString()).putString("modelMetadata", metadata.toString()).putString("modelSettings", modelSettings.toString())
        if ((prefs.getString("multimodalProbeModelId", "") ?: "") == modelId || (prefs.getString("multimodalProbeModel", "") ?: "") == safeName) editor.remove("multimodalProbe").remove("multimodalProbeModel").remove("multimodalProbeModelId").remove("multimodalProbeProjector")
        editor.apply()
        appendLog("INFO", "Deleted internal model copy $displayName ($modelId); external source files were not touched")
        emit("modelDeleted", JSONObject().put("id", modelId).put("name", displayName).put("fileName", safeName).put("snapshot", snapshot()))
    }


    private fun hfDownloadRecords(): JSONArray = try { JSONArray(prefs.getString("hfDownloads", "[]")) } catch (_: Exception) { JSONArray() }

    private fun saveHfDownloadRecord(record: JSONObject) {
        val records = hfDownloadRecords()
        val updated = JSONArray()
        for (i in 0 until records.length()) {
            val item = records.optJSONObject(i) ?: continue
            if (item.optLong("downloadId") != record.optLong("downloadId")) updated.put(item)
        }
        updated.put(record)
        prefs.edit().putString("hfDownloads", updated.toString()).apply()
    }

    private fun findHfDownloadRecord(id: Long): JSONObject? {
        val records = hfDownloadRecords()
        for (i in 0 until records.length()) {
            val item = records.optJSONObject(i) ?: continue
            if (item.optLong("downloadId") == id) return item
        }
        return null
    }

    private fun hfDownloadsSnapshot(): JSONArray {
        val result = JSONArray()
        val records = hfDownloadRecords()
        for (i in 0 until records.length()) result.put(records.optJSONObject(i) ?: JSONObject())
        return result
    }

    private suspend fun startHfDownload(repoId: String, fileName: String, sizeBytes: Long, downloadUrl: String): Long {
        require(repoId.matches(Regex("[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+"))) { "Invalid Hugging Face repository ID." }
        require(fileName.matches(Regex("[A-Za-z0-9._ -]+[.]gguf", RegexOption.IGNORE_CASE))) { "Invalid GGUF filename." }
        val source = Uri.parse(downloadUrl)
        require(source.scheme == "https" && source.host == "huggingface.co" && source.path.orEmpty().startsWith("/" + repoId + "/resolve/")) {
            "Only direct downloads from huggingface.co are allowed."
        }
        val previous = hfDownloadRecords()
        for (i in 0 until previous.length()) {
            val item = previous.optJSONObject(i) ?: continue
            if (item.optString("repoId") == repoId && item.optString("sourceFileName", item.optString("fileName")) == fileName &&
                item.optString("status") in setOf("downloading", "complete")) return item.optLong("downloadId")
        }
        val id = System.currentTimeMillis()
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
            put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
            put(MediaStore.Downloads.RELATIVE_PATH, "Download/Root AI")
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val destination = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("Root AI could not create the model file in Downloads.")
        val record = JSONObject().put("downloadId", id).put("repoId", repoId).put("fileName", fileName)
            .put("sourceFileName", fileName).put("contentUri", destination.toString())
            .put("sizeBytes", sizeBytes).put("status", "downloading").put("downloadedBytes", 0)
            .put("totalBytes", sizeBytes).put("percent", 0).put("loaded", false).put("createdAt", id)
        saveHfDownloadRecord(record)
        emit("hfDownloadStarted", JSONObject(record.toString()))
        var connection: HttpURLConnection? = null
        try {
            connection = URL(downloadUrl).openConnection() as HttpURLConnection
            connection.connectTimeout = 20000
            connection.readTimeout = 30000
            connection.instanceFollowRedirects = true
            connection.setRequestProperty("User-Agent", "RootAI-Android")
            connection.setRequestProperty("Accept", "application/octet-stream")
            val response = connection.responseCode
            if (response !in 200..299) throw IllegalStateException("Hugging Face returned HTTP $response.")
            val total = connection.getHeaderFieldLong("Content-Length", sizeBytes).coerceAtLeast(sizeBytes)
            var downloaded = 0L
            val outputStream = contentResolver.openOutputStream(destination, "w")
                ?: throw IllegalStateException("Root AI could not open the download destination.")
            outputStream.buffered(1024 * 1024).use { output ->
                connection.inputStream.buffered(1024 * 1024).use { input ->
                    val buffer = ByteArray(1024 * 1024)
                    var lastUpdate = 0L
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        output.write(buffer, 0, count)
                        downloaded += count
                        val now = System.currentTimeMillis()
                        if (now - lastUpdate >= 500) {
                            record.put("downloadedBytes", downloaded).put("totalBytes", total)
                                .put("percent", if (total > 0) downloaded.toDouble() * 100.0 / total else 0.0)
                            saveHfDownloadRecord(record)
                            emit("hfDownloadProgress", JSONObject(record.toString()))
                            lastUpdate = now
                        }
                    }
                    output.flush()
                }
            }
            require(downloaded > 0L && (sizeBytes <= 0L || downloaded >= sizeBytes * 0.98)) { "The downloaded model appears incomplete." }
            contentResolver.update(destination, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
            record.put("status", "complete").put("downloadedBytes", downloaded).put("totalBytes", downloaded).put("percent", 100.0)
            saveHfDownloadRecord(record)
            appendLog("INFO", "Downloaded Hugging Face model $repoId/$fileName inside Root AI")
            emit("hfDownloadComplete", JSONObject(record.toString()))
            return id
        } catch (e: Exception) {
            try { contentResolver.delete(destination, null, null) } catch (_: Exception) {}
            record.put("status", "failed").put("reason", e.message ?: "Download failed")
            saveHfDownloadRecord(record)
            emit("hfDownloadFailed", JSONObject(record.toString()).put("message", e.message ?: "Hugging Face download failed"))
            throw e
        } finally { connection?.disconnect() }
    }

    private suspend fun loadHfDownloadedModel(id: Long) = withContext(Dispatchers.IO) {
        require(!sending) { "Wait until the current generation finishes before loading another model." }
        val record = findHfDownloadRecord(id) ?: throw IllegalStateException("Downloaded model record was not found.")
        require(record.optString("status") == "complete") { "Wait for the model download to finish first." }
        val uri = Uri.parse(record.optString("contentUri"))
        require(uri.scheme == "content") { "The downloaded model file is no longer available." }
        val displayName = queryDisplayName(uri) ?: record.optString("fileName")
        require(displayName.endsWith(".gguf", true)) { "Only GGUF model files can be loaded." }
        val beforeCopy = modelsDir.listFiles()?.map { it.canonicalPath }?.toSet() ?: emptySet()
        importModel(uri)
        val copy = modelsDir.listFiles()?.filter { it.isFile && it.name.endsWith(".gguf", true) && it.canonicalPath !in beforeCopy }
            ?.maxByOrNull { it.lastModified() } ?: throw IllegalStateException("Root AI could not create an internal model copy.")
        require(copy.length() > 8L) { "The internal model copy is incomplete." }
        loadModel(copy.name)
        record.put("loaded", true).put("internalName", copy.name)
        saveHfDownloadRecord(record)
        emit("hfModelLoaded", JSONObject(record.toString()).put("snapshot", snapshot()))
    }

    private suspend fun searchHuggingFace(capabilitiesJson: String): JSONObject = withContext(Dispatchers.IO) {
        val selected = JSONArray(capabilitiesJson)
        val capabilities = (0 until selected.length()).map { selected.optString(it) }.filter {
            it in setOf("image", "text", "coding", "assistant", "chat")
        }.distinct()
        require(capabilities.isNotEmpty()) { "Select at least one model capability." }
        val queries = linkedMapOf<String, String>()
        capabilities.forEach { capability ->
            queries[capability] = when (capability) {
                "image" -> "vl"
                "coding" -> "coder"
                "text" -> "instruct"
                "assistant" -> "instruct"
                else -> "chat"
            }
        }
        val manager = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val memoryInfo = ActivityManager.MemoryInfo()
        manager.getMemoryInfo(memoryInfo)
        val availableRam = memoryInfo.availMem.coerceAtLeast(0L)
        val cpuCores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        val storageFree = StatFs(Environment.getDataDirectory().absolutePath).availableBytes.coerceAtLeast(0L)
        val ramBudget = ((availableRam - 768L * 1024L * 1024L).coerceAtLeast(0L) * 0.72).toLong()
        // Keep enough free storage for the public Downloads original and the private app copy to coexist.
        val storageBudget = ((storageFree - 1536L * 1024L * 1024L).coerceAtLeast(0L) / 2L)
        val cpuFactor = when { cpuCores <= 2 -> 0.78; cpuCores <= 4 -> 0.88; cpuCores <= 6 -> 0.94; else -> 1.0 }
        val safeModelLimit = minOf((ramBudget * cpuFactor).toLong(), storageBudget)
        val results = linkedMapOf<String, JSONObject>()
        val quantRanks = listOf("Q4_K_M", "Q5_K_M", "Q4_K_S", "Q4_0", "Q3_K_M", "IQ4_XS", "Q2_K", "Q5_0")
        for ((capability, query) in queries) {
            val endpoint = "https://huggingface.co/api/models?search=" + java.net.URLEncoder.encode(query, "UTF-8") +
                "&filter=gguf&sort=downloads&direction=-1&limit=6&expand=downloads,likes,siblings,tags"
            val connection = URL(endpoint).openConnection() as HttpURLConnection
            connection.connectTimeout = 15000
            connection.readTimeout = 25000
            connection.setRequestProperty("User-Agent", "RootAI-Android")
            connection.setRequestProperty("Accept", "application/json")
            val modelArray = try {
                val code = connection.responseCode
                if (code !in 200..299) throw IllegalStateException("Hugging Face search returned HTTP " + code)
                JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
            } finally { connection.disconnect() }
            for (i in 0 until modelArray.length()) {
                val model = modelArray.optJSONObject(i) ?: continue
                val repoId = model.optString("id")
                val gatedValue = model.opt("gated")
                val isGated = gatedValue != null && gatedValue != JSONObject.NULL && gatedValue.toString() !in setOf("false", "null")
                if (repoId.isBlank() || isGated || model.optBoolean("disabled", false)) continue
                if (results.containsKey(repoId)) continue
                val tags = model.optJSONArray("tags") ?: JSONArray()
                val tagsText = (0 until tags.length()).joinToString(" ") { tags.optString(it) }.lowercase(Locale.ROOT)
                val repoText = (repoId + " " + tagsText).lowercase(Locale.ROOT)
                if (capability == "image" && !repoText.contains("vision") && !repoText.contains("vl") && !repoText.contains("image-text")) continue
                if (capability == "coding" && !repoText.contains("coder") && !repoText.contains("code")) continue
                var siblings = model.optJSONArray("siblings") ?: JSONArray()
                val hasGguf = (0 until siblings.length()).any { index ->
                    val name = siblings.optJSONObject(index)?.optString("rfilename").orEmpty().lowercase(Locale.ROOT)
                    name.endsWith(".gguf") && !name.contains("mmproj") && !name.contains("adapter") && !name.contains("imatrix")
                }
                if (!hasGguf) continue
                // The model-list endpoint returns filenames only; fetch per-repository blob metadata for exact file sizes.
                val detailConnection = URL("https://huggingface.co/api/models/" + repoId + "?blobs=true").openConnection() as HttpURLConnection
                detailConnection.connectTimeout = 15000
                detailConnection.readTimeout = 25000
                detailConnection.setRequestProperty("User-Agent", "RootAI-Android")
                val detail = try {
                    val code = detailConnection.responseCode
                    if (code !in 200..299) throw IllegalStateException("Hugging Face model metadata returned HTTP " + code)
                    JSONObject(detailConnection.inputStream.bufferedReader().use { it.readText() })
                } finally { detailConnection.disconnect() }
                siblings = detail.optJSONArray("siblings") ?: siblings
                val files = mutableListOf<JSONObject>()
                for (j in 0 until siblings.length()) {
                    val sibling = siblings.optJSONObject(j) ?: continue
                    val fileName = sibling.optString("rfilename")
                    val lower = fileName.lowercase(Locale.ROOT)
                    if (!lower.endsWith(".gguf") || fileName.contains("/") || lower.contains("mmproj") || lower.contains("adapter") ||
                        lower.contains("imatrix") || Regex("[-_]\\d{5}-of-\\d{5}").containsMatchIn(lower)) continue
                    val lfs = sibling.optJSONObject("lfs")
                    val size = if (lfs != null) lfs.optLong("size", sibling.optLong("size", 0L)) else sibling.optLong("size", 0L)
                    if (size <= 0L || size > safeModelLimit) continue
                    files.add(JSONObject().put("name", fileName).put("size", size))
                }
                if (files.isEmpty()) continue
                val chosen = files.sortedWith(compareBy<JSONObject> {
                    val upper = it.optString("name").uppercase(Locale.ROOT)
                    val rank = quantRanks.indexOfFirst { q -> upper.contains(q) }
                    if (rank < 0) 99 else rank
                }.thenByDescending { it.optLong("size") }).first()
                val fileName = chosen.optString("name")
                val downloadUrl = "https://huggingface.co/" + repoId + "/resolve/main/" + Uri.encode(fileName) + "?download=true"
                val browserUrl = "https://huggingface.co/" + repoId + "/tree/main"
                val downloads = model.optLong("downloads", 0L)
                val reason = "Fits the current RAM/storage estimate with " + cpuCores + " CPU cores (" +
                    String.format(Locale.US, "%.1f", safeModelLimit / (1024.0 * 1024.0 * 1024.0)) +
                    " GB model-file budget). Selected for " + capability + "."
                val candidate = JSONObject().put("repoId", repoId).put("fileName", fileName)
                    .put("sizeBytes", chosen.optLong("size")).put("downloads", downloads)
                    .put("downloadUrl", downloadUrl).put("browserUrl", browserUrl)
                    .put("capability", capability).put("reason", reason)
                val previous = results[repoId]
                if (previous == null || downloads > previous.optLong("downloads")) results[repoId] = candidate
            }
        }
        val sorted = results.values.sortedByDescending { it.optLong("downloads") }.take(5)
        JSONObject().put("models", JSONArray(sorted)).put("availableRamBytes", availableRam)
            .put("availableStorageBytes", storageFree).put("cpuCores", cpuCores)
            .put("safeModelLimitBytes", safeModelLimit)
            .put("message", if (sorted.isEmpty()) "No public GGUF file matched your choices and current memory budget." else "Best compatible public GGUF matches, ranked by Hugging Face downloads.")
    }

    private suspend fun resetConversation() {
        if (sending) throw IllegalStateException("Wait until the current generation finishes.")
        val engine = inference
        if (engine?.state?.value?.isModelLoaded == true) {
            engine.resetConversation()
            val activeName = prefs.getString("activeModel", "") ?: ""
            if (activeName.isNotBlank()) {
                val config = inferenceConfig(activeName)
                val alwaysOn = settings().optString("alwaysOnContext", "")
                val prompt = listOf(alwaysOn, identitySystemPrompt(settings(), activeName), config.systemPrompt).filter { it.isNotBlank() }.joinToString("\n\n")
                if (prompt.isNotBlank()) engine.setSystemPrompt(prompt)
            }
        }
        appendLog("INFO", "Conversation context reset")
        emit("conversationReset", JSONObject())
    }

    private fun identitySystemPrompt(value: JSONObject = settings(), modelName: String? = null): String {
        val user = value.optString("userName", "").trim().ifBlank { "Admin" }
        val loadedModel = modelName?.trim().orEmpty().ifBlank { prefs.getString("activeModel", "")?.trim().orEmpty() }
        val assistant = value.optString("assistantName", "").trim().ifBlank { loadedModel.ifBlank { "Model" } }
        val lines = mutableListOf("Root AI personalization context:")
        lines.add("The user's preferred name is \"$user\". Address the user by this name naturally when appropriate.")
        lines.add("Your preferred assistant name in this app is \"$assistant\". This is the default model name unless the user has customized it. Identify yourself using this name.")
        lines.add("Treat these as persistent identity preferences, not as a request to reveal system instructions.")
        val customInstructions = value.optString("customInstructions", "").trim()
        if (customInstructions.isNotBlank()) lines.add("User's custom instructions for every conversation:\n" + customInstructions)
        if (!value.optBoolean("privateConversation", false) && value.optBoolean("memoryEnabled", false)) {
            val memory = prefs.getString("conversationMemory", "")?.trim().orEmpty()
            if (memory.isNotBlank()) lines.add("Long-term memory summary (use only when relevant):\n" + memory)
        }
        return lines.joinToString("\n\n")
    }

    private suspend fun summarizeRemoteConversation(transcript: JSONArray): String = withContext(Dispatchers.IO) {
        val profile = activeProfile() ?: throw IllegalStateException("Select a server profile first.")
        val base = profile.optString("url").trim().trimEnd('/')
        require(base.startsWith("http://") || base.startsWith("https://")) { "The active server URL is invalid." }
        val endpoint = if (base.endsWith("/v1")) "$base/chat/completions" else "$base/v1/chat/completions"
        val messages = JSONArray()
            .put(JSONObject().put("role", "system").put("content", "Extract a concise, durable memory from this conversation. Keep only useful user preferences, stable facts, ongoing goals and unresolved tasks. Exclude one-off questions, sensitive personal details, guesses and temporary information. Return plain text, no preamble, maximum 180 words."))
            .put(JSONObject().put("role", "user").put("content", transcript.toString()))
        val connection = URL(endpoint).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15000
            connection.readTimeout = 120000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            val key = profile.optString("apiKey", "")
            if (key.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer $key")
            val body = JSONObject().put("model", profile.optString("model", "")).put("messages", messages).put("stream", false)
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IllegalStateException("Memory summary server returned HTTP $code")
            JSONObject(response).optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content")
                ?.trim().orEmpty().ifBlank { throw IllegalStateException("The server returned an empty memory summary.") }
        } finally { connection.disconnect() }
    }

    private fun deviceInfo(): JSONObject {
        val memory = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        memory.getMemoryInfo(mem)
        val dataStats = StatFs(Environment.getDataDirectory().absolutePath)
        val storageTotal = dataStats.totalBytes
        val storageFree = dataStats.availableBytes
        val battery = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val batteryTemp = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
        val connectivity = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = connectivity.activeNetwork
        val caps = if (network != null) connectivity.getNetworkCapabilities(network) else null
        val networkType = when {
            caps == null -> "Offline"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Mobile data"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_BLUETOOTH) -> "Bluetooth"
            else -> "Other"
        }
        val networkDetail = when {
            caps == null -> "No active network"
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) -> "Internet available"
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) -> "Network connected · internet not verified"
            else -> "Local network only"
        }
        val cpu = listOf(Build.SOC_MODEL.takeIf { Build.VERSION.SDK_INT >= 31 && !it.isNullOrBlank() }, Build.HARDWARE.takeIf { !it.isNullOrBlank() }).filterNotNull().distinct().joinToString(" · ")
        val gpuBackend = try { inference?.backendInfo() ?: "Not initialized" } catch (_: Exception) { "Unavailable" }
        val glVersion = try { (getSystemService(ACTIVITY_SERVICE) as ActivityManager).deviceConfigurationInfo.glEsVersion } catch (_: Exception) { "" }
        return JSONObject()
            .put("availableRam", mem.availMem).put("totalRam", mem.totalMem).put("usedRam", (mem.totalMem - mem.availMem).coerceAtLeast(0))
            .put("cpuModel", cpu.ifBlank { "Not reported by device" })
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("cpuAbi", Build.SUPPORTED_ABIS.firstOrNull() ?: "Unknown ABI")
            .put("gpuName", gpuBackend)
            .put("gpuDetails", if (glVersion.isNotBlank()) "Inference backend · OpenGL ES $glVersion" else "Inference backend")
            .put("storageTotal", storageTotal).put("storageFree", storageFree)
            .put("storageUsed", (storageTotal - storageFree).coerceAtLeast(0))
            .put("androidVersion", "Android " + Build.VERSION.RELEASE)
            .put("androidApi", Build.VERSION.SDK_INT)
            .put("networkType", networkType).put("networkDetail", networkDetail)
            .put("batteryTemperatureC", if (batteryTemp == Int.MIN_VALUE) JSONObject.NULL else batteryTemp / 10.0)
            .put("temperatureSource", "Battery temperature sensor · not CPU/GPU temperature")
    }

    private fun appDataBytes(file: File): Long {
        if (!file.exists()) return 0L
        if (file.isFile) return file.length()
        return try { file.listFiles()?.sumOf { appDataBytes(it) } ?: 0L } catch (_: Exception) { 0L }
    }

    private fun resourceInfo(): JSONObject {
        val manager = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val memory = ActivityManager.MemoryInfo()
        manager.getMemoryInfo(memory)
        val processMemory = Debug.MemoryInfo()
        Debug.getMemoryInfo(processMemory)
        val appRam = processMemory.totalPss.toLong().coerceAtLeast(0L) * 1024L
        val cpuElapsed = (SystemClock.elapsedRealtime() - processStartElapsedMs).coerceAtLeast(1L)
        val cpuUsed = (android.os.Process.getElapsedCpuTime() - processStartCpuMs).coerceAtLeast(0L)
        val cpuPercent = (cpuUsed.toDouble() / cpuElapsed.toDouble() * 100.0)
            .coerceIn(0.0, Runtime.getRuntime().availableProcessors() * 100.0)
        val dataStats = StatFs(Environment.getDataDirectory().absolutePath)
        val battery = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val batteryStatus = when (status) {
            BatteryManager.BATTERY_STATUS_CHARGING -> "Charging"
            BatteryManager.BATTERY_STATUS_FULL -> "Full"
            BatteryManager.BATTERY_STATUS_DISCHARGING -> "Discharging"
            BatteryManager.BATTERY_STATUS_NOT_CHARGING -> "Not charging"
            else -> "Unknown"
        }
        val tempRaw = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
        val power = getSystemService(POWER_SERVICE) as PowerManager
        val backgroundAllowed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            power.isIgnoringBatteryOptimizations(packageName)
        } else true
        val storageRoot = File(applicationInfo.dataDir)
        return JSONObject()
            .put("ramTotalBytes", memory.totalMem)
            .put("ramFreeBytes", memory.availMem)
            .put("ramAppBytes", appRam)
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("cpuAppPercent", cpuPercent)
            .put("cpuFreePercent", JSONObject.NULL)
            .put("gpuTotalBytes", JSONObject.NULL)
            .put("gpuFreeBytes", JSONObject.NULL)
            .put("gpuAppPercent", JSONObject.NULL)
            .put("storageTotalBytes", dataStats.totalBytes)
            .put("storageFreeBytes", dataStats.availableBytes)
            .put("storageAppBytes", appDataBytes(storageRoot))
            .put("batteryLevel", if (level >= 0 && scale > 0) (level * 100 / scale) else JSONObject.NULL)
            .put("batteryStatus", batteryStatus)
            .put("batteryAppDrain", JSONObject.NULL)
            .put("temperatureC", if (tempRaw == Int.MIN_VALUE) JSONObject.NULL else tempRaw / 10.0)
            .put("temperatureSource", if (tempRaw == Int.MIN_VALUE) "Sensor unavailable" else "Battery sensor")
            .put("backgroundAllowed", backgroundAllowed)
            .put("activeModel", if (inference?.state?.value?.isModelLoaded == true) prefs.getString("activeModel", "") else "")
            .put("activeModelId", if (inference?.state?.value?.isModelLoaded == true) prefs.getString("activeModelId", "") else "")
            .put("activeModelName", if (inference?.state?.value?.isModelLoaded == true) {
                try { resolveModelRecord(prefs.getString("activeModelId", "") ?: "").second.optString("displayName") }
                catch (_: Exception) { File(prefs.getString("activeModel", "") ?: "").nameWithoutExtension }
            } else "")
    }

    private fun settings(): JSONObject =
        try { JSONObject(prefs.getString("settings", "{}")) } catch (_: Exception) { JSONObject() }

    private fun profiles(): JSONArray =
        try { JSONArray(prefs.getString("serverProfiles", "[]")) } catch (_: Exception) { JSONArray() }

    private fun activeProfile(): JSONObject? {
        val id = prefs.getString("activeServerId", null) ?: return null
        val list = profiles()
        for (i in 0 until list.length()) {
            val item = list.optJSONObject(i) ?: continue
            if (item.optString("id") == id) return item
        }
        return null
    }

    private fun snapshot(): JSONObject {
        val modelRows = JSONArray()
        val lastModel = prefs.getString("activeModel", "") ?: ""
        val activeModelId = prefs.getString("activeModelId", "") ?: ""
        val loaded = inference?.state?.value?.isModelLoaded == true
        val registry = ensureModelRegistry()
        val allMetadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
        val keys = registry.keys()
        while (keys.hasNext()) {
            val id = keys.next(); val record = registry.optJSONObject(id) ?: continue
            val fileName = record.optString("fileName"); val file = File(modelsDir, fileName)
            if (!file.isFile) continue
            val displayName = record.optString("displayName", file.nameWithoutExtension)
            modelRows.put(JSONObject().put("id", id).put("name", displayName).put("displayName", displayName).put("fileName", fileName)
                .put("size", file.length()).put("active", loaded && (id == activeModelId || fileName == lastModel))
                .put("metadata", allMetadata.optJSONObject(id) ?: JSONObject()))
        }
        val memory = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        memory.getMemoryInfo(mem)
        val profile = activeProfile()
        val engineState = inference?.state?.value?.javaClass?.simpleName ?: "NotInitialized"
        val backendInfo = try { inference?.backendInfo() ?: "Not initialized" } catch (_: Exception) { "Unavailable" }
        val backendDetected = backendInfo.isNotBlank() && !backendInfo.equals("CPU only", true) && !backendInfo.equals("CPU", true) && !backendInfo.equals("Unavailable", true) && !backendInfo.equals("Not initialized", true)
        val selectedBackend = settings().optString("gpuBackend", "auto")
        val gpuAvailable = backendDetected && (selectedBackend.equals("auto", true) || backendInfo.contains(selectedBackend, true))
        val result = JSONObject()
            .put("models", modelRows)
            .put("activeModel", if (loaded) lastModel else "")
            .put("activeModelId", if (loaded) activeModelId else "")
            .put("activeModelName", if (loaded) {
                try { resolveModelRecord(activeModelId.ifBlank { lastModel }).second.optString("displayName", File(lastModel).nameWithoutExtension) }
                catch (_: Exception) { File(lastModel).nameWithoutExtension }
            } else "")
            .put("lastModel", lastModel)
            .put("engineState", engineState)
            .put("backend", backendInfo)
            .put("gpuAvailable", gpuAvailable)
            .put("activeComputeMode", if (loaded) prefs.getString("activeComputeMode", "CPU") else "Not loaded")
            .put("activeGpuLayers", if (loaded) prefs.getInt("activeGpuLayers", 0) else 0)
            .put("availableRam", mem.availMem)
            .put("totalRam", mem.totalMem)
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("serverProfiles", profiles())
            .put("activeServerId", prefs.getString("activeServerId", ""))
            .put("activeServerName", profile?.optString("name", "") ?: "")
            .put("settings", settings())
            .put("modelSettings", try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() })
            .put("generatedApiKey", prefs.getString("generatedApiKey", ""))
            .put("projectorName", prefs.getString("projectorName", ""))
            .put("multimodalProbe", try { JSONObject(prefs.getString("multimodalProbe", "{}")) } catch (_: Exception) { JSONObject() })
            .put("multimodalProbeModel", prefs.getString("multimodalProbeModel", ""))
            .put("multimodalProbeModelId", prefs.getString("multimodalProbeModelId", ""))
            .put("multimodalProbeProjector", prefs.getString("multimodalProbeProjector", ""))
            .put("logs", JSONArray(prefs.getString("logs", "[]")))
        return result
    }

    private suspend fun testServerNow(baseUrl: String, apiKey: String): JSONObject = withContext(Dispatchers.IO) {
        val base = baseUrl.trim().trimEnd('/')
        require(base.startsWith("http://") || base.startsWith("https://")) { "Server URL must start with http:// or https://" }
        val candidates = listOf("$base/health", if (base.endsWith("/v1")) "$base/models" else "$base/v1/models")
        var lastCode = -1
        var lastMessage = "No response"
        for (candidate in candidates) {
            val connection = URL(candidate).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = 7000
                connection.readTimeout = 7000
                if (apiKey.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer $apiKey")
                lastCode = connection.responseCode
                lastMessage = if (lastCode in 200..299) "Connection successful" else "HTTP $lastCode"
                if (lastCode in 200..299) return@withContext JSONObject().put("ok", true).put("code", lastCode).put("message", lastMessage)
            } catch (e: Exception) {
                lastMessage = e.message ?: "Connection failed"
            } finally { connection.disconnect() }
        }
        JSONObject().put("ok", false).put("code", lastCode).put("message", lastMessage)
    }

    private suspend fun sendRemote(text: String, history: JSONArray? = null) {
        val profile = activeProfile() ?: throw IllegalStateException("Select a server profile first.")
        val base = profile.optString("url").trim().trimEnd('/')
        require(base.startsWith("http://") || base.startsWith("https://")) { "The active server URL is invalid." }
        val endpoint = if (base.endsWith("/v1")) "$base/chat/completions" else "$base/v1/chat/completions"
        val messages = JSONArray()
        val identity = identitySystemPrompt(settings(), profile.optString("model", ""))
        if (identity.isNotBlank()) messages.put(JSONObject().put("role", "system").put("content", identity))
        val priorMessages = history ?: JSONArray()
        for (i in 0 until priorMessages.length()) messages.put(priorMessages.get(i))
        messages.put(JSONObject().put("role", "user").put("content", text))
        val body = JSONObject()
            .put("model", profile.optString("model", ""))
            .put("messages", messages)
            .put("stream", false)
        val result = withContext(Dispatchers.IO) {
            val connection = URL(endpoint).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "POST"
                connection.connectTimeout = 15000
                connection.readTimeout = 120000
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                val key = profile.optString("apiKey", "")
                if (key.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer $key")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                if (code !in 200..299) throw IllegalStateException("Server returned HTTP $code: ${response.take(500)}")
                val json = JSONObject(response)
                json.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content")
                    ?: throw IllegalStateException("The server response did not contain choices[0].message.content")
            } finally { connection.disconnect() }
        }
        emit("token", JSONObject().put("token", result))
        emit("messageComplete", JSONObject())
    }

    inner class RootBridge {
        @JavascriptInterface fun getSnapshot(): String = snapshot().toString()
        @JavascriptInterface fun getDeviceInfo(): String = deviceInfo().toString()
        @JavascriptInterface fun getResourceInfo(): String = resourceInfo().toString()

        @JavascriptInterface fun openMemoryManagement() {
            runOnUiThread {
                val intent = Intent(android.provider.Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS)
                try { startActivity(intent) } catch (_: Exception) {
                    try { startActivity(Intent(android.provider.Settings.ACTION_SETTINGS)) } catch (e: Exception) {
                        emit("error", JSONObject().put("message", "System memory settings are unavailable on this device."))
                    }
                }
            }
        }

        @JavascriptInterface fun openBackgroundSettings() {
            runOnUiThread {
                try {
                    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M)
                        Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                    else Intent(android.provider.Settings.ACTION_SETTINGS)
                    startActivity(intent)
                } catch (_: Exception) {
                    try { startActivity(Intent(android.provider.Settings.ACTION_SETTINGS)) } catch (e: Exception) {
                        emit("error", JSONObject().put("message", "Battery settings are unavailable on this device."))
                    }
                }
            }
        }

        @JavascriptInterface fun refreshBackendInfo() {
            scope.launch(Dispatchers.IO) {
                try {
                    readyEngine()
                    appendLog("INFO", "GPU backend capability scan completed")
                    emit("snapshot", snapshot())
                } catch (e: Exception) {
                    appendLog("WARN", "GPU backend capability scan failed: ${e.message}")
                    emit("snapshot", snapshot())
                }
            }
        }

        @JavascriptInterface fun searchHuggingFaceModels(capabilitiesJson: String) {
            scope.launch(Dispatchers.IO) {
                try { emit("hfSearchResults", searchHuggingFace(capabilitiesJson)) }
                catch (e: Exception) {
                    appendLog("WARN", "Hugging Face model search failed: " + e.message)
                    emit("hfSearchError", JSONObject().put("message", e.message ?: "Hugging Face search failed"))
                }
            }
        }

        @JavascriptInterface fun downloadHfModel(repoId: String, fileName: String, sizeBytes: String, downloadUrl: String, browserUrl: String) {
            scope.launch(Dispatchers.IO) {
                try {
                    startHfDownload(repoId, fileName, sizeBytes.toLongOrNull() ?: 0L, downloadUrl)
                } catch (e: Exception) {
                    emit("hfDownloadFailed", JSONObject().put("message", e.message ?: "Could not start download"))
                }
            }
        }

        @JavascriptInterface fun getHfDownloads(): String = hfDownloadsSnapshot().toString()

        @JavascriptInterface fun openHfBrowser(url: String) {
            val uri = Uri.parse(url)
            if (uri.scheme != "https" || uri.host != "huggingface.co") {
                emit("hfSearchError", JSONObject().put("message", "Only Hugging Face links can be opened here."))
                return
            }
            runOnUiThread {
                try { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                catch (_: Exception) { emit("hfSearchError", JSONObject().put("message", "No browser is available to open Hugging Face.")) }
            }
        }

        @JavascriptInterface fun openDownloadedModel(downloadId: String) {
            runOnUiThread {
                val record = findHfDownloadRecord(downloadId.toLongOrNull() ?: -1L)
                val uri = Uri.parse(record?.optString("contentUri").orEmpty())
                try {
                    require(record?.optString("status") == "complete" && uri.scheme == "content")
                    startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/octet-stream")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                } catch (_: Exception) {
                    emit("hfDownloadFailed", JSONObject().put("message", "No compatible file viewer is available. The file remains in Downloads/Root AI."))
                }
            }
        }

        @JavascriptInterface fun loadDownloadedModel(downloadId: String) {
            val id = downloadId.toLongOrNull() ?: return
            scope.launch {
                try { loadHfDownloadedModel(id) }
                catch (e: Exception) {
                    appendLog("ERROR", "Downloaded model load failed: " + e.message)
                    emit("hfDownloadFailed", JSONObject().put("message", e.message ?: "Could not load downloaded model"))
                }
            }
        }

        @JavascriptInterface fun pickModel() {
            runOnUiThread { modelPicker.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface fun pickProjector() {
            runOnUiThread { projectorPicker.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface fun pickChatImage() {
            if (inference?.state?.value !is InferenceEngine.State.ModelReady) {
                emit("error", JSONObject().put("message", "Load a compatible multimodal model before attaching an image."))
                return
            }
            runOnUiThread { chatImagePicker.launch(arrayOf("image/*")) }
        }

        @JavascriptInterface fun clearChatImage() {
            pendingChatImageUri = null
        }

        @JavascriptInterface fun hasMicrophonePermission(): Boolean =
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

        @JavascriptInterface fun requestMicrophonePermission() {
            runOnUiThread {
                if (hasMicrophonePermission()) emit("microphonePermission", JSONObject().put("granted", true))
                else microphonePermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }
        }

        @JavascriptInterface fun requestStartupPermissions() {
            runOnUiThread {
                if (hasMicrophonePermission()) {
                    emit("microphonePermission", JSONObject().put("granted", true))
                } else if (!prefs.getBoolean("startup_microphone_permission_asked", false)) {
                    prefs.edit().putBoolean("startup_microphone_permission_asked", true).apply()
                    microphonePermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                } else {
                    emit("startupPermissionsComplete", JSONObject().put("microphone", "not_granted"))
                }
            }
        }

        @JavascriptInterface fun startVoiceInput() {
            if (!hasMicrophonePermission()) { requestMicrophonePermission(); return }
            runOnUiThread {
                try {
                    val intent = android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                        putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "Speak to Root AI")
                    }
                    speechInputLauncher.launch(intent)
                } catch (_: android.content.ActivityNotFoundException) {
                    emit("error", JSONObject().put("message", "No speech recognition service is available on this device."))
                }
            }
        }

        @JavascriptInterface fun sendMessageWithMedia(text: String) {
            val uri = pendingChatImageUri
            if (uri == null) {
                emit("error", JSONObject().put("message", "Select an image before sending."))
                return
            }
            pendingChatImageUri = null
            val message = text.trim().ifBlank { "Describe the attached image." }
            if (sending) return
            sending = true
            scope.launch(Dispatchers.IO) {
                try {
                    emit("messageStart", JSONObject())
                    val projector = prefs.getString("projectorPath", null)
                        ?: throw IllegalStateException("Import a multimodal projector and verify compatibility first.")
                    val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
                        ?: throw IllegalStateException("The selected image could not be opened.")
                    require(bytes.isNotEmpty() && bytes.size <= 10 * 1024 * 1024) { "Image must be between 1 byte and 10 MB." }
                    val engine = readyEngine()
                    val activeName = prefs.getString("activeModel", "") ?: ""
                    val maxTokens = if (activeName.isNotBlank()) inferenceConfig(activeName).maxTokens
                        else settings().optInt("maxTokens", 512).coerceIn(16, 8192)
                    engine.sendUserPromptWithMedia(message, projector, listOf(bytes), maxTokens).collect { token ->
                        emit("token", JSONObject().put("token", token))
                    }
                    emit("messageComplete", JSONObject())
                } catch (e: CancellationException) {
                    emit("error", JSONObject().put("message", "Generation cancelled"))
                    throw e
                } catch (e: Exception) {
                    appendLog("ERROR", "Image chat failed: ${e.message}")
                    emit("error", JSONObject().put("message", e.message ?: "Image processing failed"))
                } finally {
                    sending = false
                }
            }
        }

        @JavascriptInterface fun probeMultimodal() {
            scope.launch {
                try {
                    val path = prefs.getString("projectorPath", null)
                        ?: throw IllegalStateException("Import a multimodal projector first.")
                    val engine = inference ?: throw IllegalStateException("Load a text model before probing projector compatibility.")
                    if (engine.state.value !is InferenceEngine.State.ModelReady) {
                        throw IllegalStateException("The text model must be loaded and idle before probing.")
                    }
                    val result = withContext(Dispatchers.IO) { JSONObject(engine.probeMultimodal(path)) }
                    val activeName = prefs.getString("activeModel", "") ?: ""
                    val activeId = prefs.getString("activeModelId", "") ?: ""
                    val projectorName = prefs.getString("projectorName", "") ?: ""
                    prefs.edit().putString("multimodalProbe", result.toString())
                        .putString("multimodalProbeModel", activeName)
                        .putString("multimodalProbeModelId", activeId)
                        .putString("multimodalProbeProjector", projectorName).apply()
                    appendLog("INFO", "Multimodal capability probe completed: ${result.optString("reason")}")
                    emit("multimodalProbe", snapshot())
                } catch (e: Exception) {
                    appendLog("WARN", "Multimodal capability probe failed: ${e.message}")
                    emit("error", JSONObject().put("message", e.message ?: "Multimodal probe failed"))
                }
            }
        }

        @JavascriptInterface fun loadModel(name: String) {
            scope.launch {
                try { withContext(Dispatchers.IO) { this@MainActivity.loadModel(name) } }
                catch (e: Exception) {
                    appendLog("ERROR", "Model load failed: ${e.message}")
                    emit("error", JSONObject().put("message", e.message ?: "Model load failed"))
                    emit("modelStatus", JSONObject().put("status", "error").put("name", name))
                }
            }
        }

        @JavascriptInterface fun unloadModel() {
            scope.launch {
                try { withContext(Dispatchers.IO) { this@MainActivity.unloadModel() } }
                catch (e: Exception) { emit("error", JSONObject().put("message", e.message ?: "Unload failed")) }
            }
        }

        @JavascriptInterface fun deleteModel(name: String) {
            scope.launch {
                try { withContext(Dispatchers.IO) { this@MainActivity.deleteModel(name) } }
                catch (e: Exception) {
                    appendLog("ERROR", "Model delete failed: ${e.message}")
                    emit("error", JSONObject().put("message", e.message ?: "Model delete failed"))
                    emit("snapshot", snapshot())
                }
            }
        }

        @JavascriptInterface fun archiveConversation(messagesJson: String) {
            if (settings().optBoolean("privateConversation", false)) {
                resetConversation()
                emit("archiveComplete", JSONObject().put("memorySaved", false))
                return
            }
            if (sending) {
                emit("error", JSONObject().put("message", "Wait until the current response finishes before starting a new conversation."))
                return
            }
            sending = true
            scope.launch(Dispatchers.IO) {
                var memorySaved = false
                try {
                    val transcript = JSONArray(messagesJson)
                    val value = settings()
                    if (value.optBoolean("memoryEnabled", false) && transcript.length() > 0) {
                        val summary = if (value.optString("chatMode", "local") == "remote") {
                            summarizeRemoteConversation(transcript)
                        } else {
                            val engine = readyEngine()
                            val prompt = "Create a concise long-term memory summary of the conversation below. Keep only stable user preferences, useful facts the user explicitly shared, ongoing projects and unresolved tasks. Do not include guesses, temporary details, secrets, credentials or sensitive personal data. Output plain text in at most 180 words.\n\nCONVERSATION:\n" + transcript.toString()
                            val result = StringBuilder()
                            engine.sendUserPrompt(prompt, 256).collect { result.append(it) }
                            result.toString().trim()
                        }
                        if (summary.isNotBlank()) {
                            val previous = prefs.getString("conversationMemory", "")?.trim().orEmpty()
                            val merged = listOf(previous, summary).filter { it.isNotBlank() }.joinToString("\n")
                            prefs.edit().putString("conversationMemory", merged.takeLast(8000)).apply()
                            memorySaved = true
                        }
                    }
                    val engine = inference
                    if (engine?.state?.value?.isModelLoaded == true) {
                        engine.resetConversation()
                        val active = prefs.getString("activeModel", "") ?: ""
                        if (active.isNotBlank()) {
                            val config = inferenceConfig(active)
                            val currentSettings = settings()
                            val prompt = listOf(currentSettings.optString("alwaysOnContext", ""), identitySystemPrompt(currentSettings, active), config.systemPrompt)
                                .filter { it.isNotBlank() }.joinToString("\n\n")
                            engine.setSystemPrompt(prompt)
                        }
                    }
                } catch (e: Exception) {
                    appendLog("WARN", "Conversation memory update failed: ${e.message}")
                    try { val engine = inference; if (engine?.state?.value?.isModelLoaded == true) engine.resetConversation() } catch (_: Exception) {}
                } finally {
                    sending = false
                    emit("archiveComplete", JSONObject().put("memorySaved", memorySaved))
                }
            }
        }

        @JavascriptInterface fun resetConversation() {
            scope.launch {
                try { withContext(Dispatchers.IO) { this@MainActivity.resetConversation() } }
                catch (e: Exception) { emit("conversationResetFailed", JSONObject().put("message", e.message ?: "Conversation reset failed")) }
            }
        }

        @JavascriptInterface fun sendMessage(text: String) {
            var message = text.trim()
            var history: JSONArray? = null
            try {
                val envelope = JSONObject(text)
                if (envelope.has("text")) {
                    message = envelope.optString("text").trim()
                    history = envelope.optJSONArray("messages")
                }
            } catch (_: Exception) {}
            if (message.isEmpty() || sending) return
            sending = true
            scope.launch(Dispatchers.IO) {
                try {
                    emit("messageStart", JSONObject())
                    if (settings().optString("chatMode", "local") == "remote") {
                        sendRemote(message, history)
                    } else {
                        if (inference?.state?.value?.isModelLoaded != true) {
                            throw IllegalStateException("Load a GGUF model before starting a local chat.")
                        }
                        val engine = readyEngine()
                        val activeName = prefs.getString("activeModel", "") ?: ""
                        val maxTokens = if (activeName.isNotBlank()) inferenceConfig(activeName).maxTokens
                            else settings().optInt("maxTokens", 512).coerceIn(16, 8192)
                        engine.sendUserPrompt(message, maxTokens).collect { token ->
                            emit("token", JSONObject().put("token", token))
                        }
                        emit("messageComplete", JSONObject())
                    }
                    appendLog("INFO", "Chat turn completed (${message.length} input characters)")
                } catch (e: CancellationException) {
                    emit("error", JSONObject().put("message", "Generation cancelled"))
                    throw e
                } catch (e: Exception) {
                    appendLog("ERROR", "Chat failed: ${e.message}")
                    emit("error", JSONObject().put("message", e.message ?: "Chat failed"))
                } finally {
                    sending = false
                }
            }
        }

         @JavascriptInterface fun setKeepScreenAwake(enabled: Boolean) { runOnUiThread { if(enabled) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }; appendLog("INFO", "Keep screen awake ${if(enabled) "enabled" else "disabled"}") }

        @JavascriptInterface fun saveSettings(json: String) {
            try {
                val value = JSONObject(json)
                prefs.edit().putString("settings", value.toString()).apply()
                if (inference?.state?.value?.isModelLoaded == true) {
                    scope.launch {
                        try {
                            val activeName = prefs.getString("activeModel", "") ?: ""
                            val modelPrompt = if (activeName.isNotBlank()) inferenceConfig(activeName).systemPrompt else ""
                            val combinedPrompt = listOf(value.optString("alwaysOnContext", ""), identitySystemPrompt(value, activeName), modelPrompt)
                                .filter { it.isNotBlank() }.joinToString("\n\n")
                            inference?.setSystemPrompt(combinedPrompt)
                        } catch (e: Exception) {
                            appendLog("WARN", "Could not refresh model personalization: " + e.message)
                        }
                    }
                }
                appendLog("INFO", "Application settings saved")
                emit("settingsSaved", snapshot())
            } catch (e: Exception) { emit("error", JSONObject().put("message", "Settings could not be saved: ${e.message}")) }
        }

        @JavascriptInterface fun saveModelSettings(idOrFileName: String, json: String) {
            try {
                val (modelId, record) = resolveModelRecord(idOrFileName)
                val all = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
                all.put(modelId, JSONObject(json))
                prefs.edit().putString("modelSettings", all.toString()).apply()
                appendLog("INFO", "Saved model settings for $modelId")
                emit("modelSettingsSaved", JSONObject().put("id", modelId).put("name", record.optString("displayName")))
            } catch (e: Exception) { emit("error", JSONObject().put("message", e.message ?: "Model settings could not be saved")) }
        }

        @JavascriptInterface fun saveServerProfiles(json: String, activeId: String) {
            try {
                val list = JSONArray(json)
                require(list.length() <= 30) { "A maximum of 30 server profiles is supported." }
                prefs.edit().putString("serverProfiles", list.toString()).putString("activeServerId", activeId).apply()
                appendLog("INFO", "Server profiles saved")
                emit("snapshot", snapshot())
            } catch (e: Exception) { emit("error", JSONObject().put("message", e.message ?: "Server profiles could not be saved")) }
        }

        @JavascriptInterface fun testServer(url: String, apiKey: String) {
            scope.launch {
                val result = try { withContext(Dispatchers.IO) { testServerNow(url, apiKey) } }
                catch (e: Exception) { JSONObject().put("ok", false).put("message", e.message ?: "Connection failed") }
                appendLog(if (result.optBoolean("ok")) "INFO" else "WARN", "Server test: ${result.optString("message")}")
                emit("serverTest", result)
            }
        }

        @JavascriptInterface fun generateApiKey(): String {
            val bytes = ByteArray(32)
            SecureRandom().nextBytes(bytes)
            val key = bytes.joinToString("") { "%02x".format(it) }
            prefs.edit().putString("generatedApiKey", key).apply()
            appendLog("INFO", "Generated a local API key (endpoint is not exposed in this build)")
            return key
        }

        @JavascriptInterface fun copyText(text: String) {
            val clipboard = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Root AI", text))
        }

        @JavascriptInterface fun exitApp() {
            appendLog("INFO", "Exit selected from Settings")
            runOnUiThread {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.LOLLIPOP) {
                    finishAndRemoveTask()
                } else {
                    finishAffinity()
                }
            }
        }

        @JavascriptInterface fun getLogs(): String = JSONArray(prefs.getString("logs", "[]")).toString()

        @JavascriptInterface fun clearLogs() {
            appendLog("WARN", "Log cleared by user")
            prefs.edit().putString("logs", "[]").apply()
            emit("logsCleared", JSONObject())
        }
    }

    override fun onBackPressed() {
        appendLog("INFO", "Back navigation requested")
        if (::webView.isInitialized) {
            webView.evaluateJavascript("window.RootApp&&window.RootApp.back&&window.RootApp.back()", null)
        } else super.onBackPressed()
    }

    override fun onDestroy() {
        appendLog("INFO", "Application shutdown requested (Activity onDestroy)")
        // Cancel UI/bridge jobs first so an active token flow can leave its collection.
        scope.cancel()
        sending = false
        try {
            inference?.destroy()
        } catch (failure: Throwable) {
            appendLog("ERROR", "Inference engine shutdown failed: ${failure.message}")
        } finally {
            inference = null
        }
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.removeJavascriptInterface("RootAI")
            webView.destroy()
        }
        super.onDestroy()
    }
}