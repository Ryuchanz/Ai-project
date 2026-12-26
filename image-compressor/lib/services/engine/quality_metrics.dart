import 'dart:math' as math;
import 'dart:typed_data';

import '../../domain/entities/compression_result.dart';

/// Computes objective image quality metrics (PSNR in dB and windowed SSIM in [0, 1])
/// directly on raw RGBA8 pixel buffers of identical dimensions.
class QualityMetrics {
  QualityMetrics._();

  static QualityScore compute({
    required Uint8List originalRgba,
    required Uint8List compressedRgba,
    required int width,
    required int height,
    bool includeAlphaInPsnr = false,
  }) {
    final pixelCount = width * height;
    if (pixelCount <= 0 ||
        originalRgba.length < pixelCount * 4 ||
        compressedRgba.length < pixelCount * 4) {
      return const QualityScore(psnrDb: 0, ssim: 0);
    }

    // 1. PSNR (RGB or RGBA)
    double sumSq = 0.0;
    final channels = includeAlphaInPsnr ? 4 : 3;
    for (int i = 0; i < pixelCount * 4; i += 4) {
      final dr = originalRgba[i] - compressedRgba[i];
      final dg = originalRgba[i + 1] - compressedRgba[i + 1];
      final db = originalRgba[i + 2] - compressedRgba[i + 2];
      sumSq += (dr * dr + dg * dg + db * db).toDouble();
      if (includeAlphaInPsnr) {
        final da = originalRgba[i + 3] - compressedRgba[i + 3];
        sumSq += (da * da).toDouble();
      }
    }

    final mse = sumSq / (pixelCount * channels);
    final psnr = mse <= 1e-12
        ? double.infinity
        : 10.0 * (math.log((255.0 * 255.0) / mse) / math.ln10);

    // 2. Windowed Luminance SSIM (8x8 blocks, Wang et al. 2004)
    if (mse <= 1e-12) {
      return const QualityScore(psnrDb: double.infinity, ssim: 1.0);
    }

    final ssim = _computeWindowedSsim(
      originalRgba: originalRgba,
      compressedRgba: compressedRgba,
      width: width,
      height: height,
    );

    return QualityScore(psnrDb: psnr, ssim: ssim);
  }

  static double _lumaAt(Uint8List rgba, int offset) {
    return 0.299 * rgba[offset] +
        0.587 * rgba[offset + 1] +
        0.114 * rgba[offset + 2];
  }

  static double _computeWindowedSsim({
    required Uint8List originalRgba,
    required Uint8List compressedRgba,
    required int width,
    required int height,
  }) {
    const int win = 8;
    const double c1 = (0.01 * 255.0) * (0.01 * 255.0); // 6.5025
    const double c2 = (0.03 * 255.0) * (0.03 * 255.0); // 58.5225

    if (width < win || height < win) {
      return _blockSsim(
        originalRgba,
        compressedRgba,
        width,
        0,
        0,
        width,
        height,
        c1,
        c2,
      );
    }

    final blocksX = width ~/ win;
    final blocksY = height ~/ win;
    final totalBlocks = blocksX * blocksY;

    // Sample up to ~2048 evenly distributed 8x8 blocks so 12MP images finish in <20ms
    final int strideBlocks =
        totalBlocks > 2048 ? math.sqrt(totalBlocks / 2048.0).ceil() : 1;

    double ssimSum = 0.0;
    int count = 0;

    for (int by = 0; by < blocksY; by += strideBlocks) {
      final y0 = by * win;
      for (int bx = 0; bx < blocksX; bx += strideBlocks) {
        final x0 = bx * win;
        ssimSum += _blockSsim(
          originalRgba,
          compressedRgba,
          width,
          x0,
          y0,
          win,
          win,
          c1,
          c2,
        );
        count++;
      }
    }

    if (count == 0) return 1.0;
    return (ssimSum / count).clamp(0.0, 1.0);
  }

  static double _blockSsim(
    Uint8List a,
    Uint8List b,
    int imgWidth,
    int x0,
    int y0,
    int bw,
    int bh,
    double c1,
    double c2,
  ) {
    final n = bw * bh;
    double meanA = 0.0;
    double meanB = 0.0;

    for (int dy = 0; dy < bh; dy++) {
      final rowStart = ((y0 + dy) * imgWidth + x0) * 4;
      for (int dx = 0; dx < bw; dx++) {
        final off = rowStart + dx * 4;
        meanA += _lumaAt(a, off);
        meanB += _lumaAt(b, off);
      }
    }
    meanA /= n;
    meanB /= n;

    double varA = 0.0;
    double varB = 0.0;
    double cov = 0.0;

    for (int dy = 0; dy < bh; dy++) {
      final rowStart = ((y0 + dy) * imgWidth + x0) * 4;
      for (int dx = 0; dx < bw; dx++) {
        final off = rowStart + dx * 4;
        final da = _lumaAt(a, off) - meanA;
        final db = _lumaAt(b, off) - meanB;
        varA += da * da;
        varB += db * db;
        cov += da * db;
      }
    }

    final denomN = n > 1 ? (n - 1).toDouble() : 1.0;
    varA /= denomN;
    varB /= denomN;
    cov /= denomN;

    final num = (2.0 * meanA * meanB + c1) * (2.0 * cov + c2);
    final den = (meanA * meanA + meanB * meanB + c1) * (varA + varB + c2);
    if (den.abs() < 1e-12) return 1.0;
    return (num / den).clamp(0.0, 1.0);
  }
}
