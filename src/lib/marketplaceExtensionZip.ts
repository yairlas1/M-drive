import type { SiteContactSettings, Vehicle } from '../types/mdrive';
import { formatCurrencyILS, formatNumber } from '../types/mdrive';

function crc32Bytes(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16LE(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val, true);
}

function writeUint32LE(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

function buildZipUint8Array(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32Bytes(dataBytes);

    const localBuf = new Uint8Array(30);
    const lv = new DataView(localBuf.buffer);
    writeUint32LE(lv, 0, 0x04034b50);
    writeUint16LE(lv, 4, 20);
    writeUint16LE(lv, 6, 0x0800);
    writeUint16LE(lv, 8, 0);
    writeUint16LE(lv, 10, 0);
    writeUint16LE(lv, 12, 0x5421);
    writeUint32LE(lv, 14, crc);
    writeUint32LE(lv, 18, dataBytes.length);
    writeUint32LE(lv, 22, dataBytes.length);
    writeUint16LE(lv, 26, nameBytes.length);
    writeUint16LE(lv, 28, 0);

    localParts.push(localBuf, nameBytes, dataBytes);

    const centralBuf = new Uint8Array(46);
    const cv = new DataView(centralBuf.buffer);
    writeUint32LE(cv, 0, 0x02014b50);
    writeUint16LE(cv, 4, 20);
    writeUint16LE(cv, 6, 20);
    writeUint16LE(cv, 8, 0x0800);
    writeUint16LE(cv, 10, 0);
    writeUint16LE(cv, 12, 0);
    writeUint16LE(cv, 14, 0x5421);
    writeUint32LE(cv, 16, crc);
    writeUint32LE(cv, 20, dataBytes.length);
    writeUint32LE(cv, 24, dataBytes.length);
    writeUint16LE(cv, 28, nameBytes.length);
    writeUint16LE(cv, 30, 0);
    writeUint16LE(cv, 32, 0);
    writeUint16LE(cv, 34, 0);
    writeUint16LE(cv, 36, 0);
    writeUint32LE(cv, 38, 0);
    writeUint32LE(cv, 42, offset);

    centralParts.push(centralBuf, nameBytes);
    offset += localBuf.length + nameBytes.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, arr) => sum + arr.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeUint32LE(ev, 0, 0x06054b50);
  writeUint16LE(ev, 4, 0);
  writeUint16LE(ev, 6, 0);
  writeUint16LE(ev, 8, files.length);
  writeUint16LE(ev, 10, files.length);
  writeUint32LE(ev, 12, centralSize);
  writeUint32LE(ev, 16, offset);
  writeUint16LE(ev, 20, 0);

  const allParts = [...localParts, ...centralParts, eocd];
  const totalLen = allParts.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of allParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

export function downloadMarketplaceExtensionZip(): void {
  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'M DRIVE Marketplace Auto-Fill',
      version: '1.0.0',
      description: 'מילוי אוטומטי של פרטי רכב ונוסח מודעה ישירות בטופס יצירת מודעה ב-Facebook Marketplace.',
      permissions: ['storage'],
      host_permissions: [
        'https://www.facebook.com/*',
        'https://*/*',
        'http://localhost/*',
      ],
      content_scripts: [
        {
          matches: ['https://*/*', 'http://localhost/*'],
          js: ['bridge.js'],
          run_at: 'document_start',
        },
        {
          matches: ['https://www.facebook.com/marketplace/create*'],
          js: ['facebook-autofill.js'],
          run_at: 'document_idle',
        },
      ],
    },
    null,
    2
  );

  const bridgeJs = `(() => {
  function announce() {
    window.postMessage({ type: 'MDRIVE_EXTENSION_READY', version: '1.0.0' }, '*');
  }
  window.addEventListener('DOMContentLoaded', announce);
  announce();

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'MDRIVE_PING_EXTENSION') {
      announce();
      return;
    }
    if (event.data.type === 'MDRIVE_PREPARE_MARKETPLACE_AD' && event.data.payload) {
      const payload = { ...event.data.payload, savedAt: Date.now() };
      chrome.storage.local.set({ mdrivePendingListing: payload }, () => {
        window.postMessage({ type: 'MDRIVE_EXTENSION_ACK', savedAt: payload.savedAt }, '*');
      });
    }
  });
})();
`;

  const facebookAutofillJs = `(() => {
  const MAKE_MAP = {
    'מרצדס': 'Mercedes-Benz',
    'מרצדס-בנץ': 'Mercedes-Benz',
    'ב.מ.וו': 'BMW',
    'במוו': 'BMW',
    'אאודי': 'Audi',
    'טויוטה': 'Toyota',
    'יונדאי': 'Hyundai',
    'קיה': 'Kia',
    'מאזדה': 'Mazda',
    'פולקסווגן': 'Volkswagen',
    'פורשה': 'Porsche',
    'לקסוס': 'Lexus',
    'וולוו': 'Volvo',
    'טסלה': 'Tesla',
    'ניסאן': 'Nissan',
    'הונדה': 'Honda',
    'סקודה': 'Skoda',
    'סיאט': 'SEAT',
    'קופרה': 'CUPRA',
    'פיגו': 'Peugeot',
    'פיג׳ו': 'Peugeot',
    'רנו': 'Renault',
    'סיטרואן': 'Citroen',
    'פורד': 'Ford',
    'שברולט': 'Chevrolet',
    'ג׳יפ': 'Jeep',
    'גיפ': 'Jeep',
    'לנד רובר': 'Land Rover',
    'מיצובישי': 'Mitsubishi',
    'סובארו': 'Subaru',
    'סוזוקי': 'Suzuki',
    'מיני': 'MINI',
    'אלפא רומיאו': 'Alfa Romeo',
    'אופל': 'Opel',
    'מזארטי': 'Maserati',
    'יגואר': 'Jaguar',
  };

  const FUEL_SYNONYMS = {
    'בנזין': ['בנזין', 'Gasoline', 'Petrol'],
    'דיזל': ['דיזל', 'Diesel'],
    'היברידי': ['היברידי', 'Hybrid'],
    'פלאג-אין': ['היברידי נטען', 'Plug-in hybrid', 'Hybrid'],
    'חשמלי': ['חשמלי', 'Electric'],
  };

  const TRANS_SYNONYMS = {
    'אוטומטית': ['אוטומטית', 'אוטומטי', 'Automatic'],
    'רובוטית': ['אוטומטית', 'Automatic'],
    'חשמלית': ['אוטומטית', 'Automatic'],
    'ידנית': ['ידנית', 'ידני', 'Manual'],
  };

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function setReactValue(el, value) {
    if (!el || value === undefined || value === null || value === '') return false;
    const str = String(value);
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus();
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, str);
    } else {
      el.value = str;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function findFieldByKeywords(keywords) {
    const candidates = Array.from(document.querySelectorAll('input, textarea, [role="combobox"], [aria-haspopup="listbox"]'));
    for (const el of candidates) {
      if (el.offsetParent === null && el.type !== 'file') continue;
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      const ph = (el.getAttribute('placeholder') || '').toLowerCase();
      const labelEl = el.closest('label');
      const labelText = (labelEl ? labelEl.innerText : '').toLowerCase();
      const hay = aria + ' ' + ph + ' ' + labelText;
      if (keywords.some((k) => hay.includes(k.toLowerCase()))) {
        return el;
      }
    }
    return null;
  }

  async function selectDropdownByKeywords(triggerKeywords, valueOptions) {
    const trigger = findFieldByKeywords(triggerKeywords);
    if (!trigger) return false;
    if (trigger.tagName === 'INPUT' || trigger.tagName === 'TEXTAREA') {
      return setReactValue(trigger, valueOptions[0]);
    }
    trigger.click();
    await sleep(380);
    const options = Array.from(document.querySelectorAll('[role="option"], [role="menuitemradio"], [role="menuitem"]'));
    for (const target of valueOptions) {
      if (!target) continue;
      const normTarget = String(target).trim().toLowerCase();
      const match = options.find((opt) => {
        const txt = (opt.textContent || '').trim().toLowerCase();
        return txt === normTarget || txt.includes(normTarget) || normTarget.includes(txt);
      });
      if (match) {
        match.click();
        await sleep(220);
        return true;
      }
    }
    document.body.click();
    await sleep(120);
    return false;
  }

  async function attachImageIfAvailable(imageUrl) {
    if (!imageUrl) return false;
    const fileInput = document.querySelector('input[type="file"][accept*="image"]');
    if (!fileInput) return false;
    try {
      const resp = await fetch(imageUrl);
      const blob = await resp.blob();
      const ext = (blob.type && blob.type.split('/')[1]) || 'jpg';
      const file = new File([blob], 'mdrive-vehicle.' + ext, { type: blob.type || 'image/jpeg' });
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  function renderHelperOverlay(listing, statusLines) {
    const existing = document.getElementById('mdrive-autofill-panel');
    if (existing) existing.remove();
    const box = document.createElement('div');
    box.id = 'mdrive-autofill-panel';
    box.dir = 'rtl';
    box.style.cssText = 'position:fixed;top:76px;left:18px;z-index:999999;width:300px;background:#09090b;color:#f4f4f5;border:1px solid #10b981;border-radius:12px;padding:14px;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,0.45);font-size:12px;line-height:1.5;';
    box.innerHTML = \`
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;border-bottom:1px solid #27272a;padding-bottom:8px;">
        <strong style="color:#34d399;font-size:13px;">M DRIVE · מילוי מרקטפלייס</strong>
        <button id="mdrive-close-panel" style="background:none;border:none;color:#a1a1aa;cursor:pointer;font-size:15px;">✕</button>
      </div>
      <div style="font-weight:600;margin-bottom:6px;color:#fff;">\${listing.make || ''} \${listing.model || ''} \${listing.year || ''}</div>
      <div id="mdrive-status-list" style="color:#d4d4d8;font-size:11px;margin-bottom:10px;">\${statusLines.join('<br/>')}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button id="mdrive-refill-btn" style="flex:1;background:#10b981;color:#fff;border:none;border-radius:7px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;">מלא שדות שוב</button>
        <button id="mdrive-copy-desc-btn" style="background:#27272a;color:#fff;border:1px solid #3f3f46;border-radius:7px;padding:7px 10px;font-weight:600;cursor:pointer;font-size:11px;">העתק תיאור</button>
      </div>
    \`;
    document.body.appendChild(box);
    document.getElementById('mdrive-close-panel').onclick = () => box.remove();
    document.getElementById('mdrive-refill-btn').onclick = () => void runFill(listing);
    document.getElementById('mdrive-copy-desc-btn').onclick = () => {
      navigator.clipboard.writeText(listing.description || '').catch(() => {});
      const btn = document.getElementById('mdrive-copy-desc-btn');
      if (btn) btn.textContent = 'הועתק!';
    };
  }

  async function runFill(listing) {
    const statusLines = [];
    await sleep(900);

    await selectDropdownByKeywords(['סוג הרכב', 'Vehicle type'], ['רכב/משאית', 'מכונית/משאית', 'Car/Truck', 'Car/truck']);

    const makeEn = MAKE_MAP[listing.make] || listing.make;
    const okMake = await selectDropdownByKeywords(['יצרן', 'Make'], [listing.make, makeEn]);
    statusLines.push((okMake ? '✓ ' : '• ') + 'יצרן: ' + (listing.make || ''));
    if (okMake) await sleep(550);

    const okYear = await selectDropdownByKeywords(['שנה', 'שנת', 'Year'], [String(listing.year || '')]);
    statusLines.push((okYear ? '✓ ' : '• ') + 'שנה: ' + (listing.year || ''));

    const modelInput = findFieldByKeywords(['דגם', 'Model']);
    let okModel = false;
    if (modelInput) {
      okModel = await selectDropdownByKeywords(['דגם', 'Model'], [listing.model]);
    }
    statusLines.push((okModel ? '✓ ' : '• ') + 'דגם: ' + (listing.model || ''));

    const mileageEl = findFieldByKeywords(['קילומטראז', 'ק"מ', 'Mileage']);
    const okMileage = mileageEl ? setReactValue(mileageEl, listing.mileage) : false;
    statusLines.push((okMileage ? '✓ ' : '• ') + 'ק״מ: ' + (listing.mileage || ''));

    const priceEl = findFieldByKeywords(['מחיר', 'Price']);
    const okPrice = priceEl ? setReactValue(priceEl, listing.price) : false;
    statusLines.push((okPrice ? '✓ ' : '• ') + 'מחיר: ₪' + (listing.price || ''));

    const descEl = findFieldByKeywords(['תיאור', 'Description']);
    const okDesc = descEl ? setReactValue(descEl, listing.description) : false;
    statusLines.push((okDesc ? '✓ ' : '• ') + 'תיאור המודעה');

    if (listing.fuelType) {
      await selectDropdownByKeywords(['סוג דלק', 'דלק', 'Fuel type'], FUEL_SYNONYMS[listing.fuelType] || [listing.fuelType]);
    }
    if (listing.transmission) {
      await selectDropdownByKeywords(['תיבת הילוכים', 'תמסורת', 'Transmission'], TRANS_SYNONYMS[listing.transmission] || [listing.transmission]);
    }

    const okImg = await attachImageIfAvailable(listing.imageUrl);
    if (okImg) statusLines.push('✓ תמונת רכב צורפה');

    renderHelperOverlay(listing, statusLines);
  }

  chrome.storage.local.get('mdrivePendingListing', (res) => {
    const listing = res && res.mdrivePendingListing;
    if (!listing) return;
    if (Date.now() - (listing.savedAt || 0) > 15 * 60 * 1000) return;
    void runFill(listing);
  });
})();
`;

  const readmeTxt = `התקנת תוסף M DRIVE למילוי אוטומטי ב-Facebook Marketplace (חד-פעמי, 30 שניות, 100% חינם):

1. חלץ (Extract) את קובץ ה-ZIP לתיקייה במחשב.
2. פתח בכרום את הכתובת: chrome://extensions
3. הפעל למעלה בצד את המתג "מצב מפתח" (Developer mode).
4. לחץ על "טען תוסף לא ארוז" (Load unpacked) ובחר את התיקייה שחילצת.

מעכשיו, בכל לחיצה על "צור ומלא אוטומטית ב-Marketplace" במערכת M DRIVE:
התיאור, המחיר, הקילומטראז', הדגם, השנה והתמונה יוזנו ישירות בדף יצירת המודעה בפייסבוק!
`;

  const zipData = buildZipUint8Array([
    { name: 'manifest.json', content: manifestJson },
    { name: 'bridge.js', content: bridgeJs },
    { name: 'facebook-autofill.js', content: facebookAutofillJs },
    { name: 'README.txt', content: readmeTxt },
  ]);

  const blob = new Blob([zipData.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'mdrive-marketplace-autofill.zip');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildStructuredVehicleAd(
  vehicle: Vehicle,
  contact: SiteContactSettings,
  baseOrigin: string,
  tone: string
) {
  const fullName = `${vehicle.make} ${vehicle.model}${vehicle.trim ? ` ${vehicle.trim}` : ''}`.trim();
  const marketplaceTitle = `${fullName} ${vehicle.year}`.slice(0, 80);
  const phoneDisplay = contact.whatsappPhone || contact.phone;
  const mpUrl = `${baseOrigin}/vehicles/${vehicle.id}?src=facebook_marketplace`;
  const igUrl = `${baseOrigin}/vehicles/${vehicle.id}?src=instagram`;
  const fbUrl = `${baseOrigin}/vehicles/${vehicle.id}?src=facebook`;

  const introByTone: Record<string, string> = {
    'יוקרתי ומכובד': `למכירה ב-${contact.showroomName}: ${fullName} שמור ומטופל ברמה הגבוהה ביותר.`,
    'מכירתי ודחוף': `הזדמנות נדירה במגרש! ${fullName} שנת ${vehicle.year} במחיר אטרקטיבי למסירה מיידית.`,
    'אמין ומשפחתי': `${fullName} שנת ${vehicle.year} — רכב אמין, נקי ושמור, מוכן לבדיקה בכל מכון.`,
    'דגש על מימון וטרייד-אין': `${fullName} (${vehicle.year}) זמין עכשיו ב-${contact.showroomName} עם אפשרות למימון עד 100% וטרייד-אין על הרכב שלך!`,
  };
  const intro = introByTone[tone] || introByTone['יוקרתי ומכובד'];

  const specLines = [
    `🚗 ${fullName}`,
    `📅 שנת ייצור: ${vehicle.year}`,
    `🛣️ קילומטראז׳: ${formatNumber(vehicle.mileage)} ק״מ`,
    `🔑 יד: ${vehicle.hand}${vehicle.ownershipType ? ` (${vehicle.ownershipType})` : ''}`,
    `⚙️ גיר: ${vehicle.transmission} | דלק: ${vehicle.fuelType}`,
    vehicle.engineVolume ? `🔧 מנוע: ${vehicle.engineVolume}${vehicle.horsepower ? ` (${vehicle.horsepower} כ״ס)` : ''}` : '',
    vehicle.color ? `🎨 צבע: ${vehicle.color}` : '',
    vehicle.testUntil ? `📄 טסט בתוקף עד: ${vehicle.testUntil}` : '',
    `💰 מחיר מבוקש: ${formatCurrencyILS(vehicle.price)}`,
  ].filter(Boolean);

  const highlights = vehicle.description?.trim() ? `\nמפרט ותוספות:\n${vehicle.description.trim()}\n` : '';
  const benefits = [
    '✅ התחייבות מלאה בבדיקה על מנוע, גיר ושלדה',
    '✅ אפשרות למימון בתנאים נוחים ופריסה ארוכה',
    '✅ אפשרות לטרייד-אין הוגן במקום',
  ].join('\n');

  const marketplaceDescription = [
    intro,
    '',
    specLines.join('\n'),
    highlights,
    benefits,
    '',
    `📞 לפרטים נוספים ותיאום נסיעת מבחן: ${phoneDisplay}`,
    `🔗 צפייה בתמונות והשארת פרטים באתר: ${mpUrl}`,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const instagramCaption = [
    `${intro}`,
    '',
    `✨ ${marketplaceTitle}`,
    `• ${formatNumber(vehicle.mileage)} ק״מ · יד ${vehicle.hand}`,
    `• ${vehicle.transmission} · ${vehicle.fuelType}`,
    `• מחיר: ${formatCurrencyILS(vehicle.price)}`,
    '',
    `אפשרויות מימון וטרייד-אין במקום 🔑`,
    `שלחו לנו הודעה כאן באינסטגרם או חייגו: ${phoneDisplay}`,
    `למפרט המלא באתר: ${igUrl}`,
    '',
    `#${vehicle.make.replace(/\s+/g, '')} #רכביםלמכירה #רכביד2 #טריידאין #מימוןרכב #MDRIVE`,
  ].join('\n');

  const facebookPostText = [
    intro,
    '',
    `📌 ${marketplaceTitle}`,
    `🛣️ ${formatNumber(vehicle.mileage)} ק״מ | 🔑 יד ${vehicle.hand} | 💰 ${formatCurrencyILS(vehicle.price)}`,
    highlights.trim(),
    `✔️ מימון וטרייד-אין באישור מהיר`,
    `📞 לתיאום פגישה באולם התצוגה: ${phoneDisplay}`,
    `לפרטים נוספים והשארת פרטים: ${fbUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    marketplaceTitle,
    marketplaceDescription,
    instagramCaption,
    facebookPostText,
  };
}
