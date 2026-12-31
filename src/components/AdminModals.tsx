import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_CATEGORIES } from '../constants';
import {
  formatSamplePrice,
  resolveOrderSelectedSkills,
  sanitizeSamplePrice,
} from '../utils/logic';
import {
  formatVnd,
  isBankPaymentConfigured,
  VIETNAM_BANKS,
} from '../utils/payment';
import { isCloudinaryUrlOnDifferentCloud } from '../utils/cloudinaryUpload';
import { getSampleQrCloudStatus } from '../utils/qrBatchMatch';
import {
  BulkQrRecoveryPanel,
  type StagedQrReviewRow,
} from './BulkQrRecoveryPanel';
import { AdminVideoPreview } from './AdminVideoPreview';
import {
  AdminEventTabPanel,
  type AdminEventDraftState,
} from './AdminEventTabPanel';
import type {
  AspectRatioOption,
  CustomTrackRecord,
  OrderTicket,
  PavilionEvent,
  PavilionSettings,
  SampleCodeType,
  SampleItem,
  SampleVaultSecret,
  StudioTabType,
  ThemeConfig,
} from '../types';

export interface AdminModalsProps {
  theme: ThemeConfig;
  settings: PavilionSettings;

  // Owner Google Auth Gate
  showOwnerGate: boolean;
  setShowOwnerGate: (v: boolean) => void;
  authUserEmail: string | null;
  authSigningIn: boolean;
  authError: string;
  onGoogleSignInOwner: () => void;
  onGoogleSignOutOwner: () => void;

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
  formPrice: string;
  setFormPrice: (v: string) => void;
  formMode: SampleCodeType;
  setFormMode: (v: SampleCodeType) => void;
  formDrvUrl: string;
  setFormDrvUrl: (v: string) => void;
  formVipPin: string;
  setFormVipPin: (v: string) => void;
  formVideoUrl: string;
  setFormVideoUrl: (v: string) => void;
  formQrUrlsText: string;
  setFormQrUrlsText: (v: string) => void;
  // Paid secret delivery vault (/sampleVault/{sampleId})
  formVaultQrUrlsText: string;
  setFormVaultQrUrlsText: (v: string) => void;
  formVaultDrvUrl: string;
  setFormVaultDrvUrl: (v: string) => void;
  formVaultNote: string;
  setFormVaultNote: (v: string) => void;
  pendingVaultQrCount: number;
  onPickVaultQrFiles: (files: File[]) => void;
  pendingVideoPreview: string;
  detectedDuration: number;
  savingSample: boolean;
  onPickSampleVideoFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPickQrFiles: (files: File[]) => void;
  onResetUploadForm: () => void;
  onPublishOrUpdateSample: (e: React.FormEvent) => void;

  // Manage samples
  samples: SampleItem[];
  vaultBySampleId: Record<string, SampleVaultSecret>;
  onPurgeDemos: () => void;
  onStartEditSample: (s: SampleItem) => void;
  onQuickUpdateSamplePrice: (s: SampleItem, rawPrice: string) => Promise<void> | void;
  onQuickReplaceSampleVideo: (s: SampleItem, file: File) => Promise<void> | void;
  replacingVideoId: string | null;
  onQuickReplaceSampleQr: (s: SampleItem, files: File[]) => Promise<void> | void;
  replacingQrId: string | null;
  onDeleteSample: (s: SampleItem) => void;

  // Poll config
  pollTitleDraft: string;
  setPollTitleDraft: (v: string) => void;
  pollLeftNameDraft: string;
  setPollLeftNameDraft: (v: string) => void;
  pollRightNameDraft: string;
  setPollRightNameDraft: (v: string) => void;
  pollLeftVideoUrlDraft: string;
  setPollLeftVideoUrlDraft: (v: string) => void;
  pollRightVideoUrlDraft: string;
  setPollRightVideoUrlDraft: (v: string) => void;
  leftPollPreviewUrl: string;
  rightPollPreviewUrl: string;
  pollVideoUrls: { left: string; right: string };
  onPickPollAlbumVideo: (
    side: 'left' | 'right',
    e: React.ChangeEvent<HTMLInputElement>
  ) => void;
  onSavePollConfig: (startNewRound: boolean) => void;
  pollEnabled: boolean;
  togglingPollEnabled: boolean;
  onTogglePollEnabled: (nextEnabled: boolean) => void;

  // Music manager
  pendingTrackFileName: string;
  newTrackTitle: string;
  setNewTrackTitle: (v: string) => void;
  newTrackLink: string;
  setNewTrackLink: (v: string) => void;
  extractingAudio: boolean;
  customTracks: CustomTrackRecord[];
  onPickCustomMusicFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveNewMusicTrack: (e: React.FormEvent) => void;
  onPlayCustomTrack: (idx: number) => void;
  onDeleteCustomTrack: (track: CustomTrackRecord) => void;

  // Orders inbox
  ordersInbox: OrderTicket[];
  onDeleteOrder: (order: OrderTicket) => void;
  onConfirmOrderPayment: (order: OrderTicket) => Promise<void> | void;
  onRejectOrderZaloPay: (order: OrderTicket) => Promise<void> | void;
  confirmingOrderId: string | null;

  // Cloudinary auto-upload & bulk migration
  cloudinaryConfigured: boolean;
  localUnsyncedCount: number;
  hasUnsyncedPollVideos: boolean;
  otherCloudSampleCount: number;
  hasOtherCloudPollVideos: boolean;
  bulkSyncing: boolean;
  bulkSyncProgress: {
    current: number;
    total: number;
    label: string;
    synced: number;
    failed: number;
  } | null;
  onStartBulkCloudSync: () => void;
  onStartCloudToCloudMigration: () => void;
  onBatchAutoMatchAlbumVideos: (files: File[]) => void;
  onCancelBulkCloudSync: () => void;
  savingPoll: boolean;

  // Bulk QR Re-upload & Smart Matching
  samplesNeedingQr: SampleItem[];
  scanningQrBatch: boolean;
  uploadingQrBatch: boolean;
  qrBatchProgress: {
    current: number;
    total: number;
    label: string;
  } | null;
  stagedQrRows: StagedQrReviewRow[];
  skippedNonQrCount: number;
  skippedDuplicateQrCount: number;
  onPickBatchQrFiles: (files: File[]) => void;
  onChangeStagedQrRowSample: (candidateId: string, sampleId: string) => void;
  onRemoveStagedQrRow: (candidateId: string) => void;
  onAutoFillStagedQrOrder: (direction: 'newest_first' | 'oldest_first') => void;
  onConfirmUploadStagedQrs: () => void;
  onClearStagedQrs: () => void;
  onCancelQrBatch: () => void;

  // Event manager
  activeEvent: PavilionEvent;
  eventNowMs: number;
  eventDraft: AdminEventDraftState;
  setEventDraft: React.Dispatch<React.SetStateAction<AdminEventDraftState>>;
  pendingEventQrCount: number;
  onPickEventQrFiles: (files: File[]) => void;
  savingEvent: boolean;
  togglingEvent: boolean;
  eventFormError: string;
  onQuickToggleEventEnabled: (nextEnabled: boolean) => void;
  onSaveEvent: (e: React.FormEvent) => void;

  // Settings
  settingsDraft: PavilionSettings;
  setSettingsDraft: React.Dispatch<React.SetStateAction<PavilionSettings>>;
  onSaveSystemSettings: (e: React.FormEvent) => void;
}

export function AdminModals({
  theme,
  settings,
  showOwnerGate,
  setShowOwnerGate,
  authUserEmail,
  authSigningIn,
  authError,
  onGoogleSignInOwner,
  onGoogleSignOutOwner,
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
  formPrice,
  setFormPrice,
  formMode,
  setFormMode,
  formDrvUrl,
  setFormDrvUrl,
  formVipPin,
  setFormVipPin,
  formVideoUrl,
  setFormVideoUrl,
  formQrUrlsText,
  setFormQrUrlsText,
  formVaultQrUrlsText,
  setFormVaultQrUrlsText,
  formVaultDrvUrl,
  setFormVaultDrvUrl,
  formVaultNote,
  setFormVaultNote,
  pendingVaultQrCount,
  onPickVaultQrFiles,
  pendingVideoPreview,
  detectedDuration,
  savingSample,
  onPickSampleVideoFile,
  onPickQrFiles,
  onResetUploadForm,
  onPublishOrUpdateSample,
  samples,
  vaultBySampleId,
  onPurgeDemos,
  onStartEditSample,
  onQuickUpdateSamplePrice,
  onQuickReplaceSampleVideo,
  replacingVideoId,
  onQuickReplaceSampleQr,
  replacingQrId,
  onDeleteSample,
  pollTitleDraft,
  setPollTitleDraft,
  pollLeftNameDraft,
  setPollLeftNameDraft,
  pollRightNameDraft,
  setPollRightNameDraft,
  pollLeftVideoUrlDraft,
  setPollLeftVideoUrlDraft,
  pollRightVideoUrlDraft,
  setPollRightVideoUrlDraft,
  leftPollPreviewUrl,
  rightPollPreviewUrl,
  pollVideoUrls,
  onPickPollAlbumVideo,
  onSavePollConfig,
  pollEnabled,
  togglingPollEnabled,
  onTogglePollEnabled,
  pendingTrackFileName,
  newTrackTitle,
  setNewTrackTitle,
  newTrackLink,
  setNewTrackLink,
  extractingAudio,
  customTracks,
  onPickCustomMusicFile,
  onSaveNewMusicTrack,
  onPlayCustomTrack,
  onDeleteCustomTrack,
  ordersInbox,
  onDeleteOrder,
  onConfirmOrderPayment,
  onRejectOrderZaloPay,
  confirmingOrderId,
  cloudinaryConfigured,
  localUnsyncedCount,
  hasUnsyncedPollVideos,
  otherCloudSampleCount,
  hasOtherCloudPollVideos,
  bulkSyncing,
  bulkSyncProgress,
  onStartBulkCloudSync,
  onStartCloudToCloudMigration,
  onBatchAutoMatchAlbumVideos,
  onCancelBulkCloudSync,
  savingPoll,
  samplesNeedingQr,
  scanningQrBatch,
  uploadingQrBatch,
  qrBatchProgress,
  stagedQrRows,
  skippedNonQrCount,
  skippedDuplicateQrCount,
  onPickBatchQrFiles,
  onChangeStagedQrRowSample,
  onRemoveStagedQrRow,
  onAutoFillStagedQrOrder,
  onConfirmUploadStagedQrs,
  onClearStagedQrs,
  onCancelQrBatch,
  activeEvent,
  eventNowMs,
  eventDraft,
  setEventDraft,
  pendingEventQrCount,
  onPickEventQrFiles,
  savingEvent,
  togglingEvent,
  eventFormError,
  onQuickToggleEventEnabled,
  onSaveEvent,
  settingsDraft,
  setSettingsDraft,
  onSaveSystemSettings,
}: AdminModalsProps) {
  const [manageQuery, setManageQuery] = useState('');
  const [manageFilter, setManageFilter] = useState<
    'all' | 'need_qr' | 'old_video'
  >('all');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [selectedOrderKey, setSelectedOrderKey] = useState<string | null>(null);
  const [showSepayGuide, setShowSepayGuide] = useState(false);
  const [uploadVideoExpanded, setUploadVideoExpanded] = useState(false);

  const editingSample = useMemo(
    () => (editingId ? samples.find((s) => s.id === editingId) || null : null),
    [editingId, samples]
  );

  const hasUploadPreviewMedia = Boolean(
    pendingVideoPreview ||
      formVideoUrl.trim() ||
      (editingSample && (editingSample.hasIdbVideo || editingSample.thumbUrl))
  );

  useEffect(() => {
    if (studioTab !== 'orders') {
      setSelectedOrderKey(null);
    }
  }, [studioTab]);

  const needingQrIdSet = useMemo(
    () => new Set(samplesNeedingQr.map((s) => s.id)),
    [samplesNeedingQr]
  );

  const filteredManageSamples = useMemo(() => {
    let base = samples;
    if (manageFilter === 'need_qr') {
      base = base.filter((s) => needingQrIdSet.has(s.id));
    } else if (manageFilter === 'old_video') {
      base = base.filter(
        (s) =>
          !s.isDemo &&
          Boolean(
            cloudinaryConfigured &&
              s.videoUrl &&
              isCloudinaryUrlOnDifferentCloud(
                s.videoUrl,
                settings.cloudinaryCloudName
              )
          )
      );
    }
    const q = manageQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((s) =>
      `${s.code} ${s.title} ${s.category}`.toLowerCase().includes(q)
    );
  }, [
    samples,
    manageFilter,
    needingQrIdSet,
    cloudinaryConfigured,
    settings.cloudinaryCloudName,
    manageQuery,
  ]);

  const selectedOrder = useMemo(() => {
    if (!selectedOrderKey) return null;
    return (
      ordersInbox.find(
        (ord) => (ord.id || ord.ticketId) === selectedOrderKey
      ) || null
    );
  }, [ordersInbox, selectedOrderKey]);

  const selectedOrderSkills = useMemo(
    () =>
      selectedOrder
        ? resolveOrderSelectedSkills(selectedOrder.codes, samples)
        : [],
    [selectedOrder, samples]
  );

  const handleSaveInlinePrice = async (sample: SampleItem) => {
    const rawVal =
      priceDrafts[sample.id] !== undefined
        ? priceDrafts[sample.id]
        : sample.price && sample.price > 0
        ? String(Math.floor(sample.price))
        : '';
    setSavingPriceId(sample.id);
    try {
      await onQuickUpdateSamplePrice(sample, rawVal);
      const safeNum = sanitizeSamplePrice(rawVal);
      setPriceDrafts((prev) => ({
        ...prev,
        [sample.id]: safeNum > 0 ? String(safeNum) : '',
      }));
    } finally {
      setSavingPriceId(null);
    }
  };

  return (
    <>
      {/* MODAL 7: CỔNG XÁC THỰC CHỦ CÁC (GOOGLE CLOUD AUTH) */}
      {showOwnerGate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác Thực Chủ Các"
          className="fixed inset-0 z-50 bg-black/85 md:backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            className={`rounded-3xl p-5 w-full max-w-xs border text-center space-y-3.5 ${theme.cardBg}`}
          >
            <div className="text-3xl">👑</div>
            <h3 className="font-display-serif text-2xl font-bold text-[#fff7e8]">
              Xác Thực Chủ Các
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Đăng nhập bằng tài khoản Google Chủ Các để đăng mẫu, chỉnh sửa cài
              đặt và đồng bộ trực tiếp lên đám mây cho tất cả khách truy cập.
            </p>

            {authUserEmail && !isOwnerUnlocked && (
              <div className="rounded-2xl p-2.5 bg-amber-950/60 border border-amber-400/40 text-[11px] text-amber-200 space-y-1">
                <p>
                  Đang đăng nhập: <strong>{authUserEmail}</strong>
                </p>
                <p>Tài khoản này chưa có quyền Chủ Các.</p>
              </div>
            )}

            {authError && (
              <p role="alert" className="text-[11px] text-rose-300">
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={authSigningIn}
              onClick={onGoogleSignInOwner}
              className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
            >
              {authSigningIn
                ? 'Đang xác thực Google...'
                : authUserEmail && !isOwnerUnlocked
                ? '👑 Đổi tài khoản Google Chủ Các'
                : '👑 Đăng nhập Google Chủ Các'}
            </button>

            <div className="flex gap-2">
              {authUserEmail && (
                <button
                  type="button"
                  onClick={onGoogleSignOutOwner}
                  className="flex-1 py-2 rounded-full bg-white/10 text-xs text-rose-200 cursor-pointer"
                >
                  Đăng xuất
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowOwnerGate(false)}
                className="flex-1 py-2 rounded-full bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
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
                  👑 Quyền Chủ Kênh • Đồng Bộ Đám Mây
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
                  Đăng xuất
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
                  {
                    id: 'event',
                    label: activeEvent.enabled ? '🎉 Sự Kiện • Bật' : '🎉 Sự Kiện',
                  },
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
                <div>
                  <label
                    htmlFor="admin-sample-video-url"
                    className="block text-[#fde68a] font-semibold mb-1"
                  >
                    Dán link video (.mp4) trực tiếp — Đồng bộ cho mọi khách:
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

                <label className="block rounded-2xl border-2 border-dashed border-[#e6be70]/50 bg-black/30 p-3.5 text-center cursor-pointer hover:bg-black/45 transition">
                  <Upload className="w-5 h-5 mx-auto text-[#e6be70] mb-1" />
                  <span className="font-semibold text-[#fff7e8] block">
                    {cloudinaryConfigured
                      ? '☁️ Chọn video mẫu (1~5s) từ Album — Tự động đẩy lên mây'
                      : 'Hoặc chọn video mẫu (1~5s) từ Album thiết bị'}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {cloudinaryConfigured
                      ? 'Đã kết nối Cloudinary: chọn video xong bấm Đăng là tự động đồng bộ cho tất cả khách'
                      : 'Chưa cài Cloudinary (tab Tuỳ Chỉnh): tệp chọn từ máy chỉ hiện cục bộ trên thiết bị này'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={onPickSampleVideoFile}
                    className="hidden"
                  />
                </label>

                {hasUploadPreviewMedia && (
                  <div className="rounded-2xl p-3 bg-black/40 border border-white/10 space-y-2.5">
                    <div
                      className={
                        uploadVideoExpanded
                          ? 'flex flex-col items-center gap-2.5'
                          : 'flex items-center gap-3.5'
                      }
                    >
                      <AdminVideoPreview
                        blobPreviewUrl={pendingVideoPreview}
                        externalVideoUrl={formVideoUrl.trim()}
                        posterThumbUrl={
                          !pendingVideoPreview
                            ? editingSample?.thumbUrl || ''
                            : ''
                        }
                        idbVideoKey={
                          !pendingVideoPreview &&
                          !formVideoUrl.trim() &&
                          editingSample?.hasIdbVideo
                            ? `video_${editingSample.id}`
                            : ''
                        }
                        idbThumbKey={
                          !pendingVideoPreview &&
                          editingSample?.hasIdbThumb
                            ? `thumb_${editingSample.id}`
                            : ''
                        }
                        aspect={formAspect}
                        label={
                          formTitle.trim() ||
                          editingSample?.title ||
                          'Video mẫu trưng bày'
                        }
                        expanded={uploadVideoExpanded}
                        onToggleExpand={() =>
                          setUploadVideoExpanded((prev) => !prev)
                        }
                        className={
                          uploadVideoExpanded
                            ? 'w-52 sm:w-60 rounded-2xl shadow-xl'
                            : 'w-24 sm:w-28 shrink-0 rounded-xl shadow-md'
                        }
                      />
                      <div
                        className={`text-[11px] space-y-1.5 min-w-0 flex-1 ${
                          uploadVideoExpanded ? 'text-center w-full' : ''
                        }`}
                      >
                        <p className="text-emerald-300 font-semibold">
                          {pendingVideoPreview
                            ? `✓ Tệp từ máy • Thời lượng: ${detectedDuration}s`
                            : formVideoUrl.trim()
                            ? '✓ Dùng link video ngoài (.mp4)'
                            : '✓ Video lưu cục bộ trên thiết bị'}
                        </p>
                        <p className="text-slate-400">
                          Đã sẵn sàng đăng lên Tàng Ảnh • Tự động phát xem trước
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setUploadVideoExpanded((prev) => !prev)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-semibold text-[#fde68a] cursor-pointer transition"
                        >
                          {uploadVideoExpanded
                            ? 'Thu nhỏ khung xem'
                            : '🔍 Phóng to xem rõ video'}
                        </button>
                      </div>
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

                  <div className="col-span-2">
                    <label
                      htmlFor="admin-sample-price"
                      className="block text-[#fde68a] font-semibold mb-1"
                    >
                      💰 Giá tiền skill (nghìn đồng — VD: nhập 10 = 10k, dùng để tính tổng tiền & tạo QR):
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="admin-sample-price"
                        type="number"
                        min={0}
                        max={100000}
                        inputMode="numeric"
                        value={formPrice}
                        onChange={(e) => setFormPrice(e.target.value)}
                        placeholder="VD: 10 (nghĩa là 10.000đ)"
                        className={`flex-1 rounded-full px-3.5 py-2 text-white outline-none border ${theme.subCardBg}`}
                      />
                      <span className="px-3 py-2 rounded-full bg-black/40 border border-[#e6be70]/35 text-[#fde68a] font-bold shrink-0">
                        {formatSamplePrice(sanitizeSamplePrice(formPrice))}
                      </span>
                    </div>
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
                      htmlFor="admin-qr-urls"
                      className="block text-sky-200 font-semibold"
                    >
                      Dán link ảnh Mã QR (mỗi dòng 1 link — đồng bộ mọi khách):
                    </label>
                    <textarea
                      id="admin-qr-urls"
                      rows={2}
                      value={formQrUrlsText}
                      onChange={(e) => setFormQrUrlsText(e.target.value)}
                      placeholder="https://.../qr1.png"
                      className="w-full rounded-2xl px-3 py-2 bg-black/40 border border-white/10 text-white outline-none resize-none"
                    />
                    <label
                      htmlFor="admin-qr-upload"
                      className="block text-slate-300 text-[11px]"
                    >
                      Hoặc chọn ảnh QR trên máy này:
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

                {/* KHO CODE TỰ GIAO BÍ MẬT (CHỈ MỞ SAU KHI KHÁCH THANH TOÁN QR) */}
                <div className="rounded-2xl p-3 bg-emerald-950/35 border border-emerald-400/35 space-y-2">
                  <div>
                    <p className="font-bold text-emerald-200">
                      🔐 Kho Code Tự Giao (Chỉ hiện sau khi khách thanh toán QR)
                    </p>
                    <p className="text-[10px] text-slate-300 leading-relaxed mt-0.5">
                      Lưu riêng trong két bảo mật Admin — khách chưa chuyển khoản
                      tuyệt đối không xem được. Khi SePay báo nhận đủ tiền, hệ thống
                      tự mở khoá các mục dưới đây cho khách.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-vault-qr-files"
                      className="block text-emerald-100 text-[11px] mb-1"
                    >
                      Chọn ảnh QR Code trả khách từ Album (tự tải lên Cloudinary):
                    </label>
                    <input
                      id="admin-vault-qr-files"
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) =>
                        onPickVaultQrFiles(Array.from(e.target.files || []))
                      }
                      className="text-[11px] text-slate-300"
                    />
                    {pendingVaultQrCount > 0 && (
                      <p className="text-[10px] text-emerald-300 mt-1">
                        ✓ Đã chọn {pendingVaultQrCount} ảnh QR mới chờ tải lên két
                        bảo mật.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="admin-vault-qr-urls"
                      className="block text-emerald-100 text-[11px] mb-1"
                    >
                      Hoặc dán link ảnh QR trả khách (mỗi dòng 1 link https://):
                    </label>
                    <textarea
                      id="admin-vault-qr-urls"
                      rows={2}
                      value={formVaultQrUrlsText}
                      onChange={(e) => setFormVaultQrUrlsText(e.target.value)}
                      placeholder="https://.../secret-qr.png"
                      className="w-full rounded-2xl px-3 py-2 bg-black/45 border border-emerald-400/25 text-white outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-vault-drv"
                      className="block text-emerald-100 text-[11px] mb-1"
                    >
                      Link Drive / Project trả khách (tuỳ chọn):
                    </label>
                    <input
                      id="admin-vault-drv"
                      type="url"
                      value={formVaultDrvUrl}
                      onChange={(e) => setFormVaultDrvUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full rounded-full px-3 py-1.5 bg-black/45 border border-emerald-400/25 text-white outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-vault-note"
                      className="block text-emerald-100 text-[11px] mb-1"
                    >
                      Mã code dạng chữ / Ghi chú hướng dẫn trả khách (tuỳ chọn):
                    </label>
                    <textarea
                      id="admin-vault-note"
                      rows={2}
                      value={formVaultNote}
                      onChange={(e) => setFormVaultNote(e.target.value)}
                      placeholder="VD: Mật khẩu giải nén, link XML, hoặc lời nhắn sau khi mua..."
                      className="w-full rounded-2xl px-3 py-2 bg-black/45 border border-emerald-400/25 text-white outline-none resize-none"
                    />
                  </div>
                </div>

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
                    disabled={savingSample}
                    className={`flex-1 py-2.5 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                  >
                    {savingSample
                      ? '⏳ Đang đồng bộ lên đám mây...'
                      : editingId
                      ? '✓ Lưu Cập Nhật Mẫu'
                      : '✨ Đăng Lên Tàng Ảnh Các'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: KHO MẪU */}
            {studioTab === 'manage' && (
              <div className="space-y-3 text-xs">
                {(localUnsyncedCount > 0 || hasUnsyncedPollVideos || bulkSyncing) && (
                  <div className="rounded-2xl p-3 bg-emerald-950/55 border border-emerald-400/40 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-bold text-emerald-200">
                          ☁️ Đồng Bộ Video Cũ Lên Đám Mây
                        </p>
                        <p className="text-[11px] text-slate-200 leading-relaxed">
                          {cloudinaryConfigured
                            ? `Có ${localUnsyncedCount} mẫu cũ${
                                hasUnsyncedPollVideos ? ' và video Vote Skill' : ''
                              } đang nằm trên máy này. Bấm 1 nút để tự động tải lên Cloudinary & hiện cho tất cả mọi người.`
                            : `Có ${localUnsyncedCount} mẫu cũ${
                                hasUnsyncedPollVideos ? ' và video Vote Skill' : ''
                              } đang nằm trên máy này. Cài Cloudinary miễn phí trong tab Tuỳ Chỉnh để đẩy toàn bộ lên mây bằng 1 nút bấm.`}
                        </p>
                      </div>
                    </div>

                    {bulkSyncProgress && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-emerald-200">
                          <span className="truncate">{bulkSyncProgress.label}</span>
                          <span className="shrink-0 font-mono">
                            {bulkSyncProgress.current}/{bulkSyncProgress.total}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 transition-all duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (bulkSyncProgress.current /
                                    Math.max(1, bulkSyncProgress.total)) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {!cloudinaryConfigured ? (
                      <button
                        type="button"
                        onClick={() => setStudioTab('settings')}
                        className={`w-full py-2 rounded-full font-bold cursor-pointer ${theme.primaryBtn}`}
                      >
                        ⚙️ Mở Cài Đặt Cloudinary Miễn Phí
                      </button>
                    ) : bulkSyncing ? (
                      <button
                        type="button"
                        onClick={onCancelBulkCloudSync}
                        className="w-full py-2 rounded-full bg-amber-600/80 text-white font-bold cursor-pointer"
                      >
                        ⏸ Tạm Dừng (Các mẫu đã xong vẫn được giữ nguyên)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartBulkCloudSync}
                        className="w-full py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                      >
                        ☁️ Tự Động Đẩy Toàn Bộ (
                        {localUnsyncedCount + (hasUnsyncedPollVideos ? 1 : 0)}) Lên
                        Đám Mây
                      </button>
                    )}
                  </div>
                )}

                {cloudinaryConfigured &&
                  (otherCloudSampleCount > 0 || hasOtherCloudPollVideos) && (
                    <div className="rounded-2xl p-3 bg-sky-950/55 border border-sky-400/40 space-y-2.5">
                      <p className="font-bold text-sky-200">
                        ⚡ Tự Động Nhận Diện &amp; Thay Hàng Loạt Video Sang Cloud Mới (
                        {settings.cloudinaryCloudName})
                      </p>
                      <p className="text-[11px] text-slate-200 leading-relaxed">
                        Còn <strong>{otherCloudSampleCount}</strong> mẫu đang ở
                        Cloud cũ (giữ nguyên tên, giá &amp; kho code tự động). Nếu
                        Cloud cũ đã bị khoá vượt hạn mức, bạn <strong>không cần tìm từng video</strong>:
                      </p>
                      <div className="rounded-xl p-2 bg-emerald-950/60 border border-emerald-400/35 text-[11px] text-emerald-100 leading-relaxed">
                        📱 <strong>Mẹo iPhone siêu nhanh:</strong> Bấm nút xanh lá
                        dưới &rarr; <strong>Thư viện ảnh</strong> &rarr; bấm tab{' '}
                        <strong>Bộ sưu tập / Video</strong> (tự ẩn sạch mọi bức ảnh,
                        chỉ hiện video) &rarr; dùng tay <strong>vuốt chọn 1 lúc 50–100 video</strong>{' '}
                        (lẫn video cá nhân khác cũng không sao, web tự nhận diện đúng
                        tên + độ dài mẫu để ghép và tự bỏ qua video thừa!).
                      </div>
                      {bulkSyncing && bulkSyncProgress && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-sky-200">
                            <span className="truncate">
                              {bulkSyncProgress.label}
                            </span>
                            <span className="shrink-0 font-mono">
                              {bulkSyncProgress.current}/{bulkSyncProgress.total}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 transition-all duration-300"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (bulkSyncProgress.current /
                                      Math.max(1, bulkSyncProgress.total)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      {bulkSyncing ? (
                        <button
                          type="button"
                          onClick={onCancelBulkCloudSync}
                          className="w-full py-2 rounded-full bg-amber-600/80 text-white font-bold cursor-pointer"
                        >
                          ⏸ Tạm Dừng (Các mẫu đã chuyển xong vẫn giữ nguyên)
                        </button>
                      ) : (
                        <div className="space-y-1.5">
                          {otherCloudSampleCount > 0 && (
                            <label className="block w-full py-2.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-center font-bold cursor-pointer shadow-lg">
                              ⚡ Chọn Nhiều Video Từ Album — Tự Ghép Đúng Mẫu (
                              {otherCloudSampleCount} mẫu)
                              <input
                                type="file"
                                accept="video/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  const picked = Array.from(
                                    e.target.files || []
                                  );
                                  e.target.value = '';
                                  if (picked.length > 0) {
                                    onBatchAutoMatchAlbumVideos(picked);
                                  }
                                }}
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            onClick={onStartCloudToCloudMigration}
                            className="w-full py-2 rounded-full bg-sky-700/80 hover:bg-sky-600 text-sky-100 text-[11px] font-semibold cursor-pointer"
                          >
                            🔄 Hoặc thử sao chép trực tiếp từ Cloud cũ (nếu Cloud cũ còn mở)
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                <BulkQrRecoveryPanel
                  activeCloudName={settings.cloudinaryCloudName || ''}
                  cloudinaryConfigured={cloudinaryConfigured}
                  samples={samples}
                  samplesNeedingQr={samplesNeedingQr}
                  scanningQrBatch={scanningQrBatch}
                  uploadingQrBatch={uploadingQrBatch}
                  qrBatchProgress={qrBatchProgress}
                  stagedRows={stagedQrRows}
                  skippedNonQrCount={skippedNonQrCount}
                  skippedDuplicateCount={skippedDuplicateQrCount}
                  onPickBatchQrFiles={onPickBatchQrFiles}
                  onChangeRowSample={onChangeStagedQrRowSample}
                  onRemoveStagedRow={onRemoveStagedQrRow}
                  onAutoFillOrder={onAutoFillStagedQrOrder}
                  onConfirmUploadStagedQrs={onConfirmUploadStagedQrs}
                  onClearStagedQrs={onClearStagedQrs}
                  onCancelQrBatch={onCancelQrBatch}
                  onOpenCloudinarySettings={() => setStudioTab('settings')}
                />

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

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setManageFilter('all')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                      manageFilter === 'all'
                        ? theme.pillActive
                        : 'bg-black/35 border-white/10 text-slate-300'
                    }`}
                  >
                    Tất cả ({samples.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageFilter('need_qr')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                      manageFilter === 'need_qr'
                        ? 'bg-purple-600 border-purple-300 text-white'
                        : samplesNeedingQr.length > 0
                        ? 'bg-purple-950/55 border-purple-400/40 text-purple-100'
                        : 'bg-black/35 border-white/10 text-slate-300'
                    }`}
                  >
                    📷 Cần up lại QR ({samplesNeedingQr.length})
                  </button>
                  {otherCloudSampleCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setManageFilter('old_video')}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer ${
                        manageFilter === 'old_video'
                          ? 'bg-amber-600 border-amber-300 text-white'
                          : 'bg-amber-950/55 border-amber-400/40 text-amber-100'
                      }`}
                    >
                      ⚠️ Video Cloud cũ ({otherCloudSampleCount})
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Tìm mẫu trong kho để cập nhật giá hoặc thay QR"
                    value={manageQuery}
                    onChange={(e) => setManageQuery(e.target.value)}
                    placeholder="Tìm nhanh mã #S74 hoặc tên skill để đổi giá / thay QR..."
                    className={`w-full rounded-full pl-8 pr-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none border ${theme.subCardBg}`}
                  />
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                  {filteredManageSamples.length === 0 ? (
                    <div
                      className={`rounded-2xl p-4 text-center text-slate-400 border ${theme.subCardBg}`}
                    >
                      Không có mẫu nào trong bộ lọc này.
                    </div>
                  ) : null}
                  {filteredManageSamples.map((s) => {
                    const currentPriceStr =
                      s.price && s.price > 0 ? String(Math.floor(s.price)) : '';
                    const draftVal =
                      priceDrafts[s.id] !== undefined
                        ? priceDrafts[s.id]
                        : currentPriceStr;
                    const isDirty =
                      sanitizeSamplePrice(draftVal) !==
                      sanitizeSamplePrice(s.price);
                    const isSavingPrice = savingPriceId === s.id;

                    const isOnOldCloud = Boolean(
                      cloudinaryConfigured &&
                        s.videoUrl &&
                        isCloudinaryUrlOnDifferentCloud(
                          s.videoUrl,
                          settings.cloudinaryCloudName
                        )
                    );
                    const qrStatus = getSampleQrCloudStatus(
                      s,
                      vaultBySampleId[s.id],
                      settings.cloudinaryCloudName
                    );
                    const isReplacingThisVideo = replacingVideoId === s.id;
                    const isReplacingThisQr = replacingQrId === s.id;

                    return (
                      <div
                        key={s.id}
                        className={`rounded-2xl p-3 border space-y-2 ${theme.subCardBg}`}
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-white text-xs leading-snug break-words">
                            <span className="text-[#fde68a] font-mono">
                              {s.code}
                            </span>{' '}
                            • {s.title}
                          </p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>
                              {s.category} •{' '}
                              {s.codeType === 'none'
                                ? 'Chỉ trưng bày'
                                : s.codeType === 'vip_locked'
                                ? '🔒 VIP'
                                : '🎲 Có code'}
                            </span>
                            <span>•</span>
                            {isOnOldCloud ? (
                              <span className="text-amber-300 font-semibold">
                                ⚠️ Video cũ
                              </span>
                            ) : s.videoUrl ? (
                              <span className="text-emerald-300 font-semibold">
                                ✓ Video mới
                              </span>
                            ) : (
                              <span>
                                {s.isCloudSynced ? '☁️ Đám mây' : '📱 Cục bộ'}
                              </span>
                            )}
                            <span>•</span>
                            {qrStatus.state === 'old_cloud' ? (
                              <span className="text-amber-300 font-semibold">
                                ⚠️ QR Cloud cũ ({qrStatus.qrCount})
                              </span>
                            ) : qrStatus.state === 'missing_qr' ? (
                              <span className="text-rose-300 font-semibold">
                                ⚠️ Chưa có QR
                              </span>
                            ) : qrStatus.state === 'ready' ? (
                              <span className="text-emerald-300 font-semibold">
                                ✓ QR mới ({qrStatus.qrCount})
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                Không kèm QR
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <label
                              aria-label={`Thay ảnh mã QR nhanh cho mẫu ${s.code}`}
                              className={`px-3 h-8 rounded-full text-[10px] font-bold inline-flex items-center gap-1 transition ${
                                isReplacingThisQr
                                  ? 'bg-purple-600/40 text-purple-100 opacity-75 cursor-wait'
                                  : qrStatus.needsQrRecovery
                                  ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer shadow'
                                  : 'bg-white/10 hover:bg-white/20 text-purple-200 cursor-pointer'
                              }`}
                            >
                              <span>
                                {isReplacingThisQr ? 'Đang tải...' : '📷 Thay QR'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={Boolean(replacingQrId)}
                                onChange={(e) => {
                                  const picked = Array.from(e.target.files || []);
                                  e.target.value = '';
                                  if (picked.length > 0) {
                                    void onQuickReplaceSampleQr(s, picked);
                                  }
                                }}
                                className="hidden"
                              />
                            </label>
                            <label
                              aria-label={`Thay video nhanh cho mẫu ${s.code}`}
                              className={`px-3 h-8 rounded-full text-[10px] font-bold inline-flex items-center gap-1 transition ${
                                isReplacingThisVideo
                                  ? 'bg-amber-600/40 text-amber-100 opacity-75 cursor-wait'
                                  : isOnOldCloud
                                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow'
                                  : 'bg-white/10 hover:bg-white/20 text-sky-200 cursor-pointer'
                              }`}
                            >
                              <Upload className="w-3 h-3" />
                              <span>
                                {isReplacingThisVideo
                                  ? 'Đang tải...'
                                  : 'Thay video'}
                              </span>
                              <input
                                type="file"
                                accept="video/*"
                                disabled={Boolean(replacingVideoId)}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) {
                                    void onQuickReplaceSampleVideo(s, f);
                                  }
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Sửa mẫu ${s.code}`}
                              onClick={() => onStartEditSample(s)}
                              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-amber-200 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Xoá mẫu ${s.code}`}
                              onClick={() => onDeleteSample(s)}
                              className="w-8 h-8 rounded-full bg-rose-500/20 hover:bg-rose-500/30 flex items-center justify-center text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Cập nhật giá tiền nhanh cho từng skill */}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                          <span className="text-[11px] text-[#fde68a] font-semibold shrink-0">
                            💰 Giá: {formatSamplePrice(s.price)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center rounded-full bg-black/45 border border-white/15 px-2.5 py-1">
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                inputMode="numeric"
                                aria-label={`Giá tiền skill ${s.code} (nghìn đồng)`}
                                value={draftVal}
                                onChange={(e) =>
                                  setPriceDrafts((prev) => ({
                                    ...prev,
                                    [s.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSaveInlinePrice(s);
                                  }
                                }}
                                placeholder="5~7"
                                className="w-12 bg-transparent text-white text-[11px] font-semibold text-right outline-none"
                              />
                              <span className="text-[10px] text-[#fde68a] font-bold ml-0.5">
                                k
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={isSavingPrice}
                              aria-label={`Lưu giá ${s.code}`}
                              onClick={() => void handleSaveInlinePrice(s)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                                isDirty
                                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  : 'bg-white/10 hover:bg-white/20 text-slate-200'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              <span>{isSavingPrice ? '...' : 'Lưu giá'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB SỰ KIỆN */}
            {studioTab === 'event' && (
              <AdminEventTabPanel
                theme={theme}
                activeEvent={activeEvent}
                nowMs={eventNowMs}
                draft={eventDraft}
                setDraft={setEventDraft}
                pendingEventQrCount={pendingEventQrCount}
                onPickEventQrFiles={onPickEventQrFiles}
                samples={samples}
                vaultBySampleId={vaultBySampleId}
                cloudinaryConfigured={cloudinaryConfigured}
                savingEvent={savingEvent}
                togglingEvent={togglingEvent}
                eventFormError={eventFormError}
                onQuickToggleEventEnabled={onQuickToggleEventEnabled}
                onSaveEvent={onSaveEvent}
              />
            )}

            {/* TAB 3: VOTE SKILL */}
            {studioTab === 'poll' && (
              <div className="space-y-3 text-xs">
                <div
                  className={`rounded-2xl p-3 border flex items-center justify-between gap-3 ${
                    pollEnabled
                      ? 'bg-emerald-950/50 border-emerald-400/40'
                      : 'bg-slate-900/75 border-white/15'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`font-bold text-xs ${
                        pollEnabled ? 'text-emerald-200' : 'text-slate-200'
                      }`}
                    >
                      {pollEnabled
                        ? '🟢 Đài Bình Chọn: Đang bật trên trang chủ'
                        : '⚪ Đài Bình Chọn: Đang tắt (đã ẩn khỏi trang chủ)'}
                    </p>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {pollEnabled
                        ? 'Tắt đi thì toàn bộ mục bình chọn sẽ biến mất khỏi trang chủ (số phiếu & video vẫn được giữ nguyên).'
                        : 'Đài bình chọn hiện không hiển thị với khách. Bấm Bật lại bất cứ lúc nào để mở lại trên trang chủ.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pollEnabled}
                    disabled={togglingPollEnabled}
                    onClick={() => onTogglePollEnabled(!pollEnabled)}
                    className={`px-4 py-2 rounded-full font-bold text-xs shrink-0 transition cursor-pointer disabled:opacity-50 ${
                      pollEnabled
                        ? 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-300/40'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/50 shadow-lg'
                    }`}
                  >
                    {togglingPollEnabled
                      ? 'Đang lưu...'
                      : pollEnabled
                      ? 'Tắt Đài'
                      : 'Bật Đài'}
                  </button>
                </div>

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
                    <input
                      type="url"
                      aria-label="Link video .mp4 Skill 1"
                      value={pollLeftVideoUrlDraft}
                      onChange={(e) => setPollLeftVideoUrlDraft(e.target.value)}
                      placeholder="Link .mp4 (đồng bộ mọi khách)..."
                      className="w-full rounded-full px-3 py-1.5 bg-black/40 border border-white/10 text-white outline-none text-[11px]"
                    />
                    <label className="block rounded-xl border border-dashed border-[#e6be70]/50 bg-black/30 p-2.5 text-center cursor-pointer hover:bg-black/50">
                      <Upload className="w-4 h-4 mx-auto text-[#e6be70] mb-1" />
                      <span className="text-[11px] text-slate-200">
                        Hoặc chọn từ Album
                      </span>
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => onPickPollAlbumVideo('left', e)}
                        className="hidden"
                      />
                    </label>
                    {(leftPollPreviewUrl ||
                      pollLeftVideoUrlDraft.trim() ||
                      pollVideoUrls.left) && (
                      <AdminVideoPreview
                        blobPreviewUrl={leftPollPreviewUrl}
                        externalVideoUrl={
                          pollLeftVideoUrlDraft.trim() || pollVideoUrls.left
                        }
                        label={pollLeftNameDraft.trim() || 'Video Mẫu 1'}
                        className="w-full rounded-xl"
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
                    <input
                      type="url"
                      aria-label="Link video .mp4 Skill 2"
                      value={pollRightVideoUrlDraft}
                      onChange={(e) => setPollRightVideoUrlDraft(e.target.value)}
                      placeholder="Link .mp4 (đồng bộ mọi khách)..."
                      className="w-full rounded-full px-3 py-1.5 bg-black/40 border border-white/10 text-white outline-none text-[11px]"
                    />
                    <label className="block rounded-xl border border-dashed border-sky-300/50 bg-black/30 p-2.5 text-center cursor-pointer hover:bg-black/50">
                      <Upload className="w-4 h-4 mx-auto text-sky-300 mb-1" />
                      <span className="text-[11px] text-slate-200">
                        Hoặc chọn từ Album
                      </span>
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => onPickPollAlbumVideo('right', e)}
                        className="hidden"
                      />
                    </label>
                    {(rightPollPreviewUrl ||
                      pollRightVideoUrlDraft.trim() ||
                      pollVideoUrls.right) && (
                      <AdminVideoPreview
                        blobPreviewUrl={rightPollPreviewUrl}
                        externalVideoUrl={
                          pollRightVideoUrlDraft.trim() || pollVideoUrls.right
                        }
                        label={pollRightNameDraft.trim() || 'Video Mẫu 2'}
                        className="w-full rounded-xl"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingPoll}
                    onClick={() => onSavePollConfig(false)}
                    className="py-2.5 rounded-full bg-white/10 hover:bg-white/20 font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    {savingPoll ? '⏳ Đang tải lên...' : 'Lưu Giữ Số Phiếu'}
                  </button>
                  <button
                    type="button"
                    disabled={savingPoll}
                    onClick={() => onSavePollConfig(true)}
                    className={`py-2.5 rounded-full font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 ${theme.primaryBtn}`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {savingPoll
                        ? 'Đang đồng bộ...'
                        : 'Mở Kỳ Vote Mới (0-0)'}
                    </span>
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
                      ? '⏳ Đang tải & lưu nhạc...'
                      : '+ Lưu Vào Danh Sách Góc Nhạc'}
                  </button>
                </form>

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
              <div className="space-y-2.5 text-xs max-h-[60vh] overflow-y-auto pr-0.5">
                {ordersInbox.length === 0 ? (
                  <div
                    className={`rounded-2xl p-6 text-center text-slate-400 border ${theme.subCardBg}`}
                  >
                    Chưa có đơn Thĩnh Mẫu nào gửi về.
                  </div>
                ) : selectedOrder ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderKey(null)}
                        className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Danh sách đơn</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xoá đơn ${selectedOrder.ticketId}`}
                        onClick={() => {
                          onDeleteOrder(selectedOrder);
                          setSelectedOrderKey(null);
                        }}
                        className="px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xoá đơn</span>
                      </button>
                    </div>

                    {/* THÔNG TIN CHUNG ĐƠN HÀNG */}
                    <div
                      className={`rounded-2xl p-3.5 border border-[#e6be70]/50 space-y-2 ${theme.subCardBg}`}
                    >
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-white/10">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-mono font-bold text-sm text-[#fde68a]">
                              {selectedOrder.ticketId}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                selectedOrder.status === 'completed'
                                  ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/40'
                                  : selectedOrder.status === 'cancelled'
                                  ? 'bg-rose-600/30 text-rose-200 border border-rose-400/40'
                                  : 'bg-amber-600/25 text-amber-200 border border-amber-400/40'
                              }`}
                            >
                              {selectedOrder.status === 'completed'
                                ? '✓ Đã giao / Đã TT'
                                : selectedOrder.status === 'cancelled'
                                ? '🚫 Đã từ chối (ZaloPay)'
                                : '⏳ Chờ thanh toán'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {selectedOrder.date}
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-[#2a1019] border border-[#e6be70]/60 text-sm font-bold text-[#fde68a] shrink-0">
                          {selectedOrder.amountVnd && selectedOrder.amountVnd >= 1000
                            ? formatVnd(selectedOrder.amountVnd)
                            : `~${selectedOrder.priceDisplay}`}
                        </span>
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <p className="text-white">
                          <span className="text-slate-400">Khách hàng:</span>{' '}
                          <strong>{selectedOrder.client}</strong>
                        </p>
                        <p className="text-[#fde68a] break-all">
                          <span className="text-slate-400">Liên kết TikTok:</span>{' '}
                          {/^https?:\/\//i.test(selectedOrder.contact) ? (
                            <a
                              href={selectedOrder.contact}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold underline hover:text-amber-200"
                            >
                              {selectedOrder.contact}
                            </a>
                          ) : (
                            <strong>{selectedOrder.contact}</strong>
                          )}
                        </p>
                        <p className="text-sky-200">
                          <span className="text-slate-400">Hạng mục:</span>{' '}
                          {selectedOrder.serviceName} (x{selectedOrder.qty}) •{' '}
                          {selectedOrder.vibe} • {selectedOrder.aspect}
                        </p>
                        {selectedOrder.needPrivacy && (
                          <p className="inline-block px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-semibold">
                            🔒 Đã cộng +10.000đ Phí Privacy chống leak
                          </p>
                        )}
                      </div>
                    </div>

                    {/* THÔNG TIN CHUYỂN KHOẢN CỦA KHÁCH */}
                    <div
                      className={`rounded-2xl p-3.5 border border-emerald-400/35 space-y-2.5 ${theme.subCardBg}`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="font-bold text-emerald-200 text-xs">
                          💳 Thông Tin Chuyển Khoản Của Khách
                        </h4>
                        {selectedOrder.paidAmountVnd &&
                        selectedOrder.paidAmountVnd > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-600/30 border border-emerald-400/45 text-[10px] font-bold text-emerald-100">
                            Thực nhận: {formatVnd(selectedOrder.paidAmountVnd)}
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1.5 text-[11px] rounded-xl p-2.5 bg-black/40 border border-white/10">
                        <p className="text-white break-words">
                          <span className="text-slate-400">
                            Khách khai báo TK chuyển:
                          </span>{' '}
                          <strong className="text-[#fde68a]">
                            {selectedOrder.payerTransferInfo ||
                              'Chưa điền (đơn cũ)'}
                          </strong>
                        </p>
                        {selectedOrder.paymentCode && (
                          <p className="text-white">
                            <span className="text-slate-400">
                              Mã nội dung CK:
                            </span>{' '}
                            <strong className="font-mono text-emerald-200">
                              {selectedOrder.paymentCode}
                            </strong>
                          </p>
                        )}
                        {(selectedOrder.transferMethod ||
                          selectedOrder.transferGateway) && (
                          <p className="text-slate-200">
                            <span className="text-slate-400">
                              Hình thức / Ngân hàng nhận:
                            </span>{' '}
                            <strong>
                              {[
                                selectedOrder.transferMethod,
                                selectedOrder.transferGateway,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </strong>
                          </p>
                        )}
                        {selectedOrder.transferDate && (
                          <p className="text-slate-200">
                            <span className="text-slate-400">
                              Thời gian CK:
                            </span>{' '}
                            <strong>{selectedOrder.transferDate}</strong>
                          </p>
                        )}
                        {selectedOrder.transferRef && (
                          <p className="text-slate-200 break-all">
                            <span className="text-slate-400">
                              Mã giao dịch / tham chiếu:
                            </span>{' '}
                            <strong className="font-mono text-sky-200">
                              {selectedOrder.transferRef}
                            </strong>
                          </p>
                        )}
                        {selectedOrder.transferContent && (
                          <div className="pt-1 space-y-1">
                            <p className="text-[10px] text-slate-400">
                              Nội dung CK sao kê ngân hàng:
                            </p>
                            <p className="font-mono text-[10px] text-emerald-100 bg-black/55 border border-emerald-400/25 rounded-lg p-2 break-words whitespace-pre-wrap">
                              {selectedOrder.transferContent}
                            </p>
                          </div>
                        )}
                        {selectedOrder.transferDescription &&
                          selectedOrder.transferDescription !==
                            selectedOrder.transferContent && (
                            <div className="pt-1 space-y-1">
                              <p className="text-[10px] text-slate-400">
                                Mô tả chi tiết từ ngân hàng:
                              </p>
                              <p className="font-mono text-[10px] text-slate-200 bg-black/45 border border-white/10 rounded-lg p-2 break-words whitespace-pre-wrap">
                                {selectedOrder.transferDescription}
                              </p>
                            </div>
                          )}
                        {!selectedOrder.transferContent &&
                          !selectedOrder.transferRef &&
                          (!selectedOrder.paidAmountVnd ||
                            selectedOrder.paidAmountVnd <= 0) && (
                            <p className="text-[10px] text-slate-400 italic">
                              Chưa có giao dịch ngân hàng tự động ghi nhận vào
                              đơn này.
                            </p>
                          )}
                      </div>

                      {selectedOrder.paymentSessionId && (
                        <div className="flex items-center gap-2 flex-wrap">
                          {selectedOrder.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={
                                confirmingOrderId ===
                                (selectedOrder.id || selectedOrder.ticketId)
                              }
                              onClick={() =>
                                void onConfirmOrderPayment(selectedOrder)
                              }
                              className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer transition"
                            >
                              {confirmingOrderId ===
                              (selectedOrder.id || selectedOrder.ticketId)
                                ? '⏳ Đang xử lý...'
                                : '✓ Xác nhận đã nhận tiền — Mở code ngay'}
                            </button>
                          )}
                          {selectedOrder.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={
                                confirmingOrderId ===
                                (selectedOrder.id || selectedOrder.ticketId)
                              }
                              onClick={() =>
                                void onRejectOrderZaloPay(selectedOrder)
                              }
                              className="px-3 py-1.5 rounded-full bg-rose-700/85 hover:bg-rose-600 text-white font-bold text-[11px] cursor-pointer transition border border-rose-400/40"
                            >
                              🚫 Từ chối: Khách dùng ZaloPay
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* DANH SÁCH CÁC SKILL KHÁCH ĐÃ CHỌN */}
                    <div
                      className={`rounded-2xl p-3.5 border border-[#e6be70]/40 space-y-2.5 ${theme.subCardBg}`}
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-[#fde68a] text-xs">
                          🦋 Các Skill Khách Đã Chọn ({selectedOrderSkills.length}{' '}
                          mẫu)
                        </h4>
                      </div>

                      {selectedOrderSkills.length === 0 ? (
                        <p className="text-[11px] text-slate-400 italic">
                          Đơn này không đính kèm mã skill trưng bày.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedOrderSkills.map((item, idx) => (
                            <div
                              key={`${item.rawLabel}_${idx}`}
                              className="rounded-xl p-2 bg-black/40 border border-white/10 flex items-center gap-2.5"
                            >
                              <div className="relative w-10 h-14 rounded-lg bg-[#2a1019] border border-[#e6be70]/40 flex items-center justify-center text-[10px] font-mono font-bold text-[#fde68a] shrink-0 overflow-hidden">
                                <span>{item.code}</span>
                                {item.sample?.thumbUrl && (
                                  <img
                                    src={item.sample.thumbUrl}
                                    alt=""
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="absolute inset-0 w-full h-full object-cover bg-black"
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="font-bold text-[#fff7e8] text-xs truncate">
                                  <span className="font-mono text-[#fde68a] mr-1">
                                    {item.code}
                                  </span>
                                  {item.title}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {item.sample
                                    ? `${item.sample.category} • ${item.sample.duration}s • ${item.sample.aspect}`
                                    : 'Mẫu theo mã khách chọn'}
                                </p>
                              </div>
                              <span className="px-2.5 py-1 rounded-full bg-[#2a1019] border border-[#e6be70]/50 text-[11px] font-bold text-[#fde68a] shrink-0">
                                {item.priceLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* GHI CHÚ / YÊU CẦU */}
                    <div
                      className={`rounded-2xl p-3 border space-y-1 ${theme.subCardBg}`}
                    >
                      <p className="text-[11px] font-semibold text-slate-300">
                        📝 Ghi chú & Yêu cầu:
                      </p>
                      <p className="text-[11px] text-slate-200 bg-black/35 p-2.5 rounded-xl whitespace-pre-wrap leading-relaxed">
                        {selectedOrder.idea}
                      </p>
                    </div>
                  </div>
                ) : (
                  ordersInbox.map((ord) => {
                    const ordKey = ord.id || ord.ticketId;
                    const skillCount = Array.isArray(ord.codes)
                      ? ord.codes.length
                      : 0;
                    return (
                      <div
                        key={ordKey}
                        className={`rounded-2xl border overflow-hidden transition hover:border-[#e6be70]/60 ${theme.subCardBg}`}
                      >
                        <div className="flex items-stretch">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderKey(ordKey)}
                            aria-label={`Xem chi tiết đơn ${ord.ticketId}`}
                            className="flex-1 text-left p-3 space-y-1.5 cursor-pointer hover:bg-white/5 transition min-w-0"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-[#fde68a] truncate">
                                {ord.ticketId} •{' '}
                                {ord.amountVnd && ord.amountVnd >= 1000
                                  ? formatVnd(ord.amountVnd)
                                  : `~${ord.priceDisplay}`}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {ord.paymentCode && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                      ord.status === 'completed'
                                        ? 'bg-emerald-600/30 text-emerald-200'
                                        : ord.status === 'cancelled'
                                        ? 'bg-rose-600/30 text-rose-200'
                                        : 'bg-amber-600/25 text-amber-200'
                                    }`}
                                  >
                                    {ord.status === 'completed'
                                      ? '✓ Đã mở'
                                      : ord.status === 'cancelled'
                                      ? '🚫 ZaloPay'
                                      : ord.paymentCode}
                                  </span>
                                )}
                                <ChevronRight className="w-3.5 h-3.5 text-[#fde68a]" />
                              </div>
                            </div>
                            <p className="font-semibold text-white truncate">
                              {ord.client} •{' '}
                              <span className="text-[#fde68a]">
                                {ord.contact}
                              </span>
                            </p>
                            <p className="text-[11px] text-sky-200 truncate">
                              {ord.serviceName} (x{ord.qty}) • {ord.vibe}
                            </p>
                            {(ord.payerTransferInfo ||
                              (ord.paidAmountVnd && ord.paidAmountVnd > 0)) && (
                              <p className="text-[10px] text-emerald-200 truncate">
                                💳{' '}
                                {ord.payerTransferInfo || 'Đã ghi nhận CK'}
                                {ord.paidAmountVnd && ord.paidAmountVnd > 0
                                  ? ` • ✓ Thực nhận ${formatVnd(ord.paidAmountVnd)}`
                                  : ''}
                              </p>
                            )}
                            {skillCount > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {ord.codes.slice(0, 3).map((c, idx) => (
                                  <span
                                    key={`${c}_${idx}`}
                                    className="px-2 py-0.5 rounded-full bg-[#2a1019] border border-[#e6be70]/40 text-[10px] text-[#fde68a] max-w-[180px] truncate"
                                  >
                                    🦋 {c}
                                  </span>
                                ))}
                                {skillCount > 3 && (
                                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-slate-200">
                                    +{skillCount - 3} skill nữa
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                          <div className="flex items-center pr-2.5 pl-1 border-l border-white/10">
                            <button
                              type="button"
                              aria-label={`Xoá đơn ${ord.ticketId}`}
                              onClick={() => onDeleteOrder(ord)}
                              className="w-8 h-8 rounded-full bg-rose-500/15 hover:bg-rose-500/30 flex items-center justify-center text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 6: TUỲ CHỈNH */}
            {studioTab === 'settings' && (
              <form
                onSubmit={onSaveSystemSettings}
                className="space-y-2.5 text-xs"
              >
                {/* CẤU HÌNH THANH TOÁN VIETQR & SEPAY TỰ ĐỘNG */}
                <div className="rounded-2xl p-3 bg-amber-950/35 border border-[#e6be70]/45 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#fde68a]">
                      🏦 Thanh Toán Tự Động VietQR &amp; SePay
                    </span>
                    {isBankPaymentConfigured(settingsDraft) && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 font-semibold">
                        ✓ Đã bật QR
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Điền thông tin tài khoản ngân hàng nhận tiền (chỉ gồm STK công
                    khai — không dán API Key vào đây). Web sẽ tự cộng đúng giá đã nhập
                    trên từng skill để sinh mã VietQR kèm nội dung{' '}
                    <strong className="font-mono">VDC...</strong> cho khách.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="admin-bank-code"
                        className="block text-amber-100 mb-1"
                      >
                        Ngân hàng nhận tiền:
                      </label>
                      <select
                        id="admin-bank-code"
                        value={settingsDraft.bankCode || ''}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            bankCode: e.target.value,
                          }))
                        }
                        className="w-full rounded-full px-3 py-1.5 bg-black/50 text-white border border-[#e6be70]/35 outline-none"
                      >
                        <option value="" className="bg-slate-900">
                          — Chọn ngân hàng —
                        </option>
                        {VIETNAM_BANKS.map((b) => (
                          <option
                            key={b.code}
                            value={b.code}
                            className="bg-slate-900"
                          >
                            {b.name} ({b.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="admin-bank-acc-no"
                        className="block text-amber-100 mb-1"
                      >
                        Số tài khoản:
                      </label>
                      <input
                        id="admin-bank-acc-no"
                        type="text"
                        inputMode="numeric"
                        value={settingsDraft.bankAccountNo || ''}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            bankAccountNo: e.target.value,
                          }))
                        }
                        placeholder="VD: 0123456789"
                        className="w-full rounded-full px-3 py-1.5 bg-black/50 text-white border border-[#e6be70]/35 outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label
                        htmlFor="admin-bank-acc-name"
                        className="block text-amber-100 mb-1"
                      >
                        Tên chủ tài khoản (không dấu):
                      </label>
                      <input
                        id="admin-bank-acc-name"
                        type="text"
                        value={settingsDraft.bankAccountName || ''}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            bankAccountName: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="VD: NGUYEN VAN A"
                        className="w-full rounded-full px-3 py-1.5 bg-black/50 text-white border border-[#e6be70]/35 outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-expanded={showSepayGuide}
                    onClick={() => setShowSepayGuide((v) => !v)}
                    className="w-full py-1.5 px-3 rounded-xl bg-black/40 hover:bg-black/55 border border-[#e6be70]/30 text-[#fde68a] text-[11px] font-semibold text-left flex items-center justify-between cursor-pointer"
                  >
                    <span>
                      📖 Hướng dẫn 4 bước nối SePay + Cloudflare Worker (tự mở code)
                    </span>
                    <span>{showSepayGuide ? '▲' : '▼'}</span>
                  </button>

                  {showSepayGuide && (
                    <div className="rounded-xl p-3 bg-black/55 border border-white/10 text-[11px] text-slate-200 space-y-1.5 leading-relaxed">
                      <p>
                        <strong className="text-[#fde68a]">Bước 1:</strong> Tạo tài
                        khoản miễn phí tại <strong>my.sepay.vn</strong> và liên kết
                        ngân hàng ở trên.
                      </p>
                      <p>
                        <strong className="text-[#fde68a]">Bước 2:</strong> Tải khoá
                        Firebase Service Account (JSON) trong Firebase Console -&gt;
                        Service Accounts.
                      </p>
                      <p>
                        <strong className="text-[#fde68a]">Bước 3:</strong> Tạo
                        Cloudflare Worker miễn phí, dán file{' '}
                        <code className="text-emerald-300">
                          cloudflare-worker/sepay-webhook.js
                        </code>{' '}
                        và đặt 3 Secret: <code className="text-sky-200">SEPAY_WEBHOOK_API_KEY</code>,{' '}
                        <code className="text-sky-200">FIREBASE_CLIENT_EMAIL</code>,{' '}
                        <code className="text-sky-200">FIREBASE_PRIVATE_KEY</code> cùng
                        Project ID <code className="text-amber-200">gen-lang-client-0435351120</code>{' '}
                        &amp; DB ID{' '}
                        <code className="text-amber-200 break-all">
                          ai-studio-vnipcctngnhluqua-607c5916-cac1-4396-8d95-7906cfb7818d
                        </code>
                        .
                      </p>
                      <p>
                        <strong className="text-[#fde68a]">Bước 4:</strong> Vào SePay
                        -&gt; Webhooks -&gt; dán URL Worker + chọn{' '}
                        <strong>Kiểu chứng thực: API Key</strong> trùng với Secret ở
                        Bước 3. (Chi tiết từng bước có sẵn trong{' '}
                        <code className="text-emerald-300">
                          cloudflare-worker/README.md
                        </code>
                        ).
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl p-3 bg-emerald-950/45 border border-emerald-400/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-200">
                      ☁️ Kho Video Đám Mây (Cloudinary Miễn Phí)
                    </span>
                    {cloudinaryConfigured && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 font-semibold">
                        ✓ Đã kết nối
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Điền 2 ô này 1 lần duy nhất để chọn video từ Album iPhone là
                    tự động tải lên mây (không cần dán link tay) và bật nút đẩy
                    toàn bộ mẫu cũ lên mây.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="admin-cloudinary-cloud"
                        className="block text-emerald-100 mb-1"
                      >
                        Cloud Name:
                      </label>
                      <input
                        id="admin-cloudinary-cloud"
                        type="text"
                        value={settingsDraft.cloudinaryCloudName || ''}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            cloudinaryCloudName: e.target.value,
                          }))
                        }
                        placeholder="VD: dxyz123abc"
                        className="w-full rounded-full px-3 py-1.5 bg-black/45 text-white border border-emerald-400/30 outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="admin-cloudinary-preset"
                        className="block text-emerald-100 mb-1"
                      >
                        Upload Preset (Unsigned):
                      </label>
                      <input
                        id="admin-cloudinary-preset"
                        type="text"
                        value={settingsDraft.cloudinaryUploadPreset || ''}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            cloudinaryUploadPreset: e.target.value,
                          }))
                        }
                        placeholder="VD: van_diep_cac"
                        className="w-full rounded-full px-3 py-1.5 bg-black/45 text-white border border-emerald-400/30 outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl p-2.5 bg-black/40 border border-emerald-400/25 text-[11px] text-slate-200 space-y-1.5 leading-relaxed">
                    <p>
                      💡 <strong className="text-emerald-200">Đổi Cloud mới KHÔNG mất video cũ:</strong>{' '}
                      Mỗi mẫu cũ đã lưu sẵn link riêng trên Firebase. Khi bạn tạo tài
                      khoản Cloudinary mới, điền <strong>Cloud Name</strong> +{' '}
                      <strong>Upload Preset (Unsigned)</strong> mới rồi bấm{' '}
                      <strong>Lưu Toàn Bộ Tuỳ Chỉnh</strong>, video cũ vẫn giữ nguyên,
                      còn video đăng mới sẽ tải lên Cloud mới.
                    </p>
                    {(settingsDraft.cloudinaryCloudName || '').trim() !==
                      (settings.cloudinaryCloudName || '').trim() &&
                      (settingsDraft.cloudinaryCloudName || '').trim().length >
                        0 && (
                        <p className="text-amber-200 font-semibold">
                          👉 Bấm nút &ldquo;✓ Lưu Toàn Bộ Tuỳ Chỉnh&rdquo; ở cuối
                          trang trước để lưu Cloud Name mới, sau đó nút sao chép
                          tự động video từ Cloud cũ sang Cloud mới sẽ hiện ngay
                          bên dưới!
                        </p>
                      )}
                  </div>

                  {cloudinaryConfigured &&
                    (settingsDraft.cloudinaryCloudName || '').trim() ===
                      (settings.cloudinaryCloudName || '').trim() &&
                    (otherCloudSampleCount > 0 || hasOtherCloudPollVideos) && (
                      <div className="rounded-xl p-2.5 bg-sky-950/60 border border-sky-400/40 space-y-2">
                        <p className="text-[11px] text-sky-100 leading-relaxed">
                          ⚡ Phát hiện <strong>{otherCloudSampleCount}</strong>{' '}
                          mẫu{hasOtherCloudPollVideos ? ' + video Vote Skill' : ''}{' '}
                          ở Cloud cũ. Nếu Cloud cũ đã bị khoá vượt hạn mức
                          (Disabled), chỉ cần bấm nút xanh lá dưới &rarr; chọn mục{' '}
                          <strong>Video</strong> trên iPhone (tự ẩn ảnh) &rarr; vuốt
                          chọn hàng loạt video trong Album để web tự động nhận diện
                          &amp; thay đúng mẫu sang Cloud{' '}
                          <strong className="text-emerald-200">
                            {settings.cloudinaryCloudName}
                          </strong>
                          :
                        </p>
                        {bulkSyncing && bulkSyncProgress && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-sky-200">
                              <span className="truncate">
                                {bulkSyncProgress.label}
                              </span>
                              <span className="shrink-0 font-mono">
                                {bulkSyncProgress.current}/{bulkSyncProgress.total}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                              <div
                                className="h-full bg-emerald-400 transition-all duration-300"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round(
                                      (bulkSyncProgress.current /
                                        Math.max(1, bulkSyncProgress.total)) *
                                        100
                                    )
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                        {bulkSyncing ? (
                          <button
                            type="button"
                            onClick={onCancelBulkCloudSync}
                            className="w-full py-2 rounded-full bg-amber-600/80 text-white font-bold cursor-pointer"
                          >
                            ⏸ Tạm Dừng (Các mẫu đã chuyển xong vẫn giữ nguyên)
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            {otherCloudSampleCount > 0 && (
                              <label className="block w-full py-2.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-center font-bold cursor-pointer shadow-lg">
                                ⚡ Chọn Nhiều Video Từ Album — Tự Ghép Đúng Mẫu (
                                {otherCloudSampleCount} mẫu)
                                <input
                                  type="file"
                                  accept="video/*"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => {
                                    const picked = Array.from(
                                      e.target.files || []
                                    );
                                    e.target.value = '';
                                    if (picked.length > 0) {
                                      onBatchAutoMatchAlbumVideos(picked);
                                    }
                                  }}
                                />
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={onStartCloudToCloudMigration}
                              className="w-full py-1.5 rounded-full bg-sky-700/80 hover:bg-sky-600 text-sky-100 text-[11px] font-semibold cursor-pointer"
                            >
                              🔄 Hoặc sao chép trực tiếp từ Cloud cũ (nếu Cloud cũ còn mở)
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                  {cloudinaryConfigured && samplesNeedingQr.length > 0 && (
                    <div className="rounded-xl p-2.5 bg-purple-950/60 border border-purple-400/40 space-y-2">
                      <p className="text-[11px] text-purple-100 leading-relaxed">
                        📷 Phát hiện <strong>{samplesNeedingQr.length}</strong> mẫu
                        đang có ảnh Mã QR ở Cloud cũ (hoặc bị thiếu ảnh QR). Sang tab{' '}
                        <strong>Kho</strong> để chọn nhiều ảnh QR từ Album &amp; tự
                        động lọc ghép hàng loạt lên Cloud mới!
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setManageFilter('need_qr');
                          setStudioTab('manage');
                        }}
                        className="w-full py-2 px-3 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-bold cursor-pointer shadow"
                      >
                        📷 Mở Kho Mẫu — Up Lại Hàng Loạt Ảnh QR ({samplesNeedingQr.length} mẫu)
                      </button>
                    </div>
                  )}
                </div>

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

                <div className="rounded-2xl p-3 bg-black/30 border border-white/10 space-y-2">
                  <span className="font-bold text-[#fde68a] block">
                    🔗 Liên Kết Mạng Xã Hội (TikTok • Facebook • Discord)
                  </span>
                  <div>
                    <label
                      htmlFor="admin-social-tiktok"
                      className="block text-slate-300 mb-1"
                    >
                      Link TikTok:
                    </label>
                    <input
                      id="admin-social-tiktok"
                      type="text"
                      value={
                        settingsDraft.socialTiktok === '#'
                          ? ''
                          : settingsDraft.socialTiktok || ''
                      }
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          socialTiktok: e.target.value,
                        }))
                      }
                      placeholder="https://www.tiktok.com/@ten_cua_ban"
                      className={`w-full rounded-full px-3 py-1.5 text-white border outline-none ${theme.subCardBg}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-social-facebook"
                      className="block text-slate-300 mb-1"
                    >
                      Link Facebook:
                    </label>
                    <input
                      id="admin-social-facebook"
                      type="text"
                      value={
                        settingsDraft.socialFacebook === '#'
                          ? ''
                          : settingsDraft.socialFacebook || ''
                      }
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          socialFacebook: e.target.value,
                        }))
                      }
                      placeholder="https://www.facebook.com/ten_cua_ban"
                      className={`w-full rounded-full px-3 py-1.5 text-white border outline-none ${theme.subCardBg}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-social-discord"
                      className="block text-slate-300 mb-1"
                    >
                      Link Discord:
                    </label>
                    <input
                      id="admin-social-discord"
                      type="text"
                      value={
                        settingsDraft.socialDiscord === '#'
                          ? ''
                          : settingsDraft.socialDiscord || ''
                      }
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          socialDiscord: e.target.value,
                        }))
                      }
                      placeholder="https://discord.gg/..."
                      className={`w-full rounded-full px-3 py-1.5 text-white border outline-none ${theme.subCardBg}`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-webhook"
                    className="block text-slate-300 mb-1"
                  >
                    Discord Webhook nhận đơn (bảo mật riêng Chủ Các):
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
