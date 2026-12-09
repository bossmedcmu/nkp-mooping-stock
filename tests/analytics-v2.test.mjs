/**
 * ชุดทดสอบของงานรอบ 2: คอลัมน์ผู้สั่งยา, ความทนทานของตัวอ่านหัวคอลัมน์,
 * คุณภาพข้อมูล (ปีผิด/ยอดเป็นขีด/lag ติดลบ/แถวซ้ำ) และบล็อกวิเคราะห์ใหม่
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAllData } from '../src/utils/dataNormalizer.js';
import { computeAnalytics } from '../src/utils/analyticsEngine.js';
import { parseCsvToRowObjects, SAMPLE_DRUG_CSV, SAMPLE_LAB_CSV } from './fixtures.mjs';

/** สร้างแถวดิบของชีทเบิกยาตามหัวคอลัมน์จริง 14 ช่อง */
function drugRow({
  ts,
  op,
  unit = 'รพ.สต.บ้านทดสอบ',
  prescriber = '',
  ucNkp = '-',
  mode = 'ส่งยาทางไปรษณีย์ (019)',
  total,
  extra = {},
}) {
  return {
    ประทับเวลา: ts,
    วันที่ดำเนินการ: op,
    'รายชื่อ รพ.สต.': unit,
    แพทย์สั่งยา: prescriber,
    'สิทธิ UC นครพิงค์  จำนวน (ราย)': ucNkp,
    'สิทธิ UC แม่สา จำนวน (ราย)': '-',
    'สิทธิ UC ขะจาว  จำนวน (ราย)': '-',
    'สิทธิ ชำระเงินเอง จำนวน (ราย)': '-',
    'สิทธิ ข้าราชการ จำนวน (ราย)': '-',
    ' สิทธิประกันสังคม จำนวน (ราย)': '-',
    'ผู้มีปัญหาสถานะทางสิทธิ์': '-',
    อนุเคราะห์: '-',
    รวม: total === undefined ? ucNkp : total,
    'ลักษณะการรับยา': mode,
    ...extra,
  };
}

function normalizeDrug(rows) {
  return normalizeAllData([], rows);
}

test('หัวคอลัมน์แบบตรงตัวชนะการเดา และอ่านคอลัมน์ผู้สั่งยาได้', () => {
  const { drugRecords } = normalizeDrug([
    drugRow({
      ts: '2026-12-09 10:00:00',
      op: '2026-12-09',
      prescriber: 'แพทย์ Staff',
      ucNkp: '3',
      extra: { รวมรายการยา: '99' },
    }),
  ]);

  assert.equal(drugRecords.length, 1);
  assert.equal(drugRecords[0].total, 3, 'คอลัมน์ "รวมรายการยา" ต้องไม่ถูกใช้เป็นยอดรวม');
  assert.equal(drugRecords[0].prescribedBy, 'แพทย์ Staff');
  assert.equal(drugRecords[0].prescriberSource, 'staff');
});

test('ค่าผู้สั่งยา: ว่าง = blank, ค่าแปลกใหม่ = other พร้อมเก็บค่าดิบ', () => {
  const { drugRecords } = normalizeDrug([
    drugRow({ ts: '2026-12-09 10:00:00', op: '2026-12-09', prescriber: '', ucNkp: '1' }),
    drugRow({ ts: '2026-12-09 10:05:00', op: '2026-12-09', prescriber: 'แพทย์ รพ.สต.', ucNkp: '1' }),
  ]);

  assert.equal(drugRecords[0].prescriberSource, 'blank');
  assert.equal(drugRecords[1].prescriberSource, 'other');
  assert.equal(drugRecords[1].prescribedBy, 'แพทย์ รพ.สต.');
});

test('ช่องรวมเป็นขีด = ไม่มียอด ไม่ใช่ยอดไม่ตรง และยอดรวมยังคิดจาก 8 สิทธิ', () => {
  const { drugRecords } = normalizeDrug([
    drugRow({ ts: '2026-12-09 10:00:00', op: '2026-12-09', ucNkp: '5', total: '-' }),
  ]);

  assert.equal(drugRecords[0].total, 5);
  assert.equal(drugRecords[0].hasMismatch, false);
  assert.equal(drugRecords[0].dataFlags.missingReportedTotal, true);
});

test('ปีพิมพ์ผิดในประทับเวลาไม่กลายเป็น lag หลักแสนวัน', () => {
  const { drugRecords } = normalizeDrug([
    drugRow({ ts: '3026-11-06 10:29:35', op: '2026-11-06', ucNkp: '2' }),
  ]);

  assert.equal(drugRecords[0].dataFlags.invalidTimestamp, true);
  assert.equal(drugRecords[0].lagDays, 0);
});

test('แถวที่ทั้งสองวันที่ใช้ไม่ได้ถูกนับเป็น dropped ไม่หายเงียบ', () => {
  const res = normalizeDrug([drugRow({ ts: '3026-11-06 10:29:35', op: '3026-11-06', ucNkp: '2' })]);

  assert.equal(res.drugRecords.length, 0);
  assert.equal(res.droppedRows.length, 1);
  assert.equal(res.droppedRows[0].datasetType, 'drug');
});

test('lag ติดลบเก็บค่าจริงและไม่ถูกนับว่าทันเวลา', () => {
  const { drugRecords } = normalizeDrug([
    drugRow({ ts: '2026-11-30 13:43:13', op: '2026-12-01', ucNkp: '5' }),
  ]);

  assert.equal(drugRecords[0].lagDays, -1);
  assert.equal(drugRecords[0].dataFlags.negativeLag, true);
});

test('แถวซ้ำ, lag ติดลบ และสัดส่วนผู้สั่งยา คำนวณตามนิยามในแผน', () => {
  const { allRecords } = normalizeDrug([
    drugRow({ ts: '2026-11-06 10:30:01', op: '2026-11-06', unit: 'ศูนย์ทดสอบ', ucNkp: '1' }),
    drugRow({ ts: '2026-11-06 13:31:52', op: '2026-11-06', unit: 'ศูนย์ทดสอบ', ucNkp: '1' }),
    drugRow({ ts: '2026-11-30 13:43:13', op: '2026-12-01', unit: 'ศูนย์ทดสอบ', ucNkp: '1' }),
    drugRow({ ts: '2026-10-06 09:00:00', op: '2026-10-06', ucNkp: '2' }),
    drugRow({ ts: '2026-10-20 09:00:00', op: '2026-10-20', ucNkp: '2' }),
    drugRow({ ts: '2026-12-09 10:00:00', op: '2026-12-09', prescriber: 'แพทย์ Staff', ucNkp: '1' }),
    drugRow({ ts: '2026-12-09 10:05:00', op: '2026-12-09', prescriber: '', ucNkp: '2' }),
  ]);

  const a = computeAnalytics(allRecords, {});
  const dq = a.deepAnalytics.dataQuality;

  assert.equal(dq.duplicates.groups.length, 1);
  assert.equal(dq.duplicates.rowCount, 2);
  assert.equal(dq.negativeLagCount, 1);
  assert.equal(dq.onTimeSameDayCount, 6, 'แถว lag ติดลบต้องไม่ถูกนับว่าทันเวลา');

  assert.equal(a.prescriberMix.trackedFrom, '2026-12-09');
  assert.equal(a.prescriberMix.trackedRows, 2);
  assert.equal(a.prescriberMix.staffRows, 1);
  assert.equal(a.prescriberMix.pcuRows, 1);
  assert.equal(a.prescriberMix.unknownRows, 5);
  assert.equal(a.prescriberMix.staffPct, 50);
  assert.equal(a.prescriberMix.trackedPatients, 3);
  assert.equal(a.prescriberMix.staffPatients, 1);
  assert.equal(a.prescriberMix.pcuPatients, 2);
  assert.equal(a.prescriberMix.staffPatientPct, 33.3);
  assert.equal(a.prescriberMix.reliable, false);
});

test('แถวที่ระบุผู้สั่งก่อนวันเริ่มนับ ยังถูกนับตามค่าที่กรอก', () => {
  const { allRecords } = normalizeDrug([
    drugRow({ ts: '2026-11-01 09:00:00', op: '2026-11-01', prescriber: 'แพทย์ Staff', ucNkp: '4' }),
    drugRow({ ts: '2026-11-02 09:00:00', op: '2026-11-02', prescriber: '', ucNkp: '7' }),
  ]);

  const a = computeAnalytics(allRecords, {});

  assert.equal(a.prescriberMix.trackedFrom, '2026-12-09');
  assert.equal(a.prescriberMix.staffPatients, 4);
  assert.equal(a.prescriberMix.pcuPatients, 0);
  assert.equal(a.prescriberMix.unknownRows, 1);
  assert.equal(a.prescriberMix.unknownPatients, 7);
});

test('บล็อกวิเคราะห์ใหม่คืนค่าตามสัญญา และไม่สรุปผู้สั่งยาเมื่อไม่มีคอลัมน์นั้น', () => {
  const { allRecords } = normalizeAllData(
    parseCsvToRowObjects(SAMPLE_LAB_CSV),
    parseCsvToRowObjects(SAMPLE_DRUG_CSV)
  );
  const a = computeAnalytics(allRecords, { fiscalYear: '2570', datasetMode: 'ALL' });

  assert.ok(Array.isArray(a.yoy.byMonth));
  assert.ok(a.forecast.monthsElapsed >= 1);
  assert.ok(Array.isArray(a.unitEntitlementProfile.units));
  assert.equal(a.unitMix.points.length, a.byUnit.length);
  assert.equal(a.coverage.units.length, a.byUnit.length);
  assert.equal(a.unitQualityScore.units.length, a.byUnit.length);
  assert.ok(Array.isArray(a.yearlyCycle.units));
  assert.equal(a.drugModeTrend.months.length, a.byMonth.length);
  assert.equal(a.prescriberMix.trackedFrom, '2026-12-09');
  assert.equal(a.prescriberMix.trackedRows, 0);
  assert.equal(a.prescriberMix.trackedPatients, 0);
  assert.equal(a.prescriberMix.reliable, false);
});
