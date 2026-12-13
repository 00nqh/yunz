import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi ngoài ý muốn.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#140b14] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-3xl p-6 bg-[#21121d] border border-[#e6be70]/40 text-center space-y-3 shadow-2xl">
            <div className="text-3xl">🏮</div>
            <h1 className="font-display-serif text-2xl font-bold text-[#fff4de]">
              Tàng Ảnh Các tạm gián đoạn
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Đã có sự cố kết nối hoặc dữ liệu. Vui lòng tải lại trang để tiếp tục.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#b83343] to-[#d95362] text-white text-xs font-bold border border-[#f5d48f]/45 cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
