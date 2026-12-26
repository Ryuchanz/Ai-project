#include "native_codec.h"

#include <cstdlib>
#include <cstring>
#include <string>

#define NOMINMAX
#include <windows.h>
#include <wincodec.h>
#include <wrl/client.h>

#include "webp/decode.h"
#include "webp/encode.h"

using Microsoft::WRL::ComPtr;

namespace {

std::wstring Utf8ToWide(const char* utf8) {
  if (!utf8 || !*utf8) return L"";
  int len = MultiByteToWideChar(CP_UTF8, 0, utf8, -1, nullptr, 0);
  if (len <= 0) return L"";
  std::wstring out(static_cast<size_t>(len - 1), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, utf8, -1, out.data(), len);
  return out;
}

}  // namespace

extern "C" {

NC_API int nc_encode_webp_rgba(
    const uint8_t* rgba,
    int width,
    int height,
    float quality,
    int lossless,
    uint8_t** out_buf,
    size_t* out_size) {
  if (!rgba || width <= 0 || height <= 0 || !out_buf || !out_size) {
    return -1;
  }
  *out_buf = nullptr;
  *out_size = 0;

  if (quality < 0.0f) quality = 0.0f;
  if (quality > 100.0f) quality = 100.0f;

  WebPConfig config;
  if (!WebPConfigInit(&config)) {
    return -3;
  }

  if (lossless != 0) {
    if (!WebPConfigLosslessPreset(&config, 6)) {
      return -3;
    }
    config.lossless = 1;
    config.quality = quality;
  } else {
    if (!WebPConfigPreset(&config, WEBP_PRESET_DEFAULT, quality)) {
      return -3;
    }
    config.lossless = 0;
    config.quality = quality;
    config.method = 5;           // High quality/size efficiency without being slow
    config.use_sharp_yuv = 1;    // Sharp YUV preserves edges and text colors
    config.alpha_compression = 1;
    config.alpha_filtering = 1;
    config.alpha_quality = 100;
    config.exact = 0;
  }

  if (!WebPValidateConfig(&config)) {
    return -3;
  }

  WebPPicture pic;
  if (!WebPPictureInit(&pic)) {
    return -3;
  }
  pic.use_argb = 1;
  pic.width = width;
  pic.height = height;

  if (!WebPPictureImportRGBA(&pic, rgba, width * 4)) {
    WebPPictureFree(&pic);
    return -3;
  }

  WebPMemoryWriter writer;
  WebPMemoryWriterInit(&writer);
  pic.writer = WebPMemoryWrite;
  pic.custom_ptr = &writer;

  const int ok = WebPEncode(&config, &pic);
  WebPPictureFree(&pic);

  if (!ok || !writer.mem || writer.size == 0) {
    WebPMemoryWriterClear(&writer);
    return -3;
  }

  uint8_t* result = static_cast<uint8_t*>(std::malloc(writer.size));
  if (!result) {
    WebPMemoryWriterClear(&writer);
    return -4;
  }
  std::memcpy(result, writer.mem, writer.size);
  *out_buf = result;
  *out_size = writer.size;
  WebPMemoryWriterClear(&writer);
  return 0;
}

NC_API int nc_decode_webp_rgba(
    const uint8_t* data,
    size_t data_size,
    uint8_t** out_rgba,
    int* out_width,
    int* out_height) {
  if (!data || data_size == 0 || !out_rgba || !out_width || !out_height) {
    return -1;
  }
  *out_rgba = nullptr;
  *out_width = 0;
  *out_height = 0;

  int w = 0;
  int h = 0;
  uint8_t* decoded = WebPDecodeRGBA(data, data_size, &w, &h);
  if (!decoded || w <= 0 || h <= 0) {
    if (decoded) WebPFree(decoded);
    return -3;
  }

  const size_t total = static_cast<size_t>(w) * static_cast<size_t>(h) * 4u;
  uint8_t* result = static_cast<uint8_t*>(std::malloc(total));
  if (!result) {
    WebPFree(decoded);
    return -4;
  }
  std::memcpy(result, decoded, total);
  WebPFree(decoded);

  *out_rgba = result;
  *out_width = w;
  *out_height = h;
  return 0;
}

NC_API int nc_decode_wic_file(
    const char* utf8_path,
    uint8_t** out_rgba,
    int* out_width,
    int* out_height) {
  if (!utf8_path || !out_rgba || !out_width || !out_height) {
    return -1;
  }
  *out_rgba = nullptr;
  *out_width = 0;
  *out_height = 0;

  std::wstring wpath = Utf8ToWide(utf8_path);
  if (wpath.empty()) return -1;

  HRESULT hr_co = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  bool did_co_init = SUCCEEDED(hr_co);

  int status = -3;
  do {
    ComPtr<IWICImagingFactory> factory;
    HRESULT hr = CoCreateInstance(
        CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
        IID_PPV_ARGS(&factory));
    if (FAILED(hr)) break;

    ComPtr<IWICBitmapDecoder> decoder;
    hr = factory->CreateDecoderFromFilename(
        wpath.c_str(), nullptr, GENERIC_READ,
        WICDecodeMetadataCacheOnDemand, &decoder);
    if (FAILED(hr)) {
      if (hr == WINCODEC_ERR_COMPONENTNOTFOUND ||
          hr == WINCODEC_ERR_UNKNOWNIMAGEFORMAT) {
        status = -2;
      }
      break;
    }

    ComPtr<IWICBitmapFrameDecode> frame;
    hr = decoder->GetFrame(0, &frame);
    if (FAILED(hr)) break;

    UINT w = 0, h = 0;
    hr = frame->GetSize(&w, &h);
    if (FAILED(hr) || w == 0 || h == 0) break;

    // Handle EXIF orientation if present
    ComPtr<IWICBitmapSource> source = frame;
    ComPtr<IWICMetadataQueryReader> meta;
    if (SUCCEEDED(frame->GetMetadataQueryReader(&meta))) {
      PROPVARIANT val;
      PropVariantInit(&val);
      HRESULT hr_orient = meta->GetMetadataByName(L"/app1/ifd/{ushort=274}", &val);
      if (FAILED(hr_orient)) {
        hr_orient = meta->GetMetadataByName(L"/ifd/{ushort=274}", &val);
      }
      if (SUCCEEDED(hr_orient) && (val.vt == VT_UI2 || val.vt == VT_UI4)) {
        USHORT orient = (val.vt == VT_UI2) ? val.uiVal : static_cast<USHORT>(val.ulVal);
        WICBitmapTransformOptions opt = WICBitmapTransformRotate0;
        switch (orient) {
          case 2: opt = WICBitmapTransformFlipHorizontal; break;
          case 3: opt = WICBitmapTransformRotate180; break;
          case 4: opt = WICBitmapTransformFlipVertical; break;
          case 5: opt = static_cast<WICBitmapTransformOptions>(WICBitmapTransformRotate270 | WICBitmapTransformFlipHorizontal); break;
          case 6: opt = WICBitmapTransformRotate90; break;
          case 7: opt = static_cast<WICBitmapTransformOptions>(WICBitmapTransformRotate90 | WICBitmapTransformFlipHorizontal); break;
          case 8: opt = WICBitmapTransformRotate270; break;
          default: opt = WICBitmapTransformRotate0; break;
        }
        if (opt != WICBitmapTransformRotate0) {
          ComPtr<IWICBitmapFlipRotator> rotator;
          if (SUCCEEDED(factory->CreateBitmapFlipRotator(&rotator)) &&
              SUCCEEDED(rotator->Initialize(source.Get(), opt))) {
            source = rotator;
            source->GetSize(&w, &h);
          }
        }
      }
      PropVariantClear(&val);
    }

    ComPtr<IWICFormatConverter> converter;
    hr = factory->CreateFormatConverter(&converter);
    if (FAILED(hr)) break;

    hr = converter->Initialize(
        source.Get(),
        GUID_WICPixelFormat32bppRGBA,
        WICBitmapDitherTypeNone,
        nullptr,
        0.0,
        WICBitmapPaletteTypeCustom);
    if (FAILED(hr)) break;

    const UINT stride = w * 4u;
    const size_t total = static_cast<size_t>(stride) * static_cast<size_t>(h);
    uint8_t* pixels = static_cast<uint8_t*>(std::malloc(total));
    if (!pixels) {
      status = -4;
      break;
    }

    hr = converter->CopyPixels(nullptr, stride, static_cast<UINT>(total), pixels);
    if (FAILED(hr)) {
      std::free(pixels);
      break;
    }

    *out_rgba = pixels;
    *out_width = static_cast<int>(w);
    *out_height = static_cast<int>(h);
    status = 0;
  } while (false);

  if (did_co_init) {
    CoUninitialize();
  }
  return status;
}

NC_API void nc_free(void* ptr) {
  if (ptr) {
    std::free(ptr);
  }
}

}  // extern "C"
