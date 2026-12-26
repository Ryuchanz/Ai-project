import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../domain/entities/compression_config.dart';
import '../../domain/entities/image_format.dart';
import '../controllers/compressor_controller.dart';

class TargetSizePanel extends StatefulWidget {
  final CompressorController controller;
  final AppStrings strings;
  final VoidCallback onManagePresets;
  final Future<void> Function() onStartCompress;
  final Future<void> Function() onSaveAll;

  const TargetSizePanel({
    super.key,
    required this.controller,
    required this.strings,
    required this.onManagePresets,
    required this.onStartCompress,
    required this.onSaveAll,
  });

  @override
  State<TargetSizePanel> createState() => _TargetSizePanelState();
}

class _TargetSizePanelState extends State<TargetSizePanel> {
  late TextEditingController _sizeCtrl;
  TargetSize? _lastSyncedTarget;

  @override
  void initState() {
    super.initState();
    _sizeCtrl = TextEditingController();
    _syncTextIfNeeded(widget.controller.targetSize);
  }

  @override
  void dispose() {
    _sizeCtrl.dispose();
    super.dispose();
  }

  void _syncTextIfNeeded(TargetSize ts) {
    if (_lastSyncedTarget == ts) return;
    _lastSyncedTarget = ts;
    final formatted = ts.value == ts.value.roundToDouble()
        ? ts.value.round().toString()
        : ts.value.toString();
    if (_sizeCtrl.text != formatted) {
      _sizeCtrl.text = formatted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final s = widget.strings;
    final theme = Theme.of(context);
    _syncTextIfNeeded(c.targetSize);

    final parsedInput = double.tryParse(_sizeCtrl.text.trim());
    final inputInvalid = parsedInput == null || parsedInput <= 0;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header + Presets Manage Button
            Row(
              children: [
                Icon(Icons.compress_rounded, color: theme.colorScheme.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    s.targetSizeTitle,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                TextButton.icon(
                  onPressed: c.isProcessing ? null : widget.onManagePresets,
                  icon: const Icon(Icons.tune_rounded, size: 17),
                  label: Text(s.presets),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Quick Preset Chips
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: c.presets.map((preset) {
                final selected = c.activePresetId == preset.id;
                return ChoiceChip(
                  label: Text(preset.name),
                  selected: selected,
                  onSelected: c.isProcessing
                      ? null
                      : (_) => c.applyPreset(preset),
                );
              }).toList(),
            ),
            const SizedBox(height: 14),

            // Custom Size Input + KB/MB Toggle
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: TextField(
                    controller: _sizeCtrl,
                    enabled: !c.isProcessing,
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(
                      hintText: s.targetSizeInputHint,
                      errorText: inputInvalid ? s.invalidTargetSize : null,
                      prefixIcon: const Icon(Icons.straighten_rounded, size: 18),
                    ),
                    onChanged: (raw) {
                      final val = double.tryParse(raw.trim());
                      if (val != null && val > 0) {
                        final ts = TargetSize(
                          value: val,
                          unit: c.targetSize.unit,
                        );
                        _lastSyncedTarget = ts;
                        c.setTargetSize(ts);
                      } else {
                        setState(() {});
                      }
                    },
                  ),
                ),
                const SizedBox(width: 10),
                SegmentedButton<SizeUnit>(
                  segments: const [
                    ButtonSegment(value: SizeUnit.kb, label: Text('KB')),
                    ButtonSegment(value: SizeUnit.mb, label: Text('MB')),
                  ],
                  selected: {c.targetSize.unit},
                  onSelectionChanged: c.isProcessing
                      ? null
                      : (v) {
                          final nextUnit = v.first;
                          final val = double.tryParse(_sizeCtrl.text.trim()) ??
                              c.targetSize.value;
                          final ts = TargetSize(value: val, unit: nextUnit);
                          _lastSyncedTarget = ts;
                          c.setTargetSize(ts);
                        },
                ),
              ],
            ),
            const SizedBox(height: 16),

            // Compression Mode Selector (Strict vs Best Quality)
            Text(
              s.compressionModeTitle,
              style: theme.textTheme.labelLarge?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            _ModeOptionTile(
              title: s.strictModeTitle,
              subtitle: s.strictModeDesc,
              icon: Icons.verified_rounded,
              selected: c.mode == CompressionMode.strict,
              enabled: !c.isProcessing,
              onTap: () => c.setMode(CompressionMode.strict),
            ),
            const SizedBox(height: 8),
            _ModeOptionTile(
              title: s.bestQualityModeTitle,
              subtitle: s.bestQualityModeDesc,
              icon: Icons.high_quality_rounded,
              selected: c.mode == CompressionMode.bestQuality,
              enabled: !c.isProcessing,
              onTap: () => c.setMode(CompressionMode.bestQuality),
            ),
            const SizedBox(height: 16),

            // Output Format Selector
            Text(
              s.outputFormatTitle,
              style: theme.textTheme.labelLarge?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _formatChip(c, OutputFormatSelection.keepOriginal, s.keepOriginalFormat),
                _formatChip(c, OutputFormatSelection.jpg, 'JPG'),
                _formatChip(c, OutputFormatSelection.webp, 'WEBP'),
                _formatChip(c, OutputFormatSelection.png, 'PNG'),
              ],
            ),

            // Live Transparency Loss Warning Banner
            if (c.hasTransparencyLossRisk) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.amber.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: Colors.amber.withValues(alpha: 0.55),
                  ),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(
                      Icons.warning_amber_rounded,
                      color: Colors.amber,
                      size: 20,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        s.alphaWarningBody,
                        style: theme.textTheme.bodySmall,
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),

            // Strip EXIF Metadata Toggle
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              title: Text(
                s.stripMetadataTitle,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
              subtitle: Text(
                s.stripMetadataDesc,
                style: theme.textTheme.bodySmall,
              ),
              value: c.stripMetadata,
              onChanged: c.isProcessing ? null : c.setStripMetadata,
            ),

            // Resolution guarantee pill
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
              decoration: BoxDecoration(
                color: theme.colorScheme.primary.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.aspect_ratio_rounded,
                    size: 16,
                    color: theme.colorScheme.primary,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      s.noResizeBadge,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: theme.colorScheme.primary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Progress Bar during active batch
            if (c.isProcessing) ...[
              LinearProgressIndicator(
                value: c.overallProgress > 0 ? c.overallProgress : null,
                borderRadius: BorderRadius.circular(6),
              ),
              const SizedBox(height: 6),
              Text(
                '${c.completedCount}/${c.items.length} (${(c.overallProgress * 100).round()}%)',
                style: theme.textTheme.labelSmall,
              ),
              const SizedBox(height: 12),
            ],

            // Action Buttons (Compress / Cancel / Save All)
            Row(
              children: [
                Expanded(
                  child: c.isProcessing
                      ? FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: theme.colorScheme.error,
                            foregroundColor: theme.colorScheme.onError,
                          ),
                          onPressed: c.cancelCompression,
                          icon: const Icon(Icons.stop_circle_outlined),
                          label: Text(s.cancel),
                        )
                      : FilledButton.icon(
                          onPressed: (c.items.isEmpty || inputInvalid)
                              ? null
                              : widget.onStartCompress,
                          icon: const Icon(Icons.bolt_rounded),
                          label: Text(
                            c.items.length > 1
                                ? '${s.compressAll} (${c.items.length})'
                                : s.startCompress,
                          ),
                        ),
                ),
                if (c.hasAnyCompletedResult && !c.isProcessing) ...[
                  const SizedBox(width: 10),
                  OutlinedButton.icon(
                    onPressed: widget.onSaveAll,
                    icon: const Icon(Icons.save_alt_rounded, size: 18),
                    label: Text(s.saveAll),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _formatChip(
    CompressorController c,
    OutputFormatSelection fmt,
    String label,
  ) {
    return ChoiceChip(
      label: Text(label),
      selected: c.outputFormat == fmt,
      onSelected: c.isProcessing ? null : (_) => c.setOutputFormat(fmt),
    );
  }
}

class _ModeOptionTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  const _ModeOptionTile({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final borderColor =
        selected ? theme.colorScheme.primary : theme.dividerColor;
    final bgColor = selected
        ? theme.colorScheme.primary.withValues(alpha: 0.10)
        : Colors.transparent;

    return InkWell(
      onTap: enabled ? onTap : null,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: borderColor, width: selected ? 1.5 : 1),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              icon,
              size: 20,
              color: selected
                  ? theme.colorScheme.primary
                  : theme.colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: selected ? theme.colorScheme.primary : null,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
