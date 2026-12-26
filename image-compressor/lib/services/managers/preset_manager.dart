import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

import '../../domain/entities/compression_preset.dart';
import '../platform/platform_bridge.dart';

class PresetManager {
  final String? overrideConfigDir;

  PresetManager({this.overrideConfigDir});

  Future<File> _presetsFile() async {
    final dir = overrideConfigDir ?? await PlatformBridge.instance.getConfigDirectory();
    return File(p.join(dir, 'presets.json'));
  }

  Future<List<CompressionPreset>> loadPresets() async {
    try {
      final file = await _presetsFile();
      if (!await file.exists()) {
        final defaults = CompressionPreset.defaults();
        await savePresets(defaults);
        return defaults;
      }
      final raw = await file.readAsString();
      final decoded = jsonDecode(raw) as List<dynamic>;
      final list = decoded
          .whereType<Map>()
          .map((m) => CompressionPreset.fromJson(m.cast<String, dynamic>()))
          .toList();
      if (list.isEmpty) {
        return CompressionPreset.defaults();
      }
      return list;
    } catch (_) {
      return CompressionPreset.defaults();
    }
  }

  Future<void> savePresets(List<CompressionPreset> presets) async {
    final file = await _presetsFile();
    await file.parent.create(recursive: true);
    final encoded = jsonEncode(presets.map((item) => item.toJson()).toList());
    await file.writeAsString(encoded, flush: true);
  }

  Future<List<CompressionPreset>> addPreset(
    List<CompressionPreset> current,
    CompressionPreset preset,
  ) async {
    final updated = [...current, preset];
    await savePresets(updated);
    return updated;
  }

  Future<List<CompressionPreset>> updatePreset(
    List<CompressionPreset> current,
    CompressionPreset updatedPreset,
  ) async {
    final updated = current
        .map((item) => item.id == updatedPreset.id ? updatedPreset : item)
        .toList();
    await savePresets(updated);
    return updated;
  }

  Future<List<CompressionPreset>> deletePreset(
    List<CompressionPreset> current,
    String presetId,
  ) async {
    final updated = current.where((item) => item.id != presetId).toList();
    await savePresets(updated);
    return updated;
  }
}
