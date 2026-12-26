import 'dart:typed_data';

import '../../domain/entities/compression_config.dart';
import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import 'image_analyzer.dart';
import 'image_format_converter.dart';
import 'image_processing_engine.dart';
import 'metadata_manager.dart';
import 'quality_metrics.dart';

class OptimizationRequest {
  final int targetBytes;
  final CompressionMode mode;
  final OutputFormatSelection outputFormatSelection;
  final bool stripMetadata;

  const OptimizationRequest({
    required this.targetBytes,
    required this.mode,
    required this.outputFormatSelection,
    this.stripMetadata = true,
  });
}

class _Candidate {
  final Uint8List bytes;
  final int qualityParam;
  final bool isLossless;
  final String strategy;

  const _Candidate({
    required this.bytes,
    required this.qualityParam,
    required this.isLossless,
    required this.strategy,
  });
}

/// Core Target-Size Optimization Engine.
///
/// Guarantees:
/// - Always encodes every trial from original decoded pixels (no generational loss).
/// - Never resizes, crops, or changes aspect ratio.
/// - Uses binary search over quality / quantization parameters to maximize quality
///   while satisfying [targetBytes].
/// - Strictly honest reporting: never claims success when output exceeds target
///   and never claims lossless when lossy encoding or quantization was used.
class CompressionOptimizer {
  final ImageProcessingEngine engine;

  const CompressionOptimizer({required this.engine});

  Future<CompressionResult> optimize({
    required DecodedSourceImage source,
    required OptimizationRequest request,
    void Function(double progress, String detail)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final sw = Stopwatch()..start();
    final targetBytes = request.targetBytes;
    final outputFormat = request.outputFormatSelection.resolveFor(
      source.inputFormat,
    );

    if (targetBytes <= 0) {
      return _errorResult(
        source: source,
        outputFormat: outputFormat,
        targetBytes: targetBytes,
        elapsed: sw.elapsed,
        message: 'Target size must be greater than 0 bytes.',
      );
    }

    final warnings = ImageFormatConverter.checkConversionWarnings(
      inputFormat: source.inputFormat,
      outputFormat: outputFormat,
      sourceHasAlpha: source.hasAlpha,
      sourceHasExif: source.exif.hasExif,
      stripMetadata: request.stripMetadata,
    );

    onProgress?.call(0.12, 'Analyzing ${source.width}x${source.height}...');

    try {
      switch (outputFormat) {
        case ImageFormat.jpg:
          return await _optimizeJpeg(
            source: source,
            request: request,
            warnings: warnings,
            sw: sw,
            onProgress: onProgress,
            isCancelled: isCancelled,
          );
        case ImageFormat.webp:
          return await _optimizeWebp(
            source: source,
            request: request,
            warnings: warnings,
            sw: sw,
            onProgress: onProgress,
            isCancelled: isCancelled,
          );
        case ImageFormat.png:
          return await _optimizePng(
            source: source,
            request: request,
            warnings: warnings,
            sw: sw,
            onProgress: onProgress,
            isCancelled: isCancelled,
          );
        case ImageFormat.heic:
          // Should never happen because resolveFor maps HEIC -> WEBP
          return await _optimizeWebp(
            source: source,
            request: request,
            warnings: warnings,
            sw: sw,
            onProgress: onProgress,
            isCancelled: isCancelled,
          );
      }
    } catch (e) {
      return _errorResult(
        source: source,
        outputFormat: outputFormat,
        targetBytes: targetBytes,
        elapsed: sw.elapsed,
        message: e.toString(),
      );
    }
  }

  Future<CompressionResult> _optimizeJpeg({
    required DecodedSourceImage source,
    required OptimizationRequest request,
    required List<CompressionWarning> warnings,
    required Stopwatch sw,
    void Function(double progress, String detail)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final target = request.targetBytes;
    final prep = engine.prepareOpaqueReference(source);
    final rgb = prep.rgbImage;
    final refRgba = prep.referenceRgba;

    int trials = 0;
    _Candidate? bestFitting;
    _Candidate? smallestAttempt;

    void record(_Candidate c) {
      if (smallestAttempt == null || c.bytes.length < smallestAttempt!.bytes.length) {
        smallestAttempt = c;
      }
      if (c.bytes.length <= target) {
        if (bestFitting == null ||
            c.qualityParam > bestFitting!.qualityParam ||
            (c.qualityParam == bestFitting!.qualityParam &&
                c.strategy.contains('4:4:4'))) {
          bestFitting = c;
        }
      }
    }

    Future<_Candidate> runTrial(int q, bool chroma444) async {
      trials++;
      final bytes = await engine.encodeJpeg(
        rgbSource: rgb,
        rgbSourceRgba: refRgba,
        quality: q,
        useChroma444: chroma444,
      );
      final c = _Candidate(
        bytes: bytes,
        qualityParam: q,
        isLossless: false,
        strategy: 'JPEG Q$q (${chroma444 ? 'YUV 4:4:4' : 'YUV 4:2:0'})',
      );
      record(c);
      return c;
    }

    if (isCancelled?.call() == true) {
      return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
    }

    // Step 1: Try high-fidelity YUV 4:4:4 at Q95 first
    onProgress?.call(0.20, 'Testing JPEG Q95 (4:4:4)...');
    final q95 = await runTrial(95, true);
    if (q95.bytes.length <= target) {
      if (isCancelled?.call() == true) {
        return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
      }
      onProgress?.call(0.55, 'Testing JPEG Q100 (4:4:4)...');
      await runTrial(100, true);
    } else {
      // Step 2: Check if YUV 4:4:4 Q82 fits (sharp color edges)
      if (isCancelled?.call() == true) {
        return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
      }
      onProgress?.call(0.32, 'Testing JPEG Q82 (4:4:4)...');
      final q82 = await runTrial(82, true);
      if (q82.bytes.length <= target) {
        // Binary search YUV 4:4:4 in [83..94]
        int lo = 83;
        int hi = 94;
        while (lo <= hi) {
          if (isCancelled?.call() == true) {
            return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
          }
          final mid = (lo + hi) >> 1;
          onProgress?.call(0.45 + trials * 0.05, 'Binary search JPEG Q$mid (4:4:4)...');
          final cand = await runTrial(mid, true);
          if (cand.bytes.length <= target) {
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
      } else {
        // Step 3: Binary search YUV 4:2:0 for superior byte efficiency
        final int minQ = request.mode == CompressionMode.strict ? 1 : 45;
        int lo = minQ;
        int hi = 95;

        // Fast lower-bound feasibility check
        if (isCancelled?.call() == true) {
          return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
        }
        onProgress?.call(0.40, 'Checking lower bound JPEG Q$minQ...');
        final floorCand = await runTrial(minQ, false);

        if (floorCand.bytes.length <= target) {
          lo = minQ + 1;
          while (lo <= hi) {
            if (isCancelled?.call() == true) {
              return _cancelledResult(source, ImageFormat.jpg, target, sw.elapsed);
            }
            final mid = (lo + hi) >> 1;
            final prog = (0.45 + (trials / 12.0) * 0.40).clamp(0.45, 0.85);
            onProgress?.call(prog, 'Binary search JPEG Q$mid (4:2:0)...');
            final cand = await runTrial(mid, false);
            if (cand.bytes.length <= target) {
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
        }
      }
    }

    return _finalizeResult(
      source: source,
      referenceRgba: refRgba,
      outputFormat: ImageFormat.jpg,
      request: request,
      bestFitting: bestFitting,
      smallestAttempt: smallestAttempt!,
      trials: trials,
      warnings: warnings,
      sw: sw,
      lowQualityThreshold: 35,
      onProgress: onProgress,
    );
  }

  Future<CompressionResult> _optimizeWebp({
    required DecodedSourceImage source,
    required OptimizationRequest request,
    required List<CompressionWarning> warnings,
    required Stopwatch sw,
    void Function(double progress, String detail)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final target = request.targetBytes;
    int trials = 0;
    _Candidate? bestFitting;
    _Candidate? smallestAttempt;

    void record(_Candidate c) {
      if (smallestAttempt == null || c.bytes.length < smallestAttempt!.bytes.length) {
        smallestAttempt = c;
      }
      if (c.bytes.length <= target) {
        if (bestFitting == null ||
            (c.isLossless && !bestFitting!.isLossless) ||
            (!bestFitting!.isLossless && c.qualityParam > bestFitting!.qualityParam)) {
          bestFitting = c;
        }
      }
    }

    // Step 1: Check true lossless WebP first (ideal for UI screenshots / graphics)
    if (isCancelled?.call() == true) {
      return _cancelledResult(source, ImageFormat.webp, target, sw.elapsed);
    }
    onProgress?.call(0.20, 'Testing Lossless WebP...');
    trials++;
    final losslessBytes = await engine.encodeWebp(
      rgba: source.originalRgba,
      width: source.width,
      height: source.height,
      quality: 100,
      lossless: true,
    );
    final losslessCand = _Candidate(
      bytes: losslessBytes,
      qualityParam: 100,
      isLossless: true,
      strategy: 'WebP Lossless',
    );
    record(losslessCand);

    if (losslessCand.bytes.length > target) {
      final int minQ = request.mode == CompressionMode.strict ? 1 : 40;

      // Fast lower-bound feasibility check
      if (isCancelled?.call() == true) {
        return _cancelledResult(source, ImageFormat.webp, target, sw.elapsed);
      }
      onProgress?.call(0.32, 'Checking WebP Q$minQ...');
      trials++;
      final floorBytes = await engine.encodeWebp(
        rgba: source.originalRgba,
        width: source.width,
        height: source.height,
        quality: minQ,
        lossless: false,
      );
      final floorCand = _Candidate(
        bytes: floorBytes,
        qualityParam: minQ,
        isLossless: false,
        strategy: 'WebP Lossy Q$minQ (Sharp YUV)',
      );
      record(floorCand);

      if (floorCand.bytes.length <= target) {
        int lo = minQ + 1;
        int hi = 100;
        while (lo <= hi) {
          if (isCancelled?.call() == true) {
            return _cancelledResult(source, ImageFormat.webp, target, sw.elapsed);
          }
          final mid = (lo + hi) >> 1;
          final prog = (0.40 + (trials / 10.0) * 0.45).clamp(0.40, 0.85);
          onProgress?.call(prog, 'Binary search WebP Q$mid...');
          trials++;
          final bytes = await engine.encodeWebp(
            rgba: source.originalRgba,
            width: source.width,
            height: source.height,
            quality: mid,
            lossless: false,
          );
          final cand = _Candidate(
            bytes: bytes,
            qualityParam: mid,
            isLossless: false,
            strategy: 'WebP Lossy Q$mid (Sharp YUV)',
          );
          record(cand);
          if (bytes.length <= target) {
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
      }
    }

    return _finalizeResult(
      source: source,
      referenceRgba: source.originalRgba,
      outputFormat: ImageFormat.webp,
      request: request,
      bestFitting: bestFitting,
      smallestAttempt: smallestAttempt!,
      trials: trials,
      warnings: warnings,
      sw: sw,
      lowQualityThreshold: 30,
      onProgress: onProgress,
    );
  }

  Future<CompressionResult> _optimizePng({
    required DecodedSourceImage source,
    required OptimizationRequest request,
    required List<CompressionWarning> warnings,
    required Stopwatch sw,
    void Function(double progress, String detail)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final target = request.targetBytes;
    int trials = 0;
    _Candidate? bestFitting;
    _Candidate? smallestAttempt;

    void record(_Candidate c) {
      if (smallestAttempt == null || c.bytes.length < smallestAttempt!.bytes.length) {
        smallestAttempt = c;
      }
      if (c.bytes.length <= target) {
        if (bestFitting == null ||
            (c.isLossless && !bestFitting!.isLossless) ||
            (!bestFitting!.isLossless && c.qualityParam > bestFitting!.qualityParam)) {
          bestFitting = c;
        }
      }
    }

    // Step 1: True Lossless PNG (zlib level 9, stripped metadata)
    if (isCancelled?.call() == true) {
      return _cancelledResult(source, ImageFormat.png, target, sw.elapsed);
    }
    onProgress?.call(0.25, 'Encoding Lossless PNG (level 9)...');
    trials++;
    final losslessBytes = engine.encodePngLossless(source.originalImage, level: 9);
    final losslessCand = _Candidate(
      bytes: losslessBytes,
      qualityParam: 256,
      isLossless: true,
      strategy: 'PNG Lossless (Deflate L9)',
    );
    record(losslessCand);

    // Step 2: If lossless PNG exceeds target, try palette quantization (explicitly lossy!)
    if (losslessCand.bytes.length > target) {
      final paletteLevels = request.mode == CompressionMode.strict
          ? const [16, 24, 32, 48, 64, 96, 128, 192, 256]
          : const [64, 96, 128, 192, 256];

      // Check smallest allowed palette first for fast feasibility test
      if (isCancelled?.call() == true) {
        return _cancelledResult(source, ImageFormat.png, target, sw.elapsed);
      }
      final minColors = paletteLevels.first;
      onProgress?.call(0.40, 'Testing PNG quantized ($minColors colors)...');
      trials++;
      final minBytes = engine.encodePngQuantized(
        source.originalImage,
        numberOfColors: minColors,
        level: 9,
      );
      final minCand = _Candidate(
        bytes: minBytes,
        qualityParam: minColors,
        isLossless: false,
        strategy: 'PNG Indexed/Lossy ($minColors colors)',
      );
      record(minCand);

      if (minCand.bytes.length <= target) {
        int lo = 1;
        int hi = paletteLevels.length - 1;
        while (lo <= hi) {
          if (isCancelled?.call() == true) {
            return _cancelledResult(source, ImageFormat.png, target, sw.elapsed);
          }
          final mid = (lo + hi) >> 1;
          final colors = paletteLevels[mid];
          final prog = (0.45 + (trials / 8.0) * 0.40).clamp(0.45, 0.85);
          onProgress?.call(prog, 'Binary search PNG ($colors colors)...');
          trials++;
          final bytes = engine.encodePngQuantized(
            source.originalImage,
            numberOfColors: colors,
            level: 9,
          );
          final cand = _Candidate(
            bytes: bytes,
            qualityParam: colors,
            isLossless: false,
            strategy: 'PNG Indexed/Lossy ($colors colors)',
          );
          record(cand);
          if (bytes.length <= target) {
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
      }
    }

    final result = await _finalizeResult(
      source: source,
      referenceRgba: source.originalRgba,
      outputFormat: ImageFormat.png,
      request: request,
      bestFitting: bestFitting,
      smallestAttempt: smallestAttempt!,
      trials: trials,
      warnings: warnings,
      sw: sw,
      lowQualityThreshold: 48,
      onProgress: onProgress,
    );

    // If PNG failed to hit target, add explicit honest advice to switch to WebP/JPG
    if (!result.meetsTarget) {
      final extra = [
        ...result.warnings,
        const CompressionWarning(
          code: 'png_format_limitation',
          messageTh:
              'ข้อจำกัดของ PNG: รูปภาพที่มีรายละเอียดสีสูงมักมีขนาดใหญ่ในรูปแบบ PNG แนะนำให้เปลี่ยนเป็น WEBP (รองรับพื้นหลังใสและเล็กกว่ามาก) หรือ JPG',
          messageEn:
              'PNG limitation: photographic/high-detail images stay large in PNG. Consider converting to WEBP (supports transparency at much smaller size) or JPG.',
        ),
      ];
      return result.copyWith(warnings: extra);
    }

    return result;
  }

  Future<CompressionResult> _finalizeResult({
    required DecodedSourceImage source,
    required Uint8List referenceRgba,
    required ImageFormat outputFormat,
    required OptimizationRequest request,
    required _Candidate? bestFitting,
    required _Candidate smallestAttempt,
    required int trials,
    required List<CompressionWarning> warnings,
    required Stopwatch sw,
    required int lowQualityThreshold,
    void Function(double progress, String detail)? onProgress,
  }) async {
    final target = request.targetBytes;
    final chosen = bestFitting ?? smallestAttempt;

    onProgress?.call(0.90, 'Calculating PSNR & SSIM quality metrics...');

    QualityScore? score;
    if (chosen.isLossless) {
      score = const QualityScore(psnrDb: double.infinity, ssim: 1.0);
    } else {
      final decodedOut = await engine.decodeBackToRgba(chosen.bytes, outputFormat);
      if (decodedOut != null && decodedOut.length == referenceRgba.length) {
        score = QualityMetrics.compute(
          originalRgba: referenceRgba,
          compressedRgba: decodedOut,
          width: source.width,
          height: source.height,
          includeAlphaInPsnr:
              source.hasAlpha && outputFormat.supportsTransparency,
        );
      }
    }

    final allWarnings = List<CompressionWarning>.from(warnings);
    late CompressionStatus status;

    if (bestFitting != null) {
      final bool severeLoss = !chosen.isLossless &&
          (chosen.qualityParam < lowQualityThreshold ||
              (score != null && score.ssim < 0.85));

      if (source.originalFileBytes <= target &&
          source.inputFormat == outputFormat &&
          !severeLoss) {
        status = CompressionStatus.alreadyUnderTarget;
      } else if (severeLoss) {
        status = CompressionStatus.successWithQualityWarning;
        allWarnings.add(
          CompressionWarning(
            code: 'quality_degraded',
            messageTh:
                'ไฟล์ได้ขนาดตามเป้าหมายแล้ว แต่ต้องลดคุณภาพค่อนข้างมาก (SSIM: ${score?.ssim.toStringAsFixed(3) ?? '-'}) แนะนำให้เพิ่มขนาดเป้าหมายหรือเปลี่ยนเป็นรูปแบบ WEBP',
            messageEn:
                'Target size was met, but visual quality degraded significantly (SSIM: ${score?.ssim.toStringAsFixed(3) ?? '-'}). Consider raising target size or switching to WEBP.',
          ),
        );
      } else {
        status = CompressionStatus.success;
      }
    } else {
      // NEVER claim success when compressed size > targetBytes!
      if (request.mode == CompressionMode.strict) {
        status = CompressionStatus.targetNotAchievable;
        allWarnings.add(
          CompressionWarning(
            code: 'strict_target_impossible',
            messageTh:
                'ไม่สามารถบีบอัดให้ต่ำกว่าขนาดเป้าหมายได้โดยไม่ปรับลด Resolution (${source.width}x${source.height}) แนะนำให้เปลี่ยนรูปแบบเป็น WEBP หรือเพิ่มขนาดเป้าหมาย',
            messageEn:
                'Cannot reach target size without reducing resolution (${source.width}x${source.height}). Try switching output format to WEBP or increasing target size.',
          ),
        );
      } else {
        status = CompressionStatus.bestQualityExceededTarget;
        allWarnings.add(
          CompressionWarning(
            code: 'best_quality_exceeded',
            messageTh:
                'Best Quality Mode: คงคุณภาพภาพไว้ในระดับที่เหมาะสม ทำให้ขนาดไฟล์ยังเกินเป้าหมาย หากต้องการให้เล็กกว่านี้ให้เปลี่ยนเป็น Strict Mode หรือใช้รูปแบบ WEBP',
            messageEn:
                'Best Quality Mode preserved acceptable visual quality, so the file exceeds the target size. Switch to Strict Mode or WEBP to push size lower.',
          ),
        );
      }
    }

    final metaReport = MetadataManager.buildPostEncodeReport(
      sourceInspection: source.exif,
      stripped: request.stripMetadata,
    );

    sw.stop();
    onProgress?.call(1.0, 'Completed');

    return CompressionResult(
      status: status,
      outputBytes: chosen.bytes,
      originalBytes: source.originalFileBytes,
      compressedBytes: chosen.bytes.length,
      targetBytes: target,
      originalWidth: source.width,
      originalHeight: source.height,
      outputWidth: source.width,
      outputHeight: source.height,
      inputFormat: source.inputFormat,
      outputFormat: outputFormat,
      isLossless: chosen.isLossless,
      strategyDescription: chosen.strategy,
      qualityParameter: chosen.qualityParam,
      trialsExecuted: trials,
      elapsed: sw.elapsed,
      qualityScore: score,
      metadataReport: metaReport,
      warnings: allWarnings,
    );
  }

  CompressionResult _cancelledResult(
    DecodedSourceImage source,
    ImageFormat outputFormat,
    int targetBytes,
    Duration elapsed,
  ) {
    return CompressionResult(
      status: CompressionStatus.cancelled,
      outputBytes: null,
      originalBytes: source.originalFileBytes,
      compressedBytes: 0,
      targetBytes: targetBytes,
      originalWidth: source.width,
      originalHeight: source.height,
      outputWidth: source.width,
      outputHeight: source.height,
      inputFormat: source.inputFormat,
      outputFormat: outputFormat,
      isLossless: false,
      strategyDescription: 'Cancelled',
      qualityParameter: null,
      trialsExecuted: 0,
      elapsed: elapsed,
    );
  }

  CompressionResult _errorResult({
    required DecodedSourceImage source,
    required ImageFormat outputFormat,
    required int targetBytes,
    required Duration elapsed,
    required String message,
  }) {
    return CompressionResult(
      status: CompressionStatus.failed,
      outputBytes: null,
      originalBytes: source.originalFileBytes,
      compressedBytes: 0,
      targetBytes: targetBytes,
      originalWidth: source.width,
      originalHeight: source.height,
      outputWidth: source.width,
      outputHeight: source.height,
      inputFormat: source.inputFormat,
      outputFormat: outputFormat,
      isLossless: false,
      strategyDescription: 'Failed',
      qualityParameter: null,
      trialsExecuted: 0,
      elapsed: elapsed,
      errorMessage: message,
    );
  }
}
