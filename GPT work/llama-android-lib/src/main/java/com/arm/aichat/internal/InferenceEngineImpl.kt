package com.arm.aichat.internal

import android.content.Context
import android.util.Log
import com.arm.aichat.InferenceEngine
import com.arm.aichat.ModelInferenceConfig
import com.arm.aichat.UnsupportedArchitectureException
import com.arm.aichat.internal.InferenceEngineImpl.Companion.getInstance
import dalvik.annotation.optimization.FastNative
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

/**
 * JNI wrapper for the llama.cpp library providing Android-friendly access to large language models.
 *
 * This class implements a singleton pattern for managing the lifecycle of a single LLM instance.
 * All operations are executed on a dedicated single-threaded dispatcher to ensure thread safety
 * with the underlying C++ native code.
 *
 * The typical usage flow is:
 * 1. Get instance via [getInstance]
 * 2. Load a model with [loadModel]
 * 3. Send prompts with [sendUserPrompt]
 * 4. Generate responses as token streams
 * 5. Perform [cleanUp] when done with a model
 * 6. Properly [destroy] when completely done
 *
 * State transitions are managed automatically and validated at each operation.
 *
 * @see ai_chat.cpp for the native implementation details
 */
internal class InferenceEngineImpl private constructor(
    private val nativeLibDir: String
) : InferenceEngine {

    companion object {
        private val TAG = InferenceEngineImpl::class.java.simpleName

        @Volatile
        private var instance: InferenceEngine? = null

        /**
         * Create or obtain [InferenceEngineImpl]'s single instance.
         *
         * @param Context for obtaining native library directory
         * @throws IllegalArgumentException if native library path is invalid
         * @throws UnsatisfiedLinkError if library failed to load
         */
        internal fun getInstance(context: Context) =
            instance ?: synchronized(this) {
                val nativeLibDir = context.applicationInfo.nativeLibraryDir
                require(nativeLibDir.isNotBlank()) { "Expected a valid native library path!" }

                try {
                    Log.i(TAG, "Instantiating InferenceEngineImpl,,,")
                    InferenceEngineImpl(nativeLibDir).also { instance = it }
                } catch (e: UnsatisfiedLinkError) {
                    Log.e(TAG, "Failed to load native library from $nativeLibDir", e)
                    throw e
                }
            }
    }

    /**
     * JNI methods
     * @see ai_chat.cpp
     */
    @FastNative
    private external fun init(nativeLibDir: String)

    @FastNative
    private external fun load(modelPath: String, gpuLayers: Int): Int

    @FastNative
    private external fun prepare(contextSize: Int, threads: Int, temperature: Float, topK: Int, topP: Float, repeatPenalty: Float, seed: Int): Int

    @FastNative
    private external fun systemInfo(): String

    @FastNative
    private external fun backendInfoNative(): String

    @FastNative
    private external fun probeMultimodalNative(mmprojPath: String): String

    @FastNative
    private external fun processUserPromptWithMedia(userPrompt: String, mmprojPath: String, mediaItems: Array<ByteArray>, predictLength: Int): Int

    @FastNative
    private external fun benchModel(pp: Int, tg: Int, pl: Int, nr: Int): String

    @FastNative
    private external fun processSystemPrompt(systemPrompt: String): Int

    @FastNative
    private external fun processUserPrompt(userPrompt: String, predictLength: Int): Int

    @FastNative
    private external fun generateNextToken(): String?

    @FastNative
    private external fun unload()

    @FastNative
    private external fun resetConversationNative(): Int

    @FastNative
    private external fun beginGenerationNative()

    @FastNative
    private external fun stopGenerationNative()

    @FastNative
    private external fun shutdown()

    private val _state =
        MutableStateFlow<InferenceEngine.State>(InferenceEngine.State.Uninitialized)
    override val state: StateFlow<InferenceEngine.State> = _state.asStateFlow()

    private var _readyForSystemPrompt = false
    @Volatile
    private var _cancelGeneration = false
    @Volatile
    private var nativeLibraryLoaded = false
    @Volatile
    private var nativeInitialized = false

    /**
     * Single-threaded coroutine dispatcher & scope for LLama asynchronous operations
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    private val llamaDispatcher = Dispatchers.IO.limitedParallelism(1)
    private val llamaScope = CoroutineScope(llamaDispatcher + SupervisorJob())

    init {
        llamaScope.launch {
            try {
                check(_state.value is InferenceEngine.State.Uninitialized) {
                    "Cannot load native library in ${_state.value.javaClass.simpleName}!"
                }
                _state.value = InferenceEngine.State.Initializing
                Log.i(TAG, "Loading native library...")
                System.loadLibrary("ai-chat")
                nativeLibraryLoaded = true
                init(nativeLibDir)
                nativeInitialized = true
                _state.value = InferenceEngine.State.Initialized
                Log.i(TAG, "Native library loaded! System info: \n${systemInfo()}")

            } catch (e: CancellationException) {
                throw e
            } catch (failure: Throwable) {
                val error = failure as? Exception
                    ?: RuntimeException("Native inference engine initialization failed", failure)
                Log.e(TAG, "Failed to load native library", failure)
                if (nativeLibraryLoaded) {
                    try { shutdown() } catch (cleanupError: Throwable) {
                        Log.e(TAG, "Backend cleanup after initialization failure also failed", cleanupError)
                    }
                    nativeInitialized = false
                    nativeLibraryLoaded = false
                }
                _state.value = InferenceEngine.State.Error(error)
            }
        }
    }

    override fun backendInfo(): String = try { backendInfoNative() } catch (_: Exception) { "Unavailable" }

    override suspend fun probeMultimodal(mmprojPath: String): String = withContext(llamaDispatcher) {
        check(_state.value is InferenceEngine.State.ModelReady) { "A model must be loaded before probing multimodal support" }
        probeMultimodalNative(mmprojPath)
    }

    /**
     * Load the LLM
     */
    override suspend fun loadModel(pathToModel: String, config: ModelInferenceConfig) =
        withContext(llamaDispatcher) {
            check(_state.value is InferenceEngine.State.Initialized) {
                "Cannot load model in ${_state.value.javaClass.simpleName}!"
            }

            try {
                Log.i(TAG, "Checking access to model file... \n$pathToModel")
                File(pathToModel).let {
                    require(it.exists()) { "File not found" }
                    require(it.isFile) { "Not a valid file" }
                    require(it.canRead()) { "Cannot read file" }
                }

                Log.i(TAG, "Loading model... \n$pathToModel")
                _readyForSystemPrompt = false
                _state.value = InferenceEngine.State.LoadingModel
                val backend = backendInfo()
                val backendDetected = backend.isNotBlank() &&
                    !backend.equals("CPU only", ignoreCase = true) &&
                    !backend.equals("CPU", ignoreCase = true) &&
                    !backend.equals("Unavailable", ignoreCase = true) &&
                    !backend.equals("Not initialized", ignoreCase = true)
                val gpuAvailable = backendDetected &&
                    (config.gpuBackend.equals("auto", ignoreCase = true) ||
                        backend.contains(config.gpuBackend, ignoreCase = true))
                val gpuLayers = when (config.computeMode.lowercase()) {
                    "gpu" -> {
                        if (!gpuAvailable) throw IOException("GPU-only mode was selected, but no compatible Vulkan backend/device is available.")
                        -1
                    }
                    "hybrid" -> {
                        if (gpuAvailable) config.gpuLayers.coerceIn(1, 999)
                        else if (config.fallbackToCpu) 0
                        else throw IOException("CPU + GPU mode was selected, but no compatible Vulkan backend/device is available.")
                    }
                    "auto" -> if (gpuAvailable) config.gpuLayers.coerceIn(1, 999) else if (config.fallbackToCpu) 0 else throw IOException("Automatic GPU selection found no compatible backend and CPU fallback is disabled.")
                    else -> 0
                }
                Log.i(TAG, "Compute selection=${config.computeMode}, backend=$backend, effectiveGpuLayers=$gpuLayers")
                load(pathToModel, gpuLayers).let {
                    if (it == 2) throw IOException("GPU execution was selected, but this llama.cpp build has no compatible GPU backend. Rebuild with Vulkan support or choose CPU.")
                    if (it != 0) throw UnsupportedArchitectureException()
                }
                prepare(
                    config.contextSize.coerceIn(512, 32768),
                    config.threads.coerceIn(1, 16),
                    config.temperature.coerceIn(0f, 2f),
                    config.topK.coerceIn(0, 200),
                    config.topP.coerceIn(0.01f, 1f),
                    config.repeatPenalty.coerceIn(1f, 2f),
                    config.seed,
                ).let {
                    if (it != 0) throw IOException("Failed to prepare resources")
                }
                Log.i(TAG, "Model loaded!")
                _readyForSystemPrompt = true

                _cancelGeneration = false
                _state.value = InferenceEngine.State.ModelReady
            } catch (failure: Throwable) {
                val error = failure as? Exception ?: RuntimeException("Model loading failed", failure)
                Log.e(TAG, (error.message ?: "Error loading model") + "\n" + pathToModel, failure)
                _state.value = InferenceEngine.State.Error(error)
                throw error
            }
        }

    /**
     * Process the plain text system prompt
     *
     * TODO-han.yin: return error code if system prompt not correct processed?
     */
    override suspend fun setSystemPrompt(prompt: String) =
        withContext(llamaDispatcher) {
            require(prompt.isNotBlank()) { "Cannot process empty system prompt!" }
            check(_readyForSystemPrompt) { "System prompt must be set ** RIGHT AFTER ** model loaded!" }
            check(_state.value is InferenceEngine.State.ModelReady) {
                "Cannot process system prompt in ${_state.value.javaClass.simpleName}!"
            }

            Log.i(TAG, "Sending system prompt...")
            _readyForSystemPrompt = false
            _state.value = InferenceEngine.State.ProcessingSystemPrompt
            try {
                processSystemPrompt(prompt).let { result ->
                    if (result != 0) throw IOException("Failed to process system prompt (code $result)")
                }
                Log.i(TAG, "System prompt processed! Awaiting user prompt...")
                _state.value = InferenceEngine.State.ModelReady
            } catch (e: CancellationException) {
                _state.value = InferenceEngine.State.ModelReady
                throw e
            } catch (failure: Throwable) {
                val error = failure as? Exception ?: RuntimeException("System prompt processing failed", failure)
                _state.value = InferenceEngine.State.Error(error)
                throw error
            }
        }

    override suspend fun resetConversation() = withContext(llamaDispatcher) {
        check(_state.value is InferenceEngine.State.ModelReady) {
            "Cannot reset conversation in ${_state.value.javaClass.simpleName}"
        }
        try {
            resetConversationNative().let { result ->
                if (result != 0) throw IOException("Native conversation reset failed: $result")
            }
            _readyForSystemPrompt = true
            _cancelGeneration = false
            _state.value = InferenceEngine.State.ModelReady
        } catch (failure: Throwable) {
            val error = failure as? Exception ?: RuntimeException("Conversation reset failed", failure)
            _state.value = InferenceEngine.State.Error(error)
            throw error
        }
    }

    /**
     * Send plain text user prompt to LLM, which starts generating tokens in a [Flow]
     */
    override fun sendUserPrompt(
        message: String,
        predictLength: Int,
    ): Flow<String> = flow {
        require(message.isNotEmpty()) { "User prompt discarded due to being empty!" }
        check(_state.value is InferenceEngine.State.ModelReady) {
            "User prompt discarded due to: ${_state.value.javaClass.simpleName}"
        }

        try {
            Log.i(TAG, "Sending user prompt...")
            _readyForSystemPrompt = false
            _state.value = InferenceEngine.State.ProcessingUserPrompt

            val promptResult = processUserPrompt(message, predictLength)
            if (promptResult == 3 && _cancelGeneration) {
                _cancelGeneration = false
                _state.value = InferenceEngine.State.ModelReady
                return@flow
            }
            if (promptResult != 0) {
                throw IOException("Failed to process user prompt (native code $promptResult)")
            }

            Log.i(TAG, "User prompt processed. Generating assistant prompt...")
            _state.value = InferenceEngine.State.Generating
            while (!_cancelGeneration) {
                generateNextToken()?.let { utf8token ->
                    if (utf8token.isNotEmpty()) emit(utf8token)
                } ?: break
            }
            if (_cancelGeneration) {
                Log.i(TAG, "Assistant generation aborted per requested.")
            } else {
                Log.i(TAG, "Assistant generation complete. Awaiting user prompt...")
            }
            _cancelGeneration = false
            _state.value = InferenceEngine.State.ModelReady
        } catch (e: CancellationException) {
            Log.i(TAG, "Assistant generation's flow collection cancelled.")
            _state.value = InferenceEngine.State.ModelReady
            throw e
        } catch (failure: Throwable) {
            val error = failure as? Exception ?: RuntimeException("Inference generation failed", failure)
            Log.e(TAG, "Error during generation!", failure)
            _state.value = InferenceEngine.State.Error(error)
            throw error
        }
    }.flowOn(llamaDispatcher)

    override fun sendUserPromptWithMedia(
        message: String,
        mmprojPath: String,
        mediaItems: List<ByteArray>,
        predictLength: Int,
    ): Flow<String> = flow {
        require(mediaItems.isNotEmpty()) { "At least one image or audio attachment is required" }
        require(mediaItems.size <= 4) { "Attach up to four media files per message" }
        require(mmprojPath.isNotBlank()) { "A compatible multimodal projector is required" }
        check(_state.value is InferenceEngine.State.ModelReady) {
            "Media prompt discarded due to: ${_state.value.javaClass.simpleName}"
        }

        try {
            Log.i(TAG, "Sending multimodal prompt; attachments=${mediaItems.size}, promptChars=${message.length}")
            _readyForSystemPrompt = false
            _state.value = InferenceEngine.State.ProcessingUserPrompt
            val result = processUserPromptWithMedia(message, mmprojPath, mediaItems.toTypedArray(), predictLength)
            if (result == 3 && _cancelGeneration) {
                _cancelGeneration = false
                _state.value = InferenceEngine.State.ModelReady
                return@flow
            }
            if (result != 0) throw IOException("Multimodal input processing failed (code $result)")
            _state.value = InferenceEngine.State.Generating
            while (!_cancelGeneration) {
                generateNextToken()?.let { token ->
                    if (token.isNotEmpty()) emit(token)
                } ?: break
            }
            _cancelGeneration = false
            _state.value = InferenceEngine.State.ModelReady
        } catch (e: CancellationException) {
            _state.value = InferenceEngine.State.ModelReady
            throw e
        } catch (failure: Throwable) {
            val error = failure as? Exception ?: RuntimeException("Multimodal inference failed", failure)
            Log.e(TAG, "Error during multimodal generation", failure)
            _state.value = InferenceEngine.State.Error(error)
            throw error
        }
    }.flowOn(llamaDispatcher)

    override fun beginGeneration() {
        _cancelGeneration = false
        beginGenerationNative()
    }

    override fun stopGeneration() {
        _cancelGeneration = true
        stopGenerationNative()
    }

    /**
     * Benchmark the model
     */
    override suspend fun bench(pp: Int, tg: Int, pl: Int, nr: Int): String =
        withContext(llamaDispatcher) {
            check(_state.value is InferenceEngine.State.ModelReady) {
                "Benchmark request discarded due to: $state"
            }
            Log.i(TAG, "Start benchmark (pp: $pp, tg: $tg, pl: $pl, nr: $nr)")
            _readyForSystemPrompt = false   // Just to be safe
            _state.value = InferenceEngine.State.Benchmarking
            try {
                benchModel(pp, tg, pl, nr).also {
                    _state.value = InferenceEngine.State.ModelReady
                }
            } catch (failure: Throwable) {
                val error = failure as? Exception ?: RuntimeException("Model benchmark failed", failure)
                _state.value = InferenceEngine.State.Error(error)
                throw error
            }
        }

    /**
     * Unloads the model and frees resources, or reset error states
     */
    override fun cleanUp() {
        _cancelGeneration = true
        runBlocking(llamaDispatcher) {
            if (!nativeInitialized) {
                Log.w(TAG, "Cleanup requested before native backend initialization; preserving initialization error")
                return@runBlocking
            }
            _readyForSystemPrompt = false
            _state.value = InferenceEngine.State.UnloadingModel
            try {
                // Native unload is null-safe and also releases partially-created model/context state.
                unload()
                _state.value = InferenceEngine.State.Initialized
                Log.i(TAG, "Model resources released; backend remains initialized")
            } catch (failure: Throwable) {
                val error = failure as? Exception ?: RuntimeException("Native model cleanup failed", failure)
                _state.value = InferenceEngine.State.Error(error)
                Log.e(TAG, "Failed to release model resources", failure)
                throw error
            }
        }
    }

    /**
     * Stop inference and release model/context plus the llama.cpp backend.
     * Safe to call more than once, including during Activity destruction.
     */
    override fun destroy() {
        _cancelGeneration = true
        try {
            runBlocking(llamaDispatcher) {
                _readyForSystemPrompt = false
                if (nativeInitialized) {
                    try {
                        unload()
                    } finally {
                        shutdown()
                        nativeInitialized = false
                        nativeLibraryLoaded = false
                    }
                }
                _state.value = InferenceEngine.State.Uninitialized
            }
        } catch (failure: Throwable) {
            Log.e(TAG, "Inference engine destruction failed", failure)
        } finally {
            llamaScope.cancel()
            synchronized(Companion) {
                if (instance === this) instance = null
            }
        }
    }
}