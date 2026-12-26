import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../domain/entities/app_settings.dart';
import '../controllers/compressor_controller.dart';

class SettingsDialog extends StatefulWidget {
  final CompressorController controller;

  const SettingsDialog({super.key, required this.controller});

  @override
  State<SettingsDialog> createState() => _SettingsDialogState();
}

class _SettingsDialogState extends State<SettingsDialog> {
  late TextEditingController _patternCtrl;

  @override
  void initState() {
    super.initState();
    _patternCtrl = TextEditingController(
      text: widget.controller.settings.customNamePattern,
    );
  }

  @override
  void dispose() {
    _patternCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.controller,
      builder: (context, _) {
        final cfg = widget.controller.settings;
        final s = AppStrings.of(cfg.language);
        final theme = Theme.of(context);

        return AlertDialog(
          title: Row(
            children: [
              const Icon(Icons.settings_rounded),
              const SizedBox(width: 8),
              Text(s.settingsTitle),
            ],
          ),
          content: SizedBox(
            width: 500,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Language
                  Text(s.languageLabel, style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  SegmentedButton<AppLanguage>(
                    segments: const [
                      ButtonSegment(value: AppLanguage.th, label: Text('ไทย')),
                      ButtonSegment(value: AppLanguage.en, label: Text('English')),
                    ],
                    selected: {cfg.language},
                    onSelectionChanged: (v) {
                      widget.controller.updateSettings(
                        cfg.copyWith(language: v.first),
                      );
                    },
                  ),
                  const SizedBox(height: 16),

                  // Theme
                  Text(s.themeLabel, style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  SegmentedButton<AppThemePreference>(
                    segments: [
                      ButtonSegment(
                        value: AppThemePreference.system,
                        label: Text(s.themeSystem),
                      ),
                      ButtonSegment(
                        value: AppThemePreference.light,
                        label: Text(s.themeLight),
                      ),
                      ButtonSegment(
                        value: AppThemePreference.dark,
                        label: Text(s.themeDark),
                      ),
                    ],
                    selected: {cfg.themePreference},
                    onSelectionChanged: (v) {
                      widget.controller.updateSettings(
                        cfg.copyWith(themePreference: v.first),
                      );
                    },
                  ),
                  const SizedBox(height: 16),

                  // Default Metadata Strip
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(s.stripMetadataTitle),
                    subtitle: Text(s.stripMetadataDesc),
                    value: cfg.stripMetadataByDefault,
                    onChanged: (v) {
                      widget.controller.updateSettings(
                        cfg.copyWith(stripMetadataByDefault: v),
                      );
                      widget.controller.setStripMetadata(v);
                    },
                  ),
                  const Divider(height: 24),

                  // Export Directory
                  Text(s.exportFolderLabel, style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: theme.dividerColor),
                          ),
                          child: Text(
                            cfg.defaultOutputDirectory ?? s.defaultFolderHint,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodySmall,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        onPressed: () =>
                            widget.controller.pickDefaultOutputDirectory(),
                        icon: const Icon(Icons.folder_open_rounded, size: 18),
                        label: Text(s.chooseFolder),
                      ),
                      if (cfg.defaultOutputDirectory != null) ...[
                        const SizedBox(width: 4),
                        IconButton(
                          tooltip: s.clearAll,
                          onPressed: () => widget.controller.updateSettings(
                            cfg.copyWith(clearOutputDirectory: true),
                          ),
                          icon: const Icon(Icons.close, size: 18),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 16),

                  // Export Naming Mode
                  Text(s.namingModeLabel, style: theme.textTheme.labelLarge),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<ExportNamingMode>(
                    initialValue: cfg.namingMode,
                    items: [
                      DropdownMenuItem(
                        value: ExportNamingMode.appendCompressed,
                        child: Text(s.namingAppend),
                      ),
                      DropdownMenuItem(
                        value: ExportNamingMode.keepOriginalName,
                        child: Text(s.namingOriginal),
                      ),
                      DropdownMenuItem(
                        value: ExportNamingMode.customName,
                        child: Text(s.namingCustom),
                      ),
                    ],
                    onChanged: (v) {
                      if (v != null) {
                        widget.controller.updateSettings(
                          cfg.copyWith(namingMode: v),
                        );
                      }
                    },
                  ),
                  if (cfg.namingMode == ExportNamingMode.customName) ...[
                    const SizedBox(height: 10),
                    TextField(
                      controller: _patternCtrl,
                      decoration: InputDecoration(
                        hintText: s.customPatternHint,
                      ),
                      onChanged: (val) {
                        widget.controller.updateSettings(
                          cfg.copyWith(customNamePattern: val),
                        );
                      },
                    ),
                  ],
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primary.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          Icons.verified_user_outlined,
                          size: 18,
                          color: theme.colorScheme.primary,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            s.overwriteGuardNote,
                            style: theme.textTheme.bodySmall,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(s.close),
            ),
          ],
        );
      },
    );
  }
}
