import React from 'react';
import { Edit3, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { SAMPLE_CATEGORIES } from '../constants';
import type {
  AspectRatioOption,
  CustomTrackRecord,
  OrderTicket,
  PavilionSettings,
  SampleCodeType,
  SampleItem,
  StudioTabType,
  ThemeConfig,
} from '../types';

export interface AdminModalsProps {
  theme: ThemeConfig;
  settings: PavilionSettings;

  // PIN Gate
  showPinGate: boolean;
  setShowPinGate: (v: boolean) => void;
  ownerPinHash: string;
  pinGateInput: string;
  setPinGateInput: (v: string) => void;
  onVerifyOrCreateOwnerPin: (e: React.FormEvent) => void;

  // Admin Studio
  showAdminModal: boolean;
  setShowAdminModal: (v: boolean) => void;
  isOwnerUnlocked: boolean;
  onLockOwnerStudio: () => void;
  studioTab: StudioTabType;
  setStudioTab: (tab: StudioTabType) => void;

  // Upload / Edit sample
  editingId: string | null;
  formTitle: string;
  setFormTitle: (v: string) => void;
  formCategory: string;
  setFormCategory: (v: string) => void;
  formAspect: AspectRatioOption;
  setFormAspect: (v: AspectRatioOption) => void;
  formMode: SampleCodeType;
  setFormMode: (v: SampleCodeType) => void;
  formDrvUrl: string;
  setFormDrvUrl: (v: string) => void;
  formVipPin: string;
  setFormVipPin: (v: string) => void;
  formVideoUrl: string;
  setFormVideoUrl: (v: string) => void;
  pendingVideoPreview: string;
  detectedDuration: number;
  onPickSampleVideoFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPickQrFiles: (files: File[]) => void;
  onResetUploadForm: () => void;
  onPublishOrUpdateSample: (e: React.FormEvent) => void;

  // Manage samples
  samples: SampleItem[];
  onPurgeDemos: () => void;
  onStartEditSample: (s: SampleItem) => void;
  onDeleteSample: (s: SampleItem) => void;

  // Poll config
  pollTitleDraft: string;
  setPollTitleDraft: (v: string) => void;
  pollLeftNameDraft: string;
  setPollLeftNameDraft: (v: string) => void;
  pollRightNameDraft: string;
  setPollRightNameDraft: (v: string) => void;
  leftPollPreviewUrl: string;
  rightPollPreviewUrl: string;
  pollVideoUrls: { left: string; right: string };
  onPickPollAlbumVideo: (
    side: 'left' | 'right',
    e: React.ChangeEvent<HTMLInputElement>
  ) => void;
  onSavePollConfig: (startNewRound: boolean) => void;

  // Music manager
  pendingTrackFileName: string;
  newTrackTitle: string;
  setNewTrackTitle: (v: string) => void;
  newTrackLink: string;
  setNewTrackLink: (v: string) => void;
  extractingAudio: boolean;
  hideDefaultTracks: boolean;
  setHideDefaultTracks: (v: boolean) => void;
  customTracks: CustomTrackRecord[];
  onPickCustomMusicFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveNewMusicTrack: (e: React.FormEvent) => void;
  onPlayCustomTrack: (idx: number) => void;
  onDeleteCustomTrack: (track: CustomTrackRecord) => void;

  // Orders inbox
  ordersInbox: OrderTicket[];
  onDeleteOrder: (ticketId: string) => void;

  // Settings
  settingsDraft: PavilionSettings;
  setSettingsDraft: React.Dispatch<React.SetStateAction<PavilionSettings>>;
  newOwnerPinDraft: string;
  setNewOwnerPinDraft: (v: string) => void;
  onSaveSystemSettings: (e: React.FormEvent) => void;
}

export function AdminModals({
  theme,
  settings,
  showPinGate,
  setShowPinGate,
  ownerPinHash,
  pinGateInput,
  setPinGateInput,
  onVerifyOrCreateOwnerPin,
  showAdminModal,
  setShowAdminModal,
  isOwnerUnlocked,
  onLockOwnerStudio,
  studioTab,
  setStudioTab,
  editingId,
  formTitle,
  setFormTitle,
  formCategory,
  setFormCategory,
  formAspect,
  setFormAspect,
  formMode,
  setFormMode,
  formDrvUrl,
  setFormDrvUrl,
  formVipPin,
  setFormVipPin,
  formVideoUrl,
  setFormVideoUrl,
  pendingVideoPreview,
  detectedDuration,
  onPickSampleVideoFile,
  onPickQrFiles,
  onResetUploadForm,
  onPublishOrUpdateSample,
  samples,
  onPurgeDemos,
  onStartEditSample,
  onDeleteSample,
  pollTitleDraft,
  setPollTitleDraft,
  pollLeftNameDraft,
  setPollLeftNameDraft,
  pollRightNameDraft,
  setPollRightNameDraft,
  leftPollPreviewUrl,
  rightPollPreviewUrl,
  pollVideoUrls,
  onPickPollAlbumVideo,
  onSavePollConfig,
  pendingTrackFileName,
  newTrackTitle,
  setNewTrackTitle,
  newTrackLink,
  setNewTrackLink,
  extractingAudio,
  hideDefaultTracks,
  setHideDefaultTracks,
  customTracks,
  onPickCustomMusicFile,
  onSaveNewMusicTrack,
  onPlayCustomTrack,
  onDeleteCustomTrack,
  ordersInbox,
  onDeleteOrder,
  settingsDraft,
  setSettingsDraft,
  newOwnerPinDraft,
  setNewOwnerPinDraft,
  onSaveSystemSettings,
}: AdminModalsProps) {
  return (
    <>
      {/* MODAL 7: CỔNG MẬT LỆNH CHỦ CÁC */}
      {showPinGate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            ownerPinHash ? 'Xác Thực Chủ Các' : 'Thiết Lập Mật Lệnh Chủ Các'
          }
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={onVerifyOrCreateOwnerPin}
            className={`rounded-3xl p-5 w-full max-w-xs border text-center space-y-3.5 ${theme.cardBg}`}
          >
            <div className="text-3xl">👑</div>
            <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
              {ownerPinHash ? 'Xác Thực Chủ Các' : 'Thiết Lập Mật Lệnh Chủ Các'}
            </h3>
            <p className="text-xs text-slate-300">
              {ownerPinHash
                ? 'Nhập mật lệnh riêng của bạn để vào Động Phủ Chủ Các - Quản Trị:'
                : 'Lần đầu mở Động Phủ: Hãy tự đặt Mật Lệnh Bí Mật để chỉ mình bạn có quyền quản trị!'}
            </p>
            <input
              type="password"
              aria-label="Mật lệnh Chủ Các"
              value={pinGateInput}
              onChange={(e) => setPinGateInput(e.target.value)}
              placeholder={
                ownerPinHash
                  ? 'Nhập mật lệnh...'
                  : 'Tạo mật lệnh mới (VD: 2026)...'
              }
              className={`w-full rounded-full px-4 py-2.5 text-xs text-center text-white outline-none border ${theme.subCardBg}`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPinGate(false)}
                className="flex-1 py-2 rounded-full bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Huỷ
              </button>
              <button
                type="submit"
                className={`flex-1 py-2 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
              >
                {ownerPinHash ? 'Mở Động Phủ' : 'Lưu & Mở'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 8: ĐỘNG PHỦ CHỦ CÁC - QUẢN TRỊ */}
      {showAdminModal && isOwnerUnlocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Động Phủ Chủ Các - Quản Trị"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            className={`rounded-3xl p-4 sm:p-5 w-full max-w-lg max-h-[92vh] overflow-y-auto border shadow-2xl space-y-4 ${theme.cardBg}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-emerald-300">
                  👑 Quyền Chủ Kênh Độc Quyền
                </span>
                <h2 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
                  Động Phủ Chủ Các - Quản Trị
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onLockOwnerStudio}
                  className="px-3 py-1.5 rounded-full bg-white/10 text-[11px] text-slate-300 cursor-pointer"
                >
                  Khoá lại
                </button>
                <button
                  type="button"
                  aria-label="Đóng Động Phủ Chủ Các"
                  onClick={() => setShowAdminModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs font-semibold no-scrollbar">
              {(
                [
                  {
                    id: 'upload',
                    label: editingId ? '✏️ Sửa Mẫu' : '+ Đăng Mẫu',
                  },
                  { id: 'manage', label: `Kho (${samples.length})` },
                  { id: 'poll', label: '⚔️ Vote Skill' },
                  { id: 'music', label: '🎵 Góc Nhạc' },
                  { id: 'orders', label: `Đơn (${ordersInbox.length})` },
                  { id: 'settings', label: '⚙️ Tuỳ Chỉnh' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id)}
                  className={`px-3.5 py-2 rounded-full whitespace-nowrap cursor-pointer ${
                    studioTab === t.id
                      ? theme.primaryBtn
                      : 'bg-black/35 text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: ĐĂNG MẪU */}
            {studioTab === 'upload' && (
              <form
                onSubmit={onPublishOrUpdateSample}
                className="space-y-3 text-xs"
              >
                <label className="block rounded-2xl border-2 border-dashed border-[#e6be70]/50 bg-black/30 p-4 text-center cursor-pointer hover:bg-black/45 transition">
                  <Upload className="w-5 h-5 mx-auto text-[#e6be70] mb-1" />
                  <span className="font-semibold text-[#fff7e8] block">
                    Chọn video mẫu (1~5s) từ Album thiết bị
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Lưu dạng Blob IndexedDB + tự chụp ảnh bìa nhẹ cho Safari
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={onPickSampleVideoFile}
                    className="hidden"
                  />
                </label>

                <div>
                  <label
                    htmlFor="admin-sample-video-url"
                    className="block text-slate-300 mb-1"
                  >
                    Hoặc dán link video (.mp4) bên ngoài (nhẹ máy):
                  </label>
                  <input
                    id="admin-sample-video-url"
                    type="url"
                    value={formVideoUrl}
                    onChange={(e) => setFormVideoUrl(e.target.value)}
                    placeholder="https://.../video.mp4"
                    className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                  />
                </div>

                {(pendingVideoPreview || formVideoUrl.trim()) && (
                  <div className="rounded-2xl p-2.5 bg-black/40 border border-white/10 flex items-center gap-3">
                    <video
                      src={pendingVideoPreview || formVideoUrl.trim()}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="metadata"
                      className="w-14 aspect-[9/16] object-cover rounded-xl bg-black"
                    />
                    <div className="text-[11px] space-y-0.5">
                      <p className="text-emerald-300 font-semibold">
                        {pendingVideoPreview
                          ? `✓ Tệp từ máy • Thời lượng: ${detectedDuration}s`
                          : '✓ Dùng link video ngoài (.mp4)'}
                      </p>
                      <p className="text-slate-400">
                        Đã sẵn sàng đăng lên Tàng Ảnh
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label
                      htmlFor="admin-sample-title"
                      className="block text-slate-300 mb-1"
                    >
                      Tên mẫu trưng bày:
                    </label>
                    <input
                      id="admin-sample-title"
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="VD: Thượng Nguyên Minh Đăng • Velocity"
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-sample-category"
                      className="block text-slate-300 mb-1"
                    >
                      Phân loại:
                    </label>
                    <select
                      id="admin-sample-category"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className={`w-full rounded-full px-3 py-2 text-white outline-none border ${theme.subCardBg}`}
                    >
                      {SAMPLE_CATEGORIES.map((c) => (
                        <option key={c} value={c} className="bg-slate-900">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-sample-aspect"
                      className="block text-slate-300 mb-1"
                    >
                      Khung hình:
                    </label>
                    <select
                      id="admin-sample-aspect"
                      value={formAspect}
                      onChange={(e) =>
                        setFormAspect(e.target.value as AspectRatioOption)
                      }
                      className={`w-full rounded-full px-3 py-2 text-white outline-none border ${theme.subCardBg}`}
                    >
                      <option value="9:16" className="bg-slate-900">
                        9:16
                      </option>
                      <option value="16:9" className="bg-slate-900">
                        16:9
                      </option>
                      <option value="4:3" className="bg-slate-900">
                        4:3
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-sample-mode"
                    className="block text-[#fde68a] font-semibold mb-1"
                  >
                    Chế độ trưng bày / Gieo Quẻ Code:
                  </label>
                  <select
                    id="admin-sample-mode"
                    value={formMode}
                    onChange={(e) =>
                      setFormMode(e.target.value as SampleCodeType)
                    }
                    className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                  >
                    <option value="none" className="bg-slate-900">
                      👁️ Chỉ trưng bày (Không đưa vào Gieo quẻ)
                    </option>
                    <option value="skill_qr" className="bg-slate-900">
                      🧩 Skill lẻ — Kèm Ảnh QR gốc (Có trong Gieo quẻ)
                    </option>
                    <option value="idea_qr" className="bg-slate-900">
                      🎶 Idea theo nhạc — Kèm Ảnh QR gốc (Có trong Gieo quẻ)
                    </option>
                    <option value="long_drv" className="bg-slate-900">
                      🎵 ID nhạc dài — Kèm Link DRV (Có trong Gieo quẻ)
                    </option>
                    <option value="vip_locked" className="bg-slate-900">
                      🔒 Khoá Mật Các VIP
                    </option>
                  </select>
                </div>

                {(formMode === 'skill_qr' || formMode === 'idea_qr') && (
                  <div
                    className={`rounded-2xl p-3 border space-y-2 ${theme.subCardBg}`}
                  >
                    <label
                      htmlFor="admin-qr-upload"
                      className="block text-sky-200 font-semibold"
                    >
                      Tải ảnh Mã QR gốc từ máy:
                    </label>
                    <input
                      id="admin-qr-upload"
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) =>
                        onPickQrFiles(Array.from(e.target.files || []))
                      }
                      className="text-[11px] text-slate-300"
                    />
                  </div>
                )}

                {formMode === 'long_drv' && (
                  <div>
                    <label
                      htmlFor="admin-drv-url"
                      className="block text-[#fde68a] mb-1"
                    >
                      Dán Link DRV:
                    </label>
                    <input
                      id="admin-drv-url"
                      type="url"
                      value={formDrvUrl}
                      onChange={(e) => setFormDrvUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>
                )}

                {formMode === 'vip_locked' && (
                  <div>
                    <label
                      htmlFor="admin-vip-pin"
                      className="block text-amber-200 mb-1"
                    >
                      Mật lệnh riêng (để trống nếu dùng Pass chung):
                    </label>
                    <input
                      id="admin-vip-pin"
                      type="text"
                      value={formVipPin}
                      onChange={(e) => setFormVipPin(e.target.value)}
                      placeholder={`Mặc định: ${settings.vipPasscode}`}
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={onResetUploadForm}
                      className="px-4 py-2.5 rounded-full bg-white/10 text-slate-300 cursor-pointer"
                    >
                      Huỷ sửa
                    </button>
                  )}
                  <button
                    type="submit"
                    className={`flex-1 py-2.5 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                  >
                    {editingId
                      ? '✓ Lưu Cập Nhật Mẫu'
                      : '✨ Đăng Lên Tàng Ảnh Các'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: KHO MẪU */}
            {studioTab === 'manage' && (
              <div className="space-y-3 text-xs">
                <div className="rounded-2xl p-3 bg-rose-950/50 border border-rose-400/35 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-rose-100">
                    Xoá nhanh các mẫu Demo mặc định:
                  </span>
                  <button
                    type="button"
                    onClick={onPurgeDemos}
                    className="px-3 py-1.5 rounded-full bg-rose-600 text-white font-bold shrink-0 cursor-pointer"
                  >
                    🧹 Xoá Demo
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {samples.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-2xl p-2.5 border flex items-center justify-between gap-2 ${theme.subCardBg}`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">
                          {s.code} • {s.title}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {s.category} •{' '}
                          {s.codeType === 'none'
                            ? 'Chỉ trưng bày'
                            : s.codeType === 'vip_locked'
                            ? '🔒 VIP'
                            : '🎲 Có code'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Sửa mẫu ${s.code}`}
                          onClick={() => onStartEditSample(s)}
                          className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-amber-200 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Xoá mẫu ${s.code}`}
                          onClick={() => onDeleteSample(s)}
                          className="w-8 h-8 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: VOTE SKILL */}
            {studioTab === 'poll' && (
              <div className="space-y-3 text-xs">
                <p className="text-[11px] text-[#fde68a]">
                  Chọn trực tiếp 2 video từ Album thiết bị cho Đài Bình Chọn
                  Skill:
                </p>

                <div>
                  <label
                    htmlFor="admin-poll-title"
                    className="block text-slate-300 mb-1"
                  >
                    Tiêu đề kỳ bình chọn:
                  </label>
                  <input
                    id="admin-poll-title"
                    type="text"
                    value={pollTitleDraft}
                    onChange={(e) => setPollTitleDraft(e.target.value)}
                    className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-2xl p-2.5 border space-y-2 ${theme.subCardBg}`}
                  >
                    <span className="font-bold text-[#fde68a] block">
                      Video Mẫu 1
                    </span>
                    <input
                      type="text"
                      aria-label="Tên Skill 1"
                      value={pollLeftNameDraft}
                      onChange={(e) => setPollLeftNameDraft(e.target.value)}
                      placeholder="Tên Skill 1..."
                      className="w-full rounded-full px-3 py-1.5 bg-black/40 border border-white/10 text-white outline-none"
                    />
                    <label className="block rounded-xl border border-dashed border-[#e6be70]/50 bg-black/30 p-2.5 text-center cursor-pointer hover:bg-black/50">
                      <Upload className="w-4 h-4 mx-auto text-[#e6be70] mb-1" />
                      <span className="text-[11px] text-slate-200">
                        Chọn từ Album
                      </span>
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => onPickPollAlbumVideo('left', e)}
                        className="hidden"
                      />
                    </label>
                    {(leftPollPreviewUrl || pollVideoUrls.left) && (
                      <video
                        src={leftPollPreviewUrl || pollVideoUrls.left}
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full aspect-[9/16] object-cover rounded-xl bg-black"
                      />
                    )}
                  </div>

                  <div
                    className={`rounded-2xl p-2.5 border space-y-2 ${theme.subCardBg}`}
                  >
                    <span className="font-bold text-sky-200 block">
                      Video Mẫu 2
                    </span>
                    <input
                      type="text"
                      aria-label="Tên Skill 2"
                      value={pollRightNameDraft}
                      onChange={(e) => setPollRightNameDraft(e.target.value)}
                      placeholder="Tên Skill 2..."
                      className="w-full rounded-full px-3 py-1.5 bg-black/40 border border-white/10 text-white outline-none"
                    />
                    <label className="block rounded-xl border border-dashed border-sky-300/50 bg-black/30 p-2.5 text-center cursor-pointer hover:bg-black/50">
                      <Upload className="w-4 h-4 mx-auto text-sky-300 mb-1" />
                      <span className="text-[11px] text-slate-200">
                        Chọn từ Album
                      </span>
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => onPickPollAlbumVideo('right', e)}
                        className="hidden"
                      />
                    </label>
                    {(rightPollPreviewUrl || pollVideoUrls.right) && (
                      <video
                        src={rightPollPreviewUrl || pollVideoUrls.right}
                        autoPlay
                        loop
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full aspect-[9/16] object-cover rounded-xl bg-black"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSavePollConfig(false)}
                    className="py-2.5 rounded-full bg-white/10 hover:bg-white/20 font-semibold text-white cursor-pointer"
                  >
                    Lưu Giữ Số Phiếu
                  </button>
                  <button
                    type="button"
                    onClick={() => onSavePollConfig(true)}
                    className={`py-2.5 rounded-full font-bold flex items-center justify-center gap-1 cursor-pointer ${theme.primaryBtn}`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Mở Kỳ Vote Mới (0-0)</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: GÓC NHẠC */}
            {studioTab === 'music' && (
              <div className="space-y-3 text-xs">
                <form onSubmit={onSaveNewMusicTrack} className="space-y-2.5">
                  <label className="block rounded-2xl border-2 border-dashed border-sky-300/45 bg-black/30 p-3.5 text-center cursor-pointer hover:bg-black/45 transition">
                    <Upload className="w-5 h-5 mx-auto text-sky-300 mb-1" />
                    <span className="font-semibold text-[#fff7e8] block">
                      {pendingTrackFileName
                        ? `✓ Đã chọn: ${pendingTrackFileName}`
                        : 'Chọn file Nhạc (.mp3, .m4a) hoặc Video (.mp4, .mov) từ Album'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Nếu chọn video trong Album ảnh, trang sẽ tự lấy âm thanh
                      của video đó làm nhạc nền
                    </span>
                    <input
                      type="file"
                      accept="audio/*,video/*"
                      onChange={onPickCustomMusicFile}
                      className="hidden"
                    />
                  </label>

                  <div>
                    <label
                      htmlFor="admin-track-title"
                      className="block text-slate-300 mb-1"
                    >
                      Tên bài nhạc hiển thị:
                    </label>
                    <input
                      id="admin-track-title"
                      type="text"
                      value={newTrackTitle}
                      onChange={(e) => setNewTrackTitle(e.target.value)}
                      placeholder="VD: Nhạc nền Hoa Thành..."
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-track-link"
                      className="block text-slate-300 mb-1"
                    >
                      Hoặc dán link nhạc .mp3 trực tiếp (tuỳ chọn):
                    </label>
                    <input
                      id="admin-track-link"
                      type="url"
                      value={newTrackLink}
                      onChange={(e) => setNewTrackLink(e.target.value)}
                      placeholder="https://.../music.mp3"
                      className={`w-full rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={extractingAudio}
                    className={`w-full py-2.5 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                  >
                    {extractingAudio
                      ? '⏳ Đang tách riêng âm thanh khỏi video...'
                      : '+ Lưu Vào Danh Sách Góc Nhạc'}
                  </button>
                </form>

                <label className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-black/30 border border-white/10 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideDefaultTracks}
                    onChange={(e) => setHideDefaultTracks(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#e6be70]"
                  />
                  <span className="text-[11px] text-slate-200">
                    Ẩn 3 bản Cổ Cầm mặc định (chỉ phát nhạc riêng của bạn)
                  </span>
                </label>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {customTracks.length === 0 ? (
                    <div
                      className={`rounded-2xl p-4 text-center text-slate-400 border ${theme.subCardBg}`}
                    >
                      Bạn chưa tải lên bản nhạc riêng nào.
                    </div>
                  ) : (
                    customTracks.map((tr, idx) => (
                      <div
                        key={tr.id}
                        className={`rounded-2xl p-2.5 border flex items-center justify-between gap-2 ${theme.subCardBg}`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">
                            🎵 {tr.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {tr.hasIdbBlob
                              ? 'Tệp từ thiết bị'
                              : 'Link trực tiếp'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayCustomTrack(idx)}
                            className="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-200 text-[10px] font-semibold cursor-pointer"
                          >
                            ▶ Phát thử
                          </button>
                          <button
                            type="button"
                            aria-label={`Xoá bài ${tr.name}`}
                            onClick={() => onDeleteCustomTrack(tr)}
                            className="w-7 h-7 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: HÒM ĐƠN */}
            {studioTab === 'orders' && (
              <div className="space-y-2.5 text-xs max-h-80 overflow-y-auto">
                {ordersInbox.length === 0 ? (
                  <div
                    className={`rounded-2xl p-6 text-center text-slate-400 border ${theme.subCardBg}`}
                  >
                    Chưa có đơn Thĩnh Mẫu nào gửi về.
                  </div>
                ) : (
                  ordersInbox.map((ord) => (
                    <div
                      key={ord.ticketId}
                      className={`rounded-2xl p-3 border space-y-1 ${theme.subCardBg}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-[#fde68a]">
                          {ord.ticketId} • ~{ord.priceDisplay}
                        </span>
                        <button
                          type="button"
                          aria-label={`Xoá đơn ${ord.ticketId}`}
                          onClick={() => onDeleteOrder(ord.ticketId)}
                          className="text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="font-semibold text-white">
                        {ord.client} •{' '}
                        <span className="text-[#fde68a]">{ord.contact}</span>
                      </p>
                      <p className="text-[11px] text-sky-200">
                        {ord.serviceName} (x{ord.qty}) • {ord.vibe} •{' '}
                        {ord.aspect}
                      </p>
                      <p className="text-[11px] text-slate-300 bg-black/30 p-2 rounded-xl">
                        {ord.idea}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 6: TUỲ CHỈNH */}
            {studioTab === 'settings' && (
              <form
                onSubmit={onSaveSystemSettings}
                className="space-y-2.5 text-xs"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="admin-pavilion-name"
                      className="block text-slate-300 mb-1"
                    >
                      Tên Các:
                    </label>
                    <input
                      id="admin-pavilion-name"
                      type="text"
                      value={settingsDraft.pavilionName}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          pavilionName: e.target.value,
                        }))
                      }
                      className={`w-full rounded-full px-3 py-2 text-white border ${theme.subCardBg}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-vip-pass"
                      className="block text-[#fde68a] mb-1"
                    >
                      Mật lệnh VIP chung:
                    </label>
                    <input
                      id="admin-vip-pass"
                      type="text"
                      value={settingsDraft.vipPasscode}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          vipPasscode: e.target.value,
                        }))
                      }
                      className={`w-full rounded-full px-3 py-2 text-white border ${theme.subCardBg}`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-marquee"
                    className="block text-slate-300 mb-1"
                  >
                    Dòng chữ chạy thông báo:
                  </label>
                  <input
                    id="admin-marquee"
                    type="text"
                    value={settingsDraft.marqueeText}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        marqueeText: e.target.value,
                      }))
                    }
                    className={`w-full rounded-full px-3.5 py-2 text-white border ${theme.subCardBg}`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="admin-webhook"
                      className="block text-slate-300 mb-1"
                    >
                      Discord Webhook nhận đơn:
                    </label>
                    <input
                      id="admin-webhook"
                      type="url"
                      value={settingsDraft.discordWebhook}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          discordWebhook: e.target.value,
                        }))
                      }
                      placeholder="https://discord.com/api/webhooks/..."
                      className={`w-full rounded-full px-3 py-2 text-white border ${theme.subCardBg}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-new-pin"
                      className="block text-rose-300 mb-1"
                    >
                      Đổi Mật Lệnh Chủ Các:
                    </label>
                    <input
                      id="admin-new-pin"
                      type="password"
                      value={newOwnerPinDraft}
                      onChange={(e) => setNewOwnerPinDraft(e.target.value)}
                      placeholder="Để trống nếu giữ nguyên"
                      className={`w-full rounded-full px-3 py-2 text-white border ${theme.subCardBg}`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-trade-notice"
                    className="block text-slate-300 mb-1"
                  >
                    Lưu ý trước khi giao dịch:
                  </label>
                  <textarea
                    id="admin-trade-notice"
                    rows={3}
                    value={settingsDraft.tradeNotice}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        tradeNotice: e.target.value,
                      }))
                    }
                    className={`w-full rounded-2xl px-3 py-2 text-white border ${theme.subCardBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-price-ref"
                    className="block text-slate-300 mb-1"
                  >
                    Bảng giá tham khảo:
                  </label>
                  <textarea
                    id="admin-price-ref"
                    rows={4}
                    value={settingsDraft.priceReference}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        priceReference: e.target.value,
                      }))
                    }
                    className={`w-full rounded-2xl px-3 py-2 text-white border ${theme.subCardBg}`}
                  />
                </div>

                <button
                  type="submit"
                  className={`w-full py-2.5 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                >
                  ✓ Lưu Toàn Bộ Tuỳ Chỉnh
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
