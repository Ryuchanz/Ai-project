import 'dart:io';
import 'dart:isolate';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image/image.dart' as img;

import '../../core/l10n/app_strings.dart';
import '../../core/utils/format_utils.dart';
import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';
import '../../services/codec/native_codec_bridge.dart';
import '../../services/engine/image_analyzer.dart';
import '../widgets/before_after_slider.dart';

class ComparePage extends StatefulWidget {
  final ImageQueueItem item;
  final CompressionResult result;
  final AppStrings strings;
  final Future<void> Function() onSave;

  const ComparePage({
    super.key,
    required this.item,
    required this.result,
    required this.strings,
    required this.onSave,
  });

  @override
  State<ComparePage> createState() => _ComparePageState();
}

class _ComparePageState extends State<ComparePage> {
  final TransformationController _transformController =
      TransformationController();
  Uint8List? _originalDisplayBytes;
  String? _loadError;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _loadOriginal();
  }

  @override
  void dispose() {
    _transformController.dispose();
    super.dispose();
  }

  Future<void> _loadOriginal() async {
    try {
      if (widget.item.inputFormat != ImageFormat.heic) {
        final bytes = await File(widget.item.filePath).readAsBytes();
        if (mounted) {
          setState(() => _originalDisplayBytes = bytes);
        }
        return;
      }

      // HEIC needs decoding to PNG bytes for Flutter's Image.memory renderer
      final rootToken = ServicesBinding.rootIsolateToken;
      final filePath = widget.item.filePath;
      final pngBytes = await Isolate.run(() async {
        final bridge = NativeCodecBridge(rootIsolateToken: rootToken);
        final decoded = await ImageAnalyzer.decodeFile(
          filePath: filePath,
          nativeCodec: bridge,
        );
        return Uint8List.fromList(img.encodePng(decoded.originalImage, level: 2));
      });
      if (mounted) {
        setState(() => _originalDisplayBytes = pngBytes);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _loadError = e.toString());
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.strings;
    final res = widget.result;
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Text('${s.compareTitle} — ${widget.item.fileName}'),
        actions: [
          IconButton(
            tooltip: s.resetZoom,
            onPressed: () {
              _transformController.value = Matrix4.identity();
            },
            icon: const Icon(Icons.zoom_out_map_rounded),
          ),
          const SizedBox(width: 4),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton.icon(
              onPressed: _saving
                  ? null
                  : () async {
                      setState(() => _saving = true);
                      await widget.onSave();
                      if (mounted) setState(() => _saving = false);
                    },
              icon: _saving
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.save_alt_rounded, size: 18),
              label: Text(s.saveFile),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          // Main Interactive Before/After Viewport
          Expanded(
            child: _loadError != null
                ? Center(child: Text(_loadError!))
                : (_originalDisplayBytes == null || res.outputBytes == null)
                    ? const Center(child: CircularProgressIndicator())
                    : BeforeAfterSlider(
                        beforeBytes: _originalDisplayBytes!,
                        afterBytes: res.outputBytes!,
                        beforeLabel:
                            '${s.beforeLabel} (${FormatUtils.formatBytes(res.originalBytes)})',
                        afterLabel:
                            '${s.afterLabel} (${FormatUtils.formatBytes(res.compressedBytes)})',
                        transformationController: _transformController,
                      ),
          ),

          // Stats Footer Bar
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: theme.colorScheme.surface,
              border: Border(top: BorderSide(color: theme.dividerColor)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.zoomHint,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  children: [
                    _StatChip(
                      label: s.originalSize,
                      value: FormatUtils.formatBytes(res.originalBytes),
                    ),
                    _StatChip(
                      label: s.newSize,
                      value: FormatUtils.formatBytes(res.compressedBytes),
                      highlight: res.meetsTarget
                          ? Colors.green
                          : Colors.orange,
                    ),
                    _StatChip(
                      label: s.reduction,
                      value: FormatUtils.formatReduction(res.reductionPercent),
                      highlight: res.reductionPercent >= 0
                          ? Colors.green
                          : Colors.orange,
                    ),
                    _StatChip(
                      label: s.formatLabel,
                      value:
                          '${res.inputFormat.label} → ${res.outputFormat.label} (${res.isLossless ? 'Lossless' : 'Lossy'})',
                    ),
                    _StatChip(
                      label: s.resolution,
                      value:
                          '${res.originalWidth}×${res.originalHeight} → ${res.outputWidth}×${res.outputHeight}',
                    ),
                    if (res.qualityScore != null) ...[
                      _StatChip(
                        label: 'PSNR',
                        value: FormatUtils.formatPsnr(res.qualityScore!.psnrDb),
                      ),
                      _StatChip(
                        label: 'SSIM',
                        value:
                            '${FormatUtils.formatSsim(res.qualityScore!.ssim)} (${res.qualityScore!.fidelityPercent.toStringAsFixed(1)}%)',
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _StatChip extends StatelessWidget {
  final String label;
  final String value;
  final Color? highlight;

  const _StatChip({
    required this.label,
    required this.value,
    this.highlight,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label,
          style: theme.textTheme.labelSmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        Text(
          value,
          style: theme.textTheme.bodyMedium?.copyWith(
            fontWeight: FontWeight.w700,
            color: highlight,
          ),
        ),
      ],
    );
  }
}
