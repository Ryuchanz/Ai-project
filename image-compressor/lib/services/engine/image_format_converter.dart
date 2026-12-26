import 'dart:typed_data';

import 'package:image/image.dart' as img;

import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';

class ImageFormatConverter {
  ImageFormatConverter._();

  /// Checks whether the target output format will cause data loss (e.g. Alpha removal)
  /// and returns human-readable warnings.
  static List<CompressionWarning> checkConversionWarnings({
    required ImageFormat inputFormat,
    required ImageFormat outputFormat,
    required bool sourceHasAlpha,
    required bool sourceHasExif,
    required bool stripMetadata,
  }) {
    final warnings = <CompressionWarning>[];

    if (sourceHasAlpha && !outputFormat.supportsTransparency) {
      warnings.add(
        CompressionWarning(
          code: 'alpha_removed',
          messageTh:
              'รูปแบบ ${outputFormat.label} ไม่รองรับพื้นหลังโปร่งใส พื้นหลังใสถูกแทนที่ด้วยสีขาว',
          messageEn:
              '${outputFormat.label} does not support transparency; transparent background was flattened to white.',
        ),
      );
    }

    if (inputFormat == ImageFormat.heic) {
      warnings.add(
        CompressionWarning(
          code: 'heic_converted',
          messageTh:
              'แปลงไฟล์ต้นฉบับ HEIC เป็น ${outputFormat.label} เพื่อความเข้ากันได้สูงสุด',
          messageEn:
              'Source HEIC was converted to ${outputFormat.label} for universal compatibility.',
        ),
      );
    }

    if (sourceHasExif && stripMetadata) {
      warnings.add(
        const CompressionWarning(
          code: 'metadata_stripped',
          messageTh: 'ลบข้อมูล EXIF/GPS ส่วนเกินออกเรียบร้อยเพื่อลดขนาดไฟล์และรักษาความเป็นส่วนตัว',
          messageEn: 'EXIF/GPS metadata was stripped to reduce file size and protect privacy.',
        ),
      );
    }

    return warnings;
  }

  /// Composites RGBA pixels onto a solid matte color (default white) for formats
  /// that do not support an Alpha channel (such as JPEG).
  static img.Image flattenAlphaToRgb(
    img.Image source, {
    int bgR = 255,
    int bgG = 255,
    int bgB = 255,
  }) {
    final out = img.Image(
      width: source.width,
      height: source.height,
      numChannels: 3,
    );
    for (int y = 0; y < source.height; y++) {
      for (int x = 0; x < source.width; x++) {
        final px = source.getPixel(x, y);
        final a = px.aNormalized;
        final r = (px.r * a + bgR * (1.0 - a)).round().clamp(0, 255);
        final g = (px.g * a + bgG * (1.0 - a)).round().clamp(0, 255);
        final b = (px.b * a + bgB * (1.0 - a)).round().clamp(0, 255);
        out.setPixelRgb(x, y, r, g, b);
      }
    }
    return out;
  }

  /// Extracts a tightly-packed RGBA8 byte buffer from an `img.Image`.
  static Uint8List toRgbaBytes(img.Image image) {
    final rgbaImg = image.numChannels == 4 &&
            image.format == img.Format.uint8
        ? image
        : image.convert(format: img.Format.uint8, numChannels: 4);
    final raw = rgbaImg.getBytes(order: img.ChannelOrder.rgba);
    return Uint8List.fromList(raw);
  }

  /// Builds an `img.Image` from tightly-packed RGBA8 bytes.
  static img.Image fromRgbaBytes(Uint8List rgba, int width, int height) {
    return img.Image.fromBytes(
      width: width,
      height: height,
      bytes: rgba.buffer,
      bytesOffset: rgba.offsetInBytes,
      numChannels: 4,
      order: img.ChannelOrder.rgba,
    );
  }

  /// Checks if any pixel actually uses partial or full transparency (alpha < 255).
  static bool detectRealAlpha(Uint8List rgba) {
    for (int i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 255) return true;
    }
    return false;
  }
}
