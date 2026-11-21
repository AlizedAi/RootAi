package com.rootai.mobile.agent

import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

/** Shared orchestration contract for Local, Hybrid and Cloud agent execution. */
enum class AgentExecutionMode(val key: String) {
    LOCAL("local"), HYBRID("hybrid"), CLOUD("cloud");

    companion object {
        fun fromKey(value: String?): AgentExecutionMode =
            entries.firstOrNull { it.key == value } ?: HYBRID
    }
}

enum class AgentPermission {
    NETWORK, PHONE_FILES, DEVICE_READ, DEVICE_WRITE, APP_LAUNCH, ACCOUNT_ACTION
}

enum class AgentToolRisk { READ_ONLY, REVERSIBLE, EXTERNAL_ACTION, SENSITIVE }

data class AgentPolicy(
    val grantedPermissions: Set<AgentPermission> = emptySet(),
    val requireApprovalForExternalActions: Boolean = true,
    val maxSteps: Int = 12,
    val maxToolOutputChars: Int = 12_000
) {
    fun normalized(): AgentPolicy = copy(
        maxSteps = maxSteps.coerceIn(1, 24),
        maxToolOutputChars = maxToolOutputChars.coerceIn(512, 24_000)
    )
}

data class AgentToolCall(val id: String, val name: String, val argumentsJson: String)

data class AgentToolDefinition(
    val name: String,
    val description: String,
    val requiredPermissions: Set<AgentPermission>,
    val risk: AgentToolRisk,
    val inputSchemaJson: String = """{"type":"object","properties":{}}"""
)

data class AgentStepContext(
    val task: String,
    val mode: AgentExecutionMode,
    val previousSteps: List<String>,
    val stepNumber: Int
)

sealed interface AgentDecision {
    data class InvokeTool(val call: AgentToolCall) : AgentDecision
    data class Complete(val response: String) : AgentDecision
}

data class AgentToolExecution(val success: Boolean, val output: String)

data class AgentAuditEvent(
    val taskId: String,
    val step: Int,
    val toolName: String,
    val status: String,
    val detail: String
)

data class AgentRunResult(
    val completed: Boolean,
    val response: String,
    val steps: Int,
    val stopReason: String
)

interface AgentPlanner {
    suspend fun nextDecision(context: AgentStepContext): AgentDecision
}

interface AgentToolProvider {
    fun findTool(name: String): AgentToolDefinition?
    fun listTools(): List<AgentToolDefinition> = emptyList()
    /** Providers must independently validate arguments and enforce scoped resources. */
    suspend fun execute(call: AgentToolCall): AgentToolExecution
}

interface AgentApprovalHandler {
    /** Return true only after explicit user approval. */
    suspend fun requestApproval(definition: AgentToolDefinition, call: AgentToolCall): Boolean
}

/**
 * Bounded, approval-aware tool loop. No tools are executable until a provider,
 * planner adapter and approval UI are registered by the Android host.
 */
class AgentRuntime(
    private val planner: AgentPlanner,
    private val tools: AgentToolProvider,
    private val approvals: AgentApprovalHandler,
    private val audit: (AgentAuditEvent) -> Unit = {}
) {
    suspend fun run(
        taskId: String,
        task: String,
        mode: AgentExecutionMode,
        policy: AgentPolicy
    ): AgentRunResult {
        require(task.isNotBlank()) { "Agent task cannot be empty" }
        require(task.length <= 12_000) { "Agent task is too long" }
        val safePolicy = policy.normalized()
        val history = mutableListOf<String>()

        repeat(safePolicy.maxSteps) { index ->
            currentCoroutineContext().ensureActive()
            val step = index + 1
            when (val decision = planner.nextDecision(
                AgentStepContext(task, mode, history.toList(), step)
            )) {
                is AgentDecision.Complete -> return AgentRunResult(
                    completed = true,
                    response = decision.response.take(24_000),
                    steps = step - 1,
                    stopReason = "completed"
                )

                is AgentDecision.InvokeTool -> {
                    val call = decision.call
                    if (!call.name.matches(Regex("[A-Za-z0-9_.-]{1,96}")) || call.argumentsJson.length > 16_384) {
                        audit(AgentAuditEvent(taskId, step, call.name.take(96), "rejected", "Invalid tool call shape"))
                        history += "Step $step: tool call rejected because its name or arguments were invalid."
                        return@repeat
                    }

                    val definition = tools.findTool(call.name)
                    if (definition == null) {
                        audit(AgentAuditEvent(taskId, step, call.name, "unavailable", "Tool is not registered"))
                        history += "Step $step: tool '${call.name}' is unavailable."
                        return@repeat
                    }

                    val missing = definition.requiredPermissions - safePolicy.grantedPermissions
                    if (missing.isNotEmpty()) {
                        audit(AgentAuditEvent(taskId, step, call.name, "blocked", "Missing permissions: ${missing.joinToString()}"))
                        history += "Step $step: tool '${call.name}' was blocked by permission policy."
                        return@repeat
                    }

                    val approvalRequired = definition.risk == AgentToolRisk.SENSITIVE ||
                        definition.risk == AgentToolRisk.EXTERNAL_ACTION ||
                        (definition.risk == AgentToolRisk.REVERSIBLE && safePolicy.requireApprovalForExternalActions)

                    if (approvalRequired && !approvals.requestApproval(definition, call)) {
                        audit(AgentAuditEvent(taskId, step, call.name, "denied", "User declined approval"))
                        history += "Step $step: the user declined '${call.name}'. Do not retry it."
                        return@repeat
                    }

                    currentCoroutineContext().ensureActive()
                    val result = tools.execute(call)
                    val output = result.output.take(safePolicy.maxToolOutputChars)
                    audit(AgentAuditEvent(
                        taskId, step, call.name,
                        if (result.success) "succeeded" else "failed",
                        output.take(500)
                    ))
                    history += "Step $step tool '${call.name}' ${if (result.success) "succeeded" else "failed"}: $output"
                }
            }
        }

        return AgentRunResult(
            completed = false,
            response = "The agent reached its configured step limit. Review the steps completed so far.",
            steps = safePolicy.maxSteps,
            stopReason = "step_limit"
        )
    }
}
