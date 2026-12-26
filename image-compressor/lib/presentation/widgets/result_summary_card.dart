import 'dart:io';

import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/utils/format_utils.dart';
import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';

class ResultSummaryCard extends StatelessWidget {
  final ImageQueueItem item;
  final AppStrings strings;
  final VoidCallback onCompare;
  final Future<void> Function() onSave;
  final Future<void> Function() onSaveAsCustomName;
  final Future<void> Function(String savedPath) onOpenFolder;

  const ResultSummaryCard({
    super.key,
    required this.item,
    required this.strings,
    required this.onCompare,
    required this.onSave,
    required this.onSaveAsCustomName,
    required this.onOpenFolder,
  });

  @override
  Widget build(BuildContext context) {
    final s = strings;
    final res = item.result;
    final theme = Theme.of(context);

    if (res == null) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              if (item.thumbnailBytes != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.memory(
                    item.thumbnailBytes!,
                    width: 64,
                    height: 64,
                    fit: BoxFit.cover,
                  ),
                ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.fileName,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${item.inputFormat.label} • ${item.width}×${item.height} • ${FormatUtils.formatBytes(item.originalBytes)}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    if (item.hasExif || item.hasAlpha) ...[
                      const SizedBox(height: 4),
                      Text(
                        [
                          if (item.hasAlpha) s.hasAlphaBadge,
                          if (item.hasExif)
                            '${s.hasExifBadge} (${item.exifTagCount} tags${item.hasGps ? ' + GPS' : ''})',
                        ].join(' • '),
                        style: theme.textTheme.labelSmall?.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    final isTargetMet = res.meetsTarget;
    final statusBadgeColor = res.status == CompressionStatus.failed
        ? theme.colorScheme.error
        : (res.isSuccessful && res.status != CompressionStatus.successWithQualityWarning)
            ? Colors.green
            : Colors.orange;

    String statusTitle;
    switch (res.status) {
      case CompressionStatus.success:
        statusTitle = s.statusSuccess;
      case CompressionStatus.alreadyUnderTarget:
        statusTitle = s.statusAlreadyUnder;
      case CompressionStatus.successWithQualityWarning:
        statusTitle = s.statusSuccessWarn;
      case CompressionStatus.bestQualityExceededTarget:
        statusTitle = s.statusBestQualityExceeded;
      case CompressionStatus.targetNotAchievable:
        statusTitle = s.statusNotAchievable;
      case CompressionStatus.failed:
        statusTitle = s.statusFailed;
      case CompressionStatus.cancelled:
        statusTitle = s.statusCancelled;
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Title + Status Pill
            Row(
              children: [
                Expanded(
                  child: Text(
                    item.fileName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: statusBadgeColor.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: statusBadgeColor.withValues(alpha: 0.5),
                    ),
                  ),
                  child: Text(
                    statusTitle,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: statusBadgeColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            if (res.errorMessage != null) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: theme.colorScheme.errorContainer,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  res.errorMessage!,
                  style: TextStyle(color: theme.colorScheme.onErrorContainer),
                ),
              ),
              const SizedBox(height: 10),
            ],

            // Metrics Grid
            if (res.compressedBytes > 0) ...[
              Wrap(
                spacing: 12,
                runSpacing: 10,
                children: [
                  _MetricBox(
                    label: s.originalSize,
                    value: FormatUtils.formatBytes(res.originalBytes),
                  ),
                  _MetricBox(
                    label: s.newSize,
                    value: FormatUtils.formatBytes(res.compressedBytes),
                    accent: isTargetMet ? Colors.green : Colors.orange,
                  ),
                  _MetricBox(
                    label: s.reduction,
                    value: FormatUtils.formatReduction(res.reductionPercent),
                    accent: res.reductionPercent >= 0 ? Colors.green : Colors.orange,
                  ),
                  _MetricBox(
                    label: s.elapsedTime,
                    value: FormatUtils.formatDuration(res.elapsed),
                  ),
                  _MetricBox(
                    label: s.resolution,
                    value: '${res.outputWidth}×${res.outputHeight}',
                  ),
                  _MetricBox(
                    label: s.formatLabel,
                    value:
                        '${res.outputFormat.label} (${res.isLossless ? 'Lossless' : 'Lossy'})',
                  ),
                  _MetricBox(
                    label: s.trialsCount,
                    value: '${res.trialsExecuted}',
                  ),
                  if (res.qualityScore != null)
                    _MetricBox(
                      label: s.qualityMetric,
                      value:
                          'PSNR ${FormatUtils.formatPsnr(res.qualityScore!.psnrDb)} | SSIM ${FormatUtils.formatSsim(res.qualityScore!.ssim)}',
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                '${res.strategyDescription} • ${res.isLossless ? s.losslessTag : s.lossyTag}',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],

            // Warnings
            if (res.warnings.isNotEmpty) ...[
              const SizedBox(height: 12),
              ...res.warnings.map(
                (w) => Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Colors.amber.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                        color: Colors.amber.withValues(alpha: 0.45),
                      ),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(
                          Icons.info_outline_rounded,
                          size: 18,
                          color: Colors.amber,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            w.localized(s.isThai),
                            style: theme.textTheme.bodySmall,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],

            // Saved Verification Banner
            if (res.savedPath != null) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.green.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.green.withValues(alpha: 0.4)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.verified_rounded,
                        size: 18, color: Colors.green),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '${s.savedAt}: ${res.savedPath}\n${s.verifiedDisk}: ${FormatUtils.formatBytes(res.verifiedDiskBytes ?? res.compressedBytes)}',
                        style: theme.textTheme.bodySmall,
                      ),
                    ),
                    if (Platform.isWindows)
                      IconButton(
                        tooltip: 'Open Folder',
                        icon: const Icon(Icons.folder_open_rounded, size: 18),
                        onPressed: () => onOpenFolder(res.savedPath!),
                      ),
                  ],
                ),
              ),
            ],

            // Action buttons
            if (res.outputBytes != null) ...[
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  FilledButton.icon(
                    onPressed: onCompare,
                    icon: const Icon(Icons.compare_rounded, size: 18),
                    label: Text(s.compare),
                  ),
                  OutlinedButton.icon(
                    onPressed: onSave,
                    icon: const Icon(Icons.save_alt_rounded, size: 18),
                    label: Text(s.saveFile),
                  ),
                  OutlinedButton.icon(
                    onPressed: onSaveAsCustomName,
                    icon: const Icon(Icons.drive_file_rename_outline, size: 18),
                    label: Text(s.isThai ? 'ตั้งชื่อแล้วบันทึก' : 'Save As...'),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _MetricBox extends StatelessWidget {
  final String label;
  final String value;
  final Color? accent;

  const _MetricBox({
    required this.label,
    required this.value,
    this.accent,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: theme.textTheme.labelSmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: theme.textTheme.bodySmall?.copyWith(
              fontWeight: FontWeight.w700,
              color: accent,
            ),
          ),
        ],
      ),
    );
  }
}
