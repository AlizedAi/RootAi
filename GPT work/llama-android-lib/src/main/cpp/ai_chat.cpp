#include <android/log.h>
#include <jni.h>
#include <iomanip>
#include <cmath>
#include <string>
#include <unistd.h>
#include <sampling.h>

#include "logging.h"
#include "chat.h"
#include "common.h"
#include "llama.h"
#include "ggml-backend.h"
#include "mtmd.h"
#include "mtmd-helper.h"
#include <sstream>
#include <vector>
#include <memory>

template<class T>
static std::string join(const std::vector<T> &values, const std::string &delim) {
    std::ostringstream str;
    for (size_t i = 0; i < values.size(); i++) {
        str << values[i];
        if (i < values.size() - 1) { str << delim; }
    }
    return str.str();
}

static std::string get_backend(bool log_details = false);

/**
 * LLama resources: context, model, batch and sampler
 */
constexpr int   OVERFLOW_HEADROOM       = 4;

static int                              g_context_size = 8192;
static int                              g_batch_size = 512;
static int                              g_threads = 4;
static float                            g_temperature = 0.3f;
static int                              g_top_k = 40;
static float                            g_top_p = 0.95f;
static float                            g_repeat_penalty = 1.05f;
static uint32_t                         g_seed = LLAMA_DEFAULT_SEED;

static llama_model                      * g_model;
static llama_context                    * g_context;
static common_batch                       g_batch;
static common_chat_templates_ptr          g_chat_templates;
static common_sampler                   * g_sampler;

extern "C"
JNIEXPORT void JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_init(JNIEnv *env, jobject /*unused*/, jstring nativeLibDir) {
    // Route ggml, llama.cpp and libmtmd helper diagnostics to Android logcat.
    ggml_log_set(aichat_android_log_callback, nullptr);
    llama_log_set(aichat_android_log_callback, nullptr);
    mtmd_helper_log_set(aichat_android_log_callback, nullptr);

    // Loading all CPU backend variants
    const auto *path_to_backend = env->GetStringUTFChars(nativeLibDir, 0);
    LOGi("Loading backends from %s", path_to_backend);
    ggml_backend_load_all_from_path(path_to_backend);
    env->ReleaseStringUTFChars(nativeLibDir, path_to_backend);

    // Initialize backends
    llama_backend_init();
    // Re-assert all callbacks after backend initialization so engine and mtmd
    // diagnostics continue to reach the app's persistent logcat collector.
    ggml_log_set(aichat_android_log_callback, nullptr);
    llama_log_set(aichat_android_log_callback, nullptr);
    mtmd_helper_log_set(aichat_android_log_callback, nullptr);
    const std::string inventory = get_backend(true);
    LOGi("Backend initialization complete. Runtime inventory: %s", inventory.c_str());
    LOGi("llama.cpp, ggml and libmtmd log handlers are connected to Android logcat.");
}

extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_load(JNIEnv *env, jobject, jstring jmodel_path, jint gpu_layers) {
    llama_model_params model_params = llama_model_default_params();
    if (gpu_layers != 0) {
        bool gpu_backend = false;
        for (size_t i = 0; i < ggml_backend_reg_count(); ++i) {
            auto * reg = ggml_backend_reg_get(i);
            const char * name = ggml_backend_reg_name(reg);
            const size_t device_count = ggml_backend_reg_dev_count(reg);
            LOGi("Backend %s reports %zu available device(s)", name ? name : "unknown", device_count);
            if (name && std::string(name) != "CPU" && device_count > 0) { gpu_backend = true; break; }
        }
        if (!gpu_backend) {
            LOGe("GPU requested but no non-CPU ggml backend is loaded");
            return 2;
        }
    }
    model_params.n_gpu_layers = gpu_layers;
    LOGi("Model load requested; gpu_layers=%d", gpu_layers);

    const auto *model_path = env->GetStringUTFChars(jmodel_path, 0);
    LOGd("%s: Loading model from: \n%s\n", __func__, model_path);

    auto *model = llama_model_load_from_file(model_path, model_params);
    env->ReleaseStringUTFChars(jmodel_path, model_path);
    if (!model) {
        LOGe("llama_model_load_from_file returned null; model load failed.");
        return 1;
    }
    LOGi("GGUF model loaded successfully; GPU layers requested=%d", gpu_layers);
    g_model = model;
    return 0;
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_probeMultimodalNative(
        JNIEnv *env, jobject /*unused*/, jstring jmmproj_path) {
    if (!g_model || !jmmproj_path) {
        return env->NewStringUTF("{\"compatible\":false,\"vision\":false,\"audio\":false,\"video\":false,\"reason\":\"No loaded text model or projector path\"}");
    }

    const char *mmproj_path = env->GetStringUTFChars(jmmproj_path, nullptr);
    mtmd_context_params params = mtmd_context_params_default();
    params.use_gpu = false;
    params.n_threads = std::max(1, std::min(g_threads, (int) sysconf(_SC_NPROCESSORS_ONLN)));
    params.print_timings = false;
    params.warmup = false;
    mtmd_context *candidate = mtmd_init_from_file(mmproj_path, g_model, params);
    env->ReleaseStringUTFChars(jmmproj_path, mmproj_path);

    if (!candidate) {
        LOGw("libmtmd rejected projector compatibility probe");
        return env->NewStringUTF("{\"compatible\":false,\"vision\":false,\"audio\":false,\"video\":false,\"reason\":\"Projector could not be loaded with the active model\"}");
    }

    const mtmd_helper_cap capabilities = mtmd_helper_get_capabilities(g_model, candidate);
    const bool vision = capabilities.vision && mtmd_support_vision(candidate);
    const bool audio = capabilities.audio && mtmd_support_audio(candidate) && mtmd_get_audio_sample_rate(candidate) > 0;
    const bool video = capabilities.video;
    const bool chat = capabilities.chat;
    const bool text_gen = capabilities.text_gen;

    // This is a probe only: release projector weights immediately to avoid
    // retaining a second large model in RAM until the media input path is used.
    mtmd_free(candidate);
    LOGi("libmtmd projector probe: compatible=%d vision=%d audio=%d video=%d chat=%d text_gen=%d",
         ((vision || audio) && chat && text_gen), vision, audio, video, chat, text_gen);

    std::ostringstream result;
    result << "{\"compatible\":" << ((vision || audio) && chat && text_gen ? "true" : "false")
           << ",\"vision\":" << (vision ? "true" : "false")
           << ",\"audio\":" << (audio ? "true" : "false")
           << ",\"video\":" << (video ? "true" : "false")
           << ",\"chat\":" << (chat ? "true" : "false")
           << ",\"textGeneration\":" << (text_gen ? "true" : "false")
           << ",\"reason\":\"Capability report from libmtmd using the active text model and this projector\"}";
    return env->NewStringUTF(result.str().c_str());
}

static llama_context *init_context(llama_model *model, const int n_ctx) {
    if (!model) {
        LOGe("%s: model cannot be null", __func__);
        return nullptr;
    }

    // Thread count is configured per model and clamped by the Kotlin boundary.
    const int available_threads = std::max(1, (int) sysconf(_SC_NPROCESSORS_ONLN));
    const int n_threads = std::max(1, std::min(g_threads, available_threads));
    LOGi("%s: Using %d threads", __func__, n_threads);

    // Context parameters setup
    llama_context_params ctx_params = llama_context_default_params();
    const int trained_context_size = llama_model_n_ctx_train(model);
    if (n_ctx > trained_context_size) {
        LOGw("%s: Model was trained with only %d context size! Enforcing %d context size...",
             __func__, trained_context_size, n_ctx);
    }
    ctx_params.n_ctx = n_ctx;
    ctx_params.n_batch = g_batch_size;
    ctx_params.n_ubatch = g_batch_size;
    ctx_params.n_threads = n_threads;
    ctx_params.n_threads_batch = n_threads;
    auto *context = llama_init_from_model(g_model, ctx_params);
    if (context == nullptr) {
        LOGe("%s: llama_new_context_with_model() returned null)", __func__);
    }
    return context;
}

static common_sampler *new_sampler() {
    common_params_sampling sparams;
    sparams.seed = g_seed;
    sparams.temp = g_temperature;
    sparams.top_k = g_top_k;
    sparams.top_p = g_top_p;
    sparams.penalty_repeat = g_repeat_penalty;
    sparams.samplers = {
        COMMON_SAMPLER_TYPE_PENALTIES,
        COMMON_SAMPLER_TYPE_TOP_K,
        COMMON_SAMPLER_TYPE_TOP_P,
        COMMON_SAMPLER_TYPE_TEMPERATURE,
    };
    return common_sampler_init(g_model, sparams);
}

extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_prepare(
        JNIEnv * /*env*/, jobject /*unused*/,
        jint context_size, jint threads, jfloat temperature,
        jint top_k, jfloat top_p, jfloat repeat_penalty, jint seed) {
    g_context_size = std::max(512, std::min(32768, (int) context_size));
    g_threads = std::max(1, std::min(16, (int) threads));
    g_temperature = std::max(0.0f, std::min(2.0f, (float) temperature));
    g_top_k = std::max(0, std::min(200, (int) top_k));
    g_top_p = std::max(0.01f, std::min(1.0f, (float) top_p));
    g_repeat_penalty = std::max(1.0f, std::min(2.0f, (float) repeat_penalty));
    g_seed = seed < 0 ? LLAMA_DEFAULT_SEED : (uint32_t) seed;
    LOGi("Inference config: context=%d threads=%d temperature=%.3f top_k=%d top_p=%.3f repeat_penalty=%.3f seed=%u",
         g_context_size, g_threads, g_temperature, g_top_k, g_top_p, g_repeat_penalty, g_seed);

    auto *context = init_context(g_model, g_context_size);
    if (!context) { return 1; }
    g_context = context;
    g_batch = common_batch(context);
    g_chat_templates = common_chat_templates_init(g_model, "");
    g_sampler = new_sampler();
    const bool explicit_template = common_chat_templates_was_explicit(g_chat_templates.get());
    const std::string template_source = common_chat_templates_source(g_chat_templates.get());
    const std::string template_preview = template_source.substr(0, 180);
    bool supports_thinking = false;
    try {
        supports_thinking = common_chat_templates_support_enable_thinking(g_chat_templates.get());
    } catch (const std::exception & e) {
        LOGw("Could not probe model thinking support during initialization: %s", e.what());
    }
    LOGi("Chat template diagnostics: explicit=%d jinja=enabled supports_thinking=%d source_bytes=%zu preview=%s",
         explicit_template, supports_thinking, template_source.size(), template_preview.c_str());
    return 0;
}

static std::string get_backend(bool log_details) {
    std::vector<std::string> backends;
    const size_t registry_count = ggml_backend_reg_count();
    if (log_details) LOGi("Enumerating %zu registered ggml backend(s)", registry_count);

    for (size_t i = 0; i < registry_count; ++i) {
        auto * reg = ggml_backend_reg_get(i);
        const char * raw_name = ggml_backend_reg_name(reg);
        const std::string name = raw_name ? raw_name : "unknown";
        const size_t device_count = ggml_backend_reg_dev_count(reg);
        if (log_details) LOGi("Backend registry: name=%s devices=%zu", name.c_str(), device_count);

        for (size_t j = 0; j < device_count; ++j) {
            auto * device = ggml_backend_reg_dev_get(reg, j);
            const char * raw_device_name = ggml_backend_dev_name(device);
            const char * raw_description = ggml_backend_dev_description(device);
            const std::string device_name = raw_device_name ? raw_device_name : "unknown";
            const std::string description = raw_description ? raw_description : "";
            size_t free_memory = 0;
            size_t total_memory = 0;
            ggml_backend_dev_memory(device, &free_memory, &total_memory);

            if (log_details) LOGi("Backend device: backend=%s index=%zu name=%s description=%s free_bytes=%zu total_bytes=%zu",
                 name.c_str(), j, device_name.c_str(), description.c_str(), free_memory, total_memory);

            if (name != "CPU") {
                std::ostringstream item;
                item << name << " [" << device_name;
                if (!description.empty() && description != device_name) item << " / " << description;
                if (total_memory > 0) {
                    item << " / " << std::fixed << std::setprecision(2)
                         << (static_cast<double>(free_memory) / 1073741824.0)
                         << "/" << (static_cast<double>(total_memory) / 1073741824.0) << " GiB free/total";
                }
                item << "]";
                backends.push_back(item.str());
            }
        }
    }

    if (backends.empty()) {
        if (log_details) LOGw("No non-CPU ggml backend device is registered; CPU inference remains available.");
        return "CPU";
    }
    return join(backends, ", ");
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_systemInfo(JNIEnv *env, jobject /*unused*/) {
    return env->NewStringUTF(llama_print_system_info());
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_backendInfoNative(JNIEnv *env, jobject /*unused*/) {
    const std::string inventory = get_backend();
    const std::string result = inventory == "CPU" ? "CPU only" : inventory;
    return env->NewStringUTF(result.c_str());
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_benchModel(JNIEnv *env, jobject /*unused*/, jint pp, jint tg,
                                                      jint pl, jint nr) {
    auto *context = init_context(g_model, pp);
    if (!context) {
        const auto *const err_msg = "Fail to init_context! Bench aborted.";
        LOGe(err_msg);
        return env->NewStringUTF(err_msg);
    }

    auto pp_avg = 0.0;
    auto tg_avg = 0.0;
    auto pp_std = 0.0;
    auto tg_std = 0.0;

    const uint32_t n_ctx = llama_n_ctx(context);
    LOGi("n_ctx = %d", n_ctx);

    int i, j;
    int nri;
    for (nri = 0; nri < nr; nri++) {
        LOGi("Benchmark prompt processing (pp = %d)", pp);

        common_batch batch(context);

        const int n_tokens = pp;
        for (i = 0; i < n_tokens; i++) {
            batch.add(0, i, 0, false);
        }

        batch.set_output(batch.size() - 1, true);
        llama_memory_clear(llama_get_memory(context), false);

        const auto t_pp_start = ggml_time_us();
        if (llama_process(context, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
            LOGe("llama_decode() failed during prompt processing");
        }
        const auto t_pp_end = ggml_time_us();

        // bench text generation

        LOGi("Benchmark text generation (tg = %d)", tg);

        llama_memory_clear(llama_get_memory(context), false);
        const auto t_tg_start = ggml_time_us();
        for (i = 0; i < tg; i++) {
            batch.clear();
            for (j = 0; j < pl; j++) {
                batch.add(0, i, j, true);
            }

            if (llama_process(context, LLAMA_PROCESS_TYPE_DECODE, batch.get()) != 0) {
                LOGe("llama_decode() failed during text generation");
            }
        }
        const auto t_tg_end = ggml_time_us();

        llama_memory_clear(llama_get_memory(context), false);

        const auto t_pp = double(t_pp_end - t_pp_start) / 1000000.0;
        const auto t_tg = double(t_tg_end - t_tg_start) / 1000000.0;

        const auto speed_pp = double(pp) / t_pp;
        const auto speed_tg = double(pl * tg) / t_tg;

        pp_avg += speed_pp;
        tg_avg += speed_tg;

        pp_std += speed_pp * speed_pp;
        tg_std += speed_tg * speed_tg;

        LOGi("pp %f t/s, tg %f t/s", speed_pp, speed_tg);
    }

    llama_free(context);

    pp_avg /= double(nr);
    tg_avg /= double(nr);

    if (nr > 1) {
        pp_std = sqrt(pp_std / double(nr - 1) - pp_avg * pp_avg * double(nr) / double(nr - 1));
        tg_std = sqrt(tg_std / double(nr - 1) - tg_avg * tg_avg * double(nr) / double(nr - 1));
    } else {
        pp_std = 0;
        tg_std = 0;
    }

    char model_desc[128];
    llama_model_desc(g_model, model_desc, sizeof(model_desc));

    const auto model_size = double(llama_model_size(g_model)) / 1024.0 / 1024.0 / 1024.0;
    const auto model_n_params = double(llama_model_n_params(g_model)) / 1e9;

    const auto backend = get_backend();
    std::stringstream result;
    result << std::setprecision(3);
    result << "| model | size | params | backend | test | t/s |\n";
    result << "| --- | --- | --- | --- | --- | --- |\n";
    result << "| " << model_desc << " | " << model_size << "GiB | " << model_n_params << "B | "
           << backend << " | pp " << pp << " | " << pp_avg << " ± " << pp_std << " |\n";
    result << "| " << model_desc << " | " << model_size << "GiB | " << model_n_params << "B | "
           << backend << " | tg " << tg << " | " << tg_avg << " ± " << tg_std << " |\n";
    return env->NewStringUTF(result.str().c_str());
}


/**
 * Completion loop's long-term states:
 * - chat management
 * - position tracking
 */
constexpr const char *ROLE_SYSTEM       = "system";
constexpr const char *ROLE_USER         = "user";
constexpr const char *ROLE_ASSISTANT    = "assistant";

static std::vector<common_chat_msg> chat_msgs;
static llama_pos system_prompt_position;
static llama_pos current_position;

static void reset_long_term_states(const bool clear_kv_cache = true) {
    chat_msgs.clear();
    system_prompt_position = 0;
    current_position = 0;

    if (clear_kv_cache)
        llama_memory_clear(llama_get_memory(g_context), false);
}

/**
 * TODO-hyin: implement sliding-window version as a better alternative
 *
 * Context shifting by discarding the older half of the tokens appended after system prompt:
 * - take the [system_prompt_position] first tokens from the original prompt
 * - take half of the last (system_prompt_position - system_prompt_position) tokens
 * - recompute the logits in batches
 */
static void shift_context() {
    const int n_discard = (current_position - system_prompt_position) / 2;
    LOGi("%s: Discarding %d tokens", __func__, n_discard);
    llama_memory_seq_rm(llama_get_memory(g_context), 0, system_prompt_position, system_prompt_position + n_discard);
    llama_memory_seq_add(llama_get_memory(g_context), 0, system_prompt_position + n_discard, current_position, -n_discard);
    current_position -= n_discard;
    LOGi("%s: Context shifting done! Current position: %d", __func__, current_position);
}

static std::string chat_add_and_format(const std::string &role, const std::string &content) {
    common_chat_msg new_msg;
    new_msg.role = role;
    new_msg.content = content;
    const size_t history_count = chat_msgs.size();
    // Use the model's actual GGUF Jinja template. The legacy formatter cannot
    // represent all current Gemma 3 / Qwen 3 template rules and control tokens.
    auto formatted = common_chat_format_single(
            g_chat_templates.get(), chat_msgs, new_msg, role == ROLE_USER, /* use_jinja */ true);
    if (formatted.empty() && role != ROLE_SYSTEM && !content.empty()) {
        LOGe("Chat template produced an empty %s prompt (history=%zu, input_bytes=%zu)",
             role.c_str(), history_count, content.size());
    }
    chat_msgs.push_back(new_msg);
    LOGi("%s: Jinja formatted %s message (history=%zu input_bytes=%zu formatted_bytes=%zu)",
         __func__, role.c_str(), history_count, content.size(), formatted.size());
    return formatted;
}

/**
 * Completion loop's short-term states:
 * - stop generation position
 * - token chars caching
 * - current assistant message being generated
 */
static llama_pos stop_generation_position;
static std::string cached_token_chars;
static std::ostringstream assistant_ss;

static bool assistant_message_committed = false;
static int generation_token_count = 0;
static llama_token last_generated_token = LLAMA_TOKEN_NULL;
static int same_token_run = 0;
static int max_same_token_run = 0;

static void reset_short_term_states() {
    stop_generation_position = 0;
    cached_token_chars.clear();
    assistant_ss.str("");
    assistant_message_committed = false;
    generation_token_count = 0;
    last_generated_token = LLAMA_TOKEN_NULL;
    same_token_run = 0;
    max_same_token_run = 0;
}

static void finalize_assistant_message(const char *reason) {
    if (assistant_message_committed) return;
    const std::string output = assistant_ss.str();
    if (!output.empty()) {
        chat_add_and_format(ROLE_ASSISTANT, output);
    }
    assistant_message_committed = true;
    LOGi("Generation finished: reason=%s tokens=%d output_bytes=%zu max_consecutive_same_token=%d",
         reason, generation_token_count, output.size(), max_same_token_run);
}

static int decode_tokens_in_batches(
        llama_context *context,
        common_batch &batch,
        const llama_tokens &tokens,
        const llama_pos start_pos,
        const bool compute_last_logit = false) {
    // Process tokens in batches using the global batch
    LOGd("%s: Decode %d tokens starting at position %d", __func__, (int) tokens.size(), start_pos);
    for (int i = 0; i < (int) tokens.size(); i += g_batch_size) {
        const int cur_batch_size = std::min((int) tokens.size() - i, g_batch_size);
        batch.clear();
        LOGv("%s: Preparing a batch size of %d starting at: %d", __func__, cur_batch_size, i);

        // Shift context if current batch cannot fit into the context
        if (start_pos + i + cur_batch_size >= g_context_size - OVERFLOW_HEADROOM) {
            LOGw("%s: Current batch won't fit into context! Shifting...", __func__);
            shift_context();
        }

        // Add tokens to the batch with proper positions
        for (int j = 0; j < cur_batch_size; j++) {
            const llama_token token_id = tokens[i + j];
            const llama_pos position = start_pos + i + j;
            const bool want_logit = compute_last_logit && (i + j == tokens.size() - 1);
            batch.add(token_id, position, 0, want_logit);
        }

        // Decode this batch
        const int decode_result = llama_process(context, LLAMA_PROCESS_TYPE_DECODE, batch.get());
        if (decode_result) {
            LOGe("%s: llama_decode failed w/ %d", __func__, decode_result);
            return 1;
        }
    }
    return 0;
}

extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_processSystemPrompt(
        JNIEnv *env,
        jobject /*unused*/,
        jstring jsystem_prompt
) {
    // Reset long-term & short-term states
    reset_long_term_states();
    reset_short_term_states();

    // Obtain system prompt from JEnv
    const auto *system_prompt = env->GetStringUTFChars(jsystem_prompt, nullptr);
    LOGd("%s: System prompt received (%zu bytes)", __func__, std::char_traits<char>::length(system_prompt));
    std::string formatted_system_prompt(system_prompt);

    // Format system prompt if applicable
    const bool has_chat_template = common_chat_templates_was_explicit(g_chat_templates.get());
    if (has_chat_template) {
        formatted_system_prompt = chat_add_and_format(ROLE_SYSTEM, system_prompt);
    }
    env->ReleaseStringUTFChars(jsystem_prompt, system_prompt);

    // Tokenize system prompt
    const auto system_tokens = common_tokenize(g_context, formatted_system_prompt,
                                               has_chat_template, has_chat_template);
    LOGd("%s: Tokenized system prompt into %zu tokens", __func__, system_tokens.size());

    // Handle context overflow
    const int max_batch_size = g_context_size - OVERFLOW_HEADROOM;
    if ((int) system_tokens.size() > max_batch_size) {
        LOGe("%s: System prompt too long for context! %d tokens, max: %d",
             __func__, (int) system_tokens.size(), max_batch_size);
        return 1;
    }

    // Decode system tokens in batches
    if (decode_tokens_in_batches(g_context, g_batch, system_tokens, current_position)) {
        LOGe("%s: llama_decode() failed!", __func__);
        return 2;
    }

    // Update position
    system_prompt_position = current_position = (int) system_tokens.size();
    return 0;
}

extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_processUserPrompt(
        JNIEnv *env,
        jobject /*unused*/,
        jstring juser_prompt,
        jint n_predict
) {
    // Reset short-term states
    reset_short_term_states();

    // Obtain and tokenize user prompt
    const auto *const user_prompt = env->GetStringUTFChars(juser_prompt, nullptr);
    LOGd("%s: User prompt received (%zu bytes)", __func__, std::char_traits<char>::length(user_prompt));
    std::string formatted_user_prompt(user_prompt);

    // Format user prompt if applicable
    const bool has_chat_template = common_chat_templates_was_explicit(g_chat_templates.get());
    if (has_chat_template) {
        formatted_user_prompt = chat_add_and_format(ROLE_USER, user_prompt);
    }
    env->ReleaseStringUTFChars(juser_prompt, user_prompt);

    // Decode formatted user prompts
    auto user_tokens = common_tokenize(g_context, formatted_user_prompt, has_chat_template, has_chat_template);
    LOGd("%s: Tokenized user prompt into %zu tokens", __func__, user_tokens.size());

    // Ensure user prompt doesn't exceed the context size by truncating if necessary.
    const int original_user_prompt_size = (int) user_tokens.size();
    const int max_batch_size = g_context_size - OVERFLOW_HEADROOM;
    if (original_user_prompt_size > max_batch_size) {
        const int skipped_tokens = original_user_prompt_size - max_batch_size;
        user_tokens.resize(max_batch_size);
        LOGw("%s: User prompt too long! Skipped %d tokens!", __func__, skipped_tokens);
    }
    const int processed_user_prompt_size = (int) user_tokens.size();

    // Decode user tokens in batches
    if (decode_tokens_in_batches(g_context, g_batch, user_tokens, current_position, true)) {
        LOGe("%s: llama_decode() failed!", __func__);
        return 2;
    }

    // Advance by the number of tokens actually decoded, not the pre-truncation size.
    current_position += processed_user_prompt_size;
    stop_generation_position = current_position + std::max(1, (int) n_predict);
    LOGi("User prompt accepted: original_tokens=%d processed_tokens=%d next_position=%d max_new_tokens=%d",
         original_user_prompt_size, processed_user_prompt_size, (int) current_position, (int) n_predict);
    return 0;
}

extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_processUserPromptWithMedia(
        JNIEnv *env, jobject /*unused*/, jstring juser_prompt, jstring jmmproj_path,
        jobjectArray jmedia_items, jint n_predict) {
    if (!g_model || !g_context || !jmmproj_path || !jmedia_items) {
        LOGe("Multimodal prompt rejected: model, context, projector path or media array is missing");
        return 10;
    }
    const jsize media_count = env->GetArrayLength(jmedia_items);
    if (media_count < 1 || media_count > 4) {
        LOGe("Multimodal prompt rejected: attachment count=%d (allowed 1..4)", media_count);
        return 11;
    }

    const char *projector_chars = env->GetStringUTFChars(jmmproj_path, nullptr);
    const std::string projector_path(projector_chars ? projector_chars : "");
    if (projector_chars) env->ReleaseStringUTFChars(jmmproj_path, projector_chars);
    if (projector_path.empty()) return 12;

    mtmd_context_params params = mtmd_context_params_default();
    params.use_gpu = false;
    params.n_threads = std::max(1, std::min(g_threads, (int) sysconf(_SC_NPROCESSORS_ONLN)));
    params.print_timings = false;
    params.warmup = false;
    // Keep the large projector alive only for preprocessing/evaluation of this turn.
    // The unique_ptr releases it on every return path, before token generation begins.
    std::unique_ptr<mtmd_context, void (*)(mtmd_context *)> media_context(
        mtmd_init_from_file(projector_path.c_str(), g_model, params), mtmd_free);
    if (!media_context) {
        LOGe("Could not initialize libmtmd with projector: %s", projector_path.c_str());
        return 13;
    }
    const mtmd_helper_cap caps = mtmd_helper_get_capabilities(g_model, media_context.get());
    if (!caps.chat || !caps.text_gen || (!caps.vision && !caps.audio)) {
        LOGe("Projector does not support chat text generation with image/audio input");
        return 14;
    }
    LOGi("Loaded multimodal projector for this turn; vision=%d audio=%d", caps.vision, caps.audio);

    const char *user_chars = env->GetStringUTFChars(juser_prompt, nullptr);
    std::string content = user_chars ? user_chars : "";
    if (user_chars) env->ReleaseStringUTFChars(juser_prompt, user_chars);
    const std::string marker = mtmd_default_marker();
    for (jsize i = 0; i < media_count; ++i) {
        if (!content.empty()) content += "\n\n";
        content += marker;
    }
    if (content.empty()) content = marker;

    std::vector<mtmd_bitmap *> owned_bitmaps;
    std::vector<const mtmd_bitmap *> bitmap_ptrs;
    size_t total_decoded_bytes = 0;
    owned_bitmaps.reserve(media_count);
    bitmap_ptrs.reserve(media_count);
    for (jsize i = 0; i < media_count; ++i) {
        auto item = static_cast<jbyteArray>(env->GetObjectArrayElement(jmedia_items, i));
        if (!item) {
            LOGe("Multimodal attachment %d is null", i);
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            return 15;
        }
        const jsize length = env->GetArrayLength(item);
        if (length <= 0 || length > 10 * 1024 * 1024) {
            env->DeleteLocalRef(item);
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            LOGe("Multimodal attachment %d has invalid size=%d", i, length);
            return 16;
        }
        std::vector<unsigned char> bytes((size_t) length);
        env->GetByteArrayRegion(item, 0, length, reinterpret_cast<jbyte *>(bytes.data()));
        env->DeleteLocalRef(item);
        if (env->ExceptionCheck()) {
            env->ExceptionClear();
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            return 17;
        }

        mtmd_helper_init_opt options = mtmd_helper_init_opt_default();
        mtmd_helper_bitmap_wrapper wrapper = mtmd_helper_bitmap_init_from_buf(
            media_context.get(), bytes.data(), bytes.size(), false, options);
        if (!wrapper.bitmap) {
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            LOGe("libmtmd could not decode attachment %d", i);
            return 18;
        }
        const bool is_audio = mtmd_bitmap_is_audio(wrapper.bitmap);
        const size_t decoded_bytes = mtmd_bitmap_get_n_bytes(wrapper.bitmap);
        total_decoded_bytes += decoded_bytes;
        if ((is_audio && decoded_bytes > 16U * 1024U * 1024U) ||
            total_decoded_bytes > 64U * 1024U * 1024U ||
            (!is_audio && (uint64_t) mtmd_bitmap_get_nx(wrapper.bitmap) *
                (uint64_t) mtmd_bitmap_get_ny(wrapper.bitmap) > 16U * 1024U * 1024U)) {
            mtmd_bitmap_free(wrapper.bitmap);
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            LOGe("Attachment %d exceeds decoded media safety limits", i);
            return 25;
        }
        if ((is_audio && !mtmd_support_audio(media_context.get())) ||
            (!is_audio && !mtmd_support_vision(media_context.get()))) {
            mtmd_bitmap_free(wrapper.bitmap);
            for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
            LOGe("Attachment %d type is not supported by the loaded projector", i);
            return 19;
        }
        owned_bitmaps.push_back(wrapper.bitmap);
        bitmap_ptrs.push_back(wrapper.bitmap);
    }

    reset_short_term_states();
    const bool has_chat_template = common_chat_templates_was_explicit(g_chat_templates.get());
    std::string formatted_prompt = content;
    if (has_chat_template) formatted_prompt = chat_add_and_format(ROLE_USER, content);
    mtmd_input_text input_text{
        formatted_prompt.c_str(), formatted_prompt.size(),
        has_chat_template, has_chat_template
    };
    mtmd_input_chunks *chunks = mtmd_input_chunks_init();
    if (!chunks) {
        for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
        return 20;
    }
    const int tokenize_result = mtmd_tokenize(
        media_context.get(), chunks, &input_text, bitmap_ptrs.data(), bitmap_ptrs.size());
    for (auto * bitmap : owned_bitmaps) mtmd_bitmap_free(bitmap);
    if (tokenize_result != 0) {
        mtmd_input_chunks_free(chunks);
        LOGe("libmtmd tokenization failed with code=%d", tokenize_result);
        return 21;
    }

    const llama_pos required_positions = mtmd_helper_get_n_pos(chunks);
    const size_t prompt_tokens = mtmd_helper_get_n_tokens(chunks);
    if (required_positions <= 0 || required_positions >= g_context_size - OVERFLOW_HEADROOM) {
        mtmd_input_chunks_free(chunks);
        LOGe("Multimodal prompt is too large for the configured context; positions=%d tokens=%zu",
             (int) required_positions, prompt_tokens);
        return 22;
    }
    while (current_position + required_positions >= g_context_size - OVERFLOW_HEADROOM) {
        if (current_position - system_prompt_position < 2) {
            mtmd_input_chunks_free(chunks);
            LOGe("Multimodal prompt cannot fit without discarding the system prompt");
            return 23;
        }
        shift_context();
    }

    llama_pos next_position = current_position;
    const int eval_result = mtmd_helper_eval_chunks(
        media_context.get(), g_context, chunks, current_position, 0,
        g_batch_size, true, &next_position);
    mtmd_input_chunks_free(chunks);
    if (eval_result != 0 || next_position <= current_position) {
        LOGe("Multimodal chunk evaluation failed with code=%d", eval_result);
        return 24;
    }

    current_position = next_position;
    stop_generation_position = current_position + std::max(1, (int) n_predict);
    LOGi("Multimodal prompt evaluated successfully; attachments=%d promptTokens=%zu positions=%d",
         media_count, prompt_tokens, (int) required_positions);
    return 0;
}

static bool is_valid_utf8(const char *string) {
    if (!string) { return true; }

    const auto *bytes = (const unsigned char *) string;
    int num;

    while (*bytes != 0x00) {
        if ((*bytes & 0x80) == 0x00) {
            // U+0000 to U+007F
            num = 1;
        } else if ((*bytes & 0xE0) == 0xC0) {
            // U+0080 to U+07FF
            num = 2;
        } else if ((*bytes & 0xF0) == 0xE0) {
            // U+0800 to U+FFFF
            num = 3;
        } else if ((*bytes & 0xF8) == 0xF0) {
            // U+10000 to U+10FFFF
            num = 4;
        } else {
            return false;
        }

        bytes += 1;
        for (int i = 1; i < num; ++i) {
            if ((*bytes & 0xC0) != 0x80) {
                return false;
            }
            bytes += 1;
        }
    }
    return true;
}

extern "C"
JNIEXPORT jstring JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_generateNextToken(
        JNIEnv *env,
        jobject /*unused*/
) {
    // Infinite text generation via context shifting
    if (current_position >= g_context_size - OVERFLOW_HEADROOM) {
        LOGw("%s: Context full! Shifting...", __func__);
        shift_context();
    }

    // Stop if reaching the marked position. Preserve the completed assistant turn
    // in chat history even when generation ends at max_tokens instead of EOG.
    if (current_position >= stop_generation_position) {
        LOGw("%s: STOP: hitting stop position: %d", __func__, stop_generation_position);
        finalize_assistant_message("max_tokens");
        return nullptr;
    }

    // Sample next token
    const auto new_token_id = common_sampler_sample(g_sampler, g_context, -1);
    common_sampler_accept(g_sampler, new_token_id, true);
    generation_token_count++;
    if (new_token_id == last_generated_token) {
        same_token_run++;
    } else {
        last_generated_token = new_token_id;
        same_token_run = 1;
    }
    max_same_token_run = std::max(max_same_token_run, same_token_run);

    // Populate the batch with new token, then decode
    g_batch.clear();
    g_batch.add(new_token_id, current_position, 0, true);
    if (llama_process(g_context, LLAMA_PROCESS_TYPE_DECODE, g_batch.get()) != 0) {
        LOGe("%s: llama_decode() failed for generated token", __func__);
        return nullptr;
    }

    // Update position
    current_position++;

    // Stop if next token is EOG
    if (llama_vocab_is_eog(llama_model_get_vocab(g_model), new_token_id)) {
        LOGd("id: %d,\tIS EOG!\nSTOP.", new_token_id);
        finalize_assistant_message("eog");
        return nullptr;
    }

    // If not EOG, convert to text
    auto new_token_chars = common_token_to_piece(g_context, new_token_id);
    cached_token_chars += new_token_chars;

    // Create and return a valid UTF-8 Java string
    jstring result = nullptr;
    if (is_valid_utf8(cached_token_chars.c_str())) {
        result = env->NewStringUTF(cached_token_chars.c_str());
        LOGv("Generated token id=%d bytes=%zu", new_token_id, cached_token_chars.size());

        assistant_ss << cached_token_chars;
        cached_token_chars.clear();
    } else {
        LOGv("id: %d,\tappend to cache", new_token_id);
        result = env->NewStringUTF("");
    }
    return result;
}


extern "C"
JNIEXPORT jint JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_resetConversationNative(JNIEnv * /*unused*/, jobject /*unused*/) {
    if (!g_context || !g_model) {
        LOGw("Conversation reset requested without a loaded model");
        return 1;
    }
    reset_long_term_states();
    reset_short_term_states();
    if (g_sampler) common_sampler_reset(g_sampler);
    LOGi("Conversation context and sampler history reset; loaded model retained");
    return 0;
}

extern "C"
JNIEXPORT void JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_unload(JNIEnv * /*unused*/, jobject /*unused*/) {
    // Cleanup must also be safe after a failed/partial model load.
    if (g_context) {
        reset_long_term_states();
    } else {
        chat_msgs.clear();
        system_prompt_position = 0;
        current_position = 0;
    }
    reset_short_term_states();

    if (g_sampler) {
        common_sampler_free(g_sampler);
        g_sampler = nullptr;
    }
    g_chat_templates.reset();
    g_batch = common_batch();

    if (g_context) {
        llama_free(g_context);
        g_context = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
}

extern "C"
JNIEXPORT void JNICALL
Java_com_arm_aichat_internal_InferenceEngineImpl_shutdown(JNIEnv *, jobject /*unused*/) {
    llama_backend_free();
}