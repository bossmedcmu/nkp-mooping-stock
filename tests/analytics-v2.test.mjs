/**
 * ชุดทดสอบของงานรอบ 2: คอลัมน์ผู้สั่งยา, ความทนทานของตัวอ่านหัวคอลัมน์,
 * คุณภาพข้อมูล (ปีผิด/ยอดเป็นขีด/lag ติดลบ/แถวซ้ำ) และบล็อกวิเคราะห์ใหม่
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAllData } from '../src/utils/dataNormalizer.js';
import { computeAnalytics } from '../src/utils/analyticsEngine.js';
import { buildDuplicateGroups } from '../src/utils/analyticsAdvanced.js';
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
  assert.equal(drugRecords[0].hasValidLag, false);
  assert.equal(drugRecords[0].lagDays, null);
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
});

test('timeliness ยกเว้นแถวที่ lag เป็น null หรือติดลบออกจากทั้งตัวเศษและตัวส่วน', () => {
  const { allRecords } = normalizeDrug([
    drugRow({ ts: '2026-11-06 10:00:00', op: '2026-11-06', ucNkp: '1' }), // lag 0
    drugRow({ ts: '2026-11-08 10:00:00', op: '2026-11-06', ucNkp: '1' }), // lag 2
    drugRow({ ts: '', op: '2026-11-06', ucNkp: '1' }), // invalid/missing lag (null)
    drugRow({ ts: '2026-11-05 10:00:00', op: '2026-11-06', ucNkp: '1' }), // lag -1
  ]);

  const a = computeAnalytics(allRecords, {});
  const dq = a.deepAnalytics.dataQuality;

  assert.equal(dq.validTimelinessCount, 2);
  assert.equal(dq.missingLagCount, 1);
  assert.equal(dq.negativeLagCount, 1);
  assert.equal(dq.onTimeSameDayCount, 1);
  assert.equal(dq.onTimeSameDayPct, 50);
  assert.equal(dq.onTimeWithin1DayCount, 1);
  assert.equal(dq.onTimeWithin1DayPct, 50);
  assert.equal(dq.avgLagDays, 1);
});

test('buildDuplicateGroups แยก Lab/Drug และคืน spreadMinutes=null เมื่อประทับเวลาคนละวัน', () => {
  const labDrugSame = [
    {
      id: 'lab-1',
      datasetType: 'lab',
      unitName: 'รพ.สต.ทดสอบ',
      operationDate: '2026-11-06',
      serviceMode: 'ไม่ระบุ',
      total: 5,
      timestamp: '2026-11-06 09:00:00',
    },
    {
      id: 'drug-1',
      datasetType: 'drug',
      unitName: 'รพ.สต.ทดสอบ',
      operationDate: '2026-11-06',
      serviceMode: 'ไม่ระบุ',
      total: 5,
      timestamp: '2026-11-06 09:05:00',
    },
  ];
  assert.equal(buildDuplicateGroups(labDrugSame).groups.length, 0);

  const crossDateDup = [
    {
      id: 'drug-1',
      datasetType: 'drug',
      unitName: 'รพ.สต.ทดสอบ',
      operationDate: '2026-11-06',
      serviceMode: 'ไม่ระบุ',
      total: 5,
      timestamp: '2026-11-06 09:00:00',
    },
    {
      id: 'drug-2',
      datasetType: 'drug',
      unitName: 'รพ.สต.ทดสอบ',
      operationDate: '2026-11-06',
      serviceMode: 'ไม่ระบุ',
      total: 5,
      timestamp: '2026-11-07 09:10:00',
    },
  ];
  const dupRes = buildDuplicateGroups(crossDateDup);
  assert.equal(dupRes.groups.length, 1);
  assert.equal(dupRes.groups[0].spreadMinutes, null);
});

test('YoY byUnit เทียบช่วงเดือนเดียวกัน และ Forecast คิดเดือนที่ผ่านจริงพร้อม zero-fill', () => {
  const { allRecords } = normalizeDrug([
    // FY 2569: ต.ค. (10) = 10, ธ.ค. (12) = 50 (ไม่อยู่ใน FY 2570)
    drugRow({ ts: '2025-10-05 09:00:00', op: '2025-10-05', unit: 'รพ.สต.A', ucNkp: '10' }),
    drugRow({ ts: '2025-12-05 09:00:00', op: '2025-12-05', unit: 'รพ.สต.A', ucNkp: '50' }),
    // FY 2570: ต.ค. (10) = 15, มีช่องว่าง พ.ย. (11), ธ.ค. (12) = 15 -> monthsElapsed = 3
    drugRow({ ts: '2026-10-05 09:00:00', op: '2026-10-05', unit: 'รพ.สต.A', ucNkp: '15' }),
    drugRow({ ts: '2026-12-05 09:00:00', op: '2026-12-05', unit: 'รพ.สต.A', ucNkp: '15' }),
  ]);

  const a = computeAnalytics(allRecords, {});
  // FY 2570 has months 10 and 12 (15 + 15 = 30), FY 2569 same period has 10 + 50 = 60
  const unitA = a.yoy.byUnit.find((u) => u.unitName === 'รพ.สต.A');
  assert.equal(unitA.currentPatients, 30);
  assert.equal(unitA.prevPatients, 60);

  // Sparse-month forecast: only 1 month in FY 2570 after filtering unit B
  const { allRecords: sparseRecords } = normalizeDrug([
    drugRow({ ts: '2025-10-05 09:00:00', op: '2025-10-05', unit: 'รพ.สต.B', ucNkp: '10' }),
    drugRow({ ts: '2025-11-05 09:00:00', op: '2025-11-05', unit: 'รพ.สต.B', ucNkp: '100' }),
    drugRow({ ts: '2026-10-05 09:00:00', op: '2026-10-05', unit: 'รพ.สต.B', ucNkp: '20' }),
    drugRow({ ts: '2026-12-05 09:00:00', op: '2026-12-05', unit: 'รพ.สต.B', ucNkp: '10' }),
  ]);
  // Test YoY same-period excludes prev FY month 11 (Nov) which is absent in FY 2570
  const aSparse = computeAnalytics(sparseRecords, {});
  const unitB = aSparse.yoy.byUnit.find((u) => u.unitName === 'รพ.สต.B');
  assert.equal(unitB.currentPatients, 30);
  assert.equal(unitB.prevPatients, 10);
  assert.equal(unitB.pct, 200);

  // Forecast elapsed months = 3 (Oct=1, Nov=2 gap filled with 0, Dec=3)
  assert.equal(aSparse.forecast.monthsElapsed, 3);
  assert.equal(aSparse.forecast.remainingMonths, 9);
  assert.equal(aSparse.forecast.runRateTotal, 120); // (30 / 3) * 12
});

test('prescriber.byMode นับ other เข้าตัวส่วนสอดคล้องกับ staffPct', () => {
  const { allRecords } = normalizeDrug([
    drugRow({ ts: '2026-12-09 10:00:00', op: '2026-12-09', prescriber: 'แพทย์ Staff', ucNkp: '1' }),
    drugRow({ ts: '2026-12-09 10:05:00', op: '2026-12-09', prescriber: '', ucNkp: '1' }),
    drugRow({ ts: '2026-12-09 10:10:00', op: '2026-12-09', prescriber: 'แพทย์อื่น', ucNkp: '1' }),
    drugRow({ ts: '2026-12-09 10:15:00', op: '2026-12-09', prescriber: 'แพทย์อื่น', ucNkp: '1' }),
  ]);

  const a = computeAnalytics(allRecords, {});
  assert.equal(a.prescriberMix.staffPct, 25);
  assert.equal(a.prescriberMix.byMode.postal.other, 2);
  assert.equal(a.prescriberMix.byMode.postal.staffPct, 25);
});
