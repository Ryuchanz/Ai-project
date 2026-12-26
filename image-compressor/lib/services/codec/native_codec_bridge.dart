import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/services.dart';

import 'android_channel_codec.dart';
import 'windows_ffi_codec.dart';

class DecodedRgbaImage {
  final Uint8List rgba;
  final int width;
  final int height;

  const DecodedRgbaImage({
    required this.rgba,
    required this.width,
    required this.height,
  });
}

class NativeCodecException implements Exception {
  final String code;
  final String messageTh;
  final String messageEn;

  const NativeCodecException({
    required this.code,
    required this.messageTh,
    required this.messageEn,
  });

  @override
  String toString() => 'NativeCodecException($code): $messageEn';
}

/// Unified platform-native codec abstraction.
/// - Windows: FFI -> native_codec.dll (Google libwebp 1.6.0 + Windows WIC for HEIC)
/// - Android: MethodChannel -> Kotlin ImageDecoder (HEIC) + Bitmap.compress (WebP/JPEG)
class NativeCodecBridge {
  final RootIsolateToken? rootIsolateToken;
  bool _isolateMessengerInitialized = false;

  NativeCodecBridge({this.rootIsolateToken});

  void _ensureIsolateMessengerIfNeeded() {
    if (!_isolateMessengerInitialized && rootIsolateToken != null && Platform.isAndroid) {
      BackgroundIsolateBinaryMessenger.ensureInitialized(rootIsolateToken!);
      _isolateMessengerInitialized = true;
    }
  }

  bool get supportsNativeWebpEncode {
    if (Platform.isWindows) {
      return WindowsFfiCodec.instance.isAvailable;
    }
    if (Platform.isAndroid) {
      return true;
    }
    return false;
  }

  bool get supportsNativeHeicDecode {
    if (Platform.isWindows) {
      return WindowsFfiCodec.instance.isAvailable;
    }
    if (Platform.isAndroid) {
      return true;
    }
    return false;
  }

  Future<Uint8List?> encodeWebpRgba({
    required Uint8List rgba,
    required int width,
    required int height,
    required int quality,
    required bool lossless,
  }) async {
    if (Platform.isWindows && WindowsFfiCodec.instance.isAvailable) {
      return WindowsFfiCodec.instance.encodeWebpRgba(
        rgba: rgba,
        width: width,
        height: height,
        quality: quality.toDouble(),
        lossless: lossless,
      );
    }
    if (Platform.isAndroid) {
      _ensureIsolateMessengerIfNeeded();
      return AndroidChannelCodec.encodeWebpRgba(
        rgba: rgba,
        width: width,
        height: height,
        quality: quality,
        lossless: lossless,
      );
    }
    return null;
  }

  Future<Uint8List?> encodeJpegRgbaFast({
    required Uint8List rgba,
    required int width,
    required int height,
    required int quality,
  }) async {
    if (Platform.isAndroid) {
      _ensureIsolateMessengerIfNeeded();
      return AndroidChannelCodec.encodeJpegRgba(
        rgba: rgba,
        width: width,
        height: height,
        quality: quality,
      );
    }
    return null;
  }

  Future<DecodedRgbaImage?> decodeWebpRgba(Uint8List bytes) async {
    if (Platform.isWindows && WindowsFfiCodec.instance.isAvailable) {
      return WindowsFfiCodec.instance.decodeWebpRgba(bytes);
    }
    if (Platform.isAndroid) {
      _ensureIsolateMessengerIfNeeded();
      return AndroidChannelCodec.decodeImageBytes(bytes);
    }
    return null;
  }

  Future<DecodedRgbaImage> decodeHeicFile(String filePath, Uint8List bytes) async {
    if (Platform.isWindows && WindowsFfiCodec.instance.isAvailable) {
      return WindowsFfiCodec.instance.decodeWicFile(filePath);
    }
    if (Platform.isAndroid) {
      _ensureIsolateMessengerIfNeeded();
      final decoded = await AndroidChannelCodec.decodeImageBytes(bytes);
      if (decoded != null) return decoded;
      throw const NativeCodecException(
        code: 'heic_decode_failed',
        messageTh: 'ไม่สามารถถอดรหัสไฟล์ HEIC บนอุปกรณ์นี้ได้ (ต้องใช้ Android 9 ขึ้นไป)',
        messageEn: 'Failed to decode HEIC on this device (requires Android 9 or newer).',
      );
    }
    throw const NativeCodecException(
      code: 'heic_unsupported_platform',
      messageTh: 'สภาพแวดล้อมปัจจุบันไม่รองรับการถอดรหัสไฟล์ HEIC โดยตรง',
      messageEn: 'Current environment does not support native HEIC decoding.',
    );
  }
}
