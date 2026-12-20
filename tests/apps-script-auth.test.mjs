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

function createAppsScriptEnv(initialProperties = {}, options = {}) {
  const properties = new Map(Object.entries(initialProperties));
  const cache = new Map();
  const logs = [];

  const sandbox = {
    JSON,
    Date,
    Math,
    Object,
    Array,
    String,
    Number,
    RegExp,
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
        remove: (key) => cache.delete(key),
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
    SpreadsheetApp: options.spreadsheetApp || {
      openById: () => ({
        getSheets: () => [
          {
            getSheetId: () => 19318404,
            getDataRange: () => ({ getValues: () => [] }),
          },
        ],
      }),
    },
    Logger: { log: (msg) => logs.push(String(msg)) },
    __logs: logs,
    __properties: properties,
    __cache: cache,
  };

  vm.createContext(sandbox);
  vm.runInContext(CODE, sandbox);
  return sandbox;
}

const SALT = 'test-salt';
const ITERATIONS = 1000;
const USERNAME = 'somchai';
const PASSWORD = 'correct-horse-battery';

function configuredEnv(options = {}) {
  return createAppsScriptEnv(
    {
      AUTH_SALT: SALT,
      AUTH_ITERATIONS: String(ITERATIONS),
      APP_USERNAME_HASH: hashWithIterations(`${SALT}:${USERNAME}`, ITERATIONS),
      APP_PASSWORD_HASH: hashWithIterations(`${SALT}:${PASSWORD}`, ITERATIONS),
    },
    options
  );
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

test('Apps Script: doPost คืน bad-request เมื่อ JSON ไม่ถูกต้อง และ doGet คืนแบบย่อ', () => {
  const env = configuredEnv();

  const bad = call(() => env.doPost({ postData: { contents: '{invalid-json' } }));
  assert.deepEqual(bad, { ok: false, error: 'bad-request' });

  const health = call(() => env.doGet());
  assert.deepEqual(health, { ok: true });
});

test('Apps Script: ยังไม่ตั้งค่า Script Properties คืน unconfigured', () => {
  const env = createAppsScriptEnv({});

  const res = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  assert.deepEqual(res, { ok: false, error: 'unconfigured' });
});

test('Apps Script: login คืน expiresInSeconds และ logout เพิกถอน token ได้ทันที', () => {
  const env = configuredEnv();

  const login = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  assert.equal(login.ok, true);
  assert.equal(login.expiresInSeconds, 3600);
  assert.match(login.token, /^[0-9a-f]{64}$/i);

  const logout = call(() =>
    env.doPost({ postData: { contents: JSON.stringify({ action: 'logout', token: login.token }) } })
  );
  assert.deepEqual(logout, { ok: true });

  const afterLogout = call(() => env.handleDataRequest({ token: login.token }));
  assert.deepEqual(afterLogout, { ok: false, error: 'unauthorized' });
});

test('Apps Script: ปฏิเสธ username/password ยาวเกินกำหนด และ token รูปแบบผิด', () => {
  const env = configuredEnv();

  const longUser = call(() =>
    env.handleLogin({ username: 'a'.repeat(129), password: PASSWORD })
  );
  assert.deepEqual(longUser, { ok: false, error: 'invalid' });

  const longPass = call(() =>
    env.handleLogin({ username: USERNAME, password: 'p'.repeat(257) })
  );
  assert.deepEqual(longPass, { ok: false, error: 'invalid' });

  const badToken = call(() => env.handleDataRequest({ token: 'x'.repeat(300) }));
  assert.deepEqual(badToken, { ok: false, error: 'unauthorized' });
});

test('Apps Script: sourceMeta ปิดบังรายละเอียด error ของชีทและบันทึกไว้ใน Logger', () => {
  const env = configuredEnv({
    spreadsheetApp: {
      openById: () => {
        throw new Error('Sensitive internal spreadsheet failure id=secret-123');
      },
    },
  });

  const login = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  const data = call(() => env.handleDataRequest({ token: login.token }));
  assert.equal(data.ok, true);
  assert.equal(data.sources[0].labError, 'read-error');
  assert.equal(data.sources[0].drugError, 'read-error');
  assert.ok(env.__logs.some((line) => line.includes('secret-123')));
});

test('Apps Script: handleDataRequest คืน sheet-not-found แบบไม่หลุด gid', () => {
  const env = configuredEnv({
    spreadsheetApp: {
      openById: () => ({
        getSheets: () => [
          {
            getSheetId: () => 999999,
            getDataRange: () => ({ getValues: () => [] }),
          },
        ],
      }),
    },
  });

  const login = call(() => env.handleLogin({ username: USERNAME, password: PASSWORD }));
  const data = call(() => env.handleDataRequest({ token: login.token }));
  assert.equal(data.sources[0].labError, 'sheet-not-found');
  assert.equal(data.sources[0].drugError, 'sheet-not-found');
  assert.ok(!JSON.stringify(data.sources).includes('1888082617'));
});

test('Apps Script: readSheetByGid ข้ามแถวที่มีแต่ช่องว่างและจัดการชื่อคอลัมน์ซ้ำได้', () => {
  const env = configuredEnv({
    spreadsheetApp: {
      openById: () => ({
        getSheets: () => [
          {
            getSheetId: () => 19318404,
            getDataRange: () => ({
              getValues: () => [
                ['หน่วยบริการ', 'จำนวน', 'จำนวน', 'จำนวน_2'],
                ['   ', '', '  ', null],
                ['รพ.สต. ก', '10', '20', '30'],
              ],
            }),
          },
        ],
      }),
    },
  });

  const rows = env.readSheetByGid('dummy-id', 19318404, '2570');
  assert.equal(rows.length, 1);
  assert.equal(rows[0]['หน่วยบริการ'], 'รพ.สต. ก');
  assert.equal(rows[0]['จำนวน'], '10');
  assert.equal(rows[0]['จำนวน_2'], '20');
  assert.equal(rows[0]['จำนวน_2_2'], '30');
});
