import React, { useState } from 'react';
import { ENTITLEMENT_FIELDS } from '../utils/dataNormalizer.js';
import { formatThaiDate, getThaiMonthLabel } from '../utils/thaiTime.js';

const nf = (n) => Number(n || 0).toLocaleString('th-TH');

function SectionCard({ icon, title, subtitle, children }) {
  return (
    <div className="pastel-card p-3 p-md-4 mb-3">
      <div className="d-flex align-items-start gap-2 mb-3">
        <i className={`bi ${icon} text-accent fs-5`} />
        <div>
          <h3 className="h6 fw-bold mb-0">{title}</h3>
          {subtitle && <div className="small text-muted-theme">{subtitle}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

function EmptyNote({ children }) {
  return (
    <div
      className="small text-muted-theme p-3 rounded-4"
      style={{ background: 'var(--bg-surface-soft)', border: '1px dashed var(--border-soft)' }}
    >
      {children}
    </div>
  );
}

function PrescriberPanel({ mix }) {
  if (!mix || mix.trackedRows === 0) {
    return (
      <SectionCard
        icon="bi-person-badge"
        title="ผู้สั่งยา: แพทย์ Staff เทียบแพทย์ รพ.สต."
        subtitle="สรุปจากคำถามผู้สั่งยาในแบบฟอร์มเบิกยา"
      >
        <EmptyNote>
          ยังไม่มีข้อมูลผู้สั่งยาในรอบที่เลือก — เมื่อมีผู้กรอกคำถามนี้ ระบบจะเริ่มสรุปให้อัตโนมัติ
        </EmptyNote>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      icon="bi-person-badge"
      title="ผู้สั่งยา: แพทย์ Staff เทียบแพทย์ รพ.สต."
      subtitle={`เริ่มเก็บข้อมูลวันที่ ${formatThaiDate(mix.trackedFrom)} · ${nf(mix.trackedPatients)} ราย จากการเบิก ${nf(mix.trackedRows)} ครั้ง`}
    >
      <div
        className="p-3 rounded-4 mb-3 small lh-lg"
        style={{ background: 'var(--bg-surface-soft)', borderLeft: '3px solid var(--accent-primary)' }}
      >
        ตั้งแต่ {formatThaiDate(mix.trackedFrom)} มีการเบิกยาที่ระบุผู้สั่งได้ {nf(mix.trackedRows)} ครั้ง รวม{' '}
        <strong>{nf(mix.trackedPatients)} ราย</strong> — แพทย์ Staff สั่ง {nf(mix.staffRows)} ครั้ง (
        {nf(mix.staffPatients)} ราย, {mix.staffPatientPct}%) และแพทย์ รพ.สต. สั่ง {nf(mix.pcuRows)} ครั้ง (
        {nf(mix.pcuPatients)} ราย,{' '}
        {mix.trackedPatients
          ? `${Number(((mix.pcuPatients / mix.trackedPatients) * 100).toFixed(1))}%`
          : '0%'}
        )
        {mix.otherRows > 0 &&
          ` · ผู้สั่งที่เป็นค่าอื่นอีก ${nf(mix.otherRows)} ครั้ง (${nf(mix.otherPatients)} ราย)`}
        {mix.unknownRows > 0 &&
          ` · อีก ${nf(mix.unknownRows)} แถวก่อนวันเริ่มนับยังไม่มีคำถามนี้ จึงไม่นำมารวม`}
      </div>

      <div className="row g-2 mb-3">
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">คนไข้ที่แพทย์ Staff สั่ง</div>
            <div className="fs-5 fw-bold text-accent">{nf(mix.staffPatients)} ราย</div>
            <div className="small text-muted-theme">{mix.staffPatientPct}% ของคนไข้ที่ระบุได้</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">คนไข้ที่แพทย์ รพ.สต. สั่ง</div>
            <div className="fs-5 fw-bold">{nf(mix.pcuPatients)} ราย</div>
            <div className="small text-muted-theme">
              {mix.trackedPatients
                ? `${Number(((mix.pcuPatients / mix.trackedPatients) * 100).toFixed(1))}% (ช่องผู้สั่งว่าง)`
                : 'ช่องผู้สั่งว่าง'}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">คนไข้ที่ผู้สั่งเป็นค่าอื่น</div>
            <div className="fs-5 fw-bold">{nf(mix.otherPatients)} ราย</div>
            <div className="small text-muted-theme">
              {mix.otherValues.length ? mix.otherValues.join(', ') : 'ไม่มี'}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">ก่อนเริ่มเก็บ (ไม่นับ)</div>
            <div className="fs-5 fw-bold">{nf(mix.unknownPatients)} ราย</div>
            <div className="small text-muted-theme">{nf(mix.unknownRows)} ครั้ง ยังไม่มีคำถามนี้</div>
          </div>
        </div>
      </div>

      {mix.byUnit.length > 0 && (
        <div className="table-responsive">
          <table className="table table-sm table-pastel align-middle mb-0">
            <thead>
              <tr>
                <th>หน่วยบริการ</th>
                <th className="text-end">คนไข้รวม (ราย)</th>
                <th className="text-end">แพทย์ Staff (ราย)</th>
                <th className="text-end">แพทย์ รพ.สต. (ราย)</th>
                <th className="text-end">สัดส่วน Staff</th>
              </tr>
            </thead>
            <tbody>
              {mix.byUnit.map((u) => (
                <tr key={u.unitName}>
                  <td>{u.unitName}</td>
                  <td className="text-end">{nf(u.trackedPatients)}</td>
                  <td className="text-end">{nf(u.staffPatients)}</td>
                  <td className="text-end">{nf(u.trackedPatients - u.staffPatients)}</td>
                  <td className="text-end">{u.staffPatientPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

function YoyPanel({ yoy }) {
  const hasPrev = yoy.previousFiscalYear !== null;
  return (
    <SectionCard
      icon="bi-arrow-left-right"
      title="เทียบปีงบประมาณเดียวกัน"
      subtitle={
        hasPrev
          ? `${yoy.samePeriod.currentLabel} เทียบ ${yoy.samePeriod.prevLabel} ในช่วงเดือนเดียวกัน`
          : 'ยังไม่มีข้อมูลปีงบประมาณก่อนหน้าพอจะเทียบ'
      }
    >
      {!hasPrev ? (
        <EmptyNote>ข้อมูลในระบบมีเพียงปีงบประมาณเดียว จึงยังเทียบข้ามปีไม่ได้</EmptyNote>
      ) : (
        <>
          <div className="row g-2 mb-3">
            <div className="col-6 col-lg-4">
              <div className="p-3 rounded-4" style={{ background: 'var(--bg-surface-soft)' }}>
                <div className="small text-muted-theme">{yoy.samePeriod.currentLabel}</div>
                <div className="fs-5 fw-bold">{nf(yoy.samePeriod.currentPatients)}</div>
              </div>
            </div>
            <div className="col-6 col-lg-4">
              <div className="p-3 rounded-4" style={{ background: 'var(--bg-surface-soft)' }}>
                <div className="small text-muted-theme">{yoy.samePeriod.prevLabel}</div>
                <div className="fs-5 fw-bold">{nf(yoy.samePeriod.prevPatients)}</div>
              </div>
            </div>
            <div className="col-12 col-lg-4">
              <div className="p-3 rounded-4" style={{ background: 'var(--bg-surface-soft)' }}>
                <div className="small text-muted-theme">เปลี่ยนแปลง</div>
                <div className={`fs-5 fw-bold ${(yoy.samePeriod.pct || 0) >= 0 ? 'text-success' : 'text-danger'}`}>
                  {yoy.samePeriod.pct === null ? '-' : `${yoy.samePeriod.pct > 0 ? '+' : ''}${yoy.samePeriod.pct}%`}
                </div>
              </div>
            </div>
          </div>
          <div className="table-responsive">
            <table className="table table-sm table-pastel align-middle mb-0">
              <thead>
                <tr>
                  <th>เดือน (ปีงบ)</th>
                  <th className="text-end">ปีนี้</th>
                  <th className="text-end">ปีก่อน</th>
                  <th className="text-end">ต่าง</th>
                </tr>
              </thead>
              <tbody>
                {yoy.byMonth.map((m) => (
                  <tr key={m.monthKey}>
                    <td>{getThaiMonthLabel(m.monthNum, true)}</td>
                    <td className="text-end">{nf(m.currentPatients)}</td>
                    <td className="text-end">{m.prevPatients === null ? '-' : nf(m.prevPatients)}</td>
                    <td className={`text-end ${(m.diff || 0) >= 0 ? 'text-success' : 'text-danger'}`}>
                      {m.diff === null ? '-' : nf(m.diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </SectionCard>
  );
}

function ForecastPanel({ forecast }) {
  return (
    <SectionCard
      icon="bi-graph-up-arrow"
      title="คาดการณ์สิ้นปีงบประมาณ"
      subtitle={`จาก ${forecast.monthsElapsed} เดือนที่มีข้อมูล · เหลือ ${forecast.remainingMonths} เดือน`}
    >
      <div className="row g-2">
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">ถึงวันนี้</div>
            <div className="fs-5 fw-bold">{nf(forecast.patientsToDate)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">คาดการณ์ (เฉลี่ยทั้งปี)</div>
            <div className="fs-5 fw-bold text-accent">{nf(forecast.runRateTotal)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">คาดการณ์ (ให้น้ำหนักเดือนล่าสุด)</div>
            <div className="fs-5 fw-bold">{nf(forecast.ewmaTotal)}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="p-3 rounded-4 h-100" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="small text-muted-theme">แยกงาน</div>
            <div className="small">
              Lab {nf(forecast.byDataset.lab.patientsToDate)} · ยา {nf(forecast.byDataset.drug.patientsToDate)}
            </div>
          </div>
        </div>
      </div>
      <div className="small text-muted-theme mt-2">
        เป็นการประมาณจากอัตราที่ผ่านมาในปีนี้ ไม่ใช่เป้าหมายที่ถูกกำหนดไว้
      </div>
    </SectionCard>
  );
}

function EntitlementProfilePanel({ profile }) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? profile.units : profile.units.slice(0, 12);

  return (
    <SectionCard
      icon="bi-diagram-3"
      title="โปรไฟล์สิทธิรายหน่วย เทียบค่าเฉลี่ยเครือข่าย"
      subtitle={`คิดเฉพาะหน่วยที่มีผู้รับบริการตั้งแต่ ${profile.minPatients} รายขึ้นไป`}
    >
      {profile.units.length === 0 ? (
        <EmptyNote>ยังไม่มีหน่วยบริการที่มีปริมาณมากพอจะเทียบโปรไฟล์สิทธิ</EmptyNote>
      ) : (
        <>
          <div className="table-responsive">
            <table className="table table-sm table-pastel align-middle mb-0">
              <thead>
                <tr>
                  <th>หน่วยบริการ</th>
                  <th className="text-end">รวม (ราย)</th>
                  <th>สิทธิที่ต่างจากเครือข่ายชัดสุด</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.unitName}>
                    <td>{u.unitName}</td>
                    <td className="text-end">{nf(u.totalPatients)}</td>
                    <td className="small">
                      {u.topDeviation ? (
                        <>
                          {u.topDeviation.label}{' '}
                          <span className={u.topDeviation.pp > 0 ? 'text-success' : 'text-danger'}>
                            {u.topDeviation.pp > 0 ? '+' : ''}
                            {u.topDeviation.pp} จุด
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-theme">ใกล้ค่าเฉลี่ยเครือข่าย</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {profile.units.length > 12 && (
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft mt-2"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'ย่อรายการ' : `แสดงทั้งหมด ${profile.units.length} หน่วย`}
            </button>
          )}
        </>
      )}
      <div className="small text-muted-theme mt-2">
        {ENTITLEMENT_FIELDS.map((f) => `${f.shortLabel} ${profile.networkShare[f.key]}%`).join(' · ')}
      </div>
    </SectionCard>
  );
}

export function UnitMixPanel({ mix }) {
  return (
    <SectionCard
      icon="bi-shuffle"
      title="การพึ่งช่องทางของแต่ละหน่วย (Lab เทียบ เบิกยา)"
      subtitle="หน่วยที่ใช้เพียงช่องทางเดียวคือกลุ่มที่ควรตรวจว่ามีงานอีกด้านที่ยังไม่ถูกลงทะเบียนหรือไม่"
    >
      <div className="row g-2 mb-2">
        <div className="col-4">
          <div className="p-3 rounded-4 text-center" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="fs-5 fw-bold">{mix.dualChannel.length}</div>
            <div className="small text-muted-theme">ใช้ทั้งสองช่องทาง</div>
          </div>
        </div>
        <div className="col-4">
          <div className="p-3 rounded-4 text-center" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="fs-5 fw-bold">{mix.labOnly.length}</div>
            <div className="small text-muted-theme">มีแต่ Lab</div>
          </div>
        </div>
        <div className="col-4">
          <div className="p-3 rounded-4 text-center" style={{ background: 'var(--bg-surface-soft)' }}>
            <div className="fs-5 fw-bold">{mix.drugOnly.length}</div>
            <div className="small text-muted-theme">มีแต่เบิกยา</div>
          </div>
        </div>
      </div>
      {mix.labOnly.length > 0 && (
        <div className="small mb-1">
          <span className="text-muted-theme">มีแต่ Lab: </span>
          {mix.labOnly.join(', ')}
        </div>
      )}
      {mix.drugOnly.length > 0 && (
        <div className="small">
          <span className="text-muted-theme">มีแต่เบิกยา: </span>
          {mix.drugOnly.join(', ')}
        </div>
      )}
    </SectionCard>
  );
}

function DrugModeTrendPanel({ trend }) {
  return (
    <SectionCard
      icon="bi-truck"
      title="แนวโน้มช่องทางรับยา"
      subtitle="สัดส่วนส่งทางไปรษณีย์เทียบรับด้วยตนเอง รายเดือน"
    >
      {trend.months.length === 0 ? (
        <EmptyNote>ยังไม่มีข้อมูลการเบิกยาในรอบที่เลือก</EmptyNote>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-pastel align-middle mb-0">
            <thead>
              <tr>
                <th>เดือน</th>
                <th className="text-end">ไปรษณีย์</th>
                <th className="text-end">รับเอง</th>
                <th className="text-end">ไม่ระบุ</th>
                <th className="text-end">ไปรษณีย์ %</th>
              </tr>
            </thead>
            <tbody>
              {trend.months.map((m) => (
                <tr key={m.monthKey}>
                  <td>{m.label}</td>
                  <td className="text-end">{nf(m.postalSessions)}</td>
                  <td className="text-end">{nf(m.pickupSessions)}</td>
                  <td className="text-end">{nf(m.unspecifiedSessions)}</td>
                  <td className="text-end fw-bold">{m.postalPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

function QualityScorePanel({ score }) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? score.units : score.units.slice(0, 15);

  return (
    <SectionCard
      icon="bi-clipboard-check"
      title="คะแนนคุณภาพข้อมูลรายหน่วย"
      subtitle="เริ่มจาก 100 แล้วหักตามข้อบกพร่องที่ตรวจพบ (ยอดไม่ตรง ล่าช้า วันที่ผิดปกติ แถวซ้ำ ยอดขาด ความถี่ผิดปกติ)"
    >
      {score.units.length === 0 ? (
        <EmptyNote>ยังไม่มีข้อมูลพอให้คิดคะแนน</EmptyNote>
      ) : (
        <>
          <div className="table-responsive">
            <table className="table table-sm table-pastel align-middle mb-0">
              <thead>
                <tr>
                  <th>หน่วยบริการ</th>
                  <th className="text-end">คะแนน</th>
                  <th className="text-end">ยอดไม่ตรง</th>
                  <th className="text-end">ล่าช้า</th>
                  <th className="text-end">ซ้ำ</th>
                  <th className="text-end">ยอดขาด</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.unitName}>
                    <td>{u.unitName}</td>
                    <td className="text-end fw-bold">{u.score}</td>
                    <td className="text-end">{u.parts.mismatch}</td>
                    <td className="text-end">{u.parts.delayed}</td>
                    <td className="text-end">{u.parts.duplicate}</td>
                    <td className="text-end">{u.parts.missingTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {score.units.length > 15 && (
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft mt-2"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'ย่อรายการ' : `แสดงทั้งหมด ${score.units.length} หน่วย`}
            </button>
          )}
        </>
      )}
    </SectionCard>
  );
}

function DuplicatesPanel({ duplicates }) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? duplicates.groups : duplicates.groups.slice(0, 15);

  return (
    <SectionCard
      icon="bi-copy"
      title="แถวที่สงสัยว่าบันทึกซ้ำ"
      subtitle="หน่วยเดียวกัน วันเดียวกัน ลักษณะบริการเดียวกัน และยอดเท่ากัน"
    >
      {duplicates.groups.length === 0 ? (
        <div className="small text-success">
          <i className="bi bi-check2-circle me-1" />
          ไม่พบแถวที่เข้าข่ายบันทึกซ้ำในรอบที่เลือก
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <table className="table table-sm table-pastel align-middle mb-0">
              <thead>
                <tr>
                  <th>วันที่</th>
                  <th>หน่วยบริการ</th>
                  <th>ลักษณะบริการ</th>
                  <th className="text-end">ยอด</th>
                  <th className="text-end">จำนวนแถว</th>
                  <th className="text-end">ห่างกัน (นาที)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={`${g.unitName}-${g.operationDate}-${g.serviceMode}-${g.total}`}>
                    <td className="text-nowrap">{formatThaiDate(g.operationDate, true)}</td>
                    <td>{g.unitName}</td>
                    <td className="small">{g.serviceMode}</td>
                    <td className="text-end">{nf(g.total)}</td>
                    <td className="text-end">{g.count}</td>
                    <td className="text-end">{g.spreadMinutes === null ? '-' : nf(g.spreadMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {duplicates.groups.length > 15 && (
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft mt-2"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? 'ย่อรายการ' : `แสดงทั้งหมด ${duplicates.groups.length} กลุ่ม`}
            </button>
          )}
        </>
      )}
    </SectionCard>
  );
}

export default function AdvancedAnalyticsPanels({ analytics, subView = 'all' }) {
  const showTrends = subView === 'all' || subView === 'trends';
  const showStructure = subView === 'all' || subView === 'structure';
  const showQuality = subView === 'all' || subView === 'quality';

  return (
    <div className="mb-3">
      {showTrends && (
        <>
          <YoyPanel yoy={analytics.yoy} />
          <ForecastPanel forecast={analytics.forecast} />
          <DrugModeTrendPanel trend={analytics.drugModeTrend} />
        </>
      )}

      {showStructure && (
        <>
          <PrescriberPanel mix={analytics.prescriberMix} />
          <EntitlementProfilePanel profile={analytics.unitEntitlementProfile} />
          {subView === 'all' && <UnitMixPanel mix={analytics.unitMix} />}
        </>
      )}

      {showQuality && (
        <>
          <QualityScorePanel score={analytics.unitQualityScore} />
          <DuplicatesPanel duplicates={analytics.deepAnalytics.dataQuality.duplicates} />
        </>
      )}
    </div>
  );
}
