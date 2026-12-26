import '../../domain/entities/app_settings.dart';

class AppStrings {
  final bool isThai;

  const AppStrings(this.isThai);

  factory AppStrings.of(AppLanguage lang) => AppStrings(lang == AppLanguage.th);

  String t(String th, String en) => isThai ? th : en;

  String get appTitle => t('Image Compressor', 'Image Compressor');
  String get appSubtitle => t(
        'บีบอัดรูปภาพตามขนาดเป้าหมาย • ออฟไลน์ 100%',
        'Target-Size Image Compressor • 100% Offline',
      );

  // Navigation & Actions
  String get importImages => t('เลือกรูปภาพ', 'Import Images');
  String get dropHintTitle => t(
        'ลากและวางรูปภาพที่นี่ หรือกดเลือกรูป',
        'Drag & drop images here, or click to browse',
      );
  String get dropHintSub => t(
        'รองรับ JPG, PNG, WEBP, HEIC • เลือกได้หลายไฟล์พร้อมกัน',
        'Supports JPG, PNG, WEBP, HEIC • Multi-file batch supported',
      );
  String get clearAll => t('ล้างทั้งหมด', 'Clear All');
  String get startCompress => t('เริ่มบีบอัด', 'Compress');
  String get compressAll => t('บีบอัดทั้งหมด', 'Compress All');
  String get cancel => t('ยกเลิก', 'Cancel');
  String get saveAll => t('บันทึกทั้งหมด', 'Save All');
  String get saveFile => t('บันทึกไฟล์', 'Save File');
  String get compare => t('เปรียบเทียบ', 'Compare');
  String get presets => t('พรีเซ็ต', 'Presets');
  String get settings => t('ตั้งค่า', 'Settings');
  String get close => t('ปิด', 'Close');
  String get save => t('บันทึก', 'Save');
  String get delete => t('ลบ', 'Delete');
  String get edit => t('แก้ไข', 'Edit');
  String get add => t('เพิ่ม', 'Add');
  String get confirm => t('ยืนยัน', 'Confirm');
  String get proceed => t('ดำเนินการต่อ', 'Proceed');

  // Target Size Panel
  String get targetSizeTitle => t('ขนาดไฟล์เป้าหมาย', 'Target File Size');
  String get targetSizeInputHint => t('กรอกขนาด เช่น 200', 'Enter size e.g. 200');
  String get invalidTargetSize => t('กรุณากรอกขนาดมากกว่า 0', 'Enter a size greater than 0');
  String get compressionModeTitle => t('โหมดการบีบอัด', 'Compression Mode');
  String get strictModeTitle => t('Strict Mode (ห้ามเกินเป้าหมาย)', 'Strict Mode (Never Exceed)');
  String get strictModeDesc => t(
        'ไฟล์ผลลัพธ์ต้องไม่เกินขนาดเป้าหมายที่กำหนด หากทำไม่ได้โดยไม่ลดความละเอียดจะแจ้งเตือนตามจริง',
        'Output will never exceed target size. Honestly alerts if impossible without resizing.',
      );
  String get bestQualityModeTitle => t('Best Quality Mode (เน้นคุณภาพสูงสุด)', 'Best Quality Mode');
  String get bestQualityModeDesc => t(
        'รักษาความคมชัดและรายละเอียดให้ดีที่สุด ยอมให้เกินเป้าได้พร้อมแจ้งเตือนหากต้องลดคุณภาพมากเกินไป',
        'Preserves visual quality; warns honestly if target cannot be reached without severe loss.',
      );

  // Output format & metadata
  String get outputFormatTitle => t('รูปแบบไฟล์ผลลัพธ์', 'Output Format');
  String get keepOriginalFormat => t('คงนามสกุลเดิม', 'Keep Original');
  String get stripMetadataTitle => t('ลบข้อมูล EXIF / Metadata', 'Strip EXIF / Metadata');
  String get stripMetadataDesc => t(
        'ลบข้อมูลกล้อง GPS และข้อมูลส่วนเกินออกโดยอัตโนมัติ (แนะนำ)',
        'Remove camera, GPS, and unnecessary metadata by default (recommended)',
      );
  String get alphaWarningTitle => t('คำเตือนพื้นหลังโปร่งใส', 'Transparency Warning');
  String get alphaWarningBody => t(
        'มีรูปภาพที่มีพื้นหลังโปร่งใส (Alpha Channel) แต่คุณเลือกรูปแบบ JPG ซึ่งไม่รองรับความโปร่งใส พื้นหลังโปร่งใสจะถูกแทนที่ด้วยสีขาว\n\nหากต้องการเก็บพื้นหลังใส แนะนำให้เลือก PNG หรือ WEBP',
        'One or more images contain transparency (Alpha Channel), but JPG does not support transparency. Transparent pixels will be filled with white.\n\nTo preserve transparency, choose PNG or WEBP instead.',
      );

  // Queue & Results
  String get queueTitle => t('รายการรูปภาพ', 'Image Queue');
  String get emptyQueue => t(
        'ยังไม่มีรูปภาพในรายการ\nเพิ่มรูปเพื่อเริ่มบีบอัดได้เลย',
        'No images in queue yet.\nImport images to start compressing.',
      );
  String get originalSize => t('ขนาดเดิม', 'Original');
  String get newSize => t('ขนาดใหม่', 'Compressed');
  String get reduction => t('ลดลง', 'Reduction');
  String get elapsedTime => t('เวลาที่ใช้', 'Time');
  String get resolution => t('ความละเอียด', 'Resolution');
  String get formatLabel => t('รูปแบบ', 'Format');
  String get qualityMetric => t('คะแนนคุณภาพ', 'Quality');
  String get statusLabel => t('สถานะ', 'Status');
  String get savedAt => t('บันทึกไว้ที่', 'Saved to');
  String get verifiedDisk => t('ตรวจสอบขนาดไฟล์จริงแล้ว', 'Disk size verified');
  String get trialsCount => t('รอบทดลอง', 'Trials');
  String get losslessTag => t('Lossless (ไม่สูญเสียข้อมูล)', 'Lossless');
  String get lossyTag => t('Lossy (มีการบีบอัดแบบสูญเสีย)', 'Lossy');
  String get hasAlphaBadge => t('โปร่งใส', 'Alpha');
  String get hasExifBadge => t('มี EXIF', 'EXIF');
  String get noResizeBadge => t(
        'คงความละเอียดเดิม 100% • ไม่ตัดขอบ • ไม่ย่อขนาดภาพ',
        'Original resolution preserved 100% • No resize • No crop',
      );

  // Status labels
  String get statusPending => t('รอประมวลผล', 'Pending');
  String get statusCompressing => t('กำลังค้นหาค่าที่ดีที่สุด...', 'Optimizing...');
  String get statusSuccess => t('สำเร็จตามเป้าหมาย', 'Target Achieved');
  String get statusSuccessWarn => t('สำเร็จ (มีคำเตือนคุณภาพ)', 'Achieved (Quality Warning)');
  String get statusBestQualityExceeded =>
      t('รักษาคุณภาพไว้ได้ (เกินขนาดเป้าหมาย)', 'Quality Kept (Over Target)');
  String get statusNotAchievable =>
      t('ไม่สามารถลดให้ถึงเป้าหมายได้', 'Target Not Achievable');
  String get statusAlreadyUnder => t('ไฟล์เดิมเล็กกว่าเป้าหมายแล้ว', 'Already Under Target');
  String get statusFailed => t('ล้มเหลว', 'Failed');
  String get statusCancelled => t('ยกเลิกแล้ว', 'Cancelled');

  // Compare Screen
  String get compareTitle => t('เปรียบเทียบก่อน / หลัง', 'Before / After Compare');
  String get beforeLabel => t('ต้นฉบับ', 'Original');
  String get afterLabel => t('หลังบีบอัด', 'Compressed');
  String get zoomHint => t(
        'ลากเส้นกลางเพื่อเปรียบเทียบ • ซูม/เลื่อนภาพได้อิสระ',
        'Drag center divider to compare • Pinch/scroll to zoom & pan',
      );
  String get resetZoom => t('รีเซ็ตซูม', 'Reset Zoom');

  // Export & Settings
  String get settingsTitle => t('ตั้งค่าโปรแกรม', 'Settings');
  String get languageLabel => t('ภาษา (Language)', 'Language');
  String get themeLabel => t('ธีมหน้าจอ', 'Appearance');
  String get themeSystem => t('ตามระบบ', 'System');
  String get themeLight => t('สว่าง (Light)', 'Light');
  String get themeDark => t('มืด (Dark)', 'Dark');
  String get exportFolderLabel => t('โฟลเดอร์ปลายทาง', 'Output Directory');
  String get chooseFolder => t('เลือกโฟลเดอร์', 'Choose Folder');
  String get defaultFolderHint => t('โฟลเดอร์เริ่มต้นของแอป (ปลอดภัย ไม่ทับไฟล์เดิม)', 'App default output folder (safe, never overwrites original)');
  String get namingModeLabel => t('การตั้งชื่อไฟล์ผลลัพธ์', 'Output File Naming');
  String get namingAppend => t('เติม _compressed ต่อท้าย (แนะนำ)', 'Append _compressed (Recommended)');
  String get namingOriginal => t('ใช้ชื่อไฟล์เดิม (เปลี่ยนโฟลเดอร์/กันทับอัตโนมัติ)', 'Keep original name (auto-protected from overwrite)');
  String get namingCustom => t('กำหนดรูปแบบชื่อเอง', 'Custom pattern');
  String get customPatternHint => t('ใช้ {name} แทนชื่อไฟล์เดิม เช่น {name}_opt', 'Use {name} for base name, e.g. {name}_opt');
  String get overwriteGuardNote => t(
        'ระบบป้องกันการเขียนทับไฟล์ต้นฉบับเปิดใช้งานตลอดเวลา',
        'Source file overwrite protection is always active.',
      );

  // Presets Dialog
  String get presetsTitle => t('จัดการพรีเซ็ต (Presets)', 'Manage Presets');
  String get addPreset => t('เพิ่มพรีเซ็ตใหม่', 'New Preset');
  String get editPreset => t('แก้ไขพรีเซ็ต', 'Edit Preset');
  String get presetNameLabel => t('ชื่อพรีเซ็ต', 'Preset Name');
  String get presetNameHint => t('เช่น ส่งงานเว็บ 200KB', 'e.g. Web Upload 200KB');
  String get noPresets => t('ยังไม่มีพรีเซ็ต', 'No presets yet');

  // Mobile Tabs
  String get tabQueue => t('รูปภาพ', 'Images');
  String get tabConfig => t('ตั้งค่าบีบอัด', 'Compress');
}
