enum CompressionMode {
  /// Output file MUST NOT exceed target size.
  strict,

  /// Prioritize visual quality; warn honestly if target cannot be met cleanly.
  bestQuality,
}

extension CompressionModeX on CompressionMode {
  String get storageKey => name;

  static CompressionMode fromStorageKey(String? key) {
    return CompressionMode.values.firstWhere(
      (e) => e.name == key,
      orElse: () => CompressionMode.strict,
    );
  }
}

enum SizeUnit {
  kb,
  mb,
}

extension SizeUnitX on SizeUnit {
  String get label => this == SizeUnit.kb ? 'KB' : 'MB';

  int get multiplier => this == SizeUnit.kb ? 1024 : 1024 * 1024;

  static SizeUnit fromStorageKey(String? key) {
    return key == 'mb' ? SizeUnit.mb : SizeUnit.kb;
  }
}

class TargetSize {
  final double value;
  final SizeUnit unit;

  const TargetSize({
    required this.value,
    required this.unit,
  });

  int get bytes => (value * unit.multiplier).round();

  String get displayLabel {
    final clean = value == value.roundToDouble()
        ? value.round().toString()
        : value.toStringAsFixed(value < 10 ? 2 : 1).replaceAll(RegExp(r'0+$'), '').replaceAll(RegExp(r'\.$'), '');
    return '$clean ${unit.label}';
  }

  Map<String, dynamic> toJson() => {
        'value': value,
        'unit': unit.name,
      };

  factory TargetSize.fromJson(Map<String, dynamic> json) => TargetSize(
        value: (json['value'] as num?)?.toDouble() ?? 200,
        unit: SizeUnitX.fromStorageKey(json['unit'] as String?),
      );

  @override
  bool operator ==(Object other) =>
      other is TargetSize && other.value == value && other.unit == unit;

  @override
  int get hashCode => Object.hash(value, unit);
}
