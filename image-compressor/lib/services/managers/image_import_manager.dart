import 'dart:io';
import 'dart:isolate';

import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;

import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';
import '../codec/native_codec_bridge.dart';
import '../engine/image_analyzer.dart';
import '../platform/platform_bridge.dart';

class ImportBatchOutcome {
  final List<ImageQueueItem> imported;
  final List<String> errors;

  const ImportBatchOutcome({
    required this.imported,
    required this.errors,
  });
}

class ImageImportManager {
  Future<List<String>> pickImagePaths() async {
    return PlatformBridge.instance.pickImages();
  }

  bool isSupportedExtension(String path) {
    return ImageFormatX.fromExtension(p.extension(path)) != null;
  }

  /// Expands dropped directories into supported image file paths.
  Future<List<String>> _expandPaths(List<String> rawPaths) async {
    final result = <String>[];
    for (final raw in rawPaths) {
      final type = await FileSystemEntity.type(raw);
      if (type == FileSystemEntityType.directory) {
        await for (final entity in Directory(raw).list(recursive: false)) {
          if (entity is File && isSupportedExtension(entity.path)) {
            result.add(entity.path);
          }
        }
      } else {
        result.add(raw);
      }
    }
    return result;
  }

  /// Imports and analyzes a list of file paths (from FilePicker or Drag & Drop)
  /// without blocking the UI thread.
  Future<ImportBatchOutcome> importPaths(
    List<String> rawPaths, {
    Set<String> existingPaths = const {},
  }) async {
    final expanded = await _expandPaths(rawPaths);
    final imported = <ImageQueueItem>[];
    final errors = <String>[];
    final seen = Set<String>.from(
      existingPaths.map((e) => p.normalize(e).toLowerCase()),
    );
    final rootToken = ServicesBinding.rootIsolateToken;

    for (final rawPath in expanded) {
      final normalizedKey = p.normalize(rawPath).toLowerCase();
      if (seen.contains(normalizedKey)) continue;

      final file = File(rawPath);
      if (!await file.exists()) {
        errors.add('${p.basename(rawPath)}: File not found');
        continue;
      }

      if (!isSupportedExtension(rawPath)) {
        errors.add('${p.basename(rawPath)}: Unsupported format');
        continue;
      }

      try {
        final info = await Isolate.run(() async {
          final bridge = NativeCodecBridge(rootIsolateToken: rootToken);
          return ImageAnalyzer.analyzeForImport(
            filePath: rawPath,
            nativeCodec: bridge,
          );
        });

        seen.add(normalizedKey);
        imported.add(
          ImageQueueItem(
            id: '${DateTime.now().microsecondsSinceEpoch}_${imported.length}',
            filePath: rawPath,
            fileName: p.basename(rawPath),
            originalBytes: info.fileSizeBytes,
            inputFormat: info.format,
            width: info.width,
            height: info.height,
            hasAlpha: info.hasAlpha,
            hasExif: info.exif.hasExif,
            exifTagCount: info.exif.tagCount,
            hasGps: info.exif.hasGps,
            thumbnailBytes: info.thumbnailBytes,
          ),
        );
      } catch (e) {
        errors.add('${p.basename(rawPath)}: $e');
      }
    }

    return ImportBatchOutcome(imported: imported, errors: errors);
  }
}
