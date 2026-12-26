import 'compression_config.dart';
import 'image_format.dart';

class CompressionPreset {
  final String id;
  final String name;
  final TargetSize targetSize;
  final CompressionMode mode;
  final OutputFormatSelection outputFormat;
  final bool stripMetadata;
  final bool isBuiltIn;

  const CompressionPreset({
    required this.id,
    required this.name,
    required this.targetSize,
    required this.mode,
    required this.outputFormat,
    this.stripMetadata = true,
    this.isBuiltIn = false,
  });

  CompressionPreset copyWith({
    String? id,
    String? name,
    TargetSize? targetSize,
    CompressionMode? mode,
    OutputFormatSelection? outputFormat,
    bool? stripMetadata,
    bool? isBuiltIn,
  }) {
    return CompressionPreset(
      id: id ?? this.id,
      name: name ?? this.name,
      targetSize: targetSize ?? this.targetSize,
      mode: mode ?? this.mode,
      outputFormat: outputFormat ?? this.outputFormat,
      stripMetadata: stripMetadata ?? this.stripMetadata,
      isBuiltIn: isBuiltIn ?? this.isBuiltIn,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'targetSize': targetSize.toJson(),
        'mode': mode.storageKey,
        'outputFormat': outputFormat.storageKey,
        'stripMetadata': stripMetadata,
        'isBuiltIn': isBuiltIn,
      };

  factory CompressionPreset.fromJson(Map<String, dynamic> json) {
    return CompressionPreset(
      id: json['id'] as String? ?? DateTime.now().microsecondsSinceEpoch.toString(),
      name: json['name'] as String? ?? 'Preset',
      targetSize: TargetSize.fromJson(
        (json['targetSize'] as Map?)?.cast<String, dynamic>() ?? const {},
      ),
      mode: CompressionModeX.fromStorageKey(json['mode'] as String?),
      outputFormat: OutputFormatSelectionX.fromStorageKey(
        json['outputFormat'] as String?,
      ),
      stripMetadata: json['stripMetadata'] as bool? ?? true,
      isBuiltIn: json['isBuiltIn'] as bool? ?? false,
    );
  }

  static List<CompressionPreset> defaults() => const [
        CompressionPreset(
          id: 'preset_50kb',
          name: '50 KB',
          targetSize: TargetSize(value: 50, unit: SizeUnit.kb),
          mode: CompressionMode.strict,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
        CompressionPreset(
          id: 'preset_100kb',
          name: '100 KB',
          targetSize: TargetSize(value: 100, unit: SizeUnit.kb),
          mode: CompressionMode.strict,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
        CompressionPreset(
          id: 'preset_200kb',
          name: '200 KB',
          targetSize: TargetSize(value: 200, unit: SizeUnit.kb),
          mode: CompressionMode.strict,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
        CompressionPreset(
          id: 'preset_500kb',
          name: '500 KB',
          targetSize: TargetSize(value: 500, unit: SizeUnit.kb),
          mode: CompressionMode.strict,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
        CompressionPreset(
          id: 'preset_1mb',
          name: '1 MB',
          targetSize: TargetSize(value: 1, unit: SizeUnit.mb),
          mode: CompressionMode.bestQuality,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
        CompressionPreset(
          id: 'preset_2mb',
          name: '2 MB',
          targetSize: TargetSize(value: 2, unit: SizeUnit.mb),
          mode: CompressionMode.bestQuality,
          outputFormat: OutputFormatSelection.keepOriginal,
          isBuiltIn: true,
        ),
      ];
}
