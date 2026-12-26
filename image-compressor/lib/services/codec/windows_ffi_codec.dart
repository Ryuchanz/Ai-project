import 'dart:convert';
import 'dart:ffi' as ffi;
import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;

import 'native_codec_bridge.dart';

typedef _NcEncodeWebpNative = ffi.Int32 Function(
  ffi.Pointer<ffi.Uint8> rgba,
  ffi.Int32 width,
  ffi.Int32 height,
  ffi.Float quality,
  ffi.Int32 lossless,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outBuf,
  ffi.Pointer<ffi.Size> outSize,
);
typedef _NcEncodeWebpDart = int Function(
  ffi.Pointer<ffi.Uint8> rgba,
  int width,
  int height,
  double quality,
  int lossless,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outBuf,
  ffi.Pointer<ffi.Size> outSize,
);

typedef _NcDecodeWebpNative = ffi.Int32 Function(
  ffi.Pointer<ffi.Uint8> data,
  ffi.Size dataSize,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outRgba,
  ffi.Pointer<ffi.Int32> outWidth,
  ffi.Pointer<ffi.Int32> outHeight,
);
typedef _NcDecodeWebpDart = int Function(
  ffi.Pointer<ffi.Uint8> data,
  int dataSize,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outRgba,
  ffi.Pointer<ffi.Int32> outWidth,
  ffi.Pointer<ffi.Int32> outHeight,
);

typedef _NcDecodeWicNative = ffi.Int32 Function(
  ffi.Pointer<ffi.Uint8> utf8Path,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outRgba,
  ffi.Pointer<ffi.Int32> outWidth,
  ffi.Pointer<ffi.Int32> outHeight,
);
typedef _NcDecodeWicDart = int Function(
  ffi.Pointer<ffi.Uint8> utf8Path,
  ffi.Pointer<ffi.Pointer<ffi.Uint8>> outRgba,
  ffi.Pointer<ffi.Int32> outWidth,
  ffi.Pointer<ffi.Int32> outHeight,
);

typedef _NcFreeNative = ffi.Void Function(ffi.Pointer<ffi.Void> ptr);
typedef _NcFreeDart = void Function(ffi.Pointer<ffi.Void> ptr);

// Minimal calloc/free from UCRT/msvcrt to avoid external ffi package dependency
typedef _CallocNative = ffi.Pointer<ffi.Void> Function(ffi.Size count, ffi.Size size);
typedef _CallocDart = ffi.Pointer<ffi.Void> Function(int count, int size);
typedef _FreeNative = ffi.Void Function(ffi.Pointer<ffi.Void> ptr);
typedef _FreeDart = void Function(ffi.Pointer<ffi.Void> ptr);

class WindowsFfiCodec {
  WindowsFfiCodec._();

  static final WindowsFfiCodec instance = WindowsFfiCodec._();

  bool _attemptedLoad = false;
  bool _available = false;

  late final _NcEncodeWebpDart _encodeWebp;
  late final _NcDecodeWebpDart _decodeWebp;
  late final _NcDecodeWicDart _decodeWic;
  late final _NcFreeDart _ncFree;
  late final _CallocDart _calloc;
  late final _FreeDart _cFree;

  bool get isAvailable {
    if (!_attemptedLoad) {
      _tryLoad();
    }
    return _available;
  }

  void _tryLoad() {
    _attemptedLoad = true;
    if (!Platform.isWindows) return;

    final exeDir = p.dirname(Platform.resolvedExecutable);
    final candidates = [
      p.join(exeDir, 'native_codec.dll'),
      p.join(Directory.current.path, 'build', 'windows', 'x64', 'runner', 'Release', 'native_codec.dll'),
      p.join(Directory.current.path, 'build', 'windows', 'x64', 'runner', 'Debug', 'native_codec.dll'),
      'native_codec.dll',
    ];

    ffi.DynamicLibrary? lib;
    for (final path in candidates) {
      try {
        if (path == 'native_codec.dll' || File(path).existsSync()) {
          lib = ffi.DynamicLibrary.open(path);
          break;
        }
      } catch (_) {}
    }

    if (lib == null) return;

    try {
      final crt = ffi.DynamicLibrary.open('ucrtbase.dll');
      _calloc = crt.lookupFunction<_CallocNative, _CallocDart>('calloc');
      _cFree = crt.lookupFunction<_FreeNative, _FreeDart>('free');

      _encodeWebp = lib.lookupFunction<_NcEncodeWebpNative, _NcEncodeWebpDart>(
        'nc_encode_webp_rgba',
      );
      _decodeWebp = lib.lookupFunction<_NcDecodeWebpNative, _NcDecodeWebpDart>(
        'nc_decode_webp_rgba',
      );
      _decodeWic = lib.lookupFunction<_NcDecodeWicNative, _NcDecodeWicDart>(
        'nc_decode_wic_file',
      );
      _ncFree = lib.lookupFunction<_NcFreeNative, _NcFreeDart>('nc_free');
      _available = true;
    } catch (_) {
      _available = false;
    }
  }

  ffi.Pointer<ffi.Uint8> _allocBytes(Uint8List bytes) {
    final ptr = _calloc(bytes.length, 1).cast<ffi.Uint8>();
    if (ptr == ffi.nullptr) {
      throw const NativeCodecException(
        code: 'oom',
        messageTh: 'หน่วยความจำไม่เพียงพอสำหรับการประมวลผลภาพ',
        messageEn: 'Out of native memory while processing image.',
      );
    }
    ptr.asTypedList(bytes.length).setAll(0, bytes);
    return ptr;
  }

  Uint8List encodeWebpRgba({
    required Uint8List rgba,
    required int width,
    required int height,
    required double quality,
    required bool lossless,
  }) {
    if (!isAvailable) {
      throw const NativeCodecException(
        code: 'dll_missing',
        messageTh: 'ไม่พบ native_codec.dll สำหรับการเข้ารหัส WebP',
        messageEn: 'native_codec.dll not found for WebP encoding.',
      );
    }

    final inPtr = _allocBytes(rgba);
    final outBufPtr = _calloc(1, ffi.sizeOf<ffi.Pointer<ffi.Uint8>>())
        .cast<ffi.Pointer<ffi.Uint8>>();
    final outSizePtr = _calloc(1, ffi.sizeOf<ffi.Size>()).cast<ffi.Size>();

    try {
      final rc = _encodeWebp(
        inPtr,
        width,
        height,
        quality,
        lossless ? 1 : 0,
        outBufPtr,
        outSizePtr,
      );
      if (rc != 0) {
        throw NativeCodecException(
          code: 'webp_encode_err_$rc',
          messageTh: 'เข้ารหัส WebP ไม่สำเร็จ (รหัส $rc)',
          messageEn: 'WebP encoding failed (code $rc).',
        );
      }
      final dataPtr = outBufPtr.value;
      final size = outSizePtr.value;
      try {
        return Uint8List.fromList(dataPtr.asTypedList(size));
      } finally {
        _ncFree(dataPtr.cast<ffi.Void>());
      }
    } finally {
      _cFree(inPtr.cast<ffi.Void>());
      _cFree(outBufPtr.cast<ffi.Void>());
      _cFree(outSizePtr.cast<ffi.Void>());
    }
  }

  DecodedRgbaImage decodeWebpRgba(Uint8List bytes) {
    final inPtr = _allocBytes(bytes);
    final outRgbaPtr = _calloc(1, ffi.sizeOf<ffi.Pointer<ffi.Uint8>>())
        .cast<ffi.Pointer<ffi.Uint8>>();
    final outW = _calloc(1, ffi.sizeOf<ffi.Int32>()).cast<ffi.Int32>();
    final outH = _calloc(1, ffi.sizeOf<ffi.Int32>()).cast<ffi.Int32>();

    try {
      final rc = _decodeWebp(inPtr, bytes.length, outRgbaPtr, outW, outH);
      if (rc != 0) {
        throw NativeCodecException(
          code: 'webp_decode_err_$rc',
          messageTh: 'ถอดรหัส WebP ไม่สำเร็จ (รหัส $rc)',
          messageEn: 'WebP decoding failed (code $rc).',
        );
      }
      final rgbaPtr = outRgbaPtr.value;
      final w = outW.value;
      final h = outH.value;
      try {
        return DecodedRgbaImage(
          rgba: Uint8List.fromList(rgbaPtr.asTypedList(w * h * 4)),
          width: w,
          height: h,
        );
      } finally {
        _ncFree(rgbaPtr.cast<ffi.Void>());
      }
    } finally {
      _cFree(inPtr.cast<ffi.Void>());
      _cFree(outRgbaPtr.cast<ffi.Void>());
      _cFree(outW.cast<ffi.Void>());
      _cFree(outH.cast<ffi.Void>());
    }
  }

  DecodedRgbaImage decodeWicFile(String filePath) {
    final utf8Bytes = Uint8List.fromList([...utf8.encode(filePath), 0]);
    final pathPtr = _allocBytes(utf8Bytes);
    final outRgbaPtr = _calloc(1, ffi.sizeOf<ffi.Pointer<ffi.Uint8>>())
        .cast<ffi.Pointer<ffi.Uint8>>();
    final outW = _calloc(1, ffi.sizeOf<ffi.Int32>()).cast<ffi.Int32>();
    final outH = _calloc(1, ffi.sizeOf<ffi.Int32>()).cast<ffi.Int32>();

    try {
      final rc = _decodeWic(pathPtr, outRgbaPtr, outW, outH);
      if (rc == -2) {
        throw const NativeCodecException(
          code: 'heic_windows_codec_missing',
          messageTh:
              'Windows เครื่องนี้ยังไม่ได้ติดตั้ง "HEIF Image Extensions" จาก Microsoft Store จึงไม่สามารถอ่านไฟล์ HEIC ได้',
          messageEn:
              'Windows "HEIF Image Extensions" is not installed on this PC. Install it from Microsoft Store to decode HEIC files.',
        );
      }
      if (rc != 0) {
        throw NativeCodecException(
          code: 'wic_decode_err_$rc',
          messageTh: 'ไม่สามารถถอดรหัสไฟล์ภาพผ่าน Windows WIC ได้ (รหัส $rc)',
          messageEn: 'Failed to decode image via Windows WIC (code $rc).',
        );
      }
      final rgbaPtr = outRgbaPtr.value;
      final w = outW.value;
      final h = outH.value;
      try {
        return DecodedRgbaImage(
          rgba: Uint8List.fromList(rgbaPtr.asTypedList(w * h * 4)),
          width: w,
          height: h,
        );
      } finally {
        _ncFree(rgbaPtr.cast<ffi.Void>());
      }
    } finally {
      _cFree(pathPtr.cast<ffi.Void>());
      _cFree(outRgbaPtr.cast<ffi.Void>());
      _cFree(outW.cast<ffi.Void>());
      _cFree(outH.cast<ffi.Void>());
    }
  }
}
