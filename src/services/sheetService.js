/**
 * บริการดึงข้อมูลจากแหล่งข้อมูลออนไลน์และพักข้อมูลชั่วคราวเฉพาะใน Session
 * ข้อมูลที่ดึงมามีอายุจำกัด 60 นาที และถูกล้างออกทันทีเมื่อหมดอายุ ออกจากระบบ หรือปิดแท็บ
 */

import { getActiveSession } from '../utils/authCrypto.js';
import { normalizeAllData } from '../utils/dataNormalizer.js';
import { formatThaiDateTime, getBangkokNowIso } from '../utils/thaiTime.js';

const SESSION_CACHE_KEY = 'nkp_pcu_session_data_v2';
const LEGACY_LOCAL_CACHE_KEY = 'nkp_pcu_cached_data_v1';
export const DATA_CACHE_TTL_MS = 60 * 60 * 1000; // 60 นาที
const DATA_FETCH_TIMEOUT_MS = 45 * 1000; // 45 วินาที

function mapDataApiError(code) {
  switch (code) {
    case 'bad-request':
    case 'unknown-action':
      return 'คำขอดึงข้อมูลไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง';
    case 'server-error':
      return 'ระบบแหล่งข้อมูลขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้งภายหลัง';
    default:
      return 'การตรวจสอบสิทธิ์ดึงข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  }
}

export function isLiveSyncConfigured() {
  return Boolean(String(import.meta.env.VITE_APPS_SCRIPT_URL || '').trim());
}

export function createEmptyDataset() {
  return {
    labRecords: [],
    drugRecords: [],
    allRecords: [],
    sourceType: 'empty',
    lastUpdatedIso: '',
    lastUpdatedLabel: 'ยังไม่ได้ดึงข้อมูลล่าสุด',
    sourcesMeta: [],
    expiresAt: 0,
  };
}

export function getRemainingCacheMinutes(expiresAt) {
  if (!expiresAt || typeof expiresAt !== 'number') return 0;
  const diff = expiresAt - Date.now();
  return diff > 0 ? Math.ceil(diff / 60000) : 0;
}

export function clearCachedDataset() {
  try {
    sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.removeItem(LEGACY_LOCAL_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadInitialDataset() {
  // กวาดล้างแคชถาวรรุ่นเดิมใน localStorage เสมอเพื่อไม่ให้มีข้อมูลค้างบนเครื่อง
  try {
    localStorage.removeItem(LEGACY_LOCAL_CACHE_KEY);
  } catch {
    // ignore
  }

  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const isValidExpiry =
        parsed && typeof parsed.expiresAt === 'number' && Date.now() < parsed.expiresAt;
      if (
        isValidExpiry &&
        Array.isArray(parsed.labRaw) &&
        Array.isArray(parsed.drugRaw)
      ) {
        const normalized = normalizeAllData(parsed.labRaw, parsed.drugRaw);
        return {
          ...normalized,
          sourceType: 'live',
          lastUpdatedIso: parsed.lastUpdatedIso || '',
          lastUpdatedLabel: parsed.lastUpdatedIso
            ? formatThaiDateTime(parsed.lastUpdatedIso)
            : 'ดึงข้อมูลล่าสุดแล้ว',
          sourcesMeta: parsed.sourcesMeta || [],
          expiresAt: parsed.expiresAt,
        };
      }
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    }
  } catch {
    try {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
    } catch {
      // ignore
    }
  }

  return createEmptyDataset();
}

export async function fetchAndStoreLiveDataset({ signal } = {}) {
  const url = String(import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();

  if (!url) {
    return {
      ok: false,
      notConfigured: true,
      message:
        'ระบบยังไม่ได้เชื่อมต่อแหล่งข้อมูลออนไลน์ กรุณาติดต่อผู้ดูแลระบบเพื่อตั้งค่าการเชื่อมต่อ',
    };
  }

  const session = getActiveSession();
  if (!session || !session.token) {
    return {
      ok: false,
      sessionExpired: true,
      message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่',
    };
  }

  if (signal && signal.aborted) {
    return {
      ok: false,
      aborted: true,
      message: 'ยกเลิกการดึงข้อมูลแล้ว',
    };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DATA_FETCH_TIMEOUT_MS);

  const handleExternalAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener('abort', handleExternalAbort, { once: true });
  }

  let response;
  let payload;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action: 'data', token: session.token }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      if (timedOut) {
        throw new Error('การดึงข้อมูลใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง');
      }
      return {
        ok: false,
        aborted: true,
        message: 'ยกเลิกการดึงข้อมูลแล้ว',
      };
    }
    throw new Error('ไม่สามารถเชื่อมต่อแหล่งข้อมูลได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', handleExternalAbort);
    }
  }

  if (!response.ok) {
    throw new Error('บริการแหล่งข้อมูลไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่อีกครั้ง');
  }

  try {
    payload = await response.json();
  } catch {
    throw new Error('รูปแบบข้อมูลที่ได้รับไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
  }

  if (!payload || !payload.ok) {
    if (payload && payload.error === 'unauthorized') {
      return {
        ok: false,
        sessionExpired: true,
        message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่',
      };
    }
    throw new Error(mapDataApiError(payload && payload.error));
  }

  const labRaw = Array.isArray(payload.labRows) ? payload.labRows : [];
  const drugRaw = Array.isArray(payload.drugRows) ? payload.drugRows : [];
  const fetchedIso = payload.fetchedAt || getBangkokNowIso();
  const expiresAt = Date.now() + DATA_CACHE_TTL_MS;

  try {
    sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({
        sourceType: 'live',
        lastUpdatedIso: fetchedIso,
        expiresAt,
        sourcesMeta: payload.sources || [],
        labRaw,
        drugRaw,
      })
    );
  } catch {
    // ignore storage quota error
  }

  const normalized = normalizeAllData(labRaw, drugRaw);
  return {
    ok: true,
    dataset: {
      ...normalized,
      sourceType: 'live',
      lastUpdatedIso: fetchedIso,
      lastUpdatedLabel: formatThaiDateTime(fetchedIso),
      sourcesMeta: payload.sources || [],
      expiresAt,
    },
  };
}
