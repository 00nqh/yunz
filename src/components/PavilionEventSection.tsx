import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Lock,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  PavilionEvent,
  PavilionEventReward,
  ThemeConfig,
} from '../types';
import {
  describeEventDiscountRulesListVi,
  eventHasBulkDiscount,
  eventHasShareCode,
  formatCountdownVi,
  formatEventWindowSummaryVi,
  getEventLifecycleStatus,
  shouldDisplayEventOnStorefront,
} from '../utils/pavilionEvent';
import { CultivationSampleViewport } from './CultivationSampleViewport';

interface PavilionEventSectionProps {
  event: PavilionEvent;
  nowMs: number;
  theme: ThemeConfig;
  isOwnerUnlocked: boolean;
  onOpenSkillShop: () => void;
  onOpenAdminEventTab: () => void;
  onFetchActiveShareReward: () => Promise<PavilionEventReward | null>;
  onTriggerToast: (msg: string) => void;
}

export function PavilionEventSection({
  event,
  nowMs,
  theme,
  isOwnerUnlocked,
  onOpenSkillShop,
  onOpenAdminEventTab,
  onFetchActiveShareReward,
  onTriggerToast,
}: PavilionEventSectionProps) {
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [loadingReward, setLoadingReward] = useState(false);
  const [loadedReward, setLoadedReward] = useState<PavilionEventReward | null>(
    null
  );

  const status = getEventLifecycleStatus(event, nowMs);
  const visible = shouldDisplayEventOnStorefront(event, nowMs);

  // Immediately close shared code modal if the event time window expires while viewing
  useEffect(() => {
    if (rewardModalOpen && status !== 'active') {
      setRewardModalOpen(false);
      setLoadedReward(null);
    }
  }, [rewardModalOpen, status]);

  if (!visible) return null;

  const hasDiscount = eventHasBulkDiscount(event);
  const hasShare = eventHasShareCode(event);
  const windowText = formatEventWindowSummaryVi(event.startAtMs, event.endAtMs);
  const countdownText =
    status === 'upcoming'
      ? `Mở sau: ${formatCountdownVi(event.startAtMs, nowMs)}`
      : status === 'active'
      ? `Kết thúc sau: ${formatCountdownVi(event.endAtMs, nowMs)}`
      : 'Đã hết thời hạn sự kiện';

  const handleOpenShareReward = async () => {
    if (status !== 'active') {
      onTriggerToast(
        status === 'upcoming'
          ? '⏳ Chưa tới giờ mở sự kiện — đạo hữu vui lòng đợi thêm nhé!'
          : '🌙 Sự kiện đã kết thúc!'
      );
      return;
    }
    setLoadingReward(true);
    try {
      const reward = await onFetchActiveShareReward();
      if (
        !reward ||
        (reward.qrUrls.length === 0 &&
          !reward.drvUrl.trim() &&
          !reward.note.trim())
      ) {
        onTriggerToast('⚠️ Chủ Các đang cập nhật quà code cho sự kiện này!');
        return;
      }
      setLoadedReward(reward);
      setRewardModalOpen(true);
    } catch {
      onTriggerToast(
        '⚠️ Chỉ có thể mở code sự kiện trong đúng khung giờ chỉ định!'
      );
    } finally {
      setLoadingReward(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onTriggerToast(`✓ Đã sao chép ${label}!`);
    } catch {
      onTriggerToast('⚠️ Không thể tự sao chép trên trình duyệt này.');
    }
  };

  return (
    <>
      <section
        id="pavilion-event-section"
        aria-label={`Sự kiện: ${event.title}`}
        className={`rounded-3xl p-4 border shadow-lg space-y-3 relative overflow-hidden ${theme.cardBg}`}
      >
        {/* Top bar: Status Badge + Countdown + Optional Admin Shortcut */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                status === 'active'
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : status === 'upcoming'
                  ? 'bg-amber-500/20 border-amber-300/60 text-amber-200'
                  : 'bg-slate-700/40 border-slate-500/50 text-slate-300'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              {status === 'active'
                ? 'SỰ KIỆN ĐANG DIỄN RA'
                : status === 'upcoming'
                ? 'SỰ KIỆN SẮP DIỄN RA'
                : 'SỰ KIỆN ĐÃ KẾT THÚC'}
            </span>

            {isOwnerUnlocked && (
              <button
                type="button"
                onClick={onOpenAdminEventTab}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-semibold text-[#fde68a] cursor-pointer"
              >
                ✏️ Sửa sự kiện
              </button>
            )}
          </div>

          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 border border-[#e6be70]/35 text-[10px] font-semibold text-[#fde68a]">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{countdownText}</span>
          </span>
        </div>

        {/* Event Title, Date Range & Description */}
        <div className="space-y-1">
          <h2 className="font-display-serif text-xl sm:text-2xl font-bold text-[#fff5e0] leading-snug">
            🎉 {event.title}
          </h2>
          {windowText && (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#fde68a] font-medium">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Thời gian: {windowText}</span>
            </p>
          )}
          {event.description && (
            <p className="text-xs text-slate-200/95 leading-relaxed whitespace-pre-line pt-0.5">
              {event.description}
            </p>
          )}
        </div>

        {/* Bulk Code Discount Box */}
        {hasDiscount && (() => {
          const discountRules = describeEventDiscountRulesListVi(event);
          if (discountRules.length === 0) return null;
          return (
            <div
              className={`rounded-2xl p-3 border space-y-2 ${theme.subCardBg}`}
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-2xl bg-amber-500/20 border border-[#e6be70]/50 flex items-center justify-center text-[#fde68a] shrink-0 mt-0.5">
                  <Tag className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold text-[#fff7e8]">
                    Ưu Đãi Giảm Giá Theo Từng Mục
                  </p>
                  <ul className="space-y-1">
                    {discountRules.map((item) => (
                      <li
                        key={item.bucket}
                        className="text-[11px] text-emerald-300 font-semibold leading-snug"
                      >
                        <span className="text-[#fde68a] font-bold">
                          {item.categoryLabel}
                        </span>{' '}
                        · {item.ruleText}
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-slate-400">
                    {status === 'active'
                      ? 'Tự động tính giá giảm riêng cho Skill, Intro & Pj trong Nơi Mua Skill và mã thanh toán VietQR.'
                      : status === 'upcoming'
                      ? 'Ưu đãi sẽ tự động áp dụng ngay khi đến giờ mở sự kiện.'
                      : 'Thời hạn giảm giá đã khép lại — giá các mục đã trở về mức gốc.'}
                  </p>
                </div>
              </div>

              {status === 'active' && (
                <button
                  type="button"
                  onClick={onOpenSkillShop}
                  className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer transition transform active:scale-98 ${theme.primaryBtn}`}
                >
                  {discountRules.length === 1 &&
                  discountRules[0].bucket === 'skill' &&
                  event.discountScope !== 'amount_off'
                    ? `Chọn Mua Code Hưởng Giá Sự Kiện (${event.discountToPriceK}k)`
                    : 'Mở Nơi Mua Skill · Áp Dụng Giá Sự Kiện'}
                </button>
              )}
            </div>
          );
        })()}

        {/* Event Share Code Box */}
        {hasShare && (
          <div
            className={`rounded-2xl p-3 border space-y-2.5 ${theme.subCardBg}`}
          >
            <div className="flex items-center gap-3">
              {event.sharePreviewVideoUrl && (
                <div className="w-16 aspect-[9/16] rounded-xl overflow-hidden bg-black border border-white/15 shrink-0">
                  <CultivationSampleViewport
                    videoUrl={event.sharePreviewVideoUrl}
                    sample={{ duration: 3, scene: 'lanterns' }}
                  />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#fff7e8]">
                  <Gift className="w-4 h-4 text-[#fde68a] shrink-0" />
                  <span className="truncate">
                    {event.shareLabel || 'Share Code Sự Kiện Giới Hạn'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {status === 'active'
                    ? 'Code quà tặng đang mở công khai trong thời hạn sự kiện — chạm bên dưới để nhận ngay!'
                    : status === 'upcoming'
                    ? 'Code sự kiện đang niêm phong — sẽ tự động mở khoá đúng giờ bắt đầu.'
                    : 'Đã hết thời hạn mở share code của kỳ sự kiện này.'}
                </p>
              </div>
            </div>

            {status === 'active' ? (
              <button
                type="button"
                disabled={loadingReward}
                onClick={() => {
                  void handleOpenShareReward();
                }}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-extrabold text-xs border border-amber-200/70 shadow-md cursor-pointer transition disabled:opacity-60"
              >
                {loadingReward
                  ? '⏳ Đang mở phong ấn quà sự kiện...'
                  : '🎁 Mở Nhận Code Sự Kiện Ngay'}
              </button>
            ) : (
              <div className="w-full py-2 px-3 rounded-full bg-black/40 border border-white/10 text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {status === 'upcoming'
                    ? 'Mở khoá khi sự kiện bắt đầu'
                    : 'Đã khoá sau khi hết hạn sự kiện'}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* MODAL NHẬN SHARE CODE SỰ KIỆN (CHỈ MỞ TRONG THỜI HẠN ACTIVE) */}
      {rewardModalOpen && loadedReward && status === 'active' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Quà sự kiện: ${event.title}`}
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className={`rounded-3xl p-4 sm:p-5 w-full max-w-md max-h-[90vh] overflow-y-auto border shadow-2xl space-y-3.5 ${theme.cardBg}`}
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/10">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-emerald-300 font-bold">
                  🎁 Share Code Sự Kiện • Có Hạn
                </span>
                <h3 className="font-display-serif text-xl font-bold text-[#fff7e8]">
                  {event.shareLabel || event.title}
                </h3>
                <p className="text-[11px] text-[#fde68a]">
                  ⏰ Tự động đóng sau: {formatCountdownVi(event.endAtMs, nowMs)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng quà sự kiện"
                onClick={() => setRewardModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadedReward.note.trim() && (
              <div className="rounded-2xl p-3 bg-black/40 border border-[#e6be70]/30 text-xs text-slate-100 whitespace-pre-line leading-relaxed">
                {loadedReward.note}
              </div>
            )}

            {loadedReward.qrUrls.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#fde68a]">
                  Ảnh mã QR Code ({loadedReward.qrUrls.length}):
                </p>
                <div className="grid grid-cols-1 gap-3">
                  {loadedReward.qrUrls.map((qrUrl, idx) => (
                    <div
                      key={`${qrUrl}_${idx}`}
                      className="rounded-2xl p-2.5 bg-black/45 border border-white/15 space-y-2 text-center"
                    >
                      <img
                        src={qrUrl}
                        alt={`QR Sự kiện ${idx + 1}`}
                        className="max-h-72 mx-auto rounded-xl object-contain bg-white p-1.5"
                      />
                      <a
                        href={qrUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={`qr_su_kien_${idx + 1}.png`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-[#e6be70]/40 text-xs font-semibold text-[#fde68a]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Mở / Tải ảnh QR #{idx + 1}</span>
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {loadedReward.drvUrl.trim() && (
              <div className="rounded-2xl p-3 bg-black/40 border border-emerald-400/35 space-y-2">
                <p className="text-xs font-bold text-emerald-300">
                  Liên kết Drive / File Code:
                </p>
                <p className="text-[11px] text-slate-300 break-all">
                  {loadedReward.drvUrl}
                </p>
                <div className="flex gap-2">
                  <a
                    href={loadedReward.drvUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Mở Link Nhận Code</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyText(loadedReward.drvUrl, 'liên kết code');
                    }}
                    className="py-2 px-3 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Chép</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setRewardModalOpen(false)}
              className="w-full py-2.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </>
  );
}
