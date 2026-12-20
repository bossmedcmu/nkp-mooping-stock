/**
 * บล็อกวิเคราะห์รอบที่ 2 — ทุกบทคำนวณจากฟิลด์ที่มีจริงในสองชีทเท่านั้น
 * (วันที่ดำเนินการ/ประทับเวลา, หน่วยบริการ, ชนิดงาน, ลักษณะบริการ, ยอด 8 สิทธิ, ผลรวม, ผู้สั่งยา)
 *
 * กติกาที่ใช้ทั้งไฟล์:
 * - ตัวเลขที่ยังไม่มีข้อมูลพอ ต้องบอกว่ายังไม่มี ไม่ใช่เดาเป็น 0
 * - "ว่าง" ของผู้สั่งยามีความหมายต่อเมื่อเลยวันเริ่มเก็บแล้วเท่านั้น
 */

import { ENTITLEMENT_FIELDS } from './dataNormalizer.js';
import { diffDays, parseDateString } from './thaiTime.js';

const OVERDUE_DAYS = 45;
const SLOW_GAP_DAYS = 30;
/**
 * วันเริ่มเก็บคำถาม "แพทย์สั่งยา" (9 ธ.ค. 2569) — ปักไว้ ไม่คำนวณจากข้อมูล
 * ถ้าคำนวณจากแถวแรกที่มีค่า การเติมคำตอบย้อนหลังแถวเดียวจะทําให้วันเริ่มถอย
 * และแถวว่างก่อนหน้าถูกตีความเป็น "แพทย์ รพ.สต." ทั้งหมดโดยไม่ตั้งใจ
 */
const PRESCRIBER_TRACKING_START = '2026-12-09';
const ENTITLEMENT_PROFILE_MIN_PATIENTS = 20;

function pct(part, whole) {
  if (!whole) return 0;
  return Number(((part / whole) * 100).toFixed(1));
}

function round1(value) {
  return Number(Number(value).toFixed(1));
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/** ลำดับเดือนในปีงบประมาณ: ต.ค.=1 ... ก.ย.=12 */
function fiscalMonthIndex(month) {
  return ((Number(month) - 10 + 12) % 12) + 1;
}

function parseTimestampInfo(timestamp) {
  const datePart = parseDateString(timestamp);
  if (!datePart) return null;
  const timeMatch = String(timestamp || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!timeMatch) return null;
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] || 0);
  if (hour > 23 || minute > 59 || second > 59) return null;
  return {
    dateKey: `${datePart.year}-${String(datePart.month).padStart(2, '0')}-${String(datePart.day).padStart(2, '0')}`,
    epochMs: Date.UTC(datePart.year, datePart.month - 1, datePart.day, hour, minute, second),
  };
}

/** แถวที่หน่วยเดียวกัน วันเดียวกัน ประเภทงานเดียวกัน ลักษณะเดียวกัน และยอดเท่ากัน — สงสัยว่ากรอกซ้ำ */
export function buildDuplicateGroups(records) {
  const map = new Map();
  for (const r of records) {
    const key = `${r.datasetType}|${r.unitName}|${r.operationDate}|${r.serviceMode}|${r.total}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }

  const groups = [];
  let rowCount = 0;

  for (const rows of map.values()) {
    if (rows.length < 2) continue;
    rowCount += rows.length;
    const infos = rows.map((r) => parseTimestampInfo(r.timestamp)).filter(Boolean);
    let spreadMinutes = null;
    if (infos.length >= 2) {
      const dateKeys = new Set(infos.map((i) => i.dateKey));
      if (dateKeys.size === 1) {
        const times = infos.map((i) => i.epochMs);
        spreadMinutes = Math.round((Math.max(...times) - Math.min(...times)) / 60000);
      }
    }
    groups.push({
      datasetType: rows[0].datasetType,
      unitName: rows[0].unitName,
      operationDate: rows[0].operationDate,
      serviceMode: rows[0].serviceMode,
      total: rows[0].total,
      count: rows.length,
      spreadMinutes,
      ids: rows.map((r) => r.id),
    });
  }

  groups.sort((a, b) => b.operationDate.localeCompare(a.operationDate));
  return { groups, rowCount };
}

function buildYoy(byMonth, byUnit) {
  const fiscalYears = Array.from(new Set(byMonth.map((m) => m.fiscalYear))).sort((a, b) => a - b);
  const currentFy = fiscalYears.length ? fiscalYears[fiscalYears.length - 1] : null;
  const prevFy = fiscalYears.length >= 2 ? fiscalYears[fiscalYears.length - 2] : null;
  const currentMonths = byMonth.filter((m) => m.fiscalYear === currentFy);
  const prevByMonthNum = new Map(
    byMonth.filter((m) => m.fiscalYear === prevFy).map((m) => [m.month, m.totalPatients])
  );

  const byMonthRows = currentMonths.map((m) => {
    const prevPatients = prevByMonthNum.has(m.month) ? prevByMonthNum.get(m.month) : null;
    const diff = prevPatients === null ? null : m.totalPatients - prevPatients;
    return {
      monthNum: m.month,
      monthKey: m.monthKey,
      label: m.label,
      currentPatients: m.totalPatients,
      prevPatients,
      diff,
      pct: prevPatients ? round1((diff / prevPatients) * 100) : null,
    };
  });

  const currentPatients = currentMonths.reduce((sum, m) => sum + m.totalPatients, 0);
  const prevPatients = currentMonths.reduce(
    (sum, m) => sum + (prevByMonthNum.get(m.month) || 0),
    0
  );

  const currentMonthNums = new Set(currentMonths.map((m) => m.month));

  const unitRows = byUnit
    .map((u) => {
      const cur = u.records
        .filter((r) => r.fiscalYear === currentFy)
        .reduce((sum, r) => sum + r.total, 0);
      const prev = u.records
        .filter((r) => r.fiscalYear === prevFy && currentMonthNums.has(r.month))
        .reduce((sum, r) => sum + r.total, 0);
      return {
        unitName: u.unitName,
        currentPatients: cur,
        prevPatients: prev,
        pct: prev ? round1(((cur - prev) / prev) * 100) : null,
      };
    })
    .filter((u) => u.currentPatients > 0 || u.prevPatients > 0)
    .sort((a, b) => Math.abs(b.pct || 0) - Math.abs(a.pct || 0));

  return {
    currentFiscalYear: currentFy,
    previousFiscalYear: prevFy,
    byMonth: byMonthRows,
    samePeriod: {
      currentLabel: currentFy ? `ปีงบ ${currentFy}` : '-',
      prevLabel: prevFy ? `ปีงบ ${prevFy}` : null,
      currentPatients,
      prevPatients,
      pct: prevPatients ? round1(((currentPatients - prevPatients) / prevPatients) * 100) : null,
    },
    byUnit: unitRows,
  };
}

function projectDataset(months, pick, monthsElapsed) {
  if (!monthsElapsed || !months.length) {
    return { monthsElapsed: 0, patientsToDate: 0, runRateTotal: 0, ewmaTotal: 0 };
  }
  const byIndex = new Map();
  for (const m of months) {
    const idx = fiscalMonthIndex(m.month);
    byIndex.set(idx, (byIndex.get(idx) || 0) + pick(m));
  }
  const series = [];
  let patientsToDate = 0;
  for (let idx = 1; idx <= monthsElapsed; idx += 1) {
    const val = byIndex.get(idx) || 0;
    series.push(val);
    patientsToDate += val;
  }
  let ewma = series[0];
  for (let i = 1; i < series.length; i += 1) {
    ewma = 0.3 * series[i] + 0.7 * ewma;
  }
  const remaining = Math.max(0, 12 - monthsElapsed);
  return {
    monthsElapsed,
    patientsToDate,
    runRateTotal: Math.round((patientsToDate / monthsElapsed) * 12),
    ewmaTotal: Math.round(patientsToDate + ewma * remaining),
  };
}

function buildForecast(byMonth) {
  const currentFy = byMonth.length ? byMonth[byMonth.length - 1].fiscalYear : null;
  const months = byMonth.filter((m) => m.fiscalYear === currentFy);
  const monthsElapsed = months.length
    ? Math.max(...months.map((m) => fiscalMonthIndex(m.month)))
    : 0;
  const total = projectDataset(months, (m) => m.totalPatients, monthsElapsed);
  const lab = projectDataset(months, (m) => m.labPatients, monthsElapsed);
  const drug = projectDataset(months, (m) => m.drugPatients, monthsElapsed);

  return {
    fiscalYear: currentFy,
    monthsElapsed: total.monthsElapsed,
    patientsToDate: total.patientsToDate,
    runRateTotal: total.runRateTotal,
    ewmaTotal: total.ewmaTotal,
    remainingMonths: Math.max(0, 12 - total.monthsElapsed),
    byDataset: {
      lab: { patientsToDate: lab.patientsToDate, runRateTotal: lab.runRateTotal, ewmaTotal: lab.ewmaTotal },
      drug: { patientsToDate: drug.patientsToDate, runRateTotal: drug.runRateTotal, ewmaTotal: drug.ewmaTotal },
    },
  };
}

function buildEntitlementProfile(byUnit, entitlementSummary, totalPatients) {
  const networkShare = {};
  for (const field of ENTITLEMENT_FIELDS) {
    const row = entitlementSummary.find((e) => e.key === field.key);
    networkShare[field.key] = row ? row.pct : 0;
  }

  const units = byUnit
    .filter((u) => u.totalPatients >= ENTITLEMENT_PROFILE_MIN_PATIENTS)
    .map((u) => {
      const share = {};
      const deviations = [];
      for (const field of ENTITLEMENT_FIELDS) {
        const value = pct(u.entitlements[field.key] || 0, u.totalPatients);
        share[field.key] = value;
        deviations.push({ key: field.key, label: field.shortLabel, pp: round1(value - networkShare[field.key]) });
      }
      deviations.sort((a, b) => Math.abs(b.pp) - Math.abs(a.pp));
      return {
        unitName: u.unitName,
        totalPatients: u.totalPatients,
        share,
        deviations,
        topDeviation: Math.abs(deviations[0]?.pp || 0) >= 10 ? deviations[0] : null,
      };
    })
    .sort((a, b) => b.totalPatients - a.totalPatients);

  return { networkShare, minPatients: ENTITLEMENT_PROFILE_MIN_PATIENTS, totalPatients, units };
}

function buildUnitMix(byUnit) {
  const points = byUnit.map((u) => ({
    unitName: u.unitName,
    labPatients: u.labPatients,
    drugPatients: u.drugPatients,
    drugSharePct: pct(u.drugPatients, u.labPatients + u.drugPatients),
    sessions: u.totalSessions,
  }));

  return {
    points,
    labOnly: points.filter((p) => p.labPatients > 0 && p.drugPatients === 0).map((p) => p.unitName),
    drugOnly: points.filter((p) => p.drugPatients > 0 && p.labPatients === 0).map((p) => p.unitName),
    dualChannel: points.filter((p) => p.drugPatients > 0 && p.labPatients > 0).map((p) => p.unitName),
  };
}

function buildCoverage(filtered, byUnit) {
  const referenceDate = filtered.reduce(
    (max, r) => (!max || r.operationDate > max ? r.operationDate : max),
    ''
  );

  const units = byUnit.map((u) => {
    const dates = Array.from(new Set(u.records.map((r) => r.operationDate))).sort();
    const gaps = [];
    for (let i = 1; i < dates.length; i += 1) {
      gaps.push(diffDays(dates[i - 1], dates[i]));
    }
    const medianGapDays = median(gaps);
    const lastDate = dates[dates.length - 1] || '';
    const daysSinceLast = lastDate ? diffDays(lastDate, referenceDate) : null;
    let status = 'ok';
    if (daysSinceLast !== null && daysSinceLast > OVERDUE_DAYS) status = 'overdue';
    else if (medianGapDays !== null && medianGapDays > SLOW_GAP_DAYS) status = 'slow';

    return {
      unitName: u.unitName,
      lastDate,
      daysSinceLast,
      medianGapDays: medianGapDays === null ? null : round1(medianGapDays),
      sessions: u.totalSessions,
      status,
    };
  });

  const withLab = new Set(filtered.filter((r) => r.datasetType === 'lab').map((r) => r.unitName));
  const withDrug = new Set(filtered.filter((r) => r.datasetType === 'drug').map((r) => r.unitName));

  return {
    referenceDate,
    overdueDays: OVERDUE_DAYS,
    slowGapDays: SLOW_GAP_DAYS,
    units: units.sort((a, b) => (b.daysSinceLast || 0) - (a.daysSinceLast || 0)),
    labWithoutDrug: Array.from(withLab).filter((u) => !withDrug.has(u)).sort(),
    drugWithoutLab: Array.from(withDrug).filter((u) => !withLab.has(u)).sort(),
  };
}

function buildYearlyCycle(byUnit, byMonth) {
  const fiscalYears = Array.from(new Set(byMonth.map((m) => m.fiscalYear))).sort((a, b) => a - b);
  const currentFy = fiscalYears.length ? fiscalYears[fiscalYears.length - 1] : null;
  const prevFy = fiscalYears.length >= 2 ? fiscalYears[fiscalYears.length - 2] : null;
  const latestMonth = byMonth.length ? byMonth[byMonth.length - 1].month : null;
  const currentIndex = latestMonth ? fiscalMonthIndex(latestMonth) : 0;

  const units = byUnit
    .filter((u) => u.labSessions > 0)
    .map((u) => {
      const yearly = u.records.filter(
        (r) => r.datasetType === 'lab' && r.serviceMode.toLowerCase().includes('yearly')
      );
      const doneThisFy = yearly.some((r) => r.fiscalYear === currentFy);
      const prevMonths = yearly.filter((r) => r.fiscalYear === prevFy).map((r) => r.month);
      let expectedMonth = null;
      if (prevMonths.length) {
        const counts = new Map();
        for (const m of prevMonths) counts.set(m, (counts.get(m) || 0) + 1);
        expectedMonth = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
      }
      const overdue =
        !doneThisFy &&
        expectedMonth !== null &&
        currentIndex > fiscalMonthIndex(expectedMonth) + 1;

      return {
        unitName: u.unitName,
        doneThisFy,
        lastYearlyDate: yearly.length
          ? yearly.map((r) => r.operationDate).sort().reverse()[0]
          : '',
        expectedMonth,
        overdue,
      };
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.unitName.localeCompare(b.unitName, 'th'));

  return {
    currentFiscalYear: currentFy,
    previousFiscalYear: prevFy,
    units,
    summary: {
      total: units.length,
      done: units.filter((u) => u.doneThisFy).length,
      overdue: units.filter((u) => u.overdue).length,
    },
  };
}

function classifyDrugMode(mode) {
  const value = String(mode || '');
  if (value.includes('019') || value.includes('ไปรษณีย์')) return 'postal';
  if (!value || value === 'ไม่ระบุ') return 'unspecified';
  return 'pickup';
}

function buildDrugModeTrend(filtered, byMonth) {
  const labelByMonthKey = new Map(byMonth.map((m) => [m.monthKey, m.label]));
  const map = new Map();

  for (const r of filtered) {
    if (r.datasetType !== 'drug') continue;
    if (!map.has(r.monthKey)) {
      map.set(r.monthKey, {
        monthKey: r.monthKey,
        label: labelByMonthKey.get(r.monthKey) || r.monthKey,
        postalSessions: 0,
        pickupSessions: 0,
        unspecifiedSessions: 0,
      });
    }
    const row = map.get(r.monthKey);
    const kind = classifyDrugMode(r.serviceMode);
    if (kind === 'postal') row.postalSessions += 1;
    else if (kind === 'pickup') row.pickupSessions += 1;
    else row.unspecifiedSessions += 1;
  }

  const months = Array.from(map.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((row) => {
      const total = row.postalSessions + row.pickupSessions + row.unspecifiedSessions;
      return { ...row, totalSessions: total, postalPct: pct(row.postalSessions, total) };
    });

  return { months };
}

function buildPrescriberMix(filtered) {
  const trackedFrom = PRESCRIBER_TRACKING_START;

  let staffRows = 0;
  let pcuRows = 0;
  let otherRows = 0;
  let unknownRows = 0;
  let staffPatients = 0;
  let pcuPatients = 0;
  let otherPatients = 0;
  let unknownPatients = 0;
  const otherValues = new Set();
  const unitMap = new Map();
  const monthMap = new Map();
  const modeCounts = {
    postal: { staff: 0, pcu: 0, other: 0 },
    pickup: { staff: 0, pcu: 0, other: 0 },
  };

  for (const r of filtered) {
    if (r.datasetType !== 'drug') continue;

    // กรอกค่าจริงมาก็นับตามค่านั้นเสมอ แม้อยู่นอกช่วง (เช่น แก้คำตอบย้อนหลัง)
    // ส่วนช่องว่างจะเป็น "แพทย์ รพ.สต." เฉพาะแถวตั้งแต่วันเริ่มนับเท่านั้น
    const hasPrescriberValue = r.prescriberSource !== 'blank';
    if (!hasPrescriberValue && r.operationDate < trackedFrom) {
      unknownRows += 1;
      unknownPatients += r.total;
      continue;
    }

    if (r.prescriberSource === 'staff') {
      staffRows += 1;
      staffPatients += r.total;
    } else if (r.prescriberSource === 'other') {
      otherRows += 1;
      otherPatients += r.total;
      if (r.prescribedBy) otherValues.add(r.prescribedBy);
    } else {
      pcuRows += 1;
      pcuPatients += r.total;
    }

    if (!unitMap.has(r.unitName)) {
      unitMap.set(r.unitName, { unitName: r.unitName, trackedRows: 0, trackedPatients: 0, staffRows: 0, staffPatients: 0 });
    }
    const unit = unitMap.get(r.unitName);
    unit.trackedRows += 1;
    unit.trackedPatients += r.total;
    if (r.prescriberSource === 'staff') {
      unit.staffRows += 1;
      unit.staffPatients += r.total;
    }

    if (!monthMap.has(r.monthKey)) {
      monthMap.set(r.monthKey, { monthKey: r.monthKey, trackedRows: 0, trackedPatients: 0, staffRows: 0, staffPatients: 0 });
    }
    const month = monthMap.get(r.monthKey);
    month.trackedRows += 1;
    month.trackedPatients += r.total;
    if (r.prescriberSource === 'staff') {
      month.staffRows += 1;
      month.staffPatients += r.total;
    }

    const kind = classifyDrugMode(r.serviceMode);
    if (kind === 'postal' || kind === 'pickup') {
      if (r.prescriberSource === 'staff') modeCounts[kind].staff += 1;
      else if (r.prescriberSource === 'other') modeCounts[kind].other += 1;
      else modeCounts[kind].pcu += 1;
    }
  }

  const trackedRows = staffRows + pcuRows + otherRows;
  const trackedPatients = staffPatients + pcuPatients + otherPatients;

  return {
    trackedFrom,
    trackedRows,
    trackedPatients,
    unknownRows,
    unknownPatients,
    staffRows,
    staffPatients,
    pcuRows,
    pcuPatients,
    otherRows,
    otherPatients,
    otherValues: Array.from(otherValues),
    staffPct: pct(staffRows, trackedRows),
    staffPatientPct: pct(staffPatients, trackedPatients),
    byUnit: Array.from(unitMap.values())
      .map((u) => ({ ...u, staffPct: pct(u.staffRows, u.trackedRows), staffPatientPct: pct(u.staffPatients, u.trackedPatients) }))
      .sort((a, b) => b.trackedPatients - a.trackedPatients),
    byMonth: Array.from(monthMap.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((m) => ({ ...m, staffPct: pct(m.staffRows, m.trackedRows), staffPatientPct: pct(m.staffPatients, m.trackedPatients) })),
    byMode: {
      postal: {
        ...modeCounts.postal,
        staffPct: pct(
          modeCounts.postal.staff,
          modeCounts.postal.staff + modeCounts.postal.pcu + modeCounts.postal.other
        ),
      },
      pickup: {
        ...modeCounts.pickup,
        staffPct: pct(
          modeCounts.pickup.staff,
          modeCounts.pickup.staff + modeCounts.pickup.pcu + modeCounts.pickup.other
        ),
      },
    },
  };
}

function buildUnitQualityScore(byUnit, coverage, duplicateGroups) {
  const duplicateIdsByUnit = new Map();
  for (const group of duplicateGroups) {
    const ids = duplicateIdsByUnit.get(group.unitName) || new Set();
    for (const id of group.ids) ids.add(id);
    duplicateIdsByUnit.set(group.unitName, ids);
  }
  const coverageByUnit = new Map(coverage.units.map((u) => [u.unitName, u]));

  const units = byUnit.map((u) => {
    const parts = {
      mismatch: 0,
      delayed: 0,
      negativeLag: 0,
      duplicate: 0,
      missingTotal: 0,
      irregularCadence: 0,
    };

    for (const r of u.records) {
      if (r.hasMismatch) parts.mismatch += 1;
      if (r.lagDays !== null && r.lagDays > 1) parts.delayed += 1;
      if (r.lagDays !== null && r.lagDays < 0) parts.negativeLag += 1;
      if (r.dataFlags?.missingReportedTotal) parts.missingTotal += 1;
    }
    const duplicateIds = duplicateIdsByUnit.get(u.unitName);
    if (duplicateIds) parts.duplicate = duplicateIds.size;

    const coverageRow = coverageByUnit.get(u.unitName);
    if (coverageRow && coverageRow.medianGapDays !== null && coverageRow.medianGapDays > SLOW_GAP_DAYS) {
      parts.irregularCadence = 1;
    }

    const deductions =
      Math.min(25, parts.mismatch * 5) +
      Math.min(20, parts.delayed * 2) +
      Math.min(15, parts.negativeLag * 3) +
      Math.min(20, parts.duplicate * 10) +
      Math.min(15, parts.missingTotal * 5) +
      Math.min(10, parts.irregularCadence * 10);

    return {
      unitName: u.unitName,
      sessions: u.totalSessions,
      score: Math.max(0, 100 - deductions),
      deductions,
      parts,
    };
  });

  return { units: units.sort((a, b) => a.score - b.score || a.unitName.localeCompare(b.unitName, 'th')) };
}

export function buildAdvancedAnalytics({
  filtered,
  byUnit,
  byMonth,
  entitlementSummary,
  totalPatients,
}) {
  const duplicateResult = buildDuplicateGroups(filtered);
  const coverage = buildCoverage(filtered, byUnit);

  return {
    yoy: buildYoy(byMonth, byUnit),
    forecast: buildForecast(byMonth),
    unitEntitlementProfile: buildEntitlementProfile(byUnit, entitlementSummary, totalPatients),
    unitMix: buildUnitMix(byUnit),
    coverage,
    yearlyCycle: buildYearlyCycle(byUnit, byMonth),
    drugModeTrend: buildDrugModeTrend(filtered, byMonth),
    prescriberMix: buildPrescriberMix(filtered),
    unitQualityScore: buildUnitQualityScore(byUnit, coverage, duplicateResult.groups),
    duplicates: duplicateResult,
  };
}
