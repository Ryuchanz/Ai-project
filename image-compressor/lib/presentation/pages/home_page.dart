import 'package:flutter/material.dart';
import 'package:path/path.dart' as p;

import '../../core/l10n/app_strings.dart';
import '../../domain/entities/app_settings.dart';
import '../../domain/entities/image_item.dart';
import '../controllers/compressor_controller.dart';
import '../widgets/image_queue_list.dart';
import '../widgets/result_summary_card.dart';
import '../widgets/target_size_panel.dart';
import 'compare_page.dart';
import 'presets_dialog.dart';
import 'settings_dialog.dart';

class HomePage extends StatefulWidget {
  final CompressorController controller;

  const HomePage({super.key, required this.controller});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  int _mobileTabIndex = 0;
  String? _lastShownBanner;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onControllerUpdate);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onControllerUpdate);
    super.dispose();
  }

  void _onControllerUpdate() {
    final msg = widget.controller.lastBannerMessage;
    if (msg != null && msg != _lastShownBanner && mounted) {
      _lastShownBanner = msg;
      final isErr = widget.controller.lastBannerIsError;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).hideCurrentSnackBar();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(msg),
            backgroundColor: isErr ? Theme.of(context).colorScheme.error : null,
            behavior: SnackBarBehavior.floating,
            duration: Duration(seconds: isErr ? 5 : 3),
          ),
        );
        widget.controller.clearBanner();
        _lastShownBanner = null;
      });
    }
  }

  Future<void> _handleStartCompress(AppStrings s) async {
    final c = widget.controller;
    if (c.hasTransparencyLossRisk) {
      final proceed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Row(
            children: [
              const Icon(Icons.warning_amber_rounded, color: Colors.amber),
              const SizedBox(width: 8),
              Expanded(child: Text(s.alphaWarningTitle)),
            ],
          ),
          content: Text(s.alphaWarningBody),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: Text(s.cancel),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: Text(s.proceed),
            ),
          ],
        ),
      );
      if (proceed != true) return;
    }

    await c.startCompression();
  }

  void _openCompare(ImageQueueItem item, AppStrings s) {
    final res = item.result;
    if (res == null || res.outputBytes == null) return;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ComparePage(
          item: item,
          result: res,
          strings: s,
          onSave: () async {
            await widget.controller.saveItem(item.id);
          },
        ),
      ),
    );
  }

  Future<void> _saveWithCustomName(ImageQueueItem item, AppStrings s) async {
    final base = p.basenameWithoutExtension(item.fileName);
    final nameCtrl = TextEditingController(text: '${base}_compressed');
    final customName = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(s.isThai ? 'ตั้งชื่อไฟล์ก่อนบันทึก' : 'Save File As'),
        content: TextField(
          controller: nameCtrl,
          autofocus: true,
          decoration: InputDecoration(
            labelText: s.isThai ? 'ชื่อไฟล์ (ไม่ต้องใส่นามสกุล)' : 'File name (without extension)',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(s.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(nameCtrl.text.trim()),
            child: Text(s.save),
          ),
        ],
      ),
    );
    if (customName != null && customName.isNotEmpty) {
      await widget.controller.saveItem(item.id, customFileName: customName);
    }
  }

  void _openPresets(AppStrings s) {
    showDialog(
      context: context,
      builder: (_) => PresetsDialog(
        controller: widget.controller,
        strings: s,
      ),
    );
  }

  void _openSettings() {
    showDialog(
      context: context,
      builder: (_) => SettingsDialog(controller: widget.controller),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: widget.controller,
      builder: (context, _) {
        final c = widget.controller;
        final s = AppStrings.of(c.settings.language);
        final isDark = Theme.of(context).brightness == Brightness.dark;
        final width = MediaQuery.sizeOf(context).width;
        final isWide = width >= 900;

        return Scaffold(
          appBar: AppBar(
            titleSpacing: 16,
            title: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(
                    color: Theme.of(context)
                        .colorScheme
                        .primary
                        .withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(
                    Icons.photo_size_select_large_rounded,
                    color: Theme.of(context).colorScheme.primary,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.appTitle,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 17,
                        ),
                      ),
                      if (isWide)
                        Text(
                          s.appSubtitle,
                          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                                color: Theme.of(context)
                                    .colorScheme
                                    .onSurfaceVariant,
                              ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            actions: [
              // Quick TH/EN Switch
              TextButton(
                onPressed: c.toggleLanguage,
                child: Text(
                  c.settings.language == AppLanguage.th ? 'TH' : 'EN',
                  style: const TextStyle(fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                tooltip: s.themeLabel,
                onPressed: c.toggleTheme,
                icon: Icon(
                  isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                ),
              ),
              IconButton(
                tooltip: s.presets,
                onPressed: c.isProcessing ? null : () => _openPresets(s),
                icon: const Icon(Icons.tune_rounded),
              ),
              IconButton(
                tooltip: s.settings,
                onPressed: _openSettings,
                icon: const Icon(Icons.settings_outlined),
              ),
              const SizedBox(width: 6),
            ],
          ),
          body: isWide ? _buildDesktopBody(c, s) : _buildMobileBody(c, s),
          bottomNavigationBar: isWide
              ? null
              : NavigationBar(
                  selectedIndex: _mobileTabIndex,
                  onDestinationSelected: (i) =>
                      setState(() => _mobileTabIndex = i),
                  destinations: [
                    NavigationDestination(
                      icon: const Icon(Icons.photo_library_outlined),
                      selectedIcon: const Icon(Icons.photo_library_rounded),
                      label: '${s.tabQueue} (${c.items.length})',
                    ),
                    NavigationDestination(
                      icon: const Icon(Icons.compress_outlined),
                      selectedIcon: const Icon(Icons.compress_rounded),
                      label: s.tabConfig,
                    ),
                  ],
                ),
        );
      },
    );
  }

  Widget _buildDesktopBody(CompressorController c, AppStrings s) {
    final selected = c.selectedItem;
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Left Column: Queue & Drop Zone
          Expanded(
            flex: 5,
            child: ImageQueueList(
              controller: c,
              strings: s,
              onOpenCompare: (item) => _openCompare(item, s),
              onSaveSingle: (item) async {
                await c.saveItem(item.id);
              },
            ),
          ),
          const SizedBox(width: 16),

          // Right Column: Compression Controls + Selected Result Detail
          Expanded(
            flex: 6,
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TargetSizePanel(
                    controller: c,
                    strings: s,
                    onManagePresets: () => _openPresets(s),
                    onStartCompress: () => _handleStartCompress(s),
                    onSaveAll: () async {
                      await c.saveAllCompleted();
                    },
                  ),
                  if (selected != null) ...[
                    const SizedBox(height: 16),
                    ResultSummaryCard(
                      item: selected,
                      strings: s,
                      onCompare: () => _openCompare(selected, s),
                      onSave: () async {
                        await c.saveItem(selected.id);
                      },
                      onSaveAsCustomName: () => _saveWithCustomName(selected, s),
                      onOpenFolder: c.openSavedFolder,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMobileBody(CompressorController c, AppStrings s) {
    final selected = c.selectedItem;

    if (_mobileTabIndex == 0) {
      return Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          children: [
            Expanded(
              child: ImageQueueList(
                controller: c,
                strings: s,
                onOpenCompare: (item) => _openCompare(item, s),
                onSaveSingle: (item) async {
                  await c.saveItem(item.id);
                },
              ),
            ),
            if (selected != null && selected.result != null) ...[
              const SizedBox(height: 10),
              SizedBox(
                height: 230,
                child: SingleChildScrollView(
                  child: ResultSummaryCard(
                    item: selected,
                    strings: s,
                    onCompare: () => _openCompare(selected, s),
                    onSave: () async {
                      await c.saveItem(selected.id);
                    },
                    onSaveAsCustomName: () => _saveWithCustomName(selected, s),
                    onOpenFolder: c.openSavedFolder,
                  ),
                ),
              ),
            ],
          ],
        ),
      );
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TargetSizePanel(
            controller: c,
            strings: s,
            onManagePresets: () => _openPresets(s),
            onStartCompress: () async {
              await _handleStartCompress(s);
              if (mounted) setState(() => _mobileTabIndex = 0);
            },
            onSaveAll: () async {
              await c.saveAllCompleted();
            },
          ),
          if (selected != null) ...[
            const SizedBox(height: 12),
            ResultSummaryCard(
              item: selected,
              strings: s,
              onCompare: () => _openCompare(selected, s),
              onSave: () async {
                await c.saveItem(selected.id);
              },
              onSaveAsCustomName: () => _saveWithCustomName(selected, s),
              onOpenFolder: c.openSavedFolder,
            ),
          ],
        ],
      ),
    );
  }
}
