<div align="center">

<img src="assets/icon.png" alt="QR Code Studio Logo" width="96" height="96" />

# QR Code Studio

**โปรแกรมเดสก์ท็อปสำหรับสร้าง ออกแบบ ตรวจสอบคุณภาพ สแกน และจัดการ QR Code แบบออฟไลน์ 100%**
*Professional Offline QR Code Creation, Design, Validation & Batch Management Desktop Application for Windows 10 / 11*

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-0078D6?style=for-the-badge&logo=windows)](#ดาวน์โหลดโปรแกรม-download)
[![Electron](https://img.shields.io/badge/Electron-35-47848F?style=for-the-badge&logo=electron)](#เทคโนโลยีที่ใช้-tech-stack)
[![Offline](https://img.shields.io/badge/Privacy-100%25%20Local%20%26%20Offline-16A34A?style=for-the-badge)](#ความเป็นส่วนตัวและความปลอดภัย)
[![Language](https://img.shields.io/badge/Language-ไทย%20%7C%20English-2563EB?style=for-the-badge)](#การตั้งค่า-settings)
[![License](https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge)](LICENSE)

[**ดาวน์โหลดโปรแกรม (v1.0.0)**](https://github.com/Ryuchanz/qr-code-studio/releases/latest) · [**คุณสมบัติทั้งหมด**](#คุณสมบัติของโปรแกรม-features) · [**คู่มือการใช้งาน**](#วิธีใช้งาน-user-guide) · [**สถาปัตยกรรมระบบ**](#สถาปัตยกรรมและการปรับจูนประสิทธิภาพ)

</div>

---

## ดาวน์โหลดโปรแกรม (Download)

เลือกดาวน์โหลดไฟล์สำหรับ **Windows 10 / Windows 11 (64-bit)** ได้จากหน้า [**GitHub Releases (v1.0.0)**](https://github.com/Ryuchanz/qr-code-studio/releases/latest):

| รูปแบบ | ไฟล์ดาวน์โหลด | รายละเอียด |
| :--- | :--- | :--- |
| **Windows Installer (.exe)** | [`QR-Code-Studio-Setup-1.0.0.exe`](https://github.com/Ryuchanz/qr-code-studio/releases/download/v1.0.0/QR-Code-Studio-Setup-1.0.0.exe) | ตัวติดตั้งมาตรฐาน เลือกโฟลเดอร์ติดตั้งได้ สร้างชอร์ตคัต Start Menu & Desktop และถอนการติดตั้งผ่าน Windows ได้ |
| **Portable Application (.exe)** | [`QR-Code-Studio-Portable-1.0.0.exe`](https://github.com/Ryuchanz/qr-code-studio/releases/download/v1.0.0/QR-Code-Studio-Portable-1.0.0.exe) | ไฟล์เดียวพกพา ดับเบิลคลิกเปิดใช้งานได้ทันทีโดยไม่ต้องติดตั้ง |

> **หมายเหตุ:** โปรแกรมทำงานแบบ **Offline 100%** ไม่ต้องใช้อินเทอร์เน็ต ไม่ต้องสมัครบัญชี และไม่มีการส่งข้อมูลออกนอกเครื่อง

---

## คุณสมบัติของโปรแกรม (Features)

### 1. Quick Start Dashboard
- หน้าเริ่มต้นแบบเรียบง่าย ไม่รกตา เข้าถึงการสร้าง QR Code, สร้างแบบชุด (Bulk Studio), ประวัติ, สแกนเนอร์ และการตั้งค่าได้ทันที

### 2. รองรับข้อมูล QR Code ครบ 8 ประเภท (พร้อมระบบตรวจสอบความถูกต้อง)
1. **Website / URL** — แปลงลิงก์เว็บไซต์ พร้อมเติมโปรโตคอลและตรวจสอบรูปแบบ URL อัตโนมัติ
2. **Plain Text** — ข้อความทั่วไป รองรับภาษาไทย/UTF-8 เต็มรูปแบบ
3. **Wi-Fi** — เชื่อมต่อ Wi-Fi อัตโนมัติ (SSID, รหัสผ่าน, WPA/WEP/Open, Hidden Network)
4. **Contact / vCard 3.0** — นามบัตรดิจิทัล (ชื่อ-นามสกุล, เบอร์โทร, อีเมล, บริษัท, ตำแหน่ง, ที่อยู่, เว็บไซต์)
5. **Email** — ส่งอีเมลพร้อมระบุผู้รับ หัวข้อ และข้อความล่วงหน้า
6. **Phone / SMS** — โทรออกทันที หรือเปิดหน้าส่งข้อความ SMS พร้อมข้อความตั้งต้น
7. **Location** — พิกัด GPS ละติจูด/ลองจิจูด และชื่อสถานที่
8. **Social Media** — รองรับ Facebook, Instagram, X (Twitter), TikTok, YouTube, LinkedIn, LINE, GitHub และ Custom URL

### 3. Professional QR Designer (Real-Time Preview)
ออกแบบและปรับแต่ง QR Code แบบ 2 พาเนล เห็นตัวอย่างเปลี่ยนแปลงทันทีแบบเรียลไทม์:
- **ลวดลายจุด (QR Pattern)**: รูปทรงโมดูล 7 แบบ (Square, Rounded, Extra Rounded, Dots, Classy, Classy Rounded, Diamond), ปรับขนาดจุด (Module Scale) และสไตล์การเชื่อมต่อจุด
- **ปรับแต่งมุมทั้ง 3 ตำแหน่งอิสระ (Corner Position Markers)**: เลือกรูปทรงกรอบนอก (Square, Rounded, Extra Rounded, Circle, Leaf), จุดด้านใน (Square, Rounded, Circle, Diamond) และสีเฉพาะแต่ละมุมได้แยกอิสระหรือซิงค์ทั้ง 3 มุม
- **สีและการไล่เฉด (Colors & Gradients)**: สีเดียว, ไล่เฉดเส้นตรง (Linear) พร้อมปรับองศา, ไล่เฉดวงกลม (Radial), พื้นหลังโปร่งใส และปรับความทึบแสง
- **เลย์เอาต์และกรอบ (Layout & Frame)**: ปรับขนาด QR, Quiet Zone, Padding, การจัดตำแหน่ง, เส้นขอบ (ทึบ/ประ/จุด), เงา (Drop Shadow) และกรอบข้อความ (Simple, Top/Bottom Label, Badge, Speech Bubble)
- **ตัวแก้ไขโลโก้ (Logo Editor)**: อัปโหลด PNG/JPG, ปรับขนาด, ตำแหน่งแกน X/Y, สีพื้นหลัง/โปร่งใส, ขอบ, Padding และเปิดตัวเลือก **เว้นช่องว่างจุด QR ด้านหลังโลโก้ (Excavate)** เพื่อให้อ่านง่ายขึ้น
- **ชุดดีไซน์ส่วนตัว (Branding Controls)**: บันทึกและนำกลับมาใช้ซ้ำได้เองทั้งชุดสี, สไตล์ QR, กรอบ และโลโก้ (ไม่มีเทมเพลตสำเร็จรูปติดมากับโปรแกรม)

### 4. ระบบตรวจสอบคุณภาพและความสามารถในการสแกน (Advanced Quality Validator)
- คำนวณค่าความต่างสี (WCAG Contrast Ratio) และแจ้งเตือนกรณีสีกลับด้าน (Inverted QR)
- ตรวจสอบระยะขอบเงียบ (Quiet Zone), ขนาดโมดูล, ความหนาแน่น (QR Version) และพื้นที่โลโก้เทียบระดับ Error Correction (`L` / `M` / `Q` / `H`)
- **ทดสอบถอดรหัสจริงด้วย `jsQR`** บนภาพตัวอย่าง พร้อมให้คะแนนและคำแนะนำวิธีแก้ไขเชิงปฏิบัติ

### 5. Bulk QR Code Generator (Advanced Batch Studio)
- วางหลายรายการพร้อมกัน หรือ **นำเข้าไฟล์ CSV และ Excel (`.xlsx`, `.xls`)**
- แก้ไขเนื้อหาและชื่อไฟล์ส่งออกได้ตรงในตาราง, ลบรายการซ้ำ, ดูตัวอย่าง และปรับดีไซน์เฉพาะรายการหรือใช้ดีไซน์หลัก/สไตล์ที่บันทึกกับทุกรายการ
- ประมวลผลแบบ Queue/Chunk ไม่ทำให้หน้าจอค้าง รองรับชุดข้อมูลขนาดใหญ่
- ส่งออกรายไฟล์ หรือ **ส่งออกทั้งหมดเป็นไฟล์ ZIP แบบ Streaming** (เลือกได้ทั้ง PNG, JPG, SVG, PDF)

### 6. การส่งออกไฟล์คุณภาพสูง (Export)
- รองรับ **PNG**, **JPG/JPEG** (ปรับคุณภาพได้), **SVG Vector**, **PDF** (เลือกขนาดหน้า A4, A5, Letter, Legal, Square, Fit to QR) และ **ZIP**
- ปรับความละเอียดได้สูงสุด **4096 × 4096 px** และเรียกใช้ **Native Save File Dialog** ของ Windows ทุกครั้ง โดยไม่สร้างไฟล์ซ้ำซ้อน

### 7. QR Scanner ที่ปลอดภัย
- สแกนผ่าน **กล้องเว็บแคม** (เลือกสลับกล้องได้) หรือ **สแกนจากไฟล์ภาพ**
- แยกประเภทข้อมูลที่อ่านได้อัตโนมัติ (URL, Wi-Fi, vCard, Email ฯลฯ) คัดลอกเนื้อหา หรือส่งต่อไปแก้ไขในหน้าสร้าง QR ได้ทันที
- **ไม่เปิดลิงก์อัตโนมัติ** เพื่อป้องกันลิงก์อันตราย

### 8. Smart QR History & การตั้งค่า (Settings)
- **ประวัติในเครื่อง (Local Only)**: ค้นหา กรองตามประเภท/หมวดหมู่/รายการโปรด แก้ไขและสร้าง QR ซ้ำได้ทุกเมื่อ
- **การตั้งค่าครบครัน**: ธีมสว่าง/มืด, ปรับสีหลัก (Accent Color), ความกระชับ UI, สลับภาษา **ไทย / อังกฤษ** ทันที, เปิดพร้อม Windows, จดจำหน้าล่าสุด, ตั้งโฟลเดอร์และค่าเริ่มต้นการส่งออก, ปรับแต่งคีย์ลัด (Keyboard Shortcuts) และล้างข้อมูลภายในเครื่อง

---

## วิธีใช้งาน (User Guide)

1. **สร้าง QR Code เดี่ยว**:
   - ไปที่เมนู **สร้าง QR Code** → เลือกประเภทข้อมูล (เช่น เว็บไซต์/ลิงก์ หรือ Wi-Fi) → กรอกข้อมูล
   - ปรับลวดลาย มุม สี กรอบ หรือใส่โลโก้จากแท็บด้านซ้าย ตัวอย่างและผลตรวจคุณภาพจะอัปเดตทันทีด้านขวา
   - กด **บันทึกลงประวัติ** เพื่อเก็บไว้แก้ไขภายหลัง หรือกด **ส่งออก QR Code** เพื่อเลือกนามสกุลไฟล์และตำแหน่งบันทึก
2. **สร้าง QR Code จำนวนมาก (Bulk)**:
   - ไปที่เมนู **สร้างแบบชุด (Bulk)** → กด **วางหลายรายการ** หรือ **นำเข้า CSV / Excel**
   - ตรวจสอบ/แก้ไขชื่อไฟล์และดีไซน์ในตาราง → กด **สร้าง QR ทั้งหมดที่เลือก** หรือ **ส่งออกที่เลือกเป็น ZIP**
3. **สแกน QR Code**:
   - ไปที่เมนู **สแกน QR Code** → เลือกกล้องแล้วกด **เปิดกล้องสแกน** หรือกด **สแกนจากไฟล์ภาพ**

### คีย์ลัดมาตรฐาน (ปรับแต่งได้ในหน้าตั้งค่า)
| คีย์ลัด | คำสั่ง |
| :--- | :--- |
| `Ctrl + N` | สร้าง QR Code ใหม่ |
| `Ctrl + S` | บันทึกลงประวัติ |
| `Ctrl + E` | เปิดหน้าต่างส่งออกไฟล์ |
| `Ctrl + Shift + R` | รีเซ็ตการออกแบบ |
| `Ctrl + 1` ถึง `Ctrl + 6` | สลับหน้าหลัก / สร้าง QR / Bulk / สแกน / ประวัติ / ตั้งค่า |

---

## สถาปัตยกรรมและการปรับจูนประสิทธิภาพ

```mermaid
flowchart LR
    UI["Renderer Process (HTML5 / CSS3 / Modular JS)"]
    Preload["Secure Preload Bridge (contextIsolation + sandbox)"]
    Main["Electron Main Process (Node.js)"]
    Engine["Custom QR Canvas2D & SVG Engine + jsQR Validator"]
    Store["Local JSON Atomic Storage (userData)"]
    IO["Lazy-Loaded Exporters (PDFKit / Archiver) & Importers (XLSX / PapaParse)"]

    UI --> Engine
    UI <--> Preload
    Preload <--> Main
    Main --> Store
    Main --> IO
```

### ความเป็นส่วนตัวและความปลอดภัย
- **Local-Only Architecture**: ไม่มีบัญชีผู้ใช้ ไม่มีคลาวด์ ไม่มี Telemetry ไม่มีการเชื่อมต่อภายนอก (`connect-src 'none'` ใน CSP)
- **Electron Security Hardening**: เปิดใช้งาน `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, ป้องกันการเปิดหน้าต่าง/ลิงก์ภายนอก และจำกัดสิทธิ์เฉพาะกล้องเว็บแคมเมื่อผู้ใช้สั่งเปิดเท่านั้น

### การปรับจูนการใช้หน่วยความจำ (RAM Optimization)
- ปิด GPU Process สำหรับงาน 2D Canvas, จำกัด V8 Heap (`--max-old-space-size=96 --optimize-for-size`), ปิด HTTP/Disk Cache และ Spare Renderer
- **Lazy-load** โมดูลขนาดใหญ่ฝั่ง Main Process (`xlsx`, `pdfkit`, `archiver`, `papaparse`) โหลดเฉพาะเมื่อใช้งานจริง
- คืนหน่วยความจำ `<canvas>` ทันทีหลัง Export/เปลี่ยนหน้า และใช้ `IntersectionObserver` วาด thumbnail ประวัติเฉพาะส่วนที่มองเห็น
- ลด Private Memory จาก **327.8 MB → 146.8 MB (-55%)**

---

## เทคโนโลยีที่ใช้ (Tech Stack)

- **Desktop Framework**: Electron 35, Node.js
- **Frontend**: Vanilla HTML5, CSS3 (Design Tokens + Light/Dark Theme), Modular ES JavaScript + esbuild
- **QR & Media**: `qrcode` (Matrix Generation + Custom Canvas2D/SVG Renderer), `jsqr` (Webcam & Quality Self-Decode)
- **Export & Import**: `pdfkit` (Offline PDF), `archiver` (Streaming ZIP), `xlsx` (Excel), `papaparse` (CSV)
- **Packaging**: `electron-builder` (NSIS Installer & Portable `.exe`)

---

## การติดตั้งและพัฒนาจาก Source Code (Development)

ต้องมี [Node.js](https://nodejs.org/) v18 ขึ้นไป:

```bash
# 1. โคลนโปรเจกต์
git clone https://github.com/Ryuchanz/qr-code-studio.git
cd qr-code-studio

# 2. ติดตั้ง Dependencies
npm install

# 3. รันโปรแกรมในโหมดพัฒนา
npm start
```

### สคริปต์ทดสอบและบิลด์ไฟล์ติดตั้ง

```bash
npm run test:core   # รันชุดทดสอบอัตโนมัติ (Encoders, SVG, Validator, Storage, PDF/ZIP, CSV/Excel)
npm run build:win   # บิลด์ทั้ง Windows Installer (.exe) และ Portable (.exe) ลงโฟลเดอร์ dist/
```

---

## โครงสร้างโปรเจกต์

```text
qr-code-studio/
├── assets/                   # ไอคอนโปรแกรม (.png, .ico)
├── scripts/                  # สคริปต์สร้างไอคอน, บันเดิล renderer, ชุดทดสอบ core & smoke test
├── src/
│   ├── main/                 # Electron Main Process (main, ipc-handlers, storage, exporter, importer)
│   ├── preload/              # ContextBridge Preload API
│   └── renderer/
│       ├── index.html        # โครงสร้าง HTML5 + Strict CSP
│       ├── styles/           # variables, base, layout, components, views
│       └── js/               # app, i18n (TH/EN), qr-encoder, qr-renderer, qr-validator, views/*
├── package.json
├── LICENSE
└── README.md
```

---

## License

เผยแพร่ภายใต้สัญญาอนุญาต [MIT License](LICENSE)
