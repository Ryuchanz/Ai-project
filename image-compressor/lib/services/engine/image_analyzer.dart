import 'dart:io';
import 'dart:typed_data';

import 'package:image/image.dart' as img;
import 'package:path/path.dart' as p;

import '../../domain/entities/image_format.dart';
import '../codec/native_codec_bridge.dart';
import 'image_format_converter.dart';
import 'metadata_manager.dart';

class AnalyzedImageInfo {
  final ImageFormat format;
  final int fileSizeBytes;
  final int width;
  final int height;
  final bool hasAlpha;
  final ExifInspection exif;
  final Uint8List? thumbnailBytes;

  const AnalyzedImageInfo({
    required this.format,
    required this.fileSizeBytes,
    required this.width,
    required this.height,
    required this.hasAlpha,
    required this.exif,
    this.thumbnailBytes,
  });
}

class DecodedSourceImage {
  final ImageFormat inputFormat;
  final int originalFileBytes;
  final img.Image originalImage;
  final Uint8List originalRgba;
  final int width;
  final int height;
  final bool hasAlpha;
  final ExifInspection exif;

  const DecodedSourceImage({
    required this.inputFormat,
    required this.originalFileBytes,
    required this.originalImage,
    required this.originalRgba,
    required this.width,
    required this.height,
    required this.hasAlpha,
    required this.exif,
  });
}

class ImageAnalyzer {
  ImageAnalyzer._();

  /// Detects actual image format from file magic bytes, falling back to extension.
  static ImageFormat? detectFormat(Uint8List bytes, {String? filePath}) {
    if (bytes.length >= 3 &&
        bytes[0] == 0xFF &&
        bytes[1] == 0xD8 &&
        bytes[2] == 0xFF) {
      return ImageFormat.jpg;
    }
    if (bytes.length >= 8 &&
        bytes[0] == 0x89 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x4E &&
        bytes[3] == 0x47 &&
        bytes[4] == 0x0D &&
        bytes[5] == 0x0A &&
        bytes[6] == 0x1A &&
        bytes[7] == 0x0A) {
      return ImageFormat.png;
    }
    if (bytes.length >= 12 &&
        bytes[0] == 0x52 &&
        bytes[1] == 0x49 &&
        bytes[2] == 0x46 &&
        bytes[3] == 0x46 &&
        bytes[8] == 0x57 &&
        bytes[9] == 0x45 &&
        bytes[10] == 0x42 &&
        bytes[11] == 0x50) {
      return ImageFormat.webp;
    }
    if (bytes.length >= 12 &&
        bytes[4] == 0x66 &&
        bytes[5] == 0x74 &&
        bytes[6] == 0x79 &&
        bytes[7] == 0x70) {
      final brand = String.fromCharCodes(bytes.sublist(8, 12)).toLowerCase();
      if (brand == 'heic' ||
          brand == 'heix' ||
          brand == 'hevc' ||
          brand == 'hevx' ||
          brand == 'mif1' ||
          brand == 'msf1' ||
          brand == 'heis' ||
          brand == 'heim') {
        return ImageFormat.heic;
      }
    }

    if (filePath != null) {
      return ImageFormatX.fromExtension(p.extension(filePath));
    }
    return null;
  }

  /// Decodes any supported source image (JPG, PNG, WEBP, HEIC) into RGBA8 once.
  static Future<DecodedSourceImage> decodeFile({
    required String filePath,
    required NativeCodecBridge nativeCodec,
  }) async {
    final file = File(filePath);
    if (!await file.exists()) {
      throw FileSystemException('Source image file not found', filePath);
    }
    final rawBytes = await file.readAsBytes();
    return decodeBytes(
      rawBytes: rawBytes,
      filePath: filePath,
      nativeCodec: nativeCodec,
    );
  }

  static Future<DecodedSourceImage> decodeBytes({
    required Uint8List rawBytes,
    String? filePath,
    required NativeCodecBridge nativeCodec,
  }) async {
    final format = detectFormat(rawBytes, filePath: filePath);
    if (format == null) {
      throw const FormatException(
        'Unsupported image format. Supported formats: JPG, PNG, WEBP, HEIC.',
      );
    }

    final exif = await MetadataManager.inspect(rawBytes);

    if (format == ImageFormat.heic) {
      final decoded = await nativeCodec.decodeHeicFile(filePath ?? '', rawBytes);
      final image = ImageFormatConverter.fromRgbaBytes(
        decoded.rgba,
        decoded.width,
        decoded.height,
      );
      final hasAlpha = ImageFormatConverter.detectRealAlpha(decoded.rgba);
      return DecodedSourceImage(
        inputFormat: format,
        originalFileBytes: rawBytes.length,
        originalImage: image,
        originalRgba: decoded.rgba,
        width: decoded.width,
        height: decoded.height,
        hasAlpha: hasAlpha,
        exif: exif,
      );
    }

    img.Image? decodedImg;
    if (format == ImageFormat.webp) {
      // Try native fast WebP decoder first if available, else pure Dart package:image
      try {
        final nativeWebp = await nativeCodec.decodeWebpRgba(rawBytes);
        if (nativeWebp != null) {
          decodedImg = ImageFormatConverter.fromRgbaBytes(
            nativeWebp.rgba,
            nativeWebp.width,
            nativeWebp.height,
          );
        }
      } catch (_) {
        decodedImg = null;
      }
    }

    decodedImg ??= img.decodeImage(rawBytes);
    if (decodedImg == null) {
      throw FormatException('Failed to decode ${format.label} image.');
    }

    // Bake EXIF orientation into pixel order so stripping EXIF never rotates image
    final oriented = img.bakeOrientation(decodedImg);
    final rgba = ImageFormatConverter.toRgbaBytes(oriented);
    final hasAlpha = ImageFormatConverter.detectRealAlpha(rgba);

    return DecodedSourceImage(
      inputFormat: format,
      originalFileBytes: rawBytes.length,
      originalImage: oriented,
      originalRgba: rgba,
      width: oriented.width,
      height: oriented.height,
      hasAlpha: hasAlpha,
      exif: exif,
    );
  }

  /// Fast metadata & thumbnail analysis when importing images into queue.
  static Future<AnalyzedImageInfo> analyzeForImport({
    required String filePath,
    required NativeCodecBridge nativeCodec,
    int thumbnailMaxSide = 160,
  }) async {
    final decoded = await decodeFile(
      filePath: filePath,
      nativeCodec: nativeCodec,
    );

    // Create small UI thumbnail ONLY for preview list (never used for compression!)
    final thumbImg = decoded.width >= decoded.height
        ? img.copyResize(
            decoded.originalImage,
            width: decoded.width > thumbnailMaxSide
                ? thumbnailMaxSide
                : decoded.width,
            interpolation: img.Interpolation.linear,
          )
        : img.copyResize(
            decoded.originalImage,
            height: decoded.height > thumbnailMaxSide
                ? thumbnailMaxSide
                : decoded.height,
            interpolation: img.Interpolation.linear,
          );

    final thumbBytes = Uint8List.fromList(
      decoded.hasAlpha
          ? img.encodePng(thumbImg, level: 2)
          : img.encodeJpg(thumbImg, quality: 78),
    );

    return AnalyzedImageInfo(
      format: decoded.inputFormat,
      fileSizeBytes: decoded.originalFileBytes,
      width: decoded.width,
      height: decoded.height,
      hasAlpha: decoded.hasAlpha,
      exif: decoded.exif,
      thumbnailBytes: thumbBytes,
    );
  }
}
