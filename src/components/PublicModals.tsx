import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Download, ExternalLink, Lock, X } from 'lucide-react';
import {
  INPUT_CODE_STYLES,
  ORDER_SERVICES,
  ORDER_STYLES,
  SHOWCASE_PAGE_SIZE,
  SKILL_SHOP_CATEGORIES,
} from '../constants';
import {
  DAILY_FORTUNE_LIMIT,
  doesOrderServiceHavePrivacy,
  formatOrderSkillLabel,
  isShowcaseSample,
  matchesSampleCategory,
  paginateSamples,
  type FortuneMissBlessing,
} from '../utils/logic';
import { formatVnd, isBankPaymentConfigured } from '../utils/payment';
import {
  calculateCheckoutPricingBreakdown,
  calculateSampleEffectivePriceK,
  describeEventDiscountRulesListVi,
} from '../utils/pavilionEvent';
import type {
  ActiveModalType,
  AspectRatioOption,
  GuestNote,
  GuestbookTabType,
  OrderServiceId,
  OrderTicket,
  PavilionEvent,
  PavilionSettings,
  QrAsset,
  SampleItem,
  ThemeConfig,
} from '../types';
import { CultivationSampleViewport } from './CultivationSampleViewport';
import {
  FortuneMissedSlipCard,
  FortuneShakerScene,
} from './FortuneShakerScene';
import { GuideBlocks } from './GuideBlocks';

export interface PublicModalsProps {
  activeModal: ActiveModalType;
  setActiveModal: (modal: ActiveModalType) => void;
  theme: ThemeConfig;
  settings: PavilionSettings;
  samples: SampleItem[];
  samplesLoading?: boolean;
  rankedByLikes: SampleItem[];
  qrUrlsMap: Record<string, QrAsset[]>;
  isSampleLockedForVisitor: (sample: SampleItem) => boolean;
  onOpenSkillShopFromCard: (sample: SampleItem, e?: React.MouseEvent) => void;

  // Guestbook
  guestbookTab: GuestbookTabType;
  setGuestbookTab: (tab: GuestbookTabType) => void;
  guestNotes: GuestNote[];
  noteAuthor: string;
  setNoteAuthor: (v: string) => void;
  noteContent: string;
  setNoteContent: (v: string) => void;
  onAddGuestNote: (e: React.FormEvent) => void;
  orderLookupQuery: string;
  setOrderLookupQuery: (v: string) => void;
  matchedLookupOrders: OrderTicket[];

  // Order Guide (Thĩnh Mẫu)
  orderTab: 'builder' | 'guide';
  setOrderTab: (tab: 'builder' | 'guide') => void;
  orderService: OrderServiceId;
  setOrderService: (id: OrderServiceId) => void;
  orderStyle: string;
  setOrderStyle: (style: string) => void;
  orderQty: number;
  setOrderQty: React.Dispatch<React.SetStateAction<number>>;
  orderAspect: AspectRatioOption;
  setOrderAspect: (aspect: AspectRatioOption) => void;
  orderCodes: string[];
  onToggleCodeInOrder: (sample: SampleItem) => void;
  orderClientName: string;
  setOrderClientName: (v: string) => void;
  orderClientContact: string;
  setOrderClientContact: (v: string) => void;
  orderPayerTransferInfo: string;
  setOrderPayerTransferInfo: (v: string) => void;
  orderMusicIdea: string;
  setOrderMusicIdea: (v: string) => void;
  orderExtraNote: string;
  setOrderExtraNote: (v: string) => void;
  orderNeedPrivacy: boolean;
  setOrderNeedPrivacy: (v: boolean) => void;
  orderAgreedRules: boolean;
  setOrderAgreedRules: React.Dispatch<React.SetStateAction<boolean>>;
  orderError: string;
  currentEstimate: { serviceName: string; priceDisplay: string; qty: number };
  onMintJadeOrder: (e: React.FormEvent) => void;

  // Minted ticket shared between orderGuide and skillShop
  mintedTicket: OrderTicket | null;
  setMintedTicket: (ticket: OrderTicket | null) => void;
  sendingTalisman: boolean;
  talismanSent: boolean;
  onSendFlyingTalisman: () => void;
  onDownloadTicketPng: () => void;
  onStartAutoPaymentCheckout?: () => void;
  startingPayment?: boolean;
  savedReceiptsCount?: number;
  onOpenSavedReceipts?: () => void;

  // Skill Shop (Nơi Mua Skill)
  activeEvent?: PavilionEvent | null;
  eventNowMs?: number;
  selectedSkillIds: string[];
  selectedSkillObjects: SampleItem[];
  onToggleUniqueSkill: (sample: SampleItem) => void;
  skillShopFilter: string;
  setSkillShopFilter: (cat: string) => void;
  skillShopEstimateText: string;
  skillShopExactVnd?: number;
  skillShopMissingPriceCodes?: string[];
  skillClientName: string;
  setSkillClientName: (v: string) => void;
  skillClientContact: string;
  setSkillClientContact: (v: string) => void;
  skillPayerTransferInfo: string;
  setSkillPayerTransferInfo: (v: string) => void;
  skillClientNote: string;
  setSkillClientNote: (v: string) => void;
  skillNeedPrivacy: boolean;
  setSkillNeedPrivacy: (v: boolean) => void;
  skillAgreedRules: boolean;
  setSkillAgreedRules: React.Dispatch<React.SetStateAction<boolean>>;
  skillError: string;
  onMintSkillShopOrder: (e: React.FormEvent) => void;

  // Fortune Slip & VIP
  fortuneSample: SampleItem | null;
  fortuneShaking?: boolean;
  fortuneMissBlessing?: FortuneMissBlessing | null;
  fortuneLimitReached?: boolean;
  remainingFortuneDraws?: number;
  onRetryFortuneDraw?: () => void;
  vipInputPin: string;
  setVipInputPin: (v: string) => void;
  onUnlockVipSubmit: (e: React.FormEvent) => void;
}

export function PublicModals({
  activeModal,
  setActiveModal,
  theme,
  settings,
  samples,
  samplesLoading = false,
  rankedByLikes,
  qrUrlsMap,
  isSampleLockedForVisitor,
  onOpenSkillShopFromCard,
  guestbookTab,
  setGuestbookTab,
  guestNotes,
  noteAuthor,
  setNoteAuthor,
  noteContent,
  setNoteContent,
  onAddGuestNote,
  orderLookupQuery,
  setOrderLookupQuery,
  matchedLookupOrders,
  orderTab,
  setOrderTab,
  orderService,
  setOrderService,
  orderStyle,
  setOrderStyle,
  orderQty,
  setOrderQty,
  orderAspect,
  setOrderAspect,
  orderCodes,
  onToggleCodeInOrder,
  orderClientName,
  setOrderClientName,
  orderClientContact,
  setOrderClientContact,
  orderPayerTransferInfo,
  setOrderPayerTransferInfo,
  orderMusicIdea,
  setOrderMusicIdea,
  orderExtraNote,
  setOrderExtraNote,
  orderNeedPrivacy,
  setOrderNeedPrivacy,
  orderAgreedRules,
  setOrderAgreedRules,
  orderError,
  currentEstimate,
  onMintJadeOrder,
  mintedTicket,
  setMintedTicket,
  sendingTalisman,
  talismanSent,
  onSendFlyingTalisman,
  onDownloadTicketPng,
  onStartAutoPaymentCheckout,
  startingPayment = false,
  savedReceiptsCount = 0,
  onOpenSavedReceipts,
  activeEvent = null,
  eventNowMs = Date.now(),
  selectedSkillIds,
  selectedSkillObjects,
  onToggleUniqueSkill,
  skillShopFilter,
  setSkillShopFilter,
  skillShopEstimateText,
  skillShopExactVnd = 0,
  skillShopMissingPriceCodes = [],
  skillClientName,
  setSkillClientName,
  skillClientContact,
  setSkillClientContact,
  skillPayerTransferInfo,
  setSkillPayerTransferInfo,
  skillClientNote,
  setSkillClientNote,
  skillNeedPrivacy,
  setSkillNeedPrivacy,
  skillAgreedRules,
  setSkillAgreedRules,
  skillError,
  onMintSkillShopOrder,
  fortuneSample,
  fortuneShaking = false,
  fortuneMissBlessing = null,
  fortuneLimitReached = false,
  remainingFortuneDraws = DAILY_FORTUNE_LIMIT,
  onRetryFortuneDraw,
  vipInputPin,
  setVipInputPin,
  onUnlockVipSubmit,
}: PublicModalsProps) {
  const [skillShopVisibleCount, setSkillShopVisibleCount] =
    useState(SHOWCASE_PAGE_SIZE);

  useEffect(() => {
    setSkillShopVisibleCount(SHOWCASE_PAGE_SIZE);
  }, [skillShopFilter, activeModal]);

  const filteredSkillShopSamples = useMemo(
    () =>
      samples.filter(
        (s) =>
          isShowcaseSample(s) &&
          !isSampleLockedForVisitor(s) &&
          matchesSampleCategory(s.category, skillShopFilter)
      ),
    [samples, isSampleLockedForVisitor, skillShopFilter]
  );

  const skillShopPage = useMemo(
    () =>
      paginateSamples(
        filteredSkillShopSamples,
        skillShopVisibleCount,
        SHOWCASE_PAGE_SIZE
      ),
    [filteredSkillShopSamples, skillShopVisibleCount]
  );

  const skillShopPricing = useMemo(
    () =>
      calculateCheckoutPricingBreakdown(
        selectedSkillObjects,
        skillNeedPrivacy,
        activeEvent,
        eventNowMs
      ),
    [selectedSkillObjects, skillNeedPrivacy, activeEvent, eventNowMs]
  );

  if (!activeModal) return null;

  return (
    <>
      {/* MODAL 1: 🌟 MẪU MỚI RA LÒ */}
      {activeModal === 'newSamples' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mẫu Mới Ra Lò"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            className={`rounded-3xl p-4 w-full max-w-sm border space-y-3 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                🌟 Mẫu Mới Ra Lò
              </h3>
              <button
                type="button"
                aria-label="Đóng Mẫu Mới Ra Lò"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const unlockedShowcase = samples.filter(
                (s) => isShowcaseSample(s) && !isSampleLockedForVisitor(s)
              );
              const flaggedNew = unlockedShowcase.filter((s) => s.isNew);
              const featuredNewSamples = (
                flaggedNew.length > 0 ? flaggedNew : unlockedShowcase
              ).slice(0, 3);

              if (featuredNewSamples.length === 0 && samplesLoading) {
                return (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl overflow-hidden border border-white/10 bg-black/40 animate-pulse"
                        >
                          <div className="w-full aspect-[9/16] bg-white/10" />
                          <div className="p-2 flex justify-center">
                            <div className="h-2.5 w-8 rounded-full bg-white/15" />
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-center text-[11px] text-slate-300">
                      Đang tải các mẫu mới nhất...
                    </p>
                  </div>
                );
              }

              if (featuredNewSamples.length === 0) {
                return (
                  <p className="text-center text-xs text-slate-300 py-3">
                    Hiện chưa có mẫu mới công khai — bấm bên dưới để xem toàn bộ
                    Tàng Ảnh.
                  </p>
                );
              }

              return (
                <div className="grid grid-cols-3 gap-2">
                  {featuredNewSamples.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={(e) => onOpenSkillShopFromCard(s, e)}
                      aria-label={`Chọn mẫu mới ${s.code} ${s.title}`}
                      className="rounded-2xl overflow-hidden border border-white/15 bg-black/40 cursor-pointer text-left"
                    >
                      <div className="w-full aspect-[9/16]">
                        <CultivationSampleViewport sample={s} scope="modal" />
                      </div>
                      <div className="p-1.5 text-center">
                        <p className="text-[10px] font-bold text-[#fde68a] truncate">
                          {s.code}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              );
            })()}

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
            >
              Vào Xem Toàn Bộ Tàng Ảnh
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: 💌 SỔ LƯU QUANG (LƯU BÚT, TOP MẪU, TRA ĐƠN) */}
      {activeModal === 'guestbook' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sổ Lưu Quang"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            className={`rounded-3xl p-4 w-full max-w-md max-h-[88vh] overflow-y-auto border space-y-3.5 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                💌 Sổ Lưu Quang
              </h3>
              <button
                type="button"
                aria-label="Đóng Sổ Lưu Quang"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-xs font-semibold">
              {(
                [
                  { id: 'notes', label: '💌 Lưu bút' },
                  { id: 'top', label: '🏆 Top mẫu' },
                  { id: 'lookup', label: '🔎 Tra đơn' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setGuestbookTab(t.id)}
                  className={`py-2 rounded-full cursor-pointer ${
                    guestbookTab === t.id
                      ? theme.primaryBtn
                      : 'bg-black/35 text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {guestbookTab === 'notes' && (
              <div className="space-y-3 text-xs">
                <form onSubmit={onAddGuestNote} className="space-y-2">
                  <input
                    type="text"
                    aria-label="Tên hoặc username lưu bút"
                    value={noteAuthor}
                    onChange={(e) => setNoteAuthor(e.target.value)}
                    placeholder="Tên / @username của bạn..."
                    className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                  />
                  <textarea
                    rows={2}
                    aria-label="Nội dung lưu bút"
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Để lại lời nhắn hoặc gợi ý nhạc cho Chủ Các..."
                    className={`w-full rounded-2xl px-3.5 py-2 text-white outline-none border resize-none ${theme.subCardBg}`}
                  />
                  <button
                    type="submit"
                    className={`w-full py-2.5 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                  >
                    💌 Ghim Lên Tường Lưu Bút
                  </button>
                </form>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {guestNotes.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-2xl p-2.5 border space-y-1 ${theme.subCardBg}`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <strong className="text-[#fde68a]">{n.author}</strong>
                        <span className="text-slate-400">{n.time}</span>
                      </div>
                      <p className="text-slate-200">{n.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {guestbookTab === 'top' && (
              <div className="space-y-2 text-xs max-h-72 overflow-y-auto">
                {rankedByLikes.slice(0, 8).map((s, idx) => (
                  <div
                    key={s.id}
                    className={`rounded-2xl p-2.5 border flex items-center justify-between ${theme.subCardBg}`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-bold text-white truncate">
                        #{idx + 1} • {s.code} {s.title}
                      </p>
                      <p className="text-[10px] text-slate-400">{s.category}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-200 font-bold shrink-0">
                      ❤️ {s.likes || 0}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {guestbookTab === 'lookup' && (
              <div className="space-y-2.5 text-xs">
                <input
                  type="text"
                  aria-label="Tra cứu mã đơn hoặc username"
                  value={orderLookupQuery}
                  onChange={(e) => setOrderLookupQuery(e.target.value)}
                  placeholder="Nhập mã đơn (#NG-1234) hoặc @username..."
                  className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                />
                {orderLookupQuery.trim() && matchedLookupOrders.length === 0 && (
                  <p className="text-center text-slate-400 py-4">
                    Chưa tìm thấy đơn khớp trên thiết bị này.
                  </p>
                )}
                {matchedLookupOrders.map((ord) => (
                  <div
                    key={ord.ticketId}
                    className={`rounded-2xl p-3 border space-y-1 ${theme.subCardBg}`}
                  >
                    <p className="font-mono font-bold text-[#fde68a]">
                      {ord.ticketId} • ~{ord.priceDisplay}
                    </p>
                    <p className="text-white font-semibold">
                      {ord.client} ({ord.contact})
                    </p>
                    {ord.payerTransferInfo && (
                      <p className="text-[11px] text-emerald-200">
                        💳 TK chuyển: {ord.payerTransferInfo}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-300">
                      {ord.serviceName} • {ord.vibe} • Khung {ord.aspect}
                    </p>
                    {Array.isArray(ord.codes) && ord.codes.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {ord.codes.map((c, idx) => (
                          <span
                            key={`${c}_${idx}`}
                            className="px-2 py-0.5 rounded-full bg-[#2a1019] border border-[#e6be70]/40 text-[10px] text-[#fde68a]"
                          >
                            🦋 {c}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: 🏮 THĨNH MẪU */}
      {activeModal === 'orderGuide' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thĩnh Mẫu"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className={`rounded-3xl p-4 sm:p-5 w-full max-w-md max-h-[92vh] overflow-y-auto border shadow-2xl space-y-3.5 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                🏮 Thĩnh Mẫu
              </h2>
              <button
                type="button"
                aria-label="Đóng Thĩnh Mẫu"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setOrderTab('builder')}
                className={`py-2 rounded-full cursor-pointer ${
                  orderTab === 'builder'
                    ? theme.primaryBtn
                    : 'bg-black/35 text-slate-300'
                }`}
              >
                📜 Đài Khắc Đơn
              </button>
              <button
                type="button"
                onClick={() => setOrderTab('guide')}
                className={`py-2 rounded-full cursor-pointer ${
                  orderTab === 'guide'
                    ? theme.primaryBtn
                    : 'bg-black/35 text-slate-300'
                }`}
              >
                📋 Lưu Ý & Bảng Giá
              </button>
            </div>

            {orderTab === 'guide' ? (
              <div className="space-y-3">
                <div className="rounded-2xl p-3.5 bg-[#18191c] border border-white/10 space-y-2">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-[#fde68a]">
                    LƯU Ý TRƯỚC KHI GIAO DỊCH:
                  </h3>
                  <GuideBlocks
                    rawText={settings.tradeNotice}
                    accentClass="text-[#fde68a]"
                  />
                </div>

                <div className="rounded-2xl p-3.5 bg-[#18191c] border border-white/10 space-y-2">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-[#fde68a]">
                    BẢNG GIÁ THAM KHẢO:
                  </h3>
                  <GuideBlocks
                    rawText={settings.priceReference}
                    accentClass="text-white"
                  />
                </div>
              </div>
            ) : mintedTicket ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-2xl p-4 bg-[#170c16] border-2 border-[#e6be70] space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#fde68a] text-sm">
                      THIỆP {mintedTicket.ticketId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-red-600/25 border border-red-400 text-red-200 text-[10px] font-bold">
                      ẤN TÍN ĐÃ ĐÓNG
                    </span>
                  </div>
                  <p className="text-white">
                    <strong>Tên / @username:</strong> {mintedTicket.client}
                  </p>
                  <p className="text-white break-all">
                    <strong>Liên kết TikTok:</strong> {mintedTicket.contact}
                  </p>
                  {mintedTicket.payerTransferInfo && (
                    <p className="text-emerald-200">
                      <strong>Thông tin CK:</strong> {mintedTicket.payerTransferInfo}
                    </p>
                  )}
                  <p className="text-sky-200">
                    <strong>Hạng mục:</strong> {mintedTicket.serviceName} (x
                    {mintedTicket.qty}) • {mintedTicket.vibe} •{' '}
                    {mintedTicket.aspect}
                  </p>
                  {mintedTicket.codes.length > 0 && (
                    <p className="text-[#fde68a]">
                      <strong>Mẫu chọn:</strong> {mintedTicket.codes.join(', ')}
                    </p>
                  )}
                  <p className="text-slate-200 bg-black/35 p-2.5 rounded-xl whitespace-pre-line">
                    {mintedTicket.idea}
                  </p>
                  {mintedTicket.needPrivacy && (
                    <p className="text-amber-200 text-[11px] font-semibold">
                      🔒 Đã cộng +10.000đ Phí Privacy chống leak (bắt buộc)
                    </p>
                  )}
                  <p className="text-base font-bold text-[#fde68a] pt-1">
                    {mintedTicket.amountVnd && mintedTicket.amountVnd >= 1000
                      ? `Số tiền: ${formatVnd(mintedTicket.amountVnd)}`
                      : `Tạm tính: ~${mintedTicket.priceDisplay}`}
                  </p>
                </div>

                {onStartAutoPaymentCheckout &&
                  isBankPaymentConfigured(settings) &&
                  mintedTicket.amountVnd &&
                  mintedTicket.amountVnd >= 1000 && (
                    <button
                      type="button"
                      disabled={startingPayment}
                      onClick={onStartAutoPaymentCheckout}
                      className="w-full py-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold border border-emerald-300/45 shadow-[0_6px_20px_rgba(16,185,129,0.35)] cursor-pointer transition"
                    >
                      {startingPayment
                        ? '⏳ Đang tạo mã VietQR...'
                        : `💳 Tạo Mã QR Thanh Toán (${formatVnd(
                            mintedTicket.amountVnd
                          )})`}
                    </button>
                  )}

                <button
                  type="button"
                  disabled={sendingTalisman || talismanSent}
                  onClick={onSendFlyingTalisman}
                  className={`w-full py-3 rounded-full font-bold cursor-pointer ${
                    talismanSent ? 'bg-emerald-700 text-white' : theme.primaryBtn
                  }`}
                >
                  {talismanSent
                    ? '✓ Đã Gửi Tới Động Phủ Chủ Các'
                    : '🚀 Phóng Truyền Âm Phù Gửi Thẳng Chủ Các'}
                </button>

                <button
                  type="button"
                  onClick={onDownloadTicketPng}
                  className="w-full py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-[#e6be70]/40 text-[#fde68a] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Gửi / Tải Tấm Thiệp Ảnh (.PNG)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMintedTicket(null)}
                  className="w-full py-2 text-slate-400 underline cursor-pointer"
                >
                  ← Chỉnh sửa lại thông tin đơn
                </button>
              </div>
            ) : (
              <form
                onSubmit={onMintJadeOrder}
                noValidate
                className="space-y-3 text-xs"
              >
                {/* Mục 1: Dịch vụ */}
                <div className="space-y-1.5">
                  <span className="font-semibold text-[#fde68a] block">
                    1. Dịch vụ:
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ORDER_SERVICES.map((srv) => (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setOrderService(srv.id);
                          if (!doesOrderServiceHavePrivacy(srv.id)) {
                            setOrderNeedPrivacy(false);
                          }
                          if (
                            srv.id === 'edit_req' &&
                            !ORDER_STYLES.includes(orderStyle)
                          ) {
                            setOrderStyle('Múa skill');
                          } else if (
                            srv.id === 'input_code' &&
                            !INPUT_CODE_STYLES.includes(orderStyle)
                          ) {
                            setOrderStyle('Code có sẵn');
                          }
                        }}
                        className={`p-2 rounded-2xl border text-center transition cursor-pointer ${
                          orderService === srv.id
                            ? 'bg-[#c83e4d]/35 border-[#e6be70] text-white'
                            : 'bg-black/30 border-white/10 text-slate-300'
                        }`}
                      >
                        <div className="text-base">{srv.icon}</div>
                        <div className="font-bold text-[11px] leading-tight mt-0.5">
                          {srv.name}
                        </div>
                        <div className="text-[10px] text-[#fde68a] mt-0.5">
                          {srv.unitLabel}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mục 2: Hình thức */}
                {orderService === 'edit_req' && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#fde68a] block">
                      2. Hình thức:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ORDER_STYLES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderStyle(st)}
                          className={`py-2 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                            orderStyle === st
                              ? 'bg-[#c83e4d]/35 border-[#e6be70] text-[#fff7e8]'
                              : 'bg-black/30 border-white/10 text-slate-300'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {orderService === 'input_code' && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#fde68a] block">
                      2. Hình thức:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {INPUT_CODE_STYLES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderStyle(st)}
                          className={`py-2 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                            orderStyle === st
                              ? 'bg-[#c83e4d]/35 border-[#e6be70] text-[#fff7e8]'
                              : 'bg-black/30 border-white/10 text-slate-300'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Số lượng & Khung hình */}
                {orderService === 'remake_skill' ? (
                  <div>
                    <span className="font-semibold text-[#fde68a] block mb-1.5">
                      2. Số lượng skill:
                    </span>
                    <div className="flex items-center justify-between rounded-full px-3 py-1.5 bg-black/35 border border-white/15">
                      <button
                        type="button"
                        aria-label="Giảm số lượng skill"
                        onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                        className="w-8 h-8 rounded-full bg-white/10 font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <span className="font-bold text-sm">{orderQty} skill</span>
                      <button
                        type="button"
                        aria-label="Tăng số lượng skill"
                        onClick={() => setOrderQty((q) => Math.min(20, q + 1))}
                        className="w-8 h-8 rounded-full bg-white/10 font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-slate-300 mb-1">Số lượng:</span>
                      <div className="flex items-center justify-between rounded-full px-2 py-1 bg-black/35 border border-white/15">
                        <button
                          type="button"
                          aria-label="Giảm số lượng"
                          onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                          className="w-7 h-7 rounded-full bg-white/10 font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-bold text-sm">{orderQty}</span>
                        <button
                          type="button"
                          aria-label="Tăng số lượng"
                          onClick={() => setOrderQty((q) => Math.min(20, q + 1))}
                          className="w-7 h-7 rounded-full bg-white/10 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="block text-slate-300 mb-1">Khung hình:</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['9:16', '16:9', '4:3'] as const).map((asp) => (
                          <button
                            key={asp}
                            type="button"
                            onClick={() => setOrderAspect(asp)}
                            className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                              orderAspect === asp
                                ? 'bg-[#c83e4d]/40 border-[#e6be70] text-white'
                                : 'bg-black/30 border-white/10 text-slate-300'
                            }`}
                          >
                            {asp}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Đính kèm mã mẫu có sẵn */}
                {(orderService !== 'input_code' ||
                  orderStyle === 'Code trong trang') && (
                  <div className="space-y-1">
                    <span className="block text-slate-300 text-[11px]">
                      {orderService === 'input_code' &&
                      orderStyle === 'Code trong trang'
                        ? 'Chọn mã Code trong trang:'
                        : 'Đính kèm mã mẫu trên trang (tuỳ chọn):'}
                    </span>
                    <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      {samples.map((s) => {
                        const label = formatOrderSkillLabel(s);
                        const picked = orderCodes.includes(label);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onToggleCodeInOrder(s)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border cursor-pointer ${
                              picked
                                ? 'bg-[#e6be70] text-black border-[#fde68a]'
                                : 'bg-black/35 text-slate-300 border-white/10'
                            }`}
                          >
                            {s.code}
                            {s.price && s.price > 0 ? ` (${s.price}k)` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CÁC Ô THÔNG TIN KHÁCH & GHI CHÚ */}
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="order-client-name"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Tên / @username{' '}
                      <span className="text-rose-500 font-bold">*</span>{' '}
                      <span className="text-slate-400 text-[11px] font-normal">
                        (bắt buộc có @username)
                      </span>
                    </label>
                    <input
                      id="order-client-name"
                      type="text"
                      value={orderClientName}
                      onChange={(e) => setOrderClientName(e.target.value)}
                      placeholder="VD: Vân / @vandiep"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-client-contact"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Liên kết tài khoản TikTok{' '}
                      <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      id="order-client-contact"
                      type="url"
                      value={orderClientContact}
                      onChange={(e) => setOrderClientContact(e.target.value)}
                      placeholder="Ví dụ: https://www.tiktok.com/@username"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-payer-transfer"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Thông tin chuyển khoản{' '}
                      <span className="text-rose-500 font-bold">*</span>{' '}
                      <span className="text-slate-400 text-[11px] font-normal">
                        (Ngân hàng / MoMo &amp; Tên chủ TK)
                      </span>
                    </label>
                    <input
                      id="order-payer-transfer"
                      type="text"
                      value={orderPayerTransferInfo}
                      onChange={(e) => setOrderPayerTransferInfo(e.target.value)}
                      placeholder="VD: MB Bank - NGUYEN VAN A (không dùng ZaloPay)"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-music-idea"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Dán link nhạc{' '}
                      <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      id="order-music-idea"
                      type="text"
                      value={orderMusicIdea}
                      onChange={(e) => setOrderMusicIdea(e.target.value)}
                      placeholder="Ví dụ: https://... (TikTok / Drive / SoundCloud...)"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-extra-note"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Ghi chú thêm
                    </label>
                    <textarea
                      id="order-extra-note"
                      rows={2}
                      value={orderExtraNote}
                      onChange={(e) => setOrderExtraNote(e.target.value)}
                      placeholder="Ví dụ: Yêu cầu hoặc lưu ý cho chủ các, nếu không viết lưu ý thì chủ các sẽ không sửa"
                      className={`w-full rounded-2xl px-3.5 py-2 text-white outline-none border resize-none ${theme.subCardBg}`}
                    />
                  </div>
                </div>

                {orderError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-2xl bg-rose-950/80 border border-rose-400/50 text-rose-200 text-[11px]"
                  >
                    {orderError}
                  </div>
                )}

                {/* KHỐI DƯỚI CÙNG */}
                <div className="rounded-3xl p-3.5 bg-[#170c16]/95 border border-[#e6be70]/25 space-y-3">
                  {doesOrderServiceHavePrivacy(orderService) && (
                    <label
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border cursor-pointer select-none transition ${
                        orderNeedPrivacy
                          ? 'bg-amber-950/35 border-[#e6be70]/70'
                          : 'bg-black/35 border-amber-400/35'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={orderNeedPrivacy}
                          onChange={(e) => setOrderNeedPrivacy(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#e6be70]"
                        />
                        <span className="text-xs text-slate-200 leading-snug">
                          Tài khoản &lt; 500~800 fl{' '}
                          <strong className="text-[#f3cf8a]">
                            (+Phí Privacy chống leak +10k)
                          </strong>{' '}
                          <span className="text-rose-400 font-bold">*</span>
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          orderNeedPrivacy
                            ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                        }`}
                      >
                        {orderNeedPrivacy ? '✓ +10k' : 'Bắt buộc'}
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    aria-pressed={orderAgreedRules}
                    onClick={() => setOrderAgreedRules((v) => !v)}
                    className={`w-full text-left rounded-2xl p-3 border border-dashed flex items-center justify-between gap-3 cursor-pointer transition ${
                      orderAgreedRules
                        ? 'bg-[#2a1019] border-red-400/80'
                        : 'bg-[#0e070e] border-slate-500/50'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-xs text-white leading-snug">
                        👆 Chạm vào đây để Đóng Ấn Chu Sa
                      </p>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Chuyển khoản đủ 100% • Không cọc • Không dùng Zalopay
                      </p>
                    </div>

                    <div
                      className={`w-12 h-12 rounded-full border-2 flex items-center justify-center shrink-0 font-serif font-bold text-xs transition ${
                        orderAgreedRules
                          ? 'border-red-500 bg-red-600/30 text-red-200 shadow-[0_0_15px_rgba(239,68,68,0.55)] scale-105'
                          : 'border-slate-600 text-slate-400'
                      }`}
                    >
                      ẤN
                    </div>
                  </button>
                </div>

                <div className="rounded-3xl p-3.5 bg-[#170c16]/95 border border-[#e6be70]/30 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 leading-snug">
                      TẠM TÍNH • 1~2 NGÀY
                      <br />
                      (NHẠC KHÓ TỐI ĐA 4 NGÀY)
                    </p>
                    <p className="text-2xl font-extrabold text-[#f3cf8a]">
                      ~{currentEstimate.priceDisplay}
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-3.5 rounded-full bg-[#c9414f] hover:bg-[#d84c5a] text-white font-bold text-sm border border-[#f5b5bc]/40 shadow-[0_0_20px_rgba(201,65,79,0.55)] transition cursor-pointer shrink-0 leading-tight text-center"
                  >
                    🏮 Luyện
                    <br />
                    Ngọc Giản
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 4: 🦋 NƠI MUA SKILL */}
      {activeModal === 'skillShop' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nơi Mua Skill"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className={`rounded-3xl p-4 w-full max-w-md max-h-[92vh] overflow-y-auto border shadow-2xl space-y-3.5 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                  🦋 Nơi Mua Skill
                </h2>
                <p className="text-[11px] text-slate-300">
                  Tuỳ chọn nhiều loại skill • Thanh toán QR tự mở khoá code
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {savedReceiptsCount > 0 && onOpenSavedReceipts && (
                  <button
                    type="button"
                    onClick={onOpenSavedReceipts}
                    className="px-2.5 py-1.5 rounded-full bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold cursor-pointer hover:bg-emerald-600/35"
                  >
                    🎁 Code đã mua ({savedReceiptsCount})
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Đóng Nơi Mua Skill"
                  onClick={() => setActiveModal(null)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {mintedTicket ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-2xl p-4 bg-[#170c16] border-2 border-[#e6be70] space-y-2">
                  <p className="font-mono font-bold text-[#fde68a] text-sm">
                    ĐƠN SKILL {mintedTicket.ticketId}
                  </p>
                  <p className="text-white">
                    <strong>Tên / @username:</strong> {mintedTicket.client}
                  </p>
                  <p className="text-white break-all">
                    <strong>Liên kết TikTok:</strong> {mintedTicket.contact}
                  </p>
                  {mintedTicket.payerTransferInfo && (
                    <p className="text-emerald-200">
                      <strong>Thông tin CK:</strong> {mintedTicket.payerTransferInfo}
                    </p>
                  )}
                  <div className="space-y-1">
                    <p className="text-[#fde68a] font-semibold">
                      Các skill đã chọn ({mintedTicket.qty} mẫu):
                    </p>
                    <ul className="space-y-1">
                      {mintedTicket.codes.map((codeLabel, idx) => (
                        <li
                          key={`${codeLabel}_${idx}`}
                          className="px-2.5 py-1 rounded-xl bg-black/40 border border-[#e6be70]/25 text-[11px] text-[#fff7e8]"
                        >
                          🦋 {codeLabel}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {mintedTicket.needPrivacy && (
                    <p className="text-amber-200 text-[11px] font-semibold">
                      🔒 Đã cộng +10.000đ Phí Privacy chống leak (bắt buộc)
                    </p>
                  )}
                  <p className="text-base font-bold text-[#fde68a]">
                    {mintedTicket.amountVnd && mintedTicket.amountVnd >= 1000
                      ? `Tổng thanh toán: ${formatVnd(mintedTicket.amountVnd)}`
                      : `Tạm tính: ~${mintedTicket.priceDisplay}`}
                  </p>
                </div>

                {onStartAutoPaymentCheckout && isBankPaymentConfigured(settings) ? (
                  mintedTicket.amountVnd && mintedTicket.amountVnd >= 1000 ? (
                    <button
                      type="button"
                      disabled={startingPayment}
                      onClick={onStartAutoPaymentCheckout}
                      className="w-full py-3 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold border border-emerald-300/50 shadow-[0_6px_22px_rgba(16,185,129,0.4)] cursor-pointer transition"
                    >
                      {startingPayment
                        ? '⏳ Đang tạo mã QR ngân hàng...'
                        : `💳 Tạo Mã QR Thanh Toán (${formatVnd(
                            mintedTicket.amountVnd
                          )}) — Tự Nhận Code`}
                    </button>
                  ) : (
                    <p className="text-[11px] text-amber-200/90 bg-amber-950/35 border border-amber-400/30 rounded-2xl p-2.5 text-center leading-relaxed">
                      💡{' '}
                      {skillShopMissingPriceCodes.length > 0
                        ? `Mẫu ${skillShopMissingPriceCodes.join(', ')} chưa có giá cố định nên chưa thể tạo mã QR tự động.`
                        : 'Đơn này chưa có giá cố định cho tất cả mẫu.'}{' '}
                      Hãy bấm gửi đơn trực tiếp bên dưới để Chủ Các báo giá nhé!
                    </p>
                  )
                ) : (
                  <p className="text-[11px] text-amber-200/90 bg-amber-950/35 border border-amber-400/30 rounded-2xl p-2.5 text-center leading-relaxed">
                    💡 Chủ Các chưa điền số tài khoản VietQR. Hãy bấm gửi đơn trực tiếp
                    bên dưới để nhận mã thanh toán!
                  </p>
                )}

                <button
                  type="button"
                  disabled={sendingTalisman || talismanSent}
                  onClick={onSendFlyingTalisman}
                  className={`w-full py-3 rounded-full font-bold cursor-pointer ${
                    talismanSent ? 'bg-emerald-700 text-white' : theme.primaryBtn
                  }`}
                >
                  {talismanSent
                    ? '✓ Đã Gửi Đơn Cho Chủ Các'
                    : '🚀 Gửi Đơn Mua Skill Tới Chủ Các'}
                </button>

                <button
                  type="button"
                  onClick={onDownloadTicketPng}
                  className="w-full py-2.5 rounded-full bg-white/10 border border-[#e6be70]/40 text-[#fde68a] font-semibold cursor-pointer"
                >
                  🖼️ Tải Thiệp Đơn Skill (.PNG)
                </button>

                <button
                  type="button"
                  onClick={() => setMintedTicket(null)}
                  className="w-full py-1.5 text-slate-400 underline cursor-pointer"
                >
                  ← Chỉnh sửa lại danh sách skill
                </button>
              </div>
            ) : (
              <form
                onSubmit={onMintSkillShopOrder}
                noValidate
                className="space-y-3 text-xs"
              >
                {/* Thông báo ưu đãi Sự Kiện (chỉ hiện khi sự kiện giảm giá đang trong thời hạn) */}
                {activeEvent &&
                  skillShopPricing.eventDiscountActiveNow &&
                  (() => {
                    const ruleList = describeEventDiscountRulesListVi(activeEvent);
                    const appliedParts: string[] = [];
                    if (skillShopPricing.discountedByBucket.skill > 0) {
                      appliedParts.push(
                        `${skillShopPricing.discountedByBucket.skill} code Skill/Màu`
                      );
                    }
                    if (skillShopPricing.discountedByBucket.intro > 0) {
                      appliedParts.push(
                        `${skillShopPricing.discountedByBucket.intro} mẫu Intro`
                      );
                    }
                    if (skillShopPricing.discountedByBucket.pj > 0) {
                      appliedParts.push(
                        `${skillShopPricing.discountedByBucket.pj} mẫu Pj`
                      );
                    }
                    return (
                      <div
                        className={`rounded-2xl p-2.5 border text-[11px] leading-snug space-y-1 ${
                          skillShopPricing.discountApplied
                            ? 'bg-emerald-950/55 border-emerald-400/50 text-emerald-100'
                            : 'bg-amber-950/45 border-[#e6be70]/45 text-amber-100'
                        }`}
                      >
                        {skillShopPricing.discountApplied ? (
                          <div className="space-y-1">
                            <p className="font-semibold">
                              Đã áp dụng <strong>{activeEvent.title}</strong>: Giảm giá{' '}
                              <strong>{appliedParts.join(' + ')}</strong> (Tiết kiệm{' '}
                              <strong className="text-emerald-300 tabular-nums">
                                {formatVnd(skillShopPricing.savedVnd)}
                              </strong>
                              )!
                            </p>
                            {ruleList.length > 1 && (
                              <ul className="space-y-0.5 text-[10px] text-emerald-200/85 pt-0.5 border-t border-emerald-400/20">
                                {ruleList.map((r) => (
                                  <li key={r.bucket}>
                                    <strong className="text-[#fde68a]">
                                      {r.categoryLabel}
                                    </strong>{' '}
                                    · {r.ruleText}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : (
                          <>
                            <p className="font-bold text-[#fff7e8]">
                              {activeEvent.title}
                            </p>
                            <ul className="space-y-0.5">
                              {ruleList.map((r) => (
                                <li key={r.bucket}>
                                  <strong className="text-[#fde68a]">
                                    {r.categoryLabel}
                                  </strong>{' '}
                                  · {r.ruleText}
                                </li>
                              ))}
                            </ul>
                            {skillShopPricing.remainingQtyForDiscount > 0 && (
                              <p className="text-[10px] text-[#fde68a] font-semibold">
                                Chọn thêm {skillShopPricing.remainingQtyForDiscount} mẫu
                                để kích hoạt giá ưu đãi!
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()}

                {/* Lọc loại skill */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {SKILL_SHOP_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSkillShopFilter(cat)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                        skillShopFilter === cat
                          ? theme.pillActive
                          : 'bg-black/30 border-white/10 text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Danh sách chọn skill (tối đa 6 mỗi lượt, mỗi cái chỉ bật/tắt 1/1) */}
                <div className="grid grid-cols-3 gap-2 max-h-64 sm:max-h-72 overflow-y-auto pr-0.5">
                  {skillShopPage.visibleItems.map((s) => {
                    const picked = selectedSkillIds.includes(s.id);
                    const origK = s.price && s.price > 0 ? Math.floor(s.price) : 0;
                    const effK = picked
                      ? calculateSampleEffectivePriceK(
                          origK,
                          skillShopPricing.qtyContext,
                          activeEvent,
                          eventNowMs,
                          s.category
                        )
                      : origK;
                    const itemDiscounted = picked && effK > 0 && effK < origK;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={picked}
                        aria-label={`${picked ? 'Bỏ chọn' : 'Chọn'} ${s.code} ${s.title}`}
                        onClick={() => onToggleUniqueSkill(s)}
                        className={`rounded-2xl border overflow-hidden cursor-pointer transition text-left ${
                          picked
                            ? 'border-emerald-400 ring-2 ring-emerald-400/40'
                            : 'border-white/10 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <div className="relative w-full aspect-[9/16] bg-black">
                          <CultivationSampleViewport sample={s} scope="modal" />
                          <span
                            className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                              picked
                                ? 'bg-emerald-600 text-white'
                                : 'bg-black/75 text-slate-200'
                            }`}
                          >
                            {picked ? '✓ 1/1' : '+ Chọn'}
                          </span>
                          {s.hasAutoDelivery && (
                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-emerald-700/90 text-white text-[8px] font-bold">
                              ⚡ Tự giao
                            </span>
                          )}
                        </div>
                        <div className="p-1.5 bg-black/50 text-center space-y-0.5">
                          <p className="text-[10px] font-bold text-[#fde68a] leading-tight tabular-nums flex flex-wrap items-center justify-center gap-x-1">
                            <span className="whitespace-nowrap">
                              {s.code} · {s.category}
                            </span>
                            <span className="whitespace-nowrap">
                              {itemDiscounted ? (
                                <>
                                  <span className="line-through text-slate-400 mr-0.5">
                                    {origK}k
                                  </span>
                                  <span className="text-emerald-300">{effK}k</span>
                                </>
                              ) : origK > 0 ? (
                                `· ${origK}k`
                              ) : (
                                '· Chưa có giá'
                              )}
                            </span>
                          </p>
                          <p className="text-[9px] text-slate-300 truncate">
                            {s.title}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {skillShopPage.hasMore && (
                  <button
                    type="button"
                    onClick={() =>
                      setSkillShopVisibleCount(skillShopPage.nextVisibleCount)
                    }
                    className="w-full py-2 rounded-full bg-white/10 hover:bg-white/15 border border-[#e6be70]/35 text-[11px] font-semibold text-[#fde68a] cursor-pointer"
                  >
                    Xem thêm skill (còn {skillShopPage.remainingCount} mẫu)
                  </button>
                )}

                <div className="rounded-2xl p-2.5 bg-black/35 border border-white/10 flex items-center justify-between gap-2">
                  <span className="text-slate-300">
                    Số loại skill đã chọn:{' '}
                    <strong className="text-[#fde68a]">
                      {selectedSkillObjects.length}
                    </strong>{' '}
                    (mỗi mẫu x1{skillNeedPrivacy ? ' • gồm +10k Privacy' : ''})
                  </span>
                  <div className="text-right shrink-0">
                    {skillShopPricing.discountApplied &&
                      skillShopPricing.originalTotalVnd >
                        skillShopPricing.exactTotalVnd && (
                        <span className="block text-[10px] line-through text-slate-400">
                          {formatVnd(skillShopPricing.originalTotalVnd)}
                        </span>
                      )}
                    <span className="font-bold text-[#fde68a]">
                      {skillShopExactVnd >= 1000
                        ? formatVnd(skillShopExactVnd)
                        : skillShopEstimateText}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="skill-client-name"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Tên / @username{' '}
                      <span className="text-rose-500 font-bold">*</span>{' '}
                      <span className="text-slate-400 text-[11px] font-normal">
                        (bắt buộc có @username)
                      </span>
                    </label>
                    <input
                      id="skill-client-name"
                      type="text"
                      value={skillClientName}
                      onChange={(e) => setSkillClientName(e.target.value)}
                      placeholder="VD: Vân / @vandiep"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="skill-client-contact"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Liên kết tài khoản TikTok{' '}
                      <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      id="skill-client-contact"
                      type="url"
                      value={skillClientContact}
                      onChange={(e) => setSkillClientContact(e.target.value)}
                      placeholder="Ví dụ: https://www.tiktok.com/@username"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="skill-payer-transfer"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Thông tin chuyển khoản{' '}
                      <span className="text-rose-500 font-bold">*</span>{' '}
                      <span className="text-slate-400 text-[11px] font-normal">
                        (Ngân hàng / MoMo &amp; Tên chủ TK)
                      </span>
                    </label>
                    <input
                      id="skill-payer-transfer"
                      type="text"
                      value={skillPayerTransferInfo}
                      onChange={(e) => setSkillPayerTransferInfo(e.target.value)}
                      placeholder="VD: MB Bank - NGUYEN VAN A (không dùng ZaloPay)"
                      className={`w-full rounded-full px-3.5 py-2.5 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="skill-client-note"
                      className="block text-slate-200 font-medium mb-1"
                    >
                      Ghi chú thêm
                    </label>
                    <input
                      id="skill-client-note"
                      type="text"
                      value={skillClientNote}
                      onChange={(e) => setSkillClientNote(e.target.value)}
                      placeholder="Ghi chú thêm"
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>
                </div>

                <label
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-2xl border cursor-pointer select-none transition ${
                    skillNeedPrivacy
                      ? 'bg-amber-950/35 border-[#e6be70]/70'
                      : 'bg-black/35 border-amber-400/35'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={skillNeedPrivacy}
                      onChange={(e) => setSkillNeedPrivacy(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#e6be70]"
                    />
                    <span className="text-[11px] text-slate-200 leading-snug">
                      Tài khoản &lt; 500~800 fl{' '}
                      <strong className="text-[#fde68a]">
                        (+Phí Privacy chống leak +10k)
                      </strong>{' '}
                      <span className="text-rose-400 font-bold">*</span>
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      skillNeedPrivacy
                        ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                        : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                    }`}
                  >
                    {skillNeedPrivacy ? '✓ +10k' : 'Bắt buộc'}
                  </span>
                </label>

                <button
                  type="button"
                  aria-pressed={skillAgreedRules}
                  onClick={() => setSkillAgreedRules((v) => !v)}
                  className={`w-full text-left rounded-2xl p-2.5 border border-dashed flex items-center justify-between gap-2 cursor-pointer ${
                    skillAgreedRules
                      ? 'bg-[#2a1019] border-red-400'
                      : 'bg-black/35 border-slate-500/50'
                  }`}
                >
                  <span className="text-[11px] text-slate-200">
                    👆 Đóng Ấn Chu Sa: Chuyển khoản đủ 100% • Không cọc • Không
                    dùng Zalopay
                  </span>
                  <span
                    className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-[10px] shrink-0 ${
                      skillAgreedRules
                        ? 'border-red-400 bg-red-600/30 text-red-200'
                        : 'border-slate-600 text-slate-400'
                    }`}
                  >
                    ẤN
                  </span>
                </button>

                {selectedSkillObjects.length > 0 &&
                  skillShopMissingPriceCodes.length > 0 && (
                    <p className="text-[11px] text-amber-200/95 bg-amber-950/40 border border-amber-400/35 rounded-2xl p-2.5 leading-relaxed">
                      💡 Mẫu{' '}
                      <strong>{skillShopMissingPriceCodes.join(', ')}</strong>{' '}
                      chưa được Chủ Các nhập giá nên chưa thể tạo mã QR tự động
                      (bấm chốt sẽ gửi đơn để Chủ Các báo giá).
                    </p>
                  )}

                {skillError && (
                  <p role="alert" className="text-rose-300 text-[11px]">
                    {skillError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={startingPayment}
                  className={`w-full py-3 rounded-full font-bold cursor-pointer transition ${
                    isBankPaymentConfigured(settings) && skillShopExactVnd >= 1000
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white border border-emerald-300/50 shadow-[0_6px_22px_rgba(16,185,129,0.4)]'
                      : theme.primaryBtn
                  }`}
                >
                  {startingPayment
                    ? '⏳ Đang tạo mã QR ngân hàng...'
                    : isBankPaymentConfigured(settings) &&
                      skillShopExactVnd >= 1000
                    ? `💳 Thanh Toán QR (${formatVnd(
                        skillShopExactVnd
                      )}) — Tự Nhận Code`
                    : selectedSkillObjects.length > 0
                    ? `🦋 Chốt Thĩnh ${selectedSkillObjects.length} Skill (${
                        skillShopExactVnd >= 1000
                          ? formatVnd(skillShopExactVnd)
                          : skillShopEstimateText
                      })`
                    : '🦋 Chốt Thĩnh Skill'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 5: 🎲 KẾT QUẢ GIEO QUẺ NHẬN CODE */}
      {activeModal === 'fortuneSlip' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quẻ Lưu Quang"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            className={`rounded-3xl p-5 w-full max-w-sm max-h-[88vh] overflow-y-auto border text-center space-y-3.5 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                🎲 Quẻ Lưu Quang
              </h3>
              <button
                type="button"
                aria-label="Đóng Quẻ Lưu Quang"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {fortuneShaking ? (
              <FortuneShakerScene isJade={theme.emblem === '🪷'} />
            ) : (
              <>
                {fortuneLimitReached && (
                  <div className="rounded-2xl p-3 bg-rose-950/60 border border-rose-400/45 text-xs text-rose-100 space-y-1">
                    <p className="font-bold text-[#fde68a]">
                      🌙 Đã hết {DAILY_FORTUNE_LIMIT}/{DAILY_FORTUNE_LIMIT} lượt gieo quẻ hôm nay
                    </p>
                    <p className="text-[11px] text-slate-200 leading-relaxed">
                      Mỗi người có tối đa {DAILY_FORTUNE_LIMIT} lượt gieo quẻ mỗi ngày. Lượt mới sẽ tự động mở lại vào 00:00 ngày mai nhé!
                    </p>
                  </div>
                )}

                {fortuneSample ? (
                  <motion.div
                    data-testid="fortune-won-card"
                    initial={{ opacity: 0, scale: 0.9, y: 14 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                    className="space-y-3 text-xs"
                  >
                    {fortuneLimitReached ? (
                      <p className="text-[11px] text-slate-300">
                        Code gần nhất bạn rút trúng hôm nay:
                      </p>
                    ) : (
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-[#e6be70]/70 text-[10px] font-bold tracking-widest text-[#fde68a]">
                          <span>✨</span>
                          <span>ĐẠI CÁT • TRÚNG CODE</span>
                          <span>✨</span>
                        </div>
                        <p className="text-[11px] text-[#fde68a] font-semibold">
                          {remainingFortuneDraws > 0
                            ? `✨ Còn ${remainingFortuneDraws}/${DAILY_FORTUNE_LIMIT} lượt gieo quẻ hôm nay`
                            : `🌙 Đây là lượt gieo cuối cùng hôm nay (0/${DAILY_FORTUNE_LIMIT})`}
                        </p>
                      </div>
                    )}
                    <div className="w-36 mx-auto aspect-[9/16] rounded-2xl overflow-hidden border border-[#e6be70]/50">
                      <CultivationSampleViewport sample={fortuneSample} enableAudio />
                    </div>
                    <p className="font-bold text-sm text-[#fde68a]">
                      {fortuneSample.code} • {fortuneSample.title}
                    </p>

                    {(() => {
                      const externalQrs: QrAsset[] = Array.isArray(
                        fortuneSample.qrUrls
                      )
                        ? fortuneSample.qrUrls.map((url, idx) => ({
                            url,
                            name: `${(fortuneSample.code || 'QR').replace('#', '')}_QR_${idx + 1}.png`,
                          }))
                        : [];
                      const localQrs = Array.isArray(qrUrlsMap[fortuneSample.id])
                        ? qrUrlsMap[fortuneSample.id]
                        : [];
                      const combinedQrs =
                        externalQrs.length > 0 ? externalQrs : localQrs;
                      return combinedQrs.map((qr, i) => (
                        <div
                          key={`${qr.url}_${i}`}
                          className="rounded-2xl p-3 bg-black/40 border border-white/10 space-y-2"
                        >
                          <img
                            src={qr.url}
                            alt={qr.name}
                            className="w-40 h-40 object-contain mx-auto rounded-xl bg-white p-1.5"
                          />
                          <a
                            href={qr.url}
                            target="_blank"
                            rel="noreferrer"
                            download={qr.name}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/10 text-[#fde68a] font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Tải Ảnh QR Gốc #{i + 1}</span>
                          </a>
                        </div>
                      ));
                    })()}

                    {fortuneSample.codeType === 'long_drv' &&
                      fortuneSample.drvUrl && (
                        <a
                          href={fortuneSample.drvUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`w-full py-2.5 rounded-full font-bold inline-flex items-center justify-center gap-1.5 ${theme.primaryBtn}`}
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Mở Link DRV Nhận Code</span>
                        </a>
                      )}
                  </motion.div>
                ) : fortuneMissBlessing ? (
                  <FortuneMissedSlipCard
                    blessing={fortuneMissBlessing}
                    remainingFortuneDraws={remainingFortuneDraws}
                    primaryBtnClass={theme.primaryBtn}
                    onRetry={onRetryFortuneDraw}
                  />
                ) : (
                  !fortuneLimitReached && (
                    <p className="text-xs text-slate-300 py-4">
                      Hiện Chủ Các chưa mở mẫu Code công khai nào trong ống xăm. Bạn
                      hãy ghé lại sau hoặc đặt Thĩnh Mẫu nhé!
                    </p>
                  )
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL 6: 🔑 NHẬP MẬT LỆNH VIP */}
      {activeModal === 'vipPrompt' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mật Lệnh Khai Mở VIP"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={onUnlockVipSubmit}
            className={`rounded-3xl p-5 w-full max-w-xs border text-center space-y-3.5 ${theme.cardBg}`}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/20 border border-[#e6be70] flex items-center justify-center text-[#fde68a]">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
              Mật Lệnh Khai Mở VIP
            </h3>
            <p className="text-xs text-slate-300">
              Nhập mật lệnh do Chủ Các cấp để xem các mẫu khoá phong ấn (🔒):
            </p>
            <input
              type="text"
              aria-label="Mật lệnh VIP"
              value={vipInputPin}
              onChange={(e) => setVipInputPin(e.target.value)}
              placeholder="Nhập mật lệnh VIP..."
              className={`w-full rounded-full px-4 py-2.5 text-xs text-center uppercase tracking-widest text-white outline-none border ${theme.subCardBg}`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex-1 py-2 rounded-full bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                className={`flex-1 py-2 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
              >
                Mở Khoá
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
