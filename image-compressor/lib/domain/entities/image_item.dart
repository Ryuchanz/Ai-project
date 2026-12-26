import 'dart:typed_data';

import 'compression_result.dart';
import 'image_format.dart';

enum QueueItemState {
  pending,
  analyzing,
  compressing,
  done,
  warning,
  failed,
  cancelled,
}

class ImageQueueItem {
  final String id;
  final String filePath;
  final String fileName;
  final int originalBytes;
  final ImageFormat inputFormat;
  final int width;
  final int height;
  final bool hasAlpha;
  final bool hasExif;
  final int exifTagCount;
  final bool hasGps;
  final Uint8List? thumbnailBytes;
  final QueueItemState state;
  final double progress;
  final String? statusDetail;
  final CompressionResult? result;

  const ImageQueueItem({
    required this.id,
    required this.filePath,
    required this.fileName,
    required this.originalBytes,
    required this.inputFormat,
    required this.width,
    required this.height,
    required this.hasAlpha,
    required this.hasExif,
    required this.exifTagCount,
    required this.hasGps,
    this.thumbnailBytes,
    this.state = QueueItemState.pending,
    this.progress = 0.0,
    this.statusDetail,
    this.result,
  });

  ImageQueueItem copyWith({
    QueueItemState? state,
    double? progress,
    String? statusDetail,
    CompressionResult? result,
    bool clearResult = false,
  }) {
    return ImageQueueItem(
      id: id,
      filePath: filePath,
      fileName: fileName,
      originalBytes: originalBytes,
      inputFormat: inputFormat,
      width: width,
      height: height,
      hasAlpha: hasAlpha,
      hasExif: hasExif,
      exifTagCount: exifTagCount,
      hasGps: hasGps,
      thumbnailBytes: thumbnailBytes,
      state: state ?? this.state,
      progress: progress ?? this.progress,
      statusDetail: statusDetail ?? this.statusDetail,
      result: clearResult ? null : (result ?? this.result),
    );
  }
}
