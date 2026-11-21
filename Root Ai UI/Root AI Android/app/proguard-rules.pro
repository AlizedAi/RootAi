# Keep the JNI bridge names used by the vendored llama.cpp Android binding.
-keep class com.arm.aichat.** { *; }
-keepclasseswithmembernames class * {
    native <methods>;
}
