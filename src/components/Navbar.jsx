import React from 'react';

export default function Navbar({
  username,
  lastUpdatedLabel,
  sourceType,
  remainingMinutes,
  isSyncing,
  onSyncNow,
  onOpenPrint,
  colorMode,
  onToggleColorMode,
  themePreference,
  onToggleThemePreference,
  todayThemeInfo,
  onLogout,
}) {
  return (
    <header className="pastel-navbar sticky-top py-2 px-3 px-lg-4 mb-3">
      <div className="container-fluid px-0">
        {/* Compact Mobile Header (< lg) */}
        <div className="d-flex d-lg-none align-items-center justify-content-between gap-2">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <div
              className="d-flex align-items-center justify-content-center rounded-circle text-white shadow-sm"
              style={{
                width: 34,
                height: 34,
                background: 'var(--accent-gradient)',
                flexShrink: 0,
              }}
            >
              <i className="bi bi-hospital" />
            </div>
            <div className="min-w-0">
              <div className="fw-bold font-display text-truncate" style={{ fontSize: '0.92rem' }}>
                แดชบอร์ด รพ.สต.
              </div>
              <div className="d-flex align-items-center gap-1" style={{ fontSize: '0.72rem' }}>
                {sourceType === 'live' ? (
                  <span className="text-success fw-semibold text-truncate">
                    ● ข้อมูลจริง {remainingMinutes > 0 ? `(ล้างใน ${remainingMinutes} น.)` : ''}
                  </span>
                ) : (
                  <span className="text-muted-theme text-truncate">รอข้อมูลล่าสุด</span>
                )}
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-1 flex-shrink-0">
            <button
              type="button"
              className="btn btn-sm btn-pastel-primary px-2 py-1"
              onClick={onSyncNow}
              disabled={isSyncing}
              title="ดึงข้อมูลล่าสุด"
              aria-label="ดึงข้อมูลล่าสุด"
            >
              {isSyncing ? (
                <span className="spinner-border spinner-border-sm" />
              ) : (
                <i className="bi bi-cloud-arrow-down-fill" />
              )}
            </button>

            <button
              type="button"
              className="btn btn-sm btn-pastel-soft px-2 py-1"
              onClick={onOpenPrint}
              title="พิมพ์รายงาน A4"
              aria-label="พิมพ์รายงาน A4"
            >
              <i className="bi bi-printer-fill" />
            </button>

            <button
              type="button"
              className="btn btn-sm btn-pastel-soft px-2 py-1"
              onClick={onToggleThemePreference}
              title={`สลับโหมดสี (${todayThemeInfo.name})`}
              aria-label="สลับโหมดสีตามวัน"
            >
              <i className="bi bi-palette2" />
            </button>

            <button
              type="button"
              className="btn btn-sm btn-pastel-soft px-2 py-1"
              onClick={onToggleColorMode}
              title="สลับโหมดสว่าง / โหมดมืด"
              aria-label="สลับโหมดสว่างหรือมืด"
            >
              <i className={`bi ${colorMode === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-danger rounded-pill px-2 py-1"
              onClick={onLogout}
              title={`ออกจากระบบ (${username})`}
              aria-label="ออกจากระบบ"
            >
              <i className="bi bi-box-arrow-right" />
            </button>
          </div>
        </div>

        {/* Desktop Header (>= lg) */}
        <div className="d-none d-lg-flex flex-wrap align-items-center justify-content-between gap-2">
          {/* Brand */}
          <div className="d-flex align-items-center gap-2">
            <div
              className="d-flex align-items-center justify-content-center rounded-circle text-white shadow-sm"
              style={{
                width: 42,
                height: 42,
                background: 'var(--accent-gradient)',
                flexShrink: 0,
              }}
            >
              <i className="bi bi-hospital fs-5" />
            </div>
            <div>
              <div className="fw-bold font-display lh-sm" style={{ fontSize: '1.05rem' }}>
                แดชบอร์ดสนับสนุนเครือข่าย รพ.สต.
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2 small text-muted-theme">
                <span>
                  <i className="bi bi-clock-history me-1 text-accent" />
                  อัปเดตล่าสุด: <strong>{lastUpdatedLabel}</strong>
                </span>
                {sourceType === 'live' ? (
                  <>
                    <span className="badge rounded-pill bg-success-subtle text-success-emphasis">
                      ข้อมูลจริงล่าสุด
                    </span>
                    {remainingMinutes > 0 && (
                      <span
                        className="badge rounded-pill badge-pastel"
                        title="ข้อมูลชั่วคราวจะถูกล้างออกอัตโนมัติเมื่อครบ 60 นาที หรือเมื่อออกจากระบบ"
                      >
                        <i className="bi bi-hourglass-split me-1" />
                        ล้างอัตโนมัติใน {remainingMinutes} นาที
                      </span>
                    )}
                  </>
                ) : (
                  <span className="badge rounded-pill badge-pastel">รอเชื่อมต่อข้อมูล</span>
                )}
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="d-flex flex-wrap align-items-center gap-2">
            {/* Sync Button */}
            <button
              type="button"
              className="btn btn-sm btn-pastel-primary px-3"
              onClick={onSyncNow}
              disabled={isSyncing}
            >
              {isSyncing ? (
                <>
                  <span className="spinner-border spinner-border-sm me-1" />
                  กำลังดึงข้อมูล...
                </>
              ) : (
                <>
                  <i className="bi bi-cloud-arrow-down-fill me-1" />
                  ดึงข้อมูลล่าสุด
                </>
              )}
            </button>

            {/* Print A4 Button */}
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft px-3"
              onClick={onOpenPrint}
            >
              <i className="bi bi-printer-fill me-1" />
              พิมพ์รายงาน A4
            </button>

            {/* Theme Preference */}
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft"
              onClick={onToggleThemePreference}
              title={`สลับโหมดสี (${todayThemeInfo.name})`}
            >
              <i className="bi bi-palette2 me-1" />
              <span>
                {themePreference === 'auto' ? `สี${todayThemeInfo.shortName}` : 'ชมพูอ่อน'}
              </span>
            </button>

            {/* Light/Dark */}
            <button
              type="button"
              className="btn btn-sm btn-pastel-soft"
              onClick={onToggleColorMode}
              title="สลับโหมดสว่าง / โหมดมืด"
              aria-label="สลับโหมดสว่างหรือมืด"
            >
              <i className={`bi ${colorMode === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} />
            </button>

            {/* Logout */}
            <button
              type="button"
              className="btn btn-sm btn-outline-danger rounded-pill px-3"
              onClick={onLogout}
              title={`ออกจากระบบ (${username})`}
            >
              <i className="bi bi-box-arrow-right me-1" />
              <span>ออก</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
