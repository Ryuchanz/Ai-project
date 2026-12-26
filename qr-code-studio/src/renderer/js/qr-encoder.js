import { SOCIAL_PLATFORMS } from './state.js';

function escapeWifi(val) {
  return String(val || '').replace(/([\\;,:"])/g, '\\$1');
}

function escapeVCard(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function cleanFileSlug(text, fallback = 'qr-code') {
  const cleaned = String(text || '')
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function encodeContent(type, fields = {}) {
  const errors = [];

  switch (type) {
    case 'url': {
      let raw = String(fields.url || '').trim();
      if (!raw) {
        errors.push('errUrlRequired');
        return { valid: false, data: '', errors, suggestedFilename: 'url-qr', summary: '' };
      }
      if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(raw)) {
        raw = `https://${raw}`;
      }
      try {
        const parsed = new URL(raw);
        if (!parsed.hostname || !parsed.hostname.includes('.')) {
          if (parsed.hostname !== 'localhost') {
            errors.push('errUrlInvalid');
          }
        }
      } catch {
        errors.push('errUrlInvalid');
      }
      return {
        valid: errors.length === 0,
        data: raw,
        errors,
        suggestedFilename: cleanFileSlug(raw, 'website-qr'),
        summary: raw
      };
    }

    case 'text': {
      const text = String(fields.text || '');
      if (!text.trim()) {
        errors.push('errTextRequired');
      } else if (text.length > 2900) {
        errors.push('errTextTooLong');
      }
      return {
        valid: errors.length === 0,
        data: text,
        errors,
        suggestedFilename: cleanFileSlug(text.slice(0, 30), 'text-qr'),
        summary: text.slice(0, 80)
      };
    }

    case 'wifi': {
      const ssid = String(fields.ssid || '').trim();
      const encryption = fields.encryption || 'WPA';
      const password = String(fields.password || '');
      const hidden = Boolean(fields.hidden);

      if (!ssid) errors.push('errWifiSsidRequired');
      if (encryption !== 'nopass' && !password) errors.push('errWifiPassRequired');

      const data = `WIFI:T:${encryption};S:${escapeWifi(ssid)};P:${encryption === 'nopass' ? '' : escapeWifi(password)};H:${hidden ? 'true' : 'false'};;`;
      return {
        valid: errors.length === 0,
        data,
        errors,
        suggestedFilename: cleanFileSlug(`wifi-${ssid}`, 'wifi-qr'),
        summary: `Wi-Fi: ${ssid} (${encryption})`
      };
    }

    case 'vcard': {
      const first = String(fields.firstName || '').trim();
      const last = String(fields.lastName || '').trim();
      const phone = String(fields.phone || '').trim();
      const email = String(fields.email || '').trim();
      const company = String(fields.company || '').trim();
      const title = String(fields.title || '').trim();
      const address = String(fields.address || '').trim();
      const website = String(fields.website || '').trim();

      if (!first && !last && !company) {
        errors.push('errVcardNameRequired');
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push('errEmailInvalid');
      }

      const fullName = [first, last].filter(Boolean).join(' ') || company;
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
        `FN:${escapeVCard(fullName)}`
      ];
      if (company) lines.push(`ORG:${escapeVCard(company)}`);
      if (title) lines.push(`TITLE:${escapeVCard(title)}`);
      if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
      if (email) lines.push(`EMAIL:${email}`);
      if (address) lines.push(`ADR;TYPE=WORK:;;${escapeVCard(address)};;;;`);
      if (website) {
        const cleanWeb = /^https?:\/\//i.test(website) ? website : `https://${website}`;
        lines.push(`URL:${cleanWeb}`);
      }
      lines.push('END:VCARD');

      return {
        valid: errors.length === 0,
        data: lines.join('\r\n'),
        errors,
        suggestedFilename: cleanFileSlug(`contact-${fullName}`, 'vcard-qr'),
        summary: fullName
      };
    }

    case 'email': {
      const to = String(fields.to || '').trim();
      const subject = String(fields.subject || '').trim();
      const body = String(fields.body || '').trim();

      if (!to) {
        errors.push('errEmailRequired');
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        errors.push('errEmailInvalid');
      }

      const params = [];
      if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
      if (body) params.push(`body=${encodeURIComponent(body)}`);
      const data = `mailto:${to}${params.length ? '?' + params.join('&') : ''}`;

      return {
        valid: errors.length === 0,
        data,
        errors,
        suggestedFilename: cleanFileSlug(`email-${to}`, 'email-qr'),
        summary: to
      };
    }

    case 'phone': {
      const mode = fields.mode === 'sms' ? 'sms' : 'phone';
      const rawNum = String(fields.number || '').trim();
      const cleanNum = rawNum.replace(/[^\d+]/g, '');
      const message = String(fields.message || '').trim();

      if (!cleanNum || cleanNum.length < 3) {
        errors.push('errPhoneInvalid');
      }

      const data = mode === 'sms'
        ? `SMSTO:${cleanNum}:${message}`
        : `tel:${cleanNum}`;

      return {
        valid: errors.length === 0,
        data,
        errors,
        suggestedFilename: cleanFileSlug(`${mode}-${cleanNum}`, `${mode}-qr`),
        summary: mode === 'sms' ? `SMS: ${cleanNum}` : `Tel: ${cleanNum}`
      };
    }

    case 'location': {
      const latStr = String(fields.lat ?? '').trim();
      const lngStr = String(fields.lng ?? '').trim();
      const label = String(fields.label || '').trim();

      const lat = Number(latStr);
      const lng = Number(lngStr);

      if (latStr === '' || Number.isNaN(lat) || lat < -90 || lat > 90) {
        errors.push('errLatInvalid');
      }
      if (lngStr === '' || Number.isNaN(lng) || lng < -180 || lng > 180) {
        errors.push('errLngInvalid');
      }

      const data = label
        ? `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`
        : `geo:${lat},${lng}`;

      return {
        valid: errors.length === 0,
        data,
        errors,
        suggestedFilename: cleanFileSlug(label || `geo-${lat}-${lng}`, 'location-qr'),
        summary: label ? `${label} (${lat}, ${lng})` : `${lat}, ${lng}`
      };
    }

    case 'social': {
      const platformId = fields.platform || 'facebook';
      const platform = SOCIAL_PLATFORMS.find((p) => p.id === platformId) || SOCIAL_PLATFORMS[0];
      const input = String(fields.urlOrHandle || '').trim();

      if (!input) {
        errors.push('errSocialRequired');
        return { valid: false, data: '', errors, suggestedFilename: `${platformId}-qr`, summary: '' };
      }

      let finalUrl;
      if (/^https?:\/\//i.test(input)) {
        finalUrl = input;
      } else if (platform.id === 'custom') {
        finalUrl = `https://${input}`;
      } else {
        const cleanHandle = input.replace(/^@+/, '').replace(/^\/+/, '');
        finalUrl = `${platform.prefix}${cleanHandle}`;
      }

      try {
        new URL(finalUrl);
      } catch {
        errors.push('errUrlInvalid');
      }

      return {
        valid: errors.length === 0,
        data: finalUrl,
        errors,
        suggestedFilename: cleanFileSlug(`${platform.id}-${input}`, 'social-qr'),
        summary: `${platform.label}: ${finalUrl}`
      };
    }

    default:
      return { valid: false, data: '', errors: ['errUnknownType'], suggestedFilename: 'qr-code', summary: '' };
  }
}

/**
 * Classifies a raw decoded QR string for the Scanner and Bulk auto-detection.
 */
export function detectDecodedContent(raw) {
  const text = String(raw || '').trim();
  if (!text) {
    return { type: 'text', details: [] };
  }

  if (/^WIFI:/i.test(text)) {
    const getTag = (tag) => {
      const m = text.match(new RegExp(`${tag}:((?:\\\\.|[^;])*)`, 'i'));
      return m ? m[1].replace(/\\(.)/g, '$1') : '';
    };
    return {
      type: 'wifi',
      details: [
        { key: 'SSID', value: getTag('S') },
        { key: 'Encryption', value: getTag('T') || 'nopass' },
        { key: 'Password', value: getTag('P') || '-' },
        { key: 'Hidden', value: getTag('H') === 'true' ? 'Yes' : 'No' }
      ]
    };
  }

  if (/^BEGIN:VCARD/i.test(text)) {
    const extract = (prefix) => {
      const m = text.match(new RegExp(`^${prefix}[^:]*:(.+)$`, 'mi'));
      return m ? m[1].trim().replace(/\\n/g, ', ') : '';
    };
    const details = [
      { key: 'Name', value: extract('FN') },
      { key: 'Phone', value: extract('TEL') },
      { key: 'Email', value: extract('EMAIL') },
      { key: 'Company', value: extract('ORG') },
      { key: 'Website', value: extract('URL') }
    ].filter((d) => d.value);
    return { type: 'vcard', details };
  }

  if (/^mailto:/i.test(text)) {
    const withoutScheme = text.slice(7);
    const [to, queryStr] = withoutScheme.split('?');
    const params = new URLSearchParams(queryStr || '');
    const details = [{ key: 'To', value: to }];
    if (params.get('subject')) details.push({ key: 'Subject', value: params.get('subject') });
    if (params.get('body')) details.push({ key: 'Message', value: params.get('body') });
    return { type: 'email', details };
  }

  if (/^SMSTO:/i.test(text) || /^sms:/i.test(text)) {
    const parts = text.replace(/^SMSTO:|^sms:/i, '').split(':');
    return {
      type: 'phone',
      subType: 'sms',
      details: [
        { key: 'SMS Number', value: parts[0] || '' },
        { key: 'Message', value: parts.slice(1).join(':') || '-' }
      ]
    };
  }

  if (/^tel:/i.test(text)) {
    return {
      type: 'phone',
      subType: 'phone',
      details: [{ key: 'Phone', value: text.slice(4) }]
    };
  }

  if (/^geo:/i.test(text)) {
    const coords = text.slice(4).split('?')[0].split(',');
    return {
      type: 'location',
      details: [
        { key: 'Latitude', value: coords[0] || '' },
        { key: 'Longitude', value: coords[1] || '' }
      ]
    };
  }

  if (/^https?:\/\//i.test(text)) {
    const socialHost = /(facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|linkedin\.com|line\.me|github\.com)/i;
    if (socialHost.test(text)) {
      return {
        type: 'social',
        details: [{ key: 'Profile URL', value: text }]
      };
    }
    return {
      type: 'url',
      details: [{ key: 'URL', value: text }]
    };
  }

  return {
    type: 'text',
    details: [{ key: 'Text', value: text }]
  };
}
