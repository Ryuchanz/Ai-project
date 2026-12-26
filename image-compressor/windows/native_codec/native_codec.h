#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef _WIN32
#define NC_API __declspec(dllexport)
#else
#define NC_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

// Error codes
//  0: OK
// -1: Invalid arguments
// -2: Codec not installed (e.g., Windows HEIF Image Extension missing)
// -3: Decode/Encode failure
// -4: Out of memory

NC_API int nc_encode_webp_rgba(
    const uint8_t* rgba,
    int width,
    int height,
    float quality,
    int lossless,
    uint8_t** out_buf,
    size_t* out_size);

NC_API int nc_decode_webp_rgba(
    const uint8_t* data,
    size_t data_size,
    uint8_t** out_rgba,
    int* out_width,
    int* out_height);

NC_API int nc_decode_wic_file(
    const char* utf8_path,
    uint8_t** out_rgba,
    int* out_width,
    int* out_height);

NC_API void nc_free(void* ptr);

#ifdef __cplusplus
}
#endif
