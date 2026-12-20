import React, { useState } from 'react';

export default function InsightsSection({ insights, collapsible = true, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(!collapsible || defaultExpanded);

  const priorityLabel = {
    high: { text: 'เร่งด่วน / สำคัญมาก', cls: 'bg-danger-subtle text-danger-emphasis' },
    medium: { text: 'ควรวางแผนปรับปรุง', cls: 'bg-warning-subtle text-warning-emphasis' },
    low: { text: 'ติดตามต่อเนื่อง', cls: 'bg-info-subtle text-info-emphasis' },
  };

  return (
    <div className="mb-4">
      <div className="pastel-card p-3 p-md-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="d-flex align-items-center gap-2">
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-circle text-white flex-shrink-0"
              style={{ width: 38, height: 38, background: 'var(--accent-gradient)' }}
            >
              <i className="bi bi-journal-medical" />
            </span>
            <div>
              <h2 className="h5 fw-bold mb-0">บทสรุปผู้บริหารและแนวทางดำเนินงาน</h2>
              <div className="small text-muted-theme">
                ประมวลผลอัตโนมัติจากข้อมูลจริงตามตัวกรองปัจจุบัน
              </div>
            </div>
          </div>

          {collapsible && (
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft px-3"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  <i className="bi bi-chevron-up me-1" />
                  ซ่อนบทสรุป
                </>
              ) : (
                <>
                  <i className="bi bi-chevron-down me-1" />
                  อ่านบทสรุปและข้อเสนอแนะ ({insights.recommendations.length})
                </>
              )}
            </button>
          )}
        </div>

        {expanded && (
          <div className="mt-3 pt-3 border-top" style={{ borderColor: 'var(--border-soft)' }}>
            <p className="mb-0 lh-lg">{insights.executiveParagraph}</p>

            {insights.qualityAlerts.length > 0 && (
              <div
                className="mt-3 p-3 rounded-4"
                style={{
                  background: 'var(--bg-surface-soft)',
                  border: '1px dashed var(--accent-secondary)',
                }}
              >
                <div className="fw-semibold text-accent small mb-1">
                  <i className="bi bi-clipboard2-pulse me-1" />
                  ข้อสังเกตด้านคุณภาพข้อมูล
                </div>
                <ul className="mb-0 small ps-3">
                  {insights.qualityAlerts.map((alert, i) => (
                    <li key={i}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}

            {insights.recommendations.length > 0 && (
              <div className="row g-3 mt-1">
                {insights.recommendations.map((rec) => {
                  const p = priorityLabel[rec.priority] || priorityLabel.medium;
                  return (
                    <div className="col-12 col-lg-6" key={rec.id}>
                      <div
                        className="p-3 rounded-4 h-100"
                        style={{
                          background: 'var(--bg-surface-soft)',
                          border: '1px solid var(--border-soft)',
                        }}
                      >
                        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                          <div className="fw-bold d-flex align-items-center gap-2">
                            <i className={`bi ${rec.icon} text-accent fs-5`} />
                            <span>{rec.category}</span>
                          </div>
                          <span className={`badge rounded-pill ${p.cls}`}>{p.text}</span>
                        </div>
                        <div className="small mb-2">
                          <strong className="text-accent">ข้อค้นพบ: </strong>
                          {rec.finding}
                        </div>
                        <div
                          className="small p-2 rounded-3"
                          style={{
                            background: 'var(--bg-surface-solid)',
                            borderLeft: '3px solid var(--accent-primary)',
                          }}
                        >
                          <strong>แนวทางแก้ไขและดำเนินงานครั้งต่อไป: </strong>
                          {rec.action}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
