/**
 * ตรรกะสำหรับจัดเรียงแถวรายงาน (Sort) และสร้างหัวรายงานทะเบียนแบบต้นแบบ
 * แยกเป็น pure functions เพื่อรองรับการทดสอบและการแสดงผลที่สม่ำเสมอ
 */

import {
  formatThaiDate,
  getCalendarBeYearForFiscalMonth,
  getThaiMonthLabel,
} from './thaiTime.js';

export const REGISTER_ENTITLEMENT_HEADERS = {
  ucNkp: 'สิทธิ UC นครพิงค์ จำนวน (ราย)',
  ucMaesa: 'สิทธิ UC แม่สา จำนวน (ราย)',
  ucKhajao: 'สิทธิ UC ขะจาว จำนวน (ราย)',
  sso: 'สิทธิ ประกันสังคม นครพิงค์ จำนวน (ราย)',
  civilServant: 'สิทธิ ข้าราชการ จำนวน (ราย)',
  selfPay: 'สิทธิ ชำระเงินเอง จำนวน (ราย)',
  statusProblem: 'ผู้มีปัญหาสถานะทางสิทธิ์',
  welfare: 'อนุเคราะห์',
};

const SORT_OPTIONS_BY_TYPE = {
  register: [
    { field: 'date', label: 'วันที่ดำเนินการ' },
    { field: 'unit', label: 'รายชื่อ รพ.สต.' },
    { field: 'serviceMode', label: 'ลักษณะบริการ' },
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'ucTotal', label: 'กลุ่ม UC รวม' },
  ],
  unit: [
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'label', label: 'รายชื่อ รพ.สต.' },
    { field: 'sessions', label: 'จำนวนครั้ง' },
    { field: 'labPatients', label: 'Lab (ราย)' },
    { field: 'drugPatients', label: 'ยา (ราย)' },
    { field: 'ucTotal', label: 'กลุ่ม UC รวม' },
  ],
  day: [
    { field: 'date', label: 'วันที่ดำเนินการ' },
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'sessions', label: 'จำนวนครั้ง' },
    { field: 'labPatients', label: 'Lab (ราย)' },
    { field: 'drugPatients', label: 'ยา (ราย)' },
  ],
  month: [
    { field: 'period', label: 'ช่วงเวลา' },
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'sessions', label: 'จำนวนครั้ง' },
    { field: 'labPatients', label: 'Lab (ราย)' },
    { field: 'drugPatients', label: 'ยา (ราย)' },
  ],
  quarter: [
    { field: 'period', label: 'ช่วงเวลา' },
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'sessions', label: 'จำนวนครั้ง' },
    { field: 'labPatients', label: 'Lab (ราย)' },
    { field: 'drugPatients', label: 'ยา (ราย)' },
  ],
  fy: [
    { field: 'period', label: 'ปีงบประมาณ' },
    { field: 'total', label: 'รวมทั้งหมด' },
    { field: 'sessions', label: 'จำนวนครั้ง' },
    { field: 'labPatients', label: 'Lab (ราย)' },
    { field: 'drugPatients', label: 'ยา (ราย)' },
  ],
};

const DEFAULT_SORT_BY_TYPE = {
  register: { field: 'date', dir: 'asc' },
  unit: { field: 'total', dir: 'desc' },
  day: { field: 'date', dir: 'desc' },
  month: { field: 'period', dir: 'asc' },
  quarter: { field: 'period', dir: 'asc' },
  fy: { field: 'period', dir: 'desc' },
};

export function getSortOptionsForReportType(reportType) {
  return SORT_OPTIONS_BY_TYPE[reportType] || SORT_OPTIONS_BY_TYPE.unit;
}

export function getDefaultSortForReportType(reportType) {
  return DEFAULT_SORT_BY_TYPE[reportType] || { field: 'total', dir: 'desc' };
}

export function getUcTotalFromEntitlements(entitlements = {}) {
  return (
    (entitlements.ucNkp || 0) +
    (entitlements.ucMaesa || 0) +
    (entitlements.ucKhajao || 0)
  );
}

function getRowTotal(row) {
  if (typeof row.total === 'number') return row.total;
  if (typeof row.totalPatients === 'number') return row.totalPatients;
  return 0;
}

function compareTextTh(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'th');
}

function compareRegisterTieBreak(a, b) {
  const dateCmp = String(a.operationDate || '').localeCompare(String(b.operationDate || ''));
  if (dateCmp !== 0) return dateCmp;
  const unitCmp = compareTextTh(a.unitName, b.unitName);
  if (unitCmp !== 0) return unitCmp;
  return compareTextTh(a.serviceMode, b.serviceMode);
}

function compareSummaryField(a, b, field) {
  if (field === 'label') {
    return compareTextTh(a.label, b.label);
  }
  if (field === 'date') {
    return String(a.dateKey || a.key || '').localeCompare(String(b.dateKey || b.key || ''));
  }
  if (field === 'period') {
    if (typeof a.sortOrder === 'number' && typeof b.sortOrder === 'number') {
      return a.sortOrder - b.sortOrder;
    }
    return String(a.key || '').localeCompare(String(b.key || ''));
  }
  if (field === 'sessions') {
    return (a.sessions || 0) - (b.sessions || 0);
  }
  if (field === 'labPatients') {
    return (a.labPatients || 0) - (b.labPatients || 0);
  }
  if (field === 'drugPatients') {
    return (a.drugPatients || 0) - (b.drugPatients || 0);
  }
  if (field === 'ucTotal') {
    return getUcTotalFromEntitlements(a.entitlements) - getUcTotalFromEntitlements(b.entitlements);
  }
  // 'total' or fallback
  return getRowTotal(a) - getRowTotal(b);
}

/**
 * จัดเรียงแถวสำหรับหน้าพิมพ์โดยไม่แก้ไขอาเรย์ต้นฉบับ
 */
export function sortPrintRows(rows, reportType, sortField, sortDir = 'asc') {
  if (!Array.isArray(rows)) return [];
  const copy = [...rows];
  const factor = sortDir === 'desc' ? -1 : 1;

  if (reportType === 'register') {
    return copy.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = String(a.operationDate || '').localeCompare(String(b.operationDate || ''));
      } else if (sortField === 'unit') {
        cmp = compareTextTh(a.unitName, b.unitName);
      } else if (sortField === 'serviceMode') {
        cmp = compareTextTh(a.serviceMode, b.serviceMode);
      } else if (sortField === 'ucTotal') {
        cmp =
          getUcTotalFromEntitlements(a.entitlements) -
          getUcTotalFromEntitlements(b.entitlements);
      } else {
        cmp = getRowTotal(a) - getRowTotal(b);
      }
      if (cmp !== 0) return cmp * factor;
      return compareRegisterTieBreak(a, b);
    });
  }

  return copy.sort((a, b) => {
    const cmp = compareSummaryField(a, b, sortField);
    if (cmp !== 0) return cmp * factor;
    return String(a.key || '').localeCompare(String(b.key || ''));
  });
}

/**
 * สร้างหัวข้อรายงานทะเบียนรายรายการแบบต้นแบบตามขอบเขตและช่วงเวลาที่เลือก
 */
export function buildRegisterReportTitle({
  scope = 'ALL',
  month = 'ALL',
  quarter = 'ALL',
  dateStart = '',
  dateEnd = '',
  fiscalYear = 'ALL',
  filteredRecords = [],
} = {}) {
  let baseTitle = 'ทะเบียนสนับสนุนบริการเครือข่าย รพ.นครพิงค์ (ส่งตรวจ Lab และเบิกยา)';
  if (scope === 'lab') {
    baseTitle = 'ทะเบียนสิ่งส่งตรวจทางห้องปฏิบัติการ เครือข่าย รพ.นครพิงค์';
  } else if (scope === 'drug') {
    baseTitle = 'ทะเบียนเบิกยาที่ไม่มีใช้ใน รพ.สต. เครือข่าย รพ.นครพิงค์';
  }

  const parts = [baseTitle];

  if (dateStart || dateEnd) {
    if (dateStart && dateEnd) {
      parts.push(`ช่วงวันที่ ${formatThaiDate(dateStart, true)} – ${formatThaiDate(dateEnd, true)}`);
    } else if (dateStart) {
      parts.push(`ตั้งแต่วันที่ ${formatThaiDate(dateStart, true)}`);
    } else {
      parts.push(`ถึงวันที่ ${formatThaiDate(dateEnd, true)}`);
    }
  } else if (month && month !== 'ALL') {
    const monthName = getThaiMonthLabel(month, false);
    let beYear = getCalendarBeYearForFiscalMonth(fiscalYear, month);
    if (!beYear && Array.isArray(filteredRecords) && filteredRecords.length > 0) {
      const uniqueYears = new Set(
        filteredRecords.map((r) => r.yearCe).filter((y) => typeof y === 'number' && y > 0)
      );
      if (uniqueYears.size === 1) {
        const onlyYear = Array.from(uniqueYears)[0];
        beYear = onlyYear + 543;
      }
    }
    if (monthName) {
      parts.push(`ประจำเดือน ${monthName}${beYear ? ` ${beYear}` : ''}`);
    }
  } else if (quarter && quarter !== 'ALL') {
    parts.push(`ประจำไตรมาส ${quarter}`);
  }

  if (fiscalYear && fiscalYear !== 'ALL') {
    parts.push(`ปีงบประมาณ ${fiscalYear}`);
  }

  return parts.join(' ');
}
