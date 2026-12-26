import 'dart:typed_data';

import 'image_format.dart';

enum CompressionStatus {
  /// Achieved target size with acceptable quality.
  success,

  /// Achieved target size strictly, but quality degraded significantly.
  successWithQualityWarning,

  /// Best Quality Mode: kept good quality, but file still exceeds target size.
  bestQualityExceededTarget,

  /// Strict Mode: even minimum encoding settings cannot reach target size without resizing.
  targetNotAchievable,

  /// Source was already smaller than target size (still re-encoded/converted as requested).
  alreadyUnderTarget,

  /// Processing failed with an error.
  failed,

  /// Cancelled by user.
  cancelled,
}

class QualityScore {
  /// Peak Signal-to-Noise Ratio in dB (double.infinity when identical).
  final double psnrDb;

  /// Structural Similarity Index Measure in [0.0, 1.0].
  final double ssim;

  const QualityScore({
    required this.psnrDb,
    required this.ssim,
  });

  /// Human-friendly 0..100 visual fidelity index derived from SSIM.
  double get fidelityPercent => (ssim.clamp(0.0, 1.0) * 100.0);
}

class CompressionWarning {
  final String code;
  final String messageTh;
  final String messageEn;

  const CompressionWarning({
    required this.code,
    required this.messageTh,
    required this.messageEn,
  });

  String localized(bool isThai) => isThai ? messageTh : messageEn;
}

class ImageMetadataReport {
  final bool hasExif;
  final int exifTagCount;
  final bool hasGps;
  final bool wasStripped;
  final List<String> strippedCategories;

  const ImageMetadataReport({
    required this.hasExif,
    required this.exifTagCount,
    required this.hasGps,
    required this.wasStripped,
    this.strippedCategories = const [],
  });
}

class CompressionResult {
  final CompressionStatus status;
  final Uint8List? outputBytes;
  final int originalBytes;
  final int compressedBytes;
  final int targetBytes;
  final int originalWidth;
  final int originalHeight;
  final int outputWidth;
  final int outputHeight;
  final ImageFormat inputFormat;
  final ImageFormat outputFormat;
  final bool isLossless;
  final String strategyDescription;
  final int? qualityParameter;
  final int trialsExecuted;
  final Duration elapsed;
  final QualityScore? qualityScore;
  final ImageMetadataReport? metadataReport;
  final List<CompressionWarning> warnings;
  final String? errorMessage;
  final String? savedPath;
  final int? verifiedDiskBytes;

  const CompressionResult({
    required this.status,
    required this.outputBytes,
    required this.originalBytes,
    required this.compressedBytes,
    required this.targetBytes,
    required this.originalWidth,
    required this.originalHeight,
    required this.outputWidth,
    required this.outputHeight,
    required this.inputFormat,
    required this.outputFormat,
    required this.isLossless,
    required this.strategyDescription,
    required this.qualityParameter,
    required this.trialsExecuted,
    required this.elapsed,
    this.qualityScore,
    this.metadataReport,
    this.warnings = const [],
    this.errorMessage,
    this.savedPath,
    this.verifiedDiskBytes,
  });

  double get reductionPercent {
    if (originalBytes <= 0) return 0;
    return ((originalBytes - compressedBytes) / originalBytes) * 100.0;
  }

  bool get meetsTarget => compressedBytes > 0 && compressedBytes <= targetBytes;

  bool get isSuccessful =>
      status == CompressionStatus.success ||
      status == CompressionStatus.successWithQualityWarning ||
      status == CompressionStatus.alreadyUnderTarget;

  CompressionResult copyWith({
    String? savedPath,
    int? verifiedDiskBytes,
    List<CompressionWarning>? warnings,
  }) {
    return CompressionResult(
      status: status,
      outputBytes: outputBytes,
      originalBytes: originalBytes,
      compressedBytes: compressedBytes,
      targetBytes: targetBytes,
      originalWidth: originalWidth,
      originalHeight: originalHeight,
      outputWidth: outputWidth,
      outputHeight: outputHeight,
      inputFormat: inputFormat,
      outputFormat: outputFormat,
      isLossless: isLossless,
      strategyDescription: strategyDescription,
      qualityParameter: qualityParameter,
      trialsExecuted: trialsExecuted,
      elapsed: elapsed,
      qualityScore: qualityScore,
      metadataReport: metadataReport,
      warnings: warnings ?? this.warnings,
      errorMessage: errorMessage,
      savedPath: savedPath ?? this.savedPath,
      verifiedDiskBytes: verifiedDiskBytes ?? this.verifiedDiskBytes,
    );
  }
}
