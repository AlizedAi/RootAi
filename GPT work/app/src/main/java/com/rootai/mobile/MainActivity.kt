package com.rootai.mobile

import android.app.ActivityManager
import android.content.ContentValues
import android.content.Intent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.Manifest
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Debug
import android.os.Process
import android.os.SystemClock
import android.net.TrafficStats
import android.os.StatFs
import android.os.Build
import android.os.storage.StorageManager
import android.opengl.EGL14
import android.opengl.GLES20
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
import android.provider.DocumentsContract
import android.provider.MediaStore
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
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.Locale

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs by lazy { getSharedPreferences("root_ai_gpt_work", Context.MODE_PRIVATE) }
    private val modelsDir by lazy { File(filesDir, "models").apply { mkdirs() } }
    private val projectorsDir by lazy { File(filesDir, "projectors").apply { mkdirs() } }
    @Volatile private var inference: InferenceEngine? = null
    @Volatile private var gpuDeviceName: String = "Not detected"
    @Volatile private var gpuDetectionStarted = false
    @Volatile private var sending = false
    @Volatile private var chatStopRequested = false
    @Volatile private var activeRemoteChatConnection: HttpURLConnection? = null
    @Volatile private var pendingChatImageUri: Uri? = null
    @Volatile private var pendingChatVideoUri: Uri? = null
    @Volatile private var pendingChatFileUri: Uri? = null
    @Volatile private var pendingChatMediaType: String = ""
    @Volatile private var pendingProjectorModelName: String? = null
    @Volatile private var modelDownloadJob: Job? = null
    @Volatile private var lastCpuSampleElapsedMs = 0L
    @Volatile private var lastCpuSampleProcessMs = 0L
    @Volatile private var lastSystemCpuTotal = 0L
    @Volatile private var lastSystemCpuIdle = 0L

    private val modelPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch(Dispatchers.IO) { importModel(uri) }
    }

    private val projectorPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val modelName = pendingProjectorModelName
        pendingProjectorModelName = null
        if (uri != null) scope.launch(Dispatchers.IO) { importProjector(uri, modelName) }
    }

    private val chatImagePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try { contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) {}
            pendingChatImageUri = uri
            pendingChatVideoUri = null
            pendingChatFileUri = null
            pendingChatMediaType = "image"
            emit("chatMediaSelected", JSONObject().put("kind", "image").put("name", queryDisplayName(uri) ?: "Image").put("size", 0))
        }
    }

    private val chatVideoPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try { contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) {}
            pendingChatImageUri = null
            pendingChatVideoUri = uri
            pendingChatFileUri = null
            pendingChatMediaType = "video"
            emit("chatMediaSelected", JSONObject().put("kind", "video").put("name", queryDisplayName(uri) ?: "Video").put("size", 0))
        }
    }

    private val chatFilePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            try { contentResolver.takePersistableUriPermission(uri, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (_: Exception) {}
            pendingChatImageUri = null
            pendingChatVideoUri = null
            pendingChatFileUri = uri
            pendingChatMediaType = "file"
            emit("chatMediaSelected", JSONObject().put("kind", "file").put("name", queryDisplayName(uri) ?: "File").put("size", 0))
        }
    }

    private val microphonePermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        emit("microphonePermission", JSONObject().put("granted", granted))
        emit("devicePermissionStatus", JSONObject().put("microphone", granted))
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
            }
            addJavascriptInterface(RootBridge(), "RootAI")
        }
        setContentView(webView)
        window.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        webView.loadUrl("file:///android_asset/index.html")
        appendLog("INFO", "Application started")
        appendLog("INFO", "Main activity created; WebView initialized")

        // Microphone permission is requested only when the user taps the Chat microphone.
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


    private fun deriveAppPasswordHash(password: String, salt: ByteArray): ByteArray {
        val spec = javax.crypto.spec.PBEKeySpec(password.toCharArray(), salt, 120_000, 256)
        return try {
            javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(spec).encoded
        } finally {
            spec.clearPassword()
        }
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

    private fun modelSettings(name: String): JSONObject {
        val all = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
        return all.optJSONObject(name) ?: JSONObject()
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
            computeMode = m.optString("computeMode", settings().optString("computeMode", "auto")),
            gpuLayers = m.optInt("gpuLayers", settings().optInt("gpuLayers", 20)).coerceIn(0, 999),
            fallbackToCpu = settings().optBoolean("gpuFallbackToCpu", true),
            gpuBackend = settings().optString("gpuBackend", "auto")
        )
    }

    private fun createModelId(modelName: String, allMetadata: JSONObject): String {
        val rawPrefix = Regex("^[A-Za-z]+").find(File(modelName).nameWithoutExtension)?.value
            ?: Regex("^[A-Za-z0-9]+").find(File(modelName).nameWithoutExtension)?.value
            ?: "Model"
        val prefix = rawPrefix.take(16)
        val used = mutableSetOf<String>()
        val keys = allMetadata.keys()
        while (keys.hasNext()) {
            val value = allMetadata.optJSONObject(keys.next())?.optString("appId").orEmpty()
            if (value.isNotBlank()) used.add(value)
        }
        var candidate: String
        do {
            val suffix = java.lang.Long.toString(System.currentTimeMillis(), 36) +
                java.lang.Integer.toHexString(SecureRandom().nextInt()).take(6)
            candidate = "$prefix-$suffix"
        } while (candidate in used)
        return candidate
    }

    private suspend fun importModel(uri: Uri): Boolean {
        try {
            val importedCount = modelsDir.listFiles()?.count { it.isFile && it.name.endsWith(".gguf", true) } ?: 0
            require(importedCount < 3) { "Root AI supports a maximum of 3 imported models." }
            val displayName = queryDisplayName(uri) ?: "model.gguf"
            if (!displayName.lowercase(Locale.ROOT).endsWith(".gguf")) {
                emit("error", JSONObject().put("message", "Only GGUF model files can be imported."))
                return false
            }
            if (displayName.lowercase(Locale.ROOT).startsWith("mmproj")) {
                emit("error", JSONObject().put("message", "A projector file cannot be imported as the main text model."))
                return false
            }

            // Reuse the existing streaming GGUF parser before copying a potentially huge file.
            val metadata = contentResolver.openInputStream(uri)?.use {
                GgufMetadataReader.create().readStructuredMetadata(it)
            } ?: throw IllegalStateException("Android could not open the selected file.")
            val metadataJson = JSONObject()
                .put("uuid", metadata.basic.uuid ?: JSONObject.NULL)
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

            val allMetadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
            metadataJson.put("appId", createModelId(target.name, allMetadata))
            allMetadata.put(target.name, metadataJson)
            prefs.edit().putString("modelMetadata", allMetadata.toString()).apply()

            appendLog("INFO", "Imported and parsed GGUF model ${target.name} (${target.length()} bytes)")
            emit("modelImported", JSONObject().put("name", target.name).put("size", target.length()).put("snapshot", snapshot()))
            return true
        } catch (e: Exception) {
            appendLog("ERROR", "Model import failed: ${e.message}")
            emit("error", JSONObject().put("message", e.message ?: "Model import failed"))
            return false
        }
    }


    private fun hfGetText(url: String): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "GET"
            connection.connectTimeout = 12000
            connection.readTimeout = 20000
            connection.instanceFollowRedirects = true
            connection.setRequestProperty("User-Agent", "RootAI-Android/1.0")
            connection.setRequestProperty("Accept", "application/json")
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) throw IllegalStateException("Hugging Face returned HTTP " + code)
            return body
        } finally { connection.disconnect() }
    }

    private fun searchHuggingFace(capabilities: Set<String>): JSONArray {
        require(capabilities.isNotEmpty()) { "Select at least one model capability." }
        val device = snapshot()
        val availableRam = device.optLong("availableRam")
        val availableStorage = device.optLong("availableStorage")
        val cpuCores = device.optInt("cpuCores", 1)
        val queryTerms = linkedSetOf<String>()
        if (capabilities.any { it.equals("Image", true) }) { queryTerms.add("vision"); queryTerms.add("llava"); queryTerms.add("vl") }
        if (capabilities.any { it.equals("Coding", true) }) queryTerms.add("coder")
        if (capabilities.any { it.equals("Assistant", true) }) queryTerms.add("instruct")
        if (capabilities.any { it.equals("Chat", true) }) queryTerms.add("chat")
        val collected = LinkedHashMap<String, JSONObject>()
        for (term in queryTerms) {
            val url = "https://huggingface.co/api/models?filter=gguf&search=" + Uri.encode(term) + "&sort=downloads&direction=-1&limit=18&full=true"
            val results = JSONArray(hfGetText(url))
            for (j in 0 until results.length()) {
                val model = results.optJSONObject(j) ?: continue
                val id = model.optString("id")
                if (id.isNotBlank() && !collected.containsKey(id)) collected[id] = model
            }
        }
        if (collected.size < 12 || capabilities.any { it.equals("Text", true) }) {
            val general = JSONArray(hfGetText("https://huggingface.co/api/models?filter=gguf&sort=downloads&direction=-1&limit=40&full=true"))
            for (j in 0 until general.length()) {
                val model = general.optJSONObject(j) ?: continue
                val id = model.optString("id")
                if (id.isNotBlank() && !collected.containsKey(id)) collected[id] = model
            }
        }
        val catalog = JSONArray()
        collected.values.forEach { catalog.put(it) }
        val candidates = JSONArray()
        val seen = HashSet<String>()
        for (i in 0 until minOf(catalog.length(), 24)) {
            val item = catalog.optJSONObject(i) ?: continue
            val id = item.optString("id")
            if (id.isBlank() || !seen.add(id)) continue
            try {
                val detail = JSONObject(hfGetText("https://huggingface.co/api/models/" + id + "?blobs=true"))
                val gated = detail.opt("gated")
                if (gated != null && gated != JSONObject.NULL && gated != false) continue
                val tags = detail.optJSONArray("tags") ?: JSONArray()
                val tagText = buildString {
                    for (t in 0 until tags.length()) append(tags.optString(t)).append(' ')
                }.lowercase(Locale.ROOT)
                val lower = id.lowercase(Locale.ROOT)
                val pipeline = detail.optString("pipeline_tag").lowercase(Locale.ROOT)
                val isVision = listOf("vision", "llava", "minicpm-v", "qwen-vl", "qwen2-vl", "qwen3-vl", "gemma-3", "gemma3", "pixtral", "internvl", "image-text-to-text").any { lower.contains(it) || tagText.contains(it) } ||
                    pipeline.contains("image-to-text") || pipeline.contains("image-text-to-text")
                val isCode = listOf("coder", "code", "starcoder", "codegemma").any { lower.contains(it) || tagText.contains(it) }
                val isInstruction = listOf("instruct", "assistant", "chat").any { lower.contains(it) || tagText.contains(it) } || pipeline == "text-generation"
                val isText = !listOf("embedding", "embed", "rerank", "reward").any { lower.contains(it) || tagText.contains(it) } &&
                    (pipeline == "text-generation" || isInstruction || isCode || isVision || tagText.contains("gguf"))
                val supported = linkedSetOf<String>()
                if (isVision) supported.add("Image")
                if (isText) supported.add("Text")
                if (isCode) supported.add("Coding")
                if (isInstruction) supported.add("Assistant")
                if (isInstruction) supported.add("Chat")
                val matched = capabilities.filter { selected -> supported.any { it.equals(selected, true) } }
                if (matched.isEmpty()) continue

                val siblings = detail.optJSONArray("siblings") ?: JSONArray()
                data class QuantFile(val name: String, val size: Long, val quant: String, val rank: Int)
                val files = ArrayList<QuantFile>()
                for (j in 0 until siblings.length()) {
                    val file = siblings.optJSONObject(j) ?: continue
                    val name = file.optString("rfilename")
                    if (!name.lowercase(Locale.ROOT).endsWith(".gguf") || name.substringAfterLast('/').lowercase(Locale.ROOT).startsWith("mmproj")) continue
                    val lfs = file.optJSONObject("lfs")
                    val size = file.optLong("size", lfs?.optLong("size") ?: 0L)
                    if (size <= 0L) continue
                    val upper = name.uppercase(Locale.ROOT)
                    val quant = Regex("(IQ[1-4]_[A-Z0-9_]+|Q[2-8]_[A-Z0-9_]+|Q[2-8]_0)").find(upper)?.value ?: "Unknown"
                    val rank = when {
                        upper.contains("Q4_K_M") -> 0
                        upper.contains("Q4_K_S") -> 1
                        upper.contains("IQ4_NL") -> 2
                        upper.contains("Q4_0") -> 3
                        upper.contains("Q5_K_M") -> 4
                        upper.contains("Q5_0") -> 5
                        upper.contains("Q3_K_M") -> 6
                        upper.contains("Q6_K") -> 7
                        upper.contains("Q8_0") -> 8
                        upper.contains("Q2_K") -> 9
                        else -> 20
                    }
                    if (rank < 20) files.add(QuantFile(name, size, quant, rank))
                }
                val selectedFile = files.sortedWith(compareBy<QuantFile> { it.rank }.thenBy { it.size }).firstOrNull() ?: continue
                data class ProjectorFile(val name: String, val size: Long, val rank: Int)
                val projectorFiles = ArrayList<ProjectorFile>()
                for (j in 0 until siblings.length()) {
                    val file = siblings.optJSONObject(j) ?: continue
                    val name = file.optString("rfilename")
                    val baseName = name.substringAfterLast('/').lowercase(Locale.ROOT)
                    if (!baseName.startsWith("mmproj") || !baseName.endsWith(".gguf")) continue
                    val lfs = file.optJSONObject("lfs")
                    val size = file.optLong("size", lfs?.optLong("size") ?: 0L)
                    if (size <= 0L) continue
                    val upper = baseName.uppercase(Locale.ROOT)
                    val rank = when {
                        upper.contains("F16") -> 0
                        upper.contains("BF16") -> 1
                        upper.contains("Q8") -> 2
                        upper.contains("Q6") -> 3
                        upper.contains("Q5") -> 4
                        upper.contains("Q4") -> 5
                        upper.contains("F32") -> 6
                        else -> 10
                    }
                    projectorFiles.add(ProjectorFile(name, size, rank))
                }
                val selectedProjector = projectorFiles.sortedWith(compareBy<ProjectorFile> { it.rank }.thenBy { it.size }).firstOrNull()
                val combinedSize = selectedFile.size + (selectedProjector?.size ?: 0L)
                val estimatedRam = (combinedSize * 1.2).toLong()
                val fitsRam = availableRam > 0L && estimatedRam <= (availableRam * 0.82).toLong()
                val fitsStorage = availableStorage > 0L && combinedSize <= (availableStorage * 0.85).toLong()
                val cpuSuitable = cpuCores >= 6 || combinedSize <= 2L * 1024L * 1024L * 1024L
                val downloads = detail.optLong("downloads", item.optLong("downloads", 0L))
                val revision = detail.optString("sha", "main").ifBlank { "main" }
                val encodedFile = selectedFile.name.split('/').joinToString("/") { Uri.encode(it) }
                val encodedProjector = selectedProjector?.name?.split('/')?.joinToString("/") { Uri.encode(it) }
                val row = JSONObject()
                    .put("repoId", id)
                    .put("name", id.substringAfterLast('/'))
                    .put("fileName", selectedFile.name)
                    .put("revision", revision)
                    .put("size", selectedFile.size)
                    .put("quantization", selectedFile.quant)
                    .put("capabilities", JSONArray(supported.toList()))
                    .put("matchedCapabilities", JSONArray(matched))
                    .put("downloads", downloads)
                    .put("likes", detail.optInt("likes", 0))
                    .put("fitsRam", fitsRam)
                    .put("fitsStorage", fitsStorage)
                    .put("recommended", fitsRam && fitsStorage && cpuSuitable)
                    .put("cpuSuitable", cpuSuitable)
                    .put("cpuCores", cpuCores)
                    .put("requiresProjector", isVision)
                    .put("projectorAvailable", selectedProjector != null)
                    .put("projectorFileName", selectedProjector?.name ?: "")
                    .put("projectorSize", selectedProjector?.size ?: 0L)
                    .put("projectorBrowserUrl", if (selectedProjector != null && encodedProjector != null) "https://huggingface.co/" + id + "/resolve/" + revision + "/" + encodedProjector + "?download=true" else "")
                    .put("browserUrl", "https://huggingface.co/" + id + "/resolve/" + revision + "/" + encodedFile + "?download=true")
                    .put("modelUrl", "https://huggingface.co/" + id)
                candidates.put(row)
            } catch (e: Exception) {
                appendLog("WARN", "Skipped Hugging Face model " + id + ": " + e.message)
            }
        }
        val rows = (0 until candidates.length()).mapNotNull { candidates.optJSONObject(it) }
            .sortedWith(compareByDescending<JSONObject> { it.optBoolean("recommended") }
                .thenByDescending { it.optJSONArray("matchedCapabilities")?.length() ?: 0 }
                .thenByDescending { it.optLong("downloads") })
        val result = JSONArray()
        rows.take(8).forEachIndexed { index, row ->
            row.put("bestMatch", index == 0 && row.optBoolean("recommended"))
            result.put(row)
        }
        return result
    }

    private fun rememberHfDownload(item: JSONObject) {
        val old = try { JSONArray(prefs.getString("hfDownloadedModels", "[]")) } catch (_: Exception) { JSONArray() }
        val updated = JSONArray()
        for (i in 0 until old.length()) {
            val row = old.optJSONObject(i) ?: continue
            if (row.optString("uri") != item.optString("uri")) updated.put(row)
        }
        updated.put(item)
        prefs.edit().putString("hfDownloadedModels", updated.toString()).apply()
    }

    private fun downloadHfAsset(
        repoId: String,
        fileName: String,
        revision: String,
        modelName: String,
        assetLabel: String,
        bytesBefore: Long,
        combinedTotal: Long
    ): JSONObject {
        require(fileName.lowercase(Locale.ROOT).endsWith(".gguf")) { "Hugging Face asset is not a GGUF file." }
        require(fileName.split('/').none { it == ".." || it.isBlank() }) { "Invalid model file path." }
        val displayName = fileName.substringAfterLast('/').replace(Regex("[^A-Za-z0-9._ -]"), "_")
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
            put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream")
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Root AI")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val targetUri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("Could not create " + displayName + " in Downloads/Root AI.")
        var connection: HttpURLConnection? = null
        try {
            val encodedPath = fileName.split('/').joinToString("/") { Uri.encode(it) }
            val encodedRevision = Uri.encode(revision.ifBlank { "main" })
            val downloadUrl = "https://huggingface.co/" + repoId + "/resolve/" + encodedRevision + "/" + encodedPath + "?download=true"
            connection = (URL(downloadUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 30000
                readTimeout = 60000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "RootAI-Android/1.0")
                setRequestProperty("Accept-Encoding", "identity")
            }
            val code = connection.responseCode
            if (code !in 200..299) throw IllegalStateException("Hugging Face download failed for " + displayName + " with HTTP " + code + ".")
            val total = connection.contentLengthLong
            val input = connection.inputStream
            val output = contentResolver.openOutputStream(targetUri, "w")
                ?: throw IllegalStateException("Could not open the destination for " + displayName + ".")
            var downloaded = 0L
            var lastUpdate = 0L
            input.use { source ->
                output.buffered().use { sink ->
                    val buffer = ByteArray(1024 * 1024)
                    while (true) {
                        val count = source.read(buffer)
                        if (count < 0) break
                        sink.write(buffer, 0, count)
                        downloaded += count
                        val now = System.currentTimeMillis()
                        if (now - lastUpdate >= 300L) {
                            val aggregate = bytesBefore + downloaded
                            emit("modelDownloadProgress", JSONObject()
                                .put("name", modelName)
                                .put("asset", assetLabel)
                                .put("assetName", displayName)
                                .put("repoId", repoId)
                                .put("downloaded", aggregate)
                                .put("total", combinedTotal)
                                .put("assetDownloaded", downloaded)
                                .put("assetTotal", total)
                                .put("percent", if (combinedTotal > 0L) (aggregate * 100.0 / combinedTotal).toInt().coerceIn(0, 100) else -1))
                            lastUpdate = now
                        }
                    }
                }
            }
            require(downloaded > 0L && (total <= 0L || downloaded == total)) { "The " + assetLabel + " download is incomplete." }
            val ready = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
            contentResolver.update(targetUri, ready, null, null)
            return JSONObject()
                .put("name", displayName)
                .put("uri", targetUri.toString())
                .put("size", downloaded)
                .put("fileName", fileName)
                .put("revision", revision.ifBlank { "main" })
                .put("asset", assetLabel)
        } catch (e: Exception) {
            try { contentResolver.delete(targetUri, null, null) } catch (_: Exception) {}
            throw e
        } finally {
            connection?.disconnect()
        }
    }

    private fun startHfModelDownload(
        repoId: String,
        fileName: String,
        revision: String,
        projectorFileName: String,
        mainSize: Long,
        projectorSize: Long
    ) {
        if (modelDownloadJob?.isActive == true) {
            emit("modelDownloadFailed", JSONObject().put("message", "Another model download is already running."))
            return
        }
        modelDownloadJob = scope.launch(Dispatchers.IO) {
            var mainUri: Uri? = null
            var projectorUri: Uri? = null
            val displayName = fileName.substringAfterLast('/').replace(Regex("[^A-Za-z0-9._ -]"), "_")
            try {
                require(repoId.matches(Regex("[A-Za-z0-9._-]+/[A-Za-z0-9._-]+"))) { "Invalid Hugging Face repository ID." }
                require(fileName.lowercase(Locale.ROOT).endsWith(".gguf") && !displayName.lowercase(Locale.ROOT).startsWith("mmproj")) {
                    "Only main GGUF model files can be downloaded here."
                }
                val hasProjector = projectorFileName.isNotBlank()
                if (hasProjector) {
                    require(projectorFileName.substringAfterLast('/').lowercase(Locale.ROOT).startsWith("mmproj") &&
                        projectorFileName.lowercase(Locale.ROOT).endsWith(".gguf")) { "Invalid multimodal projector file." }
                }
                val expectedMain = mainSize.coerceAtLeast(0L)
                val expectedProjector = if (hasProjector) projectorSize.coerceAtLeast(0L) else 0L
                val mainEntry = downloadHfAsset(repoId, fileName, revision, displayName, "model", 0L, expectedMain + expectedProjector)
                mainUri = Uri.parse(mainEntry.optString("uri"))
                val mainBytes = mainEntry.optLong("size")
                var projectorEntry: JSONObject? = null
                if (hasProjector) {
                    emit("modelDownloadProgress", JSONObject()
                        .put("name", displayName).put("asset", "projector")
                        .put("assetName", projectorFileName.substringAfterLast('/'))
                        .put("repoId", repoId).put("downloaded", mainBytes)
                        .put("total", mainBytes + expectedProjector)
                        .put("percent", if (mainBytes + expectedProjector > 0L) (mainBytes * 100.0 / (mainBytes + expectedProjector)).toInt() else -1))
                    projectorEntry = downloadHfAsset(
                        repoId, projectorFileName, revision, displayName, "mmproj",
                        mainBytes, mainBytes + expectedProjector
                    )
                    projectorUri = Uri.parse(projectorEntry.optString("uri"))
                }
                val entry = JSONObject(mainEntry.toString())
                    .put("repoId", repoId)
                    .put("revision", revision.ifBlank { "main" })
                    .put("completedAt", System.currentTimeMillis())
                if (projectorEntry != null) {
                    entry.put("projectorUri", projectorEntry.optString("uri"))
                        .put("projectorName", projectorEntry.optString("name"))
                        .put("projectorSize", projectorEntry.optLong("size"))
                        .put("projectorFileName", projectorEntry.optString("fileName"))
                }
                rememberHfDownload(entry)
                appendLog("INFO", "Downloaded Hugging Face model " + repoId + "/" + fileName +
                    if (projectorEntry != null) " with projector " + projectorEntry.optString("fileName") else "")
                emit("modelDownloadComplete", JSONObject()
                    .put("download", entry)
                    .put("projectorDownloaded", projectorEntry != null)
                    .put("snapshot", snapshot()))
            } catch (e: Exception) {
                mainUri?.let { try { contentResolver.delete(it, null, null) } catch (_: Exception) {} }
                projectorUri?.let { try { contentResolver.delete(it, null, null) } catch (_: Exception) {} }
                appendLog("ERROR", "Hugging Face model/projector download failed: " + e.message)
                emit("modelDownloadFailed", JSONObject().put("name", displayName).put("message", e.message ?: "Download failed"))
            } finally {
                modelDownloadJob = null
            }
        }
    }

    private fun launchHfDownloadsFolder() {
        runOnUiThread {
            val folder = DocumentsContract.buildDocumentUri(
                "com.android.externalstorage.documents", "primary:Download/Root AI"
            )
            val view = Intent(Intent.ACTION_VIEW).setDataAndType(folder, DocumentsContract.Document.MIME_TYPE_DIR)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            try {
                startActivity(view)
            } catch (_: Exception) {
                val fallback = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                    putExtra(DocumentsContract.EXTRA_INITIAL_URI, folder)
                }
                try { startActivity(fallback) } catch (e: Exception) {
                    emit("error", JSONObject().put("message", "Could not open the Downloads/Root AI folder: " + e.message))
                }
            }
        }
    }

    private suspend fun importProjector(uri: Uri, modelName: String? = null): Boolean {
        try {
            val displayName = queryDisplayName(uri) ?: "mmproj.gguf"
            require(displayName.lowercase(Locale.ROOT).endsWith(".gguf")) {
                "Projector must be a GGUF file (usually named mmproj-*.gguf)."
            }
            if (!modelName.isNullOrBlank()) {
                val modelFile = File(modelsDir, modelName)
                require(modelFile.canonicalFile.parentFile == modelsDir.canonicalFile && modelFile.isFile) {
                    "The model for this projector no longer exists."
                }
            }
            val safeName = displayName.replace(Regex("[^A-Za-z0-9._ -]"), "_")
            val target = File(projectorsDir, safeNameWithoutCollision(safeName, projectorsDir))
            contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().buffered().use { output -> input.copyTo(output, 1024 * 1024) }
            } ?: throw IllegalStateException("Android could not open the selected projector.")
            require(target.length() > 8) { "The selected projector file is empty or incomplete." }

            if (!modelName.isNullOrBlank()) {
                val associations = try { JSONObject(prefs.getString("modelProjectors", "{}")) } catch (_: Exception) { JSONObject() }
                associations.put(modelName, target.name)
                prefs.edit().putString("modelProjectors", associations.toString()).apply()
                appendLog("INFO", "Imported mmproj ${target.name} for model $modelName (${target.length()} bytes)")
            } else {
                prefs.edit().putString("projectorPath", target.absolutePath)
                    .putString("projectorName", target.name).apply()
                appendLog("INFO", "Imported multimodal projector ${target.name} (${target.length()} bytes)")
            }
            prefs.edit().remove("multimodalProbe").remove("multimodalProbeModel")
                .remove("multimodalProbeProjector").apply()
            emit("projectorImported", snapshot())
            return true
        } catch (e: Exception) {
            appendLog("ERROR", "Projector import failed: ${e.message}")
            emit("error", JSONObject().put("message", e.message ?: "Projector import failed"))
            return false
        }
    }

    private fun projectorPathForModel(modelName: String): String? {
        val associations = try { JSONObject(prefs.getString("modelProjectors", "{}")) } catch (_: Exception) { JSONObject() }
        val mappedName = associations.optString(modelName, "")
        if (mappedName.isNotBlank()) {
            val file = File(projectorsDir, mappedName)
            return if (file.canonicalFile.parentFile == projectorsDir.canonicalFile && file.isFile) file.absolutePath else null
        }
        // Preserve the legacy single-projector setup only until per-model mappings exist.
        if (associations.length() == 0) return prefs.getString("projectorPath", null)
        return null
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

    private suspend fun loadModel(name: String) {
        if (sending) throw IllegalStateException("Wait until the current generation finishes.")
        val file = File(modelsDir, name)
        require(file.exists() && file.isFile) { "The selected model file no longer exists." }
        val engine = engine()
        withTimeout(120_000) {
            engine.state.first {
                it is InferenceEngine.State.Initialized ||
                    it is InferenceEngine.State.ModelReady ||
                    it is InferenceEngine.State.Error
            }
        }
        if (engine.state.value.isModelLoaded || engine.state.value is InferenceEngine.State.Error) engine.cleanUp()
        emit("modelStatus", JSONObject().put("status", "loading").put("name", name))
        val config = inferenceConfig(name)
        engine.loadModel(file.absolutePath, config)
        val appSettings = settings()
        val alwaysOn = appSettings.optString("alwaysOnContext", "")
        val systemPrompt = listOf(alwaysOn, config.systemPrompt).filter { it.isNotBlank() }.joinToString("\n\n")
        if (systemPrompt.isNotBlank()) engine.setSystemPrompt(systemPrompt)
        val backend = engine.backendInfo()
        val backendDetected = backend.isNotBlank() && !backend.equals("CPU only", true) &&
            !backend.equals("CPU", true) && !backend.equals("Unavailable", true) &&
            !backend.equals("Not initialized", true)
        val gpuAvailable = backendDetected && (config.gpuBackend.equals("auto", true) || backend.contains(config.gpuBackend, true))
        val activeComputeMode = when (config.computeMode.lowercase(Locale.ROOT)) {
            "gpu" -> if (gpuAvailable) "GPU" else "CPU"
            "hybrid" -> if (gpuAvailable && config.gpuLayers > 0) "CPU + GPU" else "CPU"
            "auto" -> if (gpuAvailable && config.gpuLayers > 0) "CPU + GPU" else "CPU"
            else -> "CPU"
        }
        val activeGpuLayers = when (activeComputeMode) {
            "GPU" -> -1
            "CPU + GPU" -> config.gpuLayers
            else -> 0
        }
        prefs.edit().putString("activeModel", name)
            .putString("activeComputeMode", activeComputeMode)
            .putInt("activeGpuLayers", activeGpuLayers).apply()
        appendLog("INFO", "Loaded model ${name} using ${config.computeMode.uppercase(Locale.ROOT)}")
        startGpuDeviceDetection()
        emit("modelLoaded", JSONObject().put("name", name).put("snapshot", snapshot()))
    }

    private suspend fun unloadModel() {
        val engine = inference
        if (engine?.state?.value?.isModelLoaded == true) engine.cleanUp()
        prefs.edit().remove("activeModel").remove("activeComputeMode").remove("activeGpuLayers").apply()
        appendLog("INFO", "Model unloaded")
        emit("modelUnloaded", snapshot())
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
                val prompt = listOf(alwaysOn, config.systemPrompt).filter { it.isNotBlank() }.joinToString("\n\n")
                if (prompt.isNotBlank()) engine.setSystemPrompt(prompt)
            }
        }
        appendLog("INFO", "Conversation context reset")
        emit("conversationReset", JSONObject())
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

    @Synchronized private fun appCpuUsagePercent(): Double? {
        val elapsedNow = SystemClock.elapsedRealtime()
        val processNow = Process.getElapsedCpuTime()
        val elapsedBefore = lastCpuSampleElapsedMs
        val processBefore = lastCpuSampleProcessMs
        lastCpuSampleElapsedMs = elapsedNow
        lastCpuSampleProcessMs = processNow
        if (elapsedBefore <= 0L || processBefore < 0L || elapsedNow <= elapsedBefore) return null
        val elapsedDelta = elapsedNow - elapsedBefore
        val processDelta = (processNow - processBefore).coerceAtLeast(0L)
        val cores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        return (processDelta.toDouble() / (elapsedDelta.toDouble() * cores) * 100.0).coerceIn(0.0, 100.0)
    }

    @Synchronized private fun systemCpuUsagePercent(): Double? {
        return try {
            val values = File("/proc/stat").useLines { lines ->
                val row = lines.firstOrNull { it.startsWith("cpu ") } ?: return null
                val parts = row.trim().split(Regex("\\s+")).drop(1).mapNotNull { it.toLongOrNull() }
                if (parts.size < 4) return null
                val idle = parts[3] + (parts.getOrNull(4) ?: 0L)
                Pair(parts.sum(), idle)
            }
            val totalDelta = values.first - lastSystemCpuTotal
            val idleDelta = values.second - lastSystemCpuIdle
            lastSystemCpuTotal = values.first
            lastSystemCpuIdle = values.second
            if (totalDelta <= 0L) null else (((totalDelta - idleDelta).toDouble() / totalDelta) * 100.0).coerceIn(0.0, 100.0)
        } catch (_: Exception) { null }
    }

    private fun readAppNetworkBytes(): Long {
        val received = TrafficStats.getUidRxBytes(Process.myUid())
        val sent = TrafficStats.getUidTxBytes(Process.myUid())
        if (received < 0L || sent < 0L) return -1L
        return received + sent
    }

    private fun snapshot(): JSONObject {
        val modelRows = JSONArray()
        val lastModel = prefs.getString("activeModel", "") ?: ""
        val loaded = inference?.state?.value?.isModelLoaded == true
        val allMetadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
        val modelProjectors = try { JSONObject(prefs.getString("modelProjectors", "{}")) } catch (_: Exception) { JSONObject() }
        var modelMetadataChanged = false
        modelsDir.listFiles()?.filter { it.isFile && it.name.endsWith(".gguf", true) }?.sortedBy { it.name.lowercase(Locale.ROOT) }?.forEach {
            val metadata = allMetadata.optJSONObject(it.name) ?: JSONObject()
            if (metadata.optString("appId").isBlank()) {
                metadata.put("appId", createModelId(it.name, allMetadata))
                allMetadata.put(it.name, metadata)
                modelMetadataChanged = true
            }
            modelRows.put(JSONObject()
                .put("name", it.name)
                .put("id", metadata.optString("appId", ""))
                .put("projectorName", modelProjectors.optString(it.name, ""))
                .put("size", it.length())
                .put("active", loaded && it.name == lastModel)
                .put("metadata", metadata))
        }
        if (modelMetadataChanged) prefs.edit().putString("modelMetadata", allMetadata.toString()).apply()
        val memory = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        memory.getMemoryInfo(mem)
        val appRamBytes = Debug.getPss().toLong() * 1024L
        val appCpuPercent = appCpuUsagePercent()
        val systemCpuPercent = systemCpuUsagePercent()
        val cpuModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Build.SOC_MODEL.orEmpty() else Build.HARDWARE.orEmpty()
        val gpuModel = gpuDeviceName
        val internalStorage = StatFs(Environment.getDataDirectory().absolutePath)
        val appNetworkBytes = readAppNetworkBytes()
        val batteryTemperatureTenths = try {
            registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                ?.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
        } catch (_: Exception) { Int.MIN_VALUE }
        val batteryTemperatureC = if (batteryTemperatureTenths != Int.MIN_VALUE) batteryTemperatureTenths / 10.0 else null
        val profile = activeProfile()
        val engineState = inference?.state?.value?.javaClass?.simpleName ?: "NotInitialized"
        val backendInfo = if (loaded) {
            try { inference?.backendInfo() ?: "Not initialized" } catch (_: Exception) { "Unavailable" }
        } else "Not initialized"
        val backendDetected = loaded && backendInfo.isNotBlank() && !backendInfo.equals("CPU only", true) && !backendInfo.equals("CPU", true) && !backendInfo.equals("Unavailable", true) && !backendInfo.equals("Not initialized", true)
        val selectedBackend = settings().optString("gpuBackend", "auto")
        val gpuAvailable = loaded && backendDetected && (selectedBackend.equals("auto", true) || backendInfo.contains(selectedBackend, true))
        val result = JSONObject()
            .put("models", modelRows)
            .put("activeModel", if (loaded) lastModel else "")
            .put("lastModel", lastModel)
            .put("engineState", engineState)
            .put("backend", backendInfo)
            .put("gpuAvailable", gpuAvailable)
            .put("activeComputeMode", if (loaded) prefs.getString("activeComputeMode", "CPU") else "Not loaded")
            .put("activeGpuLayers", if (loaded) prefs.getInt("activeGpuLayers", 0) else 0)
            .put("availableRam", mem.availMem)
            .put("totalRam", mem.totalMem)
            .put("cpuModel", cpuModel.ifBlank { "Not detected" })
            .put("gpuModel", gpuModel.ifBlank { "Not detected" })
            .put("totalStorage", internalStorage.totalBytes)
            .put("availableStorage", internalStorage.availableBytes)
            .put("systemCpuPercent", systemCpuPercent ?: JSONObject.NULL)
            .put("appRamBytes", appRamBytes)
            .put("appCpuPercent", appCpuPercent ?: JSONObject.NULL)
            .put("appGpuPercent", JSONObject.NULL)
            .put("appNetworkBytes", if (appNetworkBytes >= 0L) appNetworkBytes else JSONObject.NULL)
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("deviceTemperatureC", batteryTemperatureC ?: JSONObject.NULL)
            .put("downloadedModels", try { JSONArray(prefs.getString("hfDownloadedModels", "[]")) } catch (_: Exception) { JSONArray() })
            .put("serverProfiles", profiles())
            .put("activeServerId", prefs.getString("activeServerId", ""))
            .put("activeServerName", profile?.optString("name", "") ?: "")
            .put("settings", settings())
            .put("modelSettings", try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() })
            .put("generatedApiKey", prefs.getString("generatedApiKey", ""))
            .put("projectorName", prefs.getString("projectorName", ""))
            .put("multimodalProbe", try { JSONObject(prefs.getString("multimodalProbe", "{}")) } catch (_: Exception) { JSONObject() })
            .put("multimodalProbeModel", prefs.getString("multimodalProbeModel", ""))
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
        val body = JSONObject()
            .put("model", profile.optString("model", ""))
            .put("messages", (history ?: JSONArray()).put(JSONObject().put("role", "user").put("content", text)))
            .put("stream", false)
        val result = withContext(Dispatchers.IO) {
            val connection = URL(endpoint).openConnection() as HttpURLConnection
            activeRemoteChatConnection = connection
            if (chatStopRequested) connection.disconnect()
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
            } finally {
                if (activeRemoteChatConnection === connection) activeRemoteChatConnection = null
                connection.disconnect()
            }
        }
        emit("token", JSONObject().put("token", result))
        emit("messageComplete", JSONObject())
    }

    private fun readGpuDeviceName(): String {
        var display = EGL14.EGL_NO_DISPLAY
        var context = EGL14.EGL_NO_CONTEXT
        var surface = EGL14.EGL_NO_SURFACE
        try {
            display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
            if (display == EGL14.EGL_NO_DISPLAY) return "Not detected"
            val versions = IntArray(2)
            if (!EGL14.eglInitialize(display, versions, 0, versions, 1)) return "Not detected"
            val attributes = intArrayOf(EGL14.EGL_RENDERABLE_TYPE, 4, EGL14.EGL_NONE)
            val configs = arrayOfNulls<android.opengl.EGLConfig>(1)
            val count = IntArray(1)
            if (!EGL14.eglChooseConfig(display, attributes, 0, configs, 0, 1, count, 0) || count[0] == 0) return "Not detected"
            val config = configs[0] ?: return "Not detected"
            context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
            if (context == EGL14.EGL_NO_CONTEXT) return "Not detected"
            surface = EGL14.eglCreatePbufferSurface(display, config, intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
            if (surface == EGL14.EGL_NO_SURFACE || !EGL14.eglMakeCurrent(display, surface, surface, context)) return "Not detected"
            val renderer = GLES20.glGetString(GLES20.GL_RENDERER)?.trim().orEmpty()
            val vendor = GLES20.glGetString(GLES20.GL_VENDOR)?.trim().orEmpty()
            return listOf(vendor, renderer).filter { it.isNotBlank() }.distinct().joinToString(" · ").ifBlank { "Not detected" }
        } catch (_: Exception) {
            return "Not detected"
        } finally {
            try { if (display != EGL14.EGL_NO_DISPLAY) { if (surface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, surface); if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context); EGL14.eglTerminate(display) } } catch (_: Exception) {}
        }
    }

    private fun readSystemUiVersion(): String {
        val oneUiRaw = try {
            Runtime.getRuntime().exec(arrayOf("getprop", "ro.build.version.oneui")).inputStream.bufferedReader().use { it.readText().trim() }
        } catch (_: Exception) { "" }
        val oneUi = oneUiRaw.toIntOrNull()
        if (oneUi != null && oneUi > 0) return "Samsung One UI ${oneUi / 10000}.${(oneUi % 10000) / 1000}"
        val display = Build.DISPLAY.orEmpty()
        val match = Regex("One UI\\s*([0-9.]+)", RegexOption.IGNORE_CASE).find(display)
        if (match != null) return "Samsung One UI ${match.groupValues[1]}"
        return when (Build.MANUFACTURER.orEmpty().lowercase(Locale.ROOT)) {
            "samsung" -> "Samsung One UI (version unavailable)"
            "google" -> "Google Pixel UI"
            else -> Build.MANUFACTURER.orEmpty().ifBlank { "Android system UI" }
        }
    }

    private fun deviceInformation(): JSONObject {
        val activityManager = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val memory = ActivityManager.MemoryInfo()
        activityManager.getMemoryInfo(memory)
        val internal = StatFs(Environment.getDataDirectory().absolutePath)
        val cpuName = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Build.SOC_MODEL.orEmpty() else ""
        val cpuFallback = try {
            File("/proc/cpuinfo").useLines { rows ->
                rows.firstOrNull { it.startsWith("Hardware", true) || it.startsWith("model name", true) || it.startsWith("Processor", true) }
                    ?.substringAfter(':')?.trim().orEmpty()
            }
        } catch (_: Exception) { "" }
        val battery = try {
            registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        } catch (_: Exception) { null }
        val level = battery?.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = battery?.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1) ?: -1
        val batteryPercent = if (level >= 0 && scale > 0) (level * 100 / scale) else -1
        val memoryCards = JSONArray()
        try {
            val externalDirs = getExternalFilesDirs(null).filterNotNull().filter { Environment.isExternalStorageRemovable(it) }
            val volumes = (getSystemService(STORAGE_SERVICE) as StorageManager).storageVolumes.filter { it.isRemovable }
            externalDirs.forEachIndexed { index, directory ->
                val stats = StatFs(directory.absolutePath)
                val volume = volumes.getOrNull(index)
                memoryCards.put(JSONObject()
                    .put("name", volume?.getDescription(this@MainActivity) ?: volume?.uuid ?: "Memory card ${index + 1}")
                    .put("totalBytes", stats.totalBytes)
                    .put("availableBytes", stats.availableBytes))
            }
        } catch (_: Exception) {}
        return JSONObject()
            .put("device", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            .put("cpu", cpuName.ifBlank { cpuFallback.ifBlank { "Not detected" } })
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("gpu", gpuDeviceName)
            .put("totalRam", memory.totalMem)
            .put("internalTotal", internal.totalBytes)
            .put("internalAvailable", internal.availableBytes)
            .put("memoryCards", memoryCards)
            .put("android", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            .put("systemUi", readSystemUiVersion())
            .put("batteryPercent", if (batteryPercent >= 0) batteryPercent else JSONObject.NULL)
    }

    private fun startGpuDeviceDetection() {
        if (inference?.state?.value?.isModelLoaded != true) return
        val shouldStart = synchronized(this) {
            if (gpuDetectionStarted) false else { gpuDetectionStarted = true; true }
        }
        if (!shouldStart) return
        scope.launch(Dispatchers.IO) {
            if (inference?.state?.value?.isModelLoaded != true) {
                synchronized(this@MainActivity) { gpuDetectionStarted = false }
                return@launch
            }
            val detected = try { readGpuDeviceName().ifBlank { "Not detected" } }
            catch (e: Exception) {
                appendLog("WARN", "GPU device detection failed: ${e.message}")
                "Not detected"
            }
            if (inference?.state?.value?.isModelLoaded != true) {
                synchronized(this@MainActivity) { gpuDetectionStarted = false }
                return@launch
            }
            gpuDeviceName = detected
            appendLog("INFO", "GPU device detection completed: $detected")
            emit("gpuDetected", JSONObject().put("gpu", detected))
        }
    }


    inner class RootBridge {
        @JavascriptInterface fun isAppPasswordEnabled(): Boolean =
            !prefs.getString("appPasswordSalt", "").isNullOrBlank() &&
            !prefs.getString("appPasswordHash", "").isNullOrBlank()

        @JavascriptInterface fun setAppPassword(password: String, hint: String): Boolean {
            if (!password.matches(Regex("^[0-9]{4,8}$"))) return false
            val safeHint = hint.trim()
            if (safeHint.isEmpty() || safeHint.length > 80) return false
            return try {
                val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
                val hash = deriveAppPasswordHash(password, salt)
                prefs.edit()
                    .putString("appPasswordSalt", android.util.Base64.encodeToString(salt, android.util.Base64.NO_WRAP))
                    .putString("appPasswordHash", android.util.Base64.encodeToString(hash, android.util.Base64.NO_WRAP))
                    .putString("appPasswordHint", safeHint)
                    .putInt("appPasswordFailedAttempts", 0)
                    .remove("appPasswordLockUntil")
                    .commit()
            } catch (failure: Exception) {
                appendLog("ERROR", "Could not save app password: ${failure.message}")
                false
            }
        }

        @JavascriptInterface fun clearAppPassword(): Boolean =
            prefs.edit()
                .remove("appPasswordSalt")
                .remove("appPasswordHash")
                .remove("appPasswordHint")
                .remove("appPasswordFailedAttempts")
                .remove("appPasswordLockUntil")
                .commit()

        private fun appPasswordLockRemainingMillis(): Long {
            val lockUntil = prefs.getLong("appPasswordLockUntil", 0L)
            if (lockUntil <= 0L) return 0L
            val remaining = lockUntil - System.currentTimeMillis()
            if (remaining <= 0L) {
                prefs.edit()
                    .remove("appPasswordLockUntil")
                    .putInt("appPasswordFailedAttempts", 0)
                    .commit()
                return 0L
            }
            return remaining
        }

        @JavascriptInterface fun getAppPasswordLockRemainingMillis(): Long =
            appPasswordLockRemainingMillis()

        @JavascriptInterface fun verifyAppPassword(password: String): Boolean {
            if (appPasswordLockRemainingMillis() > 0L) return false
            val saltText = prefs.getString("appPasswordSalt", null) ?: return false
            val hashText = prefs.getString("appPasswordHash", null) ?: return false
            return try {
                val salt = android.util.Base64.decode(saltText, android.util.Base64.NO_WRAP)
                val expected = android.util.Base64.decode(hashText, android.util.Base64.NO_WRAP)
                val actual = deriveAppPasswordHash(password, salt)
                val matches = java.security.MessageDigest.isEqual(expected, actual)
                if (matches) {
                    prefs.edit()
                        .putInt("appPasswordFailedAttempts", 0)
                        .remove("appPasswordLockUntil")
                        .commit()
                } else {
                    val attempts = (prefs.getInt("appPasswordFailedAttempts", 0) + 1).coerceAtMost(1000000)
                    val editor = prefs.edit().putInt("appPasswordFailedAttempts", attempts)
                    if (attempts >= 5) {
                        editor.putLong("appPasswordLockUntil", System.currentTimeMillis() + 15L * 60L * 1000L)
                    }
                    editor.commit()
                }
                matches
            } catch (failure: Exception) {
                appendLog("ERROR", "App password verification failed: ${failure.message}")
                false
            }
        }

        @JavascriptInterface fun canShowAppPasswordHint(): Boolean =
            prefs.getInt("appPasswordFailedAttempts", 0) >= 1

        @JavascriptInterface fun getAppPasswordHint(): String =
            if (canShowAppPasswordHint()) prefs.getString("appPasswordHint", "").orEmpty() else ""

        @JavascriptInterface fun getSnapshot(): String = snapshot().toString()

        @JavascriptInterface fun detectGpuDevice() = startGpuDeviceDetection()

        @JavascriptInterface fun getDeviceInfo() {
            scope.launch(Dispatchers.IO) {
                try { emit("deviceInfo", deviceInformation()) }
                catch (e: Exception) { emit("deviceInfo", JSONObject().put("error", e.message ?: "Device information unavailable")) }
            }
        }

        @JavascriptInterface fun refreshBackendInfo() {
            scope.launch(Dispatchers.IO) {
                if (inference?.state?.value?.isModelLoaded != true) {
                    emit("snapshot", snapshot())
                    return@launch
                }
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
                try {
                    val input = JSONArray(capabilitiesJson)
                    val selected = (0 until input.length()).map { input.optString(it) }.filter { it.isNotBlank() }.toSet()
                    val models = searchHuggingFace(selected)
                    val device = snapshot()
                    emit("modelRecommendations", JSONObject().put("models", models)
                        .put("availableRam", device.optLong("availableRam"))
                        .put("availableStorage", device.optLong("availableStorage"))
                        .put("cpuCores", device.optInt("cpuCores")))
                } catch (e: Exception) {
                    emit("modelRecommendationsFailed", JSONObject().put("message", e.message ?: "Hugging Face search failed"))
                }
            }
        }

        @JavascriptInterface fun downloadHfModel(repoId: String, fileName: String, revision: String, projectorFileName: String, mainSize: String, projectorSize: String) {
            startHfModelDownload(repoId, fileName, revision, projectorFileName, mainSize.toLongOrNull() ?: 0L, projectorSize.toLongOrNull() ?: 0L)
        }

        @JavascriptInterface fun openHfBrowser(url: String) {
            runOnUiThread {
                try {
                    val uri = Uri.parse(url)
                    require(uri.scheme == "https" && uri.host == "huggingface.co") { "Only Hugging Face links can be opened." }
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (e: Exception) {
                    emit("error", JSONObject().put("message", e.message ?: "Could not open Hugging Face."))
                }
            }
        }

        @JavascriptInterface fun openHfDownloadsFolder() {
            this@MainActivity.launchHfDownloadsFolder()
        }

        @JavascriptInterface fun loadDownloadedHfModel(uriString: String) {
            val downloaded = try {
                val rows = JSONArray(prefs.getString("hfDownloadedModels", "[]"))
                (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }
                    .firstOrNull { it.optString("uri") == uriString }
            } catch (_: Exception) { null }
            if (downloaded == null) {
                emit("error", JSONObject().put("message", "This downloaded model is not registered by Root AI."))
                return
            }
            scope.launch(Dispatchers.IO) {
                val imported = importModel(Uri.parse(uriString))
                if (imported) {
                    val projectorUri = downloaded.optString("projectorUri")
                    val projectorLoaded = if (projectorUri.isNotBlank()) {
                        importProjector(Uri.parse(projectorUri))
                    } else {
                        prefs.edit().remove("projectorPath").remove("projectorName")
                            .remove("multimodalProbe").remove("multimodalProbeModel")
                            .remove("multimodalProbeProjector").apply()
                        false
                    }
                    emit("hfDownloadedModelLoaded", JSONObject()
                        .put("name", downloaded.optString("name"))
                        .put("projectorLoaded", projectorLoaded)
                        .put("snapshot", snapshot()))
                }
            }
        }

        @JavascriptInterface fun pickModel() {
            runOnUiThread { modelPicker.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface fun pickProjector() {
            pendingProjectorModelName = null
            runOnUiThread { projectorPicker.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface fun pickProjectorForModel(modelName: String) {
            val modelFile = File(modelsDir, modelName)
            if (modelFile.canonicalFile.parentFile != modelsDir.canonicalFile || !modelFile.isFile) {
                emit("error", JSONObject().put("message", "The selected model could not be found."))
                return
            }
            pendingProjectorModelName = modelName
            runOnUiThread { projectorPicker.launch(arrayOf("*/*")) }
        }

        @JavascriptInterface fun pickChatImage() {
            if (inference?.state?.value !is InferenceEngine.State.ModelReady) {
                emit("error", JSONObject().put("message", "Load a compatible multimodal model before attaching an image."))
                return
            }
            runOnUiThread { chatImagePicker.launch(arrayOf("image/*")) }
        }

        @JavascriptInterface fun pickChatVideo() {
            if (inference?.state?.value !is InferenceEngine.State.ModelReady) {
                emit("error", JSONObject().put("message", "Load a model before attaching a video."))
                return
            }
            runOnUiThread { chatVideoPicker.launch(arrayOf("video/*")) }
        }

        @JavascriptInterface fun pickChatFile() {
            if (inference?.state?.value !is InferenceEngine.State.ModelReady) {
                emit("error", JSONObject().put("message", "Load a model before attaching a file."))
                return
            }
            runOnUiThread {
                chatFilePicker.launch(arrayOf("text/*", "application/json", "application/xml", "application/pdf", "application/rtf"))
            }
        }

        @JavascriptInterface fun clearChatImage() {
            pendingChatImageUri = null
            pendingChatVideoUri = null
            pendingChatFileUri = null
            pendingChatMediaType = ""
        }

        @JavascriptInterface fun vibrateUi(durationMs: Int, amplitude: Int) {
            val safeDuration = durationMs.coerceIn(8, 180)
            val safeAmplitude = amplitude.coerceIn(1, 255)
            runOnUiThread {
                try {
                    val vibrator = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                        val manager = getSystemService(android.content.Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager
                        manager.defaultVibrator
                    } else {
                        @Suppress("DEPRECATION")
                        getSystemService(android.content.Context.VIBRATOR_SERVICE) as android.os.Vibrator
                    }
                    if (!vibrator.hasVibrator()) return@runOnUiThread
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                        vibrator.vibrate(android.os.VibrationEffect.createOneShot(safeDuration.toLong(), safeAmplitude))
                    } else {
                        @Suppress("DEPRECATION")
                        vibrator.vibrate(safeDuration.toLong())
                    }
                } catch (failure: Exception) {
                    appendLog("WARN", "UI vibration unavailable: ${failure.message}")
                }
            }
        }

        @JavascriptInterface fun hasMicrophonePermission(): Boolean =
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

        @JavascriptInterface fun requestMicrophonePermission() {
            runOnUiThread {
                if (hasMicrophonePermission()) {
                    emit("microphonePermission", JSONObject().put("granted", true))
                    emit("devicePermissionStatus", JSONObject().put("microphone", true))
                } else microphonePermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }
        }

        @JavascriptInterface fun openAppPermissionSettings() {
            runOnUiThread {
                val intent = android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = android.net.Uri.fromParts("package", packageName, null)
                }
                startActivity(intent)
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
            val mediaType = pendingChatMediaType
            val uri = when (mediaType) {
                "image" -> pendingChatImageUri
                "video" -> pendingChatVideoUri
                "file" -> pendingChatFileUri
                else -> null
            }
            if (uri == null) {
                emit("error", JSONObject().put("message", "Select an image, video or file before sending."))
                return
            }
            pendingChatImageUri = null
            pendingChatVideoUri = null
            pendingChatFileUri = null
            pendingChatMediaType = ""
            val message = text.trim()
            if (sending) return
            chatStopRequested = false
            inference?.beginGeneration()
            sending = true
            scope.launch(Dispatchers.IO) {
                try {
                    emit("messageStart", JSONObject())
                    val engine = readyEngine()
                    val activeName = prefs.getString("activeModel", "") ?: ""
                    val maxTokens = if (activeName.isNotBlank()) inferenceConfig(activeName).maxTokens
                        else settings().optInt("maxTokens", 512).coerceIn(16, 8192)

                    if (mediaType == "file") {
                        val mime = contentResolver.getType(uri).orEmpty().lowercase(Locale.ROOT)
                        if (mime == "application/pdf" || (queryDisplayName(uri)?.lowercase(Locale.ROOT)?.endsWith(".pdf") == true)) {
                            val projector = projectorPathForModel(activeName)
                                ?: throw IllegalStateException("Import an mmproj for the loaded model before attaching a PDF.")
                            val descriptor = contentResolver.openFileDescriptor(uri, "r")
                                ?: throw IllegalStateException("The selected PDF could not be opened.")
                            val pages = ArrayList<ByteArray>()
                            descriptor.use { fd ->
                                android.graphics.pdf.PdfRenderer(fd).use { renderer ->
                                    require(renderer.pageCount > 0) { "The selected PDF has no readable pages." }
                                    for (index in 0 until minOf(renderer.pageCount, 5)) {
                                        val page = renderer.openPage(index)
                                        try {
                                            val scale = minOf(1f, 1200f / page.width.toFloat(), 1600f / page.height.toFloat())
                                            val width = (page.width * scale).toInt().coerceAtLeast(1)
                                            val height = (page.height * scale).toInt().coerceAtLeast(1)
                                            val bitmap = android.graphics.Bitmap.createBitmap(width, height, android.graphics.Bitmap.Config.ARGB_8888)
                                            val canvas = android.graphics.Canvas(bitmap)
                                            canvas.drawColor(android.graphics.Color.WHITE)
                                            page.render(bitmap, null, null, android.graphics.pdf.PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                            val output = java.io.ByteArrayOutputStream()
                                            bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, output)
                                            bitmap.recycle()
                                            pages.add(output.toByteArray())
                                        } finally {
                                            page.close()
                                        }
                                    }
                                }
                            }
                            val prompt = message.ifBlank { "Read and analyze the attached PDF. It may contain up to five pages." }
                            engine.sendUserPromptWithMedia(prompt, projector, pages, maxTokens).collect { token ->
                                emit("token", JSONObject().put("token", token))
                            }
                        } else {
                            require(mime.startsWith("text/") || mime.contains("json") || mime.contains("xml") || mime.contains("rtf")) {
                                "Choose a text, JSON, XML, RTF or PDF file."
                            }
                            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
                                ?: throw IllegalStateException("The selected file could not be opened.")
                            require(bytes.isNotEmpty() && bytes.size <= 1024 * 1024) { "Text files must be no larger than 1 MB." }
                            val body = bytes.toString(Charsets.UTF_8)
                            val prompt = (message.ifBlank { "Please read and analyze this file." } +
                                "\\n\\n[Attached file: ${queryDisplayName(uri) ?: "document"}]\\n" + body).take(100_000)
                            engine.sendUserPrompt(prompt, maxTokens).collect { token ->
                                emit("token", JSONObject().put("token", token))
                            }
                        }
                    } else {
                        val projector = projectorPathForModel(activeName)
                            ?: throw IllegalStateException("Import an mmproj for the loaded model before attaching an image.")
                        val images = if (mediaType == "image") {
                            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
                                ?: throw IllegalStateException("The selected image could not be opened.")
                            require(bytes.isNotEmpty() && bytes.size <= 10 * 1024 * 1024) { "Image must be between 1 byte and 10 MB." }
                            listOf(bytes)
                        } else {
                            val retriever = android.media.MediaMetadataRetriever()
                            try {
                                retriever.setDataSource(this@MainActivity, uri)
                                val durationMs = retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
                                require(durationMs > 0L) { "The selected video could not be read." }
                                val frameTimes = listOf(0.1, 0.33, 0.66, 0.9).map { (durationMs * it).toLong() * 1000L }
                                frameTimes.mapNotNull { timeUs ->
                                    retriever.getFrameAtTime(timeUs, android.media.MediaMetadataRetriever.OPTION_CLOSEST_SYNC)?.let { bitmap ->
                                        val scaled = if (bitmap.width > 1280 || bitmap.height > 1600) {
                                            val scale = minOf(1280f / bitmap.width, 1600f / bitmap.height)
                                            android.graphics.Bitmap.createScaledBitmap(
                                                bitmap,
                                                (bitmap.width * scale).toInt().coerceAtLeast(1),
                                                (bitmap.height * scale).toInt().coerceAtLeast(1),
                                                true
                                            ).also { bitmap.recycle() }
                                        } else bitmap
                                        val stream = java.io.ByteArrayOutputStream()
                                        scaled.compress(android.graphics.Bitmap.CompressFormat.JPEG, 78, stream)
                                        scaled.recycle()
                                        stream.toByteArray()
                                    }
                                }.also { require(it.isNotEmpty()) { "No readable frames were found in this video." } }
                            } finally {
                                retriever.release()
                            }
                        }
                        val prompt = message.ifBlank { if (mediaType == "video") "Summarize this video." else "Describe the attached image." }
                        engine.sendUserPromptWithMedia(prompt, projector, images, maxTokens).collect { token ->
                            emit("token", JSONObject().put("token", token))
                        }
                    }
                    emit("messageComplete", JSONObject())
                } catch (e: CancellationException) {
                    emit("error", JSONObject().put("message", "Generation cancelled"))
                    throw e
                } catch (e: Exception) {
                    if (chatStopRequested) {
                        appendLog("INFO", "Chat media generation stopped by user")
                        emit("messageComplete", JSONObject())
                    } else {
                        appendLog("ERROR", "Chat media processing failed: ${e.message}")
                        emit("error", JSONObject().put("message", e.message ?: "Media processing failed"))
                    }
                } finally {
                    sending = false
                    chatStopRequested = false
                }
            }
        }

        @JavascriptInterface fun probeMultimodal() {
            scope.launch {
                try {
                    val activeName = prefs.getString("activeModel", "") ?: ""
                    val path = projectorPathForModel(activeName)
                        ?: throw IllegalStateException("Import an mmproj for the loaded model first.")
                    val engine = inference ?: throw IllegalStateException("Load a text model before probing projector compatibility.")
                    if (engine.state.value !is InferenceEngine.State.ModelReady) {
                        throw IllegalStateException("The text model must be loaded and idle before probing.")
                    }
                    val result = withContext(Dispatchers.IO) { JSONObject(engine.probeMultimodal(path)) }
                    val projectorName = File(path).name
                    prefs.edit().putString("multimodalProbe", result.toString())
                        .putString("multimodalProbeModel", activeName)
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

        @JavascriptInterface fun resetConversation() {
            scope.launch {
                try { withContext(Dispatchers.IO) { this@MainActivity.resetConversation() } }
                catch (e: Exception) { emit("conversationResetFailed", JSONObject().put("message", e.message ?: "Conversation reset failed")) }
            }
        }

        @JavascriptInterface fun deleteProjector() {
            scope.launch(Dispatchers.IO) {
                try {
                    val path = prefs.getString("projectorPath", null)
                    if (!path.isNullOrBlank()) {
                        val file = File(path)
                        require(file.canonicalFile.parentFile == projectorsDir.canonicalFile) { "Invalid projector path" }
                        if (file.exists()) require(file.isFile && file.delete()) { "Projector file could not be deleted" }
                    }
                    prefs.edit().remove("projectorPath").remove("projectorName")
                        .remove("multimodalProbe").remove("multimodalProbeModel")
                        .remove("multimodalProbeProjector").apply()
                    appendLog("INFO", "Deleted active multimodal projector")
                    emit("snapshot", snapshot())
                } catch (e: Exception) {
                    emit("error", JSONObject().put("message", e.message ?: "Projector delete failed"))
                }
            }
        }

        @JavascriptInterface fun deleteModel(name: String) {
            scope.launch(Dispatchers.IO) {
                try {
                    if (prefs.getString("activeModel", null) == name) this@MainActivity.unloadModel()
                    val file = File(modelsDir, name)
                    require(file.canonicalFile.parentFile == modelsDir.canonicalFile) { "Invalid model path" }
                    require(file.exists() && file.isFile) { "Model file not found" }
                    require(file.delete()) { "Model file could not be deleted" }
                    val metadata = try { JSONObject(prefs.getString("modelMetadata", "{}")) } catch (_: Exception) { JSONObject() }
                    metadata.remove(name)
                    val associations = try { JSONObject(prefs.getString("modelProjectors", "{}")) } catch (_: Exception) { JSONObject() }
                    associations.remove(name)
                    prefs.edit().putString("modelMetadata", metadata.toString())
                        .putString("modelProjectors", associations.toString()).apply()
                    appendLog("INFO", "Deleted model $name")
                    emit("snapshot", snapshot())
                } catch (e: Exception) { emit("error", JSONObject().put("message", e.message ?: "Delete failed")) }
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
            chatStopRequested = false
            if (settings().optString("chatMode", "local") != "remote") inference?.beginGeneration()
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
                    if (chatStopRequested) emit("messageComplete", JSONObject())
                    else emit("error", JSONObject().put("message", "Generation cancelled"))
                    throw e
                } catch (e: Exception) {
                    if (chatStopRequested) {
                        appendLog("INFO", "Chat generation stopped by user")
                        emit("messageComplete", JSONObject())
                    } else {
                        appendLog("ERROR", "Chat failed: ${e.message}")
                        emit("error", JSONObject().put("message", e.message ?: "Chat failed"))
                    }
                } finally {
                    sending = false
                    chatStopRequested = false
                }
            }
        }

        @JavascriptInterface fun stopGeneration() {
            if (!sending) return
            chatStopRequested = true
            inference?.stopGeneration()
            activeRemoteChatConnection?.disconnect()
            appendLog("INFO", "Chat generation stop requested")
        }

         @JavascriptInterface fun setKeepScreenAwake(enabled: Boolean) { runOnUiThread { if(enabled) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }; appendLog("INFO", "Keep screen awake ${if(enabled) "enabled" else "disabled"}") }

        @JavascriptInterface fun exitApp() { runOnUiThread { finishAndRemoveTask() } }

        @JavascriptInterface fun restoreDefaultsAndClearChats(): Boolean {
            if (sending) return false
            return try {
                val cleared = prefs.edit()
                    .remove("settings")
                    .remove("modelSettings")
                    .remove("serverProfiles")
                    .remove("activeServerId")
                    .remove("generatedApiKey")
                    .remove("appPasswordSalt")
                    .remove("appPasswordHash")
                    .remove("appPasswordHint")
                    .remove("appPasswordFailedAttempts")
                    .commit()
                if (!cleared) return false
                scope.launch(Dispatchers.IO) {
                    try {
                        resetConversation()
                        appendLog("INFO", "Application settings restored and chat history cleared")
                        emit("restoreDefaultsComplete", JSONObject())
                    } catch (failure: Exception) {
                        emit("restoreDefaultsFailed", JSONObject().put("message", failure.message ?: "Could not clear the active model conversation"))
                    }
                }
                true
            } catch (failure: Exception) {
                appendLog("ERROR", "Restore settings failed: ${failure.message}")
                false
            }
        }

        @JavascriptInterface fun saveSettings(json: String) {
            try {
                val value = JSONObject(json)
                prefs.edit().putString("settings", value.toString()).apply()
                appendLog("INFO", "Application settings saved")
                emit("settingsSaved", snapshot())
            } catch (e: Exception) { emit("error", JSONObject().put("message", "Settings could not be saved: ${e.message}")) }
        }

        @JavascriptInterface fun saveModelSettings(name: String, json: String) {
            try {
                val all = try { JSONObject(prefs.getString("modelSettings", "{}")) } catch (_: Exception) { JSONObject() }
                all.put(name, JSONObject(json))
                prefs.edit().putString("modelSettings", all.toString()).apply()
                appendLog("INFO", "Saved settings for $name")
                val isLoadedModel = prefs.getString("activeModel", null) == name &&
                    inference?.state?.value?.isModelLoaded == true
                if (isLoadedModel) {
                    emit("modelStatus", JSONObject().put("status", "loading").put("name", name))
                    scope.launch(Dispatchers.IO) {
                        try {
                            this@MainActivity.loadModel(name)
                            emit("modelSettingsSaved", JSONObject().put("name", name).put("reloaded", true))
                        } catch (failure: Exception) {
                            emit("error", JSONObject().put("message", failure.message ?: "Saved settings, but the model could not be reloaded."))
                        }
                    }
                } else {
                    emit("modelSettingsSaved", JSONObject().put("name", name).put("reloaded", false))
                }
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

        @JavascriptInterface fun getLogs(): String = JSONArray(prefs.getString("logs", "[]")).toString()

        @JavascriptInterface fun clearLogs() {
            appendLog("WARN", "Log cleared by user")
            prefs.edit().putString("logs", "[]").apply()
            emit("logsCleared", JSONObject())
        }
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.post {
                emit("devicePermissionStatus", JSONObject().put("microphone", checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED))
            }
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