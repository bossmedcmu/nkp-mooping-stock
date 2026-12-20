import React, { useMemo, useState } from 'react';
import { formatThaiDate, getThaiMonthLabel } from '../utils/thaiTime.js';

const nf = (n) => Number(n || 0).toLocaleString('th-TH');

const STATUS_LABEL = {
  overdue: { text: 'ค้างส่ง', cls: 'bg-danger-subtle text-danger-emphasis' },
  slow: { text: 'ส่งไม่สม่ำเสมอ', cls: 'bg-warning-subtle text-warning-emphasis' },
  ok: { text: 'ปกติ', cls: 'bg-success-subtle text-success-emphasis' },
};

export default function CoverageSection({ analytics, onSelectUnit }) {
  const [showAllCoverage, setShowAllCoverage] = useState(false);
  const [showAllYearly, setShowAllYearly] = useState(false);
  const coverage = analytics.coverage;
  const yearly = analytics.yearlyCycle;

  const overdue = coverage.units.filter((u) => u.status === 'overdue');
  const slow = coverage.units.filter((u) => u.status === 'slow');
  const listed = showAllCoverage ? coverage.units : coverage.units.slice(0, 15);

  const sortedYearly = useMemo(
    () =>
      yearly.units
        .slice()
        .sort(
          (a, b) =>
            Number(b.overdue) - Number(a.overdue) || Number(b.doneThisFy) - Number(a.doneThisFy)
        ),
    [yearly.units]
  );
  const displayedYearly = showAllYearly ? sortedYearly : sortedYearly.slice(0, 20);

  return (
    <div className="mb-4">
      <div className="pastel-card p-3 p-md-4 mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <h2 className="h5 fw-bold mb-1">
              <i className="bi bi-calendar2-check text-accent me-2" />
              ความครบถ้วนและความสม่ำเสมอของการส่งข้อมูล
            </h2>
            <p className="small text-muted-theme mb-0">
              เทียบจากวันที่ดำเนินการล่าสุดของแต่ละหน่วย กับข้อมูลล่าสุดในระบบ
              {coverage.referenceDate ? ` (${formatThaiDate(coverage.referenceDate)})` : ''}
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <span className="badge badge-pastel">
              ค้างส่งเกิน {coverage.overdueDays} วัน: {overdue.length} หน่วย
            </span>
            <span className="badge badge-pastel">
              ส่งไม่สม่ำเสมอ (ห่างเกิน {coverage.slowGapDays} วัน): {slow.length} หน่วย
            </span>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-sm table-hover table-pastel align-middle mb-0">
            <thead>
              <tr>
                <th className="table-sticky-col table-sticky-col-wrap">หน่วยบริการ</th>
                <th className="text-center">สถานะ</th>
                <th className="text-end">ครั้ง</th>
                <th className="text-end">ห่างกันเฉลี่ย (วัน)</th>
                <th>ครั้งล่าสุด</th>
                <th className="text-end">ผ่านมา (วัน)</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((u) => {
                const status = STATUS_LABEL[u.status] || STATUS_LABEL.ok;
                return (
                  <tr
                    key={u.unitName}
                    style={{ cursor: onSelectUnit ? 'pointer' : 'default' }}
                    onClick={() => onSelectUnit && onSelectUnit(u.unitName)}
                  >
                    <td className="table-sticky-col table-sticky-col-wrap">
                      {onSelectUnit ? (
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-start text-decoration-none fw-semibold text-accent"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectUnit(u.unitName);
                          }}
                        >
                          {u.unitName}
                        </button>
                      ) : (
                        u.unitName
                      )}
                    </td>
                    <td className="text-center">
                      <span className={`badge rounded-pill ${status.cls}`}>{status.text}</span>
                    </td>
                    <td className="text-end">{nf(u.sessions)}</td>
                    <td className="text-end">{u.medianGapDays === null ? '-' : u.medianGapDays}</td>
                    <td className="text-nowrap">{u.lastDate ? formatThaiDate(u.lastDate, true) : '-'}</td>
                    <td className="text-end">{u.daysSinceLast === null ? '-' : nf(u.daysSinceLast)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {coverage.units.length > 15 && (
          <button
            type="button"
            className="btn btn-sm btn-pastel-soft mt-2"
            onClick={() => setShowAllCoverage((v) => !v)}
          >
            {showAllCoverage ? 'ย่อรายการ' : `แสดงทั้งหมด ${coverage.units.length} หน่วย`}
          </button>
        )}
      </div>

      <div className="pastel-card p-3 p-md-4">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <h3 className="h6 fw-bold mb-1">
              <i className="bi bi-arrow-repeat text-accent me-2" />
              รอบการส่งตรวจประจำปี (Yearly Lab)
            </h3>
            <p className="small text-muted-theme mb-0">
              เทียบเดือนที่แต่ละหน่วยเคยส่งในปีงบก่อนหน้า เพื่อดูว่าปีนี้หน่วยใดยังไม่ส่ง
            </p>
          </div>
          <span className="badge badge-pastel">
            ส่งแล้ว {yearly.summary.done} / {yearly.summary.total} หน่วย · เลยกำหนด {yearly.summary.overdue}
          </span>
        </div>

        {yearly.units.length === 0 ? (
          <div className="small text-muted-theme">ยังไม่มีข้อมูลการส่งตรวจทางห้องปฏิบัติการในรอบที่เลือก</div>
        ) : (
          <>
            <div className="table-responsive">
              <table className="table table-sm table-hover table-pastel align-middle mb-0">
                <thead>
                  <tr>
                    <th className="table-sticky-col table-sticky-col-wrap">หน่วยบริการ</th>
                    <th className="text-center">ปีนี้</th>
                    <th>ส่งล่าสุด</th>
                    <th className="text-center">เดือนที่เคยส่ง (ปีก่อน)</th>
                    <th className="text-center">สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedYearly.map((u) => (
                    <tr
                      key={u.unitName}
                      style={{ cursor: onSelectUnit ? 'pointer' : 'default' }}
                      onClick={() => onSelectUnit && onSelectUnit(u.unitName)}
                    >
                      <td className="table-sticky-col table-sticky-col-wrap">
                        {onSelectUnit ? (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-start text-decoration-none fw-semibold text-accent"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectUnit(u.unitName);
                            }}
                          >
                            {u.unitName}
                          </button>
                        ) : (
                          u.unitName
                        )}
                      </td>
                      <td className="text-center">
                        {u.doneThisFy ? (
                          <i className="bi bi-check2-circle text-success" title="ส่งแล้ว" />
                        ) : (
                          <i className="bi bi-dash-circle text-muted-theme" title="ยังไม่ส่ง" />
                        )}
                      </td>
                      <td className="text-nowrap">{u.lastYearlyDate ? formatThaiDate(u.lastYearlyDate, true) : '-'}</td>
                      <td className="text-center">
                        {u.expectedMonth === null ? '-' : getThaiMonthLabel(u.expectedMonth, true)}
                      </td>
                      <td className="text-center">
                        {u.overdue ? (
                          <span className="badge rounded-pill bg-danger-subtle text-danger-emphasis">เลยกำหนด</span>
                        ) : (
                          <span className="badge rounded-pill bg-secondary-subtle text-secondary-emphasis">
                            {u.doneThisFy ? 'เรียบร้อย' : 'รอตามรอบ'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {sortedYearly.length > 20 && (
              <button
                type="button"
                className="btn btn-sm btn-pastel-soft mt-2"
                onClick={() => setShowAllYearly((v) => !v)}
              >
                {showAllYearly ? 'ย่อรายการ' : `แสดงทั้งหมด ${sortedYearly.length} หน่วย`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
