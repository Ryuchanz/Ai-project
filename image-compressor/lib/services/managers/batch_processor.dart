import 'dart:async';
import 'dart:isolate';

import 'package:flutter/services.dart';

import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';
import '../codec/native_codec_bridge.dart';
import '../engine/compression_optimizer.dart';
import '../engine/image_analyzer.dart';
import '../engine/image_processing_engine.dart';

class _WorkerPayload {
  final SendPort replyPort;
  final String filePath;
  final OptimizationRequest request;
  final RootIsolateToken? rootToken;

  const _WorkerPayload({
    required this.replyPort,
    required this.filePath,
    required this.request,
    required this.rootToken,
  });
}

class _ProgressEvent {
  final double progress;
  final String detail;
  const _ProgressEvent(this.progress, this.detail);
}

class _DoneEvent {
  final CompressionResult result;
  const _DoneEvent(this.result);
}

class _ErrorEvent {
  final String message;
  const _ErrorEvent(this.message);
}

Future<void> _compressionWorkerEntry(_WorkerPayload payload) async {
  try {
    final bridge = NativeCodecBridge(rootIsolateToken: payload.rootToken);
    payload.replyPort.send(const _ProgressEvent(0.05, 'Decoding original image...'));
    final decoded = await ImageAnalyzer.decodeFile(
      filePath: payload.filePath,
      nativeCodec: bridge,
    );
    final engine = ImageProcessingEngine(nativeCodec: bridge);
    final optimizer = CompressionOptimizer(engine: engine);

    final result = await optimizer.optimize(
      source: decoded,
      request: payload.request,
      onProgress: (progress, detail) {
        payload.replyPort.send(_ProgressEvent(progress, detail));
      },
    );
    payload.replyPort.send(_DoneEvent(result));
  } catch (e) {
    payload.replyPort.send(_ErrorEvent(e.toString()));
  }
}

/// Manages single & batch image compression in background Dart Isolates with
/// live progress reporting and instant Cancel support.
class BatchProcessor {
  bool _cancelled = false;
  Isolate? _activeIsolate;
  ReceivePort? _activePort;

  bool get isCancelled => _cancelled;

  void cancel() {
    _cancelled = true;
    _activeIsolate?.kill(priority: Isolate.immediate);
    _activeIsolate = null;
    _activePort?.close();
    _activePort = null;
  }

  Future<CompressionResult> compressSingleItem({
    required ImageQueueItem item,
    required OptimizationRequest request,
    required void Function(double progress, String detail) onProgress,
  }) async {
    if (_cancelled) {
      return _buildCancelled(item, request);
    }

    final completer = Completer<CompressionResult>();
    final receivePort = ReceivePort();
    _activePort = receivePort;

    final rootToken = ServicesBinding.rootIsolateToken;

    final sub = receivePort.listen((message) {
      if (message is _ProgressEvent) {
        onProgress(message.progress, message.detail);
      } else if (message is _DoneEvent) {
        if (!completer.isCompleted) completer.complete(message.result);
      } else if (message is _ErrorEvent) {
        if (!completer.isCompleted) {
          completer.complete(_buildError(item, request, message.message));
        }
      }
    }, onDone: () {
      if (!completer.isCompleted) {
        completer.complete(_buildCancelled(item, request));
      }
    });

    try {
      _activeIsolate = await Isolate.spawn(
        _compressionWorkerEntry,
        _WorkerPayload(
          replyPort: receivePort.sendPort,
          filePath: item.filePath,
          request: request,
          rootToken: rootToken,
        ),
        debugName: 'ImageCompressorWorker',
      );
      final result = await completer.future;
      return result;
    } catch (e) {
      return _buildError(item, request, e.toString());
    } finally {
      await sub.cancel();
      receivePort.close();
      _activePort = null;
      _activeIsolate?.kill(priority: Isolate.immediate);
      _activeIsolate = null;
    }
  }

  void reset() {
    _cancelled = false;
  }

  CompressionResult _buildCancelled(
    ImageQueueItem item,
    OptimizationRequest request,
  ) {
    return CompressionResult(
      status: CompressionStatus.cancelled,
      outputBytes: null,
      originalBytes: item.originalBytes,
      compressedBytes: 0,
      targetBytes: request.targetBytes,
      originalWidth: item.width,
      originalHeight: item.height,
      outputWidth: item.width,
      outputHeight: item.height,
      inputFormat: item.inputFormat,
      outputFormat: request.outputFormatSelection.resolveFor(item.inputFormat),
      isLossless: false,
      strategyDescription: 'Cancelled',
      qualityParameter: null,
      trialsExecuted: 0,
      elapsed: Duration.zero,
    );
  }

  CompressionResult _buildError(
    ImageQueueItem item,
    OptimizationRequest request,
    String message,
  ) {
    return CompressionResult(
      status: CompressionStatus.failed,
      outputBytes: null,
      originalBytes: item.originalBytes,
      compressedBytes: 0,
      targetBytes: request.targetBytes,
      originalWidth: item.width,
      originalHeight: item.height,
      outputWidth: item.width,
      outputHeight: item.height,
      inputFormat: item.inputFormat,
      outputFormat: request.outputFormatSelection.resolveFor(item.inputFormat),
      isLossless: false,
      strategyDescription: 'Error',
      qualityParameter: null,
      trialsExecuted: 0,
      elapsed: Duration.zero,
      errorMessage: message,
    );
  }
}
