# Desktop (Windows / Linux) build of the LolaSpeak conversation engine: lola_engine, a
# stdin/stdout JSON server the API runs as a child process.
#
# With -DORT_ROOT=<onnxruntime release folder> it links ONNX Runtime (sentence embeddings +
# neural grammar correction). Without it, the engine uses its lexical encoder and rule grammar.
cmake_minimum_required(VERSION 3.22)
project(lola_engine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(ORT_ROOT "" CACHE PATH "ONNX Runtime release folder (include/ and lib/)")
set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/native)

add_executable(lola_engine
    src/server.cpp
    ${SRC}/text.cpp
    ${SRC}/rx.cpp
    ${SRC}/models.cpp
    ${SRC}/platform.cpp
    ${SRC}/nlp.cpp
    ${SRC}/onnx.cpp
    ${SRC}/embeddings.cpp
    ${SRC}/nlu.cpp
    ${SRC}/grammar.cpp
    ${SRC}/generation.cpp
    ${SRC}/conversation.cpp
    ${SRC}/host.cpp
)
target_include_directories(lola_engine PRIVATE ${SRC})
# Same floating-point results as the JVM and Android builds: no fused multiply-add contraction.
target_compile_options(lola_engine PRIVATE -ffp-contract=off -fexceptions -frtti)

if(ORT_ROOT)
    target_include_directories(lola_engine PRIVATE ${ORT_ROOT}/include)
    if(WIN32)
        target_link_libraries(lola_engine PRIVATE ${ORT_ROOT}/lib/onnxruntime.lib)
    else()
        target_link_libraries(lola_engine PRIVATE ${ORT_ROOT}/lib/libonnxruntime.so)
        # Find libonnxruntime.so next to the executable.
        set_target_properties(lola_engine PROPERTIES BUILD_RPATH "$ORIGIN" INSTALL_RPATH "$ORIGIN")
    endif()
else()
    target_compile_definitions(lola_engine PRIVATE LOLA_NO_ONNX=1)
endif()

if(MINGW)
    # No libc++/libunwind DLLs to ship: only onnxruntime.dll sits next to the executable.
    target_link_options(lola_engine PRIVATE -static)
elseif(UNIX)
    target_link_options(lola_engine PRIVATE -static-libstdc++ -static-libgcc)
endif()
