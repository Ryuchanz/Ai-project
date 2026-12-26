import 'package:flutter/services.dart';

import 'native_codec_bridge.dart';

class AndroidChannelCodec {
  AndroidChannelCodec._();

  static const MethodChannel _channel =
      MethodChannel('com.cook45.imagecompressor/native_codec');

  static Future<DecodedRgbaImage?> decodeImageBytes(Uint8List bytes) async {
    final map = await _channel.invokeMapMethod<String, dynamic>(
      'decodeImageBytes',
      {'bytes': bytes},
    );
    if (map == null) return null;
    final rgba = map['rgba'] as Uint8List?;
    final width = map['width'] as int?;
    final height = map['height'] as int?;
    if (rgba == null || width == null || height == null) return null;
    return DecodedRgbaImage(rgba: rgba, width: width, height: height);
  }

  static Future<Uint8List?> encodeWebpRgba({
    required Uint8List rgba,
    required int width,
    required int height,
    required int quality,
    required bool lossless,
  }) async {
    return _channel.invokeMethod<Uint8List>('encodeWebpRgba', {
      'rgba': rgba,
      'width': width,
      'height': height,
      'quality': quality,
      'lossless': lossless,
    });
  }

  static Future<Uint8List?> encodeJpegRgba({
    required Uint8List rgba,
    required int width,
    required int height,
    required int quality,
  }) async {
    return _channel.invokeMethod<Uint8List>('encodeJpegRgba', {
      'rgba': rgba,
      'width': width,
      'height': height,
      'quality': quality,
    });
  }
}
