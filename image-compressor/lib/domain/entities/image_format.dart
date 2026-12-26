enum ImageFormat {
  jpg,
  png,
  webp,
  heic,
}

extension ImageFormatX on ImageFormat {
  String get label {
    switch (this) {
      case ImageFormat.jpg:
        return 'JPG';
      case ImageFormat.png:
        return 'PNG';
      case ImageFormat.webp:
        return 'WEBP';
      case ImageFormat.heic:
        return 'HEIC';
    }
  }

  String get extension {
    switch (this) {
      case ImageFormat.jpg:
        return 'jpg';
      case ImageFormat.png:
        return 'png';
      case ImageFormat.webp:
        return 'webp';
      case ImageFormat.heic:
        return 'heic';
    }
  }

  bool get supportsTransparency {
    switch (this) {
      case ImageFormat.png:
      case ImageFormat.webp:
      case ImageFormat.heic:
        return true;
      case ImageFormat.jpg:
        return false;
    }
  }

  bool get supportsOutput {
    return this != ImageFormat.heic;
  }

  static List<ImageFormat> get outputFormats => const [
        ImageFormat.jpg,
        ImageFormat.webp,
        ImageFormat.png,
      ];

  static ImageFormat? fromExtension(String ext) {
    final normalized = ext.toLowerCase().replaceFirst('.', '').trim();
    switch (normalized) {
      case 'jpg':
      case 'jpeg':
        return ImageFormat.jpg;
      case 'png':
        return ImageFormat.png;
      case 'webp':
        return ImageFormat.webp;
      case 'heic':
      case 'heif':
        return ImageFormat.heic;
      default:
        return null;
    }
  }
}

enum OutputFormatSelection {
  keepOriginal,
  jpg,
  png,
  webp,
}

extension OutputFormatSelectionX on OutputFormatSelection {
  ImageFormat resolveFor(ImageFormat inputFormat) {
    switch (this) {
      case OutputFormatSelection.keepOriginal:
        if (inputFormat == ImageFormat.heic) {
          // HEIC cannot be encoded directly; default to WEBP to preserve quality & alpha
          return ImageFormat.webp;
        }
        return inputFormat;
      case OutputFormatSelection.jpg:
        return ImageFormat.jpg;
      case OutputFormatSelection.png:
        return ImageFormat.png;
      case OutputFormatSelection.webp:
        return ImageFormat.webp;
    }
  }

  String get storageKey => name;

  static OutputFormatSelection fromStorageKey(String? key) {
    return OutputFormatSelection.values.firstWhere(
      (e) => e.name == key,
      orElse: () => OutputFormatSelection.keepOriginal,
    );
  }
}
