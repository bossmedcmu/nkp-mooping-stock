import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // ซ่อนรายละเอียดทางเทคนิคจากหน้าจอผู้ใช้
  }

  handleReload = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="container py-5">
          <div className="pastel-card p-4 p-md-5 text-center mx-auto" style={{ maxWidth: 520 }}>
            <div
              className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
              style={{
                width: 64,
                height: 64,
                background: 'var(--accent-gradient)',
                color: '#fff',
              }}
            >
              <i className="bi bi-exclamation-triangle-fill fs-3" />
            </div>
            <h2 className="h5 fw-bold font-display mb-2">
              ขออภัย เกิดข้อขัดข้องในการแสดงผลหน้านี้
            </h2>
            <p className="small text-muted-theme mb-4">
              กรุณากดปุ่มด้านล่างเพื่อโหลดหน้านี้ใหม่อีกครั้ง ข้อมูลบนระบบต้นทางยังคงปลอดภัยตามปกติ
            </p>
            <button
              type="button"
              className="btn btn-pastel-primary px-4"
              onClick={this.handleReload}
            >
              <i className="bi bi-arrow-clockwise me-2" />
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
