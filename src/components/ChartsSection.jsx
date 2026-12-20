import React, { useEffect, useMemo, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

function ChartEmptyState({ text = 'ไม่มีข้อมูลในเงื่อนไขที่เลือก' }) {
  return (
    <div className="h-100 d-flex flex-column align-items-center justify-content-center text-muted-theme small">
      <i className="bi bi-bar-chart fs-3 opacity-50 mb-1" />
      <span>{text}</span>
    </div>
  );
}

export default function ChartsSection({
  analytics,
  colorMode,
  onSelectUnit,
}) {
  const [isMobileChart, setIsMobileChart] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767.98px)');
    const handleChange = (e) => setIsMobileChart(e.matches);
    setIsMobileChart(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const textColor = colorMode === 'dark' ? '#f9d5e5' : '#4a304d';
  const gridColor = colorMode === 'dark' ? 'rgba(244,114,182,0.12)' : 'rgba(244,114,182,0.16)';

  const commonOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: textColor,
            font: { family: 'Noto Sans Thai, Prompt, sans-serif', size: 12 },
          },
        },
      },
      scales: {
        x: {
          ticks: { color: textColor, font: { family: 'Noto Sans Thai, sans-serif', size: 11 } },
          grid: { color: gridColor },
        },
        y: {
          ticks: { color: textColor, font: { family: 'Noto Sans Thai, sans-serif', size: 11 } },
          grid: { color: gridColor },
          beginAtZero: true,
        },
      },
    }),
    [textColor, gridColor]
  );

  // 1. Monthly Trend
  const monthlyData = useMemo(() => {
    const rows = analytics.byMonth;
    return {
      labels: rows.map((m) => m.label),
      datasets: [
        {
          label: 'ส่งตรวจ Lab (ราย)',
          data: rows.map((m) => m.labPatients),
          backgroundColor: 'rgba(236, 72, 153, 0.78)',
          borderColor: '#ec4899',
          borderRadius: 8,
        },
        {
          label: 'เบิกยา รพ.สต. (ราย)',
          data: rows.map((m) => m.drugPatients),
          backgroundColor: 'rgba(56, 189, 248, 0.78)',
          borderColor: '#0ea5e9',
          borderRadius: 8,
        },
      ],
    };
  }, [analytics.byMonth]);

  // 2. Top 10 Units
  const topUnits = useMemo(() => analytics.byUnit.slice(0, 10), [analytics.byUnit]);
  const topUnitsData = useMemo(
    () => ({
      labels: topUnits.map((u) => u.unitName),
      datasets: [
        {
          label: 'Lab (ราย)',
          data: topUnits.map((u) => u.labPatients),
          backgroundColor: 'rgba(244, 114, 182, 0.85)',
          borderRadius: 6,
        },
        {
          label: 'เบิกยา (ราย)',
          data: topUnits.map((u) => u.drugPatients),
          backgroundColor: 'rgba(167, 139, 250, 0.85)',
          borderRadius: 6,
        },
      ],
    }),
    [topUnits]
  );

  // 3. Entitlement Doughnut
  const activeEntitlements = useMemo(
    () => analytics.entitlementSummary.filter((e) => e.count > 0),
    [analytics.entitlementSummary]
  );

  const entitlementData = useMemo(
    () => ({
      labels: activeEntitlements.map((e) => `${e.shortLabel} (${e.pct}%)`),
      datasets: [
        {
          data: activeEntitlements.map((e) => e.count),
          backgroundColor: activeEntitlements.map((e) => e.color),
          borderWidth: 2,
          borderColor: colorMode === 'dark' ? '#21192a' : '#ffffff',
        },
      ],
    }),
    [activeEntitlements, colorMode]
  );

  // 4. Daily Trend (chronological)
  const dailyTrendData = useMemo(() => {
    const asc = [...analytics.byDay].reverse();
    return {
      labels: asc.map((d) => d.dateLabel),
      datasets: [
        {
          label: 'ผู้รับบริการรายวันรวม (ราย)',
          data: asc.map((d) => d.totalPatients),
          borderColor: '#ec4899',
          backgroundColor: 'rgba(244, 114, 182, 0.18)',
          tension: 0.32,
          fill: true,
          pointRadius: 3.5,
        },
      ],
    };
  }, [analytics.byDay]);

  // 5. Weekday Peak Analysis
  const weekdayData = useMemo(
    () => ({
      labels: analytics.byDayOfWeek.map((w) => w.label),
      datasets: [
        {
          label: 'Lab (ราย)',
          data: analytics.byDayOfWeek.map((w) => w.labPatients),
          backgroundColor: 'rgba(251, 113, 133, 0.82)',
          borderRadius: 6,
        },
        {
          label: 'เบิกยา (ราย)',
          data: analytics.byDayOfWeek.map((w) => w.drugPatients),
          backgroundColor: 'rgba(52, 211, 153, 0.82)',
          borderRadius: 6,
        },
      ],
    }),
    [analytics.byDayOfWeek]
  );

  const hasWeekdayData = analytics.byDayOfWeek.some(
    (w) => w.labPatients > 0 || w.drugPatients > 0
  );

  return (
    <div className="row g-3 mb-4">
      {/* Unified 8 Entitlements Summary Grid + Doughnut */}
      <div className="col-12">
        <div className="pastel-card p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h3 className="h6 fw-bold mb-0">
              <i className="bi bi-pie-chart-fill text-accent me-2" />
              สรุปและสัดส่วนสิทธิการรักษา 8 กลุ่ม
            </h3>
            <span className="small text-muted-theme">รวม Lab + เบิกยา</span>
          </div>

          <div className="row g-3 align-items-center">
            <div className="col-12 col-lg-5">
              <div style={{ height: isMobileChart ? 260 : 250 }}>
                {activeEntitlements.length === 0 ? (
                  <ChartEmptyState />
                ) : (
                  <Doughnut
                    data={entitlementData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: {
                          position: isMobileChart ? 'bottom' : 'right',
                          labels: {
                            color: textColor,
                            boxWidth: 12,
                            padding: 10,
                            font: { family: 'Noto Sans Thai, sans-serif', size: 11 },
                          },
                        },
                      },
                    }}
                  />
                )}
              </div>
            </div>

            <div className="col-12 col-lg-7">
              <div className="row g-2">
                {analytics.entitlementSummary.map((e) => (
                  <div className="col-6 col-sm-4 col-md-3" key={e.key}>
                    <div
                      className="p-2 rounded-3 h-100"
                      style={{
                        background: 'var(--bg-surface-soft)',
                        border: '1px solid var(--border-soft)',
                      }}
                    >
                      <div className="d-flex align-items-center gap-1 small text-muted-theme text-truncate">
                        <span
                          className="rounded-circle d-inline-block"
                          style={{
                            width: 8,
                            height: 8,
                            backgroundColor: e.color,
                            flexShrink: 0,
                          }}
                        />
                        <span className="text-truncate" title={e.label}>
                          {e.shortLabel}
                        </span>
                      </div>
                      <div className="fw-bold mt-1">
                        {e.count.toLocaleString()}{' '}
                        <span className="small fw-normal text-muted-theme">({e.pct}%)</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly comparison */}
      <div className="col-12 col-lg-7">
        <div className="pastel-card p-3 h-100">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h3 className="h6 fw-bold mb-0">
              <i className="bi bi-bar-chart-line-fill text-accent me-2" />
              เปรียบเทียบปริมาณการสนับสนุนรายเดือน (Lab vs ยา)
            </h3>
          </div>
          <div style={{ height: 270 }}>
            {analytics.byMonth.length === 0 ? (
              <ChartEmptyState />
            ) : (
              <Bar data={monthlyData} options={commonOptions} />
            )}
          </div>
        </div>
      </div>

      {/* Weekday Peak */}
      <div className="col-12 col-lg-5">
        <div className="pastel-card p-3 h-100">
          <h3 className="h6 fw-bold mb-2">
            <i className="bi bi-calendar2-week-fill text-accent me-2" />
            ความหนาแน่นภาระงานตามวันในสัปดาห์
          </h3>
          <div style={{ height: 270 }}>
            {!hasWeekdayData ? (
              <ChartEmptyState />
            ) : (
              <Bar
                data={weekdayData}
                options={{
                  ...commonOptions,
                  scales: {
                    x: { ...commonOptions.scales.x, stacked: true },
                    y: { ...commonOptions.scales.y, stacked: true },
                  },
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Top 10 Units */}
      <div className="col-12">
        <div className="pastel-card p-3">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h3 className="h6 fw-bold mb-0">
              <i className="bi bi-trophy-fill text-accent me-2" />
              10 อันดับหน่วยบริการที่มีผู้รับบริการสูงสุด (คลิกแท่งกราฟเพื่อดูรายละเอียด)
            </h3>
          </div>
          <div style={{ height: 300 }}>
            {topUnits.length === 0 ? (
              <ChartEmptyState />
            ) : (
              <Bar
                data={topUnitsData}
                options={{
                  ...commonOptions,
                  indexAxis: 'y',
                  scales: {
                    x: { ...commonOptions.scales.x, stacked: true },
                    y: { ...commonOptions.scales.y, stacked: true },
                  },
                  onClick: (_, elements) => {
                    if (elements && elements.length > 0 && onSelectUnit) {
                      const idx = elements[0].index;
                      const unit = topUnits[idx];
                      if (unit) onSelectUnit(unit.unitName);
                    }
                  },
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Daily Trend */}
      <div className="col-12">
        <div className="pastel-card p-3">
          <h3 className="h6 fw-bold mb-2">
            <i className="bi bi-activity text-accent me-2" />
            แนวโน้มยอดผู้รับบริการรายวันตามวันที่ดำเนินการ
          </h3>
          <div style={{ height: 230 }}>
            {analytics.byDay.length === 0 ? (
              <ChartEmptyState />
            ) : (
              <Line data={dailyTrendData} options={commonOptions} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
