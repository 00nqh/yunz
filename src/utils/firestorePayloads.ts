import type {
  AspectRatioOption,
  CustomTrackRecord,
  DeliveredCodeItem,
  GuestNote,
  OrderTicket,
  PavilionEvent,
  PavilionEventDiscountScope,
  PavilionEventMode,
  PavilionEventReward,
  PavilionSettings,
  SampleCodeType,
  SampleItem,
  SampleScene,
  SampleVaultSecret,
  SkillPoll,
} from '../types';
import {
  MAX_PAYMENT_VND,
  MIN_PAYMENT_VND,
  sanitizeBankAccountName,
  sanitizeBankAccountNo,
  sanitizeBankCode,
} from './payment';

export const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const PAYMENT_CODE_REGEX = /^VDC[A-Z0-9]{5,12}$/;
export const OWNER_EMAIL = 'zanavalueteam@gmail.com';

const VALID_SCENES: readonly SampleScene[] = [
  'lanterns',
  'moonlake',
  'redthread',
  'lotus',
  'crimson',
];

const VALID_ASPECTS: readonly AspectRatioOption[] = ['9:16', '16:9', '4:3'];

const VALID_CODE_TYPES: readonly SampleCodeType[] = [
  'none',
  'skill_qr',
  'idea_qr',
  'long_drv',
  'vip_locked',
];

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    FIRESTORE_ID_REGEX.test(id)
  );
}

export function sanitizeFirestoreId(raw: string, prefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned && isValidFirestoreId(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}`;
}

export function truncateString(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeExternalUrl(
  raw: string | undefined,
  maxLen = 1500
): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) return '';
  if (/^data:/i.test(clean) || /^javascript:/i.test(clean)) return '';
  return clean.slice(0, maxLen);
}

export function parseQrUrlsInput(raw: string): string[] {
  return String(raw || '')
    .split(/[\n,]+/)
    .map((line) => sanitizeExternalUrl(line, 1500))
    .filter((url) => url.length > 0)
    .slice(0, 10);
}

export function sanitizeScene(val: unknown): SampleScene {
  return VALID_SCENES.includes(val as SampleScene)
    ? (val as SampleScene)
    : 'lanterns';
}

export function sanitizeAspect(val: unknown): AspectRatioOption {
  return VALID_ASPECTS.includes(val as AspectRatioOption)
    ? (val as AspectRatioOption)
    : '9:16';
}

export function sanitizeCodeType(val: unknown): SampleCodeType {
  return VALID_CODE_TYPES.includes(val as SampleCodeType)
    ? (val as SampleCodeType)
    : 'none';
}

export function isOwnerAdminUser(
  user: { email?: string | null; emailVerified?: boolean } | null
): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.trim().toLowerCase() === OWNER_EMAIL;
}

export function buildSampleFirestoreFields(sample: SampleItem) {
  const safeId = sanitizeFirestoreId(sample.id, 'sample');
  const safeDuration = Number(sample.duration);
  const clampedDuration =
    Number.isFinite(safeDuration) && safeDuration > 0
      ? Math.min(600, Math.max(0.1, Number(safeDuration.toFixed(2))))
      : 3.0;
  const safeLikes = Math.max(
    0,
    Math.min(10000000, Math.floor(Number(sample.likes) || 0))
  );
  const safePrice = Math.max(
    0,
    Math.min(100000, Math.floor(Number(sample.price) || 0))
  );
  const codeType = sanitizeCodeType(sample.codeType);
  const qrUrls = Array.isArray(sample.qrUrls)
    ? sample.qrUrls
        .map((u) => sanitizeExternalUrl(u, 1500))
        .filter((u) => u.length > 0)
        .slice(0, 10)
    : [];

  return {
    id: safeId,
    code: truncateString(sample.code || '#S01', 32) || '#S01',
    title: truncateString(sample.title || 'Mẫu Trưng Bày', 160) || 'Mẫu Trưng Bày',
    category: truncateString(sample.category || 'Skill', 60) || 'Skill',
    aspect: sanitizeAspect(sample.aspect),
    duration: clampedDuration,
    software: truncateString(sample.software || '60fps', 100),
    desc: truncateString(sample.desc || '', 1000),
    likes: safeLikes,
    price: safePrice,
    isNew: Boolean(sample.isNew),
    isDemo: Boolean(sample.isDemo),
    isPublic: true,
    scene: sanitizeScene(sample.scene),
    codeType,
    locked: codeType === 'vip_locked',
    hasAutoDelivery: Boolean(sample.hasAutoDelivery),
    videoUrl: sanitizeExternalUrl(sample.videoUrl, 1500),
    thumbUrl: sanitizeExternalUrl(sample.thumbUrl, 1500),
    qrUrls: codeType === 'skill_qr' || codeType === 'idea_qr' ? qrUrls : [],
    drvUrl: codeType === 'long_drv' ? sanitizeExternalUrl(sample.drvUrl, 1500) : '',
    vipPin:
      codeType === 'vip_locked' ? truncateString(sample.vipPin || '', 64) : '',
  };
}

export function buildSampleVaultFirestoreFields(secret: SampleVaultSecret) {
  const safeSampleId = sanitizeFirestoreId(secret.sampleId, 'sample');
  const qrUrls = Array.isArray(secret.qrUrls)
    ? secret.qrUrls
        .map((u) => sanitizeExternalUrl(u, 1500))
        .filter((u) => u.length > 0)
        .slice(0, 10)
    : [];
  return {
    sampleId: safeSampleId,
    qrUrls,
    drvUrl: sanitizeExternalUrl(secret.drvUrl, 1500),
    deliveryNote: truncateString(secret.deliveryNote || '', 1000),
  };
}

export function buildPaymentSessionCreateFields(params: {
  sessionId: string;
  orderId: string;
  ticketId: string;
  paymentCode: string;
  amountVnd: number;
  sampleIds: string[];
  itemLabels: string[];
}) {
  const safeSessionId = sanitizeFirestoreId(params.sessionId, 'pay');
  const safeOrderId = sanitizeFirestoreId(params.orderId, 'ord');
  const cleanCode = String(params.paymentCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
  const safeAmount = Math.max(
    MIN_PAYMENT_VND,
    Math.min(MAX_PAYMENT_VND, Math.round(Number(params.amountVnd) || 0))
  );
  const safeSampleIds = Array.isArray(params.sampleIds)
    ? params.sampleIds
        .map((id) => String(id || '').trim())
        .filter((id) => isValidFirestoreId(id))
        .slice(0, 30)
    : [];
  const safeLabels = Array.isArray(params.itemLabels)
    ? params.itemLabels
        .map((lbl) => truncateString(lbl, 200))
        .filter((lbl) => lbl.length > 0)
        .slice(0, 30)
    : [];

  return {
    id: safeSessionId,
    orderId: safeOrderId,
    ticketId: truncateString(params.ticketId || '#SK-0000', 32) || '#SK-0000',
    paymentCode: PAYMENT_CODE_REGEX.test(cleanCode) ? cleanCode : 'VDC00000',
    amountVnd: safeAmount,
    paidAmountVnd: 0,
    status: 'pending' as const,
    sampleIds: safeSampleIds,
    itemLabels: safeLabels,
    sepayTxId: '',
    deliveredItems: [] as DeliveredCodeItem[],
  };
}

export function sanitizeDeliveredItems(
  items: ReadonlyArray<DeliveredCodeItem>
): DeliveredCodeItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 30).map((it) => ({
    sampleId: sanitizeFirestoreId(it.sampleId, 'sample'),
    code: truncateString(it.code || '#S01', 32) || '#S01',
    title: truncateString(it.title || 'Mẫu Code', 160) || 'Mẫu Code',
    qrUrls: Array.isArray(it.qrUrls)
      ? it.qrUrls
          .map((u: string) => sanitizeExternalUrl(u, 1500))
          .filter((u: string) => u.length > 0)
          .slice(0, 10)
      : [],
    drvUrl: sanitizeExternalUrl(it.drvUrl, 1500),
    deliveryNote: truncateString(it.deliveryNote || '', 1000),
  }));
}

export function buildPavilionSettingsFields(
  settings: PavilionSettings,
  hideDefaultTracks: boolean
) {
  return {
    splashTitle: truncateString(settings.splashTitle || 'Vân Điệp Các', 120) || 'Vân Điệp Các',
    splashSubtitle:
      truncateString(settings.splashSubtitle || 'Tàng Ảnh Lưu Quang', 120) ||
      'Tàng Ảnh Lưu Quang',
    splashQuote: truncateString(settings.splashQuote || '', 400),
    pavilionName:
      truncateString(settings.pavilionName || 'Vân Điệp Các', 120) ||
      'Vân Điệp Các',
    subQuote: truncateString(settings.subQuote || '', 160),
    marqueeText: truncateString(settings.marqueeText || '', 400),
    vipPasscode: truncateString(settings.vipPasscode || '', 64),
    customMp3Url: sanitizeExternalUrl(settings.customMp3Url, 1000),
    socialDiscord: truncateString(settings.socialDiscord || '#', 500),
    socialFacebook: truncateString(settings.socialFacebook || '#', 500),
    socialTiktok: truncateString(settings.socialTiktok || '#', 500),
    tradeNotice: truncateString(settings.tradeNotice || '', 3000),
    priceReference: truncateString(settings.priceReference || '', 3000),
    hideDefaultTracks: Boolean(hideDefaultTracks),
    bankCode: sanitizeBankCode(settings.bankCode),
    bankAccountNo: sanitizeBankAccountNo(settings.bankAccountNo),
    bankAccountName: sanitizeBankAccountName(settings.bankAccountName),
  };
}

export function sanitizeCloudinaryToken(
  raw: string | undefined,
  maxLen: number
): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (!FIRESTORE_ID_REGEX.test(clean)) return '';
  return clean.slice(0, maxLen);
}

export function buildPrivateSettingsFields(
  discordWebhook: string,
  cloudinaryCloudName?: string,
  cloudinaryUploadPreset?: string
) {
  return {
    discordWebhook: sanitizeExternalUrl(discordWebhook, 500),
    cloudinaryCloudName: sanitizeCloudinaryToken(cloudinaryCloudName, 80),
    cloudinaryUploadPreset: sanitizeCloudinaryToken(cloudinaryUploadPreset, 100),
  };
}

export function buildPollFirestoreFields(poll: SkillPoll) {
  const leftDur = Number(poll.leftDuration);
  const rightDur = Number(poll.rightDuration);
  return {
    pollId: sanitizeFirestoreId(poll.pollId, 'poll'),
    title: truncateString(poll.title || 'Đài Bình Chọn Skill', 120) || 'Đài Bình Chọn Skill',
    subtitle: truncateString(poll.subtitle || '', 240),
    leftName: truncateString(poll.leftName || 'Skill A', 120) || 'Skill A',
    rightName: truncateString(poll.rightName || 'Skill B', 120) || 'Skill B',
    leftVotes: Math.max(0, Math.min(10000000, Math.floor(Number(poll.leftVotes) || 0))),
    rightVotes: Math.max(0, Math.min(10000000, Math.floor(Number(poll.rightVotes) || 0))),
    leftScene: sanitizeScene(poll.leftScene),
    rightScene: sanitizeScene(poll.rightScene),
    leftDuration:
      Number.isFinite(leftDur) && leftDur > 0
        ? Math.min(600, Math.max(0.1, Number(leftDur.toFixed(2))))
        : 2.8,
    rightDuration:
      Number.isFinite(rightDur) && rightDur > 0
        ? Math.min(600, Math.max(0.1, Number(rightDur.toFixed(2))))
        : 3.2,
    leftAspect: sanitizeAspect(poll.leftAspect),
    rightAspect: sanitizeAspect(poll.rightAspect),
    leftVideoUrl: sanitizeExternalUrl(poll.leftVideoUrl, 1500),
    rightVideoUrl: sanitizeExternalUrl(poll.rightVideoUrl, 1500),
    enabled: poll.enabled !== false,
  };
}

export function buildGuestNoteFirestoreFields(note: GuestNote) {
  return {
    id: sanitizeFirestoreId(note.id, 'gn'),
    author: truncateString(note.author || 'Khách ẩn danh', 80) || 'Khách ẩn danh',
    text: truncateString(note.text || '', 400),
    time: truncateString(note.time || 'Hôm nay', 40) || 'Hôm nay',
    isPublic: true,
  };
}

export function buildOrderFirestoreFields(order: OrderTicket, docId: string) {
  const safeId = sanitizeFirestoreId(docId, 'ord');
  const safeCodes = Array.isArray(order.codes)
    ? order.codes
        .map((c) => truncateString(c, 200))
        .filter((c) => c.length > 0)
        .slice(0, 30)
    : [];
  const safeQty = Math.max(1, Math.min(50, Math.floor(Number(order.qty) || 1)));
  const safeSampleIds = Array.isArray(order.sampleIds)
    ? order.sampleIds
        .map((id) => String(id || '').trim())
        .filter((id) => isValidFirestoreId(id))
        .slice(0, 30)
    : [];
  const safePaymentSessionId =
    order.paymentSessionId && isValidFirestoreId(order.paymentSessionId)
      ? order.paymentSessionId.slice(0, 128)
      : '';
  const rawPayCode = String(order.paymentCode || '')
    .trim()
    .toUpperCase();
  const safePaymentCode = PAYMENT_CODE_REGEX.test(rawPayCode) ? rawPayCode : '';
  const safeAmountVnd = Math.max(
    0,
    Math.min(MAX_PAYMENT_VND, Math.round(Number(order.amountVnd) || 0))
  );

  return {
    id: safeId,
    ticketId: truncateString(order.ticketId || '#NG-0000', 32) || '#NG-0000',
    date: truncateString(order.date || new Date().toLocaleString('vi-VN'), 60),
    client: truncateString(order.client, 120),
    contact: truncateString(order.contact, 500),
    payerTransferInfo: truncateString(order.payerTransferInfo || '', 200),
    serviceName: truncateString(order.serviceName || 'Thĩnh Mẫu', 100),
    qty: safeQty,
    vibe: truncateString(order.vibe || 'Múa skill', 80),
    aspect: truncateString(order.aspect || '9:16', 30),
    codes: safeCodes,
    needPrivacy: Boolean(order.needPrivacy),
    idea: truncateString(order.idea || 'Đơn thĩnh mẫu', 1200) || 'Đơn thĩnh mẫu',
    priceDisplay: truncateString(order.priceDisplay || '0k', 60) || '0k',
    status: 'pending' as const,
    paymentSessionId: safePaymentSessionId,
    paymentCode: safePaymentCode,
    amountVnd: safeAmountVnd,
    sampleIds: safeSampleIds,
    paidAmountVnd: 0,
    transferDate: '',
    transferGateway: '',
    transferContent: '',
    transferDescription: '',
    transferRef: '',
    transferMethod: '',
  };
}

export function buildCustomTrackFirestoreFields(track: CustomTrackRecord) {
  const safeUrl = sanitizeExternalUrl(track.externalUrl, 1500);
  if (!safeUrl) return null;
  return {
    id: sanitizeFirestoreId(track.id, 'track'),
    name: truncateString(track.name || 'Bản nhạc mới', 120) || 'Bản nhạc mới',
    externalUrl: safeUrl,
    isPublic: true,
  };
}

const VALID_EVENT_MODES: readonly PavilionEventMode[] = [
  'share_code',
  'bulk_discount',
  'both',
];

const VALID_EVENT_SCOPES: readonly PavilionEventDiscountScope[] = [
  'flat_price',
  'exact_price',
  'min_price',
  'amount_off',
];

function sanitizeTierFields(
  enabled: boolean,
  rawMinQty: number,
  rawFromK: number,
  rawToK: number,
  rawScope: PavilionEventDiscountScope,
  defaultMinQty: number,
  defaultFromK: number,
  defaultToK: number,
  defaultScope: PavilionEventDiscountScope,
  enforceReduction: boolean
) {
  const scope: PavilionEventDiscountScope = VALID_EVENT_SCOPES.includes(rawScope)
    ? rawScope
    : defaultScope;
  const minQty = Math.min(
    30,
    Math.max(1, Math.floor(Number(rawMinQty) || defaultMinQty))
  );
  let toPriceK = Math.min(
    100000,
    Math.max(1, Math.floor(Number(rawToK) || defaultToK))
  );
  let fromPriceK = Math.min(
    100000,
    Math.max(
      1,
      Math.floor(
        Number(rawFromK) ||
          (scope === 'flat_price' ? Math.max(toPriceK + 1, defaultFromK) : defaultFromK)
      )
    )
  );
  if (
    enforceReduction &&
    enabled &&
    scope !== 'flat_price' &&
    scope !== 'amount_off' &&
    toPriceK >= fromPriceK
  ) {
    fromPriceK = Math.max(2, fromPriceK);
    toPriceK = Math.max(1, fromPriceK - 1);
  }
  return { enabled, minQty, fromPriceK, toPriceK, scope };
}

export function buildPavilionEventFirestoreFields(event: PavilionEvent) {
  const mode: PavilionEventMode = VALID_EVENT_MODES.includes(event.mode)
    ? event.mode
    : 'bulk_discount';
  const isDiscountMode = mode !== 'share_code';

  const nowMs = Date.now();
  const rawStart = Math.floor(Number(event.startAtMs) || nowMs);
  const startAtMs = rawStart > 0 ? rawStart : nowMs;
  const rawEnd = Math.floor(Number(event.endAtMs) || startAtMs + 3600000);
  const endAtMs = Math.max(startAtMs + 60000, rawEnd);

  let skillOn = event.skillDiscountEnabled !== false;
  const introOn = Boolean(event.introDiscountEnabled);
  const pjOn = Boolean(event.pjDiscountEnabled);
  if (isDiscountMode && !skillOn && !introOn && !pjOn) {
    skillOn = true;
  }

  const skillTier = sanitizeTierFields(
    skillOn,
    event.discountMinQty,
    event.discountFromPriceK,
    event.discountToPriceK,
    event.discountScope,
    3,
    7,
    5,
    'flat_price',
    isDiscountMode
  );
  const introTier = sanitizeTierFields(
    introOn,
    event.introDiscountMinQty,
    event.introDiscountFromPriceK,
    event.introDiscountToPriceK,
    event.introDiscountScope,
    1,
    20,
    15,
    'flat_price',
    isDiscountMode
  );
  const pjTier = sanitizeTierFields(
    pjOn,
    event.pjDiscountMinQty,
    event.pjDiscountFromPriceK,
    event.pjDiscountToPriceK,
    event.pjDiscountScope,
    1,
    45,
    35,
    'flat_price',
    isDiscountMode
  );

  return {
    eventId: sanitizeFirestoreId(event.eventId || 'evt_default', 'evt'),
    enabled: Boolean(event.enabled),
    title:
      truncateString(event.title || 'Sự Kiện Vân Điệp Các', 140) ||
      'Sự Kiện Vân Điệp Các',
    description: truncateString(event.description || '', 600),
    startAtMs,
    endAtMs,
    mode,
    hideWhenEnded: Boolean(event.hideWhenEnded),
    skillDiscountEnabled: skillTier.enabled,
    discountMinQty: skillTier.minQty,
    discountFromPriceK: skillTier.fromPriceK,
    discountToPriceK: skillTier.toPriceK,
    discountScope: skillTier.scope,
    introDiscountEnabled: introTier.enabled,
    introDiscountMinQty: introTier.minQty,
    introDiscountFromPriceK: introTier.fromPriceK,
    introDiscountToPriceK: introTier.toPriceK,
    introDiscountScope: introTier.scope,
    pjDiscountEnabled: pjTier.enabled,
    pjDiscountMinQty: pjTier.minQty,
    pjDiscountFromPriceK: pjTier.fromPriceK,
    pjDiscountToPriceK: pjTier.toPriceK,
    pjDiscountScope: pjTier.scope,
    shareLabel: truncateString(event.shareLabel || '', 140),
    sharePreviewVideoUrl: sanitizeExternalUrl(event.sharePreviewVideoUrl, 1500),
    hasShareReward: Boolean(event.hasShareReward),
  };
}

export function buildPavilionEventRewardFirestoreFields(
  reward: PavilionEventReward
) {
  const qrUrls = Array.isArray(reward.qrUrls)
    ? reward.qrUrls
        .map((u) => sanitizeExternalUrl(u, 1500))
        .filter((u) => u.length > 0)
        .slice(0, 10)
    : [];
  return {
    eventId: sanitizeFirestoreId(reward.eventId || 'evt_default', 'evt'),
    qrUrls,
    drvUrl: sanitizeExternalUrl(reward.drvUrl, 1500),
    note: truncateString(reward.note || '', 1000),
  };
}

