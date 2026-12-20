/**
 * ตัวแปลงและทำความสะอาดข้อมูลจาก Google Sheets ทั้ง 2 แหล่ง:
 * 1. รายการสนับสนุนส่งสิ่งส่งตรวจทางห้องปฏิบัติการ (lab)
 * 2. ทะเบียนเบิกยาที่ไม่มีใช้ใน รพ.สต. (drug)
 *
 * จับหัวคอลัมน์แบบตรงตัวก่อน แล้วค่อยเดาจากคำเมื่อชีทใช้ชื่อต่างจากที่คาด
 * รองรับหัวคอลัมน์ที่มีช่องว่างซ้ำและลำดับคอลัมน์สิทธิที่สลับกันระหว่าง 2 ชีท
 */

import {
  diffDays,
  getDayOfWeekFromDateKey,
  getThaiFiscalQuarter,
  getThaiFiscalYear,
  parseDateString,
  toDateKey,
} from './thaiTime.js';

export const ENTITLEMENT_FIELDS = [
  { key: 'ucNkp', label: 'UC นครพิงค์', shortLabel: 'UC นครพิงค์', color: '#f472b6' },
  { key: 'ucMaesa', label: 'UC แม่สา', shortLabel: 'UC แม่สา', color: '#fb7185' },
  { key: 'ucKhajao', label: 'UC ขะจาว', shortLabel: 'UC ขะจาว', color: '#c084fc' },
  { key: 'sso', label: 'ประกันสังคม', shortLabel: 'ประกันสังคม', color: '#38bdf8' },
  { key: 'civilServant', label: 'ข้าราชการ', shortLabel: 'ข้าราชการ', color: '#34d399' },
  { key: 'selfPay', label: 'ชำระเงินเอง', shortLabel: 'ชำระเงินเอง', color: '#fbbf24' },
  { key: 'statusProblem', label: 'มีปัญหาสถานะทางสิทธิ์', shortLabel: 'ปัญหาสิทธิ์', color: '#fb923c' },
  { key: 'welfare', label: 'อนุเคราะห์', shortLabel: 'อนุเคราะห์', color: '#94a3b8' },
];

/** ชื่อหัวคอลัมน์ที่ระบบรู้จักแบบตรงตัว — มาก่อนการเดาจากคำเสมอ */
const HEADER_MAP = {
  lab: {
    unitName: ['รายชื่อ รพ.สต.'],
    operationDate: ['วันที่ดำเนินการ'],
    timestamp: ['ประทับเวลา'],
    serviceMode: ['ลักษณะการส่งสิ่งส่งตรวจ'],
    total: ['รวม'],
  },
  drug: {
    unitName: ['รายชื่อ รพ.สต.'],
    operationDate: ['วันที่ดำเนินการ'],
    timestamp: ['ประทับเวลา'],
    serviceMode: ['ลักษณะการรับยา'],
    total: ['รวม'],
    prescribedBy: ['แพทย์สั่งยา'],
  },
};

/** ใช้เมื่อชีทเปลี่ยนชื่อหัวคอลัมน์ และไม่ตรงกับ HEADER_MAP */
const HEADER_FALLBACK = {
  unitName: (k) => k.includes('รายชื่อ') || k.includes('รพ.สต'),
  operationDate: (k) => k.includes('วันที่ดำเนินการ'),
  timestamp: (k) => k.includes('ประทับเวลา'),
  total: (k) => k === 'รวม' || k.startsWith('รวม'),
  prescribedBy: (k) => k.includes('แพทย์สั่งยา'),
};

const EMPTY_MARKS = ['-', '—', '–'];

function cleanHeader(header) {
  return String(header || '').replace(/\s+/g, ' ').trim();
}

function parseNumericCell(val) {
  if (val === null || val === undefined) return 0;
  const s = String(val).trim();
  if (!s || EMPTY_MARKS.includes(s)) return 0;
  const cleaned = s.replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** บอกว่าช่องนี้ "มีตัวเลขจริง" หรือ "ว่าง/เป็นขีด" — ใช้แยกยอดขาดออกจากยอดศูนย์ */
function hasNumericValue(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  if (!s || EMPTY_MARKS.includes(s)) return false;
  return Number.isFinite(Number(s.replace(/,/g, '')));
}

function findFieldValue(normalizedObj, predicates) {
  for (const [k, v] of Object.entries(normalizedObj)) {
    for (const pred of predicates) {
      if (pred(k)) return v;
    }
  }
  return '';
}

/**
 * หาค่าของฟิลด์หนึ่ง: ชื่อตรงตัวก่อน (และจองคอลัมน์ไว้ไม่ให้ฟิลด์อื่นแย่ง) แล้วค่อยเดาจากคำ
 */
function pickField(normalizedObj, exactNames, fallbackPredicate, used) {
  for (const name of exactNames || []) {
    if (!used.has(name) && Object.prototype.hasOwnProperty.call(normalizedObj, name)) {
      used.add(name);
      return normalizedObj[name];
    }
  }
  if (fallbackPredicate) {
    for (const [k, v] of Object.entries(normalizedObj)) {
      if (used.has(k)) continue;
      if (fallbackPredicate(k)) {
        used.add(k);
        return v;
      }
    }
  }
  return '';
}

function extractEntitlements(normalizedObj) {
  return {
    ucNkp: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('UC') && k.includes('นครพิงค์')])
    ),
    ucMaesa: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('UC') && k.includes('แม่สา')])
    ),
    ucKhajao: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('UC') && k.includes('ขะจาว')])
    ),
    sso: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('ประกันสังคม')])
    ),
    civilServant: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('ข้าราชการ')])
    ),
    selfPay: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('ชำระเงินเอง')])
    ),
    statusProblem: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('ปัญหาสถานะ')])
    ),
    welfare: parseNumericCell(
      findFieldValue(normalizedObj, [(k) => k.includes('อนุเคราะห์')])
    ),
  };
}

/**
 * จัดประเภทผู้สั่งยาเป็น staff | blank | other
 * ห้ามตัดสินว่า blank คือแพทย์ รพ.สต. ที่ชั้นนี้ เพราะต้องรู้วันเริ่มเก็บก่อน
 */
function classifyPrescriber(raw) {
  const value = String(raw === null || raw === undefined ? '' : raw)
    .replace(/\s+/g, ' ')
    .trim();
  if (!value || EMPTY_MARKS.includes(value)) return { prescribedBy: '', prescriberSource: 'blank' };
  if (/^แพทย์\s*staff$/i.test(value)) return { prescribedBy: value, prescriberSource: 'staff' };
  return { prescribedBy: value, prescriberSource: 'other' };
}

function normalizeDatasetRowsWithDropped(rawRows, datasetType) {
  if (!Array.isArray(rawRows)) return { records: [], droppedRows: [] };

  const records = [];
  const droppedRows = [];
  const map = HEADER_MAP[datasetType] || HEADER_MAP.lab;

  for (let index = 0; index < rawRows.length; index += 1) {
    const raw = rawRows[index];
    const normalizedObj = {};
    for (const [k, v] of Object.entries(raw || {})) {
      normalizedObj[cleanHeader(k)] = v;
    }

    const used = new Set();

    const unitName = String(
      pickField(normalizedObj, map.unitName, HEADER_FALLBACK.unitName, used)
    )
      .replace(/\s+/g, ' ')
      .trim();

    if (!unitName) {
      droppedRows.push({ datasetType, unitName: '', reason: 'missing-unit' });
      continue;
    }

    const timestamp = String(
      pickField(normalizedObj, map.timestamp, HEADER_FALLBACK.timestamp, used)
    ).trim();

    const rawOpDate = String(
      pickField(normalizedObj, map.operationDate, HEADER_FALLBACK.operationDate, used)
    ).trim();

    const opDateParsed = parseDateString(rawOpDate);
    const timestampParsed = parseDateString(timestamp);
    const operationDate = opDateParsed
      ? toDateKey(rawOpDate)
      : timestampParsed
        ? toDateKey(timestamp)
        : '';

    if (!operationDate) {
      droppedRows.push({
        datasetType,
        unitName,
        reason: 'invalid-date',
        operationDateRaw: rawOpDate,
      });
      continue;
    }

    const parsedDate = parseDateString(operationDate);
    if (!parsedDate) {
      droppedRows.push({
        datasetType,
        unitName,
        reason: 'invalid-date',
        operationDateRaw: rawOpDate,
      });
      continue;
    }

    const serviceModeRaw = pickField(
      normalizedObj,
      map.serviceMode,
      (k) =>
        datasetType === 'lab'
          ? k.includes('ลักษณะการส่งสิ่งส่งตรวจ')
          : k.includes('ลักษณะการรับยา'),
      used
    );

    const serviceMode = String(serviceModeRaw || 'ไม่ระบุ').replace(/\s+/g, ' ').trim();
    const entitlements = extractEntitlements(normalizedObj);
    const computedTotal = ENTITLEMENT_FIELDS.reduce(
      (sum, f) => sum + (entitlements[f.key] || 0),
      0
    );

    const reportedTotalRaw = pickField(normalizedObj, map.total, HEADER_FALLBACK.total, used);
    const reportedTotal = parseNumericCell(reportedTotalRaw);
    const reportedTotalPresent = hasNumericValue(reportedTotalRaw);
    const total = reportedTotal > 0 ? reportedTotal : computedTotal;
    const hasMismatch = reportedTotalPresent && reportedTotal !== computedTotal;

    const prescriberRaw = String(
      pickField(normalizedObj, map.prescribedBy, HEADER_FALLBACK.prescribedBy, used)
    );
    const { prescribedBy, prescriberSource } = classifyPrescriber(prescriberRaw);

    const fiscalYear = getThaiFiscalYear(operationDate);
    const quarter = getThaiFiscalQuarter(operationDate);
    const dayOfWeek = getDayOfWeekFromDateKey(operationDate);
    const hasValidLag = Boolean(opDateParsed && timestampParsed);
    const lagDays = hasValidLag ? diffDays(operationDate, toDateKey(timestamp)) : null;

    records.push({
      id: `${datasetType}-${index}-${operationDate}`,
      datasetType, // 'lab' | 'drug'
      datasetLabel: datasetType === 'lab' ? 'ส่งสิ่งส่งตรวจ (Lab)' : 'เบิกยา รพ.สต.',
      timestamp,
      operationDate,
      yearCe: parsedDate.year,
      month: parsedDate.month,
      day: parsedDate.day,
      monthKey: `${parsedDate.year}-${String(parsedDate.month).padStart(2, '0')}`,
      fiscalYear,
      quarter,
      dayOfWeek,
      lagDays,
      hasValidLag,
      unitName,
      serviceMode,
      prescribedBy,
      prescriberSource,
      dataFlags: {
        invalidOperationDate: Boolean(rawOpDate) && !opDateParsed,
        invalidTimestamp: Boolean(timestamp) && !timestampParsed,
        hasValidLag,
        negativeLag: hasValidLag && lagDays < 0,
        missingReportedTotal: !reportedTotalPresent,
      },
      entitlements,
      computedTotal,
      reportedTotal,
      total,
      hasMismatch,
    });
  }

  return { records, droppedRows };
}

export function normalizeDatasetRows(rawRows, datasetType) {
  return normalizeDatasetRowsWithDropped(rawRows, datasetType).records;
}

export function normalizeAllData(labRawRows, drugRawRows) {
  const lab = normalizeDatasetRowsWithDropped(labRawRows, 'lab');
  const drug = normalizeDatasetRowsWithDropped(drugRawRows, 'drug');
  const allRecords = [...lab.records, ...drug.records].sort((a, b) =>
    b.operationDate.localeCompare(a.operationDate)
  );
  return {
    labRecords: lab.records,
    drugRecords: drug.records,
    allRecords,
    droppedRows: lab.droppedRows.concat(drug.droppedRows),
  };
}
