import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

import '../../domain/entities/app_settings.dart';
import '../platform/platform_bridge.dart';

class SettingsManager {
  final String? overrideConfigDir;

  SettingsManager({this.overrideConfigDir});

  Future<File> _settingsFile() async {
    final dir = overrideConfigDir ?? await PlatformBridge.instance.getConfigDirectory();
    return File(p.join(dir, 'settings.json'));
  }

  Future<AppSettings> load() async {
    try {
      final file = await _settingsFile();
      if (!await file.exists()) return const AppSettings();
      final decoded = jsonDecode(await file.readAsString());
      if (decoded is! Map) return const AppSettings();
      final map = decoded.cast<String, dynamic>();

      return AppSettings(
        language: map['language'] == 'en' ? AppLanguage.en : AppLanguage.th,
        themePreference: AppThemePreference.values.firstWhere(
          (e) => e.name == map['themePreference'],
          orElse: () => AppThemePreference.dark,
        ),
        stripMetadataByDefault: map['stripMetadataByDefault'] as bool? ?? true,
        namingMode: ExportNamingModeX.fromStorageKey(map['namingMode'] as String?),
        customNamePattern:
            map['customNamePattern'] as String? ?? '{name}_compressed',
        defaultOutputDirectory: map['defaultOutputDirectory'] as String?,
      );
    } catch (_) {
      return const AppSettings();
    }
  }

  Future<void> save(AppSettings settings) async {
    final file = await _settingsFile();
    await file.parent.create(recursive: true);
    final map = {
      'language': settings.language.name,
      'themePreference': settings.themePreference.name,
      'stripMetadataByDefault': settings.stripMetadataByDefault,
      'namingMode': settings.namingMode.name,
      'customNamePattern': settings.customNamePattern,
      'defaultOutputDirectory': settings.defaultOutputDirectory,
    };
    await file.writeAsString(jsonEncode(map), flush: true);
  }
}
