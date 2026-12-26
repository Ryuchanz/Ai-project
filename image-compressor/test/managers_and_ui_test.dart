import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_compressor/app.dart';
import 'package:image_compressor/domain/entities/app_settings.dart';
import 'package:image_compressor/domain/entities/compression_config.dart';
import 'package:image_compressor/domain/entities/compression_preset.dart';
import 'package:image_compressor/domain/entities/image_format.dart';
import 'package:image_compressor/presentation/controllers/compressor_controller.dart';
import 'package:image_compressor/services/managers/file_export_manager.dart';
import 'package:image_compressor/services/managers/preset_manager.dart';
import 'package:image_compressor/services/managers/settings_manager.dart';
import 'package:path/path.dart' as p;

void main() {
  group('PresetManager & SettingsManager persistence', () {
    late Directory tempDir;

    setUp(() async {
      tempDir = await Directory.systemTemp.createTemp('img_comp_test_');
    });

    tearDown(() async {
      if (await tempDir.exists()) {
        await tempDir.delete(recursive: true);
      }
    });

    test('PresetManager CRUD persists to disk', () async {
      final manager = PresetManager(overrideConfigDir: tempDir.path);
      final initial = await manager.loadPresets();
      expect(initial.length, greaterThanOrEqualTo(5));

      const custom = CompressionPreset(
        id: 'test_web_150',
        name: 'Web 150KB',
        targetSize: TargetSize(value: 150, unit: SizeUnit.kb),
        mode: CompressionMode.strict,
        outputFormat: OutputFormatSelection.webp,
      );

      final added = await manager.addPreset(initial, custom);
      expect(added.any((e) => e.id == 'test_web_150'), isTrue);

      final reloaded = await manager.loadPresets();
      expect(reloaded.any((e) => e.id == 'test_web_150' && e.name == 'Web 150KB'), isTrue);

      final updated = await manager.updatePreset(
        reloaded,
        custom.copyWith(name: 'Web 150KB Edited'),
      );
      expect(updated.any((e) => e.name == 'Web 150KB Edited'), isTrue);

      final afterDelete = await manager.deletePreset(updated, 'test_web_150');
      expect(afterDelete.any((e) => e.id == 'test_web_150'), isFalse);
    });

    test('SettingsManager saves and reloads preferences', () async {
      final manager = SettingsManager(overrideConfigDir: tempDir.path);
      const custom = AppSettings(
        language: AppLanguage.en,
        themePreference: AppThemePreference.light,
        stripMetadataByDefault: false,
        namingMode: ExportNamingMode.customName,
        customNamePattern: '{name}_opt',
      );
      await manager.save(custom);
      final loaded = await manager.load();
      expect(loaded.language, equals(AppLanguage.en));
      expect(loaded.themePreference, equals(AppThemePreference.light));
      expect(loaded.stripMetadataByDefault, isFalse);
      expect(loaded.namingMode, equals(ExportNamingMode.customName));
      expect(loaded.customNamePattern, equals('{name}_opt'));
    });

    test('FileExportManager protects original file from overwrite and verifies bytes on disk', () async {
      final sourceFile = File(p.join(tempDir.path, 'photo.jpg'));
      final originalData = Uint8List.fromList([1, 2, 3, 4, 5, 6, 7, 8]);
      await sourceFile.writeAsBytes(originalData);

      final exportManager = FileExportManager();
      final compressedData = Uint8List.fromList([9, 8, 7, 6]);

      // Even with keepOriginalName in the SAME directory as source, must NOT overwrite source!
      final verified = await exportManager.saveCompressedBytes(
        bytes: compressedData,
        sourceFilePath: sourceFile.path,
        outputFormat: ImageFormat.jpg,
        outputDirectory: tempDir.path,
        namingMode: ExportNamingMode.keepOriginalName,
        customPattern: '{name}_compressed',
      );

      expect(verified.renamedToPreventOverwrite, isTrue);
      expect(p.normalize(verified.savedPath).toLowerCase(),
          isNot(equals(p.normalize(sourceFile.path).toLowerCase())));
      expect(verified.verifiedDiskBytes, equals(compressedData.length));
      // Source file untouched!
      expect(await sourceFile.readAsBytes(), equals(originalData));
      // Saved file exact bytes!
      expect(await File(verified.savedPath).readAsBytes(), equals(compressedData));
    });
  });

  testWidgets('ImageCompressorApp renders and toggles language cleanly',
      (WidgetTester tester) async {
    final tempDir = Directory.systemTemp.createTempSync('img_comp_ui_');
    addTearDown(() {
      if (tempDir.existsSync()) tempDir.deleteSync(recursive: true);
    });

    final ctrl = CompressorController(
      settingsManager: SettingsManager(overrideConfigDir: tempDir.path),
      presetManager: PresetManager(overrideConfigDir: tempDir.path),
    );
    await tester.runAsync(() => ctrl.initialize());

    await tester.pumpWidget(
      ImageCompressorApp(controller: ctrl, autoInitialize: false),
    );
    await tester.pumpAndSettle();

    expect(find.text('Image Compressor'), findsOneWidget);
    expect(find.text('TH'), findsOneWidget);

    await tester.runAsync(() => ctrl.toggleLanguage());
    await tester.pumpAndSettle();
    expect(find.text('EN'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    ctrl.dispose();
  });
}
