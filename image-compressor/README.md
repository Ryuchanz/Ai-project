# Image Compressor — Windows Desktop & Android (.exe / .apk)

โปรแกรมลดขนาดไฟล์รูปภาพแบบ **Offline 100%** ที่สามารถพิมพ์กำหนดขนาดไฟล์เป้าหมายได้เอง (KB / MB) โดยรักษาคุณภาพของภาพให้สูงที่สุดเท่าที่เป็นไปได้ พัฒนาด้วย **Flutter** จาก Source Code ชุดเดียว

---

## ฟีเจอร์หลัก (Features)

- **ทำงานแบบ Offline 100%**: ประมวลผลทั้งหมดภายในอุปกรณ์ ไม่มีการอัปโหลดภาพไปยังเซิร์ฟเวอร์
- **รองรับไฟล์นำเข้า**: `JPG / JPEG`, `PNG`, `WEBP`, `HEIC` (รองรับการเลือกหลายไฟล์พร้อมกัน, Batch Processing และ Drag & Drop บน Windows รวมถึงลากวางทั้งโฟลเดอร์)
- **กำหนดขนาดไฟล์เป้าหมายได้เอง**: มี Preset ยอดนิยม (`50 KB`, `100 KB`, `200 KB`, `500 KB`, `1 MB`, `2 MB`) พร้อมช่องกรอกตัวเลขเองได้ทั้งหน่วย `KB` และ `MB`
- **2 โหมดการบีบอัด**:
  - **Strict Mode**: บังคับให้ไฟล์ผลลัพธ์ต้องไม่เกินขนาดเป้าหมายที่กำหนด หากไม่สามารถทำได้โดยไม่ปรับลด Resolution จะแจ้งเตือนตามจริงทันที
  - **Best Quality Mode**: รักษาคุณภาพของภาพให้อยู่ในเกณฑ์ดี และแจ้งเตือนตามจริงหากไฟล์ยังคงมีขนาดเกินเป้าหมาย
- **Advanced Optimization Engine**:
  - ใช้ **Binary Search** ค้นหาค่า Quality / Quantization ที่สูงที่สุดที่ลงขนาดเป้าหมาย
  - ถอดรหัสต้นฉบับเพียงครั้งเดียว และทดลองบีบอัดจากภาพต้นฉบับทุกครั้ง (ไม่บีบอัดซ้ำจากไฟล์ที่ถูกบีบแล้ว)
  - **ไม่ปรับลด Resolution / ไม่ตัดขอบ / ไม่เปลี่ยนอัตราส่วนภาพโดยอัตโนมัติ**
  - คำนวณค่าคุณภาพจริง **PSNR (dB)** และ **Windowed SSIM** เปรียบเทียบกับต้นฉบับ
- **แปลงนามสกุลไฟล์ & รักษาความโปร่งใส**: แปลงระหว่าง `JPG`, `PNG`, `WEBP` และแปลง `HEIC` เป็น `JPG / WEBP` พร้อมแจ้งเตือนก่อนแปลงรูปที่มีพื้นหลังโปร่งใสไปยัง `JPG`
- **Metadata Manager**: ตรวจสอบและลบข้อมูล `EXIF / GPS` ส่วนเกินโดยค่าเริ่มต้นเพื่อประหยัดพื้นที่และความเป็นส่วนตัว
- **Before / After Compare View**: หน้าจอเปรียบเทียบแบบลากเส้นกลาง (Slider) พร้อมซูมได้สูงสุด 8x และเลื่อนดูรายละเอียด
- **Preset System & Settings**: เพิ่ม/แก้ไข/ลบ Preset ได้อิสระ, รองรับ **ภาษาไทย / English**, **Dark Mode / Light Mode / System**, เลือกโฟลเดอร์ปลายทาง, ตั้งชื่อไฟล์ผลลัพธ์ และมีระบบป้องกันการเขียนทับไฟล์ต้นฉบับ + ตรวจสอบขนาดไฟล์จริงหลังบันทึกทุกครั้ง

---

## โครงสร้างโปรเจกต์ (Architecture)

```text
image_compressor/
├── lib/
│   ├── core/
│   │   ├── l10n/                 # ระบบภาษาไทย / อังกฤษ (AppStrings)
│   │   ├── theme/                # Material 3 Light & Dark Theme
│   │   └── utils/                # ตัวช่วยแปลงหน่วยขนาดไฟล์, เวลา, PSNR/SSIM
│   ├── domain/entities/          # Data models: ImageFormat, TargetSize, Preset, Result, Settings
│   ├── services/
│   │   ├── codec/                # Native Codec Bridge (Windows FFI + Android MethodChannel)
│   │   ├── engine/               # ImageAnalyzer, ProcessingEngine, CompressionOptimizer, QualityMetrics, MetadataManager, FormatConverter
│   │   ├── managers/             # ImageImportManager, BatchProcessor (Isolate), PresetManager, FileExportManager, SettingsManager
│   │   └── platform/             # Native OS dialogs, Drag & Drop, SAF Storage Bridge
│   └── presentation/
│       ├── controllers/          # CompressorController (State Management)
│       ├── pages/                # HomePage, ComparePage, PresetsDialog, SettingsDialog
│       └── widgets/              # TargetSizePanel, ImageQueueList, ResultSummaryCard, BeforeAfterSlider
├── windows/
│   ├── native_codec/             # C++ DLL (native_codec.dll) เชื่อม Google libwebp 1.6.0 + Windows WIC (HEIC)
│   ├── third_party/libwebp/      # Official Google libwebp 1.6.0 SDK (Windows x64)
│   └── runner/                   # Win32 IFileOpenDialog + WM_DROPFILES Drag & Drop
├── android/
│   └── app/src/main/kotlin/.../MainActivity.kt # Android ImageDecoder (HEIC) + Bitmap.compress (WebP/JPEG) + SAF
└── test/                         # Unit Tests & Widget Tests
```

---

## รายการ Dependencies

### Dart / Flutter Packages (`pubspec.yaml`)
| Package | Version | หน้าที่ |
|---|---|---|
| `image` | `^4.14.0` | ถอดรหัส/เข้ารหัส JPEG (YUV 4:4:4 & 4:2:0), PNG (Lossless & Octree Palette Quantization), Orientation Baking |
| `exif` | `^3.3.0` | ตรวจสอบข้อมูล EXIF / GPS / Camera metadata ในไฟล์ต้นฉบับ |
| `path` | `^1.9.1` | จัดการ Path และนามสกุลไฟล์แบบ Cross-platform |
| `cupertino_icons` | `^1.0.8` | ไอคอนเสริมของ Flutter |

### Native Libraries & OS Codecs (Zero Cloud / Zero External Plugins)
- **Windows Desktop**:
  - **Google `libwebp` 1.6.0** (`windows/third_party/libwebp`) ผ่าน `native_codec.dll` (`dart:ffi`) สำหรับเข้ารหัส/ถอดรหัส WebP (Lossy Sharp-YUV + Alpha & Lossless)
  - **Windows Imaging Component (`windowscodecs.lib`)** สำหรับถอดรหัสไฟล์ `HEIC` (ต้องมี Microsoft HEIF Image Extensions บน Windows)
  - **Win32 `IFileOpenDialog` + `WM_DROPFILES`** สำหรับเปิดไฟล์/โฟลเดอร์และลากวาง
- **Android Mobile**:
  - **Android `ImageDecoder` / `BitmapFactory`** (ในตัว Android OS) สำหรับถอดรหัส `HEIC` (Android 9+) และภาพทุกชนิด
  - **Android `Bitmap.compress`** สำหรับเข้ารหัส `WebP` (Lossy + Alpha / Lossless) และ `JPEG` แบบ Hardware-accelerated
  - **Android Storage Access Framework (`ACTION_OPEN_DOCUMENT` / `ACTION_OPEN_DOCUMENT_TREE`)** + `MediaScannerConnection`

---

## คู่มือการใช้งาน (User Guide)

1. **นำเข้ารูปภาพ**:
   - **Windows**: ลากไฟล์รูปหรือทั้งโฟลเดอร์วางลงในหน้าต่างโปรแกรม หรือกดปุ่ม **เลือกรูปภาพ**
   - **Android**: กดปุ่ม **เลือกรูปภาพ** แล้วเลือกภาพได้ทีละหลายไฟล์พร้อมกัน
2. **กำหนดขนาดเป้าหมายและโหมด**:
   - เลือกจากปุ่ม Preset (`50 KB` – `2 MB`) หรือพิมพ์ตัวเลขเองและเลือกหน่วย `KB` / `MB`
   - เลือก **Strict Mode** (ห้ามเกินเป้า) หรือ **Best Quality Mode** (เน้นความคมชัด)
   - เลือกรูปแบบไฟล์ผลลัพธ์ (`คงนามสกุลเดิม`, `JPG`, `WEBP`, `PNG`) หากมีรูปโปร่งใสและเลือก `JPG` ระบบจะแจ้งเตือนก่อนเสมอ
3. **เริ่มบีบอัด**:
   - กด **เริ่มบีบอัด / บีบอัดทั้งหมด** สามารถดู Progress แบบเรียลไทม์และกด **ยกเลิก** ได้ทันที
4. **เปรียบเทียบและบันทึก**:
   - กดปุ่ม **เปรียบเทียบ** เพื่อเปิดหน้าจอ Before/After Slider ซูมดูความละเอียด พร้อมดูค่า `PSNR`, `SSIM`, ขนาดเดิม-ใหม่ และ % ที่ลดลง
   - กด **บันทึกไฟล์** หรือ **บันทึกทั้งหมด** ระบบจะบันทึกโดยไม่เขียนทับต้นฉบับและตรวจสอบขนาดไฟล์จริงบนดิสก์ทุกครั้ง

---

## วิธี Build โปรแกรมใหม่ (Build Instructions)

### ข้อกำหนดเครื่องสำหรับ Build
- **Flutter SDK** `3.24+` (ทดสอบด้วย Flutter `3.50.4`)
- **Windows Desktop Build**: Visual Studio 2022/2026 พร้อม workload *Desktop development with C++* และ CMake
- **Android APK Build**: JDK 17 และ Android SDK (Platform 35/36, Build-Tools 35/36)

### 1. ติดตั้ง Dependencies และรัน Tests
```powershell
flutter pub get
flutter analyze
flutter test
```

### 2. Build Windows Application (`.exe`)
```powershell
flutter build windows --release
```
ไฟล์โปรแกรมพร้อมใช้งานจะอยู่ที่:
`build\windows\x64\runner\Release\` (ประกอบด้วย `image_compressor.exe`, `native_codec.dll`, `flutter_windows.dll` และโฟลเดอร์ `data\`)

### 3. Build Android Application (`.apk`)
```powershell
flutter build apk --release
```
ไฟล์ติดตั้ง Android APK จะอยู่ที่:
`build\app\outputs\flutter-apk\app-release.apk`

---

## ข้อจำกัดที่แจ้งตามตรง (Format Limitations)

- **PNG**: รูปถ่ายที่มีรายละเอียดสีสูงจะมีขนาดใหญ่ในรูปแบบ Lossless PNG แม้ใช้การบีบอัดสูงสุด (Level 9) ระบบจะใช้ Palette Quantization (ซึ่งเป็น Lossy และจะแสดงป้าย `Lossy` ตามจริง) หากยังไม่ถึงเป้าหมาย แนะนำให้เปลี่ยนเป็น `WEBP` (รองรับพื้นหลังใสและขนาดเล็กกว่ามาก)
- **HEIC บน Windows**: ต้องติดตั้งส่วนขยายฟรี **HEIF Image Extensions** จาก Microsoft Store เพื่อให้ Windows WIC อ่านไฟล์ HEIC ได้ (บน Android 9+ รองรับในตัวทันที)
- **ไม่ปรับลด Resolution โดยอัตโนมัติ**: หากตั้งเป้าหมายเล็กมากจนเกินขีดจำกัดของ Codec สำหรับความละเอียดภาพนั้น ระบบจะแจ้งเตือนตามจริงว่าไม่สามารถบรรลุเป้าหมายได้
