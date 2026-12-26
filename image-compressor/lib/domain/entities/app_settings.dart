enum ExportNamingMode {
  appendCompressed,
  keepOriginalName,
  customName,
}

extension ExportNamingModeX on ExportNamingMode {
  static ExportNamingMode fromStorageKey(String? key) {
    return ExportNamingMode.values.firstWhere(
      (e) => e.name == key,
      orElse: () => ExportNamingMode.appendCompressed,
    );
  }
}

enum AppLanguage {
  th,
  en,
}

enum AppThemePreference {
  system,
  light,
  dark,
}

class AppSettings {
  final AppLanguage language;
  final AppThemePreference themePreference;
  final bool stripMetadataByDefault;
  final ExportNamingMode namingMode;
  final String customNamePattern;
  final String? defaultOutputDirectory;

  const AppSettings({
    this.language = AppLanguage.th,
    this.themePreference = AppThemePreference.dark,
    this.stripMetadataByDefault = true,
    this.namingMode = ExportNamingMode.appendCompressed,
    this.customNamePattern = '{name}_compressed',
    this.defaultOutputDirectory,
  });

  AppSettings copyWith({
    AppLanguage? language,
    AppThemePreference? themePreference,
    bool? stripMetadataByDefault,
    ExportNamingMode? namingMode,
    String? customNamePattern,
    String? defaultOutputDirectory,
    bool clearOutputDirectory = false,
  }) {
    return AppSettings(
      language: language ?? this.language,
      themePreference: themePreference ?? this.themePreference,
      stripMetadataByDefault:
          stripMetadataByDefault ?? this.stripMetadataByDefault,
      namingMode: namingMode ?? this.namingMode,
      customNamePattern: customNamePattern ?? this.customNamePattern,
      defaultOutputDirectory: clearOutputDirectory
          ? null
          : (defaultOutputDirectory ?? this.defaultOutputDirectory),
    );
  }
}
