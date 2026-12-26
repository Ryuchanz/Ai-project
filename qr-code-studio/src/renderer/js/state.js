export const CONTENT_TYPES = [
  'url',
  'text',
  'wifi',
  'vcard',
  'email',
  'phone',
  'location',
  'social'
];

export const SOCIAL_PLATFORMS = [
  { id: 'facebook', label: 'Facebook', prefix: 'https://facebook.com/' },
  { id: 'instagram', label: 'Instagram', prefix: 'https://instagram.com/' },
  { id: 'x', label: 'X (Twitter)', prefix: 'https://x.com/' },
  { id: 'tiktok', label: 'TikTok', prefix: 'https://tiktok.com/@' },
  { id: 'youtube', label: 'YouTube', prefix: 'https://youtube.com/@' },
  { id: 'linkedin', label: 'LinkedIn', prefix: 'https://linkedin.com/in/' },
  { id: 'line', label: 'LINE', prefix: 'https://line.me/ti/p/~' },
  { id: 'github', label: 'GitHub', prefix: 'https://github.com/' },
  { id: 'custom', label: 'Custom', prefix: '' }
];

export function createDefaultContentFields() {
  return {
    url: { url: 'https://example.com' },
    text: { text: '' },
    wifi: { ssid: '', password: '', encryption: 'WPA', hidden: false },
    vcard: {
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      company: '',
      title: '',
      address: '',
      website: ''
    },
    email: { to: '', subject: '', body: '' },
    phone: { mode: 'phone', number: '', message: '' },
    location: { lat: '', lng: '', label: '' },
    social: { platform: 'facebook', urlOrHandle: '' }
  };
}

export function createDefaultDesign(settings = {}) {
  return {
    errorCorrection: settings.defaultErrorCorrection || 'M',
    size: Number(settings.defaultQrSize) || 320,
    margin: settings.defaultMargin != null ? Number(settings.defaultMargin) : 4,
    padding: 16,
    alignment: 'center',
    pattern: {
      moduleShape: 'square',
      moduleScale: 1.0,
      elementStyle: 'standard'
    },
    corners: {
      syncAll: true,
      topLeft: { outerShape: 'square', innerShape: 'square', outerColor: '', innerColor: '' },
      topRight: { outerShape: 'square', innerShape: 'square', outerColor: '', innerColor: '' },
      bottomLeft: { outerShape: 'square', innerShape: 'square', outerColor: '', innerColor: '' }
    },
    colors: {
      fgType: 'solid',
      fgColor: '#0F172A',
      fgColor2: '#2563EB',
      fgGradientAngle: 45,
      fgOpacity: 1,
      bgType: 'solid',
      bgColor: '#FFFFFF',
      bgColor2: '#EFF6FF',
      bgGradientAngle: 135,
      bgOpacity: 1
    },
    layout: {
      bgStyle: 'flat',
      borderWidth: 0,
      borderColor: '#CBD5E1',
      borderRadius: 12,
      borderStyle: 'solid',
      shadowEnabled: false,
      shadowColor: '#0F172A',
      shadowOpacity: 0.16,
      shadowBlur: 20,
      shadowOffsetX: 0,
      shadowOffsetY: 8,
      frameStyle: 'none',
      frameColor: '#2563EB',
      frameText: 'SCAN ME',
      frameTextColor: '#FFFFFF',
      frameFontSize: 18
    },
    logo: {
      dataUrl: '',
      fileName: '',
      size: 0.2,
      offsetX: 0,
      offsetY: 0,
      bgColor: '#FFFFFF',
      bgTransparent: false,
      padding: 6,
      borderWidth: 0,
      borderColor: '#E2E8F0',
      borderRadius: 8,
      excavate: true
    }
  };
}

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function mergeDesignWithDefaults(partial, settings = {}) {
  const base = createDefaultDesign(settings);
  if (!partial || typeof partial !== 'object') return base;
  return {
    ...base,
    ...partial,
    pattern: { ...base.pattern, ...(partial.pattern || {}) },
    corners: {
      syncAll: partial.corners?.syncAll ?? base.corners.syncAll,
      topLeft: { ...base.corners.topLeft, ...(partial.corners?.topLeft || {}) },
      topRight: { ...base.corners.topRight, ...(partial.corners?.topRight || {}) },
      bottomLeft: { ...base.corners.bottomLeft, ...(partial.corners?.bottomLeft || {}) }
    },
    colors: { ...base.colors, ...(partial.colors || {}) },
    layout: { ...base.layout, ...(partial.layout || {}) },
    logo: { ...base.logo, ...(partial.logo || {}) }
  };
}
