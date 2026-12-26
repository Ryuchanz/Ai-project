import 'package:flutter/material.dart';

import 'core/theme/app_theme.dart';
import 'domain/entities/app_settings.dart';
import 'presentation/controllers/compressor_controller.dart';
import 'presentation/pages/home_page.dart';

class ImageCompressorApp extends StatefulWidget {
  final CompressorController? controller;
  final bool autoInitialize;

  const ImageCompressorApp({
    super.key,
    this.controller,
    this.autoInitialize = true,
  });

  @override
  State<ImageCompressorApp> createState() => _ImageCompressorAppState();
}

class _ImageCompressorAppState extends State<ImageCompressorApp> {
  late final CompressorController _controller;
  late final bool _ownsController;

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller = widget.controller ?? CompressorController();
    if (widget.autoInitialize) {
      _controller.initialize();
    }
  }

  @override
  void dispose() {
    if (_ownsController) {
      _controller.dispose();
    }
    super.dispose();
  }

  ThemeMode _resolveThemeMode(AppThemePreference pref) {
    switch (pref) {
      case AppThemePreference.system:
        return ThemeMode.system;
      case AppThemePreference.light:
        return ThemeMode.light;
      case AppThemePreference.dark:
        return ThemeMode.dark;
    }
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        return MaterialApp(
          title: 'Image Compressor',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          darkTheme: AppTheme.dark(),
          themeMode: _resolveThemeMode(_controller.settings.themePreference),
          home: HomePage(controller: _controller),
        );
      },
    );
  }
}
