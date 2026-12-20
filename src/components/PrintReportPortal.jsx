import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeAnalytics } from '../utils/analyticsEngine.js';
import { ENTITLEMENT_FIELDS } from '../utils/dataNormalizer.js';
import {
  REGISTER_ENTITLEMENT_HEADERS,
  buildRegisterReportTitle,
  getDefaultSortForReportType,
  getSortOptionsForReportType,
  getUcTotalFromEntitlements,
  sortPrintRows,
} from '../utils/printReportHelpers.js';
import {
  formatThaiDateSlash,
  formatThaiDateTime,
  getThaiMonthLabel,
} from '../utils/thaiTime.js';

const REPORT_TYPES = [
  { id: 'register', label: 'ทะเบียนรายรายการ (แบบต้นแบบ)' },
  { id: 'unit', label: 'ราย รพ.สต. / หน่วยบริการ' },
  { id: 'day', label: 'รายวัน' },
  { id: 'month', label: 'รายเดือน' },
  { id: 'quarter', label: 'รายไตรมาส' },
  { id: 'fy', label: 'รายปีงบประมาณ' },
];

const FISCAL_MONTH_OPTIONS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export default function PrintReportPortal({
  isOpen,
  onClose,
  allRecords,
  selectedFiscalYear,
  fiscalYears,
  unitNames = [],
  serviceModes = [],
  initialFilters = null,
  lastUpdatedLabel,
}) {
  const [reportType, setReportType] = useState('unit');
  const [scope, setScope] = useState('ALL'); // 'ALL' | 'lab' | 'drug'
  const [printFy, setPrintFy] = useState(selectedFiscalYear || 'ALL');
  const [printQuarter, setPrintQuarter] = useState('ALL');
  const [printMonth, setPrintMonth] = useState('ALL');
  const [printDateStart, setPrintDateStart] = useState('');
  const [printDateEnd, setPrintDateEnd] = useState('');
  const [printUnit, setPrintUnit] = useState('ALL');
  const [printServiceMode, setPrintServiceMode] = useState('ALL');
  const [printEntitlement, setPrintEntitlement] = useState('ALL');
  const [filtersExpandedMobile, setFiltersExpandedMobile] = useState(false);
  const [includeKpi, setIncludeKpi] = useState(true);
  const [includeInsights, setIncludeInsights] = useState(true);
  const [orientation, setOrientation] = useState('landscape'); // 'landscape' | 'portrait'
  const [detailLevel, setDetailLevel] = useState('full'); // 'full' | 'compact'
  const [sortField, setSortField] = useState(() => getDefaultSortForReportType('unit').field);
  const [sortDir, setSortDir] = useState(() => getDefaultSortForReportType('unit').dir);

  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    const wasOpen = prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (isOpen && !wasOpen) {
      setPrintFy(initialFilters?.fiscalYear || selectedFiscalYear || 'ALL');
      setScope(initialFilters?.datasetMode || 'ALL');
      setPrintQuarter(initialFilters?.quarter || 'ALL');
      setPrintMonth(initialFilters?.month || 'ALL');
      setPrintDateStart(initialFilters?.dateStart || '');
      setPrintDateEnd(initialFilters?.dateEnd || '');
      setPrintServiceMode(initialFilters?.serviceMode || 'ALL');
      setPrintEntitlement(initialFilters?.entitlementKey || 'ALL');
      setPrintUnit('ALL');
    }
  }, [isOpen, initialFilters, selectedFiscalYear]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('print-portal-active');
    } else {
      document.body.classList.remove('print-portal-active');
    }
    return () => {
      document.body.classList.remove('print-portal-active');
    };
  }, [isOpen]);

  const handleReportTypeChange = (nextType) => {
    setReportType(nextType);
    const defaultSort = getDefaultSortForReportType(nextType);
    setSortField(defaultSort.field);
    setSortDir(defaultSort.dir);
  };

  const handleResetSubFilters = () => {
    setPrintQuarter('ALL');
    setPrintMonth('ALL');
    setPrintDateStart('');
    setPrintDateEnd('');
    setPrintUnit('ALL');
    setPrintServiceMode('ALL');
    setPrintEntitlement('ALL');
  };

  const activeSubFilterCount = useMemo(() => {
    let count = 0;
    if (printQuarter !== 'ALL') count += 1;
    if (printMonth !== 'ALL') count += 1;
    if (printDateStart) count += 1;
    if (printDateEnd) count += 1;
    if (printUnit !== 'ALL') count += 1;
    if (printServiceMode !== 'ALL') count += 1;
    if (printEntitlement !== 'ALL') count += 1;
    return count;
  }, [
    printQuarter,
    printMonth,
    printDateStart,
    printDateEnd,
    printUnit,
    printServiceMode,
    printEntitlement,
  ]);

  const printAnalytics = useMemo(() => {
    return computeAnalytics(allRecords, {
      fiscalYear: printFy,
      datasetMode: scope,
      quarter: printQuarter,
      month: printMonth,
      dateStart: printDateStart,
      dateEnd: printDateEnd,
      unitName: printUnit,
      serviceMode: printServiceMode,
      entitlementKey: printEntitlement,
    });
  }, [
    allRecords,
    printFy,
    scope,
    printQuarter,
    printMonth,
    printDateStart,
    printDateEnd,
    printUnit,
    printServiceMode,
    printEntitlement,
  ]);

  const sortOptions = useMemo(
    () => getSortOptionsForReportType(reportType),
    [reportType]
  );

  const sortedRegisterRows = useMemo(() => {
    if (reportType !== 'register') return [];
    const rows = printAnalytics.filtered.map((r) => ({
      key: r.id,
      operationDate: r.operationDate,
      dateLabel: formatThaiDateSlash(r.operationDate),
      unitName: r.unitName,
      serviceMode: r.serviceMode,
      datasetType: r.datasetType,
      entitlements: r.entitlements,
      total: r.total,
    }));
    return sortPrintRows(rows, 'register', sortField, sortDir);
  }, [reportType, printAnalytics.filtered, sortField, sortDir]);

  const sortedSummaryRows = useMemo(() => {
    if (reportType === 'register') return [];
    let baseRows = [];
    if (reportType === 'unit') {
      baseRows = printAnalytics.byUnit.map((u) => ({
        key: u.unitName,
        label: u.unitName,
        subLabel: u.serviceModesList.join(', '),
        sessions: u.totalSessions,
        labPatients: u.labPatients,
        drugPatients: u.drugPatients,
        totalPatients: u.totalPatients,
        entitlements: u.entitlements,
      }));
    } else if (reportType === 'day') {
      baseRows = printAnalytics.byDay.map((d) => ({
        key: d.dateKey,
        dateKey: d.dateKey,
        label: d.dateLabel,
        subLabel: `${d.unitCount} แห่ง`,
        sessions: d.totalSessions,
        labPatients: d.labPatients,
        drugPatients: d.drugPatients,
        totalPatients: d.totalPatients,
        entitlements: d.entitlements,
      }));
    } else if (reportType === 'month') {
      baseRows = printAnalytics.byMonth.map((m) => ({
        key: m.monthKey,
        sortOrder: m.yearCe * 100 + m.month,
        label: m.fullLabel,
        subLabel: `${m.unitCount} แห่ง`,
        sessions: m.totalSessions,
        labPatients: m.labPatients,
        drugPatients: m.drugPatients,
        totalPatients: m.totalPatients,
        entitlements: m.entitlements,
      }));
    } else if (reportType === 'quarter') {
      baseRows = printAnalytics.byQuarter.map((q) => ({
        key: q.quarterKey,
        sortOrder: q.fiscalYear * 10 + q.quarter,
        label: q.label,
        subLabel: `${q.unitCount} แห่ง`,
        sessions: q.totalSessions,
        labPatients: q.labPatients,
        drugPatients: q.drugPatients,
        totalPatients: q.totalPatients,
        entitlements: q.entitlements,
      }));
    } else {
      baseRows = printAnalytics.byFiscalYear.map((fy) => ({
        key: String(fy.fiscalYear),
        sortOrder: fy.fiscalYear,
        label: fy.label,
        subLabel: `${fy.unitCount} แห่ง`,
        sessions: fy.totalSessions,
        labPatients: fy.labPatients,
        drugPatients: fy.drugPatients,
        totalPatients: fy.totalPatients,
        entitlements: fy.entitlements,
      }));
    }
    return sortPrintRows(baseRows, reportType, sortField, sortDir);
  }, [reportType, printAnalytics, sortField, sortDir]);

  const columnTotals = useMemo(() => {
    const totals = {
      sessions: 0,
      labPatients: 0,
      drugPatients: 0,
      totalPatients: 0,
      ucTotal: 0,
      otherTotal: 0,
      entitlements: {},
    };
    for (const f of ENTITLEMENT_FIELDS) totals.entitlements[f.key] = 0;

    if (reportType === 'register') {
      totals.sessions = sortedRegisterRows.length;
      for (const r of sortedRegisterRows) {
        totals.totalPatients += r.total;
        if (r.datasetType === 'lab') totals.labPatients += r.total;
        else totals.drugPatients += r.total;
        const rowUc = getUcTotalFromEntitlements(r.entitlements);
        const rowOther = Math.max(0, r.total - rowUc);
        totals.ucTotal += rowUc;
        totals.otherTotal += rowOther;
        for (const f of ENTITLEMENT_FIELDS) {
          totals.entitlements[f.key] += r.entitlements[f.key] || 0;
        }
      }
      return totals;
    }

    for (const r of sortedSummaryRows) {
      totals.sessions += r.sessions;
      totals.labPatients += r.labPatients;
      totals.drugPatients += r.drugPatients;
      totals.totalPatients += r.totalPatients;
      const rowUc = getUcTotalFromEntitlements(r.entitlements);
      const rowOther = Math.max(0, r.totalPatients - rowUc);
      totals.ucTotal += rowUc;
      totals.otherTotal += rowOther;
      for (const f of ENTITLEMENT_FIELDS) {
        totals.entitlements[f.key] += r.entitlements[f.key] || 0;
      }
    }
    return totals;
  }, [reportType, sortedRegisterRows, sortedSummaryRows]);

  if (!isOpen) return null;

  const isRegister = reportType === 'register';
  const safeOrientation = orientation === 'portrait' ? 'portrait' : 'landscape';
  const isPortrait = safeOrientation === 'portrait';
  const isCompact = detailLevel === 'compact';
  const activeReportMeta = REPORT_TYPES.find((t) => t.id === reportType);
  const scopeLabel =
    scope === 'ALL'
      ? 'รวมงานส่งสิ่งส่งตรวจ (Lab) และเบิกยา รพ.สต.'
      : scope === 'lab'
        ? 'เฉพาะรายการสนับสนุนส่งสิ่งส่งตรวจทางห้องปฏิบัติการ (Lab)'
        : 'เฉพาะทะเบียนเบิกยาที่ไม่มีใช้ใน รพ.สต.';

  const registerServiceModeHeader =
    scope === 'lab'
      ? 'ลักษณะการส่งสิ่งส่งตรวจ'
      : scope === 'drug'
        ? 'ลักษณะการรับยา'
        : 'ลักษณะบริการ';

  const registerTitle = buildRegisterReportTitle({
    scope,
    month: printMonth,
    quarter: printQuarter,
    dateStart: printDateStart,
    dateEnd: printDateEnd,
    fiscalYear: printFy,
    filteredRecords: printAnalytics.filtered,
  });

  const extraFilterParts = [];
  if (printUnit !== 'ALL') extraFilterParts.push(`หน่วยบริการ: ${printUnit}`);
  if (printQuarter !== 'ALL') extraFilterParts.push(`ไตรมาส ${printQuarter}`);
  if (printMonth !== 'ALL') extraFilterParts.push(`เดือน${getThaiMonthLabel(printMonth, false)}`);
  if (printServiceMode !== 'ALL') extraFilterParts.push(`ลักษณะ: ${printServiceMode}`);
  if (printEntitlement !== 'ALL') {
    const entMeta = ENTITLEMENT_FIELDS.find((f) => f.key === printEntitlement);
    extraFilterParts.push(`สิทธิ: ${entMeta ? entMeta.shortLabel : printEntitlement}`);
  }

  const pageCssRule = `@page { size: A4 ${safeOrientation}; margin: ${isPortrait ? '9mm' : '10mm'}; }`;

  const content = (
    <div
      className="print-portal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าและตัวอย่างพิมพ์รายงาน A4"
    >
      <style>{pageCssRule}</style>

      {/* Toolbar (hidden on print) */}
      <div className="print-toolbar-card no-print">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h5 className="fw-bold mb-1">
              <i className="bi bi-printer-fill text-danger me-2" />
              ตั้งค่าพิมพ์รายงานสรุปผลการดำเนินงาน (ขนาด A4 {isPortrait ? 'แนวตั้ง' : 'แนวนอน'})
            </h5>
            <div className="small text-secondary">
              เลือกรูปแบบรายงาน กรองรายเดือน/ช่วงวันที่/รพ.สต. เรียงลำดับข้อมูล และตั้งค่าหน้ากระดาษได้อิสระ
            </div>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-pastel-primary px-4"
              onClick={() => window.print()}
            >
              <i className="bi bi-printer me-2" />
              สั่งพิมพ์ / บันทึกเป็น PDF
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary rounded-pill px-3"
              onClick={onClose}
            >
              ปิด
            </button>
          </div>
        </div>

        <hr className="my-3" />

        {/* Toolbar Row 1: Format, Scope, Orientation, Detail, Sort, Display toggles */}
        <div className="row g-2 align-items-end">
          <div className="col-12 col-sm-6 col-lg-3">
            <label htmlFor="print-report-type" className="form-label small fw-semibold mb-1">
              รูปแบบรายงาน
            </label>
            <select
              id="print-report-type"
              className="form-select form-select-sm"
              value={reportType}
              onChange={(e) => handleReportTypeChange(e.target.value)}
            >
              {REPORT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-sm-6 col-lg-2">
            <label htmlFor="print-scope" className="form-label small fw-semibold mb-1">
              ขอบเขตข้อมูล
            </label>
            <select
              id="print-scope"
              className="form-select form-select-sm"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="ALL">รวม Lab + เบิกยา</option>
              <option value="lab">เฉพาะ Lab</option>
              <option value="drug">เฉพาะเบิกยา รพ.สต.</option>
            </select>
          </div>

          <div className="col-12 col-sm-6 col-lg-3">
            <label className="form-label small fw-semibold mb-1">วางกระดาษ A4</label>
            <div className="btn-group btn-group-sm w-100" role="group" aria-label="เลือกแนวการวางกระดาษ">
              <button
                type="button"
                className={`btn text-nowrap ${orientation === 'landscape' ? 'btn-pastel-primary' : 'btn-pastel-soft'}`}
                onClick={() => setOrientation('landscape')}
              >
                <i className="bi bi-file-earmark-break me-1" />
                แนวนอน
              </button>
              <button
                type="button"
                className={`btn text-nowrap ${orientation === 'portrait' ? 'btn-pastel-primary' : 'btn-pastel-soft'}`}
                onClick={() => setOrientation('portrait')}
              >
                <i className="bi bi-file-earmark-text me-1" />
                แนวตั้ง
              </button>
            </div>
          </div>

          <div className="col-6 col-sm-6 col-lg-2">
            <label htmlFor="print-detail-level" className="form-label small fw-semibold mb-1">
              ความละเอียดตาราง
            </label>
            <select
              id="print-detail-level"
              className="form-select form-select-sm"
              value={detailLevel}
              onChange={(e) => setDetailLevel(e.target.value)}
            >
              <option value="full">ครบทั้ง 8 สิทธิ</option>
              <option value="compact">แบบสรุปย่อ (กลุ่ม UC)</option>
            </select>
          </div>

          <div className="col-6 col-sm-6 col-lg-2">
            <label htmlFor="print-sort-field" className="form-label small fw-semibold mb-1">
              เรียงลำดับ
            </label>
            <div className="input-group input-group-sm">
              <select
                id="print-sort-field"
                className="form-select form-select-sm"
                value={sortField}
                onChange={(e) => setSortField(e.target.value)}
              >
                {sortOptions.map((opt) => (
                  <option key={opt.field} value={opt.field}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-pastel-soft"
                title={sortDir === 'asc' ? 'น้อยไปมาก / เก่าไปใหม่' : 'มากไปน้อย / ใหม่ไปเก่า'}
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              >
                <i className={`bi ${sortDir === 'asc' ? 'bi-sort-up' : 'bi-sort-down'}`} />
              </button>
            </div>
          </div>

          <div className="col-12 col-lg-12 d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1">
            <div className="d-flex flex-wrap gap-3">
              <div className="form-check mb-0">
                <input
                  id="chk-include-kpi"
                  className="form-check-input"
                  type="checkbox"
                  checked={includeKpi}
                  onChange={(e) => setIncludeKpi(e.target.checked)}
                />
                <label className="form-check-label small" htmlFor="chk-include-kpi">
                  กล่อง KPI
                </label>
              </div>
              <div className="form-check mb-0">
                <input
                  id="chk-include-insights"
                  className="form-check-input"
                  type="checkbox"
                  checked={includeInsights}
                  onChange={(e) => setIncludeInsights(e.target.checked)}
                />
                <label className="form-check-label small" htmlFor="chk-include-insights">
                  บทสรุป
                </label>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-sm btn-pastel-soft d-lg-none"
              onClick={() => setFiltersExpandedMobile((v) => !v)}
              aria-expanded={filtersExpandedMobile}
            >
              <i className="bi bi-funnel me-1" />
              ตัวกรองละเอียด
              {activeSubFilterCount > 0 && (
                <span className="badge rounded-pill bg-danger text-white ms-1">
                  {activeSubFilterCount}
                </span>
              )}
              <i className={`bi ${filtersExpandedMobile ? 'bi-chevron-up' : 'bi-chevron-down'} ms-1 small`} />
            </button>
          </div>
        </div>

        {/* Toolbar Row 2: Fine-grained Filters (collapsible on < lg) */}
        <div
          className={`row g-2 align-items-end mt-1 pt-2 border-top ${
            filtersExpandedMobile ? 'd-flex' : 'd-none d-lg-flex'
          }`}
        >
          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-fy" className="form-label small fw-semibold mb-1">
              ปีงบประมาณ
            </label>
            <select
              id="print-fy"
              className="form-select form-select-sm"
              value={printFy}
              onChange={(e) => setPrintFy(e.target.value)}
            >
              <option value="ALL">ทุกปีงบประมาณ</option>
              {fiscalYears.map((fy) => (
                <option key={fy} value={String(fy)}>
                  ปีงบประมาณ {fy}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-quarter" className="form-label small fw-semibold mb-1">
              ไตรมาส
            </label>
            <select
              id="print-quarter"
              className="form-select form-select-sm"
              value={printQuarter}
              onChange={(e) => setPrintQuarter(e.target.value)}
            >
              <option value="ALL">ทุกไตรมาส</option>
              <option value="1">Q1 (ต.ค.–ธ.ค.)</option>
              <option value="2">Q2 (ม.ค.–มี.ค.)</option>
              <option value="3">Q3 (เม.ย.–มิ.ย.)</option>
              <option value="4">Q4 (ก.ค.–ก.ย.)</option>
            </select>
          </div>

          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-month" className="form-label small fw-semibold mb-1">
              เดือน
            </label>
            <select
              id="print-month"
              className="form-select form-select-sm"
              value={printMonth}
              onChange={(e) => setPrintMonth(e.target.value)}
            >
              <option value="ALL">ทุกเดือน</option>
              {FISCAL_MONTH_OPTIONS.map((m) => (
                <option key={m} value={String(m)}>
                  {getThaiMonthLabel(m, false)}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-date-start" className="form-label small fw-semibold mb-1">
              ตั้งแต่วันที่
            </label>
            <input
              id="print-date-start"
              type="date"
              className="form-control form-control-sm"
              value={printDateStart}
              onChange={(e) => setPrintDateStart(e.target.value)}
            />
          </div>

          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-date-end" className="form-label small fw-semibold mb-1">
              ถึงวันที่
            </label>
            <input
              id="print-date-end"
              type="date"
              className="form-control form-control-sm"
              value={printDateEnd}
              onChange={(e) => setPrintDateEnd(e.target.value)}
            />
          </div>

          <div className="col-6 col-sm-4 col-lg-2">
            <label htmlFor="print-unit" className="form-label small fw-semibold mb-1">
              รพ.สต. / หน่วยบริการ
            </label>
            <select
              id="print-unit"
              className="form-select form-select-sm"
              value={printUnit}
              onChange={(e) => setPrintUnit(e.target.value)}
            >
              <option value="ALL">ทุกหน่วยบริการ ({unitNames.length})</option>
              {unitNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-sm-6 col-lg-2">
            <label htmlFor="print-service-mode" className="form-label small fw-semibold mb-1">
              ลักษณะบริการ
            </label>
            <select
              id="print-service-mode"
              className="form-select form-select-sm"
              value={printServiceMode}
              onChange={(e) => setPrintServiceMode(e.target.value)}
            >
              <option value="ALL">ทั้งหมด</option>
              {serviceModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-sm-6 col-lg-2">
            <label htmlFor="print-entitlement" className="form-label small fw-semibold mb-1">
              สิทธิการรักษา
            </label>
            <select
              id="print-entitlement"
              className="form-select form-select-sm"
              value={printEntitlement}
              onChange={(e) => setPrintEntitlement(e.target.value)}
            >
              <option value="ALL">ทุกสิทธิการรักษา</option>
              {ENTITLEMENT_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          {activeSubFilterCount > 0 && (
            <div className="col-12 col-lg-8 d-flex justify-content-end pt-1">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                onClick={handleResetSubFilters}
              >
                <i className="bi bi-arrow-counterclockwise me-1" />
                ล้างตัวกรองละเอียด ({activeSubFilterCount})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* A4 Sheet (Landscape or Portrait) */}
      <div className="print-preview-scroll">
        <div className={isPortrait ? 'a4-sheet-portrait' : 'a4-sheet-landscape'}>
        <div className="d-flex justify-content-between align-items-start border-bottom border-2 pb-2 mb-3 gap-2">
          <div>
            <h2 className={`${isPortrait ? 'h6' : 'h5'} fw-bold mb-1`}>
              {isRegister
                ? registerTitle
                : `รายงานสรุปผลการดำเนินงานสนับสนุนเครือข่ายบริการปฐมภูมิ (${activeReportMeta?.label})`}
            </h2>
            <div className="small text-secondary" style={isPortrait ? { fontSize: '8.2pt' } : undefined}>
              ขอบเขต: {scopeLabel} | ปีงบประมาณ: {printFy === 'ALL' ? 'ทั้งหมด' : printFy} | ช่วงข้อมูล:{' '}
              {printAnalytics.summary.dateRangeStart} – {printAnalytics.summary.dateRangeEnd}
              {extraFilterParts.length > 0 ? ` | ${extraFilterParts.join(' · ')}` : ''}
              {isRegister ? ` | จำนวน ${sortedRegisterRows.length.toLocaleString()} รายการ` : ''}
            </div>
          </div>
          <div className="text-end small text-secondary flex-shrink-0" style={isPortrait ? { fontSize: '8pt' } : undefined}>
            <div>อัปเดตข้อมูลล่าสุด: {lastUpdatedLabel}</div>
            <div>พิมพ์เมื่อ: {formatThaiDateTime(new Date())}</div>
          </div>
        </div>

        {/* Print KPI strip */}
        {includeKpi && (
          <div className="row g-2 mb-3">
            <div className="col-3">
              <div className="print-summary-box text-center">
                <div className="small text-secondary" style={isPortrait ? { fontSize: '8pt' } : undefined}>
                  ผู้รับบริการรวม
                </div>
                <div className={`fw-bold ${isPortrait ? 'fs-6' : 'fs-5'}`}>
                  {printAnalytics.summary.totalPatients.toLocaleString()} ราย
                </div>
              </div>
            </div>
            <div className="col-3">
              <div className="print-summary-box text-center">
                <div className="small text-secondary" style={isPortrait ? { fontSize: '8pt' } : undefined}>
                  จำนวนครั้งสนับสนุน
                </div>
                <div className={`fw-bold ${isPortrait ? 'fs-6' : 'fs-5'}`}>
                  {printAnalytics.summary.totalSessions.toLocaleString()} ครั้ง
                </div>
              </div>
            </div>
            <div className="col-3">
              <div className="print-summary-box text-center">
                <div className="small text-secondary" style={isPortrait ? { fontSize: '8pt' } : undefined}>
                  ส่งตรวจ Lab / เบิกยา
                </div>
                <div className="fw-bold" style={isPortrait ? { fontSize: '9pt' } : undefined}>
                  {printAnalytics.summary.labPatients.toLocaleString()} /{' '}
                  {printAnalytics.summary.drugPatients.toLocaleString()} ราย
                </div>
              </div>
            </div>
            <div className="col-3">
              <div className="print-summary-box text-center">
                <div className="small text-secondary" style={isPortrait ? { fontSize: '8pt' } : undefined}>
                  หน่วยบริการรับบริการ
                </div>
                <div className={`fw-bold ${isPortrait ? 'fs-6' : 'fs-5'}`}>
                  {printAnalytics.summary.activeUnitsCount} แห่ง
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Report Table */}
        {isRegister ? (
          isCompact ? (
            <table className="a4-print-table mb-3">
              <thead>
                <tr>
                  <th style={{ width: '13%' }}>วันที่ดำเนินการ</th>
                  <th style={{ width: '31%' }}>รายชื่อ รพ.สต.</th>
                  <th style={{ width: '22%' }}>{registerServiceModeHeader}</th>
                  <th style={{ width: '11%' }}>กลุ่ม UC รวม</th>
                  <th style={{ width: '11%' }}>สิทธิอื่นๆ</th>
                  <th style={{ width: '12%' }}>รวมทั้งหมด</th>
                </tr>
              </thead>
              <tbody>
                {sortedRegisterRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-3">
                      ไม่มีข้อมูลในช่วงที่เลือก
                    </td>
                  </tr>
                ) : (
                  sortedRegisterRows.map((row) => {
                    const ucTotal = getUcTotalFromEntitlements(row.entitlements);
                    const otherTotal = Math.max(0, row.total - ucTotal);
                    return (
                      <tr key={row.key}>
                        <td className="text-center">{row.dateLabel}</td>
                        <td className="fw-semibold">{row.unitName}</td>
                        <td className="text-center">
                          {scope === 'ALL' && (
                            <span className="register-type-tag me-1">
                              {row.datasetType === 'lab' ? 'Lab' : 'ยา'}
                            </span>
                          )}
                          {row.serviceMode}
                        </td>
                        <td className="text-end">{ucTotal ? ucTotal.toLocaleString() : '-'}</td>
                        <td className="text-end">{otherTotal ? otherTotal.toLocaleString() : '-'}</td>
                        <td className="text-end fw-bold">{row.total.toLocaleString()}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-center">
                    รวมทั้งหมด ({sortedRegisterRows.length.toLocaleString()} รายการ)
                  </td>
                  <td className="text-end">{columnTotals.ucTotal.toLocaleString()}</td>
                  <td className="text-end">{columnTotals.otherTotal.toLocaleString()}</td>
                  <td className="text-end">{columnTotals.totalPatients.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table
              className={`a4-print-table a4-register-table mb-3 ${
                isPortrait ? 'a4-table-portrait-full' : ''
              }`}
            >
              <thead>
                <tr>
                  <th style={{ width: isPortrait ? '10%' : '8%' }}>วันที่ดำเนินการ</th>
                  <th style={{ width: isPortrait ? '19%' : '18%' }}>รายชื่อ รพ.สต.</th>
                  <th style={{ width: isPortrait ? '11%' : '11%' }}>{registerServiceModeHeader}</th>
                  {ENTITLEMENT_FIELDS.map((f) => (
                    <th key={f.key} style={{ width: isPortrait ? '6.5%' : '6.8%' }}>
                      {REGISTER_ENTITLEMENT_HEADERS[f.key] || f.label}
                    </th>
                  ))}
                  <th style={{ width: isPortrait ? '8%' : '8.6%' }}>รวมทั้งหมด</th>
                </tr>
              </thead>
              <tbody>
                {sortedRegisterRows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="text-center py-3">
                      ไม่มีข้อมูลในช่วงที่เลือก
                    </td>
                  </tr>
                ) : (
                  sortedRegisterRows.map((row) => (
                    <tr key={row.key}>
                      <td className="text-center">{row.dateLabel}</td>
                      <td>{row.unitName}</td>
                      <td className="text-center">
                        {scope === 'ALL' && (
                          <span className="register-type-tag me-1">
                            {row.datasetType === 'lab' ? 'Lab' : 'ยา'}
                          </span>
                        )}
                        {row.serviceMode}
                      </td>
                      {ENTITLEMENT_FIELDS.map((f) => (
                        <td key={f.key} className="text-end">
                          {row.entitlements[f.key] ? row.entitlements[f.key].toLocaleString() : '-'}
                        </td>
                      ))}
                      <td className="text-end fw-bold">{row.total.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-center">
                    รวมทั้งหมด ({sortedRegisterRows.length.toLocaleString()} รายการ)
                  </td>
                  {ENTITLEMENT_FIELDS.map((f) => (
                    <td key={f.key} className="text-end">
                      {columnTotals.entitlements[f.key].toLocaleString()}
                    </td>
                  ))}
                  <td className="text-end">{columnTotals.totalPatients.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          )
        ) : isCompact ? (
          <table className="a4-print-table mb-3">
            <thead>
              <tr>
                <th style={{ width: '5%' }}>ที่</th>
                <th style={{ width: '35%' }}>
                  {reportType === 'unit' ? 'รายชื่อ รพ.สต. / หน่วยบริการ' : 'ช่วงเวลา / วันที่'}
                </th>
                <th style={{ width: '8%' }}>ครั้ง</th>
                <th style={{ width: '10%' }}>Lab (ราย)</th>
                <th style={{ width: '10%' }}>ยา (ราย)</th>
                <th style={{ width: '11%' }}>กลุ่ม UC รวม</th>
                <th style={{ width: '10%' }}>สิทธิอื่นๆ</th>
                <th style={{ width: '11%' }}>รวม (ราย)</th>
              </tr>
            </thead>
            <tbody>
              {sortedSummaryRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-3">
                    ไม่มีข้อมูลในช่วงที่เลือก
                  </td>
                </tr>
              ) : (
                sortedSummaryRows.map((row, idx) => {
                  const ucTotal = getUcTotalFromEntitlements(row.entitlements);
                  const otherTotal = Math.max(0, row.totalPatients - ucTotal);
                  return (
                    <tr key={row.key}>
                      <td className="text-center">{idx + 1}</td>
                      <td>
                        <div className="fw-semibold">{row.label}</div>
                        {reportType !== 'unit' && (
                          <div style={{ fontSize: '7.5pt', color: '#64748b' }}>{row.subLabel}</div>
                        )}
                      </td>
                      <td className="text-end">{row.sessions.toLocaleString()}</td>
                      <td className="text-end">{row.labPatients.toLocaleString()}</td>
                      <td className="text-end">{row.drugPatients.toLocaleString()}</td>
                      <td className="text-end">{ucTotal.toLocaleString()}</td>
                      <td className="text-end">{otherTotal.toLocaleString()}</td>
                      <td className="text-end fw-bold">{row.totalPatients.toLocaleString()}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2} className="text-center">
                  รวมทั้งหมด
                </td>
                <td className="text-end">{columnTotals.sessions.toLocaleString()}</td>
                <td className="text-end">{columnTotals.labPatients.toLocaleString()}</td>
                <td className="text-end">{columnTotals.drugPatients.toLocaleString()}</td>
                <td className="text-end">{columnTotals.ucTotal.toLocaleString()}</td>
                <td className="text-end">{columnTotals.otherTotal.toLocaleString()}</td>
                <td className="text-end">{columnTotals.totalPatients.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <table
            className={`a4-print-table mb-3 ${isPortrait ? 'a4-table-portrait-full' : ''}`}
          >
            <thead>
              <tr>
                <th style={{ width: '4%' }}>ที่</th>
                <th style={{ width: isPortrait ? '22%' : '21%' }}>
                  {reportType === 'unit' ? 'รายชื่อ รพ.สต. / หน่วยบริการ' : 'ช่วงเวลา / วันที่'}
                </th>
                <th style={{ width: isPortrait ? '5%' : '6%' }}>ครั้ง</th>
                <th style={{ width: isPortrait ? '6%' : '7%' }}>Lab</th>
                <th style={{ width: isPortrait ? '6%' : '7%' }}>ยา</th>
                {ENTITLEMENT_FIELDS.map((f) => (
                  <th key={f.key} style={{ width: '6%' }}>
                    {f.shortLabel}
                  </th>
                ))}
                <th style={{ width: isPortrait ? '9%' : '7%' }}>รวม</th>
              </tr>
            </thead>
            <tbody>
              {sortedSummaryRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="text-center py-3">
                    ไม่มีข้อมูลในช่วงที่เลือก
                  </td>
                </tr>
              ) : (
                sortedSummaryRows.map((row, idx) => (
                  <tr key={row.key}>
                    <td className="text-center">{idx + 1}</td>
                    <td>
                      <div className="fw-semibold">{row.label}</div>
                      {reportType !== 'unit' && (
                        <div style={{ fontSize: isPortrait ? '6.6pt' : '7.5pt', color: '#64748b' }}>
                          {row.subLabel}
                        </div>
                      )}
                    </td>
                    <td className="text-end">{row.sessions.toLocaleString()}</td>
                    <td className="text-end">{row.labPatients.toLocaleString()}</td>
                    <td className="text-end">{row.drugPatients.toLocaleString()}</td>
                    {ENTITLEMENT_FIELDS.map((f) => (
                      <td key={f.key} className="text-end">
                        {row.entitlements[f.key] ? row.entitlements[f.key].toLocaleString() : '-'}
                      </td>
                    ))}
                    <td className="text-end fw-bold">{row.totalPatients.toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2} className="text-center">
                  รวมทั้งหมด
                </td>
                <td className="text-end">{columnTotals.sessions.toLocaleString()}</td>
                <td className="text-end">{columnTotals.labPatients.toLocaleString()}</td>
                <td className="text-end">{columnTotals.drugPatients.toLocaleString()}</td>
                {ENTITLEMENT_FIELDS.map((f) => (
                  <td key={f.key} className="text-end">
                    {columnTotals.entitlements[f.key].toLocaleString()}
                  </td>
                ))}
                <td className="text-end">{columnTotals.totalPatients.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* Insights & Next-step recommendations */}
        {includeInsights && (
          <div
            className="print-summary-box mb-3"
            style={{ fontSize: isPortrait ? '8pt' : '8.8pt' }}
          >
            <div className="fw-bold mb-1">สรุปผลการวิเคราะห์และแนวทางการดำเนินงานครั้งต่อไป</div>
            <div className="mb-1">{printAnalytics.insights.executiveParagraph}</div>
            {printAnalytics.insights.recommendations.slice(0, 3).map((rec, i) => (
              <div key={rec.id} className="mt-1">
                <strong>
                  {i + 1}. {rec.category}:
                </strong>{' '}
                {rec.action}
              </div>
            ))}
          </div>
        )}

        {/* Signature Block */}
        <div
          className={`print-signature-grid ${isPortrait ? 'is-portrait' : ''}`}
          style={{ fontSize: isPortrait ? '8.2pt' : '9pt' }}
        >
          <div className="text-center">
            <div>ลงชื่อ .................................................... ผู้จัดทำรายงาน</div>
            <div className="mt-1">(....................................................)</div>
            <div className="text-secondary">วันที่ ......... / ....................... / ...............</div>
          </div>
          <div className="text-center">
            <div>ลงชื่อ .................................................... ผู้ตรวจสอบ/หัวหน้างาน</div>
            <div className="mt-1">(....................................................)</div>
            <div className="text-secondary">วันที่ ......... / ....................... / ...............</div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
