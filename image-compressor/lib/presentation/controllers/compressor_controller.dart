import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;

import '../../domain/entities/app_settings.dart';
import '../../domain/entities/compression_config.dart';
import '../../domain/entities/compression_preset.dart';
import '../../domain/entities/compression_result.dart';
import '../../domain/entities/image_format.dart';
import '../../domain/entities/image_item.dart';
import '../../services/engine/compression_optimizer.dart';
import '../../services/managers/batch_processor.dart';
import '../../services/managers/file_export_manager.dart';
import '../../services/managers/image_import_manager.dart';
import '../../services/managers/preset_manager.dart';
import '../../services/managers/settings_manager.dart';
import '../../services/platform/platform_bridge.dart';

class CompressorController extends ChangeNotifier {
  final SettingsManager _settingsManager;
  final PresetManager _presetManager;
  final ImageImportManager _importManager;
  final FileExportManager _exportManager;
  final BatchProcessor _batchProcessor;

  StreamSubscription<List<String>>? _dropSub;

  AppSettings _settings = const AppSettings();
  List<CompressionPreset> _presets = CompressionPreset.defaults();
  final List<ImageQueueItem> _items = [];
  String? _selectedItemId;

  TargetSize _targetSize = const TargetSize(value: 200, unit: SizeUnit.kb);
  CompressionMode _mode = CompressionMode.strict;
  OutputFormatSelection _outputFormat = OutputFormatSelection.keepOriginal;
  bool _stripMetadata = true;
  String? _activePresetId = 'preset_200kb';

  bool _isImporting = false;
  bool _isProcessing = false;
  int _completedCount = 0;
  String? _lastBannerMessage;
  bool _lastBannerIsError = false;

  CompressorController({
    SettingsManager? settingsManager,
    PresetManager? presetManager,
    ImageImportManager? importManager,
    FileExportManager? exportManager,
    BatchProcessor? batchProcessor,
  })  : _settingsManager = settingsManager ?? SettingsManager(),
        _presetManager = presetManager ?? PresetManager(),
        _importManager = importManager ?? ImageImportManager(),
        _exportManager = exportManager ?? FileExportManager(),
        _batchProcessor = batchProcessor ?? BatchProcessor();

  AppSettings get settings => _settings;
  List<CompressionPreset> get presets => List.unmodifiable(_presets);
  List<ImageQueueItem> get items => List.unmodifiable(_items);
  String? get selectedItemId => _selectedItemId;

  ImageQueueItem? get selectedItem {
    if (_items.isEmpty) return null;
    if (_selectedItemId != null) {
      for (final item in _items) {
        if (item.id == _selectedItemId) return item;
      }
    }
    return _items.first;
  }

  TargetSize get targetSize => _targetSize;
  CompressionMode get mode => _mode;
  OutputFormatSelection get outputFormat => _outputFormat;
  bool get stripMetadata => _stripMetadata;
  String? get activePresetId => _activePresetId;

  bool get isImporting => _isImporting;
  bool get isProcessing => _isProcessing;
  int get completedCount => _completedCount;
  String? get lastBannerMessage => _lastBannerMessage;
  bool get lastBannerIsError => _lastBannerIsError;

  double get overallProgress {
    if (_items.isEmpty) return 0;
    double sum = 0;
    for (final item in _items) {
      sum += item.progress;
    }
    return (sum / _items.length).clamp(0.0, 1.0);
  }

  bool get hasAnyCompletedResult =>
      _items.any((item) => item.result?.outputBytes != null);

  bool get hasTransparencyLossRisk {
    for (final item in _items) {
      final resolved = _outputFormat.resolveFor(item.inputFormat);
      if (item.hasAlpha && !resolved.supportsTransparency) {
        return true;
      }
    }
    return false;
  }

  Future<void> initialize() async {
    PlatformBridge.instance.ensureInitialized();
    _dropSub = PlatformBridge.instance.onFilesDropped.listen((paths) {
      if (paths.isNotEmpty) {
        importPaths(paths);
      }
    });

    _settings = await _settingsManager.load();
    _stripMetadata = _settings.stripMetadataByDefault;
    _presets = await _presetManager.loadPresets();
    notifyListeners();
  }

  @override
  void dispose() {
    _dropSub?.cancel();
    _batchProcessor.cancel();
    super.dispose();
  }

  void clearBanner() {
    _lastBannerMessage = null;
    notifyListeners();
  }

  void _setBanner(String message, {bool isError = false}) {
    _lastBannerMessage = message;
    _lastBannerIsError = isError;
    notifyListeners();
  }

  // --- Settings ---

  Future<void> updateSettings(AppSettings updated) async {
    _settings = updated;
    await _settingsManager.save(updated);
    notifyListeners();
  }

  Future<void> toggleLanguage() async {
    final next = _settings.language == AppLanguage.th
        ? AppLanguage.en
        : AppLanguage.th;
    await updateSettings(_settings.copyWith(language: next));
  }

  Future<void> toggleTheme() async {
    final next = _settings.themePreference == AppThemePreference.dark
        ? AppThemePreference.light
        : AppThemePreference.dark;
    await updateSettings(_settings.copyWith(themePreference: next));
  }

  Future<String?> pickDefaultOutputDirectory() async {
    final dir = await _exportManager.pickOutputDirectory();
    if (dir != null && dir.isNotEmpty) {
      await updateSettings(_settings.copyWith(defaultOutputDirectory: dir));
    }
    return dir;
  }

  // --- Compression Parameters & Presets ---

  void setTargetSize(TargetSize size) {
    _targetSize = size;
    _activePresetId = null;
    notifyListeners();
  }

  void setMode(CompressionMode mode) {
    _mode = mode;
    _activePresetId = null;
    notifyListeners();
  }

  void setOutputFormat(OutputFormatSelection format) {
    _outputFormat = format;
    _activePresetId = null;
    notifyListeners();
  }

  void setStripMetadata(bool value) {
    _stripMetadata = value;
    _activePresetId = null;
    notifyListeners();
  }

  void applyPreset(CompressionPreset preset) {
    _targetSize = preset.targetSize;
    _mode = preset.mode;
    _outputFormat = preset.outputFormat;
    _stripMetadata = preset.stripMetadata;
    _activePresetId = preset.id;
    notifyListeners();
  }

  Future<void> addPreset(CompressionPreset preset) async {
    _presets = await _presetManager.addPreset(_presets, preset);
    notifyListeners();
  }

  Future<void> updatePreset(CompressionPreset preset) async {
    _presets = await _presetManager.updatePreset(_presets, preset);
    if (_activePresetId == preset.id) {
      applyPreset(preset);
    } else {
      notifyListeners();
    }
  }

  Future<void> deletePreset(String id) async {
    _presets = await _presetManager.deletePreset(_presets, id);
    if (_activePresetId == id) _activePresetId = null;
    notifyListeners();
  }

  // --- Queue Management ---

  Future<void> pickAndImportImages() async {
    if (_isProcessing) return;
    try {
      final paths = await _importManager.pickImagePaths();
      if (paths.isEmpty) return;
      await importPaths(paths);
    } catch (e) {
      _setBanner(e.toString(), isError: true);
    }
  }

  Future<void> importPaths(List<String> paths) async {
    if (_isProcessing || paths.isEmpty) return;
    _isImporting = true;
    notifyListeners();

    try {
      final existing = _items.map((e) => e.filePath).toSet();
      final outcome = await _importManager.importPaths(
        paths,
        existingPaths: existing,
      );

      if (outcome.imported.isNotEmpty) {
        _items.addAll(outcome.imported);
        _selectedItemId ??= outcome.imported.first.id;
      }

      if (outcome.errors.isNotEmpty) {
        _setBanner(outcome.errors.join('\n'), isError: true);
      } else if (outcome.imported.isNotEmpty) {
        final isTh = _settings.language == AppLanguage.th;
        _setBanner(
          isTh
              ? 'นำเข้าสำเร็จ ${outcome.imported.length} รูปภาพ'
              : 'Imported ${outcome.imported.length} image(s)',
        );
      }
    } finally {
      _isImporting = false;
      notifyListeners();
    }
  }

  void selectItem(String id) {
    _selectedItemId = id;
    notifyListeners();
  }

  void removeItem(String id) {
    if (_isProcessing) return;
    _items.removeWhere((e) => e.id == id);
    if (_selectedItemId == id) {
      _selectedItemId = _items.isNotEmpty ? _items.first.id : null;
    }
    notifyListeners();
  }

  void clearQueue() {
    if (_isProcessing) return;
    _items.clear();
    _selectedItemId = null;
    _completedCount = 0;
    notifyListeners();
  }

  // --- Compression Execution ---

  Future<void> startCompression() async {
    if (_isProcessing || _items.isEmpty) return;
    if (_targetSize.bytes <= 0) {
      final isTh = _settings.language == AppLanguage.th;
      _setBanner(
        isTh ? 'กรุณากำหนดขนาดเป้าหมายมากกว่า 0' : 'Target size must be greater than 0',
        isError: true,
      );
      return;
    }

    _isProcessing = true;
    _completedCount = 0;
    _batchProcessor.reset();

    for (int i = 0; i < _items.length; i++) {
      _items[i] = _items[i].copyWith(
        state: QueueItemState.pending,
        progress: 0.0,
        statusDetail: null,
        clearResult: true,
      );
    }
    notifyListeners();

    final request = OptimizationRequest(
      targetBytes: _targetSize.bytes,
      mode: _mode,
      outputFormatSelection: _outputFormat,
      stripMetadata: _stripMetadata,
    );

    try {
      for (int i = 0; i < _items.length; i++) {
        if (_batchProcessor.isCancelled) {
          _items[i] = _items[i].copyWith(
            state: QueueItemState.cancelled,
            progress: 0.0,
          );
          notifyListeners();
          continue;
        }

        _items[i] = _items[i].copyWith(
          state: QueueItemState.compressing,
          progress: 0.02,
        );
        notifyListeners();

        final currentItem = _items[i];
        final result = await _batchProcessor.compressSingleItem(
          item: currentItem,
          request: request,
          onProgress: (progress, detail) {
            if (i < _items.length && _items[i].id == currentItem.id) {
              _items[i] = _items[i].copyWith(
                progress: progress,
                statusDetail: detail,
              );
              notifyListeners();
            }
          },
        );

        final nextState = _mapResultToState(result.status);
        if (i < _items.length && _items[i].id == currentItem.id) {
          _items[i] = _items[i].copyWith(
            state: nextState,
            progress: result.status == CompressionStatus.cancelled ? 0.0 : 1.0,
            statusDetail: result.strategyDescription,
            result: result,
          );
        }
        _completedCount++;
        notifyListeners();
      }
    } finally {
      _isProcessing = false;
      notifyListeners();
    }
  }

  void cancelCompression() {
    if (!_isProcessing) return;
    _batchProcessor.cancel();
    final isTh = _settings.language == AppLanguage.th;
    _setBanner(
      isTh ? 'ยกเลิกการบีบอัดแล้ว' : 'Compression cancelled',
    );
  }

  QueueItemState _mapResultToState(CompressionStatus status) {
    switch (status) {
      case CompressionStatus.success:
      case CompressionStatus.alreadyUnderTarget:
        return QueueItemState.done;
      case CompressionStatus.successWithQualityWarning:
      case CompressionStatus.bestQualityExceededTarget:
      case CompressionStatus.targetNotAchievable:
        return QueueItemState.warning;
      case CompressionStatus.failed:
        return QueueItemState.failed;
      case CompressionStatus.cancelled:
        return QueueItemState.cancelled;
    }
  }

  // --- Export / Save ---

  Future<ExportVerificationResult?> saveItem(
    String itemId, {
    String? customFileName,
    String? explicitDirectory,
  }) async {
    final idx = _items.indexWhere((e) => e.id == itemId);
    if (idx < 0) return null;
    final item = _items[idx];
    final res = item.result;
    if (res == null || res.outputBytes == null) return null;

    try {
      final outDir = explicitDirectory ??
          await _exportManager.resolveDefaultOutputDirectory(
            sourceFilePath: item.filePath,
            configuredOutputDirectory: _settings.defaultOutputDirectory,
          );

      final verified = await _exportManager.saveCompressedBytes(
        bytes: res.outputBytes!,
        sourceFilePath: item.filePath,
        outputFormat: res.outputFormat,
        outputDirectory: outDir,
        namingMode: _settings.namingMode,
        customPattern: _settings.customNamePattern,
        explicitCustomName: customFileName,
      );

      _items[idx] = item.copyWith(
        result: res.copyWith(
          savedPath: verified.savedPath,
          verifiedDiskBytes: verified.verifiedDiskBytes,
        ),
      );
      final isTh = _settings.language == AppLanguage.th;
      _setBanner(
        isTh
            ? 'บันทึกไฟล์สำเร็จ: ${p.basename(verified.savedPath)}'
            : 'Saved & verified: ${p.basename(verified.savedPath)}',
      );
      return verified;
    } catch (e) {
      _setBanner(e.toString(), isError: true);
      return null;
    }
  }

  Future<int> saveAllCompleted({String? explicitDirectory}) async {
    int savedCount = 0;
    final targetDir = explicitDirectory ?? _settings.defaultOutputDirectory;
    for (final item in List<ImageQueueItem>.from(_items)) {
      if (item.result?.outputBytes != null) {
        final v = await saveItem(item.id, explicitDirectory: targetDir);
        if (v != null) savedCount++;
      }
    }
    if (savedCount > 0) {
      final isTh = _settings.language == AppLanguage.th;
      _setBanner(
        isTh
            ? 'บันทึกและตรวจสอบความถูกต้องสำเร็จ $savedCount ไฟล์'
            : 'Saved & disk-verified $savedCount file(s)',
      );
    }
    return savedCount;
  }

  Future<void> openSavedFolder(String savedPath) async {
    if (!Platform.isWindows) return;
    final dir = p.dirname(savedPath);
    await PlatformBridge.instance.openFolder(dir);
  }
}
