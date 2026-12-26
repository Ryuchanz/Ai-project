import 'dart:typed_data';

import 'package:image/image.dart' as img;

import '../../domain/entities/image_format.dart';
import '../codec/native_codec_bridge.dart';
import 'image_analyzer.dart';
import 'image_format_converter.dart';

/// Encodes trials cleanly from original decoded source pixels (never re-encodes
/// an already compressed trial and never modifies dimensions or aspect ratio).
class ImageProcessingEngine {
  final NativeCodecBridge nativeCodec;

  const ImageProcessingEngine({required this.nativeCodec});

  /// Encodes JPEG cleanly from original source pixels.
  /// Always strips EXIF when [stripMetadata] is true (default).
  Future<Uint8List> encodeJpeg({
    required img.Image rgbSource,
    required Uint8List rgbSourceRgba,
    required int quality,
    required bool useChroma444,
    bool preferNativeAndroid = true,
  }) async {
    final q = quality.clamp(1, 100);

    // On Android, native libjpeg-turbo is ~10x faster for YUV420 trials
    if (preferNativeAndroid && !useChroma444) {
      final nativeBytes = await nativeCodec.encodeJpegRgbaFast(
        rgba: rgbSourceRgba,
        width: rgbSource.width,
        height: rgbSource.height,
        quality: q,
      );
      if (nativeBytes != null && nativeBytes.isNotEmpty) {
        return nativeBytes;
      }
    }

    // Pure Dart encoder supports explicit 4:4:4 vs 4:2:0 chroma subsampling
    // and writes clean JFIF without EXIF metadata.
    final encoded = img.encodeJpg(
      rgbSource,
      quality: q,
      chroma: useChroma444 ? img.JpegChroma.yuv444 : img.JpegChroma.yuv420,
    );
    return Uint8List.fromList(encoded);
  }

  /// Encodes true lossless PNG (preserves Alpha channel if present, strips EXIF/tEXt chunks).
  Uint8List encodePngLossless(img.Image source, {int level = 9}) {
    // Copy into clean Image without EXIF metadata
    final clean = img.Image.from(source, noAnimation: true);
    clean.exif.clear();
    return Uint8List.fromList(img.encodePng(clean, level: level.clamp(0, 9)));
  }

  /// Encodes palette-quantized PNG (lossy color reduction) preserving transparency.
  /// Always quantizes directly from original decoded source pixels.
  Uint8List encodePngQuantized(
    img.Image originalSource, {
    required int numberOfColors,
    int level = 9,
  }) {
    final copy = img.Image.from(originalSource, noAnimation: true);
    copy.exif.clear();
    final quantized = img.quantize(
      copy,
      numberOfColors: numberOfColors.clamp(8, 256),
      method: img.QuantizeMethod.octree,
      dither: img.DitherKernel.floydSteinberg,
    );
    return Uint8List.fromList(
      img.encodePng(quantized, level: level.clamp(0, 9)),
    );
  }

  /// Encodes WebP (lossy quality 1..100 or true lossless) via native libwebp / Android Bitmap.
  /// Preserves Alpha channel natively.
  Future<Uint8List> encodeWebp({
    required Uint8List rgba,
    required int width,
    required int height,
    required int quality,
    required bool lossless,
  }) async {
    final nativeBytes = await nativeCodec.encodeWebpRgba(
      rgba: rgba,
      width: width,
      height: height,
      quality: quality.clamp(1, 100),
      lossless: lossless,
    );
    if (nativeBytes != null && nativeBytes.isNotEmpty) {
      return nativeBytes;
    }
    throw const NativeCodecException(
      code: 'webp_encoder_unavailable',
      messageTh:
          'ไม่พบตัวเข้ารหัส WebP Native (ตรวจสอบว่า native_codec.dll อยู่ข้างไฟล์โปรแกรม)',
      messageEn:
          'Native WebP encoder is unavailable in this environment (ensure native_codec.dll is bundled on Windows).',
    );
  }

  /// Decodes encoded trial bytes back to RGBA8 for exact PSNR / SSIM verification.
  Future<Uint8List?> decodeBackToRgba(
    Uint8List encodedBytes,
    ImageFormat format,
  ) async {
    if (format == ImageFormat.webp) {
      try {
        final nativeDecoded = await nativeCodec.decodeWebpRgba(encodedBytes);
        if (nativeDecoded != null) return nativeDecoded.rgba;
      } catch (_) {}
    }

    final decoded = img.decodeImage(encodedBytes);
    if (decoded == null) return null;
    return ImageFormatConverter.toRgbaBytes(decoded);
  }

  /// Helper to prepare an opaque RGB source (flattening alpha onto white) when
  /// target format does not support transparency (JPEG).
  ({img.Image rgbImage, Uint8List referenceRgba}) prepareOpaqueReference(
    DecodedSourceImage source,
  ) {
    if (!source.hasAlpha) {
      final rgb = source.originalImage.numChannels == 3
          ? source.originalImage
          : source.originalImage.convert(numChannels: 3);
      return (rgbImage: rgb, referenceRgba: source.originalRgba);
    }

    final flattened = ImageFormatConverter.flattenAlphaToRgb(
      source.originalImage,
      bgR: 255,
      bgG: 255,
      bgB: 255,
    );
    final refRgba = ImageFormatConverter.toRgbaBytes(flattened);
    return (rgbImage: flattened, referenceRgba: refRgba);
  }
}
