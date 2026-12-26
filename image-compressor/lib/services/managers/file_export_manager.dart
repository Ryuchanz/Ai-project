import 'dart:io';

import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;

import '../../core/utils/format_utils.dart';
import '../../domain/entities/app_settings.dart';
import '../../domain/entities/image_format.dart';
import '../platform/platform_bridge.dart';

class ExportVerificationResult {
  final String savedPath;
  final int verifiedDiskBytes;
  final bool renamedToPreventOverwrite;

  const ExportVerificationResult({
    required this.savedPath,
    required this.verifiedDiskBytes,
    required this.renamedToPreventOverwrite,
  });
}

class FileExportManager {
  static const MethodChannel _androidCodecChannel =
      MethodChannel('com.cook45.imagecompressor/native_codec');

  Future<String?> pickOutputDirectory() async {
    return PlatformBridge.instance.pickDirectory();
  }

  Future<String> resolveDefaultOutputDirectory({
    required String sourceFilePath,
    String? configuredOutputDirectory,
  }) async {
    if (configuredOutputDirectory != null &&
        configuredOutputDirectory.isNotEmpty) {
      if (configuredOutputDirectory.startsWith('content://')) {
        return configuredOutputDirectory;
      }
      final dir = Directory(configuredOutputDirectory);
      if (await dir.exists()) return dir.path;
    }

    return PlatformBridge.instance.getDefaultOutputDirectory(
      sourceFilePath: sourceFilePath,
    );
  }

  String buildBaseFileName({
    required String sourceFilePath,
    required ExportNamingMode namingMode,
    required String customPattern,
    String? explicitCustomName,
  }) {
    final origBase = p.basenameWithoutExtension(sourceFilePath);

    if (explicitCustomName != null && explicitCustomName.trim().isNotEmpty) {
      return FormatUtils.sanitizeFileName(explicitCustomName.trim());
    }

    switch (namingMode) {
      case ExportNamingMode.appendCompressed:
        return FormatUtils.sanitizeFileName('${origBase}_compressed');
      case ExportNamingMode.keepOriginalName:
        return FormatUtils.sanitizeFileName(origBase);
      case ExportNamingMode.customName:
        final pattern = customPattern.trim().isEmpty
            ? '{name}_compressed'
            : customPattern.trim();
        final resolved = pattern.contains('{name}')
            ? pattern.replaceAll('{name}', origBase)
            : '${origBase}_$pattern';
        return FormatUtils.sanitizeFileName(resolved);
    }
  }

  String _mimeForFormat(ImageFormat format) {
    switch (format) {
      case ImageFormat.jpg:
        return 'image/jpeg';
      case ImageFormat.png:
        return 'image/png';
      case ImageFormat.webp:
        return 'image/webp';
      case ImageFormat.heic:
        return 'image/heic';
    }
  }

  /// Writes compressed bytes safely to disk (or Android SAF tree URI):
  /// - Strictly prevents overwriting the source file (and existing output files).
  /// - Verifies actual on-disk byte length after writing.
  Future<ExportVerificationResult> saveCompressedBytes({
    required Uint8List bytes,
    required String sourceFilePath,
    required ImageFormat outputFormat,
    required String outputDirectory,
    required ExportNamingMode namingMode,
    required String customPattern,
    String? explicitCustomName,
  }) async {
    final baseName = buildBaseFileName(
      sourceFilePath: sourceFilePath,
      namingMode: namingMode,
      customPattern: customPattern,
      explicitCustomName: explicitCustomName,
    );
    final ext = '.${outputFormat.extension}';

    // Android Storage Access Framework tree URI export
    if (Platform.isAndroid && outputDirectory.startsWith('content://')) {
      final safResult = await PlatformBridge.instance.saveFileToAndroidTreeUri(
        treeUri: outputDirectory,
        fileName: '$baseName$ext',
        mimeType: _mimeForFormat(outputFormat),
        bytes: bytes,
      );
      if (safResult == null) {
        throw const FileSystemException('Failed to write via Android SAF.');
      }
      final savedUri = safResult['savedPath'] as String? ?? outputDirectory;
      final verifiedBytes = safResult['verifiedDiskBytes'] as int? ?? bytes.length;
      if (verifiedBytes != bytes.length) {
        throw FileSystemException(
          'SAF verification mismatch: expected ${bytes.length}, got $verifiedBytes',
          savedUri,
        );
      }
      return ExportVerificationResult(
        savedPath: savedUri,
        verifiedDiskBytes: verifiedBytes,
        renamedToPreventOverwrite: false,
      );
    }

    final outDir = Directory(outputDirectory);
    if (!await outDir.exists()) {
      await outDir.create(recursive: true);
    }

    final canonicalSource = p.normalize(sourceFilePath).toLowerCase();

    String candidatePath = p.join(outDir.path, '$baseName$ext');
    bool renamed = false;
    int counter = 1;

    while (p.normalize(candidatePath).toLowerCase() == canonicalSource ||
        await File(candidatePath).exists()) {
      renamed = true;
      candidatePath = p.join(outDir.path, '${baseName}_$counter$ext');
      counter++;
    }

    final outFile = File(candidatePath);
    await outFile.writeAsBytes(bytes, flush: true);

    if (!await outFile.exists()) {
      throw FileSystemException(
        'Saved file verification failed: file does not exist after write.',
        candidatePath,
      );
    }
    final actualDiskBytes = await outFile.length();
    if (actualDiskBytes != bytes.length) {
      throw FileSystemException(
        'Saved file verification mismatch: expected ${bytes.length} bytes, disk has $actualDiskBytes bytes.',
        candidatePath,
      );
    }

    if (Platform.isAndroid) {
      try {
        await _androidCodecChannel
            .invokeMethod('scanMediaFile', {'path': candidatePath});
      } catch (_) {}
    }

    return ExportVerificationResult(
      savedPath: candidatePath,
      verifiedDiskBytes: actualDiskBytes,
      renamedToPreventOverwrite: renamed,
    );
  }
}
