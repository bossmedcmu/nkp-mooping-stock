import React, { useMemo, useState } from 'react';
import { ENTITLEMENT_FIELDS } from '../utils/dataNormalizer.js';
import { getThaiMonthLabel } from '../utils/thaiTime.js';

const FISCAL_MONTH_OPTIONS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export default function FilterBar({
  fiscalYears = [],
  selectedFiscalYear = 'ALL',
  onChangeFiscalYear,
  datasetMode = 'ALL',
  onChangeDatasetMode,
  quarter,
  onChangeQuarter,
  month,
  onChangeMonth,
  dateStart,
  onChangeDateStart,
  dateEnd,
  onChangeDateEnd,
  serviceMode,
  onChangeServiceMode,
  serviceModes,
  entitlementKey,
  onChangeEntitlementKey,
  activeFilterCount,
  onResetFilters,
}) {
  const [expanded, setExpanded] = useState(false);

  const activeChips = useMemo(() => {
    const chips = [];
    if (datasetMode !== 'ALL') {
      chips.push({
        id: 'mode',
        label: datasetMode === 'lab' ? 'งาน: ส่งตรวจ Lab' : 'งาน: เบิกยา',
        onRemove: () => onChangeDatasetMode && onChangeDatasetMode('ALL'),
      });
    }
    if (quarter !== 'ALL') {
      chips.push({
        id: 'quarter',
        label: `ไตรมาส ${quarter}`,
        onRemove: () => onChangeQuarter('ALL'),
      });
    }
    if (month !== 'ALL') {
      chips.push({
        id: 'month',
        label: `เดือน${getThaiMonthLabel(month, true)}`,
        onRemove: () => onChangeMonth('ALL'),
      });
    }
    if (dateStart) {
      chips.push({
        id: 'dateStart',
        label: `ตั้งแต่ ${dateStart}`,
        onRemove: () => onChangeDateStart(''),
      });
    }
    if (dateEnd) {
      chips.push({
        id: 'dateEnd',
        label: `ถึง ${dateEnd}`,
        onRemove: () => onChangeDateEnd(''),
      });
    }
    if (serviceMode !== 'ALL') {
      chips.push({
        id: 'serviceMode',
        label: `บริการ: ${serviceMode}`,
        onRemove: () => onChangeServiceMode('ALL'),
      });
    }
    if (entitlementKey !== 'ALL') {
      const found = ENTITLEMENT_FIELDS.find((f) => f.key === entitlementKey);
      chips.push({
        id: 'entitlement',
        label: `สิทธิ: ${found ? found.shortLabel : entitlementKey}`,
        onRemove: () => onChangeEntitlementKey('ALL'),
      });
    }
    return chips;
  }, [
    datasetMode,
    quarter,
    month,
    dateStart,
    dateEnd,
    serviceMode,
    entitlementKey,
    onChangeDatasetMode,
    onChangeQuarter,
    onChangeMonth,
    onChangeDateStart,
    onChangeDateEnd,
    onChangeServiceMode,
    onChangeEntitlementKey,
  ]);

  return (
    <div className="pastel-card p-2 p-md-3 mb-3">
      {/* Primary Always-Visible Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          {/* Fiscal Year */}
          <select
            id="filter-fy"
            className="form-select form-select-sm rounded-pill"
            style={{ width: 'auto', minWidth: 148 }}
            value={selectedFiscalYear}
            onChange={(e) => onChangeFiscalYear && onChangeFiscalYear(e.target.value)}
            aria-label="เลือกปีงบประมาณ"
          >
            <option value="ALL">ทุกปีงบประมาณ</option>
            {fiscalYears.map((fy) => (
              <option key={fy} value={String(fy)}>
                ปีงบประมาณ {fy}
              </option>
            ))}
          </select>

          {/* Dataset Mode */}
          <div className="d-flex flex-wrap gap-1" role="group" aria-label="เลือกประเภทข้อมูล">
            <button
              type="button"
              className={`btn btn-sm px-3 ${
                datasetMode === 'ALL' ? 'btn-pastel-primary' : 'btn-pastel-soft'
              }`}
              onClick={() => onChangeDatasetMode && onChangeDatasetMode('ALL')}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              className={`btn btn-sm px-3 ${
                datasetMode === 'lab' ? 'btn-pastel-primary' : 'btn-pastel-soft'
              }`}
              onClick={() => onChangeDatasetMode && onChangeDatasetMode('lab')}
            >
              Lab
            </button>
            <button
              type="button"
              className={`btn btn-sm px-3 ${
                datasetMode === 'drug' ? 'btn-pastel-primary' : 'btn-pastel-soft'
              }`}
              onClick={() => onChangeDatasetMode && onChangeDatasetMode('drug')}
            >
              เบิกยา
            </button>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-pastel-soft d-flex align-items-center gap-2"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            <i className="bi bi-funnel-fill" />
            <span>ตัวกรองเพิ่มเติม</span>
            {activeFilterCount > 0 && (
              <span className="badge rounded-pill bg-danger text-white">{activeFilterCount}</span>
            )}
            <i className={`bi ${expanded ? 'bi-chevron-up' : 'bi-chevron-down'} small`} />
          </button>

          {(activeFilterCount > 0 || datasetMode !== 'ALL') && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-pill px-3"
              onClick={onResetFilters}
            >
              <i className="bi bi-arrow-counterclockwise me-1" />
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-1 mt-2">
          {activeChips.map((chip) => (
            <span
              key={chip.id}
              className="badge badge-pastel d-inline-flex align-items-center gap-1 px-2 py-1"
              style={{ fontSize: '0.75rem' }}
            >
              <span>{chip.label}</span>
              <button
                type="button"
                className="btn-close"
                style={{ fontSize: '0.52rem' }}
                aria-label={`ลบตัวกรอง ${chip.label}`}
                onClick={chip.onRemove}
              />
            </span>
          ))}
        </div>
      )}

      {/* Collapsible Row 2 */}
      {expanded && (
        <div className="row g-2 mt-2 pt-2 border-top" style={{ borderColor: 'var(--border-soft)' }}>
          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-quarter" className="form-label small fw-semibold mb-1">
              ไตรมาสปีงบ
            </label>
            <select
              id="filter-quarter"
              className="form-select form-select-sm"
              value={quarter}
              onChange={(e) => onChangeQuarter(e.target.value)}
            >
              <option value="ALL">ทุกไตรมาส</option>
              <option value="1">ไตรมาส 1 (ต.ค.–ธ.ค.)</option>
              <option value="2">ไตรมาส 2 (ม.ค.–มี.ค.)</option>
              <option value="3">ไตรมาส 3 (เม.ย.–มิ.ย.)</option>
              <option value="4">ไตรมาส 4 (ก.ค.–ก.ย.)</option>
            </select>
          </div>

          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-month" className="form-label small fw-semibold mb-1">
              เดือน
            </label>
            <select
              id="filter-month"
              className="form-select form-select-sm"
              value={month}
              onChange={(e) => onChangeMonth(e.target.value)}
            >
              <option value="ALL">ทุกเดือน</option>
              {FISCAL_MONTH_OPTIONS.map((m) => (
                <option key={m} value={String(m)}>
                  {getThaiMonthLabel(m, false)}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-date-start" className="form-label small fw-semibold mb-1">
              ตั้งแต่วันที่
            </label>
            <input
              id="filter-date-start"
              type="date"
              className="form-control form-control-sm"
              value={dateStart}
              onChange={(e) => onChangeDateStart(e.target.value)}
            />
          </div>

          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-date-end" className="form-label small fw-semibold mb-1">
              ถึงวันที่
            </label>
            <input
              id="filter-date-end"
              type="date"
              className="form-control form-control-sm"
              value={dateEnd}
              onChange={(e) => onChangeDateEnd(e.target.value)}
            />
          </div>

          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-service-mode" className="form-label small fw-semibold mb-1">
              ลักษณะบริการ
            </label>
            <select
              id="filter-service-mode"
              className="form-select form-select-sm"
              value={serviceMode}
              onChange={(e) => onChangeServiceMode(e.target.value)}
            >
              <option value="ALL">ทุกลักษณะบริการ</option>
              {serviceModes.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-4 col-xl-2">
            <label htmlFor="filter-entitlement" className="form-label small fw-semibold mb-1">
              มีผู้รับบริการสิทธิ
            </label>
            <select
              id="filter-entitlement"
              className="form-select form-select-sm"
              value={entitlementKey}
              onChange={(e) => onChangeEntitlementKey(e.target.value)}
            >
              <option value="ALL">ทุกสิทธิการรักษา</option>
              {ENTITLEMENT_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
