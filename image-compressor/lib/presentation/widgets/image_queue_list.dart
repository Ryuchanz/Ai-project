import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/utils/format_utils.dart';
import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';
import '../controllers/compressor_controller.dart';

class ImageQueueList extends StatelessWidget {
  final CompressorController controller;
  final AppStrings strings;
  final void Function(ImageQueueItem item) onOpenCompare;
  final Future<void> Function(ImageQueueItem item) onSaveSingle;

  const ImageQueueList({
    super.key,
    required this.controller,
    required this.strings,
    required this.onOpenCompare,
    required this.onSaveSingle,
  });

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final s = strings;
    final theme = Theme.of(context);

    return Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header + Import & Clear Buttons
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 12, 10),
            child: Row(
              children: [
                Icon(Icons.photo_library_outlined,
                    color: theme.colorScheme.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '${s.queueTitle} (${c.items.length})',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                if (c.items.isNotEmpty && !c.isProcessing)
                  TextButton.icon(
                    onPressed: c.clearQueue,
                    icon: const Icon(Icons.delete_sweep_outlined, size: 18),
                    label: Text(s.clearAll),
                  ),
                const SizedBox(width: 4),
                FilledButton.tonalIcon(
                  onPressed: (c.isProcessing || c.isImporting)
                      ? null
                      : c.pickAndImportImages,
                  icon: c.isImporting
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.add_photo_alternate_outlined, size: 18),
                  label: Text(s.importImages),
                ),
              ],
            ),
          ),
          const Divider(height: 1),

          // Drop / Empty State OR List
          Expanded(
            child: c.items.isEmpty
                ? InkWell(
                    onTap: c.isImporting ? null : c.pickAndImportImages,
                    child: Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                color: theme.colorScheme.primary
                                    .withValues(alpha: 0.10),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                Icons.cloud_upload_outlined,
                                size: 42,
                                color: theme.colorScheme.primary,
                              ),
                            ),
                            const SizedBox(height: 14),
                            Text(
                              s.dropHintTitle,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              s.dropHintSub,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.all(10),
                    itemCount: c.items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      final item = c.items[index];
                      final isSelected = c.selectedItem?.id == item.id;
                      return _QueueItemTile(
                        item: item,
                        isSelected: isSelected,
                        isProcessing: c.isProcessing,
                        strings: s,
                        onSelect: () => c.selectItem(item.id),
                        onRemove: () => c.removeItem(item.id),
                        onCompare: () => onOpenCompare(item),
                        onSave: () => onSaveSingle(item),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _QueueItemTile extends StatelessWidget {
  final ImageQueueItem item;
  final bool isSelected;
  final bool isProcessing;
  final AppStrings strings;
  final VoidCallback onSelect;
  final VoidCallback onRemove;
  final VoidCallback onCompare;
  final Future<void> Function() onSave;

  const _QueueItemTile({
    required this.item,
    required this.isSelected,
    required this.isProcessing,
    required this.strings,
    required this.onSelect,
    required this.onRemove,
    required this.onCompare,
    required this.onSave,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final res = item.result;

    Color statusColor;
    String statusText;
    switch (item.state) {
      case QueueItemState.pending:
        statusColor = theme.colorScheme.onSurfaceVariant;
        statusText = strings.statusPending;
      case QueueItemState.analyzing:
      case QueueItemState.compressing:
        statusColor = theme.colorScheme.primary;
        statusText = item.statusDetail ?? strings.statusCompressing;
      case QueueItemState.done:
        statusColor = Colors.green;
        statusText = res?.status == CompressionStatus.alreadyUnderTarget
            ? strings.statusAlreadyUnder
            : strings.statusSuccess;
      case QueueItemState.warning:
        statusColor = Colors.orange;
        if (res?.status == CompressionStatus.targetNotAchievable) {
          statusText = strings.statusNotAchievable;
        } else if (res?.status == CompressionStatus.bestQualityExceededTarget) {
          statusText = strings.statusBestQualityExceeded;
        } else {
          statusText = strings.statusSuccessWarn;
        }
      case QueueItemState.failed:
        statusColor = theme.colorScheme.error;
        statusText = strings.statusFailed;
      case QueueItemState.cancelled:
        statusColor = theme.colorScheme.onSurfaceVariant;
        statusText = strings.statusCancelled;
    }

    return InkWell(
      onTap: onSelect,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          color: isSelected
              ? theme.colorScheme.primary.withValues(alpha: 0.10)
              : theme.colorScheme.surface.withValues(alpha: 0.4),
          border: Border.all(
            color: isSelected ? theme.colorScheme.primary : theme.dividerColor,
            width: isSelected ? 1.5 : 1,
          ),
        ),
        child: Row(
          children: [
            // Thumbnail
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Container(
                width: 58,
                height: 58,
                color: theme.colorScheme.surfaceContainerHighest,
                child: item.thumbnailBytes != null
                    ? Image.memory(
                        item.thumbnailBytes!,
                        fit: BoxFit.cover,
                        gaplessPlayback: true,
                      )
                    : const Icon(Icons.image_outlined),
              ),
            ),
            const SizedBox(width: 12),

            // Details
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.fileName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      _MiniTag(
                        text: item.inputFormat.label,
                        color: theme.colorScheme.primary,
                      ),
                      if (item.hasAlpha) ...[
                        const SizedBox(width: 4),
                        _MiniTag(
                          text: strings.hasAlphaBadge,
                          color: Colors.teal,
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 3),
                  Text(
                    res != null && res.compressedBytes > 0
                        ? '${item.width}×${item.height} • ${FormatUtils.formatBytes(item.originalBytes)} → ${FormatUtils.formatBytes(res.compressedBytes)} (${FormatUtils.formatReduction(res.reductionPercent)})'
                        : '${item.width}×${item.height} • ${FormatUtils.formatBytes(item.originalBytes)}',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 4),
                  if (item.state == QueueItemState.compressing)
                    LinearProgressIndicator(
                      value: item.progress > 0 ? item.progress : null,
                      minHeight: 4,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  Row(
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: BoxDecoration(
                          color: statusColor,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          statusText,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: statusColor,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // Quick Actions
            if (res?.outputBytes != null && !isProcessing) ...[
              IconButton(
                tooltip: strings.compare,
                icon: const Icon(Icons.compare_rounded, size: 20),
                onPressed: onCompare,
              ),
              IconButton(
                tooltip: strings.saveFile,
                icon: Icon(
                  res!.savedPath != null
                      ? Icons.check_circle_rounded
                      : Icons.save_alt_rounded,
                  size: 20,
                  color: res.savedPath != null ? Colors.green : null,
                ),
                onPressed: onSave,
              ),
            ],
            if (!isProcessing)
              IconButton(
                tooltip: strings.delete,
                icon: const Icon(Icons.close_rounded, size: 19),
                onPressed: onRemove,
              ),
          ],
        ),
      ),
    );
  }
}

class _MiniTag extends StatelessWidget {
  final String text;
  final Color color;

  const _MiniTag({required this.text, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}
