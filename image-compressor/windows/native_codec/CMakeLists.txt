cmake_minimum_required(VERSION 3.14)
project(native_codec LANGUAGES CXX)

set(LIBWEBP_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../third_party/libwebp")

add_library(native_codec SHARED
  native_codec.cpp
  native_codec.h
)

target_include_directories(native_codec PRIVATE
  "${LIBWEBP_ROOT}/include"
)

# Match libwebp.lib (/MT static CRT) on this isolated C-ABI DLL boundary
set_property(TARGET native_codec PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded")

target_link_libraries(native_codec PRIVATE
  "${LIBWEBP_ROOT}/lib/libwebp.lib"
  windowscodecs.lib
  ole32.lib
)

set_target_properties(native_codec PROPERTIES
  CXX_STANDARD 17
  CXX_STANDARD_REQUIRED ON
  RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/runner"
)
