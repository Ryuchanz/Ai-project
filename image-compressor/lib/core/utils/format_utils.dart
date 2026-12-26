import 'dart:math' as math;

class FormatUtils {
  FormatUtils._();

  static String formatBytes(int bytes) {
    if (bytes < 0) return '0 B';
    if (bytes < 1024) return '$bytes B';
    final kb = bytes / 1024.0;
    if (kb < 1024.0) {
      return '${kb.toStringAsFixed(kb < 10 ? 2 : 1)} KB';
    }
    final mb = kb / 1024.0;
    return '${mb.toStringAsFixed(2)} MB';
  }

  static String formatDuration(Duration d) {
    if (d.inMilliseconds < 1000) {
      return '${d.inMilliseconds} ms';
    }
    return '${(d.inMilliseconds / 1000.0).toStringAsFixed(2)} s';
  }

  static String formatReduction(double percent) {
    if (percent.isNaN || percent.isInfinite) return '0%';
    final sign = percent >= 0 ? '-' : '+';
    return '$sign${percent.abs().toStringAsFixed(1)}%';
  }

  static String formatPsnr(double psnrDb) {
    if (psnrDb.isInfinite) return '∞ dB';
    if (psnrDb.isNaN) return '-';
    return '${psnrDb.toStringAsFixed(2)} dB';
  }

  static String formatSsim(double ssim) {
    if (ssim.isNaN || ssim.isInfinite) return '-';
    final clamped = math.max(0.0, math.min(1.0, ssim));
    return clamped.toStringAsFixed(4);
  }

  static String sanitizeFileName(String raw) {
    final cleaned = raw.replaceAll(RegExp(r'[<>:"/\\|?*\x00-\x1F]'), '_').trim();
    return cleaned.isEmpty ? 'image' : cleaned;
  }
}
