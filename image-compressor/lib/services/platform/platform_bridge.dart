import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;

/// Native platform bridge communicating with:
/// - Windows: Win32 IFileOpenDialog + WM_DROPFILES + ShellExecuteW in flutter_window.cpp
/// - Android: Storage Access Framework (ACTION_OPEN_DOCUMENT / OPEN_DOCUMENT_TREE) in MainActivity.kt
class PlatformBridge {
  PlatformBridge._();

  static final PlatformBridge instance = PlatformBridge._();

  static const MethodChannel _channel =
      MethodChannel('com.cook45.imagecompressor/platform');

  final StreamController<List<String>> _droppedFilesController =
      StreamController<List<String>>.broadcast();

  bool _initialized = false;
  String? _cachedConfigDir;
  String? _cachedDefaultOutputDir;

  Stream<List<String>> get onFilesDropped => _droppedFilesController.stream;

  void ensureInitialized() {
    if (_initialized) return;
    _initialized = true;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onFilesDropped') {
        final raw = call.arguments;
        if (raw is List) {
          final paths = raw.whereType<String>().toList();
          if (paths.isNotEmpty) {
            _droppedFilesController.add(paths);
          }
        }
      }
      return null;
    });
  }

  Future<List<String>> pickImages() async {
    ensureInitialized();
    final res = await _channel.invokeListMethod<String>('pickImages');
    return res ?? const [];
  }

  Future<String?> pickDirectory() async {
    ensureInitialized();
    return _channel.invokeMethod<String>('pickDirectory');
  }

  Future<void> openFolder(String path) async {
    if (!Platform.isWindows) return;
    try {
      await _channel.invokeMethod('openFolder', {'path': path});
    } catch (_) {}
  }

  Future<String> getConfigDirectory() async {
    if (_cachedConfigDir != null) return _cachedConfigDir!;

    if (Platform.isAndroid) {
      final dirs = await _fetchAndroidDirs();
      _cachedConfigDir = dirs['configDir'];
      _cachedDefaultOutputDir = dirs['defaultOutputDir'];
      if (_cachedConfigDir != null) return _cachedConfigDir!;
    }

    if (Platform.isWindows) {
      final appData = Platform.environment['APPDATA'] ??
          Platform.environment['USERPROFILE'] ??
          Directory.systemTemp.path;
      final dir = Directory(p.join(appData, 'ImageCompressor'));
      if (!await dir.exists()) {
        await dir.create(recursive: true);
      }
      _cachedConfigDir = dir.path;
      return dir.path;
    }

    final fallback = Directory(p.join(Directory.systemTemp.path, 'image_compressor_cfg'));
    if (!await fallback.exists()) {
      await fallback.create(recursive: true);
    }
    _cachedConfigDir = fallback.path;
    return fallback.path;
  }

  Future<String> getDefaultOutputDirectory({String? sourceFilePath}) async {
    if (Platform.isAndroid) {
      if (_cachedDefaultOutputDir == null) {
        final dirs = await _fetchAndroidDirs();
        _cachedConfigDir = dirs['configDir'];
        _cachedDefaultOutputDir = dirs['defaultOutputDir'];
      }
      if (_cachedDefaultOutputDir != null) return _cachedDefaultOutputDir!;
    }

    if (Platform.isWindows) {
      if (sourceFilePath != null && sourceFilePath.isNotEmpty) {
        final srcDir = p.dirname(sourceFilePath);
        final candidate = Directory(p.join(srcDir, 'Compressed'));
        try {
          if (!await candidate.exists()) {
            await candidate.create(recursive: true);
          }
          return candidate.path;
        } catch (_) {}
      }
      final userProfile = Platform.environment['USERPROFILE'] ?? Directory.current.path;
      final pics = Directory(p.join(userProfile, 'Pictures', 'ImageCompressor'));
      if (!await pics.exists()) {
        await pics.create(recursive: true);
      }
      return pics.path;
    }

    final fallback = Directory(p.join(Directory.systemTemp.path, 'ImageCompressor'));
    if (!await fallback.exists()) {
      await fallback.create(recursive: true);
    }
    return fallback.path;
  }

  Future<Map<String, dynamic>?> saveFileToAndroidTreeUri({
    required String treeUri,
    required String fileName,
    required String mimeType,
    required Uint8List bytes,
  }) async {
    return _channel.invokeMapMethod<String, dynamic>('saveFileToTreeUri', {
      'treeUri': treeUri,
      'fileName': fileName,
      'mimeType': mimeType,
      'bytes': bytes,
    });
  }

  Future<Map<String, String>> _fetchAndroidDirs() async {
    try {
      final map = await _channel.invokeMapMethod<String, dynamic>('getAppDirs');
      if (map != null) {
        return {
          if (map['configDir'] is String) 'configDir': map['configDir'] as String,
          if (map['defaultOutputDir'] is String)
            'defaultOutputDir': map['defaultOutputDir'] as String,
        };
      }
    } catch (_) {}
    return const {};
  }
}
