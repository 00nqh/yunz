import React, { useMemo, useState } from 'react';
import { Calendar, Gift, Tag, Upload } from 'lucide-react';
import type {
  PavilionEvent,
  PavilionEventDiscountScope,
  PavilionEventMode,
  SampleItem,
  SampleVaultSecret,
  ThemeConfig,
} from '../types';
import {
  describeEventDiscountRulesListVi,
  eventHasBulkDiscount,
  eventHasShareCode,
  formatCountdownVi,
  formatEventWindowSummaryVi,
  getEventLifecycleStatus,
  parseDatetimeLocalToMs,
  toDatetimeLocalInputValue,
} from '../utils/pavilionEvent';
import { AdminVideoPreview } from './AdminVideoPreview';

export interface AdminEventDraftState {
  enabled: boolean;
  title: string;
  description: string;
  startLocalInput: string;
  endLocalInput: string;
  mode: PavilionEventMode;
  hideWhenEnded: boolean;
  skillDiscountEnabled: boolean;
  discountMinQty: string;
  discountFromPriceK: string;
  discountToPriceK: string;
  discountScope: PavilionEventDiscountScope;
  introDiscountEnabled: boolean;
  introDiscountMinQty: string;
  introDiscountFromPriceK: string;
  introDiscountToPriceK: string;
  introDiscountScope: PavilionEventDiscountScope;
  pjDiscountEnabled: boolean;
  pjDiscountMinQty: string;
  pjDiscountFromPriceK: string;
  pjDiscountToPriceK: string;
  pjDiscountScope: PavilionEventDiscountScope;
  shareLabel: string;
  sharePreviewVideoUrl: string;
  shareQrUrlsText: string;
  shareDrvUrl: string;
  shareNote: string;
}

export interface AdminEventTabPanelProps {
  theme: ThemeConfig;
  activeEvent: PavilionEvent;
  nowMs: number;
  draft: AdminEventDraftState;
  setDraft: React.Dispatch<React.SetStateAction<AdminEventDraftState>>;
  pendingEventQrCount: number;
  onPickEventQrFiles: (files: File[]) => void;
  samples: SampleItem[];
  vaultBySampleId: Record<string, SampleVaultSecret>;
  cloudinaryConfigured: boolean;
  savingEvent: boolean;
  togglingEvent: boolean;
  eventFormError: string;
  onQuickToggleEventEnabled: (nextEnabled: boolean) => void;
  onSaveEvent: (e: React.FormEvent) => void;
}

interface DiscountTierEditorProps {
  idPrefix: string;
  heading: string;
  subtitle: string;
  qtyLabel: string;
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  minQty: string;
  onChangeMinQty: (val: string) => void;
  toPriceK: string;
  onChangeToPriceK: (val: string) => void;
  placeholderMinQty: string;
  placeholderToK: string;
}

function DiscountTierEditor({
  idPrefix,
  heading,
  subtitle,
  qtyLabel,
  enabled,
  onToggleEnabled,
  minQty,
  onChangeMinQty,
  toPriceK,
  onChangeToPriceK,
  placeholderMinQty,
  placeholderToK,
}: DiscountTierEditorProps) {
  return (
    <div
      className={`rounded-2xl p-3 border space-y-2.5 transition ${
        enabled
          ? 'bg-black/45 border-amber-300/40'
          : 'bg-black/25 border-white/10 opacity-80'
      }`}
    >
      <label className="flex items-start justify-between gap-2.5 cursor-pointer select-none">
        <div className="min-w-0">
          <span className="font-bold text-[#fff7e8] text-xs block">
            {heading}
          </span>
          <span className="text-[10px] text-slate-400 leading-snug block">
            {subtitle}
          </span>
        </div>
        <input
          id={`${idPrefix}-enabled`}
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          className="w-4 h-4 accent-emerald-500 shrink-0 mt-0.5"
        />
      </label>

      {enabled && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor={`${idPrefix}-min-qty`}
              className="block text-[10px] text-slate-300 mb-1 truncate"
            >
              {qtyLabel}
            </label>
            <input
              id={`${idPrefix}-min-qty`}
              type="number"
              min={1}
              max={30}
              inputMode="numeric"
              value={minQty}
              onChange={(e) => onChangeMinQty(e.target.value)}
              placeholder={placeholderMinQty}
              className="w-full rounded-full px-3 py-1.5 bg-black/55 border border-amber-300/30 text-white outline-none text-center font-bold tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-to-k`}
              className="block text-[10px] text-emerald-200 mb-1 truncate"
            >
              Giảm còn (k):
            </label>
            <input
              id={`${idPrefix}-to-k`}
              type="number"
              min={1}
              max={100000}
              inputMode="numeric"
              value={toPriceK}
              onChange={(e) => onChangeToPriceK(e.target.value)}
              placeholder={placeholderToK}
              className="w-full rounded-full px-3 py-1.5 bg-black/55 border border-emerald-400/45 text-emerald-200 outline-none text-center font-bold tabular-nums"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminEventTabPanel({
  theme,
  activeEvent,
  nowMs,
  draft,
  setDraft,
  pendingEventQrCount,
  onPickEventQrFiles,
  samples,
  vaultBySampleId,
  cloudinaryConfigured,
  savingEvent,
  togglingEvent,
  eventFormError,
  onQuickToggleEventEnabled,
  onSaveEvent,
}: AdminEventTabPanelProps) {
  const [selectedQuickSampleId, setSelectedQuickSampleId] = useState('');
  const [previewExpanded, setPreviewExpanded] = useState(false);

  const liveStatus = getEventLifecycleStatus(activeEvent, nowMs);

  const parsedStartMs = useMemo(
    () => parseDatetimeLocalToMs(draft.startLocalInput, false),
    [draft.startLocalInput]
  );
  const parsedEndMs = useMemo(
    () => parseDatetimeLocalToMs(draft.endLocalInput, true),
    [draft.endLocalInput]
  );

  const draftPreviewStatus = useMemo(() => {
    if (!draft.enabled) return 'disabled' as const;
    if (!parsedStartMs || !parsedEndMs || parsedEndMs <= parsedStartMs) {
      return 'disabled' as const;
    }
    if (nowMs < parsedStartMs) return 'upcoming' as const;
    if (nowMs > parsedEndMs) return 'ended' as const;
    return 'active' as const;
  }, [draft.enabled, parsedStartMs, parsedEndMs, nowMs]);

  const previewRuleItems = useMemo(
    () =>
      describeEventDiscountRulesListVi({
        skillDiscountEnabled: draft.skillDiscountEnabled,
        discountMinQty: Math.max(1, Math.floor(Number(draft.discountMinQty) || 3)),
        discountToPriceK: Math.max(
          1,
          Math.floor(Number(draft.discountToPriceK) || 5)
        ),
        discountScope: 'flat_price',
        introDiscountEnabled: draft.introDiscountEnabled,
        introDiscountMinQty: Math.max(
          1,
          Math.floor(Number(draft.introDiscountMinQty) || 1)
        ),
        introDiscountToPriceK: Math.max(
          1,
          Math.floor(Number(draft.introDiscountToPriceK) || 15)
        ),
        introDiscountScope: 'flat_price',
        pjDiscountEnabled: draft.pjDiscountEnabled,
        pjDiscountMinQty: Math.max(
          1,
          Math.floor(Number(draft.pjDiscountMinQty) || 1)
        ),
        pjDiscountToPriceK: Math.max(
          1,
          Math.floor(Number(draft.pjDiscountToPriceK) || 35)
        ),
        pjDiscountScope: 'flat_price',
      }),
    [
      draft.skillDiscountEnabled,
      draft.discountMinQty,
      draft.discountToPriceK,
      draft.introDiscountEnabled,
      draft.introDiscountMinQty,
      draft.introDiscountToPriceK,
      draft.pjDiscountEnabled,
      draft.pjDiscountMinQty,
      draft.pjDiscountToPriceK,
    ]
  );

  const showDiscountConfig = eventHasBulkDiscount({ mode: draft.mode });
  const showShareConfig = eventHasShareCode({ mode: draft.mode });

  const nonDemoSamples = useMemo(
    () => samples.filter((s) => !s.isDemo),
    [samples]
  );

  const handleApplyQuickDuration = (durationHours: number) => {
    const start = Date.now();
    const end = start + durationHours * 3600 * 1000;
    setDraft((prev) => ({
      ...prev,
      enabled: true,
      startLocalInput: toDatetimeLocalInputValue(start),
      endLocalInput: toDatetimeLocalInputValue(end),
    }));
  };

  const handleQuickFillFromSample = (sampleId: string) => {
    setSelectedQuickSampleId(sampleId);
    if (!sampleId) return;
    const found = samples.find((s) => s.id === sampleId);
    if (!found) return;
    const secret = vaultBySampleId[found.id];
    const mergedQrUrls =
      secret && secret.qrUrls.length > 0
        ? secret.qrUrls
        : Array.isArray(found.qrUrls)
        ? found.qrUrls
        : [];
    const mergedDrv = (secret?.drvUrl || found.drvUrl || '').trim();
    const mergedNote = (secret?.deliveryNote || '').trim();

    setDraft((prev) => ({
      ...prev,
      shareLabel: `${found.code} • ${found.title}`,
      sharePreviewVideoUrl: found.videoUrl || prev.sharePreviewVideoUrl,
      shareQrUrlsText:
        mergedQrUrls.length > 0 ? mergedQrUrls.join('\n') : prev.shareQrUrlsText,
      shareDrvUrl: mergedDrv || prev.shareDrvUrl,
      shareNote: mergedNote || prev.shareNote,
    }));
  };

  return (
    <form onSubmit={onSaveEvent} className="space-y-3.5 text-xs">
      {/* TRẠNG THÁI BẬT / TẮT NHANH */}
      <div
        className={`rounded-2xl p-3 border flex items-center justify-between gap-3 ${
          activeEvent.enabled
            ? liveStatus === 'active'
              ? 'bg-emerald-950/55 border-emerald-400/45'
              : liveStatus === 'upcoming'
              ? 'bg-amber-950/50 border-amber-400/45'
              : 'bg-slate-900/75 border-slate-500/40'
            : 'bg-slate-900/75 border-white/15'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <p className="font-bold text-xs text-[#fff7e8]">
            {!activeEvent.enabled
              ? 'Mục Sự Kiện: Đang tắt (ẩn khỏi trang chủ)'
              : liveStatus === 'active'
              ? `Đang diễn ra · Kết thúc sau ${formatCountdownVi(
                  activeEvent.endAtMs,
                  nowMs
                )}`
              : liveStatus === 'upcoming'
              ? `Sắp diễn ra · Mở sau ${formatCountdownVi(
                  activeEvent.startAtMs,
                  nowMs
                )}`
              : 'Đã hết thời hạn chỉ định (tự ngắt ưu đãi & khoá code)'}
          </p>
          <p className="text-[11px] text-slate-300 leading-snug">
            {activeEvent.enabled
              ? formatEventWindowSummaryVi(
                  activeEvent.startAtMs,
                  activeEvent.endAtMs
                )
              : 'Bật lên và lưu cấu hình bên dưới để mở sự kiện theo đúng khung giờ chỉ định.'}
          </p>
        </div>

        <button
          type="button"
          disabled={togglingEvent || savingEvent}
          onClick={() => onQuickToggleEventEnabled(!activeEvent.enabled)}
          className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition disabled:opacity-50 ${
            activeEvent.enabled
              ? 'bg-rose-700 hover:bg-rose-600 text-white'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          {togglingEvent
            ? 'Đang lưu...'
            : activeEvent.enabled
            ? 'Tắt Sự Kiện'
            : 'Bật Sự Kiện'}
        </button>
      </div>

      {/* BẬT TRONG BẢN NHÁP KHI LƯU */}
      <label
        className={`flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 border cursor-pointer ${theme.subCardBg}`}
      >
        <div>
          <span className="font-bold text-[#fde68a] block">
            Hiển thị Mục Sự Kiện trên trang chủ
          </span>
          <span className="text-[10px] text-slate-400">
            Khi bật, sự kiện chỉ mở quyền lợi đúng trong khung giờ Bắt đầu → Kết
            thúc bên dưới
          </span>
        </div>
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
          }
          className="w-4 h-4 accent-emerald-500 shrink-0"
        />
      </label>

      {/* TÊN SỰ KIỆN & MÔ TẢ */}
      <div className="space-y-2.5">
        <div>
          <label
            htmlFor="admin-event-title"
            className="block text-[#fde68a] font-semibold mb-1"
          >
            Tên sự kiện (có thể thay đổi tuỳ ý):
          </label>
          <input
            id="admin-event-title"
            type="text"
            maxLength={140}
            value={draft.title}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, title: e.target.value }))
            }
            placeholder="VD: Sự Kiện Khai Các · Ưu Đãi Mua Chung & Share Code"
            className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
          />
        </div>

        <div>
          <label
            htmlFor="admin-event-desc"
            className="block text-slate-300 mb-1"
          >
            Lời giới thiệu / Thể lệ ngắn (tuỳ chọn):
          </label>
          <textarea
            id="admin-event-desc"
            rows={2}
            maxLength={600}
            value={draft.description}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="VD: Chào mừng đạo hữu ghé Vân Điệp Các! Ưu đãi và quà code chỉ mở trong thời hạn sự kiện."
            className={`w-full rounded-2xl px-3.5 py-2 text-white outline-none border resize-none ${theme.subCardBg}`}
          />
        </div>
      </div>

      {/* NGÀY GIỜ DIỄN RA (CHỈ TRONG THỜI HẠN CHỈ ĐỊNH) */}
      <div className={`rounded-2xl p-3 border space-y-2.5 ${theme.subCardBg}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[#fde68a] inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>Thời hạn diễn ra sự kiện</span>
          </span>
          {parsedStartMs > 0 && parsedEndMs > parsedStartMs && (
            <span className="text-[10px] text-emerald-300 font-semibold">
              {draftPreviewStatus === 'active'
                ? 'Đang trong khung giờ'
                : draftPreviewStatus === 'upcoming'
                ? 'Sắp tới giờ mở'
                : draftPreviewStatus === 'ended'
                ? 'Khung giờ đã qua'
                : 'Đang tắt'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Mở ngay · 2 giờ', hours: 2 },
            { label: 'Mở ngay · 24 giờ', hours: 24 },
            { label: 'Mở ngay · 3 ngày', hours: 72 },
            { label: 'Mở ngay · 7 ngày', hours: 168 },
          ].map((preset) => (
            <button
              key={preset.hours}
              type="button"
              onClick={() => handleApplyQuickDuration(preset.hours)}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-semibold text-[#fde68a] cursor-pointer whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="admin-event-start"
              className="block text-slate-300 text-[11px] mb-1"
            >
              Bắt đầu từ ngày / giờ:
            </label>
            <input
              id="admin-event-start"
              type="datetime-local"
              value={draft.startLocalInput}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  startLocalInput: e.target.value,
                }))
              }
              className="w-full rounded-full px-3 py-2 bg-black/45 border border-white/15 text-white outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-end"
              className="block text-slate-300 text-[11px] mb-1"
            >
              Kết thúc vào ngày / giờ:
            </label>
            <input
              id="admin-event-end"
              type="datetime-local"
              value={draft.endLocalInput}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  endLocalInput: e.target.value,
                }))
              }
              className="w-full rounded-full px-3 py-2 bg-black/45 border border-white/15 text-white outline-none"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-slate-300 pt-0.5 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.hideWhenEnded}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, hideWhenEnded: e.target.checked }))
            }
            className="w-3.5 h-3.5 accent-amber-400"
          />
          <span>
            Tự động ẩn thẻ sự kiện khỏi trang chủ ngay khi hết thời hạn (nếu bỏ
            tích sẽ hiện trạng thái &ldquo;Sự kiện đã kết thúc&rdquo;)
          </span>
        </label>
      </div>

      {/* CÁCH THỨC DIỄN RA */}
      <div className="space-y-1.5">
        <span className="block text-[#fde68a] font-semibold">
          Cách thức diễn ra sự kiện:
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'bulk_discount', label: 'Giảm giá code' },
              { id: 'share_code', label: 'Share Code' },
              { id: 'both', label: 'Cả hai' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, mode: opt.id }))}
              className={`py-2 px-2 rounded-2xl text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                draft.mode === opt.id
                  ? theme.primaryBtn
                  : 'bg-black/35 border-white/15 text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KHỐI 1: GIẢM GIÁ THEO TỪNG PHÂN LOẠI (SKILL / INTRO / PJ) */}
      {showDiscountConfig && (
        <div className="rounded-2xl p-3 bg-amber-950/35 border border-amber-400/35 space-y-2.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-amber-200 font-bold">
              <Tag className="w-4 h-4 shrink-0" />
              <span>Thiết Lập Giá Giảm Theo Từng Mục (Skill · Intro · Pj)</span>
            </div>
            <p className="text-[10px] text-slate-300 leading-snug">
              Không cố định giá gốc — mỗi mẫu dùng chính giá riêng đã đặt trong Kho,
              khi đủ số lượng sẽ tự động giảm còn mức giá bạn cài cho từng mục (mẫu
              nào giá gốc vốn đã thấp hơn hoặc bằng mức giảm sẽ giữ nguyên giá gốc).
            </p>
          </div>

          {/* MỤC 1: CODE SKILL / MÀU */}
          <DiscountTierEditor
            idPrefix="admin-event-skill"
            heading="1. Mục Code Skill / Màu"
            subtitle="Áp dụng cho các code Skill, Màu thường (tính trên tổng số code khách chọn trong đơn)"
            qtyLabel="Mua từ (số code):"
            enabled={draft.skillDiscountEnabled}
            onToggleEnabled={(next) =>
              setDraft((prev) => ({ ...prev, skillDiscountEnabled: next }))
            }
            minQty={draft.discountMinQty}
            onChangeMinQty={(val) =>
              setDraft((prev) => ({ ...prev, discountMinQty: val }))
            }
            toPriceK={draft.discountToPriceK}
            onChangeToPriceK={(val) =>
              setDraft((prev) => ({ ...prev, discountToPriceK: val }))
            }
            placeholderMinQty="3"
            placeholderToK="5"
          />

          {/* MỤC 2: RIÊNG MỤC INTRO */}
          <DiscountTierEditor
            idPrefix="admin-event-intro"
            heading="2. Riêng mục Intro"
            subtitle="Bật để cài giá giảm riêng cho các mẫu phân loại Intro (chỉ tính số mẫu Intro đã chọn)"
            qtyLabel="Mua từ (số Intro):"
            enabled={draft.introDiscountEnabled}
            onToggleEnabled={(next) =>
              setDraft((prev) => ({ ...prev, introDiscountEnabled: next }))
            }
            minQty={draft.introDiscountMinQty}
            onChangeMinQty={(val) =>
              setDraft((prev) => ({ ...prev, introDiscountMinQty: val }))
            }
            toPriceK={draft.introDiscountToPriceK}
            onChangeToPriceK={(val) =>
              setDraft((prev) => ({ ...prev, introDiscountToPriceK: val }))
            }
            placeholderMinQty="1"
            placeholderToK="15"
          />

          {/* MỤC 3: RIÊNG MỤC PJ (PROJECT) */}
          <DiscountTierEditor
            idPrefix="admin-event-pj"
            heading="3. Riêng mục Pj (Project)"
            subtitle="Bật để cài giá giảm riêng cho các mẫu Pj giá cao (chỉ tính số mẫu Pj đã chọn)"
            qtyLabel="Mua từ (số Pj):"
            enabled={draft.pjDiscountEnabled}
            onToggleEnabled={(next) =>
              setDraft((prev) => ({ ...prev, pjDiscountEnabled: next }))
            }
            minQty={draft.pjDiscountMinQty}
            onChangeMinQty={(val) =>
              setDraft((prev) => ({ ...prev, pjDiscountMinQty: val }))
            }
            toPriceK={draft.pjDiscountToPriceK}
            onChangeToPriceK={(val) =>
              setDraft((prev) => ({ ...prev, pjDiscountToPriceK: val }))
            }
            placeholderMinQty="1"
            placeholderToK="35"
          />

          <div className="rounded-xl p-2.5 bg-black/45 border border-emerald-400/30 text-[11px] space-y-1">
            <p className="text-slate-400">Xem trước thể lệ hiển thị cho khách:</p>
            {previewRuleItems.length > 0 ? (
              <ul className="space-y-1">
                {previewRuleItems.map((item) => (
                  <li
                    key={item.bucket}
                    className="text-emerald-300 font-semibold leading-snug"
                  >
                    <span className="text-[#fde68a] font-bold">
                      {item.categoryLabel}
                    </span>{' '}
                    · {item.ruleText}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-rose-300 font-semibold">
                Chưa bật mục giảm giá nào — vui lòng tích bật ít nhất 1 mục ở trên!
              </p>
            )}
            <p className="text-[10px] text-slate-400 pt-0.5">
              Khi hết hạn sự kiện, toàn bộ giá Skill, Intro &amp; Pj trong Nơi Mua
              Skill và VietQR tự động quay về giá gốc.
            </p>
          </div>
        </div>
      )}

      {/* KHỐI 2: SHARE CODE TRONG THỜI HẠN CHỈ ĐỊNH */}
      {showShareConfig && (
        <div className="rounded-2xl p-3 bg-emerald-950/35 border border-emerald-400/35 space-y-2.5">
          <div className="flex items-center gap-1.5 text-emerald-200 font-bold">
            <Gift className="w-4 h-4 shrink-0" />
            <span>Thiết Lập Share Code Giới Hạn Thời Gian</span>
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Ảnh QR và link code sự kiện được bảo vệ trên đám mây — khách chỉ mở
            xem được khi đồng hồ nằm đúng trong thời hạn sự kiện. Trước giờ mở và
            ngay sau khi hết hạn sẽ tự động khoá kín.
          </p>

          {nonDemoSamples.length > 0 && (
            <div>
              <label
                htmlFor="admin-event-quick-sample"
                className="block text-[11px] text-emerald-100 mb-1"
              >
                Lấy nhanh QR / Link / Video từ mẫu có sẵn trong Kho (tuỳ chọn):
              </label>
              <select
                id="admin-event-quick-sample"
                value={selectedQuickSampleId}
                onChange={(e) => handleQuickFillFromSample(e.target.value)}
                className="w-full rounded-full px-3 py-2 bg-black/45 border border-emerald-400/30 text-white outline-none"
              >
                <option value="" className="bg-slate-900">
                  -- Tự nhập mới hoặc chọn 1 mẫu trong Kho để điền nhanh --
                </option>
                {nonDemoSamples.map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900">
                    {s.code} · {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-event-share-label"
              className="block text-[11px] text-emerald-100 mb-1"
            >
              Tiêu đề hộp quà Share Code:
            </label>
            <input
              id="admin-event-share-label"
              type="text"
              maxLength={140}
              value={draft.shareLabel}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, shareLabel: e.target.value }))
              }
              placeholder="VD: Quà Code Sự Kiện Đặc Biệt"
              className="w-full rounded-full px-3.5 py-2 bg-black/45 border border-emerald-400/30 text-white outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-share-video"
              className="block text-[11px] text-emerald-100 mb-1"
            >
              Link video xem trước mẫu code (.mp4, tuỳ chọn):
            </label>
            <input
              id="admin-event-share-video"
              type="url"
              value={draft.sharePreviewVideoUrl}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  sharePreviewVideoUrl: e.target.value,
                }))
              }
              placeholder="https://res.cloudinary.com/.../video.mp4"
              className="w-full rounded-full px-3.5 py-2 bg-black/45 border border-emerald-400/30 text-white outline-none"
            />
          </div>

          {draft.sharePreviewVideoUrl.trim() && (
            <div className="rounded-2xl p-2.5 bg-black/45 border border-white/10 flex items-center gap-3">
              <AdminVideoPreview
                externalVideoUrl={draft.sharePreviewVideoUrl.trim()}
                aspect="9:16"
                label={draft.shareLabel || 'Video sự kiện'}
                expanded={previewExpanded}
                onToggleExpand={() => setPreviewExpanded((p) => !p)}
                className={
                  previewExpanded
                    ? 'w-44 rounded-2xl shadow-lg mx-auto'
                    : 'w-20 shrink-0 rounded-xl'
                }
              />
              {!previewExpanded && (
                <div className="text-[11px] space-y-1 min-w-0 flex-1">
                  <p className="text-emerald-300 font-semibold">
                    Video minh hoạ hộp quà Share Code
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded(true)}
                    className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] text-[#fde68a] cursor-pointer"
                  >
                    Phóng to xem rõ
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block rounded-2xl border border-dashed border-emerald-300/45 bg-black/35 p-3 text-center cursor-pointer hover:bg-black/50 transition">
              <Upload className="w-4 h-4 mx-auto text-emerald-300 mb-1" />
              <span className="font-semibold text-emerald-100 block text-[11px]">
                {cloudinaryConfigured
                  ? 'Chọn ảnh QR Share Code từ Album (tự đẩy lên Cloudinary)'
                  : 'Cần cài Cloudinary (tab Tuỳ Chỉnh) để tải ảnh từ máy, hoặc dán link ảnh bên dưới'}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={!cloudinaryConfigured}
                onChange={(e) =>
                  onPickEventQrFiles(Array.from(e.target.files || []))
                }
                className="hidden"
              />
            </label>
            {pendingEventQrCount > 0 && (
              <p className="text-[10px] text-emerald-300 mt-1">
                Đã chọn {pendingEventQrCount} ảnh QR mới chờ tải lên khi bấm Lưu Sự
                Kiện.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="admin-event-qr-urls"
              className="block text-[11px] text-emerald-100 mb-1"
            >
              Link ảnh QR Share Code (mỗi dòng 1 link https://):
            </label>
            <textarea
              id="admin-event-qr-urls"
              rows={2}
              value={draft.shareQrUrlsText}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  shareQrUrlsText: e.target.value,
                }))
              }
              placeholder="https://.../event-qr.png"
              className="w-full rounded-2xl px-3 py-2 bg-black/45 border border-emerald-400/25 text-white outline-none resize-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-drv-url"
              className="block text-[11px] text-emerald-100 mb-1"
            >
              Link Drive / File quà sự kiện (tuỳ chọn):
            </label>
            <input
              id="admin-event-drv-url"
              type="url"
              value={draft.shareDrvUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, shareDrvUrl: e.target.value }))
              }
              placeholder="https://drive.google.com/..."
              className="w-full rounded-full px-3.5 py-2 bg-black/45 border border-emerald-400/25 text-white outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-share-note"
              className="block text-[11px] text-emerald-100 mb-1"
            >
              Mã code chữ / Mật khẩu / Ghi chú tặng kèm (tuỳ chọn):
            </label>
            <textarea
              id="admin-event-share-note"
              rows={2}
              maxLength={1000}
              value={draft.shareNote}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, shareNote: e.target.value }))
              }
              placeholder="VD: Chúc đạo hữu edit thật mượt! Mã mở file: VANDIEPCAC..."
              className="w-full rounded-2xl px-3 py-2 bg-black/45 border border-emerald-400/25 text-white outline-none resize-none"
            />
          </div>
        </div>
      )}

      {eventFormError && (
        <p
          role="alert"
          className="rounded-2xl p-2.5 bg-rose-950/70 border border-rose-400/50 text-[11px] text-rose-200 font-semibold"
        >
          {eventFormError}
        </p>
      )}

      <button
        type="submit"
        disabled={savingEvent}
        className={`w-full py-3 rounded-full font-bold text-xs cursor-pointer shadow-lg transition disabled:opacity-60 ${theme.primaryBtn}`}
      >
        {savingEvent
          ? 'Đang lưu & đồng bộ Sự Kiện lên đám mây...'
          : 'Lưu & Áp Dụng Sự Kiện'}
      </button>
    </form>
  );
}
