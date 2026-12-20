/**
 * ระบบยืนยันตัวตนผ่านบริการหลังบ้าน (Google Apps Script) และจัดการเซสชันใน sessionStorage
 * ไม่เก็บ Username/Password จริงหรือค่าแฮชใดไว้ในไฟล์ฝั่งเบราว์เซอร์
 */

const SESSION_KEY = 'nkp_pcu_auth_session_v1';
const ATTEMPT_KEY = 'nkp_pcu_auth_attempts_v1';
// ที่อยู่บริการตรวจรหัส (ตรวจฝั่งเซิร์ฟเวอร์เท่านั้น) — ไม่เก็บคีย์หรือแฮชใดไว้ในไฟล์ที่ส่งให้เบราว์เซอร์
const AUTH_ENDPOINT = String(import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();
const SESSION_TTL_MS = 60 * 60 * 1000; // 60 นาที (สอดคล้องกับอายุ token ฝั่งเซิร์ฟเวอร์)
const LOGIN_TIMEOUT_MS = 25 * 1000; // 25 วินาที
const LOGOUT_TIMEOUT_MS = 5 * 1000; // 5 วินาที
const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 30 * 1000; // 30 วินาที

export function isAuthConfigured() {
  return Boolean(AUTH_ENDPOINT);
}

export function getRateLimitStatus() {
  try {
    const raw = sessionStorage.getItem(ATTEMPT_KEY);
    if (!raw) return { locked: false, remainingSeconds: 0, count: 0 };
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (parsed.lockedUntil && parsed.lockedUntil > now) {
      return {
        locked: true,
        remainingSeconds: Math.ceil((parsed.lockedUntil - now) / 1000),
        count: parsed.count || MAX_ATTEMPTS,
      };
    }
    return { locked: false, remainingSeconds: 0, count: parsed.count || 0 };
  } catch {
    return { locked: false, remainingSeconds: 0, count: 0 };
  }
}

function recordFailedAttempt() {
  try {
    const current = getRateLimitStatus();
    const nextCount = (current.count || 0) + 1;
    const lockedUntil = nextCount >= MAX_ATTEMPTS ? Date.now() + COOLDOWN_MS : 0;
    sessionStorage.setItem(
      ATTEMPT_KEY,
      JSON.stringify({
        count: lockedUntil ? 0 : nextCount,
        lockedUntil,
      })
    );
  } catch {
    // ignore storage errors
  }
}

function recordServerLockout(seconds) {
  const sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) return;
  try {
    sessionStorage.setItem(
      ATTEMPT_KEY,
      JSON.stringify({
        count: 0,
        lockedUntil: Date.now() + sec * 1000,
      })
    );
  } catch {
    // ignore storage errors
  }
}

function resetFailedAttempts() {
  try {
    sessionStorage.removeItem(ATTEMPT_KEY);
  } catch {
    // ignore
  }
}

export async function verifyCredentials(usernameInput, passwordInput) {
  const rate = getRateLimitStatus();
  if (rate.locked) {
    return {
      ok: false,
      reason: 'locked',
      remainingSeconds: rate.remainingSeconds,
      message: `กรอกรหัสผิดเกินกำหนด กรุณารอ ${rate.remainingSeconds} วินาที`,
    };
  }

  const normalizedUser = String(usernameInput || '').trim().toLowerCase();
  const password = String(passwordInput || '');

  if (!normalizedUser || !password) {
    return { ok: false, reason: 'empty', message: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบถ้วน' };
  }

  if (!AUTH_ENDPOINT) {
    return {
      ok: false,
      reason: 'unconfigured',
      message: 'ระบบยังไม่ได้เชื่อมต่อบริการเข้าสู่ระบบ กรุณาติดต่อผู้ดูแลระบบ',
    };
  }

  let payload = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);
  try {
    const response = await fetch(AUTH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'login', username: normalizedUser, password }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        reason: 'network',
        message: 'บริการเข้าสู่ระบบไม่พร้อมใช้งานชั่วคราว กรุณาลองใหม่อีกครั้ง',
      };
    }
    try {
      payload = await response.json();
    } catch {
      return {
        ok: false,
        reason: 'network',
        message: 'รูปแบบการตอบกลับจากระบบไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
      };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        ok: false,
        reason: 'timeout',
        message: 'การเชื่อมต่อใช้เวลานานเกินกำหนด กรุณาลองใหม่อีกครั้ง',
      };
    }
    return {
      ok: false,
      reason: 'network',
      message: 'เชื่อมต่อบริการเข้าสู่ระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่',
    };
  } finally {
    clearTimeout(timer);
  }

  if (!payload || !payload.ok) {
    if (payload && payload.error === 'locked') {
      const seconds = Number(payload.retryAfterSeconds || 0);
      if (seconds > 0) {
        recordServerLockout(seconds);
      }
      return {
        ok: false,
        reason: 'locked',
        remainingSeconds: seconds,
        message: `กรอกรหัสผิดเกินกำหนด กรุณารอ ${Math.max(1, Math.ceil(seconds / 60))} นาที`,
      };
    }
    if (payload && payload.error === 'unconfigured') {
      return {
        ok: false,
        reason: 'unconfigured',
        message: 'ระบบยังไม่ได้ตั้งค่าบัญชีผู้ใช้งาน กรุณาติดต่อผู้ดูแลระบบ',
      };
    }
    recordFailedAttempt();
    return {
      ok: false,
      reason: 'invalid',
      message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง',
    };
  }

  resetFailedAttempts();
  const now = Date.now();
  const expiresInSeconds = Number(payload.expiresInSeconds);
  let expiresAt;
  if (Number.isFinite(expiresInSeconds) && expiresInSeconds > 0) {
    expiresAt = now + expiresInSeconds * 1000;
  } else {
    const serverExpiresAt = Number(payload.expiresAt);
    expiresAt =
      Number.isFinite(serverExpiresAt) && serverExpiresAt > now
        ? serverExpiresAt
        : now + SESSION_TTL_MS;
  }
  const session = {
    username: normalizedUser,
    token: payload.token,
    loggedInAt: now,
    expiresAt,
  };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
  return { ok: true, session };
}

export async function logoutSession(token) {
  const cleanToken = String(token || '').trim();
  if (!AUTH_ENDPOINT || !cleanToken) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
  try {
    await fetch(AUTH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'logout', token: cleanToken }),
      signal: controller.signal,
    });
  } catch {
    // การเพิกถอนโทเค็นฝั่งเซิร์ฟเวอร์เป็นแบบ best-effort เพื่อไม่ให้ขวางการออกจากระบบในเครื่อง
  } finally {
    clearTimeout(timer);
  }
}

export function getActiveSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.expiresAt || Date.now() > parsed.expiresAt) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
