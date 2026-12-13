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
  DEFAULT_POLL,
  FILTER_TAGS,
  INITIAL_DEMO_SAMPLES,
  INITIAL_GUEST_NOTES,
  MELODY_TRACKS,
  SAMPLE_CATEGORIES,
  SHOWCASE_PAGE_SIZE,
  getThemeConfig,
} from './constants';
import type {
  ActiveModalType,
  AspectRatioOption,
  CustomTrackRecord,
  GuestNote,
  GuestbookTabType,
  OrderServiceId,
  OrderTicket,
  PavilionSettings,
  PlayableTrack,
  QrAsset,
  SampleCodeType,
  SampleItem,
  SkillPoll,
  StudioTabType,
  ThemeMode,
} from './types';
import {
  calculateOrderEstimate,
  calculatePollPercentages,
  calculateSkillShopEstimate,
  filterSamples,
  hashSecretPin,
  isShowcaseSample,
  isValidExternalVideoUrl,
  lookupOrders,
  normalizeSettings,
  paginateSamples,
  resolveOrderStyle,
  sanitizeSamplesForStorage,
  validateJadeOrder,
  validateSkillShopOrder,
  validateVipPasscode,
} from './utils/logic';
import {
  deleteMediaBlob,
  downloadOrderTicketPng,
  extractPureAudioBlob,
  getAudioContextConstructor,
  loadMediaBlob,
  probeAlbumVideo,
  safeGetStorage,
  safeRevokeObjectUrl,
  safeSetStorage,
  saveMediaBlob,
} from './utils/storage';
import { CelestialBackdropCanvas } from './components/CelestialBackdropCanvas';
import { CultivationSampleViewport } from './components/CultivationSampleViewport';
import { PublicModals } from './components/PublicModals';
import { AdminModals } from './components/AdminModals';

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

  const [samples, setSamples] = useState<SampleItem[]>(() =>
    sanitizeSamplesForStorage(
      safeGetStorage<SampleItem[]>('vdc_samples_v3', INITIAL_DEMO_SAMPLES)
    )
  );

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
  const [trackIndex, setTrackIndex] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const customAudioRef = useRef<HTMLAudioElement | null>(null);

  const [customTracks, setCustomTracks] = useState<CustomTrackRecord[]>(() =>
    safeGetStorage<CustomTrackRecord[]>('vdc_custom_tracks_v1', [])
  );
  const [hideDefaultTracks, setHideDefaultTracks] = useState<boolean>(() =>
    safeGetStorage<boolean>('vdc_hide_default_tracks_v1', false)
  );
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
  const [votedPollsMap, setVotedPollsMap] = useState<
    Record<string, 'left' | 'right'>
  >(() =>
    safeGetStorage<Record<string, 'left' | 'right'>>('vdc_voted_polls_v3', {})
  );
  const voteLockRef = useRef(false);

  /* -------------------- MODAL CÔNG KHAI -------------------- */
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [fortuneSample, setFortuneSample] = useState<SampleItem | null>(null);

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
  const [orderMusicIdea, setOrderMusicIdea] = useState('');
  const [orderNeedPrivacy, setOrderNeedPrivacy] = useState(false);
  const [orderAgreedRules, setOrderAgreedRules] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [mintedTicket, setMintedTicket] = useState<OrderTicket | null>(null);
  const [sendingTalisman, setSendingTalisman] = useState(false);
  const [talismanSent, setTalismanSent] = useState(false);

  const [ordersInbox, setOrdersInbox] = useState<OrderTicket[]>(() =>
    safeGetStorage<OrderTicket[]>('vdc_orders_inbox_v3', [])
  );

  /* -------------------- ĐỘNG PHỦ CHỦ CÁC - QUẢN TRỊ -------------------- */
  const [ownerPinHash, setOwnerPinHash] = useState<string>(() =>
    safeGetStorage<string>('vdc_owner_pin_hash_v3', '')
  );
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [showPinGate, setShowPinGate] = useState(false);
  const [pinGateInput, setPinGateInput] = useState('');
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTabType>('upload');
  const emblemTapRef = useRef<number[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>(SAMPLE_CATEGORIES[0]);
  const [formAspect, setFormAspect] = useState<AspectRatioOption>('9:16');
  const [formSoftware, setFormSoftware] = useState('After Effects • 60fps');
  const [formDesc, setFormDesc] = useState('');
  const [formMode, setFormMode] = useState<SampleCodeType>('none');
  const [formDrvUrl, setFormDrvUrl] = useState('');
  const [formVipPin, setFormVipPin] = useState('');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [pendingVideoThumbBlob, setPendingVideoThumbBlob] =
    useState<Blob | null>(null);
  const [pendingVideoPreview, setPendingVideoPreview] = useState('');
  const [detectedDuration, setDetectedDuration] = useState(3.0);
  const [pendingQrFiles, setPendingQrFiles] = useState<File[]>([]);

  const [pollTitleDraft, setPollTitleDraft] = useState(skillPoll.title);
  const [pollSubDraft] = useState(skillPoll.subtitle);
  const [pollLeftNameDraft, setPollLeftNameDraft] = useState(skillPoll.leftName);
  const [pollRightNameDraft, setPollRightNameDraft] = useState(
    skillPoll.rightName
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
  const [newOwnerPinDraft, setNewOwnerPinDraft] = useState('');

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
    () => safeSetStorage('vdc_samples_v3', sanitizeSamplesForStorage(samples)),
    [samples]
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
    () => safeSetStorage('vdc_orders_inbox_v3', ordersInbox),
    [ordersInbox]
  );
  useEffect(() => safeSetStorage('vdc_guest_notes_v1', guestNotes), [guestNotes]);
  useEffect(
    () => safeSetStorage('vdc_custom_tracks_v1', customTracks),
    [customTracks]
  );
  useEffect(
    () => safeSetStorage('vdc_hide_default_tracks_v1', hideDefaultTracks),
    [hideDefaultTracks]
  );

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
              blob = await extractPureAudioBlob(blob);
              await saveMediaBlob(`music_${t.id}`, blob);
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
    };
  }, []);

  /* -------------------- XỬ LÝ GÓC NHẠC -------------------- */
  const playableTracks = useMemo<PlayableTrack[]>(() => {
    const list: PlayableTrack[] = [];
    customTracks.forEach((t) => {
      const src = customTrackUrlsMap[t.id] || t.externalUrl || '';
      if (src) {
        list.push({ id: t.id, name: t.name, type: 'audio', src });
      }
    });
    if (settings.customMp3Url) {
      list.push({
        id: 'legacy_mp3',
        name: 'Nhạc riêng Chủ Các',
        type: 'audio',
        src: settings.customMp3Url,
      });
    }
    if (!hideDefaultTracks || list.length === 0) {
      MELODY_TRACKS.forEach((m, idx) => {
        list.push({
          id: `default_${idx}`,
          name: m.name,
          type: 'synth',
          notes: m.notes,
        });
      });
    }
    return list;
  }, [customTracks, customTrackUrlsMap, settings.customMp3Url, hideDefaultTracks]);

  const stopMusic = useCallback(() => {
    if (musicTimerRef.current) {
      clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
    }
    if (customAudioRef.current) {
      customAudioRef.current.pause();
    }
    setMusicPlaying(false);
  }, []);

  const startMusic = useCallback(
    (targetIdx = trackIndex) => {
      stopMusic();
      if (playableTracks.length === 0) return;
      const safeIdx =
        typeof targetIdx === 'number' &&
        targetIdx >= 0 &&
        targetIdx < playableTracks.length
          ? targetIdx
          : 0;
      const chosen = playableTracks[safeIdx] || playableTracks[0];

      if (chosen.type === 'audio' && chosen.src && customAudioRef.current) {
        customAudioRef.current.src = chosen.src;
        customAudioRef.current
          .play()
          .then(() => setMusicPlaying(true))
          .catch(() => triggerToast('⚠️ Chạm lại nút Bật để phát nhạc!'));
        return;
      }

      try {
        const AudioCtx = getAudioContextConstructor();
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume();
        }

        const notes = chosen.notes || MELODY_TRACKS[0].notes;
        let step = 0;

        const playPluck = () => {
          const ctx = audioCtxRef.current;
          if (!ctx) return;
          const freq = notes[step % notes.length];
          step += 1;

          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);

          gain.gain.setValueAtTime(0.001, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 1.15);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 1.2);
        };

        playPluck();
        musicTimerRef.current = setInterval(playPluck, 950);
        setMusicPlaying(true);
      } catch {
        triggerToast('⚠️ Trình duyệt chặn tự phát âm thanh!');
      }
    },
    [trackIndex, playableTracks, stopMusic, triggerToast]
  );

  const handlePickCustomMusicFile = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    if (pendingTrackFile) {
      setExtractingAudio(true);
      const pureAudioBlob = await extractPureAudioBlob(pendingTrackFile);
      await saveMediaBlob(`music_${id}`, pureAudioBlob);
      const liveUrl = URL.createObjectURL(pureAudioBlob);
      setCustomTrackUrlsMap((prev) => ({ ...prev, [id]: liveUrl }));
      setExtractingAudio(false);
      hasIdbBlob = true;
    }

    const newRecord: CustomTrackRecord = {
      id,
      name,
      hasIdbBlob,
      externalUrl: pendingTrackFile ? '' : newTrackLink.trim(),
    };

    setCustomTracks((prev) => [newRecord, ...prev]);
    setNewTrackTitle('');
    setNewTrackLink('');
    setPendingTrackFile(null);
    setPendingTrackFileName('');
    setTrackIndex(0);
    triggerToast(`🎵 Đã tách & lưu nhạc "${name}" vào Góc nhạc!`);
  };

  const handleDeleteCustomTrack = async (track: CustomTrackRecord) => {
    if (track.hasIdbBlob) {
      await deleteMediaBlob(`music_${track.id}`);
    }
    setCustomTracks((prev) => prev.filter((x) => x.id !== track.id));
    setTrackIndex(0);
    stopMusic();
    triggerToast(`🗑️ Đã xoá bài "${track.name}"`);
  };

  useEffect(() => {
    return () => {
      if (musicTimerRef.current) clearInterval(musicTimerRef.current);
    };
  }, []);

  /* -------------------- ĐÀI BÌNH CHỌN SKILL -------------------- */
  const userVotedChoice = votedPollsMap[skillPoll.pollId] || null;
  const {
    total: totalPollVotes,
    leftPercent,
    rightPercent,
  } = calculatePollPercentages(skillPoll.leftVotes, skillPoll.rightVotes);

  const handleDirectSingleVote = (side: 'left' | 'right') => {
    if (userVotedChoice || voteLockRef.current) {
      triggerToast('⚔️ Mỗi người chỉ được bình chọn duy nhất 1 lần!');
      return;
    }
    voteLockRef.current = true;
    setSkillPoll((prev) => ({
      ...prev,
      leftVotes:
        side === 'left' ? (Number(prev.leftVotes) || 0) + 1 : prev.leftVotes,
      rightVotes:
        side === 'right' ? (Number(prev.rightVotes) || 0) + 1 : prev.rightVotes,
    }));
    setVotedPollsMap((prev) => ({ ...prev, [skillPoll.pollId]: side }));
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

  const handleToggleSingleLike = (
    sampleId: string,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const already = Boolean(likedMap[sampleId]);
    setLikedMap((prev) => ({ ...prev, [sampleId]: !already }));
    setSamples((prev) =>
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

  const handleDrawFortuneSample = () => {
    if (publicCodeSamples.length === 0) {
      setFortuneSample(null);
      setActiveModal('fortuneSlip');
      return;
    }
    const picked =
      publicCodeSamples[Math.floor(Math.random() * publicCodeSamples.length)];
    setFortuneSample(picked);
    setActiveModal('fortuneSlip');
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

  const skillShopEstimateText = useMemo(
    () => calculateSkillShopEstimate(selectedSkillObjects.length),
    [selectedSkillObjects.length]
  );

  const handleMintSkillShopOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateSkillShopOrder({
      selectedCount: selectedSkillObjects.length,
      clientName: skillClientName,
      clientContact: skillClientContact,
      agreedRules: skillAgreedRules,
    });
    if (err) {
      setSkillError(err);
      return;
    }

    setSkillError('');
    setTalismanSent(false);
    setMintedTicket({
      ticketId: `#SK-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleString('vi-VN'),
      client: skillClientName.trim(),
      contact: skillClientContact.trim(),
      serviceName: 'Mua Skill Trưng Bày',
      qty: selectedSkillObjects.length,
      vibe: 'Mỗi loại x1',
      aspect: '9:16',
      codes: selectedSkillObjects.map((s) => `${s.code} (${s.title})`),
      needPrivacy: skillNeedPrivacy,
      idea:
        skillClientNote.trim() ||
        'Thĩnh các mẫu skill đã tích chọn trên trang.',
      priceDisplay: skillShopEstimateText,
    });
  };

  /* -------------------- ĐÀI KHẮC NGỌC GIẢN — THĨNH MẪU -------------------- */
  const currentEstimate = useMemo(
    () => calculateOrderEstimate(orderService, orderQty),
    [orderService, orderQty]
  );

  const handleToggleCodeInOrder = (sample: SampleItem) => {
    const label = `${sample.code} (${sample.title})`;
    setOrderCodes((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const handleMintJadeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateJadeOrder({
      clientName: orderClientName,
      clientContact: orderClientContact,
      musicIdea: orderMusicIdea,
      agreedRules: orderAgreedRules,
    });
    if (err) {
      setOrderError(err);
      return;
    }

    setOrderError('');
    setTalismanSent(false);
    const resolvedVibe = resolveOrderStyle(orderService, orderStyle);

    setMintedTicket({
      ticketId: `#NG-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleString('vi-VN'),
      client: orderClientName.trim(),
      contact: orderClientContact.trim(),
      serviceName: currentEstimate.serviceName,
      qty: orderQty,
      vibe: resolvedVibe,
      aspect: orderService === 'remake_skill' ? 'Theo mẫu' : orderAspect,
      codes: orderCodes,
      needPrivacy: orderNeedPrivacy,
      idea: orderMusicIdea.trim(),
      priceDisplay: currentEstimate.priceDisplay,
    });
  };

  const handleSendFlyingTalisman = async () => {
    if (!mintedTicket) return;
    setSendingTalisman(true);
    setOrdersInbox((prev) => {
      if (prev.some((x) => x.ticketId === mintedTicket.ticketId)) return prev;
      return [mintedTicket, ...prev];
    });

    if (settings.discordWebhook && settings.discordWebhook.startsWith('http')) {
      try {
        await fetch(settings.discordWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `🏮 **ĐƠN THĨNH MẪU MỚI ${mintedTicket.ticketId}**\n• **Tên / @username:** ${mintedTicket.client}\n• **Tik / FB / Dis:** ${mintedTicket.contact}\n• **Hạng mục:** ${mintedTicket.serviceName} (x${mintedTicket.qty})\n• **Hình thức:** ${mintedTicket.vibe} • Khung ${mintedTicket.aspect}\n• **Mẫu chọn:** ${
              mintedTicket.codes.join(', ') || 'Không có'
            }\n• **Tạm tính:** ~${mintedTicket.priceDisplay}\n• **Yêu cầu:** ${mintedTicket.idea}`,
          }),
        });
      } catch {
        // Bỏ qua lỗi mạng
      }
    }

    setSendingTalisman(false);
    setTalismanSent(true);
    triggerToast('🚀 Đã phóng Truyền Âm Phù gửi đơn tới Động Phủ Chủ Các!');
  };

  const handleAddGuestNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = noteContent.trim();
    if (!cleanText) {
      triggerToast('⚠️ Hãy viết đôi lời nhắn trước khi ghim lưu bút nhé!');
      return;
    }
    const newEntry: GuestNote = {
      id: `gn_${Date.now()}`,
      author: noteAuthor.trim() || 'Khách ẩn danh',
      text: cleanText,
      time: new Date().toLocaleDateString('vi-VN'),
    };
    setGuestNotes((prev) => [newEntry, ...prev]);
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
  const openOwnerGate = () => {
    if (isOwnerUnlocked) {
      setSettingsDraft(settings);
      setShowAdminModal(true);
      return;
    }
    setPinGateInput('');
    setShowPinGate(true);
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

  const handleVerifyOrCreateOwnerPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinGateInput.trim();
    if (clean.length < 3) {
      triggerToast('⚠️ Mật lệnh cần tối thiểu 3 ký tự!');
      return;
    }
    const hashed = hashSecretPin(clean);
    if (!ownerPinHash) {
      setOwnerPinHash(hashed);
      safeSetStorage('vdc_owner_pin_hash_v3', hashed);
      setIsOwnerUnlocked(true);
      setShowPinGate(false);
      setSettingsDraft(settings);
      setShowAdminModal(true);
      triggerToast('👑 Đã thiết lập Mật Lệnh Chủ Các & mở Động Phủ!');
      return;
    }
    if (hashed === ownerPinHash) {
      setIsOwnerUnlocked(true);
      setShowPinGate(false);
      setSettingsDraft(settings);
      setShowAdminModal(true);
      triggerToast('👑 Mật lệnh chuẩn xác — Chào mừng Chủ Các!');
    } else {
      triggerToast('⚠️ Mật lệnh Chủ Các không chính xác!');
    }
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
    setFormSoftware('After Effects • 60fps');
    setFormDesc('');
    setFormMode('none');
    setFormDrvUrl('');
    setFormVipPin('');
    setFormVideoUrl('');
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

    if (!existing && !pendingVideoFile && !cleanExternalVideoUrl) {
      triggerToast(
        '⚠️ Hãy chọn tệp video mẫu từ Album hoặc dán link video (.mp4)!'
      );
      return;
    }
    if (formMode === 'skill_qr' || formMode === 'idea_qr') {
      const hasOldQr =
        existing && Array.isArray(existing.qrKeys) && existing.qrKeys.length > 0;
      if (pendingQrFiles.length === 0 && !hasOldQr) {
        triggerToast(
          '⚠️ Chế độ kèm QR bắt buộc phải tải ít nhất 1 ảnh QR gốc từ máy!'
        );
        return;
      }
    }
    if (formMode === 'long_drv' && !formDrvUrl.trim()) {
      triggerToast('⚠️ Chế độ ID nhạc dài bắt buộc phải dán link DRV!');
      return;
    }

    const id = existing ? existing.id : `sample_${Date.now()}`;
    const nextNumber = samples.length + 1;
    const code = existing
      ? existing.code
      : `#S${String(nextNumber).padStart(2, '0')}`;

    let hasIdbVideo = existing ? Boolean(existing.hasIdbVideo) : false;
    let hasIdbThumb = existing ? Boolean(existing.hasIdbThumb) : false;
    let savedExternalVideoUrl = existing?.videoUrl || '';

    if (pendingVideoFile) {
      await saveMediaBlob(`video_${id}`, pendingVideoFile);
      hasIdbVideo = true;
      savedExternalVideoUrl = '';
      if (pendingVideoThumbBlob) {
        await saveMediaBlob(`thumb_${id}`, pendingVideoThumbBlob);
        hasIdbThumb = true;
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
    if (pendingQrFiles.length > 0) {
      qrKeys = [];
      for (let i = 0; i < pendingQrFiles.length; i++) {
        const qKey = `qr_${id}_${Date.now()}_${i}`;
        await saveMediaBlob(qKey, pendingQrFiles[i]);
        qrKeys.push(qKey);
      }
    }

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
      isNew: true,
      isDemo:
        existing && !pendingVideoFile && !cleanExternalVideoUrl
          ? Boolean(existing.isDemo)
          : false,
      scene: existing?.scene || 'lanterns',
      hasIdbVideo,
      hasIdbThumb,
      videoUrl: savedExternalVideoUrl || undefined,
      codeType: formMode,
      qrKeys: formMode === 'skill_qr' || formMode === 'idea_qr' ? qrKeys : [],
      drvUrl: formMode === 'long_drv' ? formDrvUrl.trim() : '',
      locked: formMode === 'vip_locked',
      vipPin: formMode === 'vip_locked' ? formVipPin.trim() : '',
    };

    setSamples((prev) =>
      existing
        ? prev.map((x) => (x.id === id ? sampleRecord : x))
        : [sampleRecord, ...prev]
    );
    resetUploadForm();
    setStudioTab('manage');
    triggerToast(
      existing
        ? `✓ Đã cập nhật mẫu ${code}!`
        : isShowcaseSample(sampleRecord)
        ? `✨ Đã đăng mẫu mới ${code} lên Tàng Ảnh!`
        : `🎲 Đã lưu ${code} vào Gieo Quẻ Code (ẩn khỏi Trưng Bày)!`
    );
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
    setFormSoftware(s.software || '60fps');
    setFormDesc(s.desc || '');
    setFormMode(s.codeType || (s.locked ? 'vip_locked' : 'none'));
    setFormDrvUrl(s.drvUrl || '');
    setFormVipPin(s.vipPin || '');
    setFormVideoUrl(s.videoUrl || '');
    setPendingVideoFile(null);
    setPendingVideoThumbBlob(null);
    setPendingVideoPreview('');
    setPendingQrFiles([]);
    setDetectedDuration(s.duration || 3.0);
    setStudioTab('upload');
  };

  const handleDeleteSample = async (sample: SampleItem) => {
    await deleteMediaBlob(`video_${sample.id}`);
    await deleteMediaBlob(`thumb_${sample.id}`);
    if (Array.isArray(sample.qrKeys)) {
      for (const k of sample.qrKeys) await deleteMediaBlob(k);
    }
    setSamples((prev) => prev.filter((x) => x.id !== sample.id));
    triggerToast(`🗑️ Đã xoá mẫu ${sample.code}`);
  };

  const handlePurgeDemos = () => {
    setSamples((prev) => prev.filter((x) => !x.isDemo));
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
      setLeftPollMeta({ aspect: info.aspect, duration: info.duration });
    } else {
      safeRevokeObjectUrl(rightPollPreviewUrl);
      setPendingRightPollBlob(file);
      setPendingRightPollThumbBlob(info.thumbnailBlob);
      setRightPollPreviewUrl(info.url);
      setRightPollMeta({ aspect: info.aspect, duration: info.duration });
    }
  };

  const handleSavePollConfig = async (startNewRound = false) => {
    const targetPollId = startNewRound ? `poll_${Date.now()}` : skillPoll.pollId;

    let leftHasCustom = skillPoll.leftHasCustomVideo;
    let rightHasCustom = skillPoll.rightHasCustomVideo;
    let leftHasThumb = Boolean(skillPoll.leftHasCustomThumb);
    let rightHasThumb = Boolean(skillPoll.rightHasCustomThumb);

    if (pendingLeftPollBlob) {
      await saveMediaBlob(`poll_left_${targetPollId}`, pendingLeftPollBlob);
      leftHasCustom = true;
      if (pendingLeftPollThumbBlob) {
        await saveMediaBlob(
          `poll_thumb_left_${targetPollId}`,
          pendingLeftPollThumbBlob
        );
        leftHasThumb = true;
      }
    } else if (startNewRound && skillPoll.leftHasCustomVideo) {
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

    if (pendingRightPollBlob) {
      await saveMediaBlob(`poll_right_${targetPollId}`, pendingRightPollBlob);
      rightHasCustom = true;
      if (pendingRightPollThumbBlob) {
        await saveMediaBlob(
          `poll_thumb_right_${targetPollId}`,
          pendingRightPollThumbBlob
        );
        rightHasThumb = true;
      }
    } else if (startNewRound && skillPoll.rightHasCustomVideo) {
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

    setSkillPoll((prev) => ({
      ...prev,
      pollId: targetPollId,
      title: pollTitleDraft.trim() || 'Đài Tỷ Thí Skill',
      subtitle:
        pollSubDraft.trim() ||
        'Chạm trực tiếp vào video bạn thích (mỗi người duy nhất 1 phiếu)',
      leftName: pollLeftNameDraft.trim() || 'Skill A',
      rightName: pollRightNameDraft.trim() || 'Skill B',
      leftVotes: startNewRound ? 0 : prev.leftVotes,
      rightVotes: startNewRound ? 0 : prev.rightVotes,
      leftHasCustomVideo: leftHasCustom,
      rightHasCustomVideo: rightHasCustom,
      leftHasCustomThumb: leftHasThumb,
      rightHasCustomThumb: rightHasThumb,
      leftAspect: leftPollMeta.aspect,
      rightAspect: rightPollMeta.aspect,
      leftDuration: leftPollMeta.duration,
      rightDuration: rightPollMeta.duration,
    }));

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
        ? '⚔️ Đã mở kỳ Bình Chọn Skill mới với video từ Album!'
        : '✓ Đã lưu cập nhật Đài Bình Chọn Skill!'
    );
  };

  const handleSaveSystemSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettings(settingsDraft);
    if (newOwnerPinDraft.trim().length >= 3) {
      const newHash = hashSecretPin(newOwnerPinDraft.trim());
      setOwnerPinHash(newHash);
      safeSetStorage('vdc_owner_pin_hash_v3', newHash);
      setNewOwnerPinDraft('');
    }
    triggerToast('✓ Đã lưu toàn bộ tuỳ chỉnh Động Phủ!');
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
      <audio ref={customAudioRef} loop preload="auto" className="hidden" />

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
                if (!musicPlaying) {
                  startMusic(trackIndex);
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
              <a href={settings.socialDiscord} className="hover:text-[#fde68a]">
                Discord
              </a>
              <span aria-hidden="true">|</span>
              <a href={settings.socialFacebook} className="hover:text-[#fde68a]">
                Facebook
              </a>
              <span aria-hidden="true">|</span>
              <a href={settings.socialTiktok} className="hover:text-[#fde68a]">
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
          <CelestialBackdropCanvas mode={themeMode} />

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
                      setSettingsDraft(settings);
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
              <div className="rounded-[26px] border border-[#3a556e]/55 bg-[#162838]/95 p-2.5 shadow-lg">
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
                      musicPlaying ? stopMusic() : startMusic(trackIndex)
                    }
                    className={`px-5 py-2.5 rounded-full font-bold text-sm border transition cursor-pointer shrink-0 ${
                      musicPlaying
                        ? 'bg-[#1e3a52] border-sky-300/60 text-sky-100 shadow-[0_0_14px_rgba(125,211,252,0.25)]'
                        : 'bg-[#132535] border-[#3a5874]/65 hover:border-[#5882a8]/85 text-white'
                    }`}
                  >
                    {musicPlaying ? 'Tắt' : 'Bật'}
                  </button>
                </div>

                {musicOpen && (
                  <div className="mt-2.5 pt-2.5 px-1 border-t border-[#3a5874]/35 space-y-2 text-xs">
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
                                startMusic(idx);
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
                              {tr.type === 'audio' && (
                                <span className="text-[9px] text-sky-300 shrink-0 ml-2">
                                  Custom
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next =
                            ((Number(trackIndex) || 0) + 1) %
                            Math.max(1, playableTracks.length);
                          setTrackIndex(next);
                          startMusic(next);
                        }}
                        className="py-2 px-3 rounded-full bg-[#132535] border border-[#3a5874]/55 text-slate-100 hover:border-sky-300/50 font-semibold cursor-pointer"
                      >
                        🎵 Đổi giai điệu
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const rnd = Math.floor(
                            Math.random() * Math.max(1, playableTracks.length)
                          );
                          setTrackIndex(rnd);
                          startMusic(rnd);
                        }}
                        className="py-2 px-3 rounded-full bg-[#132535] border border-[#3a5874]/55 text-slate-100 hover:border-sky-300/50 font-semibold cursor-pointer"
                      >
                        🔀 Ngẫu nhiên
                      </button>
                    </div>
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

              {/* ĐÀI GIEO QUẺ NHẬN CODE */}
              <section
                className={`rounded-3xl p-4 border text-center space-y-2.5 ${theme.cardBg}`}
              >
                <div className="text-2xl">🎲</div>
                <h2 className="font-display-serif text-xl font-bold text-[#fff5e0]">
                  Gieo Quẻ Nhận Code
                </h2>
                <p className="text-[11px] text-slate-300">
                  Thử vận may rút ngẫu nhiên các mẫu Skill / Preset QR & Link
                  DRV do Chủ Các chia sẻ ({publicCodeSamples.length} mẫu đang
                  mở).
                </p>
                <button
                  type="button"
                  onClick={handleDrawFortuneSample}
                  className={`px-6 py-2.5 rounded-full text-xs font-bold cursor-pointer ${theme.primaryBtn}`}
                >
                  🎲 Lắc Ống Xăm Nhận Code
                </button>
              </section>

              {/* ĐÀI BÌNH CHỌN SKILL */}
              <section
                id="skill-poll-arena"
                className={`rounded-3xl p-3.5 border space-y-3 ${theme.cardBg}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-amber-400" />
                      <h2 className="font-display-serif text-xl font-bold text-[#fff5e0]">
                        {skillPoll.title}
                      </h2>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      {skillPoll.subtitle}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-black/35 border border-white/10 text-[10px] text-[#fde68a] font-semibold whitespace-nowrap shrink-0">
                    {totalPollVotes} phiếu
                  </span>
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
                        idbVideoKey={
                          skillPoll.leftHasCustomVideo
                            ? `poll_left_${skillPoll.pollId}`
                            : ''
                        }
                        idbThumbKey={
                          skillPoll.leftHasCustomThumb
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
                        idbVideoKey={
                          skillPoll.rightHasCustomVideo
                            ? `poll_right_${skillPoll.pollId}`
                            : ''
                        }
                        idbThumbKey={
                          skillPoll.rightHasCustomThumb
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
                    Tàng Ảnh Trưng Bày ({filteredSamples.length})
                  </h2>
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
                  href={settings.socialTiktok}
                  className="hover:text-[#fde68a]"
                >
                  TikTok
                </a>
                <span aria-hidden="true">•</span>
                <a
                  href={settings.socialFacebook}
                  className="hover:text-[#fde68a]"
                >
                  Facebook
                </a>
                <span aria-hidden="true">•</span>
                <a
                  href={settings.socialDiscord}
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
            orderMusicIdea={orderMusicIdea}
            setOrderMusicIdea={setOrderMusicIdea}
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
            selectedSkillIds={selectedSkillIds}
            selectedSkillObjects={selectedSkillObjects}
            onToggleUniqueSkill={handleToggleUniqueSkill}
            skillShopFilter={skillShopFilter}
            setSkillShopFilter={setSkillShopFilter}
            skillShopEstimateText={skillShopEstimateText}
            skillClientName={skillClientName}
            setSkillClientName={setSkillClientName}
            skillClientContact={skillClientContact}
            setSkillClientContact={setSkillClientContact}
            skillClientNote={skillClientNote}
            setSkillClientNote={setSkillClientNote}
            skillNeedPrivacy={skillNeedPrivacy}
            setSkillNeedPrivacy={setSkillNeedPrivacy}
            skillAgreedRules={skillAgreedRules}
            setSkillAgreedRules={setSkillAgreedRules}
            skillError={skillError}
            onMintSkillShopOrder={handleMintSkillShopOrder}
            fortuneSample={fortuneSample}
            vipInputPin={vipInputPin}
            setVipInputPin={setVipInputPin}
            onUnlockVipSubmit={handleUnlockVipSubmit}
          />

          <AdminModals
            theme={theme}
            settings={settings}
            showPinGate={showPinGate}
            setShowPinGate={setShowPinGate}
            ownerPinHash={ownerPinHash}
            pinGateInput={pinGateInput}
            setPinGateInput={setPinGateInput}
            onVerifyOrCreateOwnerPin={handleVerifyOrCreateOwnerPin}
            showAdminModal={showAdminModal}
            setShowAdminModal={setShowAdminModal}
            isOwnerUnlocked={isOwnerUnlocked}
            onLockOwnerStudio={() => {
              setIsOwnerUnlocked(false);
              setShowAdminModal(false);
              triggerToast('🔒 Đã khoá Động Phủ Chủ Các');
            }}
            studioTab={studioTab}
            setStudioTab={setStudioTab}
            editingId={editingId}
            formTitle={formTitle}
            setFormTitle={setFormTitle}
            formCategory={formCategory}
            setFormCategory={setFormCategory}
            formAspect={formAspect}
            setFormAspect={setFormAspect}
            formMode={formMode}
            setFormMode={setFormMode}
            formDrvUrl={formDrvUrl}
            setFormDrvUrl={setFormDrvUrl}
            formVipPin={formVipPin}
            setFormVipPin={setFormVipPin}
            formVideoUrl={formVideoUrl}
            setFormVideoUrl={handleChangeFormVideoUrl}
            pendingVideoPreview={pendingVideoPreview}
            detectedDuration={detectedDuration}
            onPickSampleVideoFile={handlePickSampleVideoFile}
            onPickQrFiles={setPendingQrFiles}
            onResetUploadForm={resetUploadForm}
            onPublishOrUpdateSample={handlePublishOrUpdateSample}
            samples={samples}
            onPurgeDemos={handlePurgeDemos}
            onStartEditSample={handleStartEditSample}
            onDeleteSample={handleDeleteSample}
            pollTitleDraft={pollTitleDraft}
            setPollTitleDraft={setPollTitleDraft}
            pollLeftNameDraft={pollLeftNameDraft}
            setPollLeftNameDraft={setPollLeftNameDraft}
            pollRightNameDraft={pollRightNameDraft}
            setPollRightNameDraft={setPollRightNameDraft}
            leftPollPreviewUrl={leftPollPreviewUrl}
            rightPollPreviewUrl={rightPollPreviewUrl}
            pollVideoUrls={{ left: '', right: '' }}
            onPickPollAlbumVideo={handlePickPollAlbumVideo}
            onSavePollConfig={handleSavePollConfig}
            pendingTrackFileName={pendingTrackFileName}
            newTrackTitle={newTrackTitle}
            setNewTrackTitle={setNewTrackTitle}
            newTrackLink={newTrackLink}
            setNewTrackLink={setNewTrackLink}
            extractingAudio={extractingAudio}
            hideDefaultTracks={hideDefaultTracks}
            setHideDefaultTracks={(checked) => {
              setHideDefaultTracks(checked);
              setTrackIndex(0);
            }}
            customTracks={customTracks}
            onPickCustomMusicFile={handlePickCustomMusicFile}
            onSaveNewMusicTrack={handleSaveNewMusicTrack}
            onPlayCustomTrack={(idx) => {
              setTrackIndex(idx);
              startMusic(idx);
            }}
            onDeleteCustomTrack={handleDeleteCustomTrack}
            ordersInbox={ordersInbox}
            onDeleteOrder={(ticketId) =>
              setOrdersInbox((prev) =>
                prev.filter((x) => x.ticketId !== ticketId)
              )
            }
            settingsDraft={settingsDraft}
            setSettingsDraft={setSettingsDraft}
            newOwnerPinDraft={newOwnerPinDraft}
            setNewOwnerPinDraft={setNewOwnerPinDraft}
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
