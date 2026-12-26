import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../domain/entities/compression_config.dart';
import '../../domain/entities/compression_preset.dart';
import '../../domain/entities/image_format.dart';
import '../controllers/compressor_controller.dart';

class PresetsDialog extends StatelessWidget {
  final CompressorController controller;
  final AppStrings strings;

  const PresetsDialog({
    super.key,
    required this.controller,
    required this.strings,
  });

  @override
  Widget build(BuildContext context) {
    final s = strings;
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final presets = controller.presets;
        return AlertDialog(
          title: Row(
            children: [
              const Icon(Icons.tune_rounded),
              const SizedBox(width: 8),
              Expanded(child: Text(s.presetsTitle)),
              FilledButton.icon(
                onPressed: () => _openEditor(context, null),
                icon: const Icon(Icons.add, size: 18),
                label: Text(s.add),
              ),
            ],
          ),
          content: SizedBox(
            width: 520,
            height: 380,
            child: presets.isEmpty
                ? Center(child: Text(s.noPresets))
                : ListView.separated(
                    itemCount: presets.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final p = presets[index];
                      final fmtLabel =
                          p.outputFormat == OutputFormatSelection.keepOriginal
                              ? s.keepOriginalFormat
                              : p.outputFormat.name.toUpperCase();
                      final modeLabel = p.mode == CompressionMode.strict
                          ? 'Strict'
                          : 'Best Quality';
                      return ListTile(
                        title: Text(
                          p.name,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Text(
                          '${p.targetSize.displayLabel} • $modeLabel • $fmtLabel',
                        ),
                        onTap: () {
                          controller.applyPreset(p);
                          Navigator.of(context).pop();
                        },
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              tooltip: s.edit,
                              icon: const Icon(Icons.edit_outlined, size: 20),
                              onPressed: () => _openEditor(context, p),
                            ),
                            IconButton(
                              tooltip: s.delete,
                              icon: const Icon(Icons.delete_outline, size: 20),
                              onPressed: () => controller.deletePreset(p.id),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(s.close),
            ),
          ],
        );
      },
    );
  }

  Future<void> _openEditor(
    BuildContext context,
    CompressionPreset? existing,
  ) async {
    final s = strings;
    final nameCtrl = TextEditingController(text: existing?.name ?? '');
    final sizeCtrl = TextEditingController(
      text: existing != null
          ? (existing.targetSize.value == existing.targetSize.value.roundToDouble()
              ? existing.targetSize.value.round().toString()
              : existing.targetSize.value.toString())
          : '200',
    );
    var unit = existing?.targetSize.unit ?? SizeUnit.kb;
    var mode = existing?.mode ?? CompressionMode.strict;
    var format = existing?.outputFormat ?? OutputFormatSelection.keepOriginal;
    var stripMeta = existing?.stripMetadata ?? true;

    final saved = await showDialog<CompressionPreset>(
      context: context,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setState) {
            return AlertDialog(
              title: Text(existing == null ? s.addPreset : s.editPreset),
              content: SizedBox(
                width: 420,
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      TextField(
                        controller: nameCtrl,
                        decoration: InputDecoration(
                          labelText: s.presetNameLabel,
                          hintText: s.presetNameHint,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: sizeCtrl,
                              keyboardType:
                                  const TextInputType.numberWithOptions(
                                decimal: true,
                              ),
                              decoration: InputDecoration(
                                labelText: s.targetSizeTitle,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          SegmentedButton<SizeUnit>(
                            segments: const [
                              ButtonSegment(value: SizeUnit.kb, label: Text('KB')),
                              ButtonSegment(value: SizeUnit.mb, label: Text('MB')),
                            ],
                            selected: {unit},
                            onSelectionChanged: (v) =>
                                setState(() => unit = v.first),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<CompressionMode>(
                        initialValue: mode,
                        decoration: InputDecoration(
                          labelText: s.compressionModeTitle,
                        ),
                        items: [
                          DropdownMenuItem(
                            value: CompressionMode.strict,
                            child: Text(s.strictModeTitle),
                          ),
                          DropdownMenuItem(
                            value: CompressionMode.bestQuality,
                            child: Text(s.bestQualityModeTitle),
                          ),
                        ],
                        onChanged: (v) {
                          if (v != null) setState(() => mode = v);
                        },
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<OutputFormatSelection>(
                        initialValue: format,
                        decoration: InputDecoration(
                          labelText: s.outputFormatTitle,
                        ),
                        items: [
                          DropdownMenuItem(
                            value: OutputFormatSelection.keepOriginal,
                            child: Text(s.keepOriginalFormat),
                          ),
                          const DropdownMenuItem(
                            value: OutputFormatSelection.jpg,
                            child: Text('JPG'),
                          ),
                          const DropdownMenuItem(
                            value: OutputFormatSelection.webp,
                            child: Text('WEBP'),
                          ),
                          const DropdownMenuItem(
                            value: OutputFormatSelection.png,
                            child: Text('PNG'),
                          ),
                        ],
                        onChanged: (v) {
                          if (v != null) setState(() => format = v);
                        },
                      ),
                      const SizedBox(height: 8),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(s.stripMetadataTitle),
                        value: stripMeta,
                        onChanged: (v) => setState(() => stripMeta = v),
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: Text(s.cancel),
                ),
                FilledButton(
                  onPressed: () {
                    final parsed = double.tryParse(sizeCtrl.text.trim());
                    if (parsed == null || parsed <= 0) return;
                    final ts = TargetSize(value: parsed, unit: unit);
                    final name = nameCtrl.text.trim().isEmpty
                        ? ts.displayLabel
                        : nameCtrl.text.trim();
                    final preset = CompressionPreset(
                      id: existing?.id ??
                          'custom_${DateTime.now().microsecondsSinceEpoch}',
                      name: name,
                      targetSize: ts,
                      mode: mode,
                      outputFormat: format,
                      stripMetadata: stripMeta,
                      isBuiltIn: existing?.isBuiltIn ?? false,
                    );
                    Navigator.of(ctx).pop(preset);
                  },
                  child: Text(s.save),
                ),
              ],
            );
          },
        );
      },
    );

    if (saved != null) {
      if (existing == null) {
        await controller.addPreset(saved);
      } else {
        await controller.updatePreset(saved);
      }
    }
  }
}
