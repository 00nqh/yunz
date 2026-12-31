import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  Flame,
  Heart,
  Search,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_EVENT,
  DEFAULT_POLL,
  FILTER_TAGS,
  INITIAL_DEMO_SAMPLES,
  INITIAL_GUEST_NOTES,
  NEW_CODES_FILTER_TAG,
  SAMPLE_CATEGORIES,
  SHOWCASE_PAGE_SIZE,
  getThemeConfig,
} from './constants';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import type {
  ActiveModalType,
  AspectRatioOption,
  CustomTrackRecord,
  DeliveredCodeItem,
  GuestNote,
  GuestbookTabType,
  OrderServiceId,
  OrderTicket,
  PavilionEvent,
  PavilionEventReward,
  PavilionSettings,
  PaymentSession,
  PlayableTrack,
  QrAsset,
  SampleCodeType,
  SampleItem,
  SampleVaultSecret,
  SavedPaymentReceipt,
  SkillPoll,
  StudioTabType,
  ThemeMode,
} from './types';
import {
  buildCustomTrackFirestoreFields,
  buildGuestNoteFirestoreFields,
  buildOrderFirestoreFields,
  buildPavilionEventFirestoreFields,
  buildPavilionEventRewardFirestoreFields,
  buildPavilionSettingsFields,
  buildPaymentSessionCreateFields,
  buildPollFirestoreFields,
  buildPrivateSettingsFields,
  buildSampleFirestoreFields,
  buildSampleVaultFirestoreFields,
  isOwnerAdminUser,
  parseQrUrlsInput,
  sanitizeDeliveredItems,
  sanitizeExternalUrl,
  sanitizeFirestoreId,
} from './utils/firestorePayloads';
import {
  calculateExactCheckoutAmountVnd,
  formatVnd,
  generatePaymentCode,
  generatePaymentSessionId,
  getUnpricedSamples,
  isBankPaymentConfigured,
  sanitizeBankAccountName,
  sanitizeBankAccountNo,
  sanitizeBankCode,
} from './utils/payment';
import {
  deriveCloudinaryAudioStreamUrl,
  inferUploadFileExtension,
  isCloudinaryConfigured,
  isCloudinaryUrlOnDifferentCloud,
  isDerivedCloudinaryVideoPosterUrl,
  matchBatchVideoFilesToSamples,
  migrateRemoteUrlToCloudinary,
  pollHasVideosOnOtherClouds,
  sanitizeCloudinaryConfig,
  selectLocalSamplesNeedingCloudSync,
  selectSamplesOnOtherClouds,
  uploadBlobToCloudinary,
  type BatchVideoCandidate,
} from './utils/cloudinaryUpload';
import {
  DAILY_FORTUNE_LIMIT,
  calculateOrderEstimate,
  calculatePollPercentages,
  composeJadeOrderIdea,
  consumeFortuneDraw,
  doesOrderServiceHavePrivacy,
  filterSamples,
  formatOrderSkillLabel,
  getLocalDateKey,
  getNextSampleCode,
  getRemainingFortuneDraws,
  isShowcaseSample,
  isValidExternalVideoUrl,
  lookupOrders,
  normalizeSettings,
  paginateSamples,
  resolveOrderSelectedSkills,
  resolveOrderStyle,
  rollFortuneOutcome,
  sanitizeSamplePrice,
  sanitizeSamplesForStorage,
  sortSamplesNewestFirst,
  validateJadeOrder,
  validateSkillShopOrder,
  validateVipPasscode,
  type FortuneDailyState,
  type FortuneMissBlessing,
} from './utils/logic';
import {
  deleteMediaBlob,
  downloadOrderTicketPng,
  extractPureAudioBlob,
  loadMediaBlob,
  probeAlbumVideo,
  probeVideoMetadataFast,
  safeGetStorage,
  safeRevokeObjectUrl,
  safeSetStorage,
  saveMediaBlob,
} from './utils/storage';
import { sharedVideoCoordinator } from './utils/videoPlaybackManager';
import {
  autoFillUnmatchedQrItemsInOrder,
  matchBatchQrCandidatesToSamples,
  selectSamplesNeedingQrRecovery,
} from './utils/qrBatchMatch';
import {
  revokeScannedQrPreviews,
  scanAlbumQrImageFiles,
} from './utils/qrImageScanner';
import { CelestialBackdropCanvas } from './components/CelestialBackdropCanvas';
import { CultivationSampleViewport } from './components/CultivationSampleViewport';
import { PublicModals } from './components/PublicModals';
import { AdminModals } from './components/AdminModals';
import type { AdminEventDraftState } from './components/AdminEventTabPanel';
import { PavilionEventSection } from './components/PavilionEventSection';
import type { StagedQrReviewRow } from './components/BulkQrRecoveryPanel';
import { PaymentCheckoutModal } from './components/PaymentCheckoutModal';
import {
  calculateCheckoutPricingBreakdown,
  formatOrderSkillLabelWithEvent,
  normalizePavilionEvent,
  parseDatetimeLocalToMs,
  toDatetimeLocalInputValue,
  validateAdminEventDraft,
} from './utils/pavilionEvent';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export default function App() {
  const [entered, setEntered] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    safeGetStorage<ThemeMode>('vdc_theme_mode', 'crimson')
  );

  const [settings, setSettings] = useState<PavilionSettings>(() =>
    normalizeSettings(
      safeGetStorage<Partial<PavilionSettings>>('vdc_settings_v3', {})
    )
  );

  const [localSamples, setLocalSamples] = useState<SampleItem[]>(() =>
    sanitizeSamplesForStorage(
      safeGetStorage<SampleItem[]>('vdc_samples_v3', INITIAL_DEMO_SAMPLES)
    )
  );
  const [cloudSamples, setCloudSamples] = useState<SampleItem[]>(() =>
    sortSamplesNewestFirst(
      sanitizeSamplesForStorage(
        safeGetStorage<SampleItem[]>('vdc_cloud_samples_cache_v1', [])
      )
    )
  );
  const [hasCloudSamples, setHasCloudSamples] = useState<boolean>(
    () =>
      safeGetStorage<SampleItem[]>('vdc_cloud_samples_cache_v1', []).length > 0
  );
  const [cloudSamplesLoaded, setCloudSamplesLoaded] = useState(false);

  const samples = useMemo<SampleItem[]>(() => {
    if (!hasCloudSamples || cloudSamples.length === 0) {
      return sortSamplesNewestFirst(localSamples);
    }
    const localById = new Map(localSamples.map((s) => [s.id, s]));
    const cloudIds = new Set<string>();
    const mergedCloud = cloudSamples.map((cs) => {
      cloudIds.add(cs.id);
      const localMatch = localById.get(cs.id);
      return {
        ...cs,
        hasIdbVideo: localMatch?.hasIdbVideo,
        hasIdbThumb: localMatch?.hasIdbThumb,
        qrKeys: localMatch?.qrKeys,
        isCloudSynced: true,
      };
    });
    const localOnlyIdb = localSamples.filter(
      (ls) => !cloudIds.has(ls.id) && Boolean(ls.hasIdbVideo)
    );
    return sortSamplesNewestFirst([...mergedCloud, ...localOnlyIdb]);
  }, [cloudSamples, hasCloudSamples, localSamples]);

  const [qrUrlsMap, setQrUrlsMap] = useState<Record<string, QrAsset[]>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState('Tất cả');
  const [visibleCount, setVisibleCount] = useState<number>(SHOWCASE_PAGE_SIZE);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>(() =>
    safeGetStorage<Record<string, boolean>>('vdc_liked_samples_v3', {})
  );
  const [vipUnlockedMap, setVipUnlockedMap] = useState<Record<string, boolean>>(
    () => safeGetStorage<Record<string, boolean>>('vdc_vip_unlocked_v3', {})
  );

  /* -------------------- GÓC NHẠC -------------------- */
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicLoading, setMusicLoading] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const customAudioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioSrcRef = useRef<string>('');
  const playAttemptIdRef = useRef<number>(0);
  const userStoppedMusicRef = useRef<boolean>(false);
  const waitingGestureAutoMusicRef = useRef<boolean>(false);
  const autoStartedTrackCountRef = useRef<number>(0);

  const [localCustomTracks, setLocalCustomTracks] = useState<
    CustomTrackRecord[]
  >(() => safeGetStorage<CustomTrackRecord[]>('vdc_custom_tracks_v1', []));
  const [cloudCustomTracks, setCloudCustomTracks] = useState<
    CustomTrackRecord[]
  >([]);

  const customTracks = useMemo<CustomTrackRecord[]>(() => {
    const cloudIds = new Set(cloudCustomTracks.map((t) => t.id));
    const localOnly = localCustomTracks.filter(
      (t) => !cloudIds.has(t.id) && t.hasIdbBlob
    );
    return [...cloudCustomTracks, ...localOnly];
  }, [cloudCustomTracks, localCustomTracks]);

  const [customTrackUrlsMap, setCustomTrackUrlsMap] = useState<
    Record<string, string>
  >({});
  const [newTrackTitle, setNewTrackTitle] = useState('');
  const [newTrackLink, setNewTrackLink] = useState('');
  const [pendingTrackFile, setPendingTrackFile] = useState<File | null>(null);
  const [pendingTrackFileName, setPendingTrackFileName] = useState('');
  const [extractingAudio, setExtractingAudio] = useState(false);

  /* -------------------- ĐÀI BÌNH CHỌN SKILL -------------------- */
  const [skillPoll, setSkillPoll] = useState<SkillPoll>(() => ({
    ...DEFAULT_POLL,
    ...safeGetStorage<Partial<SkillPoll>>('vdc_skill_poll_v3', {}),
  }));
  const [hasCloudPoll, setHasCloudPoll] = useState(false);
  const [votedPollsMap, setVotedPollsMap] = useState<
    Record<string, 'left' | 'right'>
  >(() =>
    safeGetStorage<Record<string, 'left' | 'right'>>('vdc_voted_polls_v3', {})
  );
  const voteLockRef = useRef(false);

  /* -------------------- MỤC SỰ KIỆN CÓ THỜI HẠN -------------------- */
  const [pavilionEvent, setPavilionEvent] = useState<PavilionEvent>(() =>
    normalizePavilionEvent(
      safeGetStorage<Partial<PavilionEvent>>('vdc_active_event_v1', DEFAULT_EVENT)
    )
  );
  const [eventNowMs, setEventNowMs] = useState<number>(() => Date.now());
  const [eventDraft, setEventDraft] = useState<AdminEventDraftState>(() => ({
    enabled: pavilionEvent.enabled,
    title: pavilionEvent.title,
    description: pavilionEvent.description,
    startLocalInput: toDatetimeLocalInputValue(pavilionEvent.startAtMs),
    endLocalInput: toDatetimeLocalInputValue(pavilionEvent.endAtMs),
    mode: pavilionEvent.mode,
    hideWhenEnded: pavilionEvent.hideWhenEnded,
    skillDiscountEnabled: pavilionEvent.skillDiscountEnabled,
    discountMinQty: String(pavilionEvent.discountMinQty),
    discountFromPriceK: String(pavilionEvent.discountFromPriceK),
    discountToPriceK: String(pavilionEvent.discountToPriceK),
    discountScope: 'flat_price',
    introDiscountEnabled: pavilionEvent.introDiscountEnabled,
    introDiscountMinQty: String(pavilionEvent.introDiscountMinQty),
    introDiscountFromPriceK: String(pavilionEvent.introDiscountFromPriceK),
    introDiscountToPriceK: String(pavilionEvent.introDiscountToPriceK),
    introDiscountScope: 'flat_price',
    pjDiscountEnabled: pavilionEvent.pjDiscountEnabled,
    pjDiscountMinQty: String(pavilionEvent.pjDiscountMinQty),
    pjDiscountFromPriceK: String(pavilionEvent.pjDiscountFromPriceK),
    pjDiscountToPriceK: String(pavilionEvent.pjDiscountToPriceK),
    pjDiscountScope: 'flat_price',
    shareLabel: pavilionEvent.shareLabel,
    sharePreviewVideoUrl: pavilionEvent.sharePreviewVideoUrl,
    shareQrUrlsText: '',
    shareDrvUrl: '',
    shareNote: '',
  }));
  const [pendingEventQrFiles, setPendingEventQrFiles] = useState<File[]>([]);
  const [savingEvent, setSavingEvent] = useState(false);
  const [togglingEvent, setTogglingEvent] = useState(false);
  const [eventFormError, setEventFormError] = useState('');

  /* -------------------- MODAL CÔNG KHAI -------------------- */
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [fortuneSample, setFortuneSample] = useState<SampleItem | null>(null);
  const [fortuneShaking, setFortuneShaking] = useState(false);
  const [fortuneMissBlessing, setFortuneMissBlessing] =
    useState<FortuneMissBlessing | null>(null);
  const [fortuneLimitReached, setFortuneLimitReached] = useState(false);
  const fortuneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fortuneDailyState, setFortuneDailyState] = useState<FortuneDailyState>(
    () =>
      safeGetStorage<FortuneDailyState>('vdc_fortune_daily_v1', {
        dateKey: '',
        count: 0,
      })
  );

  const [guestbookTab, setGuestbookTab] = useState<GuestbookTabType>('notes');
  const [guestNotes, setGuestNotes] = useState<GuestNote[]>(() =>
    safeGetStorage<GuestNote[]>('vdc_guest_notes_v1', INITIAL_GUEST_NOTES)
  );
  const [noteAuthor, setNoteAuthor] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [orderLookupQuery, setOrderLookupQuery] = useState('');

  const [pendingVipSample, setPendingVipSample] = useState<SampleItem | null>(
    null
  );
  const [vipInputPin, setVipInputPin] = useState('');

  // Nơi Mua Skill
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [skillShopFilter, setSkillShopFilter] = useState('Tất cả');
  const [skillClientName, setSkillClientName] = useState('');
  const [skillClientContact, setSkillClientContact] = useState('');
  const [skillPayerTransferInfo, setSkillPayerTransferInfo] = useState('');
  const [skillClientNote, setSkillClientNote] = useState('');
  const [skillNeedPrivacy, setSkillNeedPrivacy] = useState(false);
  const [skillAgreedRules, setSkillAgreedRules] = useState(false);
  const [skillError, setSkillError] = useState('');

  /* -------------------- ĐÀI KHẮC NGỌC GIẢN — THĨNH MẪU -------------------- */
  const [orderTab, setOrderTab] = useState<'builder' | 'guide'>('builder');
  const [orderService, setOrderService] = useState<OrderServiceId>('edit_req');
  const [orderStyle, setOrderStyle] = useState('Múa skill');
  const [orderQty, setOrderQty] = useState(1);
  const [orderAspect, setOrderAspect] = useState<AspectRatioOption>('9:16');
  const [orderCodes, setOrderCodes] = useState<string[]>([]);
  const [orderClientName, setOrderClientName] = useState('');
  const [orderClientContact, setOrderClientContact] = useState('');
  const [orderPayerTransferInfo, setOrderPayerTransferInfo] = useState('');
  const [orderMusicIdea, setOrderMusicIdea] = useState('');
  const [orderExtraNote, setOrderExtraNote] = useState('');
  const [orderNeedPrivacy, setOrderNeedPrivacy] = useState(false);
  const [orderAgreedRules, setOrderAgreedRules] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [mintedTicket, setMintedTicket] = useState<OrderTicket | null>(null);
  const [sendingTalisman, setSendingTalisman] = useState(false);
  const [talismanSent, setTalismanSent] = useState(false);

  const [localOrdersInbox, setLocalOrdersInbox] = useState<OrderTicket[]>(() =>
    safeGetStorage<OrderTicket[]>('vdc_orders_inbox_v3', [])
  );
  const [cloudOrdersInbox, setCloudOrdersInbox] = useState<OrderTicket[]>([]);

  /* -------------------- FIREBASE AUTH & ĐỘNG PHỦ CHỦ CÁC -------------------- */
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isExtraDbAdmin, setIsExtraDbAdmin] = useState(false);
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const isOwnerUnlocked = useMemo(
    () => isOwnerAdminUser(authUser) || isExtraDbAdmin,
    [authUser, isExtraDbAdmin]
  );

  const ordersInbox = useMemo<OrderTicket[]>(() => {
    if (isOwnerUnlocked) {
      return cloudOrdersInbox;
    }
    return localOrdersInbox;
  }, [isOwnerUnlocked, cloudOrdersInbox, localOrdersInbox]);

  const [showOwnerGate, setShowOwnerGate] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTabType>('upload');
  const emblemTapRef = useRef<number[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>(SAMPLE_CATEGORIES[0]);
  const [formAspect, setFormAspect] = useState<AspectRatioOption>('9:16');
  const [formPrice, setFormPrice] = useState('');
  const [formSoftware, setFormSoftware] = useState('After Effects • 60fps');
  const [formDesc, setFormDesc] = useState('');
  const [formMode, setFormMode] = useState<SampleCodeType>('none');
  const [formDrvUrl, setFormDrvUrl] = useState('');
  const [formVipPin, setFormVipPin] = useState('');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formQrUrlsText, setFormQrUrlsText] = useState('');
  const [formVaultQrUrlsText, setFormVaultQrUrlsText] = useState('');
  const [formVaultDrvUrl, setFormVaultDrvUrl] = useState('');
  const [formVaultNote, setFormVaultNote] = useState('');
  const [pendingVaultQrFiles, setPendingVaultQrFiles] = useState<File[]>([]);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [activePaymentSessionId, setActivePaymentSessionId] = useState<string | null>(
    null
  );
  const [activePaymentSession, setActivePaymentSession] =
    useState<PaymentSession | null>(null);
  const [loadingPaymentSession, setLoadingPaymentSession] = useState(false);
  const [startingPayment, setStartingPayment] = useState(false);
  const [savedPaymentReceipts, setSavedPaymentReceipts] = useState<
    SavedPaymentReceipt[]
  >(() =>
    safeGetStorage<SavedPaymentReceipt[]>('vdc_saved_payment_receipts_v1', [])
  );
  const prevPaymentStatusRef = useRef<string | null>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [pendingVideoThumbBlob, setPendingVideoThumbBlob] =
    useState<Blob | null>(null);
  const [pendingVideoPreview, setPendingVideoPreview] = useState('');
  const [detectedDuration, setDetectedDuration] = useState(3.0);
  const [pendingQrFiles, setPendingQrFiles] = useState<File[]>([]);
  const [savingSample, setSavingSample] = useState(false);
  const [savingPoll, setSavingPoll] = useState(false);
  const [bulkSyncing, setBulkSyncing] = useState(false);
  const [bulkSyncProgress, setBulkSyncProgress] = useState<{
    current: number;
    total: number;
    label: string;
    synced: number;
    failed: number;
  } | null>(null);
  const bulkSyncAbortRef = useRef(false);

  const cloudinaryConfigured = useMemo(
    () =>
      isCloudinaryConfigured(
        settings.cloudinaryCloudName,
        settings.cloudinaryUploadPreset
      ),
    [settings.cloudinaryCloudName, settings.cloudinaryUploadPreset]
  );

  const localUnsyncedSamples = useMemo(
    () => selectLocalSamplesNeedingCloudSync(samples),
    [samples]
  );

  const hasUnsyncedPollVideos = useMemo(
    () =>
      Boolean(
        (skillPoll.leftHasCustomVideo && !skillPoll.leftVideoUrl) ||
          (skillPoll.rightHasCustomVideo && !skillPoll.rightVideoUrl)
      ),
    [skillPoll]
  );

  const otherCloudSamples = useMemo(
    () => selectSamplesOnOtherClouds(samples, settings.cloudinaryCloudName),
    [samples, settings.cloudinaryCloudName]
  );

  const hasOtherCloudPollVideos = useMemo(
    () => pollHasVideosOnOtherClouds(skillPoll, settings.cloudinaryCloudName),
    [skillPoll, settings.cloudinaryCloudName]
  );

  const [vaultBySampleId, setVaultBySampleId] = useState<
    Record<string, SampleVaultSecret>
  >({});
  const [replacingQrId, setReplacingQrId] = useState<string | null>(null);
  const [scanningQrBatch, setScanningQrBatch] = useState(false);
  const [uploadingQrBatch, setUploadingQrBatch] = useState(false);
  const [qrBatchProgress, setQrBatchProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [stagedQrRows, setStagedQrRows] = useState<StagedQrReviewRow[]>([]);
  const [skippedNonQrCount, setSkippedNonQrCount] = useState(0);
  const [skippedDuplicateQrCount, setSkippedDuplicateQrCount] = useState(0);
  const qrBatchAbortRef = useRef(false);
  const stagedQrRowsCleanupRef = useRef<StagedQrReviewRow[]>([]);
  stagedQrRowsCleanupRef.current = stagedQrRows;

  const samplesNeedingQr = useMemo(
    () =>
      selectSamplesNeedingQrRecovery(
        samples,
        vaultBySampleId,
        settings.cloudinaryCloudName
      ),
    [samples, vaultBySampleId, settings.cloudinaryCloudName]
  );

  const [pollTitleDraft, setPollTitleDraft] = useState(skillPoll.title);
  const [pollSubDraft] = useState(skillPoll.subtitle);
  const [pollLeftNameDraft, setPollLeftNameDraft] = useState(skillPoll.leftName);
  const [pollRightNameDraft, setPollRightNameDraft] = useState(
    skillPoll.rightName
  );
  const [pollLeftVideoUrlDraft, setPollLeftVideoUrlDraft] = useState(
    skillPoll.leftVideoUrl || ''
  );
  const [pollRightVideoUrlDraft, setPollRightVideoUrlDraft] = useState(
    skillPoll.rightVideoUrl || ''
  );
  const [pendingLeftPollBlob, setPendingLeftPollBlob] = useState<File | null>(
    null
  );
  const [pendingRightPollBlob, setPendingRightPollBlob] = useState<File | null>(
    null
  );
  const [pendingLeftPollThumbBlob, setPendingLeftPollThumbBlob] =
    useState<Blob | null>(null);
  const [pendingRightPollThumbBlob, setPendingRightPollThumbBlob] =
    useState<Blob | null>(null);
  const [leftPollPreviewUrl, setLeftPollPreviewUrl] = useState('');
  const [rightPollPreviewUrl, setRightPollPreviewUrl] = useState('');
  const [leftPollMeta, setLeftPollMeta] = useState({
    aspect: skillPoll.leftAspect || '9:16',
    duration: skillPoll.leftDuration || 2.8,
  });
  const [rightPollMeta, setRightPollMeta] = useState({
    aspect: skillPoll.rightAspect || '9:16',
    duration: skillPoll.rightDuration || 3.2,
  });

  const [settingsDraft, setSettingsDraft] = useState<PavilionSettings>(settings);

  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* -------------------- NÚT NỔI THU NHỎ & KÉO LÊN XUỐNG -------------------- */
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    safeGetStorage<boolean>('vdc_dock_collapsed', true)
  );
  const [dockYPercent, setDockYPercent] = useState<number>(() =>
    safeGetStorage<number>('vdc_dock_y_pct', 55)
  );
  const [isDraggingDock, setIsDraggingDock] = useState(false);
  const dockDragRef = useRef({
    active: false,
    startY: 0,
    startPct: 55,
    moved: false,
    suppressClick: false,
  });

  useEffect(() => {
    safeSetStorage('vdc_dock_collapsed', dockCollapsed);
  }, [dockCollapsed]);

  useEffect(() => {
    const handlePointerMove = (ev: PointerEvent) => {
      const st = dockDragRef.current;
      if (!st.active) return;
      const dy = ev.clientY - st.startY;
      if (Math.abs(dy) > 6) {
        st.moved = true;
        setIsDraggingDock(true);
      }
      if (st.moved) {
        const vh = Math.max(window.innerHeight || 700, 320);
        const nextPct = Math.min(88, Math.max(12, st.startPct + (dy / vh) * 100));
        setDockYPercent(nextPct);
      }
    };

    const handlePointerUp = () => {
      const st = dockDragRef.current;
      if (!st.active) return;
      st.active = false;
      setIsDraggingDock(false);
      if (st.moved) {
        st.suppressClick = true;
        setDockYPercent((latest) => {
          safeSetStorage('vdc_dock_y_pct', latest);
          return latest;
        });
        setTimeout(() => {
          dockDragRef.current.suppressClick = false;
        }, 120);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const handleDockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dockDragRef.current.active = true;
    dockDragRef.current.startY = e.clientY;
    dockDragRef.current.startPct = dockYPercent;
    dockDragRef.current.moved = false;
  };

  const handleDockClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dockDragRef.current.suppressClick) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const triggerToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2900);
  }, []);

  const theme = useMemo(() => getThemeConfig(themeMode), [themeMode]);

  useEffect(() => safeSetStorage('vdc_theme_mode', themeMode), [themeMode]);
  useEffect(() => safeSetStorage('vdc_settings_v3', settings), [settings]);
  useEffect(
    () => safeSetStorage('vdc_samples_v3', sanitizeSamplesForStorage(localSamples)),
    [localSamples]
  );
  useEffect(() => {
    setVisibleCount(SHOWCASE_PAGE_SIZE);
  }, [activeTag, searchQuery]);
  useEffect(() => safeSetStorage('vdc_liked_samples_v3', likedMap), [likedMap]);
  useEffect(
    () => safeSetStorage('vdc_vip_unlocked_v3', vipUnlockedMap),
    [vipUnlockedMap]
  );
  useEffect(() => safeSetStorage('vdc_skill_poll_v3', skillPoll), [skillPoll]);
  useEffect(
    () => safeSetStorage('vdc_voted_polls_v3', votedPollsMap),
    [votedPollsMap]
  );
  useEffect(
    () => safeSetStorage('vdc_orders_inbox_v3', localOrdersInbox),
    [localOrdersInbox]
  );
  useEffect(() => safeSetStorage('vdc_guest_notes_v1', guestNotes), [guestNotes]);
  useEffect(
    () => safeSetStorage('vdc_custom_tracks_v1', localCustomTracks),
    [localCustomTracks]
  );
  useEffect(
    () => safeSetStorage('vdc_fortune_daily_v1', fortuneDailyState),
    [fortuneDailyState]
  );
  useEffect(
    () => safeSetStorage('vdc_active_event_v1', pavilionEvent),
    [pavilionEvent]
  );

  // Tick live clock every 1s ONLY when an event is enabled or Admin Event tab is open
  useEffect(() => {
    setEventNowMs(Date.now());
    if (!pavilionEvent.enabled && !showAdminModal) return;
    const timer = setInterval(() => {
      setEventNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [pavilionEvent.enabled, showAdminModal]);

  // Firebase Auth Readiness & Owner RBAC check
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setIsExtraDbAdmin(false);
        return;
      }
      if (isOwnerAdminUser(user)) {
        setIsExtraDbAdmin(false);
        return;
      }
      if (user.emailVerified) {
        void getDoc(doc(db, 'admins', user.uid))
          .then((snap) => setIsExtraDbAdmin(snap.exists()))
          .catch(() => setIsExtraDbAdmin(false));
      } else {
        setIsExtraDbAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  // Suspend background video decoders whenever any modal (especially Admin / File Picker) is open
  // so iOS Safari does not exceed its hardware decoder / Jetsam RAM ceiling and reload the tab.
  useEffect(() => {
    const anyModalOpen = showAdminModal || activeModal !== null;
    const allVideosSuspended =
      showAdminModal ||
      (activeModal !== null &&
        activeModal !== 'newSamples' &&
        activeModal !== 'skillShop');
    sharedVideoCoordinator.setBackgroundSuspended(anyModalOpen);
    sharedVideoCoordinator.setAllSuspended(allVideosSuspended);
    return () => {
      sharedVideoCoordinator.setBackgroundSuspended(false);
      sharedVideoCoordinator.setAllSuspended(false);
    };
  }, [showAdminModal, activeModal]);

  // Public Firestore real-time sync (readable by all visitors without login)
  useEffect(() => {
    if (!authReady) return;

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'pavilion'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setSettings((prev) =>
          normalizeSettings({
            ...prev,
            splashTitle: typeof d.splashTitle === 'string' ? d.splashTitle : prev.splashTitle,
            splashSubtitle: typeof d.splashSubtitle === 'string' ? d.splashSubtitle : prev.splashSubtitle,
            splashQuote: typeof d.splashQuote === 'string' ? d.splashQuote : prev.splashQuote,
            pavilionName: typeof d.pavilionName === 'string' ? d.pavilionName : prev.pavilionName,
            subQuote: typeof d.subQuote === 'string' ? d.subQuote : prev.subQuote,
            marqueeText: typeof d.marqueeText === 'string' ? d.marqueeText : prev.marqueeText,
            vipPasscode: typeof d.vipPasscode === 'string' ? d.vipPasscode : prev.vipPasscode,
            customMp3Url: typeof d.customMp3Url === 'string' ? d.customMp3Url : prev.customMp3Url,
            socialDiscord: typeof d.socialDiscord === 'string' ? d.socialDiscord : prev.socialDiscord,
            socialFacebook: typeof d.socialFacebook === 'string' ? d.socialFacebook : prev.socialFacebook,
            socialTiktok: typeof d.socialTiktok === 'string' ? d.socialTiktok : prev.socialTiktok,
            tradeNotice: typeof d.tradeNotice === 'string' ? d.tradeNotice : prev.tradeNotice,
            priceReference: typeof d.priceReference === 'string' ? d.priceReference : prev.priceReference,
            bankCode: typeof d.bankCode === 'string' ? d.bankCode : prev.bankCode,
            bankAccountNo:
              typeof d.bankAccountNo === 'string' ? d.bankAccountNo : prev.bankAccountNo,
            bankAccountName:
              typeof d.bankAccountName === 'string'
                ? d.bankAccountName
                : prev.bankAccountName,
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/pavilion');
      }
    );

    const unsubPoll = onSnapshot(
      doc(db, 'polls', 'active'),
      (snap) => {
        if (!snap.exists()) return;
        setHasCloudPoll(true);
        const d = snap.data();
        setSkillPoll((prev) => {
          const sameRound = prev.pollId === d.pollId;
          return {
            ...prev,
            pollId: typeof d.pollId === 'string' ? d.pollId : prev.pollId,
            title: typeof d.title === 'string' ? d.title : prev.title,
            subtitle: typeof d.subtitle === 'string' ? d.subtitle : prev.subtitle,
            leftName: typeof d.leftName === 'string' ? d.leftName : prev.leftName,
            rightName: typeof d.rightName === 'string' ? d.rightName : prev.rightName,
            leftVotes: typeof d.leftVotes === 'number' ? d.leftVotes : prev.leftVotes,
            rightVotes: typeof d.rightVotes === 'number' ? d.rightVotes : prev.rightVotes,
            leftScene: (d.leftScene || prev.leftScene) as SkillPoll['leftScene'],
            rightScene: (d.rightScene || prev.rightScene) as SkillPoll['rightScene'],
            leftDuration: typeof d.leftDuration === 'number' ? d.leftDuration : prev.leftDuration,
            rightDuration: typeof d.rightDuration === 'number' ? d.rightDuration : prev.rightDuration,
            leftAspect: typeof d.leftAspect === 'string' ? d.leftAspect : prev.leftAspect,
            rightAspect: typeof d.rightAspect === 'string' ? d.rightAspect : prev.rightAspect,
            leftVideoUrl: typeof d.leftVideoUrl === 'string' ? d.leftVideoUrl : '',
            rightVideoUrl: typeof d.rightVideoUrl === 'string' ? d.rightVideoUrl : '',
            enabled: typeof d.enabled === 'boolean' ? d.enabled : true,
            leftHasCustomVideo: sameRound ? prev.leftHasCustomVideo : false,
            rightHasCustomVideo: sameRound ? prev.rightHasCustomVideo : false,
            leftHasCustomThumb: sameRound ? prev.leftHasCustomThumb : false,
            rightHasCustomThumb: sameRound ? prev.rightHasCustomThumb : false,
          };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'polls/active');
      }
    );

    const samplesQuery = query(
      collection(db, 'samples'),
      where('isPublic', '==', true),
      limit(150)
    );
    const unsubSamples = onSnapshot(
      samplesQuery,
      (snap) => {
        const list: SampleItem[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              code: String(d.code || '#S01'),
              title: String(d.title || 'Mẫu Trưng Bày'),
              category: String(d.category || 'Skill'),
              aspect: String(d.aspect || '9:16'),
              duration: Number(d.duration) || 3.0,
              software: String(d.software || '60fps'),
              desc: String(d.desc || ''),
              likes: Number(d.likes) || 0,
              price: Number(d.price) || 0,
              isNew: Boolean(d.isNew),
              isDemo: Boolean(d.isDemo),
              scene: (d.scene || 'lanterns') as SampleItem['scene'],
              codeType: (d.codeType || 'none') as SampleCodeType,
              locked: Boolean(d.locked),
              hasAutoDelivery: Boolean(d.hasAutoDelivery),
              videoUrl: typeof d.videoUrl === 'string' && d.videoUrl ? d.videoUrl : undefined,
              thumbUrl: typeof d.thumbUrl === 'string' && d.thumbUrl ? d.thumbUrl : undefined,
              qrUrls: Array.isArray(d.qrUrls)
                ? d.qrUrls.filter((u): u is string => typeof u === 'string')
                : [],
              drvUrl: typeof d.drvUrl === 'string' ? d.drvUrl : '',
              vipPin: typeof d.vipPin === 'string' ? d.vipPin : '',
              isCloudSynced: true,
              createdAtMs: timestampToMs(d.createdAt),
            };
          });
        const sorted = sortSamplesNewestFirst(list);
        setCloudSamples(sorted);
        setHasCloudSamples(sorted.length > 0);
        setCloudSamplesLoaded(true);
        safeSetStorage(
          'vdc_cloud_samples_cache_v1',
          sanitizeSamplesForStorage(sorted)
        );
      },
      (error) => {
        setCloudSamplesLoaded(true);
        handleFirestoreError(error, OperationType.LIST, 'samples');
      }
    );

    const notesQuery = query(
      collection(db, 'guestNotes'),
      where('isPublic', '==', true),
      limit(60)
    );
    const unsubNotes = onSnapshot(
      notesQuery,
      (snap) => {
        if (snap.empty) return;
        const list: GuestNote[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              author: String(d.author || 'Khách ẩn danh'),
              text: String(d.text || ''),
              time: String(d.time || 'Hôm nay'),
              createdAtMs: timestampToMs(d.createdAt),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setGuestNotes(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'guestNotes');
      }
    );

    const tracksQuery = query(
      collection(db, 'customTracks'),
      where('isPublic', '==', true),
      limit(30)
    );
    const unsubTracks = onSnapshot(
      tracksQuery,
      (snap) => {
        const list: CustomTrackRecord[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              name: String(d.name || 'Bản nhạc'),
              hasIdbBlob: false,
              externalUrl: String(d.externalUrl || ''),
              isCloudSynced: true,
              createdAtMs: timestampToMs(d.createdAt),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudCustomTracks(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'customTracks');
      }
    );

    const unsubEvent = onSnapshot(
      doc(db, 'events', 'active'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const resolvedStartMs =
          typeof d.startAtMs === 'number' && d.startAtMs > 0
            ? d.startAtMs
            : timestampToMs(d.startAt);
        const resolvedEndMs =
          typeof d.endAtMs === 'number' && d.endAtMs > 0
            ? d.endAtMs
            : timestampToMs(d.endAt);
        const nextEvt = normalizePavilionEvent({
          eventId: typeof d.eventId === 'string' ? d.eventId : DEFAULT_EVENT.eventId,
          enabled: Boolean(d.enabled),
          title: typeof d.title === 'string' ? d.title : DEFAULT_EVENT.title,
          description:
            typeof d.description === 'string' ? d.description : DEFAULT_EVENT.description,
          startAtMs: resolvedStartMs,
          endAtMs: resolvedEndMs,
          mode: d.mode as PavilionEvent['mode'],
          hideWhenEnded:
            typeof d.hideWhenEnded === 'boolean'
              ? d.hideWhenEnded
              : DEFAULT_EVENT.hideWhenEnded,
          skillDiscountEnabled:
            typeof d.skillDiscountEnabled === 'boolean'
              ? d.skillDiscountEnabled
              : DEFAULT_EVENT.skillDiscountEnabled,
          discountMinQty: Number(d.discountMinQty),
          discountFromPriceK: Number(d.discountFromPriceK),
          discountToPriceK: Number(d.discountToPriceK),
          discountScope: d.discountScope as PavilionEvent['discountScope'],
          introDiscountEnabled:
            typeof d.introDiscountEnabled === 'boolean'
              ? d.introDiscountEnabled
              : DEFAULT_EVENT.introDiscountEnabled,
          introDiscountMinQty: Number(d.introDiscountMinQty),
          introDiscountFromPriceK: Number(d.introDiscountFromPriceK),
          introDiscountToPriceK: Number(d.introDiscountToPriceK),
          introDiscountScope:
            d.introDiscountScope as PavilionEvent['introDiscountScope'],
          pjDiscountEnabled:
            typeof d.pjDiscountEnabled === 'boolean'
              ? d.pjDiscountEnabled
              : DEFAULT_EVENT.pjDiscountEnabled,
          pjDiscountMinQty: Number(d.pjDiscountMinQty),
          pjDiscountFromPriceK: Number(d.pjDiscountFromPriceK),
          pjDiscountToPriceK: Number(d.pjDiscountToPriceK),
          pjDiscountScope: d.pjDiscountScope as PavilionEvent['pjDiscountScope'],
          shareLabel: typeof d.shareLabel === 'string' ? d.shareLabel : '',
          sharePreviewVideoUrl:
            typeof d.sharePreviewVideoUrl === 'string' ? d.sharePreviewVideoUrl : '',
          hasShareReward: Boolean(d.hasShareReward),
        });
        setPavilionEvent(nextEvt);
        setEventNowMs(Date.now());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'events/active');
      }
    );

    return () => {
      unsubSettings();
      unsubPoll();
      unsubSamples();
      unsubNotes();
      unsubTracks();
      unsubEvent();
    };
  }, [authReady]);

  // Admin-only Firestore sync (orders inbox & private webhook)
  useEffect(() => {
    if (!authReady || !isOwnerUnlocked) {
      setCloudOrdersInbox([]);
      return;
    }

    const ordersQuery = query(collection(db, 'orders'), limit(100));
    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: OrderTicket[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              ticketId: String(d.ticketId || '#NG-0000'),
              date: String(d.date || ''),
              client: String(d.client || ''),
              contact: String(d.contact || ''),
              payerTransferInfo:
                typeof d.payerTransferInfo === 'string' ? d.payerTransferInfo : '',
              serviceName: String(d.serviceName || ''),
              qty: Number(d.qty) || 1,
              vibe: String(d.vibe || ''),
              aspect: String(d.aspect || '9:16'),
              codes: Array.isArray(d.codes)
                ? d.codes.filter((c): c is string => typeof c === 'string')
                : [],
              needPrivacy: Boolean(d.needPrivacy),
              idea: String(d.idea || ''),
              priceDisplay: String(d.priceDisplay || ''),
              status: (d.status || 'pending') as OrderTicket['status'],
              paymentSessionId:
                typeof d.paymentSessionId === 'string' ? d.paymentSessionId : '',
              paymentCode:
                typeof d.paymentCode === 'string' ? d.paymentCode : '',
              amountVnd: typeof d.amountVnd === 'number' ? d.amountVnd : 0,
              sampleIds: Array.isArray(d.sampleIds)
                ? d.sampleIds.filter((s): s is string => typeof s === 'string')
                : [],
              paidAmountVnd:
                typeof d.paidAmountVnd === 'number' ? d.paidAmountVnd : 0,
              transferDate:
                typeof d.transferDate === 'string' ? d.transferDate : '',
              transferGateway:
                typeof d.transferGateway === 'string' ? d.transferGateway : '',
              transferContent:
                typeof d.transferContent === 'string' ? d.transferContent : '',
              transferDescription:
                typeof d.transferDescription === 'string'
                  ? d.transferDescription
                  : '',
              transferRef:
                typeof d.transferRef === 'string' ? d.transferRef : '',
              transferMethod:
                typeof d.transferMethod === 'string' ? d.transferMethod : '',
              createdAtMs: timestampToMs(d.createdAt),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudOrdersInbox(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    void getDoc(doc(db, 'settings', 'private'))
      .then((snap) => {
        if (!snap.exists()) return;
        const priv = snap.data();
        const webhook = String(priv.discordWebhook || '');
        const cloudName = String(priv.cloudinaryCloudName || '');
        const uploadPreset = String(priv.cloudinaryUploadPreset || '');
        setSettings((prev) => ({
          ...prev,
          discordWebhook: webhook,
          cloudinaryCloudName: cloudName,
          cloudinaryUploadPreset: uploadPreset,
        }));
        setSettingsDraft((prev) => ({
          ...prev,
          discordWebhook: webhook,
          cloudinaryCloudName: cloudName,
          cloudinaryUploadPreset: uploadPreset,
        }));
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/private');
      });

    return () => {
      unsubOrders();
    };
  }, [authReady, isOwnerUnlocked]);

  // Hydrate /sampleVault secrets when Admin opens Động Phủ Chủ Các so broken/old-cloud QRs are detected accurately
  useEffect(() => {
    if (!authReady || !isOwnerUnlocked) {
      setVaultBySampleId({});
      return;
    }
    if (!showAdminModal) return;

    let cancelled = false;
    void getDocs(query(collection(db, 'sampleVault'), limit(300)))
      .then((snap) => {
        if (cancelled) return;
        const map: Record<string, SampleVaultSecret> = {};
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          map[docSnap.id] = {
            sampleId: String(d.sampleId || docSnap.id),
            qrUrls: Array.isArray(d.qrUrls)
              ? d.qrUrls.filter((u): u is string => typeof u === 'string')
              : [],
            drvUrl: typeof d.drvUrl === 'string' ? d.drvUrl : '',
            deliveryNote:
              typeof d.deliveryNote === 'string' ? d.deliveryNote : '',
            updatedAtMs: timestampToMs(d.updatedAt),
          };
        });
        setVaultBySampleId(map);
      })
      .catch(() => {
        // Non-fatal: individual edits still fetch per-sample vault doc
      });

    // Hydrate Admin Event draft + time-locked event reward secrets (/events/active_reward)
    setEventFormError('');
    setPendingEventQrFiles([]);
    setEventDraft((prev) => ({
      ...prev,
      enabled: pavilionEvent.enabled,
      title: pavilionEvent.title,
      description: pavilionEvent.description,
      startLocalInput: toDatetimeLocalInputValue(pavilionEvent.startAtMs),
      endLocalInput: toDatetimeLocalInputValue(pavilionEvent.endAtMs),
      mode: pavilionEvent.mode,
      hideWhenEnded: pavilionEvent.hideWhenEnded,
      skillDiscountEnabled: pavilionEvent.skillDiscountEnabled,
      discountMinQty: String(pavilionEvent.discountMinQty),
      discountFromPriceK: String(pavilionEvent.discountFromPriceK),
      discountToPriceK: String(pavilionEvent.discountToPriceK),
      discountScope: 'flat_price',
      introDiscountEnabled: pavilionEvent.introDiscountEnabled,
      introDiscountMinQty: String(pavilionEvent.introDiscountMinQty),
      introDiscountFromPriceK: String(pavilionEvent.introDiscountFromPriceK),
      introDiscountToPriceK: String(pavilionEvent.introDiscountToPriceK),
      introDiscountScope: 'flat_price',
      pjDiscountEnabled: pavilionEvent.pjDiscountEnabled,
      pjDiscountMinQty: String(pavilionEvent.pjDiscountMinQty),
      pjDiscountFromPriceK: String(pavilionEvent.pjDiscountFromPriceK),
      pjDiscountToPriceK: String(pavilionEvent.pjDiscountToPriceK),
      pjDiscountScope: 'flat_price',
      shareLabel: pavilionEvent.shareLabel,
      sharePreviewVideoUrl: pavilionEvent.sharePreviewVideoUrl,
    }));

    void getDoc(doc(db, 'events', 'active_reward'))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const d = snap.data();
        const qrList = Array.isArray(d.qrUrls)
          ? d.qrUrls.filter((u): u is string => typeof u === 'string')
          : [];
        setEventDraft((prev) => ({
          ...prev,
          shareQrUrlsText: qrList.join('\n'),
          shareDrvUrl: typeof d.drvUrl === 'string' ? d.drvUrl : '',
          shareNote: typeof d.note === 'string' ? d.note : '',
        }));
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.GET, 'events/active_reward');
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, isOwnerUnlocked, showAdminModal, pavilionEvent]);

  const savedPaymentReceiptsRef = useRef(savedPaymentReceipts);
  savedPaymentReceiptsRef.current = savedPaymentReceipts;

  // Persist buyer's saved VietQR payment receipts locally so they can re-open paid codes anytime
  useEffect(() => {
    safeSetStorage('vdc_saved_payment_receipts_v1', savedPaymentReceipts.slice(0, 20));
  }, [savedPaymentReceipts]);

  // Real-time listener for active VietQR PaymentSession (/paymentSessions/{sessionId})
  useEffect(() => {
    if (!authReady || !activePaymentSessionId) {
      setActivePaymentSession(null);
      setLoadingPaymentSession(false);
      prevPaymentStatusRef.current = null;
      return;
    }

    setLoadingPaymentSession(true);
    const unsubSession = onSnapshot(
      doc(db, 'paymentSessions', activePaymentSessionId),
      (snap) => {
        setLoadingPaymentSession(false);
        if (!snap.exists()) {
          const localRec = savedPaymentReceiptsRef.current.find(
            (r) => r.sessionId === activePaymentSessionId
          );
          if (localRec && localRec.status === 'rejected_zalopay') {
            setActivePaymentSession({
              id: localRec.sessionId,
              orderId: '',
              ticketId: localRec.ticketId,
              paymentCode: localRec.paymentCode,
              amountVnd: localRec.amountVnd,
              paidAmountVnd: localRec.amountVnd,
              status: 'rejected_zalopay',
              sampleIds: [],
              itemLabels: localRec.itemLabels,
              sepayTxId: '',
              deliveredItems: [],
            });
          } else {
            setActivePaymentSession(null);
          }
          return;
        }
        const d = snap.data();
        const rawItems = Array.isArray(d.deliveredItems) ? d.deliveredItems : [];
        const deliveredItems: DeliveredCodeItem[] = rawItems.map((it) => {
          const obj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
          return {
            sampleId: String(obj.sampleId || ''),
            code: String(obj.code || '#S01'),
            title: String(obj.title || 'Mẫu Code'),
            qrUrls: Array.isArray(obj.qrUrls)
              ? obj.qrUrls.filter((u): u is string => typeof u === 'string')
              : [],
            drvUrl: typeof obj.drvUrl === 'string' ? obj.drvUrl : '',
            deliveryNote: typeof obj.deliveryNote === 'string' ? obj.deliveryNote : '',
          };
        });

        const parsedStatus = (d.status || 'pending') as PaymentSession['status'];
        const parsed: PaymentSession = {
          id: snap.id,
          orderId: String(d.orderId || ''),
          ticketId: String(d.ticketId || ''),
          paymentCode: String(d.paymentCode || ''),
          amountVnd: Number(d.amountVnd) || 0,
          paidAmountVnd: Number(d.paidAmountVnd) || 0,
          status: parsedStatus,
          sampleIds: Array.isArray(d.sampleIds)
            ? d.sampleIds.filter((s): s is string => typeof s === 'string')
            : [],
          itemLabels: Array.isArray(d.itemLabels)
            ? d.itemLabels.filter((s): s is string => typeof s === 'string')
            : [],
          sepayTxId: String(d.sepayTxId || ''),
          deliveredItems: parsedStatus === 'rejected_zalopay' ? [] : deliveredItems,
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };

        if (
          prevPaymentStatusRef.current === 'pending' &&
          parsed.status === 'paid'
        ) {
          triggerToast('🎉 Thanh toán thành công! Toàn bộ Code đã tự động mở khoá!');
        } else if (
          prevPaymentStatusRef.current === 'pending' &&
          parsed.status === 'rejected_zalopay'
        ) {
          triggerToast('🚫 Bạn đã dùng ZaloPay! Nên sẽ không có code.');
        }
        prevPaymentStatusRef.current = parsed.status;
        setActivePaymentSession(parsed);

        setSavedPaymentReceipts((prev) => {
          const exists = prev.some((r) => r.sessionId === parsed.id);
          const nextEntry: SavedPaymentReceipt = {
            sessionId: parsed.id,
            paymentCode: parsed.paymentCode,
            ticketId: parsed.ticketId,
            amountVnd: parsed.amountVnd,
            itemLabels: parsed.itemLabels,
            status: parsed.status,
            savedAtMs: Date.now(),
          };
          if (!exists) return [nextEntry, ...prev].slice(0, 20);
          return prev.map((r) =>
            r.sessionId === parsed.id ? { ...r, status: parsed.status } : r
          );
        });
      },
      (error) => {
        setLoadingPaymentSession(false);
        handleFirestoreError(
          error,
          OperationType.GET,
          `paymentSessions/${activePaymentSessionId}`
        );
      }
    );

    return () => {
      unsubSession();
    };
  }, [authReady, activePaymentSessionId, triggerToast]);

  // Hydrate custom music blobs from IndexedDB and revoke on unmount
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    (async () => {
      const mMap: Record<string, string> = {};
      for (const t of customTracks) {
        if (t.hasIdbBlob) {
          let blob = await loadMediaBlob(`music_${t.id}`);
          if (blob) {
            if (String(blob.type || '').toLowerCase().startsWith('video/')) {
              const extracted = await extractPureAudioBlob(blob);
              if (extracted !== blob) {
                blob = extracted;
                await saveMediaBlob(`music_${t.id}`, blob);
              }
            }
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            mMap[t.id] = url;
          }
        }
      }
      if (!cancelled) {
        setCustomTrackUrlsMap(mMap);
      } else {
        createdUrls.forEach(safeRevokeObjectUrl);
      }
    })();
    return () => {
      cancelled = true;
      createdUrls.forEach(safeRevokeObjectUrl);
    };
  }, [customTracks]);

  // Hydrate lightweight QR image blobs ONLY when fortune modal is open (videos load on-demand per visible card)
  useEffect(() => {
    if (activeModal !== 'fortuneSlip' || !fortuneSample) return;
    if (!Array.isArray(fortuneSample.qrKeys) || fortuneSample.qrKeys.length === 0) {
      return;
    }
    let cancelled = false;
    const createdUrls: string[] = [];
    const sampleId = fortuneSample.id;
    const sampleCode = fortuneSample.code || 'QR';
    const qrKeys = fortuneSample.qrKeys;

    (async () => {
      const list: QrAsset[] = [];
      for (let i = 0; i < qrKeys.length; i++) {
        const qb = await loadMediaBlob(qrKeys[i]);
        if (qb) {
          const url = URL.createObjectURL(qb);
          createdUrls.push(url);
          list.push({
            url,
            name: `${sampleCode.replace('#', '')}_QR_${i + 1}.png`,
          });
        }
      }
      if (!cancelled) {
        setQrUrlsMap((prev) => ({ ...prev, [sampleId]: list }));
      } else {
        createdUrls.forEach(safeRevokeObjectUrl);
      }
    })();

    return () => {
      cancelled = true;
      createdUrls.forEach(safeRevokeObjectUrl);
      setQrUrlsMap((prev) => {
        if (!(sampleId in prev)) return prev;
        const next = { ...prev };
        delete next[sampleId];
        return next;
      });
    };
  }, [activeModal, fortuneSample]);

  // Revoke any temporary admin video preview Object URLs when unmounting
  const previewUrlsCleanupRef = useRef({
    sample: '',
    leftPoll: '',
    rightPoll: '',
  });
  previewUrlsCleanupRef.current = {
    sample: pendingVideoPreview,
    leftPoll: leftPollPreviewUrl,
    rightPoll: rightPollPreviewUrl,
  };
  useEffect(() => {
    return () => {
      safeRevokeObjectUrl(previewUrlsCleanupRef.current.sample);
      safeRevokeObjectUrl(previewUrlsCleanupRef.current.leftPoll);
      safeRevokeObjectUrl(previewUrlsCleanupRef.current.rightPoll);
      revokeScannedQrPreviews(
        stagedQrRowsCleanupRef.current.map((r) => r.scan)
      );
    };
  }, []);

  /* -------------------- XỬ LÝ GÓC NHẠC -------------------- */
  const playableTracks = useMemo<PlayableTrack[]>(() => {
    const list: PlayableTrack[] = [];
    customTracks.forEach((t) => {
      const localBlobUrl = customTrackUrlsMap[t.id];
      const rawExt = (t.externalUrl || '').trim();
      const primarySrc =
        localBlobUrl || deriveCloudinaryAudioStreamUrl(rawExt);
      if (primarySrc) {
        list.push({
          id: t.id,
          name: t.name,
          type: 'audio',
          src: primarySrc,
          fallbackSrc:
            !localBlobUrl && rawExt && rawExt !== primarySrc
              ? rawExt
              : undefined,
        });
      }
    });
    if (settings.customMp3Url) {
      const rawLegacy = settings.customMp3Url.trim();
      const derivedLegacy = deriveCloudinaryAudioStreamUrl(rawLegacy);
      if (derivedLegacy) {
        list.push({
          id: 'legacy_mp3',
          name: 'Nhạc riêng Chủ Các',
          type: 'audio',
          src: derivedLegacy,
          fallbackSrc:
            rawLegacy !== derivedLegacy ? rawLegacy : undefined,
        });
      }
    }
    return list;
  }, [customTracks, customTrackUrlsMap, settings.customMp3Url]);

  // Pre-attach metadata for the active track as soon as Firestore delivers customTracks
  // so tapping "Bước Vào Tàng Ảnh Các" or "Bật" starts playback immediately without cold handshake delay
  useEffect(() => {
    const audio = customAudioRef.current;
    if (!audio || playableTracks.length === 0) return;
    const safeIdx =
      trackIndex >= 0 && trackIndex < playableTracks.length ? trackIndex : 0;
    const chosen = playableTracks[safeIdx] || playableTracks[0];
    if (!chosen?.src) return;

    const currentStillExists = playableTracks.some(
      (tr) =>
        tr.src === loadedAudioSrcRef.current ||
        tr.fallbackSrc === loadedAudioSrcRef.current
    );
    if (!loadedAudioSrcRef.current || !currentStillExists) {
      loadedAudioSrcRef.current = chosen.src;
      audio.src = chosen.src;
      audio.load();
    }
  }, [playableTracks, trackIndex]);

  const stopMusic = useCallback((manual = true) => {
    playAttemptIdRef.current += 1;
    if (manual) {
      userStoppedMusicRef.current = true;
      waitingGestureAutoMusicRef.current = false;
    }
    if (customAudioRef.current) {
      customAudioRef.current.pause();
    }
    setMusicLoading(false);
    setMusicPlaying(false);
  }, []);

  const startMusic = useCallback(
    (
      targetIdx = trackIndex,
      opts?: { silentIfBlocked?: boolean; manual?: boolean }
    ) => {
      if (opts?.manual) {
        userStoppedMusicRef.current = false;
        waitingGestureAutoMusicRef.current = false;
      }
      if (playableTracks.length === 0) {
        if (opts?.manual) {
          triggerToast('🎵 Hiện chưa có bài nhạc nào trong Góc nhạc.');
        }
        return;
      }
      const safeIdx =
        typeof targetIdx === 'number' &&
        targetIdx >= 0 &&
        targetIdx < playableTracks.length
          ? targetIdx
          : 0;
      const chosen = playableTracks[safeIdx] || playableTracks[0];
      const audio = customAudioRef.current;
      if (!chosen?.src || !audio) return;

      const attemptId = ++playAttemptIdRef.current;
      const tryPlayUrl = async (urlToPlay: string, fallbackUrl?: string) => {
        if (loadedAudioSrcRef.current !== urlToPlay || audio.error) {
          audio.pause();
          loadedAudioSrcRef.current = urlToPlay;
          audio.src = urlToPlay;
          audio.load();
        }
        setMusicLoading(true);
        try {
          await audio.play();
          if (playAttemptIdRef.current !== attemptId) return;
          waitingGestureAutoMusicRef.current = false;
          setMusicLoading(false);
          setMusicPlaying(true);
        } catch (err) {
          if (playAttemptIdRef.current !== attemptId) return;
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: string }).name || '')
              : '';
          if (errName === 'AbortError') {
            setMusicLoading(false);
            return;
          }
          if (errName === 'NotAllowedError') {
            setMusicLoading(false);
            setMusicPlaying(false);
            waitingGestureAutoMusicRef.current = true;
            if (!opts?.silentIfBlocked) {
              triggerToast('🎵 Chạm lại nút Bật để phát nhạc!');
            }
            return;
          }
          if (fallbackUrl && fallbackUrl !== urlToPlay) {
            loadedAudioSrcRef.current = '';
            await tryPlayUrl(fallbackUrl, undefined);
            return;
          }
          setMusicLoading(false);
          setMusicPlaying(false);
          if (!opts?.silentIfBlocked) {
            triggerToast(
              '⚠️ Không tải được tệp nhạc này — hãy kiểm tra mạng hoặc tải lại bài nhạc trong Chủ Các!'
            );
          }
        }
      };

      void tryPlayUrl(chosen.src, chosen.fallbackSrc);
    },
    [trackIndex, playableTracks, triggerToast]
  );

  // Auto-start background music once inside the Pavilion when tracks finish loading from Firestore
  useEffect(() => {
    if (!entered) {
      autoStartedTrackCountRef.current = 0;
      return;
    }
    if (playableTracks.length === 0) return;
    if (userStoppedMusicRef.current || musicPlaying) return;
    if (autoStartedTrackCountRef.current === 0) {
      autoStartedTrackCountRef.current = playableTracks.length;
      startMusic(trackIndex, { silentIfBlocked: true });
    }
  }, [entered, playableTracks.length, musicPlaying, trackIndex, startMusic]);

  // If browser autoplay policy blocked unmuted playback prior to user gesture, start on first touch/click anywhere
  useEffect(() => {
    if (!entered || playableTracks.length === 0 || musicPlaying) return;
    const handleFirstInteraction = (ev: Event) => {
      if (userStoppedMusicRef.current) return;
      if (!waitingGestureAutoMusicRef.current) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-music-control="1"]')) {
        return;
      }
      waitingGestureAutoMusicRef.current = false;
      startMusic(trackIndex, { silentIfBlocked: true });
    };
    window.addEventListener('pointerdown', handleFirstInteraction, {
      passive: true,
    });
    window.addEventListener('touchstart', handleFirstInteraction, {
      passive: true,
    });
    window.addEventListener('keydown', handleFirstInteraction);
    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, [entered, playableTracks.length, musicPlaying, trackIndex, startMusic]);

  const handlePickCustomMusicFile = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size <= 0) {
      triggerToast(
        '⚠️ Tệp này đang bị rỗng (0 KB) — có thể tải về bị lỗi hoặc chưa tải xong. Hãy kiểm tra lại tệp trên máy!'
      );
      e.target.value = '';
      return;
    }
    setPendingTrackFile(file);
    setPendingTrackFileName(file.name);
    if (!newTrackTitle.trim()) {
      setNewTrackTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleSaveNewMusicTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTrackFile && !newTrackLink.trim()) {
      triggerToast('⚠️ Hãy chọn tệp nhạc/video từ máy hoặc dán link nhạc!');
      return;
    }
    const id = `track_${Date.now()}`;
    const name =
      newTrackTitle.trim() ||
      (pendingTrackFile
        ? pendingTrackFile.name.replace(/\.[^/.]+$/, '')
        : 'Bản nhạc mới');

    let hasIdbBlob = false;
    let uploadedAudioUrl = '';
    if (pendingTrackFile) {
      setExtractingAudio(true);
      try {
        if (cloudinaryConfigured && isOwnerUnlocked) {
          // Upload the original compressed audio/video file directly to Cloudinary
          // instead of decoding long mixes into huge uncompressed WAVs in mobile RAM.
          const realExt = inferUploadFileExtension(
            pendingTrackFile,
            'video',
            pendingTrackFile.name
          );
          const uploaded = await uploadBlobToCloudinary(pendingTrackFile, {
            cloudName: settings.cloudinaryCloudName || '',
            uploadPreset: settings.cloudinaryUploadPreset || '',
            resourceType: 'video',
            fileName: `${id}.${realExt}`,
            folder: 'van_diep_cac/music',
          });
          uploadedAudioUrl = deriveCloudinaryAudioStreamUrl(uploaded.secureUrl);
          // Warm Cloudinary CDN f_mp3 transcode immediately in background so first play is instant
          void fetch(uploadedAudioUrl, {
            headers: { Range: 'bytes=0-1023' },
          }).catch(() => {});
          hasIdbBlob = false;
        } else {
          const pureAudioBlob = await extractPureAudioBlob(pendingTrackFile);
          await saveMediaBlob(`music_${id}`, pureAudioBlob);
          const liveUrl = URL.createObjectURL(pureAudioBlob);
          setCustomTrackUrlsMap((prev) => ({ ...prev, [id]: liveUrl }));
          hasIdbBlob = true;
        }
      } catch (err) {
        triggerToast(
          `⚠️ ${
            err instanceof Error
              ? err.message
              : 'Không thể tải nhạc lên Cloudinary!'
          }`
        );
        return;
      } finally {
        setExtractingAudio(false);
      }
    }

    const cleanLink = uploadedAudioUrl || sanitizeExternalUrl(newTrackLink, 1500);
    if (!hasIdbBlob && !cleanLink) {
      triggerToast('⚠️ Link nhạc ngoài phải bắt đầu bằng http:// hoặc https://!');
      return;
    }

    const newRecord: CustomTrackRecord = {
      id,
      name,
      hasIdbBlob,
      externalUrl: hasIdbBlob ? '' : cleanLink,
      isCloudSynced: false,
    };

    if (!hasIdbBlob && isOwnerUnlocked) {
      const payload = buildCustomTrackFirestoreFields(newRecord);
      if (payload) {
        try {
          await setDoc(doc(db, 'customTracks', id), {
            ...payload,
            createdAt: serverTimestamp(),
          });
          newRecord.isCloudSynced = true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `customTracks/${id}`);
        }
      }
    } else {
      setLocalCustomTracks((prev) => [newRecord, ...prev]);
    }

    setNewTrackTitle('');
    setNewTrackLink('');
    setPendingTrackFile(null);
    setPendingTrackFileName('');
    setTrackIndex(0);
    triggerToast(
      newRecord.isCloudSynced
        ? `☁️ Đã tải & đồng bộ bài "${name}" lên Góc nhạc cho mọi khách!`
        : `🎵 Đã tách & lưu nhạc "${name}" vào Góc nhạc trên máy này!`
    );
  };

  const handleDeleteCustomTrack = async (track: CustomTrackRecord) => {
    if (track.hasIdbBlob) {
      await deleteMediaBlob(`music_${track.id}`);
    }
    if (track.isCloudSynced && isOwnerUnlocked) {
      try {
        await deleteDoc(doc(db, 'customTracks', track.id));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `customTracks/${track.id}`
        );
      }
    }
    setLocalCustomTracks((prev) => prev.filter((x) => x.id !== track.id));
    setTrackIndex(0);
    stopMusic();
    triggerToast(`🗑️ Đã xoá bài "${track.name}"`);
  };

  /* -------------------- ĐÀI BÌNH CHỌN SKILL -------------------- */
  const isPollEnabled = skillPoll.enabled !== false;
  const [togglingPollEnabled, setTogglingPollEnabled] = useState(false);
  const userVotedChoice = votedPollsMap[skillPoll.pollId] || null;
  const {
    total: totalPollVotes,
    leftPercent,
    rightPercent,
  } = calculatePollPercentages(skillPoll.leftVotes, skillPoll.rightVotes);

  const handleTogglePollEnabled = async (nextEnabled: boolean) => {
    const prevEnabled = skillPoll.enabled !== false;
    const nextPoll: SkillPoll = {
      ...skillPoll,
      enabled: nextEnabled,
    };
    setSkillPoll(nextPoll);
    if (!isOwnerUnlocked) {
      triggerToast(
        nextEnabled
          ? '🟢 Đã bật hiển thị Đài Bình Chọn!'
          : '⚪ Đã tắt & ẩn Đài Bình Chọn khỏi trang chủ!'
      );
      return;
    }

    setTogglingPollEnabled(true);
    try {
      await setDoc(doc(db, 'polls', 'active'), {
        ...buildPollFirestoreFields(nextPoll),
        updatedAt: serverTimestamp(),
      });
      setHasCloudPoll(true);
      triggerToast(
        nextEnabled
          ? '🟢 Đã bật hiển thị Đài Bình Chọn lên trang chủ!'
          : '⚪ Đã tắt & ẩn Đài Bình Chọn khỏi trang chủ!'
      );
    } catch (error) {
      setSkillPoll((prev) => ({ ...prev, enabled: prevEnabled }));
      handleFirestoreError(error, OperationType.UPDATE, 'polls/active');
    } finally {
      setTogglingPollEnabled(false);
    }
  };

  const handleDirectSingleVote = async (side: 'left' | 'right') => {
    if (!isPollEnabled) return;
    if (userVotedChoice || voteLockRef.current) {
      triggerToast('⚔️ Mỗi người chỉ được bình chọn duy nhất 1 lần!');
      return;
    }
    voteLockRef.current = true;
    setVotedPollsMap((prev) => ({ ...prev, [skillPoll.pollId]: side }));
    setSkillPoll((prev) => ({
      ...prev,
      leftVotes:
        side === 'left' ? (Number(prev.leftVotes) || 0) + 1 : prev.leftVotes,
      rightVotes:
        side === 'right' ? (Number(prev.rightVotes) || 0) + 1 : prev.rightVotes,
    }));

    if (hasCloudPoll) {
      try {
        await updateDoc(doc(db, 'polls', 'active'), {
          [side === 'left' ? 'leftVotes' : 'rightVotes']: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'polls/active');
      }
    }

    setTimeout(() => {
      voteLockRef.current = false;
    }, 400);
    triggerToast('✓ Đã ghi nhận lá phiếu duy nhất của bạn!');
  };

  /* -------------------- KHOÁ VIP, THẢ TIM & GIEO QUẺ -------------------- */
  const isSampleLockedForVisitor = useCallback(
    (sample: SampleItem) =>
      Boolean(sample?.locked) &&
      !isOwnerUnlocked &&
      !vipUnlockedMap.__global_vip__ &&
      !vipUnlockedMap[sample.id],
    [isOwnerUnlocked, vipUnlockedMap]
  );

  const handleToggleSingleLike = async (
    sampleId: string,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const already = Boolean(likedMap[sampleId]);
    const target = samples.find((s) => s.id === sampleId);
    setLikedMap((prev) => ({ ...prev, [sampleId]: !already }));

    if (target?.isCloudSynced) {
      try {
        await updateDoc(doc(db, 'samples', sampleId), {
          likes: increment(already ? -1 : 1),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `samples/${sampleId}`);
      }
      return;
    }

    setLocalSamples((prev) =>
      prev.map((s) =>
        s.id === sampleId
          ? {
              ...s,
              likes: Math.max(0, (Number(s.likes) || 0) + (already ? -1 : 1)),
            }
          : s
      )
    );
  };

  const publicCodeSamples = useMemo(
    () =>
      samples.filter(
        (s) =>
          !isSampleLockedForVisitor(s) &&
          ['skill_qr', 'idea_qr', 'long_drv'].includes(s.codeType)
      ),
    [samples, isSampleLockedForVisitor]
  );

  const remainingFortuneDraws = getRemainingFortuneDraws(
    fortuneDailyState,
    getLocalDateKey()
  );

  useEffect(() => {
    if (activeModal !== 'fortuneSlip' && fortuneTimerRef.current) {
      clearTimeout(fortuneTimerRef.current);
      fortuneTimerRef.current = null;
      setFortuneShaking(false);
    }
  }, [activeModal]);

  useEffect(() => {
    return () => {
      if (fortuneTimerRef.current) {
        clearTimeout(fortuneTimerRef.current);
      }
    };
  }, []);

  const handleDrawFortuneSample = () => {
    if (fortuneShaking) return;

    if (publicCodeSamples.length === 0) {
      setFortuneLimitReached(false);
      setFortuneSample(null);
      setFortuneMissBlessing(null);
      setFortuneShaking(false);
      setActiveModal('fortuneSlip');
      return;
    }

    const todayKey = getLocalDateKey();
    const currentRemaining = getRemainingFortuneDraws(
      fortuneDailyState,
      todayKey
    );

    if (currentRemaining <= 0) {
      const lastToday =
        fortuneDailyState.dateKey === todayKey && fortuneDailyState.lastSampleId
          ? publicCodeSamples.find(
              (s) => s.id === fortuneDailyState.lastSampleId
            ) || null
          : null;
      setFortuneLimitReached(true);
      setFortuneShaking(false);
      setFortuneMissBlessing(null);
      setFortuneSample(lastToday);
      setActiveModal('fortuneSlip');
      triggerToast(
        `🌙 Bạn đã hết ${DAILY_FORTUNE_LIMIT}/${DAILY_FORTUNE_LIMIT} lượt gieo quẻ hôm nay! Quay lại ngày mai nhé.`
      );
      return;
    }

    const pool =
      publicCodeSamples.length > 1 &&
      fortuneDailyState.dateKey === todayKey &&
      fortuneDailyState.lastSampleId
        ? publicCodeSamples.filter(
            (s) => s.id !== fortuneDailyState.lastSampleId
          )
        : publicCodeSamples;

    // 35% chance to drop a code; 65% chance to receive a poetic blessing slip without code
    const outcome = rollFortuneOutcome(pool);
    const result = consumeFortuneDraw(
      fortuneDailyState,
      todayKey,
      outcome.won ? outcome.sample.id : undefined
    );
    if (!result.allowed) {
      setFortuneLimitReached(true);
      setFortuneShaking(false);
      setActiveModal('fortuneSlip');
      return;
    }

    if (fortuneTimerRef.current) {
      clearTimeout(fortuneTimerRef.current);
    }

    // Commit daily draw immediately so closing mid-animation cannot reroll for free
    setFortuneDailyState(result.nextState);
    setFortuneLimitReached(false);
    setFortuneSample(null);
    setFortuneMissBlessing(null);
    setFortuneShaking(true);
    setActiveModal('fortuneSlip');

    fortuneTimerRef.current = setTimeout(() => {
      fortuneTimerRef.current = null;
      setFortuneShaking(false);
      if (outcome.won) {
        setFortuneSample(outcome.sample);
        setFortuneMissBlessing(null);
        triggerToast(`🎉 Đại Cát! Bạn rút trúng code ${outcome.sample.code}!`);
      } else {
        setFortuneSample(null);
        setFortuneMissBlessing(outcome.blessing);
        triggerToast('🍃 Quẻ Bình An — lần gieo này chưa rớt code!');
      }
    }, 1750);
  };

  /* -------------------- NƠI MUA SKILL -------------------- */
  const handleOpenSkillShopFromCard = (
    sample: SampleItem,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    if (isSampleLockedForVisitor(sample)) {
      setPendingVipSample(sample);
      setVipInputPin('');
      setActiveModal('vipPrompt');
      return;
    }
    setSelectedSkillIds((prev) =>
      prev.includes(sample.id) ? prev : [...prev, sample.id]
    );
    setMintedTicket(null);
    setTalismanSent(false);
    setSkillError('');
    setActiveModal('skillShop');
  };

  const handleToggleUniqueSkill = (sample: SampleItem) => {
    setSelectedSkillIds((prev) =>
      prev.includes(sample.id)
        ? prev.filter((id) => id !== sample.id)
        : [...prev, sample.id]
    );
  };

  const selectedSkillObjects = useMemo(
    () => samples.filter((s) => selectedSkillIds.includes(s.id)),
    [samples, selectedSkillIds]
  );

  const skillShopPricing = useMemo(
    () =>
      calculateCheckoutPricingBreakdown(
        selectedSkillObjects,
        skillNeedPrivacy,
        pavilionEvent,
        eventNowMs
      ),
    [selectedSkillObjects, skillNeedPrivacy, pavilionEvent, eventNowMs]
  );

  const skillShopEstimateText = skillShopPricing.estimateText;
  const skillShopExactVnd = skillShopPricing.exactTotalVnd;

  const skillShopMissingPriceCodes = useMemo(
    () => getUnpricedSamples(selectedSkillObjects).map((s) => s.code),
    [selectedSkillObjects]
  );

  const handleFetchActiveShareReward =
    useCallback(async (): Promise<PavilionEventReward | null> => {
      try {
        const snap = await getDoc(doc(db, 'events', 'active_reward'));
        if (!snap.exists()) return null;
        const d = snap.data();
        return {
          eventId: typeof d.eventId === 'string' ? d.eventId : pavilionEvent.eventId,
          qrUrls: Array.isArray(d.qrUrls)
            ? d.qrUrls.filter((u): u is string => typeof u === 'string')
            : [],
          drvUrl: typeof d.drvUrl === 'string' ? d.drvUrl : '',
          note: typeof d.note === 'string' ? d.note : '',
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'events/active_reward');
      }
    }, [pavilionEvent.eventId]);

  const handleQuickToggleEventEnabled = async (nextEnabled: boolean) => {
    if (!isOwnerUnlocked) return;
    setTogglingEvent(true);
    try {
      const updatedEvt: PavilionEvent = normalizePavilionEvent({
        ...pavilionEvent,
        enabled: nextEnabled,
        discountScope: 'flat_price',
        introDiscountScope: 'flat_price',
        pjDiscountScope: 'flat_price',
      });
      const payload = buildPavilionEventFirestoreFields(updatedEvt);
      await setDoc(doc(db, 'events', 'active'), {
        ...payload,
        startAt: Timestamp.fromMillis(payload.startAtMs),
        endAt: Timestamp.fromMillis(payload.endAtMs),
        updatedAt: serverTimestamp(),
      });
      setPavilionEvent(updatedEvt);
      setEventDraft((prev) => ({
        ...prev,
        enabled: nextEnabled,
        discountScope: 'flat_price',
        introDiscountScope: 'flat_price',
        pjDiscountScope: 'flat_price',
      }));
      setEventNowMs(Date.now());
      triggerToast(
        nextEnabled
          ? '🎉 Đã bật Mục Sự Kiện trên trang chủ!'
          : '🌙 Đã tắt & ẩn Mục Sự Kiện!'
      );
    } catch (error) {
      triggerToast('⚠️ Không thể cập nhật trạng thái sự kiện lúc này.');
      handleFirestoreError(error, OperationType.WRITE, 'events/active');
    } finally {
      setTogglingEvent(false);
    }
  };

  const handleSavePavilionEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerUnlocked) return;
    setEventFormError('');

    const startAtMs = parseDatetimeLocalToMs(eventDraft.startLocalInput, false);
    const endAtMs = parseDatetimeLocalToMs(eventDraft.endLocalInput, true);
    const existingQrUrls = parseQrUrlsInput(eventDraft.shareQrUrlsText);
    const hasAnyShareAsset =
      existingQrUrls.length > 0 ||
      pendingEventQrFiles.length > 0 ||
      Boolean(sanitizeExternalUrl(eventDraft.shareDrvUrl, 1500)) ||
      Boolean(eventDraft.shareNote.trim());

    const minQtyNum = Math.floor(Number(eventDraft.discountMinQty) || 0);
    const fromKNum = Math.floor(Number(eventDraft.discountFromPriceK) || 0);
    const toKNum = Math.floor(Number(eventDraft.discountToPriceK) || 0);

    const introMinQtyNum = Math.floor(Number(eventDraft.introDiscountMinQty) || 0);
    const introFromKNum = Math.floor(Number(eventDraft.introDiscountFromPriceK) || 0);
    const introToKNum = Math.floor(Number(eventDraft.introDiscountToPriceK) || 0);

    const pjMinQtyNum = Math.floor(Number(eventDraft.pjDiscountMinQty) || 0);
    const pjFromKNum = Math.floor(Number(eventDraft.pjDiscountFromPriceK) || 0);
    const pjToKNum = Math.floor(Number(eventDraft.pjDiscountToPriceK) || 0);

    const validationErr = validateAdminEventDraft({
      title: eventDraft.title,
      startAtMs,
      endAtMs,
      mode: eventDraft.mode,
      skillDiscountEnabled: eventDraft.skillDiscountEnabled,
      discountMinQty: minQtyNum,
      discountToPriceK: toKNum,
      discountScope: 'flat_price',
      introDiscountEnabled: eventDraft.introDiscountEnabled,
      introDiscountMinQty: introMinQtyNum,
      introDiscountToPriceK: introToKNum,
      introDiscountScope: 'flat_price',
      pjDiscountEnabled: eventDraft.pjDiscountEnabled,
      pjDiscountMinQty: pjMinQtyNum,
      pjDiscountToPriceK: pjToKNum,
      pjDiscountScope: 'flat_price',
      hasAnyShareAsset,
    });
    if (validationErr) {
      setEventFormError(validationErr);
      triggerToast(validationErr);
      return;
    }

    if (pendingEventQrFiles.length > 0 && !cloudinaryConfigured) {
      const msg =
        '⚠️ Vui lòng cài Cloudinary (tab Tuỳ Chỉnh) để tải ảnh QR từ máy, hoặc dán trực tiếp link ảnh QR!';
      setEventFormError(msg);
      triggerToast(msg);
      return;
    }

    setSavingEvent(true);
    let failedPath = 'events/active_reward';
    try {
      const uploadedQrUrls: string[] = [];
      if (pendingEventQrFiles.length > 0 && cloudinaryConfigured) {
        const cloudCfg = sanitizeCloudinaryConfig(
          settings.cloudinaryCloudName,
          settings.cloudinaryUploadPreset
        );
        for (const file of pendingEventQrFiles.slice(0, 10)) {
          const up = await uploadBlobToCloudinary(file, {
            cloudName: cloudCfg.cloudName,
            uploadPreset: cloudCfg.uploadPreset,
            resourceType: 'image',
            folder: 'van_diep_cac/event_qrs',
            fileName: `event_qr_${Date.now()}.${inferUploadFileExtension(
              file,
              'image'
            )}`,
          });
          if (up.secureUrl) {
            uploadedQrUrls.push(up.secureUrl);
          }
        }
      }

      const finalQrUrls = [...uploadedQrUrls, ...existingQrUrls].slice(0, 10);
      const nextEventId = sanitizeFirestoreId(
        pavilionEvent.eventId || `evt_${Date.now()}`,
        'evt'
      );

      const rewardPayload = buildPavilionEventRewardFirestoreFields({
        eventId: nextEventId,
        qrUrls: finalQrUrls,
        drvUrl: eventDraft.shareDrvUrl,
        note: eventDraft.shareNote,
      });

      await setDoc(doc(db, 'events', 'active_reward'), {
        ...rewardPayload,
        updatedAt: serverTimestamp(),
      });

      const hasReward =
        rewardPayload.qrUrls.length > 0 ||
        Boolean(rewardPayload.drvUrl) ||
        Boolean(rewardPayload.note);

      const resolvedSkillToK = toKNum || 5;
      const resolvedIntroToK = introToKNum || 15;
      const resolvedPjToK = pjToKNum || 35;

      const nextEventObj: PavilionEvent = normalizePavilionEvent({
        eventId: nextEventId,
        enabled: eventDraft.enabled,
        title: eventDraft.title,
        description: eventDraft.description,
        startAtMs,
        endAtMs,
        mode: eventDraft.mode,
        hideWhenEnded: eventDraft.hideWhenEnded,
        skillDiscountEnabled: eventDraft.skillDiscountEnabled,
        discountMinQty: minQtyNum || 3,
        discountFromPriceK: Math.max(resolvedSkillToK + 1, fromKNum || 7),
        discountToPriceK: resolvedSkillToK,
        discountScope: 'flat_price',
        introDiscountEnabled: eventDraft.introDiscountEnabled,
        introDiscountMinQty: introMinQtyNum || 1,
        introDiscountFromPriceK: Math.max(resolvedIntroToK + 1, introFromKNum || 20),
        introDiscountToPriceK: resolvedIntroToK,
        introDiscountScope: 'flat_price',
        pjDiscountEnabled: eventDraft.pjDiscountEnabled,
        pjDiscountMinQty: pjMinQtyNum || 1,
        pjDiscountFromPriceK: Math.max(resolvedPjToK + 1, pjFromKNum || 45),
        pjDiscountToPriceK: resolvedPjToK,
        pjDiscountScope: 'flat_price',
        shareLabel: eventDraft.shareLabel,
        sharePreviewVideoUrl: eventDraft.sharePreviewVideoUrl,
        hasShareReward: hasReward,
      });

      const eventPayload = buildPavilionEventFirestoreFields(nextEventObj);
      failedPath = 'events/active';
      await setDoc(doc(db, 'events', 'active'), {
        ...eventPayload,
        startAt: Timestamp.fromMillis(eventPayload.startAtMs),
        endAt: Timestamp.fromMillis(eventPayload.endAtMs),
        updatedAt: serverTimestamp(),
      });

      setPavilionEvent(nextEventObj);
      setPendingEventQrFiles([]);
      setEventDraft((prev) => ({
        ...prev,
        shareQrUrlsText: rewardPayload.qrUrls.join('\n'),
      }));
      setEventNowMs(Date.now());
      triggerToast('🎉 Đã lưu & đồng bộ Sự Kiện lên đám mây!');
    } catch (error) {
      const msg = '⚠️ Lưu sự kiện thất bại. Vui lòng kiểm tra kết nối mạng!';
      setEventFormError(msg);
      triggerToast(msg);
      handleFirestoreError(error, OperationType.WRITE, failedPath);
    } finally {
      setSavingEvent(false);
    }
  };

  const startAutoPaymentForTicket = async (ticket: OrderTicket) => {
    if (!isBankPaymentConfigured(settings)) {
      triggerToast('⚠️ Chủ Các chưa cấu hình tài khoản ngân hàng VietQR!');
      setMintedTicket(ticket);
      return;
    }
    const exactVnd = ticket.amountVnd || 0;
    if (!exactVnd || exactVnd < 1000) {
      triggerToast('⚠️ Đơn này chưa có số tiền cố định để tạo mã VietQR.');
      setMintedTicket(ticket);
      return;
    }

    setStartingPayment(true);
    const orderDocId = sanitizeFirestoreId(
      `ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      'ord'
    );
    const sessionId = generatePaymentSessionId();
    const paymentCode = generatePaymentCode();
    const sampleIds = Array.isArray(ticket.sampleIds) ? ticket.sampleIds : [];

    const ticketWithPayment: OrderTicket = {
      ...ticket,
      id: orderDocId,
      status: 'pending',
      paymentSessionId: sessionId,
      paymentCode,
      amountVnd: exactVnd,
      sampleIds,
    };

    let failedPath = `orders/${orderDocId}`;
    try {
      const orderPayload = buildOrderFirestoreFields(ticketWithPayment, orderDocId);
      await setDoc(doc(db, 'orders', orderDocId), {
        ...orderPayload,
        createdAt: serverTimestamp(),
      });

      const baseItemLabels = ticketWithPayment.codes.length
        ? ticketWithPayment.codes
        : [`${ticketWithPayment.serviceName} (x${ticketWithPayment.qty})`];
      const sessionItemLabels = ticketWithPayment.needPrivacy
        ? [...baseItemLabels, '🔒 Phí Privacy chống leak • +10k']
        : baseItemLabels;

      const sessionPayload = buildPaymentSessionCreateFields({
        sessionId,
        orderId: orderDocId,
        ticketId: ticketWithPayment.ticketId,
        paymentCode,
        amountVnd: exactVnd,
        sampleIds,
        itemLabels: sessionItemLabels,
      });
      failedPath = `paymentSessions/${sessionId}`;
      await setDoc(doc(db, 'paymentSessions', sessionId), {
        ...sessionPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setLocalOrdersInbox((prev) => [ticketWithPayment, ...prev]);
      const newReceipt: SavedPaymentReceipt = {
        sessionId,
        paymentCode,
        ticketId: ticketWithPayment.ticketId,
        amountVnd: exactVnd,
        itemLabels: sessionPayload.itemLabels,
        status: 'pending',
        savedAtMs: Date.now(),
      };
      setSavedPaymentReceipts((prev) => [newReceipt, ...prev].slice(0, 20));
      setActivePaymentSessionId(sessionId);
      setMintedTicket(null);
      setActiveModal('paymentCheckout');
      triggerToast(`💳 Đã tạo mã VietQR ${paymentCode} — quét xong code tự mở!`);
    } catch (error) {
      setMintedTicket(ticket);
      triggerToast(
        '⚠️ Không thể tạo mã QR lúc này. Vui lòng kiểm tra kết nối mạng và thử lại!'
      );
      handleFirestoreError(error, OperationType.CREATE, failedPath);
    } finally {
      setStartingPayment(false);
    }
  };

  const handleMintSkillShopOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateSkillShopOrder({
      selectedCount: selectedSkillObjects.length,
      clientName: skillClientName,
      clientContact: skillClientContact,
      payerTransferInfo: skillPayerTransferInfo,
      needPrivacy: skillNeedPrivacy,
      agreedRules: skillAgreedRules,
    });
    if (err) {
      setSkillError(err);
      return;
    }

    setSkillError('');
    setTalismanSent(false);
    const submitNowMs = Date.now();
    const submitPricing = calculateCheckoutPricingBreakdown(
      selectedSkillObjects,
      skillNeedPrivacy,
      pavilionEvent,
      submitNowMs
    );
    const baseNote =
      skillClientNote.trim() || 'Thĩnh các mẫu skill đã tích chọn trên trang.';
    const eventPromoNote = submitPricing.discountApplied
      ? `\n[🎉 Ưu đãi Sự Kiện "${pavilionEvent.title}": Đã giảm -${formatVnd(
          submitPricing.savedVnd
        )}]`
      : '';

    const newTicket: OrderTicket = {
      ticketId: `#SK-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleString('vi-VN'),
      client: skillClientName.trim(),
      contact: skillClientContact.trim(),
      payerTransferInfo: skillPayerTransferInfo.trim(),
      serviceName: 'Mua Skill Trưng Bày',
      qty: selectedSkillObjects.length,
      vibe: 'Mỗi loại x1',
      aspect: '9:16',
      codes: submitPricing.items.map((it) =>
        formatOrderSkillLabelWithEvent(
          it.sample,
          it.effectivePriceK,
          it.originalPriceK
        )
      ),
      needPrivacy: skillNeedPrivacy,
      idea: `${baseNote}${eventPromoNote}`.slice(0, 1200),
      priceDisplay:
        submitPricing.exactTotalVnd >= 1000
          ? formatVnd(submitPricing.exactTotalVnd)
          : submitPricing.estimateText,
      amountVnd: submitPricing.exactTotalVnd,
      sampleIds: selectedSkillObjects.map((s) => s.id),
    };

    if (
      isBankPaymentConfigured(settings) &&
      submitPricing.exactTotalVnd >= 1000
    ) {
      void startAutoPaymentForTicket(newTicket);
      return;
    }
    setMintedTicket(newTicket);
  };

  /* -------------------- ĐÀI KHẮC NGỌC GIẢN — THĨNH MẪU -------------------- */
  const serviceHasPrivacy = doesOrderServiceHavePrivacy(orderService);
  const effectiveOrderPrivacy = serviceHasPrivacy && orderNeedPrivacy;

  useEffect(() => {
    setOrderError('');
  }, [orderService, orderNeedPrivacy, orderAgreedRules, orderPayerTransferInfo]);

  useEffect(() => {
    setSkillError('');
  }, [skillNeedPrivacy, skillAgreedRules, selectedSkillIds, skillPayerTransferInfo]);

  const currentEstimate = useMemo(
    () => calculateOrderEstimate(orderService, orderQty, effectiveOrderPrivacy),
    [orderService, orderQty, effectiveOrderPrivacy]
  );

  const handleToggleCodeInOrder = (sample: SampleItem) => {
    const label = formatOrderSkillLabel(sample);
    setOrderCodes((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const handleMintJadeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateJadeOrder({
      serviceId: orderService,
      clientName: orderClientName,
      clientContact: orderClientContact,
      payerTransferInfo: orderPayerTransferInfo,
      musicIdea: orderMusicIdea,
      needPrivacy: effectiveOrderPrivacy,
      agreedRules: orderAgreedRules,
    });
    if (err) {
      setOrderError(err);
      return;
    }

    setOrderError('');
    setTalismanSent(false);
    const resolvedVibe = resolveOrderStyle(orderService, orderStyle);
    const matchedSamples = resolveOrderSelectedSkills(orderCodes, samples)
      .map((r) => r.sample)
      .filter((s): s is SampleItem => Boolean(s));
    const matchedSampleIds = matchedSamples.map((s) => s.id);
    const exactOrderVnd =
      orderService === 'edit_req'
        ? 35000 * orderQty
        : orderService === 'input_code'
        ? 15000 * orderQty
        : calculateExactCheckoutAmountVnd(
            matchedSamples,
            effectiveOrderPrivacy,
            pavilionEvent,
            Date.now()
          );

    const newTicket: OrderTicket = {
      ticketId: `#NG-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleString('vi-VN'),
      client: orderClientName.trim(),
      contact: orderClientContact.trim(),
      payerTransferInfo: orderPayerTransferInfo.trim(),
      serviceName: currentEstimate.serviceName,
      qty: orderQty,
      vibe: resolvedVibe,
      aspect: orderService === 'remake_skill' ? 'Theo mẫu' : orderAspect,
      codes: orderCodes,
      needPrivacy: effectiveOrderPrivacy,
      idea: composeJadeOrderIdea(orderMusicIdea, orderExtraNote),
      priceDisplay:
        exactOrderVnd >= 1000
          ? formatVnd(exactOrderVnd)
          : currentEstimate.priceDisplay,
      amountVnd: exactOrderVnd >= 1000 ? exactOrderVnd : 0,
      sampleIds: orderService === 'remake_skill' ? matchedSampleIds : [],
    };

    if (
      orderService === 'remake_skill' &&
      isBankPaymentConfigured(settings) &&
      exactOrderVnd >= 1000
    ) {
      void startAutoPaymentForTicket(newTicket);
      return;
    }
    setMintedTicket(newTicket);
  };

  const handleStartAutoPaymentCheckout = async () => {
    if (!mintedTicket) return;
    await startAutoPaymentForTicket({
      ...mintedTicket,
      amountVnd: mintedTicket.amountVnd || skillShopExactVnd,
    });
  };

  const handleOpenSavedReceipts = () => {
    if (savedPaymentReceipts.length > 0 && !activePaymentSessionId) {
      setActivePaymentSessionId(savedPaymentReceipts[0].sessionId);
    }
    setActiveModal('paymentCheckout');
  };

  const handleSendFlyingTalisman = async () => {
    if (!mintedTicket) return;
    setSendingTalisman(true);
    const orderDocId = sanitizeFirestoreId(
      `ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      'ord'
    );
    const ticketWithId: OrderTicket = {
      ...mintedTicket,
      id: orderDocId,
      status: 'pending',
    };

    try {
      const payload = buildOrderFirestoreFields(ticketWithId, orderDocId);
      await setDoc(doc(db, 'orders', orderDocId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      setSendingTalisman(false);
      triggerToast(
        '⚠️ Không thể gửi đơn lúc này. Vui lòng kiểm tra kết nối mạng và thử lại!'
      );
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderDocId}`);
    }

    setLocalOrdersInbox((prev) => {
      if (prev.some((x) => x.ticketId === ticketWithId.ticketId)) return prev;
      return [ticketWithId, ...prev];
    });

    if (
      isOwnerUnlocked &&
      settings.discordWebhook &&
      settings.discordWebhook.startsWith('http')
    ) {
      try {
        await fetch(settings.discordWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `🏮 **ĐƠN THĨNH MẪU MỚI ${ticketWithId.ticketId}**\n• **Tên / @username:** ${ticketWithId.client}\n• **Liên kết TikTok:** ${ticketWithId.contact}\n• **Thông tin CK:** ${ticketWithId.payerTransferInfo || 'Chưa ghi'}\n• **Hạng mục:** ${ticketWithId.serviceName} (x${ticketWithId.qty})\n• **Hình thức:** ${ticketWithId.vibe} • Khung ${ticketWithId.aspect}\n• **Mẫu chọn:** ${
              ticketWithId.codes.join(', ') || 'Không có'
            }\n• **Tạm tính:** ~${ticketWithId.priceDisplay}\n• **Yêu cầu:** ${ticketWithId.idea}`,
          }),
        });
      } catch {
        // Bỏ qua lỗi mạng Discord
      }
    }

    setSendingTalisman(false);
    setTalismanSent(true);
    triggerToast('🚀 Đã phóng Truyền Âm Phù gửi đơn tới Động Phủ Chủ Các!');
  };

  const handleAddGuestNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = noteContent.trim();
    if (!cleanText) {
      triggerToast('⚠️ Hãy viết đôi lời nhắn trước khi ghim lưu bút nhé!');
      return;
    }
    const noteId = sanitizeFirestoreId(
      `gn_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      'gn'
    );
    const newEntry: GuestNote = {
      id: noteId,
      author: noteAuthor.trim() || 'Khách ẩn danh',
      text: cleanText,
      time: new Date().toLocaleDateString('vi-VN'),
    };
    try {
      const payload = buildGuestNoteFirestoreFields(newEntry);
      await setDoc(doc(db, 'guestNotes', noteId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `guestNotes/${noteId}`);
    }
    setNoteAuthor('');
    setNoteContent('');
    triggerToast('💌 Đã ghim lời nhắn lên Tường Lưu Bút!');
  };

  const matchedLookupOrders = useMemo(
    () => lookupOrders(ordersInbox, orderLookupQuery),
    [ordersInbox, orderLookupQuery]
  );

  const handleDownloadTicketPng = () => {
    if (!mintedTicket) return;
    downloadOrderTicketPng(mintedTicket, settings.pavilionName, triggerToast);
  };

  /* -------------------- QUẢN TRỊ ĐỘNG PHỦ CHỦ CÁC -------------------- */
  const syncAdminDraftsFromCurrent = useCallback(() => {
    setSettingsDraft(settings);
    setPollTitleDraft(skillPoll.title);
    setPollLeftNameDraft(skillPoll.leftName);
    setPollRightNameDraft(skillPoll.rightName);
    setPollLeftVideoUrlDraft(skillPoll.leftVideoUrl || '');
    setPollRightVideoUrlDraft(skillPoll.rightVideoUrl || '');
  }, [settings, skillPoll]);

  const openOwnerGate = () => {
    setAuthError('');
    if (isOwnerUnlocked) {
      syncAdminDraftsFromCurrent();
      setShowAdminModal(true);
      return;
    }
    setShowOwnerGate(true);
  };

  const handleSecretEmblemTap = () => {
    const now = Date.now();
    emblemTapRef.current = emblemTapRef.current.filter((t) => now - t < 2400);
    emblemTapRef.current.push(now);
    if (emblemTapRef.current.length >= 5) {
      emblemTapRef.current = [];
      openOwnerGate();
    }
  };

  const handleGoogleSignInOwner = async () => {
    setAuthError('');
    setAuthSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      let allowed = isOwnerAdminUser(user);
      if (!allowed && user.emailVerified) {
        try {
          const snap = await getDoc(doc(db, 'admins', user.uid));
          allowed = snap.exists();
          setIsExtraDbAdmin(allowed);
        } catch {
          allowed = false;
        }
      }
      if (allowed) {
        setShowOwnerGate(false);
        syncAdminDraftsFromCurrent();
        setShowAdminModal(true);
        triggerToast('👑 Đã xác thực Chủ Các — Đồng bộ đám mây đã bật!');
      } else {
        setAuthError(
          `Tài khoản ${user.email || ''} chưa có quyền quản trị Chủ Các.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else if (msg.includes('popup-blocked')) {
        setAuthError(
          'Trình duyệt đang chặn cửa sổ đăng nhập. Vui lòng cho phép popup rồi thử lại.'
        );
      } else {
        setAuthError('Không thể đăng nhập Google lúc này. Vui lòng thử lại.');
      }
    } finally {
      setAuthSigningIn(false);
    }
  };

  const handleGoogleSignOutOwner = async () => {
    try {
      await signOut(auth);
    } catch {
      // Bỏ qua
    }
    setIsExtraDbAdmin(false);
    setShowAdminModal(false);
    setShowOwnerGate(false);
    setSettings((prev) => ({ ...prev, discordWebhook: '' }));
    triggerToast('🔒 Đã đăng xuất Chủ Các');
  };

  const handlePickSampleVideoFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    safeRevokeObjectUrl(pendingVideoPreview);
    const info = await probeAlbumVideo(file);
    setPendingVideoFile(file);
    setPendingVideoThumbBlob(info.thumbnailBlob);
    setPendingVideoPreview(info.url);
    setFormVideoUrl('');
    setDetectedDuration(info.duration);
    setFormAspect(info.aspect);
    if (!formTitle.trim()) {
      setFormTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleChangeFormVideoUrl = (val: string) => {
    setFormVideoUrl(val);
    if (val.trim() && pendingVideoFile) {
      safeRevokeObjectUrl(pendingVideoPreview);
      setPendingVideoFile(null);
      setPendingVideoThumbBlob(null);
      setPendingVideoPreview('');
    }
  };

  const resetUploadForm = () => {
    safeRevokeObjectUrl(pendingVideoPreview);
    setEditingId(null);
    setFormTitle('');
    setFormCategory(SAMPLE_CATEGORIES[0]);
    setFormAspect('9:16');
    setFormPrice('');
    setFormSoftware('After Effects • 60fps');
    setFormDesc('');
    setFormMode('none');
    setFormDrvUrl('');
    setFormVipPin('');
    setFormVideoUrl('');
    setFormQrUrlsText('');
    setFormVaultQrUrlsText('');
    setFormVaultDrvUrl('');
    setFormVaultNote('');
    setPendingVaultQrFiles([]);
    setPendingVideoFile(null);
    setPendingVideoThumbBlob(null);
    setPendingVideoPreview('');
    setPendingQrFiles([]);
    setDetectedDuration(3.0);
  };

  const handlePublishOrUpdateSample = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = editingId
      ? samples.find((s) => s.id === editingId) || null
      : null;

    const cleanExternalVideoUrl = formVideoUrl.trim();
    if (cleanExternalVideoUrl && !isValidExternalVideoUrl(cleanExternalVideoUrl)) {
      triggerToast(
        '⚠️ Link video ngoài phải là địa chỉ http:// hoặc https:// hợp lệ!'
      );
      return;
    }

    const parsedQrUrls = parseQrUrlsInput(formQrUrlsText);

    if (!existing && !pendingVideoFile && !cleanExternalVideoUrl) {
      triggerToast(
        '⚠️ Hãy dán link video (.mp4) hoặc chọn tệp video mẫu từ Album!'
      );
      return;
    }
    if (formMode === 'skill_qr' || formMode === 'idea_qr') {
      const hasOldQr =
        (existing && Array.isArray(existing.qrKeys) && existing.qrKeys.length > 0) ||
        (existing && Array.isArray(existing.qrUrls) && existing.qrUrls.length > 0);
      if (pendingQrFiles.length === 0 && parsedQrUrls.length === 0 && !hasOldQr) {
        triggerToast(
          '⚠️ Chế độ kèm QR cần dán link ảnh QR hoặc tải ít nhất 1 ảnh QR từ máy!'
        );
        return;
      }
    }
    if (formMode === 'long_drv' && !isValidExternalVideoUrl(formDrvUrl.trim())) {
      triggerToast('⚠️ Chế độ ID nhạc dài bắt buộc phải dán link DRV (http/https)!');
      return;
    }

    setSavingSample(true);
    try {
      const id = existing
        ? existing.id
        : sanitizeFirestoreId(`sample_${Date.now()}`, 'sample');
      const code = existing ? existing.code : getNextSampleCode(samples);

      let hasIdbVideo = existing ? Boolean(existing.hasIdbVideo) : false;
      let hasIdbThumb = existing ? Boolean(existing.hasIdbThumb) : false;
      let savedExternalVideoUrl = existing?.videoUrl || '';
      let savedThumbUrl = existing?.thumbUrl || '';

      if (pendingVideoFile) {
        if (cloudinaryConfigured && isOwnerUnlocked) {
          try {
            const uploaded = await uploadBlobToCloudinary(pendingVideoFile, {
              cloudName: settings.cloudinaryCloudName || '',
              uploadPreset: settings.cloudinaryUploadPreset || '',
              resourceType: 'video',
              fileName: `${id}.mp4`,
              folder: 'van_diep_cac/samples',
            });
            savedExternalVideoUrl = uploaded.secureUrl;
            let directThumbUrl = '';
            if (pendingVideoThumbBlob && pendingVideoThumbBlob.size > 0) {
              try {
                const upThumb = await uploadBlobToCloudinary(
                  pendingVideoThumbBlob,
                  {
                    cloudName: settings.cloudinaryCloudName || '',
                    uploadPreset: settings.cloudinaryUploadPreset || '',
                    resourceType: 'image',
                    fileName: `${id}_thumb.jpg`,
                    folder: 'van_diep_cac/thumbs',
                  }
                );
                directThumbUrl = upThumb.secureUrl;
              } catch {
                directThumbUrl = '';
              }
            }
            savedThumbUrl = directThumbUrl || uploaded.posterUrl || savedThumbUrl;
            if (existing?.hasIdbVideo) {
              await deleteMediaBlob(`video_${id}`);
              await deleteMediaBlob(`thumb_${id}`);
            }
            hasIdbVideo = false;
            hasIdbThumb = false;
          } catch (uploadErr) {
            triggerToast(
              `⚠️ ${
                uploadErr instanceof Error
                  ? uploadErr.message
                  : 'Lỗi tải video lên Cloudinary!'
              }`
            );
            return;
          }
        } else {
          await saveMediaBlob(`video_${id}`, pendingVideoFile);
          hasIdbVideo = true;
          savedExternalVideoUrl = '';
          if (pendingVideoThumbBlob) {
            await saveMediaBlob(`thumb_${id}`, pendingVideoThumbBlob);
            hasIdbThumb = true;
          }
        }
      } else if (cleanExternalVideoUrl) {
        if (existing?.hasIdbVideo) {
          await deleteMediaBlob(`video_${id}`);
          await deleteMediaBlob(`thumb_${id}`);
        }
        hasIdbVideo = false;
        hasIdbThumb = false;
        savedExternalVideoUrl = cleanExternalVideoUrl;
      }

      let qrKeys = existing?.qrKeys || [];
      let uploadedQrUrls: string[] = [];
      if (pendingQrFiles.length > 0) {
        if (
          cloudinaryConfigured &&
          isOwnerUnlocked &&
          (formMode === 'skill_qr' || formMode === 'idea_qr')
        ) {
          try {
            for (let i = 0; i < pendingQrFiles.length; i++) {
              const up = await uploadBlobToCloudinary(pendingQrFiles[i], {
                cloudName: settings.cloudinaryCloudName || '',
                uploadPreset: settings.cloudinaryUploadPreset || '',
                resourceType: 'image',
                fileName: `${id}_qr_${i + 1}.png`,
                folder: 'van_diep_cac/qr',
              });
              uploadedQrUrls.push(up.secureUrl);
            }
            qrKeys = [];
          } catch (uploadErr) {
            triggerToast(
              `⚠️ ${
                uploadErr instanceof Error
                  ? uploadErr.message
                  : 'Lỗi tải ảnh QR lên Cloudinary!'
              }`
            );
            return;
          }
        } else {
          qrKeys = [];
          for (let i = 0; i < pendingQrFiles.length; i++) {
            const qKey = `qr_${id}_${Date.now()}_${i}`;
            await saveMediaBlob(qKey, pendingQrFiles[i]);
            qrKeys.push(qKey);
          }
        }
      }

      const combinedQrUrls = [...parsedQrUrls, ...uploadedQrUrls].slice(0, 10);
      const finalQrUrls =
        formMode === 'skill_qr' || formMode === 'idea_qr'
          ? combinedQrUrls.length > 0
            ? combinedQrUrls
            : existing?.qrUrls || []
          : [];

      const parsedVaultQrUrls = parseQrUrlsInput(formVaultQrUrlsText);
      const uploadedVaultQrUrls: string[] = [];
      if (pendingVaultQrFiles.length > 0 && isOwnerUnlocked) {
        if (!cloudinaryConfigured) {
          triggerToast(
            '⚠️ Hãy cài Cloudinary trong tab Tuỳ Chỉnh để tải ảnh QR lên Kho Code Tự Giao (hoặc dán link https://)!'
          );
          return;
        }
        try {
          for (let i = 0; i < pendingVaultQrFiles.length; i++) {
            const up = await uploadBlobToCloudinary(pendingVaultQrFiles[i], {
              cloudName: settings.cloudinaryCloudName || '',
              uploadPreset: settings.cloudinaryUploadPreset || '',
              resourceType: 'image',
              fileName: `${id}_vault_qr_${i + 1}.png`,
              folder: 'van_diep_cac/vault_qr',
            });
            uploadedVaultQrUrls.push(up.secureUrl);
          }
        } catch (uploadErr) {
          triggerToast(
            `⚠️ ${
              uploadErr instanceof Error
                ? uploadErr.message
                : 'Lỗi tải ảnh QR Kho Code lên Cloudinary!'
            }`
          );
          return;
        }
      }

      const finalVaultQrUrls = [...parsedVaultQrUrls, ...uploadedVaultQrUrls].slice(0, 10);
      const finalVaultDrvUrl = sanitizeExternalUrl(formVaultDrvUrl, 1500);
      const finalVaultNote = formVaultNote.trim().slice(0, 1000);
      const hasAutoDelivery =
        finalVaultQrUrls.length > 0 ||
        finalVaultDrvUrl.length > 0 ||
        finalVaultNote.length > 0;

      const sampleRecord: SampleItem = {
        id,
        code,
        title: formTitle.trim() || `Mẫu Trưng Bày ${code}`,
        category: formCategory,
        aspect: formAspect,
        duration: pendingVideoFile ? detectedDuration : existing?.duration || 3.0,
        software: formSoftware.trim() || '60fps',
        desc: formDesc.trim(),
        likes: existing ? existing.likes || 0 : 1,
        price: sanitizeSamplePrice(formPrice),
        isNew: true,
        isDemo:
          existing && !pendingVideoFile && !cleanExternalVideoUrl
            ? Boolean(existing.isDemo)
            : false,
        scene: existing?.scene || 'lanterns',
        hasIdbVideo,
        hasIdbThumb,
        videoUrl: savedExternalVideoUrl || undefined,
        thumbUrl: savedThumbUrl || undefined,
        codeType: formMode,
        qrKeys: formMode === 'skill_qr' || formMode === 'idea_qr' ? qrKeys : [],
        qrUrls: finalQrUrls,
        drvUrl: formMode === 'long_drv' ? formDrvUrl.trim() : '',
        locked: formMode === 'vip_locked',
        vipPin: formMode === 'vip_locked' ? formVipPin.trim() : '',
        hasAutoDelivery,
        isCloudSynced: isOwnerUnlocked,
      };

      if (isOwnerUnlocked) {
        const fields = buildSampleFirestoreFields(sampleRecord);
        const docRef = doc(db, 'samples', id);
        if (existing?.isCloudSynced) {
          await updateDoc(docRef, {
            ...fields,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            ...fields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const vaultRef = doc(db, 'sampleVault', id);
        if (hasAutoDelivery) {
          const vaultFields = buildSampleVaultFirestoreFields({
            sampleId: id,
            qrUrls: finalVaultQrUrls,
            drvUrl: finalVaultDrvUrl,
            deliveryNote: finalVaultNote,
          });
          await setDoc(vaultRef, {
            ...vaultFields,
            updatedAt: serverTimestamp(),
          });
          setVaultBySampleId((prev) => ({
            ...prev,
            [id]: {
              sampleId: id,
              qrUrls: finalVaultQrUrls,
              drvUrl: finalVaultDrvUrl,
              deliveryNote: finalVaultNote,
              updatedAtMs: Date.now(),
            },
          }));
        } else if (existing?.hasAutoDelivery) {
          await deleteDoc(vaultRef).catch(() => {});
          setVaultBySampleId((prev) => {
            if (!(id in prev)) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }
      }

      if (hasIdbVideo || !isOwnerUnlocked) {
        setLocalSamples((prev) =>
          prev.some((x) => x.id === id)
            ? prev.map((x) => (x.id === id ? sampleRecord : x))
            : [sampleRecord, ...prev]
        );
      } else {
        setLocalSamples((prev) => prev.filter((x) => x.id !== id));
      }

      resetUploadForm();
      setStudioTab('manage');
      triggerToast(
        existing
          ? `☁️ Đã cập nhật & đồng bộ mẫu ${code}!`
          : savedExternalVideoUrl
          ? isShowcaseSample(sampleRecord)
            ? hasAutoDelivery
              ? `☁️ Đã đăng ${code} kèm Kho Code Tự Giao bảo mật!`
              : `☁️ Đã tải & đồng bộ ${code} lên đám mây cho mọi khách!`
            : `🎲 Đã đồng bộ ${code} vào Gieo Quẻ Code (ẩn khỏi Trưng Bày)!`
          : `✨ Đã lưu ${code} trên máy này (cài Cloudinary để tự đẩy lên mây!)`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        existing?.isCloudSynced ? OperationType.UPDATE : OperationType.CREATE,
        'samples'
      );
    } finally {
      setSavingSample(false);
    }
  };

  const handleStartEditSample = (s: SampleItem) => {
    safeRevokeObjectUrl(pendingVideoPreview);
    setEditingId(s.id);
    setFormTitle(s.title);
    setFormCategory(
      SAMPLE_CATEGORIES.includes(s.category)
        ? s.category
        : SAMPLE_CATEGORIES[0]
    );
    setFormAspect(
      s.aspect === '16:9' || s.aspect === '4:3' ? s.aspect : '9:16'
    );
    setFormPrice(s.price && s.price > 0 ? String(Math.floor(s.price)) : '');
    setFormSoftware(s.software || '60fps');
    setFormDesc(s.desc || '');
    setFormMode(s.codeType || (s.locked ? 'vip_locked' : 'none'));
    setFormDrvUrl(s.drvUrl || '');
    setFormVipPin(s.vipPin || '');
    setFormVideoUrl(s.videoUrl || '');
    setFormQrUrlsText(Array.isArray(s.qrUrls) ? s.qrUrls.join('\n') : '');
    setFormVaultQrUrlsText('');
    setFormVaultDrvUrl('');
    setFormVaultNote('');
    setPendingVaultQrFiles([]);
    setPendingVideoFile(null);
    setPendingVideoThumbBlob(null);
    setPendingVideoPreview('');
    setPendingQrFiles([]);
    setDetectedDuration(s.duration || 3.0);
    setStudioTab('upload');

    if (isOwnerUnlocked) {
      void getDoc(doc(db, 'sampleVault', s.id))
        .then((snap) => {
          if (!snap.exists()) return;
          const v = snap.data();
          setFormVaultQrUrlsText(
            Array.isArray(v.qrUrls)
              ? v.qrUrls.filter((u): u is string => typeof u === 'string').join('\n')
              : ''
          );
          setFormVaultDrvUrl(typeof v.drvUrl === 'string' ? v.drvUrl : '');
          setFormVaultNote(typeof v.deliveryNote === 'string' ? v.deliveryNote : '');
        })
        .catch(() => {
          // Ignore if no vault exists yet
        });
    }
  };

  const handleQuickUpdateSamplePrice = async (
    sample: SampleItem,
    rawPrice: string
  ) => {
    const nextPrice = sanitizeSamplePrice(rawPrice);
    try {
      if (isOwnerUnlocked && sample.isCloudSynced) {
        await updateDoc(doc(db, 'samples', sample.id), {
          price: nextPrice,
          updatedAt: serverTimestamp(),
        });
      }
      setLocalSamples((prev) =>
        prev.map((x) => (x.id === sample.id ? { ...x, price: nextPrice } : x))
      );
      setCloudSamples((prev) =>
        prev.map((x) => (x.id === sample.id ? { ...x, price: nextPrice } : x))
      );
      triggerToast(
        `💰 Đã cập nhật giá ${sample.code}: ${
          nextPrice > 0 ? `${nextPrice}k` : 'Chưa nhập giá'
        }`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `samples/${sample.id}`
      );
    }
  };

  const [replacingVideoId, setReplacingVideoId] = useState<string | null>(null);

  const handleQuickReplaceSampleVideo = async (
    sample: SampleItem,
    file: File
  ) => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast(
        '⚠️ Hãy điền & Lưu Cloud Name + Upload Preset trong tab Tuỳ Chỉnh trước!'
      );
      return;
    }
    const cloudName = (settings.cloudinaryCloudName || '').trim();
    const uploadPreset = (settings.cloudinaryUploadPreset || '').trim();
    setReplacingVideoId(sample.id);
    try {
      const info = await probeAlbumVideo(file);
      safeRevokeObjectUrl(info.url);
      const ext = inferUploadFileExtension(file, 'video', file.name);
      const safeId = sanitizeFirestoreId(sample.id, 'sample');
      const upVideo = await uploadBlobToCloudinary(file, {
        cloudName,
        uploadPreset,
        resourceType: 'video',
        fileName: `${safeId}.${ext}`,
        folder: 'van_diep_cac/samples',
      });

      let nextThumbUrl = upVideo.posterUrl || '';
      if (info.thumbnailBlob && info.thumbnailBlob.size > 0) {
        try {
          const upThumb = await uploadBlobToCloudinary(info.thumbnailBlob, {
            cloudName,
            uploadPreset,
            resourceType: 'image',
            fileName: `${safeId}_thumb.jpg`,
            folder: 'van_diep_cac/thumbs',
          });
          nextThumbUrl = upThumb.secureUrl;
        } catch {
          // Keep derived video poster if thumb upload fails
        }
      }

      const updatedSample: SampleItem = {
        ...sample,
        id: safeId,
        videoUrl: upVideo.secureUrl,
        thumbUrl: nextThumbUrl || undefined,
        duration: upVideo.duration || info.duration || sample.duration,
        aspect: info.aspect || sample.aspect,
        hasIdbVideo: false,
        hasIdbThumb: false,
        isDemo: false,
        isCloudSynced: true,
      };

      const fields = buildSampleFirestoreFields(updatedSample);
      const docRef = doc(db, 'samples', safeId);
      if (sample.isCloudSynced) {
        await updateDoc(docRef, {
          ...fields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await deleteMediaBlob(`video_${sample.id}`);
      await deleteMediaBlob(`thumb_${sample.id}`);
      setLocalSamples((prev) => prev.filter((x) => x.id !== sample.id));
      triggerToast(
        `✅ Đã thay video ${sample.code} lên Cloud mới "${cloudName}" (giữ nguyên tên, giá & code)!`
      );
    } catch (err) {
      triggerToast(
        `⚠️ ${
          err instanceof Error
            ? err.message
            : 'Không thể tải video lên Cloud mới!'
        }`
      );
    } finally {
      setReplacingVideoId(null);
    }
  };

  const handleDeleteSample = async (sample: SampleItem) => {
    await deleteMediaBlob(`video_${sample.id}`);
    await deleteMediaBlob(`thumb_${sample.id}`);
    if (Array.isArray(sample.qrKeys)) {
      for (const k of sample.qrKeys) await deleteMediaBlob(k);
    }
    if (sample.isCloudSynced && isOwnerUnlocked) {
      try {
        await deleteDoc(doc(db, 'samples', sample.id));
        await deleteDoc(doc(db, 'sampleVault', sample.id)).catch(() => {});
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `samples/${sample.id}`
        );
      }
    }
    setLocalSamples((prev) => prev.filter((x) => x.id !== sample.id));
    setVaultBySampleId((prev) => {
      if (!(sample.id in prev)) return prev;
      const next = { ...prev };
      delete next[sample.id];
      return next;
    });
    triggerToast(`🗑️ Đã xoá mẫu ${sample.code}`);
  };

  const uploadAndSaveQrFilesForSample = async (
    sample: SampleItem,
    files: File[],
    cloudName: string,
    uploadPreset: string
  ): Promise<{ sampleId: string; qrUrls: string[] }> => {
    const safeId = sanitizeFirestoreId(sample.id, 'sample');
    const isPublicQrMode =
      sample.codeType === 'skill_qr' || sample.codeType === 'idea_qr';
    const boundedFiles = files.slice(0, 10);
    const uploadedUrls: string[] = [];

    for (let i = 0; i < boundedFiles.length; i++) {
      const f = boundedFiles[i];
      const ext = inferUploadFileExtension(f, 'image', f.name);
      const up = await uploadBlobToCloudinary(f, {
        cloudName,
        uploadPreset,
        resourceType: 'image',
        fileName: `${safeId}_${isPublicQrMode ? 'qr' : 'vault_qr'}_${i + 1}.${ext}`,
        folder: isPublicQrMode ? 'van_diep_cac/qr' : 'van_diep_cac/vault_qr',
      });
      uploadedUrls.push(up.secureUrl);
    }

    if (isPublicQrMode) {
      const docRef = doc(db, 'samples', safeId);
      if (sample.isCloudSynced) {
        await updateDoc(docRef, {
          qrUrls: uploadedUrls,
          updatedAt: serverTimestamp(),
        });
      } else {
        const updatedPublic: SampleItem = {
          ...sample,
          id: safeId,
          qrUrls: uploadedUrls,
          qrKeys: [],
          isDemo: false,
          isCloudSynced: true,
        };
        await setDoc(docRef, {
          ...buildSampleFirestoreFields(updatedPublic),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (Array.isArray(sample.qrKeys)) {
        for (const k of sample.qrKeys) {
          await deleteMediaBlob(k);
        }
      }

      setCloudSamples((prev) =>
        prev.map((x) =>
          x.id === safeId ? { ...x, qrUrls: uploadedUrls, qrKeys: [] } : x
        )
      );
      setLocalSamples((prev) =>
        prev.map((x) =>
          x.id === safeId ? { ...x, qrUrls: uploadedUrls, qrKeys: [] } : x
        )
      );

      // If this Gieo Quẻ sample also had a secret vault entry, update its QR URLs too
      const existingVault = vaultBySampleId[safeId];
      if (sample.hasAutoDelivery || existingVault) {
        const vaultFields = buildSampleVaultFirestoreFields({
          sampleId: safeId,
          qrUrls: uploadedUrls,
          drvUrl: existingVault?.drvUrl || '',
          deliveryNote: existingVault?.deliveryNote || '',
        });
        await setDoc(doc(db, 'sampleVault', safeId), {
          ...vaultFields,
          updatedAt: serverTimestamp(),
        });
        setVaultBySampleId((prev) => ({
          ...prev,
          [safeId]: {
            sampleId: safeId,
            qrUrls: uploadedUrls,
            drvUrl: existingVault?.drvUrl || '',
            deliveryNote: existingVault?.deliveryNote || '',
            updatedAtMs: Date.now(),
          },
        }));
      }

      return { sampleId: safeId, qrUrls: uploadedUrls };
    }

    // Paid / Showcase / VIP sample -> store in secret /sampleVault/{safeId}
    let existingVault = vaultBySampleId[safeId];
    if (!existingVault) {
      const snap = await getDoc(doc(db, 'sampleVault', safeId)).catch(
        () => null
      );
      if (snap?.exists()) {
        const vd = snap.data();
        existingVault = {
          sampleId: safeId,
          qrUrls: Array.isArray(vd.qrUrls)
            ? vd.qrUrls.filter((u): u is string => typeof u === 'string')
            : [],
          drvUrl: typeof vd.drvUrl === 'string' ? vd.drvUrl : '',
          deliveryNote:
            typeof vd.deliveryNote === 'string' ? vd.deliveryNote : '',
        };
      }
    }

    const drvUrl = existingVault?.drvUrl || '';
    const deliveryNote = existingVault?.deliveryNote || '';
    const vaultFields = buildSampleVaultFirestoreFields({
      sampleId: safeId,
      qrUrls: uploadedUrls,
      drvUrl,
      deliveryNote,
    });
    await setDoc(doc(db, 'sampleVault', safeId), {
      ...vaultFields,
      updatedAt: serverTimestamp(),
    });

    setVaultBySampleId((prev) => ({
      ...prev,
      [safeId]: {
        sampleId: safeId,
        qrUrls: uploadedUrls,
        drvUrl,
        deliveryNote,
        updatedAtMs: Date.now(),
      },
    }));

    if (!sample.hasAutoDelivery && sample.isCloudSynced) {
      await updateDoc(doc(db, 'samples', safeId), {
        hasAutoDelivery: true,
        updatedAt: serverTimestamp(),
      });
    }
    setCloudSamples((prev) =>
      prev.map((x) =>
        x.id === safeId ? { ...x, hasAutoDelivery: true } : x
      )
    );
    setLocalSamples((prev) =>
      prev.map((x) =>
        x.id === safeId ? { ...x, hasAutoDelivery: true } : x
      )
    );

    return { sampleId: safeId, qrUrls: uploadedUrls };
  };

  // Refresh cached deliveredItems[].qrUrls on previously paid VietQR sessions so past buyers' "🎁 Code đã mua" work immediately
  const refreshPaidSessionsForUpdatedQrs = async (
    updatedQrBySampleId: Map<string, string[]>
  ): Promise<number> => {
    if (!isOwnerUnlocked || updatedQrBySampleId.size === 0) return 0;
    let refreshedCount = 0;
    try {
      const paidSnap = await getDocs(
        query(
          collection(db, 'paymentSessions'),
          where('status', '==', 'paid'),
          limit(100)
        )
      );
      for (const sessionDoc of paidSnap.docs) {
        const d = sessionDoc.data();
        const rawDelivered = Array.isArray(d.deliveredItems)
          ? d.deliveredItems
          : [];
        let changed = false;
        const nextDelivered: DeliveredCodeItem[] = rawDelivered.map((raw) => {
          const obj = (
            raw && typeof raw === 'object' ? raw : {}
          ) as Record<string, unknown>;
          const sid = String(obj.sampleId || '');
          const replacementQrs = updatedQrBySampleId.get(sid);
          if (replacementQrs) {
            changed = true;
          }
          return {
            sampleId: sid,
            code: String(obj.code || '#S01'),
            title: String(obj.title || 'Mẫu Code'),
            qrUrls: replacementQrs
              ? replacementQrs
              : Array.isArray(obj.qrUrls)
              ? obj.qrUrls.filter((u): u is string => typeof u === 'string')
              : [],
            drvUrl: typeof obj.drvUrl === 'string' ? obj.drvUrl : '',
            deliveryNote:
              typeof obj.deliveryNote === 'string' ? obj.deliveryNote : '',
          };
        });

        if (changed) {
          try {
            await updateDoc(doc(db, 'paymentSessions', sessionDoc.id), {
              deliveredItems: sanitizeDeliveredItems(nextDelivered),
              updatedAt: serverTimestamp(),
            });
            refreshedCount += 1;
          } catch {
            // Keep going if an older session doc fails validation
          }
        }
      }
    } catch {
      // Non-fatal
    }
    return refreshedCount;
  };

  const handleQuickReplaceSampleQr = async (
    sample: SampleItem,
    rawFiles: File[]
  ) => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast(
        '⚠️ Hãy điền & Lưu Cloud Name + Upload Preset trong tab Tuỳ Chỉnh trước!'
      );
      return;
    }
    const files = rawFiles.filter(
      (f) => f && f.size > 0 && (!f.type || f.type.startsWith('image/'))
    );
    if (files.length === 0) {
      triggerToast('⚠️ Chưa chọn được tệp ảnh QR hợp lệ!');
      return;
    }

    const cloudName = (settings.cloudinaryCloudName || '').trim();
    const uploadPreset = (settings.cloudinaryUploadPreset || '').trim();
    setReplacingQrId(sample.id);
    try {
      const saved = await uploadAndSaveQrFilesForSample(
        sample,
        files,
        cloudName,
        uploadPreset
      );
      const refreshedOrders = await refreshPaidSessionsForUpdatedQrs(
        new Map([[saved.sampleId, saved.qrUrls]])
      );
      triggerToast(
        refreshedOrders > 0
          ? `✅ Đã thay ${saved.qrUrls.length} ảnh QR cho ${sample.code} & khôi phục luôn ${refreshedOrders} đơn đã mua!`
          : `✅ Đã thay ${saved.qrUrls.length} ảnh QR cho ${sample.code} lên Cloud mới "${cloudName}"!`
      );
    } catch (err) {
      triggerToast(
        `⚠️ ${
          err instanceof Error
            ? err.message
            : 'Không thể tải ảnh QR lên Cloud mới!'
        }`
      );
    } finally {
      setReplacingQrId(null);
    }
  };

  const handleClearStagedQrs = useCallback(() => {
    setStagedQrRows((prev) => {
      revokeScannedQrPreviews(prev.map((r) => r.scan));
      return [];
    });
    setSkippedNonQrCount(0);
    setSkippedDuplicateQrCount(0);
  }, []);

  const handleCancelQrBatch = () => {
    qrBatchAbortRef.current = true;
    triggerToast('⏸ Đang dừng xử lý sau ảnh hiện tại...');
  };

  const handlePickBatchQrFiles = async (rawFiles: File[]) => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast(
        '⚠️ Hãy điền & Lưu Cloud Name + Upload Preset mới trong tab Tuỳ Chỉnh trước!'
      );
      return;
    }

    const files = rawFiles.filter(
      (f) => f && f.size > 0 && (!f.type || f.type.startsWith('image/'))
    );
    if (files.length === 0) {
      triggerToast('⚠️ Chưa chọn được ảnh nào từ Album!');
      return;
    }

    handleClearStagedQrs();
    qrBatchAbortRef.current = false;
    setScanningQrBatch(true);

    try {
      const scanned = await scanAlbumQrImageFiles(files, {
        enableOcrForGenericNames: true,
        onProgress: (current, total, label) => {
          setQrBatchProgress({ current, total, label });
        },
        shouldAbort: () => qrBatchAbortRef.current,
      });

      const preferredIds = new Set(samplesNeedingQr.map((s) => s.id));
      const matched = matchBatchQrCandidatesToSamples(
        scanned.map((sc) => ({
          id: sc.id,
          fileName: sc.file.name,
          isQrDetected: sc.isQrDetected,
          qrData: sc.qrData,
          ocrText: sc.ocrText,
          lastModifiedMs: sc.lastModifiedMs,
        })),
        samples,
        preferredIds
      );

      const scanById = new Map(scanned.map((sc) => [sc.id, sc]));
      for (const dupId of matched.skippedDuplicateIds) {
        const dupScan = scanById.get(dupId);
        if (dupScan) revokeScannedQrPreviews([dupScan]);
      }

      const rows: StagedQrReviewRow[] = matched.staged
        .map((m) => {
          const sc = scanById.get(m.candidateId);
          return sc ? { scan: sc, match: m } : null;
        })
        .filter((r): r is StagedQrReviewRow => Boolean(r));

      setStagedQrRows(rows);
      setSkippedNonQrCount(matched.skippedNonQrIds.length);
      setSkippedDuplicateQrCount(matched.skippedDuplicateIds.length);

      if (rows.length === 0) {
        triggerToast(
          `⚠️ Không phát hiện ảnh nào có Mã QR trong ${files.length} ảnh vừa chọn!`
        );
      } else {
        const autoMatchedCount = rows.filter((r) =>
          Boolean(r.match.matchedSampleId)
        ).length;
        triggerToast(
          `📷 Lọc được ${rows.length} ảnh QR (tự ghép ${autoMatchedCount}/${rows.length} mẫu${
            matched.skippedNonQrIds.length > 0
              ? `, bỏ qua ${matched.skippedNonQrIds.length} ảnh thường`
              : ''
          }) — kiểm tra rồi bấm Xác Nhận Tải!`
        );
      }
    } finally {
      setScanningQrBatch(false);
      setQrBatchProgress(null);
    }
  };

  const handleChangeStagedQrRowSample = (
    candidateId: string,
    sampleId: string
  ) => {
    setStagedQrRows((prev) =>
      prev.map((row) =>
        row.scan.id === candidateId
          ? {
              ...row,
              match: {
                ...row.match,
                matchedSampleId: sampleId,
                reason: sampleId ? 'manual_order' : 'unmatched',
              },
            }
          : row
      )
    );
  };

  const handleRemoveStagedQrRow = (candidateId: string) => {
    setStagedQrRows((prev) => {
      const target = prev.find((r) => r.scan.id === candidateId);
      if (target) {
        revokeScannedQrPreviews([target.scan]);
      }
      return prev.filter((r) => r.scan.id !== candidateId);
    });
  };

  const handleAutoFillStagedQrOrder = (
    direction: 'newest_first' | 'oldest_first'
  ) => {
    setStagedQrRows((prev) => {
      const nextMatches = autoFillUnmatchedQrItemsInOrder(
        prev.map((r) => r.match),
        samplesNeedingQr.length > 0 ? samplesNeedingQr : samples,
        direction
      );
      const matchById = new Map(nextMatches.map((m) => [m.candidateId, m]));
      return prev.map((r) => ({
        ...r,
        match: matchById.get(r.scan.id) || r.match,
      }));
    });
  };

  const handleConfirmUploadStagedQrs = async () => {
    if (!isOwnerUnlocked || !cloudinaryConfigured) return;
    const assignedRows = stagedQrRows.filter((r) =>
      Boolean(r.match.matchedSampleId)
    );
    if (assignedRows.length === 0) {
      triggerToast('⚠️ Hãy chọn mẫu cho ít nhất 1 ảnh QR trước khi tải lên!');
      return;
    }

    // Group rows assigned to the SAME sampleId so multi-page QR codes (2+ images for 1 sample) save together!
    const groupedBySampleId = new Map<string, StagedQrReviewRow[]>();
    for (const row of assignedRows) {
      const sid = row.match.matchedSampleId;
      const existingGroup = groupedBySampleId.get(sid);
      if (existingGroup) {
        existingGroup.push(row);
      } else {
        groupedBySampleId.set(sid, [row]);
      }
    }

    const cloudName = (settings.cloudinaryCloudName || '').trim();
    const uploadPreset = (settings.cloudinaryUploadPreset || '').trim();
    const groups = Array.from(groupedBySampleId.entries());

    qrBatchAbortRef.current = false;
    setUploadingQrBatch(true);
    let uploadedSampleCount = 0;
    let uploadedImageCount = 0;
    let failedCount = 0;
    let lastErr = '';
    const updatedQrMap = new Map<string, string[]>();
    const completedScanIds = new Set<string>();

    try {
      for (let i = 0; i < groups.length; i++) {
        if (qrBatchAbortRef.current) break;
        const [sampleId, rowsForSample] = groups[i];
        const sample = samples.find((s) => s.id === sampleId);
        if (!sample) continue;

        setQrBatchProgress({
          current: i + 1,
          total: groups.length,
          label: `Đang tải ${rowsForSample.length} ảnh QR cho ${sample.code} • ${sample.title}`,
        });

        try {
          const saved = await uploadAndSaveQrFilesForSample(
            sample,
            rowsForSample.map((r) => r.scan.file),
            cloudName,
            uploadPreset
          );
          updatedQrMap.set(saved.sampleId, saved.qrUrls);
          uploadedSampleCount += 1;
          uploadedImageCount += saved.qrUrls.length;
          for (const r of rowsForSample) {
            completedScanIds.add(r.scan.id);
          }
        } catch (err) {
          failedCount += 1;
          lastErr = err instanceof Error ? err.message : String(err);
          if (
            lastErr.includes('Unsigned') ||
            lastErr.includes('Cloud Name') ||
            lastErr.includes('Upload Preset')
          ) {
            break;
          }
        }
      }

      if (completedScanIds.size > 0) {
        setStagedQrRows((prev) => {
          const doneScans = prev
            .filter((r) => completedScanIds.has(r.scan.id))
            .map((r) => r.scan);
          revokeScannedQrPreviews(doneScans);
          return prev.filter((r) => !completedScanIds.has(r.scan.id));
        });
      }

      let refreshedOrders = 0;
      if (updatedQrMap.size > 0) {
        setQrBatchProgress({
          current: groups.length,
          total: groups.length,
          label: 'Đang khôi phục ảnh QR cho các đơn khách đã mua trước đó...',
        });
        refreshedOrders = await refreshPaidSessionsForUpdatedQrs(updatedQrMap);
      }

      if (lastErr && uploadedSampleCount === 0) {
        triggerToast(`⚠️ ${lastErr}`);
      } else if (qrBatchAbortRef.current) {
        triggerToast(
          `⏸ Đã dừng — đã tải xong ${uploadedImageCount} ảnh QR cho ${uploadedSampleCount} mẫu!`
        );
      } else if (failedCount > 0) {
        triggerToast(
          `☁️ Đã tải ${uploadedImageCount} ảnh QR cho ${uploadedSampleCount} mẫu (${failedCount} mẫu lỗi, bấm thử lại).`
        );
      } else {
        triggerToast(
          refreshedOrders > 0
            ? `🎉 Hoàn tất! Đã tải ${uploadedImageCount} ảnh QR cho ${uploadedSampleCount} mẫu & khôi phục ${refreshedOrders} đơn đã mua!`
            : `🎉 Hoàn tất! Đã tải & gắn ${uploadedImageCount} ảnh QR cho ${uploadedSampleCount} mẫu lên Cloud "${cloudName}"!`
        );
      }
    } finally {
      setUploadingQrBatch(false);
      setQrBatchProgress(null);
    }
  };

  const handlePurgeDemos = async () => {
    const cloudDemos = samples.filter((x) => x.isDemo && x.isCloudSynced);
    if (isOwnerUnlocked && cloudDemos.length > 0) {
      try {
        await Promise.all(
          cloudDemos.map((d) => deleteDoc(doc(db, 'samples', d.id)))
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'samples');
      }
    }
    setLocalSamples((prev) => prev.filter((x) => !x.isDemo));
    triggerToast('🧹 Đã dọn sạch toàn bộ mẫu Demo ban đầu!');
  };

  const handlePickPollAlbumVideo = async (
    side: 'left' | 'right',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const info = await probeAlbumVideo(file);
    if (side === 'left') {
      safeRevokeObjectUrl(leftPollPreviewUrl);
      setPendingLeftPollBlob(file);
      setPendingLeftPollThumbBlob(info.thumbnailBlob);
      setLeftPollPreviewUrl(info.url);
      setPollLeftVideoUrlDraft('');
      setLeftPollMeta({ aspect: info.aspect, duration: info.duration });
    } else {
      safeRevokeObjectUrl(rightPollPreviewUrl);
      setPendingRightPollBlob(file);
      setPendingRightPollThumbBlob(info.thumbnailBlob);
      setRightPollPreviewUrl(info.url);
      setPollRightVideoUrlDraft('');
      setRightPollMeta({ aspect: info.aspect, duration: info.duration });
    }
  };

  const handleSavePollConfig = async (startNewRound = false) => {
    let finalLeftUrl = pollLeftVideoUrlDraft.trim();
    let finalRightUrl = pollRightVideoUrlDraft.trim();
    if (finalLeftUrl && !isValidExternalVideoUrl(finalLeftUrl)) {
      triggerToast('⚠️ Link video Skill 1 phải là http:// hoặc https:// hợp lệ!');
      return;
    }
    if (finalRightUrl && !isValidExternalVideoUrl(finalRightUrl)) {
      triggerToast('⚠️ Link video Skill 2 phải là http:// hoặc https:// hợp lệ!');
      return;
    }

    setSavingPoll(true);
    try {
      const targetPollId = startNewRound ? `poll_${Date.now()}` : skillPoll.pollId;

      let leftHasCustom = finalLeftUrl ? false : skillPoll.leftHasCustomVideo;
      let rightHasCustom = finalRightUrl ? false : skillPoll.rightHasCustomVideo;
      let leftHasThumb = finalLeftUrl ? false : Boolean(skillPoll.leftHasCustomThumb);
      let rightHasThumb = finalRightUrl ? false : Boolean(skillPoll.rightHasCustomThumb);

      const leftBlobToUpload =
        pendingLeftPollBlob ||
        (!finalLeftUrl && skillPoll.leftHasCustomVideo && cloudinaryConfigured
          ? await loadMediaBlob(`poll_left_${skillPoll.pollId}`)
          : null);

      const rightBlobToUpload =
        pendingRightPollBlob ||
        (!finalRightUrl && skillPoll.rightHasCustomVideo && cloudinaryConfigured
          ? await loadMediaBlob(`poll_right_${skillPoll.pollId}`)
          : null);

      if (leftBlobToUpload && cloudinaryConfigured && isOwnerUnlocked) {
        const upLeft = await uploadBlobToCloudinary(leftBlobToUpload, {
          cloudName: settings.cloudinaryCloudName || '',
          uploadPreset: settings.cloudinaryUploadPreset || '',
          resourceType: 'video',
          fileName: `poll_left_${targetPollId}.mp4`,
          folder: 'van_diep_cac/poll',
        });
        finalLeftUrl = upLeft.secureUrl;
        leftHasCustom = false;
        leftHasThumb = false;
      } else if (pendingLeftPollBlob) {
        await saveMediaBlob(`poll_left_${targetPollId}`, pendingLeftPollBlob);
        leftHasCustom = true;
        if (pendingLeftPollThumbBlob) {
          await saveMediaBlob(
            `poll_thumb_left_${targetPollId}`,
            pendingLeftPollThumbBlob
          );
          leftHasThumb = true;
        }
      } else if (!finalLeftUrl && startNewRound && skillPoll.leftHasCustomVideo) {
        const oldLeft = await loadMediaBlob(`poll_left_${skillPoll.pollId}`);
        if (oldLeft) {
          await saveMediaBlob(`poll_left_${targetPollId}`, oldLeft);
        }
        const oldLeftThumb = await loadMediaBlob(
          `poll_thumb_left_${skillPoll.pollId}`
        );
        if (oldLeftThumb) {
          await saveMediaBlob(`poll_thumb_left_${targetPollId}`, oldLeftThumb);
          leftHasThumb = true;
        }
      }

      if (rightBlobToUpload && cloudinaryConfigured && isOwnerUnlocked) {
        const upRight = await uploadBlobToCloudinary(rightBlobToUpload, {
          cloudName: settings.cloudinaryCloudName || '',
          uploadPreset: settings.cloudinaryUploadPreset || '',
          resourceType: 'video',
          fileName: `poll_right_${targetPollId}.mp4`,
          folder: 'van_diep_cac/poll',
        });
        finalRightUrl = upRight.secureUrl;
        rightHasCustom = false;
        rightHasThumb = false;
      } else if (pendingRightPollBlob) {
        await saveMediaBlob(`poll_right_${targetPollId}`, pendingRightPollBlob);
        rightHasCustom = true;
        if (pendingRightPollThumbBlob) {
          await saveMediaBlob(
            `poll_thumb_right_${targetPollId}`,
            pendingRightPollThumbBlob
          );
          rightHasThumb = true;
        }
      } else if (!finalRightUrl && startNewRound && skillPoll.rightHasCustomVideo) {
        const oldRight = await loadMediaBlob(`poll_right_${skillPoll.pollId}`);
        if (oldRight) {
          await saveMediaBlob(`poll_right_${targetPollId}`, oldRight);
        }
        const oldRightThumb = await loadMediaBlob(
          `poll_thumb_right_${skillPoll.pollId}`
        );
        if (oldRightThumb) {
          await saveMediaBlob(`poll_thumb_right_${targetPollId}`, oldRightThumb);
          rightHasThumb = true;
        }
      }

      const nextPoll: SkillPoll = {
        ...skillPoll,
        pollId: targetPollId,
        title: pollTitleDraft.trim() || 'Đài Tỷ Thí Skill',
        subtitle:
          pollSubDraft.trim() ||
          'Chạm trực tiếp vào video bạn thích (mỗi người duy nhất 1 phiếu)',
        leftName: pollLeftNameDraft.trim() || 'Skill A',
        rightName: pollRightNameDraft.trim() || 'Skill B',
        leftVotes: startNewRound ? 0 : skillPoll.leftVotes,
        rightVotes: startNewRound ? 0 : skillPoll.rightVotes,
        leftHasCustomVideo: leftHasCustom,
        rightHasCustomVideo: rightHasCustom,
        leftHasCustomThumb: leftHasThumb,
        rightHasCustomThumb: rightHasThumb,
        leftVideoUrl: finalLeftUrl,
        rightVideoUrl: finalRightUrl,
        leftAspect: leftPollMeta.aspect,
        rightAspect: rightPollMeta.aspect,
        leftDuration: leftPollMeta.duration,
        rightDuration: rightPollMeta.duration,
      };

      if (isOwnerUnlocked) {
        await setDoc(doc(db, 'polls', 'active'), {
          ...buildPollFirestoreFields(nextPoll),
          updatedAt: serverTimestamp(),
        });
      }

      setSkillPoll(nextPoll);
      setPollLeftVideoUrlDraft(finalLeftUrl);
      setPollRightVideoUrlDraft(finalRightUrl);
      safeRevokeObjectUrl(leftPollPreviewUrl);
      safeRevokeObjectUrl(rightPollPreviewUrl);
      setLeftPollPreviewUrl('');
      setRightPollPreviewUrl('');
      setPendingLeftPollBlob(null);
      setPendingRightPollBlob(null);
      setPendingLeftPollThumbBlob(null);
      setPendingRightPollThumbBlob(null);
      triggerToast(
        startNewRound
          ? '⚔️ Đã tải video & mở kỳ Bình Chọn Skill mới!'
          : '☁️ Đã tải video & đồng bộ Đài Bình Chọn Skill!'
      );
    } catch (error) {
      triggerToast(
        `⚠️ ${
          error instanceof Error
            ? error.message
            : 'Không thể lưu Đài Bình Chọn Skill!'
        }`
      );
    } finally {
      setSavingPoll(false);
    }
  };

  const handleCancelBulkCloudSync = () => {
    bulkSyncAbortRef.current = true;
    triggerToast('⏸ Đang tạm dừng sau khi hoàn tất mẫu hiện tại...');
  };

  const handleStartBulkCloudSync = async () => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast('⚠️ Hãy điền Cloud Name & Upload Preset Cloudinary trước!');
      return;
    }

    const targets = [...localUnsyncedSamples].reverse();
    const syncPollToo = hasUnsyncedPollVideos;
    const totalTasks = targets.length + (syncPollToo ? 1 : 0);
    if (totalTasks === 0) {
      triggerToast('☁️ Toàn bộ mẫu và video Vote Skill đã đồng bộ lên đám mây!');
      return;
    }

    bulkSyncAbortRef.current = false;
    setBulkSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;
    let lastErrorMessage = '';
    const cloudName = settings.cloudinaryCloudName || '';
    const uploadPreset = settings.cloudinaryUploadPreset || '';

    try {
      for (let i = 0; i < targets.length; i++) {
        if (bulkSyncAbortRef.current) break;
        const item = targets[i];
        setBulkSyncProgress({
          current: i + 1,
          total: totalTasks,
          label: `Đang đẩy ${item.code} • ${item.title}`,
          synced: syncedCount,
          failed: failedCount,
        });

        try {
          let videoUrl = item.videoUrl || '';
          let thumbUrl = item.thumbUrl || '';
          let qrUrls = Array.isArray(item.qrUrls) ? [...item.qrUrls] : [];

          if (item.hasIdbVideo && !videoUrl) {
            const videoBlob = await loadMediaBlob(`video_${item.id}`);
            if (videoBlob) {
              const up = await uploadBlobToCloudinary(videoBlob, {
                cloudName,
                uploadPreset,
                resourceType: 'video',
                fileName: `${item.id}.mp4`,
                folder: 'van_diep_cac/samples',
              });
              videoUrl = up.secureUrl;
              let directThumbUrl = '';
              if (item.hasIdbThumb) {
                const localThumbBlob = await loadMediaBlob(`thumb_${item.id}`);
                if (localThumbBlob && localThumbBlob.size > 0) {
                  try {
                    const upThumb = await uploadBlobToCloudinary(
                      localThumbBlob,
                      {
                        cloudName,
                        uploadPreset,
                        resourceType: 'image',
                        fileName: `${item.id}_thumb.jpg`,
                        folder: 'van_diep_cac/thumbs',
                      }
                    );
                    directThumbUrl = upThumb.secureUrl;
                  } catch {
                    directThumbUrl = '';
                  }
                }
              }
              if (directThumbUrl) {
                thumbUrl = directThumbUrl;
              } else if (up.posterUrl) {
                thumbUrl = up.posterUrl;
              }
            }
          }

          if (
            (item.codeType === 'skill_qr' || item.codeType === 'idea_qr') &&
            Array.isArray(item.qrKeys) &&
            item.qrKeys.length > 0 &&
            qrUrls.length === 0
          ) {
            for (let qIdx = 0; qIdx < item.qrKeys.length; qIdx++) {
              const qrBlob = await loadMediaBlob(item.qrKeys[qIdx]);
              if (qrBlob) {
                const upQr = await uploadBlobToCloudinary(qrBlob, {
                  cloudName,
                  uploadPreset,
                  resourceType: 'image',
                  fileName: `${item.id}_qr_${qIdx + 1}.png`,
                  folder: 'van_diep_cac/qr',
                });
                qrUrls.push(upQr.secureUrl);
              }
            }
          }

          const syncedSample: SampleItem = {
            ...item,
            videoUrl: videoUrl || undefined,
            thumbUrl: thumbUrl || undefined,
            qrUrls,
            hasIdbVideo: false,
            hasIdbThumb: false,
            qrKeys: [],
            isCloudSynced: true,
          };

          const safeId = sanitizeFirestoreId(item.id, 'sample');
          const fields = buildSampleFirestoreFields({
            ...syncedSample,
            id: safeId,
          });
          const docRef = doc(db, 'samples', safeId);
          if (item.isCloudSynced) {
            await updateDoc(docRef, {
              ...fields,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              ...fields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (videoUrl) {
            await deleteMediaBlob(`video_${item.id}`);
            await deleteMediaBlob(`thumb_${item.id}`);
          }
          if (qrUrls.length > 0 && Array.isArray(item.qrKeys)) {
            for (const qk of item.qrKeys) {
              await deleteMediaBlob(qk);
            }
          }

          setLocalSamples((prev) => prev.filter((x) => x.id !== item.id));
          syncedCount += 1;
        } catch (itemErr) {
          failedCount += 1;
          lastErrorMessage =
            itemErr instanceof Error ? itemErr.message : String(itemErr);
          if (
            lastErrorMessage.includes('Unsigned') ||
            lastErrorMessage.includes('Cloud Name') ||
            lastErrorMessage.includes('Upload Preset')
          ) {
            break;
          }
        }
      }

      if (syncPollToo && !bulkSyncAbortRef.current && !lastErrorMessage) {
        setBulkSyncProgress({
          current: totalTasks,
          total: totalTasks,
          label: 'Đang đẩy video Đài Bình Chọn Skill...',
          synced: syncedCount,
          failed: failedCount,
        });
        try {
          let leftUrl = skillPoll.leftVideoUrl || '';
          let rightUrl = skillPoll.rightVideoUrl || '';
          if (skillPoll.leftHasCustomVideo && !leftUrl) {
            const lb = await loadMediaBlob(`poll_left_${skillPoll.pollId}`);
            if (lb) {
              const upL = await uploadBlobToCloudinary(lb, {
                cloudName,
                uploadPreset,
                resourceType: 'video',
                fileName: `poll_left_${skillPoll.pollId}.mp4`,
                folder: 'van_diep_cac/poll',
              });
              leftUrl = upL.secureUrl;
            }
          }
          if (skillPoll.rightHasCustomVideo && !rightUrl) {
            const rb = await loadMediaBlob(`poll_right_${skillPoll.pollId}`);
            if (rb) {
              const upR = await uploadBlobToCloudinary(rb, {
                cloudName,
                uploadPreset,
                resourceType: 'video',
                fileName: `poll_right_${skillPoll.pollId}.mp4`,
                folder: 'van_diep_cac/poll',
              });
              rightUrl = upR.secureUrl;
            }
          }
          const nextPoll: SkillPoll = {
            ...skillPoll,
            leftVideoUrl: leftUrl,
            rightVideoUrl: rightUrl,
            leftHasCustomVideo: !leftUrl && skillPoll.leftHasCustomVideo,
            rightHasCustomVideo: !rightUrl && skillPoll.rightHasCustomVideo,
          };
          await setDoc(doc(db, 'polls', 'active'), {
            ...buildPollFirestoreFields(nextPoll),
            updatedAt: serverTimestamp(),
          });
          setSkillPoll(nextPoll);
          setPollLeftVideoUrlDraft(leftUrl);
          setPollRightVideoUrlDraft(rightUrl);
          syncedCount += 1;
        } catch (pollErr) {
          failedCount += 1;
          lastErrorMessage =
            pollErr instanceof Error ? pollErr.message : String(pollErr);
        }
      }
    } finally {
      setBulkSyncing(false);
      setBulkSyncProgress(null);
    }

    if (lastErrorMessage && syncedCount === 0) {
      triggerToast(`⚠️ ${lastErrorMessage}`);
    } else if (bulkSyncAbortRef.current) {
      triggerToast(
        `⏸ Đã tạm dừng — đã đồng bộ ${syncedCount}/${totalTasks} mục lên đám mây!`
      );
    } else if (failedCount > 0) {
      triggerToast(
        `☁️ Đã đồng bộ ${syncedCount}/${totalTasks} mục (${failedCount} mục lỗi, bấm thử lại để đẩy nốt).`
      );
    } else {
      triggerToast(
        `🎉 Hoàn tất! Đã đồng bộ toàn bộ ${syncedCount} mục lên đám mây cho tất cả khách!`
      );
    }
  };

  const handleStartCloudToCloudMigration = async () => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast('⚠️ Hãy điền & Lưu Cloud Name + Upload Preset mới trước!');
      return;
    }

    const cloudName = (settings.cloudinaryCloudName || '').trim();
    const uploadPreset = (settings.cloudinaryUploadPreset || '').trim();
    const targets = [...otherCloudSamples].reverse();
    const migratePollToo = hasOtherCloudPollVideos;
    const totalTasks = targets.length + (migratePollToo ? 1 : 0);

    if (totalTasks === 0) {
      triggerToast(`☁️ Toàn bộ video đã nằm trên Cloud "${cloudName}" rồi!`);
      return;
    }

    bulkSyncAbortRef.current = false;
    setBulkSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;
    let lastErrorMessage = '';
    const disabledSourceClouds = new Set<string>();

    try {
      for (let i = 0; i < targets.length; i++) {
        if (bulkSyncAbortRef.current) break;
        const item = targets[i];
        setBulkSyncProgress({
          current: i + 1,
          total: totalTasks,
          label: `Đang sao chép ${item.code} • ${item.title} sang ${cloudName}`,
          synced: syncedCount,
          failed: failedCount,
        });

        try {
          let nextVideoUrl = item.videoUrl || '';
          let nextThumbUrl = item.thumbUrl || '';
          const currentQrUrls = Array.isArray(item.qrUrls) ? item.qrUrls : [];
          const nextQrUrls: string[] = [];

          if (
            nextVideoUrl &&
            isCloudinaryUrlOnDifferentCloud(nextVideoUrl, cloudName)
          ) {
            const srcCloud = nextVideoUrl
              .match(/^https:\/\/res\.cloudinary\.com\/([a-zA-Z0-9_-]+)\//i)?.[1]
              ?.toLowerCase();
            if (srcCloud && disabledSourceClouds.has(srcCloud)) {
              const localFallbackBlob = await loadMediaBlob(`video_${item.id}`);
              if (!localFallbackBlob) {
                throw new Error(lastErrorMessage || `Cloud cũ "${srcCloud}" đang bị khoá.`);
              }
              const upLocal = await uploadBlobToCloudinary(localFallbackBlob, {
                cloudName,
                uploadPreset,
                resourceType: 'video',
                fileName: `${item.id}.mp4`,
                folder: 'van_diep_cac/samples',
              });
              nextVideoUrl = upLocal.secureUrl;
              nextThumbUrl = upLocal.posterUrl || '';
            } else {
              try {
                const upVideo = await migrateRemoteUrlToCloudinary(nextVideoUrl, {
                  cloudName,
                  uploadPreset,
                  resourceType: 'video',
                  fileName: `${item.id}.mp4`,
                  folder: 'van_diep_cac/samples',
                });
                nextVideoUrl = upVideo.secureUrl;
                if (
                  !nextThumbUrl ||
                  isDerivedCloudinaryVideoPosterUrl(nextThumbUrl)
                ) {
                  nextThumbUrl = upVideo.posterUrl || '';
                }
              } catch (migErr) {
                const msg =
                  migErr instanceof Error ? migErr.message : String(migErr);
                if (srcCloud && msg.includes('is disabled')) {
                  disabledSourceClouds.add(srcCloud);
                }
                const localFallbackBlob = await loadMediaBlob(`video_${item.id}`);
                if (!localFallbackBlob) {
                  throw migErr;
                }
                const upLocal = await uploadBlobToCloudinary(localFallbackBlob, {
                  cloudName,
                  uploadPreset,
                  resourceType: 'video',
                  fileName: `${item.id}.mp4`,
                  folder: 'van_diep_cac/samples',
                });
                nextVideoUrl = upLocal.secureUrl;
                nextThumbUrl = upLocal.posterUrl || '';
              }
            }
          }

          if (
            nextThumbUrl &&
            !isDerivedCloudinaryVideoPosterUrl(nextThumbUrl) &&
            isCloudinaryUrlOnDifferentCloud(nextThumbUrl, cloudName)
          ) {
            try {
              const upThumb = await migrateRemoteUrlToCloudinary(nextThumbUrl, {
                cloudName,
                uploadPreset,
                resourceType: 'image',
                fileName: `${item.id}_thumb.jpg`,
                folder: 'van_diep_cac/thumbs',
              });
              nextThumbUrl = upThumb.secureUrl;
            } catch {
              // Keep video poster fallback if standalone thumb copy fails
            }
          }

          for (let qIdx = 0; qIdx < currentQrUrls.length; qIdx++) {
            const qUrl = currentQrUrls[qIdx];
            if (isCloudinaryUrlOnDifferentCloud(qUrl, cloudName)) {
              const qCloud = qUrl
                .match(/^https:\/\/res\.cloudinary\.com\/([a-zA-Z0-9_-]+)\//i)?.[1]
                ?.toLowerCase();
              if (qCloud && disabledSourceClouds.has(qCloud)) {
                throw new Error(lastErrorMessage || `Cloud cũ "${qCloud}" đang bị khoá.`);
              }
              try {
                const upQr = await migrateRemoteUrlToCloudinary(qUrl, {
                  cloudName,
                  uploadPreset,
                  resourceType: 'image',
                  fileName: `${item.id}_qr_${qIdx + 1}.png`,
                  folder: 'van_diep_cac/qr',
                });
                nextQrUrls.push(upQr.secureUrl);
              } catch (qrErr) {
                const qMsg =
                  qrErr instanceof Error ? qrErr.message : String(qrErr);
                if (qCloud && qMsg.includes('is disabled')) {
                  disabledSourceClouds.add(qCloud);
                }
                throw qrErr;
              }
            } else {
              nextQrUrls.push(qUrl);
            }
          }

          const safeId = sanitizeFirestoreId(item.id, 'sample');

          if (item.hasAutoDelivery) {
            try {
              const vaultRef = doc(db, 'sampleVault', safeId);
              const vaultSnap = await getDoc(vaultRef);
              if (vaultSnap.exists()) {
                const vData = vaultSnap.data();
                const oldVaultQr = Array.isArray(vData.qrUrls)
                  ? (vData.qrUrls as string[])
                  : [];
                if (
                  oldVaultQr.some((u) =>
                    isCloudinaryUrlOnDifferentCloud(u, cloudName)
                  )
                ) {
                  const migratedVaultQr: string[] = [];
                  for (let vIdx = 0; vIdx < oldVaultQr.length; vIdx++) {
                    const vu = oldVaultQr[vIdx];
                    if (isCloudinaryUrlOnDifferentCloud(vu, cloudName)) {
                      const upVq = await migrateRemoteUrlToCloudinary(vu, {
                        cloudName,
                        uploadPreset,
                        resourceType: 'image',
                        fileName: `${safeId}_vault_qr_${vIdx + 1}.png`,
                        folder: 'van_diep_cac/vault_qr',
                      });
                      migratedVaultQr.push(upVq.secureUrl);
                    } else {
                      migratedVaultQr.push(vu);
                    }
                  }
                  const vaultFields = buildSampleVaultFirestoreFields({
                    sampleId: safeId,
                    qrUrls: migratedVaultQr,
                    drvUrl:
                      typeof vData.drvUrl === 'string' ? vData.drvUrl : '',
                    deliveryNote:
                      typeof vData.deliveryNote === 'string'
                        ? vData.deliveryNote
                        : '',
                  });
                  await setDoc(vaultRef, {
                    ...vaultFields,
                    updatedAt: serverTimestamp(),
                  });
                }
              }
            } catch {
              // Keep existing vault intact on transient error
            }
          }

          const migratedSample: SampleItem = {
            ...item,
            id: safeId,
            videoUrl: nextVideoUrl || undefined,
            thumbUrl: nextThumbUrl || undefined,
            qrUrls: nextQrUrls,
            isCloudSynced: true,
          };

          const fields = buildSampleFirestoreFields(migratedSample);
          await updateDoc(doc(db, 'samples', safeId), {
            ...fields,
            updatedAt: serverTimestamp(),
          });
          syncedCount += 1;
        } catch (itemErr) {
          failedCount += 1;
          lastErrorMessage =
            itemErr instanceof Error ? itemErr.message : String(itemErr);
          if (
            lastErrorMessage.includes('Unsigned') ||
            lastErrorMessage.includes('Cloud Name') ||
            lastErrorMessage.includes('Upload Preset')
          ) {
            break;
          }
        }
      }

      if (migratePollToo && !bulkSyncAbortRef.current && !lastErrorMessage) {
        setBulkSyncProgress({
          current: totalTasks,
          total: totalTasks,
          label: `Đang sao chép video Đài Bình Chọn sang ${cloudName}...`,
          synced: syncedCount,
          failed: failedCount,
        });
        try {
          let leftUrl = skillPoll.leftVideoUrl || '';
          let rightUrl = skillPoll.rightVideoUrl || '';
          if (leftUrl && isCloudinaryUrlOnDifferentCloud(leftUrl, cloudName)) {
            const upL = await migrateRemoteUrlToCloudinary(leftUrl, {
              cloudName,
              uploadPreset,
              resourceType: 'video',
              fileName: `poll_left_${skillPoll.pollId}.mp4`,
              folder: 'van_diep_cac/poll',
            });
            leftUrl = upL.secureUrl;
          }
          if (rightUrl && isCloudinaryUrlOnDifferentCloud(rightUrl, cloudName)) {
            const upR = await migrateRemoteUrlToCloudinary(rightUrl, {
              cloudName,
              uploadPreset,
              resourceType: 'video',
              fileName: `poll_right_${skillPoll.pollId}.mp4`,
              folder: 'van_diep_cac/poll',
            });
            rightUrl = upR.secureUrl;
          }
          const nextPoll: SkillPoll = {
            ...skillPoll,
            leftVideoUrl: leftUrl,
            rightVideoUrl: rightUrl,
          };
          await setDoc(doc(db, 'polls', 'active'), {
            ...buildPollFirestoreFields(nextPoll),
            updatedAt: serverTimestamp(),
          });
          setSkillPoll(nextPoll);
          setPollLeftVideoUrlDraft(leftUrl);
          setPollRightVideoUrlDraft(rightUrl);
          syncedCount += 1;
        } catch (pollErr) {
          failedCount += 1;
          lastErrorMessage =
            pollErr instanceof Error ? pollErr.message : String(pollErr);
        }
      }
    } finally {
      setBulkSyncing(false);
      setBulkSyncProgress(null);
    }

    if (lastErrorMessage && syncedCount === 0) {
      triggerToast(`⚠️ ${lastErrorMessage}`);
    } else if (bulkSyncAbortRef.current) {
      triggerToast(
        `⏸ Đã tạm dừng — đã chuyển ${syncedCount}/${totalTasks} mục sang Cloud "${cloudName}"!`
      );
    } else if (failedCount > 0) {
      triggerToast(
        `☁️ Đã chuyển ${syncedCount}/${totalTasks} mục sang "${cloudName}" (${failedCount} mục giữ nguyên link cũ).`
      );
    } else {
      triggerToast(
        `🎉 Đã sao chép toàn bộ ${syncedCount} mục sang Cloud mới "${cloudName}" an toàn!`
      );
    }
  };

  const handleBatchAutoMatchVideosFromAlbum = async (
    rawFiles: FileList | File[]
  ) => {
    if (!isOwnerUnlocked) {
      triggerToast('⚠️ Vui lòng đăng nhập Google Chủ Các trước!');
      return;
    }
    if (!cloudinaryConfigured) {
      setStudioTab('settings');
      triggerToast(
        '⚠️ Hãy điền & Lưu Cloud Name + Upload Preset mới trong tab Tuỳ Chỉnh trước!'
      );
      return;
    }

    const files = Array.from(rawFiles).filter(
      (f) => f && f.size > 0 && (!f.type || f.type.startsWith('video/'))
    );
    if (files.length === 0) {
      triggerToast('⚠️ Chưa chọn được file video hợp lệ nào từ Album!');
      return;
    }

    const cloudName = (settings.cloudinaryCloudName || '').trim();
    const uploadPreset = (settings.cloudinaryUploadPreset || '').trim();
    const samplesNeedingVideo = samples.filter(
      (s) =>
        !s.isDemo &&
        (!s.videoUrl || isCloudinaryUrlOnDifferentCloud(s.videoUrl, cloudName))
    );

    if (samplesNeedingVideo.length === 0) {
      triggerToast(
        `☁️ Toàn bộ video mẫu hiện đã nằm trên Cloud mới "${cloudName}" rồi!`
      );
      return;
    }

    bulkSyncAbortRef.current = false;
    setBulkSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    let totalMatched = 0;
    let lastErrorMessage = '';

    try {
      const candidates: BatchVideoCandidate[] = [];
      for (let i = 0; i < files.length; i++) {
        if (bulkSyncAbortRef.current) break;
        const file = files[i];
        setBulkSyncProgress({
          current: i + 1,
          total: files.length,
          label: `Đang quét nhận diện video trong Album (${i + 1}/${files.length})...`,
          synced: 0,
          failed: 0,
        });
        const meta = await probeVideoMetadataFast(file);
        candidates.push({
          index: i,
          fileName: file.name,
          duration: meta.duration,
        });
      }

      if (bulkSyncAbortRef.current) {
        triggerToast('⏸ Đã tạm dừng quét video Album.');
        return;
      }

      const summary = matchBatchVideoFilesToSamples(
        candidates,
        samplesNeedingVideo
      );
      totalMatched = summary.matches.length;
      skippedCount = summary.skippedCount;

      if (totalMatched === 0) {
        triggerToast(
          `⚠️ Trong ${files.length} video vừa chọn không có video nào khớp tên/thời lượng với ${samplesNeedingVideo.length} mẫu Cloud cũ!`
        );
        return;
      }

      for (let mIdx = 0; mIdx < summary.matches.length; mIdx++) {
        if (bulkSyncAbortRef.current) break;
        const { candidateIndex, sample } = summary.matches[mIdx];
        const file = files[candidateIndex];
        setBulkSyncProgress({
          current: mIdx + 1,
          total: totalMatched,
          label: `Đang tự ghép & tải ${sample.code} • ${sample.title} lên ${cloudName}`,
          synced: syncedCount,
          failed: failedCount,
        });

        try {
          const info = await probeAlbumVideo(file);
          safeRevokeObjectUrl(info.url);
          const ext = inferUploadFileExtension(file, 'video', file.name);
          const safeId = sanitizeFirestoreId(sample.id, 'sample');

          const upVideo = await uploadBlobToCloudinary(file, {
            cloudName,
            uploadPreset,
            resourceType: 'video',
            fileName: `${safeId}.${ext}`,
            folder: 'van_diep_cac/samples',
          });

          let nextThumbUrl = upVideo.posterUrl || '';
          if (info.thumbnailBlob && info.thumbnailBlob.size > 0) {
            try {
              const upThumb = await uploadBlobToCloudinary(info.thumbnailBlob, {
                cloudName,
                uploadPreset,
                resourceType: 'image',
                fileName: `${safeId}_thumb.jpg`,
                folder: 'van_diep_cac/thumbs',
              });
              nextThumbUrl = upThumb.secureUrl;
            } catch {
              // Keep derived poster fallback if thumb upload fails
            }
          }

          const updatedSample: SampleItem = {
            ...sample,
            id: safeId,
            videoUrl: upVideo.secureUrl,
            thumbUrl: nextThumbUrl || undefined,
            duration: upVideo.duration || info.duration || sample.duration,
            aspect: info.aspect || sample.aspect,
            hasIdbVideo: false,
            hasIdbThumb: false,
            isDemo: false,
            isCloudSynced: true,
          };

          const fields = buildSampleFirestoreFields(updatedSample);
          const docRef = doc(db, 'samples', safeId);
          if (sample.isCloudSynced) {
            await updateDoc(docRef, {
              ...fields,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              ...fields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await deleteMediaBlob(`video_${sample.id}`);
          await deleteMediaBlob(`thumb_${sample.id}`);
          setLocalSamples((prev) => prev.filter((x) => x.id !== sample.id));
          syncedCount += 1;
        } catch (itemErr) {
          failedCount += 1;
          lastErrorMessage =
            itemErr instanceof Error ? itemErr.message : String(itemErr);
          if (
            lastErrorMessage.includes('Unsigned') ||
            lastErrorMessage.includes('Cloud Name') ||
            lastErrorMessage.includes('Upload Preset')
          ) {
            break;
          }
        }
      }
    } finally {
      setBulkSyncing(false);
      setBulkSyncProgress(null);
    }

    if (totalMatched === 0) {
      return;
    }
    if (lastErrorMessage && syncedCount === 0) {
      triggerToast(`⚠️ ${lastErrorMessage}`);
    } else if (bulkSyncAbortRef.current) {
      triggerToast(
        `⏸ Đã tạm dừng — đã tự ghép & tải ${syncedCount}/${totalMatched} mẫu lên "${cloudName}"!`
      );
    } else if (failedCount > 0) {
      triggerToast(
        `☁️ Đã tự ghép ${syncedCount}/${totalMatched} mẫu lên "${cloudName}" (${failedCount} lỗi${
          skippedCount > 0 ? `, tự bỏ qua ${skippedCount} video lẻ` : ''
        }).`
      );
    } else {
      const remainingAfter = Math.max(0, samplesNeedingVideo.length - syncedCount);
      triggerToast(
        `🎉 Đã tự ghép & thay ${syncedCount} mẫu lên "${cloudName}"${
          skippedCount > 0 ? ` (bỏ qua ${skippedCount} video khác)` : ''
        }${
          remainingAfter > 0
            ? ` — còn ${remainingAfter} mẫu, chọn tiếp đợt nữa là xong!`
            : ' — hoàn tất 100%!'
        }`
      );
    }
  };

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanWebhook = settingsDraft.discordWebhook.trim();
    if (cleanWebhook && !isValidExternalVideoUrl(cleanWebhook)) {
      triggerToast('⚠️ Discord Webhook phải là địa chỉ https:// hợp lệ!');
      return;
    }

    const rawCloud = (settingsDraft.cloudinaryCloudName || '').trim();
    const rawPreset = (settingsDraft.cloudinaryUploadPreset || '').trim();
    const sanitizedCloud = sanitizeCloudinaryConfig(rawCloud, rawPreset);
    if (rawCloud && !sanitizedCloud.cloudName) {
      triggerToast(
        '⚠️ Cloud Name chỉ gồm chữ, số, gạch ngang/dưới (không dán cả link URL)!'
      );
      return;
    }
    if (rawPreset && !sanitizedCloud.uploadPreset) {
      triggerToast(
        '⚠️ Upload Preset chỉ gồm chữ, số, gạch ngang/dưới (không chứa khoảng trắng)!'
      );
      return;
    }

    const normalizeSocialLink = (raw: string | undefined): string => {
      const clean = String(raw || '').trim();
      if (!clean || clean === '#') return '#';
      if (/^data:/i.test(clean) || /^javascript:/i.test(clean)) return '#';
      if (/^https?:\/\//i.test(clean)) return clean.slice(0, 500);
      return `https://${clean}`.slice(0, 500);
    };

    const nextSettings: PavilionSettings = {
      ...settingsDraft,
      socialTiktok: normalizeSocialLink(settingsDraft.socialTiktok),
      socialFacebook: normalizeSocialLink(settingsDraft.socialFacebook),
      socialDiscord: normalizeSocialLink(settingsDraft.socialDiscord),
      discordWebhook: cleanWebhook,
      cloudinaryCloudName: sanitizedCloud.cloudName,
      cloudinaryUploadPreset: sanitizedCloud.uploadPreset,
      bankCode: sanitizeBankCode(settingsDraft.bankCode),
      bankAccountNo: sanitizeBankAccountNo(settingsDraft.bankAccountNo),
      bankAccountName: sanitizeBankAccountName(settingsDraft.bankAccountName),
    };

    if (isOwnerUnlocked) {
      try {
        await setDoc(doc(db, 'settings', 'pavilion'), {
          ...buildPavilionSettingsFields(nextSettings, true),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'settings', 'private'), {
          ...buildPrivateSettingsFields(
            cleanWebhook,
            sanitizedCloud.cloudName,
            sanitizedCloud.uploadPreset
          ),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'settings/pavilion');
      }
    }
    setSettings(nextSettings);
    setSettingsDraft(nextSettings);
    triggerToast(
      isBankPaymentConfigured(nextSettings)
        ? '☁️ Đã lưu tuỳ chỉnh & bật Thanh Toán QR Ngân Hàng!'
        : sanitizedCloud.cloudName && sanitizedCloud.uploadPreset
        ? '☁️ Đã lưu tuỳ chỉnh & kết nối Kho Video Cloudinary!'
        : '☁️ Đã lưu & đồng bộ toàn bộ tuỳ chỉnh Động Phủ!'
    );
  };

  const handleConfirmOrderPayment = async (order: OrderTicket) => {
    if (!isOwnerUnlocked) return;
    if (!order.paymentSessionId) {
      triggerToast('⚠️ Đơn này chưa có phiên thanh toán QR liên kết.');
      return;
    }
    const orderKey = order.id || order.ticketId;
    setConfirmingOrderId(orderKey);
    try {
      const isEditOrCodeBooking =
        order.serviceName === 'Edit theo yêu cầu' ||
        order.serviceName === 'Nhập code';
      const targetSampleIds = isEditOrCodeBooking
        ? []
        : Array.isArray(order.sampleIds) && order.sampleIds.length > 0
        ? order.sampleIds
        : resolveOrderSelectedSkills(order.codes, samples)
            .map((r) => r.sample?.id || '')
            .filter((id) => id.length > 0);

      const deliveredItems: DeliveredCodeItem[] = [];
      for (const sid of targetSampleIds) {
        const sampleMeta = samples.find((s) => s.id === sid);
        const vaultSnap = await getDoc(doc(db, 'sampleVault', sid)).catch(
          () => null
        );
        const v = vaultSnap?.exists() ? vaultSnap.data() : null;
        deliveredItems.push({
          sampleId: sid,
          code: sampleMeta?.code || '#S01',
          title: sampleMeta?.title || 'Mẫu Code',
          qrUrls: Array.isArray(v?.qrUrls)
            ? v.qrUrls.filter((u): u is string => typeof u === 'string')
            : [],
          drvUrl: typeof v?.drvUrl === 'string' ? v.drvUrl : '',
          deliveryNote:
            typeof v?.deliveryNote === 'string' ? v.deliveryNote : '',
        });
      }

      const safeDelivered = sanitizeDeliveredItems(deliveredItems);
      const paidAmt = Math.max(
        1000,
        Math.round(Number(order.amountVnd) || 1000)
      );
      await updateDoc(doc(db, 'paymentSessions', order.paymentSessionId), {
        status: 'paid',
        paidAmountVnd: paidAmt,
        sepayTxId: 'ADMIN_MANUAL',
        deliveredItems: safeDelivered,
        updatedAt: serverTimestamp(),
      });

      if (order.id) {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'completed',
          paidAmountVnd:
            order.paidAmountVnd && order.paidAmountVnd > 0
              ? order.paidAmountVnd
              : paidAmt,
          transferDate:
            order.transferDate || new Date().toLocaleString('vi-VN'),
          transferRef: order.transferRef || 'ADMIN_MANUAL',
          transferMethod:
            order.transferMethod || 'Chủ Các xác nhận thủ công',
        });
      }

      triggerToast(
        safeDelivered.length > 0
          ? `✅ Đã xác nhận thanh toán & mở khoá ${safeDelivered.length} code cho đơn ${order.ticketId}!`
          : `✅ Đã xác nhận đã nhận tiền cho đơn ${order.ticketId}!`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `paymentSessions/${order.paymentSessionId}`
      );
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleRejectOrderZaloPay = async (order: OrderTicket) => {
    if (!isOwnerUnlocked) return;
    if (!order.paymentSessionId) {
      triggerToast('⚠️ Đơn này chưa có phiên thanh toán QR liên kết.');
      return;
    }
    const orderKey = order.id || order.ticketId;
    setConfirmingOrderId(orderKey);
    try {
      await updateDoc(doc(db, 'paymentSessions', order.paymentSessionId), {
        status: 'rejected_zalopay',
        sepayTxId: 'ADMIN_ZALOPAY_REJECT',
        deliveredItems: [],
        updatedAt: serverTimestamp(),
      });

      if (order.id) {
        await updateDoc(doc(db, 'orders', order.id), {
          status: 'cancelled',
          transferDate:
            order.transferDate || new Date().toLocaleString('vi-VN'),
          transferRef: order.transferRef || 'ADMIN_ZALOPAY_REJECT',
          transferMethod: 'ZaloPay (Chủ Các từ chối)',
        });
      }

      triggerToast(
        `🚫 Đã đánh dấu đơn ${order.ticketId} vi phạm ZaloPay — khách sẽ thấy thông báo không có code!`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `paymentSessions/${order.paymentSessionId}`
      );
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: OrderTicket) => {
    if (order.id && isOwnerUnlocked) {
      try {
        await deleteDoc(doc(db, 'orders', order.id));
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.DELETE,
          `orders/${order.id}`
        );
      }
    }
    setLocalOrdersInbox((prev) =>
      prev.filter((x) => x.ticketId !== order.ticketId)
    );
    triggerToast(`🗑️ Đã xoá đơn ${order.ticketId}`);
  };

  const filteredSamples = useMemo(
    () => filterSamples(samples, activeTag, searchQuery),
    [samples, activeTag, searchQuery]
  );

  const showcasePage = useMemo(
    () => paginateSamples(filteredSamples, visibleCount, SHOWCASE_PAGE_SIZE),
    [filteredSamples, visibleCount]
  );

  const rankedByLikes = useMemo(
    () =>
      samples
        .filter(isShowcaseSample)
        .sort((a, b) => (b.likes || 0) - (a.likes || 0)),
    [samples]
  );

  const handleUnlockVipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match = validateVipPasscode(
      vipInputPin,
      settings.vipPasscode,
      pendingVipSample?.vipPin
    );

    if (match === 'global') {
      setVipUnlockedMap((prev) => ({ ...prev, __global_vip__: true }));
      setActiveModal(null);
      triggerToast('🔓 Mật lệnh chuẩn xác — Đã giải khai phong ấn!');
    } else if (match === 'sample' && pendingVipSample) {
      setVipUnlockedMap((prev) => ({ ...prev, [pendingVipSample.id]: true }));
      setActiveModal(null);
      triggerToast('🔓 Mật lệnh chuẩn xác — Đã giải khai phong ấn!');
    } else {
      triggerToast('⚠️ Mật lệnh VIP chưa đúng!');
    }
  };

  return (
    <>
      <audio
        ref={customAudioRef}
        loop
        preload="metadata"
        className="hidden"
        onPlaying={() => {
          setMusicLoading(false);
          setMusicPlaying(true);
        }}
        onPause={() => {
          setMusicPlaying(false);
        }}
      />

      {!entered ? (
        <main
          data-state="splash"
          data-theme={themeMode}
          className={`min-h-screen ${theme.pageBg} text-slate-100 flex flex-col items-center justify-center p-6 relative overflow-hidden select-none`}
        >
          <CelestialBackdropCanvas mode={themeMode} splashLanterns />

          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t ${
              themeMode === 'jade'
                ? 'from-[#369cb8]/30 via-[#124559]/15 to-transparent'
                : 'from-[#e69a45]/30 via-[#8c2735]/15 to-transparent'
            }`}
          />

          <div className="relative z-10 max-w-md w-full text-center flex flex-col items-center">
            <div className="w-20 h-20 rounded-full border border-[#e6be70]/50 bg-black/30 backdrop-blur-md flex items-center justify-center text-4xl mb-4 shadow-[0_0_35px_rgba(230,190,112,0.35)]">
              {themeMode === 'jade' ? '🪷' : '🏮'}
            </div>

            <h1 className="font-display-script text-4xl sm:text-5xl text-[#fff3d6] drop-shadow-[0_0_16px_rgba(230,190,112,0.85)] mb-2">
              {settings.splashTitle}
            </h1>

            <p className="tracking-[0.34em] text-[10px] sm:text-xs text-[#e6be70] uppercase mb-5">
              {settings.splashSubtitle}
            </p>

            <p className="font-display-serif italic text-base sm:text-lg text-slate-200 mb-8 px-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
              {settings.splashQuote}
            </p>

            <button
              type="button"
              onClick={() => {
                setEntered(true);
                setActiveModal('newSamples');
                userStoppedMusicRef.current = false;
                if (!musicPlaying && playableTracks.length > 0) {
                  autoStartedTrackCountRef.current = playableTracks.length;
                  startMusic(trackIndex, {
                    silentIfBlocked: true,
                    manual: true,
                  });
                } else if (!musicPlaying && customAudioRef.current) {
                  // Unlock iOS Safari <audio> synchronously inside user tap even if Firestore tracks arrive 300ms later
                  waitingGestureAutoMusicRef.current = true;
                  const a = customAudioRef.current;
                  a.src =
                    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
                  loadedAudioSrcRef.current = '';
                  a.play()
                    .then(() => {
                      if (!loadedAudioSrcRef.current) {
                        a.pause();
                      }
                    })
                    .catch(() => {});
                }
              }}
              className={`px-9 py-3.5 rounded-full font-semibold text-sm sm:text-base transition transform active:scale-95 cursor-pointer ${theme.primaryBtn}`}
            >
              Bước Vào Tàng Ảnh Các
            </button>

            <nav
              aria-label="Mạng xã hội"
              className="flex items-center gap-4 text-xs text-slate-200/90 mt-8 drop-shadow"
            >
              <a
                href={settings.socialDiscord || '#'}
                target={/^https?:\/\//i.test(settings.socialDiscord || '') ? '_blank' : undefined}
                rel={/^https?:\/\//i.test(settings.socialDiscord || '') ? 'noopener noreferrer' : undefined}
                className="hover:text-[#fde68a]"
              >
                Discord
              </a>
              <span aria-hidden="true">|</span>
              <a
                href={settings.socialFacebook || '#'}
                target={/^https?:\/\//i.test(settings.socialFacebook || '') ? '_blank' : undefined}
                rel={/^https?:\/\//i.test(settings.socialFacebook || '') ? 'noopener noreferrer' : undefined}
                className="hover:text-[#fde68a]"
              >
                Facebook
              </a>
              <span aria-hidden="true">|</span>
              <a
                href={settings.socialTiktok || '#'}
                target={/^https?:\/\//i.test(settings.socialTiktok || '') ? '_blank' : undefined}
                rel={/^https?:\/\//i.test(settings.socialTiktok || '') ? 'noopener noreferrer' : undefined}
                className="hover:text-[#fde68a]"
              >
                TikTok
              </a>
            </nav>
          </div>
        </main>
      ) : (
        <div
          data-state="gallery"
          data-theme={themeMode}
          className={`font-body-sans min-h-screen ${theme.pageBg} text-slate-100 pb-20 relative overflow-x-hidden`}
        >
          <CelestialBackdropCanvas
            mode={themeMode}
            paused={showAdminModal || activeModal !== null}
          />

          <div className="relative z-10 max-w-md mx-auto min-h-screen px-3.5 pt-4 space-y-3.5">
            {/* HEADER */}
            <header className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display-serif text-3xl font-bold text-[#fff4de] tracking-wide">
                      {settings.pavilionName}
                    </h1>
                    <button
                      type="button"
                      onClick={handleSecretEmblemTap}
                      title="Ấn tín Vân Điệp"
                      aria-label="Ấn tín Vân Điệp"
                      className="text-xl select-none cursor-pointer active:scale-90 transition"
                    >
                      {theme.emblem}
                    </button>
                  </div>
                  <p className="text-[11px] italic text-slate-300/80">
                    {settings.subQuote}
                  </p>
                </div>

                {isOwnerUnlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      syncAdminDraftsFromCurrent();
                      setShowAdminModal(true);
                    }}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-amber-500/20 border border-[#e6be70] text-[#fde68a] cursor-pointer"
                  >
                    👑 Quản Trị
                  </button>
                )}
              </div>

              {/* 4 NÚT ĐẦU TRANG */}
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEntered(false)}
                  className="py-2.5 px-3 rounded-full bg-[#1d353a]/90 border border-emerald-300/25 text-emerald-100 hover:brightness-110 transition cursor-pointer"
                >
                  ⬅ Quay lại
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMintedTicket(null);
                    setOrderTab('builder');
                    setActiveModal('orderGuide');
                  }}
                  className="py-2.5 px-3 rounded-full bg-[#47361e]/90 border border-[#e6be70]/45 text-[#fde68a] hover:brightness-110 transition cursor-pointer"
                >
                  🏮 Thĩnh Mẫu
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGuestbookTab('notes');
                    setActiveModal('guestbook');
                  }}
                  className="py-2.5 px-3 rounded-full bg-[#f2c4ce] text-[#2b1720] hover:brightness-105 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>💌 Lưu Bút</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setThemeMode((m) => (m === 'crimson' ? 'jade' : 'crimson'))
                  }
                  className={`py-2.5 px-3 rounded-full border transition cursor-pointer ${theme.subCardBg} text-[#fff4de]`}
                >
                  {themeMode === 'crimson'
                    ? '🪷 Hàn Ngọc Các'
                    : '🏮 Hồng Đăng Dạ'}
                </button>
              </div>

              {/* GÓC NHẠC */}
              <div
                data-music-control="1"
                className="rounded-[26px] border border-[#3a556e]/55 bg-[#162838]/95 p-2.5 shadow-lg"
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-expanded={musicOpen}
                    onClick={() => setMusicOpen((o) => !o)}
                    className="flex-1 flex items-center justify-between px-4 py-2.5 rounded-full bg-[#132535] border border-[#3a5874]/65 hover:border-[#5882a8]/85 text-white transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base leading-none shrink-0">
                        🎵
                      </span>
                      <span className="font-bold text-sm tracking-wide truncate">
                        Góc nhạc
                      </span>
                      {musicPlaying && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-400/15 text-sky-200 border border-sky-300/30 truncate">
                          Đang phát
                        </span>
                      )}
                      {!musicPlaying && musicLoading && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-300/30 truncate">
                          Đang tải...
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-300 shrink-0 transition-transform duration-200 ${
                        musicOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      musicPlaying
                        ? stopMusic(true)
                        : startMusic(trackIndex, { manual: true })
                    }
                    className={`px-5 py-2.5 rounded-full font-bold text-sm border transition cursor-pointer shrink-0 ${
                      musicPlaying
                        ? 'bg-[#1e3a52] border-sky-300/60 text-sky-100 shadow-[0_0_14px_rgba(125,211,252,0.25)]'
                        : 'bg-[#132535] border-[#3a5874]/65 hover:border-[#5882a8]/85 text-white'
                    }`}
                  >
                    {musicPlaying ? 'Tắt' : musicLoading ? '...' : 'Bật'}
                  </button>
                </div>

                {musicOpen && (
                  <div className="mt-2.5 pt-2.5 px-1 border-t border-[#3a5874]/35 space-y-2 text-xs">
                    {playableTracks.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-1.5">
                        Chưa có bản nhạc nào trong Góc nhạc.
                      </p>
                    ) : (
                      <>
                        <div className="text-[11px] text-slate-300 flex items-center justify-between px-1">
                          <span>Giai điệu hiện tại:</span>
                          <strong className="text-sky-200 truncate max-w-[62%]">
                            {playableTracks[Number(trackIndex) || 0]?.name ||
                              playableTracks[0]?.name}
                          </strong>
                        </div>

                        {playableTracks.length > 1 && (
                          <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                            {playableTracks.map((tr, idx) => {
                              const active = (Number(trackIndex) || 0) === idx;
                              return (
                                <button
                                  key={tr.id}
                                  type="button"
                                  onClick={() => {
                                    setTrackIndex(idx);
                                    startMusic(idx, { manual: true });
                                  }}
                                  className={`w-full text-left px-3 py-1.5 rounded-full text-[11px] flex items-center justify-between transition cursor-pointer ${
                                    active
                                      ? 'bg-[#1e3a52] border border-sky-300/50 text-sky-100 font-semibold'
                                      : 'bg-[#132535]/70 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  <span className="truncate">
                                    {active ? '🎶 ' : '♪ '}
                                    {tr.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {playableTracks.length > 1 && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const next =
                                  ((Number(trackIndex) || 0) + 1) %
                                  playableTracks.length;
                                setTrackIndex(next);
                                startMusic(next, { manual: true });
                              }}
                              className="py-2 px-3 rounded-full bg-[#132535] border border-[#3a5874]/55 text-slate-100 hover:border-sky-300/50 font-semibold cursor-pointer"
                            >
                              🎵 Đổi giai điệu
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const rnd = Math.floor(
                                  Math.random() * playableTracks.length
                                );
                                setTrackIndex(rnd);
                                startMusic(rnd, { manual: true });
                              }}
                              className="py-2 px-3 rounded-full bg-[#132535] border border-[#3a5874]/55 text-slate-100 hover:border-sky-300/50 font-semibold cursor-pointer"
                            >
                              🔀 Ngẫu nhiên
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </header>

            <main className="space-y-3.5">
              {/* DÒNG THÔNG BÁO CHẠY */}
              <div
                className={`rounded-full px-3.5 py-2 border overflow-hidden whitespace-nowrap ${theme.subCardBg}`}
              >
                <div className="inline-block animate-vdc-marquee text-[11px] text-[#fde68a] font-medium">
                  {settings.marqueeText} &nbsp; • &nbsp; {settings.marqueeText}
                </div>
              </div>

              {/* MỤC SỰ KIỆN CÓ THỜI HẠN CHỈ ĐỊNH */}
              <PavilionEventSection
                event={pavilionEvent}
                nowMs={eventNowMs}
                theme={theme}
                isOwnerUnlocked={isOwnerUnlocked}
                onOpenSkillShop={() => {
                  setMintedTicket(null);
                  setTalismanSent(false);
                  setSkillError('');
                  setActiveModal('skillShop');
                }}
                onOpenAdminEventTab={() => {
                  setStudioTab('event');
                  setShowAdminModal(true);
                }}
                onFetchActiveShareReward={handleFetchActiveShareReward}
                onTriggerToast={triggerToast}
              />

              {/* ĐÀI GIEO QUẺ NHẬN CODE */}
              <section
                className={`rounded-3xl p-4 border text-center space-y-2.5 ${theme.cardBg}`}
              >
                <div className="text-2xl">🎲</div>
                <h2 className="font-display-serif text-xl font-bold text-[#fff5e0]">
                  Gieo Quẻ Nhận Code
                </h2>
                <p className="text-[11px] text-slate-300">
                  Thử vận may rút ngẫu nhiên các code được share công khai (
                  {publicCodeSamples.length} mẫu đang mở).
                </p>
                <p
                  className={`text-[11px] font-semibold ${
                    remainingFortuneDraws > 0
                      ? 'text-[#fde68a]'
                      : 'text-rose-300'
                  }`}
                >
                  {remainingFortuneDraws > 0
                    ? `✨ Còn ${remainingFortuneDraws}/${DAILY_FORTUNE_LIMIT} lượt gieo quẻ hôm nay`
                    : `🌙 Đã dùng hết ${DAILY_FORTUNE_LIMIT}/${DAILY_FORTUNE_LIMIT} lượt hôm nay • Mở lại vào ngày mai`}
                </p>
                <button
                  type="button"
                  disabled={fortuneShaking}
                  onClick={handleDrawFortuneSample}
                  className={`px-6 py-2.5 rounded-full text-xs font-bold cursor-pointer transition transform active:scale-95 disabled:opacity-60 ${
                    remainingFortuneDraws > 0
                      ? theme.primaryBtn
                      : 'bg-white/10 border border-white/15 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {fortuneShaking
                    ? '🎋 Đang lắc ống xăm...'
                    : remainingFortuneDraws > 0
                    ? '🎲 Lắc Ống Xăm Nhận Code'
                    : '🔒 Hết lượt hôm nay'}
                </button>
              </section>

              {/* ĐÀI BÌNH CHỌN SKILL */}
              {isPollEnabled && (
                <section
                  id="skill-poll-arena"
                  className={`rounded-3xl p-3.5 border space-y-3 ${theme.cardBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                        <h2 className="font-display-serif text-xl font-bold text-[#fff5e0]">
                          {skillPoll.title}
                        </h2>
                      </div>
                      <p className="text-[11px] text-slate-300">
                        {skillPoll.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isOwnerUnlocked && (
                        <button
                          type="button"
                          disabled={togglingPollEnabled}
                          onClick={() => {
                            void handleTogglePollEnabled(false);
                          }}
                          title="Tắt và ẩn Đài Bình Chọn khỏi trang chủ (mở lại trong Quản Trị -> Vote Skill)"
                          className="px-2.5 py-1 rounded-full bg-rose-950/70 hover:bg-rose-800/80 border border-rose-400/40 text-[10px] text-rose-100 font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          Ẩn đài
                        </button>
                      )}
                      <span className="px-2.5 py-1 rounded-full bg-black/35 border border-white/10 text-[10px] text-[#fde68a] font-semibold whitespace-nowrap">
                        {totalPollVotes} phiếu
                      </span>
                    </div>
                  </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={userVotedChoice === 'left'}
                    onClick={() => handleDirectSingleVote('left')}
                    className={`rounded-2xl border overflow-hidden transition cursor-pointer text-left ${
                      userVotedChoice === 'left'
                        ? 'border-[#e6be70] ring-2 ring-[#e6be70]/50'
                        : 'border-white/15 hover:border-[#e6be70]/60'
                    }`}
                  >
                    <div className="relative w-full aspect-[9/16] bg-black">
                      <CultivationSampleViewport
                        sample={{
                          scene: skillPoll.leftScene || 'lanterns',
                          duration: skillPoll.leftDuration || 2.8,
                        }}
                        videoUrl={skillPoll.leftVideoUrl || ''}
                        idbVideoKey={
                          !skillPoll.leftVideoUrl && skillPoll.leftHasCustomVideo
                            ? `poll_left_${skillPoll.pollId}`
                            : ''
                        }
                        idbThumbKey={
                          !skillPoll.leftVideoUrl && skillPoll.leftHasCustomThumb
                            ? `poll_thumb_left_${skillPoll.pollId}`
                            : ''
                        }
                      />
                      {userVotedChoice === 'left' && (
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#c83e4d] text-white text-[10px] font-bold border border-[#fde68a]">
                          ✓ Đã chọn
                        </div>
                      )}
                    </div>
                    <div className="p-2 bg-black/40 text-center space-y-1">
                      <p className="text-[11px] font-bold text-[#fff7e8] truncate">
                        {skillPoll.leftName}
                      </p>
                      <p className="text-[10px] text-[#fde68a] font-semibold">
                        {leftPercent}% ({skillPoll.leftVotes} phiếu)
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-pressed={userVotedChoice === 'right'}
                    onClick={() => handleDirectSingleVote('right')}
                    className={`rounded-2xl border overflow-hidden transition cursor-pointer text-left ${
                      userVotedChoice === 'right'
                        ? 'border-sky-300 ring-2 ring-sky-300/50'
                        : 'border-white/15 hover:border-sky-300/60'
                    }`}
                  >
                    <div className="relative w-full aspect-[9/16] bg-black">
                      <CultivationSampleViewport
                        sample={{
                          scene: skillPoll.rightScene || 'moonlake',
                          duration: skillPoll.rightDuration || 3.2,
                        }}
                        videoUrl={skillPoll.rightVideoUrl || ''}
                        idbVideoKey={
                          !skillPoll.rightVideoUrl && skillPoll.rightHasCustomVideo
                            ? `poll_right_${skillPoll.pollId}`
                            : ''
                        }
                        idbThumbKey={
                          !skillPoll.rightVideoUrl && skillPoll.rightHasCustomThumb
                            ? `poll_thumb_right_${skillPoll.pollId}`
                            : ''
                        }
                      />
                      {userVotedChoice === 'right' && (
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold border border-sky-200">
                          ✓ Đã chọn
                        </div>
                      )}
                    </div>
                    <div className="p-2 bg-black/40 text-center space-y-1">
                      <p className="text-[11px] font-bold text-[#fff7e8] truncate">
                        {skillPoll.rightName}
                      </p>
                      <p className="text-[10px] text-sky-200 font-semibold">
                        {rightPercent}% ({skillPoll.rightVotes} phiếu)
                      </p>
                    </div>
                  </button>
                </div>

                <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden flex">
                  <div
                    style={{ width: `${leftPercent}%` }}
                    className="bg-gradient-to-r from-[#c83e4d] to-[#e6be70] transition-all duration-500"
                  />
                  <div
                    style={{ width: `${rightPercent}%` }}
                    className="bg-gradient-to-r from-[#2c7da0] to-[#7fd2e6] transition-all duration-500"
                  />
                </div>
              </section>
              )}

              {/* TÌM KIẾM & TAG LỌC */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Tìm mã mẫu, tên mẫu, thể loại"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm mã #S01, tên mẫu, thể loại..."
                    className={`w-full rounded-full pl-9 pr-4 py-2.5 text-xs text-white placeholder-slate-400 outline-none border ${theme.subCardBg}`}
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {FILTER_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(tag)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border transition cursor-pointer ${
                        activeTag === tag
                          ? theme.pillActive
                          : 'bg-black/30 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* KHU TRƯNG BÀY 3 CỘT 9:16 */}
              <section id="showcase-grid" className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-display-serif text-xl font-bold text-[#fff5e0]">
                    {activeTag === NEW_CODES_FILTER_TAG
                      ? `Code Mới Ra Lò (${filteredSamples.length})`
                      : `Tàng Ảnh Trưng Bày (${filteredSamples.length})`}
                  </h2>
                  <div className="flex items-center gap-3">
                    {savedPaymentReceipts.length > 0 && (
                      <button
                        type="button"
                        onClick={handleOpenSavedReceipts}
                        className="text-[11px] font-semibold text-emerald-300 underline cursor-pointer"
                      >
                        🎁 Code đã mua ({savedPaymentReceipts.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMintedTicket(null);
                        setTalismanSent(false);
                        setSkillError('');
                        setActiveModal('skillShop');
                      }}
                      className="text-[11px] font-semibold text-[#fde68a] underline cursor-pointer"
                    >
                      🦋 Giỏ Skill ({selectedSkillIds.length})
                    </button>
                  </div>
                </div>

                {filteredSamples.length === 0 ? (
                  <div
                    className={`rounded-3xl p-8 text-center text-xs text-slate-400 border ${theme.cardBg}`}
                  >
                    Chưa có mẫu nào khớp bộ lọc hiện tại.
                  </div>
                ) : (
                  <>
                    <div
                      data-testid="showcase-grid-items"
                      className="grid grid-cols-3 gap-2"
                    >
                      {showcasePage.visibleItems.map((s) => {
                        const locked = isSampleLockedForVisitor(s);
                        const liked = Boolean(likedMap[s.id]);
                        const inCart = selectedSkillIds.includes(s.id);

                        return (
                          <article
                            key={s.id}
                            className={`rounded-2xl border overflow-hidden flex flex-col transition hover:border-[#e6be70]/70 ${theme.cardBg}`}
                          >
                            <div className="relative w-full aspect-[9/16] rounded-t-2xl overflow-hidden bg-black">
                              <button
                                type="button"
                                aria-label={`${locked ? 'Mở khoá VIP' : 'Thĩnh mẫu'} ${s.code} ${s.title}`}
                                onClick={(e) => handleOpenSkillShopFromCard(s, e)}
                                className="block w-full h-full cursor-pointer"
                              >
                                <CultivationSampleViewport
                                  sample={s}
                                  locked={locked}
                                  priority={2}
                                />
                              </button>

                              <span className="pointer-events-none absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-[9px] font-mono font-bold text-[#fde68a] border border-white/15">
                                {s.code}
                              </span>

                              <button
                                type="button"
                                aria-label={`Thả tim ${s.code}`}
                                aria-pressed={liked}
                                onClick={(e) => handleToggleSingleLike(s.id, e)}
                                className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold flex items-center gap-0.5 border cursor-pointer ${
                                  liked
                                    ? 'bg-rose-600/90 border-rose-300 text-white'
                                    : 'bg-black/75 border-white/15 text-slate-200'
                                }`}
                              >
                                <Heart
                                  className={`w-2.5 h-2.5 ${liked ? 'fill-current' : ''}`}
                                />
                                <span>{s.likes || 0}</span>
                              </button>

                              <span className="pointer-events-none absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[8px] text-slate-200">
                                {s.duration}s
                              </span>
                            </div>

                            <div className="p-1.5 flex flex-col gap-1">
                              <p className="text-[10px] font-semibold text-[#fff7e8] truncate">
                                {s.title}
                              </p>
                              <button
                                type="button"
                                aria-label={`${locked ? 'Mở VIP' : 'Thĩnh mẫu'} ${s.code}`}
                                onClick={(e) => handleOpenSkillShopFromCard(s, e)}
                                className={`w-full py-1 rounded-xl text-[9px] font-bold transition cursor-pointer ${
                                  inCart
                                    ? 'bg-emerald-600/85 text-white border border-emerald-300/50'
                                    : theme.primaryBtn
                                }`}
                              >
                                {locked
                                  ? '🔒 Mở VIP'
                                  : inCart
                                  ? '✓ Đã chọn (1)'
                                  : '🪷 Thĩnh mẫu'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {(showcasePage.hasMore || visibleCount > SHOWCASE_PAGE_SIZE) && (
                      <div className="flex items-center justify-center gap-2 pt-1">
                        {showcasePage.hasMore && (
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleCount(showcasePage.nextVisibleCount)
                            }
                            className={`px-5 py-2 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
                          >
                            Xem thêm (còn {showcasePage.remainingCount} mẫu)
                          </button>
                        )}
                        {visibleCount > SHOWCASE_PAGE_SIZE && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount(SHOWCASE_PAGE_SIZE)}
                            className={`px-4 py-2 rounded-full text-xs font-semibold border text-slate-200 cursor-pointer ${theme.subCardBg}`}
                          >
                            Thu gọn
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            </main>

            {/* FOOTER + NÚT MỞ QUẢN TRỊ CHỦ CÁC */}
            <footer className="pt-3 pb-8 text-center space-y-2 text-[11px] text-slate-400">
              <div className="flex items-center justify-center gap-4">
                <a
                  href={settings.socialTiktok || '#'}
                  target={/^https?:\/\//i.test(settings.socialTiktok || '') ? '_blank' : undefined}
                  rel={/^https?:\/\//i.test(settings.socialTiktok || '') ? 'noopener noreferrer' : undefined}
                  className="hover:text-[#fde68a]"
                >
                  TikTok
                </a>
                <span aria-hidden="true">•</span>
                <a
                  href={settings.socialFacebook || '#'}
                  target={/^https?:\/\//i.test(settings.socialFacebook || '') ? '_blank' : undefined}
                  rel={/^https?:\/\//i.test(settings.socialFacebook || '') ? 'noopener noreferrer' : undefined}
                  className="hover:text-[#fde68a]"
                >
                  Facebook
                </a>
                <span aria-hidden="true">•</span>
                <a
                  href={settings.socialDiscord || '#'}
                  target={/^https?:\/\//i.test(settings.socialDiscord || '') ? '_blank' : undefined}
                  rel={/^https?:\/\//i.test(settings.socialDiscord || '') ? 'noopener noreferrer' : undefined}
                  className="hover:text-[#fde68a]"
                >
                  Discord
                </a>
              </div>
              <div className="flex items-center justify-center gap-2">
                <span>© {settings.pavilionName}</span>
                <span aria-hidden="true">•</span>
                <button
                  type="button"
                  onClick={openOwnerGate}
                  className="text-slate-400 hover:text-[#fde68a] underline cursor-pointer"
                >
                  印 Chủ Các
                </button>
              </div>
            </footer>
          </div>

          {/* NÚT TIỆN ÍCH NỔI THU NHỎ & KÉO LÊN XUỐNG */}
          <div
            style={{ top: `${dockYPercent}%` }}
            onPointerDown={handleDockPointerDown}
            onClickCapture={handleDockClickCapture}
            className={`fixed right-3 -translate-y-1/2 z-40 touch-none select-none ${
              isDraggingDock ? 'scale-105' : ''
            }`}
          >
            {dockCollapsed ? (
              <button
                type="button"
                aria-label="Mở thanh tiện ích nổi"
                onClick={() => setDockCollapsed(false)}
                title="Chạm để mở tiện ích • Giữ để kéo lên xuống"
                className="w-11 h-11 rounded-full bg-[#1a1118]/95 border-2 border-[#e6be70]/70 shadow-[0_6px_20px_rgba(0,0,0,0.6)] flex items-center justify-center text-lg cursor-pointer"
              >
                🏮
              </button>
            ) : (
              <div className="rounded-full p-1.5 bg-[#160e15]/95 border border-[#e6be70]/45 shadow-2xl flex flex-col items-center gap-2">
                <button
                  type="button"
                  aria-label="Thu nhỏ tiện ích"
                  onClick={() => setDockCollapsed(true)}
                  title="Thu nhỏ thành 1 hình tròn"
                  className="w-9 h-9 rounded-full bg-white/10 text-slate-200 flex items-center justify-center text-xs cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-label="Lên đầu trang"
                  onClick={() =>
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }
                  title="Lên đầu trang"
                  className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>

                {isPollEnabled && (
                  <button
                    type="button"
                    aria-label="Đi tới Đài Bình Chọn"
                    onClick={() =>
                      document
                        .getElementById('skill-poll-arena')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                    title="Đài bình chọn"
                    className="w-9 h-9 rounded-full bg-white/10 text-amber-300 flex items-center justify-center cursor-pointer"
                  >
                    <Flame className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Gieo quẻ nhận code"
                  onClick={handleDrawFortuneSample}
                  title="Gieo quẻ nhận code"
                  className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-base cursor-pointer"
                >
                  🎲
                </button>

                <button
                  type="button"
                  aria-label="Mở Thĩnh Mẫu nhanh"
                  onClick={() => {
                    setMintedTicket(null);
                    setOrderTab('builder');
                    setActiveModal('orderGuide');
                  }}
                  title="Thĩnh Mẫu"
                  className="w-9 h-9 rounded-full bg-[#c83e4d] text-white flex items-center justify-center text-base shadow cursor-pointer"
                >
                  🏮
                </button>
              </div>
            )}
          </div>

          <PublicModals
            activeModal={activeModal}
            setActiveModal={setActiveModal}
            theme={theme}
            settings={settings}
            samples={samples}
            rankedByLikes={rankedByLikes}
            qrUrlsMap={qrUrlsMap}
            isSampleLockedForVisitor={isSampleLockedForVisitor}
            onOpenSkillShopFromCard={handleOpenSkillShopFromCard}
            guestbookTab={guestbookTab}
            setGuestbookTab={setGuestbookTab}
            guestNotes={guestNotes}
            noteAuthor={noteAuthor}
            setNoteAuthor={setNoteAuthor}
            noteContent={noteContent}
            setNoteContent={setNoteContent}
            onAddGuestNote={handleAddGuestNote}
            orderLookupQuery={orderLookupQuery}
            setOrderLookupQuery={setOrderLookupQuery}
            matchedLookupOrders={matchedLookupOrders}
            orderTab={orderTab}
            setOrderTab={setOrderTab}
            orderService={orderService}
            setOrderService={setOrderService}
            orderStyle={orderStyle}
            setOrderStyle={setOrderStyle}
            orderQty={orderQty}
            setOrderQty={setOrderQty}
            orderAspect={orderAspect}
            setOrderAspect={setOrderAspect}
            orderCodes={orderCodes}
            onToggleCodeInOrder={handleToggleCodeInOrder}
            orderClientName={orderClientName}
            setOrderClientName={setOrderClientName}
            orderClientContact={orderClientContact}
            setOrderClientContact={setOrderClientContact}
            orderPayerTransferInfo={orderPayerTransferInfo}
            setOrderPayerTransferInfo={setOrderPayerTransferInfo}
            orderMusicIdea={orderMusicIdea}
            setOrderMusicIdea={setOrderMusicIdea}
            orderExtraNote={orderExtraNote}
            setOrderExtraNote={setOrderExtraNote}
            orderNeedPrivacy={orderNeedPrivacy}
            setOrderNeedPrivacy={setOrderNeedPrivacy}
            orderAgreedRules={orderAgreedRules}
            setOrderAgreedRules={setOrderAgreedRules}
            orderError={orderError}
            currentEstimate={currentEstimate}
            onMintJadeOrder={handleMintJadeOrder}
            mintedTicket={mintedTicket}
            setMintedTicket={setMintedTicket}
            sendingTalisman={sendingTalisman}
            talismanSent={talismanSent}
            onSendFlyingTalisman={handleSendFlyingTalisman}
            onDownloadTicketPng={handleDownloadTicketPng}
            onStartAutoPaymentCheckout={() => {
              void handleStartAutoPaymentCheckout();
            }}
            startingPayment={startingPayment}
            savedReceiptsCount={savedPaymentReceipts.length}
            onOpenSavedReceipts={handleOpenSavedReceipts}
            activeEvent={pavilionEvent}
            eventNowMs={eventNowMs}
            selectedSkillIds={selectedSkillIds}
            selectedSkillObjects={selectedSkillObjects}
            onToggleUniqueSkill={handleToggleUniqueSkill}
            skillShopFilter={skillShopFilter}
            setSkillShopFilter={setSkillShopFilter}
            skillShopEstimateText={skillShopEstimateText}
            skillShopExactVnd={skillShopExactVnd}
            skillShopMissingPriceCodes={skillShopMissingPriceCodes}
            skillClientName={skillClientName}
            setSkillClientName={setSkillClientName}
            skillClientContact={skillClientContact}
            setSkillClientContact={setSkillClientContact}
            skillPayerTransferInfo={skillPayerTransferInfo}
            setSkillPayerTransferInfo={setSkillPayerTransferInfo}
            skillClientNote={skillClientNote}
            setSkillClientNote={setSkillClientNote}
            skillNeedPrivacy={skillNeedPrivacy}
            setSkillNeedPrivacy={setSkillNeedPrivacy}
            skillAgreedRules={skillAgreedRules}
            setSkillAgreedRules={setSkillAgreedRules}
            skillError={skillError}
            onMintSkillShopOrder={handleMintSkillShopOrder}
            fortuneSample={fortuneSample}
            fortuneShaking={fortuneShaking}
            fortuneMissBlessing={fortuneMissBlessing}
            fortuneLimitReached={fortuneLimitReached}
            remainingFortuneDraws={remainingFortuneDraws}
            onRetryFortuneDraw={handleDrawFortuneSample}
            samplesLoading={!cloudSamplesLoaded && samples.length === 0}
            vipInputPin={vipInputPin}
            setVipInputPin={setVipInputPin}
            onUnlockVipSubmit={handleUnlockVipSubmit}
          />

          <PaymentCheckoutModal
            open={activeModal === 'paymentCheckout'}
            onClose={() => setActiveModal(null)}
            theme={theme}
            settings={settings}
            session={activePaymentSession}
            loadingSession={loadingPaymentSession}
            savedReceipts={savedPaymentReceipts}
            onSelectSavedReceipt={(sid) => setActivePaymentSessionId(sid)}
            onNotify={triggerToast}
          />

          <AdminModals
            theme={theme}
            settings={settings}
            showOwnerGate={showOwnerGate}
            setShowOwnerGate={setShowOwnerGate}
            authUserEmail={authUser?.email || null}
            authSigningIn={authSigningIn}
            authError={authError}
            onGoogleSignInOwner={handleGoogleSignInOwner}
            onGoogleSignOutOwner={handleGoogleSignOutOwner}
            showAdminModal={showAdminModal}
            setShowAdminModal={setShowAdminModal}
            isOwnerUnlocked={isOwnerUnlocked}
            onLockOwnerStudio={handleGoogleSignOutOwner}
            studioTab={studioTab}
            setStudioTab={setStudioTab}
            editingId={editingId}
            formTitle={formTitle}
            setFormTitle={setFormTitle}
            formCategory={formCategory}
            setFormCategory={setFormCategory}
            formAspect={formAspect}
            setFormAspect={setFormAspect}
            formPrice={formPrice}
            setFormPrice={setFormPrice}
            formMode={formMode}
            setFormMode={setFormMode}
            formDrvUrl={formDrvUrl}
            setFormDrvUrl={setFormDrvUrl}
            formVipPin={formVipPin}
            setFormVipPin={setFormVipPin}
            formVideoUrl={formVideoUrl}
            setFormVideoUrl={handleChangeFormVideoUrl}
            formQrUrlsText={formQrUrlsText}
            setFormQrUrlsText={setFormQrUrlsText}
            formVaultQrUrlsText={formVaultQrUrlsText}
            setFormVaultQrUrlsText={setFormVaultQrUrlsText}
            formVaultDrvUrl={formVaultDrvUrl}
            setFormVaultDrvUrl={setFormVaultDrvUrl}
            formVaultNote={formVaultNote}
            setFormVaultNote={setFormVaultNote}
            pendingVaultQrCount={pendingVaultQrFiles.length}
            onPickVaultQrFiles={setPendingVaultQrFiles}
            pendingVideoPreview={pendingVideoPreview}
            detectedDuration={detectedDuration}
            savingSample={savingSample}
            onPickSampleVideoFile={handlePickSampleVideoFile}
            onPickQrFiles={setPendingQrFiles}
            onResetUploadForm={resetUploadForm}
            onPublishOrUpdateSample={handlePublishOrUpdateSample}
            samples={samples}
            vaultBySampleId={vaultBySampleId}
            onPurgeDemos={handlePurgeDemos}
            onStartEditSample={handleStartEditSample}
            onQuickUpdateSamplePrice={handleQuickUpdateSamplePrice}
            onQuickReplaceSampleVideo={handleQuickReplaceSampleVideo}
            replacingVideoId={replacingVideoId}
            onQuickReplaceSampleQr={handleQuickReplaceSampleQr}
            replacingQrId={replacingQrId}
            onDeleteSample={handleDeleteSample}
            pollTitleDraft={pollTitleDraft}
            setPollTitleDraft={setPollTitleDraft}
            pollLeftNameDraft={pollLeftNameDraft}
            setPollLeftNameDraft={setPollLeftNameDraft}
            pollRightNameDraft={pollRightNameDraft}
            setPollRightNameDraft={setPollRightNameDraft}
            pollLeftVideoUrlDraft={pollLeftVideoUrlDraft}
            setPollLeftVideoUrlDraft={setPollLeftVideoUrlDraft}
            pollRightVideoUrlDraft={pollRightVideoUrlDraft}
            setPollRightVideoUrlDraft={setPollRightVideoUrlDraft}
            leftPollPreviewUrl={leftPollPreviewUrl}
            rightPollPreviewUrl={rightPollPreviewUrl}
            pollVideoUrls={{
              left: skillPoll.leftVideoUrl || '',
              right: skillPoll.rightVideoUrl || '',
            }}
            onPickPollAlbumVideo={handlePickPollAlbumVideo}
            onSavePollConfig={handleSavePollConfig}
            pollEnabled={isPollEnabled}
            togglingPollEnabled={togglingPollEnabled}
            onTogglePollEnabled={(next) => {
              void handleTogglePollEnabled(next);
            }}
            pendingTrackFileName={pendingTrackFileName}
            newTrackTitle={newTrackTitle}
            setNewTrackTitle={setNewTrackTitle}
            newTrackLink={newTrackLink}
            setNewTrackLink={setNewTrackLink}
            extractingAudio={extractingAudio}
            customTracks={customTracks}
            onPickCustomMusicFile={handlePickCustomMusicFile}
            onSaveNewMusicTrack={handleSaveNewMusicTrack}
            onPlayCustomTrack={(idx) => {
              setTrackIndex(idx);
              startMusic(idx, { manual: true });
            }}
            onDeleteCustomTrack={handleDeleteCustomTrack}
            ordersInbox={ordersInbox}
            onDeleteOrder={(ord) => {
              void handleDeleteOrder(ord);
            }}
            onConfirmOrderPayment={(ord) => {
              void handleConfirmOrderPayment(ord);
            }}
            onRejectOrderZaloPay={(ord) => {
              void handleRejectOrderZaloPay(ord);
            }}
            confirmingOrderId={confirmingOrderId}
            cloudinaryConfigured={cloudinaryConfigured}
            localUnsyncedCount={localUnsyncedSamples.length}
            hasUnsyncedPollVideos={hasUnsyncedPollVideos}
            otherCloudSampleCount={otherCloudSamples.length}
            hasOtherCloudPollVideos={hasOtherCloudPollVideos}
            bulkSyncing={bulkSyncing}
            bulkSyncProgress={bulkSyncProgress}
            onStartBulkCloudSync={() => {
              void handleStartBulkCloudSync();
            }}
            onStartCloudToCloudMigration={() => {
              void handleStartCloudToCloudMigration();
            }}
            onBatchAutoMatchAlbumVideos={(files) => {
              void handleBatchAutoMatchVideosFromAlbum(files);
            }}
            onCancelBulkCloudSync={handleCancelBulkCloudSync}
            savingPoll={savingPoll}
            samplesNeedingQr={samplesNeedingQr}
            scanningQrBatch={scanningQrBatch}
            uploadingQrBatch={uploadingQrBatch}
            qrBatchProgress={qrBatchProgress}
            stagedQrRows={stagedQrRows}
            skippedNonQrCount={skippedNonQrCount}
            skippedDuplicateQrCount={skippedDuplicateQrCount}
            onPickBatchQrFiles={(files) => {
              void handlePickBatchQrFiles(files);
            }}
            onChangeStagedQrRowSample={handleChangeStagedQrRowSample}
            onRemoveStagedQrRow={handleRemoveStagedQrRow}
            onAutoFillStagedQrOrder={handleAutoFillStagedQrOrder}
            onConfirmUploadStagedQrs={() => {
              void handleConfirmUploadStagedQrs();
            }}
            onClearStagedQrs={handleClearStagedQrs}
            onCancelQrBatch={handleCancelQrBatch}
            activeEvent={pavilionEvent}
            eventNowMs={eventNowMs}
            eventDraft={eventDraft}
            setEventDraft={setEventDraft}
            pendingEventQrCount={pendingEventQrFiles.length}
            onPickEventQrFiles={setPendingEventQrFiles}
            savingEvent={savingEvent}
            togglingEvent={togglingEvent}
            eventFormError={eventFormError}
            onQuickToggleEventEnabled={(next) => {
              void handleQuickToggleEventEnabled(next);
            }}
            onSaveEvent={(e) => {
              void handleSavePavilionEvent(e);
            }}
            settingsDraft={settingsDraft}
            setSettingsDraft={setSettingsDraft}
            onSaveSystemSettings={handleSaveSystemSettings}
          />

          {/* TOAST THÔNG BÁO */}
          {toastMsg && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#1a0f18]/95 border border-[#e6be70] text-[#fde68a] text-xs font-semibold shadow-2xl whitespace-nowrap"
            >
              {toastMsg}
            </div>
          )}
        </div>
      )}
    </>
  );
}
