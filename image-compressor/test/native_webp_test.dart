import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:image_compressor/domain/entities/compression_config.dart';
import 'package:image_compressor/domain/entities/image_format.dart';
import 'package:image_compressor/services/codec/native_codec_bridge.dart';
import 'package:image_compressor/services/codec/windows_ffi_codec.dart';
import 'package:image_compressor/services/engine/compression_optimizer.dart';
import 'package:image_compressor/services/engine/image_analyzer.dart';
import 'package:image_compressor/services/engine/image_format_converter.dart';
import 'package:image_compressor/services/engine/image_processing_engine.dart';

Uint8List _createAlphaGraphicPng({int width = 320, int height = 240}) {
  final image = img.Image(width: width, height: height, numChannels: 4);
  final rng = math.Random(7);
  for (int y = 0; y < height; y++) {
    for (int x = 0; x < width; x++) {
      if (x < 40 && y < 40) {
        image.setPixelRgba(x, y, 0, 0, 0, 0);
      } else {
        final r = ((x * 255 ~/ width) + rng.nextInt(15)).clamp(0, 255);
        final g = ((y * 255 ~/ height) + rng.nextInt(15)).clamp(0, 255);
        final b = (((x + y) * 180 ~/ (width + height)) + 40).clamp(0, 255);
        image.setPixelRgba(x, y, r, g, b, 255);
      }
    }
  }
  return Uint8List.fromList(img.encodePng(image, level: 4));
}

void main() {
  test('Windows native_codec.dll encodes & decodes WebP with Alpha under target size', () async {
    if (!Platform.isWindows || !WindowsFfiCodec.instance.isAvailable) {
      // Skip cleanly when DLL is not yet built on non-Windows hosts
      return;
    }

    final bridge = NativeCodecBridge();
    final engine = ImageProcessingEngine(nativeCodec: bridge);
    final optimizer = CompressionOptimizer(engine: engine);

    final rawPng = _createAlphaGraphicPng();
    final source = await ImageAnalyzer.decodeBytes(
      rawBytes: rawPng,
      filePath: 'graphic.png',
      nativeCodec: bridge,
    );

    const targetBytes = 15 * 1024;
    final res = await optimizer.optimize(
      source: source,
      request: const OptimizationRequest(
        targetBytes: targetBytes,
        mode: CompressionMode.strict,
        outputFormatSelection: OutputFormatSelection.webp,
      ),
    );

    expect(res.outputFormat, equals(ImageFormat.webp));
    expect(res.outputBytes, isNotNull);
    expect(res.compressedBytes, lessThanOrEqualTo(targetBytes));
    expect(res.meetsTarget, isTrue);
    expect(res.outputWidth, equals(320));
    expect(res.outputHeight, equals(240));
    expect(res.qualityScore, isNotNull);
    expect(res.qualityScore!.ssim, greaterThan(0.85));

    // Verify decoded WebP preserves transparency in corner (0,0)
    final decoded = WindowsFfiCodec.instance.decodeWebpRgba(res.outputBytes!);
    expect(decoded.width, equals(320));
    expect(decoded.height, equals(240));
    expect(ImageFormatConverter.detectRealAlpha(decoded.rgba), isTrue);
    expect(decoded.rgba[3], equals(0));
  });
}
