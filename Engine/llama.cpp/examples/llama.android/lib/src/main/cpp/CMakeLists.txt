cmake_minimum_required(VERSION 3.31.6)

project("ai-chat" VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED true)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED true)

set(CMAKE_C_FLAGS   "${CMAKE_C_FLAGS}"   CACHE STRING "" FORCE)
set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS}" CACHE STRING "" FORCE)

# --------------------------------------------------------------------------
# AI Chat library
# --------------------------------------------------------------------------

if(DEFINED ANDROID_ABI)
    message(STATUS "Detected Android ABI: ${ANDROID_ABI}")
    if(ANDROID_ABI STREQUAL "arm64-v8a")
        set(GGML_SYSTEM_ARCH "ARM")
        set(GGML_CPU_KLEIDIAI ON)
        set(GGML_OPENMP ON)
    elseif(ANDROID_ABI STREQUAL "x86_64")
        set(GGML_SYSTEM_ARCH "x86")
        set(GGML_CPU_KLEIDIAI OFF)
        set(GGML_OPENMP OFF)
    else()
        message(FATAL_ERROR "Unsupported ABI: ${ANDROID_ABI}")
    endif()
endif()

# Android Vulkan backend: use the loader and shader compiler from the NDK,
# SPIR-V headers from the NDK, and the matching Khronos Vulkan-Headers release
# for Vulkan-Hpp (the NDK does not ship vulkan/vulkan.hpp).
if(ANDROID)
    set(GGML_VULKAN ON CACHE BOOL "Enable ggml Vulkan backend for Android" FORCE)
    if(NOT CMAKE_ANDROID_NDK)
        message(FATAL_ERROR "GGML_VULKAN requires CMAKE_ANDROID_NDK to locate Android Vulkan headers and tools.")
    endif()

    # Vulkan-Hpp is a header-only C++ API and is not included in Android NDK.
    # Fetch a pinned Khronos Vulkan-Headers revision so CI and local builds use
    # the same, reproducible header set. Keep the NDK Vulkan loader stub below.
    include(FetchContent)
    set(VULKAN_HEADERS_ENABLE_TESTS OFF CACHE BOOL "" FORCE)
    set(VULKAN_HEADERS_ENABLE_INSTALL OFF CACHE BOOL "" FORCE)
    set(VULKAN_HEADERS_ENABLE_MODULE OFF CACHE BOOL "" FORCE)
    FetchContent_Declare(rootai_vulkan_headers
        GIT_REPOSITORY https://github.com/KhronosGroup/Vulkan-Headers.git
        GIT_TAG d277a0a3cda9c682708c93279f0c72cd6b0ae3f3
    )
    FetchContent_MakeAvailable(rootai_vulkan_headers)
    if(NOT EXISTS "${rootai_vulkan_headers_SOURCE_DIR}/include/vulkan/vulkan.hpp")
        message(FATAL_ERROR "Khronos Vulkan-Headers checkout does not contain vulkan/vulkan.hpp")
    endif()
    if(CMAKE_HOST_SYSTEM_NAME STREQUAL "Windows")
        set(_rootai_vulkan_host "windows-x86_64")
        set(_rootai_vulkan_exe ".exe")
    elseif(CMAKE_HOST_SYSTEM_NAME STREQUAL "Linux")
        set(_rootai_vulkan_host "linux-x86_64")
        set(_rootai_vulkan_exe "")
    elseif(CMAKE_HOST_SYSTEM_NAME STREQUAL "Darwin")
        set(_rootai_vulkan_host "darwin-x86_64")
        set(_rootai_vulkan_exe "")
    else()
        message(FATAL_ERROR "Unsupported host for Vulkan shader generation: ${CMAKE_HOST_SYSTEM_NAME}")
    endif()
    set(_rootai_vulkan_sysroot "${CMAKE_ANDROID_NDK}/toolchains/llvm/prebuilt/${_rootai_vulkan_host}/sysroot")
    set(_rootai_vulkan_spirv_include "${CMAKE_ANDROID_NDK}/sources/third_party/shaderc/third_party/spirv-tools/external/spirv-headers/include")
    set(_rootai_vulkan_glslc "${CMAKE_ANDROID_NDK}/shader-tools/${_rootai_vulkan_host}/glslc${_rootai_vulkan_exe}")
 
    # ggml-vulkan compiles a shader generator for the Windows host. Find
    # Visual Studio even when Gradle was not launched from Developer Prompt.
    if(CMAKE_HOST_SYSTEM_NAME STREQUAL "Windows")
        file(GLOB _rootai_msvc_candidates
            "C:/Program Files/Microsoft Visual Studio/*/*/VC/Tools/MSVC/*/bin/Hostx64/x64/cl.exe"
            "C:/Program Files (x86)/Microsoft Visual Studio/*/*/VC/Tools/MSVC/*/bin/Hostx64/x64/cl.exe")
        if(NOT _rootai_msvc_candidates)
            message(FATAL_ERROR "Vulkan shader generation requires the Visual Studio C++ x64 build tools.")
        endif()
        list(SORT _rootai_msvc_candidates)
        list(GET _rootai_msvc_candidates -1 _rootai_msvc_cl)
        string(REGEX REPLACE "/Tools/MSVC/[^/]+/bin/Hostx64/x64/cl.exe$"
            "/Auxiliary/Build/vcvars64.bat" _rootai_vcvars "${_rootai_msvc_cl}")
        if(NOT EXISTS "${_rootai_vcvars}")
            message(FATAL_ERROR "Visual Studio vcvars64.bat was not found: ${_rootai_vcvars}")
        endif()
        set(_rootai_vcvars_launcher "${CMAKE_BINARY_DIR}/rootai-vcvars-launcher.cmd")
        file(WRITE "${_rootai_vcvars_launcher}"
            "@echo off\r\n"
            "call \"${_rootai_vcvars}\" >nul\r\n"
            "if errorlevel 1 exit /b %errorlevel%\r\n"
            "call %*\r\n")
        set(_rootai_host_toolchain "${CMAKE_BINARY_DIR}/rootai-vulkan-host-toolchain.cmake")
        file(WRITE "${_rootai_host_toolchain}"
            "set(CMAKE_C_COMPILER \"${_rootai_msvc_cl}\" CACHE FILEPATH \"\" FORCE)\n"
            "set(CMAKE_CXX_COMPILER \"${_rootai_msvc_cl}\" CACHE FILEPATH \"\" FORCE)\n"
            "set(CMAKE_C_COMPILER_LAUNCHER \"${_rootai_vcvars_launcher}\" CACHE STRING \"\" FORCE)\n"
            "set(CMAKE_CXX_COMPILER_LAUNCHER \"${_rootai_vcvars_launcher}\" CACHE STRING \"\" FORCE)\n"
            "set(CMAKE_TRY_COMPILE_TARGET_TYPE STATIC_LIBRARY)\n")
        set(GGML_VULKAN_SHADERS_GEN_TOOLCHAIN "${_rootai_host_toolchain}" CACHE FILEPATH
            "Windows host compiler toolchain for Vulkan shader generation" FORCE)
        message(STATUS "Root AI Vulkan host compiler: ${_rootai_msvc_cl}")
    endif()
    if(NOT EXISTS "${_rootai_vulkan_spirv_include}/spirv/unified1/spirv.hpp")
        message(FATAL_ERROR "Android NDK is missing SPIRV-Headers: ${_rootai_vulkan_spirv_include}")
    endif()
    if(NOT EXISTS "${_rootai_vulkan_glslc}")
        find_program(_rootai_vulkan_glslc NAMES glslc glslc.exe)
    endif()
    if(NOT _rootai_vulkan_glslc OR NOT EXISTS "${_rootai_vulkan_glslc}")
        message(FATAL_ERROR "Android NDK glslc was not found. Expected: ${CMAKE_ANDROID_NDK}/shader-tools/${_rootai_vulkan_host}/glslc${_rootai_vulkan_exe}")
    endif()
    if(ANDROID_ABI STREQUAL "arm64-v8a")
        set(_rootai_vulkan_triple "aarch64-linux-android")
    elseif(ANDROID_ABI STREQUAL "x86_64")
        set(_rootai_vulkan_triple "x86_64-linux-android")
    else()
        message(FATAL_ERROR "Vulkan backend is not configured for Android ABI: ${ANDROID_ABI}")
    endif()
    # Link against the Vulkan stub matching the app's minimum Android API,
    # not a newer NDK API that might not exist on the minimum supported phone OS.
    # Use the explicit Android NDK platform argument to select the Vulkan stub.
    set(_rootai_vulkan_platform "${ANDROID_PLATFORM}")
    string(REGEX MATCH "[0-9]+$" _rootai_vulkan_api "${_rootai_vulkan_platform}")
    if(NOT _rootai_vulkan_api)
        set(_rootai_vulkan_api "${CMAKE_SYSTEM_VERSION}")
    endif()
    if(NOT _rootai_vulkan_api MATCHES "^[0-9]+$")
        message(FATAL_ERROR "Could not determine Android API level for Vulkan: ${CMAKE_SYSTEM_VERSION}")
    endif()
    set(_rootai_vulkan_library "${_rootai_vulkan_sysroot}/usr/lib/${_rootai_vulkan_triple}/${_rootai_vulkan_api}/libvulkan.so")
    if(NOT EXISTS "${_rootai_vulkan_library}")
        message(FATAL_ERROR "Android NDK Vulkan loader stub was not found for ABI=${ANDROID_ABI}, API=${_rootai_vulkan_api}: ${_rootai_vulkan_library}")
    endif()
    message(STATUS "Root AI Vulkan target API: ${_rootai_vulkan_api}")
    set(Vulkan_INCLUDE_DIR "${rootai_vulkan_headers_SOURCE_DIR}/include" CACHE PATH "Khronos Vulkan-Hpp and Vulkan headers" FORCE)
    set(Vulkan_LIBRARY "${_rootai_vulkan_library}" CACHE FILEPATH "Android NDK Vulkan loader stub" FORCE)
    set(Vulkan_GLSLC_EXECUTABLE "${_rootai_vulkan_glslc}" CACHE FILEPATH "Android NDK GLSL compiler" FORCE)
    # NDK ships SPIR-V headers but not their CMake package config.
    set(_rootai_spirv_package_dir "${CMAKE_BINARY_DIR}/rootai-android-spirv")
    file(MAKE_DIRECTORY "${_rootai_spirv_package_dir}")
    file(WRITE "${_rootai_spirv_package_dir}/SPIRV-HeadersConfig.cmake"
        "set(SPIRV-Headers_FOUND TRUE)\n"
        "if(NOT TARGET SPIRV-Headers::SPIRV-Headers)\n"
        "  add_library(SPIRV-Headers::SPIRV-Headers INTERFACE IMPORTED)\n"
        "  set_target_properties(SPIRV-Headers::SPIRV-Headers PROPERTIES INTERFACE_INCLUDE_DIRECTORIES \"${_rootai_vulkan_spirv_include}\")\n"
        "endif()\n")
    set(SPIRV-Headers_DIR "${_rootai_spirv_package_dir}" CACHE PATH "NDK-provided SPIRV-Headers package" FORCE)
    include_directories("${_rootai_vulkan_spirv_include}")
    message(STATUS "Root AI Vulkan: enabled for ${ANDROID_ABI}")
    message(STATUS "Root AI Vulkan loader: ${_rootai_vulkan_library}")
    message(STATUS "Root AI Vulkan shader compiler: ${_rootai_vulkan_glslc}")
endif()


set(LLAMA_SRC ${CMAKE_CURRENT_LIST_DIR}/../../../../../../)
add_subdirectory(${LLAMA_SRC} build-llama)

add_library(${CMAKE_PROJECT_NAME} SHARED
        ai_chat.cpp)

target_compile_definitions(${CMAKE_PROJECT_NAME} PRIVATE
        GGML_SYSTEM_ARCH=${GGML_SYSTEM_ARCH}
        GGML_CPU_KLEIDIAI=$<BOOL:${GGML_CPU_KLEIDIAI}>
        GGML_OPENMP=$<BOOL:${GGML_OPENMP}>
)

target_include_directories(${CMAKE_PROJECT_NAME} PRIVATE
        ${LLAMA_SRC}
        ${LLAMA_SRC}/common
        ${LLAMA_SRC}/include
        ${LLAMA_SRC}/ggml/include
        ${LLAMA_SRC}/ggml/src
        ${LLAMA_SRC}/tools/mtmd)

target_link_libraries(${CMAKE_PROJECT_NAME}
        llama
        llama-common
        mtmd
        android
        log)
