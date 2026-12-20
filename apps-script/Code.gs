/**
 * Google Apps Script Web App API สำหรับดึงข้อมูลจาก Google Sheets 2 แหล่ง (Private)
 * 1. รายการสนับสนุนส่งสิ่งส่งตรวจทางห้องปฏิบัติการ (Lab Support)
 * 2. ทะเบียนเบิกยาที่ไม่มีใช้ใน รพ.สต. (Drug Support)
 *
 * การยืนยันตัวตน: ผู้ใช้ส่งชื่อผู้ใช้/รหัสผ่านมาที่ action=login
 * ระบบตรวจกับค่าแฮชที่เก็บใน Script Properties แล้วออก token อายุ 60 นาที
 * การดึงข้อมูล (action=data) ต้องมี token ที่ยังไม่หมดอายุเท่านั้น
 *
 * วิธีตั้งค่า Script Properties:
 * - AUTH_SALT          : ข้อความสุ่มยาว 32 ตัวขึ้นไป
 * - AUTH_ITERATIONS    : จำนวนรอบแฮช (เริ่มที่ 5000 ปรับได้ตามเวลาที่วัดได้)
 * - APP_USERNAME_HASH  : แฮชของ "<salt>:<ชื่อผู้ใช้ตัวพิมพ์เล็ก>"
 * - APP_PASSWORD_HASH  : แฮชของ "<salt>:<รหัสผ่าน>"
 * ค่าแฮชสร้างได้จากฟังก์ชัน buildSetupHashes() ด้านล่าง (รันใน Apps Script แล้วคัดลอกผล)
 */

const FISCAL_YEAR_SOURCES = [
  {
    label: 'ปีงบประมาณ 2570 (หลัก)',
    fiscalYearHint: '2570',
    lab: {
      spreadsheetId: '1UKlPpsSqf66T27HBVT0OLkQODOAet5IOQ9U1dtJu_AE',
      gid: 1888082617,
    },
    drug: {
      spreadsheetId: '1QjCVyUXvjxmjHwwf1RRPPHEH1schsBsHGhSsAJXQpII',
      gid: 19318404,
    },
  },
  // เมื่อขึ้นปีงบประมาณใหม่ หากสร้างไฟล์ Google Sheet แยก สามารถเพิ่ม block ใหม่ด้านล่างนี้ได้เลย:
  // {
  //   label: 'ปีงบประมาณ 2571',
  //   fiscalYearHint: '2571',
  //   lab: { spreadsheetId: 'SPREADSHEET_ID_LAB_2571', gid: 0 },
  //   drug: { spreadsheetId: 'SPREADSHEET_ID_DRUG_2571', gid: 0 },
  // },
];

const TOKEN_TTL_SECONDS = 60 * 60;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_SECONDS = 60 * 60;
const DEFAULT_ITERATIONS = 5000;
const MIN_ITERATIONS = 1000;
const MAX_ITERATIONS = 50000;
const MAX_USERNAME_LENGTH = 128;
const MAX_PASSWORD_LENGTH = 256;
const TOKEN_FORMAT_RE = /^[0-9a-f]{64}$/i;

function doPost(e) {
  let payload;
  try {
    payload = parsePayload(e);
  } catch (err) {
    return jsonResponse({ ok: false, error: 'bad-request' });
  }

  const action = String(payload.action || '');
  try {
    if (action === 'login') return handleLogin(payload);
    if (action === 'data') return handleDataRequest(payload);
    if (action === 'logout') return handleLogout(payload);
    return jsonResponse({ ok: false, error: 'unknown-action' });
  } catch (err) {
    Logger.log('doPost error: ' + String(err && err.message ? err.message : err));
    // ไม่คาย stack หรือรายละเอียดระบบออกไปฝั่งผู้ใช้
    return jsonResponse({ ok: false, error: 'server-error' });
  }
}

function doGet() {
  return jsonResponse({ ok: true });
}

function parsePayload(e) {
  const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  const parsed = JSON.parse(raw);
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function resolveIterations(rawValue) {
  const parsed = Number(rawValue || DEFAULT_ITERATIONS);
  if (!Number.isFinite(parsed)) return DEFAULT_ITERATIONS;
  return Math.min(MAX_ITERATIONS, Math.max(MIN_ITERATIONS, Math.floor(parsed)));
}

function sanitizeReadError(err, label) {
  const msg = String(err && err.message ? err.message : err);
  Logger.log(label + ' read error: ' + msg);
  return msg.indexOf('sheet-not-found') === 0 ? 'sheet-not-found' : 'read-error';
}

function handleLogout(payload) {
  const token = String(payload && payload.token ? payload.token : '');
  if (TOKEN_FORMAT_RE.test(token)) {
    CacheService.getScriptCache().remove('tok:' + token);
  }
  return jsonResponse({ ok: true });
}

function handleLogin(payload) {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();

  lock.waitLock(10000);
  try {
    const lockedUntil = Number(props.getProperty('AUTH_LOCKED_UNTIL') || 0);
    if (lockedUntil > Date.now()) {
      return jsonResponse({
        ok: false,
        error: 'locked',
        retryAfterSeconds: Math.ceil((lockedUntil - Date.now()) / 1000),
      });
    }

    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    if (
      !username ||
      !password ||
      username.length > MAX_USERNAME_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return jsonResponse({ ok: false, error: 'invalid' });
    }

    const salt = props.getProperty('AUTH_SALT') || '';
    const expectedUser = props.getProperty('APP_USERNAME_HASH') || '';
    const expectedPass = props.getProperty('APP_PASSWORD_HASH') || '';
    if (!salt || !expectedUser || !expectedPass) {
      return jsonResponse({ ok: false, error: 'unconfigured' });
    }

    const iterations = resolveIterations(props.getProperty('AUTH_ITERATIONS'));
    const userOk = constantTimeEqual(hashWithIterations(salt + ':' + username, iterations), expectedUser);
    const passOk = constantTimeEqual(hashWithIterations(salt + ':' + password, iterations), expectedPass);

    if (!userOk || !passOk) {
      const fails = Number(props.getProperty('AUTH_FAIL_COUNT') || 0) + 1;
      if (fails >= MAX_FAILED_ATTEMPTS) {
        props.setProperty('AUTH_LOCKED_UNTIL', String(Date.now() + LOCK_SECONDS * 1000));
        props.setProperty('AUTH_FAIL_COUNT', '0');
        return jsonResponse({ ok: false, error: 'locked', retryAfterSeconds: LOCK_SECONDS });
      }
      props.setProperty('AUTH_FAIL_COUNT', String(fails));
      return jsonResponse({ ok: false, error: 'invalid' });
    }

    props.setProperty('AUTH_FAIL_COUNT', '0');
    props.deleteProperty('AUTH_LOCKED_UNTIL');

    const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    CacheService.getScriptCache().put('tok:' + token, username, TOKEN_TTL_SECONDS);

    return jsonResponse({
      ok: true,
      token: token,
      expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
      expiresInSeconds: TOKEN_TTL_SECONDS,
    });
  } finally {
    lock.releaseLock();
  }
}

function handleDataRequest(payload) {
  const token = String(payload.token || '');
  if (!TOKEN_FORMAT_RE.test(token)) return jsonResponse({ ok: false, error: 'unauthorized' });

  const owner = CacheService.getScriptCache().get('tok:' + token);
  if (!owner) return jsonResponse({ ok: false, error: 'unauthorized' });

  const labRows = [];
  const drugRows = [];
  const sources = [];

  FISCAL_YEAR_SOURCES.forEach(function (src) {
    const sourceMeta = { label: src.label, labCount: 0, drugCount: 0 };

    try {
      const labResult = src.lab
        ? readSheetByGid(src.lab.spreadsheetId, src.lab.gid, src.fiscalYearHint)
        : [];
      labResult.forEach(function (r) {
        labRows.push(r);
      });
      sourceMeta.labCount = labResult.length;
    } catch (err) {
      sourceMeta.labError = sanitizeReadError(err, src.label + ' [lab]');
    }

    try {
      const drugResult = src.drug
        ? readSheetByGid(src.drug.spreadsheetId, src.drug.gid, src.fiscalYearHint)
        : [];
      drugResult.forEach(function (r) {
        drugRows.push(r);
      });
      sourceMeta.drugCount = drugResult.length;
    } catch (err) {
      sourceMeta.drugError = sanitizeReadError(err, src.label + ' [drug]');
    }

    sources.push(sourceMeta);
  });

  const fetchedAt = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  return jsonResponse({
    ok: true,
    tokenExpiresInSeconds: TOKEN_TTL_SECONDS,
    fetchedAt: fetchedAt,
    sources: sources,
    labRows: labRows,
    drugRows: drugRows,
  });
}

function readSheetByGid(spreadsheetId, targetGid, fiscalYearHint) {
  if (!spreadsheetId) return [];
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheets = ss.getSheets();
  let targetSheet = null;

  for (let i = 0; i < sheets.length; i++) {
    if (Number(sheets[i].getSheetId()) === Number(targetGid)) {
      targetSheet = sheets[i];
      break;
    }
  }

  // ไม่เดาชีทแรกแทน เพราะจะทำให้ได้ข้อมูลผิดโดยไม่มีใครรู้
  if (!targetSheet) {
    throw new Error('sheet-not-found:gid=' + targetGid);
  }

  const values = targetSheet.getDataRange().getValues();
  if (!values || values.length < 2) return [];

  const rawHeaders = values[0].map(function (h) {
    return String(h || '').replace(/\s+/g, ' ').trim();
  });
  const usedHeaders = {};
  const headers = rawHeaders.map(function (h) {
    if (!h) return '';
    if (!Object.prototype.hasOwnProperty.call(usedHeaders, h)) {
      usedHeaders[h] = 1;
      return h;
    }
    let idx = usedHeaders[h] + 1;
    let candidate = h + '_' + idx;
    while (Object.prototype.hasOwnProperty.call(usedHeaders, candidate)) {
      idx += 1;
      candidate = h + '_' + idx;
    }
    usedHeaders[h] = idx;
    usedHeaders[candidate] = 1;
    return candidate;
  });

  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    const hasAnyValue = rowArr.some(function (cell) {
      return cell !== null && cell !== undefined && String(cell).trim() !== '';
    });
    if (!hasAnyValue) continue;

    const obj = { _sourceFiscalHint: fiscalYearHint || '' };
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      const cell = rowArr[c];
      if (Object.prototype.toString.call(cell) === '[object Date]' && !isNaN(cell.getTime())) {
        if (key.indexOf('ประทับเวลา') !== -1) {
          obj[key] = Utilities.formatDate(cell, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
        } else {
          obj[key] = Utilities.formatDate(cell, 'Asia/Bangkok', 'yyyy-MM-dd');
        }
      } else {
        obj[key] = cell === null || cell === undefined ? '' : String(cell).trim();
      }
    }
    rows.push(obj);
  }
  return rows;
}

function hashWithIterations(text, iterations) {
  let bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    text,
    Utilities.Charset.UTF_8
  );
  for (let i = 1; i < iterations; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  }
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * ใช้ครั้งเดียวตอนตั้งค่า: ใส่ชื่อผู้ใช้และรหัสผ่านใน SETUP_USERNAME / SETUP_PASSWORD แล้วรันฟังก์ชันนี้ใน Apps Script
 * นำผลไปวางใน Script Properties (ห้ามเก็บรหัสผ่านจริงไว้ในโค้ดหรือในแชท)
 */
function buildSetupHashes() {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('AUTH_SALT');
  const iterations = resolveIterations(props.getProperty('AUTH_ITERATIONS'));
  const username = String(props.getProperty('SETUP_USERNAME') || '').trim().toLowerCase();
  const password = String(props.getProperty('SETUP_PASSWORD') || '');
  if (!salt || !username || !password) {
    throw new Error('ต้องตั้ง AUTH_SALT / SETUP_USERNAME / SETUP_PASSWORD ก่อน');
  }
  Logger.log('APP_USERNAME_HASH=' + hashWithIterations(salt + ':' + username, iterations));
  Logger.log('APP_PASSWORD_HASH=' + hashWithIterations(salt + ':' + password, iterations));
  props.deleteProperty('SETUP_USERNAME');
  props.deleteProperty('SETUP_PASSWORD');
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
