package com.arm.aichat

import com.arm.aichat.InferenceEngine.State
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/**
 * Interface defining the core LLM inference operations.
 */
data class ModelInferenceConfig(
    val contextSize: Int = 8192,
    val threads: Int = 4,
    val temperature: Float = 0.3f,
    val topK: Int = 40,
    val topP: Float = 0.95f,
    val repeatPenalty: Float = 1.05f,
    val seed: Int = -1,
    val maxTokens: Int = 512,
    val systemPrompt: String = "",
    val computeMode: String = "auto",
    val gpuLayers: Int = 20,
    val fallbackToCpu: Boolean = true,
    val gpuBackend: String = "auto",
)

interface InferenceEngine {
    /**
     * Current state of the inference engine
     */
    fun backendInfo(): String

    /** Probe an imported mmproj against the currently loaded text model using libmtmd. */
    suspend fun probeMultimodal(mmprojPath: String): String

    /** Send one user turn with image/audio file bytes decoded by libmtmd. */
    fun sendUserPromptWithMedia(message: String, mmprojPath: String, mediaItems: List<ByteArray>, predictLength: Int = DEFAULT_PREDICT_LENGTH): Flow<String>

    val state: StateFlow<State>

    /**
     * Load a model from the given path.
     *
     * @throws UnsupportedArchitectureException if model architecture not supported
     */
    suspend fun loadModel(pathToModel: String, config: ModelInferenceConfig = ModelInferenceConfig())

    /**
     * Sends a system prompt to the loaded model
     */
    suspend fun setSystemPrompt(systemPrompt: String)

    /** Clear the current conversation while keeping the loaded model in memory. */
    suspend fun resetConversation()

    /**
     * Sends a user prompt to the loaded model and returns a Flow of generated tokens.
     */
    fun sendUserPrompt(message: String, predictLength: Int = DEFAULT_PREDICT_LENGTH): Flow<String>

    /** Reset cancellation state before a new chat turn. */
    fun beginGeneration()

    /** Request cancellation of the current prompt generation. */
    fun stopGeneration()

    /**
     * Runs a benchmark with the specified parameters.
     */
    suspend fun bench(pp: Int, tg: Int, pl: Int, nr: Int = 1): String

    /**
     * Unloads the currently loaded model.
     */
    fun cleanUp()

    /**
     * Cleans up resources when the engine is no longer needed.
     */
    fun destroy()

    /**
     * States of the inference engine
     */
    sealed class State {
        object Uninitialized : State()
        object Initializing : State()
        object Initialized : State()

        object LoadingModel : State()
        object UnloadingModel : State()
        object ModelReady : State()

        object Benchmarking : State()
        object ProcessingSystemPrompt : State()
        object ProcessingUserPrompt : State()

        object Generating : State()

        data class Error(val exception: Exception) : State()
    }

    companion object {
        const val DEFAULT_PREDICT_LENGTH = 1024
    }
}

val State.isUninterruptible
    get() = this is State.Initializing ||
        this is State.LoadingModel ||
        this is State.UnloadingModel ||
        this is State.Benchmarking ||
        this is State.ProcessingSystemPrompt ||
        this is State.ProcessingUserPrompt

val State.isModelLoaded: Boolean
    get() = this is State.ModelReady ||
        this is State.Benchmarking ||
        this is State.ProcessingSystemPrompt ||
        this is State.ProcessingUserPrompt ||
        this is State.Generating

class UnsupportedArchitectureException : Exception()