import React, { useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Loader2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  PavilionSettings,
  PaymentSession,
  SavedPaymentReceipt,
  ThemeConfig,
} from '../types';
import {
  buildVietQrUrl,
  formatVnd,
  getBankDisplayName,
  sanitizeBankAccountNo,
} from '../utils/payment';

export interface PaymentCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeConfig;
  settings: PavilionSettings;
  session: PaymentSession | null;
  loadingSession: boolean;
  savedReceipts: SavedPaymentReceipt[];
  onSelectSavedReceipt: (sessionId: string) => void;
  onNotify: (msg: string) => void;
}

export function PaymentCheckoutModal({
  open,
  onClose,
  theme,
  settings,
  session,
  loadingSession,
  savedReceipts,
  onSelectSavedReceipt,
  onNotify,
}: PaymentCheckoutModalProps) {
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [showHistory, setShowHistory] = useState(false);

  if (!open) return null;

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify(`📋 Đã sao chép ${label}!`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1800);
    } catch {
      onNotify(`⚠️ Không thể tự động sao chép, hãy bôi đen ${label} để chép thủ công.`);
    }
  };

  const bankName = getBankDisplayName(settings.bankCode);
  const accountNo = sanitizeBankAccountNo(settings.bankAccountNo);
  const accountName = (settings.bankAccountName || '').trim();
  const vietQrUrl =
    session && session.status === 'pending'
      ? buildVietQrUrl({
          bankCode: settings.bankCode || '',
          accountNo,
          accountName,
          amountVnd: session.amountVnd,
          addInfo: session.paymentCode,
          template: 'compact2',
        })
      : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thanh toán QR tự động nhận Code"
      className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className={`rounded-3xl p-4 sm:p-5 w-full max-w-md max-h-[92vh] overflow-y-auto border shadow-2xl space-y-3.5 ${theme.cardBg}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display-serif text-xl sm:text-2xl font-bold text-[#fff7e8] flex items-center gap-2">
              {session?.status === 'paid' ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Đã Mở Khoá Code</span>
                </>
              ) : session?.status === 'rejected_zalopay' ? (
                <>
                  <Ban className="w-5 h-5 text-rose-400 shrink-0" />
                  <span className="text-rose-200">Từ Chối Mở Code (ZaloPay)</span>
                </>
              ) : (
                <>
                  <QrCode className="w-5 h-5 text-[#fde68a] shrink-0" />
                  <span>Thanh Toán QR Tự Động</span>
                </>
              )}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {session?.status === 'paid'
                ? 'Giao dịch đã xác nhận • Toàn bộ code của bạn đã sẵn sàng bên dưới'
                : session?.status === 'rejected_zalopay'
                ? 'Phát hiện giao dịch chuyển khoản qua ZaloPay • Hệ thống không mở khoá code'
                : 'Quét QR đúng số tiền & nội dung • Code tự hiện ngay sau khi chuyển khoản'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {savedReceipts.length > 0 && (
              <button
                type="button"
                aria-label="Xem lịch sử giao dịch đã lưu"
                aria-expanded={showHistory}
                onClick={() => setShowHistory((v) => !v)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer border ${
                  showHistory
                    ? 'bg-[#e6be70]/25 border-[#e6be70] text-[#fde68a]'
                    : 'bg-white/10 border-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Đã mua ({savedReceipts.length})</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Đóng cửa sổ thanh toán"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Saved Receipts Switcher */}
        {showHistory && savedReceipts.length > 0 && (
          <div className="rounded-2xl p-3 bg-black/45 border border-[#e6be70]/35 space-y-2 text-xs">
            <p className="font-bold text-[#fde68a] text-[11px]">
              🎁 Lịch sử đơn QR trên thiết bị này:
            </p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {savedReceipts.map((rec) => {
                const isCurrent = session?.id === rec.sessionId;
                return (
                  <button
                    key={rec.sessionId}
                    type="button"
                    onClick={() => {
                      onSelectSavedReceipt(rec.sessionId);
                      setShowHistory(false);
                    }}
                    className={`w-full text-left rounded-xl p-2 border transition flex items-center justify-between gap-2 cursor-pointer ${
                      isCurrent
                        ? 'bg-[#e6be70]/20 border-[#e6be70]'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#fff7e8] text-[11px] truncate">
                        {rec.paymentCode} • {formatVnd(rec.amountVnd)}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {rec.itemLabels.join(', ') || rec.ticketId}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        rec.status === 'paid'
                          ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                          : rec.status === 'rejected_zalopay'
                          ? 'bg-rose-600/35 text-rose-200 border border-rose-400/50'
                          : 'bg-amber-600/30 text-amber-200 border border-amber-400/40'
                      }`}
                    >
                      {rec.status === 'paid'
                        ? '✓ Đã mở'
                        : rec.status === 'rejected_zalopay'
                        ? '🚫 ZaloPay'
                        : 'Đang chờ'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Loading State */}
        {loadingSession && !session && (
          <div className="rounded-2xl p-8 bg-black/35 border border-white/10 text-center space-y-2">
            <Loader2 className="w-7 h-7 text-[#fde68a] animate-spin mx-auto" />
            <p className="text-xs text-slate-200">
              Đang khởi tạo mã VietQR giao dịch an toàn...
            </p>
          </div>
        )}

        {/* Empty State (opened from history with no active session) */}
        {!loadingSession && !session && (
          <div className="rounded-2xl p-6 bg-black/35 border border-white/10 text-center space-y-2 text-xs text-slate-300">
            <p>Chưa có phiên thanh toán nào đang chọn.</p>
            {savedReceipts.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectSavedReceipt(savedReceipts[0].sessionId)}
                className={`px-4 py-2 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
              >
                Mở đơn gần nhất ({savedReceipts[0].paymentCode})
              </button>
            )}
          </div>
        )}

        {/* PENDING STATE: VIETQR + TRANSFER DETAILS */}
        {session && session.status === 'pending' && (
          <div className="space-y-3 text-xs">
            {/* Live listening banner */}
            <div className="rounded-2xl p-3 bg-amber-950/45 border border-amber-400/40 flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 text-[#fde68a] animate-spin shrink-0" />
              <p className="text-[11px] text-amber-100 leading-relaxed">
                Đang tự động lắng nghe giao dịch ngân hàng cho mã{' '}
                <strong className="font-mono text-[#fde68a]">
                  {session.paymentCode}
                </strong>
                . Chuyển đúng số tiền & nội dung, code sẽ tự bật ra ngay tại đây!
              </p>
            </div>

            {/* VietQR Image */}
            {vietQrUrl ? (
              <div className="rounded-2xl p-3 bg-white text-slate-900 flex flex-col items-center gap-2 shadow-inner">
                <img
                  src={vietQrUrl}
                  alt={`Mã VietQR chuyển khoản ${formatVnd(session.amountVnd)} nội dung ${session.paymentCode}`}
                  className="w-60 h-auto max-w-full rounded-xl object-contain"
                />
                <div className="flex items-center gap-2">
                  <a
                    href={vietQrUrl}
                    target="_blank"
                    rel="noreferrer"
                    download={`VietQR_${session.paymentCode}.png`}
                    className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-800 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Lưu ảnh QR để quét</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl p-4 bg-rose-950/50 border border-rose-400/40 text-rose-100 text-[11px] leading-relaxed">
                ⚠️ Chủ Các chưa cấu hình đầy đủ Ngân hàng / Số tài khoản nhận tiền trong
                Động Phủ. Hãy liên hệ trực tiếp Chủ Các với mã đơn{' '}
                <strong className="font-mono">{session.ticketId}</strong>.
              </div>
            )}

            {/* Explicit Anti-ZaloPay Warning Banner */}
            <div className="rounded-2xl p-3 bg-rose-950/60 border border-rose-400/50 flex items-start gap-2.5 text-rose-100">
              <Ban className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                <strong className="text-rose-200">
                  🚫 TUYỆT ĐỐI KHÔNG dùng ZaloPay quét mã / chuyển khoản!
                </strong>{' '}
                Chỉ quét bằng App Ngân Hàng hoặc MoMo. Nếu chuyển bằng ZaloPay, web sẽ tự
                động báo lỗi và <strong>không có code</strong>.
              </p>
            </div>

            {/* Structured Copyable Bank Details */}
            <div
              className={`rounded-2xl p-3 border space-y-2 ${theme.subCardBg}`}
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="text-slate-400">Ngân hàng</span>
                <span className="font-bold text-white text-right">
                  {bankName}
                </span>
              </div>

              {accountName && (
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                  <span className="text-slate-400">Chủ tài khoản</span>
                  <span className="font-bold text-white uppercase text-right">
                    {accountName}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="text-slate-400">Số tài khoản</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-white">
                    {accountNo || 'Chưa cấu hình'}
                  </span>
                  {accountNo && (
                    <button
                      type="button"
                      aria-label="Sao chép số tài khoản"
                      onClick={() =>
                        void copyText('acc', accountNo, 'số tài khoản')
                      }
                      className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[#fde68a] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'acc' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Chép</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="text-slate-400">Số tiền chính xác</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-extrabold text-sm text-emerald-300">
                    {formatVnd(session.amountVnd)}
                  </span>
                  <button
                    type="button"
                    aria-label="Sao chép số tiền"
                    onClick={() =>
                      void copyText(
                        'amt',
                        String(session.amountVnd),
                        'số tiền'
                      )
                    }
                    className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-emerald-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'amt' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>Chép</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-amber-200 font-semibold">
                  Nội dung CK (bắt buộc)
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 font-mono font-extrabold text-sm text-[#fde68a]">
                    {session.paymentCode}
                  </span>
                  <button
                    type="button"
                    aria-label="Sao chép nội dung chuyển khoản"
                    onClick={() =>
                      void copyText(
                        'code',
                        session.paymentCode,
                        'nội dung chuyển khoản'
                      )
                    }
                    className="px-2 py-1 rounded-full bg-amber-500/25 hover:bg-amber-500/35 text-[#fde68a] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'code' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>Chép</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Selected items summary */}
            {session.itemLabels.length > 0 && (
              <div className="rounded-2xl p-3 bg-black/35 border border-white/10 space-y-1.5">
                <p className="text-[11px] font-semibold text-[#fde68a]">
                  🦋 Các mẫu sẽ tự mở khoá ({session.itemLabels.length} mẫu):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {session.itemLabels.map((lbl, idx) => (
                    <span
                      key={`${lbl}_${idx}`}
                      className="px-2.5 py-0.5 rounded-full bg-[#2a1019] border border-[#e6be70]/35 text-[10px] text-[#fff7e8]"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[10px] text-slate-400 text-center leading-relaxed">
              🔒 Giao dịch được bảo vệ & lưu trên máy này. Bạn có thể đóng và mở lại
              mục <strong>Code Đã Mua</strong> bất cứ lúc nào.
            </p>
          </div>
        )}

        {/* REJECTED ZALOPAY STATE: NO CODE UNLOCKED */}
        {session && session.status === 'rejected_zalopay' && (
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl p-5 bg-rose-950/75 border-2 border-rose-400/70 text-center space-y-2.5 shadow-lg">
              <div className="w-12 h-12 rounded-full bg-rose-500/25 border border-rose-400/60 flex items-center justify-center mx-auto">
                <Ban className="w-6 h-6 text-rose-300" />
              </div>
              <h3 className="font-display-serif text-lg sm:text-xl font-extrabold text-rose-200">
                Bạn đã dùng ZaloPay! Nên sẽ không có code.
              </h3>
              <p className="text-[11.5px] text-rose-100/95 leading-relaxed">
                Hệ thống phát hiện giao dịch này được chuyển từ <strong>ZaloPay</strong>.
                Đúng theo quy định bạn đã xác nhận khi đóng <strong>Ấn Chu Sa</strong>,
                mọi giao dịch chuyển khoản qua ZaloPay đều bị từ chối tự động và{' '}
                <strong>sẽ không được mở khoá code</strong>.
              </p>
              <div className="pt-1.5 border-t border-rose-400/25 text-[11px] text-rose-200/90 space-y-0.5">
                <p>
                  Mã đơn: <strong className="font-mono">{session.ticketId}</strong> • Mã
                  CK: <strong className="font-mono">{session.paymentCode}</strong>
                </p>
                {session.sepayTxId && (
                  <p className="text-[10px] text-rose-300/80">
                    Mã tham chiếu: <span className="font-mono">#{session.sepayTxId}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl p-3 bg-black/40 border border-white/10 text-[11px] text-slate-300 text-center leading-relaxed">
              Nếu bạn muốn mua lại đúng quy định, vui lòng tạo đơn mới và chỉ thanh toán
              bằng <strong>App Ngân Hàng</strong> hoặc <strong>MoMo</strong> (tuyệt đối
              không dùng ZaloPay).
            </div>
          </div>
        )}

        {/* PAID / UNLOCKED STATE: DELIVERED SECRET CODES */}
        {session && session.status === 'paid' && (
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl p-3.5 bg-emerald-950/55 border border-emerald-400/50 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Thanh toán thành công!</span>
                </span>
                <span className="font-mono font-bold text-emerald-300">
                  {formatVnd(session.paidAmountVnd || session.amountVnd)}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/90">
                Mã đơn: <strong className="font-mono">{session.ticketId}</strong> •
                Mã CK: <strong className="font-mono">{session.paymentCode}</strong>
                {session.sepayTxId ? ` • GD #${session.sepayTxId}` : ''}
              </p>
            </div>

            {session.deliveredItems.length === 0 ? (
              <div className="rounded-2xl p-4 bg-black/40 border border-[#e6be70]/35 text-center space-y-1.5">
                <p className="font-bold text-[#fde68a]">
                  ✓ Chủ Các đã nhận đủ tiền &amp; lưu thông tin chuyển khoản vào đơn!
                </p>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Đơn <strong className="font-mono">{session.ticketId}</strong> đã được
                  ghi nhận thanh toán tự động. Chủ Các sẽ tiến hành xử lý và gửi thành
                  phẩm / code trực tiếp qua kênh liên hệ bạn đã điền.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {session.deliveredItems.map((item, idx) => {
                  const hasQr = Array.isArray(item.qrUrls) && item.qrUrls.length > 0;
                  const hasDrv = Boolean(item.drvUrl);
                  const hasNote = Boolean(item.deliveryNote);
                  const hasAnyAsset = hasQr || hasDrv || hasNote;

                  return (
                    <div
                      key={`${item.sampleId}_${idx}`}
                      className="rounded-2xl p-3.5 bg-[#170c16] border border-[#e6be70]/55 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                        <p className="font-bold text-[#fde68a] text-sm truncate">
                          <span className="font-mono mr-1.5">{item.code}</span>
                          {item.title}
                        </p>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
                          ✓ Đã mở
                        </span>
                      </div>

                      {hasQr && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-sky-200">
                            📷 Ảnh Mã QR gốc ({item.qrUrls.length} ảnh):
                          </p>
                          <div className="grid grid-cols-1 gap-2.5">
                            {item.qrUrls.map((qrUrl, qIdx) => (
                              <div
                                key={`${qrUrl}_${qIdx}`}
                                className="rounded-xl p-2 bg-white flex flex-col items-center gap-1.5"
                              >
                                <img
                                  src={qrUrl}
                                  alt={`Mã QR ${item.code} ảnh ${qIdx + 1}`}
                                  className="max-h-64 w-auto object-contain rounded-lg"
                                />
                                <a
                                  href={qrUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={`${item.code.replace('#', '')}_QR_${qIdx + 1}.png`}
                                  className="px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-800"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Tải / Mở ảnh QR #{qIdx + 1}</span>
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {hasDrv && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#fde68a]">
                            🔗 Link Drive / Project:
                          </p>
                          <div className="flex items-center gap-2">
                            <a
                              href={item.drvUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex-1 py-2 px-3 rounded-full font-bold text-center flex items-center justify-center gap-1.5 ${theme.primaryBtn}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Mở Link Code / DRV</span>
                            </a>
                            <button
                              type="button"
                              aria-label={`Sao chép link DRV của ${item.code}`}
                              onClick={() =>
                                void copyText(
                                  `drv_${item.sampleId}`,
                                  item.drvUrl,
                                  `link DRV ${item.code}`
                                )
                              }
                              className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-[#fde68a] font-semibold cursor-pointer"
                            >
                              {copiedKey === `drv_${item.sampleId}`
                                ? '✓'
                                : 'Chép'}
                            </button>
                          </div>
                        </div>
                      )}

                      {hasNote && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-semibold text-amber-200">
                              📜 Code / Hướng dẫn từ Chủ Các:
                            </p>
                            <button
                              type="button"
                              aria-label={`Sao chép ghi chú code ${item.code}`}
                              onClick={() =>
                                void copyText(
                                  `note_${item.sampleId}`,
                                  item.deliveryNote,
                                  `nội dung code ${item.code}`
                                )
                              }
                              className="text-[10px] text-[#fde68a] underline cursor-pointer"
                            >
                              {copiedKey === `note_${item.sampleId}`
                                ? '✓ Đã chép'
                                : 'Sao chép'}
                            </button>
                          </div>
                          <p className="p-2.5 rounded-xl bg-black/50 border border-white/10 text-slate-100 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed">
                            {item.deliveryNote}
                          </p>
                        </div>
                      )}

                      {!hasAnyAsset && (
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          ✓ Đã xác nhận thanh toán cho mẫu này. Chủ Các chưa gắn link tự
                          giao trong kho nên sẽ gửi code trực tiếp qua liên hệ bạn đã
                          điền.
                        </p>
                      )}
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
