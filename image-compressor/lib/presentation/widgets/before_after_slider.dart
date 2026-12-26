import 'dart:typed_data';

import 'package:flutter/material.dart';

class BeforeAfterSlider extends StatefulWidget {
  final Uint8List beforeBytes;
  final Uint8List afterBytes;
  final String beforeLabel;
  final String afterLabel;
  final TransformationController transformationController;

  const BeforeAfterSlider({
    super.key,
    required this.beforeBytes,
    required this.afterBytes,
    required this.beforeLabel,
    required this.afterLabel,
    required this.transformationController,
  });

  @override
  State<BeforeAfterSlider> createState() => _BeforeAfterSliderState();
}

class _BeforeAfterSliderState extends State<BeforeAfterSlider> {
  double _splitFraction = 0.5;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        final height = constraints.maxHeight;
        final dividerX = width * _splitFraction;

        return Stack(
          fit: StackFit.expand,
          children: [
            // Checkered transparency backdrop so PNG/WebP alpha is clearly visible
            CustomPaint(
              painter: _CheckerboardPainter(
                light: theme.brightness == Brightness.dark
                    ? const Color(0xFF1E293B)
                    : const Color(0xFFE2E8F0),
                dark: theme.brightness == Brightness.dark
                    ? const Color(0xFF0F172A)
                    : const Color(0xFFCBD5E1),
              ),
            ),

            // Interactive zoom/pan canvas synchronizing Before & After layers
            InteractiveViewer(
              transformationController: widget.transformationController,
              minScale: 0.5,
              maxScale: 8.0,
              boundaryMargin: const EdgeInsets.all(200),
              child: SizedBox(
                width: width,
                height: height,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    // Right layer: Compressed (After)
                    Image.memory(
                      widget.afterBytes,
                      fit: BoxFit.contain,
                      gaplessPlayback: true,
                      filterQuality: FilterQuality.medium,
                    ),
                    // Left clipped layer: Original (Before)
                    ClipRect(
                      clipper: _LeftClipper(_splitFraction),
                      child: Image.memory(
                        widget.beforeBytes,
                        fit: BoxFit.contain,
                        gaplessPlayback: true,
                        filterQuality: FilterQuality.medium,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Labels
            Positioned(
              top: 12,
              left: 12,
              child: _PillBadge(
                text: widget.beforeLabel,
                color: Colors.black.withValues(alpha: 0.72),
              ),
            ),
            Positioned(
              top: 12,
              right: 12,
              child: _PillBadge(
                text: widget.afterLabel,
                color: theme.colorScheme.primary.withValues(alpha: 0.90),
              ),
            ),

            // Vertical divider line + draggable handle
            Positioned(
              left: (dividerX - 20).clamp(0.0, (width - 40).clamp(0.0, width)),
              top: 0,
              bottom: 0,
              width: 40,
              child: MouseRegion(
                cursor: SystemMouseCursors.resizeLeftRight,
                child: GestureDetector(
                  behavior: HitTestBehavior.translucent,
                  onHorizontalDragUpdate: (details) {
                    if (width <= 0) return;
                    setState(() {
                      _splitFraction =
                          (_splitFraction + details.delta.dx / width)
                              .clamp(0.02, 0.98);
                    });
                  },
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      Container(
                        width: 2.5,
                        color: Colors.white,
                      ),
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primary,
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 2),
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black45,
                              blurRadius: 8,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.compare_arrows_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _LeftClipper extends CustomClipper<Rect> {
  final double fraction;

  _LeftClipper(this.fraction);

  @override
  Rect getClip(Size size) {
    return Rect.fromLTWH(0, 0, size.width * fraction, size.height);
  }

  @override
  bool shouldReclip(_LeftClipper oldClipper) => oldClipper.fraction != fraction;
}

class _PillBadge extends StatelessWidget {
  final String text;
  final Color color;

  const _PillBadge({required this.text, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _CheckerboardPainter extends CustomPainter {
  final Color light;
  final Color dark;

  const _CheckerboardPainter({required this.light, required this.dark});

  @override
  void paint(Canvas canvas, Size size) {
    const double cell = 14;
    final paintLight = Paint()..color = light;
    final paintDark = Paint()..color = dark;
    canvas.drawRect(Offset.zero & size, paintLight);
    for (double y = 0; y < size.height; y += cell) {
      final int row = (y / cell).floor();
      for (double x = (row.isOdd ? cell : 0); x < size.width; x += cell * 2) {
        canvas.drawRect(Rect.fromLTWH(x, y, cell, cell), paintDark);
      }
    }
  }

  @override
  bool shouldRepaint(_CheckerboardPainter oldDelegate) =>
      oldDelegate.light != light || oldDelegate.dark != dark;
}
