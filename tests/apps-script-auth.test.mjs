/**
 * ทดสอบตรรกะของ apps-script/Code.gs โดยไม่ต้อง deploy
 * ใช้ตัวจำลองบริการของ Apps Script (Properties/Cache/Lock/Utilities/Sheets) แทนของจริง
 * สิ่งที่ยังต้องทดสอบกับ Web App จริง: การหมดอายุ token จริง และพฤติกรรมใต้การใช้งานพร้อมกัน
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');

function sha256(data) {
  return createHash('sha256').update(data).digest();
}

/** คำนวณค่าแฮชแบบเดียวกับ hashWithIterations ใน Code.gs */
function hashWithIterations(text, iterations) {
  let bytes = sha256(Buffer.from(text, 'utf8'));
  for (let i = 1; i < iterations; i += 1) bytes = sha256(bytes);
  return bytes.toString('hex');
}

function createAppsScriptEnv(initialProperties = {}) {
  const properties = new Map(Object.entries(initialProperties));
  const cache = new Map();

  const sandbox = {
    JSON,
    Date,
    Math,
    Object,
    Array,
    String,
    Number,
    isNaN,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => (properties.has(key) ? properties.get(key) : null),
        setProperty: (key, value) => properties.set(key, String(value)),
        deleteProperty: (key) => properties.delete(key),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        put: (key, value) => cache.set(key, value),
        get: (key) => (cache.has(key) ? cache.get(key) : null),
      }),
    },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_algorithm, data) => Array.from(sha256(Buffer.from(data))),
      getUuid: () => randomUUID(),
      formatDate: () => '2026-12-09T20:00:00+07:00',
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => {
        const output = {
          text,
          getContent: () => text,
          setMimeType: () => output,
        };
        return output;
      },
    },
    SpreadsheetApp: {
      openById: () => ({
        getSheets: () => [
          {
            getSheetId: () => 19318404,
            getDataRange: () => ({ getValues: () => [] }),
          },
        ],
      }),
    },
    Logger: { log() {} },
  };

  vm.createContext(sandbox);
  vm.runInContext(CODE, sandbox);
  return sandbox;
}

const SALT = 'test-salt';
const ITERATIONS = 5;
const USERNAME = 'somchai';
const PASSWORD = 'correct-horse-battery';

function configuredEnv() {
  return createAppsScriptEnv({
    AUTH_SALT: SALT,
    AUTH_ITERATIONS: String(ITERATIONS),
    APP_USERNAME_HASH: hashWithIterations(`${SALT}:${USERNAME}`, ITERATIONS),
    APP_PASSWORD_HASH: hashWithIterations(`${SALT}:${PASSWORD}`, ITERATIONS),
  });
}

function call(fn) {
  return JSON.parse(fn().text);
}

test('Apps Script: คำขอข้อมูลที่ไม่มี token หรือ token ปลอม ถูกปฏิเสธ', () => {
  const env = configuredEnv();

  assert.deepEqual(call(() => env.handleDataRequest({ token: '' })), {
    ok: false,
    error: 'unauthorized',
  });
  assert.deepEqual(call(() => env.handleDataRequest({ token: 'f'.repeat(32) })), {
    ok: false,
    error: 'unauthorized',
  });
});

test('Apps Script: รหัสผิดติดกันจนถึงเพดานแล้วถูกล็อก (5 ครั้ง)', () => {
  const env = configuredEnv();

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const res = call(() => env.handleLogin({ username: USERNAME, password: `wrong-${attempt}` }));
    assert.equal(res.error, 'invalid', `ครั้งที่ ${attempt} ต้องเป็น invalid`);
  }

  const locked = call(() => env.handleLogin({ username: USERNAME, password: 'wrong-5' }));
  assert.equal(locked.error, 'locked');
  assert.ok(locked.retryAfterSeconds > 0);

  // แม้รหัสถูกก็ยังต้องถูกล็อกอยู่
  const afterLock = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  assert.equal(afterLock.error, 'locked');
});

test('Apps Script: รหัสถูกได้ token แล้วดึงข้อมูลได้', () => {
  const env = configuredEnv();

  const login = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  assert.equal(login.ok, true);
  assert.ok(login.token.length >= 32);

  const data = call(() => env.handleDataRequest({ token: login.token }));
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.labRows));
  assert.ok(Array.isArray(data.drugRows));
});

test('Apps Script: ชื่อผู้ใช้ผิดก็ได้ข้อความเดียวกับรหัสผิด ไม่บอกใบ้', () => {
  const env = configuredEnv();

  const wrongUser = call(() => env.handleLogin({ username: 'someone-else', password: PASSWORD }));
  const wrongPass = call(() => env.handleLogin({ username: USERNAME, password: 'nope' }));
  assert.equal(wrongUser.error, 'invalid');
  assert.equal(wrongPass.error, 'invalid');
  assert.deepEqual(Object.keys(wrongUser), Object.keys(wrongPass));
});

test('Apps Script: action ที่ไม่รู้จักไม่คืนข้อมูล', () => {
  const env = configuredEnv();

  const res = call(() =>
    env.doPost({ postData: { contents: JSON.stringify({ action: 'dump' }) } })
  );
  assert.deepEqual(res, { ok: false, error: 'unknown-action' });
});
