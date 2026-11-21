package com.rootai.mobile.runtime

enum class ResourceMode(val level: Int) {
    NORMAL(0),
    CONSERVE(1),
    CRITICAL(2);

    companion object {
        fun fromLevel(level: Int): ResourceMode =
            entries.firstOrNull { it.level == level } ?: NORMAL
    }
}

data class ResourceSample(
    val totalRamBytes: Long,
    val availableRamBytes: Long,
    val systemLowMemory: Boolean,
    val thermalStatus: Int,
    val cpuUsagePercent: Double,
    val inferenceActive: Boolean,
    val trimPressure: Int = 0
)

data class ResourceDecision(
    val mode: ResourceMode,
    val reason: String,
    val availableRamBytes: Long,
    val ramUsedPercent: Int,
    val thermalStatus: Int,
    val cpuUsagePercent: Int,
    val inferenceActive: Boolean
)

/**
 * Hysteretic resource policy. It only asks the host to shed optional work;
 * it never cancels inference, unloads a model, or changes model parameters.
 */
class ResourceGovernor {
    private var currentMode = ResourceMode.NORMAL

    @Synchronized
    fun evaluate(sample: ResourceSample): ResourceDecision {
        val total = sample.totalRamBytes.coerceAtLeast(1L)
        val available = sample.availableRamBytes.coerceAtLeast(0L)
        val availableRatio = available.toDouble() / total.toDouble()
        val usedPercent = (((total - available).coerceAtLeast(0L).toDouble() / total) * 100.0)
            .toInt().coerceIn(0, 100)
        val cpu = sample.cpuUsagePercent.takeIf { it >= 0.0 }?.toInt()?.coerceIn(0, 100) ?: -1

        val critical = sample.systemLowMemory ||
            sample.trimPressure >= 2 ||
            available < 700L * MB ||
            availableRatio < 0.075 ||
            sample.thermalStatus >= 4

        val conserve = critical ||
            sample.trimPressure >= 1 ||
            available < 1_450L * MB ||
            availableRatio < 0.16 ||
            usedPercent >= 85 ||
            sample.thermalStatus >= 3 ||
            cpu >= 95

        val next = when (currentMode) {
            ResourceMode.NORMAL -> when {
                critical -> ResourceMode.CRITICAL
                conserve -> ResourceMode.CONSERVE
                else -> ResourceMode.NORMAL
            }
            ResourceMode.CONSERVE -> when {
                critical -> ResourceMode.CRITICAL
                available > 1_850L * MB && availableRatio > 0.20 &&
                    usedPercent < 84 && sample.thermalStatus <= 2 &&
                    sample.trimPressure == 0 && (cpu < 90 || cpu < 0) -> ResourceMode.NORMAL
                else -> ResourceMode.CONSERVE
            }
            ResourceMode.CRITICAL -> when {
                !sample.systemLowMemory && sample.trimPressure < 2 &&
                    available > 1_050L * MB && availableRatio > 0.11 &&
                    sample.thermalStatus <= 3 -> ResourceMode.CONSERVE
                else -> ResourceMode.CRITICAL
            }
        }
        currentMode = next

        val reason = when {
            sample.systemLowMemory -> "Android reports low system memory"
            sample.trimPressure >= 2 -> "Android requested critical memory trimming"
            sample.thermalStatus >= 4 -> "Device thermal status is critical"
            available < 700L * MB -> "Less than 700 MB RAM is available"
            availableRatio < 0.075 -> "Less than 7.5% of system RAM is available"
            sample.trimPressure >= 1 -> "Android requested memory trimming"
            sample.thermalStatus >= 3 -> "Device thermal status is severe"
            available < 1_450L * MB -> "Available RAM is below 1.45 GB"
            usedPercent >= 85 -> "System RAM usage reached $usedPercent%"
            cpu >= 95 -> "System CPU load is very high"
            else -> "System resources are within the normal range"
        }

        return ResourceDecision(
            mode = next,
            reason = reason,
            availableRamBytes = available,
            ramUsedPercent = usedPercent,
            thermalStatus = sample.thermalStatus,
            cpuUsagePercent = cpu,
            inferenceActive = sample.inferenceActive
        )
    }

    companion object {
        private const val MB = 1024L * 1024L
    }
}
