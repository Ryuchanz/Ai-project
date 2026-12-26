import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:image_compressor/domain/entities/compression_config.dart';
import 'package:image_compressor/domain/entities/compression_result.dart';
import 'package:image_compressor/domain/entities/image_format.dart';
import 'package:image_compressor/services/codec/native_codec_bridge.dart';
import 'package:image_compressor/services/engine/compression_optimizer.dart';
import 'package:image_compressor/services/engine/image_analyzer.dart';
import 'package:image_compressor/services/engine/image_format_converter.dart';
import 'package:image_compressor/services/engine/image_processing_engine.dart';
import 'package:image_compressor/services/engine/quality_metrics.dart';

Uint8List _createRichPhotoJpg({int width = 480, int height = 320}) {
  final image = img.Image(width: width, height: height, numChannels: 3);
  final rng = math.Random(42);
  for (int y = 0; y < height; y++) {
    for (int x = 0; x < width; x++) {
      final wave = ((math.sin(x * 0.08) + math.cos(y * 0.06)) * 45).round();
      final noise = rng.nextInt(36) - 18;
      final r = (120 + (x * 120 ~/ width) + wave + noise).clamp(0, 255);
      final g = (80 + (y * 140 ~/ height) - wave ~/ 2 + noise).clamp(0, 255);
      final b = (140 + ((x + y) * 80 ~/ (width + height)) + noise).clamp(0, 255);
      image.setPixelRgb(x, y, r, g, b);
    }
  }
  return Uint8List.fromList(img.encodeJpg(image, quality: 98));
}

Uint8List _createTransparentPng({int width = 200, int height = 200}) {
  final image = img.Image(width: width, height: height, numChannels: 4);
  for (int y = 0; y < height; y++) {
    for (int x = 0; x < width; x++) {
      final dx = x - width / 2;
      final dy = y - height / 2;
      final dist = math.sqrt(dx * dx + dy * dy);
      if (dist < 70) {
        image.setPixelRgba(x, y, 40, 160, 240, 255);
      } else if (dist < 85) {
        image.setPixelRgba(x, y, 40, 160, 240, 128);
      } else {
        image.setPixelRgba(x, y, 0, 0, 0, 0);
      }
    }
  }
  return Uint8List.fromList(img.encodePng(image, level: 6));
}

void main() {
  final bridge = NativeCodecBridge();
  final engine = ImageProcessingEngine(nativeCodec: bridge);
  final optimizer = CompressionOptimizer(engine: engine);

  group('QualityMetrics (PSNR & SSIM)', () {
    test('Identical buffers produce infinite PSNR and SSIM 1.0', () {
      final buf = Uint8List.fromList(List.generate(64 * 64 * 4, (i) => i % 256));
      final score = QualityMetrics.compute(
        originalRgba: buf,
        compressedRgba: Uint8List.fromList(buf),
        width: 64,
        height: 64,
      );
      expect(score.psnrDb.isInfinite, isTrue);
      expect(score.ssim, closeTo(1.0, 1e-6));
    });

    test('Perturbed buffers produce finite PSNR and lower SSIM', () {
      final orig = Uint8List.fromList(List.generate(64 * 64 * 4, (i) => (i * 7) % 256));
      final mod = Uint8List.fromList(orig);
      for (int i = 0; i < mod.length; i += 4) {
        mod[i] = (mod[i] + 15).clamp(0, 255);
      }
      final score = QualityMetrics.compute(
        originalRgba: orig,
        compressedRgba: mod,
        width: 64,
        height: 64,
      );
      expect(score.psnrDb.isFinite, isTrue);
      expect(score.psnrDb, greaterThan(15.0));
      expect(score.ssim, lessThan(1.0));
      expect(score.ssim, greaterThan(0.5));
    });
  });

  group('CompressionOptimizer (JPEG / PNG / Modes)', () {
    test('Strict Mode compresses JPEG under target without changing resolution', () async {
      final rawJpg = _createRichPhotoJpg(width: 480, height: 320);
      expect(rawJpg.length, greaterThan(45 * 1024));

      final source = await ImageAnalyzer.decodeBytes(
        rawBytes: rawJpg,
        filePath: 'sample.jpg',
        nativeCodec: bridge,
      );

      const targetBytes = 25 * 1024;
      final res = await optimizer.optimize(
        source: source,
        request: const OptimizationRequest(
          targetBytes: targetBytes,
          mode: CompressionMode.strict,
          outputFormatSelection: OutputFormatSelection.jpg,
        ),
      );

      expect(res.outputBytes, isNotNull);
      expect(res.compressedBytes, lessThanOrEqualTo(targetBytes));
      expect(res.meetsTarget, isTrue);
      expect(res.isSuccessful, isTrue);
      expect(res.isLossless, isFalse);
      expect(res.outputWidth, equals(480));
      expect(res.outputHeight, equals(320));
      expect(res.qualityScore, isNotNull);
      expect(res.qualityScore!.ssim, greaterThan(0.7));
    });

    test('Strict Mode honestly reports targetNotAchievable when target is impossible', () async {
      final rawJpg = _createRichPhotoJpg(width: 480, height: 320);
      final source = await ImageAnalyzer.decodeBytes(
        rawBytes: rawJpg,
        filePath: 'impossible.jpg',
        nativeCodec: bridge,
      );

      // 1 KB is impossible for a 480x320 noisy photo without resizing
      const targetBytes = 1024;
      final res = await optimizer.optimize(
        source: source,
        request: const OptimizationRequest(
          targetBytes: targetBytes,
          mode: CompressionMode.strict,
          outputFormatSelection: OutputFormatSelection.jpg,
        ),
      );

      expect(res.status, equals(CompressionStatus.targetNotAchievable));
      expect(res.isSuccessful, isFalse);
      expect(res.meetsTarget, isFalse);
      expect(res.outputWidth, equals(480));
      expect(res.outputHeight, equals(320));
      expect(res.warnings.any((w) => w.code == 'strict_target_impossible'), isTrue);
    });

    test('Best Quality Mode keeps quality floor and warns when exceeding target', () async {
      final rawJpg = _createRichPhotoJpg(width: 480, height: 320);
      final source = await ImageAnalyzer.decodeBytes(
        rawBytes: rawJpg,
        filePath: 'bestq.jpg',
        nativeCodec: bridge,
      );

      // Very small target so quality floor (45) cannot fit
      const targetBytes = 6 * 1024;
      final res = await optimizer.optimize(
        source: source,
        request: const OptimizationRequest(
          targetBytes: targetBytes,
          mode: CompressionMode.bestQuality,
          outputFormatSelection: OutputFormatSelection.jpg,
        ),
      );

      expect(res.status, equals(CompressionStatus.bestQualityExceededTarget));
      expect(res.qualityParameter, greaterThanOrEqualTo(45));
      expect(res.warnings.any((w) => w.code == 'best_quality_exceeded'), isTrue);
    });

    test('PNG preserves Alpha channel when output format is PNG', () async {
      final rawPng = _createTransparentPng();
      final source = await ImageAnalyzer.decodeBytes(
        rawBytes: rawPng,
        filePath: 'logo.png',
        nativeCodec: bridge,
      );
      expect(source.hasAlpha, isTrue);

      final res = await optimizer.optimize(
        source: source,
        request: const OptimizationRequest(
          targetBytes: 20 * 1024,
          mode: CompressionMode.strict,
          outputFormatSelection: OutputFormatSelection.png,
        ),
      );

      expect(res.outputBytes, isNotNull);
      expect(res.meetsTarget, isTrue);

      final decodedOut = img.decodePng(res.outputBytes!);
      expect(decodedOut, isNotNull);
      final outRgba = ImageFormatConverter.toRgbaBytes(decodedOut!);
      expect(ImageFormatConverter.detectRealAlpha(outRgba), isTrue);
      // Corner pixel (0,0) must remain fully transparent
      expect(outRgba[3], equals(0));
    });

    test('Converting transparent PNG to JPG emits alpha_removed warning', () async {
      final rawPng = _createTransparentPng();
      final source = await ImageAnalyzer.decodeBytes(
        rawBytes: rawPng,
        filePath: 'logo.png',
        nativeCodec: bridge,
      );

      final res = await optimizer.optimize(
        source: source,
        request: const OptimizationRequest(
          targetBytes: 30 * 1024,
          mode: CompressionMode.strict,
          outputFormatSelection: OutputFormatSelection.jpg,
        ),
      );

      expect(res.outputFormat, equals(ImageFormat.jpg));
      expect(res.warnings.any((w) => w.code == 'alpha_removed'), isTrue);
      expect(res.outputBytes, isNotNull);
      expect(img.decodeJpg(res.outputBytes!), isNotNull);
    });
  });
}
