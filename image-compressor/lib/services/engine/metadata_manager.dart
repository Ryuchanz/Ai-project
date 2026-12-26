import 'dart:typed_data';

import 'package:exif/exif.dart';

import '../../domain/entities/compression_result.dart';

class ExifInspection {
  final bool hasExif;
  final int tagCount;
  final bool hasGps;
  final List<String> categories;

  const ExifInspection({
    required this.hasExif,
    required this.tagCount,
    required this.hasGps,
    required this.categories,
  });

  static const empty = ExifInspection(
    hasExif: false,
    tagCount: 0,
    hasGps: false,
    categories: [],
  );
}

class MetadataManager {
  MetadataManager._();

  static Future<ExifInspection> inspect(Uint8List bytes) async {
    try {
      final tags = await readExifFromBytes(bytes);
      if (tags.isEmpty) return ExifInspection.empty;

      bool hasGps = false;
      final cats = <String>{};
      for (final key in tags.keys) {
        final upper = key.toUpperCase();
        if (upper.startsWith('GPS')) {
          hasGps = true;
          cats.add('GPS');
        } else if (upper.contains('MAKE') ||
            upper.contains('MODEL') ||
            upper.contains('LENS')) {
          cats.add('Camera');
        } else if (upper.contains('DATETIME')) {
          cats.add('Timestamp');
        } else if (upper.contains('EXIF')) {
          cats.add('EXIF');
        }
      }
      if (cats.isEmpty) cats.add('Metadata');

      return ExifInspection(
        hasExif: true,
        tagCount: tags.length,
        hasGps: hasGps,
        categories: cats.toList(),
      );
    } catch (_) {
      return ExifInspection.empty;
    }
  }

  static ImageMetadataReport buildPostEncodeReport({
    required ExifInspection sourceInspection,
    required bool stripped,
  }) {
    return ImageMetadataReport(
      hasExif: sourceInspection.hasExif,
      exifTagCount: sourceInspection.tagCount,
      hasGps: sourceInspection.hasGps,
      wasStripped: stripped && sourceInspection.hasExif,
      strippedCategories: stripped ? sourceInspection.categories : const [],
    );
  }
}
